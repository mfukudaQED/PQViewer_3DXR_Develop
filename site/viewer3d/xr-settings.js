// SPDX-License-Identifier: MPL-2.0
import {makePlane} from "../src/compute/slice/sampling.js";
// Closed set of XR presentation controls mapped to existing Main operations.
const groups={
 Appearance:[["showStructure","Structure","display"],["showCell","Unit cell","display"],["showAxes","Axes","display"],["depthCueing","Depth cue","display"],["plotBgColor","Background","appearance"],["structureOpacity","Opacity","appearance","advanced"],["renderQuality","Render quality","appearance","advanced"]],
 Atoms:[["showAtoms","Atoms","display"],["atomScale","Atom size","appearance"],["atomPreset","Element style","display"],["atomOutline","Outline","display","advanced"]],
 Bonds:[["showBonds","Bonds","display"],["bondWorldRadius","Bond radius","appearance"],["bondStyle","Bond style","display"],["bondColorMode","Color mode","appearance","advanced"]],
 Labels:[["showAtomLabels","Atom labels","display"],["labelMode","Label mode","display"],["labelFontSize","Font size","appearance"],["labelFont","Font","appearance","advanced"],["textColor","Text color","appearance","advanced"]],
 Isosurface:[["pqviewerShowIso","Show isosurface","source"],["pqviewerIsoValue","Isovalue","source"],["pqviewerShowIsoPositive","Positive surface","source"],["pqviewerShowIsoNegative","Negative surface","source"],["pqviewerIsoOpacity","Opacity","source"],["pqviewerIsoPositiveColor","Positive color","source","advanced"],["pqviewerIsoNegativeColor","Negative color","source","advanced"]],
 Field:[["pqviewerShowField","Show field","source"],["pqviewerFieldRepresentation","Representation","source"],["pqviewerFieldScale","Glyph scale","source"],["pqviewerFieldOpacity","Opacity","source"],["pqviewerFieldStride","Stride","source","advanced"],["pqviewerFieldNormalize","Normalize","source","advanced"],["pqvTensorShape","Tensor shape","source","advanced"]],
 MD:[["pqcaMdShowSpin","Spin vectors","md"],["pqcaMdShowCharge","Charge","md"],["pqcaMdSpinLabels","Spin labels","md","advanced"],["pqcaMdChargeLabels","Charge labels","md","advanced"],["pqcaMdFps","Frames per second","md","advanced"],["pqcaMdLoop","Loop","md","advanced"]],
 Lagrange:[["showLagrangePoints","Show points","lagrange"],["showLagrangeSurface","Show surface","lagrange"],["lagrangeOpacity","Opacity","lagrange"],["lagrangeColor","Surface color","lagrange","advanced"],["lagrangePointColor","Point color","lagrange","advanced"]],
 Reciprocal:[["twoDUseDetachedLayer","2D panel","extension"],["threeDBZUseDetachedLayer","3D panel","extension"],["threeDBZShowFaces","3D faces","extension"],["threeDBZShowEdges","3D edges","extension"],["threeDBZShowAxes","3D axes","extension"],["threeDBZShowKPath","3D k-path","extension"],["threeDBZShowPoints","3D k-points","extension"],["threeDBZShowLabels","3D labels","extension"],["threeDBZOpacity","3D opacity","extension"],["twoDShowBZWebGL","2D BZ","extension"],["twoDShowAxes","2D axes","extension"],["twoDShowKPathWebGL","2D k-path","extension"],["twoDShowKPointWebGL","2D k-points","extension"],["twoDShowKLabels","2D labels","extension"],["twoDBZOpacity","2D opacity","extension"],["threeDBZLabelSize","3D label size","extension","advanced"],["twoDKLabelSize","2D label size","extension","advanced"]],
 Polyhedra:[["showPolyhedra","Show polyhedra","polyhedra"],["polyShowFaces","Faces","polyhedra"],["polyShowEdges","Edges","polyhedra"],["polyOpacity","Opacity","polyhedra"]]
};
const palette=["#ffffff","#111111","#252d40","#4779d8","#de5267","#41b99b","#f3c465","#9558cb"];
const pluginFor={Isosurface:"isosurface",Slice:"slice",Field:"field",MD:"md",Objects:"objects",Lagrange:"lagrange",Reciprocal:"reciprocal",Polyhedra:"polyhedra"};
function preferences(){try{const p=JSON.parse(localStorage.getItem("pqviewer.develop.plugin-ui.v2")||"{}");return {order:p.order||[],plugins:{...p.visible,...(p.visible?.field===false?{isosurface:false,slice:false,lagrange:false}:{})}};}catch{return {order:[],plugins:{}};}}
export function createXRSettings({get,scene,owner,execute,asyncAction,syncAction,mdState,selected,active}){
 let actions=new Map(),slice={show:false,axis:"z",position:.5,source:null},sliceRef=null;
 function source(){const s=scene();return s.volumes?.[s.activeVolume]||s.volumes?.[0]||s.fields?.[s.activeField]||s.fields?.[0]||null;}
 function getSlicePreview(){const v=source();if(!slice.show||!v||v!==sliceRef)return null;const grid=(v.gridVectors||v.grid).map(g=>Array.from(g.v||g)),dimensions=[v.nx,v.ny,v.nz],p=makePlane({grid,dimensions,origin:Array.from(v.origin)},{mode:"axis",axis:slice.axis,position:slice.position,positionUnit:"fractional",coordinateMode:"fractional"});return {p0:p.origin,n:p.normal,u:p.basisU,v:p.basisV,uStep:p.displayU,vStep:p.displayV,uMaxIndex:1,vMaxIndex:1,uMin:0,uMax:1,vMin:0,vMax:1,coordUnit:"fractional"};}
 function reset(){slice={show:false,axis:"z",position:.5,source:null};sliceRef=null;actions.clear();}
 function read(){
   const next=new Map(),pages={},s=scene(),prefs=preferences(),md=mdState()||{},src=source();if(src!==sliceRef){sliceRef=src;slice.show=false;}
   const available={Isosurface:!!s.volumes?.length,Slice:!!s.volumes?.length||!!s.fields?.length,Field:!!s.fields?.length,MD:!!md.loaded,Objects:true,Lagrange:!!s.fields?.length,Reciprocal:true,Polyhedra:true};
   const add=(page,row,fn)=>{(pages[page]??=[]).push(row);if(fn&&!row.disabled)next.set(row.id,fn);};
   const action=(page,id,label,fn,disabled=false,text="Run")=>add(page,{id,label,type:"action",text,value:null,disabled},fn);
   const prop=(page,def,el,fn,id=def[0])=>{
     if(!el)return;const [,label,,level="basic"]=def;
     const row={id,label,level,disabled:!!el.disabled};
     if(el.type==="checkbox"){row.type="boolean";row.value=el.checked;}
     else if(el.tagName==="SELECT"||el.type==="color"){row.type="choice";row.value=el.value;row.options=el.type==="color"?[...new Set([el.value,...palette])].map(value=>({value,label:value})):[...el.options].filter(o=>!o.disabled).map(o=>({value:o.value,label:o.textContent}));if(!row.options.length)return;}
     else if(el.type==="number"||el.type==="range"){row.type="number";row.value=el.valueAsNumber;if(!Number.isFinite(row.value))return;row.min=el.min!==""?Number(el.min):null;row.max=el.max!==""?Number(el.max):null;row.step=Number(el.step)>0?Number(el.step):1;}
     else return;
     add(page,row,value=>{
       if(row.type==="boolean"&&typeof value!=="boolean"||row.type==="choice"&&!row.options.some(o=>o.value===value)||row.type==="number"&&(!Number.isFinite(value)||row.min!==null&&value<row.min||row.max!==null&&value>row.max))throw Error("Invalid setting");
       return fn(value);
     });
   };
   for(const [page,defs] of Object.entries(groups)){
     if(available[page]===false||prefs.plugins[pluginFor[page]]===false)continue;
     for(const def of defs){
       const [id,,family]=def;
       prop(page,def,get(id),value=>{
         if(["display","appearance","polyhedra"].includes(family))return execute((family==="polyhedra"?"polyhedra.setting":family)+"."+id,{value});
         if(family==="md")return syncAction("md.control",{id,value});
         if(family==="extension")return syncAction("extension.setting",{id,value});
         return asyncAction(family+".setting",{id,value});
       });
     }
   }
   const mdToggle=()=>{if(!mdState()?.loaded)throw Error("Load an MD trajectory first");return syncAction("md.control",{id:"pqcaMdPlayPause",value:null});};
   if(available.MD&&prefs.plugins.md!==false){
     pages.MD??=[];const rows=pages.MD;pages.MD=[];
     action("MD","mdToggle","Playback",mdToggle,false,get("pqcaMdPlayPause")?.textContent?.trim()||"Play / Pause");
     add("MD",{id:"mdFrame",label:"Frame",type:"number",value:md.currentFrame+1,min:1,max:md.frameCount,step:1},value=>syncAction("md.control",{id:"pqcaMdFrame",value:value-1}));
     action("MD","mdPrev","Previous frame",()=>syncAction("md.control",{id:"pqcaMdPrev",value:null}),false,"Previous");
     action("MD","mdNext","Next frame",()=>syncAction("md.control",{id:"pqcaMdNext",value:null}),false,"Next");
     pages.MD.push(...rows);
   }
   add("Selection",{id:"selected",label:"Selected atoms",type:"info",value:selected()});
   action("Selection","clearSelection","Clear selection",()=>execute("selection.clear",{}),selected()==="None","Clear");
   if(prefs.plugins.objects!==false)for(const row of get("pqcaObjectsPanel")?.querySelectorAll(".pqcaObjectRow")||[]){
     const id=row.dataset.id;if(!id)continue;const name=row.querySelector(".pqcaObjName")?.value||id;
     for(const [cl,field,label] of [["pqcaObjVisible","visible","Visible"],["pqcaObjOpacity","opacity","Opacity"],["pqcaObjColor","color","Color"]]){
       const el=row.querySelector("."+cl);prop("Objects",[id+":"+field,name.slice(0,20)+" · "+label,"objects"],el,value=>{if(owner.isBlocked())throw Error("Busy object owner");return syncAction("objects.control",{action:"property",id,field,value});});
     }
   }
   if(prefs.plugins.reciprocal!==false){
     if(s.twoDBZData)action("Reciprocal","draw2","2D reciprocal plot",()=>asyncAction("reciprocal.control",{action:"draw2"}),false,"Show");
     if(s.threeDBZData)action("Reciprocal","draw3","3D reciprocal plot",()=>asyncAction("reciprocal.control",{action:"draw3"}),false,"Show");
   }
   if(available.Slice&&prefs.plugins.slice!==false){
     const setSlice=(key,value)=>{const old=slice;slice={...slice,[key]:value};try{getSlicePreview();}catch(e){slice=old;throw e;}};
     add("Slice",{id:"sliceShow",label:"XR plane preview",type:"boolean",value:slice.show},v=>setSlice("show",v));
     add("Slice",{id:"sliceAxis",label:"Grid plane normal",type:"choice",value:slice.axis,options:[{value:"x",label:"a-axis / bc"},{value:"y",label:"b-axis / ac"},{value:"z",label:"c-axis / ab"}]},v=>setSlice("axis",v));
     add("Slice",{id:"slicePosition",label:"Fractional grid position",type:"number",min:0,max:1,step:.01,value:slice.position},v=>setSlice("position",v));
     add("Slice",{id:"sliceInfo",label:"Source",type:"info",value:src?.name||"Current grid"});
     add("Slice",{id:"sliceInfo2",label:"Preview only",type:"info",value:"2D sampling: use the Slice window."});
   }
   actions=next;
   return {...prefs,pages,available,selected:selected(),reasons:{Objects:"Add an object in the normal Viewer first."}};
 }
 function apply(id,value){if(!active())throw Error("XR session ended");if(id==="mdToggle"&&mdState()?.loaded)return syncAction("md.control",{id:"pqcaMdPlayPause",value:null});const fn=actions.get(id);if(!fn)throw Error("Control unavailable");return fn(value);}
 return {read,apply,getSlicePreview,reset};
}
