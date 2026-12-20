// SPDX-License-Identifier: MPL-2.0
// Automation delegates to the existing Main owner; it never owns scene data.
import {validate} from "./host.js";
import {describeFormats} from "./structure-io.js";

const safeIds=new Set(["structure.load","camera.fit","camera.align","quick.cell","quick.projection","quick.label","selection.clear","builder.add","builder.replace","builder.delete","builder.move","builder.duplicateOffset","coordinate.xyz","coordinate.fractional","history.undo","history.redo","polyhedra.build","polyhedra.clear"]);
const empty={type:"object",properties:{},required:[],additionalProperties:false};
const actionSchema=choices=>({type:"object",properties:{action:{type:"string",enum:choices}},required:["action"],additionalProperties:false});
const object=properties=>({type:"object",properties,required:Object.keys(properties),additionalProperties:false});
const number={type:"number",minimum:-1e5,maximum:1e5},vec={type:"array",minItems:3,maxItems:3,items:number};
const setting=object({id:{type:"string",maxLength:128},value:{}});
const sliceArgs={volumeIndex:{type:"integer",minimum:0},fieldIndex:{type:"integer",minimum:-1},origin:vec,normal:vec,uDirection:vec,extent:{type:"array",minItems:4,maxItems:4,items:number},maxPx:{type:"integer",minimum:96,maximum:512}};
const bool3={type:"array",minItems:3,maxItems:3,items:{type:"boolean"}};
const positive={type:"number",minimum:1e-30,maximum:1e10};
const topologyArgs={sourceKind:{type:"string",enum:["cube","field"]},sourceIndex:{type:"integer",minimum:0},unit:{type:"string",enum:["e/angstrom^3","e/bohr^3"]},periodic:bool3,duplicate:bool3,compare:{type:"boolean"},render:{type:"boolean"},minDensity:positive,gradientTolerance:positive,eigenTolerance:positive,mergeRadius:positive,captureRadius:{type:"number",minimum:0,maximum:20},matchRadius:{type:"number",minimum:1e-6,maximum:20},pathStep:positive,pathCapture:positive,pathMaxSteps:{type:"integer",minimum:1,maximum:20000},maxCandidates:{type:"integer",minimum:1,maximum:1000000},seeds:{type:"array",maxItems:64,items:vec},direction:{type:"string",enum:["up","down"]}};
const structureWriters=describeFormats().filter(f=>f.write).map(f=>f.id);
const analysis=[
  {id:"formats.list",title:"List scientific structure format capabilities and limits",effect:"read",inputSchema:empty},
  {id:"structure.inspect",title:"Inspect committed scientific structure and optionally paged base atoms",effect:"read",inputSchema:{...object({offset:{type:"integer",minimum:0},limit:{type:"integer",minimum:0,maximum:256}}),required:[]}},
  {id:"structure.snapshot",title:"Create a versioned scientific structure snapshot JSON",effect:"export",inputSchema:empty},
  {id:"structure.export",title:"Export committed scientific geometry to a selected format",effect:"export",inputSchema:{...object({formatId:{type:"string",enum:structureWriters},pbc:bool3,useViewerCell:{type:"boolean"},coordinateUnit:{type:"string",enum:["direct","cartesian","crystal","angstrom","bohr","ANG","AU","FRAC"]},cellUnit:{type:"string",enum:["ANG","AU"]}}),required:["formatId"]}},
  {id:"reciprocal.control",title:"Generate reciprocal space",effect:"scene-write",inputSchema:actionSchema(["generate","generate2","generate3"])},
  {id:"unfolding.control",title:"Find unfolding references",effect:"scene-write",inputSchema:actionSchema(["find"])},
  {id:"symmetry.analyze",title:"Analyze symmetry",effect:"read",inputSchema:empty},
  {id:"source.load",title:"Load Cube or FieldCube text",effect:"asset-write",inputSchema:object({name:{type:"string",maxLength:256},text:{type:"string",maxLength:4194304}})},
  {id:"source.setting",title:"Set existing Field or Isosurface parameter",effect:"scene-write",inputSchema:setting},
  {id:"source.control",title:"Build or clear scientific representation",effect:"scene-write",inputSchema:actionSchema(["buildIso","buildField","clearIso","rcp"])},
  {id:"lagrange.setting",title:"Set existing Lagrange parameter",effect:"scene-write",inputSchema:setting},
  {id:"lagrange.control",title:"Calculate Lagrange points, surfaces or integrals",effect:"scene-write",inputSchema:actionSchema(["build","find","integrate","clearSurface","clearPoints"])},
  {id:"lagrange.result",title:"Read current Lagrange numerical results",effect:"read",inputSchema:object({kind:{type:"string",enum:["points","integrals"]}})},
  {id:"bader.topology",title:"Find density critical points, paths and optional current LP candidates",effect:"scene-write",inputSchema:{...object(topologyArgs),required:["sourceKind","sourceIndex","unit","periodic","duplicate","compare","render"]}},
  {id:"bader.topology.clear",title:"Clear Bader topology overlay",effect:"scene-write",inputSchema:empty},
  {id:"slice.compute",title:"Compute a Cartesian Slice (angstrom)",effect:"read",inputSchema:object(sliceArgs)},
  {id:"slice.figure",title:"Export a Cartesian slice PNG",effect:"export",inputSchema:{...object({...sliceArgs,width:{type:"integer",minimum:220,maximum:2000},height:{type:"integer",minimum:180,maximum:2000},colormapId:{type:"string",enum:["RainbowRGB","blueWhiteRed","viridis","turbo","gray"]},contours:{type:"boolean"},rangeMode:{type:"string",enum:["auto","symmetric"]}}),required:[...Object.keys(sliceArgs),"width","height","colormapId","contours"]}},
  {id:"md.load",title:"Load OpenMX MD text",effect:"asset-write",inputSchema:object({name:{type:"string",maxLength:256},text:{type:"string",maxLength:2097152}})},
  {id:"md.frame",title:"Set a committed MD frame (zero-based)",effect:"scene-write",inputSchema:object({index:{type:"integer",minimum:0}})},
  {id:"md.setting",title:"Configure existing MD controls",effect:"scene-write",inputSchema:setting},
  {id:"figure.capture",title:"Capture the current 3D scene PNG",effect:"export",inputSchema:empty}
];
const exact=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const sameRevision=(a,b)=>exact(a,["structureId","revision","stateEpoch"])&&Object.keys(a).every(k=>a[k]===b[k]);
const copy=v=>structuredClone(v);

