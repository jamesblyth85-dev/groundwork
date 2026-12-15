// ==============================================================================================================
// engine/27-catchments-from-contours.js – Catchments from the contours: a ground surface grown between them, hollows filled, flow routed cell to cell; the land draining to a point or a line.
// ==============================================================================================================
// ---- catchments from contours. A surface is grown between the contours (each contour held at its level, the ground between them smoothed like a stretched
// membrane, solved coarse then fine), hollows are filled so every cell drains (priority flood), and the flow from each cell is split between the two
// neighbours its steepest downhill direction lies between (D-infinity), so flow lines can converge on a valley the way water does.
// catchFlow builds that once for an area; catchTo then finds what drains to a point (moved onto the strongest flow line within a few metres), to a line,
// or into an area from outside it (the external catchments of a site), and outlines it.
// feats: [{ attributes: { elevation_m }, geometry: { paths } }] in ground metres; box: [x0, y0, x1, y1]
function catchFlow(feats, box, opt) {
  opt = opt || {};
  const x0 = box[0], y0 = box[1], ext = Math.max(box[2] - box[0], box[3] - box[1]), cell = opt.cell || Math.max(0.5, ext / 330);
  const W = Math.ceil((box[2] - x0) / cell) + 1, H = Math.ceil((box[3] - y0) / cell) + 1, N = W * H;
  if (N > 400000) return { err: 'area too large' };
  const zs = new Float64Array(N), cnt = new Uint16Array(N); let nSeg = 0;
  for (const f of feats || []) { const z = +((f.attributes || {}).elevation_m); if (!isFinite(z) || !f.geometry) continue;
    for (const p of f.geometry.paths || []) for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(L / (cell * 0.4))); nSeg++;
      for (let j = 0; j <= k; j++) { const gx = Math.round((a[0] + (b[0] - a[0]) * j / k - x0) / cell), gy = Math.round((a[1] + (b[1] - a[1]) * j / k - y0) / cell); if (gx < 0 || gy < 0 || gx >= W || gy >= H) continue; const id = gy * W + gx; zs[id] += z; cnt[id]++; } } }
  if (!nSeg) return { err: 'no contours' };
  const Z = new Float64Array(N), fixed = new Uint8Array(N); let nFix = 0;
  for (let i = 0; i < N; i++) if (cnt[i]) { Z[i] = zs[i] / cnt[i]; fixed[i] = 1; nFix++; }
  if (nFix < 10) return { err: 'no contours' };
  const chamfer = (fx, W2, H2) => { const D = new Float32Array(W2 * H2); for (let i = 0; i < D.length; i++) D[i] = fx[i] ? 0 : 1e9;
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const i = y * W2 + x; let v = D[i]; if (!v) continue; if (x > 0) v = Math.min(v, D[i - 1] + 1); if (y > 0) { v = Math.min(v, D[i - W2] + 1); if (x > 0) v = Math.min(v, D[i - W2 - 1] + 1.414); if (x < W2 - 1) v = Math.min(v, D[i - W2 + 1] + 1.414); } D[i] = v; }
    for (let y = H2 - 1; y >= 0; y--) for (let x = W2 - 1; x >= 0; x--) { const i = y * W2 + x; let v = D[i]; if (!v) continue; if (x < W2 - 1) v = Math.min(v, D[i + 1] + 1); if (y < H2 - 1) { v = Math.min(v, D[i + W2] + 1); if (x < W2 - 1) v = Math.min(v, D[i + W2 + 1] + 1.414); if (x > 0) v = Math.min(v, D[i + W2 - 1] + 1.414); } D[i] = v; } return D; };
  const Dn = chamfer(fixed, W, H), gapMax = (opt.gap || 200) / cell, nod = new Uint8Array(N); for (let i = 0; i < N; i++) if (Dn[i] > gapMax) nod[i] = 1;   // far from any contour: no data
  const sor = (Zg, fx, nd, W2, H2, iters) => { for (let k = 0; k < iters; k++) { let ch = 0;
      for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const i = y * W2 + x; if (fx[i] || nd[i]) continue; let s = 0, n = 0;
        if (x > 0 && !nd[i - 1]) { s += Zg[i - 1]; n++; } if (x < W2 - 1 && !nd[i + 1]) { s += Zg[i + 1]; n++; } if (y > 0 && !nd[i - W2]) { s += Zg[i - W2]; n++; } if (y < H2 - 1 && !nd[i + W2]) { s += Zg[i + W2]; n++; }
        if (!n) continue; const v = Zg[i] + 1.9 * (s / n - Zg[i]); const d = Math.abs(v - Zg[i]); if (d > ch) ch = d; Zg[i] = v; }
      if (ch < 2e-5) break; } };
  { const f = 4, Wc = Math.ceil(W / f), Hc = Math.ceil(H / f), Zc = new Float64Array(Wc * Hc), fc = new Uint8Array(Wc * Hc), nc = new Uint8Array(Wc * Hc), sc = new Float64Array(Wc * Hc), cc = new Uint16Array(Wc * Hc);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, j = Math.floor(y / f) * Wc + Math.floor(x / f); if (fixed[i]) { sc[j] += Z[i]; cc[j]++; } }
    let mean = 0, mn = 0; for (let j = 0; j < Zc.length; j++) if (cc[j]) { Zc[j] = sc[j] / cc[j]; fc[j] = 1; mean += Zc[j]; mn++; } mean /= mn || 1;
    const Dc = chamfer(fc, Wc, Hc); for (let j = 0; j < Zc.length; j++) { if (Dc[j] > gapMax / f) nc[j] = 1; if (!fc[j]) Zc[j] = mean; }
    sor(Zc, fc, nc, Wc, Hc, 1500);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (fixed[i] || nod[i]) continue; const gx = Math.min(Wc - 1.001, Math.max(0, (x + 0.5) / f - 0.5)), gy = Math.min(Hc - 1.001, Math.max(0, (y + 0.5) / f - 0.5)), ix = Math.floor(gx), iy = Math.floor(gy), tx = gx - ix, ty = gy - iy, ix1 = Math.min(Wc - 1, ix + 1), iy1 = Math.min(Hc - 1, iy + 1);
      Z[i] = (Zc[iy * Wc + ix] * (1 - tx) + Zc[iy * Wc + ix1] * tx) * (1 - ty) + (Zc[iy1 * Wc + ix] * (1 - tx) + Zc[iy1 * Wc + ix1] * tx) * ty; }
    sor(Z, fixed, nod, W, H, opt.iters || 220); }
  const rt = catchRoute(Z, nod, W, H, cell, null);
  return Object.assign({ W, H, N, cell, x0, y0, Z, nod, Dn, iv: opt.iv || (() => { const lv = [...new Set((feats || []).map(f => +((f.attributes || {}).elevation_m)).filter(isFinite))].sort((a, b) => a - b); let d = Infinity; for (let i = 1; i < lv.length; i++) if (lv[i] - lv[i - 1] > 1e-6) d = Math.min(d, lv[i] - lv[i - 1]); return isFinite(d) ? d : 0.25; })() }, rt);
}
// the routing on a grown surface: hollows filled from the edges (and from any sink cells: the target, so water that would pond against it drains into it),
// then D-infinity directions and accumulated flow
function catchRoute(Z, nod, W, H, cell, sink) {
  const N = W * H;
  const F = new Float64Array(N), done = new Uint8Array(N), edge = new Uint8Array(N), hk = new Float64Array(N + 8), hi = new Int32Array(N + 8); let hs = 0;
  const push = (z, i) => { let c = hs++; hk[c] = z; hi[c] = i; while (c > 0) { const p = (c - 1) >> 1; if (hk[p] <= hk[c]) break; const tk = hk[p], ti = hi[p]; hk[p] = hk[c]; hi[p] = hi[c]; hk[c] = tk; hi[c] = ti; c = p; } };
  const pop = () => { const id = hi[0]; hs--; if (hs > 0) { hk[0] = hk[hs]; hi[0] = hi[hs]; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < hs && hk[l] < hk[m]) m = l; if (r < hs && hk[r] < hk[m]) m = r; if (m === c) break; const tk = hk[m], ti = hi[m]; hk[m] = hk[c]; hi[m] = hi[c]; hk[c] = tk; hi[c] = ti; c = m; } } return id; };
  const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (nod[i]) { done[i] = 1; continue; }
    let e = x === 0 || y === 0 || x === W - 1 || y === H - 1; if (!e) for (let k = 0; k < 8; k++) if (nod[(y + DY[k]) * W + x + DX[k]]) { e = true; break; }
    if (e) edge[i] = 1; if (e || (sink && sink[i])) { F[i] = Z[i]; done[i] = 1; push(Z[i], i); } }
  while (hs) { const i = pop(), x = i % W, y = (i - x) / W, z = F[i]; for (let k = 0; k < 8; k++) { const xx = x + DX[k], yy = y + DY[k]; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (done[j]) continue; done[j] = 1; F[j] = Math.max(Z[j], z + 1e-5); push(F[j], j); } }
  const r1 = new Int32Array(N).fill(-1), r2 = new Int32Array(N).fill(-1), p1 = new Float32Array(N);
  const FAC = [[0, 1], [2, 1], [2, 3], [4, 3], [4, 5], [6, 5], [6, 7], [0, 7]], AMAX = Math.PI / 4;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (nod[i] || edge[i] || (sink && sink[i])) continue; let best = 0, b1 = -1, b2 = -1, bp = 1;
    for (const [c, d] of FAC) { const j1 = (y + DY[c]) * W + x + DX[c], j2 = (y + DY[d]) * W + x + DX[d]; if (nod[j1] || nod[j2]) continue;
      const s1 = (F[i] - F[j1]) / cell, s2 = (F[j1] - F[j2]) / cell; let r = Math.atan2(s2, s1), s = Math.hypot(s1, s2);
      if (r < 0) { r = 0; s = s1; } else if (r > AMAX) { r = AMAX; s = (F[i] - F[j2]) / (cell * Math.SQRT2); }
      if (s > best) { best = s; b1 = j1; b2 = j2; bp = 1 - r / AMAX; } }
    if (b1 < 0) { for (let k = 0; k < 8; k++) { const j = (y + DY[k]) * W + x + DX[k]; if (!nod[j] && F[j] < F[i] && (b1 < 0 || F[j] < F[b1])) b1 = j; } bp = 1; }
    r1[i] = b1; r2[i] = bp < 0.999 ? b2 : -1; p1[i] = bp; }
  const order = []; for (let i = 0; i < N; i++) if (!nod[i]) order.push(i); order.sort((a, b) => F[b] - F[a]);
  const acc = new Float64Array(N); for (const i of order) { acc[i] += 1; if (r1[i] >= 0) acc[r1[i]] += acc[i] * p1[i]; if (r2[i] >= 0) acc[r2[i]] += acc[i] * (1 - p1[i]); }
  return { F, r1, r2, p1, order, acc, edge };
}
// cut a polygon along a polyline (a road through a catchment): every stretch of the line that runs across the inside of the polygon splits it; returns the pieces
function slicePoly(ring, line) {
  const area = R => { let a = 0; for (let i = 0, j = R.length - 1; i < R.length; j = i++) a += (R[j][0] + R[i][0]) * (R[j][1] - R[i][1]); return Math.abs(a) / 2; };
  const inside = (R, p) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const at = t => { const i = Math.min(line.length - 2, Math.floor(t)), f = t - i, a = line[i], b = line[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
  const used = [], out = [], queue = [ring.map(p => p.slice())];
  if (ring.length && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) queue[0].pop();
  for (let guard = 0; queue.length && guard < 200; guard++) {
    const R = queue.pop(), n = R.length, hits = [];
    for (let k = 0; k < line.length - 1; k++) { const p = line[k], r = [line[k + 1][0] - p[0], line[k + 1][1] - p[1]];
      for (let e = 0; e < n; e++) { const q = R[e], q2 = R[(e + 1) % n], sv = [q2[0] - q[0], q2[1] - q[1]], den = r[0] * sv[1] - r[1] * sv[0]; if (Math.abs(den) < 1e-12) continue;
        const t = ((q[0] - p[0]) * sv[1] - (q[1] - p[1]) * sv[0]) / den, u = ((q[0] - p[0]) * r[1] - (q[1] - p[1]) * r[0]) / den;
        if (t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u < 1 - 1e-9) hits.push({ t: k + Math.min(1, Math.max(0, t)), pos: e + Math.min(0.999999, Math.max(0, u)), pt: [p[0] + r[0] * t, p[1] + r[1] * t] }); } }
    hits.sort((a, b) => a.t - b.t);
    let done = false;
    for (let h = 0; h + 1 < hits.length && !done; h++) {
      const A = hits[h], B = hits[h + 1], tm = (A.t + B.t) / 2; if (B.t - A.t < 1e-7) continue; if (used.some(u => tm > u[0] - 1e-9 && tm < u[1] + 1e-9)) continue;
      if (!inside(R, at(tm))) continue;
      const chord = []; for (let k = Math.floor(A.t) + 1; k <= B.t - 1e-9; k++) if (k > A.t + 1e-9) chord.push(line[k].slice());   // the line's own corners between the crossings
      const dist = (a, b) => ((b - a) % n + n) % n, between = (p1, p2) => { const o = []; let i = (Math.floor(p1) + 1) % n; for (let g = 0; g < n && dist(p1, i) < dist(p1, p2); g++, i = (i + 1) % n) o.push(R[i].slice()); return o; };
      const r1 = [A.pt].concat(between(A.pos, B.pos), [B.pt], chord.slice().reverse()), r2 = [B.pt].concat(between(B.pos, A.pos), [A.pt], chord);
      used.push([A.t, B.t]);
      if (area(r1) > 0.05 && area(r2) > 0.05) { queue.push(r1, r2); done = true; }
    }
    if (!done) out.push(R);
  }
  return out.concat(queue);
}
// where two catchments overlap, a common boundary down the middle of the overlap: each stretch of A's outline that runs inside B (between two crossings of
// the outlines) and the stretch of B's outline inside A between the same crossings are both replaced by the line midway between them. Returns the new
// outlines and how many overlaps were resolved; A or B wholly inside the other, or outlines that only touch, are left alone
function commonEdge(A0, B0) {
  const open = R => (R.length > 3 && R[0][0] === R[R.length - 1][0] && R[0][1] === R[R.length - 1][1]) ? R.slice(0, -1) : R.slice();
  const A = open(A0), B = open(B0), nA = A.length, nB = B.length;
  const inside = (R, p) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const ptAt = (R, pos) => { const n = R.length, i = Math.floor(pos) % n, f = pos - Math.floor(pos), a = R[i], b = R[(i + 1) % n]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
  const fd = (n, a, b) => ((b - a) % n + n) % n;   // forward distance along a ring of n sides, from position a to position b
  const path = (R, p1, p2, q1, q2) => { const n = R.length, o = [q1]; let i = (Math.floor(p1) + 1) % n; const L = fd(n, p1, p2); for (let g = 0; g < n && fd(n, p1, i) < L; g++, i = (i + 1) % n) o.push(R[i].slice()); o.push(q2); return o; };
  // every crossing of the two outlines
  let xs = [];
  for (let i = 0; i < nA; i++) { const p = A[i], r = [A[(i + 1) % nA][0] - p[0], A[(i + 1) % nA][1] - p[1]];
    for (let j = 0; j < nB; j++) { const q = B[j], s = [B[(j + 1) % nB][0] - q[0], B[(j + 1) % nB][1] - q[1]], den = r[0] * s[1] - r[1] * s[0]; if (Math.abs(den) < 1e-12) continue;
      const t = ((q[0] - p[0]) * s[1] - (q[1] - p[1]) * s[0]) / den, u = ((q[0] - p[0]) * r[1] - (q[1] - p[1]) * r[0]) / den;
      if (t >= 0 && t < 1 && u >= 0 && u < 1) xs.push({ a: i + t, b: j + u, pt: [p[0] + r[0] * t, p[1] + r[1] * t] }); } }
  xs.sort((x, y) => x.a - y.a); xs = xs.filter((x, k) => !k || x.a - xs[k - 1].a > 1e-9);
  if (xs.length < 2) return { a: A0, b: B0, n: 0 };
  const repA = [], repB = [], bOrder = xs.map((x, k) => k).sort((k1, k2) => xs[k1].b - xs[k2].b), bRank = new Array(xs.length); bOrder.forEach((k, r) => { bRank[k] = r; });
  const resample = (P, K) => { const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const T = L[L.length - 1] || 1, o = []; let j = 0;
    for (let k = 0; k <= K; k++) { const d = T * k / K; while (j < P.length - 2 && L[j + 1] < d) j++; const f = L[j + 1] > L[j] ? (d - L[j]) / (L[j + 1] - L[j]) : 0; o.push([P[j][0] + (P[j + 1][0] - P[j][0]) * f, P[j][1] + (P[j + 1][1] - P[j][1]) * f]); } return o; };
  for (let k = 0; k < xs.length; k++) {
    const I1 = xs[k], I2 = xs[(k + 1) % xs.length]; if (fd(nA, I1.a, I2.a) < 1e-9) continue;
    if (!inside(B, ptAt(A, I1.a + fd(nA, I1.a, I2.a) / 2))) continue;   // this stretch of A is not inside B
    // B's stretch between the same two crossings, inside A, with no other crossing on it
    const r1 = bRank[k], r2 = bRank[(k + 1) % xs.length], m = xs.length; let fwd;
    if ((r1 + 1) % m === r2 && inside(A, ptAt(B, I1.b + fd(nB, I1.b, I2.b) / 2))) fwd = true; else if ((r2 + 1) % m === r1 && inside(A, ptAt(B, I2.b + fd(nB, I2.b, I1.b) / 2))) fwd = false; else continue;
    const sa = path(A, I1.a, I2.a, I1.pt, I2.pt), sb = fwd ? path(B, I1.b, I2.b, I1.pt, I2.pt) : path(B, I2.b, I1.b, I2.pt, I1.pt).reverse();
    const K = Math.max(2, Math.min(400, Math.round(Math.max(sa.length, sb.length) * 1.5))), ra = resample(sa, K), rb = resample(sb, K), mid = ra.map((p, i) => [(p[0] + rb[i][0]) / 2, (p[1] + rb[i][1]) / 2]);
    if (ra.every((p, i) => Math.hypot(p[0] - rb[i][0], p[1] - rb[i][1]) < 0.05)) continue;   // the two already run together here
    mid[0] = I1.pt.slice(); mid[K] = I2.pt.slice();
    repA.push({ s: I1.a, e: I2.a, pts: mid });
    if (fwd) repB.push({ s: I1.b, e: I2.b, pts: mid.map(p => p.slice()) }); else repB.push({ s: I2.b, e: I1.b, pts: mid.map(p => p.slice()).reverse() });
  }
  if (!repA.length) return { a: A0, b: B0, n: 0 };
  const apply = (R, reps) => { reps.sort((x, y) => x.s - y.s); const o = [];
    for (let i = 0; i < reps.length; i++) { const r = reps[i], nx = reps[(i + 1) % reps.length]; o.push(...r.pts); const between = path(R, r.e, nx.s, null, null).slice(1, -1); o.push(...between); }
    const out = []; for (const p of o) { const q = out[out.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6) out.push(p); } if (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-6) out.pop(); return out; };
  return { a: apply(A, repA), b: apply(B, repB), n: repA.length };
}
// what drains to a target: { pt: [x, y] } (moved onto the strongest flow line within snap metres), { line: [[x, y] ...] }, or { area: ring } (the ground
// outside the ring that drains into it: external catchments). Returns { parts: [{ ring, area, edge }], pour, area, edge } or { err }
// the rim of the fetched ground: the outermost cells (and those next to a gap in the data) are where the water leaves, so they have no flow direction of their own
// and never join a catchment. A catchment that reaches the rim stops one cell short of it, so a cell next to the rim counts as reaching it – then the contours
// are fetched wider, rather than the catchment being cut off in a straight line along the edge of what was fetched
function rimOf(fl) {
  if (fl.rim) return fl.rim; const { W, H, N, edge } = fl, rim = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (edge[i]) { const x = i % W, y = (i - x) / W; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) rim[yy * W + xx] = 1; } }
  fl.rim = rim; return rim;
}
function catchTo(fl, target, opt) {
  opt = opt || {}; const { W, H, N, cell, x0, y0, acc, nod } = fl, edge = rimOf(fl), tgt = new Uint8Array(N), cellOf = (x, y) => { const gx = Math.round((x - x0) / cell), gy = Math.round((y - y0) / cell); return gx < 0 || gy < 0 || gx >= W || gy >= H ? -1 : gy * W + gx; };
  let pour = null;
  if (target.pt) {
    const c0 = cellOf(target.pt[0], target.pt[1]); if (c0 < 0) return { err: 'point outside' }; if (nod[c0]) return { err: 'no contours here' };
    let pi = c0, bestA = acc[c0]; const px = c0 % W, py = (c0 - px) / W, sr = Math.max(1, Math.round((opt.snap == null ? 3 : opt.snap) / cell));
    for (let dy = -sr; dy <= sr; dy++) for (let dx = -sr; dx <= sr; dx++) { if (dx * dx + dy * dy > sr * sr) continue; const xx = px + dx, yy = py + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (!nod[j] && acc[j] > bestA) { bestA = acc[j]; pi = j; } }
    if (bestA < 1.5 * acc[c0]) pi = c0;   // moved only onto a real flow line (half as much water again as where it was clicked): on an even slope it stays put
    tgt[pi] = 1; pour = [x0 + (pi % W) * cell, y0 + Math.floor(pi / W) * cell];
    const cap = Math.round((opt.cap || 0) / cell); if (cap > 0) { const qx = pi % W, qy = (pi - qx) / W; for (let dy = -cap; dy <= cap; dy++) for (let dx = -cap; dx <= cap; dx++) { if (dx * dx + dy * dy > cap * cap) continue; const xx = qx + dx, yy = qy + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && !nod[yy * W + xx]) tgt[yy * W + xx] = 1; } }   // an inlet takes the water within cap metres of it
  } else if (target.line) {   // every cell the line passes through (no diagonal steps, so the line is one piece)
    const L = target.line; let n = 0;
    for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (cell * 0.3))); let prev = -1;
      for (let j = 0; j <= k; j++) { const c = cellOf(a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k); if (c < 0 || nod[c]) { prev = -1; continue; } if (prev >= 0 && c !== prev && (c % W) !== (prev % W) && Math.floor(c / W) !== Math.floor(prev / W)) tgt[Math.floor(prev / W) * W + (c % W)] = 1; tgt[c] = 1; n++; prev = c; } }
    if (!n) return { err: 'no contours here' };
  } else if (target.area) {
    const RS = Array.isArray(target.area[0][0]) ? target.area : [target.area]; let n = 0;   // one ring, or several (a site of more than one lot)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const gx = x0 + x * cell, gy = y0 + y * cell; let c = false; for (const R of RS) for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > gy) !== (b[1] > gy) && gx < (b[0] - a[0]) * (gy - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } if (c) { tgt[y * W + x] = 1; n++; } }
    if (!n) return { err: 'area outside' };
  }
  // the target takes the water that reaches it, including what would pond against it, so the routing is worked again with it as an outlet
  let RT = opt.noSink ? fl : catchRoute(fl.Z, nod, W, H, cell, tgt);
  // the share of each cell's water that reaches the target, worked upstream in order of rising level
  const share = new Float64Array(N), thr = opt.share || 0.3, inC = new Uint8Array(N), tgt0 = tgt.slice(); let cnt = 0;
  const shareOf = () => { const { r1, r2, p1, order } = RT; share.fill(0); inC.fill(0); cnt = 0;
    for (let k = order.length - 1; k >= 0; k--) { const c = order[k]; if (tgt[c]) { share[c] = 1; if (!target.area || !tgt0[c]) { inC[c] = 1; cnt++; } continue; }
      const a = r1[c] >= 0 ? share[r1[c]] * p1[c] : 0, b = r2[c] >= 0 ? share[r2[c]] * (1 - p1[c]) : 0; share[c] = a + b; if (share[c] >= thr) { inC[c] = 1; cnt++; } } };
  shareOf(); const area0 = cnt * cell * cell;
  // sensitivity: the contours only fix the ground at the contours; between them it could be up to half an interval higher or lower without the contours
  // changing. The routing is run again on several such surfaces (smooth random rises and dips, nothing at the contours, up to half an interval midway
  // between them) and each cell is counted in how many it drains here: the catchment is where it does in most of them, and the range is reported
  let ens = null;
  if (opt.ens > 0 && !opt.noSink && fl.Dn) { const K = opt.ens, votes = new Uint8Array(N), areas = [], iv = fl.iv || 0.25, Dn = fl.Dn, sp = Math.max(4, 12 / cell);
    let sd = opt.seed || 12345; const rnd = () => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x7fffffff; };
    for (const c of [inC]) for (let i = 0; i < N; i++) if (c[i]) votes[i]++;
    areas.push(area0); const keep = { r: RT };
    for (let k = 1; k < K; k++) {   // a smooth field: random values on a coarse lattice (every ~25 m), read between them
      const L = Math.max(3, Math.round(25 / cell)), CW = Math.ceil(W / L) + 2, CH = Math.ceil(H / L) + 2, C = new Float64Array(CW * CH); for (let q = 0; q < C.length; q++) C[q] = rnd() * 2 - 1;
      const Zk = new Float64Array(N); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, gx = x / L, gy = y / L, ix = Math.floor(gx), iy = Math.floor(gy), tx = gx - ix, ty = gy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const v = (C[iy * CW + ix] * (1 - sx) + C[iy * CW + ix + 1] * sx) * (1 - sy) + (C[(iy + 1) * CW + ix] * (1 - sx) + C[(iy + 1) * CW + ix + 1] * sx) * sy; Zk[i] = fl.Z[i] + v * iv * 0.5 * Math.min(1, Dn[i] / sp); }
      RT = catchRoute(Zk, nod, W, H, cell, tgt); shareOf(); areas.push(cnt * cell * cell); for (let i = 0; i < N; i++) if (inC[i]) votes[i]++; }
    let firm = 0, base = 0; RT = keep.r; shareOf(); for (let i = 0; i < N; i++) if (inC[i]) { base++; if (votes[i] === K) firm++; }   // the result is the one on the surface as grown; the runs give its range
    let any = 0; for (let i = 0; i < N; i++) if (votes[i]) any++;
    ens = { K, min: Math.min(...areas), max: Math.max(...areas), firm: base ? firm / base : 1, any: any * cell * cell }; }
  const pitsIn = 0;
  // a catchment to a point is one piece: a piece cut off from the rest (its water reaches the point along a line too thin to count) is joined to it along that line
  if (target.pt && RT.r1) { const seen = new Uint8Array(N), main = new Uint8Array(N), st = []; for (let i = 0; i < N; i++) if (tgt[i] && inC[i]) { main[i] = 1; st.push(i); }
    while (st.length) { const c = st.pop(), x = c % W; for (const j of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, c - W, c + W, x > 0 ? c - W - 1 : -1, x < W - 1 ? c - W + 1 : -1, x > 0 ? c + W - 1 : -1, x < W - 1 ? c + W + 1 : -1]) if (j >= 0 && j < N && inC[j] && !main[j]) { main[j] = 1; st.push(j); } }
    for (let i = 0; i < N; i++) { if (!inC[i] || main[i] || seen[i]) continue; let c = i; for (let g = 0; g < N && c >= 0 && !main[c]; g++) { seen[c] = 1; if (!inC[c]) { inC[c] = 1; cnt++; } const n1 = RT.r1[c], n2 = RT.r2[c]; c = n1 >= 0 && (n2 < 0 || share[n1] >= share[n2]) ? n1 : n2; } } }
  // cells that touch only corner to corner are joined (the one of the two cells between them that drains here more), so a catchment is not drawn in pieces
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const a = y * W + x, b = a + 1, c = a + W, d = c + 1;
    if (inC[a] && inC[d] && !inC[b] && !inC[c]) { const k = share[b] >= share[c] ? b : c; inC[k] = 1; cnt++; } else if (inC[b] && inC[c] && !inC[a] && !inC[d]) { const k = share[a] >= share[d] ? a : d; inC[k] = 1; cnt++; } }
  // outlines: each separate piece (4-connected), its outer loop of cell sides, simplified and smoothed
  const lab = new Int32Array(N), comps = [];
  const label = () => { lab.fill(-1); comps.length = 0;
    for (let i = 0; i < N; i++) if (inC[i] && lab[i] < 0) { const st = [i], cells = []; lab[i] = comps.length; let e2 = false;
      while (st.length) { const c = st.pop(); cells.push(c); if (edge[c]) e2 = true; const x = c % W; for (const j of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, c - W, c + W]) if (j >= 0 && j < N && inC[j] && lab[j] < 0) { lab[j] = comps.length; st.push(j); } }
      comps.push({ cells, edge: e2 }); } };
  label();
  if (target.area) {   // a piece that rings the whole site (the site in a hollow) is cut once, straight down from the site, so its outline does not cover the site
    let t0 = -1; for (let i = 0; i < N; i++) if (tgt[i]) { t0 = i; break; }
    let cut = false;
    for (let ci = 0; ci < comps.length && t0 >= 0; ci++) { if (comps[ci].cells.length < 8) continue;
      const seen = new Uint8Array(N), st = []; for (let x = 0; x < W; x++) for (const y of [0, H - 1]) { const i = y * W + x; if (lab[i] !== ci && !seen[i]) { seen[i] = 1; st.push(i); } } for (let y = 0; y < H; y++) for (const x of [0, W - 1]) { const i = y * W + x; if (lab[i] !== ci && !seen[i]) { seen[i] = 1; st.push(i); } }
      while (st.length) { const c = st.pop(), x = c % W; for (const j of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, c - W, c + W]) if (j >= 0 && j < N && !seen[j] && lab[j] !== ci) { seen[j] = 1; st.push(j); } }
      if (seen[t0]) continue;
      for (let c = t0 - W; c >= 0; c -= W) if (lab[c] === ci) inC[c] = 0; cut = true; }
    if (cut) label();
  }
  const minCells = Math.max(2, Math.round((opt.minArea || 0) / (cell * cell)));
  const dp = (pts, tol) => { const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const s2 = [[0, pts.length - 1]]; while (s2.length) { const [a, b] = s2.pop(); let dm = 0, im = -1; const dx = pts[b][0] - pts[a][0], dy = pts[b][1] - pts[a][1], L = Math.hypot(dx, dy);
      for (let i = a + 1; i < b; i++) { const d = L < 1e-6 ? Math.hypot(pts[i][0] - pts[a][0], pts[i][1] - pts[a][1]) : Math.abs(dy * (pts[i][0] - pts[a][0]) - dx * (pts[i][1] - pts[a][1])) / L; if (d > dm) { dm = d; im = i; } } if (dm > tol && im > 0) { keep[im] = 1; s2.push([a, im], [im, b]); } } return pts.filter((_, i) => keep[i]); };
  const parts = [];
  comps.forEach((cp, ci) => {
    if (cp.cells.length < minCells) return;
    const key = (x, y) => y * (W + 1) + x, out = new Map(), add = (ax, ay, bx, by) => { const k = key(ax, ay); let a = out.get(k); if (!a) out.set(k, a = []); a.push(key(bx, by)); };
    for (const i of cp.cells) { const x = i % W, y = (i - x) / W, my = j => j >= 0 && j < N && lab[j] === ci;
      if (y === 0 || !my(i - W)) add(x, y, x + 1, y); if (x === W - 1 || !my(i + 1)) add(x + 1, y, x + 1, y + 1); if (y === H - 1 || !my(i + W)) add(x + 1, y + 1, x, y + 1); if (x === 0 || !my(i - 1)) add(x, y + 1, x, y); }
    let best = [];
    while (out.size) { const k0 = out.keys().next().value, loop = []; let k = k0; for (let g = 0; g < 4 * N && out.has(k); g++) { const a = out.get(k), nk2 = a.pop(); if (!a.length) out.delete(k); loop.push(k); k = nk2; if (k === k0) break; } if (loop.length > best.length) best = loop; }
    let ring = best.map(k => { const x = k % (W + 1), y = (k - x) / (W + 1); return [x0 + (x - 0.5) * cell, y0 + (y - 0.5) * cell]; });
    if (ring.length < 4) return;
    ring = dp(ring.concat([ring[0]]), cell * 0.7); ring.pop();
    for (let r = 0; r < 2 && ring.length >= 4; r++) { const o = []; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; o.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]); } ring = o; }
    ring = dp(ring.concat([ring[0]]), cell * 0.2); ring.pop();
    if (ring.length >= 3) parts.push({ ring, area: cp.cells.length * cell * cell, edge: cp.edge });
  });
  parts.sort((a, b) => b.area - a.area);
  if (!parts.length) return { err: 'too small', pour };
  return { parts, pour, area: parts.reduce((s, p) => s + p.area, 0), edge: parts.some(p => p.edge), cell, pitsIn, area0, ens, mask: inC, tmask: tgt, rt: RT };
}
// the longest flow path to the target (for the time of concentration): each cell's distance along its flow line to the target, worked from the target up
// (the routing goes to lower and lower ground, so the cell a cell drains to is done before it), then the line from the cell furthest along it, down to the target.
// Returns { pts: [[x, y] ...] (top to the target), L (m) } or null
function catchPath(fl, res) {
  const M = res && res.mask, T = res && res.tmask, R = res && res.rt; if (!M || !T || !R || !R.r1 || !R.order) return null;
  const { W, N, cell, x0, y0 } = fl, dist = new Float64Array(N).fill(-1), nxt = new Int32Array(N).fill(-1), ord = R.order;
  const step = (a, b) => Math.hypot((a % W) - (b % W), Math.floor(a / W) - Math.floor(b / W)) * cell;
  for (let k = ord.length - 1; k >= 0; k--) { const c = ord[k]; if (T[c]) { dist[c] = 0; continue; } if (!M[c]) continue;
    const a = R.r1[c], b = R.r2[c]; let n = b >= 0 && R.p1[c] < 0.5 ? b : a; if (n < 0 || dist[n] < 0) { const o = n === a ? b : a; if (o >= 0 && dist[o] >= 0) n = o; else continue; }
    dist[c] = dist[n] + step(c, n); nxt[c] = n; }
  let top = -1; for (let i = 0; i < N; i++) if (M[i] && dist[i] > (top < 0 ? 0 : dist[top])) top = i; if (top < 0) return null;
  const pts = []; let last = top; for (let c = top, g = 0; c >= 0 && g < N; c = T[c] ? -1 : nxt[c], g++) { pts.push([x0 + (c % W) * cell, y0 + Math.floor(c / W) * cell]); last = c; }
  if (res.pour) pts.push(res.pour.slice());
  // smoothed a little (the grid's steps), then thinned to points about 2 cells apart
  const sm = pts.map((p, i) => i === 0 || i === pts.length - 1 ? p : [(pts[i - 1][0] + 2 * p[0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * p[1] + pts[i + 1][1]) / 4]), out = [sm[0]];
  for (let i = 1; i < sm.length - 1; i++) { const q = out[out.length - 1]; if (Math.hypot(sm[i][0] - q[0], sm[i][1] - q[1]) >= 2 * cell) out.push(sm[i]); } if (sm.length > 1) out.push(sm[sm.length - 1]);
  let L = 0; for (let i = 1; i < out.length; i++) L += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]);
  const Z = fl.Z, zz = i => Z && isFinite(Z[i]) ? +Z[i] : null;   // the levels at its two ends, on the surface it was traced on (it reaches past the plan's own contours)
  return { pts: out.map(p => [+p[0].toFixed(2), +p[1].toFixed(2)]), L: Math.max(L, dist[top]), zTop: zz(top), zEnd: zz(last) };
}
// the outline(s) of a set of grid cells (inC = 1): each 4-connected piece, its outer loop of cell sides, simplified and smoothed
function catchOutline(fl, inC, opt) {
  opt = opt || {}; const { W, H, N, cell, x0, y0 } = fl, edge = rimOf(fl);
  // outlines: each separate piece (4-connected), its outer loop of cell sides, simplified and smoothed
  const lab = new Int32Array(N), comps = [];
  const label = () => { lab.fill(-1); comps.length = 0;
    for (let i = 0; i < N; i++) if (inC[i] && lab[i] < 0) { const st = [i], cells = []; lab[i] = comps.length; let e2 = false;
      while (st.length) { const c = st.pop(); cells.push(c); if (edge[c]) e2 = true; const x = c % W; for (const j of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, c - W, c + W]) if (j >= 0 && j < N && inC[j] && lab[j] < 0) { lab[j] = comps.length; st.push(j); } }
      comps.push({ cells, edge: e2 }); } };
  label();
  const minCells = Math.max(2, Math.round((opt.minArea || 0) / (cell * cell)));
  const dp = (pts, tol) => { const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const s2 = [[0, pts.length - 1]]; while (s2.length) { const [a, b] = s2.pop(); let dm = 0, im = -1; const dx = pts[b][0] - pts[a][0], dy = pts[b][1] - pts[a][1], L = Math.hypot(dx, dy);
      for (let i = a + 1; i < b; i++) { const d = L < 1e-6 ? Math.hypot(pts[i][0] - pts[a][0], pts[i][1] - pts[a][1]) : Math.abs(dy * (pts[i][0] - pts[a][0]) - dx * (pts[i][1] - pts[a][1])) / L; if (d > dm) { dm = d; im = i; } } if (dm > tol && im > 0) { keep[im] = 1; s2.push([a, im], [im, b]); } } return pts.filter((_, i) => keep[i]); };
  const parts = [];
  comps.forEach((cp, ci) => {
    if (cp.cells.length < minCells) return;
    const key = (x, y) => y * (W + 1) + x, out = new Map(), add = (ax, ay, bx, by) => { const k = key(ax, ay); let a = out.get(k); if (!a) out.set(k, a = []); a.push(key(bx, by)); };
    for (const i of cp.cells) { const x = i % W, y = (i - x) / W, my = j => j >= 0 && j < N && lab[j] === ci;
      if (y === 0 || !my(i - W)) add(x, y, x + 1, y); if (x === W - 1 || !my(i + 1)) add(x + 1, y, x + 1, y + 1); if (y === H - 1 || !my(i + W)) add(x + 1, y + 1, x, y + 1); if (x === 0 || !my(i - 1)) add(x, y + 1, x, y); }
    let best = [];
    while (out.size) { const k0 = out.keys().next().value, loop = []; let k = k0; for (let g = 0; g < 4 * N && out.has(k); g++) { const a = out.get(k), nk2 = a.pop(); if (!a.length) out.delete(k); loop.push(k); k = nk2; if (k === k0) break; } if (loop.length > best.length) best = loop; }
    let ring = best.map(k => { const x = k % (W + 1), y = (k - x) / (W + 1); return [x0 + (x - 0.5) * cell, y0 + (y - 0.5) * cell]; });
    if (ring.length < 4) return;
    ring = dp(ring.concat([ring[0]]), cell * 0.7); ring.pop();
    for (let r = 0; r < 2 && ring.length >= 4; r++) { const o = []; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; o.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]); } ring = o; }
    ring = dp(ring.concat([ring[0]]), cell * 0.2); ring.pop();
    if (ring.length >= 3) parts.push({ ring, area: cp.cells.length * cell * cell, edge: cp.edge });
  });
  parts.sort((a, b) => b.area - a.area);
  return parts;
}
// what drains to each of several points (the inlet pits of a network), with no overlaps: every cell goes to the first point its water reaches.
// pts: [[x, y] ...]; returns [{ i (the point), parts, area, edge, pour }] for the points that something drains to
function catchToMany(fl, pts, opt) {
  opt = opt || {}; const { W, H, N, cell, x0, y0, acc, nod } = fl, tgt = new Uint8Array(N), id = new Int32Array(N).fill(-1), pours = [];
  const sr = Math.max(1, Math.round((opt.snap == null ? 3 : opt.snap) / cell));
  pts.forEach((p, k) => { const gx = Math.round((p[0] - x0) / cell), gy = Math.round((p[1] - y0) / cell); if (gx < 0 || gy < 0 || gx >= W || gy >= H) { pours.push(null); return; }
    let pi = gy * W + gx, best = nod[pi] ? -1 : acc[pi];
    for (let dy = -sr; dy <= sr; dy++) for (let dx = -sr; dx <= sr; dx++) { if (dx * dx + dy * dy > sr * sr) continue; const xx = gx + dx, yy = gy + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (!nod[j] && acc[j] > best && id[j] < 0) { best = acc[j]; pi = j; } }
    if (best < 0) { pours.push(null); return; } tgt[pi] = 1; id[pi] = k; pours.push([x0 + (pi % W) * cell, y0 + Math.floor(pi / W) * cell]); });
  const { r1, r2, p1, order } = catchRoute(fl.Z, nod, W, H, cell, tgt), lab = new Int32Array(N).fill(-1);
  { const best = new Float32Array(N), sh = new Float32Array(N), thr = opt.share || 0.3;   // each cell goes to the point that gets the largest share of its water (at least thr)
    pts.forEach((p, k) => { if (!pours[k]) return; sh.fill(0);
      for (let q = order.length - 1; q >= 0; q--) { const c = order[q]; if (tgt[c]) { sh[c] = id[c] === k ? 1 : 0; if (id[c] === k) { lab[c] = k; best[c] = 2; } continue; } const v = (r1[c] >= 0 ? sh[r1[c]] * p1[c] : 0) + (r2[c] >= 0 ? sh[r2[c]] * (1 - p1[c]) : 0); sh[c] = v; if (v >= thr && v > best[c]) { best[c] = v; lab[c] = k; } } }); }
  const out = [];
  pts.forEach((p, k) => { if (!pours[k]) return; const inC = new Uint8Array(N); let n = 0; for (let c = 0; c < N; c++) if (lab[c] === k) { inC[c] = 1; n++; } if (!n) return;
    const parts = catchOutline(fl, inC, { minArea: opt.minArea || 0 }); if (!parts.length) return; out.push({ i: k, parts, area: parts.reduce((s2, q) => s2 + q.area, 0), edge: parts.some(q => q.edge), pour: pours[k] }); });
  return out;
}
function pointCatchment(feats, pour, box, opt) {   // (the point version, as one call)
  const fl = catchFlow(feats, box, opt); if (fl.err) return fl; const r = catchTo(fl, { pt: pour }, opt); if (r.err) return r;
  return { ring: r.parts[0].ring, area: r.parts[0].area, edge: r.parts[0].edge, pour: r.pour, cell: r.cell };
}
const STD_N = [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 600, 750, 1000, 1250, 1500, 2000, 2500, 3000, 5000];   // standard drawing scales (1:N)
function ovRegister(doc, model, opt) {
  opt = opt || {};
  const outer = ((subjOut(model).outer) || []).filter(r => r.length >= 3).map(ovClean).sort((a, b) => Math.abs(ovAreaS(b)) - Math.abs(ovAreaS(a)));
  if (!outer.length || !doc.prims || !doc.prims.length) return null;
  const Q = outer[0], aQ = Math.abs(ovAreaS(Q)), cQ = ovCentroid(Q), sz = Math.sqrt(aQ), R = Math.max(40, 2.2 * sz), t0 = Date.now();
  let qd = 0; for (const p of Q) qd = Math.max(qd, Math.hypot(p[0] - cQ[0], p[1] - cQ[1]));
  // ground: the subject boundary, the lots round it and the road edges (within R of the site)
  const near = r => r.some(p => Math.hypot(p[0] - cQ[0], p[1] - cQ[1]) < R);
  const subjIds = model.subject && model.subject.ids, nb = [];
  for (const f of model.lots || []) { const at = f.attributes || {}; if (subjIds && subjIds.has && at.lotplan && subjIds.has(at.lotplan)) continue; for (const r of (f.geometry && f.geometry.rings) || []) if (r.length >= 3 && near(r)) nb.push({ ring: ovClean(r), at }); }
  const roadR = []; for (const f of model.roads || []) for (const r of (f.geometry && f.geometry.rings) || []) if (r.length >= 3 && near(r)) roadR.push(ovClean(r));
  const ringSegs = r => r.map((p, i) => [p, r[(i + 1) % r.length]]);
  const gSegs = [].concat(ringSegs(Q), ...nb.map(n => ringSegs(n.ring)), ...roadR.map(ringSegs)), gc = 0.2, gW = Math.ceil(2 * R / gc), gx0 = cQ[0] - R, gy0 = cQ[1] - R;
  const GD = ovDistRaster(gSegs, gx0, gy0, gc, gW, gW);
  const sampleRing = (r, st) => { const out = []; for (const [a, b] of ringSegs(r)) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / st)); for (let j = 0; j < k; j++) out.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]); } return out; };
  const sQ = sampleRing(Q, Math.max(0.25, (Q.reduce((s, p, i) => s + Math.hypot(p[0] - Q[(i + 1) % Q.length][0], p[1] - Q[(i + 1) % Q.length][1]), 0)) / 300));
  let sN = []; for (const n of nb) sN = sN.concat(sampleRing(n.ring, 1).filter(p => Math.hypot(p[0] - cQ[0], p[1] - cQ[1]) < qd * 1.8)); if (sN.length > 500) sN = sN.filter((_, i) => i % Math.ceil(sN.length / 500) === 0);
  // drawing: its lines (no hatching, text, sheet border), as polylines with a weight
  const bb = doc.raster ? [0, 0, doc.raster.w, doc.raster.h] : doc.bbox, diag = Math.hypot(bb[2] - bb[0], bb[3] - bb[1]) || 1, whole = (bb[2] - bb[0]) * (bb[3] - bb[1]);
  const lines = [];
  for (const p of doc.prims) {
    if (p.k !== 'p' || p.hatch || p.vtxt || p.ct || p.P.length < 2) continue;
    if (p.c && p.P.length <= 5) { let x0 = 1e300, y0 = 1e300, x1 = -1e300, y1 = -1e300; for (const q of p.P) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } if ((x1 - x0) * (y1 - y0) > 0.95 * whole && doc.prims.length > 20) continue; }   // the sheet border
    lines.push({ P: p.P, c: !!p.c, w: Math.max(0.1, p.wt || p.w || 0.25) });
  }
  if (!lines.length) return null;
  const dc = diag / 1400, dW = Math.ceil((bb[2] - bb[0]) / dc) + 3, dH = Math.ceil((bb[3] - bb[1]) / dc) + 3, dx0 = bb[0] - dc, dy0 = bb[1] - dc, dSegs = [];
  for (const l of lines) { const P = l.P; for (let i = 0; i < P.length - 1; i++) dSegs.push([P[i], P[i + 1]]); if (l.c && P.length > 2) dSegs.push([P[P.length - 1], P[0]]); }
  if (dW * dH > 4e6) return null;
  let DD, dPts = [];
  if (doc.ink && doc.ink.bits) {   // a picture: every inked pixel counts as line (faint and thin lines included), not only the lines traced from it
    const I = doc.ink, segPx = []; for (let y = 0; y < I.H; y++) for (let x = 0; x < I.W; x++) if (I.bits[y * I.W + x]) segPx.push([(x + 0.5) / I.a, (I.H - y - 0.5) / I.a]);
    DD = ovDistRaster(segPx.map(p => [p, p]), dx0, dy0, dc, dW, dH); const st = Math.max(1, Math.floor(segPx.length / 6000)); for (let i = 0; i < segPx.length; i += st) dPts.push(segPx[i]);
  } else DD = ovDistRaster(dSegs, dx0, dy0, dc, dW, dH);
  if (!dPts.length) { let tot = 0; for (const [a, b] of dSegs) tot += Math.hypot(b[0] - a[0], b[1] - a[1]); const st = tot / 5000 || 1; for (const [a, b] of dSegs) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.floor(L / st); for (let j = 0; j <= k; j++) dPts.push([a[0] + (b[0] - a[0]) * (k ? j / k : 0), a[1] + (b[1] - a[1]) * (k ? j / k : 0)]); } }
  // corners of the drawing: on its polylines, where loose lines meet, and where two lines would meet across a small gap
  const minE = diag * 0.004; let dCor = ovCornersOf(lines, minE);
  { const long = dSegs.map(([a, b]) => ({ a, b, L: Math.hypot(b[0] - a[0], b[1] - a[1]) })).filter(s => s.L >= diag * 0.01).sort((u, v) => v.L - u.L).slice(0, 500), gap = diag * 0.025, cell = gap, H = new Map();
    const key = (x, y) => Math.floor(x / cell) + ',' + Math.floor(y / cell);
    long.forEach((s, i) => { for (const e of [s.a, s.b]) { const k = key(e[0], e[1]); let a = H.get(k); if (!a) H.set(k, a = []); a.push(i); } });
    const seen = new Set();
    long.forEach((s, i) => { for (const e of [s.a, s.b]) { const cx = Math.floor(e[0] / cell), cy = Math.floor(e[1] / cell); for (let ax = -1; ax <= 1; ax++) for (let ay = -1; ay <= 1; ay++) for (const j of H.get((cx + ax) + ',' + (cy + ay)) || []) {
      if (j <= i || seen.has(i + '|' + j)) continue; seen.add(i + '|' + j); const t = long[j], u = [s.b[0] - s.a[0], s.b[1] - s.a[1]], v = [t.b[0] - t.a[0], t.b[1] - t.a[1]], den = u[0] * v[1] - u[1] * v[0];
      if (Math.abs(den) < Math.sin(25 * Math.PI / 180) * s.L * t.L) continue; const k1 = ((t.a[0] - s.a[0]) * v[1] - (t.a[1] - s.a[1]) * v[0]) / den, k2 = ((t.a[0] - s.a[0]) * u[1] - (t.a[1] - s.a[1]) * u[0]) / den;
      const X = [s.a[0] + u[0] * k1, s.a[1] + u[1] * k1]; if (k1 < -0.12 || k1 > 1.12 || k2 < -0.12 || k2 > 1.12) continue;   // they meet at (or close to) their ends
      const near1 = k1 < 0.5 ? s.b : s.a, near2 = k2 < 0.5 ? t.b : t.a, l1 = Math.hypot(near1[0] - X[0], near1[1] - X[1]), l2 = Math.hypot(near2[0] - X[0], near2[1] - X[1]); if (l1 < minE || l2 < minE) continue;
      if (Math.min(k1, 1 - k1) > 0.12 && Math.min(k2, 1 - k2) > 0.12) continue;   // a crossing in the middle of both lines is not a corner
      dCor.push({ p: X, d: [[(near1[0] - X[0]) / l1, (near1[1] - X[1]) / l1], [(near2[0] - X[0]) / l2, (near2[1] - X[1]) / l2]], w: Math.min(l1, l2) * 0.8 });
    } } });
  }
  { const seen = new Map(), cell = diag * 0.002; dCor.sort((a, b) => b.w - a.w); dCor = dCor.filter(c => { const k = Math.round(c.p[0] / cell) + ',' + Math.round(c.p[1] / cell); if (seen.has(k)) return false; seen.set(k, 1); return true; }).slice(0, 260); }
  const cGrid = new Map(), ccell = diag * 0.01; dCor.forEach((c, i) => { const k = Math.floor(c.p[0] / ccell) + ',' + Math.floor(c.p[1] / ccell); let a = cGrid.get(k); if (!a) cGrid.set(k, a = []); a.push(i); });
  const nearCorner = (x, y, tol) => { const r = Math.ceil(tol / ccell), cx = Math.floor(x / ccell), cy = Math.floor(y / ccell); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (const i of cGrid.get((cx + a) + ',' + (cy + b)) || []) if (Math.hypot(dCor[i].p[0] - x, dCor[i].p[1] - y) <= tol) return true; return false; };
  // site corners
  const qCor = ovCornersOf([{ P: Q, c: true, w: 1 }], 0.3);
  if (qCor.length < 2 || dCor.length < 2) return null;
  // scale limits: the site is between 3 % and 120 % of the drawing; a PDF or DXF with a known scale is held close to it
  const sMin = (2 * qd) / (1.2 * diag), sMax = (2 * qd) / (0.03 * diag), hint = (opt.scales || []).filter(s => s >= sMin * 0.5 && s <= sMax * 2);
  const angOK = (a, b) => { let d = Math.abs(a - b) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; return d < 0.21; };
  const rel = (c, ang) => c.d.map(d => Math.atan2(d[1], d[0]) - ang);
  // lot numbers written on the drawing: the site's own number should land inside the site, a neighbour's inside that lot
  const lotNo = lp => { const m = /^(\d+)/.exec(String(lp || '')); return m ? String(+m[1]) : null; }, myLot = lotNo(model.subject && model.subject.lotplan), labels = [];
  for (const p of doc.prims) if (p.k === 't' && p.s) { const m = /\bLOT\s*0*(\d+)\b/i.exec(p.s); if (m) labels.push({ x: p.x, y: p.y, n: m[1] }); }
  const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const lotCue = T => { let v = 0; for (const lb of labels) { const g = ovToGround(T, lb.x, lb.y); if (lb.n === myLot) v += inRing(g[0], g[1], Q) ? 1 : -0.5; else { const nn = nb.find(n => lotNo(n.at.lotplan || n.at.lot) === lb.n); if (nn) v += inRing(g[0], g[1], nn.ring) ? 0.5 : -0.25; } } return Math.max(-1, Math.min(1.5, v)); };
  // ---- score: how much of the site boundary (and of the lots next to it) has a drawing line on it, and how many drawing lines near the site lie on ground lines
  const score = (T, fine, tol0) => {
    const tol = tol0 || 0.45, c = Math.cos(T.r) / T.s, sn = Math.sin(T.r) / T.s; let a = 0, b = 0, e = 0, ne = 0;
    for (const q of sQ) { const dx = q[0] - T.tx, dy = q[1] - T.ty, d = DD.at(c * dx + sn * dy, -sn * dx + c * dy) * T.s; a += d < tol ? 1 : fine ? Math.exp(-Math.pow(d / tol, 2) * 0.7) * 0.6 : 0; }
    for (const q of sN) { const dx = q[0] - T.tx, dy = q[1] - T.ty, d = DD.at(c * dx + sn * dy, -sn * dx + c * dy) * T.s; b += d < tol * 1.5 ? 1 : 0; }
    const C = Math.cos(T.r) * T.s, S = Math.sin(T.r) * T.s, step = Math.max(1, Math.floor(dPts.length / (fine ? 2500 : 900)));
    for (let i = 0; i < dPts.length; i += step) { const p = dPts[i], gx = T.tx + C * p[0] - S * p[1], gy = T.ty + S * p[0] + C * p[1]; if (Math.abs(gx - cQ[0]) > qd * 1.6 || Math.abs(gy - cQ[1]) > qd * 1.6) continue; ne++; if (GD.at(gx, gy) < tol * 1.5) e++; }
    const covS = a / sQ.length, covN = sN.length ? b / sN.length : 0, prec = ne > 20 ? e / ne : 0;
    const lc = labels.length ? lotCue(T) : 0, fr = (2 * qd / T.s) / diag, sizeP = doc.type === 'img' ? 0.07 * Math.exp(-Math.pow(Math.log(fr / 0.4), 2) / (2 * 0.6 * 0.6)) : doc.type === 'pdf' && !hint.length ? 0.05 * Math.exp(-Math.pow(STD_N.reduce((b, n) => Math.min(b, Math.abs(Math.log(T.s / 0.352778e-3 / n))), 9) / 0.03, 2)) : 0;   // (no known scale: a site filling a fair part of the sheet is likelier)
    return { v: 0.62 * covS + 0.23 * covN + 0.15 * prec + 0.05 * lc + sizeP, covS, covN, prec, lc, sizeP };
  };
  // ---- hypotheses: a pair of site corners on a pair of drawing corners whose sides point the same way
  const hyps = [], seeds = (opt.seeds || []).map(T => ({ T, n: 99 }));
  for (let i = 0; i < qCor.length; i++) for (let j = 0; j < qCor.length; j++) {
    if (i === j) continue; const A = qCor[i], B = qCor[j], vq = [B.p[0] - A.p[0], B.p[1] - A.p[1]], Lq = Math.hypot(vq[0], vq[1]); if (Lq < 0.15 * qd) continue;
    const aq = Math.atan2(vq[1], vq[0]), rA = rel(A, aq), rB = rel(B, aq);
    for (let k = 0; k < dCor.length; k++) { const C0 = dCor[k];
      for (let l = 0; l < dCor.length; l++) { if (k === l) continue; const C1 = dCor[l], vd = [C1.p[0] - C0.p[0], C1.p[1] - C0.p[1]], Ld = Math.hypot(vd[0], vd[1]); if (Ld < 1e-9) continue;
        const s = Lq / Ld; if (s < sMin || s > sMax) continue; if (hint.length && !hint.some(h => Math.abs(Math.log(s / h)) < 0.06)) continue;
        const ad = Math.atan2(vd[1], vd[0]), r0 = rel(C0, ad), r1 = rel(C1, ad);
        const okA = (angOK(r0[0], rA[0]) && angOK(r0[1], rA[1])) || (angOK(r0[0], rA[1]) && angOK(r0[1], rA[0])); if (!okA) continue;
        const okB = (angOK(r1[0], rB[0]) && angOK(r1[1], rB[1])) || (angOK(r1[0], rB[1]) && angOK(r1[1], rB[0])); if (!okB) continue;
        const T = ovFrom2(C0.p, C1.p, A.p, B.p); if (!T) continue;
        let n = 2; const tolL = 0.6 / T.s; for (let m = 0; m < qCor.length; m++) { if (m === i || m === j) continue; const L = ovToLocal(T, qCor[m].p[0], qCor[m].p[1]); if (nearCorner(L[0], L[1], tolL)) n++; }
        hyps.push({ T, n });
        if (hyps.length > 60000) break;
      }
      if (Date.now() - t0 > 4000) break;
    }
  }
  // a long drawing line laid on a side of the site (both ways round): for drawings where few corners survive (a boundary drawn in pieces, a faint picture)
  { const sides = Q.map((p, i) => [p, Q[(i + 1) % Q.length]]).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.2 * qd);
    const segL = dSegs.map(([a, b]) => ({ a, b, L: Math.hypot(b[0] - a[0], b[1] - a[1]) })).filter(sg => sg.L > diag * 0.01).sort((u, v) => v.L - u.L).slice(0, 90);
    for (const [ga, gb] of sides) for (const sg of segL) for (const [la, lb] of [[sg.a, sg.b], [sg.b, sg.a]]) for (const f of [1, 0.93, 0.85, 0.75]) {   // the drawn line may stop short of the corners: middles together, the side a little longer than the line
      const gm = [(ga[0] + gb[0]) / 2, (ga[1] + gb[1]) / 2], ex = [(gb[0] - ga[0]) * f / 2, (gb[1] - ga[1]) * f / 2];
      const T = ovFrom2(la, lb, [gm[0] - ex[0], gm[1] - ex[1]], [gm[0] + ex[0], gm[1] + ex[1]]); if (!T || T.s < sMin || T.s > sMax) continue; if (hint.length && !hint.some(h => Math.abs(Math.log(T.s / h)) < 0.15)) continue; hyps.push({ T, n: 1 }); }
  }
  const need = Math.min(qCor.length, 3);
  let pool = hyps.filter(h => h.n >= need); pool.sort((a, b) => b.n - a.n); pool = pool.slice(0, 400).concat(hyps.filter(h => h.n === 1).slice(0, 3000), seeds);
  if (!pool.length) return null;
  for (const h of pool) h.sc = score(h.T, false, 1.2); if (opt.dbg) { opt.dbg.hyps = hyps; opt.dbg.pool = pool; opt.dbg.dCor = dCor; opt.dbg.qCor = qCor; opt.dbg.score = score; opt.dbg.nSeg = dSegs.length; }   // first a loose look (a hypothesis from a line with gaps at its ends is a little out), then the close one
  pool.sort((a, b) => b.sc.v - a.sc.v);
  // polish the best few: small moves that raise the score
  const polish = T0 => {
    let T = Object.assign({}, T0);
    for (const tl of [1.2, 0.7, 0.45]) {
    let cur = score(T, true, tl).v, st = tl > 1 ? [1, 1, 0.03, 0.02] : [0.3, 0.3, 0.004, 0.004];
    for (let it = 0; it < 40 && st[0] > 0.01; it++) {
      let moved = false;
      for (let k = 0; k < 4; k++) for (const sg of [1, -1]) {
        const U = Object.assign({}, T);
        if (k === 0) U.tx += sg * st[0]; else if (k === 1) U.ty += sg * st[1];
        else { const ctr = ovToLocal(T, cQ[0], cQ[1]); if (k === 2) U.s *= 1 + sg * st[2]; else U.r += sg * st[3]; const g = ovToGround(U, ctr[0], ctr[1]); U.tx += cQ[0] - g[0]; U.ty += cQ[1] - g[1]; }
        const v = score(U, true, tl).v; if (v > cur + 1e-5) { cur = v; T = U; moved = true; }
      }
      if (!moved) st = st.map(v => v / 2);
    }
    }
    return { T, sc: score(T, true) };
  };
  const top = []; for (const h of pool) { if (top.length >= 16 || Date.now() - t0 > 6000) break; if (top.every(t => Math.hypot(t.T.tx - h.T.tx, t.T.ty - h.T.ty) > 1 || Math.abs(ovAng(t.T.r - h.T.r)) > 0.05)) top.push(h); }
  const fin = top.map(h => polish(h.T)).sort((a, b) => b.sc.v - a.sc.v);
  return { T: fin[0].T, sc: fin[0].sc, alts: fin, score, ms: Date.now() - t0 };
}
// neighbouring lot and road edges, and street names, as clues for placing the proposed plan
function ovFeatures(doc, model, cQ, sz) {
  const R = Math.max(45, 2.6 * sz), cell = 2, grid = new Map(); let nPts = 0;
  const addLine = r => { for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(L / 0.6)); for (let j = 0; j <= k; j++) { const x = a[0] + (b[0] - a[0]) * j / k, y = a[1] + (b[1] - a[1]) * j / k; if (Math.hypot(x - cQ[0], y - cQ[1]) > R * 1.4) continue; const key = Math.floor(x / cell) + ',' + Math.floor(y / cell); let g = grid.get(key); if (!g) grid.set(key, g = []); g.push([x, y]); nPts++; } } };
  const subjIds = model.subject && model.subject.ids;
  for (const f of model.lots || []) { const at = f.attributes || {}; if (subjIds && subjIds.has && at.lotplan && subjIds.has(at.lotplan)) continue; for (const r of (f.geometry && f.geometry.rings) || []) addLine(r); }
  for (const f of model.roads || []) for (const r of (f.geometry && f.geometry.rings) || []) addLine(r);
  const dpts = []; let tot = 0; const segs = doc.prims.filter(p => p.k === 'p' && !p.hatch && p.P.length >= 2);
  for (const p of segs) tot += ovPlen(p.P); const step = tot / 1800 || 1;
  for (const p of segs) { let carry = 0; for (let i = 0; i < p.P.length - 1; i++) { const a = p.P[i], b = p.P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let t = carry; for (; t < L; t += step) dpts.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]); carry = t - L; } }
  // street names written on the drawing
  const names = [], paths = []; for (const f of model.streets || []) { const at = f.attributes || {}, nm = String(at.road_name || '').trim().toUpperCase(); if (nm.length >= 3) { names.push(nm); paths.push((f.geometry && f.geometry.paths) || []); } }
  const labels = []; if (names.length) for (const p of doc.prims) if (p.k === 't' && p.s) { const u = String(p.s).toUpperCase(); names.forEach((nm, i) => { if (u.includes(nm) && paths[i].length) labels.push({ x: p.x, y: p.y, i }); }); }
  const dSeg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)) : 0; return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
  const any = (nPts > 20 && dpts.length > 20) || labels.length > 0;
  return {
    any,
    score(T) {
      let s = 0, n = 0;
      if (nPts > 20) for (const p of dpts) {
        const g = ovToGround(T, p[0], p[1]); if (Math.hypot(g[0] - cQ[0], g[1] - cQ[1]) > R) continue; n++;
        const cx = Math.floor(g[0] / cell), cy = Math.floor(g[1] / cell); let best = 9;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const a = grid.get((cx + dx) + ',' + (cy + dy)); if (a) for (const q of a) { const d = Math.hypot(q[0] - g[0], q[1] - g[1]); if (d < best) best = d; } }
        if (best < 3) s += Math.exp(-Math.pow(best / 0.8, 2));
      }
      let st = 0;
      for (const lb of labels) { const g = ovToGround(T, lb.x, lb.y); let d = 1e9; for (const path of paths[lb.i]) for (let i = 0; i < path.length - 1; i++) d = Math.min(d, dSeg(g[0], g[1], path[i], path[i + 1])); st = Math.max(st, Math.exp(-d / 15)); }
      return { lots: n >= 15 ? s / n : 0, street: st };
    }
  };
}

