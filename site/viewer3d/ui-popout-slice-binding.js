// Legacy Slice bulk transfer is separate from the bounded semantic command channel.
import {createPopoutHost,createPopoutClient,newPopoutToken} from "./ui-popout-channel.js";
import {slicePopoutOperations,validSlicePlane,validSliceStyle} from "./ui-popout-slice.js";
import {sliceViewControlIds,validSliceControlRecord} from "../plugins/slice/parameters.js";
export {sliceViewControlIds};
export function validSliceView(v){
 const controls=v?.controls,layout=v?.layout,plane=v?.plane;
 return exact(v,["mode","controls","layout","plane","showPlane3D","planeStyle"])&&["live","frozen"].includes(v.mode)&&
 validSliceControlRecord(controls)&&["srcVol","srcField","planeMode","maxPx","showPlane3D"].every(k=>own(controls,k))&&
 exact(layout,["map","scalarBar","glyphBar"])&&exact(layout.map,["scale","tx","ty"])&&Number.isFinite(layout.map.scale)&&layout.map.scale>=.15&&layout.map.scale<=32&&[layout.map.tx,layout.map.ty].every(x=>Number.isFinite(x)&&Math.abs(x)<=1e6)&&
 [layout.scalarBar,layout.glyphBar].every(x=>exact(x,["left","top","right","width","height"])&&Object.values(x).every(y=>typeof y==="string"&&/^(?:|auto|-?\d{1,5}(?:\.\d{1,6})?px)$/.test(y)))&&
 validSlicePlane(plane)&&typeof v.showPlane3D==="boolean"&&v.showPlane3D===controls.showPlane3D&&validSliceStyle(v.planeStyle)&&JSON.stringify(v).length<=32768;
}
const MAX_BYTES=64*1024*1024; // Existing src/compute/slice/source.js source budget.
const MAX_ATOMS=2000, MAX_GRID_POINTS=1200000; // Existing structure and legacy Slice limits.
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const matrix=v=>Array.isArray(v)&&v.length===3&&v.every(vec);
const posInt=x=>Number.isSafeInteger(x)&&x>0;
const shape=x=>Array.isArray(x)&&x.length===3&&x.every(posInt);
const text=x=>typeof x==="string"&&x.length<=4096;
const same=(a,b)=>!!a&&!!b&&a.structureId===b.structureId&&a.revision===b.revision&&a.stateEpoch===b.stateEpoch;
const revOK=r=>exact(r,["structureId","revision","stateEpoch"])&&typeof r.structureId==="string"&&r.structureId.length>0&&r.structureId.length<=256&&[r.revision,r.stateEpoch].every(x=>Number.isSafeInteger(x)&&x>=0);
const grid=g=>g===null||Array.isArray(g)&&g.length===3&&g.every(x=>exact(x,["n","v"])&&posInt(x.n)&&vec(x.v));
const symbol=x=>typeof x==="string"&&x.length>0&&x.length<=3;
const atom=a=>exact(a,["symbol","position"])&&symbol(a.symbol)&&vec(a.position);
const atoms=(a,selected=false)=>Array.isArray(a)&&a.length<=MAX_ATOMS&&a.every((x,i)=>selected?
  exact(x,["symbol","position","index","selected"])&&symbol(x.symbol)&&vec(x.position)&&x.index===i+1&&typeof x.selected==="boolean":atom(x));
