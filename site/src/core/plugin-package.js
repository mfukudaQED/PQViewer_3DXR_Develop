// SPDX-License-Identifier: MPL-2.0
// Local, bounded ZIP packages. No code is evaluated during installation.
const MiB=1024*1024, MAX_ZIP=20*MiB, MAX_EXPANDED=64*MiB, MAX_ENTRIES=512;
const decoder=new TextDecoder("utf-8",{fatal:true});
const allowedTypes=new Set(["Analysis","Transform","Tool"]);
const allowedCapabilities=new Set(["structure.selection.read","field.grid.read"]);
const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
const safePath=s=>typeof s==="string"&&s.length<=240&&/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(s)&&s.split("/").every(x=>x!=="."&&x!==".."&&!["__proto__","constructor","prototype"].includes(x));
const fail=message=>{throw Error(message);};
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let k=0;k<8;k++)i=(i&1)?0xedb88320^(i>>>1):i>>>1;return i>>>0;});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
async function inflate(bytes,expected,method){
 if(method===0){if(bytes.length!==expected)fail("ZIP size mismatch");return bytes.slice();}
 if(method!==8)fail("Unsupported ZIP compression");
 const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
 const result=new Uint8Array(expected);let pos=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(pos+value.length>expected)fail("ZIP expansion limit exceeded");result.set(value,pos);pos+=value.length;}}
 finally{await reader.cancel().catch(()=>{});}
 if(pos!==expected)fail("ZIP expanded size mismatch");return result;
}
export function validateExternalManifest(m){
 if(!plain(m)||typeof m.id!=="string"||!/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/.test(m.id)||m.id.length>96||m.id.startsWith("pqviewer.")||
 typeof m.name!=="string"||!m.name.trim()||m.name.length>80||typeof m.version!=="string"||!/^\d+\.\d+\.\d+$/.test(m.version)||m.apiVersion!=="^1.0.0"||
 (m.schemaVersion!==undefined&&m.schemaVersion!==1&&m.schemaVersion!==2)||typeof m.entry!=="string"||!m.entry.startsWith("./")||!safePath(m.entry.slice(2))||!/^\.\/[a-zA-Z0-9_/-]+\.js$/.test(m.entry)||
 !Array.isArray(m.types)||!m.types.length||m.types.some(t=>!allowedTypes.has(t))||
 !Array.isArray(m.dependencies)||m.dependencies.length>32||m.dependencies.some(d=>!plain(d)||typeof d.id!=="string"||!/^\d+\.\d+\.\d+$/.test(d.version))||
 typeof m.license!=="string"||!m.license.trim()||m.license.length>128)fail("Unsupported or invalid plugin manifest");
 const caps=m.capabilities??[];
 if(!Array.isArray(caps)||caps.some(c=>!allowedCapabilities.has(c))||new Set(caps).size!==caps.length)fail("Unsupported plugin capability");
 const assets=m.assets??[];
 if(!Array.isArray(assets)||assets.length>MAX_ENTRIES||assets.some(a=>!safePath(a))||new Set(assets).size!==assets.length)fail("Invalid plugin assets");
 // Keep only supported declarations; the installed default is always OFF.
 return {id:m.id,name:m.name,version:m.version,apiVersion:m.apiVersion,entry:m.entry,types:[...m.types],dependencies:m.dependencies.map(d=>({id:d.id,version:d.version})),license:m.license,capabilities:[...caps],assets:[...assets],activation:{onStartup:true},schemaVersion:m.schemaVersion??1};
}
export async function readPluginZip(file){
 if(!file||file.size>MAX_ZIP||file.size<22)fail("ZIP file exceeds size limit or is invalid");
 const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer),u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
 let end=-1;for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===b.length){end=i;break;}
 if(end<0||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))fail("Invalid or multi-volume ZIP");
 const count=u16(end+10),size=u32(end+12),offset=u32(end+16);
 if(count<1||count>MAX_ENTRIES||offset+size!==end)fail("ZIP central directory limit or mismatch");
 const records=[],seen=new Set(),ranges=[];let pos=offset,total=0;
 for(let i=0;i<count;i++){
  if(pos+46>end||u32(pos)!==0x02014b50)fail("Invalid ZIP directory");
  const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),packed=u32(pos+20),expanded=u32(pos+24),nl=u16(pos+28),extra=u16(pos+30),comment=u16(pos+32),attr=u32(pos+38),local=u32(pos+42);
  const next=pos+46+nl+extra+comment;if(next>end||u16(pos+34)||(flags&~0x080e)!==0||![0,8].includes(method)||((attr>>>16)&0xf000)===0xa000)fail("Unsupported ZIP entry");
  const raw=decoder.decode(b.subarray(pos+46,pos+46+nl)),directory=raw.endsWith("/"),name=directory?raw.slice(0,-1):raw;
  if(!safePath(name)||seen.has(name))fail("Unsafe or duplicate ZIP path");seen.add(name);pos=next;
  total+=expanded;if(total>MAX_EXPANDED||expanded>MAX_EXPANDED||directory&&(packed||expanded))fail("ZIP expansion limit exceeded");
  if(local+30>offset||u32(local)!==0x04034b50||u16(local+6)!==flags||u16(local+8)!==method)fail("ZIP local header mismatch");
  const n=u16(local+26),e=u16(local+28),data=local+30+n+e;
  if(data+packed>offset||decoder.decode(b.subarray(local+30,local+30+n))!==raw)fail("ZIP local path mismatch");
  ranges.push([local,data+packed]);if(!directory)records.push({name,data,packed,expanded,method,crc});
 }
 if(pos!==end)fail("ZIP directory length mismatch");
 ranges.sort((a,b)=>a[0]-b[0]);for(let i=1;i<ranges.length;i++)if(ranges[i][0]<ranges[i-1][1])fail("Overlapping ZIP entries");
 const extract=async r=>{if(!r)fail("Missing ZIP entry");const bytes=await inflate(b.subarray(r.data,r.data+r.packed),r.expanded,r.method);if(crc32(bytes)!==r.crc)fail("ZIP CRC mismatch");return bytes;};
 const mf=records.find(r=>r.name==="plugin.json");if(!mf||mf.expanded>128*1024)fail("Missing or oversized plugin.json");
 const manifest=validateExternalManifest(JSON.parse(decoder.decode(await extract(mf))));
 const entry=records.find(r=>r.name===manifest.entry.slice(2));if(!entry||entry.expanded>4*MiB)fail("Missing or oversized bundled entry");
 const code=decoder.decode(await extract(entry)),assets={};
 for(const name of manifest.assets)assets[name]=await extract(records.find(r=>r.name===name));
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");
 return {manifest,code,assets,digest,source:String(file.name||"local ZIP").slice(0,240)};
}
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||Error("Plugin storage request failed"));});
const completed=t=>new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=t.onerror=()=>reject(t.error||Error("Plugin storage transaction failed"));});
export async function openPluginStore(){
 const r=indexedDB.open("pqviewer-3dxr-develop-plugins",1);
 r.onupgradeneeded=()=>{const db=r.result;db.createObjectStore("installed",{keyPath:"id"});db.createObjectStore("packages",{keyPath:["id","version"]});db.createObjectStore("settings",{keyPath:"id"});};
 const db=await request(r);db.onversionchange=()=>db.close();
 async function read(store,key){const t=db.transaction(store,"readonly"),done=completed(t),value=await request(t.objectStore(store).get(key));await done;return value;}
 async function list(){const t=db.transaction("installed","readonly"),done=completed(t),rows=await request(t.objectStore("installed").getAll());await done;return rows;}
 async function put(pkg,expected=null){const m=pkg.manifest,t=db.transaction(["installed","packages"],"readwrite"),done=completed(t),i=t.objectStore("installed"),p=t.objectStore("packages");
  try{const old=await request(i.get(m.id));if((old?.version??null)!==expected)fail("Plugin changed in another tab; reload");if(old&&old.version===m.version)fail("Choose a different version for update");p.put({...pkg,id:m.id,version:m.version});i.put({id:m.id,version:m.version,manifest:m,source:pkg.source,digest:pkg.digest,previous:old?.version??null});await done;}
  catch(e){try{t.abort();}catch{}await done.catch(()=>{});throw e;}}
 async function restore(id,expected,previous){const t=db.transaction(["installed","packages"],"readwrite"),done=completed(t),i=t.objectStore("installed"),p=t.objectStore("packages");try{const old=await request(i.get(id));if(old?.version!==expected||old.previous!==previous)fail("Plugin changed in another tab; reload");const pkg=await request(p.get([id,previous]));if(!pkg)fail("Previous package unavailable");i.put({id,version:previous,manifest:pkg.manifest,source:pkg.source,digest:pkg.digest,previous:null});p.delete([id,expected]);await done;return pkg.manifest;}catch(e){try{t.abort();}catch{}await done.catch(()=>{});throw e;}}
 async function remove(id,expected,keepSettings=true){const t=db.transaction(["installed","packages","settings"],"readwrite"),done=completed(t),i=t.objectStore("installed"),p=t.objectStore("packages");try{const old=await request(i.get(id));if(old?.version!==expected)fail("Plugin changed in another tab; reload");i.delete(id);const keys=await request(p.getAllKeys(IDBKeyRange.bound([id,""],[id,"\uffff"])));for(const key of keys)p.delete(key);if(!keepSettings)t.objectStore("settings").delete(id);await done;}catch(e){try{t.abort();}catch{}await done.catch(()=>{});throw e;}}
 async function saveSettings(id,values){const t=db.transaction("settings","readwrite"),done=completed(t);t.objectStore("settings").put({id,values});await done;}
 return {list,readPackage:(id,version)=>read("packages",[id,version]),readSettings:async id=>(await read("settings",id))?.values||{},saveSettings,put,restore,remove};
}
