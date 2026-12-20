/*
 * PQCA Local Symmetry Lens v1
 * Standalone add-on for PQCrystalAnalyzer static viewer.
 *
 * This module intentionally lives outside the main HTML file. It accesses the
 * legacy viewer state through window.PQCA.LegacyBridge.getState() and adds a
 * local coordination/symmetry analysis panel plus a 2D SVG overlay for the
 * ghost ideal polyhedron and local polar vector.
 */
(function(global){
'use strict';

const PQCA = global.PQCA = global.PQCA || {};
const VERSION = 'v1.0.0';
const DEG = 180 / Math.PI;
const DEFAULT_LIGANDS = 'O,N,F,Cl,S,Se,Br,I';
const GEOMETRIES = {
  2: {name:'linear', pg:'D∞h-like', dirs:[[1,0,0],[-1,0,0]]},
  3: {name:'trigonal planar', pg:'D3h-like', dirs:[[1,0,0],[-0.5,0.8660254,0],[-0.5,-0.8660254,0]]},
  4: {name:'tetrahedral', pg:'Td-like', dirs:[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]].map(norm)},
  5: {name:'trigonal bipyramidal', pg:'D3h-like', dirs:[[0,0,1],[0,0,-1],[1,0,0],[-0.5,0.8660254,0],[-0.5,-0.8660254,0]]},
  6: {name:'octahedral', pg:'Oh-like', dirs:[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]},
  8: {name:'cubic', pg:'Oh-like', dirs:[[1,1,1],[1,1,-1],[1,-1,1],[1,-1,-1],[-1,1,1],[-1,1,-1],[-1,-1,1],[-1,-1,-1]].map(norm)}
};

const EDGE_RULES = {
  2: [[0,1]],
  3: [[0,1],[1,2],[2,0]],
  4: [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]],
  5: [[2,3],[3,4],[4,2],[0,2],[0,3],[0,4],[1,2],[1,3],[1,4]],
  6: null,
  8: null
};

const state = {
  installed:false,
  lastSelectionKey:'',
  lastHash:'',
  lastResult:null,
  reportHash:null,
  reportGeometry:null,
  poll:null,
  svg:null,
  ui:{},
  enabled:false
};

function $(id){ return document.getElementById(id); }
function num(x, fallback=0){ const v = Number(x); return Number.isFinite(v) ? v : fallback; }
function add(a,b){ return [a[0]+b[0], a[1]+b[1], a[2]+b[2]]; }
function sub(a,b){ return [a[0]-b[0], a[1]-b[1], a[2]-b[2]]; }
function mul(a,s){ return [a[0]*s, a[1]*s, a[2]*s]; }
function dot(a,b){ return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; }
function cross(a,b){ return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
function len(a){ return Math.hypot(a[0],a[1],a[2]); }
function norm(a){ const l=len(a)||1; return [a[0]/l,a[1]/l,a[2]/l]; }
function dist(a,b){ return len(sub(a,b)); }
function clamp(x,a,b){ return Math.max(a, Math.min(b, x)); }
function mean(xs){ return xs.length ? xs.reduce((a,b)=>a+b,0)/xs.length : NaN; }
function std(xs){ const m=mean(xs); return xs.length ? Math.sqrt(mean(xs.map(x=>(x-m)*(x-m)))) : NaN; }
function fmt(x, d=3){ return Number.isFinite(x) ? x.toFixed(d) : 'n/a'; }
function fmtVec(v){ return `[${fmt(v[0],3)}, ${fmt(v[1],3)}, ${fmt(v[2],3)}]`; }
function parseElementSet(text){
  return new Set(String(text||'').split(/[\s,;]+/).map(s=>s.trim()).filter(Boolean).map(s=>s[0].toUpperCase()+s.slice(1).toLowerCase()));
}
function qmul(a,b){ return [a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1], a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0], a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3], a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]]; }
function qconj(q){ return [-q[0],-q[1],-q[2],q[3]]; }
function qrot(q,v){ const p=[v[0],v[1],v[2],0], r=qmul(qmul(q,p),qconj(q)); return [r[0],r[1],r[2]]; }
function m4lookAt(eye,target,up){ const z=norm(sub(eye,target)), x=norm(cross(up,z)), y=cross(z,x); return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]; }
function m4ortho(l,r,b,t,n,f){ return [2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]; }
function m4perspective(fovy,aspect,near,far){ const f=1/Math.tan(fovy/2), nf=1/(near-far); return [f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0]; }

