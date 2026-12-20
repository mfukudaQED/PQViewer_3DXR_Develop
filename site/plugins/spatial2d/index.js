import {selectionFor,structureFromField} from "../../src/core/workspace-link.js";
import {definePlugin} from "../../src/sdk/index.js";
import {prepareGrid,gridGeometry} from "../../src/plot/spatial2d/grid.js";
import {makeColorScale,palettes} from "../../src/plot/spatial2d/color.js";
const number={type:"number"},choice=(...v)=>({type:"string",enum:v});
const props={glyphCmap:choice(...palettes),glyphRange:choice("auto","fixed","symmetric"),glyphMin:number,glyphMax:number,atomSize:{type:"number",minimum:1,maximum:30},atomFont:{type:"number",minimum:6,maximum:40},manualLevels:{type:"string",maxLength:2000},glyphColorMode:choice("solid","magnitude","direction"),glyphColor:{type:"string",maxLength:7},glyphOpacity:{type:"number",minimum:0,maximum:1},glyphWidth:{type:"number",minimum:.2,maximum:8},glyphAnchor:choice("center","tail","head"),glyphNormalize:{type:"boolean"},glyphHeads:{type:"boolean"},atomLabel:choice("symbol","index","both","none"),showAtoms:{type:"boolean"},showGlyphs:{type:"boolean"},tensorMode:choice("principal","ellipse"),glyphScale:{type:"number",minimum:.1,maximum:10},colormapId:choice(...palettes),rangeMode:choice("auto","fixed","symmetric"),min:number,max:number,contours:{type:"boolean"},count:{type:"integer",minimum:2,maximum:120},width:{type:"number",minimum:.2,maximum:8},aspect:choice("physical","free"),zoom:{type:"number",minimum:.2,maximum:20},x:number,y:number};
const defaults={glyphCmap:"RainbowRGB",glyphRange:"auto",glyphMin:-1,glyphMax:1,atomSize:4,atomFont:11,manualLevels:"",glyphColorMode:"solid",glyphColor:"#172033",glyphOpacity:.95,glyphWidth:1.4,glyphAnchor:"center",glyphNormalize:false,glyphHeads:true,atomLabel:"symbol",showAtoms:true,showGlyphs:true,tensorMode:"principal",glyphScale:1,colormapId:"blueWhiteRed",rangeMode:"symmetric",min:-1,max:1,contours:true,count:12,width:1,aspect:"physical",zoom:1,x:0,y:0};

