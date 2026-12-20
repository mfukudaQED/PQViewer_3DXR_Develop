import {validateJSONTree} from "../../core/input-validation.js";
import {gridInverse,LEGACY_SLICE_PROFILE} from "./sampling.js";
import {parseCubeVolume,parseFieldCube} from "../../compat/legacy-readers.js";
export const MAX_SOURCE_BYTES=64*1024*1024, MAX_FILE_BYTES=32*1024*1024;
const nums=s=>String(s??"").trim().split(/\s+/).filter(Boolean).map(x=>Number(x.replace(/[dD]([+-]?\d+)$/,"e$1")));
const ints=x=>Number.isSafeInteger(x);
export function readSource(text,name="source",sourceId="source-1",maxBytes=MAX_SOURCE_BYTES){
 if(typeof text!=="string"||text.length>MAX_FILE_BYTES)throw Error("Source text budget exceeded");
 text=text.replace(/\r\n?/g,"\n");
 const raw=text.split("\n"),field=raw[0]?.trim()==="PQViewer FieldCube v1";
 const meta=field?validateJSONTree(JSON.parse(raw[1])):{}, h=nums(raw[2]),rows=raw.slice(3,6).map(nums);
 if(h.length<4||!h.every(Number.isFinite)||!ints(h[0])||rows.length!==3||rows.some(r=>r.length!==4||!r.every(Number.isFinite)||!ints(r[0])||!r[0]))throw Error("Invalid source header");
 const nat=Math.abs(h[0]),dims=rows.map(r=>Math.abs(r[0])),n=dims.reduce((a,b)=>a*b,1);
 if(nat>20000||!Number.isSafeInteger(n)||dims.some(x=>x<2))throw Error("Unsupported atom/grid dimensions");
 const comp=field?Number(meta.components):1;
 if(![1,3,6,9].includes(comp)||n*Math.max(comp,comp===6?9:comp)*8>Math.min(MAX_SOURCE_BYTES,maxBytes))throw Error("Source byte budget exceeded; no thinning");
 if(!field&&(h[0]<0||h.length>4&&h[4]!==1||rows.some(r=>Math.sign(r[0])!==Math.sign(rows[0][0]))))throw Error("Multi-orbital or mixed-unit Cube unsupported in this adapter");
 for(let i=0;i<nat;i++){const a=nums(raw[6+i]);if(a.length!==(field&&a.length===4?4:5)||!a.every(Number.isFinite)||!ints(a[0])||a[0]<0||a[0]>118)throw Error("Invalid atom row");}
 const tokens=nums(raw.slice(6+nat).join(" "));if(tokens.length!==n*comp||!tokens.every(Number.isFinite))throw Error("Source value count or finite-value error");
 // Normalize Fortran D exponents for the legacy reader.
 text=text.replace(/([0-9.])[dD]([+-]?\d+)(?=\s|$)/g,"$1E$2");
 const s=field?parseFieldCube(text,name):parseCubeVolume(text,name);
 const coord=field?String(meta.coordinateUnit||"").toLowerCase():"angstrom";
 if(!["angstrom","ångström","å","bohr","a.u."].includes(coord))throw Error("Explicit supported coordinateUnit required");
 const f=coord==="bohr"||coord==="a.u."?.529177210903:1;
 const scale=v=>v.map(x=>x*f);
 const grid=(s.gridVectors||s.grid.map(x=>x.v)).map(scale),origin=scale(s.origin);
 gridInverse({grid,origin});if(!origin.every(Number.isFinite))throw Error("Invalid source origin");
 if(!s.values.every(Number.isFinite))throw Error("Non-finite canonical source values");
 const atoms=s.atoms.map((a,i)=>({id:sourceId+":atom:"+i,symbol:a.symbol,position:scale(a.position),image:[0,0,0]}));
 return {id:sourceId,revision:1,name:s.name,kind:s.kind,dimensions:dims,origin,grid,atoms,values:s.values,components:s.components||1,fieldType:s.fieldType||"scalar",unit:field?String(meta.valueUnit||"unknown"):"unknown",coordinateUnit:"Å",originalCoordinateUnit:field?meta.coordinateUnit:(rows[0][0]<0?"angstrom":"bohr"),originalBasis:s.originalBasis||"cartesian",componentOrder:s.componentOrder||"",metadata:s.metadata||{},provenance:{reader:"legacy L22–137",sourceName:name,precision:"Float64",boundary:"mask",layout:"ijk-kfastest-components"}};
}
export function describeSource(s){const {values,...meta}=s;return {...meta,byteLength:values.byteLength};}

