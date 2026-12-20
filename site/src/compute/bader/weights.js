// SPDX-License-Identifier: MPL-2.0
// Yu and Trinkle, J. Chem. Phys. 134, 064111 (2011), doi:10.1063/1.3553716.
import {dot,cross,add,sub,mul} from "../slice/sampling.js";
import {gridAccess,world,nuclearMatch,VACUUM,UNRESOLVED} from "./basin.js";
const norm=v=>Math.hypot(...v);
export function nodeVolume(s,q){return s.voxelVolume*q.reduce((w,x,a)=>w*(!s.periodic[a]&&(x===0||x===s.dimensions[a]-1)?.5:1),1);}
function polygonArea(p){let a=[0,0,0];for(let i=0;i<p.length;i++)a=add(a,cross(p[i],p[(i+1)%p.length]));return norm(a)*.5;}
function unique(p,tol){const out=[];for(const v of p)if(!out.some(w=>norm(sub(v,w))<=tol))out.push(v);return out;}
// Clip a convex polyhedron by the perpendicular bisector of a lattice displacement.
function clip(faces,v,tol){
 const length=norm(v),n=mul(v,1/length),b=length/2,cut=[],out=[];
 for(const f of faces){
  const ps=[],p=f.points;
  for(let i=0;i<p.length;i++){
   const a=p[i],c=p[(i+1)%p.length],da=dot(n,a)-b,dc=dot(n,c)-b;
   if(da<=tol)ps.push(a);
   if((da>tol&&dc< -tol)||(da< -tol&&dc>tol)){const x=add(a,mul(sub(c,a),da/(da-dc)));ps.push(x);cut.push(x);}
   if(Math.abs(da)<=tol)cut.push(a);
  }
  const u=unique(ps,tol);if(u.length>=3&&polygonArea(u)>tol*tol)out.push({...f,points:u});
 }
 const cap=unique(cut,tol);
 if(cap.length>=3){
  const center=mul(cap.reduce(add,[0,0,0]),1/cap.length),ref=Math.abs(n[0])<.8?[1,0,0]:[0,1,0],u0=cross(n,ref),u=mul(u0,1/norm(u0)),w=cross(n,u);
  cap.sort((a,c)=>Math.atan2(dot(sub(a,center),w),dot(sub(a,center),u))-Math.atan2(dot(sub(c,center),w),dot(sub(c,center),u)));
  if(polygonArea(cap)>tol*tol&&!out.some(f=>f.points.every(x=>Math.abs(dot(n,x)-b)<=tol)))out.push({points:cap,vector:v});
 }
 return out;
}
export function voronoiFacets(s){
 const lengths=s.grid.map(norm),orth=s.grid.every((a,i)=>s.grid.every((b,j)=>i===j||Math.abs(dot(a,b))<=1e-10*lengths[i]*lengths[j]));
 if(orth)return {orthogonal:true,facets:[0,1,2].flatMap(a=>[-1,1].map(sign=>({offset:[0,1,2].map(i=>i===a?sign:0),axis:a,coefficient:s.voxelVolume/lengths[a]**2})))};
 // A finite skew boundary needs a clipped, position-dependent Voronoi tessellation.
 if(!s.periodic.every(Boolean))throw Error("Yu–Trinkle requires an orthogonal open grid or a fully periodic skew grid; use Near-grid for mixed/open skew grids");
 // Every point has a lattice site within the covering-radius upper bound R.
 const R=lengths.reduce((a,b)=>a+b,0)/2,tol=R*1e-10,L=R*1.01;
 let faces=[0,1,2].flatMap(a=>[-1,1].map(sign=>({points:[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>{const q=[0,0,0];q[a]=sign*L;q[(a+1)%3]=(2*u-1)*L;q[(a+2)%3]=(2*v-1)*L;return q;}),vector:null})));
 const bounds=s.inverse.map(a=>Math.ceil(2*R*norm(a)+1e-9));
 if(bounds.reduce((n,x)=>n*(2*x+1),1)>200000)throw Error("Skew grid Voronoi search budget exceeded");
 const candidates=[];
 for(let i=-bounds[0];i<=bounds[0];i++)for(let j=-bounds[1];j<=bounds[1];j++)for(let k=-bounds[2];k<=bounds[2];k++){
  if(!i&&!j&&!k)continue;const offset=[i,j,k],v=offset.reduce((a,x,l)=>add(a,mul(s.grid[l],x)),[0,0,0]),d=norm(v);
  if(d<=2*R+tol)candidates.push({offset,v,d});
 }
 candidates.sort((a,b)=>a.d-b.d);
 for(const c of candidates){const old=faces;faces=clip(faces,c.v,tol);for(const f of faces)if(f.vector===c.v)f.offset=c.offset;}
 if(faces.some(f=>!f.vector||!f.offset))throw Error("Incomplete Voronoi cell");
 const volume=faces.reduce((a,f)=>a+polygonArea(f.points)*norm(f.vector)/6,0);
 if(Math.abs(volume-s.voxelVolume)>s.voxelVolume*1e-7)throw Error("Voronoi cell volume inconsistent with grid");
 return {orthogonal:false,facets:faces.map(f=>({offset:f.offset,coefficient:polygonArea(f.points)/norm(f.vector)}))};
}
// One-hot interiors use Int32 labels; only mixed points allocate sparse maps.
export function yuTrinkle(s,{vacuum=0,captureRadius=.35}={},progress=()=>{}){
 const N=s.values.length;if(N>8*1024*1024)throw Error("Weighted integration grid exceeds memory budget");
 const {orthogonal,facets}=voronoiFacets(s),{coords,index}=gridAccess(s),rho=s.values,order=Int32Array.from({length:N},(_,i)=>i);
 order.sort((a,b)=>rho[b]-rho[a]||a-b);
 const labels=new Int32Array(N),mixed=new Map(),attractors=[];let entries=0,maxResidual=0;
 for(let k=0;k<N;k++){
  const i=order[k],q=coords(i),up=[];let sum=0,equal=false;
  if(rho[i]*s.factor<=vacuum){labels[i]=VACUUM;continue;}
  for(const f of facets){
   const j=index(q.map((x,a)=>x+f.offset[a]));if(j<0||j===i)continue;
   const d=rho[j]-rho[i];if(d===0)equal=true;if(!(d>0))continue;
   const c=f.coefficient*(orthogonal?q.reduce((w,x,a)=>w*(a!==f.axis&&!s.periodic[a]&&(x===0||x===s.dimensions[a]-1)?.5:1),1):1)*d;
   up.push([j,c]);sum+=c;
  }
  if(!up.length){
   if(equal||q.some((x,a)=>!s.periodic[a]&&(x===0||x===s.dimensions[a]-1))){labels[i]=UNRESOLVED;continue;}
   const position=world(s,q),match=nuclearMatch(s,position,captureRadius),id=attractors.length;
   attractors.push({id,gridIndex:i,position,kind:match?"nuclear":"non-nuclear",atomIndex:match?.atomIndex??null,image:match?.image??null});labels[i]=id;continue;
  }
  const first=labels[up[0][0]];
  if(up.every(([j])=>!mixed.has(j)&&labels[j]===first)){labels[i]=first;continue;}
  const weights=new Map();
  for(const [j,c] of up){const f=c/sum;for(const [a,w] of mixed.get(j)||[[labels[j],1]])weights.set(a,(weights.get(a)||0)+f*w);}
  const total=[...weights.values()].reduce((a,b)=>a+b,0);maxResidual=Math.max(maxResidual,Math.abs(total-1));
  for(const [a,w] of weights)weights.set(a,w/total);
  labels[i]=[...weights].reduce((a,b)=>b[1]>a[1]?b:a)[0];mixed.set(i,weights);entries+=weights.size;
  if(entries>8*1024*1024)throw Error("Sparse Yu–Trinkle weight budget exceeded");
  if(k%16384===0)progress(k/N);
 }
 progress(1);
 return {labels,mixed,attractors,facets:facets.length,maxResidual,entries,method:"yu-trinkle"};
}
