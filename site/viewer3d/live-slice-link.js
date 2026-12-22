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
export function mountLinkedSliceControls(body,{open,edit}){
 if(body.querySelector("[data-linked-slice]"))return null;
 const group=document.createElement("div");group.className="subgrp";group.style.flexBasis="100%";group.dataset.linkedSlice="1";
 group.innerHTML='<span class="subTitle">Linked 2Dmap</span><label style="flex-basis:100%;min-width:0">2Dmap URL <input data-url type="url" aria-label="2Dmap URL" style="min-width:0;flex:1;width:100%" placeholder="2Dmap URL"></label><button type="button" data-dock>Show alongside 3D</button><button type="button" data-open>Open linked 2D plot</button><div data-settings hidden style="display:none;flex-basis:100%"><label>Geometry <select data-geometry><option value="volume">Scalar source</option><option value="field">Field source</option></select></label><label>Plane <select data-mode><option value="axis">axis coordinate</option><option value="pointNormal">point + normal</option><option value="threePoints">three points</option></select></label><div data-axisbox><label>Axis <select data-axis><option>x</option><option>y</option><option selected>z</option></select></label><label>Position <input data-position type="range" min="0" max="1" step="0.001" value="0.5"><output data-position-label>0.500</output></label></div><div data-pointbox hidden><label>Point (Å) <input data-point value="0,0,0"></label><label>Normal <input data-normal value="0,0,1"></label></div><div data-threebox hidden><label>P1 (Å) <input data-p1 value="0,0,0"></label><label>P2 (Å) <input data-p2 value="1,0,0"></label><label>P3 (Å) <input data-p3 value="0,1,0"></label></div><label>Full resolution <select data-resolution><option>256</option><option selected>512</option><option>1024</option></select></label><label>Glyph stride <select data-stride><option selected>8</option><option>16</option><option>32</option></select></label><label>Atom tolerance (Å) <input data-tolerance type="number" min="0" max="100" step="0.05" value="0.75"></label><label><input type="checkbox" data-plane checked> Show plane in 3D</label></div>';
 const el=k=>group.querySelector("[data-"+k+"]"),show=on=>{el("settings").hidden=!on;el("settings").style.display=on?"block":"none";el("url").disabled=on;};
 const urlKey="pqv-linked-2dmap-url:"+location.pathname;
 const urlInput=el("url");try{urlInput.value=localStorage.getItem(urlKey)||defaultLinked2DmapURL(location);}catch(_){urlInput.value=defaultLinked2DmapURL(location);}
 function saveURL(){const url=checkedLinked2DmapURL(urlInput.value,location);try{localStorage.setItem(urlKey,url.href);}catch(_){}return url.href;}
 function updateUI(){const m=el("mode").value;el("axisbox").hidden=m!=="axis";el("pointbox").hidden=m!=="pointNormal";el("threebox").hidden=m!=="threePoints";el("position-label").textContent=Number(el("position").value).toFixed(3);}
 function read(){
  const mode=el("mode").value,definition=mode==="axis"?{mode,axis:el("axis").value,position:Number(el("position").value),positionUnit:"fractional"}:mode==="pointNormal"?{mode,point:vec(el("point").value),normal:vec(el("normal").value)}:{mode,points:["p1","p2","p3"].map(k=>vec(el(k).value))};
  const atomTolerance=Number(el("tolerance").value);
  if(!Number.isFinite(atomTolerance)||atomTolerance<0||atomTolerance>100)throw Error("Invalid atom tolerance");
  return {definition,url:saveURL(),fieldPrimary:el("geometry").value==="field",atomTolerance,fullPx:Number(el("resolution").value),glyphStride:Number(el("stride").value),showPlane3D:el("plane").checked};
 }
 el("open").onclick=()=>open("popup");el("dock").onclick=()=>open("dock");
 el("position").oninput=()=>{updateUI();edit("preview");};
 el("settings").onchange=()=>{updateUI();edit("full");};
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
   el("mode").value=mode;el("geometry").value=o.fieldPrimary?"field":"volume";el("resolution").value=String(o.fullPx);el("stride").value=String(o.glyphStride);el("tolerance").value=String(o.atomTolerance);el("plane").checked=o.showPlane3D;
   if(mode==="axis"){el("axis").value=o.axis;el("position").value=String(o.position);}
   if(mode==="pointNormal"){el("point").value=o.point.join(",");el("normal").value=o.normal.join(",");}
   if(mode==="threePoints")o.points.forEach((p,i)=>el("p"+(i+1)).value=p.join(","));
   urlInput.value=defaultLinked2DmapURL(location);updateUI();return read();
  }
  body.append(group);updateUI();return {read,show,configure};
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
 return {peer,mode,current:()=>frame.isConnected&&frame.contentWindow===peer&&!peer.closed,focus:()=>pane.scrollIntoView({block:"nearest"}),dispose:()=>{observer.disconnect();pane.remove();delete viewer.dataset.linkedDock;onResize?.();}};
}

