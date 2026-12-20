import {gridGeometry} from "../../plot/spatial2d/grid.js";
import {contourSegments} from "../../plot/spatial2d/contours.js";
self.onmessage=({data:m})=>{try{
 const segments=contourSegments(gridGeometry(m.descriptor),m.values,m.mask,m.levels),packed=new Float64Array(segments.length*4);
 segments.forEach((s,i)=>packed.set([...s.a,...s.b],4*i));self.postMessage({key:m.key,packed},[packed.buffer]);
 }catch(e){self.postMessage({key:m.key,error:e.message});}};
