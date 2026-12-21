(() => {
"use strict";
const eps=1e-8, axes=[0,1,2];
const defaults=()=>({mode:"display",outside:"complete",bounds:[[0,1],[0,1],[0,1]],rows:[],vertices:true,centers:false,bonds:false,outsideAtoms:false});
const copy=x=>JSON.parse(JSON.stringify(x));
function checked(value){
 const x=typeof value==="string"?JSON.parse(value):value;
 const d=defaults();
 if(!x||Object.keys(x).some(k=>!Object.hasOwn(d,k))||Object.keys(d).some(k=>k!=="outsideAtoms"&&!Object.hasOwn(x,k))||(Object.hasOwn(x,"outsideAtoms")&&typeof x.outsideAtoms!=="boolean")||
    !["unit","display","custom"].includes(x.mode)||!["inside","complete"].includes(x.outside)||
    !["vertices","centers","bonds"].every(k=>typeof x[k]==="boolean")||
    !Array.isArray(x.bounds)||x.bounds.length!==3||
    !x.bounds.every(b=>Array.isArray(b)&&b.length===2&&b.every(z=>Number.isFinite(z)&&Math.abs(z)<=1e4)&&b[0]<=b[1])||
    !Array.isArray(x.rows)||x.rows.length>64)throw Error("Invalid coordination rules.");

 const ids=new Set();
 for(const r of x.rows){
  if(!r||Object.keys(r).length!==7||
     !["id","center","ligand","min","max","polyhedron","enabled"].every(k=>Object.hasOwn(r,k))||
     typeof r.id!=="string"||!/^[a-zA-Z0-9_-]{1,40}$/.test(r.id)||ids.has(r.id)||
     ![r.center,r.ligand].every(s=>typeof s==="string"&&/^[A-Z][a-z]{0,2}$/.test(s))||
     !Number.isFinite(r.min)||!Number.isFinite(r.max)||r.min<0||r.max<r.min||r.max<=0||r.max>100||
     typeof r.polyhedron!=="boolean"||typeof r.enabled!=="boolean")throw Error("Invalid center, ligand, or distance range.");
  ids.add(r.id);
 }
 return copy({...d,...x});
}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
function solve({atoms,cell,origin,hasCell,pbc,keys,acceptCenter,acceptAtom,displayBounds=[[0,1],[0,1],[0,1]]},input,{automatic=false}={}){
 const cfg=checked(input), enabled=cfg.rows.filter(r=>r.enabled);
 if(!enabled.length&&!automatic)throw Error("Add at least one enabled coordination rule.");
 const elements=new Set(atoms.map(x=>x.symbol));
 for(const r of enabled)if(!elements.has(r.center)||!elements.has(r.ligand))
  throw Error("Rule elements are not present in the current structure: "+r.center+"–"+r.ligand+".");
 const [A,B,C]=cell, determinant=dot(A,cross(B,C));
 if(hasCell&&(!Number.isFinite(determinant)||Math.abs(determinant)<1e-10))throw Error("Invalid lattice for periodic coordination.");
 if(!hasCell&&cfg.mode==="custom")throw Error("Custom fractional bounds require a verified structure cell.");
 const inv=hasCell?[cross(B,C),cross(C,A),cross(A,B)].map(r=>r.map(z=>z/determinant)):null;
 const bounds=cfg.mode==="custom"?cfg.bounds:cfg.mode==="display"?displayBounds:[[0,1],[0,1],[0,1]];
  if(!Array.isArray(bounds)||bounds.length!==3||!bounds.every(b=>Array.isArray(b)&&b.length===2&&b.every(Number.isFinite)&&b[0]<=b[1]))throw Error("Invalid display bounds.");
 const frac=atoms.map(a=>inv?inv.map(r=>dot(r,a.position.map((v,i)=>v-origin[i]))):null);
 const inside=(j,t)=>!inv||bounds.every(([l,h],i)=>frac[j][i]+t[i]>=l-eps&&frac[j][i]+t[i]<=h+eps);
 const range=(lo,hi,k)=>!pbc[k]?[0,0]:[Math.ceil(lo-eps),Math.floor(hi+eps)];
 let budget=1_000_000;
 function each(ranges,fn){
  const count=ranges.reduce((v,r)=>v*Math.max(0,r[1]-r[0]+1),1);
  if(!Number.isSafeInteger(count)||count>budget)throw Error("Rule search is too large. Reduce the bounds or distance range.");
  budget-=count;
  for(let x=ranges[0][0];x<=ranges[0][1];x++)for(let y=ranges[1][0];y<=ranges[1][1];y++)for(let z=ranges[2][0];z<=ranges[2][1];z++)fn([x,y,z]);
 }
 const image=(i,rep)=>{
  const atom=atoms[i], key=String(keys[i]??i)+"@"+rep.join(",");
  return {...atom,key,selKey:key,baseIndex:i,index:i,rep,shift:rep,repKey:rep.join(","),centerInside:inside(i,rep),
   displayOnlyPeriodic:rep.some(Boolean),position:axes.map(j=>atom.position[j]+dot(rep,[A[j],B[j],C[j]]))};
 };
 const bySymbol=new Map();
 atoms.forEach((a,i)=>{if(acceptAtom&&!acceptAtom(a,i))return;if(!bySymbol.has(a.symbol))bySymbol.set(a.symbol,[]);bySymbol.get(a.symbol).push(i);});
 const centers=[], links=new Map();
 if(automatic){
  // Estimate only the first shell. No vendor tables or format-specific presets.
  const radius=4.5, terminal=new Set(["H","D","O","F","Cl","Br","I","At","N","S","Se","Te"]);
  const visible=[...bySymbol.values()].flat(), bins=new Map();
  const bucket=position=>position.map(x=>Math.floor(x/radius));
  const padding=inv?.map(r=>Math.hypot(...r)*radius);
  for(const j of visible){
   each(axes.map(k=>inv?range(bounds[k][0]-frac[j][k]-(cfg.outside==="inside"?0:padding[k]),bounds[k][1]-frac[j][k]+(cfg.outside==="inside"?0:padding[k]),k):[0,0]),t=>{
    if(cfg.outside==="inside"&&!inside(j,t))return;
    const b=image(j,t), k=bucket(b.position).join(",");
    if(!bins.has(k))bins.set(k,[]);
    bins.get(k).push(b);
   });
  }
  let comparisons=2_000_000;
  for(const i of visible){
   const sym=atoms[i].symbol;
   if(sym==="H"||sym==="D"||(acceptCenter&&!acceptCenter(atoms[i],i)))continue;
   each(axes.map(k=>inv?range(bounds[k][0]-frac[i][k],bounds[k][1]-frac[i][k],k):[0,0]),t=>{
    if(!inside(i,t))return;
    const a=image(i,t), grid=bucket(a.position), nearest=[];
    for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
     const near=bins.get([grid[0]+x,grid[1]+y,grid[2]+z].join(","));
     if(!near)continue;
     for(const b of near){
      if(--comparisons<0)throw Error("Automatic coordination is too large. Narrow the drawing bounds.");
      const distance=Math.hypot(...a.position.map((v,k)=>v-b.position[k]));
      if(distance>eps&&distance<=radius+eps)nearest.push({b,distance});
     }
    }
    nearest.sort((x,y)=>x.distance-y.distance||x.b.key.localeCompare(y.b.key));
    if(!nearest.length)return;
    const min=nearest[0].distance;
    // Prevent a neighboring cation from making a terminal ligand look like a second center.
    if(terminal.has(sym)&&nearest.some(({b,distance})=>!terminal.has(b.symbol)&&distance<=1.20*min))return;
    const unlike=nearest.filter(({b,distance})=>b.symbol!==sym&&terminal.has(b.symbol)&&!["H","D"].includes(b.symbol)&&distance<=1.35*min);
    const pool=terminal.has(sym)||!unlike.length?nearest:nearest.filter(({b})=>b.symbol!==sym&&terminal.has(b.symbol)&&!["H","D"].includes(b.symbol));
    const shell=[pool[0]];
    for(let j=1;j<pool.length;j++){
     const previous=pool[j-1].distance, current=pool[j].distance;
     if(current-previous>Math.max(.14,.10*previous)||current>1.35*pool[0].distance+eps)break;
     shell.push(pool[j]);
    }
    // Extend a flat or incomplete first shell by one nearby ligand group.
    // Preserve distinct shells in already three-dimensional environments.
    const rank3=items=>{
     if(items.length<4)return false;
     const p=items[0].b.position, rel=items.slice(1).map(x=>x.b.position.map((v,k)=>v-p[k]));
     return rel.some((u,i)=>rel.slice(i+1).some((v,j)=>rel.slice(i+j+2).some(w=>Math.abs(dot(cross(u,v),w))>1e-8)));
    };
    if(shell.length>=3&&!rank3(shell)&&shell.length<pool.length){
     const next=pool[shell.length], last=shell[shell.length-1].distance;
     const species=new Set(shell.map(x=>x.b.symbol));
     if(next.distance<=1.30*pool[0].distance+eps&&next.distance-last<=Math.max(.20,.22*last)&&species.has(next.b.symbol)){
      const group=pool.slice(shell.length).filter(x=>x.distance<=next.distance+Math.max(.05,.03*next.distance)&&species.has(x.b.symbol));
      const extended=[...shell,...group];
      if(extended.length<=24&&rank3(extended))shell.push(...group);
     }
    }
    if(shell.length<4||shell.length>24)return; // Not an unambiguous, small coordination cage.
    const ligands=shell.map(({b,distance})=>({...b,distance}));
    if(centers.length>=6000)throw Error("Too many automatic polyhedra. Narrow the drawing bounds.");
    centers.push({a,ligands});
    for(const {b} of shell){
     const key=[a.key,b.key].sort().join("|");
     if(!links.has(key))links.set(key,{a,b});
    }
   });
  }
  return {centers,links:[...links.values()],automatic:true};
 }

 for(const [center,idx] of bySymbol){
  const rules=enabled.filter(r=>r.center===center);if(!rules.length)continue;
  for(const i of idx){
   if(acceptCenter&&!acceptCenter(atoms[i],i))continue;
   each(axes.map(k=>inv?range(bounds[k][0]-frac[i][k],bounds[k][1]-frac[i][k],k):[0,0]),t=>{
    if(!inside(i,t))return;
    const a=image(i,t), neighbors=new Map(), cf=inv?frac[i].map((v,k)=>v+t[k]):null;
    for(const r of rules){
     const delta=inv?.map(v=>Math.hypot(...v)*r.max);
     for(const j of bySymbol.get(r.ligand)||[]){
      each(axes.map(k=>inv?range(cf[k]-frac[j][k]-delta[k],cf[k]-frac[j][k]+delta[k],k):[0,0]),s=>{
       if(cfg.outside==="inside"&&!inside(j,s))return;
       const b=image(j,s);if(a.key===b.key)return;
       const d=Math.hypot(...a.position.map((v,k)=>v-b.position[k]));
       if(d<=eps||d+eps<r.min||d>r.max+eps)return;
       const key=[a.key,b.key].sort().join("|");
       if(!links.has(key))links.set(key,{a,b});
       if(r.polyhedron&&!neighbors.has(b.key))neighbors.set(b.key,{...b,distance:d});
      });
     }
    }
    if(neighbors.size){
     if(centers.length>=6000)throw Error("Too many polyhedra. Reduce the drawing bounds.");
     const ligands=[...neighbors.values()].sort((x,y)=>x.distance-y.distance||x.key.localeCompare(y.key));
     if(ligands.length>64)throw Error("Too many ligands at one center. Reduce the upper distance limit.");
     centers.push({a,ligands});
    }
   });
  }
 }
 return {centers,links:[...links.values()]};
}
const vestaKey="pqv.polyhedra.vesta-style.v1";
const elementToken=/^[A-Z][a-z]{0,2}$/;
function parseVestaStyle(raw){
 if(typeof raw!=="string"||raw.length>524288)throw Error("Default settings file is too large.");
 const lines=raw.replace(/^\uFEFF/,"").split(/\r?\n/), start=lines.findIndex(line=>line.trim()==="SBOND");
 if(start<0)throw Error("No SBOND table. Choose style.ini or style/default.ini.");
 const out=[];let end=false;
 for(let i=start+1;i<lines.length;i++){
  const line=lines[i].trim();if(!line)continue;
  const p=line.split(/\s+/);
  if(/^0(?:\s+0)*$/.test(line)){end=true;break;}
  if(p.length!==10||!/^[1-9]\d*$/.test(p[0])||!p.slice(5).every(s=>/^[0-9]+$/.test(s)))throw Error("Unsupported SBOND row "+(i+1)+".");
  const [center,ligand]=p.slice(1,3), min=Number(p[3]), max=Number(p[4]);
  if(!p.slice(3,5).every(x=>/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(x))||!Number.isFinite(min)||!Number.isFinite(max)||min<0||max<min||max<=0||max>100)throw Error("Invalid distance on SBOND row "+(i+1)+".");
  out.push({center,ligand,min,max,directional:p[5]==="0"&&p[6]==="1",polyhedron:p[7]==="1"});
  if(out.length>4096)throw Error("Too many SBOND rows.");
 }
 if(!end||!out.length)throw Error("Missing or empty SBOND table.");
 return out;
}
function matchVestaStyle(profile,symbols){
 const have=new Set(symbols), matches=profile.filter(r=>have.has(r.center)&&have.has(r.ligand)), live=matches.filter(r=>r.directional&&r.polyhedron&&elementToken.test(r.center)&&elementToken.test(r.ligand));
 const rows=[...new Map(live.map(r=>[JSON.stringify([r.center,r.ligand,r.min,r.max]),r])).values()].map((r,i)=>({id:"vesta-auto-"+(i+1),center:r.center,ligand:r.ligand,min:r.min,max:r.max,polyhedron:true,enabled:true}));
 return {rows,skipped:matches.length-live.length};
}
const widgets=new WeakMap();
function mount(root,callbacks){
 if(!root)return null;
 if(widgets.has(root))return widgets.get(root);
 const doc=root.ownerDocument, modeRow=root.closest(".foldTabBody").querySelector(".pqvRulesModes");
 const e=(tag,text,attrs={})=>{const el=doc.createElement(tag);if(text)el.textContent=text;for(const [k,v]of Object.entries(attrs))el.setAttribute(k,String(v));return el;};
 const line=(name,node)=>{if(!node.hasAttribute("aria-label"))node.setAttribute("aria-label",name);const row=e("label",null,{class:"pqvRulesLine"});row.append(e("span",name),node);return row;};
 const btn=(title,aria)=>e("button",title,{type:"button",...(aria?{"aria-label":aria}:{})});
 const select=opts=>{const n=e("select");for(const [value,label]of opts)n.append(e("option",label,{value}));return n;};
 const number=(value,aria)=>{const n=e("input",null,{type:"number",inputmode:"decimal",step:"any",value});if(aria)n.setAttribute("aria-label",aria);return n;};
 const list=e("tbody"), table=e("table",null,{class:"pqvRulesTable","aria-label":"Coordination rules"}), hr=e("tr");
 for(const x of ["Center","Ligand","Range (Å)",""])hr.append(e("th",x,{scope:"col"}));
 const thead=e("thead");thead.append(hr);table.append(thead,list);
 const block=e("div",null,{class:"pqvRulesHeader"}),add=btn("+ Add rule","Add rule");block.append(e("strong","Rules"),add);
 const styleFile=e("input",null,{type:"file",accept:".ini,text/plain",hidden:true}), loadStyle=btn("Default…"), source=e("div",null,{role:"status",class:"pqvRulesState"});
 let profile=null, sourceName="";
 try{
  const saved=JSON.parse(doc.defaultView.localStorage.getItem(vestaKey)||"null");
  if(saved){profile=parseVestaStyle(saved.data);sourceName=saved.name;}
 }catch{}
 loadStyle.onclick=()=>styleFile.click();
 styleFile.onchange=async()=>{
  const file=styleFile.files[0];styleFile.value="";
  if(!file)return;
  try{
   if(file.size>524288)throw Error("Default settings file is too large.");
   const data=await file.text(), entries=parseVestaStyle(data);
   profile=entries;sourceName=file.name;render();
   try{doc.defaultView.localStorage.setItem(vestaKey,JSON.stringify({data,name:sourceName}));}
   catch{source.textContent+=" · This session only.";}
  }catch(err){source.textContent=err.message;}
 };
 const bounds=e("details",null,{open:true,class:"pqvRulesBoundary"});bounds.append(e("summary","Boundary"));
 const unit=select([["display","Displayed supercell"],["unit","Unit cell"],["custom","Custom"]]),outside=select([["complete","Complete ligands"],["inside","Inside only"]]);
 const limits=e("div",null,{class:"pqvRulesAxes"});
 const boxes=axes.map((i)=>{
  const axis="xyz"[i], l=number(0,axis+" minimum"), h=number(1,axis+" maximum");
  const row=e("div",null,{class:"pqvRulesAxis"});row.append(e("strong",axis),l,e("span","to"),h);limits.append(row);return [l,h];
 });
 bounds.append(line("Range",unit),limits,line("Outside",outside));
 const label=e("div",null,{role:"status",class:"pqvRulesState"});
 const style=e("div",null,{class:"pqvRulesAppearance"});style.append(e("strong","Display"));
 const toggles={};
 for(const [k,t] of [["vertices","Vertices"],["centers","Centers"],["bonds","Bonds"]]){
  const input=e("input",null,{type:"checkbox"});toggles[k]=input;const item=e("label");item.append(input,e("span",t));style.append(item);
 }
 const faceFlags={};
 for(const [k,t] of [["showEdges","Edges"],["showFaces","Faces"]]){
  const input=e("input",null,{type:"checkbox"});faceFlags[k]=input;
  const row=e("label");row.append(input,e("span",t));style.insertBefore(row,style.querySelector("label"));
 }
 block.insertBefore(loadStyle,add);
 root.append(block,styleFile,source,table,bounds,style,label);
 const modal=e("dialog",null,{class:"pqvRulesDialog","aria-labelledby":"pqvRulesEditTitle"});
 const head=e("h2","Edit rule",{id:"pqvRulesEditTitle"}),form=e("form");
 const center=select([]),ligand=select([]),min=number(0),max=number(2.4);
 min.min=max.min="0";max.max="100";min.required=max.required=true;
 const controls=e("div",null,{class:"pqvRulesEditor"});
 controls.append(line("Center",center),line("Ligand",ligand),line("Min (Å)",min),line("Max (Å)",max));
 const poly=e("input",null,{type:"checkbox"}),active=e("input",null,{type:"checkbox"}), checks=e("div",null,{class:"pqvRulesAppearance"});
 checks.append(line("Build polyhedron",poly),line("Enabled",active));
 const actions=e("div",null,{class:"pqvRulesActions"}),remove=btn("Remove"),cancel=btn("Cancel"),save=e("button","Save rule",{type:"submit",class:"pqvRulesPrimary"}),error=e("p",null,{role:"alert"});
 actions.append(remove,cancel,save);form.append(controls,checks,error,actions);modal.append(head,form);doc.body.append(modal);
 let draft, baseline="", displayedMode, edit=-1, trigger;
 const isAuto=r=>/^vesta-auto-[1-9][0-9]*$/.test(r.id);
 const useProfile=()=>!!profile&&draft.rows.every(isAuto);
 function keepAsManual(){
  const ids=new Set(draft.rows.map(r=>r.id));
  for(const r of draft.rows.filter(isAuto)){
   let id="kept-"+r.id;
   while(ids.has(id))id="r-"+Math.random().toString(36).slice(2);
   r.id=id;ids.add(id);
  }
 }
 function render(){
  const c=callbacks.get(), sig=JSON.stringify(c.ruleSet);
  if(!draft||baseline!==sig||displayedMode!==c.mode){draft=copy(c.ruleSet);baseline=sig;displayedMode=c.mode;}
  for(const n of modeRow.querySelectorAll("[data-pqv-poly-mode]"))n.setAttribute("aria-pressed",n.dataset.pqvPolyMode===c.mode);
  root.hidden=c.mode!=="rules";
  for(const id of ["polyCenterElements","polyLigandElements","polyCutoff","polyUsePeriodic","polyShowFaces","polyShowEdges"]){
   const el=doc.getElementById(id)?.closest("label");if(el)el.hidden=!root.hidden;
  }
  const set=doc.getElementById("polySetCentersBtn");if(set)set.hidden=!root.hidden;
  root.closest(".foldTabBody").classList.toggle("pqvPolyRulesActive",!root.hidden);
  const matches=profile?matchVestaStyle(profile,callbacks.symbols()):null;
  source.textContent=matches?sourceName+" · "+matches.rows.length+" matching polyhedra rules"+(matches.skipped?" · "+matches.skipped+" bond-only or unsupported rules skipped":"")+(!useProfile()?" · Existing rules kept":matches.rows.length?" · Build to use":""):"";
  list.replaceChildren();
  for(const [i,r] of draft.rows.entries()){
   const tr=e("tr");for(const x of [r.center,r.ligand,r.min+"–"+r.max])tr.append(e("td",x));
   const td=e("td"), b=btn("✎","Edit "+r.center+"–"+r.ligand+" rule");b.onclick=()=>open(i,b);td.append(b);tr.append(td);tr.classList.toggle("pqvRuleOff",!r.enabled);list.append(tr);
  }
  unit.value=draft.mode;outside.value=draft.outside;limits.hidden=draft.mode!=="custom";
  for(const [i,p] of boxes.entries())for(const [j,n] of p.entries())if(doc.activeElement!==n)n.value=draft.bounds[i][j];
  for(const k of Object.keys(toggles))toggles[k].checked=draft[k];
  for(const k of Object.keys(faceFlags))faceFlags[k].checked=!!c[k];
  label.textContent=changed()?(callbacks.built()?"Unapplied rules · showing the last build":"Unapplied rules"):draft.rows.length?"":"Automatic coordination. Add a rule to specify exact distances.";
 }
 function changed(){return JSON.stringify(draft)!==baseline;}
 function open(i,from){
  edit=i;trigger=from;const symbols=callbacks.symbols();
  if(!symbols.length){label.textContent="Load a structure first.";return;}
  const r=draft.rows[i]||{center:symbols[0],ligand:symbols.includes("O")?"O":symbols[0],min:0,max:2.4,polyhedron:true,enabled:true};
  for(const [el,v] of [[center,r.center],[ligand,r.ligand]]){
   el.replaceChildren(...[...new Set([...symbols,v])].map(s=>e("option",s,{value:s})));el.value=v;
  }
  min.value=r.min;max.value=r.max;poly.checked=r.polyhedron;active.checked=r.enabled;
  head.textContent=i<0?"Add rule":"Edit rule";remove.hidden=i<0;error.textContent="";modal.showModal();
 }
 add.onclick=()=>open(-1,add);
 cancel.onclick=()=>modal.close();
 modal.addEventListener("close",()=>{if(trigger?.isConnected)trigger.focus({preventScroll:true});else add.focus({preventScroll:true});});
 remove.onclick=()=>{draft.rows.splice(edit,1);keepAsManual();modal.close();render();};
 form.onsubmit=event=>{
  event.preventDefault();
  const row={id:edit<0?"r"+Date.now().toString(36)+Math.random().toString(36).slice(2,6):draft.rows[edit].id,center:center.value,ligand:ligand.value,min:min.valueAsNumber,max:max.valueAsNumber,polyhedron:poly.checked,enabled:active.checked};
  if(!Number.isFinite(row.min)||!Number.isFinite(row.max)||row.min<0||row.min>row.max||row.max<=0){error.textContent="Enter 0 ≤ Min ≤ Max, with Max greater than zero.";return;}
  if(edit<0){if(draft.rows.length>=64){error.textContent="At most 64 rules can be added.";return;}draft.rows.push(row);}else draft.rows[edit]=row; keepAsManual();
  modal.close();render();
 };
 unit.onchange=()=>{draft.mode=unit.value;render();};outside.onchange=()=>{draft.outside=outside.value;render();};
 for(const [i,b]of boxes.entries())for(const [j,n]of b.entries())n.addEventListener("change",()=>{draft.bounds[i][j]=n.valueAsNumber;label.textContent="Unapplied rules · showing the last build";});
 for(const k of Object.keys(toggles))toggles[k].onchange=()=>{
  draft[k]=toggles[k].checked;
  if(callbacks.display(k,draft[k])){const c=callbacks.get();baseline=JSON.stringify(c.ruleSet);}
  render();
 };
 for(const k of Object.keys(faceFlags))faceFlags[k].onchange=()=>{callbacks.appearance(k,faceFlags[k].checked);render();};
 modeRow.onclick=event=>{const target=event.target.closest("[data-pqv-poly-mode]");if(target){callbacks.mode(target.dataset.pqvPolyMode);render();}};
 const build=root.closest(".foldTabBody").querySelector("#buildPolyhedraBtn");
 build.addEventListener("click",event=>{
  if(callbacks.get().mode!=="rules")return;
  event.preventDefault();event.stopImmediatePropagation();
  for(const [i,p] of boxes.entries())if(draft.mode==="custom")for(const [j,n] of p.entries())draft.bounds[i][j]=n.valueAsNumber;
   try{
    const fromProfile=useProfile();
    const proposed=fromProfile?matchVestaStyle(profile,callbacks.symbols()).rows:[];

    const cfg=checked(proposed.length?{...draft,rows:proposed}:draft);
    if(!callbacks.apply(cfg))throw Error("Rules were not applied. Check the status.");render();
   }
  catch(err){label.textContent=err.message;}
 },true);
 const api={render,changed,defaultRows:symbols=>profile?matchVestaStyle(profile,symbols).rows:[]};widgets.set(root,api);render();return api;
}
const glStates=new WeakMap();
function draw(gl,view,proj,scene,flags,px){
 if(!scene)return;
 let st=glStates.get(gl);
 if(!st||!gl.isProgram(st.p)){
  const make=(type,src)=>{const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const msg=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw Error(msg);}return sh;};
  const v=make(gl.VERTEX_SHADER,`#version 300 es
  layout(location=0) in vec3 pos;layout(location=1) in vec3 rgb;uniform mat4 v,p;uniform float px;out vec3 color;
  void main(){gl_Position=p*v*vec4(pos,1.0);gl_Position.z-=0.00025*gl_Position.w;color=rgb;gl_PointSize=px;}`);
  const f=make(gl.FRAGMENT_SHADER,`#version 300 es
  precision mediump float;in vec3 color;uniform bool point;out vec4 outColor;
  void main(){if(!point){outColor=vec4(color,1.0);return;}vec2 uv=gl_PointCoord*2.0-1.0;float z=dot(uv,uv);if(z>=1.0)discard;float l=0.58+0.42*max(0.0,dot(normalize(vec3(-0.4,0.5,1.0)),vec3(uv,sqrt(1.0-z))));outColor=vec4(color*l,1.0);}`);
  const p=gl.createProgram();gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const msg=gl.getProgramInfoLog(p);gl.deleteProgram(p);throw Error(msg);}
  st={p,vao:gl.createVertexArray(),b:gl.createBuffer(),view:gl.getUniformLocation(p,"v"),proj:gl.getUniformLocation(p,"p"),px:gl.getUniformLocation(p,"px"),point:gl.getUniformLocation(p,"point")};glStates.set(gl,st);
 }
 if(!flags.vertices&&!flags.centers&&!flags.bonds)return;
 const prev=gl.getParameter(gl.VERTEX_ARRAY_BINDING), prevBuf=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
 gl.useProgram(st.p);gl.uniformMatrix4fv(st.view,false,view);gl.uniformMatrix4fv(st.proj,false,proj);
 gl.bindVertexArray(st.vao);gl.bindBuffer(gl.ARRAY_BUFFER,st.b);
 gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
 const signature=String(flags.vertices)+String(flags.centers)+String(flags.bonds);
 if(st.last!==scene||st.signature!==signature){
  const data=[], groups=[];
  for(const [enabled,arr,mode]of [[flags.bonds,scene.bonds,gl.LINES],[flags.centers,scene.centers,gl.POINTS],[flags.vertices,scene.vertices,gl.POINTS]]){
   if(enabled&&arr.length){groups.push([mode,data.length/6,arr.length/6]);for(const n of arr)data.push(n);}
  }
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);st.groups=groups;st.last=scene;st.signature=signature;
 }
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);
 for(const [mode,first,n]of st.groups){gl.uniform1i(st.point,mode===gl.POINTS?1:0);gl.uniform1f(st.px,px);if(mode===gl.LINES)gl.lineWidth(1);gl.drawArrays(mode,first,n);}
 gl.bindVertexArray(prev);gl.bindBuffer(gl.ARRAY_BUFFER,prevBuf);
}
function csv(meshes){
 const rows=["center_index,center_symbol,center_a,center_b,center_c,ligand_index,ligand_symbol,ligand_a,ligand_b,ligand_c,distance_A,coordination_number,volume_A3,distortion_index"];
 for(const m of meshes)for(const l of m.ligands)rows.push([m.centerAtomIndex+1,m.centerSymbol,...m.centerRep,l.index+1,l.symbol,...l.shift,l.distance,m.coordinationNumber,m.stats.volume,m.stats.distortionIndex].join(","));
 return rows.join("\n")+"\n";
}
function release(gl){
 const st=glStates.get(gl);if(!st)return;
 gl.deleteBuffer(st.b);gl.deleteVertexArray(st.vao);gl.deleteProgram(st.p);glStates.delete(gl);
}
window.PQVPolyRules=Object.freeze({defaults,checked,solve,mount,draw,csv,release,parseVestaStyle,matchVestaStyle});
})();
