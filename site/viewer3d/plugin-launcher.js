// Launcher preferences only: never alter plugin activation or navigator order.
const storageKey="pqviewer.develop.control-launcher.v1";
const defaultIds=["file-data","atoms-bonds","polyhedra","appearance","camera-view","supercell","isosurface","reciprocal","builder"];
const groupTones=new Map([
  ["File / Data","blue"],["Structure Display","green"],["Symmetry Analysis","green"],
  ["Structure Building","green"],["Reciprocal Space","violet"],["Spatial Fields","violet"]
]);

export function mountPluginLauncher(doc,host,opener,services){
  const win=doc.defaultView;
  const sheet=doc.createElement("dialog");
  sheet.className="pqLauncher";
  sheet.setAttribute("aria-labelledby","pqvLauncherTitle");
  sheet.innerHTML=`
    <header><h2 id="pqvLauncherTitle">Quick Access</h2><div class="pqLauncherButtons">
      <button type="button" data-l-action="close" aria-label="Close launcher">×</button>
    </div></header>
    <div data-l-view="launch" class="pqLauncherGrid" aria-label="My plugins"></div>
    <div data-l-view="edit" hidden>
      <div class="pqLauncherTabs" role="group" aria-label="Plugin list">
        <button type="button" aria-pressed="true" data-l-action="available">Available</button>
        <button type="button" aria-pressed="false" data-l-action="mine">My Plugins</button>
      </div>
      <div class="pqLauncherColumns" data-l-active="available">
        <section data-l-list="available" aria-label="Available plugins">
          <h3>Available</h3>
          <input type="search" placeholder="Search plugins…" aria-label="Search available plugins" autocomplete="off">
          <div data-l-content="available"></div>
        </section>
        <section data-l-list="mine" aria-label="My Plugins">
          <h3>My Plugins</h3>
          <div data-l-content="mine" class="pqLauncherGrid"></div>
        </section>
      </div>
      <p data-l-hint>Drag between lists to add or remove. Drag within My Plugins to reorder.</p>
      <div class="pqLauncherMove" role="group" aria-label="Selected plugin actions">
        <button type="button" data-l-action="add">＋ Add</button>
        <button type="button" data-l-action="earlier">↑ Earlier</button>
        <button type="button" data-l-action="later">↓ Later</button>
        <button type="button" data-l-action="remove">− Remove</button>
      </div>
      <footer><button type="button" data-l-action="reset">Reset</button>
        <button type="button" data-l-action="cancel">Cancel</button>
        <button type="button" data-l-action="done">Done</button></footer>
    </div>
    <p data-l-status role="status"></p>`;
  const inline=doc.createElement("section");
  inline.className="pqLauncherInline";inline.hidden=true;
  inline.setAttribute("aria-label","Quick Access");
  const inlineHead=doc.createElement("header");
  inlineHead.innerHTML='<h2>Quick Access</h2><div class="pqLauncherButtons"><button type="button" data-l-inline-edit>Customize</button><button type="button" data-l-inline-close aria-label="Close launcher">×</button></div>';
  const launch=sheet.querySelector('[data-l-view="launch"]');
  inline.append(inlineHead,launch);host.append(inline);
  doc.body.append(sheet);
  const q=(selector)=>sheet.querySelector(selector);
  const action=(id)=>q('[data-l-action="'+id+'"]');
  const title=q("h2"),search=q("input"),layout=q(".pqLauncherColumns"),status=q("[data-l-status]");
  const edit=q('[data-l-view="edit"]');
  const catalog=q('[data-l-content="available"]'),mine=q('[data-l-content="mine"]');
  let items=new Map(),draft=null,selected="",drag=null;
  let saved=null;
  try{
    const stored=JSON.parse(win.localStorage.getItem(storageKey)||"null");
    if(Array.isArray(stored))saved=[...new Set(stored.filter(id=>typeof id==="string"))];
  }catch{}
  const defaultOrder=()=>defaultIds.filter(id=>items.has(id));
  const order=()=>draft??saved??defaultOrder();
  const visibleOrder=()=>order().filter(id=>items.has(id));
  const readEntries=()=>{items=new Map(services.entries().map(d=>[d.id,d]));};
  function make(tag,cls,text){
    const el=doc.createElement(tag);
    if(cls)el.className=cls;
    if(text)el.textContent=text;
    return el;
  }
  function tile(id,mode){
    const item=items.get(id),b=make("button","pqLauncherTile");
    b.type="button";b.dataset.lId=id;b.title=item.fullName??item.name;
    b.setAttribute("aria-label",item.name);
    const face=make("span","pqLauncherFace");
    face.dataset.lTone=groupTones.get(item.group)??"blue";
    if(item.icon)face.append(item.icon);
    const name=make("span","pqLauncherLabel",item.name);
    b.append(face,name);
    if(mode!=="launch"){
      b.draggable=true;b.dataset.lSide=mode;
      b.setAttribute("aria-pressed",String(id===selected));
    }
    return b;
  }
  function render(){
    const editing=draft!==null;
    sheet.classList.toggle("pqLauncherEditing",editing);
    title.textContent="Customize Quick Access";
    edit.hidden=!editing;
    if(!editing){
      launch.replaceChildren(...visibleOrder().map(id=>tile(id,"launch")));
      if(!launch.children.length)launch.append(make("p","pqLauncherEmpty","No shortcuts yet. Use Customize to add plugins."));
      return;
    }
    const orderSet=new Set(draft),found=new Map(),query=search.value.trim().toLowerCase();
    for(const [id,item] of items){
      if(orderSet.has(id)||!((item.fullName??item.name)+" "+item.name).toLowerCase().includes(query))continue;
      if(!found.has(item.group))found.set(item.group,[]);
      found.get(item.group).push(id);
    }
    catalog.replaceChildren();
    for(const [group,ids] of found){
      const row=make("div","pqLauncherCategory",group);
      const grid=make("div","pqLauncherGrid");
      grid.append(...ids.map(id=>tile(id,"available")));
      catalog.append(row,grid);
    }
    if(!found.size)catalog.append(make("p","pqLauncherEmpty",query?"No matching plugins.":"All available plugins are in My Plugins."));
    mine.replaceChildren(...visibleOrder().map(id=>tile(id,"mine")));
    if(!mine.children.length)mine.append(make("p","pqLauncherEmpty","Add a plugin from Available."));
    syncSelection();
  }
  function syncSelection(){
    const shown=visibleOrder(),i=shown.indexOf(selected);
    sheet.dataset.lSelected=selected?(i<0?"available":"mine"):"";
    action("add").disabled=i>=0||!items.has(selected);
    action("earlier").disabled=i<=0;
    action("later").disabled=i<0||i===shown.length-1;
    action("remove").disabled=i<0;
    for(const b of edit.querySelectorAll("[data-l-id]"))b.setAttribute("aria-pressed",String(b.dataset.lId===selected));
  }
  function chooseList(which,focus=false){
    layout.dataset.lActive=which;
    for(const id of ["mine","available"])action(id).setAttribute("aria-pressed",String(id===which));
    if(focus)action(which).focus();
  }
  function changeOrder(id,target,before=null){
    if(!draft||!items.has(id)||before===id)return;
    // Keep entries hidden by the current Navigator filtering for a later session.
    const previous=draft.indexOf(id);
    if(target==="mine"&&before===null&&previous===draft.length-1&&previous>=0)return;
    draft=draft.filter(k=>k!==id);
    if(target==="mine"){
      const i=before===null?-1:draft.indexOf(before);
      draft.splice(i<0?draft.length:i,0,id);
    }
    selected=id;
    const scroll=catalog.closest("section").scrollTop, mineScroll=mine.closest("section").scrollTop;
    render();catalog.closest("section").scrollTop=scroll;mine.closest("section").scrollTop=mineScroll;
    status.textContent=items.get(id).name+(target==="mine"?" in My Plugins.":" moved to Available.");
  }
  function move(step){
    const ids=visibleOrder(),i=ids.indexOf(selected);
    if(i<0||i+step<0||i+step>=ids.length)return;
    changeOrder(selected,"mine",ids[step<0?i-1:i+2]??null);
  }
  function restoreEditorFocus(key,side,fallback){
    const tile=[...edit.querySelectorAll("[data-l-id]")].find(b=>b.dataset.lId===key&&b.dataset.lSide===side);
    (tile?.getClientRects().length?tile:fallback).focus({preventScroll:true});
  }
  function closeEditor(){
    draft=null;selected="";drag=null;status.textContent="";sheet.close();render();
  }
  function showInline(on){
    inline.hidden=!on;services.visibility(on);opener.setAttribute("aria-expanded",String(on));
  }
  const href=new URL("./plugin-launcher.css",import.meta.url).href;
  if(!doc.querySelector('link[data-pq-launcher-style]')){
    const link=make("link");link.rel="stylesheet";link.href=href;link.dataset.pqLauncherStyle="";
    doc.head.append(link);
  }
  opener.setAttribute("aria-expanded","false");
  const customize=inline.querySelector("[data-l-inline-edit]");
  function open(){
    if(!inline.hidden)return;
    readEntries();render();showInline(true);
  }
  opener.addEventListener("click",()=>{
    if(!inline.hidden){showInline(false);return;}
    open();customize.focus({preventScroll:true});
  });
  inline.addEventListener("click",e=>{
    const b=e.target.closest("button");
    if(!b)return;
    if(b.dataset.lId){showInline(false);services.open(b.dataset.lId);return;}
    if(b.hasAttribute("data-l-inline-close")){showInline(false);opener.focus({preventScroll:true});return;}
    if(b===customize){
      draft=[...order()];search.value="";selected="";chooseList("available");render();sheet.showModal();search.focus();
    }
  });
  inline.addEventListener("keydown",e=>{
    e.stopPropagation();
    if(e.key==="Escape"){showInline(false);opener.focus({preventScroll:true});}
  });
  sheet.addEventListener("close",()=>{if(!inline.hidden)customize.focus({preventScroll:true});});
  sheet.addEventListener("cancel",e=>{e.preventDefault();closeEditor();});
  search.addEventListener("input",render);
  sheet.addEventListener("click",e=>{
    const b=e.target.closest("button");
    if(!b)return;
    const id=b.dataset.lId,cmd=b.dataset.lAction;
    if(id){
      selected=(selected===id?"":id);syncSelection();return;
    }
    if(cmd==="available"||cmd==="mine"){chooseList(cmd);selected="";syncSelection();return;}
    if(cmd==="close"){closeEditor();return;}
    if(cmd==="cancel"||cmd==="done"){
      if(cmd==="done"){
        saved=[...draft];
        try{win.localStorage.setItem(storageKey,JSON.stringify(saved));}
        catch{closeEditor();customize.title="Storage unavailable. Changes apply to this session only.";return;}
      }
      closeEditor();return;
    }
    if(cmd==="reset"){draft=defaultOrder();selected="";status.textContent="Default order restored. Select Done to save.";render();return;}
    if(cmd==="add"){const id=selected;changeOrder(id,"mine");chooseList("mine");restoreEditorFocus(id,"mine",action("mine"));return;}
    if(cmd==="remove"){const id=selected;changeOrder(id,"available");chooseList("available");restoreEditorFocus(id,"available",search);return;}
    if(cmd==="earlier"||cmd==="later"){const id=selected;move(cmd==="earlier"?-1:1);restoreEditorFocus(id,"mine",action("mine"));}
  });
  sheet.addEventListener("keydown",e=>{
    e.stopPropagation();
    const b=e.target.closest("[data-l-id][data-l-side]");
    if(!b||!e.altKey||!["ArrowUp","ArrowDown"].includes(e.key)||b.dataset.lSide!=="mine")return;
    e.preventDefault();selected=b.dataset.lId;move(e.key==="ArrowUp"?-1:1);restoreEditorFocus(selected,"mine",action("mine"));
  });
  function clearDrop(){
    for(const n of sheet.querySelectorAll("[data-l-drop]"))delete n.dataset.lDrop;
  }
  function dropAt(e){
    const list=e.target.closest("[data-l-list]");
    if(!list)return null;
    const target=list.dataset.lList;
    if(target==="available")return drag.side==="mine"?{node:list,target}:null;
    const b=e.target.closest('[data-l-side="mine"]');
    if(!b)return {node:list,target,before:null};
    const bounds=b.getBoundingClientRect(),after=e.clientX>bounds.x+bounds.width/2;
    const id=b.dataset.lId,ids=visibleOrder();
    return {node:b,target,after,before:after?ids[ids.indexOf(id)+1]??null:id};
  }
  sheet.addEventListener("dragstart",e=>{
    const b=e.target.closest("[data-l-id][data-l-side]");
    if(!b||!draft||!e.dataTransfer)return;
    drag={id:b.dataset.lId,side:b.dataset.lSide};
    e.dataTransfer.setData("text/plain",drag.id);
    e.dataTransfer.effectAllowed="move";
  });
  sheet.addEventListener("dragover",e=>{
    if(!drag)return;
    const dest=dropAt(e);clearDrop();
    if(!dest)return;
    e.preventDefault();e.dataTransfer.dropEffect="move";
    dest.node.dataset.lDrop=dest.node.tagName==="BUTTON"?(dest.after?"after":"before"):"list";
  });
  sheet.addEventListener("dragleave",e=>{if(!sheet.contains(e.relatedTarget))clearDrop();});
  sheet.addEventListener("drop",e=>{
    if(!drag)return;
    const dest=dropAt(e);clearDrop();
    if(dest){e.preventDefault();changeOrder(drag.id,dest.target,dest.before);}
    drag=null;
  });
  sheet.addEventListener("dragend",()=>{drag=null;clearDrop();});
  return {
    open,
    dismiss(){if(sheet.open)closeEditor();if(!inline.hidden)showInline(false);},
    refresh(){if(!inline.hidden&&!sheet.open){readEntries();render();}}
  };
}
