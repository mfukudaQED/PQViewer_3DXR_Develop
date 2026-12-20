// SPDX-License-Identifier: MPL-2.0
import {definePlugin} from "../../src/sdk/index.js";
import {exportOverlays} from "./overlays.js";

export const plugin = definePlugin({
  activate(ctx) {
    const root = document.getElementById("controlPanel");
    if (!root) return;
    const group = document.createElement("div");
    group.id = "blenderExportGroup";
    group.className = "grp pqvPluginUiFiltered";
    group.innerHTML = '<h4><button type="button" class="grpToggle" aria-label="Toggle Blender Export">−</button>Blender Export</h4><div class="grid"><button type="button" id="pqvExportForBlender">Export for Blender</button><span class="small" role="status"></span></div>';
    const heading = group.querySelector("h4");
    const fold = heading.querySelector("button");
    fold.setAttribute("aria-expanded", "true");
    heading.onclick = () => {
      const collapsed = group.classList.toggle("grpCollapsed");
      fold.textContent = collapsed ? "+" : "−";
      fold.setAttribute("aria-expanded", String(!collapsed));
    };
    const status = group.querySelector('[role="status"]');
    const urls = new Set();
    group.querySelector("#pqvExportForBlender").onclick = () => {
      try {
        const scene = globalThis.pqvBlenderExportSnapshot(exportOverlays);
        const blob = new Blob([JSON.stringify(scene)], {type: "application/json"});
        const url = URL.createObjectURL(blob);
        urls.add(url);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "pqviewer-blender.scene.json";
        group.append(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => { if (urls.delete(url)) URL.revokeObjectURL(url); }, 2000);
        const details = [
          scene.polyhedra?.length && `${scene.polyhedra.length} polyhedra`,
          scene.vectorField && "vector field",
          scene.objects?.length && `${scene.objects.length} objects`
        ].filter(Boolean).map(item => ", " + item).join("");
        status.textContent = `Exported ${scene.atoms.filter(a => a.visible).length} visible atoms, ${scene.bonds.length} bonds${details}.`;
      } catch (error) {
        status.textContent = "Blender Export: " + error.message;
      }
    };
    root.append(group);
    ctx.resources.own(() => {
      group.remove();
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    });
  }
});
export const activate = plugin.activate;
