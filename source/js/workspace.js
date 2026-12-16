// ==============================================================================================================
// workspace.js – the screen layout, built over the controls in html/controls.html once the page has loaded: the menu bar, the side
// rail and panels, the tool palette, Sandpit's ribbon (tabs, panels, drop-downs, layer control, quick access), the step-by-step site
// investigation, the command search (Ctrl+K), the zoom and pan of the drawing area, keyboard shortcuts and the PBG logo.
// ==============================================================================================================
(() => {   // workspace layout: the same controls as the page version, arranged in ribbons, side bars and a tool palette, with a deep view zoom on the plan
  'use strict';
  const $ = id => document.getElementById(id);
  const el = (tag, attrs, kids) => { const e = document.createElement(tag); for (const k in attrs || {}) { if (k === 'html') e.innerHTML = attrs[k]; else if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); } for (const c of kids || []) if (c) e.appendChild(c); return e; };
  const S = (d, extra) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + (extra || '') + '</svg>';
  const I = {
    das: S('<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 12h5M10 16h5"/><circle cx="4" cy="20" r=".6"/><circle cx="3.4" cy="16" r=".5"/>'),
    steps: S('<path d="M10 6h10M10 12h10M10 18h10"/><path d="M3.5 6l1.5 1.5L8 4.5M3.5 12l1.5 1.5L8 10.5M3.5 18l1.5 1.5L8 16.5"/>'),
    line: S('<path d="M4 20L20 4"/>'),
    genplans: S('<rect x="7" y="3" width="14" height="11" rx="1"/><path d="M17 3v11"/><path d="M4 7v12a1 1 0 0 0 1 1h13"/><path d="M9.5 6.5l2.5 2.5 2.5-3"/>'),   // (Generate plans: layout sheets with their title block, ticked)
    arrow: S('<path d="M4 20L19 5"/><path d="M11 5h8v8"/>'),
    arc: S('<path d="M4 21C4 11 10 5 20 4"/>'),
    poly: S('<path d="M5 20l4-9 4 5 4-12 2 6"/>'),
    dim: S('<path d="M3 7v10M21 7v10M3 12h18"/><path d="M7 9.5L3.5 12 7 14.5M17 9.5l3.5 2.5-3.5 2.5"/>'),
    rect: S('<rect x="4" y="6" width="16" height="12"/>'),
    circle: S('<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>'),
    polygon: S('<path d="M5 4h14l-5 7 5 9H5z"/>'),
    callout: S('<rect x="9" y="3" width="12" height="9" rx="1"/><path d="M9 10L3 20"/><path d="M3 20l1-4M3 20l4-1.5"/><path d="M12 6.5h6M12 9h4"/>'),
    text: S('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'),
    measure: S('<rect x="2.5" y="8" width="19" height="8" rx="1" transform="rotate(-30 12 12)"/><path d="M8.2 10.5l1 1.7M11 8.9l1.6 2.8M13.8 7.3l1 1.7"/>'),
    measclr: S('<rect x="2.5" y="8" width="19" height="8" rx="1" transform="rotate(-30 12 12)"/><path d="M15 15l6 6M21 15l-6 6"/>'),
    edit: S('<path d="M5 3l12 8-5.5 1.2L9 18z" fill="currentColor" fill-opacity=".15"/><rect x="15" y="15" width="5" height="5"/>'),
    del: S('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>'),
    clear: S('<path d="M3 21h18"/><path d="M14 4l6 6-8 8H8l-4-4z"/><path d="M9 9l6 6"/>'),
    undo: S('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'),
    redo: S('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>'),
    pave: S('<path d="M3 20l3-16h12l3 16z"/><path d="M12 6v2M12 11v2M12 16v2"/>'),
    editpave: S('<path d="M3 20l3-16h12l3 16z" stroke-dasharray="2 2"/><path d="M10 10l7 4-3 .8L13 18z" fill="currentColor"/>'),
    paveauto: S('<path d="M3 20l3-16h12l3 16z"/><path d="M15.5 2.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" fill="currentColor"/><path d="M12 11v2M12 16v2"/>'),
    catch: S('<path d="M4 6l7-3 9 4-2 12-12 1z" stroke-dasharray="3 2"/><path d="M12 8c2 3 3 4.5 3 6a3 3 0 01-6 0c0-1.5 1-3 3-6z"/>'),
    editcatch: S('<path d="M4 6l7-3 9 4-2 12-12 1z" stroke-dasharray="3 2"/><path d="M10 9l7 4-3 .8L13 17z" fill="currentColor"/>'),
    fireset: S('<path d="M12 21a7 7 0 01-7-7c0-3 2-6 4-8 0 3 2 4 3 4 0-3 1-6 4-8-1 4 3 6 3 10a7 7 0 01-7 9z"/><path d="M9 14h6"/>'),
    struct: S('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>'),
    editstruct: S('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10" stroke-dasharray="2 2"/><path d="M10 11l7 4-3 .8L13 19z" fill="currentColor"/>'),
    restore: S('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M14 16a2.5 2.5 0 11-1-2"/><path d="M13 12.5V14h1.5"/>'),
    hose: S('<path d="M4 20c0-6 4-6 7-9s3-7 9-7"/><circle cx="4" cy="20" r="1.6" fill="currentColor"/><path d="M17 2l3 2-2 3"/>'),
    hosereset: S('<path d="M4 20c0-6 4-6 7-9s3-7 9-7"/><path d="M14 20a3 3 0 105-3"/><path d="M19 15v2h-2"/>'),
    hand: S('<path d="M8 13V5.5a1.5 1.5 0 013 0V12M11 11V4a1.5 1.5 0 013 0v8M14 11V5.5a1.5 1.5 0 013 0V13M17 9.5a1.5 1.5 0 013 0V15a6 6 0 01-6 6h-2a6 6 0 01-5-2.7L4 14a1.5 1.5 0 012.4-1.8L8 14"/>'),
    zin: S('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6"/>'),
    zout: S('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M7.5 10.5h6"/>'),
    zfit: S('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><rect x="8" y="8" width="8" height="8"/>'),
    planpan: S('<path d="M12 2v20M2 12h20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3"/>'),
    centre: S('<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M12 9v6M9 12h6"/>'),
    redraw: S('<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/>'),
    save: S('<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>'),
    open: S('<path d="M3 7V5h6l2 2h10v12H3z"/><path d="M3 10h18"/>'),
    pdf: S('<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6"/><text x="7.3" y="18.5" font-size="6" font-family="Arial" font-weight="700" fill="currentColor" stroke="none">PDF</text>'),
    jpg: S('<rect x="3" y="4" width="18" height="16" rx="1"/><circle cx="9" cy="9.5" r="1.8"/><path d="M3 18l6-5 4 3 3-2 5 4"/>'),
    dxf: S('<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6"/><text x="7.3" y="18.5" font-size="6" font-family="Arial" font-weight="700" fill="currentColor" stroke="none">DXF</text>'),
    dwg: S('<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6"/><text x="6.6" y="18.5" font-size="6" font-family="Arial" font-weight="700" fill="currentColor" stroke="none">DWG</text>'),
    maps: S('<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>'),
    site: S('<path d="M12 21s7-6.2 7-12a7 7 0 00-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>'),
    props: S('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/><circle cx="12" cy="12" r="6.5"/>'),
    sheets: S('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>'),
    presets: S('<path d="M12 3a9 9 0 100 18c1.2 0 1.7-1 1.2-1.9-.6-1.1 0-2.3 1.3-2.3H17a4 4 0 004-4c0-5.4-4-9.8-9-9.8z"/><circle cx="7.5" cy="11.5" r="1.3" fill="currentColor"/><circle cx="9.5" cy="7" r="1.3" fill="currentColor"/><circle cx="14.5" cy="7" r="1.3" fill="currentColor"/>'),
    detail: S('<rect x="2.5" y="3" width="13" height="10" stroke-dasharray="2.5 1.8"/><circle cx="16" cy="15" r="4"/><path d="M19 18l3 3"/>'),
    detailp: S('<rect x="2.5" y="5" width="8" height="10" stroke-dasharray="2.5 1.8"/><rect x="13" y="3" width="8.5" height="18" rx=".5"/><rect x="14.8" y="7" width="5" height="6"/>'),
    snap: S('<path d="M5 3h4v8a3 3 0 006 0V3h4v8a7 7 0 01-14 0z"/><path d="M5 7h4M15 7h4"/>'),
    search: S('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>'),
    show: S('<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12l9 5 9-5M3 16l9 5 9-5"/>'),
    services: S('<path d="M3 8h18M3 16h18"/><circle cx="8" cy="8" r="2" fill="currentColor"/><circle cx="16" cy="16" r="2" fill="currentColor"/>'),
    proposed: S('<path d="M5 3h10l4 4v14H5z"/><path d="M8 11h8v6H8z"/><path d="M8 8h4"/>'),
    layout: S('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
    title: S('<rect x="2" y="5" width="20" height="14" rx="1"/><path d="M2 15h20M12 15v4M7 15v4"/>'),
    settings: S('<circle cx="12" cy="12" r="3"/><path d="M19.4 13.5a7.6 7.6 0 000-3l2-1.5-2-3.5-2.4 1a7.6 7.6 0 00-2.6-1.5L14 2.5h-4l-.4 2.5A7.6 7.6 0 007 6.5l-2.4-1-2 3.5 2 1.5a7.6 7.6 0 000 3l-2 1.5 2 3.5 2.4-1a7.6 7.6 0 002.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 002.6-1.5l2.4 1 2-3.5z"/>'),
    overlays: S('<path d="M12 3l9 5-9 5-9-5z" stroke-dasharray="2.2 1.6"/><path d="M3 13l9 5 9-5"/><path d="M17 15.5v6M14 18.5h6"/>'),
    catline: S('<path d="M3 18l6-3 6 2 6-4"/><path d="M8 4v6M6 8l2 2 2-2M16 3v7M14 8l2 2 2-2"/>'),
    catzoom: S('<path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5"/><path d="M7 15c1.5-3 3-4.5 5-4.5s3 1.5 5-1.5" stroke-dasharray="2 1.4"/><rect x="10" y="11.5" width="4" height="4"/>'),
    catext: S('<rect x="8" y="10" width="8" height="8"/><path d="M4 3l3 5M12 2v6M20 3l-3 5"/><path d="M6 7l1 1 1-1.5M11 6.5l1 1.5 1-1.5M16 6.5l1 1.5 1-1"/>'),
    drncat: S('<rect x="3" y="14" width="5" height="5"/><rect x="16" y="14" width="5" height="5"/><path d="M8 16.5h8"/><path d="M3 10c3-6 15-6 18 0" stroke-dasharray="2 1.5"/>'),
    drnsize: S('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3.5"/><path d="M2 12h3M19 12h3M12 2v3"/>'),
    pad: S('<path d="M2 18l5-6h10l5 6z"/><path d="M7 12V9M17 12V9" stroke-dasharray="1.4 1"/><path d="M4 21h16"/>'),
    plbrecalc: S('<path d="M4 14h7v6" stroke-width="1.8"/><path d="M4 17h4"/><path d="M13 6a6 6 0 1 1-1.5 9.5"/><path d="M13 2.5V6.2h3.7"/>'),
    plb: S('<path d="M4 4h16v16H4z" stroke-width="1.6"/><path d="M12 4v16" stroke-dasharray="3 2" stroke-width="2.2"/>'),
    fl: S('<path d="M3 17l5-7 6 4 7-9" stroke-dasharray="5 1.6 1 1.6" stroke-width="2"/><path d="M8 10v8M14 14v5" stroke-width="1.1"/><path d="M5 21h16" stroke-width="1.1"/>'),
    dpave: S('<path d="M3 8h18v8H3z"/><path d="M6 8l-3 3M10 8l-7 7M14 8l-8 8M18 8l-8 8M21 9l-7 7M21 13l-3 3" stroke-width="1.1"/>'),
    vz: S('<path d="M12 3l4 4-4 4-4-4z" fill="currentColor" fill-opacity=".25"/><path d="M12 11v9M8 20h8"/><path d="M17 4h4M19 2v4" stroke-width="1.3"/>'),
    offs: S('<path d="M3 16c4-6 8-8 12-8h6"/><path d="M3 21c4-6 8-8 12-8h6" stroke-dasharray="2.5 1.8"/><path d="M18 3v7M16 8l2 2 2-2" stroke-width="1.3"/>'),
    join: S('<path d="M2 15l5-5h4"/><path d="M13 10h4l5-5"/><circle cx="12" cy="10" r="2" fill="currentColor"/><path d="M9 17l3 3 3-3" stroke-width="1.3"/>'),
    brk: S('<path d="M2 14l6-4h3"/><path d="M13 13h3l6-5"/><path d="M11 6l2 12" stroke-width="1.3" stroke-dasharray="2 1.5"/>'),
    rwall: S('<path d="M4 20V8l16-3v15" stroke-width="2.4"/><path d="M8 20v-5M12 20v-6M16 20v-7"/>'),
    xsec: S('<path d="M3 15c3-4 5-6 8-5s4 4 7 2 3-4 3-4" /><path d="M3 18c4-2 7-3 10-2s5 1 8-1" stroke-dasharray="2 1.6"/><path d="M3 5v14M21 5v14"/>'),
    cutfill: S('<path d="M3 13c3-5 6-6 9-3s6 3 9-2"/><path d="M3 17h18"/><path d="M6 12l3 3M9 10l4 5" stroke-width="1.1"/><path d="M15 13l3-2M17 15l3-3" stroke-width="1.1"/>'),
    drnstm: S('<path d="M14 3H6a1 1 0 00-1 1v16a1 1 0 001 1h12a1 1 0 001-1V8z"/><path d="M14 3v5h5"/><circle cx="8.5" cy="16" r="1.6"/><circle cx="15.5" cy="12.5" r="1.6"/><path d="M10 15.25l4-2"/>'),
    drnxml: S('<path d="M14 3H6a1 1 0 00-1 1v16a1 1 0 001 1h12a1 1 0 001-1V8z"/><path d="M14 3v5h5"/><path d="M8.5 12.5l-2 2 2 2M15.5 12.5l2 2-2 2M13 11.5l-2 6"/>'),
    drnxls: S('<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M4 8h16M4 13h16M4 18h16M10 3v18"/>'),
    povl: S('<rect x="3.5" y="3.5" width="17" height="17" rx="1"/><path d="M3.5 14c4-1 6-5 9-6.5s5.5-1 8-.5" stroke-dasharray="2 1.4"/><path d="M3.5 17.5L7 14M3.5 20.5l7-7M7 20.5l6.5-6.5M10.5 20.5l7-7M14 20.5l6.5-6.5M17.5 20.5l3-3M9 12l3.5-3.5M13.5 10.5l2.5-2.5"/>'),
    flood: S('<path d="M12 2.8c2.7 3.5 4.3 5.7 4.3 7.8a4.3 4.3 0 01-8.6 0c0-2.1 1.6-4.3 4.3-7.8z"/><path d="M3 17.5c1.5-1.2 3-1.2 4.5 0s3 1.2 4.5 0 3-1.2 4.5 0 3 1.2 4.5 0"/><path d="M3 21c1.5-1.2 3-1.2 4.5 0s3 1.2 4.5 0 3-1.2 4.5 0 3 1.2 4.5 0"/>'),
    earth: S('<path d="M2 19l5-7h10l5 7z"/><path d="M7 12V7h10v5" stroke-dasharray="1.6 1.2"/><path d="M12 4v3"/>'),
    surfaces: S('<path d="M3 17c3-2 6-2 9 0s6 2 9 0"/><path d="M5 12.5c2.5-1.6 5-1.6 7 0s4.5 1.6 7 0" stroke-dasharray="2.2 1.5"/><path d="M7 8c1.8-1.2 3.5-1.2 5 0s3.2 1.2 5 0"/>'),
    drainmode: S('<path d="M12 3c3 4.2 5.5 7.2 5.5 10.2A5.5 5.5 0 0112 19a5.5 5.5 0 01-5.5-5.8C6.5 10.2 9 7.2 12 3z"/><path d="M3 21h18" stroke-width="1.2"/>'),
    svcl: S('<path d="M3 17c4-1 6-6 9-6s5 4 9 3" stroke-width="2"/><path d="M4 7h4M6 5v4" stroke-width="1.2"/>'),
    nsvcl: S('<path d="M3 18c4-6 8-10 18-12" stroke-width="2.2"/><path d="M15 15h6M18 12v6"/>'),
    nsvcp: S('<circle cx="10" cy="12" r="5" stroke-width="1.8"/><path d="M16 18h6M19 15v6"/>'),
    svcp: S('<path d="M3 12h4M17 12h4"/><circle cx="12" cy="12" r="4.5"/><path d="M9 9l6 6M15 9l-6 6" stroke-width="1.1"/>'),
    pitpipe: S('<rect x="3" y="9" width="6" height="6"/><rect x="15" y="9" width="6" height="6"/><path d="M9 12h6" stroke-width="2.2"/>'),
    catcut: S('<path d="M4 6c4-3 12-3 16 1v10c-4 3-12 3-16 0z"/><path d="M2 15L22 9" stroke-dasharray="3 2"/>'),
    catclr: S('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M12 10c-1.5 2.2-2.5 3.6-2.5 4.8a2.5 2.5 0 005 0c0-1.2-1-2.6-2.5-4.8z"/>'),
    catcommon: S('<path d="M3 5h8v14H3zM13 5h8v14h-8z"/><path d="M12 3v18" stroke-dasharray="2 1.5"/>'),
    catpt: S('<path d="M12 3c-3 4.5-5 7.4-5 10a5 5 0 0010 0c0-2.6-2-5.5-5-10z"/><path d="M3 21h18" stroke-dasharray="2 2"/><path d="M12 13v5M10 16l2 2 2-2"/>'),
    manual: S('<path d="M4 4.5A1.5 1.5 0 015.5 3H11v17H5.5A1.5 1.5 0 014 18.5z"/><path d="M20 4.5A1.5 1.5 0 0018.5 3H13v17h5.5a1.5 1.5 0 001.5-1.5z"/><path d="M6.5 7h2.5M6.5 10h2.5M15 7h2.5M15 10h2.5"/>'),
    sources: S('<path d="M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>'),
    about: S('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
    close: S('<path d="M6 6l12 12M18 6L6 18"/>'),
    import: S('<path d="M4 14v5a1 1 0 001 1h14a1 1 0 001-1v-5"/><path d="M12 3v11M7.5 9.5L12 14l4.5-4.5"/>'),
    export: S('<path d="M4 14v5a1 1 0 001 1h14a1 1 0 001-1v-5"/><path d="M12 14V3M7.5 7.5L12 3l4.5 4.5"/>')
  };
  const wsApi = {};   // what the later blocks share (menus, panels, modes)
  // ---- one source, two tools: Groundwork (the site as it is) and Sandpit (the concept design); the build sets window.__GW_APP
  const APP = window.__GW_APP === 'sandpit' ? 'sandpit' : 'groundwork', SPA = APP === 'sandpit', APPN = SPA ? 'Sandpit' : 'Groundwork';
  if (SPA && $('detDA')) $('detDA').remove();   // (development applications: Groundwork only)
  const GW_MARK = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="12" fill="#a4532c"/><g fill="none" stroke="#f6ead2" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M47.5 19.5A19.5 19.5 0 1 0 51.5 32H32"/><path d="M42 24.5A12.5 12.5 0 1 0 44.5 32"/><path d="M37 28.6A5.6 5.6 0 1 0 37.6 32"/></g></svg>';
  const SP_MARK = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="12" fill="#a4532c"/><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M41.43 21.34C38.97 18.55 35.61 17.24 32 17.24c-5.17 0-8.86 2.95-8.86 7.05 0 9.51 17.71 6.07 17.71 15.58 0 4.26-3.77 6.89-8.86 6.89-3.69 0-7.22-1.31-9.59-3.94" stroke="#f6ead2" stroke-width="15.2"/><path d="M41.43 21.34C38.97 18.55 35.61 17.24 32 17.24c-5.17 0-8.86 2.95-8.86 7.05 0 9.51 17.71 6.07 17.71 15.58 0 4.26-3.77 6.89-8.86 6.89-3.69 0-7.22-1.31-9.59-3.94" stroke="#a4532c" stroke-width="9.6"/><path d="M41.43 21.34C38.97 18.55 35.61 17.24 32 17.24c-5.17 0-8.86 2.95-8.86 7.05 0 9.51 17.71 6.07 17.71 15.58 0 4.26-3.77 6.89-8.86 6.89-3.69 0-7.22-1.31-9.59-3.94" stroke="#f6ead2" stroke-width="2.8"/></g></svg>';   // the Sandpit mark: an S drawn as contour lines, as the Groundwork G is
  // where the other tool is: beside this file (Groundwork_….html ↔ Sandpit_….html), or on the web site (…github.io/groundwork/ ↔ …github.io/sandpit/, a repository each)
  const LIVE = { groundwork: 'https://jamesblyth85-dev.github.io/groundwork/', sandpit: 'https://jamesblyth85-dev.github.io/sandpit/' };
  const urlOf = to => { const h = location.href.split('#')[0].split('?')[0];
    if (location.protocol === 'file:') { const dir = h.replace(/[^/]*$/, ''), n = h.slice(dir.length), re = SPA ? /sandpit/i : /groundwork/i;
      if (re.test(n)) return dir + n.replace(re, m => { const t = to === 'sandpit' ? 'sandpit' : 'groundwork'; return m === m.toUpperCase() ? t.toUpperCase() : m[0] === m[0].toUpperCase() ? t[0].toUpperCase() + t.slice(1) : t; }); return LIVE[to]; }
    if (/^https?:$/.test(location.protocol) && /github\.io$/.test(location.hostname)) { try { return new URL(to === APP ? './' : '../' + to + '/', h).href; } catch (_) { /* fall through */ } }
    return LIVE[to]; };
  // ---- build the frame
  const body = document.body; body.classList.add('ws', 'noplan'); body.classList.add(SPA ? 'appSP' : 'appGW');
  body.classList.add('wsNoRight');   // the tool palette on the right is off to start with: 'Show tools' at the top right (or Alt+2) brings it up
  { const mb = $('manualBox'); if (mb) for (const n of mb.querySelectorAll('[data-app]')) if (n.dataset.app !== APP) n.remove(); }   // the manual: the parts for this tool
  const top = el('div', { id: 'wsTop' }), props = el('div', { id: 'wsProps' }), wsb = el('div', { id: 'wsBody' }), rail = el('nav', { id: 'wsRail' }), panel = el('aside', { id: 'wsPanel' });
  const canvas = el('section', { id: 'wsCanvas' }), tools = el('div', { id: 'wsTools' }), status = el('div', { id: 'wsStatus' });
  const pHd = el('div', { id: 'wsPanelHd' }), pTitle = el('span'), pClose = el('button', { class: 'ib', type: 'button', title: 'Close the side panel', html: I.close }), pBd = el('div', { id: 'wsPanelBd' });
  pHd.append(pTitle, pClose); panel.append(pHd, pBd);
  wsb.append(rail, panel, canvas, tools);
  const ws = el('div', { id: 'ws' }, [top, wsb, status]); body.appendChild(ws);
  const grp = (parent, label, cls) => { const g = el('div', { class: 'wsg' + (cls ? ' ' + cls : '') }); if (label) g.appendChild(el('span', { class: 'wsl', text: label })); (parent.__r1 || parent).appendChild(g); return g; };
  const icon = (b, key, label) => { if (!b) return b; if (!b.title) b.title = label; b.setAttribute('aria-label', label || b.title); b.innerHTML = I[key]; b.classList.add('ib'); return b; };
  const iconTxt = (b, key) => { if (!b) return b; const t = b.textContent.trim(); b.innerHTML = I[key] + '<span>' + t + '</span>'; b.classList.add('ib', 'txt'); return b; };
  // top ribbon: brand, address, project, edit, export
  const brand = el('div', { id: 'wsBrand', title: SPA ? 'Sandpit – the concept design: earthworks, drainage, services and lots' : 'Groundwork – the site as it is: the lot, contours, services, overlays and drainage' }, [el('span', { class: 'gwMark', html: SPA ? SP_MARK : GW_MARK }), el('b', { html: SPA ? 'SAND<i>PIT</i>' : 'GROUND<i>WORK</i>' })]); top.appendChild(brand);
  const addrBox = el('div', { id: 'wsAddr' }); top.appendChild(addrBox); addrBox.append(el('span', { class: 'wsAddrIc', html: I.search }), $('addr').closest('.addrwrap'), $('go'));
  { const r1 = el('div', { id: 'wsTop2' }); while (top.lastChild && top.lastChild !== addrBox) r1.insertBefore(top.lastChild, r1.firstChild); top.appendChild(r1); top.__r1 = r1; }
  { const r0 = $('cardAddr').querySelector('.row'); if (r0 && !r0.querySelector('input,button,select')) r0.style.display = 'none'; }
  $('addr').placeholder = 'Queensland address, e.g. 37 Glenbrae St, The Gap'; $('addr').removeAttribute('autofocus');
  const gProj = grp(top, 'Project'); gProj.append(icon($('saveSet'), 'save', 'Save project'), icon($('loadSet'), 'open', 'Load project'), $('setFile'));
  const gEdit = grp(top, 'Edit', 'needplan'); gEdit.append(icon($('dUndo2'), 'undo', 'Undo (Ctrl+Z)'), icon($('dRedo'), 'redo', 'Redo (Ctrl+Y)'));
  top.insertBefore(gProj, top.__r1); top.insertBefore(gEdit, top.__r1);   // project and undo sit on the right of the address bar
  // import and export: each its own side panel
  const xrow = (title, desc, ...ctrls) => el('div', { class: 'wsXRow' }, [el('div', { class: 'wsXHd' }, ctrls), desc ? el('div', { class: 'hint', text: desc }) : null]);
  const relabel = (lbl, t) => { if (lbl) for (const n of lbl.childNodes) if (n.nodeType === 3 && n.textContent.trim()) n.textContent = ' ' + t; };
  iconTxt($('dlPdf'), 'pdf'); iconTxt($('dlJpg'), 'jpg'); iconTxt($('dlDxf'), 'dwg'); iconTxt($('dlMaps'), 'maps');
  { const short = (id, t) => { const sp = $(id) && $(id).querySelector('span'); if (sp) sp.textContent = t; }; short('dlPdf', 'PDF'); short('dlJpg', 'JPG'); short('dlDxf', 'DWG'); short('dlMaps', 'Infrastructure maps'); }
  relabel($('pdfMarkLbl'), 'Editable markups (Bluebeam)'); $('pdfMarkLbl').classList.add('chk'); relabel($('dxfAerialLbl'), 'Include the aerial (ZIP)'); relabel($('cadDxfLbl'), 'Save as DXF instead');
  const expBox = el('div', { id: 'wsExpBox', class: 'needplan' }, [
    xrow('PDF', 'Every sheet (the layout and each detail plan) in one vector PDF, with named layers.', $('dlPdf'), $('pdfMarkLbl')),
    xrow('JPG', 'The sheet on screen, as a picture.', $('dlJpg')),
    xrow('DWG', 'The CAD drawing: the plan in MGA coordinates (or an overlay\'s own coordinates), with the title block in paper space, as a DWG (AutoCAD 2018 format). Tick DXF for a DXF instead. With the aerial: a ZIP of the drawing with the aerial attached in place under the linework (georeferenced), the JPG to keep beside it and its world file.', $('dlDxf'), $('cadDxfLbl'), $('dxfAerialLbl'), $('dxfCoordLbl')),
    xrow('Civil 3D', 'Still being developed: this may not work yet. The stormwater pits and pipes as LandXML, for Civil 3D to import as a pipe network (Insert → LandXML). In the same coordinates as the DXF.', (() => { const b = iconTxt(el('button', { class: 'btn', type: 'button', id: 'xDrnLxml', title: 'Civil 3D pipe network: the stormwater pits and pipes as LandXML to import into Civil 3D. Still being developed: it may not work yet.', text: 'Civil 3D pipe network (in development)' }), 'drnstm'); b.onclick = () => { const t = $('dDrnLxml'); if (t) t.click(); }; return b; })()),
    xrow('Maps', 'All services, sewer, water and stormwater maps of this site, in one ZIP.', $('dlMaps'), $('mapsFmt')),
    xrow('Maps + locality', 'The four infrastructure maps and the locality plan, in one ZIP (same file type as the maps; with DWG or DXF the locality plan is a PDF).', $('dlMapsLoc'))]);
  { const strip = id => { const g = $(id) && $(id).closest('.dxfgrp'); if (g && !g.children.length) g.remove(); }; strip('dlDxf'); }
  const ibtn = (key, label, target, title) => { const b = el('button', { class: 'ib txt wsBig', type: 'button', title: title || label, html: I[key] + '<span>' + label + '</span>' }); b.onclick = () => { const t = $(target); if (t && !t.disabled) t.click(); }; return b; };
  const impBox = el('div', { id: 'wsImpBox' }, [
    xrow('Project', 'Open a project file saved earlier: the site, layout, drawings and title block come back as they were.', ibtn('open', 'Load project', 'loadSet')),
    xrow('Proposed plan', 'A proposed site plan or survey to lay over the site: a PDF, DXF, DWG or picture. Once added, it is listed in the Overlays panel, where its Settings button opens its position, scale and colour settings.', ibtn('proposed', 'Add overlay', 'ovImport', 'Add an overlay: a proposed site plan as a PDF, DXF or picture')),
    xrow('', 'Or copy a picture and press Ctrl+V on the page.', ibtn('jpg', 'Paste picture', 'ovPaste')),
    xrow('Design surface', 'A design DXF or DWG (3D faces, or contour lines at their levels) to compare with the existing ground: design contours, cross sections and cut / fill. When you import a DXF or DWG as an overlay you are also asked whether it is the design surface.', ibtn('import', 'Design surface (DXF/DWG)', 'desImp')),
    xrow('Title block', 'Your own title block as a DXF. It is used on every sheet.', ibtn('title', 'Upload title block (DXF)', 'tbLoad'))]);
  const gPlan = grp(top, '', 'needplan'); gPlan.append(iconTxt($('redraw'), 'redraw'));
  { const x = $('msExpand'); if (x) { x.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5M4 4l6 6M20 4l-6 6M4 20l6-6M20 20l-6-6"/></svg><span>Expand view</span>'; x.classList.add('ib', 'txt'); gPlan.append(x); } }   // model space: another ring of data all round
  { const x = $('dlCancel'); if (x) { x.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/></svg><span>Stop downloading</span>'; x.classList.add('ib', 'txt'); gPlan.append(x); } }   // shown while data is coming in
  // property bar: drawing style, scale, text size
  // properties of the selected object (or of the tool in use): a panel at the side, like Revu's, so the plan never changes size
  const propsBox = el('div', { id: 'wsPropsBox' }), propsNone = el('div', { class: 'hint wsPropsNone', text: 'Select a drawing, callout or text box (or pick a drawing tool) to see its properties here.' });
  const prow = (label, ctrl) => { const r = el('div', { class: 'wsPRow' }); r.append(el('span', { class: 'wsPL', text: label }), ctrl); return r; };
  const gSty = el('div', { class: 'wsPGrp' }, [el('div', { class: 'wsSub', text: 'Drawing' }), prow('Colour', $('dCol')), prow('Line width', $('dWBox')), prow('Line opacity', $('dLo').closest('label')), prow('Arrowhead', $('dAht')), prow('Head size', $('dAhs')), prow('Rotation', $('dRotBox')), prow('Units', $('dUn')), prow('Fill', $('dFill').closest('label')), prow('Fill colour', $('dFc')), prow('Fill opacity', $('dFa').closest('label')), prow('Area label', $('dArea').closest('label')), prow('Area units', $('dAu'))]);
  const gNote = el('div', { class: 'wsPGrp' }, [el('div', { class: 'wsSub', text: 'Callout / text box' })]);
  for (const c of [...$('noteProps').children]) {
    if (c.classList.contains('plabel')) continue;
    if (c.classList.contains('nbtns')) { gNote.appendChild(prow(c.querySelector('[data-sz]') ? 'Size' : c.querySelector('[data-al]') ? 'Alignment' : 'Font style', c)); continue; }
    const t = [...c.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim(); for (const n of [...c.childNodes]) if (n.nodeType === 3) n.remove();
    if (c.id === '' && c.querySelector('#nFszAuto')) { c.append(' Auto'); const last = gNote.lastChild; if (last && last.classList.contains('wsPRow')) { last.appendChild(c); continue; } }
    gNote.appendChild(prow(({ Line: 'Line colour', Fill: 'Fill colour', Font: 'Font colour' })[t] || t, c));
  }
  const gCat = el('div', { class: 'wsPGrp' }, [el('div', { class: 'wsSub', text: 'Catchments' }), $('catProps')]);
  const gDet = el('div', { class: 'wsPGrp' }, [el('div', { class: 'wsSub', text: 'Detail reference' }), $('detRefProps')]);
  const gDrn = el('div', { class: 'wsPGrp' }, [el('div', { class: 'wsSub', text: 'Drainage network' }), $('drnProps')]);
  const gEwT = el('div', { class: 'wsSub', text: 'Earthworks pad' }), gEw = el('div', { class: 'wsPGrp' }, [gEwT, $('padProps'), prow('Cut / fill opacity', $('cfOpBox'))]);   // an earthworks pad: everything on its right-click menu, each corner's level, and how solid the cut / fill colours are
  propsBox.append(propsNone, gEw, gSty, gNote, gCat, gDet, gDrn);
  // drawing scale and text scale: always on show, in the top ribbon
  const gSc = grp(top, 'Scale', 'needplan'); gSc.append($('scale'), el('span', { class: 'wsl', text: '1 :' }), $('scaleCustom'), $('scDown'), $('scUp'), $('scaleVal'));
  const gTs = grp(top, 'Text', 'needplan'); gTs.append($('tsDown'), $('tsVal'), $('tsUp'));
  gPlan.parentNode.insertBefore(gSc, gPlan); gPlan.parentNode.insertBefore(gTs, gPlan);
  props.hidden = true;
  const gCtx = grp(top, '', 'wsCtx needplan'); gCtx.hidden = true; gPlan.after(gCtx);   // the context options: what can be done with what is selected
  { // the context options in the top bar (with the scale): a catchment selected – split, merge, fraction impervious, type, zoom to, delete; another drawing – properties,
    // delete; nothing selected in drainage mode – the catchment tools. Looked at a few times a second, and redrawn only when something changed.
    let sig = '';
    setInterval(() => {
      let c = null; try { c = window.__ctx ? window.__ctx() : null; } catch (e) { c = null; }
      const s2 = c ? c.key + '|' + c.title + '|' + c.items.map(i => i.label + (i.on ? '*' : '')).join(',') : ''; if (s2 === sig) return; sig = s2;
      gCtx.textContent = ''; gCtx.hidden = !c || !c.items.length && !c.title; if (!c) return;
      gCtx.appendChild(el('span', { class: 'wsl wsCtxT', text: c.title }));
      for (const it of c.items) { const b = el('button', { class: 'btn sm wsCtxB' + (it.on ? ' on' : ''), type: 'button', text: it.label, title: it.tip || it.label }); b.onclick = () => { try { it.fn(); } catch (e) { console.error(e); } sig = ''; }; gCtx.appendChild(b); }
    }, 350);
  }
  { // the properties panel shows only what applies to the tool in use or the selected object; it comes to the front if the side panel is open (the panel never opens by itself, so the plan keeps its size)
    const SHAPE_T = ['line', 'arrow', 'arc', 'poly', 'dim', 'rect', 'polygon', 'circle'], NOTE_T = ['callout', 'textbox']; let last = '', back = null, flyK = '';
    const upd = () => {
      const st = window.__SPState; if (!st || !paneEl.props) return;
      const sh = st.sel != null && !String(st.sel).startsWith('hose:') ? (st.shapes || []).find(x => String(x.id) === String(st.sel)) : null;
      const mk = SHAPE_T.includes(st.tool) || !!(sh && !sh.imp && !sh.cat && !sh.struct), nt = NOTE_T.includes(st.tool) || st.selNote != null;
      const other = sh && (sh.imp || sh.cat || sh.struct) ? (sh.imp ? 'Pavement area' : sh.cat ? 'Catchment ' + (sh.name || '') : 'Structure') : st.selBox ? ({ legend: 'Legend box', info: 'Site details box', drain: 'Drainage catchments box', cat: 'Catchment summary box' })[st.selBox] || 'Box' : st.selCnKey && st.selNote == null ? 'Property connection note' : '';
      const ct = !!(sh && sh.cat) || ['cat', 'editcat', 'catpt', 'catline', 'catcut'].includes(st.tool) || (!mk && !nt && !other && (st.shapes || []).some(x => x.cat)), dn = !!st.selDrn && st.sheet === 0, dt = st.selDet != null && st.sheet === 0, ew = !!(sh && (sh.pad || sh.wall)) || ['pad', 'rwall'].includes(st.tool), key = (ew ? 'e' + (sh ? JSON.stringify([sh.pad ? 1 : 0, sh.pts, sh.z, sh.bat, sh.fr]) : st.tool) : '') + (dn ? 'n' + st.selDrn.k + st.selDrn.id + JSON.stringify(((st.drn || {}).pits || []).find(p => p.id === st.selDrn.id) || ((st.drn || {}).pipes || []).find(q => q.id === st.selDrn.id) || {}) : '') + '|' + (mk ? 1 : 0) + '' + (nt ? 1 : 0) + (ct ? 1 : 0) + '|' + other + '|' + st.sel + '|' + (dt ? 'd' + st.selDet + JSON.stringify((st.details[st.selDet] || {}).ref || {}) : '');
      if (!SPA) {   // Groundwork: the properties slide out when an object is selected, and away when nothing is (Esc hides them till the next one)
        const objK = sh ? 'sh' + sh.id : st.selNote != null ? 'n' + st.selNote : dt ? 'd' + st.selDet : dn ? 'r' + JSON.stringify(st.selDrn) : '';
        if (objK && objK !== flyK && window.__propsFly) window.__propsFly(true); else if (!objK && flyK && window.__propsFly) window.__propsFly(false); flyK = objK; }
      if (key === last) return; last = key; gEw.hidden = !ew; if (ew) { gEwT.textContent = sh && sh.wall ? 'Retaining wall' : 'Earthworks pad'; if (window.__padUi) window.__padUi($('padProps')); } gSty.hidden = !mk; gNote.hidden = !nt; gCat.hidden = !ct || dt; if (ct && window.__catPropsUi) window.__catPropsUi(); gDet.hidden = !dt; if (dt && window.__detRefUi) window.__detRefUi(); gDrn.hidden = !dn; if (dn && window.__drnUi) window.__drnUi(); if (dn) gCat.hidden = true; propsNone.hidden = mk || nt || !!(sh && sh.cat) || dt || dn;
      propsNone.textContent = other ? other + ' selected: drag it to move it' + (st.selBox ? ', drag its corner to resize it, or double-click it to put it back where it was.' : st.selCnKey ? ' (or its arrowhead), double-click it to change its wording.' : ', drag a round grip to move a corner; Ctrl + drag copies it, Shift keeps the move straight. Its colours are fixed.') : 'Select a drawing, callout or text box (or pick a drawing tool) to see its properties here.';
      const any = mk || nt || !!other || !!(sh && sh.cat) || dt || dn || ew;
      paneEl.props.b.classList.toggle('ping', any && (panel.classList.contains('closed') || cur !== 'props'));
      if (!SPA) { /* Groundwork: the properties slide out by themselves (above) */ }
      else if (any) { if (!panel.classList.contains('closed') && cur !== 'props' && !(cur === 'steps' && sh && sh.cat)) { back = cur; openPane('props'); } }
      else if (back && cur === 'props' && !panel.classList.contains('closed')) { const b = back; back = null; openPane(b); }
      else back = null;
    };
    setInterval(upd, 150); window.__noteSel = () => setTimeout(upd, 0);
  }
  // ---- Surfaces: everything about the ground surfaces in one panel – the contour layers, contour settings, the surfaces list (survey contours, DEM, TIN), the design surface, cross sections and cut / fill
  const surfNode = el('div', { class: 'wsSurf' });
  { const g = [...$('detSettings').querySelectorAll(':scope .grp')].find(x => /^contours/i.test(((x.querySelector('h4') || {}).textContent || '').trim()));
    const lay = el('div', { class: 'grp first' }, [el('h4', { text: 'On the plan' }), el('div', { class: 'grid' })]);
    for (const id of ['showContours', 'showContLabels']) { const l = $(id) && $(id).closest('label'); if (l) lay.querySelector('.grid').appendChild(l); }
    surfNode.appendChild(lay);
    if (g) { g.classList.remove('first'); const h = g.querySelector('h4'); if (h) h.textContent = 'Contours and surfaces'; surfNode.appendChild(g); }
    const tl = el('div', { class: 'grp' }, [el('h4', { text: 'Tools' }), el('div', { class: 'grid' })]), tg2 = tl.querySelector('.grid');
    for (const [id, txt, tip] of [['dXsec', 'Cross section', 'Draw a cross section line: it gets its own section sheet (existing and design surfaces, cut / fill and lot boundaries)'], ['dCutFill', 'Cut / fill volumes', 'The cut and fill volumes between the design surface and the existing ground']]) {
      const src = $(id); if (!src) continue; const bt = el('button', { class: 'btn sm', type: 'button', text: txt, title: tip }); bt.onclick = () => src.click(); tg2.appendChild(bt); }
    surfNode.appendChild(tl);
  }
  // left rail and panels
  const stepsNode = el('div', { id: 'wsSteps' });
  // the Layers panel in groups that fold up (each heading shows how many of its layers are on); a group lent to the step that is open says so
  function lyrGrp(k, title, sub, node, open) {
    const d = el('details', { class: 'wsGrp lyrGrp', 'data-g': k }), sm = el('summary', {}, [el('span', { class: 'lyrH' }, [el('h4', { text: title }), el('small', { text: sub })]), el('span', { class: 'lyrN' })]);
    d.append(sm); if (node) { if (node.parentNode) node.parentNode.insertBefore(d, node); d.appendChild(node); if (node.tagName === 'DETAILS') node.open = true; } d.appendChild(el('p', { class: 'hint lyrAway', text: 'Shown in the step that is open (Steps panel).' }));
    if (open) d.open = true; d._node = node; return d;
  }
  const drnNode = el('div', { class: 'wsDrnPane' }); I.drain = I.drain || I.pitpipe || I.drainmode;   // the Drainage panel (Sandpit): filled from the Drainage tools below
  const panes = [
    ['steps', 'Site investigation', 'Step through the property search, the planning overlays, the services and the levels', [stepsNode]],
    ['site', 'Site', 'Site, status and the lots that make it up', [$('cardAddr'), $('info'), $('credit')]],
    ['sheets', 'Sheets', 'The layout and its detail plans: click one to show it', [$('sheetBox')]],
    ['props', 'Properties', 'Colour, line and text settings of the selected object (or of the tool in use)', [propsBox]],
    ['presets', 'Sheet layout', 'Title block (built-in or your own DXF), plan type, locality and infrastructure maps', [$('detTypes')]],
    ['show', 'Layers', 'Everything drawn on the plan, in groups that fold up from their headings: the base plan, the existing services, the planning overlays, the flood studies and your markup layers', [$('detShow'), $('detSvc'), $('detPovl'), $('detFlood'), $('mlBox')]],
    ...($('detDA') ? [['das', 'Nearby development applications', 'Brisbane City Council development applications round the site: their status and outcome, and their documents to preview, download or search', [$('detDA')]]] : []),
    ['earth', 'Earthworks', 'Earthworks pads and retaining walls: draw them, set pad levels and batters, raise or lower pads and see the wall heights', [$('detEarth')]],
    ...(SPA ? [['drain', 'Drainage', 'Every drainage tool in one place: drainage mode, catchments, roof and pavement areas, pits and pipes, pipe sizing, flows, the DRAINS and spreadsheet exports and the drainage settings', [drnNode]]] : []),
    ['overlays', 'Overlays', 'Proposed plans and surveys laid over the site (PDF, DXF or picture): add, show or hide, and set each one up', [el('div', { class: 'wsOvAdd' }, [ibtn('proposed', 'Add overlay', 'ovImport', 'Add an overlay: a PDF, DXF, DWG or picture (you can also drop files on the plan)'), ibtn('jpg', 'Paste picture', 'ovPaste', 'Paste a copied picture as an overlay (or press Ctrl+V on the page)')]), el('div', { class: 'hint', id: 'ovNone', text: 'No overlays yet. Add a PDF, DXF, DWG or picture, or drop the files on the plan.' }), $('ovLayBox'), $('detProp')]],
    ['layout', 'Layout & adjustments', 'Rotation, nudges, aerial and building adjustments', [$('detLayout')]],
    ['surfaces', 'Surfaces', 'Ground surfaces: contours, survey contours, DEM and TIN surfaces, the design surface, cross sections and cut / fill', [surfNode]],
    ['settings', 'Settings', 'Units, drainage design, the Rational Method, DRAINS export, flow arrows, the locality base map and other settings for the whole plan', [$('detSettings')]],
    ['import', 'Import', 'Load a project, a proposed site plan or your own title block', [impBox]],
    ['export', 'Export', 'PDF, JPG, DWG (or DXF) and the infrastructure maps', [expBox]],
    ['sources', 'Sources', 'Every data source used in this drawing, with the web service addresses (and a PDF of the list); add your own ArcGIS REST services here', [$('srcPane')]],
    ['manual', 'User manual', 'How to use Groundwork', [$('manualBox')]],
    ['about', 'About', 'Disclaimer and version', [null]]
  ];
  { const ph = $('detPovl').querySelectorAll('p.hint'); if (ph[1]) ph[1].classList.add('povlCov'); }
  for (const h of $('detSvc').querySelectorAll('p.hint')) h.remove(); $('svcStatus').hidden = true;
  { const c = $('connNotes'), l = c && c.closest('label'), r = $('connReset'), rl = r && r.closest('label'); for (const x of [l, rl, r]) if (x) { x.hidden = true; x.style.setProperty('display', 'none', 'important'); } }   // (property connection notes: on the sheets that show the services – set by the sheet, never in model space)   // the Layers panel keeps to the switches: no notes
  { // the custom title block sits with the title block choices (no separate panel); its long note goes into the button's tip
    const tb = $('tbBox'), row = $('frPbg') && $('frPbg').closest('.prow'), h = tb.querySelector(':scope > .hint:not(#tbInfo)');
    if (h) { $('tbLoad').title = h.textContent.trim(); h.remove(); } tb.classList.add('wsTb'); if (row) row.after(tb);
  }
  const paneEl = {}; let cur = null;
  for (const [key, name, tip, nodes] of panes) {
    const b = el('button', { class: 'ib', type: 'button', title: name + ' – ' + tip, 'aria-label': name, html: I[key] }); rail.appendChild(b);
    const p = el('div', { class: 'wsPane', 'data-k': key }); pBd.appendChild(p); paneEl[key] = { b, p, name };
    for (const n of nodes) if (n) { p.appendChild(n); if (n.tagName === 'DETAILS') n.open = true; }
    b.onclick = () => openPane(cur === key && !panel.classList.contains('closed') ? null : key);
  }
  { const mb = paneEl.manual.b; mb.title = 'User manual – opens in its own window, so it can sit beside the plan'; mb.onclick = () => { if (window.__openManual && window.__openManual()) return; openPane(cur === 'manual' && !panel.classList.contains('closed') ? null : 'manual'); { const st = $('status'); if (st) st.textContent = 'Allow pop-ups for this page to open the manual in its own window. It is shown in the panel meanwhile.'; } }; }
  { const ab = paneEl.about.p, f = $('appfoot'); ab.classList.add('wsAbout'); if (f) for (const c of [...f.childNodes]) ab.appendChild(c);
    for (const c of [...ab.childNodes]) if (c.nodeType === 3 && /Groundwork v/.test(c.textContent)) c.textContent = c.textContent.replace('Groundwork v', APPN + ' v');
    ab.insertBefore(el('div', { class: 'abPair', html: '<p><span class="miMark">' + (SPA ? SP_MARK : GW_MARK) + '</span><b>' + APPN + '</b> – ' + (SPA ? 'the concept design: earthworks, drainage, new services and lots.' : 'the site investigation: the site as it is.') + '</p><p class="disc">It works with ' + (SPA ? '<b>Groundwork</b> (the site investigation), which pushes its sites to Sandpit' : '<b>Sandpit</b> (the concept design): <i>Push to Sandpit</i> sends this site on') + '. Groundwork saves .gwk project files, Sandpit .spt.</p>' }), ab.firstChild); }
  function openPane(key) {
    if (key && paneEl[key]) paneEl[key].b.classList.remove('ping');
    if (key && !paneEl[key]) return;   // no such panel in this app
    if (!key) { panel.classList.add('closed'); for (const k in paneEl) paneEl[k].b.classList.remove('on'); fitSoon(); return; }
    cur = key; panel.classList.remove('closed'); pTitle.textContent = paneEl[key].name; if (key === 'drain' && window.__drnRender) window.__drnRender(true); if (key === 'sheets' && window.__sheetThumbs) window.__sheetThumbs(); if (key === 'sources' && window.__srcRender) window.__srcRender();
    for (const k in paneEl) { paneEl[k].b.classList.toggle('on', k === key); paneEl[k].p.classList.toggle('on', k === key); } fitSoon();
  }
  pClose.onclick = () => openPane(null);
  window.__wsOpenPane = openPane;
  { // proposed site plan: imported from the Import panel; its own panel (settings only) appears once one is loaded
    const g = $('ovImport').closest('.grp'), intro = g && g.querySelector(':scope > p.hint'); if (intro) intro.remove(); $('ovImport').hidden = true; $('ovPaste').hidden = true; if (g) g.classList.add('wsOvGrp');
    const dp = $('detProp'); dp.hidden = true; dp.classList.add('wsOvSet'); for (const x of [$('ovShow').closest('label'), $('ovRemove')]) if (x) x.hidden = true;   // the row in Layers already has the name, the tick and the ×   // the overlay settings open under its row in Layers (no panel of their own)
    const sync = () => { const has = !$('ovCtl').hidden; if (!has) dp.hidden = true; if (window.__ovSetBtn) window.__ovSetBtn(); };
    window.__ovSettings = force => { if (!$('ovCtl').hidden) { dp.hidden = force ? false : !dp.hidden; dp.open = true; if (window.__ovSetBtn) window.__ovSetBtn(); if (!dp.hidden) { openPane('overlays'); setTimeout(() => dp.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 50); } } };
    new MutationObserver(sync).observe($('ovCtl'), { attributes: true, attributeFilter: ['hidden'] }); sync();
  }
  openPane('site');
  { const det = $('detTypes'); if (det) det.addEventListener('toggle', () => { det.open = true; }); }
  for (const [k, t, sub, id, open] of [['base', 'Base plan', 'Aerial, road names, levels, flow arrows, buildings, kerbs, easements, numbers, legend', 'detShow', true], ['svc', 'Existing services', 'Sewer, water, stormwater, electrical, comms, gas', 'detSvc', true],
    ['povl', 'Planning overlays', 'Flooding, coastal hazard, waterways, vegetation, bushfire, landslide, acid sulfate soils, heritage', 'detPovl'], ['flood', 'Flood studies', 'Brisbane City Council flood study results: depth, level, velocity, hazard', 'detFlood'], ['ml', 'Markup layers', 'Your drawings, by layer', 'mlBox']]) lyrGrp(k, t, sub, $(id), open);   // the Layers panel in groups
  for (const d of document.querySelectorAll('.wsPane details')) if (!d.classList.contains('wsGrp')) d.addEventListener('toggle', () => { if (!d.open) d.open = true; });
  { // the layer groups' counts: services, overlays and flood studies on, markup layers shown
    const cnt = () => {
      for (const d of document.querySelectorAll('details.lyrGrp')) {
        const k = d.dataset.g, n = d.querySelector('.lyrN'), away = d._node && d._node.parentNode !== d; d.classList.toggle('away', !!away); let t = '';
        if (k === 'svc') { const b = [...document.querySelectorAll('#detSvc input[type=checkbox][id^=svc]')].filter(x => /^svc(Sewer|Water|Storm|Power|Overhead|Comms|Gas)$/.test(x.id)); const on = b.filter(x => x.checked).length; t = on ? on + ' of ' + b.length + ' on' : 'off'; }
        else if (k === 'povl') { const b = [...document.querySelectorAll('.povlBox')], on = b.filter(x => x.checked).length; t = on ? on + ' on' : 'off'; }
        else if (k === 'flood') { let on = 0; try { const st = JSON.parse(($('floodSet') || {}).value || '{}'); on = Object.values(st.L || {}).filter(x => x && x.on).length; if (st.auto) on = on || 1; } catch (e) { /* none */ } t = on ? on + ' on' : 'off'; }
        else if (k === 'ml') { const L = (window.__SPState && window.__SPState.mlayers) || []; t = L.filter(x => x.on !== false).length + ' of ' + L.length + ' shown'; }
        if (n && n.textContent !== t) { n.textContent = t; n.classList.toggle('off', t === 'off'); }
      }
    };
    setInterval(cnt, 700); document.addEventListener('change', () => setTimeout(cnt, 30)); setTimeout(cnt, 300);
  }
  { // Settings: each group is a drop-down (only the first open), so the panel is a short list of headings
    [...$('detSettings').querySelectorAll(':scope .grp')].filter(g => !g.parentElement.closest('.grp')).forEach((g, i) => {
      const d = el('details', { class: g.className + ' wsGrp' }), h = g.querySelector(':scope > h4'), sm = el('summary'); if (h) sm.appendChild(h); d.appendChild(sm);
      while (g.firstChild) d.appendChild(g.firstChild); g.replaceWith(d); d.open = i === 0; });
  }
  // status bar
  // bottom right: the coordinates under the pointer (MGA, or an overlay's own coordinates) and whether snap is on
  const xySys = el('select', { id: 'xySys', title: 'Coordinate system for the readout' }); xySys.dataset.mga = 'MGA';
  const snapInd = el('button', { id: 'wsSnap', type: 'button', title: 'Snap (F3): points snap to corners and edges. Click to switch it on or off.', text: 'SNAP OFF' });
  snapInd.onclick = () => { const b = $('dSnap'); if (b) b.click(); };
  status.append($('status'), el('span', { class: 'wsSep' }), el('span', { id: 'wsFoot', text: APPN + ' v1.0 · Developed by James Blyth using Claude.' }), el('span', { class: 'wsSep' }), el('span', { id: 'wsCoord' }, [xySys, el('span', { id: 'wsXY', text: '' })]), el('span', { class: 'wsSep' }), snapInd);
  xySys.addEventListener('mousedown', () => { if (window.__fillCoordSel) window.__fillCoordSel(xySys); });
  setInterval(() => { const b = $('dSnap'), on = !!(b && b.classList.contains('on')), tx = on ? 'SNAP ON' : 'SNAP OFF'; if (snapInd.textContent !== tx) snapInd.textContent = tx; snapInd.classList.toggle('on', on);   // (written only when it changes: any change on the page makes the browser go back over the plan)
   if (window.__fillCoordSel && document.activeElement !== xySys) window.__fillCoordSel(xySys); }, 400);
  // canvas: tips, loading, plan, drawing bar, zoom box
  canvas.append($('loading'), $('plan'), $('drawBar'), $('tipBox'));
  canvas.appendChild(el('div', { id: 'wsPhHint', html: '<b>Start with an address</b>Type a Queensland address above and press Go' + (SPA ? ', or open a Groundwork (.gwk) or Sandpit (.spt) project from the menu (☰ → Site).' : '.') }));   // (a phone: what to do first)
  for (const id of ['pgDlg', 'noteDlg', 'tbDlg', 'survDlg', 'askDlg', 'ifdDlg', 'locDlg', 'srcDlg']) if ($(id)) body.appendChild($(id));
  const zb = el('div', { id: 'wsZoomBox' }); canvas.appendChild(zb);
  // (no model-space badge over the plan: the scale shows in the top bar, and the zoom box's fit button goes back to the site)
  // the cursor over the plan: CAD-style crosshairs right across the drawing area, with a small pick circle in the middle (the hand tool and panning keep the hand)
  const xh = el('div', { id: 'wsXH' }, [el('i', { class: 'h' }), el('i', { class: 'v' }), el('b')]); canvas.appendChild(xh);
  const xhOff = () => { xh.style.display = 'none'; canvas.classList.remove('xhOn'); };
  canvas.addEventListener('pointermove', e => {
    if (!SPA) return;   // (Groundwork: the ordinary pointer, no crosshairs)
    const t = e.target, plan = $('plan');
    if (e.pointerType === 'touch' || canvas.classList.contains('hand') || canvas.classList.contains('panning') || (plan && plan.classList.contains('panmode')) || !t.closest || !t.closest('#plan') || t.closest('#drawBar, #tipBox, #wsZoomBox, #sheetTabs, #loading, .cn, .pbx, .colh, .dett, .detr, .drnp, .drnl') || !(t.closest('svg'))) { xhOff(); return; }
    const r = canvas.getBoundingClientRect(), x = Math.round(e.clientX - r.left) + 0.5, y = Math.round(e.clientY - r.top) + 0.5;
    xh.style.display = 'block'; xh.style.setProperty('--x', x + 'px'); xh.style.setProperty('--y', y + 'px'); canvas.classList.add('xhOn');
  });
  canvas.addEventListener('pointerleave', xhOff); window.addEventListener('blur', xhOff);
  // right tool palette
  const pal = []; const tg = (title, items) => { const g = el('div', { class: 'wsTg' }, [el('span', { class: 'wsTt', text: title })]); for (const [b, k, l] of items) if (b) g.appendChild(icon(b, k, l)); tools.appendChild(g); pal.push({ title, items, g }); return g; };
  const vHand = el('button', { type: 'button', title: 'Hand: drag to move around the sheet (or hold the middle mouse button, or Space, with any tool)' }), vIn = el('button', { type: 'button', title: 'Zoom in (Ctrl + plus, or the mouse wheel)' }), vOut = el('button', { type: 'button', title: 'Zoom out (Ctrl + minus, or the mouse wheel)' }), vFit = el('button', { type: 'button', title: 'Fit the whole sheet in the window (Ctrl + 0)' });
  tg('View', [[vHand, 'hand', 'Hand'], [vIn, 'zin', 'Zoom in'], [vOut, 'zout', 'Zoom out'], [vFit, 'zfit', 'Fit sheet'], [$('panMode'), 'planpan', 'Move the layout / change the plan scale with the wheel'], [$('panReset'), 'centre', 'Centre layout']]);
  if (SPA) tg('Sheets & sections', [[$('dDetail'), 'detail', 'Detail plan, full sheet'], [$('dDetailP'), 'detailp', 'Detail plan, part sheet'], [$('dXsec'), 'xsec', 'Cross section']]);   // (Groundwork: none)
  tg('Markup', [[$('dEdit'), 'edit', 'Edit objects'], [$('dDel'), 'del', 'Delete selected'], [$('dClr'), 'clear', 'Clear all drawings'], [$('dLine'), 'line', 'Line'], [$('dArrow'), 'arrow', 'Arrow'], [$('dArc'), 'arc', 'Arc'], [$('dPoly'), 'poly', 'Polyline'], [$('dDim'), 'dim', 'Dimension'], [$('dRect'), 'rect', 'Rectangle (Shift for a square)'], [$('dCircle'), 'circle', 'Circle'], [$('dPolygon'), 'polygon', 'Polygon'], [$('addNote'), 'callout', 'Callout'], [$('addText'), 'text', 'Text box'], [$('dSnap'), 'snap', 'Snap to corners and edges (F3)'], [$('dMeasure'), 'measure', 'Measure'], [$('dMeasClr'), 'measclr', 'Clear measurements'], [$('dCutFill'), 'cutfill', 'Cut / fill volumes']]);
  tg('Lots', [[$('dPlb'), 'plb', 'Proposed lot boundary (cuts the site into proposed lots)'], [$('dPlbRecalc'), 'plbrecalc', 'Recalculate the sewer and water connections to the proposed lots (after moving the lots)']]);
  tg('Earthworks', [[$('dPad'), 'pad', 'Earthworks pad'], [$('dFl'), 'fl', 'Feature line'], [$('dDpave'), 'dpave', 'Design pavement'], [$('dWall'), 'rwall', 'Retaining wall'], [$('dVz'), 'vz', 'Vertex level'], [$('dOffs'), 'offs', 'Offset'], [$('dJoin'), 'join', 'Join lines'], [$('dBrk'), 'brk', 'Break a line']]);
  const drnTgl = el('button', { type: 'button', id: 'dDrainMode', class: 'drnTgl', title: 'Drainage analysis mode: shows the catchments (roof, pavement and ground) and turns on the drainage tools below. Turn it off to hide the catchments and set the drainage tools aside.' });
  drnTgl.onclick = () => { const c = $('drainMode'); if (!c) return; c.checked = !c.checked; c.dispatchEvent(new Event('change', { bubbles: true })); syncDrn(); };
  const syncDrn = () => { const on = !!($('drainMode') && $('drainMode').checked); drnTgl.classList.toggle('on', on); if (drnTgl.getAttribute('aria-pressed') !== (on ? 'true' : 'false')) drnTgl.setAttribute('aria-pressed', on ? 'true' : 'false'); const g = drnTgl.closest('.wsTg'); if (g) g.classList.toggle('drnOff', !on); };
  tg('Drainage', [SPA ? [null] : [drnTgl, 'drainmode', 'Drainage analysis mode (catchments and drainage tools)'], [$('dStruct'), 'struct', 'New roof area'], [$('dEditStruct'), 'editstruct', 'Edit roof areas'], [$('dStructRestore'), 'restore', 'Restore the mapped roof areas'], [$('dImp'), 'pave', 'Pavement area'], [$('dEditImp'), 'editpave', 'Edit pavement area'], [$('dPavAuto'), 'paveauto', 'Pavement from aerial'], [$('dCat'), 'catch', 'Catchment'], [$('dEditCat'), 'editcatch', 'Edit catchment'], [$('dPitPipe'), 'pitpipe', 'Pits and pipes'], [$('dDrnCat'), 'drncat', 'Network catchments'], [$('dDrnSize'), 'drnsize', 'Size pipes (Rational Method)'], [$('dDrnXls'), 'drnxls', 'Drainage calcs spreadsheet (.xlsx)'], [$('dDrnXml'), 'drnxml', 'DRAINS XML (import into DRAINS) – still being developed, may not work yet'], [$('dCatPt'), 'catpt', 'Catchment to a point'], [$('dCatLine'), 'catline', 'Catchment to a line'], [$('dCatExt'), 'catext', 'External catchments'], [$('dCatExtZoom'), 'catzoom', 'Zoom to external catchments'], [$('dCatCut'), 'catcut', 'Slice catchment'], [$('dCatCommon'), 'catcommon', 'Common boundaries'], [$('dCatClr'), 'catclr', 'Clear all catchments'], [$('dCatReset'), 'fireset', 'Reset all FI values']]);
  drnTgl.innerHTML = '<span class="sw"><i></i></span><span class="lb">Analysis mode</span>'; drnTgl.classList.add('wsSwBtn'); drnTgl.setAttribute('role', 'switch');   // a slider switch across the top of the group
  syncDrn(); if ($('drainMode')) $('drainMode').addEventListener('change', syncDrn); setInterval(syncDrn, 700);   // (presets also switch drainage mode)
  tg('Services', [[$('dSvcLine'), 'svcl', 'Existing service line (traced from a survey or DBYD)'], [$('dSvcPt'), 'svcp', 'Existing fitting / node (valve, hydrant, manhole, pit…)'], [$('dNSvcLine'), 'nsvcl', 'New service line (proposed water main, sewer, property connection …)'], [$('dNSvcPt'), 'nsvcp', 'New fitting (proposed manhole, pit, valve …)'], [$('dEditHose'), 'hose', 'Hydrant check: edit hose lays'], [$('dHoseReset'), 'hosereset', 'Hydrant check: reset hose lays']]);

  for (const g of tools.querySelectorAll('.wsTg')) if (g.querySelector('.wsTt').textContent !== 'View') g.classList.add('needplan'); for (const id of ['panMode', 'panReset']) if ($(id)) $(id).classList.add('needplan');
  const gView = grp(top, 'View', 'wsView');   // the View tools (hand, zoom, fit, move and centre the layout) sit in the top bar, before the scale – not in the tool palette
  { const vp = pal.find(p => p.title === 'View'); if (vp) { for (const [b] of vp.items) if (b) gView.appendChild(b); vp.g.remove(); } gSc.parentNode.insertBefore(gView, gSc); }
  { // Aerial on or off, in the view bar (the same switch as Layers → Base plan → Aerial)
    const ab = el('button', { type: 'button', class: 'ib wsAerBtn needplan', title: 'Aerial imagery on or off', html: S('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="8.5" r="1.6"/>') + '<span>Aerial</span>' });
    const sync = () => { const c = $('showAerial'); ab.classList.toggle('on', !!(c && c.checked)); ab.setAttribute('aria-pressed', c && c.checked ? 'true' : 'false'); };
    ab.onclick = () => { const c = $('showAerial'); if (!c) return; c.checked = !c.checked; c.dispatchEvent(new Event('change', { bubbles: true })); sync(); };
    gView.appendChild(ab); setInterval(sync, 500); sync();
    // the aerial's transparency, beside it (Settings keeps the same value as 'visibility': 100 less this)
    const tl = el('label', { class: 'wsAerTr needplan', title: 'Aerial transparency: 0% is solid, higher lets the plan stand out' }), tr = el('input', { type: 'range', min: '0', max: '90', step: '5', value: '0', 'aria-label': 'Aerial transparency' }), tv = el('b', { text: '0%' });
    tl.append(el('span', { text: 'Transparency' }), tr, tv); gView.appendChild(tl);
    const trSync = () => { const o = $('opacity'); if (!o) return; const v = Math.max(0, Math.min(90, 100 - (+o.value || 100))); if (document.activeElement !== tr) tr.value = String(v); tv.textContent = tr.value + '%'; const c = $('showAerial'); tr.disabled = !(c && c.checked); tl.classList.toggle('off', tr.disabled); };
    tr.addEventListener('input', () => { const o = $('opacity'); if (!o) return; o.value = String(100 - +tr.value); tv.textContent = tr.value + '%'; o.dispatchEvent(new Event('input', { bubbles: true })); });
    tr.addEventListener('change', () => { const o = $('opacity'); if (o) o.dispatchEvent(new Event('change', { bubbles: true })); });
    window.__aerTrSync = trSync; setInterval(trSync, 500); trSync(); }
  // beside each layer's switch in the side panel: its line or symbol on the plan, as the legend draws it (the model-space legend is gone)
  { const SVC = { svcSewer: t => /SEWER/.test(t), svcWater: t => /WATER/.test(t) && !/STORM|WASTE/.test(t), svcStorm: t => /STORM/.test(t), svcPower: t => /ELECTRIC|POWER|ENERGEX|ERGON/.test(t) && !/OVERHEAD/.test(t), svcOverhead: t => /OVERHEAD/.test(t), svcComms: t => /COMMUNICATION|TELSTRA|NBN|TELECOM|OPTIC/.test(t), svcGas: t => /\bGAS\b/.test(t), showFlow: t => /DIRECTION OF FALL/.test(t), showContours: t => /CONTOUR/.test(t) && !/FLOOD/.test(t) };
    const STOP = new Set(['SHOW', 'EXISTING', 'LABEL', 'LABELS', 'THE', 'AND', 'WITH', 'FROM', 'ONLY', 'APPROXIMATE', 'MAPPING', 'OVERLAY', 'OVERLAYS']);
    const words = t => String(t).toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(w => w.length >= 4 && !STOP.has(w)).map(w => w.replace(/S$/, ''));
    let sig = '';
    const sync = () => {
      const M = window.__legSwatches ? window.__legSwatches() : null; if (!M || !M.size) return; const keys = [...M.keys()];
      const s2 = keys.join('|') + '#' + document.querySelectorAll('#detShow input, #detSvc input, #detPovl input').length; if (s2 === sig && !document.querySelector('.lgSwNew')) return; sig = s2;
      for (const inp of document.querySelectorAll('#detShow input[type=checkbox], #detSvc input[type=checkbox], #detPovl input[type=checkbox]')) {
        const lab = inp.closest('label'); if (!lab || lab.hidden || inp.id === 'connNotes' || inp.id === 'svcFlowArr') continue; let t = null; const sp0 = lab.querySelector(':scope > .lgSw'), ltx = lab.textContent.replace(sp0 ? sp0.textContent : '', '');
        if (SVC[inp.id]) t = keys.find(k => SVC[inp.id](k.toUpperCase()));
        else if (!/name|label|level|size|invert|number|legend|details|box|coverage|connection/i.test(ltx)) { const ws2 = words(ltx); if (ws2.length) { let best = 0;   // (text-only layers get none) the row that has the first word, and most of the others
            for (const k of keys) { const kw = words(k), hit2 = w => kw.includes(w); if (!hit2(ws2[0])) continue; const sc = ws2.filter(hit2).length; if (sc > best) { best = sc; t = k; } } } }
        let sp = lab.querySelector(':scope > .lgSw'); const svg = t ? M.get(t) : null;
        if (!svg) { if (sp) sp.remove(); continue; }
        if (!sp) { sp = el('span', { class: 'lgSw', 'aria-hidden': 'true' }); lab.appendChild(sp); }
        if (sp.__svg !== svg) { sp.__svg = svg; sp.innerHTML = svg; sp.title = t; }
      }
      srcSync();
    };
    // under each service: where it comes from, or that none were found round the site (what the legend used to say)
    const SVC_CAT = { svcSewer: 'sewer', svcWater: 'water', svcStorm: 'storm', svcPower: 'power', svcOverhead: 'ohpower', svcComms: 'comms', svcGas: 'gas' };
    const srcSync = () => { const m = window.__SPState && window.__SPState.model;
      for (const [id, cat] of Object.entries(SVC_CAT)) { const inp = $(id), lab = inp && inp.closest('label'); if (!lab) continue;
        const d = m && m.svc && m.svc[cat]; let t = '', cls = '';
        if (d && !m.locality) { const by = (d.by || []).filter(Boolean);
          if (d.count > 0) t = 'Source: ' + (by.length ? by.join(', ') : 'open data') + ' (' + d.count + (d.count === 1 ? ' feature' : ' features') + ' round the site)';
          else if (d.tried > 0 && d.failed >= d.tried) { t = 'Could not be reached: no data shown – try again later'; cls = ' warn'; }
          else { t = 'None found round the site (no public data here)'; cls = ' none'; } }
        let n = lab.nextElementSibling; if (!n || !n.classList.contains('lgSrc')) { if (!t) continue; n = el('div', { class: 'lgSrc' }); lab.after(n); }
        n.hidden = !t; if (n.textContent !== t) n.textContent = t; n.className = 'lgSrc' + cls; } };
    window.__legSwatchSync = sync; setInterval(sync, 1500); }
  // what is left of the old page stays hidden (main is hidden by css)
  // ---- File › Start new project: the page starts again from scratch, after a warning (with the chance to save the project first)
  function newProject() {
    const has = !!(window.__SPState && (window.__SPState.model || window.__SPState.rec));
    if (!has) { location.reload(); return; }
    const old = document.getElementById('wsNewDlg'); if (old) old.remove();
    const d = el('div', { id: 'wsNewDlg', role: 'dialog', 'aria-modal': 'true' }); d.innerHTML = '<div class="nbox"><h3>Start a new project?</h3><p>The page starts again from scratch: this site, its sheets, drawings and settings are cleared. Anything not saved will be lost.</p>'
      + '<div class="nacts"><button type="button" class="btn" data-k="save">Save the project first…</button><button type="button" class="btn primary" data-k="go">Start new project</button><button type="button" class="btn" data-k="x">Cancel</button></div></div>';
    body.appendChild(d); const shut = () => d.remove();
    d.addEventListener('click', e => { const k = e.target.closest('[data-k]'); if (e.target === d) return shut(); if (!k) return;
      if (k.dataset.k === 'x') shut(); else if (k.dataset.k === 'go') { shut(); location.reload(); } else if (k.dataset.k === 'save') { const b = $('saveSet'); if (b) b.click(); k.textContent = 'Saved? Now start new'; k.dataset.k = 'go'; } });
    d.addEventListener('keydown', e => { if (e.key === 'Escape') shut(); }); d.tabIndex = -1; d.focus();
  }
  // ---- the plan is only there once a site is drawn
  const syncPlan = () => body.classList.toggle('noplan', $('actions').hidden);
  new MutationObserver(syncPlan).observe($('actions'), { attributes: true, attributeFilter: ['hidden'] }); syncPlan();
  new MutationObserver(() => { if ($('choices').children.length || ($('extraBox') && !$('extraBox').hidden && cur !== 'site' && false)) openPane('site'); }).observe($('choices'), { childList: true });

  // ---- deep zoom: the sheet is shown through the svg viewBox (so drawing, snapping and dragging, which work from the viewBox and the screen size, carry on at any zoom)
  const plan = $('plan'), view = { s: 0, cx: 420.5, cy: 297, fit: true }, SMAX = 120;   // s: screen px per sheet mm
  let base = [0, 0, 841, 594];
  const svgEl = () => plan.querySelector('svg');
  const isMs = () => { const sv = svgEl(); return !!(sv && sv.getAttribute('data-ms')); };   // model space: its 'paper' is the drawing area at true size, so fitting it fills the area
  const fitS = () => { const W = plan.clientWidth, H = plan.clientHeight; return Math.max(0.05, Math.min(W / base[2], H / base[3]) * (isMs() ? 1 : 0.96)); };
  let msT = null; const msNote = () => { clearTimeout(msT); msT = setTimeout(() => { if (window.__msViewChanged && isMs()) window.__msViewChanged(); }, 380); };   // model space: tell the app when the view settles
  function apply() {
    const svg = svgEl(); if (!svg) { zbUpd(); return; } const W = plan.clientWidth, H = plan.clientHeight; if (!W || !H) return;
    if (view.fit) { view.s = fitS(); view.cx = base[0] + base[2] / 2; view.cy = base[1] + base[3] / 2; }
    const s = view.s; svg.setAttribute('viewBox', [view.cx - W / 2 / s, view.cy - H / 2 / s, W / s, H / s].map(v => +v.toFixed(4)).join(' '));
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    if (!svg.querySelector('#wsSheet')) { const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); r.id = 'wsSheet'; r.setAttribute('x', base[0]); r.setAttribute('y', base[1]); r.setAttribute('width', base[2]); r.setAttribute('height', base[3]); r.setAttribute('fill', '#fff'); r.setAttribute('pointer-events', 'none'); svg.insertBefore(r, svg.firstChild); }
    zbUpd(); if (window.__scaleLive) window.__scaleLive();   // the scale readout follows the zoom
  }
  function adopt() {   // a new plan has just been drawn: remember its sheet size, then show it through the current view
    const svg = svgEl(); if (!svg) return; if (svg.__ws) { apply(); return; } svg.__ws = true; const vb = (svg.getAttribute('viewBox') || '').split(/[ ,]+/).map(Number);
    if (vb.length === 4 && vb.every(isFinite)) { if (vb[2] !== base[2] || vb[3] !== base[3]) view.fit = true; base = vb; }
    svg.removeAttribute('width'); svg.removeAttribute('height'); apply();
    if (window.__markupRefresh && window.__SPState) { /* handles are redrawn by the app after this */ }
  }
  { // every redraw replaces the svg: catch it straight away, before the app draws the handles on it
    const d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    Object.defineProperty(plan, 'innerHTML', { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); adopt(); } });
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.tagName && n.tagName.toLowerCase() === 'svg') adopt(); }).observe(plan, { childList: true });
  }
  const zoomAt = (f, px, py) => {   // zoom by f about a screen point in the plan
    const svg = svgEl(); if (!svg) return; const W = plan.clientWidth, H = plan.clientHeight, s0 = view.fit ? fitS() : view.s;
    if (view.fit) { view.cx = base[0] + base[2] / 2; view.cy = base[1] + base[3] / 2; }
    const msMin = () => { const sv = svgEl(), e = sv && (sv.getAttribute('data-ext') || '').split(' ').map(Number); return e && e.length === 4 && e[2] > 0 ? Math.min(fitS() * 0.2, Math.min(W / e[2], H / e[3]) * 0.9) : fitS() * 0.2; };   // model space: out to all that is loaded
    const s1 = Math.max(isMs() ? msMin() : fitS() * 0.4, Math.min(SMAX, s0 * f)); px = px == null ? W / 2 : px; py = py == null ? H / 2 : py;
    const mx = view.cx + (px - W / 2) / s0, my = view.cy + (py - H / 2) / s0;
    view.s = s1; view.cx = mx - (px - W / 2) / s1; view.cy = my - (py - H / 2) / s1; view.fit = false; apply(); refreshHandles(); msNote();
  };
  const refreshHandles = () => { clearTimeout(refreshHandles.t); refreshHandles.t = setTimeout(() => { if (window.__SPState && window.__markupRefresh && svgEl()) try { window.__markupRefresh(window.__SPState.model); } catch (e) { /* ignore */ } }, 60); };
  const fitView = () => { view.fit = true; apply(); refreshHandles(); };
  const viewNow = () => { const W = plan.clientWidth, H = plan.clientHeight; if (!W || !H) return null; return view.fit ? { cx: base[0] + base[2] / 2, cy: base[1] + base[3] / 2, s: fitS() } : { cx: view.cx, cy: view.cy, s: view.s }; };   // the view as it is (sheet mm at the middle, screen px per mm)
  const put = (cx, cy, s) => { if (!(s > 0) || !isFinite(cx) || !isFinite(cy)) return; view.cx = cx; view.cy = cy; view.s = Math.min(SMAX, s); view.fit = false; apply(); refreshHandles(); };
  function fitSoon() { requestAnimationFrame(() => { apply(); refreshHandles(); msNote(); }); }
  window.addEventListener('resize', fitSoon);
  vIn.onclick = () => zoomAt(1.6); vOut.onclick = () => zoomAt(1 / 1.6); vFit.onclick = fitView;
  // zoom box at the bottom right
  const zIn = el('button', { class: 'ib', type: 'button', title: 'Zoom in', html: I.zin }), zOut = el('button', { class: 'ib', type: 'button', title: 'Zoom out', html: I.zout }), zFit = el('button', { class: 'ib', type: 'button', title: 'Fit sheet', html: I.zfit }), zPct = el('b', { text: '100%', title: 'Zoom: 100% shows the whole sheet' });
  zb.append(zOut, zPct, zIn, zFit); zIn.onclick = vIn.onclick; zOut.onclick = vOut.onclick; zFit.onclick = () => { if (body.classList.contains('msOn') && window.__msHome) window.__msHome(); else fitView(); };   // (in model space: back to the site)
  function zbUpd() { zPct.textContent = Math.round((view.fit ? 1 : view.s / fitS()) * 100) + '%'; }
  // wheel: zooms the view (in panning mode the wheel keeps changing the plan scale, as before)
  canvas.addEventListener('wheel', e => {
    if ($('panMode').classList.contains('on') || !svgEl() || (e.target.closest && e.target.closest('#sheetTabs'))) return;
    e.preventDefault(); e.stopPropagation(); const r = plan.getBoundingClientRect();
    zoomAt(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 33 : 1) * 0.0016), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false, capture: true });
  // panning the view: the hand tool, the middle mouse button, or Space held down
  let hand = false, space = false, pan = null;
  const setHand = v => { hand = v; vHand.classList.toggle('on', v); canvas.classList.toggle('hand', v || space); if (v && window.__setTool) window.__setTool(null); if (v && $('panMode').classList.contains('on')) $('panMode').click(); };
  vHand.onclick = () => setHand(!hand);
  canvas.addEventListener('pointerdown', e => {
    if (!svgEl() || !(hand || space || e.button === 1) || (e.target.closest && e.target.closest('#sheetTabs'))) return;
    e.preventDefault(); e.stopPropagation(); if (view.fit) { view.s = fitS(); view.fit = false; }
    pan = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy, id: e.pointerId }; canvas.classList.add('panning'); try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
  }, true);
  canvas.addEventListener('pointermove', e => { if (!pan) return; e.stopPropagation(); view.cx = pan.cx - (e.clientX - pan.x) / view.s; view.cy = pan.cy - (e.clientY - pan.y) / view.s; apply(); }, true);
  const endPan = e => { if (!pan) return; e.stopPropagation(); pan = null; canvas.classList.remove('panning'); refreshHandles(); msNote(); };
  canvas.addEventListener('pointerup', endPan, true); canvas.addEventListener('pointercancel', endPan, true);
  canvas.addEventListener('auxclick', e => { if (e.button === 1) e.preventDefault(); });
  // model space: with no tool picked, dragging the empty plan moves around it (a click still selects or clears as before); the wheel zooms
  const MS_HIT = '.vh, .rh, .shph, .cn, .pbx, .catlh, .detr, .dett, .drnp, .drnl, .xsh, .xsl, .bsh, .rwl, .colh, .tbf, .cfi, .cnm, .plbl, .lsb, .cbh, .catl, [data-sid], [data-cid], [data-lid], #drawBar, #tipBox, #wsZoomBox, #sheetTabs, #wsMsHud';
  let msPan = null, msPanned = false;
  canvas.addEventListener('pointerdown', e => {
    msPanned = false; const st = window.__SPState, t = e.target;
    if (phone || !isMs() || e.button !== 0 || hand || space || !st || st.tool || !t.closest || !t.closest('#plan') || t.closest(MS_HIT)) return;
    msPan = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false };
  }, true);
  canvas.addEventListener('pointermove', e => {
    if (!msPan || e.pointerId !== msPan.id) return; const dx = e.clientX - msPan.x, dy = e.clientY - msPan.y;
    if (!msPan.on) { if (Math.hypot(dx, dy) < 5) return; if (view.fit) { view.s = fitS(); view.cx = base[0] + base[2] / 2; view.cy = base[1] + base[3] / 2; view.fit = false; } msPan.on = true; msPan.cx = view.cx; msPan.cy = view.cy; canvas.classList.add('panning'); try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } }
    e.stopPropagation(); view.cx = msPan.cx - dx / view.s; view.cy = msPan.cy - dy / view.s; apply();
  }, true);
  const msEnd = e => { if (!msPan || e.pointerId !== msPan.id) return; const was = msPan.on; msPan = null; if (!was) return; msPanned = true; e.stopPropagation(); canvas.classList.remove('panning'); refreshHandles(); msNote(); };
  canvas.addEventListener('pointerup', msEnd, true); canvas.addEventListener('pointercancel', msEnd, true);
  canvas.addEventListener('click', e => { if (msPanned) { msPanned = false; e.stopPropagation(); e.preventDefault(); } }, true);
  const typing = t => t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
  document.addEventListener('keydown', e => {
    if (typing(e.target) || !$('noteDlg').hidden || !$('tbDlg').hidden || ($('survDlg') && !$('survDlg').hidden) || ($('askDlg') && !$('askDlg').hidden) || ($('ifdDlg') && !$('ifdDlg').hidden)) return;
    if (e.code === 'Space' && !space) { space = true; canvas.classList.add('hand'); e.preventDefault(); }
    else if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomAt(1.6); }
    else if ((e.ctrlKey || e.metaKey) && e.key === '-') { e.preventDefault(); zoomAt(1 / 1.6); }
    else if ((e.ctrlKey || e.metaKey) && e.key === '0') { e.preventDefault(); fitView(); }
    else if (e.key === 'Escape' && hand) setHand(false);
  });
  document.addEventListener('keyup', e => { if (e.code === 'Space') { space = false; canvas.classList.toggle('hand', hand); } });
  // a drawing tool picked from the palette ends the hand tool
  for (const b of tools.querySelectorAll('.dtool, #panMode')) b.addEventListener('click', () => { if (hand) { hand = false; vHand.classList.remove('on'); canvas.classList.toggle('hand', space); } });
  // ground coordinates under the pointer (site plans), sheet position otherwise
  canvas.addEventListener('pointermove', e => {
    const svg = svgEl(), st = window.__SPState, out = $('wsXY'); if (!svg || !st || !st.model) { out.textContent = ''; return; }
    const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, X = vb.x + (e.clientX - r.left) * vb.width / r.width, Y = vb.y + (e.clientY - r.top) * vb.height / r.height;
    if (st.model.locality || st.sheet > 0) { out.textContent = st.sheet > 0 ? 'Detail plan ' + st.sheet + ' (draw on the layout)' : 'Sheet ' + X.toFixed(1) + ', ' + Y.toFixed(1) + ' mm'; return; }
    const pan2 = [+$('panx').value || 0, -(+$('pany').value || 0)], g = SP.sheetToGround(st.model, { pan: pan2 }, X, Y);
    const ov = xySys.value !== 'mga' ? (st.ovs || []).find(v => String(v.id) === xySys.value && v.T) : null;
    if (ov) { const l = SP.ovToLocal(ov.T, g[0], g[1]), mm = ov.T.s < 0.01, d = mm ? 1 : 3; out.textContent = 'E ' + l[0].toFixed(d) + '   N ' + l[1].toFixed(d) + (mm ? '  (mm)' : '  (m)'); }
    else out.textContent = 'E ' + g[0].toFixed(3) + '   N ' + g[1].toFixed(3) + '  (m)';
    if (window.__floodAt) { const ft = window.__floodAt(g[0], g[1]); if (ft) out.textContent += '   ·   ' + ft; }   // the flood layers' values under the pointer
  });
  canvas.addEventListener('pointerleave', () => { $('wsXY').textContent = ''; });
  // ---- phone: look at a plan only. The plan fills the screen; a menu button opens a drawer with the site, the view, the layers, the layout types and the downloads.
  //      No drawing, editing or importing: the tool palette, the properties, the imports, the adjustments and the title block upload are left out.
  const phone = matchMedia('(max-width: 820px)').matches || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600);
  if (phone) {
    body.classList.add('wsPhone'); if (window.__setTool) window.__setTool(null);
    const menuB = el('button', { id: 'wsMenuBtn', class: 'ib', type: 'button', title: 'Menu', 'aria-label': 'Menu', html: S('<path d="M4 7h16M4 12h16M4 17h16"/>') });
    top.insertBefore(menuB, top.firstChild);
    // the scale, text size and redraw go in a View section of the drawer
    const viewBox = el('div', { id: 'wsPhView' }, [el('div', { class: 'wsSub', text: 'View' }), gView, el('div', { class: 'wsSub', text: 'Scale' }), gSc, el('div', { class: 'wsSub', text: 'Text size' }), gTs, gPlan]);
    const vp = el('div', { class: 'wsPane', 'data-k': 'view' }); vp.appendChild(viewBox); pBd.appendChild(vp);
    paneEl.view = { b: el('button'), p: vp, name: 'View' };
    const KEEP = ['site', 'view', 'show', 'presets', 'settings', 'export', 'manual', 'about'], LBL = { site: 'Site', view: 'View', show: 'Layers', presets: 'Sheet layout', settings: 'Settings', export: 'Download', manual: 'Manual', about: 'About' };
    const IC = { view: I.zfit };
    const tabs = el('div', { id: 'wsPhTabs' });
    for (const k of KEEP) { const t = el('button', { type: 'button', class: 'wsPhTab', 'data-k': k, html: (IC[k] || I[k]) + '<span>' + LBL[k] + '</span>' }); t.onclick = () => openPane(k); tabs.appendChild(t); }
    panel.insertBefore(tabs, pBd);
    const back = el('div', { id: 'wsPhBack' }); ws.appendChild(back); back.onclick = () => openPane(null);
    const sync = () => { const open = !panel.classList.contains('closed'); body.classList.toggle('wsPhOpen', open); for (const t of tabs.children) t.classList.toggle('on', open && t.dataset.k === cur); if (open && !KEEP.includes(cur)) openPane('site'); };
    new MutationObserver(sync).observe(panel, { attributes: true, attributeFilter: ['class'] }); for (const k in paneEl) new MutationObserver(sync).observe(paneEl[k].p, { attributes: true, attributeFilter: ['class'] });
    menuB.onclick = () => openPane(panel.classList.contains('closed') ? (KEEP.includes(cur) ? cur : 'site') : null);
    openPane(null);
    $('go').addEventListener('click', () => openPane(null));
    $('addr').addEventListener('keydown', e => { if (e.key === 'Enter') openPane(null); });
    // the plan: one finger moves it, two fingers zoom; taps never reach the drawing and editing handlers
    const tp = new Map(); let pz = null, dr = null;
    const startDrag = () => { const [p] = [...tp.values()]; dr = p ? { x: p[0], y: p[1], cx: view.cx, cy: view.cy } : null; };
    canvas.addEventListener('pointerdown', e => {
      if (!svgEl() || (e.target.closest && e.target.closest('#wsZoomBox, #sheetTabs'))) return;
      e.preventDefault(); e.stopPropagation(); try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      if (view.fit) { view.s = fitS(); view.cx = base[0] + base[2] / 2; view.cy = base[1] + base[3] / 2; view.fit = false; }
      tp.set(e.pointerId, [e.clientX, e.clientY]);
      if (tp.size === 1) startDrag();
      else if (tp.size === 2) { const [a, b2] = [...tp.values()], r = plan.getBoundingClientRect(), W = plan.clientWidth, H = plan.clientHeight, mx = (a[0] + b2[0]) / 2 - r.left, my = (a[1] + b2[1]) / 2 - r.top;
        pz = { d0: Math.hypot(a[0] - b2[0], a[1] - b2[1]) || 1, s0: view.s, gx: view.cx + (mx - W / 2) / view.s, gy: view.cy + (my - H / 2) / view.s }; dr = null; }
    }, true);
    canvas.addEventListener('pointermove', e => {
      if (!tp.has(e.pointerId)) return; e.stopPropagation(); tp.set(e.pointerId, [e.clientX, e.clientY]);
      if (pz && tp.size >= 2) { const [a, b2] = [...tp.values()], r = plan.getBoundingClientRect(), W = plan.clientWidth, H = plan.clientHeight, mx = (a[0] + b2[0]) / 2 - r.left, my = (a[1] + b2[1]) / 2 - r.top;
        view.s = Math.max(fitS() * 0.4, Math.min(SMAX, pz.s0 * (Math.hypot(a[0] - b2[0], a[1] - b2[1]) || 1) / pz.d0)); view.cx = pz.gx - (mx - W / 2) / view.s; view.cy = pz.gy - (my - H / 2) / view.s; apply(); return; }
      if (dr) { view.cx = dr.cx - (e.clientX - dr.x) / view.s; view.cy = dr.cy - (e.clientY - dr.y) / view.s; apply(); }
    }, true);
    const endT = e => { if (!tp.has(e.pointerId)) return; e.stopPropagation(); tp.delete(e.pointerId); if (tp.size < 2) pz = null; if (tp.size === 1) startDrag(); if (!tp.size) { dr = null; refreshHandles(); msNote(); } };
    canvas.addEventListener('pointerup', endT, true); canvas.addEventListener('pointercancel', endT, true);
    for (const ev of ['dblclick', 'click', 'contextmenu']) canvas.addEventListener(ev, e => { if (!(e.target.closest && e.target.closest('#wsZoomBox, #sheetTabs'))) e.stopPropagation(); }, true);
    document.addEventListener('paste', e => { e.stopImmediatePropagation(); }, true);   // no importing on a phone
    window.addEventListener('resize', () => { if (view.fit) fitSoon(); });
    { const m = document.querySelector('meta[name=viewport]'); if (m) m.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no'); }   // the page itself never zooms: pinching zooms the plan
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => { if (e.target.closest && e.target.closest('#wsCanvas')) e.preventDefault(); }, { passive: false });   // Safari's own pinch gestures
  }
  // ---- menu bar (like AutoCAD or Word): every tool and every panel setting from a menu, and the side panels can be hidden
  if (!phone) {
    const mbar = el('div', { id: 'wsMenu', role: 'menubar' }); ws.insertBefore(mbar, top);
    const S0 = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    const keyOf = t => { const m = /\((?:shortcut:\s*)?((?:Ctrl\s*\+\s*)?(?:Shift\s*\+\s*)?(?:F\d{1,2}|[A-Z0-9]|Del(?:ete)?))\)/i.exec(S0(t)); return m ? m[1].replace(/\s+/g, '') : ''; };
    const clean = (t, keep) => { t = S0(t).replace(/\s*\((?:shortcut:[^)]*|Ctrl[^)]*|F\d+)\)/gi, ''); const i = keep ? t.search(/[.:]\s/) : t.search(/[.:–—]\s|\s-\s/); if (i > 2) t = t.slice(0, i); t = t.replace(/[\s:…]+$/, ''); return t.length > 60 ? t.slice(0, 58) + '…' : t; };
    const vis = (x, root) => { for (let n = x; n && n !== root; n = n.parentElement) if (n.hidden || getComputedStyle(n).display === 'none') return false; return true; };
    const strip = n => { const c = n.cloneNode(true); for (const q of c.querySelectorAll('select,option,input,textarea,button,.hint,svg')) q.remove(); return S0(c.textContent); };
    const labelOf = x => {
      let t = S0(x.getAttribute('aria-label'));
      if (!t && x.labels && x.labels[0]) t = strip(x.labels[0]);
      for (let p = x.previousElementSibling; !t && p; p = p.previousElementSibling) if (!p.matches('input,select,textarea,button')) t = strip(p);
      if (!t) { const r = x.closest('.row,.prow,.wsPRow,.wsXRow'); if (r) t = strip(r); }
      return t ? clean(t, true) : clean(x.title || x.placeholder || x.id);
    };
    const fire = (x, v) => { x.value = v; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); };
    const showPane = key => { body.classList.remove('wsNoLeft'); openPane(key); syncBtns(); };
    const goTo = (key, x) => { showPane(key); { const d = x.closest && x.closest('details.wsGrp'); if (d) d.open = true; } setTimeout(() => { x.scrollIntoView({ block: 'center' }); x.classList.add('wsFlash'); setTimeout(() => x.classList.remove('wsFlash'), 1400); if (x.focus) x.focus(); if (x.select && x.type !== 'color') try { x.select(); } catch (_) { /* ignore */ } }, 30); };
    const Q = 'button, input, select, textarea';
    const itemFor = (x, key) => {
      const tag = x.tagName, ty = (x.type || '').toLowerCase();
      if (tag === 'BUTTON' || ty === 'button' || ty === 'submit') {
        if (x.closest('label') && x.closest('label').querySelector('input[type=checkbox],input[type=radio]')) return null;
        const tx = (() => { const c = x.cloneNode(true); for (const q of c.querySelectorAll('svg, kbd')) q.remove(); return S0(c.textContent); })();
        let l = tx; if (l.length < 2 || /^[×✕+−–\-▲▼◀▶↺↻]+$/.test(l)) l = S0(x.getAttribute('aria-label') || x.title || l); if (tx.length >= 2 && /^[−–\-+]$/.test(tx)) return null;
        l = clean(l); if (!l) return null;
        return { label: l, key: keyOf(x.title), disabled: x.disabled, checked: x.classList.contains('on') || x.getAttribute('aria-pressed') === 'true' || undefined, act: () => x.click() };
      }
      if (ty === 'file' || ty === 'hidden') return null;
      if (ty === 'checkbox' || ty === 'radio') return { label: labelOf(x), checked: x.checked, radio: ty === 'radio', disabled: x.disabled, act: () => x.click() };
      if (tag === 'SELECT') { const opts = [...x.options]; if (!opts.length) return null; const curO = x.options[x.selectedIndex];
        return { label: labelOf(x), key: curO ? clean(curO.text) : '', disabled: x.disabled, sub: () => opts.filter(o => !o.hidden).map(o => ({ label: S0(o.text) || o.value, radio: true, checked: o.selected, disabled: o.disabled, act: () => fire(x, o.value) })) }; }
      const v = ty === 'color' ? x.value : ty === 'range' ? x.value : S0(x.value); return { label: labelOf(x) + '…', key: v.length > 14 ? v.slice(0, 13) + '…' : v, disabled: x.disabled, act: () => goTo(key, x) };
    };
    // every button, switch, list and box of a panel, grouped as the panel groups them
    const harvest = (root, key) => {
      const seen = new Set(), out = [];
      const tops = [...root.querySelectorAll('.grp, .wsPGrp, details details, .wsXRow')].filter(g => { const a = g.parentElement && g.parentElement.closest('.grp, .wsPGrp, details details, .wsXRow'); return !a || !root.contains(a) || a === root; });
      const take = els => { const r = []; for (const x of els) { if (seen.has(x) || !vis(x, root)) continue; seen.add(x); const it = itemFor(x, key); if (it) r.push(it); } return r; };
      const loose = take([...root.querySelectorAll(Q)].filter(x => !tops.some(g => g.contains(x))));
      out.push(...loose);
      const blocks = [];
      for (const g of tops) { if (!vis(g, root)) continue; const h = g.querySelector(':scope > h4, :scope > h3, :scope > summary, :scope > .wsSub, :scope > .wsXHd > :not(button):not(label):not(select)'); const its = take(g.querySelectorAll(Q)); if (its.length) blocks.push([clean(h ? h.textContent : ''), its]); }
      const flat = blocks.length <= 1 || blocks.every(b => b[1].length <= 2);
      for (const [name, its] of blocks) { if (flat || !name) { if (out.length) out.push({ sep: true }); if (name && !flat) out.push({ head: name }); out.push(...its); } else out.push({ label: name, sub: () => its }); }
      return out;
    };
    const paneItems = key => { const p = paneEl[key]; return p ? harvest(p.p, key).concat([{ sep: true }, { label: 'Open the ' + p.name + ' panel', icon: I[key], act: () => showPane(key) }]) : []; };
    const paneSub = (key, label) => ({ label: label || paneEl[key].name, icon: I[key], sub: () => paneItems(key) });
    const grpOf = (key, head) => { const p = paneEl[key]; if (!p) return null; for (const h of p.p.querySelectorAll('h4')) if (S0(h.textContent).toLowerCase().startsWith(head.toLowerCase())) return h.closest('.grp'); return null; };
    const grpSub = (key, head, label) => ({ label, sub: () => { const g = grpOf(key, head); return g ? harvest(g, key).concat([{ sep: true }, { label: 'Show in the ' + paneEl[key].name + ' panel', act: () => goTo(key, g) }]) : [{ label: '(not available)', disabled: true }]; } });
    const noplan = () => body.classList.contains('noplan');
    const btn = (b, k, l) => b && vis(b, document.body) ? { label: clean(l || b.title || b.textContent), icon: k ? I[k] : null, key: keyOf(b.title), disabled: b.disabled || (noplan() && !!b.closest('.needplan')), checked: b.classList.contains('on') || undefined, act: () => b.click() } : null;
    const palItems = (...titles) => { const r = []; for (const t of titles) { const g = pal.find(p => p.title === t); if (!g) continue; if (r.length) r.push({ sep: true }); if (titles.length > 1) r.push({ head: t }); for (const [b, k, l] of g.items) if (b && (t === 'View' || vis(b, tools))) r.push({ label: clean(l || b.title), icon: I[k], key: keyOf(b.title), disabled: b.disabled || (g.g.classList.contains('needplan') && noplan()) || (g.g.classList.contains('drnOff') && !b.classList.contains('drnTgl')), checked: b.classList.contains('on') || undefined, act: () => b.click() }); } return r; };
    // hiding the side panels
    const HIDE = { left: 'wsNoLeft', right: 'wsNoRight', top: 'wsNoTop' };
    const hidden = k => body.classList.contains(HIDE[k]);
    const setHidden = (k, v) => { body.classList.toggle(HIDE[k], v); syncBtns(); fitSoon(); setTimeout(fitSoon, 60); };
    const cleanScreen = () => { const any = !hidden('left') || !hidden('right') || !hidden('top'); for (const k in HIDE) body.classList.toggle(HIDE[k], any); syncBtns(); fitSoon(); setTimeout(fitSoon, 60); };
    window.__wsPanels = { setHidden, hidden, cleanScreen, harvest: k => harvest(paneEl[k].p, k) };
    const MENUS = [
      ['File', () => [{ label: 'Start new project…', icon: I.steps, act: () => newProject() }, { sep: true }, btn($('saveSet'), 'save', SPA ? 'Save project (.spt)…' : 'Save project (.gwk)…'), btn($('loadSet'), 'open', SPA ? 'Open project (.spt or a Groundwork .gwk)…' : 'Open project (.gwk)…'), { sep: true }, SPA ? { label: 'Push to Groundwork…', icon: '<span class="miMark">' + GW_MARK + '</span>', disabled: body.classList.contains('noplan'), act: () => wsApi.push && wsApi.push() } : { label: 'Push to Sandpit…', icon: '<span class="miMark">' + SP_MARK + '</span>', disabled: body.classList.contains('noplan'), act: () => wsApi.push && wsApi.push() }, { label: 'Open ' + (SPA ? 'Groundwork' : 'Sandpit') + ' (a new tab)', act: () => window.open(urlOf(SPA ? 'groundwork' : 'sandpit'), '_blank') }, { sep: true }, paneSub('import', 'Import'), paneSub('export', 'Export'), { sep: true }, ...['dlPdf', 'dlJpg', 'dlDxf', 'dlMaps', 'dlMapsLoc'].map(id => btn($(id), null, ($(id) && ({ dlPdf: 'Export PDF', dlJpg: 'Export JPG', dlDxf: 'Export DXF', dlMaps: 'Export infrastructure maps', dlMapsLoc: 'Export maps + locality plan (ZIP)' })[id])))]],
      ['Edit', () => [btn($('dUndo2'), 'undo', 'Undo'), btn($('dRedo'), 'redo', 'Redo'), { sep: true }, btn($('dEdit'), 'edit', 'Edit objects'), btn($('dDel'), 'del', 'Delete selected'), btn($('dClr'), 'clear', 'Clear all drawings')]],
      ['View', () => [...palItems('View'), { sep: true }, btn($('redraw'), 'redraw', 'Redraw the plan'), { sep: true },
        { label: 'Scale', sub: () => harvest(gSc, 'settings') }, { label: 'Text size', sub: () => harvest(gTs, 'settings') }, { sep: true }, { head: 'Panels' },
        { label: 'Side panel and rail', checked: !hidden('left'), key: 'Alt+1', act: () => setHidden('left', !hidden('left')) },
        { label: 'Tool palette', checked: !hidden('right'), key: 'Alt+2', act: () => setHidden('right', !hidden('right')) },
        { label: 'Top toolbar', checked: !hidden('top'), key: 'Alt+3', act: () => setHidden('top', !hidden('top')) },
        { label: 'Clean screen (hide all)', key: 'Ctrl+Shift+0', act: cleanScreen },
        { label: 'Tool descriptions in the palette', checked: body.classList.contains('wsDesc'), act: () => body.classList.toggle('wsDesc') },
        { label: 'Open panel', sub: () => Object.keys(paneEl).filter(k => k !== 'view').map(k => ({ label: paneEl[k].name, icon: I[k], checked: (cur === k && !panel.classList.contains('closed') && !hidden('left')) || undefined, act: () => k === 'manual' ? paneEl.manual.b.click() : showPane(k) })) },
        { label: 'Close the side panel', disabled: panel.classList.contains('closed'), act: () => openPane(null) }]],
      ['Draw', () => [...palItems('Markup'), { sep: true }, ...palItems('Earthworks'), { sep: true }, ...palItems('Sheets & sections'), { sep: true }, ...palItems('Services'), { sep: true }, ...palItems('Lots')]],
      ['Drainage', () => [...palItems('Drainage'), { sep: true }, grpSub('settings', 'Drainage design', 'Drainage design settings'), grpSub('settings', 'Rational method', 'Rational method and IFD'), grpSub('settings', 'DRAINS export', 'DRAINS export settings'), { sep: true }, ...palItems('Structures & hose')]],
      [SPA ? 'Visibility' : 'Layers', () => [...paneItems('show').slice(0, -2), { sep: true }, paneSub('surfaces', 'Surfaces and contours'), paneSub('overlays', 'Overlays'), { sep: true }, { label: 'Open the Layers panel', icon: I.show, act: () => showPane('show') }]],
      ['Sheet', () => [paneSub('sheets', 'Sheets'), paneSub('presets', 'Sheet layout'), paneSub('layout', 'Layout & adjustments')]],
      ['Settings', () => [paneSub('surfaces', 'Surfaces and contours'), { sep: true }, ...paneItems('settings')]],
      ['Help', () => [{ label: 'Search tools and settings…', icon: I.search, key: 'Ctrl+K', act: () => wsApi.cmd && wsApi.cmd() }, { label: 'Keyboard shortcuts', key: '?', act: () => wsApi.keys && wsApi.keys() }, { sep: true }, { label: 'User manual', icon: I.manual, act: () => paneEl.manual.b.click() }, { label: 'Sources', icon: I.sources, act: () => showPane('sources') }, { sep: true }, { label: 'About ' + APPN, icon: I.about, act: () => showPane('about') }]]
    ];
    // drawing the menus: a dropdown under the bar, flyouts to the side; the mouse or the arrow keys
    const levels = []; let openTop = null;
    const closeFrom = i => { while (levels.length > i) { const l = levels.pop(); l.el.remove(); } };
    const closeAll = () => { closeFrom(0); if (openTop) openTop.classList.remove('open'); openTop = null; document.removeEventListener('pointerdown', outside, true); };
    const outside = e => { if (!(e.target.closest && e.target.closest('.wsMd, #wsMenu'))) closeAll(); };
    const tidy = items => { const r = []; for (const it of items) { if (!it) continue; if (it.sep && (!r.length || r[r.length - 1].sep)) continue; r.push(it); } while (r.length && r[r.length - 1].sep) r.pop(); return r.length ? r : [{ label: '(nothing here until a site is drawn)', disabled: true }]; };
    const build = (items, depth, place) => {
      closeFrom(depth); items = tidy(items);
      const m = el('div', { class: 'wsMd', role: 'menu' }); const rows = [];
      for (const it of items) {
        if (it.sep) { m.appendChild(el('div', { class: 'wsMs' })); continue; }
        if (it.head) { m.appendChild(el('div', { class: 'wsMh', text: it.head })); continue; }
        const r = el('div', { class: 'wsMi' + (it.disabled ? ' dis' : '') + (it.sub ? ' hasSub' : ''), role: 'menuitem' }, [
          el('span', { class: 'ck', text: it.checked === true ? (it.radio ? '●' : '✓') : (it.checked === false ? '' : '') }), el('span', { class: 'ic', html: it.icon || '' }),
          el('span', { class: 'lb', text: it.label }), el('span', { class: 'ky', text: it.key || '' }), el('span', { class: 'ar', text: it.sub ? '›' : '' })]);
        r.__it = it; rows.push(r); m.appendChild(r);
        r.addEventListener('pointerenter', () => { hl(depth, rows.indexOf(r)); if (it.sub && !it.disabled) openSub(depth, r); else closeFrom(depth + 1); });
        r.addEventListener('click', e => { e.stopPropagation(); if (it.disabled) return; if (it.sub) { openSub(depth, r); return; } closeAll(); try { it.act(); } catch (err) { console.error(err); } });
      }
      document.body.appendChild(m); const L = { el: m, rows, i: -1 }; levels.push(L);
      const W = innerWidth, H = innerHeight, mw = m.offsetWidth; let { x, y, alt } = place;
      if (x + mw > W - 4) x = alt != null ? Math.max(4, alt - mw) : Math.max(4, W - 4 - mw);
      m.style.left = x + 'px'; m.style.top = y + 'px'; m.style.maxHeight = Math.max(120, H - y - 8) + 'px';
      if (m.offsetHeight > H - y - 8 && depth > 0) { const y2 = Math.max(4, H - 8 - m.offsetHeight); m.style.top = y2 + 'px'; m.style.maxHeight = (H - y2 - 8) + 'px'; }
      return L;
    };
    const hl = (depth, i) => { const L = levels[depth]; if (!L) return; L.i = i; L.rows.forEach((r, j) => r.classList.toggle('hl', j === i)); if (L.rows[i]) L.rows[i].scrollIntoView({ block: 'nearest' }); };
    const openSub = (depth, r) => { const L = levels[depth + 1]; if (L && L.from === r) return; const b = r.getBoundingClientRect(), pm = levels[depth].el.getBoundingClientRect(); const N = build(r.__it.sub(), depth + 1, { x: pm.right - 3, y: b.top - 5, alt: pm.left + 3 }); N.from = r; };
    const openMenu = (mb, fn, kb) => { closeFrom(0); if (openTop) openTop.classList.remove('open'); openTop = mb; mb.classList.add('open'); const b = mb.getBoundingClientRect(); build(fn(), 0, { x: b.left, y: b.bottom }); if (kb) hl(0, 0); document.addEventListener('pointerdown', outside, true); };
    // ---- the Drainage panel (Sandpit, on the left): the Drainage menu's tools as buttons in groups – drainage mode, catchments, roof and pavement areas,
    // pits and pipes, flows and outputs and the drainage settings. Redrawn when it opens and, while it is open, when a tool changes.
    if (SPA) {
      const drnMenu = (MENUS.find(m => m[0] === 'Drainage') || [])[1];
      const SECT = [['Drainage mode', /analysis mode/i], ['Pits and pipes', /pits and pipes|network|size pipes|\bpipe/i], ['Roof and pavement areas', /roof|pavement/i],
        ['Catchments', /catchment|slice|common boundar|FI values/i], ['Flows and outputs', /flows|spreadsheet|DRAINS XML|calcs/i], ['Settings', /settings|rational method and ifd/i]];
      let dSig = '';
      const drnRender = force => {
        if (!drnMenu || !paneEl.drain) return; if (!force && !paneEl.drain.p.classList.contains('on')) return;
        let its = []; try { its = drnMenu().filter(x => x && x.label && !x.sep && !x.head); } catch (e) { its = []; }
        const sig = its.map(x => x.label + (x.disabled ? '-' : '') + (x.checked ? '*' : '')).join('|'); if (!force && sig === dSig) return; dSig = sig;
        const groups = SECT.map(([t]) => [t, []]), other = [];
        for (const x of its) { const i = SECT.findIndex(([, re]) => re.test(x.label)); (i >= 0 ? groups[i][1] : other).push(x); }
        if (other.length) groups.push(['More', other]);
        drnNode.textContent = '';
        for (const [t, L] of groups) { if (!L.length) continue; drnNode.appendChild(el('div', { class: 'wsDrnH', text: t }));
          for (const x of L) {
            const sub = typeof x.sub === 'function', b = el('button', { type: 'button', class: 'wsDrnB' + (x.checked ? ' on' : ''), title: x.title || x.label, html: (x.icon || '') + '<span>' + String(x.label).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]) + (sub ? ' …' : '') + '</span>' + (x.key ? '<kbd>' + x.key + '</kbd>' : '') });
            b.disabled = !!x.disabled;
            b.onclick = () => { try { if (sub) { const r = x.sub() || [], go = r.find(y => y && /^Show in the/.test(y.label || '')); if (go && go.act) go.act(); } else if (x.act) x.act(); } catch (e) { console.error(e); } setTimeout(() => drnRender(true), 250); };
            drnNode.appendChild(b); } }
      };
      window.__drnRender = drnRender; setInterval(() => drnRender(false), 700);
    }
    const tops = [];
    for (const [name, fn] of MENUS) {
      const mb = el('button', { class: 'wsMb', type: 'button', role: 'menuitem', text: name }); mbar.appendChild(mb); tops.push([mb, fn]);
      mb.addEventListener('pointerdown', e => { e.preventDefault(); if (openTop === mb && performance.now() - (mb.__hov || 0) > 400) closeAll(); else if (openTop !== mb) openMenu(mb, fn); });
      mb.addEventListener('pointerenter', () => { if (openTop && openTop !== mb) { openMenu(mb, fn); mb.__hov = performance.now(); } });
      mb.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); openMenu(mb, fn, true); } });
    }
    mbar.appendChild(el('span', { class: 'wsMsp' }));
    { const sb = el('button', { type: 'button', id: 'wsCmdBtn', title: 'Search every tool, setting, panel and manual section (Ctrl+K)', html: I.search + '<span>Search tools and settings</span><kbd>Ctrl K</kbd>' }); sb.onclick = () => wsApi.cmd && wsApi.cmd(); mbar.appendChild(sb); mbar.appendChild(el('span', { class: 'wsMsp' })); }
    const bL = el('button', { class: 'ib', type: 'button', id: 'wsTgLeft', title: 'Show or hide the side panel and rail (Alt+1)', html: S('<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M9 4v16"/><path class="fil" d="M3.5 4.5h5v15h-5z"/>') });
    const bR = el('button', { class: 'wsToolsBtn', type: 'button', id: 'wsTgRight', title: 'Show or hide the markup tools: the tool palette on the right (Alt+2)', html: S('<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M15 4v16"/><path class="fil" d="M15.5 4.5h5v15h-5z"/>') + '<span>Markup tools</span><span class="tChev" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3 5 8l5 5"/></svg></span>' });   // the tool palette: off to start with; this switch in the top bar (with the scale) brings it up
    const bC = el('button', { class: 'ib', type: 'button', id: 'wsTgClean', title: 'Clean screen: hide or show all the panels and the top toolbar (Ctrl+Shift+0)', html: S('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>') });
    // (the markup tools switch: at the right of the scale row; the context options get a line of their own under it)
    // the Pitch Black Group logo in the top right corner (cropped to its lettering)
    const pbg = el('img', { id: 'wsPbg', alt: 'Pitch Black Group', title: 'Pitch Black Group' });
    try { pbg.src = 'data:image/svg+xml;base64,' + btoa(atob(window.PBG_LOGO_SVG.split(',')[1]).replace('viewBox="0 0 88.49 65.79"', 'viewBox="6.4 6.5 73.8 52.1"')); } catch (e) { pbg.src = window.PBG_LOGO_SVG; }
    mbar.append(bL, bC, pbg);
    if (!SPA) top.insertBefore(pbg, top.__r1);   // Groundwork: on the line with its own logo and the address (Sandpit's logo is on the menu bar, so it stays there)
    { const cx = top.querySelector('.wsg.wsCtx'); if (cx && cx.parentNode) cx.parentNode.insertBefore(bR, cx); else (top.__r1 || top).appendChild(bR); }
    bL.onclick = () => setHidden('left', !hidden('left')); bR.onclick = () => setHidden('right', !hidden('right')); bC.onclick = cleanScreen;
    // Export sheet: on the top bar only while a layout sheet is on screen – the ways out for that sheet alone (and all the sheets as one PDF)
    { const xb = el('button', { type: 'button', id: 'wsSheetExp', hidden: true, title: 'Export this sheet: PDF, JPG or DWG (or DXF) of the sheet on screen, or all the sheets as one PDF', html: I.export + '<span>Export sheet</span><span class="tChev" aria-hidden="true">▾</span>' }), xm = el('div', { id: 'wsSheetExpM', hidden: true, role: 'menu' });
      bR.parentNode.insertBefore(xb, bR); document.body.appendChild(xm);
      const clk = id => { const b = $(id); if (b && !b.disabled) b.click(); };
      const ITEMS = [['PDF of this sheet', 'Vector, with named layers', () => { window.__pdfOneOnce = true; clk('dlPdf'); }], ['JPG of this sheet', 'The sheet as a picture', () => clk('dlJpg')], ['DWG of this sheet', 'MGA coordinates, title block in paper space (DXF if ticked in Export)', () => clk('dlDxf')],
        ['DWG with the aerial (ZIP)', 'The DWG, the aerial JPG in place under it and its world file', () => { const b = $('dlDxf'); if (!b || b.disabled) return; window.__dxfAerOnce = true; b.click(); window.__dxfAerOnce = false; }], null,
        ['All sheets – combined PDF', 'Every layout sheet and detail plan in one PDF', () => clk('dlPdf')], ['More export options…', 'The Export panel', () => { if (window.__wsOpenPane) window.__wsOpenPane('export'); }]];
      for (const it of ITEMS) { if (!it) { xm.appendChild(el('div', { class: 'xmSep' })); continue; } const b = el('button', { type: 'button', role: 'menuitem', html: '<b>' + it[0] + '</b><small>' + it[1] + '</small>' }); b.onclick = () => { shut(); it[2](); }; xm.appendChild(b); }
      const shut = () => { xm.hidden = true; xb.classList.remove('on'); };
      xb.onclick = e => { e.stopPropagation(); if (!xm.hidden) return shut(); const r = xb.getBoundingClientRect(); xm.style.top = Math.round(r.bottom + 4) + 'px'; xm.style.left = Math.round(Math.max(8, r.right - 280)) + 'px'; xm.hidden = false; xb.classList.add('on'); };
      document.addEventListener('pointerdown', e => { if (!xm.hidden && !xm.contains(e.target) && !xb.contains(e.target)) shut(); }, true);
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !xm.hidden) { e.preventDefault(); shut(); } }, true);
      setInterval(() => { const st = window.__SPState || {}, on = !!st.model && !(window.__msOn && window.__msOn()) && !!(st.layouts && st.layouts.length); if (xb.hidden === on) { xb.hidden = !on; if (!on) shut(); } }, 400); }
    function syncBtns() { bL.classList.toggle('off', hidden('left')); bR.classList.toggle('off', hidden('right')); bR.classList.toggle('on', !hidden('right')); bR.setAttribute('aria-pressed', hidden('right') ? 'false' : 'true'); bR.title = hidden('right') ? 'Markup tools: slide out the tool palette on the right (Alt+2)' : 'Markup tools: slide the tool palette away (Alt+2)'; bC.classList.toggle('on', hidden('left') && hidden('right') && hidden('top')); }
    syncBtns();
    document.addEventListener('keydown', e => {
      if (levels.length) {
        const d = levels.length - 1, L = levels[d], step = s => { const n = L.rows.length; if (!n) return; let i = L.i; for (let k = 0; k < n; k++) { i = (i + s + n) % n; if (!L.rows[i].classList.contains('dis')) break; } hl(d, i); };
        if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (d) closeFrom(d); else closeAll(); return; }
        if (e.key === 'ArrowDown') { e.preventDefault(); e.stopImmediatePropagation(); step(1); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); step(-1); return; }
        if (e.key === 'ArrowRight') { e.preventDefault(); e.stopImmediatePropagation(); const r = L.rows[L.i]; if (r && r.__it.sub && !r.__it.disabled) { openSub(d, r); hl(d + 1, 0); } else { const j = tops.findIndex(t => t[0] === openTop); const t = tops[(j + 1) % tops.length]; openMenu(t[0], t[1], true); } return; }
        if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopImmediatePropagation(); if (d) closeFrom(d); else { const j = tops.findIndex(t => t[0] === openTop); const t = tops[(j - 1 + tops.length) % tops.length]; openMenu(t[0], t[1], true); } return; }
        if (e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); const r = L.rows[L.i]; if (r) r.click(); return; }
      }
      if (typing(e.target)) return;
      if (e.altKey && !e.ctrlKey && !e.metaKey && /^Digit[123]$/.test(e.code)) { e.preventDefault(); const k = ['left', 'right', 'top'][+e.code.slice(5) - 1]; setHidden(k, !hidden(k)); }
      else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'Digit0') { e.preventDefault(); e.stopImmediatePropagation(); cleanScreen(); }
    }, true);
    window.addEventListener('resize', () => { if (levels.length) closeAll(); });
    Object.assign(wsApi, { menus: MENUS, goTo, showPane, harvest, closeMenus: closeAll });
  }

  // ---- two modes: Site investigation (the site as it is: a guided set of steps, and only the existing-site tools) and Concept design (everything, laid out with labels)
  {
    const escT = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const noplanNow = () => body.classList.contains('noplan');
    // what Concept design adds: hidden in Site investigation
    const cd = n => { if (n) n.classList.add('cdOnly'); };
    for (const p of pal) if (['Lots', 'Earthworks', 'Drainage'].includes(p.title)) cd(p.g);
    for (const id of ['dXsec', 'dCutFill', 'dNSvcLine', 'dNSvcPt', 'prPrSite', 'prConcept', 'prDrain', 'prExtC', 'prEarth', 'drnLayers']) cd($(id));
    for (const k of ['earth']) cd(paneEl[k] && paneEl[k].b);
    cd(paneEl.steps.b); paneEl.steps.b.classList.remove('cdOnly'); paneEl.steps.b.classList.add('siOnly');
    for (const id of ['dSvcLine', 'dSvcPt']) if ($(id)) $(id).classList.add('siOnly');   // tracing existing services is site investigation: Groundwork
    for (const l of document.querySelectorAll('#detTypes label')) if (/drainage catchments/i.test(l.textContent)) cd(l);
    for (const r of [...impBox.children, ...expBox.children]) if (/design DXF|pipe network/i.test(r.textContent)) cd(r);
    for (const d of $('detSettings').querySelectorAll('details.wsGrp')) if (/^(drainage design|rational method|drains export)/i.test((d.querySelector('summary') || {}).textContent.trim())) cd(d);
    { const g = surfNode.querySelectorAll('.surfHd'); for (const h of g) if (/^design surface/i.test(h.textContent)) { let n = h; while (n) { cd(n); n = n.nextElementSibling; if (n && n.tagName === 'INPUT') break; } } }
    for (const g of surfNode.querySelectorAll('.grp')) if (/^tools/i.test((g.querySelector('h4') || {}).textContent || '')) cd(g);
    for (const mb of document.querySelectorAll('#wsMenu .wsMb')) if (mb.textContent === 'Drainage') cd(mb);
    // the rail: a label under each icon
    const RL = { das: 'Nearby DAs', steps: 'Steps', site: 'Site', sheets: 'Sheets', props: 'Properties', presets: 'Sheet type', show: 'Layers', povl: 'Planning', flood: 'Flood', earth: 'Earthworks', overlays: 'Overlays', layout: 'Adjust', surfaces: 'Surfaces', settings: 'Settings', import: 'Import', export: 'Export', sources: 'Sources', manual: 'Manual', about: 'About' };
    for (const k in paneEl) { const b = paneEl[k].b; if (!b.querySelector('.rl')) b.appendChild(el('span', { class: 'rl', text: RL[k] || paneEl[k].name })); }
    { // the rail in groups, as the work goes: the site and its sheets; what is on the plan; files in and out; and help and settings at the foot
      const RG = [['steps', 'site', 'sheets', 'props'], ['presets', 'show', 'das', 'overlays', 'surfaces', 'earth', 'layout'], ['import', 'export'], ['sources', 'settings', 'manual', 'about']];
      RG.forEach((g, i) => { if (i === RG.length - 1) rail.appendChild(el('span', { class: 'wsRsp' })); if (i) rail.appendChild(el('span', { class: 'wsRsep' })); for (const k of g) if (paneEl[k]) rail.appendChild(paneEl[k].b); });
    }
    // the tool palette: each tool with its name (and a line on what it does where that helps); each group folds up from its heading
    const DESC = { dPad: 'A building pad at a finished level', dWall: 'Along a pad edge: no batter there', dFl: 'A 3D break line in the design surface', dDpave: 'A paved area with a depth: earthworks to its underside', dVz: 'See and type the level of any vertex', dOffs: 'Parallel copy, with a step up or down', dJoin: 'Two lines into one', dBrk: 'Split a line where you click', dXsec: 'A line across the site: a section sheet', dCutFill: 'Cut and fill volumes over the design',
      dPlb: 'Split the site into proposed lots', dPlbRecalc: 'Redo the sewer and water connections', dPitPipe: 'Click each pit: pipes join them', dDrnSize: 'Pipe sizes for the design storm', dDrnCat: 'A catchment for each inlet pit',
      dStruct: 'A roof draining to the network', dImp: 'A paved or sealed area', dCat: 'Draw a catchment by hand', dCatExt: 'Upslope land draining onto the site', dSvcLine: 'Traced from a survey or BYD plan', dSvcPt: 'Valve, hydrant, manhole, pit …',
      dNSvcLine: 'Proposed main, sewer or connection', dNSvcPt: 'Proposed manhole, pit or valve', dEditHose: 'Reroute the hydrant hose lays', dDetail: 'A zoomed sheet of part of the site', dDetailP: 'A zoomed inset on part of a sheet',
      addNote: 'Text with a leader to a point', dMeasure: 'Distance and area (not printed)', dEdit: 'Select, move and reshape', dQpt: 'Peak flows for each storm', dCatPt: 'The land that drains to a point', dCatLine: 'The land that drains to a line' };
    { const dg = pal.find(p => p.title === 'Drainage'), qb = $('dQpt'); if (dg && qb) { icon(qb, 'drnsize', 'Flows at a point (Rational Method)'); const after = $('dCatLine'); if (after && after.parentNode === dg.g) after.after(qb); else dg.g.appendChild(qb); dg.items.push([qb, 'drnsize', 'Flows at a point (Rational Method)']); } }
    for (const p of pal) {
      p.g.dataset.g = p.title; if (p.title === 'View') { p.g.classList.add('view'); continue; } p.g.classList.add('lab');
      for (const [b, , l] of p.items) { if (!b || b.classList.contains('wsSwBtn') || b.querySelector('.tl')) continue;
        const short = String(l).replace(/\s*\(.*$/, '').replace(/\s+[–-]\s.*$/, ''), d = DESC[b.id]; b.insertAdjacentHTML('beforeend', `<span class="tl"><b>${escT(short)}</b>${d ? `<small>${escT(d)}</small>` : ''}</span>`); }
      const tt = p.g.querySelector('.wsTt'); if (tt) { tt.classList.add('wsFold'); tt.title = 'Fold or unfold these tools'; tt.onclick = () => p.g.classList.toggle('shut'); }
    }
    { const sw = $('dDrainMode'), lb = sw && sw.querySelector('.lb'); if (lb) lb.textContent = 'Drainage analysis mode'; }
    const ORDER = { si: ['View', 'Services', 'Markup', 'Sheets & sections'], cd: ['View', 'Earthworks', 'Drainage', 'Services', 'Lots', 'Sheets & sections', 'Markup'] };
    // ---- the Site investigation steps
    const borrowed = [];
    const borrow = (n, into) => { if (!n) return; if (!borrowed.some(b => b[0] === n)) borrowed.push([n, n.parentNode, n.nextSibling]); into.appendChild(n); };
    const restoreAll = () => { while (borrowed.length) { const [n, p, nx] = borrowed.pop(); if (p) p.insertBefore(n, nx && nx.parentNode === p ? nx : null); } };
    const lab = id => $(id) && $(id).closest('label');
    const big = (id, t, d, ic) => { const b = el('button', { class: 'stBig', type: 'button', html: (ic && I[ic] ? I[ic] : '') + `<span><b>${escT(t)}</b>${d ? `<small>${escT(d)}</small>` : ''}</span>` });
      const src = $(id); b.disabled = !src || src.disabled || (noplanNow() && id !== 'saveSet' && id !== 'loadSet'); if (src && (src.classList.contains('on') || src.classList.contains('active'))) b.classList.add('on'); b.onclick = () => { const s2 = $(id); if (s2 && !s2.disabled) s2.click(); setTimeout(renderSteps, 400); }; return b; };
    const ensureDrain = () => { const c = $('drainMode'); if (c && !c.checked) { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); } };
    const sub = (bd, t) => bd.appendChild(el('div', { class: 'stSub', text: t }));
    const act = (t, d, ic, fn, dis) => { const b = el('button', { class: 'stBig', type: 'button', html: (ic && I[ic] ? I[ic] : '') + `<span><b>${escT(t)}</b>${d ? `<small>${escT(d)}</small>` : ''}</span>` }); b.disabled = !!dis; b.onclick = fn; return b; };
    const tool = id => () => { const s2 = $(id); if (!s2) return; ensureDrain(); setTimeout(() => { if (!s2.disabled && !s2.classList.contains('on')) s2.click(); }, 60); };
    function drainStep(bd) {
      const np = noplanNow(), st = window.__SPState || {};
      sub(bd, 'Flow arrows'); { const g = el('div', { class: 'stGrid' }); bd.appendChild(g); borrow(lab('showFlow'), g); borrow($('setFlowD') && $('setFlowD').closest('label'), g); borrow(lab('setFlowG'), g); }
      sub(bd, 'External catchments');
      bd.append(act('External catchments to the site', 'The land outside the site that drains onto it', 'catext', () => { ensureDrain(); setTimeout(() => { const b = $('dCatExt'); if (b && !b.disabled) b.click(); }, 60); }, np),
        act('Catchment to a point', 'Click where the water goes: the land that drains there', 'catpt', tool('dCatPt'), np),
        act('Catchment to a line', 'Draw a line (a boundary, a kerb, a fence): the land that drains to it', 'catline', tool('dCatLine'), np),
        act('Zoom to the external catchments', 'The layout zooms out to show them and the site', 'catzoom', () => { const b = $('dCatExtZoom'); if (b) b.click(); }, np));
      const cats = (st.shapes || []).filter(x => x.cat && x.pts && x.pts.length >= 3);
      if (cats.length) { const tb = el('div', { class: 'stList' }); bd.appendChild(tb);
        for (const c of cats) { const b = el('button', { class: 'btn sm', type: 'button', text: 'FI ' + (c.fi != null && c.fi !== '' ? (+c.fi).toFixed(2) : 'not set') + ' – change…', title: 'Set how much of this catchment is hard surface (the fraction impervious)' });
          b.onclick = async () => { if (window.__askFi) { await window.__askFi([c]); renderSteps(); } }; tb.appendChild(el('div', { class: 'stRow' }, [el('b', { text: c.name || 'Catchment' }), b])); } }
      sub(bd, 'Flows (Rational Method)');
      const ifd = st.ifd; bd.appendChild(el('p', { class: 'stD', text: ifd ? 'Rainfall: ' + (ifd.hub ? ifd.src + ' – ' : '') + (ifd.label || ifd.src || 'IFD table') + '.' : 'No rainfall (IFD) table yet: you are asked for one (this site\'s from the ARR Data Hub, or the Brisbane CBD table) the first time.' }));
      bd.append(act(ifd ? 'Change the rainfall (IFD)…' : 'Set the rainfall (IFD)…', 'This site\'s tables fetched from the ARR Data Hub, a table you load, or Brisbane CBD', 'settings', async () => { if (window.__ensureIfd) await window.__ensureIfd(true); renderSteps(); }, np),
        act('Flows at a point', 'Click a point: its catchment, then the peak flow for each storm (63% to 1% AEP)', 'drnsize', tool('dQpt'), np),
        ...(ifd ? [act('IFD report', 'The design rainfall set out: the table, a chart, the place on a map and the intensities the flows use, to print or keep', 'pdf', () => { if (window.__ifdReport) window.__ifdReport(); }, false)] : []));
      const Q = window.__qptList ? window.__qptList() : [];
      for (const q of Q) { const w = q.q, t = el('table', { class: 'stQ' }); t.appendChild(el('tr', {}, [el('th', { text: 'AEP' }), el('th', { text: 'I mm/h' }), el('th', { text: 'C' }), el('th', { text: 'Q' })]));
        for (const r of w.rows) t.appendChild(el('tr', {}, [el('td', { text: (r[0] >= 1 ? +r[0].toFixed(2) : r[0]) + '%' }), el('td', { text: r[1].toFixed(1) }), el('td', { text: r[2].toFixed(2) }), el('td', { text: r[3] >= 1 ? r[3].toFixed(2) + ' m³/s' : Math.round(r[3] * 1000) + ' L/s' })]));
        const tcB = el('button', { class: 'btn sm', type: 'button', text: 'tc ' + (+w.tc).toFixed(1) + ' min' + (w.tcSet ? ' (typed in)' : '') + ' – override…', title: 'Type a time of concentration to use instead of Bransby–Williams' + (w.tcBW != null ? ' (' + (+w.tcBW).toFixed(1) + ' min)' : '') + '; leave it empty to go back to it. The flows are worked out again.' });
        tcB.onclick = async () => { if (window.__qptTc) await window.__qptTc(q.id); renderSteps(); };
        bd.append(el('div', { class: 'stQh', text: q.name + ' – ' + (w.A / 1e4).toFixed(w.A < 1e5 ? 3 : 2) + ' ha, FI ' + (+w.fi).toFixed(2) + ', tc ' + (+w.tc).toFixed(1) + ' min' + (w.L ? ' (flow path ' + Math.round(w.L) + ' m' + (w.S != null ? ' @ ' + (w.S * 100).toFixed(1) + '%' : '') + ')' : '') }), el('div', { class: 'stRow' }, [tcB]), t); }
    }
    const PLANS = [['exsite', 'Existing site plan', 'The site as it is: all the services, contours, levels and flow arrows, with the legend and the site details'],
      ['dd', 'Due diligence plan', 'The services and constraints, with a table of the full site details down the side'],
      ['loc', 'Locality plan', 'The site on a street map, called out, with the distances to the nearest CBD and landmarks'],
      ['povlmap', 'Planning overlays map', 'The planning scheme overlays over the aerial: coastal hazard, waterways, vegetation, bushfire, landslide, acid sulfate soils, heritage'],
      ['floodmap', 'Flooding overlays map', 'The flood overlays over the aerial: flood planning areas and overland flow'],
      ['fsmap', 'Flood study map', 'The council flood study results that cover the site (Brisbane sites)'],
      ['fsdep', 'Flood depth plan', 'Each flood study that covers the site, drawn as the depth of water'],
      ['fslev', 'Flood level plan', 'Each flood study that covers the site, drawn as the flood level (m AHD)'],
      ['fsdv', 'Flood hazard (D×V) plan', 'Each flood study that covers the site, drawn as depth × velocity'],
      ['all', 'Infrastructure map – all services', 'Every service around the site, larger text, the site in red'],
      ['sewer', 'Infrastructure map – sewer', ''], ['water', 'Infrastructure map – water', ''], ['storm', 'Infrastructure map – stormwater', '']];
    function planList(bd) {
      const np = noplanNow(), kinds = window.__layKinds ? window.__layKinds() : [], bne = !!(window.__floodBrisbane && window.__floodBrisbane()), list = el('div', { class: 'stPlans' }); bd.appendChild(list);
      for (const [k, nm, ds] of PLANS) {
        const has = kinds.includes(k), fsK = /^fs/.test(k), off = np || (fsK && !bne && !has), cb = el('input', { type: 'checkbox' }); cb.checked = has; cb.disabled = off;
        const row = el('label', { class: 'stPlan' + (has ? ' on' : '') + (off ? ' off' : ''), title: fsK && !bne ? 'Brisbane City Council sites only' + (np ? '' : ': none for this site') : ds || nm }, [cb, el('span', {}, [el('b', { text: nm })])]);   // (no description under the name: it is the tooltip)
        if (has) { const op = el('button', { type: 'button', class: 'btn sm stOpen', text: 'Open ›', title: 'Open this sheet' }); op.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); const j = window.__layKinds().lastIndexOf(k); if (j >= 0 && window.__layGo) window.__layGo(j).then(() => { const V = window.__wsView; if (V) V.fitView(); }); }; row.appendChild(op); }
        cb.onchange = () => { const ks = window.__layKinds ? window.__layKinds() : [];
          if (cb.checked) { if (window.__layAddBg) window.__layAddBg(k); } else { const j = ks.lastIndexOf(k); if (j >= 0 && window.__layDelete) window.__layDelete(j); }
          setTimeout(renderSteps, 120); };
        list.appendChild(row);
      }
      bd.append(act('Full site report (PDF)…', 'An A4 report of the site: its details, the locality plan, the site on the aerial, the services, a page for each planning overlay and flood study over the site, and the external catchments', 'pdf', () => { if (window.__siteReport) window.__siteReport(); }, np),
        act('Another layout sheet…', 'Any kind of plan, or a copy of a sheet, with + at the bottom', 'presets', () => { const b = document.querySelector('#sheetTabs .sAdd'); if (b) b.click(); }, np));
    }
    const STEPS = [
      { t: 'Find the property', lay: { bld: false, cats: false, svc: [], cont: false, lev: false, flow: false, povl: [], flood: false, conn: false, aerTr: 0 }, d: 'Type the street address in the address search and press Go. Groundwork finds the lot, the contours, the services and the aerial, and opens the site in model space: the plan on its own, true north, with no sheet round it. Drag to move around it and use the wheel to zoom. If the site covers more than one lot, add the others here.',
        done: () => !noplanNow(), body: bd => { if (noplanNow()) { const b = el('button', { class: 'stBig', type: 'button', html: I.search + '<span><b>Search for an address</b><small>Takes you to the search box</small></span>' }); b.onclick = () => { const a = $('addr'); if (a) { a.focus(); a.select(); } }; bd.appendChild(b); } borrow($('cardAddr'), bd); borrow($('info'), bd); } },
      { t: 'Look at the existing services', lay: { bld: false, cats: false, svc: 'all', cont: true, lab: true, lev: false, flow: false, povl: [], flood: false, conn: false }, d: 'Sewer, water, stormwater, electrical, gas and communications from the authorities\' open data. Switch each one on or off, add the detail (inverts, levels, asset numbers) and check the hydrant coverage. To trace a service from a survey or a BYD plan, use Services on the right.',
        body: bd => { bd.appendChild(el('div', { class: 'stWarn', html: '<b>Don\'t rely on these services.</b> They are the authorities\' open data: often incomplete, out of date or out of place. Before any design or digging, lodge a Before You Dig Australia enquiry for the asset owners\' own plans, and have the services located on site. <a href="https://www.byda.com.au/" target="_blank" rel="noopener">Lodge an enquiry at byda.com.au ›</a>' }));
          borrow($('detSvc'), bd); const g = el('div', { class: 'stGrid' }); bd.appendChild(g); borrow(lab('svcExt'), g); borrow(lab('hydAn'), g);
          bd.appendChild(act('Add your own data source…', 'An ArcGIS REST service (a council\'s, an authority\'s or your own): say which of its layers are which services', 'sources', () => { openPane('sources'); setTimeout(() => { const u = $('srcUrl'); if (u) u.focus(); }, 80); })); } },
      { t: 'Check the planning overlays', lay: { bld: false, cats: false, svc: [], cont: true, lab: true, lev: false, flow: false, povl: ['floodr', 'floodo'], flood: false, conn: false }, d: 'The council planning scheme overlays: flooding, overland flow, coastal hazard, waterways, vegetation, bushfire, landslide, acid sulfate soils and heritage. Tick one to load it and see it on the plan (and in its legend).',
        body: bd => borrow($('detPovl'), bd) },
      { t: 'Check the flood studies', lay: { bld: false, cats: false, svc: [], cont: true, lab: true, lev: false, flow: false, povl: [], flood: true, conn: false }, d: 'Brisbane sites: the council\'s flood model results. Groundwork finds the creek, coastal and overland flow studies that cover the site and the council\'s flood levels for the lot. Tick a study to fetch its results and see the depth, flood level, velocity or hazard on and around the site for each design event.',
        body: bd => borrow($('detFlood'), bd) },
      { t: 'Levels', lay: { bld: false, cats: false, svc: [], cont: true, lab: true, lev: true, flow: false, povl: [], flood: false, conn: false }, d: 'The contours come from the state LiDAR. Switch on the surface levels at the lot corners if they help. For anything that matters, bring in a detail survey\'s contours or TIN: it replaces the GIS contours where it covers.',
        body: bd => { const g = el('div', { class: 'stGrid' }); bd.appendChild(g); for (const id of ['showContours', 'showContLabels', 'showLevels']) borrow(lab(id), g);
          bd.append(big('survPick', 'Survey contours (DXF / DWG)', 'The contour lines of a detail survey', 'proposed'), big('surfTinBtn', 'Survey TIN (DXF / DWG 3D faces)', 'A triangulated survey surface', 'proposed'), big('surfDemBtn', 'DEM (GeoTIFF, ASCII grid, XYZ)', 'A grid of levels', 'proposed')); } },
      { t: 'Drainage', lay: { bld: false, cats: true, svc: ['storm'], cont: true, lab: true, lev: false, flow: true, povl: [], flood: false, conn: false }, d: 'Which way the water runs over the site, the land outside it that drains onto it, and how much water comes – for each storm, by the Rational Method. The catchments come from the contours (a survey\'s where there is one): approximate, for a first look.',
        body: bd => drainStep(bd) },
      { t: 'Generate plans', d: 'Tick the plans you want: each one becomes a layout sheet – a tab along the bottom, after Model – set up with its own layers, legend, title and title block, at the scale that fits the site. Untick one to take it off. Open a sheet from its tab to see it (its plan is drawn then); model space stays as it is.',
        done: () => !!(window.__layKinds && window.__layKinds().length), body: bd => planList(bd) },
      { t: 'Export', d: 'Download the drawing, and save the Groundwork project (.gwk) to carry on later. Push to Sandpit sends the site on for the concept design.',
        body: bd => bd.append(big('dlPdf', 'PDF', 'Every sheet, vector, with named layers', 'pdf'), big('dlJpg', 'JPG', 'The sheet on screen, as a picture (open a sheet first)', 'jpg'), big('dlDxf', 'DWG', 'The sheet on screen in MGA coordinates, for CAD (open a sheet first; DXF if ticked in Export)', 'dwg'),
          act('DWG with the aerial (ZIP)', 'The sheet on screen in MGA coordinates with the aerial photo attached in place under the linework (georeferenced): the DWG, the JPG beside it and its world file (open a sheet first)', 'dwg', () => { const b = $('dlDxf'); if (!b || b.disabled) return; window.__dxfAerOnce = true; b.click(); window.__dxfAerOnce = false; }, noplanNow()),
          big('dlMaps', 'Infrastructure maps (ZIP)', 'All services, sewer, water and stormwater maps', 'maps'), act('Full site report (PDF)', 'An A4 report: the site details, the locality plan, the services, a page for each planning overlay and flood study over the site, and the external catchments', 'pdf', () => { if (window.__siteReport) window.__siteReport(); }, noplanNow()), big('saveSet', 'Save project (.gwk)', 'Everything, to open again later', 'save'), act('Push to Sandpit', window.__spWork && window.__spWork().n ? 'Back to the concept design: this project has Sandpit work in it' : 'The concept design: earthworks, drainage, services and lots, in Sandpit', 'proposed', () => wsApi.push && wsApi.push(), noplanNow())) }
    ];
    let stepI = 0, stepSig = ''; const seen = new Set();
    function goStep(i) { const was = stepI; stepI = i; renderSteps(); const L = STEPS[i] && STEPS[i].lay; if (i !== was && L && !noplanNow() && window.__stepLayers) window.__stepLayers(L, STEPS[i].t); }
    window.__stepsRefresh = () => { if (cur === 'steps' && !panel.classList.contains('closed')) renderSteps(); };
    const doneOf = i => STEPS[i].done ? STEPS[i].done() : seen.has(i);
    function renderSteps() {
      restoreAll(); stepsNode.textContent = '';
      stepsNode.appendChild(el('p', { class: 'stIntro', text: 'Work down these steps to investigate the site as it is now. When it is done, push it to Sandpit for the concept design.' + (window.__spWork && window.__spWork().n ? ' This project has concept work from Sandpit: it is drawn here but read only – change it in Sandpit.' : '') }));
      STEPS.forEach((s, i) => {
        const on = i === stepI, done = doneOf(i), hd = el('button', { class: 'stHd' + (on ? ' on' : '') + (done ? ' done' : ''), type: 'button' }, [el('span', { class: 'stN', text: done && !on ? '✓' : String(i + 1) }), el('span', { class: 'stT', text: s.t })]);
        hd.onclick = () => { if (on) { stepI = -1; renderSteps(); } else goStep(i); }; const card = el('div', { class: 'stCard' + (on ? ' on' : '') }, [hd]); stepsNode.appendChild(card);
        if (!on) return; const bd = el('div', { class: 'stBd' }); card.appendChild(bd); bd.appendChild(el('p', { class: 'stD', text: s.d })); try { s.body(bd); } catch (e) { console.error(e); }
        const nav = el('div', { class: 'stNav' }), back = el('button', { class: 'btn', type: 'button', text: '‹ Back' }), last = i === STEPS.length - 1, next = el('button', { class: 'btn primary', type: 'button', text: last ? 'Push to Sandpit ›' : 'Next ›' });
        back.disabled = i === 0; back.onclick = () => goStep(i - 1); next.onclick = () => { seen.add(i); if (last) { if (wsApi.push) wsApi.push(); } else { goStep(i + 1); stepsNode.querySelector('.stCard.on') && stepsNode.querySelector('.stCard.on').scrollIntoView({ block: 'nearest' }); } };
        nav.append(back, next); bd.appendChild(nav);
      });
      stepSig = STEPS.map((_, i) => doneOf(i) ? 1 : 0).join('') + (noplanNow() ? 'n' : 'p');
    }
    // the side panel: the steps take the place of the Site panel in Site investigation; anything borrowed goes back when another panel opens
    const open0 = openPane;
    // (a phone keeps the Site panel: its drawer has no Steps, and swapping the two back and forth locked the page up)
    openPane = function (key) { if (key !== 'steps') restoreAll(); if (key === 'site' && body.classList.contains('modeSI') && !phone) key = 'steps'; if (key === 'steps' && (phone || !body.classList.contains('modeSI'))) key = 'site'; open0(key); if (key === 'steps') renderSteps(); };
    window.__wsOpenPane = openPane;
    // ---- Groundwork's left bar: the steps themselves, in order (Site, Existing services, Planning overlays, Flooding, Drainage, Import overlays, Generate plans),
    // then Layers and Adjust (with Surfaces inside) at the foot above Sources, Settings, the manual and About. No Steps list, Sheets, Properties, Sheet type, Overlays,
    // Surfaces, Import or Export of their own: what they held is in the step or panel it belongs to (Properties opens from a right-click, sliding over the plan)
    if (!SPA && !phone) {
      const GW_CLEAN = { bld: true, cats: false, svc: [], cont: false, lab: false, lev: false, flow: false, povl: [], flood: false, conn: false };   // (a step about something else: just the lots and buildings on the plan)
      const GW = [
        { k: 'gsite', n: 'Site', rl: 'Site', ic: 'site', si: 0, tip: 'Find the property and the lots that make it up' },
        { k: 'gsvc', n: 'Existing services', rl: 'Services', ic: 'services', si: 1, tip: 'Sewer, water, stormwater, electrical, gas and communications' },
        { k: 'gpovl', n: 'Planning overlays', rl: 'Planning Overlays', ic: 'povl', si: 2, tip: 'The council planning scheme overlays over the site' },
        { k: 'gflood', n: 'Flooding', rl: 'Flooding', ic: 'flood', si: 3, tip: 'The council flood studies: depth, level, velocity, hazard' },
        ...($('detDA') ? [{ k: 'das', lay: GW_CLEAN, n: 'Nearby development applications', rl: 'Nearby DAs', ic: 'das', tip: 'Brisbane City Council development applications round the site: status, outcome and their documents' }] : []),
        { k: 'gdrain', n: 'Drainage', rl: 'Drainage', ic: 'catch', si: 5, tip: 'Flow arrows, external catchments and the peak flows' },
        { k: 'gplans', n: 'Generate plans', rl: 'Generate Plans', ic: 'genplans', si: 6, tip: 'Tick the plans you want: each one becomes a layout sheet' },
        { k: 'export', n: 'Export', rl: 'Export', ic: 'export', tip: 'Every way out: all the sheets as one PDF, JPG, DWG (or DXF), the maps, the site report and the project' }
      ];
      const isGw = k => GW.some(g => g.k === k);
      // Planning overlays: step through them one at a time (each on its own on the plan), flooding first (both flood overlays together), then all of them together
      const POVL_STEPS = [['Flooding', ['floodr', 'floodo']], ['Coastal hazard', ['coast']], ['Waterways and wetlands', ['water']], ['Vegetation and biodiversity', ['veg']], ['Bushfire', ['fire']], ['Landslide and steep land', ['slide']], ['Acid sulfate soils', ['acid']], ['Heritage', ['herit']], ['All overlays together', 'all']];
      let povlI = 0;
      let povlHave = null;   // which overlays have areas round the site (fetched once for the site): { theme: 1 there, 0 none, -1 not known }
      const povlStepper = fresh => {
        if (fresh) povlI = 0;
        const lbl = el('div', { class: 'psT' }), prev = el('button', { class: 'btn', type: 'button', text: '‹', title: 'The overlay before' }), next = el('button', { class: 'btn primary', type: 'button', text: '›', title: 'The next overlay' }), none = el('p', { class: 'psNone', hidden: '' });
        // a step with nothing round the site is skipped (the last, all of them together, always stays)
        const has = i => { const ks = POVL_STEPS[i][1]; if (ks === 'all' || !povlHave) return true; return ks.some(k => povlHave[k] !== 0); };
        const okI = () => POVL_STEPS.map((q, i) => i).filter(has);
        const show = go => { const L = okI(); if (!has(povlI)) povlI = L.find(i => i > povlI) != null ? L.find(i => i > povlI) : L[L.length - 1]; const at = L.indexOf(povlI), [nm, ks] = POVL_STEPS[povlI];
          lbl.innerHTML = '<small>Overlay ' + (at + 1) + ' of ' + L.length + '</small><b>' + escT(nm) + '</b>'; prev.disabled = at <= 0; next.disabled = at >= L.length - 1; if (go && window.__povlOnly) window.__povlOnly(ks);
          const gone = POVL_STEPS.filter((q, i) => !has(i)).map(q => q[0]); none.hidden = !gone.length; none.textContent = gone.length ? 'None round this site: ' + gone.join(', ') + '.' : ''; };
        prev.onclick = () => { const L = okI(), at = L.indexOf(povlI); if (at > 0) { povlI = L[at - 1]; show(true); } }; next.onclick = () => { const L = okI(), at = L.indexOf(povlI); if (at < L.length - 1) { povlI = L[at + 1]; show(true); } };
        show(false);
        const keys = [...new Set(POVL_STEPS.flatMap(q => Array.isArray(q[1]) ? q[1] : []))], site = window.__SPState && window.__SPState.rec;
        if (window.__povlHave && (!povlHave || povlHave._rec !== site)) { lbl.classList.add('busy'); window.__povlHave(keys).then(h => { lbl.classList.remove('busy'); if (!h) return; povlHave = Object.assign(h, { _rec: site }); const was = povlI; show(false); if (povlI !== was) show(true); }, () => lbl.classList.remove('busy')); }
        return el('div', { class: 'povlStepW' }, [el('div', { class: 'povlStep' }, [prev, lbl, next]), none]);
      };
      for (const g of GW) {
        if (paneEl[g.k]) { paneEl[g.k].p.classList.add('gwPane'); const b0 = paneEl[g.k].b; b0.title = g.n + ' – ' + g.tip; continue; }   // (Export: its own panel, as it was)
        const b = el('button', { class: 'ib', type: 'button', title: g.n + ' – ' + g.tip, 'aria-label': g.n, html: (I[g.ic] || I.steps) + '<span class="rl">' + escT(g.rl) + '</span>' }), pn = el('div', { class: 'wsPane gwPane', 'data-k': g.k });
        pBd.appendChild(pn); paneEl[g.k] = { b, p: pn, name: g.n }; b.onclick = () => openPane(cur === g.k && !panel.classList.contains('closed') ? null : g.k);
      }
      const head = (p2, t) => p2.appendChild(el('div', { class: 'wsSub gwSub', text: t }));
      // Import overlays: the overlays (add, show, set up) and the Import panel (a project, a proposed plan, a title block) – kept, not drawn again
      { const gi = paneEl.import.p; head(gi, 'Overlays'); for (const n of [...paneEl.overlays.p.childNodes]) gi.appendChild(n); }   // (no Import overlays step: the overlays added are listed and set up in the Import panel)
      // Adjust: the layout adjustments, then Surfaces; Settings: the sheet layout and title block go in with the rest
      paneEl.layout.name = 'Adjust';   // (Surfaces keeps a panel of its own on the bar)
      { const se = paneEl.settings.p; head(se, 'Sheet layout'); for (const n of [...paneEl.presets.p.childNodes]) se.appendChild(n);
        // (no presets, title block choices, overlay or infrastructure map buttons or locality plan in Groundwork's Settings: the plans are made in Generate plans; a title block of your own is in Import)
        const gone = x => { if (x) { x.hidden = true; x.style.setProperty('display', 'none', 'important'); } };
        for (const r of se.querySelectorAll('.prow')) { const l = r.querySelector('.plabel'); if (l && /^(Presets|Title block|Overlay maps|Infrastructure maps|Locality plan)$/.test(l.textContent.trim())) gone(r); }
        gone($('tbBox')); gone($('msPresetHint')); }
      // the rail: the steps, then (at the foot) Layers, Adjust, Sources, Settings, the manual and About
      rail.textContent = ''; for (const g of GW) rail.appendChild(paneEl[g.k].b); rail.appendChild(el('span', { class: 'wsRsp' }));
      for (const k of ['import', 'show', 'surfaces', 'layout']) if (paneEl[k]) rail.appendChild(paneEl[k].b); rail.appendChild(el('span', { class: 'wsRsep' }));   // (Import as it was, above Layers; Export is under Generate plans)
      { const gx = (t, d, fn) => { const b = el('button', { class: 'btn', type: 'button', text: t }); b.onclick = fn; return xrow(t, d, b); };   // Export: the site report, the project and Push to Sandpit with the rest
        for (const id of ['dlMaps', 'dlMapsLoc']) { const r = $(id) && $(id).closest('.wsXRow'); if (r) { r.hidden = true; r.style.setProperty('display', 'none', 'important'); } }   // (no infrastructure maps ZIP rows in Groundwork: the maps are sheets in Generate plans)
        const pr = expBox.querySelector('.wsXRow'); if (pr) { const h = pr.querySelector('.hint'); if (h) h.textContent = 'All the sheets together in one combined vector PDF (each layout sheet, then each detail plan), with named layers. For the sheet on screen alone, use Export sheet at the top.'; }
        expBox.append(gx('Full site report (PDF)', 'An A4 report of the site: its details, the locality plan, the services, a page for each planning overlay and flood study over the site, and the external catchments.', () => { if (window.__siteReport) window.__siteReport(); }),
          gx('Save project (.gwk)', 'Everything, to open again later.', () => { const b = $('saveSet'); if (b) b.click(); }),
          gx('Push to Sandpit ›', 'The concept design: earthworks, drainage, services and lots, in Sandpit.', () => wsApi.push && wsApi.push())); }
      for (const k of ['settings']) if (paneEl[k]) rail.appendChild(paneEl[k].b);   // (Sources, the manual and About: in the top menu)
      { const b = paneEl.layout.b, r = b.querySelector('.rl'); if (r) r.textContent = 'Adjust'; b.setAttribute('aria-label', 'Adjust'); b.title = 'Adjust – rotation, nudges, aerial and building adjustments, and the ground surfaces (contours, survey contours, DEM and TIN)'; }
      // a step's panel: its note, what it does (the same as the step it was), the Generate plans step with the downloads under it, and Back / Next along the bar
      let gwLast = null, gwSig = '';
      const renderGw = key => {
        const gi = GW.findIndex(x => x.k === key), g = GW[gi]; if (!g) return; const pn = paneEl[key].p;
        if (g.si != null) { restoreAll(); pn.textContent = ''; const bd = el('div', { class: 'stBd gwBd' }); pn.appendChild(bd);
          const S1 = STEPS[g.si]; bd.appendChild(el('p', { class: 'gwSubT', text: g.tip }));
          if (key === 'gpovl') bd.appendChild(povlStepper(gwLast !== key));   // one overlay at a time, starting with flooding
          try { S1.body(bd); } catch (e) { console.error(e); }
          if (g.si2 != null) { const S2 = STEPS[g.si2]; sub(bd, 'Download'); try { S2.body(bd); } catch (e) { console.error(e); } }
          if (key === 'gpovl') {   // Planning overlays: the notes go to the foot of the panel, under the overlays
            for (const h of bd.querySelectorAll('.povlCov')) { const c = el('p', { class: 'stD gwNote', text: h.textContent.trim() }); bd.appendChild(c); } }
          const L = S1.lay; if (gwLast !== key && L && !noplanNow() && window.__stepLayers) window.__stepLayers(L, g.n); }
        else { const old = pn.querySelector(':scope > .stNav'); if (old) old.remove();   // (a kept panel: only its Back / Next are drawn again)
          if (g.lay && gwLast !== key && !noplanNow() && window.__stepLayers) window.__stepLayers(g.lay, g.n); }   // (and only what it is about on the plan)
        gwLast = key; gwSig = (noplanNow() ? 'n' : 'p') + key;
        const nav = el('div', { class: 'stNav' }), back = el('button', { class: 'btn', type: 'button', text: '‹ ' + (gi ? GW[gi - 1].n : 'Back') }), last = gi === GW.length - 1, next = el('button', { class: 'btn primary', type: 'button', text: last ? 'Push to Sandpit ›' : GW[gi + 1].n + ' ›' });
        back.disabled = gi === 0; back.onclick = () => openPane(GW[gi - 1].k); next.onclick = () => { if (last) { if (wsApi.push) wsApi.push(); } else openPane(GW[gi + 1].k); }; nav.append(back, next); nav.classList.add('gwNav'); pn.insertBefore(nav, pn.firstChild);   // (Back and Next at the top of the panel)
      };
      renderSteps = () => { if (isGw(cur) && !panel.classList.contains('closed')) renderGw(cur); };
      window.__stepsRefresh = renderSteps;
      const ALIAS = { steps: 'gsite', site: 'gsite', overlays: 'import', sheets: 'gplans', presets: 'settings', drain: 'gdrain' };
      openPane = function (key) {
        if (key === 'props') { if (window.__propsFly) window.__propsFly(true); return; }
        if (key && ALIAS[key]) key = ALIAS[key]; restoreAll(); open0(key); if (isGw(key)) renderGw(key); if (key === 'das' && window.__daEnsure) window.__daEnsure();
        if ((key === 'das') !== !!window.__daOn) { window.__daOn = key === 'das'; if (window.__renderSoon) window.__renderSoon(); }   // (the development application markers: only on the plan while their panel is open)
      };
      window.__wsOpenPane = openPane;
      setInterval(() => { if (isGw(cur) && !panel.classList.contains('closed')) { const sg = (noplanNow() ? 'n' : 'p') + cur; if (sg !== gwSig) renderGw(cur); } }, 600);   // (a site found: the Site step shows its lots)
      // Properties: no panel on the bar – a right-click on something with properties opens them in a panel that slides over the left of the plan (the plan stays as it is); Esc or × hides it
      const fly = el('aside', { id: 'wsPropFly', 'aria-label': 'Properties' }), fhd = el('div', { class: 'pfHd' }, [el('b', { text: 'Properties' })]), fx = el('button', { class: 'ib', type: 'button', title: 'Hide the properties (Esc)', html: I.close || '×' });
      fhd.appendChild(fx); const fbd = el('div', { class: 'pfBd' }); fly.append(fhd, fbd); canvas.appendChild(fly); fbd.appendChild(propsBox);
      window.__propsFly = on => { fly.classList.toggle('open', !!on); };
      fx.onclick = () => window.__propsFly(false);
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && fly.classList.contains('open') && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) { e.preventDefault(); e.stopImmediatePropagation(); window.__propsFly(false); } }, true);
    }
    // each tool keeps to its own mode: Groundwork is Site investigation, Sandpit is Concept design
    const LOCK = SPA ? 'cd' : 'si'; let applied = null;
    function setMode() {
      const m = LOCK, inp = $('uiMode'); if (inp) inp.value = m; if (applied === m) return; applied = m;
      body.classList.toggle('modeSI', m === 'si'); body.classList.toggle('modeCD', m === 'cd');
      for (const p of pal) { const o = ORDER[m].indexOf(p.title); p.g.style.order = o < 0 ? 99 : o; }
      if (phone) { /* a phone: the drawer stays as it is */ } else if (m === 'si') { if (!panel.classList.contains('closed') || cur === 'site') openPane('steps'); } else { restoreAll(); if (cur === 'steps') openPane('site'); }
      fitSoon(); setTimeout(fitSoon, 80);
    }
    Object.assign(wsApi, { desc: DESC, setMode, mode: () => applied });
    // the top bar in Sandpit: the site it is working on (and the Groundwork file it came from)
    if (SPA) {
      const chip = el('button', { type: 'button', id: 'wsSiteChip', title: 'The site, and the Groundwork file it came from. Click for the Site panel.' }); chip.onclick = () => openPane('site'); top.insertBefore(chip, addrBox);
      const fill = () => { const st = window.__SPState || {}, rec = st.rec || (st.model && st.model.rec), f = st.fromGwk, ad = (rec && rec.address) || (f && f.address) || '';
        const h = '<span class="cIc">' + I.site + '</span><span class="cT"><b>' + escT(ad || 'No site yet') + '</b><small>' + escT(f && f.name ? 'from ' + f.name : ad ? 'concept design' : 'search an address, or open a .gwk or .spt') + (st.projName ? ' · ' + st.projName : '') + '</small></span>';
        if (chip.__h !== h) { chip.__h = h; chip.innerHTML = h; } };
      // the Site panel: where the site came from, and the ways to open another
      const card = el('div', { id: 'spSiteCard', class: 'card' }); paneEl.site.p.insertBefore(card, paneEl.site.p.firstChild);
      const fillCard = () => { const st = window.__SPState || {}, f = st.fromGwk, rec = st.rec || (st.model && st.model.rec), ad = (rec && rec.address) || (f && f.address) || '';
        const dt = f && f.saved ? new Date(f.saved) : null, when = dt && !isNaN(dt) ? dt.toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' }) : '';
        const h = '<div class="spHd"><span class="miMark">' + GW_MARK + '</span><b>' + (ad ? (f ? 'Site from Groundwork' : 'Site') : 'No site yet') + '</b></div>' + (ad ? '<p class="spAd">' + escT(ad) + '</p>' : '<p class="spD">Search for an address at the top, start from a survey plan, push a site from Groundwork, or open a Groundwork (.gwk) or Sandpit (.spt) project.</p>') +
          (f && f.name ? '<p class="spD">From <b>' + escT(f.name) + '</b>' + (when ? ', saved ' + escT(when) : '') + '.</p>' : '') + (st.projName ? '<p class="spD">Sandpit project: <b>' + escT(st.projName) + '</b></p>' : '');
        if (card.__h !== h) { card.__h = h; card.innerHTML = h; const r = el('div', { class: 'spBtns' }), o = el('button', { type: 'button', class: 'btn sm', text: 'Open a site or project…' }), g = el('button', { type: 'button', class: 'btn sm', text: 'Open Groundwork' });
          o.onclick = () => { const b = $('loadSet'); if (b) b.click(); }; g.onclick = () => window.open(urlOf('groundwork'), '_blank'); r.append(o, g); card.appendChild(r); } };
      window.__siteChip = () => { fill(); fillCard(); }; fill(); fillCard(); setInterval(() => { fill(); fillCard(); }, 800);
    }
    setMode();
    let hadPlan = !noplanNow();
    setInterval(() => {   // a site found (step 1 done); a project that was saved in the other mode stays in this tool's
      { const hp = !noplanNow(); if (hp && !hadPlan && applied === 'si') { const on = document.querySelector('#detTypes .preset.active'); if (on && on.closest('.cdOnly') && $('prExSite')) $('prExSite').click(); } hadPlan = hp; }   // a new site in Groundwork: drawn as the existing site plan
      { const inp = $('uiMode'); if (inp && inp.value !== LOCK) inp.value = LOCK; }
      if (applied === 'si' && cur === 'steps' && !panel.classList.contains('closed')) { const sig = STEPS.map((_, i) => doneOf(i) ? 1 : 0).join('') + (noplanNow() ? 'n' : 'p'); if (sig !== stepSig) renderSteps(); }   // (a site found: Find the property stays open, ticked – Next goes on to the existing services)
    }, 600);
  }
  // ---- finding your way round: a search for every tool, setting, panel and manual section (Ctrl+K), shortcut keys shown on the tools, tips that say what a tool does,
  //      a bar over the selected object with its main actions, the keyboard shortcuts sheet (?), and a start screen with the address search in the middle
  if (!phone) {
    const S0 = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    const escH = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const noplanNow = () => body.classList.contains('noplan');
    const dlgOpen = () => ['noteDlg', 'tbDlg', 'survDlg', 'askDlg', 'ifdDlg', 'pgDlg', 'locDlg', 'wsPushDlg'].some(id => $(id) && !$(id).hidden);
    const kbdH = k => String(k).split(/\+(?=.)/).map(x => /^[a-z]/.test(x) ? '<i>' + escH(x) + '</i>' : '<kbd>' + escH(x) + '</kbd>').join('');
    const isKey = k => /^(?:(?:Ctrl|Alt|Shift)\+)*(?:F\d{1,2}|Del(?:ete)?|Esc|Enter|[A-Z0-9?]|\+|−)$/.test(String(k));
    // shortcut keys: on the tools (a badge in the palette, and in their tips)
    const KEYS = { dEdit: 'V', dPoly: 'P', dLine: 'L', addText: 'T', dDim: 'D', dMeasure: 'M', dArrow: 'A', dRect: 'R', dCircle: 'C', addNote: 'Q', dSnap: 'F3', dDel: 'Del', dUndo2: 'Ctrl+Z', dRedo: 'Ctrl+Y' };
    for (const id in KEYS) if ($(id)) $(id).dataset.key = KEYS[id];
    vHand.dataset.key = 'H'; vFit.dataset.key = 'Ctrl+0'; vIn.dataset.key = 'Ctrl++'; vOut.dataset.key = 'Ctrl+−';
    for (const p of pal) if (p.g.classList.contains('lab')) for (const [b] of p.items) if (b && b.dataset.key && !b.querySelector('.tk')) b.appendChild(el('kbd', { class: 'tk', text: b.dataset.key }));

    // ---- tips: the name of the tool, its shortcut key and what it does, beside the button (the browser's own slow tooltip is kept out of the way while it shows)
    const tip = el('div', { id: 'wsTip', role: 'tooltip' }); tip.hidden = true; body.appendChild(tip);
    let tipT = 0, tipFor = null, tipAt = 0;
    const TIPSEL = '#wsTools .ib, #wsRail .ib, #wsZoomBox .ib, #wsMenu .ib, #wsTop .ib, #wsCmdBtn';
    const tipFill = b => {
      const full = S0(b.dataset.ttl != null ? b.dataset.ttl : b.getAttribute('title'));
      let name = S0((b.querySelector('.tl b') || {}).textContent) || S0(b.getAttribute('aria-label')), long = full.replace(/\s*\((?:shortcut:\s*)?(?:Ctrl|Alt|Shift|F\d)[^)]*\)/gi, '');
      const m = /^(.{2,70}?) – (.+)$/.exec(long); if (m && (!name || m[1].toLowerCase().startsWith(name.toLowerCase().slice(0, 4)))) { name = m[1]; long = m[2]; }
      if (!name) name = long.replace(/\s*[(:.].*$/, '');
      if (long.toLowerCase().startsWith(name.toLowerCase())) long = long.slice(name.length).replace(/^\s*[–—:\-,.]\s*/, '');
      const d = (wsApi.desc || {})[b.id] || '', key = b.dataset.key || '';
      let h = '<div class="tH"><b>' + escH(name) + '</b>' + (key ? '<span class="tK">' + kbdH(key) + '</span>' : '') + '</div>';
      if (d) h += '<div class="tD">' + escH(d) + '.</div>';
      if (long.length > 2 && long.toLowerCase().replace(/\W/g, '') !== d.toLowerCase().replace(/\W/g, '')) h += '<div class="tL">' + escH(long.charAt(0).toUpperCase() + long.slice(1)) + '</div>';
      if (b.disabled || (noplanNow() && b.closest('.needplan'))) h += '<div class="tX">' + (noplanNow() ? 'Find a site first: type an address and press Go.' : 'Not available right now.') + '</div>';
      tip.innerHTML = h;
    };
    const tipPlace = b => {
      const r = b.getBoundingClientRect(); tip.hidden = false; const w = tip.offsetWidth, h = tip.offsetHeight; let x, y;
      if (b.closest('#wsTools')) { x = r.left - w - 10; y = r.top + r.height / 2 - h / 2; }
      else if (b.closest('#wsRail')) { x = r.right + 10; y = r.top + r.height / 2 - h / 2; }
      else if (b.closest('#wsZoomBox')) { x = r.left + r.width / 2 - w / 2; y = r.top - h - 8; }
      else { x = r.left + r.width / 2 - w / 2; y = r.bottom + 8; }
      tip.style.left = Math.round(Math.max(6, Math.min(innerWidth - w - 6, x))) + 'px'; tip.style.top = Math.round(Math.max(6, Math.min(innerHeight - h - 6, y))) + 'px'; tipAt = performance.now();
    };
    const tipHide = () => { clearTimeout(tipT); if (!tip.hidden) tipAt = performance.now(); tip.hidden = true; if (tipFor && tipFor.dataset.ttl != null) { if (!tipFor.getAttribute('title')) tipFor.setAttribute('title', tipFor.dataset.ttl); delete tipFor.dataset.ttl; } tipFor = null; };
    document.addEventListener('pointerover', e => {
      const b = e.target.closest ? e.target.closest(TIPSEL) : null; if (b === tipFor) return; const quick = !tip.hidden || performance.now() - tipAt < 250; tipHide(); if (!b || e.pointerType === 'touch') return;
      tipFor = b; if (b.getAttribute('title')) { b.dataset.ttl = b.getAttribute('title'); b.removeAttribute('title'); }
      tipT = setTimeout(() => { if (tipFor !== b || !b.isConnected) return; tipFill(b); tipPlace(b); }, quick ? 60 : 420);
    });
    for (const ev of ['pointerdown', 'wheel', 'keydown']) document.addEventListener(ev, tipHide, true);
    window.addEventListener('blur', tipHide); tools.addEventListener('scroll', tipHide); rail.addEventListener('scroll', tipHide);

    // ---- the keyboard shortcuts sheet (? or Help → Keyboard shortcuts)
    const KS = [
      ['Tools', [['V', 'Edit objects: select, move and reshape'], ['P', 'Polyline'], ['L', 'Line'], ['A', 'Arrow'], ['R', 'Rectangle'], ['C', 'Circle'], ['D', 'Dimension'], ['T', 'Text box'], ['Q', 'Callout'], ['M', 'Measure'], ['F', 'Fillet a corner']]],
      ['While drawing', [['Enter', 'Finish a polyline or polygon (or double-click, or right-click)'], ['Backspace', 'Take back the last point'], ['Esc', 'Stop drawing'], ['Shift', 'Straight lines, 15° turns, square rectangles'], ['Alt', 'Place a point without snapping'], ['F3', 'Snap on or off']]],
      ['Editing', [['Del', 'Delete the selected drawing'], ['Ctrl+Z', 'Undo'], ['Ctrl+Y', 'Redo'], ['Ctrl+drag', 'Copy a drawing'], ['Shift+click', 'Add a corner on a side, or delete a corner'], ['Ctrl+V', 'Paste a picture as an overlay']]],
      ['View', [['H', 'Hand: drag to look around'], ['Space+drag', 'Look around with any tool'], ['wheel', 'Zoom in and out'], ['Ctrl++', 'Zoom in'], ['Ctrl+−', 'Zoom out'], ['Ctrl+0', 'Fit the whole sheet']]],
      ['Workspace', [['Ctrl+K', 'Search tools, settings and the manual'], ['?', 'This list'], ['Alt+1', 'Side panel and rail'], ['Alt+2', 'Tool palette'], ['Alt+3', 'Top toolbar'], ['Ctrl+Shift+0', 'Clean screen']]]
    ];
    const keysWrap = el('div', { id: 'wsKeys' }); keysWrap.hidden = true; body.appendChild(keysWrap);
    const keysOpen = () => !keysWrap.hidden, keysClose = () => { keysWrap.hidden = true; };
    const keysShow = () => { cmdClose(); tipHide(); if (wsApi.closeMenus) wsApi.closeMenus();
      keysWrap.innerHTML = '<div class="kBox" role="dialog" aria-label="Keyboard shortcuts"><div class="kHd"><b>Keyboard shortcuts</b><button type="button" class="kX" title="Close (Esc)">' + I.close + '</button></div><div class="kCols">' +
        KS.map(([hd, L]) => '<section><h5>' + escH(hd) + '</h5>' + L.map(([k, t]) => '<div class="kR"><span class="kK">' + kbdH(k) + '</span><span class="kT">' + escH(t) + '</span></div>').join('') + '</section>').join('') +
        '</div><div class="kFt">The keys are also on the tools in the palette and in their tips. ' + kbdH('Ctrl+K') + ' finds anything else.</div></div>';
      keysWrap.hidden = false; keysWrap.querySelector('.kX').onclick = keysClose; };
    keysWrap.addEventListener('pointerdown', e => { if (e.target === keysWrap) keysClose(); });
    wsApi.keys = keysShow;

    // ---- search: every command of the menus (tools, switches, lists, boxes to type in), the panels, the modes and the manual's sections
    const cmdWrap = el('div', { id: 'wsCmd' }); cmdWrap.hidden = true;
    const cmdIn = el('input', { type: 'text', placeholder: 'Search tools, settings, panels and the manual…', 'aria-label': 'Search tools and settings', autocomplete: 'off', spellcheck: 'false' });
    const cmdList = el('div', { class: 'cmdList', role: 'listbox' }), cmdFoot = el('div', { class: 'cmdFoot', html: '<span>' + kbdH('↑') + kbdH('↓') + ' to move</span><span>' + kbdH('Enter') + ' to run</span><span>' + kbdH('Esc') + ' to close</span><span class="cmdN"></span>' });
    cmdWrap.appendChild(el('div', { class: 'cmdBox', role: 'dialog', 'aria-label': 'Search tools and settings' }, [el('div', { class: 'cmdHd' }, [el('span', { class: 'cmdIc', html: I.search }), cmdIn, el('kbd', { text: 'Esc' })]), cmdList, cmdFoot]));
    body.appendChild(cmdWrap);
    let IDX = [], rows = [], sel = 0; const recent = [];
    const cmdOpen = () => !cmdWrap.hidden;
    const manualAt = n => { wsApi.showPane('manual'); const d = n.closest('details'); for (let x = d; x; x = x.parentElement && x.parentElement.closest('details')) x.open = true;
      setTimeout(() => { (n.tagName === 'SUMMARY' ? d : n).scrollIntoView({ block: 'start' }); n.classList.add('wsFlash'); setTimeout(() => n.classList.remove('wsFlash'), 1600); }, 40); };
    const buildIdx = () => {
      const out = [], seen = new Set();
      const add = c => { if (!c.label) return; const id = (c.label + '|' + c.path.join('›')).toLowerCase(), same = (c.label + '|' + c.path.slice(1).join('›')).toLowerCase(); if (seen.has(id) || (c.path.length > 2 && seen.has(same))) return; seen.add(id); seen.add(same); c.id = id; c.lc = c.label.toLowerCase(); c.pc = c.path.join(' ').toLowerCase(); out.push(c); };
      const walk = (items, path, depth) => { let head = '';
        for (const it of items || []) {
          if (!it) continue; if (it.sep) { head = ''; continue; } if (it.head) { head = S0(it.head); continue; }
          const lab = S0(it.label); if (!lab || /^\(.*\)$/.test(lab)) continue;
          if (it.sub) { if (depth < 3 && !/^(open panel|keyboard shortcuts)$/i.test(lab)) { let s2 = []; try { s2 = it.sub(); } catch (_) { /* ignore */ } walk(s2, path.concat(head && head !== lab ? [head, lab] : [lab]), depth + 1); } continue; }
          if (!it.act || /^(open the .* panel|show in the .* panel)$/i.test(lab)) continue;
          add({ label: lab, path: path.concat(head ? [head] : []), key: it.key || '', icon: it.icon || '', disabled: !!it.disabled, checked: it.checked, radio: !!it.radio, act: it.act });
        } };
      for (const [name, fn] of wsApi.menus || []) { let items = []; try { items = fn(); } catch (_) { /* ignore */ } walk(items, [name], 0); }
      for (const k in paneEl) { const b = paneEl[k].b; if (k === 'view' || !b.isConnected || getComputedStyle(b).display === 'none') continue; add({ label: paneEl[k].name + ' panel', path: ['Panels'], icon: I[k], act: () => k === 'manual' ? b.click() : wsApi.showPane(k) }); }
      if (!SPA) add({ label: 'Search for an address', path: ['Site'], icon: I.search, act: () => { const a = $('addr'); if (a) { a.focus(); a.select(); } } });
      add({ label: 'Keyboard shortcuts', path: ['Help'], key: '?', act: keysShow });
      if (!SPA) for (const p of pal) for (const [b, k, l] of p.items) {   // Sandpit's tools too, so a search for one says where it is: running it is Push to Sandpit
        if (!b || !(b.classList.contains('cdOnly') || b.closest('.cdOnly')) || b.classList.contains('wsSwBtn')) continue;
        add({ label: String(l).replace(/\s*\(.*$/, '').replace(/\s+[–-]\s.*$/, ''), path: ['In Sandpit', p.title], icon: I[k] || '', key: 'Push to Sandpit', sandpit: 1, disabled: noplanNow(), act: () => wsApi.push && wsApi.push() }); }
      const mb = $('manualBox');
      if (mb) { for (const sm of mb.querySelectorAll('details > summary')) { const sec = S0(sm.textContent).replace(/^\d+[a-z]?\.\s*/, ''); add({ label: sec, path: ['User manual'], icon: I.manual, manual: 1, act: () => manualAt(sm) });
        for (const li of sm.parentElement.querySelectorAll(':scope > ul > li')) { const b0 = li.firstElementChild; if (!b0 || b0.tagName !== 'B' || li.firstChild !== b0) continue; const t = S0(b0.textContent).replace(/[:.]$/, ''); if (t.length > 1 && t.length < 60) add({ label: t, path: ['User manual', sec], icon: I.manual, manual: 2, act: () => manualAt(li) }); } } }
      return out;
    };
    const score = (c, words, q) => {
      let s = 0;
      for (const w0 of words) {
        let w = w0, i = c.lc.indexOf(w); if (i < 0 && w.length > 3 && w.endsWith('s')) { w = w.slice(0, -1); i = c.lc.indexOf(w); }
        if (i === 0) s += 12; else if (i > 0) s += /[\s(\/–-]/.test(c.lc[i - 1]) ? 8 : 3;
        else { if (c.pc.indexOf(w) < 0) return -1; s += 2; }
      }
      if (c.lc === q) s += 25; else if (c.lc.startsWith(q)) s += 10;
      return s - c.lc.length / 80 - (c.sandpit ? 3 : 0) - (c.disabled ? 4 : 0) - (c.manual ? 2 + c.manual : 0) + (c.path[0] === 'Panels' ? 1 : 0) + (recent.includes(c.id) ? 3 : 0);
    };
    const hiL = (t, words) => { const lc = t.toLowerCase(), m = new Array(t.length).fill(false); for (const w of words) { const i = lc.indexOf(w); if (w && i >= 0) for (let k = i; k < i + w.length; k++) m[k] = true; }
      let h = '', on = false; for (let k = 0; k < t.length; k++) { if (m[k] !== on) { h += m[k] ? '<mark>' : '</mark>'; on = m[k]; } h += escH(t[k]); } return h + (on ? '</mark>' : ''); };
    const mark = () => { const R = cmdList.querySelectorAll('.cmdR'); R.forEach((r, i) => r.classList.toggle('on', i === sel)); if (R[sel]) R[sel].scrollIntoView({ block: 'nearest' }); };
    const renderCmd = () => {
      const q = S0(cmdIn.value).toLowerCase(), words = q.split(' ').filter(Boolean); let res;
      if (!q) { const rc = recent.map(id => IDX.find(c => c.id === id)).filter(Boolean); res = rc.map(c => Object.assign({}, c, { rec: true })).concat(IDX.filter(c => !c.manual && !rc.includes(c))); }
      else res = IDX.map(c => [c, score(c, words, q)]).filter(x => x[1] >= 0).sort((a, b) => b[1] - a[1]).map(x => x[0]);
      const n = res.length; rows = res.slice(0, 90); sel = Math.max(0, Math.min(sel, rows.length - 1)); cmdList.textContent = '';
      if (!rows.length) cmdList.appendChild(el('div', { class: 'cmdNone', text: 'Nothing found for “' + S0(cmdIn.value) + '”. Try another word – or the user manual (Help menu).' }));
      let lastG = null;
      rows.forEach((c, i) => {
        const g = q ? null : c.rec ? 'Recent' : c.path[0]; if (g && g !== lastG) { cmdList.appendChild(el('div', { class: 'cmdG', text: g })); lastG = g; }
        const k = c.key ? (isKey(c.key) ? '<span class="ck">' + kbdH(c.key) + '</span>' : '<span class="cv">' + escH(c.key) + '</span>') : '';
        const r = el('div', { class: 'cmdR' + (i === sel ? ' on' : '') + (c.disabled ? ' dis' : ''), role: 'option', html: '<span class="ci">' + (c.icon || '') + '</span><span class="cl"><b>' + hiL(c.label, words) + '</b><small>' + escH(c.path.join(' › ')) + '</small></span>' + (c.checked === true ? '<span class="cc">' + (c.radio ? '●' : '✓') + '</span>' : '') + k });
        r.addEventListener('pointermove', () => { if (sel !== i) { sel = i; mark(); } }); r.addEventListener('click', () => run(i)); cmdList.appendChild(r);
      });
      cmdFoot.querySelector('.cmdN').textContent = q ? n + (n === 1 ? ' match' : ' matches') : IDX.length + ' commands';
    };
    const run = i => { const c = rows[i]; if (!c) return;
      if (c.disabled) { cmdFoot.querySelector('.cmdN').textContent = noplanNow() ? 'Find a site first (type an address and press Go).' : 'Not available right now.'; return; }
      cmdClose(); const j = recent.indexOf(c.id); if (j >= 0) recent.splice(j, 1); recent.unshift(c.id); if (recent.length > 6) recent.length = 6;
      setTimeout(() => { try { c.act(); } catch (err) { console.error(err); } }, 0); };
    cmdIn.addEventListener('input', () => { sel = 0; renderCmd(); });
    cmdIn.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(rows.length - 1, sel + 1); mark(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); mark(); }
      else if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); sel = Math.max(0, Math.min(rows.length - 1, sel + (e.key === 'PageDown' ? 8 : -8))); mark(); }
      else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
      else if (e.key === 'Escape') { e.preventDefault(); cmdClose(); }
      e.stopPropagation();
    });
    function cmdShow() { tipHide(); keysClose(); if (wsApi.closeMenus) wsApi.closeMenus(); IDX = buildIdx(); cmdIn.value = ''; sel = 0; cmdWrap.hidden = false; renderCmd(); cmdIn.focus(); }
    function cmdClose() { if (cmdWrap.hidden) return; cmdWrap.hidden = true; cmdIn.blur(); }
    cmdWrap.addEventListener('pointerdown', e => { if (e.target === cmdWrap) cmdClose(); });
    wsApi.cmd = cmdShow;
    // the keys: Ctrl+K (or Ctrl+/) searches; ? shows the shortcuts; V edits objects; H is the hand
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.code === 'KeyK' || e.key === '/')) { if (dlgOpen()) return; e.preventDefault(); e.stopImmediatePropagation(); if (cmdOpen()) cmdClose(); else cmdShow(); return; }
      if (keysOpen()) { if (e.key === 'Escape' || e.key === '?') { e.preventDefault(); e.stopImmediatePropagation(); keysClose(); } return; }
      if (cmdOpen() || typing(e.target) || dlgOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '?') { e.preventDefault(); keysShow(); return; }
      if (noplanNow()) return;
      const k = e.key.toLowerCase();
      if (k === 'v') { const b = $('dEdit'); if (b && !b.disabled) { e.preventDefault(); if (!b.classList.contains('on')) b.click(); } }
      else if (k === 'h' && !e.repeat) { e.preventDefault(); setHand(!hand); }
    }, true);

    // ---- the selection bar: over the selected drawing, callout or text box – what it is, its Properties, its main actions, everything on its right-click menu (⋯) and Delete
    const sbar = el('div', { id: 'wsSelBar', role: 'toolbar', 'aria-label': 'Selected object' }); sbar.hidden = true; canvas.appendChild(sbar);
    const KIND = s => s.pad ? 'Earthworks pad' : s.wall ? 'Retaining wall' : s.fl ? 'Feature line' : s.dpave ? 'Design pavement' : s.cat ? (s.name || 'Catchment') : s.imp ? 'Pavement area' : s.struct ? 'Roof area' : s.usvc ? 'Existing service' : s.psvc ? 'New service' : s.plb ? 'Proposed lot boundary' :
      ({ line: 'Line', arrow: 'Arrow', arc: 'Arc', poly: 'Polyline', dim: 'Dimension', rect: 'Rectangle', circle: 'Circle', polygon: 'Polygon', measure: 'Measurement' })[s.type] || 'Drawing';
    const sbIc = { props: I.props, dup: S('<rect x="8" y="8" width="12" height="12" rx="1.5"/><path d="M16 8V5.5A1.5 1.5 0 0014.5 4h-9A1.5 1.5 0 004 5.5v9A1.5 1.5 0 005.5 16H8"/>'), more: S('<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>'),
      del: I.del, level: S('<path d="M3 15h18"/><path d="M12 4v8M9 9l3 3 3-3"/><path d="M5 19h14" stroke-dasharray="2 2"/>'), bat: S('<path d="M3 18h5l8-8h5"/><path d="M8 18l8-8" stroke-dasharray="2 1.5"/>'), text: I.text, fi: I.pave };
    const sbBtn = (ic, txt, title, fn, cls) => { const b = el('button', { type: 'button', class: 'sbB' + (cls ? ' ' + cls : ''), title, html: (sbIc[ic] || '') + (txt ? '<span>' + escH(txt) + '</span>' : '') }); b.onclick = e => { e.stopPropagation(); fn(b); }; return b; };
    const cmAt = (t, b, pick) => {   // the object's own right-click menu: shown under the ⋯ button, or one item of it run
      t = sbar.__t || t; let els = (t.els || []).filter(e => e.isConnected); if (!els.length) els = [...t.root.querySelectorAll(t.q)]; if (!els.length) return false;   // (the plan is drawn again after every change: the latest elements)
      const tg = els[0], r = tg.getBoundingClientRect(); tg.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 2 }));
      const cm = $('ctxMenu'); if (!cm || cm.hidden) return false;
      if (pick) { const it = [...cm.querySelectorAll('.cmItem')].find(x => !x.disabled && pick.test(S0(x.firstChild && x.firstChild.textContent))); if (it) it.click(); else { cm.hidden = true; cm.innerHTML = ''; } return !!it; }
      const br = b.getBoundingClientRect(), bar = sbar.getBoundingClientRect(), w = cm.offsetWidth, h = cm.offsetHeight; let x = br.left, y;   // under the button, or over it, or beside the bar when it is too long for either
      if (br.bottom + 6 + h <= innerHeight - 4) y = br.bottom + 6; else if (br.top - 6 - h >= 4) y = br.top - 6 - h; else { x = bar.right + 8 + w <= innerWidth - 4 ? bar.right + 8 : bar.left - 8 - w; y = Math.max(4, Math.min(innerHeight - h - 4, br.top - h / 2)); }
      cm.style.left = Math.round(Math.max(4, Math.min(x, innerWidth - w - 4))) + 'px'; cm.style.top = Math.round(y) + 'px'; return true;
    };
    const sbTarget = () => {
      const st = window.__SPState; if (!st || !st.model || noplanNow() || st.sheet > 0 || st.busy || (st.tool && !/^edit/.test(st.tool))) return null;
      const plan2 = $('plan');
      if (st.sel != null && !String(st.sel).startsWith('hose:')) { const s = (st.shapes || []).find(x => String(x.id) === String(st.sel)); if (!s) return null; return { s, key: 's' + s.id + '|' + KIND(s), q: '.shph[data-sid="' + CSS.escape(String(s.id)) + '"]', root: plan2 }; }
      if (st.selNote != null) { const u = (st.userNotes || []).find(x => String(x.id) === String(st.selNote)); if (!u) return null; return { u, key: 'n' + u.id + (u.tb ? 't' : 'c'), q: '.cn[data-uid="' + CSS.escape(String(u.id)) + '"]', root: plan2 }; }
      return null;
    };
    const sbBuild = t => {
      sbar.textContent = ''; const s = t.s, u = t.u, st = window.__SPState;
      sbar.appendChild(el('span', { class: 'sbK', html: '<i class="sbD"></i>' + escH(s ? KIND(s) : u.tb ? 'Text box' : 'Callout') }));
      sbar.appendChild(sbBtn('props', 'Properties', 'Open its Properties in the side panel', () => wsApi.showPane && wsApi.showPane('props')));
      if (s && s.pad && window.__padActs) { const A = window.__padActs(s.id, -1), f = re => (A.find(it => it && it.label && re.test(it.label)) || {}).fn;
        const lv = f(/one level/i), bt = f(/batter/i); if (lv) sbar.appendChild(sbBtn('level', 'Level…', 'Set one level for the whole pad', lv)); if (bt) sbar.appendChild(sbBtn('bat', 'Batter…', 'The batter slope: 1 vertical in N horizontal, or an angle', bt)); }
      if (s && s.cat && window.__askFi) sbar.appendChild(sbBtn('fi', 'FI…', 'How much of this catchment is hard surface (the fraction impervious)', () => window.__askFi([s])));
      if (u) sbar.appendChild(sbBtn('text', 'Edit text…', 'Change the wording', () => cmAt(t, null, /^Edit text/)));
      if (!(s && (s.cat && s.auto))) sbar.appendChild(sbBtn('dup', '', 'Duplicate', () => cmAt(t, null, /^Duplicate/)));
      sbar.appendChild(sbBtn('more', '', 'More: everything on its right-click menu', b => cmAt(t, b)));
      sbar.appendChild(el('span', { class: 'sbSep' }));
      sbar.appendChild(sbBtn('del', '', 'Delete (Del)', () => { if (s) { const d = $('dDel'); if (d && !d.disabled) d.click(); } else cmAt(t, null, /^Delete$/); }, 'del'));
      void st;
    };
    let sbKey = '', sbEls = [], sbLast = 0;
    const sbTick = now => {   // the bar has a fixed place, at the top of the drawing area (in place of the mode banner while something is selected), so it never covers the object or its batters
      requestAnimationFrame(sbTick); if (now - sbLast < 60) return; sbLast = now;
      const t = window.__wsNoSelBar ? null : sbTarget(); if (!t) sbKey = '';
      if (t && t.key !== sbKey) { sbKey = t.key; sbBuild(t); sbEls = []; }
      if (t && (!sbEls.length || !sbEls[0].isConnected)) sbEls = [...t.root.querySelectorAll(t.q)];
      const on = !!(t && sbEls.length); if (t) { t.els = sbEls; sbar.__t = t; }
      if (sbar.hidden === on) { sbar.hidden = !on; body.classList.toggle('wsSel', on); if (on) { sbar.classList.remove('in'); void sbar.offsetWidth; sbar.classList.add('in'); } }
    };
    requestAnimationFrame(sbTick);
    for (const sb2 of ['pointerdown', 'contextmenu', 'dblclick', 'wheel']) sbar.addEventListener(sb2, e => e.stopPropagation());

    // ---- the start screen: with no site yet, the address search sits in the middle of the drawing area (it goes back to the top bar once a site is drawn)
    const heroSearch = el('div', { class: 'hSearch' });
    const hBtn = (ic, t, fn, k) => { const b = el('button', { type: 'button', class: 'hBtn', html: (I[ic] || '') + '<span>' + escH(t) + '</span>' + (k ? kbdH(k) : '') }); b.onclick = fn; return b; };
    const step = (n, t, d) => el('li', {}, [el('span', { class: 'hN', text: String(n) }), el('span', { class: 'hT' }, [el('b', { text: t }), el('small', { text: d })])]);
    const openFile = () => { const b = $('loadSet'); if (b) b.click(); };
    const heroRecv = el('div', { class: 'hRecv', hidden: '' }, [el('span', { class: 'hSpin' }), el('span', { text: 'Receiving the site from Groundwork…' })]);
    const svIn = el('input', { type: 'file', accept: '.dxf,.dwg,.pdf,.png,.jpg,.jpeg', hidden: '' }); body.appendChild(svIn);
    svIn.onchange = () => { const f = svIn.files && svIn.files[0]; svIn.value = ''; if (f && window.__surveyStart) window.__surveyStart(f); };
    const pickSurvey = () => svIn.click();
    const hero = el('div', { id: 'wsHero' }, [el('div', { class: 'hCard' }, SPA ? [
      el('div', { class: 'hTop' }, [el('span', { class: 'hMark', html: SP_MARK }), el('div', {}, [el('h1', { text: 'Start with an address' }), el('p', { class: 'hLead', text: 'Type a Queensland street address, or a lot on plan such as 103SP283372. Sandpit finds the lot, the contours, the services and the aerial and opens a base plan in model space, ready for the concept design – earthworks, drainage, services and lots. Or bring in a site investigated in Groundwork, or a survey plan.' })])]),
      heroRecv, heroSearch,
      el('div', { class: 'hOpen' }, [(() => { const b = el('button', { type: 'button', class: 'hPrimary', html: I.open + '<span><b>Open a Groundwork or Sandpit project…</b><small>A site investigated in Groundwork (.gwk), or a Sandpit project (.spt)</small></span>' }); b.onclick = openFile; return b; })(),
        (() => { const b = el('button', { type: 'button', class: 'hPrimary', html: I.proposed + '<span><b>Start from a survey plan…</b><small>A DXF or DWG in MGA finds its own site; a PDF or picture is laid over the site you search</small></span>' }); b.onclick = pickSurvey; return b; })()]),
      el('div', { class: 'hActs' }, [hBtn('', 'Go to Groundwork', () => window.open(urlOf('groundwork'), '_blank')), hBtn('manual', 'User manual', () => paneEl.manual.b.click()), hBtn('search', 'Find a tool or setting', () => cmdShow(), 'Ctrl+K')]),
      el('ol', { class: 'hSteps' }, [step(1, 'Find the site', 'An address, a Groundwork project or a survey: the base plan opens in model space'), step(2, 'Concept design', 'Earthworks, drainage, services and lots, drawn in model space'), step(3, 'Sheets and export', 'Pick the plans you want as sheets (Sheet layout or + at the bottom), save the .spt, export PDF or DXF')])
    ] : [
      el('div', { class: 'hTop' }, [el('span', { class: 'hMark', html: GW_MARK }), el('div', {}, [el('h1', { text: 'Start with an address' }), el('p', { class: 'hLead', text: 'Type a Queensland street address, or a lot on plan such as 103SP283372. Groundwork finds the lot, the contours, the services and the aerial, and opens the site in model space to investigate. When the site is done, generate the plans you want.' })])]),
      heroRecv, heroSearch,
      el('div', { class: 'hActs' }, [hBtn('open', 'Open a Groundwork project (.gwk)', openFile)]),
      el('ol', { class: 'hSteps' }, [step(1, 'Find the site', 'The lot and its neighbours, contours, services and the aerial, in model space'), step(2, 'Investigate', 'Overlays, flood studies, services, levels and drainage: the site as it is'), step(3, 'Generate plans', 'Tick the plans you want as sheets, or make the full site report')])])]);
    if (SPA) { const g = hero.querySelector('.hActs .hBtn'); if (g) g.insertAdjacentHTML('afterbegin', '<span class="miMark">' + GW_MARK + '</span>'); }
    // the start map behind the card: a live street map of Brisbane to pan, zoom and pick a lot on (the card stays as it was if the map can't load)
    const smBox = el('div', { id: 'wsStartMap' }); hero.insertBefore(smBox, hero.firstChild);
    hero.querySelector('.hCard').insertAdjacentHTML('beforeend', '<p class="hMapTip">Or move about the map: zoom in until the lot boundaries show, then click a lot to open it.</p>');
    heroSearch.insertAdjacentHTML('beforebegin', '<p class="hFindTip">Find the site on the map (zoom in and click its lot), or type an address below to be taken straight there.</p>');   // (shown over the start map, just above its search box)
    const smSync = np => { const M = window.__startMap; if (!M) return; if (np && !hero.classList.contains('hMapTry')) { hero.classList.add('hMapTry', 'hMap'); body.classList.add('smOn'); smPh(true); M.open(smBox, () => { hero.classList.add('hMapOk'); }, () => { hero.classList.remove('hMap', 'hMapOk'); body.classList.remove('smOn'); smPh(false); }); }
      else if (!np && hero.classList.contains('hMapTry')) { hero.classList.remove('hMapTry', 'hMap', 'hMapOk'); body.classList.remove('smOn'); smPh(false); if (!(M.adopt && M.adopt())) M.close(); } };   // (a site opened: the map stays, as the aerial under model space)
    let smPh0 = null; const smPh = on => { const a = $('addr'); if (!a) return; if (on) { if (smPh0 == null) smPh0 = a.placeholder; a.placeholder = 'Enter the address'; } else if (smPh0 != null) { a.placeholder = smPh0; smPh0 = null; } };   // (the map's search box: just 'Enter the address')
    canvas.appendChild(hero);
    const syncHero = () => { const np = noplanNow(); smSync(np); if (hero.hidden === !np && (np ? addrBox.parentNode === heroSearch : addrBox.parentNode !== heroSearch)) return; hero.hidden = !np;
      if (np && addrBox.parentNode !== heroSearch) heroSearch.appendChild(addrBox); else if (!np && addrBox.parentNode === heroSearch) { if (SPA && window.__spAddrSlot && !body.classList.contains('wsPhone')) window.__spAddrSlot.appendChild(addrBox); else top.insertBefore(addrBox, gProj); } };   // (Sandpit: the search goes into the ribbon's Site tab)
    new MutationObserver(syncHero).observe(body, { attributes: true, attributeFilter: ['class'] }); syncHero();
    if (!SPA && !phone) {   // Groundwork: no side panel on the opening screen (just the map and its search); the Site step opens once a site is found, unless a panel was opened meanwhile
      let shut = false; setTimeout(() => { if (noplanNow()) { openPane(null); shut = true; } }, 0);
      new MutationObserver(() => { if (shut && !noplanNow()) { shut = false; if (panel.classList.contains('closed')) openPane('steps'); } }).observe(body, { attributes: true, attributeFilter: ['class'] });
    }
    // the status bar: the whole message on hover (long ones are cut short to fit)
    { const st = $('status'); if (st) { const f = () => { const t = S0(st.textContent); if (st.title !== t) st.title = t; }; new MutationObserver(f).observe(st, { childList: true, characterData: true, subtree: true }); f(); } }

    // ---- the two tools hand a project back and forth: Push to Sandpit (in Groundwork) and Push to Groundwork (in Sandpit) ask for this tool's project to be saved first (.gwk / .spt),
    //      then open the other tool in a new tab and hand it the project (in Groundwork the Sandpit work is shown read only)
    const originOf = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.origin : '*'; } catch (_) { return '*'; } };   // (a page opened from a file has no origin to name)
    const OTHER = SPA ? 'groundwork' : 'sandpit', OTHN = SPA ? 'Groundwork' : 'Sandpit', OTH_MARK = SPA ? GW_MARK : SP_MARK;
    {
      const dlg = el('div', { id: 'wsPushDlg' }); dlg.hidden = true; body.appendChild(dlg);
      const close = () => { dlg.hidden = true; };
      let note = null, acts = null, live = null;
      const say = (t, cls) => { note.className = 'pdNote' + (cls ? ' ' + cls : ''); note.innerHTML = t; };
      // ---- once the other tool has the project, this window is an old copy: the screen says so (and the tab's title), so nothing more is done here and lost
      const mv = el('div', { id: 'wsMoved' }); mv.hidden = true; body.appendChild(mv);
      const stale = el('div', { id: 'wsStale', role: 'alert' }); stale.hidden = true; canvas.appendChild(stale);
      const closeTab = (note, btn) => { try { window.close(); } catch (_) { /* ignore */ } try { if (!window.closed) window.open('', '_self').close(); } catch (_) { /* ignore */ }
        setTimeout(() => { if (window.closed) return; const t = 'This browser won\'t let the page close its own tab (only one it opened itself): press Ctrl+W, or the × on the tab.'; if (note) { note.textContent = t; note.hidden = false; }
          if (btn) { btn.textContent = 'Press Ctrl+W to close'; btn.disabled = true; } }, 400); };   // (browsers only let a page close a tab that a script opened)
      const moved = (saved, name) => {
        const t0 = new Date().toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
        if (!/^Moved to /.test(document.title)) document.title = 'Moved to ' + OTHN + ' – ' + document.title;
        body.classList.add('wsMoved'); if ($('status')) $('status').textContent = 'Pushed to ' + OTHN + ' at ' + t0 + ': carry on there. This window is an old copy.';
        if (window.__setTool) window.__setTool(null); tipHide(); cmdClose(); keysClose(); if (wsApi.closeMenus) wsApi.closeMenus(); if (window.__roHide) window.__roHide();
        mv.innerHTML = '<div class="mvBox" role="alertdialog" aria-modal="true" aria-labelledby="mvH"><div class="mvMarks"><span class="mvM mvFrom">' + (SPA ? SP_MARK : GW_MARK) + '</span><span class="mvArrow">→</span><span class="mvM">' + OTH_MARK + '</span></div>' +
          '<h2 id="mvH">This project is now in ' + OTHN + '</h2>' +
          '<p class="mvLead">It was pushed to ' + OTHN + ' at ' + escH(t0) + ', in another tab. Carry on working there.</p>' +
          '<div class="mvWarn"><b>Don\'t keep working in this window.</b> Anything you change here won\'t go to ' + OTHN + ', and will be lost when this tab is closed.</div>' +
          '<p class="mvD">' + (saved ? 'This ' + APPN + ' version is saved as <b>' + escH(saved) + '</b>.' : 'This ' + APPN + ' version was not saved – the project is safe in ' + OTHN + ': save it there.') + '</p>' +
          '<div class="mvActs"><button type="button" class="btn primary mvClose">Close this tab</button><button type="button" class="btn mvKeep">Keep this window open</button></div><p class="mvNote"></p></div>';
        const note = mv.querySelector('.mvNote');
        mv.querySelector('.mvClose').onclick = e => closeTab(note, e.currentTarget);
        mv.querySelector('.mvKeep').onclick = () => {   // left open (to look at, or print from): a bar across the top keeps saying it is an old copy
          mv.hidden = true; body.classList.add('wsStaleOn');
          stale.innerHTML = '<span class="stIc">!</span><span class="stT"><b>Old copy.</b> This project was pushed to ' + OTHN + ' at ' + escH(t0) + '. Changes made here won\'t reach it and will be lost.</span>';
          const c = el('button', { type: 'button', class: 'btn', text: 'Close this tab' }); c.onclick = () => closeTab(stale.querySelector('.stT'), c); stale.appendChild(c); stale.hidden = false; };
        mv.hidden = false; mv.querySelector('.mvClose').focus();
      };
      document.addEventListener('keydown', e => { if (mv.hidden) return; e.stopImmediatePropagation(); if (!(mv.contains(e.target) && ['Tab', 'Enter', ' '].includes(e.key))) e.preventDefault(); }, true);   // (no key reaches the plan behind the message: only Tab, Enter and Space, for its buttons)
      const send = saved => {   // open the other tool and give it the project (as text: exactly what goes in the file)
        const d = window.__projectData ? window.__projectData() : null; if (!d) return;
        const name = saved || (window.__projectName ? window.__projectName() : 'site'), url = urlOf(OTHER), org = originOf(url);
        let w = null; try { w = window.open(url + '#from=' + APP, '_blank'); } catch (_) { w = null; }
        const by = '<br>You can also open ' + OTHN + ' yourself (<a href="' + escH(url) + '" target="_blank" rel="opener">' + escH(url.replace(/^file:\/\/\/?/, '')) + '</a>) and open ' + escH(name) + ' there.';
        if (!w) { say('The browser stopped the new tab opening (allow pop-ups for this page and push again).' + by, 'err'); return; }
        acts.hidden = true; say('<span class="hSpin"></span> Opening ' + OTHN + ' in a new tab and sending the project…');
        if (live) live.stop(); let ok = false;
        const onMsg = e => { if (e.source !== w || !e.data) return;
          if (e.data.gw === 'ready' && !ok) { try { w.postMessage({ gw: 'site', from: APP, name, text: JSON.stringify(d) }, org); } catch (err) { console.warn(err); } }
          else if (e.data.gw === 'got') { ok = true; stop(); close(); moved(saved, name); } };
        const timer = setTimeout(() => { if (ok) return; stop(); acts.hidden = false; say(OTHN + ' did not answer.' + (location.protocol === 'file:' ? ' On this computer ' + OTHN + ' needs to be in the same folder as ' + APPN + ', with the matching name (' + OTHN + '_….html beside ' + APPN + '_….html).' : '') + by, 'err'); }, 25000);
        const stop = () => { clearTimeout(timer); window.removeEventListener('message', onMsg); live = null; };
        live = { stop }; window.addEventListener('message', onMsg);
      };
      window.__wsPush = () => { if (wsApi.push) wsApi.push(); };
      wsApi.push = () => {
        if (noplanNow()) { if ($('status')) $('status').textContent = SPA ? 'Open a site first (from Groundwork, or its .gwk).' : 'Find a site first: type an address and press Go.'; return; }
        tipHide(); cmdClose(); keysClose(); if (wsApi.closeMenus) wsApi.closeMenus(); if (live) live.stop(); if (window.__roHide) window.__roHide();
        const name = window.__projectName ? window.__projectName() : 'site', st = window.__SPState || {}, ad = (st.rec && st.rec.address) || '', sp = window.__spWork ? window.__spWork().n : 0;
        const txt = SPA ? 'Groundwork opens in a new tab with this project, so you can change the site data the design is based on – services, levels, surveys, overlays, existing and external catchments. The concept work goes too, shown read only. When you are done, push it back to Sandpit to carry on the design.'
          : sp ? 'Sandpit opens in a new tab with this project – the site as it is now, and the concept work already in it – to carry on the design.' : 'Sandpit opens in a new tab with this site – the lot, levels, services, overlays, drainage and your markups – ready for the concept design. The investigation stays here in Groundwork.';
        dlg.innerHTML = '<div class="pdBox" role="dialog" aria-label="Push to ' + OTHN + '"><div class="pdHd"><span class="pdMark">' + OTH_MARK + '</span><div><b>Push to ' + OTHN + '</b><small>' + escH(ad || 'This site') + '</small></div><button type="button" class="kX" title="Cancel (Esc)">' + I.close + '</button></div>' +
          '<p class="pdT">' + escH(txt) + '</p>' +
          '<div class="pdSave"><span class="pdN">1</span><div><b>Save the ' + APPN + ' project first</b><small>So the ' + (SPA ? 'concept design' : 'site investigation') + ' is kept as it is now: ' + escH(name) + '</small></div></div>' +
          '<div class="pdActs"><button type="button" class="btn primary pdGo">Save and push to ' + OTHN + ' ›</button><button type="button" class="btn pdSkip">Push without saving</button><button type="button" class="btn pdNo">Cancel</button></div><div class="pdNote"></div></div>';
        note = dlg.querySelector('.pdNote'); acts = dlg.querySelector('.pdActs');
        dlg.querySelector('.kX').onclick = close; dlg.querySelector('.pdNo').onclick = close;
        dlg.querySelector('.pdSkip').onclick = () => send(null);
        dlg.querySelector('.pdGo').onclick = async () => {
          const saved = window.__projectSave ? await window.__projectSave() : null;
          if (!saved) { say('Not saved. Save it, or push without saving.', 'err'); return; }
          if (navigator.userActivation && !navigator.userActivation.isActive) {   // the Save As box used up the click that opens a new tab: one more click
            acts.innerHTML = ''; const go = el('button', { type: 'button', class: 'btn primary', text: 'Open ' + OTHN + ' ›' }); go.onclick = () => send(saved); acts.append(go); say('Saved as ' + escH(saved) + '.', 'ok'); go.focus(); return; }
          send(saved);
        };
        dlg.hidden = false; dlg.querySelector('.pdGo').focus();
      };
      dlg.addEventListener('pointerdown', e => { if (e.target === dlg) close(); });
      document.addEventListener('keydown', e => { if (!dlg.hidden && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);
    }
    // ---- a project pushed from the other tool (this tab opened with #from=groundwork or #from=sandpit): say it is ready, take the project, open it
    if (new RegExp('from=' + OTHER).test(location.hash) && window.opener) {
      let got = false; heroRecv.lastChild.textContent = 'Receiving the ' + (SPA ? 'site' : 'project') + ' from ' + OTHN + '…'; heroRecv.hidden = false; hero.classList.add('recv');
      const done = () => { heroRecv.hidden = true; hero.classList.remove('recv'); try { history.replaceState(null, '', location.href.split('#')[0]); } catch (_) { /* (a file: page may not allow it) */ } };
      const onMsg = async e => { if (e.source !== window.opener || !e.data || e.data.gw !== 'site' || got) return; got = true; window.removeEventListener('message', onMsg);
        try { e.source.postMessage({ gw: 'got' }, '*'); } catch (_) { /* ignore */ }
        done(); let d = null; try { d = JSON.parse(e.data.text); } catch (_) { d = null; } if (window.__projectLoad) await window.__projectLoad(d, e.data.name, OTHER); };
      window.addEventListener('message', onMsg);
      let n = 0; const ping = () => { if (got) return; if (++n > 40 || !window.opener) { done(); if ($('status')) $('status').textContent = 'Nothing came from ' + OTHN + ': push it again, or open its file here.'; return; } try { window.opener.postMessage({ gw: 'ready', app: APP }, '*'); } catch (_) { /* ignore */ } setTimeout(ping, 500); };
      ping();
    }
    // ---- Groundwork: a click on Sandpit's work says it is read only here, with the way to Sandpit
    if (!SPA) {
      const ro = el('div', { id: 'wsRo', role: 'status' }); ro.hidden = true; canvas.appendChild(ro); let roT = 0;
      window.__roHide = () => { clearTimeout(roT); ro.hidden = true; };
      window.__roPrompt = what => {
        ro.innerHTML = '<span class="miMark">' + SP_MARK + '</span><span class="roT"><b>' + escH(what) + ' – Sandpit work</b><small>It is read only in Groundwork. Change it in Sandpit: push the project there.</small></span>';
        const go = el('button', { type: 'button', class: 'btn primary', text: 'Edit in Sandpit ›' }); go.onclick = () => wsApi.push();
        const x = el('button', { type: 'button', class: 'roX', title: 'Close', html: I.close }); x.onclick = window.__roHide; ro.append(go, x);
        ro.hidden = false; ro.classList.remove('in'); void ro.offsetWidth; ro.classList.add('in'); clearTimeout(roT); roT = setTimeout(window.__roHide, 8000); };
      for (const ev of ['pointerdown', 'wheel']) ro.addEventListener(ev, e => e.stopPropagation());
    }
  }
  // ---- Sandpit: a Civil 3D-style ribbon. Tabs (Home, Design, Drainage, Services, Sheets, View), panels with large and small buttons and drop-downs, the panel
  //      names along the bottom; and under it a properties bar with the layer control, the colour and the line weight (as Civil 3D's). Each ribbon button stands in
  //      for the tool's own button (which stays in the hidden tool palette, with its shortcut): it clicks it, and shows it greyed out or switched on as that one is.
  if (SPA) {
    const rb = el('div', { id: 'spRb', class: 'needplan0' }), tabsRow = el('div', { class: 'rbTabs', role: 'tablist' }), rbBody = el('div', { class: 'rbBody' });
    rb.append(tabsRow, rbBody); top.insertBefore(rb, top.__r1);
    const proxies = [];   // [proxy, original]
    const B = id => (typeof id === 'string' ? $(id) : id);
    const short = l => String(l || '').replace(/\s*\(.*$/, '').replace(/\s+[–-]\s.*$/, '');
    const mk = (o, key, label, cls) => { const b = el('button', { type: 'button', class: 'rbB ' + (cls || 'rbS'), title: (o && o.title) || label, html: (I[key] || '') + '<span class="rbL">' + label + '</span>' }); b.onclick = () => { if (o && !o.disabled) o.click(); }; proxies.push([b, o]); return b; };
    // a drop-down: the face runs the last one picked (Civil 3D's split buttons); the arrow lists them all
    const menu = el('div', { id: 'rbMenu', role: 'menu' }); menu.hidden = true; body.appendChild(menu);
    const shut = () => { menu.hidden = true; for (const x of document.querySelectorAll('.rbSplit.open')) x.classList.remove('open'); };
    document.addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target) && !(e.target.closest && e.target.closest('.rbArr'))) shut(); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) shut(); }, true);
    const split = (big, items) => {   // items: [original, iconKey, label]
      items = items.filter(x => B(x[0])); if (!items.length) return null;
      const w = el('div', { class: 'rbSplit ' + (big ? 'rbBigS' : 'rbSmS') }); let cur = 0;
      const face = el('button', { type: 'button', class: 'rbB ' + (big ? 'rbBig' : 'rbS') }), arr = el('button', { type: 'button', class: 'rbArr', title: 'More', html: '<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>' });
      const paint = () => { const [o, k, l] = items[cur]; face.innerHTML = (I[k] || '') + '<span class="rbL">' + short(l) + '</span>'; face.title = B(o).title || l; };
      face.onclick = () => { const o = B(items[cur][0]); if (o && !o.disabled) o.click(); };
      arr.onclick = e => { e.stopPropagation(); if (!menu.hidden && w.classList.contains('open')) return shut(); shut(); menu.textContent = '';
        items.forEach(([o0, k, l], i) => { const o = B(o0), b = el('button', { type: 'button', role: 'menuitem', class: 'rbMi', title: o.title || l, html: (I[k] || '') + '<span>' + l + '</span>' }); b.disabled = !!o.disabled; if (o.classList.contains('on')) b.classList.add('on');
          b.onclick = () => { shut(); cur = i; paint(); if (!o.disabled) o.click(); }; menu.appendChild(b); });
        const r = w.getBoundingClientRect(); menu.style.left = Math.round(r.left) + 'px'; menu.style.top = Math.round(r.bottom + 2) + 'px'; menu.hidden = false; w.classList.add('open'); };
      paint(); w.append(face, arr); w.__items = items; w.__face = face; w.__pick = i => { cur = i; paint(); }; splits.push(w); return w;
    };
    const splits = [];
    const col = (...kids) => el('div', { class: 'rbCol' }, kids.filter(Boolean));
    const panel = (title, kids, more) => { const p = el('div', { class: 'rbPanel' }, [el('div', { class: 'rbPB' }, kids.filter(Boolean)), el('div', { class: 'rbPT' }, [el('span', { text: title })])]);
      if (more) { const t = p.querySelector('.rbPT'); t.classList.add('more'); t.appendChild(el('span', { class: 'rbPTa', html: '<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>' })); t.title = more[0]; t.onclick = more[1]; } return p; };
    const big = (id, key, label) => B(id) ? mk(B(id), key, label, 'rbBig') : null;
    const sm = (id, key, label) => B(id) ? mk(B(id), key, label, 'rbS') : null;
    const act = (key, label, fn, cls, title) => { const b = el('button', { type: 'button', class: 'rbB ' + (cls || 'rbS'), title: title || label, html: (I[key] || '') + '<span class="rbL">' + label + '</span>' }); b.onclick = fn; return b; };
    const pane = k => () => { body.classList.remove('wsNoLeft'); if (window.__wsOpenPane) window.__wsOpenPane(k); };
    // ---- the layer control (twice: in the Home tab's Layers panel and on the properties bar)
    const BULB = on => '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8a4.2 4.2 0 0 0-2.4 7.6c.5.4.8.9.8 1.5v.6h3.2v-.6c0-.6.3-1.1.8-1.5A4.2 4.2 0 0 0 8 1.8z" fill="' + (on ? '#ffd23f' : '#5a6272') + '" stroke="' + (on ? '#b88f00' : '#3a404c') + '" stroke-width=".8"/><path d="M6.4 12.6h3.2M6.8 14.1h2.4" stroke="#bfc5cf" stroke-width="1"/></svg>';
    const LOCK = lk => '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="7" width="9" height="7" rx="1" fill="' + (lk ? '#d9a12b' : '#e7c86a') + '" stroke="#8a6a1c" stroke-width=".8"/>' + (lk ? '<path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="#c9ccd2" stroke-width="1.4"/>' : '<path d="M5.5 7V5a2.5 2.5 0 0 1 5 0" fill="none" stroke="#c9ccd2" stroke-width="1.4"/>') + '</svg>';
    const lyMenu = el('div', { id: 'rbLyMenu', role: 'listbox' }); lyMenu.hidden = true; body.appendChild(lyMenu); let lyFrom = null;
    const lyShut = () => { lyMenu.hidden = true; if (lyFrom) lyFrom.classList.remove('open'); lyFrom = null; };
    document.addEventListener('pointerdown', e => { if (!lyMenu.hidden && !lyMenu.contains(e.target) && !(lyFrom && lyFrom.contains(e.target))) lyShut(); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !lyMenu.hidden) lyShut(); }, true);
    const sw = c => '<i class="lySw" style="background:' + (c || '#e8141c') + '"></i>';
    const COLN = { red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', dkgreen: 'Dark green', cyan: 'Cyan', blue: 'Blue', navy: 'Navy', purple: 'Purple', magenta: 'Magenta', brown: 'Brown', grey: 'Grey', black: 'Black' };
    const lyList = () => { const A = window.__mlApi; if (!A) return; const C = A.cols(); lyMenu.textContent = '';
      for (const L of A.list()) {
        const row = el('div', { class: 'lyRow' + (L.cur ? ' cur' : '') + (L.on ? '' : ' off'), role: 'option' });
        const bOn = el('button', { type: 'button', class: 'lyI', title: L.on ? 'On: click to turn the layer off' : 'Off: click to turn the layer on', html: BULB(L.on) }); bOn.onclick = e => { e.stopPropagation(); A.toggleOn(L.id); lyList(); lySync(); };
        const bLk = el('button', { type: 'button', class: 'lyI', title: L.lock ? 'Locked: click to unlock' : 'Unlocked: click to lock (its drawings can\'t be selected or changed)', html: LOCK(L.lock) }); bLk.onclick = e => { e.stopPropagation(); A.toggleLock(L.id); lyList(); lySync(); };
        const bC = el('button', { type: 'button', class: 'lyI', title: 'Layer colour: every markup on the layer takes it, and new markups on it are drawn in it', html: sw(C[L.col] || null) });
        bC.onclick = e => { e.stopPropagation(); const pal = el('div', { class: 'lyPal' }); for (const k in C) { const c = el('button', { type: 'button', title: COLN[k] || k, html: sw(C[k]) }); c.onclick = ev => { ev.stopPropagation(); A.setCol(L.id, k); lyList(); lySync(); }; pal.appendChild(c); } const old = lyMenu.querySelector('.lyPal'); if (old) old.remove(); row.after(pal); };
        const nm = el('button', { type: 'button', class: 'lyN', text: L.name, title: 'Make ' + L.name + ' the current layer (new markups go on it)' }); nm.onclick = () => { A.setCur(L.id); lyShut(); lySync(); };
        row.append(bOn, bLk, bC, nm, el('span', { class: 'lyCnt', text: String(L.n) })); lyMenu.appendChild(row);
      }
      const ft = el('div', { class: 'lyFt' }); const nb = el('button', { type: 'button', text: '+ New layer' }); nb.onclick = () => { lyShut(); A.add(); setTimeout(lySync, 300); };
      const pb = el('button', { type: 'button', text: 'Layer properties…' }); pb.onclick = () => { lyShut(); pane('show')(); }; ft.append(nb, pb); lyMenu.appendChild(ft); };
    const lyCtls = [];
    const lyCtl = () => { const b = el('button', { type: 'button', class: 'lyCtl', title: 'The current layer: click for every layer, to turn them on or off, lock them, colour them or pick the current one' }); b.onclick = e => { e.stopPropagation(); if (lyFrom === b) return lyShut(); lyShut(); lyList(); const r = b.getBoundingClientRect(); lyMenu.style.left = Math.round(r.left) + 'px'; lyMenu.style.top = Math.round(r.bottom + 2) + 'px'; lyMenu.style.minWidth = Math.round(r.width) + 'px'; lyMenu.hidden = false; lyFrom = b; b.classList.add('open'); }; lyCtls.push(b); return b; };
    let lySig = '';
    const lySync = () => { const A = window.__mlApi; if (!A) return; const L = A.list(), c = L.find(x => x.cur) || L[0]; if (!c) return; const C = A.cols(), s = JSON.stringify(c);
      if (s === lySig) return; lySig = s; for (const b of lyCtls) b.innerHTML = '<span class="lyI">' + BULB(c.on) + '</span><span class="lyI">' + LOCK(c.lock) + '</span><span class="lyI">' + sw(C[c.col] || null) + '</span><span class="lyCN">' + c.name + '</span><svg class="lyChev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>'; };
    // ---- the colour and line weight of new drawings (or of the selected one), as Civil 3D's property drop-downs: they stand in for the Properties panel's own
    const mirror = (id, cls, deco) => { const o = $(id); if (!o) return null; const s = el('select', { class: 'rbSel ' + (cls || ''), title: o.title || '' }); s.innerHTML = o.innerHTML;
      s.onchange = () => { o.value = s.value; o.dispatchEvent(new Event('change', { bubbles: true })); o.dispatchEvent(new Event('input', { bubbles: true })); };
      const w = el('label', { class: 'rbSelW' }, [deco ? el('span', { class: 'rbSelD' }) : null, s].filter(Boolean)); w.__sync = () => { if (s.options.length !== o.options.length) s.innerHTML = o.innerHTML; if (document.activeElement !== s && s.value !== o.value) s.value = o.value; s.disabled = !!o.disabled; if (deco) { const C = window.__mlApi ? window.__mlApi.cols() : {}; w.querySelector('.rbSelD').style.background = C[o.value] || '#888'; } }; mirrors.push(w); return w; };
    const mirrors = [];
    // ---- the tabs
    // ---- the Site tab: the address search (it moves here once a site is open), the lots, the site, the project and Groundwork
    const addrSlot = el('div', { id: 'spAddrSlot' }); window.__spAddrSlot = addrSlot;
    const htmlBtn = (html, label, fn, cls, title) => { const b = el('button', { type: 'button', class: 'rbB ' + (cls || 'rbS'), title: title || label, html: html + '<span class="rbL">' + label + '</span>' }); b.onclick = fn; return b; };
    const pickLots = () => { const st = window.__SPState || {}; if (window.__lotPick) window.__lotPick(!st.lotPick); };
    const TAB_SITE = ['Site', () => [
      panel('Search', [el('div', { class: 'rbAddrW' }, [addrSlot, el('div', { class: 'rbAddrH', text: 'A new address (or a lot on plan) opens a new site here' })])]),
      panel('Lots', [htmlBtn(I.site, 'Add lots', pane('site'), 'rbBig', 'Another lot for the site: its address, in the Site panel'), col(htmlBtn(I.plb || I.site, 'Pick lots on the plan', pickLots, 'rbS', 'Click lots on the plan to add them to the site (or take them off)'), htmlBtn(I.props || I.site, 'Site panel', pane('site'), 'rbS', 'The Site panel: the site, its lots and where it came from'))]),
      panel('Site', [el('div', { class: 'rbChipW' }, [$('wsSiteChip')].filter(Boolean))]),
      panel('Project', [htmlBtn(I.steps, 'New project', () => newProject(), 'rbBig', 'Start a new project (asks to save this one first)'), col(htmlBtn(I.open, 'Open project', () => { const b = $('loadSet'); if (b) b.click(); }, 'rbS', 'Open a Sandpit (.spt) or Groundwork (.gwk) project'), htmlBtn(I.save, 'Save project', () => { const b = $('saveSet'); if (b) b.click(); }, 'rbS', 'Save the project (.spt)'))]),
      panel('Groundwork', [htmlBtn('<span class="rbMark">' + GW_MARK + '</span>', 'Push to Groundwork', () => wsApi.push && wsApi.push(), 'rbBig', 'Send this project to Groundwork, in a new tab, to change the site data the design is based on'), col(htmlBtn(I.open, 'Open Groundwork', () => window.open(location.href.replace(/sandpit/ig, 'groundwork'), '_blank'), 'rbS', 'Groundwork in a new tab'))])]];
    const TABS = [TAB_SITE,
      ['Home', () => [
        panel('Draw', [split(true, [['dLine', 'line', 'Line'], ['dArrow', 'arrow', 'Arrow'], ['dArc', 'arc', 'Arc']]), split(true, [['dPoly', 'poly', 'Polyline'], ['dPolygon', 'polygon', 'Polygon']]),
          col(split(false, [['dRect', 'rect', 'Rectangle'], ['dCircle', 'circle', 'Circle']]), split(false, [['dMeasure', 'measure', 'Measure'], ['dMeasClr', 'measclr', 'Clear measurements']]), sm('dSnap', 'snap', 'Snap'))]),
        panel('Modify', [big('dEdit', 'edit', 'Edit objects'), col(sm('dOffs', 'offs', 'Offset'), sm('dJoin', 'join', 'Join'), sm('dBrk', 'brk', 'Break')), col(sm('dDel', 'del', 'Delete'), sm('dClr', 'clear', 'Clear all'), sm('dUndo2', 'undo', 'Undo'))]),
        panel('Annotation', [big('addNote', 'callout', 'Callout'), col(sm('addText', 'text', 'Text box'), sm('dDim', 'dim', 'Dimension'), sm('dVz', 'vz', 'Vertex level'))]),
        panel('Properties', [act('props', 'Properties', () => propsToggle(), 'rbBig', 'Show or hide the Properties panel on the left: the colour, line and text of the selected object (Ctrl+1)')]),
        panel('Layers', [act('show', 'Layer Properties', pane('show'), 'rbBig', 'The Visibility panel: everything drawn on the plan, and the markup layers'), el('div', { class: 'rbCol rbLyCol' }, [lyCtl(), el('div', { class: 'rbRow' }, [act('show', 'Visibility', () => showTab('Visibility'), 'rbS', 'The Visibility tab: switch what is drawn on the plan on and off')])])], ['Layer Properties', pane('show')])]],
      ['Design', () => [
        panel('Earthworks', [big('dPad', 'pad', 'Pad'), col(sm('dFl', 'fl', 'Feature line'), sm('dDpave', 'dpave', 'Design pavement'), sm('dWall', 'rwall', 'Retaining wall')), col(sm('dVz', 'vz', 'Vertex level'), sm('dCutFill', 'cutfill', 'Cut / fill'))]),
        panel('Lots', [big('dPlb', 'plb', 'Lot boundary'), col(sm('dPlbRecalc', 'plbrecalc', 'Recalculate connections'))]),
        panel('Line tools', [col(sm('dOffs', 'offs', 'Offset'), sm('dJoin', 'join', 'Join lines'), sm('dBrk', 'brk', 'Break a line'))]),
        panel('Panels', [act('earth', 'Earthworks', pane('earth'), 'rbBig', 'The Earthworks panel: pads, walls, levels and batters'), act('surfaces', 'Surfaces', pane('surfaces'), 'rbBig', 'The Surfaces panel: contours, survey surfaces, the design surface, sections and cut / fill')])]],
      ['Drainage', () => [
        panel('Roof & pavement', [split(true, [['dStruct', 'struct', 'Roof area'], ['dEditStruct', 'editstruct', 'Edit roof areas'], ['dStructRestore', 'restore', 'Restore the mapped roof areas']]),
          split(true, [['dImp', 'pave', 'Pavement'], ['dEditImp', 'editpave', 'Edit pavement area'], ['dPavAuto', 'paveauto', 'Pavement from aerial']])]),
        panel('Catchments', [split(true, [['dCat', 'catch', 'Catchment'], ['dEditCat', 'editcatch', 'Edit catchment'], ['dCatCut', 'catcut', 'Slice catchment'], ['dCatCommon', 'catcommon', 'Common boundaries'], ['dCatClr', 'catclr', 'Clear all catchments'], ['dCatReset', 'fireset', 'Reset all FI values']]),
          col(sm('dCatPt', 'catpt', 'To a point'), sm('dCatLine', 'catline', 'To a line'), split(false, [['dCatExt', 'catext', 'External catchments'], ['dCatExtZoom', 'catzoom', 'Zoom to external catchments']]))]),
        panel('Pits & pipes', [big('dPitPipe', 'pitpipe', 'Pits and pipes'), col(sm('dDrnCat', 'drncat', 'Network catchments'), sm('dDrnSize', 'drnsize', 'Size pipes'), sm('dQpt', 'drnsize', 'Flows at a point'))]),
        panel('Outputs', [col(sm('dDrnXls', 'drnxls', 'Calcs spreadsheet'), sm('dDrnXml', 'drnxml', 'DRAINS XML')), act('settings', 'Drainage panel', pane('drain'), 'rbBig', 'The Drainage panel: every drainage tool and the drainage settings')])]],
      ['Services', () => [
        panel('Existing', [big('dSvcLine', 'svcl', 'Service line'), col(sm('dSvcPt', 'svcp', 'Fitting / node'))]),
        panel('Proposed', [big('dNSvcLine', 'nsvcl', 'New service'), col(sm('dNSvcPt', 'nsvcp', 'New fitting'))]),
        panel('Hydrant check', [col(sm('dEditHose', 'hose', 'Edit hose lays'), sm('dHoseReset', 'hosereset', 'Reset hose lays'))]),
        panel('Layers', [act('services', 'Services', () => { pane('show')(); const g = document.querySelector('details.lyrGrp[data-g=svc]'); if (g) { g.open = true; g.scrollIntoView({ block: 'start' }); } }, 'rbBig', 'The services on show: the Layers panel, opened at Existing services')])]],
      ['Sheets', () => [
        panel('Details', [split(true, [['dDetail', 'detail', 'Detail plan'], ['dDetailP', 'detailp', 'Detail plan, part sheet']]), big('dXsec', 'xsec', 'Cross section')]),
        panel('Layout', [act('sheets', 'Sheets', pane('sheets'), 'rbBig', 'The layout sheets: add, open, rename and reorder them'), act('presets', 'Sheet layout', pane('presets'), 'rbBig', 'Title block, plan type, locality and infrastructure maps'), col(sm('panMode', 'planpan', 'Move layout'), sm('panReset', 'centre', 'Centre layout'), act('layout', 'Adjust', pane('layout'), 'rbS', 'Rotation, nudges, aerial and building adjustments'))]),
        panel('Import', [act('import', 'Import', pane('import'), 'rbBig', 'A project, a proposed plan or survey, a design surface, a title block'), col(act('proposed', 'Overlays', pane('overlays'), 'rbS', 'Proposed plans and surveys laid over the site'))]),
        panel('Export', [act('export', 'Export', pane('export'), 'rbBig', 'PDF, JPG, DWG (or DXF), Civil 3D and the maps'), col(sm('dlPdf', 'pdf', 'PDF'), sm('dlDxf', 'dwg', 'DWG'), sm('dlJpg', 'jpg', 'JPG'))])]],
      ['View', () => [
        panel('Navigate', [col(mk(vHand, 'hand', 'Pan'), mk(vIn, 'zin', 'Zoom in'), mk(vOut, 'zout', 'Zoom out')), big(vFit, 'zfit', 'Extents')]),
        panel('Aerial', [big(document.querySelector('.wsAerBtn'), 'site', 'Aerial')]),
        panel('Plan', [big('redraw', 'redraw', 'Redraw'), col(sm('msExpand', 'zfit', 'Expand view'), sm('dlCancel', 'del', 'Stop downloading'))]),
        panel('Palettes', [act('props', 'Properties', () => propsToggle(), 'rbBig', 'Show or hide the Properties panel (Ctrl+1)'), col(act('settings', 'Settings', pane('settings'), 'rbS', 'Units, drainage design, the Rational Method and the rest'), act('sources', 'Sources', pane('sources'), 'rbS', 'Every data source used, and your own'), act('manual', 'Manual', () => { if (window.__openManual && window.__openManual()) return; pane('manual')(); }, 'rbS', 'The user manual'))])]],
      ['Visibility', () => visPanels()]];
    // the Visibility tab: the Visibility panel's switches (the base plan, services, overlays, flood studies, markups…), one ribbon panel per group, kept in step
    const visRoot = el('div', { class: 'rbVisW' });
    function visPanels() { visFill(); return [visRoot]; }
    const VIS = [['Base plan', ['showAerial', 'showContours', 'showContLabels', 'showStreets', 'numbers', 'showLotPlan', 'showEase', 'showLevels', 'showFlow', 'buildings', 'showKerbs']],
      ['Boxes', ['showLegend', 'showInfo', 'showDrainBox']], ['Drainage', ['drainMode', 'showDrn', 'showDrnNames', 'dnLevels', 'showDrnPipe', 'showDrnEnds']],
      ['Services', ['svcAll', 'svcSewer', 'svcWater', 'svcStorm', 'svcPower', 'svcOverhead', 'svcComms', 'svcGas', 'svcLabels', 'svcExt', 'svcFlowArr', 'hydAn']],
      ['Planning overlays', ['povlAll', 'povl_floodr', 'povl_floodo', 'povl_coast', 'povl_water', 'povl_veg', 'povl_fire', 'povl_slide', 'povl_acid', 'povl_herit']],
      ['Flood studies', ['floodExt', 'floodCont', 'floodArr']]];
    const VIS_LAB = { svcPower: 'Underground power', svcOverhead: 'Overhead power', svcExt: 'Extended info', svcFlowArr: 'Flow arrows', hydAn: 'Hydrant check', drainMode: 'Catchments', povl_floodr: 'River and creek flooding', povl_water: 'Waterways', povl_veg: 'Vegetation', povl_coast: 'Coastal hazard', floodExt: 'Flood extent', floodCont: 'Flood level contours', floodArr: 'Flood flow arrows' };
    const visLab = c => { if (VIS_LAB[c.id]) return VIS_LAB[c.id]; const l = c.closest('label'); if (!l) return c.id; let t = ''; for (const n of l.childNodes) if (n.nodeType === 3) t += n.textContent; t = t.replace(/\s+/g, ' ').trim(); return t.replace(/\s*\(.*\)\s*$/, '') || (l.textContent || '').trim(); };
    const visBtns = [];
    function visFill(force) {
      if (visRoot.childNodes.length && !force) { for (const [b, c] of visBtns) { b.classList.toggle('on', c.checked); b.classList.toggle('mixed', !!c.indeterminate); b.disabled = !!c.disabled; const l = c.closest('label'); b.hidden = !!(c.closest('[hidden]') || (l && l.style.display === 'none')); } return; }
      visRoot.textContent = ''; visBtns.length = 0;
      for (const [name, ids] of VIS) { const cs = ids.map(id => $(id)).filter(Boolean); if (!cs.length) continue; const btns = cs.map(c => { const lb = visLab(c), l = c.closest('label'), b = el('button', { type: 'button', class: 'rbB rbS rbChk', title: (l && l.title) || lb, html: '<i class="rbCk"></i><span class="rbL"></span>' }); b.querySelector('.rbL').textContent = lb;
          b.onclick = () => { if (c.disabled) return; c.click(); setTimeout(() => visFill(false), 60); }; visBtns.push([b, c]); return b; });
        const cols = []; for (let i = 0; i < btns.length; i += 3) cols.push(col(...btns.slice(i, i + 3))); visRoot.appendChild(panel(name, cols, ['The Visibility panel', pane('show')])); }
      { const sm = document.querySelector('#mlBox .mlAll input'), b = sm ? el('button', { type: 'button', class: 'rbB rbS rbChk', title: 'Show the markups (your drawings)', html: '<i class="rbCk"></i><span class="rbL">Show markups</span>' }) : null; if (b) { b.onclick = () => { const x = document.querySelector('#mlBox .mlAll input'); if (x) x.click(); setTimeout(() => visFill(true), 120); }; }
        visRoot.appendChild(panel('Markups', [el('div', { class: 'rbCol rbLyCol' }, [lyCtl(), b].filter(Boolean))], ['Layer properties', pane('show')])); if (b) visBtns.push([b, sm]); lySig = ''; }
      visRoot.appendChild(panel('Panels', [act('show', 'Visibility panel', pane('show'), 'rbBig', 'All of it in the Visibility panel, with the flood study choices and the markup layers'), col(act('proposed', 'Overlays', pane('overlays'), 'rbS', 'Proposed plans and surveys laid over the site'), act('surfaces', 'Surfaces', pane('surfaces'), 'rbS', 'Contours and the ground surfaces'))]));
      visFill(false);
    }
    // the Properties panel on the left: shown and hidden with the ribbon's Properties button, or Ctrl+1 (as in AutoCAD)
    function propsToggle(on) { const open = !body.classList.contains('wsNoLeft') && !$('wsPanel').classList.contains('closed') && cur === 'props'; const want = on == null ? !open : !!on; if (want) { body.classList.remove('wsNoLeft'); openPane('props'); } else openPane(null); }
    window.__spProps = propsToggle;
    document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === '1' || e.code === 'Digit1' || e.code === 'Numpad1')) { e.preventDefault(); e.stopPropagation(); propsToggle(); } }, true);
    body.classList.add('spNoRail'); openPane(null);
    { const cx = top.querySelector('.wsg.wsCtx'); if (cx) cx.style.display = 'none'; }   // (no context bar when something is selected: its options are in the ribbon and on the right-click menu)
    if (paneEl.show) paneEl.show.name = 'Visibility';
    const built = {}; let curTab = 'Home';
    const showTab = name => { curTab = name; shut(); lyShut(); for (const b of tabsRow.children) { const on = b.dataset.t === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); }
      for (const k in built) built[k].hidden = k !== name;
      if (!built[name]) { const f = TABS.find(t => t[0] === name); const w = el('div', { class: 'rbTab' }, f[1]().filter(Boolean)); built[name] = w; rbBody.appendChild(w); }
      sync(true); };
    for (const [name] of TABS) { const b = el('button', { type: 'button', role: 'tab', class: 'rbT', text: name }); b.dataset.t = name; b.onclick = () => showTab(name); tabsRow.appendChild(b); }
    // the properties bar (Civil 3D's): the layer control, then the colour and line weight of what is drawn next (or of the selected drawing); the scale, text size and the context options stay after them
    { const r1 = top.__r1; const ab = document.querySelector('.wsAerBtn'), pr = el('div', { class: 'wsg rbProps' }, [lyCtl(), mirror('dCol', 'rbCol', true), mirror('dW', 'rbLw')].filter(Boolean)), pa = el('div', { class: 'wsg rbAer' }, [ab ? mk(ab, 'site', 'Aerial', 'rbS rbAerB') : null, document.querySelector('.wsAerTr')].filter(Boolean)); r1.insertBefore(pa, r1.firstChild); r1.insertBefore(pr, r1.firstChild); }   // (with the aerial and its transparency)
    // the old view group and the markup-tools switch go (their tools are in the ribbon); the tool palette stays hidden
    { const gv = top.querySelector('.wsg.wsView'); if (gv) gv.style.display = 'none'; const tr = $('wsTgRight'); if (tr) tr.style.display = 'none'; const rd = $('redraw') && $('redraw').closest('.wsg'); if (rd) rd.style.display = 'none'; body.classList.add('wsNoRight'); body.classList.add('spRbOn'); }
    function sync(force) {
      for (const [p, o] of proxies) { if (!o) continue; if (!p.isConnected && !force) continue; p.disabled = !!o.disabled; p.classList.toggle('on', o.classList.contains('on') || o.getAttribute('aria-pressed') === 'true'); p.hidden = !!o.hidden; }
      for (const w of splits) { const its = w.__items.map(x => B(x[0])), on = its.findIndex(o => o && (o.classList.contains('on') || o.getAttribute('aria-pressed') === 'true')); if (on >= 0 && w.__face.querySelector('.rbL').textContent !== short(w.__items[on][2])) w.__pick(on);
        const cur = its.find((o, i) => short(w.__items[i][2]) === w.__face.querySelector('.rbL').textContent) || its[0]; w.__face.disabled = !cur || !!cur.disabled; w.__face.classList.toggle('on', on >= 0); w.querySelector('.rbArr').disabled = its.every(o => !o || o.disabled); }
      for (const m of mirrors) m.__sync(); lySync(); if (curTab === 'Visibility') visFill(false);
    }
    showTab('Site'); showTab('Home'); setInterval(() => sync(false), 300);
    { const mb = $('wsMenu'); if (mb) {
        const logo = el('button', { type: 'button', id: 'spLogo', title: 'Sandpit: the File menu', html: '<span class="spLM">' + SP_MARK + '</span><b>SAND<i>PIT</i></b>' });
        logo.onclick = () => { const f = mb.querySelector('.wsMb'); if (f) f.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); };
        const qa = el('div', { id: 'spQa' }, [htmlBtn(I.steps, '', () => newProject(), 'rbQ', 'New project'), htmlBtn(I.open, '', () => { const b = $('loadSet'); if (b) b.click(); }, 'rbQ', 'Open project'), htmlBtn(I.save, '', () => { const b = $('saveSet'); if (b) b.click(); }, 'rbQ', 'Save project'),
          el('i', { class: 'qSep' }), mk($('dUndo2'), 'undo', '', 'rbQ'), mk($('dRedo'), 'redo', '', 'rbQ'), el('i', { class: 'qSep' }), (() => { const b = htmlBtn(I.props, '', () => propsToggle(), 'rbQ', 'Properties panel on or off (Ctrl+1)'); b.id = 'spPropsQ'; setInterval(() => b.classList.toggle('on', !body.classList.contains('wsNoLeft') && !$('wsPanel').classList.contains('closed') && cur === 'props'), 300); return b; })()]);
        mb.insertBefore(qa, mb.firstChild); mb.insertBefore(logo, mb.firstChild); body.classList.add('spQaOn'); } }
    window.__spRibbon = { showTab, tabs: () => TABS.map(t => t[0]) };
  }
  window.__wsView = { view, zoomAt, fitView, apply, cur: viewNow, put };
})();

