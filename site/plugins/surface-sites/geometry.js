// Periodic adsorption sites, including self images and skew surface cells.
import {planarImages,planarMinimum} from "../../src/compute/lattice/supercell.js";
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const length=a=>Math.hypot(...a);
export function generateSiteGeometry({s,side,height,types,tol,n,as,cut,ads,surfaceWorkLimit},{frac,mod1,add,mul}){
  if(!Number.isFinite(cut)||cut<=0||!Number.isFinite(tol)||tol<=0)throw Error("Invalid site cutoff or tolerance");
  let sites=[],work=0;
  const spend=(count=1)=>{work+=count;if(work>surfaceWorkLimit)throw Error("Site search exceeds preview work capacity");};
  function addSite(type,p,rel){
    const f=frac(p,s.cell,s.origin);f[0]=mod1(f[0]);f[1]=mod1(f[1]);
    // Wrap only in-plane components. Adsorption height must not wrap through vacuum.
    const position=s.cell.reduce((a,v,i)=>add(a,mul(v,f[i])),s.origin.slice());
    if(sites.some(x=>{spend();return planarMinimum(position,x.positionCartesian,s.cell).length<tol;}))return;
    if(sites.length>=2000)throw Error("Site count exceeds preview capacity");
    sites.push({id:"site_"+(sites.length+1),type,surface:side,adsorbate:ads,positionCartesian:position,positionFractional:f,height,relatedAtomIndices:[...new Set(rel.map(x=>x.i))],relatedElements:rel.map(x=>x.symbol)});
  }
  const shift=mul(n,height);
  if(types.includes("top"))for(const a of as)addSite("top",add(a.position,shift),[a]);
  if(!types.includes("bridge")&&!types.includes("hollow3"))return sites;
  for(let i=0;i<as.length;i++){
    const a=as[i],neighbors=[];
    for(let j=i;j<as.length;j++){
      spend();
      const b=as[j],images=planarImages(a.position,b.position,s.cell,cut,surfaceWorkLimit-work);
      spend(images.length);
      for(const image of images){
        if(image.length<1e-8)continue;
        if(types.includes("bridge"))addSite("bridge",add(add(a.position,mul(image.v,.5)),shift),[a,b]);
        if(types.includes("hollow3"))neighbors.push({b,v:image.v});
      }
    }
    if(types.includes("hollow3"))for(let j=0;j<neighbors.length;j++)for(let k=j+1;k<neighbors.length;k++){
      spend();
      const v=neighbors[j].v,w=neighbors[k].v,d=length(sub(v,w));
      if(d<1e-8||d>cut+1e-10)continue;
      const cross=[v[1]*w[2]-v[2]*w[1],v[2]*w[0]-v[0]*w[2],v[0]*w[1]-v[1]*w[0]];
      if(length(cross)<1e-8*length(v)*length(w))continue;
      addSite("hollow3",add(add(a.position,mul(add(v,w),1/3)),shift),[a,neighbors[j].b,neighbors[k].b]);
    }
  }
  return sites;
}
