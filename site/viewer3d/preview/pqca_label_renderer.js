(function(global){
'use strict';
const PQCA=global.PQCA=global.PQCA||{};
const STATE={initialized:false,contextLost:false,gl:null,canvas:null,program:null,vao:null,quad:null,buffers:{},texture:null,records:[],glyphRecords:[],mode:'symbol',count:0,capacity:0,atlas:null,selection:new Set(),modeNotice:new Set(),stats:{rebuildCount:0,partialUpdateCount:0,drawCalls:0,logicalLabelCount:0,glyphInstanceCount:0,cpuBuildMs:0,cpuDrawSubmitMs:0,bufferBytes:0,lastError:null}};
const VS=`#version 300 es
layout(location=0) in vec2 aQuad;
layout(location=1) in vec3 aWorldPosition;
layout(location=2) in vec4 aUvRect;
layout(location=3) in vec4 aPlaneBounds;
layout(location=4) in vec4 aColor;
layout(location=5) in uint aFlags;
uniform mat4 uView;
uniform mat4 uProj;
uniform vec2 uViewportPx;
uniform float uFontSizePx;
out vec2 vUv;
out vec4 vColor;
flat out uint vFlags;
void main(){
 vec4 clip=uProj*uView*vec4(aWorldPosition,1.0);
 if(clip.w<=0.0){gl_Position=vec4(2.0,2.0,2.0,1.0);vUv=vec2(0.0);vColor=aColor;vFlags=aFlags;return;}
 float selectedScale=(aFlags&1u)!=0u?1.08:1.0;
 vec2 plane=mix(aPlaneBounds.xy,aPlaneBounds.zw,aQuad+0.5);
 vec2 pixelOffset=plane*uFontSizePx*selectedScale;
 clip.xy+=pixelOffset*2.0/uViewportPx*clip.w;
 gl_Position=clip;
 // Atlas rectangles use top-left image coordinates; upload flips Y.
 vUv=vec2(mix(aUvRect.x,aUvRect.z,aQuad.x+0.5),1.0-mix(aUvRect.w,aUvRect.y,aQuad.y+0.5));
 vColor=aColor;vFlags=aFlags;
}`;
const FS=`#version 300 es
precision highp float;
in vec2 vUv;in vec4 vColor;flat in uint vFlags;
uniform sampler2D uAtlas;
uniform vec4 uOutlineColor;
uniform vec4 uSelectedColor;
out vec4 outColor;
void main(){
 float sd=texture(uAtlas,vUv).r;
 /* Transparent atlas background: avoid derivatives and blending work early.
    The SDF outline is centered at 0.42, so values under 0.02 are well outside
    the visible glyph contour at supported font sizes. */
 if(sd<0.02)discard;
 float w=max(fwidth(sd),0.004);
 float fill=smoothstep(0.5-w,0.5+w,sd);
 float outline=smoothstep(0.42-w,0.42+w,sd);
 float alpha=max(fill,outline*uOutlineColor.a);
 if(alpha<0.01)discard;
 vec4 base=(vFlags&1u)!=0u?uSelectedColor:vColor;
 vec3 rgb=mix(uOutlineColor.rgb,base.rgb,fill);
 outColor=vec4(rgb,alpha*base.a);
}`;
function compile(gl,type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s)||'Label shader compile failed');return s;}
function makeProgram(gl){const p=gl.createProgram(),v=compile(gl,gl.VERTEX_SHADER,VS),f=compile(gl,gl.FRAGMENT_SHADER,FS);gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p)||'Label program link failed');return p;}
function uploadAtlas(gl,url){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,gl.RED,gl.UNSIGNED_BYTE,img);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.bindTexture(gl.TEXTURE_2D,null);resolve(t);};img.onerror=()=>reject(new Error('SDF atlas load failed: '+url));img.src=url;});}
function setupGpu(){STATE.sourceStamp=null;STATE.flagSelection=null;const gl=STATE.gl;STATE.program=makeProgram(gl);STATE.vao=gl.createVertexArray();gl.bindVertexArray(STATE.vao);STATE.quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,STATE.quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-.5,-.5,.5,-.5,.5,.5,-.5,-.5,.5,.5,-.5,.5]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 const specs=[['pos',1,3,gl.FLOAT,false],['uv',2,4,gl.FLOAT,false],['bounds',3,4,gl.FLOAT,false],['color',4,4,gl.FLOAT,false],['flags',5,1,gl.UNSIGNED_INT,true]];
 for(const [name,loc,n,type,isInt] of specs){const b=STATE.buffers[name]=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,4,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(loc);if(isInt)gl.vertexAttribIPointer(loc,n,type,0,0);else gl.vertexAttribPointer(loc,n,type,false,0,0);gl.vertexAttribDivisor(loc,1);}gl.bindVertexArray(null);}
