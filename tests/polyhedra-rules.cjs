const a=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const c={window:{}};vm.createContext(c);
vm.runInContext(fs.readFileSync(require("node:path").join(__dirname,"../site/viewer3d/preview/polyhedra-rules.js"),"utf8"),c);
const {defaults,checked,solve}=c.window.PQVPolyRules;
const cell=[[3,0,0],[1.1,2.4,0],[.4,.8,4.2]];
const p=f=>[0,1,2].map(i=>f.reduce((sum,x,k)=>sum+x*cell[k][i],0));
const atoms=[{symbol:"Al",position:p([.05,.5,.4])},{symbol:"O",position:p([.95,.5,.4])}];
const params={atoms,cell,origin:[0,0,0],hasCell:true,pbc:[true,false,false],keys:["al","o"]};
const rule={id:"a",center:"Al",ligand:"O",min:.29,max:.31,enabled:true,polyhedron:true};
const run=(params,extra={})=>solve(params,{...defaults(),rows:[rule],...extra});
const hits=run(params);
a.equal(hits.centers.length,1);a.equal(hits.centers[0].ligands.length,1);
a.equal(hits.centers[0].ligands[0].shift.join(),"-1,0,0");
a.ok(Math.abs(hits.centers[0].ligands[0].distance-.3)<1e-10);
a.equal(run(params,{outside:"inside"}).centers.length,0);
a.equal(run({...params,pbc:[false,true,false]}).centers.length,0);
a.equal(run({...params,pbc:[false,false,false],hasCell:false}).centers.length,0);
a.equal(run(params,{rows:[rule,{...rule,id:"b"}]}).centers[0].ligands.length,1);
a.equal(run(params,{rows:[{...rule,polyhedron:false}]}).links.length,1);
a.equal(run(params,{rows:[{...rule,polyhedron:false}]}).centers.length,0);
a.throws(()=>checked({...defaults(),rows:[{...rule,min:1}]}),/Invalid/);
a.throws(()=>run(params,{mode:"custom",bounds:[[-9999,9999],[-9999,9999],[-9999,9999]],rows:[{...rule,max:100}]}),/too large|Too many ligands/);
console.log("PASS: skew cell, axis-specific PBC, inside/completion, union, bond-only, validation, resource limit.");

const {parseVestaStyle,matchVestaStyle}=c.window.PQVPolyRules;
const fixture="\uFEFFSTYLE\r\nSBOND\r\n1 Xx O 0.10000 2.53721 0 1 1 0 1\r\n2 Yy O 0 1.9 0 1 0 0 1\r\n3 Zz O 0 3.17 0 2 1 0 1\r\n0 0 0 0\r\n";
const scanned=parseVestaStyle(fixture);
const selected=matchVestaStyle(scanned,["Xx","Yy","Zz","O"]);
a.equal(selected.rows.length,1);
a.equal(selected.rows[0].min,0.1);
a.equal(selected.rows[0].max,2.53721);
a.equal(selected.skipped,2);
a.equal(matchVestaStyle(scanned,["Xx"]).rows.length,0);
a.throws(()=>parseVestaStyle(fixture.replace("2.53721","2junk")),/Invalid distance/);
a.throws(()=>parseVestaStyle(fixture.replace("0 0 0 0","")),/Missing/);
a.throws(()=>parseVestaStyle("not a VESTA style"),/No SBOND/);
console.log("PASS: VESTA settings parse, exact distances, structure filtering, malformed input.");

const unit=[[7.8,0,0],[0,7.8,0],[0,0,7.8]], perovskite=[];
for(let x=0;x<2;x++)for(let y=0;y<2;y++)for(let z=0;z<2;z++)
 for(const [symbol,i,j,k] of [["Sr",0,0,0],["Ti",.5,.5,.5],["O",.5,.5,0],["O",.5,0,.5],["O",0,.5,.5]])
  perovskite.push({symbol,position:[(x+i)*3.9,(y+j)*3.9,(z+k)*3.9]});
