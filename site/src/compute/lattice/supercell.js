// Shared lattice geometry; row-vector cells, column fractional coordinates.
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const add=(a,b)=>a.map((x,i)=>x+b[i]);
const scale=(a,s)=>a.map(x=>x*s);
const sub=(a,b)=>add(a,scale(b,-1));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>Math.hypot(...a);
const wrap=x=>{const y=x-Math.floor(x);return y<1e-10||1-y<1e-10?0:y;};
const lin=(cell,f)=>cell.reduce((r,a,i)=>add(r,scale(a,f[i])),[0,0,0]);
function dual(cell){
  const d=dot(cell[0],cross(cell[1],cell[2]));
  if(!Number.isFinite(d)||Math.abs(d)<1e-12)throw Error("Singular lattice");
  return [cross(cell[1],cell[2]),cross(cell[2],cell[0]),cross(cell[0],cell[1])].map(v=>scale(v,1/d));
}
function adjugate(m){
  const [a,b,c]=m;
  return [cross(b,c),cross(c,a),cross(a,b)];
}
function exactMatrix(matrix){
  if(!Array.isArray(matrix)||matrix.length!==3||matrix.some(r=>!Array.isArray(r)||r.length!==3||!r.every(Number.isSafeInteger)))throw Error("Enter a 3 × 3 integer matrix");
  const m=matrix.map(r=>r.map(BigInt)),adj=adjugate(m),d=m[0][0]*adj[0][0]+m[0][1]*adj[0][1]+m[0][2]*adj[0][2];
  if(d===0n)throw Error("Singular integer matrix");
  return {adj,d};
}
export function determinant(matrix){return Number(exactMatrix(matrix).d);}
export function surfaceMatrix(m){
  return [[m[0][0],m[0][1],0],[m[1][0],m[1][1],0],[0,0,1]];
}
export function transformStructure({cell,origin,atoms},matrix,{maxAtoms=2000,planar=false}={}){
  if(!atoms.length)throw Error("No atoms are loaded");
  let m=matrix.map(r=>r.slice()),{adj,d}=exactMatrix(m);
  const size=d<0n?-d:d;
  if(size*BigInt(atoms.length)>BigInt(Math.floor(maxAtoms)))throw Error("Supercell exceeds atom capacity");
  // Keep a right-handed transformation without reflecting Cartesian positions.
  if(d<0n){[m[0],m[1]]=[m[1],m[0]];({adj,d}=exactMatrix(m));}
  if(planar&&(m[0][2]||m[1][2]||m[2][0]||m[2][1]||m[2][2]!==1))throw Error("Invalid planar matrix");
  const newCell=m.map(r=>lin(cell,r)),g=dual(cell),newG=dual(newCell);
  if(!newCell.flat().every(Number.isFinite))throw Error("Invalid transformed lattice");
  // Enumerate the finite quotient Z^3 / M^T Z^3 via exact residues.
  // Rows of adj are the numerator of M^{-T}; BFS visits exactly det M classes.
  const mod=x=>(x%d+d)%d,steps=[0,1,2].map(j=>adj.map(r=>mod(r[j])));
  const reps=[[0,0,0]],residues=[[0n,0n,0n]],seen=new Set(["0,0,0"]);
  for(let k=0;k<reps.length&&reps.length<Number(d);k++){
    for(let j=0;j<3;j++){
      const r=residues[k].map((x,i)=>mod(x+steps[j][i])),key=r.join(",");
      if(seen.has(key))continue;
      seen.add(key);residues.push(r);const t=reps[k].slice();t[j]++;reps.push(t);
    }
  }
  if(reps.length!==Number(d))throw Error("Incomplete lattice quotient");
  const out=[];
  for(const t of reps)for(const atom of atoms){
    const f=g.map(v=>dot(v,sub(atom.position,origin)));
    const p=lin(cell,add(f,t)),nf=newG.map(v=>dot(v,p));
    for(let j=0;j<(planar?2:3);j++)nf[j]=wrap(nf[j]);
    out.push({...atom,position:add(origin,lin(newCell,nf))});
  }
  return {cell:newCell,origin:origin.slice(),atoms:out,matrix:m,det:Number(d)};
}
function egcd(a,b){
  let x=1,y=0,u=0,v=1;
  while(b!==0){const q=Math.trunc(a/b);[a,b]=[b,a-q*b];[x,u]=[u,x-q*u];[y,v]=[v,y-q*v];}
  return a<0?[-a,-x,-y]:[a,x,y];
}
export function primitiveSurfaceBasis(cell,hkl){
  if(!hkl.every(Number.isSafeInteger)||!hkl.some(Boolean))throw Error("Invalid Miller index");
  let [h,k,l]=hkl;
  const common=egcd(egcd(h,k)[0],l)[0];h/=common;k/=common;l/=common;
  const [g,x,y]=egcd(h,k);
  let a=g?[k/g,-h/g,0]:[1,0,0],b=g?[-l*x,-l*y,g]:[0,1,0];
  let u=lin(cell,a),v=lin(cell,b);
  for(let i=0;i<100;i++){
    if(dot(v,v)<dot(u,u)*(1-1e-12)){[a,b]=[b,a];[u,v]=[v,u];}
    const mu=dot(u,v)/dot(u,u);
    if(Math.abs(mu)<=0.5+1e-12)break;
    const q=Math.round(mu);b=sub(b,scale(a,q));v=lin(cell,b);
    if(i===99)throw Error("Surface basis reduction failed");
  }
  const n=lin(dual(cell),[h,k,l]);
  if(dot(cross(u,v),n)<0){b=scale(b,-1);v=scale(v,-1);}
  return [u,v,a,b];
}
// One representative per rotation modulo the hexagonal point group (0–30°).
export function hexSurfaceSolutions(n){
  if(!Number.isSafeInteger(n)||n<1||n>2000)throw Error("Enter an integer N between 1 and 2000 (atom capacity)");
  const out=[];
  for(let q=0;3*q*q<=n;q++){
    const p=(Math.sqrt(4*n-3*q*q)-q)/2;
    if(Number.isInteger(p)&&p>=q&&p*p+p*q+q*q===n)out.push({p,q,angle:Math.atan2(Math.sqrt(3)*q,2*p+q)*180/Math.PI});
  }
  return out;
}
export function hexSurfaceCandidates(u,v,n,sign=1){
  const a=norm(u),b=norm(v),c=dot(u,v)/(a*b);
  if(!a||!b||!Number.isFinite(c)||Math.abs(a-b)>1e-4*Math.max(a,b)||Math.abs(Math.abs(c)-0.5)>1e-4)throw Error("Requires equal-length 60° or 120° surface basis");
  return hexSurfaceSolutions(n).map(({p,q,angle})=>{
    const key=String(p)+","+String(q);
    if(sign<0){p+=q;q=-q;}
    return {key,angle:sign<0?-angle:angle,matrix:c>0?[[p,q],[-q,p+q]]:[[p+q,q],[-q,p]]};
  });
}
export function surfacePreset(u,v,name,sign=1){
  const n={r3:3,r7:7,r13:13,r19:19}[name];
  if(!n)throw Error("Unknown surface preset");
  return hexSurfaceCandidates(u,v,n,sign)[0].matrix;
}
// Enumerate all planar periodic displacements inside a Cartesian cutoff.
export function planarImages(p,q,cell,cutoff,limit=4000000){
  const a=cell[0],b=cell[1],d=sub(q,p),aa=dot(a,a),bb=dot(b,b),ab=dot(a,b),g=aa*bb-ab*ab;
  if(!(g>0)||!Number.isFinite(cutoff)||cutoff<0)throw Error("Invalid planar distance");
  const ga=scale(sub(scale(a,bb),scale(b,ab)),1/g),gb=scale(sub(scale(b,aa),scale(a,ab)),1/g);
  const f=[dot(ga,d),dot(gb,d)],r=[cutoff*norm(ga),cutoff*norm(gb)];
  const lo=f.map((x,i)=>Math.ceil(-x-r[i]-1e-10)),hi=f.map((x,i)=>Math.floor(-x+r[i]+1e-10));
  if((hi[0]-lo[0]+1)*(hi[1]-lo[1]+1)>limit)throw Error("Planar image search exceeds capacity");
  const out=[];
  for(let i=lo[0];i<=hi[0];i++)for(let j=lo[1];j<=hi[1];j++){
    const v=add(d,add(scale(a,i),scale(b,j))),length=norm(v);
    if(length<=cutoff+1e-10)out.push({v,length,shift:[i,j]});
  }
  return out;
}
export function planarMinimum(p,q,cell){
  const a=cell[0],b=cell[1],d=sub(q,p),aa=dot(a,a),bb=dot(b,b),ab=dot(a,b),g=aa*bb-ab*ab;
  if(!(g>0))throw Error("Invalid planar lattice");
  const x=(bb*dot(a,d)-ab*dot(b,d))/g,y=(aa*dot(b,d)-ab*dot(a,d))/g;
  const v=sub(d,add(scale(a,Math.round(x)),scale(b,Math.round(y))));
  let best={v,length:norm(v)};
  for(const image of planarImages(p,q,cell,best.length))if(image.length<best.length)best=image;
  return best;
}
