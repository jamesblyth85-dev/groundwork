// ==============================================================================================================
// engine/14-building-fit.js – Building outlines fitted to the aerial (bldgFit), hydrant hose lays (hoseLays), and the zoning of the site (getZoneInfo).
// ==============================================================================================================
/* ------------------------------------------------------- building outlines fitted to the aerial */
// The GIS outlines are kept exactly as they are (rigid: only a shift and a small rotation, so right angles stay right angles) and are moved to sit on the
// roof edges in the aerial. How well a position fits is how strongly the outline lies on an edge in the photo: along the outline the brightness just outside
// is compared with just inside. First one common shift for all the buildings (the photo and the cadastre rarely agree to a metre or two), then each building
// gets a small shift and rotation of its own. A building only moves if that clearly beats leaving it where it is.
// G: grid of the aerial's brightness { L (Float32Array, row 0 at the top), W, H, g (metres per cell), x0 (ground x of the left edge), y1 (ground y of the top edge), shift: [x, y] ground shift of the picture }
function bldgFit(blds, G, opt) {
  opt = Object.assign({ w: 0.3, cap: 100, step: 0.4, gRange: 6, lRange: 1.5, rRange: 5, minGain: 0.03 }, opt || {});   // minGain: how much better (as a fraction of the edge contrast) a move must be to be taken
  const L = G.L, W = G.W, H = G.H, sh = G.shift || [0, 0], w = opt.w, cap = opt.cap;
  const at = (x, y) => {
    const u = (x - sh[0] - G.x0) / G.g - 0.5, v = (G.y1 - (y - sh[1])) / G.g - 0.5, i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return NaN;
    const fu = u - i, fv = v - j, k = j * W + i;
    return (L[k] * (1 - fu) + L[k + 1] * fu) * (1 - fv) + (L[k + W] * (1 - fu) + L[k + W + 1] * fu) * fv;
  };
  const prep = b => {   // sample points along the outline (relative to its middle) with the direction across the edge at each
    let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18; for (const r of b.rings) for (const q of r) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    const S = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, sx: [], sy: [], nx: [], ny: [], n: 0, per: 0 };
    for (const r of b.rings) for (let i = 1; i < r.length; i++) {
      const A = r[i - 1], B = r[i], ex = B[0] - A[0], ey = B[1] - A[1], len = Math.hypot(ex, ey); if (len < 0.3) continue;
      const n = Math.max(1, Math.ceil(len / opt.step)); S.per += len;
      for (let t = 0; t < n; t++) { const f = (t + 0.5) / n; S.sx.push(A[0] + ex * f - S.cx); S.sy.push(A[1] + ey * f - S.cy); S.nx.push(-ey / len); S.ny.push(ex / len); }
    }
    S.n = S.sx.length; return S;
  };
  const sc = (S, dx, dy, th) => {   // [sum of edge contrast, samples used]
    const c = Math.cos(th), s = Math.sin(th); let tot = 0, cnt = 0;
    for (let i = 0; i < S.n; i++) {
      const rx = S.sx[i], ry = S.sy[i], px = S.cx + c * rx - s * ry + dx, py = S.cy + s * rx + c * ry + dy, qx = (c * S.nx[i] - s * S.ny[i]) * w, qy = (s * S.nx[i] + c * S.ny[i]) * w;
      const a = at(px + qx, py + qy), b = at(px - qx, py - qy); if (a !== a || b !== b) continue;
      tot += Math.min(cap, Math.abs(a - b)); cnt++;
    }
    return cnt >= 0.6 * S.n ? [tot, cnt] : [0, 0];
  };
  const list = blds.filter(b => b.rings && b.rings.length).map(b => ({ b, S: prep(b) })).filter(u => u.S.n >= 8);
  const out = { n: list.length, fitted: 0, moved: [], global: [0, 0], gain: 0 };
  if (!list.length) return out;
  for (const u of list) if (!u.b.rings0) u.b.rings0 = u.b.rings;
  // 1. one shift for all the buildings together
  const pooled = (dx, dy) => { let t = 0, c = 0; for (const u of list) { const r = sc(u.S, dx, dy, 0); t += r[0]; c += r[1]; } return c ? t / c - 1.5 * (Math.hypot(dx, dy) / opt.gRange) ** 2 : -1e9; };
  const search = (f, cx, cy, half, step) => { let best = null; for (let a = -half; a <= half + 1e-9; a += step) for (let b = -half; b <= half + 1e-9; b += step) { const v = f(cx + a, cy + b); if (!best || v > best.v) best = { v, x: cx + a, y: cy + b }; } return best; };
  const j0 = pooled(0, 0); let g1 = search(pooled, 0, 0, opt.gRange, 0.5); g1 = search(pooled, g1.x, g1.y, 0.5, 0.1);
  const gl = g1.v - j0 >= opt.minGain * Math.max(10, j0) ? [g1.x, g1.y] : [0, 0]; out.global = gl;
  // 2. each building: a little shift either way from that, and a small rotation about its middle
  for (const u of list) {
    const S = u.S, r0 = sc(S, gl[0], gl[1], 0), m0 = r0[1] ? r0[0] / r0[1] : 0, lam = 0.05 * Math.max(10, m0);   // the pull back towards "no move" scales with how strong the edges are
    const obj = (dx, dy, th) => { const r = sc(S, dx, dy, th); return r[1] ? r[0] / r[1] - lam * (Math.hypot(dx - gl[0], dy - gl[1]) / opt.lRange) ** 2 - lam * (th / (opt.rRange * Math.PI / 180)) ** 2 : -1e9; };
    let best = { v: obj(gl[0], gl[1], 0), x: gl[0], y: gl[1], t: 0 }; const base = best.v;
    if (S.per >= 18) {
      const R = opt.rRange * Math.PI / 180;
      for (let a = -opt.lRange; a <= opt.lRange + 1e-9; a += 0.5) for (let b = -opt.lRange; b <= opt.lRange + 1e-9; b += 0.5) for (let t = -R; t <= R + 1e-9; t += Math.PI / 180) { const v = obj(gl[0] + a, gl[1] + b, t); if (v > best.v) best = { v, x: gl[0] + a, y: gl[1] + b, t }; }
      const c0 = best; for (let a = -0.4; a <= 0.4 + 1e-9; a += 0.1) for (let b = -0.4; b <= 0.4 + 1e-9; b += 0.1) for (let t = -0.8; t <= 0.8 + 1e-9; t += 0.2) { const th = c0.t + t * Math.PI / 180; const v = obj(c0.x + a, c0.y + b, th); if (v > best.v) best = { v, x: c0.x + a, y: c0.y + b, t: th }; }
      if (best.v - base < opt.minGain * Math.max(10, m0)) best = { v: base, x: gl[0], y: gl[1], t: 0 };
    }
    const c = Math.cos(best.t), s = Math.sin(best.t);
    u.b.rings1 = u.b.rings0.map(r => r.map(q => { const rx = q[0] - S.cx, ry = q[1] - S.cy; return [S.cx + c * rx - s * ry + best.x, S.cy + s * rx + c * ry + best.y]; }));
    u.b.fit = { dx: best.x, dy: best.y, rot: best.t * 180 / Math.PI };
    if (best.t !== 0 || best.x !== 0 || best.y !== 0) { out.fitted++; out.moved.push(Math.hypot(best.x, best.y)); }
  }
  out.moved.sort((a, b) => a - b); out.median = out.moved.length ? out.moved[out.moved.length >> 1] : 0;
  return out;
}
// show the fitted outlines (on) or the GIS ones as they came (off)
function applyBldgFit(model, on) { for (const b of model.buildings || []) if (b.rings0 && b.rings1) b.rings = on ? b.rings1 : b.rings0; }

