// SPDX-License-Identifier: MPL-2.0
// C2 tensor-product quintic Hermite interpolation of the original density grid.
// Endpoint derivatives are shared centered differences; open boundaries use linear ghosts.
import {dot,add,sub,mul,gridInverse} from "../slice/sampling.js";
import {world,nuclearMatch} from "./basin.js";
import {eigenSym3Field} from "../../compat/legacy-glyph3d.js";
import {solve3x3,rk4Direction} from "../../compat/legacy-lagrange.js";
const norm=v=>Math.hypot(...v),wrap=(x,n)=>(x%n+n)%n;
const H=[
 [1,0,0,-10,15,-6],[0,1,0,-6,8,-3],[0,0,.5,-1.5,1.5,-.5],
 [0,0,0,10,-15,6],[0,0,0,-4,7,-3],[0,0,0,.5,-1,.5]
];
// Rows multiply the four samples at i-1,i,i+1,i+2.
const C=[[0,-.5,1,0,0,0],[1,0,-2,0,-.5,1],[0,.5,1,1,0,-2],[0,0,0,0,.5,1]];
const polys=C.map(c=>H[0].map((_,j)=>c.reduce((v,x,i)=>v+x*H[i][j],0)));
function weights(t){return [0,1,2].map(d=>polys.map(c=>{let v=0;for(let j=5;j>=d;j--){let a=c[j];for(let k=0;k<d;k++)a*=j-k;v=v*t+a;}return v;}));}
export function densityInterpolator(s){
 const inv=gridInverse(s),n=s.dimensions,invRows=s.inverse,factor=s.factor;
 const canonical=p=>world(s,inv(p).map((x,a)=>s.periodic[a]?wrap(x,n[a]):x));
 function node(i,j,k){
  const q=[i,j,k].map((x,a)=>s.periodic[a]?wrap(x,n[a]):x);
  if(q.every((x,a)=>x>=0&&x<n[a]))return s.values[(q[0]*n[1]+q[1])*n[2]+q[2]]*factor;
  let terms=[[[],1]];
  for(let a=0;a<3;a++){
   const x=q[a],m=n[a],opts=s.periodic[a]?[[wrap(x,m),1]]:x<0?[[0,1-x],[1,x]]:x>=m?[[m-1,x-m+2],[m-2,m-1-x]]:[[x,1]];
   terms=terms.flatMap(([p,v])=>opts.map(([i,w])=>[[...p,i],v*w]));
  }
  let v=0;for(const [[i,j,k],w] of terms)v+=w*s.values[(i*n[1]+j)*n[2]+k];return v*factor;
 }
 function evaluate(p,order=2){
  const q=inv(p);if(q.some((x,a)=>!Number.isFinite(x)||!s.periodic[a]&&(x< -1e-8||x>n[a]-1+1e-8)))return null;
  for(let a=0;a<3;a++)q[a]=s.periodic[a]?wrap(q[a],n[a]):Math.max(0,Math.min(n[a]-1,q[a]));
  const base=q.map((x,a)=>s.periodic[a]?Math.floor(x):Math.min(n[a]-2,Math.floor(x))),w=q.map((x,a)=>weights(x-base[a]));
  let rho=0;const g=[0,0,0],h=Array.from({length:3},()=>[0,0,0]);
  for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++){
   const r=node(base[0]+i-1,base[1]+j-1,base[2]+k-1),ids=[i,j,k],prod=(a=-1,b=-1)=>r*ids.reduce((v,l,d)=>v*w[d][Number(d===a)+Number(d===b)][l],1);
   rho+=prod();if(order>0)for(let a=0;a<3;a++){g[a]+=prod(a);if(order>1)for(let b=a;b<3;b++)h[a][b]+=prod(a,b);}
  }
  for(let a=0;a<3;a++)for(let b=0;b<a;b++)h[a][b]=h[b][a];
  const gradient=[0,1,2].map(i=>g.reduce((v,x,a)=>v+x*invRows[a][i],0));
  const hessian=[0,1,2].map(i=>[0,1,2].map(j=>h.reduce((v,row,a)=>v+row.reduce((z,x,b)=>z+x*invRows[a][i]*invRows[b][j],0),0)));
  return {rho,gradient,hessian,gridGradient:g};
 }
 // Node derivatives are exactly the shared Hermite first derivatives.
 function nodeGradient(q){return [0,1,2].map(a=>{const u=q.slice(),v=q.slice();u[a]++;v[a]--;return (node(...u)-node(...v))*.5;});}
 return {evaluate,nodeGradient,canonical,inv};
}
// Find all periodic images inside a finite Cartesian radius, with a reciprocal bound.
export function imagesWithin(s,p,center,radius){
 const f=gridInverse(s),q=f(p),u=f(center),n=s.dimensions,d=sub(q,u);
 const ranges=d.map((x,i)=>s.periodic[i]?[Math.ceil((x-radius*norm(s.inverse[i]))/n[i]),Math.floor((x+radius*norm(s.inverse[i]))/n[i])]:[0,0]);
 const out=[];
 for(let i=ranges[0][0];i<=ranges[0][1];i++)for(let j=ranges[1][0];j<=ranges[1][1];j++)for(let k=ranges[2][0];k<=ranges[2][1];k++){
  const image=[i,j,k],delta=world({...s,origin:[0,0,0]},image.map((x,a)=>x*n[a])),position=add(center,delta),distance=norm(sub(p,position));if(distance<=radius)out.push({image,position,distance});
 }
 return out.sort((a,b)=>a.distance-b.distance);
}
export function classifyHessian(h,tolerance){
 // Scale before reusing the existing Jacobi solver, whose stopping threshold is absolute.
 const scale=Math.max(...h.flat().map(Math.abs));
 if(!(scale>0))return {type:"degenerate",rank:0,signature:0,eigenvalues:[0,0,0],axes:[[1,0,0],[0,1,0],[0,0,1]],laplacian:0};
 const eig=eigenSym3Field(h.map(r=>r.map(x=>x/scale))).map(e=>({...e,value:e.value*scale})).sort((a,b)=>a.value-b.value);
 const eigenvalues=eig.map(e=>e.value),signs=eigenvalues.map(x=>Math.abs(x)<=tolerance?0:Math.sign(x)),rank=signs.filter(Boolean).length,signature=signs.reduce((a,b)=>a+b,0);
 return {type:rank===3?({"-3":"NCP","-1":"BCP","1":"RCP","3":"CCP"}[signature]):"degenerate",rank,signature,eigenvalues,axes:eig.map(e=>e.vector),laplacian:eigenvalues.reduce((a,b)=>a+b,0)};
}
export function findCriticalPoints(s,opt={},progress=()=>{}){
 const I=densityInterpolator(s),n=s.dimensions,h=Math.min(...s.grid.map(norm)),maxDensity=s.max*s.factor;
 const minDensity=opt.minDensity??maxDensity*1e-8,gradTol=opt.gradientTolerance??maxDensity/h*1e-8,eigTol=opt.eigenTolerance??maxDensity/h**2*1e-7,merge=opt.mergeRadius??h*.15;
 if(![minDensity,gradTol,eigTol,merge].every(x=>Number.isFinite(x)&&x>0)||merge>h)throw Error("Invalid critical point tolerances");
 const maxCandidates=opt.maxCandidates??100000;if(!Number.isSafeInteger(maxCandidates)||maxCandidates<1||maxCandidates>1000000)throw Error("Invalid candidate budget");
 const pts=[],size=n.reduce((a,b)=>a*b,1);
 if(size>8*1024*1024)throw Error("Topology grid exceeds gradient memory budget");
 const g=new Float64Array(size*3);
 const idx=(i,j,k)=>((i*n[1]+j)*n[2]+k)*3;
 for(let i=0;i<n[0];i++)for(let j=0;j<n[1];j++)for(let k=0;k<n[2];k++)g.set(I.nodeGradient([i,j,k]),idx(i,j,k));
 let candidates=0,failed=0;
 // Share exactly the same bounded Newton refinement for both seed sources.
 function refine(seed){
  let p=seed,ev=null;
  for(let step=0;step<40;step++){
   ev=I.evaluate(p);if(!ev||ev.rho<minDensity)break;
   const r=norm(ev.gradient);if(r<=gradTol)break;
   const scale=Math.max(...ev.hessian.flat().map(Math.abs));if(!(scale>0))break;
   let d=solve3x3(ev.hessian.map(a=>a.map(x=>x/scale)),ev.gradient.map(x=>-x/scale));if(!d||!d.every(Number.isFinite))break;
   const len=norm(d);if(len>h)d=mul(d,h/len);
   let accepted=false;for(let l=0;l<10;l++){const next=add(p,mul(d,2**-l)),e=I.evaluate(next,1);if(e&&norm(e.gradient)<r&&norm(sub(next,seed))<=2*Math.max(...s.grid.map(norm))){p=next;accepted=true;break;}}if(!accepted)break;
  }
  ev=I.evaluate(p);
  if(!ev||ev.rho<minDensity||norm(ev.gradient)>gradTol||I.inv(p).some((x,a)=>!s.periodic[a]&&(x<=1e-6||x>=n[a]-1-1e-6)))return null;
  return {p:I.canonical(p),ev};
 }
 function addPoint({p,ev},maximaOnly=false){
  if(pts.some(x=>imagesWithin(s,p,x.position,merge).length))return;
  const cl=classifyHessian(ev.hessian,eigTol);
  if(maximaOnly&&cl.type!=="NCP")return;
  const match=cl.type==="NCP"?nuclearMatch(s,p,opt.captureRadius??.35):null;
  pts.push({id:pts.length,position:p,rho:ev.rho,gradientNorm:norm(ev.gradient),...cl,atomIndex:match?.atomIndex??null,atomImage:match?.image??null,attractorKind:cl.type==="NCP"?(match?"nuclear":"non-nuclear"):null});
 }
 const counts=n.map((x,a)=>s.periodic[a]?x:x-1);
 for(let i=0;i<counts[0];i++){for(let j=0;j<counts[1];j++)for(let k=0;k<counts[2];k++){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];let density=0;
  for(let a=0;a<2;a++)for(let b=0;b<2;b++)for(let c=0;c<2;c++){
   const t=idx((i+a)%n[0],(j+b)%n[1],(k+c)%n[2]);density=Math.max(density,s.values[t/3]*s.factor);
   for(let d=0;d<3;d++){lo[d]=Math.min(lo[d],g[t+d]);hi[d]=Math.max(hi[d],g[t+d]);}
  }
  if(density<minDensity||lo.some((x,a)=>x>0||hi[a]<0))continue;
  if(++candidates>maxCandidates)throw Error("Critical point candidate budget exceeded; increase density cutoff");
  const result=refine(world(s,[i+.5,j+.5,k+.5]));
  if(!result){failed++;continue;}
  addPoint(result);
 }progress(.75*(i+1)/counts[0]);}
 // Nuclear positions are additional seeds, never forced critical points.
 for(const atom of s.atoms){
  const p=atom.position;if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))continue;
  const q=I.inv(p);if(q.some((x,a)=>!Number.isFinite(x)||!s.periodic[a]&&(x<0||x>n[a]-1)))continue;
  if(++candidates>maxCandidates)throw Error("Critical point candidate budget exceeded; increase density cutoff");
  const result=refine(I.canonical(p));
  if(!result){failed++;continue;}
  addPoint(result,true);
 }
 return {points:pts,candidates,failed,interpolation:"C2 quintic Hermite",minDensity,gradientTolerance:gradTol,eigenTolerance:eigTol,mergeRadius:merge};
}
export function traceGradient(s,I,start,maxima,opt={}){
 const h=Math.min(...s.grid.map(norm)),step=opt.pathStep??h*.15,capture=opt.pathCapture??h*.22,maxSteps=opt.pathMaxSteps??4000;
 if(!(step>0&&step<=h&&capture>0&&capture<=h)||!Number.isSafeInteger(maxSteps)||maxSteps<1||maxSteps>20000)throw Error("Invalid gradient path settings");
 const sign=opt.direction==="down"?-1:1,points=[start.slice()];let p=start.slice(),length=0,end=null,reason="step-limit";
 const direction=x=>{const e=I.evaluate(x,1);if(!e)return null;const l=norm(e.gradient);return l>1e-30?mul(e.gradient,sign/l):null;};
 for(let i=0;i<maxSteps;i++){
  const e=I.evaluate(p,1);if(!e){reason="outside";break;}
  const hits=maxima.flatMap(m=>imagesWithin(s,p,m.position,capture).map(x=>({...x,cp:m}))).sort((a,b)=>a.distance-b.distance);
  if(hits.length){const t=hits[0];length+=t.distance;points.push(t.position);end={cpId:t.cp.id,atomIndex:t.cp.atomIndex,cpImage:t.image,atomImage:t.cp.atomImage?.map((x,a)=>x+t.image[a])??null};reason="attractor";break;}
  let next=null;
  for(let l=0;l<8;l++){const q=rk4Direction(direction,p,step*2**-l),v=q&&I.evaluate(q,0);if(v&&sign*(v.rho-e.rho)>=-1e-12*Math.max(1e-30,Math.abs(e.rho))&&norm(sub(q,p))>1e-9){next=q;break;}}
  if(!next){reason="stationary-or-boundary";break;}length+=norm(sub(next,p));p=next;points.push(p);
 }
 return {points,length,end,reason,direction:sign>0?"up":"down"};
}
export function analyzeTopology(s,opt={},progress=()=>{}){
 const out=findCriticalPoints(s,opt,progress),I=densityInterpolator(s),maxima=out.points.filter(p=>p.type==="NCP"),paths=[],h=Math.min(...s.grid.map(norm));
 for(const cp of out.points.filter(p=>p.type==="BCP")){
  const branches=[-1,1].map(sign=>traceGradient(s,I,add(cp.position,mul(cp.axes[2],sign*h*.05)),maxima,{...opt,direction:"up"}));
  for(const b of branches){b.length+=norm(sub(b.points[0],cp.position));b.points.unshift(cp.position.slice());}
  const ends=branches.map(b=>b.end),distinct=ends.every(Boolean)&&(ends[0].cpId!==ends[1].cpId||ends[0].cpImage.some((x,a)=>x!==ends[1].cpImage[a]));
  paths.push({bcpId:cp.id,kind:distinct?"bond-path":"incomplete-gradient-path",branches,length:branches.reduce((v,b)=>v+b.length,0),endpoints:ends});
  if(paths.reduce((n,p)=>n+p.branches.reduce((m,b)=>m+b.points.length,0),0)>250000)throw Error("Gradient path output budget exceeded");
 }
 const targets=opt.direction==="down"?out.points.filter(p=>p.type==="CCP"):maxima,gradients=(opt.seeds||[]).map(p=>traceGradient(s,I,p,targets,opt));
 if(paths.reduce((n,p)=>n+p.branches.reduce((m,b)=>m+b.points.length,0),0)+gradients.reduce((n,p)=>n+p.points.length,0)>250000)throw Error("Gradient path output budget exceeded");progress(1);
 return {...out,paths,gradients,coordinateUnit:"angstrom",densityUnit:"e/angstrom^3",source:s.name,periodic:s.periodic,dimensions:s.dimensions};
}
