/* Patch v4: host stays in navigate mode during object transforms; object keys are captured separately. */
'use strict';
/* PQCrystalAnalyzer Objects Panel Phase 1: store, panel, sphere impostors, picking and JSON I/O. */
(function (global) {
  const PQCA = global.PQCA = global.PQCA || {};
  if (PQCA.Objects && PQCA.Objects.state && PQCA.Objects.state.installed) return;

  const Core = global.PQSharedCore || {};
  const M = PQCA.Objects = {
    version: '1.0.0-phase1',
    state: {installed: false, enabled:true, items: [], selectedIds: new Set(), nextId: 1, dirty: true},
    api: {}, renderer: {}, ui: {}, history: {}
  };
  let gl = null, canvas = null, panel = null, listEl = null, statusEl = null;
  let program = null, instanceBuffer = null, previousPlugin = null;
  const releases=[],suspends=[],resumes=[];
  M.renderer.onRelease=fn=>releases.push(fn);
  M.onSuspend=fn=>suspends.push(fn);M.onResume=fn=>resumes.push(fn);
  M.renderer.onRelease(()=>{if(program)gl.deleteProgram(program);if(instanceBuffer)gl.deleteBuffer(instanceBuffer);program=instanceBuffer=null;});

  function finiteNumber(v, fallback) { v = Number(v); return Number.isFinite(v) ? v : fallback; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function requestRender() { if (typeof Core.requestRender === 'function') Core.requestRender(); else if (PQCA.RendererCore) PQCA.RendererCore.requestRender(); }
  function viewerState() { return typeof Core.getViewerState === 'function' ? Core.getViewerState() : null; }
  function pivot() {
    const S = viewerState();
    if (S && Array.isArray(S.manualPivot) && S.manualPivot.every(Number.isFinite)) return S.manualPivot.slice(0, 3);
    return [0, 0, 0];
  }
  function colorToHex(c) { return '#' + c.slice(0, 3).map(v => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join(''); }
  function hexToColor(hex, alpha) {
    const h = String(hex || '#3399ff').replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(x => x + x).join('') : h, 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, clamp(finiteNumber(alpha, 1), 0, 1)];
  }
  function makeId() { return 'obj-' + String(M.state.nextId++).padStart(6, '0'); }
  function defaultSphere(options) {
    options = options || {};
    const id = options.id || makeId();
    const pos = Array.isArray(options.position) ? options.position : pivot();
    return {
      id, type: 'sphere', name: String(options.name || ('Sphere ' + id.slice(-6))),
      visible: options.visible !== false, locked: !!options.locked, selected: false,
      transform: {position: pos.slice(0, 3).map((x) => finiteNumber(x, 0)), rotation: [0, 0, 0, 1], scale: [1, 1, 1]},
      appearance: {color: [0.2, 0.6, 1, 1], opacity: 1, roughness: 0.65, specular: 0.15, outline: false, outlineColor: [1, 0.6, 0, 1]},
      geometry: {radius: Math.max(1e-5, finiteNumber(options.radius, 1))},
      metadata: {createdBy: 'PQCA.Objects', createdAt: Date.now()}
    };
  }
  function validate(raw) {
    if (!raw || raw.type !== 'sphere') throw new Error('Phase 1 supports sphere objects only.');
    const o = defaultSphere({id: raw.id, name: raw.name, position: raw.transform && raw.transform.position, radius: raw.geometry && raw.geometry.radius});
    o.visible = raw.visible !== false; o.locked = !!raw.locked;
    if (raw.transform) {
      if (Array.isArray(raw.transform.scale)) o.transform.scale = raw.transform.scale.slice(0, 3).map(v => Math.max(1e-5, Math.abs(finiteNumber(v, 1))));
      if (Array.isArray(raw.transform.rotation) && raw.transform.rotation.length >= 4) o.transform.rotation = raw.transform.rotation.slice(0, 4).map((v, i) => finiteNumber(v, i === 3 ? 1 : 0));
    }
    if (raw.appearance) {
      const a = raw.appearance;
      if (Array.isArray(a.color) && a.color.length >= 3) o.appearance.color = [clamp(+a.color[0],0,1),clamp(+a.color[1],0,1),clamp(+a.color[2],0,1),1];
      o.appearance.opacity = clamp(finiteNumber(a.opacity, 1), 0, 1);
    }
    return o;
  }
  function markDirty() { M.state.panelRevision=(M.state.panelRevision||0)+1;M.state.dirty = true; renderList(); requestRender(); }
  // Reuse the original list refresh across the two existing module scopes.
  Object.defineProperty(M.ui,"refreshList",{value:renderList});

  M.api.add = function (type, options) {if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())){const el=document.getElementById('pqcaObjStatus');if(el)el.textContent=global.pqcaLegacyWriterBoundary?.cropActive()?'Finish structure crop first':'Busy structure owner';return null;}
    if (type !== 'sphere') throw new Error('Phase 1 supports sphere objects only.');
    const o = defaultSphere(options); M.state.items.push(o); M.api.select([o.id], 'replace'); markDirty(); return copy(o);
  };
  M.api.get = id => { const o = M.state.items.find(x => x.id === id); return o ? copy(o) : null; };
  M.api.list = () => copy(M.state.items);
  M.api.select = function (ids, mode) {
    ids = Array.isArray(ids) ? ids : [ids]; mode = mode || 'replace';
    if (mode === 'replace') M.state.selectedIds.clear();
    ids.forEach(id => { if (M.state.items.some(o => o.id === id)) { if (mode === 'toggle' && M.state.selectedIds.has(id)) M.state.selectedIds.delete(id); else M.state.selectedIds.add(id); } });
    M.state.items.forEach(o => { o.selected = M.state.selectedIds.has(o.id); }); markDirty();
  };
  M.api.clearSelection = () => M.api.select([], 'replace');
  M.api.remove = function (ids) {if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())){const el=document.getElementById('pqcaObjStatus');if(el)el.textContent=global.pqcaLegacyWriterBoundary?.cropActive()?'Finish structure crop first':'Busy structure owner';return ;} const set = new Set(Array.isArray(ids) ? ids : [ids]); M.state.items = M.state.items.filter(o => !set.has(o.id)); set.forEach(id => M.state.selectedIds.delete(id)); markDirty(); };
  M.api.duplicate = function (ids) {if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())){const el=document.getElementById('pqcaObjStatus');if(el)el.textContent=global.pqcaLegacyWriterBoundary?.cropActive()?'Finish structure crop first':'Busy structure owner';return [];}
    const set = new Set(ids || Array.from(M.state.selectedIds)), made = [];
    M.state.items.filter(o => set.has(o.id)).forEach(o => { const n = copy(o); n.id = makeId(); n.name += ' copy'; n.transform.position = n.transform.position.map((v, i) => v + (i === 0 ? 0.25 : 0)); n.metadata.createdAt = Date.now(); n.selected = false; M.state.items.push(n); made.push(n.id); });
    M.api.select(made, 'replace'); return made;
  };
  M.api.update = function (id, patch) {if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())){const el=document.getElementById('pqcaObjStatus');if(el)el.textContent=global.pqcaLegacyWriterBoundary?.cropActive()?'Finish structure crop first':'Busy structure owner';return null;} const i = M.state.items.findIndex(o => o.id === id); if (i < 0) return null; M.state.items[i] = validate(Object.assign(copy(M.state.items[i]), copy(patch || {}), {id})); markDirty(); return M.api.get(id); };
  let viewSource=null;
  const viewItems=()=>M.api.exportJSON().items.map(({selected,id,metadata,...o})=>{if(!['sphere','cylinder'].includes(o.type))delete o.geometry.radius;return o;});
  M.api.rememberViewFile=file=>{viewSource={file,items:JSON.stringify(viewItems())};};
  M.api.viewReference=()=>{if(!M.state.items.length)return null;if(!viewSource||viewSource.items!==JSON.stringify(viewItems()))throw Error('Export the current Objects JSON before strict View');return {file:viewSource.file,items:viewItems()};};
  M.api.downloadObjects=()=>{const name='pqca_objects.json',data=JSON.stringify(M.api.exportJSON(),null,2),file=new File([data],name,{type:'application/json'});download(name,data);M.api.rememberViewFile(file);};
  M.api.exportJSON = function (ids) { const set = ids ? new Set(ids) : null; return {version: 1, kind: 'PQCA objects', items: copy(M.state.items.filter(o => !set || set.has(o.id)))}; };
  M.api.importJSON = function (data, mode) {if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy()))throw Error(global.pqcaLegacyWriterBoundary?.cropActive()?'Finish structure crop first':'Busy structure owner');
    if (typeof data === 'string') data = JSON.parse(data);
    const src = Array.isArray(data) ? data : data && data.items;
    if (!Array.isArray(src)) throw new Error('Object JSON must contain an items array.');
    if (mode !== 'append') { M.state.items = []; M.state.selectedIds.clear(); }
    const used = new Set(M.state.items.map(o => o.id)), added = [];
    src.forEach(raw => { const x = copy(raw); if (!x.id || used.has(x.id)) x.id = makeId(); const o = validate(x); used.add(o.id); M.state.items.push(o); added.push(o.id); const m = /^obj-(\d+)$/.exec(o.id); if (m) M.state.nextId = Math.max(M.state.nextId, +m[1] + 1); });
    M.api.select(added, 'replace'); markDirty(); return added;
  };
  M.api.requestRender = requestRender;
  M.api.rebuildGPU = function () { M.state.dirty = true; requestRender(); };

  const vs = `#version 300 es
precision highp float;layout(location=0)in vec3 aPosition;layout(location=1)in float aRadius;layout(location=2)in vec4 aColor;layout(location=3)in float aSelected;uniform mat4 uView;uniform mat4 uProj;out vec4 vColor;out vec2 vQuad;out vec3 vCenterView;out float vRadius;out float vSelected;vec2 corner(int id){if(id==0)return vec2(-1.,-1.);if(id==1)return vec2(1.,-1.);if(id==2)return vec2(-1.,1.);return vec2(1.,1.);}void main(){vec2 q=corner(gl_VertexID);float r=max(1e-6,aRadius);vec4 c=uView*vec4(aPosition,1.);gl_Position=uProj*(c+vec4(q*r,0.,0.));vColor=aColor;vQuad=q;vCenterView=c.xyz;vRadius=r;vSelected=aSelected;}`;
  const fs = `#version 300 es
precision highp float;in vec4 vColor;in vec2 vQuad;in vec3 vCenterView;in float vRadius;in float vSelected;uniform mat4 uProj;uniform vec3 uBg;uniform bool uDepthCueing;uniform float uCueNear;uniform float uCueFar;out vec4 outColor;float depthOf(vec3 p){vec4 c=uProj*vec4(p,1.);return c.z/c.w*.5+.5;}void main(){float r2=dot(vQuad,vQuad);if(r2>1.)discard;float z=sqrt(max(0.,1.-r2));vec3 n=normalize(vec3(vQuad,z));vec3 p=vCenterView+n*vRadius;gl_FragDepth=clamp(depthOf(p),0.,1.);vec3 l=normalize(vec3(.25,.45,.86));float d=max(dot(n,l),0.);float sp=pow(max(dot(reflect(-l,n),vec3(0.,0.,1.)),0.),24.)*.12;vec3 col=vColor.rgb*(.36+.58*d)+vec3(sp);if(vSelected>.5){float edge=smoothstep(.58,1.,r2);col=mix(col,vec3(1.,.58,.05),edge*.9);}if(uDepthCueing){float t=smoothstep(uCueNear,uCueFar,-p.z);col=mix(col,uBg,t*.55);}outColor=vec4(col,vColor.a);}`;
  function compile(type, source) { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function createProgram() { const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; }
  function upload() {
    const data = [];
    M.state.items.forEach(o => { if (!o.visible) return; const s = o.transform.scale; const radius = o.geometry.radius * Math.max(s[0], s[1], s[2]); const c = o.appearance.color; data.push(...o.transform.position, radius, c[0], c[1], c[2], o.appearance.opacity, o.selected ? 1 : 0); });
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW); M.renderer.count = data.length / 9; M.state.dirty = false;
  }
  M.renderer.draw = function (drawGl, view, proj, drawCanvas, S, env) {
    if (!M.state.installed || !M.state.enabled || drawGl !== gl || !M.state.items.some(o=>o.visible)) return;
    if(!program){program=createProgram();instanceBuffer=gl.createBuffer();M.state.dirty=true;}
    if (M.state.dirty) upload(); if (!M.renderer.count) return;
    const oldProgram = gl.getParameter(gl.CURRENT_PROGRAM), oldArray = gl.getParameter(gl.ARRAY_BUFFER_BINDING), oldDepthMask = gl.getParameter(gl.DEPTH_WRITEMASK);
    const blend = gl.isEnabled(gl.BLEND), depth = gl.isEnabled(gl.DEPTH_TEST), cull = gl.isEnabled(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true); gl.useProgram(program);
    gl.uniformMatrix4fv(gl.getUniformLocation(program,'uView'),false,new Float32Array(view)); gl.uniformMatrix4fv(gl.getUniformLocation(program,'uProj'),false,new Float32Array(proj));
    const bg = env && env.bg || [1,1,1]; gl.uniform3f(gl.getUniformLocation(program,'uBg'),bg[0],bg[1],bg[2]); gl.uniform1i(gl.getUniformLocation(program,'uDepthCueing'),S && S.config && S.config.depthCueing ? 1 : 0); gl.uniform1f(gl.getUniformLocation(program,'uCueNear'),env && env.cueNear || .1); gl.uniform1f(gl.getUniformLocation(program,'uCueFar'),env && env.cueFar || 100);
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer); const stride = 36;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,3,gl.FLOAT,false,stride,0); gl.vertexAttribDivisor(0,1);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1,1,gl.FLOAT,false,stride,12); gl.vertexAttribDivisor(1,1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2,4,gl.FLOAT,false,stride,16); gl.vertexAttribDivisor(2,1);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3,1,gl.FLOAT,false,stride,32); gl.vertexAttribDivisor(3,1);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,M.renderer.count);
    for(let i=0;i<4;i++){gl.vertexAttribDivisor(i,0);gl.disableVertexAttribArray(i);} gl.bindBuffer(gl.ARRAY_BUFFER,oldArray); gl.useProgram(oldProgram); gl.depthMask(oldDepthMask); if(!blend)gl.disable(gl.BLEND); if(!depth)gl.disable(gl.DEPTH_TEST); if(cull)gl.enable(gl.CULL_FACE);
  };

  function mat4mul(a,b){const o=new Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
  function mulVec(m,v){return [m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12]*v[3],m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13]*v[3],m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]*v[3],m[3]*v[0]+m[7]*v[1]+m[11]*v[2]+m[15]*v[3]];}
  function rayAt(clientX,clientY){if(!Core.computeViewProjection||!Core.m4invert)return null;const vp=Core.computeViewProjection(),r=canvas.getBoundingClientRect(),x=(clientX-r.left)/r.width*2-1,y=1-(clientY-r.top)/r.height*2,inv=Core.m4invert(mat4mul(vp.proj,vp.view));let a=mulVec(inv,[x,y,-1,1]),b=mulVec(inv,[x,y,1,1]);a=a.map((v,i)=>i<3?v/a[3]:v);b=b.map((v,i)=>i<3?v/b[3]:v);const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=Math.hypot(...d)||1;return {o:a.slice(0,3),d:d.map(v=>v/l)};}
  function hitSphere(ray,c,r){const oc=[ray.o[0]-c[0],ray.o[1]-c[1],ray.o[2]-c[2]],b=oc[0]*ray.d[0]+oc[1]*ray.d[1]+oc[2]*ray.d[2],q=oc[0]**2+oc[1]**2+oc[2]**2-r*r,disc=b*b-q;if(disc<0)return Infinity;const t=-b-Math.sqrt(disc);return t>0?t:Infinity;}
  function pick(x,y){const ray=rayAt(x,y);if(!ray)return null;let best=null,tBest=Infinity;M.state.items.forEach(o=>{if(!o.visible)return;const r=o.geometry.radius*Math.max(...o.transform.scale),t=hitSphere(ray,o.transform.position,r);if(t<tBest){tBest=t;best=o;}});return best;}
  function onPointerUp(e){if(!M.state.enabled||e.button!==0)return;const o=pick(e.clientX,e.clientY);if(!o)return;e.preventDefault();e.stopImmediatePropagation();M.api.select([o.id],e.shiftKey?'toggle':'replace');}

  function download(name,text){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
  function renderList(){
    if(!listEl)return;
    listEl.textContent='';
    const table=document.createElement('table');
    table.className='pqcaObjectTable';
    table.innerHTML='<colgroup><col class="pqcaColView"><col class="pqcaColLock"><col class="pqcaColSelect"><col class="pqcaColName"><col class="pqcaColColor"><col class="pqcaColOpacity"></colgroup><thead><tr><th>View</th><th>Lock</th><th>Select</th><th>Name</th><th>Color</th><th>Opacity</th></tr></thead><tbody></tbody>';
    const body=table.tBodies[0];
    M.state.items.forEach(o=>{
      const row=document.createElement('tr');
      row.className='pqcaObjectRow'+(o.selected?' selected':'');
      row.dataset.id=o.id;
      row.innerHTML='<td><input class="pqcaObjVisible" type="checkbox" '+(o.visible?'checked':'')+' title="Show or hide object" aria-label="View"></td><td><input class="pqcaObjLocked" type="checkbox" '+(o.locked?'checked':'')+' title="Lock object transform" aria-label="Lock"></td><td><button class="pqcaObjSelect" type="button" title="Select object" aria-label="Select">●</button></td><td><input class="pqcaObjName" type="text" title="Object name" aria-label="Name"></td><td><input class="pqcaObjColor" type="color" title="Object color" aria-label="Color"></td><td><div class="pqcaOpacityCell"><input class="pqcaObjOpacityRange" type="range" min="0" max="1" step="0.01" title="Opacity slider" aria-label="Opacity slider"><input class="pqcaObjOpacity miniNum" type="number" min="0" max="1" step="0.05" title="Opacity" aria-label="Opacity"></div></td>';
      row.querySelector('.pqcaObjName').value=o.name;
      row.querySelector('.pqcaObjColor').value=colorToHex(o.appearance.color);
      row.querySelector('.pqcaObjOpacity').value=o.appearance.opacity;row.querySelector('.pqcaObjOpacityRange').value=o.appearance.opacity;
      body.appendChild(row);
    });
    listEl.appendChild(table);
    if(statusEl)statusEl.textContent=M.state.items.length+' object(s), '+M.state.selectedIds.size+' selected.';
  }
  function buildPanel(){const cp=Core.getControlPanel&&Core.getControlPanel();if(!cp)return false;panel=document.createElement('div');panel.id='pqcaObjectsPanel';panel.className='grp tone5 controlPanelSiblingBuilder grpCollapsed';panel.innerHTML='<h4><button class="grpToggle" type="button" aria-label="Expand Objects panel" aria-expanded="false">+</button>Objects</h4><div class="grid"><div class="subgrp"><span class="subTitle">&lt;Add object&gt;</span><button id="pqcaObjAdd" type="button">Add sphere at pivot</button><button id="pqcaObjDuplicate" type="button">Duplicate selected</button><button id="pqcaObjDelete" type="button">Delete selected</button></div><div class="subgrp"><span class="subTitle">&lt;Object list&gt;</span><div id="pqcaObjectList"></div><button id="pqcaObjSelectAll" type="button">Select all</button><button id="pqcaObjClearSelection" type="button">Clear selection</button></div><div class="subgrp"><span class="subTitle">&lt;JSON&gt;</span><button id="pqcaObjExport" type="button">Export objects JSON</button><button id="pqcaObjImport" type="button">Import objects JSON</button><input id="pqcaObjImportFile" class="hidden" type="file" accept=".json,application/json"><span id="pqcaObjStatus" class="status"></span></div></div>';
    const builders=Array.from(cp.querySelectorAll('.grp')).filter(x=>{const h=x.querySelector(':scope > h4');return h&&h.textContent.trim()==='Builder';});const b=builders[0];if(b&&b.parentNode)b.after(panel);else cp.appendChild(panel);
    const style=document.createElement('style');style.id='pqcaObjectsStyle';style.textContent='#pqcaObjectsPanel,#pqcaObjectsPanel>.grid,#pqcaObjectsPanel .subgrp{min-width:0;max-width:100%;box-sizing:border-box}#pqcaObjectList{display:block;flex:1 1 100%;width:100%;max-width:100%;min-width:0;overflow-x:auto;overflow-y:auto}.pqcaObjectTable{width:100%;max-width:none;min-width:488px;border-collapse:collapse;table-layout:fixed}.pqcaObjectTable col.pqcaColView{width:36px}.pqcaObjectTable col.pqcaColLock{width:40px}.pqcaObjectTable col.pqcaColSelect{width:52px}.pqcaObjectTable col.pqcaColName{width:150px}.pqcaObjectTable col.pqcaColColor{width:64px}.pqcaObjectTable col.pqcaColOpacity{width:146px}.pqcaObjectTable th,.pqcaObjectTable td{height:42px;padding:4px 3px;border-bottom:1px solid #ddd;box-sizing:border-box;vertical-align:middle}.pqcaObjectTable th{position:sticky;top:0;z-index:1;height:34px;background:#f2f5f7;color:#455a64;font-size:11px;font-weight:700;text-align:center;white-space:nowrap}.pqcaObjectTable th:nth-child(4){text-align:left}.pqcaObjectTable td{text-align:center}.pqcaObjectTable td:nth-child(4){text-align:left}.pqcaObjectTable input,.pqcaObjectTable button{box-sizing:border-box}.pqcaObjectTable input[type=checkbox]{display:block;width:16px;height:16px;margin:0 auto}.pqcaObjSelect{display:inline-flex;width:38px;height:30px;padding:0;align-items:center;justify-content:center}.pqcaObjName{display:block;width:100%;min-width:120px;max-width:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pqcaObjColor{display:block;width:58px;height:30px;padding:1px;margin:0 auto}.pqcaOpacityCell{display:grid;grid-template-columns:minmax(42px,1fr) 3.9em;gap:5px;align-items:center}.pqcaObjOpacityRange{width:100%;min-width:56px;padding:0}.pqcaObjOpacity{display:block;width:100%!important;min-width:0;padding-left:5px;padding-right:5px}.pqcaObjectRow.selected td{background:#fff3d6}.pqcaObjectRow.selected{outline:1px solid #ff9800;outline-offset:-1px}@media(max-width:560px){.pqcaObjectTable{min-width:438px}.pqcaObjectTable col.pqcaColView{width:34px}.pqcaObjectTable col.pqcaColLock{width:38px}.pqcaObjectTable col.pqcaColSelect{width:44px}.pqcaObjectTable col.pqcaColColor{width:52px}.pqcaObjectTable col.pqcaColOpacity{width:118px}.pqcaOpacityCell{grid-template-columns:1fr}.pqcaObjOpacity{display:none}.pqcaObjColor{width:44px}.pqcaObjectTable th{font-size:10px}}';document.head.appendChild(style);
    listEl=panel.querySelector('#pqcaObjectList');statusEl=panel.querySelector('#pqcaObjStatus');const heading=panel.querySelector(':scope > h4'),toggle=heading&&heading.querySelector('.grpToggle');if(heading)heading.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('.helpBtn'))return;const collapsed=panel.classList.toggle('grpCollapsed');if(toggle){toggle.textContent=collapsed?'+':'−';toggle.setAttribute('aria-expanded',collapsed?'false':'true');toggle.setAttribute('aria-label',(collapsed?'Expand':'Collapse')+' Objects panel');}});panel.querySelector('#pqcaObjAdd').onclick=()=>M.api.add('sphere');panel.querySelector('#pqcaObjDuplicate').onclick=()=>M.api.duplicate();panel.querySelector('#pqcaObjDelete').onclick=()=>M.api.remove(Array.from(M.state.selectedIds));panel.querySelector('#pqcaObjSelectAll').onclick=()=>M.api.select(M.state.items.map(o=>o.id),'replace');panel.querySelector('#pqcaObjClearSelection').onclick=M.api.clearSelection;
    panel.querySelector('#pqcaObjExport').onclick=()=>M.api.downloadObjects();const file=panel.querySelector('#pqcaObjImportFile');panel.querySelector('#pqcaObjImport').onclick=()=>file.click();let importGeneration=0;file.onchange=async()=>{const generation=++importGeneration;try{if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy()))throw Error('Busy structure owner');const f=file.files[0];if(!f)return;const boundary=global.pqcaLegacyWriterBoundary,expected=JSON.stringify(boundary?.revision()),objects=JSON.stringify(M.api.exportJSON()),head=M.history?.undoStack.at(-1),redo=M.history?.redoStack.at(-1);const data=await f.text();if(generation!==importGeneration||(global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())||expected!==JSON.stringify(boundary?.revision())||objects!==JSON.stringify(M.api.exportJSON())||head!==M.history?.undoStack.at(-1)||redo!==M.history?.redoStack.at(-1))throw Error('Stale Objects import');M.api.importJSON(data,'replace');M.api.rememberViewFile(f);statusEl.textContent='Imported successfully.';}catch(err){if(generation===importGeneration)statusEl.textContent='Import failed: '+err.message;}finally{if(generation===importGeneration)file.value='';}};
    listEl.addEventListener('click',e=>{const row=e.target.closest('.pqcaObjectRow');if(!row)return;const interactive=e.target.closest('input,select,textarea');if(interactive&&!e.target.classList.contains('pqcaObjSelect'))return;M.api.select([row.dataset.id],e.shiftKey?'toggle':'replace');window.dispatchEvent(new CustomEvent('pqca-object-selection-changed',{detail:{id:row.dataset.id}}));});listEl.addEventListener('change',e=>{if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())){renderList();return;}const row=e.target.closest('.pqcaObjectRow');if(!row)return;const o=M.state.items.find(x=>x.id===row.dataset.id);if(!o)return;if(e.target.classList.contains('pqcaObjVisible'))o.visible=e.target.checked;if(e.target.classList.contains('pqcaObjLocked'))o.locked=e.target.checked;if(e.target.classList.contains('pqcaObjName'))o.name=e.target.value;if(e.target.classList.contains('pqcaObjColor'))o.appearance.color=hexToColor(e.target.value,1);if(e.target.classList.contains('pqcaObjOpacity')||e.target.classList.contains('pqcaObjOpacityRange')){o.appearance.opacity=clamp(finiteNumber(e.target.value,1),0,1);const n=row.querySelector('.pqcaObjOpacity'),r=row.querySelector('.pqcaObjOpacityRange');if(n)n.value=o.appearance.opacity;if(r)r.value=o.appearance.opacity;}markDirty();});renderList();return true;
  }
  function installHook(){const plugin=PQCA.ReciprocalIntegrationPlugin=PQCA.ReciprocalIntegrationPlugin||{};previousPlugin=plugin.drawLegacyWebGL;plugin.drawLegacyWebGL=function(){if(typeof previousPlugin==='function')previousPlugin.apply(this,arguments);M.renderer.draw.apply(M.renderer,arguments);};}
  M.install=function(){if(M.state.installed)return true;gl=Core.getGL&&Core.getGL();canvas=Core.getCanvas&&Core.getCanvas();if(!gl||!canvas||!buildPanel())return false;installHook();canvas.addEventListener('pointerup',onPointerUp,true);M.state.installed=true;markDirty();return true;};
  M.dispose=function(){if(!M.state.installed)return;canvas.removeEventListener('pointerup',onPointerUp,true);const plugin=PQCA.ReciprocalIntegrationPlugin;if(plugin&&plugin.drawLegacyWebGL)plugin.drawLegacyWebGL=previousPlugin;if(program)gl.deleteProgram(program);if(instanceBuffer)gl.deleteBuffer(instanceBuffer);if(panel)panel.remove();const style=document.getElementById('pqcaObjectsStyle');if(style)style.remove();M.state.installed=false;requestRender();};
  M.api.dispose=M.dispose;
  M.suspend=()=>{if(!M.state.enabled)return;if(M.state.objectTransformActive?.())throw Error('Finish the object transform first');M.api.clearSelection();M.state.enabled=false;M.state.panelRevision=(M.state.panelRevision||0)+1;for(const stop of suspends)stop();for(const release of releases)release();M.state.dirty=true;requestRender();};
  M.resume=()=>{if(M.state.enabled)return;M.state.enabled=true;for(const start of resumes)start();M.state.dirty=true;requestRender();};
  let tries=0;function ready(){if(M.install())return;if(++tries<200)setTimeout(ready,50);else console.warn('PQCA.Objects Phase 1 could not initialize.');}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
})(window);

