// SPDX-License-Identifier: MPL-2.0
import {worldPoint} from "./xr-session.js";

const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const viewPoint=(m,p)=>[0,1,2].map(i=>m[i]*p[0]+m[i+4]*p[1]+m[i+8]*p[2]+m[i+12]);
const labelId=a=>JSON.stringify([a.physical?"physical":"atom",a.text,a.color||""]);
const subscript=s=>String(s).replace(/[0-9]/g,c=>"₀₁₂₃₄₅₆₇₈₉"[+c]);
function quad(out,x,y,z,w,h,u0=0,v0=0,u1=1,v1=1){
  const a=[x,y,z,u0,v1],b=[x+w,y,z,u1,v1],c=[x+w,y+h,z,u1,v0],d=[x,y+h,z,u0,v0];
  out.push(...a,...b,...c,...a,...c,...d);
}
export function createXROverlay(gl){
  const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const e=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(e);}return s;};
  const vs=shader(gl.VERTEX_SHADER,`#version 300 es
  layout(location=0) in vec3 p;layout(location=1) in vec2 uv;
  uniform mat4 view,proj;out vec2 tex;
  void main(){gl_Position=proj*view*vec4(p,1.);tex=uv;}`);
  const fs=shader(gl.FRAGMENT_SHADER,`#version 300 es
  precision mediump float;in vec2 tex;uniform sampler2D image;uniform bool textured;uniform bool shaded;uniform vec4 tint;out vec4 color;
  void main(){color=textured?texture(image,tex)*tint:tint;if(shaded)color.rgb*=tex.x;if(color.a<.02)discard;}`);
  const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){const e=gl.getProgramInfoLog(program);gl.deleteProgram(program);throw Error(e);}
  const loc=Object.fromEntries(["view","proj","image","textured","shaded","tint"].map(k=>[k,gl.getUniformLocation(program,k)]));
  const vao=gl.createVertexArray(),buffer=gl.createBuffer(),panelTexture=gl.createTexture(),labelTexture=gl.createTexture(),flatTexture=gl.createTexture();
  const panelCanvas=document.createElement("canvas"),atlas=document.createElement("canvas");
  panelCanvas.width=960;panelCanvas.height=840;atlas.width=2048;atlas.height=2048;
  let flatReady=false;
  const realLabels={key:"",uv:new Map(),texture:labelTexture},recLabels={key:"",uv:new Map(),texture:null};
  const reciprocalTextures=new Map();
  function upload(texture,canvas){
    gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
  }
  function updateLabels(labels,font,color,mode,cache=realLabels){
    const entries=[...new Map(labels.map(a=>[labelId(a),a])).values()].slice(0,801);
    const key=JSON.stringify([entries.map(labelId),font,color,mode]);if(key===cache.key)return;cache.key=key;
    const c=atlas.getContext("2d");c.clearRect(0,0,2048,2048);cache.uv=new Map();
    c.textAlign="center";c.textBaseline="middle";c.font="bold 24px "+font;c.lineJoin="round";c.lineWidth=3;c.strokeStyle="#fff";c.fillStyle=color;
    entries.forEach((a,i)=>{
      const x=(i%16)*128,y=Math.floor(i/16)*40;
      const text=mode==="both"&&!a.physical?a.symbol+subscript(a.index):a.text;
      c.fillStyle=a.color||color;
      c.strokeText(text,x+64,y+20,120);c.fillText(text,x+64,y+20,120);
      cache.uv.set(labelId(a),[x/2048,y/2048,(x+128)/2048,(y+40)/2048]);
    });
    if(!cache.texture)cache.texture=gl.createTexture();upload(cache.texture,atlas);
  }
  function batch(vertices,view,proj,texture,mode,tint,shaded=false){
    if(!vertices.length)return;
    gl.uniformMatrix4fv(loc.view,false,view);gl.uniformMatrix4fv(loc.proj,false,proj);gl.uniform4fv(loc.tint,tint);
    gl.uniform1i(loc.textured,texture?1:0);gl.uniform1i(loc.shaded,shaded?1:0);gl.bindTexture(gl.TEXTURE_2D,texture||flatTexture);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.DYNAMIC_DRAW);gl.drawArrays(mode,0,vertices.length/5);
  }
  function draw(V,{labels=[],font="sans-serif",color="#111",mode="symbol",selected="None",scienceLines=[],reciprocal=[]}={}){
    const old={program:gl.getParameter(gl.CURRENT_PROGRAM),vao:gl.getParameter(gl.VERTEX_ARRAY_BINDING),buffer:gl.getParameter(gl.ARRAY_BUFFER_BINDING),active:gl.getParameter(gl.ACTIVE_TEXTURE),depth:gl.isEnabled(gl.DEPTH_TEST),depthFunc:gl.getParameter(gl.DEPTH_FUNC),blend:gl.isEnabled(gl.BLEND),mask:gl.getParameter(gl.DEPTH_WRITEMASK),srcRGB:gl.getParameter(gl.BLEND_SRC_RGB),dstRGB:gl.getParameter(gl.BLEND_DST_RGB),srcAlpha:gl.getParameter(gl.BLEND_SRC_ALPHA),dstAlpha:gl.getParameter(gl.BLEND_DST_ALPHA),cull:gl.isEnabled(gl.CULL_FACE),premul:gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL),eqRGB:gl.getParameter(gl.BLEND_EQUATION_RGB),eqAlpha:gl.getParameter(gl.BLEND_EQUATION_ALPHA),colorMask:gl.getParameter(gl.COLOR_WRITEMASK)};
    gl.activeTexture(gl.TEXTURE0);const tex=gl.getParameter(gl.TEXTURE_BINDING_2D);
    try{
      if(!flatReady){gl.bindTexture(gl.TEXTURE_2D,flatTexture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));flatReady=true;}
      gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);
      gl.useProgram(program);gl.uniform1i(loc.image,0);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.colorMask(true,true,true,true);gl.depthMask(false);gl.enable(gl.DEPTH_TEST);
      if(labels.length){
        updateLabels(labels,font,color,mode);const vertices=[];
        for(const a of labels.slice(0,801)){
          const uv=realLabels.uv.get(labelId(a));if(!uv)continue;
          const p=viewPoint(V.worldView,worldPoint(a.position,V.display)),r=a.radius*V.display.scale,h=a.height*V.display.scale,w=h*3.2;
          if(p[2]>=-.03)continue;
          quad(vertices,p[0]-w/2,p[1]-h/2+(a.physical?h:0),p[2]+r*1.01,w,h,...uv);
        }
        batch(vertices,identity,V.worldProj,labelTexture,gl.TRIANGLES,[1,1,1,1]);
      }
      // Real-space analysis geometry follows the same scientific transform.
      const groups=new Map();
      for(const line of scienceLines){const key=JSON.stringify(line.color);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(...line.a,0,0,...line.b,0,0);}
      for(const [key,vertices] of groups)batch(vertices,V.view,V.proj,null,gl.LINES,JSON.parse(key));
      // Show a scientific-space selection guide at the actual atom/replica, not the hand pose.
      const target=V.atomGrab?.hit||V.atomHover;
      if(target){
        const p=V.atomGrab?.position||target.position,r=target.radius*1.13,ring=[];
        for(let axis=0;axis<3;axis++)for(let i=0;i<32;i++){
          const at=k=>p.map((x,j)=>x+(j===(axis+1)%3?r*Math.cos(k*Math.PI/16):j===(axis+2)%3?r*Math.sin(k*Math.PI/16):0));
          ring.push(...at(i),0,0,...at(i+1),0,0);
        }
        batch(ring,V.view,V.proj,null,gl.LINES,[1,.74,.28,1]);
      }
      // Reciprocal meshes are world-space meters, with no real-space coordinate conversion.
      const reciprocalMeshes=V.reciprocalMeshes||[],recFaces=reciprocalMeshes.flatMap(r=>r.faces),recLines=new Map(),recPoints=new Map();
      const depth=f=>f.points.reduce((z,p)=>z+viewPoint(V.worldView,p)[2],0)/f.points.length;
      for(const face of recFaces.sort((a,b)=>depth(a)-depth(b))){
        const vertices=[];for(let i=1;i+1<face.points.length;i++)vertices.push(...face.points[0],0,0,...face.points[i],0,0,...face.points[i+1],0,0);
        batch(vertices,V.worldView,V.worldProj,null,gl.TRIANGLES,face.color);
      }
      for(const r of reciprocalMeshes){
        for(const line of r.lines){const key=JSON.stringify(line.color);if(!recLines.has(key))recLines.set(key,[]);recLines.get(key).push(...line.a,0,0,...line.b,0,0);}
        for(const marker of r.points){
          const key=JSON.stringify(marker.color);if(!recPoints.has(key))recPoints.set(key,[]);const vertices=recPoints.get(key),p=marker.position,q=marker.radius;
          const at=(axis,sign)=>p.map((x,i)=>x+(i===axis?sign*q:0));
          for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])vertices.push(...at(0,x),0,0,...at(1,y),0,0,...at(2,z),0,0);
        }
      }
      for(const [key,vertices] of recLines)batch(vertices,V.worldView,V.worldProj,null,gl.LINES,JSON.parse(key));
      gl.depthMask(true);gl.disable(gl.BLEND);
      for(const [key,vertices] of recPoints)batch(vertices,V.worldView,V.worldProj,null,gl.TRIANGLES,JSON.parse(key));
      gl.depthMask(false);gl.enable(gl.BLEND);
      const recText=reciprocalMeshes.flatMap(r=>r.labels);
      if(recText.length){
        updateLabels(recText,font,"#f4f6ff","symbol",recLabels);
        const vertices=[];for(const a of recText){
          const uv=recLabels.uv.get(labelId(a));if(!uv)continue;
          const p=viewPoint(V.worldView,a.position),h=a.height,w=h*3.2;if(p[2]>=-.03)continue;
          quad(vertices,p[0]-w/2,p[1]+h*.2,p[2]+.016,w,h,...uv);
        }
        batch(vertices,identity,V.worldProj,recLabels.texture,gl.TRIANGLES,[1,1,1,1]);
      }
      // Reciprocal-space panels have independent display scales; never treat k as an atom position.
      const active=new Set(reciprocal.map(r=>r.id));
      for(const [id,entry] of reciprocalTextures)if(!active.has(id)){gl.deleteTexture(entry.texture);reciprocalTextures.delete(id);}
      for(const [i,r] of reciprocal.entries()){
        let entry=reciprocalTextures.get(r.id);
        if(!entry){entry={texture:gl.createTexture(),source:null};reciprocalTextures.set(r.id,entry);}
        if(entry.source!==r.canvas){upload(entry.texture,r.canvas);entry.source=r.canvas;}
        const vertices=[],width=.43,height=width*r.canvas.height/r.canvas.width;
        quad(vertices,reciprocalMeshes.length?.97:.22,.32-i*.46-height,reciprocalMeshes.length?-1.3:-1.05,width,height);
        batch(vertices,V.worldView,V.worldProj,entry.texture,gl.TRIANGLES,[1,1,1,1]);
      }
      const lineVertices=rays=>rays.flatMap(r=>[...r.origin,0,0,...r.origin.map((x,i)=>x+r.dir[i]*r.length),0,0]);
      const rays=V.rays||[];
      batch(lineVertices(rays.filter(r=>!r.panelHit)),V.worldView,V.worldProj,null,gl.LINES,[.25,.95,.8,1]);
      // The panel remains an overlay over science, but writes its true world depth.
      if(V.ui){
        gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.ALWAYS);gl.depthMask(true);
        if(V.ui.render(panelCanvas))upload(panelTexture,panelCanvas);
        const q=V.ui.surface(),vertices=[];
        const point=(u,v)=>q.origin.map((x,i)=>x+q.rotation[0][i]*(u-.5)*q.width+q.rotation[1][i]*(.5-v)*q.height);
        for(const [u,v] of [[0,1],[1,1],[1,0],[0,1],[1,0],[0,0]])vertices.push(...point(u,v),u,v);
        batch(vertices,V.worldView,V.worldProj,panelTexture,gl.TRIANGLES,[1,1,1,1]);
      }
      // Hands in front of the panel remain visible; hands behind it are occluded.
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.BLEND);gl.depthMask(true);
      for(const mesh of V.handMeshes||[])batch(mesh,V.worldView,V.worldProj,null,gl.TRIANGLES,[.72,.81,.95,1],true);
      gl.depthMask(false);gl.enable(gl.BLEND);
      if(V.ui){
        gl.disable(gl.DEPTH_TEST);const q=V.ui.surface();
        const hits=rays.filter(r=>r.panelHit&&r.point);
        batch(lineVertices(hits),V.worldView,V.worldProj,null,gl.LINES,[.25,.95,.8,.72]);
        const ring=[],dot=[];
        for(const r of hits){
          const radius=q.width*.012,at=(angle,rad)=>r.point.map((x,i)=>x+rad*(Math.cos(angle)*q.rotation[0][i]+Math.sin(angle)*q.rotation[1][i]));
          for(let i=0;i<24;i++){
            const a=i*Math.PI/12,b=(i+1)*Math.PI/12;
            const A=at(a,radius),B=at(b,radius),C=at(a,radius*.75),D=at(b,radius*.75);
            ring.push(...A,0,0,...B,0,0,...D,0,0,...A,0,0,...D,0,0,...C,0,0);
            dot.push(...r.point,0,0,...at(a,radius*.32),0,0,...at(b,radius*.32),0,0);
          }
        }
        batch(ring,V.worldView,V.worldProj,null,gl.TRIANGLES,[1,1,1,1]);
        batch(dot,V.worldView,V.worldProj,null,gl.TRIANGLES,[.25,.95,.8,1]);
      }
    }finally{
      gl.bindTexture(gl.TEXTURE_2D,tex);gl.activeTexture(old.active);gl.bindVertexArray(old.vao);gl.bindBuffer(gl.ARRAY_BUFFER,old.buffer);gl.useProgram(old.program);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,old.premul);gl.colorMask(...old.colorMask);gl.blendEquationSeparate(old.eqRGB,old.eqAlpha);gl.depthMask(old.mask);gl.depthFunc(old.depthFunc);gl.blendFuncSeparate(old.srcRGB,old.dstRGB,old.srcAlpha,old.dstAlpha);
      for(const [flag,on] of [[gl.DEPTH_TEST,old.depth],[gl.BLEND,old.blend],[gl.CULL_FACE,old.cull]])on?gl.enable(flag):gl.disable(flag);
    }
  }
  function dispose(){for(const entry of reciprocalTextures.values())gl.deleteTexture(entry.texture);reciprocalTextures.clear();gl.deleteTexture(panelTexture);gl.deleteTexture(labelTexture);if(recLabels.texture)gl.deleteTexture(recLabels.texture);gl.deleteTexture(flatTexture);gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);gl.deleteProgram(program);}
  return {draw,dispose};
}
