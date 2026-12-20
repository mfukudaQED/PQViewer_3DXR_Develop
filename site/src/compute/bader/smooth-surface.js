// SPDX-License-Identifier: MPL-2.0
import {basinFaces,surfaceMeshes} from "./surface.js";
import {world} from "./basin.js";
import {cross,dot,sub,gridInverse} from "../slice/sampling.js";

const mod=(x,n)=>(x%n+n)%n;
const length=v=>Math.hypot(...v);
const unit=v=>{const l=length(v);return l>0?v.map(x=>x/l):[0,0,0];};
const addTo=(a,b,scale=1)=>{for(let i=0;i<3;i++)a[i]+=scale*b[i];};

// One dual vertex per multi-label grid cell, shared by every incident interface.
// Periodic copies share the same displacement and pair-normal accumulators.
export function smoothSurfaceMeshes(r,{iterations=3,smoothNormals=true,maxFaces=300000}={}){
 if(!Number.isInteger(iterations)||iterations<0||iterations>10)throw Error("Smoothing iterations must be an integer from 0 to 10");
 const inverse=gridInverse(r),n=r.dimensions,vertices=[],keys=new Map(),faces=[];
 const toGrid=p=>inverse(p).map(x=>Math.round(2*x)/2);
 const canonical=q=>q.map((x,i)=>r.periodic[i]?mod(x+.5,n[i])-.5:x);
 const vector=q=>r.grid[0].map((_,j)=>r.grid.reduce((v,g,i)=>v+q[i]*g[j],0));
 // Limit displacement in both fractional cell coordinates and physical space.
 const cap=.5*Math.min(...r.grid.map(length));
 function vertex(q){
  const c=canonical(q),key=c.join(":");
  if(!keys.has(key)){keys.set(key,vertices.length);vertices.push({q:c,sum:[0,0,0],count:0,d:[0,0,0],neighbors:new Map(),normals:new Map()});}
  return keys.get(key);
 }
 function bounded(v,d){
  const out=d.map((x,i)=>!r.periodic[i]&&(v.q[i]===0||v.q[i]===n[i]-1)?0:Math.max(-.45,Math.min(.45,x)));
  const l=length(vector(out));return l>cap?out.map(x=>x*cap/l):out;
 }
 for(const f of basinFaces(r)){
  if(faces.length>=maxFaces)throw Error("Surface exceeds display mesh budget; use Slice or a smaller grid");
  const q=f.positions.map(toGrid),ids=q.map(vertex),center=[0,1,2].map(i=>q.reduce((s,p)=>s+p[i],0)/4);
  const [a,b]=f.a<=f.b?[f.a,f.b]:[f.b,f.a],shift=f.a<=f.b?f.shift:f.shift.map(x=>-x);
  const pair=[a,b].join(":"),key=[a,b,...shift].join(":");
  const normal=f.a<=f.b?f.normal:f.normal.map(x=>-x);
  faces.push({q,ids,a,b,shift,pair,key,normal,flip:f.a>f.b,area:f.area});
  for(let j=0;j<4;j++){
   const v=vertices[ids[j]];addTo(v.sum,sub(center,q[j]));v.count++;
   for(const k of [(j+1)%4,(j+3)%4]){
    const delta=sub(q[k],q[j]),neighbor=ids[k];
    // Retain distinct image offsets even when a tiny periodic grid repeats an ID.
    v.neighbors.set(neighbor+":"+delta.join(":"),{id:neighbor,delta});
   }
  }
 }
 for(const v of vertices)v.d=bounded(v,v.sum.map(x=>x/v.count));
 // Constrained Jacobi relaxation in the dual cell. The graph is shared across labels.
 for(let step=0;step<iterations;step++){
  const next=vertices.map(v=>{
   if(!v.neighbors.size)return v.d;
   const mean=[0,0,0];for(const {id,delta} of v.neighbors.values()){addTo(mean,delta);addTo(mean,vertices[id].d);}
   return bounded(v,v.d.map((x,i)=>.5*x+.5*mean[i]/v.neighbors.size));
  });
  vertices.forEach((v,i)=>{v.d=next[i];});
 }
 const triangles=[[0,1,2,0,2,3],[0,1,3,1,2,3]];
 const displaced=(f,j)=>world(r,f.q[j].map((x,i)=>x+vertices[f.ids[j]].d[i]));
 function triangulate(f){
  const p=f.q.map((_,j)=>displaced(f,j)),original=f.flip?f.normal.map(x=>-x):f.normal;
  let best=null,quality=0;
  for(const tri of triangles){
   const ns=[0,3].map(k=>cross(sub(p[tri[k+1]],p[tri[k]]),sub(p[tri[k+2]],p[tri[k]])));
   const score=Math.min(...ns.map(v=>dot(v,original)));
   if(score>quality){best={p,tri,ns};quality=score;}
  }
  return best;
 }
 // A shared global reduction avoids inverted triangles without opening interfaces.
 // This is a display safeguard, not a physical surface refinement.
 for(let pass=0;faces.some(f=>!triangulate(f));pass++){
  if(pass===8){for(const v of vertices)v.d=[0,0,0];break;}
  for(const v of vertices)v.d=v.d.map(x=>x*.5);
 }
 const groups=new Map();
 for(const f of faces){
  const t=triangulate(f);if(!t)throw Error("Degenerate display interface");
  f.tri=t.tri;f.p=t.p;f.ns=t.ns.map(v=>f.flip?v.map(x=>-x):v);
  if(!groups.has(f.key))groups.set(f.key,{key:f.key,a:f.a,b:f.b,shift:f.shift,area:0,positions:[],normals:[]});
  if(smoothNormals)for(let k=0;k<6;k++){
   const v=vertices[f.ids[f.tri[k]]];if(!v.normals.has(f.pair))v.normals.set(f.pair,[0,0,0]);
   addTo(v.normals.get(f.pair),f.ns[Math.floor(k/3)]);
  }
 }
 for(const f of faces){
  const g=groups.get(f.key);g.area+=f.area; // Scientific face area is metadata only.
  for(let k=0;k<6;k++){
   const j=f.tri[k],normal=unit(smoothNormals?vertices[f.ids[j]].normals.get(f.pair):f.ns[Math.floor(k/3)]);
   g.positions.push(...f.p[j]);g.normals.push(...(length(normal)>0?normal:unit(f.ns[Math.floor(k/3)])));
  }
 }
 return [...groups.values()].map(g=>({...g,positions:new Float32Array(g.positions),normals:new Float32Array(g.normals),scalars:new Float32Array(g.positions.length/3),count:g.positions.length/3,role:"basin",pairKey:g.key,color:[.5,.5,.5,.4]}));
}

export function displaySurfaceMeshes(r,options={}){
 if(options.method==="smooth")return smoothSurfaceMeshes(r,options);
 if(options.method!==undefined&&options.method!=="voxel")throw Error("Unknown surface method");
 return surfaceMeshes(r);
}
