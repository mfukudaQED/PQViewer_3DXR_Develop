# Third-party software and asset notices — plugin preview

Private preparation draft for the proposed plugin-preview-01 distribution.
Not a release authorization or complete SBOM. The project-owned editable
HTML, CSS and JavaScript are covered by MPL-2.0 ([LICENSE](LICENSE)).
The project owner confirmed ownership/publication rights of the legacy
PQViewer and PQCrystalAnalyzer code on 2026-11-26. Third-party assets
retain their original terms. The matching editable application sources,
plugin manifests and catalog generator must accompany the distribution.
The Speck engine and its embedded gl-matrix are not part of this candidate;
the retained project-owned bridge has external transfer disabled.

## Jost startup-card title font

The title uses the Bold (700) instance of [Jost](https://github.com/indestructible-type/Jost),
from the [Google Fonts distribution](https://github.com/google/fonts/tree/main/ofl/jost).
The bundled WOFF contains only the title glyphs and is supplied under the
SIL Open Font License 1.1 ([license text](LICENSES/Jost-OFL.txt)).

## Hugeicons command-style glyph

The command-name/icon switch uses a modified Stroke Rounded
`TextToImageIcon` from [@hugeicons/core-free-icons 4.3.0](https://www.npmjs.com/package/@hugeicons/core-free-icons/v/4.3.0).
It is embedded in `viewer3d/preview/viewport-quick-controls.js`.
The text glyph was circled and enlarged relative to the image.
Copyright (c) 2025 Hugeicons. [MIT notice](LICENSES/Hugeicons-MIT.txt).

## Moyo / moyo-wasm

Crystal symmetry analysis uses moyo by Kohei Shinohara and contributors.

- Repository: https://github.com/spglib/moyo
- Software citation: K. Shinohara, *moyo: A fast and robust crystal symmetry
  finder, written in Rust* (2026), DOI https://doi.org/10.6084/m9.figshare.31081162.v1
- Upstream license declaration: MIT OR Apache-2.0.
- Upstream MIT notice: Copyright (c) 2023 Kohei Shinohara.
- Public upstream text: [Moyo-MIT-upstream.txt](LICENSES/Moyo-MIT-upstream.txt);
  [Apache-2.0.txt](LICENSES/Apache-2.0.txt).
- Bundled files: `viewer3d/legacy/spglib.js` and `spglib.wasm` in the
  same directory. The filenames do not identify the upstream spglib
  C library license.
- JS SHA-256: 01575030abb1fd536c7a835f75c38627ddbc13d12bbe9753176012b7bf6d79ed
- WASM SHA-256: adb02a2cb930ded739111f1ef8c2a93437146162d285944ec83e277699f036f7

The bundled JS and WASM are byte-identical to the published npm package
[@spglib/moyo-wasm 0.12.0](https://www.npmjs.com/package/@spglib/moyo-wasm/v/0.12.0),
released 2026-06-13. The original package names are moyo_wasm.js and
moyo_wasm_bg.wasm. The npm archive's SHA-1 and SHA-512 SRI match registry
metadata. Archive SHA-256:
ca28a428f7c854af71e8a7d173f3de593f54caff03c96ad8d0172e9e4d62fa8b.
Registry gitHead: 178dfa6a4a55a461548e889a118ede71a7192739.
The [upstream MIT license at that revision](https://github.com/spglib/moyo/blob/178dfa6a4a55a461548e889a118ede71a7192739/LICENSE-MIT)
is byte-identical to the retained Moyo MIT text. The npm package itself
contains JS, WASM, declarations, README and package metadata, but no
separate license file. The exact binary origin is identified; original
build flags and the complete linked dependency notice set are not
independently verified. No historical build environment is sought.

### Known Rust crate evidence (not a complete SBOM)

The following names and versions were identified in binary strings in the
existing L review. License expressions summarize the earlier public
metadata review; they do not establish linkage, feature use, or a complete
dependency closure. The seven previously missing fixed-version MIT notices were retrieved
from their official crate archives. Earlier notices are retained.

| Crate | Version | Reported upstream license | Version-specific source reference |
|---|---|---|---|
| aligned-vec | 0.6.4 | MIT | https://docs.rs/crate/aligned-vec/0.6.4 |
| itertools | 0.14.0 | MIT OR Apache-2.0 | https://docs.rs/crate/itertools/0.14.0 |
| js-sys | 0.3.98 | MIT OR Apache-2.0 | https://docs.rs/crate/js-sys/0.3.98 |
| kiddo | 5.3.1 | MIT OR Apache-2.0 | https://docs.rs/crate/kiddo/5.3.1 |
| log | 0.4.30 | MIT OR Apache-2.0 | https://docs.rs/crate/log/0.4.30 |
| nalgebra | 0.35.0 | Apache-2.0 | https://docs.rs/crate/nalgebra/0.35.0 |
| once_cell | 1.21.4 | MIT OR Apache-2.0 | https://docs.rs/crate/once_cell/1.21.4 |
| serde-wasm-bindgen | 0.6.5 | MIT | https://docs.rs/crate/serde-wasm-bindgen/0.6.5 |
| serde_core | 1.0.228 | MIT OR Apache-2.0 | https://docs.rs/crate/serde_core/1.0.228 |
| serde_json | 1.0.150 | MIT OR Apache-2.0 | https://docs.rs/crate/serde_json/1.0.150 |
| union-find | 0.4.4 | MIT OR Apache-2.0 | https://docs.rs/crate/union-find/0.4.4 |
| wasm-bindgen | 0.2.121 | MIT OR Apache-2.0 | https://docs.rs/crate/wasm-bindgen/0.2.121 |

MIT requires preservation of relevant original copyright and permission
notices; the generic MIT expression is not a replacement for each
component's notice. Apache-2.0 requires the license, applicable attribution
notices and NOTICE where required, plus change notices for modified files.
For dual licenses preserve the upstream expression and relevant texts;
this review does not choose a new license for third-party crates.
A fixed-version serde_core MIT permission text is included in
[serde_core-1.0.228-MIT.txt](LICENSES/serde_core-1.0.228-MIT.txt).
Additional notices for aligned-vec 0.6.4, serde-wasm-bindgen 0.6.5,
once_cell 1.21.4 and nalgebra 0.35.0 are recorded in
[Rust-beta-supplement.md](LICENSES/Rust-beta-supplement.md). The common
Apache text and Moyo MIT text are not represented as a complete set.
All twelve previously identified crate entries now have retained notice information. No NOTICE-named entry was found in the seven newly checked crate archives. Further applicable notices outside the identified set are not independently verified.

## DejaVu Sans SDF atlas

- Project: https://dejavu-fonts.github.io/
- Upstream license: https://dejavu-fonts.github.io/License.html
- Reference text: [DejaVu-Fonts.txt](LICENSES/DejaVu-Fonts.txt).
- Bitstream Vera copyright (c) 2003 Bitstream, Inc.; Arev glyph copyright
  (c) 2006 Tavmjong Bah; DejaVu changes in the public domain per upstream.
- Files: `viewer3d/legacy/pqca_label_atlas_phase3.js` and
  `pqca_label_atlas_phase3.png`.
- Atlas SHA-256: e9ead1d17f8169036d06a692e1be2283f650870cb4deef2492c4263b5eee024e

The metadata identifies DejaVu Sans, 1024 x 1024, SDF distance range 8,
base font size 64. The atlas was generated on another machine; the
original font version, font file and generator record are unavailable.
No original font binary is distributed here. The existing Bitstream Vera and Arev notices match the applicable terms published at the DejaVu license page. The atlas is packaged with the application, not sold as a standalone font; its identifiers are DejaVu Sans and webgl-sans, not the restricted original names. Treating the SDF atlas conservatively as a font derivative, the retained notices address the identified distribution conditions. The exact font version is not asserted; no missing version-specific condition has been identified in this limited review.

## UI fonts and MathJax

- Fredoka v17 (300–700), Nunito v32 (200–1000), SIL Open Font License 1.1.
  Preserve the original font binaries and the complete upstream copyright
  and OFL texts: [Fredoka](viewer3d/legacy/assets/licenses/Fredoka-OFL.txt)
  and [Nunito](viewer3d/legacy/assets/licenses/Nunito-OFL.txt).
  The local stylesheet changes dependency URLs, not font data.
- MathJax 3.2.2, Apache-2.0, unmodified upstream packaged JavaScript.
  Preserve [package metadata](viewer3d/legacy/assets/mathjax-package.json),
  [package license](viewer3d/legacy/assets/licenses/MathJax-LICENSE.txt),
  and applicable attribution/NOTICE. Upstream source:
  https://github.com/mathjax/MathJax-src/tree/3.2.2 .
  The exact npm mathjax@3.2.2 archive (SHA-256
  1b9c0a1c44df864e915690558e72adb9cc5203360daefd385084ced3b6c64c09)
  and mathjax-full@3.2.2 source archive (SHA-256
  d8f080d2e4bdfb75284aac34d5eff155002eca47798b1d4e4bde31453e653f87)
  were verified against npm registry SHA-1 and SHA-512 integrity.
  The runtime files are byte-identical to the packaged upstream files;
  no version or runtime configuration change was made. The source
  package is available at
  https://registry.npmjs.org/mathjax-full/-/mathjax-full-3.2.2.tgz .
  Both archives contain LICENSE and no separate NOTICE/COPYING file.
  Preserve the package's license, original inline notices and upstream
  source attributions. The TeX extension source headers identify
  The MathJax Consortium (2009–2022) and Omar Al-Ithawi
  (2018–2022, with The MathJax Consortium). The mhchemParser 4.1.1
  embedded in mhchem.js is Copyright (c) 2015–2021 Martin Hensel,
  Apache-2.0; its complete inline notice remains intact.
  Source: https://github.com/mhchem/mhchemParser .
  This set covers built-in TeX autoload/require and accessibility
  dependencies for the modern-browser SVG and CommonHTML paths. The original MathJax
  accessibility components and MathML input/entity module are unchanged
  upstream assets (MathJax Consortium copyright 2017–2022/2018–2022).

### Speech Rule Engine (SRE)

The bundled MathJax accessibility component contains Speech Rule Engine
4.0.6 (Apache-2.0). Copyright 2014–21 Volker Sorge, as recorded in the
upstream source at revision ba19057d31620aa1f7985893ad5cff090bc70e6d.
The corresponding fixed-version package is
https://registry.npmjs.org/speech-rule-engine/-/speech-rule-engine-4.0.6.tgz
(SHA-256 a8ca04e68178cd934ac57866c30af78c246fcba448ef590071398ac6486e0846);
source: https://github.com/zorkow/speech-rule-engine/tree/ba19057d31620aa1f7985893ad5cff090bc70e6d .
The package SHA-1 and SHA-512 integrity were verified. Its license
is preserved verbatim in
[viewer3d/legacy/assets/licenses/SRE-LICENSE.txt](viewer3d/legacy/assets/licenses/SRE-LICENSE.txt).
No separate NOTICE/COPYING file was present in that archive.
All thirteen MathJax-distributed SRE JSON maps (base, eleven speech
locales, and Nemeth braille) are byte-identical to the SRE 4.0.6 package.
The runtime uses native browser DOM/XPath and the local map path selected
by the original MathJax SRE component; Node-only packages and obsolete
IE/legacy Edge network fallbacks are not installed. Actual synthesized
audio and all locale behaviors are not certified by the SVG accessibility tests.

### CommonHTML renderer and MathJax TeX fonts

The original MathJax 3.2.2 menu can switch between SVG and CommonHTML.
The exact upstream output/chtml.js and output/chtml/fonts/tex.js are
included with the 22 WOFF files referenced by their font definitions.
No default renderer, font URL or application configuration was changed.
Twenty of these font files carry SIL OFL 1.1 notices and reserved font
names in their WOFF name tables: Design Science, Inc. (2009–2010)
and The MathJax Consortium (2017, MathJax_Zero). The embedded notices
and reserved names are reproduced with the complete OFL 1.1 text in
[viewer3d/legacy/assets/licenses/MathJax-TeX-OFL.txt](viewer3d/legacy/assets/licenses/MathJax-TeX-OFL.txt).
The two MathJax_Vector fonts carry Copyright (c) 2017 The MathJax
Consortium, without a separate license name record; they are identical
to the upstream MathJax 2.7.9 WOFF assets distributed with its Apache-2.0
LICENSE. Preserve that attribution and the MathJax package license.
Source: https://github.com/mathjax/MathJax/tree/2.7.9/fonts/HTML-CSS/TeX/woff .
All included font binaries remain unmodified. The additional upstream
MathJax_Math-Regular.woff is not referenced by these CHTML font definitions
and is not included. The tested renderer callback switches SVG to
CHTML and back using only same-origin assets.

## Legacy color conventions

The project owner confirmed on 2026-11-26 that the VESTA/Jmol/CPK
palettes were independently implemented using color values and public
references, rather than copied upstream files or code. This confirmation
does not grant rights to redistribute upstream software or data files.
References:
- https://jp-minerals.org/vesta/en/doc/VESTAch18.html
- https://jmol.sourceforge.net/jscolors/

## Remaining release review

The Moyo exact package version and known Rust notices are preserved; full
linked WASM dependency notice coverage is not independently certified.
The DejaVu atlas font version remains unknown, with retained upstream
permission and attribution. No historical build-environment search is
required by this draft. The TeX, accessibility and CommonHTML dependency sets and their package
notices have been reviewed for the scoped modern-browser preview.
This is not certification of every legacy feature or device. This draft does not
change any formal gate, candidate version or publication authorization.
