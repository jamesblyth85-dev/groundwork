# Groundwork and Sandpit – source

Two web tools for Queensland sites, built by James Blyth (Pitch Black Group) with Claude:

- **Groundwork** – the site investigation: the site as it is. Type an address and it draws a true-to-scale site plan from open
  government data: the lots, contours, existing services, planning overlays, flood studies, nearby development applications,
  then layout sheets with the PBG title block, exported as PDF, JPG and DXF.
- **Sandpit** – the concept design on the same site: earthworks (pads, retaining walls, feature lines, design surfaces, batters),
  drainage (catchments, pits and pipes, the Rational Method, DRAINS and spreadsheet exports), proposed lots and new services.

Both are one code base. Each tool is a single HTML file (about 8 MB, everything inside it) so it runs offline once opened and
can be hosted anywhere as a static page (GitHub Pages).

## Building

```
python3 build.py
```

writes `dist/groundwork/index.html` and `dist/sandpit/index.html`. Copy each one to its repository as `index.html`.

`page.html` is the page. Every `@@INCLUDE path@@` in it is replaced by that file (an included file can include others), and the
`{{APP_ID}}`, `{{APP_TITLE}}` and `{{APP_ICON}}` markers are filled from `apps.json`. That is the only difference between the
two tools: the code reads `window.__GW_APP` and sets `APPN` ('Groundwork' or 'Sandpit').

## How the code is laid out

```
page.html                    the page: the order everything goes in
apps.json                    each tool's id, title and icon
build.py                     the build
css/                         main.css (all the styles), password.css
html/controls.html           every control as plain HTML (found by id in the code)
html/manual.html             the user manual (update it with every change)
js/password.js               the password screen
js/engine/  00 … 31          SP, the drawing engine: no page code, everything from data to SVG, PDF and DXF
js/app/     00 … 16          the page code (the UI): state, drawing tools, sheets, panels, exports; uses SP
js/flood-studies.js          Brisbane City Council flood studies (Groundwork)
js/development-applications.js   nearby development applications, Development.i (Groundwork)
js/workspace.js              the screen layout: menu bar, panels, palette, Sandpit's ribbon, command search, zoom and pan
assets/pbg-logo-and-pdf-fonts.js   the Pitch Black Group logo (PBG_LOGO_SVG) and the font widths for the PDF writer
vendor/                      other people's libraries, unchanged (see Licences)
```

Each source file starts with a header saying what is in it.

### The engine: `SP`

`js/engine/00-start.js` opens `const SP = (() => { …` and `31-generate-and-exports.js` closes it with the list of what SP
makes public (`return { … }`). The files in between are in the order the engine needs them:

| Files | What they do |
|---|---|
| 01–03 | settings (`SVC` service addresses, `PG` sheet sizes and scales), fetching (`getJSON`, `queryAll`), address search |
| 04–06 | site geometry and the plan transform, levels and fall from the contours, fetching the lot and contours |
| 07–12 | drawing: SVG helpers, title blocks, kerbs, the locality plan, `buildSVG` (a whole sheet), `svgToPdf` |
| 13–17 | existing services, building fit and hydrants, planning overlays, property connections, reading the aerial |
| 18–20 | detail plans, the stormwater network (pits, pipes, HGL, IFD), drainage analysis (catchments, flows) |
| 21–28 | imported overlays (PDF, DXF, pictures) and fitting them, surfaces (DEM, TIN, contours), design surfaces and batters, catchments from contours, drawing overlays and markups |
| 29–31 | fall arrows and legend, `buildDXF`, `generate` (the whole job for an address) |

The engine runs in a browser and in Node (`module.exports = SP` at the end), so it can be tested without a page.

### The page code

`js/app/00-start.js` opens the UI module (`if (typeof document !== 'undefined') (() => { …`). It holds `state` (the drawing:
shapes, sheets, layouts, overlays, the drainage network) and the helpers every other file uses (`$`, `setStatus`, `render`).
Files 01–09 are functions the page needs; `10-init-start.js` opens `init()`, which runs once when the page has loaded, and
files 11–16 are the inside of it (each wires up one part of the page). `js/workspace.js` then lays the controls out on screen.

A few things are shared between the files on `window`, named `window.__something` (for example `window.__SPState` is the
state, `window.__setTool` picks a drawing tool, `window.__ask` asks a question in a dialog).

### Conventions

- Text the user sees is plain Australian English. The UI is black and white with the accent `#a4532c`.
- Nothing is remembered between sessions except a project the user saves (`.gwk` in Groundwork, `.spt` in Sandpit).
- A comment goes on its own line or at the end of a line, never in the middle of code on one line.
- Groundwork shows Sandpit's work (pads, pits, pipes, lots) read only.
- Every web service is open government data; each one used is listed in the Sources panel.

## Testing

The tests run both tools in a headless browser (Playwright) against a made-up site (14 Jones St, Bardon: a grid of lots,
streets, buildings, an easement and a valley of contours) served by a mock of the Queensland services, so they need no network.
They open each tool, click every menu item, every control in every panel, every drawing tool and every right-click menu item,
then do a whole job (catchments, a pad, pits and pipes, layout sheets) and export every sheet as JPG, DXF and PDF, the
spreadsheet, DRAINS XML and LandXML, save the project and open it again. Any page error fails the run.

## Licences

- MapLibre GL JS – BSD-3-Clause
- PDF.js – Apache-2.0
- LibreDWG (WebAssembly build, for reading DWG) – GPL-3.0
- acadrust (WebAssembly build, for writing DWG; vendor/cadwasm.wasm.gz.b64, loaded by vendor/dwgkit.js) – Mozilla Public License 2.0.
  The wrapper around it (vendor/cadwasm-src: lib.rs, merge.rs; rebuild as BUILD.md says) adds cad_set_template / cad_merge: every DWG export
  is put into the PBG civil template (assets/PBG - Civil Template - LAYOUT.dwt, carried in the page as assets/pbg-civil-template.dwt.gz.b64).
  Source: https://github.com/hakanaktt/acadrust (commit 48df4368)
- polygon-clipping – MIT
- Delaunator – ISC
