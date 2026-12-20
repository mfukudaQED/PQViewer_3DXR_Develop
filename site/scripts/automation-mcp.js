// SPDX-License-Identifier: MPL-2.0
// Optional local stdio transport; no network listener for MCP clients.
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
let writable=false;const trustedPlugins=[];
for(let i=2;i<process.argv.length;i++){
  if(process.argv[i]==="--allow-write")writable=true;
  else if(process.argv[i]==="--trusted-plugin"&&process.argv[i+1]&&!process.argv[i+1].startsWith("--"))trustedPlugins.push(process.argv[++i]);
  else throw Error("Invalid MCP startup option");
}
const object=properties=>({type:"object",properties,required:Object.keys(properties),additionalProperties:false});
const recipe={type:"object",properties:{schemaVersion:{type:"integer",enum:[1]},steps:{type:"array",minItems:1,maxItems:100,items:object({command:{type:"string"},args:{type:"object"}})}},required:["schemaVersion","steps"],additionalProperties:false};
const revision=object({structureId:{type:"string"},revision:{type:"integer"},stateEpoch:{type:"integer"}});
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
  ...(writable?[
    {name:"execute_command",description:"Execute a single approved command with the current owner revision.",inputSchema:object({id:{type:"string"},args:{type:"object"},expectedRevision:revision})},
    {name:"execute_workflow",description:"Execute explicitly approved recipe in the isolated session, stopping on the first failure. Use revision from plan_workflow.",inputSchema:object({recipe,expectedRevision:revision})},
    {name:"cancel_workflow",description:"Request cooperative cancellation of an active workflow.",inputSchema:object({})}
  ]:[])
];
const server=new Server({name:"pqviewer-automation",version:"0.1.0"},{capabilities:{tools:{}}});
let browserPromise;
const browser=()=>browserPromise??=openAutomationBrowser({trustedPlugins}).catch(e=>{browserPromise=null;throw e;});
server.setRequestHandler(ListToolsRequestSchema,async()=>({tools:definitions}));
server.setRequestHandler(CallToolRequestSchema,async req=>{
  try{
    const {name,arguments:a={}}=req.params;
    const definition=definitions.find(t=>t.name===name);
    if(!definition)throw Error("Unavailable tool");
    validate(definition.inputSchema,a);
    const b=await browser();
    let result;
    switch(name){
      case "list_commands": result=await b.call("list");break;
      case "describe_command": result=await b.call("describe",a.id);break;
      case "inspect_workspace": result=await b.call("inspect");break;
      case "list_structure_formats":
      case "inspect_structure": {
        const id=name==="list_structure_formats"?"formats.list":"structure.inspect";
        const prepared=await b.call("plan",{schemaVersion:1,steps:[{command:id,args:a}]});
        result=await b.call("execute",id,a,prepared.ownerRevision);break;
      }
      case "plan_workflow": result=await b.call("plan",a.recipe);break;
      case "get_task_status": result=await b.call("status");break;
      case "list_artifacts": result=await b.call("listArtifacts");break;
      case "get_artifact": {
        const artifact=await b.call("getArtifact",a.id);
        if(artifact.mimeType==="image/png")return {content:[{type:"image",data:artifact.data,mimeType:"image/png"}]};
        return {content:[{type:"text",text:artifact.data}]};
      }
      case "execute_command": result=await b.call("execute",a.id,a.args,a.expectedRevision);break;
      case "execute_workflow": result=await b.call("run",a.recipe,a.expectedRevision);break;
      case "cancel_workflow": result=await b.call("cancel");break;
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