function validateSliceData(data,metadataOnly){
  if(!exact(data,["volumes","fields","atoms"])||!Array.isArray(data.volumes)||!Array.isArray(data.fields)||
      data.volumes.length+data.fields.length>128||!atoms(data.atoms,true))return false;
  let bytes=data.atoms.length*64;const buffers=new Set();
  function common(v,components){
    if(!text(v.name)||!shape([v.nx,v.ny,v.nz])||!shape(v.sourceShape)||!vec(v.origin)||
        typeof v.thinned!=="boolean"||!posInt(v.sliceStride)||v.thinned!==(v.sliceStride>1)||
        !v.sourceShape.every((n,i)=>Math.ceil(n/v.sliceStride)===[v.nx,v.ny,v.nz][i]))return false;
    const n=v.nx*v.ny*v.nz;
    if(!Number.isSafeInteger(n)||n>MAX_GRID_POINTS)return false;
    if(metadataOnly){bytes+=v.name.length*3+512;return bytes<=MAX_BYTES;}
    if(!(v.values instanceof Float32Array)||
       !(v.values.buffer instanceof ArrayBuffer)||v.values.byteOffset!==0||v.values.byteLength!==v.values.buffer.byteLength||
       v.values.length!==n*components||buffers.has(v.values.buffer))return false;
    buffers.add(v.values.buffer);bytes+=v.values.byteLength+v.name.length*3+512;
    if(bytes>MAX_BYTES)return false;
    for(const x of v.values)if(!Number.isFinite(x))return false;
    return true;
  }
  for(const v of data.volumes){
    if(!exact(v,["name","nx","ny","nz","origin","grid","cell",...(metadataOnly?[]:["values"]),"min","max","atoms","thinned","sourceShape","sliceStride"])||
       !common(v,1)||!grid(v.grid)||!(v.cell===null||matrix(v.cell))||!Number.isFinite(v.min)||!Number.isFinite(v.max)||v.min>v.max||!atoms(v.atoms))return false;
    bytes+=v.atoms.length*64;if(bytes>MAX_BYTES)return false;
  }
  for(const v of data.fields){
    if(!exact(v,["name","fieldType","components","nx","ny","nz","origin","gridVectors",...(metadataOnly?[]:["values"]),"thinned","sourceShape","sliceStride"])||
       !["scalar","vector","tensor"].includes(v.fieldType)||!({scalar:[1],vector:[3],tensor:[6,9]}[v.fieldType]).includes(v.components)||
       !common(v,v.components)||!(v.gridVectors===null||matrix(v.gridVectors)||grid(v.gridVectors)))return false;
  }
  return true;
}
export function validateSliceBulk(data){return validateSliceData(data,false);}
export function validateSliceMetadata(data){return validateSliceData(data,true);}
export function validateSliceParts(r){
 return exact(r,["structureId","revision","stateEpoch","sourceRevision","selectionRevision","blocked"])&&typeof r.blocked==="boolean"&&revOK({structureId:r.structureId,revision:r.revision,stateEpoch:r.stateEpoch})&&[r.sourceRevision,r.selectionRevision].every(x=>Number.isSafeInteger(x)&&x>=0);
}
// Reference and metadata changes plus the caller's explicit source-commit epoch.
// No full-grid scan on each render; source writers must publish their committed changes.
export function createSliceRevision({getState,serializeAtoms,blocked,sourceStamp=()=>null,atomKeys=()=>null}){
  const structureId="legacy-slice-"+newPopoutToken(),ids=new WeakMap();let next=0,mark=0,revision=0,epoch=0,last=null,lastBlocked=null;
  const id=x=>{if(!x||typeof x!=="object")return null;if(!ids.has(x))ids.set(x,++next);return ids.get(x);};
  let sourceRevision=0,selectionRevision=0,lastSource=null,lastSelection=null;
  function readRevision(){
    const busy=!!blocked();
    if(lastBlocked!==null&&busy!==lastBlocked)epoch++;
    lastBlocked=busy;
    if(!busy){
      const s=getState();
      const sources=a=>(a||[]).map(v=>[id(v),id(v.values),v.name,v.nx,v.ny,v.nz,v.origin,v.grid,v.gridVectors,v.cell,v.components,v.fieldType,v.min,v.max]);
      const volumes=sources(s.volumes),fields=sources(s.fields),atoms=serializeAtoms();
      const signature=JSON.stringify([mark,volumes,fields,s.activeVolume,s.activeField,atoms]);
      // Preserve the old combined safety revision while exposing split revision reads.
      const source=JSON.stringify([mark,sourceStamp(),volumes,fields]);
      const selection=JSON.stringify([atomKeys(),atoms]);
      if(lastSource!==null&&lastSource!==source)sourceRevision++;
      if(lastSelection!==null&&lastSelection!==selection)selectionRevision++;
      lastSource=source;lastSelection=selection;
      if(last!==null&&signature!==last){revision++;epoch++;}
      last=signature;
    }
    return {structureId,revision,stateEpoch:epoch};
  }
  function readParts(){const r=readRevision();return {...r,sourceRevision,selectionRevision,blocked:!!lastBlocked};}
  return {readRevision,readParts,markCommitted:()=>{mark++;}};
}
function matching(e,peer,origin,token){const d=e.data;return e.source===peer&&e.origin===origin&&d&&d.protocol===1&&d.kind==="slice"&&d.token===token&&posInt(d.bulkSeq);}
const revisionCore=r=>({structureId:r.structureId,revision:r.revision,stateEpoch:r.stateEpoch});
const sameParts=(a,b)=>validateSliceParts(a)&&validateSliceParts(b)&&!a.blocked&&!b.blocked&&same(a,b)&&a.sourceRevision===b.sourceRevision&&a.selectionRevision===b.selectionRevision;
function validCompute(p){
 if(!exact(p,["volumeIndex","fieldIndex","request","settings","revision","generation"])||!posInt(p.generation)||!validateSliceParts(p.revision)||p.revision.blocked||!Number.isSafeInteger(p.volumeIndex)||p.volumeIndex<0||p.volumeIndex>=128||!Number.isSafeInteger(p.fieldIndex)||p.fieldIndex< -1||p.fieldIndex>=128)return false;
 const q=p.request,t=p.settings;
 if(!exact(q,["quality","plane","maxPx","showGlyphs","glyphStride","glyphComponent","atomTolerance"])||!["full","preview"].includes(q.quality)||!validSlicePlane(q.plane)||!posInt(q.maxPx)||q.maxPx>8192||q.maxPx<32||typeof q.showGlyphs!=="boolean"||!posInt(q.glyphStride)||!["magnitude","x","y","z","u","v","normal","eig2","trace","det","sign"].includes(q.glyphComponent)||!Number.isFinite(q.atomTolerance)||Math.abs(q.atomTolerance)>1e6)return false;
 if(!t||typeof t!=="object"||Array.isArray(t)||Object.keys(t).some(k=>!["contours","count","legacyRange","legacySymmetric","legacyLevels"].includes(k))||typeof t.contours!=="boolean"||!posInt(t.count)||t.count>120)return false;
 const pair=x=>Array.isArray(x)&&x.length===2&&x.every(Number.isFinite);
 return (!own(t,"legacyRange")||pair(t.legacyRange))&&(!own(t,"legacySymmetric")||pair(t.legacySymmetric))&&!(own(t,"legacyRange")&&own(t,"legacySymmetric"))&&(!own(t,"legacyLevels")||Array.isArray(t.legacyLevels)&&t.legacyLevels.length<=120&&t.legacyLevels.every(Number.isFinite));
}
// App-owned RGBA accounting, not a browser/GPU memory guarantee.
export const SLICE_RGBA_BUDGET=32*1024*1024;
export function sliceCapacity(surfaces){
 if(!Array.isArray(surfaces))throw Error("Invalid Slice capacity plan");
 let bytes=0;
 for(const [w,h] of surfaces){
  if(![w,h].every(n=>Number.isSafeInteger(n)&&n>=0)||!Number.isSafeInteger(w*h*4))throw Error("Invalid Slice backing dimensions");
  bytes+=w*h*4;
  if(!Number.isSafeInteger(bytes)||bytes>SLICE_RGBA_BUDGET)throw Error("Slice capacity exceeded (32 MiB RGBA); previous image retained.");
 }
 return bytes;
}
export function openLegacySlice({local=window,revision,blocked,serialize,live,setPlane,requestSelection,onClose,status,workerMode=null,initialView=null}){
  if(blocked())return null;
  const origin=local.location.origin,token=newPopoutToken(),url=new URL("slice-window.html",local.location.href);
  url.hash=token;
  const peer=local.open(url.href,"PQCA_Slice_Window","width=900,height=760");
  if(!peer||peer===local)return null;
  let host,timer,closed=false,pending=null,seq=0,acked=null,force=true,exportPending=false;
  let ackedParts=null,lastComputeSeq=0,lastGeneration=0,canceledGeneration=0,queuedCompute=null,computing=false,session=null,metadata=null,refreshAllowsSync=false;
  function invalidateCompute(){queuedCompute=null;session?.cancel();}
  async function processCompute(){
    if(!workerMode||closed||computing||pending||!queuedCompute||force||blocked()||!samePage())return;
    const p=queuedCompute;queuedCompute=null;computing=true;
    const newest=()=>!closed&&samePage()&&!force&&!blocked()&&p.generation===lastGeneration&&p.generation>canceledGeneration&&sameParts(p.revision,ackedParts)&&(!live()||sameParts(p.revision,revision.readParts()));
    try{
      if(!newest())return;
      session=await workerMode.start;
      if(!newest())return;
      const frozen=!live()&&!refreshAllowsSync;
      if(frozen){
        if(!session.hasCommitted(p.revision,p.volumeIndex,p.fieldIndex))throw Error("Frozen source not retained; refresh from Main.");
      }else{await session.sync(p.revision,p.volumeIndex,p.fieldIndex);refreshAllowsSync=false;}
      if(!newest())return;
      if(workerMode.streamed){
        await session.stream(p.revision,p.request,p.settings,{frozen,onChunk:async(packet,chunkSeq,requestId)=>{
          if(!newest())throw Error("Canceled");
          await new Promise((resolve,reject)=>send("SLICE_STREAM",revisionCore(p.revision),{generation:p.generation,chunkSeq,requestId,packet},packet.values?[packet.values.buffer]:[],{resolve,reject}));
          if(!newest())throw Error("Canceled");
        }});
      }else{
        const reply=await session.compute(p.revision,p.request,p.settings,{frozen,transient:true});
        if(!newest())return;
        const result=reply.result;
        send("SLICE_RESULT",revisionCore(p.revision),{generation:p.generation,result,requestId:result.descriptor.source.requestId},Object.values(result.arrays).map(a=>a.buffer));
      }
    }catch(e){
      if(newest())send("SLICE_COMPUTE_ERROR",revisionCore(p.revision),{generation:p.generation,message:String(e.message||e).slice(0,1024)});
    }finally{computing=false;processCompute();}
  }
  const base=["protocol","kind","token","type","bulkSeq","revision"];
  function samePage(){try{return !peer.closed&&peer.location.origin===origin&&peer.location.pathname===url.pathname&&peer.location.hash===url.hash;}catch(_){return false;}}
  function dispose(){if(closed)return;closed=true;invalidateCompute();local.clearInterval(timer);local.removeEventListener("message",receive);if(pending?.ack)pending.ack.reject(Error("Slice window closed"));pending=null;if(workerMode)workerMode.stop().catch(()=>{});onClose(peer);}
  function fail(reason){host.dispose();status(reason);}
  function requestData(){workerMode?.useMainSource?.();force=true;invalidateCompute();}
  const operations=slicePopoutOperations({setPlane,requestSelection,requestSource:()=>{requestData();}});
  host=createPopoutHost({local,peer,origin,kind:"slice",token,operations,readRevision:revision.readRevision,isBlocked:()=>blocked()||!samePage(),onClose:dispose});
  function send(type,r,data,transfer=[],ack=null){
    const d={protocol:1,kind:"slice",token,type,bulkSeq:++seq,revision:r};
    if(data){d.payload=data;if(type==="SLICE_DATA")for(const v of data.volumes.concat(data.fields))transfer.push(v.values.buffer);}
    pending={seq,revision:r,type,start:performance.now(),ack};
    try{peer.postMessage(d,origin,transfer);}catch(e){fail("Slice transfer failed: "+e.message);}
  }
  function receive(e){
    if(closed||!matching(e,peer,origin,token))return;
    const d=e.data;
    if(workerMode&&d.type==="SLICE_CANCEL"){
      if(!samePage()||!host.ready||!exact(d,[...base,"payload"])||d.bulkSeq!==lastComputeSeq+1||!revOK(d.revision)||!exact(d.payload,["generation"])||!posInt(d.payload.generation))return;
      // Consume a structurally valid stale cancel just like a stale compute.
      // It cannot cancel a newer revision or strand the following sequence.
      lastComputeSeq=d.bulkSeq;
      if(!ackedParts||!same(d.revision,revisionCore(ackedParts)))return;
      if(d.payload.generation===lastGeneration){canceledGeneration=lastGeneration;invalidateCompute();}
      return;
    }
    if(workerMode&&d.type==="SLICE_COMPUTE"){
      if(!samePage()||!host.ready||!exact(d,[...base,"payload"])||d.bulkSeq!==lastComputeSeq+1||!revOK(d.revision)||!validCompute(d.payload)||!same(d.revision,revisionCore(d.payload.revision)))return;
      lastComputeSeq=d.bulkSeq;const p=d.payload;
      if(!sameParts(p.revision,ackedParts)||p.generation<=lastGeneration)return;
      lastGeneration=p.generation;queuedCompute=p;session?.cancel();processCompute();return;
    }
    if(!pending||!exact(d,pending.type==="SLICE_VIEW_SETTINGS"&&d.accepted?[...base,"accepted","viewSettings"]:[...base,"accepted"])||d.type!=="SLICE_ACK"||d.bulkSeq!==pending.seq||
        !revOK(d.revision)||!same(d.revision,pending.revision)||typeof d.accepted!=="boolean")return;
    const p=pending;pending=null;
    if(p.type==="SLICE_VIEW_SETTINGS"){
      if(!d.accepted||!validSliceView(d.viewSettings)||blocked()||live()&&!sameParts(ackedParts,revision.readParts())||!session?.hasCommitted(ackedParts,Number(d.viewSettings.controls.srcVol),(()=>{const i=Number(d.viewSettings.controls.srcField),f=metadata?.data?.fields?.[i];return f&&f.fieldType!=="scalar"&&f.components!==1?i:-1;})()))p.ack.reject(Error("Slice source or Full presentation is not current"));
      else p.ack.resolve({view:{...d.viewSettings,mode:live()?"live":"frozen"},current:sameParts(ackedParts,revision.readParts())});
      processCompute();return;
    }
    if(!d.accepted){p.ack?.reject(Error("Slice transfer rejected"));fail("Slice transfer rejected.");return;}
    p.ack?.resolve();
    if(p.type==="SLICE_DATA"||p.type==="SLICE_METADATA")acked=p.revision;
    if(p.type==="SLICE_METADATA"){ackedParts=metadata.revision;refreshAllowsSync=true;}
    processCompute();
  }
  function poll(){
    if(closed)return;
    if(peer.closed){host.dispose();return;}
    if(!host.ready)return;
    if(!samePage()){host.dispose();return;}
    if(pending){if(performance.now()-pending.start>10000)fail("Slice transfer acknowledgement timed out.");return;}
    if(blocked())return;
    if(live())workerMode?.useMainSource?.();
    const r=revision.readRevision();
    if(workerMode){
      const parts=revision.readParts();
      if(force||live()&&!sameParts(parts,ackedParts)){
        if(computing){invalidateCompute();return;}
        try{
          metadata=workerMode.metadata(parts);
          if(!sameParts(metadata.revision,parts)||!validateSliceMetadata(metadata.data)||!sameParts(parts,revision.readParts()))throw Error("Invalid or changed Slice metadata");
          force=false;send("SLICE_METADATA",r,initialView?{...metadata,viewSettings:initialView}:metadata);initialView=null;
        }catch(e){fail("Slice metadata rejected: "+e.message);}return;
      }
      if(exportPending&&acked&&!computing&&!queuedCompute){exportPending=false;send("SLICE_EXPORT",acked);return;}
      processCompute();return;
    }
    if(exportPending&&acked){exportPending=false;send("SLICE_EXPORT",acked);return;}
    if(!same(r,acked)&&(force||live())){
      try{const data=serialize();if(!validateSliceBulk(data)||!same(r,revision.readRevision()))throw Error("Invalid or changed committed source");
        force=false;send("SLICE_DATA",r,data);}catch(e){fail("Slice source rejected: "+e.message);}return;
    }
    if(force&&same(r,acked)){force=false;send("SLICE_RENDER",r);}
  }
  local.addEventListener("message",receive);timer=local.setInterval(poll,350);
  return {win:peer,requestData,captureView:()=>new Promise((resolve,reject)=>{
    if(!workerMode||closed||pending||computing||queuedCompute||force||blocked()||!samePage()||live()&&!sameParts(ackedParts,revision.readParts())){reject(Error("Slice source changed or Full presentation is busy; refresh or re-provide the frozen source"));return;}
    send("SLICE_VIEW_SETTINGS",acked,null,[],{resolve,reject});
  }),requestExport:()=>{exportPending=true;},close:()=>{host.dispose();if(!peer.closed)peer.close();}};
}
export function startLegacySliceClient({local=window,onData,onRender,onExport,status,onMetadata,onResult,onComputeError,onStream,onViewSettings}){
  const peer=local.opener,origin=local.location.origin,token=local.location.hash.slice(1);
  if(!peer)return null;
  let client,closed=false,lastSeq=0,dataRev=null,queued=[],syncFor=null,computeSeq=0,metadataParts=null;
  const schemas=slicePopoutOperations({setPlane:()=>{},requestSelection:()=>{},requestSource:()=>{}});
  // Legacy axisInfo shares vector references with the top-level plane. Copy only validated value trees.
  const copyTree=x=>Array.isArray(x)?x.map(copyTree):x&&typeof x==="object"?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,copyTree(v)])):x;
  function dispose(){if(closed)return;closed=true;queued=[];local.removeEventListener("message",receive);}
  function pump(){
    if(closed||!queued.length||!dataRev||!client.ready)return;
    const q=queued[0];
    if(q.fresh&&!q.synced){if(!syncFor&&client.sync())syncFor=q;return;}
    if(q.fresh?client.command(q.action,q.args):client.commandAt(q.revision,q.action,q.args))queued.shift();
  }
  client=createPopoutClient({local,peer,origin,kind:"slice",token,onClose:dispose,onAck:a=>{
    if(syncFor){if(a.code==="COMMITTED")syncFor.synced=true;else queued=queued.filter(q=>q!==syncFor);syncFor=null;}
    if(a.code==="STALE_STATE"){queued=queued.filter(q=>q.fresh);status("Slice source changed; waiting for current data.");}
    else if(a.code!=="COMMITTED")status("Slice request rejected: "+a.code);
    pump();
  }});
  function send(message){
    if(message.type==="CLOSED"){client.close();return;}
    const {type:action,...args}=message;
    if(!schemas.has(action))return;
    if(!schemas.get(action).validate(args)){status("Invalid Slice request.");return;}
    // A preview may replace an unsent preview, never retry a sent command.
    if(action==="PLANE_CHANGED"&&queued.at(-1)?.action===action)queued.pop();
    if(queued.length>=32){status("Slice request queue is full.");return;}
    if(!dataRev)return;
    queued.push({revision:{...dataRev},action,args:copyTree(args),fresh:action==="EXPORT_REQUESTED",synced:false});pump();
  }
  function receive(e){
    if(closed||!matching(e,peer,origin,token))return;
    const d=e.data,base=["protocol","kind","token","type","bulkSeq","revision"];
    const payloadTypes=["SLICE_DATA","SLICE_METADATA","SLICE_RESULT","SLICE_COMPUTE_ERROR","SLICE_STREAM"];
    if(d.bulkSeq!==lastSeq+1||!revOK(d.revision)||![...payloadTypes,"SLICE_RENDER","SLICE_EXPORT","SLICE_VIEW_SETTINGS"].includes(d.type)||
       !exact(d,payloadTypes.includes(d.type)?[...base,"payload"]:base))return;
    lastSeq=d.bulkSeq;
    let accepted=false,viewSettings;
    try{
      if(d.type==="SLICE_METADATA"){
        if(typeof onMetadata!=="function"||!(exact(d.payload,["revision","data"])||exact(d.payload,["revision","data","viewSettings"])&&validSliceView(d.payload.viewSettings))||!validateSliceParts(d.payload.revision)||!same(d.revision,revisionCore(d.payload.revision))||!validateSliceMetadata(d.payload.data)||dataRev&&(d.revision.structureId!==dataRev.structureId||d.revision.revision<dataRev.revision||d.revision.stateEpoch<dataRev.stateEpoch))throw Error("Invalid Slice metadata");
        queued=[];dataRev={...d.revision};metadataParts=d.payload.revision;onMetadata(d.payload);accepted=true;
      }else if(d.type==="SLICE_STREAM"){
        if(!metadataParts||!same(d.revision,dataRev)||!exact(d.payload,["generation","chunkSeq","requestId","packet"])||![d.payload.generation,d.payload.chunkSeq,d.payload.requestId].every(posInt)||typeof onStream!=="function")throw Error("Invalid Slice stream envelope");
        onStream(d.payload);accepted=true;
      }else if(d.type==="SLICE_RESULT"||d.type==="SLICE_COMPUTE_ERROR"){
        if(!metadataParts||!same(d.revision,dataRev)||!posInt(d.payload?.generation))throw Error("Invalid Slice result revision");
        if(d.type==="SLICE_RESULT"){
          if(!exact(d.payload,["generation","result","requestId"])||!posInt(d.payload.requestId)||typeof onResult!=="function")throw Error("Invalid Slice result envelope");
          onResult(d.payload);
        }else{
          if(!exact(d.payload,["generation","message"])||typeof d.payload.message!=="string"||d.payload.message.length>1024)throw Error("Invalid Slice error envelope");
          onComputeError?.(d.payload);
        }
        accepted=true;
      }else if(d.type==="SLICE_DATA"){
        if(!validateSliceBulk(d.payload)||dataRev&&(d.revision.structureId!==dataRev.structureId||d.revision.revision<dataRev.revision||d.revision.stateEpoch<dataRev.stateEpoch))throw Error("Invalid bulk snapshot");
        queued=[];dataRev={...d.revision};onData(d.payload);accepted=true;
      }else{
        if(!same(d.revision,dataRev))throw Error("Stale render/export request");
        if(d.type==="SLICE_VIEW_SETTINGS"){viewSettings=onViewSettings?.();if(!validSliceView(viewSettings))throw Error("Finish Full Slice rendering first");}
        else if(d.type==="SLICE_RENDER")onRender();else onExport();
        accepted=true;
      }
    }catch(e){status("Slice snapshot rejected: "+e.message);if(d.type!=="SLICE_VIEW_SETTINGS"){queued=[];dataRev=null;}}
    peer.postMessage({protocol:1,kind:"slice",token,type:"SLICE_ACK",bulkSeq:d.bulkSeq,revision:d.revision,accepted,...(accepted&&d.type==="SLICE_VIEW_SETTINGS"?{viewSettings}:{})},origin);
    if(accepted){pump();if(d.type==="SLICE_METADATA")onRender();}
  }
  local.addEventListener("message",receive);client.start();
  function requestCompute(p){
    if(closed||!metadataParts||!sameParts(p.revision,metadataParts)||!validCompute(p))throw Error("Invalid Slice compute request");
    peer.postMessage({protocol:1,kind:"slice",token,type:"SLICE_COMPUTE",bulkSeq:++computeSeq,revision:revisionCore(p.revision),payload:copyTree(p)},origin);
  }
  function cancelCompute(p){
    if(closed||!metadataParts||!sameParts(p.revision,metadataParts)||!posInt(p.generation))return;
    peer.postMessage({protocol:1,kind:"slice",token,type:"SLICE_CANCEL",bulkSeq:++computeSeq,revision:revisionCore(p.revision),payload:{generation:p.generation}},origin);
  }
  return {send,requestCompute,cancelCompute,close:()=>client.close()};
}

