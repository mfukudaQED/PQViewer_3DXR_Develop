// SPDX-License-Identifier: MPL-2.0
import {makePlane,gridInverse} from "../src/compute/slice/sampling.js";
import {newPopoutToken} from "./ui-popout-channel.js";

const PROTOCOL="pqviewer-live-slice-v1";
const sameSource=(a,b)=>a&&b&&!a.blocked&&!b.blocked&&["structureId","sourceRevision","selectionRevision","stateEpoch"].every(k=>a[k]===b[k]);
const scientificKey=r=>JSON.stringify([r.structureId,r.sourceRevision,r.selectionRevision]);
const choices=type=>type==="vector"?[["magnitude","3D magnitude"],["planeNorm","In-plane magnitude"],["x","Cartesian x"],["y","Cartesian y"],["z","Cartesian z"],["u","Plane u"],["v","Plane v"],["normal","Normal component"]]:type==="tensor"?[["frobenius3d","3D Frobenius norm"],["eig3max","Largest 3D eigenvalue + projected eigenvector"],["eig1","Largest plane eigenvalue"],["eig2","Smallest plane eigenvalue"],["trace","Plane trace"],["det","Plane determinant"],["uu","Tuu"],["uv","Tuv"],["vv","Tvv"]]:[["magnitude","Value"]];
function sourceGeometry(meta){
 const grid=(meta.grid??meta.gridVectors)?.map(g=>g.v??g),dimensions=[meta.nx,meta.ny,meta.nz];
 if(!grid||dimensions.some(n=>n<2))throw Error("Linked Slice requires a complete three-dimensional grid");
 const s={grid,dimensions,origin:meta.origin};
 gridInverse(s);return s;
}
export function linkedPhysicalPlane(meta,definition){
 const p=makePlane(sourceGeometry(meta),{...definition,coordinateMode:"physical"});
 const [uMin,uMax,vMin,vMax]=p.extent;
 return {p0:p.origin,n:p.normal,u:p.basisU,v:p.basisV,uMin,uMax,vMin,vMax,span:Math.max(uMax-uMin,vMax-vMin),coordUnit:"angstrom",axisMode:false,uStep:null,vStep:null,axisInfo:null,uMaxIndex:1,vMaxIndex:1};
}
export function linkedSources(data,volumeIndex,fieldIndex){
 const v=data.volumes[volumeIndex],f=data.fields[fieldIndex];
 if(v)return {primary:v,volumeIndex,overlay:f?.components>1?f:null,fieldIndex:f?.components>1?fieldIndex:-1};
 if(f)return {primary:f,volumeIndex:-fieldIndex-1,overlay:null,fieldIndex:-1};
 throw Error("Choose a scalar or FieldCube source");
}
export function linkedMapChoices(s){
 return [{role:"primary",meta:s.primary},...(s.overlay?[{role:"overlay",meta:s.overlay}]:[])].flatMap(({role,meta})=>choices(meta.fieldType??"scalar").map(([component,label])=>({id:role+":"+component,label:meta.name+" · "+label,component,mapFromOverlay:role==="overlay"})));
}
const vec=text=>{const a=text.trim().split(/[ ,]+/).map(Number);if(a.length!==3||!a.every(Number.isFinite))throw Error("Enter three finite Cartesian coordinates");return a;};
export function defaultLinked2DmapURL(location){
 const variant=/\/PQViewer_3DXR_(Develop|Legacy)\//.exec(location.pathname)?.[1];
 return new URL('../../../PQViewer_2Dmap'+(variant?'_'+variant:'')+'/index.html',location.href).href;
}
export function checkedLinked2DmapURL(value,location){
 const url=new URL(value||defaultLinked2DmapURL(location),location.href);
 if(!['http:','https:'].includes(url.protocol)||url.origin!==location.origin||url.username||url.password)throw Error('2Dmap URL must be HTTP(S) on the same origin');
 if(url.pathname.endsWith('/'))url.pathname+='index.html';
 url.hash='';return url;
}
// Linked controls own presentation only; the legacy source selectors remain authoritative.
export function linkedAxisScale(meta,axis,unit){
 const g=sourceGeometry(meta),i=["x","y","z"].indexOf(axis);
 if(i<0)throw Error("Invalid axis");
 const n=g.dimensions[i]-1;
 return unit==="fractional"?1:unit==="grid"?n:n*Math.hypot(...g.grid[i]);
}
export function selectedPlanePoints(rows,count){
 if(!Array.isArray(rows)||rows.length!==count||new Set(rows.map(a=>a.id)).size!==count||rows.some(a=>!Array.isArray(a.position)||a.position.length!==3||!a.position.every(Number.isFinite)))throw Error("Select exactly "+count+" distinct atom(s) in 3D");
 const points=rows.map(a=>a.position.slice());
 if(count>1&&Math.hypot(...points[1].map((x,i)=>x-points[0][i]))<1e-12)throw Error("Selected atoms coincide");
 if(count===3){const u=points[1].map((x,i)=>x-points[0][i]),v=points[2].map((x,i)=>x-points[0][i]),c=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];if(Math.hypot(...c)<=1e-10*Math.hypot(...u)*Math.hypot(...v))throw Error("Selected atoms are collinear");}
 return points;
}
export function mountLinkedSliceControls(body,{open,edit,close,freeze,readGeometry,readSelected,status=()=>{}}){
 if(body.querySelector("[data-linked-slice]"))return null;
 const group=document.createElement("div");group.className="subgrp";group.style.flexBasis="100%";group.dataset.linkedSlice="1";
 const vectorRow=(k,label,value)=>`<div class="ls-vector"><span class="ls-vector-label">${label}</span><input type="hidden" data-${k} value="${value}">${["x","y","z"].map((axis,i)=>`<input type="number" step="any" data-coord="${k}" data-index="${i}" aria-label="${label} ${axis}">`).join("")}</div>`;
 group.innerHTML=`<div class="ls-connection">
 <div class="ls-title"><strong>Linked 2Dmap</strong><span data-link-state><i></i>Closed</span></div>
 <div class="ls-actions"><button type="button" data-dock><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14"/></svg> Dock</button><button type="button" data-open><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 4h7v7M20 4l-9 9M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4"/></svg> Window</button><button type="button" data-close disabled title="Disconnect linked 2Dmap" aria-label="Disconnect">×</button></div>
 <div class="ls-options"><label><input type="checkbox" data-plane checked>Show plane</label><label>Sync <select data-sync disabled><option value="live">Live</option><option value="frozen">Frozen</option></select></label></div>
 <div data-s1-status role="status" aria-live="polite"></div></div>
 <div data-s1-tabs role="tablist" aria-label="Linked Slice settings">${["All","Source","Plane","Display","Sampling","Legacy"].map(t=>'<button type="button" role="tab" data-tab="'+t+'">'+t+'</button>').join("")}</div>
 <div data-s1-section="Source"><div data-s1-heading>Data sources</div><fieldset><legend>Fields</legend><label>Scalar <select data-scalar-source></select></label><label>Field <select data-field-source></select></label><label>Geometry <select data-geometry><option value="volume">Scalar source</option><option value="field">Field source</option></select></label><button type="button" data-reload>Reload source</button></fieldset><details class="ls-advanced"><summary>2Dmap connection</summary><label class="ls-url">URL <input data-url type="url" aria-label="2Dmap URL"></label></details></div>
 <div data-s1-section="Plane"><div data-s1-heading>Section plane</div><label>Mode <select data-mode><option value="axis">Axis coordinate</option><option value="pointNormal">Point + normal</option><option value="threePoints">Three points</option></select></label>
 <div data-axisbox><fieldset><legend>Axis &amp; position</legend><div class="ls-axis"><span>Axis</span><div role="group" aria-label="Slice axis" class="ls-segments">${["x","y","z"].map(t=>'<button type="button" data-axis-choice="'+t+'" aria-pressed="false">'+t.toUpperCase()+'</button>').join("")}</div><select hidden data-axis aria-label="Axis"><option>x</option><option>y</option><option selected>z</option></select></div><label>Units <select data-unit><option value="fractional">Fractional</option><option value="grid">Sampled grid index</option><option value="angstrom">Å</option></select></label><label class="ls-slider">Position <input data-position type="range" min="0" max="1" step="any" value="0.5"><input data-position-number type="number" step="any" aria-label="Position"></label></fieldset></div>
 <div data-pointbox hidden><fieldset><legend>Point (Å) / normal</legend><div class="ls-vector ls-coordinate-heading"><span></span><span>X</span><span>Y</span><span>Z</span></div>${vectorRow("point","Point","0,0,0")}${vectorRow("normal","Normal","0,0,1")}<div class="ls-select-row"><button type="button" data-from="1">From 1 atom</button><button type="button" data-from="2">From 2 atoms</button></div></fieldset></div>
 <div data-threebox hidden><fieldset><legend>Cartesian coordinates (Å)</legend><div class="ls-vector ls-coordinate-heading"><span></span><span>X</span><span>Y</span><span>Z</span></div>${vectorRow("p1","P1","0,0,0")}${vectorRow("p2","P2","1,0,0")}${vectorRow("p3","P3","0,1,0")}<button type="button" data-from="3">From 3 selected atoms</button></fieldset></div>
 <div data-selection-error role="alert" hidden></div></div>
 <div data-s1-section="Display"><div data-s1-heading>Plane appearance</div><fieldset><legend>Surface</legend><label>Color <input type="color" data-color value="#1a8cff"></label><label class="ls-slider">Opacity <input type="range" data-opacity min="0.02" max="1" step="0.01" value="0.22"><output data-opacity-value>0.22</output></label></fieldset><fieldset><legend>Outline</legend><label><input type="checkbox" data-outline checked>Show outline</label><label>Color <input type="color" data-outline-color value="#003f9e"></label><label>Width <input type="number" data-outline-width min="1" max="8" step="1" value="2"></label></fieldset></div>
 <div data-s1-section="Sampling"><div data-s1-heading>Sampling</div><fieldset><legend>Full sampling</legend><label>Resolution <select data-resolution><option>256</option><option selected>512</option><option>1024</option></select></label><label>Glyph stride <input type="number" data-stride min="1" max="1024" step="1" value="8"></label><label>Atom tolerance (Å) <input type="number" data-tolerance min="0" max="100" step="0.05" value="0.75"></label></fieldset><fieldset data-pqv-min-level="advanced"><legend>Interactive preview</legend><label><input type="checkbox" data-preview checked>Preview while dragging</label><label>Resolution <input type="number" data-preview-size min="32" max="256" step="1" value="96"></label><label>Full delay (ms) <input type="number" data-delay min="0" max="1000" step="10" value="180"></label></fieldset></div>`;
 const el=k=>group.querySelector("[data-"+k+"]"), urlInput=el("url");let active=false,frozen=false,frozenMeta=null,tab="Plane";
 const css=document.createElement("style");css.textContent=`
 #controlPanel #pqvSlicePanel [data-linked-slice]{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:.55em;flex:0 0 auto!important;height:max-content!important;min-height:0!important;align-content:start;align-items:stretch;grid-auto-rows:max-content;border-bottom:0!important;--ls-line:var(--pqv-ui-line,var(--line,#d5cce8));--ls-soft:var(--pqv-ui-soft,#f2ecff)}
 [data-linked-slice] [hidden],#pqvSlicePanel>.foldTabBody>.subgrp[hidden]{display:none!important}
 #controlPanel #pqvSlicePanel [data-linked-slice] :is(.ls-connection,[data-s1-section],fieldset){display:grid;gap:.45em;min-width:0;margin:0}
 #controlPanel #pqvSlicePanel [data-linked-slice] .ls-connection{padding:.6em;border:1px solid var(--ls-line);border-radius:8px;background:var(--pqv-ui-surface,#fff)}
 [data-linked-slice] .ls-title{display:flex;align-items:center;justify-content:space-between;gap:.3em}
 [data-linked-slice] .ls-title strong{font-size:1em;font-weight:650}
 [data-linked-slice] [data-link-state]{display:flex;align-items:center;gap:.35em;font-size:.86em;color:var(--pqv-ui-muted,#655d70)}
 [data-linked-slice] [data-link-state] i{width:.55em;height:.55em;border-radius:50%;background:#92909c}
 [data-linked-slice] [data-link-state][data-active] i{background:#23946a}
 [data-linked-slice] .ls-actions{display:grid;grid-template-columns:1fr 1fr auto;gap:.35em}
 [data-linked-slice] .ls-actions button{min-width:0;display:flex;align-items:center;justify-content:center;gap:.35em;padding-inline:.4em}
 [data-linked-slice] .ls-actions svg{width:1.15em;height:1.15em;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round;flex:none}
 #controlPanel #pqvSlicePanel [data-linked-slice] [data-dock]{background:var(--ls-soft)!important;color:var(--pqv-ui-ink,#251c3f)!important;font-weight:650}
 [data-linked-slice] .ls-options{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:.4em;align-items:center}
 #controlPanel #pqvSlicePanel [data-linked-slice] label{display:flex!important;align-items:center;justify-content:space-between;gap:.4em;min-width:0;width:100%;margin:0;flex-wrap:nowrap}
 #controlPanel #pqvSlicePanel [data-linked-slice] label:has(input[type=checkbox]){justify-content:flex-start}
 [data-linked-slice] [data-s1-status]{font-size:.85em;color:var(--pqv-ui-muted,#655d70);min-height:1.25em;overflow-wrap:anywhere}
 #controlPanel #pqvSlicePanel [data-linked-slice] [data-s1-tabs]{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px;padding:2px;background:var(--ls-soft);border-radius:7px;border:1px solid var(--ls-line)}
 #controlPanel #pqvSlicePanel [data-linked-slice] [data-s1-tabs] button{border:0!important;background:transparent!important;box-shadow:none!important;padding-inline:2px;min-width:0}
 #controlPanel #pqvSlicePanel [data-linked-slice] [data-s1-tabs] [aria-selected=true]{background:var(--pqv-ui-accent,var(--purple,#7160ad))!important;color:white!important;font-weight:650}
 #controlPanel #pqvSlicePanel [data-linked-slice] [data-s1-section]{padding:.65em 0 0;border:0}
 #controlPanel #pqvSlicePanel [data-linked-slice] [data-tab="All"][aria-selected=true]~*{border-top:0}
 #controlPanel #pqvSlicePanel [data-linked-slice]:has([data-tab="All"][aria-selected=true]) [data-s1-section]+[data-s1-section]{margin-top:.7em;padding-top:.8em;border-top:1px solid var(--ls-line)}
 [data-linked-slice] [data-s1-heading]{font-weight:700;font-size:1.02em;margin-bottom:.15em}
 #controlPanel #pqvSlicePanel [data-linked-slice] fieldset{border:1px solid var(--ls-line);border-radius:7px;padding:.5em .55em .6em;box-sizing:border-box}
 [data-linked-slice] legend{font-size:.88em;font-weight:600;padding:0 .35em;color:var(--pqv-ui-muted,#655d70)}
 #controlPanel #pqvSlicePanel [data-linked-slice] label>:is(select,input:not([type=checkbox])){min-width:0!important;max-width:none!important;flex:1 1 0;width:0!important;margin:0!important}
 #controlPanel #pqvSlicePanel [data-linked-slice] label>select{flex:0 0 60%!important;width:60%!important}
 #controlPanel #pqvSlicePanel [data-linked-slice] .ls-options select{flex:1 1 auto;width:0!important}
 #controlPanel #pqvSlicePanel [data-linked-slice] label>input[type=number]{flex:0 0 5.2em;width:5.2em!important;text-align:right}
 #controlPanel #pqvSlicePanel [data-linked-slice] label:has(input[type=color]){justify-content:flex-start;gap:.6em} #controlPanel #pqvSlicePanel [data-linked-slice] label>input[type=color]{flex:0 0 2.7em;width:2.7em!important;padding:.1em!important}
 #controlPanel #pqvSlicePanel [data-linked-slice] .ls-slider{display:grid!important;grid-template-columns:max-content minmax(0,1fr) 5.2em;gap:.35em}
 #controlPanel #pqvSlicePanel [data-linked-slice] .ls-slider input[type=range]{width:100%!important}
 #controlPanel #pqvSlicePanel [data-linked-slice] output{text-align:right;font-variant-numeric:tabular-nums}
 [data-linked-slice] :is([data-axisbox],[data-pointbox],[data-threebox]){min-width:0}
 [data-linked-slice] .ls-axis{display:grid;grid-template-columns:1fr 60%;align-items:center;gap:.4em}
 [data-linked-slice] .ls-segments{display:grid;grid-template-columns:repeat(3,1fr);gap:2px}
 #controlPanel #pqvSlicePanel [data-linked-slice] .ls-segments button{min-width:0;padding-inline:0}
 #controlPanel #pqvSlicePanel [data-linked-slice] .ls-segments [aria-pressed=true]{background:var(--ls-soft)!important;border-color:var(--pqv-ui-accent,var(--purple,#7160ad))!important;color:var(--pqv-ui-accent,var(--purple,#7160ad))!important;font-weight:650}
 [data-linked-slice] .ls-vector{display:grid;grid-template-columns:3.1em repeat(3,minmax(0,1fr));gap:.25em;align-items:center}
 [data-linked-slice] .ls-coordinate-heading{text-align:center;font-size:.85em;color:var(--pqv-ui-muted,#655d70)}
 #controlPanel #pqvSlicePanel [data-linked-slice] .ls-vector input{width:100%!important;min-width:0!important;max-width:none!important;margin:0!important;padding-inline:.3em!important;text-align:center;appearance:textfield}
 [data-linked-slice] .ls-vector input::-webkit-inner-spin-button,[data-linked-slice] .ls-vector input::-webkit-outer-spin-button{appearance:none;margin:0}
 [data-linked-slice] .ls-select-row{display:grid;grid-template-columns:1fr 1fr;gap:.35em}
 [data-linked-slice] .ls-advanced{margin-top:.25em;padding:.2em .2em 0;border:0;background:transparent}
 [data-linked-slice] .ls-advanced summary{cursor:pointer;color:var(--pqv-ui-muted,#655d70)}
 #controlPanel #pqvSlicePanel [data-linked-slice] .ls-url{display:grid!important;grid-template-columns:1fr;margin-top:.5em}
 #controlPanel #pqvSlicePanel [data-linked-slice] .ls-url input{width:100%!important}
 [data-linked-slice] [data-selection-error]{font-size:.88em;color:#a52637;overflow-wrap:anywhere;padding:.3em}
 @container (width < 205px){[data-linked-slice] .ls-vector{grid-template-columns:2.7em repeat(3,minmax(0,1fr))}[data-linked-slice] .ls-options{grid-template-columns:1fr}[data-linked-slice] .ls-actions{grid-template-columns:1fr 1fr auto}}
 @media(pointer:coarse){[data-linked-slice] :is(button,select,input:not([type=range]):not([type=checkbox]):not([type=hidden])){min-height:44px}#controlPanel #pqvSlicePanel [data-linked-slice] .ls-actions{grid-template-columns:1fr 1fr 44px}#controlPanel #pqvSlicePanel [data-linked-slice] [data-close]{min-width:44px!important;width:44px!important}}
 `;group.append(css);
 function paintVectors(){for(const input of group.querySelectorAll("[data-coord]")){const v=vec(el(input.dataset.coord).value)[Number(input.dataset.index)];if(document.activeElement!==input)input.value=String(Number(v.toPrecision(4)));input.title=String(v);}}
 function selectionError(message=""){const box=el("selection-error");box.textContent=message;box.hidden=!message;}
 for(const button of group.querySelectorAll("[data-axis-choice]"))button.onclick=()=>{el("axis").value=button.dataset.axisChoice;el("axis").dispatchEvent(new Event("change",{bubbles:true}));};
 for(const input of group.querySelectorAll("[data-coord]")){input.onfocus=()=>{input.value=vec(el(input.dataset.coord).value)[Number(input.dataset.index)];};input.onchange=()=>{const v=Number(input.value);if(input.value===""||!Number.isFinite(v)){selectionError("Enter a finite Cartesian coordinate");paintVectors();return;}const values=vec(el(input.dataset.coord).value);values[Number(input.dataset.index)]=v;el(input.dataset.coord).value=values.join(",");selectionError();edit("full");};input.onblur=()=>queueMicrotask(paintVectors);}
 const urlKey="pqv-linked-2dmap-url:"+location.pathname;
 try{urlInput.value=localStorage.getItem(urlKey)||defaultLinked2DmapURL(location);}catch(_){urlInput.value=defaultLinked2DmapURL(location);}
 function saveURL(){const url=checkedLinked2DmapURL(urlInput.value,location);try{localStorage.setItem(urlKey,url.href);}catch(_){}return url.href;}
 function setTab(t){tab=t;for(const legacy of body.querySelectorAll(":scope > .subgrp:not([data-linked-slice])"))legacy.hidden=t!=="Legacy";for(const b of group.querySelectorAll("[data-tab]"))b.setAttribute("aria-selected",String(b.dataset.tab===t));for(const x of group.querySelectorAll("[data-s1-section]"))x.hidden=t!=="All"&&x.dataset.s1Section!==t;}
 group.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
 const oldStatus=body.ownerDocument.getElementById("pqvSliceStatus");if(oldStatus){const updateStatus=()=>{const message=oldStatus.textContent;el("s1-status").textContent=message==="Slice window not opened."?"":message;el("s1-status").hidden=!el("s1-status").textContent;const connected=/transferred|Frozen source/i.test(message);el("link-state").toggleAttribute("data-active",active&&connected);el("link-state").lastChild.textContent=active?(connected?"Connected":"Open"):"Closed";};new MutationObserver(updateStatus).observe(oldStatus,{childList:true,characterData:true,subtree:true});updateStatus();}
 const original=(type)=>body.ownerDocument.getElementById(type==="scalar"?"pqvSliceMainSource":"pqvSliceFieldSource");
 let sourceSignature="";function refreshSources(){for(const type of ["scalar","field"]){const src=original(type),dst=el(type+"-source");if(src&&dst){const content=src.innerHTML;if(dst.innerHTML!==content)dst.innerHTML=content;dst.value=src.value;dst.title=dst.selectedOptions[0]?.textContent??"";}}const sig=JSON.stringify([el("scalar-source").value,el("field-source").value,el("scalar-source").options.length,el("field-source").options.length]);if(sig!==sourceSignature){sourceSignature=sig;updateUI();}}
 for(const type of ["scalar","field"]){const src=original(type),dst=el(type+"-source");if(src){new MutationObserver(refreshSources).observe(src,{childList:true,subtree:true});src.addEventListener("change",refreshSources);dst.onchange=()=>{src.value=dst.value;src.dispatchEvent(new Event("change",{bubbles:true}));};}}
 function geometry(){return frozen?frozenMeta:readGeometry?.(el("geometry").value==="field");}
 function updateUI(){for(const b of group.querySelectorAll("[data-axis-choice]"))b.setAttribute("aria-pressed",String(b.dataset.axisChoice===el("axis").value));paintVectors();const m=el("mode").value;el("axisbox").hidden=m!=="axis";el("pointbox").hidden=m!=="pointNormal";el("threebox").hidden=m!=="threePoints";el("opacity-value").textContent=Number(el("opacity").value).toFixed(2);let scale=1;try{scale=linkedAxisScale(geometry(),el("axis").value,el("unit").value);}catch(_){}el("position-number").min="0";el("position-number").max=String(scale);el("position-number").value=String(Number((Number(el("position").value)*scale).toPrecision(10)));el("position-number").disabled=el("unit").value!=="fractional"&&!geometrySafe();}
 function geometrySafe(){try{return !!geometry();}catch(_){return false;}}
 function number(k,min,max,integer=false){const input=el(k),v=Number(input.value);if(input.value===""||!Number.isFinite(v)||v<min||v>max||integer&&!Number.isInteger(v))throw Error("Invalid "+k);return v;}
 function read(){
  const mode=el("mode").value,definition=mode==="axis"?{mode,axis:el("axis").value,position:Number(el("position").value),positionUnit:"fractional"}:mode==="pointNormal"?{mode,point:vec(el("point").value),normal:vec(el("normal").value)}:{mode,points:["p1","p2","p3"].map(k=>vec(el(k).value))};
  return {definition,url:saveURL(),fieldPrimary:el("geometry").value==="field",atomTolerance:number("tolerance",0,100),fullPx:Number(el("resolution").value),glyphStride:number("stride",1,1024,true),showPlane3D:el("plane").checked,planeStyle:{color:el("color").value,opacity:number("opacity",.02,1),outline:el("outline").checked,outlineColor:el("outline-color").value,outlineWidth:number("outline-width",1,8,true),outlineOpacity:.98},preview:el("preview").checked,previewPx:number("preview-size",32,256,true),delay:number("delay",0,1000,true)};
 }
 function show(on){active=on;el("link-state").toggleAttribute("data-active",false);el("link-state").lastChild.textContent=on?"Open":"Closed";el("url").disabled=on;el("close").disabled=!on;el("sync").disabled=!on;if(!on)setFrozen(false);}
 function setFrozen(on,meta=null){frozen=on;frozenMeta=meta;el("sync").value=on?"frozen":"live";for(const k of ["geometry","scalar-source","field-source","reload"])el(k).disabled=on;updateUI();}
 el("sync").onchange=()=>{if(!freeze?.(el("sync").value==="frozen"))el("sync").value=frozen?"frozen":"live";};
 el("open").onclick=()=>open("popup");el("dock").onclick=()=>open("dock");el("close").onclick=()=>close?.();el("reload").onclick=()=>edit("full");
 el("position").oninput=()=>{updateUI();if(el("preview").checked)edit("preview");};el("position").onchange=()=>edit("full");
 el("position-number").onchange=()=>{try{const scale=el("unit").value==="fractional"?1:linkedAxisScale(geometry(),el("axis").value,el("unit").value);const v=number("position-number",0,scale);el("position").value=String(v/scale);updateUI();edit("full");}catch(e){status(e.message);updateUI();}};
 group.addEventListener("change",e=>{if(e.target.matches("[data-coord],[data-sync],[data-position],[data-position-number],[data-scalar-source],[data-field-source]"))return;selectionError();updateUI();if(!e.target.matches("[data-unit],[data-url]"))edit("full");});
 group.querySelectorAll("[data-from]").forEach(b=>b.onclick=()=>{try{const n=Number(b.dataset.from),p=selectedPlanePoints(readSelected?.(),n);if(n===1)el("point").value=p[0].join(",");else if(n===2)el("normal").value=p[1].map((x,i)=>x-p[0][i]).join(",");else p.forEach((v,i)=>el("p"+(i+1)).value=v.join(","));paintVectors();selectionError();edit("full");}catch(e){selectionError(e.message);status(e.message);}});
 function configure(o){
  const keys=["fieldPrimary","axis","position","point","normal","points","fullPx","glyphStride","atomTolerance","showPlane3D"];
  if(!o||typeof o!=="object"||Array.isArray(o)||Object.keys(o).some(k=>!keys.includes(k)))throw Error("Invalid linked Slice settings");
  const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
  if(typeof o.fieldPrimary!=="boolean"||![256,512,1024].includes(o.fullPx)||![8,16,32].includes(o.glyphStride)||!Number.isFinite(o.atomTolerance)||o.atomTolerance<0||o.atomTolerance>100||typeof o.showPlane3D!=="boolean")throw Error("Invalid linked Slice resolution or geometry");
  let mode;
  if(o.axis!==undefined&&o.point===undefined&&o.normal===undefined&&o.points===undefined&&["x","y","z"].includes(o.axis)&&Number.isFinite(o.position)&&o.position>=0&&o.position<=1)mode="axis";
  else if(o.axis===undefined&&o.position===undefined&&o.points===undefined&&vec(o.point)&&vec(o.normal)&&Math.hypot(...o.normal)>0)mode="pointNormal";
  else if(o.axis===undefined&&o.position===undefined&&o.point===undefined&&o.normal===undefined&&Array.isArray(o.points)&&o.points.length===3&&o.points.every(vec))mode="threePoints";
  else throw Error("Specify one physical plane");
  if(frozen&&!freeze?.(false))throw Error("Unfreeze Linked Slice first");
  el("mode").value=mode;el("geometry").value=o.fieldPrimary?"field":"volume";el("resolution").value=String(o.fullPx);el("stride").value=String(o.glyphStride);el("tolerance").value=String(o.atomTolerance);el("plane").checked=o.showPlane3D;
  if(mode==="axis"){el("axis").value=o.axis;el("position").value=String(o.position);}
  if(mode==="pointNormal"){el("point").value=o.point.join(",");el("normal").value=o.normal.join(",");}
  if(mode==="threePoints")o.points.forEach((p,i)=>el("p"+(i+1)).value=p.join(","));
  urlInput.value=defaultLinked2DmapURL(location);updateUI();return read();
 }
 body.prepend(group);refreshSources();setTab(tab);updateUI();return {read,show,configure,setFrozen,refreshSources};
}