function getBridgeState(){
  const bridge = PQCA.LegacyBridge || null;
  return bridge && typeof bridge.getState === 'function' ? bridge.getState() : null;
}
function requestRender(){
  const bridge = PQCA.LegacyBridge || null;
  if(bridge && typeof bridge.render === 'function') bridge.render();
}
function setMsg(text){
  const bridge = PQCA.LegacyBridge || null;
  if(bridge && typeof bridge.msg === 'function') bridge.msg(text);
}
function selectedBaseIndices(S){
  const out = [];
  for(const s of (S.selectedAtoms || [])){
    const bi = Number(s.baseIndex);
    if(Number.isInteger(bi) && bi >= 0 && !out.includes(bi)) out.push(bi);
  }
  return out.sort((a,b)=>a-b);
}
function selectedKey(S){ return selectedBaseIndices(S).join(','); }
function atomLabel(atom, index){ return `${atom.symbol || 'X'}_${index+1}`; }
function cellShift(cell, i,j,k){ return add(add(mul(cell[0],i), mul(cell[1],j)), mul(cell[2],k)); }
function structureHash(S){
  return JSON.stringify({n:S.atoms.length, sel:selectedKey(S), cell:S.cell, cutoff:val('lslCutoff'), lig:val('lslLigands'), max:val('lslMaxLigands'),periodic:checked('lslPeriodic')});
}
function val(id){ const el=$(id); return el ? el.value : ''; }
function checked(id){ const el=$(id); return !!(el && el.checked); }

function collectLigands(S, centerIndex, options){
  const center = S.atoms[centerIndex];
  if(!center || !center.position) return [];
  const c = center.position.slice(0,3);
  const ligandSet = parseElementSet(options.ligands);
  const useAuto = ligandSet.size === 0;
  const shifts = options.periodic ? [-1,0,1] : [0];
  const rows = [];
  for(let ai=0; ai<S.atoms.length; ai++){
    const atom = S.atoms[ai];
    if(!atom || !atom.position) continue;
    if(!useAuto && !ligandSet.has(atom.symbol)) continue;
    if(useAuto && ai === centerIndex) continue;
    for(const ix of shifts) for(const iy of shifts) for(const iz of shifts){
      if(ai === centerIndex && ix === 0 && iy === 0 && iz === 0) continue;
      const p = add(atom.position, cellShift(S.cell, ix, iy, iz));
      const d = dist(p, c);
      if(d > 1e-8 && d <= options.cutoff){
        rows.push({atomIndex:ai, atom, symbol:atom.symbol||'X', position:p, vector:sub(p,c), distance:d, image:[ix,iy,iz]});
      }
    }
  }
  rows.sort((a,b)=>a.distance-b.distance);
  const uniq = [];
  const used = new Set();
  for(const r of rows){
    const key = `${r.atomIndex}:${r.image.join(',')}`;
    if(!used.has(key)){ uniq.push(r); used.add(key); }
    if(uniq.length >= options.maxLigands) break;
  }
  return uniq;
}