async function init(options={}){try{STATE.gl=options.gl||global.PQSharedCore&&global.PQSharedCore.getGL();STATE.canvas=options.canvas||global.PQSharedCore&&global.PQSharedCore.getCanvas();STATE.atlas=options.atlas||global.PQCA_LABEL_ATLAS_META;if(!STATE.gl||!STATE.canvas||!STATE.atlas)throw new Error('Label renderer initialization data is incomplete.');setupGpu();STATE.texture=await uploadAtlas(STATE.gl,options.atlasUrl||'pqca_label_atlas.png');STATE.initialized=true;STATE.contextLost=false;return true;}catch(e){STATE.stats.lastError=String(e.message||e);STATE.initialized=false;console.error('PQCA Phase 2 labels:',e);return false;}}
function rebuildSource(sourceId,records,mode=STATE.mode){
 if(sourceId!=='atoms')return;
 const t0=performance.now();
 STATE.records=Array.from(records||[]);
 STATE.mode=['index','symbol','both'].includes(mode)?mode:'symbol';
 // Keep the full label input signature, independent of the atom instance payload.
 const valid=STATE.records.every(a=>typeof a.symbol==='string'&&Number.isInteger(a.baseIndex)&&typeof a.selKey==='string'&&Array.isArray(a.position)&&a.position.length===3&&a.position.every(Number.isFinite)&&Array.isArray(a.color)&&a.color.length===4&&a.color.every(Number.isFinite));
 const stamp=valid?JSON.stringify([STATE.mode,STATE.records.map(a=>[a.symbol,a.baseIndex,a.selKey,a.position,a.color])]):null;
 if(stamp!==null&&STATE.initialized&&!STATE.contextLost&&!STATE.gl.isContextLost()&&stamp===STATE.sourceStamp)return;
 STATE.sourceStamp=null;STATE.flagSelection=null;
 const expanded=[];
 for(let i=0;i<STATE.records.length;i++){
   const a=STATE.records[i];
   const index=Number.isInteger(a.baseIndex)?a.baseIndex+1:i+1;
   const string=STATE.mode==='index'?String(index):(STATE.mode==='both'?String(a.symbol||'?')+String(index):String(a.symbol||'?'));
   const glyphs=Array.from(string).map(ch=>({char:ch,meta:STATE.atlas.glyphs[ch]||STATE.atlas.glyphs['?']}));
   // The atlas advances are in font ems; the quad spans one atlas tile.
   const widths=glyphs.map(({meta})=>Number(meta.advance)*STATE.atlas.baseFontSize/((meta.uv[2]-meta.uv[0])*STATE.atlas.width));
   let pen=-widths.reduce((sum,w)=>sum+w,0)*.5;
   glyphs.forEach((item,j)=>{
     const pb=item.meta.planeBounds||[-.5,-.5,.5,.5],dx=pen+widths[j]*.5;
     pen+=widths[j];
     expanded.push({position:a.position,selKey:a.selKey,color:a.color||[.08,.08,.08,1],
       uv:item.meta.uv,bounds:[pb[0]+dx,pb[1],pb[2]+dx,pb[3]]});
   });
 }
 STATE.glyphRecords=expanded;
 const n=expanded.length,pos=new Float32Array(n*3),uv=new Float32Array(n*4),
       bounds=new Float32Array(n*4),color=new Float32Array(n*4),flags=new Uint32Array(n);
 for(let i=0;i<n;i++){
   const a=expanded[i];pos.set(a.position,i*3);uv.set(a.uv,i*4);
   bounds.set(a.bounds,i*4);color.set(a.color,i*4);
   flags[i]=STATE.selection.has(a.selKey)?1:0;
 }
 STATE.count=n;
 const gl=STATE.gl;
 if(STATE.initialized&&!STATE.contextLost){
   for(const [name,data] of [['pos',pos],['uv',uv],['bounds',bounds],['color',color],['flags',flags]]){
     gl.bindBuffer(gl.ARRAY_BUFFER,STATE.buffers[name]);
     gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
   }
   if(!gl.isContextLost()){STATE.sourceStamp=stamp;STATE.flagSelection=new Set(STATE.selection);}
 }
 STATE.stats.rebuildCount++;
 STATE.stats.logicalLabelCount=STATE.records.length;
 STATE.stats.glyphInstanceCount=n;
 STATE.stats.bufferBytes=pos.byteLength+uv.byteLength+bounds.byteLength+color.byteLength+flags.byteLength;
 STATE.stats.cpuBuildMs=performance.now()-t0;
}
function updateSelection(sel){
 STATE.selection=new Set((sel&&sel.keys)||sel||[]);
 if(!STATE.count)return;
 const flags=new Uint32Array(STATE.count);
 for(let i=0;i<STATE.count;i++)flags[i]=STATE.selection.has(STATE.glyphRecords[i].selKey)?1:0;
 if(STATE.initialized&&!STATE.contextLost){
   const gl=STATE.gl;
   gl.bindBuffer(gl.ARRAY_BUFFER,STATE.buffers.flags);
   const prior=STATE.flagSelection;
   if(!gl.isContextLost()&&prior&&prior.size===STATE.selection.size&&[...STATE.selection].every(k=>prior.has(k)))return;
   STATE.flagSelection=null;
   gl.bufferData(gl.ARRAY_BUFFER,flags,gl.DYNAMIC_DRAW);
   if(!gl.isContextLost())STATE.flagSelection=new Set(STATE.selection);
 }
 STATE.stats.partialUpdateCount++;
}
function draw(frame){const t0=performance.now(),gl=STATE.gl,cfg=frame.config||{};STATE.stats.drawCalls=0;if(!STATE.initialized||STATE.contextLost||!cfg.showAtomLabels||!cfg.showStructure||!cfg.showAtoms||!STATE.count)return;if(STATE.mode!==cfg.labelMode)rebuildSource('atoms',STATE.records,cfg.labelMode);
 gl.useProgram(STATE.program);gl.bindVertexArray(STATE.vao);gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,STATE.texture);gl.uniform1i(gl.getUniformLocation(STATE.program,'uAtlas'),7);gl.uniformMatrix4fv(gl.getUniformLocation(STATE.program,'uView'),false,new Float32Array(frame.view));gl.uniformMatrix4fv(gl.getUniformLocation(STATE.program,'uProj'),false,new Float32Array(frame.proj));gl.uniform2f(gl.getUniformLocation(STATE.program,'uViewportPx'),STATE.canvas.width,STATE.canvas.height);const rect=STATE.canvas.getBoundingClientRect(),pixelScale=STATE.canvas.width/Math.max(1,rect.width);gl.uniform1f(gl.getUniformLocation(STATE.program,'uFontSizePx'),Math.max(1,Number(cfg.labelFontSize||36))*pixelScale);const tc=frame.textColor||[.08,.08,.08];gl.uniform4f(gl.getUniformLocation(STATE.program,'uOutlineColor'),1,1,1,.98);gl.uniform4f(gl.getUniformLocation(STATE.program,'uSelectedColor'),1,.76,.05,1);gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.disable(gl.CULL_FACE);gl.drawArraysInstanced(gl.TRIANGLES,0,6,STATE.count);gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.bindVertexArray(null);STATE.stats.drawCalls=1;STATE.stats.cpuDrawSubmitMs=performance.now()-t0;}
