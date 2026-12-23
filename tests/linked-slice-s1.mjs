// SPDX-License-Identifier: MPL-2.0
import assert from 'node:assert/strict';
import { linkedAxisScale, linkedPhysicalPlane, selectedPlanePoints } from '../site/viewer3d/live-slice-link.js';

let count = 0;
for (const grid of [
  [[.5,0,0],[0,.4,0],[0,0,.3]],
  [[.5,0,0],[.2,.4,0],[.1,.2,.3]]
]) {
  const meta = {nx:5,ny:8,nz:11,origin:[.2,-.3,1],grid};
  for (const axis of ['x','y','z']) {
    const position = .37;
    const ref = linkedPhysicalPlane(meta,{mode:'axis',axis,position,positionUnit:'fractional'});
    for (const positionUnit of ['grid','angstrom']) {
      const p = position*linkedAxisScale(meta,axis,positionUnit);
      const result = linkedPhysicalPlane(meta,{mode:'axis',axis,position:p,positionUnit});
      for (const [i,x] of result.p0.entries()) assert.ok(Math.abs(x-ref.p0[i]) < 1e-12);
      count++;
    }
  }
}
const atoms=[{id:'b',position:[1,0,0]},{id:'a',position:[0,0,0]},{id:'c',position:[0,1,0]}];
assert.deepEqual(selectedPlanePoints(atoms,3),atoms.map(a=>a.position)); count++;
assert.deepEqual(selectedPlanePoints(atoms.slice(0,1),1),[[1,0,0]]); count++;
assert.deepEqual(selectedPlanePoints(atoms.slice(0,2),2),[[1,0,0],[0,0,0]]); count++;
assert.throws(()=>selectedPlanePoints(atoms,2)); count++;
assert.throws(()=>selectedPlanePoints([atoms[0],atoms[0]],2)); count++;
assert.throws(()=>selectedPlanePoints([...atoms.slice(0,2),{id:'d',position:[-1,0,0]}],3)); count++;
console.log('Linked Slice S1: '+count+' plane and selection cases passed');

// Protocol-level test with a mock peer and worker: no browser or science data.
const {openLinkedSlice}=await import('../site/viewer3d/live-slice-link.js');
const meta={name:'scalar',nx:4,ny:4,nz:4,origin:[0,0,0],grid:[[1,0,0],[0,1,0],[0,0,1]]};
let revision={structureId:'a',sourceRevision:1,selectionRevision:1,stateEpoch:1};
let controls={url:'https://example.test/map/index.html',definition:{mode:'axis',axis:'z',position:.5},fieldPrimary:false,atomTolerance:.75,fullPx:512,glyphStride:8,showPlane3D:true,planeStyle:{},previewPx:96,delay:180};
let listener,peer;
const messages=[],syncs=[],computes=[];
const local={location:new URL('https://example.test/3d/index.html'),open:href=>peer={closed:false,location:new URL(href),postMessage:d=>messages.push(d),focus(){},close(){this.closed=true;}},addEventListener:(_,fn)=>listener=fn,removeEventListener(){}};
const worker={cancel(){},sync:async r=>syncs.push(r.sourceRevision),compute:async(r,req,settings,opts)=>{
  computes.push({revision:r.sourceRevision,frozen:opts.frozen,position:req.plane.p0[2]});
  return {result:{arrays:{values:new Float64Array([1]),mask:new Uint8Array([1])}}};
}};
const link=openLinkedSlice({local,start:async()=>worker,stop:()=>{},readParts:()=>revision,readMetadata:()=>({data:{volumes:[meta],fields:[]}}),readControls:()=>controls,readSelection:()=>({volumeIndex:0,fieldIndex:-1}),setPlane(){},status(){},onClose(){}});
function receive(type,payload={}){
  listener({source:peer,origin:local.location.origin,data:{protocol:'pqviewer-live-slice-v1',token:peer.location.hash.slice(10),type,...payload}});
}
async function flush(){for(let i=0;i<20;i++)await Promise.resolve();}
function ack(){const m=messages.filter(x=>x.type==='RESULT').at(-1);assert.ok(m);receive('ACK',{generation:m.generation,accepted:true});}
try {
  receive('READY');await flush();ack();
  assert.equal(link.setFrozen(true),true);
  revision={...revision,sourceRevision:2};
  await new Promise(resolve=>setTimeout(resolve,300));
  assert.deepEqual(syncs,[1]);
  controls={...controls,definition:{mode:'axis',axis:'z',position:.75}};
  link.request();await flush();ack();
  assert.deepEqual(syncs,[1]);
  assert.deepEqual(computes.at(-1),{revision:1,frozen:true,position:2.25});
  link.setFrozen(false);await flush();ack();
  assert.deepEqual(syncs,[1,2]);
  assert.deepEqual(computes.at(-1),{revision:2,frozen:false,position:2.25});
  console.log('Linked Slice S1: mock Frozen -> Live protocol passed');
}finally{link.close();}