// Internal trusted composition boundary. The old window is not switched until its
// result-presentation adapter is verified. One existing Worker, no new Host.
export function createLegacySliceWorkerSession({data,owner}){
  const worker=new Worker(new URL("../src/compute/slice/worker.js",import.meta.url),{type:"module"});
  let serial=0,pending=null,closed=false,mode=null,committed=null,handle=null;
  const same=(a,b)=>!!a&&!!b&&!a.blocked&&!b.blocked&&["structureId","sourceRevision","selectionRevision","stateEpoch"].every(k=>a[k]===b[k]);
  const current=r=>same(r,owner.readParts());
  function rejectPending(reason){if(pending){const p=pending;pending=null;clearTimeout(p.timer);p.reject(Error(reason));}}
  function dispose(){if(closed)return;closed=true;rejectPending("Slice session closed");worker.onmessage=worker.onerror=worker.onmessageerror=null;worker.terminate();if(handle)data.remove(handle);handle=null;committed=null;}
  worker.onerror=()=>dispose();worker.onmessageerror=()=>dispose();
  worker.onmessage=({data:m})=>{
    if(closed||!pending||m.id!==pending.id)return;
    const p=pending;
    if(p.stream&&m.type==="streamProgress"){clearTimeout(p.timer);p.timer=setTimeout(()=>dispose(),10000);return;}
    if(p.stream&&m.type==="streamChunk"){
      if(m.seq!==p.seq+1||p.inChunk){dispose();return;}
      p.seq=m.seq;p.inChunk=true;clearTimeout(p.timer);p.timer=setTimeout(()=>dispose(),15000);
      Promise.resolve().then(()=>p.onChunk(m.packet,m.seq,p.id)).then(()=>{
        if(pending!==p)return;
        p.inChunk=false;clearTimeout(p.timer);p.timer=setTimeout(()=>dispose(),10000);
        worker.postMessage({type:"streamAck",id:p.id,seq:p.seq});
      },e=>{if(pending===p){rejectPending(e.message);worker.postMessage({type:"cancel",id:++serial});}});
      return;
    }
    pending=null;clearTimeout(p.timer);
    if(m.type!==p.type||p.stream&&m.seq!==p.seq)p.reject(Error(m.error||"Unexpected Slice Worker reply"));else p.resolve(m);
  };
  function exchange(m,type,transfer=[]){
    if(closed||pending)throw Error("Slice session unavailable or busy");
    return new Promise((resolve,reject)=>{
      const id=++serial,timer=setTimeout(()=>dispose(),10000);
      pending={id,timer,type,resolve,reject};
      try{worker.postMessage({...m,id},transfer);}catch(e){rejectPending(e.message);}
    });
  }
  function assertCurrent(r){if(!current(r))throw Error("Stale or blocked Slice owner");}
  async function sync(expected,volumeIndex,fieldIndex=-1){
    if(closed||mode)throw Error("Slice session unavailable or busy");mode="sync";
    try{
      assertCurrent(expected);
      if(committed&&committed.revision.structureId===expected.structureId&&committed.revision.sourceRevision===expected.sourceRevision&&committed.volumeIndex===volumeIndex&&committed.fieldIndex===fieldIndex){
        if(committed.revision.selectionRevision!==expected.selectionRevision){
          const q=owner.readAtoms(expected);
          await exchange({type:"updateSliceAtoms",sourceId:committed.source.id,sourceRevision:committed.source.revision,selectionRevision:expected.selectionRevision,atoms:q.atoms},"atomsUpdated");committed.revision=expected;
        }
        assertCurrent(expected);committed.revision=expected;return {source:committed.source,overlay:committed.overlay,transferredBytes:0};
      }
      const q=owner.prepare(expected,volumeIndex,fieldIndex,{source:committed?.source,overlay:committed?.overlay}),transfer=[];
      if(q.source)transfer.push(q.source.values.buffer);
      if(q.overlay)transfer.push(q.overlay.values.buffer);
      const transferredBytes=transfer.reduce((n,b)=>n+b.byteLength,0);
      let activated=false,prepared=false;
      try{
        const staged=await exchange({type:"prepareSnapshot",source:q.source,overlay:q.overlay,sourceRef:q.sourceRef,overlayRef:q.overlayRef,atoms:q.atoms,selectionRevision:q.selectionRevision,linked:volumeIndex<0},"snapshotPrepared",transfer);prepared=true;
        assertCurrent(expected);
        await exchange({type:"commitLoad",stageId:staged.id},"activated");activated=true;
        assertCurrent(expected);
        await exchange({type:"finalizeLoad",stageId:staged.id},"finalized");prepared=activated=false;
        if(!current(expected)){dispose();throw Error("Slice source changed after finalize");}
        committed={revision:expected,volumeIndex,fieldIndex,source:staged.source,overlay:staged.overlay};
        return {source:committed.source,overlay:committed.overlay,transferredBytes};
      }catch(e){if(!closed&&(prepared||activated))try{await exchange({type:"rollbackLoad"},"rolledBack");}catch(_){dispose();}throw e;}
    }finally{mode=null;}
  }
  async function compute(expected,request,settings={},options={}){
    if(closed||mode||!committed||!same(expected,committed.revision))throw Error("Slice source is not synchronized");
    const frozen=options.frozen===true;
    if(frozen?owner.readParts().blocked:!current(expected))throw Error("Stale or blocked Slice owner");
    if(!validSlicePlane(request.plane)||!["preview","full"].includes(request.quality))throw Error("Invalid legacy Slice request");
    mode="compute";
    try{
      const source=committed.source,overlay=committed.overlay,requestId=serial+1;
      const q={...request,profile:"legacy-slice",sourceId:source.id,sourceRevision:source.revision,selectionRevision:expected.selectionRevision,requestId};delete q.overlayId;delete q.overlayRevision;if(overlay){q.overlayId=overlay.id;q.overlayRevision=overlay.revision;}
      const m=await exchange({type:"slice",request:q,settings,transient:options.transient===true},"slice");
      if(frozen?owner.readParts().blocked:!current(expected))throw Error("Stale or blocked Slice owner");
      const r=m.result,d=r.descriptor,a=r.arrays,n=d.dimensions[0]*d.dimensions[1];
      if(d.source.requestId!==requestId||d.source.sourceId!==source.id||d.source.sourceRevision!==source.revision||d.source.selectionRevision!==expected.selectionRevision||!(a.values instanceof Float64Array)||!(a.mask instanceof Uint8Array)||a.values.length!==n||a.mask.length!==n||a.mask.some((x,i)=>x>1||x&&!Number.isFinite(a.values[i])))throw Error("Invalid or stale Slice result");
      const bytes=Object.values(a).reduce((sum,v)=>sum+v.byteLength,0);
      if(bytes>MAX_BYTES)throw Error("Slice result byte budget exceeded");
      // The displayed Canvas is the previous committed presentation. Release
      // the old numerical handle before putting its replacement, not after.
      if(handle)data.remove(handle);handle=null;
      const putStart=performance.now();handle=data.put(d,a);const putMs=performance.now()-putStart;
      // DataStore.put has already made its own copy; return the independent
      // Worker-owned packet without a second DataStore.read copy.
      return {handle,result:r,timing:{...m.timing,putMs,readMs:0,resultBytes:handle.byteLength}};
    }finally{mode=null;}
  }
  async function stream(expected,request,settings,{frozen=false,onChunk}={}){
    if(closed||mode||!committed||!same(expected,committed.revision)||typeof onChunk!=="function")throw Error("Slice stream source is not synchronized");
    if(frozen?owner.readParts().blocked:!current(expected))throw Error("Stale or blocked Slice owner");
    if(!validSlicePlane(request.plane))throw Error("Invalid legacy Slice plane");
    mode="stream";
    try{
      const source=committed.source,overlay=committed.overlay,requestId=++serial;
      const q={...request,profile:"legacy-slice",sourceId:source.id,sourceRevision:source.revision,selectionRevision:expected.selectionRevision,requestId};delete q.overlayId;delete q.overlayRevision;if(overlay){q.overlayId=overlay.id;q.overlayRevision=overlay.revision;}
      if(handle)data.remove(handle);handle=null;
      await new Promise((resolve,reject)=>{
        const consume=async(packet,seq,id)=>{
          if(frozen?owner.readParts().blocked:!current(expected))throw Error("Stale or blocked Slice owner");
          if(!packet||!["header","raster","contour","contourLevelEnd","glyph","complete"].includes(packet.kind))throw Error("Invalid Slice stream packet");
          let h=null;
          try{
            if(packet.values!==undefined){
              if(!(packet.values instanceof Float32Array||packet.values instanceof Float64Array)||packet.values.byteLength>8*8192*8)throw Error("Invalid Slice stream tile");
              h=data.put({kind:packet.kind,requestId:id,seq},{values:packet.values});
            }
            await onChunk(packet,seq,id);
          }finally{if(h)data.remove(h);}
        };
        pending={id:requestId,type:"streamDone",timer:setTimeout(()=>dispose(),10000),resolve,reject,stream:true,seq:0,inChunk:false,onChunk:consume};
        try{worker.postMessage({type:"sliceStream",id:requestId,request:q,settings});}catch(e){rejectPending(e.message);}
      });
    }finally{mode=null;}
  }
  function cancel(){if(closed||!["compute","stream"].includes(mode))return false;rejectPending("Slice canceled");worker.postMessage({type:"cancel",id:++serial});return true;}
  function hasCommitted(expected,volumeIndex,fieldIndex){return !!committed&&same(expected,committed.revision)&&volumeIndex===committed.volumeIndex&&fieldIndex===committed.fieldIndex;}
  return Object.freeze({sync,compute,stream,hasCommitted,cancel,dispose,diagnostics:()=>({closed,busy:!!mode,source:committed?.source.id||null,resultBytes:handle?.byteLength||0})});
}

