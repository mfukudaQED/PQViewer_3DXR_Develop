# PQViewer 3DXR — A6 Scientific Plugin Preview

**DEVELOPMENT TEST VERSION · plugin-preview-v2-12**

This is an independent scientific viewer test build, not a stable release or formal scientific acceptance.

## Start

Open this deployment's own root over HTTPS, or serve this directory on localhost with `python3 -m http.server 8000 --bind 127.0.0.1`.
The root opens the inherited [3D viewer](viewer3d/preview/index.html). Do not use file://.

## What's new in U1

- Open **Plugins** using the button to the right of Control Panel in the upper-right dock. Use the functional groups to reorder Core panels and plugins. Core panels have no switches; built-in service switches control visibility and independent plugin switches control execution. Enable all / Disable all affect independent plugins only. Drag a grip or use the up/down buttons to change the Control Panel order; Reset order restores the default. Main visibility and order persist locally. OFF hides the corresponding settings even during search. Field contains Isosurface, Slice and the other existing Field tools.
- Basic, Advanced and Expert remain in Control Panel and progressively disclose the existing settings. Atom symbols scale with the projected radius, and the combined symbol/index mode uses a subscript. All checked + Expert gives access to the inherited controls.
- Built-in switches affect visibility only. Independent plugin OFF stops owned computation and releases derived drawing resources while retaining source data and settings; active protected sessions must be closed first.
- In U6, Main and Control popout share presentation preferences. Slice has its own detail selector.
- Standard Builder, Selection, shared source loading and the other inherited controls remain available.

Use local XYZ/CIF, Cube and supported FieldCube files. Open auxiliary windows through Main. Retain original scientific data and check units and results independently. For Slice, wait for Full before exporting PNG.

## U2–U5: scientific editing and analysis

- Load Cube / FieldCube data, then edit the atomic structure with the existing Builder. The grid lattice and origin are independent of the editable structure. Structure Undo / Redo retains the field data.
- Save and restore supported composite Views with Field, Structure Crop, Selection and Polyhedra. Keep the original input files for strict View restoration.
- Lagrange, Surface sites, Objects, Symmetry and OpenMX MD are registered with the existing plugin host. The established controls and scientific algorithms are retained.
- OpenMX MD supports the existing playback and physical overlays; Restore returns to the original structure and Keep commits a single history entry.
- The Control popout supports Lagrange surface/point operations and Structure Crop. Stale Lagrange results are hidden after structure edits; rebuild with the current structure before exporting, or Undo to the matching geometry.

## U6: plugin hierarchy and shared Control settings

- Built-in features and independent plugins organize the existing controls and share the host.
- Polyhedra lighting is under Polyhedra. Basic / Advanced / Expert progressively disclose settings.
- Main and the Control popout share plugin visibility, ordering and detail level. Visibility and order persist locally; detail level is session-only. Slice retains its own detail selector.
- Additional existing settings synchronize through Main, including representative rapid setting changes. Changing the 3D BZ neighbor range in the popout rebuilds the zone from an existing 3D k-path. Dynamic Field/Lagrange choices follow Main.
- Speck P1 sender is included; a compatible independent receiver is required. Live Sync is unavailable.

## A4: expanded scientific plugin operations

| Feature | What to try |
| --- | --- |
| Plugin visibility | Functional groups include always-available Core panels and switchable plugins; parent OFF preserves child preferences. Main and Control share settings. |
| Local analysis | Build Neighbor Graph, select coordination shells, export CSV/JSON; analyze a selected atom with Local Symmetry Lens. |
| Reciprocal space | Generate 2D and 3D BZ independently, display both, and export each dimensional result. |
| Band unfolding | Find and select reference candidates, show mapping and reference cell, preview/export supported formats. |
| Lagrange | Build a pair surface, select Cube/FieldCube quantity and sampling, integrate and export CSV. |
| View / PNG | Restore supported analysis displays from matching source files, including dual BZ and Crop; Main PNG includes supported analysis overlays. |

