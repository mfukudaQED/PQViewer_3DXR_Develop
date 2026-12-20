// SPDX-License-Identifier: MPL-2.0
import {dot,add,sub,mul,gridInverse,sample} from "../slice/sampling.js";
import {eigenSym3Field} from "../../compat/legacy-glyph3d.js";
import {densityInterpolator,imagesWithin} from "./topology.js";
import {world} from "./basin.js";
const norm=v=>Math.hypot(...v),wrap=(x,n)=>(x%n+n)%n;
export function vectorSampler(s,f){
 const inverse=gridInverse(f),n=f.dimensions;
 if(f.components!==3||f.values.length!==n.reduce((a,b)=>a*b,3))throw Error("Expected Cartesian vector field");
 // Periodic image comparison requires the same physical cell; grids may differ in resolution.
 const periods=n.map((x,a)=>x-(s.periodic[a]&&s.duplicate[a]?1:0));
 for(let a=0;a<3;a++)if(s.periodic[a]&&norm(sub(mul(f.grid[a],periods[a]),mul(s.grid[a],s.dimensions[a])))>1e-7)throw Error("Tension and density periodic cells differ");
 if(s.periodic.some(Boolean)&&norm(sub(s.origin,f.origin))>1e-7)throw Error("Periodic tension grid origin differs");
 return p=>{
  if(!s.periodic.some(Boolean))return sample(f,inverse,p);
  const q=inverse(p);if(q.some((x,a)=>!s.periodic[a]&&(x< -1e-8||x>n[a]-1+1e-8)))return null;
  const t=q.map((x,a)=>s.periodic[a]?wrap(x,periods[a]):Math.max(0,Math.min(n[a]-1,x))),lo=t.map((x,a)=>s.periodic[a]?Math.floor(x):Math.min(n[a]-2,Math.floor(x))),d=t.map((x,a)=>x-lo[a]),v=[0,0,0];
  for(let i=0;i<2;i++)for(let j=0;j<2;j++)for(let k=0;k<2;k++){
   const off=[i,j,k],q=lo.map((x,a)=>s.periodic[a]?wrap(x+off[a],periods[a]):x+off[a]),w=off.reduce((z,x,a)=>z*(x?d[a]:1-d[a]),1),id=((q[0]*n[1]+q[1])*n[2]+q[2])*3;
   for(let a=0;a<3;a++)v[a]+=w*f.values[id+a];
  }return v.every(Number.isFinite)?v:null;
 };
}
function distanceSegment(p,a,b){const d=sub(b,a),dd=dot(d,d),t=dd?Math.max(0,Math.min(1,dot(sub(p,a),d)/dd)):0;return norm(sub(p,add(a,mul(d,t))));}
function symmetricAxis(sample,p,h){
 const j=Array.from({length:3},()=>[0,0,0]);
 for(let a=0;a<3;a++){const d=[0,0,0];d[a]=h;const u=sample(add(p,d)),v=sample(sub(p,d));if(!u||!v)return null;for(let b=0;b<3;b++)j[b][a]=(u[b]-v[b])/(2*h);}
 const sym=j.map((r,a)=>r.map((x,b)=>(x+j[b][a])*.5)),scale=Math.max(...sym.flat().map(Math.abs));if(!(scale>0))return null;
 const eig=eigenSym3Field(sym.map(r=>r.map(x=>x/scale)));
 if(Math.abs(Math.abs(eig[0].value)-Math.abs(eig[1].value))<1e-6)return null;
 return eig[0].vector;
}
export function compareLagrange(s,topology,lp,f,radius=.5){
 if(!(Number.isFinite(radius)&&radius>0&&radius<=20))throw Error("Invalid BCP–LP comparison radius");
 const density=densityInterpolator(s),tension=vectorSampler(s,f),rows=[],h=Math.min(...f.grid.map(norm))*.2;
 for(const path of topology.paths){
  const b=topology.points[path.bcpId],t=tension(b.position),endpoints=path.endpoints;
  // No nearest-atom fallback: a pair is defined only by two traced nuclear endpoints.
  const pair=path.kind==="bond-path"&&endpoints.every(e=>e?.atomIndex!=null)?endpoints.map(e=>({atomIndex:e.atomIndex,image:e.atomImage})):null;
  const matches=[];
  for(const point of lp.points){
   for(const im of imagesWithin(s,b.position,point.position,radius)){
    const pos=im.position,delta=sub(pos,b.position),pathDistance=Math.min(...path.branches.flatMap(br=>br.points.slice(1).map((p,i)=>distanceSegment(pos,br.points[i],p))));
    if(pathDistance>radius)continue;
    const rho=density.evaluate(pos),axis=symmetricAxis(tension,pos,h);
    const angle=axis?Math.acos(Math.min(1,Math.abs(dot(axis,b.axes[2]))))*180/Math.PI:null;
    matches.push({bcpId:b.id,lpIndex:point.index,lpImage:im.image,lpPosition:pos,displacement:delta,distance:im.distance,pathDistance,pair,association:pair?"candidate-near-traced-pair":"candidate-unresolved-pair",rhoAtBCP:b.rho,rhoAtLP:rho?.rho??null,laplacianAtLP:rho?rho.hessian.reduce((v,r,a)=>v+r[a],0):null,tensionAtBCP:t,tensionMagnitudeAtBCP:t?norm(t):null,tensionMagnitudeAtLP:point.magnitude??null,lpDivergence:point.divergence??null,axisAngleDegrees:angle,axisDefinition:"dominant absolute eigenvalue of symmetric tension Jacobian"});
   }
  }
  matches.sort((a,b)=>a.distance-b.distance);
  if(matches.length)rows.push(...matches.map(m=>({...m,candidateCount:matches.length})));else rows.push({bcpId:b.id,pair,association:"unmatched",candidateCount:0,rhoAtBCP:b.rho,tensionAtBCP:t,tensionMagnitudeAtBCP:t?norm(t):null});
 }
 return {rows,tensionSource:f.name,tensionUnit:f.unit||"unknown",densityUnit:"e/angstrom^3",coordinateUnit:"angstrom",radius,associationRule:"all LP images within radius of BCP and its traced paths; not independently certified LP atom assignment"};
}
const quote=x=>'"'+String(x??"").replaceAll('"','""')+'"';
const csv=rows=>rows.map(r=>r.map(quote).join(",")).join("\n")+"\n";
export function topologyCSV(t){return csv([["id","type","rank","signature","x_A","y_A","z_A","rho_e_A3","gradient_e_A4","lambda1_e_A5","lambda2_e_A5","lambda3_e_A5","laplacian_e_A5","atom_index_zero_based","atom_image"],...t.points.map(p=>[p.id,p.type,p.rank,p.signature,...p.position,p.rho,p.gradientNorm,...p.eigenvalues,p.laplacian,p.atomIndex,p.atomImage?.join(" ")])]);}
export function pathsCSV(t){
 const rows=[["kind","bcp_id","branch","point_index","x_A","y_A","z_A","termination","endpoint_cp_id","endpoint_atom_index_zero_based","endpoint_atom_image"]];
 for(const p of t.paths)for(const [i,b] of p.branches.entries())b.points.forEach((q,j)=>rows.push([p.kind,p.bcpId,i,j,...q,b.reason,b.end?.cpId,b.end?.atomIndex,b.end?.atomImage?.join(" ")]));
 for(const [i,b] of t.gradients.entries())b.points.forEach((q,j)=>rows.push(["gradient-"+b.direction,"",i,j,...q,b.reason,b.end?.cpId,b.end?.atomIndex,b.end?.atomImage?.join(" ")]));
 return csv(rows);
}
export function comparisonCSV(c){const keys=["bcpId","lpIndex","lpImage","lpPosition","displacement","distance","pathDistance","pair","association","candidateCount","rhoAtBCP","rhoAtLP","laplacianAtLP","tensionAtBCP","tensionMagnitudeAtBCP","tensionMagnitudeAtLP","lpDivergence","axisAngleDegrees","axisDefinition"];return csv([[...keys,"tensionUnit","densityUnit","coordinateUnit"],...c.rows.map(r=>[...keys.map(k=>typeof r[k]==="object"?JSON.stringify(r[k]):r[k]),c.tensionUnit,c.densityUnit,c.coordinateUnit])]);}
