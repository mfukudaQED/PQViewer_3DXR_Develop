import {readHashedFile} from "../../core/input-validation.js";
import {buildField3D} from "./field3d.js";
import {readSource,describeSource,MAX_FILE_BYTES,MAX_SOURCE_BYTES,acceptLegacySliceSnapshot,validateLegacySliceAtoms} from "./source.js";
import {buildSlice,streamLegacySlice,streamLegacyTiles} from "./engine.js";
import {LEGACY_SLICE_PROFILE} from "./sampling.js";
import {gridGeometry} from "../../plot/spatial2d/grid.js";
import {makeColorScale} from "../../plot/spatial2d/color.js";
import {contourLevels,contourSegments,legacyContourSettings} from "../../plot/spatial2d/contours.js";
let source=null,overlay=null,aux=null,generation=0;const cache=new Map();let geometryCache=null,stage=null,activated=null;
// Yield to the worker event loop without nested timer clamping.
// Keep every existing row-boundary generation check and FIFO waiter.
const yieldChannel=new MessageChannel(),yieldWaiters=[];
yieldChannel.port1.onmessage=()=>{const resolve=yieldWaiters.shift();if(resolve)resolve();};
const yieldTask=()=>new Promise(resolve=>{yieldWaiters.push(resolve);yieldChannel.port2.postMessage(0);});
const copyResult=r=>({descriptor:structuredClone(r.descriptor),arrays:{values:r.arrays.values.slice(),mask:r.arrays.mask.slice()}});
let streamWait=null;
function finishStreamWait(error=null){
 if(!streamWait)return;const p=streamWait;streamWait=null;clearTimeout(p.timer);if(error)p.reject(error);else p.resolve();
}
self.onmessage=async({data:m})=>{
 if(m.type==="streamAck"){
  if(streamWait&&m.id===streamWait.id&&m.seq===streamWait.seq)finishStreamWait();
  return;
 }
 const token=++generation;
 finishStreamWait(Error("Canceled"));
 try{
  if(m.type==="cancel"||m.type==="rollbackLoad"){if(activated){({source,overlay,aux}=activated);activated=null;cache.clear();geometryCache=null;}stage=null;if(m.type==="rollbackLoad")self.postMessage({type:"rolledBack",id:m.id});return;}
  // Acknowledge reversible activation before the main-thread Command commits.
  if(m.type==="commitLoad"){if(activated||!stage||stage.id!==m.stageId)throw Error("Missing prepared field");activated={id:stage.id,source,overlay,aux};({source,overlay,aux}=stage);stage=null;cache.clear();geometryCache=null;self.postMessage({type:"activated",id:m.id});return;}
  if(m.type==="finalizeLoad"){if(!activated||activated.id!==m.stageId)throw Error("Missing activated field");activated=null;self.postMessage({type:"finalized",id:m.id});return;}
  if(m.type==="clear"){stage=activated=null;source=null;overlay=null;aux=null;cache.clear();geometryCache=null;return;}
  if(activated)throw Error("Field activation awaiting finalize or rollback");
  if(m.type==="prepareSnapshot"){
   if(stage)throw Error("Snapshot already staged");
   if(source&&source.profile!==LEGACY_SLICE_PROFILE)throw Error("Cannot replace file session with a legacy snapshot");
   const live=[source,overlay,aux].reduce((n,s)=>n+(s?.values.byteLength||0),0);
   if(!Number.isSafeInteger(m.id)||m.id<1||m.source&&m.sourceRef||m.overlay&&m.overlayRef)throw Error("Invalid snapshot transaction");
   const reuse=(ref,prior)=>{
    if(!prior||prior.id!==ref.id||prior.revision!==ref.revision||!Number.isSafeInteger(m.selectionRevision)||m.selectionRevision<prior.selectionRevision)throw Error("Stale snapshot reference");
    return {...prior,atoms:validateLegacySliceAtoms(m.atoms),selectionRevision:m.selectionRevision};
   };
   const ns=m.sourceRef?reuse(m.sourceRef,source):acceptLegacySliceSnapshot(m.source,MAX_SOURCE_BYTES-live);
   if(ns.fieldType!=="scalar"&&m.linked!==true)throw Error("Legacy scalar source required");
   if(!m.sourceRef&&source&&source.id===ns.id&&ns.revision<=source.revision)throw Error("Stale snapshot revision");
   const no=m.overlayRef?reuse(m.overlayRef,overlay):m.overlay?acceptLegacySliceSnapshot(m.overlay,MAX_SOURCE_BYTES-live-(m.sourceRef?0:ns.values.byteLength)):null;
   if(no&&(no.components===1||no.values.buffer===ns.values.buffer||no.selectionRevision!==ns.selectionRevision))throw Error("Invalid legacy overlay");
   stage={id:m.id,source:ns,overlay:no,aux:null};
   self.postMessage({type:"snapshotPrepared",id:m.id,source:describeSource(ns),overlay:no?describeSource(no):null});return;
  }
  if(m.type==="updateSliceAtoms"){
   if(stage||!source||source.profile!==LEGACY_SLICE_PROFILE||m.sourceId!==source.id||m.sourceRevision!==source.revision||!Number.isSafeInteger(m.selectionRevision)||m.selectionRevision<=source.selectionRevision)throw Error("Stale selection revision");
   const atoms=validateLegacySliceAtoms(m.atoms);
   source={...source,atoms,selectionRevision:m.selectionRevision};cache.clear();
   self.postMessage({type:"atomsUpdated",id:m.id,selectionRevision:m.selectionRevision});return;
  }
  if(m.type==="prepareLoad"||m.type==="prepareRestore"){
   if(source?.profile===LEGACY_SLICE_PROFILE)throw Error("Clear legacy snapshot before file loading");
   stage=null;let ns=source,no=overlay,na=aux;
   if(m.type==="prepareLoad"){
    const role=m.role;if(!["source","overlay","aux"].includes(role))throw Error("Invalid field role");
    let next=null;if(m.file){const {text,sha256}=await readHashedFile(m.file,MAX_FILE_BYTES);if(token!==generation)return;
     const live=[source,overlay,aux].reduce((a,x)=>a+(x?.values.byteLength||0),0);
     next=readSource(text,m.file.name,m.sourceId,MAX_SOURCE_BYTES-live);next.provenance.sha256=sha256;
     if(live+next.values.byteLength>MAX_SOURCE_BYTES)throw Error("Replacement staging byte budget exceeded; clear old data first");
    }
    if(role==="source"){if(!next)throw Error("Source required");ns=next;no=na=null;}
    else if(role==="overlay"){if(!ns||next?.components===1)throw Error("Overlay requires vector/tensor data and background");no=next;}
    else {if(!ns||next&&next.components!==1)throw Error("Auxiliary scalar requires scalar data and background");na=next;}
   }else{
    if(!source||source.id!==m.sourceId||source.revision!==m.sourceRevision||source.provenance.sha256!==m.sha256)throw Error("Stale restore source");
    const ids=m.atomIds;if(!Array.isArray(ids)||ids.length!==source.atoms.length||new Set(ids).size!==ids.length||ids.some(x=>typeof x!=="string"||!/^[a-zA-Z0-9_:-]{1,100}$/.test(x)))throw Error("Invalid restored atom IDs");
    ns={...source,atoms:source.atoms.map((a,i)=>({...a,id:ids[i]})),stableStructureId:m.structureId};if(no){const a=m.overlayAtomIds;if(!Array.isArray(a)||a.length!==no.atoms.length||new Set(a).size!==a.length||a.some(x=>typeof x!=="string"||!/^[a-zA-Z0-9_:-]{1,100}$/.test(x)))throw Error("Invalid overlay atom IDs");no={...no,atoms:no.atoms.map((x,i)=>({...x,id:a[i]}))};}
   }
   const choices=v=>v.fieldType==="vector"?["magnitude","x","y","z","u","v","normal"]:v.fieldType==="tensor"?["magnitude","eig1","eig2","trace","det"]:["magnitude"];
   const q={...m.request,sourceId:ns.id,sourceRevision:ns.revision,requestId:m.id,quality:"full"};
   delete q.overlayId;delete q.overlayRevision;if(no){q.overlayId=no.id;q.overlayRevision=no.revision;}
   if(m.type==="prepareLoad"){if(!choices(ns).includes(q.component))q.component="magnitude";if(!choices(no||ns).includes(q.glyphComponent))q.glyphComponent="magnitude";}
   const result=await buildSlice(ns,q,{cancel:()=>token!==generation,yieldTask,overlay:no});if(token!==generation)return;
   let packet=null;if(m.fieldOptions)packet=buildField3D(ns,{sourceId:ns.id,sourceRevision:ns.revision,requestId:m.id,options:m.fieldOptions,...(no?{overlayId:no.id}:{})},no,na);
   const transfers=Object.values(result.arrays).map(a=>a.buffer);if(packet)transfers.push(packet.lines.buffer,packet.arrows.buffer,...packet.mesh.flatMap(v=>[v.positions.buffer,v.normals.buffer,v.scalars.buffer]));
   stage={id:m.id,source:ns,overlay:no,aux:na};
   self.postMessage({type:"prepared",id:m.id,result,packet,request:q,source:describeSource(ns),overlay:no?describeSource(no):null,aux:na?describeSource(na):null},transfers);return;
  }
  if(m.type==="field3d"){if(source?.profile===LEGACY_SLICE_PROFILE)throw Error("Legacy snapshot is Slice-only");const {requestId,...keyArgs}=m.request,key=JSON.stringify(keyArgs),hit=geometryCache?.key===key;const p=hit?geometryCache.packet:buildField3D(source,m.request,overlay,aux);if(!hit)geometryCache={key,packet:p};const packet=structuredClone(p);packet.requestId=requestId;const transfer=[packet.lines.buffer,packet.arrows.buffer,...packet.mesh.flatMap(v=>[v.positions.buffer,v.normals.buffer,v.scalars.buffer])];self.postMessage({type:"field3d",id:m.id,packet,cacheHit:hit,options:m.request.options},transfer);return;}
  if(m.type==="sliceStream"){
   if(!source||stage||source.profile!==LEGACY_SLICE_PROFILE||m.request?.selectionRevision!==source.selectionRevision)throw Error("Stale or uncommitted legacy stream");
   cache.clear();let seq=0;
   const sink=packet=>new Promise((resolve,reject)=>{
    if(token!==generation){reject(Error("Canceled"));return;}
    const n=++seq,timer=setTimeout(()=>finishStreamWait(Error("Stream acknowledgement timed out")),10000);
    streamWait={id:m.id,seq:n,resolve,reject,timer};
    try{self.postMessage({type:"streamChunk",id:m.id,seq:n,packet},packet.values?[packet.values.buffer]:[]);}
    catch(e){finishStreamWait(e);}
   });
   let lastProgress=performance.now();
   const streamYield=async()=>{await yieldTask();if(token===generation&&performance.now()-lastProgress>500){lastProgress=performance.now();self.postMessage({type:"streamProgress",id:m.id});}};
   const control={cancel:()=>token!==generation,yieldTask:streamYield,overlay:m.request.overlayId?overlay:null,sink};
   if(m.tileOptions)await streamLegacyTiles(source,m.request,m.settings,m.tileOptions,control);
   else await streamLegacySlice(source,m.request,m.settings,control);
   if(token===generation)self.postMessage({type:"streamDone",id:m.id,seq});
   return;
  }
  if(m.type!=="slice"||!source)throw Error("No source");
  if(source.profile===LEGACY_SLICE_PROFILE&&(stage||m.request.profile!==LEGACY_SLICE_PROFILE||m.request.selectionRevision!==source.selectionRevision))throw Error("Stale or uncommitted legacy Slice request");
  const {requestId,...scientific}=m.request,key=JSON.stringify(scientific),transient=source.profile===LEGACY_SLICE_PROFILE&&m.transient===true;let r=transient?null:cache.get(key);if(transient)cache.clear();const start=performance.now(),timing={yieldMs:0,yields:0};const timedYield=async()=>{const t=performance.now();await yieldTask();timing.yieldMs+=performance.now()-t;timing.yields++;};
  if(!r){r=await buildSlice(source,m.request,{cancel:()=>token!==generation,yieldTask:timedYield,overlay: m.request.overlayId?overlay:null});if(token!==generation)return;if(!transient){cache.set(key,r);while(cache.size>2)cache.delete(cache.keys().next().value);}}
  timing.buildMs=performance.now()-start;const copyStart=performance.now();const result=transient?r:copyResult(r);result.descriptor.source.requestId=requestId;
  timing.copyMs=performance.now()-copyStart;const contourStart=performance.now();
  if(m.request.quality==="full"&&m.settings?.contours){
   const legacy=source.profile===LEGACY_SLICE_PROFILE;
   let levels,options={};
   if(legacy){
    const resolved=legacyContourSettings(result.descriptor.source.legacyRange,m.settings);
    levels=resolved.levels;options={legacyRange:resolved.range};result.descriptor.source.legacyContourRange=resolved.range;
   }else{
    const scale=makeColorScale(result.descriptor.statistics,m.settings,result.descriptor.unit);
    levels=contourLevels(scale,m.settings.count,m.settings.manualLevels?.trim()?m.settings.manualLevels.trim().split(/[\s,;]+/).map(Number):undefined);
   }
   const segments=contourSegments(gridGeometry(result.descriptor),result.arrays.values,result.arrays.mask,levels,options);
   const packed=new Float64Array(segments.length*4);segments.forEach((s,i)=>packed.set([...s.a,...s.b],4*i));result.arrays.contours=packed;result.descriptor.precomputedLevels=levels;if(legacy){
    result.descriptor.source.contourSpace="raster-top-down";
    const offsets=new Uint32Array(levels.length+1);
    for(const s of segments)offsets[s.levelIndex+1]++;
    for(let i=1;i<offsets.length;i++)offsets[i]+=offsets[i-1];
    result.arrays.contourOffsets=offsets;
   }
  }
  if(token!==generation)return;
  timing.contourMs=performance.now()-contourStart;timing.sent=performance.timeOrigin+performance.now();self.postMessage({type:"slice",id:m.id,result,timing,cacheHit:!!cache.get(key)&&r.descriptor.source.requestId!==requestId},Object.values(result.arrays).map(a=>a.buffer));
 }catch(e){if(token===generation)self.postMessage({type:"error",id:m.id,operation:m.type,error:e.message});}
};
