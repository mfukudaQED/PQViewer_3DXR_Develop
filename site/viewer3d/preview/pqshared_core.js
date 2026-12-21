'use strict';
/* pqshared_core_v22.js: shared core extracted from PQCrystalAnalyzer static v22. */
(function(global){
function v3add(a,b){return[a[0]+b[0],a[1]+b[1],a[2]+b[2]]}

function v3sub(a,b){return[a[0]-b[0],a[1]-b[1],a[2]-b[2]]}

function v3scale(a,s){return[a[0]*s,a[1]*s,a[2]*s]}

function v3dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}

function v3cross(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}

function v3len(a){return Math.hypot(a[0],a[1],a[2])}

function v3norm(a){const l=v3len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]}

function qnorm(q){const l=Math.hypot(q[0],q[1],q[2],q[3])||1;return[q[0]/l,q[1]/l,q[2]/l,q[3]/l]}

function qmul(a,b){return[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]]}

function qaxis(axis,ang){const a=v3norm(axis),s=Math.sin(ang/2);return[a[0]*s,a[1]*s,a[2]*s,Math.cos(ang/2)]}

function qconj(q){return[-q[0],-q[1],-q[2],q[3]]}

function qrot(q,v){const p=[v[0],v[1],v[2],0],r=qmul(qmul(q,p),qconj(q));return[r[0],r[1],r[2]]}

function qfromTo(from,to){const f=v3norm(from),t=v3norm(to),d=clamp(v3dot(f,t),-1,1);if(d>.999999)return[0,0,0,1];if(d<-.999999){let ax=v3cross([1,0,0],f);if(v3len(ax)<1e-6)ax=v3cross([0,1,0],f);return qaxis(ax,Math.PI)}const ax=v3cross(f,t);return qnorm([ax[0],ax[1],ax[2],1+d])}

function m4perspective(fovy,aspect,near,far){const f=1/Math.tan(fovy/2),nf=1/(near-far);return[f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0]}

function m4ortho(l,r,b,t,n,f){return[2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]}

function m4lookAt(eye,target,up){const z=v3norm(v3sub(eye,target)),x=v3norm(v3cross(up,z)),y=v3cross(z,x);return[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-v3dot(x,eye),-v3dot(y,eye),-v3dot(z,eye),1]}

function m4invert(m){const a00=m[0],a01=m[1],a02=m[2],a03=m[3],a10=m[4],a11=m[5],a12=m[6],a13=m[7],a20=m[8],a21=m[9],a22=m[10],a23=m[11],a30=m[12],a31=m[13],a32=m[14],a33=m[15],b00=a00*a11-a01*a10,b01=a00*a12-a02*a10,b02=a00*a13-a03*a10,b03=a01*a12-a02*a11,b04=a01*a13-a03*a11,b05=a02*a13-a03*a12,b06=a20*a31-a21*a30,b07=a20*a32-a22*a30,b08=a20*a33-a23*a30,b09=a21*a32-a22*a31,b10=a21*a33-a23*a31,b11=a22*a33-a23*a32;let det=b00*b11-b01*b10+b02*b09+b03*b08-b04*b07+b05*b06;if(Math.abs(det)<1e-12)return[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];det=1.0/det;return[(a11*b11-a12*b10+a13*b09)*det,(a02*b10-a01*b11-a03*b09)*det,(a31*b05-a32*b04+a33*b03)*det,(a22*b04-a21*b05-a23*b03)*det,(a12*b08-a10*b11-a13*b07)*det,(a00*b11-a02*b08+a03*b07)*det,(a32*b02-a30*b05-a33*b01)*det,(a20*b05-a22*b02+a23*b01)*det,(a10*b10-a11*b08+a13*b06)*det,(a01*b08-a00*b10-a03*b06)*det,(a30*b04-a31*b02+a33*b00)*det,(a21*b02-a20*b04-a23*b00)*det,(a11*b07-a10*b09-a12*b06)*det,(a00*b09-a01*b07+a02*b06)*det,(a31*b01-a30*b03-a32*b00)*det,(a20*b03-a21*b01+a22*b00)*det]}

function camForward(){return qrot(S.camera.quat,[0,0,-1])}

function camUp(){return qrot(S.camera.quat,[0,1,0])}

function camRight(){return qrot(S.camera.quat,[1,0,0])}

function cameraEye(){return v3sub(S.camera.target,v3scale(camForward(),S.camera.distance))}

function cameraBasis(){return{eye:cameraEye(),f:camForward(),r:camRight(),u:camUp()}}

function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s}

function program(vs,fs){const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,vs));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));return p}

