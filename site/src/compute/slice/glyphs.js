import {dot,LEGACY_SLICE_PROFILE} from "./sampling.js";
// Legacy L432–433 tensor contraction/eigensystem; require a symmetric tensor.
export function tensorApply(T,a,b){return a[0]*(T[0]*b[0]+T[1]*b[1]+T[2]*b[2])+a[1]*(T[3]*b[0]+T[4]*b[1]+T[5]*b[2])+a[2]*(T[6]*b[0]+T[7]*b[1]+T[8]*b[2]);}
export function eig2(a,b,d,legacy=false){
 if(legacy){
  const tr=(a+d)/2,del=Math.sqrt(((a-d)/2)*((a-d)/2)+b*b),l1=tr+del,l2=tr-del;
  const v=Math.abs(b)>1e-12?[b,l1-a]:(a>=d?[1,0]:[0,1]),n=Math.hypot(...v)||1,v1=v.map(x=>x/n);
  return {l1,l2,v1,v2:[-v1[1],v1[0]]};
 }
 const tr=(a+d)/2,del=Math.hypot((a-d)/2,b),l1=tr+del,l2=tr-del,theta=.5*Math.atan2(2*b,a-d);
 return {l1,l2,v1:[Math.cos(theta),Math.sin(theta)],v2:[-Math.sin(theta),Math.cos(theta)]};
}
export function symmetric(T){const m=Math.max(...T.map(Math.abs),1e-300);return [[1,3],[2,6],[5,7]].every(([a,b])=>Math.abs(T[a]-T[b])<=1e-10*m);}
export function scalarValue(s,T,p,component="magnitude"){
 if(s.fieldType==="scalar")return T[0];
 if(s.fieldType==="vector"){if(component==="planeNorm")return Math.hypot(dot(T,p.basisU),dot(T,p.basisV));if(component==="u")return dot(T,p.basisU);if(component==="v")return dot(T,p.basisV);if(component==="normal")return dot(T,p.normal);if(["x","y","z"].includes(component))return T[["x","y","z"].indexOf(component)];return Math.hypot(...T);}
 const legacy=p.profile===LEGACY_SLICE_PROFILE;
 if(component==="frobenius3d"||!legacy&&component==="magnitude")return Math.hypot(...T);
 if(!legacy&&!symmetric(T))return NaN;
 const a=tensorApply(T,p.basisU,p.basisU),b=legacy?.5*(tensorApply(T,p.basisU,p.basisV)+tensorApply(T,p.basisV,p.basisU)):tensorApply(T,p.basisU,p.basisV),d=tensorApply(T,p.basisV,p.basisV),e=eig2(a,b,d,legacy);
 return component==="uu"?a:component==="uv"?b:component==="vv"?d:component==="trace"?a+d:component==="det"?a*d-b*b:component==="eig2"?e.l2:legacy&&component==="sign"?(e.l1*e.l2<0?-Math.abs(e.l1):Math.abs(e.l1)):e.l1;
}
export function glyph(s,T,p,u,v){
 if(s.fieldType==="vector")return {kind:"vector",u,v,x:dot(T,p.basisU),y:dot(T,p.basisV),magnitude:Math.hypot(...T)};
 const legacy=p.profile===LEGACY_SLICE_PROFILE;
 if(s.fieldType==="tensor"&&(legacy||symmetric(T))){const a=tensorApply(T,p.basisU,p.basisU),b=legacy?.5*(tensorApply(T,p.basisU,p.basisV)+tensorApply(T,p.basisV,p.basisU)):tensorApply(T,p.basisU,p.basisV),d=tensorApply(T,p.basisV,p.basisV);return {kind:"tensor",u,v,...eig2(a,b,d,legacy)};}
 return null;
}