function handleContextLost(){STATE.sourceStamp=null;STATE.flagSelection=null;STATE.contextLost=true;STATE.initialized=false;STATE.program=STATE.vao=STATE.quad=STATE.texture=null;STATE.buffers={};}
async function handleContextRestored(options={}){STATE.gl=options.gl||STATE.gl;setupGpu();STATE.texture=await uploadAtlas(STATE.gl,options.atlasUrl||'pqca_label_atlas.png');STATE.initialized=true;STATE.contextLost=false;rebuildSource('atoms',STATE.records);updateSelection({keys:Array.from(STATE.selection)});}
function resize(){}
function getStats(){return Object.assign({},STATE.stats,{initialized:STATE.initialized,contextLost:STATE.contextLost});}
function dispose(){STATE.sourceStamp=null;STATE.flagSelection=null;const gl=STATE.gl;if(gl){if(STATE.program)gl.deleteProgram(STATE.program);if(STATE.vao)gl.deleteVertexArray(STATE.vao);if(STATE.quad)gl.deleteBuffer(STATE.quad);if(STATE.texture)gl.deleteTexture(STATE.texture);for(const b of Object.values(STATE.buffers))gl.deleteBuffer(b);}STATE.initialized=false;}
PQCA.LabelRenderer={init,rebuildSource,updateSelection,draw,resize,getStats,handleContextLost,handleContextRestored,dispose,registerSource(){},unregisterSource(){},updateSourceFlags(){},updateStyle(){},updatePolicy(){}};
})(window);
