// SPDX-License-Identifier: MPL-2.0
import {readFile,writeFile,stat} from "node:fs/promises";
import {resolve,dirname,basename} from "node:path";
import {openAutomationBrowser} from "./automation-browser.js";
const method=process.argv[2]||"list";
if(!["list","describe","inspect","plan","run"].includes(method))throw Error("Usage: npm run automation -- list|describe|inspect|plan|run [--recipe FILE] [--output-dir DIR] [--trusted-plugin ZIP]");
let recipePath=null,outputDir=null;const trustedPlugins=[];
for(let i=3;i<process.argv.length;i+=2){
  const key=process.argv[i],value=process.argv[i+1];
  if(!value)throw Error("Missing option value: "+key);
  if(key==="--recipe"&&!recipePath&&["plan","run"].includes(method))recipePath=resolve(value);
  else if(key==="--output-dir"&&!outputDir&&method==="run")outputDir=resolve(value);
  else if(key==="--trusted-plugin")trustedPlugins.push(resolve(value));
  else throw Error("Invalid option: "+key);
}
async function boundedText(path,limit){
  const info=await stat(path);if(!info.isFile()||info.size>limit)throw Error("Invalid or oversized input file: "+path);
  const text=await readFile(path,"utf8");if(Buffer.byteLength(text)>limit)throw Error("Input too large: "+path);
  return text;
}
// File references are CLI-only and resolved relative to an explicitly named recipe.
async function hydrate(recipe,base){
  if(!Array.isArray(recipe?.steps))return recipe;
  for(const step of recipe.steps){
    const entries=step.command==="structure.load"?step.args?.files:["source.load","md.load"].includes(step.command)?[step.args]:[];
    if(!Array.isArray(entries))continue;
    for(const e of entries){
      if(!e||!Object.hasOwn(e,"textFile"))continue;
      if(typeof e.textFile!=="string"||!e.textFile||Object.hasOwn(e,"text"))throw Error("Use exactly one text or textFile");
      const path=resolve(base,e.textFile),limit=step.command==="structure.load"?262144:step.command==="md.load"?2097152:4194304;
      e.text=await boundedText(path,limit);e.name??=basename(path);delete e.textFile;
    }
  }
  return recipe;
}
let input=null;
if(["describe","plan","run"].includes(method)){
  let body="";
  if(recipePath)body=await boundedText(recipePath,4*1024*1024);
  else for await(const chunk of process.stdin){body+=chunk;if(body.length>4*1024*1024)throw Error("Input too large");}
  input=JSON.parse(body);
  if(recipePath)input=await hydrate(input,dirname(recipePath));
}
if(outputDir&&!(await stat(outputDir)).isDirectory())throw Error("Output directory must already exist");
const browser=await openAutomationBrowser({trustedPlugins});
try{
  let result;
  if(method==="run"){
    const plan=await browser.call("plan",input);
    result=await browser.call("run",input,plan.ownerRevision);
    if(outputDir){
      for(const meta of await browser.call("listArtifacts")){
        const a=await browser.call("getArtifact",meta.id),structure=a.kind==="structureSnapshot"||a.kind.startsWith("structure-");
        const name=structure?a.name:a.id+(a.mimeType==="image/png"?".png":a.mimeType==="text/csv"?".csv":".json");
        if(typeof name!=="string"||name==="."||name===".."||! /^[A-Za-z0-9_.-]+$/.test(name))throw Error("Invalid artifact filename");
        const path=resolve(outputDir,name);
        await writeFile(path,a.encoding==="base64"?Buffer.from(a.data,"base64"):a.data,{flag:"wx"});
        (result.artifacts??=[]).push({...meta,path});
      }
    }
    if(result.status!=="ok")process.exitCode=1;
  }else result=await browser.call(method,...(input===null?[]:[input]));
  console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