Save the original input files alongside View JSON. Config saves defaults and does not launch analyses. After changing scientific inputs, regenerate stale results. Lagrange integration is scalar surface integration, not normal flux.

## A4 revision 02: Control Panel

Basic, Advanced and Expert remain visible directly below the Control Panel header while scrolling. Use the magnifying glass next to Collapse all to open Search functions; click again to close and clear the filter. Ctrl+/ (Cmd+/) also opens search. Main and Control popout support these controls. The Greek tau in Lagrange points (τ=0) uses a local font fallback; other UI fonts are unchanged.

## A4 revision 03: viewport, plugin hierarchy and OpenMX

The main viewer fits the viewport without the former page-bottom blank scroll region. Individual panels retain scrolling. Basic, Advanced, Expert and Plugins controls initialize independently of plugin registration. Expand a parent row to reveal its subplugins; expansion and ON/OFF are independent, and the tree state persists locally. Parent labels are bold and larger; child and grandchild labels use progressively deeper indentation.

Open OpenMX .dat or .dat# structure inputs through the existing file input or drag and drop. The geometry reader supports Ang, AU and FRAC positions, Ang/AU lattice vectors, nonorthogonal cells and supported species aliases. NEGF-specific inputs and running OpenMX calculations are outside this geometry reader. Existing file and atom limits apply; real-device Safari and all OpenMX dialects remain unverified.

## A4 revision 04: OpenMX initial spin and MD visibility

Neighbor Graph and Local Symmetry Lens are initially visible in the Plugins tree but disabled. A one-time preference migration sets these two switches to OFF; subsequent user choices are retained.

A canvas file drop now enters the structure reader only once, avoiding duplicate owner requests. OpenMX dat/dat# initial spin populations (ON/NC) can be visualized through MD > Physical quantities > Spin arrows, with the existing scale, cone and origin controls. Static input does not start an MD session. These vectors represent input spin populations, not self-consistent magnetic moments. Geometry-only export remains unchanged.

Scene visibility no longer contains the obsolete section-panel label. Structure and axes visibility and opacity remain usable during MD playback; the opacity slider follows the numerical setting. Structure editing remains exclusive. The coordinate and lattice unit conversions are unchanged.

## A6 revision 04
WebXR uses the standard main-panel fold symbol and heading click/tap; the existing Control popout fold synchronization is retained.

## WebXR (experimental)
On an HTTPS or localhost origin with WebXR and a compatible immersive VR device, enable WebXR in Plugins and open the WebXR group in Control Panel. Press **Enter VR**. Trigger selects atoms and UI; single grip moves/rotates the model and two grips move, rotate and scale it. Thumbstick rotates/scales when not grabbing. The spatial Control Center has rounded icons, setting pages, Reset, Help, Exit, and a movable header. On compatible Quest Touch profiles X opens/closes (hold to recall), Y shows Help, A toggles MD playback, and B returns/closes. Other controllers use ray selection and the small launcher. Slice controls display a grid-plane preview; arbitrary 2D sampling remains in the normal Slice window. Display transforms do not change scientific coordinates or the normal camera. See the [XR guide](docs/guides/webxr.ja.md).

The shared WebGL2 renderer supports structures, fields, isosurfaces, slice planes, MD, and selected scientific overlays. Reciprocal-space plots appear as separate 2D textures, not interactive stereoscopic Brillouin zones. Simulated XR with real WebGL2 has been tested; physical headsets, all overlay combinations and long-duration playback remain unverified. Unsupported devices cannot start VR.

