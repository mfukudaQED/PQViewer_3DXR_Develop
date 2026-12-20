// Scientific metadata only; the 3D array stays in the existing slice worker.
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const copy=x=>structuredClone(x);
export function structureFromField(field){
 if(!field?.id||!Number.isSafeInteger(field.revision)||field.coordinateUnit!=="Å"||!vec(field.origin)||!Array.isArray(field.grid)||field.grid.length!==3||!field.grid.every(vec)||!Array.isArray(field.dimensions)||field.dimensions.length!==3||!field.dimensions.every(n=>Number.isSafeInteger(n)&&n>=2)||!Array.isArray(field.atoms))throw Error("Invalid field metadata");
 const seen=new Set(),atoms=field.atoms.map(a=>{if(typeof a.id!=="string"||seen.has(a.id)||!vec(a.position)||typeof a.symbol!=="string")throw Error("Invalid atom identity");seen.add(a.id);return {id:a.id,symbol:a.symbol,position:a.position.slice(),image:[0,0,0]};});
 return {id:field.stableStructureId||field.id+":structure",revision:field.revision,sourceId:field.id,sourceRevision:field.revision,unit:"Å",origin:field.origin.slice(),grid:copy(field.grid),dimensions:field.dimensions.slice(),displayCell:field.grid.map((g,i)=>g.map(x=>x*(field.dimensions[i]-1))),cell:null,periodic:null,atoms,provenance:copy(field.provenance)};
}
export function planePacket(structure,descriptor){
 const s=descriptor?.source,p=s?.plane;if(!structure||!s||s.sourceId!==structure.sourceId||s.sourceRevision!==structure.sourceRevision)return null;
 if(!p||![p.origin,p.normal,p.displayU,p.displayV].every(vec)||!Array.isArray(p.extent)||p.extent.length!==4||!p.extent.every(Number.isFinite))throw Error("Invalid linked plane");
 const [a,b,c,d]=p.extent,world=(u,v)=>p.origin.map((x,i)=>x+u*p.displayU[i]+v*p.displayV[i]);
 return {kind:"SlicePlane",sourceId:s.sourceId,sourceRevision:s.sourceRevision,requestId:s.requestId,quality:s.quality,unit:"Å",normal:p.normal.slice(),vertices:[world(a,c),world(b,c),world(b,d),world(a,d)]};
}
export function selectionFor(structure,ids){
 if(!structure||!Array.isArray(ids)||ids.some(x=>typeof x!=="string"))throw Error("Invalid selection");
 const allowed=new Set(structure.atoms.map(a=>a.id)),unique=[...new Set(ids)];
 if(unique.some(id=>!allowed.has(id)))throw Error("Selection belongs to another structure");
 return unique;
}
export function registerWorkspace(commands){
 const obj=properties=>({type:"object",properties,required:Object.keys(properties),additionalProperties:false});
 commands.register({id:"workspace.bindField",effect:"scene-write",inputSchema:obj({field:{type:"object"}})},({field},{state})=>{
  const structure=structureFromField(field);
  const {workspace,...rest}=state;
  return {state:{...rest,workspace:{structure,selected:[],origin:"source",transaction:1}}};
 });
 commands.register({id:"workspace.selectAtoms",effect:"scene-write",inputSchema:obj({structureId:{type:"string"},structureRevision:{type:"integer"},ids:{type:"array",items:{type:"string"},maxItems:20000},origin:{type:"string",enum:["3d","2d","clear"]}})},(args,{state})=>{
  const w=state.workspace;
  if(!w||w.structure.id!==args.structureId||w.structure.revision!==args.structureRevision)throw Error("Stale structure selection");
  const selected=selectionFor(w.structure,args.ids);
  if(JSON.stringify(selected)===JSON.stringify(w.selected))return {result:{unchanged:true}};
  return {state:{...state,workspace:{...w,selected,origin:args.origin,transaction:w.transaction+1}}};
 });
 commands.register({id:"workspace.clear",effect:"scene-write",inputSchema:obj({})},(_,{state})=>{const {workspace,...rest}=state;return workspace?{state:rest}:{result:{unchanged:true}};});
}