function linkedTarget(local,mode,url,onSwitch,onClose,onResize){
 if(mode==="popup"){
  const peer=local.open(url.href,"PQViewer_Linked_2Dmap_"+url.hash.slice(10),"width=1050,height=820");
  return peer&&peer!==local?{peer,mode,dispose:remove=>{if(remove&&!peer.closed)peer.close();},focus:()=>peer.focus(),current:()=>!peer.closed}:null;
 }
 const doc=local.document,viewer=doc.getElementById("viewerColumn"),plot=viewer?.querySelector(".plotBox");
 if(!plot||viewer.hasAttribute("data-linked-dock"))return null;
 if(!doc.querySelector("link[data-linked-dock-style]")){const css=doc.createElement("link");css.rel="stylesheet";css.href=new URL("./live-slice-dock.css",import.meta.url).href;css.dataset.linkedDockStyle="1";doc.head.append(css);}
 const pane=doc.createElement("section");pane.className="pqvLinkedDock";pane.setAttribute("aria-label","Linked 2Dmap");
 const bar=doc.createElement("div");bar.className="pqvLinkedDockBar";
 const title=doc.createElement("strong");title.textContent="2Dmap";
 const pop=doc.createElement("button");pop.type="button";pop.textContent="Separate window";pop.onclick=()=>onSwitch("popup");
 const close=doc.createElement("button");close.type="button";close.textContent="Close";close.onclick=onClose;
 bar.append(title,pop,close);
 const frame=doc.createElement("iframe");frame.title="Linked 2Dmap";frame.src=url.href;pane.append(bar,frame);
 viewer.dataset.linkedDock="1";viewer.append(pane);
 const peer=frame.contentWindow,observer=new local.ResizeObserver(()=>onResize?.());observer.observe(plot);
 onResize?.();
 return {peer,mode,setCompact:on=>{bar.hidden=on;pane.classList.toggle("pqvLinkedCompact",on);onResize?.();},current:()=>frame.isConnected&&frame.contentWindow===peer&&!peer.closed,focus:()=>pane.scrollIntoView({block:"nearest"}),dispose:()=>{observer.disconnect();pane.remove();delete viewer.dataset.linkedDock;onResize?.();}};
}

