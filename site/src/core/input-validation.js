// Bounded validation before legacy readers. No scientific parser replacement.
export function validateJSONTree(root,maxNodes=200000){
 let count=0;const walk=(x,depth)=>{if(++count>maxNodes||depth>32)throw Error("JSON complexity budget exceeded");if(typeof x==="number"&&!Number.isFinite(x))throw Error("Non-finite JSON number");if(x&&typeof x==="object"){for(const [k,v] of Object.entries(x)){if(["__proto__","constructor","prototype"].includes(k))throw Error("Forbidden JSON key");walk(v,depth+1);}}};walk(root,0);return root;
}
export async function readHashedFile(file,max){
 if(!(file instanceof Blob)||file.size>max)throw Error("File input budget exceeded");
 const bytes=await file.arrayBuffer(),sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
 return {text:new TextDecoder("utf-8",{fatal:true}).decode(bytes),sha256};
}
export function validateCell(cell){if(!Array.isArray(cell)||cell.length!==3||cell.some(v=>!Array.isArray(v)||v.length!==3||v.some(x=>!Number.isFinite(x)||Math.abs(x)>1e5)))throw Error("Invalid cell");
 const [a,b,c]=cell,d=a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]),scale=Math.hypot(...a)*Math.hypot(...b)*Math.hypot(...c);if(!Number.isFinite(d)||!scale||Math.abs(d)/scale<1e-10)throw Error("Degenerate cell");return cell;
}
export function preflightCIF(text,parse,opsFor,cellFor,maxAtoms=2000,replicas=1){
 const {scalars,loops}=parse(text);const ops=opsFor(loops);
 if(!Array.isArray(ops)||ops.length>192)throw Error("CIF symmetry operation budget exceeded");
 let frac=0,cart=0;
 for(const l of loops){const t=l.tags.map(x=>x.toLowerCase()),n=t.length;if(!n||l.vals.length%n)throw Error("Malformed CIF loop");const f=["x","y","z"].map(x=>t.indexOf("_atom_site_fract_"+x)),c=["x","y","z"].map(x=>t.indexOf("_atom_site_cartn_"+x)),idx=f.every(x=>x>=0)?f:c.every(x=>x>=0)?c:null;if(!idx)continue;
 const isym=t.indexOf("_atom_site_type_symbol"),il=t.indexOf("_atom_site_label"),id=t.indexOf("_atom_site_disorder_group");
 for(let i=0;i<l.vals.length;i+=n){if(idx.some(j=>!Number.isFinite(Number(String(l.vals[i+j]).replace(/\(\d+\)$/,"")))))throw Error("Invalid CIF coordinate");for(const j of [isym,il,id])if(j>=0&&["__proto__","constructor","prototype"].includes(l.vals[i+j]))throw Error("Forbidden CIF label");}
 if(idx===f)frac+=l.vals.length/n;else cart+=l.vals.length/n;
 }
 const count=frac?frac*ops.length:cart;if(!count||count*replicas>maxAtoms)throw Error("CIF expansion budget exceeded before expansion");
 if(frac){const p=["length_a","length_b","length_c","angle_alpha","angle_beta","angle_gamma"].map((k,i)=>Number(String(scalars["_cell_"+k]??(i>=3?90:NaN)).replace(/\(\d+\)$/,"")));if(p.some((v,i)=>!Number.isFinite(v)||v<=0||(i>=3?v>=180:v>1e5)))throw Error("Invalid CIF cell parameters");validateCell(cellFor(...p));}
 return {upperBound:count,operations:ops.length};
}

