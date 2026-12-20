// SPDX-License-Identifier: MPL-2.0
// Near-grid ascent with accumulated subgrid correction (Tang et al., 2009).
import {dot,cross,gridInverse} from "../slice/sampling.js";
export const VACUUM=-2,UNRESOLVED=-1,UNASSIGNED=-3;
const BOHR=.529177210903;
const norm=v=>Math.hypot(...v),wrap=(i,n)=>(i%n+n)%n;
export function world(s,q){return s.origin.map((x,j)=>x+s.grid.reduce((v,g,i)=>v+g[j]*q[i],0));}
export function prepareDensity(source,options){
 const {periodic,duplicate=[false,false,false],unit}=options;
 const full=source.dimensions,dim=full.map((n,a)=>n-(periodic[a]&&duplicate[a]?1:0));
 if(!Array.isArray(periodic)||periodic.length!==3||dim.some(n=>!Number.isSafeInteger(n)||n<2)||source.values.length!==full.reduce((a,b)=>a*b,1))throw Error("Invalid scalar grid");
 if(!["e/angstrom^3","e/bohr^3"].includes(unit))throw Error("Declare density units");
 const grid=source.grid,origin=source.origin;gridInverse(source);
 const factor=unit==="e/bohr^3"?1/BOHR**3:1;
 const N=dim.reduce((a,b)=>a*b,1);if(N>32*1024*1024)throw Error("Grid exceeds Bader worker memory budget");
 let values=source.values;
 if(dim.some((n,a)=>n!==full[a])){
  values=new Float32Array(N);let k=0;
  for(let i=0;i<dim[0];i++)for(let j=0;j<dim[1];j++)for(let z=0;z<dim[2];z++)values[k++]=source.values[(i*full[1]+j)*full[2]+z];
 }
 let max=0,min=Infinity;for(const v of values){if(!Number.isFinite(v))throw Error("Nonfinite density");max=Math.max(max,v);min=Math.min(min,v);}
 if(!(max>0)||min< -1e-10*max)throw Error("Reference must be a nonnegative electron density");
 // Check declared duplicate planes before discarding them.
 for(let a=0;a<3;a++)if(periodic[a]&&duplicate[a]){
  for(let i=0;i<full[0];i++)for(let j=0;j<full[1];j++)for(let k=0;k<full[2];k++){
   const q=[i,j,k];if(q[a])continue;const first=source.values[(i*full[1]+j)*full[2]+k];q[a]=full[a]-1;
   const last=source.values[(q[0]*full[1]+q[1])*full[2]+q[2]];
   if(Math.abs(first-last)>Math.max(max*1e-6,1e-30))throw Error("Declared duplicate endpoint planes differ");
  }
 }
 const det=dot(grid[0],cross(grid[1],grid[2])),inverse=[cross(grid[1],grid[2]),cross(grid[2],grid[0]),cross(grid[0],grid[1])].map(v=>v.map(x=>x/det));
 return {dimensions:dim,grid,origin,values,periodic:periodic.slice(),duplicate:duplicate.slice(),factor,voxelVolume:Math.abs(det),inverse,max,atoms:source.atoms||[],name:source.name,unit};
}
export function gridAccess(s){
 const [nx,ny,nz]=s.dimensions,shape=s.dimensions;
 const coords=id=>[Math.floor(id/(ny*nz)),Math.floor(id/nz)%ny,id%nz];
 function index(q){let id=0;for(let a=0;a<3;a++){let i=q[a];if(s.periodic[a])i=wrap(i,shape[a]);else if(i<0||i>=shape[a])return -1;id=id*shape[a]+i;}return id;}
 return {coords,index};
}
// Exact bounded image search inside the nuclear matching sphere, also for skew cells.
export function nuclearMatch(s,p,radius){
 if(!(radius>0))return null;
 let best=null,bd=radius;
 const f=gridInverse(s);
 const q=f(p);
 for(let a=0;a<s.atoms.length;a++){
  const atom=s.atoms[a],u=f(atom.position),d=q.map((x,i)=>x-u[i]),n=s.dimensions;
  const ranges=d.map((x,i)=>s.periodic[i]?[Math.ceil((x-bd*norm(s.inverse[i]))/n[i]),Math.floor((x+bd*norm(s.inverse[i]))/n[i])]:[0,0]);
  for(let i=ranges[0][0];i<=ranges[0][1];i++)for(let j=ranges[1][0];j<=ranges[1][1];j++)for(let k=ranges[2][0];k<=ranges[2][1];k++){
   const image=[i,j,k],v=world(s,d.map((x,a)=>x-image[a]*n[a])).map((x,a)=>x-s.origin[a]),dist=norm(v);
   if(dist<=bd){bd=dist;best={atomIndex:a,image,distance:dist};}
  }
 }
 return best;
}
export function partitionDensity(s,{vacuum=0,captureRadius=.35,maxSteps=10000}={},progress=()=>{}){
 if(!Number.isFinite(vacuum)||vacuum<0||!Number.isFinite(captureRadius)||captureRadius<0)throw Error("Invalid Bader thresholds");
 const rho=s.values,N=rho.length,{coords,index}=gridAccess(s),labels=new Int32Array(N),seen=new Int32Array(N),peaks=new Map(),attractors=[];
 labels.fill(UNASSIGNED);const cutoff=vacuum/s.factor;
 for(let i=0;i<N;i++)if(rho[i]<=cutoff)labels[i]=VACUUM;
 const offsets=[];for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)if(i||j||k){const d=[i,j,k],dist=norm(world(s,d).map((x,a)=>x-s.origin[a]));offsets.push({d,dist});}
 const neighbor=(q,d)=>index([q[0]+d[0],q[1]+d[1],q[2]+d[2]]);
 const metric=s.inverse.map(a=>s.inverse.map(b=>dot(a,b)));
 let serial=0;
 function interior(id,q,ref){const l=ref[id];if(l<0)return false;for(const {d} of offsets){const j=neighbor(q,d);if(j>=0&&ref[j]!==l)return false;}return true;}
 function steepest(id,q){let best=-1,score=0,equal=false;for(const {d,dist} of offsets){const j=neighbor(q,d);if(j<0||j===id)continue;const dr=rho[j]-rho[id];if(dr===0)equal=true;if(dr/dist>score){score=dr/dist;best=j;}}return {best,equal};}
 function peak(id,q){if(q.some((x,a)=>!s.periodic[a]&&(x===0||x===s.dimensions[a]-1)))return UNRESOLVED;
  if(peaks.has(id))return peaks.get(id);
  const position=world(s,q),match=nuclearMatch(s,position,captureRadius),label=attractors.length;
  attractors.push({id:label,gridIndex:id,position,density:rho[id]*s.factor,kind:match?"nuclear":"non-nuclear",atomIndex:match?.atomIndex??null,image:match?.image??null,distance:match?.distance??null});peaks.set(id,label);return label;
 }
 // Equal-density plateaus are not isolated maxima. Resolve only when a higher exit exists.
 function plateau(id){const queue=[id],set=new Set(queue);let exit=-1,score=0,lower=false;
  for(let k=0;k<queue.length;k++){if(queue.length>100000)return {exit:-1,queue,lower:false};const q=coords(queue[k]);for(const {d,dist} of offsets){const j=neighbor(q,d);if(j<0)continue;const dr=rho[j]-rho[id];if(dr<0)lower=true;if(dr/dist>score){score=dr/dist;exit=j;}if(dr===0&&!set.has(j)){set.add(j);queue.push(j);}}}return {exit,queue,lower};}
 function trace(start,ref,firstPass){
  let id=start,correction=[0,0,0],path=[],terminal=UNRESOLVED;const ticket=++serial;
  for(let step=0;step<maxSteps;step++){
   const q=coords(id);
   if(ref[id]===VACUUM){terminal=VACUUM;break;}
   if(peaks.has(id)){terminal=peaks.get(id);break;}
   if(id!==start&&interior(id,q,ref)){terminal=ref[id];break;}
   if(firstPass&&ref[id]===UNRESOLVED){terminal=UNRESOLVED;break;}
   const repeated=seen[id]===ticket;seen[id]=ticket;path.push(id);
   const {best,equal}=steepest(id,q);
   if(best<0){
    if(!equal){terminal=peak(id,q);break;}
    const flat=plateau(id);if(firstPass)for(const j of flat.queue)if(labels[j]===UNASSIGNED)path.push(j);
    if(flat.exit<0){if(flat.lower&&flat.queue.length<=8&&!flat.queue.some(j=>coords(j).some((x,a)=>!s.periodic[a]&&(x===0||x===s.dimensions[a]-1)))){const root=flat.queue.reduce((a,b)=>Math.min(a,b));terminal=peak(root,coords(root));if(terminal>=0){attractors[terminal].plateau=true;for(const j of flat.queue)peaks.set(j,terminal);}}else terminal=UNRESOLVED;break;}id=flat.exit;correction=[0,0,0];continue;
   }
   if(repeated){if(seen[best]===ticket)break;id=best;correction=[0,0,0];continue;}
   const derivative=[0,1,2].map(a=>{const d=[0,0,0];d[a]=1;const b=neighbor(q,d);d[a]=-1;const c=neighbor(q,d);return b<0?rho[id]-rho[c]:c<0?rho[b]-rho[id]:(rho[b]-rho[c])/2;});
   const v=metric.map(a=>dot(a,derivative));
   // At an open boundary, a trajectory cannot leave the sampled domain.
   for(let a=0;a<3;a++)if(!s.periodic[a]&&(q[a]===0&&v[a]<0||q[a]===s.dimensions[a]-1&&v[a]>0))v[a]=0;
   const scale=Math.max(...v.map(Math.abs));
   if(!(scale>0)){id=best;correction=[0,0,0];continue;}
   const desired=v.map((x,a)=>x/scale+correction[a]),delta=desired.map(x=>Math.round(x)),next=neighbor(q,delta);
   if(next<0||next===id||seen[next]===ticket){id=best;correction=[0,0,0];}
   else{id=next;correction=desired.map((x,a)=>x-delta[a]);}
  }
  if(firstPass){for(const j of path)if(labels[j]===UNASSIGNED)labels[j]=terminal;labels[start]=terminal;}
  return terminal;
 }
 for(let i=0;i<N;i++){if(labels[i]===UNASSIGNED)trace(i,labels,true);if(i%65536===0)progress(.65*i/N);}
 const refined=labels.slice();
 for(let i=0;i<N;i++){if(labels[i]>=0&&!interior(i,coords(i),labels)){const l=trace(i,labels,false);if(l>=0)refined[i]=l;else refined[i]=UNRESOLVED;}if(i%65536===0)progress(.65+.25*i/N);}
 const rows=attractors.map(a=>({...a,electrons:0,volume:0,nodes:0})),extra={[-1]:{id:-1,kind:"unresolved",electrons:0,volume:0,nodes:0},[-2]:{id:-2,kind:"vacuum",electrons:0,volume:0,nodes:0}};
 let totalElectrons=0,totalVolume=0;
 for(let i=0;i<N;i++){
  const q=coords(i),dv=s.voxelVolume*q.reduce((w,x,a)=>w*(!s.periodic[a]&&(x===0||x===s.dimensions[a]-1)?.5:1),1),e=(s.integration?s.integration.values[i]*s.integration.factor:rho[i]*s.factor)*dv;
  const r=refined[i]>=0?rows[refined[i]]:extra[refined[i]];r.electrons+=e;r.volume+=dv;r.nodes++;totalElectrons+=e;totalVolume+=dv;
 }
 progress(1);return {method:"near-grid",labels:refined,attractors:rows,extra:Object.values(extra),totalElectrons,totalVolume,dimensions:s.dimensions,grid:s.grid,origin:s.origin,periodic:s.periodic,duplicate:s.duplicate,name:s.name,unit:s.unit,integrationName:s.integration?.name||s.name,integrationUnit:s.integration?.unit||s.unit,vacuum,captureRadius};
}
export function atomicTotals(result,atoms,reference=[]){
 const rows=atoms.map((a,i)=>({atomIndex:i,symbol:a.symbol,electrons:0,volume:0,basins:0,charge:null}));
 for(const b of result.attractors)if(b.atomIndex!==null){const a=rows[b.atomIndex];a.electrons+=b.electrons;a.volume+=b.volume;a.basins++;}
 for(const a of rows)if(a.basins&&Number.isFinite(reference[a.atomIndex]))a.charge=reference[a.atomIndex]-a.electrons;
 return rows;
}