function pairwiseAngles(vecs){
  const dirs = vecs.map(v=>norm(v));
  const angles = [];
  for(let i=0;i<dirs.length;i++) for(let j=i+1;j<dirs.length;j++) angles.push(Math.acos(clamp(dot(dirs[i], dirs[j]), -1, 1))*DEG);
  return angles.sort((a,b)=>a-b);
}
function angularScore(vecs, templateDirs){
  if(vecs.length !== templateDirs.length) return NaN;
  const a = pairwiseAngles(vecs), b = pairwiseAngles(templateDirs);
  if(a.length !== b.length || !a.length) return NaN;
  return Math.sqrt(mean(a.map((x,i)=>(x-b[i])*(x-b[i]))));
}
function planarity(vecs){
  if(vecs.length < 4) return NaN;
  const dirs = vecs.map(norm);
  let n = [0,0,0];
  for(let i=0;i<dirs.length;i++) for(let j=i+1;j<dirs.length;j++) n = add(n, cross(dirs[i], dirs[j]));
  n = norm(n);
  return Math.sqrt(mean(dirs.map(v=>dot(v,n)*dot(v,n))));
}
function inversionScore(ligands, angleTolDeg=12, relDistTol=0.12){
  const used = new Set();
  let paired = 0;
  const missing = [];
  for(let i=0;i<ligands.length;i++){
    if(used.has(i)) continue;
    const vi = norm(ligands[i].vector);
    let best = -1, bestAngle = Infinity;
    for(let j=0;j<ligands.length;j++){
      if(i===j || used.has(j)) continue;
      const vj = norm(ligands[j].vector);
      const angle = Math.acos(clamp(dot(vi, mul(vj,-1)), -1, 1))*DEG;
      const rel = Math.abs(ligands[i].distance-ligands[j].distance)/Math.max(ligands[i].distance, ligands[j].distance, 1e-9);
      if(angle < bestAngle && angle <= angleTolDeg && rel <= relDistTol){ bestAngle = angle; best = j; }
    }
    if(best >= 0){ used.add(i); used.add(best); paired += 2; }
    else missing.push(i);
  }
  return {has: paired === ligands.length && ligands.length % 2 === 0, paired, fraction: ligands.length ? paired/ligands.length : 0, missing};
}
function chooseGeometry(ligands){
  const n = ligands.length;
  if(GEOMETRIES[n]){
    if(n === 4){
      const sq = {name:'square planar', pg:'D4h-like', dirs:[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0]]};
      const tetraScore = angularScore(ligands.map(l=>l.vector), GEOMETRIES[4].dirs);
      const squareScore = angularScore(ligands.map(l=>l.vector), sq.dirs);
      return squareScore < tetraScore ? Object.assign({score:squareScore}, sq) : Object.assign({score:tetraScore}, GEOMETRIES[4]);
    }
    return Object.assign({score:angularScore(ligands.map(l=>l.vector), GEOMETRIES[n].dirs)}, GEOMETRIES[n]);
  }
  return {name:`CN=${n} shell`, pg:'low-symmetry', dirs:ligands.map(l=>norm(l.vector)), score:NaN};
}
function polarVector(center, ligands){
  if(!ligands.length) return [0,0,0];
  const centroid = ligands.reduce((s,l)=>add(s,l.position), [0,0,0]).map(x=>x/ligands.length);
  return sub(centroid, center.position);
}
function estimatePointGroup(geom, inv, polarAbs, polarRel, bondRelStd){
  const n = geom.dirs.length;
  const goodAngle = Number.isFinite(geom.score) && geom.score < 10;
  const distorted = (Number.isFinite(geom.score) && geom.score >= 10) || bondRelStd > 0.035;
  if(n === 6 && /octahedral/.test(geom.name)){
    if(inv.has && goodAngle && !distorted) return 'Oh-like';
    if(inv.has && goodAngle) return 'D4h-like / distorted octahedral';
    if(polarRel > 0.03 && goodAngle) return 'C4v-like / polar octahedral';
    if(polarRel > 0.03) return 'polar distorted octahedral';
    return 'low-symmetry octahedral-like';
  }
  if(n === 4 && /tetrahedral/.test(geom.name)) return goodAngle ? 'Td-like' : 'distorted tetrahedral-like';
  if(n === 4 && /square/.test(geom.name)) return inv.has ? 'D4h-like' : (polarRel > 0.03 ? 'C4v-like' : 'C2v/D2d-like');
  if(n === 5) return polarRel > 0.03 ? 'C3v/C4v-like' : 'D3h/C4v-like';
  if(n === 3) return polarRel > 0.03 ? 'C3v-like' : 'D3h-like';
  if(n === 2) return inv.has ? 'D∞h-like' : 'C∞v-like';
  if(n === 8) return inv.has && goodAngle ? 'Oh-like / cubic' : 'distorted cubic-like';
  return polarRel > 0.03 ? 'C1-like polar' : 'C1/Cs-like';
}
function geometryHash(S){return JSON.stringify([S.atoms.map(a=>[a.symbol,a.position]),S.cell,S.origin]);}
function invalidateReport(){
  if(!state.reportHash)return;
  const S=getBridgeState();
  if(!S||state.reportHash!==structureHash(S)||state.reportGeometry!==geometryHash(S)){
    state.reportHash=null;state.reportGeometry=null;state.lastHash='';state.lastResult=null;
    clearOverlay();writeOutput('Structure or settings changed. Analyze selected atom again.');
  }
}
function reportText(){invalidateReport();return state.reportHash?$('lslOutput').textContent:null;}
function panelSetting(id){
  if(id==='lslEnabled')state.enabled=checked('lslEnabled');
  if(id==='lslShowGhost'&&!checked(id))clearOverlay();
  state.lastHash='';invalidateReport();tick();
}
function prepareAnalysis(S,centerIndex,options){
  if(!S?.atoms?.[centerIndex]||!S.cell)throw Error('Local Symmetry Lens: invalid center');
  const center = S.atoms[centerIndex];
  const ligands = collectLigands(S, centerIndex, options);
  if(ligands.length < 2){ throw Error(`Selected ${atomLabel(center, centerIndex)}\nCoordination: ${ligands.length}\nNot enough ligands inside cutoff ${fmt(options.cutoff,2)} Å.`); }
  const geom = chooseGeometry(ligands);
  const dists = ligands.map(l=>l.distance);
  const dMean = mean(dists), dStd = std(dists), relStd = dStd/Math.max(dMean,1e-9);
  const inv = inversionScore(ligands);
  const pvec = polarVector(center, ligands);
  const pAbs = len(pvec), pRel = pAbs/Math.max(dMean,1e-9);
  const pg = estimatePointGroup(geom, inv, pAbs, pRel, relStd);
  const formula = `${center.symbol || 'X'}${ligands.map(l=>l.symbol).join('')}`;
  const lines = [
    `Selected ${atomLabel(center, centerIndex)}`,
    `Coordination: ${center.symbol || 'X'}-${ligands.length} shell (${formula})`,
    `Estimated local symmetry: ${pg}`,
    `Ideal geometry: ${geom.name}`,
    `Distortion: mean ${center.symbol || 'X'}-L = ${fmt(dMean,3)} Å, bond length std = ${fmt(dStd,3)} Å, angular RMS = ${fmt(geom.score,2)}°`,
    `Local inversion symmetry: ${inv.has ? 'yes' : 'no'} (${inv.paired}/${ligands.length} paired)` ,
    `Local polar vector: ${fmtVec(pvec)} Å |p| = ${fmt(pAbs,4)} Å (${fmt(100*pRel,2)}% of mean bond)` ,
    `Ligands: ${ligands.map(l=>`${l.symbol}_${l.atomIndex+1}:${fmt(l.distance,3)}Å`).join(', ')}`,
    `Note: point-group labels are heuristic and local-shell based, not a global spglib result.`
  ];
  const result = {S, centerIndex, center, ligands, geom, inv, polar:pvec, meanBond:dMean, text:lines.join('\n')};
  return result;
}
function commitAnalysis(result){
  const S=getBridgeState();result.S=S;result.center=S.atoms[result.centerIndex];state.enabled=checked('lslEnabled');state.lastHash=structureHash(S);state.lastSelectionKey=selectedKey(S);
  state.lastResult = result;state.reportHash=structureHash(S);state.reportGeometry=geometryHash(S);
  writeOutput(result.text,result);
  drawOverlay(result);
  return result;
}
function analyzeCurrent(){
  if(!state.installed)return null;
  const S=getBridgeState(),bases=S?selectedBaseIndices(S):[];
  if(!bases.length){clearOverlay();return fail('Select one atom to inspect local symmetry.');}
  try{return commitAnalysis(prepareAnalysis(S,bases.at(-1),{cutoff:num(val('lslCutoff'),2.6),ligands:val('lslLigands'),maxLigands:Math.max(1,Math.floor(num(val('lslMaxLigands'),8))),periodic:checked('lslPeriodic')}));}
  catch(e){clearOverlay();return fail(e.message);}
}
function clearResult(){clearOverlay();state.lastResult=null;state.reportHash=null;state.reportGeometry=null;state.lastHash='';writeOutput('Analyze selected atom.');}
function fail(text){ writeOutput(text); state.lastResult=null;state.reportHash=null;state.reportGeometry=null; return null; }
function writeOutput(text,result=null){
  const out=$('lslOutput'),st=$('lslStatus'),card=$('lslResultCard');
  if(out)out.textContent=text;
  const first=text.split('\n')[0]||'Local Symmetry Lens';
  if(st)st.textContent=text.startsWith('Selected ')&&!result?text:first;
  if(!card)return;
  card.hidden=!result;
  if(!result)return;
  const {geom,ligands,meanBond}=result;
  $('lslResultPrimary').textContent='CN '+ligands.length+' · '+geom.name;
  $('lslResultSymmetry').textContent=(text.split('\n').find(row=>row.startsWith('Estimated local symmetry:'))||'').replace('Estimated local symmetry:','Estimated symmetry:');
  $('lslResultGeometry').textContent='Mean bond '+fmt(meanBond,3)+' Å · RMS angle '+fmt(geom.score,2)+'°';
}
function syncLensCenter(S){
  const el=$('lslCenter');if(!el)return;
  const center=S?selectedBaseIndices(S).at(-1):undefined;
  const label=center!==undefined&&S.atoms[center]?atomLabel(S.atoms[center],center)+' · center':'No atom selected';
  if(el.textContent!==label)el.textContent=label;
}