// Decode only a completed, matching Worker result. The legacy presentation keeps
// its Float32 top-down raster, exact pixel anchors and one stroke per contour level.
export function legacySlicePresentation(result,expected){
  const d=result?.descriptor,a=result?.arrays,q=d?.source;
  if(!q||q.profile!=="legacy-slice"||!expected||!["preview","full"].includes(expected.quality)||
     !posInt(expected.requestId)||!["sourceId","sourceRevision","selectionRevision","quality","requestId","maxPx","overlayId","overlayRevision","atomTolerance"].every(k=>q[k]===expected[k])||
     JSON.stringify(q.planeDefinition)!==JSON.stringify(expected.plane)||
     q.glyphStride!==expected.glyphStride||q.glyphComponent!==expected.glyphComponent||q.showGlyphs!==expected.showGlyphs)throw Error("Stale or mismatched Slice presentation result");
  const [w,h]=d.dimensions||[],n=w*h;
  if(!validSlicePlane(expected.plane)||!posInt(expected.maxPx)||!posInt(expected.glyphStride))throw Error("Invalid Slice presentation request");
  const p=expected.plane,aspect=Math.max(1e-12,p.uMax-p.uMin)/Math.max(1e-12,p.vMax-p.vMin),minSide=expected.quality==="preview"?16:96;
  const expectedW=aspect>=1?expected.maxPx:Math.max(minSide,Math.round(expected.maxPx*aspect)),expectedH=aspect>=1?Math.max(minSide,Math.round(expected.maxPx/aspect)):expected.maxPx;
  if(w!==expectedW||h!==expectedH)throw Error("Mismatched Slice raster dimensions");
  if(!posInt(w)||!posInt(h)||!Number.isSafeInteger(n)||n*9>MAX_BYTES||
     !(a?.values instanceof Float64Array)||!(a.mask instanceof Uint8Array)||a.values.length!==n||a.mask.length!==n||
     !Array.isArray(q.legacyRange)||q.legacyRange.length!==2||!q.legacyRange.every(Number.isFinite))throw Error("Invalid Slice raster");
  const values=new Float32Array(n);let valid=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const k=(h-1-y)*w+x,v=a.values[k],m=a.mask[k];
    if(m!==0&&m!==1||m&&!Number.isFinite(v)||m&&Math.fround(v)!==v)throw Error("Invalid legacy Slice sample");
    values[y*w+x]=m?v:NaN;valid+=m;
  }
  if(valid!==d.statistics?.validCount)throw Error("Slice mask count mismatch");
  const rows=[];
  const expectedGlyphs=expected.quality==="full"&&expected.showGlyphs&&expected.overlayId?Math.floor((w-1)/expected.glyphStride)*Math.floor((h-1)/expected.glyphStride):0;
  if(!Array.isArray(d.glyphs)||d.glyphs.length>20000||d.glyphs.length!==expectedGlyphs)throw Error("Invalid Slice glyph count");
  for(const g of d.glyphs){
    if(!Number.isSafeInteger(g.pixelX)||!Number.isSafeInteger(g.pixelY)||g.pixelX<0||g.pixelY<0||g.pixelX>=w||g.pixelY>=h||!Number.isFinite(g.colorValue))throw Error("Invalid legacy glyph anchor");
    const row={x:g.pixelX,y:g.pixelY,sc:g.colorValue,tensor:g.kind==="tensor"};
    if(g.kind==="vector"&&vec(g.cartesian))row.vec=g.cartesian.slice();
    else if(g.kind==="tensor"&&[g.l1,g.l2].every(Number.isFinite)&&[g.v1,g.v2].every(v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)))row.eg={l1:g.l1,l2:g.l2,v1:g.v1.slice(),v2:g.v2.slice()};
    else throw Error("Invalid legacy glyph value");
    rows.push(row);
  }
  let contours=null;
  if(a.contours!==undefined||a.contourOffsets!==undefined){
    const packed=a.contours,offsets=a.contourOffsets,levels=d.precomputedLevels;
    if(q.contourSpace!=="raster-top-down"||!(packed instanceof Float64Array)||packed.length%4||packed.length>2000000||!packed.every(Number.isFinite)||!(offsets instanceof Uint32Array)||!Array.isArray(levels)||levels.length>120||!levels.every(Number.isFinite)||offsets.length!==levels.length+1||offsets[0]!==0||offsets.at(-1)!==packed.length/4||offsets.some((v,i)=>i&&v<offsets[i-1])||!Array.isArray(q.legacyContourRange)||q.legacyContourRange.length!==2||!q.legacyContourRange.every(Number.isFinite))throw Error("Invalid legacy contour packet");
    contours={packed,offsets,levels,range:q.legacyContourRange.slice()};
  }
  return {w,h,values,valid,range:q.legacyRange.slice(),rows,contours};
}
export {mountLinkedSliceControls,openLinkedSlice} from "./live-slice-link.js";
