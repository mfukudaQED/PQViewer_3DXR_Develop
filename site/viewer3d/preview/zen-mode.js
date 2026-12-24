/* SPDX-License-Identifier: MPL-2.0 */
(() => {
  "use strict";
  const dock = document.getElementById("pqcaPanelToggleDock");
  const plot = document.getElementById("plot");
  if (!dock || !plot) return;
  const body = document.body;
  const button = document.createElement("button");
  button.id = "pqvZenBtn";
  button.type = "button";
  button.className = "pqcaPanelIconBtn";
  button.innerHTML = '<span class="pqvZenIcon" aria-hidden="true"></span>';
  dock.append(button);

  const active = () => body.classList.contains("pqvZenMode");
  let entryViewport = null;
  let temporaryFit = null;
  const cameraSnapshot = () => ({
    camera: structuredClone(S.camera), scale: S.config.orthoScale,
    projection: S.config.projectionMode,
    structureId: window.pqcaValidatedOwner?.readRevision().structureId
  });
  function fitIfNarrower(previousAspect) {
    const aspect = plot.clientWidth / Math.max(1, plot.clientHeight);
    if (aspect >= previousAspect) return;
    const owner = window.pqcaValidatedOwner;
    if (!owner) return;
    const before = cameraSnapshot();
    try {
      // Reuse the established view-only fit, which adjusts only if clipped.
      const fitted = owner.previewCamera("supercellFit", []);
      // The existing fit covers atoms/cell. Include visible coordination
      // vertices as well, since a polyhedron can extend outside that cell.
      let expanded = false;
      const poly = S.polyhedra;
      if (S.config.projectionMode === "orthographic" &&
          poly?.config?.enabled && (poly.config.showEdges || poly.config.showFaces)) {
        const rect = plot.getBoundingClientRect();
        const cx = rect.left+rect.width/2, cy = rect.top+rect.height/2;
        let factor = 1;
        for (const mesh of poly.meshes || []) {
          for (const ligand of mesh.ligands || []) {
            if (!ligand.position) continue;
            const q = worldToScreen(ligand.position);
            if (q && Number.isFinite(q.x) && Number.isFinite(q.y)) {
              factor = Math.max(factor,Math.abs(q.x-cx)/(rect.width*.46),
                Math.abs(q.y-cy)/(rect.height*.46));
            }
          }
        }
        if (factor > 1 && Number.isFinite(factor)) {
          S.config.orthoScale *= factor;
          const input = document.getElementById("orthoScale");
          if (input) input.value = String(S.config.orthoScale);
          expanded = true;
        }
      }
      if (fitted || expanded) temporaryFit = {before, after:cameraSnapshot()};
    } catch (_) { /* A busy owner must not prevent leaving Zen. */ }
  }
  function restoreTemporaryFit() {
    if (!temporaryFit) return;
    const {before,after} = temporaryFit;
    temporaryFit = null;
    // Keep deliberate camera operations (or a new structure) performed in Zen.
    if (editing() || window.pqcaValidatedOwner?.cameraBlocked() ||
        JSON.stringify(cameraSnapshot()) !== JSON.stringify(after)) return;
    S.camera = before.camera;
    S.config.orthoScale = before.scale;
    const input = document.getElementById("orthoScale");
    if (input) input.value = String(before.scale);
    window.pqcaValidatedOwner?.readRevision();
  }
  let pendingFrame = 0;
  const redraw = () => {
    cancelAnimationFrame(pendingFrame);
    pendingFrame = requestAnimationFrame(() => {
      pendingFrame = 0;
      if (typeof pqcaRequestRender === "function") pqcaRequestRender();
    });
  };
  function syncButton() {
    button.setAttribute("aria-pressed", String(active()));
    button.title = active() ? "Exit Zen mode" : "Zen mode";
    button.setAttribute("aria-label", button.title);
  }
  function editing() {
    return !!(S.grab || S.rotate || S.viewRotate || S.pivotGrab ||
      S.boxSelect || S.addElementMode?.active || S.replaceMode?.active ||
      S.rotateGizmoDrag || body.classList.contains("plotResizing") ||
      body.classList.contains("pqcaOverlayPanelResizing"));
  }
  function setZen(on) {
    if (on === active()) return;
    const previousAspect = plot.clientWidth / Math.max(1,plot.clientHeight);
    if (on) {
      // Do not hide a live edit transaction or an open modal.
      if (editing() || document.querySelector("dialog[open]") ||
          document.querySelector(".periodicModal:not(.hidden),.atomCRModal:not(.hidden)") ||
          document.getElementById("loadingOverlay")?.classList.contains("hidden") === false ||
          document.fullscreenElement) {
        if (typeof msg === "function") msg("Finish the current operation before entering Zen mode.");
        return;
      }
      entryViewport = [innerWidth, innerHeight];
    }
    body.classList.toggle("pqvZenMode", on);
    syncButton();
    if (on) fitIfNarrower(previousAspect);
    else restoreTemporaryFit();
    // Do not write the temporary full-viewport dimensions into S.config.
    // Reflow to the current viewport only if it changed while Zen was active.
    if (!on && entryViewport &&
        (entryViewport[0] !== innerWidth || entryViewport[1] !== innerHeight) &&
        !body.classList.contains("chromeHidden")) {
      fitPlotToViewport(false, false);
    }
    if (!on) entryViewport = null;
    if (on) button.blur();
    redraw();
  }
  button.addEventListener("click", () => setZen(!active()));
  document.addEventListener("keydown", event => {
    if (active() && event.key === "Escape" && !editing()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      setZen(false);
      button.focus({preventScroll:true});
    }
  }, true);
  window.addEventListener("resize", () => { if (active()) redraw(); });
  window.visualViewport?.addEventListener("resize", () => { if (active()) redraw(); });
  syncButton();
})();