export function createAutomation({owner,inspectScene,runAnalysis,pluginCommands=()=>[],executePlugin=null,available=()=>true,alive=()=>true}){
  let active=null,serial=0;
  // Keep only the most recent artifact of each supported scientific output kind.
  const artifacts=new Map();
  function publish(kind,mimeType,data,metadata={}){
    if(typeof data!=="string"||data.length>32*1024*1024||!["slice","figure","sliceFigure","lagrange","baderTopology","baderCriticalPoints","baderPaths","baderComparison","structureSnapshot",...structureWriters.map(id=>"structure-"+id)].includes(kind))throw Error("Artifact budget exceeded");
    const entry={id:kind+"-"+(++serial),kind,mimeType,...copy(metadata)};
    artifacts.set(kind,{entry,data});return copy(entry);
  }
  function getArtifact(id){
    const a=[...artifacts.values()].find(a=>a.entry.id===id);
    if(!a)throw Error("Unknown or replaced artifact");
    return {...copy(a.entry),data:a.data};
  }
  const list=()=>[...owner.list().filter(d=>safeIds.has(d.id)||/^(?:appearance|display|polyhedra\.setting)\./.test(d.id)),...analysis,...pluginCommands()].filter(d=>available(d.id)).map(copy);
  const describe=id=>{const d=list().find(v=>v.id===id);if(!d)throw Error("Unsupported automation command: "+id);return d;};
  function inspect(){return {ownerRevision:owner.readRevision(),busy:!!active,scene:copy(inspectScene())};}
  function plan(recipe){
    if(!exact(recipe,["schemaVersion","steps"])||recipe.schemaVersion!==1||!Array.isArray(recipe.steps)||!recipe.steps.length||recipe.steps.length>100)throw Error("Invalid recipe");
    const steps=recipe.steps.map(step=>{
      if(!exact(step,["command","args"])||typeof step.command!=="string")throw Error("Invalid recipe step");
      const d=describe(step.command);validate(d.inputSchema,step.args);if(step.command.endsWith(".setting")&&!(["string","boolean"].includes(typeof step.args.value)||Number.isFinite(step.args.value)))throw Error("Invalid setting value");return {command:d.id,args:copy(step.args),effect:d.effect};
    });
    return {schemaVersion:1,ownerRevision:owner.readRevision(),steps};
  }
  async function run(recipe,expected){
    const prepared=plan(recipe);
    if(active)throw Error("Automation busy");
    if(!alive()||!sameRevision(expected,prepared.ownerRevision))throw Error("Stale owner revision");
    const token={cancelled:false};active=token;const results=[];
    let revision=prepared.ownerRevision;
    try{
      for(const step of prepared.steps){
        if(token.cancelled||!alive())throw Error("Automation cancelled");
        if(!sameRevision(revision,owner.readRevision()))throw Error("Stale owner revision");
        if(!available(step.command))throw Error('Plugin disabled: '+step.command);
        let result;
        if(analysis.some(d=>d.id===step.command)){
          const report=await runAnalysis(step.command,step.args,()=>!token.cancelled&&alive(),revision,(...args)=>{if(token.cancelled||!alive())throw Error("Cancelled artifact");return publish(...args);},fn=>{token.cancel=fn;});
          token.cancel=null;
          result={status:"ok",command:step.command,ownerRevision:owner.readRevision(),report};
        }else if(executePlugin&&pluginCommands().some(d=>d.id===step.command)){
          const report=await executePlugin(step.command,step.args,revision);if(token.cancelled||!alive())throw Error('Automation cancelled');result={status:'ok',command:step.command,ownerRevision:owner.readRevision(),report};
        }else result=owner.execute(step.command,step.args,revision);
        results.push(result);revision=result.ownerRevision;
      }
      return {status:"ok",completed:results.length,results,ownerRevision:owner.readRevision()};
    }catch(error){
      return {status:token.cancelled?"cancelled":"failed",completed:results.length,failedStep:results.length,error:String(error.message||error),results,ownerRevision:owner.readRevision()};
    }finally{active=null;}
  }
  return Object.freeze({list,describe,inspect,plan,run,getArtifact,listArtifacts:()=>[...artifacts.values()].map(a=>copy(a.entry)),status:()=>({busy:!!active,cancelRequested:!!active?.cancelled}),
    execute:(command,args,expected)=>run({schemaVersion:1,steps:[{command,args}]},expected),
    cancel:()=>{if(!active)return false;active.cancelled=true;active.cancel?.();return true;}});
}
