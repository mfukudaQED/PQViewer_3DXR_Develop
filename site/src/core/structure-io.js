// Structure exchange for the local viewer, Builder and future format adapters.
import {parseOpenMXGeometry,writeOpenMXGeometry,validateCell} from './input-validation.js';

const ELEMENTS=new Set('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' '));
const FORMATS=Object.freeze([
  {id:'xyz',name:'XYZ',extensions:['.xyz'],read:true,write:true,scope:'single structure, Cartesian coordinates; no lattice or site attributes'},
  {id:'cif',name:'CIF',extensions:['.cif'],read:true,write:true,scope:'single crystal data block; cell, sites, explicit symmetry; P1 geometry export'},
  {id:'openmx',name:'OpenMX',extensions:['.dat','.dat#'],read:true,write:true,scope:'geometry subset; geometry-only template export, not a runnable calculation'},
  {id:'vasp',name:'VASP POSCAR / CONTCAR',extensions:['POSCAR','CONTCAR','.vasp','.poscar','.contcar'],read:true,write:true,scope:'periodic geometry and selective dynamics; VASP 4 requires explicit elements'},
  {id:'qe',name:'Quantum ESPRESSO pw.x',extensions:['.in','.pwin'],read:true,write:true,scope:'explicit cell or documented Bravais lattice and atomic positions; geometry-only template'},
  {id:'extxyz',name:'Extended XYZ',extensions:['.extxyz','.xyz'],read:true,write:true,scope:'single frame, lattice/PBC, typed source columns; geometry-only export'},
  {id:'vasp-xml',name:'VASP vasprun.xml',extensions:['vasprun.xml'],read:true,write:false,scope:'initial, last recorded or selected ionic structure'},
  {id:'vasp-outcar',name:'VASP OUTCAR',extensions:['OUTCAR'],read:true,write:false,scope:'initial or recorded ionic geometry'},
  {id:'qe-xml',name:'Quantum ESPRESSO XML',extensions:['data-file-schema.xml'],read:true,write:false,scope:'modern QES input/output/step geometry in atomic units'},
  {id:'qe-out',name:'Quantum ESPRESSO pw.x output',extensions:['.out'],read:true,write:false,scope:'initial or last complete geometry; ionic-step selection'},
  {id:'openmx-out',name:'OpenMX output',extensions:['.out'],read:true,write:false,scope:'final recorded Cartesian coordinates.forces block; cell unknown unless explicitly associated'},
  {id:'optimade',name:'OPTIMADE structure resource',extensions:['.optimade.json'],read:true,write:true,scope:'ordered single-element sites, explicit dimensions and Å lattice/positions; local JSON geometry exchange'}
].map(f=>Object.freeze({...f,extensions:Object.freeze(f.extensions)})));
export const structureFormatIds=Object.freeze(FORMATS.map(f=>f.id));
export function describeFormats(){return FORMATS.map(f=>({...f,extensions:[...f.extensions]}));}
const byId=id=>FORMATS.find(f=>f.id===id);
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e5);
const cloneCell=c=>c.map(v=>v.slice());
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mod1=x=>((x%1)+1)%1;
const fracKey=f=>f.map(x=>Math.round(mod1(x)/1e-5)).join(',');
const diag=(warnings,code,message)=>{if(!warnings.some(w=>w.code===code))warnings.push({code,message});};
function element(s){
  if(typeof s!=='string'||! /^[A-Za-z]{1,2}$/.test(s))throw Error('Invalid element: '+s);
  const e=s[0].toUpperCase()+s.slice(1).toLowerCase();
  if(!ELEMENTS.has(e))throw Error('Unknown element: '+s);
  return e;
}
function numeric(v,cif=false){
  if(typeof v!=='string')throw Error('Missing numeric value');
  const pattern=cif?/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:\(\d+\))?([eE][+-]?\d+)?(?:\(\d+\))?$/:/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))([eEdD][+-]?\d+)?$/;
  const m=pattern.exec(v.trim());
  if(!m)throw Error('Invalid numeric value: '+v);
  const n=Number(m[1]+(m[2]||'').replace(/[dD]/,'e'));
  if(!Number.isFinite(n))throw Error('Nonfinite numeric value');
  return n;
}
function toCartesian(cell,origin,f){return origin.map((o,k)=>o+cell[0][k]*f[0]+cell[1][k]*f[1]+cell[2][k]*f[2]);}
function toFractional(cell,origin,p){
  const r=p.map((x,k)=>x-origin[k]),[a,b,c]=cell,d=dot(a,cross(b,c));
  return [dot(r,cross(b,c)),dot(a,cross(r,c)),dot(a,cross(b,r))].map(x=>x/d);
}

function xyzRows(text){
  const lines=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/);
  while(lines.length&&!lines[0].trim())lines.shift();
  while(lines.length&&!lines.at(-1).trim())lines.pop();
  if(!lines.length)throw Error('Empty XYZ');
  let count=null,header='',rows=lines;
  if(/^\d+$/.test(lines[0].trim())){
    count=Number(lines[0].trim());
    if(!Number.isSafeInteger(count)||count<=0||lines.length<2)throw Error('Invalid XYZ atom count');
    header=lines[1];rows=lines.slice(2);
  }
  rows=rows.filter(s=>s.trim()&&!s.trimStart().startsWith('#'));
  if(count!==null&&rows.length!==count)throw Error('XYZ atom count mismatch or multiple frames');
  return {rows,header};
}
function readXYZ(text,maxAtoms){
  const {rows,header}=xyzRows(text),warnings=[];
  diag(warnings,'xyz-no-cell','XYZ has no interpreted lattice or periodicity; the viewer uses a display cell.');
  if(!rows.length||rows.length>maxAtoms)throw Error('XYZ atom capacity exceeded or empty');
  if(/\b(?:Lattice|Properties|pbc)\s*=/i.test(header)){
    const p=/\bProperties\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/i.exec(header);
    if(p&&!/^(?:species|element):S:1:pos:R:3(?::|$)/i.test(p[1]??p[2]??p[3]))throw Error('Unsupported ExtXYZ column layout; full ExtXYZ support is not available');
    diag(warnings,'xyz-extra-header','Extended XYZ metadata is not interpreted; only Cartesian geometry is read.');
  }
  const atoms=rows.map((row,i)=>{
    const t=row.trim().split(/\s+/);if(t.length<4)throw Error('Invalid XYZ atom row '+(i+1));
    if(t.length>4)diag(warnings,'xyz-extra-columns','Additional XYZ columns are not interpreted.');
    return {element:element(t[0]),position:t.slice(1,4).map(x=>numeric(x)),sourceSiteId:String(i+1)};
  });
  return {atoms,cell:null,origin:[0,0,0],pbc:[null,null,null],warnings,sourceCoordinate:'cartesian',sourceUnit:'angstrom'};
}

