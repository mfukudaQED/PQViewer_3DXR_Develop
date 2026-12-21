// SPDX-License-Identifier: MPL-2.0
import {definePlugin} from "../../src/sdk/index.js";

// Only non-scientific preferences survive a disable / enable in this session.
const presets = {
  matte: {roughness: 0.88, metallic: 0},
  gloss: {roughness: 0.18, metallic: 0},
  metal: {roughness: 0.25, metallic: 0.95}
};
const original = () => ({preset: "original", override: false, color: "#c3cbd6",
  roughness: 0.5, metallic: 0});
const originalFinishes = () => ({atoms: original(), bonds: original(), polyhedra: original()});
let saved = originalFinishes();

function appearance(value) {
  if (value.preset === "original") return null;
  return {color: value.override ? value.color : null,
    roughness: value.roughness, metallic: value.metallic};
}

function mountEditor(ctx, root, bridge) {
  const doc = root.ownerDocument;
  const group = doc.createElement("div");
  group.id = "materialsGroup";
  group.className = "grp pqvPluginUiFiltered";
  group.innerHTML = '<h4><button type="button" class="grpToggle" aria-label="Toggle Materials">−</button>Materials</h4><div class="grid"></div>';
  const title = group.querySelector("h4");
  title.onclick = () => {
    const folded = group.classList.toggle("grpCollapsed");
    title.querySelector("button").textContent = folded ? "+" : "−";
  };
  const grid = group.querySelector(".grid");
  const message = doc.createElement("div");
  message.className = "small";
  message.setAttribute("role", "status");
  let generation = 0;
  let draft = saved;
  const sync = [];

  // The renderer coalesces pending builds; a late result must not update the panel.
  async function render(next) {
    const ticket = ++generation;
    draft = next;
    message.textContent = "";
    for (const update of sync) update();
    try {
      const {atoms, bonds, polyhedra} = next;
      const styles = {atoms: appearance(atoms), bonds: appearance(bonds), polyhedra: appearance(polyhedra)};
      if (Object.values(styles).some(Boolean)) {
        if (await bridge.apply(styles) === false) return;
      } else bridge.clear();
      if (ticket === generation) saved = next;
    } catch (error) {
      if (ticket !== generation) return;
      bridge.clear();
      draft = saved = originalFinishes();
      for (const update of sync) update();
      message.textContent = "Materials unavailable: " + error.message;
    }
  }

  function addTarget(key, label) {
    const section = doc.createElement("div");
    section.className = "subgrp";
    section.style.minWidth = "0";
    section.style.width = "100%";
    const heading = doc.createElement("span");
    heading.className = "subTitle";
    heading.textContent = label;
    section.append(heading);
    grid.append(section);
    const prefix = "materials" + label;
    const change = patch => render({...draft, [key]: {...draft[key], ...patch}});
    function add(name, caption, type, schema) {
      const row = doc.createElement("label");
      row.style.minWidth = "0";
      const input = doc.createElement(type === "select" ? "select" : "input");
      if (type !== "select") input.type = type;
      input.id = prefix + name;
      input.setAttribute("aria-label", label + " " + caption);
      input.style.maxWidth = "100%";
      input.style.boxSizing = "border-box";
      row.append(caption + " ", input);
      section.append(row);
      ctx.parameters.register("pqviewer.materials." + input.id, {...schema,
        key: input.id, controlId: input.id, group: "materials", label: label + " " + caption,
        scope: [], level: "basic", updateImpact: "style"});
      return input;
    }

    const options = {original: "Original", matte: "Matte", gloss: "Gloss", metal: "Metal", custom: "Custom"};
    const preset = add("Preset", "Finish", "select", {type: "string", enum: Object.keys(options), default: "original"});
    for (const [value, text] of Object.entries(options)) {
      const option = doc.createElement("option");
      option.value = value;
      option.textContent = text;
      preset.append(option);
    }
    preset.onchange = () => {
      const name = preset.value;
      if (name === "original") change(original());
      else change({preset: name, ...presets[name]});
    };
    const reset = doc.createElement("button");
    reset.type = "button";
    reset.id = prefix + "Reset";
    reset.textContent = "Reset";
    reset.setAttribute("aria-label", "Reset " + label);
    reset.onclick = () => change(original());
    section.append(reset);

    const override = add("Override", "Override color", "checkbox", {type: "boolean", default: false});
    const color = add("Color", "Color", "color", {type: "string", format: "hex-color", default: original().color});
    const finish = () => draft[key].preset === "original" ? "custom" : draft[key].preset;
    override.onchange = () => change({override: override.checked, preset: finish()});
    color.oninput = () => change({color: color.value, override: true, preset: finish()});
    sync.push(() => {
      const state = draft[key];
      preset.value = state.preset;
      override.checked = state.override;
      if (color.value !== state.color) color.value = state.color;
    });

    for (const name of ["roughness", "metallic"]) {
      const caption = name[0].toUpperCase() + name.slice(1);
      const range = add(caption, caption, "range", {
        type: "number", minimum: 0, maximum: 1, default: original()[name]
      });
      Object.assign(range, {min: "0", max: "1", step: "0.01"});
      range.parentElement.style.width = "100%";
      range.style.cssText = "flex:1 1 72px;min-width:0;max-width:100%;padding:0";
      const value = doc.createElement("output");
      value.setAttribute("for", range.id);
      value.style.fontVariantNumeric = "tabular-nums";
      range.after(value);
      range.oninput = () => change({preset: "custom", [name]: range.valueAsNumber});
      sync.push(() => {
        const state = draft[key];
        range.value = String(state[name]);
        value.textContent = state.preset === "original" ? "—" : state[name].toFixed(2);
      });
    }
    if (key === "bonds" || key === "polyhedra") {
      const note = doc.createElement("span");
      note.className = "small";
      note.textContent = key === "bonds" ? "Bond finishes apply to tubes, not lines." : "Applies to faces only.";
      section.append(note);
    }
  }

  addTarget("atoms", "Atoms");
  addTarget("bonds", "Bonds");
  addTarget("polyhedra", "Polyhedra");
  grid.append(message);
  root.append(group);
  ctx.resources.own(() => {
    generation++;
    group.remove();
    bridge.clear();
  });
  if (Object.values(saved).some(appearance)) render(saved);
  else for (const update of sync) update();
}

export const plugin = definePlugin({
  activate(ctx) {
    const root = globalThis.document?.getElementById("controlPanel");
    if (!root) return;
    const bridge = globalThis.pqvMaterialsBridge;
    if (!bridge) throw Error("Materials renderer is unavailable");
    mountEditor(ctx, root, bridge);
  }
});
export const activate = plugin.activate;
