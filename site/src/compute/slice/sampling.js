// Legacy inv3cols/sampleVol (L422) and planeBasisFromNormal (L467), adapted to pure functions.
export const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0),sub=(a,b)=>a.map((x,i)=>x-b[i]),add=(a,b)=>a.map((x,i)=>x+b[i]),mul=(a,t)=>a.map(x=>x*t);
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>Math.hypot(...a),norm=a=>{const l=len(a);if(!(l>1e-14)||!Number.isFinite(l))throw Error("Degenerate plane basis");return mul(a,1/l);};
const vec=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
export const LEGACY_SLICE_PROFILE="legacy-slice";
const dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export function gridInverse(s){
 if(s.profile===LEGACY_SLICE_PROFILE){
  const [a,b,c]=s.grid,det=dot3(a,cross(b,c));
  // Preserve the legacy absolute determinant test and Cartesian fallback.
  return p=>{const r=sub(p,s.origin);return Math.abs(det)<1e-12?r:[dot3(r,cross(b,c))/det,dot3(a,cross(r,c))/det,dot3(a,cross(b,r))/det];};
 }
 const [a,b,c]=s.grid,bc=cross(b,c),ca=cross(c,a),ab=cross(a,b),det=dot(a,bc);
 if(!Number.isFinite(det)||Math.abs(det)<=1e-12*len(a)*len(b)*len(c))throw Error("Singular source grid");
 return p=>{const r=sub(p,s.origin);return [dot(r,bc)/det,dot(r,ca)/det,dot(r,ab)/det];};
}
export function sample(s,inverse,p,method="trilinear"){
 const q=inverse(p),dims=s.dimensions,c=s.components;
 const legacy=s.profile===LEGACY_SLICE_PROFILE,epsilon=legacy?0:1e-8;
 if(q.some((x,i)=>!Number.isFinite(x)||(!(legacy&&method==="nearest")&&(x< -epsilon||x>dims[i]-1+epsilon))))return null;
 const t=q.map((x,i)=>Math.max(0,Math.min(dims[i]-1,x)));
 const index=(i,j,k)=>((i*dims[1]+j)*dims[2]+k)*c;
 if(method==="nearest"){const b=index(...t.map(Math.round));return Array.from(s.values.subarray(b,b+c));}
 if(method!=="trilinear")throw Error("Unsupported interpolation");
 const lo=t.map((x,i)=>legacy?Math.floor(x):Math.min(dims[i]-2,Math.floor(x))),w=t.map((x,i)=>x-lo[i]),out=new Array(c).fill(0);
 if(legacy){
  // Same trilinear interpolation, with legacy nested evaluation order and edge replication.
  const hi=lo.map((x,i)=>Math.min(dims[i]-1,x+1)),[tx,ty,tz]=w;
  for(let m=0;m<c;m++){
   const val=(i,j,k)=>s.values[index(i,j,k)+m]||0;
   const [i,j,k]=lo,[I,J,K]=hi;
   const c00=val(i,j,k)*(1-tx)+val(I,j,k)*tx,c10=val(i,J,k)*(1-tx)+val(I,J,k)*tx,c01=val(i,j,K)*(1-tx)+val(I,j,K)*tx,c11=val(i,J,K)*(1-tx)+val(I,J,K)*tx;
   out[m]=(c00*(1-ty)+c10*ty)*(1-tz)+(c01*(1-ty)+c11*ty)*tz;
  }return out;
 }
 for(let i=0;i<2;i++)for(let j=0;j<2;j++)for(let k=0;k<2;k++){
  const f=(i?w[0]:1-w[0])*(j?w[1]:1-w[1])*(k?w[2]:1-w[2]);if(f===0)continue;const b=index(lo[0]+i,lo[1]+j,lo[2]+k);
  for(let m=0;m<c;m++){const v=s.values[b+m];if(!Number.isFinite(v))return null;out[m]+=f*v;}
 }return out;
}
export function planeBasisFromNormal(n,prefer=[1,0,0]){
 n=norm(n);let e1=sub(prefer,mul(n,dot(prefer,n)));
 if(len(e1)<1e-8){const alt=Math.abs(n[2])<.8?[0,0,1]:[0,1,0];e1=sub(alt,mul(n,dot(alt,n)));}
 e1=norm(e1);return {n,u:e1,v:norm(cross(n,e1))};
}
export function makePlane(s,p){
 if(s.profile===LEGACY_SLICE_PROFILE){
  // The existing UI is the sole author of its plane definition. Do not rederive
  // the oblique basis, normal sign, centroid or cell extent in a second place.
  const {p0:o,n,u,v,uStep,vStep,uMin,uMax,vMin,vMax,coordUnit,uMaxIndex,vMaxIndex}=p;
  if(![o,n,u,v].every(vec)||![n,u,v].every(x=>len(x)>0)||![uMin,uMax,vMin,vMax].every(Number.isFinite)||uMax<=uMin||vMax<=vMin||!["angstrom","grid","fractional"].includes(coordUnit))throw Error("Invalid legacy plane");
  if(coordUnit!=="angstrom"&&(![uStep,vStep].every(vec)||![uMaxIndex,vMaxIndex].every(x=>Number.isFinite(x)&&x>=0)))throw Error("Invalid legacy grid plane");
  const extent=[uMin,uMax,vMin,vMax],coordinateMode=coordUnit==="angstrom"?"physical":coordUnit;
  const displayU=coordUnit==="grid"?uStep:coordUnit==="fractional"?mul(uStep,uMaxIndex||1):u;
  const displayV=coordUnit==="grid"?vStep:coordUnit==="fractional"?mul(vStep,vMaxIndex||1):v;
  return {origin:o,normal:n,basisU:u,basisV:v,displayU,displayV,coordinateMode,extent,profile:LEGACY_SLICE_PROFILE,
   project:x=>{const r=sub(x,o);return [dot3(r,u),dot3(r,v),dot3(r,n)];},
   world:(a,b)=>coordUnit==="fractional"?add(o,add(mul(uStep,a*(uMaxIndex||1)),mul(vStep,b*(vMaxIndex||1)))):add(o,add(mul(displayU,a),mul(displayV,b))),
   direction:(a,b)=>[a,b]};
 }
 const dims=s.dimensions.map(x=>x-1),g=s.grid,origin=s.origin;let o,B,corners=[];
 if(p.mode==="axis"){
  const a=["x","y","z"].indexOf(p.axis);if(a<0||!Number.isFinite(p.position))throw Error("Invalid axis slice");
  const axes=[0,1,2].filter(i=>i!==a),t=p.positionUnit==="grid"?p.position:p.positionUnit==="angstrom"?p.position/len(g[a]):p.position*dims[a];
  if(t<0||t>dims[a])throw Error("Slice outside grid");
  o=add(origin,mul(g[a],t));B=planeBasisFromNormal(cross(g[axes[0]],g[axes[1]]),g[axes[0]]);
  for(const i of [0,1])for(const j of [0,1])corners.push(add(o,add(mul(g[axes[0]],i*dims[axes[0]]),mul(g[axes[1]],j*dims[axes[1]]))));
 }else{
  if(p.mode==="pointNormal"&&vec(p.point)&&vec(p.normal)){o=p.point;B=planeBasisFromNormal(p.normal);}
  else if(p.mode==="threePoints"&&Array.isArray(p.points)&&p.points.length===3&&p.points.every(vec)){o=p.points[0];const a=sub(p.points[1],o),b=sub(p.points[2],o);B=planeBasisFromNormal(cross(a,b),a);}
  else throw Error("Invalid arbitrary plane");
  for(const i of [0,1])for(const j of [0,1])for(const k of [0,1])corners.push(add(origin,add(add(mul(g[0],i*dims[0]),mul(g[1],j*dims[1])),mul(g[2],k*dims[2]))));
 }
 const project=x=>{const r=sub(x,o);return [dot(r,B.u),dot(r,B.v),dot(r,B.n)];};
 const q=corners.map(project),u=q.map(x=>x[0]),v=q.map(x=>x[1]),extent=[Math.min(...u),Math.max(...u),Math.min(...v),Math.max(...v)];
 if(extent[1]-extent[0]<1e-12||extent[3]-extent[2]<1e-12)throw Error("Degenerate plane extent");
 const mode=p.coordinateMode||"physical";
 if(!["physical","fractional","grid"].includes(mode))throw Error("Invalid coordinate mode");
 if(mode!=="physical"){
  if(p.mode!=="axis")throw Error("Grid/fractional display requires an axis plane");
  const axes=[0,1,2].filter(i=>i!==["x","y","z"].indexOf(p.axis)),a=mul(g[axes[0]],mode==="fractional"?dims[axes[0]]:1),b=mul(g[axes[1]],mode==="fractional"?dims[axes[1]]:1);
  const aa=dot(a,a),ab=dot(a,b),bb=dot(b,b),det=aa*bb-ab*ab;
  if(!(det>1e-24*aa*bb))throw Error("Degenerate display basis");
  const delta=r=>{const x=dot(r,a),y=dot(r,b);return [(bb*x-ab*y)/det,(aa*y-ab*x)/det];};
  return {origin:o,normal:B.n,basisU:B.u,basisV:B.v,displayU:a,displayV:b,coordinateMode:mode,extent:[0,mode==="fractional"?1:dims[axes[0]],0,mode==="fractional"?1:dims[axes[1]]],project:x=>{const r=sub(x,o);return [...delta(r),dot(r,B.n)];},world:(u,v)=>add(o,add(mul(a,u),mul(b,v))),direction:(u,v)=>delta(add(mul(B.u,u),mul(B.v,v)))};
 }
 return {origin:o,normal:B.n,basisU:B.u,basisV:B.v,displayU:B.u,displayV:B.v,coordinateMode:mode,extent,project,world:(u,v)=>add(o,add(mul(B.u,u),mul(B.v,v))),direction:(u,v)=>[u,v]};
}
export function projectAtoms(s,plane,tol=.75,periodicImages=false){
 if(!Number.isFinite(tol)||tol<0)throw Error("Invalid atom tolerance");
 // Explicit opt-in: legacy N*step cell convention, no periodic field extrapolation.
 const images=periodicImages?[-1,0,1]:[0],out=[],cell=s.grid.map((g,i)=>mul(g,s.dimensions[i]));
 if(periodicImages&&s.metadata?.periodic===false)throw Error("Source explicitly nonperiodic");
 for(const [index,a] of s.atoms.entries())for(const i of images)for(const j of images)for(const k of images){
  const p=add(a.position,add(add(mul(cell[0],i),mul(cell[1],j)),mul(cell[2],k))),[u,v,d]=plane.project(p);
  const eps=plane.profile===LEGACY_SLICE_PROFILE?0:1e-10;
  if(Math.abs(d)<=tol&&u>=plane.extent[0]-eps&&u<=plane.extent[1]+eps&&v>=plane.extent[2]-eps&&v<=plane.extent[3]+eps)out.push({id:a.id,index:index+1,symbol:a.symbol,image:[i,j,k],u,v,distance:d});
  if(out.length>20000)throw Error("Atom overlay budget exceeded");
 }return out;
}
