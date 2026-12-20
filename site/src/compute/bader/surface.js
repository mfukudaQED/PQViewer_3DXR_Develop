// SPDX-License-Identifier: MPL-2.0
import {world,gridAccess} from "./basin.js";
import {cross,dot,gridInverse,makePlane} from "../slice/sampling.js";
export const OUTSIDE=-4;
const norm=v=>Math.hypot(...v);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const mul=(a,t)=>a.map(x=>x*t);
// The partition labels define the scientific cell faces. Meshes are display copies.
export function* basinFaces(r){
 const {coords,index}=gridAccess(r),n=r.dimensions;
 for(let id=0;id<r.labels.length;id++){
  const q=coords(id),a=r.labels[id];
  for(let axis=0;axis<3;axis++){
   const bq=q.slice();bq[axis]++;
   const other=index(bq),b=other<0?OUTSIDE:r.labels[other];
   const emit=(otherLabel,side,outer)=>{
    if(a===otherLabel||a<0&&otherLabel<0)return null;
    const axes=[(axis+1)%3,(axis+2)%3],bounds=axes.map(t=>[r.periodic[t]?q[t]-.5:Math.max(0,q[t]-.5),r.periodic[t]?q[t]+.5:Math.min(n[t]-1,q[t]+.5)]);
    const pos=outer?q[axis]:q[axis]+side*.5;
    const ps=[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>{const x=q.slice();x[axis]=pos;x[axes[0]]=bounds[0][u];x[axes[1]]=bounds[1][v];return world(r,x);});
    let normal=cross(sub(ps[1],ps[0]),sub(ps[3],ps[0])),area=norm(normal);
    if(!(area>0))return null;
    normal=mul(normal,1/area);
    if(dot(normal,r.grid[axis])*side<0){normal=mul(normal,-1);[ps[1],ps[3]]=[ps[3],ps[1]];}
    const shift=[0,0,0];if(!outer&&r.periodic[axis]&&q[axis]===n[axis]-1)shift[axis]=1;
    return {a,b:otherLabel,shift,area,normal,positions:ps,outer};
   };
   const f=emit(b,1,other<0);if(f)yield f;
   if(!r.periodic[axis]&&q[axis]===0){const f=emit(OUTSIDE,-1,true);if(f)yield f;}
  }
 }
}
export function surfaceMeshes(r,maxFaces=300000){
 const groups=new Map();let faces=0;
 for(const f of basinFaces(r)){
  if(++faces>maxFaces)throw Error("Surface exceeds display mesh budget; use Slice or a smaller grid");
  const [a,b]=f.a<=f.b?[f.a,f.b]:[f.b,f.a],shift=f.a<=f.b?f.shift:f.shift.map(x=>-x),key=[a,b,...shift].join(":");
  if(!groups.has(key))groups.set(key,{key,a,b,shift,area:0,positions:[],normals:[]});
  const g=groups.get(key);g.area+=f.area;
  for(const j of [0,1,2,0,2,3]){g.positions.push(...f.positions[j]);g.normals.push(...f.normal);}
 }
 return [...groups.values()].map(g=>({...g,positions:new Float32Array(g.positions),normals:new Float32Array(g.normals),scalars:new Float32Array(g.positions.length/3),count:g.positions.length/3,role:"basin",pairKey:g.key,color:[.5,.5,.5,.4]}));
}
export function labelSampler(r){
 const inverse=gridInverse({...r,profile:undefined}),{index}=gridAccess(r);
 return p=>{const q=inverse(p);if(q.some((x,i)=>!r.periodic[i]&&(x< -1e-8||x>r.dimensions[i]-1+1e-8)))return OUTSIDE;const id=index(q.map(Math.round));return id<0?OUTSIDE:r.labels[id];};
}
export function basinSlice(r,planeSpec,maxPx=256){
 const plane=makePlane(r,planeSpec),[u0,u1,v0,v1]=plane.extent,ratio=(u1-u0)/(v1-v0),w=Math.max(2,Math.round(maxPx*Math.min(1,ratio))),h=Math.max(2,Math.round(maxPx*Math.min(1,1/ratio))),labels=new Int32Array(w*h),sample=labelSampler(r);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++)labels[j*w+i]=sample(plane.world(u0+(u1-u0)*(i+.5)/w,v1-(v1-v0)*(j+.5)/h));
 return {labels,width:w,height:h,extent:plane.extent};
}
