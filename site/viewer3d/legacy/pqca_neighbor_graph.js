/*
 * pqca_neighbor_graph_v2.js
 * Standalone PQCrystalAnalyzer plugin.
 *
 * This file intentionally contains the complete implementation outside the HTML:
 * 1. Fixes <Selected atom color> apply/clear handling.
 * 2. Adds a Neighbor Graph panel with usage guidance.
 * 3. Builds local-environment graphs and coordination statistics.
 * 4. Exports edge CSV and graph JSON.
 */
(function(){
  'use strict';

  const PLUGIN_ID='PQCA_NEIGHBOR_GRAPH_V2_COLORFIX';
  const RADII={H:.31,He:.28,Li:1.28,Be:.96,B:.84,C:.76,N:.71,O:.66,F:.57,Ne:.58,Na:1.66,Mg:1.41,Al:1.21,Si:1.11,P:1.07,S:1.05,Cl:1.02,Ar:1.06,K:2.03,Ca:1.76,Sc:1.70,Ti:1.60,V:1.53,Cr:1.39,Mn:1.39,Fe:1.32,Co:1.26,Ni:1.24,Cu:1.32,Zn:1.22,Ga:1.22,Ge:1.20,As:1.19,Se:1.20,Br:1.20,Kr:1.16,Rb:2.20,Sr:1.95,Y:1.90,Zr:1.75,Nb:1.64,Mo:1.54,Tc:1.47,Ru:1.46,Rh:1.42,Pd:1.39,Ag:1.45,Cd:1.44,In:1.42,Sn:1.39,Sb:1.39,Te:1.38,I:1.39,Xe:1.40,Cs:2.44,Ba:2.15,La:2.07,Ce:2.04,Pr:2.03,Nd:2.01,Pm:1.99,Sm:1.98,Eu:1.98,Gd:1.96,Tb:1.94,Dy:1.92,Ho:1.92,Er:1.89,Tm:1.90,Yb:1.87,Lu:1.87,Hf:1.75,Ta:1.70,W:1.62,Re:1.51,Os:1.44,Ir:1.41,Pt:1.36,Au:1.36,Hg:1.32,Tl:1.45,Pb:1.46,Bi:1.48,Po:1.40,At:1.50,Rn:1.50};
  const DEFAULTS={method:'covalent',cutoff:3.0,covalentScale:1.22,covalentSkin:.25,maxCutoff:4.0,crystalTol:.22,periodic:true,selfImages:false,maxImageRange:3};

  function q(id){return document.getElementById(id);}
  function hasState(){return typeof S!=='undefined'&&S&&Array.isArray(S.atoms);}
  function say(t){if(typeof msg==='function')msg(t);const e=q('ngStatus');if(e)e.textContent=t;}
  function num(v,d){const n=Number(v);return Number.isFinite(n)?n:d;}
  function clamp01(x){return Math.max(0,Math.min(255,Math.round(Number(x)||0)));}
  function sym(a){return String(a&&a.symbol||'X').replace(/[^A-Za-z]/g,'')||'X';}
  function rad(s){const k=s.charAt(0).toUpperCase()+s.slice(1).toLowerCase();return RADII[s]||RADII[k]||.90;}
  function add(a,b){return [a[0]+b[0],a[1]+b[1],a[2]+b[2]];}
  function sub(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
  function sc(a,s){return [a[0]*s,a[1]*s,a[2]*s];}
  function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
  function norm(a){return Math.hypot(a[0],a[1],a[2]);}
  function esc(x){const s=String(x);return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;}

  function normalizeHex(value){
    let s=String(value||'').trim();
    if(!s)return '#ffcc00';
    if(!s.startsWith('#'))s='#'+s;
    if(/^#[0-9a-fA-F]{3}$/.test(s))s='#'+s.slice(1).split('').map(c=>c+c).join('');
    return /^#[0-9a-fA-F]{6}$/.test(s)?s.toLowerCase():'#ffcc00';
  }
  function rgbTextToHex(value){
    const m=String(value||'').match(/[-+]?\d*\.?\d+/g);
    if(!m||m.length<3)return null;
    return '#'+m.slice(0,3).map(x=>clamp01(x).toString(16).padStart(2,'0')).join('');
  }
  function syncColorInputsFromHex(hex){
    hex=normalizeHex(hex);
    const color=q('selectedAtomColor'), h=q('selectedAtomColorHex'), r=q('selectedAtomColorRgb');
    if(color)color.value=hex;if(h)h.value=hex;if(r)r.value=`${parseInt(hex.slice(1,3),16)},${parseInt(hex.slice(3,5),16)},${parseInt(hex.slice(5,7),16)}`;
  }
  function selectedBaseIndices(){
    const out=[];
    try{ for(const a of selectedDisplayAtoms())if(Number.isInteger(a.baseIndex)&&!out.includes(a.baseIndex))out.push(a.baseIndex); }
    catch(e){ for(const s of (S.selectedAtoms||[]))if(Number.isInteger(s.baseIndex)&&!out.includes(s.baseIndex))out.push(s.baseIndex); }
    return out;
  }
  function refreshStructure(reason){
    if(typeof rebuildScene==='function')rebuildScene();
    else{ if(typeof refreshAtomBuffer==='function')refreshAtomBuffer(); if(typeof updateHighlightBuffer==='function')updateHighlightBuffer(); }
    if(typeof updateSelectionPanel==='function')updateSelectionPanel();
    if(typeof pqcaRequestRender==='function')pqcaRequestRender(); else if(typeof render==='function')render();
    if(reason&&typeof msg==='function')msg(reason);
  }
  function applySelectedAtomColor(){
    if(!hasState())return;
    const ids=selectedBaseIndices();
    if(!ids.length){msg('Select one or more atoms first.');return;}
    const rgbHex=rgbTextToHex(q('selectedAtomColorRgb')&&q('selectedAtomColorRgb').value);
    const hex=normalizeHex((q('selectedAtomColorHex')&&q('selectedAtomColorHex').value)||(q('selectedAtomColor')&&q('selectedAtomColor').value)||rgbHex);
    syncColorInputsFromHex(hex);
    for(const i of ids)if(S.atoms[i])S.atoms[i].customColor=hex;
    refreshStructure(`Applied selected atom color ${hex} to ${ids.length} atom(s).`);
  }
  function clearSelectedAtomColor(){
    if(!hasState())return;
    const ids=selectedBaseIndices();
    if(!ids.length){msg('Select one or more atoms first.');return;}
    for(const i of ids)if(S.atoms[i])delete S.atoms[i].customColor;
    refreshStructure(`Cleared custom color from ${ids.length} selected atom(s).`);
  }
  function bindColorFix(){
    const color=q('selectedAtomColor'), h=q('selectedAtomColorHex'), r=q('selectedAtomColorRgb');
    if(color)color.addEventListener('input',()=>syncColorInputsFromHex(color.value));
    if(h)h.addEventListener('change',()=>syncColorInputsFromHex(h.value));
    if(r)r.addEventListener('change',()=>{const hx=rgbTextToHex(r.value);if(hx)syncColorInputsFromHex(hx);});
    const ap=q('applySelectedAtomColorBtn');if(ap)ap.onclick=applySelectedAtomColor;
    const cl=q('clearSelectedAtomColorBtn');if(cl)cl.onclick=clearSelectedAtomColor;
  }

  function shiftVec(sh){let v=[0,0,0];for(let k=0;k<3;k++)v=add(v,sc(S.cell[k],sh[k]));return v;}
  function imgPos(p,sh){return add(p,shiftVec(sh));}
  function edgeKey(i,j,sh){
    if(i<j)return `${i}:${j}:${sh.join(',')}`;
    if(i>j)return `${j}:${i}:${[-sh[0],-sh[1],-sh[2]].join(',')}`;
    if(sh[0]!==0)return sh[0]>0?`${i}:${j}:${sh.join(',')}`:null;
    if(sh[1]!==0)return sh[1]>0?`${i}:${j}:${sh.join(',')}`:null;
    return sh[2]>0?`${i}:${j}:${sh.join(',')}`:null;
  }
  function cfg(){return {method:q('ngMethod')?q('ngMethod').value:DEFAULTS.method,cutoff:Math.max(0,num(q('ngCutoff')&&q('ngCutoff').value,DEFAULTS.cutoff)),covalentScale:Math.max(0,num(q('ngCovalentScale')&&q('ngCovalentScale').value,DEFAULTS.covalentScale)),covalentSkin:num(q('ngCovalentSkin')&&q('ngCovalentSkin').value,DEFAULTS.covalentSkin),maxCutoff:Math.max(0,num(q('ngMaxCutoff')&&q('ngMaxCutoff').value,DEFAULTS.maxCutoff)),crystalTol:Math.max(0,num(q('ngCrystalTol')&&q('ngCrystalTol').value,DEFAULTS.crystalTol)),periodic:q('ngPeriodic')?q('ngPeriodic').checked:DEFAULTS.periodic,selfImages:q('ngSelfImages')?q('ngSelfImages').checked:DEFAULTS.selfImages,maxImageRange:Math.max(0,Math.min(8,Math.round(num(q('ngMaxImageRange')&&q('ngMaxImageRange').value,DEFAULTS.maxImageRange))))};}
  function maxCut(c){return c.method==='fixed'?c.cutoff:(c.method==='covalent'?Math.max(c.maxCutoff,c.cutoff,4.5):c.maxCutoff);}
  function imageRange(cut,c){const lens=(S.cell||[]).map(norm).filter(x=>x>1e-8);const m=lens.length?Math.min(...lens):cut;return c.periodic?Math.min(c.maxImageRange,Math.ceil(cut/Math.max(m,1e-8))+1):0;}
  function candidateEdges(c){
    const cut=maxCut(c), ir=imageRange(cut,c), atoms=S.atoms, out=[], seen=new Set();
    for(let i=0;i<atoms.length;i++)for(let j=0;j<atoms.length;j++){
      if(!c.selfImages&&i===j)continue;
      for(let a=-ir;a<=ir;a++)for(let b=-ir;b<=ir;b++)for(let d=-ir;d<=ir;d++){
        if(!c.periodic&&(a||b||d))continue;
        if(i===j&&!a&&!b&&!d)continue;
        if(!a&&!b&&!d&&j<=i)continue;
        const sh=[a,b,d], key=edgeKey(i,j,sh); if(!key||seen.has(key))continue;
        const vec=sub(imgPos(atoms[j].position,sh),atoms[i].position), dist=norm(vec);
        if(dist<=cut+1e-10){seen.add(key);out.push({source:i,target:j,sourceSymbol:sym(atoms[i]),targetSymbol:sym(atoms[j]),shift:sh,vector:vec,distance:dist,method:c.method});}
      }
    }
    return out;
  }
  function nearest(edges){const m=new Map();for(const e of edges){m.set(e.source,Math.min(m.get(e.source)||Infinity,e.distance));m.set(e.target,Math.min(m.get(e.target)||Infinity,e.distance));}return m;}
  function accept(e,c,n){
    if(c.method==='fixed')return e.distance<=c.cutoff;
    const ri=rad(e.sourceSymbol), rj=rad(e.targetSymbol), cov=c.covalentScale*(ri+rj)+c.covalentSkin;
    if(c.method==='covalent')return e.distance<=cov;
    if(c.method==='crystal'){const mi=n.get(e.source)||e.distance, mj=n.get(e.target)||e.distance;return e.distance<=Math.min(c.maxCutoff,Math.max(cov,Math.min(mi,mj)*(1+c.crystalTol)));}
    return e.distance<=c.maxCutoff;
  }
  function gabriel(e,positions){
    const p=positions[e.source], qpos=imgPos(positions[e.target],e.shift), mid=sc(add(p,qpos),.5), r2=(e.distance*.5)**2;
    for(let k=0;k<positions.length;k++){if(k===e.source||k===e.target)continue;const d=sub(positions[k],mid);if(dot(d,d)<r2-1e-8)return false;}
    return true;
  }
  function adjacency(edges,n){const a=Array.from({length:n},()=>new Set());for(const e of edges){a[e.source].add(e.target);a[e.target].add(e.source);}return a;}
  function histogram(edges,n){const adj=adjacency(edges,n), counts=adj.map(s=>s.size), bins={};for(const c of counts)bins[c]=(bins[c]||0)+1;return {counts,bins};}
  let graphSource=null;
  function sourceKey(){const c=cfg();return JSON.stringify([S.atoms.map(a=>[sym(a),a.position]),S.cell,S.origin,c]);}
  function invalidate(){const state=PQCA.neighborGraph.state;
    if(state.baderGraph&&!window.pqcaBader?.readBaderEdges()){state.baderGraph=null;updateGraphViews();}
    if(state.graph&&(!hasState()||graphSource!==sourceKey())){
      state.graph=null;graphSource=null;updateGraphViews();say('Structure or parameters changed. Press Build neighbor graph.');
    }
  }
  function currentGraph(){invalidate();return cfg().method==='bader'?PQCA.neighborGraph.state.baderGraph:PQCA.neighborGraph.state.graph;}
  function buildGraph(){if(!graphActive)return false;
    if(!hasState()||!S.atoms.length){say('No atoms.');return null;}
    const c=cfg();
    if(c.method==='bader')return buildBaderGraph();
    const cand=candidateEdges(c), near=nearest(cand); let edges=cand.filter(e=>accept(e,c,near));
    if(c.method==='gabriel')edges=edges.filter(e=>gabriel(e,S.atoms.map(a=>a.position)));
    const nodes=S.atoms.map((a,i)=>({index:i+1,zeroIndex:i,symbol:sym(a),position:a.position.slice(),fractional:typeof cartToFrac==='function'?cartToFrac(a.position):null}));
    const graph={createdAt:new Date().toISOString(),plugin:PLUGIN_ID,config:c,nodes,edges,histogram:histogram(edges,nodes.length)};
    graphSource=sourceKey();PQCA.neighborGraph.state.graph=graph; updateGraphViews(); say(summary(graph)); return graph;
  }
  function buildBaderGraph(){
    const edges=window.pqcaBader?.readBaderEdges();
    if(!edges){PQCA.neighborGraph.state.baderGraph=null;updateGraphViews();say('Find current Bader critical points and bond paths first.');return null;}
    const nodes=S.atoms.map((a,i)=>({index:i+1,zeroIndex:i,symbol:sym(a),position:a.position.slice(),fractional:typeof cartToFrac==='function'?cartToFrac(a.position):null}));
    const graph={createdAt:new Date().toISOString(),plugin:PLUGIN_ID,config:{method:'bader'},nodes,edges,histogram:histogram(edges,nodes.length)};
    PQCA.neighborGraph.state.baderGraph=graph;updateGraphViews();say(summary(graph));return graph;
  }
  function refreshBader(){PQCA.neighborGraph.state.baderGraph=null;if(q('ngMethod')?.value==='bader'){updateGraphViews();say('Bader topology changed. Press Build neighbor graph.');}}
  function summary(g){return `${g.config.method==='bader'?'Bader bond-path graph':'Neighbor graph'} built: ${g.nodes.length} nodes, ${g.edges.length} edges. CN histogram ${JSON.stringify(g.histogram.bins)}.`;}
  function updateGraphViews(){
    const g=cfg().method==='bader'?PQCA.neighborGraph.state.baderGraph:PQCA.neighborGraph.state.graph;
    const hist=q('ngHistogram'), sel=q('ngSelectionInfo');
    if(hist)hist.innerHTML=g?histogramHtml(g):'No graph. Press <b>Build neighbor graph</b> first.';
    if(sel)sel.textContent=selectionText(g);
  }
  function histogramHtml(g){
    const rows=Object.keys(g.histogram.bins).map(Number).sort((a,b)=>a-b).map(c=>`<tr><td>${c}</td><td>${g.histogram.bins[c]}</td></tr>`).join('');
    return `<table class="selectionTable"><thead><tr><th>coordination number</th><th>atom count</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  function selectionText(g){
    if(!g)return 'No graph. Press Build neighbor graph first.';
    const ids=selectedBaseIndices(); if(!ids.length)return 'No selected atoms. Select seed atoms, then use shell buttons.';
    const adj=adjacency(g.edges,g.nodes.length);
    return ids.map(i=>`#${i+1} ${sym(S.atoms[i])}: CN=${adj[i].size}; neighbors=${Array.from(adj[i]).sort((a,b)=>a-b).map(j=>j+1).join(', ')}`).join('\n');
  }
  function displayedForBase(i){if(typeof displayedAtomForBase==='function')return displayedAtomForBase(i);return (S.displayAtoms||[]).find(a=>a.baseIndex===i)||null;}
  function selectBaseSet(arr,label){
    const indices=Array.from(new Set(arr)).sort((a,b)=>a-b);
    if(window.pqcaValidatedOwner){window.pqcaValidatedOwner.legacyViewEdit('neighborSelection',{indices});if(label)msg(label);return;}
    S.selectedAtoms=[]; for(const i of indices){const a=displayedForBase(i); if(a)S.selectedAtoms.push({key:a.selKey,baseIndex:a.baseIndex,repKey:a.repKey});}
    S.primarySelection=S.selectedAtoms[S.selectedAtoms.length-1]||null; if(typeof updateHighlightBuffer==='function')updateHighlightBuffer(); if(typeof updateSelectionPanel==='function')updateSelectionPanel(); if(typeof pqcaRequestRender==='function')pqcaRequestRender(); else if(typeof render==='function')render(); if(label)msg(label);
  }
  function shell(order,includeSeed){
    const g=currentGraph()||buildGraph(); if(!g)return false;
    const seed=selectedBaseIndices(); if(!seed.length){msg('Select seed atom(s) first.');return false;}
    const adj=adjacency(g.edges,g.nodes.length); let frontier=new Set(seed), visited=new Set(seed), layer=new Set(seed);
    for(let depth=1;depth<=order;depth++){const next=new Set();for(const i of frontier)for(const j of adj[i])if(!visited.has(j))next.add(j);for(const j of next)visited.add(j);frontier=next;layer=next;}
    const picked=includeSeed?Array.from(visited):Array.from(layer); selectBaseSet(picked,`Neighbor shell selection: ${picked.length} atom(s).`);return true;
  }
  function edgeCSV(g){const rows=[['source','target','source_symbol','target_symbol','distance_A','image_a','image_b','image_c','dx_A','dy_A','dz_A','method'].join(',')];for(const e of g.edges)rows.push([e.source+1,e.target+1,e.sourceSymbol,e.targetSymbol,e.distance.toFixed(10),e.shift[0],e.shift[1],e.shift[2],e.vector[0].toFixed(10),e.vector[1].toFixed(10),e.vector[2].toFixed(10),e.method].map(esc).join(','));return rows.join('\n')+'\n';}
  function exportCSV(){const g=currentGraph()||buildGraph();if(!g)return false;downloadBlob(g.config.method==='bader'?'pqca_bader_graph_edges.csv':'pqca_neighbor_graph_edges.csv',new Blob([edgeCSV(g)],{type:'text/csv'}));return true;}
  function exportJSON(){const g=currentGraph()||buildGraph();if(!g)return false;downloadBlob(g.config.method==='bader'?'pqca_bader_graph.json':'pqca_neighbor_graph.json',new Blob([JSON.stringify(g,null,2)],{type:'application/json'}));return true;}

  function injectUI(){
    if(q('neighborGraphPanel'))return; const control=q('controlPanel'); if(!control)return;
    const panel=document.createElement('div'); panel.className='grp tone6 grpCollapsed'; panel.id='neighborGraphPanel';
    panel.innerHTML=`<h4><button type="button" class="grpToggle" aria-label="Expand Neighbor Graph" aria-pressed="true">+</button>Neighbor Graph</h4><div class="grid">
      <details class="foldTab" open><summary>Usage</summary><div class="foldTabBody">
        <ol class="small" style="margin:0 0 0 1.4em;padding:0;line-height:1.45">
          <li>Click <b>Build neighbor graph</b> to construct a graph from the current structure, where each atom is a node and each neighbor relation is an edge.</li>
          <li>The <b>coordination number</b> is the number of edges connected to each atom. The histogram below reports the number of atoms for each coordination number.</li>
          <li>Select one or more atoms to display their coordination numbers and neighbor indices.</li>
          <li>Use the selected atoms as seeds to select the first or second neighbor shell.</li>
          <li>Export CSV for the edge list, or JSON for nodes, edges, configuration, and coordination histogram.</li>
        </ol>
      </div></details>
      <details class="foldTab" open><summary>Build graph</summary><div class="foldTabBody">
        <label>method <select id="ngMethod"><option value="covalent" selected>covalent-radius cutoff</option><option value="fixed">fixed cutoff</option><option value="gabriel">Voronoi-like / Gabriel graph</option><option value="crystal">CrystalNN-like simplified</option><option value="bader">Bader bond paths (topological)</option></select></label>
        <label>fixed cutoff Å <input class="miniNum" id="ngCutoff" min="0" step="0.05" type="number" value="${DEFAULTS.cutoff}"></label>
        <label>covalent scale <input class="miniNum" id="ngCovalentScale" min="0" step="0.01" type="number" value="${DEFAULTS.covalentScale}"></label>
        <label>skin Å <input class="miniNum" id="ngCovalentSkin" step="0.01" type="number" value="${DEFAULTS.covalentSkin}"></label>
        <label>max cutoff Å <input class="miniNum" id="ngMaxCutoff" min="0" step="0.05" type="number" value="${DEFAULTS.maxCutoff}"></label>
        <label>CrystalNN tol <input class="miniNum" id="ngCrystalTol" min="0" step="0.01" type="number" value="${DEFAULTS.crystalTol}"></label>
        <label><input id="ngPeriodic" type="checkbox" checked> periodic images</label><label><input id="ngSelfImages" type="checkbox"> self-image edges</label>
        <label>max image <input class="miniNum" id="ngMaxImageRange" min="0" max="8" step="1" type="number" value="${DEFAULTS.maxImageRange}"></label>
        <button id="ngBuildBtn" type="button">Build neighbor graph</button><button id="ngClearBtn" type="button">Clear graph</button><span class="status" id="ngStatus">No graph.</span>
      </div></details>
      <details class="foldTab" open><summary>Coordination statistics</summary><div class="foldTabBody"><div class="status" id="ngHistogram">No graph. Press <b>Build neighbor graph</b> first.</div></div></details>
      <details class="foldTab" open><summary>Selected atom environment / export</summary><div class="foldTabBody">
        <button id="ngFirstShellBtn" type="button">Select first shell only</button><button id="ngSecondShellBtn" type="button">Select second shell only</button>
        <button id="ngSeedFirstShellBtn" type="button">Select seed + first shell</button><button id="ngSeedSecondShellBtn" type="button">Select seed + up to second shell</button>
        <button id="ngExportCsvBtn" type="button">Export edge CSV</button><button id="ngExportJsonBtn" type="button">Export graph JSON</button>
        <pre class="status" id="ngSelectionInfo" style="max-height:170px;overflow:auto;white-space:pre-wrap">No graph.</pre>
      </div></details></div>`;
    const anchor=q('polyhedraPanel')||q('spglibAnalyzerPanel'); if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(panel,anchor.nextSibling); else control.appendChild(panel);
    const h=panel.querySelector(':scope > h4');
    const b=h&&h.querySelector('.grpToggle');
    if(h&&b){
      const sync=()=>{
        const collapsed=panel.classList.contains('grpCollapsed');
        b.textContent=collapsed?'+':'−';
        b.setAttribute('aria-label',collapsed?'Expand Neighbor Graph':'Collapse Neighbor Graph');
        b.setAttribute('aria-pressed',collapsed?'true':'false');
      };
      h.addEventListener('click',e=>{
        if(e.target&&e.target.closest&&e.target.closest('.helpBtn'))return;
        const collapsed=panel.classList.toggle('grpCollapsed');
        sync();
      });
      sync();
    }
  }
  function bindGraphUI(){
    injectUI(); const map={ngBuildBtn:buildGraph,ngClearBtn:()=>{if(cfg().method==='bader')PQCA.neighborGraph.state.baderGraph=null;else PQCA.neighborGraph.state.graph=null;updateGraphViews();say('Neighbor graph cleared.');},ngFirstShellBtn:()=>shell(1,false),ngSecondShellBtn:()=>shell(2,false),ngSeedFirstShellBtn:()=>shell(1,true),ngSeedSecondShellBtn:()=>shell(2,true),ngExportCsvBtn:exportCSV,ngExportJsonBtn:exportJSON};
    for(const [id,fn] of Object.entries(map)){const e=q(id);if(e)e.onclick=fn;}
    ['ngMethod','ngCutoff','ngCovalentScale','ngCovalentSkin','ngMaxCutoff','ngCrystalTol','ngPeriodic','ngSelfImages','ngMaxImageRange'].forEach(id=>{const e=q(id);if(e)e.addEventListener('change',()=>{if(cfg().method!=='bader')PQCA.neighborGraph.state.graph=null;updateGraphViews();say('Neighbor graph parameters changed. Press Build neighbor graph.');});});
  }
  function wrapSelectionUpdate(){
    if(typeof window.updateSelectionPanel==='function'&&!window.updateSelectionPanel.__ngV2Wrapped){const old=window.updateSelectionPanel;window.updateSelectionPanel=function(){old.apply(this,arguments);if(graphActive)try{invalidate();updateGraphViews();}catch(e){}};window.updateSelectionPanel.__ngV2Wrapped=true;}
  }
  let graphActive=false;
  function init(){if(graphActive)return;graphActive=true;if(!q('neighborGraphPanel'))bindGraphUI();wrapSelectionUpdate();}
  function stop(){graphActive=false;PQCA.neighborGraph.state.graph=null;PQCA.neighborGraph.state.baderGraph=null;updateGraphViews();}
  window.PQCA=window.PQCA||{}; PQCA.neighborGraph={version:PLUGIN_ID,state:{graph:null,baderGraph:null},buildGraph,refreshBader,exportCSV,exportJSON,shell,invalidate,applySelectedAtomColor,clearSelectedAtomColor,histogram,install:init,stop};
  if(document.currentScript){const start=()=>{bindColorFix();init();syncColorInputsFromHex(q('selectedAtomColor')?.value||'#ffcc00');};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(start,0));else setTimeout(start,0);}
})();
