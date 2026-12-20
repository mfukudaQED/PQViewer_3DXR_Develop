// SPDX-License-Identifier: MPL-2.0
import {readFile,realpath,stat} from "node:fs/promises";
import {createServer} from "node:http";
import {resolve,dirname,extname,sep} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const allowed=/^(?:viewer3d\/(?:preview\/|legacy\/|[\w-]+\.js$)|src\/|plugins\/|plot2d\/)/;
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css",".json":"application/json",".wasm":"application/wasm",".png":"image/png",".woff2":"font/woff2",".woff":"font/woff"};
export async function openAutomationBrowser({onPage=null,beforeNavigate=null,trustedPlugins=[]}={}){
  const packagePath=process.env.PQVIEWER_PLAYWRIGHT;
  const {chromium}=await import(packagePath?pathToFileURL(resolve(packagePath)).href:"playwright");
  const server=createServer(async(req,res)=>{
    try{
      const rel=decodeURIComponent(new URL(req.url,"http://localhost").pathname).slice(1);
      if(req.method!=="GET"||!allowed.test(rel)||rel.split("/").some(x=>!x||x.startsWith("."))||!Object.hasOwn(types,extname(rel)))throw Error("Not found");
      const file=await realpath(resolve(root,rel));
      if(!file.startsWith(root+sep)||file!==resolve(root,rel))throw Error("Not found");
      const data=await readFile(file);
      res.writeHead(200,{"Content-Type":types[extname(rel)],"Cache-Control":"no-store"}).end(data);
    }catch{res.writeHead(404).end();}
  });
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
  let browser;
  const close=async()=>{try{await browser?.close();}finally{await new Promise(resolve=>server.close(resolve));}};
  try{
    const base="http://127.0.0.1:"+server.address().port+"/";
    browser=await chromium.launch({headless:true,...(process.env.PQVIEWER_CHROMIUM?{executablePath:process.env.PQVIEWER_CHROMIUM}:{}),args:["--disable-background-networking","--use-angle=swiftshader","--enable-webgl"]});
    const context=await browser.newContext({serviceWorkers:"block"});
    await context.route("**/*",route=>{const url=route.request().url();return url.startsWith(base)||url.startsWith("data:")||url.startsWith("blob:")?route.continue():route.abort();});
    const page=await context.newPage();
    if(beforeNavigate)await beforeNavigate(page);
    await page.goto(base+"viewer3d/preview/index.html");
    await page.waitForFunction(()=>!!window.PQViewerAutomation&&!!window.pqcaUserPluginsReady,null,{timeout:20000});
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
    },close};
  }catch(e){await close();throw e;}
}