// Geometry-only OpenMX input subset (manual 4.0, section 8.2).
// Same CODATA 2018 conversion as the existing Cube/Field readers.
const BOHR_ANG=0.529177210903;
const elements=new Set("H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og".split(" "));
const aliasOK=s=>typeof s==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,63}$/.test(s);
const numberToken=s=>{if(typeof s!=="string"||!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eEdD][+-]?\d+)?$/.test(s))throw Error("Invalid OpenMX numeric token");const n=Number(s.replace(/[dD]/,"e"));if(!Number.isFinite(n))throw Error("Nonfinite OpenMX number");return n;};
const boundedVec=v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e5);
const positiveInt=s=>{if(!/^[1-9]\d*$/.test(s||"")||!Number.isSafeInteger(Number(s)))throw Error("Invalid OpenMX integer");return Number(s);};
const fieldNames=["atoms.number","atoms.speciesandcoordinates.unit","atoms.unitvectors.unit","species.number","scf.spinpolarization"];
const blockNames=["atoms.speciesandcoordinates","atoms.unitvectors","definition.of.atomic.species"];
const templateMarker="# PQViewer OpenMX geometry-only template v1";
function mapAlias(map,alias,symbol){if(!aliasOK(alias)||!elements.has(symbol)||map.has(alias))throw Error("Invalid or duplicate OpenMX species alias");map.set(alias,symbol);}
function fileElement(pao,vps){
 // Only conventional element-prefixed filenames are accepted; no lookup or guessed chemistry.
 const a=/^([A-Z][a-z]?)(?=\d)/.exec(pao)?.[1],b=/^([A-Z][a-z]?)(?=_)/.exec(vps)?.[1];
 if(!a||a!==b||!elements.has(a))throw Error("Unresolved or conflicting OpenMX PAO/VPS element");
 return a;
}
export function parseOpenMXGeometry(text,maxAtoms=2000){
 if(typeof text!=="string"||text.length>2*1024*1024)throw Error("OpenMX geometry input budget exceeded");
 const fields=new Map(),blocks=new Map(),aliases=new Map(),comments=[],rawLines=text.split(/\r\n|\n|\r/);let active=null,template=false;
 for(const raw of rawLines){
  const trimmed=raw.trim();if(trimmed===templateMarker)template=true;
  if(trimmed.startsWith("# PQViewer.Element ")){comments.push(trimmed.split(/\s+/).slice(2));continue;}
  const line=raw.split("#",1)[0].trim();if(!line)continue;
  const start=/^<([A-Za-z0-9_.]+)$/.exec(line),end=/^([A-Za-z0-9_.]+)>$/.exec(line);
  if(start){if(active)throw Error("Nested OpenMX block");active=start[1].toLowerCase();if(blockNames.includes(active)){if(blocks.has(active))throw Error("Duplicate OpenMX block "+active);blocks.set(active,[]);}continue;}
  if(end){if(active!==end[1].toLowerCase())throw Error("Mismatched OpenMX block terminator");active=null;continue;}
  if(active){if(blocks.has(active)){const rows=blocks.get(active);if(rows.length>=maxAtoms)throw Error("OpenMX block row budget exceeded");rows.push(line.split(/\s+/));}continue;}
  if(/[<>]/.test(line)&&!line.includes(">"))throw Error("Malformed OpenMX block marker");
  const [k,...v]=line.split(/\s+/),key=k.toLowerCase();
  if(key.startsWith("negf."))throw Error("NEGF input is not a general structure dat");
  if(fieldNames.includes(key)){if(fields.has(key)||v.length!==1)throw Error("Duplicate or invalid OpenMX keyword "+key);fields.set(key,v[0]);}
 }
 if(active)throw Error("Unclosed OpenMX block "+active);
 const required=k=>{if(!fields.has(k))throw Error("Missing OpenMX keyword "+k);return fields.get(k);};
 const rows=k=>{if(!blocks.has(k))throw Error("Missing OpenMX block "+k);return blocks.get(k);};
 const count=positiveInt(required("atoms.number"));if(count>maxAtoms)throw Error("OpenMX atom budget exceeded");
 const cu=required("atoms.speciesandcoordinates.unit").toUpperCase(),lu=required("atoms.unitvectors.unit").toUpperCase();
 if(!["ANG","AU","FRAC"].includes(cu)||!["ANG","AU"].includes(lu))throw Error("Unsupported OpenMX coordinate or cell unit");
 const cellRows=rows("atoms.unitvectors");if(cellRows.length!==3||cellRows.some(r=>r.length!==3))throw Error("OpenMX cell must contain three vectors");
 const cell=validateCell(cellRows.map(r=>r.map(s=>numberToken(s)*(lu==="AU"?BOHR_ANG:1))));
 if(template){
  if(blocks.has("definition.of.atomic.species")||fields.has("species.number"))throw Error("Conflicting geometry template and species definition");
  for(const r of comments){if(r.length!==2)throw Error("Invalid geometry template alias map");mapAlias(aliases,...r);}
 }else{
  if(comments.length)throw Error("Geometry alias comments require template marker");
  const defs=rows("definition.of.atomic.species"),n=positiveInt(required("species.number"));
  if(n!==defs.length||n>maxAtoms)throw Error("OpenMX species count mismatch");
  for(const r of defs){if(r.length!==3)throw Error("Unsupported OpenMX species definition");mapAlias(aliases,r[0],fileElement(r[1],r[2]));}
 }
 const spinMode=(fields.get("scf.spinpolarization")||"off").toLowerCase();
 const atomRows=rows("atoms.speciesandcoordinates");if(atomRows.length!==count)throw Error("OpenMX atom count mismatch");
 const atoms=atomRows.map((r,i)=>{
  if((template?r.length!==5:r.length<7)||positiveInt(r[0])!==i+1||!aliases.has(r[1]))throw Error("Invalid OpenMX atom index, columns or unresolved species");
  const x=r.slice(2,5).map(numberToken);
  // Preserve the specified periodic image; the actual solver may wrap FRAC coordinates.
  const position=cu==="FRAC"?cell[0].map((_,k)=>x[0]*cell[0][k]+x[1]*cell[1][k]+x[2]*cell[2][k]):x.map(v=>v*(cu==="AU"?BOHR_ANG:1));
  if(!boundedVec(position))throw Error("OpenMX coordinates outside structure budget");
  const atom={symbol:aliases.get(r[1]),position,groupId:1,openmxSpecies:r[1],openmxElement:aliases.get(r[1])};
  // OpenMX convention: signed population difference along the spin quantization axis.
  if(!template&&(spinMode==="on"||spinMode==="nc")){
   const m=numberToken(r[5])-numberToken(r[6]);
   if(spinMode==="nc"){
    if(r.length<9)throw Error("Missing OpenMX initial spin angles");
    const theta=numberToken(r[7])*Math.PI/180,phi=numberToken(r[8])*Math.PI/180;
    atom.openmxInitialSpin=[m*Math.sin(theta)*Math.cos(phi),m*Math.sin(theta)*Math.sin(phi),m*Math.cos(theta)];
   }else atom.openmxInitialSpin=[0,0,m];
   if(!atom.openmxInitialSpin.every(Number.isFinite))throw Error("Invalid OpenMX initial spin");
  }
  return atom;
 });
 return {atoms,cell,origin:[0,0,0],coordinateUnit:cu,cellUnit:lu,template};
}
export function openmxAtomMetadata(a){
 const has=Object.hasOwn(a,"openmxSpecies")||Object.hasOwn(a,"openmxElement");if(!has)return {};
 if(!aliasOK(a.openmxSpecies)||!elements.has(a.openmxElement)||a.openmxElement!==a.symbol)throw Error("Invalid OpenMX species metadata");
 return {openmxSpecies:a.openmxSpecies,openmxElement:a.openmxElement};
}
export function writeOpenMXGeometry({atoms,cell,origin,coordinateUnit="ANG",cellUnit="ANG"}){
 validateCell(cell);if(!boundedVec(origin)||origin.some(v=>v!==0))throw Error("OpenMX export requires zero cell origin; explicitly move origin first");
 if(!Array.isArray(atoms)||!atoms.length||atoms.length>2000||!["ANG","AU","FRAC"].includes(coordinateUnit)||!["ANG","AU"].includes(cellUnit))throw Error("Invalid OpenMX export options");
 const aliases=new Map(),dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],det=dot(cell[0],cross(cell[1],cell[2]));
 const n=v=>{if(!Number.isFinite(v))throw Error("Nonfinite OpenMX export value");return String(v===0?0:v);};
 const rows=atoms.map((a,i)=>{
  if(!elements.has(a.symbol)||!boundedVec(a.position)||a.occupancy!==undefined&&a.occupancy!==1||a.disorderGroup&&a.disorderGroup!==".")throw Error("Unresolved occupancy/disorder or invalid OpenMX export atom");
  const alias=a.openmxSpecies??a.symbol;if(a.openmxSpecies!==undefined)openmxAtomMetadata(a);
  if(aliases.has(alias)&&aliases.get(alias)!==a.symbol)throw Error("Conflicting OpenMX species alias");aliases.set(alias,a.symbol);
  const p=a.position,x=coordinateUnit==="FRAC"?[dot(p,cross(cell[1],cell[2])),dot(p,cross(cell[2],cell[0])),dot(p,cross(cell[0],cell[1]))].map(v=>v/det):p.map(v=>v/(coordinateUnit==="AU"?BOHR_ANG:1));
  return [i+1,alias,...x.map(n)].join(" ");
 });
 const unit=u=>u==="ANG"?"Ang":u;
 return [templateMarker,"# NOT a runnable OpenMX input: supply species definitions, spin populations and calculation settings yourself.","# Geometry only; fractional coordinates preserve specified periodic images.",...Array.from(aliases,([a,s])=>"# PQViewer.Element "+a+" "+s),"Atoms.Number "+atoms.length,"Atoms.SpeciesAndCoordinates.Unit "+unit(coordinateUnit),"<Atoms.SpeciesAndCoordinates",...rows,"Atoms.SpeciesAndCoordinates>","Atoms.UnitVectors.Unit "+unit(cellUnit),"<Atoms.UnitVectors",...cell.map(v=>v.map(x=>n(x/(cellUnit==="AU"?BOHR_ANG:1))).join(" ")),"Atoms.UnitVectors>",""].join("\n");
}
