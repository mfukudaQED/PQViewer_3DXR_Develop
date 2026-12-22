import {gridInverse,makePlane,sample,projectAtoms,LEGACY_SLICE_PROFILE} from "./sampling.js";
import {scalarValue,glyph} from "./glyphs.js";
import {createLegacyContourGrid,streamLegacyContours,legacyContourSettings} from "../../plot/spatial2d/contours.js";
import {legacyGlyphBounds,intersectsLegacyTile,expandLegacyTile,validateLegacyTileStyle,validateLegacyTileRegion,legacyTilePlan,legacyTileAt,LEGACY_TILE_BUDGET,LEGACY_TILE_PATH_LIMIT} from "../../plot/spatial2d/tile-backing.js";
// Shared raster geometry and row kernel; a bounded row sink can consume the
// same samples without allocating a complete Field2D or changing evaluation order.
export function sliceRasterPlan(s,request){
 const {quality,plane:definition}=request,legacy=s.profile===LEGACY_SLICE_PROFILE;
 const plane=makePlane(s,definition),[a,b,c,d]=plane.extent,du=b-a,dv=d-c;
 const max=legacy?(request.maxPx??(quality==="preview"?96:512)):(quality==="preview"?96:512);
 if(!Number.isInteger(max)||max<2||max>8192)throw Error("Invalid raster size");
 const minSide=legacy?(quality==="preview"?16:96):2;
 const aspect=du/dv,w=legacy?(aspect>=1?max:Math.max(minSide,Math.round(max*aspect))):Math.max(minSide,Math.round(max*du/Math.max(du,dv))),h=legacy?(aspect>=1?Math.max(minSide,Math.round(max/aspect)):max):Math.max(minSide,Math.round(max*dv/Math.max(du,dv))),dx=du/(w-1),dy=dv/(h-1);
 if(legacy&&max<32)throw Error("Invalid legacy raster size");
 return {plane,a,b,c,d,du,dv,w,h,dx,dy,legacy};
}
export async function sampleSliceRows(s,request,plan,{cancel=()=>false,yieldTask=()=>Promise.resolve(),sink,rowCount=8,region=null}={}){
 const {plane,a,c,d,du,dv,w,h,dx,dy,legacy}=plan;
 if(!Number.isSafeInteger(rowCount)||rowCount<1||rowCount>8||typeof sink!=="function")throw Error("Invalid Slice row sink");
 const world=(i,j)=>legacy?plane.world(a+i/(w-1)*du,d-(h-1-j)/(h-1)*dv):plane.world(a+i*dx,c+j*dy);
 const field=request.linked?{...s,profile:undefined}:s,physicalPlane=request.linked?{...plane,profile:undefined}:plane;
 const inv=gridInverse(field),method=request.interpolation||"trilinear",component=request.component??"magnitude";
 const r=region||{x:0,y:0,w,h};validateLegacyTileRegion(r,w,h);
 let min=Infinity,maxValue=-Infinity,count=0,rawMin=Infinity,rawMax=-Infinity;
 for(let j0=r.y;j0<r.y+r.h;j0+=rowCount){
  await yieldTask();if(cancel())throw Error("Canceled");
  const rows=Math.min(rowCount,r.y+r.h-j0),values=new Float64Array(r.w*rows),mask=new Uint8Array(r.w*rows);
  for(let j=j0;j<j0+rows;j++)for(let i=r.x;i<r.x+r.w;i++){
   const k=(j-j0)*r.w+i-r.x,T=sample(field,inv,world(i,j),method),raw=T?scalarValue(field,T,physicalPlane,component):NaN,v=legacy&&!request.linked?Math.fround(raw):raw;
   values[k]=v;if(Number.isFinite(v)){mask[k]=1;min=Math.min(min,v);maxValue=Math.max(maxValue,v);rawMin=Math.min(rawMin,raw);rawMax=Math.max(rawMax,raw);count++;}
  }
  await sink({row:j0,rows,values,mask,...(region?{x:r.x}:{})});if(cancel())throw Error("Canceled");
 }
 return {min,maxValue,count,rawMin,rawMax};
}
// The monolithic and streamed result paths use the same glyph evaluation.
export async function sampleSliceGlyphs(s,request,plan,overlay,{cancel=()=>false,yieldTask=()=>Promise.resolve(),sink,maxGlyphs=Infinity,anchorRegion=null}={}){
 const {quality,glyphDensity=15,periodicImages=false,glyphComponent="magnitude"}=request;
 const {plane,a,b,c,d,du,dv,w,h,legacy}=plan;
 const inv=gridInverse(s);
 let rejectedGlyphs=0,count=0,min=Infinity,max=-Infinity,batch=[];
 const gs=overlay||s,field=request.linked?{...gs,profile:undefined}:gs,physicalPlane=request.linked?{...plane,profile:undefined}:plane,ginv=request.linked?gridInverse(field):gs===s?inv:gridInverse(gs);
 if(legacy&&(gs.profile!==LEGACY_SLICE_PROFILE||periodicImages))throw Error("Invalid legacy overlay or periodic request");
 if(!Number.isInteger(glyphDensity)||glyphDensity<2||glyphDensity>40)throw Error("Invalid glyph density");
 if(request.overlayId&&(!overlay||overlay.id!==request.overlayId||overlay.revision!==request.overlayRevision))throw Error("Stale overlay revision");
 const stride=legacy?(request.glyphStride??8):1;
 if(legacy&&(!Number.isInteger(stride)||stride<1))throw Error("Invalid legacy glyph stride");
 const nx=legacy?Math.floor((w-1)/stride):glyphDensity,ny=legacy?Math.floor((h-1)/stride):glyphDensity;
 if(legacy&&overlay&&quality==="full"&&request.showGlyphs!==false&&nx*ny>maxGlyphs)throw Error("Glyph result budget exceeded");
 if(anchorRegion&&!legacy)throw Error("Legacy glyph tile required");
 if(anchorRegion)validateLegacyTileRegion(anchorRegion,w,h);
 const ix0=anchorRegion?Math.max(0,Math.ceil(anchorRegion.x/stride)-1):0,ix1=anchorRegion?Math.min(nx,Math.floor((anchorRegion.x+anchorRegion.w)/stride)):nx;
 const iy0=anchorRegion?Math.max(0,Math.ceil(anchorRegion.y/stride)-1):0,iy1=anchorRegion?Math.min(ny,Math.floor((anchorRegion.y+anchorRegion.h)/stride)):ny;
 const flush=async()=>{if(batch.length){const rows=batch;batch=[];await sink(rows);if(cancel())throw Error("Canceled");}};
 if(gs.components>1&&(!legacy||quality==="full"&&request.showGlyphs!==false))for(let j=iy0;j<iy1;j++){
  if(legacy&&(j-iy0)%8===0){await yieldTask();if(cancel())throw Error("Canceled");}
  for(let i=ix0;i<ix1;i++){
  const u=legacy?a+(i+1)*stride/(w-1)*du:a+(i+.5)*du/glyphDensity,v=legacy?d-(j+1)*stride/(h-1)*dv:c+(j+.5)*dv/glyphDensity,T=sample(field,ginv,plane.world(u,v),request.linked&&glyphComponent==="eig3max"?"trilinear":"nearest");if(!T)continue;const g=glyph(field,T,physicalPlane,u,v,glyphComponent);if(g){if(legacy){g.pixelX=(i+1)*stride;g.pixelY=(j+1)*stride;}g.colorValue=scalarValue(field,T,physicalPlane,glyphComponent);if(g.kind==="vector"){g.cartesian=g.cartesian??T;g.direction=plane.direction(g.x,g.y);}else{g.d1=plane.direction(...g.v1);g.d2=plane.direction(...g.v2);}min=Math.min(min,g.colorValue);max=Math.max(max,g.colorValue);count++;batch.push(g);if(batch.length===128)await flush();}else rejectedGlyphs++;
 }}
 await flush();return {gs,rejectedGlyphs,count,range:Number.isFinite(min)&&max>min?[min,max]:[0,1]};
}
export async function buildSlice(s,request,{cancel=()=>false,yieldTask=()=>Promise.resolve(),overlay=null}={}){
 const {sourceId,sourceRevision,requestId,quality,plane:definition,component="magnitude",atomTolerance=.75,glyphDensity=15,periodicImages=false,glyphComponent="magnitude"}=request;
 if(sourceId!==s.id||sourceRevision!==s.revision)throw Error("Stale source revision");
 if(!["preview","full"].includes(quality))throw Error("Invalid quality");
 const legacy=s.profile===LEGACY_SLICE_PROFILE;
 if(legacy!==(request.profile===LEGACY_SLICE_PROFILE))throw Error("Slice profile mismatch");
 const plan=sliceRasterPlan(s,request),{plane,a,b,c,d,du,dv,w,h,dx,dy}=plan;
 if(legacy&&w*h*9>64*1024*1024)throw Error("Slice result byte budget exceeded");
 const values=new Float64Array(w*h),mask=new Uint8Array(w*h),inv=gridInverse(s),method=request.interpolation||"trilinear";
 const mapSource=request.linked&&request.mapFromOverlay?overlay:s;
 if(!mapSource)throw Error("Linked map source unavailable");
 if(request.linked&&[s,mapSource,overlay].filter(Boolean).some(f=>f.dimensions.some(n=>n<2)))throw Error("Linked Slice requires at least two nodes per axis");
 const {min,maxValue,count,rawMin,rawMax}=await sampleSliceRows(mapSource,request,plan,{cancel,yieldTask,sink:tile=>{values.set(tile.values,tile.row*w);mask.set(tile.mask,tile.row*w);}});
 const glyphs=[];
 const {gs,rejectedGlyphs}=await sampleSliceGlyphs(s,request,plan,overlay,{cancel,yieldTask,maxGlyphs:20000,sink:rows=>{for(const g of rows)glyphs.push(g);}});
 const atoms=projectAtoms(s,plane,atomTolerance,periodicImages),planeMeta={origin:plane.origin,normal:plane.normal,basisU:plane.basisU,basisV:plane.basisV,extent:plane.extent,displayU:plane.displayU,displayV:plane.displayV};
 const unit=mapSource.fieldType==="tensor"&&component==="det"&&(!request.linked||mapSource.unit!=="unknown")?"("+mapSource.unit+")²":mapSource.unit;
 return {descriptor:{kind:"Field2D",dimensions:[w,h],coordinates:{origin:[a,c],stepU:[dx,0],stepV:[0,dy],unit:plane.coordinateMode==="physical"?"Å":plane.coordinateMode==="grid"?"grid":"fractional",sampling:"nodes",plane:planeMeta},quantity:mapSource.name+" · "+mapSource.fieldType+(mapSource.components>1?" "+component:""),unit,components:[{kind:"scalar"}],layout:"x-fastest",statistics:{min:count?min:null,max:count?maxValue:null,validCount:count,invalidCount:w*h-count},source:{...request,plane:planeMeta,planeDefinition:definition,extent:[a,b,c,d],resolution:{width:w,height:h},coordinateMode:plane.coordinateMode,boundaryMode:"mask",interpolation:method,...(legacy?{legacyRange:count?[rawMin,rawMax]:[0,1]}:{}),...(request.linked?{rowOrder:"bottom-up",mapSourceId:mapSource.id,mapSourceRevision:mapSource.revision,sourceThinned:s.thinned,overlayThinned:!!overlay?.thinned,sourceStride:s.sliceStride,overlayStride:overlay?.sliceStride??1}:{})},provenance:mapSource.provenance,atoms,glyphs,rejectedGlyphs,glyphUnit:gs.fieldType==="tensor"&&glyphComponent==="det"?"("+gs.unit+")²":gs.unit,glyphSource:{id:gs.id,revision:gs.revision,name:gs.name,component:glyphComponent,provenance:gs.provenance}},arrays:{values,mask}};
}