// Hydrant coverage check (hose lay): the fire hydrant nearest to the site (up to 200 m away, even outside the plan area), and the hose lay route from it to the
// furthest corner of the site. The route is a straight run from the hydrant to the closest corner of the site; if that would cross neighbouring land it follows
// the verge instead, 0.5 m off the property boundaries (grid search, then laid on exactly 0.5 m). From the corner the hose runs 0.5 m inside the site boundary
// up the side and along the back (or the other way round, if that is shorter) to the corner that is furthest away by that route.
const HYD_ORANGE = '#f57c00';
const HYD_RANGE = 200;
const HOSE_LEN = 90;   // the hose that must reach every part of the site from a hydrant (m)
function hydAnalysis(model) { return model.hose ? model.hose.ha : null; }
// the hose lays as drawn: the route worked out, unless the person has moved its vertices (o.hoseOv, by lay key). The hydrant end stays put; the length follows the edited route.
const hoseKey = l => 'hose:' + l.h.map(v => v.toFixed(1)).join(',') + '>' + (l.c || []).map(v => v.toFixed(1)).join(',');
function hoseLays(model, o) {
  const ha = hydAnalysis(model); if (!ha || !ha.lays) return []; const ov = (o && o.hoseOv) || {};
  return ha.lays.map(l => {
    const key = hoseKey(l), p = ov[key]; if (!p || p.length < 2) return Object.assign({}, l, { key });
    const path = p.map((q, i) => i ? [q[0], q[1]] : [l.path[0][0], l.path[0][1]]); let d = 0; for (let i = 1; i < path.length; i++) d += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    return Object.assign({}, l, { key, path, d, over: d > ha.hose + 1e-6, edited: true });
  });
}
// the hydrants for the hydrant coverage check, as on the plan: the drawn-in (traced) hydrants, and the GIS hydrants less those the traced services have superseded
// (the fittings beside a drawn-in water main set to replace the GIS line, as svcCutFeats takes them off the plan). model._usvc: the drawn-in services (set before each drawing)
function hydsEff(model, gis) {
  const U = (model._usvc || []).filter(s => s && s.usvc && s.usvc.cat === 'water' && s.pts && s.pts.length), cuts = U.filter(s => s.type !== 'circle' && +s.usvc.cut > 0 && s.pts.length >= 2).map(s => ({ P: s.pts, w: +s.usvc.cut }));
  const drawn = U.filter(s => s.type === 'circle' && s.usvc.sym === 'hyd').map(s => [s.pts[0][0], s.pts[0][1]]);
  const keep = cuts.length ? svcCutFeats({ kind: 'point' }, (gis || []).map(p => ({ geometry: { x: p[0], y: p[1] } })), cuts).map(f => [f.geometry.x, f.geometry.y]) : (gis || []);
  return { hyds: drawn.concat(keep), drawn: drawn.length, gone: (gis || []).length - keep.length };   // the drawn ones first: where one sits on a GIS one, it is the one used
}
function hoseCompute(model, lots, roads, hydsGis) {
  const HE = hydsEff(model, hydsGis), hydsAll = HE.hyds;
  const outer = subjOut(model).outer || [], corners = [], edges = [];
  for (const ring of outer) {
    const n = ring.length - (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? 1 : 0);
    for (let i = 0; i < n; i++) { corners.push([ring[i][0], ring[i][1]]); edges.push([ring[i], ring[(i + 1) % n]]); }
  }
  if (!corners.length) return null;
  const dEdge = (p, e) => { const vx = e[1][0] - e[0][0], vy = e[1][1] - e[0][1], L2 = vx * vx + vy * vy, t = L2 ? Math.max(0, Math.min(1, ((p[0] - e[0][0]) * vx + (p[1] - e[0][1]) * vy) / L2)) : 0; return Math.hypot(p[0] - e[0][0] - t * vx, p[1] - e[0][1] - t * vy); };
  const inside = p => ringsContain(outer, p[0], p[1]);
  const straightD = p => inside(p) ? 0 : Math.min(...edges.map(e => dEdge(p, e)));
  // hydrants within 200 m of the site (nearest first, duplicates removed)
  const cand = []; for (const p of hydsAll) { const d = straightD(p); if (d <= HYD_RANGE && !cand.some(c => Math.hypot(c.p[0] - p[0], c.p[1] - p[1]) < 0.5)) cand.push({ p, d }); }
  cand.sort((a, b) => a.d - b.d);
  if (!cand.length) return { none: true, hydDrawn: HE.drawn, hydGone: HE.gone };
  // grid over the site and everything within 200 m of it
  let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18; for (const q of corners) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  const pad = HYD_RANGE + 12; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const cell = Math.max(0.5, Math.max(x1 - x0, y1 - y0) / 1000), nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell);
  const blocked = new Uint8Array(nx * ny);
  const fill = (rings, val) => {
    let ya = 1e18, yb = -1e18; for (const r of rings) for (const q of r) { ya = Math.min(ya, q[1]); yb = Math.max(yb, q[1]); }
    const j0 = Math.max(0, Math.floor((ya - y0) / cell)), j1 = Math.min(ny - 1, Math.ceil((yb - y0) / cell));
    for (let j = j0; j <= j1; j++) {
      const y = y0 + (j + 0.5) * cell, xs = [];
      for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const A = r[k], B = r[i]; if ((A[1] > y) !== (B[1] > y)) xs.push(A[0] + (y - A[1]) / (B[1] - A[1]) * (B[0] - A[0])); }
      xs.sort((a, b) => a - b);
      for (let m = 0; m + 1 < xs.length; m += 2) { const i0 = Math.max(0, Math.ceil((xs[m] - x0) / cell - 0.5)), i1 = Math.min(nx - 1, Math.floor((xs[m + 1] - x0) / cell - 0.5)); for (let i = i0; i <= i1; i++) blocked[j * nx + i] = val; }
    }
  };
  const ids = model.subject.ids || new Set();
  for (const l of lots) if (l.geometry && l.geometry.rings && !ids.has(l.attributes && l.attributes.lotplan)) fill(l.geometry.rings, 1);   // neighbouring lots: private land
  for (const r of roads || []) if (r.geometry && r.geometry.rings) fill(r.geometry.rings, 0);   // road reserves are open even where the cadastre also holds a parcel
  for (const l of lots) if (l.geometry && l.geometry.rings && ids.has(l.attributes && l.attributes.lotplan)) fill(l.geometry.rings, 0);   // the site itself
  for (const rs of model.effBlds || (model.buildings || []).map(b => b.rings)) fill(rs, 1);   // buildings on the site (mapped, drawn or edited): the hose goes round them
  const cx = x => Math.floor((x - x0) / cell), cy = y => Math.floor((y - y0) / cell), idx = (x, y) => { const i = cx(x), j = cy(y); return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i; };
  const ctr = k => [x0 + ((k % nx) + 0.5) * cell, y0 + (Math.floor(k / nx) + 0.5) * cell];
  const openDisk = (p, r) => { const i0 = cx(p[0]), j0 = cy(p[1]), rr = Math.ceil(r / cell); for (let j = j0 - rr; j <= j0 + rr; j++) for (let i = i0 - rr; i <= i0 + rr; i++) if (i >= 0 && j >= 0 && i < nx && j < ny && Math.hypot((i - i0) * cell, (j - j0) * cell) <= r) blocked[j * nx + i] = 0; };
  { const sv = blocked.slice(); blocked.fill(0); fill(outer, 1); const inSite = blocked.slice(); blocked.set(sv);   // the hose keeps one cell (about 0.5 m) off neighbouring land: the blocked cells grow by one cell, but not into the site
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (!sv[j * nx + i]) continue; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < nx && b < ny && !inSite[b * nx + a]) blocked[b * nx + a] = 1; } } }
  for (const q of corners) openDisk(q, 1.6);
  const dist2 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), plen = pts => { let L = 0; for (let i = 1; i < pts.length; i++) L += dist2(pts[i], pts[i - 1]); return L; };
  const openNear = p => { let best = -1, bdd = Infinity; const i0 = cx(p[0]), j0 = cy(p[1]), rr = Math.ceil(2 / cell); for (let j = j0 - rr; j <= j0 + rr; j++) for (let i = i0 - rr; i <= i0 + rr; i++) if (i >= 0 && j >= 0 && i < nx && j < ny && !blocked[j * nx + i]) { const d = Math.hypot((i - i0) * cell, (j - j0) * cell); if (d < bdd) { bdd = d; best = j * nx + i; } } return best; };
  // hose routes over open ground (the road and verge, the site itself apart from the buildings; never neighbouring lots): shortest route from a hydrant to every cell, 16 directions (about 2 % long at worst)
  const MV = []; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
    const sx = Math.sign(di), sy = Math.sign(dj), chk = [];
    if (di && dj && Math.abs(di) + Math.abs(dj) === 2) chk.push([sx, 0], [0, sy]);   // a diagonal step must not squeeze between two blocked cells
    else if (Math.abs(dj) === 2) chk.push([0, sy], [sx, sy]); else if (Math.abs(di) === 2) chk.push([sx, 0], [sx, sy]);
    MV.push([di, dj, Math.hypot(di, dj), chk]);
  }
  const dijkstra = (sk, cap) => {
    const dist = new Float64Array(nx * ny).fill(Infinity), prev = new Int32Array(nx * ny).fill(-1); const hk = [], hv = [];
    const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
    let pd = 0;
    const pop = () => { const rk = hk[0], rv = hv[0], lk = hk.pop(), lv = hv.pop(); if (hk.length) { let i = 0; const n = hk.length; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= lk) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = lk; hv[i] = lv; } pd = rk; return rv; };
    dist[sk] = 0; push(0, sk);
    while (hk.length) {
      const u = pop(), d = pd; if (d > dist[u]) continue; if (d > cap) break;
      const ui = u % nx, uj = (u - ui) / nx;
      for (const [di, dj, w, chk] of MV) {
        const vi = ui + di, vj = uj + dj; if (vi < 0 || vj < 0 || vi >= nx || vj >= ny) continue; const v = vj * nx + vi; if (blocked[v]) continue;
        let ok = true; for (const [ci, cj] of chk) { const a = ui + ci, b = uj + cj; if (a < 0 || b < 0 || a >= nx || b >= ny || blocked[b * nx + a]) { ok = false; break; } } if (!ok) continue;
        const nd = d + w * cell; if (nd < dist[v]) { dist[v] = nd; prev[v] = u; push(nd, v); }
      }
    }
    return { dist, prev };
  };
  const seeFree = (a, b) => { const L = dist2(a, b), n = Math.max(1, Math.ceil(L / (cell * 0.5))); for (let t = 0; t <= n; t++) { const k = idx(a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n); if (k < 0 || blocked[k]) return false; } return true; };
  const pull = pts => { const out = [pts[0]]; let i = 0; while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !seeFree(pts[i], pts[j])) j--; out.push(pts[j]); i = j; } return out; };   // string pulling: the hose runs straight wherever the way is clear
  const top = cand.slice(0, 10);
  for (const c of top) openDisk(c.p, 3);   // a hydrant plotted slightly inside a lot is still reachable from the street
  // The hose is laid as it would be on the ground: from the hydrant straight to the closest corner of the site (round neighbouring land, 0.5 m off the property boundaries, when
  // the straight run would cross it), then 0.5 m inside the site boundary along the side and the back. A lay goes one way round the boundary, so a site that one lay cannot
  // reach all round is covered by more lays (from the same hydrant the other way round, or from another hydrant).
  const IN = 0.5, rings = [];
  for (const r of outer) {
    const pts = []; for (let i = 0; i < r.length; i++) { const q = r[i]; if (!pts.length || dist2(q, pts[pts.length - 1]) > 0.05) pts.push([q[0], q[1]]); }
    if (pts.length > 1 && dist2(pts[0], pts[pts.length - 1]) <= 0.05) pts.pop(); if (pts.length < 3) continue;
    const m = pts.length; let area = 0; for (let i = 0; i < m; i++) { const p0 = pts[i], q0 = pts[(i + 1) % m]; area += p0[0] * q0[1] - q0[0] * p0[1]; }
    const sgn = area >= 0 ? 1 : -1, nrm = i => { const p0 = pts[i], q0 = pts[(i + 1) % m], L = dist2(p0, q0) || 1; return [-(q0[1] - p0[1]) / L * sgn, (q0[0] - p0[0]) / L * sgn]; };   // inward unit normal of edge i -> i+1
    const Q = pts.map((p0, i) => { const n1 = nrm((i + m - 1) % m), n2 = nrm(i), bx = n1[0] + n2[0], by = n1[1] + n2[1], den = 1 + n1[0] * n2[0] + n1[1] * n2[1]; return den < 0.3 ? [p0[0] + n2[0] * IN, p0[1] + n2[1] * IN] : [p0[0] + bx / den * IN, p0[1] + by / den * IN]; });
    const cum = [0]; for (let i = 0; i < m; i++) cum.push(cum[i] + dist2(Q[i], Q[(i + 1) % m]));
    const P = cum[m], smp = [];   // the corners to reach: their positions round the offset boundary
    for (let i = 0; i < m; i++) smp.push(cum[i]);   // the corners of the site (the hose is laid to each of them)
    rings.push({ pts, Q, cum, P, m, smp });
  }
  if (!rings.length) return null;
  const pointAt = (R, pos) => { pos = ((pos % R.P) + R.P) % R.P; let i = 0; while (i < R.m - 1 && R.cum[i + 1] <= pos) i++; const L = R.cum[i + 1] - R.cum[i] || 1, t = (pos - R.cum[i]) / L, A = R.Q[i], B = R.Q[(i + 1) % R.m]; return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]; };
  const along = (R, pos, dir, d) => dir > 0 ? (d - pos + R.P) % R.P : (pos - d + R.P) % R.P;   // how far round the boundary, one way, from pos to d
  const arcPoints = (R, pos, dir, a) => {   // the points of the offset boundary from a position, going one way, for a length a
    a = Math.min(a, R.P); const mid = []; for (let i = 0; i < R.m; i++) { const d = along(R, pos, dir, R.cum[i]); if (d > 1e-6 && d < a - 1e-6) mid.push([d, R.Q[i]]); }
    mid.sort((x, y) => x[0] - y[0]); return [pointAt(R, pos)].concat(mid.map(x => x[1]), [pointAt(R, pos + dir * a)]);
  };
  const targets = []; rings.forEach((R, ri) => R.smp.forEach(pos => targets.push({ ri, pos })));
  const runs = top.map(c => { const sk = openNear(c.p); if (sk < 0) return null; const r = dijkstra(sk, HOSE_LEN * 1.12 + 40); return { c, sk, dist: r.dist, prev: r.prev }; });
  const cands = [];   // every lay that could be used: a hydrant, the place it enters the site (the closest point on the offset boundary, or a corner), and the way round the boundary
  runs.forEach((r, hi) => {
    if (!r) return; const hp = top[hi].p;
    rings.forEach((R, ri) => {
      const ent = []; let bn = null;
      for (let i = 0; i < R.m; i++) {   // closest point of the offset boundary to the hydrant
        const A = R.Q[i], B = R.Q[(i + 1) % R.m], vx = B[0] - A[0], vy = B[1] - A[1], L2 = vx * vx + vy * vy, t = L2 ? Math.max(0, Math.min(1, ((hp[0] - A[0]) * vx + (hp[1] - A[1]) * vy) / L2)) : 0, d = Math.hypot(hp[0] - A[0] - t * vx, hp[1] - A[1] - t * vy);
        if (!bn || d < bn.d) bn = { d, pos: R.cum[i] + t * (R.cum[i + 1] - R.cum[i]) };
      }
      if (bn) ent.push(bn.pos);
      R.Q.map((q, i) => ({ d: dist2(q, hp), pos: R.cum[i] })).filter(x => x.d <= HOSE_LEN).sort((x, y) => x.d - y.d).slice(0, 6).forEach(x => ent.push(x.pos));
      for (const pos of ent) {
        const Tp = pointAt(R, pos), tk = openNear(Tp); if (tk < 0 || !isFinite(r.dist[tk])) continue;
        const raw = []; for (let u = tk; u >= 0; u = r.prev[u]) raw.push(ctr(u)); raw.reverse(); raw[0] = [hp[0], hp[1]]; raw.push([Tp[0], Tp[1]]);
        const leg = pull(raw), legD = plen(leg); if (legD > HOSE_LEN) continue;
        for (const dir of [1, -1]) {
          const cov = []; targets.forEach((t, ti) => { if (t.ri === ri && legD + along(R, pos, dir, t.pos) <= HOSE_LEN) cov.push(ti); });
          cands.push({ hi, ri, pos, dir, leg, legD, cov });
        }
      }
    });
  });
  const left = new Uint8Array(targets.length).fill(1); let nLeft = targets.length; const chosen = [];
  for (;;) {
    let best = null, bc = 0;
    for (const c of cands) { if (chosen.includes(c)) continue; let n = 0; for (const ti of c.cov) if (left[ti]) n++; if (n > bc || (n === bc && n > 0 && best && c.legD < best.legD)) { bc = n; best = c; } }
    if (!best || !bc) break; chosen.push(best); for (const ti of best.cov) if (left[ti]) { left[ti] = 0; nLeft--; }
    if (!nLeft) break;
  }
  const lays = [], mk = (c, reach, over) => {
    const R = rings[c.ri], arc = Math.min(reach, R.P), tail = arcPoints(R, c.pos, c.dir, arc), path = c.leg.concat(tail.slice(1));
    return { h: [top[c.hi].p[0], top[c.hi].p[1]], c: tail[tail.length - 1], path, d: c.legD + arc, over: !!over };
  };
  let ok = nLeft === 0 && chosen.length > 0;
  if (ok) {
    for (const c of chosen) {   // each lay runs as far as the furthest point it is the shortest way to
      let far = 0; targets.forEach((t, ti) => { if (t.ri !== c.ri || !c.cov.includes(ti)) return; const d = along(rings[c.ri], c.pos, c.dir, t.pos); let mine = true; for (const o2 of chosen) if (o2 !== c && o2.cov.includes(ti) && o2.legD + along(rings[o2.ri], o2.pos, o2.dir, t.pos) < c.legD + d) { mine = false; break; } if (mine && d > far) far = d; });
      lays.push(mk(c, far, false));
    }
  } else {   // some of the boundary cannot be reached with the hose length: show the route from the nearest hydrant round to the furthest point, at its real length
    const rest = cands.length ? cands.slice().sort((a, b) => a.legD - b.legD)[0] : null;
    if (rest) { const R = rings[rest.ri]; let far = 0; targets.forEach(t => { if (t.ri === rest.ri) far = Math.max(far, along(R, rest.pos, rest.dir, t.pos)); }); lays.push(mk(rest, far, true)); }
    else { let cc = null, cd = -1; for (const q of corners) { const d = dist2(q, top[0].p); if (d > cd) { cd = d; cc = q; } } lays.push({ h: top[0].p, c: cc, path: [top[0].p, cc], d: cd, over: true, fb: true }); }
    ok = false;
  }
  lays.sort((a, b) => b.d - a.d);
  const L0 = lays[0];
  return { lays, ok, max: L0.d, hose: HOSE_LEN, h: L0.h, c: L0.c, d: L0.d, path: L0.path, fb: !!L0.fb, n: cand.length };
}
// hydrants within 200 m of the site and the lots and roads around them (this reaches beyond the plan area), then the route
async function getHoseData(model) {
  if (model.hoseSrc) return { ha: hoseCompute(model, model.hoseSrc.lots, model.hoseSrc.roads, model.hoseSrc.hyds) };
  const subj = model.subject, wkid = subj.wkid; let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18;
  for (const p of ringPts(subjOut(model).outer || subj.rings)) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const bh = [x0 - HYD_RANGE, y0 - HYD_RANGE, x1 + HYD_RANGE, y1 + HYD_RANGE], bl = [bh[0] - 12, bh[1] - 12, bh[2] + 12, bh[3] + 12];
  const sv = await getServices('water', model, { bbox: bh, filter: it => it.sym === 'hyd' });
  const hyds = []; for (const r of sv.results) for (const ft of r.feats) { const g = ft.geometry; if (g && g.x != null) hyds.push([g.x, g.y]); }
  if (!hyds.length && !hydsEff(model, []).hyds.length) return { ha: { none: true }, err: sv.failed === sv.tried && sv.tried ? 'The hydrant data could not be reached.' : '' };
  const common = { where: '1=1', geometry: envelope(bl, wkid, 3), geometryType: 'esriGeometryEnvelope', inSR: wkid, spatialRel: 'esriSpatialRelIntersects', outSR: wkid };
  const [lots, roads] = await Promise.all([queryAll(SVC.cad + '/' + LYR.lot, Object.assign({ outFields: 'lotplan' }, common), 6), queryAll(SVC.cad + '/' + LYR.road, Object.assign({ outFields: 'objectid' }, common), 6).catch(() => [])]);
  model.hoseSrc = { lots, roads, hyds };   // kept, so the route can be worked out again (structures changed) without fetching
  return { ha: hoseCompute(model, lots, roads, hyds) };
}
// Planning scheme zone of the subject site: each council publishes its own zoning layer, so this is best effort. Anything that does not answer is reported as not available.
const ZONE_SRC = [   // f: the zone name fields, best first; pr: precinct fields; lp: local / neighbourhood plan fields (used when the zone itself says 'not applicable')
  { lga: /BRISBANE/i, by: 'Brisbane City Council', url: 'https://services2.arcgis.com/dEKgZETqwmDAh1rP/ArcGIS/rest/services/Zoning_opendata/FeatureServer/0', f: ['LVL2_ZONE', 'LVL1_ZONE', 'ZONE_PREC_DESC'], pr: ['ZONE_PREC'], lp: ['NP'] },
  { lga: /GOLD COAST/i, by: 'City of Gold Coast', url: 'https://services-ap1.arcgis.com/lnVW0dLI3fvST2hd/arcgis/rest/services/City_Plan_Version_13_Open_Data/FeatureServer/4', f: ['ZONE', 'LVL1_ZONE'], pr: ['ZONE_PRECINCT'] },
  { lga: /GOLD COAST/i, by: 'City of Gold Coast', url: 'https://services.arcgis.com/3vStCH7NDoBOZ5zn/ArcGIS/rest/services/City_Plan_Zoning/FeatureServer/0', f: ['LVL1_ZONE', 'LVL2_ZONE'], pr: ['ZONE_PRECINCT'] },
  { lga: /MORETON BAY/i, by: 'City of Moreton Bay', url: 'https://services-ap1.arcgis.com/152ojN3Ts9H3cdtl/ArcGIS/rest/services/ZM_Zones_Dissolved_WebMercator_OpenData/FeatureServer/0', f: ['LVL1_ZONE'], pr: ['ZONE_PREC', 'LP_PREC'], lp: ['LP'] },
  { lga: /LOGAN/i, by: 'Logan City Council', url: 'https://services5.arcgis.com/ZUCWDRj8F77Xo351/arcgis/rest/services/Zones_V9_2_WFL1/FeatureServer/4', f: ['Zone'] },
  { lga: /SUNSHINE COAST/i, by: 'Sunshine Coast Council', url: 'https://services-ap1.arcgis.com/YQyt7djuXN7rQyg4/arcgis/rest/services/PlanningScheme_Zoning_SCC/FeatureServer/5', f: ['LABEL'] },
  { lga: /TOOWOOMBA/i, by: 'Toowoomba Regional Council', url: 'https://services3.arcgis.com/WmI4ABszUaKf2Vqq/arcgis/rest/services/External_Planning_Scheme_V29_Online/FeatureServer/170', f: ['TRPS_Zones'], pr: ['TRPS_Precinct'] },
  { lga: /TOWNSVILLE/i, by: 'Townsville City Council', url: 'https://services6.arcgis.com/3VCE6mezZtwKJeIR/arcgis/rest/services/TCC_City_Planning_Scheme_Zoning_GDA2020/FeatureServer/0', f: ['LVL2_ZONE', 'LVL1_ZONE'], pr: ['ZONE_PREC'], lp: ['LP'] },
  { lga: /ROCKHAMPTON/i, by: 'Rockhampton Regional Council', url: 'https://services-ap1.arcgis.com/hx2J5p82likyGt5G/arcgis/rest/services/Land_Use_Zones/FeatureServer/0', f: ['Zone_Lable', 'Zone'] },
  { lga: /NOOSA/i, by: 'Noosa Plan 2020 zones (third-party copy)', url: 'https://services2.arcgis.com/tQg86iShPXJPWQWw/arcgis/rest/services/DSP_Noosa_Plan_Zones/FeatureServer/0', f: ['New_Noosa_Plan_Zones'] },
  { lga: /IPSWICH/i, by: 'Ipswich zones (2019 third-party copy – check Ipswich Plan 2025)', url: 'https://services3.arcgis.com/bMcI7aKgIy0360Q8/arcgis/rest/services/ICC_Ipswich_Planning_Scheme_Zones_geojson/FeatureServer/0', f: ['NAME'] }
];
const ZONE_BLANK = /^(none|not applicable|n\/a|na|null|-|\(no precinct.*\)|\s*)$/i;
// the zone of the subject site: the zoning polygons that cover the lot are fetched and the lot is sampled at points inside it, so the zone covering most of it wins
// (a neighbour's zone or the road reserve that only touches the boundary is no longer reported); a split zone is listed with its shares
async function getZoneInfo(model) {
  const subj = model.subject, lga = String(subj.lga || ''), srcs = ZONE_SRC.filter(z => z.lga.test(lga));
  if (!srcs.length) return { none: true, why: 'No open zoning data has been found for ' + (lga ? lga.replace(/\b\w+/g, w => w[0] + w.slice(1).toLowerCase()) : 'this council') + ': check its planning scheme maps.' };
  const rings = subjOut(model).outer || subj.rings; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const r of rings) for (const p of r) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  const inR = (R, x, y) => { let c = false; for (const r of R) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const pts = []; for (let n = 9; n <= 33 && pts.length < 25; n += 8) { pts.length = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = x0 + (i + 0.5) / n * (x1 - x0), y = y0 + (j + 0.5) / n * (y1 - y0); if (inR(rings, x, y)) pts.push([x, y]); } }
  let lastErr = null;
  for (const src of srcs) {
    let j; try { j = await getJSON(src.url + '/query', { where: '1=1', geometry: { rings, spatialReference: { wkid: subj.wkid } }, geometryType: 'esriGeometryPolygon', inSR: subj.wkid, outSR: subj.wkid, spatialRel: 'esriSpatialRelIntersects', outFields: '*', returnGeometry: true, geometryPrecision: 2 }); } catch (e) { lastErr = e; continue; }
    const val = (a, L) => { for (const k of L || []) { const key = Object.keys(a).find(q => q.toLowerCase() === k.toLowerCase()); const v = key != null ? a[key] : null; if (v != null && typeof v !== 'object' && !ZONE_BLANK.test(String(v).trim())) return String(v).trim(); } return null; };
    const tally = new Map();
    for (const ft of j.features || []) { const a = ft.attributes || {}; let z = val(a, src.f); const lp = val(a, src.lp), pr = val(a, src.pr);
      if (!z) z = lp ? 'Refer to local plan: ' + lp : null; if (!z) continue; const name = z + (pr && pr !== z && !(z || '').includes(pr) ? ' – ' + pr : '');
      const R = ft.geometry && ft.geometry.rings, n = R ? pts.filter(p => inR(R, p[0], p[1])).length : 0; tally.set(name, (tally.get(name) || 0) + n + 1e-6); }
    if (!tally.size) { lastErr = new Error('the zoning service returned no zone for this lot'); continue; }
    const tot = [...tally.values()].reduce((s2, v) => s2 + v, 0) || 1, list = [...tally].sort((a, b) => b[1] - a[1]), main = list.filter(([, v], i) => i === 0 || v / tot >= 0.1);
    const zone = main.length > 1 ? main.map(([nm, v]) => nm + ' (' + Math.round(v / tot * 100) + '%)').join(' / ') : main[0][0];
    return { zone, by: src.by, split: main.length > 1, src: src.url };
  }
  return { none: true, why: 'The zoning service for ' + srcs[0].by + ' did not give a zone' + (lastErr ? ' (' + (lastErr.message || lastErr) + ')' : '') + '.' };
}