// Existing Main has already applied its coordinate and thinning conventions.
// Validate a transferred, selected source without reparsing, conversion or a second copy.
const legacyVec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const legacyShape=v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isSafeInteger(n)&&n>0);
const legacyId=v=>typeof v==="string"&&v.length>0&&v.length<=256&&/^[a-zA-Z0-9_.:-]+$/.test(v);
const rev=v=>Number.isSafeInteger(v)&&v>=0;
export function validateLegacySliceAtoms(atoms){
 if(!Array.isArray(atoms)||atoms.length>2000||atoms.some((a,i)=>!a||!legacyId(a.id)||typeof a.symbol!=="string"||!a.symbol.length||a.symbol.length>3||!legacyVec(a.position)||a.index!==i+1||typeof a.selected!=="boolean")||new Set(atoms.map(a=>a.id)).size!==atoms.length)throw Error("Invalid legacy Slice atoms");
 return atoms.map(a=>({id:a.id,symbol:a.symbol,position:a.position.slice(),index:a.index,selected:a.selected}));
}
export function acceptLegacySliceSnapshot(s,maxBytes=MAX_SOURCE_BYTES){
 if(!s||s.profile!==LEGACY_SLICE_PROFILE||!legacyId(s.id)||!rev(s.revision)||typeof s.name!=="string"||s.name.length>4096||!legacyShape(s.dimensions)||!legacyShape(s.sourceShape)||!Number.isSafeInteger(s.sliceStride)||s.sliceStride<1||s.thinned!==(s.sliceStride>1)||!s.sourceShape.every((n,i)=>Math.ceil(n/s.sliceStride)===s.dimensions[i]))throw Error("Invalid legacy snapshot metadata");
 const n=s.dimensions.reduce((a,b)=>a*b,1),total=s.sourceShape.reduce((a,b)=>a*b,1);
 const expectedStride=total<=1200000?1:Math.max(2,Math.ceil(Math.cbrt(total/1200000)));
 if(!Number.isSafeInteger(n)||!Number.isSafeInteger(total)||n>1200000||s.sliceStride!==expectedStride||!({scalar:[1],vector:[3],tensor:[9]}[s.fieldType]||[]).includes(s.components))throw Error("Invalid legacy grid or components");
 if(!legacyVec(s.origin)||!(s.grid===null||Array.isArray(s.grid)&&s.grid.length===3&&s.grid.every(legacyVec))||!(s.cell===null||Array.isArray(s.cell)&&s.cell.length===3&&s.cell.every(legacyVec)))throw Error("Invalid legacy grid vectors");
 if(!(s.values instanceof Float32Array)||!(s.values.buffer instanceof ArrayBuffer)||s.values.byteOffset!==0||s.values.byteLength!==s.values.buffer.byteLength||s.values.length!==n*s.components||s.values.byteLength>maxBytes||!s.values.every(Number.isFinite))throw Error("Invalid legacy snapshot values or byte budget");
 const atoms=validateLegacySliceAtoms(s.atoms);
 if(!rev(s.selectionRevision))throw Error("Invalid selection revision");
 if(typeof s.unit!=="string"||s.unit.length>80||s.declaredCoordinateUnit!==undefined&&(typeof s.declaredCoordinateUnit!=="string"||s.declaredCoordinateUnit.length>80))throw Error("Invalid legacy unit metadata");
 return {id:s.id,revision:s.revision,profile:LEGACY_SLICE_PROFILE,name:s.name,kind:"legacy-snapshot",dimensions:s.dimensions.slice(),sourceShape:s.sourceShape.slice(),sliceStride:s.sliceStride,thinned:s.thinned,origin:s.origin.slice(),grid:s.grid===null?[[1,0,0],[0,1,0],[0,0,1]]:s.grid.map(v=>v.slice()),cell:s.cell?.map(v=>v.slice())??null,atoms,selectionRevision:s.selectionRevision,values:s.values,components:s.components,fieldType:s.fieldType,unit:s.unit,coordinateUnit:"Å",originalCoordinateUnit:s.declaredCoordinateUnit??"unknown",metadata:{},provenance:{reader:"committed Main snapshot",precision:"Float32",boundary:"legacy",layout:"ijk-kfastest-components",gridKnown:s.grid!==null}};
}
