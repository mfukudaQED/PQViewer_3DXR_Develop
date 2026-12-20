/* speck_bridge.js
 * Extracted from PQCrystalAnalyzer_speck_phase4_merged.html.
 * Contains PQCA.SpeckBridge and the Appearance / Rendering foldTab relocation patch.
 */

/* PQCA_SPECK_BRIDGE_NOHASH_V12_PHASE4_MERGED
 * Phase 4 features plus center-hotfix:
 * selected-atom transfer, explicit/manual bonds, subcell lines, supercell frame,
 * camera metadata, live sync, repeated postMessage fallback, localStorage fallback.
 */
(function(global){
  'use strict';
  const PQCA = global.PQCA = global.PQCA || {};
  const BRIDGE_VERSION = 'speck-crystal-p1';
  const STORAGE_KEY = 'PQCA_SPECK_PAYLOAD_V1_DEVELOP';
  const DEFAULT_SPECK_URL = 'https://mfukudaqed.github.io/Speck-Crystal/';

  function $(id){ return document.getElementById(id); }
  function report(message){
    try{ if(typeof global.msg === 'function') global.msg(message); }catch(_){ }
    const status = $('pqcaSpeckStatus');
    if(status) status.textContent = message;
    try{ console.log('[PQCA SpeckBridge]', message); }catch(_){ }
  }
  function safeScene(){
    if(!global.pqcaLegacyWriterBoundary||global.pqcaLegacyWriterBoundary.cropActive()||global.pqcaSourceBoundary?.busy())throw Error('Busy structure owner');
    if(typeof global.sceneJSON === 'function') return global.sceneJSON();
    throw new Error('sceneJSON() is not available. Load or initialize a structure first.');
  }
  function cloneVec3(v,fallback){ fallback=fallback||[0,0,0]; return Array.isArray(v)?[Number(v[0])||0,Number(v[1])||0,Number(v[2])||0]:fallback.slice(); }
  function cloneCell(scene){
    const cell = Array.isArray(scene.cell) ? scene.cell : [[1,0,0],[0,1,0],[0,0,1]];
    return cell.slice(0,3).map((v,i)=>cloneVec3(v, i===0?[1,0,0]:i===1?[0,1,0]:[0,0,1]));
  }
  function numInput(id, fallback){ const el=$(id); const x=el?Number(el.value):fallback; return Number.isFinite(x)?x:fallback; }
  function checked(id, fallback){ const el=$(id); return el?!!el.checked:!!fallback; }
  function valueOf(id, fallback){ const el=$(id); return el && el.value != null ? el.value : fallback; }
  function bridgeOptions(){
    return {
      showCell: checked('showCell', true),
      showSubcellLines: checked('pqcaSpeckSubcellLines', checked('showSubcellLines', false)),
      selectedOnly: checked('pqcaSpeckSelectedOnly', false),
      explicitBonds: checked('pqcaSpeckExplicitBonds', true),
      liveSync: checked('pqcaSpeckLiveSync', false),
      syncCamera: checked('pqcaSpeckSyncCamera', true),
      centerMode: valueOf('pqcaSpeckCenterMode', 'cell'),
      bondAuto: true,
      repX: Math.max(1, Math.floor(numInput('pqcaSpeckRepX', numInput('repX', 1)))),
      repY: Math.max(1, Math.floor(numInput('pqcaSpeckRepY', numInput('repY', 1)))),
      repZ: Math.max(1, Math.floor(numInput('pqcaSpeckRepZ', numInput('repZ', 1)))),
      sourceRenderer:'PQCrystalAnalyzer'
    };
  }
  function selectedBaseIndexSet(){
    const set = new Set();
    try{
      const state=global.PQCA?.LegacyBridge?.getState?.()||global.S||(typeof S!=='undefined'?S:null); if(state && Array.isArray(state.selectedAtoms)) state.selectedAtoms.forEach(s=>{ if(Number.isInteger(s.baseIndex)) set.add(s.baseIndex); });
    }catch(_){ }
    return set;
  }
  function atomList(scene, options){
    const selected = selectedBaseIndexSet();
    const useSelected = options.selectedOnly && selected.size > 0;
    const atoms = Array.isArray(scene.atoms) ? scene.atoms : [];
    const out = [];
    atoms.forEach(function(a, i){
      if(useSelected && !selected.has(i)) return;
      out.push({id:out.length+1, sourceIndex:i, symbol:String(a.symbol||'X'), position:cloneVec3(a.position,[0,0,0]), groupId:a.groupId == null ? null : a.groupId});
    });
    return out;
  }
  function atomIndexMap(atoms){ const map=new Map(); atoms.forEach((a,i)=>map.set(a.sourceIndex,i)); return map; }
  function explicitBonds(scene, atoms, options){
    if(!options.explicitBonds) return [];
    const map = atomIndexMap(atoms);
    const bonds = [];
    (Array.isArray(scene.manualBonds)?scene.manualBonds:[]).forEach(function(b){
      if(!Array.isArray(b) || b.length < 2) return;
      const a = map.get(Number(b[0])), c = map.get(Number(b[1]));
      if(a == null || c == null || a === c) return;
      bonds.push({a:a, b:c, kind:'manual', periodic:false});
    });
    return bonds;
  }
  function add(a,b){ return [a[0]+b[0], a[1]+b[1], a[2]+b[2]]; }
  function scale(a,s){ return [a[0]*s, a[1]*s, a[2]*s]; }
  function addLine(lines,p,q){ lines.push({from:p.slice(0,3), to:q.slice(0,3)}); }
  function latticeLines(cell, origin, options){
    const a=cell[0], b=cell[1], c=cell[2], o=origin, rx=options.repX||1, ry=options.repY||1, rz=options.repZ||1, lines=[];
    function corner(i,j,k){ return add(o, add(add(scale(a,i), scale(b,j)), scale(c,k))); }
    function unit(i0,j0,k0,i1,j1,k1){
      const p000=corner(i0,j0,k0), p100=corner(i1,j0,k0), p010=corner(i0,j1,k0), p001=corner(i0,j0,k1), p110=corner(i1,j1,k0), p101=corner(i1,j0,k1), p011=corner(i0,j1,k1), p111=corner(i1,j1,k1);
      addLine(lines,p000,p100); addLine(lines,p000,p010); addLine(lines,p000,p001); addLine(lines,p100,p110); addLine(lines,p100,p101); addLine(lines,p010,p110); addLine(lines,p010,p011); addLine(lines,p001,p101); addLine(lines,p001,p011); addLine(lines,p110,p111); addLine(lines,p101,p111); addLine(lines,p011,p111);
    }
    if(options.showSubcellLines){ for(let i=0;i<rx;i++)for(let j=0;j<ry;j++)for(let k=0;k<rz;k++)unit(i,j,k,i+1,j+1,k+1); }
    else unit(0,0,0,rx,ry,rz);
    return lines;
  }
  function transferId(){ return 'pqca-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2); }
  function buildPayload(){
    const scene = safeScene();
    const opts = bridgeOptions();
    if(![opts.repX,opts.repY,opts.repZ].every(Number.isSafeInteger))throw Error('Invalid Speck frame');
    if(opts.showSubcellLines&&opts.repX*opts.repY*opts.repZ>8**3)throw Error('Repeated subcell line export exceeds preview frame capacity.');
    const cell = cloneCell(scene);
    const origin = cloneVec3(scene.origin,[0,0,0]);
    const atoms = atomList(scene, opts);
    const now = Date.now();
    return {type:'PQCA_SPECK_CRYSTAL', schemaVersion:4, bridgeVersion:BRIDGE_VERSION, transferId:transferId(), createdAt:new Date(now).toISOString(), createdAtMs:now, expiresAtMs:now+60000, source:'PQCrystalAnalyzer', transfer:'postMessage/localStorage-nohash-handshake', crystal:{cell:cell, origin:origin, atoms:atoms, bonds:explicitBonds(scene, atoms, opts)}, lattice:{lines:latticeLines(cell, origin, opts)}, options:opts, camera:opts.syncCamera ? scene.camera || null : null, scene:scene};
  }
  function downloadText(filename, text){ const blob=new Blob([text],{type:'application/json'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=filename; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(url); a.remove();},0); }
  function exportJson(){ try{const payload=buildPayload(); downloadText('pqca_speck_payload.json', JSON.stringify(payload,null,2)); report('Exported speck JSON. atoms=' + payload.crystal.atoms.length + ', bonds=' + payload.crystal.bonds.length);return true;}catch(e){report('Speck export refused: '+e.message);return false;} }
  function transferUnavailable(){report('Live sync is not included in Speck Crystal P1.');return false;}
  // P1: one explicit structure-only transfer, never storage/live-sync fallback.
  const SCHEMA='speck-crystal-model-v1', PREFIX='speck-crystal.';
  const PUBLIC_URL='https://mfukudaqed.github.io/Speck-Crystal/';
  let session=null;
  function destination(){
    if(global.location.origin==='https://mfukudaqed.github.io')return new URL(PUBLIC_URL);
    if(global.location.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(global.location.hostname))
      return new URL('/Speck-Crystal/',global.location.origin);
    throw Error('Speck Crystal transfer is available from the approved Pages origin or local preview.');
  }
  function committedModel(){
    const owner=global.pqcaValidatedOwner,boundary=global.pqcaLegacyWriterBoundary;
    if(!owner||!boundary||owner.isBlocked()||boundary.cropActive()||global.pqcaSourceBoundary?.busy())throw Error('Busy or unavailable structure owner');
    const before=owner.readRevision(),keys=owner.atomRows();
    const state=global.PQCA?.LegacyBridge?.getState?.()||(typeof S!=='undefined'?S:null);
    if(!state||!Array.isArray(keys)||keys.length!==state.atoms.length)throw Error('Structure identity unavailable');
    const opts=bridgeOptions(),cfg=state.config;
    const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
    if(typeof replicatedAtoms!=='function'||typeof buildBonds!=='function')throw Error('Committed display geometry unavailable');
    if(cfg.showStructure===false||cfg.showAtoms===false)throw Error('Show the structure before sending');
    const shown=replicatedAtoms();
    if(shown.length>20000)throw Error('Speck Crystal atom limit exceeded');
    const selected=selectedBaseIndexSet();
    if(opts.selectedOnly&&!selected.size)throw Error('Select at least one atom');
    const atoms=[],indices=new Map();
    for(let i=0;i<shown.length;i++){
      const a=shown[i];if(opts.selectedOnly&&!selected.has(a.baseIndex))continue;
      if(!keys[a.baseIndex]||!vec(a.position)||!vec(a.rep)||!a.rep.every(Number.isSafeInteger))throw Error('Invalid display atom');
      const id=keys[a.baseIndex]+'@'+a.rep.join(',');
      const c=atomDisplayColor(a),rad=atomDisplayRadius(a);
      if(!Array.isArray(c)||c.length<3||!c.slice(0,3).every(x=>Number.isFinite(x)&&x>=0&&x<=1)||!Number.isFinite(rad)||rad<=0||rad>100)throw Error('Invalid atom style');
      const color='#'+c.slice(0,3).map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('');
      atoms.push({id,symbol:a.symbol,position:a.position.slice(),style:{color,radius:rad}});indices.set(i,id);
    }
    if(!atoms.length)throw Error('No visible atoms to send');
    const model={schema:SCHEMA,units:'angstrom',coordinates:'cartesian-right-handed',source:{id:before.structureId,revision:before.revision},atoms,cell:null};
    // Sampling domains are not asserted to be crystal cells.
    const fieldPresent=(state.volumes?.length||0)>0||(state.fields?.length||0)>0;
    if(!fieldPresent){
      if(!vec(state.origin)||!Array.isArray(state.cell)||state.cell.length!==3||!state.cell.every(vec))throw Error('Invalid crystal cell');
      const reps=[cfg.repX,cfg.repY,cfg.repZ];
      if(!reps.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=8))throw Error('Invalid display replication');
      const start=reps.map(n=>cfg.repOrigin==='centered'?-Math.floor((n-1)/2):0);
      const origin=state.origin.map((x,k)=>x+start.reduce((sum,n,j)=>sum+n*state.cell[j][k],0));
      const frame=[opts.repX,opts.repY,opts.repZ];
      if(!frame.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=8))throw Error('Invalid Speck frame');
      model.cell={origin,vectors:state.cell.map(v=>v.slice()),reps:frame,showCell:opts.showCell,showSubcellLines:opts.showSubcellLines};
    }
    if(opts.explicitBonds){
      const bonds=[];
      if(cfg.showBonds!==false)for(const pair of buildBonds(shown)){
        const a=indices.get(pair[0]),b=indices.get(pair[1]);if(a&&b)bonds.push({a,b});
        if(bonds.length>160000)throw Error('Speck Crystal bond limit exceeded');
      }
      model.bonds=bonds;
    }
    if(owner.isBlocked()||JSON.stringify(before)!==JSON.stringify(owner.readRevision()))throw Error('Structure changed during snapshot');
    return {model,fieldPresent};
  }
  function closeSession(){
    if(!session)return;
    global.removeEventListener('message',session.handler);
    clearTimeout(session.timer);session=null;
  }
  let bridgeActive=false;
  function sendToSpeck(){
    if(!bridgeActive)return false;
    let peer=null;
    try{
      if(session){report('A Speck transfer is already pending');return false;}
      if(global.parent!==global)throw Error('Open the standalone 3D viewer to send to Speck Crystal.');
      const url=destination(),origin=url.origin;
      const configured=$('pqcaSpeckUrl')?.value;
      if(configured&&configured!==PUBLIC_URL&&configured!==url.href)throw Error('Only the approved Speck Crystal URL is allowed.');
      const nonce=crypto.randomUUID(),transferId=crypto.randomUUID();
      const snapshot=committedModel(),model=snapshot.model;
      const size=JSON.stringify(model).length;
      if(size>24000000)throw Error('Speck Crystal transfer size exceeded');
      let sent=false;
      const handler=e=>{
        const m=e.data;
        if(!session||e.source!==peer||e.origin!==origin||!m||m.version!==1||m.nonce!==nonce)return;
        if(m.type===PREFIX+'READY'&&!sent){
          const limits=m.limits;
          if(!Array.isArray(m.schemas)||!m.schemas.includes(SCHEMA)||!limits||![limits.atoms,limits.bonds,limits.bytes].every(Number.isFinite)||model.atoms.length>limits.atoms||(model.bonds||[]).length>limits.bonds||size>limits.bytes){
            closeSession();report('Speck Crystal rejected the model schema or capacity.');return;
          }
          sent=true;
          peer.postMessage({type:PREFIX+'SEND_MODEL',version:1,nonce,transferId,model},origin);
        }else if(sent&&m.transferId===transferId&&m.type===PREFIX+'ACK'){
          const valid=m.source?.id===model.source.id&&m.source?.revision===model.source.revision&&m.acceptedCounts?.atoms===model.atoms.length&&m.acceptedCounts?.bonds===(model.bonds?model.bonds.length:null);
          closeSession();
          report(valid?'Sent '+model.atoms.length+' atoms to Speck Crystal (structure only; Field/mesh omitted'+(snapshot.fieldPresent?', sampling cell omitted':'')+'; camera fitted).':'Speck Crystal returned an invalid acknowledgement.');
        }else if(sent&&m.transferId===transferId&&m.type===PREFIX+'ERROR'){
          closeSession();report('Speck Crystal rejected model: '+String(m.error).slice(0,250));
        }
      };
      global.addEventListener('message',handler);
      session={handler,timer:setTimeout(()=>{closeSession();report('Speck Crystal transfer timed out. Send again to retry.');},30000)};
      url.hash='speck-transfer='+nonce;
      peer=global.open(url.href,'_blank');
      if(!peer){closeSession();throw Error('Popup blocked');}
      report('Waiting for Speck Crystal…');return true;
    }catch(e){if(!peer)closeSession();report('Speck transfer refused: '+e.message);return false;}
  }
  function pingSpeck(){report(session?'Speck Crystal transfer pending.':'Use Send to speck to start a new P1 transfer.');return false;}
  function clearPending(){try{global.localStorage.removeItem(STORAGE_KEY);}catch(_){} report('Cleared pending speck payload.');}
  function installUi(){
    bridgeActive=true;if($('sendToSpeckBtn'))return;
    const html=`
      <div class="pqvSpeckStructure">
        <strong>Structure</strong>
        <div class="pqvSpeckChecks">
          <label><input id="pqcaSpeckSelectedOnly" type="checkbox"> Selected only</label>
          <label><input id="pqcaSpeckExplicitBonds" type="checkbox" checked> Explicit bonds</label>
        </div>
        <div class="pqvSpeckFrame" role="group" aria-label="Frame replication"><span>Frame</span><input class="miniNum" id="pqcaSpeckRepX" aria-label="Frame X" type="number" min="1" step="1" value="1"><span aria-hidden="true">×</span><input class="miniNum" id="pqcaSpeckRepY" aria-label="Frame Y" type="number" min="1" step="1" value="1"><span aria-hidden="true">×</span><input class="miniNum" id="pqcaSpeckRepZ" aria-label="Frame Z" type="number" min="1" step="1" value="1"></div>
        <label><input id="pqcaSpeckSubcellLines" type="checkbox"> Subcell lines</label>
      </div>
      <div class="pqvSpeckActions">
        <button id="sendToSpeckBtn" type="button" title="Open Speck Crystal in a new tab and send the structure"><span aria-hidden="true">↗</span> Send to Speck Crystal</button>
        <button id="exportSpeckJsonBtn" type="button" title="Save a JSON file on this device"><span aria-hidden="true">↓</span> Export Speck JSON</button>
      </div>
      <details class="pqvSpeckAdvanced">
        <summary>Advanced</summary>
        <label>Speck URL <input id="pqcaSpeckUrl" type="text" value="${DEFAULT_SPECK_URL}"></label>
        <label>JSON center <select id="pqcaSpeckCenterMode"><option selected value="cell">cell</option><option value="atoms">atoms</option><option value="none">none</option></select></label>
        <label><input id="pqcaSpeckSyncCamera" type="checkbox" checked> JSON camera metadata</label>
        <label class="pqvSpeckUnavailable"><input id="pqcaSpeckLiveSync" type="checkbox" disabled> Live sync (unavailable)</label>
        <div class="pqvSpeckDiagnostics">
          <button id="pingSpeckBtn" type="button">Transfer status</button>
          <button id="clearSpeckPendingBtn" type="button">Clear pending</button>
        </div>
      </details>
      <span class="small" id="pqcaSpeckStatus" role="status">Ready</span>`;
    let row=$('pqcaSpeckBridgeControls');
    if(!row){ row=document.createElement('div'); row.className='subgrp'; row.id='pqcaSpeckBridgeControls'; const anchor=$('exportSceneBtn'); const parent=anchor&&anchor.parentElement?anchor.parentElement:document.querySelector('.appToolbar'); if(parent) parent.appendChild(row); }
    row.innerHTML=html;
    $('sendToSpeckBtn').onclick=sendToSpeck; $('exportSpeckJsonBtn').onclick=exportJson; $('clearSpeckPendingBtn').onclick=clearPending; $('pingSpeckBtn').onclick=pingSpeck;
    ['X','Y','Z'].forEach(function(axis){ const src=$('rep'+axis), dst=$('pqcaSpeckRep'+axis); if(src&&dst) dst.value=src.value||'1'; });
    $('pqcaSpeckLiveSync').addEventListener('change',()=>{if($('pqcaSpeckLiveSync').checked)transferUnavailable();});
    report('Ready');
  }
  // P1 transfers a committed structure only. Legacy export remains local.
  PQCA.SpeckBridge={version:BRIDGE_VERSION, storageKey:STORAGE_KEY, buildPayload:buildPayload, sendToSpeck:sendToSpeck, exportJson:exportJson, clearPending:clearPending, pingSpeck:pingSpeck, installUi:installUi,stop:()=>{bridgeActive=false;closeSession();}};
  if(document.currentScript){if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', installUi); else installUi();}
})(window);

