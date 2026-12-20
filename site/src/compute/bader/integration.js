// SPDX-License-Identifier: MPL-2.0
import {dot,add,sub,mul,gridInverse} from "../slice/sampling.js";
import {prepareDensity,gridAccess,world} from "./basin.js";
import {basinFaces} from "./surface.js";
import {yuTrinkle,nodeVolume} from "./weights.js";
import {densityInterpolator} from "./topology.js";
const norm=v=>Math.hypot(...v),wrap=(x,n)=>(x%n+n)%n;
const names={1:["scalar"],3:["x","y","z"],9:["xx","xy","xz","yx","yy","yz","zx","zy","zz"]};
export function fieldSampler(s,f){
 const n=f.dimensions,c=f.components,inv=gridInverse(f),periods=n.map((x,a)=>x-(s.periodic[a]&&f.duplicate?.[a]?1:0));
 if(!names[c]||periods.some(x=>x<2)||f.values.length!==n.reduce((a,b)=>a*b,c))throw Error("Invalid scalar/vector/tensor grid");
 if(s.periodic.some(Boolean)&&norm(sub(s.origin,f.origin))>1e-7)throw Error("Periodic field origins differ");
 for(let a=0;a<3;a++)if(s.periodic[a]&&norm(sub(mul(f.grid[a],periods[a]),mul(s.grid[a],s.dimensions[a])))>1e-7)throw Error("Periodic field cell differs");
 // The loader has already converted vector/tensor components into Cartesian order.
 const scale=f.scale??1;if(!Number.isFinite(scale))throw Error("Invalid field scale");
 return p=>{
  const q=inv(p);
  if(q.some((x,a)=>!Number.isFinite(x)||!s.periodic[a]&&(x< -1e-7||x>n[a]-1+1e-7)))throw Error("Integration field does not cover reference domain");
  const t=q.map((x,a)=>s.periodic[a]?wrap(x,periods[a]):Math.max(0,Math.min(n[a]-1,x))),lo=t.map((x,a)=>s.periodic[a]?Math.floor(x):Math.min(n[a]-2,Math.floor(x))),d=t.map((x,a)=>x-lo[a]),v=new Array(c).fill(0);
  for(let i=0;i<2;i++)for(let j=0;j<2;j++)for(let k=0;k<2;k++){
   const off=[i,j,k],a=lo.map((x,l)=>s.periodic[l]?wrap(x+off[l],periods[l]):x+off[l]),w=off.reduce((z,x,l)=>z*(x?d[l]:1-d[l]),1);if(w===0)continue;
   const id=((a[0]*n[1]+a[1])*n[2]+a[2])*c;for(let l=0;l<c;l++)v[l]+=w*f.values[id+l]*scale;
  }
  if(!v.every(Number.isFinite))throw Error("Nonfinite integrand");return v;
 };
}
function accum(v,x,w){for(let i=0;i<v.length;i++)v[i]+=x[i]*w;}
const zeros=n=>new Array(n).fill(0);
function row(id,c){return {id,volume:0,electrons:0,integral:zeros(c),drop:{volume:0,electrons:0,integral:zeros(c)},atmosphere:{volume:0,electrons:0,integral:zeros(c)},zero:{volume:0,electrons:0,integral:zeros(c)}};}
function sumRow(r,e,v,w){r.volume+=w;r.electrons+=e*w;accum(r.integral,v,w);}
function refField(s){return {...s,components:1,duplicate:[false,false,false],scale:s.factor,unit:"e/angstrom^3"};}
export function integrateRegions(s,partition,field,kinetic,opt={},progress=()=>{}){
 const method=opt.method||"near-grid",weighted=method==="yu-trinkle"?yuTrinkle(s,{vacuum:partition.vacuum,captureRadius:partition.captureRadius},p=>progress(p*.5)):null;
 if(!weighted&&method!=="near-grid")throw Error("Unknown region integration method");
 const r=weighted||partition,c=field?.components||1,sample=fieldSampler(s,field||refField(s)),t=kinetic?fieldSampler(s,kinetic):null;
 if(kinetic&&kinetic.components!==1)throw Error("Kinetic-energy density must be scalar");
 const {coords}=gridAccess(s),rows=new Map(),total=row("total",c),tol=opt.zeroTolerance??0;
 if(!Number.isFinite(tol)||tol<0)throw Error("Invalid kinetic zero tolerance");
 for(let i=0;i<s.values.length;i++){
  const q=coords(i),p=world(s,q),dv=nodeVolume(s,q),e=s.values[i]*s.factor,v=sample(p),tv=t?t(p)[0]:null,region=tv===null?null:tv>tol?"drop":tv< -tol?"atmosphere":"zero";
  sumRow(total,e,v,dv);if(region)sumRow(total[region],e,v,dv);
  for(const [id,w] of weighted?.mixed.get(i)||[[r.labels[i],1]]){
   if(!rows.has(id))rows.set(id,row(id,c));const a=rows.get(id);sumRow(a,e,v,w*dv);if(region)sumRow(a[region],e,v,w*dv);
  }
  if(i%16384===0)progress(.5+.5*i/s.values.length);
 }
 const atoms=new Map();
 for(const a of rows.values()){
  const meta=r.attractors.find(b=>b.id===a.id);Object.assign(a,{kind:meta?.kind||(a.id===-2?"vacuum":"unresolved"),atomIndex:meta?.atomIndex??null,position:meta?.position??null});
  if(a.atomIndex!=null){if(!atoms.has(a.atomIndex))atoms.set(a.atomIndex,row(a.atomIndex,c));const b=atoms.get(a.atomIndex);for(const k of [null,"drop","atmosphere","zero"]){const x=k?a[k]:a,y=k?b[k]:b;y.volume+=x.volume;y.electrons+=x.electrons;accum(y.integral,x.integral,1);}}
 }
 progress(1);return {method,rows:[...rows.values()].sort((a,b)=>a.id-b.id),atoms:[...atoms.values()],total,components:names[c],unit:field?.unit||"e/angstrom^3",field:field?.name||s.name,kinetic:kinetic?.name||null,kineticUnit:kinetic?.unit||null,zeroTolerance:tol,weighted:weighted?{mixedNodes:weighted.mixed.size,entries:weighted.entries,facets:weighted.facets,maxResidual:weighted.maxResidual}:null,geometry:"Cartesian Å; node quadrature; trilinear field sampling"};
}
export function integrateSurfaces(s,partition,field,opt={},progress=()=>{}){
 const c=field?.components||1,sample=fieldSampler(s,field||refField(s)),I=densityInterpolator(s),groups=new Map();let count=0;
 const gauss=[.5-.5/Math.sqrt(3),.5+.5/Math.sqrt(3)];
 for(const face of basinFaces(partition)){
  if(opt.sharedOnly!==false&&(face.a<0||face.b<0))continue;
  const sign=face.a<=face.b?1:-1,a=sign===1?face.a:face.b,b=sign===1?face.b:face.a,shift=face.shift.map(x=>x*sign),key=[a,b,...shift].join(":"),n=mul(face.normal,sign);
  if(!groups.has(key))groups.set(key,{a,b,shift,area:0,faces:0,integral:zeros(c),flux:c===3?0:null,traction:c===9?zeros(3):null,normalDensityFlux:0,absoluteDensityFlux:0,densityFluxSquare:0});
  const r=groups.get(key);r.area+=face.area;r.faces++;count++;
  const p=face.positions,u=sub(p[1],p[0]),v=sub(p[3],p[0]);
  for(const x of gauss)for(const y of gauss){
   const at=add(p[0],add(mul(u,x),mul(v,y))),f=sample(at),g=I.evaluate(at,1),da=face.area/4;
   if(!g)throw Error("Density gradient unavailable on boundary");
   accum(r.integral,f,da);
   if(c===3)r.flux+=dot(f,n)*da;
   if(c===9)for(let k=0;k<3;k++)r.traction[k]+=dot(f.slice(3*k,3*k+3),n)*da;
   const z=dot(g.gradient,n);r.normalDensityFlux+=z*da;r.absoluteDensityFlux+=Math.abs(z)*da;r.densityFluxSquare+=z*z*da;
  }
  if(count%8192===0)progress(Math.min(.95,count/partition.labels.length));
 }
 const rows=[...groups.values()].map(r=>({...r,rmsDensityFlux:Math.sqrt(r.densityFluxSquare/r.area)}));
 progress(1);return {method:"near-grid-cell-faces",geometry:"Unsmoothed discrete faces; 2x2 Gauss quadrature; normal a to b; periodic shift of b relative to a",rows,components:names[c],unit:field?.unit||"e/angstrom^3",field:field?.name||s.name,sharedOnly:opt.sharedOnly!==false,faces:count};
}
export function analyzeIntegration(source,partition,field,kinetic,options,progress){
 const s=prepareDensity(source,options);
 if(partition.labels.length!==s.values.length||partition.dimensions.some((n,a)=>n!==s.dimensions[a]))throw Error("Stale partition grid");
 return options.mode==="surface"?integrateSurfaces(s,partition,field,options,progress):integrateRegions(s,partition,field,kinetic,options,progress);
}
const quote=x=>'"'+String(x??"").replaceAll('"','""')+'"';
export function integrationCSV(r){
 const rows=[];
 if(r.method==="near-grid-cell-faces"){
  rows.push(["method","field","input_unit","integral_unit","a","b","image","area_A2","faces",...r.components.map(x=>"integral_"+x),"flux","traction_x","traction_y","traction_z","density_flux_e_A2","absolute_density_flux_e_A2","rms_density_flux_e_A4"]);
  for(const a of r.rows)rows.push([r.method,r.field,r.unit,r.unit+"*angstrom^2",a.a,a.b,a.shift.join(" "),a.area,a.faces,...a.integral,a.flux,...(a.traction||[null,null,null]),a.normalDensityFlux,a.absoluteDensityFlux,a.rmsDensityFlux]);
 }else{
  rows.push(["method","field","input_unit","integral_unit","kind","id","atom_index_zero_based","part","volume_A3","reference_electrons",...r.components.map(x=>"integral_"+x)]);
  for(const [kind,items] of [["basin",r.rows],["atom",r.atoms],["total",[r.total]]])for(const a of items)for(const part of r.kinetic?["all","drop","atmosphere","zero"]:["all"]){const b=part==="all"?a:a[part];rows.push([r.method,r.field,r.unit,r.unit+"*angstrom^3",kind==="basin"?a.kind:kind,a.id,kind==="atom"?a.id:a.atomIndex,part,b.volume,b.electrons,...b.integral]);}
 }
 return rows.map(r=>r.map(quote).join(",")).join("\n")+"\n";
}
