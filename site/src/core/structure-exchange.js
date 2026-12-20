// SPDX-License-Identifier: MPL-2.0
// Scientific snapshot adapter for the existing committed viewer state. No DOM or owner.
import {describeFormats,writeStructure} from './structure-io.js';

const copy=structuredClone;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const unknown=()=>[null,null,null];
const note=(code,message)=>({code,message});

/** Retain only source metadata, never the original file or a second atomic model. */
export function structureSourceRecord(structure,geometry){
  const {formatId,name,sourceCoordinate,sourceUnit,sourceCellUnit,sourceFrame,externalId,template}=structure.provenance;
  return copy({hasCell:!!structure.cell,pbc:structure.pbc,viewerCell:geometry.cell,viewerOrigin:geometry.origin,
    sourceRecord:{formatId,name,sourceCoordinate,sourceUnit,...(sourceCellUnit?{sourceCellUnit}:{}),...(sourceFrame?{sourceFrame}:{}),...(externalId?{externalId}:{}),...(template!==undefined?{template}:{})}});
}

/** Capture the current base atoms; source provenance describes the import, not a new calculation. */
export function captureStructure({atoms,cell,origin,keys,source=null,revision=null}){
  if(!Array.isArray(atoms)||atoms.length!==keys.length)throw Error('Invalid committed structure snapshot');
  const associated=!!source&&same(cell,source.viewerCell)&&same(origin,source.viewerOrigin);
  const cellStatus=associated?(source.hasCell?'source-cell':'source-no-cell'):'viewer-cell-unverified';
  const warnings=[];
  if(!associated)warnings.push(note('viewer-cell-unverified','The current viewer cell is not verified as a scientific lattice. Explicitly select it and specify periodicity for periodic export.'));
  if(source)warnings.push(note('source-record-only','Source provenance describes the originally imported record, not convergence or properties of the current edited geometry.'));
  const species=new Map(),rows=atoms.map((a,i)=>{
    const e=a.symbol,io=a.ioSpecies?.element===e?a.ioSpecies:null,openmx=a.openmxElement===e&&a.openmxSpecies;
    const sp=io?copy(io):openmx?{id:'openmx:'+a.openmxSpecies,element:e,label:a.openmxSpecies,formatId:'openmx'}:{id:'element:'+e,element:e,label:e};
    if(a.ioSpecies&&!io)warnings.push(note('stale-species','Species metadata from a changed element was not reused.'));
    species.set(sp.id,sp);
    const properties={};
    if(a.ioConstraint)properties.constraint=copy(a.ioConstraint);
    if(openmx&&Array.isArray(a.openmxInitialSpin))properties.initialSpin={value:a.openmxInitialSpin.slice(),scope:'atom',shape:'vector',unit:'electron population difference',basis:'cartesian',status:'initial',source:'openmx'};
    const row={atomId:keys[i],element:e,speciesId:sp.id,position:a.position.slice()};
    for(const k of ['occupancy','label','disorderGroup','disorderAssembly'])if(a[k]!==undefined)row[k]=a[k];
    if(Object.keys(properties).length)row.properties=properties;
    return row;
  });
  const structure={schemaVersion:1,atoms:rows,cell:cellStatus==='source-cell'?copy(cell):null,origin:cellStatus==='source-cell'?origin.slice():[0,0,0],pbc:associated?source.pbc.slice():unknown(),species:[...species.values()],
    provenance:{formatId:'viewer',sourceCoordinate:'cartesian',sourceUnit:'angstrom',...(source?{sourceRecord:copy(source.sourceRecord)}:{})},
    ...(revision?{structureId:revision.structureId,revision:revision.revision,stateEpoch:revision.stateEpoch}:{})};
  return {structure,viewerCell:copy(cell),viewerOrigin:origin.slice(),cellStatus,warnings:[...new Map(warnings.map(x=>[x.code,x])).values()]};
}

export function inspectStructure(snapshot,{offset=0,limit=0}={}){
  const {atoms,...metadata}=snapshot.structure,counts=new Map();
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<0||limit>256)throw Error('Invalid structure page');
  for(const a of atoms)counts.set(a.element,(counts.get(a.element)??0)+1);
  return {...snapshot,structure:metadata,atomCount:atoms.length,siteElementCounts:Object.fromEntries(counts),offset,limit,sites:atoms.slice(offset,offset+limit).map((a,i)=>({...a,baseIndex:offset+i}))};
}
export function listStructureFormats(){
  return {schemaVersion:1,coordinateUnit:'angstrom',formats:describeFormats(),limits:{commandTextCharacters:262144,localCalculationOutputBytes:268435456,localOtherStructureBytes:4194304,localBatchBytes:536870912,filesPerLoad:4,displayAtoms:2000},externalExchange:'Local OPTIMADE structure resources; no automatic provider request'};
}

/** Export uses the same scientific snapshot and existing production format writers. */
export function exportStructureSnapshot(context,formatId,{pbc,useViewerCell=false,coordinateUnit,cellUnit}={}){
  const current=captureStructure(context),s=current.structure;
  if(pbc!==undefined&&(!Array.isArray(pbc)||pbc.length!==3||pbc.some(x=>typeof x!=='boolean')))throw Error('Specify three boolean PBC flags');
  if(useViewerCell&&current.cellStatus!=='source-cell'){
    if(!pbc)throw Error('Explicit PBC flags are required when adopting an unverified viewer cell');
    current.warnings.push(note('explicit-viewer-cell','The viewer cell was explicitly adopted by the caller.'));
  }
  const cell=useViewerCell?current.viewerCell:s.cell,origin=useViewerCell?current.viewerOrigin:s.origin,periodicity=pbc??s.pbc;
  if(['cif','openmx','vasp','qe'].includes(formatId)&&(!cell||periodicity.some(x=>x!==true)))throw Error('This export requires a scientific cell and explicitly periodic boundaries in all three directions');
  if(!cell&&periodicity.some(x=>x===true))throw Error('Periodic export requires a cell');
  const warnings=current.warnings.slice();
  if(pbc&&pbc.some((x,i)=>x!==s.pbc[i]))warnings.push(note('explicit-pbc','Periodicity was explicitly supplied for this export.'));
  const input={...s,cell,origin,pbc:periodicity};
  const result=writeStructure(input,formatId,{...(coordinateUnit?{coordinateUnit}:{}),...(cellUnit?{cellUnit}:{}),pbc:periodicity});
  return {...result,warnings:[...warnings,...result.warnings]};
}