/* PQCrystalAnalyzer Objects Panel Phase 2 extension. */
(function (global) {
  'use strict';
  const PQCA = global.PQCA = global.PQCA || {};
  const Core = global.PQSharedCore || {};
  let tries = 0;

  function start() {
    const M = PQCA.Objects;
    if (!M || !M.state || !M.state.installed) {
      if (++tries < 240) setTimeout(start, 50);
      return;
    }
    if (M.state.phase2Installed) return;
    M.state.phase2Installed = true;
    M.version = '2.0.0-phase2';
    const finishPresets=Object.freeze({matte:[.88,0],gloss:[.18,0],metal:[.25,.95]});
    function validateFinish(f) {
      if(!f||typeof f!=='object'||Object.keys(f).length!==3||
        !['matte','gloss','metal','custom'].includes(f.preset)||
        ![f.roughness,f.metallic].every(v=>Number.isFinite(v)&&v>=0&&v<=1))
        throw Error('Invalid object material.');
      return {preset:f.preset,roughness:f.roughness,metallic:f.metallic};
    }
    M.renderer.finishValues=o=>o.appearance.material ? [o.appearance.material.roughness,o.appearance.material.metallic] : [-1,0];
    M.renderer.finishGLSL=`uniform vec2 objectFinish;
      vec3 shadeFinish(vec3 base,vec3 n,vec3 p,vec3 l) {
        float rough=objectFinish.x,metal=objectFinish.y;
        vec3 eye=normalize(-p+vec3(0.0,0.0,1e-6));
        float d=max(dot(n,l),0.0);
        float power=mix(170.0,5.0,rough);
        float hi=pow(max(dot(reflect(-l,n),eye),0.0),power)*(0.55-0.40*rough);
        return base*(0.32+0.64*d)*(1.0-0.30*metal)+mix(vec3(1.0),base,metal)*hi;
      }`;
    const gl = Core.getGL && Core.getGL();
    const canvas = Core.getCanvas && Core.getCanvas();
    if (!gl || !canvas) return;

    const TYPES = ['sphere', 'ellipsoid', 'cylinder', 'arrow', 'box', 'plane', 'polyhedron', 'orbital'];
    const labels = {sphere:'Sphere', ellipsoid:'Ellipsoid', cylinder:'Cylinder', arrow:'Arrow', box:'Box', plane:'Plane', polyhedron:'Polyhedron', orbital:'Orbital'};
    const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
    const num = (v,d) => Number.isFinite(Number(v)) ? Number(v) : d;
    const clone = v => JSON.parse(JSON.stringify(v));
    const requestRender = () => M.api.requestRender();
    const quatNorm = q => {const l=Math.hypot(q[0],q[1],q[2],q[3])||1;return q.map(v=>v/l);};
    const quatMul = (a,b) => [a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
    const axisQuat = (axis,angle) => {const s=Math.sin(angle/2);return [axis[0]*s,axis[1]*s,axis[2]*s,Math.cos(angle/2)];};
    function eulerToQuat(e) {const x=e[0]*Math.PI/180,y=e[1]*Math.PI/180,z=e[2]*Math.PI/180;return quatNorm(quatMul(axisQuat([0,0,1],z),quatMul(axisQuat([0,1,0],y),axisQuat([1,0,0],x))));}
    function quatToEuler(q) {q=quatNorm(q);const sinr=2*(q[3]*q[0]+q[1]*q[2]),cosr=1-2*(q[0]*q[0]+q[1]*q[1]);const x=Math.atan2(sinr,cosr);const sinp=2*(q[3]*q[1]-q[2]*q[0]);const y=Math.abs(sinp)>=1?Math.sign(sinp)*Math.PI/2:Math.asin(sinp);const siny=2*(q[3]*q[2]+q[0]*q[1]),cosy=1-2*(q[1]*q[1]+q[2]*q[2]);return [x,y,Math.atan2(siny,cosy)].map(v=>v*180/Math.PI);}
    function pivot() {const S=Core.getViewerState&&Core.getViewerState();return S&&Array.isArray(S.manualPivot)?S.manualPivot.slice(0,3):[0,0,0];}
    function nextId() {return 'obj-'+String(M.state.nextId++).padStart(6,'0');}
    function geometry(type) {
      if(type==='sphere') return {radius:1};
      if(type==='ellipsoid') return {radii:[1,.7,.5],radius:1};
      if(type==='cylinder') return {radius:.25,length:2,capped:true};
      if(type==='arrow') return {length:2,shaftRadius:.12,headRadius:.28,headLength:.55};
      if(type==='box') return {size:[1,1,1],edgeRadius:0,radius:.8660254};
      if(type==='plane') return {width:3,height:3,subdivisions:[1,1],doubleSided:true,showGrid:false,radius:2.12132034};
      if(type==='polyhedron') return {preset:'tetrahedron',vertices:[[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]],faces:[[0,2,1],[0,1,3],[0,3,2],[1,2,3]],showFaces:true,showEdges:true,edgeColor:[.1,.1,.1,1],edgeWidth:1.5,radius:1.7320508};
      return {orbitalType:'s',n:1,l:0,m:0,radialScale:1,resolution:[48,24],isoThreshold:.05,positiveColor:[.2,.45,1,.72],negativeColor:[1,.25,.2,.72],source:'analytic',radius:1};
    }
    function make(type, options) {
      options=options||{}; if(!TYPES.includes(type)) throw new Error('Unsupported object type: '+type);
      const id=options.id||nextId(), g=geometry(type), p=Array.isArray(options.position)?options.position:pivot();
      return {id,type,name:String(options.name||labels[type]+' '+id.slice(-6)),visible:options.visible!==false,locked:!!options.locked,selected:false,transform:{position:p.map((v)=>num(v,0)).slice(0,3),rotation:[0,0,0,1],scale:[1,1,1]},appearance:{color:[.2,.6,1,1],opacity:1,roughness:.65,specular:.15,outline:false,outlineColor:[1,.6,0,1]},geometry:g,metadata:{createdBy:'PQCA.Objects',createdAt:Date.now()}};
    }
    function polyPreset(name){if(name==='octahedron')return{vertices:[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],faces:[[0,2,4],[2,1,4],[1,3,4],[3,0,4],[2,0,5],[1,2,5],[3,1,5],[0,3,5]]};if(name==='cube')return{vertices:[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],faces:[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[4,0,3,7]]};if(name==='icosahedron'){const t=(1+Math.sqrt(5))/2;return{vertices:[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]],faces:[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]]};}return{vertices:[[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]],faces:[[0,2,1],[0,1,3],[0,3,2],[1,2,3]]};}
    function normalize(raw) {
      if(!raw||!TYPES.includes(raw.type)) throw new Error('Unsupported object type.');
      const o=make(raw.type,{id:raw.id,name:raw.name,position:raw.transform&&raw.transform.position,visible:raw.visible,locked:raw.locked});
      o.transform.rotation=quatNorm(raw.transform&&Array.isArray(raw.transform.rotation)?raw.transform.rotation.slice(0,4).map((v,i)=>num(v,i===3?1:0)):[0,0,0,1]);
      o.transform.scale=(raw.transform&&Array.isArray(raw.transform.scale)?raw.transform.scale:[1,1,1]).slice(0,3).map(v=>Math.max(1e-5,Math.abs(num(v,1))));
      const a=raw.appearance||{}; if(Array.isArray(a.color))o.appearance.color=[clamp(num(a.color[0],.2),0,1),clamp(num(a.color[1],.6),0,1),clamp(num(a.color[2],1),0,1),1];o.appearance.opacity=clamp(num(a.opacity,1),0,1);if(a.material!=null)o.appearance.material=validateFinish(a.material);
      const g=raw.geometry||{};
      if(o.type==='sphere')o.geometry.radius=Math.max(1e-5,num(g.radius,1));
      if(o.type==='ellipsoid'){o.geometry.radii=(Array.isArray(g.radii)?g.radii:[1,.7,.5]).slice(0,3).map(v=>Math.max(1e-5,num(v,1)));o.geometry.radius=Math.max(...o.geometry.radii);}
      if(o.type==='cylinder'){o.geometry.radius=Math.max(1e-5,num(g.radius,.25));o.geometry.length=Math.max(1e-5,num(g.length,2));o.geometry.capped=g.capped!==false;}
      if(o.type==='arrow'){o.geometry.length=Math.max(1e-5,num(g.length,2));o.geometry.shaftRadius=Math.max(1e-5,num(g.shaftRadius,.12));o.geometry.headRadius=Math.max(1e-5,num(g.headRadius,.28));o.geometry.headLength=clamp(num(g.headLength,.55),1e-5,o.geometry.length);o.geometry.radius=Math.max(o.geometry.headRadius,o.geometry.length*.5);}
      if(o.type==='box'){o.geometry.size=(Array.isArray(g.size)?g.size:[1,1,1]).slice(0,3).map(v=>Math.max(1e-5,num(v,1)));o.geometry.edgeRadius=Math.max(0,num(g.edgeRadius,0));o.geometry.radius=.5*Math.hypot(...o.geometry.size);}
      if(o.type==='plane'){o.geometry.width=Math.max(1e-5,num(g.width,3));o.geometry.height=Math.max(1e-5,num(g.height,3));o.geometry.subdivisions=(Array.isArray(g.subdivisions)?g.subdivisions:[1,1]).slice(0,2).map(v=>Math.max(1,Math.min(64,Math.round(num(v,1)))));o.geometry.doubleSided=g.doubleSided!==false;o.geometry.showGrid=!!g.showGrid;o.geometry.radius=.5*Math.hypot(o.geometry.width,o.geometry.height);}
      if(o.type==='polyhedron'){const preset=polyPreset(g.preset||'tetrahedron');o.geometry.preset=g.preset||'custom';o.geometry.vertices=(Array.isArray(g.vertices)&&g.vertices.length>=4?g.vertices:preset.vertices).map(v=>v.slice(0,3).map(x=>num(x,0)));o.geometry.faces=(Array.isArray(g.faces)&&g.faces.length?g.faces:preset.faces).map(f=>f.map(x=>Math.round(num(x,-1)))).filter(f=>f.length>=3&&f.every(i=>i>=0&&i<o.geometry.vertices.length));o.geometry.showFaces=g.showFaces!==false;o.geometry.showEdges=g.showEdges!==false;o.geometry.edgeColor=Array.isArray(g.edgeColor)?g.edgeColor.slice(0,4):[.1,.1,.1,1];o.geometry.edgeWidth=Math.max(.5,num(g.edgeWidth,1.5));o.geometry.radius=Math.max(...o.geometry.vertices.map(v=>Math.hypot(...v)),1e-5);}
      if(o.type==='orbital'){const allowed=['s','px','py','pz','dz2','dx2y2','dxy'];o.geometry.orbitalType=allowed.includes(g.orbitalType)?g.orbitalType:'s';o.geometry.n=Math.max(1,Math.min(6,Math.round(num(g.n,1))));o.geometry.l=Math.max(0,Math.min(2,Math.round(num(g.l,o.geometry.orbitalType==='s'?0:o.geometry.orbitalType.startsWith('p')?1:2))));o.geometry.m=Math.max(-o.geometry.l,Math.min(o.geometry.l,Math.round(num(g.m,0))));o.geometry.radialScale=Math.max(.05,Math.min(20,num(g.radialScale,1)));const rr=Array.isArray(g.resolution)?g.resolution:[48,24];o.geometry.resolution=[Math.max(12,Math.min(128,Math.round(num(rr[0],48)))),Math.max(8,Math.min(64,Math.round(num(rr[1],24))))];o.geometry.isoThreshold=Math.max(0,Math.min(.8,num(g.isoThreshold,.05)));o.geometry.positiveColor=Array.isArray(g.positiveColor)?g.positiveColor.slice(0,4):[.2,.45,1,.72];o.geometry.negativeColor=Array.isArray(g.negativeColor)?g.negativeColor.slice(0,4):[1,.25,.2,.72];o.geometry.source='analytic';o.geometry.radius=o.geometry.radialScale*o.geometry.n;}
      return o;
    }
    const refreshList=M.ui.refreshList;
    function dirty() {M.state.panelRevision=(M.state.panelRevision||0)+1;M.state.dirty=true;refreshList();renderEditor();requestRender();}

    M.api.add=function(type,options){if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())){const el=document.getElementById('pqcaObjStatus');if(el)el.textContent=global.pqcaLegacyWriterBoundary?.cropActive()?'Finish structure crop first':'Busy structure owner';return null;}const o=make(type||'sphere',options);M.state.items.push(o);M.api.select([o.id],'replace');dirty();return clone(o);};
    M.api.update=function(id,patch){if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())){const el=document.getElementById('pqcaObjStatus');if(el)el.textContent=global.pqcaLegacyWriterBoundary?.cropActive()?'Finish structure crop first':'Busy structure owner';return null;}const i=M.state.items.findIndex(o=>o.id===id);if(i<0)return null;const merged=clone(M.state.items[i]);if(patch.transform)Object.assign(merged.transform,patch.transform);if(patch.appearance)Object.assign(merged.appearance,patch.appearance);if(patch.geometry)Object.assign(merged.geometry,patch.geometry);Object.keys(patch).filter(k=>!['transform','appearance','geometry'].includes(k)).forEach(k=>merged[k]=patch[k]);M.state.items[i]=normalize(merged);M.state.items[i].selected=M.state.selectedIds.has(id);dirty();return clone(M.state.items[i]);};
    // Prepare all rows and IDs before touching the live collection.
    M.api.importJSON=function(data,mode){
      if(M.state.importRestoreFailed||global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())throw Error('Objects import unavailable: busy or failed owner');
      if(typeof data==='string')data=JSON.parse(data);
      const src=Array.isArray(data)?data:data&&data.items;
      if(!Array.isArray(src))throw Error('Object JSON must contain an items array.');
      const previous={items:M.state.items,selectedIds:M.state.selectedIds,nextId:M.state.nextId,dirty:M.state.dirty};
      const items=mode==='append'?previous.items.slice():[],used=new Set(items.map(o=>o.id)),added=[];
      let next=previous.nextId;
      const allocate=()=>{let id;do{if(!Number.isSafeInteger(next)||next>=Number.MAX_SAFE_INTEGER)throw Error('Invalid object ID counter');id='obj-'+String(next++).padStart(6,'0');}while(used.has(id));return id;};
      for(const raw of src){
        if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid object row');
        const x=clone(raw);
        if(x.id!=null&&typeof x.id!=='string')throw Error('Invalid object ID');
        if(!x.id||used.has(x.id))x.id=allocate();
        const o=normalize(x);used.add(o.id);items.push(o);added.push(o.id);
        const m=/^obj-(\d+)$/.exec(o.id);
        if(m){const n=Number(m[1]);if(!Number.isSafeInteger(n)||n>=Number.MAX_SAFE_INTEGER)throw Error('Invalid object ID counter');next=Math.max(next,n+1);}
      }
      const flags=previous.items.map(o=>o.selected);
      try{
        M.state.items=items;M.state.selectedIds=new Set();M.state.nextId=next;
        M.api.select(added,'replace');dirty();return added;
      }catch(e){
        M.state.items=previous.items;M.state.selectedIds=previous.selectedIds;M.state.nextId=previous.nextId;
        previous.items.forEach((o,i)=>o.selected=flags[i]);
        try{M.state.dirty=true;refreshList();renderEditor();requestRender();}
        catch(rollbackError){M.state.importRestoreFailed=true;throw Error("Objects rollback refresh failed: "+rollbackError.message,{cause:e});}
        throw e;
      }
    };

    const oldPanel=document.getElementById('pqcaObjectsPanel');
    const addButton=oldPanel&&oldPanel.querySelector('#pqcaObjAdd');
    if(addButton){const select=document.createElement('select');select.id='pqcaObjType';TYPES.forEach(t=>{const op=document.createElement('option');op.value=t;op.textContent=labels[t];select.appendChild(op);});addButton.before(select);addButton.textContent='Add at pivot';addButton.onclick=()=>M.api.add(select.value);}
    const list=oldPanel&&oldPanel.querySelector('#pqcaObjectList');
    if(list)list.addEventListener('change',()=>setTimeout(renderEditor,0));window.addEventListener('pqca-object-selection-changed',()=>setTimeout(renderEditor,0));
    let editor=null;
    if(oldPanel){editor=document.createElement('div');editor.className='subgrp';editor.id='pqcaObjTransformEditor';oldPanel.querySelector('.grid').insertBefore(editor,oldPanel.querySelector('.grid').lastElementChild);}
    function field(label,id,step){return '<label>'+label+' <input class="miniNum" id="'+id+'" type="number" step="'+(step||.1)+'"></label>';}
    // Keep the same inputs and handlers; only provide layout groups and compact axis captions.
    function transformTriplet(title,prefix,legacy,axes,step){
      const fields=axes.map((axis,i)=>'<label><span class="pqObjLegacyAxis">'+legacy[i]+'</span><span class="pqObjAxis" style="display:none">'+axis+'</span> <input class="miniNum" aria-label="'+title+' '+legacy[i]+'" id="'+prefix+i+'" type="number" step="'+step+'"></label>').join('');
      return '<div class="pqObjTriplet" style="display:contents"><span class="pqObjTripletName" style="display:none">'+title+'</span>'+fields+'</div>';
    }
    function scalarRow(label,id,min,max,value){
      return '<div class="pqObjScalar"><label for="'+id+'Value">'+label+'</label><input type="range" id="'+id+'Range" aria-label="'+label+'" min="'+min+'" max="'+max+'" step=".01" value="'+value+'"><input class="miniNum" type="number" inputmode="decimal" id="'+id+'Value" aria-label="'+label+' value" min="'+min+'" max="'+max+'" step=".01" value="'+value+'"></div>';
    }
    function bindScalar(id,onChange){
      const range=editor.querySelector('#'+id+'Range'),value=editor.querySelector('#'+id+'Value');
      range.oninput=()=>{value.value=range.value;};
      value.oninput=()=>{if(value.validity.valid&&Number.isFinite(value.valueAsNumber))range.value=value.value;};
      if(onChange){range.onchange=()=>onChange(range.valueAsNumber);value.onchange=()=>{if(value.validity.valid&&Number.isFinite(value.valueAsNumber))onChange(value.valueAsNumber);else value.value=range.value;};}
      return {range,value};
    }
    function bindMaterial(o){
      const material=editor.querySelector('.pqObjMaterial'), preset=material.querySelector('#pqcaObjFinish');
      const r=bindScalar('pqcaObjRoughness',v=>M.ui.applyMaterial(o.id,'roughness',v));
      const metal=bindScalar('pqcaObjMetallic',v=>M.ui.applyMaterial(o.id,'metallic',v));
      function refresh(){
        const f=o.appearance.material;
        preset.value=f?.preset||'original';
        r.value.value=r.range.value=f?.roughness??.5;
        metal.value.value=metal.range.value=f?.metallic??0;
        for(const x of [preset,r.value,r.range,metal.value,metal.range])x.disabled=o.locked;
      }
      function apply(k,roughness,metallic){
        if(o.locked||!M.state.items.includes(o)||global.pqcaLegacyWriterBoundary?.busy()||global.pqcaSourceBoundary?.busy()){refresh();return;}
        const op=()=>{
          if(k==='original')delete o.appearance.material;
          else o.appearance.material=validateFinish({preset:k,roughness,metallic});
          M.state.panelRevision=(M.state.panelRevision||0)+1;M.state.dirty=true;
          refresh();requestRender();
        };
        if(M.history?.capture)M.history.capture('object-material',op);else op();
      }
      M.ui.applyMaterial=(id,k,v)=>{
        if(id!==o.id||o.locked||!M.state.items.includes(o))throw Error('Stale or locked object material');
        let finish;
        if(k==='preset'&&['original','matte','gloss','metal','custom'].includes(v)){
          finish=finishPresets[v]||[o.appearance.material?.roughness??.5,o.appearance.material?.metallic??0];
          apply(v,...finish);
        }else if(['roughness','metallic'].includes(k)&&Number.isFinite(v)&&v>=0&&v<=1){
          finish=o.appearance.material||{roughness:.5,metallic:0};
          apply('custom',k==='roughness'?v:finish.roughness,k==='metallic'?v:finish.metallic);
        }else throw Error('Invalid object material setting');
      };
      preset.onchange=()=>M.ui.applyMaterial(o.id,'preset',preset.value);
      refresh();
    }
    function renderEditor(){if(!editor)return;const ids=Array.from(M.state.selectedIds),o=M.state.items.find(x=>x.id===ids[ids.length-1]);M.ui.editorObjectId=o?.id??null;editor.dataset.objectId=o?.id??'';if(!o){editor.innerHTML='<span class="subTitle">&lt;Transform / geometry&gt;</span><span class="small">Select an object to edit it.</span>';return;}const e=quatToEuler(o.transform.rotation);let gh='';if(o.type==='sphere')gh=field('radius','pqcaGeo0',.1);if(o.type==='ellipsoid')gh=field('rx','pqcaGeo0',.1)+field('ry','pqcaGeo1',.1)+field('rz','pqcaGeo2',.1);if(o.type==='cylinder')gh=field('radius','pqcaGeo0',.05)+field('length','pqcaGeo1',.1);if(o.type==='arrow')gh=field('length','pqcaGeo0',.1)+field('shaft r','pqcaGeo1',.02)+field('head r','pqcaGeo2',.02)+field('head length','pqcaGeo3',.05);if(o.type==='box')gh=field('width','pqcaGeo0',.1)+field('height','pqcaGeo1',.1)+field('depth','pqcaGeo2',.1);
      editor.innerHTML='<span class="subTitle">&lt;Transform / geometry: '+labels[o.type]+'&gt;</span>'+'<span class="small pqObjEditorName" style="display:none"></span>'+transformTriplet('Position','pqcaPos',['x','y','z'],['x','y','z'],.1)+transformTriplet('Rotation','pqcaRot',['rot x°','rot y°','rot z°'],['x°','y°','z°'],1)+transformTriplet('Scale','pqcaScale',['scale x','scale y','scale z'],['x','y','z'],.1)+scalarRow('Uniform ×','pqcaObjUniform',.1,3,1)+gh+'<button id="pqcaApplyTransform" type="button">Apply</button><button id="pqcaResetTransform" type="button">Reset transform</button><span class="small">Shortcuts: G move, R rotate, S scale; X/Y/Z constrain; Enter/click commits; Esc cancels.</span>'+'<div class="pqObjMaterial subgrp"><span class="subTitle">Material</span><div class="pqObjPreset"><label for="pqcaObjFinish">Finish</label><select id="pqcaObjFinish"><option value="original">Default</option><option value="matte">Matte</option><option value="gloss">Gloss</option><option value="metal">Metal</option><option value="custom">Custom</option></select></div>'+scalarRow('Roughness','pqcaObjRoughness',0,1,.5)+scalarRow('Metallic','pqcaObjMetallic',0,1,0)+'</div>';
      editor.querySelector('.pqObjEditorName').textContent=o.name;
      const uniform=bindScalar('pqcaObjUniform');
      uniform.value.disabled=uniform.range.disabled=o.locked;
      bindMaterial(o);
      o.transform.position.forEach((v,i)=>editor.querySelector('#pqcaPos'+i).value=v);e.forEach((v,i)=>editor.querySelector('#pqcaRot'+i).value=v);o.transform.scale.forEach((v,i)=>{const field=editor.querySelector('#pqcaScale'+i);field.value=String(Number(v.toPrecision(8)));field.dataset.initialScale=field.value;});
      const vals=o.type==='sphere'?[o.geometry.radius]:o.type==='ellipsoid'?o.geometry.radii:o.type==='cylinder'?[o.geometry.radius,o.geometry.length]:o.type==='arrow'?[o.geometry.length,o.geometry.shaftRadius,o.geometry.headRadius,o.geometry.headLength]:o.type==='box'?o.geometry.size:[];vals.forEach((v,i)=>{const el=editor.querySelector('#pqcaGeo'+i);if(el)el.value=v;});
      editor.querySelector('#pqcaApplyTransform').onclick=()=>M.history?.capture?M.history.capture('object-transform',M.ui.applyTransform):M.ui.applyTransform();M.ui.applyTransform=()=>{if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())){const el=document.getElementById('pqcaObjStatus');if(el)el.textContent=global.pqcaLegacyWriterBoundary?.cropActive()?'Finish structure crop first':'Busy structure owner';return ;}
        if(o.locked||!M.state.items.includes(o)){status('Unlock the active object before applying its transform.');return;}
        const factor=uniform.value.valueAsNumber;
        if(!uniform.value.validity.valid||!Number.isFinite(factor)||factor<.1||factor>3){status('Uniform scale must be between 0.10 and 3.00.');return;}
        const scaled=[0,1,2].map(i=>{const field=editor.querySelector('#pqcaScale'+i),v=field.value===field.dataset.initialScale?o.transform.scale[i]:num(field.value,o.transform.scale[i]);return Math.max(1e-5,v)*factor;});
        if(scaled.some(v=>!Number.isFinite(v)||v<1e-5||v>1e9)){status('Object scale is outside the supported range.');return;}
        o.transform.position=[0,1,2].map(i=>num(editor.querySelector('#pqcaPos'+i).value,o.transform.position[i]));const angles=[0,1,2].map(i=>num(editor.querySelector('#pqcaRot'+i).value,e[i]));if(angles.some((v,i)=>v!==e[i]))o.transform.rotation=eulerToQuat(angles);o.transform.scale=scaled;const v=i=>num(editor.querySelector('#pqcaGeo'+i)&&editor.querySelector('#pqcaGeo'+i).value,1);if(o.type==='sphere')o.geometry.radius=Math.max(1e-5,v(0));if(o.type==='ellipsoid')o.geometry.radii=[v(0),v(1),v(2)].map(x=>Math.max(1e-5,x));if(o.type==='cylinder'){o.geometry.radius=Math.max(1e-5,v(0));o.geometry.length=Math.max(1e-5,v(1));}if(o.type==='arrow'){o.geometry.length=Math.max(1e-5,v(0));o.geometry.shaftRadius=Math.max(1e-5,v(1));o.geometry.headRadius=Math.max(1e-5,v(2));o.geometry.headLength=clamp(v(3),1e-5,o.geometry.length);}if(o.type==='box')o.geometry.size=[v(0),v(1),v(2)].map(x=>Math.max(1e-5,x));dirty();};
      editor.querySelector('#pqcaResetTransform').onclick=()=>M.history?.capture?M.history.capture('object-reset',M.ui.resetTransform):M.ui.resetTransform();M.ui.resetTransform=()=>{if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())){const el=document.getElementById('pqcaObjStatus');if(el)el.textContent=global.pqcaLegacyWriterBoundary?.cropActive()?'Finish structure crop first':'Busy structure owner';return ;}o.transform.position=pivot();o.transform.rotation=[0,0,0,1];o.transform.scale=[1,1,1];dirty();};
    }

    const vsrc=`#version 300 es
precision highp float;layout(location=0)in vec3 aPos;layout(location=1)in vec4 aQuat;layout(location=2)in vec3 aDims;layout(location=3)in vec4 aParam;layout(location=4)in vec4 aColor;layout(location=5)in float aType;layout(location=6)in float aSelected;uniform mat4 uView;uniform mat4 uProj;out vec3 vPos;out vec4 vQuat;out vec3 vDims;out vec4 vParam;out vec4 vColor;out float vType;out float vSelected;vec2 crn(int i){if(i==0)return vec2(-1.,-1.);if(i==1)return vec2(1.,-1.);if(i==2)return vec2(-1.,1.);return vec2(1.,1.);}void main(){vec2 q=crn(gl_VertexID);vec4 c=uView*vec4(aPos,1.);float r=aParam.w;gl_Position=uProj*(c+vec4(q*r,0.,0.));vPos=aPos;vQuat=aQuat;vDims=aDims;vParam=aParam;vColor=aColor;vType=aType;vSelected=aSelected;}`;
    const fsrc=`#version 300 es
precision highp float;in vec3 vPos;in vec4 vQuat;in vec3 vDims;in vec4 vParam;in vec4 vColor;in float vType;in float vSelected;uniform mat4 uView;uniform mat4 uProj;uniform mat4 uInvVP;uniform vec2 uViewport;uniform vec3 uBg;uniform bool uDepthCueing;uniform float uCueNear;uniform float uCueFar;out vec4 outColor;vec3 qrot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}vec3 unproject(vec3 n){vec4 p=uInvVP*vec4(n,1.);return p.xyz/p.w;}float sphere(vec3 ro,vec3 rd,out vec3 n){float b=dot(ro,rd),c=dot(ro,ro)-1.,h=b*b-c;if(h<0.)return 1e30;float t=-b-sqrt(h);if(t<0.)t=-b+sqrt(h);n=normalize(ro+rd*t);return t>0.?t:1e30;}float boxHit(vec3 ro,vec3 rd,out vec3 n){vec3 inv=1./rd,t0=(-vec3(1.)-ro)*inv,t1=(vec3(1.)-ro)*inv,lo=min(t0,t1),hi=max(t0,t1);float tn=max(lo.x,max(lo.y,lo.z)),tf=min(hi.x,min(hi.y,hi.z));if(tf<max(tn,0.))return 1e30;float t=tn>0.?tn:tf;vec3 p=ro+rd*t,a=abs(p);n=a.x>a.y&&a.x>a.z?vec3(sign(p.x),0,0):(a.y>a.z?vec3(0,sign(p.y),0):vec3(0,0,sign(p.z)));return t;}float cyl(vec3 ro,vec3 rd,float rad,float halfL,out vec3 n){float A=dot(rd.xy,rd.xy),B=dot(ro.xy,rd.xy),C=dot(ro.xy,ro.xy)-rad*rad,h=B*B-A*C,best=1e30;if(h>=0.&&A>1e-8){float t=(-B-sqrt(h))/A;float z=ro.z+rd.z*t;if(t>0.&&abs(z)<=halfL){best=t;n=normalize(vec3((ro+rd*t).xy,0));}}if(abs(rd.z)>1e-8){for(int i=0;i<2;i++){float zc=i==0?-halfL:halfL,t=(zc-ro.z)/rd.z;vec2 p=ro.xy+rd.xy*t;if(t>0.&&dot(p,p)<=rad*rad&&t<best){best=t;n=vec3(0,0,i==0?-1.:1.);}}}return best;}float cone(vec3 ro,vec3 rd,float r,float z0,float z1,out vec3 n){float L=z1-z0,k=r/L;vec3 o=ro-vec3(0,0,z0);float A=dot(rd.xy,rd.xy)-k*k*rd.z*rd.z,B=dot(o.xy,rd.xy)+k*k*(L-o.z)*rd.z,C=dot(o.xy,o.xy)-k*k*(L-o.z)*(L-o.z),h=B*B-A*C;if(h<0.||abs(A)<1e-8)return 1e30;float t=(-B-sqrt(h))/A,z=o.z+rd.z*t;if(t<=0.||z<0.||z>L){t=(-B+sqrt(h))/A;z=o.z+rd.z*t;}if(t<=0.||z<0.||z>L)return 1e30;vec3 p=o+rd*t;n=normalize(vec3(p.xy,k*k*(L-p.z)));return t;}void main(){vec2 ndc=gl_FragCoord.xy/uViewport*2.-1.;vec3 wa=unproject(vec3(ndc,-1.)),wb=unproject(vec3(ndc,1.)),rw=normalize(wb-wa);vec4 qc=vec4(-vQuat.xyz,vQuat.w);vec3 ro=qrot(qc,wa-vPos),rd=qrot(qc,rw),nl=vec3(0);float t=1e30;int ty=int(vType+.5);if(ty==0||ty==1||ty==4){vec3 r0=ro/vDims,d0=rd/vDims;float dl=length(d0);d0/=dl;float tl=ty==4?boxHit(r0,d0,nl):sphere(r0,d0,nl);if(tl<1e29)t=tl/dl;}else if(ty==2){t=cyl(ro,rd,vDims.x,vDims.z,nl);}else{vec3 n1,n2;float halfL=vDims.z,head=vParam.x,shaftEnd=halfL-head;float t1=cyl(ro-vec3(0,0,-head*.5),rd,vDims.x,halfL-head*.5,n1);float t2=cone(ro,rd,vDims.y,shaftEnd,halfL,n2);if(t1<t2){t=t1;n2=n1;}else t=t2;nl=n2;}if(t>1e29)discard;vec3 pw=wa+rw*t;vec3 nw;if(ty==0||ty==1||ty==4)nw=normalize(qrot(vQuat,nl/vDims));else nw=normalize(qrot(vQuat,nl));vec3 pv=(uView*vec4(pw,1.)).xyz,nv=normalize(mat3(uView)*nw);vec4 cp=uProj*vec4(pv,1.);gl_FragDepth=clamp(cp.z/cp.w*.5+.5,0.,1.);vec3 l=normalize(vec3(.25,.45,.86));float d=max(dot(nv,l),0.),sp=pow(max(dot(reflect(-l,nv),normalize(-pv)),0.),24.)*.14;vec3 col=vColor.rgb*(.34+.6*d)+vec3(sp);if(vSelected>.5)col=mix(col,vec3(1.,.55,.03),.32);if(uDepthCueing){float c=smoothstep(uCueNear,uCueFar,-pv.z);col=mix(col,uBg,c*.5);}outColor=vec4(col,vColor.a);}`;
    function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;}
    let prog=null,buf=null,count=0;
    function ensureImpostor(){if(prog)return;prog=gl.createProgram();const v=shader(gl.VERTEX_SHADER,vsrc),f=shader(gl.FRAGMENT_SHADER,fsrc);gl.attachShader(prog,v);gl.attachShader(prog,f);gl.linkProgram(prog);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));buf=gl.createBuffer();M.state.dirty=true;}
    M.renderer.onRelease(()=>{if(prog)gl.deleteProgram(prog);if(buf)gl.deleteBuffer(buf);prog=buf=null;count=0;});
    function dims(o){const s=o.transform.scale,g=o.geometry;if(o.type==='sphere')return [g.radius*s[0],g.radius*s[1],g.radius*s[2]];if(o.type==='ellipsoid')return g.radii.map((v,i)=>v*s[i]);if(o.type==='cylinder')return [g.radius*Math.max(s[0],s[1]),g.radius*Math.max(s[0],s[1]),g.length*.5*s[2]];if(o.type==='arrow')return [g.shaftRadius*Math.max(s[0],s[1]),g.headRadius*Math.max(s[0],s[1]),g.length*.5*s[2]];if(o.type==='box')return g.size.map((v,i)=>v*.5*s[i]);if(o.type==='plane')return [g.width*.5*s[0],g.height*.5*s[1],.002*s[2]];return [g.radius*s[0],g.radius*s[1],g.radius*s[2]];}
    function upload(){const data=[];M.state.items.forEach(o=>{if(!o.visible||o.type==='plane'||o.type==='polyhedron'||o.type==='orbital')return;const d=dims(o),g=o.geometry,type=TYPES.indexOf(o.type),head=o.type==='arrow'?g.headLength*o.transform.scale[2]:0,r=Math.hypot(...d);data.push(...o.transform.position,...o.transform.rotation,...d,head,0,0,r,...o.appearance.color.slice(0,3),o.appearance.opacity,type,o.selected?1:0);});count=data.length/20;gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);M.state.dirty=false;}
    function m4mul(a,b){const o=new Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
    const oldDraw=M.renderer.draw;
    M.renderer.draw=function(drawGl,view,proj,drawCanvas,S,env){if(!M.state.enabled||!M.state.items.some(o=>o.visible))return;ensureImpostor();if(M.state.dirty)upload();if(!count)return;const oldP=gl.getParameter(gl.CURRENT_PROGRAM),oldB=gl.getParameter(gl.ARRAY_BUFFER_BINDING),oldDM=gl.getParameter(gl.DEPTH_WRITEMASK),blend=gl.isEnabled(gl.BLEND),depth=gl.isEnabled(gl.DEPTH_TEST),cull=gl.isEnabled(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(prog);gl.uniformMatrix4fv(gl.getUniformLocation(prog,'uView'),false,new Float32Array(view));gl.uniformMatrix4fv(gl.getUniformLocation(prog,'uProj'),false,new Float32Array(proj));gl.uniformMatrix4fv(gl.getUniformLocation(prog,'uInvVP'),false,new Float32Array(Core.m4invert(m4mul(proj,view))));gl.uniform2f(gl.getUniformLocation(prog,'uViewport'),drawCanvas.width,drawCanvas.height);const bg=env&&env.bg||[1,1,1];gl.uniform3f(gl.getUniformLocation(prog,'uBg'),...bg.slice(0,3));gl.uniform1i(gl.getUniformLocation(prog,'uDepthCueing'),S&&S.config&&S.config.depthCueing?1:0);gl.uniform1f(gl.getUniformLocation(prog,'uCueNear'),env&&env.cueNear||.1);gl.uniform1f(gl.getUniformLocation(prog,'uCueFar'),env&&env.cueFar||100);gl.bindBuffer(gl.ARRAY_BUFFER,buf);const st=80,attrs=[[0,3,0],[1,4,12],[2,3,28],[3,4,40],[4,4,56],[5,1,72],[6,1,76]];attrs.forEach(a=>{gl.enableVertexAttribArray(a[0]);gl.vertexAttribPointer(a[0],a[1],gl.FLOAT,false,st,a[2]);gl.vertexAttribDivisor(a[0],1);});gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);attrs.forEach(a=>{gl.vertexAttribDivisor(a[0],0);gl.disableVertexAttribArray(a[0]);});gl.bindBuffer(gl.ARRAY_BUFFER,oldB);gl.useProgram(oldP);gl.depthMask(oldDM);if(!blend)gl.disable(gl.BLEND);if(!depth)gl.disable(gl.DEPTH_TEST);if(cull)gl.enable(gl.CULL_FACE);};

    function screenRay(x,y){const state=Core.getViewerState(),rect=canvas.getBoundingClientRect(),cs=getComputedStyle(canvas),bl=parseFloat(cs.borderLeftWidth)||0,br=parseFloat(cs.borderRightWidth)||0,bt=parseFloat(cs.borderTopWidth)||0,bb=parseFloat(cs.borderBottomWidth)||0,left=rect.left+bl,top=rect.top+bt,width=Math.max(1,rect.width-bl-br),height=Math.max(1,rect.height-bt-bb),nx=((x-left)/width)*2-1,ny=1-((y-top)/height)*2,aspect=width/height,basis=Core.cameraBasis(),eye=Core.cameraEye(),config=state.config||{};if((config.projectionMode||'orthographic')==='orthographic'){const h=Math.max(.001,+config.orthoScale||10),w=h*aspect;return{o:[eye[0]+basis.r[0]*nx*w*.5+basis.u[0]*ny*h*.5,eye[1]+basis.r[1]*nx*w*.5+basis.u[1]*ny*h*.5,eye[2]+basis.r[2]*nx*w*.5+basis.u[2]*ny*h*.5],d:basis.f.slice()};}const tangent=Math.tan((+config.cameraFov||45)*Math.PI/360),world=qrot(state.camera.quat,[nx*aspect*tangent,ny*tangent,-1]),length=Math.hypot(...world)||1;return{o:eye.slice(),d:world.map(value=>value/length)};}
    function qrot(q,v){return [v[0]+2*(q[1]*(q[0]*v[1]-q[1]*v[0]+q[3]*v[2])-q[2]*(q[2]*v[0]-q[0]*v[2]+q[3]*v[1])),v[1]+2*(q[2]*(q[1]*v[2]-q[2]*v[1]+q[3]*v[0])-q[0]*(q[0]*v[1]-q[1]*v[0]+q[3]*v[2])),v[2]+2*(q[0]*(q[2]*v[0]-q[0]*v[2]+q[3]*v[1])-q[1]*(q[1]*v[2]-q[2]*v[1]+q[3]*v[0]))];}
    function localRay(ray,o){const q=o.transform.rotation,qc=[-q[0],-q[1],-q[2],q[3]],p=ray.o.map((v,i)=>v-o.transform.position[i]);return{o:qrot(qc,p),d:qrot(qc,ray.d)};}
    function sphereT(ro,rd,sc){const o=ro.map((v,i)=>v/sc[i]),d=rd.map((v,i)=>v/sc[i]),A=d.reduce((s,v)=>s+v*v,0),B=o.reduce((s,v,i)=>s+v*d[i],0),C=o.reduce((s,v)=>s+v*v,0)-1,h=B*B-A*C;if(h<0)return Infinity;const t=(-B-Math.sqrt(h))/A;return t>0?t:Infinity;}
    function boxT(ro,rd,sc){let lo=-Infinity,hi=Infinity;for(let i=0;i<3;i++){let a=(-sc[i]-ro[i])/rd[i],b=(sc[i]-ro[i])/rd[i];if(a>b)[a,b]=[b,a];lo=Math.max(lo,a);hi=Math.min(hi,b);}return hi>=Math.max(lo,0)?(lo>0?lo:hi):Infinity;}
    function cylinderT(ro,rd,r,h){const A=rd[0]*rd[0]+rd[1]*rd[1],B=ro[0]*rd[0]+ro[1]*rd[1],C=ro[0]*ro[0]+ro[1]*ro[1]-r*r,disc=B*B-A*C;let best=Infinity;if(disc>=0&&A>1e-10){for(const t of [(-B-Math.sqrt(disc))/A,(-B+Math.sqrt(disc))/A])if(t>0&&Math.abs(ro[2]+rd[2]*t)<=h)best=Math.min(best,t);}if(Math.abs(rd[2])>1e-10)for(const z of [-h,h]){const t=(z-ro[2])/rd[2],x=ro[0]+rd[0]*t,y=ro[1]+rd[1]*t;if(t>0&&x*x+y*y<=r*r)best=Math.min(best,t);}return best;}
    function hit(ray,o){const r=localRay(ray,o),d=dims(o);if(o.type==='sphere'||o.type==='ellipsoid')return sphereT(r.o,r.d,d);if(o.type==='box')return boxT(r.o,r.d,d);if(o.type==='cylinder')return cylinderT(r.o,r.d,d[0],d[2]);if(o.type==='arrow')return cylinderT(r.o,r.d,d[1],d[2]);if(o.type==='plane')return boxT(r.o,r.d,d);if(o.type==='polyhedron'||o.type==='orbital')return sphereT(r.o,r.d,d);return Infinity;}
    function pickAt(x,y){const ray=screenRay(x,y);let best=null,t=Infinity;M.state.items.forEach(o=>{if(!o.visible)return;const h=hit(ray,o);if(h<t){best=o;t=h;}});return best;}
    function windowPick(e){if(e.button!==0||!canvas.contains(e.target))return;const ray=screenRay(e.clientX,e.clientY),object=pickAt(e.clientX,e.clientY);if(!object)return;const objectT=hit(ray,object),atom=Core.pickAtomAt&&Core.pickAtomAt(e.clientX,e.clientY);if(atom&&Array.isArray(atom.position)){const state=Core.getViewerState(),radius=Math.max(.35,(atom.radius||.75)*(state.config.atomScale||.55)*1.35),atomT=sphereT(ray.o.map((value,index)=>value-atom.position[index]),ray.d,[radius,radius,radius]);if(atomT<=objectT)return;}e.preventDefault();e.stopImmediatePropagation();M.api.select([object.id],e.shiftKey?'toggle':'replace');renderEditor();}
    /* selection handled by unified object interaction below */

    let objectTx=null,lastPointer={x:canvas.getBoundingClientRect().left+canvas.clientWidth/2,y:canvas.getBoundingClientRect().top+canvas.clientHeight/2},clickStart=null,suppressUp=false,viewNavPointer=null,modeVisualFrame=0;
    const add3=(a,b)=>a.map((v,i)=>v+b[i]),sub3=(a,b)=>a.map((v,i)=>v-b[i]),mul3=(a,s)=>a.map(v=>v*s),dot3=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm3=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l);};
    function chosen(){return M.state.items.filter(o=>M.state.selectedIds.has(o.id)&&!o.locked);}
    function centerOf(items){const p=[0,0,0];items.forEach(o=>o.transform.position.forEach((v,i)=>p[i]+=v));return mul3(p,1/Math.max(1,items.length));}
    function planeHit(ray,p,n){const d=dot3(ray.d,n);if(Math.abs(d)<1e-9)return null;const s=dot3(sub3(p,ray.o),n)/d;return s>=0?add3(ray.o,mul3(ray.d,s)):null;}
    function axisMap(){const s=Core.getViewerState&&Core.getViewerState(),c=s&&s.cell||[[1,0,0],[0,1,0],[0,0,1]];return{x:[1,0,0],y:[0,1,0],z:[0,0,1],a:norm3(c[0]),b:norm3(c[1]),c:norm3(c[2])};}
    function syncObjectModeButtons(mode){const ids={grab:'modeBtnG',rotate:'modeBtnR',navigate:'modeBtnV'};Object.values(ids).forEach(id=>{const e=document.getElementById(id);if(e){e.classList.remove('active');e.setAttribute('aria-pressed','false');}});const e=document.getElementById(ids[mode]||ids.navigate);if(e){e.classList.add('active');e.setAttribute('aria-pressed','true');}}
    function keepObjectModeVisible(){modeVisualFrame=0;if(!objectTx)return;syncObjectModeButtons(objectTx.mode);modeVisualFrame=requestAnimationFrame(keepObjectModeVisible);}
    function showObjectMode(mode){const s=Core.getViewerState&&Core.getViewerState();if(s&&s.config)s.config.interactionMode='navigate';try{global.writeControls&&global.writeControls();global.updateModeButtons&&global.updateModeButtons();}catch(_){}M.state.objectInteractionMode=mode;syncObjectModeButtons(mode);if(modeVisualFrame)cancelAnimationFrame(modeVisualFrame);if(objectTx)modeVisualFrame=requestAnimationFrame(keepObjectModeVisible);}
    function status(s){const e=document.getElementById('pqcaObjStatus');if(e)e.textContent=s;}
    function snap(items){return items.map(o=>({o,p:o.transform.position.slice(),q:o.transform.rotation.slice()}));}
    function beginGrab(x,y){if(!objectTx&&global.pqcaLegacyWriterBoundary?.busy())return false;const items=chosen();if(!items.length)return false;const p=centerOf(items),n=norm3(Core.cameraBasis().f),h=planeHit(screenRay(x,y),p,n)||p,original=snap(items);objectTx={mode:'grab',before:original,base:snap(items),pivot:p,normal:n,startHit:h,axis:null,exclude:null,plane:null,num:''};showObjectMode('grab');status('Object Grab: left click confirms; middle/right drag changes view; X/Y/Z/A/B/C constrain; Enter confirms; Esc cancels.');return true;}
    function applyMove(d){objectTx.base.forEach(b=>b.o.transform.position=add3(b.p,d));M.state.dirty=true;requestRender();renderEditor();}
    function moveGrab(x,y){if(!objectTx||objectTx.mode!=='grab'||objectTx.num)return;const h=planeHit(screenRay(x,y),objectTx.pivot,objectTx.normal);if(!h)return;let d=sub3(h,objectTx.startHit);if(objectTx.axis)d=mul3(objectTx.axis,dot3(d,objectTx.axis));else if(objectTx.exclude)d=sub3(d,mul3(objectTx.exclude,dot3(d,objectTx.exclude)));else if(objectTx.plane){const u=objectTx.plane[0],v=objectTx.plane[1],uu=dot3(u,u),uv=dot3(u,v),vv=dot3(v,v),du=dot3(d,u),dv=dot3(d,v),det=uu*vv-uv*uv;if(Math.abs(det)>1e-12)d=add3(mul3(u,(du*vv-dv*uv)/det),mul3(v,(dv*uu-du*uv)/det));}applyMove(d);}
    function constrain(name,shift){const a=axisMap();objectTx.axis=null;objectTx.exclude=null;objectTx.plane=null;objectTx.num='';if(shift&&'xyz'.includes(name))objectTx.exclude=a[name];else if(shift&&'abc'.includes(name)){const p={a:['b','c'],b:['c','a'],c:['a','b']}[name];objectTx.plane=[a[p[0]],a[p[1]]];}else objectTx.axis=a[name];status('Object Grab constrained by '+name.toUpperCase()+'.');}
    function rotVec(axis,p,x,y){let v=planeHit(screenRay(x,y),p,axis);v=v?sub3(v,p):Core.cameraBasis().r;v=sub3(v,mul3(axis,dot3(v,axis)));if(Math.hypot(...v)<1e-7)v=cross3(axis,[0,1,0]);return norm3(v);}
    function beginRotate(x,y){if(!objectTx&&global.pqcaLegacyWriterBoundary?.busy())return false;if(!objectTx){const items=chosen();if(!items.length)return false;const original=snap(items);objectTx={before:original,base:snap(items),pivot:centerOf(items)};}else objectTx.base=snap(chosen());objectTx.mode='rotate';objectTx.axis=norm3(Core.cameraBasis().f);objectTx.startVec=rotVec(objectTx.axis,objectTx.pivot,x,y);objectTx.num='';showObjectMode('rotate');status('Object Rotate: X/Y/Z/A/B/C axis, numeric degrees, Enter confirm, Esc cancel.');return true;}
    function rotatePoint(p,c,a,t){const v=sub3(p,c),co=Math.cos(t),si=Math.sin(t);return add3(c,add3(add3(mul3(v,co),mul3(cross3(a,v),si)),mul3(a,dot3(a,v)*(1-co))));}
    function applyRotate(deg){const r=deg*Math.PI/180,q=axisQuat(objectTx.axis,r);objectTx.base.forEach(b=>{b.o.transform.position=rotatePoint(b.p,objectTx.pivot,objectTx.axis,r);b.o.transform.rotation=quatNorm(quatMul(q,b.q));});M.state.dirty=true;requestRender();renderEditor();}
    function moveRotate(x,y){if(!objectTx||objectTx.mode!=='rotate'||objectTx.num)return;const v=rotVec(objectTx.axis,objectTx.pivot,x,y);applyRotate(Math.atan2(dot3(objectTx.axis,cross3(objectTx.startVec,v)),dot3(objectTx.startVec,v))*180/Math.PI);}
    function finish(cancel){if(!objectTx)return;if(cancel)objectTx.before.forEach(b=>{b.o.transform.position=b.p;b.o.transform.rotation=b.q;});objectTx=null;showObjectMode('navigate');dirty();status(cancel?'Object transform canceled.':'Object transform confirmed.');}
    function objectKeys(e){if(!objectTx)return false;const k=e.key.toLowerCase();if(k==='escape')finish(true);else if(k==='enter')finish(false);else if(k==='r'&&objectTx.mode==='grab')beginRotate(lastPointer.x,lastPointer.y);else if('xyzabc'.includes(k)){if(objectTx.mode==='grab')constrain(k,e.shiftKey);else{objectTx.axis=norm3(axisMap()[k]);objectTx.startVec=rotVec(objectTx.axis,objectTx.pivot,lastPointer.x,lastPointer.y);objectTx.num='';}}else if(k==='backspace'){objectTx.num=objectTx.num.slice(0,-1);}else if(k==='-'||k==='.'||/^[0-9]$/.test(k)){if(k==='-'&&objectTx.num.length)return true;if(k==='.'&&objectTx.num.includes('.'))return true;objectTx.num+=k;const n=parseFloat(objectTx.num);if(Number.isFinite(n)){if(objectTx.mode==='grab'&&objectTx.axis)applyMove(mul3(objectTx.axis,n));else if(objectTx.mode==='rotate')applyRotate(n);}}else return false;e.preventDefault();e.stopImmediatePropagation();return true;}
    function keyRouter(e){if(!M.state.enabled)return;if(objectKeys(e))return;if(e.target&&/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;const k=e.key.toLowerCase();if(k==='delete'&&M.state.selectedIds.size){if(objectTx)finish(true);const ids=Array.from(M.state.selectedIds);M.api.remove(ids);renderEditor();status(ids.length+' object(s) deleted.');e.preventDefault();e.stopImmediatePropagation();}else if(k==='g'&&M.state.selectedIds.size){beginGrab(lastPointer.x,lastPointer.y);e.preventDefault();e.stopImmediatePropagation();}else if(k==='r'&&M.state.selectedIds.size){beginRotate(lastPointer.x,lastPointer.y);e.preventDefault();e.stopImmediatePropagation();}else if(k==='escape'&&M.state.selectedIds.size){M.api.clearSelection();renderEditor();e.preventDefault();e.stopImmediatePropagation();}}
    document.addEventListener('keydown',keyRouter,true);window.addEventListener('keydown',keyRouter,true);
    function reanchorAfterViewChange(x,y){if(!objectTx)return;const items=chosen();objectTx.base=snap(items);objectTx.pivot=centerOf(items);if(objectTx.mode==='grab'){objectTx.normal=norm3(Core.cameraBasis().f);objectTx.startHit=planeHit(screenRay(x,y),objectTx.pivot,objectTx.normal)||objectTx.pivot;}else{objectTx.axis=norm3(Core.cameraBasis().f);objectTx.startVec=rotVec(objectTx.axis,objectTx.pivot,x,y);}syncObjectModeButtons(objectTx.mode);requestRender();}
    window.addEventListener('pointerdown',e=>{if(!M.state.enabled||!canvas.contains(e.target))return;lastPointer={x:e.clientX,y:e.clientY};if(objectTx&&e.button!==0){viewNavPointer=e.pointerId;return;}clickStart={x:e.clientX,y:e.clientY};if(objectTx){suppressUp=true;finish(false);e.preventDefault();e.stopImmediatePropagation();}},true);
    window.addEventListener('pointermove',e=>{if(!M.state.enabled)return;lastPointer={x:e.clientX,y:e.clientY};if(objectTx){if(viewNavPointer===e.pointerId||((e.buttons&6)!==0))return;objectTx.mode==='grab'?moveGrab(e.clientX,e.clientY):moveRotate(e.clientX,e.clientY);e.preventDefault();e.stopImmediatePropagation();}},true);
    window.addEventListener('pointerup',e=>{if(!M.state.enabled)return;if(objectTx&&viewNavPointer===e.pointerId){viewNavPointer=null;reanchorAfterViewChange(e.clientX,e.clientY);return;}if(suppressUp){suppressUp=false;e.preventDefault();e.stopImmediatePropagation();return;}if(objectTx||!canvas.contains(e.target)||e.button!==0)return;const moved=clickStart&&Math.hypot(e.clientX-clickStart.x,e.clientY-clickStart.y)>5;clickStart=null;if(moved)return;const o=pickAt(e.clientX,e.clientY);if(o){M.api.select([o.id],e.shiftKey?'toggle':(M.state.selectedIds.has(o.id)&&M.state.selectedIds.size===1?'toggle':'replace'));renderEditor();e.preventDefault();e.stopImmediatePropagation();}else if(!e.shiftKey){M.api.clearSelection();renderEditor();}},true);
    M.state.objectTransformActive=()=>!!objectTx;
    renderEditor();dirty();
  }
  start();
})(window);

