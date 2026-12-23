(() => {
  "use strict";
  const drop = document.getElementById("drop");
  const dialog = document.getElementById("pqvWelcomeDialog");
  if (!drop || !dialog) return;
  const title = document.getElementById("pqvWelcomeDialogTitle");
  const body = document.getElementById("pqvWelcomeDialogBody");
  const close = dialog.querySelector("button");
  const error = drop.querySelector(".pqvWelcomeError");
  let trigger = null;
  const node = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const groups = () => {
    const formats = window.pqcaStructureIO?.describeFormats() || [];
    const byId = new Map(formats.filter(f => f.read).map(f => [f.id, f.extensions]));
    const collect = (...ids) => [...new Set(ids.flatMap(id => byId.get(id) || []))];
    const fields = window.PQViewerFeatures?.fieldFileExtensions || [];
    return [
      ["Structures", [
        ["XYZ / Extended XYZ", collect("xyz", "extxyz")],
        ["CIF", collect("cif")],
        ["OpenMX geometry", collect("openmx", "openmx-out")],
        ["VASP geometry", collect("vasp", "vasp-xml", "vasp-outcar")],
        ["Quantum ESPRESSO", collect("qe", "qe-out", "qe-xml")],
        ["OPTIMADE", collect("optimade")]
      ]],
      ["Fields · Field Source", [["Cube / FieldCube", fields]]],
      ["Trajectories · MD plugin", [["OpenMX MD", [".md"]]]],
      ["Views & settings", [["PQViewer View / Config", [".json"]]]]
    ];
  };
  // A non-modal walkthrough lets the user inspect the real controls and try them.
  // Never load a demo, change a scientific setting, or force a panel selection.
  const steps = [
    {
      title: "Open a structure",
      body: "Choose Open or drop a supported structure into the viewer. Formats lists supported files. To explore sample structures, use the bottom Open menu → Demo.",
      targets: ['[data-welcome-action="open"]', "#pqvQuickOpen"]
    },
    {
      title: "Navigate the 3D view",
      body: "In Blender-like mode, rotate with the middle mouse button or Alt + left drag; scroll to zoom. On touch screens, drag to rotate and pinch to zoom. View offers Fit view and Reset camera.",
      targets: ["#pqvQuickView", "#plotMousePresetBtn", "#modeButtons"]
    },
    {
      title: "Select and edit",
      body: "Choose an interaction mode at the upper left. In View mode, select atoms; Grab, Box select and Rotate are available beside it. Open Keyboard shortcuts at the upper right for command details.",
      targets: ["#modeButtons", "#shortcutsBtn"]
    },
    {
      title: "Find your tools",
      body: "Open the Control Panel at the upper right. Use Quick Access to open favorite plugins and Customize to arrange them. The left rail, Search and Basic / Advanced / Expert help find settings.",
      targets: ['.pqNavRail button[aria-label="Quick Access"]', "#pqcaControlPanelToggle"]
    },
    {
      title: "Change the structure display",
      body: "The bottom toolbar includes Atom/Bonds, atom labels, opacity and Supercell. Choose More plot tools (›) on a narrow screen. The Control Panel provides detailed settings, including Polyhedra and Materials.",
      targets: ["#pqvQuickAtoms", "#pqvQuickMore", "#plotQuickButtons"]
    },
    {
      title: "Visualize scientific fields",
      body: "In Control Panel, open the field plugin and use Field Source to load a Cube or FieldCube. Build an isosurface, or open Slice → Linked 2Dmap with Dock or Window and set the physical plane. 2Dmap handles the 2D drawing and export.",
      targets: ['.pqNavRail button[data-nav-key="field"]', "#pqcaControlPanelToggle"]
    },
    {
      title: "Export your result",
      body: "Use the bottom Export menu for PNG, Config or a supported structure format. On narrow screens open More plot tools first. File / Data has the detailed structure export controls.",
      targets: ["#pqvQuickExport", "#pqvQuickMore", "#plotQuickButtons"]
    }
  ];
  const tour = node("dialog", "", "pqvTutorial");
  tour.id = "pqvTutorial";
  tour.setAttribute("aria-labelledby", "pqvTutorialTitle");
  tour.innerHTML = '<div class="pqvTutorialHead"><span class="pqvTutorialKicker">Tutorial</span><span data-tour-count></span><button type="button" data-tour-close aria-label="Close tutorial">×</button></div><div class="pqvTutorialProgress" aria-hidden="true"><span></span></div><h2 id="pqvTutorialTitle"></h2><p data-tour-body></p><div class="pqvTutorialFooter"><button type="button" data-tour-back>Back</button><button type="button" data-tour-next>Next</button></div>';
  const ring = node("div", "", "pqvTutorialFocus");
  ring.hidden = true;
  ring.setAttribute("aria-hidden", "true");
  document.body.append(ring, tour);
  const tutorial = drop.querySelector('[data-welcome-action="tutorial"]');
  tutorial?.setAttribute("aria-controls", tour.id);
  const tourNext = tour.querySelector("[data-tour-next]");
  const tourBack = tour.querySelector("[data-tour-back]");
  const tourClose = tour.querySelector("[data-tour-close]");
  let current = 0, tourTrigger = null, frame = 0;
  function visibleTarget(selectors) {
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        const r = el.getBoundingClientRect();
        if (el.closest("[hidden]") || r.width < 1 || r.height < 1 ||
            r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight ||
            getComputedStyle(el).visibility !== "visible") continue;
        const x = Math.max(1, Math.min(innerWidth - 1, r.left + r.width / 2));
        const y = Math.max(1, Math.min(innerHeight - 1, r.top + r.height / 2));
        const hit = document.elementsFromPoint(x, y).find(e => !tour.contains(e) && e !== ring);
        if (hit && (el === hit || el.contains(hit))) return r;
      }
    }
    return null;
  }
  function positionTour() {
    if (!tour.open) return;
    const target = visibleTarget(steps[current].targets);
    const margin = 8, gap = 13;
    const width = tour.offsetWidth, height = tour.offsetHeight;
    const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), Math.max(lo, hi));
    ring.hidden = !target;
    if (!target) {
      tour.style.left = Math.max(margin, (innerWidth - width) / 2) + "px";
      tour.style.top = Math.max(margin, (innerHeight - height) / 2) + "px";
      return;
    }
    const l = Math.max(margin / 2, target.left - 3);
    const t = Math.max(margin / 2, target.top - 3);
    const r = Math.min(innerWidth - margin / 2, target.right + 3);
    const b = Math.min(innerHeight - margin / 2, target.bottom + 3);
    Object.assign(ring.style, {left:l+"px", top:t+"px", width:(r-l)+"px", height:(b-t)+"px"});
    const centerX = clamp((l+r-width)/2, margin, innerWidth-width-margin);
    const centerY = clamp((t+b-height)/2, margin, innerHeight-height-margin);
    // Prefer a nearby free rectangle and never cover the highlighted control.
    const options = [
      [centerX, b+gap],
      [centerX, t-height-gap],
      [l-width-gap, centerY],
      [r+gap, centerY]
    ];
    if (innerWidth > 600 && (current === 3 || current === 5)) options.unshift(options.splice(2,1)[0]);
    const fit = options.find(([x,y]) => x>=margin && y>=margin &&
      x+width<=innerWidth-margin && y+height<=innerHeight-margin);
    const fallbackY = t>innerHeight/2 ? margin : innerHeight-height-margin;
    const [x,y] = fit || [centerX, fallbackY];
    tour.style.left = clamp(x, margin, innerWidth-width-margin)+"px";
    tour.style.top = clamp(y, margin, innerHeight-height-margin)+"px";
  }
  function scheduleTour() {
    if (!tour.open || frame) return;
    frame = requestAnimationFrame(() => { frame = 0; positionTour(); });
  }
  function renderTour() {
    const step = steps[current];
    tour.querySelector("#pqvTutorialTitle").textContent = step.title;
    tour.querySelector("[data-tour-count]").textContent = "· "+(current+1)+" / "+steps.length;
    tour.querySelector(".pqvTutorialProgress span").style.width = ((current+1)/steps.length*100)+"%";
    tour.querySelector("[data-tour-body]").textContent = step.body;
    tourBack.disabled = current === 0;
    tourNext.textContent = current === steps.length-1 ? "Done" : "Next";
    positionTour();
  }
  const observer = new MutationObserver(records => {
    if (records.some(r => !tour.contains(r.target) && r.target !== ring)) scheduleTour();
  });
  function closeTour() {
    if (tour.open) tour.close();
  }
  function openTour(from) {
    if (dialog.open) dialog.close();
    tourTrigger = from;
    current = 0;
    if (!tour.open) tour.show();
    renderTour();
    observer.observe(document.body, {subtree:true,childList:true,attributes:true,attributeFilter:["class","hidden","open","aria-expanded"]});
    tourNext.focus({preventScroll:true});
  }
  tourBack.addEventListener("click", () => { if (current > 0) { current--; renderTour(); if(tourBack.disabled)tourNext.focus({preventScroll:true}); } });
  tourNext.addEventListener("click", () => { if (current === steps.length-1) closeTour(); else { current++; renderTour(); } });
  tourClose.addEventListener("click", closeTour);
  tour.addEventListener("close", () => {
    observer.disconnect();
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    ring.hidden = true;
    if (!dialog.open && tourTrigger?.isConnected && tourTrigger.getClientRects().length) tourTrigger.focus({preventScroll:true});
  });
  addEventListener("resize", scheduleTour);
  document.addEventListener("scroll", scheduleTour, true);
  document.addEventListener("keydown", e => {
    if (tour.open && tour.contains(document.activeElement) && e.key === "Escape") {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeTour();
    }
  }, true);
  function showFormats(from) {
    trigger = from;
    body.replaceChildren();
    if (tour.open) closeTour();
    title.textContent = "Supported file formats";
    for (const [group, items] of groups()) {
      const section = node("section", "", "pqvWelcomeDialogGroup");
      section.append(node("h3", group));
      for (const [label, types] of items) {
        if (!types.length) continue;
        const row = node("div", "", "pqvWelcomeFormatRow");
        const tags = node("div", "", "pqvWelcomeTags");
        for (const ext of types) tags.append(node("code", ext));
        row.append(node("span", label), tags); section.append(row);
      }
      if (section.childElementCount > 1) body.append(section);
    }
    dialog.showModal();
    position();
    close.focus({preventScroll:true});
  }
  function position() {
    if (!dialog.open || matchMedia("(max-width:600px)").matches) return;
    const box = drop.getBoundingClientRect();
    const h = dialog.getBoundingClientRect().height;
    const css = dialog.style;
    css.right = Math.max(8, innerWidth - box.right) + "px";
    css.top = Math.max(8, Math.min(box.bottom + 5, innerHeight - h - 8)) + "px";
  }
  drop.addEventListener("click", e => {
    const button = e.target.closest("[data-welcome-action]");
    if (!button) return;
    if (button.dataset.welcomeAction === "open") document.getElementById("fpOpenFilesBtn")?.click();
    else if (button.dataset.welcomeAction === "tutorial") openTour(button);
    else showFormats(button);
  });
  dialog.addEventListener("click", e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => { if (!drop.hidden) trigger?.focus({preventScroll:true}); });
  addEventListener("resize", position);
  addEventListener("pqv:welcome-import-start", () => {
    // Keep the previous error's space until the import transaction settles.
    // Changing header height during a phone read changes the plot revision.
    if (!error.hidden) error.classList.add("is-pending");
  });
  addEventListener("pqv:welcome-import-finished", () => {
    if (!error.classList.contains("is-pending")) return;
    error.classList.remove("is-pending");
    error.hidden = true;
    error.textContent = "";
    if (!drop.hidden) refit();
  });
  addEventListener("pqv:welcome-import-error", e => {
    if (drop.hidden || document.body.classList.contains("chromeHidden")) return;
    error.classList.remove("is-pending");
    error.textContent = "Could not open file: " + e.detail;
    error.hidden = false;
    refit();
  });
  function refit() {
    if (typeof pqvRequestLayoutFit === "function") pqvRequestLayoutFit();
  }
  addEventListener("pqv:welcome-structure-loaded", () => {
    const alreadyCompact = drop.classList.contains("is-compact");
    const hadError = !error.hidden;
    error.hidden = true;
    error.classList.remove("is-pending");
    error.textContent = "";
    if (alreadyCompact && !hadError) return;
    drop.classList.add("is-compact");
    drop.parentElement.classList.add("has-compact-welcome");
    if (dialog.open) dialog.close();
    scheduleTour();
    refit();
  });
})();