// CIF subset with case-insensitive data names and explicit symmetry operations.
function cifTokens(text){
  text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const out=[];let i=0;
  while(i<text.length){
    if(/\s/.test(text[i])){i++;continue;}
    if(text[i]==='#'){while(i<text.length&&text[i]!=='\n')i++;continue;}
    if(text[i]===';'&&(i===0||text[i-1]==='\n')){
      const end=text.indexOf('\n;',i+1);if(end<0)throw Error('Unclosed CIF text field');
      out.push({value:text.slice(i+1,end).trim(),quoted:true});i=end+2;continue;
    }
    if(text[i]==="'"||text[i]==='"'){
      const q=text[i++],start=i;
      while(i<text.length&&!(text[i]===q&&(i+1===text.length||/\s/.test(text[i+1]))))i++;
      if(i===text.length)throw Error('Unclosed CIF quoted value');
      out.push({value:text.slice(start,i++),quoted:true});continue;
    }
    const start=i;while(i<text.length&&!/\s/.test(text[i]))i++;
    out.push({value:text.slice(start,i),quoted:false});
  }
  return out;
}
const stem=t=>t.quoted?'':t.value.toLowerCase();
const reserved=t=>{const s=stem(t);return s.startsWith('_')||s.startsWith('data_')||s.startsWith('save_')||s==='loop_'||s==='stop_'||s==='global_';};
function cifTable(text){
  const tokens=cifTokens(text),scalars=new Map(),loops=[];let i=0,blocks=0;
  while(i<tokens.length){
    const t=tokens[i++],key=stem(t);
    if(key.startsWith('data_')){if(++blocks>1)throw Error('Multiple CIF data blocks require explicit selection');continue;}
    if(key==='loop_'){
      const tags=[];while(i<tokens.length&&stem(tokens[i]).startsWith('_'))tags.push(stem(tokens[i++]));
      if(!tags.length||new Set(tags).size!==tags.length)throw Error('Invalid CIF loop tags');
      const vals=[];while(i<tokens.length&&!reserved(tokens[i]))vals.push(tokens[i++].value);
      if(vals.length%tags.length)throw Error('Malformed CIF loop');
      loops.push({tags,vals});continue;
    }
    if(key.startsWith('_')){
      if(i===tokens.length||reserved(tokens[i])||scalars.has(key))throw Error('Missing or duplicate CIF item '+key);
      scalars.set(key,tokens[i++].value);continue;
    }
    if(key.startsWith('save_')||key==='global_')throw Error('Unsupported CIF save/global block');
  }
  return {scalars,loops};
}
function cifCell(s,warnings){
  const vals=['length_a','length_b','length_c','angle_alpha','angle_beta','angle_gamma'].map((k,i)=>{
    const v=s.get('_cell_'+k);
    if(v===undefined&&i>=3){diag(warnings,'cif-default-angle','Missing CIF cell angle assumed 90 degrees (legacy compatibility).');return 90;}
    return numeric(v,true);
  });
  const [a,b,c,al,be,ga]=vals;
  if(vals.some((v,i)=>v<=0||(i>=3?v>=180:v>1e5)))throw Error('Invalid CIF cell parameters');
  const [ar,br,gr]=[al,be,ga].map(x=>x*Math.PI/180),cg=Math.cos(gr),sg=Math.sin(gr),ca=Math.cos(ar),cb=Math.cos(br);
  const cx=c*cb,cy=c*(ca-cb*cg)/sg,cz2=c*c-cx*cx-cy*cy;
  if(!(cz2>0))throw Error('Degenerate CIF cell');
  return validateCell([[a,0,0],[b*cg,b*sg,0],[cx,cy,Math.sqrt(cz2)]]);
}
function symmetry(op){
  const parts=op.toLowerCase().replace(/\s+/g,'').split(',');
  if(parts.length!==3)throw Error('Invalid CIF symmetry operation');
  const rows=parts.map(expr=>{
    if(!expr)throw Error('Empty CIF symmetry component');
    if(!/^[+-]/.test(expr))expr='+'+expr;
    const terms=expr.match(/[+-][^+-]+/g)||[];
    if(terms.join('')!==expr)throw Error('Invalid CIF symmetry component');
    const row=[0,0,0,0];
    for(const term of terms){
      const sign=term[0]==='-'?-1:1,v=term.slice(1);
      if(/^[xyz]$/.test(v)){row['xyz'.indexOf(v)]+=sign;continue;}
      if(!/^(?:\d+(?:\.\d*)?|\.\d+)(?:\/\d+)?$/.test(v))throw Error('Unsupported CIF symmetry component: '+v);
      const [n,d='1']=v.split('/');const offset=Number(n)/Number(d);
      if(!Number.isFinite(offset))throw Error('Invalid CIF symmetry translation');
      row[3]+=sign*offset;
    }
    return row;
  });
  if(Math.abs(dot(rows[0].slice(0,3),cross(rows[1].slice(0,3),rows[2].slice(0,3))))!==1)throw Error('Invalid CIF symmetry matrix');
  return f=>rows.map(r=>mod1(r[0]*f[0]+r[1]*f[1]+r[2]*f[2]+r[3]));
}
const plainGroup=g=>!g||g==='.'||g==='?'?'none':g;
function filterSites(sites,options,cell,origin){
  const {occMode='all',occThreshold=.5,disorderMode='all'}=options;
  let out=sites.slice();
  if(occMode==='threshold')out=out.filter(s=>Number.isFinite(s.occupancy)&&s.occupancy>=(Number.isFinite(occThreshold)?occThreshold:.5));
  if(occMode==='maxLabel'){
    const best=new Map();
    for(const s of out){
      const k=s.label||s.element+':'+fracKey(s.frac||toFractional(cell,origin,s.position));
      if(!best.has(k)||(s.occupancy??-1)>(best.get(k).occupancy??-1))best.set(k,s);
    }
    out=[...best.values()];
  }
  if(disorderMode==='group1')out=out.filter(s=>plainGroup(s.disorderGroup)==='none'||s.disorderGroup==='1');
  if(disorderMode==='major'){
    const sum=new Map();for(const s of out){const g=plainGroup(s.disorderGroup);sum.set(g,(sum.get(g)||0)+(s.occupancy??0));}
    let best='none',bv=-1;for(const [g,v] of sum)if(v>bv){best=g;bv=v;}
    out=out.filter(s=>plainGroup(s.disorderGroup)===best);
  }
  return out;
}
function readCIF(text,maxAtoms,options){
  const {scalars,loops}=cifTable(text),warnings=[],cell=cifCell(scalars,warnings),origin=[0,0,0];
  const opTags=['_space_group_symop_operation_xyz','_symmetry_equiv_pos_as_xyz'],opValues=[];
  for(const tag of opTags)if(scalars.has(tag))opValues.push(scalars.get(tag));
  for(const {tags,vals} of loops){const j=opTags.map(t=>tags.indexOf(t)).find(i=>i>=0);if(j!==undefined)for(let i=0;i<vals.length;i+=tags.length)opValues.push(vals[i+j]);}
  if(!opValues.length){
    const group=scalars.get('_space_group_it_number')??scalars.get('_symmetry_int_tables_number');
    const name=scalars.get('_space_group_name_h-m_alt')??scalars.get('_symmetry_space_group_name_h-m');
    if((group!==undefined&&group!=='1')||(name&&name.replace(/\s/g,'').toUpperCase()!=='P1'))diag(warnings,'cif-no-operations','No explicit symmetry operations; listed sites only (no space-group lookup).');
  }
  const ops=[...new Set(opValues.length?opValues:['x,y,z'])].map(symmetry);
  const frac=[],cart=[];
  for(const {tags,vals} of loops){
    const index=k=>tags.indexOf(k),f=['x','y','z'].map(x=>index('_atom_site_fract_'+x)),c=['x','y','z'].map(x=>index('_atom_site_cartn_'+x));
    const fractional=f.every(i=>i>=0),cartesian=c.every(i=>i>=0);
    if(!fractional&&!cartesian){
      if([...f,...c].some(i=>i>=0))throw Error('Incomplete CIF site coordinate triplet');
      continue;
    }
    const il=index('_atom_site_label'),is=index('_atom_site_type_symbol'),io=index('_atom_site_occupancy'),ig=index('_atom_site_disorder_group'),ia=index('_atom_site_disorder_assembly');
    if(il<0&&is<0)throw Error('Missing CIF site element or label');
    for(let i=0;i<vals.length;i+=tags.length){
      const label=il>=0?vals[i+il]:'',raw=is>=0?vals[i+is]:label;
      const match=/^([A-Za-z]{1,2})(?:$|[0-9_+\-.])/.exec(raw);
      if(!match)throw Error('Unresolved CIF site element: '+raw);
      const e=element(match[1]),ov=io>=0?vals[i+io]:undefined,occupancy=ov===undefined?1:ov==='?'||ov==='.'?null:numeric(ov,true);
      if(occupancy===null)diag(warnings,'cif-unknown-occupancy','Unknown CIF occupancy retained as unknown.');
      else if(occupancy<0||occupancy>1)throw Error('Invalid CIF occupancy');
      const s={element:e,sourceSiteId:label||String(frac.length+cart.length+1),label,occupancy,disorderGroup:ig>=0?vals[i+ig]:'',disorderAssembly:ia>=0?vals[i+ia]:''};
      const p=(fractional?f:c).map(j=>numeric(vals[i+j],true));
      if(fractional){s.frac=p.map(mod1);frac.push(s);}else{s.position=p;cart.push(s);}
    }
  }
  const rawFracCount=frac.length,rawCartCount=cart.length,fs=filterSites(frac,options,cell,origin),cs=filterSites(cart,options,cell,origin);
  if(fs.length*ops.length>maxAtoms||cs.length>maxAtoms)throw Error('CIF expansion exceeds preview capacity');
  if(fs.length&&cs.length)diag(warnings,'cif-mixed-sites','Fractional sites take precedence over Cartesian sites (legacy compatibility).');
  if(fs.length!==rawFracCount||cs.length!==rawCartCount)diag(warnings,'cif-filtered-sites','CIF sites filtered by import options.');
  const atoms=[],seen=new Set();
  if(fs.length){
    for(const s of fs){
      for(const op of ops){
        const f=op(s.frac),key=JSON.stringify([s.element,fracKey(f),s.label,s.occupancy,s.disorderGroup,s.disorderAssembly]);
        if(seen.has(key))continue;
        seen.add(key);const {frac:ignored,...site}=s;atoms.push({...site,position:toCartesian(cell,origin,f)});
      }
    }
  }else atoms.push(...cs);
  if(!atoms.length)throw Error('No atom_site coordinates found in CIF file after occupancy/disorder filtering.');
  return {atoms,cell,origin,pbc:[true,true,true],warnings,sourceCoordinate:fs.length?'fractional':'cartesian',sourceUnit:fs.length?'fractional':'angstrom',
    details:{rawFracCount,rawCartCount,filteredFracCount:fs.length,filteredCartCount:cs.length,symmetryOperations:ops.length}};
}
function readOpenMX(text,maxAtoms){
  const parsed=parseOpenMXGeometry(text,maxAtoms),warnings=[];
  const atoms=parsed.atoms.map((a,i)=>({
    element:a.symbol,position:a.position,sourceSiteId:String(i+1),speciesId:a.openmxSpecies,
    ...(a.openmxInitialSpin?{properties:{initialSpin:{value:a.openmxInitialSpin,scope:'atom',shape:'vector',basis:'cartesian',unit:'electron population difference',status:'initial',source:'openmx'}}}:{})
  }));
  diag(warnings,'openmx-geometry-only','OpenMX geometry and supported initial spin only; calculation settings are not imported.');
  return {atoms,cell:parsed.cell,origin:parsed.origin,pbc:[null,null,null],warnings,sourceCoordinate:parsed.coordinateUnit==='FRAC'?'fractional':'cartesian',sourceUnit:parsed.coordinateUnit,sourceCellUnit:parsed.cellUnit,template:parsed.template};
}