function cellLines(){const o=S.origin,a=S.cell[0],b=S.cell[1],c=S.cell[2],rx=S.config.repX,ry=S.config.repY,rz=S.config.repZ,s=[repStart(rx),repStart(ry),repStart(rz)],lines=[],seen=new Set();function add(p,q){const key=[...p,...q].map(x=>Math.round(x*1e6)).join(',');const rkey=[...q,...p].map(x=>Math.round(x*1e6)).join(',');if(seen.has(key)||seen.has(rkey))return;seen.add(key);lines.push([p,q])}const drawSub=!!S.config.showSubcellLines&&(rx>1||ry>1||rz>1);if(drawSub){for(let ix=0;ix<rx;ix++)for(let iy=0;iy<ry;iy++)for(let iz=0;iz<rz;iz++){const O=v3add(o,shiftFor(s[0]+ix,s[1]+iy,s[2]+iz));const p=[O,v3add(O,a),v3add(O,b),v3add(v3add(O,a),b),v3add(O,c),v3add(v3add(O,a),c),v3add(v3add(O,b),c),v3add(v3add(v3add(O,a),b),c)],e=[[0,1],[0,2],[1,3],[2,3],[4,5],[4,6],[5,7],[6,7],[0,4],[1,5],[2,6],[3,7]];for(const x of e)add(p[x[0]],p[x[1]])}return lines}const O=v3add(o,shiftFor(s[0],s[1],s[2])),A=v3scale(a,rx),B=v3scale(b,ry),C=v3scale(c,rz),p=[O,v3add(O,A),v3add(O,B),v3add(v3add(O,A),B),v3add(O,C),v3add(v3add(O,A),C),v3add(v3add(O,B),C),v3add(v3add(v3add(O,A),B),C)],e=[[0,1],[0,2],[1,3],[2,3],[4,5],[4,6],[5,7],[6,7],[0,4],[1,5],[2,6],[3,7]];for(const x of e)add(p[x[0]],p[x[1]]);return lines}

function sceneBounds(){const atoms=replicatedAtoms(),b=boundsOfAtoms(atoms);for(const[p,q]of cellLines())for(const v of[p,q])for(let k=0;k<3;k++){b.min[k]=Math.min(b.min[k],v[k]);b.max[k]=Math.max(b.max[k],v[k])}return b}

function selectedDisplayAtoms(){const keys=new Set(S.selectedAtoms.map(s=>s.key));return S.displayAtoms.filter(a=>keys.has(a.selKey))}

function selectAtomsInRect(x0,y0,x1,y1,mode='replace'){if(!S.config.showStructure||!S.config.showAtoms){if(mode==='replace')clearSelection();msg('Atom selection is disabled while structure/atoms are hidden.');return;}const minX=Math.min(x0,x1),maxX=Math.max(x0,x1),minY=Math.min(y0,y1),maxY=Math.max(y0,y1);const picked=[];for(const a of S.displayAtoms){const sp=worldToScreen(a.position);if(sp&&sp.depth>0&&sp.x>=minX&&sp.x<=maxX&&sp.y>=minY&&sp.y<=maxY)picked.push(a)}if(mode==='replace')S.selectedAtoms=[];for(const a of picked){const entry={key:a.selKey,baseIndex:a.baseIndex,repKey:a.repKey};const i=S.selectedAtoms.findIndex(s=>s.key===entry.key);if(mode==='toggle'){if(i>=0)S.selectedAtoms.splice(i,1);else S.selectedAtoms.push(entry)}else if(i<0)S.selectedAtoms.push(entry)}S.primarySelection=S.selectedAtoms[S.selectedAtoms.length-1]||null;updateHighlightBuffer();updateSelectionPanel();msg(`${picked.length} atoms processed by rectangle selection.`);render()}

function selectionVectorHtml(atoms){if(atoms.length<2)return'';let html='<div class="measureBlock"><b>Vectors i → j</b><table class="selectionTable"><thead><tr><th>pair</th><th>dx Å</th><th>dy Å</th><th>dz Å</th><th>|v| Å</th><th>ux</th><th>uy</th><th>uz</th></tr></thead><tbody>';let n=0;for(let i=0;i<atoms.length;i++)for(let j=i+1;j<atoms.length;j++){if(n++>=80)continue;const v=v3sub(atoms[j].position,atoms[i].position),d=v3len(v),u=d>1e-12?v3scale(v,1/d):[0,0,0];html+=`<tr><td>${atoms[i].baseIndex+1}→${atoms[j].baseIndex+1}</td><td>${v[0].toFixed(6)}</td><td>${v[1].toFixed(6)}</td><td>${v[2].toFixed(6)}</td><td>${d.toFixed(6)}</td><td>${u[0].toFixed(6)}</td><td>${u[1].toFixed(6)}</td><td>${u[2].toFixed(6)}</td></tr>`}html+='</tbody></table><span class="small">Vector components are Cartesian differences r(j)-r(i).</span></div>';return html}

function selectionPlaneNormalHtml(atoms){if(!S.config.showPlaneNormalInfo||atoms.length!==3)return'';const a=atoms[0],b=atoms[1],c=atoms[2],ab=v3sub(b.position,a.position),ac=v3sub(c.position,a.position),n=v3cross(ab,ac),len=v3len(n),u=len>1e-12?v3scale(n,1/len):[0,0,0],area=0.5*len;let html='<div class="measureBlock"><b>Plane normal for 3 selected atoms</b><table class="selectionTable"><thead><tr><th>plane</th><th>nx</th><th>ny</th><th>nz</th><th>|n|</th><th>area Å²</th></tr></thead><tbody>';html+=`<tr><td>${a.baseIndex+1}-${b.baseIndex+1}-${c.baseIndex+1}</td><td>${u[0].toFixed(6)}</td><td>${u[1].toFixed(6)}</td><td>${u[2].toFixed(6)}</td><td>${len.toFixed(6)}</td><td>${area.toFixed(6)}</td></tr>`;html+='</tbody></table>';html+=len<=1e-12?'<span class="small">The selected atoms are collinear or nearly collinear; the unit normal is undefined.</span>':'<span class="small">Normal direction is defined as (atom2−atom1) × (atom3−atom1).</span>';html+='</div>';return html}

