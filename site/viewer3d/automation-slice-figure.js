// SPDX-License-Identifier: MPL-2.0
import {defaultPlotSettings,spec} from "../plugins/spatial2d/index.js";
import {SpatialPlot2DBackend} from "../src/plot/spatial2d/renderer.js";
// Convert the legacy top-down raster to the existing SpatialPlot2D node order.
export async function renderSliceFigure(result,{width,height,colormapId,contours,rangeMode="auto"},alive){
  const {descriptor:d,arrays:a}=result,[w,h]=d.dimensions;
  if(width*height>2000000)throw Error("PNG dimensions outside budget");
  const values=new Float64Array(w*h),mask=new Uint8Array(w*h);
  for(let y=0;y<h;y++){const row=(h-1-y)*w;values.set(a.values.subarray(row,row+w),y*w);mask.set(a.mask.subarray(row,row+w),y*w);}
  const descriptor={...d,source:{...d.source,profile:"legacy-slice",rowOrder:"bottom-up"}};
  const target=document.createElement("div");
  target.style.cssText="position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none;width:"+width+"px;height:"+height+"px";
  document.body.append(target);
  let renderer;
  try{
    renderer=new SpatialPlot2DBackend(target);
    const settings={...defaultPlotSettings(),colormapId,contours,rangeMode};
    renderer.setSpec(spec({id:"automation-slice",revision:1},descriptor,settings),{descriptor,arrays:{values,mask}},1);
    const deadline=performance.now()+10000;
    while(!renderer.render()){
      if(!alive()||performance.now()>deadline)throw Error("Slice image cancelled or timed out");
      await new Promise(resolve=>setTimeout(resolve,16));
    }
    if(!alive())throw Error("Slice image cancelled");
    return await renderer.export("png",{width,height,revision:1});
  }finally{renderer?.dispose();target.remove();}
}