const BOHR=0.529177210903;
const zero=[0,0,0];
const words=s=>s.trim().split(/\s+/);
const integer=(s,min,max)=>{if(!/^\d+$/.test(s??''))throw Error('Invalid integer: '+s);const n=Number(s);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('Invalid count: '+s);return n;};
const constraint=(flags,basis,source)=>({value:flags,scope:'atom',shape:'vector',basis,unit:'dimensionless',status:'input',source});
function readVASP(text,maxAtoms,options){
  const lines=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/),warnings=[];
  let i=1;
  const row=()=>{if(i>=lines.length)throw Error('Incomplete VASP POSCAR');return words(lines[i++].split(/[!#]/)[0]);};
  const scale=row().map(x=>numeric(x));
  if(![1,3].includes(scale.length)||scale.some(x=>x===0)||(scale.length===3&&scale.some(x=>x<0)))throw Error('Invalid VASP scaling factors');
  const raw=Array.from({length:3},()=>{const t=row();if(t.length!==3)throw Error('Invalid VASP lattice row');return t.map(x=>numeric(x));});
  const volume=Math.abs(dot(raw[0],cross(raw[1],raw[2])));
  if(!(volume>0))throw Error('Degenerate VASP cell');
  const factors=scale.length===3?scale:Array(3).fill(scale[0]<0?Math.cbrt(-scale[0]/volume):scale[0]);
  const cell=validateCell(raw.map(v=>v.map((x,k)=>x*factors[k])));
  const first=row(),legacy=first.every(x=>/^\d+$/.test(x)),counts=(legacy?first:row()).map(x=>integer(x,0,maxAtoms));
  const labels=legacy?options.elements:first;
  if(!Array.isArray(labels)||labels.length!==counts.length)throw Error('VASP species must be supplied explicitly for VASP 4 or unresolved labels');
  if(options.elements&&(!Array.isArray(options.elements)||options.elements.length!==counts.length))throw Error('VASP elements/counts mismatch');
  const species=labels.map((label,j)=>({id:'vasp:'+(j+1),element:element(options.elements?.[j]??label),label,order:j}));
  const total=counts.reduce((a,b)=>a+b,0);
  if(!total||total>maxAtoms)throw Error('Invalid VASP atom count');
  if(legacy)diag(warnings,'vasp4-elements','VASP 4 species obtained from explicit caller mapping, not the comment or POTCAR.');
  let mode=row()[0],selective=/^s/i.test(mode);
  if(selective)mode=row()[0];
  const direct=/^d/i.test(mode);
  if(!direct&&!/^[ck]/i.test(mode))throw Error('Unknown VASP coordinate mode');
  const atoms=[];
  species.forEach((sp,j)=>{for(let n=0;n<counts[j];n++){
    const t=row();if(t.length<(selective?6:3))throw Error('Incomplete VASP atom row');
    const p=t.slice(0,3).map(x=>numeric(x));
    const a={element:sp.element,speciesId:sp.id,sourceSiteId:String(atoms.length+1),position:direct?toCartesian(cell,zero,p):p.map((x,k)=>x*factors[k])};
    if(selective){const f=t.slice(3,6);if(f.some(x=>! /^[TF]$/i.test(x)))throw Error('Invalid VASP selective dynamics flags');
      a.properties={constraint:constraint(f.map(x=>/^t$/i.test(x)),'direct-lattice','vasp')};}
    if(t.length>(selective?6:3))diag(warnings,'vasp-extra-columns','Additional atom columns are not interpreted.');
    atoms.push(a);
  }});
  if(lines.slice(i).some(x=>x.trim()))diag(warnings,'vasp-trailing','Trailing records (e.g. velocities or predictor-corrector) are not interpreted.');
  return {atoms,species,cell,origin:zero.slice(),pbc:[true,true,true],warnings,sourceCoordinate:direct?'fractional':'cartesian',sourceUnit:direct?'fractional':'scaled angstrom',sourceCellUnit:'scaled angstrom'};
}
// Mask quoted strings and comments when locating Fortran namelists.
function qeLex(text){
  let clean='',mask='',quote='';
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quote){
      clean+=c;mask+=c==='\n'?'\n':' ';
      if(c===quote){if(text[i+1]===quote){clean+=text[++i];mask+=' ';}else quote='';}
    }else if(c==="'"||c==='"'){quote=c;clean+=c;mask+=' ';}
    else if(c==='!'){while(i<text.length&&text[i]!=='\n'){clean+=' ';mask+=' ';i++;}if(i<text.length){clean+='\n';mask+='\n';}}
    else{clean+=c;mask+=c;}
  }
  if(quote)throw Error('Unclosed QE quoted string');
  return {clean,mask};
}
function qeCards(text){
  const {clean,mask}=qeLex(text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'));
  const re=/^[ \t]*&([a-z]\w*)\b/gim;
  let m,system=null,cards=clean;
  while((m=re.exec(mask))){
    const start=re.lastIndex,end=/\/|&end\b/i.exec(mask.slice(start));
    if(!end)throw Error('Unterminated QE namelist');
    const finish=start+end.index+end[0].length;
    if(m[1].toLowerCase()==='system'){
      if(system!==null)throw Error('Duplicate QE SYSTEM namelist');
      system=mask.slice(start,start+end.index);
    }
    cards=cards.slice(0,m.index)+cards.slice(m.index,finish).replace(/[^\n]/g,' ')+cards.slice(finish);
    re.lastIndex=finish;
  }
  if(system===null)throw Error('Missing QE SYSTEM namelist');
  const values=new Map();
  for(const m of system.matchAll(/(?:^|[\s,])((?:celldm\s*\(\s*[1-6]\s*\))|ibrav|nat|ntyp|a|b|c|cosab|cosac|cosbc|space_group)\s*=\s*([^,\s]+)/gi)){
    const key=m[1].replace(/\s/g,'').toLowerCase();
    if(values.has(key))throw Error('Duplicate QE SYSTEM field: '+key);
    values.set(key,m[2]);
  }
  return {values,lines:cards.split('\n').map(s=>s.trim()).filter(Boolean)};
}
function qeElement(label,options){
  if(!/^[A-Za-z][A-Za-z0-9_-]{0,2}$/.test(label))throw Error('Unsupported QE species label: '+label);
  if(options.elementByLabel&&Object.prototype.hasOwnProperty.call(options.elementByLabel,label))return element(options.elementByLabel[label]);
  try{return element(label);}catch(_){}
  const m=/^([A-Za-z]{1,2})(?:[0-9_-][A-Za-z0-9_-]*|[a-zA-Z])$/.exec(label);
  if(m){try{return element(m[1]);}catch(_){}}
  throw Error('Unresolved QE species label: '+label+' (supply elementByLabel)');
}
function qeNumber(s){
  if(s.includes('/')){const t=s.split('/');if(t.length!==2)throw Error('Unsupported QE coordinate expression');const q=numeric(t[0])/numeric(t[1]);if(!Number.isFinite(q))throw Error('Invalid QE fraction');return q;}
  return numeric(s);
}

// QE primitive vectors follow INPUT_PW / latgen conventions, not conventional-cell axes.
function qeBravais(values,ib){
  const cd=[...values.keys()].some(k=>k.startsWith('celldm('));
  if(cd&&['a','b','c','cosab','cosac','cosbc'].some(k=>values.has(k)))throw Error('QE celldm and A/B/C conventions cannot be mixed');
  const get=k=>numeric(values.get(k)),a=cd?get('celldm(1)')*BOHR:get('a');
  const b=()=>cd?a*get('celldm(2)'):get('b'),c=()=>cd?a*get('celldm(3)'):get('c');
  const angle=(index,key)=>{const q=get(cd?'celldm('+index+')':key);if(Math.abs(q)>=1)throw Error('Invalid QE lattice angle');return q;};
  const root=q=>{if(!(q>0))throw Error('Degenerate QE Bravais lattice');return Math.sqrt(q);};
  const positive=q=>{if(!(q>0))throw Error('Invalid QE lattice length');return q;};
  positive(a);let v;
  const h=a/2;
  switch(ib){
    case 1:v=[[a,0,0],[0,a,0],[0,0,a]];break;
    case 2:v=[[-h,0,h],[0,h,h],[-h,h,0]];break;
    case 3:v=[[h,h,h],[-h,h,h],[-h,-h,h]];break;
    case -3:v=[[-h,h,h],[h,-h,h],[h,h,-h]];break;
    case 4:v=[[a,0,0],[-h,a*Math.sqrt(3)/2,0],[0,0,positive(c())]];break;
    case 5:case -5:{
      const g=angle(4,'cosab'),tx=root((1-g)/2),ty=root((1-g)/6),tz=root((1+2*g)/3);
      if(ib===5)v=[[tx,-ty,tz],[0,2*ty,tz],[-tx,-ty,tz]].map(r=>r.map(x=>a*x));
      else{const u=tz-2*Math.sqrt(2)*ty,w=tz+Math.sqrt(2)*ty;v=[[u,w,w],[w,u,w],[w,w,u]].map(r=>r.map(x=>a*x/Math.sqrt(3)));}
      break;
    }
    case 6:v=[[a,0,0],[0,a,0],[0,0,positive(c())]];break;
    case 7:{const z=positive(c())/2;v=[[h,-h,z],[h,h,z],[-h,-h,z]];break;}
    case 8:case 9:case -9:case 91:case 10:case 11:{
      const y=positive(b()),z=positive(c()),j=y/2,k=z/2;
      v=ib===8?[[a,0,0],[0,y,0],[0,0,z]]:ib===9?[[h,j,0],[-h,j,0],[0,0,z]]:ib===-9?[[h,-j,0],[h,j,0],[0,0,z]]:ib===91?[[a,0,0],[0,j,-k],[0,j,k]]:ib===10?[[h,0,k],[h,j,0],[0,j,k]]:[[h,j,k],[-h,j,k],[-h,-j,k]];break;
    }
    case 12:case 13:{const y=positive(b()),z=positive(c()),g=angle(4,'cosab'),s=root(1-g*g);v=ib===12?[[a,0,0],[y*g,y*s,0],[0,0,z]]:[[h,0,-z/2],[y*g,y*s,0],[h,0,z/2]];break;}
    case -12:case -13:{const y=positive(b()),z=positive(c()),g=angle(5,'cosac'),s=root(1-g*g);v=ib===-12?[[a,0,0],[0,y,0],[z*g,0,z*s]]:[[h,y/2,0],[-h,y/2,0],[z*g,0,z*s]];break;}
    case 14:{const y=positive(b()),z=positive(c()),al=angle(4,'cosbc'),be=angle(5,'cosac'),ga=angle(6,'cosab'),sg=root(1-ga*ga);
      v=[[a,0,0],[y*ga,y*sg,0],[z*be,z*(al-be*ga)/sg,z*root(1+2*al*be*ga-al*al-be*be-ga*ga)/sg]];break;}
    default:throw Error('Unsupported QE ibrav: '+ib);
  }
  return {cell:validateCell(v),alat:a};
}

function readQE(text,maxAtoms,options){
  const {values,lines}=qeCards(text),warnings=[];
  if(!values.has('ibrav'))throw Error('Missing QE ibrav');
  const ib=numeric(values.get('ibrav'));if(!Number.isInteger(ib))throw Error('Invalid QE ibrav');
  if(values.has('space_group'))throw Error('QE space_group / crystal_sg is not supported');
  const nat=integer(values.get('nat'),1,maxAtoms),ntyp=integer(values.get('ntyp'),1,maxAtoms);
  const template=/^!\s*PQViewer QE geometry-only template v1\s*$/m.test(text);
  const readCard=(name,count)=>{
    const matches=lines.map((line,i)=>({line,i})).filter(x=>new RegExp('^'+name+'(?:\\s|\\(|\\{|$)','i').test(x.line));
    if(matches.length!==1)throw Error('Missing or duplicate QE '+name);
    const {line,i}=matches[0],unit=line.slice(name.length).trim().replace(/^[({]\s*|\s*[)}]$/g,'').toLowerCase();
    const rows=lines.slice(i+1,i+1+count);
    if(rows.length!==count)throw Error('Incomplete QE '+name);
    const next=lines[i+1+count]??'';
    if(name==='CELL_PARAMETERS'?/^[+-]?(?:\d|\.\d)/.test(next):/^[A-Za-z][A-Za-z0-9_-]{0,2}\s+[+-]?(?:\d|\.\d)/.test(next))throw Error('QE '+name+' row count mismatch');
    return {unit,rows};
  };
  const a=values.has('a')?numeric(values.get('a')):null,cd=values.has('celldm(1)')?numeric(values.get('celldm(1)'))*BOHR:null;
  if(a!==null&&cd!==null||a!==null&&a<=0||cd!==null&&cd<=0)throw Error('Invalid QE lattice parameter');
  let alat=a??cd,cell,cu;
  if(ib!==0){
    if(lines.some(line=>/^CELL_PARAMETERS\b/i.test(line)))throw Error('QE CELL_PARAMETERS is incompatible with nonzero ibrav');
    ({cell,alat}=qeBravais(values,ib));cu='ibrav='+ib;
  }else{
  const c=readCard('CELL_PARAMETERS',3);cu=c.unit;
  if(!cu){cu=alat===null?'bohr':'alat';diag(warnings,'qe-default-cell-unit','Missing CELL_PARAMETERS unit interpreted using QE legacy default.');}
  if(!['angstrom','bohr','alat'].includes(cu))throw Error('Unsupported QE CELL_PARAMETERS unit: '+cu);
  if(cu==='alat'&&alat===null)throw Error('QE CELL_PARAMETERS alat requires A or celldm(1)');
  if(cu!=='alat'&&alat!==null)throw Error('QE absolute CELL_PARAMETERS must not also specify A or celldm(1)');
  const factor=cu==='angstrom'?1:cu==='bohr'?BOHR:alat;
  cell=validateCell(c.rows.map(line=>{const t=words(line);if(t.length!==3)throw Error('Invalid QE cell row');return t.map(x=>numeric(x)*factor);}));
  alat??=Math.hypot(...cell[0]);
  }
  const sp=readCard('ATOMIC_SPECIES',ntyp),species=[],byLabel=new Map();
  if(sp.unit)throw Error('Unexpected QE ATOMIC_SPECIES option');
  for(const line of sp.rows){
    const t=words(line);if(t.length!==3)throw Error('Invalid QE species row');
    const [label,m,pseudo]=t;if(byLabel.has(label))throw Error('Duplicate QE species: '+label);
    const mass=template&&m==='MASS_REQUIRED'?null:numeric(m);
    if(mass!==null&&mass<=0)throw Error('Invalid QE species mass');
    const entry={id:'qe:'+label,element:qeElement(label,options),label,order:species.length,mass,pseudopotential:template&&pseudo==='PSEUDOPOTENTIAL_REQUIRED'?null:pseudo};
    species.push(entry);byLabel.set(label,entry);
  }
  const pos=readCard('ATOMIC_POSITIONS',nat),unit=pos.unit||'alat';
  if(!pos.unit)diag(warnings,'qe-default-position-unit','Missing ATOMIC_POSITIONS unit interpreted as alat (legacy default).');
  if(!['crystal','angstrom','bohr','alat'].includes(unit))throw Error('Unsupported QE ATOMIC_POSITIONS unit: '+unit);
  const atoms=pos.rows.map((line,i)=>{
    const t=words(line);if(t.length!==4&&t.length!==7)throw Error('Invalid QE atom row');
    const sp=byLabel.get(t[0]);if(!sp)throw Error('Unknown QE species: '+t[0]);
    const p=t.slice(1,4).map(qeNumber),flags=t.slice(4);
    if(flags.some(x=>! /^[01]$/.test(x)))throw Error('Invalid QE if_pos flags');
    return {element:sp.element,speciesId:sp.id,sourceSiteId:String(i+1),position:unit==='crystal'?toCartesian(cell,zero,p):p.map(x=>x*(unit==='bohr'?BOHR:unit==='alat'?alat:1)),
      ...(flags.length?{properties:{constraint:constraint(flags.map(x=>x==='1'),'cartesian','qe')}}:{})};
  });
  diag(warnings,'qe-geometry-only','Only QE geometry, species and if_pos are interpreted; other calculation conditions are not imported.');
  if(template)diag(warnings,'qe-template','Geometry-only template is not a runnable pw.x input.');
  return {atoms,species,cell,origin:zero.slice(),pbc:[true,true,true],warnings,sourceCoordinate:unit==='crystal'?'fractional':'cartesian',sourceUnit:unit,sourceCellUnit:cu,template};
}


// Extended XYZ: one frame; typed columns remain source data in the exchange DTO.
function extHeader(header){
  const re=/([A-Za-z_][\w.-]*)\s*=\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|\{([^}]*)\}|\[([^\]]*)\]|([^\s]+))/g,fields=new Map();
  for(const m of header.matchAll(re)){
    if(fields.has(m[1]))throw Error('Duplicate ExtXYZ field: '+m[1]);
    fields.set(m[1],(m[2]??m[3]??m[4]??m[5]??m[6]).replace(/\\(["'\\])/g,'$1'));
  }
  return fields;
}
const logical=x=>{if(/^(?:t|true|1)$/i.test(x))return true;if(/^(?:f|false|0)$/i.test(x))return false;throw Error('Invalid logical value: '+x);};
const atomicSymbols=[...ELEMENTS];
function readExtXYZ(text,maxAtoms){
  const {rows,header}=xyzRows(text),fields=extHeader(header),warnings=[];
  if(!/^\s*\d+\s*(?:\r?\n|\r)/.test(text.replace(/^\uFEFF/,'')))throw Error('ExtXYZ needs an explicit atom count');
  if(!rows.length||rows.length>maxAtoms)throw Error('Invalid ExtXYZ atom count');
  const def=(fields.get('Properties')??'species:S:1:pos:R:3').split(':');
  if(def.length%3)throw Error('Invalid ExtXYZ Properties');
  const columns=[],names=new Set();let width=0;
  for(let i=0;i<def.length;i+=3){
    const [name,type,n]=def.slice(i,i+3),count=integer(n,1,256);
    if(!/^[A-Za-z_][\w.-]*$/.test(name)||names.has(name)||!['S','R','I','L'].includes(type))throw Error('Invalid ExtXYZ column: '+name);
    columns.push({name,type,count,offset:width});names.add(name);width+=count;
  }
  const sp=columns.find(c=>['species','element'].includes(c.name)&&c.type==='S'&&c.count===1);
  const z=columns.find(c=>c.name==='Z'&&c.type==='I'&&c.count===1);
  const pos=columns.find(c=>c.name==='pos'&&c.type==='R'&&c.count===3);
  if((!sp&&!z)||!pos)throw Error('ExtXYZ requires species or Z and pos:R:3');
  const lattice=fields.get('Lattice'),l=lattice===undefined?null:words(lattice).map(x=>numeric(x));
  if(l&&l.length!==9)throw Error('ExtXYZ Lattice requires nine numbers');
  const cell=l&&l.some(x=>x!==0)?validateCell([l.slice(0,3),l.slice(3,6),l.slice(6,9)]):null;
  let pbc=fields.has('pbc')?words(fields.get('pbc')).map(logical):Array(3).fill(cell!==null);
  if(pbc.length===1)pbc=Array(3).fill(pbc[0]);
  if(pbc.length!==3||!cell&&pbc.some(Boolean))throw Error('Invalid ExtXYZ periodicity/cell');
  if(!fields.has('pbc'))diag(warnings,'extxyz-pbc-default','No explicit pbc; using the ExtXYZ default implied by presence of a cell.');
  const origin=fields.has('Origin')?words(fields.get('Origin')).map(x=>numeric(x)):zero.slice();
  if(!vec(origin)||origin.some(x=>x!==0))throw Error('Nonzero ExtXYZ Origin is not supported');
  const atoms=rows.map((row,i)=>{
    const t=words(row);if(t.length!==width)throw Error('ExtXYZ row width mismatch');
    const number=z?integer(t[z.offset],1,atomicSymbols.length):null,e=sp?element(t[sp.offset]):atomicSymbols[number-1];
    if(z&&atomicSymbols[number-1]!==e)throw Error('ExtXYZ species and Z disagree');
    const extra=columns.filter(c=>c!==sp&&c!==z&&c!==pos).map(c=>{
      const value=t.slice(c.offset,c.offset+c.count).map(x=>c.type==='R'?numeric(x):c.type==='I'?(/^[+-]?\d+$/.test(x)&&Number.isSafeInteger(Number(x))?Number(x):(()=>{throw Error('Invalid ExtXYZ integer');})()):c.type==='L'?logical(x):x);
      return {name:c.name,type:c.type,count:c.count,value:c.count===1?value[0]:value};
    });
    return {element:e,position:t.slice(pos.offset,pos.offset+3).map(x=>numeric(x)),sourceSiteId:String(i+1),...(extra.length?{properties:{extxyzColumns:{value:extra,scope:'atom',shape:'columns',unit:'source-defined',status:'source-record',source:'extxyz'}}}:{})};
  });
  const metadata=[...fields].filter(([k])=>!['Lattice','Properties','pbc','Origin'].includes(k)).map(([name,value])=>({name,value}));
  if(columns.length>(sp&&z?3:2)||metadata.length)diag(warnings,'extxyz-source-attributes','Extra ExtXYZ columns/header values are retained in the exchange DTO as source records, not interpreted as editable or calculated viewer attributes.');
  return {atoms,cell,origin,pbc,warnings,sourceCoordinate:'cartesian',sourceUnit:'angstrom',sourceCellUnit:cell?'angstrom':undefined,sourceMetadata:metadata};
}
function structureFrame(frames,initial,final,options,warnings,completion){
  const requested=options.frame??'last';let f,kind,step;
  if(requested==='initial'){f=initial;kind='initial';}
  else if(requested==='last'){f=final??frames.at(-1)??initial;kind=final?'final-record':frames.length?'ionic-step':'initial';step=final?undefined:frames.length||undefined;}
  else if(Number.isInteger(requested)&&requested>=1){f=frames[requested-1];kind='ionic-step';step=requested;}
  else throw Error('Invalid output frame; use initial, last or a one-based ionic-step index');
  if(!f)throw Error('Requested output structure is not available');
  diag(warnings,'output-geometry-only','Loaded '+kind+(step?' '+step:'')+' geometry; it is not proof of electronic or ionic convergence.');
  if(completion!=='normal-marker')diag(warnings,'output-completion-unknown','Normal job completion is not established.');
  return {...f,warnings,sourceFrame:{kind,...(step?{ionicStep:step}:{}),ionicStepsRecorded:frames.length,completion}};
}
const outputAtoms=(labels,positions)=>labels.map((label,i)=>({element:label.element,speciesId:label.id,sourceSiteId:String(i+1),position:positions[i]}));
function outputGeometry(labels,positions,cell,sourceUnit,sourceCoordinate='cartesian',pbc=[true,true,true]){
  if(labels.length!==positions.length)throw Error('Output element/position count mismatch');
  if(cell)validateCell(cell);
  return {atoms:outputAtoms(labels,positions),species:[...new Map(labels.map(x=>[x.id,x])).values()],cell,origin:zero.slice(),pbc,sourceCoordinate,sourceUnit,sourceCellUnit:cell?sourceUnit==='fractional'?'angstrom':sourceUnit:undefined};
}
const outputSpecies=(labels,format,resolve=element)=>{const byLabel=new Map();return labels.map(label=>{if(!byLabel.has(label))byLabel.set(label,{id:format+':'+label,element:resolve(label),label,order:byLabel.size});return byLabel.get(label);});};
const triplet=(text,factor=1)=>{const t=words(text);if(t.length!==3)throw Error('Expected three output coordinates');return t.map(x=>numeric(x)*factor);};
// A small non-resolving XML reader: no DTD, external entities, URL or executable content.
function outputXML(text){
  const root={tag:'root',attrs:{},children:[],text:''},stack=[root];
  const re=/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<\/?[A-Za-z_][\w.:-]*(?:\s+[\s\S]*?)?\/?>|[^<]+/gy;
  const decode=s=>s.replace(/&([^;\s]+);/g,(_,v)=>{const predefined={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};if(Object.hasOwn(predefined,v))return predefined[v];if(/^#(?:\d+|x[0-9a-f]+)$/i.test(v)){const n=v[1]==='x'?parseInt(v.slice(2),16):Number(v.slice(1));if(n>0&&n<=0x10ffff)return String.fromCodePoint(n);}throw Error('Unsupported XML entity');});
  text=text.replace(/^\uFEFF/,'');let n=0;
  while(re.lastIndex<text.length){
    const m=re.exec(text);if(!m)throw Error('Malformed XML or forbidden declaration (DTD/entities are not accepted)');
    const t=m[0],p=stack.at(-1);
    if(t.startsWith('<!--')||t.startsWith('<?'))continue;
    if(t.startsWith('<![CDATA[')){p.text+=t.slice(9,-3);continue;}
    if(t.startsWith('</')){if(stack.length===1||t.slice(2,-1).trim()!==p.qname)throw Error('Unbalanced output XML');stack.pop();continue;}
    if(t.startsWith('<')){
      const head=/^<([A-Za-z_][\w.:-]*)/.exec(t),qname=head[1],attrs=Object.create(null),tail=t.slice(head[0].length).replace(/\/?>$/,'');
      const ar=/\s+([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/gy;let end=0;
      while(end<tail.length){ar.lastIndex=end;const a=ar.exec(tail);if(!a){if(tail.slice(end).trim())throw Error('Malformed output XML attribute');break;}if(Object.hasOwn(attrs,a[1]))throw Error('Duplicate XML attribute');attrs[a[1]]=decode(a[2]??a[3]);end=ar.lastIndex;}
      const node={tag:qname.split(':').at(-1),qname,attrs,children:[],text:''};p.children.push(node);
      if(++n>1000000||stack.length>128)throw Error('Output XML capacity exceeded');
      if(!t.endsWith('/>'))stack.push(node);
    }else{if(p===root&&t.trim())throw Error('Invalid text outside XML document');p.text+=decode(t);}
  }
  if(stack.length!==1||root.children.length!==1)throw Error('Incomplete or malformed output XML');
  return root.children[0];
}
const children=(n,tag)=>n?.children.filter(c=>c.tag===tag)??[];
const child=(n,tag)=>children(n,tag)[0];
const named=(n,tag,name)=>children(n,tag).find(c=>c.attrs.name===name);
function readVaspXML(text,maxAtoms,options){
  const root=outputXML(text),warnings=[];
  if(root.tag!=='modeling')throw Error('Not VASP vasprun.xml');
  const info=child(root,'atominfo'),array=named(info,'array','atoms'),set=child(array,'set');
  const rows=children(set,'rc'),labels=rows.map(r=>{const cs=children(r,'c'),label=cs[0]?.text.trim(),type=integer(cs[1]?.text.trim(),1,maxAtoms);return {id:'vasp:'+type,element:element(label),label,order:type-1};});
  if(!labels.length||labels.length>maxAtoms)throw Error('Invalid VASP XML atom count');
  const parse=n=>{
    if(!n)return null;
    const basis=named(child(n,'crystal'),'varray','basis'),pos=named(n,'varray','positions');
    const cell=children(basis,'v').map(v=>triplet(v.text)),f=children(pos,'v').map(v=>triplet(v.text));
    validateCell(cell);
    return outputGeometry(labels,f.map(v=>toCartesian(cell,zero,v)),cell,'fractional','fractional');
  };
  const initial=parse(named(root,'structure','initialpos')),final=parse(named(root,'structure','finalpos'));
  const frames=children(root,'calculation').flatMap(n=>{const f=parse(child(n,'structure'));return f?[f]:[];});
  return structureFrame(frames,initial,final,options,warnings,'xml-complete');
}
function readQeXML(text,maxAtoms,options,qeOptions){
  const root=outputXML(text),warnings=[];
  if(root.tag!=='espresso')throw Error('Not QE modern data-file-schema XML');
  const input=child(root,'input'),out=child(root,'output'),spNode=child(input,'atomic_species'),sp=new Map();
  for(const [i,n] of children(spNode,'species').entries()){
    const label=n.attrs.name;if(!label||sp.has(label))throw Error('Invalid QE XML species');
    const mass=child(n,'mass'),pseudo=child(n,'pseudo_file');
    sp.set(label,{id:'qe:'+label,element:qeElement(label,qeOptions),order:i,label,mass:mass?numeric(mass.text.trim()):null,pseudopotential:pseudo?.text.trim()??null});
  }
  const parse=n=>{
    if(!n)return null;
    const struct=child(n,'atomic_structure');if(!struct)return null;
    const nat=integer(struct.attrs.nat,1,maxAtoms),c=child(struct,'cell'),p=child(struct,'atomic_positions');
    const cell=['a1','a2','a3'].map(k=>triplet(child(c,k)?.text??'',BOHR)),rows=children(p,'atom');
    if(rows.length!==nat)throw Error('QE XML nat mismatch');
    const labels=rows.map(r=>sp.get(r.attrs.name)??{id:'qe:'+r.attrs.name,label:r.attrs.name,element:qeElement(r.attrs.name,qeOptions),order:sp.size});
    return outputGeometry(labels,rows.map(r=>triplet(r.text,BOHR)),cell,'bohr');
  };
  const frames=children(root,'step').flatMap(n=>{const f=parse(n);return f?[f]:[];});
  const status=child(root,'exit_status')?.text.trim();
  return structureFrame(frames,parse(input),parse(out),options,warnings,status==='0'?'normal-marker':status===undefined?'xml-complete':'nonzero-exit');
}
function readOutcar(text,maxAtoms,options,vaspOptions){
  const lines=text.split(/\r?\n/),warnings=[],counts=/ions per type\s*=\s*([0-9 \t]+)/i.exec(text);
  if(!counts)throw Error('Missing OUTCAR ions per type');
  const nums=words(counts[1]).map(x=>integer(x,0,maxAtoms)),nat=nums.reduce((s,n)=>s+n,0);
  if(nat<1||nat>maxAtoms)throw Error('Invalid OUTCAR atom count');
  const elems=vaspOptions.elements??[...text.matchAll(/VRHFIN\s*=\s*([A-Za-z]{1,2})\s*:/g)].map(m=>m[1]).slice(0,nums.length);
  if(!Array.isArray(elems)||elems.length!==nums.length)throw Error('Missing OUTCAR element mapping');
  const labels=nums.flatMap((n,i)=>Array(n).fill({id:'vasp:'+(i+1),element:element(elems[i]),label:elems[i],order:i}));
  let cell=null,initial=null;const frames=[];
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    if(/direct lattice vectors\s+reciprocal lattice vectors/i.test(line)){
      cell=null;
      try{const v=lines.slice(i+1,i+4).map(r=>{const t=words(r);if(t.length<6)throw Error('Incomplete lattice');return t.slice(0,3).map(x=>numeric(x));});cell=validateCell(v);}catch(_){diag(warnings,'output-incomplete-cell','Incomplete OUTCAR cell record ignored; subsequent positions require a complete cell.');}
    }else if(/position of ions in (fractional|cartesian) coordinates/i.test(line)||/^\s*POSITION\s+TOTAL-FORCE/i.test(line)){
      const init=/position of ions/i.test(line),frac=/fractional/i.test(line);
      try{
        if(!cell)throw Error('Missing matching cell');
        let j=i+1;while(j<lines.length&&/^\s*(?:-+)?\s*$/.test(lines[j]))j++;
        const raw=lines.slice(j,j+nat).map(r=>{const t=words(r);if(t.length<(init?3:6))throw Error('Incomplete positions');return t.slice(0,3).map(x=>numeric(x));});
        if(raw.length!==nat)throw Error('Incomplete positions');
        const f=outputGeometry(labels,frac?raw.map(v=>toCartesian(cell,zero,v)):raw,cell,frac?'fractional':'angstrom',frac?'fractional':'cartesian');
        if(init){if(!initial)initial=f;}else frames.push(f);i=j+nat-1;
      }catch(_){diag(warnings,'output-incomplete-frame','Incomplete OUTCAR structure ignored; selecting only complete records.');}
    }
  }
  return structureFrame(frames,initial,null,options,warnings,/General timing and accounting informations/i.test(text)?'normal-marker':'unknown');
}
function readQeOut(text,maxAtoms,options,qeOptions){
  const lines=text.split(/\r?\n/),warnings=[],frames=[];let alat=null,nat=null,cell=null,cellUnit=null,initial=null,final=null,inFinal=false;
  if((text.match(/\bProgram\s+PWSCF\b/gi)??[]).length>1)throw Error('Concatenated QE runs require separate files');
  const unitFactor=(unit)=>unit==='angstrom'?1:unit==='bohr'?BOHR:unit==='alat'&&alat?alat:null;
  function setCell(rows,unit){
    const factor=unitFactor(unit);if(!factor||rows.length!==3)throw Error('Unresolved QE output cell units');
    const valid=validateCell(rows.map(r=>triplet(r,factor)));cellUnit=unit;return valid;
  }
  for(let i=0;i<lines.length;i++){
    const line=lines[i];let m;
    if((m=/lattice parameter\s*\(alat\)\s*=\s*(\S+)\s+a\.u\./i.exec(line))){alat=numeric(m[1])*BOHR;continue;}
    if((m=/number of atoms\/cell\s*=\s*(\d+)/i.exec(line))){nat=integer(m[1],1,maxAtoms);continue;}
    if(/Begin final coordinates/i.test(line)){inFinal=true;continue;}
    if(/End final coordinates/i.test(line)){inFinal=false;continue;}
    if(/crystal axes:.*units of alat/i.test(line)){
      cell=null;try{const rows=lines.slice(i+1,i+4).map(r=>/a\(\s*\d+\s*\)\s*=\s*\(\s*([^)]*)\)/i.exec(r)?.[1]??'');cell=setCell(rows,'alat');}catch(_){diag(warnings,'output-incomplete-cell','Incomplete initial QE cell record.');}continue;
    }
    if((m=/^\s*CELL_PARAMETERS\s*(?:\(([^)]*)\)|\{([^}]*)\}|(\S+))?/i.exec(line))){
      cell=null;let unit=(m[1]??m[2]??m[3]??'').trim().toLowerCase();
      const av=/^alat\s*=\s*(\S+)$/.exec(unit);if(av){alat=numeric(av[1])*BOHR;unit='alat';}
      try{cell=setCell(lines.slice(i+1,i+4),unit);i+=3;}catch(_){diag(warnings,'output-incomplete-cell','Incomplete or unscaled QE cell record ignored.');}continue;
    }
    const tau=/site n\.\s+atom\s+positions\s*\(alat units\)/i.test(line);
    m=/^\s*ATOMIC_POSITIONS\s*(?:\(([^)]*)\)|\{([^}]*)\}|(\S+))?/i.exec(line);
    if(!tau&&!m)continue;
    const unit=tau?'alat':(m[1]??m[2]??m[3]??'').trim().toLowerCase();
    try{
      if(!nat||!cell||unit!=='crystal'&&!unitFactor(unit))throw Error('Missing QE output geometry metadata');
      const rows=lines.slice(i+1,i+1+nat);if(rows.length!==nat)throw Error('Incomplete QE atom rows');
      const labels=[],positions=[];
      for(const r of rows){
        let label,p;
        if(tau){const mt=/^\s*\d+\s+(\S+)\s+tau\(\s*\d+\s*\)\s*=\s*\(\s*([^)]*)\)/i.exec(r);if(!mt)throw Error('Incomplete QE tau');label=mt[1];p=triplet(mt[2]);}
        else{const t=words(r);if(t.length!==4&&t.length!==7)throw Error('Incomplete QE positions');label=t[0];p=t.slice(1,4).map(x=>numeric(x));}
        labels.push(label);positions.push(unit==='crystal'?toCartesian(cell,zero,p):p.map(x=>x*unitFactor(unit)));
      }
      const f=outputGeometry(outputSpecies(labels,'qe',l=>qeElement(l,qeOptions)),positions,cell,unit==='crystal'?'fractional':unit,unit==='crystal'?'fractional':'cartesian');f.sourceCellUnit=cellUnit;
      if(tau){if(!initial)initial=f;else frames.push(f);}else if(inFinal)final=f;else frames.push(f);
      i+=nat;
    }catch(_){diag(warnings,'output-incomplete-frame','Incomplete or unsupported QE output frame ignored.');}
  }
  return structureFrame(frames,initial,final,options,warnings,/^\s*JOB DONE\./m.test(text)?'normal-marker':'unknown');
}
function readOpenmxOut(text,maxAtoms,options){
  if(options.frame!==undefined&&options.frame!=='last')throw Error('OpenMX .out supports only last recorded positions');
  const warnings=[],blocks=[...text.matchAll(/^[ \t]*<coordinates\.forces\s*\r?\n([\s\S]*?)^\s*coordinates\.forces>\s*$/gim)];
  if(!blocks.length)throw Error('No complete OpenMX coordinates.forces block');
  const last=blocks.at(-1);if(/^[ \t]*<coordinates\.forces\s*$/im.test(text.slice(last.index+last[0].length)))diag(warnings,'output-incomplete-frame','Incomplete later OpenMX position block ignored.');
  const lines=blocks.at(-1)[1].trim().split(/\r?\n/),nat=integer(lines.shift().trim(),1,maxAtoms);
  if(lines.length!==nat)throw Error('OpenMX output count mismatch');
  const labels=[],positions=[];
  for(const [i,row] of lines.entries()){
    const t=words(row);if(t.length!==8||integer(t[0],1,nat)!==i+1)throw Error('Invalid OpenMX coordinates.forces row');
    labels.push(t[1]);positions.push(t.slice(2,5).map(x=>numeric(x)));
  }
  diag(warnings,'openmx-output-no-cell','Cartesian output positions are read without assigning an unverified cell. Use the corresponding .dat# to recover final lattice and species when needed.');
  return structureFrame([],null,outputGeometry(outputSpecies(labels,'openmx',l=>element(options.elementByLabel?.[l]??l)),positions,null,'angstrom','cartesian',[null,null,null]),options,warnings,'unknown');
}


// OPTIMADE structure resource subset; no server, URL resolution, or arbitrary property execution.
function readOptimade(text,maxAtoms,options){
  let doc;try{doc=JSON.parse(text);}catch(_){throw Error('Invalid OPTIMADE JSON');}
  const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  if(!record(doc)||doc.errors?.length)throw Error('Invalid OPTIMADE response');
  let entry=Object.hasOwn(doc,'data')?doc.data:doc;
  if(Array.isArray(entry)){
    if(options.entryId!==undefined)entry=entry.filter(x=>x?.id===options.entryId);
    if(entry.length!==1)throw Error('Select exactly one OPTIMADE structure entry');
    entry=entry[0];
  }
  if(!record(entry)||entry.type!=='structures'||typeof entry.id!=='string'||!entry.id||entry.id.length>256||/[\u0000-\u001f]/.test(entry.id)||!record(entry.attributes))throw Error('Invalid OPTIMADE structure resource');
  if(options.entryId!==undefined&&entry.id!==options.entryId)throw Error('OPTIMADE entry ID mismatch');
  const a=entry.attributes,warnings=[];
  if(a.structure_features!=null&&(!Array.isArray(a.structure_features)||a.structure_features.length)||a.assemblies!=null&&(!Array.isArray(a.assemblies)||a.assemblies.length))throw Error('OPTIMADE disorder, assemblies, implicit or attached atoms are not supported');
  const pos=a.cartesian_site_positions,labels=a.species_at_sites,defs=a.species,dim=a.dimension_types;
  if(!Array.isArray(pos)||!pos.length||pos.length>maxAtoms||!pos.every(vec)||!Array.isArray(labels)||labels.length!==pos.length||a.nsites!==undefined&&a.nsites!==pos.length)throw Error('Invalid OPTIMADE sites');
  if(!Array.isArray(dim)||dim.length!==3||dim.some(x=>x!==0&&x!==1)||a.nperiodic_dimensions!==undefined&&a.nperiodic_dimensions!==dim.reduce((s,x)=>s+x,0))throw Error('Invalid OPTIMADE periodicity');
  const pbc=dim.map(Boolean),lattice=a.lattice_vectors;
  let cell=null;
  if(lattice==null||Array.isArray(lattice)&&lattice.length===3&&lattice.every(v=>Array.isArray(v)&&v.length===3&&v.every(x=>x===null))){
    if(pbc.some(Boolean))throw Error('OPTIMADE periodic structure requires complete lattice vectors');
  }else{
    if(!Array.isArray(lattice)||lattice.length!==3||!lattice.every(vec))throw Error('Partially specified OPTIMADE lattice is not supported');
    cell=validateCell(lattice);
  }
  if(!Array.isArray(defs)||!defs.length||defs.length>maxAtoms)throw Error('Invalid OPTIMADE species list');
  const species=new Map();
  for(const [i,sp] of defs.entries()){
    if(!record(sp)||typeof sp.name!=='string'||! /^[A-Za-z0-9_.:+-]{1,128}$/.test(sp.name)||species.has(sp.name)||!Array.isArray(sp.chemical_symbols)||sp.chemical_symbols.length!==1||!Array.isArray(sp.concentration)||sp.concentration.length!==1||sp.concentration[0]!==1||sp.attached!=null||sp.nattached!=null)throw Error('Unsupported or invalid OPTIMADE species (only ordered single-element sites)');
    const e=element(sp.chemical_symbols[0]);
    if(e!==sp.chemical_symbols[0])throw Error('Invalid OPTIMADE chemical symbol');
    const mass=sp.mass==null?null:Array.isArray(sp.mass)&&sp.mass.length===1&&Number.isFinite(sp.mass[0])&&sp.mass[0]>0?sp.mass[0]:NaN;
    if(Number.isNaN(mass))throw Error('Invalid OPTIMADE species mass');
    species.set(sp.name,{id:'optimade:'+sp.name,element:e,label:sp.name,order:i,mass,formatId:'optimade'});
  }
  const atoms=pos.map((position,i)=>{
    const sp=species.get(labels[i]);if(!sp)throw Error('Unknown OPTIMADE species_at_sites value');
    return {element:sp.element,speciesId:sp.id,sourceSiteId:String(i+1),position:position.slice()};
  });
  const elements=[...new Set(atoms.map(x=>x.element))].sort();
  if(a.elements!=null&&(!Array.isArray(a.elements)||JSON.stringify([...a.elements].sort())!==JSON.stringify(elements))||a.nelements!=null&&a.nelements!==elements.length)throw Error('Inconsistent OPTIMADE composition');
  diag(warnings,'optimade-geometry-only','Imported one ordered OPTIMADE structure resource; provider-specific calculation properties are not interpreted.');
  return {atoms,species:[...species.values()],cell,origin:zero.slice(),pbc,warnings,sourceCoordinate:'cartesian',sourceUnit:'angstrom',sourceCellUnit:cell?'angstrom':undefined,externalId:entry.id};
}
function writeOptimade(snapshot,atoms,warnings,options){
  const pbc=options.pbc??snapshot.pbc;
  if(!Array.isArray(pbc)||pbc.length!==3||pbc.some(x=>typeof x!=='boolean'))throw Error('OPTIMADE requires three explicit PBC flags');
  if(snapshot.cell&&(!vec(snapshot.origin)||snapshot.origin.some(x=>x!==0)))throw Error('OPTIMADE export requires zero cell origin');
  if(!snapshot.cell&&pbc.some(Boolean))throw Error('OPTIMADE periodic export requires complete lattice vectors');
  if(atoms.some(a=>a.occupancy!==undefined&&a.occupancy!==1||a.disorderGroup&&a.disorderGroup!=='.'||a.disorderAssembly&&a.disorderAssembly!=='.'))throw Error('Resolve occupancy/disorder before OPTIMADE export');
  const cell=snapshot.cell?validateCell(snapshot.cell):Array.from({length:3},()=>[null,null,null]),groups=new Map(),counts=new Map(),labels=[];
  for(const a of atoms){
    const sp=a.ioSpecies?.formatId==='optimade'&&a.ioSpecies.element===a.symbol?a.ioSpecies:null;
    const label=sp?.label??a.symbol,mass=sp?.mass??null;
    if(!/^[A-Za-z0-9_.:+-]{1,128}$/.test(label)||mass!==null&&(!Number.isFinite(mass)||mass<=0))throw Error('Invalid OPTIMADE species metadata');
    const old=groups.get(label);
    if(old&&(old.chemical_symbols[0]!==a.symbol||(old.mass?.[0]??null)!==mass))throw Error('Conflicting OPTIMADE species label: '+label);
    if(!old)groups.set(label,{name:label,chemical_symbols:[a.symbol],concentration:[1],...(mass===null?{}:{mass:[mass]})});
    labels.push(label);counts.set(a.symbol,(counts.get(a.symbol)??0)+1);
  }
  const elements=[...counts.keys()].sort(),gcd=(a,b)=>b?gcd(b,a%b):a,factor=[...counts.values()].reduce(gcd);
  const formula=order=>order.map(e=>e+(counts.get(e)/factor===1?'':counts.get(e)/factor)).join('');
  const hill=counts.has('C')?['C',...(counts.has('H')?['H']:[]),...elements.filter(e=>e!=='C'&&e!=='H')]:elements;
  const attrs={nsites:atoms.length,cartesian_site_positions:atoms.map(a=>a.position),dimension_types:pbc.map(Number),nperiodic_dimensions:pbc.filter(Boolean).length,lattice_vectors:cell,species:[...groups.values()],species_at_sites:labels,structure_features:[],elements,nelements:elements.length,elements_ratios:elements.map(e=>counts.get(e)/atoms.length),chemical_formula_reduced:formula(elements),chemical_formula_descriptive:formula(elements),chemical_formula_hill:formula(hill)};
  diag(warnings,'optimade-geometry-only','Exported an OPTIMADE geometry resource, not a complete database response or calculation record.');
  return artifact('pqviewer_structure.optimade.json','application/json',JSON.stringify({type:'structures',id:'pqviewer-structure',attributes:attrs},null,2)+'\n');
}

export function detectStructureFormat(name,text){
  if(typeof text!=='string')throw Error('Structure input must be text');
  const lower=String(name||'').toLowerCase(),sample=text.replace(/^\uFEFF/,'');
  if(lower.endsWith('.optimade.json'))return 'optimade';
  if(/(?:^|[\\/])vasprun\.xml$/i.test(lower)||/<modeling(?:\s|>)/.test(sample))return 'vasp-xml';
  if(/(?:^|[\\/])data-file-schema\.xml$/i.test(lower)||/<(?:[\w.-]+:)?espresso(?:\s|>)/.test(sample))return 'qe-xml';
  if(/(?:^|[\\/])OUTCAR(?:\..*)?$/i.test(lower)||/ions per type\s*=/i.test(sample)&&/direct lattice vectors/i.test(sample))return 'vasp-outcar';
  if(/\bProgram\s+PWSCF\b/i.test(sample)&&/number of atoms\/cell|ATOMIC_POSITIONS/i.test(sample))return 'qe-out';
  if(/^\s*<coordinates\.forces\s*$/im.test(sample))return 'openmx-out';
  if(/\.extxyz$/i.test(lower)||/^\s*\d+\s*\r?\n[^\n]*(?:Lattice|Properties|pbc)\s*=/.test(sample))return 'extxyz';
  if(/^\s*<Atoms\.SpeciesAndCoordinates\s*$/im.test(sample)||/^\s*Atoms\.Number\s+\d+/im.test(sample))return 'openmx';
  if(/(?:^|[\\/])(?:poscar|contcar)(?:\..*)?$|\.(?:vasp|poscar|contcar)$/i.test(lower))return 'vasp';
  if(/^\s*&system\b/im.test(sample)&&/^\s*(?:atomic_positions|cell_parameters)\b/im.test(sample))return 'qe';
  if(/\.cif$/i.test(lower)||/^\s*data_/im.test(sample)||/_atom_site_|_cell_length_/i.test(sample))return 'cif';
  if(/\.xyz$/i.test(lower))return 'xyz';
  // Do not classify arbitrary .dat/.out text as an XYZ file.
  try{const {rows}=xyzRows(sample);if(rows.length&&rows.every(r=>{const t=r.trim().split(/\s+/);if(t.length<4)return false;element(t[0]);t.slice(1,4).forEach(x=>numeric(x));return true;}))return 'xyz';}catch(_){}
  throw Error('Unknown structure format: '+String(name||'unnamed'));
}
export function readStructure(text,{formatId,name='',maxAtoms=2000,cifOptions={},vaspOptions={},qeOptions={},outputOptions={},optimadeOptions={}}={}){
  if(typeof text!=='string')throw Error('Structure input must be text');
  const id=formatId||detectStructureFormat(name,text);
  if(!byId(id))throw Error('Unsupported structure format: '+id);
  const result=id==='xyz'?readXYZ(text,maxAtoms):id==='cif'?readCIF(text,maxAtoms,cifOptions):id==='vasp'?readVASP(text,maxAtoms,vaspOptions):id==='qe'?readQE(text,maxAtoms,qeOptions):id==='extxyz'?readExtXYZ(text,maxAtoms):id==='vasp-xml'?readVaspXML(text,maxAtoms,outputOptions):id==='vasp-outcar'?readOutcar(text,maxAtoms,outputOptions,vaspOptions):id==='qe-xml'?readQeXML(text,maxAtoms,outputOptions,qeOptions):id==='qe-out'?readQeOut(text,maxAtoms,outputOptions,qeOptions):id==='openmx-out'?readOpenmxOut(text,maxAtoms,outputOptions):id==='optimade'?readOptimade(text,maxAtoms,optimadeOptions):readOpenMX(text,maxAtoms);
  if(id==='openmx'&&/\.dat#$/i.test(name)){result.sourceFrame={kind:'final-record',completion:'unknown'};diag(result.warnings,'openmx-restart','OpenMX restart geometry; convergence is not established by the file name.');}
  const {atoms,cell,origin,pbc,warnings,details,sourceCoordinate,sourceUnit,sourceCellUnit,template,sourceFrame,sourceMetadata,externalId}=result;
  if(!atoms.length||atoms.length>maxAtoms||atoms.some(a=>!vec(a.position)))throw Error('Invalid or oversized structure coordinates');
  if(cell)validateCell(cell);
  const species=new Map((result.species??[]).map(sp=>[sp.id,sp]));
  for(const a of atoms){a.speciesId??=a.element;if(species.has(a.speciesId)&&species.get(a.speciesId).element!==a.element)throw Error('Conflicting species');if(!species.has(a.speciesId))species.set(a.speciesId,{id:a.speciesId,element:a.element});}
  return {structure:{schemaVersion:1,atoms,cell,origin,pbc,species:[...species.values()],provenance:{formatId:id,name,sourceCoordinate,sourceUnit,...(sourceCellUnit?{sourceCellUnit}:{}),...(template!==undefined?{template}:{}),...(sourceFrame?{sourceFrame}:{}),...(sourceMetadata?{sourceMetadata}:{}),...(externalId?{externalId}:{})}},warnings,details};
}
// Existing S stores a display cell even when the scientific input has no lattice.
export function toViewerGeometry(structure){
  const atoms=structure.atoms.map(a=>{
    const {element:e,position,occupancy,label,disorderGroup,disorderAssembly}=a;
    const row={symbol:e,position:position.slice()};
    for(const [k,v] of Object.entries({occupancy,label,disorderGroup,disorderAssembly}))if(v!==undefined)row[k]=v;
    if(structure.provenance.formatId==='openmx'){
      row.openmxSpecies=a.speciesId;row.openmxElement=e;
      if(a.properties?.initialSpin)row.openmxInitialSpin=a.properties.initialSpin.value.slice();
    }
    if(['vasp','qe','vasp-xml','vasp-outcar','qe-xml','qe-out','optimade'].includes(structure.provenance.formatId)){
      const sp=structure.species.find(s=>s.id===a.speciesId);
      if(sp)row.ioSpecies={...sp,formatId:structure.provenance.formatId.startsWith('vasp')?'vasp':structure.provenance.formatId==='optimade'?'optimade':'qe'};
      if(a.properties?.constraint)row.ioConstraint={...a.properties.constraint,value:a.properties.constraint.value.slice()};
    }
    return row;
  });
  if(structure.cell)return {atoms,cell:cloneCell(structure.cell),origin:structure.origin.slice()};
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const a of atoms)for(let k=0;k<3;k++){min[k]=Math.min(min[k],a.position[k]);max[k]=Math.max(max[k],a.position[k]);}
  const sizes=min.map((v,k)=>Math.max(6,max[k]-v+5));
  return {atoms,cell:sizes.map((v,k)=>sizes.map((_,j)=>j===k?v:0)),origin:min.map(v=>v-2.5)};
}
function exportAtoms(snapshot){
  return snapshot.atoms.map(a=>{
    const symbol=element(a.element??a.symbol);
    if(!vec(a.position))throw Error('Invalid export position');
    const row={...a,symbol,position:a.position.slice()};
    const sp=snapshot.species?.find(s=>s.id===a.speciesId),sourceFormat=sp?.formatId??snapshot.provenance?.formatId;
    if(a.speciesId&&sourceFormat==='openmx'){
      row.openmxSpecies=sp?.label??a.speciesId;row.openmxElement=symbol;
    }
    if(a.properties?.initialSpin)row.openmxInitialSpin=a.properties.initialSpin.value;
    if(sp&&['vasp','qe','vasp-xml','vasp-outcar','qe-xml','qe-out','optimade'].includes(sourceFormat)){
      row.ioSpecies={...sp,formatId:sourceFormat.startsWith('vasp')?'vasp':sourceFormat==='optimade'?'optimade':'qe'};
    }
    if(a.properties?.constraint)row.ioConstraint=a.properties.constraint;
    return row;
  });
}
const artifact=(name,mime,text)=>({name,mime,text});
function lossWarnings(atoms,warnings,id){
  if(atoms.some(a=>a.ioSpecies&&a.ioSpecies.formatId!==id))diag(warnings,'io-species-loss','Original format-specific species groups, labels, masses or pseudopotentials may not be represented in this output.');
  if(atoms.some(a=>a.ioConstraint)&&!['vasp','qe'].includes(id))diag(warnings,'constraint-loss','Atomic movement constraints are not represented in this output.');
  if(atoms.some(a=>a.openmxSpecies&&id!=='openmx'))diag(warnings,'species-loss','OpenMX species aliases are not represented in this output.');
  if(atoms.some(a=>a.openmxInitialSpin||a.properties?.initialSpin))diag(warnings,'spin-loss','Initial spin is not written to this geometry output.');
  if(id==='xyz'&&atoms.some(a=>a.occupancy!==undefined&&a.occupancy!==1||a.disorderGroup&&a.disorderGroup!=='.'||a.disorderAssembly&&a.disorderAssembly!=='.'))diag(warnings,'site-loss','XYZ does not preserve occupancy or disorder.');
}
const cifToken=v=>{if(v===null||v===undefined||v==='')return '.';const s=String(v);if(!/^[A-Za-z0-9.+?-]+$/.test(s)||/^(?:data_|loop_|save_|stop_|global_)/i.test(s))throw Error('Unsupported CIF export site metadata');return s;};
function writeCIF(snapshot,atoms,warnings){
  if(!snapshot.cell)throw Error('CIF requires an explicit cell');
  const cell=validateCell(snapshot.cell),origin=snapshot.origin;
  if(!vec(origin))throw Error('Invalid CIF origin');
  const [a,b,c]=cell,la=Math.hypot(...a),lb=Math.hypot(...b),lc=Math.hypot(...c),angle=(u,v)=>Math.acos(Math.max(-1,Math.min(1,dot(u,v)/(Math.hypot(...u)*Math.hypot(...v)))))*180/Math.PI,n=x=>x.toFixed(8);
  const group=atoms.some(a=>a.disorderGroup&&a.disorderGroup!=='.'),assembly=atoms.some(a=>a.disorderAssembly&&a.disorderAssembly!=='.');
  const lines=['data_pqviewer_export','# generated by PQViewer WebGL2 Step 29',"_symmetry_space_group_name_H-M    'P 1'",'_symmetry_Int_Tables_number       1',
    '_cell_length_a    '+n(la),'_cell_length_b    '+n(lb),'_cell_length_c    '+n(lc),'_cell_angle_alpha '+n(angle(b,c)),'_cell_angle_beta  '+n(angle(a,c)),'_cell_angle_gamma '+n(angle(a,b)),'','loop_','_atom_site_label','_atom_site_type_symbol','_atom_site_fract_x','_atom_site_fract_y','_atom_site_fract_z','_atom_site_occupancy'];
  if(group)lines.push('_atom_site_disorder_group');if(assembly)lines.push('_atom_site_disorder_assembly');
  const counts=new Map();for(const a of atoms){
    counts.set(a.symbol,(counts.get(a.symbol)||0)+1);
    const f=toFractional(cell,origin,a.position),occ=a.occupancy===undefined?1:a.occupancy;
    if(occ!==null&&(!Number.isFinite(occ)||occ<0||occ>1))throw Error('Invalid CIF export occupancy');
    if(f.some(x=>x<0||x>=1))diag(warnings,'cif-wrap','CIF export wraps periodic images into the unit cell.');
    const t=[a.symbol+counts.get(a.symbol),a.symbol,...f.map(mod1).map(n),occ===null?'?':n(occ)];
    if(group)t.push(cifToken(a.disorderGroup));if(assembly)t.push(cifToken(a.disorderAssembly));lines.push(t.join(' '));
  }
  diag(warnings,'cif-p1','CIF exports P1 geometry with generated labels, not the original symmetry or Cartesian orientation.');
  if(origin.some(x=>x!==0))diag(warnings,'cif-origin','CIF uses fractional coordinates relative to the supplied cell origin.');
  return artifact('pqviewer_structure.cif','chemical/x-cif',lines.join('\n')+'\n');
}

function exportPeriodic(snapshot,atoms,warnings){
  if(!snapshot.cell)throw Error('Periodic geometry export requires a cell');
  const cell=validateCell(snapshot.cell),origin=snapshot.origin;
  if(!vec(origin)||origin.some(x=>Math.abs(x)>1e-10))throw Error('Nonzero cell origin requires an explicit geometry transformation before VASP/QE export');
  if(snapshot.pbc?.some(x=>x!==true))throw Error('VASP/QE export requires explicitly periodic geometry');
  if(!snapshot.pbc)diag(warnings,'viewer-periodicity','Uses the current viewer cell; verify its physical periodicity before using this geometry for a calculation.');
  if(atoms.some(a=>a.occupancy!==undefined&&a.occupancy!==1||a.disorderGroup&&a.disorderGroup!=='.'||a.disorderAssembly&&a.disorderAssembly!=='.'))throw Error('Resolve occupancy/disorder before VASP/QE export');
  for(const a of atoms)if(a.ioSpecies&&a.ioSpecies.element!==a.symbol){delete a.ioSpecies;diag(warnings,'stale-species','Original species metadata was discarded for atoms whose element changed.');}
  return cell;
}
function exportFlags(a,basis){
  const c=a.ioConstraint;
  if(!c)return [true,true,true];
  const f=c.value;
  if(!Array.isArray(f)||f.length!==3||f.some(x=>typeof x!=='boolean'))throw Error('Invalid movement constraint');
  if(c.basis!==basis&&!f.every(x=>x===f[0]))throw Error('Directional constraint basis cannot be converted safely between VASP direct-lattice and QE Cartesian directions');
  return f;
}
const fmt=x=>Number(x.toPrecision(15)).toString();
function writeVASP(snapshot,atoms,warnings,options){
  const cell=exportPeriodic(snapshot,atoms,warnings),mode=String(options.coordinateUnit??'direct').toLowerCase();
  if(!['direct','cartesian'].includes(mode))throw Error('Unsupported VASP export coordinate mode');
  const groups=new Map();
  for(const a of atoms){
    const sp=a.ioSpecies?.formatId==='vasp'?a.ioSpecies:null,key=sp?.id??'element:'+a.symbol;
    if(!groups.has(key))groups.set(key,{symbol:a.symbol,order:sp?.order??Infinity,atoms:[]});
    const g=groups.get(key);if(g.symbol!==a.symbol)throw Error('Conflicting VASP species');g.atoms.push(a);
  }
  const ordered=[...groups.values()].sort((a,b)=>a.order-b.order),selective=atoms.some(a=>a.ioConstraint);
  const lines=['PQViewer geometry','1.0',...cell.map(v=>v.map(fmt).join(' ')),ordered.map(g=>g.symbol).join(' '),ordered.map(g=>g.atoms.length).join(' ')];
  if(selective)lines.push('Selective dynamics');
  lines.push(mode==='direct'?'Direct':'Cartesian');
  for(const g of ordered)for(const a of g.atoms){
    const p=mode==='direct'?toFractional(cell,zero,a.position):a.position;
    lines.push([...p.map(fmt),...(selective?exportFlags(a,'direct-lattice').map(x=>x?'T':'F'):[])].join(' '));
  }
  diag(warnings,'vasp-potcar','Verify POTCAR species order against the exported groups; no POTCAR, velocities or calculation settings are generated.');
  return artifact('POSCAR','text/plain',lines.join('\n')+'\n');
}
function writeQE(snapshot,atoms,warnings,options){
  const cell=exportPeriodic(snapshot,atoms,warnings),unit=String(options.coordinateUnit??'crystal').toLowerCase();
  if(!['crystal','angstrom','bohr'].includes(unit))throw Error('Unsupported QE export coordinate unit');
  const groups=new Map(),labels=[];
  for(const a of atoms){
    const sp=a.ioSpecies?.formatId==='qe'?a.ioSpecies:null,label=sp?.label??a.symbol;
    if(qeElement(label,{elementByLabel:{[label]:a.symbol}})!==a.symbol)throw Error('Invalid QE species');
    const entry={element:a.symbol,mass:sp?.mass??null,pseudopotential:sp?.pseudopotential??null,order:sp?.order??Infinity};
    if(groups.has(label)){const old=groups.get(label);if(old.element!==entry.element||sp&&(old.mass!==entry.mass||old.pseudopotential!==entry.pseudopotential))throw Error('Conflicting QE species label: '+label);}
    else groups.set(label,entry);
    labels.push(label);
  }
  const ordered=[...groups.entries()].sort((a,b)=>a[1].order-b[1].order);
  const lines=['! PQViewer QE geometry-only template v1','! NOT RUNNABLE: supply all required calculation settings and pseudopotentials.','&SYSTEM','  ibrav=0, nat='+atoms.length+', ntyp='+groups.size,'/','ATOMIC_SPECIES'];
  for(const [label,sp] of ordered){
    if(sp.mass!==null&&(!Number.isFinite(sp.mass)||sp.mass<=0))throw Error('Invalid QE species mass');
    if(sp.pseudopotential!==null&&!/^[^\s!'"\\]+$/.test(sp.pseudopotential))throw Error('Invalid QE pseudopotential token');
    if(sp.mass===null||sp.pseudopotential===null)diag(warnings,'qe-species-required','Supply missing atomic masses and pseudopotential files before running pw.x.');
    lines.push([label,sp.mass===null?'MASS_REQUIRED':fmt(sp.mass),sp.pseudopotential??'PSEUDOPOTENTIAL_REQUIRED'].join(' '));
  }
  lines.push('CELL_PARAMETERS angstrom',...cell.map(v=>v.map(fmt).join(' ')),'ATOMIC_POSITIONS '+unit);
  atoms.forEach((a,i)=>{
    const p=unit==='crystal'?toFractional(cell,zero,a.position):unit==='bohr'?a.position.map(x=>x/BOHR):a.position;
    lines.push([labels[i],...p.map(fmt),...(a.ioConstraint?exportFlags(a,'cartesian').map(x=>x?'1':'0'):[])].join(' '));
  });
  diag(warnings,'qe-template','Geometry-only QE template; no CONTROL, electronic cutoffs, k-points or other calculation settings are generated.');
  return artifact('pqviewer_geometry.in','text/plain',lines.join('\n')+'\n');
}

export function writeStructure(snapshot,formatId,options={}){
  if(!byId(formatId)?.write||!Array.isArray(snapshot?.atoms)||!snapshot.atoms.length)throw Error('Invalid structure export');
  const atoms=exportAtoms(snapshot),warnings=[];
  lossWarnings(atoms,warnings,formatId);
  if(formatId!=='extxyz'&&(atoms.some(a=>a.properties?.extxyzColumns)||snapshot.provenance?.sourceMetadata?.length))diag(warnings,'extxyz-attribute-loss','Output omits ExtXYZ source columns and header attributes.');
  let output;
  if(formatId==='xyz'){
    if(snapshot.cell)diag(warnings,'xyz-cell-loss','XYZ does not preserve lattice, origin or periodicity.');
    output=artifact('pqviewer_structure.xyz','chemical/x-xyz',[String(atoms.length),'generated by PQViewer WebGL2 Step 27',...atoms.map(a=>[a.symbol,...a.position.map(x=>x.toFixed(10))].join(' '))].join('\n')+'\n');
  }else if(formatId==='extxyz'){
    if(snapshot.origin&&(!vec(snapshot.origin)||snapshot.origin.some(x=>x!==0)))throw Error('ExtXYZ export requires zero origin');
    const cell=snapshot.cell?validateCell(snapshot.cell):null;
    const pbc=options.pbc??snapshot.pbc;
    if(pbc&&(!Array.isArray(pbc)||pbc.length!==3||pbc.some(x=>x!==true&&x!==false&&x!==null)))throw Error('Invalid ExtXYZ PBC');
    if(!cell&&pbc?.some(x=>x===true))throw Error('ExtXYZ periodic export requires a cell');
    const header=[...(cell?['Lattice="'+cell.flat().map(fmt).join(' ')+'"']:[]),'Properties=species:S:1:pos:R:3'];
    if(pbc?.every(x=>typeof x==='boolean'))header.push('pbc="'+pbc.map(x=>x?'T':'F').join(' ')+'"');
    else if(cell)throw Error('Specify all three PBC flags for ExtXYZ cell export (snapshot.pbc or options.pbc)');
    else diag(warnings,'extxyz-pbc-unknown','No explicit PBC supplied for a cell-free structure; ExtXYZ readers default to nonperiodic.');
    if(atoms.some(a=>a.properties?.extxyzColumns)||snapshot.provenance?.sourceMetadata?.length)diag(warnings,'extxyz-attribute-loss','Geometry-only ExtXYZ export omits source columns and header attributes.');
    if(atoms.some(a=>a.occupancy!==undefined&&a.occupancy!==1||a.disorderGroup&&a.disorderGroup!=='.'||a.disorderAssembly&&a.disorderAssembly!=='.'))diag(warnings,'site-loss','Geometry-only ExtXYZ export omits occupancy/disorder.');
    output=artifact('pqviewer_structure.extxyz','text/plain',[String(atoms.length),header.join(' '),...atoms.map(a=>[a.symbol,...a.position.map(fmt)].join(' '))].join('\n')+'\n');
  }else if(formatId==='cif')output=writeCIF(snapshot,atoms,warnings);
  else if(formatId==='vasp')output=writeVASP(snapshot,atoms,warnings,options);
  else if(formatId==='qe')output=writeQE(snapshot,atoms,warnings,options);
  else if(formatId==='optimade')output=writeOptimade(snapshot,atoms,warnings,options);
  else{
    if(!snapshot.cell)throw Error('OpenMX template requires an explicit cell');
    if(atoms.some(a=>a.disorderAssembly&&a.disorderAssembly!=='.'))throw Error('Unresolved disorder assembly');
    diag(warnings,'openmx-template','Geometry-only OpenMX template; calculation conditions and initial spin are not written.');
    output=artifact('pqviewer_geometry.dat','text/plain',writeOpenMXGeometry({atoms,cell:snapshot.cell,origin:snapshot.origin,coordinateUnit:options.coordinateUnit??'ANG',cellUnit:options.cellUnit??'ANG'}));
  }
  return {artifact:output,warnings};
}
