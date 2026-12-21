/* SPDX-License-Identifier: MPL-2.0 */
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const dock = $("plotQuickButtons");
  const plot = dock?.closest(".plotBox");
  if (!plot || $("pqvViewportQuickGroup")) return;

  // Only the approved SVGs are replaced or added. The mode buttons retain their original nodes.
  const icons = {"cell":"<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.35\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M2.7 7 12 2 21.3 7v10L12 22l-9.3-5zM2.7 7 12 12l9.3-5M12 12v10M7.35 4.5l9.3 5v10m0-15-9.3 5v10M2.7 12 12 17l9.3-5\" /></svg>","atoms":"<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m8.5 15.1 6.7-5.8\" /><circle cx=\"6\" cy=\"17\" r=\"3.2\" /><circle cx=\"18\" cy=\"7\" r=\"3.5\" /></svg>","opacity":"<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3.2 6.4 10.7 2.2 17.9 6.4 10.7 10.6z\" fill='#eef3fa' stroke='none'/><path d=\"M3.2 6.4 10.7 10.6v8.1l-7.5-4.2z\" fill='#d9e4f3' stroke='none'/><path d=\"M10.7 2.2 17.9 6.4v3M10.7 10.6l7.2-4.2m-7.2 12.3 3.2-1.8\" stroke='#889ab0' stroke-dasharray='1.4 1.55'/><path d=\"M10.7 2.2 3.2 6.4v8.1l7.5 4.2v-8.1L3.2 6.4\" /><path d=\"M18.3 9.6c-.8 1.1-3.6 4.4-3.6 6.1a3.6 3.6 0 0 0 7.2 0c0-1.7-2.8-5-3.6-6.1z\" fill='#e4edf9'/><path d=\"M3.1 21.7h17.8\" stroke='#a2b0c1'/><path d=\"M3.1 21.7h8.9\" /><circle cx=\"12\" cy=\"21.7\" r=\"1.38\" fill='white'/></svg>","bz":"<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.35\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 2.2 20.5 7.1v9.8L12 21.8l-8.5-4.9V7.1z\" fill='#e5f0fe'/><path d=\"M12 6.4 16.9 9.2v5.6L12 17.6l-4.9-2.8V9.2z\" fill='white' stroke='none'/><path d=\"M12 3.6v2.8m7.3 1.5-2.4 1.3m2.4 6.9-2.4-1.3M12 20.4v-2.8m-7.3-1.5 2.4-1.3M4.7 7.9l2.4 1.3\" stroke='#91baf0' stroke-width='1'/><circle cx=\"12\" cy=\"2.2\" r=\"1.08\" fill='#f7fbff'/><circle cx=\"20.5\" cy=\"7.1\" r=\"1.08\" fill='#f7fbff'/><circle cx=\"20.5\" cy=\"16.9\" r=\"1.08\" fill='#f7fbff'/><circle cx=\"12\" cy=\"21.8\" r=\"1.08\" fill='#f7fbff'/><circle cx=\"3.5\" cy=\"16.9\" r=\"1.08\" fill='#f7fbff'/><circle cx=\"3.5\" cy=\"7.1\" r=\"1.08\" fill='#f7fbff'/><text x=\"12\" y=\"15.05\" font-size=\"8.4\" stroke=\"none\" fill=\"currentColor\" text-anchor=\"middle\" font-weight=\"600\">BZ</text></svg>","modes":["<svg viewBox=\"0 0 48 48\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M5 24s7-12 19-12 19 12 19 12-7 12-19 12S5 24 5 24z\"/><circle cx=\"24\" cy=\"24\" r=\"5.3\"/></svg>","<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 3v18M3 12h18m-9-9-2.5 2.5M12 3l2.5 2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5\" /></svg>","<svg viewBox=\"892 69 300 300\" aria-hidden=\"true\"><rect x=\"929.5\" y=\"128.5\" width=\"226\" height=\"181\" rx=\"1.2\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"10.62\" stroke-dasharray=\"26 10\"/><path d=\"m1063.5 215 77.8 27.5-29.7 10.1 32.7 31.9-12.7 12.1-31.2-31.6-11.4 29.4z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"10.27\" stroke-linejoin=\"miter\"/></svg>","<svg viewBox=\"480 63 300 300\" aria-hidden=\"true\"><circle cx=\"630.5\" cy=\"212.9\" r=\"124.8\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"15.34\"/><g fill=\"none\" stroke=\"currentColor\"><path d=\"M677.5 325 593.7 132.5\" stroke-width=\"10.74\"/><path d=\"M519 258 C518 220 592 168 651 151 S733 146 742 163\" stroke-width=\"10.50\" stroke-dasharray=\"26 9\"/><path d=\"M742 163 C751 190 698 235 648 255 S519 296 519 258\" stroke-width=\"10.50\"/></g><path d=\"M581.50,99.00 626.43,136.67 577.99,157.03zM724.50,208.40 697.47,253.91 672.55,218.70z\" fill=\"currentColor\"/></svg>","<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M15 8V5H5v10h3\" /><rect x=\"9\" y=\"9\" width=\"10\" height=\"10\" rx=\"1.5\"/></svg>","<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"9\" cy=\"14\" r=\"4.3\" /><path d=\"M9 8.2v2m0 7.7v2m-5.8-5.9h2m7.8 0h2m2-10v7m-3.5-3.5h7\" /></svg>","<svg viewBox=\"64 86 300 300\" aria-hidden=\"true\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"15.93\"><circle cx=\"130.5\" cy=\"191.2\" r=\"41.2\"/><rect x=\"257\" y=\"151\" width=\"82\" height=\"80\" rx=\"2.5\" stroke-linejoin=\"round\"/><path d=\"M133 272 A89 89 0 0 0 285 283\" stroke-width=\"14.75\"/></g><path d=\"M293.70,258.50 292.76,308.23 253.69,287.87z\" fill=\"currentColor\"/></svg>","<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M5 7h14m-10 0V4h6v3M7 7l1 13h8l1-13m-7 3v6m4-6v6\" /></svg>"]};
  const modeIds = ["modeBtnV","modeBtnG","modeBtnS","modeBtnR","actionBtnD","actionBtnA","actionBtnRe","actionBtnRm"];
  const repIds = ["repX","repY","repZ"];
  const axes = ["a","b","c"];
  const formatKey = "pqviewer.develop.viewport.button-style.v1";

  function button(id, label, glyph) {
    const b = document.createElement("button");
    b.type = "button";
    b.id = id;
    b.className = "pqvViewportButton";
    b.title = label;
    b.setAttribute("aria-label", label);
    b.innerHTML = glyph;
    return b;
  }

  const group = document.createElement("div");
  group.id = "pqvViewportQuickGroup";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Structure and view controls");
  const cell = button("pqvQuickCell", "Supercell", icons.cell);
  const atoms = button("pqvQuickAtoms", "Atom/Bonds", icons.atoms);
  const opacity = button("pqvQuickOpacity", "Opacity", icons.opacity);
  const bz = button("pqvQuickBZ", "Brillouin zone", icons.bz);
  // Share the displayed order with the legend, and preserve existing button handlers.
  const toolbarItems = [
    [$("plotAtomLabelBtn"), "Atom labels"], [cell, "Supercell"],
    [$("plotLatticeBtn"), "Lattice visibility"], [bz, "Brillouin zone (BZ)"],
    [atoms, "Atom/Bonds"], [opacity, "Opacity"],
    [$("plotProjectionBtn"), "Projection"], [$("plotAutoSpinBtn"), "Auto spin"],
    [$("plotMousePresetBtn"), "Mouse preset"]
  ];
  const help = button("pqvQuickHelp", "Show tool names",
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.9 11.2a8.9 8.9 0 1 0-14.9 6.6L4.3 21l4.8-1.75a8.9 8.9 0 0 0 11.8-8.05Z"/><g transform="translate(-.16 -.44)"><circle cx="13.17" cy="8" r=".96" fill="currentColor" stroke="none"/><path d="M10.85 10.82h1.84l-1.36 4.45q-.16.65.62.4l.96-.41" stroke-width="1.24"/></g></svg>');
  dock.append(group,help);

  const labelTrigger = $("plotAtomLabelBtn");
  const sections = new Map();
  const toggles = new Map();
  const ranges = new Map();
  let open = null;
  let pending = null;
  let queuedSync = false;

  function panel(trigger, title, className) {
    const p = document.createElement("div");
    p.id = trigger.id + "Panel";
    p.className = "pqvViewportPanel " + className;
    p.hidden = true;
    p.setAttribute("role", "group");
    p.setAttribute("aria-label", title);
    trigger.setAttribute("aria-controls", p.id);
    trigger.setAttribute("aria-expanded", "false");
    trigger.onclick = () => show(open === trigger ? null : trigger);
    sections.set(trigger,p);
    plot.append(p);
    return p;
  }

  function show(trigger, focus = false) {
    const prior = open;
    if(trigger && dock.classList.contains("pqvViewportCompact") && !group.contains(trigger))overflowOpen=false;
    open = trigger;
    for (const [b,p] of sections) {
      p.hidden = b !== trigger;
      b.setAttribute("aria-expanded",String(b === trigger));
    }
    if (trigger === cell) {
      syncRepDraft();
      updateCreateState();
    }
    if (trigger === openMenu) showDemoOptions(false);
    if (trigger === exportMenu) window.pqvStructureExport?.sync();
    if (trigger === help) populateLegend();
    sync();
    position();
    if (focus && prior) (group.hidden && group.contains(prior) ? help : prior).focus();
  }

  function position() {
    const rect = plot.getBoundingClientRect();
    // All desktop icons share one row; keep the six primary touch targets on narrow plots.
    const compact = rect.width < 596 || window.innerWidth < 600;
    dock.classList.toggle("pqvViewportCompact", compact);
    const room = rect.width - dock.offsetLeft - 10;
    dock.style.setProperty("--pqv-quick-room",Math.max(44, Math.floor(room)) + "px");
    updateOverflow();
    if (!open) return;
    const fromOverflow = compact && group.contains(open);
    const anchor = fromOverflow && !group.hidden ? group : dock;
    const p = sections.get(open), g = anchor.getBoundingClientRect();
    const a = (fromOverflow && group.hidden ? more : open).getBoundingClientRect();
    p.style.left = Math.max(8, Math.min((a.left - rect.left) - 5, rect.width - p.offsetWidth - 10)) + "px";
    p.style.bottom = Math.max(55, rect.bottom - g.top + 7) + "px";
    p.style.maxHeight = Math.max(40, g.top - rect.top - 14) + "px";
  }

  function display(id, value) {
    if (id === "polyOpacity") return window.pqcaLocalPolySettings?.("polyhedra.setting.polyOpacity",{value:Math.min(1,value)});
    const input = $(id);
    if (!input || !window.pqcaLocalDisplay) return false;
    if (input.type === "checkbox") input.checked = value;
    else input.value = String(value);
    return window.pqcaLocalDisplay(input);
  }

  const openMenu = button("pqvQuickOpen","Open",plotQuickIcon("open"));
  const viewMenu = button("pqvQuickView","View",plotQuickIcon("view"));
  const exportMenu = button("pqvQuickExport","Export",plotQuickIcon("export"));
  const more = button("pqvQuickMore","More plot tools",plotQuickIcon("more"));
  more.setAttribute("aria-controls",group.id);
  more.setAttribute("aria-expanded","false");
  dock.insertBefore(openMenu,group);
  dock.insertBefore(viewMenu,group);
  dock.insertBefore(more,group);
  function menuAction(panel,label,action,icon) {
    const item = document.createElement("button");
    item.type = "button";
    decorateQuickRow(item,label,icon);
    item.onclick = () => { action(); show(null,true); };
    panel.append(item);
    return item;
  }
  const labelModes = [
    ["none", "Off", ''],
    ["symbol", "Element", '<text x="12" y="16" font-size="12">C</text>'],
    ["number", "Number", '<text x="12" y="16" font-size="12">2</text>'],
    ["both", "Both", '']
  ];
  const labelPanel = panel(labelTrigger,"Atom labels","pqvLabelPanel");
  const labelChoices = new Map();
  for (const [mode,caption,content] of labelModes) {
    const icon = mode === "both" ? plotQuickIcon("labelC2") :
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/>' +
      (mode === "none" ? '<path d="M6 18 18 6"/>' : content) + '</svg>';
    const choice = button("pqvLabel-"+mode,caption,icon);
    const text = document.createElement("span");
    text.textContent = caption;
    choice.append(text);
    choice.onclick = () => { setAtomLabelQuickMode(mode); show(null,true); };
    labelChoices.set(mode,choice);
    labelPanel.append(choice);
  }

  const quickIcon = paths => '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';
  const exportIcon = quickIcon;
  function addQuickHeading(parent,label){
    const el=document.createElement("div");
    el.className="pqvExportMenuTitle";
    el.textContent=label;
    parent.append(el);
  }
  function decorateQuickRow(button,label,icon){
    button.className="pqvQuickMenuRow";
    if(icon)button.insertAdjacentHTML("afterbegin",icon);
    const caption=document.createElement("span");
    caption.textContent=label;
    button.append(caption);
  }
  const openPanel = panel(openMenu,"Open","pqvActionMenu pqvCompactMenu");
  const openOptions = document.createElement("div");
  const demoOptions = document.createElement("div");
  openOptions.className = demoOptions.className = "pqvDemoMenuPage";
  demoOptions.id = "pqvDemoOptions";
  demoOptions.hidden = true;
  openPanel.append(openOptions,demoOptions);
  addQuickHeading(openOptions,"Open");
  menuAction(openOptions,"Open files",() => $("fpOpenFilesBtn").click(),plotQuickIcon("open"));
  const play=quickIcon('<path d="m9 5 11 7-11 7z" stroke-linejoin="round"/>');
  const demoEntry = document.createElement("button");
  demoEntry.type = "button";
  decorateQuickRow(demoEntry,"Demo",play);
  demoEntry.setAttribute("aria-controls",demoOptions.id);
  demoEntry.setAttribute("aria-expanded","false");
  const back = document.createElement("button");
  back.type = "button";
  decorateQuickRow(back,"Back",quickIcon('<path d="m14 6-6 6 6 6"/>'));
  openOptions.append(demoEntry);
  demoOptions.append(back);
  menuAction(demoOptions,"Molecule",() => $("demoBtn").click(),icons.atoms);
  menuAction(demoOptions,"Polyhedra · MgAl₂O₄",() => loadPolyhedraDemo(),icons.cell);
  function showDemoOptions(show, focus = false){
    demoOptions.hidden = !show;
    openOptions.hidden = show;
    demoEntry.setAttribute("aria-expanded",String(show));
    position();
    if(focus)(show ? back : demoEntry).focus({preventScroll:true});
  }
  demoEntry.onclick = () => showDemoOptions(true,true);
  back.onclick = () => showDemoOptions(false,true);
  openPanel.addEventListener("keydown",event => {
    if(event.key !== "Escape" || demoOptions.hidden)return;
    event.preventDefault();
    event.stopPropagation();
    showDemoOptions(false,true);
  });

  const viewPanel = panel(viewMenu,"View","pqvActionMenu pqvCompactMenu pqvViewQuickMenu");
  addQuickHeading(viewPanel,"View");
  menuAction(viewPanel,"Fit view",() => $("fitView").click(),quickIcon('<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/><circle cx="12" cy="12" r="1.5"/>'));
  menuAction(viewPanel,"Reset camera",() => $("resetCamera").click(),'<svg viewBox="0 0 48 48" width="17" height="17" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 23h7l3-4h12l3 4h5v17H9z"/><circle cx="24" cy="31.5" r="4.5"/><path d="M38 15A17 17 0 0 0 13 12"/><path d="M8 17 11 7 18 14z" fill="currentColor" stroke="none"/></svg>');
  const gizmoSettings = document.createElement("div");
  gizmoSettings.className = "pqvGizmoSettings";
  gizmoSettings.innerHTML = '<label for="plotGizmoSize">'+quickIcon('<path d="M12 12V4m0 8-7 4m7-4 7 4"/><circle cx="12" cy="12" r="1.25" fill="currentColor"/>')+'<span>Gizmo size</span></label><output id="plotGizmoSizeValue" for="plotGizmoSize"></output><button type="button" id="plotGizmoAuto">Auto</button><input id="plotGizmoSize" type="range" min="56" max="112" step="1">';
  viewPanel.append(gizmoSettings);
  window.pqvBindPlotGizmoSize();

  const exportPanel = panel(exportMenu,"Export","pqvActionMenu pqvExportMenu");
  const exportHeading = document.createElement("div");
  exportHeading.className="pqvExportMenuTitle";
  exportHeading.textContent="Export";
  exportPanel.append(exportHeading);
  function exportRow(label,icon,source){
    const row=document.createElement("div");
    row.className="pqvExportMenuRow";
    const item=document.createElement("button");
    item.type="button";
    item.className="pqvExportMenuMain";
    item.setAttribute("aria-label","Export "+label);
    const caption=document.createElement("span");
    caption.textContent=label;
    item.insertAdjacentHTML("afterbegin",icon);
    item.append(caption);
    item.onclick=()=>{ $(source).click();show(null,true); };
    row.append(item);
    exportPanel.append(row);
    return [row,item];
  }
  const [pngRow]=exportRow("PNG",exportIcon('<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="9" r="1.2"/><path d="m4 16 4-4 3 3 3.5-4 5.5 5.5"/>'),"exportPNG");
  const pngScale=$("pngScale");
  pngScale.classList.add("pqvExportMenuScale");
  pngScale.setAttribute("aria-label","PNG scale");
  for(const option of pngScale.options)option.textContent=option.value+"×";
  pngRow.append(pngScale);
  exportRow("Config",exportIcon('<path d="M6 4v16M12 4v16M18 4v16M3.8 9h4.4m1.6 6h4.4m1.6-7h4.4"/>'),"exportCfg");
  const [structureRow,structureAction]=exportRow("Structure",icons.atoms,"pqvStructureExportDownload");
  structureRow.classList.add("pqvExportMenuStructure");
  const formatSource=$("pqvStructureExportFormat");
  const format=formatSource.cloneNode(true);
  format.id="pqvQuickStructureFormat";
  format.className="pqvExportMenuFormat";
  format.setAttribute("aria-label","Structure file format");
  const glyph=quickIcon('<path d="M12 4v10m-4-4 4 4 4-4M5 16v3h14v-3"/>');
  structureAction.insertAdjacentHTML("beforeend",glyph);
  structureRow.append(format);
  const exportStatus=document.createElement("div");
  exportStatus.className="pqvExportMenuStatus";
  exportStatus.id="pqvQuickStructureStatus";
  exportStatus.setAttribute("role","status");
  structureAction.setAttribute("aria-describedby",exportStatus.id);
  exportPanel.append(exportStatus);
  format.addEventListener("change",()=>{
    formatSource.value=format.value;
    formatSource.dispatchEvent(new Event("change",{bubbles:true}));
  });
  function syncQuickExport(){
    const source=$("pqvStructureExportDownload");
    const note=$("pqvStructureExportStatus");
    format.value=formatSource.value;
    structureAction.disabled=source.disabled;
    structureAction.setAttribute("aria-label",source.textContent+" structure");
    exportStatus.textContent=note.hidden?"":note.textContent;
    exportStatus.hidden=!exportStatus.textContent;
  }
  window.addEventListener("pqv-structure-export-sync",syncQuickExport);
  syncQuickExport();
  // Action sources are permanently non-rendered; move only visible controls into their final dock.

  const titleDock = $("pqcaPanelToggleDock");
  const maximize = $("toggleChromeBtn");
  const keyboard = $("shortcutsBtn");
  if (titleDock) {
    keyboard.classList.add("pqcaPanelIconBtn");
    keyboard.innerHTML = plotQuickIcon("keyboard");
    keyboard.title = "Keyboard shortcuts";
    keyboard.setAttribute("aria-label",keyboard.title);
    keyboard.setAttribute("aria-haspopup","dialog");
    maximize.classList.add("pqcaPanelIconBtn");
    titleDock.prepend(maximize,keyboard);
  }
  // Keep original handlers and reuse the very same controls in the overflow.
  const mobileItems = [[exportMenu,"Export"],...toolbarItems];
  for (const [btn,label] of mobileItems) {
    const wrapper = document.createElement("span");
    wrapper.className = "pqvOverflowItem";
    const caption = document.createElement("span");
    caption.textContent = ({pqvQuickBZ:"BZ",plotLatticeBtn:"Lattice",pqvQuickOpacity:"Opacity"})[btn.id] || label;
    caption.setAttribute("aria-hidden","true");
    wrapper.append(btn,caption);
    wrapper.addEventListener("click",e=>{if(e.target===wrapper)btn.click();});
    group.append(wrapper);
  }
  let overflowOpen = false;
  function updateOverflow() {
    const compact = dock.classList.contains("pqvViewportCompact");
    group.hidden = compact && !overflowOpen;
    more.setAttribute("aria-expanded",String(compact && overflowOpen));
    more.setAttribute("aria-label",overflowOpen?"Fewer plot tools":"More plot tools");
    more.title = more.getAttribute("aria-label");
  }
  function setOverflow(on,refocus=false) {
    overflowOpen = on;
    if (!on && open && group.contains(open)) show(null);
    updateOverflow();
    position();
    if(refocus)more.focus();
  }
  more.onclick = () => {if(open)show(null);setOverflow(!overflowOpen);};

  const cPanel = panel(cell, "Supercell", "pqvCellPanel");
  const repDraft = repIds.map((id,i) => {
    const row = document.createElement("div");
    row.className = "pqvQuickStep";
    const label = document.createElement("label");
    label.textContent = axes[i];
    label.htmlFor = "pqvDraft" + id;
    const input = document.createElement("input");
    input.id = label.htmlFor;
    input.type = "text";
    input.inputMode = "numeric";
    input.maxLength = 1;
    input.value = "1";
    const minus = button("", "Decrease " + axes[i], "−");
    const plus = button("", "Increase " + axes[i], "+");
    const step = delta => {
      const value = /^[1-8]$/.test(input.value) ? input.value : readRepDims()[i];
      syncRepDraft();
      input.value = String(repValue(value, delta));
      applyRepPreview();
    };
    minus.onclick = () => step(-1);
    plus.onclick = () => step(1);
    input.oninput = applyRepPreview;
    input.onblur = () => { syncRepDraft(); updateCreateState(); };
    row.append(label,minus,input,plus);
    cPanel.append(row);
    return input;
  });
  const create = document.createElement("button");
  create.type = "button";
  create.className = "pqvQuickCreate";
  create.textContent = "Create";
  create.title = "Create a larger editable structure";
  const actions = document.createElement("div");
  actions.className = "pqvQuickCellActions";
  actions.append(create);
  cPanel.append(actions);
  function repValue(value, delta = 0) {
    return Math.max(1, Math.min(8, (Math.trunc(Number(value)) || 1) + delta));
  }
  function readRepDims() {
    const c = window.PQCA?.LegacyBridge?.getState()?.config;
    return repIds.map(id => repValue(c?.[id] ?? $(id)?.value));
  }
  function syncRepDraft() {
    const dims = readRepDims();
    repDraft.forEach((input,i) => { input.value = String(dims[i]); });
  }
  function validRepDraft() {
    return repDraft.every(e => /^[1-8]$/.test(e.value));
  }
  function updateCreateState() {
    create.disabled = !validRepDraft() || repDraft.every(e => e.value === "1");
  }
  function applyRepPreview() {
    if (validRepDraft()) {
      const dims = repDraft.map(e => Number(e.value));
      const prior = readRepDims();
      if (dims.some((n,i) => n !== prior[i]) && !window.pqvQuickDisplaySupercell?.(dims)) syncRepDraft();
    }
    updateCreateState();
  }
  create.onclick = () => {
    if (validRepDraft() && window.pqvQuickCreateSupercell?.(repDraft.map(e => Number(e.value)))) show(null,true);
  };

  function toggle(p,id,label,apply = value => display(id,value)) {
    const row = document.createElement("label");
    row.className = "pqvQuickToggle";
    const caption = document.createElement("span");
    caption.textContent = label;
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("role","switch");
    input.onchange = () => { apply(input.checked); sync(); };
    row.dataset.control = id;
    row.append(input,caption);
    p.append(row);
    toggles.set(id,input);
  }

  function range(p, id, label, max, step, multiplier, unit, optional, commitOnly = false) {
    const row = document.createElement("div");
    row.className = "pqvQuickRange";
    row.dataset.control = id;
    const entry = document.createElement("label");
    entry.className = "pqvQuickNumber";
    const number = document.createElement("input");
    number.type = "number";
    number.inputMode = "decimal";
    number.setAttribute("aria-label",label + " value");
    const slider = document.createElement("input");
    slider.type = "range";
    slider.id = "pqvQuickRange-" + id;
    slider.setAttribute("aria-label",label);
    const decimals = String(step).split(".")[1]?.length ?? 0;
    for (const e of [number, slider]) {
      e.min = "0";
      e.max = String(max);
      e.step = String(step);
    }
    entry.append(number,document.createTextNode(unit));
    row.append(slider,entry);
    p.append(row);
    const commit = n => {
      if (Number.isFinite(n) && n >= 0) display(id,n / multiplier);
      sync();
    };
    if (commitOnly) {
      const output = () => {
        number.value = slider.valueAsNumber.toFixed(decimals);
        slider.style.setProperty("--pqv-fill",(100 * slider.valueAsNumber / Number(slider.max)) + "%");
      };
      let editing = false;
      slider.addEventListener("pointerdown", () => { editing = true; });
      slider.addEventListener("pointercancel", () => { editing = false; sync(); });
      slider.addEventListener("lostpointercapture", () => { editing = false; });
      slider.oninput = output;
      slider.onchange = () => { editing = false; commit(slider.valueAsNumber); };
      slider.isQuickDraft = () => editing;
    } else slider.oninput = () => commit(slider.valueAsNumber);
    number.onchange = () => commit(number.valueAsNumber);
    number.onkeydown = e => { if (e.key === "Enter") number.blur(); };
    ranges.set(id,{row, number, slider, max, multiplier, decimals, optional});
    return row;
  }
  const aPanel = panel(atoms,"Atom/Bonds","pqvAtomsPanel");
  toggle(aPanel,"showAtoms","Atoms");
  range(aPanel,"atomScale","Atom scale",2,.05,1,"×","showAtoms");
  toggle(aPanel,"showBonds","Bonds");
  range(aPanel,"bondWorldRadius","Bond radius",.30,.01,1,"Å","showBonds");
  const factorLabel = document.createElement("label");
  factorLabel.className = "pqvQuickFactorLabel";
  factorLabel.htmlFor = "pqvQuickRange-bondFactor";
  factorLabel.textContent = "Bond factor";
  aPanel.append(factorLabel);
  range(aPanel,"bondFactor","Bond factor",3,.05,1,"×","showBonds",true);
  toggle(aPanel,"showPolyhedra","Polyhedra",value =>
    window.pqcaLocalPolySettings?.("polyhedra.setting.showPolyhedra",{value}));
  const periodic = document.createElement("div");
  periodic.className = "pqvQuickPeriodic";
  periodic.setAttribute("role","group");
  periodic.setAttribute("aria-labelledby","pqvQuickPeriodicHeading");
  const periodicHeading = document.createElement("span");
  periodicHeading.id = "pqvQuickPeriodicHeading";
  periodicHeading.textContent = "Periodic";
  periodic.append(periodicHeading);
  const periodicButtons = new Map();
  const cellGlyph = body => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+body+'</svg>';
  for (const [id,caption,label,glyph] of [
    ["addBoundaryAtoms","Atoms","Add boundary atoms",'<path d="M13.5 4.5H4.5v15h9V4.5Z" opacity=".75"/><circle cx="8.9" cy="12" r="1.78" fill="currentColor" stroke="none"/><circle cx="18.4" cy="12" r="2.05"/>'],
    ["bondComplete","Bonds","Bond complete",'<path d="M13.5 4.5H4.5v15h9v-4m0-11v4" opacity=".75"/><path d="M10.6 12h6.1"/><circle cx="8.9" cy="12" r="1.78" fill="currentColor" stroke="none"/><circle cx="18.7" cy="12" r="2"/>']
  ]) {
    const control = button("pqvQuickPeriodic-"+id,label,cellGlyph(glyph));
    const text = document.createElement("span");
    text.textContent = caption;
    control.setAttribute("role","switch");
    control.append(text);
    control.onclick = () => { $(id)?.click(); sync(); };
    periodicButtons.set(id,control);
    periodic.append(control);
  }
  toggle(periodic,"polyOutsideAtoms","Polyhedra atoms",value =>
    window.pqcaLocalPolySettings?.("polyhedra.setting.polyRuleDisplay",{value:"outsideAtoms:"+(value?1:0)}));
  toggle(periodic,"dimAddedPeriodicAtoms","Dim added atoms",value => {
    const input=$("dimAddedPeriodicAtoms");
    if(input&&input.checked!==value)input.click();
  });
  aPanel.append(periodic);
  const opacityPanel = panel(opacity,"Opacity","pqvOpacityPanel");
  const opacityRange = (id,caption,commitOnly=false) => {
    const row = range(opacityPanel,id,caption+" opacity",100,1,100,"%",null,commitOnly);
    const label = document.createElement("label");
    label.className = "pqvQuickOpacityLabel";
    label.htmlFor = "pqvQuickRange-"+id;
    label.textContent = caption;
    row.prepend(label);
  };
  opacityRange("structureOpacity","Structure");
  opacityRange("polyOpacity","Polyhedra",true);

  const helpPanel = panel(help,"Toolbar icons","pqvViewportLegend");
  const legend = document.createElement("ul");
  legend.className = "pqvViewportLegendList";
  helpPanel.append(legend);
  const toggleLegend = help.onclick;
  help.onclick = event => {
    toggleLegend();
    if (open === help && event.detail === 0) {
      legend.querySelector("button:not(:disabled)")?.focus({preventScroll:true});
    }
  };
  function populateLegend() {
    legend.replaceChildren(...[[openMenu,"Open"],[viewMenu,"View"],...mobileItems].map(([control,label]) => {
      const row = document.createElement("li");
      const icon = document.createElement("span");
      icon.className = "pqvViewportLegendIcon";
      icon.setAttribute("aria-hidden","true");
      if (control.classList.contains("plotQuickBtn")) icon.classList.add("pqvViewportLegendLegacy");
      const glyph = control.querySelector("svg");
      if (glyph) icon.append(glyph.cloneNode(true));
      const action = document.createElement("button");
      action.type = "button";
      action.disabled = control.disabled;
      action.append(icon,document.createTextNode(label));
      action.onclick = () => {
        if (control.disabled) return;
        show(null);
        (group.hidden && group.contains(control) ? help : control).focus({preventScroll:true});
        control.click();
      };
      row.append(action);
      return row;
    }));
  }

  // Replication keeps the original panel's live display semantics.
  for (const [i,id] of repIds.entries()) {
    const input = $(id);
    if (!input) continue;
    const wrap = document.createElement("span");
    wrap.className = "pqvReplicationStepper";
    const minus = button("", "Decrease " + axes[i] + " replication", "−");
    const plus = button("", "Increase " + axes[i] + " replication", "+");
    const update = d => {
      const prior = window.PQCA?.LegacyBridge?.getState()?.config?.[id] ?? input.value;
      display(id,repValue(prior,d));
      sync();
    };
    minus.onclick = () => update(-1);
    plus.onclick = () => update(1);
    input.before(wrap);
    wrap.append(minus,input,plus);
  }

  // The setting changes glyphs only; default sizes, round shapes and handlers stay in place.
  const appearance = $("structureRenderer")?.closest(".grp");
  if (appearance) {
    const label = document.createElement("label");
    label.className = "pqvViewportFormat";
    label.append(document.createTextNode("Button style "));
    const style = document.createElement("select");
    style.id = "pqvModeButtonStyle";
    style.innerHTML = '<option value="text">Text</option><option value="icons">Icons</option>';
    const grid = appearance.querySelector(".grid") || appearance;
    grid.append(label);
    label.append(style);
    try { if (localStorage.getItem(formatKey) === "icons") style.value = "icons"; } catch {}
    // Adapted from Hugeicons TextToImageIcon 4.3.0 (MIT).
    // See LICENSES/Hugeicons-MIT.txt for the upstream notice.
    const styleToggle = button("pqvToggleCommandStyle", "Show command icons",
      "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g transform=\"translate(3.9 4.5) scale(.8)\" stroke-width=\"1.65\"><path d=\"M4.5 16L7.96969 12.5303C8.30925 12.1908 8.7698 12 9.25002 12C9.73023 12 10.1908 12.1908 10.5303 12.5303L12.5858 14.5858C13.2525 15.2525 13.5858 15.5858 14 15.5858C14.4142 15.5858 14.7476 15.2525 15.4142 14.5858L15.9697 14.0303C16.3093 13.6908 16.7698 13.5 17.25 13.5C17.7302 13.5 18.1908 13.6908 18.5304 14.0303L20.5 16\"/><path d=\"M16.5 9C16.7761 9 17 8.77614 17 8.5C17 8.22386 16.7761 8 16.5 8M16.5 9C16.2239 9 16 8.77614 16 8.5C16 8.22386 16.2239 8 16.5 8M16.5 9V8\"/><path d=\"M4 13C4 16.7712 4 18.6569 5.17157 19.8284C6.34315 21 8.22876 21 12 21H13C16.7712 21 18.6569 21 19.8284 19.8284C21 18.6569 21 16.7712 21 13V12C21 8.22876 21 6.34315 19.8284 5.17157C18.6569 4 16.7712 4 13 4\"/></g><circle cx=\"6.65\" cy=\"6.55\" r=\"5.4\" stroke-width=\"1.3\"/><g transform=\"translate(2.305 2.205) scale(.79)\" stroke-width=\"1.72\"><path d=\"M5.5 2.5V9M5.5 9H4M5.5 9H7M9 3C9 2.44772 8.55228 2 8 2H3C2.44772 2 2 2.44772 2 3\"/></g></svg>");
    styleToggle.className = "modeBtn pqvModeHasGlyph";
    $("modeBtnR")?.after(styleToggle);
    styleToggle.addEventListener("click", () => {
      style.value = style.value === "icons" ? "text" : "icons";
      style.dispatchEvent(new Event("change", {bubbles:true}));
    });
    const write = () => {
      const action = style.value === "icons" ? "Show command names" : "Show command icons";
      styleToggle.title = action;
      styleToggle.setAttribute("aria-label",action);
      modeIds.forEach((id,i) => {
        const b = $(id);
        if (!b) return;
        if (!b.dataset.pqvOriginalLabel) b.dataset.pqvOriginalLabel = b.textContent;
        b.setAttribute("aria-label",b.title || b.dataset.pqvOriginalLabel);
        if (style.value === "icons") {
          b.classList.add("pqvModeHasGlyph");
          b.innerHTML = icons.modes[i];
        } else {
          b.classList.remove("pqvModeHasGlyph");
          b.textContent = b.dataset.pqvOriginalLabel;
        }
      });
    };
    style.onchange = () => {
      try { localStorage.setItem(formatKey,style.value); } catch {}
      write();
    };
    write();
  }

  function bzEnabled() {
    const api = window.pqcaPluginExecutionEnabled;
    return !api || (api("reciprocal") && api("brillouin-zone"));
  }
  function bzShown() {
    return bzEnabled() && [
      ["twoDUseDetachedLayer","twoDDetachedBZPanel"],
      ["threeDBZUseDetachedLayer","threeDDetachedBZPanel"]
    ].some(([input,panelId]) => {
      const layer = $(panelId);
      return $(input)?.checked && layer && !layer.hidden && layer.style.display !== "none";
    });
  }
  function sync() {
    const c = window.PQCA?.LegacyBridge?.getState()?.config;
    if (c) {
      for (const [id,b] of periodicButtons) {
        const source = $(id);
        b.disabled = !source || source.disabled;
        b.setAttribute("aria-checked",String(Boolean(c[id])));
      }
      for (const [id,e] of toggles) {
        if (id === "showPolyhedra") {
          e.disabled = !polyhedraEnabled();
          e.checked = !e.disabled && Boolean(pqvPolyEnsureState().config.enabled);
          e.closest("label").title = e.disabled ? "Enable the Polyhedra plugin first" : "";
        } else if(id==="polyOutsideAtoms") {
          e.disabled = !polyhedraEnabled();
          e.checked = !e.disabled && !!pqvPolyEnsureState().config.ruleSet?.outsideAtoms;
        } else e.checked = Boolean(c[id]);
      }
      for (const [id,r] of ranges) {
        if (r.slider.isQuickDraft?.()) continue;
        const poly = id === "polyOpacity";
        const value = Number(poly ? pqvPolyEnsureState().config.opacity : c[id]) * r.multiplier;
        if (!Number.isFinite(value)) continue;
        const max = Math.max(r.max, value);
        r.row.hidden = id === "bondWorldRadius" && c.bondStyle === "line";
        r.slider.disabled = r.number.disabled = poly ? !polyhedraEnabled() : Boolean(r.optional && !c[r.optional]);
        if (r.slider.max !== String(max)) r.slider.max = String(max);
        if (id === "bondFactor") r.number.removeAttribute("max");
        else if (r.number.max !== String(max)) r.number.max = String(max);
        r.slider.value = String(value);
        if (document.activeElement !== r.number) r.number.value = value.toFixed(r.decimals);
        r.slider.style.setProperty("--pqv-fill",(100 * value / max) + "%");
      }
    }
    if (open === labelTrigger) {
      const selected = currentAtomLabelQuickMode();
      for (const [mode,choice] of labelChoices) choice.setAttribute("aria-pressed",String(mode === selected));
    }
    bz.setAttribute("aria-pressed",String(bzShown()));
    bz.setAttribute("aria-busy",String(Boolean(pending)));
  }
  function scheduleSync() {
    if (queuedSync) return;
    queuedSync = true;
    requestAnimationFrame(() => { queuedSync = false; sync(); });
  }
  function say(message) {
    if (typeof msg === "function") msg(message);
  }
  function placeQuickBZ(kp) {
    const is3D = String(kp?.dimensionality).toUpperCase() === "3D";
    const layer = $(is3D ? "threeDDetachedBZPanel" : "twoDDetachedBZPanel");
    if (!layer) return;
    const plotRect = plot.getBoundingClientRect();
    const tray = group.getBoundingClientRect();
    const edge = 10;
    const widthLimit = plot.clientWidth < 540 ? Math.round(plot.clientWidth * .58) : plot.clientWidth - 2 * edge;
    const size = Math.min(Math.max(1, widthLimit), is3D ? 330 : 300);
    const right = plotRect.left + plot.clientLeft + plot.clientWidth - edge;
    const aboveToolbar = right - size - 2 < tray.right + 6;
    const bottom = aboveToolbar ? Math.ceil(plotRect.top + plot.clientTop + plot.clientHeight - tray.top + 7) : edge;
    const height = Math.min(size, Math.max(1, plot.clientHeight - bottom - edge - 2));
    Object.assign(layer.style, {
      left:"", top:"", right:edge + "px", bottom:bottom + "px",
      width:Math.max(1, size - 2) + "px", height:height + "px"
    });
    if (is3D) window.PQCA.BZ3DDetachedLayer.drawLayer();
    else window.PQCA.ReciprocalIntegrationPlugin.drawDetachedLayer();
  }
  bz.onclick = async () => {
    if (open) show(null);
    const C = window.PQCA, R = C?.ReciprocalState;
    if (pending) {
      pending = null;
      sync();
      return;
    }
    if (!bzEnabled()) { say("Enable Reciprocal Space and Brillouin zone first."); return; }
    if (!R?.panelGenerate) { say("Brillouin zone is not ready."); return; }
    if (bzShown()) {
      try {
        for (const [id,action] of [["twoDUseDetachedLayer","clear2"],["threeDBZUseDetachedLayer","clear3"]]) {
          if ($(id)?.checked) R.panelAction(action);
        }
      } catch (error) { say(error.message); }
      sync();
      return;
    }
    const owner = window.pqcaValidatedOwner, ticket = {};
    const revision = JSON.stringify(owner?.readRevision());
    const valid = () => pending === ticket && bzEnabled() &&
      (typeof pqcaReadAnalysisAvailable !== "function" || pqcaReadAnalysisAvailable()) &&
      revision === JSON.stringify(owner?.readRevision());
    pending = ticket;
    sync();
    try {
      if (!valid()) throw Error("Finish the current operation first.");
      const kp = await R.panelGenerate(null, valid);
      if (pending === ticket) placeQuickBZ(kp);
    } catch (error) {
      if (pending === ticket) say(error.message);
    } finally {
      if (pending === ticket) pending = null;
      sync();
    }
  };

  // Watch the BZ windows, not their high-frequency labels or drawing content.
  const bzStyles = new MutationObserver(scheduleSync);
  function observeLayers() {
    bzStyles.disconnect();
    for (const id of ["twoDDetachedBZPanel","threeDDetachedBZPanel"]) {
      const layer = $(id);
      if (layer) bzStyles.observe(layer,{attributes:true,attributeFilter:["style","hidden"]});
    }
    scheduleSync();
  }
  const children = new MutationObserver(observeLayers);
  children.observe(plot,{childList:true});
  document.addEventListener("change",scheduleSync);
  document.addEventListener("pointerdown",e => {
    if (open && !sections.get(open).contains(e.target) && !dock.contains(e.target)) show(null);
    if(overflowOpen && !dock.contains(e.target) && !(open&&sections.get(open).contains(e.target)))setOverflow(false);
  },true);
  document.addEventListener("keydown",e => {
    if (e.key === "Escape" && open === openMenu && !demoOptions.hidden && demoOptions.contains(e.target)) return;
    if (e.key === "Escape" && open && (sections.get(open).contains(e.target) || dock.contains(e.target))) {
      e.preventDefault();
      e.stopPropagation();
      show(null,true);
    }else if(e.key==="Escape" && overflowOpen && dock.contains(e.target)){
      e.preventDefault();e.stopPropagation();setOverflow(false,true);
    }
  },true);
  new ResizeObserver(position).observe(plot);
  window.addEventListener("resize",position);
  window.pqvViewportQuickSync = scheduleSync;
  // The common fit transaction measures the final header after mounting.
  pqvRequestLayoutFit();
  observeLayers();
  position();
})();