const box={cell:unit,origin:[0,0,0],hasCell:true,pbc:[true,true,true],keys:[]};
const inferred=solve({...box,atoms:perovskite},defaults(),{automatic:true});
a.equal(inferred.centers.filter(x=>x.a.symbol==="Sr"&&x.ligands.length===12).length,27);
a.equal(inferred.centers.filter(x=>x.a.symbol==="Ti"&&x.ligands.length===6).length,8);
a.equal(inferred.centers.length,35);
const molecule=[{symbol:"C",position:[0,0,0]},...[ [1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1] ].map(p=>({symbol:"H",position:p.map(x=>x*.629)}))];
const one=solve({...box,atoms:molecule,hasCell:false,pbc:[false,false,false]},defaults(),{automatic:true});
a.equal(one.centers.length,1);
a.equal(one.centers[0].ligands.length,4);
a.equal(one.centers[0].ligands.every(x=>x.shift.join()==="0,0,0"),true);
a.equal(solve({...box,atoms:molecule.slice(0,4),hasCell:false,pbc:[false,false,false]},defaults(),{automatic:true}).centers.length,0);
console.log("PASS: automatic periodic SrTiO3, finite CH4 first shell, and incomplete shell.");
const primitive=perovskite.slice(0,5);
const small={...box,cell:[[3.9,0,0],[0,3.9,0],[0,0,3.9]],atoms:primitive,displayBounds:[[0,2],[0,2],[0,2]]};
const expanded=solve(small,defaults(),{automatic:true});
a.equal(expanded.centers.filter(x=>x.a.symbol==="Sr"&&x.ligands.length===12).length,27);
a.equal(expanded.centers.filter(x=>x.a.symbol==="Ti"&&x.ligands.length===6).length,8);
a.equal(solve(small,{...defaults(),mode:"unit"},{automatic:true}).centers.length,9);
const distorted=[{symbol:"Ti",position:[0,0,0]},...[[2,0,0],[-2,0,0],[0,2,0],[0,-2,0],[0,0,2.3],[0,0,-2.3]].map(position=>({symbol:"O",position}))];
const oct=solve({...box,atoms:distorted,hasCell:false,pbc:[false,false,false]},defaults(),{automatic:true});
a.equal(oct.centers.find(x=>x.a.symbol==="Ti").ligands.length,6);
console.log("PASS: displayed supercell bounds, explicit unit cell, distorted TiO6.");

const oldDisplay=defaults();delete oldDisplay.outsideAtoms;
a.equal(checked(oldDisplay).outsideAtoms,false);
a.equal(checked({...defaults(),outsideAtoms:true}).outsideAtoms,true);
a.throws(()=>checked({...defaults(),outsideAtoms:"yes"}),/Invalid/);
console.log("PASS: optional display-only ligand visibility with legacy rules.");

// The Ba-centered tetragonal cell contains five base atoms, not eight independent Ti sites.
const batioCell=[[3.9925,0,0],[0,3.9925,0],[0,0,4.0373]];
const batioAtoms=[["Ba",.5,.5,.5],["Ti",0,0,.9898],["O",0,0,.5216],["O",0,.5,.0132],["O",.5,0,.0132]]
 .map(([symbol,...f])=>({symbol,position:f.map((x,i)=>x*batioCell[i][i])}));
const batioRule={...defaults(),rows:[{id:"batio3-ti-o",center:"Ti",ligand:"O",min:.05,max:2.26,enabled:true,polyhedron:true}]};
for(const [n,expected] of [[1,8],[2,27]]){
 const displayBounds=batioCell.map((v,i)=>[-.10/v[i],n+.10/v[i]]);
 const result=solve({...box,cell:batioCell,atoms:batioAtoms,displayBounds},batioRule);
 a.equal(result.centers.length,expected);
 a.ok(result.centers.every(x=>x.a.symbol==="Ti"&&x.ligands.length===6));
}
console.log("PASS: BaTiO3 boundary centers and TiO6 coordination at 1x1x1 and 2x2x2.");
