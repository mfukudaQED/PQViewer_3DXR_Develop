// SPDX-License-Identifier: MPL-2.0
// Exact, bounded reads of committed Viewer grids. Never transfer the owner buffer.
export function createPluginFieldAccess({getState,readRevision,sourceStamp,canRead}){
 const MAX_VALUES=262144;
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const stamp=()=>({revision:readRevision(),source:sourceStamp()});
 function rows(){if(!canRead())throw Error("Scientific source is busy");const s=getState();return {cube:s.volumes||[],field:s.fields||[]};}
 function describeOne(kind,index,f,revision){
  const components=kind==="cube"?1:f.components;
  if(!Number.isSafeInteger(components)||components<1||!ArrayBuffer.isView(f.values)||f.values.length!==f.nx*f.ny*f.nz*components)throw Error("Unsupported grid layout");
  return {kind:"FieldGrid",handle:{kind:"field",sourceKind:kind,index,revision},name:String(f.name||""),dimensions:[f.nx,f.ny,f.nz],origin:Array.from(f.origin),grid:(f.gridVectors||f.grid).map(v=>Array.from(v.v||v)),coordinateUnit:kind==="cube"?"angstrom":f.coordinateUnit||"unknown",unit:kind==="cube"?f.metadata?.valueUnit||"unknown":f.valueUnit||"unknown",basis:"Cartesian",fieldType:kind==="cube"?"scalar":f.fieldType,components,componentOrder:components===1?["scalar"]:components===3?["x","y","z"]:components===9?["xx","xy","xz","yx","yy","yz","zx","zy","zz"]:[],nodeOrder:"i,j,k (k fastest), components interleaved",valueCount:f.values.length};
 }
 function describe(){const revision=stamp(),r=rows();return Object.entries(r).flatMap(([kind,list])=>list.map((f,index)=>describeOne(kind,index,f,revision)));}
 function read(handle,range){
  if(handle?.kind!=="field"||!["cube","field"].includes(handle.sourceKind)||!Number.isSafeInteger(handle.index)||handle.index<0||!same(handle.revision,stamp()))throw Error("Stale or invalid field handle");
  const f=rows()[handle.sourceKind][handle.index];if(!f)throw Error("Field unavailable");
  const offset=range?.offset,count=range?.count;
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(count)||count<1||count>MAX_VALUES||offset+count>f.values.length)throw Error("Invalid field value range");
  return {offset,values:f.values.slice(offset,offset+count),revision:handle.revision};
 }
 return {describe,read,revision:stamp};
}