## Local automation
Use the same scientific commands and JSON recipes without manually operating the viewer. Node.js 22+ and Playwright Chromium are needed only for the optional local CLI; the hosted viewer needs no Node.js installation.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run automation -- list
npm run automation -- inspect
npm run automation -- plan --recipe /path/to/density.json
mkdir -p out
npm run automation -- run --recipe /path/to/density.json --output-dir out
```

Run these commands in the directory containing the distributed package.json. Copy a template to your own data directory first and edit textFile, units, thresholds and slice geometry. The six templates cover scalar density, signed wavefunction, vector and tensor FieldCube, Lagrange points and surface integration. PNG/JSON outputs do not overwrite existing files. Recipes commit steps sequentially; failed steps stop execution without rolling back earlier steps. Planning validates the schema, not the physical result.

Optional local MCP (stdio): install @modelcontextprotocol/sdk in addition to Playwright, then configure the MCP host to run node scripts/automation-mcp.js with this directory as cwd. It defaults to read/plan; --allow-write enables mutation tools, subject to user approval. Real SDK/host communication is not yet verified. GitHub Pages is not an MCP server. The CLI and MCP use isolated local headless sessions, not an existing browser tab.

## Independent Speck Crystal
The existing Send to speck button transfers a committed visible structure to the fixed independent Speck Crystal viewer. It requires that the compatible receiver has been deployed; the sender alone does not deploy it. Field/mesh, camera restoration and live synchronization are not included. Use standalone 3D, not the Workspace iframe. No other external viewer integration is included.

## Status

Representative Chromium development checks cover the features above. This is a test version, not a stable release or formal scientific acceptance. Crop with Unfolding/Lens, all MD/Field combinations, all inherited operations, physical-device Safari/touch and complete PNG overlay/label pixel fidelity remain unverified. Main PNG includes supported BZ, unfolding and Lens graphics, not panel controls; other overlays such as symmetry arrows are not fully covered. Speck P1 receiver deployment is independent; Live Sync is unavailable. Independent plugins release derived resources when disabled; shared code and JavaScript module caches may remain. Existing capacity limits remain.

## License and source

Project-owned editable files are MPL-2.0 ([LICENSE](LICENSE)). The distributed source and catalog generator are included. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), [LICENSES/README.md](LICENSES/README.md), [CITATION.cff](CITATION.cff) and [manifest.json](manifest.json).

XR Revision 02: WebXR hand-tracking draws tracked joints and rounded finger/palm geometry. Native pinch selects controls and drags sliders; open then close the hand for one/two-hand grab. Panel rays terminate at the hit point with a visible cursor. Controller fallback remains available. Mock XR with WebGL2 passed; physical headset behavior and gesture thresholds remain unverified.

XR Revision 03: Reciprocal space in XR supports Object (default), Panel, Both and Off. Generated 3D and 2D BZ geometry, reciprocal axes, k-path, symmetry points and optional lattice points use independent XR poses. Select the grab/stick target in the Reciprocal page; ordinary detached panels and scientific data remain unchanged. Mock stereo WebGL2 passed; physical headset behavior remains unverified.

XR Revision 04: Optional linked rotation between real space and 2D/3D BZ, orientation alignment, direct fingertip panel controls, header pinch grab and hand/panel depth ordering. Mock XR passed; headset behavior remains unverified.

XR Revision 05: Head-relative initial panel depth 0.55 m and model depth 0.90 m. Pinch anywhere on the panel to move it; single-finger touch commits on release. Illustrated Help. Mock XR passed; headset behavior remains unverified.

XR Revision 06: Natural index-finger touch works with the other fingers curled or open. Contact/release margins are 8/12 mm, with two consecutive release samples. Pinch grab retains priority. Mock XR passed; physical headset behavior remains unverified.

Bader B1/B2: density basin partition, integrated charge and volume, discrete boundary surfaces, categorical slices and CSV. Synthetic and desktop UI tests passed; quantitative external-code comparison and physical XR remain unverified.

Bader B3/B4: critical points, bond/gradient paths, and candidate comparison with current Lagrange points via the existing Automation recipe. Synthetic and live browser tests passed; independent LP pair assignment, real-material accuracy and dedicated GUI controls are not included.

Bader GUI: critical point, path and LP comparison controls in Field, separate topological Neighbor Graph mode, CSV, detached controls, desktop and touch emulation checked. Real materials and physical XR remain unverified.

Bader B5/B6: fractional Yu–Trinkle volume integration, scalar/vector/tensor field components, kinetic sign regions, discrete scientific boundary flux/traction and residuals. Synthetic tests and desktop/detached/touch emulation passed; mixed/open skew weighted integration, continuous weighted surfaces and real-material accuracy are not established.

Bader smooth display: Voxel / multi-label Surface Nets, constrained smoothing and optional smooth normals. Scientific labels, charge and boundary integrals are unchanged. Synthetic skew/periodic and desktop/detached/touch-emulated checks passed; not a reconstructed continuous zero-flux surface.

## Plugin Architecture v2

Four layers: Core, Scientific Services, Official Plugins and External Plugins. Built-in features are always available; independent plugins load computational modules on demand and release derived resources on OFF, retaining inputs and preferences. Shared code and ESM caches may remain. User Plugins manages trusted local ZIPs, not arbitrary remote scripts. Static delivery compatibility must be checked separately. See the [user plugin guide](docs/guides/user-plugins.ja.md), [Selection Distance](docs/guides/examples/selection-distance.zip) and [Field Summary](docs/guides/examples/field-summary.zip).

## Control Panel update

Core panels are reorderable and always available. Surface sites is internal to Surface Builder, not an independent switch. Reciprocal Space / BZ / k-path starts enabled. Switching G to R discards the unconfirmed translation and rotates from the original coordinates and pivot.

## Materials, Blender Export and lattice transformations

Materials and Blender Export are optional built-in official plugins, disabled by default. Export displayed atoms, bonds, coordination polyhedra, vectors, Objects and isosurfaces as local JSON (v1–v4); import into Blender with the included Python script. Lighting and shaders are not pixel-identical. Surface Builder supports hexagonal sqrt(3), sqrt(7), sqrt(13) rotated cells and arbitrary 2x2 integer matrices; Supercell supports 3x3 integer matrices. Skew-cell adsorption sites include periodic images. Bader nuclear critical point refinement is also improved. This is a test release, not formal scientific validation.

[Materials](docs/guides/materials.ja.md) / [Blender Export](docs/guides/blender-export.ja.md) / [Lattice supercell](docs/guides/lattice-supercell.ja.md)

## Automatic surface matrix

Select Custom √N × √N and enter integer N (1–2000, subject to atom capacity). The 60°/120° hexagonal basis is detected automatically. Choose inequivalent rotation candidates and signs in Advanced; Expert shows the computed matrix, editable in Custom matrix mode. Incompatible bases and N without integer solutions are rejected. The √19 preset, Repeat U/V, Materials and Blender Export are retained.

[Lattice supercell](docs/guides/lattice-supercell.ja.md)

## Unfolding rotated supercells

The reference-cell search now recovers primitive in-plane cells from rotated hexagonal supercells such as √3×√3. In 2D slab mode the vacuum axis stays unchanged. Existing rank-only Views retain their original reference-cell selection; run the search again to use the corrected enumeration. A reconstructed or distorted supercell need not have exact primitive translational symmetry.

## Viewport quick controls

Use the bottom-left controls for atom labels, Supercell, lattice visibility, Brillouin zone (BZ), atoms and bonds, opacity, projection, auto spin and mouse preset. Undo and Redo are separate. The ? button shows an icon legend, and turning on BZ generates and draws the zone for the current cell. The Replication panel has touch-friendly −/+ controls. Selection outlines remain visible when structure opacity is reduced to zero. Use **Appearance / Rendering → Button style** to switch the existing round edit buttons from Text (default) to Icons.

The bottom-left quick panels are compact, and the quick BZ button docks its panel at bottom right. In quick **Supercell**, **Display** shows periodic copies of the atoms and original unit-cell outlines without changing the model or its Brillouin zone. **Create** commits a new supercell structure.

## Live Slice with PQViewer 2Dmap

Load Cube or FieldCube data in 3DXR, open **Slice**, choose the source and plane, then select **Show alongside 3D** or **Open linked 2D plot**. The paired 2Dmap v0.3.0 on the same origin receives the sampled physical plane directly in memory (no intermediate Field2D JSON file). Choose scalar, vector or tensor map components independently of glyphs; adjust palette, contours and figure style in 2Dmap and export PNG/PDF/CSV after the full-resolution update. The 3D viewer owns the source and plane; the standalone 2Dmap remains supported. Dock and window modes share plot settings. Physical mobile devices and XR are not verified for this integration.

## Independent isosurface and color Cube / RCP

Load two or more scalar Cube files. In **Field → Isosurface**, choose **Iso cube** for geometry and **Color cube** for color independently, then build the surface or click **RCP**. The preset uses a positive isosurface at 0.0001, opacity 1, no Gaussian smoothing, RainbowRGB, and a visible colorbar with range −0.4 to −0.15. Adjust the range afterward as required. Coloring uses trilinear sampling at the actual surface vertices, including independently spaced compatible grids. The renderer, colorbar and Blender export share the effective range. The detached Control panel supports these controls; Slice selection remains independent. Synthetic Cube verification passed; real RCP materials, physical mobile/XR devices and Blender rendering remain unverified.

## Control Panel UI refresh

The collapsible Navigator and tabbed settings organize the existing controls. Scene Layers and Plugins are independent panels. Basic/Advanced/Expert, contextual help, detached panels and the legacy layout remain available. Appearance / Rendering includes eight UI-only color themes and customizable section markers (sakura, three-sphere motif and rabbit). Navigator mode removes redundant fold controls while legacy mode retains them. UI preferences do not change scientific data or scene rendering parameters. No Google Analytics or Google Tag Manager integration is included. This is a test preview; physical mobile and XR device checks remain outstanding.

## Panel usability refinement

Search now starts as a magnifying-glass button in the Control Panel header. Navigator labels are expanded initially, and the compact Basic/Advanced/Expert selector sits beside the title. Contextual Help uses user-facing English, can be dragged and remains open while panel controls are operated. The Selection Panel uses the same modern presentation. Choose Appearance / Rendering → UI Theme → Legacy to restore the inherited folding panel design in both panels; the eight modern palettes remain available. The startup panel is hidden until presentation is ready. These preferences are independent of scientific data and scene settings. This test preview does not include GA4/GTM; physical mobile and XR devices remain unverified.

## Scientific structure I/O — Develop (IO-S7)

Supports 12 structure readers including XYZ/ExtXYZ, CIF, OpenMX, VASP, Quantum ESPRESSO, and ordered OPTIMADE resources, with seven geometry writers. Large supported calculation outputs can be read through the local File/Blob path. Use File / Data or drag and drop; local CLI/MCP support format discovery, paged structure inspection, versioned JSON snapshots and geometry export. MCP stdio was tested; the hosted page is not an MCP endpoint. Geometry-only exchange, not full calculation restart or automatic database queries. Disordered OPTIMADE entries and native snapshot re-import are not supported. See the automation guide.

## AI integration (MCP client)

Download the [standalone Pages MCP client ZIP](https://mfukudaqed.github.io/PQViewer_3DXR_Develop/downloads/pqviewer-pages-mcp-client.zip) after this Develop release is deployed. No Viewer repository clone is required. Configure your MCP stdio client using the included README; the client loads the two public Develop sites in an isolated browser and keeps user inputs and exports in the client-selected directories. See the [Japanese guide](https://mfukudaqed.github.io/PQViewer_3DXR_Develop/docs/guides/mcp-pages-client.ja.md).

## XR Builder (development)

In immersive VR, open Builder and enable Edit atoms. Pinch a nearby atom or hold the controller trigger to move it. Release to commit; Undo/Redo share the normal Builder history. Tracking loss cancels the unfinished edit. A periodic image edits its base atom; loaded field values are not recomputed. See the [XR guide](docs/guides/webxr.ja.md). Simulated WebXR tested; physical headset testing remains pending.