const boundedStyle=value=>{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const entries=Object.entries(value);
 if(entries.length>256||!entries.every(([k,v])=>/^[A-Za-z][A-Za-z0-9]*$/.test(k)&&["string","number","boolean"].includes(typeof v)&&(typeof v!=="string"||v.length<=2000)&&(typeof v!=="number"||Number.isFinite(v))))return null;
 return JSON.stringify(value).length<=32768?Object.fromEntries(entries):null;
};
export function openLinkedSlice({local=window,mode="popup",start,stop,readParts,readMetadata,readControls,readSelection,setPlane,status,onClose,onResize,onFrozen=()=>{}}){
 const origin=local.location.origin,baseURL=checkedLinked2DmapURL(readControls().url,local.location);
 const create=mode=>{const token=newPopoutToken(),url=new URL(baseURL);url.hash="pqv-live="+token;const target=linkedTarget(local,mode,url,switchMode,close,onResize);return target?{target,token,url,peer:target.peer}:null;};
 let binding=create(mode);if(!binding)return null;
 let {target,token,url,peer}=binding,style=null,deadline=performance.now()+15000;
 let closed=false,ready=false,worker=null,generation=0,desired=null,running=false,awaiting=null,fullTimer=null,key=null,mapKey=null,catalogKey=null,catalog=[],timer=null,frozen=null,accepted=null;
 const started=Promise.resolve().then(start).then(s=>{worker=s;return s;});
 started.catch(e=>{if(!closed){status(e.message);close();}});
 const samePage=()=>{try{return target.current()&&peer.location.origin===origin&&peer.location.pathname===url.pathname&&peer.location.search===url.search&&peer.location.hash===url.hash;}catch(_){return false;}};
 const send=(type,payload={},transfer=[])=>{if(closed||!samePage())return false;peer.postMessage({protocol:PROTOCOL,token,type,...payload},origin,transfer);return true;};
 function close(){
  if(closed)return;send("CLOSED");closed=true;local.removeEventListener("message",receive);clearInterval(timer);clearTimeout(fullTimer);if(awaiting)clearTimeout(awaiting.timer);
  desired=null;worker?.cancel();target.dispose(false);started.catch(()=>{}).finally(()=>Promise.resolve(stop()).catch(()=>{}));onClose();status("Linked 2Dmap disconnected");
 }
 function switchMode(mode){
  if(closed||!["dock","popup"].includes(mode))return false;
  if(mode===target.mode){target.focus();return true;}
  const next=create(mode);
  if(!next){status("Could not open linked 2Dmap; existing view retained");return false;}
  send("CLOSED");target.dispose(true);
  ready=false;generation++;desired=null;worker?.cancel();clearTimeout(fullTimer);if(awaiting)clearTimeout(awaiting.timer);awaiting=null;
  ({target,token,url,peer}=next);deadline=performance.now()+15000;catalogKey=null;key=null;
  status("Connecting linked 2Dmap…");return true;
 }
 function currentInputs(){
  const now=readParts();if(now.blocked)throw Error("Slice owner busy");
  const control=readControls(),revision=frozen?.revision??now,selection=frozen?null:readSelection(),sources=frozen?.sources??linkedSources(readMetadata(revision).data,control.fieldPrimary?-1:selection.volumeIndex,selection.fieldIndex);
  const plane=linkedPhysicalPlane(sources.primary,control.definition);
  const channels=linkedMapChoices(sources);
  if(!channels.some(c=>c.id===mapKey))mapKey=channels[0].id;
  if(JSON.stringify(channels)!==catalogKey){catalogKey=JSON.stringify(channels);catalog=channels;send("CATALOG",{channels:channels.map(({id,label})=>({id,label})),selected:mapKey});}
  const thinning=[sources.primary,sources.overlay].filter(s=>s?.thinned).map(s=>s.name+" (stride "+s.sliceStride+")").join(", ");
  setPlane(plane,control.showPlane3D,control.planeStyle);return {revision,sources,control,plane,channel:channels.find(c=>c.id===mapKey),thinning};
 }
 function request(quality="full"){
  if(closed||!ready)return;
  clearTimeout(fullTimer);
  const id=++generation;desired=null;if(!frozen)accepted=null;worker?.cancel();send("PENDING",{generation:id,quality});
  let delay=180;try{key=scientificKey(readParts());const input=currentInputs();delay=input.control.delay;key=scientificKey(input.revision);desired={id,quality,...input};status(quality==="preview"?"Linked Slice preview":"Linked Slice computing");pump();}
  catch(e){status(e.message);send("ERROR",{generation:id,message:e.message.slice(0,1024)});}
  if(quality==="preview")fullTimer=setTimeout(()=>request("full"),delay);
 }
 async function pump(){
  if(closed||!ready||running||awaiting||!desired)return;
  const task=desired;desired=null;running=true;
  const fresh=()=>!closed&&samePage()&&task.id===generation&&(frozen?!readParts().blocked:sameSource(task.revision,readParts()));
  try{
   const session=await started;if(!fresh())return;
   if(!frozen)await session.sync(task.revision,task.sources.volumeIndex,task.sources.fieldIndex);
   if(!fresh())return;
   const {control,channel,quality}=task,request={linked:true,plane:task.plane,quality,maxPx:quality==="preview"?control.previewPx:control.fullPx,showGlyphs:quality==="full",glyphStride:control.glyphStride,glyphComponent:(task.sources.overlay??task.sources.primary).fieldType==="tensor"?(channel.component==="eig3max"?"eig3max":"frobenius3d"):"magnitude",atomTolerance:control.atomTolerance,component:channel.component,mapFromOverlay:channel.mapFromOverlay};
   const {result}=await session.compute(task.revision,request,{contours:false},{transient:true,frozen:!!frozen});
   if(!fresh())return;
   if(!send("RESULT",{generation:task.id,quality,channel:channel.id,thinning:task.thinning,result},[result.arrays.values.buffer,result.arrays.mask.buffer]))throw Error("Linked 2Dmap window unavailable");
   awaiting={id:task.id,task,timer:setTimeout(()=>{status("Linked 2Dmap acknowledgement timed out");close();},10000)};
  }catch(e){if(!closed&&task.id===generation){status(e.message);send("ERROR",{generation:task.id,message:String(e.message||e).slice(0,1024)});}}
  finally{running=false;if(!closed&&task.id===generation&&!fresh()){key=null;}pump();}
 }
 function receive(e){
  const d=e.data;if(closed||e.source!==peer||e.origin!==origin||!samePage()||d?.protocol!==PROTOCOL||d.token!==token)return;
  if(d.type==="READY"&&!ready){ready=true;if(d.compactChrome===true&&target.mode==="dock"){target.setCompact?.(true);send("CHROME",{compact:true});}if(style)send("STYLE",{style});request("full");}
  else if(d.type==="ACK"&&awaiting?.id===d.generation&&typeof d.accepted==="boolean"){const finished=awaiting.task;clearTimeout(awaiting.timer);awaiting=null;if(d.accepted&&finished.id===generation&&finished.quality==="full")accepted={revision:finished.revision,sources:finished.sources};status(d.accepted?(frozen?"Frozen Slice transferred":"Linked Slice transferred"):"Linked plot rejected result");pump();}
  else if(d.type==="MAP"&&ready&&typeof d.channel==="string"&&catalog.some(c=>c.id===d.channel)){if(mapKey!==d.channel){mapKey=d.channel;request("full");}}
  else if(d.type==="STYLE"&&ready){const candidate=boundedStyle(d.style);if(candidate)style=candidate;}
  else if(d.type==="DOCK"&&ready)switchMode("dock");
  else if(d.type==="WINDOW"&&ready&&target.mode==="dock")switchMode("popup");
  else if(d.type==="CLOSE")close();
 }
 local.addEventListener("message",receive);
 timer=setInterval(()=>{
  if(!target.current()||ready&&!samePage()){close();return;}
  if(!ready){if(performance.now()>deadline){status("Linked 2Dmap did not respond; check matching development version");close();}return;}
  const r=readParts();
  if(!frozen&&!r.blocked&&scientificKey(r)!==key)request("full");
 },250);
 function setFrozen(on){
  if(on){if(frozen)return true;if(!accepted||running||desired||awaiting||!sameSource(accepted.revision,readParts())){status("Wait for a full current Slice before freezing");return false;}frozen=accepted;clearTimeout(fullTimer);onFrozen(true,frozen.sources.primary);status("Frozen source");}
  else{frozen=null;onFrozen(false);request("full");}
  return true;
 }
 return {request,close,switchMode,setFrozen,get win(){return peer;}};
}
