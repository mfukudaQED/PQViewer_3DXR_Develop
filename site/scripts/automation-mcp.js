// SPDX-License-Identifier: MPL-2.0
// Optional local stdio transport; no network listener for MCP clients.
import {open,realpath,stat,writeFile} from "node:fs/promises";
import {constants} from "node:fs";
import {basename,extname,isAbsolute,resolve} from "node:path";
import {randomUUID} from "node:crypto";
import {validate} from "../src/core/host.js";
let Server,StdioServerTransport,ListToolsRequestSchema,CallToolRequestSchema;
try{
  ({Server}=await import("@modelcontextprotocol/sdk/server/index.js"));
  ({StdioServerTransport}=await import("@modelcontextprotocol/sdk/server/stdio.js"));
  ({ListToolsRequestSchema,CallToolRequestSchema}=await import("@modelcontextprotocol/sdk/types.js"));
}catch(e){
  if(e.code==="ERR_MODULE_NOT_FOUND")throw Error("MCP SDK is missing. Install locally: npm install --no-save --package-lock=false @modelcontextprotocol/sdk");
  throw e;
}
import {openAutomationBrowser} from "./automation-browser.js";
let writable=false,pagesDevelop=false,linked=false,outputDir=null,returnArtifacts=false;const trustedPlugins=[],assets=new Map();
const approvedCommands=new Set(["formats.list","structure.inspect","camera.fit","camera.align","quick.cell","quick.projection","quick.label","source.setting","source.control","figure.capture"]);
const maxBytes=256*1024*1024;
for(let i=2;i<process.argv.length;i++){
  if(process.argv[i]==="--allow-write")writable=true;
  else if(process.argv[i]==="--pages-develop"){pagesDevelop=true;linked=true;}
  else if(process.argv[i]==="--linked")linked=true;
  else if(process.argv[i]==="--return-artifacts")returnArtifacts=true;
  else if(process.argv[i]==="--output-dir"&&process.argv[i+1]){
    const p=process.argv[++i];if(!isAbsolute(p))throw Error("Output directory must be absolute");
    outputDir=await realpath(p);if(!(await stat(outputDir)).isDirectory())throw Error("Invalid output directory");
  }
  else if(process.argv[i]==="--asset"&&process.argv[i+1]){
    const v=process.argv[++i],at=v.indexOf("="),id=v.slice(0,at),p=v.slice(at+1);
    if(at<1||!/^[-a-zA-Z0-9_]{1,64}$/.test(id)||assets.has(id)||!isAbsolute(p)||assets.size>=8)throw Error("Invalid asset grant");
    const file=await realpath(p),ext=extname(file).toLowerCase(),info=await stat(file);
    if(file!==resolve(p)||![".cube",".cub",".fieldcube",".pqfield",".pqcube"].includes(ext)||!info.isFile()||info.size<=0||info.size>maxBytes)throw Error("Invalid asset grant");
    assets.set(id,{file,ext,info});
  }
  else if(process.argv[i]==="--trusted-plugin"&&process.argv[i+1]&&!process.argv[i+1].startsWith("--"))trustedPlugins.push(process.argv[++i]);
  else throw Error("Invalid MCP startup option");
}
if(linked&&trustedPlugins.length)throw Error("Trusted plugin installation is disabled in restricted exchange mode");
if(assets.size&&(!linked||!writable))throw Error("Asset grants require exchange mode and --allow-write");
const object=properties=>({type:"object",properties,required:Object.keys(properties),additionalProperties:false});
const recipe={type:"object",properties:{schemaVersion:{type:"integer",enum:[1]},steps:{type:"array",minItems:1,maxItems:100,items:object({command:{type:"string"},args:{type:"object"}})}},required:["schemaVersion","steps"],additionalProperties:false};
const revision=object({structureId:{type:"string"},revision:{type:"integer"},stateEpoch:{type:"integer"}});
const vec={type:"array",minItems:3,maxItems:3,items:{type:"number",minimum:-1e5,maximum:1e5}};
const plane={type:"object",properties:{fieldPrimary:{type:"boolean"},axis:{type:"string",enum:["x","y","z"]},position:{type:"number",minimum:0,maximum:1},point:vec,normal:vec,points:{type:"array",minItems:3,maxItems:3,items:vec},fullPx:{type:"integer",enum:[256,512,1024]},glyphStride:{type:"integer",enum:[8,16,32]},atomTolerance:{type:"number",minimum:0,maximum:100},showPlane3D:{type:"boolean"}},required:["fieldPrimary","fullPx","glyphStride","atomTolerance","showPlane3D"],additionalProperties:false};
const plotKeys=["mapSource","showMap","colormapId","rangeMode","min","max","normalization","reverse","contours","count","manualLevels","zeroContour","showGlyphs","tensorMode","glyphScale","glyphNormalize","glyphColorMode","glyphColor","glyphOpacity","glyphWidth","glyphHeads","glyphRange","glyphMin","glyphMax","showAtoms","atomLabel","showAxes","xLabel","yLabel","axisRange","xMin","xMax","yMin","yMax","xScale","yScale","xTicks","yTicks","showMapBar","showGlyphBar","exportWidth","exportHeight","pdfWidthMM"];
const patch={type:"object",properties:Object.fromEntries(plotKeys.map(k=>[k,{}])),additionalProperties:false};
const definitions=[
  {name:"list_commands",description:"List available commands for the isolated PQViewer session.",inputSchema:object({})},
  {name:"describe_command",description:"Get the schema of a command.",inputSchema:object({id:{type:"string"}})},
  {name:"inspect_workspace",description:"Read the current scientific structure and revision.",inputSchema:object({})},
  {name:"list_structure_formats",description:"Read supported scientific structure formats and limits.",inputSchema:object({})},
  {name:"inspect_structure",description:"Read the current committed scientific structure summary and optional page of base sites (0–256).",inputSchema:{...object({offset:{type:"integer",minimum:0},limit:{type:"integer",minimum:0,maximum:256}}),required:[]}},
  {name:"plan_workflow",description:"Validate a recipe without executing it.",inputSchema:object({recipe})},
  {name:"get_task_status",description:"Inspect current workflow activity.",inputSchema:object({})},
  {name:"list_artifacts",description:"List latest local scientific output metadata.",inputSchema:object({})},
  {name:"get_artifact",description:"Read an explicitly requested local artifact.",inputSchema:object({id:{type:"string"}})},
  ...(linked?[
    {name:"list_assets",description:"List only pre-approved source IDs, extensions and byte sizes.",inputSchema:object({})},
    {name:"inspect_linked_plot",description:"Read linked 2Dmap state, revision and available map channels.",inputSchema:object({})},
    ...(writable?[
      {name:"import_assets",description:"Load approved Cube/FieldCube IDs into the existing source owner. No filesystem paths.",inputSchema:object({ids:{type:"array",minItems:1,maxItems:8,items:{type:"string",maxLength:64}},expectedRevision:revision})},
      {name:"open_linked_slice",description:"Open docked 2Dmap using existing scientific slice computation.",inputSchema:object({volumeIndex:{type:"integer",minimum:-1},fieldIndex:{type:"integer",minimum:-1},plane,expectedRevision:revision})},
      {name:"select_linked_channel",description:"Set a catalogued scalar channel; wait for a new full generation.",inputSchema:object({id:{type:"string",maxLength:128},expectedRevision:{type:"integer"}})},
      {name:"configure_linked_plot",description:"Set approved scientific plot settings using current 2Dmap revision.",inputSchema:object({patch,expectedRevision:{type:"integer"}})},
      ...(outputDir||returnArtifacts?[{name:"export_linked_plot",description:"Export the real Full linked plot as PNG or PDF, saved to the granted output directory or returned with explicit startup permission.",inputSchema:object({format:{type:"string",enum:["png","pdf"]},expectedRevision:{type:"integer"}})}]:[])
    ]:[])
  ]:[]),
  ...(writable?[
    {name:"execute_command",description:"Execute a single approved command with the current owner revision.",inputSchema:object({id:{type:"string"},args:{type:"object"},expectedRevision:revision})},
    {name:"execute_workflow",description:"Execute explicitly approved recipe in the isolated session, stopping on the first failure. Use revision from plan_workflow.",inputSchema:object({recipe,expectedRevision:revision})},
    {name:"cancel_workflow",description:"Request cooperative cancellation of an active workflow.",inputSchema:object({})}
  ]:[])
];
if(linked&&!outputDir&&!returnArtifacts){const i=definitions.findIndex(t=>t.name==="get_artifact");if(i>=0)definitions.splice(i,1);}
const server=new Server({name:"pqviewer-automation",version:"0.1.0"},{capabilities:{tools:{}}});
let browserPromise;
const browser=()=>browserPromise??=openAutomationBrowser({trustedPlugins,pagesDevelop,linked}).catch(e=>{browserPromise=null;throw e;});
function checkCommand(id){if(linked&&!approvedCommands.has(id))throw Error("Command is outside the restricted exchange profile");}
function checkRecipe(recipe){for(const step of recipe.steps)checkCommand(step.command);}
async function loadGranted(ids){
  if(new Set(ids).size!==ids.length||ids.some(id=>!assets.has(id)))throw Error("Unapproved or duplicate asset ID");
  if(ids.reduce((n,id)=>n+assets.get(id).info.size,0)>512*1024*1024)throw Error("Asset batch too large");
  const out=[];
  for(const id of ids){
    const {file,ext,info}=assets.get(id);const handle=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
    try{const now=await handle.stat();if(now.dev!==info.dev||now.ino!==info.ino||now.size!==info.size||now.mtimeMs!==info.mtimeMs)throw Error("Granted asset changed");
      const buffer=await handle.readFile();if(buffer.length!==info.size)throw Error("Granted asset changed");
      out.push({name:id+ext,mimeType:"text/plain",buffer});
    }finally{await handle.close();}
  }
  return out;
}
async function artifactResult(artifact){
  if(!["image/png","application/pdf"].includes(artifact.mimeType)||typeof artifact.data!=="string")throw Error("Only PNG and PDF artifacts are supported in exchange mode");
  const data=Buffer.from(artifact.data,"base64");
  if(!data.length||data.length>24*1024*1024)throw Error("Invalid artifact size");
  const png=artifact.mimeType==="image/png";
  if(png?!data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):data.subarray(0,5).toString()!=="%PDF-")throw Error("Invalid artifact signature");
  const name="pqviewer-"+randomUUID()+"."+(png?"png":"pdf");
  const content=[];
  if(outputDir){if(await realpath(outputDir)!==outputDir)throw Error("Output directory changed");await writeFile(resolve(outputDir,name),data,{flag:"wx",mode:0o600});content.push({type:"text",text:JSON.stringify({name,mimeType:artifact.mimeType,bytes:data.length})});}
  if(returnArtifacts)content.push(png?{type:"image",data:artifact.data,mimeType:artifact.mimeType}:{type:"resource",resource:{uri:"pqviewer:artifact/"+name,mimeType:artifact.mimeType,blob:artifact.data}});
  if(!content.length)throw Error("Artifact retrieval not granted");
  return {content};
}
server.setRequestHandler(ListToolsRequestSchema,async()=>({tools:definitions}));
server.setRequestHandler(CallToolRequestSchema,async req=>{
  try{
    const {name,arguments:a={}}=req.params;
    const definition=definitions.find(t=>t.name===name);
    if(!definition)throw Error("Unavailable tool");
    validate(definition.inputSchema,a);
    if(name==="list_assets")return {content:[{type:"text",text:JSON.stringify([...assets].map(([id,{ext,info}])=>({id,extension:ext,bytes:info.size})))}]};
    const b=await browser();
    let result;
    switch(name){
      case "list_commands": result=await b.call("list");if(linked)result=result.filter(c=>approvedCommands.has(c.id));break;
      case "describe_command": checkCommand(a.id);result=await b.call("describe",a.id);break;
      case "inspect_workspace": result=await b.call("inspect");break;
      case "list_structure_formats":
      case "inspect_structure": {
        const id=name==="list_structure_formats"?"formats.list":"structure.inspect";
        const prepared=await b.call("plan",{schemaVersion:1,steps:[{command:id,args:a}]});
        result=await b.call("execute",id,a,prepared.ownerRevision);break;
      }
      case "plan_workflow": checkRecipe(a.recipe);result=await b.call("plan",a.recipe);break;
      case "get_task_status": result=await b.call("status");break;
      case "list_artifacts": result=await b.call("listArtifacts");break;
      case "get_artifact": {
        const artifact=await b.call("getArtifact",a.id);
        if(linked)return await artifactResult(artifact);
        if(artifact.mimeType==="image/png")return {content:[{type:"image",data:artifact.data,mimeType:"image/png"}]};
        return {content:[{type:"text",text:artifact.data}]};
      }
      case "execute_command": checkCommand(a.id);result=await b.call("execute",a.id,a.args,a.expectedRevision);break;
      case "execute_workflow": checkRecipe(a.recipe);result=await b.call("run",a.recipe,a.expectedRevision);break;
      case "cancel_workflow": result=await b.call("cancel");break;
      case "import_assets":result=await b.importFiles(await loadGranted(a.ids),a.expectedRevision);break;
      case "open_linked_slice":{const {expectedRevision,...args}=a;result=await b.openLinked(args,expectedRevision);break;}
      case "inspect_linked_plot":result=await b.linkedCall("inspect");break;
      case "select_linked_channel":result=await b.linkedCall("selectChannel",a.id,a.expectedRevision);break;
      case "configure_linked_plot":result=await b.linkedCall("configure",a.patch,a.expectedRevision);break;
      case "export_linked_plot":return await artifactResult(await b.linkedCall("exportArtifact",a.format,a.expectedRevision));
    }
    return {content:[{type:"text",text:JSON.stringify(result)}],...(["failed","cancelled"].includes(result?.status)?{isError:true}:{})};
  }catch(e){return {isError:true,content:[{type:"text",text:String(e.message||e)}]};}
});
const transport=new StdioServerTransport();
const cleanup=async()=>{await (await browserPromise?.catch(()=>null))?.close();};
server.onclose=()=>{void cleanup();};
process.once("SIGINT",async()=>{await cleanup();process.exit(0);});
process.once("SIGTERM",async()=>{await cleanup();process.exit(0);});
await server.connect(transport);