function selectionCentroid(){const atoms=selectedDisplayAtoms();if(!atoms.length)return null;let c=[0,0,0];for(const a of atoms)c=v3add(c,a.position);return v3scale(c,1/atoms.length)}

function selectionBBoxCenter(){const atoms=selectedDisplayAtoms();if(!atoms.length)return null;const mi=[Infinity,Infinity,Infinity],ma=[-Infinity,-Infinity,-Infinity];for(const a of atoms)for(let k=0;k<3;k++){mi[k]=Math.min(mi[k],a.position[k]);ma[k]=Math.max(ma[k],a.position[k])}return v3scale(v3add(mi,ma),.5)}

function selectAtomGroup(){const gid=$('atomGroupSelect')?+($('atomGroupSelect').value||0):0;if(!gid){msg('Choose a group first.');return}const bases=[];for(let i=0;i<S.atoms.length;i++)if(S.atoms[i].groupId===gid)bases.push(i);selectBaseAtoms(bases);pqcaRequestRender();msg(`Selected group ${atomGroupName(gid)} (${bases.length} atom(s)).`)}

function selectBaseAtoms(baseIndices){S.selectedAtoms=[];for(const bi of baseIndices){const a=displayedAtomForBase(bi);if(a)S.selectedAtoms.push({key:a.selKey,baseIndex:a.baseIndex,repKey:a.repKey})}S.primarySelection=S.selectedAtoms[S.selectedAtoms.length-1]||null;updateHighlightBuffer();updateSelectionPanel()}

function selectedBaseIndices(){return Array.from(new Set(selectedDisplayAtoms().map(a=>a.baseIndex))).sort((a,b)=>a-b)}

function fracToCart(frac){return v3add(S.origin,v3add(v3add(v3scale(S.cell[0],frac[0]),v3scale(S.cell[1],frac[1])),v3scale(S.cell[2],frac[2])))}

function cartToFrac(pos){const r=v3sub(pos,S.origin),a=S.cell[0],b=S.cell[1],c=S.cell[2],det=m3detCols(a,b,c);if(Math.abs(det)<1e-12)return[0,0,0];return[v3dot(r,v3cross(b,c))/det,v3dot(a,v3cross(r,c))/det,v3dot(a,v3cross(b,r))/det]}

function parseCifNumber(x){const m=String(x||'').trim().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/);return m?+m[1]:NaN}

function cellFromCifParams(a,b,c,alpha,beta,gamma){const ar=deg2rad(alpha),br=deg2rad(beta),gr=deg2rad(gamma),cg=Math.cos(gr),sg=Math.sin(gr)||1e-12,ca=Math.cos(ar),cb=Math.cos(br);const avec=[a,0,0],bvec=[b*cg,b*sg,0];const cx=c*cb,cy=c*(ca-cb*cg)/sg,cz2=c*c-cx*cx-cy*cy,cvec=[cx,cy,Math.sqrt(Math.max(0,cz2))];return[avec,bvec,cvec]}

function fracKey(fr,tol=1e-5){return fr.map(x=>String(Math.round(mod1(x)/tol))).join(',')}

function parseSymNumber(tok){if(tok.includes('/')){const p=tok.split('/').map(Number);return p.length===2&&p[1]!==0?p[0]/p[1]:NaN}return Number(tok)}

