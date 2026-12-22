// SPDX-License-Identifier: MPL-2.0
import {readFile,realpath,stat} from "node:fs/promises";
import {createServer} from "node:http";
import {resolve,dirname,extname,sep} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const allowed=/^(?:viewer3d\/(?:preview\/|legacy\/|[\w-]+\.js$)|src\/|plugins\/|plot2d\/)/;
const types={".svg":"image/svg+xml",".jpg":"image/jpeg",".jpeg":"image/jpeg",".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css",".json":"application/json",".wasm":"application/wasm",".png":"image/png",".woff2":"font/woff2",".woff":"font/woff"};
export async function openAutomationBrowser({onPage=null,beforeNavigate=null,trustedPlugins=[],pagesDevelop=false,linked=false}={}){
  const packagePath=process.env.PQVIEWER_PLAYWRIGHT;
  const {chromium}=await import(packagePath?pathToFileURL(resolve(packagePath)).href:"playwright");
  const server=pagesDevelop?null:createServer(async(req,res)=>{
    try{
      let rel=decodeURIComponent(new URL(req.url,"http://localhost").pathname).slice(1);
      let serveRoot=root;
      if(linked&&rel.startsWith("PQViewer_2Dmap/")){serveRoot=resolve(root,"../PQViewer_2Dmap");rel=rel.slice("PQViewer_2Dmap/".length);if(!/^(?:index\.html$|app\.js$|style\.css$|panel-control\.html$|src\/|assets\/)/.test(rel))throw Error("Not found");}
      else if(!allowed.test(rel))throw Error("Not found");
      if(req.method!=="GET"||rel.split("/").some(x=>!x||x.startsWith("."))||!Object.hasOwn(types,extname(rel)))throw Error("Not found");
      const file=await realpath(resolve(serveRoot,rel));
      if(!file.startsWith(serveRoot+sep)||file!==resolve(serveRoot,rel))throw Error("Not found");
      const data=await readFile(file);
      res.writeHead(200,{"Content-Type":types[extname(rel)],"Cache-Control":"no-store"}).end(data);
    }catch{res.writeHead(404).end();}
  });
  if(server)await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
  let browser;
  const close=async()=>{try{await browser?.close();}finally{if(server)await new Promise(resolve=>server.close(resolve));}};
  try{
    const base=pagesDevelop?"https://mfukudaqed.github.io/":"http://127.0.0.1:"+server.address().port+"/";
    if(pagesDevelop&&trustedPlugins.length)throw Error("Plugins are not allowed in Pages mode");
    browser=await chromium.launch({headless:true,...(process.env.PQVIEWER_CHROMIUM?{executablePath:process.env.PQVIEWER_CHROMIUM}:{}),args:["--disable-background-networking","--use-angle=swiftshader","--enable-webgl"]});
    const context=await browser.newContext({serviceWorkers:"block",...(linked||pagesDevelop?{viewport:{width:1920,height:1200}}:{})});
    if(pagesDevelop){
      const {preparePagesArchive}=await import("./automation-pages.js");
      await preparePagesArchive(context);
    }else await context.route("**/*",route=>{const url=route.request().url();return url.startsWith(base)||url.startsWith("data:")||url.startsWith("blob:")?route.continue():route.abort();});
    const page=await context.newPage();
    if(beforeNavigate)await beforeNavigate(page);
    await page.goto(base+(pagesDevelop?"PQViewer_3DXR_Develop/":"")+"viewer3d/preview/index.html");
    await page.waitForFunction(()=>!!window.PQViewerAutomation&&!!window.pqcaUserPluginsReady,null,{timeout:20000});
    if(linked||pagesDevelop)await page.waitForFunction(()=>!!window.PQViewerExchange,null,{timeout:15000});
    const pluginStorageReady=await page.evaluate(()=>window.pqcaUserPluginsReady);
    if(trustedPlugins.length){
      if(!pluginStorageReady)throw Error("Plugin storage unavailable");
      await page.locator("#pqcaPluginsPanelToggle").click();
      for(const name of trustedPlugins){
        const file=resolve(name),info=await stat(file);
        if(!info.isFile()||info.size>20*1024*1024)throw Error("Invalid local plugin ZIP");
        const old=await page.locator("[data-pqv-plugin]").evaluateAll(es=>es.map(e=>e.dataset.pqvPlugin));
        const accept=async d=>{if(d.type()==="confirm"&&d.message().startsWith("Install trusted local plugin?"))await d.accept();else await d.dismiss();};
        page.on("dialog",accept);
        try{
          const chooser=page.waitForEvent("filechooser");await page.locator("[data-pqv-user-action=install]").click();await (await chooser).setFiles(file);
          const id=await page.waitForFunction(old=>[...document.querySelectorAll("[data-pqv-plugin]")].map(e=>e.dataset.pqvPlugin).find(k=>!old.includes(k)),old,{timeout:10000}).then(h=>h.jsonValue());
          await page.locator('[data-pqv-plugin="'+id+'"]').check();
          await page.waitForFunction(id=>window.pqcaPluginLifecycle().active.includes(id),id,{timeout:20000});
        }finally{page.off("dialog",accept);}
      }
    }
    if(onPage)await onPage(page);
    const methods=new Set(["list","describe","inspect","plan","execute","run","cancel","status","listArtifacts","getArtifact"]);
    return {call:async(method,...args)=>{
      if(!methods.has(method))throw Error("Unsupported method");
      return page.evaluate(({method,args})=>window.PQViewerAutomation[method](...args),{method,args});
    },
    importFiles:async(files,expected)=>{
      if(!linked&&!pagesDevelop)throw Error("File exchange is disabled");
      await page.evaluate(()=>{const e=document.createElement("input");e.type="file";e.multiple=true;e.hidden=true;e.id="pqviewerAutomationFiles";document.body.append(e);});
      const input=page.locator("#pqviewerAutomationFiles");
      try{await input.setInputFiles(files);return await page.evaluate(expected=>window.PQViewerExchange.importFiles(Array.from(document.getElementById("pqviewerAutomationFiles").files),expected),expected);}
      finally{await input.evaluate(e=>e.remove());}
    },
    openLinked:async(args,expected)=>page.evaluate(({args,expected})=>window.PQViewerExchange.linkedSlice(args,expected),{args,expected}),
    linkedCall:async(method,...args)=>{
      if(!["inspect","configure","selectChannel","exportArtifact"].includes(method))throw Error("Unsupported linked method");
      const expectedPath="/PQViewer_2Dmap"+(pagesDevelop?"_Develop":"")+"/index.html";
      const frame=page.frames().find(f=>{try{const u=new URL(f.url());return u.origin===new URL(base).origin&&u.pathname===expectedPath&&u.search===""&&u.hash.startsWith("#pqv-live=");}catch{return false;}});
      if(!frame)throw Error("Linked 2Dmap not connected");
      await frame.waitForFunction(()=>!!window.PQViewer2DAutomation,null,{timeout:15000});
      return frame.evaluate(({method,args})=>window.PQViewer2DAutomation[method](...args),{method,args});
    },close};
  }catch(e){await close();throw e;}
}