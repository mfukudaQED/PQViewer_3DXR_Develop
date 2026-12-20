// SPDX-License-Identifier: MPL-2.0
// User code runs only in an opaque-origin iframe's dedicated worker.
export async function startIsolatedPlugin({id,code,handle,timeout=15000}){
 if(typeof code!=="string"||code.length>4*1024*1024||typeof handle!=="function")throw Error("Invalid isolated plugin entry");
 const session=Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,"0")).join("");
 const iframe=document.createElement("iframe");iframe.hidden=true;iframe.setAttribute("sandbox","allow-scripts");iframe.setAttribute("title","Isolated plugin runtime");
 // Navigate to a fixed document so the child does not inherit the Main CSP.
 const frameURL=new URL("./plugin-sandbox.html",import.meta.url);frameURL.hash=session;
 iframe.src=frameURL.href;
 const channel=new MessageChannel(),port=channel.port1,requests=new Map();let serial=0,lastRequest=0,closed=false,connected=false,ready=false;
 let resolveReady,rejectReady;const starting=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
 const send=(kind,body={})=>port.postMessage({protocol:1,session,id,kind,...body});
 const dispose=(reason="Plugin stopped")=>{if(closed)return;closed=true;clearTimeout(startTimer);if(!ready)rejectReady(Error(reason));for(const q of requests.values()){clearTimeout(q.timer);q.reject(Error(reason));}requests.clear();port.close();iframe.remove();};
 const startTimer=setTimeout(()=>dispose("Isolated plugin startup timed out"),timeout);
 port.onmessage=async e=>{
  const m=e.data;if(closed||m?.protocol!==1||m.session!==session||m.id!==id)return;
  if(m.kind==="ready"){if(ready)return;ready=true;clearTimeout(startTimer);resolveReady();return;}
  if(m.kind==="error"){dispose(typeof m.error==="string"?m.error.slice(0,512):"Plugin runtime error");return;}
  if(m.kind==="result"){const q=requests.get(m.requestId);if(!q)return;requests.delete(m.requestId);clearTimeout(q.timer);if(m.ok===true)q.resolve(m.value);else q.reject(Error(String(m.error||"Plugin command failed").slice(0,512)));return;}
  if(m.kind!=="request"||!Number.isSafeInteger(m.requestId)||m.requestId<=lastRequest||typeof m.method!=="string")return;
  lastRequest=m.requestId;
  try{const value=await handle(m.method,m.args);if(!closed)send("response",{requestId:m.requestId,ok:true,value});}
  catch(error){if(!closed)send("response",{requestId:m.requestId,ok:false,error:String(error.message||error).slice(0,512)});}
 };
 iframe.addEventListener("load",()=>{if(closed)return;if(connected){dispose("Plugin frame navigated");return;}connected=true;iframe.contentWindow.postMessage({kind:"pqv-plugin-connect",nonce:session,session,id,code},"*",[channel.port2]);});
 document.body.append(iframe);
 try{await starting;}catch(error){dispose();throw error;}
 return {invoke(command,args){if(closed)return Promise.reject(Error("Plugin stopped"));if(requests.size) return Promise.reject(Error("Plugin command busy"));return new Promise((resolve,reject)=>{const requestId=++serial;const timer=setTimeout(()=>dispose("Plugin command timed out"),timeout);requests.set(requestId,{resolve,reject,timer});send("invoke",{requestId,command,args});});},dispose};
}