function parseCIF(text,name='loaded.cif',detached=false){if(!detached&&window.pqcaStructureLoad&&!window.pqcaStructureLoad.parsing)return window.pqcaStructureLoad.commitText(text,name,'cif');const parsed=extractCifLoopsAndScalars(text),scalars=parsed.scalars,loops=parsed.loops;const a=parseCifNumber(scalars['_cell_length_a']),b=parseCifNumber(scalars['_cell_length_b']),c=parseCifNumber(scalars['_cell_length_c']),al=parseCifNumber(scalars['_cell_angle_alpha']||90),be=parseCifNumber(scalars['_cell_angle_beta']||90),ga=parseCifNumber(scalars['_cell_angle_gamma']||90);let targetCell=S.cell,targetOrigin=S.origin;if([a,b,c].every(Number.isFinite)){targetCell=cellFromCifParams(a,b,c,Number.isFinite(al)?al:90,Number.isFinite(be)?be:90,Number.isFinite(ga)?ga:90);targetOrigin=[0,0,0];if(!detached){S.cell=targetCell;S.origin=targetOrigin;}}else if(detached)throw Error('CIF cell is required');const toCart=fr=>v3add(targetOrigin,v3add(v3add(v3scale(targetCell[0],fr[0]),v3scale(targetCell[1],fr[1])),v3scale(targetCell[2],fr[2])));const toFrac=p=>{const r=v3sub(p,targetOrigin),[a,b,c]=targetCell,d=m3detCols(a,b,c);if(Math.abs(d)<1e-12)throw Error('Degenerate CIF cell');return[v3dot(r,v3cross(b,c))/d,v3dot(a,v3cross(r,c))/d,v3dot(a,v3cross(b,r))/d];};const symOps=extractCifSymOps(loops);let rawFracSites=[],cartSites=[],rawFracCount=0,rawCartCount=0;for(const lp of loops){const tags=lp.tags.map(x=>x.toLowerCase()),ncol=tags.length;if(!ncol)continue;const ix=tags.indexOf('_atom_site_fract_x'),iy=tags.indexOf('_atom_site_fract_y'),iz=tags.indexOf('_atom_site_fract_z'),cx=tags.indexOf('_atom_site_cartn_x'),cy=tags.indexOf('_atom_site_cartn_y'),cz=tags.indexOf('_atom_site_cartn_z');if((ix<0||iy<0||iz<0)&&(cx<0||cy<0||cz<0))continue;let isym=tags.indexOf('_atom_site_type_symbol');if(isym<0)isym=tags.indexOf('_atom_site_label');const ilab=tags.indexOf('_atom_site_label'),iocc=tags.indexOf('_atom_site_occupancy'),idg=tags.indexOf('_atom_site_disorder_group');for(let r=0;r+ncol<=lp.vals.length;r+=ncol){let rawSym=isym>=0?String(lp.vals[r+isym]):'C';let sym=normalizeSymbol(rawSym.replace(/[0-9_+\-.].*$/,'')||'C');const occ=iocc>=0?parseCifNumber(lp.vals[r+iocc]):1,label=ilab>=0?String(lp.vals[r+ilab]):'',dg=idg>=0?String(lp.vals[r+idg]):'';if(ix>=0&&iy>=0&&iz>=0){const fr=[parseCifNumber(lp.vals[r+ix]),parseCifNumber(lp.vals[r+iy]),parseCifNumber(lp.vals[r+iz])];if(fr.every(Number.isFinite))rawFracSites.push({symbol:sym,frac:fr.map(mod1),occupancy:Number.isFinite(occ)?occ:1,label,disorderGroup:dg})}else{const cr=[parseCifNumber(lp.vals[r+cx]),parseCifNumber(lp.vals[r+cy]),parseCifNumber(lp.vals[r+cz])];if(cr.every(Number.isFinite))cartSites.push({symbol:sym,position:cr,occupancy:Number.isFinite(occ)?occ:1,label,disorderGroup:dg})}}}rawFracCount=rawFracSites.length;rawCartCount=cartSites.length;rawFracSites=filterCifSites(rawFracSites,toFrac);cartSites=filterCifSites(cartSites,toFrac);if(detached&&(rawFracSites.length*symOps.length>2000||cartSites.length>2000))throw Error('CIF expansion exceeds preview capacity');let atoms=[];if(rawFracSites.length){const seen=new Set();for(const s of rawFracSites){for(const op of symOps){const fr=applySymOpToFrac(op,s.frac),key=s.symbol+'|'+fracKey(fr);if(seen.has(key))continue;seen.add(key);atoms.push({symbol:s.symbol,position:toCart(fr),occupancy:s.occupancy,label:s.label,disorderGroup:s.disorderGroup})}}}else atoms=cartSites;if(!atoms.length)throw new Error('No atom_site coordinates found in CIF file after occupancy/disorder filtering.');if(detached)return {atoms,cell:targetCell.map(v=>v.slice()),origin:targetOrigin.slice()};if(window.pqcaStructureLoad?.parsing)window.pqcaStructureLoad.checkAtoms(atoms);clearSelection();S.manualBonds=[];S.deletedBonds=[];S.atoms=atoms;const gid=ensureAtomGroup(name);for(const a of S.atoms)a.groupId=gid;writeCellControls();pqcaRequestRebuild();pqcaRequestFit();msg(`${name}: ${atoms.length} atoms loaded from CIF. Filter: ${cifFilterSummary(rawFracCount,rawCartCount,rawFracSites.length,cartSites.length)}; symmetry ops=${symOps.length}. Success means these counts change as expected after reloading with different options.`)}

function cellLengthsAngles(){const a=S.cell[0],b=S.cell[1],c=S.cell[2],la=v3len(a),lb=v3len(b),lc=v3len(c);const ang=(u,v)=>Math.acos(clamp(v3dot(u,v)/(Math.max(1e-12,v3len(u)*v3len(v))),-1,1))*180/Math.PI;return{a:la,b:lb,c:lc,alpha:ang(b,c),beta:ang(a,c),gamma:ang(a,b)}}

function exportCIF(){downloadBlob('pqviewer_structure.cif',new Blob([cifText()],{type:'chemical/x-cif'}))}

