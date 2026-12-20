// Local Blob input is independent of the small CommandRegistry text envelope.
import {detectStructureFormat,readStructure} from './structure-io.js';

export const STRUCTURE_FILE_LIMIT=256*1024*1024;
export const STRUCTURE_BATCH_LIMIT=512*1024*1024;
const DIRECT_LIMIT=4*1024*1024, CHUNK=256*1024, RECORD_LIMIT=16*1024*1024, TOKEN_LIMIT=1024*1024;
const outputIds=new Set(['vasp-xml','qe-xml','vasp-outcar','qe-out','openmx-out']);

async function* chunks(file,alive){
  const decoder=new TextDecoder('utf-8',{fatal:true});
  for(let offset=0;offset<file.size;offset+=CHUNK){
    if(!alive())throw Error('File request cancelled');
    yield decoder.decode(await file.slice(offset,offset+CHUNK).arrayBuffer(),{stream:true});
    // Browser file I/O yields between chunks; cancellation is checked before each read.
  }
  if(!alive())throw Error('File request cancelled');
  yield decoder.decode();
}
function collector(){
  const parts=[];let length=0;
  return {add(s){length+=s.length;if(length>RECORD_LIMIT)throw Error('Structure records exceed 16 Mi UTF-16 code unit projection capacity');parts.push(s);},text:()=>parts.join('')};
}
async function* lines(file,alive){
  let rest='';
  for await(const chunk of chunks(file,alive)){
    const rows=(rest+chunk).split('\n');rest=rows.pop();
    if(rest.length>TOKEN_LIMIT||rows.some(s=>s.length>TOKEN_LIMIT))throw Error('Output line exceeds 1 MiB capacity');
    for(const row of rows)yield row.replace(/\r$/,'');
  }
  if(rest)yield rest.replace(/\r$/,'');
}
// Keep only geometry headers, their bounded rows, species, and completion markers.
// All retained records stay in order so the existing output readers retain frame semantics.
async function projectText(file,alive,maxAtoms){
  const out=collector();let remaining=0,skip=false,nat=0,openmx=false;
  const keep=line=>out.add(line+'\n');
  for await(const line of lines(file,alive)){
    let m;
    if(/^\s*<coordinates\.forces\s*$/i.test(line)){openmx=true;remaining=0;skip=false;keep(line);continue;}
    if(/^\s*coordinates\.forces>\s*$/i.test(line)){openmx=false;keep(line);continue;}
    if(openmx){keep(line);continue;}
    if((m=/ions per type\s*=\s*([0-9 \t]+)/i.exec(line))){
      nat=m[1].trim().split(/\s+/).reduce((n,x)=>n+Number(x),0);
      if(!Number.isSafeInteger(nat)||nat<1||nat>maxAtoms)throw Error('Invalid OUTCAR atom count');
      remaining=0;skip=false;keep(line);continue;
    }
    if((m=/number of atoms\/cell\s*=\s*(\d+)/i.exec(line))){
      nat=Number(m[1]);if(!Number.isSafeInteger(nat)||nat<1||nat>maxAtoms)throw Error('Invalid QE output atom count');
      remaining=0;skip=false;keep(line);continue;
    }
    if(/direct lattice vectors\s+reciprocal lattice vectors|crystal axes:.*units of alat/i.test(line)||/^\s*CELL_PARAMETERS\b/i.test(line)){
      remaining=3;skip=false;keep(line);continue;
    }
    if(/position of ions in (fractional|cartesian) coordinates|^\s*POSITION\s+TOTAL-FORCE/i.test(line)){
      remaining=nat;skip=true;keep(line);continue;
    }
    if(/site n\.\s+atom\s+positions\s*\(alat units\)|^\s*ATOMIC_POSITIONS\b/i.test(line)){
      remaining=nat;skip=false;keep(line);continue;
    }
    if(/VRHFIN\s*=|General timing and accounting informations|\bProgram\s+PWSCF\b|lattice parameter\s*\(alat\)|Begin final coordinates|End final coordinates|^\s*JOB DONE\./i.test(line)){
      remaining=0;skip=false;keep(line);continue;
    }
    if(remaining>0){keep(line);if(skip&&/^\s*(?:-+)?\s*$/.test(line))continue;skip=false;remaining--;}
  }
  return out.text();
}
// Incremental XML projection. Only the structural paths are retained; every element
// boundary is checked, including ignored electronic sections. No DTD/entity resolution.
async function projectXml(file,alive){
  const out=collector(),stack=[];let root='',closed=false,buffer='';
  function token(t){
    if(t.startsWith('<!--')||t.startsWith('<?'))return;
    if(t.startsWith('</')){
      const node=stack.pop();
      if(!node||t.slice(2,-1).trim()!==node.qname)throw Error('Unbalanced output XML');
      if(node.keep)out.add(t);
      if(!stack.length)closed=true;
      return;
    }
    if(t.startsWith('<![CDATA[')){if(!stack.length)throw Error('CDATA outside XML root');if(stack.at(-1).full)out.add(t);return;}
    if(t.startsWith('<')){
      const m=/^<([A-Za-z_][\w.:-]*)(?:\s|\/?>)/.exec(t);
      if(!m)throw Error('Malformed XML or forbidden declaration (DTD/entities are not accepted)');
      const qname=m[1],tag=qname.split(':').at(-1),parent=stack.at(-1),depth=stack.length;
      if(depth>=128)throw Error('Output XML depth exceeded');
      if(!depth){if(closed||root)throw Error('Multiple XML roots');root=tag;if(!['modeling','espresso'].includes(root))throw Error('Unsupported calculation XML root');}
      const path=[...stack.map(n=>n.tag),tag].join('/');
      const full=!!parent?.full||(root==='modeling'&&['modeling/atominfo/array','modeling/structure','modeling/calculation/structure'].includes(path))||
        (root==='espresso'&&['espresso/input/atomic_species','espresso/input/atomic_structure','espresso/step/atomic_structure','espresso/output/atomic_structure','espresso/exit_status'].includes(path));
      const keep=full||depth===0||['modeling/atominfo','modeling/calculation','espresso/input','espresso/step','espresso/output'].includes(path);
      // Validate the syntax of ignored tags as well as kept markup.
      const tail=t.slice(1+qname.length).replace(/\/?>$/,'');
      const attr=/\s+([A-Za-z_][\w.:-]*)\s*=\s*(?:"[^"]*"|'[^']*')/gy,seen=new Set();let i=0;
      while(i<tail.length){attr.lastIndex=i;const a=attr.exec(tail);if(!a){if(tail.slice(i).trim())throw Error('Malformed XML attribute');break;}if(seen.has(a[1]))throw Error('Duplicate XML attribute');seen.add(a[1]);i=attr.lastIndex;}
      if(keep)out.add(t);
      if(!t.endsWith('/>'))stack.push({qname,tag,keep,full});
      else if(!depth)closed=true;
      return;
    }
    if(!stack.length&&t.trim())throw Error('Invalid text outside XML document');
    if(stack.at(-1)?.full)out.add(t);
  }
  // Find a complete markup token without interpreting '>' in quoted attributes.
  function endTag(s,start){
    if(s.startsWith('<!--',start)){const i=s.indexOf('-->',start+4);return i<0?-1:i+3;}
    if(s.startsWith('<![CDATA[',start)){const i=s.indexOf(']]>',start+9);return i<0?-1:i+3;}
    if(s.startsWith('<?',start)){const i=s.indexOf('?>',start+2);return i<0?-1:i+2;}
    let quote='';
    for(let i=start+1;i<s.length;i++){
      const c=s[i];
      if(quote){if(c===quote)quote='';}
      else if(c==='"'||c==="'")quote=c;
      else if(c==='>')return i+1;
    }
    return -1;
  }
  for await(const chunk of chunks(file,alive)){
    buffer+=chunk;let i=0;
    while(i<buffer.length){
      const j=buffer.indexOf('<',i);
      if(j<0){token(buffer.slice(i));i=buffer.length;break;}
      if(j>i)token(buffer.slice(i,j));
      const end=endTag(buffer,j);
      if(end<0){i=j;break;}
      token(buffer.slice(j,end));i=end;
    }
    buffer=buffer.slice(i);
    if(buffer.length>TOKEN_LIMIT)throw Error('XML markup exceeds 1 MiB capacity');
  }
  if(buffer||stack.length||!closed)throw Error('Incomplete or malformed output XML');
  return out.text();
}

