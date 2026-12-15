// ==============================================================================================================
// engine/05-levels-and-fall.js – Surface levels and the direction of fall, estimated from the contours (levelAt, fallAt, flowLattice). Indicative only.
// ==============================================================================================================
/* ------------------------------------------------ direction of fall and surface levels (estimated from the contours, indicative only) */
function contourIndex(model) {
  const src = model.cont;
  if (model._cidx && model._cidx.src === src) return model._cidx;
  const cs = 30, segs = [], grid = new Map();
  for (const f of (src && src.feats) || []) {
    const z = +f.attributes.elevation_m; if (!isFinite(z) || !f.geometry) continue;
    for (const p of f.geometry.paths || []) for (let i = 1; i < p.length; i++) {
      const sg = [p[i - 1][0], p[i - 1][1], p[i][0], p[i][1], z], id = segs.length; segs.push(sg);
      const x0 = Math.floor(Math.min(sg[0], sg[2]) / cs), x1 = Math.floor(Math.max(sg[0], sg[2]) / cs), y0 = Math.floor(Math.min(sg[1], sg[3]) / cs), y1 = Math.floor(Math.max(sg[1], sg[3]) / cs);
      for (let X = x0; X <= x1; X++) for (let Y = y0; Y <= y1; Y++) { const k = X + ',' + Y; let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(id); }
    }
  }
  return (model._cidx = { src, segs, grid, cs, iv: (src && src.interval) || 1, cache: new Map() });
}
function nearSegIds(ix, x, y, r) {
  const out = new Set(), cs = ix.cs;
  for (let X = Math.floor((x - r) / cs); X <= Math.floor((x + r) / cs); X++) for (let Y = Math.floor((y - r) / cs); Y <= Math.floor((y + r) / cs); Y++) { const a = ix.grid.get(X + ',' + Y); if (a) for (const id of a) out.add(id); }
  return out;
}
// least-squares plane through the contour points around (x, y): z = a + gx*dx + gy*dy. Widens the search until it spans at least two contour levels.
function fitPlane(ix, x, y) {
  for (const r of [20, 35, 55, 85]) {
    const P = []; let zmin = 1e9, zmax = -1e9;
    for (const id of nearSegIds(ix, x, y, r)) {
      const sg = ix.segs[id], mx = (sg[0] + sg[2]) / 2, my = (sg[1] + sg[3]) / 2, d = Math.hypot(mx - x, my - y); if (d > r) continue;
      P.push([mx - x, my - y, sg[4], 1 / (1 + (d / (0.6 * r)) ** 2)]); zmin = Math.min(zmin, sg[4]); zmax = Math.max(zmax, sg[4]);
    }
    if (P.length < 7 || zmax - zmin < 0.9 * ix.iv) continue;
    let Sw = 0, Sx = 0, Sy = 0, Sz = 0, Sxx = 0, Sxy = 0, Syy = 0, Sxz = 0, Syz = 0;
    for (const [dx, dy, z, w] of P) { Sw += w; Sx += w * dx; Sy += w * dy; Sz += w * z; Sxx += w * dx * dx; Sxy += w * dx * dy; Syy += w * dy * dy; Sxz += w * dx * z; Syz += w * dy * z; }
    const det = Sw * (Sxx * Syy - Sxy * Sxy) - Sx * (Sx * Syy - Sxy * Sy) + Sy * (Sx * Sxy - Sxx * Sy);
    if (Math.abs(det) < 1e-6) continue;
    const a = (Sz * (Sxx * Syy - Sxy * Sxy) - Sx * (Sxz * Syy - Sxy * Syz) + Sy * (Sxz * Sxy - Sxx * Syz)) / det;
    const gx = (Sw * (Sxz * Syy - Sxy * Syz) - Sz * (Sx * Syy - Sxy * Sy) + Sy * (Sx * Syz - Sxz * Sy)) / det;
    const gy = (Sw * (Sxx * Syz - Sxz * Sxy) - Sx * (Sx * Syz - Sxz * Sy) + Sz * (Sx * Sxy - Sxx * Sy)) / det;
    let e2 = 0; for (const [dx, dy, z, w] of P) e2 += w * (z - (a + gx * dx + gy * dy)) ** 2;
    return { a, gx, gy, r, rms: Math.sqrt(e2 / Sw), n: P.length };
  }
  return null;
}
// direction of fall at a point: unit vector pointing downhill (ground axes), or null where the land is flat / the contours are not good enough
function fallAt(model, x, y) {
  const ix = contourIndex(model); if (!ix.segs.length) return null;
  const key = 'f' + x.toFixed(2) + ',' + y.toFixed(2); if (ix.cache.has(key)) return ix.cache.get(key);
  const ft = fitPlane(ix, x, y); let res = null;
  if (ft) { const g = Math.hypot(ft.gx, ft.gy); if (g >= 0.006 && ft.rms <= 0.7 * ix.iv) res = [-ft.gx / g, -ft.gy / g, g]; }
  ix.cache.set(key, res); return res;
}
// surface level at a point, interpolated between the contours either side of it along the line of steepest fall
function levelAt(model, x, y) {   // to 0.1 m, as shown on the plan
  const ix = contourIndex(model); if (!ix.segs.length) return null;
  const key = 'l' + x.toFixed(2) + ',' + y.toFixed(2); if (ix.cache.has(key)) return ix.cache.get(key);
  const z = levelAtRaw(model, x, y), res = z == null ? null : Math.round(z * 10) / 10; ix.cache.set(key, res); return res;
}
function levelAtRaw(model, x, y) {   // not rounded: for sections and volumes
  const ix = contourIndex(model); if (!ix.segs.length) return null;
  const key = 'r' + x.toFixed(2) + ',' + y.toFixed(2); if (ix.cache.has(key)) return ix.cache.get(key);
  const ft = fitPlane(ix, x, y); let z = null;
  if (ft && Math.hypot(ft.gx, ft.gy) > 1e-4) {
    const g = Math.hypot(ft.gx, ft.gy), d = [ft.gx / g, ft.gy / g]; let up = null, dn = null;   // d points uphill
    for (const id of nearSegIds(ix, x, y, 130)) {
      const sg = ix.segs[id], ex = sg[2] - sg[0], ey = sg[3] - sg[1], den = d[0] * ey - d[1] * ex; if (Math.abs(den) < 1e-9) continue;
      const wx = sg[0] - x, wy = sg[1] - y, t = (wx * ey - wy * ex) / den, u = (wx * d[1] - wy * d[0]) / den;
      if (u < 0 || u > 1) continue;
      if (t >= 0) { if (!up || t < up.t) up = { t, z: sg[4] }; } else if (!dn || t > dn.t) dn = { t, z: sg[4] };
    }
    if (up && dn && up.z >= dn.z) z = up.t + -dn.t < 1e-6 ? up.z : dn.z + (up.z - dn.z) * (-dn.t) / (up.t - dn.t);
    else if (up && !dn) z = up.z - Math.min(g * up.t, ix.iv);
    else if (dn && !up) z = dn.z + Math.min(g * -dn.t, ix.iv);
    else z = ft.a;
  } else {
    let best = null; for (const id of nearSegIds(ix, x, y, 60)) { const sg = ix.segs[id], d = Math.hypot((sg[0] + sg[2]) / 2 - x, (sg[1] + sg[3]) / 2 - y); if (!best || d < best.d) best = { d, z: sg[4] }; }
    z = best ? best.z : null;
  }
  const res = z == null || !isFinite(z) ? null : z;
  ix.cache.set(key, res); return res;
}
// ground -> sheet is makeTransform(); this is the way back
const FLOW_GAP = 46, FLOW_LEN = 8;   // mm on the sheet between arrows, and the length of an arrow
// staggered lattice of arrow positions, fixed to the land (so panning the layout moves them with it), lined up with the sheet
function flowLattice(plan, win) {
  const k = 1000 / plan.D, S = FLOW_GAP / (PG.flowDens > 0 ? Math.sqrt(PG.flowDens) : 1) / k, c = Math.cos(plan.theta),   // density (Settings): arrows per area, so the spacing goes with its square root
    s = Math.sin(plan.theta), half = Math.hypot(win[2] - win[0], win[3] - win[1]) / 2 + S, n = Math.ceil(half / S), out = [];
  const hv = (i, j, m) => { const t = Math.sin(i * 127.1 + j * 311.7 + m * 74.7) * 43758.5453; return t - Math.floor(t); };
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const u = (i + 0.5 * (j & 1) + (hv(i, j, 1) - 0.5) * 0.4) * S, v = (j + (hv(i, j, 2) - 0.5) * 0.4) * S;
    const x = plan.cx + c * u - s * v, y = plan.cy + s * u + c * v;
    if (x >= win[0] && x <= win[2] && y >= win[1] && y <= win[3]) out.push([x, y]);
  }
  return out;
}
// the corners that carry a surface level: a lot that is (nearly) a rectangle gets its four corners and nothing else; an irregular lot gets a spread of its real corners, never close together
function levelCorners(r) {
  const turn = (a, b, c) => { const x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = c[0] - b[0], y2 = c[1] - b[1]; return Math.abs(Math.atan2(x1 * y2 - y1 * x2, x1 * x2 + y1 * y2)); };
  let sim = simplifyRing(r.concat([r[0]]), 0.5).slice(0, -1);
  for (let pass = 0; pass < 3 && sim.length > 3; pass++) {   // straight-through points (a boundary split into several short pieces) are not corners
    const keep = sim.filter((p, i) => turn(sim[(i + sim.length - 1) % sim.length], p, sim[(i + 1) % sim.length]) > 0.26);   // 15 degrees
    if (keep.length < 3 || keep.length === sim.length) break; sim = keep;
  }
  if (sim.length <= 4) return { sim, pts: sim };
  let A = 0; for (let i = 0; i < sim.length; i++) { const a = sim[i], b = sim[(i + 1) % sim.length]; A += a[0] * b[1] - b[0] * a[1]; } A = Math.abs(A / 2);
  // the smallest rectangle round the lot: if the lot fills it almost completely, the lot is a rectangle for this purpose
  let best = null;
  for (let i = 0; i < sim.length; i++) {
    const a = sim[i], b = sim[(i + 1) % sim.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue;
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; let u0 = 1e18, u1 = -1e18, v0 = 1e18, v1 = -1e18;
    for (const p of sim) { const u = p[0] * ux + p[1] * uy, v = -p[0] * uy + p[1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const ar = (u1 - u0) * (v1 - v0); if (!best || ar < best.ar) best = { ar, ux, uy, u0, u1, v0, v1 };
  }
  if (best && A / best.ar >= 0.88) {
    const { ux, uy, u0, u1, v0, v1 } = best, pts = [];
    for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) {
      const X = u * ux - v * uy, Y = u * uy + v * ux; let bp = null, bd = 1e18;
      for (const p of sim) { const d = Math.hypot(p[0] - X, p[1] - Y); if (d < bd) { bd = d; bp = p; } }
      if (bp && !pts.includes(bp)) pts.push(bp);
    }
    if (pts.length >= 3) return { sim, pts };
  }
  // irregular: take the corners farthest from the ones already chosen, until the rest are too close to be worth a label (at most eight)
  let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18; for (const p of sim) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const minSep = 0.2 * Math.hypot(x1 - x0, y1 - y0), pts = [sim.reduce((a, p) => (p[0] - p[1] < a[0] - a[1] ? p : a), sim[0])];
  while (pts.length < 8) {
    let bp = null, bd = -1; for (const p of sim) { if (pts.includes(p)) continue; const d = Math.min(...pts.map(q => Math.hypot(p[0] - q[0], p[1] - q[1]))); if (d > bd) { bd = d; bp = p; } }
    if (!bp || (bd < minSep && pts.length >= 4) || bd < minSep * 0.5) break; pts.push(bp);
  }
  return { sim, pts };
}
// where the surface levels go: the corners of a box-shaped lot, otherwise a handful of points spaced round the boundary
function levelPoints(model, ins) {
  const out = [];
  for (const ring0 of model.subject.rings || []) {
    let r = ring0.slice(); if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop();
    if (r.length < 3) continue;
    const lc = levelCorners(r), sim = lc.sim, pts = lc.pts;
    let cx = 0, cy = 0; for (const p of sim) { cx += p[0]; cy += p[1]; } cx /= sim.length; cy /= sim.length;
    for (const p of pts) {   // the cross sits a little inside the boundary so it can be seen clearly
      const dd = Math.hypot(cx - p[0], cy - p[1]) || 1, d = Math.min(ins || 0, 0.3 * dd);
      out.push({ x: p[0], y: p[1], px: p[0] + (cx - p[0]) / dd * d, py: p[1] + (cy - p[1]) / dd * d, cx, cy });
    }
  }
  return out;
}

function groundBBox(plan) {
  // ground extent (symmetric about the plan centre) needed to fill the picture window, plus the pan allowance
  const c = Math.cos(plan.theta), s = Math.sin(plan.theta), k = 1000 / plan.D, d = plan.paper ? { x: 0, y: 0, w: plan.paper.w, h: plan.paper.h } : PG.canvas, pd = plan.pad || PG.pan, P = pcOf(plan);
  let ex = 0, ey = 0;
  for (const [X, Y] of [[d.x - pd, d.y - pd], [d.x + d.w + pd, d.y - pd], [d.x - pd, d.y + d.h + pd], [d.x + d.w + pd, d.y + d.h + pd]]) {
    const u = (X - P[0]) / k, v = (P[1] - Y) / k;
    ex = Math.max(ex, Math.abs(c * u - s * v)); ey = Math.max(ey, Math.abs(s * u + c * v));
  }
  return [plan.cx - ex, plan.cy - ey, plan.cx + ex, plan.cy + ey];
}

