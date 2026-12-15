// ==============================================================================================================
// engine/22-surfaces.js – Ground surfaces: GIS contours, survey contours, DEMs and TINs held as grids, stacked into one surface; sections and cut / fill.
// ==============================================================================================================
// ---- surfaces: the ground can come from the GIS contours, survey contours (a DXF overlay), a DEM (GeoTIFF, ASCII grid or XYZ) or a TIN (3D faces in a DXF).
// A DEM or TIN is kept as a grid of levels (NaN where it has none) and turned into contours at the plan's interval; the surfaces are then stacked in
// the order the person sets: each one is used where it has levels, and anything below it shows only outside it. Everything downstream (contours on the
// plan, fall arrows, levels, catchments, the DXF ground mesh) works from the merged contours.
// grid: { x0, y0 (centre of the south-west cell, ground metres), cx, cy (cell size), W, H, Z: Float32Array, row 0 the southern row, NaN = no level }
const gridAt = (g, x, y) => {   // bilinear level, or NaN outside the grid / where a corner has no level
  const fx = (x - g.x0) / g.cx, fy = (y - g.y0) / g.cy, ix = Math.floor(fx), iy = Math.floor(fy);
  if (ix < 0 || iy < 0 || ix >= g.W - 1 || iy >= g.H - 1) { const jx = Math.round(fx), jy = Math.round(fy); return jx >= 0 && jy >= 0 && jx < g.W && jy < g.H ? g.Z[jy * g.W + jx] : NaN; }
  const tx = fx - ix, ty = fy - iy, i = iy * g.W + ix, a = g.Z[i], b = g.Z[i + 1], c = g.Z[i + g.W], d = g.Z[i + g.W + 1];
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
};
const gridCovers = (g, x, y) => { const jx = Math.round((x - g.x0) / g.cx), jy = Math.round((y - g.y0) / g.cy); return jx >= 0 && jy >= 0 && jx < g.W && jy < g.H && g.Z[jy * g.W + jx] === g.Z[jy * g.W + jx]; };
function gridStats(g) { let lo = Infinity, hi = -Infinity, n = 0; for (let i = 0; i < g.Z.length; i++) { const v = g.Z[i]; if (v === v) { if (v < lo) lo = v; if (v > hi) hi = v; n++; } } g.zmin = lo; g.zmax = hi; g.n = n; return g; }
function gridCrop(g, box) {   // the part of a grid inside a box (ground), so a big DEM tile keeps only what is needed round the site
  const i0 = Math.max(0, Math.floor((box[0] - g.x0) / g.cx)), i1 = Math.min(g.W - 1, Math.ceil((box[2] - g.x0) / g.cx)), j0 = Math.max(0, Math.floor((box[1] - g.y0) / g.cy)), j1 = Math.min(g.H - 1, Math.ceil((box[3] - g.y0) / g.cy));
  if (i1 < i0 || j1 < j0) return null; if (i0 === 0 && j0 === 0 && i1 === g.W - 1 && j1 === g.H - 1) return g;
  const W = i1 - i0 + 1, H = j1 - j0 + 1, Z = new Float32Array(W * H); for (let j = 0; j < H; j++) Z.set(g.Z.subarray((j + j0) * g.W + i0, (j + j0) * g.W + i0 + W), j * W);
  return gridStats(Object.assign({}, g, { x0: g.x0 + i0 * g.cx, y0: g.y0 + j0 * g.cy, W, H, Z, _cc: null }));
}
// contours of a grid inside a box, at an interval (marching squares on the grid, resampled coarser when the box is big; lines joined, simplified and lightly smoothed)
function gridContours(g, interval, box) {
  const iv = +interval > 0 ? +interval : 1, key = (box ? box.map(v => Math.round(v)).join(',') : 'all') + '|' + iv; g._cc = g._cc || new Map(); if (g._cc.has(key)) return g._cc.get(key);
  const bx = box || [g.x0, g.y0, g.x0 + (g.W - 1) * g.cx, g.y0 + (g.H - 1) * g.cy], x0 = Math.max(bx[0], g.x0), y0 = Math.max(bx[1], g.y0), x1 = Math.min(bx[2], g.x0 + (g.W - 1) * g.cx), y1 = Math.min(bx[3], g.y0 + (g.H - 1) * g.cy);
  const out = { feats: [], interval: iv };
  if (!(x1 > x0 && y1 > y0)) { g._cc.set(key, out); return out; }
  const c = Math.max(Math.min(g.cx, g.cy), Math.sqrt((x1 - x0) * (y1 - y0) / 900000)), W = Math.max(2, Math.floor((x1 - x0) / c) + 1), H = Math.max(2, Math.floor((y1 - y0) / c) + 1), Z = new Float32Array(W * H);
  const native = Math.abs(c - g.cx) < 1e-9 && Math.abs(c - g.cy) < 1e-9;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + i * c, y = y0 + j * c; Z[j * W + i] = native ? g.Z[Math.round((y - g.y0) / g.cy) * g.W + Math.round((x - g.x0) / g.cx)] : gridAt(g, x, y); }
  const lv = new Map(), segs = (z) => { let a = lv.get(z); if (!a) lv.set(z, a = []); return a; };
  // edge ids: 2*(j*W+i) the edge east from node (i,j), +1 the edge north from it
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const p = j * W + i, a = Z[p], b = Z[p + 1], d = Z[p + W], e = Z[p + W + 1]; if (a !== a || b !== b || d !== d || e !== e) continue;   // a corner with no level
    const lo = Math.min(a, b, d, e), hi = Math.max(a, b, d, e); if (hi - lo < 1e-9) continue;
    for (let k = Math.ceil(lo / iv); k * iv <= hi; k++) {
      const z = Math.round(k * iv * 1000) / 1000; if (z <= lo || z > hi) continue;   // (a level exactly on a corner is taken just above it)
      const ab = (a < z) !== (b < z), bd2 = (b < z) !== (e < z), dc = (d < z) !== (e < z), ad = (a < z) !== (d < z), S = [];
      if (ab) S.push([2 * p, [x0 + (i + (z - a) / (b - a)) * c, y0 + j * c]]);
      if (bd2) S.push([2 * (p + 1) + 1, [x0 + (i + 1) * c, y0 + (j + (z - b) / (e - b)) * c]]);
      if (dc) S.push([2 * (p + W), [x0 + (i + (z - d) / (e - d)) * c, y0 + (j + 1) * c]]);
      if (ad) S.push([2 * p + 1, [x0 + i * c, y0 + (j + (z - a) / (d - a)) * c]]);
      const L = segs(z);
      if (S.length === 2) L.push(S[0], S[1]);
      else if (S.length === 4) { const ctr = (a + b + d + e) / 4, up = (a >= z); if ((ctr >= z) === up) L.push(S[0], S[1], S[2], S[3]); else L.push(S[0], S[3], S[1], S[2]); }   // a saddle: the middle decides which way the lines turn
    }
  }
  const dp = (pts, tol) => { if (pts.length < 3) return pts; const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]]; while (st.length) { const [s0, s1] = st.pop(); let dm = 0, im = -1; const dx = pts[s1][0] - pts[s0][0], dy = pts[s1][1] - pts[s0][1], Ln = Math.hypot(dx, dy); for (let q = s0 + 1; q < s1; q++) { const dd = Ln < 1e-9 ? Math.hypot(pts[q][0] - pts[s0][0], pts[q][1] - pts[s0][1]) : Math.abs(dy * (pts[q][0] - pts[s0][0]) - dx * (pts[q][1] - pts[s0][1])) / Ln; if (dd > dm) { dm = dd; im = q; } } if (dm > tol && im > 0) { keep[im] = 1; st.push([s0, im], [im, s1]); } } return pts.filter((_, q) => keep[q]); };
  for (const [z, L] of lv) {   // join the pieces end to end through the shared cell edges
    const n = L.length / 2, at = new Map(), used = new Uint8Array(n);
    for (let s = 0; s < n; s++) for (const e of [L[2 * s][0], L[2 * s + 1][0]]) { let v = at.get(e); if (!v) at.set(e, v = []); v.push(s); }
    const paths = [];
    for (let s = 0; s < n; s++) { if (used[s]) continue; used[s] = 1;
      const fwd = [L[2 * s][1], L[2 * s + 1][1]]; let tail = L[2 * s + 1][0];
      for (;;) { const nb = (at.get(tail) || []).find(t => !used[t]); if (nb == null) break; used[nb] = 1; const [ea, pa] = L[2 * nb], [eb, pb] = L[2 * nb + 1]; if (ea === tail) { fwd.push(pb); tail = eb; } else { fwd.push(pa); tail = ea; } }
      let head = L[2 * s][0]; const back = [];
      for (;;) { const nb = (at.get(head) || []).find(t => !used[t]); if (nb == null) break; used[nb] = 1; const [ea, pa] = L[2 * nb], [eb, pb] = L[2 * nb + 1]; if (ea === head) { back.push(pb); head = eb; } else { back.push(pa); head = ea; } }
      let P = back.reverse().concat(fwd); if (P.length < 2) continue;
      if (P.length >= 4) { const sm = [P[0]]; for (let q = 1; q < P.length - 1; q++) sm.push([(P[q - 1][0] + 2 * P[q][0] + P[q + 1][0]) / 4, (P[q - 1][1] + 2 * P[q][1] + P[q + 1][1]) / 4]); sm.push(P[P.length - 1]); P = sm; }   // smoothed over a cell or so, then simplified
      P = dp(P, c * 0.12);   // (simplifying first and then smoothing cut the corners of long straight runs – a pad edge, a V drain – by metres)
      paths.push(P);
    }
    if (paths.length) out.feats.push({ attributes: { elevation_m: z }, geometry: { paths }, imported: true });
  }
  if (g._cc.size > 6) g._cc.delete(g._cc.keys().next().value); g._cc.set(key, out); return out;
}
// the surfaces stacked: list = the surfaces in use, highest priority first: { kind: 'gis' } | { kind: 'survey', ov } | { kind: 'dem' | 'tin', grid }.
// pub: the GIS contours to use (the plan's, or a wider set for a catchment); box: the ground area the contours are needed for
function mergeSurfaces(model, list, pub, box) {
  pub = pub || (model && model._contPub) || null; const feats = [], above = []; let iv = 0, any = false;
  const ivPub = (pub && pub.interval) || 0, ivGen = ivPub > 0 ? ivPub : 0.5;
  const step = 0.5;
  const clip = (fs, covers) => {   // the parts of the lines not under a surface above (walked in short steps, so a line stops right at the edge)
    if (!covers.length) return fs; const out = [];
    for (const f of fs) { const paths = [];
      for (const path of (f.geometry && f.geometry.paths) || []) { let cur = null;
        for (let i = 0; i < path.length; i++) { const a = path[i], b = path[i + 1] || null, n = b ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)) : 1;
          for (let j = 0; j < n; j++) { const q = b ? [a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n] : a; if (covers.some(cv => cv(q[0], q[1]))) { cur = null; continue; } if (!cur) { cur = []; paths.push(cur); } cur.push(q); } } }
      const keep = paths.filter(p => p.length >= 2); if (keep.length) out.push(Object.assign({}, f, { geometry: { paths: keep } })); }
    return out;
  };
  for (const s of list || []) {
    let own = null, cov = null, siv = 0;
    if (s.kind === 'gis') { if (!pub || !pub.feats || !pub.feats.length) continue; own = pub.feats; siv = ivPub; cov = null; }   // (nothing below the GIS contours shows where they are: they cover everything)
    else if (s.kind === 'survey') { const sc = s.ov && ovSiteCont(model, s.ov); if (!sc || !sc.covers) continue; own = sc.feats.filter(f => f.imported); siv = sc.interval; cov = sc.covers; }
    else if (s.grid) { const gc = gridContours(s.grid, ivGen, box); own = gc.feats; siv = ivGen; const g = s.grid; cov = (x, y) => gridCovers(g, x, y); }
    else continue;
    any = true; for (const f of clip(own, above)) feats.push(f);
    if (!iv && siv) iv = siv;
    if (s.kind === 'gis') { above.push(() => true); break; } if (cov) above.push(cov);
  }
  if (!any) return { feats: [], interval: ivPub || 1, imported: true, none: true };
  return { feats, interval: iv || ivPub || 1, imported: true, pubInterval: ivPub };
}
function applySurfaces(model, list) {   // called before drawing and exporting, in place of applyOvCont when surfaces are given
  if (!model || model.locality) return;
  if (model._contPub === undefined) model._contPub = model.cont || null;
  const only = list.length === 1 && list[0].kind === 'gis';
  if (only) { model.cont = model._contPub; return; }
  const bb = groundBBox(model.plan), pad = 40, box = [bb[0] - pad, bb[1] - pad, bb[2] + pad, bb[3] + pad];
  const key = list.map(s => s.kind + ':' + (s.ov ? s.ov.id + '/' + (s.ov.T ? [s.ov.T.s, s.ov.T.r, s.ov.T.tx, s.ov.T.ty].join(',') : '') : s.grid ? s.grid.id : '')).join(';') + '|' + box.map(v => Math.round(v)).join(',') + '|' + (model._contPub && model._contPub.feats ? model._contPub.feats.length : 0);
  if (model._surfC && model._surfC.key === key && model._surfC.pub === model._contPub) { model.cont = model._surfC.cont; return; }
  const cont = mergeSurfaces(model, list, model._contPub, box); model._surfC = { key, pub: model._contPub, cont }; model.cont = cont;
}
// ---- existing and design surfaces: the level at a point, sections and cut / fill
// the existing level at a point from the surfaces in use (highest priority first): a DEM or TIN where it covers, otherwise the merged contours (not rounded)
function surfLevel(model, list, x, y) {
  for (const s of list || []) {
    if (s.grid) { const v = gridAt(s.grid, x, y); if (v === v) return v; continue; }
    if (s.kind === 'survey') { const sc = s.ov && ovSiteCont(model, s.ov); if (sc && sc.covers && sc.covers(x, y)) return levelAtRaw(model, x, y); continue; }
    if (s.kind === 'gis') return levelAtRaw(model, x, y);
  }
  return list && list.length ? null : levelAtRaw(model, x, y);
}
// a grid from contour lines (ground coordinates): each cell's level interpolated between the contours either side, only inside covers(x, y)
function contGrid(feats, covers, interval, cell) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of feats) for (const p of f.geometry.paths || []) for (const q of p) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
  if (!(x1 > x0 && y1 > y0)) throw new Error('no contour lines with levels');
  const c = cell || Math.max(0.5, Math.max(x1 - x0, y1 - y0) / 250), W = Math.floor((x1 - x0) / c) + 1, H = Math.floor((y1 - y0) / c) + 1, Z = new Float32Array(W * H).fill(NaN), fake = { cont: { feats, interval: interval || 0.5 } };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + i * c, y = y0 + j * c; if (covers && !covers(x, y)) continue; const z = levelAtRaw(fake, x, y); if (z != null) Z[j * W + i] = z; }
  return gridStats({ x0, y0, cx: c, cy: c, W, H, Z });
}
// where a line from A to B crosses the lot boundaries: distances along it
function lineBoundaries(model, A, B) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), out = [], rings = [];
  for (const r of (model.subject && model.subject.rings) || []) rings.push(r);
  for (const l of model.lots || []) for (const r of (l.geometry && l.geometry.rings) || []) rings.push(r);
  for (const r of rings) for (let i = 1; i < r.length; i++) {
    const p = r[i - 1], q = r[i], d = (B[0] - A[0]) * (q[1] - p[1]) - (B[1] - A[1]) * (q[0] - p[0]); if (Math.abs(d) < 1e-12) continue;
    const t = ((p[0] - A[0]) * (q[1] - p[1]) - (p[1] - A[1]) * (q[0] - p[0])) / d, u = ((p[0] - A[0]) * (B[1] - A[1]) - (p[1] - A[1]) * (B[0] - A[0])) / d;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) { const ch = t * L; if (!out.some(v => Math.abs(v - ch) < 0.05)) out.push(ch); }
  }
  return out.sort((a, b) => a - b);
}
// a section along A -> B: existing and design levels every step, and the lot boundaries it crosses
// a section line's vertices: a polyline (pts), or just its two ends (a, b) as drawn before sections could bend
const secPath = s => s && Array.isArray(s.pts) && s.pts.length >= 2 ? s.pts : s ? [s.a, s.b] : [];
const pathLen = P => { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; };
// the levels along a section line (straight, or a polyline: chainage runs along it round the bends), the lot boundaries it crosses, where it is in the subject site, and its bends
function sectionProfile(model, list, design, A, B, opt) {
  const P = Array.isArray(A && A[0]) ? A : [A, B]; if (B && !Array.isArray(B) && typeof B === 'object') opt = B;
  const segL = [], cum = [0]; for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); segL.push(l); cum.push(cum[i - 1] + l); }
  const L = cum[cum.length - 1] || 0, step = (opt && opt.step) || Math.max(0.1, Math.min(1, L / 600)), pts = [];
  for (let s = 0; s < segL.length; s++) { const a = P[s], b = P[s + 1], n = Math.max(1, Math.ceil(segL[s] / step));
    for (let i = s ? 1 : 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, ze = surfLevel(model, list, x, y), zd = design ? gridAt(design, x, y) : NaN;
      pts.push([+(cum[s] + t * segL[s]).toFixed(3), ze == null ? null : +ze.toFixed(3), zd === zd ? +zd.toFixed(3) : null]); } }
  const bdy = []; for (let s = 0; s < segL.length; s++) for (const v of lineBoundaries(model, P[s], P[s + 1])) { const c = cum[s] + v; if (!bdy.some(w => Math.abs(w - c) < 0.05)) bdy.push(+c.toFixed(3)); } bdy.sort((x, y) => x - y);
  let site = null;   // where the line is inside the subject site: [first, last] chainage
  try { const R = subjOut(model).outer || model.subject.rings || [], cs = [];
    const inR = (x, y) => { let c = false; for (const r of R) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], q = r[j]; if ((a[1] > y) !== (q[1] > y) && x < (q[0] - a[0]) * (y - a[1]) / (q[1] - a[1]) + a[0]) c = !c; } return c; };
    for (let s = 0; s < segL.length; s++) { const A0 = P[s], B0 = P[s + 1], dx = B0[0] - A0[0], dy = B0[1] - A0[1];
      for (const r of R) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-12) continue;
        const t = ((p[0] - A0[0]) * ey - (p[1] - A0[1]) * ex) / den, u = ((p[0] - A0[0]) * dy - (p[1] - A0[1]) * dx) / den; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) cs.push(cum[s] + t * segL[s]); } }
    if (inR(P[0][0], P[0][1])) cs.push(0); if (inR(P[P.length - 1][0], P[P.length - 1][1])) cs.push(L);
    if (cs.length >= 2) { const a = Math.min(...cs), b = Math.max(...cs); if (b - a > 0.05) site = [+a.toFixed(3), +b.toFixed(3)]; } } catch (e) { site = null; }
  return { L, pts, bdy, site, bends: cum.slice(1, -1).map(v => +v.toFixed(3)) };
}
// cut and fill between the design surface and the existing surface, over the design surface (or inside a polygon): volumes and a grid of depths
function cutFill(model, list, design, opt) {
  opt = opt || {}; const poly = opt.poly || null, tol = opt.tol != null ? opt.tol : 0.0;
  let x0 = design.x0, y0 = design.y0, x1 = design.x0 + (design.W - 1) * design.cx, y1 = design.y0 + (design.H - 1) * design.cy;
  if (poly) { x0 = Math.max(x0, Math.min(...poly.map(p => p[0]))); x1 = Math.min(x1, Math.max(...poly.map(p => p[0]))); y0 = Math.max(y0, Math.min(...poly.map(p => p[1]))); y1 = Math.min(y1, Math.max(...poly.map(p => p[1]))); }
  if (!(x1 > x0 && y1 > y0)) return null;
  const inP = (x, y) => { if (!poly) return true; let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const span = Math.max(design.n || 1, 1) * design.cx * design.cy, c = Math.max(design.cx, Math.sqrt(span / (opt.maxCells || 60000)), opt.cell || 0), W = Math.max(1, Math.round((x1 - x0) / c)), H = Math.max(1, Math.round((y1 - y0) / c)), D = new Float32Array(W * H).fill(NaN);
  let cut = 0, fill = 0, aCut = 0, aFill = 0, aAll = 0, n = 0, miss = 0; const A = c * c;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = x0 + (i + 0.5) * c, y = y0 + (j + 0.5) * c; if (!inP(x, y)) continue; const zd = gridAt(design, x, y); if (!(zd === zd)) continue;
    const ze = surfLevel(model, list, x, y); if (ze == null) { miss++; continue; } const dz = zd - ze; D[j * W + i] = dz; n++; aAll += A;
    if (dz > tol) { fill += dz * A; aFill += A; } else if (dz < -tol) { cut += -dz * A; aCut += A; }
  }
  return { x0, y0, c, W, H, D, cut, fill, net: fill - cut, aCut, aFill, area: aAll, n, miss, tol };
}
// the plan: cut and fill as flat colour (no hatch lines). The grid's sample points are the corners of the cells: whole cells are merged into runs along each row,
// and cells the edge of the cut or fill crosses are cut along the line where the design meets the ground (dz = 0, interpolated), so cut and fill meet with no gap and no steps.
// Past the last sample the edge falls half a cell out (as the old square cells did). Cells near no real earthworks (every level within the tolerance) are left out.
// the colours of cut and fill, the same on the plan and in the sections: pale red cut, pale green fill
const CF_CUT = '#f8e4e1', CF_FILL = '#e1f0e3', CF_CUT_L = '#d98b80', CF_FILL_L = '#7fb98a';
function cutFillSvg(cf, tf, op) {   // op: how solid the cut / fill colours are, 0.1–1
  if (!cf || !cf.D) return ''; const fo = op != null && op < 1 ? ` fill-opacity="${f2(Math.max(0.05, op))}"` : ''; const W = cf.W, H = cf.H, c = cf.c, t = cf.tol || 0, D = cf.D, q = (x, y) => { const p = tf(x, y); return f2(p[0]) + ' ' + f2(p[1]); };
  const X = i => cf.x0 + (i + 0.5) * c, Y = j => cf.y0 + (j + 0.5) * c, val = (i, j) => i < 0 || j < 0 || i >= W || j >= H ? NaN : D[j * W + i];
  const big = new Uint8Array(W * H); for (let k = 0; k < W * H; k++) big[k] = Math.abs(D[k]) > t ? 1 : 0;   // real earthworks here
  const near = new Uint8Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (!big[j * W + i]) continue; for (let b = Math.max(0, j - 1); b <= Math.min(H - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(W - 1, i + 1); a++) near[b * W + a] = 1; }
  const nr = (i, j) => i >= 0 && j >= 0 && i < W && j < H && near[j * W + i] === 1, out = { '1': [], '-1': [] };
  for (const sg of [1, -1]) { const P = out[String(sg)];
    for (let j = -1; j < H; j++) { let run = null; const flush = e => { if (run != null) { P.push('M' + q(X(run), Y(j)) + 'L' + q(X(e), Y(j)) + 'L' + q(X(e), Y(j + 1)) + 'L' + q(X(run), Y(j + 1)) + 'Z'); run = null; } };
      for (let i = -1; i < W; i++) {
        if (!(nr(i, j) || nr(i + 1, j) || nr(i + 1, j + 1) || nr(i, j + 1))) { flush(i); continue; }
        const g = [val(i, j), val(i + 1, j), val(i + 1, j + 1), val(i, j + 1)].map(v => v === v ? v * sg : NaN), inn = g.map(v => v > 0);
        if (inn[0] && inn[1] && inn[2] && inn[3]) { if (run == null) run = i; continue; } flush(i); if (!(inn[0] || inn[1] || inn[2] || inn[3])) continue;
        const cx = [X(i), X(i + 1), X(i + 1), X(i)], cy = [Y(j), Y(j), Y(j + 1), Y(j + 1)], pts = [];
        for (let k = 0; k < 4; k++) { const k2 = (k + 1) & 3; if (inn[k]) pts.push(q(cx[k], cy[k])); if (inn[k] !== inn[k2]) { const a = g[k], b = g[k2], f = a === a && b === b && a !== b ? Math.min(1, Math.max(0, a / (a - b))) : 0.5; pts.push(q(cx[k] + (cx[k2] - cx[k]) * f, cy[k] + (cy[k2] - cy[k]) * f)); } }
        if (pts.length >= 3) P.push('M' + pts.join('L') + 'Z'); }
      flush(W); } }
  return `<g data-layer="PR-CUT-FILL">` + (out['-1'].length ? `<path d="${out['-1'].join('')}" fill="${CF_CUT}"${fo} stroke="none"/>` : '') + (out['1'].length ? `<path d="${out['1'].join('')}" fill="${CF_FILL}"${fo} stroke="none"/>` : '') + '</g>';
}
// the design surface's contours on the plan (thin, brown, labelled)
const DES_COL = '#8b4513';
function designContSvg(g, tf, box, iv) {
  const gc = gridContours(g, iv || 0.25, box), out = [`<g data-layer="PR-DESIGN-CONTOURS" fill="none">`], maj = contMajor(iv || 0.25);
  for (const f of gc.feats) { const z = +f.attributes.elevation_m, M = isMajorLv(z, maj); for (const p of f.geometry.paths) { if (p.length < 2) continue; out.push(`<path d="${p.map((q, i) => (i ? 'L' : 'M') + (r => f2(r[0]) + ' ' + f2(r[1]))(tf(q[0], q[1]))).join('')}" stroke="${DES_COL}" stroke-width="${M ? 0.35 : 0.18}"/>`);
      if (M && p.length > 6) { const m = p[Math.floor(p.length / 2)], m2 = p[Math.floor(p.length / 2) + 1], a = tf(m[0], m[1]), b = tf(m2[0], m2[1]); let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; if (ang > 90 || ang < -90) ang += 180;
        out.push(`<text transform="translate(${f2(a[0])} ${f2(a[1])}) rotate(${f2(ang)})" text-anchor="middle" dy="0.8" font-size="${f2(3.0 * TS * DES)}" fill="${DES_COL}" stroke="#fff" stroke-width="${f2(0.8 * TS)}" paint-order="stroke" font-family="Helvetica, Arial, sans-serif">${z.toFixed(2)}</text>`); } } }
  out.push('</g>'); return out.join('');
}
