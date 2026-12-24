// SPDX-License-Identifier: MPL-2.0
import {createXRPanel,levelHead} from "./xr-panel.js";
import {readHand,handGeometry} from "./xr-hands.js";
import {createXRReciprocal} from "./xr-reciprocal.js";
import {createXRAtomGrab} from "./xr-atom-grab.js";
// Only the display transform uses meters; scientific view-space remains angstroms.
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,k)=>a.map(x=>x*k);
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
const identity=()=>[[1,0,0],[0,1,0],[0,0,1]];
const rotate=(R,v)=>R[0].map((_,i)=>R.reduce((n,c,k)=>n+c[i]*v[k],0));
const inverseRotate=(R,v)=>R.map(c=>dot(c,v));
const yaw=(v,a)=>[Math.cos(a)*v[0]+Math.sin(a)*v[2],v[1],-Math.sin(a)*v[0]+Math.cos(a)*v[2]];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const TOUCH_PRESS=.008,TOUCH_RELEASE=.012,INDEX_START=.78,INDEX_HOLD=.65;
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const n=Math.hypot(...v);return n>1e-7?mul(v,1/n):null;};
const rotationOf=m=>[0,1,2].map(i=>Array.from(m.slice(i*4,i*4+3)));
const handPose=p=>p?.transform?.matrix?{position:Array.from(p.transform.matrix.slice(12,15)),rotation:rotationOf(p.transform.matrix)}:null;
function pairPose(a,b){
  const delta=sub(b.position,a.position),distance=Math.hypot(...delta);if(distance<.025)return null;
  const x=mul(delta,1/distance),up=add(a.rotation[1],b.rotation[1]),z=unit(cross(x,up))||unit(cross(x,add(a.rotation[2],b.rotation[2])));
  if(!z)return null;
  return {position:mul(add(a.position,b.position),.5),rotation:[x,cross(z,x),z],distance};
}
export function grabTransform(base,first,current){
  const Q=v=>rotate(current.rotation,inverseRotate(first.rotation,v));
  const scale=clamp(base.scale*(current.distance&&first.distance?current.distance/first.distance:1),base.initialScale*.1,base.initialScale*10);
  return {...base,scale,rotation:base.rotation.map(Q),offset:add(current.position,mul(Q(sub(base.offset,first.position)),scale/base.scale))};
}
function movePanel(base,first,current){
  const Q=v=>rotate(current.rotation,inverseRotate(first.rotation,v));
  return {origin:add(current.position,Q(sub(base.origin,first.position))),rotation:base.rotation.map(Q)};
}
function questButtons(input){
  return input.gamepad?.mapping==="xr-standard"&&(input.profiles||[]).some(p=>["oculus-touch","oculus-touch-v2","oculus-touch-v3","meta-quest-touch-plus","meta-quest-touch-pro"].includes(p));
}
export function worldPoint(p,d){return add(d.offset,mul(rotate(d.rotation||identity(),sub(p,d.center)),d.scale));}
export function worldRay(pose){const m=pose.transform.matrix;return {origin:[m[12],m[13],m[14]],dir:[-m[8],-m[9],-m[10]]};}
export const panel={left:-.48,bottom:-.38,z:-.9,width:.38,height:.20};
export function panelHit(ray){
  const t=(panel.z-ray.origin[2])/ray.dir[2];
  if(!Number.isFinite(t)||t<=0)return null;
  const p=add(ray.origin,mul(ray.dir,t)),u=(p[0]-panel.left)/panel.width,v=(p[1]-panel.bottom)/panel.height;
  if(u<0||u>1||v<0||v>1)return null;
  return {t,action:v<.30?(u<.55?"reset":"exit"):"panel"};
}
export function updateDisplay(d,input,dt){
  if(input.translation)d.offset=add(d.offset,input.translation);
  if(Number.isFinite(input.yaw))d.rotation=(d.rotation||identity()).map(v=>yaw(v,input.yaw*dt));
  if(Number.isFinite(input.zoom))d.scale=clamp(d.scale*Math.exp(input.zoom*dt),d.initialScale*.1,d.initialScale*10);
  return d;
}
export function createDisplayTransform(bounds,head=null){
  const center=bounds.min.map((v,i)=>(v+bounds.max[i])*.5);
  const diameter=Math.max(1,Math.hypot(...bounds.max.map((v,i)=>v-bounds.min[i])));
  if(!center.every(Number.isFinite)||!Number.isFinite(diameter))throw Error("Invalid XR scene bounds");
  const scale=1/diameter,{position,rotation}=levelHead(head),offset=add(position,mul(rotation[2],-.90));
  return {center,scale,initialScale:scale,offset,rotation:identity()};
}
export function scientificView(xrView,display,viewport){
  const {center,scale,offset}=display,m=xrView.transform.inverse.matrix;
  const view=Array.from(m),proj=Array.from(xrView.projectionMatrix),R=display.rotation||identity();
  for(let c=0;c<3;c++)for(let i=0;i<3;i++)view[c*4+i]=m[i]*R[c][0]+m[4+i]*R[c][1]+m[8+i]*R[c][2];
  for(let i=0;i<3;i++)view[12+i]=(m[12+i]+m[i]*offset[0]+m[4+i]*offset[1]+m[8+i]*offset[2])/scale-view[i]*center[0]-view[4+i]*center[1]-view[8+i]*center[2];
  for(let i=0;i<12;i++)proj[i]*=scale;
  const t=xrView.transform.position;
  const eye=add(center,inverseRotate(R,mul(sub([t.x,t.y,t.z],offset),1/scale)));
  return {view,proj,eye,worldView:Array.from(m),worldProj:Array.from(xrView.projectionMatrix),origin:[viewport.x,viewport.y],width:viewport.width,height:viewport.height,distance:Math.hypot(...eye.map((v,i)=>v-center[i]))};
}
export function scientificRay(pose,display){
  const ray=worldRay(pose),R=display.rotation||identity();
  return {origin:add(display.center,inverseRotate(R,mul(sub(ray.origin,display.offset),1/display.scale))),dir:inverseRotate(R,ray.dir)};
}
export function createXRSessionController({getGL,bounds,drawView,prepareFrame,restore,pick,canStart,onState=()=>{},onError=console.error,panelAdapter={},reciprocalSource=()=>[],atomEditor={}}){
  let session=null,starting=false,space=null,display=null,ready=false,lastTime=null,error=null;
  const grips=new Map(),buttons=new Map(),dragSources=new Set(),suppressSelect=new Set(),handStates=new Map();
  let ui=null,grab=null,head=null,directOwner=null,editMode=false,atomHover=null;
  const atomGrab=createXRAtomGrab(atomEditor,onError);
  const reciprocal=createXRReciprocal();
  const adapter={...panelAdapter,read:()=>{
    const data=panelAdapter.read?.()||{},pages={...data.pages},g=atomGrab.read(),canEdit=!!atomEditor.canEdit?.();
    if(data.plugins?.reciprocal!==false)pages.Reciprocal=[...reciprocal.rows(head),...(pages.Reciprocal||[])];
    if(data.plugins?.builder!==false&&atomEditor.canEdit)pages.Builder=[
      {id:"xrBuilderEdit",label:"Edit atoms",type:"boolean",value:editMode,disabled:!canEdit&&!editMode&&!g},
      {id:"xrBuilderHint",label:g?"Moving base atom":canEdit?"Direct grab":"Structure busy / unavailable",type:"info",value:g?"#"+(g.hit.baseIndex+1)+" "+g.hit.symbol:editMode?"Pinch atom / Trigger; release to confirm":"Enable Edit atoms to move coordinates"},
      {id:"xrBuilderCoords",label:g?"Position (Å)":data.available?.Isosurface||data.available?.Field?"Field data":"Periodic images",type:"info",value:g?g.position.map(x=>x.toFixed(3)).join(", "):data.available?.Isosurface||data.available?.Field?"Loaded fields do not update with atoms":"Move the corresponding base atom"},
      {id:"xrBuilderUndo",label:"Undo",type:"action",text:"Undo",disabled:!canEdit||!atomEditor.canUndo?.()},
      {id:"xrBuilderRedo",label:"Redo",type:"action",text:"Redo",disabled:!canEdit||!atomEditor.canRedo?.()}
    ];
    return {...data,pages,editMode};
  },apply:(id,v)=>{
    if(id==="xrBuilderEdit"){if(!v)atomGrab.cancel();else if(!atomEditor.canEdit?.())throw Error("Builder unavailable");editMode=!!v;return;}
    if(id==="xrBuilderUndo"||id==="xrBuilderRedo"){if(atomGrab.active())throw Error("Release atom first");return atomEditor.history(id==="xrBuilderUndo"?"undo":"redo");}
    return id.startsWith("xrRec")?reciprocal.apply(id,v,head,display?.rotation):panelAdapter.apply?.(id,v);
  }};
  const clearInput=()=>{atomGrab.cancel();atomHover=null;grips.clear();buttons.clear();dragSources.clear();suppressSelect.clear();handStates.clear();directOwner=null;grab=null;ui?.cancelDrag();};
  const actions={reset:()=>resetModel(),exit:()=>stop().catch(onError),recenter:()=>ui?.recenter(head)};
  const status=()=>({active:!!session&&ready,starting,error});
  const notify=()=>onState(status());
  function resetModel(){if(display){const rotation=display.rotation;display=createDisplayTransform(bounds(),head);if(reciprocal.linked())display.rotation=rotation;clearInput();}}
  function setDisplayPose(kind,next){
    const old=kind==="model"?display:reciprocal.pose(kind);if(!old)return;
    if(reciprocal.linked()&&old.rotation.some((v,i)=>v.some((x,j)=>Math.abs(x-next.rotation[i][j])>1e-12))){
      const Q=v=>rotate(next.rotation,inverseRotate(old.rotation,v));
      if(kind!=="model")display={...display,rotation:display.rotation.map(Q)};
      reciprocal.rotateOthers(kind,Q);
    }
    if(kind==="model")display=next;else reciprocal.setPose(kind,next);
  }
  const supported=()=>globalThis.navigator?.xr?.isSessionSupported("immersive-vr")??Promise.resolve(false);
  function reset(s){
    if(session!==s)return;
    session=null;space=null;display=null;ready=false;clearInput();editMode=false;ui=null;head=null;lastTime=null;
    reciprocal.clear();restore();notify();
  }
  async function start(){
    if(starting||session||!canStart())throw Error("XR unavailable or busy");
    if(!globalThis.navigator?.xr||!globalThis.navigator?.userActivation?.isActive)throw Error("XR requires a supported device and explicit user activation");
    const gl=getGL();if(!gl||gl.isContextLost())throw Error("WebGL unavailable");
    starting=true;error=null;notify();let s;
    try{
      s=await navigator.xr.requestSession("immersive-vr",{optionalFeatures:["hand-tracking"]});
      session=s;s.addEventListener("end",()=>reset(s),{once:true});
      await gl.makeXRCompatible();
      if(session!==s||!canStart())throw Error("XR start cancelled");
      s.updateRenderState({baseLayer:new XRWebGLLayer(s,gl,{alpha:false,depth:true,antialias:true}),depthNear:.03,depthFar:100});
      space=await s.requestReferenceSpace("local");
      if(session!==s)throw Error("XR session ended");
      display=createDisplayTransform(bounds());ui=createXRPanel(adapter);ready=true;notify();
      const focused=()=>!s.visibilityState||s.visibilityState==="visible";
      function beginGrab(input,hit,direct=false){
        if(atomGrab.active()||(directOwner&&directOwner!==input)||dragSources.size||[...handStates.values()].some(h=>h.selecting)||[...grips.values()].includes("panel"))return false;
        const panelGrab=direct||hit?.id==="header";
        if(hit&&!panelGrab||panelGrab&&grips.size||grips.size>=2)return false;
        const kind=panelGrab?"panel":reciprocal.targetKind();
        if(grips.size&&[...grips.values()].some(x=>x!==kind))return false;
        grips.set(input,kind);grab=null;return true;
      }
      function endGrab(input){if(grips.delete(input))grab=null;}
      function clearDirect(input){if(directOwner===input){directOwner=null;ui.cancelDrag();}}
      function loseHand(input){
        if(atomGrab.owns(input))atomGrab.cancel();
        clearDirect(input);
        endGrab(input);if(dragSources.delete(input))ui.cancelDrag();
        suppressSelect.add(input);handStates.delete(input);
      }
      s.addEventListener("visibilitychange",()=>{if(session===s&&!focused()){clearInput();}});
      s.addEventListener("squeezestart",e=>{
        if(session!==s||!focused()||e.inputSource.hand)return;
        const p=e.frame?.getPose(e.inputSource.targetRaySpace,space);
        if(p)beginGrab(e.inputSource,ui.hit(worldRay(p)));
      });
      s.addEventListener("squeezeend",e=>{if(!e.inputSource.hand)endGrab(e.inputSource);});
      s.addEventListener("inputsourceschange",e=>{
        for(const source of e.removed||[]){if(atomGrab.owns(source))atomGrab.cancel();clearDirect(source);endGrab(source);buttons.delete(source);handStates.delete(source);if(dragSources.delete(source))ui.cancelDrag();suppressSelect.delete(source);}grab=null;
      });
      const contactOf=sample=>{
        const i=sample.joints.get("index-finger-tip"),t=sample.joints.get("thumb-tip");
        const tip=ui.contact(i.position,i.radius),mid=mul(add(i.position,t.position),.5),header=ui.contact(mid);
        return {tip,header,mid};
      };
      const nearEvent=e=>{
        if(!e.inputSource.hand)return false;
        const h=handStates.get(e.inputSource);
        if(h?.near||h?.directGrab||h?.touchHeld||directOwner===e.inputSource)return true;
        const sample=readHand(e.frame,e.inputSource,space);
        if(!sample)return true;
        const c=contactOf(sample);return c.tip.near||c.header.near;
      };
      s.addEventListener("selectstart",e=>{
        if(session!==s||!focused())return;
        const input=e.inputSource,h=handStates.get(input);
        if(nearEvent(e)||directOwner||atomGrab.active()){suppressSelect.add(input);return;}
        if(grips.size||dragSources.size)return;
        if(editMode&&!input.hand&&atomEditor.canEdit?.()&&reciprocal.targetKind()==="model"){
          const p=e.frame.getPose(input.targetRaySpace,space),g=input.gripSpace?e.frame.getPose(input.gripSpace,space):p;
          if(p&&g&&!ui.hit(worldRay(p))){
            const hit=atomEditor.pickRay?.(scientificRay(p,display));
            if(hit&&atomGrab.begin(input,hit,handPose(g).position,display)){suppressSelect.add(input);return;}
          }
        }
        if(input.hand){if(!h?.armed||h.selecting||h.grabbing||[...handStates.values()].some(x=>x.selecting))return;h.selecting=true;}
        suppressSelect.delete(input);const p=e.frame.getPose(input.targetRaySpace,space);
        if(p&&ui.beginDrag(ui.hit(worldRay(p))))dragSources.add(input);
      });
      s.addEventListener("selectend",e=>{
        if(session!==s)return;const input=e.inputSource,h=handStates.get(input);
        if(atomGrab.owns(input)&&!input.hand)atomGrab.cancel();
        if(h)h.selecting=false;if(dragSources.delete(input))ui.cancelDrag();suppressSelect.delete(input);
      });
      s.addEventListener("select",e=>{
        if(session!==s||!space||!display||!focused()||grips.size)return;
        const input=e.inputSource;
        if(atomGrab.owns(input)&&!input.hand){
          const p=e.frame.getPose(input.gripSpace||input.targetRaySpace,space);
          atomGrab.finish(!!p,p?handPose(p).position:null);return;
        }
        if(atomGrab.active()||nearEvent(e)||directOwner)return;
        if(input.hand&&!handStates.get(input)?.selecting)return;
        if(suppressSelect.has(input))return;
        if(dragSources.has(input)){ui.endDrag(actions);dragSources.delete(input);return;}
        const pose=e.frame.getPose(input.targetRaySpace,space);
        if(pose)try{
          const hit=ui.hit(worldRay(pose));
          if(hit){ui.activate(hit,actions);return;}
          if(reciprocal.pick(worldRay(pose)))return;
          if(canStart())pick(scientificRay(pose,display));
        }catch(e){onError(e);}
      });
      const frame=(time,f)=>{
        if(session!==s)return;
        try{
          if(gl.isContextLost())throw Error("XR WebGL context lost");
          const pose=f.getViewerPose(space),layer=s.renderState.baseLayer;
          const dt=lastTime===null?0:clamp((time-lastTime)*.001,0,.05);lastTime=time;
          if(pose&&layer){
            if(!head){display=createDisplayTransform(bounds(),pose);ui.recenter(pose);}
            head=pose;const inputs=focused()?Array.from(s.inputSources||[]):[],rays=[],hands=[],handMeshes=[],samples=new Map();atomHover=null;
            if(!focused())clearInput();
            if(atomGrab.active()&&!inputs.some(input=>atomGrab.owns(input)))atomGrab.cancel();
            reciprocal.update(reciprocalSource(time),display.rotation);
            for(const [input,kind] of grips)if(kind!=="model"&&kind!=="panel"&&(reciprocal.targetKind()!==kind||!reciprocal.pose(kind))){endGrab(input);const h=handStates.get(input);if(h){h.grabbing=false;h.armed=false;}}
            // Sample all controllers before changing the model or panel.
            for(const input of inputs){
              const p=f.getPose(input.targetRaySpace,space);
              if(input.hand){
                const sample=readHand(f,input,space);
                if(!sample){loseHand(input);continue;}
                samples.set(input,sample);handMeshes.push(handGeometry(sample));
                let h=handStates.get(input);
                if(!h){h={armed:false,selecting:false,grabbing:false,near:false,touchReady:false,panelReady:false,touchHeld:false,touchSlider:false,touchHit:null,releaseFrames:0,directGrab:false,atomReady:false};handStates.set(input,h);}
                h.sample=sample;
                const {tip,header:midHit,mid}=contactOf(sample),near=tip.near||midHit.near,indexExtended=sample.indexRatio>=INDEX_START;
                if(atomGrab.owns(input)){
                  h.selecting=false;h.atomReady=false;h.armed=false;
                  // Use the relaxed release threshold to avoid double commits from hand jitter.
                  if(!sample.pinchHeld)atomGrab.finish(true,mid);
                  else atomGrab.update(input,mid,time);
                  continue;
                }
                if(atomGrab.active()){h.atomReady=false;h.selecting=false;continue;}
                if(editMode&&!near&&!h.directGrab&&!h.touchHeld&&!h.grabbing&&!grips.size&&!dragSources.size&&!directOwner&&atomEditor.canEdit?.()&&reciprocal.targetKind()==="model"){
                  const candidate=atomEditor.pickNear?.(mid,display);
                  if(candidate&&!atomHover)atomHover=candidate;
                  if(!sample.pinchHeld)h.atomReady=!!candidate;
                  if(sample.pinch&&h.atomReady&&candidate){
                    h.atomReady=false;h.selecting=false;h.armed=false;
                    suppressSelect.add(input);
                    if(atomGrab.begin(input,candidate,mid,display))continue;
                  }
                  if(!candidate&&sample.pinch)h.atomReady=false;
                }else h.atomReady=false;
                // A near gesture owns the panel until release, never also a native pinch.
                if(h.directGrab){
                  if(!sample.pinch){endGrab(input);h.directGrab=false;h.panelReady=false;clearDirect(input);}
                  else {hands.push({input,kind:"panel",pose:{...sample.wrist,position:mid}});h.near=true;continue;}
                }
                if(h.grabbing&&(sample.open||sample.pinch||(tip.near&&indexExtended))){endGrab(input);h.grabbing=false;h.armed=false;}
                if(!h.grabbing&&(near||h.touchHeld)){
                  h.near=true;h.armed=false;
                  if(h.selecting){h.selecting=false;suppressSelect.add(input);if(dragSources.delete(input))ui.cancelDrag();}
                  const nearSurface=q=>q.grabSurface&&q.inside&&q.distance>=-.015&&q.distance<=.06;
                  if(!sample.pinch)h.panelReady=nearSurface(midHit)||nearSurface(tip);
                  if(sample.pinch&&h.panelReady&&midHit.grabSurface&&midHit.inside&&Math.abs(midHit.distance)<.05){
                    // Pinching cancels a pending tap/slider before acquiring the panel.
                    if(h.touchHeld){clearDirect(input);h.touchHeld=false;h.touchSlider=false;h.touchHit=null;h.releaseFrames=0;}
                    h.panelReady=false;h.touchReady=false;
                    if(beginGrab(input,midHit,true)){directOwner=input;h.directGrab=true;suppressSelect.add(input);hands.push({input,kind:"panel",pose:{...sample.wrist,position:mid}});continue;}
                  }
                  if(h.touchHeld){
                    const same=tip.id===h.touchHit?.id;
                    const cancel=sample.pinch||sample.indexRatio<INDEX_HOLD||tip.distance<-.04||!tip.inside||(!h.touchSlider&&!same);
                    h.releaseFrames=tip.gap>TOUCH_RELEASE?h.releaseFrames+1:0;
                    if(cancel||h.releaseFrames>=2){
                      const slider=h.touchSlider;
                      h.touchHeld=false;h.touchSlider=false;h.touchHit=null;h.releaseFrames=0;h.touchReady=!cancel&&tip.near&&indexExtended;
                      // Release ownership before actions such as reset/exit clear input.
                      if(!cancel&&slider){ui.endDrag(actions);clearDirect(input);}
                      else{clearDirect(input);if(!cancel&&same)ui.activate(tip,actions);}
                    }else if(h.touchSlider)ui.dragAt(tip);
                  }else if(!directOwner&&!grips.size&&!dragSources.size){
                    if(tip.inside&&tip.gap>TOUCH_RELEASE&&tip.gap<.10&&!sample.pinch&&indexExtended)h.touchReady=true;
                    if(!tip.inside||sample.pinch||!indexExtended||tip.distance<-.025)h.touchReady=false;
                    if(!sample.pinch&&indexExtended&&h.touchReady&&tip.inside&&tip.gap<=TOUCH_PRESS&&tip.distance>=-.025){
                      h.touchReady=false;h.touchHeld=true;h.touchHit=tip;h.releaseFrames=0;directOwner=input;suppressSelect.add(input);
                      h.touchSlider=ui.beginDrag(tip);
                    }
                  }
                  if(tip.inside&&tip.distance>=-.04)h.hover=tip;else h.hover=null;
                  continue;
                }
                if(h.near){h.near=false;h.hover=null;h.touchReady=false;h.panelReady=false;h.armed=false;}
                if(!p){loseHand(input);continue;}
                if(!h.armed&&!sample.pinch&&sample.open&&!h.selecting)h.armed=true;
                if(h.grabbing&&(sample.open||sample.pinch)){endGrab(input);h.grabbing=false;h.armed=false;}
                if(h.armed&&!h.grabbing&&!h.selecting&&!sample.pinch&&!indexExtended&&sample.curl){
                  h.grabbing=beginGrab(input,ui.hit(worldRay(p)));
                  h.armed=false;
                }
                if(grips.has(input))hands.push({input,kind:grips.get(input),pose:sample.wrist});
              }else if(atomGrab.owns(input)){
                const g=f.getPose(input.gripSpace||input.targetRaySpace,space);
                if(g)atomGrab.update(input,handPose(g).position,time);else atomGrab.cancel();
              }else if(grips.has(input)){const g=input.gripSpace?f.getPose(input.gripSpace,space):p;if(g)hands.push({input,kind:grips.get(input),pose:handPose(g)});}
              if(dragSources.has(input)){if(p)ui.dragAt(ui.hit(worldRay(p)));else{ui.cancelDrag();dragSources.delete(input);suppressSelect.add(input);}}
              if(!input.hand&&questButtons(input)){
                const prev=buttons.get(input)||{a:false,b:false,start:0,long:false},a=!!input.gamepad.buttons?.[4]?.pressed,b=!!input.gamepad.buttons?.[5]?.pressed;
                if(input.handedness==="left"){
                  if(a&&!prev.a){prev.start=time;prev.long=false;}
                  if(a&&!prev.long&&time-prev.start>=650){ui.shortcut("recenter",actions);prev.long=true;}
                  if(!a&&prev.a&&!prev.long)ui.shortcut("panel",actions);
                  if(b&&!prev.b)ui.shortcut("help",actions);
                }else if(input.handedness==="right"){
                  if(a&&!prev.a)ui.shortcut("md",actions);
                  if(b&&!prev.b){if(atomGrab.active())atomGrab.cancel();else ui.shortcut("back",actions);}
                }
                Object.assign(prev,{a,b});buttons.set(input,prev);
              }
            }
            const valid=hands.length===grips.size&&hands.every(h=>h.pose);
            if(valid&&hands.length){
              const chosen=hands.slice(0,2),kind=chosen[0].kind,current=chosen.length===2?pairPose(chosen[0].pose,chosen[1].pose):chosen[0].pose;
              if(!current)grab=null;
              else if(!grab||grab.kind!==kind||grab.sources.length!==chosen.length||grab.sources.some((x,i)=>x!==chosen[i].input)){
                grab={kind,sources:chosen.map(h=>h.input),first:current,base:structuredClone(kind==="panel"?ui.pose():kind==="model"?display:reciprocal.pose(kind))};
              }else if(kind==="panel"){const q=movePanel(grab.base,grab.first,current);ui.setPose(q.origin,q.rotation);}
              else setDisplayPose(kind,grabTransform(grab.base,grab.first,current));
            }else grab=null;
            if(!atomGrab.active()&&!grips.size&&!dragSources.size){let x=0,y=0;for(const input of inputs){const axes=!input.hand&&input.gamepad?.mapping==="xr-standard"?input.gamepad.axes:null;if(axes?.length>=4){if(Math.abs(axes[2])>Math.abs(x))x=axes[2];if(Math.abs(axes[3])>Math.abs(y))y=axes[3];}}const kind=reciprocal.targetKind(),base=kind==="model"?display:reciprocal.pose(kind);if(!directOwner&&(Math.abs(x)>.18||Math.abs(y)>.18))setDisplayPose(kind,updateDisplay({...base},{yaw:Math.abs(x)>.18?x*1.5:0,zoom:Math.abs(y)>.18?-y*1.2:0},dt));}
            let hover=null;
            for(const input of inputs){
              const h=samples.get(input),state=handStates.get(input);
              if(atomGrab.active())continue;
              if(input.hand&&state?.near){if(!hover&&state.hover)hover=state.hover;continue;}
              if(input.hand&&(!h||grips.has(input)||!(h.point||h.pinch||state?.selecting)))continue;
              const p=f.getPose(input.targetRaySpace,space);
              if(p){const ray=worldRay(p),hit=ui.hit(ray);if(hit&&!hover)hover=hit;
                if(!input.hand&&!hit&&!atomHover&&editMode&&!grips.size&&atomEditor.canEdit?.()&&reciprocal.targetKind()==="model")atomHover=atomEditor.pickRay?.(scientificRay(p,display));
                rays.push({...ray,length:hit?.t??2,panelHit:!!hit,point:hit?add(ray.origin,mul(ray.dir,hit.t)):null});}
            }
            ui.moveHover(hover);
            prepareFrame(time,{reciprocalPanels:reciprocal.panels()});
            const reciprocalMeshes=reciprocal.mesh();
            ui.update(display,undefined,time);
            const draw=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING),read=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING),vp=gl.getParameter(gl.VIEWPORT),sc=gl.getParameter(gl.SCISSOR_BOX),enabled=gl.isEnabled(gl.SCISSOR_TEST);
            try{
              gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);gl.enable(gl.SCISSOR_TEST);
              for(const eye of pose.views){
                const v=layer.getViewport(eye);if(!v)continue;
                gl.viewport(v.x,v.y,v.width,v.height);gl.scissor(v.x,v.y,v.width,v.height);
                gl.colorMask(true,true,true,true);gl.depthMask(true);
                drawView({...scientificView(eye,display,v),display,rays,handMeshes,reciprocalMeshes,ui,atomHover,atomGrab:atomGrab.read()});
              }
            }finally{
              gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,draw);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,read);gl.viewport(...vp);gl.scissor(...sc);if(!enabled)gl.disable(gl.SCISSOR_TEST);
            }
          }else{clearInput();}
          if(session===s)s.requestAnimationFrame(frame);
        }catch(e){error=e.message;onError(e);s.end().catch(()=>reset(s));}
      };
      s.requestAnimationFrame(frame);
    }catch(e){error=e.message;if(s){try{await s.end();}catch{}reset(s);}throw e;}
    finally{starting=false;notify();}
  }
  async function stop(){const s=session;if(s)await s.end();}
  return Object.freeze({supported,start,stop,status,resetModel,sessionToken:()=>session,displayStatus:()=>display?structuredClone(display):null,reciprocalStatus:()=>reciprocal.state()});
}
