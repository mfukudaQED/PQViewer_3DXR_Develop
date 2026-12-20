// SPDX-License-Identifier: MPL-2.0
import {createFieldRenderer} from "./field-renderer.js";
const BOHR=.529177210903,norm=v=>Math.hypot(...v);
const colors={NCP:[.2,.75,.3,1],BCP:[1,.55,.12,1],RCP:[.3,.65,1,1],CCP:[.8,.3,.85,1],degenerate:[.6,.6,.6,1]};
function fieldSource(f,atoms){
 const u=f.kind==="fieldcube"?String(f.coordinateUnit||"").toLowerCase():"angstrom";
 const factor=["bohr","a.u."].includes(u)?BOHR:["angstrom","å","ångström"].includes(u)?1:null;
 if(factor===null)throw Error("Unknown source coordinate unit");
 const scale=v=>v.map(x=>x*factor);
 return {name:f.name,dimensions:[f.nx,f.ny,f.nz],grid:(f.gridVectors||f.grid).map(v=>scale(v.v||v)),origin:scale(f.origin),values:f.values,components:f.components||1,unit:f.valueUnit||"unknown",atoms:f.atoms?.length?f.atoms.map(a=>({symbol:a.symbol,position:scale(a.position)})):atoms.map(a=>({symbol:a.symbol,position:a.position.slice()}))};
}
export function createBaderTopology({core,owner,requestRender}){
 const state=()=>core.getViewerState(),boundary=()=>globalThis.pqcaSourceBoundary;
 const geometry=()=>JSON.stringify([owner.atomRows(),state().atoms.map(a=>[a.symbol,a.position]),state().cell,state().origin]);
 let result=null,renderer=null,worker=null,stop=null,stamp=null,geom=null,lpSignature=null,lpRef=null,displaySource=null,graphEdges=[],onChange=()=>{},style={};
 const clear=()=>{stop?.();result=null;displaySource=null;graphEdges=[];stamp=geom=lpSignature=lpRef=null;if(renderer){renderer.dispose();renderer=null;}onChange(null);};
 const valid=()=>stamp===boundary().stamp();
 function checkLagrange(){
  if(!lpRef)return true;
  // Compare the actual committed point array and its existing recipe, not an unrelated vector field.
  if(state().lagrangePoints!==lpRef)return false;
  return !!globalThis.PQViewerFeatures.isLagrangePointResultCurrent();
 }
 function draw(V){
  if(!result)return;
  if(!valid()){clear();return;}
  // Lagrange comparison is invalidated when its inputs change; density topology remains independent.
  if(lpRef&&!checkLagrange()){result={...result,comparison:null,csv:{...result.csv,comparison:null}};lpRef=lpSignature=null;if(renderer)refreshStyle();onChange(result);}
  renderer?.draw(V);
 }
 function syncGeometry(){if((worker||result)&&geom!==geometry())clear();}
 function drawPacket(data,source){
  const lines=[],segment=(a,b,c)=>lines.push(...a,...c,...b,...c),size=style.size??Math.min(...source.grid.map(norm))*.25;
  const color=(hex,fallback)=>hex?[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).concat(1):fallback;
  for(const cp of data.topology.points)if(style.showPoints!==false&&style.types?.[cp.type]!==false)for(let a=0;a<3;a++){const d=[0,0,0];d[a]=size;segment(cp.position.map((x,i)=>x-d[i]),cp.position.map((x,i)=>x+d[i]),color(style.colors?.[cp.type],colors[cp.type]));}
  if(style.showBond!==false)for(const p of data.topology.paths)for(const b of p.branches)for(let i=1;i<b.points.length;i++)segment(b.points[i-1],b.points[i],p.kind==="bond-path"?color(style.bondColor,[1,.68,.18,1]):[.7,.7,.7,.75]);
  if(style.showGradient!==false)for(const b of data.topology.gradients)for(let i=1;i<b.points.length;i++)segment(b.points[i-1],b.points[i],color(style.gradientColor,[.15,.75,.9,1]));
  if(style.showComparison!==false)for(const c of data.comparison?.rows||[])if(c.lpPosition)segment(data.topology.points[c.bcpId].position,c.lpPosition,color(style.comparisonColor,[.95,.25,.7,1]));
  const array=new Float32Array(lines);return {mesh:[],lines:array,arrows:new Float32Array(),stats:{},bytes:array.byteLength};
 }
 function refreshStyle(nextStyle){
  if(nextStyle)style=nextStyle;
  if(!result||!displaySource)return;
  if(!renderer)renderer=createFieldRenderer(core);
  renderer.set(drawPacket(result,displaySource));requestRender();
 }
 function buildEdges(data,source,S){
  const map=source.atoms.map(a=>{const ids=S.atoms.map((b,i)=>a.symbol===b.symbol&&norm(a.position.map((x,j)=>x-b.position[j]))<1e-5?i:-1).filter(i=>i>=0);return ids.length===1?ids[0]:null;});
  const periods=source.dimensions.map((n,a)=>n-(data.topology.periodic[a]&&source.duplicate?.[a]?1:0));
  const cellMatches=data.topology.periodic.every((v,a)=>!v||S.cell?.[a]&&norm(source.grid[a].map((x,j)=>x*periods[a]-S.cell[a][j]))<1e-6);
  if(!cellMatches)return null;
  return data.topology.paths.filter(p=>p.kind==="bond-path"&&p.endpoints.every(e=>e?.atomIndex!=null&&map[e.atomIndex]!=null&&e.atomImage)).map(p=>{
   const [a,b]=p.endpoints,i=map[a.atomIndex],j=map[b.atomIndex],shift=b.atomImage.map((x,k)=>x-a.atomImage[k]);
   const vector=S.atoms[j].position.map((x,k)=>x-S.atoms[i].position[k]+shift.reduce((v,t,l)=>v+(t?t*S.cell[l][k]:0),0));
   return {source:i,target:j,sourceSymbol:S.atoms[i].symbol,targetSymbol:S.atoms[j].symbol,shift,vector,distance:norm(vector),method:"bader",bcpId:p.bcpId,pathLength:p.length};
  });
 }
 function edges(){return result&&valid()&&geom===geometry()?graphEdges?.map(e=>structuredClone(e))??null:null;}
 async function run(args,alive,setCancel,onProgress=()=>{}){
  if(worker||!boundary().canWrite())throw Error("Busy Bader source owner");
  const {sourceKind,sourceIndex,compare,render,...options}=args;
  const S=state(),f=(sourceKind==="cube"?S.volumes:S.fields)?.[sourceIndex];
  if(!f||f.kind!=="cube"&&(f.fieldType!=="scalar"||f.components!==1))throw Error("Select a scalar electron density source");
  const source=fieldSource(f,S.atoms);source.duplicate=options.duplicate;let lagrange=null,field=null;
  if(compare){
   lagrange=globalThis.PQViewerFeatures.readLagrangeResult("points");
   const tension=S.fields[lagrange.fieldIndex];
   if(!tension||tension.fieldType!=="vector"||tension.components!==3)throw Error("Current LP result requires a vector tension field");
   if(!["angstrom","å","ångström"].includes(String(tension.coordinateUnit||"angstrom").toLowerCase()))throw Error("LP comparison requires angstrom coordinates in the existing Lagrange result");
   field=fieldSource(tension,[]);
  }
  const originalStamp=boundary().stamp(),originalGeometry=geometry(),originalLP=compare?S.lagrangePoints:null,originalSignature=lagrange?JSON.stringify(lagrange):null;
  if(!result)geom=originalGeometry;
  const w=new Worker(new URL("../src/compute/bader/topology-worker.js",import.meta.url),{type:"module"});worker=w;
  // Cancel or replace only the pending job, never the preceding committed result.
  const data=await new Promise((resolve,reject)=>{
   const finish=(error,value)=>{if(worker!==w)return;worker=null;stop=null;w.terminate();setCancel(null);error?reject(error):resolve(value);};
   stop=()=>finish(Error("Bader topology cancelled"));setCancel(stop);
   w.onerror=e=>finish(Error(e.message||"Bader topology worker failed"));
   w.onmessage=e=>{if(e.data.progress!==undefined){onProgress(e.data.progress);return;}finish(e.data.error?Error(e.data.error):null,e.data);};
   w.postMessage({source,options,lagrange,field});
  });
  if(!alive()||originalStamp!==boundary().stamp()||originalGeometry!==geometry()||!boundary().canWrite()||compare&&(state().lagrangePoints!==originalLP||JSON.stringify(globalThis.PQViewerFeatures.readLagrangeResult("points"))!==originalSignature))throw Error("Stale Bader topology result");
  let next=null;
  if(render){next=createFieldRenderer(core);try{next.set(drawPacket(data,source));}catch(e){next.dispose();throw e;}}
  renderer?.dispose();renderer=next;result=data;displaySource=source;graphEdges=buildEdges(data,source,S);stamp=originalStamp;geom=originalGeometry;lpRef=originalLP;lpSignature=originalSignature;onChange(result);requestRender();return data;
 }
 return {run,draw,syncGeometry,clear,dispose:clear,cancel:()=>stop?.(),busy:()=>!!worker,refreshStyle,edges,read:()=>result&&valid()&&geom===geometry()?{...result,csv:{...result.csv,comparison:checkLagrange()?result.csv.comparison:null}}:null,onChange:fn=>{onChange=fn;}};
}