function basisFromLigands(ligands){
  const vecs = ligands.map(l=>l.vector).sort((a,b)=>len(b)-len(a));
  let e1 = norm(vecs[0] || [1,0,0]);
  let e2 = null;
  for(const v0 of vecs.slice(1)){
    const v = sub(v0, mul(e1, dot(v0,e1)));
    if(len(v) > 1e-5){ e2 = norm(v); break; }
  }
  if(!e2){ e2 = norm(Math.abs(e1[0]) < 0.8 ? cross(e1,[1,0,0]) : cross(e1,[0,1,0])); }
  const e3 = norm(cross(e1,e2));
  e2 = norm(cross(e3,e1));
  return [e1,e2,e3];
}
function orientedPoint(center, basis, v, scale){
  return add(center, add(add(mul(basis[0], v[0]*scale), mul(basis[1], v[1]*scale)), mul(basis[2], v[2]*scale)));
}
function idealEdges(n, dirs){
  if(EDGE_RULES[n]) return EDGE_RULES[n];
  const edges = [];
  if(n === 6){
    for(let i=0;i<n;i++) for(let j=i+1;j<n;j++) if(dot(dirs[i], dirs[j]) > -0.9) edges.push([i,j]);
  }else if(n === 8){
    for(let i=0;i<n;i++) for(let j=i+1;j<n;j++) if(Math.abs(dot(dirs[i], dirs[j])-1/3) < 0.05) edges.push([i,j]);
  }
  return edges;
}
function worldToScreen(S, pos){
  const canvas = $('plot');
  if(!canvas || !S.camera) return null;
  const rect = canvas.getBoundingClientRect();
  if(rect.width <= 0 || rect.height <= 0) return null;
  const q = S.camera.quat || [0,0,0,1];
  const forward = qrot(q, [0,0,-1]);
  const up = qrot(q, [0,1,0]);
  const eye = sub(S.camera.target || [0,0,0], mul(forward, num(S.camera.distance, 10)));
  const view = m4lookAt(eye, S.camera.target || [0,0,0], up);
  const c = S.config || {};
  const aspect = rect.width / rect.height;
  let proj;
  if(c.projectionMode === 'perspective') proj = m4perspective((num(c.cameraFov,45)*Math.PI/180), aspect, num(c.cameraNear,0.05), num(c.cameraFar,500));
  else { const h=Math.max(0.1, num(c.orthoScale,10)), w=h*aspect; proj=m4ortho(-w/2,w/2,-h/2,h/2,num(c.cameraNear,0.05),num(c.cameraFar,500)); }
  const x=pos[0], y=pos[1], z=pos[2];
  const vx=view[0]*x+view[4]*y+view[8]*z+view[12], vy=view[1]*x+view[5]*y+view[9]*z+view[13], vz=view[2]*x+view[6]*y+view[10]*z+view[14], vw=view[3]*x+view[7]*y+view[11]*z+view[15];
  const cx=proj[0]*vx+proj[4]*vy+proj[8]*vz+proj[12]*vw, cy=proj[1]*vx+proj[5]*vy+proj[9]*vz+proj[13]*vw, cw=proj[3]*vx+proj[7]*vy+proj[11]*vz+proj[15]*vw;
  if(Math.abs(cw) < 1e-8) return null;
  return {x:(cx/cw*0.5+0.5)*rect.width, y:(-cy/cw*0.5+0.5)*rect.height, depth:-vz};
}
function ensureOverlay(){
  let svg = $('localSymmetryLensOverlay');
  if(svg) return svg;
  const box = $('plot') && $('plot').parentElement;
  if(!box) return null;
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('id','localSymmetryLensOverlay');
  svg.setAttribute('class','localSymmetryLensOverlay hidden');
  svg.style.position='absolute';
  svg.style.inset='0';
  svg.style.width='100%';
  svg.style.height='100%';
  svg.style.pointerEvents='none';
  svg.style.zIndex='17';
  box.appendChild(svg);
  state.svg = svg;
  return svg;
}
function clearOverlay(){ const svg=ensureOverlay(); if(svg){ svg.innerHTML=''; svg.classList.add('hidden'); } }
function svgEl(name, attrs){
  const e = document.createElementNS('http://www.w3.org/2000/svg', name);
  for(const [k,v] of Object.entries(attrs||{})) e.setAttribute(k, String(v));
  return e;
}
function drawOverlay(result){
  if(!result || !result.S || !result.center || !Array.isArray(result.ligands)){ clearOverlay(); return; }
  const svg = ensureOverlay();
  if(!svg) return;
  svg.innerHTML = '';
  if(!checked('lslShowGhost')){ svg.classList.add('hidden'); return; }
  const canvas = $('plot');
  if(!canvas) return;
  const rect = canvas.getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${rect.width} ${rect.height}`);
  const {S, center, ligands, geom, meanBond, polar} = result;
  const basis = basisFromLigands(ligands);
  const dirs = (geom.dirs || []).map(norm);
  const pts = dirs.map(d=>orientedPoint(center.position, basis, d, meanBond));
  const screenPts = pts.map(p=>worldToScreen(S,p));
  const csp = worldToScreen(S, center.position);
  if(!csp){ svg.classList.add('hidden'); return; }
  const g = svgEl('g', {'stroke-linecap':'round','stroke-linejoin':'round'});
  for(const [i,j] of idealEdges(dirs.length, dirs)){
    const a=screenPts[i], b=screenPts[j]; if(!a||!b) continue;
    g.appendChild(svgEl('line', {x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:'#13a8ff','stroke-width':2.2,'stroke-dasharray':'5 4','opacity':0.88}));
  }
  for(const p of screenPts) if(p) g.appendChild(svgEl('circle', {cx:p.x,cy:p.y,r:4.0,fill:'#ffffff',stroke:'#13a8ff','stroke-width':2,opacity:0.95}));
  for(const l of ligands){
    const p = worldToScreen(S, l.position); if(!p) continue;
    g.appendChild(svgEl('line', {x1:csp.x,y1:csp.y,x2:p.x,y2:p.y,stroke:'#888','stroke-width':1.0,opacity:0.42}));
  }
  if(len(polar) > 1e-5){
    const end = worldToScreen(S, add(center.position, mul(norm(polar), Math.max(meanBond*0.75, len(polar)))));
    if(end){
      const defs = svgEl('defs',{});
      const marker = svgEl('marker',{id:'lslArrow',markerWidth:8,markerHeight:8,refX:7,refY:3.5,orient:'auto'});
      marker.appendChild(svgEl('polygon',{points:'0 0, 8 3.5, 0 7',fill:'#ff3b30'}));
      defs.appendChild(marker); svg.appendChild(defs);
      g.appendChild(svgEl('line',{x1:csp.x,y1:csp.y,x2:end.x,y2:end.y,stroke:'#ff3b30','stroke-width':3.0,'marker-end':'url(#lslArrow)',opacity:0.95}));
    }
  }
  g.appendChild(svgEl('circle', {cx:csp.x,cy:csp.y,r:5.0,fill:'#ffcc00',stroke:'#222','stroke-width':1.2,opacity:0.98}));
  svg.appendChild(g);
  svg.classList.remove('hidden');
}
function tick(){
  if(!state.installed)return;
  const current=getBridgeState();syncLensCenter(current);if(state.reportHash&&current&&state.reportHash!==structureHash(current))invalidateReport();
  if(!state.enabled || !checked('lslEnabled')){
    if(state.lastResult || (state.svg && !state.svg.classList.contains('hidden'))) clearOverlay();
    state.lastResult = null;
    return;
  }
  const S = getBridgeState();
  if(!S) return;
  const key = selectedKey(S);
  const hash = structureHash(S);
  if(key !== state.lastSelectionKey || hash !== state.lastHash){
    state.lastSelectionKey = key;
    state.lastHash = hash;
    if(checked('lslAuto')) analyzeCurrent();
  }else if(state.lastResult && checked('lslShowGhost')){
    drawOverlay(state.lastResult);
  }
}
function injectCss(){
  if($('localSymmetryLensStyle')) return;
  const style = document.createElement('style');
  style.id = 'localSymmetryLensStyle';
  style.textContent = `
.localSymmetryLensOverlay.hidden{display:none!important}

#localSymmetryLensPanel .lslModernOnly{display:none}
#localSymmetryLensPanel :is(.lslHeader,.lslLimits,.lslLigandRow,.lslChecks,.lslOverlayRow,.lslReportControls){display:contents}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslMain>summary{display:none}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslLayout{display:grid;grid-template-columns:minmax(0,1fr);gap:.4em;width:100%;min-width:0;padding:0}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslModernOnly:not([hidden]){display:block}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslHeader,#controlPanel.pqNavActive #localSymmetryLensPanel .lslReportControls{display:flex;justify-content:space-between;align-items:center;gap:.4em;flex-wrap:wrap}
#controlPanel.pqNavActive #localSymmetryLensPanel #lslCenter{max-width:100%;padding:.42em .55em;border-radius:.55em;background:var(--soft,#f4edfb);font-weight:650;overflow-wrap:anywhere}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslHeading{padding-top:.38em}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslLimits{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.16fr);gap:.4em}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslLimits>label:not(.pqvPluginUiFiltered),#controlPanel.pqNavActive #localSymmetryLensPanel .lslLigandRow>label:not(.pqvPluginUiFiltered){display:grid!important;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:.36em;white-space:nowrap;min-width:0;margin:0}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslLigandRow{display:block}
#controlPanel.pqNavActive #localSymmetryLensPanel :is(#lslCutoff,#lslMaxLigands,#lslLigands){width:100%;min-width:0;box-sizing:border-box}
#controlPanel.pqNavActive #localSymmetryLensPanel #lslLigands{font-family:inherit}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslChecks{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.07fr);gap:.35em;align-items:center}
#controlPanel.pqNavActive #localSymmetryLensPanel :is(.lslChecks,.lslHeader,.lslOverlayRow)>label{margin:0;display:inline-flex;align-items:center;gap:.25em;min-height:2.2em}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslChecks>label:not(.pqvPluginUiFiltered){display:flex!important;flex-flow:row nowrap!important;align-items:center;justify-content:flex-start;white-space:nowrap;font-size:.91em}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslChecks input[type=checkbox]{width:1em!important;min-width:1em!important;flex:0 0 1em!important;margin:0}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslLegacyNote{display:none}
#controlPanel.pqNavActive #localSymmetryLensPanel #lslAnalyzeBtn{width:100%;background:color-mix(in srgb,var(--purple,#7226dc) 10%,transparent);border-color:color-mix(in srgb,var(--purple,#7226dc) 35%,transparent);color:var(--purple,#7226dc);font-weight:650}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslResultHeading{border-top:1px solid var(--line,#ded7ea);margin-top:.24em;padding-top:.55em}
#controlPanel.pqNavActive #localSymmetryLensPanel #lslResultCard:not([hidden]){display:grid;gap:.26em;padding:.5em .62em;background:var(--soft,#f6f0fa);border-radius:.5em;overflow-wrap:anywhere}
#controlPanel.pqNavActive #localSymmetryLensPanel #lslResultCard:not([hidden])~.lslOutput{margin-top:.1em}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslLayout:has(#lslResultCard:not([hidden])) #lslStatus{display:none}
#controlPanel.pqNavActive #localSymmetryLensPanel #lslStatus{white-space:pre-line;overflow-wrap:anywhere}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslOverlayRow{display:block}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslReportControls{border-top:1px solid var(--line,#ded7ea);padding-top:.36em}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslReportSwitch{display:block;position:relative;cursor:pointer;font-weight:600;min-height:2.2em}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslReportSwitch input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslReportSwitch span{display:flex;align-items:center;gap:.4em;min-height:inherit}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslReportSwitch span::before{content:"›";font-size:1.2em}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslReportSwitch input:checked+span::before{transform:rotate(90deg)}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslReportSwitch input:focus-visible+span{outline:2px solid var(--purple,#7226dc);outline-offset:2px}
#controlPanel.pqNavActive #localSymmetryLensPanel .lslLayout:not(:has(.lslReportSwitch input:checked)) #lslOutput{display:none}
#controlPanel.pqNavActive #localSymmetryLensPanel #lslOutput{margin:0;min-width:0;overflow-wrap:anywhere}
html[data-pqv-density=touch]{#controlPanel.pqNavActive #localSymmetryLensPanel :is(#lslAnalyzeBtn,#lslCopyBtn,#lslCutoff,#lslMaxLigands,#lslLigands,.lslReportSwitch,.lslChecks>label,.lslHeader>label,.lslOverlayRow>label){min-height:44px!important;height:auto!important}}

#localSymmetryLensPanel .lslOutput{white-space:pre-wrap;font-family:Consolas,monospace;font-size:calc(var(--uiFontSize,14px) * 0.85714286);line-height:1.35;max-height:260px;overflow:auto;background:#fff;border:1px solid #ddd;border-radius:6px;padding:6px;flex-basis:100%;width:100%;box-sizing:border-box}
#localSymmetryLensPanel .lslMono{font-family:Consolas,monospace}
`;
  document.head.appendChild(style);
}
function installUI(){
  if($('localSymmetryLensPanel')) return;
  const control = $('controlPanel');
  if(!control) return;
  const host = $('spglibAnalyzerPanel') || control.querySelector('.grp');
  const panel = document.createElement('div');
  panel.className = 'grp tone6 grpCollapsed';
  panel.id = 'localSymmetryLensPanel';
  panel.innerHTML = `
<h4><button class="grpToggle" type="button">+</button>Local Symmetry Lens</h4>
<div class="grid">
  <details class="foldTab lslMain" open>
    <summary>Local shell analysis</summary>
    <div class="foldTabBody lslLayout">
      <div class="lslHeader"><span id="lslCenter" class="lslModernOnly">No atom selected</span><label><input id="lslEnabled" type="checkbox"> Enable lens</label></div>
      <strong class="lslHeading lslModernOnly">Shell</strong>
      <div class="lslLimits"><label><span>Cutoff (Å)</span><input class="miniNum" id="lslCutoff" min="0.1" step="0.05" type="number" value="2.6"></label><label><span>Max ligands</span><input class="miniNum" id="lslMaxLigands" min="1" max="16" step="1" type="number" value="8"></label></div>
      <div class="lslLigandRow"><label><span>Ligands</span><input class="miniNum lslMono" id="lslLigands" title="Comma-separated symbols. Empty means all non-center atoms." type="text" value="${DEFAULT_LIGANDS}"></label></div>
      <div class="lslChecks"><label><input id="lslPeriodic" type="checkbox" checked> Periodic images</label><label><input id="lslAuto" type="checkbox" checked> Auto on selection</label></div>
      <button id="lslAnalyzeBtn" type="button">Analyze selected atom</button>
      <strong class="lslHeading lslResultHeading lslModernOnly">Result</strong>
      <span class="status" id="lslStatus">Select an atom to inspect local symmetry.</span>
      <div id="lslResultCard" class="lslModernOnly" hidden>
        <strong id="lslResultPrimary"></strong>
        <span id="lslResultSymmetry"></span>
        <span id="lslResultGeometry"></span>
      </div>
      <div class="lslOverlayRow"><label><input id="lslShowGhost" type="checkbox" checked> Show ideal polyhedron</label></div>
      <div class="lslReportControls">
        <label class="lslReportSwitch lslModernOnly"><input type="checkbox" aria-controls="lslOutput"><span>Full report</span></label>
        <button id="lslCopyBtn" type="button">Copy report</button>
      </div>
      <div class="lslOutput" id="lslOutput">No local symmetry analysis yet.</div>
      <span class="small lslLegacyNote">This is a local-shell heuristic for defects, surfaces, interfaces, and amorphous-like distortions. It does not replace global space-group analysis.</span><span class="small lslModernOnly">Local estimate, not a space-group result.</span>
    </div>
  </details>
</div>`;
  if(host && host.parentElement) host.parentElement.insertBefore(panel, host.nextSibling);
  else control.appendChild(panel);
  const header = panel.querySelector('h4');
  const toggle = header && header.querySelector('.grpToggle');
  if(header){
    header.addEventListener('click', (event)=>{
      if(event.target.closest && event.target.closest('.helpBtn')) return;
      const collapsed = panel.classList.toggle('grpCollapsed');
      if(toggle) toggle.textContent = collapsed ? '+' : '−';
    });
  }
  $('lslAnalyzeBtn').addEventListener('click', ()=>{ analyzeCurrent(); requestRender(); });
  $('lslCopyBtn').addEventListener('click', async()=>{
    const text=reportText();if(text===null){setMsg('Analyze selected atom first.');return;}
    try{ await navigator.clipboard.writeText(text); setMsg('Local Symmetry Lens report copied.'); }
    catch(_){ setMsg('Copy failed; select text in the Local Symmetry Lens box manually.'); }
  });
  const enableEl = $('lslEnabled');
  if(enableEl) enableEl.addEventListener('change', ()=>panelSetting('lslEnabled'));
  for(const id of ['lslCutoff','lslLigands','lslMaxLigands','lslPeriodic','lslShowGhost','lslAuto']){
    const el=$(id); if(el) el.addEventListener('change', ()=>panelSetting(id));
  }
}
let listeners=null,pendingTick=null;
function install(){
  if(state.installed) return;
  injectCss();installUI();ensureOverlay();
  state.enabled=!!$('lslEnabled')?.checked;
  state.installed=true;listeners=new AbortController();
  const signal=listeners.signal;
  state.poll=global.setInterval(tick,350);
  global.addEventListener('resize',()=>{if(state.lastResult)drawOverlay(state.lastResult);},{signal});
  const schedule=()=>{clearTimeout(pendingTick);pendingTick=setTimeout(tick,80);};
  $('plot')?.addEventListener('click',schedule,{capture:true,signal});
  document.addEventListener('keyup',schedule,{capture:true,signal});
  tick();
}
function stop(){if(!state.installed)return;state.installed=false;clearInterval(state.poll);clearTimeout(pendingTick);listeners?.abort();listeners=null;state.poll=null;state.enabled=false;clearResult();state.svg?.remove();state.svg=null;}
// Reuse the same ideal geometry before the desktop SVG projection.
function readXRGeometry(){
  if(!state.installed)return [];
  invalidateReport();
  const r=state.lastResult;
  if(!r||!state.enabled||!checked('lslEnabled')||!checked('lslShowGhost'))return [];
  const {center,ligands,geom,meanBond,polar}=r,basis=basisFromLigands(ligands),dirs=(geom.dirs||[]).map(norm);
  const pts=dirs.map(d=>orientedPoint(center.position,basis,d,meanBond));
  const lines=idealEdges(dirs.length,dirs).map(([i,j])=>({a:pts[i],b:pts[j],color:[.075,.659,1,.88]}));
  for(const l of ligands)lines.push({a:center.position,b:l.position,color:[.53,.53,.53,.42]});
  if(len(polar)>1e-5)lines.push({a:center.position,b:add(center.position,mul(norm(polar),Math.max(meanBond*.75,len(polar)))),color:[1,.23,.19,.95]});
  return lines;
}
PQCA.LocalSymmetryLens = {readXRGeometry,version:VERSION, install, stop, analyze:analyzeCurrent, prepareAnalysis, commitAnalysis, clearResult, drawOverlay, clearOverlay, panelSetting, invalidateReport, reportText, state};
if(document.currentScript){if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install,{once:true});else install();}

})(window);
