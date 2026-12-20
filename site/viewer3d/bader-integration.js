// SPDX-License-Identifier: MPL-2.0
// Bader scientific integration uses the committed full-resolution partition and original Field sources.
const fmt=x=>Number.isFinite(x)?Number(x.toPrecision(8)).toString():"—";
const vector=v=>v?.map(fmt).join(", ")||"—";
export function mountBaderIntegration({panel,state,sourceData,readPartition,canWrite,isBusy,download}){
 const section=document.createElement("div");
 section.innerHTML=`<div class="subgrp"><span class="subTitle">Field Integration</span>
 <span class="small">Calculate basins first. Select a physical field; values retain their declared units.</span>
 <label>Integrand <select id="baderIntegralField"><option value="reference">Reference density (e/Å³)</option></select></label>
 <button id="baderUseLPField" type="button">Use Lagrange field</button>
 <label>Region weights <select id="baderWeightMethod"><option value="yu-trinkle">Yu–Trinkle</option><option value="near-grid">Near-grid</option></select></label>
 <label>Kinetic energy density (t) <select id="baderKineticField"><option value="">None</option></select></label>
 <label>Auxiliary duplicate endpoints <input id="baderAuxDx" type="checkbox"> a</label><label><input id="baderAuxDy" type="checkbox"> b</label><label><input id="baderAuxDz" type="checkbox"> c</label>
 <label>Integrand unit override <input id="baderIntegralUnit" type="text" placeholder="native unit"></label>
 <label>Integrand scale <input id="baderIntegralScale" class="miniNum" type="number" step="any" value="1"></label>
 <label>Kinetic zero tolerance <input id="baderKineticTol" class="miniNum" type="number" min="0" step="any" value="0"></label>
 <button id="baderIntegrate" type="button">Integrate regions</button><button id="baderIntegralCancel" type="button" disabled>Cancel</button><button id="baderIntegralCSV" type="button" disabled>Export region CSV</button>
 <span id="baderIntegralStatus" class="status" style="flex-basis:100%;white-space:pre-wrap">No current integration.</span>
 <div style="flex-basis:100%;max-height:220px;overflow:auto"><table class="selectionTable"><thead><tr><th>Region / part</th><th>Volume (Å³)</th><th>Reference electrons</th><th>Component integrals</th></tr></thead><tbody id="baderIntegralRows"></tbody></table></div></div>
 <div class="subgrp"><span class="subTitle">Surface Analysis</span>
 <span class="small">Uses the unsmoothed Near-grid cell faces, not the display mesh or weighted surface. Normal points from A to B.</span>
 <label><input id="baderSurfaceShared" type="checkbox" checked> Basin–basin boundaries only</label>
 <button id="baderSurfaceIntegrate" type="button">Integrate boundaries</button><button id="baderSurfaceCancel" type="button" disabled>Cancel</button><button id="baderSurfaceCSV" type="button" disabled>Export surface CSV</button>
 <span id="baderSurfaceStatus" class="status" style="flex-basis:100%;white-space:pre-wrap">No current surface analysis.</span>
 <div style="flex-basis:100%;max-height:220px;overflow:auto"><table class="selectionTable"><thead><tr><th>A / B / image</th><th>Area (Å²)</th><th>Integral / flux / traction</th><th>∫∇ρ·n dS</th><th>∫|∇ρ·n| dS</th><th>RMS</th></tr></thead><tbody id="baderSurfaceRows"></tbody></table></div></div>`;
 panel.querySelector(".foldTabBody").append(...section.children);
 const $=id=>panel.querySelector("#"+id),status=(mode,t)=>$(mode==="surface"?"baderSurfaceStatus":"baderIntegralStatus").textContent=t;
 let fields=[],pending=null,results={region:null,surface:null};
 function refresh(){
  const S=state(),list=[...(S.volumes||[]),...(S.fields||[])].filter(f=>[1,3,9].includes(f.components||1));
  if(list.length===fields.length&&list.every((x,i)=>x===fields[i]))return;
  const prev=fields[Number($("baderIntegralField").value)],prevK=$("baderKineticField").value===""?null:fields[Number($("baderKineticField").value)];
  fields=list;
  for(const [id,old,reference] of [["baderIntegralField",prev,true],["baderKineticField",prevK,false]]){
   const e=$(id);e.replaceChildren(new Option(reference?"Reference density (e/Å³)":"None",reference?"reference":""));
   list.forEach((f,i)=>{if(reference||(f.components||1)===1)e.add(new Option((i+1)+": "+f.name+" ["+(f.fieldType||"scalar")+"]",String(i)));});
   e.value=old&&list.includes(old)?String(list.indexOf(old)):reference?"reference":"";
  }
  clear();
 }
 function buttons(){
  $("baderIntegrate").disabled=$("baderSurfaceIntegrate").disabled=!!pending;
  $("baderIntegralCancel").disabled=pending?.mode!=="region";$("baderSurfaceCancel").disabled=pending?.mode!=="surface";
  $("baderIntegralCSV").disabled=!results.region;$("baderSurfaceCSV").disabled=!results.surface;
 }
 function cancel(){if(pending){const mode=pending.mode;pending.worker.terminate();pending=null;status(mode,"Cancelled");}buttons();}
 function clear(){cancel();results={region:null,surface:null};$("baderIntegralRows").replaceChildren();$("baderSurfaceRows").replaceChildren();status("region","No current integration.");status("surface","No current surface analysis.");buttons();}
 function aux(f,kinetic=false){
  const d=sourceData(f),scale=kinetic?1:$("baderIntegralScale").valueAsNumber,unit=kinetic?f.valueUnit:$("baderIntegralUnit").value.trim()||f.valueUnit;
  if(!Number.isFinite(scale))throw Error("Invalid integrand scale");
  return {...d,components:f.components||1,unit:unit||"unspecified",scale,duplicate:["x","y","z"].map(a=>$("baderAuxD"+a).checked)};
 }
 function table(id,rows){const frag=document.createDocumentFragment();for(const row of rows.slice(0,500)){const tr=document.createElement("tr");for(const v of row){const td=document.createElement("td");td.textContent=String(v??"—");tr.append(td);}frag.append(tr);}$(id).replaceChildren(frag);}
 function render(mode,data){
  const r=data.result,parts=r.kinetic?["all","drop","atmosphere","zero"]:["all"];
  if(mode==="region"){
   const rows=[];for(const [name,list] of [["Atom",r.atoms],["Basin",r.rows],["Total",[r.total]]])for(const a of list)for(const part of parts){const b=part==="all"?a:a[part];rows.push([name+" "+(name==="Atom"?a.id+1:a.id)+" "+(a.kind||"")+" / "+part,fmt(b.volume),fmt(b.electrons),vector(b.integral)]);}
   table("baderIntegralRows",rows);
   status(mode,r.method+"; "+r.field+"; "+r.components.join(", ")+"; integral unit: "+r.unit+" × Å³"+(r.weighted?"; mixed nodes "+r.weighted.mixedNodes+"; weight residual "+fmt(r.weighted.maxResidual):"")+(r.kinetic?"; split by "+r.kinetic+" (native "+r.kineticUnit+")":"")+(rows.length>500?"; first 500 rows; CSV complete":""));
  }else{
   table("baderSurfaceRows",r.rows.map(a=>[a.a+" / "+a.b+" / "+a.shift.join(","),fmt(a.area),vector(a.integral)+(a.flux===null?"":"; flux "+fmt(a.flux))+(a.traction?"; traction "+vector(a.traction):""),fmt(a.normalDensityFlux),fmt(a.absoluteDensityFlux),fmt(a.rmsDensityFlux)]));
   status(mode,r.method+"; "+r.rows.length+" boundary pairs; "+r.faces+" faces; "+r.components.join(", ")+"; integral/flux/traction unit: "+r.unit+" × Å²; residual e/Å² (RMS e/Å⁴)"+(r.rows.length>500?"; first 500 rows; CSV complete":""));
  }
 }
 function run(mode){
  try{
   if(pending||isBusy()||!canWrite())throw Error("Busy Bader source owner");
   refresh();const p=readPartition();if(!p)throw Error("Calculate current basins first");
   const selected=$("baderIntegralField").value,f=selected==="reference"?null:aux(fields[Number(selected)]);
   const k=$("baderKineticField").value,kinetic=mode==="region"&&k!==""?aux(fields[Number(k)],true):null;
   const options={...p.options,mode,method:$("baderWeightMethod").value,zeroTolerance:$("baderKineticTol").valueAsNumber,sharedOnly:$("baderSurfaceShared").checked};
   const worker=new Worker(new URL("../src/compute/bader/integration-worker.js",import.meta.url),{type:"module"});
   pending={worker,mode};buttons();status(mode,"Calculating…");
   const finish=(error,data)=>{if(pending?.worker!==worker)return;worker.terminate();pending=null;try{if(error)throw Error(error);if(readPartition()?.partition!==p.partition||!canWrite())throw Error("Stale integration result");results[mode]=data;render(mode,data);}catch(e){status(mode,e.message);}buttons();};
   worker.onerror=e=>finish(e.message||"Integration worker failed");
   worker.onmessage=e=>{if(pending?.worker!==worker)return;const d=e.data;if(d.progress!==undefined){status(mode,"Calculating: "+Math.round(d.progress*100)+"%");return;}finish(d.error,d);};
   worker.postMessage({source:p.source,partition:p.partition,field:f,kinetic,options});
  }catch(e){status(mode,e.message);}
 }
 function exportResult(mode){if(!readPartition()||!results[mode])throw Error("Calculate current integration first");download("bader-"+mode+".csv",results[mode].csv);}
 function useLP(){refresh();const S=state(),select=document.getElementById("lagrangeFieldSelect"),i=select&&select.value!==""?Number(select.value):S.activeField,f=S.fields?.[i],j=fields.indexOf(f);if(j<0||f.components!==3){status("region","Select a vector field in Lagrange first");return;}$("baderIntegralField").value=String(j);clear();}
 const actions={integrateRegions:()=>run("region"),integrateSurface:()=>run("surface"),integralCancel:cancel,surfaceCancel:cancel,integralCSV:()=>exportResult("region"),surfaceCSV:()=>exportResult("surface"),useLPField:useLP};
 for(const [id,fn] of Object.entries({baderIntegrate:actions.integrateRegions,baderSurfaceIntegrate:actions.integrateSurface,baderIntegralCancel:cancel,baderSurfaceCancel:cancel,baderIntegralCSV:actions.integralCSV,baderSurfaceCSV:actions.surfaceCSV,baderUseLPField:useLP}))$(id).onclick=()=>{try{fn();}catch(e){status(id.startsWith("baderSurface")?"surface":"region",e.message);}};
 for(const id of ["baderIntegralField","baderWeightMethod","baderKineticField","baderAuxDx","baderAuxDy","baderAuxDz","baderIntegralUnit","baderIntegralScale","baderKineticTol","baderSurfaceShared"])$(id).onchange=clear;
 return {refresh,clear,busy:()=>!!pending,actions};
}