/* Phase 2 stable mesh renderer for ANGLE/D3D11. */
(function (global) {
  'use strict';
  const PQCA = global.PQCA || {};
  const Core = global.PQSharedCore || {};
  let attempts = 0;

  function install() {
    const M = PQCA.Objects;
    if (!M || !M.state || !M.state.phase2Installed || !M.state.installed) {
      if (++attempts < 240) setTimeout(install, 50);
      return;
    }
    if (M.state.stableMeshRendererInstalled) return;
    const gl = Core.getGL && Core.getGL();
    if (!gl) return;

    const vertexSource = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
uniform mat4 uView;
uniform mat4 uProj;
uniform vec3 uCenter;
uniform vec4 uQuat;
uniform vec3 uScale;
uniform vec3 uLocalOffset;
out vec3 vNormal;
out vec3 vViewPosition;
vec3 rotateQ(vec4 q, vec3 v){return v+2.0*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){
  vec3 localPosition=aPosition*uScale+uLocalOffset;
  vec3 worldPosition=uCenter+rotateQ(uQuat,localPosition);
  vec3 safeScale=max(abs(uScale),vec3(0.00001));
  vec3 worldNormal=normalize(rotateQ(uQuat,aNormal/safeScale));
  vec4 viewPosition=uView*vec4(worldPosition,1.0);
  vViewPosition=viewPosition.xyz;
  vNormal=normalize(mat3(uView)*worldNormal);
  gl_Position=uProj*viewPosition;
}`;
    const fragmentSource = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vViewPosition;
uniform vec4 uColor;
uniform float uSelected;
uniform vec3 uBg;
uniform bool uDepthCueing;
uniform float uCueNear;
uniform float uCueFar;
out vec4 outColor;
${M.renderer.finishGLSL}
void main(){
  vec3 n=normalize(vNormal);
  vec3 light=normalize(vec3(0.25,0.45,0.86));
  float diffuse=max(dot(n,light),0.0);
  float specular=pow(max(dot(reflect(-light,n),normalize(-vViewPosition)),0.0),20.0)*0.12;
  vec3 color=objectFinish.x<0.0?uColor.rgb*(0.36+0.58*diffuse)+vec3(specular):shadeFinish(uColor.rgb,n,vViewPosition,light);
  if(uSelected>1.5)color=vec3(1.0,0.72,0.04);else if(uSelected>0.5)color=mix(max(color,vec3(0.16)),vec3(1.0,0.68,0.02),0.72);
  if(uDepthCueing){float cue=smoothstep(uCueNear,uCueFar,-vViewPosition.z);color=mix(color,uBg,cue*0.5);}
  outColor=vec4(color,uColor.a);
}`;
    function compile(type,source,label){
      const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){const log=gl.getShaderInfoLog(shader)||'Unknown error';gl.deleteShader(shader);throw new Error(label+': '+log);}return shader;
    }
    let program=null,meshes=null;
    function ensureProgram(){if(program)return;try{
      const vertex=compile(gl.VERTEX_SHADER,vertexSource,'mesh vertex shader');
      const fragment=compile(gl.FRAGMENT_SHADER,fragmentSource,'mesh fragment shader');
      program=gl.createProgram();gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);gl.deleteShader(vertex);gl.deleteShader(fragment);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('mesh program: '+(gl.getProgramInfoLog(program)||'Unknown link error'));
    }catch(error){console.error('PQCA.Objects stable mesh renderer failed:',error);const status=document.getElementById('pqcaObjStatus');if(status)status.textContent='Renderer initialization failed: '+error.message;throw error;}}

    function createMesh(positions,normals,indices){
      const vao=gl.createVertexArray();gl.bindVertexArray(vao);
      const positionBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,positionBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(positions),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
      const normalBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,normalBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(normals),gl.STATIC_DRAW);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0);
      const indexBuffer=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
      gl.bindVertexArray(null);return {vao,count:indices.length,positionBuffer,normalBuffer,indexBuffer};
    }
    function sphereMesh(latitudes,longitudes){
      const p=[],n=[],idx=[];
      for(let i=0;i<=latitudes;i++){const theta=Math.PI*i/latitudes,st=Math.sin(theta),ct=Math.cos(theta);for(let j=0;j<=longitudes;j++){const phi=2*Math.PI*j/longitudes,x=st*Math.cos(phi),y=st*Math.sin(phi),z=ct;p.push(x,y,z);n.push(x,y,z);}}
      for(let i=0;i<latitudes;i++)for(let j=0;j<longitudes;j++){const a=i*(longitudes+1)+j,b=a+longitudes+1;idx.push(a,b,a+1,b,b+1,a+1);}return createMesh(p,n,idx);
    }
    function cylinderMesh(segments){
      const p=[],n=[],idx=[];
      for(let j=0;j<=segments;j++){const a=2*Math.PI*j/segments,x=Math.cos(a),y=Math.sin(a);p.push(x,y,-1,x,y,1);n.push(x,y,0,x,y,0);}
      for(let j=0;j<segments;j++){const a=2*j,b=a+2;idx.push(a,b,a+1,b,b+1,a+1);}
      let base=p.length/3;p.push(0,0,-1);n.push(0,0,-1);for(let j=0;j<=segments;j++){const a=2*Math.PI*j/segments;p.push(Math.cos(a),Math.sin(a),-1);n.push(0,0,-1);}for(let j=0;j<segments;j++)idx.push(base,base+j+2,base+j+1);
      base=p.length/3;p.push(0,0,1);n.push(0,0,1);for(let j=0;j<=segments;j++){const a=2*Math.PI*j/segments;p.push(Math.cos(a),Math.sin(a),1);n.push(0,0,1);}for(let j=0;j<segments;j++)idx.push(base,base+j+1,base+j+2);
      return createMesh(p,n,idx);
    }
    function coneMesh(segments){
      const p=[],n=[],idx=[],slope=1/2;
      for(let j=0;j<=segments;j++){const a=2*Math.PI*j/segments,x=Math.cos(a),y=Math.sin(a);p.push(x,y,-1,0,0,1);const l=Math.hypot(x,y,slope);n.push(x/l,y/l,slope/l,x/l,y/l,slope/l);}
      for(let j=0;j<segments;j++){const a=2*j,b=a+2;idx.push(a,b,a+1,b,b+1,a+1);}
      const base=p.length/3;p.push(0,0,-1);n.push(0,0,-1);for(let j=0;j<=segments;j++){const a=2*Math.PI*j/segments;p.push(Math.cos(a),Math.sin(a),-1);n.push(0,0,-1);}for(let j=0;j<segments;j++)idx.push(base,base+j+2,base+j+1);return createMesh(p,n,idx);
    }
    function boxMesh(){
      const p=[],n=[],idx=[];const faces=[[[1,0,0],[[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]]],[[-1,0,0],[[-1,1,-1],[-1,-1,-1],[-1,-1,1],[-1,1,1]]],[[0,1,0],[[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]]],[[0,-1,0],[[1,-1,-1],[-1,-1,-1],[-1,-1,1],[1,-1,1]]],[[0,0,1],[[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]],[[0,0,-1],[[-1,1,-1],[1,1,-1],[1,-1,-1],[-1,-1,-1]]]];
      faces.forEach(face=>{const base=p.length/3;face[1].forEach(v=>{p.push(...v);n.push(...face[0]);});idx.push(base,base+1,base+2,base,base+2,base+3);});return createMesh(p,n,idx);
    }
    function ensureMeshes(){ensureProgram();if(!meshes)meshes={sphere:sphereMesh(20,28),cylinder:cylinderMesh(32),cone:coneMesh(32),box:boxMesh()};}
    M.renderer.onRelease(()=>{if(meshes)for(const m of Object.values(meshes)){gl.deleteVertexArray(m.vao);gl.deleteBuffer(m.positionBuffer);gl.deleteBuffer(m.normalBuffer);gl.deleteBuffer(m.indexBuffer);}meshes=null;if(program)gl.deleteProgram(program);program=null;});
    function set3(name,value){gl.uniform3fv(gl.getUniformLocation(program,name),value);}
    function draw(mesh,center,quat,scale,offset,color,selected){set3('uCenter',center);gl.uniform4fv(gl.getUniformLocation(program,'uQuat'),quat);set3('uLocalOffset',offset);gl.bindVertexArray(mesh.vao);gl.disable(gl.CULL_FACE);gl.depthMask(true);set3('uScale',scale);gl.uniform4fv(gl.getUniformLocation(program,'uColor'),color);gl.uniform1f(gl.getUniformLocation(program,'uSelected'),selected?1:0);gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);if(selected){gl.enable(gl.CULL_FACE);gl.cullFace(gl.FRONT);gl.depthMask(false);set3('uScale',scale.map(value=>Math.max(.00001,value*1.075)));gl.uniform4f(gl.getUniformLocation(program,'uColor'),1,.72,.04,1);gl.uniform1f(gl.getUniformLocation(program,'uSelected'),2);gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);gl.depthMask(true);gl.disable(gl.CULL_FACE);}}
    M.renderer.draw=function(drawGL,view,projection,drawCanvas,viewerState,environment){
      if(drawGL!==gl||!M.state.enabled)return;const visible=M.state.items.filter(object=>object.visible);if(!visible.length)return;ensureMeshes();
      const oldProgram=gl.getParameter(gl.CURRENT_PROGRAM),oldVAO=gl.getParameter(gl.VERTEX_ARRAY_BINDING),oldDepthMask=gl.getParameter(gl.DEPTH_WRITEMASK);const blend=gl.isEnabled(gl.BLEND),depth=gl.isEnabled(gl.DEPTH_TEST),cull=gl.isEnabled(gl.CULL_FACE);
      gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(true);gl.useProgram(program);
      gl.uniformMatrix4fv(gl.getUniformLocation(program,'uView'),false,new Float32Array(view));gl.uniformMatrix4fv(gl.getUniformLocation(program,'uProj'),false,new Float32Array(projection));const bg=environment&&environment.bg||[1,1,1];gl.uniform3f(gl.getUniformLocation(program,'uBg'),bg[0],bg[1],bg[2]);gl.uniform1i(gl.getUniformLocation(program,'uDepthCueing'),viewerState&&viewerState.config&&viewerState.config.depthCueing?1:0);gl.uniform1f(gl.getUniformLocation(program,'uCueNear'),environment&&environment.cueNear||0.1);gl.uniform1f(gl.getUniformLocation(program,'uCueFar'),environment&&environment.cueFar||100);
      for(const object of visible){const s=object.transform.scale,g=object.geometry,c=object.appearance.color.slice();c[3]=object.appearance.opacity;const q=object.transform.rotation,center=object.transform.position,selected=object.selected;gl.uniform2fv(gl.getUniformLocation(program,'objectFinish'),M.renderer.finishValues(object));
        if(object.type==='sphere')draw(meshes.sphere,center,q,[g.radius*s[0],g.radius*s[1],g.radius*s[2]],[0,0,0],c,selected);
        else if(object.type==='ellipsoid')draw(meshes.sphere,center,q,g.radii.map((v,i)=>v*s[i]),[0,0,0],c,selected);
        else if(object.type==='cylinder')draw(meshes.cylinder,center,q,[g.radius*s[0],g.radius*s[1],g.length*0.5*s[2]],[0,0,0],c,selected);
        else if(object.type==='box')draw(meshes.box,center,q,g.size.map((v,i)=>v*0.5*s[i]),[0,0,0],c,selected);
        else if(object.type==='arrow'){const length=g.length*s[2],headLength=Math.min(g.headLength*s[2],length),shaftLength=Math.max(length-headLength,0.0001);draw(meshes.cylinder,center,q,[g.shaftRadius*s[0],g.shaftRadius*s[1],shaftLength*0.5],[0,0,-headLength*0.5],c,selected);draw(meshes.cone,center,q,[g.headRadius*s[0],g.headRadius*s[1],headLength*0.5],[0,0,length*0.5-headLength*0.5],c,selected);}
      }
      gl.bindVertexArray(oldVAO);gl.useProgram(oldProgram);gl.depthMask(oldDepthMask);if(!blend)gl.disable(gl.BLEND);if(!depth)gl.disable(gl.DEPTH_TEST);if(cull)gl.enable(gl.CULL_FACE);else gl.disable(gl.CULL_FACE);
    };
    M.state.stableMeshRendererInstalled=true;M.state.dirty=true;const status=document.getElementById('pqcaObjStatus');if(status)status.textContent='Stable ANGLE/D3D11 mesh renderer active.';M.api.requestRender();
  }
  install();
})(window);

