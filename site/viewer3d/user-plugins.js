// SPDX-License-Identifier: MPL-2.0
// User extension controller: the existing PluginHost remains the lifecycle owner.
import {openPluginStore,readPluginZip,validateExternalManifest} from "../src/core/plugin-package.js";
import {startIsolatedPlugin} from "../src/core/plugin-sandbox.js";
import {validate} from "../src/core/host.js";
import {validateJSONTree} from "../src/core/input-validation.js";
import {setUserPluginManifests,setPluginEnabled,pluginEnabledPreference,userPanelId,refreshPluginPanel} from "./plugin-panel.js";
const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
const requireText=(v,n=80)=>{if(typeof v!=="string"||!v.trim()||v.length>n)throw Error("Invalid plugin label");return v;};
const keyOK=k=>typeof k==="string"&&/^[a-z][a-z0-9-]{0,63}$/.test(k);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function json(value,limit=65536){validateJSONTree(value,8192);const text=JSON.stringify(value);if(typeof text!=="string"||text.length>limit)throw Error("Plugin result exceeds JSON budget");return JSON.parse(text);}
function scalarSchema(s){
 if(!plain(s)||!["number","integer","boolean","string"].includes(s.type))throw Error("Unsupported parameter type");
 const out={type:s.type};
 if(s.type==="number"||s.type==="integer"){
  for(const k of ["minimum","maximum"])if(s[k]!==undefined){if(!Number.isFinite(s[k]))throw Error("Invalid numeric bound");out[k]=s[k];}
  if(out.minimum!==undefined&&out.maximum!==undefined&&out.minimum>out.maximum)throw Error("Invalid parameter range");
 }else if(s.type==="string"){out.maxLength=Math.min(1024,Number.isSafeInteger(s.maxLength)&&s.maxLength>=0?s.maxLength:256);if(s.enum!==undefined){if(!Array.isArray(s.enum)||!s.enum.length||s.enum.length>64||s.enum.some(v=>typeof v!=="string"||v.length>out.maxLength))throw Error("Invalid parameter enum");out.enum=[...s.enum];}}
 return out;
}
function commandSchema(s){if(!plain(s)||s.type!=="object"||!plain(s.properties)||Object.keys(s.properties).length>32)throw Error("Expected bounded object command schema");const properties={};for(const [k,v] of Object.entries(s.properties)){if(!keyOK(k))throw Error("Invalid command parameter key");properties[k]=scalarSchema(v);}const required=s.required??[];if(!Array.isArray(required)||required.some(k=>!Object.hasOwn(properties,k)))throw Error("Invalid required keys");return {type:"object",properties,required:[...required],additionalProperties:false};}
export function createUserPlugins({host,root,owner,readSelection,fieldAccess,canRead=()=>!owner.isBlocked(),sync,status}){
 const records=new Map(),commands=new Map(),panelControls=new Map();let store=null,busy=false;
 const warn=e=>status("User Plugins: "+String(e?.message||e));
 const list=()=>[...records.values()].map(r=>r.manifest);
 const refresh=()=>setUserPluginManifests(list());
 const descriptor=(id)=>records.get(id);
 function validateDependencies(m){
  const all=new Map(host.manifests().map(v=>[v.id,v]));all.set(m.id,m);const done=new Set(),path=new Set();
  function visit(id){if(path.has(id))throw Error("Plugin dependency cycle");if(done.has(id))return;const row=all.get(id);if(!row)throw Error("Missing plugin dependency "+id);path.add(id);for(const d of row.dependencies){if(all.get(d.id)?.version!==d.version)throw Error("Dependency version mismatch: "+d.id);visit(d.id);}path.delete(id);done.add(id);}
  visit(m.id);
  for(const r of all.values())if(r.id!==m.id&&r.dependencies.some(d=>d.id===m.id&&d.version!==m.version))throw Error("Installed dependent requires another version");
 }
 function addRecord(row){const m=validateExternalManifest(row.manifest);host.discover([{manifest:m,load:async()=>({activate:ctx=>activate(m,ctx)})}]);records.set(m.id,{...row,manifest:m});}
 function isEnabled(id){return records.has(id)&&pluginEnabledPreference(root,id);}
 async function execute(id,args,expected=owner.readRevision()){
  const d=commands.get(id);if(!d||!isEnabled(d.pluginId)||!host.activeIds().includes(d.pluginId))throw Error("Plugin command unavailable");
  const field=records.get(d.pluginId)?.manifest.capabilities.includes("field.grid.read");
  if((field?!canRead():owner.isBlocked())||!same(expected,owner.readRevision()))throw Error("Busy or stale scene");
  const fieldRevision=field?fieldAccess.revision():null;
  const response=await host.commands.execute(id,json(args));
  if(!same(expected,owner.readRevision())||field&&!same(fieldRevision,fieldAccess.revision()))throw Error("Scene changed during plugin command");
  return response.pluginResult;
 }
 async function activate(m,ctx){
  const row=records.get(m.id);if(!row||row.version!==m.version)throw Error("Plugin record changed");
  const pkg=await store.readPackage(m.id,m.version);if(!pkg||pkg.digest!==row.digest)throw Error("Plugin package unavailable");
  const allowed=new Set(m.capabilities),registered=new Map(),parameters=new Map();let panelSpec=null,runtime=null,activating=true,alive=true;
  const stored=await store.readSettings(m.id),values={};
  ctx.resources.own(()=>{alive=false;});
  const readData=()=>{if(!allowed.has("structure.selection.read")||!isEnabled(m.id)||owner.isBlocked())throw Error("Selection access denied");return readSelection();};
  const handle=async(method,args)=>{
   if(!alive)throw Error("Plugin stopped");
   if(method==="data.describe"&&args?.kind==="field"){if(!allowed.has("field.grid.read")||!isEnabled(m.id)||!canRead())throw Error("Field access denied");return fieldAccess.describe();}
   if(method==="data.read"&&args?.handle?.kind==="field"){if(!allowed.has("field.grid.read")||!isEnabled(m.id)||!canRead())throw Error("Field access denied");return fieldAccess.read(args.handle,args.range);}
   if(method==="data.describe"){const data=readData();return {kind:"StructureSelection",handle:{kind:"selection",revision:data.revision},count:data.atoms.length,unit:"angstrom",basis:"Cartesian"};}
   if(method==="data.read"){const data=readData();if(args?.handle?.kind!=="selection"||!same(args.handle.revision,data.revision))throw Error("Stale or invalid selection handle");return data;}
   if(method==="assets.read"){const name=args?.name;if(typeof name!=="string"||!m.assets.includes(name)||!Object.hasOwn(pkg.assets,name))throw Error("Asset access denied");return pkg.assets[name].slice();}
   if(!activating)throw Error("Registration is limited to activation");
   const a=json(args);
   if(method==="commands.register"){
    if(registered.size>=16||!plain(a)||typeof a.id!=="string"||!a.id.startsWith(m.id+".")||!keyOK(a.id.slice(m.id.length+1))||a.effect!=="read"||registered.has(a.id))throw Error("Unsupported or duplicate plugin command");
    const d={id:a.id,title:requireText(a.title),effect:"read",inputSchema:commandSchema(a.inputSchema)};
    registered.set(d.id,d);ctx.commands.register(d,async input=>{if(!alive||!isEnabled(m.id)||!runtime)throw Error("Plugin unavailable");return {result:{pluginResult:json(await runtime.invoke(d.id,input))}};});
    commands.set(d.id,{...d,pluginId:m.id});ctx.resources.own(()=>commands.delete(d.id));return true;
   }
   if(method==="parameters.register"){
    if(parameters.size>=32||!keyOK(a.key)||parameters.has(a.key))throw Error("Invalid plugin parameter");
    const schema={...scalarSchema(a.schema),label:requireText(a.schema.label||a.key),level:["basic","advanced","expert"].includes(a.schema.level)?a.schema.level:"basic"};
    validate(schema,a.schema.default);schema.default=a.schema.default;let value=schema.default;
    if(Object.hasOwn(stored,a.key))try{validate(schema,stored[a.key]);value=stored[a.key];}catch{}
    values[a.key]=value;parameters.set(a.key,schema);ctx.parameters.register(m.id+"."+a.key,{...schema,controlId:userPanelId(m.id)+"-"+a.key,key:a.key,scope:[]});return value;
   }
   if(method==="ui.registerPanel"){
    if(panelSpec||!plain(a)||!Array.isArray(a.actions)||a.actions.length<1||a.actions.length>12)throw Error("Invalid plugin panel");
    panelSpec={title:requireText(a.title),actions:a.actions.map(x=>{if(!plain(x)||typeof x.command!=="string"||!x.command.startsWith(m.id+"."))throw Error("Invalid panel action");return {label:requireText(x.label),command:x.command};})};return true;
   }
   throw Error("Unsupported plugin SDK operation");
  };
  runtime=await startIsolatedPlugin({id:m.id,code:pkg.code,handle});ctx.resources.own(()=>runtime.dispose());activating=false;
  if(panelSpec){for(const a of panelSpec.actions){const d=registered.get(a.command);if(!d)throw Error("Panel references unknown command");for(const key of d.inputSchema.required)if(!parameters.has(key))throw Error("Missing panel parameter "+key);}
   const doc=root.ownerDocument,group=doc.createElement("div");group.id=userPanelId(m.id);group.className="grp grpCollapsed pqvPluginUiFiltered";
   const h=doc.createElement("h4"),toggle=doc.createElement("button");toggle.type="button";toggle.className="grpToggle";toggle.textContent="+";h.append(toggle,doc.createTextNode(panelSpec.title));group.append(h);
   h.onclick=()=>{const closed=group.classList.toggle("grpCollapsed");toggle.textContent=closed?"+":"−";};
   const grid=doc.createElement("div");grid.className="grid";group.append(grid);
   const output=doc.createElement("pre");output.id=group.id+"-result";output.className="status";output.style.whiteSpace="pre-wrap";output.textContent="Ready";
   for(const [key,s] of parameters){const label=doc.createElement("label");label.textContent=s.label+" ";const el=doc.createElement(s.enum?"select":"input");el.id=group.id+"-"+key;el.dataset.pqvUserSetting='1';if(s.enum){for(const choice of s.enum){const o=doc.createElement("option");o.value=choice;o.textContent=choice;el.append(o);}}else el.type=s.type==="boolean"?"checkbox":s.type==="string"?"text":"number";if(s.type==="boolean")el.checked=values[key];else el.value=String(values[key]);if(s.minimum!==undefined)el.min=String(s.minimum);if(s.maximum!==undefined)el.max=String(s.maximum);if(s.type==="number")el.step="any";if(s.type==="integer")el.step="1";if(s.type==="string"&&!s.enum)el.maxLength=s.maxLength;
    const apply=async v=>{validate(s,v);const next={...values,[key]:v};await store.saveSettings(m.id,next);values[key]=v;if(s.type==="boolean")el.checked=v;else el.value=String(v);};
    panelControls.set(el.id,{pluginId:m.id,kind:"setting",apply});ctx.resources.own(()=>panelControls.delete(el.id));
    el.onchange=async()=>{try{await apply(s.type==="boolean"?el.checked:s.type==="number"||s.type==="integer"?el.valueAsNumber:el.value);}catch(e){output.textContent=e.message;if(s.type==="boolean")el.checked=values[key];else el.value=String(values[key]);}};
    label.append(el);grid.append(label);
   }
   for(const [i,a] of panelSpec.actions.entries()){const b=doc.createElement("button");b.id=group.id+"-action-"+i;b.type="button";b.dataset.pqvUserCommand="1";b.textContent=a.label;const apply=async()=>{if(b.disabled)throw Error("Plugin command busy");b.disabled=true;try{const input={},d=registered.get(a.command);for(const key of Object.keys(d.inputSchema.properties))if(Object.hasOwn(values,key))input[key]=values[key];output.textContent=JSON.stringify(await execute(a.command,input),null,2);}finally{b.disabled=false;}};
   panelControls.set(b.id,{pluginId:m.id,kind:"command",apply});ctx.resources.own(()=>panelControls.delete(b.id));b.onclick=()=>apply().catch(e=>{output.textContent=e.message;});grid.append(b);}
   grid.append(output);root.append(group);ctx.resources.own(()=>group.remove());refreshPluginPanel(root);
  }
 }
 async function init(){try{store=await openPluginStore();for(const row of await store.list())try{addRecord(row);}catch(e){warn(e);}refresh();}catch(e){warn(e);}return !!store;}
 const chooseFile=()=>new Promise(resolve=>{const input=document.createElement("input");input.type="file";input.accept=".zip,application/zip";input.hidden=true;document.body.append(input);const done=file=>{input.remove();resolve(file||null);};input.onchange=()=>done(input.files[0]);input.oncancel=()=>done(null);input.click();});
 async function rollback(id){const r=records.get(id);if(!r?.previous)return false;const m=await store.restore(id,r.version,r.previous);host.remove(id);const prior=(await store.list()).find(x=>x.id===id);addRecord(prior);refresh();return !!m;}
 async function activationFailed(id,error){if(!records.has(id))return;setPluginEnabled(root,id,false);try{if(await rollback(id)){setPluginEnabled(root,id,true);try{await host.activate(id);status("Plugin update failed; previous version restored.");return true;}catch(e){setPluginEnabled(root,id,false);warn(e);}}else warn(error);}catch(e){warn(e);}}
 async function action(kind,id){
  if(busy)return;if(!store){warn(Error("Plugin storage unavailable"));return;}busy=true;
  try{
   if(kind==="details"){const r=descriptor(id);if(!r)throw Error("Unknown plugin");window.alert(r.manifest.name+" v"+r.version+"\n"+r.source+"\nLicense: "+r.manifest.license+"\nCapabilities: "+(r.manifest.capabilities.join(", ")||"none")+"\nTrust only reviewed packages.");return;}
   if(kind==="install"||kind==="update"){
    const file=await chooseFile();if(!file)return;const pkg=await readPluginZip(file),m=pkg.manifest,old=records.get(m.id);
    if(kind==="install"&&old||kind==="update"&&(!old||m.id!==id))throw Error("Use Update for the same installed plugin ID");
    validateDependencies(m);
    if(!window.confirm("Install trusted local plugin?\n"+m.name+" v"+m.version+"\nSource: "+pkg.source+"\nLicense: "+m.license+"\nData permissions: "+(m.capabilities.join(", ")||"none")+"\nOnly install code you trust."))return;
    const enabled=old&&isEnabled(m.id);
    if(old){if(host.manifests().some(x=>x.id!==id&&x.dependencies.some(d=>d.id===id)&&host.activeIds().includes(x.id)))throw Error("Active dependent; disable it first");setPluginEnabled(root,id,false);await sync();if(host.activeIds().includes(id))throw Error("Plugin is in use");}
    try{await store.put(pkg,old?.version??null);}catch(e){if(enabled){setPluginEnabled(root,id,true);await sync();}throw e;}
    if(old)host.remove(id);const row=(await store.list()).find(x=>x.id===m.id);addRecord(row);refresh();
    if(enabled){setPluginEnabled(root,m.id,true);await sync();}if(records.get(m.id)?.version===m.version&&(!enabled||host.activeIds().includes(m.id)))status("Installed "+m.name+" v"+m.version);return;
   }
   if(kind==="remove"){
    const r=descriptor(id);if(!r)throw Error("Unknown plugin");
    if(host.manifests().some(x=>x.id!==id&&x.dependencies.some(d=>d.id===id)))throw Error("Remove dependent plugins first");
    if(!window.confirm("Remove "+r.manifest.name+"?"))return;const keep=window.confirm("Keep saved plugin settings?");
    const enabled=isEnabled(id);setPluginEnabled(root,id,false);await sync();if(host.activeIds().includes(id))throw Error("Plugin is in use");
    try{await store.remove(id,r.version,keep);}catch(e){if(enabled){setPluginEnabled(root,id,true);await sync();}throw e;}
    host.remove(id);records.delete(id);refresh();status("Plugin removed");
   }
  }catch(e){warn(e);}finally{busy=false;}
 }
 return {init,action,activationFailed,list,panel:async(kind,id,value)=>{const c=panelControls.get(id);if(!c||c.kind!==kind||!isEnabled(c.pluginId)||!host.activeIds().includes(c.pluginId))throw Error('Plugin panel unavailable');return c.apply(value);},commands:()=>[...commands.values()].filter(d=>isEnabled(d.pluginId)&&host.activeIds().includes(d.pluginId)).map(d=>{const {pluginId,...desc}=d;return desc;}),execute,has:id=>records.has(id)};
}
