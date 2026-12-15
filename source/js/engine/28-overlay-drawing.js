// ==============================================================================================================
// engine/28-overlay-drawing.js – Drawing imported overlays, markups, callouts, text boxes, connection notes and flow arrows on the services.
// ==============================================================================================================
// ---- what is drawn: the primitives after hatches are removed and the crop applied
function ovClipSeg(a, b, C) {
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
  for (let i = 0, n = C.length; i < n; i++) {
    const c0 = C[i], c1 = C[(i + 1) % n], nx = -(c1[1] - c0[1]), ny = c1[0] - c0[0], num = nx * (a[0] - c0[0]) + ny * (a[1] - c0[1]), den = nx * dx + ny * dy;
    if (Math.abs(den) < 1e-18) { if (num < 0) return null; continue; }
    const t = -num / den; if (den > 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t; if (t0 > t1) return null;
  }
  return [t0, t1];
}
function ovClipRing(r, C) {   // Sutherland-Hodgman against a convex counter-clockwise polygon
  let out = r;
  for (let i = 0, n = C.length; i < n && out.length; i++) {
    const c0 = C[i], c1 = C[(i + 1) % n], nx = -(c1[1] - c0[1]), ny = c1[0] - c0[0], inside = p => nx * (p[0] - c0[0]) + ny * (p[1] - c0[1]) >= 0, inp = out; out = [];
    for (let j = 0; j < inp.length; j++) {
      const a = inp[j], b = inp[(j + 1) % inp.length], ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) { const da = nx * (a[0] - c0[0]) + ny * (a[1] - c0[1]), db = nx * (b[0] - c0[0]) + ny * (b[1] - c0[1]), t = da / (da - db); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
    }
  }
  return out;
}
function ovCropRing(crop) { if (!crop || crop.length < 3) return null; return ovAreaS(crop) < 0 ? crop.slice().reverse() : crop; }
// a PDF overlay's linework sorted out for "Remove all hatches" and "Remove all text" (units: PDF points, 1 pt = 0.353 mm on the sheet).
// CAD PDFs draw most hatching as plain strokes (rows of parallel lines at an even spacing, or dense fields of dots and dashes) and most text as
// geometry (SHX letters as short strokes, TrueType letters as filled outlines), so neither is marked as such in the file: they are found by their shape.
// Marks p.hatch (hatching) and p.vtxt (text drawn as geometry).
function ovClassifyPdf(prims) {
  const bb = p => { let x0 = 1e300, y0 = 1e300, x1 = -1e300, y1 = -1e300; const pts = p.k === 'f' ? p.L.flat() : p.P; for (const q of pts) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; } return [x0, y0, x1, y1]; };
  const segs = [];
  // 1. hatching made of strokes: straight segments of one colour, width and direction whose lines sit at an even spacing (up to ~4 mm apart), checked area by area
  for (const p of prims) {
    if (p.k !== 'p' || p.c || p.P.length !== 2 || p.hatch) continue; const a = p.P[0], b = p.P[1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 0.3) continue;
    let ang = Math.atan2(dy, dx); if (ang < 0) ang += Math.PI; if (ang >= Math.PI - 1e-9) ang -= Math.PI;
    segs.push({ p, L, ang, mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 });
  }
  const groups = new Map(), CELL = 240;
  for (const g of segs) { const k = g.p.col + '|' + Math.round(g.p.w * 100) + '|' + Math.round(g.ang * 180 / Math.PI) % 180 + '|' + Math.floor(g.mx / CELL) + ',' + Math.floor(g.my / CELL); let a = groups.get(k); if (!a) groups.set(k, a = []); a.push(g); }
  for (const G of groups.values()) {
    if (G.length < 5) continue; const nx = -Math.sin(G[0].ang), ny = Math.cos(G[0].ang);
    for (const g of G) g.d = g.mx * nx + g.my * ny; G.sort((u, v) => u.d - v.d);
    const lines = []; for (const g of G) { const l = lines[lines.length - 1]; if (l && g.d - l.d < 0.35) l.s.push(g); else lines.push({ d: g.d, s: [g] }); }   // segments on the same line (a hatch line broken by a hole)
    if (lines.length < 5) continue;
    let i = 0;
    while (i < lines.length - 1) {   // runs of lines at the same spacing (within 12 %), spacing 0.6 - 12 pt
      const gap = lines[i + 1].d - lines[i].d; if (!(gap >= 0.6 && gap <= 12)) { i++; continue; }
      let j = i + 1; while (j + 1 < lines.length) { const g2 = lines[j + 1].d - lines[j].d; if (Math.abs(g2 - gap) <= gap * 0.12 || Math.abs(g2 - 2 * gap) <= gap * 0.12) j++; else break; }   // (a skipped line, where a hole cuts it out entirely, is allowed)
      if (j - i >= 4) {   // hatch lines are long next to their spacing (letters drawn as strokes are not: their strokes are about as long as they are apart)
        const Ls = []; for (let k = i; k <= j; k++) Ls.push(lines[k].s.reduce((t, g) => t + g.L, 0)); Ls.sort((u, v) => u - v);
        if (Ls[Ls.length >> 1] >= 2.5 * gap) for (let k = i; k <= j; k++) for (const g of lines[k].s) g.p.hatch = true;
      }
      i = Math.max(j, i + 1);
    }
  }
  // 2. stippled hatching (gravel, sand, grass): fields of tiny strokes or dots, many to a small area
  const tiny = prims.filter(p => !p.hatch && (p.k === 'p' || p.k === 'f') && (() => { const b = bb(p); return Math.max(b[2] - b[0], b[3] - b[1]) < 1.6; })());
  if (tiny.length >= 20) {
    const cell = new Map(), key = (x, y) => Math.floor(x / 14) + ',' + Math.floor(y / 14);
    for (const p of tiny) { const b = bb(p), k = key((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); cell.set(k, (cell.get(k) || 0) + 1); p._c = k; }
    for (const p of tiny) { const [cx, cy] = p._c.split(',').map(Number); let n = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) n += cell.get((cx + a) + ',' + (cy + b)) || 0; if (n >= 12) p.hatch = true; delete p._c; }
  }
  // 3. text drawn as geometry: letters are small (up to ~4.5 mm tall), come several together along a line, and (as filled outlines) are made of curves
  const small = [];
  for (const p of prims) {
    if (p.k === 't' || (p.hatch && p.k !== 'f')) continue; const b = bb(p), w = b[2] - b[0], h = b[3] - b[1], mn = Math.min(w, h), mx = Math.max(w, h);
    if (p.k === 'f') {   // a filled outline: a letter, or a whole word as one shape
      if (p.fillPat) continue; const n = p.L.reduce((a, r) => a + r.length, 0);
      if (mn > 0.4 && mn <= 13 && mx <= 700 && n / p.L.length >= 7 && (p.L.length >= 2 || mx <= 13)) small.push({ p, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, s: mn, word: mx > 13 });
    } else if (mx >= 0.6 && mx <= 11) small.push({ p, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, s: mx });   // a stroke: one letter, or part of one
  }
  if (small.length) {
    const C = 12, grid = new Map(), key = (x, y) => Math.floor(x / C) + ',' + Math.floor(y / C);
    for (const c of small) { const k = key(c.x, c.y); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(c); }
    const near = c => { const gx = Math.floor(c.x / C), gy = Math.floor(c.y / C), r = Math.max(4, c.s * 1.8), out = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of grid.get((gx + a) + ',' + (gy + b)) || []) if (o !== c && Math.hypot(o.x - c.x, o.y - c.y) <= r && o.s <= c.s * 3 && c.s <= o.s * 3) out.push(o); return out; };
    for (const c of small) { if (c.word) { c.p.vtxt = true; continue; } c.nb = near(c); if (c.nb.length >= 2) c.core = true; }   // inside a word: at least two other letter-sized pieces close by
    for (const c of small) if (c.core) c.p.vtxt = true; else if (c.nb && c.nb.some(o => o.core)) c.p.vtxt = true;   // the first and last letters: next to one inside a word
  }
  return prims;
}
function ovVisible(ov) {
  const key = (ov.noHatch ? 1 : 0) + (ov.noText ? 'T' : '') + (ov.contShow === false ? 'C' : '') + '|' + (ov.crop ? ov.crop.map(p => p[0].toFixed(4) + ',' + p[1].toFixed(4)).join(';') : '');
  if (ov._vis && ov._visKey === key && ov._visDoc === ov.doc) return ov._vis;
  const C = ovCropRing(ov.crop), out = []; let cx0 = 0, cy0 = 0, cx1 = 0, cy1 = 0;
  if (C) { cx0 = Math.min(...C.map(p => p[0])); cx1 = Math.max(...C.map(p => p[0])); cy0 = Math.min(...C.map(p => p[1])); cy1 = Math.max(...C.map(p => p[1])); }
  const inC = (x, y) => { for (let i = 0, n = C.length; i < n; i++) { const c0 = C[i], c1 = C[(i + 1) % n]; if ((-(c1[1] - c0[1])) * (x - c0[0]) + (c1[0] - c0[0]) * (y - c0[1]) < 0) return false; } return true; };
  for (const p of ov.doc.prims) {
    if (p.hatch && ov.noHatch) continue;
    if ((p.k === 't' || p.vtxt) && ov.noText) continue;
    if (p.ct && ov.contShow === false) continue;
    if (!C) { out.push(p); continue; }
    if (p.k === 't') { if (inC(p.x, p.y)) out.push(p); continue; }
    if (p.k === 'f') { const L = []; for (const r of p.L) { const q = ovClipRing(r, C); if (q.length >= 3) L.push(q); } if (L.length) out.push(Object.assign({}, p, { L })); continue; }
    let mnx = 1e300, mxx = -1e300, mny = 1e300, mxy = -1e300; for (const q of p.P) { if (q[0] < mnx) mnx = q[0]; if (q[0] > mxx) mxx = q[0]; if (q[1] < mny) mny = q[1]; if (q[1] > mxy) mxy = q[1]; }
    if (mxx < cx0 || mnx > cx1 || mxy < cy0 || mny > cy1) continue;
    const P = p.c ? p.P.concat([p.P[0]]) : p.P, pieces = []; let curr = null;
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], t = ovClipSeg(a, b, C); if (!t) { curr = null; continue; }
      const A = [a[0] + t[0] * (b[0] - a[0]), a[1] + t[0] * (b[1] - a[1])], B = [a[0] + t[1] * (b[0] - a[0]), a[1] + t[1] * (b[1] - a[1])];
      if (curr && t[0] === 0) curr.push(B); else { curr = [A, B]; pieces.push(curr); }
      if (t[1] < 1) curr = null;
    }
    if (pieces.length === 1 && p.c && pieces[0].length === P.length) out.push(p); else for (const pc of pieces) out.push(Object.assign({}, p, { P: pc, c: false }));
  }
  ov._vis = out; ov._visKey = key; ov._visDoc = ov.doc; return out;
}
function ovLocalBox(ov) {   // the overlay's own frame in local coordinates (the crop if there is one, else everything drawn), as four corners
  if (ov.crop && ov.crop.length >= 3) { const xs = ov.crop.map(p => p[0]), ys = ov.crop.map(p => p[1]); if (ov.crop.length === 4) return ov.crop; const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
  if (ov.frame && ov.frame.length === 4 && Array.isArray(ov.frame[0])) return ov.frame;
  const b = ov.doc.bbox; return [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
}

// ---- the overlay on the plan (sheet mm)
function overlaySvg(o, tf, M, D) {
  const ov = o.overlay; if (!ov || !ov.doc || ov.show === false) return '';
  const T = ov.T, S = (T.s * 1000 / D), toS = (x, y) => { const g = ovToGround(T, x, y); return tf(g[0], g[1]); };
  const op = Math.max(0.05, Math.min(1, ov.op == null ? 0.6 : ov.op)), out = [`<g id="ovl${o.ovIdx ? o.ovIdx + 1 : ''}" data-layer="PROPOSED${o.ovIdx ? ' ' + (o.ovIdx + 1) : ''}" opacity="${f2(op)}" font-family="Arial, Helvetica, sans-serif">`];
  if (ov.doc.raster) {
    const r = ov.doc.raster, o0 = toS(0, r.h), ux = toS(r.w, r.h), vy = toS(0, 0), a = [(ux[0] - o0[0]) / r.w, (ux[1] - o0[1]) / r.w], b = [(vy[0] - o0[0]) / r.h, (vy[1] - o0[1]) / r.h];
    out.push(`<image href="${r.href}" xlink:href="${r.href}" x="0" y="0" width="${r.w}" height="${r.h}" preserveAspectRatio="none" transform="matrix(${a[0].toFixed(6)} ${a[1].toFixed(6)} ${b[0].toFixed(6)} ${b[1].toFixed(6)} ${o0[0].toFixed(3)} ${o0[1].toFixed(3)})"/></g>`);
    return out.join('');
  }
  const FC = ov.lineCol && /^#[0-9a-f]{6}$/i.test(ov.lineCol) ? ov.lineCol : null, CC = ov.contCol && /^#[0-9a-f]{6}$/i.test(ov.contCol) ? ov.contCol : null, colOf = p => (p.ct && CC) || FC || p.col, vis = ovVisible(ov), fx0 = M.x - 30, fy0 = M.y - 30, fx1 = M.x + M.w + 30, fy1 = M.y + M.h + 30, fills = [], lines = new Map(), texts = [];
  const hit = (x0, y0, x1, y1) => !(x1 < fx0 || x0 > fx1 || y1 < fy0 || y0 > fy1);
  for (const p of vis) {
    if (p.k === 'f') {
      let d = '', x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const r of p.L) { r.forEach((q, i) => { const s = toS(q[0], q[1]); if (s[0] < x0) x0 = s[0]; if (s[0] > x1) x1 = s[0]; if (s[1] < y0) y0 = s[1]; if (s[1] > y1) y1 = s[1]; d += (i ? 'L' : 'M') + f2(s[0]) + ' ' + f2(s[1]); }); d += 'Z'; }
      if (hit(x0, y0, x1, y1)) fills.push(`<path d="${d}" fill="${colOf(p)}" fill-opacity="${f2(p.a)}" fill-rule="evenodd" stroke="none"/>`);
    } else if (p.k === 'p') {
      let d = '', x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      p.P.forEach((q, i) => { const s = toS(q[0], q[1]); if (s[0] < x0) x0 = s[0]; if (s[0] > x1) x1 = s[0]; if (s[1] < y0) y0 = s[1]; if (s[1] > y1) y1 = s[1]; d += (i ? 'L' : 'M') + f2(s[0]) + ' ' + f2(s[1]); });
      if (p.c) d += 'Z'; if (!hit(x0, y0, x1, y1)) continue;
      const k = colOf(p) + '|' + f2(p.w); lines.set(k, (lines.get(k) || '') + d);
    } else {
      const a = toS(p.x, p.y), b = toS(p.x + Math.cos(p.r), p.y + Math.sin(p.r)); if (!hit(a[0], a[1], a[0], a[1])) continue;
      const hs = p.h * S; if (hs < 0.7 || hs > 60) continue;
      let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, al = p.al; if (ang > 90.5 || ang < -89.5) { ang += ang > 0 ? -180 : 180; al = al === 'l' ? 'r' : al === 'r' ? 'l' : al; }   // text never reads upside down
      const fs = hs / 0.716, anchor = al === 'c' ? 'middle' : al === 'r' ? 'end' : 'start', ls = ovCtText(p, ov).split('\n'), dy0 = p.va === 't' ? fs * 0.72 : p.va === 'm' ? fs * 0.36 : 0;
      texts.push(`<text transform="translate(${f2(a[0])} ${f2(a[1])}) rotate(${f2(ang)})" font-size="${f2(fs)}" fill="${colOf(p)}" text-anchor="${anchor}">${ls.map((l, i) => `<tspan x="0" y="${f2(dy0 + i * fs * 1.25)}">${esc(l)}</tspan>`).join('')}</text>`);
    }
  }
  for (const f of fills) out.push(f);
  for (const [k, d] of lines) { const [col, w] = k.split('|'); out.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`); }
  for (const t of texts) out.push(t);
  out.push('</g>'); return out.join('');
}

// markup layers (o.mlayers): a drawing's own layer name, when it is not the default MARKUP layer
const mlName = (s, o) => { if (!s || s.imp || s.cat || s.struct) return null; const L = ((o && o.mlayers) || []).find(l => l.id === (s.ml || 'm0')); const n = L && String(L.name || '').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim(); return n && n !== 'MARKUP' ? n : null; };
const LE_OF = { open: 'OpenArrow', closed: 'ClosedArrow', filled: 'ClosedArrow', dot: 'Circle', tick: 'Slash', none: 'None' };   // PDF line endings
function markupSvg(model, o, tf) {
  const list = (o.shapes || []).filter(s => s && s.pts && s.pts.length >= 2 && (s.struct ? o.buildings !== false : ((!s.imp && !s.cat) || o.drain || (s.cat && o.drainCats) || (s.imp && o.impShow)))); if (!list.length) return '';
  const D = model.plan.D, g = [];
  if (o.annots) {   // PDF with editable markups: each drawing becomes an annotation (line, polyline, polygon or ellipse) instead of page content
    for (const s of list) {
      if (s.usvc || s.psvc || s.plb || s.fl || s.dpave) continue;   // drawn-in services go with the services, proposed lot boundaries with the lots, feature lines with the earthworks
      const isC = !!s.cat, isS = !!s.struct, gm = markupGeom(s, tf, D), col = isC ? catSty(s).line : isS ? '#666666' : s.imp ? DR_COL.imp : (MARK_COL[s.col] || MARK_COL.red), w = isC ? catSty(s).w : isS ? 0.35 : s.imp ? 0.4 : (+s.w || 0.5), fa = isC ? catSty(s).fa : markupFillA(s);
      const base = { id: 's' + s.id, layer: isC ? 'PR-DRAIN-CATCHMENTS' : isS ? 'PR-STRUCTURES' : s.imp ? 'PR-DRAIN-PAVEMENT' : 'PR-MARKUP' + (mlName(s, o) ? ' ' + mlName(s, o) : ''), subj: isC ? 'Catchment' : isS ? 'Structure' : s.imp ? 'Pavement area' : ({ line: 'Line', poly: 'PolyLine', polygon: 'Polygon', circle: 'Ellipse' })[s.type] || 'Polygon',
        stroke: col, sw: w, dash: s.imp ? [2.4, 1.2] : isC ? (catSty(s).dash ? catSty(s).dash.split(' ').map(Number) : null) : null, fill: fa ? (isC ? catSty(s).fill : (s.fc && MARK_COL[s.fc]) || col) : null, fillOp: fa || 0, op: 1 };
      if (!isC && !isS && !s.imp && lineOp(s) < 0.999) { base.op = Math.max(0.05, lineOp(s)); base.fillOp = Math.min(1, (fa || 0) / base.op); }
      if (!isC && !isS && !s.imp) base.subj = ({ line: 'Line', arrow: 'Arrow', arc: 'Arc', poly: 'PolyLine', polygon: 'Polygon', rect: 'Rectangle', circle: 'Ellipse', dim: 'Length' })[s.type] || 'Polygon';
      const SP0 = s.pts.map(p => tf(p[0], p[1])), SPE = hasFil(s) ? effPts(s).map(p => tf(p[0], p[1])) : SP0;
      if (gm.d == null) o.annots.push(Object.assign(base, { kind: 'circle', cx: gm.cx, cy: gm.cy, r: gm.r }));
      else if (s.type === 'arrow') { const [ht, hs] = arrowTip(s); o.annots.push(Object.assign(base, { kind: 'line', pts: SP0, le: ['None', LE_OF[ht]], headG: headGeom(SP0[0], SP0[1], arrowLen(s) * hs, ht) })); }
      else if (s.type === 'dim') { const dl = dimLabel(s, tf), ht = arrowTip(s)[0]; o.annots.push(Object.assign(base, { kind: 'line', pts: SP0.slice(0, 2), dimP: dimParts(SP0[0], SP0[1], SP0[2] || null, 1, s.w, ...arrowTip(s)), le: [LE_OF[ht], LE_OF[ht]], ext: 1.6 * TS, cap: dl })); }
      else if (s.type === 'arc') o.annots.push(Object.assign(base, { kind: 'polyline', pts: arcPts(SP0[0], SP0[1], SP0[2]) }));
      else if (s.type === 'rect' && !hasFil(s) && SP0.length === 4 && SP0.every((q, i) => { const r = SP0[(i + 1) % 4]; return Math.abs(q[0] - r[0]) < 0.01 || Math.abs(q[1] - r[1]) < 0.01; })) o.annots.push(Object.assign(base, { kind: 'square', pts: SP0 }));
      else o.annots.push(Object.assign(base, { kind: s.type === 'line' && !hasFil(s) ? 'line' : s.type === 'poly' || s.type === 'line' ? 'polyline' : 'polygon', pts: SPE }));
      const lab = (lines, fs, bold) => { const lp = markupLabel(s, tf), W = Math.max(...lines.map(l => helvW(l, fs, bold))) + fs, H = lines.length * fs * 1.25 + fs * 0.6; o.annots.push({ kind: 'text', id: 'l' + s.id, layer: base.layer, subj: 'Text Box', rect: [lp[0] - W / 2, lp[1] - H / 2, lp[0] + W / 2, lp[1] + H / 2], lines, fs, lh: fs * 1.25, pad: fs * 0.3, align: 'c', bold, fcol: '#000000', stroke: null, sw: 0, fill: null, fillOp: 0, op: 1 }); };
      if (isC) { const fiV = s.showFi !== false ? catFiOf(model, o, s) : null; lab([String(s.name || '')].concat(s.area ? [areaLabel(shapeArea(s), s.au)] : [], fiV != null ? ['FI ' + fiV.toFixed(2)] : []), 4.4 * TS, true);
        if (hasTcPath(s)) o.annots.push({ kind: 'polyline', id: 'tc' + s.id, layer: 'PR-DRAIN-TC-PATH', subj: 'Flow path', contents: tcPathLabel(s.qpt), pts: s.qpt.path.map(q => tf(q[0], q[1])), le: ['None', 'ClosedArrow'], stroke: catSty(s).line, sw: 0.4, dash: [2.2, 1.1], fill: null, fillOp: 0, op: 1 }); }
      else if (hasAreaLbl(s)) lab([areaLabel(shapeArea(s), s.au)], 4.2 * TS, true);
    }
    return '';
  }
  for (const s of list) {
    if (s.usvc || s.psvc || s.plb || s.fl || s.dpave) {   // a drawn-in existing (or proposed) service is drawn with the services (a feature line with the earthworks) (and a proposed lot boundary with the lots); here only what picks it up for editing
      if (o.editing) { const gm = markupGeom(s, tf, D), id = esc(String(s.id)); if (gm.d != null) g.push(`<path class="shph" data-sid="${id}" d="${gm.d}" ${s.dpave ? 'fill="#000" fill-opacity="0" pointer-events="all"' : 'fill="none" pointer-events="stroke"'} stroke="#000" stroke-opacity="0" stroke-width="3"/>`); else g.push(`<circle class="shph" data-sid="${id}" cx="${gm.cx.toFixed(2)}" cy="${gm.cy.toFixed(2)}" r="${Math.max(1.6, gm.r).toFixed(2)}" fill="#000" fill-opacity="0" pointer-events="all"/>`); }
      continue; }
    const gi = g.length, lyr = mlName(s, o);
    const isC = !!s.cat, isS = !!s.struct, gm = markupGeom(s, tf, D), col = isC ? catSty(s).line : isS ? '#666' : s.imp ? DR_COL.imp : (MARK_COL[s.col] || MARK_COL.red), w = isC ? catSty(s).w : isS ? 0.35 : s.imp ? 0.4 : (+s.w || 0.5), id = esc(String(s.id)), fa = isC ? catSty(s).fa : markupFillA(s);
    const at = gm.d != null ? `d="${gm.d}"` : `cx="${gm.cx.toFixed(2)}" cy="${gm.cy.toFixed(2)}" r="${gm.r.toFixed(2)}"`, tag = gm.d != null ? 'path' : 'circle';
    if (fa) g.push(`<${tag} class="shf" data-sid="${id}" ${at} fill="${isC ? catSty(s).fill : (s.fc && MARK_COL[s.fc]) || col}" fill-opacity="${fa}" stroke="none"/>`);   // the transparent solid fill, under its outline
    if (isS && s.extB != null && o.drain) g.push(`<${tag} class="shf" data-sid="${id}" ${at} fill="${DR_COL.bld}" fill-opacity="${DR_ALPHA.bld}" stroke="none"/>`);   // a roof area brought in for an external catchment: the roof colour, as on the site
    if (isS) g.push(`<${tag} class="shs" data-sid="${id}" ${at} fill="none" stroke="#fff" stroke-opacity="0.65" stroke-width="0.9"/>`);   // a structure: grey outline with a white halo, like the mapped buildings
    const lo = !isC && !isS && !s.imp && lineOp(s) < 0.999 ? Math.max(0.05, lineOp(s)) : 1;   // line transparency (fill transparency is its own)
    if (gm.hd) g.push(`<path class="shx" data-hid="${id}" d="${gm.hd}" fill="${col}"${lo < 1 ? ` fill-opacity="${lo}"` : ''} stroke="none"/>`);   // filled arrowheads and dots
    g.push(`<${tag} class="shp" data-sid="${id}" ${at} fill="none" stroke="${col}" stroke-width="${w}"${lo < 1 ? ` stroke-opacity="${lo}"` : ''}${s.imp ? ' stroke-dasharray="2.4 1.2"' : isC ? (catSty(s).dash ? ` stroke-dasharray="${catSty(s).dash}" stroke-linecap="butt"` : '') : ''}/>`);
    if (isC) {   // the catchment name (double-click to edit) and its area, at the middle of the catchment
      const TK = TS * (PG.mode === 'model' ? 1.8 : 1), lp = markupLabel(s, tf), t1 = (extra) => `text-anchor="middle" font-family="Helvetica, Arial, sans-serif" fill="#000" stroke="#fff" stroke-width="${f2(1.3 * TK)}" stroke-linejoin="round" paint-order="stroke"${extra}`;
      g.push(`<g class="catl" data-lid="${id}" data-cid="${id}" transform="translate(${lp[0].toFixed(2)} ${lp[1].toFixed(2)})" pointer-events="none"><text class="catn" y="${f2(s.area ? -0.5 * TK : 1.6 * TK)}" font-size="${f2(4.8 * TK)}" font-weight="700" ${t1('')}>${esc(s.name || '')}</text>`
        + (s.area ? `<text y="${f2(4.3 * TK)}" font-size="${f2(4.0 * TK)}" font-weight="400" ${t1('')}>${areaLabel(shapeArea(s), s.au)}</text>` : '')
        + (s.showFi !== false && catFiOf(model, o, s) != null ? `<text class="catfi" y="${f2((s.area ? 8.9 : 6.2) * TK)}" font-size="${f2(4.0 * TK)}" font-weight="400" ${t1('')}>FI ${catFiOf(model, o, s).toFixed(2)}</text>` : '') + `</g>`);
      if (hasTcPath(s)) {   // the longest flow path used for its time of concentration: dashed, an arrow at the point, and its length, grade and tc along it
        const TKt = PG.mode === 'model' ? 2 : 1, P = s.qpt.path.map(q => tf(q[0], q[1])), n = P.length, a = P[n - 2], b = P[n - 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), al = 2.4, aw = 0.9, cl = catSty(s).line;
        const tip = `M${f2(b[0])} ${f2(b[1])}L${f2(b[0] - al * Math.cos(ang) + aw * Math.sin(ang))} ${f2(b[1] - al * Math.sin(ang) - aw * Math.cos(ang))}L${f2(b[0] - al * Math.cos(ang) - aw * Math.sin(ang))} ${f2(b[1] - al * Math.sin(ang) + aw * Math.cos(ang))}Z`;
        let Lt = 0; const seg = []; for (let i = 1; i < n; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push(d); Lt += d; }
        let k = 0, acc = 0; const at = Lt * 0.33; while (k < seg.length - 1 && acc + seg[k] < at) acc += seg[k++]; const u = seg[k] > 0 ? (at - acc) / seg[k] : 0, mx = P[k][0] + (P[k + 1][0] - P[k][0]) * u, my = P[k][1] + (P[k + 1][1] - P[k][1]) * u;
        let ta = Math.atan2(P[k + 1][1] - P[k][1], P[k + 1][0] - P[k][0]) * 180 / Math.PI; if (ta > 90) ta -= 180; if (ta < -90) ta += 180;
        g.push(`<g data-layer="PR-DRAIN-TC-PATH" pointer-events="none"><path d="M${P.map(q => f2(q[0]) + ' ' + f2(q[1])).join('L')}" fill="none" stroke="#fff" stroke-opacity="0.8" stroke-width="1.1"/><path d="M${P.map(q => f2(q[0]) + ' ' + f2(q[1])).join('L')}" fill="none" stroke="${cl}" stroke-width="0.4" stroke-dasharray="2.2 1.1"/><path d="${tip}" fill="${cl}" stroke="none"/>`
          + (Lt > 25 ? `<text transform="translate(${f2(mx)} ${f2(my)}) rotate(${f2(ta)})" y="${f2(-1.2 * TS * TKt)}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${f2(3.2 * TS * TKt)}" fill="#000" stroke="#fff" stroke-width="${f2(1.1 * TS * TKt)}" stroke-linejoin="round" paint-order="stroke">${esc(tcPathLabel(s.qpt))}</text>` : '') + `</g>`);
      }
      if (s.cat && s.qpt && s.qpt.pour) g.push(qptSvg(s, tf, TS, esc));   // the flows at the point: its icon and callout
    } else if (s.type === 'dim') { const dl = dimLabel(s, tf); g.push(`<text class="shd" data-lid="${id}" transform="translate(${f2(dl.x)} ${f2(dl.y)}) rotate(${f2(dl.ang)})" text-anchor="middle" font-size="${f2(dl.fs)}" font-weight="400" font-family="Helvetica, Arial, sans-serif" fill="${col}"${lineOp(s) < 0.999 ? ` fill-opacity="${Math.max(0.05, lineOp(s))}"` : ''} stroke="#fff" stroke-width="${f2(0.9 * TS)}" stroke-linejoin="round" paint-order="stroke" pointer-events="none">${esc(dl.text)}</text>`);
    } else if (hasAreaLbl(s)) { const lp = markupLabel(s, tf); g.push(`<text class="sha" data-lid="${id}" x="${lp[0].toFixed(2)}" y="${(lp[1] + 1.5 * TS).toFixed(2)}" text-anchor="middle" font-size="${f2(4.2 * TS)}" font-weight="700" font-family="Helvetica, Arial, sans-serif" fill="#000" stroke="#fff" stroke-width="${f2(1.3 * TS)}" stroke-linejoin="round" paint-order="stroke" pointer-events="none">${areaLabel(shapeArea(s), s.au)}</text>`); }
    if (o.editing) g.push(`<${tag} class="shph" data-sid="${id}" ${at} ${fa || s.imp || isC || isS || s.pad ? 'fill="#000" fill-opacity="0" pointer-events="all"' : 'fill="none" pointer-events="stroke"'} stroke="#000" stroke-opacity="0" stroke-width="3.5"/>`);   // a wide invisible line (and the inside of a filled shape) to grab
    if (isC && o.editing) { const TK = TS * (PG.mode === 'model' ? 1.8 : 1), lp = markupLabel(s, tf), w = Math.max(helvW(String(s.name || ''), 4.8 * TK, true), s.area ? helvW(areaLabel(shapeArea(s), s.au), 4 * TK) : 0) + 2.4; g.push(`<g class="catlh" data-cid="${id}" transform="translate(${lp[0].toFixed(2)} ${lp[1].toFixed(2)})"><rect x="${f2(-w / 2)}" y="${f2(-4.4 * TK)}" width="${f2(w)}" height="${f2((s.showFi ? 14.8 : 10.2) * TK)}" fill="#000" fill-opacity="0" pointer-events="all"/></g>`); }   // the catchment label can be dragged to a new place (never exported)
    if (lyr) { const part = g.splice(gi).join(''); g.push(`<g data-layer="EX-MARKUP ${esc(lyr)}">${part}</g>`); }   // a drawing on its own markup layer: its own PDF layer
  }
  return `<g data-layer="EX-MARKUP" stroke-linejoin="round" stroke-linecap="round">${g.join('')}</g>`;
}
const NOTE_BG = { white: '#ffffff', none: null, grey: '#e6e6e6', yellow: '#fff3a0', blue: '#d6ecff', green: '#dcf5d6', pink: '#ffdcec' };   // callout and text box backgrounds
const noteBg = c => { const S = c && c.user ? c.st || {} : {}; if (S.fillOp != null && +S.fillOp <= 0) return null; return S.fill || '#ffffff'; };
// the callout being placed, drawn exactly as it will be (same style, box, leader and arrowhead), for the preview while the box follows the pointer
function calloutPreview(model, tf, u, text) {
  const cp = { cat: 'user', user: true, id: 'tmp', key: 'utmp', tb: false, x: u.x, y: u.y, off: u.off, ww: +u.ww || 0, bg: u.bg || '', st: noteSt(u), lines: String(text || 'CALLOUT TEXT').toUpperCase().split('\n') };
  try { const notes = placeConnNotes(model, tf, PG.map, [cp], [], [], null); return connNotesSvg(notes, false, null); } catch (e) { return ''; }
}
const connNotesSvg = (notes, editing, annots) => {
  if (!notes.length) return '';
  const g = [], lw = 0.25, f = v => (+v).toFixed(2);
  for (const n of notes) {
    const kz = n.c.user ? noteSzF(n.c.st) : 1, ah = 4.6 * TS * kz, aw = 1.3 * TS * kz, W = n.x1 - n.x0, H = n.y1 - n.y0, gm = connGeom(n.p, n, ah, aw, n.land);
    n.E = gm.E; n.side = gm.side; n.ah = ah; n.aw = aw;
    const usr = n.c.user, blank = usr && !n.lines.join('').trim(), S = usr ? (n.c.st || {}) : {};
    const op = S.op != null ? Math.max(0, Math.min(100, +S.op)) / 100 : 1, sc = S.col || '#000000', fc = S.fill || '#ffffff', fo = S.fillOp != null ? Math.max(0, Math.min(100, +S.fillOp)) / 100 : 1, tc = S.fcol || '#000000';
    const blw = S.lw != null ? +S.lw : lw, dash = { dash: [3, 1.5], dot: [0.1, 1.2], dashdot: [4, 1.2, 0.1, 1.2] }[S.ls], da = dash ? ` stroke-dasharray="${dash.map(v => f(v * Math.max(1, blw / 0.25) ** 0.5)).join(' ')}"${S.ls === 'dot' ? ' stroke-linecap="round"' : ''}` : '';
    const al = S.al === 'c' ? 'c' : S.al === 'r' ? 'r' : 'l', ax = al === 'c' ? (n.x0 + n.x1) / 2 : al === 'r' ? n.x1 - n.pad : n.x0 + n.pad, anchor = al === 'c' ? ' text-anchor="middle"' : al === 'r' ? ' text-anchor="end"' : '';
    const shift = S.sup ? -0.28 * n.fsBox : S.sub ? 0.22 * n.fsBox : 0, tAttr = `font-size="${f(n.fs)}" fill="${tc}"${op < 1 ? ` fill-opacity="${f(op)}"` : ''}${S.b ? ' font-weight="700"' : ''}${S.i ? ' font-style="italic"' : ''}${anchor}`;
    if (annots) {   // PDF with editable markups: a FreeText annotation (a callout with its leader, or a text box)
      annots.push({ kind: n.c.tb ? 'text' : 'callout', id: usr ? 'u' + n.c.id : 'k' + n.c.key, layer: usr ? 'NOTES' : 'EX-SERVICES-NOTES', subj: n.c.tb ? 'Text Box' : usr ? 'Callout' : 'Property connection', rect: [n.x0, n.y0, n.x1, n.y1], lines: n.lines, fs: n.fs, lh: n.lh, pad: n.pad, align: al, bold: !!S.b, italic: !!S.i, under: !!S.u, strike: !!S.s,
        fcol: tc, stroke: sc, sw: blw, dash: dash ? dash.map(v => v * Math.max(1, blw / 0.25) ** 0.5) : null, fill: fo > 0 ? fc : null, fillOp: fo, op, leader: n.c.tb ? null : [n.p, gm.E, [gm.side > 0 ? n.x0 : n.x1, gm.E[1]]], ah, aw });
      continue;
    }
    const deco = [];   // underline and strikethrough as lines (so they come out the same in the PDF and DXF)
    if (usr && (S.u || S.s) && !blank) n.lines.forEach((l, i) => {
      if (!l) return; const w = helvW(l, n.fs, !!S.b), xs = al === 'c' ? ax - w / 2 : al === 'r' ? ax - w : ax, yb = n.y0 + n.pad + n.fs * 0.72 + i * n.lh + shift, t = f(n.fs * 0.07);
      if (S.u) deco.push(`<path d="M${f(xs)} ${f(yb + n.fs * 0.14)}H${f(xs + w)}" stroke="${tc}" stroke-width="${t}"${op < 1 ? ` stroke-opacity="${f(op)}"` : ''}/>`);
      if (S.s) deco.push(`<path d="M${f(xs)} ${f(yb - n.fs * 0.33)}H${f(xs + w)}" stroke="${tc}" stroke-width="${t}"${op < 1 ? ` stroke-opacity="${f(op)}"` : ''}/>`);
    });
    g.push(`<g class="cn"${usr ? ` data-uid="${esc(n.c.id)}"` : ''} data-key="${esc(n.c.key)}" data-px="${f(n.p[0])}" data-py="${f(n.p[1])}" data-x0="${f(n.x0)}" data-y0="${f(n.y0)}" data-w="${f(W)}" data-h="${f(H)}" data-ah="${f(ah)}" data-aw="${f(aw)}" data-land="${f(n.land)}">`,
      `<g class="cnb"><path d="M${f(n.x0)} ${f(n.y0)}H${f(n.x1)}V${f(n.y1)}H${f(n.x0)}Z" fill="${fo > 0 ? fc : 'none'}"${fo > 0 && fo < 1 ? ` fill-opacity="${f(fo)}"` : ''}${fo > 0 ? '' : ' pointer-events="all"'} stroke="${sc}" stroke-width="${f(blw)}"${op < 1 ? ` stroke-opacity="${f(op)}"` : ''}${da} stroke-linejoin="miter"/>`,
      ...(blank ? (editing ? [`<text x="${f(n.x0 + n.pad)}" y="${f(n.y0 + n.pad + n.fs * 0.72)}" font-size="${f(n.fs * 0.8)}" font-style="italic" fill="#999">CLICK TO EDIT</text>`] : []) : n.lines.map((l, i) => `<text x="${f(ax)}" y="${f(n.y0 + n.pad + n.fs * 0.72 + i * n.lh + shift)}" ${tAttr}>${esc(l)}</text>`)), ...deco, `</g>`,
      ...(n.c.tb ? [] : [`<path class="cnl" d="${gm.leaderD}" fill="none" stroke="${sc}" stroke-width="0.5"${op < 1 ? ` stroke-opacity="${f(op)}"` : ''} stroke-linejoin="miter"/>`,
      `<path class="cna" d="${gm.arrowD}" fill="${sc}" stroke="${sc}" stroke-width="0.1"${op < 1 ? ` fill-opacity="${f(op)}" stroke-opacity="${f(op)}"` : ''}/>`]),
      ...(editing && usr ? [`<rect class="cnr" x="${f(n.x1 - 2.2 * TS)}" y="${f(n.y1 - 2.2 * TS)}" width="${f(3.2 * TS)}" height="${f(3.2 * TS)}" fill="#fff" stroke="#000" stroke-width="0.25"/>`] : []),
      ...(editing && !n.c.tb ? [`<circle class="cnh" cx="${f(n.p[0])}" cy="${f(n.p[1])}" r="${f(4.5 * TS)}" fill="none" stroke="none" pointer-events="all"/>`] : []), `</g>`);
  }
  if (annots) return '';
  const data = notes.map(n => ({ p: n.p.map(v => +v.toFixed(3)), E: n.E.map(v => +v.toFixed(3)), side: n.side, x0: +n.x0.toFixed(3), x1: +n.x1.toFixed(3), y0: +n.y0.toFixed(3), y1: +n.y1.toFixed(3), lines: n.lines, fs: +n.fs.toFixed(3), lh: +n.lh.toFixed(3), pad: +n.pad.toFixed(3), ah: +n.ah.toFixed(3), aw: +n.aw.toFixed(3), tb: n.c.tb ? 1 : 0, bg: noteBg(n.c), st: n.c.user ? (n.c.st || {}) : undefined, fsBox: +(n.fsBox || n.fs).toFixed(3) }));
  return `<g id="connnotes" data-layer="EX-SERVICES-NOTES" data-notes="${esc(JSON.stringify(data))}" font-family="Helvetica, Arial, sans-serif">${g.join('')}</g>`;
};
// SVG for the services layer (inside the clipped map group) – returns the markup and the legend rows that were drawn
// sewer and stormwater: which way a line flows, from the invert levels in its data (USIL and DSIL). 1: from its first point to its last; -1: the other way; 0: not known (no levels, or level).
// The data does not say which end is which: the end with the more even cover below the ground is taken as the upstream one (as in the 3D model); with no ground there, the line's own order
function svcFlowDir(model, it, a, p) {
  if (!it || !it.x2 || !p || p.length < 2) return 0;
  const t = String(it.x2(a) || ''), u = /USIL\s+(-?\d+(?:\.\d+)?)/.exec(t), d = /DSIL\s+(-?\d+(?:\.\d+)?)/.exec(t); if (!u || !d) return 0;
  const us = +u[1], ds = +d[1]; if (!isFinite(us) || !isFinite(ds) || Math.abs(us - ds) < 0.005) return 0;
  const q0 = p[0], q1 = p[p.length - 1]; let gs = null, ge = null; try { gs = levelAtRaw(model, q0[0], q0[1]); ge = levelAtRaw(model, q1[0], q1[1]); } catch (e) { /* no levels */ }
  let fwd = true;
  if (gs != null && ge != null && isFinite(gs) && isFinite(ge)) fwd = !(Math.abs((gs - ds) - (ge - us)) + 0.05 < Math.abs((gs - us) - (ge - ds)));
  const i0 = fwd ? us : ds, i1 = fwd ? ds : us; return i0 > i1 ? 1 : -1;
}
// small flow arrows along a line (in its own units): every step, clear of the middle (where the line's label goes) when mid is set; each a triangle [tip, left, right]
function flowArrows(piece, dir, step, len, hw, mid) {
  const P = dir < 0 ? piece.slice().reverse() : piece, out = []; let L = 0; const cum = [0];
  for (let i = 1; i < P.length; i++) { L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); cum.push(L); }
  if (!(L > len * 4)) return out;
  const at = s0 => { let i = 1; while (i < P.length - 1 && cum[i] < s0) i++; const sl = cum[i] - cum[i - 1] || 1, t = (s0 - cum[i - 1]) / sl, dx = (P[i][0] - P[i - 1][0]) / sl, dy = (P[i][1] - P[i - 1][1]) / sl;
    const x = P[i - 1][0] + t * (P[i][0] - P[i - 1][0]), y = P[i - 1][1] + t * (P[i][1] - P[i - 1][1]);
    return [[x + dx * len / 2, y + dy * len / 2], [x - dx * len / 2 - dy * hw, y - dy * len / 2 + dx * hw], [x - dx * len / 2 + dy * hw, y - dy * len / 2 - dx * hw]]; };
  const ss = []; for (let s0 = step / 2; s0 < L - len; s0 += step) if (!(mid && Math.abs(s0 - L / 2) < mid)) ss.push(s0);
  if (!ss.length) ss.push(mid && L / 2 > mid + len * 2 ? Math.max(len * 2, L / 2 - mid - len) : L * 0.25);
  for (const s0 of ss) out.push(at(s0)); return out;
}
function drawServices(model, o, tf, M, obst) {   // obst: label boxes already on the plan (house numbers, contour and easement labels) that the service labels keep clear of
  const obstA = obst || [], lbl = [], flip = b => ({ x: b.x, y: -b.y, a: -b.a, x0: -b.hw, x1: b.hw, y0: -b.hh, y1: b.hh }), clear = (b, m) => !obstA.some(q => boxHit(b, q, m)) && !lbl.some(q => boxHit(b, q, m));
  const out = [], legend = [], placed = [], placedP = [], placedPC = [], segs = [], boxes = obstA.map(flip), ptJobs = []; let nPt = 0, nFH = 0;
  const inset = { x0: M.x + 4, y0: M.y + 4, x1: M.x + M.w - 4, y1: M.y + M.h - 4 }, vis = { x0: M.x - 10, y0: M.y - 10, x1: M.x + M.w + 10, y1: M.y + M.h + 10 };   // vis: what is drawn (the map, with a margin past its clip)
  let nLab = 0, nC = 0;
  for (const cat of UG_ORDER) {
    const on = o.services && o.services[cat], data = svcView(model, cat);
    if (!on) continue;
    if (!data) continue;
    const def = UG[cat], groups = new Map(), pts = new Map(), labels = [], pump = new Set(); let outl = '';
    for (const r of data.results) {
      const it = r.item;
      for (const ft of r.feats) {
        const a = ft.attributes || {}, g = ft.geometry;
        if (it.kind === 'point') {
          if (g.x == null) continue; const q = tf(g.x, g.y);
          if (q[0] < M.x - 2 || q[0] > M.x + M.w + 2 || q[1] < M.y - 2 || q[1] > M.y + M.h + 2) continue;
          let s;
          const sz = it.size && it.size(ft.attributes || {});
          if (sz) {   // true-to-size footprint (ground metres -> paper)
            const kk = 1000 / model.plan.D;
            if (sz.r) { const r = Math.max(0.35, sz.r * kk); s = { d: `M${f2(q[0] - r)} ${f2(q[1])}a${f2(r)} ${f2(r)} 0 1 0 ${f2(2 * r)} 0a${f2(r)} ${f2(r)} 0 1 0 ${f2(-2 * r)} 0Z`, fill: '#fff', unk: !!sz.unk }; }
            else { const hl = sz.l / 2, hw = sz.w / 2; s = { d: rotPit(hl, hw, pitAngle(model, g.x, g.y)).map((c, i) => { const t = tf(g.x + c[0], g.y + c[1]); return (i ? 'L' : 'M') + f2(t[0]) + ' ' + f2(t[1]); }).join('') + 'Z', fill: '#fff' }; }
          } else s = ugSymbol(it.symf ? it.symf(a) : it.sym, q[0], q[1]);
          if (it.sym === 'hyd') {   // fire hydrants are always labelled FH (any further detail the data holds follows when the extended info is on)
            if (q[0] > inset.x0 && q[0] < inset.x1 && q[1] > inset.y0 && q[1] < inset.y1 && nFH < 60) {
              nFH++; ptJobs.push({ cat, q, ls: ['FH'].concat(o.svcExt && it.xp ? it.xp(a).filter(Boolean) : []), color: def.color, fh: true, r: 2.2 });
            }
          } else if (o.svcExt && (it.xp || it.sym === 'mh') && q[0] > inset.x0 && q[0] < inset.x1 && q[1] > inset.y0 && q[1] < inset.y1 && nPt < 80 && !placedP.some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < 15 * Math.max(1, TS))) {
            const ls = ptXp(it, a, model, g.x, g.y); if (ls.length) {
              placedP.push(q); nPt++;
              ptJobs.push({ cat, q, ls, color: def.color, r: Math.max(1, (sz ? (sz.r || Math.max(sz.l, sz.w) / 2) : 1) * 1000 / model.plan.D) });   // placed once all the pipes are known, so labels can avoid them
            }
          }
          const pk = s.fill + (s.unk ? '~d' : ''); if (!pts.has(pk)) pts.set(pk, ''); pts.set(pk, pts.get(pk) + s.d);
        } else {
          const dia = it.dia ? (+it.dia(a) || 0) : 0, dash = it.dash && it.dash(a), w = ugWidth(dia, it.thin);
          const key = w + (dash ? 'd' : 's'); if (cat === 'sewer' && dash && !it.thin) pump.add(it.by);
          for (const p of g.paths || []) {
            const P = p.map(q => tf(q[0], q[1]));
            // only the part of the line on (or just around) the map is drawn: a feeder or main can run on for kilometres past the sheet, and drawn whole it made every
            // mouse move slow (the browser works out the whole dashed line, off the sheet too, to see what the pointer is over)
            let d = ''; for (const pc of clipLine(P, vis)) { for (let i = 0; i < pc.length; i++) d += (i ? 'L' : 'M') + f2(pc[i][0]) + ' ' + f2(pc[i][1]); for (let i = 1; i < pc.length; i++) segs.push([pc[i - 1][0], -pc[i - 1][1], pc[i][0], -pc[i][1], Math.max(0.3, w / 2)]); }
            if (d) groups.set(key, (groups.get(key) || '') + d);
            if (d && o.svcFlow !== false && (cat === 'sewer' || cat === 'storm')) { const fd = svcFlowDir(model, it, a, p); if (fd) {   // the way it flows: small arrows along the line, from the invert levels
              let ad = ''; const mid = o.svcLabels !== false && it.lab && !it.thin ? 15 * Math.max(1, TS) : 0;
              for (const pc of clipLine(P, inset)) for (const t3 of flowArrows(pc, fd, 22 * Math.max(1, TS), 4.8 * TS, 1.75 * TS, mid)) ad += 'M' + t3.map(q => f2(q[0]) + ' ' + f2(q[1])).join('L') + 'Z';
              if (ad) labels.push(`<path class="svcFlow" data-layer="${SVC_LAYER[cat]}" d="${ad}" fill="${def.color}" stroke="none"/>`); } }
            if (cat === 'storm' && dia > 0 && !it.thin && d) for (const sd of [1, -1]) {   // outer faces of the pipe, from the centreline and the diameter
              const O = offsetLine(p, sd * dia / 2000).map(q => tf(q[0], q[1])); let od = ''; for (const pc of clipLine(O, vis)) for (let i = 0; i < pc.length; i++) od += (i ? 'L' : 'M') + f2(pc[i][0]) + ' ' + f2(pc[i][1]);
              outl += od;
            }
            const cd = connOn(cat, it, a) ? connDia(a) : 0;
            if (cd && o.svcLabels !== false && PG.mode !== 'map' && connServes(model, p, cat)) {   // property connection that serves the site: its pipe diameter on the line (e.g. 100mm); none on the infrastructure maps
              const cTxt = cd + 'mm';
              for (const piece of clipLine(P, inset)) {
                let L = 0; for (let i = 1; i < piece.length; i++) L += Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]);
                if (L < 7) continue;
                const pcw = helvW(cTxt, 3.2 * TS) / 2 + 0.6; let pos = null, pb = null;
                for (const fr of [0.5, 0.35, 0.65, 0.2, 0.8]) {   // the middle of the line, or the nearest spot along it where the PC is clear of other labels
                  const p = pointAlong(piece, L, fr); if (!p || Math.min(fr, 1 - fr) * L < pcw + 0.5 || placedPC.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 10 * Math.max(1, TS))) continue;
                  const b = mkBox(p[0], p[1], p[2], -pcw, pcw, -3.4 * TS, 0.5 * TS); if (clear(b, 0.4)) { pos = p; pb = b; break; }
                }
                if (!pos) continue;
                placedPC.push(pos); lbl.push(pb); boxes.push(flip(pb));
                labels.push(`<text data-layer="${SVC_LAYER[cat]}" transform="translate(${f2(pos[0])} ${f2(pos[1])}) rotate(${f2(pos[2])})" text-anchor="middle" dy="${f2(-0.9 * TS)}" font-size="${f2(3.2 * TS)}" fill="${def.color}" stroke="#fff" stroke-width="${f2(1.1 * TS)}" stroke-linejoin="round" paint-order="stroke">${cTxt}</text>`);
                break;
              }
            }
            if (o.svcLabels !== false && it.lab && !it.thin && cat === 'comms' && !it.lab(a) && !(o.svcExt && it.x2)) {   // communications: the C repeats along the line every 50 mm (on paper), as its linetype does
              const txt = prefixOf(cat), sp = 50 * Math.max(1, TS), bw = helvW(txt, 5.0 * TS);
              for (const piece of clipLine(P, inset)) {
                let L = 0; for (let i = 1; i < piece.length; i++) L += Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]);
                if (L < bw + 4) continue; const n = Math.max(1, Math.floor(L / sp)), st = (L - (n - 1) * sp) / 2;
                for (let k = 0; k < n && nC < 400; k++) {
                  const p = pointAlong(piece, L, (st + k * sp) / L); if (!p) continue;
                  const b = mkBox(p[0], p[1], p[2], -bw / 2 - 0.5, bw / 2 + 0.5, -2.2 * TS, 2.9 * TS); if (!clear(b, 0.3)) continue;
                  lbl.push(b); nC++;
                  labels.push(`<text data-layer="${SVC_LAYER[cat]}" transform="translate(${f2(p[0])} ${f2(p[1])}) rotate(${f2(p[2])})" text-anchor="middle" dy="${f2(1.7 * TS)}" font-size="${f2(5.0 * TS)}" fill="${def.color}" stroke="#fff" stroke-width="${f2(1.4 * TS)}" stroke-linejoin="round" paint-order="stroke">${esc(txt)}</text>`);
                  boxes.push({ x: p[0], y: -p[1], a: -p[2] * Math.PI / 180, x0: -bw / 2, x1: bw / 2, y0: -2.6 * TS, y1: 2.2 * TS });
                }
              }
            } else if (o.svcLabels !== false && it.lab && !it.thin) {
              const pre = prefixOf(cat, cat === 'sewer' && dash), lt0 = it.lab(a), txt = pre + (lt0 ? ' ' + lt0 : '');
              for (const piece of clipLine(P, inset)) {
                let L = 0; for (let i = 1; i < piece.length; i++) L += Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]);
                const t2l = o.svcExt && it.x2 ? String(it.x2(a)).length * 2.3 * TS + 11 : 0;
                if (L < Math.max(32, String(txt).length * 2.9 * TS + 11, t2l)) continue;
                const t2 = o.svcExt && it.x2 ? it.x2(a) : '', bw = Math.max(helvW(txt, 5.0 * TS), t2 ? helvW(t2, 3.8 * TS) : 0);
                if (nLab > 90) continue;
                let pos = null, pb = null;
                for (const fr of [0.5, 0.36, 0.64, 0.24, 0.76, 0.14, 0.86]) {   // the middle of the pipe, or the nearest spot along it where the label is clear of other labels
                  const p = pointAlong(piece, L, fr); if (!p || Math.min(fr, 1 - fr) * L < bw / 2 + 2) continue;
                  if (placed.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 28 * Math.max(1, TS))) continue;
                  const b = mkBox(p[0], p[1], p[2], -bw / 2 - 0.5, bw / 2 + 0.5, -2.2 * TS, (t2 ? 8.0 : 2.9) * TS); if (clear(b, 0.5)) { pos = p; pb = b; break; }
                }
                if (!pos) continue;
                placed.push(pos); nLab++; lbl.push(pb);
                labels.push(`<text data-layer="${SVC_LAYER[cat]}" transform="translate(${f2(pos[0])} ${f2(pos[1])}) rotate(${f2(pos[2])})" text-anchor="middle" dy="${f2(1.7 * TS)}" font-size="${f2(5.0 * TS)}" fill="${def.color}" stroke="#fff" stroke-width="${f2(1.4 * TS)}" stroke-linejoin="round" paint-order="stroke">${esc(txt)}</text>`);
                if (t2) labels.push(`<text data-layer="${SVC_LAYER[cat]}" transform="translate(${f2(pos[0])} ${f2(pos[1])}) rotate(${f2(pos[2])})" text-anchor="middle" dy="${f2(6.8 * TS)}" font-size="${f2(3.8 * TS)}" fill="${def.color}" stroke="#fff" stroke-width="${f2(1.2 * TS)}" stroke-linejoin="round" paint-order="stroke">${esc(t2)}</text>`);
                boxes.push({ x: pos[0], y: -pos[1], a: -pos[2] * Math.PI / 180, x0: -bw / 2, x1: bw / 2, y0: -(t2 ? 7.8 : 2.6) * TS, y1: 2.2 * TS });
                break;
              }
            }
          }
        }
      }
    }
    out.push(`<g id="svc-${cat}" data-layer="${SVC_LAYER[cat]}" fill="none" stroke="${def.color}" stroke-linejoin="round" stroke-linecap="round">`);
    if (outl) out.push(`<path d="${outl}" stroke="#4f95ff" stroke-width="0.18"/>`);   // pipe outlines, light thin blue
    // white halo under the pipes so they read over the aerial
    for (const [key, d] of groups) { const w = parseFloat(key), dash = /d$/.test(key); out.push(`<path d="${d}" stroke="#fff" stroke-opacity="0.75" stroke-width="${f2(w + 0.9)}"/>`); out.push(`<path d="${d}" stroke-width="${f2(w)}"${dash ? ' stroke-dasharray="2.4 1.2"' : ''}/>`); }
    for (const [pk, d] of pts) { const dsh = /~d$/.test(pk), fill = pk.replace(/~d$/, ''); out.push(`<path d="${d}" stroke-width="${dsh ? 0.3 : 0.45}" fill="${fill === 'self' ? def.color : fill}"${dsh ? ' stroke-dasharray="0.9 0.6"' : ''}/>`); }
    out.push(`</g>`);
    out.push(labels.join(''));
    legend.push({ cat, label: def.label, color: def.color, by: data.by, n: data.count, overhead: cat === 'ohpower' });
    if (pump.size) legend.push({ cat, pump: true, label: def.label, color: def.color, by: [...pump], n: data.count, overhead: true });
  }
  if (ptJobs.length) {
    const res = placePtLabels(ptJobs.map(j => ({ p: [j.q[0], -j.q[1]], r: j.r, w: j.ls.map((l, i) => helvW(l, (j.fh && !i ? 4.6 : 3.7) * TS, !!(j.fh && !i))) })), segs, boxes, TS, { x0: inset.x0, x1: inset.x1, y0: -inset.y1, y1: -inset.y0 });
    ptJobs.forEach((j, k) => { const r = res[k];
      { const n = j.ls.length, W = Math.max(...j.ls.map((l, i) => helvW(l, (j.fh && !i ? 4.6 : 3.7) * TS, !!(j.fh && !i)))); lbl.push(mkBox(j.q[0], j.q[1], -r.rot, r.xs - 0.4, r.xs + W + 0.4, -1.3 * TS - (j.fh ? 3.6 : 3.0) * TS, (-1.3 + (n - 1) * 4.1) * TS + 1.1 * TS)); }
      out.push(`<text data-layer="${SVC_LAYER[j.cat]}" transform="translate(${f2(j.q[0])} ${f2(j.q[1])}) rotate(${f2(-r.rot)})" font-size="${f2(3.7 * TS)}" fill="${j.color}" stroke="#fff" stroke-width="${f2(1.3 * TS)}" stroke-linejoin="round" paint-order="stroke">` + j.ls.map((l, i) => j.fh && !i ? `<tspan x="${f2(r.xs)}" y="${f2(-1.3 * TS)}" font-size="${f2(4.6 * TS)}" font-weight="700">${esc(l)}</tspan>` : `<tspan x="${f2(r.xs)}" y="${f2((-1.3 + i * 4.1) * TS)}">${esc(l)}</tspan>`).join('') + `</text>`); });
  }
  // hydrant coverage check: the hose lays (orange, dashed): the fewest hydrants whose hose (HOSE_LEN) reaches every part of the site, each with the route to the furthest point it serves
  if (o.hydAn && o.services && o.services.water && model.hose) {
    const ha = hydAnalysis(model);
    if (ha && ha.none) legend.push({ cat: 'hydAn', none: true, n: 0 });
    else if (ha && ha.lays) {
      const rg = (cx, cy, r) => `M${f2(cx - r)} ${f2(cy)}a${f2(r)} ${f2(r)} 0 1 0 ${f2(2 * r)} 0a${f2(r)} ${f2(r)} 0 1 0 ${f2(-2 * r)} 0Z`, g = [], tx = [];
      const hl = hoseLays(model, o);
      for (const lay of hl) {
        const P = lay.path.map(q => tf(q[0], q[1])), A = P[0], B = P[P.length - 1], hk = esc(lay.key);
        let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
        let acc = 0, mid = A, ang = 0; for (let i = 1; i < P.length; i++) { const sl = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (acc + sl >= L / 2 || i === P.length - 1) { const t = sl ? (L / 2 - acc) / sl : 0; mid = [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t]; ang = Math.atan2(P[i][1] - P[i - 1][1], P[i][0] - P[i - 1][0]) * 180 / Math.PI; break; } acc += sl; }
        if (ang > 90) ang -= 180; else if (ang <= -90) ang += 180;
        const ln = P.map((q, i) => (i ? 'L' : 'M') + f2(q[0]) + ' ' + f2(q[1])).join('');
        g.push(`<path data-sid="${hk}" d="${ln}" stroke="#fff" stroke-opacity="0.75" stroke-width="1.7"/>`, `<path data-sid="${hk}" d="${ln}" stroke-width="0.8" stroke-dasharray="3 1.6"/>`, ...(o.editing ? [`<path class="shph" data-sid="${hk}" d="${ln}" fill="none" pointer-events="stroke" stroke="#000" stroke-opacity="0" stroke-width="3.5"/>`] : []), `<path d="${rg(A[0], A[1], 3.2)}" stroke-width="0.7"/>`, `<path d="${rg(B[0], B[1], 0.9)}" stroke-width="0.5" fill="${HYD_ORANGE}"/>`);   // a ring round the hydrant used, a dot at the furthest point reached
        tx.push(`<text data-layer="EX-SERVICES-WATER" transform="translate(${f2(mid[0])} ${f2(mid[1])}) rotate(${f2(ang)})" text-anchor="middle" dy="${f2(-1.6 * TS)}" font-size="${f2(5.4 * TS)}" font-weight="700" fill="${HYD_ORANGE}" stroke="#fff" stroke-width="${f2(1.5 * TS)}" stroke-linejoin="round" paint-order="stroke">${lay.d.toFixed(1)} m${lay.over ? ' (OVER ' + ha.hose + ' m)' : ''}</text>`);
      }
      out.push(`<g id="svc-hydan" data-layer="EX-SERVICES-WATER" fill="none" stroke="${HYD_ORANGE}" stroke-linecap="round" stroke-linejoin="round">`, g.join(''), `</g>`, tx.join(''));
      legend.push({ cat: 'hydAn', ok: ha.ok, hose: ha.hose, nl: hl.filter(l => !l.over).length, fb: ha.fb, n: 1 });
    }
  }
  return { svg: out.join(''), legend, lbl };
}

// PBG-style legend, top left of the map: line samples with their descriptions. Returns { svg, box }.
const SVC_CODE = { storm: 'SWD', sewer: 'SE', water: 'W', power: 'E', ohpower: 'E(OH)', comms: 'C', gas: 'G' };
// authorities as they are written on a plan: short forms keep the legend narrow
const AUTH_ABBR = { 'drawn in (traced)': 'FROM GROUND SURVEY', 'brisbane city council': 'BCC', 'city of gold coast': 'CoGC', 'gold coast city council': 'CoGC', 'city of moreton bay': 'CMB', 'moreton bay council': 'CMB', 'moreton bay regional council': 'MBRC', 'logan city council': 'LCC',
  'noosa shire council': 'NSC', 'redland city council': 'RCC', 'sunshine coast council': 'SCC', 'toowoomba regional council': 'TRC', 'ipswich city council': 'ICC', 'urban utilities': 'UU', 'queensland urban utilities': 'QUU', 'unitywater': 'UNITYWATER', 'energex': 'ENERGEX', 'ergon energy': 'ERGON' };
const authAbbr = n => AUTH_ABBR[String(n || '').trim().toLowerCase()] || String(n || '').toUpperCase();
const SVC_WHAT = { storm: 'EXISTING STORMWATER DRAINAGE', sewer: 'EXISTING SEWER', water: 'EXISTING WATER', power: 'EXISTING ELECTRICAL', ohpower: 'EXISTING OVERHEAD ELECTRICAL', comms: 'EXISTING COMMUNICATIONS', gas: 'EXISTING GAS' }   // (the E(OH) code on its line sample says overhead);
// local council and water authority for a Queensland LGA name (SEQ councils; anything else is shown as the LGA with the authority to be confirmed)
const COUNCILS = [
  [/BRISBANE/, 'Brisbane City Council', 'Urban Utilities'],
  [/GOLD COAST/, 'City of Gold Coast', 'City of Gold Coast (Gold Coast Water)'],
  [/IPSWICH/, 'Ipswich City Council', 'Urban Utilities'],
  [/LOCKYER/, 'Lockyer Valley Regional Council', 'Urban Utilities'],
  [/LOGAN/, 'Logan City Council', 'Logan Water (Logan City Council)'],
  [/MORETON/, 'City of Moreton Bay', 'Unitywater'],
  [/NOOSA/, 'Noosa Council', 'Unitywater'],
  [/REDLAND/, 'Redland City Council', 'Redland City Council (Redland Water)'],
  [/SCENIC RIM/, 'Scenic Rim Regional Council', 'Urban Utilities'],
  [/SOMERSET/, 'Somerset Regional Council', 'Urban Utilities'],
  [/SUNSHINE COAST/, 'Sunshine Coast Council', 'Unitywater'],
  [/TOOWOOMBA/, 'Toowoomba Regional Council', 'Toowoomba Regional Council']
];
function councilFor(lga) {
  const u = String(lga || '').toUpperCase();
  for (const c of COUNCILS) if (c[0].test(u)) return { council: c[1], authority: c[2] };
  return { council: lga ? String(lga).replace(/\b\w/g, ch => ch.toUpperCase()) : 'Not found', authority: 'Confirm with council' };
}
function wrapWords(str, fs, maxW) {
  const out = []; let cur = '';
  for (const w of String(str).split(/\s+/).filter(Boolean)) { const t = cur ? cur + ' ' + w : w; if (cur && helvW(t, fs) > maxW) { out.push(cur); cur = w; } else cur = t; }
  if (cur) out.push(cur); return out.length ? out : [''];
}
// flat strip at the bottom left of the map: local council, water authority, street address and lot on plan side by side
function drawInfoBox(model, M) {
  const T = model.titles || {}, ci = councilFor(model.subject && model.subject.lga), rec = model.rec || {};
  const addr = (T.addr || (rec.lotOnly ? '' : planAddressLine(rec)) || '').toUpperCase(), lot = (model.subject && model.subject.lotplan) || rec.lotplan || '';
  const fl = 3.4 * TS, fv = 4.6 * TS, pad = 4, gap = 9, f = v => f2(v);
  const cols = [['LOCAL COUNCIL', ci.council.toUpperCase()], ['WATER AND SEWER AUTHORITY', ci.authority.toUpperCase()], ['SITE ADDRESS', addr || '-'], ['LOT ON PLAN', lot ? lotOnPlan(lot) : '-']];
  const cw = cols.map(c => Math.max(helvW(c[0], fl, true), helvW(c[1], fv)));
  const w = 2 * pad + cw.reduce((a, v) => a + v, 0) + gap * (cols.length - 1), h = pad * 2 + fl + 1.2 + fv - 0.6;
  const x = M.x + 4, y = M.y + M.h - 4 - h, body = []; let cx = x + pad;
  cols.forEach((c, i) => {
    body.push(`<text x="${f(cx)}" y="${f(y + pad + fl - 0.4)}" font-size="${f2(fl)}" font-weight="700" fill="#000">${esc(c[0])}</text>`, `<text x="${f(cx)}" y="${f(y + pad + fl + 1.2 + fv - 1.2)}" font-size="${f2(fv)}" fill="#000">${esc(c[1])}</text>`);
    cx += cw[i] + gap;
  });
  const o2 = [`<g id="svcinfo" data-layer="EX-LEGEND"><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="#fff" stroke="#000" stroke-width="0.25"/>`].concat(body, ['</g>']);
  return { svg: o2.join(''), box: { x, y, w, h } };
}
const FLOW_BLUE = '#1668e8';
// direction (radians, model coordinates) of the nearest kerb, road centreline or property boundary to a point: rectangular pits are turned to match it
function pitAngle(model, x, y) {
  let segs = model._orSegs;
  if (!segs) {
    segs = [];
    const add = pts => { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= 2) segs.push(a[0], a[1], b[0], b[1]); } };   // very short edges (corner cut-offs) are ignored
    for (const l of model.lots || []) for (const r of (l.geometry && l.geometry.rings) || []) add(r);
    for (const r of model.subject.rings || []) add(r);
    try { for (const l of kerbLines(model)) add(l); } catch (e) { /* no road data */ }
    for (const f of model.streets || []) for (const p of (f.geometry && f.geometry.paths) || []) add(p);
    model._orSegs = segs;
  }
  let best = Infinity, ang = 0;
  for (let i = 0; i < segs.length; i += 4) {
    const ax = segs[i], ay = segs[i + 1], dx = segs[i + 2] - ax, dy = segs[i + 3] - ay, L2 = dx * dx + dy * dy;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)), d = Math.hypot(ax + t * dx - x, ay + t * dy - y);
    if (d < best) { best = d; ang = Math.atan2(dy, dx); }
  }
  return best <= 40 ? ang : 0;
}
const rotPit = (hl, hw, a) => { const c = Math.cos(a), s = Math.sin(a); return [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(q => [q[0] * c - q[1] * s, q[0] * s + q[1] * c]); };
const hasContours = m => !!(m && m.cont && m.cont.feats && m.cont.feats.length);