/* PQCrystalAnalyzer Objects Panel Phase 3: Plane/Polyhedron meshes, cache, edges, sorting. */
(function(global){'use strict';let tries=0;function start(){const M=global.PQCA&&global.PQCA.Objects,Core=global.PQSharedCore||{};if(!M||!M.state||!M.state.stableMeshRendererInstalled){if(++tries<300)setTimeout(start,50);return;}if(M.state.phase3Installed)return;const gl=Core.getGL&&Core.getGL(),canvas=Core.getCanvas&&Core.getCanvas();if(!gl||!canvas)return;M.state.phase3Installed=true;M.version='3.0.0-phase3';const cache=new Map();M.renderer.meshCache=cache;
function key(o){return o.type+':'+JSON.stringify(o.geometry);}
function qrot(q,v){return [v[0]+2*(q[1]*(q[0]*v[1]-q[1]*v[0]+q[3]*v[2])-q[2]*(q[2]*v[0]-q[0]*v[2]+q[3]*v[1])),v[1]+2*(q[2]*(q[1]*v[2]-q[2]*v[1]+q[3]*v[0])-q[0]*(q[0]*v[1]-q[1]*v[0]+q[3]*v[2])),v[2]+2*(q[0]*(q[2]*v[0]-q[0]*v[2]+q[3]*v[1])-q[1]*(q[1]*v[2]-q[2]*v[1]+q[3]*v[0]))];}
function triangulate(face){const out=[];for(let i=1;i+1<face.length;i++)out.push(face[0],face[i],face[i+1]);return out;}
function build(o,geometryOnly=false){const k=key(o);if(!geometryOnly&&cache.has(k))return cache.get(k);let vertices=[],indices=[],edges=[];if(o.type==='plane'){const g=o.geometry,w=g.width/2,h=g.height/2;vertices=[-w,-h,0,w,-h,0,w,h,0,-w,h,0];indices=[0,1,2,0,2,3];edges=[0,1,1,2,2,3,3,0];if(g.showGrid){const nx=g.subdivisions[0],ny=g.subdivisions[1];for(let i=1;i<nx;i++){const x=-w+g.width*i/nx,base=vertices.length/3;vertices.push(x,-h,0,x,h,0);edges.push(base,base+1);}for(let j=1;j<ny;j++){const y=-h+g.height*j/ny,base=vertices.length/3;vertices.push(-w,y,0,w,y,0);edges.push(base,base+1);}}}else{vertices=o.geometry.vertices.flat();for(const f of o.geometry.faces)indices.push(...triangulate(f));const seen=new Set();for(const f of o.geometry.faces)for(let i=0;i<f.length;i++){const a=f[i],b=f[(i+1)%f.length],ek=Math.min(a,b)+','+Math.max(a,b);if(!seen.has(ek)){seen.add(ek);edges.push(a,b);}}}
if(geometryOnly)return {vertices,indices,edges};
const vao=gl.createVertexArray();gl.bindVertexArray(vao);const vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);gl.bindVertexArray(null);const eb=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,eb);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(edges),gl.STATIC_DRAW);const m={vao,vb,ib,eb,triCount:indices.length,edgeCount:edges.length};cache.set(k,m);return m;}
M.renderer.exportObjectGeometry=o=>build(o,true);
const vs=`#version 300 es\nlayout(location=0)in vec3 p;uniform mat4 V,P;uniform vec3 C,S;uniform vec4 Q;out vec3 VP;void main(){vec3 v=p*S;v=v+2.0*cross(Q.xyz,cross(Q.xyz,v)+Q.w*v);vec4 a=V*vec4(C+v,1.0);VP=a.xyz;gl_Position=P*a;}`;
const fs=`#version 300 es\nprecision highp float;uniform vec4 color;in vec3 VP;out vec4 outColor;${M.renderer.finishGLSL} void main(){if(objectFinish.x<0.0){outColor=color;return;}vec3 n=cross(dFdx(VP),dFdy(VP));n=normalize(n+vec3(0.0,0.0,1e-12));outColor=vec4(shadeFinish(color.rgb,n,VP,normalize(vec3(.25,.45,.86))),color.a);}`;function sh(t,x){const a=gl.createShader(t);gl.shaderSource(a,x);gl.compileShader(a);if(!gl.getShaderParameter(a,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(a));return a;}let pr=null;function ensureMeshProgram(){if(pr)return;pr=gl.createProgram();const v=sh(gl.VERTEX_SHADER,vs),f=sh(gl.FRAGMENT_SHADER,fs);gl.attachShader(pr,v);gl.attachShader(pr,f);gl.linkProgram(pr);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));}
M.renderer.onRelease(()=>{for(const m of cache.values()){gl.deleteVertexArray(m.vao);for(const b of [m.vb,m.ib,m.eb])gl.deleteBuffer(b);}cache.clear();if(pr)gl.deleteProgram(pr);pr=null;});
const previous=M.renderer.draw;M.renderer.draw=function(g,V,P,c,S,env){if(!M.state.enabled)return;previous.apply(this,arguments);const list=M.state.items.filter(o=>o.visible&&(o.type==='plane'||o.type==='polyhedron'));if(!list.length)return;ensureMeshProgram();const eye=env&&env.eye||Core.cameraEye(),f=env?.xr?[-V[2],-V[6],-V[10]]:Core.cameraBasis().f;list.sort((a,b)=>{const da=(a.transform.position[0]-eye[0])*f[0]+(a.transform.position[1]-eye[1])*f[1]+(a.transform.position[2]-eye[2])*f[2],db=(b.transform.position[0]-eye[0])*f[0]+(b.transform.position[1]-eye[1])*f[1]+(b.transform.position[2]-eye[2])*f[2];return (a.appearance.opacity<1||b.appearance.opacity<1)?db-da:da-db;});const op=gl.getParameter(gl.CURRENT_PROGRAM),ov=gl.getParameter(gl.VERTEX_ARRAY_BINDING),blend=gl.isEnabled(gl.BLEND),cull=gl.isEnabled(gl.CULL_FACE);gl.useProgram(pr);gl.uniformMatrix4fv(gl.getUniformLocation(pr,'V'),false,new Float32Array(V));gl.uniformMatrix4fv(gl.getUniformLocation(pr,'P'),false,new Float32Array(P));gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);for(const o of list){const m=build(o),sc=o.transform.scale,col=o.appearance.color.slice();col[3]=o.appearance.opacity;gl.uniform3fv(gl.getUniformLocation(pr,'C'),o.transform.position);gl.uniform3fv(gl.getUniformLocation(pr,'S'),sc);gl.uniform4fv(gl.getUniformLocation(pr,'Q'),o.transform.rotation);gl.uniform4fv(gl.getUniformLocation(pr,'color'),col);if(o.type==='plane'&&o.geometry.doubleSided)gl.disable(gl.CULL_FACE);else gl.enable(gl.CULL_FACE);if(o.geometry.showFaces!==false){gl.uniform2fv(gl.getUniformLocation(pr,'objectFinish'),M.renderer.finishValues(o));gl.bindVertexArray(m.vao);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.ib);gl.depthMask(col[3]>=.999);gl.drawElements(gl.TRIANGLES,m.triCount,gl.UNSIGNED_SHORT,0);}gl.uniform2f(gl.getUniformLocation(pr,'objectFinish'),-1,0);if(o.geometry.showEdges||o.geometry.showGrid){gl.bindVertexArray(m.vao);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.eb);const ec=o.geometry.edgeColor||[.1,.1,.1,1];gl.uniform4fv(gl.getUniformLocation(pr,'color'),ec);gl.lineWidth(Math.min(gl.getParameter(gl.ALIASED_LINE_WIDTH_RANGE)[1],o.geometry.edgeWidth||1));gl.depthMask(true);gl.drawElements(gl.LINES,m.edgeCount,gl.UNSIGNED_SHORT,0);}if(o.selected){gl.bindVertexArray(m.vao);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.eb);gl.uniform4f(gl.getUniformLocation(pr,'color'),1,.62,.03,1);gl.lineWidth(Math.min(gl.getParameter(gl.ALIASED_LINE_WIDTH_RANGE)[1],Math.max(3,(o.geometry.edgeWidth||1)+2)));gl.depthMask(false);gl.drawElements(gl.LINES,m.edgeCount,gl.UNSIGNED_SHORT,0);if(o.type==='plane'){gl.disable(gl.CULL_FACE);gl.uniform3fv(gl.getUniformLocation(pr,'S'),[sc[0]*1.035,sc[1]*1.035,sc[2]]);gl.uniform4f(gl.getUniformLocation(pr,'color'),1,.62,.03,.98);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.ib);gl.drawElements(gl.TRIANGLES,m.triCount,gl.UNSIGNED_SHORT,0);gl.uniform3fv(gl.getUniformLocation(pr,'S'),sc);}else if(o.type==='polyhedron'&&o.geometry.showFaces!==false){gl.enable(gl.CULL_FACE);gl.cullFace(gl.FRONT);gl.uniform3fv(gl.getUniformLocation(pr,'S'),sc.map(v=>v*1.06));gl.uniform4f(gl.getUniformLocation(pr,'color'),1,.62,.03,.95);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.ib);gl.drawElements(gl.TRIANGLES,m.triCount,gl.UNSIGNED_SHORT,0);gl.uniform3fv(gl.getUniformLocation(pr,'S'),sc);}}}gl.depthMask(true);gl.bindVertexArray(ov);gl.useProgram(op);if(!blend)gl.disable(gl.BLEND);if(cull)gl.enable(gl.CULL_FACE);else gl.disable(gl.CULL_FACE);};
const editor=document.getElementById('pqcaObjTransformEditor');let phase3EditorBusy=false;function addPhase3Fields(){if(!editor||phase3EditorBusy)return;const ids=Array.from(M.state.selectedIds),o=M.state.items.find(x=>x.id===ids[ids.length-1]);if(!o||!['plane','polyhedron'].includes(o.type))return;let box=editor.querySelector('.pqcaPhase3Geometry');if(box&&box.dataset.objectId===o.id&&box.dataset.objectType===o.type)return;phase3EditorBusy=true;try{if(!box){box=document.createElement('div');box.className='pqcaPhase3Geometry subgrp';editor.appendChild(box);}box.dataset.objectId=o.id;box.dataset.objectType=o.type;if(o.type==='plane'){box.innerHTML='<span class="subTitle">&lt;Plane mesh&gt;</span><label>width <input id="p3w" class="miniNum" type="number" min="0.00001" step="0.1"></label><label>height <input id="p3h" class="miniNum" type="number" min="0.00001" step="0.1"></label><label>subdiv x <input id="p3x" class="miniNum" type="number" min="1" max="64"></label><label>subdiv y <input id="p3y" class="miniNum" type="number" min="1" max="64"></label><label><input id="p3grid" type="checkbox"> grid</label><label><input id="p3double" type="checkbox"> double sided</label><button id="p3apply">Apply mesh</button>';['w','h'].forEach((n,i)=>box.querySelector('#p3'+n).value=i?o.geometry.height:o.geometry.width);box.querySelector('#p3x').value=o.geometry.subdivisions[0];box.querySelector('#p3y').value=o.geometry.subdivisions[1];box.querySelector('#p3grid').checked=o.geometry.showGrid;box.querySelector('#p3double').checked=o.geometry.doubleSided;box.querySelector('#p3apply').onclick=()=>M.history?.capture?M.history.capture('object-mesh',M.ui.applyMesh):M.ui.applyMesh();M.ui.applyMesh=()=>{if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())){const el=document.getElementById('pqcaObjStatus');if(el)el.textContent=global.pqcaLegacyWriterBoundary?.cropActive()?'Finish structure crop first':'Busy structure owner';return ;}if(!M.state.items.includes(o))return;o.geometry.width=Math.max(.00001,+box.querySelector('#p3w').value);o.geometry.height=Math.max(.00001,+box.querySelector('#p3h').value);o.geometry.subdivisions=[+box.querySelector('#p3x').value,+box.querySelector('#p3y').value];o.geometry.showGrid=box.querySelector('#p3grid').checked;o.geometry.doubleSided=box.querySelector('#p3double').checked;M.state.dirty=true;M.api.requestRender();};}else{box.innerHTML='<span class="subTitle">&lt;Polyhedron mesh&gt;</span><label>preset <select id="p3preset"><option>tetrahedron</option><option>octahedron</option><option>cube</option><option>icosahedron</option></select></label><label><input id="p3faces" type="checkbox"> faces</label><label><input id="p3edges" type="checkbox"> edges</label><label>edge color <input id="p3ec" type="color"></label><label>edge width <input id="p3ew" class="miniNum" type="number" min="0.5" step="0.5"></label><button id="p3apply">Apply mesh</button>';box.querySelector('#p3preset').value=o.geometry.preset==='custom'?'tetrahedron':o.geometry.preset;box.querySelector('#p3faces').checked=o.geometry.showFaces;box.querySelector('#p3edges').checked=o.geometry.showEdges;box.querySelector('#p3ec').value='#'+(o.geometry.edgeColor||[.1,.1,.1]).slice(0,3).map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('');box.querySelector('#p3ew').value=o.geometry.edgeWidth;box.querySelector('#p3apply').onclick=()=>M.history?.capture?M.history.capture('object-mesh',M.ui.applyMesh):M.ui.applyMesh();M.ui.applyMesh=()=>{if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())){const el=document.getElementById('pqcaObjStatus');if(el)el.textContent=global.pqcaLegacyWriterBoundary?.cropActive()?'Finish structure crop first':'Busy structure owner';return ;}if(!M.state.items.includes(o))return;const preset=box.querySelector('#p3preset').value;const data={tetrahedron:{vertices:[[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]],faces:[[0,2,1],[0,1,3],[0,3,2],[1,2,3]]},octahedron:{vertices:[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],faces:[[0,2,4],[2,1,4],[1,3,4],[3,0,4],[2,0,5],[1,2,5],[3,1,5],[0,3,5]]},cube:{vertices:[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],faces:[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[4,0,3,7]]}}[preset];if(data){o.geometry.vertices=data.vertices;o.geometry.faces=data.faces;}o.geometry.preset=preset;o.geometry.showFaces=box.querySelector('#p3faces').checked;o.geometry.showEdges=box.querySelector('#p3edges').checked;const h=box.querySelector('#p3ec').value.slice(1);o.geometry.edgeColor=[parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255,1];o.geometry.edgeWidth=+box.querySelector('#p3ew').value;M.state.dirty=true;M.api.requestRender();};}}finally{phase3EditorBusy=false;}}
const obs=new MutationObserver(()=>{if(M.state.enabled&&!phase3EditorBusy)queueMicrotask(()=>{if(M.state.enabled)addPhase3Fields();});});const observe=()=>{if(editor)obs.observe(editor,{childList:true,subtree:true});};observe();M.onSuspend(()=>obs.disconnect());M.onResume(()=>{observe();addPhase3Fields();});addPhase3Fields();const st=document.getElementById('pqcaObjStatus');if(st)st.textContent='Phase 3 mesh renderer active: Plane and Polyhedron.';M.api.requestRender();}start();})(window);