function sceneJSON(){return{version:28,kind:'PQViewer structure scene',atoms:S.atoms.map(a=>({symbol:a.symbol,position:a.position.slice(),groupId:a.groupId,customColor:a.customColor||null,customRadius:Number.isFinite(Number(a.customRadius))?Number(a.customRadius):null,visible:a.visible!==false,opacity:a.opacity??1})),manualBonds:(S.manualBonds||[]).map(x=>x.slice()),deletedBonds:(S.deletedBonds||[]).slice(),cell:S.cell.map(v=>v.slice()),origin:S.origin.slice(),manualPivot:S.manualPivot.slice(),activePivotKey:S.activePivotKey,atomGroups:(S.atomGroups||[]).map(g=>({...g})),nextGroupId:S.nextGroupId,config:cleanConfigForExport(S.config),camera:S.camera}}

function applySceneJSON(data){throw Error('Scene JSON not accepted in isolated structure-load pilot');}

function exportXYZ(){downloadBlob('pqviewer_structure.xyz',new Blob([xyzText()],{type:'chemical/x-xyz'}))}

function exportSceneJSON(){downloadBlob('pqviewer_scene.json',new Blob([JSON.stringify(sceneJSON(),null,2)],{type:'application/json'}))}

function selectedColorVolume(){return null}
function getViewerState(){return S}
function getCanvas(){return canvas}
function getGL(){return gl}
function getPlotBox(){return canvas&&canvas.parentElement?canvas.parentElement:document.querySelector('.plotBox')}
function getControlPanel(){return document.getElementById('controlPanel')}
function requestRender(){return pqcaRequestRender()}
function requestRebuild(){return pqcaRequestRebuild()}
function requestFit(){return pqcaRequestFit()}
function computeViewProjection(){const eye=cameraEye(),view=m4lookAt(eye,S.camera.target,camUp()),aspect=(canvas&&canvas.height)?canvas.width/Math.max(1,canvas.height):1;let proj;if((S.config.projectionMode||'orthographic')==='orthographic'){const h=Math.max(.1,Number(S.config.orthoScale||10)),w=h*aspect;proj=m4ortho(-w/2,w/2,-h/2,h/2,Number(S.config.cameraNear||.05),Number(S.config.cameraFar||500))}else{proj=m4perspective(Number(S.config.cameraFov||45)*Math.PI/180,aspect,Number(S.config.cameraNear||.05),Number(S.config.cameraFar||500))}return{view,proj,eye,canvas}}


function parseXYZAtomList(text){const lines=text.replace(/\r/g,'\n').split('\n').map(s=>s.trim()).filter(Boolean);let start=0,n=parseInt(lines[0]);if(Number.isFinite(n)&&lines.length>=n+2)start=2;const atoms=[];for(let i=start;i<lines.length;i++){const t=lines[i].split(/\s+/);if(t.length<4)continue;const symbol=t[0].replace(/[^A-Za-z]/g,''),x=+t[1],y=+t[2],z=+t[3];if(symbol&&Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(z))atoms.push({symbol,position:[x,y,z]})}if(!atoms.length)throw new Error('No atoms found in xyz file.');return atoms}

function parseXYZ(text,name='loaded.xyz'){if(window.pqcaStructureLoad&&!window.pqcaStructureLoad.parsing)return window.pqcaStructureLoad.commitText(text,name,'xyz');
  const atoms=parseXYZAtomList(text);if(window.pqcaStructureLoad?.parsing)window.pqcaStructureLoad.checkAtoms(atoms);
  clearSelection();S.manualBonds=[];S.deletedBonds=[];S.atoms=atoms;
  const gid=ensureAtomGroup(name);for(const a of S.atoms)a.groupId=gid;
  guessCellFromAtoms();writeCellControls();pqcaRequestRebuild();pqcaRequestFit();
  msg(`${name}: ${atoms.length} atoms loaded.`);
}

function exportPolyhedraOBJ(){
    if(typeof pqvPolyPreviewActive==='function'&&pqvPolyPreviewActive()){msg('Finish structure editing first.');return;}
    if(typeof pqvPolySyncDerived==='function')pqvPolySyncDerived();
    const P=pqvPolyEnsureState();if(!P.meshes.length||typeof pqvPolyMeshKey==='function'&&P.derivedKey!==pqvPolyMeshKey()){msg('No current polyhedra to export. Build polyhedra first.');return;}
    const lines=['# PQViewer polyhedra OBJ','# Polyhedra are viewer config/analysis data and are not written to CIF/XYZ.'];let vi=1;
    for(const m of P.meshes){lines.push(`o polyhedron_center_${m.centerAtomIndex+1}_${m.centerSymbol}${P.config.mode==='rules'?'_'+m.centerRep.join('_'):''}`);for(const p of m.points)lines.push(`v ${p[0].toFixed(8)} ${p[1].toFixed(8)} ${p[2].toFixed(8)}`);for(const f of m.faces){const ids=f.indices.map(i=>vi+i).join(' ');lines.push(`f ${ids}`);}vi+=m.points.length;}
    downloadBlob('pqviewer_polyhedra.obj',new Blob([lines.join('\n')+'\n'],{type:'text/plain'}));
  }

