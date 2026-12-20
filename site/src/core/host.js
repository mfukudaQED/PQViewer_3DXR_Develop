// Minimal trusted-plugin host. No DOM or rendering dependencies.
const clone = x => structuredClone(x);
export class ResourceScope {
  #items=[]; #closed=false;
  own(dispose) { if(this.#closed) throw Error("Scope closed"); this.#items.push(dispose); return dispose; }
  dispose() { if(this.#closed)return; this.#closed=true; const errors=[]; for(const f of this.#items.reverse())try{f()}catch(e){errors.push(e)} this.#items=[]; return errors; }
}
export function validate(schema,value,path="$") {
  if(!schema)throw Error("Missing schema");
  if(schema.enum && !schema.enum.includes(value))throw Error(path+": invalid choice");
  const t=schema.type;
  if(t==="object"){
    if(!value || typeof value!=="object" || Array.isArray(value) || Object.getPrototypeOf(value)!==Object.prototype)throw Error(path+": expected object");
    for(const k of schema.required||[])if(!Object.hasOwn(value,k))throw Error(path+": missing "+k);
    for(const [k,v] of Object.entries(value)){
      if(["__proto__","constructor","prototype"].includes(k))throw Error(path+": forbidden key");
      if(Object.hasOwn(schema.properties||{},k))validate(schema.properties[k],v,path+"."+k);
      else if(schema.additionalProperties===false)throw Error(path+": unknown "+k);
    }
  }else if(t==="array"){
    if(!Array.isArray(value)||value.length<(schema.minItems||0)||value.length>(schema.maxItems??Infinity))throw Error(path+": invalid array");
    if(schema.items)value.forEach((v,i)=>validate(schema.items,v,path+"["+i+"]"));
  }else if(t==="number"||t==="integer"){
    if(!Number.isFinite(value)||(t==="integer"&&!Number.isInteger(value))||value<(schema.minimum??-Infinity)||value>(schema.maximum??Infinity))throw Error(path+": invalid number");
  }else if(t==="string"){
    if(typeof value!=="string"||value.length>(schema.maxLength??Infinity))throw Error(path+": invalid string");
  }else if(t==="boolean" && typeof value!=="boolean")throw Error(path+": expected boolean");
  return value;
}
export class DataStore {
  #assets=new Map(); #bytes=0; #next=0;
  constructor(maxBytes=64*1024*1024){this.maxBytes=maxBytes;}
  put(descriptor,arrays){
    const entries=Object.entries(arrays);
    if(entries.some(([,v])=>!ArrayBuffer.isView(v)||v instanceof DataView))throw Error("Typed arrays required");
    const bytes=entries.reduce((n,[,v])=>n+v.byteLength,0);
    if(bytes>this.maxBytes-this.#bytes)throw Error("Asset budget exceeded; no data were downsampled");
    const id="asset-"+(++this.#next), handle={id,revision:1,byteLength:bytes,arrays:Object.fromEntries(entries.map(([k,v])=>[k,{dtype:v.constructor.name,length:v.length}]))};
    const copy=Object.fromEntries(entries.map(([k,v])=>[k,v.slice()]));
    this.#assets.set(id,{descriptor:clone(descriptor),arrays:copy,handle});this.#bytes+=bytes;return clone(handle);
  }
  read(handle){const a=this.#assets.get(handle.id);if(!a||handle.revision!==a.handle.revision)throw Error("Unknown asset revision");return {descriptor:clone(a.descriptor),arrays:Object.fromEntries(Object.entries(a.arrays).map(([k,v])=>[k,v.slice()]))};}
  remove(handle){const a=this.#assets.get(handle.id);if(a&&a.handle.revision===handle.revision){this.#bytes-=a.handle.byteLength;this.#assets.delete(handle.id);}}
  get bytes(){return this.#bytes;}
}
export class CommandRegistry {
  #commands=new Map();#state={};#revision=0;#listeners=new Set();#busy=false;
  constructor(authorize=(d)=>["read","scene-write","asset-write"].includes(d.effect)){this.authorize=authorize;}
  register(desc,handler){if(!desc.id||this.#commands.has(desc.id)||!desc.inputSchema||!desc.effect)throw Error("Invalid or duplicate command");this.#commands.set(desc.id,{desc:clone(desc),handler});return ()=>this.#commands.delete(desc.id);}
  list(){return [...this.#commands.values()].map(x=>clone(x.desc));}
  snapshot(){return {revision:this.#revision,state:clone(this.#state)};}
  subscribe(f){this.#listeners.add(f);return ()=>this.#listeners.delete(f);}
  // Synchronous commands delegated to an existing committed-state owner.
  // The registry stores descriptors, never a second copy of the owner's state.
  registerOwned(desc,owner,operation){
    if(!owner||typeof owner.readRevision!=="function"||typeof owner.isBlocked!=="function"||
       typeof operation?.validate!=="function"||typeof operation?.apply!=="function")throw Error("Invalid command owner");
    const dispose=this.register(desc,operation.apply);
    Object.assign(this.#commands.get(desc.id),{owner,operation});return dispose;
  }
  executeOwned(id,args,expected){
    const c=this.#commands.get(id);if(!c?.owner)throw Error("Unknown owned command "+id);
    validate(c.desc.inputSchema,args);if(!this.authorize(c.desc,args))throw Error("Permission denied");
    if(this.#busy||c.owner.isBlocked())throw Error("Busy owner");
    const keys=["structureId","revision","stateEpoch"],current=c.owner.readRevision();
    if(!expected||Object.keys(expected).length!==keys.length||
       keys.some(k=>!Object.hasOwn(expected,k)||expected[k]!==current[k]))throw Error("Stale owner revision");
    if(!c.operation.validate(args))throw Error("Invalid owner arguments");
    this.#busy=true;let result;
    try{
      if(c.operation.apply(clone(args))!==undefined)throw Error("Owned command must be synchronous");
      result={status:"ok",ownerRevision:c.owner.readRevision(),command:id};
    }finally{this.#busy=false;}
    for(const f of this.#listeners)try{f(result)}catch(e){console.error("Command listener:",e)}
    return result;
  }
  async execute(id,args={},expectedRevision=this.#revision){
    const c=this.#commands.get(id);if(!c)throw Error("Unknown command "+id);
    if(c.owner)return this.executeOwned(id,args,expectedRevision);
    validate(c.desc.inputSchema,args);if(!this.authorize(c.desc,args))throw Error("Permission denied");
    if(this.#busy||expectedRevision!==this.#revision)throw Error("Stale or busy command");
    this.#busy=true;let prepared;
    try{
      prepared=await c.handler(clone(args),this.snapshot());
      if(expectedRevision!==this.#revision)throw Error("Stale revision");
      if(prepared?.state){const next=clone(prepared.state);prepared.commit?.();this.#state=next;this.#revision++;}
    }catch(e){prepared?.rollback?.();throw e;}finally{this.#busy=false;}
    const result={status:"ok",...this.snapshot(),...(prepared?.result||{})};
    for(const f of this.#listeners)try{f(result)}catch(e){console.error("Command listener:",e)}
    return result;
  }
  async runRecipe(recipe){if(recipe.schemaVersion!==1||!Array.isArray(recipe.steps)||recipe.steps.length>100)throw Error("Invalid recipe");const results=[];for(const step of recipe.steps)results.push(await this.execute(step.command,step.args));return results;}
}
export class PluginHost {
  #active=new Map();#catalog=new Map();#loading=new Map();#stopping=new Map();#leases=new Map();#queue=Promise.resolve();
  constructor({data=new DataStore(),commands=new CommandRegistry()}={}){this.data=data;this.commands=commands;this.parameters=new Map();}
  discover(entries){
    const next=new Map(this.#catalog);
    for(const {manifest:m,load} of entries){
      if(!/^[a-z][a-z0-9.-]+$/.test(m.id)||next.has(m.id)||m.apiVersion!=="^1.0.0"||!/^\d+\.\d+\.\d+$/.test(m.version)||typeof load!=="function"||!/^\.\/[a-zA-Z0-9_/-]+\.js$/.test(m.entry)||m.entry.includes("..")||!Array.isArray(m.types)||!m.license||!Array.isArray(m.dependencies))throw Error("Invalid manifest");
      next.set(m.id,{manifest:clone(m),load});
    }this.#catalog=next;
  }
  manifests(){return [...this.#catalog.values()].map(e=>clone(e.manifest));}
  activeIds(){return [...this.#active.keys()];}
  remove(id){if(this.#active.has(id)||this.#loading.has(id)||this.#stopping.has(id))throw Error('Plugin in use');this.#catalog.delete(id);}
  #checkDependencies(id,path=new Set(),done=new Set()){
    if(path.has(id))throw Error('Dependency cycle');if(done.has(id))return;const e=this.#catalog.get(id);if(!e)throw Error('Unknown plugin '+id);path.add(id);
    for(const d of e.manifest.dependencies){if(this.#catalog.get(d.id)?.manifest.version!==d.version)throw Error('Dependency version mismatch: '+d.id);this.#checkDependencies(d.id,path,done);}path.delete(id);done.add(id);
  }
  leaseStatus(){return [...this.#leases].map(([id,owners])=>({id,requesters:[...owners]}));}
  #serial(fn){const task=this.#queue.then(fn);this.#queue=task.catch(()=>{});return task;}
  #closure(id){this.#checkDependencies(id);const ids=new Set();const visit=k=>{if(ids.has(k))return;for(const d of this.#catalog.get(k).manifest.dependencies)visit(d.id);ids.add(k);};visit(id);return ids;}
  #leaseKey(id,requester){if(typeof requester!=="string"||!requester)throw Error("Invalid plugin requester");return JSON.stringify([id,requester]);}
  async #collect(){for(const id of [...this.#active.keys()].reverse())if(!this.#leases.get(id)?.size)await this.#stop(id);}
  acquire(id,requester="default"){return this.#serial(async()=>{
    const closure=this.#closure(id),key=this.#leaseKey(id,requester),added=[];
    try{
      for(const k of closure){let owners=this.#leases.get(k);if(!owners)this.#leases.set(k,owners=new Set());if(!owners.has(key)){owners.add(key);added.push(k);}}
      await this.#ensure(id);
    }catch(error){for(const k of added){const owners=this.#leases.get(k);owners.delete(key);if(!owners.size)this.#leases.delete(k);}await this.#collect();throw error;}
  });}
  release(id,requester="default"){return this.#serial(async()=>{
    const key=this.#leaseKey(id,requester);
    for(const [k,owners] of this.#leases){owners.delete(key);if(!owners.size)this.#leases.delete(k);}
    await this.#collect();
  });}
  activate(id){return this.acquire(id);}
  deactivate(id){return this.release(id);}
  async #ensure(id){
    this.#checkDependencies(id);if(this.#stopping.has(id))await this.#stopping.get(id);if(this.#active.has(id))return;
    if(this.#loading.has(id))return this.#loading.get(id);
    const pending=Promise.resolve().then(()=>this.#activate(id));this.#loading.set(id,pending);
    try{return await pending;}finally{if(this.#loading.get(id)===pending)this.#loading.delete(id);}
  }
  async #activate(id,visiting=new Set()){
    if(this.#active.has(id))return;if(visiting.has(id))throw Error("Dependency cycle");const e=this.#catalog.get(id);if(!e)throw Error("Unknown plugin");
    // Initial SDK accepts exact dependency versions only.
    visiting.add(id);const scope=new ResourceScope();
    try{
      for(const d of e.manifest.dependencies){if(this.#catalog.get(d.id)?.manifest.version!==d.version)throw Error("Dependency version mismatch");await this.#ensure(d.id);}
      const p=await e.load();
      const ctx={data:this.data,commands:{register:(d,h)=>scope.own(this.commands.register(d,h)),execute:(id,args,expectedRevision)=>this.commands.execute(id,args,expectedRevision)},parameters:{register:(key,s)=>{if(this.parameters.has(key))throw Error("Duplicate parameter");this.parameters.set(key,clone(s));scope.own(()=>this.parameters.delete(key));}},resources:scope,capabilities:Object.freeze({spatial2d:true,xr:false,mcp:false,graph:false})};
      await p.activate(ctx);this.#active.set(id,{scope,p,ctx});
    }catch(e){scope.dispose();throw e;}finally{visiting.delete(id);}
  }
  async #stop(id){if(this.#loading.has(id))await this.#loading.get(id);if(this.#stopping.has(id))return this.#stopping.get(id);const a=this.#active.get(id);if(!a)return;for(const k of [...this.#active.keys(),...this.#loading.keys()])if(k!==id&&this.#catalog.get(k).manifest.dependencies.some(d=>d.id===id))throw Error('Active dependent');const task=Promise.resolve().then(async()=>{try{await a.p.deactivate?.(a.ctx)}finally{a.scope.dispose();this.#active.delete(id);}});this.#stopping.set(id,task);try{return await task;}finally{this.#stopping.delete(id);}}
}
