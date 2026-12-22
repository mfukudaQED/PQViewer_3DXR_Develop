// SPDX-License-Identifier: MPL-2.0
// WebMCP is optional. Never grant a browser agent access to native paths or file bytes.
const object=properties=>({type:"object",properties,required:Object.keys(properties),additionalProperties:false});
const allowed=new Set(["camera.fit","camera.align","quick.cell","quick.projection","quick.label","source.setting","source.control","figure.capture"]);
const revision=object({structureId:{type:"string"},revision:{type:"integer"},stateEpoch:{type:"integer"}});
export async function registerViewerWebMCP(api,exchange){
  const modern=window.toolManager,legacy=document.modelContext??navigator.modelContext;
  const context=modern?.registerTool?modern:legacy?.registerTool?legacy:null;
  if(!context)return {supported:false};
  const capability={name:"pqv3d_capabilities",description:"List supported 3DXR operations for manually loaded scientific data; does not read the current dataset.",inputSchema:object({}),
    execute:()=>({commands:api.list().filter(c=>allowed.has(c.id)).map(({id,title,inputSchema})=>({id,title,inputSchema})),fileInput:"User selects files; no path access."})};
  const registered=[];
  if(context===modern){
    await context.registerTool({name:capability.name,naturalLanguageProperties:{description:capability.description,inputSchema:capability.inputSchema},execute:capability.execute,annotations:{readOnlyHint:true}});
    return {supported:true,registered:[capability.name],mode:"discovery-only"};
  }
  const consent=async(client,action)=>{
    if(typeof client?.requestUserInteraction!=="function")throw Error("Browser user confirmation unavailable");
    if(await client.requestUserInteraction(()=>window.confirm("Allow PQViewer AI to "+action+" for this operation?"))!==true)throw Error("User denied");
  };
  const add=async t=>{await context.registerTool(t);registered.push(t.name);};
  await add({...capability,annotations:{readOnlyHint:true}});
  await add({name:"pqv3d_inspect",description:"With user confirmation, read current scene metadata and owner revision.",inputSchema:object({}),execute:async(a,c)=>{await consent(c,"inspect the loaded scene");return api.inspect();}});
  await add({name:"pqv3d_execute",description:"Run an approved visualization command after explicit user confirmation.",inputSchema:object({id:{type:"string",enum:[...allowed]},args:{type:"object"},expectedRevision:revision}),execute:async(a,c)=>{
    if(!allowed.has(a.id))throw Error("Command not permitted");
    await consent(c,"execute "+a.id);return api.execute(a.id,a.args,a.expectedRevision);
  }});
  await add({name:"pqv3d_link_slice",description:"Open linked 2Dmap for a loaded source and physical plane with confirmation.",inputSchema:object({volumeIndex:{type:"integer",minimum:-1},fieldIndex:{type:"integer",minimum:-1},plane:{type:"object"},expectedRevision:revision}),execute:async(a,c)=>{
    await consent(c,"open the linked scientific slice");const {expectedRevision,...args}=a;return exchange.linkedSlice(args,expectedRevision);
  }});
  return {supported:true,registered,mode:"confirmation-required"};
}