// Presentation-only settings. Preserve the original rendering path at defaults.
const font=choice("Arial","Times New Roman","Georgia","Courier New","system-ui");
const bounded=(min,max,integer=false)=>({type:integer?"integer":"number",minimum:min,maximum:max});
const label={type:"string",maxLength:120};
const format=choice("auto","decimal","scientific");
export const presentationDefaults={showAxes:true,xLabel:"",yLabel:"",axisColor:"#172033",axisFont:"Arial",axisSize:11,tickFont:"Arial",tickSize:11,tickFormat:"auto",tickDigits:2,xTicks:5,yTicks:5,xStep:0,yStep:0,axisRange:"auto",xMin:0,xMax:1,yMin:0,yMax:1,marginLeft:0,marginRight:0,marginTop:0,marginBottom:0,showMapBar:true,showGlyphBar:true,barSide:"right",barWidth:15,barLength:1,barTicks:3,barFont:"Arial",barSize:11,barFormat:"auto",barDigits:2,mapLabel:"",glyphLabel:"",glyphBarFont:"Arial",glyphBarSize:11,glyphBarFormat:"auto",glyphBarDigits:2};
const presentationProps={showAxes:{type:"boolean"},xLabel:label,yLabel:label,axisColor:{type:"string",maxLength:7},axisFont:font,axisSize:bounded(8,32,true),tickFont:font,tickSize:bounded(8,24,true),tickFormat:format,tickDigits:bounded(0,8,true),xTicks:bounded(2,12,true),yTicks:bounded(2,12,true),xStep:bounded(0,1e9),yStep:bounded(0,1e9),axisRange:choice("auto","fixed"),xMin:number,xMax:number,yMin:number,yMax:number,marginLeft:bounded(0,120,true),marginRight:bounded(0,120,true),marginTop:bounded(0,120,true),marginBottom:bounded(0,120,true),showMapBar:{type:"boolean"},showGlyphBar:{type:"boolean"},barSide:choice("right","left"),barWidth:bounded(8,40,true),barLength:bounded(.3,1),barTicks:bounded(2,9,true),barFont:font,barSize:bounded(8,24,true),barFormat:format,barDigits:bounded(0,8,true),mapLabel:label,glyphLabel:label,glyphBarFont:font,glyphBarSize:bounded(8,24,true),glyphBarFormat:format,glyphBarDigits:bounded(0,8,true)};
const originalKeys=Object.keys(props);
Object.assign(props,presentationProps);Object.assign(defaults,presentationDefaults);
function presentation(p){
 const q=Object.fromEntries(Object.keys(presentationDefaults).map(k=>[k,p[k]]));
 if(!/^#[0-9a-fA-F]{6}$/.test(q.axisColor))throw Error("Invalid axis color");
 if(q.axisRange==="fixed"&&(!(q.xMax>q.xMin)||!(q.yMax>q.yMin)||[q.xMin,q.xMax,q.yMin,q.yMax].some(v=>Math.abs(v)>1e9)||q.xMax-q.xMin<1e-12||q.yMax-q.yMin<1e-12))throw Error("Invalid fixed axis range");
 return Object.keys(q).some(k=>q[k]!==presentationDefaults[k])?q:null;
}

const obj=(properties,required=[])=>({type:"object",properties,required,additionalProperties:false});
const pair={type:"array",minItems:2,maxItems:2,items:number};
const gridSchema=obj({dimensions:{type:"array",minItems:2,maxItems:2,items:{type:"integer",minimum:2,maximum:1048576}},coordinates:obj({origin:pair,stepU:pair,stepV:pair,unit:{type:"string",maxLength:80},sampling:choice("nodes")},["origin","stepU","stepV","unit","sampling"]),quantity:{type:"string",maxLength:120},unit:{type:"string",maxLength:80},values:{type:"array",maxItems:1048576},mask:{type:"array",maxItems:1048576,items:{type:"integer",minimum:0,maximum:1}}},["dimensions","coordinates","quantity","unit","values"]);
export function defaultPlotSettings(){return {...defaults};}
export function spec(handle,descriptor,p){
 if(!/^#[0-9a-fA-F]{6}$/.test(p.glyphColor))throw Error("Invalid glyph color");
 if(p.rangeMode==="fixed"&&!(p.max>p.min))throw Error("Fixed range must be increasing");
 const manual=p.manualLevels.trim()?p.manualLevels.trim().split(/[\s,;]+/).map(Number):undefined;
 if(manual&&(manual.length>120||!manual.every(Number.isFinite)))throw Error("Invalid manual contour levels");
 if(p.glyphRange==="fixed"&&!(p.glyphMax>p.glyphMin))throw Error("Invalid glyph range");
 const vv=(descriptor.glyphs||[]).map(g=>g.colorValue).filter(Number.isFinite),glyphScale=vv.length&&p.showGlyphs&&p.glyphColorMode==="magnitude"?makeColorScale({min:Math.min(...vv),max:Math.max(...vv),validCount:vv.length},{colormapId:p.glyphCmap,rangeMode:p.glyphRange,min:p.glyphMin,max:p.glyphMax},descriptor.glyphUnit):null;
 const style=presentation(p);
 return {version:1,...(style?{presentation:style}:{}),id:"spatial2d-main",fieldId:handle.id,fieldRevision:handle.revision,colorScale:makeColorScale(descriptor.statistics,p,descriptor.unit),contours:{visible:p.contours&&descriptor.source?.quality!=="preview",count:p.count,width:p.width,...(manual?{manual}:{})},atoms:{visible:p.showAtoms,label:p.atomLabel,size:p.atomSize,font:p.atomFont},glyphs:{colorScale:glyphScale,visible:p.showGlyphs,tensorMode:p.tensorMode,scale:p.glyphScale,colorMode:p.glyphColorMode,color:p.glyphColor,opacity:p.glyphOpacity,width:p.glyphWidth,anchor:p.glyphAnchor,normalize:p.glyphNormalize,heads:p.glyphHeads},aspect:p.aspect,view:{zoom:p.zoom,x:p.x,y:p.y}};
}
export const plugin=definePlugin({
 async activate(ctx){
  const reg=(id,inputSchema,effect,handler)=>ctx.commands.register({id,title:id,category:"2D Plot",apiVersion:1,inputSchema,effect},handler);
  for(const [k,v] of Object.entries(props))ctx.parameters.register("spatial2d."+k,{...v,key:k,label:k,default:defaults[k],level:["colormapId","contours","rangeMode"].includes(k)?"basic":"advanced",updateImpact:"style"});
  reg("spatial2d.load",gridSchema,"asset-write",(args,{state})=>{
   const prepared=prepareGrid(args),d=prepared.descriptor,p={...defaults};
   const {workspace,...baseState}=state;
   // Validate before adding an owned asset; keep the preceding asset until commit.
   makeColorScale(d.statistics,p,d.unit);const handle=ctx.data.put(d,prepared.arrays);
   try{return {state:{...baseState,field:handle,descriptor:d,settings:p,spec:spec(handle,d,p)},commit:()=>{if(state.field)ctx.data.remove(state.field)},rollback:()=>ctx.data.remove(handle)}}
   catch(e){ctx.data.remove(handle);throw e;}
  });
  // Internal worker-result command: typed arrays, never a JSON copy of the 3D field.
  reg("spatial2d.loadSlice",obj({descriptor:{type:"object"},arrays:{type:"object"},restoreSettings:obj(props,originalKeys),bindField:{type:"object"},restoreSelected:{type:"array",maxItems:2000,items:{type:"string"}}},["descriptor","arrays"]),"asset-write",(args,{state})=>{
   const {descriptor:d,arrays}=args,g=gridGeometry(d),n=g.w*g.h;
   if(d.kind!=="Field2D"||!d.source||!["preview","full"].includes(d.source.quality)||typeof d.source.sourceId!=="string"||!Number.isSafeInteger(d.source.requestId)||!(arrays.values instanceof Float64Array)||!(arrays.mask instanceof Uint8Array)||arrays.values.length!==n||arrays.mask.length!==n||Object.keys(arrays).some(k=>!["values","mask","contours"].includes(k)))throw Error("Invalid worker result");
   let min=Infinity,max=-Infinity,count=0;
   for(let i=0;i<n;i++){if(arrays.mask[i]!==0&&arrays.mask[i]!==1)throw Error("Invalid slice mask");if(arrays.mask[i]){const v=arrays.values[i];if(!Number.isFinite(v))throw Error("Invalid slice value");min=Math.min(min,v);max=Math.max(max,v);count++;}}
   d.statistics={min:count?min:null,max:count?max:null,validCount:count,invalidCount:n-count};
   if(arrays.contours&&(!(arrays.contours instanceof Float64Array)||arrays.contours.length%4||arrays.contours.length>2000000||!arrays.contours.every(Number.isFinite)||!Array.isArray(d.precomputedLevels)))throw Error("Invalid contour buffer");
   if(state.descriptor?.source?.sourceId===d.source.sourceId&&state.descriptor.source.requestId>=d.source.requestId)throw Error("Stale slice result");
   const p=args.restoreSettings?{...defaults,...args.restoreSettings}:state.descriptor?.source?.sourceId===d.source.sourceId?{...defaults,...state.settings}:{...defaults};
   if(!args.restoreSettings&&state.descriptor?.source?.coordinateMode!==d.source.coordinateMode){p.x=0;p.y=0;p.zoom=1;p.axisRange="auto";}
   const base=args.bindField?{structure:structureFromField(args.bindField),selected:[],origin:"source",transaction:(state.workspace?.transaction||0)+1}:state.workspace;
   if(args.bindField&&(base.structure.sourceId!==d.source.sourceId||base.structure.sourceRevision!==d.source.sourceRevision))throw Error("Slice/structure source mismatch");
   const workspace=args.restoreSelected?{...base,selected:selectionFor(base?.structure,args.restoreSelected),origin:"restore",transaction:base.transaction+1}:base;
   const handle=ctx.data.put(d,arrays);
   try{return {state:{...state,...(workspace?{workspace}:{}),field:handle,descriptor:d,settings:p,spec:spec(handle,d,p)},commit:()=>{if(state.field)ctx.data.remove(state.field)},rollback:()=>ctx.data.remove(handle)}}
   catch(e){ctx.data.remove(handle);throw e;}
  });
  reg("spatial2d.configure",obj(props),"scene-write",(args,{state})=>{
   if(!state.field)throw Error("Load a grid first");const p={...state.settings,...args};
   return {state:{...state,settings:p,spec:spec(state.field,state.descriptor,p)}};
  });
  reg("spatial2d.reset",obj({}),"scene-write",(_,{state})=>{
   if(!state.field)throw Error("Load a grid first");const p={...defaults};return {state:{...state,settings:p,spec:spec(state.field,state.descriptor,p)}};
  });
  reg("spatial2d.clear",obj({}),"asset-write",(_,{state})=>{const {field,descriptor,settings,spec,...rest}=state;return {state:rest,commit:()=>{if(field)ctx.data.remove(field)}};});
  reg("spatial2d.inspect",obj({}),"read",(_,{state})=>({result:{descriptor:state.descriptor,settings:state.settings}}));
 },
 async deactivate(ctx){await ctx.commands.execute("spatial2d.clear",{});}
});
export const activate=plugin.activate;
export const deactivate=plugin.deactivate;