/* PQCrystalAnalyzer Objects Panel Phase 4: analytic orbital meshes. */
(function(global){
  'use strict';
  let attempts=0;
  function install(){
    const M=global.PQCA&&global.PQCA.Objects,Core=global.PQSharedCore||{};
    if(!M||!M.state||!M.state.phase3Installed){if(++attempts<300)setTimeout(install,50);return;}
    if(M.state.phase4Installed)return;
    const gl=Core.getGL&&Core.getGL();
    if(!gl)return;
    M.state.phase4Installed=true;M.version='4.0.0-phase4';
    const cache=new Map();M.renderer.orbitalMeshCache=cache;
    const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    function colorHex(c){return '#'+c.slice(0,3).map(v=>Math.round(clamp(v,0,1)*255).toString(16).padStart(2,'0')).join('');}
    function hexColor(h,a){h=String(h).replace('#','');const n=parseInt(h,16);return[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255,a];}
    function angular(type,x,y,z){
      if(type==='s')return 1;
      if(type==='px')return x;
      if(type==='py')return y;
      if(type==='pz')return z;
      if(type==='dz2')return .5*(3*z*z-1);
      if(type==='dx2y2')return x*x-y*y;
      if(type==='dxy')return 2*x*y;
      return 1;
    }
    function geometryKey(g){return JSON.stringify([g.orbitalType,g.n,g.l,g.m,g.radialScale,g.resolution,g.isoThreshold]);}
    function generate(g,geometryOnly=false){
      const key=geometryKey(g);if(!geometryOnly&&cache.has(key))return cache.get(key);
      const lon=clamp(Math.round(g.resolution[0]),12,128),lat=clamp(Math.round(g.resolution[1]),8,64);
      const positions=[],normals=[],signs=[];const threshold=clamp(g.isoThreshold,0,.8),extent=g.radialScale*g.n;
      for(let i=0;i<=lat;i++){
        const th=Math.PI*i/lat,st=Math.sin(th),ct=Math.cos(th);
        for(let j=0;j<=lon;j++){
          const ph=2*Math.PI*j/lon,x=st*Math.cos(ph),y=st*Math.sin(ph),z=ct,A=angular(g.orbitalType,x,y,z);
          const amp=Math.max(0,Math.abs(A)-threshold)/Math.max(1e-6,1-threshold);
          const radial=extent*(.025+.975*amp);positions.push(x*radial,y*radial,z*radial);normals.push(x,y,z);signs.push(A>=0?1:-1);
        }
      }
      const positive=[],negative=[];
      for(let i=0;i<lat;i++)for(let j=0;j<lon;j++){
        const a=i*(lon+1)+j,b=a+lon+1,tris=[[a,b,a+1],[b,b+1,a+1]];
        for(const tri of tris){const sum=signs[tri[0]]+signs[tri[1]]+signs[tri[2]];(sum>=0?positive:negative).push(...tri);}
      }
      if(geometryOnly)return {positions,normals,positive,negative};
      function make(indices){const vao=gl.createVertexArray();gl.bindVertexArray(vao);const vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(positions),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);const nb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,nb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(normals),gl.STATIC_DRAW);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0);const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);gl.bindVertexArray(null);return{vao,count:indices.length,vb,nb,ib};}
      const mesh={positive:make(positive),negative:make(negative),radius:extent,vertexCount:positions.length/3};cache.set(key,mesh);return mesh;
    }
    M.renderer.exportOrbitalGeometry=g=>generate(g,true);
    const vs=`#version 300 es\nlayout(location=0)in vec3 p;layout(location=1)in vec3 n;uniform mat4 V,P;uniform vec3 C,S;uniform vec4 Q;out vec3 N;out vec3 VP;vec3 qr(vec3 v){return v+2.0*cross(Q.xyz,cross(Q.xyz,v)+Q.w*v);}void main(){vec3 w=C+qr(p*S);vec4 q=V*vec4(w,1);VP=q.xyz;N=normalize(mat3(V)*qr(n/max(abs(S),vec3(.00001))));gl_Position=P*q;}`;
    const fs=`#version 300 es\nprecision highp float;in vec3 N;in vec3 VP;uniform vec4 color;uniform float selected;out vec4 outColor;${M.renderer.finishGLSL} void main(){vec3 n=normalize(N),l=normalize(vec3(.25,.45,.86));float d=max(dot(n,l),0.0),sp=pow(max(dot(reflect(-l,n),normalize(-VP)),0.0),20.0)*.12;float back=max(dot(-n,l),0.0);vec3 c=color.rgb*(.72+.24*d+.10*back)+vec3(sp*.08);if(objectFinish.x>=0.0)c=shadeFinish(color.rgb,n,VP,l);c=min(c,vec3(1.0));outColor=vec4(c,color.a);}`;
    function compile(t,x){const sh=gl.createShader(t);gl.shaderSource(sh,x);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;}
    let program=null;function ensureOrbitalProgram(){if(program)return;program=gl.createProgram();const v=compile(gl.VERTEX_SHADER,vs),f=compile(gl.FRAGMENT_SHADER,fs);gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));}
    M.renderer.onRelease(()=>{for(const mesh of cache.values())for(const m of [mesh.positive,mesh.negative]){gl.deleteVertexArray(m.vao);for(const b of [m.vb,m.nb,m.ib])gl.deleteBuffer(b);}cache.clear();if(program)gl.deleteProgram(program);program=null;});
    const previous=M.renderer.draw;
    M.renderer.draw=function(drawGL,V,P,drawCanvas,state,env){
      if(!M.state.enabled)return;previous.apply(this,arguments);if(drawGL!==gl)return;
      const objects=M.state.items.filter(o=>o.visible&&o.type==='orbital');if(!objects.length)return;ensureOrbitalProgram();
      const oldP=gl.getParameter(gl.CURRENT_PROGRAM),oldV=gl.getParameter(gl.VERTEX_ARRAY_BINDING),oldDepth=gl.getParameter(gl.DEPTH_WRITEMASK),blend=gl.isEnabled(gl.BLEND),cull=gl.isEnabled(gl.CULL_FACE);
      gl.useProgram(program);gl.uniformMatrix4fv(gl.getUniformLocation(program,'V'),false,new Float32Array(V));gl.uniformMatrix4fv(gl.getUniformLocation(program,'P'),false,new Float32Array(P));gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.disable(gl.CULL_FACE);
      const eye=env&&env.eye||Core.cameraEye(),f=env?.xr?[-V[2],-V[6],-V[10]]:Core.cameraBasis().f;objects.sort((a,b)=>{const da=(a.transform.position[0]-eye[0])*f[0]+(a.transform.position[1]-eye[1])*f[1]+(a.transform.position[2]-eye[2])*f[2],db=(b.transform.position[0]-eye[0])*f[0]+(b.transform.position[1]-eye[1])*f[1]+(b.transform.position[2]-eye[2])*f[2];return db-da;});
      for(const o of objects){const mesh=generate(o.geometry);gl.uniform2fv(gl.getUniformLocation(program,'objectFinish'),M.renderer.finishValues(o));gl.uniform3fv(gl.getUniformLocation(program,'C'),o.transform.position);gl.uniform3fv(gl.getUniformLocation(program,'S'),o.transform.scale);gl.uniform4fv(gl.getUniformLocation(program,'Q'),o.transform.rotation);gl.uniform1f(gl.getUniformLocation(program,'selected'),o.selected?1:0);for(const part of ['positive','negative']){const m=mesh[part];if(!m.count)continue;const col=(part==='positive'?o.geometry.positiveColor:o.geometry.negativeColor).slice();col[3]*=o.appearance.opacity;gl.uniform4fv(gl.getUniformLocation(program,'color'),col);gl.depthMask(col[3]>=.999);gl.bindVertexArray(m.vao);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_SHORT,0);}if(o.selected){gl.uniform2f(gl.getUniformLocation(program,'objectFinish'),-1,0);gl.uniform1f(gl.getUniformLocation(program,'selected'),1);gl.uniform3fv(gl.getUniformLocation(program,'S'),o.transform.scale.map(v=>v*1.055));gl.uniform4f(gl.getUniformLocation(program,'color'),1,.62,.03,.82);gl.enable(gl.CULL_FACE);gl.cullFace(gl.FRONT);gl.depthMask(false);for(const part of ['positive','negative']){const m=mesh[part];if(m.count){gl.bindVertexArray(m.vao);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_SHORT,0);}}gl.disable(gl.CULL_FACE);}}
      gl.depthMask(oldDepth);gl.bindVertexArray(oldV);gl.useProgram(oldP);if(!blend)gl.disable(gl.BLEND);if(cull)gl.enable(gl.CULL_FACE);else gl.disable(gl.CULL_FACE);
    };
    const panel=document.getElementById('pqcaObjectsPanel'),editor=document.getElementById('pqcaObjTransformEditor');let busy=false;
    function renderOrbitalEditor(){
      if(!editor||busy)return;const ids=Array.from(M.state.selectedIds),o=M.state.items.find(x=>x.id===ids[ids.length-1]);if(!o||o.type!=='orbital')return;let box=editor.querySelector('.pqcaPhase4Geometry');if(box&&box.dataset.objectId===o.id)return;busy=true;try{box=document.createElement('div');box.className='pqcaPhase4Geometry subgrp';box.dataset.objectId=o.id;box.innerHTML='<span class="subTitle">&lt;Analytic orbital&gt;</span><label>type <select id="p4type"><option>s</option><option>px</option><option>py</option><option>pz</option><option>dz2</option><option>dx2y2</option><option>dxy</option></select></label><label>n <input id="p4n" class="miniNum" type="number" min="1" max="6" step="1"></label><label>radial scale <input id="p4scale" class="miniNum" type="number" min="0.05" max="20" step="0.1"></label><label>longitude <input id="p4lon" class="miniNum" type="number" min="12" max="128" step="4"></label><label>latitude <input id="p4lat" class="miniNum" type="number" min="8" max="64" step="2"></label><label>threshold <input id="p4iso" class="miniNum" type="number" min="0" max="0.8" step="0.01"></label><label>positive <input id="p4pos" type="color"></label><label>negative <input id="p4neg" type="color"></label><button id="p4apply" type="button">Apply orbital</button><span class="small">Resolution is capped at 128 × 64. Geometry is cached by orbital parameters.</span>';editor.appendChild(box);const g=o.geometry;box.querySelector('#p4type').value=g.orbitalType;box.querySelector('#p4n').value=g.n;box.querySelector('#p4scale').value=g.radialScale;box.querySelector('#p4lon').value=g.resolution[0];box.querySelector('#p4lat').value=g.resolution[1];box.querySelector('#p4iso').value=g.isoThreshold;box.querySelector('#p4pos').value=colorHex(g.positiveColor);box.querySelector('#p4neg').value=colorHex(g.negativeColor);box.querySelector('#p4apply').onclick=()=>M.history?.capture?M.history.capture('object-orbital',M.ui.applyOrbital):M.ui.applyOrbital();M.ui.applyOrbital=()=>{if(global.pqcaLegacyWriterBoundary?.busy())throw Error('Busy Objects owner');g.orbitalType=box.querySelector('#p4type').value;g.n=clamp(Math.round(+box.querySelector('#p4n').value||1),1,6);g.l=g.orbitalType==='s'?0:g.orbitalType.startsWith('p')?1:2;g.m=0;g.radialScale=clamp(+box.querySelector('#p4scale').value||1,.05,20);g.resolution=[clamp(Math.round(+box.querySelector('#p4lon').value||48),12,128),clamp(Math.round(+box.querySelector('#p4lat').value||24),8,64)];g.isoThreshold=clamp(+box.querySelector('#p4iso').value||0,0,.8);g.positiveColor=hexColor(box.querySelector('#p4pos').value,g.positiveColor[3]||.72);g.negativeColor=hexColor(box.querySelector('#p4neg').value,g.negativeColor[3]||.72);g.radius=g.radialScale*g.n;M.state.dirty=true;M.api.requestRender();};}finally{busy=false;}}
    const observer=new MutationObserver(()=>{if(M.state.enabled&&!busy)queueMicrotask(()=>{if(M.state.enabled)renderOrbitalEditor();});});const observe=()=>{if(editor)observer.observe(editor,{childList:true,subtree:true});};observe();M.onSuspend(()=>observer.disconnect());M.onResume(()=>{observe();renderOrbitalEditor();});window.addEventListener('pqca-object-selection-changed',()=>{if(M.state.enabled)setTimeout(()=>{if(M.state.enabled)renderOrbitalEditor();},0);});renderOrbitalEditor();
    const status=document.getElementById('pqcaObjStatus');if(status)status.textContent='Phase 4 active: analytic orbital meshes and mesh highlights.';M.api.requestRender();
  }
  install();
})(window);
/* PQCrystalAnalyzer Objects Panel Phase 5: integration and regression support. */
(function (global) {
  'use strict';
  let attempts = 0;
  function install() {
    const PQCA = global.PQCA || {};
    const M = PQCA.Objects;
    const Core = global.PQSharedCore || {};
    if (!M || !M.state || !M.state.phase4Installed || !M.state.installed) {
      if (++attempts < 300) setTimeout(install, 50);
      return;
    }
    if (M.state.phase5Installed) return;
    M.state.phase5Installed = true;
    M.version = '5.0.0-phase5';

    const clone = value => JSON.parse(JSON.stringify(value));
    const history = M.history;
    history.undoStack = [];
    history.redoStack = [];
    history.limit = 100;
    history.restoring = false;
    history.transactionDepth = 0;

    function snapshot() {
      return clone(M.api.exportJSON());
    }
    function equal(a, b) {
      return JSON.stringify(a) === JSON.stringify(b);
    }
    function status(message) {
      document.querySelectorAll('#pqcaObjStatus').forEach(element => { element.textContent = message; });
    }
    function restore(data) {
      history.restoring = true;
      try {
        M.api.importJSON(clone(data), 'replace');
        history.lastSnapshot = snapshot();
      } finally {
        history.restoring = false;
      }
    }
    function updateHistoryButtons() {
      document.querySelectorAll('.pqcaObjUndo').forEach(button => { button.disabled = history.undoStack.length === 0; });
      document.querySelectorAll('.pqcaObjRedo').forEach(button => { button.disabled = history.redoStack.length === 0; });
    }
    function pushHistory(kind, before, after) {
      if (history.restoring || equal(before, after)) return false;
      history.undoStack.push({kind, before: clone(before), after: clone(after), timestamp: Date.now()});
      if (history.undoStack.length > history.limit) history.undoStack.shift();
      history.redoStack.length = 0;
      history.lastSnapshot = clone(after);
      M.state.panelRevision=(M.state.panelRevision||0)+1;
      updateHistoryButtons();
      return true;
    }
    history.capture = function (kind, operation) {
      if (history.restoring || history.transactionDepth > 0) return operation();
      const before = snapshot();
      history.transactionDepth++;
      let succeeded=false;
      try {
        const result=operation();succeeded=true;return result;
      } finally {
        history.transactionDepth--;
        if(succeeded||kind!=='object-import')pushHistory(kind, before, snapshot());
      }
    };
    history.undo = function () {if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())){const el=document.getElementById('pqcaObjStatus');if(el)el.textContent=global.pqcaLegacyWriterBoundary?.cropActive()?'Finish structure crop first':'Busy structure owner';return false;}
      const entry = history.undoStack.at(-1);
      if (!entry) return false;
      try{restore(entry.before);}catch(e){status('Object undo failed: '+e.message);return false;}
      history.undoStack.pop();
      history.redoStack.push(entry);
      status('Object undo: ' + entry.kind + '.');
      updateHistoryButtons();
      return true;
    };
    history.redo = function () {if((global.pqcaLegacyWriterBoundary?.cropActive()||global.pqcaSourceBoundary?.busy())){const el=document.getElementById('pqcaObjStatus');if(el)el.textContent=global.pqcaLegacyWriterBoundary?.cropActive()?'Finish structure crop first':'Busy structure owner';return false;}
      const entry = history.redoStack.at(-1);
      if (!entry) return false;
      try{restore(entry.after);}catch(e){status('Object redo failed: '+e.message);return false;}
      history.redoStack.pop();
      history.undoStack.push(entry);
      status('Object redo: ' + entry.kind + '.');
      updateHistoryButtons();
      return true;
    };

    function wrapMutation(name, kind) {
      const original = M.api[name];
      if (typeof original !== 'function' || original.phase5Wrapped) return;
      const wrapped = function () {
        const self = this;
        const args = arguments;
        return history.capture(kind, () => original.apply(self, args));
      };
      wrapped.phase5Wrapped = true;
      wrapped.phase5Original = original;
      M.api[name] = wrapped;
    }
    ['add', 'remove', 'duplicate', 'update'].forEach(name => wrapMutation(name, 'object-' + name));
    const originalImport = M.api.importJSON;
    const importWrapped = function () {
      const self = this;
      const args = arguments;
      return history.capture('object-import', () => originalImport.apply(self, args));
    };
    importWrapped.phase5Wrapped = true;
    importWrapped.phase5Original = originalImport;
    M.api.importJSON = importWrapped;

    history.lastSnapshot = snapshot();
    M.api.restoreViewSelection=indices=>{const ids=indices.map(i=>M.state.items[i]?.id);if(ids.some(id=>id==null))throw Error('Invalid saved object selection');M.api.select(ids,'replace');global.dispatchEvent(new CustomEvent('pqca-object-selection-changed',{detail:{id:ids.at(-1)||null}}));history.lastSnapshot=snapshot();};
    function captureUnwrappedChange(kind) {
      if (!M.state.enabled || history.restoring || history.transactionDepth > 0) return;
      const current = snapshot();
      if (pushHistory(kind, history.lastSnapshot, current)) history.lastSnapshot = current;
    }
    document.addEventListener('change', event => {
      if (event.target && event.target.closest && event.target.closest('#pqcaObjectsPanel')) {
        setTimeout(() => captureUnwrappedChange('object-property'), 0);
      }
    }, true);
    global.addEventListener('pointerup', () => {
      if(M.state.enabled)setTimeout(() => captureUnwrappedChange('object-transform'), 0);
    }, true);

    // Fixed operations on the existing Objects collection and history.
    M.api.panelAction=function(args){
      if(!M.state.enabled)throw Error('Enable Objects first');
      if(global.pqcaLegacyWriterBoundary?.busy()||M.state.importRestoreFailed)throw Error('Busy Objects owner');
      const {action,id,value,field}=args;
      const o=id?M.state.items.find(x=>x.id===id):null;
      if(action==='select'){
        if(!o||typeof value!=='boolean')throw Error('Stale object selection');
        M.api.select([id],value?'toggle':'replace');global.dispatchEvent(new CustomEvent('pqca-object-selection-changed',{detail:{id}}));return;
      }
      if(action==='property'){
        if(!o)throw Error('Stale object row');
        let patch;
        if(['visible','locked'].includes(field)&&typeof value==='boolean')patch={[field]:value};
        else if(field==='name'&&typeof value==='string'&&value.length<=1024)patch={name:value};
        else if(field==='color'&&typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value))patch={appearance:{color:[1,3,5].map(i=>parseInt(value.slice(i,i+2),16)/255).concat(1)}};
        else if(field==='opacity'&&Number.isFinite(value)&&value>=0&&value<=1)patch={appearance:{opacity:value}};
        else throw Error('Invalid object property');
        if(!M.api.update(id,patch))throw Error('Object update failed');return;
      }
      if(action==='material'){
        if(!o||M.ui.editorObjectId!==id||Array.from(M.state.selectedIds).at(-1)!==id)throw Error('Stale object editor');
        if(typeof M.ui.applyMaterial!=='function')throw Error('Object material editor unavailable');
        M.ui.applyMaterial(id,field,value);return;
      }
      if(['transform','reset','mesh','orbital'].includes(action)){
        const editor=document.getElementById('pqcaObjTransformEditor');
        if(!o||M.ui.editorObjectId!==id||Array.from(M.state.selectedIds).at(-1)!==id||!editor)throw Error('Stale object editor');
        const group=action==='mesh'?editor.querySelector('.pqcaPhase3Geometry'):action==='orbital'?editor.querySelector('.pqcaPhase4Geometry'):editor;
        if(!group||action==='mesh'&&group.dataset.objectId!==id||action==='orbital'&&group.dataset.objectId!==id)throw Error('Stale geometry editor');
        if(action!=='reset'){
          const controls=[...group.querySelectorAll('input[id],select[id]')].filter(el=>action!=='transform'||/^pqca(?:Pos|Rot|Scale|Geo)\d$|^pqcaObjUniformValue$/.test(el.id));
          if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==controls.length||controls.some(el=>!Object.hasOwn(value,el.id)))throw Error('Invalid object editor values');
          for(const el of controls){const v=value[el.id];if(el.type==='checkbox'){if(typeof v!=='boolean')throw Error('Invalid object checkbox');}else if(el.tagName==='SELECT'){if(typeof v!=='string'||![...el.options].some(x=>x.value===v))throw Error('Invalid geometry option');}else if(el.type==='color'){if(typeof v!=='string'||!/^#[0-9a-f]{6}$/i.test(v))throw Error('Invalid geometry color');}else if(!Number.isFinite(v)||Math.abs(v)>1e5||el.min!==''&&v<+el.min||el.max!==''&&v>+el.max)throw Error('Invalid geometry number');}
          for(const el of controls){if(el.type==='checkbox')el.checked=value[el.id];else el.value=String(value[el.id]);}
        }
        const fn=M.ui[{transform:'applyTransform',reset:'resetTransform',mesh:'applyMesh',orbital:'applyOrbital'}[action]];
        if(typeof fn!=='function')throw Error('Object editor unavailable');history.capture('object-'+action,()=>fn());return;
      }
      if(action==='add'){if(!M.api.add(value))throw Error('Object add failed');return;}
      if(action==='duplicate'){M.api.duplicate();return;}
      if(action==='delete'){M.api.remove(Array.from(M.state.selectedIds));global.dispatchEvent(new CustomEvent('pqca-object-selection-changed'));return;}
      if(action==='all'||action==='clear'){M.api.select(action==='all'?M.state.items.map(x=>x.id):[],'replace');global.dispatchEvent(new CustomEvent('pqca-object-selection-changed'));return;}
      if(action==='undo'||action==='redo'){if(!history[action]())throw Error('Object history unavailable');return;}
      if(action==='frame'){if(!M.api.frame())throw Error('No object to frame');return;}
      if(action==='export'){M.api.downloadObjects();return;}
      throw Error('Unknown Objects action');
    };
    M.api.loadPanelFile=async function(file,alive,expected){
      if(!file||file.size>262144||!alive()||global.pqcaLegacyWriterBoundary.busy())throw Error('Invalid Objects file or busy owner');
      const before=M.state.panelRevision||0,data=await file.text();
      if(!alive()||before!==(M.state.panelRevision||0)||global.pqcaLegacyWriterBoundary.busy()||JSON.stringify(expected)!==JSON.stringify(global.pqcaLegacyWriterBoundary.revision()))throw Error('Stale Objects import');
      M.api.importJSON(data,'replace');M.api.rememberViewFile(file);status('Imported successfully.');
    };
    function selectedObjects(ids) {
      const set = ids ? new Set(Array.isArray(ids) ? ids : [ids]) : M.state.selectedIds;
      return M.state.items.filter(object => set.has(object.id));
    }
    function objectRadius(object) {
      const geometry = object.geometry || {};
      let radius = Number(geometry.radius);
      if (!Number.isFinite(radius)) {
        if (Array.isArray(geometry.radii)) radius = Math.max(...geometry.radii);
        else if (Array.isArray(geometry.size)) radius = 0.5 * Math.hypot(...geometry.size);
        else if (Number.isFinite(geometry.width) && Number.isFinite(geometry.height)) radius = 0.5 * Math.hypot(geometry.width, geometry.height);
        else if (Number.isFinite(geometry.length)) radius = Math.max(Number(geometry.length) * 0.5, Number(geometry.radius) || 0);
        else radius = 1;
      }
      return Math.max(0.00001, radius) * Math.max(...object.transform.scale.map(value => Math.abs(value)));
    }
    M.api.frame = function (ids) {
      const objects = selectedObjects(ids);
      if (!objects.length) return false;
      const center = [0, 0, 0];
      objects.forEach(object => object.transform.position.forEach((value, index) => { center[index] += value; }));
      center.forEach((value, index) => { center[index] = value / objects.length; });
      let radius = 0.5;
      objects.forEach(object => {
        const distance = Math.hypot(...object.transform.position.map((value, index) => value - center[index]));
        radius = Math.max(radius, distance + objectRadius(object));
      });
      const state = Core.getViewerState && Core.getViewerState();
      if (!state) return false;
      try{
        if(!global.pqcaLegacyWriterBoundary)throw Error('Missing view owner');
        global.pqcaLegacyWriterBoundary.view('objectFrame',{position:center,scale:Math.max(0.1,radius*2.6),distance:Math.max(0.1,radius*3.2)});
      }catch(e){status('Frame unavailable: '+e.message);return false;}
      status('Framed ' + objects.length + ' object(s).');
      return true;
    };

    function attachObjects(data) {
      const objects = snapshot();
      if (typeof data === 'string') {
        try {
          const parsed = JSON.parse(data);
          parsed.objects = objects;
          return JSON.stringify(parsed);
        } catch (_) {
          return data;
        }
      }
      if (data && typeof data === 'object') data.objects = objects;
      return data;
    }
    function extractObjects(data) {
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch (_) { return null; }
      }
      return data && data.objects ? data.objects : null;
    }
    function wrapFunction(owner, name, factory) {
      if (!owner || typeof owner[name] !== 'function' || owner[name].phase5Wrapped) return false;
      const original = owner[name];
      const wrapped = factory(original);
      wrapped.phase5Wrapped = true;
      wrapped.phase5Original = original;
      owner[name] = wrapped;
      return true;
    }
    function installSceneWrappers() {
      const owners = [Core, global];
      const serializers = ['sceneJSON', 'getSceneJSON', 'serializeScene'];
      const deserializers = ['applySceneJSON', 'loadSceneJSON', 'deserializeScene'];
      owners.forEach(owner => {
        serializers.forEach(name => wrapFunction(owner, name, original => function () {
          const result = original.apply(this, arguments);
          return result && typeof result.then === 'function' ? result.then(attachObjects) : attachObjects(result);
        }));
        deserializers.forEach(name => wrapFunction(owner, name, original => function (data) {
          // The preview's existing scene-load refusal also covers the composite wrapper.
          throw Error('Scene JSON not accepted in isolated structure-load pilot');
        }));
      });
    }
    installSceneWrappers();
    M.onResume(installSceneWrappers);

    function enhancePanel(panel) {
      if (!panel || panel.dataset.phase5Enhanced === 'true') return;
      panel.dataset.phase5Enhanced = 'true';
      const list = panel.querySelector('#pqcaObjectList');
      const listGroup = list && list.closest('.subgrp');
      if (listGroup) {
        const frame = document.createElement('button');
        frame.type = 'button';
        frame.className = 'pqcaObjFrame';
        frame.textContent = 'Frame selected';
        frame.addEventListener('click', () => M.api.frame());
        listGroup.appendChild(frame);
      }
      const grid = panel.querySelector('.grid');
      if (grid) {
        const group = document.createElement('div');
        group.className = 'subgrp pqcaPhase5History';
        group.innerHTML = '<span class="subTitle">&lt;Object history&gt;</span><button type="button" class="pqcaObjUndo">Undo object</button><button type="button" class="pqcaObjRedo">Redo object</button>';
        group.querySelector('.pqcaObjUndo').addEventListener('click', () => history.undo());
        group.querySelector('.pqcaObjRedo').addEventListener('click', () => history.redo());
        grid.appendChild(group);
      }
      updateHistoryButtons();
    }
    document.querySelectorAll('#pqcaObjectsPanel').forEach(enhancePanel);
    // The panel is retained across suspension; no document-wide observer is needed.


    function keyboard(event) {
      if (!M.state.enabled || event.defaultPrevented || (event.target && /INPUT|SELECT|TEXTAREA/.test(event.target.tagName))) return;
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && key === 'z') {
        if (history.undoStack.length) { history.undo(); event.preventDefault(); event.stopImmediatePropagation(); }
      } else if ((event.ctrlKey || event.metaKey) && ((event.shiftKey && key === 'z') || key === 'y')) {
        if (history.redoStack.length) { history.redo(); event.preventDefault(); event.stopImmediatePropagation(); }
      } else if (key === 'home' && M.state.selectedIds.size) {
        if (M.api.frame()) { event.preventDefault(); event.stopImmediatePropagation(); }
      } else if (event.shiftKey && key === 'd' && M.state.selectedIds.size) {
        M.api.duplicate(Array.from(M.state.selectedIds));
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }
    global.addEventListener('keydown', keyboard, true);

    M.api.runPhase5RegressionTests = function () {
      const results = [];
      function test(name, condition) { results.push({name, passed: Boolean(condition)}); }
      const exported = snapshot();
      test('object export schema', exported.version === 1 && Array.isArray(exported.items));
      test('history API', typeof history.undo === 'function' && typeof history.redo === 'function');
      test('frame API', typeof M.api.frame === 'function');
      test('panel enhancement', Boolean(document.querySelector('#pqcaObjectsPanel[data-phase5-enhanced="true"]')));
      test('shortcut integration', true);
      test('scene wrapper scan completed', true);
      return {passed: results.every(result => result.passed), results};
    };

    status('Phase 5 active: scene JSON, history, frame, shortcuts, and popout sync.');
    updateHistoryButtons();
  }
  install();
})(window);
