// SPDX-License-Identifier: MPL-2.0
// Only public static assets are fetched, before the browser receives user data.
const origin="https://mfukudaqed.github.io";
const root3=origin+"/PQViewer_3DXR_Develop/",root2=origin+"/PQViewer_2Dmap_Develop/";
// Public Develop runtime asset allowlist (including the split UI modules).
const mapAssets=[
  "app.js",
  "assets/brand/pqviewer-jost-bold.woff",
  "assets/brand/pqviewer-logo.svg",
  "assets/fonts/X7n64b87HvSqjb_WIi2yDCRwoQ_k7367_DWg89XgHPyhRMw.woff2",
  "assets/fonts/X7n64b87HvSqjb_WIi2yDCRwoQ_k7367_DWg89XyHw.woff2",
  "assets/fonts/X7n64b87HvSqjb_WIi2yDCRwoQ_k7367_DWs89XgHPyhRMw.woff2",
  "assets/fonts/X7n64b87HvSqjb_WIi2yDCRwoQ_k7367_DWs89XyHw.woff2",
  "assets/fonts/X7n64b87HvSqjb_WIi2yDCRwoQ_k7367_DWu89U.woff2",
  "assets/fonts/X7n64b87HvSqjb_WIi2yDCRwoQ_k7367_DWu89XgHPyh.woff2",
  "assets/fonts/XRXV3I6Li01BKofIMeaBTMnFcQIG.woff2",
  "assets/fonts/XRXV3I6Li01BKofIMeaBXso.woff2",
  "assets/fonts/XRXV3I6Li01BKofINeaB.woff2",
  "assets/fonts/XRXV3I6Li01BKofINeaBTMnFcQ.woff2",
  "assets/fonts/XRXV3I6Li01BKofIO-aBTMnFcQIG.woff2",
  "assets/fonts/XRXV3I6Li01BKofIO-aBXso.woff2",
  "assets/fonts/XRXV3I6Li01BKofIOOaBTMnFcQIG.woff2",
  "assets/fonts/XRXV3I6Li01BKofIOOaBXso.woff2",
  "assets/fonts/XRXV3I6Li01BKofIOuaBTMnFcQIG.woff2",
  "assets/fonts/XRXV3I6Li01BKofIOuaBXso.woff2",
  "assets/local-chromium.css",
  "assets/local-ios.css",
  "assets/mathjax-config.js",
  "assets/mathjax/tex-svg.js",
  "assets/pdf/jspdf.umd.min.js",
  "assets/pdf/svg2pdf.umd.min.js",
  "index.html",
  "panel-control.html",
  "src/compute/slice/contour-worker.js",
  "src/plot/input.js",
  "src/plot/live-slice-link.js",
  "src/plot/pdf.js",
  "src/plot/spatial2d/color.js",
  "src/plot/spatial2d/contours.js",
  "src/plot/spatial2d/grid.js",
  "src/plot/spatial2d/palettes.js",
  "src/plot/spatial2d/renderer.js",
  "src/plot/spatial2d/settings.js",
  "src/plot/spatial2d/tile-backing.js",
  "src/plot/webmcp.js",
  "src/ui/animation-playback.css",
  "src/ui/animation-playback.js",
  "src/ui/appearance-panel.css",
  "src/ui/appearance-panel.js",
  "src/ui/axes-panel.css",
  "src/ui/axes-panel.js",
  "src/ui/color-map.css",
  "src/ui/color-map.js",
  "src/ui/colorbars-panel.css",
  "src/ui/colorbars-panel.js",
  "src/ui/command-expression.css",
  "src/ui/command-expression.js",
  "src/ui/contour-panel.css",
  "src/ui/contour-panel.js",
  "src/ui/dark-theme.css",
  "src/ui/export-config.css",
  "src/ui/export-config.js",
  "src/ui/file-data.css",
  "src/ui/file-data.js",
  "src/ui/framed-inspector.css",
  "src/ui/framed-inspector.js",
  "src/ui/glyph-panel.css",
  "src/ui/glyph-panel.js",
  "src/ui/grid-panel.css",
  "src/ui/grid-panel.js",
  "src/ui/marks-mouse.css",
  "src/ui/marks-mouse.js",
  "src/ui/navigator-shared.css",
  "src/ui/plot-manager.css",
  "src/ui/plot-manager.js",
  "src/ui/plugin-launcher.css",
  "src/ui/plugin-launcher.js",
  "src/ui/shell.css",
  "src/ui/shell.js",
  "src/ui/text-box.css",
  "src/ui/text-box.js",
  "src/ui/toolbar.css",
  "src/ui/toolbar.js",
  "src/ui/welcome.css",
  "src/ui/welcome.js",
  "style.css",
  "version.json"
];
const staticPath=/^[\w./ -]+\.(?:html|js|css|json|wasm|woff2?|png|svg|jpe?g)$/i;
const safePath=p=>typeof p==="string"&&staticPath.test(p)&&!p.split("/").some(x=>!x||x.startsWith("."));
export async function preparePagesArchive(context){
  const cache=new Map();let total=0;
  const fetchAsset=async url=>{
    const response=await context.request.get(url,{maxRedirects:0,timeout:30000});
    try{
      if(!response.ok())throw Error("Public static asset unavailable: "+new URL(url).pathname);
      const body=await response.body();
      total+=body.length;
      if(total>128*1024*1024)throw Error("Public static asset budget exceeded");
      const headers=response.headers(),type=headers["content-type"]||"application/octet-stream";
      cache.set(url,{status:200,contentType:type,body,headers:{"cache-control":"no-store"}});
      return body;
    }finally{await response.dispose();}
  };
  const manifest=JSON.parse((await fetchAsset(root3+"manifest.json")).toString("utf8"));
  if(!Array.isArray(manifest.files)||manifest.files.length>1000)throw Error("Invalid public manifest");
  const paths=manifest.files.map(f=>f.path).filter(safePath);
  if(!paths.includes("viewer3d/preview/index.html"))throw Error("Public manifest missing viewer");
  // No repository clone, no server, no subsequent network requests from page scripts.
  const urls=[...new Set([...paths.map(p=>root3+p),...mapAssets.map(p=>root2+p)])];
  for(let i=0;i<urls.length;i+=6)await Promise.all(urls.slice(i,i+6).map(fetchAsset));
  await context.route("**/*",route=>{
    const req=route.request(),asset=cache.get(req.url());
    if(req.method()==="GET"&&asset)return route.fulfill(asset);
    if(req.url().startsWith("blob:")||req.url().startsWith("data:"))return route.continue();
    return route.abort();
  });
  if(typeof context.routeWebSocket==="function")await context.routeWebSocket("**/*",socket=>socket.close());
}
