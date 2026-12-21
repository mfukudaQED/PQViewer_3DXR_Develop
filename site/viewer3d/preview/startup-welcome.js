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
  function show(mode, from) {
    trigger = from;
    body.replaceChildren();
    if (mode === "tutorial") {
      title.textContent = "Quick start";
      const wrap = node("div", "", "pqvWelcomeDialogGroup");
      const list = node("ol");
      for (const line of [
        "Rotate the startup demo: drag in the viewer, then scroll or pinch to zoom.",
        "Choose Open or drop a structure file to replace the demo.",
        "Use the Control Panel to change the view or load a field in Field Source."
      ]) list.append(node("li", line));
      wrap.append(list); body.append(wrap);
    } else {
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
    else show(button.dataset.welcomeAction, button);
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
    requestAnimationFrame(() => {
      if (document.body.classList.contains("chromeHidden")) return;
      if (typeof fitPlotToViewport === "function") fitPlotToViewport(false, false);
      if (typeof pqcaRequestRender === "function") pqcaRequestRender();
    });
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
    refit();
  });
})();
