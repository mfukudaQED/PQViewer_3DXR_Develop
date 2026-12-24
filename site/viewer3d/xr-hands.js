// SPDX-License-Identifier: MPL-2.0
// WebXR joint coordinates and radii are in reference-space meters, not scientific units.
export const fingers=[
 ["thumb-metacarpal","thumb-phalanx-proximal","thumb-phalanx-distal","thumb-tip"],
 ...["index","middle","ring","pinky"].map(f=>[f+"-finger-metacarpal",f+"-finger-phalanx-proximal",f+"-finger-phalanx-intermediate",f+"-finger-phalanx-distal",f+"-finger-tip"])
];
export const jointNames=["wrist",...fingers.flat()];
const sub=(a,b)=>a.map((x,i)=>x-b[i]),add=(a,b)=>a.map((x,i)=>x+b[i]),mul=(a,k)=>a.map(x=>x*k);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const n=Math.hypot(...a);return n>1e-7?mul(a,1/n):null;};
const distance=(a,b)=>Math.hypot(...sub(a,b));
export function readHand(frame,input,space){
 if(!input.hand||typeof frame.getJointPose!=="function")return null;
 const joints=new Map();
 for(const name of jointNames){
  const joint=input.hand.get(name);if(!joint)return null;
  const pose=frame.getJointPose(joint,space),m=pose?.transform?.matrix;
  if(!m||!Array.from(m).every(Number.isFinite))return null;
  const radius=Number.isFinite(pose.radius)&&pose.radius>0?Math.min(.025,Math.max(.003,pose.radius)):(name==="wrist"?.014:name.includes("metacarpal")?.009:.006);
  joints.set(name,{position:Array.from(m.slice(12,15)),rotation:[0,1,2].map(i=>Array.from(m.slice(i*4,i*4+3))),radius});
 }
 const p=n=>joints.get(n).position,ratios=fingers.slice(1).map(names=>{
  const ps=names.slice(1).map(p),length=ps.slice(1).reduce((sum,v,i)=>sum+distance(v,ps[i]),0);
  return length>.005?distance(ps[0],ps.at(-1))/length:1;
 });
 const span=distance(p("wrist"),p("middle-finger-phalanx-proximal"));
 if(span<.025||span>.2)return null;
 const pinchDistance=distance(p("thumb-tip"),p("index-finger-tip")),threshold=Math.max(.018,span*.27),pinch=pinchDistance<threshold,pinchHeld=pinchDistance<threshold*1.35;
 return {joints,wrist:joints.get("wrist"),pinch,pinchHeld,indexRatio:ratios[0],point:ratios[0]>.84&&ratios.slice(1).some(r=>r<.82),curl:ratios.slice(1).every(r=>r<.70),open:ratios.slice(1).every(r=>r>.82)};
}
// A small rounded joint/capsule mesh, batched with the existing overlay shader.
const sphereDirections=Array.from({length:7},(_,i)=>Array.from({length:8},(_,j)=>{
 const t=Math.PI*i/6,a=2*Math.PI*j/8;return [Math.sin(t)*Math.cos(a),Math.cos(t),Math.sin(t)*Math.sin(a)];
}));
const light=norm([-.4,.8,.65]);
function vertex(out,p,n){out.push(...p,.55+.45*Math.max(0,dot(n,light)),0);}
function tri(out,a,b,c,na,nb,nc){vertex(out,a,na);vertex(out,b,nb);vertex(out,c,nc);}
function sphere(out,p,r){
 for(let i=0;i<6;i++)for(let j=0;j<8;j++){
  const k=(j+1)%8,q=(a,b)=>add(p,mul(sphereDirections[a][b],r));
  tri(out,q(i,j),q(i+1,j),q(i+1,k),sphereDirections[i][j],sphereDirections[i+1][j],sphereDirections[i+1][k]);tri(out,q(i,j),q(i+1,k),q(i,k),sphereDirections[i][j],sphereDirections[i+1][k],sphereDirections[i][k]);
 }
}
function tube(out,a,b,ra,rb){
 const z=norm(sub(b,a));if(!z)return;
 const u=norm(cross(z,Math.abs(z[1])<.9?[0,1,0]:[1,0,0]));if(!u)return;
 const v=cross(z,u),n=i=>add(mul(u,Math.cos(i*Math.PI/4)),mul(v,Math.sin(i*Math.PI/4))),ring=(p,r,i)=>add(p,mul(n(i),r));
 for(let i=0;i<8;i++){const A=ring(a,ra,i),B=ring(a,ra,i+1),C=ring(b,rb,i),D=ring(b,rb,i+1);tri(out,A,B,D,n(i),n(i+1),n(i+1));tri(out,A,D,C,n(i),n(i+1),n(i));}
}
export function handGeometry(hand){
 const out=[],j=hand.joints;
 const link=(a,b,scale=1)=>{const A=j.get(a),B=j.get(b);tube(out,A.position,B.position,A.radius*scale,B.radius*scale);};
 for(const a of j.values())sphere(out,a.position,a.radius);
 for(const f of fingers){link("wrist",f[0]);for(let i=1;i<f.length;i++)link(f[i-1],f[i]);}
 // Fill the palm without imposing a synthetic scientific structure.
 for(let i=1;i<fingers.length-1;i++){link(fingers[i][0],fingers[i+1][0],1.25);link(fingers[i][1],fingers[i+1][1],1.25);}
 const wrist=j.get("wrist").position,knuckle=j.get("middle-finger-phalanx-proximal").position,palm=mul(add(wrist,knuckle),.5);
 const palmWidth=distance(j.get("index-finger-phalanx-proximal").position,j.get("pinky-finger-phalanx-proximal").position);
 for(const f of fingers.slice(1)){const p=mul(add(wrist,j.get(f[1]).position),.5);tube(out,palm,p,Math.min(.015,palmWidth*.22),Math.min(.012,palmWidth*.18));sphere(out,p,Math.min(.012,palmWidth*.18));}
 return out;
}
