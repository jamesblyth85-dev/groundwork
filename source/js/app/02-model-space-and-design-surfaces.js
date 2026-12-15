// ==============================================================================================================
// app/02-model-space-and-design-surfaces.js – Model space (the plan on its own, true north, no title block), drawOpts (every drawing option read from the page), and the design surfaces in use.
// ==============================================================================================================
  // ---- model space (Groundwork): the plan on its own, true north, no title block, legend or frame – a canvas to move around and look at the data and overlays.
  // It has its own layers, scale and view (like a layout sheet, kept in state.msL) and is drawn on a 'paper' the size of the drawing area at true size; moving or
  // zooming far enough fetches the plan again around the new view (msNav), and the view stays where it was while that happens.
  const MS_ON = true, MS_K = 96 / 25.4;   // (both tools)   CSS px per mm at true size
  state.ms = false; state.msL = { id: 'MS', name: 'Model space', snap: null };
  function msPaperNow() { const p = $('wsCanvas') || $('plan'), w = p ? p.clientWidth : 0, h = p ? p.clientHeight : 0; return w > 150 && h > 150 ? { w: w / MS_K, h: h / MS_K } : { w: 400, h: 250 }; }   // (the drawing area: the plan itself is hidden until the first site is drawn)
  const MS_DRAW = { planType: 'model', frame: 'none', sideTable: false, legend: false, infoBox: false, drainBox: false, earthTab: null };   // what model space leaves off
  function titles() {
    const v = id => $(id).value.trim(), parts = v('t_addr').split(',').map(x => x.trim()).filter(Boolean);
    const proj = [v('t_client')].concat(parts.length ? [parts[0], parts.slice(1).join(', ')] : []).filter(Boolean);
    let revs = v('t_revs').split('\n').map(l => l.split('|').map(x => x.trim())).filter(r => r[0] || r[1]).map(r => ({ rev: r[0], desc: r[1] || '', drwn: r[2] || '', appd: r[3] || '', date: r[4] || '' }));
    if (!revs.length && v('t_rev')) revs = [{ rev: v('t_rev'), desc: v('t_status') || 'ISSUED', drwn: v('t_by'), appd: v('t_approved'), date: v('t_date') }];   // nothing typed: one row from the fields above
    return { sheet: v('t_title'), proj, disc: v('t_disc'), status: v('t_status'), projno: v('t_job'), dwgno: SP.dwgNo(v('t_dwg'), state.lay || 0), dwgBase: v('t_dwg'), dwgOff: (state.layouts || [0]).length - 1, rev: v('t_rev'),
      addr: v('t_addr'), designed: v('t_designed'), drawn: v('t_by'), checked: v('t_checked'), approved: v('t_approved'), revs };
  }  window.__titles = () => titles();

  // the drainage catchments' own markup layer (Groundwork): made the first time one is drawn, and switched on then
  function catLayer() { let L = state.mlayers.find(l => l.id === 'mcat'); if (!L) { L = { id: 'mcat', name: 'DRAINAGE CATCHMENTS', on: true }; state.mlayers.push(L); } if (L.on === false) L.on = true; if (window.__renderMl) setTimeout(window.__renderMl, 0); return L.id; }
  const drnTools = () => APPN === 'Sandpit' || $('drainMode').checked;   // Sandpit: every drainage tool is always there (no drainage analysis mode)
  const mlOn = id => { if (!state.markupsOn) return false; const L = (state.mlayers || []).find(l => l.id === (id || 'm0')); return !L || L.on !== false; };   // is this markup layer on show
  // ---- earthworks pads: the design surface they make (kept until a pad, a wall or the surfaces change), laid over an imported design surface if there is one
  let padCache = { key: null, grid: null }, desMerged = { key: null, d: null }; const padZe = {};
  const zeSL = () => (window.__surfOpts && window.__surfOpts()) || [];
  // what the pads sit on and their batters run out to: the imported design surface where there is one, the existing ground elsewhere. So with an imported design and
  // pads, the design surface is the two fused – the pads (and their batters, out to the imported design) first, the imported design everywhere else
  const zBaseOf = (m, SL) => { const G = state.design && state.design.grid; return (x, y) => { if (G) { const v = SP.gridAt(G, x, y); if (v === v) return v; } return SP.surfLevel(m, SL, x, y); }; };
  window.__zBase = () => state.model && !state.model.locality ? zBaseOf(state.model, zeSL()) : null;
  // ---- named design surfaces (state.surfs: [{ id, name, on, paste: [ids] }]): each pad (s.pad) and feature line (s.fl) is on one (s.surf); new ones go on the current one
  const surfItems = () => (state.shapes || []).filter(x => (x.pad && x.pts && x.pts.length >= 3) || (x.fl && x.pts && x.pts.length >= 2));
  function surfNew(name) { const L = state.surfs = Array.isArray(state.surfs) ? state.surfs : []; let n = L.length + 1; while (L.some(x => x.name === 'Design surface ' + n)) n++;
    let id; do { id = 'sf' + (state.surfSeq = (+state.surfSeq || 0) + 1); } while (L.some(x => x.id === id)); const sf = { id, name: name || 'Design surface ' + n, on: true, paste: [] }; L.push(sf); return sf; }
  function surfCur() { const L = state.surfs = Array.isArray(state.surfs) ? state.surfs : []; let sf = L.find(x => x.id === state.surfCur); if (!sf) { sf = L[L.length - 1] || surfNew(); state.surfCur = sf.id; } return sf; }
  function surfList() { const L = state.surfs = Array.isArray(state.surfs) ? state.surfs : [];
    const I = surfItems(), used = new Set(I.map(x => x.surf).filter(Boolean)), empty = L.filter(sf => !used.has(sf.id) && !(sf.paste || []).length);
    for (const x of I) if (!x.surf || !L.some(sf => sf.id === x.surf)) { if (x.pad && !x.surf) { const sf = empty.shift() || surfNew(); x.surf = sf.id; } else x.surf = surfCur().id; }   // (a pad from before design surfaces becomes a surface of its own, as each was a pad of its own)
    return L; }
  const surfName = id => { const sf = (state.surfs || []).find(x => x.id === id); return sf ? sf.name : 'a design surface'; };
  window.__surfCur = () => surfCur(); window.__surfList = () => surfList(); window.__surfItemsOf = id => surfItems().filter(x => x.surf === id);
  // the levels for a new feature line's vertices: the design surface under it where there is one, the imported design, else the existing ground
  function flLevels(P) { const m = state.model; if (!m) return P.map(() => 0); const SL = zeSL(); if (SL.length) SP.applySurfaces(m, SL); const zB = zBaseOf(m, SL), G = state.padGrid;
    return P.map(q => { let v = G ? SP.gridAt(G, q[0], q[1]) : NaN; if (!(v === v)) v = zB(q[0], q[1]); return v == null || !isFinite(v) ? null : Math.round(v * 1000) / 1000; }); }
  window.__flLevels = P => flLevels(P);
  // a surface trimmed to its boundary (a polygon): nothing outside it
  function bndMask(G, P) { if (!G || !P || P.length < 3) return G; const n = G.W * G.H, Z = G.Z.slice(), inside = G.inside.slice(), D = G.D.slice();
    for (let j = 0; j < G.H; j++) { const y = G.y0 + j * G.cy, xs = []; for (let i = 0, k = P.length - 1; i < P.length; k = i++) { const a = P[i], b = P[k]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); } xs.sort((u, v) => u - v);
      for (let i = 0; i < G.W; i++) { const x = G.x0 + i * G.cx; let c = 0; for (const v of xs) if (v < x) c++; if (c % 2 === 0) { const k = j * G.W + i; Z[k] = NaN; inside[k] = 0; D[k] = Infinity; } } }
    const core = (G.core || []).filter(t => SP.inPoly(P, (t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3)); void n;
    return SP.gridStats(Object.assign({}, G, { Z, inside, D, core })); }
  function padSync() {
    const m = state.model; if (!m || m.locality) { state.padGrid = null; state.surfGrids = {}; return null; }
    const L = surfList(), pads = state.shapes.filter(x => x.pad && x.pts && x.pts.length >= 3), fls = state.shapes.filter(x => x.fl && x.pts && x.pts.length >= 2), walls = state.shapes.filter(x => x.wall && x.pts && x.pts.length >= 2);
    if (!pads.length && !fls.length) { state.padGrid = null; state.surfGrids = {}; padCache = { key: null, grid: null }; return null; }
    const SL = zeSL(), sk = JSON.stringify(SL.map(x => [x.kind, x.id || x.name || ''])) + '|' + (m.rec && (m.rec.lotplan || m.rec.address)) + '|' + (state.design ? state.design.grid.id || 'dg' : '-');
    const key = JSON.stringify([pads.map(p => [p.pts, p.z, p.bat, p.fr, p.surf, p.bs]), fls.map(f => [f.pts, f.z, f.bat, f.type, f.surf]), L.map(sf => [sf.id, sf.on !== false, sf.paste || [], sf.bnd || null]), walls.map(w => w.pts), sk]);
    if (padCache.key === key) return (state.padGrid = padCache.grid);
    if (SL.length) SP.applySurfaces(m, SL);
    const ze0 = zBaseOf(m, SL), zeMemo = new Map(), ze = (x, y) => { const k = Math.round(x * 50) + ',' + Math.round(y * 50); if (zeMemo.has(k)) return zeMemo.get(k); const v = ze0(x, y); zeMemo.set(k, v); return v; }, groups = L.map(sf => ({ sf, pads: pads.filter(p => p.surf === sf.id).map(SP.padGeom), fls: fls.filter(f => f.surf === sf.id) })).filter(g => g.pads.length || g.fls.length);
    let box = null; for (const g of groups) { const b = SP.surfPrep(g.pads, g.fls, ze).box; box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b; }   // one grid for every surface
    if (box) box = [Math.floor(box[0] / 10) * 10, Math.floor(box[1] / 10) * 10, Math.ceil(box[2] / 10) * 10, Math.ceil(box[3] / 10) * 10];   // (on a 10 m grid, so a small change keeps the same grid and the ground under it is not worked out again)
    const own = {}; for (const g of groups) own[g.sf.id] = bndMask(SP.padSurface(g.pads, walls, ze, { fls: g.fls, box, surfKey: sk, cache: padZe }), g.sf.bnd);
    const full = {}; for (const sf of L) { let G = own[sf.id] || null; for (const pid of sf.paste || []) if (pid !== sf.id && own[pid]) G = SP.surfPaste(G, own[pid]); if (G) full[sf.id] = bndMask(G, sf.bnd); }   // each with the surfaces pasted into it
    const inUse = L.filter(sf => sf.on !== false && full[sf.id]), fused = SP.surfFuse(inUse.map(sf => full[sf.id])); if (fused) fused.ownIds = inUse.map(sf => sf.id);
    state.surfGrids = full; padCache = { key, grid: fused };
    if (fused && fused.cx > 0.6 && !padSync.warned) { padSync.warned = true; setTimeout(() => setStatus('The design surfaces are spread over a large area (' + Math.round(box[2] - box[0]) + ' × ' + Math.round(box[3] - box[1]) + ' m), so the surface is worked out on a ' + fused.cx.toFixed(2) + ' m grid. A pad or line far from the others (drawn by mistake?) makes it coarser.', 'warn'), 600); }
    else if (fused && fused.cx <= 0.6) padSync.warned = false;
    return (state.padGrid = fused);
  }
  function desEff() {   // the design surface in use: the imported one, the pads, or the pads laid over the imported one
    const g = state.padGrid, d = state.design; if (!g) return d || null;
    const key = (d ? (d.grid.id || 'dg') + ':' + d.grid.W + 'x' + d.grid.H + ':' + d.grid.x0 : '-') + '|' + padCache.key + '|' + (state.surfs || []).map(x => x.name).join(',');
    if (desMerged.key !== key) desMerged = { key, d: { name: (() => { const ids = (g && g.ownIds) || [], nm = ids.length === 1 ? surfName(ids[0]) : ids.length ? 'the design surfaces' : 'the earthworks pads'; return d ? d.name + ' with ' + nm : nm; })(), grid: d ? SP.gridOver(g, d.grid) : g, show: true, iv: d ? d.iv : 0.25, pads: true } };
    return desMerged.d;
  }
  window.__desEff = () => desEff(); window.__padSync = () => padSync();
  // ---- design pavements (s.dpave, depth s.pd in m): the earthworks surface is the design surface outside them, and their underside (the design surface, or the existing
  // ground where there is no design, less the pavement depth) inside them. The earthworks quantities are to it
  const pavesOf = () => (state.shapes || []).filter(x => x.dpave && x.pts && x.pts.length >= 3);
  const paveDef = () => { const v = parseFloat($('eaPd') && $('eaPd').value); return v > 0 ? +(v / 1000).toFixed(3) : 0.3; };
  window.__paveDef = () => paveDef();
  let ewCache = { key: null, d: null };
  function ewEff() {
    const PV = pavesOf(), m = state.model; if (!PV.length || !m || m.locality) return null; const DE = desEff(), base = DE && DE.grid;
    const key = (DE ? desMerged.key + '|' + (base.id || '') + base.W + 'x' + base.H : '-') + '|' + JSON.stringify(PV.map(v => [v.pts, v.pd])); if (ewCache.key === key) return ewCache.d;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const v of PV) for (const q of v.pts) { x0 = Math.min(x0, q[0] - 1); y0 = Math.min(y0, q[1] - 1); x1 = Math.max(x1, q[0] + 1); y1 = Math.max(y1, q[1] + 1); }
    let W, H, c;
    if (base && x0 >= base.x0 && y0 >= base.y0 && x1 <= base.x0 + (base.W - 1) * base.cx && y1 <= base.y0 + (base.H - 1) * base.cy) { x0 = base.x0; y0 = base.y0; c = base.cx; W = base.W; H = base.H; }   // the pavements within the design's grid: the same grid (so the ground under it, already worked out, is used for the quantities)
    else { if (base) { x0 = Math.min(x0, base.x0); y0 = Math.min(y0, base.y0); x1 = Math.max(x1, base.x0 + (base.W - 1) * base.cx); y1 = Math.max(y1, base.y0 + (base.H - 1) * base.cy); }
      c = base ? base.cx : 0.25; while ((x1 - x0) * (y1 - y0) / (c * c) > 1.5e6) c *= 1.25; W = Math.ceil((x1 - x0) / c) + 1; H = Math.ceil((y1 - y0) / c) + 1; }
    const Z = new Float32Array(W * H).fill(NaN), sameG = !!(base && base.W === W && base.H === H && base.x0 === x0 && base.y0 === y0 && base.cx === c);
    const SL = zeSL(); if (SL.length) SP.applySurfaces(m, SL);
    for (let j = 0; j < H; j++) { const y = y0 + j * c, spans = [];   // the pavements across this row: [x from, x to, depth]
      for (const v of PV) { const P = v.pts, xs = []; for (let i = 0, k = P.length - 1; i < P.length; k = i++) { const a = P[i], b = P[k]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); } xs.sort((u, w) => u - w); for (let k = 0; k + 1 < xs.length; k += 2) spans.push([xs[k], xs[k + 1], Math.max(0, +v.pd || 0.3)]); }
      for (let i = 0; i < W; i++) { const x = x0 + i * c; let d = null; for (const sp of spans) if (x >= sp[0] && x <= sp[1]) d = Math.max(d || 0, sp[2]);
        let z = base ? (sameG ? base.Z[j * W + i] : SP.gridAt(base, x, y)) : NaN; if (d != null) { if (!(z === z)) { const e = SP.surfLevel(m, SL, x, y); z = e == null ? NaN : e; } Z[j * W + i] = z - d; } else Z[j * W + i] = z; } }
    const g = SP.gridStats({ x0, y0, cx: c, cy: c, W, H, Z, id: 'ew' + Date.now() });
    ewCache = { key, d: { name: 'the earthworks surface (' + (DE ? DE.name : 'the existing ground') + ', less the design pavements)', grid: g, ew: true } }; return ewCache.d;
  }
  window.__ewEff = () => ewEff();
  window.__paveDepth = id => { const x = (state.shapes || []).find(y => String(y.id) === String(id)); if (!x) return; window.__askText('Pavement depth', [['Depth of the pavement (mm): the earthworks surface is this far under the design surface', String(Math.round((+x.pd || 0.3) * 1000)), 0.05]], v => {
    const n = parseFloat(String(v[0]).replace(/[^0-9.]/g, '')); if (!(n > 0 && n < 5000)) { setStatus('Type the pavement depth in millimetres, e.g. 300.', 'warn'); return; } undoP(); x.pd = +(n / 1000).toFixed(3); renderSoon('Changing the pavement depth…'); setStatus('Pavement now ' + Math.round(n) + ' mm deep.', 'ok'); }); };
  // the earthworks concept plan: cut and fill between the design surface and the existing ground – the hatching on the plan and the summary table (each pad, its batters,
  // the total) and whether any excavation goes below 5 m AHD
  let earthCache = { key: null, cf: null, tab: null };
  function earthCalc() {
    const m = state.model; if (state.preset !== 'earth' || !m || m.locality) return null; const DE = ewEff() || desEff(); if (!DE || !DE.grid) return null;
    const key = String(padCache.key) + '|' + String(desMerged.key) + '|' + String(ewCache.key) + '|' + (state.design ? (state.design.grid.id || 'dg') : '-') + '|' + (state.surfs || []).map(x => x.name).join(','); if (earthCache.key === key) return earthCache;
    const pads = state.shapes.filter(x => x.pad && x.pts && x.pts.length >= 3), g = DE.grid, tol = 0.005, PG = state.padGrid, ids = (PG && PG.ownIds) || [], rows = ids.map(id => ({ name: surfName(id).toUpperCase(), area: 0, cut: 0, fill: 0 })), bat = { name: 'BATTERS', area: 0, cut: 0, fill: 0 };
    // each point goes to the design surface it is inside (its pads and feature lines), or to the batters
    const PVs = pavesOf(), pvRow = { name: 'DESIGN PAVEMENTS (TO SUBGRADE)', area: 0, cut: 0, fill: 0 };
    const rowAt = (x, y) => { if (PVs.length && PVs.some(v => SP.inPoly(v.pts, x, y))) return pvRow; if (!PG || !PG.own) return bat; const i = Math.round((x - PG.x0) / PG.cx), j = Math.round((y - PG.y0) / PG.cy); if (i < 0 || j < 0 || i >= PG.W || j >= PG.H) return bat; const k = j * PG.W + i; return PG.inside[k] && PG.own[k] >= 0 && rows[PG.own[k]] ? rows[PG.own[k]] : bat; };
    let cf = null, minCut = Infinity;
    const PGg = state.padGrid; if (PGg && (g === PGg || (g.W === PGg.W && g.H === PGg.H && g.x0 === PGg.x0 && g.y0 === PGg.y0 && g.cx === PGg.cx)) && padZe.E && padZe.E.length === g.Z.length) {   // the pads on their own: their grid and the existing ground under it are already worked out
      const c = g.cx, A = c * c, D = new Float32Array(g.W * g.H).fill(NaN); let cut = 0, fill = 0, aCut = 0, aFill = 0, area = 0;
      for (let j = 0; j < g.H; j++) for (let i = 0; i < g.W; i++) { const k = j * g.W + i, z = g.Z[k], e = padZe.E[k]; if (!(z === z) || !(e === e)) continue; const d = z - e; D[k] = d; area += A;
        const x = g.x0 + i * c, y = g.y0 + j * c, r = rowAt(x, y); r.area += A; if (d > tol) { fill += d * A; aFill += A; r.fill += d * A; } else if (d < -tol) { cut += -d * A; aCut += A; r.cut += -d * A; if (z < minCut) minCut = z; } }
      cf = { x0: g.x0 - c / 2, y0: g.y0 - c / 2, c, W: g.W, H: g.H, D, cut, fill, net: fill - cut, aCut, aFill, area, tol };
    } else {   // an imported design surface (with or without pads): worked out on a coarser grid
      const SL = zeSL(); if (SL.length) SP.applySurfaces(m, SL); cf = SP.cutFill(m, SL, g, { tol, maxCells: 20000 }); if (!cf) return null;
      for (let j = 0; j < cf.H; j++) for (let i = 0; i < cf.W; i++) { const d = cf.D[j * cf.W + i]; if (!(d === d)) continue; const x = cf.x0 + (i + 0.5) * cf.c, y = cf.y0 + (j + 0.5) * cf.c, A = cf.c * cf.c, r = rowAt(x, y); r.area += A;
        if (d > tol) r.fill += d * A; else if (d < -tol) { r.cut += -d * A; const z = SP.gridAt(g, x, y); if (z === z && z < minCut) minCut = z; } }
      if (!pads.length && !rows.length) bat.name = 'DESIGN SURFACE'; else if (state.design) bat.name = 'BATTERS AND IMPORTED DESIGN'; }
    const list = rows.filter(r => r.area > 0).concat(pvRow.area > 0 ? [pvRow] : [], bat.area > 0 ? [bat] : []), total = list.reduce((a, r) => ({ area: a.area + r.area, cut: a.cut + r.cut, fill: a.fill + r.fill }), { area: 0, cut: 0, fill: 0 });
    earthCache = { key, cf, tab: { rows: list, total, ass: minCut < 5, minCut, ew: !!DE.ew } }; return earthCache;
  }
  // the Earthworks panel: each pad (its corner levels, raise or lower it, its batter) and each wall (its length and heights, its labels)
  let earthKey = '';
  // the design surfaces' actions (the Earthworks panel, the right-click menus)
  const undoP = () => { if (window.__undoPush) window.__undoPush(); };
  const itemsTxt = L => { const np = L.filter(x => x.pad).length, nf = L.length - np; return [np ? np + ' pad' + (np === 1 ? '' : 's') : '', nf ? nf + ' feature line' + (nf === 1 ? '' : 's') : ''].filter(Boolean).join(' and ') || 'nothing'; };
  const numOf = t => { const n = parseFloat(String(t).replace(/[^0-9.+\-]/g, '')); return isFinite(n) ? n : null; };
  window.__surfNewAsk = () => { const n0 = (() => { const L = state.surfs || []; let n = L.length + 1; while (L.some(x => x.name === 'Design surface ' + n)) n++; return 'Design surface ' + n; })();
    window.__askText('New design surface', [['Name', n0]], v => { const t = String(v[0] || '').trim() || n0; undoP(); const sf = surfNew(t); state.surfCur = sf.id; earthKey = ''; renderSoon(); setStatus(t + ' made: new pads and feature lines go on it.', 'ok'); }); };
  window.__surfRename = id => { const sf = (state.surfs || []).find(x => x.id === id); if (!sf) return; window.__askText('Rename the design surface', [['Name', sf.name]], v => { const t = String(v[0] || '').trim(); if (!t || t === sf.name) return; undoP(); sf.name = t; earthKey = ''; renderSoon(); }); };
  window.__surfMove = (id, dz) => { if (!dz) { setStatus('Type how far to raise or lower it (m).', 'warn'); return; } const L = surfItems().filter(x => x.surf === id); if (!L.length) { setStatus(surfName(id) + ' has no pads or feature lines to move.', 'warn'); return; }
    undoP(); for (const x of L) x.z = SP.z3Of(x).map(z => +(z + dz).toFixed(3)); renderSoon('Moving the surface…'); const np = L.filter(x => x.pad).length, nf = L.length - np; setStatus(surfName(id) + (dz > 0 ? ' raised' : ' lowered') + ' by ' + Math.abs(dz).toFixed(3) + ' m (' + [np ? np + ' pad' + (np === 1 ? '' : 's') : '', nf ? nf + ' feature line' + (nf === 1 ? '' : 's') : ''].filter(Boolean).join(' and ') + ').', 'ok'); };
  window.__surfMoveAsk = id => window.__askText('Raise or lower ' + surfName(id), [['By how much (m): + raises it, – lowers it', '0.10', 0.1]], v => { const n = numOf(v[0]); if (n) window.__surfMove(id, n); });
  window.__surfMoveTo = async sid => { const x = (state.shapes || []).find(y => String(y.id) === String(sid)); if (!x) return; const L = surfList();
    const r = await window.__ask('Move to a design surface', 'Which design surface should this ' + (x.pad ? 'pad' : 'feature line') + ' be on? (Now on ' + surfName(x.surf) + '.)', L.map(sf => ({ label: sf.name + (sf.id === x.surf ? '  (now)' : ''), value: sf.id, primary: sf.id === x.surf })).concat([{ label: 'A new design surface…', value: '+' }])); if (!r) return;
    if (r.value === '+') { window.__askText('New design surface', [['Name', 'Design surface ' + (L.length + 1)]], v => { const t = String(v[0] || '').trim(); if (!t) return; undoP(); const sf = surfNew(t); x.surf = sf.id; earthKey = ''; renderSoon(); setStatus('Moved onto ' + t + '.', 'ok'); }); return; }
    if (r.value === x.surf) return; undoP(); x.surf = r.value; earthKey = ''; renderSoon(); setStatus('Moved onto ' + surfName(r.value) + '.', 'ok'); };
  window.__surfPasteAsk = async id => { const L = surfList(), sf = L.find(x => x.id === id); if (!sf) return; const reach = (a, b, seen) => { if (a === b) return true; seen = seen || new Set(); if (seen.has(a)) return false; seen.add(a); const A = L.find(x => x.id === a); return !!A && (A.paste || []).some(p2 => reach(p2, b, seen)); };
    const C = L.filter(x => x.id !== id && !(sf.paste || []).includes(x.id) && !reach(x.id, id)); if (!C.length) { setStatus(L.length < 2 ? 'There is no other design surface to paste into ' + sf.name + '. Make one first (New design surface).' : 'None of the other design surfaces can be pasted into ' + sf.name + ': they are in it already, or it is pasted into them.', 'warn'); return; }
    const r = await window.__ask('Paste a surface into ' + sf.name, 'Wherever the surface you pick has a level (its pads, feature lines and batters), it is used in ' + sf.name + ' in place of its own. Pick the surface to paste in:', C.map(x => ({ label: x.name, value: x.id }))); if (!r) return;
    const w = await window.__ask('Paste ' + surfName(r.value) + ' into ' + sf.name, 'Keep ' + surfName(r.value) + ' in the design on its own as well? (Its pads and lines stay on it either way.)', [{ label: 'Leave it in the design', value: 'keep', primary: true }, { label: 'Take it out of the design (only pasted)', value: 'off' }]); if (!w) return;
    undoP(); sf.paste = (sf.paste || []).concat([r.value]); if (w.value === 'off') { const t = L.find(x => x.id === r.value); if (t) t.on = false; } earthKey = ''; renderSoon('Pasting the surface…'); setStatus(surfName(r.value) + ' pasted into ' + sf.name + '.', 'ok'); };
  window.__surfDel = async id => { const L = surfList(), sf = L.find(x => x.id === id); if (!sf) return; const items = surfItems().filter(x => x.surf === id), others = L.filter(x => x.id !== id);
    const ch = items.length ? [{ label: 'Delete it and its ' + itemsTxt(items), value: 'all' }].concat(others.length ? [{ label: 'Delete it, moving them onto ' + others[0].name, value: 'move', primary: true }] : []) : [{ label: 'Delete it', value: 'all', primary: true }];
    const r = await window.__ask('Delete ' + sf.name, items.length ? sf.name + ' has ' + itemsTxt(items) + ' on it.' : sf.name + ' is empty.', ch); if (!r) return;
    undoP(); if (r.value === 'move') for (const x of items) x.surf = others[0].id; else state.shapes = state.shapes.filter(x => !items.includes(x));
    state.surfs = L.filter(x => x.id !== id); for (const x of state.surfs) if (x.paste) x.paste = x.paste.filter(p2 => p2 !== id); if (state.surfCur === id) state.surfCur = (state.surfs[0] || {}).id; earthKey = ''; renderSoon(); setStatus(sf.name + ' deleted.', 'ok'); };
  window.__surfDup = id => { const sf = (state.surfs || []).find(x => x.id === id); if (!sf) return;
    window.__askText('Duplicate ' + sf.name, [['Name of the copy', sf.name + ' copy'], ['Raise (+) or lower (–) the copy by (m)', '0.00', 0.1]], v => { const t = String(v[0] || '').trim() || sf.name + ' copy', dz = numOf(v[1]) || 0; undoP();
      const nf = surfNew(t); nf.on = false; nf.paste = (sf.paste || []).slice(); if (sf.bnd) nf.bnd = sf.bnd.map(q => q.slice()); const L = surfItems().filter(x => x.surf === id);
      for (const x of L) { const c = JSON.parse(JSON.stringify(x)); c.id = state.shapeSeq++; c.surf = nf.id; c.z = SP.z3Of(x).map(z => +(z + dz).toFixed(3)); delete c.auto; state.shapes.push(c); }
      earthKey = ''; renderSoon('Duplicating the surface…'); setStatus(t + ' made: a copy of ' + sf.name + (dz ? ', ' + (dz > 0 ? 'raised ' : 'lowered ') + Math.abs(dz).toFixed(3) + ' m' : '') + ' (' + (() => { const np = L.filter(x => x.pad).length, nf = L.length - np; return [np ? np + ' pad' + (np === 1 ? '' : 's') : '', nf ? nf + ' feature line' + (nf === 1 ? '' : 's') : ''].filter(Boolean).join(' and ') || 'nothing on it'; })() + '). It is not in the design yet: tick In the design on its card to use it, or export it.', 'ok'); }); };
  window.__surfBnd = async id => { const sf = (state.surfs || []).find(x => x.id === id); if (!sf) return;
    const r = await window.__ask('Boundary for ' + sf.name, 'The surface is kept inside the boundary only (its pads, lines and batters are cut off at it).', [{ label: 'Draw the boundary', value: 'draw', primary: true }, { label: 'Use a polygon on the plan (click it)', value: 'pick' }].concat(sf.bnd ? [{ label: 'Remove the boundary', value: 'off' }] : [])); if (!r) return;
    if (r.value === 'off') { undoP(); delete sf.bnd; earthKey = ''; renderSoon(); setStatus(sf.name + ': boundary removed.', 'ok'); return; }
    if (r.value === 'draw') { state.sbndFor = id; if (window.__setTool) window.__setTool('sbnd'); return; }
    state.sbPick = id; $('plan').classList.add('picking'); setStatus('Click inside the polygon (a polygon, rectangle, pad, closed feature line or pavement) to use as the boundary of ' + sf.name + '. Esc cancels.', 'ok'); };
  window.__surfDxf = async id => { padSync(); if (id === 'ew') { const E = ewEff(); if (!E) { setStatus('There is no earthworks surface: draw a design pavement first.', 'warn'); return; } const r = SP.surfFacesDxf(E.grid, 'Earthworks surface'); if (!r || !r.faces) { setStatus('Nothing to export.', 'warn'); return; }
      const c = await saveCad(r.text, 'Earthworks_surface_3DFACES'); setStatus('Earthworks surface exported as ' + c.ext.toUpperCase() + ': ' + r.faces.toLocaleString('en-AU') + ' 3D faces on layer ' + r.layer + ' (MGA, metres).', 'ok'); return; }
    const g = (state.surfGrids || {})[id]; if (!g) { setStatus(surfName(id) + ' has no surface to export yet: draw a pad or a feature line on it.', 'warn'); return; }
    const r = SP.surfFacesDxf(g, surfName(id)); if (!r || !r.faces) { setStatus('Nothing to export for ' + surfName(id) + '.', 'warn'); return; }
    const c = await saveCad(r.text, (surfName(id).replace(/[^A-Za-z0-9_-]+/g, '_') || 'design_surface') + '_3DFACES'); setStatus(surfName(id) + ' exported: ' + r.faces.toLocaleString('en-AU') + ' 3D faces on layer ' + r.layer + ' (MGA, metres).', 'ok'); };
  function renderEarth() {
    const box = $('earthBox'); if (!box) return; const m = state.model, pads = state.shapes.filter(x => x.pad && x.pts && x.pts.length >= 3), fls = state.shapes.filter(x => x.fl && x.pts && x.pts.length >= 2), walls = state.shapes.filter(x => x.wall && x.pts && x.pts.length >= 2);
    const SFL = surfList(), PVL = pavesOf(), key = JSON.stringify([pads.map(p => [p.id, p.pts.length, p.z, p.bat, p.surf]), fls.map(f => [f.id, f.pts.length, f.z, f.surf]), PVL.map(v => [v.id, v.pd, v.pts.length]), SFL, state.surfCur, walls.map(w => [w.id, w.pts, (w.wl || []).length]), padCache.key && padCache.key.length]); if (key === earthKey || box.contains(document.activeElement)) return; earthKey = key;
    box.innerHTML = ''; const el = (t, a, kids) => { const e = document.createElement(t); for (const k in a || {}) { if (k === 'text') e.textContent = a[k]; else e.setAttribute(k, a[k]); } for (const c of kids || []) if (c) e.appendChild(c); return e; };
    const set = (id, fn) => window.__catSet(id, fn), num = v => { const n = parseFloat(String(v).replace(/[^0-9.+\-]/g, '')); return isFinite(n) ? n : null; }, btn = (t, fn, title) => { const b = el('button', { class: 'btn sm', type: 'button', text: t }); if (title) b.title = title; b.onclick = fn; return b; };
    const SL = zeSL(), zeF = (x, y) => m ? SP.surfLevel(m, SL, x, y) : null, rng = Z => Math.min(...Z).toFixed(2) + (Math.max(...Z) - Math.min(...Z) > 0.005 ? '–' + Math.max(...Z).toFixed(2) : '');
    // the design surfaces: the current one (where new pads and feature lines go), a new one, and a card for each
    const cur = surfCur(), top = el('div', { class: 'eaRow eaSurfTop' }), sel = el('select', { title: 'New pads and feature lines go on this design surface' });
    for (const sf of SFL) { const o = el('option', { value: sf.id, text: sf.name }); if (sf.id === cur.id) o.selected = true; sel.appendChild(o); }
    sel.onchange = () => { state.surfCur = sel.value; earthKey = ''; renderEarth(); setStatus('New pads and feature lines now go on ' + surfName(sel.value) + '.', 'ok'); };
    top.append(el('span', { text: 'Current surface' }), sel, btn('New design surface…', () => window.__surfNewAsk()));
    box.appendChild(top);
    for (const sf of SFL) {
      const P = pads.filter(p => p.surf === sf.id), F = fls.filter(f => f.surf === sf.id), pasted = (sf.paste || []).filter(id => SFL.some(x => x.id === id));
      const card = el('div', { class: 'eaCard eaSurf' + (sf.id === cur.id ? ' cur' : '') }), on = el('input', { type: 'checkbox', title: 'Use this surface in the design (contours, sections, cut and fill)' }); on.checked = sf.on !== false;
      on.onchange = () => { if (window.__undoPush) window.__undoPush(); sf.on = on.checked; renderSoon(); };
      const nmB = el('b', { text: sf.name, title: 'Double-click to rename', style: 'cursor:text' }); nmB.ondblclick = () => window.__surfRename(sf.id);
      card.appendChild(el('div', { class: 'eaHead' }, [nmB, el('span', { text: ' · ' + P.length + ' pad' + (P.length === 1 ? '' : 's') + ', ' + F.length + ' feature line' + (F.length === 1 ? '' : 's') + (sf.id === cur.id ? ' · current' : '') }), el('label', { class: 'eaOn' }, [on, el('span', { text: 'In the design' })])]));
      const ri = el('input', { type: 'number', step: '0.05', value: '0.10', style: 'width:64px' });
      card.appendChild(el('div', { class: 'eaRow' }, [el('span', { text: 'Move by (m)' }), ri, btn('Raise', () => window.__surfMove(sf.id, Math.abs(num(ri.value) || 0))), btn('Lower', () => window.__surfMove(sf.id, -Math.abs(num(ri.value) || 0)))]));
      card.appendChild(el('div', { class: 'eaRow' }, [sf.id === cur.id ? null : btn('Make current', () => { state.surfCur = sf.id; earthKey = ''; renderEarth(); setStatus('New pads and feature lines now go on ' + sf.name + '.', 'ok'); }, 'New pads and feature lines go on this surface'),
        btn('Rename…', () => window.__surfRename(sf.id)), btn('Duplicate…', () => window.__surfDup(sf.id), 'A copy of this surface (its pads and feature lines), raised or lowered by an amount'), btn(sf.bnd ? 'Boundary ✓…' : 'Boundary…', () => window.__surfBnd(sf.id), 'Keep this surface inside a polygon'), btn('Paste a surface in…', () => window.__surfPasteAsk(sf.id), 'Paste another design surface into this one: wherever that one has a level, it is used'),
        btn('3D faces (DWG)', () => window.__surfDxf(sf.id), 'Export this design surface as 3D faces in a DWG (a DXF if "as DXF instead" is ticked in Export)'), btn('Delete', () => window.__surfDel(sf.id))]));
      if (pasted.length) card.appendChild(el('div', { class: 'eaRow eaPaste' }, [el('span', { text: 'Pasted in: ' })].concat(...pasted.map(id => [el('b', { text: surfName(id) }), btn('×', () => { if (window.__undoPush) window.__undoPush(); sf.paste = (sf.paste || []).filter(x => x !== id); renderSoon(); }, 'Take this pasted surface out again')]))));
      P.forEach(p => { const Z = SP.padZ(p), A = (() => { const Q = SP.padGeom(p).pts; let a = 0; for (let i = 0; i < Q.length; i++) { const q = Q[i], r = Q[(i + 1) % Q.length]; a += q[0] * r[1] - r[0] * q[1]; } return Math.abs(a / 2); })();
        const it = el('details', { class: 'eaItem' }); it.appendChild(el('summary', { text: 'Pad · ' + Math.round(A) + ' m² · RL ' + rng(Z) + ' · 1:' + (+p.bat || 2) }));
        const bi = el('input', { type: 'number', min: '0.2', max: '50', step: '0.5', value: String(+p.bat || 2), style: 'width:60px' }); bi.onchange = () => { const v = num(bi.value); if (v == null || v < 0.2 || v > 50) return; set(p.id, x => { x.bat = +v.toFixed(2); }); };
        const tb = el('div', { class: 'eaCorners' }); Z.forEach((z, i) => { const zi = el('input', { type: 'number', step: '0.01', value: z.toFixed(2), style: 'width:76px' }), e0 = zeF(p.pts[i][0], p.pts[i][1]);
          zi.onchange = () => { const v = num(zi.value); if (v == null) return; set(p.id, x => { const zz = SP.padZ(x); zz[i] = +v.toFixed(3); x.z = zz; }); };
          tb.appendChild(el('label', {}, [el('span', { text: 'Corner ' + (i + 1) + ' RL' }), zi, el('small', { text: e0 != null ? (z - e0 >= 0 ? ' fill ' : ' cut ') + Math.abs(z - e0).toFixed(2) : '' })])); });
        it.append(el('div', { class: 'eaRow' }, [el('span', { text: 'Batters 1:' }), bi]), tb, el('div', { class: 'eaRow' }, [btn('Make flat…', () => window.__askText('Pad level', [['One finished level for every corner (m AHD)', (Z.reduce((a, b) => a + b, 0) / Z.length).toFixed(2)]], v => { const n2 = num(v[0]); if (n2 == null) return; set(p.id, x => { x.z = x.pts.map(() => +n2.toFixed(3)); }); })),
          btn('Select', () => { if (window.__selectShape) window.__selectShape(p.id); }), btn('Move to…', () => window.__surfMoveTo(p.id)), btn('Delete', () => { if (window.__undoPush) window.__undoPush(); state.shapes = state.shapes.filter(x => x !== p); renderSoon(); })]));
        card.appendChild(it); });
      F.forEach(f => { const Z = SP.flZ(f), it = el('details', { class: 'eaItem' }); it.appendChild(el('summary', { text: 'Feature line · ' + f.pts.length + ' vertices · ' + SP.pathLen(SP.flClosed(f) ? f.pts.concat([f.pts[0]]) : f.pts).toFixed(1) + ' m · RL ' + rng(Z) }));
        const tb = el('div', { class: 'eaCorners' }); Z.forEach((z, i) => { const zi = el('input', { type: 'number', step: '0.01', value: z.toFixed(3), style: 'width:80px' });
          zi.onchange = () => { const v = num(zi.value); if (v == null) return; set(f.id, x => { const zz = SP.flZ(x); zz[i] = +v.toFixed(3); x.z = zz; }); };
          tb.appendChild(el('label', {}, [el('span', { text: 'Vertex ' + (i + 1) + ' RL' }), zi])); });
        it.append(tb, el('div', { class: 'eaRow' }, [btn('Select', () => { if (window.__selectShape) window.__selectShape(f.id); }), btn('Move to…', () => window.__surfMoveTo(f.id)), btn('Delete', () => { if (window.__undoPush) window.__undoPush(); state.shapes = state.shapes.filter(x => x !== f); renderSoon(); })]));
        card.appendChild(it); });
      if (!P.length && !F.length && !pasted.length) card.appendChild(el('p', { class: 'hint', text: 'Nothing on it yet. Draw a pad or a feature line while it is the current surface, or move one onto it.' }));
      box.appendChild(card); }
    if (PVL.length) {   // the design pavements, and the earthworks surface they make
      const card = el('div', { class: 'eaCard' }); card.appendChild(el('div', { class: 'eaHead' }, [el('b', { text: 'Design pavements' }), el('span', { text: ' · ' + PVL.length })]));
      PVL.forEach((v, i) => { const di = el('input', { type: 'number', min: '10', max: '3000', step: '25', value: String(Math.round((+v.pd || 0.3) * 1000)), style: 'width:70px' }); di.onchange = () => { const n = num(di.value); if (!(n > 0)) return; set(v.id, x => { x.pd = +(n / 1000).toFixed(3); }); };
        card.appendChild(el('div', { class: 'eaRow' }, [el('span', { text: 'Pavement ' + (i + 1) + ' depth (mm)' }), di, btn('Select', () => { if (window.__selectShape) window.__selectShape(v.id); }), btn('Delete', () => { undoP(); state.shapes = state.shapes.filter(x => x !== v); renderSoon(); })])); });
      box.appendChild(card);
      const ew = el('div', { class: 'eaCard eaSurf' }); ew.appendChild(el('div', { class: 'eaHead' }, [el('b', { text: 'Earthworks surface' }), el('span', { text: ' · made for you' })]));
      ew.appendChild(el('p', { class: 'hint', text: 'The design surface outside the pavements, and the underside of the pavements inside them (the existing ground less the depth where there is no design surface). The earthworks quantities and the cut / fill are to it.' }));
      ew.appendChild(el('div', { class: 'eaRow' }, [btn('3D faces (DWG)', () => window.__surfDxf('ew'), 'Export the earthworks surface as 3D faces in a DWG (a DXF if "as DXF instead" is ticked in Export)')])); box.appendChild(ew); }
    if (!walls.length) return;
    const padsG = pads.map(SP.padGeom); walls.forEach((w, n) => { const L = SP.pathLen(w.pts), hs = []; for (let i = 0; i <= 20; i++) { const at = SP.pathAt(w.pts, L * i / 20), h = SP.wallHeightAt(padsG, zBaseOf(m, SL), at.p[0], at.p[1]); if (h) hs.push(Math.abs(h.h)); }
      const card = el('div', { class: 'eaCard' }); card.appendChild(el('div', { class: 'eaHead' }, [el('b', { text: 'Retaining wall ' + (n + 1) }), el('span', { text: ' · ' + L.toFixed(1) + ' m' + (hs.length ? ' · height ' + Math.min(...hs).toFixed(2) + '–' + Math.max(...hs).toFixed(2) + ' m' : ' · not beside a pad') })]));
      const rs = el('button', { class: 'btn sm', type: 'button', text: 'Put the height labels back' }), sel = el('button', { class: 'btn sm', type: 'button', text: 'Select' }), del = el('button', { class: 'btn sm', type: 'button', text: 'Delete' });
      rs.onclick = () => set(w.id, x => { x.wl = SP.wallLabelsDefault(x.pts); }); sel.onclick = () => { if (window.__selectShape) window.__selectShape(w.id); }; del.onclick = () => { if (window.__undoPush) window.__undoPush(); state.shapes = state.shapes.filter(x => x !== w); renderSoon(); };
      card.appendChild(el('div', { class: 'eaRow' }, [rs, sel, del])); box.appendChild(card); });
  }
  // what each plan shows: the Existing site plan has the existing and external catchments and leaves out the proposed lots and proposed services; every other plan has
  // the proposed and external catchments (existing catchments only appear on the Existing site plan)
  function onThisPlan(x) {
    if (x.cat) { const k = SP.catKind(x); return state.preset === 'exsite' ? k !== 'pr' : k !== 'ex'; }
    if (state.preset === 'exsite' && (x.plb || x.psvc)) return false; return true;
  }
  window.__onThisPlan = onThisPlan;
  // new lots get their own sewer and water connections. For each proposed lot and each service: an existing property connection that already reaches the lot is used
  // (with a callout saying it is retained); otherwise a proposed one is drawn from a main to the lot – a 100 mm sewer property connection ending 0.5 m inside the lot
  // (SEQ Code: 0.3 to 0.75 m in) 1.0 m from the downstream side boundary, and a 20 mm water property service with its meter 0.3 m from a side boundary (SEQ Code), each
  // square to the main where it can be. No connection is drawn through a neighbouring property: only through the road, or one of the other proposed lots if it has to.
  // They are made again when the lots change (any you have moved or edited are left as they are), and once made for a lot, deleting one is respected; the Recalculate
  // button in the tool palette makes them all again. A service whose mains are not loaded (or not near) is made when they are.
  const inRing = (r, x, y) => { let k = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const A = r[i], B = r[j]; if ((A[1] > y) !== (B[1] > y) && x < (B[0] - A[0]) * (y - A[1]) / (B[1] - A[1]) + A[0]) k = !k; } return k; };
  const nearOn = (p, c, d) => { const vx = d[0] - c[0], vy = d[1] - c[1], L2 = vx * vx + vy * vy || 1e-12, t = Math.max(0, Math.min(1, ((p[0] - c[0]) * vx + (p[1] - c[1]) * vy) / L2)); return [c[0] + vx * t, c[1] + vy * t]; };
  function mainSegs(m, cat) {   // the mains a property connection can come off (not the connections themselves, and not sewer rising mains)
    const segs = [], raw = m.svc && m.svc[cat];
    if (raw && raw.results) for (const r of raw.results) { const it = r.item; if (!it || it.drawn || it.thin || it.kind === 'point') continue;
      for (const ft of r.feats || []) { if (cat === 'sewer' && typeof it.dash === 'function') { let pr = false; try { pr = !!it.dash(ft.attributes || {}); } catch (e) { pr = false; } if (pr) continue; }   // a pressure (rising) main: no gravity connection
        for (const p of (ft.geometry && ft.geometry.paths) || []) for (let i = 1; i < p.length; i++) segs.push([p[i - 1], p[i]]); } }
    for (const x of state.shapes) if (x.usvc && x.usvc.cat === cat && x.usvc.kind === 'main' && x.pts) for (let i = 1; i < x.pts.length; i++) segs.push([x.pts[i - 1], x.pts[i]]);   // existing mains you drew in
    return segs;
  }
  function existingConn(m, cat, l, nbIn) {   // an existing property connection (GIS, or one you drew in) that already reaches this lot: where it ends at the lot, or null
    const ends = [], raw = m.svc && m.svc[cat];
    if (raw && raw.results) for (const r of raw.results) { const it = r.item; if (!it || it.drawn) continue;
      for (const ft of r.feats || []) { const a = ft.attributes || {}, g = ft.geometry; if (!g) continue;
        if (it.thin && (cat === 'sewer' || (it.pc ? it.pc(a) : false))) for (const p of g.paths || []) if (p.length >= 2) ends.push(p[0], p[p.length - 1]);
        else if (it.kind === 'point' && cat === 'water' && it.sym === 'meter' && g.x != null) ends.push([g.x, g.y]); } }
    for (const x of state.shapes) if (x.usvc && x.usvc.cat === cat && x.pts && !x.lotAuto) { if (x.usvc.kind === 'conn') ends.push(x.pts[0], x.pts[x.pts.length - 1]); else if (x.type === 'circle' && (x.usvc.sym === 'meter' || x.usvc.sym === 'io')) ends.push(x.pts[0]); }
    const R = l.ring, dEdge = p => { let d = Infinity; for (let i = 0; i < R.length; i++) { const q = nearOn(p, R[i], R[(i + 1) % R.length]); d = Math.min(d, Math.hypot(q[0] - p[0], q[1] - p[1])); } return d; };
    let best = null; for (const p of ends) { const inside = inRing(R, p[0], p[1]), d = dEdge(p); if (!(inside || (d < 0.6 && !nbIn(p)))) continue; if (!best || (inside && !best.inside) || d < best.d) best = { p, inside, d }; }
    return best ? best.p : null;
  }
  function lotConn(l, segs, cat, ctx) {   // where a new property connection goes for this lot, by the SEQ Code offsets, clear of the neighbours: { M (on the main), E (at the lot boundary), T (its end in the lot) }
    const R = l.ring, n = R.length, dSide = cat === 'water' ? 0.3 : 1.0, inLen = cat === 'water' ? 0.3 : 0.5, cands = [];
    for (let i = 0; i < n; i++) { const a = R[i], b = R[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2 * dSide + 0.4) continue; const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      let nx = -uy, ny = ux; if (!inRing(R, mid[0] + nx * 0.2, mid[1] + ny * 0.2)) { nx = -nx; ny = -ny; }
      for (const end of [0, 1]) { const c = end ? b : a, o = end ? a : b, E = end ? [b[0] - ux * dSide, b[1] - uy * dSide] : [a[0] + ux * dSide, a[1] + uy * dSide]; cands.push({ E, T: [E[0] + nx * inLen, E[1] + ny * inLen], c, o }); } }
    const clear = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.max(2, Math.ceil(L / 0.4)); let other = false; for (let j = 1; j < k; j++) { const t = j / k, x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t; if (ctx.nbIn([x, y])) return null; if (!other && ctx.others.some(r => r !== R && inRing(r, x, y))) other = true; } return { other }; };
    let best = null;
    for (const cd of cands) {
      const opts = []; for (const [c, d] of segs) { const q = nearOn(cd.E, c, d); opts.push(q); }   // square off each main first …
      opts.sort((A, B) => Math.hypot(A[0] - cd.E[0], A[1] - cd.E[1]) - Math.hypot(B[0] - cd.E[0], B[1] - cd.E[1])); let pick = null;
      for (const q of opts.slice(0, 6)) { const L = Math.hypot(q[0] - cd.E[0], q[1] - cd.E[1]); if (L > 120) break; const cl = clear(q, cd.E); if (cl) { pick = { q, L, other: cl.other }; break; } }
      if (!pick) for (const [c, d] of segs) { const L = Math.hypot(d[0] - c[0], d[1] - c[1]), k = Math.max(1, Math.ceil(L / 1.0)); for (let j = 0; j <= k; j++) { const q = [c[0] + (d[0] - c[0]) * j / k, c[1] + (d[1] - c[1]) * j / k], Lq = Math.hypot(q[0] - cd.E[0], q[1] - cd.E[1]); if (Lq > 120 || (pick && Lq >= pick.L)) continue; const cl = clear(q, cd.E); if (cl) pick = { q, L: Lq, other: cl.other }; } }   // … or the nearest point on a main it can reach
      if (!pick) continue;
      let sc = pick.L + (pick.other ? 8 : 0);
      if (cat === 'sewer' && ctx.zAt) { const zc = ctx.zAt(cd.c[0], cd.c[1]), zo = ctx.zAt(cd.o[0], cd.o[1]); if (zc != null && zo != null && zc > zo + 0.02) sc += 3; }   // 1.0 m from the downstream (lower) side boundary
      if (cat === 'water' && ctx.sewE && Math.hypot(cd.E[0] - ctx.sewE[0], cd.E[1] - ctx.sewE[1]) < 3) sc += 2.5;   // the water service on the other side from the sewer, where it can be
      if (!best || sc < best.sc) best = { sc, M: pick.q.map(v => +v.toFixed(3)), E: cd.E.map(v => +v.toFixed(3)), T: cd.T.map(v => +v.toFixed(3)), other: pick.other };
    }
    return best;
  }
  function lotSvcSync(force) {
    const m = state.model; if (!m || m.locality || !state.shapes) return false; const lots = plotsNow(), sig = JSON.stringify(lots.map(l => [l.ring.map(q => [+q[0].toFixed(2), +q[1].toFixed(2)]), l.name]));
    const LS = state.lotSvc || (state.lotSvc = { sig: null, done: [] }), untouched = x => x.lotAutoPts === JSON.stringify(x.pts), noteUntouched = u => u.lotAutoTxt === u.text; let changed = false;
    if (force || LS.sig !== sig) {   // the lots changed (or Recalculate): the connections made for the old lots go (unless you edited them – Recalculate takes those too), and are made again
      const n0 = state.shapes.length, u0 = state.userNotes.length; state.shapes = state.shapes.filter(x => !(x.lotAuto && (force || untouched(x)))); state.userNotes = state.userNotes.filter(u => !(u.lotAuto && (force || noteUntouched(u))));
      changed = state.shapes.length !== n0 || state.userNotes.length !== u0; LS.sig = sig; LS.done = []; }
    if (lots.length < 2) return changed;
    const subj = m.subject.ids, nb = (m.lots || []).filter(x => x.attributes && !subj.has(x.attributes.lotplan) && x.geometry && x.geometry.rings).map(x => { const rr = x.geometry.rings.filter(r => r.length >= 3); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const r of rr) for (const q of r) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); } return { rr, x0, y0, x1, y1 }; });
    const site = ((m.subject.outline && m.subject.outline.outer) || m.subject.rings || []).filter(r => r.length >= 3);
    const nbIn = p => { if (site.some(r => inRing(r, p[0], p[1]))) return false; for (const b of nb) { if (p[0] < b.x0 || p[0] > b.x1 || p[1] < b.y0 || p[1] > b.y1) continue; let k = false; for (const r of b.rr) if (inRing(r, p[0], p[1])) k = !k; if (k) return true; } return false; };   // inside a neighbouring lot (not the site, not the road)
    const SL = zeSL(), zAt = (x, y) => { try { return SP.surfLevel(m, SL, x, y); } catch (e) { return null; } }; if (SL.length) try { SP.applySurfaces(m, SL); } catch (e) { /* levels are only a preference */ }
    const tf = SP.makeTransform(m.plan), made = [], kept = [], none = [], boxOf = t => { const L = String(t).toUpperCase().split('\n'), te = 4.3 * (state.ts || 1); return [Math.max(...L.map(x => SP.helvW(x, te))) + te, (L.length - 1) * te * 1.3 + te * 1.72]; };   // a callout's box (sheet mm) at the default note size
    const obst = lots.map(l => { const q = tf(l.at[0], l.at[1]); return [q[0], q[1] + 1.5 * (state.ts || 1), SP.helvW(l.name, 4.4 * (state.ts || 1), true) + 4, 12 * (state.ts || 1)]; }).concat(state.userNotes.filter(u => !u.tb && u.off).map(u => { const q = tf(u.x, u.y), z = boxOf(u.text || ''); return [q[0] + u.off[0], q[1] + u.off[1], z[0], z[1]]; }));
    const callout = (k, at, l, text) => { const bx = boxOf(text), a = tf(at[0], at[1]), b = tf(l.at[0], l.at[1]); let vx = a[0] - b[0], vy = a[1] - b[1]; const vl = Math.hypot(vx, vy) || 1; vx /= vl; vy /= vl; const sg = /\|sewer$/.test(k) ? 1 : -1; let off = null;
      for (const dist of [30, 42, 56, 72, 90]) { for (const da of [0.55, 0.25, 0.9, 1.25, -0.1, 1.6]) { const ang = sg * da, ox = vx * Math.cos(ang) - vy * Math.sin(ang), oy = vx * Math.sin(ang) + vy * Math.cos(ang), cx = a[0] + ox * dist, cy = a[1] + oy * dist;   // the first spot, out from the lot, clear of the lot labels and the other callouts
          if (!obst.some(r => Math.abs(r[0] - cx) < (r[2] + bx[0]) / 2 + 1.5 && Math.abs(r[1] - cy) < (r[3] + bx[1]) / 2 + 1.5)) { off = [ox * dist, oy * dist]; break; } } if (off) break; }
      if (!off) off = [vx * 30, vy * 30]; obst.push([a[0] + off[0], a[1] + off[1], bx[0], bx[1]]);
      const u = { id: state.noteSeq++, text, x: +at[0].toFixed(3), y: +at[1].toFixed(3), off: [+off[0].toFixed(2), +off[1].toFixed(2)] }; Object.assign(u, JSON.parse(JSON.stringify(state.noteDef || {}))); u.ml = 'm0'; u.lotAuto = k; u.lotAutoTxt = text; state.userNotes.push(u); };
    const others = lots.map(l => l.ring);
    for (const l of lots) { let sewE = null; for (const cat of ['sewer', 'water']) {
      const k = l.key + '|' + cat; if (LS.done.includes(k)) continue; const raw = m.svc && m.svc[cat]; if (!raw && !state.shapes.some(x => x.usvc && x.usvc.cat === cat)) continue;   // that service is not loaded yet
      const ex = existingConn(m, cat, l, nbIn);
      if (ex) { callout(k, ex, l, cat === 'sewer' ? 'EXISTING SEWER PROPERTY CONNECTION\nTO BE RETAINED FOR ' + l.name : 'EXISTING WATER PROPERTY SERVICE\nTO BE RETAINED FOR ' + l.name); LS.done.push(k); kept.push(cat); changed = true; continue; }
      const segs = mainSegs(m, cat); if (!segs.length) continue; const g = lotConn(l, segs, cat, { nbIn, others, zAt, sewE }); if (!g) { if (!none.includes(cat)) none.push(cat); LS.done.push(k); continue; }
      if (cat === 'sewer') sewE = g.E;
      const mk = (type, pts, psvc) => { const x = { id: state.shapeSeq++, type, pts, col: 'red', w: 0.5, psvc, lotAuto: k }; x.lotAutoPts = JSON.stringify(x.pts); state.shapes.push(x); return x; };
      if (cat === 'sewer') mk('poly', [g.M, g.E, g.T], { cat: 'sewer', kind: 'conn', dia: 100, mat: 'PVC', noLabel: true });
      else { mk('poly', [g.M, g.E, g.T], { cat: 'water', kind: 'conn', dia: 20, mat: 'PE', noLabel: true }); mk('circle', [g.T, [g.T[0] + 0.3, g.T[1]]], { cat: 'water', sym: 'meter', label: '' }); }
      callout(k, g.T, l, cat === 'sewer' ? 'PROPOSED 100 mm SEWER PROPERTY CONNECTION\nTO ' + l.name : 'PROPOSED 20 mm WATER PROPERTY SERVICE\nAND METER TO ' + l.name);
      LS.done.push(k); made.push(cat); changed = true; } }
    if (made.length || kept.length || none.length) setTimeout(() => { const pv = (($('status') && $('status').textContent) || '').trim(), bits = [];
      if (made.length) bits.push('New ' + [...new Set(made)].join(' and ') + ' property connections drawn to the proposed lots (SEQ Code offsets from the side boundaries, clear of the neighbouring properties)');
      if (kept.length) bits.push('existing ' + [...new Set(kept)].join(' and ') + ' connections that already reach a lot are kept and called out');
      if (none.length) bits.push('no ' + none.join(' or ') + ' main could be reached without crossing a neighbouring property for some lots – draw those by hand');
      setStatus((/^Proposed lot boundary drawn/.test(pv) ? pv + ' ' : '') + bits.join('; ') + '.', none.length ? 'warn' : 'ok'); }, 120);
    return changed;
  }
  function lotSvcRecalc() {   // the Recalculate button: every connection made for the lots is made again (including any you moved or edited, and any you deleted)
    if (!state.model || state.model.locality) return; if (plotsNow().length < 2) { setStatus('There are no proposed lots yet: draw a proposed lot boundary across the site first.', 'warn'); return; }
    if (window.__undoPush) window.__undoPush(); lotSvcSync(true); renderSoon('Recalculating the lot connections…');
  }
  window.__lotSvcSync = lotSvcSync; window.__lotSvcRecalc = lotSvcRecalc;
  if ($('dPlbRecalc')) $('dPlbRecalc').addEventListener('click', lotSvcRecalc);
  // the proposed lots (the site cut by the proposed lot boundaries), in reading order across the sheet, each with its name: one typed for it (state.plotNames: a point
  // in the lot and its name) or PROPOSED LOT n, and the spot for its label
  let plotCache = { key: null, lots: [] };
  function plotsNow() {
    const m = state.model; if (!m || m.locality) return []; const L = state.shapes.filter(x => x.plb && x.pts && x.pts.length >= 2);
    const key = JSON.stringify([L.map(x => x.pts), state.plotNames || [], m.subject && m.subject.lotplan, m.plan && m.plan.theta]); if (plotCache.key === key) return plotCache.lots;
    const R = SP.propLots(m, L), th = (m.plan && m.plan.theta) || 0, c = Math.cos(th), sn = Math.sin(th), inR = (r, p) => { let k = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) k = !k; } return k; };
    const lots = R.map(r => { const at = SP.lotInterior ? SP.lotInterior([r.concat([r[0]])]) : null, a = at || r[0]; return { ring: r, at: a, sx: a[0] * c + a[1] * sn, sy: -a[0] * sn + a[1] * c }; });
    lots.sort((A, B) => Math.abs(A.sy - B.sy) > 15 ? B.sy - A.sy : A.sx - B.sx);   // top row first, then left to right (as it reads on the sheet)
    const used = new Set(); lots.forEach((l, i) => { const nm = (state.plotNames || []).find((e, j) => !used.has(j) && inR(l.ring, e.p) && (used.add(j) || true)); l.name = nm ? nm.name : 'PROPOSED LOT ' + (i + 1); l.typed = !!nm; l.key = 'L' + (i + 1); });
    plotCache = { key, lots }; return lots;
  }
  window.__plotsNow = plotsNow;
  function drawOpts() {
    if (state.model && !state.model.locality && $('bFit')) SP.applyBldgFit(state.model, $('bFit').checked);
    if (state.model && !state.model.locality) {   // structures changed: the hydrant hose route goes round them, so it is worked out again
      const m = state.model, st = (state.shapes || []).filter(x => x && x.struct && x.extB == null), hydU = (state.shapes || []).filter(x => x && x.usvc && x.usvc.cat === 'water' && x.pts && (x.type === 'circle' ? x.usvc.sym === 'hyd' : +x.usvc.cut > 0)).map(x => [x.type, x.pts, +x.usvc.cut || 0]);   // (roof areas brought in for external catchments are off the site: not in the way of the hose)
      const sig = JSON.stringify([!!state.bldHide, st.map(x => x.pts), hydU]);   // and the drawn-in hydrants, and the water mains that replace the GIS ones (and the hydrants beside them)
      if (m.structSig !== sig) { const first = m.structSig === undefined; m.structSig = sig; m.effBlds = !state.bldHide && !st.length ? null : (state.bldHide ? [] : (m.buildings || []).map(b => b.rings)).concat(st.map(x => [x.pts])); if (!first && m.hose && !m.hose.failed) m.hose = null; }
    }
    const dE = desEff(), eC = (() => { try { return earthCalc(); } catch (e) { console.error(e); return null; } })();
    return { surfBnd: (state.surfs || []).filter(x => x.bnd && x.bnd.length >= 3).map(x => ({ name: x.name, bnd: x.bnd })), earthTab: eC ? eC.tab : null, povl: povlOn(), povlOff: (state.povlOff || []).slice(), design: dE && dE.show !== false ? dE : null, padGrid: state.padGrid || null, zeAt: state.model ? ((m, SL) => (x, y) => SP.surfLevel(m, SL, x, y))(state.model, zeSL()) : null, zbAt: state.model && !state.model.locality && state.design ? zBaseOf(state.model, zeSL()) : null, cutfill: eC && eC.cf ? eC.cf : state.cutfill && state.cutfill.show ? state.cutfill.res : null, sections: state.sections || [], secDwg: (state.sections || []).map((x, i) => SP.dwgNo($('t_dwg').value, (state.layouts || [0]).length + (state.details || []).length + Math.floor(i / SP.SEC_PER_SHEET))), selSec: state.selSec, drn: state.drn && state.drn.pits && state.drn.pits.length && (!$('showDrn') || $('showDrn').checked) ? state.drn : null, drnLay: { names: !$('showDrnNames') || $('showDrnNames').checked, pipe: !$('showDrnPipe') || $('showDrnPipe').checked, ends: !!($('showDrnEnds') && $('showDrnEnds').checked) }, selDrn: state.selDrn, drnLevels: !$('dnLevels') || $('dnLevels').checked, drnK: APPN === 'Sandpit' ? 2 : 1, selDet: state.selDet, details: state.details, hoseOv: state.hoseOv, bldHide: !!state.bldHide, noteText: state.noteText, planType: state.planType, frame: state.frame, sideTable: state.sideTable, locDist: $('locDist').checked, redSite: $('redSite').checked, textScale: state.ts, legend: $('showLegend').checked, infoBox: $('showInfo').checked, drainBox: $('showDrainBox').checked, opacity: +$('opacity').value / 100, aerial: $('showAerial').checked, streets: $('showStreets').checked,
      bOffset: [+$('bx').value, +$('by').value], bScale: +$('bsc').value / 100, bRot: +$('brot').value, pan: [+$('panx').value, -$('pany').value], aerialOffset: [+$('aerx').value, +$('aery').value],
      contours: $('showContours').checked, contLabels: $('showContLabels').checked, contLabelMode: $('contLabelMode').value,
      easeHatch: APPN === 'Groundwork', numbers: $('numbers').checked, lotPlan: !!($('showLotPlan') && $('showLotPlan').checked), numOff: state.numOff || {}, cfOp: state.cfOp != null ? state.cfOp : 100, buildings: true, bldOff: !$('buildings').checked, kerbs: $('showKerbs').checked, easements: $('showEase').checked, flow: $('showFlow').checked, levels: $('showLevels').checked,
      drain: $('drainMode').checked && (!document.body.classList.contains('modeSI') || SP_PRESETS.has(state.preset)), drainCats: APPN === 'Sandpit' || $('drainMode').checked, impShow: APPN === 'Sandpit', services: { sewer: $('svcSewer').checked, water: $('svcWater').checked, storm: $('svcStorm').checked, power: $('svcPower').checked, ohpower: $('svcOverhead').checked, comms: !!($('svcComms') && $('svcComms').checked), gas: !!($('svcGas') && $('svcGas').checked) }, svcLabels: $('svcLabels').checked, svcFlow: !$('svcFlowArr') || $('svcFlowArr').checked, svcExt: $('svcExt').checked, hydAn: $('hydAn').checked, connNotes: $('connNotes').checked && !state.ms, boxOver: state.boxOver, noteOver: state.noteOver, tipOver: state.tipOver, shapes: state.shapes.filter(x => x && (x.imp || (x.cat && !x.ml) || x.struct || mlOn(x.ml)) && onThisPlan(x)), propLots: state.preset === 'exsite' ? [] : plotsNow(), mlayers: state.mlayers, userNotes: state.userNotes.filter(u => mlOn(u.ml) && (state.preset !== 'exsite' || !u.lotAuto)), overlays: state.model && !state.model.locality ? (state.ovs || []) : [], surfaces: window.__surfOpts ? window.__surfOpts() || undefined : undefined, survey: state.model && !state.model.locality && state.survey && state.survey.on ? (state.ovs || []).find(v => v.id === state.survey.id) || null : null };
  }

  // the aerial for a plan: fetched in tiles (from the middle out) and put together on a canvas. On screen (live) each tile is shown on the plan as it comes in.
  // Model space asks for less (the screen needs ~4 px a mm, not the 300 dpi of a print) in smaller tiles, and takes any part already fetched for the last
  // view at the same or better resolution from that photo instead of asking again – so moving about only fetches the strip that is new.
  async function fetchImagery(model, epoch, progress, opt) {
    opt = opt || {}; progress = progress || (() => {});
    const b = model.imgBBox, D = model.plan.D, ms = !!(model.plan && model.plan.ms);
    // paper pixels per mm: 4x the source imagery's own resolution, capped at 300 dpi (the source is only ~10 cm/pixel); model space 1.5x, from 3 to 8 px a mm
    const nativePpm = D / (10 * (epoch.res || 10));
    const ppm = ms ? SP.msPpm(D, epoch.res) : Math.min(300 / 25.4, Math.max(3, 4 * nativePpm));
    let wpx = Math.round((b[2] - b[0]) * 1000 / D * ppm), hpx = Math.round((b[3] - b[1]) * 1000 / D * ppm);
    const MAX = isSmall() ? 12e6 : 26e6;   // phones refuse canvases much beyond ~16 Mpx
    if (wpx * hpx > MAX) { const k = Math.sqrt(MAX / (wpx * hpx)); wpx = Math.round(wpx * k); hpx = Math.round(hpx * k); }
    const T = ms ? 512 : 1024;
    for (let i = 0; i < 60 && Math.ceil(wpx / T) * Math.ceil(hpx / T) > 20; i++) { wpx = Math.round(wpx * 0.96); hpx = Math.round(hpx * 0.96); }   // (20 aerial tiles at most a time, model space or sheet)
    // the photos already downloaded for this site and date, as fine as this one: model space takes its tiles from them where they cover it. A sheet always fetches
    // its own, at the highest resolution (model space's photo is too coarse for a printed sheet)
    const skey = aerSiteKey(model), wkid0 = model.subject.wkid, srcs = ms ? AER.list.filter(a => a.site === skey && a.epoch === epoch.id && a.wkid === wkid0) : [];
    const nx = Math.ceil(wpx / T), ny = Math.ceil(hpx / T);
    const cv = document.createElement('canvas'); cv.width = wpx; cv.height = hpx;
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, wpx, hpx);
    const jobs = [], gx = (b[2] - b[0]) / wpx, gy = (b[3] - b[1]) / hpx;   // ground metres a pixel
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const tx0 = i * T, tx1 = Math.min(wpx, tx0 + T), ty0 = j * T, ty1 = Math.min(hpx, ty0 + T);
      jobs.push({ tx0, tx1, ty0, ty1, bb: [b[0] + tx0 * gx, b[3] - ty1 * gy, b[0] + tx1 * gx, b[3] - ty0 * gy] });
    }
    // the order: a spiral out from the site (or from the view's middle when moving about) – the tile it is on, then ring by ring round it, each ring clockwise from the top
    const sc = (() => { const R = model.subject && model.subject.rings; if (opt.focus || !R || !R.length) return null; let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18; for (const r of R) for (const q of r) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; } return [(x0 + x1) / 2, (y0 + y1) / 2]; })();
    const fx = opt.focus ? opt.focus[0] : sc ? sc[0] : (b[0] + b[2]) / 2, fy = opt.focus ? opt.focus[1] : sc ? sc[1] : (b[1] + b[3]) / 2;
    const tw = T * gx, th = T * gy;
    for (const t of jobs) { const di = ((t.bb[0] + t.bb[2]) / 2 - fx) / tw, dj = ((t.bb[1] + t.bb[3]) / 2 - fy) / th; t.ring = Math.max(Math.round(Math.abs(di)), Math.round(Math.abs(dj))); t.ang = (Math.atan2(di, dj) + 2 * Math.PI) % (2 * Math.PI); }
    jobs.sort((p, q) => p.ring - q.ring || p.ang - q.ang);
    // the last photo (same date, as fine or finer): tiles wholly inside it are copied from it
    const P = opt.prev && opt.prev.cv && opt.prev.bbox && opt.prev.epoch === epoch.id ? opt.prev : null, pgx = P ? (P.bbox[2] - P.bbox[0]) / P.cv.width : 0, pgy = P ? (P.bbox[3] - P.bbox[1]) / P.cv.height : 0;
    const inside = (t, B) => t.bb[0] >= B[0] - 1e-6 && t.bb[1] >= B[1] - 1e-6 && t.bb[2] <= B[2] + 1e-6 && t.bb[3] <= B[3] + 1e-6;
    // a tile comes from an earlier photo when one covers it and is as fine: the last one (moving round model space) or a stored one (model space only)
    const fromPrev = t => { if (P && pgx <= gx * 1.15 && pgy <= gy * 1.15 && inside(t, P.bbox)) return { cv: P.cv, bbox: P.bbox, gx: pgx, gy: pgy };
      let best = null; for (const a of srcs) { if (!inside(t, a.bbox) || a.g > Math.max(gx, gy) * 1.15) continue; if (!best || a.g < best.g) best = a; }
      return best ? { cv: best.cv, bbox: best.bbox, gx: (best.bbox[2] - best.bbox[0]) / best.cv.width, gy: (best.bbox[3] - best.bbox[1]) / best.cv.height } : null; };
    let done = 0, copied = 0, holes = 0;   // holes: tiles left blank because the fetch was given up (the view moved on)
    const wkid = model.subject.wkid;
    // part of a tile from the imagery service: the ground box r (snapped to whole pixels of the tile), drawn where it falls in the photo
    async function fetchInto(r, px0, py0, pw, ph) {
      if (epoch.base) return baseInto(r, px0, py0, pw, ph);
      const q = new URLSearchParams({ bbox: r.join(','), bboxSR: String(wkid), imageSR: String(wkid), size: pw + ',' + ph, format: 'jpgpng', interpolation: 'RSP_BilinearInterpolation',
        mosaicRule: JSON.stringify({ mosaicMethod: 'esriMosaicLockRaster', lockRasterIds: [epoch.id], ascending: true, mosaicOperation: 'MT_FIRST' }), f: 'image' });
      let lastErr;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          if (opt.cancel && opt.cancel()) { holes++; return; }
          const res = await fetch(SP.SVC.img + '/exportImage?' + q.toString()); SP.logSrc(SP.SVC.img, res.ok);
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const blob = await res.blob();
          const bm = await createImageBitmap(blob);
          ctx.drawImage(bm, px0, py0, pw, ph);
          if (bm.close) bm.close();
          if (opt.live) aerLiveAdd(blob, r, opt.live);
          return;
        } catch (e) { lastErr = e; await new Promise(res => setTimeout(res, 600 * (attempt + 1))); }
      }
      throw new Error('Aerial imagery request failed (' + (lastErr && lastErr.message) + ')');
    }
    // the same part from the state basemap's ready-made tiles: the tiles covering it (at the zoom that matches the pixel size) are put together, then
    // set onto the MGA grid by the affine fit of the part's corners (exact to well under a pixel over a part this size)
    async function baseInto(r, px0, py0, pw, ph) {
      if (opt.cancel && opt.cancel()) { holes++; return; }
      const C = [[r[0], r[3]], [r[2], r[3]], [r[0], r[1]]].map(p => SP.mgaToMerc(p[0], p[1], wkid)), cosL = Math.cos(C[0][2] * Math.PI / 180);
      const W0 = 20037508.342789244, want = Math.max(gx, 0.01) / cosL; let z = Math.ceil(Math.log2(2 * W0 / 256 / want)); z = Math.max(1, Math.min(20, z));
      const res = 2 * W0 / 256 / Math.pow(2, z), mx = [C[0][0], C[1][0], C[2][0]], my = [C[0][1], C[1][1], C[2][1]], m4x = C[1][0] + C[2][0] - C[0][0], m4y = C[1][1] + C[2][1] - C[0][1];
      const X0 = Math.min(...mx, m4x), X1 = Math.max(...mx, m4x), Y0 = Math.min(...my, m4y), Y1 = Math.max(...my, m4y);
      const tx0 = Math.floor((X0 + W0) / res / 256), tx1 = Math.floor((X1 + W0) / res / 256), ty0 = Math.floor((W0 - Y1) / res / 256), ty1 = Math.floor((W0 - Y0) / res / 256);
      const tc = document.createElement('canvas'); tc.width = (tx1 - tx0 + 1) * 256; tc.height = (ty1 - ty0 + 1) * 256; const tg = tc.getContext('2d');
      const tiles = []; for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) tiles.push([tx, ty]);
      await Promise.all(tiles.map(async ([tx, ty]) => { const bm = await SP.baseTile(z, tx, ty); if (bm) tg.drawImage(bm, (tx - tx0) * 256, (ty - ty0) * 256); }));
      if (opt.cancel && opt.cancel()) { holes++; return; }
      // tile-canvas pixel of a Mercator point, then the affine taking the part's corners (top left, top right, bottom left) to the canvas
      const tp = c => [(c[0] + W0) / res - tx0 * 256, (W0 - c[1]) / res - ty0 * 256], A = tp(C[0]), B = tp(C[1]), D3 = tp(C[2]);
      // the destination: (0,0) at A, (pw,0) at B, (0,ph) at D3 – solve the inverse map (tile canvas -> part)
      const ux = (B[0] - A[0]) / pw, uy = (B[1] - A[1]) / pw, vx = (D3[0] - A[0]) / ph, vy = (D3[1] - A[1]) / ph, det = ux * vy - vx * uy;
      const ia = vy / det, ib = -uy / det, ic = -vx / det, id = ux / det, ie = -(ia * A[0] + ic * A[1]), iff = -(ib * A[0] + id * A[1]);
      const pc = document.createElement('canvas'); pc.width = pw; pc.height = ph; const pg = pc.getContext('2d'); pg.imageSmoothingQuality = 'high';
      pg.setTransform(ia, ib, ic, id, ie, iff); pg.drawImage(tc, 0, 0);
      ctx.drawImage(pc, px0, py0);
      if (opt.live) { const blob = await new Promise(rs => pc.toBlob(rs, 'image/jpeg', 0.9)); if (blob) aerLiveAdd(blob, r, opt.live); }
    }
    // the stored photo (as fine) that covers most of a tile (model space only)
    const overlapSrc = t => { let best = null, ba = 0; for (const a of srcs) { if (a.g > Math.max(gx, gy) * 1.15) continue;
        const w = Math.min(t.bb[2], a.bbox[2]) - Math.max(t.bb[0], a.bbox[0]), h = Math.min(t.bb[3], a.bbox[3]) - Math.max(t.bb[1], a.bbox[1]); if (w > gx && h > gy && w * h > ba) { ba = w * h; best = a; } }
      return best; };
    async function doTile(t) {
      const { tx0, tx1, ty0, ty1, bb } = t;
      const S0 = fromPrev(t);
      if (S0) {
        const sx = (bb[0] - S0.bbox[0]) / S0.gx, sy = (S0.bbox[3] - bb[3]) / S0.gy, sw = (bb[2] - bb[0]) / S0.gx, sh = (bb[3] - bb[1]) / S0.gy;
        ctx.drawImage(S0.cv, sx, sy, sw, sh, tx0, ty0, tx1 - tx0, ty1 - ty0); done++; copied++; progress(done, jobs.length); return;
      }
      const A = overlapSrc(t);
      if (A) {   // partly covered: copy the part that is there, fetch only the rest (the bands on the sides the photo does not reach)
        const px = x => Math.round(tx0 + (x - bb[0]) / gx), py = y => Math.round(ty0 + (bb[3] - y) / gy), agx = (A.bbox[2] - A.bbox[0]) / A.cv.width, agy = (A.bbox[3] - A.bbox[1]) / A.cv.height;
        const ix0 = Math.max(tx0, px(A.bbox[0])), ix1 = Math.min(tx1, px(A.bbox[2])), iy0 = Math.max(ty0, py(A.bbox[3])), iy1 = Math.min(ty1, py(A.bbox[1]));
        const gX = X => bb[0] + (X - tx0) * gx, gY = Y => bb[3] - (Y - ty0) * gy;
        ctx.drawImage(A.cv, (gX(ix0) - A.bbox[0]) / agx, (A.bbox[3] - gY(iy0)) / agy, (ix1 - ix0) * gx / agx, (iy1 - iy0) * gy / agy, ix0, iy0, ix1 - ix0, iy1 - iy0);
        const parts = [[tx0, ty0, tx1, iy0], [tx0, iy1, tx1, ty1], [tx0, iy0, ix0, iy1], [ix1, iy0, tx1, iy1]].filter(q => q[2] - q[0] >= 1 && q[3] - q[1] >= 1);
        await Promise.all(parts.map(q => fetchInto([gX(q[0]), gY(q[3]), gX(q[2]), gY(q[1])], q[0], q[1], q[2] - q[0], q[3] - q[1])));
        done++; copied += parts.length ? 0.5 : 1; progress(done, jobs.length); return;
      }
      await fetchInto(bb, tx0, ty0, tx1 - tx0, ty1 - ty0); done++; progress(done, jobs.length);
    }
    const pool = []; const workers = Math.min(5, jobs.length);
    let next = 0;
    for (let w = 0; w < workers; w++) pool.push((async () => { while (next < jobs.length) { const t = jobs[next++]; await doTile(t); } })());
    await Promise.all(pool);
    // a photo with blank tiles in it (given up part way, as the view moved on) is never kept to copy from: it left white gaps in later photos
    if (holes || (opt.cancel && opt.cancel())) return cv.toDataURL('image/jpeg', 0.88);
    fetchImagery.last = cv; fetchImagery.lastFor = model; fetchImagery.lastEpoch = epoch.id; fetchImagery.copied = copied; fetchImagery.total = jobs.length;
    if (copied < jobs.length || !srcs.length) aerKeep({ cv, bbox: b.slice(), epoch: epoch.id, wkid: wkid0, site: skey, g: Math.max(gx, gy), ms });
    return cv.toDataURL('image/jpeg', 0.88);
  }