/* --- Appearance / Rendering foldTab relocation patch --- */

/* PQCA_SPECK_BRIDGE_APPEARANCE_FOLDTAB_PATCH_V1
 * Moves the existing Phase 4 Speck bridge controls into
 * the Speck parent as a standard collapsible foldTab.
 */
(function(global){
  'use strict';
  const PATCH_VERSION = 'speck-appearance-foldtab-ui-v1';

  function byId(id){ return document.getElementById(id); }
  function findAppearanceGrid(){
    const group = byId('pqcaSpeckPanel');
    return group?.querySelector('.grid') || null;
  }
  function ensureFoldTab(grid){
    let details = byId('pqcaSpeckBridgeFoldTab');
    if (details) return details;
    details = document.createElement('details');
    details.className = 'foldTab';
    details.id = 'pqcaSpeckBridgeFoldTab';
    details.open = true;
    const summary = document.createElement('summary');
    summary.textContent = 'Speck bridge';
    const body = document.createElement('div');
    body.className = 'foldTabBody';
    body.id = 'pqcaSpeckBridgeControls';
    details.appendChild(summary);
    details.appendChild(body);

    const rendererTab = Array.from(grid.querySelectorAll(':scope > details.foldTab'))
      .find(d => /Renderer/i.test((d.querySelector('summary') || {}).textContent || ''));
    if (rendererTab && rendererTab.nextSibling) grid.insertBefore(details, rendererTab.nextSibling);
    else grid.appendChild(details);
    return details;
  }
  function removeDuplicateSubTitle(container){
    const title = container.querySelector('.subTitle');
    if (title && /Speck\s*bridge/i.test(title.textContent || '')) title.remove();
  }
  function relocateSpeckBridgeControls(){
    const grid = findAppearanceGrid();
    if (!grid) return false;

    let controls = byId('pqcaSpeckBridgeControls');
    if (!controls && global.PQCA && global.PQCA.SpeckBridge && typeof global.PQCA.SpeckBridge.installUi === 'function') {
      try { global.PQCA.SpeckBridge.installUi(); } catch (e) { console.warn('Speck bridge installUi failed before relocation:', e); }
      controls = byId('pqcaSpeckBridgeControls');
    }
    if (!controls) return false;

    const details = ensureFoldTab(grid);
    const body = details.querySelector('.foldTabBody');
    if (!body) return false;

    if (controls !== body) {
      while (controls.firstChild) body.appendChild(controls.firstChild);
      controls.remove();
      body.id = 'pqcaSpeckBridgeControls';
    }
    removeDuplicateSubTitle(body);
    body.dataset.pqcaSpeckUiPatch = PATCH_VERSION;
    details.dataset.pqcaSpeckUiPatch = PATCH_VERSION;
    return true;
  }
  function patchInstallUi(){
    const bridge = global.PQCA && global.PQCA.SpeckBridge;
    if (!bridge || typeof bridge.installUi !== 'function' || bridge.__appearanceFoldTabPatched) return false;
    const originalInstallUi = bridge.installUi;
    bridge.installUi = function(){
      const ret = originalInstallUi.apply(this, arguments);
      setTimeout(relocateSpeckBridgeControls, 0);
      return ret;
    };
    bridge.__appearanceFoldTabPatched = PATCH_VERSION;
    return true;
  }
  function init(){
    patchInstallUi();
    relocateSpeckBridgeControls();
    setTimeout(function(){ patchInstallUi(); relocateSpeckBridgeControls(); }, 50);
    setTimeout(function(){ patchInstallUi(); relocateSpeckBridgeControls(); }, 300);
    setTimeout(function(){ patchInstallUi(); relocateSpeckBridgeControls(); }, 1000);
  }
  global.PQCA = global.PQCA || {};
  global.PQCA.SpeckBridgeUiPatch = {version: PATCH_VERSION, relocate: relocateSpeckBridgeControls, patchInstallUi: patchInstallUi};
  if(document.currentScript){if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);else init();}
})(window);