// Bounded numerical stream. The same row/glyph kernels are used in both passes:
// first determine global color ranges, then emit exact samples in order.
// Only contour-stride nodes and a three-row halo survive the raster pass.
export async function streamLegacySlice(s,request,settings,{cancel=()=>false,yieldTask=()=>Promise.resolve(),overlay=null,sink}={}){
 if(typeof sink!=="function"||s.profile!==LEGACY_SLICE_PROFILE||request.profile!==LEGACY_SLICE_PROFILE||s.id!==request.sourceId||s.revision!==request.sourceRevision||s.selectionRevision!==request.selectionRevision||!["preview","full"].includes(request.quality)||request.periodicImages)throw Error("Invalid legacy stream request");
 if(request.overlayId&&(!overlay||overlay.id!==request.overlayId||overlay.revision!==request.overlayRevision||overlay.components===1))throw Error("Invalid legacy stream overlay");
 const plan=sliceRasterPlan(s,request),{w,h}=plan;
 const emit=async packet=>{if(cancel())throw Error("Canceled");await sink(packet);if(cancel())throw Error("Canceled");};
 const stats=await sampleSliceRows(s,request,plan,{cancel,yieldTask,sink:()=>{}});
 const range=stats.count?[stats.rawMin,stats.rawMax]:[0,1];
 const glyphStats=await sampleSliceGlyphs(s,request,plan,overlay,{cancel,yieldTask,sink:()=>{}});
 const contours=request.quality==="full"&&settings?.contours?legacyContourSettings(range,settings):null;
 const grid=contours&&contours.range[1]>contours.range[0]?createLegacyContourGrid(w,h,contours.range):null;
 await emit({kind:"header",dimensions:[w,h],request:structuredClone(request),range,validCount:stats.count,glyphRange:glyphStats.range,glyphCount:glyphStats.count,contours});
 const emitted=await sampleSliceRows(s,request,plan,{cancel,yieldTask,sink:async tile=>{
  grid?.append(tile);
  // Legacy samples have already been rounded to Float32. Encode NaN for
  // masked points and avoid transferring a redundant Float64+mask pair.
  const values=new Float32Array(tile.values.length);
  for(let i=0;i<values.length;i++)values[i]=tile.mask[i]?tile.values[i]:NaN;
  await emit({kind:"raster",row:tile.row,rows:tile.rows,values});
 }});
 if(emitted.count!==stats.count||!Object.is(emitted.rawMin,stats.rawMin)||!Object.is(emitted.rawMax,stats.rawMax))throw Error("Inconsistent raster stream");
 let contourCount=0;
 if(contours){
  if(grid)contourCount=await streamLegacyContours(grid.finish(),contours.levels,{sink:emit,cancel,yieldTask});
  else for(let i=0;i<contours.levels.length;i++)await emit({kind:"contourLevelEnd",levelIndex:i});
 }
 const drawn=await sampleSliceGlyphs(s,request,plan,overlay,{cancel,yieldTask,sink:rows=>emit({kind:"glyph",rows})});
 if(drawn.count!==glyphStats.count||drawn.rejectedGlyphs!==glyphStats.rejectedGlyphs||JSON.stringify(drawn.range)!==JSON.stringify(glyphStats.range))throw Error("Inconsistent glyph stream");
 await emit({kind:"complete",validCount:stats.count,contourCount,glyphCount:drawn.count});
}


