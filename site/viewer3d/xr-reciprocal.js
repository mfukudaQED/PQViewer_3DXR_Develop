// SPDX-License-Identifier: MPL-2.0
// Reciprocal data remain in the source convention; only XR display coordinates are in meters.
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,k)=>a.map(x=>x*k);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),length=v=>Math.hypot(...v);
const valid=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const zero=[0,0,0],identity=()=>[[1,0,0],[0,1,0],[0,0,1]];
const cart=(f,b)=>b.reduce((p,v,i)=>add(p,mul(v,Number(f[i]??0))),[0,0,0]);
const label=s=>/^(gamma|g)$/i.test(s)?"Γ":String(s);
const axesLabels=["b₁*","b₂*","b₃*"];
const colors={faces:[.28,.53,.86],edges:[.36,.69,1,1],path:[1,.48,.17,1],point:[1,.46,.59,1],lattice:[.60,.83,.93,1],selected:[1,.87,.32,1]};
const axisColors=[[1,.33,.33,1],[.29,.9,.47,1],[.76,.48,1,1]];
const choice=(id,label,value,options)=>({id,label,type:"choice",value,options:options.map(([value,label])=>({value,label}))});
function geometry({id,bz,kpath}){
 const two=id==="twoD",verts=bz?.vertices;
 const basis=two?kpath?.cell_2d?.reciprocal_vectors:bz?.reciprocal_vectors;
 if(!Array.isArray(verts)||verts.length<3||!verts.every(valid)||!Array.isArray(basis)||basis.length<(two?2:3)||!basis.every(valid))return null;
 const rv=two?basis:(kpath?.reciprocal_primitive_lattice||kpath?.reciprocalPrimitiveLattice||basis);
 if(!Array.isArray(rv)||!rv.every(valid))return null;
 const points=Object.entries(kpath?.point_coords||{}).filter(([,v])=>Array.isArray(v)&&v.every(Number.isFinite)).map(([name,v])=>({name,text:label(name),position:cart(v,rv)}));
 const map=new Map(points.map(p=>[p.name,p.position]));
 const segments=(kpath?.path||[]).filter(s=>map.has(s[0])&&map.has(s[1])).map(s=>[map.get(s[0]),map.get(s[1])]);
 const faces=(two?[verts.map((_,i)=>i)]:(bz.faces||[])).filter(f=>f.length>=3&&f.every(i=>Number.isInteger(i)&&i>=0&&i<verts.length));
 const edges=(bz.edges||[]).filter(e=>e.length===2&&e.every(i=>Number.isInteger(i)&&i>=0&&i<verts.length));
 const axes=basis.slice(0,two?2:3);
 const radius=Math.max(1e-12,...verts.map(length),...points.map(p=>length(p.position)),...axes.map(length));
 const lattice=[];
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=two?0:-1;k<=(two?0:1);k++)if(i||j||k)lattice.push(cart([i,j,k],axes));
 return {verts,faces,edges,axes,points,segments,lattice,radius};
}
function initial(g,id,both){
 const scale=.29/g.radius;
 return {center:[0,0,0],offset:[.55,both?(id==="threeD"?.24:-.42):-.08,-1.35],rotation:identity(),scale,initialScale:scale};
}
const world=(p,d)=>add(d.offset,mul(d.rotation[0].map((_,i)=>d.rotation.reduce((n,c,k)=>n+c[i]*p[k],0)),d.scale));
export function createXRReciprocal(){
 let mode="object",target="model",show={twoD:true,threeD:true},lattice=false,linked=false,records=new Map(),selected=null;
 const active=id=>(mode==="object"||mode==="both")&&show[id]&&records.has(id);
 const targetKind=()=>active(target)?target:"model";
 function update(sources,rotation){
  const ids=new Set(sources.map(s=>s.id));for(const id of records.keys())if(!ids.has(id)){records.delete(id);if(selected?.id===id)selected=null;}
  for(const s of sources){
   const old=records.get(s.id);
   if(old?.bz===s.bz&&old?.kpath===s.kpath){old.flags=s.flags;continue;}
   const g=geometry(s);if(!g){records.delete(s.id);continue;}
   const pose=initial(g,s.id,sources.length>1);if(linked&&rotation)pose.rotation=rotation.map(v=>v.slice());
   records.set(s.id,{...s,g,pose});if(selected?.id===s.id)selected=null;
  }
  if(targetKind()!==target)target="model";
 }
 function reset(id=target){const r=records.get(id);if(!r)return;const rotation=r.pose.rotation;r.pose=initial(r.g,id,[...records.keys()].filter(active).length>1);if(linked)r.pose.rotation=rotation;}
 function focus(head){
  const r=records.get(target);const m=head?.transform?.matrix;if(!r||!m||!active(target))return;
  r.pose={...r.pose,offset:[0,1,2].map(i=>m[12+i]+.46*m[i]-.1*m[4+i]-1.15*m[8+i])};
 }
 function rows(head){
  const options=[["model","Real space"],...[...records.keys()].filter(active).map(id=>[id,id==="threeD"?"3D BZ":"2D BZ"])];
  const out=[choice("xrRecMode","XR display",mode,[["object","3D Object"],["panel","Panel"],["both","Both"],["off","Off"]]),
   choice("xrRecTarget","Grab / stick target",targetKind(),options),
   {id:"xrRecLink",label:"Link rotation",type:"boolean",value:linked},
   {id:"xrRecAlign",label:"Align orientation",type:"action",text:"Align",disabled:!records.size}];
  for(const id of ["threeD","twoD"])out.push({id:"xrRecShow"+id,label:id==="threeD"?"3D BZ object":"2D BZ object",type:"boolean",value:show[id],disabled:!records.has(id)});
  out.push({id:"xrRecLattice",label:"Lattice points",type:"boolean",value:lattice},
    {id:"xrRecReset",label:"Reset reciprocal",type:"action",text:"Reset",disabled:targetKind()==="model"},
    {id:"xrRecFocus",label:"Focus reciprocal",type:"action",text:"Focus",disabled:targetKind()==="model"||!head},
    {id:"xrRecSelection",label:"Selected k-point",type:"info",value:selected?selected.text+" "+selected.position.map(v=>v.toFixed(3)).join(", "):"None"},
    {id:"xrRecUnits",label:"Coordinates",type:"info",value:records.size?"Source reciprocal units (Å⁻¹)":"Generate BZ in normal Viewer"});
  return out;
 }
 function apply(id,v,head,rotation){
  if(id==="xrRecMode"&&["object","panel","both","off"].includes(v))mode=v;
  else if(id==="xrRecTarget"&&(v==="model"||active(v)))target=v;
  else if(id==="xrRecShowthreeD"||id==="xrRecShowtwoD")show[id.slice(9)]=!!v;
  else if(id==="xrRecLattice")lattice=!!v;
  else if(id==="xrRecLink")linked=!!v;
  else if(id==="xrRecAlign"&&rotation)for(const r of records.values())r.pose.rotation=rotation.map(v=>v.slice());
  else if(id==="xrRecReset")reset();
  else if(id==="xrRecFocus")focus(head);
  else throw Error("Invalid reciprocal control");
  if(targetKind()!==target)target="model";
  if(selected&&!active(selected.id))selected=null;
 }
 function pick(ray){
  const id=targetKind(),r=records.get(id);if(!r)return false;
  let best=null,t=Infinity;
  if(r.flags.points)for(const p of r.g.points){
   const d=sub(world(p.position,r.pose),ray.origin),s=dot(d,ray.dir);
   if(s>0&&s<t&&length(sub(d,mul(ray.dir,s)))<.022){best=p;t=s;}
  }
  selected=best?{...best,id}:null;return true;
 }
 function mesh(){
  const out=[];
  for(const [id,r] of records){
   if(!active(id))continue;
   const {g,pose,flags}=r,w=p=>world(p,pose),vs=g.verts.map(w),faces=[],lines=[],points=[],labels=[];
   const line=(a,b,color)=>lines.push({a,b,color});
   const marker=(p,color,radius)=>points.push({position:p,color,radius});
   const text=(p,s,color)=>labels.push({position:p,text:s,color,physical:true,height:.031*(flags.labelSize/15)});
   if(flags.faces&&flags.opacity>0)for(const f of g.faces)faces.push({points:f.map(i=>vs[i]),color:[...colors.faces,flags.opacity]});
   if(flags.edges)for(const e of g.edges)line(vs[e[0]],vs[e[1]],colors.edges);
   if(flags.axes)for(const [i,v] of g.axes.entries()){line(w(zero),w(v),axisColors[i]);marker(w(v),axisColors[i],.008);if(flags.labels)text(w(v),axesLabels[i],"#e1eeff");}
   if(flags.path)for(const [a,b] of g.segments)line(w(a),w(b),colors.path);
   if(lattice)for(const p of [zero,...g.lattice])marker(w(p),colors.lattice,.005);
   for(const p of g.points){const chosen=selected?.id===id&&selected.name===p.name;
    if(flags.points)marker(w(p.position),chosen?colors.selected:colors.point,chosen?.014:.009);
    if(flags.labels)text(w(p.position),p.text,chosen?"#ffe15b":"#f4f6ff");
   }
   text(add(pose.offset,[0,.35*(pose.scale/pose.initialScale),0]),id==="threeD"?"3D BZ · Å⁻¹":"2D BZ · Å⁻¹","#a8cfff");
   out.push({id,faces,lines,points,labels});
  }
  return out;
 }
 return {update,rows,apply,pick,mesh,targetKind,linked:()=>linked,rotateOthers:(id,Q)=>{if(linked)for(const [key,r] of records)if(key!==id)r.pose.rotation=r.pose.rotation.map(Q);},pose:id=>records.get(id)?.pose,setPose:(id,pose)=>{const r=records.get(id);if(r)r.pose=pose;},panels:()=>mode==="panel"||mode==="both",state:()=>({mode,linked,target:targetKind(),poses:Object.fromEntries([...records].map(([id,r])=>[id,structuredClone(r.pose)])),selected}),clear:()=>{records.clear();mode="object";target="model";show={twoD:true,threeD:true};lattice=false;linked=false;selected=null;}};
}
