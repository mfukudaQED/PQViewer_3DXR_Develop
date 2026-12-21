const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {performance}=require('node:perf_hooks');
const html=fs.readFileSync(path.join(__dirname,'../site/viewer3d/preview/index.html'),'utf8');
const source=html.slice(html.indexOf('function automaticBondGrid('),html.indexOf('function boundsOfAtoms('));
assert(source.startsWith('function automaticBondGrid('));
const S={config:{bondFactor:1.2},deletedBonds:[],manualBonds:[]};
const opt={bondComplete:false};
const atomRadius=s=>({Si:1.11,O:.66,Na:1.66,C:.76,H:.31}[s]);
const baseBondKey=(i,j)=>i<j?i+'-'+j:j+'-'+i;
const v3sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const v3len=v=>Math.hypot(v[0],v[1],v[2]);
const sandbox={S,opt,atomRadius,v3sub,v3len,baseBondKey,pqcaPeriodicCompletionSettings:()=>opt};
vm.createContext(sandbox);
vm.runInContext(source,sandbox);
function reference(atoms){
  const bonds=[],seen=new Set(),f=S.config.bondFactor,deleted=new Set(S.deletedBonds||[]);
  function add(i,j){const dk=i<j?i+'-'+j:j+'-'+i;if(seen.has(dk))return;seen.add(dk);bonds.push([i,j]);}
  for(let i=0;i<atoms.length;i++)for(let j=i+1;j<atoms.length;j++){
    const baseKey=baseBondKey(atoms[i].baseIndex,atoms[j].baseIndex);if(deleted.has(baseKey))continue;
    if(!opt.bondComplete&&(atoms[i].displayOnlyPeriodic||atoms[j].displayOnlyPeriodic))continue;
    const d=v3len(v3sub(atoms[i].position,atoms[j].position)),cut=f*(atomRadius(atoms[i].symbol)+atomRadius(atoms[j].symbol));
    if(d>.25&&d<cut)add(i,j);
  }
  for(const [bi,bj] of S.manualBonds||[])for(let i=0;i<atoms.length;i++){
    if(atoms[i].baseIndex!==bi)continue;
    for(let j=0;j<atoms.length;j++){
      if(i===j||atoms[j].baseIndex!==bj)continue;
      if(atoms[i].repKey===atoms[j].repKey)add(Math.min(i,j),Math.max(i,j));
    }
  }
  return bonds;
}
const legacyBuild=vm.runInContext('('+reference.toString()+')',sandbox);
const atom=(position,baseIndex,symbol='Si',repKey='0,0,0',displayOnlyPeriodic=false)=>({position,baseIndex,symbol,repKey,displayOnlyPeriodic,customRadius:70});
const encoded=JSON.stringify;
function check(name,atoms,gridExpected=true){
  const grid=sandbox.automaticBondGrid(atoms,atoms.map(a=>atomRadius(a.symbol)),S.config.bondFactor);
  assert.equal(!!grid,gridExpected,name+' grid path');
  const got=sandbox.buildBonds(atoms),expected=legacyBuild(atoms);
  assert.equal(encoded(got),encoded(expected),name);
  console.log(name+': '+got.length+' pairs, same membership and order');
  return got;
}
const pad=Array.from({length:100},(_,i)=>atom([99+i*5,99,99],10+i));
const b=.25,cut=1.2*(1.11+1.11);
const edge=[atom([0,0,0],0),atom([b,0,0],1),atom([b+1e-9,0,0],2),atom([cut,0,0],3),atom([cut-1e-9,0,0],4),atom([-1e-9,0,0],5)];
const expectedSet=new Set(check('Strict distance edges and negative bins',edge.concat(pad)).map(x=>x.join(',')));
assert(!expectedSet.has('0,1'));assert(expectedSet.has('0,2'));assert(!expectedSet.has('0,3'));assert(expectedSet.has('0,4'));
check('Small scene',edge,false);
check('Coordinate fallback',edge.concat(pad).map(a=>({...a,position:a.position.map(v=>v+1e10)})),false);
let state=7919;
const rnd=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
const elements=['Si','O','Na','C','H'];
const basis=Array.from({length:52},(_,i)=>[rnd()*7,rnd()*7,rnd()*7,elements[i%elements.length]]);
const skew=[];
for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=0;z<=1;z++)for(const [i,[a,b,c,s]] of basis.entries()){
  skew.push(atom([a+7*x+2.1*y+.2*z,b+6.8*y+.8*z,c+6.6*z],i,s,[x,y,z].join(','),x===-1));
}
S.deletedBonds=['0-1','0-4','5-9'];S.manualBonds=[[1,0],[0,1],[2,3],[15,30]];
check('Skew replicas, margins, manual and deleted',skew);
opt.bondComplete=true;
check('Skew replicas with Bond complete enabled',skew);
opt.bondComplete=false;S.deletedBonds=[];S.manualBonds=[];
const sample=n=>Array.from({length:n},(_,i)=>atom([2.1*(i%25),2.1*(Math.floor(i/25)%20),2.1*Math.floor(i/500)],i,'Si'));
check('2,240 display atoms',sample(2240));
if(process.argv.includes('--bench')){
  const atoms=sample(10000), grid=sandbox.automaticBondGrid(atoms,atoms.map(a=>atomRadius(a.symbol)),S.config.bondFactor);
  let checks=0;for(let i=0;i<atoms.length;i++)for(const ids of grid[i].near)for(const j of ids)if(j>i)checks++;
  const measure=fn=>{const times=[];let value;for(let i=0;i<3;i++){const t=performance.now();value=fn(atoms);times.push(performance.now()-t);}return {ms:times.sort((a,b)=>a-b)[1],value};};
  sandbox.buildBonds(sample(300));legacyBuild(sample(300));
  const old=measure(legacyBuild),current=measure(sandbox.buildBonds);
  assert.equal(encoded(current.value),encoded(old.value));
  console.log(JSON.stringify({atoms:atoms.length,bonds:current.value.length,oldChecks:atoms.length*(atoms.length-1)/2,gridChecks:checks,oldMs:old.ms,newMs:current.ms}));
}
