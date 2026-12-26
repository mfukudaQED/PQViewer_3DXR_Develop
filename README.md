# PQViewer 3DXR Develop

Development preview of PQViewer 3DXR. For everyday use, open [Stable](https://mfukudaqed.github.io/PQViewer_3DXR/).

**An extensible scientific visualization workspace for atomistic models, spatial physical quantities, and real- and reciprocal-space analysis.**

[**Launch PQViewer 3DXR**](https://mfukudaqed.github.io/PQViewer_3DXR_Develop/) · [日本語](README.ja.md) · [User guide](site/README.md) · [Scientific recipes](site/docs/guides/recipes/usage.ja.md) · [Citation](site/CITATION.cff)

[![License: MPL-2.0](https://img.shields.io/badge/License-MPL--2.0-315f91)](site/LICENSE) ![Research preview](https://img.shields.io/badge/Status-Research%20preview-52677d)

PQViewer 3DXR brings **structure building, scientific visualization, numerical analysis, and programmable workflows** into one browser-based environment. It is designed for researchers working with crystals, molecules, surfaces, molecular dynamics, and fields obtained from electronic-structure calculations.

Rather than treating visualization as the final step of a calculation, PQViewer connects the model, physical quantities, and scientific operations so that researchers can explore them interactively, extend the workspace with plugins, and reproduce supported workflows through commands and recipes.

| Real space — tetragonal BaTiO₃ | Reciprocal space — monolayer h-BN |
| :---: | :---: |
| ![A Ba-centered tetragonal BaTiO₃ cell with eight corner TiO₆ polyhedra](docs/images/pqviewer-batio3.webp) | ![Monolayer h-BN with its Brillouin zone and high-symmetry k-path](docs/images/pqviewer-bz.webp) |
| Ba-centered 1 × 1 × 1 tetragonal cell: blue TiO₆ octahedra, red O, and green Ba. Periodic boundary and coordination images are display-only. Open → Demo → Polyhedra · BaTiO₃. | 2D Brillouin zone of the displayed 5 × 5 input cell. |

*Viewer screenshots of example structures; the h-BN model is idealized.*

## Zen mode

Click the 禅/ZEN icon at the far right of the top toolbar to expand the 3D viewport and hide the application controls. The same faint icon returns to normal view on click or tap, and becomes fully visible on hover. Escape also exits when no edit transaction is active. The underlying structure, scientific overlays and panel state are retained.

## Design philosophy

| Principle | What it means in a research workflow |
| :--- | :--- |
| **Scientific** | Visualization and quantitative analysis use the same data, respecting coordinates, lattice conventions, units, and numerical settings. |
| **Extensible** | A shared core, scientific services, and plugin interfaces allow new tools to be introduced without duplicating the viewer. |
| **Programmable** | Supported interactive operations can be described as commands and JSON recipes and executed reproducibly through a local CLI. |
| **AI-ready** | An optional experimental Model Context Protocol (MCP) adapter exposes supported operations to compatible local AI clients for inspection, planning, and approved execution. |
| **Immersive** | A shared scientific renderer connects the normal viewer with compatible WebXR environments. |
| **Accessible** | Core visualization runs in a WebGL2 browser, without requiring a dedicated desktop installation. Optional automation has its own dependencies. |

A scientific model is distinct from its visual representation. Displaying periodic images, adjusting opacity, clipping a field, or moving an object in XR does not change its atomic coordinates. Creating a supercell, by contrast, creates a new editable structure.

## A common architecture

![Conceptual architecture: GUI, CLI and MCP connect to supported commands; the Core coordinates scientific services, plugins, rendering and output](docs/images/pqviewer-architecture.png)

*Conceptual architecture of supported interaction, analysis, and rendering paths; not a claim that every operation is available through every interface.*

The **Core** manages the scientific model, editing, history, and update scheduling. Shared **Scientific Services** implement geometry, symmetry, field sampling, and numerical operations. Official plugins and permission-scoped **User Plugins** extend the workspace through the Plugin Host and SDK. Supported GUI, CLI, and MCP workflows reuse common commands and scientific processing. Local CLI and MCP sessions are separate from an already-open browser tab.

## Explore the science

### Build and edit atomistic models

- Import XYZ, CIF, and OpenMX `dat` / `dat#` files; construct crystal prototypes and edit atoms with selection, add/replace, move/rotate, and undo/redo.
- Display unit cells, periodic images, atom labels, bonds, and coordination polyhedra.
- Create general integer-matrix 3D supercells, surfaces and interfaces, including rotated hexagonal surface cells, automatic √N surface matrices, and adsorption sites in non-orthogonal cells.

[Structure and lattice transformations](site/docs/guides/lattice-supercell.ja.md)

### Visualize spatial physical quantities

Load scalar Cube and supported scalar, vector, and tensor FieldCube data from scientific calculations. Inspect electron density, wavefunctions, or other supplied fields as:

- Positive and negative isosurfaces, arbitrary 2D sections, contour plots, and section/grid overlays.
- Vector arrows and tensor glyphs, with compatible scalar and vector/tensor slice combinations.
- Independently editable structure and field lattices, with configurable colors, ranges and thresholds.

![Positive and negative isosurfaces from a synthetic scalar field](docs/images/pqviewer-signed-isosurfaces.webp)

*Positive and negative isosurfaces at ±0.32 from a synthetic scalar Cube, shown in the current Isosurface panel. The field is illustrative, not a DFT result.*

### Analyze structures and fields

| Analysis | Main capabilities |
| :--- | :--- |
| **Crystal and local structure** | Crystallographic symmetry, local symmetry, neighbor graphs, coordination environments |
| **Lagrange analysis** | Lagrange-point search in suitable vector fields, surface construction and scalar surface integration |
| **Bader analysis** | Basin partition, fractional Yu–Trinkle volume integration, charge and volume, density critical points, bond/gradient paths, categorical slices, region integration, discrete boundary flux and traction; optional smoothed display |
| **Reciprocal space** | 2D/3D Brillouin zones, high-symmetry points and k-paths, unfolding reference-cell searches including rotated planar supercells |

[Bader analysis guide](site/docs/guides/bader-analysis.ja.md) · [Lattice transformations](site/docs/guides/lattice-supercell.ja.md)

### Follow dynamics and prepare figures

Play OpenMX MD trajectories, select individual frames, and inspect available charge and spin quantities. Customize atom/bond materials, presentation settings and visibility; export PNGs, save Config/View settings, and use detached Control, Selection and Slice panels. Choose Basic, Advanced or Expert controls as appropriate.

The optional **Blender Export** plugin writes supported atoms, bonds, polyhedra, vectors, Objects, and isosurfaces into a local scene snapshot. The included importer allows independent lighting and rendering in Blender; shaders and lighting are not pixel-identical to the viewer.

[Materials](site/docs/guides/materials.ja.md) · [Blender Export](site/docs/guides/blender-export.ja.md)

The separate Speck Crystal viewer can also receive a committed visible structure through **Send to speck**, when the compatible independent receiver has been deployed. This is structure transfer, not scene synchronization.

## Extend the workspace with plugins

The Plugins panel lets researchers enable the tools needed for their workflow and arrange controls in a preferred order.

- **Built-in tools** remain available from the core workspace; their switches control panel visibility.
- **Official optional plugins** can load computational modules as needed and release derived resources when disabled, retaining input data and preferences. Examples include Materials and Blender Export.
- **User Plugins** install trusted local ZIP packages. The public SDK provides permission-scoped access to selected atoms or field data, named commands, parameters, and declarative panels. It is not an unrestricted scene-editing or rendering API.

[User plugin guide and SDK](site/docs/guides/user-plugins.ja.md) · [Selection Distance example](site/docs/guides/examples/selection-distance.zip) · [Field Summary example](site/docs/guides/examples/field-summary.zip)

## Reproduce and automate research workflows

Use browser commands and JSON recipes to describe supported operations: load data, set an isovalue, choose a slice plane, run an analysis, or export a figure. Input files, numerical parameters, and output settings can be recorded instead of replaying mouse clicks.

| Interface | Use case |
| :--- | :--- |
| **GUI** | Interactive exploration, structure editing, analysis and figure preparation |
| **CLI + recipes** | Repeat supported tasks in isolated local Chromium sessions without an AI client |
| **MCP** | Let a compatible local AI client discover operations, inspect state, plan recipes and retrieve results |

For the optional MCP adapter, install the MCP SDK (`@modelcontextprotocol/sdk`) in addition to the CLI dependencies and configure the compatible MCP host to run `node scripts/automation-mcp.js` in the distributed package directory. The adapter uses local stdio. It defaults to read/plan; execution requires starting it with `--allow-write` and approval in the host. Local SDK stdio transport has been verified; autonomous LLM host operation remains unverified. The hosted Pages application is not an MCP endpoint and the adapter does not operate an existing browser tab.

[Automation guide](site/docs/guides/automation.ja.md) · [Six scientific recipe templates](site/docs/guides/recipes/usage.ja.md)

For local automation, install Node.js 22+ and Playwright Chromium, then run from the directory containing the distributed `package.json`:

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run automation -- list
npm run automation -- plan --recipe /path/to/density.json
mkdir -p out
npm run automation -- run --recipe /path/to/density.json --output-dir out
```

Copy and adapt a recipe to your own inputs, units, thresholds and slice geometry. Planning validates the schema, not the physical result; a failed step stops the recipe without rolling back earlier steps. Existing PNG/JSON outputs are not overwritten.

## Explore scientific data in WebXR

Enter immersive VR on compatible WebXR devices and secure origins (HTTPS or localhost). Inspect atomistic structures, supported fields and scientific overlays, MD trajectories, and generated 2D/3D reciprocal-space objects. Controller and supported hand-tracking interactions allow selection and model manipulation. Real-space and reciprocal-space poses can be controlled independently, with optional linked rotation. In the XR Builder, pinch a nearby atom or hold a controller trigger to move it in scientific coordinates; release commits a single shared Undo step. Physical-headset testing remains pending.

[WebXR guide and device requirements](site/docs/guides/webxr.ja.md)

Simulated XR has been tested; physical headset behavior, all overlay combinations and long-duration operation are not established. XR display transforms do not alter the underlying scientific coordinates.

## Get started

1. Open the [web application](https://mfukudaqed.github.io/PQViewer_3DXR_Develop/) in a WebGL2 browser. The deployed version may differ from the repository.
2. Select **Demo**, drop a structure file, or load volumetric data through **Field**.
3. Use **Plugins** to access specialized tools and **?** to see the quick-control legend.
4. Export a PNG or View and retain original data files for reference-based restoration.

To serve a local copy, run from the repository:

```sh
cd site
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [http://localhost:8000/](http://localhost:8000/). Serve over HTTP(S) rather than opening the HTML via `file://`. Basic browser use does not require Node.js or Playwright.

## Scientific scope

PQViewer processes supplied scientific data; it does not replace an electronic-structure or MD solver. Check data units, grid and periodic boundary conventions, and numerical criteria before scientific interpretation. In particular:

- A smoothed Bader display surface does not establish a more accurate zero-flux surface. Boundary integrals use discrete scientific surfaces; general real-material accuracy and all weighted/skew/open-boundary cases are not established.
- Lagrange surface integration is scalar integration, distinct from Bader boundary flux/traction; unfolding reference-cell search is not an electronic band calculation.
- Initial OpenMX spin populations are input settings, not self-consistent magnetic moments.
- This is a research preview, not a certification of every input, device, scientific condition or rendering combination.

## Deployment and citation

For a public distribution on GitHub Pages, use the isolated public package: **Settings → Pages → GitHub Actions**. After an authorized update of the public main branch, use the existing **Deploy PQViewer test beta** workflow, which publishes `site/`. Private development history, internal reports, and research data are not required.

Project-owned editable source: [MPL-2.0](site/LICENSE). Third-party components retain their own licenses. See [third-party notices](site/THIRD_PARTY_NOTICES.md), [license details](site/LICENSES/README.md), [CITATION.cff](site/CITATION.cff), and the [distribution manifest](site/manifest.json).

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

### Using VESTA coordination settings

In **Polyhedra → Geometry → Rules**, choose **Default…** and select your VESTA `style/default.ini` or `style.ini`. The file is read in your browser and saved locally for that browser/site, not uploaded or bundled. With an empty rule list, **Build polyhedra** uses matching directional, polyhedron-enabled element pairs and their min/max distances. Rules generated from the profile are matched again on Build; editing a rule keeps the current list as manual rules, which are not replaced. This does not import rendering styles, site-label rules, or recursive bond completion.

### Materials and object transforms

**Materials → Polyhedra** sets the finish of coordination polyhedron faces only. Existing center colors are retained unless Override color is on. **Objects → Transform** supports a uniform multiplier (slider or numeric input) alongside XYZ scale. Apply Transform commits the multiplier around the active object’s origin. Below it, **Material** adjusts that object’s finish without changing its color or opacity. Blender scene export includes supported finish parameters.

### Automatic coordination polyhedra

Open any supported structure file, then turn on **Polyhedra** (in the Atoms / Bonds quick menu or the Polyhedra panel) or press **Build polyhedra**. Rules mode uses matching explicit or imported rules first; otherwise it estimates the first non-planar coordination shell from Cartesian distances. The result is an estimate, not VESTA’s lookup table. Structures without a clear shell of at least four non-coplanar neighbors can legitimately show no polyhedra. Periodic images are used only on verified periodic axes. Set explicit rules for ambiguous sites.

In **Atom/Bonds → Periodic**, **Polyhedra atoms** shows just the exterior vertices of the current coordination polyhedra as atomic spheres. This is independent of **Add boundary atoms** and **Bond complete**. **Dim added atoms** dims display-only images, not the underlying structure. The original atoms, cell, and structure-file exports are unchanged.

## AI integration (MCP client)

Download the [standalone Pages MCP client ZIP](https://mfukudaqed.github.io/PQViewer_3DXR_Develop/downloads/pqviewer-pages-mcp-client.zip) after this Develop release is deployed. No Viewer repository clone is required. Configure your MCP stdio client using the included README; the client loads the two public Develop sites in an isolated browser and keeps user inputs and exports in the client-selected directories. See the [Japanese guide](https://mfukudaqed.github.io/PQViewer_3DXR_Develop/docs/guides/mcp-pages-client.ja.md).