const boundedStyle=value=>{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const entries=Object.entries(value);
 if(entries.length>256||!entries.every(([k,v])=>/^[A-Za-z][A-Za-z0-9]*$/.test(k)&&["string","number","boolean"].includes(typeof v)&&(typeof v!=="string"||v.length<=2000)&&(typeof v!=="number"||Number.isFinite(v))))return null;
 return JSON.stringify(value).length<=32768?Object.fromEntries(entries):null;
};
export function openLinkedSlice({local=window,mode="popup",start,stop,readParts,readMetadata,readControls,readSelection,setPlane,status,onClose,onResize}){
 const origin=local.location.origin,baseURL=checkedLinked2DmapURL(readControls().url,local.location);
 const create=mode=>{const token=newPopoutToken(),url=new URL(baseURL);url.hash="pqv-live="+token;const target=linkedTarget(local,mode,url,switchMode,close,onResize);return target?{target,token,url,peer:target.peer}:null;};
 let binding=create(mode);if(!binding)return null;
 let {target,token,url,peer}=binding,style=null,deadline=performance.now()+15000;
 let closed=false,ready=false,worker=null,generation=0,desired=null,running=false,awaiting=null,fullTimer=null,key=null,mapKey=null,catalogKey=null,catalog=[],timer=null;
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
  const revision=readParts();if(revision.blocked)throw Error("Slice owner busy");
  const {data}=readMetadata(revision),control=readControls(),selection=readSelection(),sources=linkedSources(data,control.fieldPrimary?-1:selection.volumeIndex,selection.fieldIndex);
  const plane=linkedPhysicalPlane(sources.primary,control.definition);
  const channels=linkedMapChoices(sources);
  if(!channels.some(c=>c.id===mapKey))mapKey=channels[0].id;
  if(JSON.stringify(channels)!==catalogKey){catalogKey=JSON.stringify(channels);catalog=channels;send("CATALOG",{channels:channels.map(({id,label})=>({id,label})),selected:mapKey});}
  const thinning=[sources.primary,sources.overlay].filter(s=>s?.thinned).map(s=>s.name+" (stride "+s.sliceStride+")").join(", ");
  setPlane(plane,control.showPlane3D);return {revision,sources,control,plane,channel:channels.find(c=>c.id===mapKey),thinning};
 }
 function request(quality="full"){
  if(closed||!ready)return;
  clearTimeout(fullTimer);
  const id=++generation;desired=null;worker?.cancel();send("PENDING",{generation:id,quality});
  try{key=scientificKey(readParts());const input=currentInputs();key=scientificKey(input.revision);desired={id,quality,...input};status(quality==="preview"?"Linked Slice preview":"Linked Slice computing");pump();}
  catch(e){status(e.message);send("ERROR",{generation:id,message:e.message.slice(0,1024)});}
  if(quality==="preview")fullTimer=setTimeout(()=>request("full"),180);
 }
 async function pump(){
  if(closed||!ready||running||awaiting||!desired)return;
  const task=desired;desired=null;running=true;
  const fresh=()=>!closed&&samePage()&&task.id===generation&&sameSource(task.revision,readParts());
  try{
   const session=await started;if(!fresh())return;
   await session.sync(task.revision,task.sources.volumeIndex,task.sources.fieldIndex);
   if(!fresh())return;
   const {control,channel,quality}=task,request={linked:true,plane:task.plane,quality,maxPx:quality==="preview"?96:control.fullPx,showGlyphs:quality==="full",glyphStride:control.glyphStride,glyphComponent:(task.sources.overlay??task.sources.primary).fieldType==="tensor"?(channel.component==="eig3max"?"eig3max":"frobenius3d"):"magnitude",atomTolerance:control.atomTolerance,component:channel.component,mapFromOverlay:channel.mapFromOverlay};
   const {result}=await session.compute(task.revision,request,{contours:false},{transient:true});
   if(!fresh())return;
   if(!send("RESULT",{generation:task.id,quality,channel:channel.id,thinning:task.thinning,result},[result.arrays.values.buffer,result.arrays.mask.buffer]))throw Error("Linked 2Dmap window unavailable");
   awaiting={id:task.id,timer:setTimeout(()=>{status("Linked 2Dmap acknowledgement timed out");close();},10000)};
  }catch(e){if(!closed&&task.id===generation){status(e.message);send("ERROR",{generation:task.id,message:String(e.message||e).slice(0,1024)});}}
  finally{running=false;if(!closed&&task.id===generation&&!fresh()){key=null;}pump();}
 }
 function receive(e){
  const d=e.data;if(closed||e.source!==peer||e.origin!==origin||!samePage()||d?.protocol!==PROTOCOL||d.token!==token)return;
  if(d.type==="READY"&&!ready){ready=true;if(style)send("STYLE",{style});request("full");}
  else if(d.type==="ACK"&&awaiting?.id===d.generation&&typeof d.accepted==="boolean"){clearTimeout(awaiting.timer);awaiting=null;status(d.accepted?"Linked Slice transferred":"Linked plot rejected result");pump();}
  else if(d.type==="MAP"&&ready&&typeof d.channel==="string"&&catalog.some(c=>c.id===d.channel)){if(mapKey!==d.channel){mapKey=d.channel;request("full");}}
  else if(d.type==="STYLE"&&ready){const candidate=boundedStyle(d.style);if(candidate)style=candidate;}
  else if(d.type==="DOCK"&&ready)switchMode("dock");
  else if(d.type==="CLOSE")close();
 }
 local.addEventListener("message",receive);
 timer=setInterval(()=>{
  if(!target.current()||ready&&!samePage()){close();return;}
  if(!ready){if(performance.now()>deadline){status("Linked 2Dmap did not respond; check matching development version");close();}return;}
  const r=readParts();
  if(!r.blocked&&scientificKey(r)!==key)request("full");
 },250);
 return {request,close,switchMode,get win(){return peer;}};
}
