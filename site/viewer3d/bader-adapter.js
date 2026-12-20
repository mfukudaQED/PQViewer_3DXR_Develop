// SPDX-License-Identifier: MPL-2.0
import {atomicTotals} from "../src/compute/bader/basin.js";
import {basinSlice,OUTSIDE} from "../src/compute/bader/surface.js";
import {createFieldRenderer} from "./field-renderer.js";
import {createBaderTopology} from "./bader-topology.js";
import {mountBaderIntegration} from "./bader-integration.js";
const BOHR=.529177210903;
const symbols="H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og".split(" ");
const palette=["#4285c5","#e18a45","#479d76","#a277c3","#d65774","#3a9dab","#d1a839","#7790cc"];
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
const fmt=x=>Number.isFinite(x)?x.toFixed(6):"—";
const esc=x=>'"'+String(x??"").replaceAll('"','""')+'"';
function csv(rows){return rows.map(r=>r.map(esc).join(",")).join("\n")+"\n";}
function download(name,data){const a=document.createElement("a"),url=URL.createObjectURL(new Blob([data],{type:"text/csv;charset=utf-8"}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const ui=`<summary>Bader Analysis</summary><div class="foldTabBody">
<div class="subgrp"><span class="subTitle">Source</span>
<label>Reference field <select id="baderSource"></select></label>
<label>Density unit <select id="baderUnit"><option value="">Select unit</option><option value="e/angstrom^3">e/Å³</option><option value="e/bohr^3">e/bohr³</option></select></label>
<label>Integration density <select id="baderIntegrationSource"><option value="same">Reference field</option></select></label>
<label>Integration unit <select id="baderIntegrationUnit"><option value="">Select unit</option><option value="e/angstrom^3">e/Å³</option><option value="e/bohr^3">e/bohr³</option></select></label>
<label>Periodic <input id="baderPx" type="checkbox"> a</label><label><input id="baderPy" type="checkbox"> b</label><label><input id="baderPz" type="checkbox"> c</label>
<label>Duplicate endpoint <input id="baderDx" type="checkbox"> a</label><label><input id="baderDy" type="checkbox"> b</label><label><input id="baderDz" type="checkbox"> c</label>
<label>Vacuum (e/Å³) <input id="baderVacuum" class="miniNum" type="number" min="0" step="any" value="0"></label>
<label>Nuclear match (Å) <input id="baderCapture" class="miniNum" type="number" min="0" step="0.05" value="0.35"></label>
<span class="small">Near-grid; select periodic axes and density units explicitly.</span>
<button id="baderCalculate" type="button">Calculate basins</button><button id="baderCancel" type="button" disabled>Cancel</button><button id="baderClear" type="button">Clear</button>
<span id="baderStatus" class="status" style="flex-basis:100%;white-space:pre-wrap;overflow-wrap:anywhere">Load a density field.</span></div>
<div class="subgrp"><span class="subTitle">Basin</span>
<label><input id="baderShow" type="checkbox" checked> Show basin surface</label>
<label><input id="baderShared" type="checkbox"> Interatomic boundaries only</label>
<label><input id="baderSelected" type="checkbox"> Selected atoms only</label>
<label><input id="baderNna" type="checkbox" checked> Non-nuclear attractors</label>
<label>Basin <select id="baderBasin"><option value="all">All</option></select></label>
<label>Color <input id="baderColor" type="color" value="#4285c5"></label>
<label>Opacity <input id="baderOpacity" class="miniNum" type="number" min="0" max="1" step="0.05" value="0.4"></label>
<label>Surface method <select id="baderSurfaceMethod"><option value="voxel">Voxel</option><option value="smooth" selected>Smooth (Surface Nets)</option></select></label>
<label>Smoothing iterations <input id="baderSmoothIterations" class="miniNum" type="number" min="0" max="10" step="1" value="3"></label>
<label><input id="baderSmoothNormals" type="checkbox" checked> Smooth normals</label>
<span class="small">Display only; scientific boundary integrals use Voxel faces.</span><span id="baderMeshStatus" class="status" style="flex-basis:100%"></span></div>
<div class="subgrp"><span class="subTitle">Atomic properties</span>
<label>Reference charge <select id="baderChargeMode"><option value="none">Unspecified</option><option value="all">All-electron Z</option><option value="explicit">Explicit Z (source atom order)</option></select></label>
<label>Z values <input id="baderReferences" type="text" placeholder="e.g. 1, 7"></label>
<div style="flex-basis:100%;max-height:240px;overflow:auto"><table><thead><tr><th>Atom / Basin</th><th>Electrons</th><th>Charge (e)</th><th>Volume (Å³)</th></tr></thead><tbody id="baderRows"></tbody></table></div>
<span id="baderTotals" class="small" style="flex-basis:100%"></span><button id="baderExport" type="button">Export CSV</button></div>
<div class="subgrp"><span class="subTitle">Basin Slice</span>
<label>Plane <select id="baderSliceMode"><option value="current">Current Slice preview</option><option value="axis">Grid axis</option></select></label>
<label>Axis <select id="baderSliceAxis"><option value="x">a</option><option value="y">b</option><option value="z" selected>c</option></select></label>
<label>Fraction <input id="baderSlicePos" class="miniNum" type="number" min="0" max="1" step="0.05" value="0.5"></label>
<button id="baderSlice" type="button">Plot basin slice</button><button id="baderSliceCSV" type="button">Export slice CSV</button>
<canvas id="baderSliceCanvas" width="256" height="256" style="width:100%;height:auto;max-width:320px;display:none"></canvas><span id="baderSliceStatus" class="small"></span></div>
<div class="subgrp"><span class="subTitle">Critical Points</span>
<button id="baderCPFind" type="button">Find critical points</button><button id="baderCPCancel" type="button" disabled>Cancel</button><button id="baderCPClear" type="button">Clear topology</button>
<label><input id="baderCPShow" type="checkbox" checked> Show critical points</label>
<label><input id="baderCPTypeNCP" type="checkbox" checked> NCP / NNA</label><label>NCP color <input id="baderCPColorNCP" type="color" value="#33bf4d"></label>
<label><input id="baderCPTypeBCP" type="checkbox" checked> BCP</label><label>BCP color <input id="baderCPColorBCP" type="color" value="#ff8c1f"></label>
<label><input id="baderCPTypeRCP" type="checkbox" checked> RCP</label><label>RCP color <input id="baderCPColorRCP" type="color" value="#4da6ff"></label>
<label><input id="baderCPTypeCCP" type="checkbox" checked> CCP</label><label>CCP color <input id="baderCPColorCCP" type="color" value="#cc4dd9"></label>
<label><input id="baderCPTypedegenerate" type="checkbox" checked> degenerate</label><label>degenerate color <input id="baderCPColordegenerate" type="color" value="#999999"></label>
<label>Marker size (Å) <input id="baderCPSize" class="miniNum" type="number" min="0.001" max="10" step="0.01" value="0.08"></label>
<label>Minimum density (e/Å³, 0 = auto) <input id="baderCPMinDensity" class="miniNum" type="number" min="0" step="any" value="0"></label>
<label>Gradient tolerance (0 = auto) <input id="baderCPGradTol" class="miniNum" type="number" min="0" step="any" value="0"></label>
<label>Hessian tolerance (0 = auto) <input id="baderCPEigenTol" class="miniNum" type="number" min="0" step="any" value="0"></label>
<label>Merge radius (Å, 0 = auto) <input id="baderCPMerge" class="miniNum" type="number" min="0" step="any" value="0"></label>
<span id="baderCPStatus" class="status" style="flex-basis:100%;white-space:pre-wrap">Select a reference density and unit above.</span>
<div style="flex-basis:100%;max-height:220px;overflow:auto"><table class="selectionTable"><thead><tr><th>CP</th><th>Position (Å)</th><th>ρ</th><th>∇²ρ</th><th>λ₁, λ₂, λ₃</th></tr></thead><tbody id="baderCPRows"></tbody></table></div>
<button id="baderCPCSV" type="button">Export CP CSV</button></div>
<div class="subgrp"><span class="subTitle">Bond / Gradient Paths</span>
<label><input id="baderBondShow" type="checkbox" checked> Show bond paths</label>
<label>Bond path color <input id="baderBondColor" type="color" value="#ffad2e"></label>
<label><input id="baderGradientShow" type="checkbox" checked> Show gradient paths</label>
<label>Gradient path color <input id="baderGradientColor" type="color" value="#26bfe6"></label>
<label>Cartesian seeds (Å; x,y,z; …) <input id="baderGradientSeeds" type="text" placeholder="0.4,0.2,0"></label>
<label>Direction <select id="baderGradientDirection"><option value="up">Up</option><option value="down">Down</option></select></label>
<label>Step (Å, 0 = auto) <input id="baderPathStep" class="miniNum" type="number" min="0" step="any" value="0"></label>
<label>Capture (Å, 0 = auto) <input id="baderPathCapture" class="miniNum" type="number" min="0" step="any" value="0"></label>
<label>Max steps <input id="baderPathMaxSteps" class="miniNum" type="number" min="1" max="20000" step="1" value="4000"></label>
<span id="baderPathStatus" class="status" style="flex-basis:100%"></span>
<div style="flex-basis:100%;max-height:180px;overflow:auto"><table class="selectionTable"><thead><tr><th>Path</th><th>Length (Å)</th><th>Endpoints / status</th></tr></thead><tbody id="baderPathRows"></tbody></table></div>
<button id="baderPathCSV" type="button">Export path CSV</button></div>
<div class="subgrp"><span class="subTitle">Bader–Lagrange Comparison</span>
<span class="small">Find Lagrange points in the existing Lagrange panel first. Matches are candidates, not independent LP atom assignments.</span>
<label>Match radius (Å) <input id="baderLPMatchRadius" class="miniNum" type="number" min="0.000001" max="20" step="0.05" value="0.5"></label>
<label><input id="baderLPShow" type="checkbox" checked> Show BCP–LP displacement</label>
<label>Displacement color <input id="baderLPColor" type="color" value="#f240b3"></label>
<button id="baderLPCompare" type="button">Compare with current LP</button><button id="baderLPCSV" type="button">Export comparison CSV</button>
<span id="baderLPStatus" class="status" style="flex-basis:100%"></span>
<div style="flex-basis:100%;max-height:220px;overflow:auto"><table class="selectionTable"><thead><tr><th>BCP / LP</th><th>Δr (Å)</th><th>ρ at LP</th><th>|τ| at BCP</th><th>Angle (°)</th><th>Pair / candidate</th></tr></thead><tbody id="baderLPRows"></tbody></table></div></div></div>`;
export function mountBader({core,owner,requestRender}){
 const panel=document.createElement("details");panel.id="baderAnalysisTab";panel.className="foldTab";panel.innerHTML=ui;
 const host=document.querySelector("#pqviewerFeaturesPanel > .grid");if(!host)throw Error("Field panel unavailable");host.appendChild(panel);
 const $=id=>panel.querySelector("#"+id),state=()=>core.getViewerState(),sourceBoundary=()=>globalThis.pqcaSourceBoundary;
 let worker=null,surfaceWorker=null,result=null,mesh=[],renderer=null,colors=new Map(),sourceRef=null,integrationRef=null,stamp=null,geometry=null,sourceAtoms=[],sceneMap=[],lastSlice=null,sourceList=[],sourceSignature="",surfaceError=null,shownKey="";
 const topology=createBaderTopology({core,owner,requestRender});
 const integrationUI=mountBaderIntegration({panel,state,sourceData,readPartition:()=>current()&&geometry===geometryKey()?{source:sourceData(sourceRef),partition:result,options:{unit:result.unit,periodic:result.periodic,duplicate:result.duplicate}}:null,canWrite:()=>sourceBoundary().canWrite(),isBusy:()=>!!worker||topology.busy(),download});
 const status=t=>$("baderStatus").textContent=t;
 function geometryKey(){const s=state();return JSON.stringify([owner.atomRows(),s.atoms.map(a=>[a.symbol,a.position]),s.cell,s.origin]);}
 function sourceRows(){const s=state();return [...(s.volumes||[]),...(s.fields||[]).filter(f=>f.components===1&&f.fieldType==="scalar")];}
 function refreshSources(){
  const list=sourceRows(),key=sourceBoundary().stamp();
  if(key===sourceSignature&&list.length===sourceList.length&&list.every((x,i)=>x===sourceList[i]))return;
  const before=$("baderSource").value===""?null:sourceList[Number($("baderSource").value)],before2=$("baderIntegrationSource").value==="same"?null:sourceList[Number($("baderIntegrationSource").value)];sourceList=list;sourceSignature=key;
  for(const [id,previous,extra] of [["baderSource",before,false],["baderIntegrationSource",before2,true]]){
   const sel=$(id);sel.replaceChildren();if(extra)sel.add(new Option("Reference field","same"));
   if(!extra)sel.add(new Option("Select density",""));
   list.forEach((f,i)=>sel.add(new Option((i+1)+": "+f.name,String(i))));
   sel.value=previous&&list.includes(previous)?String(list.indexOf(previous)):extra?"same":"";
  }
 }
 function sourceData(f){
  if(!f)throw Error("Select a reference density");
  let factor=1;
  if(f.kind==="fieldcube"){const unit=String(f.coordinateUnit||"").toLowerCase();if(["bohr","a.u."].includes(unit))factor=BOHR;else if(!["angstrom","ångström","å"].includes(unit))throw Error("Unsupported FieldCube coordinate unit");}
  const scale=v=>v.map(x=>x*factor),atoms=(f.atoms?.length?f.atoms:state().atoms).map(a=>({symbol:a.symbol,position:f.atoms?.length?scale(a.position):a.position.slice()}));
  return {name:f.name,dimensions:[f.nx,f.ny,f.nz],origin:scale(f.origin),grid:(f.gridVectors||f.grid).map(v=>scale(v.v||v)),values:f.values,atoms};
 }
 function readOptions(){
  const periodic=["x","y","z"].map(a=>$("baderP"+a).checked),duplicate=["x","y","z"].map(a=>$("baderD"+a).checked);
  return {periodic,duplicate,unit:$("baderUnit").value,vacuum:$("baderVacuum").valueAsNumber,captureRadius:$("baderCapture").valueAsNumber,integrationUnit:$("baderIntegrationUnit").value};
 }
 function current(){return result&&stamp===sourceBoundary().stamp()&&sourceRows().includes(sourceRef)&&(!integrationRef||sourceRows().includes(integrationRef));}
 function cancelSurface(message="Surface cancelled"){if(surfaceWorker){surfaceWorker.terminate();surfaceWorker=null;$("baderMeshStatus").textContent=message;}if(!worker)$("baderCancel").disabled=true;}
 function cancel(message="Cancelled"){
  cancelSurface(message);if(worker){worker.terminate();worker=null;status(message);}
  $("baderCalculate").disabled=false;$("baderCancel").disabled=true;
 }
 function clear(message="No current Bader result",redraw=true){
  integrationUI.clear();cancel(message);result=null;mesh=[];sourceRef=integrationRef=null;geometry=stamp=null;lastSlice=null;sourceAtoms=[];sceneMap=[];colors.clear();shownKey="";surfaceError=null;
  if(renderer){renderer.dispose();renderer=null;}
  $("baderRows").replaceChildren();$("baderTotals").textContent="";$("baderBasin").replaceChildren(new Option("All","all"));$("baderSliceCanvas").style.display="none";$("baderSliceStatus").textContent="";
  $("baderMeshStatus").textContent="";status(message);if(redraw)requestRender();
 }
 function references(){
  const mode=$("baderChargeMode").value;
  if(mode==="none")return [];
  if(mode==="all")return sourceAtoms.map(a=>{const z=symbols.indexOf(a.symbol)+1;return z>0?z:null;});
  const t=$("baderReferences").value.trim(),z=t?t.split(/[\s,]+/).map(Number):[];
  if(z.length!==sourceAtoms.length||z.some(x=>!Number.isFinite(x)||x<0))throw Error("Enter one nonnegative reference charge per source atom");
  return z;
 }
 function label(b){if(b.kind==="nuclear"){const a=sourceAtoms[b.atomIndex];return a.symbol+(b.atomIndex+1)+" / Basin "+(b.id+1);}return b.kind==="non-nuclear"?"NNA "+(b.id+1):b.kind;}
 function baseColor(id){return id<0?"#a0a0a0":colors.get(id)||palette[id%palette.length];}
 function basinColor(id){return rgb(baseColor(id));}
 function updateRows(){
  if(!current())return;
  let ref=[];try{ref=references();}catch(e){status(e.message);}
  const atoms=atomicTotals(result,sourceAtoms,ref),rows=$("baderRows");rows.replaceChildren();
  const append=(name,e,q,v,id=null)=>{const tr=document.createElement("tr");for(const [i,x] of [name,fmt(e),fmt(q),fmt(v)].entries()){const td=document.createElement("td");td.textContent=x;if(i===0&&id!==null)td.style.color=baseColor(id);tr.appendChild(td);}rows.appendChild(tr);};
  atoms.forEach(a=>append(a.symbol+(a.atomIndex+1)+(a.basins?"":" (no attractor)"),a.basins?a.electrons:null,a.charge,a.basins?a.volume:null));
  result.attractors.forEach(b=>append(label(b),b.electrons,null,b.volume,b.id));
  result.extra.filter(x=>x.nodes).forEach(b=>append(b.kind,b.electrons,null,b.volume,b.id));
  $("baderTotals").textContent="Total "+fmt(result.totalElectrons)+" e; "+fmt(result.totalVolume)+" Å³; "+result.attractors.length+" attractors. Unresolved and vacuum are not assigned to atoms.";
 }
 function upload(next=mesh){
  if(!next.length){if(renderer){renderer.dispose();renderer=null;}mesh=next;return;}
  const target=renderer||createFieldRenderer(core);
  try{target.set({mesh:next,lines:new Float32Array(),arrows:new Float32Array(),stats:{},bytes:next.reduce((n,m)=>n+m.positions.byteLength+m.normals.byteLength+m.scalars.byteLength,0)});}
  catch(e){if(!renderer)target.dispose();throw e;}
  renderer=target;mesh=next;shownKey="";
 }
 function surfaceOptions(){
  const method=$("baderSurfaceMethod").value,iterations=$("baderSmoothIterations").valueAsNumber,smoothNormals=$("baderSmoothNormals").checked;
  if(!["voxel","smooth"].includes(method)||!Number.isInteger(iterations)||iterations<0||iterations>10)throw Error("Smoothing iterations must be an integer from 0 to 10");
  return {method,iterations,smoothNormals};
 }
 function meshStatus(options,error=null){
  $("baderMeshStatus").textContent=error?"Surface: "+error:options.method==="smooth"?"Smooth surface complete (display only)":"Voxel surface complete";
 }
 function refreshSurface(){
  try{
   const options=surfaceOptions();cancelSurface();
   if(!current()||worker)return;
   const reference=result,initialGeometry=geometry;
   const w=new Worker(new URL("../src/compute/bader/worker.js",import.meta.url),{type:"module"});surfaceWorker=w;$("baderCancel").disabled=false;
   $("baderMeshStatus").textContent="Building display surface…";
   const finish=()=>{if(surfaceWorker!==w)return false;w.terminate();surfaceWorker=null;$("baderCancel").disabled=!worker;return true;};
   w.onmessage=e=>{
    if(!finish())return;
    if(result!==reference||!current()||initialGeometry!==geometryKey())return;
    try{const d=e.data;if(d.error||d.surfaceError)throw Error(d.error||d.surfaceError);upload(d.mesh);surfaceError=null;meshStatus(options);displayStyle();requestRender();}
    catch(err){meshStatus(options,err.message+"; previous mesh retained");}
   };
   w.onerror=e=>{if(finish())meshStatus(options,e.message||"Display worker failed");};
   // Clone labels only for the display worker; committed scientific data stays owned by Main.
   const {labels,dimensions,grid,origin,periodic}=reference;
   w.postMessage({displayPartition:{labels,dimensions,grid,origin,periodic},display:options});
  }catch(e){cancelSurface();$("baderMeshStatus").textContent=e.message;}
 }
 function displayStyle(){
  if(!result)return;
  const selected=$("baderSelected").checked?new Set(core.selectedBaseIndices()):null,which=$("baderBasin").value,alpha=$("baderShow").checked?Math.max(0,Math.min(1,$("baderOpacity").valueAsNumber||0)):0,nna=$("baderNna").checked,shared=$("baderShared").checked;
  const key=JSON.stringify([which,alpha,nna,shared,selected?[...selected]:null,[...colors]]);
  if(key===shownKey)return;shownKey=key;
  const visible=id=>id>=0&&(nna||result.attractors[id].kind!=="non-nuclear")&&(which==="all"||String(id)===which)&&(!selected||sceneMap[result.attractors[id].atomIndex]!=null&&selected.has(sceneMap[result.attractors[id].atomIndex]));
  const styles=new Map();
  for(const m of mesh){
   const ids=[m.a,m.b].filter(visible);
   let color=ids.length?basinColor(ids[0]):[.5,.5,.5];
   if(ids.length===2)color=color.map((x,i)=>(x+basinColor(ids[1])[i])/2);
   styles.set(m.key,[...color,ids.length&&(!shared||m.a>=0&&m.b>=0)?alpha:0]);
  }
  renderer?.setBasinStyles(styles);
 }
 function draw(V){
  refreshSources();integrationUI.refresh();
  topology.draw(V);
  if(!result)return;
  if(!current()){clear("Source changed; calculate basins again.",false);return;}
  displayStyle();renderer?.draw(V);
 }
 function syncGeometry(){
  topology.syncGeometry();
  if((result||worker)&&geometry!==geometryKey())clear("Structure changed; calculate basins again.",false);
 }
 function calculate(){
  try{
   if(worker||topology.busy()||integrationUI.busy()||!sourceBoundary().canWrite())throw Error("Busy source owner");
   refreshSources();const f=$("baderSource").value;if(f==="")throw Error("Select reference density");
   const ref=sourceList[Number(f)],int=$("baderIntegrationSource").value==="same"?null:sourceList[Number($("baderIntegrationSource").value)],source=sourceData(ref),options=readOptions(),integration=int?sourceData(int):null;
   if(!options.unit||int&&!options.integrationUnit)throw Error("Select density units");
   if(!Number.isFinite(options.vacuum)||options.vacuum<0||!Number.isFinite(options.captureRadius)||options.captureRadius<0)throw Error("Invalid thresholds");
   clear("Calculating...",false);
   const initialStamp=sourceBoundary().stamp(),initialGeometry=geometryKey(),display=surfaceOptions();
   geometry=initialGeometry;
   const w=new Worker(new URL("../src/compute/bader/worker.js",import.meta.url),{type:"module"});worker=w;$("baderCalculate").disabled=true;$("baderCancel").disabled=false;
   w.onmessage=e=>{
    if(worker!==w)return;
    const d=e.data;if(d.progress!==undefined){status("Calculating basins: "+Math.round(d.progress*100)+"%");return;}
    cancel();
    try{
     if(d.error)throw Error(d.error);
     if(initialStamp!==sourceBoundary().stamp()||initialGeometry!==geometryKey()||!sourceBoundary().canWrite())throw Error("Stale Bader request");
     result=d.result;mesh=d.mesh;sourceRef=ref;integrationRef=int;stamp=initialStamp;geometry=initialGeometry;sourceAtoms=source.atoms;surfaceError=d.surfaceError;
     const scene=state().atoms;
     // Selection mapping requires a unique matching atom in the current structure.
     sceneMap=sourceAtoms.map(a=>{const candidates=scene.map((b,i)=>b.symbol===a.symbol&&Math.hypot(...b.position.map((x,j)=>x-a.position[j]))<1e-5?i:-1).filter(i=>i>=0);return candidates.length===1?candidates[0]:null;});
     $("baderBasin").replaceChildren(new Option("All","all"),...result.attractors.map(b=>new Option(label(b),String(b.id))));
     updateRows();try{upload();}catch(err){surfaceError=err.message;if(renderer){renderer.dispose();renderer=null;}}
     shownKey="";displayStyle();status("Bader basins complete"+(sceneMap.some(x=>x===null)?" — some source atoms do not match the displayed structure":""));
     meshStatus(display,surfaceError);if(JSON.stringify(display)!==JSON.stringify(surfaceOptions()))refreshSurface();
     requestRender();
    }catch(err){status(err.message);}
   };
   w.onerror=e=>{if(worker===w)cancel(e.message||"Bader worker failed");};
   w.postMessage({source,options,integration,display});
  }catch(e){status(e.message);}
 }
 function slice(){
  if(!current())throw Error("Calculate current basins first");
  const mode=$("baderSliceMode").value;let spec,rs=result;
  if(mode==="current"){
   const plane=globalThis.PQViewerFeatures?._slicePlane;if(!plane)throw Error("Show the existing Slice preview first");
   spec=plane;rs={...result,profile:"legacy-slice"};
  }else spec={mode:"axis",axis:$("baderSliceAxis").value,position:$("baderSlicePos").valueAsNumber,positionUnit:"fractional"};
  const data=basinSlice(rs,spec);lastSlice=data;
  const c=$("baderSliceCanvas");c.width=data.width;c.height=data.height;c.style.display="block";const ctx=c.getContext("2d"),img=ctx.createImageData(c.width,c.height);
  for(let i=0;i<data.labels.length;i++){const id=data.labels[i],col=basinColor(id),edge=i%c.width>0&&data.labels[i-1]!==id||i>=c.width&&data.labels[i-c.width]!==id;for(let j=0;j<3;j++)img.data[4*i+j]=Math.round(col[j]*255*(edge?.55:1));img.data[4*i+3]=id===OUTSIDE?0:255;}
  ctx.putImageData(img,0,0);c.dataset.baderSliceRevision=String(Number(c.dataset.baderSliceRevision||0)+1);$("baderSliceStatus").textContent="Categorical basin labels; current plane coordinates.";
 }
 function exportCSV(){
  if(!current())throw Error("Calculate current basins first");
  const rows=[["kind","id","atom","electrons","charge_e","volume_A3","x_A","y_A","z_A","reference","integration","method","periodic"]];
  const meta=[result.name,result.integrationName||result.name,result.method,result.periodic.join(" ")];
  atomicTotals(result,sourceAtoms,references()).forEach(a=>rows.push(["atom",a.atomIndex+1,a.symbol,a.basins?a.electrons:"",a.charge,a.basins?a.volume:"","","","",...meta]));
  [...result.attractors,...result.extra].filter(b=>b.nodes).forEach(b=>rows.push([b.kind,b.id,b.atomIndex==null?"":b.atomIndex+1,b.electrons,"",b.volume,...(b.position||["","",""]),...meta]));
  rows.push(["total","","",result.totalElectrons,"",result.totalVolume,"","","",...meta]);download("bader.csv",csv(rows));
 }
 function exportSlice(){if(!current()||!lastSlice)throw Error("Plot current basin slice first");const {width,height,labels,extent}=lastSlice,[a,b,c,d]=extent,rows=[["u","v","basin_id"]];for(let j=0;j<height;j++)for(let i=0;i<width;i++)rows.push([a+(b-a)*(i+.5)/width,d-(d-c)*(j+.5)/height,labels[j*width+i]]);download("bader-slice.csv",csv(rows));}
 const cpTypes=["NCP","BCP","RCP","CCP","degenerate"];
 const cpStatus=t=>$("baderCPStatus").textContent=t;
 const lpStatus=t=>$("baderLPStatus").textContent=t;
 function renderTopologyRows(data){
  const fill=(id,rows)=>{const frag=document.createDocumentFragment();for(const row of rows.slice(0,500)){const tr=document.createElement("tr");for(const v of row){const td=document.createElement("td");td.textContent=v??"—";tr.append(td);}frag.append(tr);}$(id).replaceChildren(frag);};
  if(!data){fill("baderCPRows",[]);fill("baderPathRows",[]);fill("baderLPRows",[]);cpStatus("No current topology");$("baderPathStatus").textContent="";lpStatus("No current comparison");}
  else{
   const t=data.topology,c=data.comparison,counts=cpTypes.map(k=>k+" "+t.points.filter(p=>p.type===k).length);
   cpStatus(counts.join(" · ")+"; candidates "+t.candidates+"; unresolved candidates "+t.failed+(t.points.length>500?" (first 500 rows; CSV complete)":""));
   fill("baderCPRows",t.points.map(p=>[p.id+" "+(p.attractorKind==="non-nuclear"?"NNA":p.type),p.position.map(fmt).join(", "),fmt(p.rho),fmt(p.laplacian),p.eigenvalues.map(fmt).join(", ")]));
   const endpoint=e=>e?("CP "+e.cpId+" ["+e.cpImage.join(",")+"]"+(e.atomIndex==null?" NNA":" atom "+(e.atomIndex+1))):"unresolved";
   fill("baderPathRows",[...t.paths.map(p=>[p.kind+" "+p.bcpId,fmt(p.length),p.endpoints.map(endpoint).join(" / ")]),...t.gradients.map((p,i)=>["Gradient "+i+" "+p.direction,fmt(p.length),endpoint(p.end)+" / "+p.reason])]);
   $("baderPathStatus").textContent=t.paths.length+" BCP paths; "+t.gradients.length+" seeded paths"+(t.paths.length+t.gradients.length>500?" (first 500 rows; CSV complete)":"");
   fill("baderLPRows",(c?.rows||[]).map(r=>[r.bcpId+" / "+(r.lpIndex??"—"),fmt(r.distance),fmt(r.rhoAtLP),fmt(r.tensionMagnitudeAtBCP),fmt(r.axisAngleDegrees),(r.pair?.map(e=>"atom "+(e.atomIndex+1)+" ["+e.image.join(",")+"]").join(" / ")||"unassigned")+"; "+r.association]));
   lpStatus(c?c.rows.length+" candidate rows; tension unit: "+c.tensionUnit+(c.rows.length>500?" (first 500 rows; CSV complete)":""):"No current comparison");
  }
  for(const [id,key] of [["baderCPCSV","points"],["baderPathCSV","paths"],["baderLPCSV","comparison"]])$(id).disabled=!data?.csv?.[key];
  globalThis.PQCA?.neighborGraph?.refreshBader?.();
 }
 function topologyStyle(){return {showPoints:$("baderCPShow").checked,types:Object.fromEntries(cpTypes.map(k=>[k,$("baderCPType"+k).checked])),colors:Object.fromEntries(cpTypes.map(k=>[k,$("baderCPColor"+k).value])),size:Number.isFinite($("baderCPSize").valueAsNumber)?Math.max(.001,Math.min(10,$("baderCPSize").valueAsNumber)):.08,showBond:$("baderBondShow").checked,bondColor:$("baderBondColor").value,showGradient:$("baderGradientShow").checked,gradientColor:$("baderGradientColor").value,showComparison:$("baderLPShow").checked,comparisonColor:$("baderLPColor").value};}
 function applyTopologyStyle(){topology.refreshStyle(topologyStyle());}
 function topologyArgs(compare){
  refreshSources();const ref=$("baderSource").value;if(ref==="")throw Error("Select a reference density");
  const f=sourceList[Number(ref)],S=state(),sourceKind=S.volumes.includes(f)?"cube":"field",sourceIndex=(sourceKind==="cube"?S.volumes:S.fields).indexOf(f),options=readOptions();
  if(!options.unit)throw Error("Select density unit");
  const seeds=$("baderGradientSeeds").value.trim().split(";").filter(x=>x.trim()).map(x=>x.trim().split(/[ ,]+/).map(Number));
  if(seeds.length>64||seeds.some(p=>p.length!==3||p.some(x=>!Number.isFinite(x))))throw Error("Enter up to 64 Cartesian x,y,z seeds separated by semicolons");
  const args={sourceKind,sourceIndex,unit:options.unit,periodic:options.periodic,duplicate:options.duplicate,captureRadius:options.captureRadius,compare,render:true,seeds,direction:$("baderGradientDirection").value,matchRadius:$("baderLPMatchRadius").valueAsNumber,pathMaxSteps:$("baderPathMaxSteps").valueAsNumber};
  for(const [id,key] of [["baderCPMinDensity","minDensity"],["baderCPGradTol","gradientTolerance"],["baderCPEigenTol","eigenTolerance"],["baderCPMerge","mergeRadius"],["baderPathStep","pathStep"],["baderPathCapture","pathCapture"]]){const v=$(id).valueAsNumber;if(!Number.isFinite(v)||v<0)throw Error("Invalid topology tolerance");if(v>0)args[key]=v;}
  return args;
 }
 let guiTopologyBusy=false;
 async function runTopologyGui(compare){
  if(guiTopologyBusy||topology.busy()||worker||integrationUI.busy()){cpStatus("Bader calculation busy");return;}
  guiTopologyBusy=true;$("baderCPFind").disabled=$("baderLPCompare").disabled=true;$("baderCPCancel").disabled=false;
  try{const args=topologyArgs(compare);topology.refreshStyle(topologyStyle());cpStatus("Calculating topology…");await topology.run(args,()=>true,()=>{},p=>cpStatus("Calculating topology: "+Math.round(p*100)+"%"));}
  catch(e){cpStatus(e.message);if(compare)lpStatus(e.message);}
  finally{guiTopologyBusy=false;$("baderCPFind").disabled=$("baderLPCompare").disabled=false;$("baderCPCancel").disabled=true;}
 }
 function clearTopology(){topology.clear();requestRender();}
 function exportTopology(key){const data=topology.read()?.csv?.[key];if(!data)throw Error("Calculate current topology first");download("bader-"+key+".csv",data);}
 topology.onChange(renderTopologyRows);
 const topologyInputs=["baderCPMinDensity","baderCPGradTol","baderCPEigenTol","baderCPMerge","baderGradientSeeds","baderGradientDirection","baderPathStep","baderPathCapture","baderPathMaxSteps","baderLPMatchRadius"];
 for(const id of topologyInputs)$(id).onchange=()=>{if(topology.busy())topology.cancel();if(topology.read())cpStatus("Settings changed; displayed result is from the preceding calculation. Recalculate to apply.");};
 for(const id of ["baderCPShow","baderCPSize","baderBondShow","baderBondColor","baderGradientShow","baderGradientColor","baderLPShow","baderLPColor",...cpTypes.flatMap(k=>["baderCPType"+k,"baderCPColor"+k])])$(id).onchange=applyTopologyStyle;
 $("baderCPFind").onclick=()=>void runTopologyGui(false);$("baderLPCompare").onclick=()=>void runTopologyGui(true);$("baderCPCancel").onclick=()=>topology.cancel();$("baderCPClear").onclick=clearTopology;
 for(const [id,key] of [["baderCPCSV","points"],["baderPathCSV","paths"],["baderLPCSV","comparison"]]){$(id).disabled=true;$(id).onclick=()=>{try{exportTopology(key);}catch(e){cpStatus(e.message);}};}
 const safe=fn=>()=>{try{fn();}catch(e){status(e.message);}};
 $("baderCalculate").onclick=calculate;$("baderCancel").onclick=()=>cancel();$("baderClear").onclick=()=>clear();$("baderExport").onclick=safe(exportCSV);$("baderSlice").onclick=safe(slice);$("baderSliceCSV").onclick=safe(exportSlice);
 for(const id of ["baderSource","baderUnit","baderIntegrationSource","baderIntegrationUnit","baderPx","baderPy","baderPz","baderDx","baderDy","baderDz","baderVacuum","baderCapture"])$(id).onchange=()=>{if(result||worker)clear("Settings changed; calculate basins again.");if(!["baderIntegrationSource","baderIntegrationUnit","baderVacuum"].includes(id))clearTopology();};
 for(const id of ["baderShow","baderShared","baderSelected","baderNna","baderOpacity","baderBasin"])$(id).onchange=()=>{if(id==="baderBasin"&&$("baderBasin").value!=="all")$("baderColor").value=baseColor(Number($("baderBasin").value));requestRender();};
 for(const id of ["baderSurfaceMethod","baderSmoothIterations","baderSmoothNormals"])$(id).onchange=refreshSurface;
 $("baderColor").oninput=()=>{const id=$("baderBasin").value;if(id!=="all"){colors.set(Number(id),$("baderColor").value);updateRows();requestRender();}};
 for(const id of ["baderChargeMode","baderReferences"])$(id).onchange=updateRows;
 panel.addEventListener("toggle",()=>{refreshSources();integrationUI.refresh();});refreshSources();integrationUI.refresh();
 function parameters(){return [...panel.querySelectorAll("input[id],select[id]")].map(e=>({key:e.id,controlId:e.id,label:e.closest("label")?.textContent.trim()||e.id,group:"Bader Analysis",type:e.type==="checkbox"?"boolean":e.type==="number"?"number":"string",default:e.type==="checkbox"?e.checked:e.type==="number"?e.valueAsNumber:e.value,level:/^bader(?:CPGradTol|CPEigenTol|CPMerge|PathCapture|PathMaxSteps|KineticTol)$/.test(e.id)?"expert":/^bader(?:D[xyz]|Vacuum|Capture|CPColor.*|CPMinDensity|CPSize|BondColor|GradientColor|PathStep|LPColor|AuxD[xyz]|IntegralUnit|IntegralScale|SmoothIterations|SmoothNormals)$/.test(e.id)?"advanced":"basic",scope:[],updateImpact:/Show|Color|Opacity|Selected|Shared|Nna|SurfaceMethod|SmoothIterations|SmoothNormals/.test(e.id)?"style":"compute"}));}
 const dispose=()=>{topology.dispose();clear("Bader plugin stopped",false);panel.remove();};
 // The detached Control Panel delegates only these typed settings and actions to Main.
 function applySetting(id,value){
  const schema=parameters().find(s=>s.controlId===id),el=schema&&$(id);
  if(!el||el.disabled)throw Error("Unknown Bader setting");
  if(el.type==="checkbox"){if(typeof value!=="boolean")throw Error("Expected boolean");el.checked=value;}
  else if(el.type==="number"){if(typeof value!=="number"||!Number.isFinite(value)||el.min!==""&&value<Number(el.min)||el.max!==""&&value>Number(el.max))throw Error("Invalid Bader number");el.value=String(value);}
  else{if(typeof value!=="string"||value.length>4096||el.tagName==="SELECT"&&![...el.options].some(o=>o.value===value)||el.type==="color"&&!/^#[0-9a-f]{6}$/i.test(value))throw Error("Invalid Bader value");el.value=value;}
  if(el.onchange)el.onchange();else if(el.oninput)el.oninput();
 }
 const actions={calculate,cancel:()=>cancel(),clear:()=>clear(),slice,exportCSV,exportSlice,cpFind:()=>void runTopologyGui(false),lpCompare:()=>void runTopologyGui(true),cpCancel:()=>topology.cancel(),cpClear:clearTopology,cpCSV:()=>exportTopology("points"),pathCSV:()=>exportTopology("paths"),lpCSV:()=>exportTopology("comparison"),...integrationUI.actions};
 function applyAction(action){if(!Object.hasOwn(actions,action))throw Error("Unknown Bader action");return actions[action]();}
 return {draw,syncGeometry,parameters,dispose,applySetting,applyAction,runTopology:topology.run,clearTopology,readBaderEdges:topology.edges};
}
