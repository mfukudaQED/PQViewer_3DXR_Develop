// Existing polyhedron support planes and connectivity; no rendering or scene mutation.
export function createPolyhedraGeometry({v3add,v3cross,v3sub,v3len,v3scale,v3dot,v3norm,pqvPolyNetworkCenterShift,pqvPolyNetworkFindLigands,pqvPolyNetworkRelation,pqvPolyNetworkRelationWeight,pqvPolyNetworkTranslationRank,pqvPolyNetworkDimLabel}){
function pqvPolySupportFaces(points){
  const n=points.length,faces=[],seen=new Set();
  if(n<3)return faces;
  const center=points.reduce((s,p)=>v3add(s,p),[0,0,0]).map(x=>x/n),eps=1e-5;
  for(let i=0;i<n-2;i++)for(let j=i+1;j<n-1;j++)for(let k=j+1;k<n;k++){
    let normal=v3cross(v3sub(points[j],points[i]),v3sub(points[k],points[i]));
    const len=v3len(normal);if(len<eps)continue;normal=v3scale(normal,1/len);
    let pos=0,neg=0,coplanar=[];
    for(let m=0;m<n;m++){
      const d=v3dot(normal,v3sub(points[m],points[i]));
      if(d>eps)pos++;else if(d<-eps)neg++;else coplanar.push(m);
    }
    if(pos&&neg)continue;
    const key=coplanar.slice().sort((a,b)=>a-b).join('-');
    if(seen.has(key))continue;seen.add(key);
    let fc=[0,0,0];for(const idx of coplanar)fc=v3add(fc,points[idx]);fc=v3scale(fc,1/coplanar.length);
    if(v3dot(normal,v3sub(fc,center))<0)normal=v3scale(normal,-1);
    let u=v3sub(points[coplanar[0]],fc);if(v3len(u)<eps)u=[1,0,0];u=v3norm(u);
    let v=v3norm(v3cross(normal,u));
    const ordered=coplanar.map(idx=>{const q=v3sub(points[idx],fc);return{idx,ang:Math.atan2(v3dot(q,v),v3dot(q,u))}}).sort((a,b)=>a.ang-b.ang).map(x=>x.idx);
    if(ordered.length>=3)faces.push({indices:ordered,normal});
  }
  return faces;
}
function network(S,cfg,centers,ligands,base,search){
  const ranges=cfg.usePeriodic?[-1,0,1]:[0],raw=[],keys=new Map();
  function* allCenters(){
    for(let j=0;j<S.atoms.length;j++){
      const a=S.atoms[j];if(!a||!centers.has(a.symbol))continue;
      for(const ix of ranges)for(const iy of ranges)for(const iz of ranges){
        const shift=[ix,iy,iz];yield [j,{shift,offset:pqvPolyNetworkCenterShift(shift)}];
      }
    }
  }
  const cut=2*(Number(cfg.cutoff)||2.6)+1e-6;
  for(const p of base){
    for(const [j,{shift:t,offset}] of search?search.candidateCenters(p.center):allCenters()){
      if(j===p.centerAtomIndex&&t.every(v=>v===0))continue;
      const c2=v3add(S.atoms[j].position,offset);
      if(v3len(v3sub(c2,p.center))>cut)continue;
      const key=`${j}|${t.join(',')}`;
      if(!keys.has(key)){
        const ls=search?search.findLigands(j,t):pqvPolyNetworkFindLigands(j,t,cfg,ligands);
        keys.set(key,ls.length>=3?new Set(ls.map(x=>x.key)):null);
      }
      const set2=keys.get(key);if(!set2)continue;
      const shared=p.ligands.filter(x=>set2.has(x.key));
      const relation=pqvPolyNetworkRelation(shared);if(!relation)continue;
      raw.push({from:p.centerAtomIndex,to:j,toShift:t,fromCenter:p.center,toCenter:c2,relation,shared,weight:pqvPolyNetworkRelationWeight(relation)});
    }
  }
  const best=new Map();
  for(const e of raw){
    const k=`${e.from}|${e.to}|${e.toShift.join(',')}`,rk=`${e.to}|${e.from}|${e.toShift.map(x=>-x).join(',')}`;
    if(best.has(rk))continue;
    const old=best.get(k);if(!old||e.weight>old.weight)best.set(k,e);
  }
  const edges=Array.from(best.values()),degree=new Map(base.map(p=>[p.centerAtomIndex,0]));
  for(const e of edges){degree.set(e.from,(degree.get(e.from)||0)+1);degree.set(e.to,(degree.get(e.to)||0)+1);}
  const counts={corner:0,edge:0,face:0};for(const e of edges)counts[e.relation]++;
  const isolated=base.filter(p=>(degree.get(p.centerAtomIndex)||0)===0).map(p=>p.centerAtomIndex);
  const rank=pqvPolyNetworkTranslationRank(edges.map(e=>e.toShift).filter(t=>t.some(Boolean)));
  const result={base,edges,degree,counts,isolated,rank,dimLabel:pqvPolyNetworkDimLabel(rank,edges.length)};
  return result;
}
return {faces:pqvPolySupportFaces,network};
}