// A tile candidate uses the same committed source and the same scientific
// kernels. Range and stride grid are global; only bounded local paint commands
// and raster regions are emitted. Tile overlap is limited to the sampling halo.
export async function streamLegacyTiles(s,request,settings,options,{cancel=()=>false,yieldTask=()=>Promise.resolve(),overlay=null,sink}={}){
 if(typeof sink!=="function"||s.profile!==LEGACY_SLICE_PROFILE||request.profile!==LEGACY_SLICE_PROFILE||s.id!==request.sourceId||s.revision!==request.sourceRevision||s.selectionRevision!==request.selectionRevision||!["preview","full"].includes(request.quality)||request.periodicImages)throw Error("Invalid legacy tile request");
 if(request.overlayId&&(!overlay||overlay.id!==request.overlayId||overlay.revision!==request.overlayRevision||overlay.components===1))throw Error("Invalid legacy tile overlay");
 if(!options||Object.keys(options).some(k=>!["region","style","coreLimit"].includes(k)))throw Error("Invalid legacy tile options");
 const style=validateLegacyTileStyle(options.style),plan=sliceRasterPlan(s,request),{w,h}=plan,definition=request.plane;
 const contoursEnabled=request.quality==="full"&&settings?.contours;
 const grid=contoursEnabled?createLegacyContourGrid(w,h):null;
 const emit=async packet=>{if(cancel())throw Error("Canceled");await sink(packet);if(cancel())throw Error("Canceled");};
 const stats=await sampleSliceRows(s,request,plan,{cancel,yieldTask,sink:tile=>grid?.append(tile)});
 const range=stats.count?[stats.rawMin,stats.rawMax]:[0,1],contours=contoursEnabled?legacyContourSettings(range,settings):null,contourGrid=grid?.finish(contours.range);
 let reach=0;
 const glyphStats=await sampleSliceGlyphs(s,request,plan,overlay,{cancel,yieldTask,sink:rows=>{
  for(const g of rows){const b=legacyGlyphBounds(g,definition,style);reach=Math.max(reach,Math.abs(b[0]-g.pixelX),Math.abs(b[2]-g.pixelX),Math.abs(b[1]-g.pixelY),Math.abs(b[3]-g.pixelY));}
 }});
 const tiles=legacyTilePlan(w,h,{region:options.region,style,coreLimit:options.coreLimit,levels:contours?.levels.length||0,glyphStride:request.glyphStride??8,glyphReach:reach,glyphs:glyphStats.count>0});
 await emit({kind:"tileHeader",request:structuredClone(request),dimensions:[w,h],range,validCount:stats.count,glyphRange:glyphStats.range,glyphCount:glyphStats.count,contours,plan:tiles,glyphReach:reach});
 let coreSamples=0,coreValid=0;
 for(let index=0;index<tiles.count;index++){
  const {core,paint}=legacyTileAt(tiles,index);let bytes=0,levelSegments=0,contourCount=0,glyphCount=0;
  const geometry=async packet=>{
   const n=packet.kind==="contour"?packet.values.length/4:0;
   levelSegments+=n;contourCount+=n;glyphCount+=packet.rows?.length||0;
   bytes+=(packet.values?.byteLength||0)+(packet.rows?.length||0)*80+128;
   if(bytes>LEGACY_TILE_BUDGET||levelSegments>LEGACY_TILE_PATH_LIMIT)throw Error("Legacy tile actual geometry exceeds budget");
   await emit({...packet,index});
   if(packet.kind==="contourLevelEnd")levelSegments=0;
  };
  await emit({kind:"tileStart",index,core,paint});
  await sampleSliceRows(s,request,plan,{cancel,yieldTask,region:{x:paint.x,y:h-paint.y-paint.h,w:paint.w,h:paint.h},sink:async t=>{
   const values=new Float32Array(t.values.length);
   for(let j=0;j<t.rows;j++)for(let i=0;i<paint.w;i++){
    const k=j*paint.w+i,x=paint.x+i,y=h-1-t.row-j;
    values[k]=t.mask[k]?t.values[k]:NaN;
    if(x>=core.x&&x<core.x+core.w&&y>=core.y&&y<core.y+core.h){coreSamples++;coreValid+=t.mask[k];}
   }
   await emit({kind:"tileRaster",index,row:t.row,x:t.x,rows:t.rows,values});
  }});
  if(contours)await streamLegacyContours(contourGrid,contours.levels,{cancel,yieldTask,region:paint,pad:tiles.contourPad,sink:geometry});
  if(glyphStats.count)await sampleSliceGlyphs(s,request,plan,overlay,{cancel,yieldTask,anchorRegion:expandLegacyTile(paint,reach,w,h),sink:rows=>{
   const local=rows.filter(g=>intersectsLegacyTile(legacyGlyphBounds(g,definition,style),paint));
   if(local.length)return geometry({kind:"glyph",rows:local});
  }});
  await emit({kind:"tileEnd",index,geometryBytes:bytes,contourCount,glyphCount});
 }
 if(coreSamples!==tiles.region.w*tiles.region.h)throw Error("Incomplete tile sample coverage");
 await emit({kind:"tileComplete",count:tiles.count,coreSamples,coreValid});
}