/** Read a local Blob into the common, detached structure DTO; no model writes. */
export async function readStructureBlob(file,{name=file.name||'loaded',formatId,alive=()=>true,maxAtoms=2000,...options}={}){
  if(!file||typeof file.slice!=='function'||!Number.isSafeInteger(file.size)||file.size>STRUCTURE_FILE_LIMIT)throw Error('Local structure file exceeds 256 MiB limit');
  if(!alive())throw Error('File request cancelled');
  const head=await file.slice(0,CHUNK).text();let id=formatId;
  if(!id){try{id=detectStructureFormat(name,head);}catch(e){if(!/\.out$/i.test(name))throw e;}}
  if(!formatId&&/\.out$/i.test(name)&&!outputIds.has(id))id=undefined;
  let text;
  if(id==='vasp-xml'||id==='qe-xml')text=await projectXml(file,alive);
  else if(outputIds.has(id)||!id){
    text=await projectText(file,alive,maxAtoms);
    id??=detectStructureFormat(name,text);
    if(!outputIds.has(id))throw Error('Unrecognized calculation output');
  }else{
    if(file.size>DIRECT_LIMIT)throw Error('Large structure input exceeds 4 MiB; streamed calculation outputs only');
    text=await file.text();
  }
  if(!alive())throw Error('File request cancelled');
  return readStructure(text,{name,formatId:id,maxAtoms,...options});
}
