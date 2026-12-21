// Plugin presentation and enable preferences; lifecycle is delegated to Main.
import {sliceParameterSchemas} from "../plugins/slice/parameters.js";
const levels=["basic","advanced","expert"];
const states=new WeakMap();
const controls=new Set();
const filtered="pqvPluginUiFiltered";
// Section markers are local presentation preferences, not model or scene settings.
const sectionMarkerKey="pqviewer.develop.section-markers.v1";
const markerDefaults=Object.freeze({icon:"none",colorMode:"auto",color:"#9278b6",size:"medium",opacity:100});
const markerSizes=Object.freeze({small:".75em",medium:".9em",large:"1.1em"});
const markerSvgs=Object.freeze({
  sakura:'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="-14 -14 28 28"><defs><mask id="cut" maskUnits="userSpaceOnUse" x="-15" y="-15" width="30" height="30"><rect x="-15" y="-15" width="30" height="30" fill="white"/></mask></defs><g fill="currentColor" mask="url(#cut)"><path d="M0,-2 C-3,-4 -5,-8 -3,-11 Q-1,-13 0,-10 Q1,-13 3,-11 C5,-8 3,-4 0,-2Z" transform="rotate(0)"/><path d="M0,-2 C-3,-4 -5,-8 -3,-11 Q-1,-13 0,-10 Q1,-13 3,-11 C5,-8 3,-4 0,-2Z" transform="rotate(72)"/><path d="M0,-2 C-3,-4 -5,-8 -3,-11 Q-1,-13 0,-10 Q1,-13 3,-11 C5,-8 3,-4 0,-2Z" transform="rotate(144)"/><path d="M0,-2 C-3,-4 -5,-8 -3,-11 Q-1,-13 0,-10 Q1,-13 3,-11 C5,-8 3,-4 0,-2Z" transform="rotate(216)"/><path d="M0,-2 C-3,-4 -5,-8 -3,-11 Q-1,-13 0,-10 Q1,-13 3,-11 C5,-8 3,-4 0,-2Z" transform="rotate(288)"/></g></svg>',
  uguisu:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="11" cy="10" r="7.5" fill="currentColor" opacity="1"/><circle cx="5" cy="15" r="4" fill="currentColor" opacity="0.76"/><circle cx="17" cy="17" r="5" fill="currentColor" opacity="0.9"/></svg>',
  rabbit:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><ellipse cx="8" cy="7" rx="2.5" ry="6" transform="rotate(-12 8 7)"/><ellipse cx="15" cy="7" rx="2.5" ry="6" transform="rotate(12 15 7)"/><ellipse cx="12" cy="16" rx="8" ry="7"/></svg>'
});
const markerImages=Object.freeze(Object.fromEntries(Object.entries(markerSvgs).map(([id,svg])=>[id,'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")'])));
const markerNames=Object.freeze({none:"None",sakura:"Sakura",uguisu:"Molecule",rabbit:"Rabbit"});
let markerPrefs;
function sectionMarkerPreference(raw={}){
  return {
    icon:Object.hasOwn(markerNames,raw?.icon)?raw.icon:markerDefaults.icon,
    colorMode:["auto","accent","custom"].includes(raw?.colorMode)?raw.colorMode:markerDefaults.colorMode,
    color:typeof raw?.color==="string"&&/^#[0-9a-f]{6}$/i.test(raw.color)?raw.color:markerDefaults.color,
    size:Object.hasOwn(markerSizes,raw?.size)?raw.size:markerDefaults.size,
    opacity:Number.isFinite(raw?.opacity)?Math.min(100,Math.max(0,Math.round(raw.opacity))):markerDefaults.opacity
  };
}
function readSectionMarkers(win){
  try{return sectionMarkerPreference(JSON.parse(win.localStorage.getItem(sectionMarkerKey)||"{}"));}
  catch{return sectionMarkerPreference();}
}
function updateSectionMarkerRoots(){
  for(const root of controls){
    if(root.isConnected&&!root.ownerDocument.defaultView?.closed)applySectionMarkers(root,states.get(root));
  }
}
function setSectionMarkers(patch){
  markerPrefs=sectionMarkerPreference({...markerPrefs,...patch});
  try{document.defaultView.localStorage.setItem(sectionMarkerKey,JSON.stringify(markerPrefs));}catch{/* Keep session preferences if storage is unavailable. */}
  updateSectionMarkerRoots();
}
function applySectionMarkers(root,state){
  if(!state?.markerPanel||!markerPrefs)return;
  const p=markerPrefs,accent=document.documentElement.style.getPropertyValue("--helpAccent").trim();
  const markerColor=p.colorMode==="custom"?p.color:p.colorMode==="accent"&&/^#[0-9a-f]{6}$/i.test(accent)?accent:p.colorMode==="accent"?"#1976d2":themeRole("marker");
  const signature=JSON.stringify([p,markerColor]);
  if(state.markerSignature===signature)return;
  state.markerSignature=signature;
  root.dataset.pqvMarker=p.icon;
  root.style.setProperty("--pqv-marker-image",markerImages[p.icon]||"none");
  root.style.setProperty("--pqv-marker-size",markerSizes[p.size]);
  root.style.setProperty("--pqv-marker-opacity",String(p.opacity/100));
  root.style.setProperty("--pqv-marker-color",markerColor);
  root.style.setProperty("--pqv-marker-tab-color",p.colorMode==="auto"?"currentColor":markerColor);
  const panel=state.markerPanel;
  for(const button of panel.querySelectorAll("[data-pqv-marker-choice]"))button.setAttribute("aria-pressed",String(button.dataset.pqvMarkerChoice===p.icon));
  for(const field of panel.querySelectorAll("[data-pqv-marker-setting]")){
    const value=String(p[field.dataset.pqvMarkerSetting]);
    if(field.value!==value)field.value=value;
  }
  panel.querySelector('[data-pqv-marker-setting="color"]').disabled=p.colorMode!=="custom";
  panel.querySelector("[data-pqv-marker-percent]").textContent=p.opacity+"%";
}

const markerHeadingSelector=".foldTab>summary,.subTitle,h5,.lb-heading";
function mountHeadingMarkers(root){
  const doc=root.ownerDocument;
  // Keep the ornament out of heading text, tab matching, and accessible names.
  function sync(){
    for(const heading of root.querySelectorAll(":scope > .grp :is("+markerHeadingSelector+")")){
      const text=[...heading.childNodes].filter(n=>n.nodeType===3||n.nodeType===1&&!n.matches("button,svg,i[data-pqv-heading-marker],[aria-hidden=true]")).map(n=>n.textContent).join(" ").trim();
      const use=!!text&&!/^<[^<>]+>$/.test(text)&&!heading.closest("#pqvSectionMarkers,[data-pq-section=Help],.pqvUsageBox,.surfaceQuickGuide");
      const existing=heading.querySelector(":scope > [data-pqv-heading-marker]");
      if(!use){existing?.remove();continue;}
      if(existing)continue;
      const ornament=doc.createElement("i");
      ornament.dataset.pqvHeadingMarker="";ornament.setAttribute("aria-hidden","true");
      heading.prepend(ornament);
    }
  }
  sync();
  let pending=false;
  const observer=new doc.defaultView.MutationObserver(records=>{
    if(pending||!records.some(r=>r.target.nodeType===1&&
      (r.target.matches(markerHeadingSelector)&&[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===3||n.nodeType===1&&!n.hasAttribute("data-pqv-heading-marker"))||
       [...r.addedNodes].some(n=>n.nodeType===1&&(n.matches(markerHeadingSelector)||n.querySelector(markerHeadingSelector))))))return;
    pending=true;queueMicrotask(()=>{pending=false;sync();});
  });
  observer.observe(root,{childList:true,subtree:true});
}
function mountSectionMarkers(root,state){
  if(!markerPrefs)markerPrefs=readSectionMarkers(document.defaultView);
  const doc=root.ownerDocument;
  let panel=root.querySelector("#pqvSectionMarkers");
  if(!panel){
    const group=groups(root).find(g=>titleOf(g)==="Appearance / Rendering");
    const grid=group?.querySelector(":scope > .grid");if(!grid)return;
    panel=doc.createElement("details");panel.className="foldTab";panel.id="pqvSectionMarkers";
    panel.innerHTML='<summary>Section markers</summary><div class="foldTabBody"><div class="pqvMarkerGallery" role="group" aria-label="Section marker icon">'+
      Object.entries(markerNames).map(([id,label])=>'<button type="button" data-pqv-marker-choice="'+id+'" aria-pressed="false"><span class="pqvMarkerSwatch" aria-hidden="true">'+(id==="none"?"—":"")+'</span><span>'+label+'</span></button>').join("")+
      '</div><div class="pqvMarkerPreview" aria-label="Section marker preview"><p>Shown on section headings and active section tabs. Labels in angle brackets are left plain.</p><div><span class="pqvMarkerHeadingExample">Heading</span><span class="pqvMarkerTabExample">Active tab</span></div></div><div class="pqvMarkerRows"><label>Color <select data-pqv-marker-setting="colorMode"><option value="auto">Auto</option><option value="accent">Accent</option><option value="custom">Custom</option></select><input type="color" data-pqv-marker-setting="color" aria-label="Custom section marker color" value="#9278b6"></label><label>Size <select data-pqv-marker-setting="size"><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></label><label>Opacity <input type="range" data-pqv-marker-setting="opacity" min="0" max="100" step="1" value="100"><output data-pqv-marker-percent>100%</output></label><button type="button" data-pqv-marker-reset>Reset</button></div></div>';
    grid.append(panel);
  }
  state.markerPanel=panel;
  for(const b of panel.querySelectorAll("[data-pqv-marker-choice]")){
    const icon=b.querySelector(".pqvMarkerSwatch");
    if(icon&&markerImages[b.dataset.pqvMarkerChoice])icon.style.setProperty("--pqv-gallery-image",markerImages[b.dataset.pqvMarkerChoice]);
  }
  // These controls have no scientific command IDs; handle them entirely in this panel.
  panel.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;
    if(b.hasAttribute("data-pqv-marker-reset")){e.stopPropagation();setSectionMarkers(markerDefaults);}
    else if(b.dataset.pqvMarkerChoice){e.stopPropagation();setSectionMarkers({icon:b.dataset.pqvMarkerChoice});}
  });
  const edit=e=>{
    const field=e.target,key=field.dataset.pqvMarkerSetting;if(!key)return;
    e.stopPropagation();setSectionMarkers({[key]:key==="opacity"?Number(field.value):field.value});
  };
  panel.addEventListener("input",edit);panel.addEventListener("change",edit);
  applySectionMarkers(root,state);
}
if(typeof window!=="undefined"){
  window.addEventListener("storage",e=>{
    if(e.key===sectionMarkerKey){markerPrefs=readSectionMarkers(window);updateSectionMarkerRoots();}
  });
  // The detached panel does not inherit the main document’s runtime accent variable.
  new window.MutationObserver(()=>{if(markerPrefs?.colorMode==="accent")updateSectionMarkerRoots();}).observe(document.documentElement,{attributes:true,attributeFilter:["style"]});
}

// UI-only color roles never enter the scientific scene configuration or history.
const uiThemeKey="pqviewer.develop.ui-theme.v1",uiThemeDefault="lavender";
const uiThemeRoles=["accent","strong","strong2","soft","soft2","bg","surface","input","ink","line","muted","marker","activeText"];
const uiThemes={
  lavender:["Lavender","#7226dc","#6521d5","#9134e8","#f2ecff","#e6d6ff","#fcfcff","#ffffff","#fafaff","#19172c","#d6d7e9","#776e89","#9278b6","#ffffff"],
  sakura:["Sakura","#c56687","#a94970","#bd587d","#fcebf0","#f7dce6","#fffafc","#ffffff","#fff7fa","#36232c","#e7ced7","#876476","#c07894","#ffffff"],
  mint:["Mint","#308f7d","#237666","#308f7d","#ebf8f3","#cdede4","#f7fcfa","#ffffff","#f5fcf9","#1d342e","#c9e2da","#527d70","#5caa97","#ffffff"],
  ocean:["Ocean","#3579c7","#2865a8","#3579c7","#edf5ff","#d9e8fa","#f8faff","#ffffff","#f5f9ff","#1b304b","#c9dbea","#647e9a","#6899cd","#ffffff"],
  matcha:["Matcha","#768c48","#5f7636","#748a43","#f2f5e9","#e4ebd6","#fafbf6","#ffffff","#f8faef","#2a3320","#d7dec7","#6e7c55","#8fa65a","#ffffff"],
  peach:["Peach","#cc805c","#a95a3b","#bb6b47","#fff0e9","#f8e1d5","#fffaf7","#ffffff","#fff7f2","#3e2b23","#ead2c6","#92705e","#d0957a","#ffffff"],
  graphite:["Graphite","#626b7d","#4e596a","#626b7d","#f1f3f6","#e2e5eb","#fafafc","#ffffff","#f6f7f9","#242a35","#d5d9e0","#6f7785","#8993a4","#ffffff"],
  midnight:["Midnight","#a994e8","#a994e8","#c1aff6","#39324f","#463a60","#24222d","#2d293b","#332e43","#f0ecfa","#514962","#b6adc9","#c2a9ef","#24222d"],
  legacy:["Legacy","#1976d2","#1976d2","#1976d2","#eaf2f9","#e0ecf7","#fbfbfb","#ffffff","#ffffff","#222222","#cccccc","#666666","#1976d2","#ffffff"]
};
const themeDocuments=new Set();
const validUiTheme=id=>Object.hasOwn(uiThemes,id)?id:uiThemeDefault;
function readUiTheme(){
  try{return validUiTheme(document.defaultView.localStorage.getItem(uiThemeKey));}
  catch{return uiThemeDefault;}
}
let uiTheme=typeof document==="undefined"?uiThemeDefault:readUiTheme();
function themeRole(role){return uiThemes[uiTheme][1+uiThemeRoles.indexOf(role)];}
function applyUiThemeDocument(doc){
  if(!doc?.documentElement||doc.defaultView?.closed)return;
  themeDocuments.add(doc);
  const html=doc.documentElement;
  html.dataset.pqvUiTheme=uiTheme;
  for(const role of uiThemeRoles)html.style.setProperty("--pqv-ui-"+role,themeRole(role));
  for(const b of doc.querySelectorAll("[data-pqv-ui-theme-choice]"))b.setAttribute("aria-pressed",String(b.dataset.pqvUiThemeChoice===uiTheme));
}
function updateUiThemes(){
  for(const doc of themeDocuments){
    if(!doc.defaultView||doc.defaultView.closed)themeDocuments.delete(doc);
    else applyUiThemeDocument(doc);
  }
  updateSectionMarkerRoots();
  for(const root of controls){if(root.isConnected)states.get(root)?.navigatorRefresh?.();}
}
function setUiTheme(id){
  uiTheme=validUiTheme(id);
  try{document.defaultView.localStorage.setItem(uiThemeKey,uiTheme);}catch{/* Use an in-memory preference if storage is unavailable. */}
  updateUiThemes();
}
const densityKey="pqviewer.develop.panel-density.v1";
const validDensity=value=>["compact","touch"].includes(value)?value:"auto";
function getDensity(){
  try{return validDensity(window.localStorage.getItem(densityKey));}
  catch{return "auto";}
}
let panelDensity=typeof window==="undefined"?"auto":getDensity();
function syncPanelDensity(doc){
  const win=doc.defaultView;if(!win||win.closed)return;
  const touch=panelDensity==="touch"||(panelDensity==="auto"&&win.matchMedia("(max-width: 759px) and (pointer: coarse)").matches&&!win.matchMedia("(any-pointer: fine)").matches);
  doc.documentElement.dataset.pqvDensity=touch?"touch":"compact";
  if(doc!==document)doc.documentElement.style.setProperty("--uiFontSize",document.documentElement.style.getPropertyValue("--uiFontSize")||"14px");
  for(const select of doc.querySelectorAll("[data-pqv-density-select]"))select.value=panelDensity;
}
function updatePanelDensity(){
  for(const doc of themeDocuments)syncPanelDensity(doc);
}
function mountPanelDensity(root){
  const doc=root.ownerDocument,win=doc.defaultView;
  const font=find(root,"uiFontSize"),body=font?.closest(".foldTabBody");
  if(!body)return;
  let select=body.querySelector("[data-pqv-density-select]");
  if(!select){
    const row=doc.createElement("label");
    row.innerHTML='Panel density <select data-pqv-density-select><option value="auto">Auto</option><option value="compact">Compact</option><option value="touch">Touch</option></select>';
    body.append(row);select=row.querySelector("select");
  }
  select.addEventListener("change",event=>{
    event.stopPropagation();panelDensity=validDensity(select.value);
    try{window.localStorage.setItem(densityKey,panelDensity);}catch{/* Use a session preference. */}
    updatePanelDensity();
  });
  win.addEventListener("resize",()=>syncPanelDensity(doc),{passive:true});
  syncPanelDensity(doc);
}
if(typeof window!=="undefined"){
  window.addEventListener("storage",event=>{if(event.key===densityKey){panelDensity=getDensity();updatePanelDensity();}});
  let last="";
  new MutationObserver(()=>{
    const size=document.documentElement.style.getPropertyValue("--uiFontSize");
    if(last!==size){last=size;updatePanelDensity();}
  }).observe(document.documentElement,{attributes:true,attributeFilter:["style"]});
}
function mountUiTheme(root){
  const doc=root.ownerDocument;
  let panel=root.querySelector("#pqvUITheme");
  if(!panel){
    const group=groups(root).find(g=>titleOf(g)==="Appearance / Rendering");
    const grid=group?.querySelector(":scope > .grid");if(!grid)return;
    panel=doc.createElement("details");panel.className="foldTab";panel.id="pqvUITheme";
    panel.innerHTML='<summary>UI Theme</summary><div class="foldTabBody"><div class="pqvThemeGallery" role="group" aria-label="UI theme">'+
      Object.entries(uiThemes).map(([id,p])=>'<button type="button" data-pqv-ui-theme-choice="'+id+'" aria-pressed="false"><span class="pqvThemeChips" aria-hidden="true">'+
        ["accent","soft2","surface","ink"].map(role=>'<i style="background:'+p[1+uiThemeRoles.indexOf(role)]+'"></i>').join("")+
        '</span><span>'+p[0]+'</span></button>').join("")+
      '</div><button type="button" data-pqv-ui-theme-reset>Reset theme</button></div>';
    grid.append(panel);
  }
  panel.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;
    if(b.hasAttribute("data-pqv-ui-theme-reset")){e.stopPropagation();setUiTheme(uiThemeDefault);}
    else if(b.dataset.pqvUiThemeChoice){e.stopPropagation();setUiTheme(b.dataset.pqvUiThemeChoice);}
  });
  applyUiThemeDocument(doc);
}
if(typeof window!=="undefined"){
  window.pqcaMountUiThemeDocument=applyUiThemeDocument;
  window.addEventListener("storage",e=>{if(e.key===uiThemeKey){uiTheme=readUiTheme();updateUiThemes();}});
}

// Stable UI group identities are independent of plugin activation and scientific state.
const parents=[
  ["file-data","File / Data",[],["File / Data"]],
  ["appearance","Appearance / Rendering",[],["Appearance / Rendering"]],
  ["atoms-bonds","Atoms / Bonds",[],["Atoms / Bonds"]],
  ["materials","Materials",["materialsGroup"],[]],
  ["polyhedra","Polyhedra",["polyhedraPanel","neighborGraphPanel"],[]],
  ["supercell","Supercell / Periodic",[],["Supercell / Periodic"]],
  ["md","MD",["pqcaOpenmxMdTab"],[]],
  ["camera-view","Camera / View",[],["Camera / View"]],
  ["symmetry","Spglib / Symmetry",["spglibAnalyzerPanel"],[]],
  ["local-symmetry","Local Symmetry Lens",["localSymmetryLensPanel"],[]],
  ["reciprocal","Reciprocal Space / BZ / k-path",["reciprocalUnifiedPanel","pqseekpathPanel","twoDKPathPanel","threeDBZPanel"],[]],
  ["unfolding","Band unfolding",["pqunfoldPanel"],[]],
  ["builder","Builder",["crystalBuilderPanel","surfaceBuilderPanel"],["Builder","Crystal Builder","Surface Builder"]],
  ["interface","Interface Builder",["pqcaInterfaceBuilderPanel"],[]],
  ["field","Field",["pqviewerFeaturesPanel"],[]],
  ["objects","Objects",["pqcaObjectsPanel"],[]],
  ["speck","Speck",["pqcaSpeckPanel"],[]],
  ["blender-export","Blender Export",["blenderExportGroup"],[]],
  ["webxr","WebXR",["pqcaWebXRPanel"],[]],
  ["keymap","Keymap",[],["Keymap"]],
  ["debug-status","Status",[],["Debug / Status"]]
];
const corePanels=new Set(["file-data","appearance","atoms-bonds","supercell","camera-view","keymap","debug-status"]);
const functionalSections=new Map([
  ["File / Data",["file-data"]],
  ["Structure Display",["appearance","atoms-bonds","materials","polyhedra","supercell","md","camera-view"]],
  ["Symmetry Analysis",["symmetry","local-symmetry"]],
  ["Reciprocal Space",["reciprocal","unfolding"]],
  ["Structure Building",["builder","interface"]],
  ["Spatial Fields",["field"]],
  ["Other Tools",["objects","speck","blender-export","webxr"]],
  ["Help / Status",["keymap","debug-status"]]
].flatMap(([label,keys])=>keys.map(k=>[k,label])));
const defaults=parents.map(p=>p[0]),storageKey="pqviewer.develop.plugin-ui.v2";
// UI ownership is separate from scientific dependencies. Shared controls stay with their parent.
const children=[
  ["crystal-builder","Crystal Builder","builder",["#crystalBuilderPanel"]],
  ["surface-builder","Surface Builder","builder",["#surfaceBuilderPanel"]],
  ["neighbor-graph","Neighbor Graph","polyhedra",["#neighborGraphPanel"]],
  ["isosurface","Isosurface","field",["#pqviewerShowIso"],"details"],
  ["slice","Slice","field",["#pqvSlicePanel"]],
  ["lagrange","Lagrange","field",["#lagrangeSurfaceTab"]],
  ["bader","Bader Analysis","field",["#baderAnalysisTab"]],
  ["k-path","k-path","reciprocal",["#reciprocalKPathTab"]],
  ["brillouin-zone","Brillouin zone","reciprocal",["#reciprocalBZ2DTab","#reciprocalBZ3DTab"]]
];
const childByKey=new Map(children.map(c=>[c[0],c]));
// Built-in visibility is never an execution permission.
const builtIns=new Set([...corePanels,"builder","crystal-builder","surface-builder","symmetry"]);
export const isBuiltInFeature=id=>builtIns.has(id.replace(/^pqviewer\./,""));
// Presentation order is independent of execution classification.
const category=k=>externalManifests.has(k)?"user":"features";
const visibilityKeys=[...defaults,...childByKey.keys()];
const externalManifests=new Map();
const externalKey=id=>typeof id==='string'&&/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/.test(id)&&!id.startsWith('pqviewer.');
const escLabel=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const userPanelId=id=>'pqv-user-'+id;
export function setUserPluginManifests(manifests){
  const next=new Map(manifests.map(m=>[m.id,m]));
  const previous=new Set(externalManifests.keys());
  for(const id of previous)if(!next.has(id)){const i=parents.findIndex(p=>p[0]===id);if(i>=0)parents.splice(i,1);for(const arr of [defaults,visibilityKeys]){const j=arr.indexOf(id);if(j>=0)arr.splice(j,1);}}
  for(const [id,m] of next)if(!previous.has(id)){parents.push([id,m.name,[userPanelId(id)],[]]);defaults.push(id);visibilityKeys.push(id);}
  externalManifests.clear();for(const [id,m] of next)externalManifests.set(id,m);
  const prefsSeen=new Set();
  for(const root of controls){
    const state=states.get(root);if(!state||!root.isConnected)continue;
    if(!prefsSeen.has(state.prefs)){prefsSeen.add(state.prefs);
      const p=state.prefs;for(const id of previous)if(!next.has(id)){delete p.visible[id];delete p.expanded[id];}
      for(const id of next.keys())if(!Object.hasOwn(p.visible,id))p.visible[id]=p.pendingVisible?.[id]===true;
      const order=p.order.filter(k=>defaults.includes(k)),userOrder=[...(p.pendingOrder||[]),...order].filter(k=>next.has(k));
      p.order=[...order.filter(k=>!externalManifests.has(k)),...new Set([...userOrder,...next.keys()])];p.pendingOrder=[];p.pendingVisible={};
    }
    state.rows=null;refreshPluginPanel(root);savePrefs(root,state);
  }
}
export function setPluginEnabled(root,id,value){const state=states.get(root);if(!state||corePanels.has(id)||!Object.hasOwn(state.visible,id))return;state.visible[id]=!!value;savePrefs(root,state);refreshControls(root);}
export function pluginEnabledPreference(root,id){return states.get(root)?.visible[id]===true;}
// Surface sites is an internal capability of the always-available Surface Builder service.
export function effectivePluginEnabled(root,key){if(key==="surface-sites")key="surface-builder";const state=states.get(root);return builtIns.has(key)||!!state&&Object.hasOwn(state.visible,key)&&effective(state,key);}
function effective(state,key){
  if(state.visible[key]===false)return false;
  const parent=childByKey.get(key)?.[2];
  return !parent||(!builtIns.has(key)&&builtIns.has(parent))||effective(state,parent);
}
function childRows(key){return children.filter(c=>c[2]===key).flatMap(c=>[c,...childRows(c[0])]);}
function childDepth(key){let n=0;while(childByKey.has(key)){n++;key=childByKey.get(key)[2];}return n;}
function applyChildVisibility(root,state,desired){
  for(const [key,,,selectors,closest] of children){
    if(effective(state,key))continue;
    for(const selector of selectors){
      const el=root.querySelector(selector),target=closest?el?.closest(closest):el;
      if(target&&root.contains(target))mark(target,true,desired);
    }
  }
  if(!effective(state,"brillouin-zone")){
    for(const id of ["reciprocalShow2DBZBtn","reciprocalShow3DBZBtn"])mark(root.querySelector("#"+id),true,desired);
  }
}
const titleOf=g=>{const h=g.querySelector(":scope > h4");return h?[...h.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join("").trim():"";};
function preference(raw={}){
  let order=Array.isArray(raw?.order)?[...new Set(raw.order.filter(k=>defaults.includes(k)))]:[];
  // Migrate both historical defaults; retain the relative order of customized entries.
  const previousDefaults=[
    ["supercell","builder","interface","symmetry","polyhedra","field","reciprocal","unfolding","md","objects","speck","webxr"],
    ["atoms-bonds","polyhedra","supercell","builder","interface","symmetry","local-symmetry","reciprocal","unfolding","field","md","objects","speck","webxr"]
  ];
  if(raw?.panelOrder!==1){
    if(previousDefaults.some(d=>d.join(",")===order.join(",")))order=[];
    else if(order.length){
      for(const [i,key] of defaults.entries())if(!order.includes(key)){
        const next=defaults.slice(i+1).find(k=>order.includes(k));
        order.splice(next?order.indexOf(next):order.length,0,key);
      }
    }
  }
  order.push(...defaults.filter(k=>!order.includes(k)));
  if(raw?.functionalOrder!==2){
    order=order.filter(k=>k!=="blender-export");
    order.splice(order.indexOf("speck")+1,0,"blender-export");
  }
  const expanded=Object.fromEntries(visibilityKeys.map(k=>[k,raw?.expanded?.[k]??["polyhedra","builder","surface-builder"].includes(k)]));
  if(raw?.panelOrder!==1){expanded.builder=true;}
  return {pendingOrder:Array.isArray(raw?.order)?raw.order.filter(externalKey):[],pendingVisible:Object.fromEntries(Object.entries(raw?.visible||{}).filter(([k])=>externalKey(k))),expanded,order,visible:Object.fromEntries(visibilityKeys.map(k=>[k,corePanels.has(k)||(["materials","blender-export","local-symmetry","interface"].includes(k)?raw?.visible?.[k]===true:raw?.analysisDefaults===1?raw?.visible?.[k]!==false:k!=="neighbor-graph"&&raw?.visible?.[k]!==false)]))};
}
function loadPrefs(doc){try{return preference(JSON.parse(doc.defaultView.localStorage.getItem(storageKey)||"{}"));}catch{return preference();}}
function savePrefs(root,state){try{document.defaultView.localStorage.setItem(storageKey,JSON.stringify({order:[...state.order,...(state.prefs.pendingOrder||[]).filter(k=>!state.order.includes(k))],visible:{...(state.prefs.pendingVisible||{}),...state.visible},expanded:state.prefs.expanded,branchDefaults:1,analysisDefaults:1,functionalOrder:2,panelOrder:1}));}catch{/* Storage can be unavailable; keep session settings. */}}
function refreshControls(root,branchOnly=false){
  for(const peer of controls){try{
    if(!peer.isConnected||peer.ownerDocument.defaultView?.closed){controls.delete(peer);continue;}
    if(branchOnly)syncRows(states.get(peer),true);else refreshPluginPanel(peer);
  }catch(e){if(peer===root)throw e;controls.delete(peer);}}
}
function groups(root){return [...root.children].filter(g=>g.classList.contains("grp"));}
function arrangeGroups(root,state,desiredHidden){
  const all=groups(root),titles=new Map(all.map(g=>[g,titleOf(g)]));
  const keys=new Map(all.map(g=>[g,parents.find(([, ,ids,names])=>ids.includes(g.id)||names.includes(titles.get(g)))?.[0]]));
  const ordered=state.order.flatMap(k=>all.filter(g=>keys.get(g)===k));
  const known=new Set(ordered);
  const desired=[...ordered,...all.filter(g=>!known.has(g))];
  for(const g of all){const name=g.id||titles.get(g),k=keys.get(g);if(g.dataset.pqvGroupKey!==name)g.dataset.pqvGroupKey=name;if(k&&g.dataset.pqvParent!==k)g.dataset.pqvParent=k;mark(g,g.id==="localSymmetryLensPanel"?!effective(state,"local-symmetry"):!!k&&!corePanels.has(k)&&!state.visible[k],desiredHidden);}
  // Move only existing groups, preserving DOM nodes, input values and listeners.
  if(desired.some((g,i)=>g!==all[i])){
    const after=all[all.length-1]?.nextSibling||null;
    for(const g of desired)root.insertBefore(g,after);
  }
}
function branchVisible(key,state){
  for(let parent=childByKey.get(key)?.[2];parent;parent=childByKey.get(parent)?.[2]){if(category(key)!==category(parent))break;if(!state.prefs.expanded[parent])return false;}
  return true;
}
const marks={
  "file-data":"M3 6h7l2 2h9v11H3z M3 11h18",
  appearance:"M12 3a9 9 0 1 0 0 18c5 0-2-7 5-7 7 0 4-11-5-11 M7 12h1 M10 8h1 M15 8h1",
  "atoms-bonds":"M9 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M2 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M16 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M6 15l5-7m2 0 5 7",
  materials:"M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0 M7 11q1-4 5-4 M6 18q10 0 13-11",
  polyhedra:"M12 2 3 9l9 13 9-13z M3 9l9 4 9-4 M12 2v20",
  supercell:"M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M3 12l9 5 9-5 M7.5 9.5l9-5",
  md:"M6 4v16l13-8z", "camera-view":"M3 7h5l2-3h4l2 3h5v13H3z M8 13a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  symmetry:"M12 2v20M8 6 2 16h6z M16 6l6 10h-6z",
  "local-symmetry":"M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0M12 2v5m0 10v5M2 12h5m10 0h5",
  reciprocal:"M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10",
  unfolding:"M3 19Q8 4 21 5 M3 5q12 0 18 14 M12 3v18",
  builder:"M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.2-3.2a5.6 5.6 0 0 1-7.3 7.3l-7.7 7.7a2 2 0 0 1-2.8-2.8l7.7-7.7a5.6 5.6 0 0 1 7.3-7.3ZM5 19l.2-.2",
  interface:"M3 7h18l-4-4M21 17H3l4 4",field:"M2 12C5-2 9 2 12 12s7 14 10 0",
  objects:"M2 12l6-9 6 9z M9 17a5 5 0 1 0 10 0 5 5 0 1 0-10 0",
  speck:"M12 2Q12 12 2 12Q12 12 12 22Q12 12 22 12Q12 12 12 2",
  webxr:"M2 6h20v12h-7l-3-4-3 4H2z M6 11h2m8 0h2",
  keymap:"M2 5h20v14H2z M6 10h1m4 0h1m4 0h1M8 15h8",
  "debug-status":"M3 4.5h18v12H3zM12 16.5v3m-4 0h8M5.6 10.7h3l1.4-2.8 2 5.1 1.8-3h4.6",
  "blender-export":"M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5",
  layers:"M2 7l10-5 10 5-10 5z M2 12l10 5 10-5M2 17l10 5 10-5",
  panel:"M2 4h20v16H2z M9 4v16",menu:"M4 6h16M4 12h16M4 18h16",
  eye:"M2 12Q12-2 22 12Q12 26 2 12 M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0"
};
const artwork={"symmetry":"<path d=\"M12 2v3m0 3v3m0 3v3m0 3v2M8 5 2 9v6l6 4ZM16 5l6 4v6l-6 4Z\"/>","unfolding":"<path stroke-width=\"2.6\" d=\"M2 18C6 18 7 5 12 5s6 13 10 13\"/><path stroke-width=\"1.15\" d=\"M2 6C6 6 7 19 12 19S18 6 22 6\"/><circle cx=\"12\" cy=\"5\" r=\"2\" stroke=\"none\" fill=\"currentColor\"/>","interface":"<path d=\"M2 12h20\"/><circle cx=\"5\" cy=\"6\" r=\"2.2\"/><circle cx=\"5\" cy=\"18\" r=\"2.3\" stroke=\"none\" fill=\"currentColor\"/><circle cx=\"12\" cy=\"6\" r=\"2.2\"/><circle cx=\"12\" cy=\"18\" r=\"2.3\" stroke=\"none\" fill=\"currentColor\"/><circle cx=\"19\" cy=\"6\" r=\"2.2\"/><circle cx=\"19\" cy=\"18\" r=\"2.3\" stroke=\"none\" fill=\"currentColor\"/>","vector":"<path d=\"M3 10l6-6H5M9 4v4M14 9l7-4-1 4M21 5l-4-1M4 21l3-7-4 2M7 14l2 4M14 21l6-6h-4m4 0v4\"/><circle cx=\"3\" cy=\"10\" r=\"1.4\" stroke=\"none\" fill=\"currentColor\"/><circle cx=\"14\" cy=\"9\" r=\"1.4\" stroke=\"none\" fill=\"currentColor\"/><circle cx=\"4\" cy=\"21\" r=\"1.4\" stroke=\"none\" fill=\"currentColor\"/><circle cx=\"14\" cy=\"21\" r=\"1.4\" stroke=\"none\" fill=\"currentColor\"/>","rcp":"<path d=\"M2 12C2 2 12 2 17 5S23 17 17 20 2 20 2 12ZM3 8C14 7 7 18 20 16M12 4c4 2 1 7 9 7\"/>"};
const pluginSvg=k=>Object.hasOwn(artwork,k)?'<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">'+artwork[k]+'</svg>':'<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">'+(k==="atom"?[0,60,120].map(a=>'<ellipse cx="12" cy="12" rx="11" ry="4.3" transform="rotate('+a+' 12 12)"/>').join("")+'<circle cx="12" cy="12" r="1"/>':'<path d="'+(marks[k]||marks.layers)+'"/>')+'</svg>';
const quickIcons={supercell:"pqvQuickCell","atoms-bonds":"pqvQuickAtoms",reciprocal:"pqvQuickBZ"};
function managerIcon(key){
  const source=document.getElementById(quickIcons[key])?.querySelector("svg");
  if(source){const copy=source.cloneNode(true);copy.setAttribute("width","20");copy.setAttribute("height","20");copy.setAttribute("aria-hidden","true");return copy.outerHTML;}
  return pluginSvg(key);
}
const managerGlyph=(path)=>'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+path+'</svg>';
const moveGlyph=dir=>managerGlyph(dir<0?'<path d="m6 15 6-6 6 6"/>':'<path d="m6 9 6 6 6-6"/>');
const gripGlyph=managerGlyph('<g fill="currentColor" stroke="none">'+[6,12,18].map(y=>[9,15].map(x=>'<circle cx="'+x+'" cy="'+y+'" r="1.5"/>').join("")).join("")+'</g>');
function branchButton(key,label){
  return children.some(c=>c[2]===key&&category(c[0])===category(key))?'<button type="button" class="pqvBranchToggle" data-pqv-branch="'+key+'" aria-label="Expand '+label+'" aria-expanded="false" title="Expand/collapse subplugins">▸</button>':'<span class="pqvBranchSpace" aria-hidden="true"></span>';
}
function syncRows(state,branchOnly=false){
  if(!state?.panel)return;
  const list=state.list??=(state.panel.querySelector("[data-pqv-list]"));
  const rows=state.rows??=new Map([...list.children].filter(r=>r.dataset.pqvRow).map(r=>[r.dataset.pqvRow,r]));
  for(const [key,row] of rows)if(!visibilityKeys.includes(key)){row.remove();rows.delete(key);}
  for(const [key,m] of externalManifests){let row=rows.get(key);if(!row){list.insertAdjacentHTML('beforeend',userRowMarkup(m));row=list.lastElementChild;rows.set(key,row);}else{const label=row.querySelector('label'),title=m.name+' v'+m.version;if(label.textContent!==title)label.textContent=title;}}
  const originalOrder=state.order.flatMap(k=>[k,...childRows(k).map(c=>c[0])]);
  const order=["features","user"].flatMap(role=>originalOrder.filter(k=>category(k)===role));
  const currentOrder=[...list.children].filter(r=>r.dataset.pqvRow).map(r=>r.dataset.pqvRow);
  if(order.length!==currentOrder.length||order.some((k,i)=>currentOrder[i]!==k))for(const k of order)if(rows.has(k))list.append(rows.get(k));
  // Headers follow contiguous functional runs, so custom order can cross category boundaries.
  const headings=[];let previous=null;
  for(const key of order){
    if(childByKey.has(key))continue;
    const name=externalManifests.has(key)?"User Plugins":functionalSections.get(key)||"Other Tools";
    if(name!==previous){headings.push([name,rows.get(key)]);previous=name;}
  }
  const existing=[...list.querySelectorAll("[data-pqv-section]")];
  if(existing.length!==headings.length||headings.some(([name,row],i)=>existing[i]?.textContent!==name||existing[i]?.nextElementSibling!==row)){
    for(const h of existing)h.remove();
    for(const [name,row] of headings){const h=list.ownerDocument.createElement("div");h.className="small";h.dataset.pqvSection="functional";h.textContent=name;list.insertBefore(h,row);}
  }
  const tokens=state.reordering?[]:(state.managerQuery||"").replaceAll("-"," ").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches=key=>{const row=rows.get(key);const hay=(key+" "+(row?.querySelector("label")?.textContent||"")).replaceAll("-"," ").toLowerCase();return tokens.every(t=>hay.includes(t));};
  const matchesBranch=key=>matches(key)||childRows(key).some(c=>matches(c[0]));
  for(const [key,row] of rows){
    const icon=row.querySelector(".pqvPluginIcon"),quick=quickIcons[key];
    if(icon&&quick&&!icon.dataset.sharedIcon&&document.getElementById(quick)?.querySelector("svg")){
      icon.innerHTML=managerIcon(key);icon.dataset.sharedIcon=quick;
    }
    let hidden=!branchVisible(key,state);
    if(state.reordering)hidden=childByKey.has(key);
    else if(tokens.length){const parent=childByKey.get(key)?.[2];hidden=parent?!(matchesBranch(key)||matches(parent)):!matchesBranch(key);}
    if(row.hidden!==hidden)row.hidden=hidden;
    const btn=row.querySelector("[data-pqv-branch]");
    if(btn){const open=!!state.prefs.expanded[key],value=String(open);if(btn.getAttribute("aria-expanded")!==value){btn.textContent=open?"▾":"▸";btn.setAttribute("aria-expanded",value);btn.setAttribute("aria-label",(open?"Collapse ":"Expand ")+row.querySelector("label").textContent);}}
  }
  for(const h of list.querySelectorAll("[data-pqv-section]")){
    let visible=false;for(let r=h.nextElementSibling;r&&!r.hasAttribute("data-pqv-section");r=r.nextElementSibling){if(!r.hidden){visible=true;break;}}
    if(h.hidden===visible)h.hidden=!visible;
  }
  const empty=state.panel.querySelector("[data-pqv-empty]");if(empty)empty.hidden=[...rows.values()].some(r=>!r.hidden);
  if(branchOnly)return;
  for(const [key,,parent] of children){
    const input=rows.get(key).querySelector("input");
    const checked=effective(state,key),disabled=!(builtIns.has(parent)&&!builtIns.has(key))&&!effective(state,parent);if(input.checked!==checked)input.checked=checked;if(input.disabled!==disabled)input.disabled=disabled;
  }
  for(const [i,k] of state.order.entries()){
    const row=rows.get(k),input=row.querySelector("input"),up=row.querySelector("[data-pqv-move='-1']"),down=row.querySelector("[data-pqv-move='1']");
    if(input&&input.checked!==state.visible[k])input.checked=state.visible[k];
    const prev=adjacentIndex(state,k,-1),next=adjacentIndex(state,k,1);
    if(up.disabled!==(prev===i))up.disabled=prev===i;
    if(down.disabled!==(next===i))down.disabled=next===i;
  }
}
function switchMarkup(key){
  if(corePanels.has(key))return '<span class="pqvCoreLabel" title="Always available">Core</span>';
  const builtin=builtIns.has(key);
  return '<input id="pqvSwitch-'+key+'" type="checkbox" role="switch" class="pqvPluginSwitch" '+(builtin?'data-pqv-display="'+key+'" title="Built-in: switch changes panel visibility only" aria-label="Show '+key+' panel"':'data-pqv-plugin="'+key+'"')+'>';
}
function rowMarkup([key,label]){
  return '<div class="pqvPluginSwitchRow" data-pqv-row="'+key+'"><button type="button" class="pqvPluginGrip" data-pqv-grip aria-label="Drag '+label+'">'+gripGlyph+'</button>'+branchButton(key,label)+'<span class="pqvPluginIcon">'+managerIcon(key)+'</span><label class="pqvPluginName" for="pqvSwitch-'+key+'">'+label+'</label><div class="pqvPluginMoves"><button type="button" data-pqv-move="-1" aria-label="Move '+label+' up">'+moveGlyph(-1)+'</button><button type="button" data-pqv-move="1" aria-label="Move '+label+' down">'+moveGlyph(1)+'</button></div>'+switchMarkup(key)+'</div>';
}
function userRowMarkup(m){const label=escLabel(m.name+' v'+m.version);return rowMarkup([m.id,label]).replace(/<\/div>$/,'<details class="pqvUserMenu"><summary aria-label="Plugin options">⋯</summary><button type="button" data-pqv-user-action="update">Update from ZIP</button><button type="button" data-pqv-user-action="details">Details</button><button type="button" data-pqv-user-action="remove">Remove</button></details></div>');}
function childMarkup([key,label]){
  return '<div class="pqvPluginSwitchRow pqvPluginChild pqvPluginDepth'+childDepth(key)+'" data-pqv-row="'+key+'">'+branchButton(key,label)+'<label class="pqvPluginName" for="pqvSwitch-'+key+'">'+label+'</label>'+switchMarkup(key)+'</div>';
}
function adjacentIndex(state,key,dir){const from=state.order.indexOf(key);for(let i=from+dir;i>=0&&i<state.order.length;i+=dir)if(category(state.order[i])===category(key))return i;return from;}
function moveTo(root,state,key,index){
  const from=state.order.indexOf(key);if(from<0||index<0||index>=state.order.length||from===index||category(key)!==category(state.order[index]))return;
  state.order.splice(from,1);state.order.splice(index,0,key);savePrefs(root,state);refreshControls(root);
}
function bindReorder(root,state){
  const box=state.panel,list=box.querySelector("[data-pqv-list]"),win=root.ownerDocument.defaultView;
  let drag=null;
  const stop=()=>{if(!drag)return;drag.row.classList.remove("pqvPluginDragging");drag=null;};
  list.addEventListener("pointerdown",e=>{
    const handle=e.target.closest("[data-pqv-grip]");if(!state.reordering||!handle||e.button!==0||drag)return;
    e.preventDefault();const row=handle.closest("[data-pqv-row]");drag={id:e.pointerId,key:row.dataset.pqvRow,row,startY:e.clientY,active:false};
    try{handle.setPointerCapture(e.pointerId);}catch{}
  });
  list.addEventListener("pointermove",e=>{
    if(!drag||e.pointerId!==drag.id)return;
    if(!drag.active&&Math.abs(e.clientY-drag.startY)<5)return;
    drag.active=true;drag.row.classList.add("pqvPluginDragging");e.preventDefault();
    const bounds=box.getBoundingClientRect();
    if(e.clientY<bounds.top+38)box.scrollTop-=18;
    else if(e.clientY>bounds.bottom-38)box.scrollTop+=18;
    const rows=[...list.children].filter(r=>defaults.includes(r.dataset.pqvRow)&&category(r.dataset.pqvRow)===category(drag.key)),from=rows.indexOf(drag.row);
    let target=from;
    for(let i=0;i<rows.length;i++){if(i===from)continue;const r=rows[i].getBoundingClientRect(),mid=(r.top+r.bottom)/2;if(i<from&&e.clientY<mid){target=i;break;}if(i>from&&e.clientY>mid)target=i;}
    // Commit once at pointerup; the captured handle is never moved mid-gesture.
    drag.target=state.order.indexOf(rows[target]?.dataset.pqvRow);for(const row of rows)row.classList.toggle("pqvPluginDrop",row!==drag.row&&row===rows[target]);
  });
  function finish(e,commit){
    if(!drag||e.pointerId!==drag.id)return;
    const d=drag;stop();for(const row of list.children)row.classList.remove("pqvPluginDrop");
    if(commit&&d.active)moveTo(root,state,d.key,d.target??state.order.indexOf(d.key));
  }
  list.addEventListener("pointerup",e=>finish(e,true));list.addEventListener("pointercancel",e=>finish(e,false));list.addEventListener("lostpointercapture",e=>finish(e,false));win.addEventListener("blur",()=>{stop();for(const row of list.children)row.classList.remove("pqvPluginDrop");});
}
const find=(root,id)=>{const el=root.ownerDocument.getElementById(id);return el&&root.contains(el)?el:root.querySelector("#"+CSS.escape(id));};
export function setControlSearchOpen(root,open){
  if(!root)return;
  const box=find(root,"controlSearchBox"),button=find(root,"pqvControlSearchToggle");
  if(box)box.hidden=!open;
  states.get(root)?.searchOpenChanged?.(open);
  if(button){
    button.setAttribute("aria-expanded",String(!!open));
    button.setAttribute("aria-label",open?"Close search":"Search settings");
    button.title=open?"Close search":"Search settings";
  }
}
if(typeof window!=="undefined")window.pqcaSetControlSearchOpen=setControlSearchOpen;

function mountJumpSearch(root,box,state){
  const doc=root.ownerDocument,win=doc.defaultView,input=find(root,"controlSearchInput");
  if(!box||!input)return;
  box.querySelector("#pqvSearchResults")?.remove();
  const list=doc.createElement("div");list.id="pqvSearchResults";list.hidden=true;list.setAttribute("role","listbox");list.setAttribute("aria-label","Search results");
  const status=find(root,"controlSearchStatus"),toggle=find(root,"pqvControlSearchToggle"),clear=find(root,"controlSearchClear");
  if(status?.parentElement===box)status.before(list);else box.append(list);
  let hits=[],selected=-1;
  const normalize=s=>String(s||"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  function showSelection(scroll=false){
    [...list.children].forEach((row,i)=>row.setAttribute("aria-selected",String(i===selected)));
    if(selected<0)input.removeAttribute("aria-activedescendant");
    else {
      const row=list.children[selected];input.setAttribute("aria-activedescendant",row.id);
      if(scroll){
        const a=row.getBoundingClientRect(),b=list.getBoundingClientRect();
        if(a.top<b.top)list.scrollTop+=a.top-b.top;
        else if(a.bottom>b.bottom)list.scrollTop+=a.bottom-b.bottom;
      }
    }
  }
  function render(){
    if(!root.classList.contains("pqModern"))return;
    const q=normalize(input.value),tokens=q?q.split(" "):[];
    hits=[];selected=-1;list.replaceChildren();list.hidden=!tokens.length||box.hidden;
    input.setAttribute("aria-expanded",String(!list.hidden));
    if(tokens.length){
      hits=(state.searchEntries?.()||[]).flatMap(entry=>{
        const name=normalize(entry.name),path=normalize(entry.path),alias=normalize(entry.alias);
        if(!tokens.every(t=>(name+" "+path+" "+alias).includes(t)))return [];
        const score=(name===q?100:name.startsWith(q)?70:name.includes(q)?55:tokens.every(t=>name.includes(t))?40:10)+(entry.plugin?6:0)-(entry.off?3:0);
        return [{...entry,score}];
      }).sort((a,b)=>b.score-a.score).slice(0,24);
      selected=hits.findIndex(e=>!e.off);
      for(const [i,e] of hits.entries()){
        const row=doc.createElement("div");row.id="pqvSearchResult"+i;row.setAttribute("role","option");row.dataset.result=String(i);
        if(e.off)row.setAttribute("aria-disabled","true");
        const label=doc.createElement("strong");label.textContent=e.name;
        const place=doc.createElement("span");place.textContent=[e.path,e.level,e.off?"Plugin off":""].filter(Boolean).join(" · ");
        row.append(label,place);list.append(row);
      }
    }
    if(status)status.textContent=!tokens.length?"Search plugins and settings":!hits.length?"No matching settings":win.matchMedia("(any-pointer: fine)").matches?"↑ ↓ Select   Enter Open   Esc Close":"Tap a result to jump";
    showSelection();
  }
  const close=(focus=true)=>{
    input.value="";setControlSearchOpen(root,false);
    if(focus)toggle?.focus({preventScroll:true});
  };
  function activate(i){const hit=hits[i];if(!hit||hit.off)return;close(false);state.searchJump?.(hit);}
  state.searchOpenChanged=open=>{
    const isModern=root.classList.contains("pqModern");
    if(isModern){
      input.setAttribute("role","combobox");input.setAttribute("aria-autocomplete","list");input.setAttribute("aria-controls",list.id);
      render();
    }else{
      list.hidden=true;for(const a of ["role","aria-autocomplete","aria-controls","aria-expanded","aria-activedescendant"])input.removeAttribute(a);
    }
  };
  input.addEventListener("input",render);
  root.addEventListener("keydown",e=>{
    if(!root.classList.contains("pqModern")||box.hidden||e.target!==input||e.isComposing)return;
    if(!["Escape","ArrowDown","ArrowUp","Enter"].includes(e.key))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(e.key==="Escape"){close();return;}
    if(e.key==="Enter"){activate(selected);return;}
    const choices=hits.map((x,i)=>x.off?-1:i).filter(i=>i>=0);if(!choices.length)return;
    const index=choices.indexOf(selected);
    selected=choices[(index+(e.key==="ArrowDown"?1:-1)+choices.length)%choices.length];showSelection(true);
  },true);
  clear?.addEventListener("click",()=>{if(root.classList.contains("pqModern")){input.value="";render();input.focus({preventScroll:true});}});
  list.addEventListener("pointerdown",e=>{if(e.pointerType==="mouse"&&e.target.closest("[data-result]"))e.preventDefault();});
  list.addEventListener("click",e=>{const row=e.target.closest("[data-result]");if(row)activate(Number(row.dataset.result));});
  doc.addEventListener("pointerdown",e=>{
    if(root.classList.contains("pqModern")&&!box.hidden&&!box.contains(e.target)&&!toggle?.contains(e.target))close(false);
  });
  if(doc!==document)doc.addEventListener("keydown",e=>{
    if(root.classList.contains("pqModern")&&(e.ctrlKey||e.metaKey)&&e.key==="/"){
      e.preventDefault();root.open=true;setControlSearchOpen(root,true);input.focus();input.select();
    }
  });
}
function style(doc){
  if(doc.getElementById("pqvPluginUiStyle"))return;
  const s=doc.createElement("style");s.id="pqvPluginUiStyle";
  s.textContent=".pqvPluginUiFiltered{display:none!important}.pqvPluginUiBox{border:1px solid #ddd;border-radius:6px;padding:6px 8px;margin:0 0 8px}.pqvPluginUiRow{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px}.pqvPluginUiRow button[aria-pressed=true]{background:#1976d2;color:white;border-color:#0d47a1}";
  s.textContent+=`
#pqvPluginsPanel{--pqvInk:#211c35;--pqvLine:#dedbea;--pqvAccent:#762bd8;position:fixed;right:var(--pqcaOverlayPanelRight,12px);top:var(--pqcaOverlayPanelTop,52px);z-index:2300;width:max(426px,var(--pqcaControlPanelW,25vw));height:var(--pqcaControlPanelH,calc(100vh - 64px));max-width:calc(100vw - 24px);max-height:calc(100vh - var(--pqcaOverlayPanelTop,52px) - 12px);min-width:0;box-sizing:border-box;overflow:auto;border:1px solid #ccd0e5;border-radius:17px;background:#fcfcff;color:var(--pqvInk);box-shadow:0 8px 32px #25225422;padding:0 12px 12px;scrollbar-width:thin;scrollbar-color:#bab8d1 transparent;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}
#pqvPluginsPanel :is(button,input,label,summary,span,div,b){font-family:inherit;letter-spacing:normal}
#pqvPluginsPanel:not([open]){display:none!important}
#pqvPluginsPanel>summary{position:sticky;top:0;z-index:6;height:44px;min-height:44px;box-sizing:border-box;display:flex;align-items:center;gap:8px;padding:5px 0 8px;margin:0;background:#fcfcff;cursor:pointer;list-style:none;color:var(--pqvInk);border:0}
#pqvPluginsPanel>summary::-webkit-details-marker,#pqvPluginsPanel>summary:before{display:none;content:none}
#pqvPluginsPanel>summary b{flex:1;font-size:calc(var(--uiFontSize,14px) * 1.3571429);font-weight:750;letter-spacing:-.45px}
#pqvPluginsPanel>summary>svg{width:24px;height:24px;color:var(--pqvAccent)}
#pqvPluginsPanel button{font-size:calc(var(--uiFontSize,14px) * 0.85714286);font-weight:550;min-height:32px;padding:4px 9px;border:1px solid var(--pqvLine);border-radius:7px;background:#fff;color:var(--pqvInk);box-shadow:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;line-height:1.2}
#pqvPluginsPanel button:hover{background:#f3ecff}
#pqvPluginsPanel button:disabled{opacity:.35;cursor:default}
#pqvPluginsPanel :focus-visible{outline:2px solid var(--pqvAccent);outline-offset:-2px}
#pqvPluginsPanel [data-pqv-close]{width:32px;height:32px;padding:0;flex:none}
#pqvPluginsPanel .pqvManagerTop{position:sticky;top:44px;z-index:5;background:#fcfcff;padding:5px 0 8px}
#pqvPluginsPanel .pqvManagerActions{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
#pqvPluginsPanel .pqvManagerActions [data-pqv-user-action=install]{margin-left:auto;background:linear-gradient(115deg,#6521d5,#9134e8);border:0;color:white}
#pqvPluginsPanel [data-pqv-reorder][aria-pressed=true]{color:#6826bd;background:#eee4fd;border-color:#e7d7fb}
#pqvPluginsPanel .pqvManagerSearch{display:flex;flex-wrap:nowrap;align-items:center;gap:8px;background:#f4f3fa;border:1px solid var(--pqvLine);border-radius:8px;margin-top:8px;padding:4px 9px;color:#79748a}
#pqvPluginsPanel .pqvManagerSearch input{flex:1 1 0;width:0;min-width:0;max-width:none;min-height:25px;background:transparent;border:0;outline:0;box-shadow:none;font-size:calc(var(--uiFontSize,14px) * 0.92857143);color:var(--pqvInk)}
#pqvPluginsPanel .pqvManagerSearch svg{flex:none}
#pqvPluginsPanel [data-pqv-list]{border:1px solid #e3dfed;border-radius:9px;background:white;overflow:visible}
#pqvPluginsPanel [data-pqv-section]{font-size:calc(var(--uiFontSize,14px) * 0.78571429);font-weight:650;letter-spacing:.15px;color:#776e89;background:#f4f1f9;padding:7px 9px;margin:0}
#pqvPluginsPanel .pqvPluginSwitchRow{display:flex;align-items:center;gap:6px;padding:5px 8px;min-height:43px;border-bottom:1px solid #eeebf4;box-sizing:border-box}
#pqvPluginsPanel .pqvPluginSwitchRow:last-child{border-bottom:0}
#pqvPluginsPanel .pqvPluginName{display:block;flex:1;min-width:0;font-size:calc(var(--uiFontSize,14px) * 0.92857143);font-weight:550;line-height:1.25;white-space:normal;overflow-wrap:anywhere;cursor:pointer;margin:0}
#pqvPluginsPanel .pqvPluginIcon{display:flex;align-items:center;justify-content:center;width:21px;flex:0 0 21px;color:#5f527a}
#pqvPluginsPanel .pqvPluginIcon svg{width:20px;height:20px;flex:none}
#pqvPluginsPanel .pqvBranchToggle,#pqvPluginsPanel .pqvBranchSpace{width:17px;flex:0 0 17px;box-sizing:border-box}
#pqvPluginsPanel .pqvBranchToggle{border:0;background:transparent;padding:0;color:#83778e;font-size:calc(var(--uiFontSize,14px) * 1)}
#pqvPluginsPanel .pqvPluginGrip{touch-action:none;cursor:grab;padding:0;width:21px;flex:0 0 21px;border:0;color:#9c91af;background:transparent}
#pqvPluginsPanel .pqvPluginMoves{display:flex;gap:2px;flex:none}
#pqvPluginsPanel .pqvPluginMoves button{font-size:calc(var(--uiFontSize,14px) * 0.85714286);width:26px;min-height:30px;padding:0;border:0;background:#f4f1f9;color:#655a77}
#pqvPluginsPanel:not(.pqvReorderMode) :is(.pqvPluginGrip,.pqvPluginMoves),#pqvPluginsPanel.pqvReorderMode :is(.pqvManagerSearch,.pqvBranchToggle,.pqvBranchSpace,.pqvUserMenu){display:none!important}
#pqvPluginsPanel .pqvPluginDragging{opacity:.65;background:#f5edff}
#pqvPluginsPanel .pqvPluginDrop{outline:2px solid var(--pqvAccent);outline-offset:-2px;background:#f5edff}
#pqvPluginsPanel .pqvPluginChild{margin-left:28px;padding-left:9px;border-left:2px solid #e1d5f6;background:#faf8ff}
#pqvPluginsPanel .pqvPluginChild .pqvPluginName{font-size:calc(var(--uiFontSize,14px) * 0.85714286);font-weight:450}
#pqvPluginsPanel .pqvPluginDepth2{margin-left:43px}
#pqvPluginsPanel .pqvPluginChild:has(input:disabled){opacity:.6}
#pqvPluginsPanel .pqvCoreLabel{font-size:calc(var(--uiFontSize,14px) * 0.78571429);color:#847e91;text-align:center;width:38px;flex:0 0 38px}
#pqvPluginsPanel .pqvPluginSwitch{appearance:none;-webkit-appearance:none;position:relative;width:38px;height:23px;border:0;border-radius:99px;background:#c5c0ce;padding:0;margin:0;flex:0 0 38px;cursor:pointer;transition:background .15s}
#pqvPluginsPanel .pqvPluginSwitch:before{content:"";position:absolute;width:17px;height:17px;left:3px;top:3px;background:#fff;border-radius:50%;box-shadow:0 1px 3px #43275630;transition:transform .15s}
#pqvPluginsPanel .pqvPluginSwitch:checked{background:var(--pqvAccent)}
#pqvPluginsPanel .pqvPluginSwitch:checked:before{transform:translateX(15px)}
#pqvPluginsPanel .pqvPluginSwitch:disabled{cursor:default}
#pqvPluginsPanel [hidden]{display:none!important}
#pqvPluginsPanel [data-pqv-empty]{padding:14px;color:#776e89;text-align:center}
#pqvPluginsPanel .pqvManagerFooter{position:sticky;bottom:-12px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:9px 0 4px;background:#fcfcff;z-index:4}
#pqvPluginsPanel .pqvManagerFooter span{margin-left:auto;color:#746d87;font-size:calc(var(--uiFontSize,14px) * 0.78571429)}
#pqvPluginsPanel:not(.pqvReorderMode) .pqvManagerFooter span{display:none}
#pqvPluginsPanel .pqvUserMenu{position:relative;flex:none}
#pqvPluginsPanel .pqvUserMenu>summary{list-style:none;cursor:pointer;border:1px solid var(--pqvLine);border-radius:6px;text-align:center;width:26px;line-height:26px;background:white}
#pqvPluginsPanel .pqvUserMenu>summary::-webkit-details-marker{display:none}
#pqvPluginsPanel .pqvUserMenu[open]{z-index:3;display:flex;flex-direction:column;gap:3px;max-width:135px}
#controlPanel > .grp.pqvPluginUiFiltered,#main.overlayPanels #controlPanel > .grp.pqvPluginUiFiltered,.pqcaPopoutWrap #controlPanel > .grp.pqvPluginUiFiltered{display:none!important}

.pqvPluginUiFiltered{display:none!important}
.pqvMathTau{font-family:Arial,"Times New Roman",serif;font-style:normal;text-transform:none}
#controlPanel>summary{flex-wrap:wrap}
#controlPanel .controlSearchBox[hidden]{display:none!important}
#pqvControlTop{position:sticky;top:var(--pqvControlTopInset,36px);z-index:3;background:#fbfbfb;padding:1px 0 0;isolation:isolate}
.pqcaPopoutWrap #pqvControlTop{z-index:9}
.pqcaPopoutWrap :is(#materialsGroup,#blenderExportGroup){display:none!important}
#pqvControlTop .controlSearchBox{position:static;z-index:auto}
#pqvControlTop #pqvSettingsDetail{margin-bottom:4px}
@media(max-width:720px){#pqvPluginsPanel{width:calc(100vw - 24px)}}
 @media(max-width:420px){#pqvPluginsPanel{padding:0 9px 9px}#pqvPluginsPanel .pqvPluginSwitchRow{gap:4px;padding-inline:5px}#pqvPluginsPanel .pqvPluginMoves button{width:23px;min-height:32px}#pqvPluginsPanel .pqvPluginName{font-size:calc(var(--uiFontSize,14px) * 0.85714286)}#pqvPluginsPanel .pqvManagerActions button{padding-inline:6px}#pqvPluginsPanel .pqvManagerActions{gap:4px}}
`;
  s.textContent+=`


/* Compact panel chrome and legacy layout. */
#controlPanel:not([data-pqv-ready="1"]){visibility:hidden!important;pointer-events:none}
#controlPanel #pqvControlSearchToggle{display:inline-grid;place-items:center;flex:0 0 30px;width:30px;height:30px;min-width:30px;padding:0;border-radius:8px;cursor:pointer}
#controlPanel #pqvControlSearchToggle svg{width:19px;height:19px;display:block}
#controlPanel #pqvControlSearchToggle[aria-expanded=true]{background:var(--pqv-ui-soft,#e7d7ff)!important;color:var(--pqv-ui-accent,#7226dc)!important}
html:not([data-pqv-ui-theme=legacy]) #controlPanel.panel>summary #pqvSettingsDetail{margin:0;padding:0;border:0;background:transparent;flex:0 0 auto;min-width:0}
html:not([data-pqv-ui-theme=legacy]) #controlPanel.panel>summary #pqvSettingsDetail .pqvPluginUiRow{display:flex;flex-wrap:nowrap;gap:0;overflow:visible}
html:not([data-pqv-ui-theme=legacy]) #controlPanel.panel>summary #pqvSettingsDetail button{flex:0 0 auto;font-size:calc(var(--uiFontSize,14px) * 0.78571429);min-height:28px;padding:3px 6px;line-height:1.1;white-space:nowrap}
@media(max-width:460px){
 html:not([data-pqv-ui-theme=legacy]) #controlPanel.panel>summary #pqvSettingsDetail button{font-size:calc(var(--uiFontSize,14px) * 0.71428571);padding-inline:4px;min-height:30px}
 html:not([data-pqv-ui-theme=legacy]) #controlPanel.panel>summary b{font-size:calc(var(--uiFontSize,14px) * 1.0714286)!important;gap:4px}
 html:not([data-pqv-ui-theme=legacy]) #controlPanel.panel>summary b svg{width:20px;height:20px}
}
html[data-pqv-ui-theme=legacy] #controlPanel :is(.pqNavHost,.pqDetailStrip,.pqIsoTabs,.pqIsoActions){display:none!important}

/* The Selection Panel shares the modern Control Panel's visual language. */
html:not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#main.overlayPanels #selectionPanel.panel,#controlPanel.panel,#selectionPanel.panel){--ink:var(--pqv-ui-ink,#19172c);--line:var(--pqv-ui-line,#d6d7e9);--purple:var(--pqv-ui-accent,#7226dc);background:var(--pqv-ui-bg,#fcfcff)!important;color:var(--ink)!important;border:1px solid var(--line)!important;border-radius:17px!important;box-shadow:0 8px 32px #25225422!important;scrollbar-width:thin;scrollbar-color:var(--pqv-ui-muted,#bab8d1) transparent}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel,html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel :is(button,label,input,select,summary,span,h4,b,div){font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans",Arial,sans-serif!important;letter-spacing:normal}
html:not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #selectionPanel.panel,#selectionPanel.panel)>summary{display:flex;align-items:center;gap:6px;padding:6px!important;background:var(--pqv-ui-bg,#fcfcff)!important;color:var(--ink)!important;border:0!important}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel>summary::before{content:none!important;display:none!important}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel>summary b{display:inline-flex;align-items:center;gap:8px;flex:1;min-width:0;line-height:1.25;font-size:calc(var(--uiFontSize,14px) * 1.3571429)!important;font-weight:750;letter-spacing:-.55px!important}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel>summary b svg{display:block;flex:none;width:27px;height:27px;color:var(--purple)}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel :is(.grp,.foldTab,.subgrp,.measureBlock,.coordBox){background:var(--pqv-ui-surface,#fff)!important;border:1px solid var(--line)!important;color:var(--ink)!important;border-radius:10px!important;box-shadow:none}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel>.grp{padding:6px}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel>.grp>h4{background:transparent!important;color:var(--ink)!important;font-size:calc(var(--uiFontSize,14px) * 1.1428571);font-weight:700;padding:2px;margin:0 0 6px;display:flex;align-items:center;gap:7px;min-height:32px;line-height:1.25}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel>.grp.grpCollapsed>h4{margin:0}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel>.grp>h4>.grpToggle{width:28px;height:28px;min-width:28px;min-height:28px;flex:0 0 28px;padding:0;display:inline-flex;align-items:center;justify-content:center;border-radius:7px;font-size:0!important}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel>.grp>h4>.grpToggle::before{content:"";display:block;width:7px;height:7px;border:solid currentColor;border-width:0 1.6px 1.6px 0;transform:translateY(-2px) rotate(45deg)}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel>.grp.grpCollapsed>h4>.grpToggle::before{transform:translateX(-2px) rotate(-45deg)}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel :is(.foldTab>summary,.subgrp>summary,.subTitle){background:linear-gradient(105deg,var(--pqv-ui-soft,#f2ecff),var(--pqv-ui-soft2,#e6d6ff))!important;color:var(--ink)!important;border-radius:6px;padding:4px 7px;font-weight:650;font-size:calc(var(--uiFontSize,14px) * 0.92857143)}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel :is(label,select,input,button){font-size:calc(var(--uiFontSize,14px) * 0.92857143);accent-color:var(--purple)}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel :is(select,input[type=number],input[type=text],button){background:var(--pqv-ui-input,#fafaff)!important;color:var(--ink)!important;border:1px solid var(--line)!important;border-radius:6px;min-height:26px;box-shadow:none}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel button:hover{background:var(--pqv-ui-soft,#ede4ff)!important}
html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel :focus-visible{outline:2px solid var(--purple);outline-offset:-2px}

/* Align text and the optical center of SVGs, independent of theme and marker size. */
#controlPanel.panel .foldTab>summary{line-height:1.25;min-height:24px;box-sizing:border-box}
#controlPanel>summary b,#selectionPanel>summary b,#pqvPluginsPanel>summary b{line-height:1.25}
#selectionPanel>summary b{display:inline-flex;align-items:center;gap:8px}
#selectionPanel>summary b svg,#pqvPluginsPanel>summary>svg{display:block;flex:none;margin:0}
#controlPanel #pqvUITheme>.foldTabBody{display:grid;gap:9px;padding:6px 2px;min-width:0}
#controlPanel #pqvUITheme .pqvThemeGallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(88px,100%),1fr));gap:6px;min-width:0}
#controlPanel.panel #pqvUITheme .pqvThemeGallery button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;min-width:0;min-height:58px;border:1px solid var(--pqv-ui-line,#d6d7e9);border-radius:8px;background:var(--pqv-ui-input,#fafaff);color:var(--pqv-ui-ink,#19172c);font-size:calc(var(--uiFontSize,14px) * 0.85714286);padding:5px 4px}
#controlPanel.panel #pqvUITheme .pqvThemeGallery button[aria-pressed=true]{border-color:var(--pqv-ui-accent,#7226dc);background:var(--pqv-ui-soft,#f2ecff);box-shadow:inset 0 0 0 1px var(--pqv-ui-accent,#7226dc)}
#controlPanel .pqvThemeChips{display:flex;gap:3px}
#controlPanel .pqvThemeChips i{display:block;width:15px;height:15px;border-radius:4px;border:1px solid #7773;box-sizing:border-box}
#controlPanel [data-pqv-ui-theme-reset]{justify-self:end;min-height:34px;padding:4px 12px}

/* Scope presentation roles to chrome; do not recolor scene, plots or scientific swatches. */
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#main.overlayPanels #selectionPanel.panel,#controlPanel.panel,#selectionPanel.panel,#pqvPluginsPanel){--ink:var(--pqv-ui-ink)!important;--line:var(--pqv-ui-line)!important;--purple:var(--pqv-ui-accent)!important;--pqvInk:var(--pqv-ui-ink)!important;--pqvLine:var(--pqv-ui-line)!important;--pqvAccent:var(--pqv-ui-accent)!important;background:var(--pqv-ui-bg)!important;color:var(--pqv-ui-ink)!important;border-color:var(--pqv-ui-line)!important;scrollbar-color:var(--pqv-ui-muted) transparent!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#main.overlayPanels #selectionPanel.panel,#controlPanel.panel,#selectionPanel.panel,#pqvPluginsPanel)>summary,html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) #pqvControlTop,html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) #pqvPluginsPanel :is(.pqvManagerTop,.pqvManagerFooter),html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) .pqcaPopoutBar,html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) .pqcaPopoutWrap{background:var(--pqv-ui-bg)!important;color:var(--pqv-ui-ink)!important;border-color:var(--pqv-ui-line)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#main.overlayPanels #selectionPanel.panel,#controlPanel.panel,#selectionPanel.panel,#pqvPluginsPanel) :is(.grp,.foldTab,.subgrp,.foldTabBody,.grp .grid),html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) #pqvPluginsPanel [data-pqv-list]{background:var(--pqv-ui-surface)!important;color:var(--pqv-ui-ink)!important;border-color:var(--pqv-ui-line)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#main.overlayPanels #selectionPanel.panel,#controlPanel.panel,#selectionPanel.panel,#pqvPluginsPanel) :is(.grp>h4, .grp>h4 span){background:transparent!important;color:var(--pqv-ui-ink)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) :is(.foldTab>summary,.subTitle),html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) #pqvPluginsPanel [data-pqv-section]{background:linear-gradient(105deg,var(--pqv-ui-soft),var(--pqv-ui-soft2))!important;color:var(--pqv-ui-ink)!important;border-color:var(--pqv-ui-line)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#main.overlayPanels #selectionPanel.panel,#controlPanel.panel,#selectionPanel.panel,#pqvPluginsPanel) :is(.controlSearchBox,.pqvManagerSearch,.pqvPluginUiRow,.pqTabs,.pqIsoTabs,.pqNavLayers){background:var(--pqv-ui-input)!important;color:var(--pqv-ui-ink)!important;border-color:var(--pqv-ui-line)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#main.overlayPanels #selectionPanel.panel,#controlPanel.panel,#selectionPanel.panel,#pqvPluginsPanel) :is(button,select,input[type=text],input[type=number],input[type=search],textarea){background:var(--pqv-ui-input)!important;color:var(--pqv-ui-ink)!important;border-color:var(--pqv-ui-line)!important;accent-color:var(--pqv-ui-accent)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#main.overlayPanels #selectionPanel.panel,#controlPanel.panel,#selectionPanel.panel,#pqvPluginsPanel) :is(label,output,.small,.status){color:var(--pqv-ui-ink)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#main.overlayPanels #selectionPanel.panel,#controlPanel.panel,#selectionPanel.panel,#pqvPluginsPanel) :is(input,select,button){accent-color:var(--pqv-ui-accent)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#main.overlayPanels #selectionPanel.panel,#controlPanel.panel,#selectionPanel.panel,#pqvPluginsPanel) :is(input::placeholder, .controlSearchLabel>svg, .pqvManagerFooter span, .pqvCoreLabel, .pqvPluginIcon, .pqvBranchToggle, .pqvPluginGrip){color:var(--pqv-ui-muted)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) .pqNavRail{background:linear-gradient(105deg,var(--pqv-ui-soft),var(--pqv-ui-soft2))!important;color:var(--pqv-ui-ink)!important;border-color:var(--pqv-ui-line)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) :is(.pqvPluginUiRow,.pqTabs,.pqNavHost) button:not([aria-pressed=true]){background:transparent!important;color:var(--pqv-ui-ink)!important;border-color:transparent!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) :is(.pqvPluginUiRow,.pqTabs,.pqIsoTabs) button[aria-pressed=true],html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) .pqIsoActions button:first-child,html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) #pqvPluginsPanel .pqvManagerActions [data-pqv-user-action=install]{background:linear-gradient(115deg,var(--pqv-ui-strong),var(--pqv-ui-strong2))!important;color:var(--pqv-ui-activeText)!important;border-color:var(--pqv-ui-accent)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) .pqNavHost button[aria-pressed=true],html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) #pqvPluginsPanel [data-pqv-reorder][aria-pressed=true]{background:var(--pqv-ui-soft2)!important;color:var(--pqv-ui-strong)!important;border-color:var(--pqv-ui-line)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#main.overlayPanels #selectionPanel.panel,#controlPanel.panel,#selectionPanel.panel,#pqvPluginsPanel) button:hover:not([aria-pressed=true]):not(:disabled){background:var(--pqv-ui-soft)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) .grp>h4>.pqvUsageHelp{background:var(--pqv-ui-soft)!important;color:var(--pqv-ui-accent)!important;border-color:transparent!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) #pqvSectionMarkers .pqvMarkerGallery button,html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) #pqvUITheme .pqvThemeGallery button{background:var(--pqv-ui-input)!important;color:var(--pqv-ui-ink)!important;border-color:var(--pqv-ui-line)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) #pqvSectionMarkers .pqvMarkerGallery button[aria-pressed=true],html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) #pqvUITheme .pqvThemeGallery button[aria-pressed=true]{background:var(--pqv-ui-soft2)!important;color:var(--pqv-ui-ink)!important;border-color:var(--pqv-ui-accent)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) #pqvPluginsPanel .pqvPluginSwitchRow{border-color:var(--pqv-ui-line)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) #pqvPluginsPanel .pqvPluginChild,html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) #pqvPluginsPanel .pqvPluginMoves button{background:var(--pqv-ui-input)!important;color:var(--pqv-ui-ink)!important;border-color:var(--pqv-ui-line)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) #pqvPluginsPanel .pqvPluginSwitch{background:var(--pqv-ui-line)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) #pqvPluginsPanel .pqvPluginSwitch:checked{background:var(--pqv-ui-accent)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#main.overlayPanels #selectionPanel.panel,#controlPanel.panel,#selectionPanel.panel,#pqvPluginsPanel) :focus-visible{outline-color:var(--pqv-ui-accent)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#main.overlayPanels #selectionPanel.panel,#controlPanel.panel,#selectionPanel.panel,#pqvPluginsPanel) :is(.pqvPluginDragging,.pqvPluginDrop){background:var(--pqv-ui-soft)!important;color:var(--pqv-ui-ink)!important;border-color:var(--pqv-ui-line)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) .pqIsoActions{background:var(--pqv-ui-bg)!important;color:var(--pqv-ui-ink)!important;border-color:var(--pqv-ui-line)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) label[data-iso-section]::before,html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(#main.overlayPanels #controlPanel.panel,#controlPanel.panel) #pqviewerIsoStatus{color:var(--pqv-ui-ink)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(.pqcaPanelIconBtn,.plotQuickBtn,.modeBtn,.actionBtn){background:var(--pqv-ui-surface)!important;color:var(--pqv-ui-ink)!important;border-color:var(--pqv-ui-line)!important}
html[data-pqv-ui-theme]:not([data-pqv-ui-theme=lavender]):not([data-pqv-ui-theme=legacy]) :is(.pqcaPanelIconBtn,.plotQuickBtn,.modeBtn,.actionBtn).active{background:linear-gradient(115deg,var(--pqv-ui-strong),var(--pqv-ui-strong2))!important;color:var(--pqv-ui-activeText)!important;border-color:var(--pqv-ui-accent)!important;box-shadow:0 0 0 2px var(--pqv-ui-bg)!important}
html[data-pqv-ui-theme=midnight] :is(#main.overlayPanels #controlPanel.panel,#main.overlayPanels #selectionPanel.panel,#controlPanel.panel,#selectionPanel.panel,#pqvPluginsPanel){color-scheme:dark}
`;
  s.textContent+=`
/* Mark headings and selected section tabs, not modes, tool buttons, or All. */
#controlPanel.panel[data-pqv-marker]:not([data-pqv-marker=none]) :is(.pqDetailStrip,.pqIsoTabs)>button[aria-pressed=true]:not([data-section=All])::before,
#controlPanel.panel[data-pqv-marker]:not([data-pqv-marker=none]) .pqvMarkerTabExample::before{
  content:"";display:inline-block;vertical-align:-.09em;flex:none;margin-inline-end:.34em;
  inline-size:min(var(--pqv-marker-size),.98em);block-size:min(var(--pqv-marker-size),.98em);
  opacity:var(--pqv-marker-opacity);background:var(--pqv-marker-tab-color);
  -webkit-mask:var(--pqv-marker-image) center/contain no-repeat;mask:var(--pqv-marker-image) center/contain no-repeat;pointer-events:none
}

#controlPanel [data-pqv-heading-marker]{display:none}
#controlPanel.panel[data-pqv-marker]:not([data-pqv-marker=none]) [data-pqv-heading-marker],
#controlPanel.panel[data-pqv-marker]:not([data-pqv-marker=none]) .pqvMarkerHeadingExample::before{
  content:"";display:inline-block;vertical-align:middle;align-self:center;flex:none;margin-inline-end:.38em;
  inline-size:var(--pqv-marker-size);block-size:var(--pqv-marker-size);
  background-color:var(--pqv-marker-color);opacity:var(--pqv-marker-opacity);
  -webkit-mask:var(--pqv-marker-image) center/contain no-repeat;mask:var(--pqv-marker-image) center/contain no-repeat;mask-mode:alpha;pointer-events:none
}
#controlPanel .pqvMarkerPreview{min-width:0;border-block:1px solid var(--pqv-ui-line,#d6d7e9);padding-block:7px}
#controlPanel .pqvMarkerPreview p{margin:0 0 .5em;color:var(--pqv-ui-muted,#625870);font-size:.86em;line-height:1.34}
#controlPanel .pqvMarkerPreview>div{display:flex;flex-wrap:wrap;align-items:center;gap:.4em .7em}
#controlPanel .pqvMarkerHeadingExample{display:inline-flex;align-items:center;font-weight:700;font-size:1em}
#controlPanel .pqvMarkerTabExample{display:inline-flex;align-items:center;border-radius:7px;padding:.39em .62em;font-size:.93em;font-weight:650;
  background:linear-gradient(115deg,var(--pqv-ui-strong,#6521d5),var(--pqv-ui-strong2,#9134e8));color:var(--pqv-ui-activeText,#fff)}
#controlPanel #pqvSectionMarkers>.foldTabBody{display:grid;gap:9px;padding:6px 2px}
#controlPanel #pqvSectionMarkers>.foldTabBody{container-type:inline-size}
#controlPanel #pqvSectionMarkers .pqvMarkerGallery{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;width:100%;min-width:0}
@container(max-width:191px){#controlPanel #pqvSectionMarkers .pqvMarkerGallery{grid-template-columns:repeat(2,minmax(0,1fr))}}
#controlPanel.panel #pqvSectionMarkers .pqvMarkerGallery button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:66px;min-width:0;padding:5px 2px;border:1px solid #dedbea;background:#faf9ff;color:var(--ink,#211c35);border-radius:8px;font-size:calc(var(--uiFontSize,14px) * 0.78571429);white-space:normal;line-height:1.15}
#controlPanel.panel #pqvSectionMarkers .pqvMarkerGallery button[aria-pressed=true]{border-color:#aa87de;background:#eee6fa;color:#572e8a}
#controlPanel #pqvSectionMarkers .pqvMarkerSwatch{display:block;width:1em;height:1em;line-height:1;font-size:calc(var(--uiFontSize,14px) * 1.35);text-align:center;color:var(--pqv-marker-color,#9278b6)}
#controlPanel #pqvSectionMarkers button:not([data-pqv-marker-choice=none]) .pqvMarkerSwatch{background-color:var(--pqv-marker-color,#9278b6);-webkit-mask:var(--pqv-gallery-image) center/contain no-repeat;mask:var(--pqv-gallery-image) center/contain no-repeat;mask-mode:alpha}
#controlPanel #pqvSectionMarkers .pqvMarkerRows{display:grid;gap:7px;min-width:0}
#controlPanel #pqvSectionMarkers .pqvMarkerRows label{display:flex;align-items:center;gap:6px;justify-content:flex-start;min-width:0;flex-wrap:wrap}
#controlPanel #pqvSectionMarkers .pqvMarkerRows select{margin-left:auto;min-height:34px}
#controlPanel #pqvSectionMarkers input[type=color]{width:38px;height:34px;min-width:38px;padding:3px}
#controlPanel #pqvSectionMarkers input[type=color]:disabled{opacity:.45}
#controlPanel #pqvSectionMarkers input[type=range]{flex:1 1 62px;min-width:42px;max-width:100%;margin-left:auto}
#controlPanel #pqvSectionMarkers output{width:36px;text-align:right;font-variant-numeric:tabular-nums}
#controlPanel #pqvSectionMarkers [data-pqv-marker-reset]{justify-self:end;font-size:calc(var(--uiFontSize,14px) * 0.85714286);min-height:34px;padding:4px 12px}
`;
  doc.head.append(s);
}
function detailMarkup(){return '<div class="pqvPluginUiRow" role="group" aria-label="Settings detail">'+levels.map(v=>'<button type="button" data-pqv-detail="'+v+'">'+v[0].toUpperCase()+v.slice(1)+'</button>').join("")+'</div>';}
function updateDetail(root,state){
  for(const b of root.querySelectorAll("[data-pqv-detail]")){const value=String(b.dataset.pqvDetail===state.level);if(b.getAttribute("aria-pressed")!==value)b.setAttribute("aria-pressed",value);}
}
function mark(el,hide,desired){if(!el)return;if(desired){if(hide)desired.add(el);else desired.delete(el);}else el.classList.toggle(filtered,hide);}
function filterParameters(root,descriptors,state,required=()=>false,desired){
  const rows=new Map(),ids=new Set(descriptors.map(s=>s.controlId));
  for(const s of descriptors){
    const e=find(root,s.controlId);if(!e)continue;
    const row=e.closest("label")||e;
    const rank=required(e)?0:Math.max(0,levels.indexOf(s.level));
    rows.set(row,Math.min(rows.get(row)??2,rank));
  }
  for(const [row,rank] of rows){
    // A row can contain an unclassified control: never hide that control.
    const others=[...row.querySelectorAll("input,select,textarea,button")].some(e=>!ids.has(e.id));
    const hide=!others&&rank>levels.indexOf(state.level),focused=hide&&row.contains(root.ownerDocument.activeElement);
    if(focused&&desired)state.focusExempt.add(row);
    mark(row,hide&&!focused,desired);
  }
}
// Usage lives with each plugin; its original details remain available for search and All.
const pluginUsage={
  "file-data":"Load a structure or saved scene from Files, adjust import options in CIF, or download committed geometry or the current view from Export.",
  "blender-export":"Export for Blender saves supported geometry and the current camera as a local Blender scene JSON file. Import that file in Blender using the PQViewer import script.",
  appearance:"Choose a renderer, adjust scene visibility, then tune the color theme, fonts, color scales and section markers.",
  "atoms-bonds":"Adjust atom and bond representation, radii and colors. Choose periodic bond completion and labels as needed.",
  materials:"Choose the material and adjust shading parameters for the active representation.",
  polyhedra:"In Rules, add center–ligand pairs with distance ranges, choose Boundary, then build. Complete ligands adds only the neighbors needed by centers inside the boundary. Display markers do not change the structure. Simple retains the original coordination controls and Network.",
  neighborGraphPanel:"Choose neighbors and the distance criteria, then enable the neighbor graph. Inspect connectivity before changing the criteria.",
  supercell:"Use Repeat to display periodic replicas. Create supercell as structure explicitly builds an enlarged structure. Matrix accepts a 3 × 3 integer transformation; Display controls cell and periodic isosurface visibility.",
  md:"Load an OpenMX MD trajectory, choose the frame or playback controls, then adjust display and the physical quantities to visualize.",
  "camera-view":"Choose perspective or orthographic projection and adjust navigation, orbit pivot and camera parameters.",
  symmetry:"Load a periodic structure and choose the distance tolerance before running symmetry analysis. The current Moyo analyzer does not use the angle tolerance. Standardization and primitive-cell conversion change the structure.",
  "local-symmetry":"Select atoms or a local environment and adjust the neighbor and symmetry criteria to inspect local symmetry.",
  reciprocal:"Load a periodic structure, choose the reciprocal dimension, then configure the k-path and Brillouin-zone display.",
  unfolding:"Load a supercell structure, search for reference candidates and inspect the chosen reference before enabling the overlay.",
  builder:"Select or add atoms, use Groups and Transform to edit the structure, and use Cell to edit the lattice. Check the resulting structure before saving.",
  crystalBuilderPanel:"Choose a structure prototype and elements, set lattice parameters, then choose repeat and build options before creating the crystal.",
  surfaceBuilderPanel:"Choose a Miller plane, define the slab and termination, then generate adsorption sites and export or build the surface.",
  interface:"Load the two structures, set their surface orientations and match the lattices, then inspect the interface geometry before building or exporting.",
  field:"Load scalar or vector volumetric data in Source. Choose Isosurface, Slice, Field glyphs, Lagrange or Bader for the desired visualization or analysis. Use Crop to limit the region.",
  objects:"Add an object, select it in the list, then edit its transform and geometry. JSON and History contain import/export and editing controls.",
  speck:"Choose the available Speck bridge controls and review the transfer status before viewing the exported structure.",
  webxr:"Use the XR controls on a compatible device and follow the session status and input instructions.",
  keymap:"Review or edit shortcuts by category. Use import/export to save a keymap and restore it when needed.",
  "debug-status":"Check rendering, connection and diagnostic status when investigating problems."
};
const surfaceHelpSteps=[
  ["Plane / Slab",["Preview displays the plane.","Build slab replaces the structure."]],
  ["Termination",["Analyze finds layers along slab c.","Top / Bottom choose site references."]],
  ["Sites",["Generate shows site markers.","Place adds atoms."]]
];
function usageTitle(group){
  const h=group.querySelector(":scope > h4")?.cloneNode(true);
  for(const el of h?.querySelectorAll("button,svg")||[])el.remove();
  return h?.textContent.trim()||titleOf(group)||group.dataset.pqvParent||group.id||"Plugin";
}
function showPluginUsage(group,button){
  const doc=group.ownerDocument,title=usageTitle(group);
  const content=doc.createDocumentFragment();
  const intro=doc.createElement("p");
  intro.textContent=pluginUsage[group.id]||pluginUsage[group.dataset.pqvParent]||"Use the plugin's settings to configure its operations. All shows every available section; search locates settings across the control panel.";
  content.append(intro);
  const navigator=!!group.closest(".pqNavActive");
  const surfaceGuide=navigator&&group.id==="surfaceBuilderPanel";
  const interfaceGuide=navigator&&group.id==="pqcaInterfaceBuilderPanel"&&group.hasAttribute("data-ibx-mounted");
  if(surfaceGuide){
    const heading=doc.createElement("h5"),steps=doc.createElement("ol");
    heading.textContent="Quick guide";
    content.append(heading,steps);
    for(const [title,lines] of surfaceHelpSteps){
      const step=doc.createElement("li"),label=doc.createElement("strong");
      label.textContent=title+": ";
      step.append(label,lines.join(" "));steps.append(step);
    }
  }
  // Copy only explanatory markup, without IDs, listeners, or live form controls.
  function copy(node,parent){
    if(node.nodeType===3){parent.append(doc.createTextNode(node.textContent));return;}
    if(node.nodeType!==1||/^(SCRIPT|STYLE|BUTTON|INPUT|SELECT|TEXTAREA|SVG|IFRAME)$/.test(node.tagName))return;
    const reference=interfaceGuide&&node.matches(".ibUsage details.ibx-quiet");
    const referenceTitle=interfaceGuide&&node.matches("summary")&&parent.matches?.("details.pqvHelpReference");
    const tag=reference?"details":referenceTitle?"summary":/^(P|OL|UL|LI|B|STRONG|EM|CODE|PRE|BR|BLOCKQUOTE|H5|H6)$/.test(node.tagName)?node.tagName.toLowerCase():node.classList.contains("subTitle")?"h5":node.matches("div")?"div":"span";
    const el=doc.createElement(tag);
    if(reference)el.className="pqvHelpReference";
    if(referenceTitle){el.style.cursor="pointer";el.style.fontWeight="600";}
    parent.append(el);for(const child of node.childNodes)copy(child,el);
    if(interfaceGuide&&node.matches(".ibx-guide > li > b"))el.append(": ");
  }
  for(const usage of group.querySelectorAll("details")){
    const summary=usage.querySelector(":scope > summary"),name=summary?.textContent.trim()||"";
    if(!/^(Usage\b|Help \/ shortcuts note|Notes$)/i.test(name))continue;
    if(!interfaceGuide){
      const heading=doc.createElement("h5");
      heading.textContent=surfaceGuide?"Site selection tips":name;
      content.append(heading);
    }
    for(const child of usage.childNodes)if(child!==summary)copy(child,content);
  }
  if(group.matches("#polyhedraPanel.pqvPolyInspector")){
    content.replaceChildren();
    [...group.querySelectorAll(".pqvPolyUsage")].forEach((usage,i)=>{
      const heading=doc.createElement("h5");
      heading.textContent=i===0?"Geometry":"Network";
      content.append(heading);
      for(const child of usage.querySelectorAll(":scope > .small"))copy(child,content);
    });
  }
  window.pqvShowHelpPopover?.(button,title+" — Usage",content);
}
// Keep the existing Polyhedra controls and restore their original positions outside the Navigator.
function polyhedraInspectorLayout(root, active, state){
  if(!active){
    if(state) state.restore();
    return null;
  }
  if(state)return state;
  const panel=find(root,"polyhedraPanel"),doc=root.ownerDocument;
  if(!panel)return null;
  const control=id=>panel.querySelector("#"+id);
  const box=id=>control(id)?.closest(".subgrp");
  const build=box("polySetCentersBtn"),criteria=box("polyCenterElements"),result=box("polyhedraStatus");
  const options=box("polyNetworkTubeRadius"),analysis=box("polyNetworkAnalyzeBtn"),lighting=box("polyLightMode");
  const usage=[build?.previousElementSibling,options?.previousElementSibling];
  const output=control("polyNetworkOutput"),copyReport=control("polyNetworkCopyBtn");
  const obj=control("exportPolyhedraObjBtn"),csv=control("exportPolyhedraStatsCsvBtn");
  if(![build,criteria,result,options,analysis,lighting,output,copyReport,obj,csv].every(Boolean))return null;
  if(!usage.every(x=>x?.querySelector(":scope > .subTitle")?.textContent.trim()==="<Usage>"))return null;
  const undo=[];
  const tag=(node,name)=>{if(!node||node.classList.contains(name))return;node.classList.add(name);undo.push(()=>node.classList.remove(name));};
  const label=(node,value)=>{if(!node)return;const old=node.textContent;node.textContent=value;undo.push(()=>{node.textContent=old;});};
  const move=(node,parent,before=null)=>{
    const anchor=doc.createComment("polyhedra-layout");
    node.before(anchor);parent.insertBefore(node,before);
    undo.push(()=>anchor.replaceWith(node));
  };
  const row=(parent,text,className,before=null)=>{
    const item=doc.createElement("div"),title=doc.createElement("span");
    item.className=className;title.textContent=text;item.append(title);
    parent.insertBefore(item,before);undo.push(()=>item.remove());return item;
  };
  tag(panel,"pqvPolyInspector");
  usage.forEach(n=>tag(n,"pqvPolyUsage"));
  [[build,"Build","pqvPolyBuild"],[criteria,"Coordination","pqvPolyCriteria"],[result,"Result & export","pqvPolyResult"],[options,"Network settings","pqvPolyOptions"],[analysis,"Analysis","pqvPolyAnalysis"]].forEach(([section,text,cls])=>{
    tag(section,cls);label(section.querySelector(":scope > .subTitle"),text);
  });
  tag(lighting,"pqvPolyLighting");
  move(result,criteria.parentNode,control("pqvRulesBox")||criteria);
  const buildStatus=control("polyhedraStatus"), statsStatus=control("polyhedraAnalysisStatus");
  const summary=row(result,"0 polyhedra","pqvPolyResultSummary",statsStatus);
  const count=summary.firstElementChild;
  const trigger=doc.createElement("button");
  trigger.type="button";trigger.textContent="Details";
  trigger.setAttribute("aria-haspopup","dialog");trigger.setAttribute("aria-controls","pqvPolyResultDetails");
  summary.append(trigger);
  const dialog=doc.createElement("dialog");
  dialog.id="pqvPolyResultDetails";dialog.className="pqvPolyResultDetails";dialog.setAttribute("aria-label","Polyhedra details");
  const heading=doc.createElement("div"),headingText=doc.createElement("strong"),close=doc.createElement("button");
  headingText.textContent="Polyhedra details";close.type="button";close.textContent="Close";
  heading.append(headingText,close);dialog.append(heading);result.append(dialog);
  undo.push(()=>{if(dialog.open)dialog.close();dialog.remove();});
  move(buildStatus,dialog);move(statsStatus,dialog);
  trigger.onclick=()=>{if(!dialog.open)dialog.showModal();};
  close.onclick=()=>dialog.close();
  dialog.addEventListener("keydown",event=>{
    if(event.key!=="Escape")return;
    event.preventDefault();event.stopPropagation();dialog.close();
  });
  dialog.addEventListener("click",event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
  const writeCount=()=>{
    const n=Number(/^Polyhedra: (\d+) built/.exec(buildStatus.textContent)?.[1]||0);
    count.textContent=n+(n===1?" polyhedron":" polyhedra");
  };
  const observer=new doc.defaultView.MutationObserver(writeCount);
  observer.observe(buildStatus,{childList:true,characterData:true,subtree:true});
  writeCount();undo.push(()=>observer.disconnect());
  const exports=row(result,"Export","pqvPolyOutputRow");
  for(const [button,text] of [[obj,"Geometry · OBJ"],[csv,"Stats · CSV"]]){
    const aria=button.getAttribute("aria-label");
    button.setAttribute("aria-label",aria||button.textContent.trim());
    undo.push(()=>aria===null?button.removeAttribute("aria-label"):button.setAttribute("aria-label",aria));
    label(button,text);move(button,exports);
  }
  const report=row(analysis,"Report","pqvPolyOutputRow pqvPolyReportRow",output);
  move(copyReport,report);
  for(const id of ["polyCenterElements","polyLigandElements","polyCutoff","polyGroupFilter","polyNetworkTubeRadius","polyNetworkFaceOpacity","polyLightMode","polyLightAmbient","polyLightDiffuse","polyLightFill","polyLightSpecular","polyLightRim","polyOpacity","polyFaceColor","polyEdgeColor","polyEdgeWidth"]){
    tag(control(id)?.closest("label"),"pqvPolyField");
  }
  tag(control("polyAutoRebuildOnSelection")?.closest("label"),"pqvPolyWrap");
  return {restore(){for(const reset of undo.reverse())reset();}};
}
// Group only the Navigator presentation; preserve original form nodes and legacy order.
function supercellInspectorLayout(root, active, state){
  if(!active){
    if(state)state.restore();
    return null;
  }
  if(state)return state;
  const panel=root.querySelector("[data-pqv-parent=supercell]"),doc=root.ownerDocument;
  if(!panel)return null;
  const query=id=>panel.querySelector("#"+id);
  const body=id=>query(id)?.closest(".foldTabBody");
  const repeat=body("repX"),matrix=body("superMatrix00"),display=body("showCell");
  const build=query("buildSupercellBtn"),ratio=query("superMatrixInfo"),reset=query("resetSuperMatrixBtn"),createMatrix=query("buildMatrixSupercellBtn");
  const displayRows=[["showCell",null],["showSubcellLines","subcellLines"],["periodicIso","buildSupercell"]].map(([id,key])=>[
    query(id)?.closest("label"),key?display?.querySelector('[data-help="'+key+'"]'):null
  ]);
  if(![repeat,matrix,display,build,ratio,reset,createMatrix].every(Boolean)||!displayRows.every(([label])=>label))return null;
  const undo=[];
  const tag=(node,cls)=>{node.classList.add(cls);undo.push(()=>node.classList.remove(cls));};
  const make=(parent,tagName,cls,text="",atStart=false)=>{
    const item=doc.createElement(tagName);item.className=cls;item.textContent=text;
    if(atStart)parent.prepend(item);else parent.append(item);
    undo.push(()=>item.remove());
    return item;
  };
  const move=(node,parent)=>{
    const anchor=doc.createComment("supercell-layout");node.before(anchor);parent.append(node);
    undo.push(()=>anchor.replaceWith(node));
  };
  tag(panel,"pqvSuperInspector");
  tag(repeat,"pqvSuperRepeat");
  make(repeat,"span","pqvSuperMode","Display only",true);
  const section=make(repeat,"div","pqvSuperCreate");
  make(section,"span","pqvSuperTitle","Create structure");
  move(build,section);
  make(section,"span","small pqvSuperNote","Updates the atoms and cell.");
  const actions=make(matrix,"div","pqvSuperMatrixActions");
  [ratio,reset,createMatrix].forEach(item=>move(item,actions));
  for(const [label,help] of displayRows){
    const row=make(display,"div","pqvSuperDisplayRow");
    move(label,row);
    if(help)move(help,row);
  }
  return {restore(){for(const reset of undo.reverse())reset();}};
}
// Reuse MD form nodes so playback and detached event owners remain unchanged.
function mdInspectorLayout(root,active,state){
  const panel=find(root,"pqcaOpenmxMdTab");
  if(state&&(!active||state.panel!==panel)){state.restore();state=null;}
  if(!active||!panel||state)return state;
  const doc=root.ownerDocument,g=panel.querySelector(":scope > .grid");
  const e=id=>panel.querySelector("#pqcaMd"+id);
  const box=id=>e(id)?.closest(".subgrp");
  const playback=box("PlayPause"),options=box("Fps"),physical=box("ShowForce");
  if(!g||![playback,options,physical].every(Boolean))return null;
  const undo=[];
  const tag=(node,...classes)=>{node.classList.add(...classes);undo.push(()=>node.classList.remove(...classes));};
  const make=(parent,tagName,cls="",text="",before=null)=>{
    const item=doc.createElement(tagName);if(cls)item.className=cls;item.textContent=text;
    parent.insertBefore(item,before);undo.push(()=>item.remove());return item;
  };
  const move=(node,parent)=>{
    const anchor=doc.createComment("md-layout");node.before(anchor);parent.append(node);
    undo.push(()=>anchor.replaceWith(node));
  };
  const text=(node,value)=>{
    const old=[...node.childNodes].filter(n=>n.nodeType===3).map(n=>[n,n.textContent]);
    old.forEach(([n],i)=>{n.textContent=i===0?value:"";});
    undo.push(()=>old.forEach(([n,s])=>{n.textContent=s;}));
  };
  const aria=(node,value)=>{
    const old=node.getAttribute("aria-label");node.setAttribute("aria-label",value);
    undo.push(()=>old===null?node.removeAttribute("aria-label"):node.setAttribute("aria-label",old));
  };
  const label=id=>e(id).closest("label");
  tag(panel,"mdReview");
  const source=make(g,"div","mdrSource","",e("Open"));
  move(e("Open"),source);move(e("FileName"),source);
  const alert=make(source,"span","mdrLoadAlert");alert.setAttribute("role","status");alert.hidden=true;
  tag(playback,"mdrPlayback");
  text(playback.querySelector(".subTitle"),"Playback");
  const seek=make(playback,"div","mdrSeek");
  move(e("Frame"),seek);move(e("FrameCount"),seek);aria(e("Frame"),"Trajectory frame");
  const travel=make(playback,"div","mdrTravel");
  for(const [id,name] of [["First","First frame"],["Prev","Previous frame"],["PlayPause",null],["Next","Next frame"],["Last","Last frame"]]){
    const button=e(id);move(button,travel);if(name)aria(button,name);
  }
  const controls=make(playback,"div","mdrState");
  move(e("Status"),controls);move(e("Stop"),controls);move(e("Metadata"),playback);
  tag(options,"mdrOptions");
  tag(physical,"mdrPhysics","mdCompact");
  text(physical.querySelector(".subTitle"),"Physical quantities");
  const head=make(physical,"div","mdcRow mdcHeader");
  for(const [cls,name] of [["mdcName","Arrows"],["mdcScale","Scale"],["mdcCone","Cone"],["mdcOrigin","Origin"]]){
    make(head,"span",cls,name);
  }
  for(const name of ["Force","Velocity","Spin"]){
    const row=make(physical,"div",["mdrQuantity", "mdr"+name,"mdcRow"].join(" "));
    const toggle=label("Show"+name);
    text(toggle," "+name);aria(e("Show"+name),name+" arrows");tag(toggle,"mdcName");move(toggle,row);
    for(const [suffix,cls,field] of [["Scale","mdcScale","scale"],["ConeScale","mdcCone","cone"],["Origin","mdcOrigin","origin"]]){
      const control=e(name+suffix),fieldLabel=control.closest("label");
      text(fieldLabel,"");aria(control,name+" "+field);tag(fieldLabel,cls);move(fieldLabel,row);
    }
  }
  const charge=make(physical,"div","mdrQuantity mdrCharge mdcCharge");
  move(label("ShowCharge"),charge);move(label("ChargeRange"),charge);
  const toggles=make(charge,"div","mdcChargeLabels");
  move(label("ChargeLabels"),toggles);move(label("SpinLabels"),toggles);
  const frame=e("Frame"),status=e("Status");
  const buttons=["First","Prev","PlayPause","Next","Last","Stop"].map(e),initial=buttons.map(b=>b.disabled);
  const sync=()=>{
    buttons.forEach((b,i)=>{b.disabled=initial[i]||frame.disabled;});
    const value=status.textContent.trim();
    const hasError=/^[A-Z][A-Z0-9_]+(?::|\s*\()/.test(value);
    alert.hidden=!hasError;
    if(alert.textContent!==(hasError?value:""))alert.textContent=hasError?value:"";
  };
  const observer=new doc.defaultView.MutationObserver(sync);
  observer.observe(frame,{attributes:true,attributeFilter:["disabled"]});
  observer.observe(status,{childList:true,subtree:true,characterData:true});
  sync();
  return {panel,restore(){
    observer.disconnect();buttons.forEach((b,i)=>{b.disabled=initial[i];});
    for(const reset of undo.reverse())reset();
  }};
}
// Rearrange only the Camera inspector; restore the original nodes outside Navigator.
function cameraInspectorLayout(root,active,state){
  if(!active){if(state)state.restore();return null;}
  if(state)return state;
  const panel=root.querySelector('[data-pqv-parent="camera-view"]'),doc=root.ownerDocument;
  if(!panel)return null;
  const findControl=id=>panel.querySelector("#"+id);
  const label=id=>findControl(id)?.closest("label");
  const body=id=>findControl(id)?.closest(".foldTabBody");
  const nav=body("mousePreset"),pivot=body("pivotMode"),lens=body("cameraFov");
  const marker=findControl("togglePivotMarkerBtn"),activeButton=findControl("setActiveAtomBtn");
  const sensitivity=[["orbitSensitivity","Orbit"],["mouseSensitivity","Mouse"],["panSensitivity","Pan"],["zoomSensitivity","Zoom"]];
  const fields=["projectionMode","orthoScale","mousePreset","interactionMode","pivotMode","activeAtomSelect","orbitMaxStep"];
  if(![nav,pivot,lens,marker,activeButton,...fields.map(label),...sensitivity.map(([id])=>label(id))].every(Boolean))return null;
  const undo=[];
  const tag=(node,name)=>{node.classList.add(name);undo.push(()=>node.classList.remove(name));};
  const row=(parent,cls,before=null)=>{
    const block=doc.createElement("div");block.className=cls;
    parent.insertBefore(block,before);undo.push(()=>block.remove());return block;
  };
  const move=(node,parent)=>{
    const anchor=doc.createComment("camera-layout");node.before(anchor);parent.append(node);
    undo.push(()=>anchor.replaceWith(node));
  };
  const caption=(node,value)=>{
    const n=[...node.childNodes].find(x=>x.nodeType===3);
    if(!n)return;
    const old=n.textContent;n.textContent=value+" ";undo.push(()=>{n.textContent=old;});
  };
  tag(panel,"cameraReview");for(const id of fields)tag(label(id),"crField");
  for(const id of ["projectionMode","mousePreset"])tag(label(id),"crHelpField");
  const response=row(nav,"crResponse"),heading=doc.createElement("span");
  heading.className="crKey";heading.textContent="Navigation sensitivity";response.append(heading);
  for(const [id,short] of sensitivity){
    const input=findControl(id),aria=input.getAttribute("aria-label");
    input.setAttribute("aria-label",aria||short+" sensitivity");
    undo.push(()=>aria===null?input.removeAttribute("aria-label"):input.setAttribute("aria-label",aria));
    const item=label(id);caption(item,short);move(item,response);
  }
  const limit=row(nav,"crOrbitLimit");move(label("orbitMaxStep"),limit);
  tag(pivot,"crPivot");
  const actions=row(pivot,"crPivotActions",label("activeAtomSelect").nextSibling);
  move(marker,actions);move(activeButton,actions);
  tag(lens,"crLens");
  for(const [id,name] of [["cameraFov","FOV"],["cameraNear","Near"],["cameraFar","Far"]]){
    const item=label(id);if(item)caption(item,name);
  }
  return {restore(){for(const reset of undo.reverse())reset();}};
}
// Keep reciprocal computations and export owner nodes intact across Navigator modes.
// The navigator owns only presentation. The original controls still own commands.
function unfoldingInspectorLayout(root,enabled,previous){
  const panel=find(root,"pqunfoldPanel");
  if(previous && previous.panel!==panel){previous.dispose();previous=null;}
  if(previous){if(enabled){previous.sync();return previous;}previous.dispose();return null;}
  if(!panel)return null;
  const d=panel.ownerDocument,win=d.defaultView;
  const make=(tag,cls="",text="")=>Object.assign(d.createElement(tag),{className:cls,textContent:text});
  const q=id=>find(panel,"pqunfold"+id);
  // A detached panel may start as a DOM clone of an active navigator.
  function restore(){
    for(const slot of panel.querySelectorAll("template[data-uf-slot]")){
      const node=panel.querySelector('[data-uf-moved="'+slot.dataset.ufSlot+'"]');
      if(node){node.removeAttribute("data-uf-moved");slot.before(node);}
      slot.remove();
    }
    for(const el of panel.querySelectorAll("[data-uf-text]")){
      const t=[...el.childNodes].find(n=>n.nodeType===3);
      if(t)t.textContent=el.dataset.ufText;
      el.removeAttribute("data-uf-text");
    }
    q("Status").classList.remove("ufReplacedStatus");
    panel.querySelectorAll("[data-uf-generated]").forEach(el=>el.remove());
    panel.removeAttribute("data-uf-layout");
  }
  if(panel.hasAttribute("data-uf-layout"))restore();
  if(!enabled || !q("FindBtn") || !q("CandidateList") || !q("Output"))return null;
  const body=id=>q(id).closest(".foldTabBody");
  const search=body("FindBtn"), overlay=body("ShowRefCell"), exp=body("Digits");
  const blocks=Array.from(search.querySelectorAll(":scope > .subgrp"));
  if(!search||!overlay||!exp||blocks.length!==3)return null;
  const abort=new win.AbortController();
  const on=(el,evt,fn)=>el.addEventListener(evt,fn,{signal:abort.signal});
  let serial=0;
  function move(node,to){
    if(!node)return;
    const slot=make("template"), key=String(++serial);
    slot.dataset.ufSlot=key;node.dataset.ufMoved=key;node.before(slot);to.append(node);
  }
  function generated(el){el.dataset.ufGenerated="";return el;}
  function rename(el,title){
    const t=[...el.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());
    if(!t)return;
    el.dataset.ufText=t.textContent;
    t.textContent=title;
  }
  function field(id,title){
    const input=q(id), label=input.closest("label"), help=label.nextElementSibling;
    const field=make("div","ufField");
    move(label,field);
    if(title)rename(label,title);
    if(help?.classList.contains("helpBtn"))move(help,field);
    return field;
  }
  const main=generated(make("div","ufForm"));
  const advanced=generated(make("details","ufMore"));
  const moreTitle=make("summary","","Search settings"), more=make("div","ufForm");
  const advancedIds=["VacuumAxis","TopN","MaxCandidates","PositionTol","SpeciesMode","SpeciesAlias"];
  advanced.append(moreTitle,more);search.prepend(main,advanced);
  for(const id of ["Mode","SizeMode","SupercellSize","MaxDet"])main.append(field(id));
  for(const [val,label] of [["hnf","HNF / max det"],["prefer","Prefer known size"],["exact","Exact size only"]]){
    const option=[...q("SizeMode").options].find(o=>o.value===val);
    if(option)rename(option,label);
  }
  const findButton=q("FindBtn"),findHelp=findButton.nextElementSibling;
  const go=make("div","ufActions");main.append(go);
  move(findButton,go);if(findHelp?.classList.contains("helpBtn"))move(findHelp,go);
  for(const id of advancedIds)more.append(field(id));
  const dimensionHelp=blocks[1].querySelector(".small");
  if(dimensionHelp)move(dimensionHelp,more);
  const advice=[...search.querySelectorAll(":scope > .small")].find(el=>el.textContent.includes("幾何学的周期性"));
  if(advice)rename(advice,"Candidates match geometry. For defects, substitutions or reconstructions, verify the reference before using it in OpenMX.");
  const status=q("Status"),changed=generated(make("div","ufHint","Search settings changed. Find candidates again."));
  changed.setAttribute("role","status");status.before(changed);
  const overlayBox=generated(make("div","ufForm"));
  const overlayRef=make("div","ufReference");overlayBox.append(overlayRef);
  overlay.prepend(overlayBox);
  for(const [id,title] of [["ShowRefCell","Reference cell"],["ShowMapLabels","Mapping labels"]]){
    const input=q(id),label=input.closest("label"),help=label.nextElementSibling;
    const row=make("div","ufToggle");
    move(label,row);rename(label," "+title);
    if(help?.classList.contains("helpBtn"))move(help,row);
    overlayBox.append(row);
  }
  const exporter=generated(make("div","ufForm ufExporter")),exportRef=make("div","ufReference");
  const fmt=make("select");fmt.setAttribute("aria-label","Export format");
  const fileTypes=[["Openmx","OpenMX block","OpenMX"],["Csv","Mapping CSV","CSV"],["Json","JSON","JSON"],["Xyz","Reference XYZ","XYZ"]];
  for(const [value,label] of fileTypes){const o=make("option","",label);o.value=value;fmt.append(o);}
  const format=make("div","ufField");const formatLabel=make("label","","Format");formatLabel.append(fmt);format.append(formatLabel);
  const expHelp=q("ExportXyzBtn").nextElementSibling;if(expHelp?.classList.contains("helpBtn"))move(expHelp,format);
  const precision=field("Digits","Precision");
  const actions=make("div","ufActions ufEnd"),preview=make("button","ufQuiet","Preview"),download=make("button","ufDownload");
  preview.type=download.type="button";actions.append(preview,download);
  const code=make("div","ufCode"),header=make("div","ufCodeTop"),caption=make("strong","","OpenMX preview"),copy=make("button","ufQuiet","Copy"),copyStatus=make("span","small");
  copy.type="button";copyStatus.setAttribute("role","status");header.append(caption,copy);code.append(header);
  const out=q("Output");move(out,code);code.append(copyStatus);
  exporter.append(exportRef,format,precision,actions,code);exp.prepend(exporter);
  const defaults={VacuumAxis:"auto",TopN:"20",MaxCandidates:"5000",PositionTol:"0.08",SpeciesMode:"strict",SpeciesAlias:""};
  const searchIds=["Mode","SizeMode","SupercellSize","MaxDet",...advancedIds];
  let resultKey=null,seenSettings=null,settingsChanged=false,opened=false;
  const write=(el,t)=>{if(el.textContent!==t)el.textContent=t;};
  function sync(){
    const selected=q("CandidateList").querySelector(".ufSelected");
    const key=selected?.dataset.ufReference||null;
    if(key!==resultKey){opened=false;resultKey=key;copyStatus.textContent="";}
    const settings=JSON.stringify(searchIds.map(id=>q(id).value));
    if(key){seenSettings=settings;settingsChanged=false;}
    else if(seenSettings!==null && settings!==seenSettings)settingsChanged=true;
    changed.hidden=!settingsChanged;
    status.classList.toggle("ufReplacedStatus",settingsChanged);
    const n=advancedIds.filter(id=>String(q(id).value).trim()!==defaults[id]).length;
    write(moreTitle,n?"Search settings · "+n+" changed":"Search settings");
    for(const el of [overlayRef,exportRef])write(el,key||"No reference selected");
    const kind=fileTypes.find(row=>row[0]===fmt.value)||fileTypes[0];
    const xyz=kind[0]==="Xyz";
    preview.disabled=download.disabled=!key;
    preview.hidden=xyz;precision.hidden=kind[0]!=="Openmx";
    code.hidden=!opened||xyz||!key;
    preview.setAttribute("aria-expanded",String(!code.hidden));
    write(preview,opened?"Hide preview":"Preview");
    write(download,"Download "+kind[2]);write(caption,kind[2]+" preview");
  }
  on(fmt,"change",()=>{opened=false;copyStatus.textContent="";sync();});
  on(preview,"click",()=>{
    opened=!opened;
    if(opened)q("Preview"+fmt.value+"Btn").click();
    sync();
  });
  on(download,"click",()=>q("Export"+fmt.value+"Btn").click());
  on(copy,"click",async()=>{
    if(code.hidden)return;
    try{await win.navigator.clipboard.writeText(out.value);copyStatus.textContent="Copied";}
    catch{out.focus();out.select();copyStatus.textContent="Select and copy the preview text.";}
  });
  on(q("Digits"),"change",()=>{if(opened&&fmt.value==="Openmx")q("PreviewOpenmxBtn").click();});
  for(const id of searchIds)on(q(id),"change",()=>queueMicrotask(sync));
  on(findButton,"click",()=>{settingsChanged=false;seenSettings=null;sync();});
  const observer=new win.MutationObserver(sync);
  observer.observe(q("CandidateList"),{childList:true});
  panel.setAttribute("data-uf-layout","");
  sync();
  return {panel,sync,dispose(){
    abort.abort();observer.disconnect();status.classList.remove("ufReplacedStatus");
    restore();
  }};
}

function reciprocalInspectorLayout(root,active,state){
  const panel=find(root,"reciprocalUnifiedPanel");
  if(state&&(!active||state.panel!==panel)){state.restore();state=null;}
  if(!active||!panel||state)return state;
  const doc=root.ownerDocument,q=id=>panel.querySelector("#"+id),undo=[];
  const tag=(node,name)=>{if(!node||node.classList.contains(name))return;node.classList.add(name);undo.push(()=>node.classList.remove(name));};
  const preview=[
    ["reciprocalKPathOutputBox","pqseekpathOutput","report preview"],
    ["reciprocalExportUnifiedBox","reciprocalUnifiedOutput","output preview"],
  ];
  if(!preview.every(([id,ta])=>q(id)&&q(ta)))return null;
  tag(panel,"bzReview");
  const fields=[
    "pqseekpathDimension","pqseekpathVacuumAxis","pqseekpathSymprec","pqseekpathAngleTolerance",
    "pqseekpathReferenceDistance","pqseekpathVacuumThreshold","pqseekpathThicknessRatio",
    "pqseekpathLengthOutlierRatio","pqseekpathAmbiguousSpan","twoDDiffLen","twoDDiffAngle",
    "twoDPlaneAxes","twoDOverrideLattice","reciprocalExportKind","reciprocalExportLinePoints",
    "reciprocal2DExportKind","reciprocal3DExportKind","reciprocalPngTarget","reciprocalPngScale",
  ];
  for(const id of fields){
    const label=q(id)?.closest("label");tag(label,"bzrField");
    if(label?.querySelector(".helpBtn"))tag(label,"bzrHelp");
  }
  for(const [id,ta,title] of preview){
    const area=q(id),button=doc.createElement("button");
    tag(area,"bzrHasPreview");
    button.type="button";button.className="bzrToggle";button.textContent="Show "+title;
    button.setAttribute("aria-controls",ta);button.setAttribute("aria-expanded","false");
    button.addEventListener("click",()=>{
      const open=area.classList.toggle("bzrPreviewOpen");
      button.setAttribute("aria-expanded",String(open));
      button.textContent=(open?"Hide ":"Show ")+title;
    });
    area.append(button);
    undo.push(()=>{area.classList.remove("bzrPreviewOpen");button.remove();});
  }
  return {panel,restore(){for(const reset of undo.reverse())reset();}};
}
function ensurePluginUsage(root){
  window.pqvBindHelp?.(root);
  for(const group of groups(root)){
    const heading=group.querySelector(":scope > h4");
    if(!heading)continue;
    const name=usageTitle(group),toggle=heading.querySelector(":scope > .grpToggle");
    if(toggle&&!toggle.hasAttribute("aria-label"))toggle.setAttribute("aria-label","Toggle "+name);
    if(heading.querySelector(":scope > .pqvUsageHelp"))continue;
    const button=root.ownerDocument.createElement("button");button.type="button";button.className="helpBtn pqvUsageHelp";
    window.pqvPrepareHelpButton?.(button,"Usage: "+name);
    button.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();showPluginUsage(group,button);});
    heading.append(button);
  }
}
function clearSearchReveal(root,state){
  if(!state.searchReveal)return;
  state.searchReveal.classList.remove("pqvSearchTarget");state.searchReveal=null;
  refreshPluginPanel(root);
}
export function refreshPluginPanel(root){
  const state=states.get(root);if(!state)return;
  updateDetail(root,state);
  syncRows(state);
  // Calculate the final presentation once; never unhide and rehide unchanged rows.
  const desired=new Set();state.focusExempt=new Set();
  arrangeGroups(root,state,desired);
  if(root.classList.contains("pqModern")||!find(root,"controlSearchInput")?.value.trim()){
    filterParameters(root,state.schemas(),state,e=>e.type==="color"&&!!e.closest("[data-pqv-analysis-ui] .lb-marker"),desired);
    for(const el of root.querySelectorAll("[data-pqv-min-level]")){const hide=levels.indexOf(el.dataset.pqvMinLevel)>levels.indexOf(state.level);const focused=hide&&el.contains(root.ownerDocument.activeElement);if(focused)state.focusExempt.add(el);mark(el,hide&&!focused,desired);}
    const light=find(root,"polyLightMode")?.closest("details"),focused=light?.contains(root.ownerDocument.activeElement);
    if(light&&state.level==="basic"&&focused)state.focusExempt.add(light);
    mark(light,state.level==="basic"&&!focused,desired);
  }
  if(state.searchReveal){
    for(let node=state.searchReveal;node&&node.parentElement!==root;node=node.parentElement)desired.delete(node);
  }
  applyChildVisibility(root,state,desired);
  for(const el of root.querySelectorAll("."+filtered))if(!desired.has(el))el.classList.remove(filtered);
  for(const el of desired)if(!el.classList.contains(filtered))el.classList.add(filtered);
  ensurePluginUsage(root);
  applySectionMarkers(root,state);
  state.navigatorRefresh?.();
  root.dataset.pqvReady='1';
}
export function mountPluginPanel(root,schemas,previous=null){
  if(!root||states.has(root))return;
  const inherited=previous&&states.get(previous);
  const prefs=inherited?.prefs??{...loadPrefs(root.ownerDocument),level:"basic"};
  const state={prefs,schemas,get order(){return prefs.order;},set order(v){prefs.order=v;},get visible(){return prefs.visible;},get level(){return prefs.level;},set level(v){prefs.level=v;}};
  states.set(root,state);controls.add(root);style(root.ownerDocument);
  const doc=root.ownerDocument,main=doc===document;
  mountSectionMarkers(root,state);
  mountHeadingMarkers(root);
  mountUiTheme(root);
  mountPanelDensity(root);
  find(root,"pqvPluginsPanel")?.remove(); // Never render the independent manager inside a control clone.
  let box=null;
  if(main){
    box=doc.createElement("details");box.id="pqvPluginsPanel";box.className="panel";
    const puzzle=managerGlyph('<path d="M3 3h7v5h4V3h7v7h-5v4h5v7h-7v-5h-4v5H3v-7h5v-4H3z"/>');
    const searchIcon=managerGlyph('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.1 15.1 5 5"/>');
    box.innerHTML='<summary>'+puzzle+'<b>Plugins</b><button type="button" data-pqv-close aria-label="Close Plugins">'+managerGlyph('<path d="m6 6 12 12M18 6 6 18"/>')+'</button></summary><div class="pqvManagerTop"><div class="pqvManagerActions"><button type="button" data-pqv-reorder aria-pressed="false">'+gripGlyph+'<span>Reorder</span></button><button type="button" data-pqv-reset>Reset order</button><button type="button" data-pqv-user-action="install">+ Install Plugin</button></div><label class="pqvManagerSearch">'+searchIcon+'<input type="search" placeholder="Find plugins" aria-label="Find plugins" data-pqv-query autocomplete="off"></label></div><div data-pqv-list>'+parents.map(p=>(externalManifests.has(p[0])?userRowMarkup(externalManifests.get(p[0])):rowMarkup(p))+childRows(p[0]).map(childMarkup).join("")).join("")+'</div><div data-pqv-empty hidden>No matching plugins.</div><div class="pqvManagerFooter"><button type="button" data-pqv-all="show">Enable all</button><button type="button" data-pqv-all="hide">Disable all</button><span>Drag to reorder</span></div>';
    doc.getElementById("main").append(box);
  }
  state.panel=box;
  let d=find(root,"pqvSettingsDetail");
  if(!d){d=doc.createElement("div");d.id="pqvSettingsDetail";d.className="pqvPluginUiBox";d.innerHTML=detailMarkup();}
  const search=find(root,"controlSearchBox"),summary=root.querySelector(":scope > summary");
  let top=find(root,"pqvControlTop");
  if(!top){top=doc.createElement("div");top.id="pqvControlTop";summary.after(top);}
  if(search)top.append(search);
  let searchToggle=find(root,"pqvControlSearchToggle");
  if(!searchToggle){searchToggle=doc.createElement("button");searchToggle.type="button";searchToggle.id="pqvControlSearchToggle";}
  searchToggle.innerHTML=search?.querySelector("svg")?.outerHTML||managerGlyph('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.1 15.1 5 5"/>');
  searchToggle.setAttribute("aria-controls","controlSearchBox");
  summary.append(d,searchToggle);
  searchToggle.addEventListener("click",e=>{
    e.preventDefault();
    const input=find(root,"controlSearchInput"),open=search?.hidden!==false;
    setControlSearchOpen(root,open);
    if(open){input?.focus();input?.select();}
    else{
      if(input?.value){input.value="";input.dispatchEvent(new doc.defaultView.Event("input",{bubbles:true}));window.pqcaApplyControlSearch?.(root);}
      refreshPluginPanel(root);searchToggle.focus({preventScroll:true});
    }
  });
  // A popout clone needs its own local Usage listeners.
  for(const stale of root.querySelectorAll(".pqvUsageHelp"))stale.remove();
  mountJumpSearch(root,search,state);
  mountNavigator(root,top,state);
  const positionTop=()=>{const css=doc.defaultView.getComputedStyle(summary),inset=parseFloat(css.top)||0;top.style.setProperty("--pqvControlTopInset",Math.max(0,summary.offsetHeight+inset)+"px");};
  positionTop();if(previous&&previous.ownerDocument===doc)inherited?.topObserver?.disconnect();const ro=new doc.defaultView.ResizeObserver(positionTop);ro.observe(summary);state.topObserver=ro;
  if(main){
    const dock=doc.getElementById("pqcaPanelToggleDock");
    const btn=doc.getElementById("pqcaPluginsPanelToggle")||doc.createElement("button");btn.id="pqcaPluginsPanelToggle";btn.type="button";btn.className="pqcaPanelIconBtn";btn.title="Plugins Panel";btn.setAttribute("aria-label","Toggle plugins panel");btn.setAttribute("aria-controls",box.id);
    btn.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h7v5h4V3h7v7h-5v4h5v7h-7v-5h-4v5H3v-7h5v-4H3z"></path></svg>';
    if(btn.parentElement!==dock)dock.append(btn);
    const sync=()=>{btn.classList.toggle("active",box.open);btn.setAttribute("aria-pressed",String(box.open));btn.setAttribute("aria-expanded",String(box.open));};
    btn.addEventListener("click",()=>{box.open=!box.open;sync();});
    const setReorder=on=>{state.reordering=on;box.classList.toggle("pqvReorderMode",on);const button=box.querySelector("[data-pqv-reorder]");button.setAttribute("aria-pressed",String(on));button.querySelector("span").textContent=on?"Done reordering":"Reorder";syncRows(state);};
    box.addEventListener("toggle",()=>{if(box.open){root.open=false;const sel=doc.getElementById("selectionPanel");if(sel)sel.open=false;}else if(state.reordering)setReorder(false);sync();});
    box.addEventListener("input",e=>{if(e.target.matches("[data-pqv-query]")){state.managerQuery=e.target.value;syncRows(state,true);}});
    box.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.hasAttribute("data-pqv-close")){e.preventDefault();e.stopPropagation();box.open=false;}else if(b.hasAttribute("data-pqv-reorder")){e.preventDefault();e.stopPropagation();setReorder(!state.reordering);}});
    for(const peer of [root,doc.getElementById("selectionPanel")])peer?.addEventListener("toggle",()=>{if(peer.open){box.open=false;sync();}});
    sync();
  }
  box?.addEventListener("change",e=>{
    const display=e.target.dataset.pqvDisplay;if(display&&builtIns.has(display)&&!corePanels.has(display)){e.stopPropagation();state.visible[display]=e.target.checked;savePrefs(root,state);refreshControls(root);return;}
    const id=e.target.dataset.pqvPlugin;
    if(id&&Object.hasOwn(state.visible,id)&&!e.target.disabled){e.stopPropagation();if(window.pqcaCanSetPluginEnabled?.(id,e.target.checked)===false){refreshControls(root);return;}state.visible[id]=e.target.checked;savePrefs(root,state);refreshControls(root);window.pqcaSyncPluginActivation?.();}
  });
  box?.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;
    if(b.dataset.pqvUserAction){e.stopPropagation();if(main)window.pqcaUserPluginAction?.(b.dataset.pqvUserAction,b.closest("[data-pqv-row]")?.dataset.pqvRow);else window.alert("Manage user plugins in Main.");return;}
    if(b.dataset.pqvBranch){e.stopPropagation();const k=b.dataset.pqvBranch;state.prefs.expanded[k]=!state.prefs.expanded[k];savePrefs(root,state);refreshControls(root,true);return;}
    if(b.dataset.pqvAll){e.stopPropagation();for(const k of visibilityKeys){if(builtIns.has(k))continue;const on=b.dataset.pqvAll==="show";if(window.pqcaCanSetPluginEnabled?.(k,on,true)!==false)state.visible[k]=on;}}
    else if(b.hasAttribute("data-pqv-reset")){e.stopPropagation();state.order=[...defaults];}
    else if(b.dataset.pqvMove){e.stopPropagation();if(!state.reordering)return;const k=b.closest("[data-pqv-row]").dataset.pqvRow;moveTo(root,state,k,adjacentIndex(state,k,Number(b.dataset.pqvMove)));return;}
    else return;
    savePrefs(root,state);refreshControls(root);window.pqcaSyncPluginActivation?.();
  });
  root.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;
    if(levels.includes(b.dataset.pqvDetail)){e.stopPropagation();state.searchReveal=null;state.level=b.dataset.pqvDetail;refreshControls(root);}
  });
  if(box)bindReorder(root,state);
  // Existing search handler runs first; this only removes/restores our own filter.
  root.addEventListener("input",e=>{if(e.target.id==="controlSearchInput"&&!root.classList.contains("pqModern"))queueMicrotask(()=>refreshPluginPanel(root));});
  root.addEventListener("keydown",e=>{if(e.target.id==="controlSearchInput"&&e.key==="Escape")queueMicrotask(()=>refreshPluginPanel(root));});
  root.addEventListener("click",e=>{if(e.target.closest("#controlSearchClear"))queueMicrotask(()=>refreshPluginPanel(root));});
  // Folding headings and normal inputs do not change parameter filtering.
  root.addEventListener("focusout",e=>{if([...state.focusExempt||[]].some(row=>row.contains(e.target)&&!row.contains(e.relatedTarget)))queueMicrotask(()=>refreshPluginPanel(root));});
  refreshPluginPanel(root);
}
export function mountSliceDetail(doc){
  const root=doc.querySelector(".side");if(!root||states.has(root))return;
  const state={level:"basic"};states.set(root,state);style(doc);
  const box=doc.createElement("div");box.className="pqvPluginUiBox";box.id="pqvSliceDetail";box.innerHTML=detailMarkup();root.prepend(box);
  const schemas=Object.values(sliceParameterSchemas);
  function apply(){
    updateDetail(root,state);
    for(const el of root.querySelectorAll("."+filtered))el.classList.remove(filtered);
    filterParameters(root,schemas,state,e=>!!e.closest("#pointNormalBox,#threePointsBox")||
      (find(root,"contours")?.checked&&find(root,"contourMode")?.value==="manual"&&["contourMode","contourValues"].includes(e.id))||
      (["scalarCb","glyphCb"].some(k=>e.id.startsWith(k)&&["manual","symmetric"].includes(find(root,k+"Range")?.value)&&/Range|Min|Max$/.test(e.id))));
  }
  root.addEventListener("click",e=>{const b=e.target.closest("button[data-pqv-detail]");if(b){e.stopPropagation();state.level=b.dataset.pqvDetail;apply();}});
  root.addEventListener("change",()=>apply());
  root.addEventListener("focusout",()=>queueMicrotask(apply));
  apply();
}
// Arrange the existing File / Data controls without introducing a second file owner.
function fileDataLayout(root, enabled, previous) {
  const doc=root.ownerDocument,win=doc.defaultView;
  const picker=find(root,"viewerFilePickerBox"),body=picker?.closest(".foldTabBody");
  if(!body)return null;
  if(!enabled){
    if(!body.hasAttribute("data-pqv-file-layout"))return null;
    previous?.disconnect();
    for(const anchor of body.querySelectorAll("[data-pqv-file-anchor]")){
      const id=anchor.dataset.pqvFileAnchor;
      const node=id==="heading"?picker.querySelector("[data-pqv-file-heading]"):
        id==="help"?body.querySelector('[data-help="exportCIF"]'):find(body,id);
      if(node)anchor.replaceWith(node);else anchor.remove();
    }
    for(const el of body.querySelectorAll("[data-pqv-file-original]")){
      el.textContent=el.dataset.pqvFileOriginal;delete el.dataset.pqvFileOriginal;
    }
    for(const el of body.querySelectorAll("[data-pqv-file-added]"))el.remove();
    const heading=picker.querySelector("[data-pqv-file-heading]");if(heading)delete heading.dataset.pqvFileHeading;
    delete body.dataset.pqvFileLayout;
    delete body.dataset.pqvFileQuietStatus;
    return null;
  }
  if(previous)return previous;
  const list=find(picker,"fpLoadedList"),status=find(picker,"fpStatus");
  if(!body.hasAttribute("data-pqv-file-layout")){
    const open=find(picker,"fpOpenFilesBtn"),reload=find(picker,"fpReloadFilesBtn"),clear=find(picker,"fpClearListBtn");
    const heading=picker.querySelector(":scope > b"),xyz=find(body,"exportXYZBtn"),cif=find(body,"exportCIFBtn");
    const help=body.querySelector('[data-help="exportCIF"]');
    if(![list,status,open,reload,clear,heading,xyz,cif,help].every(Boolean))return null;
    const make=(tag,cls,text="")=>{
      const el=doc.createElement(tag);el.className=cls;el.dataset.pqvFileAdded="1";el.textContent=text;return el;
    };
    const relocate=(el,dst,id=el.id)=>{
      const anchor=doc.createElement("span");anchor.hidden=true;anchor.dataset.pqvFileAnchor=id;
      el.before(anchor);dst.append(el);
    };
    const label=(el,text)=>{el.dataset.pqvFileOriginal=el.textContent;el.textContent=text;};
    const head=make("div","pqvFileSection pqvFileSplit");
    const overview=make("div","pqvFileOverview");
    overview.append(make("b","pqvFileCaption","Current structure"),make("span","pqvFileSummary"));
    head.append(overview);body.insertBefore(head,picker);
    relocate(open,head);label(open,"Open files…");

    const tracked=make("div","pqvFileSplit pqvFileTracked");
    heading.dataset.pqvFileHeading="1";
    relocate(heading,tracked,"heading");label(heading,"Tracked files");
    tracked.append(make("span","pqvFileCount"));picker.append(tracked);
    relocate(list,picker);
    const actions=make("div","pqvFileActions");
    picker.append(actions);relocate(reload,actions);relocate(clear,actions);
    label(reload,"Reload selected");
    relocate(status,picker);
    picker.append(make("p","pqvFileSourceNote"));

    body.dataset.pqvFileLayout="1";
  }
  if(!list)return null;
  const summary=body.querySelector(".pqvFileSummary"),count=picker.querySelector(".pqvFileCount");
  const data=find(root,"dataStatus"),sourceNote=picker.querySelector(".pqvFileSourceNote");
  if(!summary||!count)return null;
  const update=()=>{
    const raw=data?.textContent||"";
    const atoms=raw.match(/(\d+) base atoms?\b/);
    if(atoms){
      const bonds=raw.match(/(\d+) bonds?\b/);
      summary.textContent=atoms[1]+" atoms"+(bonds?" · "+bonds[1]+" bonds":"");
    }else if(!summary.textContent){
      summary.textContent=/demo/i.test(raw)?"Demo scene":"See Status for structure details.";
    }
    const boxes=list.querySelectorAll('input[data-fp-key]');
    count.textContent=boxes.length?[...boxes].filter(el=>el.checked).length+" selected":"0 tracked";
    const frozen=!!list.querySelector('.filePickerItem[title^="Fallback file snapshot: "]');
    const disk=!!list.querySelector('.filePickerItem[title^="Refreshable from disk: "]');
    if(sourceNote){
      const msg=[frozen?"Snapshot reloads the saved copy.":"",disk?"Disk reloads the source file.":""].filter(Boolean).join(" ");
      sourceNote.hidden=!msg;
      if(sourceNote.textContent!==msg)sourceNote.textContent=msg;
    }
    const general=status?.textContent.trim();
    body.toggleAttribute("data-pqv-file-quiet-status",!!(frozen||disk)&&[
      "Refresh handles available in this context.",
      "Fallback mode: external disk updates cannot be reliably refreshed.",
      "Chrome/Edge on HTTPS or localhost can reload the latest disk contents."
    ].includes(general));
  };
  const observer=new win.MutationObserver(update);
  observer.observe(list,{childList:true,subtree:true,attributes:true,attributeFilter:["data-pqca-revision"]});
  if(data)observer.observe(data,{subtree:true,childList:true,characterData:true});
  if(status)observer.observe(status,{subtree:true,childList:true,characterData:true});
  list.addEventListener("change",update);update();
  return {disconnect(){observer.disconnect();list.removeEventListener("change",update);}};
}

// On the dedicated CIF tab, retain the native help and inputs under a single heading.
function fileCifLayout(root, enabled){
  const group=find(root,"cifOccMode")?.closest(".subgrp");
  const row=group?.closest("details.foldTab");
  const title=group?.querySelector(":scope > .subTitle");
  const text=title?.firstChild;
  if(!row||!title||text?.nodeType!==3)return;
  const compact=enabled&&row.dataset.pqSection==="CIF";
  const note=group.querySelector(":scope > .small");
  if(compact&&!row.hasAttribute("data-pqv-cif-flat")){
    row.dataset.pqvCifFlat=text.nodeValue;
    text.nodeValue="CIF import options ";
    if(note){note.dataset.pqvCifNote=note.textContent;note.textContent="Applies on the next CIF import.";}
  }else if(!compact&&row.hasAttribute("data-pqv-cif-flat")){
    text.nodeValue=row.dataset.pqvCifFlat;
    delete row.dataset.pqvCifFlat;
    if(note?.hasAttribute("data-pqv-cif-note")){
      note.textContent=note.dataset.pqvCifNote;delete note.dataset.pqvCifNote;
    }
  }
}

// Builder reuses the existing controls and command owners in the shared inspector layout.
const builderInspectorSections=[
  ["builderSymbol",[
    ["Element",[["builderSymbol","periodicTableBtn"]]],
    ["Add an atom",[["addAtomBtn"]]],
    ["Edit selection",[["$selection","changeElementBtn"]]],
    ["Remove atoms",[["deleteAtomsBtn","deleteOutsideCellBtn"]]]
  ]],
  ["groupNameInput",[
    ["Create from selection",[["groupNameInput","groupSelectedAtomsBtn"]]],
    ["Existing group",[["atomGroupSelect"],["selectAtomGroupBtn","ungroupSelectedAtomsBtn"],["atomGroupStatus"]]],
    ["Group visibility",[["atomGroupVisibilityBox"]]]
  ]],
  ["dupDx",[
    ["Cartesian vector",[["dupDx","dupDy","dupDz"],["moveSelectedVectorBtn","duplicateAtomsBtn"]]],
    ["Lattice direction",[["dupLatticeAxis","dupLatticeCells"],["duplicateLatticeBtn"]]],
    ["Interactive",[["duplicateGrabBtn","$shortcut"]]]
  ]],
  ["rotateAxis",[["Rotation at pivot",[["rotateAxis","rotateAngleDeg"],["rotateSelectedBtn"]]]]],
  ["addManualBondBtn",[
    ["Bond between two selected atoms",[["addManualBondBtn","deleteBondBtn"]]],
    ["Move active atom along bond",[["bondMoveDistance"],["moveAlongBondMinusBtn","moveAlongBondPlusBtn"]]]
  ]],
  ["editAxis",[["Symmetry about pivot",[["editAxis"],["mirrorSelectedBtn","invertSelectedBtn","alignSelectedBtn"]]]]],
  ["mergeTol",[["Merge duplicate atoms",[["mergeTol","mergeDuplicateAtomsBtn"]]]]],
  ["cellOx",[
    ["Origin (Å)",[["cellOx","cellOy","cellOz"]]],
    ["Lengths (Å)",[["cellA","cellB","cellC"]]],
    ["Angles (°)",[["cellAlpha","cellBeta","cellGamma"]]],
    ["Apply to structure",[["cellAtomMode","applyCellBtn"],["fitCellBtn","wrapAtomsCellBtn"]]]
  ]],
  ["pqcaAtomSortOrder",[["Sort atom numbering",[["pqcaAtomSortOrder","pqcaAtomSortReverse"],["pqcaSortAtomsBtn"]]]]],
  ["pqcaOpenmxFixX",[
    ["Fix directions",[["pqcaOpenmxFixX","pqcaOpenmxFixY","pqcaOpenmxFixZ"]]],
    ["OpenMX output",[["pqcaOpenmxGenerateBtn","pqcaOpenmxCopyBtn","pqcaOpenmxDownloadBtn"],["pqcaOpenmxConstraintsText"]]]
  ]]
];
const builderInspectorLabels={
  changeElementBtn:"Change element",deleteAtomsBtn:"Delete selected",deleteOutsideCellBtn:"Delete outside cell",
  moveSelectedVectorBtn:"Move by vector",duplicateGrabBtn:"Duplicate + Grab",groupSelectedAtomsBtn:"Group selected",
  addManualBondBtn:"Add / toggle bond",deleteBondBtn:"Delete bond",moveAlongBondMinusBtn:"Move −",moveAlongBondPlusBtn:"Move +"
};
function symmetryInspectorLayout(root, enabled, previous) {
  const panel = root.querySelector("#spglibAnalyzerPanel");
  const body = panel?.querySelector(".foldTabBody");
  if (previous && (!enabled || previous.body !== body)) {
    previous.restore();
    previous = null;
  }
  if (!enabled || !body || previous) return previous;
  const doc = root.ownerDocument;
  const findId = id => body.querySelector("#" + id);
  const help = key => body.querySelector('[data-help="' + key + '"]');
  const label = id => findId(id)?.closest("label");
  const params = [
    [label("spgSymprec"), help("spgSymprec"), "symprec (Å)"],
    [label("spgAngleTol"), help("spgAngleTol"), "Angle tolerance"],
    [label("spgMoyoSetting"), null, "Setting"],
    [label("spgOperationSelect"), null, "Operation"],
    [label("spgArrowLimit"), null, "Arrow limit"],
    [label("spgBasisLayout"), null, "Basis layout"],
  ];
  const controls = [
    "spgAnalyzeBtn", "spgStatus", "spgShowSymops", "spgWyckoffColorBtn",
    "spgClearWyckoffColorBtn", "spgWyckoffLegend", "spgStandardizeBtn",
    "spgPrimitiveBtn", "spgExportCellBtn", "spgBridgeControls",
  ].map(findId);
  const developerNote = [...body.children].find(n => n.classList.contains("small"));
  if (params.some(([node]) => !node) || controls.some(n => !n)) return null;
  const [analyze, status, show, color, clear, legend, standard, primitive, exp] = controls;
  const saved = [];
  const originalClearTitle = clear.getAttribute("title");
  const fold = body.closest("details.foldTab");
  const wasOpen = fold?.open;
  if (fold) fold.open = true;
  const box = doc.createElement("div");
  box.className = "pqSymInspector";
  function move(node, parent) {
    if (!node) return;
    const marker = doc.createComment("Symmetry inspector position");
    node.before(marker);
    saved.push(() => marker.replaceWith(node));
    parent.appendChild(node);
  }
  function section(title) {
    const part = doc.createElement("section");
    part.setAttribute("aria-label", title);
    const heading = doc.createElement("h5");
    heading.textContent = title;
    part.appendChild(heading);
    box.appendChild(part);
    return part;
  }
  function field(parent, [node, tip, title]) {
    const row = doc.createElement("div");
    row.className = "pqSymRow";
    if (title === "Operation") row.classList.add("pqSymOpRow");
    parent.appendChild(row);
    move(node, row);
    const text = [...node.childNodes].find(n => n.nodeType === 3 && n.data.trim());
    if (text) {
      const before = text.data;
      const name = doc.createElement("span");
      name.textContent = title;
      text.replaceWith(name);
      saved.push(() => { text.data = before; name.replaceWith(text); });
    }
    move(tip, row);
    return row;
  }
  function actions(parent, pairs) {
    const row = doc.createElement("div");
    row.className = "pqSymActions";
    for (const [button, tip] of pairs) {
      const pair = doc.createElement("div");
      move(button, pair);
      move(tip, pair);
      row.appendChild(pair);
    }
    parent.appendChild(row);
  }
  function note(parent, text) {
    const p = doc.createElement("p");
    p.textContent = text;
    parent.appendChild(p);
    return p;
  }
  const analysis = section("Analysis");
  field(analysis, params[0]);
  field(analysis, params[1]);
  const angleNote = note(analysis, "The current Moyo analyzer does not use this value.");
  angleNote.id = "pqSymAngleNote";
  const angle = findId("spgAngleTol") || params[1][0].querySelector("input");
  const described = angle.getAttribute("aria-describedby");
  angle.setAttribute("aria-describedby", [described, angleNote.id].filter(Boolean).join(" "));
  saved.push(() => described == null ? angle.removeAttribute("aria-describedby") : angle.setAttribute("aria-describedby", described));
  field(analysis, params[2]);
  move(analyze, analysis);
  const result = doc.createElement("div");
  result.className = "pqSymResult";
  result.setAttribute("aria-live", "polite");
  const resultTitle = doc.createElement("strong");
  resultTitle.textContent = "Status";
  result.appendChild(resultTitle);
  move(status, result);
  analysis.appendChild(result);

  const display = section("Display");
  move(show.closest("label"), display);
  field(display, params[3]);
  field(display, params[4]);
  actions(display, [[color], [clear]]);
  move(legend, display);
  clear.title = "Clears custom atom colors, including manual colors.";
  saved.push(() => originalClearTitle == null ? clear.removeAttribute("title") : clear.setAttribute("title", originalClearTitle));

  const cell = section("Change the cell");
  note(cell, "Updates the current structure.");
  field(cell, params[5]);
  actions(cell, [[standard, help("spgStandardize")], [primitive, help("spgPrimitive")]]);

  const output = section("Export current cell");
  move(exp, output);
  if (developerNote) {
    const info = doc.createElement("details");
    info.className = "pqSymInfo";
    const summary = doc.createElement("summary");
    summary.textContent = "Analyzer details";
    info.appendChild(summary);
    move(developerNote, info);
    output.appendChild(info);
  }
  body.appendChild(box);
  panel.classList.add("pqSymInspectorActive");
  return { body, restore() {
    while (saved.length) saved.pop()();
    box.remove();
    panel.classList.remove("pqSymInspectorActive");
    if (fold) fold.open = wasOpen;
  }};
}

function builderInspectorLayout(root,enabled,previous){
  const doc=root.ownerDocument,win=doc.defaultView;
  const group=find(root,"builderSymbol")?.closest(".grp");
  if(!group)return null;
  const bodies=()=>group.querySelectorAll(".foldTabBody[data-pqv-builder-layout]");
  if(!enabled){
    if(!bodies().length)return null;
    previous?.disconnect();
    for(const body of bodies()){
      for(const anchor of body.querySelectorAll("[data-pqv-builder-anchor]")){
        const id=anchor.dataset.pqvBuilderAnchor,el=find(body,id);
        const node=anchor.dataset.pqvBuilderLabel==="1"?el?.closest("label"):el;
        if(node)anchor.replaceWith(node);else anchor.remove();
      }
      for(const el of body.querySelectorAll("[data-pqv-builder-original]")){
        el.textContent=el.dataset.pqvBuilderOriginal;delete el.dataset.pqvBuilderOriginal;
      }
      for(const el of body.querySelectorAll("[data-pqv-builder-added]"))el.remove();
      delete body.dataset.pqvBuilderLayout;
    }
    return null;
  }
  if(previous)return previous;
  const make=(tag,cls,text="")=>{
    const el=doc.createElement(tag);el.className=cls;el.textContent=text;el.dataset.pqvBuilderAdded="1";return el;
  };
  for(const [key,sections] of builderInspectorSections){
    const body=find(group,key)?.closest(".foldTabBody");
    if(!body||body.hasAttribute("data-pqv-builder-layout"))continue;
    if(!sections.flatMap(([,rows])=>rows.flat()).filter(id=>!id.startsWith("$")).every(id=>find(body,id)))continue;
    for(const [title,rows] of sections){
      const section=make("section","pqvBuilderSection");
      section.append(make("b","pqvBuilderCaption",title));body.append(section);
      for(const row of rows){
        const line=make("div","pqvBuilderRow"+(row[0]==="cellOx"||row[0]==="cellA"||row[0]==="cellAlpha"?" pqvBuilderAxisRow":""));
        section.append(line);
        for(const id of row){
          if(id.startsWith("$")){
            const n=make("span","pqvBuilderNote",id==="$shortcut"?"Shift+D":"Select atoms in the viewport.");
            if(id==="$selection")n.dataset.pqvBuilderSelection="1";
            line.append(n);continue;
          }
          const el=find(body,id),label=el.closest("label"),node=label||el;
          const anchor=doc.createElement("span");anchor.hidden=true;anchor.dataset.pqvBuilderAnchor=id;
          if(label)anchor.dataset.pqvBuilderLabel="1";
          node.before(anchor);line.append(node);
          if(Object.hasOwn(builderInspectorLabels,id)){
            el.dataset.pqvBuilderOriginal=el.textContent;el.textContent=builderInspectorLabels[id];
          }
        }
      }
    }
    const sourceNote=[...body.querySelectorAll(".small")].find(n=>n.textContent.includes("非直交 cell")&&!n.children.length);
    if(sourceNote){
      sourceNote.dataset.pqvBuilderOriginal=sourceNote.textContent;
      sourceNote.textContent="Edit non-orthogonal cells using lengths and angles. Keep fractional preserves fractional coordinates.";
    }
    body.dataset.pqvBuilderLayout="1";
  }
  const selection=find(root,"selectionStatus"),note=group.querySelector("[data-pqv-builder-selection]");
  if(!selection||!note)return null;
  const update=()=>{
    const value=selection.textContent.trim().match(/Selected atoms:\s*(\d+|none)/i)?.[1];
    note.textContent=value&&value!=="none"&&+value>0?value+" atoms selected in the viewport.":"Select atoms in the viewport.";
  };
  const observer=new win.MutationObserver(update);
  observer.observe(selection,{childList:true,characterData:true,subtree:true});update();return observer;
}

// Group the original Isosurface inputs and actions; presentation never writes settings.
function isosurfaceInspectorLayout(root,enabled){
  const box=find(root,"pqvIsoCbBox"),body=box?.closest(".foldTabBody");
  if(!body)return;
  if(!enabled){
    if(!body.hasAttribute("data-pqv-iso-layout"))return;
    for(const marker of body.querySelectorAll("[data-pqv-iso-anchor]")){
      const el=find(body,marker.dataset.pqvIsoAnchor);
      const node=marker.dataset.pqvIsoLabel==="1"?el?.closest("label"):el;
      if(node)marker.replaceWith(node);else marker.remove();
    }
    for(const el of body.querySelectorAll("[data-pqv-iso-caption]"))delete el.dataset.pqvIsoCaption;
    for(const el of body.querySelectorAll("[data-pqv-iso-hex]"))delete el.dataset.pqvIsoHex;
    for(const el of body.querySelectorAll("[data-pqv-iso-added]"))el.remove();
    delete body.dataset.pqvIsoLayout;
    root.classList.remove("pqIsoInspector");
    return;
  }
  if(!body.hasAttribute("data-pqv-iso-layout")){
    const recipe=[
      [body,"Geometry","Shape source",[["pqviewerIsoVolumeSelect","Shape Cube"],"pqviewerIsoValue"]],
      [body,"Geometry","Surface geometry",["pqviewerShowIso","pqviewerShowIsoPositive","pqviewerShowIsoNegative","pqviewerPeriodicIso",["pqviewerIsoGaussian","Gaussian smoothing"],"pqviewerIsoGaussianSigma"]],
      [body,"Color","Color source",["pqviewerIsoColorMode",["pqviewerColorVolumeSelect","Color Cube"]]],
      [body,"Color","Surface appearance",["pqviewerIsoOpacity",["pqviewerIsoPositiveColor","Positive color"],["pqviewerIsoNegativeColor","Negative color"]]],
      [box,null,"Color scale",["pqvIsoCbVisible",["pqvIsoCbTitle","Title"],["pqvIsoCbCmap","Colormap"]]],
      [box,null,"Value range",[["pqvIsoCbRangeMode","Range mode"],["pqvIsoCbMin","Minimum"],["pqvIsoCbMax","Maximum"]]],
      [box,null,"Labels and typography",[["pqvIsoCbFormat","Number format"],["pqvIsoCbDigits","Scientific decimals"],["pqvIsoCbDecimals","Fixed decimals"],["pqvIsoCbFont","Font"],["pqvIsoCbFontSize","Font size"]]]
    ];
    const actionIds=["pqviewerBuildIsoBtn","pqviewerRcpPresetBtn","pqviewerClearIsoBtn","pqviewerIsoStatus"];
    if(!recipe.flatMap(([, , , fields])=>fields).every(f=>find(body,Array.isArray(f)?f[0]:f)?.closest("label"))||
       !actionIds.every(id=>find(body,id)))return;
    const doc=body.ownerDocument;
    const make=(tag,cls,text="")=>{
      const e=doc.createElement(tag);e.className=cls;e.textContent=text;e.dataset.pqvIsoAdded="1";return e;
    };
    const move=(id,dst,withLabel,caption)=>{
      const el=find(body,id),node=withLabel?el.closest("label"):el,marker=doc.createElement("span");
      marker.hidden=true;marker.dataset.pqvIsoAnchor=id;
      if(withLabel)marker.dataset.pqvIsoLabel="1";
      node.before(marker);dst.append(node);
      if(caption)node.dataset.pqvIsoCaption=caption;
    };
    for(const [owner,area,title,fields] of recipe){
      const section=make("section","pqvIsoSection");
      if(area)section.dataset.isoSection=area;
      if(owner===body)body.insertBefore(section,box);else box.append(section);
      section.append(make("b","pqvIsoCaption",title));
      for(const f of fields){
        const [id,caption]=Array.isArray(f)?f:[f];move(id,section,true,caption);
      }
      if(title==="Color source")section.append(make("span","pqvIsoNote","Shape Cube is selected in Geometry."));
      if(title==="Surface appearance")section.append(make("span","pqvIsoNote","Positive and negative colors are used in Solid mode."));
    }
    const actions=make("section","pqvIsoSection"),buttons=make("div","pqvIsoInlineActions");
    body.append(actions);actions.append(make("b","pqvIsoCaption","Surface actions"),buttons);
    for(const id of actionIds.slice(0,3))move(id,buttons,false);
    move(actionIds[3],actions,false);
    body.dataset.pqvIsoLayout="1";
  }
  root.classList.add("pqIsoInspector");
  for(const id of ["pqviewerIsoPositiveColor","pqviewerIsoNegativeColor"]){
    const el=find(body,id),row=el?.closest("label"),hex=el?.value.toUpperCase();
    if(row&&row.dataset.pqvIsoHex!==hex)row.dataset.pqvIsoHex=hex;
  }
}

// Use the original Crop controls in both layouts; never write crop settings here.
// Arrange only the existing analysis controls. Leave handlers and data ownership in their adapters.
const analysisInspectorStates=new WeakMap();
function analysisInspectorLayout(root,enabled){
  const old=analysisInspectorStates.get(root);
  if(old&&enabled){
    old.sync();
    return;
  }
  if(old&&!enabled){old.dispose();analysisInspectorStates.delete(root);return;}
  if(!enabled)return;
  const lag=find(root,"lagrangeSurfaceTab"),bader=find(root,"baderAnalysisTab");
  // Wait for whichever enabled analysis adapters have mounted; the observer will refresh after insertion.
  if(!lag&&!bader)return;
  const doc=root.ownerDocument,win=doc.defaultView;
  const q=(panel,id)=>find(panel,id);
  const group=(panel,id)=>q(panel,id)?.closest(".subgrp");
  const wrap=(panel,id)=>{const e=q(panel,id);return e?.closest("label")||e;};
  function restore(panel){
    if(!panel?.hasAttribute("data-pqv-analysis-ui"))return;
    const nodes=new Map([...panel.querySelectorAll("[data-lb-key]")].map(e=>[e.dataset.lbKey,e]));
    for(const anchor of panel.querySelectorAll("[data-lb-slot]")){
      const node=nodes.get(anchor.dataset.lbSlot);
      if(node){delete node.dataset.lbKey;anchor.replaceWith(node);}else anchor.remove();
    }
    for(const e of panel.querySelectorAll("[data-lb-caption]"))e.replaceWith(...e.childNodes);
    for(const e of panel.querySelectorAll("[data-lb-color]"))delete e.dataset.lbColor;
    for(const e of panel.querySelectorAll("[data-lb-ui]"))e.remove();
    panel.removeAttribute("data-pqv-analysis-ui");
  }
  for(const panel of [lag,bader])restore(panel); // Detached windows can begin from cloned mounted markup.
  const parts=[];
  const make=(parent,tag,kind,text)=>{
    const el=doc.createElement(tag);el.className="lb-"+kind;el.dataset.lbUi="";
    if(text)el.textContent=text;
    parent.append(el);return el;
  };
  function move(panel,id,to,node=wrap(panel,id)){
    if(!node||!to||node.dataset.lbKey)return;
    const anchor=doc.createElement("span");anchor.hidden=true;anchor.dataset.lbSlot=id;
    node.before(anchor);node.dataset.lbKey=id;to.append(node);
  }
  const moves=(panel,to,ids)=>ids.forEach(id=>move(panel,id,to));
  const section=(host,title)=>{const g=make(host,"div","section");make(g,"h5","heading",title);return g;};
  function fold(host,title){
    const d=make(host,"details","fold"),s=doc.createElement("summary"),b=doc.createElement("div");
    s.textContent=title;b.className="lb-fold-body";d.append(s,b);return b;
  }
  const actions=(panel,host,ids)=>moves(panel,make(host,"div","actions"),ids);
  const table=(panel,host,id)=>{
    const box=q(panel,id)?.closest("table")?.parentElement;
    if(box)move(panel,id,host,box);
  };
  function pairedColor(panel,host,checkId,colorId){
    const check=q(panel,checkId),cl=check?.closest("label"),vl=wrap(panel,colorId);
    if(!cl||!vl||cl===vl)return;
    const r=make(host,"div","marker");
    const caption=doc.createElement("span");
    caption.dataset.lbCaption="";
    const desc=[...cl.childNodes].filter(n=>n!==check);
    caption.append(...desc);cl.append(caption);
    move(panel,checkId,r,cl);move(panel,colorId,r,vl);
    vl.classList.remove(filtered); // Keep the swatch with its marker at every detail level.
    colorSample(q(panel,colorId));
  }
  function triple(panel,host,title,ids){
    const row=make(host,"div","axes");make(row,"span","axis-name",title);moves(panel,row,ids);
  }
  const colors=[];
  function colorSample(input,withCaption=false){
    const label=input?.closest("label");
    if(!label)return;
    label.dataset.lbColor=withCaption?"caption":"marker";
    if(withCaption){
      const caption=doc.createElement("span");caption.dataset.lbCaption="";
      caption.append(...[...label.childNodes].filter(n=>n!==input));label.prepend(caption);
    }
    const chip=make(label,"span","color-chip");chip.setAttribute("aria-hidden","true");
    colors.push({input,chip});
  }
  let slider=null,num=null,shared=null;
  if(lag){
    const surface=group(lag,"lagrangeFieldSelect"),clip=group(lag,"lagrangeZeroThreshold"),points=group(lag,"lagrangePointCandidateThreshold"),pairs=group(lag,"lagrangePairSelect");
    if(surface&&clip&&points&&pairs){
      lag.dataset.pqvAnalysisUi="";
      parts.push(lag);
      const path=section(surface,"Surface settings");
      moves(lag,path,["lagrangeFieldSelect","lagrangeDirection"]);
      moves(lag,make(path,"div","paired"),["lagrangeStep","lagrangeMaxSteps","lagrangeAtomCaptureRadius","lagrangeClassifyStride"]);
      const display=section(surface,"Display");
      moves(lag,display,["showLagrangeSurface","lagrangeColor","lagrangeOpacity"]);
      colorSample(q(lag,"lagrangeColor"),true);
      num=q(lag,"lagrangeOpacity");
      if(num&&doc===document){
        const opacity=make(display,"div","opacity");
        const numericLabel=num.closest("label"),caption=doc.createElement("span");caption.dataset.lbCaption="";
        caption.append(...[...numericLabel.childNodes].filter(n=>n!==num));numericLabel.prepend(caption);opacity.append(numericLabel);
        slider=make(opacity,"input","opacity-range");slider.type="range";
        slider.min=num.min;slider.max=num.max;slider.step=num.step;slider.value=num.value;
        slider.setAttribute("aria-label","Surface opacity slider");
        slider.addEventListener("input",()=>{
          if(!num.disabled){num.value=slider.value;num.dispatchEvent(new win.Event("input",{bubbles:true}));}
        });
      }
      actions(lag,surface,["buildLagrangeSurfaceBtn","exportLagrangeObjBtn","clearLagrangeSurfaceBtn"]);
      moves(lag,section(clip,"Boundary extraction"),["lagrangeBoundaryExtractor","lagrangeZeroThreshold","lagrangeSmoothIterations","lagrangeBoundaryRefineIterations"]);
      moves(lag,section(clip,"Scalar isosurface"),["lagrangeShowOnlyInsideScalarIso","lagrangeClipByIso","lagrangeClipVolumeSelect","lagrangeClipUseCurrentIsoValue","lagrangeClipIsoValue"]);
      const search=section(points,"Point search (τ = 0)");
      moves(lag,search,["lagrangePointCandidateThreshold","lagrangePointRefinedThreshold"]);
      moves(lag,make(search,"div","paired"),["lagrangePointNewtonIterations","lagrangePointMergeRadius"]);
      moves(lag,section(points,"Markers"),["showLagrangePoints","lagrangePointColor","lagrangePointMarkerShape","lagrangePointMarkerSize"]);
      moves(lag,section(pairs,"Integration settings"),["lagrangePairSelect","lagrangeIntegralSourceType","lagrangeIntegralSourceSelect","lagrangeIntegralQuantity","lagrangeIntegralSampling"]);
      move(lag,"lagrangeIntegralStatus",pairs);
      actions(lag,points,["findLagrangePointsBtn","exportLagrangePointsCsvBtn","clearLagrangePointsBtn"]);
      actions(lag,pairs,["integrateLagrangePairSurfaceBtn","exportLagrangeIntegralsCsvBtn"]);
    }
  }
  if(bader){
    const source=group(bader,"baderSource"),basin=group(bader,"baderBasin"),atoms=group(bader,"baderChargeMode"),
      slice=group(bader,"baderSliceMode"),top=group(bader,"baderCPShow"),paths=group(bader,"baderBondShow"),
      compare=group(bader,"baderLPShow"),integrate=group(bader,"baderIntegralField"),surface=group(bader,"baderSurfaceShared");
    if(source&&basin&&atoms&&slice&&top&&paths&&compare&&integrate&&surface){
      bader.dataset.pqvAnalysisUi="";
      parts.push(bader);
      moves(bader,section(source,"Density fields and units"),["baderSource","baderUnit","baderIntegrationSource","baderIntegrationUnit"]);
      const lattice=section(source,"Grid");
      triple(bader,lattice,"Periodic axes",["baderPx","baderPy","baderPz"]);
      triple(bader,lattice,"Duplicate endpoint",["baderDx","baderDy","baderDz"]);
      moves(bader,lattice,["baderVacuum","baderCapture"]);
      actions(bader,source,["baderCalculate","baderCancel","baderClear"]);move(bader,"baderStatus",source);
      const view=section(basin,"Display");
      moves(bader,view,["baderBasin","baderShow"]);
      moves(bader,fold(view,"Display filters, color and opacity"),["baderShared","baderSelected","baderNna","baderColor","baderOpacity"]);
      moves(bader,view,["baderSurfaceMethod"]);
      moves(bader,fold(view,"Smoothing iterations and normals"),["baderSmoothIterations","baderSmoothNormals"]);
      [...basin.children].filter(el=>el.matches(".small,.status")).forEach((item,i)=>move(bader,"basin-note-"+i,view,item));
      const plane=section(slice,"Basin slice");
      moves(bader,plane,["baderSliceMode"]);
      moves(bader,make(plane,"div","paired"),["baderSliceAxis","baderSlicePos"]);
      actions(bader,plane,["baderSlice","baderSliceCSV"]);
      moves(bader,plane,["baderSliceCanvas","baderSliceStatus"]);
      const atomSettings=section(atoms,"Reference charge");
      moves(bader,atomSettings,["baderChargeMode","baderReferences"]);
      const atomic=section(atoms,"Atomic properties");
      table(bader,atomic,"baderRows");move(bader,"baderTotals",atomic);actions(bader,atomic,["baderExport"]);
      actions(bader,top,["baderCPFind","baderCPCancel","baderCPClear"]);
      const marks=section(top,"Critical point display");
      move(bader,"baderCPShow",marks);
      for(const suffix of ["NCP","BCP","RCP","CCP","degenerate"])pairedColor(bader,marks,"baderCPType"+suffix,"baderCPColor"+suffix);
      move(bader,"baderCPSize",marks);
      moves(bader,fold(top,"Numerical tolerances"),["baderCPMinDensity","baderCPGradTol","baderCPEigenTol","baderCPMerge"]);
      const lines=fold(paths,"Bond and gradient paths");
      pairedColor(bader,lines,"baderBondShow","baderBondColor");pairedColor(bader,lines,"baderGradientShow","baderGradientColor");
      moves(bader,lines,["baderGradientSeeds","baderGradientDirection","baderPathStep","baderPathCapture","baderPathMaxSteps","baderPathStatus"]);
      move(bader,"baderCPStatus",top);
      const results=fold(paths,"Results and CSV exports");
      table(bader,results,"baderCPRows");actions(bader,results,["baderCPCSV"]);
      table(bader,results,"baderPathRows");actions(bader,results,["baderPathCSV"]);
      const relation=section(compare,"Bader–Lagrange comparison");
      move(bader,"baderLPMatchRadius",relation);pairedColor(bader,relation,"baderLPShow","baderLPColor");
      const comparisonNote=compare.querySelector(":scope > .small");
      if(comparisonNote){move(bader,"comparison-note",relation,comparisonNote);relation.prepend(comparisonNote);}
      actions(bader,compare,["baderLPCompare","baderLPCSV"]);
      move(bader,"baderLPStatus",compare);table(bader,compare,"baderLPRows");
      const data=section(integrate,"Integrand and region weights");
      move(bader,"baderIntegralField",data);actions(bader,data,["baderUseLPField"]);
      moves(bader,data,["baderWeightMethod","baderKineticField"]);
      const settings=fold(data,"Units, scale and grid details");
      triple(bader,settings,"Duplicate endpoint",["baderAuxDx","baderAuxDy","baderAuxDz"]);
      moves(bader,settings,["baderIntegralUnit","baderIntegralScale","baderKineticTol"]);
      actions(bader,integrate,["baderIntegrate","baderIntegralCancel","baderIntegralCSV"]);
      move(bader,"baderIntegralStatus",integrate);table(bader,integrate,"baderIntegralRows");
      const sharedBlock=section(surface,"Shared integrand");
      shared=make(sharedBlock,"p","shared");
      make(sharedBlock,"p","note","Change the shared field settings in Integrate.");
      const warn=surface.querySelector(":scope > .small");
      if(warn)move(bader,"surface-note",sharedBlock,warn);
      move(bader,"baderSurfaceShared",sharedBlock);
      actions(bader,surface,["baderSurfaceIntegrate","baderSurfaceCancel","baderSurfaceCSV"]);
      move(bader,"baderSurfaceStatus",surface);table(bader,surface,"baderSurfaceRows");
    }
  }
  function sync(){
    // A second adapter may mount after the first one during a plugin transition.
    if(parts.length&&[find(root,"lagrangeSurfaceTab"),find(root,"baderAnalysisTab")].some(p=>p&&!parts.includes(p)&&(p.id!=="baderAnalysisTab"||find(p,"baderSurfaceIntegrate")))){
      return false;
    }
    for(const {input,chip} of colors){
      if(chip.dataset.lbValue!==input.value){
        chip.dataset.lbValue=input.value;chip.style.backgroundColor=input.value;
      }
      chip.classList.toggle("lb-disabled",input.disabled);
    }
    if(slider&&num){
      slider.disabled=num.disabled;
      if(num.value!==""&&Number.isFinite(num.valueAsNumber)&&slider.value!==num.value)slider.value=num.value;
      const lower=Number(slider.min),upper=Number(slider.max);
      const fraction=upper>lower?(slider.valueAsNumber-lower)/(upper-lower):0;
      const percentage=(Math.max(0,Math.min(1,fraction))*100)+"%";
      if(slider.style.getPropertyValue("--lb-fill")!==percentage)slider.style.setProperty("--lb-fill",percentage);
    }
    if(shared){
      const input=q(bader,"baderIntegralField"),option=input?.selectedOptions?.[0];
      const override=q(bader,"baderIntegralUnit")?.value.trim(),scale=q(bader,"baderIntegralScale")?.value;
      const desc=option?.textContent.trim()||"No integrand selected.";
      const summary=input?.value==="reference"?desc:[desc,override?"Unit: "+override:null,scale?"Scale: "+scale:null].filter(Boolean).join(" · ");
      if(shared.textContent!==summary)shared.textContent=summary;
    }
    return true;
  }
  if(!parts.length)return;
  const observer=new win.MutationObserver(sync);
  if(bader&&shared){
    const el=q(bader,"baderIntegralField");
    if(el)observer.observe(el,{childList:true,subtree:true});
  }
  const afterAction=e=>{if(e.target.closest?.("#baderUseLPField"))queueMicrotask(sync);};
  root.addEventListener("input",sync);root.addEventListener("change",sync);root.addEventListener("click",afterAction,true);
  analysisInspectorStates.set(root,{sync:()=>{
    if(!sync()){
      analysisInspectorLayout(root,false);
      analysisInspectorLayout(root,true);
    }
  },dispose:()=>{
    observer.disconnect();root.removeEventListener("input",sync);root.removeEventListener("change",sync);root.removeEventListener("click",afterAction,true);
    parts.forEach(restore);
  }});
  sync();
}

function cropInspectorLayout(root,enabled){
  const body=find(root,"pqvCropPanel")?.querySelector(":scope > .foldTabBody");
  if(!body)return;
  const doc=body.ownerDocument, scopes=["","Iso","Field","Atoms","Bonds"];
  if(!enabled){
    if(!body.hasAttribute("data-pqv-crop-layout"))return;
    for(const row of body.querySelectorAll(".pqvCropPair")){
      const slider=row.querySelector("input[type=range]"),num=row.querySelector("input[type=number]");
      num.before(doc.createTextNode(row.dataset.pqvCropCaption));
      num.after(slider);
      slider.removeAttribute("aria-label");num.removeAttribute("aria-label");
      for(const el of row.querySelectorAll(".pqvCropAxis,.pqvCropBound"))el.remove();
      delete row.dataset.pqvCropCaption;
      row.classList.remove("pqvCropPair","pqvCropAxisStart");
    }
    for(const marker of body.querySelectorAll("[data-pqv-crop-anchor]")){
      const label=find(body,marker.dataset.pqvCropAnchor)?.closest("label");
      if(label)marker.replaceWith(label);else marker.remove();
    }
    for(const el of body.querySelectorAll("[data-pqv-crop-use]"))delete el.dataset.pqvCropUse;
    delete body.dataset.pqvCropLayout;
    return;
  }
  if(!body.hasAttribute("data-pqv-crop-layout")){
    const pairs=scopes.flatMap(scope=>["X","Y","Z"].flatMap(axis=>["Min","Max"].map(bound=>{
      const id="pqvCrop"+scope+axis+bound;
      return [find(body,id),find(body,id+"Slider"),axis,bound];
    })));
    if(!pairs.every(([num,slider])=>num?.parentElement?.matches("label")&&slider?.parentElement===num.parentElement))return;
    for(const [num,slider,axis,bound] of pairs){
      const row=num.parentElement, caption=[...row.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());
      const a=doc.createElement("span"),b=doc.createElement("span");
      a.className="pqvCropAxis";a.textContent=bound==="Min"?axis:"";
      a.setAttribute("aria-hidden","true");
      b.className="pqvCropBound";b.textContent=bound;
      row.dataset.pqvCropCaption=caption?.textContent||axis+bound+" ";
      caption?.remove();
      row.classList.add("pqvCropPair");
      row.classList.toggle("pqvCropAxisStart",bound==="Min");
      row.prepend(a,b);num.before(slider);
      slider.setAttribute("aria-label",axis+" "+bound+" slider");
      num.setAttribute("aria-label",axis+" "+bound+" value");
    }
    for(const scope of scopes.slice(1)){
      const id="pqvCrop"+scope+"UseCommon",label=find(body,id)?.closest("label");
      const range=find(body,"pqvCrop"+scope+"Box"),coord=find(body,"pqvCrop"+scope+"Coord")?.closest("label");
      if(!label||!range||!coord)continue;
      const anchor=doc.createElement("span");anchor.hidden=true;anchor.dataset.pqvCropAnchor=id;
      label.before(anchor);range.insertBefore(label,coord);
    }
    const cap=find(body,"pqvCropIsoFillCaps")?.closest("label");
    if(cap){
      const anchor=doc.createElement("span");anchor.hidden=true;anchor.dataset.pqvCropAnchor="pqvCropIsoFillCaps";
      cap.before(anchor);cap.parentElement.append(cap);
    }
    body.dataset.pqvCropLayout="1";
  }
  for(const scope of scopes){
    const caption=find(body,"pqvCrop"+scope+"Box")?.querySelector(":scope > summary");
    if(caption&&!caption.hasAttribute("data-pqv-crop-use"))caption.dataset.pqvCropUse=scope||"Common";
  }
}

// Sampling buttons are shortcuts for the existing numeric settings.
export function glyphSamplingCommand(root,button){
  if(!button?.closest("[data-pqv-glyph-layout]")||button.disabled)return null;
  const delta=button.id==="pqvGlyphStrideDown"?-1:button.id==="pqvGlyphStrideUp"?1:0;
  const id=button.id==="pqvGlyphScaleReset"?"pqviewerFieldScale":delta?"pqviewerFieldStride":null;
  if(!id)return null;
  const n=find(root,id);
  if(!n||n.disabled||n.dataset.pqcaSettingDraft)return null;
  if(!delta)return {el:n,id,value:1};
  const min=Number(n.min)||1;
  const old=n.value===""||!Number.isFinite(Number(n.value))?2:Math.max(min,Math.trunc(Number(n.value)));
  return {el:n,id,value:Math.max(min,old+delta)};
}

// Mirror the canonical Field glyph controls without a second setting.
export function syncGlyphAppearance(root){
  const n=find(root,"pqviewerFieldOpacity"),range=find(root,"pqvGlyphOpacityRange");
  const color=find(root,"pqviewerFieldSolidColor"),hex=root.querySelector("[data-pqv-glyph-color-code]");
  if(range&&n){
    range.disabled=n.disabled;
    if(n.value!==""&&range.value!==n.value)range.value=n.value;
  }
  if(hex&&color&&hex.textContent!==color.value.toUpperCase())hex.textContent=color.value.toUpperCase();
  const scale=find(root,"pqviewerFieldScale"),scaleRange=find(root,"pqvGlyphScaleRange");
  if(scale&&scaleRange){
    scaleRange.disabled=scale.disabled;
    if(scale.value!==""&&scaleRange.value!==scale.value)scaleRange.value=scale.value;
    const reset=find(root,"pqvGlyphScaleReset");
    if(reset)reset.disabled=scale.disabled||!!scale.dataset.pqcaSettingDraft;
  }
  const stride=find(root,"pqviewerFieldStride"),down=find(root,"pqvGlyphStrideDown"),up=find(root,"pqvGlyphStrideUp");
  if(stride&&down&&up){
    up.disabled=stride.disabled||!!stride.dataset.pqcaSettingDraft;
    down.disabled=up.disabled||(stride.value!==""&&Math.trunc(Number(stride.value))<=Number(stride.min||1));
  }

}

// Layout owns no field values; keep the original controls and their listener identity.
function glyphInspectorLayout(root,enabled){
  const body=find(root,"pqviewerFieldStatus")?.closest(".foldTabBody");
  if(!body)return;
  if(!enabled){
    if(!body.hasAttribute("data-pqv-glyph-layout"))return;
    for(const anchor of body.querySelectorAll("[data-pqv-glyph-anchor]")){
      const e=find(body,anchor.dataset.pqvGlyphAnchor);
      const node=anchor.dataset.pqvGlyphLabel==="1"?e?.closest("label"):e;
      if(node)anchor.replaceWith(node);else anchor.remove();
    }
    for(const row of body.querySelectorAll("[data-pqv-glyph-style]")){
      if(["opacity","scale","stride"].includes(row.dataset.pqvGlyphStyle))row.removeAttribute("for");
      row.querySelector("[data-pqv-glyph-added]")?.remove();
      const caption=[...row.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());
      if(caption)caption.textContent=row.dataset.pqvGlyphOriginal;
      delete row.dataset.pqvGlyphStyle;delete row.dataset.pqvGlyphOriginal;
    }
    for(const group of body.querySelectorAll(".pqvGlyphGroup"))group.remove();
    delete body.dataset.pqvGlyphLayout;
    return;
  }
  if(body.hasAttribute("data-pqv-glyph-layout")){
    syncGlyphAppearance(body);return;
  }
  const groups=[
    ["Glyph shape and sampling",["pqviewerShowField","pqviewerFieldRepresentation","pqviewerFieldScale","pqviewerFieldStride","pqviewerFieldNormalize","pqviewerFieldAnchorMode"]],
    ["Appearance",["pqviewerFieldColorMode","pqviewerFieldSolidColor","pqviewerFieldOpacity","pqviewerShowFieldColorbar"]],
    ["Build",["pqviewerBuildFieldBtn","pqviewerFieldStatus"]]
  ];
  if(!groups.every(([title,ids])=>ids.every(id=>{
    const e=find(body,id);return title==="Build"?e?.parentElement===body:e?.closest("label")?.parentElement===body;
  })))return;
  const doc=body.ownerDocument;
  for(const [title,ids] of groups){
    const group=doc.createElement("section"),heading=doc.createElement("b");
    group.className="pqvGlyphGroup";heading.className="pqvGlyphHeading";heading.textContent=title;
    group.append(heading);
    if(title==="Build")body.append(group);
    // Keep the selected specialized settings immediately below their tab strip.
    else body.insertBefore(group,find(body,"pqviewerShowField")?.closest(".pqvGlyphGroup")?.nextSibling??find(body,ids[0])?.closest("label")??null);
    for(const id of ids){
      const e=find(body,id),withLabel=title!=="Build",node=withLabel?e.closest("label"):e;
      const anchor=doc.createElement("span");anchor.hidden=true;anchor.dataset.pqvGlyphAnchor=id;
      if(withLabel)anchor.dataset.pqvGlyphLabel="1";
      node.before(anchor);group.append(node);
    }
  }
  for(const [id,style,title] of [
    ["pqviewerFieldScale","scale","Scale"],
    ["pqviewerFieldStride","stride","Grid stride"],
    ["pqviewerFieldColorMode","mode","Coloring"],
    ["pqviewerFieldSolidColor","color","Solid color"],
    ["pqviewerFieldOpacity","opacity","Opacity"],
    ["pqviewerShowFieldColorbar","legend","Show field colorbar"]
  ]){
    const input=find(body,id),row=input.closest("label");
    const caption=[...row.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());
    row.dataset.pqvGlyphStyle=style;row.dataset.pqvGlyphOriginal=caption?.textContent||"";
    if(caption)caption.textContent=style==="legend"?" "+title:title+" ";
    if(style==="color"){
      const hex=doc.createElement("span");hex.dataset.pqvGlyphAdded="1";hex.dataset.pqvGlyphColorCode="1";
      row.append(hex);
    }
    if(style==="opacity"||style==="scale"){
      const scale=style==="scale",range=doc.createElement("input");range.type="range";
      range.id=scale?"pqvGlyphScaleRange":"pqvGlyphOpacityRange";range.dataset.pqvGlyphAdded="1";
      range.min=scale?"0.1":input.min;range.max=scale?"3":input.max;range.step=input.step;
      range.setAttribute("aria-label",scale?"Field glyph scale slider":"Field glyph opacity slider");
      row.htmlFor=input.id;input.before(range);
      if(scale){
        const quick=doc.createElement("div"),hint=doc.createElement("span"),reset=doc.createElement("button");
        quick.className="pqvGlyphScaleQuick";hint.textContent="Quick range · 0.1–3";
        reset.type="button";reset.id="pqvGlyphScaleReset";reset.textContent="1×";
        reset.setAttribute("aria-label","Reset scale to one");
        quick.append(hint,reset);row.after(quick);
      }
    }
    if(style==="stride"){
      row.htmlFor=input.id;
      const stepper=doc.createElement("div");stepper.className="pqvGlyphStride";
      const button=(suffix,text,title)=>{
        const b=doc.createElement("button");b.type="button";b.id="pqvGlyphStride"+suffix;
        b.textContent=text;b.setAttribute("aria-label",title);return b;
      };
      row.before(stepper);stepper.append(button("Down","−","Decrease grid stride"),row,button("Up","+","Increase grid stride"));
    }
  }
  body.dataset.pqvGlyphLayout="1";
  syncGlyphAppearance(body);
}

function mountNavigator(root,top,state){
  const doc=root.ownerDocument,win=doc.defaultView;
  top.querySelector(".pqNavHost")?.remove();
  for(const stale of root.querySelectorAll(".pqDetailStrip,.pqIsoTabs,.pqIsoActions,.pqvBuilderModes"))stale.remove();
  for(const el of root.querySelectorAll(".pqSectionAway"))el.classList.remove("pqSectionAway");
  const host=doc.createElement("div");
  host.className="pqNavHost";
  host.innerHTML=`<style>

  #controlPanel.panel{--ink:#19172c;--line:#d6d7e9;--purple:#7226dc;background:#fcfcff!important;color:var(--ink)!important;border:1px solid #ccd0e5!important;border-radius:17px!important;box-shadow:0 8px 32px #25225422!important;scrollbar-width:thin;scrollbar-color:#bab8d1 transparent}
  #controlPanel.panel,#controlPanel.panel :is(button,label,input,select,summary,span,h4,b,div){font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans",Arial,sans-serif!important;letter-spacing:normal}
  #main.overlayPanels #controlPanel.panel[open].pqModern{min-width:0!important}
  #main #controlPanel.panel.pqModern[open]>summary{padding-inline:6px!important;gap:5px!important}
  #controlPanel.panel.pqModern.pqNavShortTitle>summary>b>.pqNavTitleSuffix{display:none}
  #controlPanel.panel.pqModern[open]>summary>b{
    display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
    font-size:var(--uiFontSize,14px)!important;letter-spacing:normal!important
  }
  #controlPanel.panel.pqModern>summary>b svg{display:none}
  #controlPanel.panel.pqModern[open]>summary>#pqvSettingsDetail{flex:0 0 auto;max-width:calc(100% - 29px)}
  #controlPanel.panel.pqModern[open]>summary #pqvSettingsDetail button{padding-inline:.43em}
  #controlPanel.panel.pqModern.pqNavShortTitle[open]>summary #pqvSettingsDetail button{font-size:calc(var(--uiFontSize,14px) * .71428571);padding-inline:.32em}
  #controlPanel.panel.pqModern[open]>summary>#pqvControlSearchToggle{order:2;flex:0 0 auto}
  #controlPanel.pqModern #pqvControlTop{padding-block:0}

  #controlPanel.pqModern #pqvControlTop:has(#controlSearchBox:not([hidden])){padding-block:0}
  #controlPanel.pqModern #controlSearchBox:not([hidden]){
    --jump-accent:var(--pqv-theme-accent,var(--purple,#7226dc));
    z-index:100;position:absolute;inset:3px 5px auto 53px;
    display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px;
    margin:0;padding:7px;background:var(--pqv-theme-panel,#fcfcff);border-radius:10px;
    border:1px solid var(--line,#d4d0e8);box-shadow:0 7px 22px #2e21482b;
  }
  #controlPanel.pqModern #controlSearchBox .controlSearchLabel{border:1px solid var(--line);border-radius:6px;min-height:30px}
  #controlPanel.pqModern #controlSearchBox .controlSearchLabel:focus-within{border-color:var(--jump-accent)}
  #controlPanel.pqModern #controlSearchInput:focus-visible{outline:none;box-shadow:none}
  #controlPanel.pqModern #controlSearchInput::-webkit-search-cancel-button{display:none}
  #controlPanel.pqModern #controlSearchClear{font-size:0!important;padding:0 8px;min-width:28px}
  #controlPanel.pqModern #controlSearchClear::after{content:"×";font-size:16px}
  #controlPanel.pqModern #pqvSearchResults:not([hidden]){grid-column:1/-1;max-height:min(42dvh,265px);overflow:auto;overscroll-behavior:contain}
  #controlPanel.pqModern #pqvSearchResults [role=option]{
    display:grid;align-content:center;gap:3px;padding:5px 19px 5px 9px;min-height:40px;box-sizing:border-box;
    cursor:pointer;position:relative;border-radius:6px;overflow-wrap:anywhere;line-height:1.2;
  }
  #controlPanel.pqModern #pqvSearchResults [role=option]::after{content:"›";position:absolute;right:7px;top:calc(50% - .55em)}
  #controlPanel.pqModern #pqvSearchResults [role=option]:is([aria-selected=true],:hover):not([aria-disabled=true]){
    background:color-mix(in srgb,var(--jump-accent) 13%,transparent);
  }
  #controlPanel.pqModern #pqvSearchResults [role=option][aria-selected=true]{box-shadow:inset 2px 0 var(--jump-accent)}
  #controlPanel.pqModern #pqvSearchResults [role=option][aria-disabled=true]{opacity:.64;cursor:default}
  #controlPanel.pqModern #pqvSearchResults [role=option][aria-disabled=true]::after{content:none}
  #controlPanel.pqModern #pqvSearchResults strong{font-size:.94em}
  #controlPanel.pqModern #pqvSearchResults span{font-size:.8em;color:var(--ink);opacity:.8}
  #controlPanel.pqModern #controlSearchStatus{order:2;grid-column:1/-1;border-top:1px solid var(--line);padding:5px 5px 1px;line-height:1.3}
  #controlPanel.pqModern .pqvSearchTarget{outline:1px solid var(--purple,#7226dc);outline-offset:2px;border-radius:5px}
  html[data-pqv-density=touch] #controlPanel.pqModern #controlSearchBox .controlSearchLabel,
  html[data-pqv-density=touch] #controlPanel.pqModern #controlSearchClear,
  html[data-pqv-density=touch] #controlPanel.pqModern #pqvSearchResults [role=option]{min-height:44px}

  #controlPanel.pqModern.pqNavPresent>.grp{margin-left:52px!important;width:auto!important;min-width:0;overflow-x:auto}
  #controlPanel.pqModern.pqNavLayersOpen>:is(.grp,.pqIsoActions){display:none!important}
  #controlPanel.pqModern.pqNavLayersOpen .pqNavRail{top:0}
  #controlPanel .pqNavHost .pqNavLayers{margin-left:52px;min-width:0}
  html[data-pqv-density=touch] #controlPanel .pqNavRail:not([data-show-names]){width:48px;padding-inline:2px}
  html[data-pqv-density=touch] #controlPanel .pqNavHost .pqNavRail button{min-height:44px}

  #main #controlPanel.panel[open]>summary{display:flex!important;align-items:center;gap:6px;background:#fcfcff!important;flex-wrap:nowrap!important}
   #controlPanel[open]>summary b{flex:1;min-width:0;white-space:normal}
  #controlPanel[open] #collapseAll{font-size:0!important;width:30px;height:28px;padding:0}
  #controlPanel #pqviewerFeaturesPanel .pqTabs[hidden]{display:none!important}
  #controlPanel #pqviewerFeaturesPanel .pqTabs button{white-space:nowrap!important;flex:auto!important;min-width:max-content;padding:4px 7px!important;border:0!important}
  #controlPanel #pqvIsoCbBox{display:grid;grid-template-columns:1fr;gap:5px}
  #controlPanel #pqvIsoCbBox[hidden],#controlPanel #pqvIsoCbBox.pqvPluginUiFiltered{display:none!important}
  #controlPanel #pqvIsoCbBox label{display:flex;align-items:center;justify-content:space-between;gap:6px;text-transform:capitalize}
  #controlPanel #pqvIsoCbBox label :is(input:not([type=checkbox]),select){width:62%!important;max-width:none!important;box-sizing:border-box}
  #controlPanel #controlSearchBox:not([hidden]){background:#f6f6ff;border:1px solid var(--line);border-radius:9px;padding:3px}
   #controlPanel .controlSearchLabel{font-size:0!important;display:flex;align-items:center;gap:7px;padding:0 6px;flex:1;min-width:0}
   #controlPanel .controlSearchLabel>svg{width:17px;height:17px;flex:none;color:#766e87}
   #controlPanel #controlSearchInput{width:100%;min-width:0;background:transparent;border:0;box-shadow:none;padding-inline:0;font-size:calc(var(--uiFontSize,14px) * 0.92857143)}

  #controlPanel.panel>summary,#controlPanel #pqvControlTop{background:#fcfcff!important;color:var(--ink);border:0;padding-block:6px}
  #controlPanel>summary b{display:inline-flex;align-items:center;gap:8px;line-height:1.25;font-size:calc(var(--uiFontSize,14px) * 1.3571429)!important;font-weight:750;letter-spacing:-.55px!important}
  #controlPanel>summary b svg{display:block;flex:none;width:27px;height:27px;margin:0;color:var(--purple)}
  #controlPanel #pqvSettingsDetail{padding:0;border:0;background:none}
  #controlPanel :is(.pqvPluginUiRow,.pqTabs){display:flex;gap:0;background:#f4f4fc;border:1px solid var(--line);border-radius:9px;padding:0;overflow:auto;scrollbar-width:thin}
  #controlPanel :is(.pqvPluginUiRow,.pqTabs) button{flex:1;justify-content:center;background:none;border:0;border-radius:8px;min-height:31px;color:var(--ink);font-size:calc(var(--uiFontSize,14px) * 0.92857143);box-shadow:none}
  #controlPanel :is(.pqvPluginUiRow,.pqTabs) button[aria-pressed=true]{background:linear-gradient(115deg,#6521d5,#9134e8)!important;color:white!important;font-weight:600}
  #controlPanel .pqNavHost button{display:flex;align-items:center;gap:8px;border:0;border-radius:8px;background:transparent;color:var(--ink);min-height:32px;padding:5px 8px;font-size:calc(var(--uiFontSize,14px) * 0.92857143);box-shadow:none;font-weight:500}
  #controlPanel .pqNavHost svg{flex:none}
  #controlPanel .pqNavHost button:hover{background:#ece5ff}
  #controlPanel .pqNavHost button[aria-pressed=true]{background:#e7d7ff;color:#5012ad}
  #controlPanel.panel.pqNavActive>.grp.pqNavExcluded{display:none!important}
  #controlPanel.panel.pqNavActive .pqvBuilderModes:not([hidden]){
    display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:6px;
  }
  #controlPanel.panel.pqNavActive .pqvBuilderModes>button{
    min-width:0;white-space:nowrap;padding-inline:3px;border:0!important;box-shadow:none;
  }
  #controlPanel.panel.pqNavActive .pqvBuilderModes[hidden],
  #controlPanel.panel.pqNavActive .pqvBuilderModes>button[hidden]{display:none!important}
  html[data-pqv-density=touch] #controlPanel.panel.pqNavActive .pqvBuilderModes>button{min-height:44px}
  .pqNavHost [hidden],.pqNavExcluded,#controlPanel.pqNavActive .pqSectionAway,#controlPanel:not(.pqNavActive) .pqDetailStrip,#controlPanel .pqDetailStrip[hidden]{display:none!important}
  .pqNavRail{position:absolute;top:100%;left:0;width:46px;background:linear-gradient(#f6f2ff,#efe6ff);border-radius:10px;overflow:auto;scrollbar-width:thin;overscroll-behavior:contain;padding:4px;box-sizing:border-box}
  #controlPanel .pqNavRail button{width:100%;text-align:left;min-height:40px;padding:5px 7px}
  :is(#main #controlPanel.panel,#controlPanel.panel) .pqNavRail[data-show-names]{
    width:min(190px,100%);z-index:1;box-shadow:0 6px 18px #25225425;
    background:var(--pqv-ui-soft,#f3edff)!important;
    background:color-mix(in srgb,var(--pqv-ui-soft,#f3edff) 89%,transparent)!important;
    backdrop-filter:blur(7px);
  }
  @media(prefers-reduced-motion:no-preference){
    #controlPanel .pqNavRail[data-show-names]{animation:pqNavReveal 180ms ease-out both}
    @keyframes pqNavReveal{
      from{clip-path:inset(0 calc(100% - 48px) 0 0)}
      to{clip-path:inset(0 0 0 0)}
    }
    #controlPanel .pqNavRail[data-show-names] button>span{animation:pqNavNames 180ms ease-out both}
    @keyframes pqNavNames{from{opacity:0;transform:translateX(-5px)}to{opacity:1;transform:none}}
  }
  #controlPanel .pqNavRail button>span{display:none}
  #controlPanel .pqNavRail[data-show-names] button>span{display:block;min-width:0;overflow-wrap:anywhere}
  #controlPanel .pqNavRail>.pqNavLabelsToggle{position:sticky;top:0;z-index:1}
  #controlPanel .pqNavRail>.pqNavLabelsToggle[aria-pressed=false]:not(:hover){
    background:var(--pqv-ui-soft,#f2ecff)!important
  }
  .pqNavActive>.grp{margin-left:52px!important;width:auto!important;min-width:0;overflow-x:auto}
  .pqNavLayers{max-height:145px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:3px;scrollbar-width:thin}
  #controlPanel .pqNavLayers button{width:100%}
  #controlPanel .pqNavLayers button[aria-pressed=true]{background:#f4efff;color:var(--ink)}
  .pqNavLayers svg:last-child{margin-left:auto;color:var(--purple)}
  .pqNavLayers [aria-pressed=false] svg:last-child{opacity:.5;background:linear-gradient(45deg,transparent 46%,currentColor 48% 52%,transparent 54%)}
  #controlPanel.panel>.grp,#controlPanel.panel .foldTab,#controlPanel.panel .subgrp{background:white!important;border:1px solid var(--line)!important;border-radius:10px!important;color:var(--ink);box-shadow:none;padding:6px}
   #controlPanel.panel>.grp>h4{background:none!important;color:var(--ink)!important;font-size:calc(var(--uiFontSize,14px) * 1.1428571);font-weight:700;padding:2px;margin:0 0 6px;display:flex;align-items:center;gap:7px;min-height:32px;min-width:0;box-sizing:border-box;overflow-wrap:anywhere;line-height:1.25}
   #controlPanel.panel>.grp.grpCollapsed>h4{margin:0}
   #controlPanel.panel>.grp>h4>.grpToggle,#controlPanel.panel>.grp>h4>.pqvUsageHelp{width:28px;height:28px;min-width:28px;min-height:28px;flex:0 0 28px;padding:0;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;margin:0;border-radius:7px}
   #controlPanel.panel>.grp>h4>.pqvUsageHelp{margin-left:auto;background:#eee5ff;color:var(--purple);border:0}
   #controlPanel.panel>.grp>h4>.grpToggle{font-size:0!important;color:var(--ink);position:relative}
   #controlPanel.panel>.grp>h4>.grpToggle::before{content:"";display:block;width:7px;height:7px;border:solid currentColor;border-width:0 1.6px 1.6px 0;transform:translateY(-2px) rotate(45deg)}
   #controlPanel.panel>.grp.grpCollapsed>h4>.grpToggle::before{transform:translateX(-2px) rotate(-45deg)}
  #controlPanel.panel .foldTab>summary,#controlPanel.panel .subTitle{background:linear-gradient(105deg,#f2ecff,#e6d6ff)!important;border-radius:6px;padding:4px 7px;color:#24153c!important;font-weight:650;font-size:calc(var(--uiFontSize,14px) * 0.92857143)}
  #controlPanel.panel .subTitle{flex-basis:100%}
  #controlPanel.panel :is(label,select,input,button){font-size:calc(var(--uiFontSize,14px) * 0.92857143);accent-color:var(--purple)}
  #controlPanel.panel :is(select,input[type=number],input[type=text],input[type=search],.grp button,summary button){background:#fafaff;color:var(--ink);border:1px solid #c9cce2;border-radius:6px;min-height:26px;box-shadow:none}
  #controlPanel.panel .grp button:hover{background:#ede4ff}
  #controlPanel.panel :focus-visible{outline:2px solid var(--purple);outline-offset:-2px}
  .pqTabs{margin-bottom:6px}
  #controlPanel.panel.pqNavActive .foldTab>summary{padding-left:24px}
  #controlPanel.pqNavActive [data-pq-section="Matrix"] .subgrp:has(input[id^="superMatrix"]){
    display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;width:100%;box-sizing:border-box
  }
  #controlPanel.pqNavActive label:has(input[id^="superMatrix"]){
    display:grid;gap:3px;min-width:0;color:#605775;font-size:calc(var(--uiFontSize,14px) * 0.85714286)
  }
  #controlPanel.pqNavActive input[id^="superMatrix"]{width:100%!important;min-width:0;box-sizing:border-box;text-align:center;font-variant-numeric:tabular-nums}
  #controlPanel.panel .grp .pqDetailStrip button{border:0;background:transparent;min-height:30px}
  #controlPanel.panel .grp .pqDetailStrip button:hover{background:#ebe2ff}
  #controlPanel.panel .foldTabBody .pqDetailStrip button[aria-pressed=true]{background:#eadbff!important;color:#5715b9!important}

  #controlPanel .pqDetailStrip{flex-wrap:wrap;flex-basis:100%;min-width:0;gap:2px;padding:2px}
  #pqunfoldPanel .ufRich{display:none}
  #controlPanel.panel.pqNavActive #pqunfoldPanel[data-uf-layout]{--uf-h:max(28px,2.15em)}
  #controlPanel.panel.pqNavActive #pqunfoldPanel[data-uf-layout] [hidden]{display:none!important}
  #controlPanel.panel.pqNavActive #pqunfoldPanel[data-uf-layout] .pqDetailStrip:not([hidden]){display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px}
  #controlPanel.panel.pqNavActive #pqunfoldPanel[data-uf-layout] .pqDetailStrip>button{min-width:0;padding-inline:4px}
  #pqunfoldPanel[data-uf-layout] [data-pq-section=Search] .subgrp,
  #pqunfoldPanel[data-uf-layout] button:is([id^=pqunfoldPreview],[id^=pqunfoldExport]),
  #pqunfoldPanel[data-uf-layout] .ufClassic{display:none!important}
  #pqunfoldPanel[data-uf-layout] :is(.ufForm,.ufMore,.ufHint){width:100%;box-sizing:border-box;min-width:0}
  #pqunfoldPanel[data-uf-layout] .ufForm{display:grid;gap:7px}
  #pqunfoldPanel[data-uf-layout] .ufForm .small{overflow-wrap:anywhere}
  #pqunfoldPanel[data-uf-layout] .ufField{display:grid;grid-template-columns:minmax(0,1fr) 23px;align-items:center;gap:5px;min-width:0}
  #pqunfoldPanel[data-uf-layout] [data-pq-section=Search] .ufField:has(>label:is([hidden],.hidden,.pqvPluginUiFiltered)){display:none!important}
  #pqunfoldPanel[data-uf-layout] [data-pq-section=Search] .ufField:has(#pqunfoldSizeMode):not(:has(>.helpBtn)){grid-template-columns:minmax(0,1fr)}
  #pqunfoldPanel[data-uf-layout] [data-pq-section=Search] .ufField>label:has(>#pqunfoldSizeMode){grid-template-columns:minmax(0,1fr) minmax(0,calc(56% + 12px))}
  #pqunfoldPanel[data-uf-layout] .ufField>label{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,56%);align-items:center;gap:5px;min-width:0;margin:0!important}
  #pqunfoldPanel[data-uf-layout] .ufExporter .ufField>label{grid-template-columns:61px minmax(0,1fr)}
  #pqunfoldPanel[data-uf-layout] .ufField>label>:is(select,input){width:100%!important;min-width:0!important;max-width:100%;min-height:var(--uf-h);margin:0!important;box-sizing:border-box}
  #pqunfoldPanel[data-uf-layout] .ufField select{padding-inline:5px 2px}
  #pqunfoldPanel[data-uf-layout] .ufField #pqunfoldDigits{width:5.6em!important;text-align:right;font-variant-numeric:tabular-nums}
  #pqunfoldPanel[data-uf-layout] :is(.ufActions,.ufToggle,.ufCodeTop){display:flex;align-items:center;gap:6px;min-width:0}
  #pqunfoldPanel[data-uf-layout] .ufToggle>label{display:flex;align-items:center;gap:5px;flex:1;min-height:var(--uf-h);cursor:pointer}
  #pqunfoldPanel[data-uf-layout] .ufEnd{justify-content:flex-end;flex-wrap:wrap}
  #pqunfoldPanel[data-uf-layout] .ufCodeTop{justify-content:space-between;margin-bottom:5px}
  #pqunfoldPanel[data-uf-layout] .ufField>.helpBtn{margin:0!important;justify-self:end}
  #pqunfoldPanel[data-uf-layout] :is(.ufMore,.ufCode){border-top:1px solid var(--line,#ded4e9);padding:6px 0}
  #pqunfoldPanel[data-uf-layout] :is(.ufMore,.ufCellDetails)>summary{cursor:pointer;font-weight:650}
  #pqunfoldPanel[data-uf-layout] .ufMore>summary{min-height:var(--uf-h);line-height:var(--uf-h)}
  #pqunfoldPanel[data-uf-layout] .ufReference{padding:7px 8px;background:var(--pqv-ui-soft,#f4eef9);color:var(--pqv-ui-strong,#4a306c);border-radius:5px;font-weight:650}
  #pqunfoldPanel[data-uf-layout] :is(.ufHint,.ufWarning){color:#805600;overflow-wrap:anywhere}
  #controlPanel.panel.pqNavActive #pqunfoldPanel[data-uf-layout] :is(.ufQuiet,.ufDownload,#pqunfoldFindBtn,.pqunfoldCandidateRow>button){min-height:var(--uf-h);margin:0}
  #controlPanel.panel.pqNavActive #pqunfoldPanel[data-uf-layout] :is(.ufDownload,#pqunfoldFindBtn):not(:disabled){background:var(--pqv-ui-soft,#ede4fa)!important;border-color:var(--pqv-ui-accent,#a486c8)!important;color:var(--pqv-ui-strong,#4b247e)!important;font-weight:700}
  #controlPanel.panel.pqNavActive #pqunfoldPanel[data-uf-layout] #pqunfoldCandidateList{max-height:300px!important}
  #pqunfoldPanel[data-uf-layout] .pqunfoldCandidateRow{grid-template-columns:minmax(max-content,70px) minmax(0,1fr)!important;padding:6px 4px!important}
  #pqunfoldPanel[data-uf-layout] .pqunfoldCandidateRow.ufSelected{background:var(--pqv-ui-soft,#ede4fa);border-radius:5px}
  #pqunfoldPanel[data-uf-layout] .pqunfoldCandidateRow>button{justify-self:start;padding-inline:6px}
  #controlPanel.panel.pqNavActive #pqunfoldPanel[data-uf-layout] .ufRich[hidden]{display:block!important;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
  #pqunfoldPanel[data-uf-layout] .ufMatrix{display:grid;grid-template-columns:repeat(3,minmax(2em,max-content));width:max-content;max-width:100%;padding:3px 1px;gap:2px 4px;text-align:right;font-family:monospace}
  #pqunfoldPanel[data-uf-layout] #pqunfoldOutput{min-height:108px!important;height:108px}
  html[data-pqv-density=touch]{
    #controlPanel.panel.pqNavActive #pqunfoldPanel[data-uf-layout]{--uf-h:max(44px,2.15em)}
  }
  #pqunfoldPanel[data-uf-layout] .ufReplacedStatus{display:none!important}

  #controlPanel .pqDetailStrip button{flex:1 0 auto;padding:4px 8px;min-height:30px;white-space:nowrap}
  #controlPanel .foldTabBody .pqDetailStrip{width:100%;box-sizing:border-box}
  #controlPanel .pqDetailStrip button svg{vertical-align:middle;width:17px;height:17px;margin-right:4px}
  .pqTabs button{white-space:nowrap}

  #controlPanel[open] #collapseAll::before{content:"";display:block;width:8px;height:8px;margin:auto;border:solid currentColor;border-width:0 1.6px 1.6px 0;transform:translateY(2px) rotate(225deg)}
  #controlPanel[open] #collapseAll::after{content:none}
  /* The Navigator and settings tabs replace these legacy fold controls. */
  #controlPanel.panel.pqModern[open]>summary{padding-left:6px!important;cursor:default}
  #controlPanel.panel.pqModern[open]>summary::before{content:none!important;display:none!important}
  #controlPanel.pqModern #collapseAll,
  #controlPanel.panel.pqNavActive>.grp>h4>.grpToggle{display:none!important}
  #controlPanel.panel.pqNavActive>.grp>h4,
  #controlPanel.panel.pqNavActive details.pqNavFlat>summary{cursor:default}
  #controlPanel.panel.pqNavActive details.pqNavFlat>summary{padding-left:7px!important;list-style:none}
  #controlPanel.panel.pqNavActive details.pqNavFlat>summary::before{content:none!important;display:none!important}
  #controlPanel.panel.pqNavActive details.pqNavFlat>summary::-webkit-details-marker{display:none}
  #controlPanel #controlSearchBox:has(input:placeholder-shown) :is(.controlSearchStatus,#controlSearchClear){display:none!important}
  #controlPanel #pqvIsoCbBox label:has(input[type=checkbox]){justify-content:flex-start}
  #controlPanel #pqviewerFeaturesPanel .pqTabs{flex-wrap:wrap}

  #controlPanel .pqIsoTabs,#controlPanel .pqIsoActions,#controlPanel.pqIsoFocus .pqIsoAway,
  #controlPanel.pqIsoFocus :is(#pqviewerBuildIsoBtn,#pqviewerRcpPresetBtn){display:none!important}
  #controlPanel.pqIsoFocus .pqIsoTabs{display:flex!important;flex-basis:100%;padding:3px;background:#f1effb;border-radius:9px;flex-wrap:wrap}
  #controlPanel.pqIsoFocus .pqIsoTabs button{flex:1;border:0;background:transparent;color:#58536c;font-weight:550;min-height:30px;padding:3px 5px}
  #controlPanel.pqIsoFocus .pqIsoTabs button[aria-pressed=true]{background:white;color:#6514cf;box-shadow:0 1px 4px #36236426}
  #controlPanel.pqIsoFocus .foldTabBody:has(>.pqIsoTabs){display:flex;flex-wrap:wrap;gap:8px;padding:6px 2px;align-items:center}
  #controlPanel.pqIsoFocus label[data-iso-section]{flex:1 1 100%;display:flex;align-items:center;justify-content:space-between;min-width:0;gap:5px;font-size:0!important}
  #controlPanel.pqIsoFocus label[data-iso-section]::before{content:attr(data-caption);font-size:calc(var(--uiFontSize,14px) * 0.92857143);font-weight:500;color:#23203b}
  #controlPanel.pqIsoFocus label[data-iso-section] :is(select,input:not([type=checkbox])){width:62%!important;min-width:0;max-width:62%!important;box-sizing:border-box;height:30px;padding-inline:6px}
  #controlPanel.pqIsoFocus label[data-iso-section]:has(input[type=checkbox]){flex:1 1 42%;justify-content:flex-start;min-height:27px}
  #controlPanel.pqIsoFocus label[data-iso-section] input[type=checkbox]{order:-1;width:16px;height:16px}
  #controlPanel.pqIsoFocus #pqviewerIsoStatus{flex-basis:100%;overflow-wrap:anywhere;font-size:calc(var(--uiFontSize,14px) * 0.85714286);color:#544e6d}
  #controlPanel.pqIsoFocus #pqviewerClearIsoBtn{margin-top:6px;color:#7a4359}
  #controlPanel.pqIsoFocus>.pqIsoActions{display:flex!important;position:sticky;bottom:0;z-index:2;background:#fcfcff;border-top:1px solid #dedbed;gap:8px;padding:9px 0 3px;margin-left:52px}
  #controlPanel .pqIsoActions button:not([hidden]){display:flex;flex:auto;align-items:center;justify-content:center;gap:7px;border:1px solid #d2cde6;border-radius:9px;min-height:40px;background:#fff;color:#211c39;font-weight:650;font-size:calc(var(--uiFontSize,14px) * 1)}
  #controlPanel .pqIsoActions button:first-child{background:linear-gradient(110deg,#641ed5,#8b28e6);color:white;border:0}
  #controlPanel .pqIsoActions button:hover{filter:brightness(.94)}
  #controlPanel .pqIsoActions button:disabled{opacity:.5}
  #controlPanel .pqNavLayers{max-height:136px}
  #controlPanel .pqNavLayers button svg:first-child{width:36px}
  #controlPanel .pqNavLayers button{border-radius:6px;min-height:34px}
  #controlPanel .pqNavLayers button[aria-pressed=false] svg:first-child{opacity:.5}
  #controlPanel.pqIsoFocus #pqviewerFeaturesPanel{min-height:var(--pqBodyHeight);box-sizing:border-box}
  #controlPanel.pqIsoFocus:not(:has(#pqviewerFeaturesPanel:not(.grpCollapsed) details[open]>.foldTabBody>.pqIsoTabs))>.pqIsoActions{display:none!important}
  #controlPanel.pqIsoFocus>.pqIsoActions{z-index:4}
  #controlPanel.pqIsoFocus details:has(>.foldTabBody>.pqIsoTabs)>summary{padding-left:22px}
  #controlPanel.pqIsoFocus .pqIsoActions:has(button[hidden]+button[hidden]){display:none!important}
  #controlPanel.pqIsoFocus #pqvIsoCbBox .subTitle{font-size:0}
  #controlPanel.pqIsoFocus #pqvIsoCbBox label:has(#pqvIsoCbCmap){flex-wrap:wrap}
  #controlPanel.pqIsoFocus #pqvIsoCbBox label:has(#pqvIsoCbCmap)::after{content:"";flex-basis:100%;height:13px;border-radius:4px;background:var(--swatch)}
  #controlPanel #pqvIsoCbBox:has(#pqvIsoCbCmap option[value="RainbowRGB"]:checked){--swatch:linear-gradient(90deg,blue,cyan,#00c600,yellow,red)}
  #controlPanel #pqvIsoCbBox:has(#pqvIsoCbCmap option[value="blueWhiteRed"]:checked){--swatch:linear-gradient(90deg,#0d33d9,white,#b30d0d)}
  #controlPanel #pqvIsoCbBox:has(#pqvIsoCbCmap option[value="viridis"]:checked){--swatch:linear-gradient(90deg,#440154,#21918c 65%,#fde725)}
  #controlPanel #pqvIsoCbBox:has(#pqvIsoCbCmap option[value="turbo"]:checked){--swatch:linear-gradient(90deg,#23171b,#456bdf,#28bbec,#32f298,#a4fc3c,#faba39,#ed500e,#a91501,#900d00)}
  #controlPanel.pqIsoFocus #pqvIsoCbBox .subTitle:after{content:"Color scale";font-size:calc(var(--uiFontSize,14px) * 0.92857143)}
  /* File / Data */
  #controlPanel.pqModern [data-pqv-file-layout] :is(#exportXYZBtn,#exportCIFBtn,[data-help="exportCIF"]){display:none!important}
  #controlPanel.pqNavActive #pqvStructureExportFold.pqNavFlat > summary{display:none!important}
  #controlPanel #pqvStructureExportFold .pqvStructureExport{box-sizing:border-box;display:grid;gap:.55em;padding:.8em 1em;min-width:0}
  #controlPanel .pqvExportHeading{display:flex;align-items:center;justify-content:space-between;gap:.55em}
  #controlPanel .pqvExportOptions{display:grid;grid-template-columns:4.2em minmax(0,1fr);align-items:center;gap:.45em .35em;min-width:0}
  #controlPanel .pqvExportOptions>label{margin:0;padding:0}
  #controlPanel .pqvExportOptions>select{width:100%;min-width:0;margin:0}
  #controlPanel .pqvExportActions{grid-column:2;display:flex;flex-wrap:wrap;gap:.4em;min-width:0}
  #controlPanel .pqvStructureExport :is(button,select){box-sizing:border-box;min-height:var(--pqv-inspector-row,2em);max-width:100%;font-size:calc(var(--uiFontSize,14px)*.92857143);border-radius:7px}
  #controlPanel #pqvStructureExportDownload{font-weight:650}
  #controlPanel .pqvExportView{border-top:1px solid var(--pqv-ui-line,var(--line,#ded7ea));padding-top:.65em;margin-top:.15em}
  #controlPanel .pqvExportNote,#controlPanel #pqvStructureExportCount{font-size:.88em;color:var(--pqv-ui-muted,#4d465b);overflow-wrap:anywhere;line-height:1.35}
  #controlPanel .pqvExportNote{margin:0}
  #controlPanel .pqvExportView .pqvExportNote{margin-top:.25em}
  #controlPanel .pqvExportNote[hidden]{display:none}
  #controlPanel.panel.pqModern.pqNavActive .grp .foldTab.pqNavFlat:has(>.foldTabBody[data-pqv-file-layout])>summary{display:none!important}
  #controlPanel.panel .foldTabBody[data-pqv-file-layout]{
    box-sizing:border-box;display:flex;flex-direction:column;align-items:stretch;
    width:100%;min-width:0;padding:7px 10px 2px;gap:0;
    --pqv-file-line:var(--pqv-ui-line,var(--line,#ded7ea));

  }
  #controlPanel.panel .foldTabBody[data-pqv-file-layout] [data-pqv-file-anchor]{display:none!important}
  #controlPanel.panel .foldTabBody[data-pqv-file-layout] :is(.pqvFileSection,#viewerFilePickerBox){
    box-sizing:border-box;border:0;border-bottom:1px solid var(--pqv-file-line);
    border-radius:0;padding:11px 0;background:transparent;min-width:0;width:100%;
  }
  #controlPanel.panel .foldTabBody[data-pqv-file-layout] .pqvFileSection:first-of-type{padding-top:3px}
  #controlPanel.panel .foldTabBody[data-pqv-file-layout] .pqvFileSection:has(>#exportSceneBtn){border-bottom:0}
  #controlPanel.panel .foldTabBody[data-pqv-file-layout] #viewerFilePickerBox{
    display:flex;flex-direction:column;align-items:stretch;gap:7px;flex-basis:auto;
  }
  #controlPanel.panel [data-pqv-file-layout] .pqvFileSplit{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
  #controlPanel.panel [data-pqv-file-layout] .pqvFileOverview{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 125px}
  #controlPanel.panel [data-pqv-file-layout] :is(.pqvFileCaption,[data-pqv-file-heading]){
    font-size:calc(var(--uiFontSize,14px) * 1);line-height:1.34;font-weight:700;color:var(--pqv-ui-ink,var(--ink,#232033));
  }
  #controlPanel.panel [data-pqv-file-layout] :is(.pqvFileSummary,.pqvFileCount,.pqvFileNote){
    font-size:calc(var(--uiFontSize,14px) * 0.92857143);line-height:1.4;color:var(--pqv-ui-muted,#4d465b);overflow-wrap:anywhere;
  }
  #controlPanel.panel [data-pqv-file-layout] .pqvFileActions{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
  #controlPanel.panel [data-pqv-file-layout] .pqvFileSection>.pqvFileActions{margin-top:6px}
  #controlPanel.panel [data-pqv-file-layout] :is(#fpOpenFilesBtn,#fpReloadFilesBtn,#fpClearListBtn,#exportXYZBtn,#exportCIFBtn,#copyXYZBtn,#exportSceneBtn,[data-help="exportCIF"]){
    box-sizing:border-box;min-height:var(--pqv-inspector-row,36px);font-weight:650;font-size:calc(var(--uiFontSize,14px) * 0.92857143);
    border-radius:8px;line-height:1.25;max-width:100%;padding:6px 8px;
  }
  #controlPanel.panel [data-pqv-file-layout] #fpOpenFilesBtn{
    background:var(--pqv-ui-soft,#f3ebff)!important;color:var(--pqv-ui-strong,#5b2f98)!important;
    border-color:var(--pqv-ui-line,#dacaed)!important;
  }
  #controlPanel.panel [data-pqv-file-layout] :is(#fpClearListBtn,[data-help="exportCIF"]){
    background:transparent!important;border-color:transparent!important;
  }
  #controlPanel.panel [data-pqv-file-layout] [data-help="exportCIF"]{
    display:inline-flex;align-items:center;gap:4px;flex:0 0 auto;width:auto!important;min-width:80px!important;padding-inline:6px;white-space:nowrap;justify-content:flex-start;margin:0;
  }
  #controlPanel.panel [data-pqv-file-layout] [data-help="exportCIF"] svg{flex:none}
  #controlPanel.panel [data-pqv-file-layout] [data-help="exportCIF"]::after{content:"CIF help";font-family:inherit;white-space:nowrap;}
  #controlPanel.panel [data-pqv-file-layout] #fpLoadedList{width:100%;min-width:0;background:transparent;padding:0;border:0}
  #controlPanel.panel [data-pqv-file-layout] .filePickerItem{
    display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:7px;
    width:100%;min-width:0;padding:5px 0;border:0;background:transparent;
  }
  #controlPanel.panel [data-pqv-file-layout] .filePickerBadge{display:none}
  #controlPanel.panel.pqNavActive [data-pqv-file-layout] .filePickerName{
    min-width:0;white-space:normal;overflow-wrap:anywhere;overflow:visible;text-overflow:clip;
  }
  @container pqv-file-content (width < 18rem){
    #controlPanel.panel.pqNavActive [data-pqv-file-layout] .filePickerItem{
      grid-template-columns:auto minmax(0,1fr);row-gap:2px;align-items:start;
    }
    #controlPanel.panel.pqNavActive [data-pqv-file-layout] .filePickerMeta{
      grid-column:2;justify-self:start;text-align:start;
    }
  }
  #controlPanel.panel [data-pqv-file-layout] .pqvFileSourceNote{
    margin:0;color:var(--pqv-ui-muted,#4d465b);font-size:.9em;line-height:1.35;overflow-wrap:anywhere;
  }
  #controlPanel.panel [data-pqv-file-layout][data-pqv-file-quiet-status] #fpStatus{display:none}
  #controlPanel.panel.pqNavActive .foldTab[data-pqv-cif-flat]>summary{display:none!important}
  #controlPanel.panel.pqNavActive .foldTab[data-pqv-cif-flat] .subgrp:has(#cifOccMode)>.subTitle{
    display:flex;align-items:center;justify-content:space-between;gap:6px;
    padding:0;min-width:0;white-space:normal;background:transparent!important;
    border:0!important;color:var(--pqv-ui-ink,var(--ink,#232033));font-weight:700;
  }
  #controlPanel.panel.pqNavActive .foldTab[data-pqv-cif-flat] .subgrp:has(#cifOccMode){
    display:grid;grid-template-columns:minmax(0,1fr);gap:5px;padding:2px;
    border:0!important;background:transparent!important;
  }
  #controlPanel.panel.pqNavActive .foldTab[data-pqv-cif-flat] .subgrp:has(#cifOccMode)>label{
    display:grid;grid-template-columns:minmax(0,1fr) minmax(0,9em);
    align-items:center;gap:5px;margin:0!important;min-width:0;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive .foldTab[data-pqv-cif-flat] .subgrp:has(#cifOccMode)>label>:is(input,select){
    width:100%!important;min-width:0;max-width:100%;margin:0;box-sizing:border-box;
    min-height:max(28px,2.15em);
  }
  html[data-pqv-density=touch] #controlPanel.panel.pqNavActive .foldTab[data-pqv-cif-flat] .subgrp:has(#cifOccMode)>label>:is(input,select){
    min-height:max(44px,2.15em);
  }
  #controlPanel.panel.pqNavActive .foldTab[data-pqv-cif-flat] [data-help="cifImportOptions"]{flex:none}
  #controlPanel.panel [data-pqv-file-layout] .filePickerItem[title^="Fallback file snapshot: "] .filePickerMeta::before{content:"Snapshot · "}
  #controlPanel.panel [data-pqv-file-layout] .filePickerItem[title^="Refreshable from disk: "] .filePickerMeta::before{content:"Disk · "}
  #controlPanel.panel [data-pqv-file-layout] .filePickerMeta{text-align:right;font-size:calc(var(--uiFontSize,14px) * 0.85714286)}
  #controlPanel.panel [data-pqv-file-layout] #fpStatus{
    display:block;padding:7px 9px;line-height:1.4;border-radius:7px;
    background:var(--pqv-ui-soft,#f0ecf8);color:var(--pqv-ui-ink,#453755);font-size:calc(var(--uiFontSize,14px) * 0.92857143);
  }
  /* Only Builder contents use the same flat section geometry as File / Data. */
  #controlPanel.panel.pqModern.pqNavActive > .grp:has(.foldTabBody[data-pqv-builder-layout]) > .grid {
    box-sizing:border-box;min-width:0;
    border:1px solid var(--pqv-ui-line,var(--line,#ded7ea));border-radius:9px;padding:0 10px;gap:0;
  }
  #controlPanel.panel.pqModern.pqNavActive .foldTab.pqNavFlat:has(>.foldTabBody[data-pqv-builder-layout]){
    background:transparent!important;border:0!important;border-radius:0!important;width:100%;box-shadow:none;padding:0;
  }
  #controlPanel.panel.pqModern.pqNavActive .foldTab.pqNavFlat:has(>.foldTabBody[data-pqv-builder-layout])>summary{display:none!important}
  #controlPanel.panel .foldTabBody[data-pqv-builder-layout]{
    display:flex;flex-direction:column;align-items:stretch;gap:0;box-sizing:border-box;min-width:0;width:100%;
    border-bottom:1px solid var(--pqv-ui-line,var(--line,#ded7ea));padding:0;

  }
  #controlPanel.panel [data-pqv-builder-layout] [data-pqv-builder-anchor]{display:none!important}
  #controlPanel.panel [data-pqv-builder-layout] .pqvBuilderSection{
    box-sizing:border-box;display:flex;flex-direction:column;gap:7px;order:1;
    padding:11px 0;min-width:0;border-bottom:1px solid var(--pqv-ui-line,var(--line,#ded7ea));
  }
  #controlPanel.panel [data-pqv-builder-layout] > .pqvBuilderSection:last-of-type{border-bottom:0}
  #controlPanel.panel [data-pqv-builder-layout] .pqvBuilderCaption{font-weight:700;font-size:calc(var(--uiFontSize,14px) * 1);line-height:1.34}
  #controlPanel.panel [data-pqv-builder-layout] .pqvBuilderRow{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0}
  #controlPanel.panel [data-pqv-builder-layout] .pqvBuilderAxisRow{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
  #controlPanel.panel [data-pqv-builder-layout] .pqvBuilderAxisRow label{display:flex;flex-direction:column;align-items:flex-start;min-width:0}
  #controlPanel.panel [data-pqv-builder-layout] .pqvBuilderAxisRow input{box-sizing:border-box!important;width:100%!important;max-width:100%!important;min-width:0!important}
  #controlPanel.panel.pqNavActive [data-pqv-builder-layout]:has(#cellOx) .pqvBuilderAxisRow>label:has(>input[type=number]){
    display:grid;grid-template-columns:max-content minmax(0,1fr);align-items:center;gap:4px;
  }
  #controlPanel.panel [data-pqv-builder-layout] > .subgrp{
    order:2;border:0!important;border-radius:0!important;box-shadow:none;
    background:transparent!important;padding:0;min-width:0;flex-basis:auto;
  }
  #controlPanel.panel [data-pqv-builder-layout] > .subgrp > .subTitle{display:none!important}
  #controlPanel.panel.pqNavActive [data-pqv-builder-sizing]:has(>.pqDetailStrip [data-section="Help"][aria-pressed=true]) .foldTab[data-pq-section="Help"]{
    border-color:transparent!important;
  }
  #controlPanel.panel [data-pqv-builder-layout]:has(#cellOx) > .subgrp .subTitle{display:none!important}
  #controlPanel.panel [data-pqv-builder-layout]:has(#cellOx) > .subgrp .subgrp:has(>.subTitle):not(:has(input,select,textarea,button,.small)){display:none!important}
  #controlPanel.panel [data-pqv-builder-layout] .pqvBuilderRow #atomGroupVisibilityBox{
    background:transparent!important;border:0!important;border-radius:0!important;padding:0;width:100%;
  }
  #controlPanel.panel [data-pqv-builder-layout] .pqvBuilderRow #atomGroupVisibilityBox>.subTitle{display:none!important}
  #controlPanel.panel [data-pqv-builder-layout] .pqvBuilderNote{
    font-size:calc(var(--uiFontSize,14px) * 0.92857143);line-height:1.4;color:var(--pqv-ui-muted,#4d465b);flex-basis:100%;
  }
  #controlPanel.panel [data-pqv-builder-layout] .pqvBuilderRow :is(button:not(.helpBtn),select,input:is([type=number],[type=text])){
    max-width:100%;min-height:var(--pqv-inspector-row,36px);border-radius:8px;font-size:calc(var(--uiFontSize,14px) * 0.92857143);
  }
  #controlPanel.panel [data-pqv-builder-layout] .pqvBuilderRow button:not(.helpBtn){
    font-weight:650;padding:6px 8px;line-height:1.25;white-space:normal;
  }
  #controlPanel.panel [data-pqv-builder-layout] .pqvBuilderRow :is(#addAtomBtn,#groupSelectedAtomsBtn,#applyCellBtn,#pqcaOpenmxGenerateBtn){
    background:var(--pqv-ui-soft,#f3ebff)!important;color:var(--pqv-ui-strong,#5b2f98)!important;
    border-color:var(--pqv-ui-line,#dacaed)!important;
  }
  #controlPanel.panel [data-pqv-builder-layout] .pqvBuilderRow :is(#deleteAtomsBtn,#deleteOutsideCellBtn,#deleteBondBtn){
    background:var(--pqv-builder-danger-fill,#fff7fa)!important;color:var(--pqv-builder-danger-ink,#862d45)!important;border-color:var(--pqv-builder-danger-line,#ebc9d4)!important;
  }
  #controlPanel.panel [data-pqv-builder-layout] #pqcaOpenmxConstraintsText{width:100%;min-width:0}
  html[data-pqv-ui-theme=midnight] #controlPanel.panel [data-pqv-builder-layout]{
    --pqv-builder-danger-fill:#30212d;--pqv-builder-danger-ink:#ffb2c7;--pqv-builder-danger-line:#643846;
  }
  /* Field glyphs: flat sections and the original Colorbar, Tensor and Clipping tabs. */
  #controlPanel.pqNavActive .foldTab:has(>[data-pqv-glyph-layout]){box-sizing:border-box;min-width:0;padding:5px}
  #controlPanel.pqNavActive .foldTab.pqNavFlat:has(>[data-pqv-glyph-layout])>summary{display:none!important}
  #controlPanel.pqNavActive .foldTabBody[data-pqv-glyph-layout]{
    display:flex;flex-direction:column;align-items:stretch;gap:0;min-width:0;padding:0;
  }
  #controlPanel [data-pqv-glyph-layout]>.pqDetailStrip{margin-bottom:6px}
  #controlPanel [data-pqv-glyph-layout]>:is(.subgrp,.pqvGlyphGroup){
    box-sizing:border-box;display:flex;flex-direction:column;align-items:stretch;min-width:0;gap:3px;margin:0;
    padding:8px 7px;border:0!important;border-radius:0!important;background:transparent!important;
    border-bottom:1px solid var(--pqv-ui-line,var(--line,#ded7ea))!important;
  }
  #controlPanel [data-pqv-glyph-layout]>.pqvGlyphGroup:last-child{border:0!important}
  #controlPanel [data-pqv-glyph-layout] :is(.subTitle,.pqvGlyphHeading){
    box-sizing:border-box;width:100%;margin:0;padding:0;background:transparent!important;
    color:var(--ink);font-size:calc(var(--uiFontSize,14px) * 1);font-weight:700;line-height:1.35;
  }
  #controlPanel [data-pqv-glyph-layout] :is(.subgrp,.pqvGlyphGroup)>label{
    box-sizing:border-box;min-height:var(--pqv-inspector-row,36px);min-width:0;width:100%;font-size:calc(var(--uiFontSize,14px) * 0.92857143);margin:0!important;
  }
  #controlPanel [data-pqv-glyph-layout] label:has(input[type=checkbox]){display:flex;align-items:center;gap:5px}
  #controlPanel [data-pqv-glyph-layout] label:has(select,input:not([type=checkbox])){
    display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1.35fr);align-items:center;gap:6px;
  }
  #controlPanel [data-pqv-glyph-layout] label>:is(select,input:not([type=checkbox])){
    box-sizing:border-box;width:100%!important;min-width:0!important;max-width:none!important;margin:0!important;
    height:var(--pqv-inspector-row,36px);min-height:var(--pqv-inspector-row,36px);
  }
  #controlPanel [data-pqv-glyph-layout] label[data-pqv-glyph-style=color]{
    grid-template-columns:minmax(0,1fr) 40px minmax(52px,max-content)!important;
  }
  #controlPanel [data-pqv-glyph-layout] label[data-pqv-glyph-style=color]>input[type=color]{
    width:40px!important;border-radius:7px;cursor:pointer;
  }
  #controlPanel [data-pqv-glyph-layout] [data-pqv-glyph-color-code]{
    padding:3px 5px;border:1px solid var(--pqv-ui-line,var(--line,#ded7ea));border-radius:6px;
    color:var(--pqv-ui-muted,#4d465b);font-size:calc(var(--uiFontSize,14px) * 0.78571429);font-variant-numeric:tabular-nums;text-align:center;
  }
  #controlPanel [data-pqv-glyph-layout] label:is([data-pqv-glyph-style=opacity],[data-pqv-glyph-style=scale]){
    grid-template-columns:max-content minmax(0,1fr) 59px!important;
  }
  #controlPanel [data-pqv-glyph-layout] :is(#pqvGlyphOpacityRange,#pqvGlyphScaleRange){
    height:var(--pqv-inspector-row,36px);accent-color:var(--purple);cursor:pointer;
  }
  #controlPanel [data-pqv-glyph-layout] :is(#pqviewerFieldOpacity,#pqviewerFieldScale,#pqviewerFieldStride){
    text-align:right;font-variant-numeric:tabular-nums;padding-inline:4px;
  }
  #controlPanel [data-pqv-glyph-layout] .pqvGlyphScaleQuick{
    display:flex;justify-content:space-between;align-items:center;gap:4px;font-size:calc(var(--uiFontSize,14px) * 0.78571429);color:var(--pqv-ui-muted,#4d465b);
    margin:-2px 0 2px;
  }
  #controlPanel [data-pqv-glyph-layout] .pqvGlyphScaleQuick>button{
    width:auto;min-width:34px;min-height:24px;font-size:calc(var(--uiFontSize,14px) * 0.85714286);padding:2px 6px;
  }
  #controlPanel [data-pqv-glyph-layout] .pqvGlyphStride{
    display:grid;grid-template-columns:minmax(0,1fr) 30px minmax(42px,60px) 30px;align-items:center;gap:4px;
    min-height:var(--pqv-inspector-row,36px);min-width:0;
  }
  #controlPanel [data-pqv-glyph-layout] .pqvGlyphStride:has(>label:is(.pqvPluginUiFiltered,[hidden])){
    display:none!important;
  }
  #controlPanel [data-pqv-glyph-layout] .pqvGlyphStride>label[data-pqv-glyph-style=stride]{display:contents!important}
  #controlPanel [data-pqv-glyph-layout] #pqvGlyphStrideDown{grid-area:1/2}
  #controlPanel [data-pqv-glyph-layout] #pqviewerFieldStride{grid-area:1/3}
  #controlPanel [data-pqv-glyph-layout] #pqvGlyphStrideUp{grid-area:1/4}
  #controlPanel [data-pqv-glyph-layout] .pqvGlyphStride>button{
    box-sizing:border-box;width:30px;min-height:var(--pqv-inspector-row,36px);font-size:calc(var(--uiFontSize,14px) * 1.1428571);padding:0;line-height:1;
  }
  html[data-pqv-density=touch]{
    #controlPanel [data-pqv-glyph-layout] .pqvGlyphStride{grid-template-columns:minmax(0,1fr) 44px minmax(42px,60px) 44px}
    #controlPanel [data-pqv-glyph-layout] .pqvGlyphStride>button{width:44px;min-height:44px}
    #controlPanel [data-pqv-glyph-layout] .pqvGlyphScaleQuick>button{min-width:44px;min-height:44px}
  }
  #controlPanel [data-pqv-glyph-layout] :is(.small,.status){box-sizing:border-box;line-height:1.4;font-size:calc(var(--uiFontSize,14px) * 0.92857143)}
  #controlPanel [data-pqv-glyph-layout] .status{padding:6px;border:1px solid var(--pqv-ui-line,var(--line,#ded7ea));border-radius:6px}
  #controlPanel [data-pqv-glyph-layout] #pqviewerBuildFieldBtn{
    min-height:var(--pqv-inspector-row,36px);align-self:flex-start;max-width:100%;padding:4px 9px;font-size:calc(var(--uiFontSize,14px) * 0.92857143);
  }
  html[data-pqv-density=touch]{
    #controlPanel [data-pqv-glyph-layout] label>:is(select,input:not([type=checkbox])){min-height:44px}
  }
  /* Slice presentation only: original actions and the live bridge keep their nodes. */
  #controlPanel.pqNavActive #pqvSlicePanel:has(>[data-pqv-slice-layout]){box-sizing:border-box;min-width:0;padding:5px}
  #controlPanel.pqNavActive #pqvSlicePanel.pqNavFlat:has(>[data-pqv-slice-layout])>summary{display:none!important}
  #controlPanel.pqNavActive #pqvSlicePanel>[data-pqv-slice-layout]{
    display:flex;flex-direction:column;align-items:stretch;gap:0;min-width:0;padding:0;
  }
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout]>.pqDetailStrip{margin-bottom:6px}
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout]>.subgrp{
    display:grid;grid-template-columns:minmax(0,1fr);gap:6px;align-items:center;box-sizing:border-box;min-width:0;
    margin:0;padding:9px 7px;border:0!important;border-radius:0!important;background:transparent!important;
    border-bottom:1px solid var(--pqv-ui-line,var(--line,#ded7ea))!important;
  }
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout]>.subgrp:last-child{border-bottom:0!important}
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout]>.subgrp> .subTitle{
    grid-column:1/-1;box-sizing:border-box;width:100%;margin:0;padding:0;background:transparent!important;
    font-size:calc(var(--uiFontSize,14px) * 1);font-weight:700;line-height:1.35;
  }
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout]>.subgrp:is(:has(#pqvOpenSliceWindow),:has(#pqvSliceMainSource),[data-linked-slice]){
    grid-template-columns:repeat(2,minmax(0,1fr));
  }
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout]>.subgrp>:is(label,.small,.status,[data-settings]){
    grid-column:1/-1;min-width:0;width:100%;max-width:none;box-sizing:border-box;
  }
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout]>.subgrp>.small{font-size:calc(var(--uiFontSize,14px) * 0.92857143);line-height:1.45;color:var(--pqv-ui-muted,#4d465b)}
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout]>.subgrp>.status{
    padding:6px;border:1px solid var(--pqv-ui-line,var(--line,#ded7ea));border-radius:6px;line-height:1.35;
  }
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout] .subgrp>button{
    font-size:calc(var(--uiFontSize,14px) * 0.92857143);min-height:var(--pqv-inspector-row,35px);min-width:0;width:100%;padding:5px 7px;box-sizing:border-box;text-align:center;
  }
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout] .subgrp>:is(#pqvOpenSliceWindow,[data-dock]):not(:disabled){
    background:var(--pqv-ui-soft,#f0e8fc)!important;color:var(--pqv-ui-ink,#251c3f)!important;font-weight:650;
  }
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout] [data-settings]:not([hidden]){
    margin-top:2px;padding-top:6px;border-top:1px solid var(--pqv-ui-line,var(--line,#ded7ea));
  }
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout] :is(.subgrp,[data-settings],[data-axisbox],[data-pointbox],[data-threebox])>label:has(select,input:not([type=checkbox])){
    display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:5px;align-items:center;
    min-height:var(--pqv-inspector-row,35px);min-width:0;width:100%;margin:0;font-size:calc(var(--uiFontSize,14px) * 0.92857143);
  }
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout] :is(.subgrp,[data-settings])>label:has(input[type=checkbox]){
    display:flex;align-items:center;gap:5px;min-height:var(--pqv-inspector-row,35px);font-size:calc(var(--uiFontSize,14px) * 0.92857143);
  }
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout] label>:is(select,input:not([type=checkbox])){
    box-sizing:border-box;width:100%!important;min-width:0!important;max-width:none!important;margin:0!important;
  }
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout] label:has([data-position]){
    grid-template-columns:max-content minmax(0,1fr) minmax(36px,max-content)!important;
  }
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout] [data-position]{accent-color:var(--purple);height:var(--pqv-inspector-row,35px)}
  #controlPanel #pqvSlicePanel [data-pqv-slice-layout] [data-position-label]{
    padding:2px 4px;border-radius:5px;background:var(--pqv-ui-soft,#f0e8fc);font-variant-numeric:tabular-nums;text-align:right;
  }
  html[data-pqv-density=touch]{
    #controlPanel #pqvSlicePanel [data-pqv-slice-layout] label>:is(select,input:not([type=checkbox])){min-height:44px}
  }
  /* Crop uses the same flat surface without changing slider domains or ownership. */
  #controlPanel.pqNavActive #pqvCropPanel:has(>[data-pqv-crop-layout]){min-width:0;padding:5px}
  #controlPanel.pqNavActive #pqvCropPanel.pqNavFlat:has(>[data-pqv-crop-layout])>summary{display:none!important}
  #controlPanel.pqNavActive #pqvCropPanel>[data-pqv-crop-layout]{display:flex;flex-direction:column;align-items:stretch;gap:0;min-width:0;padding:0}
  #controlPanel #pqvCropPanel [data-pqv-crop-layout]>.subgrp{
    box-sizing:border-box;min-width:0;margin:0;border:0!important;border-radius:0!important;padding:7px 6px;
    background:transparent!important;border-bottom:1px solid var(--pqv-ui-line,var(--line,#ded7ea))!important;
  }
  #controlPanel #pqvCropPanel [data-pqv-crop-layout]>.subgrp:has(>[data-pqv-crop-anchor]):not(:has(>label)){display:none!important}
  #controlPanel #pqvCropPanel [data-pqv-crop-layout]>.subgrp>.subTitle{font-weight:700;font-size:calc(var(--uiFontSize,14px) * 0.92857143)}
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] summary[data-pqv-crop-use]{
    display:flex!important;align-items:center;gap:7px;justify-content:space-between;color:var(--ink)!important;
    background:transparent!important;border:0;font-weight:700;padding-block:4px!important;
  }
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] summary[data-pqv-crop-use]::after{
    content:"Fractional"!important;position:static!important;margin-left:auto;transform:none!important;
    background:#efebfa!important;color:#45376a!important;font:600 11px/1.3 Inter,sans-serif;white-space:nowrap;
    padding:3px 6px;border-radius:8px;display:inline-block!important;width:auto!important;height:auto!important;
  }
  #controlPanel.pqNavActive #pqvCropPanel [data-pqv-crop-layout]>.subgrp:has(#pqvCropUseCommon){
    display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:5px;align-items:center;
  }
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] .subgrp:has(#pqvCropUseCommon) :is(.subTitle,label:has(#pqvCropUseCommon,#pqvCropIsoFillCaps)){
    grid-column:1/-1;
  }
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] .subgrp:has(#pqvCropUseCommon)>.subTitle{
    font-size:0!important;background:transparent!important;padding-inline:0;
  }
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] .subgrp:has(#pqvCropUseCommon)>.subTitle::after{content:"Crop targets";font-size:calc(var(--uiFontSize,14px) * 0.92857143)}
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] .subgrp:has(#pqvCropUseCommon)>label{
    display:grid!important;grid-template-columns:15px minmax(0,1fr);align-items:center;column-gap:4px;min-width:0;margin:0!important;line-height:1.25;
    min-height:26px;font-size:calc(var(--uiFontSize,14px) * 0.92857143);
  }
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] .subgrp:has(#pqvCropUseCommon)>label>input{margin:0!important}
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] details:has(select option[value=world]:checked)>summary[data-pqv-crop-use]::after{content:"World · Å"!important}
  #controlPanel #pqvCropPanel [data-pqv-crop-layout]:has(#pqvCropUseCommon:checked) summary[data-pqv-crop-use]:not([data-pqv-crop-use=Common])::after,
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] details:has(input[id$=UseCommon]:checked)>summary[data-pqv-crop-use]::after{
    content:"Uses Common"!important;
  }
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] details.subgrp>label:not(.pqvCropPair){
    display:flex;align-items:center;gap:6px;min-height:var(--pqv-inspector-row,35px);font-size:calc(var(--uiFontSize,14px) * 0.92857143);
  }
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] details.subgrp>label>select{margin-left:auto;min-width:0}
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair{
    display:grid!important;grid-template-columns:14px 29px minmax(0,1fr) minmax(52px,65px);align-items:center;gap:5px;
    box-sizing:border-box;min-width:0;width:100%!important;max-width:none!important;min-height:var(--pqv-inspector-row,35px);margin:0!important;padding-inline:1px;
    font-size:calc(var(--uiFontSize,14px) * 0.92857143);color:var(--ink);
  }
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] .pqvCropAxisStart{border-top:1px solid var(--pqv-ui-line,var(--line,#ded7ea))}
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] .pqvCropAxis{font-weight:700}
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] .pqvCropBound{white-space:nowrap}
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair>input{
    box-sizing:border-box;min-width:0!important;width:100%!important;max-width:none!important;margin:0!important;min-height:28px;
  }
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair>input[type=range]{height:var(--pqv-inspector-row,35px);accent-color:var(--purple)}
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair>input[type=number]{font-variant-numeric:tabular-nums;padding-inline:5px;text-align:right}
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair>input:focus-visible{outline:2px solid var(--purple);outline-offset:1px}
  #controlPanel #pqvCropPanel [data-pqv-crop-layout] #pqvCropStatus{padding:6px}
  html[data-pqv-density=touch]{
    #controlPanel #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair>input,
    #controlPanel #pqvCropPanel [data-pqv-crop-layout] .subgrp:has(#pqvCropUseCommon)>label{min-height:44px}
  }
  /* Same flat sections as the other inspector panels; no field styling outside Isosurface. */
  #controlPanel.panel.pqIsoFocus.pqIsoInspector .foldTab:has(>.foldTabBody[data-pqv-iso-layout]){
    padding:5px;border:1px solid var(--pqv-ui-line,var(--line,#ded7ea))!important;
    border-radius:9px!important;min-width:0;
  }
  #controlPanel.panel.pqIsoFocus.pqIsoInspector .foldTab.pqNavFlat:has(>.foldTabBody[data-pqv-iso-layout])>summary{display:none!important}
  #controlPanel.panel.pqIsoFocus .foldTabBody[data-pqv-iso-layout]{
    display:flex;flex-direction:column;align-items:stretch;gap:0;padding:0;min-width:0;

  }
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] .pqIsoTabs{margin:0 0 7px}
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] [data-pqv-iso-anchor]{display:none!important}
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] #pqvIsoCbBox{
    border:0!important;border-radius:0!important;padding:0;background:transparent!important;min-width:0;
  }
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] #pqvIsoCbBox>.subTitle{display:none!important}
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] .pqvIsoSection{
    box-sizing:border-box;min-width:0;width:100%;display:flex;flex-direction:column;gap:6px;
    padding:10px 8px;border-bottom:1px solid var(--pqv-ui-line,var(--line,#ded7ea));
  }
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout]>.pqvIsoSection:last-child{border-bottom:0}
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] .pqvIsoCaption{font-size:calc(var(--uiFontSize,14px) * 1);font-weight:700;line-height:1.35}
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] .pqvIsoNote{
    font-size:calc(var(--uiFontSize,14px) * 0.92857143);line-height:1.4;color:var(--pqv-ui-muted,#4d465b);
  }
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] .pqvIsoSection>label{
    display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0;font-size:calc(var(--uiFontSize,14px) * 0.92857143);
  }
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] label[data-pqv-iso-caption]{font-size:0!important}
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] label[data-pqv-iso-caption]::before{
    content:attr(data-pqv-iso-caption);font-size:calc(var(--uiFontSize,14px) * 0.92857143);font-weight:500;line-height:1.3;
    color:var(--pqv-ui-ink,var(--ink,#232033));overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] .pqvIsoSection>label:has(input[type=checkbox]){
    justify-content:flex-start;min-height:26px;
  }
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] .pqvIsoSection label :is(select,input:not([type=checkbox]):not([type=color])){
    width:59%!important;max-width:59%!important;min-width:0!important;height:auto;min-height:var(--pqv-inspector-row,36px);
    box-sizing:border-box;border-radius:8px;font-size:calc(var(--uiFontSize,14px) * 0.92857143);flex:0 1 59%;
  }
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] label[data-pqv-iso-hex]::after{
    content:attr(data-pqv-iso-hex);order:1;margin-left:auto;
    font-size:calc(var(--uiFontSize,14px) * 0.85714286);font-variant-numeric:tabular-nums;color:var(--pqv-ui-muted,#4d465b);
  }
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] label[data-pqv-iso-hex] input[type=color]{
    order:2;flex:0 0 56px;width:56px!important;max-width:56px!important;min-height:var(--pqv-inspector-row,36px);
    box-sizing:border-box;border-radius:7px;padding:3px;
  }
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] .pqvIsoInlineActions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
  #controlPanel.panel.pqIsoFocus.pqIsoInspector .pqvIsoInlineActions :is(#pqviewerBuildIsoBtn,#pqviewerRcpPresetBtn,#pqviewerClearIsoBtn):not([hidden]):not(.pqvPluginUiFiltered){
    display:inline-flex!important;min-height:var(--pqv-inspector-row,36px);align-items:center;
    max-width:100%;border-radius:8px;padding:6px 8px;margin:0;font-size:calc(var(--uiFontSize,14px) * 0.92857143);font-weight:650;
  }
  #controlPanel.panel.pqIsoFocus.pqIsoInspector>.pqIsoActions{display:none!important}
  #controlPanel.panel.pqIsoFocus.pqIsoInspector #pqviewerFeaturesPanel{min-height:0}
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] #pqviewerIsoStatus{
    display:block;padding:7px 9px;line-height:1.4;border-radius:7px;background:var(--pqv-ui-soft,#f0ecf8);
    color:var(--pqv-ui-ink,#453755);font-size:calc(var(--uiFontSize,14px) * 0.92857143);
  }
  #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] #pqviewerBuildIsoBtn{
    background:var(--pqv-ui-soft,#f3ebff)!important;color:var(--pqv-ui-strong,#5b2f98)!important;
    border-color:var(--pqv-ui-line,#dacaed)!important;
  }
  html[data-pqv-density=compact] #controlPanel.panel.pqNavActive :is(#repX,#repY,#repZ,#orbitMaxStep,#orthoScale,#spgArrowLimit,#spgAngleTol,#pqunfoldTopN,#pqunfoldPositionTol,#surfaceOffset){
    width:min(100%,calc(8ch + 1.2em))!important;max-width:100%!important
  }
  html[data-pqv-density=compact] #controlPanel.panel.pqNavActive :is(#spgAnalyzeBtn,#spgExportCellBtn,#buildSupercellBtn,#pqunfoldFindBtn){
    width:fit-content!important;max-width:100%;justify-self:start
  }
  #controlPanel.panel.pqNavActive #pqvSlicePanel [data-pqv-slice-layout]>.subgrp[data-linked-slice]{
    font-size:calc(var(--uiFontSize,14px) * .92857143);
    grid-template-columns:repeat(auto-fit,minmax(min(100%,12em),1fr))!important
  }
  /* Shared single-line metrics for the migrated inspectors, not the navigation or legacy theme. */
  #controlPanel.pqNavActive{
    --pqv-inspector-font:calc(var(--uiFontSize,14px) * .92857143);
    --pqv-inspector-floor:0px;
    --pqv-inspector-row:max(var(--pqv-inspector-floor),calc(var(--uiFontSize,14px) * 2));
  }
  html[data-pqv-density=touch]{
    #controlPanel.pqNavActive{--pqv-inspector-floor:44px}
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-builder-sizing],[data-pqv-file-sizing],[data-pqv-iso-layout],
    [data-pqv-crop-layout],[data-pqv-slice-layout],[data-pqv-glyph-layout])
    :is(select,input:not([type]),input:is([type=number],[type=text],[type=color],[type=range]),button):not(
    .helpBtn,.grpToggle,.pqDetailStrip *,.pqIsoTabs *,.pqvUsageHelp *,summary *){
    box-sizing:border-box;
    font-size:var(--pqv-inspector-font)!important;
    line-height:1.25!important;
    height:auto!important;
    min-height:var(--pqv-inspector-row)!important;
    max-height:none!important;
    padding-block:4px!important;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-builder-sizing],[data-pqv-file-sizing],[data-pqv-iso-layout],
    [data-pqv-crop-layout],[data-pqv-slice-layout],[data-pqv-glyph-layout])
    :is(select,input:not([type]),input:is([type=number],[type=text],[type=color],[type=range])):not(
    .helpBtn,.grpToggle,.pqDetailStrip *,.pqIsoTabs *,.pqvUsageHelp *,summary *){
    height:var(--pqv-inspector-row)!important;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-builder-sizing],[data-pqv-file-sizing],[data-pqv-iso-layout],
    [data-pqv-crop-layout],[data-pqv-slice-layout],[data-pqv-glyph-layout]) label:has(input[type=checkbox]):not(.pqvUsageHelp *){
    min-height:var(--pqv-inspector-row)!important;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-builder-sizing],[data-pqv-file-sizing],[data-pqv-iso-layout],
    [data-pqv-crop-layout],[data-pqv-slice-layout],[data-pqv-glyph-layout]) :is(input[type=range],.pqvGlyphStride>button){
    padding-block:0!important;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-builder-sizing],[data-pqv-file-sizing],[data-pqv-iso-layout],
    [data-pqv-crop-layout],[data-pqv-slice-layout],[data-pqv-glyph-layout]) input[type=number]{
    font-variant-numeric:tabular-nums;
  }
  #controlPanel.panel.pqNavActive [data-pqv-builder-sizing] input.miniNum[type=number]:not(.pqvBuilderAxisRow *){
    width:min(100%,calc(7ch + 18px))!important;
  }
  #controlPanel.panel.pqNavActive [data-pqv-builder-sizing] #builderSymbol{
    width:min(100%,calc(4ch + 14px))!important;
  }
  #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair{
    /* Keep space between the two bounds even as their number inputs grow. */
    font-size:var(--pqv-inspector-font);
    min-height:calc(var(--pqv-inspector-row) + 7px);
    grid-template-columns:max(14px,1.05em) max(29px,2.25em) minmax(0,1fr) minmax(0,var(--pqv-crop-value-width));
  }
  #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair>input[type=range]{
    height:35px!important;
    min-height:35px!important;
  }
  html[data-pqv-density=touch]{
    #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair>input[type=range]{
      height:44px!important;
      min-height:44px!important;
    }
  }
  /* Separate the coordinate selector from the first axis rule. */
  #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] details.subgrp>label:has(>select){
    margin-block-end:8px!important;
  }
  /* Base the switch on inspector width, including the detached panel. */
  #controlPanel.panel.pqNavActive #pqvCropPanel>[data-pqv-crop-layout]{
    container: pqv-crop-range / inline-size;
    min-width:0;
  }
  #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair{
    --pqv-crop-value-width:calc(8ch + 24px);
  }
  @container pqv-crop-range (width < calc(9rem + 64px)){
    #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] details:has(.pqvCropPair){
      display:block;
      box-sizing:border-box;
    }
    #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair{
      grid-template-columns:max(14px,1.05em) minmax(0,1fr) minmax(0,var(--pqv-crop-value-width));
      row-gap:2px;
      padding-block:4px;
    }
    #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] .pqvCropAxis{grid-column:1}
    #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] .pqvCropBound{grid-column:2/-1}
    #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair>input[type=range]{grid-column:1/3}
    #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair>input[type=number]{grid-column:3}
    #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] details:has(.pqvCropPair)>label:has(select){
      flex-wrap:wrap;
      max-width:100%;
    }
    #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] details:has(.pqvCropPair)>label>select{
      width:auto;
      max-width:100%!important;
    }
  }
  /* If the value column would crowd out the rail, stack in keyboard order. */
  @container pqv-crop-range (width < calc(5rem + 72px)){
    #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair>input[type=range]{grid-column:1/-1}
    #controlPanel.panel.pqNavActive #pqvCropPanel [data-pqv-crop-layout] .pqvCropPair>input[type=number]{
      grid-column:1/-1;
      justify-self:end;
      width:min(100%,var(--pqv-crop-value-width))!important;
    }
  }
  #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] label:is([data-pqv-glyph-style=opacity],[data-pqv-glyph-style=scale]){
    font-size:var(--pqv-inspector-font);
    grid-template-columns:max-content minmax(0,1fr) calc(6ch + 16px)!important;
  }
  /* File/Data and Builder: adapt to the inspector, not the viewport. */
  #controlPanel.panel.pqNavActive [data-pqv-file-sizing] {container:pqv-file-content / inline-size;}
  #controlPanel.panel.pqNavActive [data-pqv-builder-sizing] {container:pqv-builder-content / inline-size;}
  @container pqv-file-content (width < calc(9rem + 70px)) {
    #controlPanel.panel.pqNavActive [data-pqv-file-sizing] .subgrp:has(#cifOccMode) {box-sizing:border-box;min-width:0;max-width:100%;}
    #controlPanel.panel.pqNavActive [data-pqv-file-sizing] .subgrp:has(#cifOccMode) :is(.subTitle,label,.small) {min-width:0;max-width:100%;white-space:normal;overflow-wrap:anywhere;}

    #controlPanel.panel.pqNavActive [data-pqv-file-layout] .filePickerItem {grid-template-columns:max-content minmax(0,1fr);row-gap:3px;}
    #controlPanel.panel.pqNavActive [data-pqv-file-layout] .filePickerName {white-space:normal;overflow-wrap:anywhere;overflow:visible;text-overflow:clip;}
    #controlPanel.panel.pqNavActive [data-pqv-file-layout] .filePickerMeta {grid-column:2;justify-self:start;text-align:start;}
    #controlPanel.panel.pqNavActive [data-pqv-file-layout] #fpStatus {overflow-wrap:anywhere;}
    #controlPanel.panel.pqNavActive [data-pqv-file-sizing] label:has(>:is(#cifOccMode,#cifOccThreshold,#cifDisorderMode)) {flex-wrap:wrap;gap:4px 6px;min-width:0;max-width:100%;}
    #controlPanel.panel.pqNavActive [data-pqv-file-sizing] :is(#cifOccMode,#cifOccThreshold,#cifDisorderMode) {min-width:0;max-width:100%;}
  }
  @container pqv-builder-content (width < calc(8rem + 100px)) {
    #controlPanel.panel.pqNavActive [data-pqv-builder-sizing] :is(.subgrp,.foldTabBody,.pqvBuilderSection,.pqvBuilderRow) {box-sizing:border-box;min-width:0;max-width:100%;}
    #controlPanel.panel.pqNavActive [data-pqv-builder-sizing] :is(.subTitle,label,.small) {min-width:0;max-width:100%;white-space:normal;overflow-wrap:anywhere;}
    #controlPanel.panel.pqNavActive [data-pqv-builder-sizing] .subgrp :is(input[type=number], input[type=text], select, button) {min-width:0!important;max-width:100%!important;}
    #controlPanel.panel.pqNavActive [data-pqv-builder-layout] .pqvBuilderAxisRow {grid-template-columns:repeat(auto-fit,minmax(min(100%,6.25rem),1fr));}

    #controlPanel.panel.pqNavActive [data-pqv-builder-layout] .pqvBuilderRow>label {min-width:0;max-width:100%;overflow-wrap:anywhere;}
    #controlPanel.panel.pqNavActive [data-pqv-builder-layout] .pqvBuilderRow:not(.pqvBuilderAxisRow) :is(input[type=number],select) {min-width:0;max-width:100%!important;}
    #controlPanel.panel.pqNavActive [data-pqv-builder-layout] .pqvBuilderRow:not(.pqvBuilderAxisRow) input.miniNum[type=number] {width:min(100%,calc(8ch + 24px))!important;}
    #controlPanel.panel.pqNavActive [data-pqv-builder-layout] .pqvBuilderRow>label:has(>:is(#groupNameInput,#atomGroupSelect)) {width:100%;}
    #controlPanel.panel.pqNavActive [data-pqv-builder-layout] :is(#groupNameInput,#atomGroupSelect) {width:100%!important;min-width:0;max-width:100%!important;}
  }
  @container pqv-builder-content (width < calc(6rem + 65px)) {
    #controlPanel.panel.pqNavActive [data-pqv-builder-layout] .pqvBuilderAxisRow input[type=number] {
      font-size:min(var(--pqv-inspector-font),max(16px,10cqi))!important;
    }
    #controlPanel.panel.pqNavActive [data-pqv-builder-layout] #cellAtomMode {
      font-size:min(var(--pqv-inspector-font),max(16px,8cqi))!important;
    }
  }
  #controlPanel.panel.pqNavActive [data-pqv-builder-layout] .pqvBuilderAxisRow input[type=number] {
    padding-inline:4px;
  }

  /* Keep related Transform fields inline without changing the shared control heights. */
  #controlPanel.panel.pqNavActive [data-pqv-builder-layout] .pqvBuilderRow:has(#dupDx,#rotateAngleDeg)>label {
    display:inline-flex!important;flex:0 0 auto;flex-flow:row nowrap;align-items:center;
    justify-content:flex-start;gap:.3em;width:auto!important;max-width:100%;white-space:nowrap;
  }
  #controlPanel.panel.pqNavActive [data-pqv-builder-layout] .pqvBuilderRow:has(#dupDx) {
    column-gap:.35em;
  }
  #controlPanel.panel.pqNavActive [data-pqv-builder-layout] .pqvBuilderRow:has(#dupDx)>label {
    column-gap:.12em;
  }
  #controlPanel.panel.pqNavActive [data-pqv-builder-layout] .pqvBuilderRow :is(#dupDx,#dupDy,#dupDz) {
    width:3.92em!important;padding-inline:3px;
  }
  #controlPanel.panel.pqNavActive [data-pqv-builder-layout] .pqvBuilderRow #rotateAngleDeg {
    width:calc(8ch + 24px)!important;
  }

  /* Keep the desktop Isosurface layout; reflow its fields when the inspector is narrow for the active text size. */
  #controlPanel.panel.pqIsoFocus.pqIsoInspector .foldTabBody[data-pqv-iso-layout]{
    container:pqv-iso-fields / inline-size;
  }
  @container pqv-iso-fields (width < calc(9rem + 64px)){
    #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] .pqIsoTabs button{
      flex:1 0 max-content;
      white-space:nowrap;
    }
    #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] .pqvIsoSection>label:has(select,input:not([type=checkbox],[type=color])){
      display:flex;
      flex-direction:column;
      align-items:stretch;
      gap:4px;
    }
    #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] .pqvIsoSection>label :is(select,input:not([type=checkbox]):not([type=color])){
      width:100%!important;
      max-width:100%!important;
      flex:none;
    }
    #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] #pqvIsoCbBox .pqvIsoSection>label:not(:has(input[type=checkbox])){
      align-items:stretch;
      flex-wrap:nowrap;
      justify-content:flex-start;
    }
    #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] #pqvIsoCbBox label :is(input:not([type=checkbox]),select){
      width:100%!important;
      max-width:100%!important;
    }
    #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] #pqvIsoCbBox label:has(#pqvIsoCbCmap)::after{
      flex:0 0 13px;
      width:100%;
    }
    #controlPanel.panel.pqNavActive.pqIsoFocus [data-pqv-iso-layout] .pqvIsoSection input[type=number]{
      font-size:min(var(--pqv-inspector-font),max(16px,10.8cqi))!important;
    }
    #controlPanel.panel.pqNavActive.pqIsoFocus [data-pqv-iso-layout] .pqvIsoSection select{
      font-size:min(var(--pqv-inspector-font),max(16px,8.5cqi))!important;
    }
    #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] .pqvIsoSection>label[data-pqv-iso-hex]{
      display:grid;
      grid-template-columns:minmax(0,1fr) auto;
      align-items:center;
      gap:4px 8px;
    }
    #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] label[data-pqv-iso-hex]::before{
      grid-column:1 / -1;
    }
    #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] label[data-pqv-iso-hex]::after{
      grid-column:1;
      margin-left:0;
    }
    #controlPanel.panel.pqIsoFocus [data-pqv-iso-layout] label[data-pqv-iso-hex] input[type=color]{
      grid-column:2;
      min-width:44px;
    }
  }

  /* Keep glyph settings within the inspector and reserve space for native number steppers. */
  #controlPanel.panel.pqNavActive [data-pqv-glyph-layout]{
    container:pqv-glyph-content / inline-size;
    --pqv-glyph-step-size:30px;
  }
  html[data-pqv-density=touch]{
    #controlPanel.panel.pqNavActive [data-pqv-glyph-layout]{--pqv-glyph-step-size:44px}
  }
  #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] label:is([data-pqv-glyph-style=opacity],[data-pqv-glyph-style=scale]){
    grid-template-columns:max-content minmax(0,1fr) minmax(0,calc(8ch + 23px))!important;
  }
  #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] .pqvGlyphStride{
    font-size:var(--pqv-inspector-font);
    grid-template-columns:minmax(0,1fr) var(--pqv-glyph-step-size) minmax(0,calc(5ch + 22px)) var(--pqv-glyph-step-size);
  }
  #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] :is(.small,.status){overflow-wrap:anywhere}
  @container pqv-glyph-content (width < calc(9rem + 64px)){
    #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] label:has(>select,>input:not([type=checkbox])):not([data-pqv-glyph-style]){
      grid-template-columns:minmax(0,1fr);
      row-gap:3px;
      padding-block:3px;
    }
    #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] label[data-pqv-glyph-style=mode]{
      grid-template-columns:minmax(0,1fr);
      row-gap:3px;
      padding-block:3px;
    }
    #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] label:is([data-pqv-glyph-style=opacity],[data-pqv-glyph-style=scale]){
      grid-template-columns:minmax(0,1fr) minmax(0,calc(8ch + 23px))!important;
      row-gap:3px;
      padding-block:3px;
    }
    #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] :is(#pqvGlyphScaleRange,#pqvGlyphOpacityRange){grid-area:2/1}
    #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] :is(#pqviewerFieldScale,#pqviewerFieldOpacity){grid-area:2/2}
    #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] .pqvGlyphStride{
      grid-template-columns:var(--pqv-glyph-step-size) minmax(0,1fr) var(--pqv-glyph-step-size);
      align-items:end;
    }
    #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] .pqvGlyphStride>label[data-pqv-glyph-style=stride]{
      display:flex!important;
      grid-area:1/2;
      flex-direction:column;
      align-items:stretch;
      justify-content:end;
      text-align:center;
      gap:3px;
      min-width:0;
    }
    #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] #pqvGlyphStrideDown{grid-area:1/1}
    #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] #pqvGlyphStrideUp{grid-area:1/3}
  }
  @container pqv-glyph-content (width < calc(5rem + 72px)){
    #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] :is(#pqviewerFieldRepresentation,#pqviewerFieldColorMode){
      font-size:min(var(--pqv-inspector-font),calc(var(--uiFontSize,14px) * .71428571))!important;
    }
    #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] label:is([data-pqv-glyph-style=opacity],[data-pqv-glyph-style=scale]){
      grid-template-columns:minmax(0,1fr)!important;
    }
    #controlPanel.panel.pqNavActive [data-pqv-glyph-layout] :is(#pqviewerFieldScale,#pqviewerFieldOpacity){
      grid-area:3/1;
      width:min(100%,calc(8ch + 23px))!important;
      justify-self:end;
    }
  }
  /* Linked Slice fields share a consistent row rhythm; let full coordinate vectors use the narrow row. */
  #controlPanel.panel.pqNavActive #pqvSlicePanel>[data-pqv-slice-layout]{
    container:pqv-slice-content / inline-size;
  }
  #controlPanel.panel.pqNavActive #pqvSlicePanel [data-pqv-slice-layout] [data-settings]:not([hidden]){
    display:grid!important;
    grid-template-columns:minmax(0,1fr);
    row-gap:5px;
    padding-block-start:8px;
  }
  #controlPanel.panel.pqNavActive #pqvSlicePanel [data-pqv-slice-layout] :is([data-axisbox],[data-pointbox],[data-threebox]):not([hidden]){
    display:grid;
    grid-template-columns:minmax(0,1fr);
    row-gap:5px;
  }
  #controlPanel.panel.pqNavActive #pqvSlicePanel [data-pqv-slice-layout] :is(.status,.small){overflow-wrap:anywhere}
  @container pqv-slice-content (width < calc(9rem + 64px)){
    #controlPanel.panel.pqNavActive #pqvSlicePanel [data-pqv-slice-layout] :is(.subgrp,[data-settings],[data-axisbox],[data-pointbox],[data-threebox])>label:has(>select,>input:not([type=checkbox])):not(:has([data-position])){
      grid-template-columns:minmax(0,1fr);
      row-gap:3px;
      padding-block:3px;
    }
    #controlPanel.panel.pqNavActive #pqvSlicePanel [data-pqv-slice-layout] label:has([data-position]){
      grid-template-columns:minmax(0,1fr) minmax(36px,max-content)!important;
      row-gap:3px;
    }
    #controlPanel.panel.pqNavActive #pqvSlicePanel [data-pqv-slice-layout] [data-position]{grid-area:2/1}
    #controlPanel.panel.pqNavActive #pqvSlicePanel [data-pqv-slice-layout] [data-position-label]{grid-area:2/2}
    #controlPanel.panel.pqNavActive #pqvSlicePanel [data-pqv-slice-layout] [data-linked-slice]>button{
      grid-column:1/-1;
      white-space:normal;
    }
  }
  @container pqv-slice-content (width < calc(5rem + 72px)){
    #controlPanel.panel.pqNavActive #pqvSlicePanel [data-pqv-slice-layout] :is([data-geometry],[data-mode]){
      font-size:min(var(--pqv-inspector-font),calc(var(--uiFontSize,14px) * .71428571))!important;
    }
  }

  /* Field Source: the real connection diagnostics and loader share one inspector surface. */
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"] {
    border:0!important; border-radius:0!important; background:transparent!important;
    box-shadow:none; min-width:0; width:100%; margin:0; padding:0;
  }
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"]:has(#pqviewerFeaturesStatus) {
    border-bottom:1px solid var(--pqv-ui-line,var(--line,#ded7ea))!important;
  }
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"] > summary {
    display:block; padding:8px 8px 0; color:var(--pqv-ui-ink,var(--ink));
    font-weight:700; line-height:1.35; border:0; background:transparent!important;
  }
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"] > .foldTabBody {
    display:flex; flex-wrap:wrap; align-items:center; gap:6px;
    padding:7px 8px 10px; min-width:0;
  }
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"]
    :is(#pqviewerFeaturesStatus,#pqviewerFeaturesLoadStatus,.foldTabBody > .small) {
    flex:1 0 100%; min-width:0; max-width:100%; overflow-wrap:anywhere; box-sizing:border-box;
  }
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"]
    :is(.foldTabBody > label,.foldTabBody > button,.foldTabBody > .status) {
    max-width:100%; min-width:0; box-sizing:border-box; white-space:normal;
  }
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"] .foldTabBody > label {
    min-height:var(--pqv-inspector-row,28px); gap:6px; align-items:center;
  }



  /* Objects: retain the original inputs, table semantics and command wiring. */
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel {
    --obj-row:max(26px,2.15em);
    --obj-check:34px;
    --obj-select:48px;
    --obj-gap:6px;
    container:pqv-object-inspector / inline-size;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel :is(button,select,input:not([type=checkbox])):not([type=file]) {
    min-height:var(--obj-row);box-sizing:border-box;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .subgrp[data-pq-section="Add"] {
    display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--obj-gap);
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .subgrp[data-pq-section="Add"]>.subTitle {grid-column:1/-1}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .subgrp[data-pq-section="Add"]> :is(select,button) {
    min-width:0!important;max-width:100%;width:100%!important;white-space:normal;margin:0;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel #pqcaObjDuplicate {margin-block-start:5px}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel #pqcaObjDelete {margin-block-start:5px}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel #pqcaObjectList {
    display:block;max-width:100%;min-width:0;overflow-x:auto;overscroll-behavior-inline:contain;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjectTable {
    min-width:calc(2 * var(--obj-check) + var(--obj-select) + 346px);table-layout:fixed;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjectTable :is(.pqcaColView,.pqcaColLock) {width:var(--obj-check)}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjectTable .pqcaColSelect {width:var(--obj-select)}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjectTable .pqcaColName {width:124px}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjectTable .pqcaColColor {width:58px}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjectTable .pqcaColOpacity {width:164px}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjName {min-width:0!important;width:100%!important}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjColor {width:33px!important;max-width:100%;padding:4px!important;border-radius:6px}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjOpacity {display:block!important;text-align:right;font-variant-numeric:tabular-nums}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaOpacityCell {grid-template-columns:minmax(0,1fr) 4em}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjOpacityRange {min-width:0!important;accent-color:var(--purple)}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel :is(.subgrp[data-pq-section="JSON"],.pqcaPhase5History) {
    display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--obj-gap);
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel :is(.subgrp[data-pq-section="JSON"],.pqcaPhase5History)>:is(.subTitle,.status) {
    grid-column:1/-1;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel :is(.subgrp[data-pq-section="JSON"],.pqcaPhase5History)>button {
    width:100%;min-width:0;max-width:100%;white-space:normal;margin:0;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel #pqcaObjTransformEditor {
    min-width:0;row-gap:6px;
  }
   #pqcaObjectsPanel .pqObjScalar,#pqcaObjectsPanel .pqObjPreset {
     display:grid;grid-template-columns:minmax(5.05em,max-content) minmax(0,1fr) minmax(0,5.25ch);
     flex:1 0 100%;width:100%;gap:.45em;min-width:0;align-items:center;
   }
   #pqcaObjectsPanel .pqObjPreset {grid-template-columns:minmax(5.05em,max-content) minmax(0,1fr)}
   #pqcaObjectsPanel .pqObjScalar>label,#pqcaObjectsPanel .pqObjPreset>label {margin:0!important;font-weight:600}
   #pqcaObjectsPanel .pqObjScalar>input,#pqcaObjectsPanel .pqObjPreset>select {
     min-width:0!important;max-width:100%;width:100%!important;margin:0!important;box-sizing:border-box;
   }
   #pqcaObjectsPanel .pqObjScalar>input[type=number] {appearance:textfield;text-align:right;font-variant-numeric:tabular-nums;padding-inline:.2em}
   #pqcaObjectsPanel .pqObjScalar>input[type=number]::-webkit-inner-spin-button {appearance:none}
   #pqcaObjectsPanel .pqObjScalar>input[type=range] {accent-color:var(--purple)}
   #pqcaObjectsPanel .pqObjMaterial {flex:1 0 100%;min-width:0;width:100%;display:grid;gap:.45em;box-sizing:border-box}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqObjEditorName {
    display:block!important;flex:1 0 100%;min-width:0;overflow-wrap:anywhere;color:var(--pqv-ui-muted,var(--ink));
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqObjTriplet {
    display:grid!important;grid-template-columns:4.45em repeat(3,minmax(0,1fr));gap:4px;
    flex:1 0 100%;box-sizing:border-box;width:100%;min-width:0;align-items:center;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqObjTripletName {display:block!important;font-weight:600}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqObjTriplet .pqObjLegacyAxis {display:none!important}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqObjTriplet .pqObjAxis {
    display:inline!important;font-size:.9em;color:var(--pqv-ui-muted,var(--ink));
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqObjTriplet>label {
    display:grid;grid-template-columns:max-content minmax(0,1fr);gap:2px;align-items:center;min-width:0;margin:0!important;
    border:1px solid var(--pqv-ui-line,var(--line));background:var(--pqv-ui-input,var(--pqv-ui-bg));border-radius:6px;padding-inline:5px;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqObjTriplet>label>input[type=number] {
    appearance:textfield;-moz-appearance:textfield;width:100%!important;min-width:0!important;max-width:100%!important;
    margin:0!important;padding:0 1px;border:0!important;background:transparent!important;text-align:right;font-variant-numeric:tabular-nums;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqObjTriplet>label>input::-webkit-inner-spin-button,
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqObjTriplet>label>input::-webkit-outer-spin-button {
    -webkit-appearance:none;margin:0;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel :is(#pqcaObjTransformEditor,.pqcaPhase3Geometry,.pqcaPhase4Geometry)>label {
    max-width:100%;min-width:0;align-items:center;gap:5px;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel :is(.pqcaPhase3Geometry,.pqcaPhase4Geometry) {
    flex:1 0 100%;max-width:100%;min-width:0;width:100%;box-sizing:border-box;
    border:0!important;border-top:1px solid var(--pqv-ui-line,var(--line))!important;border-radius:0!important;padding:9px 0 0;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaPhase3Geometry:has(#p3w) {
    display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 8px;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaPhase3Geometry:has(#p3w)>:is(.subTitle,#p3apply) {grid-column:1/-1}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaPhase3Geometry:has(#p3w)>.subTitle {background:transparent!important}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaPhase3Geometry:has(#p3w)>#p3apply {justify-self:start}
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaPhase3Geometry:has(#p3w)>label:has(>input[type=number]) {
    display:grid;grid-template-columns:minmax(0,1fr) minmax(0,7ch);align-items:center;gap:3px;width:100%;margin:0!important;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaPhase3Geometry:has(#p3w)>label>input[type=number] {
    width:100%!important;min-width:0!important;max-width:100%!important;text-align:right;font-variant-numeric:tabular-nums;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel :is(#pqcaObjAdd,#pqcaApplyTransform,#p3apply):enabled {
    background:var(--pqv-ui-soft,#f3ebff)!important;color:var(--pqv-ui-strong,#5b2f98)!important;
  }
  @container pqv-object-inspector (width < 295px) {
    #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqObjTriplet {
      grid-template-columns:repeat(3,minmax(0,1fr));row-gap:2px;
    }
    #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqObjTripletName {grid-column:1/-1}
    #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjectTable {
      min-width:calc(2 * var(--obj-check) + var(--obj-select) + 316px);
    }
    #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjectTable .pqcaColName {width:94px}
  }
  html[data-pqv-density=touch]{
    #controlPanel.panel.pqNavActive #pqcaObjectsPanel {--obj-row:44px;--obj-check:44px;--obj-select:44px}
    #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjectTable td {height:46px;padding:1px 0}
    #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjSelect {width:100%;min-height:44px;margin:0}
    #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjectTable input[type=checkbox] {
      appearance:none;-webkit-appearance:none;display:grid;place-items:center;width:44px;height:44px;
      border:0!important;background:transparent!important;box-shadow:none;cursor:pointer;
    }
    #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjectTable input[type=checkbox]::before {
      content:"";width:17px;height:17px;border:1px solid var(--pqv-ui-line,var(--line));border-radius:4px;
      background:var(--pqv-ui-input,var(--pqv-ui-bg,#fff));grid-area:1/1;
    }
    #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjectTable input[type=checkbox]:checked::before {
      background:var(--pqv-ui-accent,var(--purple));border-color:var(--pqv-ui-accent,var(--purple));
    }
    #controlPanel.panel.pqNavActive #pqcaObjectsPanel .pqcaObjectTable input[type=checkbox]:checked::after {
      content:"";width:5px;height:9px;grid-area:1/1;transform:translateY(-1px) rotate(45deg);
      border:solid white;border-width:0 2px 2px 0;
    }
  }

  /* Lagrange and Bader: size by the inspector, not by the viewport. */
  [data-pqv-analysis-ui] {
    --lb-row:max(26px,2.15em);
    --lb-gap:5px;
  }
  [data-pqv-analysis-ui] [data-lb-slot] {display:none!important}
  [data-pqv-analysis-ui] :is(.lb-section,.lb-paired,.lb-fold-body) {
    display:grid;flex:1 0 100%;width:100%;min-width:0;box-sizing:border-box;gap:var(--lb-gap);
  }
  [data-pqv-analysis-ui] .lb-section {padding-block:3px 7px}
  #controlPanel.panel.pqNavActive [data-pqv-analysis-ui] > .foldTabBody > .subgrp > .subTitle {display:none!important}
  [data-pqv-analysis-ui] .lb-heading {
    font-size:inherit;line-height:1.35;margin:1px 0 3px;color:var(--pqv-ui-ink,var(--ink));
  }
  [data-pqv-analysis-ui] :is(.lb-section,.lb-fold-body,.lb-opacity,.lb-paired)>label {
    width:100%;max-width:100%;min-width:0;min-height:var(--lb-row);margin:0!important;
    box-sizing:border-box;align-items:center;gap:6px;overflow-wrap:anywhere;
  }
  [data-pqv-analysis-ui] :is(.lb-section,.lb-fold-body,.lb-opacity,.lb-paired)>label:has(>select,>input:not([type=checkbox])) {
    display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,min(54%,15em));column-gap:8px;
  }
  [data-pqv-analysis-ui] :is(.lb-section,.lb-fold-body,.lb-opacity,.lb-paired)>label:has(>input[type=number],>input[type=color]) {
    grid-template-columns:minmax(0,1fr) minmax(0,8ch);
  }
  [data-pqv-analysis-ui] :is(.lb-section,.lb-fold-body,.lb-opacity,.lb-paired)>label>:is(select,input:not([type=checkbox])) {
    box-sizing:border-box!important;width:100%!important;max-width:100%!important;min-width:0!important;min-height:var(--lb-row);
  }
  [data-pqv-analysis-ui] :is(.lb-section,.lb-fold-body)>label:has(>input[type=checkbox]) {display:flex;flex-direction:row}
  [data-pqv-analysis-ui] :is(.lb-section,.lb-fold-body)>label>input[type=color] {width:3.3em!important;justify-self:end;padding:3px!important}
  [data-pqv-analysis-ui] .lb-actions {
    display:flex; flex:1 0 100%;flex-wrap:wrap;width:100%;max-width:100%;min-width:0;gap:5px;
  }
  [data-pqv-analysis-ui] .lb-actions>button {min-height:var(--lb-row);max-width:100%;white-space:normal}
  [data-pqv-analysis-ui] .lb-fold {
    flex:1 0 100%;width:100%;max-width:100%;min-width:0;box-sizing:border-box;border:1px solid var(--pqv-ui-line,var(--line));
    border-radius:6px;background:transparent;
  }
  [data-pqv-analysis-ui] .lb-fold>summary {
    min-height:var(--lb-row);box-sizing:border-box;line-height:1.35;padding:5px 8px;cursor:pointer;
    overflow-wrap:anywhere;background:transparent;color:var(--pqv-ui-muted,var(--ink));
  }
  [data-pqv-analysis-ui] .lb-fold-body {padding:5px 8px 8px}
  [data-pqv-analysis-ui] .lb-fold:not([open])>.lb-fold-body {display:none!important}
  [data-pqv-analysis-ui] .lb-paired {grid-template-columns:repeat(2,minmax(0,1fr));column-gap:10px}
  [data-pqv-analysis-ui] .lb-paired>label:has(>input[type=number],>select) {
    grid-template-columns:minmax(0,1fr) minmax(0,6.8ch);
  }
  @container pqv-analysis-content (width < 305px) {
    [data-pqv-analysis-ui] .lb-paired {grid-template-columns:minmax(0,1fr)}
  }
  @container pqv-analysis-content (width >= 305px) {
    [data-pqv-analysis-ui] .lb-paired>label:has(>:is(#lagrangeStep,#lagrangeAtomCaptureRadius)) {
      grid-template-columns:minmax(0,1fr) minmax(0,9.2ch);
    }
  }
  [data-pqv-analysis-ui] .lb-axes {
    display:grid;grid-template-columns:minmax(0,1fr) repeat(3,minmax(0,2.9em));gap:4px;align-items:center;
    min-width:0;min-height:var(--lb-row);
  }
  [data-pqv-analysis-ui] .lb-axes>label {display:flex;align-items:center;justify-content:center;gap:2px;padding-inline:1px;min-height:var(--lb-row);min-width:0!important;max-width:100%!important;box-sizing:border-box;margin:0!important}
  [data-pqv-analysis-ui] .lb-axes>label input {flex:0 0 auto;margin-inline:0}
  [data-pqv-analysis-ui] .lb-marker {
    display:grid;grid-template-columns:var(--lb-row) var(--lb-row) minmax(0,1fr);column-gap:5px;align-items:stretch;
    border-bottom:1px solid var(--pqv-ui-line,var(--line));min-width:0;min-height:var(--lb-row);
  }
  [data-pqv-analysis-ui] .lb-marker>label:has(input[type=checkbox]) {display:contents!important}
  [data-pqv-analysis-ui] .lb-marker input[type=checkbox] {grid-column:1;grid-row:1;align-self:center;justify-self:center;margin:0!important;cursor:pointer}
  [data-pqv-analysis-ui] .lb-marker [data-lb-caption] {
    display:flex;grid-column:3;grid-row:1;align-items:center;min-height:var(--lb-row);min-width:0;overflow-wrap:anywhere;cursor:pointer;
  }
  [data-pqv-analysis-ui] .lb-marker {column-gap:7px}
  [data-pqv-analysis-ui] .lb-marker>label[data-lb-color=marker] {
    grid-column:2;grid-row:1;display:grid!important;grid-template-columns:minmax(0,1fr);
    align-items:center;min-width:0;min-height:var(--lb-row);font-size:0!important;
    margin:0!important;padding:0!important;cursor:pointer;
  }
  #controlPanel [data-pqv-analysis-ui] .lb-section>label[data-lb-color=caption] {
    display:grid!important;grid-template-columns:max-content var(--lb-row)!important;
    justify-content:start;align-items:center;column-gap:7px;
  }
  [data-pqv-analysis-ui] [data-lb-color] .lb-color-chip,
  #controlPanel [data-pqv-analysis-ui] [data-lb-color]>input[type=color] {
    grid-column:1;grid-row:1;box-sizing:border-box;
  }
  [data-pqv-analysis-ui] [data-lb-color=caption]>.lb-color-chip,
  #controlPanel [data-pqv-analysis-ui] [data-lb-color=caption]>input[type=color] {grid-column:2}
  [data-pqv-analysis-ui] [data-lb-color=caption]>[data-lb-caption] {grid-column:1;grid-row:1}
  #controlPanel [data-pqv-analysis-ui] [data-lb-color]>input[type=color] {
    width:100%!important;max-width:100%!important;height:var(--lb-row)!important;
    min-height:var(--lb-row)!important;padding:0!important;margin:0!important;cursor:pointer;
    opacity:0;z-index:1;
  }
  [data-pqv-analysis-ui] [data-lb-color] .lb-color-chip {
    display:block;justify-self:end;align-self:center;pointer-events:none;
    width:19px;height:19px;border:1px solid rgba(46,35,56,.25);border-radius:5px;
  }
  [data-pqv-analysis-ui] [data-lb-color=caption]>.lb-color-chip {justify-self:start}
  [data-pqv-analysis-ui] [data-lb-color]:has(>input:focus-visible) .lb-color-chip {outline:2px solid var(--purple);outline-offset:2px}
  [data-pqv-analysis-ui] .lb-color-chip.lb-disabled {opacity:.5}
  [data-pqv-analysis-ui] .lb-opacity {
    display:grid;grid-template-columns:max-content minmax(0,1fr) minmax(0,8ch);
    gap:7px;align-items:center;min-width:0;
  }
  #controlPanel [data-pqv-analysis-ui] .lb-opacity>label:has(>#lagrangeOpacity) {display:contents!important}
  [data-pqv-analysis-ui] .lb-opacity [data-lb-caption] {grid-column:1;grid-row:1}
  #controlPanel [data-pqv-analysis-ui] .lb-opacity .lb-opacity-range {
    grid-column:2;grid-row:1;width:100%!important;min-width:0!important;
    height:var(--lb-row);box-sizing:border-box;margin:0;padding:0;border:0;border-radius:5px;
    appearance:none;-webkit-appearance:none;background:transparent;box-shadow:none;cursor:pointer;
    --lb-fill:0%;--lb-accent:var(--pqv-ui-accent,var(--purple,#7332ce));
    --lb-track:var(--pqv-ui-line,var(--line,#ded4e9));
  }
  [data-pqv-analysis-ui] .lb-opacity-range::-webkit-slider-runnable-track {
    height:4px;border-radius:3px;background:linear-gradient(to right,var(--lb-accent) var(--lb-fill),var(--lb-track) var(--lb-fill));
  }
  [data-pqv-analysis-ui] .lb-opacity-range::-webkit-slider-thumb {
    -webkit-appearance:none;appearance:none;margin-top:-5px;width:14px;height:14px;border-radius:50%;
    background:var(--lb-accent);border:0;
  }
  [data-pqv-analysis-ui] .lb-opacity-range::-moz-range-track {height:4px;border-radius:3px;background:var(--lb-track)}
  [data-pqv-analysis-ui] .lb-opacity-range::-moz-range-progress {height:4px;border-radius:3px;background:var(--lb-accent)}
  [data-pqv-analysis-ui] .lb-opacity-range::-moz-range-thumb {width:14px;height:14px;border-radius:50%;background:var(--lb-accent);border:0}
  [data-pqv-analysis-ui] .lb-opacity #lagrangeOpacity {grid-column:3;grid-row:1;text-align:right;font-variant-numeric:tabular-nums}
  @container pqv-analysis-content (width < 275px) {
    [data-pqv-analysis-ui] .lb-opacity {grid-template-columns:minmax(0,1fr) minmax(0,8ch);row-gap:3px}
    [data-pqv-analysis-ui] .lb-opacity [data-lb-caption] {grid-column:1/-1}
    #controlPanel [data-pqv-analysis-ui] .lb-opacity .lb-opacity-range {grid-column:1;grid-row:2}
    [data-pqv-analysis-ui] .lb-opacity #lagrangeOpacity {grid-column:2;grid-row:2}
  }
  [data-pqv-analysis-ui] :is(.lb-shared,.lb-note) {margin:0;line-height:1.4;min-width:0;overflow-wrap:anywhere}
  [data-pqv-analysis-ui] .lb-shared {padding:5px 7px;border:1px solid var(--pqv-ui-line,var(--line));border-radius:5px}
  [data-pqv-analysis-ui] .lb-note {color:var(--pqv-ui-muted,var(--ink));font-size:.92em}
  [data-pqv-analysis-ui] div:has(>table) {min-width:0;max-width:100%;overflow-x:auto}
  html[data-pqv-density=touch]{
    [data-pqv-analysis-ui] {--lb-row:44px}
    [data-pqv-analysis-ui] .lb-marker input[type=checkbox] {width:20px;height:20px}
    [data-pqv-analysis-ui] .lb-axes {grid-template-columns:minmax(0,1fr) repeat(3,minmax(0,2.9em))}
    [data-pqv-analysis-ui] .pqDetailStrip button {min-height:44px}
  }

  /* Analysis inspectors: retain each existing section, and surface actions and results distinctly. */
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody {
    display:flex; flex-direction:column; align-items:stretch; flex-wrap:nowrap;
    gap:0; padding:0; min-width:0; box-sizing:border-box; container:pqv-analysis-content / inline-size;
  }
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody > .subgrp {
    box-sizing:border-box; flex:0 0 auto!important; width:100%; min-width:0; max-width:100%;
    margin:0; padding:9px 8px; gap:6px 8px; border:0!important; border-radius:0!important;
    border-bottom:1px solid var(--pqv-ui-line,var(--line,#ded7ea))!important;
    background:transparent!important; box-shadow:none;
  }
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody > .subgrp > .subTitle {
    flex:1 0 100%; width:100%; box-sizing:border-box; padding:0; margin:0 0 2px;
    background:transparent!important; color:var(--pqv-ui-ink,var(--ink)); font-weight:700; line-height:1.35;
  }
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody > .subgrp > label {
    margin:0!important; min-width:0; max-width:100%; min-height:var(--pqv-inspector-row,28px);
    column-gap:6px; align-items:center; overflow-wrap:anywhere; box-sizing:border-box;
  }
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody > .subgrp > label:has(>select,>input[type=text]) {
    flex:1 1 100%; display:flex; flex-wrap:wrap; align-items:center; column-gap:8px;
  }
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody > .subgrp > label > :is(select,input[type=text]) {
    min-width:0!important; max-width:100%!important;
  }
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody > .subgrp
    :is(input[type=number],input[type=text],input[type=color],select,button),
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"] .foldTabBody > button {
    min-height:var(--pqv-inspector-row,28px); max-width:100%; box-sizing:border-box;
  }
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody > .subgrp
    input[type=number] {
    width:min(100%,calc(7ch + 22px))!important; min-width:0!important; font-variant-numeric:tabular-nums;
  }
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody > .subgrp > :is(.small,.status) {
    box-sizing:border-box; max-width:100%; min-width:0; overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody > .subgrp > div:has(>table),
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody > .subgrp > canvas {
    min-width:0; max-width:100%; box-sizing:border-box;
  }
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody > #lagrangeStatus {
    margin:7px 8px 8px; min-width:0; align-self:stretch; overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat :is(
    #buildLagrangeSurfaceBtn,#findLagrangePointsBtn,#integrateLagrangePairSurfaceBtn,#baderCalculate,
    #baderSlice,#baderCPFind,#baderLPCompare,#baderIntegrate,#baderSurfaceIntegrate):enabled,
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"] :is(#pqvSourceOpenStructure,#pqviewerFeaturesOpenBtn):enabled {
    background:var(--pqv-ui-soft,#f3ebff)!important; color:var(--pqv-ui-strong,#5b2f98)!important;
    border-color:var(--pqv-ui-line,#dacaed)!important;
  }
  @container pqv-analysis-content (width < 235px) {
    #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody > .subgrp > label:has(>select,>input[type=text]) {
      display:flex; flex-direction:column; align-items:stretch; row-gap:3px;
    }
  }
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"]
    .foldTabBody > .status:has(>:is(#pqviewerFeaturesAtomCount,#pqviewerFeaturesDisplayAtomCount,#pqviewerFeaturesVolumeCount,#pqviewerFeaturesFieldCount)) {
    flex:1 1 calc(50% - 6px); background:transparent!important; border:0!important;
    padding:2px 0; min-width:min(100%,100px);
  }
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"] .foldTabBody > .subgrp {
    box-sizing:border-box; flex:1 0 100%; width:100%; min-width:0; max-width:100%;
    border:0!important; border-top:1px solid var(--pqv-ui-line,var(--line,#ded7ea))!important;
    border-radius:0!important; background:transparent!important; padding:8px 0 0;
  }
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"] .subgrp > .subTitle {
    background:transparent!important; padding:0; font-weight:700;
  }
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat:has(> .foldTabBody > .pqDetailStrip:not([hidden])) > summary {
    display:none!important;
  }
  #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody > .subgrp
    > label:has(>input[type=number],>input[type=color]) {
    flex:1 1 calc(50% - 5px); display:flex; justify-content:space-between; padding-inline:0;
  }
  @container pqv-analysis-content (width < 285px) {
    #controlPanel.panel.pqNavActive #baderAnalysisTab.pqNavFlat > .foldTabBody > .pqDetailStrip:not([hidden]) {
      display:grid;grid-template-columns:minmax(0,1.08fr) repeat(2,minmax(0,1.01fr)) minmax(0,.9fr);gap:3px;
    }
    #controlPanel.panel.pqNavActive #baderAnalysisTab.pqNavFlat > .foldTabBody > .pqDetailStrip:not([hidden]) > button {
      min-width:0;width:100%;padding-inline:2px!important;white-space:normal;overflow-wrap:anywhere;
    }
    #controlPanel.panel.pqNavActive :is(#lagrangeSurfaceTab,#baderAnalysisTab).pqNavFlat > .foldTabBody > .subgrp
      > label:has(>input[type=number],>input[type=color]) {
      flex-basis:100%;
    }
  }
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"]:has(#pqviewerFeaturesStatus) > summary,
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"]:has(#pqviewerFeaturesStatus) .foldTabBody > .status {
    color:var(--pqv-ui-muted,#4d465b); font-size:calc(var(--uiFontSize,14px) * 0.85714286);
  }
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"]:has(#pqviewerFeaturesOpenBtn) > summary {
    font-size:calc(var(--uiFontSize,14px) * 1); font-weight:750;
  }
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel > .grid > details.pqNavFlat[data-pq-section="Source"] :is(#pqvSourceOpenStructure,#pqviewerFeaturesOpenBtn) {
    min-width:5.3em; min-height:var(--pqv-inspector-row,28px);
    padding-inline:11px; font-weight:650;
  }
  html[data-pqv-density=touch]{
    #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel :is(#pqvSourceOpenStructure,#pqviewerFeaturesOpenBtn) {
      min-height:44px;
    }
  }
  #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel :is(
    details.pqNavFlat[data-pq-section="Source"] #pqviewerFeaturesClearDataBtn,
    #lagrangeSurfaceTab.pqNavFlat :is(#clearLagrangeSurfaceBtn,#clearLagrangePointsBtn),
    #baderAnalysisTab.pqNavFlat :is(#baderClear,#baderCPClear)):enabled {
    color:#862d45!important; border-color:#ebc9d4!important; background:#fff7fa!important;
  }
  html[data-pqv-ui-theme=midnight] #controlPanel.panel.pqNavActive #pqviewerFeaturesPanel :is(
    details.pqNavFlat[data-pq-section="Source"] #pqviewerFeaturesClearDataBtn,
    #lagrangeSurfaceTab.pqNavFlat :is(#clearLagrangeSurfaceBtn,#clearLagrangePointsBtn),
    #baderAnalysisTab.pqNavFlat :is(#baderClear,#baderCPClear)):enabled {
    color:#ffb2c7!important; border-color:#643846!important; background:#30212d!important;
  }

  /* Structure inspectors: keep the existing navigation and put the authored sections on one surface. */
  #controlPanel.panel.pqNavActive :is([data-pqv-parent=atoms-bonds],[data-pqv-parent=supercell],#polyhedraPanel,#neighborGraphPanel,#crystalBuilderPanel,#surfaceBuilderPanel,#pqcaInterfaceBuilderPanel)>.grid{
    box-sizing:border-box;min-width:0;padding:3px 9px 5px;gap:0;
    border:1px solid var(--pqv-ui-line,var(--line,#ded7ea));border-radius:9px;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-parent=atoms-bonds],[data-pqv-parent=supercell],#polyhedraPanel,#neighborGraphPanel,#pqcaInterfaceBuilderPanel)>.grid>.foldTab.pqNavFlat{
    box-sizing:border-box;min-width:0;max-width:100%;padding:4px 0;
    background:transparent!important;box-shadow:none;border-width:0 0 1px!important;
    border-radius:0!important;border-color:var(--pqv-ui-line,var(--line,#ded7ea))!important;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-parent=atoms-bonds],[data-pqv-parent=supercell],#polyhedraPanel,#neighborGraphPanel,#pqcaInterfaceBuilderPanel)>.grid>.foldTab.pqNavFlat>summary{
    box-sizing:border-box;color:var(--pqv-ui-ink,var(--ink))!important;
    font-size:calc(var(--uiFontSize,14px) * 1);font-weight:700;line-height:1.35;
    background:transparent!important;border:none!important;margin:0;white-space:normal;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-parent=atoms-bonds],[data-pqv-parent=supercell],#polyhedraPanel,#neighborGraphPanel,#pqcaInterfaceBuilderPanel)>.grid>.foldTab.pqNavFlat>.foldTabBody{
    box-sizing:border-box;min-width:0;max-width:100%;padding:5px 4px 7px;
    gap:5px 8px;align-items:center;align-content:flex-start;
    background:transparent!important;border:none!important;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-parent=atoms-bonds],[data-pqv-parent=supercell],#polyhedraPanel,#neighborGraphPanel,#crystalBuilderPanel,#surfaceBuilderPanel,#pqcaInterfaceBuilderPanel)>.grid>.subgrp,
  #controlPanel.panel.pqNavActive :is([data-pqv-parent=atoms-bonds],[data-pqv-parent=supercell],#polyhedraPanel,#neighborGraphPanel,#crystalBuilderPanel,#surfaceBuilderPanel,#pqcaInterfaceBuilderPanel)>.grid>.foldTab.pqNavFlat>.foldTabBody>.subgrp,
  #controlPanel.panel.pqNavActive #surfaceBuilderPanel>.grid>.adsMolBox{
    box-sizing:border-box;min-width:0;max-width:100%;padding:8px 4px;margin:0;
    border-width:0 0 1px!important;border-radius:0!important;box-shadow:none;
    border-color:var(--pqv-ui-line,var(--line,#ded7ea))!important;background:transparent!important;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-parent=atoms-bonds],[data-pqv-parent=supercell],#polyhedraPanel,#neighborGraphPanel,#crystalBuilderPanel,#surfaceBuilderPanel,#pqcaInterfaceBuilderPanel)>.grid :is(.subgrp,.adsMolBox)>.subTitle{
    box-sizing:border-box;min-width:0;max-width:100%;white-space:normal;overflow-wrap:anywhere;
    padding:0 0 4px;margin:0;background:transparent!important;border:0!important;
    color:var(--pqv-ui-ink,var(--ink))!important;font-size:calc(var(--uiFontSize,14px) * 0.92857143);font-weight:700;line-height:1.35;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-parent=atoms-bonds],[data-pqv-parent=supercell],#polyhedraPanel,#neighborGraphPanel,#crystalBuilderPanel,#surfaceBuilderPanel,#pqcaInterfaceBuilderPanel)>.grid :is(label,.small,button){
    min-width:0;max-width:100%;white-space:normal;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-parent=atoms-bonds],[data-pqv-parent=supercell],#polyhedraPanel,#neighborGraphPanel,#crystalBuilderPanel,#surfaceBuilderPanel,#pqcaInterfaceBuilderPanel)>.grid :is(input,select,textarea){
    box-sizing:border-box;min-width:0;max-width:100%;
  }

  /* Structure sources are required setup fields, not disclosures. */
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel details:has(>.foldTabBody>[data-pqv-ib-setup])>summary,
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-pqv-ib-setup]>summary{display:none!important}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-pqv-ib-setup]{
    box-sizing:border-box;min-width:0;width:100%;padding:0;background:transparent!important;border:0!important;box-shadow:none;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-pqv-ib-setup]+[data-pqv-ib-setup]{
    border-top:1px solid var(--pqv-ui-line,var(--line,#ded7ea))!important;padding-top:9px;margin-top:3px;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-pqv-ib-setup]>.foldTabBody{
    min-width:0;display:grid;gap:5px;padding:2px 0 5px;background:transparent!important;border:0!important;
    --ib-label:4.3em;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibSetupHeading{
    margin:0 0 2px;color:var(--pqv-ui-ink,var(--ink));line-height:1.3;font-size:1.06em;font-weight:700;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-pqv-ib-setup]>.foldTabBody>label:not(.ibSourcePreset,.ibSourceFile),
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-pqv-ib-setup].ibShowSourcePreset>.foldTabBody>label.ibSourcePreset,
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-pqv-ib-setup].ibShowSourceFile>.foldTabBody>label.ibSourceFile{
    display:grid!important;grid-template-columns:var(--ib-label) minmax(0,1fr);align-items:center;gap:5px;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-pqv-ib-setup] :is(select,input,textarea){
    box-sizing:border-box;width:100%;min-width:0;min-height:2.16em;padding-inline:7px;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-pqv-ib-setup] textarea{
    height:5em;min-height:4em;max-height:12em;resize:vertical;line-height:1.35;padding-block:5px;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-pqv-ib-setup]>.foldTabBody>span.ibSourceFile{
    margin-inline-start:calc(var(--ib-label) + 5px);overflow-wrap:anywhere;
  }
  html[data-pqv-density=touch]{
    #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-pqv-ib-setup] :is(select,input,textarea){min-height:44px}
  }
  /* Keep the authoritative candidate table; Compact changes only visible columns. */
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match]{
    display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:8px;align-items:start;min-width:0;
    container-type:inline-size;container-name:ib-match;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match]>*{grid-column:1/-1}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match]>.ibMatchSettings,
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match]>.ibMatchSelected{
    min-width:0;margin:0;padding:0;border:0!important;border-radius:0!important;
    background:transparent!important;box-shadow:none!important;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match]>.ibMatchSettings{grid-row:1}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match]>.ibMatchSelected{
    border-top:1px solid var(--pqv-ui-line,#e5deef)!important;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibMatchSettings>.foldTabBody{
    display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9em),1fr));gap:5px 9px;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibMatchSettings label{
    display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:3px;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match]>#ibFindBtn{
    grid-column:2;grid-row:1;justify-self:end;align-self:start;
    border:1px solid #cbb9e7;background:#eee5f8;color:#4b2c72;padding-inline:1em;font-weight:700;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibMatchBar{
    display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap;min-width:0;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibMatchModes{
    display:inline-flex;gap:2px;padding:2px;background:#f1edf7;border-radius:8px;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibMatchModes>button{
    background:transparent;border-color:transparent;white-space:nowrap!important;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibMatchModes>button[aria-pressed=true]{
    background:#fff;color:#532e8a;border-color:#deceef;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] #ibCandidates{
    box-sizing:border-box;min-width:0;padding:0;overscroll-behavior-inline:contain;scrollbar-width:thin;
    --ib-select:1.7rem;--ib-line:var(--pqv-ui-line,#e5deef);--ib-head:#f4f0f8;--ib-body:#fff;--ib-pick:#efe9fa;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] #ibCandidates .ibCandTable{
    border-collapse:separate;border-spacing:0;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] #ibCandidates th{
    position:sticky;top:0;z-index:2;background:var(--ib-head);font-weight:650;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] #ibCandidates :is(td,th){
    border-bottom:1px solid var(--ib-line);font-variant-numeric:tabular-nums;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] #ibCandidates :is(td,th):nth-child(2){
    text-align:left;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] #ibCandidates td{padding:0;cursor:pointer}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] #ibCandidates td>label{
    display:flex;align-items:center;justify-content:end;min-height:2.55em;padding-inline:5px;box-sizing:border-box;
    white-space:nowrap;cursor:pointer;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] #ibCandidates td:nth-child(2)>label{justify-content:start}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] #ibCandidates td:first-child>label{justify-content:center;padding-inline:0}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] #ibCandidates input[type=radio]{margin:0;cursor:pointer}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] #ibCandidates .ibSelected{background:var(--ib-pick)}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match="compact"] #ibCandidates table{table-layout:fixed}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match="compact"] #ibCandidates th{
    white-space:normal;overflow-wrap:anywhere;line-height:1.18;padding-inline:2px;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match="compact"] #ibCandidates th:nth-child(1){width:1.3rem}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match="compact"] #ibCandidates th:nth-child(2){width:31%}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match="compact"] #ibCandidates th:nth-child(3){width:16%}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match="compact"] #ibCandidates th:nth-child(9){width:12%}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match="compact"] #ibCandidates td>label{
    padding-inline:2px;white-space:normal;overflow-wrap:anywhere;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match="compact"] #ibCandidates td:nth-child(4)>label{
    display:block;text-align:right;align-content:center;overflow-wrap:normal;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] :is(.ibMatchSettings,.ibMatchSelected)>summary{
    display:flex;align-items:center;gap:.65em;list-style:none;cursor:pointer;box-sizing:border-box;
    min-height:2.16em;margin:0;padding:0 .15em!important;border:0!important;border-radius:0!important;
    background:transparent!important;box-shadow:none!important;color:var(--pqv-ui-ink,var(--ink))!important;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] :is(.ibMatchSettings,.ibMatchSelected)>summary::before,
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] :is(.ibMatchSettings,.ibMatchSelected)>summary::after,
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] :is(.ibMatchSettings,.ibMatchSelected)>summary::-webkit-details-marker{
    content:none!important;display:none!important;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibMatchSettings>summary{max-width:calc(100% - 9em)}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibMatchChevron{
    flex:none;width:.42em;height:.42em;border:solid currentColor;border-width:1.5px 1.5px 0 0;
    opacity:.8;transform:rotate(45deg);
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel details[open]>summary>.ibMatchChevron{transform:rotate(135deg)}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibMatchDetailsLabel{margin-inline-start:auto;font-weight:500}
  @container ib-match (max-width:13.5rem){
    #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match]>.ibMatchSettings>summary{max-width:100%}
    #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match]>#ibFindBtn{grid-column:1/-1;grid-row:2}
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match="compact"] #ibCandidates :is(td,th):is(:nth-child(n+5):nth-child(-n+8),:nth-child(n+10)){
    display:none;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match="full"] #ibCandidates :is(td,th):nth-child(-n+2){
    position:sticky;left:0;z-index:1;background:var(--ib-body);
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match="full"] #ibCandidates :is(td,th):first-child{
    box-sizing:border-box;width:var(--ib-select);min-width:var(--ib-select);max-width:var(--ib-select);
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match="full"] #ibCandidates :is(td,th):nth-child(2){
    left:var(--ib-select);box-shadow:1px 0 0 var(--ib-line);
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match="full"] #ibCandidates th:nth-child(-n+2){
    background:var(--ib-head);z-index:3;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match="full"] #ibCandidates .ibSelected td:nth-child(-n+2){background:var(--ib-pick)}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] .ibMatchHint{color:var(--pqv-ui-muted,#625870)}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] [hidden]{display:none!important}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibMatchSelected .foldTabBody{
    display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 8px;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibMatchSelected .foldTabBody span{
    display:block;min-width:0;overflow-wrap:anywhere;font-variant-numeric:tabular-nums;
  }
  html[data-pqv-density=touch]{
    #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ib-match] :is(#ibFindBtn,.ibMatchModes>button,#ibCandidates td>label,.foldTab>summary){
      min-height:44px;box-sizing:border-box;
    }
  }
  /* The remaining Interface tabs only rearrange the existing presentation nodes. */
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ibx-host]{
    min-width:0;max-width:100%;box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr);
    gap:7px;align-content:start;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel :is([data-ibx-flat],[data-ibx-ui][hidden]){
    display:none!important;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ibx-host=side]{
    margin:0;padding:5px 0 9px;background:none!important;border:0!important;box-shadow:none!important;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ibx-host=side]+[data-ibx-host=side]{
    padding-top:9px;border-top:1px solid var(--pqv-ui-line,#e2dcec)!important;border-radius:0!important;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel :is(.ibx-heading,[data-ibx-host=side]>.subTitle){
    margin:0;font-size:1.05em;line-height:1.35;font-weight:700;color:var(--pqv-ui-ink,var(--ink));
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-section{
    min-width:0;display:grid;gap:6px;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel :is(.ibx-fields,.ibx-export-list){
    display:grid;gap:5px;min-width:0;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-paired{
    grid-template-columns:repeat(auto-fit,minmax(min(100%,8.5em),1fr));column-gap:8px;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-plane{
    display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;min-width:0;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel :is(.ibx-fields,.ibx-plane,[data-ibx-host=side])>label:not(.ibCustomPattern),
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ibx-host=side]>label.ibShowCustomPattern{
    display:grid!important;grid-template-columns:minmax(0,1fr) minmax(4em,42%);gap:5px;align-items:center;
    min-width:0;line-height:1.25;overflow-wrap:anywhere;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel :is(.ibx-fields,[data-ibx-host=side])>label:has(>select){
    grid-template-columns:minmax(0,1fr) minmax(0,66%)!important;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-fields>label:has(>#ibNegfCalcName){
    grid-template-columns:minmax(0,1fr) minmax(0,60%)!important;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-plane>label{
    grid-template-columns:.9em minmax(0,1fr)!important;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel :is([data-ibx-host=side],[data-ibx-host=registry],[data-ibx-host=build],[data-ibx-host=negf]) :is(input:not([type=radio]),select){
    box-sizing:border-box;width:100%;min-width:0;min-height:2.16em;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-quiet{
    min-width:0;margin:0;padding:0;border:0!important;border-top:1px solid var(--pqv-ui-line,#e2dcec)!important;
    border-radius:0!important;background:transparent!important;box-shadow:none!important;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-quiet>summary{
    display:flex;align-items:center;justify-content:space-between;gap:10px;list-style:none;
    min-height:2.16em;margin:0;padding:0 .15em!important;border:0!important;background:transparent!important;
    box-shadow:none!important;color:var(--pqv-ui-ink,var(--ink))!important;font-weight:650;cursor:pointer;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-quiet>summary::before,
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-quiet>summary::after,
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-quiet>summary::-webkit-details-marker{display:none!important;content:none!important}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-chevron{
    flex:none;width:.42em;height:.42em;border:solid currentColor;border-width:1.5px 1.5px 0 0;
    margin-inline-end:.4em;opacity:.8;transform:rotate(45deg);
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-quiet[open]>summary>.ibx-chevron{transform:rotate(135deg)}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-quiet[open]>.ibx-fields{
    padding-block:5px 2px;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel :is(#ibScanBtn,#ibBuildBtn,#ibNegfBuildBtn){
    justify-self:end;max-width:100%;min-height:2.16em;border:1px solid #cbb9e7;
    background:#eee5f8;color:#4b2c72;padding-inline:1em;font-weight:700;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel :is(.ibx-note,#ibStatus,#ibNegfStatus){
    min-width:0;margin:0;line-height:1.35;overflow-wrap:anywhere;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ibx-host=build]>#ibStatus{
    max-height:5.6em;overflow:auto;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel [data-ibx-host=negf]>#ibNegfStatus{
    max-height:7em;overflow:auto;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-note{
    color:var(--pqv-ui-muted,#625870);font-size:.93em;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel :is([data-ibx-host=build],[data-ibx-host=negf])>.ibx-section:last-of-type{
    padding-top:7px;border-top:1px solid var(--pqv-ui-line,#e2dcec);
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-export-row{
    display:grid;grid-template-columns:minmax(0,1fr) 4.6em;align-items:center;
    gap:5px;min-width:0;padding-block:2px 4px;border-bottom:1px solid var(--pqv-ui-line,#e2dcec);
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-export-row:last-child{border-bottom:0}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-export-row>button{min-height:2.16em}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-reg-bar{
    display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-modes{
    display:inline-flex;gap:2px;padding:2px;background:#f1edf7;border-radius:8px;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-modes>button{
    background:transparent;border-color:transparent;white-space:nowrap!important;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-modes>button[aria-pressed=true]{
    background:#fff;color:#532e8a;border-color:#deceef;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode]{
    min-width:0;padding:0;scrollbar-width:thin;overscroll-behavior-inline:contain;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode] table{
    border-collapse:separate;border-spacing:0;font-variant-numeric:tabular-nums;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode] th{
    position:sticky;top:0;z-index:2;background:#f4f0f8;padding-inline:3px;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode] td{padding:0}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode] td>label{
    min-height:2.55em;box-sizing:border-box;display:flex;align-items:center;justify-content:end;
    padding-inline:4px;cursor:pointer;overflow-wrap:anywhere;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode] td:first-child>label{
    justify-content:center;padding:0;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode] td:nth-child(2)>label{justify-content:start}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode] .ibSelected{background:#efe9fa}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="compact"]{container:ibx-registry-compact / inline-size}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="compact"] table{table-layout:fixed}
  @container ibx-registry-compact (width < 285px) {
    #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="compact"] table{table-layout:auto;min-width:15.25rem}
    #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="compact"] th{box-sizing:border-box}
    #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="compact"] th:nth-child(1){width:1.15rem}
    #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="compact"] th:nth-child(2){width:21%}
    #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="compact"] th:nth-child(n+3):nth-child(-n+5){width:18%}
    #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="compact"] td:nth-child(n+3):nth-child(-n+6)>label{padding-inline:4px}
    #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="compact"] :is(th,td):nth-child(n+4):nth-child(-n+6) {
      box-shadow:inset 1px 0 var(--pqv-ui-line,#d9cfe7);
    }
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="compact"] th:nth-child(1){width:1.15rem}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="compact"] th:nth-child(2){width:26%;text-align:left}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="compact"] th:nth-child(3){width:17%}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="compact"] td>label{
    padding-inline:2px;white-space:nowrap;overflow-wrap:normal;font-size:.94em;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="compact"] :is(th,td):nth-child(n+7){display:none}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="full"] :is(td,th):first-child{
    position:sticky;left:0;box-sizing:border-box;width:1.7rem;min-width:1.7rem;z-index:1;background:#fff;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="full"] :is(td,th):nth-child(2){
    position:sticky;left:1.7rem;z-index:1;background:#fff;box-shadow:1px 0 0 #e5deef;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="full"] th:nth-child(-n+2){
    z-index:3;background:#f4f0f8;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel #ibRegistryBox[data-ibx-registry-mode="full"] .ibSelected td:nth-child(-n+2){background:#efe9fa}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-guide{
    display:grid;gap:5px;margin:0;padding:0;list-style:none;
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-guide>li{
    display:grid;gap:2px;font-size:.95em;padding-block:3px 6px;border-bottom:1px solid var(--pqv-ui-line,#e2dcec);
  }
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel .ibx-guide>li>span{color:var(--pqv-ui-muted,#625870)}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel[data-ibx-all]>.grid{display:flex;flex-direction:column}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel[data-ibx-all]>.grid>.ibx-jump{display:grid;gap:6px;order:-2}
  #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel[data-ibx-all]>.grid>details[data-pq-section=Help]{order:10}
  html[data-pqv-density=touch]{
    #controlPanel.pqNavActive #pqcaInterfaceBuilderPanel :is(
      [data-ibx-host] input:not([type=radio]),[data-ibx-host] select,.ibx-quiet>summary,.ibx-modes>button,
      .ibx-export-row>button,#ibScanBtn,#ibBuildBtn,#ibNegfBuildBtn,#ibRegistryBox td>label
    ){min-height:44px;box-sizing:border-box}
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector]>.grid>.foldTab>.foldTabBody{
    display:grid;grid-template-columns:minmax(0,1fr);gap:7px;min-width:0;max-width:100%;
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngFields{
    display:grid;gap:5px;min-width:0;
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngFields label:has(>input[type=number]){
    display:grid;grid-template-columns:minmax(0,1fr) minmax(4em,34%);gap:5px;align-items:center;
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngFields label:has(>select){
    display:grid;grid-template-columns:minmax(0,1fr);gap:4px;align-items:center;
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngFields label:has(>input[type=checkbox]){
    display:flex;align-items:center;gap:6px;width:fit-content;
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngFields :is(input[type=number],select){
    width:100%;box-sizing:border-box;min-width:0;min-height:2.16em;
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngQuiet{
    border:0!important;border-top:1px solid var(--pqv-ui-line,#e2dcec)!important;
    border-radius:0!important;background:transparent!important;box-shadow:none!important;
    margin:0;padding:0;min-width:0;
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngQuiet>summary{
    display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:2.16em;
    cursor:pointer;list-style:none;margin:0;padding:0!important;border:0!important;
    background:transparent!important;color:var(--pqv-ui-ink,var(--ink))!important;box-shadow:none!important;font-weight:650;
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngQuiet>summary::before,
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngQuiet>summary::after,
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngQuiet>summary::-webkit-details-marker{display:none!important;content:none!important}
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngChevron{
    flex:none;width:.42em;height:.42em;border:solid currentColor;border-width:1.5px 1.5px 0 0;
    margin-inline-end:.4em;opacity:.8;transform:rotate(45deg);
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngQuiet[open]>summary>.ngChevron{transform:rotate(135deg)}
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngQuiet[open]>.ngFields{padding-block:5px}
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngActions{
    display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px;margin-top:2px;
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] :is(.ngShells,.ngFormats){
    display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;min-width:0;
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngShells>b{
    color:var(--pqv-ui-muted,#625870);font-size:.91em;font-weight:600;
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] .ngSectionTitle{
    margin:0;padding-top:5px;border-top:1px solid var(--pqv-ui-line,#e2dcec);font-size:1.02em;
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] :is(.ngActions,.ngShells,.ngFormats)>button{
    min-height:2.16em;line-height:1.25;min-width:0;
  }
  #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] :is(#ngSelectionInfo,#ngHistogram){
    margin:0;padding:6px 8px;
  }
  html[data-pqv-density=touch]{
    #controlPanel.pqNavActive #neighborGraphPanel[data-pq-ng-inspector] :is(
      .ngFields :is(input[type=number],select,label:has(>input[type=checkbox])),.ngQuiet>summary,.ngActions>button,.ngShells>button,.ngFormats>button
    ){min-height:44px;box-sizing:border-box}
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] :is([data-pq-cb-native-title],[data-pq-cb-hidden],[data-pq-cb-ui][hidden]){
    display:none!important;
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout]>.grid>.subgrp{
    display:grid;grid-template-columns:minmax(0,1fr);gap:7px;min-width:0;padding:8px 2px;
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] .cbTitle{
    display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0;
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] .cbTitle:not(:first-of-type){
    padding-top:6px;border-top:1px solid var(--pqv-ui-line,#e5deef);
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] .cbTitle>h5{
    margin:0;font-size:1.06em;line-height:1.3;font-weight:700;
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] .cbTitle>.helpBtn{flex:none}
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] .cbFields{
    min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:5px;
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] .cbFields.cbThree{
    grid-template-columns:repeat(3,minmax(0,1fr));
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] .cbFields.cbElements{
    grid-template-columns:repeat(auto-fit,minmax(min(100%,4.5em),1fr));
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] .cbFields>label{
    min-width:0;display:grid;grid-template-columns:minmax(0,1fr);align-items:center;gap:3px;
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] .cbGroup>label{
    grid-template-columns:minmax(4em,.4fr) minmax(0,1fr);
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] .cbFields :is(select,input){
    width:100%!important;min-width:0;box-sizing:border-box;min-height:2.16em;
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] .cbActions{
    display:flex;justify-content:flex-end;gap:5px;min-width:0;
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] .cbActions>button{
    min-height:2.16em;max-width:100%;
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] .cbNote{
    margin:0;color:var(--pqv-ui-muted,#625870);font-size:.94em;line-height:1.3;
  }
  #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] :is(.cbCount,#crystalBuilderFormula){
    min-width:0;margin:0;padding:6px 8px;border-radius:6px;overflow-wrap:anywhere;
    background:var(--pqv-ui-soft,#f0ebf8);color:var(--pqv-ui-ink,#412d5b);font-weight:650;
  }
  html[data-pqv-density=touch]{
    #controlPanel.pqNavActive #crystalBuilderPanel[data-pq-cb-layout] :is(.cbFields select,.cbFields input,.cbActions>button){
      min-height:44px;box-sizing:border-box;
    }
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] :is([data-pq-ps-ui][hidden],[data-pq-ps-off]){
    display:none!important;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] [data-pq-ps-role]{
    display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:6px;padding:6px 2px;
    container-type:inline-size;container-name:ps-controls;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] [data-pq-ps-role]>.subTitle{display:none!important}
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout]:has(>.pqDetailStrip :is([data-section=Plane],[data-section=Slab])[aria-pressed=true])>.grid>.adsMolBox{
    display:none!important;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psHeading{
    display:flex;align-items:center;gap:5px;min-width:0;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psHeading>.subTitle{
    flex:1;min-width:0;margin:0;padding:0;font-size:1.03em;font-weight:700;
    background:transparent!important;border:0!important;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psHeading>.helpBtn{flex:none}
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] :is(.psHKL,.psPair,.psThickness,.psOffset,.psExtra){
    display:grid;gap:6px;align-items:center;min-width:0;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psHKL{grid-template-columns:repeat(3,minmax(0,1fr))}
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psPair{grid-template-columns:repeat(2,minmax(0,1fr))}
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psThickness{grid-template-columns:minmax(0,3fr) minmax(0,2fr)}
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psOffset{grid-template-columns:minmax(0,1fr) max-content}
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] :is(.psHKL,.psPair,.psThickness,.psOffset,.psExtra,[data-pq-ps-role=slab],[data-pq-ps-matrix]) label:has(>:is(select,input[type=number])){
    display:grid;grid-template-columns:max-content minmax(0,1fr);align-items:center;gap:4px;min-width:0;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psOffset label:has(>#surfacePreviewVisible){
    display:flex;align-items:center;gap:4px;min-width:0;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] [data-pq-ps-role] :is(input[type=number],select){
    width:100%!important;min-width:0;min-height:2.16em;padding-inline:5px;box-sizing:border-box;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psMatrixTitle{margin:2px 0 0;font-size:.98em}
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] [data-pq-ps-matrix]{display:none!important}
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] [data-pq-ps-mode=custom]>[data-pq-ps-matrix]{
    display:block!important;border:0!important;margin:0;padding:0;background:transparent!important;box-shadow:none!important;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] [data-pq-ps-matrix]>summary{display:none!important}
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] [data-pq-ps-matrix]>.foldTabBody{
    display:grid;gap:5px;padding:0;background:transparent!important;border:0!important;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] [data-pq-ps-matrix] .subgrp{
    display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;min-width:0;margin:0;padding:0;border:0!important;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psQuiet{
    min-width:0;margin:0;padding:0;border:0!important;border-top:1px solid var(--pqv-ui-line,#e2dcec)!important;
    border-radius:0!important;background:transparent!important;box-shadow:none!important;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psQuiet>summary{
    display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;list-style:none;
    min-height:2.16em;margin:0;padding:0!important;border:0!important;background:transparent!important;
    box-shadow:none!important;color:var(--pqv-ui-ink,var(--ink))!important;font-weight:650;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psQuiet>summary::before,
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psQuiet>summary::after,
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psQuiet>summary::-webkit-details-marker{content:none!important;display:none!important}
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psChevron{
    flex:none;width:.42em;height:.42em;border:solid currentColor;border-width:1.5px 1.5px 0 0;
    margin-inline-end:.4em;opacity:.8;transform:rotate(45deg);
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psQuiet[open]>summary>.psChevron{transform:rotate(135deg)}
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psActions{
    display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap;
  }
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psNote{color:var(--pqv-ui-muted,#625870);font-size:.93em}
  #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] #surfaceBuildSlab{
    margin-inline-start:auto;min-height:2.16em;border:1px solid #cbb9e7;background:#eee5f8;color:#4b2c72;font-weight:700;
  }
  @container ps-controls (max-width:12rem){
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] .psHKL{grid-template-columns:repeat(2,minmax(0,1fr))}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] :is(.psThickness,.psOffset){grid-template-columns:minmax(0,1fr)}
  }
  html[data-pqv-density=touch]{
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ps-layout] :is(
      [data-pq-ps-role] input[type=number],[data-pq-ps-role] select,.psOffset label:has(>#surfacePreviewVisible),.psQuiet>summary,#surfaceBuildSlab
    ){min-height:44px;box-sizing:border-box}
  }
  #controlPanel.panel.pqNavActive #neighborGraphPanel>.grid>.foldTab{
    box-sizing:border-box;min-width:0;max-width:100%;padding-block:3px;
    background:transparent!important;box-shadow:none;border-width:0 0 1px!important;
    border-radius:0!important;border-color:var(--pqv-ui-line,var(--line,#ded7ea))!important;
  }
  #controlPanel.panel.pqNavActive #neighborGraphPanel>.grid>.foldTab>.foldTabBody{
    box-sizing:border-box;min-width:0;max-width:100%;gap:5px 8px;padding:5px 4px 7px;
  }
  #controlPanel.panel.pqNavActive #neighborGraphPanel :is(#ngHistogram,#ngSelectionInfo):not(:empty){
    box-sizing:border-box;max-width:100%;min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;
    border-radius:7px;background:var(--pqv-ui-soft,#f0ecf8);color:var(--pqv-ui-ink,#453755)!important;
  }
  /* Keep repeat counts and the matrix values compact without losing row or column labels. */
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell] .subgrp:has(>:is(label:has(#superMatrix00),label:has(#superMatrix10),label:has(#superMatrix20))){
    display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;padding-block:6px;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell] .subgrp:has(>:is(label:has(#superMatrix00),label:has(#superMatrix10),label:has(#superMatrix20)))>label{
    display:flex;flex-direction:column;align-items:stretch;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell] [id^=superMatrix][type=number]{width:100%!important;}
  /* Retain the side-by-side roles and the text of the existing A/B headings. */
  #controlPanel.panel.pqNavActive #pqcaInterfaceBuilderPanel .subgrp:has(:is(#ibAh,#ibBh)){flex:1 1 min(100%,175px);}
  #controlPanel.panel.pqNavActive #surfaceBuilderPanel :is(#surfaceTerminationTable,#surfaceSiteList){
    max-width:100%;overflow:auto;
  }
  /* Place existing messages in a quiet status band; never invent a result or success state. */
  #controlPanel.panel.pqNavActive :is(#polyhedraPanel,#neighborGraphPanel,#crystalBuilderPanel,#surfaceBuilderPanel,#pqcaInterfaceBuilderPanel)>.grid :is([id$=Status],#surfaceCellMessage):not(:empty){
    box-sizing:border-box;flex-basis:100%;min-width:0;max-width:100%;
    padding:6px 8px;margin-block:4px 0;overflow-wrap:anywhere;
    border-radius:7px;background:var(--pqv-ui-soft,#f0ecf8);
    color:var(--pqv-ui-ink,#453755)!important;
  }
  html[data-pqv-density=touch]{
    #controlPanel.panel.pqNavActive :is([data-pqv-parent=atoms-bonds],[data-pqv-parent=supercell],#polyhedraPanel,#neighborGraphPanel,#crystalBuilderPanel,#surfaceBuilderPanel,#pqcaInterfaceBuilderPanel)>.grid :is(button:not(.helpBtn),select,input[type=number]){
      min-height:44px;
    }
  }
  /* Mark the primary action in each section without recoloring secondary actions or reset. */
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell] :is(#buildSupercellBtn,#buildMatrixSupercellBtn),
  #controlPanel.panel.pqNavActive #polyhedraPanel #buildPolyhedraBtn,
  #controlPanel.panel.pqNavActive #neighborGraphPanel #ngBuildBtn,
  #controlPanel.panel.pqNavActive #crystalBuilderPanel #crystalBuilderBuild,
  #controlPanel.panel.pqNavActive #surfaceBuilderPanel :is(#surfaceBuildSlab,#surfaceGenerateSites),
  #controlPanel.panel.pqNavActive #pqcaInterfaceBuilderPanel :is(#ibBuildBtn,#ibNegfBuildBtn){
    background:var(--pqv-ui-soft,#f3ebff)!important;color:var(--pqv-ui-strong,#5b2f98)!important;
    border-color:var(--pqv-ui-line,#dacaed)!important;
  }

  /* Analysis inspectors: reuse the existing task groups on one surface. */
  #controlPanel.panel.pqNavActive :is(#spglibAnalyzerPanel,#localSymmetryLensPanel,#reciprocalUnifiedPanel,#pqunfoldPanel)>.grid{
    box-sizing:border-box;min-width:0;padding:0 7px;gap:0;
    border:1px solid var(--pqv-ui-line,var(--line,#ded7ea));border-radius:9px;
  }
  #controlPanel.panel.pqNavActive :is(#spglibAnalyzerPanel,#localSymmetryLensPanel,#reciprocalUnifiedPanel,#pqunfoldPanel) :is(details.foldTab,.foldTabBody,.subgrp){
    box-sizing:border-box;min-width:0;max-width:100%;
    border:0!important;border-radius:0!important;box-shadow:none!important;background:transparent!important;
  }
  #controlPanel.panel.pqNavActive :is(#spglibAnalyzerPanel,#localSymmetryLensPanel,#reciprocalUnifiedPanel,#pqunfoldPanel) details.foldTab{
    padding:4px 0;
  }
  #controlPanel.panel.pqNavActive :is(#spglibAnalyzerPanel,#localSymmetryLensPanel,#reciprocalUnifiedPanel,#pqunfoldPanel) details.foldTab>summary{
    background:transparent!important;color:var(--pqv-ui-ink,var(--ink));min-width:0;
    white-space:normal;overflow-wrap:anywhere;font-weight:700;
  }
  #controlPanel.panel.pqNavActive :is(#spglibAnalyzerPanel,#localSymmetryLensPanel,#reciprocalUnifiedPanel,#pqunfoldPanel) .foldTabBody{
    padding:4px 0 7px;gap:6px;align-items:center;
  }
  #controlPanel.panel.pqNavActive :is(#reciprocalUnifiedPanel,#pqunfoldPanel) .subgrp{
    width:100%;padding:8px 0;gap:6px;border-bottom:1px solid var(--pqv-ui-line,var(--line,#ded7ea))!important;
  }
  #controlPanel.panel.pqNavActive :is(#reciprocalUnifiedPanel,#pqunfoldPanel) .subgrp:last-child{border-bottom:0!important}
  #controlPanel.panel.pqNavActive :is(#reciprocalUnifiedPanel,#pqunfoldPanel) .subTitle{
    box-sizing:border-box;min-width:0;max-width:100%;padding:0;background:transparent!important;
    color:var(--pqv-ui-ink,var(--ink));font-weight:700;white-space:normal;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive :is(#spglibAnalyzerPanel,#localSymmetryLensPanel,#reciprocalUnifiedPanel,#pqunfoldPanel) :is(label,button,select,input,textarea,.small,.status){
    box-sizing:border-box;min-width:0;max-width:100%;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive :is(#spglibAnalyzerPanel,#localSymmetryLensPanel,#reciprocalUnifiedPanel,#pqunfoldPanel) label{
    flex-wrap:wrap;gap:5px;
  }
  #controlPanel.panel.pqNavActive :is(#spglibAnalyzerPanel,#localSymmetryLensPanel,#reciprocalUnifiedPanel,#pqunfoldPanel) .foldTabBody button:not(.helpBtn,.pqDetailStrip *){
    white-space:normal;min-height:28px;
  }
  #controlPanel.panel.pqNavActive :is(#spglibAnalyzerPanel,#localSymmetryLensPanel,#reciprocalUnifiedPanel,#pqunfoldPanel) .foldTabBody :is(input[type=number],input[type=text],select,button:not(.helpBtn,.pqDetailStrip *)){
    min-height:var(--pqv-inspector-row,28px);
  }
  #controlPanel.panel.pqNavActive :is(#spgStatus,#lslStatus,#reciprocalUnifiedStatus,#pqseekpathStatus,#twoDBZStatus,#threeDBZStatus,#pqunfoldStatus){
    width:100%;min-width:0;flex:1 1 100%;padding:7px 8px;
    background:var(--pqv-ui-soft,#f0ecf8)!important;color:var(--pqv-ui-ink,var(--ink));border-radius:7px;
    line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive :is(#spgAnalyzeBtn,#lslAnalyzeBtn,#pqseekpathGenerateBtn,#twoDDrawBZBtn,#threeDBZDrawBtn,#reciprocalExportSelectedBtn,#pqunfoldFindBtn){
    background:var(--pqv-ui-soft,#f3ebff)!important;color:var(--pqv-ui-strong,#5b2f98)!important;
    border-color:var(--pqv-ui-line,#dacaed)!important;
  }
  #controlPanel.panel.pqNavActive.pqModern #spglibAnalyzerPanel.pqSymInspectorActive :is(.foldTab>summary,#spgBridgeControls){
    display:none !important;
  }
  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel .pqSymInspector{
    grid-column:1/-1;display:grid;gap:.65em;min-width:0;container-type:inline-size;
  }
  #spglibAnalyzerPanel .pqSymInspector section{
    display:grid;gap:.5em;padding:.1em .1em .72em;min-width:0;
  }
  #spglibAnalyzerPanel .pqSymInspector section:not(:last-child){
    border-bottom:1px solid color-mix(in srgb,currentColor 15%,transparent);
  }
  #spglibAnalyzerPanel .pqSymInspector h5{
    margin:0;font-size:1em;font-weight:700;
  }
  #spglibAnalyzerPanel .pqSymInspector p{
    margin:0;font-size:.9em;line-height:1.4;overflow-wrap:anywhere;
  }
  #spglibAnalyzerPanel .pqSymRow{
    display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.45em;align-items:center;
  }
  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel .pqSymRow>label{
    display:grid;grid-template-columns:minmax(0,1fr) minmax(7.25em,50%);gap:.45em;align-items:center;
    margin:0;min-width:0;
  }
  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel .pqSymRow>label>span{
    overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel .pqSymRow>label>:is(input,select){
    box-sizing:border-box;width:100%;min-width:0;max-width:none;
  }
  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel .pqSymInspector .helpBtn{
    flex:none;margin:0;align-self:center;
  }
  #spglibAnalyzerPanel .pqSymActions{
    display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.45em;
  }
  #spglibAnalyzerPanel .pqSymActions>div{
    min-width:0;display:flex;gap:.35em;align-items:center;
  }
  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel .pqSymInspector button:not(.helpBtn){
    max-width:100%;min-width:0;width:100%;white-space:normal;height:auto;line-height:1.25;padding-block:.4em;
  }
  #spglibAnalyzerPanel .pqSymResult{
    display:grid;gap:.3em;padding:.55em .65em;border-radius:.5em;min-width:0;
    background:color-mix(in srgb,currentColor 7%,transparent);
  }
  #spglibAnalyzerPanel .pqSymResult :is(.status,strong){overflow-wrap:anywhere;}
  #spglibAnalyzerPanel .pqSymInfo>summary{cursor:pointer;font-size:.9em;}
  @container (max-width:18rem){
    #spglibAnalyzerPanel .pqSymActions{grid-template-columns:minmax(0,1fr);}
  }
  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel .pqSymRow:has(> label.pqvPluginUiFiltered){
    display:none;
  }
  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel .pqSymOpRow>label{
    grid-template-columns:minmax(0,1fr);
  }
  #spglibAnalyzerPanel .pqSymResult{
    padding:.1em 0;background:transparent;
  }

  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel .pqSymRow :is(#spgSymprec,#spgAngleTol){
    width:100%;min-width:0;max-width:none;
  }
  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel .foldTabBody{
    display:grid;grid-template-columns:minmax(0,1fr) max-content;
    align-items:center;
  }
  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel .foldTabBody>label{
    display:flex;align-items:center;justify-content:space-between;
  }
  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel .foldTabBody>:is(#spgAnalyzeBtn,#spgStatus,.small){
    grid-column:1/-1;
  }
  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel .foldTabBody>:is(#spgAnalyzeBtn,#spgStandardizeBtn,#spgPrimitiveBtn){
    justify-self:start;
  }
  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel #spgAnalyzeBtn{
    margin-top:3px;margin-bottom:3px;
  }
  #controlPanel.panel.pqNavActive #localSymmetryLensPanel .foldTabBody>label{
    flex:1 1 min(100%,155px);
  }
  #controlPanel.panel.pqNavActive #localSymmetryLensPanel .foldTabBody>label:has(input:not([type=checkbox])){
    display:flex;justify-content:space-between;flex-basis:100%;
  }
  #controlPanel.panel.pqNavActive #localSymmetryLensPanel :is(#lslOutput,.small){
    width:100%;min-width:0;flex:1 1 100%;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive #localSymmetryLensPanel #lslOutput{
    background:transparent;color:var(--pqv-ui-ink,var(--ink));
  }
  #controlPanel.panel.pqNavActive #pqunfoldPanel #pqunfoldCandidateList{
    min-width:0;background:transparent!important;color:var(--pqv-ui-ink,var(--ink));
    border-color:var(--pqv-ui-line,var(--line,#ded7ea))!important;
  }
  #controlPanel.panel.pqNavActive #spglibAnalyzerPanel :is(#spgSymprec,#spgAngleTol){
    /* Reserve enough width for the default symmetry tolerance and native stepper. */
    inline-size:min(100%,calc(8ch + 24px));
  }


  /* Keep the existing Atoms / Bonds form order and align values with Appearance. */
  #controlPanel.panel.pqNavActive [data-pqv-parent=atoms-bonds] :is(.foldTabBody:has(#atomScale,#bondStyle),.subgrp:has(#addBoundaryAtoms)) > label:has(input[type=number],select):not(.pqvPluginUiFiltered){
    display:grid;flex-basis:100%;grid-template-columns:minmax(0,1fr) minmax(0,55%);
    align-items:center;gap:.48em;min-width:0;margin:0;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=atoms-bonds] .foldTabBody:has(#bondStyle)>label:has(#bondStyle){
    grid-template-columns:minmax(0,1fr);
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=atoms-bonds] :is(.foldTabBody:has(#atomScale,#bondStyle),.subgrp:has(#addBoundaryAtoms)) > label > :is(input[type=number],select){
    box-sizing:border-box;width:100%;max-width:100%;min-width:0;
    min-height:var(--pqv-inspector-row,28px);justify-self:end;margin:0;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=atoms-bonds] :is(.foldTabBody:has(#atomScale,#bondStyle),.subgrp:has(#addBoundaryAtoms)) > label > input[type=number]{
    width:min(100%,7em);
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=atoms-bonds] .subgrp:has(>#addBoundaryAtoms,>label>#addBoundaryAtoms)>.subTitle{
    display:none;
  }
  /* Appearance and camera retain their tabs; the existing fold sections become one surface. */
  #controlPanel.panel.pqNavActive :is([data-pqv-parent="appearance"],[data-pqv-parent="camera-view"])>.grid{
    box-sizing:border-box;min-width:0;
    border:1px solid var(--pqv-ui-line,var(--line,#ded7ea));border-radius:9px;
    padding:0 10px;gap:0;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-parent="appearance"],[data-pqv-parent="camera-view"])>.grid>.foldTab.pqNavFlat{
    flex-basis:100%;box-sizing:border-box;min-width:0;max-width:100%;
    border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;
    border-bottom:1px solid var(--pqv-ui-line,var(--line,#ded7ea))!important;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-parent="appearance"],[data-pqv-parent="camera-view"])>.grid>.foldTab.pqNavFlat:last-child{
    border-bottom:0!important;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-parent="appearance"],[data-pqv-parent="camera-view"])>.grid>.foldTab.pqNavFlat>summary{
    box-sizing:border-box;background:transparent!important;box-shadow:none;border:0;
    color:var(--pqv-ui-ink,var(--ink,#252033));font-size:calc(var(--uiFontSize,14px) * 1);font-weight:700;
    line-height:1.35;padding-block:11px 3px;
  }
  #controlPanel.panel.pqNavActive :is([data-pqv-parent="appearance"],[data-pqv-parent="camera-view"])>.grid>.foldTab.pqNavFlat>.foldTabBody{
    box-sizing:border-box;min-width:0;width:100%;gap:6px;padding:4px 7px 11px;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"]>.grid>.foldTab>.foldTabBody>.subgrp{
    box-sizing:border-box;min-width:0;max-width:100%;background:transparent!important;
    border:0!important;box-shadow:none;padding:0;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"]>.grid>.foldTab:not(.cb3dControls)>.foldTabBody>.subgrp>.subTitle{
    /* Colors and Fonts already have the corresponding section header above. */
    display:none;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"]>.grid>.pqvViewportFormat{
    box-sizing:border-box;min-width:0;max-width:100%;padding:7px;margin:0;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent="camera-view"]>.grid>.foldTab.statusTab .small{
    white-space:normal;overflow-wrap:anywhere;color:var(--pqv-ui-muted,#4d465b);
  }
  /* Share the confirmed inspector rhythm without replacing any control. */
  #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"] .foldTabBody>.subgrp:has(#themePreset,#uiFont){
    display:grid;grid-template-columns:minmax(0,1fr);gap:5px;
    margin:0;padding:0;border-radius:0;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"] .subgrp:has(#themePreset,#uiFont)>label{
    display:grid;grid-template-columns:minmax(0,1fr) minmax(0,55%);align-items:center;
    box-sizing:border-box;gap:.48em;min-width:0;margin:0;overflow-wrap:anywhere;
    font-size:var(--pqv-inspector-font);
    min-height:var(--pqv-inspector-row,28px);
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"] .subgrp:has(#themePreset,#uiFont)>label>:is(select,input){
    min-width:0;max-width:100%;justify-self:end;margin:0;box-sizing:border-box;
    min-height:var(--pqv-inspector-row,28px)!important;
    font-size:var(--pqv-inspector-font);line-height:1.25;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"] .subgrp:has(#themePreset,#uiFont)>label>select{
    width:100%;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"] .subgrp:has(#themePreset,#uiFont)>label>input[type=number]{
    width:min(100%,7em);
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"] .foldTabBody:has(#structureOpacitySlider){
    container-type:inline-size;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"] label:has(#structureOpacitySlider){
    display:grid;grid-template-columns:max-content minmax(0,1fr);align-items:center;
    flex:1 1 100%;width:100%;gap:.5em;
    box-sizing:border-box;min-width:0;margin:0;font-size:var(--pqv-inspector-font);
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"] .sliderPair:has(#structureOpacitySlider){
    display:grid;grid-template-columns:minmax(0,1fr) minmax(4.5em,5.6em);
    gap:.5em;align-items:center;min-width:0;width:100%;margin:0;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"] :is(#structureOpacity,#structureOpacitySlider){
    box-sizing:border-box;width:100%!important;min-width:0;max-width:none;margin:0!important;
    height:var(--pqv-inspector-row,28px)!important;
    font-size:var(--pqv-inspector-font);line-height:1.25;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"] #structureOpacitySlider{
    height:35px!important;min-height:35px!important;accent-color:var(--purple);
  }
  html[data-pqv-density=touch]{
    #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"] #structureOpacitySlider{
      height:44px!important;min-height:44px!important;
    }
  }
  @container (max-width:18rem){
    #controlPanel.panel.pqNavActive [data-pqv-parent="appearance"] label:has(#structureOpacitySlider){
      grid-template-columns:minmax(0,1fr);
    }
  }
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyUsage{display:none!important}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyField:not(.hidden):not([hidden]){display:grid!important;grid-template-columns:minmax(0,1fr) minmax(9ch,48%);align-items:center;gap:.5em;flex:1 1 100%;margin:0}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyField :is(input,select){width:100%;min-width:0;max-width:100%;margin:0;min-height:max(28px,2.15em)}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyField input[type=color]{justify-self:end;width:52px}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyWrap{display:grid!important;grid-template-columns:max-content minmax(0,1fr);align-items:start;gap:.4em;flex:1 1 100%}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyResultSummary{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:.4em;width:100%;min-width:0;font-variant-numeric:tabular-nums}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyResultSummary>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyResultSummary>button{min-height:max(28px,2.15em);margin:0}
  html[data-pqv-density=touch] #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyResultSummary>button{min-height:44px}
  .pqvPolyResultDetails{width:min(375px,calc(100% - 32px));max-height:65vh;box-sizing:border-box;overflow:auto;padding:12px;border-radius:11px;border:1px solid var(--pqv-ui-line,#ded7ea);background:var(--pqv-ui-surface,#fff);color:var(--pqv-ui-ink,#24374c)}
  .pqvPolyResultDetails::backdrop{background:#16284142}
  .pqvPolyResultDetails>div:first-child{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}
  .pqvPolyResultDetails>.status{display:block;max-width:100%;white-space:normal;overflow-wrap:anywhere;margin:5px 0}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyOutputRow{width:100%;display:grid;grid-template-columns:minmax(0,1fr) max-content max-content;align-items:center;gap:.4em;box-sizing:border-box}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyOutputRow>span{font-weight:600}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyReportRow{grid-template-columns:1fr max-content}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyOutputRow>button,#controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyBuild>button{margin:0;min-height:max(28px,2.15em)}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyLighting{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(100%,9.5rem),1fr));gap:6px}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyLighting>:is(.subTitle,.small,button),#controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyLighting .pqvPolyField:has(#polyLightMode){grid-column:1/-1}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyLighting>button{justify-self:start}
  html[data-pqv-density=touch]{
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyField :is(input,select),#controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyOutputRow>button,#controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyBuild>button{min-height:max(44px,2.15em)}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyOutputRow:not(.pqvPolyReportRow)>span{grid-column:1/-1}
  #controlPanel.panel.pqNavActive #polyhedraPanel.pqvPolyInspector .pqvPolyOutputRow:not(.pqvPolyReportRow){grid-template-columns:repeat(2,minmax(0,1fr))}
  }

  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperRepeat{
   --pq-rep-hit:max(28px,2.15em);display:grid!important;grid-template-columns:minmax(0,1fr);gap:5px;
  }
  html[data-pqv-density=touch] #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperRepeat{
   --pq-rep-hit:max(44px,2.15em)
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell] details:has(>.pqvSuperRepeat)>summary{display:none!important}
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperRepeat>label{
   display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,10em);align-items:center;gap:6px;
   margin:0;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperRepeat .pqvReplicationStepper{
   display:grid;grid-template-columns:var(--pq-rep-hit) minmax(0,1fr) var(--pq-rep-hit);gap:4px;width:100%;align-items:center;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperRepeat :is(input,select, .pqvReplicationStepper>button){
   width:100%!important;max-width:100%;min-width:0;box-sizing:border-box;
   min-height:var(--pq-rep-hit)!important;height:var(--pq-rep-hit)!important;margin:0!important;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperRepeat :is(input, .pqvReplicationStepper>button){text-align:center;padding-inline:2px}
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvReplicationStepper>input{appearance:textfield;-moz-appearance:textfield}
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvReplicationStepper>input::-webkit-inner-spin-button,
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvReplicationStepper>input::-webkit-outer-spin-button{appearance:none;margin:0}
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperCreate{
   margin-top:4px;padding-top:8px;border-top:1px solid var(--line);display:grid;
   grid-template-columns:minmax(0,1fr);gap:4px;justify-items:start;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperTitle{font-weight:700}
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperNote{margin:0}
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperMatrixActions{
   display:grid;grid-template-columns:minmax(0,1fr) max-content;align-items:center;gap:6px;
   width:100%;padding-top:5px;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperMatrixActions #buildMatrixSupercellBtn{
   grid-column:1/-1;justify-self:start;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperDisplayRow{
   display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;width:100%;min-height:28px;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperDisplayRow :is(label,button){margin:0}
  html[data-pqv-density=touch]{
   #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperDisplayRow{min-height:44px}
   #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperDisplayRow>.helpBtn{width:44px;height:44px}
   #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperDisplayRow>label{display:flex;align-items:center;min-height:44px}
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=supercell].pqvSuperInspector .pqvSuperMode{font-size:.92em;font-weight:650;color:var(--pqv-ui-ink,var(--ink));margin-bottom:2px}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview {--mdr-row:max(28px,2.15em)}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview :is(.mdrSource,.mdrSeek,.mdrTravel,.mdrState,.mdrQuantity){display:grid;width:100%;min-width:0;align-items:center;gap:6px}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrSource{grid-template-columns:max-content minmax(0,1fr);padding:7px 4px;box-sizing:border-box}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview #pqcaMdFileName{overflow-wrap:anywhere;min-width:0}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrSeek{grid-template-columns:minmax(0,1fr) 7ch}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview #pqcaMdFrame{width:100%;min-width:0;margin:0;height:var(--mdr-row)}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview #pqcaMdFrameCount{text-align:right;font-variant-numeric:tabular-nums}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrTravel{grid-template-columns:repeat(2,minmax(0,1fr)) minmax(55px,1.25fr) repeat(2,minmax(0,1fr));gap:3px}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrTravel button{min-width:0;padding-inline:2px;margin:0}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrState{grid-template-columns:minmax(0,1fr) max-content}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrState .status{margin:0;min-width:0;overflow-wrap:anywhere}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview :is(button:not(.helpBtn),select,input[type=number]){min-height:var(--mdr-row)}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrPlayback>#pqcaMdMetadata{margin:0;flex-basis:100%;max-width:100%;overflow-wrap:anywhere}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrQuantity{
   grid-template-columns:repeat(3,minmax(0,1fr));border-bottom:1px solid var(--line);padding:4px 0 7px;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrQuantity:last-child{border-bottom:none}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrQuantity>label:first-child{grid-column:1/-1;font-weight:600}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrQuantity>label:has(:is(input[type=number],select)){display:grid;grid-template-columns:1fr;gap:3px;min-width:0;margin:0}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrQuantity :is(input[type=number],select){width:100%;min-width:0;max-width:100%;margin:0}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrCharge{grid-template-columns:repeat(2,minmax(0,1fr))}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrCharge>label:has(input[type=number]){grid-column:1/-1;grid-template-columns:1fr 1fr;align-items:center}
  html[data-pqv-density=touch]{
   #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview{--mdr-row:max(44px,2.15em)}
   #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrTravel{grid-template-columns:repeat(2,minmax(44px,1fr)) minmax(50px,1.20fr) repeat(2,minmax(44px,1fr));gap:2px}
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview :is(.mdrTravel button,#pqcaMdStop):disabled{opacity:.48;cursor:default}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview :is(.mdrTravel>button,#pqcaMdStop,#pqcaMdOpen,.mdrQuantity input[type=number],.mdrQuantity select,.mdrOptions select){min-height:var(--mdr-row)!important}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrQuantity>label{min-width:0;width:auto;max-width:100%;box-sizing:border-box}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab.mdReview .mdrQuantity>label>:is(input[type=number],select){width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box}

  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact{
    --mdc-cols:minmax(62px,1.34fr) minmax(42px,1fr) minmax(38px,.82fr) minmax(55px,1.14fr);
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact>.mdcRow{
   display:grid;grid-template-columns:var(--mdc-cols);gap:4px;
   align-items:center;padding:2px 0;margin:0;width:100%;min-width:0;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact>.mdcHeader{
   padding:2px 0;border-bottom:1px solid var(--line);font-size:.92em;font-weight:600;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcName{grid-column:1!important}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcScale{grid-column:2}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcCone{grid-column:3}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcOrigin{grid-column:4}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact label.mdcName{
   display:flex;flex-wrap:nowrap;align-items:center;min-height:var(--mdr-row);margin:0;gap:3px;font-weight:500;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact label.mdcName:has(input){font-size:.92em}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcRow>span:not(.mdcName){text-align:center}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcRow>label>input[type=number]{padding-inline:3px;text-align:center}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcRow select{padding-inline:4px}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact:not(:has(.mdrForce>.mdcScale:not(.pqvPluginUiFiltered))) .mdcHeader>.mdcScale,
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact:not(:has(.mdrForce>.mdcCone:not(.pqvPluginUiFiltered))) .mdcHeader>.mdcCone{visibility:hidden}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcCharge{
   display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;gap:4px;padding:3px 0;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcCharge>label:first-child{
   grid-column:1;min-height:var(--mdr-row);font-weight:500;margin:0;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcCharge>label:has(input[type=number]){
   grid-column:2;grid-template-columns:minmax(0,1fr) minmax(40px,.78fr);gap:3px;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcChargeLabels{
   grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:6px;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcChargeLabels>label{
   display:flex;align-items:center;min-height:var(--mdr-row);margin:0;
  }
  @media(max-width:350px){
   #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact{
    --mdc-cols:minmax(52px,1.4fr) minmax(37px,1fr) minmax(33px,.9fr) minmax(49px,1.2fr);
   }
   #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact>.mdcRow{gap:3px}
  }
  html[data-pqv-density=touch]{
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcRow input[type=number]{appearance:textfield}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcRow input[type=number]::-webkit-inner-spin-button,
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcRow input[type=number]::-webkit-outer-spin-button{appearance:none;margin:0}
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcOrigin:has(select){position:relative}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcOrigin:has(select)::after{
   content:"";position:absolute;right:5px;top:50%;border:solid currentColor;border-width:0 1px 1px 0;padding:2px;
   transform:translateY(-65%) rotate(45deg);pointer-events:none;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcOrigin>select{
   appearance:none;padding:0 12px 0 4px;font-size:.96em;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcCharge{grid-template-columns:max-content minmax(0,1fr)}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcCharge>label:first-child{
   display:flex;flex-wrap:nowrap;align-items:center;gap:3px;font-size:.92em;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcCharge>label:has(input[type=number]){
   font-size:.92em;grid-template-columns:minmax(0,1fr) minmax(32px,.72fr);
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact:not(:has(.mdrForce>.mdcScale:not(.pqvPluginUiFiltered),.mdrForce>.mdcCone:not(.pqvPluginUiFiltered)))>.mdcRow{
   grid-template-columns:minmax(0,1fr) minmax(58px,.8fr);
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact:not(:has(.mdrForce>.mdcScale:not(.pqvPluginUiFiltered),.mdrForce>.mdcCone:not(.pqvPluginUiFiltered)))>.mdcRow>.mdcOrigin{
   grid-column:2;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact .mdcHeader>:is(.mdcScale,.mdcCone){display:revert}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact:not(:has(.mdrForce>.mdcScale:not(.pqvPluginUiFiltered))) .mdcHeader>.mdcScale,
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdCompact:not(:has(.mdrForce>.mdcCone:not(.pqvPluginUiFiltered))) .mdcHeader>.mdcCone{display:none}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdrLoadAlert:not([hidden]){grid-column:1/-1;overflow-wrap:anywhere;color:var(--pqv-ui-ink,var(--ink));background:var(--pqv-ui-soft,#f0ecf8);border-radius:6px;padding:5px 6px}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab .mdrSeek>input[type=range]{height:var(--mdr-row)!important;width:100%!important;min-width:0}
  #controlPanel.panel.pqNavActive .cameraReview{
   --crH:max(28px,2.15em);--crValue:minmax(0,51%);--crHelp:25px;
  }
  #controlPanel.panel.pqNavActive .cameraReview .crField:not(.pqvPluginUiFiltered){
   display:grid!important;grid-template-columns:minmax(0,1fr) var(--crValue);align-items:center;
   gap:5px;width:100%;min-width:0;flex:1 1 100%;margin:0;box-sizing:border-box;
  }
  #controlPanel.panel.pqNavActive .cameraReview .crField.crHelpField:not(.pqvPluginUiFiltered){grid-template-columns:minmax(0,1fr) minmax(0,calc(51% - var(--crHelp) - 5px)) var(--crHelp)}
  #controlPanel.panel.pqNavActive .cameraReview .crHelpField>.helpBtn{justify-self:end;margin:0}
  #controlPanel.panel.pqNavActive .cameraReview :is(.crField,.crResponse,.crLens) :is(input[type=number],select){
   width:100%!important;min-width:0!important;max-width:100%!important;margin:0;min-height:var(--crH)!important;box-sizing:border-box;
  }
  #controlPanel.panel.pqNavActive .cameraReview .crResponse{
   width:100%;min-width:0;display:grid;grid-template-columns:1fr 1fr;column-gap:8px;row-gap:4px;padding:5px 0 1px;
  }
  #controlPanel.panel.pqNavActive .cameraReview .crKey{grid-column:1/-1;font-weight:600;color:var(--pqv-ui-ink,var(--ink))}
  #controlPanel.panel.pqNavActive .cameraReview .crResponse>label:not(.pqvPluginUiFiltered){
   display:grid!important;grid-template-columns:minmax(0,1fr) minmax(4.8em,60%);align-items:center;gap:4px;margin:0;min-width:0;
  }
  #controlPanel.panel.pqNavActive .cameraReview .crOrbitLimit{width:100%;min-width:0}
  #controlPanel.panel.pqNavActive .cameraReview .crPivotActions{
   display:flex;flex-wrap:wrap;gap:5px;width:100%;
  }
  #controlPanel.panel.pqNavActive .cameraReview .crPivotActions>button{margin:0;min-height:var(--crH)}
  #controlPanel.panel.pqNavActive .cameraReview .crLens{
   display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;
  }
  #controlPanel.panel.pqNavActive .cameraReview .crLens>label:not(.pqvPluginUiFiltered){
   display:grid!important;grid-template-columns:1fr;gap:3px;min-width:0;margin:0;
  }
  html[data-pqv-density=touch]{
   #controlPanel.panel.pqNavActive .cameraReview{--crH:max(44px,2.15em);--crHelp:32px}
   #controlPanel.panel.pqNavActive .cameraReview .crField:has(select){--crValue:minmax(0,57%)}
   #controlPanel.panel.pqNavActive .cameraReview .crField.crHelpField:not(.pqvPluginUiFiltered){grid-template-columns:minmax(0,1fr) minmax(0,calc(57% - var(--crHelp) - 5px)) var(--crHelp)}
  }
  #controlPanel.panel.pqNavActive .cameraReview .crField:has(#orthoScale){grid-template-columns:minmax(0,1fr) minmax(0,70%)}
  html[data-pqv-density=touch]{
   #controlPanel.panel.pqNavActive .cameraReview .crField:has(select){--crValue:minmax(0,63%)}
   #controlPanel.panel.pqNavActive .cameraReview .crField.crHelpField:not(.pqvPluginUiFiltered){grid-template-columns:minmax(0,1fr) minmax(110px,52%) 26px}
   #controlPanel.panel.pqNavActive .cameraReview .crField select{padding-inline:6px 3px}
  }
  @media(max-width:350px){
   #controlPanel.panel.pqNavActive .cameraReview .crField.crHelpField:not(.pqvPluginUiFiltered){grid-template-columns:minmax(0,1fr) minmax(100px,51%) 24px}
  }
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview{--bzr-row:max(28px,2.15em)}
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview [data-pqv-bz-break]{
    border-top:1px solid var(--pqv-ui-line,var(--line))!important;
    border-top-left-radius:0!important;border-top-right-radius:0!important;
    margin-top:5px!important;padding-top:8px!important;
  }
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview .pqDetailStrip:not([hidden]){
    display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:3px;
  }
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview .pqDetailStrip>button{
    grid-column:span 3;min-width:0;padding-inline:3px;white-space:nowrap;
  }
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview .pqDetailStrip>button:nth-child(n+5){grid-column:span 4}
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview .bzrField{
    display:grid;grid-template-columns:minmax(0,1fr) minmax(0,52%);align-items:center;gap:5px;
    flex:1 1 100%;width:100%;margin:0;box-sizing:border-box;min-width:0;
  }
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview .bzrField.bzrHelp{
    grid-template-columns:minmax(0,1fr) minmax(0,calc(52% - 28px)) 23px;
  }
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview .bzrField>:is(select,input[type=number]){
    min-width:0!important;max-width:100%!important;width:100%!important;min-height:var(--bzr-row);margin:0;
  }
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview .bzrField>.helpBtn{margin:0;justify-self:end}
  html[data-pqv-density=touch]{
   #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview{--bzr-row:max(44px,2.15em)}
  }

  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview .bzrField>:is(#pqseekpathSymprec,#pqseekpathAngleTolerance){width:100%!important}
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview .bzrHasPreview:not(.bzrPreviewOpen) textarea{display:none!important}
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview .bzrHasPreview>.bzrToggle{min-height:var(--bzr-row)}
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview #reciprocalKPathOutputBox.bzrHasPreview:not(.bzrPreviewOpen)>.reciprocalNote{display:none}

  /* Generate, draw and export are distinct from ordinary form controls. */
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview button:is(
   #pqseekpathGenerateBtn,#twoDAnalyzeBtn,#twoDBuildBZBtn,#twoDGenerateBtn,#twoDGenerateMeshBtn,#threeDBZGenerateBtn):not(:disabled){
   background:var(--pqv-ui-soft,#ede4fa)!important;color:var(--pqv-ui-strong,#4b247e)!important;
   border:1px solid var(--pqv-ui-accent,#8a60ba)!important;font-weight:700;
  }
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview button:is(
   #twoDDrawWebGLBtn,#threeDBZDrawBtn,#reciprocalShow2DBZBtn,#reciprocalShow3DBZBtn):not(:disabled){
   background:transparent!important;color:var(--pqv-ui-strong,#4b247e)!important;
   border:1px solid var(--pqv-ui-accent,#8a60ba)!important;font-weight:600;
  }
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview button:is(
   #reciprocalExportSelectedBtn,#reciprocal2DExportSelectedBtn,#reciprocal3DExportSelectedBtn,#reciprocalExportPngBtn):not(:disabled){
   background:var(--pqv-ui-input,#fafaff)!important;color:var(--pqv-ui-ink,#252033)!important;
   border:1px solid var(--pqv-ui-muted,#746589)!important;font-weight:600;
  }
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel.bzReview button:is(
   #twoDAnalyzeBtn,#twoDBuildBZBtn,#twoDDrawWebGLBtn,#threeDBZGenerateBtn,#threeDBZDrawBtn,#twoDGenerateBtn,
   #twoDGenerateMeshBtn,#pqseekpathGenerateBtn,#reciprocalShow2DBZBtn,#reciprocalShow3DBZBtn,
   #reciprocalExportSelectedBtn,#reciprocal2DExportSelectedBtn,#reciprocal3DExportSelectedBtn,#reciprocalExportPngBtn
   ){min-height:var(--bzr-row)}
  /* Materials, MD and Objects: keep the original actionable nodes and section order. */
  #controlPanel.panel.pqNavActive :is(#materialsGroup,#pqcaOpenmxMdTab,#pqcaObjectsPanel)>.grid{
    box-sizing:border-box;min-width:0;width:100%;
    border:1px solid var(--pqv-ui-line,var(--line,#ded7ea));border-radius:9px;padding:4px 10px;gap:0;
  }
  #controlPanel.panel.pqNavActive :is(#materialsGroup,#pqcaOpenmxMdTab,#pqcaObjectsPanel)>.grid>.subgrp{
    box-sizing:border-box;flex-basis:100%;min-width:0;max-width:100%;margin:0;
    padding:10px 4px;gap:6px;background:transparent!important;
    border:0!important;border-bottom:1px solid var(--pqv-ui-line,var(--line,#ded7ea))!important;
    border-radius:0!important;box-shadow:none!important;
  }
  #controlPanel.panel.pqNavActive :is(#materialsGroup,#pqcaOpenmxMdTab,#pqcaObjectsPanel)>.grid>.subgrp:last-child{border-bottom:0!important}
  #controlPanel.panel.pqNavActive :is(#materialsGroup,#pqcaOpenmxMdTab,#pqcaObjectsPanel)>.grid>.subgrp>.subTitle{
    flex:1 1 100%;box-sizing:border-box;min-width:0;color:var(--pqv-ui-ink,var(--ink,#252033));
    background:transparent!important;border:0;padding:0;font-size:calc(var(--uiFontSize,14px) * 1);font-weight:700;line-height:1.35;
  }
  #controlPanel.panel.pqNavActive :is(#materialsGroup,#pqcaOpenmxMdTab,#pqcaObjectsPanel)>.grid>.subgrp>:is(button,select,label){
    box-sizing:border-box;min-width:0;max-width:100%;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive :is(#materialsGroup,#pqcaOpenmxMdTab,#pqcaObjectsPanel)>.grid>.subgrp>label{
    flex-wrap:wrap;
  }
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp>label:has(input[type=range]){
    display:flex;flex-basis:100%;align-items:center;gap:6px;padding-block:2px;
  }
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp>label>output{
    text-align:right;min-width:4ch;
  }
  /* Materials: shared inspector rhythm without replacing native controls. */
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp{
    --pqv-material-row:max(28px,2.15em);
    display:grid;grid-template-columns:minmax(0,1fr) max-content;
    column-gap:.55em;row-gap:.4em;
  }
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp>:is(.subTitle,.small,label:has(input[type=range])){
    grid-column:1/-1;
  }
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp>label:has(select){
    display:grid;grid-template-columns:3.2em minmax(0,1fr);align-items:center;gap:.4em;margin:0;
  }
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp>label>select{width:100%;min-inline-size:6.2em;margin:0;padding-inline-start:.35em}
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp>label:has(input[type=checkbox]){
    justify-content:flex-start;align-items:center;margin:0;min-block-size:var(--pqv-material-row);
  }
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp>label:has(input[type=color]){
    gap:.45em;justify-content:space-between;min-width:6.3em;margin:0;
  }
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp>label:has(input[type=range]){
    display:grid!important;grid-template-columns:5.8em minmax(0,1fr) 4ch;gap:.4em;
  }
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp>label>input[type=range]{width:100%;margin:0!important}
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp :is(button,select,input[type=color]){
    min-block-size:var(--pqv-material-row);
  }
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp>button{justify-self:end;margin:0}
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp:has(>.small){border-bottom:0!important}
  html[data-pqv-density=touch]{
    #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp{
      --pqv-material-row:max(44px,2.15em);row-gap:2px;
    }
    #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp>label:has(select){
      grid-template-columns:3.2em minmax(0,1fr);
    }
    #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp>label:has(input[type=range]){
      padding-block:0!important;margin:0!important;min-block-size:var(--pqv-material-row);
    }
    #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp input[type=range]{
      block-size:var(--pqv-material-row)!important;min-block-size:var(--pqv-material-row);
    }
    #controlPanel.panel.pqNavActive #materialsGroup>.grid>.subgrp input[type=color]{min-inline-size:44px}
  }
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.small[role="status"]:not(:empty),
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab>.grid>.status,
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel #pqcaObjStatus:not(:empty){
    box-sizing:border-box;flex:1 1 100%;min-width:0;max-width:100%;
    border:0;border-radius:7px;background:var(--pqv-ui-soft,#f0ecf8);
    color:var(--pqv-ui-ink,#453755);padding:6px 7px;margin:5px 0;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive #materialsGroup>.grid>.small[role="status"]:empty,
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel #pqcaObjStatus:empty{display:none}
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab #pqcaMdOpen{
    margin:7px 8px 7px 0;align-self:center;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab #pqcaMdFileName{
    flex:1 1 140px;align-self:center;min-width:0;max-width:100%;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab #pqcaMdFrame{
    flex:1 1 min(220px,72%);box-sizing:border-box;min-width:54px;max-width:100%;
  }
  #controlPanel.panel.pqNavActive #pqcaOpenmxMdTab #pqcaMdFrameCount{
    flex:0 1 auto;align-self:center;font-variant-numeric:tabular-nums;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel #pqcaObjAdd{
    color:var(--pqv-ui-strong,#5b2f98)!important;background:var(--pqv-ui-soft,#f3ebff)!important;
    border-color:var(--pqv-ui-line,#dacaed)!important;
  }
  #controlPanel.panel.pqNavActive #pqcaObjectsPanel #pqcaObjDelete{
    color:var(--pqv-objects-danger-ink,#862d45)!important;
    background:var(--pqv-objects-danger-fill,#fff7fa)!important;
    border-color:var(--pqv-objects-danger-line,#ebc9d4)!important;
  }
  html[data-pqv-ui-theme=midnight] #controlPanel.panel.pqNavActive #pqcaObjectsPanel{
    --pqv-objects-danger-ink:#ffb2c7;--pqv-objects-danger-fill:#30212d;--pqv-objects-danger-line:#643846;
  }

  /* Blender Export: one action and its actual result; retain the parent and controller. */
  #controlPanel.panel.pqNavActive #blenderExportGroup>.grid {
    box-sizing:border-box;width:100%;min-width:0;align-items:flex-start;
    flex-direction:column;gap:8px;padding:10px 7px;
  }
  #controlPanel.panel.pqNavActive #blenderExportGroup #pqvExportForBlender,
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel #sendToSpeckBtn,
  #controlPanel.panel.pqNavActive #pqcaWebXRPanel #pqcaWebXRButton:not(:disabled) {
    background:var(--pqv-ui-soft,#f3ebff)!important;color:var(--pqv-ui-strong,#5b2f98)!important;
    border-color:var(--pqv-ui-line,#dacaed)!important;font-weight:650;
  }
  #controlPanel.panel.pqNavActive #blenderExportGroup [role=status]:empty{display:none!important}
  /* Speck: structure settings, distinct actions, and opt-in details. */
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel #pqcaSpeckBridgeFoldTab[open]{
    border:0!important;background:transparent!important;box-shadow:none!important;
    min-width:0;width:100%;margin:0;padding:0;
  }
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel #pqcaSpeckBridgeFoldTab[open]>summary{display:none!important}
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel #pqcaSpeckBridgeControls{
    display:grid;grid-template-columns:minmax(0,1fr);align-items:stretch;
    gap:0;padding:6px 7px;container-type:inline-size;
  }
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel :is(.pqvSpeckStructure,.pqvSpeckActions,.pqvSpeckAdvanced){
    display:flex;flex-direction:column;align-items:stretch;gap:.35em;min-width:0;
  }
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel .pqvSpeckStructure>strong{
    font-size:1em;font-weight:700;margin:0 0 .1em;color:var(--pqv-ui-ink,inherit);
  }
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel :is(.pqvSpeckChecks,.pqvSpeckFrame,.pqvSpeckDiagnostics){
    display:flex;align-items:center;min-width:0;gap:.35em .65em;flex-wrap:wrap;
  }
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel .pqvSpeckFrame{flex-wrap:nowrap}
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel .pqvSpeckFrame>span:first-child{min-width:4.1em;}
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel .pqvSpeckFrame>.miniNum{
    box-sizing:border-box;min-width:0;width:min(4.5em,21%);flex:0 1 4.5em;
    font-variant-numeric:tabular-nums;
  }
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel :is(.pqvSpeckChecks,.pqvSpeckStructure,.pqvSpeckAdvanced) label{
    box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;gap:.35em;min-width:0;
    margin:0;min-height:var(--pqv-inspector-row,28px);
  }
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel .pqvSpeckActions{
    border-top:1px solid var(--pqv-ui-line,var(--line,#ded7ea));padding-block:.55em;margin-top:.35em;
  }
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel .pqvSpeckActions>button{
    width:100%;margin:0;text-align:left;font-weight:650;
  }
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel .pqvSpeckActions>button span{margin-inline-end:.35em;}
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel .pqvSpeckAdvanced:not([open])>:not(summary){display:none!important}
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel .pqvSpeckAdvanced>summary{
    cursor:pointer;min-height:var(--pqv-inspector-row,28px);
    align-content:center;color:var(--pqv-ui-muted,#4d465b);font-weight:600;
  }
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel .pqvSpeckAdvanced[open]{padding-bottom:.45em;}
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel #pqcaSpeckUrl{flex:1 1 12em;width:100%;min-width:0;max-width:100%;}
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel .pqvSpeckUnavailable{color:var(--pqv-ui-muted,#4d465b);}
  #controlPanel.panel.pqNavActive #pqcaSpeckPanel #pqcaSpeckBridgeControls #pqcaSpeckStatus{
    border-radius:0;border-top:1px solid var(--pqv-ui-line,var(--line,#ded7ea))!important;
    background:transparent!important;padding:.5em 0 0;
  }
  @container (max-width:230px){
    #controlPanel.panel.pqNavActive #pqcaSpeckPanel .pqvSpeckFrame{column-gap:.35em}
    #controlPanel.panel.pqNavActive #pqcaSpeckPanel .pqvSpeckFrame>span:first-child{min-width:3.2em}
  }
  html[data-pqv-density=touch]{
    #controlPanel.panel.pqNavActive #pqcaSpeckPanel :is(.pqvSpeckChecks,.pqvSpeckStructure,.pqvSpeckAdvanced) label,
    #controlPanel.panel.pqNavActive #pqcaSpeckPanel .pqvSpeckAdvanced>summary{
      min-height:max(44px,var(--pqv-inspector-row,28px));
    }
  }
  /* WebXR: one live status and one native action in the active navigator. */
  #controlPanel.panel.pqNavActive #pqcaWebXRPanel .pqvXRBody{
    box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr);
    align-items:stretch;min-width:0;width:100%;gap:.6em;padding:.45em .55em .7em;
    border:0!important;border-radius:0!important;box-shadow:none!important;background:transparent!important;
  }
  #controlPanel.panel.pqNavActive #pqcaWebXRPanel .pqvXRBody #pqcaWebXRStatus{
    --pqv-xr-dot:var(--pqv-ui-muted,#796e86);
    box-sizing:border-box;display:block;min-width:0;min-height:0;width:100%;
    margin:0;padding:0 0 0 1.15em;position:relative;border:0!important;
    background:transparent!important;line-height:1.42;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive #pqcaWebXRPanel .pqvXRBody #pqcaWebXRStatus::before{
    content:"";position:absolute;inset-inline-start:0;inset-block-start:.46em;
    width:.5em;height:.5em;border-radius:50%;background:var(--pqv-xr-dot);
  }
  #controlPanel.panel.pqNavActive #pqcaWebXRPanel .pqvXRBody #pqcaWebXRStatus[data-state=ready]{
    --pqv-xr-dot:var(--pqv-ui-strong,#5b2f98);
  }
  #controlPanel.panel.pqNavActive #pqcaWebXRPanel .pqvXRBody #pqcaWebXRStatus[data-state=active]{--pqv-xr-dot:#388368}
  #controlPanel.panel.pqNavActive #pqcaWebXRPanel .pqvXRBody #pqcaWebXRStatus[data-state=error]{--pqv-xr-dot:#b05e35}
  #controlPanel.panel.pqNavActive #pqcaWebXRPanel .pqvXRState{font-weight:650;}
  #controlPanel.panel.pqNavActive #pqcaWebXRPanel .pqvXRDetail:not([hidden]){
    display:block;color:var(--pqv-ui-muted,#4d465b);margin-top:.2em;
  }
  #controlPanel.panel.pqNavActive #pqcaWebXRPanel .pqvXRBody #pqcaWebXRButton{
    width:100%;min-height:var(--pqv-inspector-row,28px);margin:0;text-align:left;font-weight:650;
  }
  #controlPanel.panel.pqNavActive #pqcaWebXRPanel .pqvXRBody #pqcaWebXRButton:disabled{
    color:var(--pqv-ui-muted,#4d465b)!important;opacity:.65;cursor:default;
  }
  #controlPanel.panel.pqNavActive #pqcaWebXRPanel .pqvXRBody:has([data-state=active]) #pqcaWebXRButton:not(:disabled){
    background:transparent!important;color:var(--pqv-ui-ink,#352747)!important;
  }
  html[data-pqv-density=touch]{
    #controlPanel.panel.pqNavActive #pqcaWebXRPanel .pqvXRBody #pqcaWebXRButton{min-height:max(44px,var(--pqv-inspector-row,28px));}
  }
  /* Keymap: keep the original controls in both the overview and category views. */
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap]{container-name:pqv-keymap;container-type:inline-size;}
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] .pqDetailStrip:not([hidden]){
    display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:2px;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] .pqDetailStrip>button{
    min-width:0;min-height:var(--pqv-inspector-row,28px);padding:.25em .13em;
    white-space:normal;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] .pqDetailStrip>button[aria-pressed=true]{
    background:var(--pqv-ui-soft,#f3ebff)!important;color:var(--pqv-ui-strong,#5b2f98)!important;
    box-shadow:inset 0 -2px var(--pqv-ui-accent,#8e5acb);font-weight:650;
  }
  #controlPanel .pqvKeymapHeading,#controlPanel .pqvKeymapOverview{display:none}
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap]>.grid>.foldTab.pqNavFlat{
    width:100%;min-width:0;border:0!important;border-radius:0!important;
    padding:0;background:transparent!important;box-shadow:none!important;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap]>.grid>.foldTab.pqNavFlat>summary{display:none!important}
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] [data-pqv-keymap-tab=All] .pqvKeymapHeading{
    display:block;margin:.65em .55em .18em;font-size:1em;font-weight:650;color:var(--pqv-ui-muted,#4d465b);
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] [data-pqv-keymap-tab=All] .pqvKeymapOverview{
    display:flex;justify-content:space-between;gap:.4em;align-items:baseline;
    width:100%;box-sizing:border-box;padding:.45em .55em .1em;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] .pqvKeymapOverview>span{
    color:var(--pqv-ui-muted,#4d465b);font-size:.87em;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] .keymapCategoryBox{
    box-sizing:border-box;width:100%;min-width:0;gap:0;padding:.2em .55em;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] .keymapCategoryBox>.small{
    display:block;line-height:1.4;overflow-wrap:anywhere;margin:0 0 .35em;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] .keymapCategoryBox>label{
    box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,9.6em);
    align-items:center;flex:none!important;width:100%;min-width:0;column-gap:.55em;
    padding:.2em 0;white-space:normal;overflow-wrap:anywhere;
    border-top:1px solid var(--pqv-ui-line,var(--line,#ded7ea));
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] .keymapInput{
    width:100%!important;min-width:0;box-sizing:border-box;font-variant-numeric:tabular-nums;
    background:var(--pqv-ui-input,#faf8fd)!important;color:var(--pqv-ui-ink,#252033)!important;
    border:1px solid var(--pqv-ui-line,var(--line,#ded7ea))!important;border-radius:6px;
    padding-inline:.5em;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] .keymapInput:focus{
    outline:2px solid var(--pqv-ui-strong,#5b2f98);outline-offset:-2px;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] .foldTab[data-pq-section=Files]>.foldTabBody{
    display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.45em;
    padding:.35em .55em;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] .foldTab[data-pq-section=Files] button{
    width:100%;min-width:0;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] #resetKeymapBtn{
    grid-row:2;grid-column:1/-1;margin-top:.3em;color:var(--pqv-ui-muted,#4d465b)!important;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] #importKeymapBtn{grid-row:1;grid-column:1}
  #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] #exportKeymapBtn{grid-row:1;grid-column:2}
  @container pqv-keymap (max-width:300px){
    #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] .pqDetailStrip:not([hidden]){
      grid-template-columns:repeat(4,minmax(0,1fr));
    }
    #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] .keymapCategoryBox>label{
      grid-template-columns:minmax(0,1fr) minmax(0,52%);
    }
  }
  html[data-pqv-density=touch]{
    #controlPanel.panel.pqNavActive [data-pqv-parent=keymap] :is(.pqDetailStrip>button,.keymapInput,.foldTab[data-pq-section=Files] button){
      min-height:max(44px,var(--pqv-inspector-row,28px));
    }
  }
  #controlPanel.panel.pqNavActive :is(#blenderExportGroup,#pqcaSpeckPanel,#pqcaWebXRPanel,[data-pqv-parent=keymap])
    button:not(.grpToggle,.helpBtn,.pqDetailStrip *,.pqvUsageHelp *),
  #controlPanel.panel.pqNavActive :is(#pqcaSpeckPanel,[data-pqv-parent=keymap]) :is(select,input:not([type]),input[type=text],input[type=number]){
    min-height:var(--pqv-inspector-row,28px);max-width:100%;box-sizing:border-box;
  }
  #controlPanel.panel.pqNavActive :is(#blenderExportGroup [role=status],#pqcaSpeckStatus,#pqcaWebXRStatus,[data-pqv-parent=debug-status] #renderStatus):not([hidden],.hidden,.pqvPluginUiFiltered){
    box-sizing:border-box;display:block;flex:1 1 100%;width:100%;min-width:0;max-width:100%;
    border:0!important;border-radius:7px;background:var(--pqv-ui-soft,#f0ecf8)!important;
    color:var(--pqv-ui-ink,#453755)!important;line-height:1.45;padding:7px 9px;
    white-space:normal;overflow-wrap:anywhere;
  }
  #controlPanel.panel.pqNavActive [data-pqv-parent=debug-status]>.grid{padding:8px 5px;}
  /* Selection: readouts, visual properties, and coordinate editing stay in their existing sections. */
  html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel>.grp>.grid{
    box-sizing:border-box;min-width:0;width:100%;align-items:stretch;gap:8px;
  }
  html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel .grid :is(.coordBox,.measureBlock,.subgrp){
    box-sizing:border-box;min-width:0;max-width:100%;width:100%;flex:1 1 100%;
    background:transparent!important;border:0!important;
    border-top:1px solid var(--pqv-ui-line,var(--line,#ded7ea))!important;
    border-radius:0!important;padding:8px 0;box-shadow:none!important;
  }
  html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel .grid :is(.subTitle,.selectedAtomColorDetails>summary){
    padding-inline:3px;background:transparent!important;border:0!important;
    font-size:calc(var(--uiFontSize,14px) * 1);font-weight:700;
  }
  html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel .grid :is(.subgrp,.measureBlock,.coordBox)>*{
    min-width:0;max-width:100%;
  }
  html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel .grid :is(.subgrp,.atomVisualToolbar) :is(button,input:not([type=checkbox]),select){
    box-sizing:border-box;min-height:max(28px,2.15em);max-width:100%;
  }
  html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel .grid :is(.status,.small,.coordBox){
    white-space:normal;overflow-wrap:anywhere;
  }
  html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel .grid :is(#selectionCount,#coordEditStatus,#atomVisualStatus,#isoPickPanelInfo){
    box-sizing:border-box;flex:1 1 100%;width:100%;min-width:0;max-width:100%;
    padding:7px 9px;border:0!important;border-radius:7px;
    background:var(--pqv-ui-soft,#f0ecf8)!important;color:var(--pqv-ui-ink,#453755)!important;
  }
  html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel .selectedAtomColorDetails[open]>label{
    box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:5px 8px;flex-wrap:wrap;
    width:100%;margin-block:4px;
  }
  html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel .selectedAtomColorDetails #selectedAtomColor{
    width:44px;max-width:100%;
  }
  html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel .grid :is(#applyXYZCoordBtn,#applyFracCoordBtn,#applySelectedAtomColorBtn){
    background:var(--pqv-ui-soft,#f3ebff)!important;color:var(--pqv-ui-strong,#5b2f98)!important;font-weight:650;
  }
  html[data-pqv-density=touch]{
    html:not([data-pqv-ui-theme=legacy]) #selectionPanel.panel .grid :is(.subgrp,.atomVisualToolbar) :is(button,input:not([type=checkbox]),select){min-height:max(44px,2.15em);}
  }

  /* The unified reciprocal-space Setup has a separate tolerance input. */
  #controlPanel.panel.pqNavActive #reciprocalUnifiedPanel :is(#pqseekpathSymprec,#pqseekpathAngleTolerance){
    width:min(100%,calc(8ch + 24px))!important;
    min-width:0;
  }

  </style><nav aria-label="Control navigator" class="pqNavRail" hidden></nav><div id="pqvSceneLayers" class="pqNavLayers" role="group" aria-label="Scene Layers" hidden></div>`;
  top.append(host);
  const [rail,layers]=host.querySelectorAll(".pqNavRail,.pqNavLayers");
  let current="",signature="";
  const svg=pluginSvg;
  const title=root.querySelector(":scope > summary b");
  if(title&&!title.querySelector("svg"))title.insertAdjacentHTML("afterbegin",svg("atom"));
  const titleText=[...(title?.childNodes||[])].find(n=>n.nodeType===3&&n.textContent.trim()==="Control Panel");
  if(titleText){
    const suffix=doc.createElement("span");
    suffix.className="pqNavTitleSuffix";
    suffix.textContent=" Panel";
    titleText.textContent="Control";titleText.after(suffix);
  }
  if(title)title.title="Control Panel";
  const input=find(root,"controlSearchInput");
  if(input)input.placeholder="Search settings";
  setControlSearchOpen(root,!!input?.value.trim());
  function add(parent,label,fn){
    const b=doc.createElement("button");b.type="button";b.textContent=label;b.title=label;b.setAttribute("aria-label",label);
    b.onclick=e=>{
      // The popout client handles trusted Navigator fold openings with the registered fold token.
      if(doc===document||!(b.dataset.navKey||b.closest(".pqDetailStrip")&&b.dataset.section))e.stopPropagation();
      fn();
    };parent.append(b);return b;
  }
  const press=(b,on)=>b.setAttribute("aria-pressed",String(on));
  let namesOpen=false;
  function syncRailNames(){
    rail.toggleAttribute("data-show-names",namesOpen);
    press(namesButton,namesOpen);
  }
  function closeRailNames(){
    namesOpen=false;
    syncRailNames();
  }
  const namesButton=add(rail,"Plugin names",()=>{
    if(namesOpen){closeRailNames();return;}
    namesOpen=true;
    syncRailNames();
  });
  namesButton.className="pqNavLabelsToggle";
  function railIcon(button,icon,label){
    const text=doc.createElement("span");
    text.setAttribute("aria-hidden","true");
    text.textContent=label;
    button.title=label;
    button.innerHTML=svg(icon);
    button.append(text);
  }
  railIcon(namesButton,"menu","Plugin names");
  const dismissRailNames = event => {
    if(!rail.isConnected){doc.removeEventListener("click",dismissRailNames,true);return;}
    if(namesOpen&&!event.composedPath().includes(rail))closeRailNames();
  };
  doc.addEventListener("click",dismissRailNames,true);
  rail.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&(namesOpen)){
      closeRailNames();e.stopPropagation();
    }
  });
  function clearSearch(){
    if(find(root,"controlSearchBox")?.hidden===false)find(root,"pqvControlSearchToggle")?.click();
    clearSearchReveal(root,state);
  }
  const scene=add(rail,"Scene Layers",()=>{
    closeRailNames();
    clearSearch();
    layers.hidden=!layers.hidden;
    refresh();root.scrollTop=0;
  });
  scene.setAttribute("aria-controls",layers.id);
  railIcon(scene,"layers","Scene Layers");
  function thumbnail(id){
    const colors={showAtoms:"#eb5261",showBonds:"#70849e",pqviewerShowIsoPositive:find(root,"pqviewerIsoPositiveColor")?.value,pqviewerShowIsoNegative:find(root,"pqviewerIsoNegativeColor")?.value};
    const tint=/^#[a-f0-9]{6}$/i.test(colors[id])?colors[id]:id.includes("Negative")?"#11b9bb":"#8b48ef";
    const ball=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/><circle cx="'+(x-r*.28)+'" cy="'+(y-r*.34)+'" r="'+r*.3+'" fill="white" opacity=".55"/>';
    let shape;
    if(id==="showStructure"||id==="showBonds"||id==="showAtoms"){
      shape=(id==="showAtoms"?"":'<path d="M7 15L18 6l11 9" stroke="#718296" stroke-width="3"/>')+ball(7,15,4,"#7696c4")+ball(18,7,6,"#eb5163")+ball(29,15,4,"#7696c4");
    }else if(id.includes("Iso")||id.includes("Lagrange")){
      shape=ball(11,11,9,tint)+ball(24,11,9,tint);
    }else if(id.includes("Slice")){
      shape='<path d="M1 18L9 4h26l-8 14Z" fill="#29c8c8"/><path d="M9 18L17 4h10l-8 14Z" fill="#ffcb46"/><ellipse cx="18" cy="11" rx="5" ry="3" fill="#f05075"/>';
    }else return svg(({showCell:"supercell",showAxes:"local-symmetry",showPolyhedra:"polyhedra",showAtomLabels:"keymap",pqviewerShowField:"vector"})[id]||"layers");
    return '<svg width="36" height="22" viewBox="0 0 36 22" aria-hidden="true">'+shape+'</svg>';
  }
  const inspector=doc.createElement("div");
  inspector.className="pqIsoTabs";
  inspector.setAttribute("role","group");
  inspector.setAttribute("aria-label","Isosurface settings");
  const footer=doc.createElement("div");
  footer.className="pqIsoActions";
  let page="Geometry";
  const sections={
    Geometry:{ShowIso:"Visible",IsoVolumeSelect:"Iso cube",IsoValue:"Isovalue",ShowIsoPositive:"Positive",ShowIsoNegative:"Negative",PeriodicIso:"Periodic",IsoGaussian:"Gaussian",IsoGaussianSigma:"Sigma"},
    Color:{ColorVolumeSelect:"Color cube",IsoColorMode:"Coloring",IsoOpacity:"Opacity",IsoPositiveColor:"Positive",IsoNegativeColor:"Negative"},
    Colorbar:{}
  };
  function choose(name){
    page=name;
    for(const b of inspector.children)press(b,b.textContent===name);
    for(const el of root.querySelectorAll("[data-iso-section]"))el.classList.toggle("pqIsoAway",el.dataset.isoSection!==name);
  }
  for(const name of Object.keys(sections))add(inspector,name,()=>{choose(name);root.scrollTop=0;});
  function mountIso(){
    const box=find(root,"pqvIsoCbBox"),body=box?.parentElement;
    if(!body||body===inspector.parentElement)return;
    body.prepend(inspector);
    box.dataset.isoSection="Colorbar";
    for(const [name,fields] of Object.entries(sections)){
      for(const [suffix,label] of Object.entries(fields)){
        const input=find(root,"pqviewer"+suffix),row=input?.closest("label");
        if(!row||row.closest(".foldTabBody")!==body)continue;
        row.dataset.isoSection=name;
        row.dataset.caption=label;
      }
    }
    footer.replaceChildren();
    for(const [id,label,mark] of [["pqviewerBuildIsoBtn","Build surface","layers"],["pqviewerRcpPresetBtn","RCP","rcp"]]){
      const src=find(root,id);
      if(!src)continue;
      const b=add(footer,label,()=>src.click());
      b.insertAdjacentHTML("afterbegin",svg(mark));
      const update=()=>{b.disabled=src.disabled;b.hidden=src.hidden||src.classList.contains(filtered);b.title=src.title||label;};
      update();
      new win.MutationObserver(update).observe(src,{attributes:true,attributeFilter:["disabled","hidden","class","title"]});
    }
    root.append(footer);
    choose(page);
  }
  // Group existing controls without moving them or changing their event owners.
  const layouts={
    "file-data":{"Load":"Files","CIF":"CIF","Export":"Export","Status":"Status"},
    appearance:{Renderer:"Render","Scene visibility":"Scene",Colors:"Colors",Fonts:"Fonts","3D colorbars":"Scales","Section markers":"Markers","UI Theme":"Theme"},
    "atoms-bonds":{Atoms:"Atoms","Atom appearance":"Style",Bonds:"Bonds","Periodic bond":"Bonds","Bond length":"Bonds",Labels:"Labels"},
    polyhedra:{Coordination:"Geometry","Polyhedra network":"Network",Advanced:"Lighting"},
    neighborGraphPanel:{Usage:"Help",Build:"Build",Coordination:"Results",Selected:"Selection / Export"},
    supercell:{Replication:"Repeat",Integer:"Matrix",Display:"Display"},
    md:{Playback:"Playback",Options:"Options",Physical:"Quantities"},
    "camera-view":{Projection:"View",Navigation:"Controls",Pivot:"Controls",Gizmo:"Controls","Camera parameters":"Camera",Notes:"Help"},
    reciprocal:{Usage:"Help",Setup:"Setup","k-path":"k-path","2D Brillouin":"2D BZ","3D Brillouin":"3D BZ",Export:"Export"},
    unfolding:{Usage:"Help",Search:"Search",Candidate:"Candidates",Viewer:"Overlay",Preview:"Export"},
    builder:{Create:"Atoms",Grouping:"Groups",Transform:"Transform","Structure editing":"Edit",Cell:"Cell","Atom numbering":"Atoms","Fix atoms":"Atoms",Help:"Help"},
    crystalBuilderPanel:{Prototype:"Crystal",Lattice:"Lattice",Build:"Build"},
    surfaceBuilderPanel:{Usage:"Help",Miller:"Plane",Slab:"Slab",termination:"Termination","adsorption-site":"Sites",Adsorbate:"Sites",Export:"Export"},
    interface:{Usage:"Help",Mode:"Setup",Structures:"Setup",Surface:"Surface",Lattice:"Match",Interface:"Registry",Build:"Build",Status:"Build",NEGF:"NEGF"},
    objects:{Add:"Add","Object list":"List",Transform:"Transform",JSON:"JSON","Object history":"History"},
    keymap:{View:"View",Selection:"Select",Edit:"Edit",Atom:"Atoms",Help:"Help",Import:"Files"},
    field:{Source:"Source",Connection:"Source",Volumetric:"Source",Crop:"Crop",Isosurface:"Isosurface",Slice:"Slice","Field glyphs":"Field glyphs",Lagrange:"Lagrange",Bader:"Bader"},
    pqvSlicePanel:{Window:"Source",Source:"Source",Plane:"Plane","2D scalar":"Map",Linked:"2Dmap"},
    baderAnalysisTab:{Source:"Source",Basin:"Basin",Atomic:"Atoms",Critical:"Topology",Bond:"Topology","Bader–Lagrange":"Compare",Field:"Integrate",Surface:"Surface"},
    lagrangeSurfaceTab:{"Lagrange surface":"Surface",Advanced:"Clipping","Lagrange points":"Points",Pair:"Pairs"},
    pqvCropPanel:{Targets:"Common",Common:"Common",Isosurface:"Iso",Field:"Glyphs",Atom:"Atoms",Bond:"Bonds"},
    glyphs:{"3D Vector":"Colorbar",Tensor:"Tensor",Value:"Clipping"}
  };
  const helpInPopover=new Set(["neighborGraphPanel","camera-view","reciprocal","unfolding","builder","surfaceBuilderPanel","interface"]);
  const tabStates=new WeakMap();
  const flatDetails=new Set();
  function openGroup(group){
    if(!group.classList.contains("grpCollapsed"))return;
    group.classList.remove("grpCollapsed");
    const toggle=group.querySelector(":scope > h4 > .grpToggle");
    if(toggle){toggle.textContent="−";toggle.setAttribute("aria-expanded","true");}
  }
  function flattenDetails(row){
    flatDetails.add(row);
    if(!row.open)row.open=true;
  }
  function protectFlatFold(e){
    const heading=e.target.closest?.("summary,h4");
    if(!heading||e.target.closest("button,input,select,textarea,a,label"))return;
    const parent=heading.parentElement;
    if((root.classList.contains("pqModern")&&root.open&&parent===root)||
       (root.classList.contains("pqNavActive")&&
        (parent.parentElement===root&&parent.matches(".grp")||parent.matches("details.pqNavFlat")))){
      e.preventDefault();e.stopImmediatePropagation();
    }
  }
  root.addEventListener("click",protectFlatFold,true);
  // Detached panel patches and legacy commands can still change a fold state.
  const foldObserver=new win.MutationObserver(records=>{
    if(!root.classList.contains("pqNavActive"))return;
    for(const {target} of records){
      if(target.parentElement===root&&target.matches(".grp:not(.pqNavExcluded)")&&!target.classList.contains(filtered))openGroup(target);
      if(target.matches("details.pqNavFlat,#spglibAnalyzerPanel.pqSymInspectorActive > .grid > details.foldTab")&&!target.open)target.open=true;
    }
  });
  foldObserver.observe(root,{subtree:true,attributes:true,attributeFilter:["class","open"]});
  function sectionName(el,id){
    if(!el.matches("details,.subgrp")||!Object.hasOwn(layouts,id))return "";
    const heading=el.querySelector(":scope > summary,:scope > .subTitle")?.textContent.trim().replace(/^(?:<|\d+\.\s*)/,"")||"";
    const prefix=Object.keys(layouts[id]).find(k=>heading.startsWith(k));
    return prefix?layouts[id][prefix]:"";
  }
  function detailTabs(grid,id,nested=false){
    if(!grid||!Object.hasOwn(layouts,id))return;
    const entries=[];
    for(const el of grid.children){
      const name=sectionName(el,id);
      if(name)entries.push([el,name]);
    }
    const isKeymap=id==="keymap";
    const names=[...new Set(entries.filter(([el,name])=>!(name==="Help"&&helpInPopover.has(id))&&!el.hidden&&!el.classList.contains(filtered)&&el.style.display!=="none").map(([,name])=>name))];
    let state=tabStates.get(grid);
    if(!state){
      if(names.length<2)return;
      const strip=doc.createElement("div");
      strip.className="pqTabs pqDetailStrip";
      strip.dataset.layout=id;
      strip.setAttribute("role","group");
      strip.setAttribute("aria-label",isKeymap?"Keymap sections":"Settings sections");
      if(nested)grid.prepend(strip);else grid.before(strip);
      state={strip,choice:"All",signature:""};
      tabStates.set(grid,state);
    }
    const {strip}=state;
    strip.hidden=names.length<2;
    if(!names.includes(state.choice))state.choice="All";
    const next=names.join("|");
    if(state.signature!==next){
      state.signature=next;
      strip.replaceChildren();
      for(const name of ["All",...names]){
        const btn=add(strip,name,()=>{
          state.choice=name;
          clearSearchReveal(root,states.get(root));
          refresh();
          if(name!=="All"){
            for(const row of grid.children)if(row.matches("details")&&row.dataset.pqSection===name)row.open=true;
          }
          const delta=strip.getBoundingClientRect().top-top.getBoundingClientRect().bottom;
          if(delta<0||delta>100){
            const anchor=nested?grid.closest("details")?.querySelector(":scope > summary"):grid.parentElement.querySelector(":scope > h4");
            root.scrollTop+=(anchor||strip).getBoundingClientRect().top-top.getBoundingClientRect().bottom-12;
          }
        });
        btn.dataset.section=name;
      }
    }
    for(const b of strip.children)press(b,b.dataset.section===state.choice);
    const reciprocalAll=id==="reciprocal"&&state.choice==="All";
    let previousSection="";
    for(const [el,name] of entries){
      el.dataset.pqSection=name;
      const onlyInFiles=isKeymap&&name==="Files";
      const duplicateUsage=(id==="reciprocal"||id==="unfolding")&&name==="Help";
      el.classList.toggle("pqSectionAway",duplicateUsage||(state.choice==="All"?onlyInFiles:state.choice!==name));
      const visible=reciprocalAll&&!duplicateUsage&&!el.hidden&&!el.classList.contains(filtered)&&el.style.display!=="none";
      el.toggleAttribute("data-pqv-bz-break",visible&&!!previousSection&&previousSection!==name);
      if(visible)previousSection=name;
      if(isKeymap&&!onlyInFiles&&!el.querySelector(":scope > .pqvKeymapHeading")){
        const heading=doc.createElement("h5");
        heading.className="pqvKeymapHeading";heading.textContent=name==="Select"?"Selection":name;
        el.querySelector(":scope > summary")?.after(heading);
      }
      if(!strip.hidden&&el.matches("details"))flattenDetails(el);
    }
    if(isKeymap){
      if(grid.dataset.pqvKeymapTab!==state.choice)grid.dataset.pqvKeymapTab=state.choice;
      let intro=grid.querySelector(":scope > .pqvKeymapOverview");
      if(!intro){
        intro=doc.createElement("div");intro.className="pqvKeymapOverview";
        intro.innerHTML="<strong>All shortcuts</strong><span></span>";
        grid.prepend(intro);
      }
      const inputs=grid.querySelectorAll(".keymapCategoryBox input.keymapInput");
      const count=inputs.length+" actions";
      if(intro.lastElementChild.textContent!==count)intro.lastElementChild.textContent=count;
      for(const input of inputs)if(input.placeholder!=="Unassigned")input.placeholder="Unassigned";
      const ids=[["importKeymapBtn","Import JSON"],["exportKeymapBtn","Export JSON"],["resetKeymapBtn","Reset to defaults"]];
      for(const [key,label] of ids){const control=find(grid,key);if(control&&control.textContent!==label)control.textContent=label;}
    }
    return state.choice;
  }
  let interfaceMatch=null,interfaceMatchMode="compact";
  function restoreInterfaceMatchTable(box){
    for(const cell of box.querySelectorAll("th[data-ib-legacy-header]")){
      cell.textContent=cell.dataset.ibLegacyHeader;delete cell.dataset.ibLegacyHeader;cell.removeAttribute("scope");
    }
    for(const radio of box.querySelectorAll('input[name="ibCandidate"][id^="ibMatchCandidate-"]')){
      radio.removeAttribute("id");radio.removeAttribute("aria-label");
    }
    for(const label of box.querySelectorAll("label[data-ib-row-label]"))label.replaceWith(...label.childNodes);
  }
  function layoutInterfaceMatch(active){
    const box=find(root,"ibCandidates"),findButton=find(root,"ibFindBtn"),host=box?.parentElement;
    if(interfaceMatch&&(!active||interfaceMatch.box!==box)){
      interfaceMatch.dispose();
      interfaceMatch=null;
    }
    if(!host||!findButton||interfaceMatch)return;
    // A detached panel can start from a clone of the mounted main panel.
    if(host.hasAttribute("data-ib-match")){
      const settings=host.querySelector(":scope > .ibMatchSettings");
      for(const label of settings?.querySelectorAll("label")??[])host.insertBefore(label,settings);
      for(const node of host.querySelectorAll(":scope > [data-ib-match-ui]"))node.remove();
      restoreInterfaceMatchTable(box);host.removeAttribute("data-ib-match");
    }
    if(!active)return;
    const labels=["ibMaxMat","ibMaxArea","ibMaxStrain","ibMaxAngle","ibRotStep","ibMaxRot"]
      .map(id=>find(root,id)?.closest("label"));
    if(labels.some(label=>!label||label.parentElement!==host))return;
    const settings=doc.createElement("details");
    settings.className="foldTab ibMatchSettings";
    settings.innerHTML='<summary><span>Match settings</span><span class="ibMatchChevron" aria-hidden="true"></span></summary><div class="foldTabBody"></div>';
    host.insertBefore(settings,labels[0]);
    settings.lastElementChild.append(...labels);
    const bar=doc.createElement("div");
    bar.className="ibMatchBar";
    bar.innerHTML='<b role="status"></b><div class="ibMatchModes" role="group" aria-label="Candidate table view"><button type="button" data-mode="compact">Compact</button><button type="button" data-mode="full">Full table</button></div>';
    host.insertBefore(bar,box);
    const hint=doc.createElement("span");
    hint.className="ibMatchHint small";
    hint.textContent="Scroll table for all columns";
    box.after(hint);
    const details=doc.createElement("details");
    details.className="foldTab ibMatchSelected";
    details.innerHTML='<summary><b></b><span class="ibMatchDetailsLabel">Details</span><span class="ibMatchChevron" aria-hidden="true"></span></summary><div class="foldTabBody"></div>';
    const selection=details.querySelector("summary>b");
    hint.after(details);
    for(const node of [settings,bar,hint,details])node.dataset.ibMatchUi="";
    const cols=[["Score",2],["Mean / max strain (%)",3],["Strain ε₁₁",4],["Strain ε₂₂",5],["Strain ε₁₂",6],["Area mismatch (%)",7],["Rotation (°)",8],["Matrix A",9],["Matrix B",10]];
    const headLabels=["","ID","Score","Mean / max %","ε₁₁","ε₂₂","ε₁₂","Area Δ %","Rot. °","Matrix A","Matrix B"];
    const modeButtons=[...bar.querySelectorAll("button")];
    let lastFullX=0;
    function update(){
      const head=box.querySelector("tr");
      for(const [i,cell] of Array.from(head?.cells??[]).entries()){
        if(cell.hasAttribute("data-ib-legacy-header"))continue;
        cell.dataset.ibLegacyHeader=cell.textContent;
        cell.textContent=headLabels[i]??cell.textContent;cell.scope="col";
      }
      const radios=[...box.querySelectorAll('input[name="ibCandidate"]')];
      radios.forEach((radio,i)=>{
        if(radio.closest("label[data-ib-row-label]"))return;
        // Associated labels make every cell activate the native radio, including in the popout.
        radio.id="ibMatchCandidate-"+i;
        radio.setAttribute("aria-label",radio.value);
        for(const cell of radio.closest("tr").cells){
          const label=doc.createElement("label");
          label.htmlFor=radio.id;label.dataset.ibRowLabel="";
          label.append(...cell.childNodes);
          if(cell.cellIndex===3){
            const value=label.textContent,slash=value.indexOf("/");
            if(slash!==-1)label.replaceChildren(value.slice(0,slash+1),doc.createElement("wbr"),value.slice(slash+1));
          }
          cell.append(label);
        }
      });
      const row=radios.find(r=>r.checked)?.closest("tr");
      const id=row?.cells[1].textContent;
      bar.firstElementChild.textContent=radios.length===1?"1 candidate":radios.length+" candidates";
      bar.hidden=!radios.length;
      hint.hidden=interfaceMatchMode!=="full"||box.scrollWidth<=box.clientWidth+1;
      details.hidden=!row;
      if(!row||!id){selection.textContent="";details.lastElementChild.replaceChildren();return;}
      selection.textContent="Selected · "+id;
      const values=cols.map(([name,index])=>{
        const field=doc.createElement("span"),key=doc.createElement("b");
        key.textContent=name+": ";
        field.append(key,row.cells[index].textContent);
        return field;
      });
      details.lastElementChild.replaceChildren(...values);
    }
    function setMode(next){
      if(interfaceMatchMode==="full"&&next!=="full")lastFullX=box.scrollLeft;
      interfaceMatchMode=next;
      host.dataset.ibMatch=next;
      for(const button of modeButtons)press(button,button.dataset.mode===next);
      box.scrollLeft=next==="full"?lastFullX:0;
      update();
    }
    for(const button of modeButtons)button.onclick=e=>{e.stopPropagation();setMode(button.dataset.mode);};
    const observer=new win.MutationObserver(update);
    observer.observe(box,{childList:true});
    const sizeObserver=new win.ResizeObserver(()=>{hint.hidden=interfaceMatchMode!=="full"||box.scrollWidth<=box.clientWidth+1;});
    sizeObserver.observe(box);
    function preserveFocus(e){
      const radio=e.target;
      if(!radio.matches('input[name="ibCandidate"]'))return;
      const focused=doc.activeElement===radio,x=box.scrollLeft,y=box.scrollTop;
      win.queueMicrotask(()=>{
        if(!box.isConnected||box.contains(radio))return;
        box.scrollLeft=x;box.scrollTop=y;
        if(focused)box.querySelector('input[name="ibCandidate"]:checked')?.focus({preventScroll:true});
      });
    }
    box.addEventListener("change",preserveFocus,true);
    interfaceMatch={box,dispose(){
      observer.disconnect();sizeObserver.disconnect();box.removeEventListener("change",preserveFocus,true);
      restoreInterfaceMatchTable(box);
      for(const label of labels)host.insertBefore(label,settings);
      for(const el of [settings,bar,hint,details])el.remove();
      host.removeAttribute("data-ib-match");
    }};
    setMode(interfaceMatchMode);
  }
  let interfaceOther=null,ibRegistryMode="compact";
  function clearInterfaceOther(panel){
    if(!panel)return;
    const moved=new Map([...panel.querySelectorAll("[data-ibx-node]")].map(e=>[e.dataset.ibxNode,e]));
    for(const marker of panel.querySelectorAll("template[data-ibx-slot]")){
      const node=moved.get(marker.dataset.ibxSlot);
      if(node){marker.replaceWith(node);delete node.dataset.ibxNode;}else marker.remove();
    }
    for(const node of panel.querySelectorAll("[data-ibx-text]")){
      const value=node.dataset.ibxText;
      if(node.tagName==="LABEL")node.firstChild.nodeValue=value;else node.textContent=value;
      delete node.dataset.ibxText;
    }
    for(const node of panel.querySelectorAll("[data-ibx-aria]")){
      const original=JSON.parse(node.dataset.ibxAria);
      if(original===null)node.removeAttribute("aria-label");else node.setAttribute("aria-label",original);
      delete node.dataset.ibxAria;
    }
    for(const radio of panel.querySelectorAll('input[name="ibRegistry"][data-ibx-radio]')){
      radio.removeAttribute("id");radio.removeAttribute("aria-label");delete radio.dataset.ibxRadio;
    }
    for(const label of panel.querySelectorAll("[data-ibx-row-label]"))label.replaceWith(...label.childNodes);
    for(const node of panel.querySelectorAll("[data-ibx-ui]"))node.remove();
    for(const node of panel.querySelectorAll("[data-ibx-host],[data-ibx-flat],[data-ibx-registry-mode]")){
      node.removeAttribute("data-ibx-host");node.removeAttribute("data-ibx-flat");node.removeAttribute("data-ibx-registry-mode");
    }
    panel.removeAttribute("data-ibx-mounted");panel.removeAttribute("data-ibx-all");
  }
  function layoutInterfaceOther(active,choice){
    const panel=find(root,"pqcaInterfaceBuilderPanel");
    if(interfaceOther&&(!active||panel!==interfaceOther.panel)){
      interfaceOther.dispose();interfaceOther=null;
    }
    if(!panel)return;
    if(!interfaceOther&&panel.hasAttribute("data-ibx-mounted"))clearInterfaceOther(panel);
    if(!active)return;
    panel.toggleAttribute("data-ibx-all",choice==="All");
    if(interfaceOther)return;
    const grid=panel.querySelector(":scope > .grid"), registry=find(root,"ibRegistryBox");
    const field=id=>find(root,id)?.closest("label");
    const host=id=>find(root,id)?.closest(".foldTabBody");
    const surface=host("ibAh"),reg=host("ibDistance"),build=host("ibApplyMode"),negf=host("ibNegfAxis"),help=panel.querySelector(".ibUsage");
    if(!grid||!surface||!reg||!build||!negf||!help||!registry)return;
    let slot=0;
    function move(node,target){
      if(!node)return;
      const mark=doc.createElement("template"),id=String(++slot);
      mark.dataset.ibxSlot=id;node.dataset.ibxNode=id;node.before(mark);target.append(node);
    }
    function ui(parent,tag,cls="",label=""){
      const node=doc.createElement(tag);node.className=cls;node.dataset.ibxUi="";node.textContent=label;parent.append(node);return node;
    }
    function rename(node,label){
      if(!node)return;
      const isLabel=node.tagName==="LABEL";
      if(isLabel&&node.firstChild?.nodeType!==3)return;
      node.dataset.ibxText=isLabel?node.firstChild.nodeValue:node.textContent;
      if(isLabel)node.firstChild.nodeValue=label+" ";else node.textContent=label;
    }
    function aria(node,label){
      node.dataset.ibxAria=JSON.stringify(node.getAttribute("aria-label"));node.setAttribute("aria-label",label);
    }
    function group(parent,title,classes="ibx-fields"){
      const wrapper=ui(parent,"div","ibx-section");
      if(title)ui(wrapper,"h5","ibx-heading",title);
      return ui(wrapper,"div",classes);
    }
    function disclosure(parent,title){
      const wrap=ui(parent,"details","ibx-quiet");
      const summary=ui(wrap,"summary","",title);
      ui(summary,"span","ibx-chevron").setAttribute("aria-hidden","true");
      return ui(wrap,"div","ibx-fields");
    }
    function controls(parent,ids){
      for(const [id,label] of ids){
        const item=field(id);rename(item,label);move(item,parent);
      }
    }
    function exportRows(parent,outputs){
      const list=group(parent,"Export","ibx-export-list");
      for(const [id,label,verb] of outputs){
        const button=find(root,id);
        if(!button)continue;
        const row=ui(list,"div","ibx-export-row");
        ui(row,"span","",label);aria(button,button.textContent);rename(button,verb);move(button,row);
      }
    }
    for(const [node,key] of [[surface,"surface"],[reg,"registry"],[build,"build"],[negf,"negf"],[help,"help"]]){
      node.dataset.ibxHost=key;
    }
    panel.dataset.ibxMounted="";
    for(const [id,name] of [["A","A · Bottom / substrate"],["B","B · Top / film"]]){
      const slab=field("ibSlab"+id), side=slab?.closest(".subgrp");
      if(!side)continue;
      side.dataset.ibxHost="side";
      rename(side.querySelector(":scope > .subTitle"),name);
      const plane=group(side,"Miller indices","ibx-plane");
      for(const k of ["h","k","l"])move(field("ib"+id+k),plane);
      controls(side,[["ibSlab"+id,"Slab thickness (Å)"],["ibTerm"+id,"Termination"],["ibPattern"+id,"Pattern"]]);
    }
    controls(group(reg,"Geometry"),[["ibDistance","Interface distance (Å)"],["ibVacuum","Vacuum (Å)"],["ibShiftU","Shift u · fractional"],["ibShiftV","Shift v · fractional"]]);
    controls(disclosure(reg,"Contact settings"),[["ibMergeTol","Merge distance (Å)"],["ibContactWarn","Contact warning (Å)"]]);
    const scan=disclosure(reg,"Scan settings");scan.classList.add("ibx-paired");
    controls(scan,[["ibRegU","Grid u"],["ibRegV","Grid v"],["ibDistMin","d min (Å)"],["ibDistMax","d max (Å)"],["ibDistSteps","d steps"]]);
    move(find(root,"ibScanBtn"),reg);
    const bar=ui(reg,"div","ibx-reg-bar"), count=ui(bar,"h5","ibx-heading","Registry results");
    const modes=ui(bar,"div","ibx-modes");
    modes.setAttribute("role","group");modes.setAttribute("aria-label","Registry table view");
    const comp=ui(modes,"button","","Compact"),full=ui(modes,"button","","Full table");comp.type=full.type="button";
    move(registry,reg);
    const regState=ui(reg,"p","ibx-note");
    const apply=group(build,"Apply to viewer");
    controls(apply,[["ibApplyMode","Mode"]]);
    const buildSource=ui(build,"p","ibx-note");
    const buildEffect=ui(build,"p","ibx-note");
    move(find(root,"ibBuildBtn"),build);
    const status=find(root,"ibStatus");
    if(status){status.closest(".statusTab")?.setAttribute("data-ibx-flat","");move(status,build);}
    exportRows(build,[["ibCsvBtn","Lattice candidates","CSV"],["ibRegCsvBtn","Registry results","CSV"],["ibJsonBtn","Built interface","JSON"],["ibReportBtn","Report","Copy"]]);
    for(const child of negf.querySelectorAll(":scope > .subgrp"))child.dataset.ibxFlat="";
    const geom=group(negf,"Device geometry");
    ui(geom,"p","ibx-note","Source: stored interface result, otherwise current viewer.");
    controls(geom,[["ibNegfAxis","Transport axis"]]);
    const lengths=ui(geom,"div","ibx-fields ibx-paired");
    controls(lengths,[["ibNegfLeftLen","Left PL (Å)"],["ibNegfRightLen","Right PL (Å)"],["ibNegfBuffer","Center buffer (Å)"],["ibNegfCutoff","Cutoff (Å)"]]);
    controls(disclosure(negf,"OpenMX metadata"),[["ibNegfCalcName","Calculation name"],["ibNegfHksLeft","Left HKS"],["ibNegfHksRight","Right HKS"]]);
    move(find(root,"ibNegfBuildBtn"),negf);
    ui(negf,"p","ibx-note","Replaces the current viewer structure.");
    move(find(root,"ibNegfStatus"),negf);
    exportRows(negf,[["ibNegfLeftBtn","Left lead SCF","DAT"],["ibNegfRightBtn","Right lead SCF","DAT"],["ibNegfBlockBtn","Device block","DAT"],["ibNegfJsonBtn","Device data","JSON"],["ibNegfCopyBtn","NEGF report","Copy"]]);
    ui(negf,"p","ibx-note","Exports reuse the last generated device if present. These are starting models and templates, not transport results.");
    const negfNote=negf.querySelector(":scope > [data-ibx-flat] > .small");
    if(negfNote)move(negfNote,negf);
    const steps=[
      ["Setup","Choose the interface type and load both structures."],
      ["Surface","Set Miller indices, slab thickness and termination."],
      ["Match","Find lattice matches and select a candidate."],
      ["Registry","Set distance, vacuum and shifts; scan if needed."],
      ["Build","Choose Replace or Append, build, then inspect."],
      ["Export","Save the candidate tables, interface JSON or report."],
      ["NEGF","Build a starting device and check OpenMX templates."]
    ];
    const originalHelp=[...help.children];
    ui(help,"h5","ibx-heading","Interface Builder workflow");
    const guide=ui(help,"ol","ibx-guide");
    for(const [name,desc] of steps){
      const step=ui(guide,"li","");
      ui(step,"b","",name);ui(step,"span","",desc);
    }
    const ref=disclosure(help,"Parameter reference");
    for(const node of originalHelp)move(node,ref);
    const mode=find(root,"ibApplyMode");
    function updateEffect(){
      buildEffect.textContent=mode?.value==="append"?"Adds the built interface to the current viewer.":"Replaces the current viewer structure.";
    }
    function updateRegistry(){
      const radios=[...registry.querySelectorAll('input[name="ibRegistry"]')];
      radios.forEach((radio,i)=>{
        if(radio.hasAttribute("data-ibx-radio"))return;
        radio.dataset.ibxRadio="";radio.id="ibRegistryUi-"+i;radio.setAttribute("aria-label",radio.value);
        for(const cell of radio.closest("tr").cells){
          const label=doc.createElement("label");label.dataset.ibxRowLabel="";label.htmlFor=radio.id;
          label.append(...cell.childNodes);cell.append(label);
        }
      });
      const selected=radios.find(r=>r.checked);
      modes.hidden=!radios.length;
      count.textContent=radios.length?radios.length+" registry results":"Registry results";
      regState.textContent=selected?"Build uses "+selected.value+". Selecting a row fills u, v and distance.":"Build uses the geometry fields when no scan row is selected.";
      buildSource.textContent=selected?"Registry: "+selected.value+" overrides manual u, v and distance.":"Registry: manual u, v and distance.";
    }
    function setTable(next){
      ibRegistryMode=next;registry.dataset.ibxRegistryMode=next;registry.scrollLeft=0;
      press(comp,next==="compact");press(full,next==="full");
    }
    comp.onclick=e=>{e.stopPropagation();setTable("compact");};
    full.onclick=e=>{e.stopPropagation();setTable("full");};
    const observer=new win.MutationObserver(updateRegistry);observer.observe(registry,{childList:true});
    mode?.addEventListener("change",updateEffect);
    updateEffect();setTable(ibRegistryMode);updateRegistry();
    interfaceOther={panel,dispose(){
      observer.disconnect();mode?.removeEventListener("change",updateEffect);clearInterfaceOther(panel);
    }};
  }
  let neighborInspector=null;
  function clearNeighborInspector(panel){
    const nodes=new Map([...panel.querySelectorAll("[data-pq-ng-node]")].map(e=>[e.dataset.pqNgNode,e]));
    for(const marker of panel.querySelectorAll("template[data-pq-ng-slot]")){
      const node=nodes.get(marker.dataset.pqNgSlot);
      if(node){marker.replaceWith(node);delete node.dataset.pqNgNode;}else marker.remove();
    }
    for(const node of panel.querySelectorAll("[data-pq-ng-text]")){
      const original=node.dataset.pqNgText;
      if(node.tagName==="LABEL")node.firstChild.nodeValue=original;else node.textContent=original;
      delete node.dataset.pqNgText;
    }
    for(const node of panel.querySelectorAll("[data-pq-ng-aria]")){
      const original=JSON.parse(node.dataset.pqNgAria);
      if(original===null)node.removeAttribute("aria-label");else node.setAttribute("aria-label",original);
      delete node.dataset.pqNgAria;
    }
    for(const el of panel.querySelectorAll("[data-pq-ng-ui]"))el.remove();
    panel.removeAttribute("data-pq-ng-inspector");
  }
  function layoutNeighborGraph(active){
    const panel=find(root,"neighborGraphPanel");
    if(neighborInspector&&(!active||neighborInspector!==panel)){
      clearNeighborInspector(neighborInspector);neighborInspector=null;
    }
    if(!panel||neighborInspector===panel)return;
    if(panel.hasAttribute("data-pq-ng-inspector"))clearNeighborInspector(panel);
    if(!active)return;
    const build=find(root,"ngBuildBtn")?.closest(".foldTabBody");
    const selection=find(root,"ngSelectionInfo")?.closest(".foldTabBody");
    if(!build||!selection)return;
    let i=0;
    function ui(parent,tag,cls="",text=""){
      const node=doc.createElement(tag);node.className=cls;node.dataset.pqNgUi="";node.textContent=text;parent.append(node);return node;
    }
    function move(node,target){
      if(!node)return;
      const anchor=doc.createElement("template"),id=String(++i);
      anchor.dataset.pqNgSlot=id;node.dataset.pqNgNode=id;node.before(anchor);target.append(node);
    }
    function relabel(node,text){
      if(!node||node.firstChild?.nodeType!==3)return;
      node.dataset.pqNgText=node.firstChild.nodeValue;
      if(node.tagName==="LABEL")node.firstChild.nodeValue=text+" ";
      else{
        node.dataset.pqNgAria=JSON.stringify(node.getAttribute("aria-label"));
        node.setAttribute("aria-label",node.textContent);node.textContent=text;
      }
    }
    function field(id,target,text){
      const node=find(root,id)?.closest("label");
      if(text)relabel(node,text);
      move(node,target);
    }
    function action(id,target,text){
      const node=find(root,id);if(text)relabel(node,text);move(node,target);
    }
    function extra(parent,title){
      const wrap=ui(parent,"details","ngQuiet");
      const heading=ui(wrap,"summary","",title);
      ui(heading,"span","ngChevron").setAttribute("aria-hidden","true");
      return ui(wrap,"div","ngFields");
    }
    panel.dataset.pqNgInspector="";
    const main=ui(build,"div","ngFields ngCore");
    field("ngMethod",main,"Method");
    field("ngCutoff",main,"Fixed cutoff (Å)");
    field("ngPeriodic",main);
    const distances=extra(build,"Distance settings");
    for(const [id,name] of [["ngCovalentScale","Covalent scale"],["ngCovalentSkin","Skin (Å)"],["ngMaxCutoff","Max cutoff (Å)"],["ngCrystalTol","CrystalNN tolerance"]])field(id,distances,name);
    const periodic=extra(build,"Periodic options");
    field("ngSelfImages",periodic);field("ngMaxImageRange",periodic,"Max image range");
    const actions=ui(build,"div","ngActions");
    action("ngClearBtn",actions,"Clear");
    action("ngBuildBtn",actions,"Build graph");
    move(find(root,"ngStatus"),build);
    move(find(root,"ngSelectionInfo"),selection);
    ui(selection,"h5","ngSectionTitle","Select neighbors");
    const shells=ui(selection,"div","ngShells");
    ui(shells,"b","","Exact shell");ui(shells,"b","","Include seed");
    action("ngFirstShellBtn",shells,"1st shell only");
    action("ngSeedFirstShellBtn",shells,"Seed + 1st");
    action("ngSecondShellBtn",shells,"2nd shell only");
    action("ngSeedSecondShellBtn",shells,"Seed + up to 2nd");
    ui(selection,"h5","ngSectionTitle","Export");
    const formats=ui(selection,"div","ngFormats");
    action("ngExportCsvBtn",formats,"Edge CSV");
    action("ngExportJsonBtn",formats,"Graph JSON");
    neighborInspector=panel;
  }
  let crystalInspector=null;
  function clearCrystalLayout(panel){
    const nodes=new Map([...panel.querySelectorAll("[data-pq-cb-node]")].map(e=>[e.dataset.pqCbNode,e]));
    for(const mark of panel.querySelectorAll("template[data-pq-cb-slot]")){
      const node=nodes.get(mark.dataset.pqCbSlot);
      if(node){mark.replaceWith(node);delete node.dataset.pqCbNode;}else mark.remove();
    }
    for(const node of panel.querySelectorAll("[data-pq-cb-text]")){
      if(node.tagName==="LABEL")node.firstChild.nodeValue=node.dataset.pqCbText;
      else node.textContent=node.dataset.pqCbText;
      delete node.dataset.pqCbText;
    }
    for(const node of panel.querySelectorAll("[data-pq-cb-aria]")){
      const name=JSON.parse(node.dataset.pqCbAria);
      if(name===null)node.removeAttribute("aria-label");else node.setAttribute("aria-label",name);
      delete node.dataset.pqCbAria;
    }
    for(const node of panel.querySelectorAll("[data-pq-cb-hidden],[data-pq-cb-native-title]")){
      node.removeAttribute("data-pq-cb-hidden");node.removeAttribute("data-pq-cb-native-title");
    }
    for(const node of panel.querySelectorAll("[data-pq-cb-ui]"))node.remove();
    panel.removeAttribute("data-pq-cb-layout");
  }
  function layoutCrystalBuilder(active){
    const panel=find(root,"crystalBuilderPanel");
    if(crystalInspector&&(!active||crystalInspector.panel!==panel)){
      crystalInspector.dispose();crystalInspector=null;
    }
    if(!panel||crystalInspector?.panel===panel)return;
    if(panel.hasAttribute("data-pq-cb-layout"))clearCrystalLayout(panel);
    if(!active)return;
    const get=id=>find(root,"crystalBuilder"+id);
    const kind=get("Prototype"),formula=get("Formula"),mode=get("Mode");
    const crystal=kind?.closest(".subgrp"),lattice=get("A")?.closest(".subgrp"),build=mode?.closest(".subgrp");
    if(!crystal||!lattice||!build||!formula)return;
    const repeats=["Nx","Ny","Nz"].map(get);
    if(repeats.some(node=>!node))return;
    let i=0;
    function ui(parent,tag,cls="",text=""){
      const node=doc.createElement(tag);node.className=cls;node.dataset.pqCbUi="";node.textContent=text;parent.append(node);return node;
    }
    function move(node,parent){
      if(!node)return;
      const mark=doc.createElement("template"),id=String(++i);
      mark.dataset.pqCbSlot=id;node.dataset.pqCbNode=id;node.before(mark);parent.append(node);
    }
    function title(parent,name,help){
      const row=ui(parent,"div","cbTitle");ui(row,"h5","",name);
      if(help)move(panel.querySelector('.helpBtn[data-help="'+help+'"]'),row);
    }
    function rename(node,value){
      if(!node||node.firstChild?.nodeType!==3)return;
      if(node.tagName==="LABEL"){
        node.dataset.pqCbText=node.firstChild.nodeValue;node.firstChild.nodeValue=value?value+" ":"";
      }else{
        node.dataset.pqCbText=node.textContent;node.textContent=value;
      }
    }
    function field(id,parent,text){
      const label=get(id)?.closest("label");
      if(text!==undefined)rename(label,text);
      move(label,parent);return label;
    }
    function row(parent,columns=""){
      return ui(parent,"div","cbFields"+(columns?" "+columns:""));
    }
    function aria(node,name){
      node.dataset.pqCbAria=JSON.stringify(node.getAttribute("aria-label"));node.setAttribute("aria-label",name);
    }
    panel.dataset.pqCbLayout="";
    for(const group of [crystal,lattice,build])group.querySelector(":scope > .subTitle")?.setAttribute("data-pq-cb-native-title","");
    title(crystal,"Prototype","crystalPrototype");
    field("Prototype",row(crystal),"");aria(kind,"Prototype");
    title(crystal,"Elements","crystalElements");
    const elements=row(crystal,"cbElements");
    const siteB=field("ElemB",elements),siteX=field("ElemX",elements);
    const siteA=field("ElemA",elements);if(siteA)elements.prepend(siteA);
    move(formula,crystal);
    title(lattice,"Lengths (Å)","crystalLattice");
    const lengths=row(lattice,"cbThree");
    for(const k of ["A","B","C"])field(k,lengths,k.toLowerCase());
    title(lattice,"Angles (°)");
    const angles=row(lattice,"cbThree");
    for(const k of ["Alpha","Beta","Gamma"])field(k,angles,({Alpha:"α",Beta:"β",Gamma:"γ"})[k]);
    const defaults=get("SetDefaults");rename(defaults,"Reset c & angles");
    move(defaults,ui(lattice,"div","cbActions"));
    ui(lattice,"p","cbNote","Uses a to set c. Leaves a and b unchanged.");
    title(build,"Repeat","crystalRepeat");
    const cells=row(build,"cbThree");
    for(const k of ["Nx","Ny","Nz"])field(k,cells,k.toLowerCase());
    const count=ui(build,"p","cbCount");count.setAttribute("role","status");
    title(build,"Apply mode","crystalMode");
    field("Mode",row(build),"");aria(mode,"Apply mode");
    const effect=ui(build,"p","cbNote");
    field("GroupName",row(build,"cbGroup"),"Group");
    move(get("Build"),ui(build,"div","cbActions"));
    move(get("Status"),build);
    function sync(){
      const k=kind.value;
      siteB?.toggleAttribute("data-pq-cb-hidden",!["nacl","cscl","zincblende","perovskite"].includes(k));
      siteX?.toggleAttribute("data-pq-cb-hidden",!["fluorite","rutile","perovskite"].includes(k));
      // Use the basis count already reported by the owner; do not duplicate the prototypes.
      const per=Number(formula.textContent.match(/\((\d+) atoms\)\s*$/)?.[1]);
      const n=repeats.map(node=>node.valueAsNumber);
      const cells=n.reduce((a,b)=>a*b,1), total=cells*per;
      const valid=Number.isSafeInteger(per)&&per>0&&n.every(i=>Number.isSafeInteger(i)&&i>0)&&Number.isSafeInteger(total);
      count.hidden=!valid;
      if(valid)count.textContent=per+" atoms/cell × "+cells+" "+(cells===1?"cell":"cells")+" = "+total+" atoms";
      effect.textContent=mode.value==="append"?"Adds atoms and keeps the current viewer cell.":"Replaces the viewer atoms and cell.";
    }
    const observer=new win.MutationObserver(sync);observer.observe(formula,{childList:true,characterData:true,subtree:true});
    panel.addEventListener("input",sync);panel.addEventListener("change",sync);
    sync();
    crystalInspector={panel,dispose(){
      observer.disconnect();panel.removeEventListener("input",sync);panel.removeEventListener("change",sync);
      clearCrystalLayout(panel);
    }};
  }
  let surfacePlaneSlab=null;
  function resetSurfacePlaneSlab(panel){
    const moved=new Map([...panel.querySelectorAll("[data-pq-ps-node]")].map(e=>[e.dataset.pqPsNode,e]));
    for(const mark of panel.querySelectorAll("template[data-pq-ps-slot]")){
      const node=moved.get(mark.dataset.pqPsSlot);
      if(node){mark.replaceWith(node);delete node.dataset.pqPsNode;}else mark.remove();
    }
    for(const node of panel.querySelectorAll("[data-pq-ps-text]")){
      if(node.firstChild?.nodeType===3)node.firstChild.nodeValue=node.dataset.pqPsText;
      else node.prepend(node.ownerDocument.createTextNode(node.dataset.pqPsText));
      delete node.dataset.pqPsText;
    }
    for(const node of panel.querySelectorAll("[data-pq-ps-matrix]")){
      node.open=node.dataset.pqPsMatrix==="open";delete node.dataset.pqPsMatrix;
    }
    for(const node of panel.querySelectorAll("[data-pq-ps-role],[data-pq-ps-mode],[data-pq-ps-off]")){
      delete node.dataset.pqPsRole;delete node.dataset.pqPsMode;delete node.dataset.pqPsOff;
    }
    for(const node of panel.querySelectorAll("[data-pq-ps-ui]"))node.remove();
    delete panel.dataset.pqPsLayout;
  }
  function layoutSurfacePlaneSlab(active){
    const panel=find(root,"surfaceBuilderPanel");
    if(surfacePlaneSlab&&(!active||surfacePlaneSlab.panel!==panel)){
      surfacePlaneSlab.dispose();surfacePlaneSlab=null;
    }
    if(!panel||surfacePlaneSlab?.panel===panel)return;
    if(panel.hasAttribute("data-pq-ps-layout"))resetSurfacePlaneSlab(panel);
    if(!active)return;
    const get=id=>find(root,"surface"+id),el=id=>get(id)?.closest("label");
    const plane=get("H")?.closest(".subgrp"),slab=get("CellPreset")?.closest(".subgrp");
    const preset=get("CellPreset"),matrix=get("Matrix00")?.closest("details");
    if(!plane||!slab||!preset||!matrix)return;
    let slot=0;
    function ui(parent,tag,cls="",name=""){
      const node=doc.createElement(tag);node.className=cls;node.dataset.pqPsUi="";node.textContent=name;parent.append(node);return node;
    }
    function move(node,parent){
      if(!node)return;
      const mark=doc.createElement("template"),id=String(++slot);
      mark.dataset.pqPsSlot=id;node.dataset.pqPsNode=id;node.before(mark);parent.append(node);
    }
    function field(id,parent,name){
      const label=el(id);
      if(label&&name&&label.firstChild?.nodeType===3){
        label.dataset.pqPsText=label.firstChild.nodeValue;label.firstChild.nodeValue=name+" ";
      }
      move(label,parent);return label;
    }
    function heading(group,helps){
      const row=ui(group,"div","psHeading");
      ui(row,"h5","subTitle",group===plane?"Miller plane":"Slab generation");
      for(const id of helps)move(group.querySelector('.helpBtn[data-help="'+id+'"]'),row);
    }
    panel.dataset.pqPsLayout="";plane.dataset.pqPsRole="plane";slab.dataset.pqPsRole="slab";
    heading(plane,["surfaceMiller","surfaceOffset"]);
    const hkl=ui(plane,"div","psHKL");
    for(const k of ["H","K","L"])field(k,hkl);
    const offset=ui(plane,"div","psOffset");
    field("Offset",offset,"Offset (Å)");field("PreviewVisible",offset);
    heading(slab,["surfaceSlab"]);
    const thickness=ui(slab,"div","psThickness");
    field("SlabThickness",thickness,"Thickness (Å)");field("SlabLayers",thickness,"Layers");
    field("CellPreset",slab,"Surface cell");
    const repeat=ui(slab,"div","psPair");
    field("RepeatU",repeat,"Repeat U");field("RepeatV",repeat,"Repeat V");
    const rootN=field("RootN",slab,"√N: N");
    const matrixTitle=ui(slab,"h5","psMatrixTitle","Surface matrix");
    matrix.dataset.pqPsMatrix=matrix.open?"open":"closed";move(matrix,slab);
    move(get("CellMessage"),slab);
    const more=ui(slab,"details","psQuiet");
    const summary=ui(more,"summary","","Rotation, matrix & tolerance");
    ui(summary,"span","psChevron").setAttribute("aria-hidden","true");
    const body=ui(more,"div","psExtra");
    const sign=field("Rotation",body,"Rotation"),candidate=field("RotationCandidate",body,"Rotation candidate");
    move(get("MatrixInfo"),body);field("MergeTol",body,"Merge tolerance (Å)");
    const actions=ui(slab,"div","psActions");
    ui(actions,"span","psNote","Replaces structure");move(get("BuildSlab"),actions);
    const sync=()=>{
      const key=preset.value,manual=key==="custom",auto=key!=="repeat"&&!manual;
      slab.dataset.pqPsMode=key;repeat.hidden=key!=="repeat";
      rootN?.toggleAttribute("data-pq-ps-off",key!=="root");
      sign?.toggleAttribute("data-pq-ps-off",!auto);candidate?.toggleAttribute("data-pq-ps-off",!auto);
      matrixTitle.hidden=!manual;
      if(manual&&!matrix.open)matrix.open=true;
    };
    preset.addEventListener("input",sync);preset.addEventListener("change",sync);sync();
    surfacePlaneSlab={panel,dispose(){
      preset.removeEventListener("input",sync);preset.removeEventListener("change",sync);resetSurfacePlaneSlab(panel);
    }};
  }
  const surfaceSitesStyle=`
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view]{
      --ts-line:var(--pqv-ui-line,#ded7ea);
      --ts-ink:var(--pqv-ui-ink,var(--ink));
      --ts-muted:var(--pqv-ui-muted,#625870);
      --ts-accent:var(--accent,#6e28c9);
      --ts-row:2.16em;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] [data-pq-ts-role]{
      display:grid;grid-template-columns:minmax(0,1fr);gap:6px;min-width:0;padding:6px 2px;
      container-type:inline-size;container-name:ts-body;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] [data-pq-ts-role]>.subTitle,
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] [data-pq-ts-role=place]>:is(.adsMolSep,.adsMolSmallNote),
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view=termination] #adsMolBox,
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view=find] [data-pq-ts-role=place],
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view=place] .tsFind{display:none!important}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] [data-pq-ts-role=place]{
      margin:0;padding:0;border:0;background:none;box-shadow:none;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] :is(.tsStack,.tsLead,.tsRun,.tsSide){
      display:grid;grid-template-columns:minmax(0,1fr);align-items:center;gap:6px;min-width:0;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] :is(.tsRun,.tsSide){grid-template-columns:minmax(0,1fr) max-content}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] [data-pq-ts-role] label:has(>:is(select,input[type=number],input[type=text])){
      display:grid;grid-template-columns:max-content minmax(0,1fr);gap:5px;min-width:0;align-items:center;margin:0;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] [data-pq-ts-role] :is(.tsSelections,.tsPlace) > label:has(> select),
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsLead>.tsStack>label{grid-template-columns:6.5em minmax(0,1fr)}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] [data-pq-ts-role] .tsSelections>label:has(>select){grid-template-columns:4em minmax(0,1fr)}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] [data-pq-ts-role] :is(select,input[type=text],input[type=number]){
      width:100%!important;min-width:0;min-height:var(--ts-row);padding-inline:5px;box-sizing:border-box;color:var(--ts-ink);
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] :is(.tsHeading,.tsActions,.tsTypes){
      display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] :is(.tsHeading,.tsSplit,.tsTypes){justify-content:space-between}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] :is(.tsHelpOnly,.tsActions:not(.tsSplit)){justify-content:flex-end}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsHeading{flex-wrap:nowrap}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsHeading>.subTitle{
      flex:1;width:auto!important;min-width:0;margin:0;padding:0;border:0!important;background:transparent!important;font-size:1.03em;font-weight:700;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] :is(.tsTypes,[data-pq-ts-role]) label:has(>input[type=checkbox]){
      display:inline-flex;align-items:center;gap:4px;margin:0;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsSwitch{
      display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px;padding:3px;
      border:1px solid var(--ts-line);border-radius:7px;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] :is(.tsSwitch,.tsActions,.tsRun) button{
      min-height:var(--ts-row);width:auto;min-width:0;margin:0;box-sizing:border-box;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsSwitch>button{
      padding-inline:3px;border:0;background:transparent;box-shadow:none;white-space:normal;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] :is(.tsSwitch>button[aria-pressed=true],#surfaceAnalyzeTermination,#surfaceGenerateSites,#adsMolPlaceSelected,#surfaceApplyVacuum){
      background:color-mix(in srgb,var(--ts-accent) 11%,transparent);color:var(--ts-accent);font-weight:700;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] :is(.tsNote,.tsCount){
      color:var(--ts-muted);font-size:.93em;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsQuiet{
      min-width:0;margin:0;padding:0;border:0!important;border-top:1px solid var(--ts-line)!important;
      border-radius:0!important;background:transparent!important;box-shadow:none!important;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsQuiet>summary{
      display:flex;align-items:center;gap:7px;min-height:var(--ts-row);margin:0;padding:0!important;
      border:0!important;background:transparent!important;box-shadow:none!important;
      color:var(--ts-ink)!important;cursor:pointer;list-style:none;font-weight:650;box-sizing:border-box;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsQuiet>summary::-webkit-details-marker,
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsQuiet>summary::before{display:none!important;content:none!important}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsQuiet>summary::after{
      content:""!important;display:block!important;position:static!important;flex:none;
      width:.42em;height:.42em;border:solid currentColor;border-width:1.5px 1.5px 0 0;
      margin:0 .4em 0 auto;opacity:.75;transform:rotate(45deg);
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsQuiet[open]>summary::after{transform:rotate(135deg)}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsQuiet:not([open])>.tsStack{display:none}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsQuiet>.tsStack{padding-block:2px 7px}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsCount{margin-inline-start:auto;font-weight:400}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .surfaceSiteIndexControls{min-width:0}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .surfaceSiteRow{overflow-wrap:anywhere}
    @container ts-body (max-width:13rem){
      #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsRunContact{grid-template-columns:minmax(0,1fr)}
      #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] .tsRunContact>button{justify-self:end}
    }
    html[data-pqv-density=touch]{
      #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view]{--ts-row:44px}
      #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-ts-view] [data-pq-ts-role] label:has(>input[type=checkbox]){min-height:44px;box-sizing:border-box}
    }
  `;
  let surfaceSitesLayout=null;
  let surfaceSitesChoice="find";
  function resetSurfaceSites(panel){
    const moved=new Map([...panel.querySelectorAll("[data-pq-ts-node]")].map(e=>[e.dataset.pqTsNode,e]));
    for(const slot of panel.querySelectorAll("template[data-pq-ts-slot]")){
      const node=moved.get(slot.dataset.pqTsSlot);
      if(node){slot.replaceWith(node);delete node.dataset.pqTsNode;}else slot.remove();
    }
    for(const node of panel.querySelectorAll("[data-pq-ts-text]")){
      const old=node.dataset.pqTsText;
      if(node.firstChild?.nodeType===3)node.firstChild.nodeValue=old;
      else node.prepend(node.ownerDocument.createTextNode(old));
      delete node.dataset.pqTsText;
    }
    for(const node of panel.querySelectorAll("[data-pq-ts-role]"))delete node.dataset.pqTsRole;
    for(const node of panel.querySelectorAll("[data-pq-ts-ui]"))node.remove();
    delete panel.dataset.pqTsView;
  }
  function layoutSurfaceSites(tab){
    const panel=find(root,"surfaceBuilderPanel");
    const choice=tab==="Termination"||tab==="Sites"?tab:"";
    if(surfaceSitesLayout&&(surfaceSitesLayout.panel!==panel||surfaceSitesLayout.choice!==choice)){
      surfaceSitesLayout.dispose();surfaceSitesLayout=null;
    }
    if(!panel||surfaceSitesLayout?.panel===panel)return;
    if(panel.hasAttribute("data-pq-ts-view"))resetSurfaceSites(panel);
    if(!choice)return;
    const get=id=>find(root,id),s=id=>get("surface"+id),a=id=>get("adsMol"+id);
    const term=s("LayerTol")?.closest(".subgrp"),sites=s("Side")?.closest(".subgrp"),ads=get("adsMolBox");
    if(choice==="Termination"&&!term||choice==="Sites"&&(!sites||!ads||!s("SelectedSite")||!s("SiteList")))return;
    let serial=0,observer;
    const ui=(host,tag,cls="",text="")=>{
      const n=doc.createElement(tag);n.className=cls;n.dataset.pqTsUi="";n.textContent=text;host.append(n);return n;
    };
    const move=(n,host)=>{
      if(!n)return;
      const mark=doc.createElement("template"),id=String(++serial);
      mark.dataset.pqTsSlot=id;n.dataset.pqTsNode=id;n.before(mark);host.append(n);return n;
    };
    const rename=(n,text,checkbox=false)=>{
      if(!n||!text||n.firstChild?.nodeType!==3||checkbox)return;
      n.dataset.pqTsText=n.firstChild.nodeValue;n.firstChild.nodeValue=text;
    };
    const field=(n,host,text)=>{const label=n?.closest("label");if(text)rename(label,text+" ");return move(label,host);};
    const action=(n,host,text)=>{rename(n,text);return move(n,host);};
    const help=(name)=>panel.querySelector('.helpBtn[data-help="'+name+'"]');
    const groupTitle=(host,text,helpName)=>{
      const heading=ui(host,"div","tsHeading");
      ui(heading,"h5","subTitle",text);move(help(helpName),heading);
    };
    const disclose=(host,text,helpName)=>{
      const box=ui(host,"details","tsQuiet"),head=ui(box,"summary","",text);
      const body=ui(box,"div","tsStack");
      if(helpName)move(help(helpName),ui(body,"div","tsHeading tsHelpOnly"));
      return {body,head};
    };
    if(choice==="Termination"){
      panel.dataset.pqTsView="termination";term.dataset.pqTsRole="termination";
      groupTitle(term,"Termination layers","surfaceTermination");
      const run=ui(term,"div","tsRun tsRunTolerance");
      field(s("LayerTol"),run,"Layer tol. (Å)");action(s("AnalyzeTermination"),run,"Analyze");
      const selections=ui(term,"div","tsStack tsSelections");
      field(s("TopTermination"),selections,"Top");
      field(s("BottomTermination"),selections,"Bottom");
      move(s("BuilderStatus"),term);
      const detail=disclose(term,"Layer details"),table=s("TerminationTable");
      move(table,detail.body);
      const vac=disclose(term,"Vacuum settings","surfaceVacuum").body;
      field(s("Vacuum"),vac,"Vacuum (Å)");field(s("VacMode"),vac,"Side");
      field(s("CenterSlab"),vac);
      move(s("ApplyVacuum"),ui(vac,"div","tsActions"));
    }else{
      sites.dataset.pqTsRole="find";ads.dataset.pqTsRole="place";
      const lead=ui(sites,"div","tsLead");
      const switcher=ui(lead,"div","tsSwitch");switcher.setAttribute("role","group");switcher.setAttribute("aria-label","Site workflow");
      const findButton=ui(switcher,"button","","Find sites"),placeButton=ui(switcher,"button","","Place adsorbate");
      findButton.type=placeButton.type="button";
      field(s("SelectedSite"),ui(lead,"div","tsStack"),"Selected site");
      const findBody=ui(sites,"div","tsStack tsFind"),placeBody=ui(ads,"div","tsStack tsPlace");
      move(ads,sites);
      const side=ui(findBody,"div","tsSide");
      field(s("Side"),side,"Side");move(help("surfaceSites"),side);
      const types=ui(findBody,"div","tsTypes");
      for(const id of ["Site_top","Site_bridge","Site_hollow3"])move(s(id)?.closest("label"),types);
      const settings=disclose(findBody,"Site options").body;
      field(s("AdsHeight"),settings,"Marker height (Å)");
      const size=ui(settings,"div","tsSide");
      field(s("MarkerSize"),size,"Marker size (Å)");move(help("surfaceMarkerSize"),size);
      field(s("BondCutoff"),settings,"Bond cutoff (Å)");
      field(s("Adsorbate"),settings,"Marker symbol");
      field(s("ElementFilter"),settings,"Element filter");
      move(s("LayerOnly")?.closest("label"),settings);
      field(s("LayerDepth"),settings,"Layer depth (Å)");field(s("SiteTol"),settings,"Site tol. (Å)");
      move(s("ShowSiteLabels")?.closest(".surfaceSiteIndexControls"),settings);
      const actions=ui(findBody,"div","tsActions tsSplit");
      action(s("ClearSites"),actions,"Clear");action(s("GenerateSites"),actions,"Generate");
      const list=disclose(findBody,"Site list"),siteList=s("SiteList"),selected=s("SelectedSite");
      const count=ui(list.head,"span","tsCount");
      move(siteList,list.body);action(s("MovePivot"),ui(list.body,"div","tsActions"),"Move pivot");
      field(a("Preset"),placeBody,"Adsorbate");
      move(get("adsMolBox")?.querySelector(".adsMolAtomControls"),placeBody);
      const contact=ui(placeBody,"div","tsRun tsRunContact");
      field(a("Height"),contact,"Height (Å)");move(a("Check"),contact);
      const options=disclose(placeBody,"Placement options").body;
      for(const [id,label] of [["Anchor","Anchor"],["Tilt","Tilt (°)"],["Azimuth","Azimuth (°)"],["MinDist","Min. gap (Å)"]])field(a(id),options,label);
      move(a("BlockClose")?.closest("label"),options);move(a("RotateGizmo"),ui(options,"div","tsActions"));
      const cover=disclose(placeBody,"Coverage").body;
      field(a("Coverage"),cover,"Pattern");
      field(a("RandomCount"),cover,"Random count");field(a("SiteMinDist"),cover,"Site spacing (Å)");
      move(a("PlacePattern"),ui(cover,"div","tsActions"));
      const place=ui(placeBody,"div","tsActions tsSplit");
      ui(place,"span","tsNote","Adds atoms");action(a("PlaceSelected"),place,"Place");move(a("Status"),placeBody);
      const sync=()=>{
        const n=selected.options.length;
        count.textContent=n+" "+(n===1?"site":"sites");
      };
      observer=new win.MutationObserver(sync);
      observer.observe(selected,{subtree:true,childList:true});sync();
      function select(view){
        surfaceSitesChoice=view;panel.dataset.pqTsView=view;
        findButton.setAttribute("aria-pressed",String(view==="find"));
        placeButton.setAttribute("aria-pressed",String(view==="place"));
      }
      findButton.addEventListener("click",()=>select("find"));
      placeButton.addEventListener("click",()=>select("place"));
      select(surfaceSitesChoice);
    }
    const css=ui(panel,"style");
    css.textContent=surfaceSitesStyle;
    surfaceSitesLayout={panel,choice,dispose(){observer?.disconnect();resetSurfaceSites(panel);}};
  }
  const surfaceOutputStyle=`
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output]{
      --out-row:2.16em;
      --out-line:var(--pqv-ui-line,#ded7ea);
      --out-ink:var(--pqv-ui-ink,var(--ink));
      --out-muted:var(--pqv-ui-muted,#625870);
      --out-accent:var(--accent,#7027ce);
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output] #adsMolBox,
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output=help] #surfaceBuilderStatus,
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output=export]:not([data-pq-output-error]) #surfaceBuilderStatus,
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output=export] [data-pq-output-export] > :is(.subTitle,label,#surfaceMovePivot),
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output=help] #surfaceUsageBox :is(summary,.surfaceUsageBody){
      display:none!important;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output] :is(.surfaceOutputRows,.surfaceQuickGuide){
      display:grid;grid-template-columns:minmax(0,1fr);gap:0;min-width:0;padding:2px;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output=export] [data-pq-output-export]{
      display:grid;grid-template-columns:minmax(0,1fr);min-width:0;padding:6px 2px;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output=help] #surfaceUsageBox,
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output=help] #surfaceUsageBox>.foldTabBody{
      display:block!important;min-width:0;margin:0;padding:0;background:transparent!important;
      border:0!important;box-shadow:none!important;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output] :is(.surfaceOutputTitle,.surfaceQuickGuide h6){
      min-width:0;margin:0;padding:0;color:var(--out-ink);font-weight:700;line-height:1.3;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output] .surfaceOutputTitle{font-size:1.03em;margin-bottom:5px}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output] .surfaceOutputRow{
      display:grid;grid-template-columns:minmax(0,1fr) max-content;align-items:center;
      gap:6px;min-width:0;padding-block:4px;color:var(--out-ink);
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output] .surfaceOutputRow+.surfaceOutputRow{
      border-top:1px solid var(--out-line);
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output] .surfaceOutputRow>span{overflow-wrap:anywhere}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output] .surfaceOutputRow>button{
      min-height:var(--out-row);width:auto;min-width:0;margin:0;padding-inline:8px;box-sizing:border-box;
      color:var(--out-accent);background:color-mix(in srgb,var(--out-accent) 11%,transparent);font-weight:700;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output] .surfaceQuickGuide section{
      padding-block:5px;min-width:0;border-bottom:1px solid var(--out-line);
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output] .surfaceQuickGuide h6{font-size:1em;margin-bottom:3px}
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output] .surfaceQuickGuide p{
      min-width:0;margin:0;line-height:1.4;overflow-wrap:break-word;
    }
    #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output] .surfaceQuickGuide .surfaceGuideTips{
      color:var(--out-muted);margin-top:7px;
    }
    html[data-pqv-density=touch]{
      #controlPanel.pqNavActive #surfaceBuilderPanel[data-pq-output]{--out-row:44px}
    }
  `;
  let surfaceOutput=null;
  function resetSurfaceOutput(panel){
    const controls=new Map([...panel.querySelectorAll("[data-pq-output-button]")].map(n=>[n.id,n]));
    for(const anchor of panel.querySelectorAll("template[data-pq-output-slot]")){
      const button=controls.get(anchor.dataset.pqOutputSlot);
      if(!button){anchor.remove();continue;}
      const [text,aria]=JSON.parse(button.dataset.pqOutputButton);
      button.textContent=text;
      if(aria===null)button.removeAttribute("aria-label");else button.setAttribute("aria-label",aria);
      delete button.dataset.pqOutputButton;anchor.replaceWith(button);
    }
    const exportGroup=panel.querySelector("[data-pq-output-export]");
    if(exportGroup)delete exportGroup.dataset.pqOutputExport;
    for(const node of panel.querySelectorAll("[data-pq-output-ui]"))node.remove();
    delete panel.dataset.pqOutput;delete panel.dataset.pqOutputError;
  }
  function layoutSurfaceOutput(tab){
    const panel=find(root,"surfaceBuilderPanel"),mode=tab==="Export"?"export":tab==="Help"?"help":"";
    if(surfaceOutput&&(surfaceOutput.panel!==panel||surfaceOutput.mode!==mode)){
      surfaceOutput.observer?.disconnect();resetSurfaceOutput(surfaceOutput.panel);surfaceOutput=null;
    }
    if(!panel||surfaceOutput?.panel===panel)return;
    if(panel.hasAttribute("data-pq-output"))resetSurfaceOutput(panel);
    if(!mode)return;
    const sites=find(root,"surfaceExportSites"),layers=find(root,"surfaceExportTermination");
    const exportGroup=sites?.closest(".subgrp");
    const help=find(root,"surfaceUsageBox");
    if(mode==="export"&&(!exportGroup||!layers)||mode==="help"&&!help)return;
    const ui=(host,tag,cls="",text="")=>{
      const n=doc.createElement(tag);n.className=cls;n.dataset.pqOutputUi="";n.textContent=text;host.append(n);return n;
    };
    let observer;
    panel.dataset.pqOutput=mode;
    ui(panel,"style","",surfaceOutputStyle);
    if(mode==="export"){
      const status=find(root,"surfaceBuilderStatus");
      // Under Export, keep native errors visible without repeating unrelated builder status.
      if(status){
        const sync=()=>panel.toggleAttribute("data-pq-output-error",/^Surface Builder error:/i.test(status.textContent.trim()));
        observer=new win.MutationObserver(sync);
        observer.observe(status,{childList:true,characterData:true,subtree:true});sync();
      }
      exportGroup.dataset.pqOutputExport="";
      const rows=ui(exportGroup,"div","surfaceOutputRows");
      ui(rows,"h5","surfaceOutputTitle","CSV export");
      for(const [button,label] of [[sites,"Adsorption sites"],[layers,"Termination layers"]]){
        const row=ui(rows,"div","surfaceOutputRow");
        ui(row,"span","",label);
        const anchor=doc.createElement("template");anchor.dataset.pqOutputSlot=button.id;
        button.dataset.pqOutputButton=JSON.stringify([button.textContent,button.getAttribute("aria-label")]);
        button.before(anchor);row.append(button);button.textContent="Download CSV";
        button.setAttribute("aria-label","Download "+label.toLowerCase()+" CSV");
      }
    }else{
      // Keep the original Usage node for All / legacy and retain the native help popup.
      const guide=ui(help.querySelector(":scope > .foldTabBody")||help,"div","surfaceQuickGuide");
      ui(guide,"h5","surfaceOutputTitle","Quick guide");
      for(const [title,lines] of surfaceHelpSteps){
        const section=ui(guide,"section");
        ui(section,"h6","",title);
        for(const line of lines)ui(section,"p","",line);
      }
      const tips=ui(guide,"div","surfaceGuideTips");
      ui(tips,"p","","Click a site label to select it.");
      ui(tips,"p","","Use Atom for a single-atom adsorbate.");
    }
    surfaceOutput={panel,mode,observer};
  }
  function pluginTabs(available,key){
    mountIso();
    if(footer.parentNode===root&&footer.nextElementSibling)root.append(footer);
    let iso=false,crop=false,slice=false,glyph=false,interfaceTab="All",surfaceTab="All";
    flatDetails.clear();
    if(!rail.hidden)for(const group of available){
      if(key(group)!==current)continue;
      openGroup(group);
      const grid=group.querySelector(":scope > .grid");
      const id=Object.hasOwn(layouts,group.id)?group.id:current;
      const choice=detailTabs(grid,id);
      if(id==="interface")interfaceTab=choice;
      if(id==="surfaceBuilderPanel")surfaceTab=choice;
      if(id!=="field"||!grid)continue;
      iso=choice==="Isosurface"&&!group.classList.contains("grpCollapsed");
      crop=choice==="Crop"&&!group.classList.contains("grpCollapsed");
      slice=choice==="Slice"&&!group.classList.contains("grpCollapsed");
      glyph=choice==="Field glyphs"&&!group.classList.contains("grpCollapsed");
      for(const row of grid.children){
        if(!row.matches("details")||row.classList.contains("pqSectionAway"))continue;
        const layout=row.dataset.pqSection==="Field glyphs"?"glyphs":row.id;
        if(Object.hasOwn(layouts,layout))detailTabs(row.querySelector(":scope > .foldTabBody"),layout,true);
      }
    }

    // Keep the original owner inputs and legacy disclosure state intact.
    const interfaceSetup=!rail.hidden&&current==="interface";
    layoutInterfaceMatch(interfaceSetup);
    layoutInterfaceOther(interfaceSetup,interfaceTab);
    layoutNeighborGraph(!rail.hidden&&current==="polyhedra"&&available.some(g=>g.id==="neighborGraphPanel"));
    layoutCrystalBuilder(!rail.hidden&&current==="builder"&&available.some(g=>g.id==="crystalBuilderPanel"));
    layoutSurfacePlaneSlab(!rail.hidden&&current==="builder"&&available.some(g=>g.id==="surfaceBuilderPanel"));
    layoutSurfaceSites(surfaceTab);
    layoutSurfaceOutput(surfaceTab);
    for(const [id,label] of [["A","A · Bottom / substrate"],["B","B · Top / film"]]){
      const row=find(root,"ibSourceBlock"+id);
      const body=row?.querySelector(":scope > .foldTabBody");
      if(!body)continue;
      let heading=body.querySelector(":scope > .ibSetupHeading");
      if(interfaceSetup){
        if(!row.hasAttribute("data-pqv-ib-setup"))row.dataset.pqvIbSetup=row.open?"open":"closed";
        if(!heading){
          heading=doc.createElement("h5");heading.className="ibSetupHeading";heading.textContent=label;
          body.prepend(heading);
        }
        flattenDetails(row);
      }else if(row.hasAttribute("data-pqv-ib-setup")){
        const open=row.dataset.pqvIbSetup==="open";
        delete row.dataset.pqvIbSetup;
        heading?.remove();
        row.open=open;
      }
    }
    for(const row of root.querySelectorAll("details.pqNavFlat"))if(!flatDetails.has(row))row.classList.remove("pqNavFlat");
    for(const row of flatDetails)row.classList.add("pqNavFlat");
    root.classList.toggle("pqIsoFocus",iso);
    isosurfaceInspectorLayout(root,iso);
    cropInspectorLayout(root,crop);
    glyphInspectorLayout(root,glyph);
    find(root,"pqvSlicePanel")?.querySelector(":scope > .foldTabBody")?.toggleAttribute("data-pqv-slice-layout",slice);
    choose(page);
  }
  const sources={showStructure:"Structure",showAtoms:"Atoms",showBonds:"Bonds",showAtomLabels:"Labels",showCell:"Cell",showAxes:"Axes",showPolyhedra:"Polyhedra",pqviewerShowIso:"Isosurface",pqviewerShowIsoPositive:"Iso +",pqviewerShowIsoNegative:"Iso −",pqviewerShowField:"Vector / Tensor",pqvSliceShowPlane3D:"Slice plane",showLagrangeSurface:"Lagrange surface"};
  const mirrors=new Map();
  function sync(){
    if(layers.hidden)return;
    for(const [id,name] of Object.entries(sources)){
      const src=find(root,id);
      let b=mirrors.get(id);
      if(!src||src.type!=="checkbox"||src.closest("."+filtered)){if(b)b.hidden=true;continue;}
      if(!b){
        b=add(layers,name,()=>{find(root,id)?.click();sync();});
        b.insertAdjacentHTML("afterbegin",thumbnail(id));
        b.firstElementChild.style.color=id.includes("Negative")?"#009f9e":"#7937ce";
        b.insertAdjacentHTML("beforeend",svg("eye"));
        mirrors.set(id,b);
      }
      if(id.includes("Iso")&&b.dataset.tint!==thumbnail(id)){b.dataset.tint=thumbnail(id);b.firstElementChild.outerHTML=b.dataset.tint;}
      b.hidden=false;b.disabled=src.disabled;press(b,src.checked);
    }
  }
  function size(){
    const uiSize=parseFloat(win.getComputedStyle(root).getPropertyValue("--uiFontSize"))||14;
    root.classList.toggle("pqNavShortTitle",root.clientWidth<Math.max(316,uiSize*22.57));
    // The fixed edge handle may still point at the pre-Navigator panel width.
    // Align that existing hit area, rather than moving or reducing the checkbox target.
    if(root.classList.contains("pqNavActive")||root.classList.contains("pqIsoInspector")||find(root,"pqvCropPanel")?.querySelector("[data-pqv-crop-layout]")||find(root,"pqvSlicePanel")?.querySelector("[data-pqv-slice-layout]")||find(root,"pqviewerFieldStatus")?.closest("[data-pqv-glyph-layout]")){
      const handle=root.__pqcaResizeHandles?.left;
      if(handle&&handle.style.display!=="none"){
        const bounds=root.getBoundingClientRect(),w=handle.offsetWidth;
        if(w>0){
          handle.style.left=(bounds.left-w/2)+"px";
          handle.style.top=bounds.top+"px";
          handle.style.height=bounds.height+"px";
        }
      }
    }

    root.style.setProperty("--pqBodyHeight",Math.max(0,root.clientHeight-top.offsetHeight-footer.offsetHeight-parseFloat(top.style.getPropertyValue("--pqvControlTopInset")||36)-22)+"px");
    const navHeight=Math.max(84,root.clientHeight-(layers.hidden?top.offsetHeight:0)-footer.offsetHeight-parseFloat(top.style.getPropertyValue("--pqvControlTopInset")||36)-10);
    rail.style.maxHeight=navHeight+"px";
    layers.style.maxHeight=navHeight+"px";
  }
  const builderModes=doc.createElement("div");
  builderModes.className="pqTabs pqvBuilderModes";
  builderModes.hidden=true;
  builderModes.setAttribute("role","group");
  builderModes.setAttribute("aria-label","Builder mode");
  let builderMode="Edit";
  const builderModeOf=group=>group.id==="crystalBuilderPanel"?"Crystal":group.id==="surfaceBuilderPanel"?"Surface":"Edit";
  for(const mode of ["Edit","Crystal","Surface"]){
    const button=add(builderModes,mode,()=>{
      builderMode=mode;
      clearSearchReveal(root,state);
      refresh();root.scrollTop=0;
      button.focus({preventScroll:true});
    });
    button.dataset.builderMode=mode;
  }
  function chooseBuilderGroup(available,key,enabled){
    const options=enabled&&current==="builder"?available.filter(g=>key(g)==="builder"):[];
    const selected=options.find(g=>builderModeOf(g)===builderMode)||options[0];
    if(!selected){
      builderModes.remove();
      return null;
    }
    builderMode=builderModeOf(selected);
    if(builderModes.parentElement!==selected){
      selected.querySelector(":scope > h4")?.after(builderModes);
    }
    for(const b of builderModes.children){
      b.hidden=!options.some(g=>builderModeOf(g)===b.dataset.builderMode);
      press(b,b.dataset.builderMode===builderMode);
    }
    builderModes.hidden=options.length<2;
    return selected;
  }

  const searchGroupKey=g=>g.dataset.pqvParent||g.dataset.pqvGroupKey||titleOf(g);
  const searchLayoutId=g=>Object.hasOwn(layouts,g.id)?g.id:searchGroupKey(g);
  function searchRoute(group,target){
    const path=[],grid=group.querySelector(":scope > .grid");
    if(!grid||!target)return path;
    const outer=[...grid.children].find(row=>row.contains(target));
    if(!outer)return path;
    const outerId=searchLayoutId(group),outerName=sectionName(outer,outerId);
    if(outerName)path.push({grid,id:outerId,name:outerName});
    const nestedId=outerName==="Field glyphs"?"glyphs":outer.id;
    if(outerName==="Isosurface"){
      const sub=target.closest("[data-iso-section]")?.dataset.isoSection;
      if(sub)path.push({iso:true,name:sub});
    }else if(Object.hasOwn(layouts,nestedId)){
      const body=outer.querySelector(":scope > .foldTabBody"),row=body&&[...body.children].find(e=>e.contains(target));
      const name=row&&sectionName(row,nestedId);
      if(name)path.push({grid:body,id:nestedId,name});
    }
    return path;
  }
  function plainLabel(el){
    if(!el)return "";
    const walker=doc.createTreeWalker(el,4),parts=[];
    for(let n=walker.nextNode();n;n=walker.nextNode()){
      if(!n.parentElement.closest("select,output,svg,.helpBtn,.grpToggle,.sr-only,.pqvMarkerSwatch"))parts.push(n.textContent);
    }
    return parts.join(" ").replace(/\s+/g," ").trim().replace(/[:：]\s*$/,"");
  }
  state.searchEntries=()=>{
    const entries=[],schemas=new Map(state.schemas().map(s=>[s.controlId,s.level])),offRows=new Set();
    for(const [key,,,selectors,closest] of children){
      if(effective(state,key))continue;
      for(const selector of selectors){
        const el=root.querySelector(selector),row=closest?el?.closest(closest):el;
        if(row)offRows.add(row);
      }
    }
    const seen=new Set();
    for(const group of groups(root)){
      const key=searchGroupKey(group),name=titleOf(group);
      if(!name)continue;
      const off=group.hidden||group.classList.contains(filtered);
      entries.push({group,key,name,path:"Plugin",alias:key,off,plugin:true});
      seen.add(key);
      if(off)continue;
      for(const target of group.querySelectorAll("label input,label select,label textarea,input[id],select[id],textarea[id],button[id]")){
        if(!target.matches("button")&&target.type==="hidden"||target.closest("[hidden],.hidden,[aria-hidden=true],template,.pqvUsageBox")||target.matches(".helpBtn,.grpToggle"))continue;
        if(target.closest(".pqIsoActions")||[...offRows].some(n=>n.contains(target)))continue;
        const label=target.closest("label")||target.labels?.[0]||null,row=label||target;
        let labelText=target.dataset.caption||row.dataset.caption||plainLabel(label||target);
        if(!labelText)labelText=target.getAttribute("aria-label")||target.title||"";
        if(!labelText||labelText==="?"||labelText.length>100)continue;
        labelText=labelText[0].toUpperCase()+labelText.slice(1);
        const route=searchRoute(group,target);
        if(route.some(x=>x.name==="Help"&&helpInPopover.has(x.id)))continue;
        const path=[name,...route.map(x=>x.name)].join(" › ");
        let rank=levels.indexOf(schemas.get(target.id));
        for(let n=target;n&&n!==group;n=n.parentElement)rank=Math.max(rank,levels.indexOf(n.dataset.pqvMinLevel));
        const level=rank>0?levels[rank][0].toUpperCase()+levels[rank].slice(1):"";
        const identity=path+"\n"+labelText;if(seen.has(identity))continue;seen.add(identity);
        entries.push({group,key,name:labelText,path,alias:[target.id,target.getAttribute("aria-label"),target.title].filter(Boolean).join(" "),level,target,row});
      }
    }
    for(const [key,name] of parents)if(!seen.has(key)&&!effective(state,key))entries.push({key,name,path:"Plugin",alias:key,off:true,plugin:true});
    return entries;
  };
  let jumpTimer;
  state.searchJump=entry=>{
    if(!entry.group?.isConnected||entry.group.hidden||entry.group.classList.contains(filtered))return;
    if(state.searchReveal){
      state.searchReveal.classList.remove("pqvSearchTarget");state.searchReveal=null;
    }
    closeRailNames();
    layers.hidden=true;
    current=entry.key;
    if(current==="builder")builderMode=builderModeOf(entry.group);
    if(!entry.target)refreshPluginPanel(root);
    if(!entry.target){root.scrollTop=0;rail.querySelector('[data-nav-key][aria-pressed=true]')?.focus({preventScroll:true});return;}
    state.searchReveal=entry.row;
    refreshPluginPanel(root);
    for(const step of searchRoute(entry.group,entry.target)){
      if(step.iso){choose(step.name);continue;}
      const tabs=tabStates.get(step.grid);
      if(tabs&&[...tabs.strip.children].some(b=>b.dataset.section===step.name)){
        tabs.choice=step.name;refresh();
      }
    }
    for(let p=entry.target.parentElement;p&&p!==entry.group;p=p.parentElement)if(p.matches("details"))p.open=true;
    const mirror=entry.target.id==="pqviewerBuildIsoBtn"?[...footer.children].find(b=>b.textContent==="Build surface"):entry.target.id==="pqviewerRcpPresetBtn"?[...footer.children].find(b=>b.textContent==="RCP"):null;
    const row=mirror?.getClientRects().length?mirror:entry.row;
    if(!row.getClientRects().length){state.searchReveal=null;refreshPluginPanel(root);root.scrollTop=0;return;}
    row.classList.add("pqvSearchTarget");
    if(row!==state.highlightedSearchRow)state.highlightedSearchRow?.classList.remove("pqvSearchTarget");
    state.highlightedSearchRow=row;
    const focusable=mirror||(!entry.target.disabled&&entry.target.getClientRects().length?entry.target:null);
    if(focusable)focusable.focus({preventScroll:true});
    else {row.tabIndex=-1;row.focus({preventScroll:true});}
    const bounds=row.getBoundingClientRect();
    if(bounds.top<top.getBoundingClientRect().bottom+6||bounds.bottom>root.getBoundingClientRect().bottom-8)
      root.scrollTop+=bounds.top-top.getBoundingClientRect().bottom-14;
    win.clearTimeout(jumpTimer);
    jumpTimer=win.setTimeout(()=>row.classList.remove("pqvSearchTarget"),2000);
  };
  let fileLayout=null,builderLayout=null,symmetryLayout=null,polyhedraLayout=null,supercellLayout=null,mdLayout=null,cameraLayout=null,reciprocalLayout=null,unfoldingLayout=null;
  function refresh(){
    const all=groups(root),available=all.filter(g=>!g.classList.contains(filtered)&&!g.hidden);
    const key=g=>g.dataset.pqvParent||g.dataset.pqvGroupKey||titleOf(g);
    const keys=[...new Set(available.map(key).filter(Boolean))];
    if(!keys.includes(current))current=keys[0]||"";
    const modern=uiTheme!=="legacy",enabled=modern&&!!current;
    host.hidden=!modern;
    const navStyle=host.querySelector("style");if(navStyle)navStyle.media=modern?"all":"not all";
    const detail=find(root,"pqvSettingsDetail"),summary=root.querySelector(":scope > summary"),searchButton=find(root,"pqvControlSearchToggle");
    if(detail&&modern&&detail.parentElement!==summary)summary.insertBefore(detail,searchButton);
    if(detail&&!modern&&detail.parentElement!==top)top.prepend(detail);
    if(!modern||!enabled)layers.hidden=true;
    press(scene,!layers.hidden);
    scene.setAttribute("aria-expanded",String(!layers.hidden));
    if(!modern)namesOpen=false;
    rail.hidden=!modern;
    syncRailNames();
    root.classList.toggle("pqNavPresent",modern);
    root.classList.toggle("pqNavLayersOpen",modern&&!layers.hidden);
    root.classList.toggle("pqNavActive",enabled);
    const builderGroup=chooseBuilderGroup(available,key,enabled);
    for(const g of all){
      g.classList.toggle("pqNavExcluded",!!enabled&&!!key(g)&&(key(g)!==current||!!builderGroup&&g!==builderGroup));
      g.toggleAttribute("data-pqv-builder-sizing",enabled&&current==="builder"&&key(g)==="builder");
      g.toggleAttribute("data-pqv-file-sizing",enabled&&current==="file-data"&&key(g)==="file-data");
    }
    if(signature!==JSON.stringify(keys)){
      signature=JSON.stringify(keys);rail.replaceChildren(namesButton,scene);
      for(const k of keys){
        const name=parents.find(p=>p[0]===k)?.[1]||titleOf(available.find(g=>key(g)===k))||k;
        const b=add(rail,name,()=>{
          closeRailNames();
          clearSearch();
          layers.hidden=true;
          current=k;
          refresh();
          root.scrollTop=0;
        });
        b.dataset.navKey=k;
        railIcon(b,k,name);
      }
    }
    for(const b of rail.querySelectorAll("[data-nav-key]")){
      press(b,enabled&&layers.hidden&&b.dataset.navKey===current);
       const quick=quickIcons[b.dataset.navKey];
      if(quick&&!b.dataset.sharedIcon){
        const source=document.getElementById(quick)?.querySelector("svg");
        if(source){
          const copy=doc.importNode(source,true);
          copy.setAttribute("width","20");copy.setAttribute("height","20");
          b.firstElementChild.replaceWith(copy);
          b.dataset.sharedIcon=quick;
        }
      }
    }
    const changed=root.classList.contains("pqModern")!==modern;
    root.classList.toggle("pqModern",modern);
    if(changed){
      if(input)input.value="";
      setControlSearchOpen(root,false);
      window.pqcaApplyControlSearch?.(root);
    }
    pluginTabs(builderGroup?[builderGroup]:available,key);
    fileLayout=fileDataLayout(root,enabled&&current==="file-data",fileLayout);
    fileCifLayout(root,enabled&&current==="file-data");
    builderLayout=builderInspectorLayout(root,!!builderGroup&&builderMode==="Edit",builderLayout);
    symmetryLayout=symmetryInspectorLayout(root,enabled&&current==="symmetry",symmetryLayout);
    polyhedraLayout=polyhedraInspectorLayout(root,enabled&&current==="polyhedra",polyhedraLayout);
    supercellLayout=supercellInspectorLayout(root,enabled&&current==="supercell",supercellLayout);
    mdLayout=mdInspectorLayout(root,enabled&&current==="md",mdLayout);
    cameraLayout=cameraInspectorLayout(root,enabled&&current==="camera-view",cameraLayout);
    reciprocalLayout=reciprocalInspectorLayout(root,enabled&&current==="reciprocal",reciprocalLayout);
    unfoldingLayout=unfoldingInspectorLayout(root,enabled&&current==="unfolding",unfoldingLayout);
    analysisInspectorLayout(root,enabled&&current==="field");
    const colorPreset=find(root,"themePreset");
    const colorSection=colorPreset?.closest("details.foldTab");
    const appearanceActive=enabled&&current==="appearance";
    const colorLabel=[...(colorPreset?.closest("label")?.childNodes||[])].find(n=>n.nodeType===3&&/^(?:theme|Color preset)$/.test(n.textContent.trim()));
    if(colorLabel){
      const labelText=appearanceActive?"Color preset ":"theme ";
      if(colorLabel.textContent!==labelText)colorLabel.textContent=labelText;
    }
    const colorHeading=colorSection?.querySelector(":scope > summary");
    const headingText=[...(colorHeading?.childNodes||[])].find(n=>n.nodeType===3&&/^Colors(?: \/ theme)?$/.test(n.textContent.trim()));
    if(headingText){
      const heading=appearanceActive?"Colors":"Colors / theme";
      if(headingText.textContent!==heading)headingText.textContent=heading;
    }
    sync();size();
    const selectedButton=rail.querySelector('[data-nav-key][aria-pressed=true]');
    if(selectedButton&&selectedButton.offsetTop+selectedButton.offsetHeight>rail.scrollTop+rail.clientHeight)rail.scrollTop=Math.max(0,selectedButton.offsetTop-40*Math.floor(rail.clientHeight/80)-4);
  }
  state.navigatorRefresh=refresh;
  root.addEventListener("pqv-glyph-appearance-sync",()=>syncGlyphAppearance(root));
  root.addEventListener("click",e=>{
    if(!e.isTrusted||root.closest("#pqcaPopoutRoot"))return;
    const command=glyphSamplingCommand(root,e.target.closest?.("button"));
    if(command&&Number(command.el.value)!==command.value){
      command.el.value=String(command.value);
      command.el.dispatchEvent(new win.Event("change",{bubbles:true}));
    }
  });
  root.addEventListener("change",e=>{
    const numeric=e.target.id==="pqvGlyphOpacityRange"?"pqviewerFieldOpacity":e.target.id==="pqvGlyphScaleRange"?"pqviewerFieldScale":null;
    if(numeric&&!root.closest("#pqcaPopoutRoot")){
      const n=find(root,numeric);
      if(n&&!n.disabled){
        n.value=e.target.value;
        n.dispatchEvent(new win.Event("change",{bubbles:true}));
      }
    }
    if(e.target.closest("[data-pqv-glyph-style]"))syncGlyphAppearance(root);
    queueMicrotask(sync);
  });
  root.addEventListener("input",e=>{
    if(e.target.type==="color"&&root.classList.contains("pqIsoInspector"))isosurfaceInspectorLayout(root,true);
    if(!e.target.closest("[data-pqv-glyph-style]"))return;
    if(e.target.id==="pqvGlyphOpacityRange")find(root,"pqviewerFieldOpacity").value=e.target.value;
    if(e.target.id==="pqvGlyphScaleRange")find(root,"pqviewerFieldScale").value=e.target.value;
    syncGlyphAppearance(root);
  });
  host.addEventListener("pointerenter",sync);
  host.addEventListener("focusin",sync);
  const observer=new win.ResizeObserver(size);observer.observe(root);observer.observe(top);
}
