import {marchingCubes} from "../../compat/legacy-marching.js";
import {legacyGlyphs} from "../../compat/legacy-glyph3d.js";
import {classify,extract,smooth,g2w,refineRoot,isLocalMinMag,jacobian,det3,Ll,Ls} from "../../compat/legacy-lagrange.js";
import {gridInverse,sample} from "./sampling.js";
import {splitPairs,clipPair,integratePair} from "../../compat/legacy-lagrange-surface.js";
const MAX_NODES=700000,MAX_BYTES=32*1024*1024;
const legacy=s=>({nx:s.dimensions[0],ny:s.dimensions[1],nz:s.dimensions[2],origin:s.origin,grid:s.grid.map(v=>({v})),gridVectors:s.grid,values:s.values,components:s.components,fieldType:s.fieldType});
function color(m,color){return {...m,color};}
export function buildField3D(s,r,overlay=null,aux=null){
 if(!s||s.id!==r.sourceId||s.revision!==r.sourceRevision)throw Error("Stale 3D source");
 const field=r.overlayId?overlay:s;if(!field||r.overlayId&&field.id!==r.overlayId)throw Error("Stale 3D overlay");
 const q=r.options||{},mesh=[],stats={};
 const scalar=which=>{const v=which==="aux"?aux:s;if(!v||v.components!==1)throw Error("Select a scalar source");return v;};
 const sampler=(v,quantity)=>{const inv=gridInverse(v);let scalarGrid=v;if(v.components>1){const values=new Float64Array(v.values.length/v.components);for(let i=0;i<values.length;i++){const j=i*v.components;values[i]=quantity==="magnitude"?Math.hypot(...v.values.subarray(j,j+v.components)):v.values[j+["x","y","z"].indexOf(quantity)];}scalarGrid={...v,components:1,values};}return p=>sample(scalarGrid,inv,p)?.[0]??NaN;};
 const rgba=(hex,opacity)=>{if(!/^#[0-9a-f]{6}$/i.test(hex)||!Number.isFinite(opacity)||opacity<0||opacity>1)throw Error("Invalid surface style");return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).concat(opacity);};let lines=new Float32Array(),arrows=new Float32Array(),points=[];
 if(q.iso&&s.components===1){
  gridInverse(s);if(s.values.length>MAX_NODES)throw Error("3D mesh work budget exceeded");
  if(!Number.isFinite(q.threshold)||q.threshold<=0)throw Error("Positive finite threshold required");
  if(!Number.isFinite(q.sigma)||q.sigma<0||q.sigma>2)throw Error("Invalid smoothing sigma");
  const mode=q.isoColorMode||"solid",palette=q.isoPalette??0;if(!["solid","gradient","cube"].includes(mode)||![0,1,2,3].includes(palette))throw Error("Invalid iso color mode");
  let cv=null;if(mode==="cube"){cv=scalar("aux");if(q.periodic)throw Error("Separate scalar coloring requires nonperiodic mesh");const inv=gridInverse(cv);for(let i=0;i<8;i++){const p=s.origin.map((v,j)=>v+s.grid.reduce((a,g,k)=>a+g[j]*((i>>k)&1)*(s.dimensions[k]-1),0));if(inv(p).some((x,j)=>x< -1e-8||x>cv.dimensions[j]-1+1e-8))throw Error("Color scalar must cover the full source node domain");}}
  for(const sign of q.negative?[1,-1]:[1]){
   const m=marchingCubes(legacy(s),sign*q.threshold,!!q.periodic,q.sigma,cv?legacy(cv):null,mode);
   mesh.push({...color(m,q.isoPositiveColor?rgba(sign===1?q.isoPositiveColor:q.isoNegativeColor,q.isoOpacity):sign===1?[.14,.47,.85,.65]:[.85,.18,.13,.65]),role:"iso",sign,colorMode:mode==="solid"?0:1,palette});
  }stats.isoTriangles=mesh.reduce((n,m)=>n+m.count/3,0);if(mode!=="solid"){let lo=Infinity,hi=-Infinity;for(const m of mesh)for(const x of m.scalars){lo=Math.min(lo,x);hi=Math.max(hi,x);}if(!Number.isFinite(lo)||!Number.isFinite(hi))throw Error("Empty scalar-colored mesh");if(lo===hi){const d=Math.max(1e-12,Math.abs(lo)*1e-6);lo-=d;hi+=d;}const autoRange=[lo,hi];if(q.isoRange==="fixed"){lo=q.isoMin;hi=q.isoMax;}if(!Number.isFinite(lo)||!Number.isFinite(hi)||hi<=lo)throw Error("Invalid scalar color range");for(const m of mesh)m.scalarRange=[lo,hi];stats.colorbar={range:[lo,hi],autoRange,palette,quantity:mode==="cube"?cv.name:"Gradient magnitude",unit:mode==="cube"?cv.unit:s.unit==="unknown"?"unknown":s.unit+"/Å"};}
 }
 if(q.glyph&&field.components>1){
  gridInverse(field);const stride=q.stride,scale=q.scale,rep=q.representation;
  if(!Number.isInteger(stride)||stride<1||stride>32||!Number.isFinite(scale)||scale<=0||scale>10)throw Error("Invalid glyph settings");
  if(!["arrow","line","principal","ellipsoid","astroid"].includes(rep))throw Error("Unsupported glyph representation");
  const tensor=field.fieldType==="tensor",representation=tensor?(["principal","ellipsoid","astroid"].includes(rep)?rep:"principal"):(rep==="line"?"line":"arrow");
  const count=field.dimensions.reduce((a,n)=>a*Math.ceil(n/stride),1);
  if(count>(["ellipsoid","astroid"].includes(representation)?100:4000))throw Error("Glyph work budget exceeded; increase stride");
  const m=legacyGlyphs(legacy(field),{fieldRepresentation:representation,fieldStride:stride,fieldScale:scale,fieldNormalize:!!q.normalize,fieldAnchorMode:"center",fieldColorMode:"solid",fieldSolidColor:"#1976d2",fieldOpacity:1});
  lines=m.lines;arrows=m.arrows;if(m.positions.length)mesh.push(color(m,[.1,.46,.82,.65]));stats.glyphItems=m.items;stats.rejected=m.rejected;
 }
 if(q.lagrange!=="none"&&q.lagrange){
  if(field.fieldType!=="vector")throw Error("Lagrange requires a vector FieldCube");
  gridInverse(field);const f=legacy(field),n=field.dimensions.reduce((a,b)=>a*b,1);if(n>4096)throw Error("Lagrange development work budget exceeded");
  const cand=q.candidate,refined=q.refined;
  if(!Number.isFinite(cand)||!Number.isFinite(refined)||cand<=0||refined<=0||refined>cand)throw Error("Invalid root thresholds");
  if(q.lagrange==="points"){
   const o={cand,refined,iters:20,merge:.08};
   for(let k=1;k<f.nz-1;k++)for(let j=1;j<f.ny-1;j++)for(let i=1;i<f.nx-1;i++){
    if(!isLocalMinMag(f,i,j,k,o.cand))continue;const r=refineRoot(f,g2w(f,[i,j,k]),o);if(!r)continue;
    const h=Math.max(1e-4,Math.min(...f.gridVectors.map(Ll))*.35),J=jacobian(f,r.p,h),pt={position:r.p,magnitude:r.mag,divergence:J?J[0][0]+J[1][1]+J[2][2]:null,determinant:J?det3(J):null};
    const prev=points.findIndex(p=>Ll(Ls(p.position,r.p))<o.merge);if(prev<0)points.push(pt);else if(r.mag<points[prev].magnitude)points[prev]=pt;
   }
   // Legacy root locations, represented by three orthogonal line markers.
   let visible=points;if(q.clip){const v=scalar(q.clipSource),sv=sampler(v,"scalar"),mode=q.clipMode??"signed";if(!["source","aux"].includes(q.clipSource)||!Number.isFinite(q.clipIso)||!["signed","absolute"].includes(mode))throw Error("Invalid point clip settings");visible=points.filter(p=>{const x=sv(p.position);if(!Number.isFinite(x))throw Error("Point clip scalar outside domain or nonfinite");return mode==="absolute"?Math.abs(x)>=Math.abs(q.clipIso):x>=q.clipIso;});stats.clip={sourceId:v.id,sourceRevision:v.revision,threshold:q.clipIso,unit:v.unit,condition:mode==="absolute"?"|scalar| >= |threshold| (point filter)":"scalar >= threshold (point filter)"};}stats.lagrangeVisiblePoints=visible.length;stats.lagrangeHiddenPoints=points.length-visible.length;
   const l=Array.from(lines);for(const p of visible)for(let i=0;i<3;i++){const a=p.position.slice(),b=a.slice();a[i]-=.12;b[i]+=.12;l.push(...a,1,0,.6,1,...b,1,0,.6,1);}lines=new Float32Array(l);stats.lagrangePoints=points.length;
  }else if(q.lagrange==="basin"){
   if(!field.atoms.length||field.atoms.length>32)throw Error("Basin requires 1–32 source atoms");
   const o={atoms:field.atoms,step:.05,maxSteps:800,zeroThreshold:1e-6,atomCaptureRadius:.35,classifyStride:1,direction:"backward",showUnclassifiedBoundary:false,boundaryExtractor:"continuous",boundaryRefineIterations:4,junctionAnchorWeight:.05,planarizePairBoundaries:false,smoothIterations:0};
   const opacity=q.pairOpacity??.45;if(!Number.isFinite(opacity)||opacity<0||opacity>1)throw Error("Invalid pair opacity");const m=smooth(extract(f,classify(f,o.atoms,o),o),o);let pairs=splitPairs(m,field.atoms,opacity);if(q.clip){const v=scalar(q.clipSource),sv=sampler(v,"scalar"),mode=q.clipMode??"signed";if(!Number.isFinite(q.clipIso)||!["signed","absolute"].includes(mode))throw Error("Invalid clip threshold or mode");const abs=mode==="absolute";pairs=pairs.map(m=>clipPair(m,abs?p=>Math.abs(sv(p)):sv,abs?Math.abs(q.clipIso):q.clipIso)).filter(m=>m.count);stats.clip={sourceId:v.id,sourceRevision:v.revision,threshold:q.clipIso,unit:v.unit,condition:abs?"|scalar| >= |threshold| (legacy vertex metric)":"scalar >= threshold"};}mesh.push(...pairs);stats.lagrangeTriangles=pairs.reduce((n,m)=>n+m.count/3,0);const v=(q.integralSource==="vector"||!q.integralSource&&s.components!==1)?field:scalar(q.integralSource||"source");const qty=v.components===1?"scalar":q.integralQuantity||"magnitude",method=q.integralMethod||"centroid";if(!["centroid","vertexAverage"].includes(method)||v.components>1&&!["magnitude","x","y","z"].includes(qty))throw Error("Invalid integration settings");const sv=sampler(v,qty);stats.integrals={sourceId:v.id,sourceRevision:v.revision,quantity:qty,method,unit:v.unit,areaUnit:"Å²",integralUnit:v.unit==="unknown"?"unknown":v.unit+" × Å²",rows:pairs.map(m=>integratePair(m,sv,qty,method)),experimental:true};
  }else throw Error("Unsupported Lagrange mode");
 }
 let bytes=lines.byteLength+arrows.byteLength;
 for(const m of mesh){bytes+=m.positions.byteLength+m.normals.byteLength+m.scalars.byteLength;if(m.count!==m.positions.length/3||m.normals.length!==m.positions.length||m.scalars.length!==m.count)throw Error("Invalid mesh layout");}
 if(bytes>MAX_BYTES)throw Error("Render packet byte budget exceeded");
 return {sourceId:s.id,sourceRevision:s.revision,requestId:r.requestId,auxId:aux?.id??null,mesh,lines,arrows,points,stats,bytes};
}
