// ==============================================================================================================
// engine/20-drainage-analysis.js – Drainage analysis: catchments (roof, pavement, ground; proposed, existing and external), fraction impervious, peak flows at a point, and their drawing.
// ==============================================================================================================
// ---- drainage analysis: the subject site split into catchments - roof (the buildings), pavement (drawn by the person, or a first pass from the aerial), and ground (the pervious balance).
// Everything is worked out in sheet mm (the transform is a pure rotation / scale, so areas convert with one factor): a grid of sample points for the areas, scan lines for the hatching.
const DR_COL = { bld: '#1668e8', imp: '#e07b0c', bal: '#1b9a4b' }, DR_ALPHA = { bld: 0.30, imp: 0.34, bal: 0.22 };   // bld: roof areas, imp: pavement areas, bal: ground (the pervious balance)
const CAT = { line: '#0b4fd0', fill: '#1668e8', fa: 0.22, w: 1.0, dash: '5 2.4' };   // drawn drainage catchments: transparent blue hatch, thick dashed blue outline
const CATX = { line: '#7a1fd6', fill: '#a855f7', fa: 0.2, w: 1.0, dash: '5 2.4', aci: 190 };    // external catchments (outside the site, draining onto it): the same in purple (pavement areas are orange)
const CATE = Object.assign({}, CAT);   // existing catchments (the site as it is now): the same look as the proposed ones, only their names differ (EX01 …)
const isExtCat = s => !!s && !!s.cat && (!!s.ext || /^EXT\d/.test(s.name || ''));
const isExCat = s => !!s && !!s.cat && !isExtCat(s) && (!!s.exist || /^EX\d/.test(s.name || ''));
const catKind = s => isExtCat(s) ? 'ext' : isExCat(s) ? 'ex' : 'pr';   // a catchment is proposed (PR01 …), existing (EX01 …) or external (EXT01 …)
// Sandpit's work (the concept design) – pads, retaining walls, feature lines, design pavements, proposed lots and services, roof and pavement areas, proposed catchments: read only in Groundwork
// (Groundwork's own: markups, existing services traced in, hose lays, existing and external catchments and the roofs brought in with them)
const isSpShape = s => !!s && !!(s.pad || s.wall || s.fl || s.dpave || s.plb || s.psvc || s.imp || (s.struct && s.extB == null) || (s.cat && catKind(s) === 'pr'));
const spKindName = s => s.pad ? 'Earthworks pad' : s.wall ? 'Retaining wall' : s.fl ? 'Feature line' : s.dpave ? 'Design pavement' : s.plb ? 'Proposed lot boundary' : s.psvc ? 'New service' : s.imp ? 'Pavement area' : s.struct ? 'Roof area' : s.cat ? 'Proposed catchment' + (s.name ? ' ' + s.name : '') : 'Sandpit drawing';
const CAT_KIND = { pr: { pre: 'PR', name: 'Proposed catchment' }, ex: { pre: 'EX', name: 'Existing catchment' }, ext: { pre: 'EXT', name: 'External catchment' } };
// a catchment's look: the default (blue, or purple for an external one) with whatever the person changed in Properties: line colour (s.cl), fill colour
// (s.cfc: an index colour, or 'line'; a changed line colour carries to the fill unless the fill has its own), fill opacity (s.cfa), line weight (s.cw), solid line (s.clt)
// the flow path used for a catchment's time of concentration (Flows at a point): its label
const tcPathLabel = q => 'tc FLOW PATH ' + Math.round(+q.L || 0) + ' m' + (q.S != null ? ' @ ' + (+q.S * 100).toFixed(1) + '%' : '') + ' – tc ' + (+q.tc).toFixed(1) + ' min' + (q.tcSet ? ' (SET)' : '');
// the flows worked out at a point (Flows at a point): an icon at the point, and a callout with the flow for each storm
const qptAep = a => (Math.abs(a - Math.round(a)) < 0.01 ? Math.round(a) : (+a).toFixed(1)) + '% AEP';
const qptQ = Q => (Q * 1000 >= 1000 ? (+Q).toFixed(2) + ' m³/s' : Math.round(Q * 1000) + ' L/s');
function qptSvg(s, tf, TS, esc) {
  const q = s.qpt; if (!q || !q.pour) return ''; const [x, y] = tf(q.pour[0], q.pour[1]), k = Math.max(TS, 1.25), r = 4.0 * k, f2 = v => (+v).toFixed(2), nm = s.name || 'CATCHMENT';
  if (PG.mode === 'model') return `<circle class="qptA" data-id="${s.id}" cx="${f2(x)}" cy="${f2(y)}" r="0.05" fill="none" stroke="none"/>`;   // (model space: the icon and callout are drawn over the plan at screen size, so they stay the same size as you zoom)
  const tip = 'Peak flows (Rational Method) from ' + nm + ' – ' + (q.A / 1e4).toFixed(q.A < 1e5 ? 3 : 2) + ' ha, tc ' + (+q.tc).toFixed(1) + ' min: ' + (q.rows || []).map(w => qptAep(w[0]) + ' ' + qptQ(w[3])).join(', ') + '. Right-click for more.';
  let g = `<g data-layer="PR-DRAIN-FLOWS" class="qptIc" data-id="${s.id}"><title>${esc(tip)}</title>`;
  if (!q.hc) {   // the callout
    const fs = 2.6 * k, lh = fs * 1.38, pad = 1.3 * k, rows = q.rows || [], h1 = 'PEAK FLOWS FROM ' + String(nm).toUpperCase(), h2 = (q.A / 1e4).toFixed(q.A < 1e5 ? 3 : 2) + ' ha · FI ' + (+q.fi).toFixed(2) + ' · tc ' + (+q.tc).toFixed(1) + ' min' + (q.tcSet ? ' (SET)' : '');
    const live = PG.mode === 'model', xl = 'Export the data to Excel ›';
    const cw = t => String(t).length * 0.56 * fs, wl = Math.max(0, ...rows.map(w => cw(qptAep(w[0])))), wv = Math.max(0, ...rows.map(w => cw(qptQ(w[3])))), w = Math.max(cw(h1) * 1.08, cw(h2), wl + wv + 3 * k, live ? cw(xl) : 0) + 2 * pad, h = pad * 2 + lh * (2 + rows.length + (live ? 1.2 : 0)) + 0.6 * k;
    const D = [[1, -1], [1, 1], [-1, 1], [-1, -1]][(+q.cq || 0) % 4], cx = x + D[0] * r * 2.3, cy = y + D[1] * r * 2.3, x0 = D[0] > 0 ? cx : cx - w, y0 = D[1] < 0 ? cy - h : cy;
    g += `<path d="M${f2(x + D[0] * r * 0.72)} ${f2(y + D[1] * r * 0.72)}L${f2(cx)} ${f2(cy)}" stroke="#000" stroke-width="${f2(0.25 * k)}"/>`
      + `<rect x="${f2(x0)}" y="${f2(y0)}" width="${f2(w)}" height="${f2(h)}" fill="#fff" fill-opacity="0.94" stroke="#000" stroke-width="${f2(0.3 * k)}"/>`
      + `<rect x="${f2(x0)}" y="${f2(y0)}" width="${f2(w)}" height="${f2(pad + lh * 2 + 0.2 * k)}" fill="#0b3d91"/>`;
    const T = (tx, ty, t, o) => `<text x="${f2(tx)}" y="${f2(ty)}" font-family="Helvetica, Arial, sans-serif" font-size="${f2(o && o.fs || fs)}"${o && o.b ? ' font-weight="700"' : ''}${o && o.a ? ' text-anchor="' + o.a + '"' : ''} fill="${o && o.c || '#000'}">${esc(t)}</text>`;
    let ty = y0 + pad + fs * 0.95; g += T(x0 + pad, ty, h1, { b: 1, c: '#fff' }); ty += lh; g += T(x0 + pad, ty, h2, { c: '#fff', fs: fs * 0.92 }); ty += lh + 0.6 * k;
    for (const w2 of rows) { g += T(x0 + pad, ty, qptAep(w2[0])) + T(x0 + w - pad, ty, qptQ(w2[3]), { b: 1, a: 'end' }); ty += lh; }
    if (live) { ty += lh * 0.2; g += `<path d="M${f2(x0 + pad)} ${f2(ty - lh * 0.85)}H${f2(x0 + w - pad)}" stroke="#ccc" stroke-width="${f2(0.15 * k)}"/><g class="qptXl" data-id="${s.id}" style="cursor:pointer"><rect x="${f2(x0)}" y="${f2(ty - lh * 0.8)}" width="${f2(w)}" height="${f2(lh * 1.1)}" fill="#fff" fill-opacity="0"/>` + T(x0 + pad, ty, xl, { c: '#a4532c', b: 1 }) + '</g>'; }
  }
  // the icon: a blue disc with Q in it, ringed in white and black so it stands out on the aerial
  g += `<circle cx="${f2(x)}" cy="${f2(y)}" r="${f2(r * 1.28)}" fill="#fff" stroke="#000" stroke-width="${f2(0.3 * k)}"/><circle cx="${f2(x)}" cy="${f2(y)}" r="${f2(r)}" fill="#0b3d91"/>`
    + `<text x="${f2(x)}" y="${f2(y + r * 0.42)}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="${f2(r * 1.25)}" fill="#fff">Q</text></g>`;
  return g;
}
const hasTcPath = s => !!(s && s.cat && s.qpt && Array.isArray(s.qpt.path) && s.qpt.path.length >= 2);
const catSty = s => {
  const b = isExtCat(s) ? CATX : isExCat(s) ? CATE : CAT; if (!s || (!s.cl && !s.cfc && s.cfa == null && !s.cw && !s.clt)) return b;
  const line = (s.cl && MARK_COL[s.cl]) || b.line, fill = s.cfc === 'line' ? line : (s.cfc && MARK_COL[s.cfc]) || (s.cl ? line : b.fill);
  return { line, fill, fa: s.cfa != null && isFinite(+s.cfa) ? Math.min(1, Math.max(0, +s.cfa)) : b.fa, w: +s.cw > 0 ? +s.cw : b.w, dash: s.clt === 'solid' ? '' : b.dash, custom: true };
};
// the fraction impervious shown under a catchment's area (when ticked for it): the typed value, or the one worked out from the roofs and pavement
const catFiOf = (model, o, s) => { if (s.fi != null && s.fi !== '' && isFinite(+s.fi)) return +s.fi; const v = o && o._catFi && o._catFi.get(String(s.id)); if (v != null) return v; const c = ((model && model._cats) || []).find(x => String(x.id) === String(s.id)); return c ? c.fi : null; };
const polyClip = () => (typeof polygonClipping !== 'undefined' ? polygonClipping : (typeof require !== 'undefined' ? require('./polyclip.min.js') : null));
function drainCatch(model, o, tf, M) {
  const PC = polyClip(); if (!PC) return null;
  const D = model.plan.D, k2 = (D / 1000) * (D / 1000), shoe = r => { let a = 0; for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
  const polyArea = mp => { let a = 0; for (const P of mp) P.forEach((r, i) => { a += (i ? -1 : 1) * Math.abs(shoe(r)); }); return a; };
  const cl = r => { const q = r.map(p => [p[0], p[1]]); if (q.length && (q[0][0] !== q[q.length - 1][0] || q[0][1] !== q[q.length - 1][1])) q.push([q[0][0], q[0][1]]); return q; };
  const site = (subjOut(model).outer || []).filter(r => r.length >= 3).map(r => cl(r.map(q => tf(q[0], q[1])))); if (!site.length) return null;
  const bbOf = ps => { let a = 1e18, b = 1e18, c = -1e18, d = -1e18; for (const p of ps) { if (p[0] < a) a = p[0]; if (p[0] > c) c = p[0]; if (p[1] < b) b = p[1]; if (p[1] > d) d = p[1]; } return [a, b, c, d]; };
  const ringsB = [];   // the building outlines as drawn, including the person's nudge / scale / rotation of them (several rings per building: Esri gives the holes the opposite winding)
  if (o.buildings !== false && !o.bldHide && !o.bldOff && model.buildings && model.buildings.length) {
    const raw = model.buildings.map(b => b.rings.map(r => r.map(q => tf(q[0], q[1])))), bx = bbOf(raw.flat(2)), pv = [(bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2];
    const off = o.bOffset || [0, 0], sc = o.bScale || 1, rot = (o.bRot || 0) * Math.PI / 180, kk = 1000 / D, c = Math.cos(rot), s = Math.sin(rot);
    for (const rs of raw) ringsB.push(rs.map(r => r.map(p => { const dx = (p[0] - pv[0]) * sc, dy = (p[1] - pv[1]) * sc; return [off[0] * kk + pv[0] + dx * c - dy * s, -off[1] * kk + pv[1] + dx * s + dy * c]; })));
  }
  const safe = (fn) => { try { return fn(); } catch (e) { return []; } };
  const union = L => L.length ? safe(() => PC.union(...L.map(x => x))) : [];
  const bGeoms = [];
  for (const rs of ringsB) {
    let g = null, s0 = 0;
    rs.forEach((r, i) => { if (r.length < 3) return; const P = [cl(r)], sg = Math.sign(shoe(r)) || 1; if (!g) { g = [P]; s0 = sg; } else g = safe(() => sg === s0 ? PC.union(g, [P]) : PC.difference(g, [P])); });
    if (g && g.length) bGeoms.push(g);
  }
  for (const s of structList(o)) bGeoms.push([[cl(s.pts.map(q => tf(q[0], q[1])))]]);   // structures drawn or edited by the person
  const imp = (o.shapes || []).filter(s => s && s.imp && s.type === 'polygon' && s.pts && s.pts.length >= 3).map(s => [[cl(s.pts.map(q => tf(q[0], q[1])))]]);
  const S = site.map(r => [r]), Bu = union(bGeoms), Uu = union(imp);
  const bld = Bu.length ? safe(() => PC.intersection(S, Bu)) : [];
  const impR = Uu.length ? safe(() => PC.difference(PC.intersection(S, Uu), bld.length ? bld : [])) : [];
  let bal = S; if (bld.length) bal = safe(() => PC.difference(bal, bld)); if (impR.length) bal = safe(() => PC.difference(bal, impR));
  const total = polyArea(S) * k2; if (!(total > 0)) return null;
  const cats = [];   // the catchments drawn by the person: area, roof, pavement and ground (the balance) inside it, and the fraction impervious (roof + pavement; worked out, unless the person has set it)
  { const cs = (o.shapes || []).filter(s => s && s.cat && s.type === 'polygon' && s.pts && s.pts.length >= 3);
    if (cs.length) {
      const pavOnly = Uu.length ? (Bu.length ? safe(() => PC.difference(Uu, Bu)) : Uu) : [];
      for (const s of cs) {
        const poly = [[cl(s.pts.map(q => tf(q[0], q[1])))]], a = polyArea(poly); let ra = 0, pa = 0;
        if (a > 0) { if (Bu.length) ra = Math.min(a, polyArea(safe(() => PC.intersection(poly, Bu)))); if (pavOnly.length) pa = Math.min(a - ra, polyArea(safe(() => PC.intersection(poly, pavOnly)))); }
        const area = shapeArea(s), rf = a > 0 ? ra / a : 0, pf = a > 0 ? pa / a : 0, auto = rf + pf, man = s.fi != null && s.fi !== '' && isFinite(+s.fi);
        cats.push({ id: s.id, name: s.name || '', area, roof: rf * area, pav: pf * area, gnd: Math.max(0, 1 - auto) * area, imp: auto * area, fiAuto: auto, manual: man, fi: man ? Math.min(1, Math.max(0, +s.fi)) : auto });
      }
    } }
  const impAll = impR.length ? (bld.length ? safe(() => PC.union(bld, impR)) : impR) : bld;   // roof and pavement together: the impervious area
  const areas = { site: total, imp: polyArea(impAll) * k2, bal: polyArea(bal) * k2, bld: polyArea(bld) * k2, pav: polyArea(impR) * k2, added: polyArea(impR) * k2 }, fi = areas.imp / total;
  const geoms = { bld, imp: impR, bal };   // MultiPolygons in sheet mm: [polygon [ring (closed), hole ...]]
  const f = v => (+v).toFixed(2), g = [], NAME = { bld: 'ROOF', imp: 'PAVEMENT', bal: 'GROUND' };
  for (const key of ['bal', 'imp', 'bld']) {
    const mp = geoms[key]; if (!mp.length) continue;
    const d = mp.map(P => P.map(r => 'M' + r.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z').join('')).join('');
    g.push(`<path data-layer="EX-DRAIN-${NAME[key]}" d="${d}" fill="${DR_COL[key]}" fill-opacity="${DR_ALPHA[key]}" fill-rule="evenodd" stroke="none"/>`);
  }
  const c0 = subjectCentroid(model.subject.rings);
  return { areas, fi, geoms, cats, svg: g.length ? `<g id="drainhatch">${g.join('')}</g>` : '', cx: c0[0], cy: c0[1] };
}
const drainRows = dc => {   // the lines of the catchment box: { t: text, b: bold, col: swatch colour key }
  const A = v => (v < 10 ? v.toFixed(1) : String(Math.round(v))) + ' m²', a = dc.areas;
  return [{ t: 'DRAINAGE CATCHMENTS', b: true }, { t: 'SITE AREA  ' + A(a.site) }, { t: 'A  ROOF AREAS  ' + A(a.bld), col: 'bld' }, { t: 'B  PAVEMENT AREAS  ' + A(a.pav), col: 'imp' }, { t: 'C  GROUND (PERVIOUS BALANCE)  ' + A(a.bal), col: 'bal' },
    { t: 'FRACTION IMPERVIOUS (A + B)  ' + dc.fi.toFixed(2) + ' (' + Math.round(dc.fi * 100) + '%)', b: true }];
};
// the catchment box: styled like the legend (white, black border, black text), by default under the legend; the person can move and resize it (boxOver.drain)
function drainBoxGeom(dc, minW) {
  const fs = 5.4 * TS, hfs = 6.2 * TS, rh = 9.4 * TS, pad = 5, sw = 17 * TS, rows = drainRows(dc);
  const wTxt = Math.max(...rows.map((r, i) => helvW(r.t, i === 0 ? hfs : fs, !!r.b) + (r.col ? sw + 3 : 0)));
  const W = Math.max(wTxt + 2 * pad, +minW || 0), H = 2 * pad + rh * rows.length + 1;
  return { rows, fs, hfs, rh, pad, sw, x0: 0, y0: 0, x1: W, y1: H, W, H };
}
function drainBoxSvg(b) {
  const f = v => (+v).toFixed(2), sh = 6.4 * TS, body = [];
  b.rows.forEach((row, i) => {
    const by = b.y0 + b.pad + b.rh * i + b.rh * 0.68, tx = b.x0 + b.pad + (row.col ? b.sw + 3 : 0), fz = i === 0 ? b.hfs : b.fs;
    if (row.col) { const sy = by - sh + 0.9, cc = DR_COL[row.col]; body.push(`<rect x="${f(b.x0 + b.pad)}" y="${f(sy)}" width="${f(b.sw)}" height="${f(sh)}" fill="${cc}" fill-opacity="${Math.min(1, DR_ALPHA[row.col] + 0.2)}" stroke="#000" stroke-width="0.25"/>`); }
    body.push(`<text x="${f(tx)}" y="${f(by)}" font-size="${f(fz)}"${row.b ? ' font-weight="700"' : ''} fill="#000">${esc(row.t)}</text>`);
  });
  return { svg: `<g id="svcdrain" data-layer="EX-LEGEND" font-family="Helvetica, Arial, sans-serif"><rect x="${f(b.x0)}" y="${f(b.y0)}" width="${f(b.W)}" height="${f(b.H)}" fill="#fff" stroke="#000" stroke-width="0.5"/>${body.join('')}</g>`, box: { x: 0, y: 0, w: b.W, h: b.H } };
}
// the catchment summary table (one row for each catchment drawn): styled like the legend; every FI value that the person has set by hand is shown in blue bold italics.
// Built at the origin and moved / scaled like the other boxes. hits (editing only, never exported): the cells that can be double-clicked to edit.
// the earthworks summary: each pad's area, cut and fill, the batters, the total; and a warning where the excavation goes below 5 m AHD (acid sulfate soils)
function earthBoxBuild(E, minW) {
  const f = f2, fs = 5.0 * TS, hfs = 6.2 * TS, rh = 9 * TS, pad = 5, gap = 6 * TS, title = 'EARTHWORKS SUMMARY', heads = ['AREA', 'AREA (m²)', 'CUT (m³)', 'FILL (m³)', 'NET (m³)'];
  const V = v => Math.round(v).toLocaleString('en-AU'), rows = E.rows.map(r => [r.name, V(r.area), V(r.cut), V(r.fill), (r.fill - r.cut >= 0 ? '+' : '–') + V(Math.abs(r.fill - r.cut))]);
  rows.push(['TOTAL', V(E.total.area), V(E.total.cut), V(E.total.fill), (E.total.fill - E.total.cut >= 0 ? '+' : '–') + V(Math.abs(E.total.fill - E.total.cut))]);
  const cw = heads.map((h, j) => Math.max(helvW(h, fs, true), ...rows.map(r => helvW(r[j], fs, j === 0)))), xs = []; let x = pad; cw.forEach(w => { xs.push(x); x += w + gap; });
  let W = Math.max(x - gap + pad, 2 * pad + helvW(title, hfs, true), +minW || 0); const notes = [E.ew ? 'VOLUMES ARE BANK (IN SITU) VOLUMES BETWEEN THE EARTHWORKS SURFACE (THE DESIGN SURFACE LESS THE DESIGN PAVEMENTS, TO SUBGRADE) AND THE EXISTING SURFACE, BEFORE BULKING OR COMPACTION. NET: + FILL TO IMPORT, – CUT TO EXPORT.' : 'VOLUMES ARE BANK (IN SITU) VOLUMES BETWEEN THE DESIGN SURFACE AND THE EXISTING SURFACE, BEFORE BULKING OR COMPACTION. NET: + FILL TO IMPORT, – CUT TO EXPORT.'];
  if (E.ass) notes.push('WARNING: EXCAVATION BELOW 5 m AHD (LOWEST CUT LEVEL RL ' + E.minCut.toFixed(2) + '). POTENTIAL ACID SULFATE SOILS: INVESTIGATE AND MANAGE IN ACCORDANCE WITH THE QUEENSLAND ACID SULFATE SOIL TECHNICAL MANUAL BEFORE ANY EXCAVATION.');
  const wrap = (t, w, fz) => { const out = []; let ln = ''; for (const wd of t.split(' ')) { const tr = ln ? ln + ' ' + wd : wd; if (helvW(tr, fz) > w && ln) { out.push(ln); ln = wd; } else ln = tr; } if (ln) out.push(ln); return out; };
  const NL = notes.map((t, i) => ({ lines: wrap(t, W - 2 * pad, fs * (i ? 0.95 : 0.85)), warn: i === 1 })), nlc = NL.reduce((a, n) => a + n.lines.length, 0);
  const nr = 2 + rows.length, H = 2 * pad + rh * nr + nlc * rh * 0.85 + 4, by = i => pad + rh * i + rh * 0.68, o = [];
  o.push(`<text x="${f(pad)}" y="${f(by(0))}" font-size="${f(hfs)}" font-weight="700" fill="#000">${title}</text>`);
  heads.forEach((h, j) => o.push(`<text x="${f(xs[j])}" y="${f(by(1))}" font-size="${f(fs)}" font-weight="700" fill="#000">${esc(h)}</text>`));
  for (const i of [1, 2, nr - 1]) o.push(`<line x1="${f(pad)}" y1="${f(pad + rh * i)}" x2="${f(W - pad)}" y2="${f(pad + rh * i)}" stroke="#000" stroke-width="0.25"/>`);
  rows.forEach((r, i) => r.forEach((t, j) => o.push(`<text x="${f(xs[j])}" y="${f(by(i + 2))}" font-size="${f(fs)}"${j === 0 || i === rows.length - 1 ? ' font-weight="700"' : ''} fill="#000">${esc(t)}</text>`)));
  let yy = pad + rh * nr + 2; for (const n of NL) for (const l of n.lines) { yy += rh * 0.85; o.push(`<text x="${f(pad)}" y="${f(yy - rh * 0.2)}" font-size="${f(fs * (n.warn ? 0.95 : 0.85))}"${n.warn ? ' font-weight="700" fill="#c00"' : ' fill="#000"'}>${esc(l)}</text>`); }
  return { svg: `<g id="svcearth" data-layer="EX-LEGEND" font-family="Helvetica, Arial, sans-serif"><rect x="0" y="0" width="${f(W)}" height="${f(H)}" fill="#fff" stroke="#000" stroke-width="0.5"/>${o.join('')}</g>`, box: { x: 0, y: 0, w: W, h: H } };
}
function catBoxBuild(cats, edit, minW) {
  const f = f2, fs = 5.0 * TS, hfs = 6.2 * TS, rh = 9 * TS, pad = 5, gap = 6 * TS, title = 'CATCHMENT SUMMARY', note = 'BLUE ITALIC FI = SET MANUALLY';
  const heads = ['CATCHMENT', 'AREA (m²)', 'ROOF (m²)', 'PAVEMENT (m²)', 'GROUND (m²)', 'FI'], A = v => (v < 100 ? v.toFixed(1) : Math.round(v).toLocaleString('en-AU'));
  const rows = cats.map(c => [c.name || '-', A(c.area), A(c.roof), A(c.pav), A(c.gnd), c.fi.toFixed(2)]);
  const cw = heads.map((h, j) => Math.max(helvW(h, fs, true), ...rows.map(r => helvW(r[j], fs, j === 5))));
  const xs = []; let x = pad; cw.forEach(w => { xs.push(x); x += w + gap; });
  const anyMan = cats.some(c => c.manual), W = Math.max(x - gap + pad, 2 * pad + helvW(title, hfs, true), anyMan ? 2 * pad + helvW(note, fs * 0.85) : 0, +minW || 0), nr = 2 + rows.length + (anyMan ? 1 : 0), H = 2 * pad + rh * nr + 1;
  const by = i => pad + rh * i + rh * 0.68, o = [], hits = [];
  o.push(`<text x="${f(pad)}" y="${f(by(0))}" font-size="${f(hfs)}" font-weight="700" fill="#000">${title}</text>`);
  heads.forEach((h, j) => o.push(`<text x="${f(xs[j])}" y="${f(by(1))}" font-size="${f(fs)}" font-weight="700" fill="#000">${esc(h)}</text>`));
  for (const i of [1, 2]) o.push(`<line x1="${f(pad)}" y1="${f(pad + rh * i)}" x2="${f(W - pad)}" y2="${f(pad + rh * i)}" stroke="#000" stroke-width="0.25"/>`);
  rows.forEach((r, i) => {
    r.forEach((t, j) => {
      const man = j === 5 && cats[i].manual;
      o.push(`<text x="${f(xs[j])}" y="${f(by(i + 2))}" font-size="${f(fs)}"${man ? ' font-weight="700" font-style="italic" data-manual="1" fill="#0057b8"' : (j === 0 ? ' font-weight="700" fill="#000"' : ' fill="#000"')}>${esc(t)}</text>`);
    });
    if (edit) {
      const y = pad + rh * (i + 2), h = (v, a, b, k) => hits.push(`<rect class="${k}" data-cid="${esc(String(cats[i].id))}" data-name="${esc(cats[i].name)}" data-fi="${cats[i].fi.toFixed(2)}" data-man="${cats[i].manual ? 1 : 0}" data-auto="${cats[i].fiAuto.toFixed(2)}" x="${f(a)}" y="${f(y)}" width="${f(b - a)}" height="${f(rh)}" fill="#000" fill-opacity="0" pointer-events="all"/>`);
      h(0, xs[0] - gap / 2, xs[1] - gap / 2, 'cnm'); h(0, xs[5] - gap / 2, W, 'cfi');
    }
  });
  if (anyMan) o.push(`<text x="${f(pad)}" y="${f(by(nr - 1))}" font-size="${f(fs * 0.85)}" font-style="italic" fill="#0057b8">${note}</text>`);
  return { svg: `<g id="svccat" data-layer="EX-LEGEND" font-family="Helvetica, Arial, sans-serif"><rect x="0" y="0" width="${f(W)}" height="${f(H)}" fill="#fff" stroke="#000" stroke-width="0.5"/>${o.join('')}</g>`, box: { x: 0, y: 0, w: W, h: H }, hits: hits.join('') };
}
// the simple frame: a band along the bottom of the frame with the basic site information, the scale bar and the date the plan was generated
function drawSimpleFrame(model, M, D, o) {
  const OB = PG.outer, H = PG.BAND_H, y = OB.y + OB.h - H, f = f2, fl = 3.2, fv = 4.4, pad = 5, gap = 8;
  const T = model.titles || {}, rec = model.rec || {};
  const addr = (T.addr || (rec.lotOnly ? '' : planAddressLine(rec)) || '').toUpperCase(), lot = (model.subject && model.subject.lotplan) || rec.lotplan || '';
  const cols = [['SITE ADDRESS', addr || '-', 7.0], ['LOT ON PLAN', lot ? lotOnPlan(lot) : '-']];   // the address is what the sheet is about: large and bold
  const gen = (o && o.genDate) || genDateStr(), step = niceSegment(D, 20), seg = step * 1000 / D, bw = 4 * seg, ts = 2.8;
  const dw = Math.max(helvW('GENERATED', fl, true), helvW(gen, fv)), sw = Math.max(bw + helvW('m', ts) + 3, helvW('SCALE 1:' + D + ' @ A1', fl, true));
  const out = [`<g id="svcframe" data-layer="EX-LEGEND" font-family="Helvetica, Arial, sans-serif"><line x1="${f(OB.x)}" y1="${f(y)}" x2="${f(OB.x + OB.w)}" y2="${f(y)}" stroke="#000" stroke-width="0.5"/>`];
  const div = x => out.push(`<line x1="${f(x)}" y1="${f(y)}" x2="${f(x)}" y2="${f(y + H)}" stroke="#000" stroke-width="0.25"/>`);
  let cx = OB.x + pad;
  cols.forEach((c, i) => {
    const big = c[2] || 0, fz = big || fv, w = Math.max(helvW(c[0], fl, true), helvW(c[1], fz, !!big));
    if (i) div(cx - gap / 2);
    out.push(`<text x="${f(cx)}" y="${f(y + 6.4)}" font-size="${f(fl)}" font-weight="700" fill="#000">${esc(c[0])}</text>`, `<text x="${f(cx)}" y="${f(y + (big ? 14 : 12.6))}" font-size="${f(fz)}"${big ? ' font-weight="700"' : ''} fill="#000">${esc(c[1])}</text>`);
    cx += w + gap;
  });
  const dx = OB.x + OB.w - pad - dw, sx = dx - gap - sw;
  div(sx - gap / 2); div(dx - gap / 2);
  out.push(`<text x="${f(dx)}" y="${f(y + 6.4)}" font-size="${f(fl)}" font-weight="700" fill="#000">GENERATED</text>`, `<text x="${f(dx)}" y="${f(y + 12.6)}" font-size="${f(fv)}" fill="#000">${esc(gen)}</text>`);
  const by = y + 8.4, bh = 2;
  out.push(`<text x="${f(sx)}" y="${f(y + 6.4)}" font-size="${f(fl)}" font-weight="700" fill="#000">SCALE 1:${D} @ A1</text>`);
  out.push(`<rect x="${f(sx)}" y="${f(by)}" width="${f(bw)}" height="${f(bh)}" fill="none" stroke="#000" stroke-width="0.13"/>`, `<rect x="${f(sx)}" y="${f(by)}" width="${f(seg)}" height="${f(bh)}" fill="#000" stroke="none"/>`, `<rect x="${f(sx + 2 * seg)}" y="${f(by)}" width="${f(seg)}" height="${f(bh)}" fill="#000" stroke="none"/>`);
  for (let i = 0; i <= 4; i++) {
    const t = String(+(step * i).toFixed(2)), tw = helvW(t, ts), tx = sx + i * seg;
    out.push(`<line x1="${f(tx)}" y1="${f(by + bh)}" x2="${f(tx)}" y2="${f(by + bh + 1)}" stroke="#000" stroke-width="0.13"/>`, `<text x="${f(tx - tw / 2)}" y="${f(by + bh + 1 + ts * 0.85)}" font-size="${f(ts)}" fill="#000">${t}</text>`);
  }
  out.push(`<text x="${f(sx + bw + 2)}" y="${f(by + bh)}" font-size="${f(ts)}" fill="#000">m</text></g>`);
  return { svg: out.join(''), box: { x: OB.x, y, w: OB.w, h: H } };
}
// the due diligence table: the right-hand strip of the plan, with the full site details
function ddItems(model, o, dc) {
  const s = model.subject || {}, rec = model.rec || {}, T = model.titles || {}, ci = councilFor(s.lga), PC = polyClip();
  const addr = (T.addr || (rec.lotOnly ? '' : planAddressLine(rec)) || '').toUpperCase(), lot = s.lotplan || rec.lotplan || '';
  const it = [['SITE ADDRESS', addr || '-'], ['LOT ON PLAN', lot ? lotOnPlan(lot) : '-'], ['SITE AREA', s.area ? Math.round(s.area).toLocaleString('en-AU') + ' m² (STATED)' : '-'], ['LOCALITY', String(s.locality || '-').toUpperCase()], ['LOCAL COUNCIL', ci.council.toUpperCase()], ['WATER AND SEWER AUTHORITY', ci.authority.toUpperCase()]];
  // zone
  const z = model.zone;
  if (model._povlSite && model._povlSite.length) it.push(['PLANNING OVERLAYS (SITE)', model._povlSite.join('; ').toUpperCase()]);
  it.push(['PLANNING ZONE', z && z.zone ? z.zone.toUpperCase() + ' (' + authAbbr(z.by) + ')' : model.zoneLoading ? 'LOADING…' : 'NOT AVAILABLE - CHECK COUNCIL PLANNING SCHEME']);
  // easements that cross the site
  const outer = subjOut(model).outer || [], cl = r => { const q = r.map(p => [p[0], p[1]]); if (q.length && (q[0][0] !== q[q.length - 1][0] || q[0][1] !== q[q.length - 1][1])) q.push([q[0][0], q[0][1]]); return q; };
  const ea = [];
  for (const ft of model.easements || []) {
    const rings = (ft.geometry && ft.geometry.rings) || []; if (!rings.length) continue; let ar = 0;
    if (PC) { try { const sx = PC.intersection(outer.filter(r => r.length >= 3).map(r => [cl(r)]), rings.filter(r => r.length >= 3).map(r => [cl(r)])); for (const P of sx) P.forEach((r, i) => { let a = 0; for (let k = 0, n = r.length; k < n; k++) { const p = r[k], q = r[(k + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } ar += (i ? -1 : 1) * Math.abs(a / 2); }); } catch (e) { ar = 0; } }
    else if (rings[0].some(p => ringsContain(outer, p[0], p[1]))) ar = 1;
    if (ar > 0.5) ea.push(((ft.attributes && ft.attributes.lotplan) || 'EASEMENT').toUpperCase() + (PC ? ' (' + Math.round(ar) + ' m² ON SITE)' : ''));
  }
  const eu = [...new Set(ea)];
  it.push(['EASEMENTS', !(model.easements || []).length && !eu.length ? 'NONE MAPPED IN THE CADASTRE (CONFIRM ON TITLE)' : eu.length ? eu.length + ' PRESENT: ' + eu.slice(0, 4).join(', ') + (eu.length > 4 ? ' +' + (eu.length - 4) + ' MORE' : '') : 'NONE OVER THE SITE (CONFIRM ON TITLE)']);
  // (tenure, site fall, services, hose reach, buildings and sources are left off the box: the plan and its legend show them)
  return it;
}
// does a rectangle touch the subject site? (rings in sheet mm): a corner of the site inside it, a corner of it inside the site, or an edge crossing it
function rectHitsRings(r, rings) {
  const x0 = r.x, y0 = r.y, x1 = r.x + r.w, y1 = r.y + r.h, cr = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const ccw = (a, b, c) => (c[1] - a[1]) * (b[0] - a[0]) > (b[1] - a[1]) * (c[0] - a[0]), seg = (a, b, c, d) => ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
  for (const ring of rings) {
    const n = ring.length; if (n < 2) continue;
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      if ((a[0] >= x0 && a[0] <= x1 && a[1] >= y0 && a[1] <= y1) || (b[0] >= x0 && b[0] <= x1 && b[1] >= y0 && b[1] <= y1)) return true;
      for (let k = 0; k < 4; k++) if (seg(a, b, cr[k], cr[(k + 1) % 4])) return true;
    }
  }
  return cr.some(c => ringsContain(rings, c[0], c[1])) || ringsContain(rings, (x0 + x1) / 2, (y0 + y1) / 2);
}
// where a box goes by default: where it would normally sit, unless that covers the subject site (or another box or the north arrow), in which case the nearest clear spot along the edges of the map.
// Boxes the person has placed by hand (ov.x / ov.y) stay exactly where they were put.
function autoBoxPos(res, ov, defPos, M, placed, site) {
  if (!site || !site.length || (ov && isFinite(ov.x))) return defPos;
  const b = res.box, k = ov && ov.k > 0 ? Math.min(3, Math.max(0.3, +ov.k)) : 1, w = b.w * k, h = b.h * k, mg = 2.5, nv = PG.north;
  const X0 = M.x + 2, X1 = M.x + M.w - 2 - w, Y0 = M.y + 2, Y1 = M.y + M.h - 2 - h; if (X1 < X0 || Y1 < Y0) return defPos;
  const clx = v => Math.max(X0, Math.min(X1, v)), cly = v => Math.max(Y0, Math.min(Y1, v)), d0 = [clx(defPos[0]), cly(defPos[1])];
  const ok = (x, y) => {
    const r = { x: x - mg, y: y - mg, w: w + 2 * mg, h: h + 2 * mg };
    if (placed.some(q => r.x < q.x + q.w + mg && r.x + r.w > q.x - mg && r.y < q.y + q.h + mg && r.y + r.h > q.y - mg)) return false;
    if (nv && r.x < nv.x + nv.r + 3 && r.x + r.w > nv.x - nv.r - 3 && r.y < nv.y + nv.r + 3 && r.y + r.h > nv.y - nv.r - 3) return false;
    return !rectHitsRings(r, site);
  };
  if (ok(d0[0], d0[1])) return d0;
  const C = [];
  for (const x of [X0, X1]) for (let y = Y0; y <= Y1; y += 6) C.push([x, y]);
  for (const y of [Y0, Y1]) for (let x = X0; x <= X1; x += 6) C.push([x, y]);
  for (const q of placed) for (const c of [[q.x, q.y + q.h + 3], [q.x, q.y - 3 - h], [q.x + q.w + 3, q.y], [q.x - 3 - w, q.y]]) C.push([clx(c[0]), cly(c[1])]);
  let best = null; for (const c of C) { const d = Math.hypot(c[0] - d0[0], c[1] - d0[1]); if ((!best || d < best.d) && ok(c[0], c[1])) best = { d, c }; }
  if (!best) for (let y = Y0; y <= Y1 && !best; y += 10) for (let x = X0; x <= X1; x += 10) { const d = Math.hypot(x - d0[0], y - d0[1]); if ((!best || d < best.d) && ok(x, y)) best = { d, c: [x, y] }; }
  return best ? best.c : defPos;
}
// movable boxes (legend, site details, catchment box): each is drawn at its natural size and position, then moved and scaled by rewriting its coordinates (so the PDF and DXF follow it exactly)
function bakeBox(svg, k, tx, ty) {
  if (k === 1 && !tx && !ty) return svg;
  return svg.replace(/(\s)(x|x1|x2|cx|y|y1|y2|cy|width|height|r|font-size|stroke-width|stroke-dasharray)="([^"]*)"/g, (m, sp, a, v) => {
    if (a === 'stroke-dasharray') return sp + a + '="' + v.split(/[\s,]+/).map(n => f2(+n * k)).join(' ') + '"';
    const n = +v; if (!isFinite(n)) return m;
    return sp + a + '="' + f2(n * k + (/^(x|x1|x2|cx)$/.test(a) ? tx : /^(y|y1|y2|cy)$/.test(a) ? ty : 0)) + '"';
  });
}
// res: { svg, box } at its natural place; ov: { x, y, k } the person's position and scale (or nothing); defPos: [x, y] where it sits by default
function placeBox(res, ov, defPos, M) {
  const b = res.box, k = ov && ov.k > 0 ? Math.min(3, Math.max(0.3, +ov.k)) : 1, w = b.w * k, h = b.h * k;
  let x = ov && isFinite(ov.x) ? +ov.x : defPos[0], y = ov && isFinite(ov.y) ? +ov.y : defPos[1];
  x = Math.max(M.x + 2, Math.min(x, M.x + M.w - 2 - w)); y = Math.max(M.y + 2, Math.min(y, M.y + M.h - 2 - h));
  return { svg: bakeBox(res.svg, k, x - k * b.x, y - k * b.y), box: { x, y, w, h }, k };
}
// the hover layer of a movable box (on screen only): drag the box to move it, drag the corner to resize it, double-click to put it back
function boxHandles(key, r) {
  if (!r || !(r.box.w > 0)) return '';
  const b = r.box, f = f2, s = 6;
  return `<g class="pbx" data-pbox="${key}" data-x="${f(b.x)}" data-y="${f(b.y)}" data-w="${f(b.w)}" data-h="${f(b.h)}" data-k="${f(r.k)}"><rect class="pbm" x="${f(b.x)}" y="${f(b.y)}" width="${f(b.w)}" height="${f(b.h)}" fill="#000" fill-opacity="0" pointer-events="all"/>`
    + `<rect class="pbr" x="${f(b.x + b.w - s)}" y="${f(b.y + b.h - s)}" width="${s}" height="${s}" fill="#000" stroke="#fff" stroke-width="0.4" pointer-events="all"/></g>`;
}
// the site details box: the full table (address, lot, area, zone, easements, fall, services, hydrant ...). Built at the origin; the docked strip on the right of the due diligence plan, or a box on the map
function drawSiteBox(model, o, dc, M, maxH, boxW, cols) {   // cols: too tall for maxH, run on into more columns side by side rather than make the text smaller (the band along the top or bottom)
  const W = boxW > 0 ? boxW : PG.SIDE_W, pad = 4.5, f = v => f2(v), items = ddItems(model, o, dc), availH = maxH > 0 ? maxH : PG.side ? PG.modes.sketch.map.h : M.h - 8;
  const build = k => {
    const fl = 3.8 * TS * k, fv = 5 * TS * k, ls = 1.25, out = []; let cy = pad;
    out.push(`<text x="${f(pad)}" y="${f(cy + 6.2 * TS * k - 1.2)}" font-size="${f(6.2 * TS * k)}" font-weight="700" fill="#000">SITE DETAILS</text>`); cy += 6.2 * TS * k + 2.5;
    items.forEach(([lb, v]) => {
      out.push(`<line x1="${f(pad)}" y1="${f(cy)}" x2="${f(W - pad)}" y2="${f(cy)}" stroke="#000" stroke-width="0.13"/>`); cy += 1.6;
      out.push(`<text x="${f(pad)}" y="${f(cy + fl - 0.6)}" font-size="${f(fl)}" font-weight="700" fill="#000">${esc(lb)}</text>`); cy += fl + 0.8;
      for (const ln of wrapWords(v, fv, W - 2 * pad)) { out.push(`<text x="${f(pad)}" y="${f(cy + fv - 0.9)}" font-size="${f(fv)}" fill="#000">${esc(ln)}</text>`); cy += fv * ls; }
      cy += 1.2;
    });
    return { out, h: cy + pad - 1 };
  };
  let b = build(1);
  if (cols && b.h > availH) {   // columns: the heading, then each item (its rule, label and value) kept whole, moved to the next column when it would run past the foot
    const fl = 3.8 * TS, fv = 5 * TS, ls = 1.25, out = [], top = pad + 6.2 * TS + 2.5; let c = 0, cy = top, maxY = top;
    out.push(`<text x="${f(pad)}" y="${f(pad + 6.2 * TS - 1.2)}" font-size="${f(6.2 * TS)}" font-weight="700" fill="#000">SITE DETAILS</text>`);
    for (const [lb, v] of items) {
      const L = wrapWords(v, fv, W - 2 * pad), ih = 1.6 + fl + 0.8 + L.length * fv * ls + 1.2;
      if (cy + ih > availH - pad + 1 && cy > top) { c++; cy = pad; }
      const X = c * W;
      out.push(`<line x1="${f(X + pad)}" y1="${f(cy)}" x2="${f(X + W - pad)}" y2="${f(cy)}" stroke="#000" stroke-width="0.13"/>`); let yy = cy + 1.6;
      out.push(`<text x="${f(X + pad)}" y="${f(yy + fl - 0.6)}" font-size="${f(fl)}" font-weight="700" fill="#000">${esc(lb)}</text>`); yy += fl + 0.8;
      for (const ln of L) { out.push(`<text x="${f(X + pad)}" y="${f(yy + fv - 0.9)}" font-size="${f(fv)}" fill="#000">${esc(ln)}</text>`); yy += fv * ls; }
      cy = yy + 1.2; maxY = Math.max(maxY, cy);
    }
    const Wt = W * (c + 1), hh = maxY + pad - 1;
    return { svg: `<g id="svctable" data-layer="EX-LEGEND" font-family="Helvetica, Arial, sans-serif"><rect x="0" y="0" width="${f(Wt)}" height="${f(hh)}" fill="#fff" stroke="#000" stroke-width="0.5"/>${out.join('')}</g>`, box: { x: 0, y: 0, w: Wt, h: hh } };
  }
  if (b.h > availH) b = build(Math.max(0.4, availH / b.h * 0.96));
  const h = Math.min(availH, b.h);
  return { svg: `<g id="svctable" data-layer="EX-LEGEND" font-family="Helvetica, Arial, sans-serif"><rect x="0" y="0" width="${f(W)}" height="${f(h)}" fill="#fff" stroke="#000" stroke-width="0.5"/>${b.out.join('')}</g>`, box: { x: 0, y: 0, w: W, h } };
}
const genDateStr = () => { const d = new Date(); return String(d.getDate()).padStart(2, '0') + ' ' + ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][d.getMonth()] + ' ' + d.getFullYear(); };
// drawn markup (line, polyline, polygon, circle): shapes are kept in ground coordinates; a circle is its centre and a point on it
const MARK_COL = { red: '#e8141c', orange: '#f28c00', yellow: '#f0c400', green: '#1b8a3c', dkgreen: '#0b5d2a', cyan: '#00a3c4', blue: '#0057b8', navy: '#12306b', purple: '#7a2fc0', magenta: '#d0189a', brown: '#8a5a2b', grey: '#808080', black: '#000000' };
const MARK_ACI = { red: 1, orange: 30, yellow: 40, green: 3, dkgreen: 94, cyan: 4, blue: 5, navy: 174, purple: 190, magenta: 6, brown: 32, grey: 8, black: 7 };
// AutoCAD index colours (ACI 1-255) as drawing colours too: 'aciN' (the colour pickers use this palette, like AutoCAD's Select Color dialog).
// 7 is black (on the white page). The DXF layer takes the index itself.
const aciTrue = n => {
  const base = { 1: '#ff0000', 2: '#ffff00', 3: '#00ff00', 4: '#00ffff', 5: '#0000ff', 6: '#ff00ff', 7: '#000000', 8: '#808080', 9: '#c0c0c0' }; if (base[n]) return base[n];
  if (n >= 250) return ['#333333', '#505050', '#696969', '#828282', '#bebebe', '#ffffff'][n - 250];
  const hue = Math.floor((n - 10) / 10) * 15, k = (n - 10) % 10, V = [1, 0.65, 0.5, 0.3, 0.15][k >> 1], S = k % 2 ? 0.5 : 1, c = V * S, x = c * (1 - Math.abs(((hue / 60) % 2) - 1)), m = V - c;
  const [r, g, b] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  const h = v => Math.round((v + m) * 255).toString(16).padStart(2, '0'); return '#' + h(r) + h(g) + h(b);
};
for (let n = 1; n <= 255; n++) { MARK_COL['aci' + n] = aciTrue(n); MARK_ACI['aci' + n] = n; }
const colName = k => { const m = /^aci(\d+)$/.exec(k || ''); return m ? 'Index colour ' + m[1] : String(k || '').replace(/^dkgreen$/, 'dark green').replace(/^./, c => c.toUpperCase()); };
// arrowheads, arcs and dimensions: worked out in whatever frame the points are in (sheet mm, or ground metres for the DXF)
const CLOSED_T = { polygon: 1, circle: 1, rect: 1 };
const isClosedT = t => !!CLOSED_T[t];
const arrowLen = s => Math.max(2.4, 4.2 * (+s.w || 0.5));   // sheet mm
const headV = (a, b, L) => {   // an open arrowhead at b, pointing away from a: [one side, tip, other side]
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, c = Math.cos(0.42), sn = Math.sin(0.42);
  return [[b[0] - L * (ux * c - uy * sn), b[1] - L * (uy * c + ux * sn)], b, [b[0] - L * (ux * c + uy * sn), b[1] - L * (uy * c - ux * sn)]];
};
// an arrowhead of a given type at b (the line comes from a), L long: strokes (polylines), fills (triangles), dots ([x, y, r]) and where the line itself should stop.
// mir: the frame is mirrored (the ground, y up), so a tick still slants the same way on the sheet
const HEAD_T = { open: 'Open', closed: 'Closed', filled: 'Filled', dot: 'Dot', tick: 'Tick', none: 'None' };
const headGeom = (a, b, L, type, mir) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, c = Math.cos(0.42), sn = Math.sin(0.42);
  const s1 = [b[0] - L * (ux * c - uy * sn), b[1] - L * (uy * c + ux * sn)], s2 = [b[0] - L * (ux * c + uy * sn), b[1] - L * (uy * c - ux * sn)], base = [b[0] - ux * L * c, b[1] - uy * L * c], o = { strokes: [], fills: [], dots: [], end: b };
  if (type === 'none') return o;
  if (type === 'closed') { o.strokes.push([s1, b, s2, s1]); o.end = base; return o; }
  if (type === 'filled') { o.fills.push([s1, b, s2]); o.end = base; return o; }
  if (type === 'dot') { const r = L * 0.38; o.dots.push([b[0], b[1], r]); o.end = [b[0] - ux * r, b[1] - uy * r]; return o; }
  if (type === 'tick') { const h = L * 0.55, sgn = mir ? -1 : 1, px = (ux - sgn * uy) / Math.SQRT2, py = (uy + sgn * ux) / Math.SQRT2; o.strokes.push([[b[0] - px * h, b[1] - py * h], [b[0] + px * h, b[1] + py * h]]); return o; }
  o.strokes.push([s1, b, s2]); return o;
};
const arrowTip = s => [s.aht || 'open', Math.min(4, Math.max(0.25, +s.ahs || 1))];
const arcThrough = (a, m, b) => {   // the circle through three points, and which way round the arc runs from a through m to b
  const d = 2 * (a[0] * (m[1] - b[1]) + m[0] * (b[1] - a[1]) + b[0] * (a[1] - m[1])); if (Math.abs(d) < 1e-9) return null;
  const A = a[0] * a[0] + a[1] * a[1], M = m[0] * m[0] + m[1] * m[1], B = b[0] * b[0] + b[1] * b[1];
  const cx = (A * (m[1] - b[1]) + M * (b[1] - a[1]) + B * (a[1] - m[1])) / d, cy = (A * (b[0] - m[0]) + M * (a[0] - b[0]) + B * (m[0] - a[0])) / d, r = Math.hypot(a[0] - cx, a[1] - cy);
  const T = 2 * Math.PI, nm = v => ((v % T) + T) % T, a0 = Math.atan2(a[1] - cy, a[0] - cx), am = Math.atan2(m[1] - cy, m[0] - cx), a1 = Math.atan2(b[1] - cy, b[0] - cx);
  const s1 = nm(a1 - a0), sm = nm(am - a0), pos = sm < s1, span = pos ? s1 : T - s1;   // pos: the arc runs with increasing angle
  return { cx, cy, r, a0, span, pos };
};
const arcPts = (a, m, b, n) => {   // the arc as a run of points
  const c = arcThrough(a, m, b); if (!c || c.r > 1e7) return [a, b];
  const k = n || Math.max(8, Math.min(96, Math.ceil(c.span / 0.06))), out = [];
  for (let i = 0; i <= k; i++) { const t = c.a0 + (c.pos ? 1 : -1) * c.span * i / k; out.push([c.cx + c.r * Math.cos(t), c.cy + c.r * Math.sin(t)]); }
  return out;
};
// measurement units: the plan-wide default (Settings) and, for one dimension or area label, its own choice (s.un, s.au)
const LEN_U = { m: ['Metres (0.00 m)', L => L.toFixed(2) + ' m'], m3: ['Metres (0.000 m)', L => L.toFixed(3) + ' m'], mm: ['Millimetres', L => Math.round(L * 1000) + ' mm'], cm: ['Centimetres', L => (L * 100).toFixed(1) + ' cm'], ft: ['Feet', L => (L / 0.3048).toFixed(2) + ' ft'] };
const AREA_U = { m2: ['Square metres (m²)', a => (a < 100 ? a.toFixed(1) : Math.round(a).toLocaleString('en-AU')) + ' m²'], ha: ['Hectares (ha)', a => (a / 1e4).toFixed(a < 1e4 ? 4 : 3) + ' ha'], ft2: ['Square feet (ft²)', a => Math.round(a * 10.7639).toLocaleString('en-AU') + ' ft²'] };
const UNITS = { len: 'm', area: 'm2' };
const setUnits = u => { if (u && LEN_U[u.len]) UNITS.len = u.len; if (u && AREA_U[u.area]) UNITS.area = u.area; return UNITS; };
const fmtLen = (L, u) => (LEN_U[u] || LEN_U[UNITS.len])[1](L);
const dimText = s => fmtLen(Math.hypot(s.pts[1][0] - s.pts[0][0], s.pts[1][1] - s.pts[0][1]));   // (units are set once, in Settings: no per-dimension units)
// a dimension: the two measured points (A, B) and, if placed, a third point the dimension line passes through (C), pulled away from the object.
// Worked out in any frame: u = the size of one sheet mm in that frame (1 on the sheet, D/1000 on the ground). legs: the extension lines (or the end ticks when it sits on the object)
const dimParts = (A, B, C, u, w, ht, hs, mir) => {
  const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1e-9, t = [dx / L, dy / L], n = [-t[1], t[0]];
  const off = C ? (C[0] - A[0]) * n[0] + (C[1] - A[1]) * n[1] : 0, sg = off < 0 ? -1 : 1, A1 = [A[0] + n[0] * off, A[1] + n[1] * off], B1 = [B[0] + n[0] * off, B[1] + n[1] * off];
  const e = 1.6 * TS * u, gap = Math.min(2.5 * u, Math.abs(off) * 0.5), hl = Math.min(Math.max(2.2 * TS, 3.6 * (+w || 0.35)) * u * (hs || 1), L * 0.45), flat = Math.abs(off) < 2 * u, legs = [];
  if (flat) legs.push([[A[0] - n[0] * e, A[1] - n[1] * e], [A[0] + n[0] * e, A[1] + n[1] * e]], [[B[0] - n[0] * e, B[1] - n[1] * e], [B[0] + n[0] * e, B[1] + n[1] * e]]);
  else for (const [P, P1] of [[A, A1], [B, B1]]) legs.push([[P[0] + n[0] * sg * gap, P[1] + n[1] * sg * gap], [P1[0] + n[0] * sg * e, P1[1] + n[1] * sg * e]]);
  const hA = headGeom(B1, A1, hl, ht || 'open', mir), hB = headGeom(A1, B1, hl, ht || 'open', mir);
  return { A1, B1, E1: hA.end, E2: hB.end, legs, heads: hA.strokes.concat(hB.strokes), hfill: hA.fills.concat(hB.fills), hdots: hA.dots.concat(hB.dots), off, flat, away: flat ? null : [n[0] * sg, n[1] * sg], L };
};
const dimLabel = (s, tf) => {   // where a dimension's figure goes: over the middle of the dimension line, upright, on the side away from the object (above it when the line sits on the object)
  const D0 = s.pts.map(p => tf(p[0], p[1])), P = dimParts(D0[0], D0[1], D0[2] || null, 1, s.w, ...arrowTip(s)), a = P.A1, b = P.B1, fs = 3.6 * TS;
  let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; const flip = ang > 90.01 || ang < -89.99; if (flip) ang += ang > 0 ? -180 : 180;
  const r = ang * Math.PI / 180, up = [Math.sin(r), -Math.cos(r)], g = fs * 0.35 + (+s.w || 0.35), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;   // up: the sheet's "up" side of the upright text
  const below = P.away && P.away[0] * up[0] + P.away[1] * up[1] < 0, off = below ? -(g + fs * 0.72) : g;
  return { x: mx + up[0] * off, y: my + up[1] * off, ang, fs, text: dimText(s), len: P.L };
};
const markupGeom = (s, tf, D) => {
  if (s.type === 'circle') { const c = tf(s.pts[0][0], s.pts[0][1]); return { cx: c[0], cy: c[1], r: Math.hypot(s.pts[1][0] - s.pts[0][0], s.pts[1][1] - s.pts[0][1]) * 1000 / D }; }
  const P = s.pts.map(p => tf(p[0], p[1])), f = v => v.toFixed(2), M = q => 'M' + f(q[0]) + ' ' + f(q[1]), Ln = q => 'L' + f(q[0]) + ' ' + f(q[1]);
  if (s.type === 'arc' && P.length >= 3) {
    const c = arcThrough(P[0], P[1], P[2]); if (!c || c.r > 1e5) return { d: M(P[0]) + Ln(P[2]) };
    return { d: M(P[0]) + 'A' + f(c.r) + ' ' + f(c.r) + ' 0 ' + (c.span > Math.PI ? 1 : 0) + ' ' + (c.pos ? 1 : 0) + ' ' + f(P[2][0]) + ' ' + f(P[2][1]) };
  }
  const fillD = (fills, dots) => fills.map(t => M(t[0]) + t.slice(1).map(Ln).join('') + 'Z').join('') + dots.map(([x, y, r]) => 'M' + f(x - r) + ' ' + f(y) + 'a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(2 * r) + ' 0a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(-2 * r) + ' 0Z').join('');
  if (s.type === 'arrow') { const [ht, hs] = arrowTip(s), h = headGeom(P[0], P[1], arrowLen(s) * hs, ht); return { d: M(P[0]) + Ln(h.end) + h.strokes.map(pp => M(pp[0]) + pp.slice(1).map(Ln).join('')).join(''), hd: fillD(h.fills, h.dots) }; }
  if (s.type === 'dim') {
    const Q = dimParts(P[0], P[1], P[2] || null, 1, s.w, ...arrowTip(s)), seg = pp => M(pp[0]) + pp.slice(1).map(Ln).join('');
    return { d: M(Q.E1) + Ln(Q.E2) + Q.heads.map(seg).join('') + Q.legs.map(seg).join(''), hd: fillD(Q.hfill, Q.hdots) };
  }

  const PE = hasFil(s) ? effPts(s).map(p => tf(p[0], p[1])) : P;
  let d = ''; PE.forEach((q, i) => { d += (i ? Ln(q) : M(q)); });
  return { d: d + (s.type === 'polygon' || s.type === 'rect' ? 'Z' : '') };
};
// fillet: each chosen corner is replaced by an arc of radius r (ground metres) tangent to its two sides, as a run of points; a radius too big for the sides is cut down to fit
const filletPts = (pts, closed, r, which, bulge) => {   // bulge: give each arc as its two tangent points, the first carrying the DXF bulge (a true arc in CAD)
  const n = pts.length, out = [], did = { n: 0, cut: false };
  for (let i = 0; i < n; i++) {
    const b = pts[i], end = !closed && (i === 0 || i === n - 1);
    const ri = Array.isArray(r) ? +r[i] || 0 : r; if (Array.isArray(r) && !(ri > 0)) { out.push(b.slice()); continue; }
    if (end || (which != null && which >= 0 && which !== i) || n < 3) { out.push(b.slice()); continue; }
    const a = pts[(i - 1 + n) % n], c = pts[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (la < 1e-9 || lc < 1e-9) { out.push(b.slice()); continue; }
    const u1 = [(a[0] - b[0]) / la, (a[1] - b[1]) / la], u2 = [(c[0] - b[0]) / lc, (c[1] - b[1]) / lc], th = Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1])));
    if (th < 1e-3 || th > Math.PI - 1e-3) { out.push(b.slice()); continue; }
    const half = j => Array.isArray(r) ? (+r[(j + n) % n] > 0 && (closed || ((j + n) % n > 0 && (j + n) % n < n - 1))) : !(which != null && which >= 0);   // a side shared with another rounded corner: each may use half of it
    let rr = ri, t = rr / Math.tan(th / 2); const tmax = Math.min(la * (half(i - 1) ? 0.499 : 0.999), lc * (half(i + 1) ? 0.499 : 0.999));
    if (t > tmax) { t = tmax; rr = t * Math.tan(th / 2); did.cut = true; }
    const T1 = [b[0] + u1[0] * t, b[1] + u1[1] * t], T2 = [b[0] + u2[0] * t, b[1] + u2[1] * t], wl = Math.hypot(u1[0] + u2[0], u1[1] + u2[1]), w = [(u1[0] + u2[0]) / wl, (u1[1] + u2[1]) / wl], d = rr / Math.sin(th / 2), C = [b[0] + w[0] * d, b[1] + w[1] * d];
    let a1 = Math.atan2(T1[1] - C[1], T1[0] - C[0]), a2 = Math.atan2(T2[1] - C[1], T2[0] - C[0]), sw = a2 - a1; while (sw > Math.PI) sw -= 2 * Math.PI; while (sw < -Math.PI) sw += 2 * Math.PI;
    if (bulge) { out.push([T1[0], T1[1], Math.tan(sw / 4)], T2); did.n++; continue; }
    const k = Math.max(3, Math.ceil(Math.abs(sw) / (Math.PI / 24)));
    for (let j = 0; j <= k; j++) { const an = a1 + sw * j / k; out.push([C[0] + rr * Math.cos(an), C[1] + rr * Math.sin(an)]); }
    did.n++;
  }
  return { pts: out, n: did.n, cut: did.cut };
};
const FIL_T = { poly: 1, polygon: 1, rect: 1, line: 1 };
const hasFil = s => !!(s && Array.isArray(s.fr) && FIL_T[s.type] && s.fr.some(v => +v > 0));
const effPts = s => hasFil(s) ? filletPts(s.pts, s.type === 'polygon' || s.type === 'rect', s.fr).pts : s.pts;   // the outline as drawn: rounded corners made of short sides
const circlePts = (c, r, n) => { const out = []; for (let i = 0; i < (n || 48); i++) { const t = 2 * Math.PI * i / (n || 48); out.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]); } return out; };
const rectDrag = (orig, i, c) => {   // drag one corner of a rectangle: the opposite corner stays, the sides keep their directions
  const k = (i + 2) % 4, O = orig[k], u = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  const n1 = (k + 1) % 4, n2 = (k + 3) % 4, e1 = u(O, orig[n1]), e2 = u(O, orig[n2]), dx = c[0] - O[0], dy = c[1] - O[1], a = dx * e1[0] + dy * e1[1], b = dx * e2[0] + dy * e2[1];
  const out = orig.map(p => p.slice()); out[i] = [O[0] + a * e1[0] + b * e2[0], O[1] + a * e1[1] + b * e2[1]]; out[n1] = [O[0] + a * e1[0], O[1] + a * e1[1]]; out[n2] = [O[0] + b * e2[0], O[1] + b * e2[1]]; return out;
};
// the area of a closed drawing (ground m²) and where its label goes (the centre of the shape)
const shapeArea = s => {
  if (!s || !s.pts) return 0;
  if (s.type === 'circle') return Math.PI * Math.pow(Math.hypot(s.pts[1][0] - s.pts[0][0], s.pts[1][1] - s.pts[0][1]), 2);
  const P = effPts(s); let a = 0; for (let i = 0, n = P.length; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2);
};
const lineOp = s => s.lop != null ? +s.lop : (typeof s.lo === 'number' ? +s.lo : 1);   // line opacity (s.lop; numeric s.lo from iterations 152-155)
// rotation about the drawing's own centre: the area centroid of a closed outline, the centre of a circle, the middle of a dimension's measured points,
// otherwise the mean of the points (each of these stays put as the drawing turns, so repeated small turns do not drift). s.rot keeps the running angle for the
// properties panel: degrees, anticlockwise positive, -180..180
const rotCentre = s => {
  const P = s.pts || []; if (!P.length) return [0, 0];
  if (s.type === 'circle') return P[0].slice();
  if (s.type === 'dim' && P.length >= 2) return [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2];
  if (isClosedT(s.type) && P.length >= 3) { const E = effPts(s); return ringCentroid(E.concat([E[0]])); }
  return [P.reduce((t, p) => t + p[0], 0) / P.length, P.reduce((t, p) => t + p[1], 0) / P.length];
};
const rotPt = (p, c, a) => { const co = Math.cos(a), si = Math.sin(a), dx = p[0] - c[0], dy = p[1] - c[1]; return [c[0] + dx * co - dy * si, c[1] + dx * si + dy * co]; };
const normDeg = d => { d = (((d + 180) % 360) + 360) % 360 - 180; return Math.abs(d) < 1e-7 ? 0 : Math.round(d * 1e6) / 1e6; };
// a pad's batter splits follow the pad when its points change (moved, turned, a corner dragged): each keeps its place along its side
function bsFollow(s, np) { if (!s || !Array.isArray(s.bs) || !s.bs.length || !s.pts || !np || np.length !== s.pts.length) return;
  for (const b of s.bs) { const r = ringProj(s.pts, b.p[0], b.p[1]); if (!r) continue; const a = s.pts[r.i], c = s.pts[(r.i + 1) % s.pts.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, t = Math.hypot(r.p[0] - a[0], r.p[1] - a[1]) / L, A = np[r.i], C = np[(r.i + 1) % np.length];
    b.p = [+(A[0] + (C[0] - A[0]) * t).toFixed(3), +(A[1] + (C[1] - A[1]) * t).toFixed(3)]; } }
const rotateShape = (s, deg, c, base) => {   // turn a drawing by deg (anticlockwise) about c (its centre unless given); base: the points etc. to turn from (a drag turns from where it started)
  base = base || { pts: s.pts, lo: s.lo, rot: +s.rot || 0 }; c = c || rotCentre(Object.assign({}, s, { pts: base.pts }));
  const a = deg * Math.PI / 180, np = base.pts.map(p => rotPt(p, c, a)); bsFollow(s, np); s.pts = np;
  if (Array.isArray(base.lo)) s.lo = rotPt(base.lo, [0, 0], a);   // a catchment label keeps its place relative to the catchment
  const r = normDeg((+base.rot || 0) + deg); if (r) s.rot = r; else delete s.rot; return s;
};
const shapeLabelPt = s => {   // the middle of a drawing, moved by the offset the person has dragged its label to (s.lo, ground metres)
  const c = shapeLabelPt0(s); return Array.isArray(s.lo) ? [c[0] + s.lo[0], c[1] + s.lo[1]] : c;
};
const shapeLabelPt0 = s => {
  if (s.type === 'circle') return s.pts[0];
  const P = effPts(s); let a = 0, cx = 0, cy = 0; for (let i = 0, n = P.length; i < n; i++) { const p = P[i], q = P[(i + 1) % n], w = p[0] * q[1] - q[0] * p[1]; a += w; cx += (p[0] + q[0]) * w; cy += (p[1] + q[1]) * w; }
  if (Math.abs(a) < 1e-9) { const n = s.pts.length; return [s.pts.reduce((t, p) => t + p[0], 0) / n, s.pts.reduce((t, p) => t + p[1], 0) / n]; }
  return [cx / (3 * a), cy / (3 * a)];
};
const areaLabel = a => AREA_U[UNITS.area][1](a);   // area units are set once for everything, in Settings (no per-drawing units)
const hasAreaLbl = s => !!(s && s.area && isClosedT(s.type) && s.pts && s.pts.length >= (s.type === 'circle' ? 2 : 3));
const markupLabel = (s, tf) => { const c = shapeLabelPt(s); return tf(c[0], c[1]); };
const markupFillA = s => (s && !s.imp && !s.cat && !s.struct && s.fill && isClosedT(s.type)) ? Math.min(1, Math.max(0.05, +s.fa || 0.3)) : 0;
