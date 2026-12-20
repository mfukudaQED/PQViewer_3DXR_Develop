// SPDX-License-Identifier: MPL-2.0
import {prepareDensity,partitionDensity} from "./basin.js";
import {displaySurfaceMeshes} from "./smooth-surface.js";
self.onmessage=e=>{try{
 const {source,options,integration,display,displayPartition}=e.data;
 let result=displayPartition;
 if(!result){
  const s=prepareDensity(source,options);
  if(integration){const t=prepareDensity(integration,{...options,unit:options.integrationUnit});if(t.dimensions.some((n,i)=>n!==s.dimensions[i])||t.origin.some((x,i)=>Math.abs(x-s.origin[i])>1e-8)||t.grid.some((g,i)=>g.some((x,j)=>Math.abs(x-s.grid[i][j])>1e-8)))throw Error('Integration density must use the same physical grid');s.integration=t;}
  result=partitionDensity(s,options,p=>self.postMessage({progress:p}));
 }
 let mesh=[],surfaceError=null;
 try{mesh=displaySurfaceMeshes(result,display);}catch(err){surfaceError=err.message;}
 const buffers=displayPartition?[]:[result.labels.buffer];for(const m of mesh)buffers.push(m.positions.buffer,m.normals.buffer,m.scalars.buffer);
 self.postMessage({...(displayPartition?{}:{result}),mesh,surfaceError},buffers);
}catch(err){self.postMessage({error:err.message||String(err)});}};
