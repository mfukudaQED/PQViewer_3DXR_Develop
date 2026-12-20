// Extracted legacy Reader L22–137; source SHA-256 9b953bbbcc89ba6c9053b5c4b71a0c1d7919b97102694b51431d9c8874c5724b.
// Preserve input precision; preflight wrapper validates headers and budgets before calling.
const BOHR=0.529177210903;
const ATOM=['E','H','He','Li','Be','B','C','N','O','F','Ne','Na','Mg','Al','Si','P','S','Cl','Ar','K','Ca','Sc','Ti','V','Cr','Mn','Fe','Co','Ni','Cu','Zn','Ga','Ge','As','Se','Br','Kr','Rb','Sr','Y','Zr','Nb','Mo','Tc','Ru','Rh','Pd','Ag','Cd','In','Sn','Sb','Te','I','Xe','Cs','Ba','La','Ce','Pr','Nd','Pm','Sm','Eu','Gd','Tb','Dy','Ho','Er','Tm','Yb','Lu','Hf','Ta','W','Re','Os','Ir','Pt','Au','Hg','Tl','Pb','Bi','Po','At','Rn','Fr','Ra','Ac','Th','Pa','U','Np','Pu','Am','Cm','Bk','Cf','Es','Fm','Md','No','Lr'];
const mul=(a,t)=>a.map(x=>x*t);
// Reject unsupported atomic numbers instead of silently substituting carbon.
const atomSymbol=q=>{if(!Number.isInteger(q)||q<0||q>=ATOM.length)throw Error('Unsupported atomic number: '+q);return ATOM[q];};
function nums(t){const a=String(t||'').trim().split(/\s+/).filter(Boolean).map(Number);if(a.some(x=>!Number.isFinite(x)))throw new Error('Non-finite number');return a}
export function parseCubeVolume(text,name='loaded.cube'){const raw=String(text||'').replace(/\r\n?/g,'\n').split(/\n/);if(raw.length<6)throw new Error('Invalid cube');const h=nums(raw[2]),x=nums(raw[3]),y=nums(raw[4]),z=nums(raw[5]);const natRaw=Math.trunc(h[0]),nat=Math.abs(natRaw),cnt=[Math.trunc(x[0]),Math.trunc(y[0]),Math.trunc(z[0])],nx=Math.abs(cnt[0]),ny=Math.abs(cnt[1]),nz=Math.abs(cnt[2]),unit=cnt.some(n=>n<0)?1:BOHR;if(!nx||!ny||!nz)throw new Error('Invalid cube dimensions');const origin=[h[1]*unit,h[2]*unit,h[3]*unit],grid=[{n:nx,v:[x[1]*unit,x[2]*unit,x[3]*unit]},{n:ny,v:[y[1]*unit,y[2]*unit,y[3]*unit]},{n:nz,v:[z[1]*unit,z[2]*unit,z[3]*unit]}],atoms=[];for(let i=0;i<nat;i++){const a=nums(raw[6+i]||'');const q=a[0];atoms.push({symbol:atomSymbol(q),position:[a[2]*unit,a[3]*unit,a[4]*unit]})}let start=6+nat,fc=1;if(natRaw<0&&raw[start]){const m=nums(raw[start]);if(m.length){fc=Math.max(1,Math.abs(Math.trunc(m[0]))||1);start++}}const all=nums(raw.slice(start).join(' ')),need=nx*ny*nz;if(all.length<need)throw new Error('Cube grid incomplete: '+all.length+'/'+need);if(fc>1&&all.length<need*fc)fc=1;const values=new Float64Array(need);for(let i=0;i<need;i++)values[i]=fc===1?all[i]:all[i*fc];let min=Infinity,max=-Infinity;for(const v of values){if(v<min)min=v;if(v>max)max=v}return{kind:'cube',name,nx,ny,nz,origin,grid,cell:[mul(grid[0].v,nx),mul(grid[1].v,ny),mul(grid[2].v,nz)],values,min,max,atoms,_signature:null}}
export function parseFieldCube(text,name='loaded.fieldcube'){
  const raw=String(text||'').replace(/\r\n?/g,'\n').split(/\n/);
  if(!raw.length||raw[0].trim()!=='PQViewer FieldCube v1')throw new Error('Invalid FieldCube magic line');
  let meta={};
  try{meta=JSON.parse(raw[1]||'')}catch(e){throw new Error('Failed to parse FieldCube metadata: '+e.message)}
  if(!meta||typeof meta!=='object'||Array.isArray(meta))throw new Error('Invalid FieldCube metadata object');
  const fieldType=String(meta.fieldType||'').toLowerCase();
  if(!['scalar','vector','tensor'].includes(fieldType))throw new Error('Unsupported FieldCube fieldType: '+(meta.fieldType||''));
  const rank=Number(meta.rank);
  const shape=Array.isArray(meta.shape)?meta.shape.map(x=>Math.trunc(Number(x))):null;
  let srcComp=Math.trunc(Number(meta.components));
  if(!Number.isFinite(srcComp)||srcComp<1)srcComp=(fieldType==='scalar'?1:(fieldType==='vector'?3:9));
  function sameShape(a,b){return Array.isArray(a)&&a.length===b.length&&a.every((x,i)=>x===b[i])}
  if(fieldType==='scalar'&&(rank!==0||srcComp!==1||!sameShape(shape,[])))throw new Error('FieldCube scalar metadata must use rank=0, shape=[], components=1');
  if(fieldType==='vector'&&(rank!==1||srcComp!==3||!sameShape(shape,[3])))throw new Error('FieldCube vector metadata must use rank=1, shape=[3], components=3');
  if(fieldType==='tensor'){
    if(rank!==2||!sameShape(shape,[3,3]))throw new Error('FieldCube tensor metadata must use rank=2, shape=[3,3]');
    if(!(srcComp===9||srcComp===6))throw new Error('FieldCube tensor components must be 9, or 6 for symmetric Voigt input');
    if(srcComp===6&&String(meta.symmetry||'none').toLowerCase()!=='symmetric')throw new Error('FieldCube 6-component tensor input requires symmetry="symmetric"');
  }
  function parseOrder(o){
    o=String(o||'i-j-k-kfastest').trim().toLowerCase().replace(/_/g,'-');
    const alias={ijk:'i-j-k-kfastest',ikj:'i-k-j-jfastest',jik:'j-i-k-kfastest',jki:'j-k-i-ifastest',kij:'k-i-j-jfastest',kji:'k-j-i-ifastest'};
    if(alias[o])o=alias[o];
    const m=o.match(/^([ijk])-([ijk])-([ijk])(?:-([ijk])fastest)?$/);
    if(!m)throw new Error('Unsupported FieldCube dataOrder: '+o);
    const order=[m[1],m[2],m[3]];
    if(new Set(order).size!==3)throw new Error('Invalid FieldCube dataOrder permutation: '+o);
    if(m[4]&&m[4]!==order[2])throw new Error('FieldCube dataOrder fastest axis does not match innermost axis: '+o);
    return {label:o,order};
  }
  const dataOrderInfo=parseOrder(meta.dataOrder||'i-j-k-kfastest');
  const basis=String(meta.basis||'cartesian').toLowerCase();
  if(!['cartesian','lattice'].includes(basis))throw new Error('Unsupported FieldCube basis: '+basis);
  let line=2;
  function row(n,label){const a=nums(raw[line++]||'');if(a.length<n)throw new Error('Invalid FieldCube '+label);return a}
  const h=row(4,'origin'),nat=Math.max(0,Math.trunc(Math.abs(h[0]))),origin=[h[1],h[2],h[3]];
  const gx=row(4,'x'),gy=row(4,'y'),gz=row(4,'z');
  const nx=Math.abs(Math.trunc(gx[0])),ny=Math.abs(Math.trunc(gy[0])),nz=Math.abs(Math.trunc(gz[0]));
  if(!nx||!ny||!nz)throw new Error('Invalid FieldCube grid dimensions');
  const gridVectors=[[gx[1],gx[2],gx[3]],[gy[1],gy[2],gy[3]],[gz[1],gz[2],gz[3]]];
  if(!gridVectors.flat().every(Number.isFinite))throw new Error('Invalid FieldCube grid vectors');
  const atoms=[];
  for(let i=0;i<nat;i++,line++){
    const a=nums(raw[line]||'');
    if(a.length<4)throw new Error('Invalid FieldCube atom line '+(i+1));
    const q=a[0],off=a.length>=5?2:1;
    atoms.push({symbol:atomSymbol(q),position:[a[off]||0,a[off+1]||0,a[off+2]||0]});
  }
  const rawData=nums(raw.slice(line).join(' ')),ngrid=nx*ny*nz,need=ngrid*srcComp;
  if(rawData.length<need)throw new Error('FieldCube data incomplete: '+rawData.length+'/'+need);
  if(rawData.length>need)throw new Error('FieldCube data has extra values: '+rawData.length+'/'+need);
  const dims={i:nx,j:ny,k:nz},axisIndex={i:0,j:1,k:2};
  function canonIndex(ii,jj,kk){return (ii*ny+jj)*nz+kk}
  const reordered=new Float64Array(need);
  const o=dataOrderInfo.order,inner=o[2],middle=o[1],outer=o[0],din=dims[inner],dmid=dims[middle];
  for(let q=0;q<ngrid;q++){
    const coords=[0,0,0];
    coords[axisIndex[inner]]=q%din;
    coords[axisIndex[middle]]=Math.floor(q/din)%dmid;
    coords[axisIndex[outer]]=Math.floor(q/(din*dmid));
    const dst=canonIndex(coords[0],coords[1],coords[2])*srcComp,src=q*srcComp;
    for(let c=0;c<srcComp;c++)reordered[dst+c]=rawData[src+c];
  }
  function words(s){return String(s||'').toLowerCase().replace(/[,;]+/g,' ').trim().split(/\s+/).filter(Boolean)}
  let values=reordered,comp=srcComp,componentOrder=meta.componentOrder||'';
  if(fieldType==='vector'){
    const ord=words(componentOrder||'x y z');
    if(ord.length!==3)throw new Error('Vector componentOrder must list 3 entries');
    if(ord.join(' ')!=='x y z'){
      const map={x:0,y:1,z:2,a:0,b:1,c:2,va:0,vb:1,vc:2},out=new Float64Array(values.length);
      if(new Set(ord.map(x=>map[x])).size!==3)throw new Error('Duplicate vector component');
      for(let x of ord)if(map[x]===undefined)throw new Error('Unsupported vector componentOrder: '+componentOrder);
      for(let i=0;i<ngrid;i++){const b=i*3;for(const [std,pos] of [['x',0],['y',1],['z',2]])out[b+pos]=values[b+ord.findIndex(x=>map[x]===pos)]}
      values=out;componentOrder='x y z';
    }
  }else if(fieldType==='tensor'){
    const ord=words(componentOrder||(srcComp===6?'xx yy zz yz xz xy':'xx xy xz yx yy yz zx zy zz'));
    const std9=['xx','xy','xz','yx','yy','yz','zx','zy','zz'];
    if(srcComp===9){
      if(ord.length!==9||new Set(ord).size!==9)throw new Error('Tensor componentOrder must list 9 entries');
      const out=new Float64Array(values.length);
      for(let x of ord)if(!std9.includes(x))throw new Error('Unsupported tensor componentOrder: '+componentOrder);
      for(let i=0;i<ngrid;i++){const b=i*9;for(let c=0;c<9;c++)out[b+c]=values[b+ord.indexOf(std9[c])]}
      values=out;componentOrder=std9.join(' ');
    }else{
      const std6=['xx','yy','zz','yz','xz','xy'];
      if(ord.length!==6||new Set(ord).size!==6)throw new Error('6-component tensor componentOrder must list 6 entries');
      for(let x of ord)if(!std6.includes(x))throw new Error('Unsupported 6-component tensor componentOrder: '+componentOrder);
      const out=new Float64Array(ngrid*9);
      for(let i=0;i<ngrid;i++){
        const b=i*6,o9=i*9,get=name=>values[b+ord.indexOf(name)],xx=get('xx'),yy=get('yy'),zz=get('zz'),yz=get('yz'),xz=get('xz'),xy=get('xy');
        out[o9]=xx;out[o9+1]=xy;out[o9+2]=xz;out[o9+3]=xy;out[o9+4]=yy;out[o9+5]=yz;out[o9+6]=xz;out[o9+7]=yz;out[o9+8]=zz;
      }
      values=out;comp=9;componentOrder=std9.join(' ');
    }
  }
  function matMul3(A,B){const C=[[0,0,0],[0,0,0],[0,0,0]];for(let r=0;r<3;r++)for(let c=0;c<3;c++)for(let q=0;q<3;q++)C[r][c]+=A[r][q]*B[q][c];return C}
  function matT(A){return [[A[0][0],A[1][0],A[2][0]],[A[0][1],A[1][1],A[2][1]],[A[0][2],A[1][2],A[2][2]]]}
  if(basis==='lattice'){
    const A=[[gridVectors[0][0],gridVectors[1][0],gridVectors[2][0]],[gridVectors[0][1],gridVectors[1][1],gridVectors[2][1]],[gridVectors[0][2],gridVectors[1][2],gridVectors[2][2]]];
    if(fieldType==='vector'){
      const out=new Float64Array(values.length);
      for(let i=0;i<ngrid;i++){const b=i*3,x=values[b],y=values[b+1],z=values[b+2];out[b]=A[0][0]*x+A[0][1]*y+A[0][2]*z;out[b+1]=A[1][0]*x+A[1][1]*y+A[1][2]*z;out[b+2]=A[2][0]*x+A[2][1]*y+A[2][2]*z}
      values=out;
    }else if(fieldType==='tensor'){
      const out=new Float64Array(values.length),AT=matT(A);
      for(let i=0;i<ngrid;i++){const b=i*9,T=[[values[b],values[b+1],values[b+2]],[values[b+3],values[b+4],values[b+5]],[values[b+6],values[b+7],values[b+8]]],C=matMul3(matMul3(A,T),AT);for(let r=0;r<3;r++)for(let c=0;c<3;c++)out[b+3*r+c]=C[r][c]}
      values=out;
    }
  }
  let minMagnitude=Infinity,maxMagnitude=-Infinity;
  for(let i=0;i<ngrid;i++){const b=i*comp;let m=0;if(fieldType==='scalar')m=Math.abs(values[b]||0);else{for(let c=0;c<comp;c++){const v=values[b+c]||0;m+=v*v}m=Math.sqrt(m)}if(m<minMagnitude)minMagnitude=m;if(m>maxMagnitude)maxMagnitude=m}
  if(!Number.isFinite(minMagnitude)){minMagnitude=0;maxMagnitude=0}
  return{kind:'fieldcube',name:meta.name||name,description:meta.description||'',fieldType,rank,shape:fieldType==='scalar'?[]:(fieldType==='vector'?[3]:[3,3]),components:comp,componentOrder,basis:'cartesian',originalBasis:basis,dataOrder:dataOrderInfo.label,coordinateUnit:meta.coordinateUnit||'angstrom',valueUnit:meta.valueUnit||'arb.',periodic:meta.periodic!==false,symmetry:meta.symmetry||'none',voigtConvention:meta.voigtConvention||'none',origin,gridVectors,cell:[mul(gridVectors[0],nx),mul(gridVectors[1],ny),mul(gridVectors[2],nz)],nx,ny,nz,values,atoms,minMagnitude,maxMagnitude,metadata:meta}
}
