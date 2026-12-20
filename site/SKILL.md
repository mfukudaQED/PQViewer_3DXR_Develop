---
name: pqviewer-3dxr
description: Local scientific visualization using PQViewer command and recipe APIs.
---
# PQViewer automation
Read [the automation guide](docs/guides/automation.ja.md) and [scientific recipes](docs/guides/recipes/usage.ja.md).
Use list, describe and inspect to discover actual schemas. Confirm input quantity, units, thresholds, coordinate basis and output location with the user. Plan before executing an approved recipe. Use only explicit local textFile inputs for CLI; MCP receives text. Do not infer scientific parameters, send input data externally, start VR through AI, or overwrite artifacts. A recipe stops on error and does not roll back earlier committed steps. MCP is optional, read/plan by default, and not host-tested. Check the scientific outputs independently.

For trusted local external plugins, read [User Plugins](docs/guides/user-plugins.ja.md). Built-in visibility is independent of execution. External commands are read-only and require explicit package selection; static delivery compatibility is a separate check.

## Materials, Blender Export and lattice transformations

Materials and Blender Export are optional built-in official plugins, disabled by default. Export displayed atoms, bonds, coordination polyhedra, vectors, Objects and isosurfaces as local JSON (v1–v4); import into Blender with the included Python script. Lighting and shaders are not pixel-identical. Surface Builder supports hexagonal sqrt(3), sqrt(7), sqrt(13) rotated cells and arbitrary 2x2 integer matrices; Supercell supports 3x3 integer matrices. Skew-cell adsorption sites include periodic images. Bader nuclear critical point refinement is also improved. This is a test release, not formal scientific validation.

See [Blender Export](docs/guides/blender-export.ja.md), [Materials](docs/guides/materials.ja.md) and [Lattice supercell](docs/guides/lattice-supercell.ja.md).

## Automatic surface matrix

Select Custom √N × √N and enter integer N (1–2000, subject to atom capacity). The 60°/120° hexagonal basis is detected automatically. Choose inequivalent rotation candidates and signs in Advanced; Expert shows the computed matrix, editable in Custom matrix mode. Incompatible bases and N without integer solutions are rejected. The √19 preset, Repeat U/V, Materials and Blender Export are retained.

See [Lattice supercell](docs/guides/lattice-supercell.ja.md).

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
