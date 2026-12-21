/* Create the selected presentation before any viewer bindings run. */
(() => {
  "use strict";
  let theme="lavender";
  try{theme=localStorage.getItem("pqviewer.develop.ui-theme.v1")||theme;}catch{}
  const modern=theme!=="legacy";
  const css=document.getElementById("pqvNavigatorCss");
  if(css)css.media=modern?"all":"not all";
  // The templates contain controls shared by both layouts, not connected panels.
  function mount(templateId,id,className,open){
    const source=document.getElementById(templateId);
    if(!source)throw new Error("Missing panel components: "+id);
    const root=document.createElement("details");
    root.className=className;root.id=id;root.open=open;
    root.dataset.pqvBootPresentation=modern?"modern":"legacy";
    root.append(source.content);
    if(id==="controlPanel"&&modern){
      root.classList.add("pqModern","pqNavPresent","pqNavActive");
      const summary=root.querySelector(":scope > summary"),top=root.querySelector("#pqvControlTop");
      summary.append(root.querySelector("#pqvSettingsDetail"));
      const search=document.createElement("button");
      search.type="button";search.id="pqvControlSearchToggle";
      search.setAttribute("aria-label","Search settings");
      search.setAttribute("aria-controls","controlSearchBox");
      search.setAttribute("aria-expanded","false");
      search.append(root.querySelector("#controlSearchBox svg").cloneNode(true));
      summary.append(search);
      const host=document.createElement("div");host.className="pqNavHost";
      const rail=document.createElement("nav");rail.className="pqNavRail";
      rail.setAttribute("aria-label","Control navigator");rail.hidden=true;
      const layers=document.createElement("div");layers.id="pqvSceneLayers";layers.className="pqNavLayers";
      layers.setAttribute("role","group");layers.setAttribute("aria-label","Scene Layers");layers.hidden=true;
      host.append(rail,layers);top.append(host);
      [...root.querySelectorAll(":scope > .grp")].slice(1).forEach(g=>g.classList.add("pqNavExcluded"));
    }
    source.replaceWith(root);
  }
  mount("pqvControlComponents","controlPanel","panel",true);
  mount("pqvSelectionComponents","selectionPanel","panel selectionPanel",false);
})();