function exportPolyhedraStatsCSV(){
    if(typeof pqvPolyPreviewActive==='function'&&pqvPolyPreviewActive()){msg('Finish structure editing first.');return;}
    if(typeof pqvPolySyncDerived==='function')pqvPolySyncDerived();
    const P=pqvPolyEnsureState();if(!P.meshes.length||typeof pqvPolyMeshKey==='function'&&P.derivedKey!==pqvPolyMeshKey()){msg('No current polyhedra statistics to export.');return;}
    if(P.config.mode==='rules'){downloadBlob('pqviewer_polyhedra_coordination.csv',new Blob([PQVPolyRules.csv(P.meshes)],{type:'text/csv'}));return;}
    const head=['center_index','symbol','group_id','coordination_number','mean_bond_A','distortion_index','volume_A3','surface_area_A2','angle_count','angle_mean_deg','angle_min_deg','angle_max_deg','angle_std_deg'];
    const rows=[head.join(',')];
    for(const m of P.meshes){const s=m.stats;rows.push([m.centerAtomIndex+1,m.centerSymbol,m.groupId||'',s.coordinationNumber,s.meanBondLength,s.distortionIndex,s.volume,s.area,s.angleCount,s.angleMean,s.angleMin,s.angleMax,s.angleStd].map(x=>Number.isFinite(x)?String(x):`"${String(x).replace(/"/g,'""')}"`).join(','));}
    downloadBlob('pqviewer_polyhedra_stats.csv',new Blob([rows.join('\n')+'\n'],{type:'text/csv'}));
  }

function pickAtomAt(clientX,clientY){if(!S.config.showStructure||!S.config.showAtoms)return null;const ray=screenRay(clientX,clientY);let best=null,bestT=Infinity,bestPix=Infinity;for(const a of S.displayAtoms){const r=Math.max(.35,(typeof atomDisplayRadius==='function'?atomDisplayRadius(a):atomRadius(a.symbol))*S.config.atomScale*1.35);let t=raySphereT(ray,a.position,r),pix=Infinity;const sp=worldToScreen(a.position);if(sp){pix=Math.hypot(clientX-sp.x,clientY-sp.y);const pixRadius=clamp((typeof atomDisplayRadius==='function'?atomDisplayRadius(a):atomRadius(a.symbol))*S.config.atomScale*55,12,42);if(pix<=pixRadius&&sp.depth>0)t=Math.min(t,sp.depth)}if(t<bestT||(Math.abs(t-bestT)<1e-6&&pix<bestPix)){bestT=t;bestPix=pix;best=a}}return bestT<Infinity?best:null}

function pickAtom(clientX,clientY,mode='replace'){const a=pickAtomAt(clientX,clientY);if(a){const was=isSelected(a);setSelectionFromAtom(a,mode);const b=v3scale(a.position,BOHR_PER_ANGSTROM);msg(`${was&&mode==='replace'?'Deselected':'Selected'} atom ${a.baseIndex+1} (${a.symbol}) replica [${a.rep.join(', ')}]
Å    = (${fmt3(a.position)})
Bohr = (${fmt3(b)})
Selected count: ${S.selectedAtoms.length}`)}else{const pickedIso=reportIsoPick(clientX,clientY);if(!pickedIso&&mode==='replace'){clearSelection();msg('No atom or isosurface selected.')}}pqcaRequestRender();return a}

function selectedBaseIndices(){const bases=[];for(const a of selectedDisplayAtoms())if(!bases.includes(a.baseIndex))bases.push(a.baseIndex);return bases}

function selectPivotMarker(){if(S.pivotSelected&&!S.pivotGrab){S.pivotSelected=false;updatePivotMarker();setGrabStatus();msg('Pivot deselected.');pqcaRequestRender();return}syncManualPivotToCurrent();S.config.pivotMode='custom';S.pivotSelected=true;writeControls();updatePivotMarker();setGrabStatus();msg('Pivot selected and switched to custom movable. Press G to grab the pivot.');render()}

function readFileText(f){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(r.error||new Error('File read failed.'));r.readAsText(f)})}

