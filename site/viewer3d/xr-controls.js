// SPDX-License-Identifier: MPL-2.0
// Main-window controls keep the browser's trusted activation for requestSession.
export function mountXRControls(root,controller){
  const group=root.ownerDocument.createElement("div");
  group.className="grp grpCollapsed";group.id="pqcaWebXRPanel";
  group.innerHTML='<h4><button class="grpToggle" type="button" aria-label="Expand WebXR panel" aria-expanded="false">+</button>WebXR</h4><div class="grid"><div class="subgrp pqvXRBody"><div id="pqcaWebXRStatus" class="small" role="status" aria-atomic="true" data-state="checking"><span class="pqvXRState">Checking WebXR…</span><span class="pqvXRDetail" hidden></span></div><button id="pqcaWebXRButton" type="button" disabled>Enter VR</button></div></div>';
  root.append(group);
  const button=group.querySelector("#pqcaWebXRButton"),status=group.querySelector("#pqcaWebXRStatus"),heading=group.querySelector(":scope > h4"),toggle=heading.querySelector(".grpToggle");
  const state=status.querySelector(".pqvXRState"),detail=status.querySelector(".pqvXRDetail");
  let available=null,disposed=false,working=null,problem=null;
  heading.addEventListener("click",e=>{
    if(e.target.closest?.(".helpBtn"))return;
    const collapsed=group.classList.toggle("grpCollapsed");
    toggle.textContent=collapsed?"+":"−";
    toggle.setAttribute("aria-expanded",String(!collapsed));
    toggle.setAttribute("aria-label",(collapsed?"Expand":"Collapse")+" WebXR panel");
  });
  function update(s=controller.status()){
    if(disposed)return;
    button.textContent=s.active?"Exit VR":"Enter VR";
    button.disabled=working||s.starting||(!s.active&&available!==true);
    const error=s.error||problem;
    const [kind,label,message=""]=
      working==="exit"?["busy","Exiting VR…"]:
      working||s.starting?["busy","Starting VR…"]:
      error?["error",s.active?"Could not exit VR":available?"Could not start VR":"WebXR check failed",String(error)]:
      s.active?["active","In VR"]:
      available===null?["checking","Checking WebXR…"]:
      available?["ready","Ready"]:
      ["unsupported","Unsupported","Immersive VR is unavailable on this device or browser."];
    status.dataset.state=kind;
    if(state.textContent!==label)state.textContent=label;
    if(detail.textContent!==message)detail.textContent=message;
    detail.hidden=!message;
  }
  const check=async()=>{try{available=await controller.supported();problem=null;}catch(e){available=false;problem=e.message;}update();};
  button.addEventListener("click",async()=>{
    if(working)return;
    working=controller.status().active?"exit":"enter";problem=null;
    try{
      // No async capability probe precedes the session request.
      const task=working==="exit"?controller.stop():controller.start();
      update();await task;
    }catch(e){problem=e.message;}
    finally{working=null;update();}
  });
  const xr=globalThis.navigator?.xr;
  xr?.addEventListener?.("devicechange",check);
  check();
  return {update,dispose(){disposed=true;xr?.removeEventListener?.("devicechange",check);group.remove();}};
}