async function readDataFiles(files){
  if(!window.pqcaStructureLoad&&Array.from(files||[]).some(f=>/\.dat#?$/i.test(f.name||''))){
    files=Array.from(files||[]);
    if(document.readyState!=='complete')await new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
    if(!window.pqcaStructureLoad){msg('Structure reader is not ready.');return null;}
  }
  if(window.pqcaStructureLoad)return window.pqcaStructureLoad.readFiles(files);
  files=Array.from(files||[]).filter(Boolean);
  if(!files.length)return;
  setLoading(true,'Reading structure file(s)...');
  await nextFrame();
  pushHistorySnapshot(snapshotState());
  try{
    let loaded=0, ignored=0;
    for(const f of files){
      const txt=await readFileText(f), name=f.name||'loaded';
      if(/\.(cube|cub|fieldcube|pqfield|pqcube)$/i.test(name)||/^\s*PQViewer FieldCube v1/m.test(txt)){
        ignored++;
        msg(`Crystal Analyzer ignores volumetric field file: ${name}`);
        continue;
      }
      readDataFile(txt,name);
      loaded++;
    }
    writeControls();pqcaRequestRebuild();pqcaRequestFit();
    msg(`Loaded ${loaded} structure file(s). Ignored ${ignored} volumetric file(s).`);
  }catch(e){
    const last=S.undoStack.pop();
    if(last)restoreState(last);
    alert(e.message||e);
  }finally{
    setLoading(false);
    if($('loadXYZ'))$('loadXYZ').value='';
  }
}

function readDataFile(input,name='loaded'){
  if(window.pqcaStructureLoad)return window.pqcaStructureLoad.readOne(input,name);
  // Accept either a File object or an already-read text string.
  if(input && typeof input==='object' && typeof input.text==='function')return readDataFiles([input]);
  const text=String(input??''), fileName=String(name||'loaded'), lower=fileName.toLowerCase(), trimmed=text.trim();
  if(/\.(cube|cub|fieldcube|pqfield|pqcube)$/i.test(fileName)||/^\s*PQViewer FieldCube v1/m.test(text)){
    msg(`Crystal Analyzer ignores volumetric field file: ${fileName}`);return;
  }
  if(lower.endsWith('.json')||trimmed.startsWith('{')){
    const obj=JSON.parse(text);
    if(obj&&obj.atoms&&obj.cell){restoreState(obj);msg(`${fileName}: scene JSON loaded.`);return;}
    if(obj&&obj.scene&&obj.scene.atoms){restoreState(obj.scene);msg(`${fileName}: scene JSON loaded.`);return;}
    throw new Error('Unsupported JSON structure file.');
  }
  if(lower.endsWith('.cif')||/^\s*data_/i.test(text)||/_atom_site_|_cell_length_/i.test(text)){parseCIF(text,fileName);return;}
  parseXYZ(text,fileName);
}

function capturePNGFrame(){
  pqcaRestoreCameraQuality();readControls(false);
  const oldScale=S.config.exportScale||1,scale=Number(S.config.pngScale||3),before=pqcaConfirmedFrame.revision;
  try{
    S.config.exportScale=scale;pqcaRequestRender();
    const frame=pqcaConfirmedFrame;
    if(frame.revision<=before||frame.exportScale!==scale||frame.width!==canvas.width||frame.height!==canvas.height||gl.isContextLost())throw Error('PNG draw not confirmed');
    return {bitmap:pqcaCaptureAnalysisBitmap(),scale};
  }finally{S.config.exportScale=oldScale;pqcaRequestRender();}
}
function exportPNG(){
  try{
    const {bitmap,scale}=capturePNGFrame(),encode=image=>image.toBlob(b=>{if(b)downloadBlob(`pqviewer_webgl2_scale${scale}.png`,b);else msg('PNG export failed.');});
    if(typeof bitmap.then==='function')bitmap.then(encode).catch(e=>msg(e.message));else encode(bitmap);
  }catch(e){msg(e.message);}
}

function exportConfig(){readControls(false);try{if(typeof cbSync==='function')cbSync();}catch(e){}exportSceneJSON()}

const exportedNames = ["applySceneJSON", "getViewerState", "getCanvas", "getGL", "getPlotBox", "getControlPanel", "requestRender", "requestRebuild", "requestFit", "computeViewProjection", "camForward", "camRight", "camUp", "cameraBasis", "cameraEye", "cartToFrac", "cellFromCifParams", "cellLengthsAngles", "cellLines", "exportCIF", "exportConfig", "exportPNG", "exportPolyhedraOBJ", "exportPolyhedraStatsCSV", "exportSceneJSON", "exportXYZ", "fracKey", "fracToCart", "m4invert", "m4lookAt", "m4ortho", "m4perspective", "parseCIF", "parseCifNumber", "parseSymNumber", "parseXYZ", "parseXYZAtomList", "pickAtom", "pickAtomAt", "program", "qaxis", "qconj", "qfromTo", "qmul", "qnorm", "qrot", "readDataFile", "readDataFiles", "readFileText", "sceneBounds", "sceneJSON", "selectAtomGroup", "selectAtomsInRect", "selectBaseAtoms", "selectPivotMarker", "selectedBaseIndices", "selectedColorVolume", "selectedDisplayAtoms", "selectionBBoxCenter", "selectionCentroid", "selectionPlaneNormalHtml", "selectionVectorHtml", "shader", "v3add", "v3cross", "v3dot", "v3len", "v3norm", "v3scale", "v3sub"];
const api = global.PQSharedCore = global.PQSharedCore || {};
api.capturePNGFrame=capturePNGFrame;
for(const name of exportedNames){
  try{
    const fn = ({applySceneJSON:typeof applySceneJSON==='function'?applySceneJSON:null,getViewerState:typeof getViewerState==='function'?getViewerState:null,getCanvas:typeof getCanvas==='function'?getCanvas:null,getGL:typeof getGL==='function'?getGL:null,getPlotBox:typeof getPlotBox==='function'?getPlotBox:null,getControlPanel:typeof getControlPanel==='function'?getControlPanel:null,requestRender:typeof requestRender==='function'?requestRender:null,requestRebuild:typeof requestRebuild==='function'?requestRebuild:null,requestFit:typeof requestFit==='function'?requestFit:null,computeViewProjection:typeof computeViewProjection==='function'?computeViewProjection:null,camForward:typeof camForward==='function'?camForward:null,camRight:typeof camRight==='function'?camRight:null,camUp:typeof camUp==='function'?camUp:null,cameraBasis:typeof cameraBasis==='function'?cameraBasis:null,cameraEye:typeof cameraEye==='function'?cameraEye:null,cartToFrac:typeof cartToFrac==='function'?cartToFrac:null,cellFromCifParams:typeof cellFromCifParams==='function'?cellFromCifParams:null,cellLengthsAngles:typeof cellLengthsAngles==='function'?cellLengthsAngles:null,cellLines:typeof cellLines==='function'?cellLines:null,exportCIF:typeof exportCIF==='function'?exportCIF:null,exportConfig:typeof exportConfig==='function'?exportConfig:null,exportPNG:typeof exportPNG==='function'?exportPNG:null,exportPolyhedraOBJ:typeof exportPolyhedraOBJ==='function'?exportPolyhedraOBJ:null,exportPolyhedraStatsCSV:typeof exportPolyhedraStatsCSV==='function'?exportPolyhedraStatsCSV:null,exportSceneJSON:typeof exportSceneJSON==='function'?exportSceneJSON:null,exportXYZ:typeof exportXYZ==='function'?exportXYZ:null,fracKey:typeof fracKey==='function'?fracKey:null,fracToCart:typeof fracToCart==='function'?fracToCart:null,m4invert:typeof m4invert==='function'?m4invert:null,m4lookAt:typeof m4lookAt==='function'?m4lookAt:null,m4ortho:typeof m4ortho==='function'?m4ortho:null,m4perspective:typeof m4perspective==='function'?m4perspective:null,parseCIF:typeof parseCIF==='function'?parseCIF:null,parseCifNumber:typeof parseCifNumber==='function'?parseCifNumber:null,parseSymNumber:typeof parseSymNumber==='function'?parseSymNumber:null,parseXYZ:typeof parseXYZ==='function'?parseXYZ:null,parseXYZAtomList:typeof parseXYZAtomList==='function'?parseXYZAtomList:null,pickAtom:typeof pickAtom==='function'?pickAtom:null,pickAtomAt:typeof pickAtomAt==='function'?pickAtomAt:null,program:typeof program==='function'?program:null,qaxis:typeof qaxis==='function'?qaxis:null,qconj:typeof qconj==='function'?qconj:null,qfromTo:typeof qfromTo==='function'?qfromTo:null,qmul:typeof qmul==='function'?qmul:null,qnorm:typeof qnorm==='function'?qnorm:null,qrot:typeof qrot==='function'?qrot:null,readDataFile:typeof readDataFile==='function'?readDataFile:null,readDataFiles:typeof readDataFiles==='function'?readDataFiles:null,readFileText:typeof readFileText==='function'?readFileText:null,sceneBounds:typeof sceneBounds==='function'?sceneBounds:null,sceneJSON:typeof sceneJSON==='function'?sceneJSON:null,selectAtomGroup:typeof selectAtomGroup==='function'?selectAtomGroup:null,selectAtomsInRect:typeof selectAtomsInRect==='function'?selectAtomsInRect:null,selectBaseAtoms:typeof selectBaseAtoms==='function'?selectBaseAtoms:null,selectPivotMarker:typeof selectPivotMarker==='function'?selectPivotMarker:null,selectedBaseIndices:typeof selectedBaseIndices==='function'?selectedBaseIndices:null,selectedColorVolume:typeof selectedColorVolume==='function'?selectedColorVolume:null,selectedDisplayAtoms:typeof selectedDisplayAtoms==='function'?selectedDisplayAtoms:null,selectionBBoxCenter:typeof selectionBBoxCenter==='function'?selectionBBoxCenter:null,selectionCentroid:typeof selectionCentroid==='function'?selectionCentroid:null,selectionPlaneNormalHtml:typeof selectionPlaneNormalHtml==='function'?selectionPlaneNormalHtml:null,selectionVectorHtml:typeof selectionVectorHtml==='function'?selectionVectorHtml:null,shader:typeof shader==='function'?shader:null,v3add:typeof v3add==='function'?v3add:null,v3cross:typeof v3cross==='function'?v3cross:null,v3dot:typeof v3dot==='function'?v3dot:null,v3len:typeof v3len==='function'?v3len:null,v3norm:typeof v3norm==='function'?v3norm:null,v3scale:typeof v3scale==='function'?v3scale:null,v3sub:typeof v3sub==='function'?v3sub:null})[name];
    if(typeof fn === 'function'){
      api[name]=fn;
      if(typeof global[name] !== 'function') global[name]=fn;
    }
  }catch(e){}
}
/* v22 removed-feature sidecar compatibility aliases */
if(typeof global.reportIsoPick !== 'function') global.reportIsoPick=function(){return global.pqcaRemovedFeature?global.pqcaRemovedFeature('reportIsoPick'):null;};
global.PQSHARED_CORE_V22_LOADED = true;
})(window);
