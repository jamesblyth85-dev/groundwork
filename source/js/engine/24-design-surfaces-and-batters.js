// ==============================================================================================================
// engine/24-design-surfaces-and-batters.js – Design surfaces: pads and feature lines triangulated into a surface, batters out to the ground, retaining walls, and their drawing.
// ==============================================================================================================
// ---- design surfaces: each is made of earthworks pads (closed, a level at each corner) and feature lines (open or closed 3D lines: a level at each vertex). A feature line is a
// break line: the surface is triangulated through it. With feature lines the pads and lines are triangulated together (Delaunay, the lines and edges closely spaced so the
// triangles follow them): inside a pad or a closed line, and between two different lines (or a line and a pad) up to SURF_LMAX apart. Outside that, batters at 1 in N run
// from its edge to what it sits on (the existing ground, or an imported design), as a pad's do. Pads on their own are as before: each its triangles and its batters.
const SURF_LMAX = 30;
const flClosed = s => s.type === 'polygon' || s.type === 'rect';
const flZ = s => {   // a feature line's level at each vertex: any not set are worked out along the line between the set ones either side
  const P = s.pts || [], n = P.length, z = Array.isArray(s.z) ? s.z.slice(0, n) : [], ok = i => z[i] != null && z[i] !== '' && isFinite(+z[i]), K = []; for (let i = 0; i < n; i++) if (ok(i)) K.push(i);
  if (!K.length) return P.map(() => +s.zc || 0); const ch = [0]; for (let i = 1; i < n; i++) ch.push(ch[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  return P.map((_, i) => { if (ok(i)) return +z[i]; let a = null, b = null; for (const j of K) { if (j < i) a = j; else if (j > i && b == null) b = j; } if (a == null) return +z[b]; if (b == null) return +z[a]; return +z[a] + (+z[b] - +z[a]) * (ch[i] - ch[a]) / ((ch[b] - ch[a]) || 1); });
};
const is3dLine = s => !!(s && s.pts && (s.pad || s.fl));
const z3Of = s => s.pad ? padZ(s) : flZ(s);
// ---- a batter that varies along a pad: the pad's edge (its outline as built, closed) split into sections (s.bs: [{ p: the split point on the edge, a, b: the transition
// before and after it (m), n: the slope 1 in n of the section from it to the next split}]); between sections the grade changes evenly over the transition
function ringLen(P) { let L = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); } return L; }
function ringProj(P, x, y) { let best = null, acc = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey, l = Math.sqrt(L2); if (l < 1e-9) continue;
  let t = ((x - a[0]) * ex + (y - a[1]) * ey) / L2; t = Math.max(0, Math.min(1, t)); const px = a[0] + ex * t, py = a[1] + ey * t, d = Math.hypot(x - px, y - py); if (!best || d < best.d) best = { d, c: acc + t * l, p: [px, py], i }; acc += l; } return best; }
function ringAt(P, c) { const L = ringLen(P); c = ((c % L) + L) % L; let acc = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (acc + l >= c || i === P.length - 1) { const t = l ? (c - acc) / l : 0; return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dir: l ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : [1, 0] }; } acc += l; } return { p: P[0], dir: [1, 0] }; }
// the splits of a pad's batter, in order round its edge: [{ c, a, b, n, k (its index in s.bs) }]
function batSplits(s, G) { const P = (G || padGeom(s)).pts, L = ringLen(P), N0 = Math.max(0.2, +s.bat || 2); if (!Array.isArray(s.bs) || !s.bs.length || L <= 0) return { L, P, sp: [] };
  const sp = s.bs.map((b, k) => { const r = ringProj(P, b.p[0], b.p[1]); return { c: r ? r.c : 0, a: Math.max(0, b.a != null ? +b.a : 1), b: Math.max(0, b.b != null ? +b.b : 1), n: Math.max(0.2, +b.n || N0), k }; }).sort((u, v) => u.c - v.c); return { L, P, sp }; }
// the batter slope (1 in N) at a point beside the pad: from where it is nearest on the edge. null: the pad has one slope all round
function batSlopeFn(s, G) { const B = batSplits(s, G); if (!B.sp.length) return null; const { L, P, sp } = B, m = sp.length;
  const at = c => { c = ((c % L) + L) % L; let k = m - 1; for (let i = 0; i < m; i++) if (sp[i].c <= c) k = i; const g = 1 / sp[k].n;   // the section the point is in, then any transition it is in
    for (let i = 0; i < m; i++) { const S = sp[i], prev = sp[(i - 1 + m) % m], d = ((c - S.c + L / 2) % L + L) % L - L / 2; if (d >= -S.a && d <= S.b && S.a + S.b > 1e-6) { const g0 = 1 / prev.n, g1 = 1 / S.n, t = (d + S.a) / (S.a + S.b); return 1 / (g0 + (g1 - g0) * t); } }
    return 1 / g; };
  const fn = (x, y) => { const r = ringProj(P, x, y); return r ? at(r.c) : sp[0].n; }; fn.at = at; return fn; }
// the pads and feature lines ready to build a surface from, and how far their batters can reach (the extent of the surface)
function surfPrep(pads, fls, ze) {
  const PD = (pads || []).filter(p => p.pts && p.pts.length >= 3).map(p => Object.assign({}, p, { zz: padZ(p), tris: earclip(p.pts), N: Math.max(0.2, +p.bat || 2), Nf: batSlopeFn(p, p) }));
  const FL = (fls || []).filter(f => f.pts && f.pts.length >= 2).map(f => ({ id: f.id, pts: f.pts, zz: flZ(f), closed: flClosed(f), N: Math.max(0.2, +f.bat || 2) }));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of PD) if (p.Nf) p.N = Math.max(p.N, ...p.bs.map(b => +b.n || 0)); for (const p of PD.concat(FL)) { let dz = 0; p.pts.forEach((q, i) => { const e = ze(q[0], q[1]); if (e != null) dz = Math.max(dz, Math.abs(p.zz[i] - e)); }); p.R = Math.min(80, p.N * (dz + 1.5) + 2);
    for (const q of p.pts) { x0 = Math.min(x0, q[0] - p.R); y0 = Math.min(y0, q[1] - p.R); x1 = Math.max(x1, q[0] + p.R); y1 = Math.max(y1, q[1] + p.R); } }
  return { PD, FL, box: [x0, y0, x1, y1] };
}
// the triangles inside the surface's lines and pads: [[x, y, z] ×3] …, with the feature each corner came from and its batter slope
function surfCore(PD, FL) {
  const tris = [], tf = [];
  if (!FL.length) { PD.forEach((p, pi) => { for (const [i, j, k] of p.tris) { tris.push([[p.pts[i][0], p.pts[i][1], p.zz[i]], [p.pts[j][0], p.pts[j][1], p.zz[j]], [p.pts[k][0], p.pts[k][1], p.zz[k]]]); tf.push([pi, pi, pi]); } }); return { tris, tf, feats: PD }; }
  const feats = FL.concat(PD), rings = feats.map((f, fi) => [f.pts, f.zz, fi < FL.length ? f.closed : true, fi]); let per = 0;
  for (const [P, , cl] of rings) for (let i = 0; i < P.length - (cl ? 0 : 1); i++) { const a = P[i], b = P[(i + 1) % P.length]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const sp = Math.max(0.4, per / 5000), X = [], Y = [], Z = [], F = [], seen = new Set();
  const add = (x, y, z, f) => { const key = Math.round(x * 200) + ',' + Math.round(y * 200); if (seen.has(key)) return; seen.add(key); X.push(x); Y.push(y); Z.push(z); F.push(f); };
  for (const [P, Zs, cl, f] of rings) { const n = P.length, m = cl ? n : n - 1;   // (feature lines first: where a line's vertex sits on a pad edge, the line's level is used)
    for (let i = 0; i < m; i++) { const a = P[i], b = P[(i + 1) % n], za = Zs[i], zb = Zs[(i + 1) % n], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / sp)); for (let t = 0; t < k; t++) add(a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k, za + (zb - za) * t / k, f); }
    if (!cl) add(P[n - 1][0], P[n - 1][1], Zs[n - 1], f); }
  if (X.length < 3) return { tris, tf, feats };
  const ox = X[0], oy = Y[0], C = new Float64Array(X.length * 2); for (let i = 0; i < X.length; i++) { C[2 * i] = X[i] - ox; C[2 * i + 1] = Y[i] - oy; }
  let T; try { T = new Delaunator(C).triangles; } catch (e) { return { tris, tf, feats }; }
  const nF = FL.length, inAny = (x, y) => PD.some(p => inPoly(p.pts, x, y)) || FL.some(f => f.closed && inPoly(f.pts, x, y));
  for (let t = 0; t < T.length; t += 3) { const a = T[t], b = T[t + 1], c = T[t + 2], cx = (X[a] + X[b] + X[c]) / 3, cy = (Y[a] + Y[b] + Y[c]) / 3;
    let keep = inAny(cx, cy);
    if (!keep) { const L = Math.max(Math.hypot(X[a] - X[b], Y[a] - Y[b]), Math.hypot(X[b] - X[c], Y[b] - Y[c]), Math.hypot(X[c] - X[a], Y[c] - Y[a])); keep = (F[a] < nF || F[b] < nF || F[c] < nF) && !(F[a] === F[b] && F[b] === F[c]) && L <= SURF_LMAX; }
    if (keep) { tris.push([[X[a], Y[a], Z[a]], [X[b], Y[b], Z[b]], [X[c], Y[c], Z[c]]]); tf.push([F[a], F[b], F[c]]); } }
  return { tris, tf, feats };
}
// the design surface of a set of pads and feature lines (and their batters) on a grid; ze: what they sit on, (x, y) → z or null. opt.fls: the feature lines; opt.box: the
// extent to use (so several surfaces share one grid); opt.cache: the ground under the grid, kept between calls. The grid carries inside (in the lines and pads), D (how far
// each batter point is from the edge it runs from) and core (the triangles, for 3D faces)
function padSurface(pads, walls, ze, opt) {
  opt = opt || {}; const pr = surfPrep(pads, opt.fls, ze), PD = pr.PD, FL = pr.FL; if (!PD.length && !FL.length) return null;
  const WL = (walls || []).filter(w => w.pts && w.pts.length >= 2); const [x0, y0, x1, y1] = opt.box || pr.box;
  const c = Math.max(0.2, Math.round(Math.sqrt((x1 - x0) * (y1 - y0) / (opt.cells || 70000)) * 20) / 20), W = Math.max(2, Math.ceil((x1 - x0) / c) + 1), H = Math.max(2, Math.ceil((y1 - y0) / c) + 1);
  const key = [x0.toFixed(2), y0.toFixed(2), W, H, c, opt.surfKey || ''].join('|'); let E = opt.cache && opt.cache.key === key ? opt.cache.E : null;
  if (!E) {   // the existing ground: worked out on a coarser grid (at most about 2500 points) and read between them, as working out each level is slow
    const cc = Math.max(c, Math.sqrt((x1 - x0) * (y1 - y0) / 2500)), CW = Math.ceil((x1 - x0) / cc) + 2, CH = Math.ceil((y1 - y0) / cc) + 2, CE = new Float32Array(CW * CH);
    for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) { const v = ze(x0 + i * cc, y0 + j * cc); CE[j * CW + i] = v == null ? NaN : v; }
    E = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const fx = i * c / cc, fy = j * c / cc, a = Math.min(CW - 2, Math.floor(fx)), b = Math.min(CH - 2, Math.floor(fy)), u = fx - a, v = fy - b;
      const z00 = CE[b * CW + a], z10 = CE[b * CW + a + 1], z01 = CE[(b + 1) * CW + a], z11 = CE[(b + 1) * CW + a + 1]; E[j * W + i] = (z00 * (1 - u) + z10 * u) * (1 - v) + (z01 * (1 - u) + z11 * u) * v; }
    if (opt.cache) { opt.cache.key = key; opt.cache.E = E; } }
  const Z = new Float32Array(W * H).fill(NaN), inside = new Uint8Array(W * H), D = new Float32Array(W * H).fill(Infinity), core = surfCore(PD, FL);
  const nodes = (a0, b0, a1, b1, fn) => { for (let j = Math.max(0, Math.floor((b0 - y0) / c)); j <= Math.min(H - 1, Math.ceil((b1 - y0) / c)); j++) for (let i = Math.max(0, Math.floor((a0 - x0) / c)); i <= Math.min(W - 1, Math.ceil((a1 - x0) / c)); i++) fn(j * W + i, x0 + i * c, y0 + j * c); };
  for (const [a, b, cc] of core.tris) {   // inside: the triangles
    const d = (b[1] - cc[1]) * (a[0] - cc[0]) + (cc[0] - b[0]) * (a[1] - cc[1]); if (Math.abs(d) < 1e-12) continue;
    nodes(Math.min(a[0], b[0], cc[0]), Math.min(a[1], b[1], cc[1]), Math.max(a[0], b[0], cc[0]), Math.max(a[1], b[1], cc[1]), (k, x, y) => { if (inside[k]) return;
      const l1 = ((b[1] - cc[1]) * (x - cc[0]) + (cc[0] - b[0]) * (y - cc[1])) / d, l2 = ((cc[1] - a[1]) * (x - cc[0]) + (a[0] - cc[0]) * (y - cc[1])) / d, l3 = 1 - l1 - l2;
      if (l1 >= -1e-9 && l2 >= -1e-9 && l3 >= -1e-9) { Z[k] = l1 * a[2] + l2 * b[2] + l3 * cc[2]; inside[k] = 1; D[k] = 0; } }); }
  // the edges the batters run from, in groups: each pad on its own; with feature lines, each joined-up piece of triangles (its outer edges) and each line not in any
  const groups = [], eOf = (k) => { const v = E[k]; return v === v ? v : null; }, eAt = (x, y) => eOf(Math.min(H - 1, Math.max(0, Math.round((y - y0) / c))) * W + Math.min(W - 1, Math.max(0, Math.round((x - x0) / c))));
  if (!FL.length) for (const p of PD) { const S = []; for (let i = 0; i < p.pts.length; i++) { const j = (i + 1) % p.pts.length; S.push([[p.pts[i][0], p.pts[i][1], p.zz[i]], [p.pts[j][0], p.pts[j][1], p.zz[j]], p.Nf || p.N]); } groups.push(S); }
  else {
    const vk = q => Math.round(q[0] * 200) + ',' + Math.round(q[1] * 200), par = new Map(), fd = a => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; };
    const un = (a, b) => { const ra = fd(a), rb = fd(b); if (ra !== rb) par.set(ra, rb); }, ec = new Map();
    core.tris.forEach((t, ti) => { for (const q of t) { const k = vk(q); if (!par.has(k)) par.set(k, k); } un(vk(t[0]), vk(t[1])); un(vk(t[1]), vk(t[2]));
      for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3], k = [vk(a), vk(b)].sort().join('|'), o = ec.get(k); if (o) o.n++; else { const ft = core.feats[core.tf[ti][e]]; ec.set(k, { a, b, n: 1, N: ft.Nf || ft.N }); } } });
    const byC = new Map(); for (const e of ec.values()) if (e.n === 1) { const r = fd(vk(e.a)); if (!byC.has(r)) byC.set(r, []); byC.get(r).push([e.a, e.b, e.N]); } for (const S of byC.values()) groups.push(S);
    const inCore = new Set(par.keys());
    for (const f of FL) { if (f.pts.some(q => inCore.has(vk(q)))) continue; const S = [], n = f.pts.length, m = f.closed ? n : n - 1; for (let i = 0; i < m; i++) { const j = (i + 1) % n; S.push([[f.pts[i][0], f.pts[i][1], f.zz[i]], [f.pts[j][0], f.pts[j][1], f.zz[j]], f.N]); } groups.push(S); }
  }
  // the batters: for each group, its nearest edge to each point outside; at 1 in N down (fill) or up (cut) from that edge until it meets the ground. A wall along the edge: no batter
  const wallTol = 0.45 + c, tD = new Float32Array(W * H).fill(Infinity), tZ = new Float32Array(W * H), tN = new Float32Array(W * H), tR = new Float32Array(W * H), tW = new Uint8Array(W * H);
  for (const S of groups) {
    const pcs = [], fnN = N0 => typeof N0 === 'function';
    // each edge in pieces of up to 1 m (a varying batter: a piece is split in four where the slope changes along it, in a transition)
    const spans = []; for (const [a, b, N0] of S) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(L / 1)); for (let t = 0; t < k; t++) { const u0 = t / k, u1 = (t + 1) / k;
        if (fnN(N0)) { const P0 = [a[0] + (b[0] - a[0]) * u0, a[1] + (b[1] - a[1]) * u0], P1 = [a[0] + (b[0] - a[0]) * u1, a[1] + (b[1] - a[1]) * u1], n0 = N0(P0[0], P0[1]), n1 = N0(P1[0], P1[1]);
          if (Math.abs(n0 - n1) > 0.02 * Math.min(n0, n1)) { for (let q = 0; q < 4; q++) spans.push([a, b, N0, u0 + (u1 - u0) * q / 4, u0 + (u1 - u0) * (q + 1) / 4]); continue; } }
        spans.push([a, b, N0, u0, u1]); } }
    for (const [a, b, N0, u0, u1] of spans) { { const A = [a[0] + (b[0] - a[0]) * u0, a[1] + (b[1] - a[1]) * u0, a[2] + (b[2] - a[2]) * u0], B = [a[0] + (b[0] - a[0]) * u1, a[1] + (b[1] - a[1]) * u1, a[2] + (b[2] - a[2]) * u1];
      const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, N = fnN(N0) ? N0(mx, my) : N0, walled = WL.some(w => distToPath(w.pts, mx, my) < wallTol), ea = eAt(A[0], A[1]), eb = eAt(B[0], B[1]), dz = Math.max(ea == null ? 0 : Math.abs(A[2] - ea), eb == null ? 0 : Math.abs(B[2] - eb));
      pcs.push({ A, B, N, walled, R: Math.min(80, N * (dz + 1.5) + 2) }); } }
    const touched = [];
    for (const pc of pcs) { const { A, B, R } = pc, ex = B[0] - A[0], ey = B[1] - A[1], L2 = ex * ex + ey * ey || 1e-12;
      nodes(Math.min(A[0], B[0]) - R, Math.min(A[1], B[1]) - R, Math.max(A[0], B[0]) + R, Math.max(A[1], B[1]) + R, (k, x, y) => { if (inside[k]) return; let t = ((x - A[0]) * ex + (y - A[1]) * ey) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(x - A[0] - ex * t, y - A[1] - ey * t); if (d >= tD[k]) return; if (tD[k] === Infinity) touched.push(k); tD[k] = d; tZ[k] = A[2] + (B[2] - A[2]) * t; tN[k] = pc.N; tR[k] = R; tW[k] = pc.walled ? 1 : 0; }); }
    for (const k of touched) { const d = tD[k], e = E[k]; tD[k] = Infinity; if (tW[k] || d > tR[k] || !(e === e)) continue; const zp = tZ[k], N = tN[k]; let z = null;
      if (zp > e) { const zf = zp - d / N; if (zf > e) z = zf; else if (d - (zp - e) * N <= c * 1.01) z = e; } else if (zp < e) { const zc = zp + d / N; if (zc < e) z = zc; else if (d - (e - zp) * N <= c * 1.01) z = e; }   // (the first point past the toe: on the ground, so the batter reaches it)
      if (z != null && d < D[k]) { Z[k] = z; D[k] = d; } }
  }
  return gridStats({ x0, y0, cx: c, cy: c, W, H, Z, id: 'pads', inside, D, core: core.tris });
}
// several design surfaces on one grid made into one: inside a surface's lines and pads beats any batter (a later surface over an earlier one); between batters, the
// nearer edge. own: which surface each point came from
function surfFuse(list) {
  const G = list.filter(Boolean); if (!G.length) return null; if (G.length === 1) return Object.assign({}, G[0], { own: new Int16Array(G[0].W * G[0].H).fill(0) });
  const g0 = G[0], n = g0.W * g0.H, Z = new Float32Array(n).fill(NaN), inside = new Uint8Array(n), D = new Float32Array(n).fill(Infinity), own = new Int16Array(n).fill(-1);
  G.forEach((g, gi) => { for (let k = 0; k < n; k++) { const v = g.Z[k]; if (!(v === v)) continue; if (g.inside[k]) { Z[k] = v; inside[k] = 1; D[k] = 0; own[k] = gi; } else if (!inside[k] && g.D[k] < D[k]) { Z[k] = v; D[k] = g.D[k]; own[k] = gi; } } });
  return gridStats({ x0: g0.x0, y0: g0.y0, cx: g0.cx, cy: g0.cy, W: g0.W, H: g0.H, Z, id: 'pads', inside, D, own, core: [].concat(...G.map(g => g.core || [])) });
}
// one surface pasted into another (both on one grid): wherever the pasted one has a level, it is used
function surfPaste(base, top) {
  if (!top) return base; if (!base) return top; const n = base.W * base.H, Z = base.Z.slice(), inside = base.inside.slice(), D = base.D.slice();
  for (let k = 0; k < n; k++) { const v = top.Z[k]; if (v === v) { Z[k] = v; inside[k] = top.inside[k]; D[k] = top.D[k]; } }
  const keep = (base.core || []).filter(t => { const x = (t[0][0] + t[1][0] + t[2][0]) / 3, y = (t[0][1] + t[1][1] + t[2][1]) / 3, v = gridAt(top, x, y); return !(v === v); });
  return gridStats(Object.assign({}, base, { Z, inside, D, core: keep.concat(top.core || []) }));
}
// a design surface as 3D faces in a DXF (R12, metres, on MGA): the triangles inside its lines and pads exactly, and the batters from its grid (about 30,000 faces at most)
function surfFacesDxf(g, name) {
  if (!g) return null; if (!g.inside) g = Object.assign({}, g, { inside: new Uint8Array(g.W * g.H), core: [] }); let nData = 0; for (let k = 0; k < g.Z.length; k++) if (g.Z[k] === g.Z[k] && !g.inside[k]) nData++;
  const c = g.cx, st = Math.max(1, Math.ceil(Math.sqrt(nData / 15000))), step = c * st, faces = [], core = g.core || [];
  for (const t of core) faces.push(t);
  // the batters: grid points (every st-th) clear of the inside, and the outer corners of the triangles, triangulated; a triangle is kept where its middle is on a batter
  const X = [], Y = [], Zs = [], seen = new Set(), add = (x, y, z) => { const k = Math.round(x * 100) + ',' + Math.round(y * 100); if (seen.has(k)) return; seen.add(k); X.push(x); Y.push(y); Zs.push(z); };
  { const ec = new Map(); for (const t of core) for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3], k = [a[0].toFixed(3) + ',' + a[1].toFixed(3), b[0].toFixed(3) + ',' + b[1].toFixed(3)].sort().join('|'), o = ec.get(k); if (o) o.n++; else ec.set(k, { a, b, n: 1 }); }
    for (const e of ec.values()) if (e.n === 1) { const L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), m = Math.max(1, Math.ceil(L / (step / 2))); for (let t = 0; t <= m; t++) add(e.a[0] + (e.b[0] - e.a[0]) * t / m, e.a[1] + (e.b[1] - e.a[1]) * t / m, e.a[2] + (e.b[2] - e.a[2]) * t / m); } }
  const r = Math.max(1, Math.ceil(0.6 * st)), insideNear = (i, j) => { for (let b = Math.max(0, j - r); b <= Math.min(g.H - 1, j + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(g.W - 1, i + r); a++) if (g.inside[b * g.W + a]) return true; return false; };
  for (let j = 0; j < g.H; j += st) for (let i = 0; i < g.W; i += st) { const v = g.Z[j * g.W + i]; if (v === v && !insideNear(i, j)) add(g.x0 + i * c, g.y0 + j * c, v); }
  if (X.length >= 3) { const ox = X[0], oy = Y[0], C = new Float64Array(X.length * 2); for (let i = 0; i < X.length; i++) { C[2 * i] = X[i] - ox; C[2 * i + 1] = Y[i] - oy; }
    const T = new Delaunator(C).triangles, Lm = step * 3.2, nodeIn = (x, y) => { const i = Math.round((x - g.x0) / c), j = Math.round((y - g.y0) / c); return i >= 0 && j >= 0 && i < g.W && j < g.H ? g.inside[j * g.W + i] : 0; };
    for (let t = 0; t < T.length; t += 3) { const a = T[t], b = T[t + 1], d = T[t + 2], cx = (X[a] + X[b] + X[d]) / 3, cy = (Y[a] + Y[b] + Y[d]) / 3;
      if (Math.max(Math.hypot(X[a] - X[b], Y[a] - Y[b]), Math.hypot(X[b] - X[d], Y[b] - Y[d]), Math.hypot(X[d] - X[a], Y[d] - Y[a])) > Lm) continue;
      const zc = gridAt(g, cx, cy); if (!(zc === zc) || nodeIn(cx, cy)) continue; faces.push([[X[a], Y[a], Zs[a]], [X[b], Y[b], Zs[b]], [X[d], Y[d], Zs[d]]]); } }
  const lay = ('DESIGN_SURFACE_' + String(name || 'SURFACE').toUpperCase().replace(/[^A-Z0-9_-]+/g, '_')).slice(0, 60), f = v => (+v).toFixed(4), L = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC', '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', '1', '0', 'LAYER', '2', lay, '70', '0', '62', '8', '6', 'CONTINUOUS', '0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'];
  for (const [a, b, d] of faces) L.push('0', '3DFACE', '8', lay, '10', f(a[0]), '20', f(a[1]), '30', f(a[2]), '11', f(b[0]), '21', f(b[1]), '31', f(b[2]), '12', f(d[0]), '22', f(d[1]), '32', f(d[2]), '13', f(d[0]), '23', f(d[1]), '33', f(d[2]));
  L.push('0', 'ENDSEC', '0', 'EOF'); return { text: L.join('\r\n') + '\r\n', faces: faces.length, layer: lay };
}
// offset a line (open or closed) by d to its left (negative: its right), each corner mitred (capped at 4 × d)
function offsetPts(P, d, closed) {
  const n = P.length; if (n < 2) return P.map(q => q.slice()); const seg = [], m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) { const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9, nx = -(b[1] - a[1]) / L * d, ny = (b[0] - a[0]) / L * d; seg.push([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]]); }
  const meet = (s1, s2) => { const [p, p2] = s1, [q, q2] = s2, rx = p2[0] - p[0], ry = p2[1] - p[1], sx = q2[0] - q[0], sy = q2[1] - q[1], den = rx * sy - ry * sx; if (Math.abs(den) < 1e-12) return p2.slice(); const t = ((q[0] - p[0]) * sy - (q[1] - p[1]) * sx) / den; return [p[0] + rx * t, p[1] + ry * t]; };
  const out = []; for (let i = 0; i < n; i++) {
    if (!closed && i === 0) { out.push(seg[0][0].slice()); continue; } if (!closed && i === n - 1) { out.push(seg[m - 1][1].slice()); continue; }
    const s1 = seg[(i - 1 + m) % m], s2 = seg[i % m], p = meet(s1, s2), v = P[i]; const lim = 4 * Math.abs(d);
    if (Math.hypot(p[0] - v[0], p[1] - v[1]) > lim) { const ux = p[0] - v[0], uy = p[1] - v[1], ul = Math.hypot(ux, uy); out.push([v[0] + ux / ul * lim, v[1] + uy / ul * lim]); } else out.push(p); }
  return out;
}
// a design surface laid over another (the pads over an imported design): one grid over both, the top one wherever it has a level
function gridOver(top, base, maxCells) {
  if (!base) return top; if (!top) return base; const bx1 = base.x0 + (base.W - 1) * base.cx, by1 = base.y0 + (base.H - 1) * base.cy, tx1 = top.x0 + (top.W - 1) * top.cx, ty1 = top.y0 + (top.H - 1) * top.cy;
  const x0 = Math.min(base.x0, top.x0), y0 = Math.min(base.y0, top.y0), x1 = Math.max(bx1, tx1), y1 = Math.max(by1, ty1); let c = Math.min(base.cx, top.cx); while ((x1 - x0) * (y1 - y0) / (c * c) > (maxCells || 1.5e6)) c *= 1.25;
  const W = Math.ceil((x1 - x0) / c) + 1, H = Math.ceil((y1 - y0) / c) + 1, Z = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + i * c, y = y0 + j * c; let v = gridAt(top, x, y); if (!(v === v)) v = gridAt(base, x, y); Z[j * W + i] = v; }
  return gridStats({ x0, y0, cx: c, cy: c, W, H, Z, id: 'over' });
}
// a retaining wall's height at a point: the pad level there (inside a pad, or at the nearest pad edge within 2 m) less the existing ground; null away from any pad
function wallHeightAt(pads, ze, x, y) {
  const e = ze(x, y); if (e == null) return null; let zp = null, bd = 2;
  for (const p of pads) { if (!p.pts || p.pts.length < 3) continue; const v = padLevelAt(p, x, y); if (v != null) { zp = v; break; } const nb = padEdgeNear(p, x, y); if (nb && nb.d < bd) { bd = nb.d; zp = nb.z; } }
  return zp == null ? null : { h: zp - e, zp, ze: e };
}
// a design profile carried down (or up) to the existing ground at each of its ends: [chainage, existing, design] points. Where it stops short of the ground it carries on
// at its last grade until it meets the ground (within 40 m); at a retaining wall (walls: chainages), or where that grade runs away from the ground, it drops straight to the ground
function designToGround(pts, walls) {
  const P = pts.map(p => p.slice()), n = P.length, W = walls || [], tol = 0.005;
  const runEnd = (e, dir) => {   // e: the last design point of a run; dir: +1 carries on to higher chainages, -1 to lower
    const a = P[e], z0 = a[2], e0 = a[1]; if (e0 == null) return; const nb = e - dir; let g = 0;
    if (nb >= 0 && nb < n && P[nb][2] != null && Math.abs(P[nb][0] - a[0]) > 1e-6) g = (z0 - P[nb][2]) / (a[0] - P[nb][0]);
    const cw = W.filter(c => Math.abs(c - a[0]) < 1.2).sort((x, y) => Math.abs(x - a[0]) - Math.abs(y - a[0]))[0], wallAt = cw != null, s0 = Math.sign(z0 - e0), put = [];
    if (wallAt) {   // a retaining wall: the design runs on at its grade right up to the wall (its top, or its foot for a pad in cut) and stops there; the wall itself is the drop to the ground
      if ((cw - a[0]) * dir > 1e-3) { const k = e + dir, b = k >= 0 && k < n ? P[k] : null, t = b ? (cw - a[0]) / ((b[0] - a[0]) || 1e-9) : 0, ze = b && b[1] != null ? e0 + (b[1] - e0) * Math.max(0, Math.min(1, t)) : e0;
        P.splice(dir > 0 ? e + 1 : e, 0, [cw, ze, z0 + g * (cw - a[0])]); }
      return; }
    if (Math.abs(z0 - e0) < tol) return;
    if (!wallAt && Math.abs(g) > 1e-4) for (let k = e + dir; k >= 0 && k < n && Math.abs(P[k][0] - a[0]) <= 40; k += dir) {
      if (P[k][2] != null || P[k][1] == null) break; const z = z0 + g * (P[k][0] - a[0]), d = z - P[k][1];
      if (Math.sign(d) !== s0 || Math.abs(d) < tol) { const pk = P[k - dir], dp = (put.length ? put[put.length - 1][1] : z0) - pk[1], t = dp / ((dp - d) || 1e-9);   // it meets the ground between the last point and this one
        const c = pk[0] + (P[k][0] - pk[0]) * Math.max(0, Math.min(1, t)), ze = pk[1] + (P[k][1] - pk[1]) * Math.max(0, Math.min(1, t)); for (const [i, v] of put) P[i][2] = v; P[k][2] = P[k][1]; if (Math.abs(c - P[k][0]) > 1e-3) P.splice(dir > 0 ? k : k + 1, 0, [c, ze, ze]); return; }
      if (Math.abs(d) > Math.abs(z0 - e0) * 3 + 0.5) break; put.push([k, z]); }
    const k = e + dir; if (k >= 0 && k < n && P[k][1] != null && P[k][2] == null) P.splice(dir > 0 ? k : k + 1, 0, [a[0] + dir * 1e-3, e0, e0]);   // straight down (or up) to the ground
  };
  const ends = []; for (let i = 0; i < n; i++) { if (P[i][2] == null) continue; if (i + 1 < n && P[i + 1][2] == null) ends.push([i, 1]); if (i > 0 && P[i - 1][2] == null) ends.push([i, -1]); }
  for (let j = ends.length - 1; j >= 0; j--) runEnd(ends[j][0], ends[j][1]);   // from the far end, so the points spliced in do not move the ones still to do
  return P;
}
// where a path crosses a polyline (or a closed polygon): chainages along the path and the points
function pathCross(P, Q, closed) { const out = []; let acc = 0; const nq = closed ? Q.length : Q.length - 1;
  for (let i = 1; i < P.length; i++) { const A = P[i - 1], B = P[i], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy);
    for (let j = 0; j < nq; j++) { const p = Q[j], q = Q[(j + 1) % Q.length], ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-12) continue;
      const t = ((p[0] - A[0]) * ey - (p[1] - A[1]) * ex) / den, u = ((p[0] - A[0]) * dy - (p[1] - A[1]) * dx) / den; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) out.push({ c: acc + t * l, p: [A[0] + dx * t, A[1] + dy * t] }); }
    acc += l; }
  return out.sort((a, b) => a.c - b.c); }
const pathAt = (P, c) => { let acc = 0; for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (acc + l >= c || i === P.length - 1) { const t = l ? Math.max(0, Math.min(1, (c - acc) / l)) : 0; return { p: [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t], dir: [(P[i][0] - P[i - 1][0]) / (l || 1), (P[i][1] - P[i - 1][1]) / (l || 1)] }; } acc += l; } return { p: P[0].slice(), dir: [1, 0] }; };
const wallLabelsDefault = P => { if (!Array.isArray(P)) return [{ c: 0 }]; const out = []; let acc = 0; for (let i = 0; i < P.length; i++) { if (i) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (l > 10) out.push({ c: +(acc + l / 2).toFixed(2) }); acc += l; } out.push({ c: +acc.toFixed(2) }); } return out.sort((a, b) => a.c - b.c); };   // a height label at each vertex, and in the middle of each run longer than 10 m
// the plan graphics of the earthworks: each pad's vertex levels, the line where its batters meet the ground, and each wall's height labels (on a leader, each can be moved or deleted)
// a pad's levels on the plan. A level pad: its level boxed in the middle (RL 12.345m). A sloped pad: a small cross on each corner with its level boxed just inside it, and the
// fall across the pad – one arrow and grade for a plane, or one for each part of a warped pad (big enough to hold it), pointing downhill.
function padLabelsSvg(p0, pg, tf, out) {
  const Z = padZ(p0), P = p0.pts, n = P.length, fs = 3.2 * TS * DES, box = (x, y, t, bold, F) => { const z = F || fs, w = helvW(t, z, bold) + 0.75 * z, h = z * 1.45; return `<rect x="${f2(x - w / 2)}" y="${f2(y - h / 2)}" width="${f2(w)}" height="${f2(h)}" fill="#fff" stroke="#000" stroke-width="${F ? 0.3 : 0.18}"/><text x="${f2(x)}" y="${f2(y + z * 0.36)}" text-anchor="middle" font-size="${f2(z)}"${bold ? ' font-weight="700"' : ''} fill="#000">${t}</text>`; };
  const G = pg || p0, inside = (x, y) => inPoly(G.pts, x, y), zmin = Math.min(...Z), zmax = Math.max(...Z), g = ['<g pointer-events="none">'];
  const mid = (() => { let ax = 0, ay = 0, A = 0; for (let i = 0; i < G.pts.length; i++) { const a = G.pts[i], b = G.pts[(i + 1) % G.pts.length], k = a[0] * b[1] - b[0] * a[1]; A += k; ax += (a[0] + b[0]) * k; ay += (a[1] + b[1]) * k; } if (Math.abs(A) < 1e-9) return G.pts[0]; const c = [ax / (3 * A), ay / (3 * A)]; return inside(c[0], c[1]) ? c : (lotInterior([G.pts.concat([G.pts[0]])]) || c); })();
  if (zmax - zmin < 0.0015) { const q = tf(mid[0], mid[1]); g.push(box(q[0], q[1], 'PAD RL ' + ((zmax + zmin) / 2).toFixed(3) + 'm', true, 4.8 * TS * DES)); g.push('</g>'); out.push(g.join('')); return; }
  const C = tf(mid[0], mid[1]);
  for (let i = 0; i < n; i++) {   // the corners: a cross on the corner (on the curve of a rounded one) and the level boxed just inside
    let c = P[i]; if (pg && pg !== p0 && p0.fr && +p0.fr[i] > 0) { const v = P[i]; let bd = Infinity; for (const q of pg.pts) { const d = Math.hypot(q[0] - v[0], q[1] - v[1]); if (d < bd) { bd = d; c = q; } } }
    const zc = pg && pg !== p0 ? (padLevelAt(pg, c[0], c[1]) ?? (padEdgeNear(pg, c[0], c[1]) || {}).z ?? Z[i]) : Z[i], q = tf(c[0], c[1]), k = 0.9 * TS;
    g.push(`<path d="M${f2(q[0] - k)} ${f2(q[1] - k)}L${f2(q[0] + k)} ${f2(q[1] + k)}M${f2(q[0] - k)} ${f2(q[1] + k)}L${f2(q[0] + k)} ${f2(q[1] - k)}" stroke="#000" stroke-width="0.25" fill="none"/>`);
    const t = 'RL ' + (+zc).toFixed(3), w = helvW(t, fs, false) + 1.6, h = fs * 1.45, dx = C[0] - q[0], dy = C[1] - q[1], dl = Math.hypot(dx, dy) || 1, ux = dx / dl, uy = dy / dl;
    const reach = Math.abs(ux) * w / 2 + Math.abs(uy) * h / 2 + 1.6 * TS, d = Math.min(reach, dl * 0.45); g.push(box(q[0] + ux * d, q[1] + uy * d, t, false)); }
  // the fall: fit a plane to the corners; if it fits, one arrow in the middle, otherwise one for each part of the pad (its triangles) that is big enough
  const fit = (I) => { let sx = 0, sy = 0, sz = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0; const m = I.length, ox = P[I[0]][0], oy = P[I[0]][1]; for (const i of I) { const x = P[i][0] - ox, y = P[i][1] - oy, z = Z[i]; sx += x; sy += y; sz += z; sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z; }
    const a11 = sxx - sx * sx / m, a12 = sxy - sx * sy / m, a22 = syy - sy * sy / m, b1 = sxz - sx * sz / m, b2 = syz - sy * sz / m, det = a11 * a22 - a12 * a12; if (Math.abs(det) < 1e-12) return null; const gx = (b1 * a22 - b2 * a12) / det, gy = (a11 * b2 - a12 * b1) / det;
    const c0 = (sz - gx * sx - gy * sy) / m; let res = 0; for (const i of I) res = Math.max(res, Math.abs(c0 + gx * (P[i][0] - ox) + gy * (P[i][1] - oy) - Z[i])); return { gx, gy, res }; };
  const arrow = (at, gx, gy) => { const gr = Math.hypot(gx, gy); if (gr < 1e-5) return; const ux = -gx / gr, uy = -gy / gr, q = tf(at[0], at[1]), q2 = tf(at[0] + ux, at[1] + uy), vx = q2[0] - q[0], vy = q2[1] - q[1], vl = Math.hypot(vx, vy) || 1, ex = vx / vl, ey = vy / vl, L = 19 * TS * DES;
    const a = [q[0] - ex * L / 2, q[1] - ey * L / 2], b = [q[0] + ex * L / 2, q[1] + ey * L / 2], hl = 2 * TS, hw = 0.8 * TS; let ang = Math.atan2(ey, ex) * 180 / Math.PI; if (ang > 90 || ang < -90) ang += 180; const t = (gr * 100).toFixed(gr * 100 < 1 ? 2 : 1) + '%';
    g.push(`<path d="M${f2(a[0])} ${f2(a[1])}L${f2(b[0] - ex * hl)} ${f2(b[1] - ey * hl)}" stroke="#000" stroke-width="0.3" fill="none"/><path d="M${f2(b[0])} ${f2(b[1])}L${f2(b[0] - ex * hl - ey * hw)} ${f2(b[1] - ey * hl + ex * hw)}L${f2(b[0] - ex * hl + ey * hw)} ${f2(b[1] - ey * hl - ex * hw)}Z" fill="#000"/>`
      + `<text transform="translate(${f2(q[0])} ${f2(q[1])}) rotate(${f2(ang)})" y="${f2(-0.9 * TS)}" text-anchor="middle" font-size="${f2(fs)}" font-weight="700" fill="#000" stroke="#fff" stroke-width="${f2(0.6 * TS)}" paint-order="stroke">${t}</text>`); };
  const all = fit(P.map((_, i) => i));
  if (all && all.res < 0.01) arrow(mid, all.gx, all.gy);
  else { const T = earclip(P), pts = [];
    for (const [i, j, l] of T) { const a = P[i], b = P[j], c = P[l], ar = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2, sa = tf(a[0], a[1]), sb = tf(b[0], b[1]), sc = tf(c[0], c[1]), sar = Math.abs((sb[0] - sa[0]) * (sc[1] - sa[1]) - (sc[0] - sa[0]) * (sb[1] - sa[1])) / 2;
      if (sar < 300 * TS * TS || ar <= 0) continue; const ct = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]; if (!inside(ct[0], ct[1])) continue; const f = fit([i, j, l]); if (f) pts.push([ar, ct, f]); }
    pts.sort((x, y) => y[0] - x[0]); if (!pts.length && all) arrow(mid, all.gx, all.gy); for (const [, ct, f] of pts.slice(0, 4)) arrow(ct, f.gx, f.gy); }
  g.push('</g>'); out.push(g.join(''));
}
// hatching: parallel lines (every sp, at ang degrees) clipped to a polygon (even–odd), as one path; P in sheet units
function hatchPath(P, sp, ang) {
  if (!P || P.length < 3) return ''; const a = (ang == null ? 45 : ang) * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux; let lo = Infinity, hi = -Infinity;
  for (const q of P) { const d = q[0] * nx + q[1] * ny; lo = Math.min(lo, d); hi = Math.max(hi, d); } const out = [];
  for (let d = Math.ceil(lo / sp) * sp; d <= hi; d += sp) { const ts = []; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], dp = p[0] * nx + p[1] * ny - d, dq = q[0] * nx + q[1] * ny - d; if ((dp > 0) === (dq > 0) || dp === dq) continue;
      const t = dp / (dp - dq), x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t; ts.push(x * ux + y * uy); } ts.sort((u, v) => u - v);
    for (let k = 0; k + 1 < ts.length; k += 2) { const t0 = ts[k], t1 = ts[k + 1]; out.push('M' + f2(t0 * ux + d * nx) + ' ' + f2(t0 * uy + d * ny) + 'L' + f2(t1 * ux + d * nx) + ' ' + f2(t1 * uy + d * ny)); } }
  return out.join('');
}
// design pavements on the plan: the outline, hatched, with its depth
function paveSvg(s, tf, out) {
  const P = s.pts.map(q => tf(q[0], q[1])), d = 'M' + P.map(q => f2(q[0]) + ' ' + f2(q[1])).join('L') + 'Z', h = hatchPath(P, 1.6, 45), fs = 3.2 * TS * DES;
  out.push(`<g data-layer="PR-PAVEMENT" pointer-events="none"><path d="${h}" stroke="#000" stroke-width="0.13" fill="none"/><path d="${d}" fill="none" stroke="#000" stroke-width="0.35" stroke-linejoin="round"/>`);
  let cx = 0, cy = 0, A = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], k = a[0] * b[1] - b[0] * a[1]; A += k; cx += (a[0] + b[0]) * k; cy += (a[1] + b[1]) * k; } if (Math.abs(A) > 1e-9) { cx /= 3 * A; cy /= 3 * A; } else { cx = P[0][0]; cy = P[0][1]; } cy += 2.2 * fs;   // (below the middle, clear of a pad's level label there)
  const t = 'PAVEMENT ' + Math.round((+s.pd || 0.3) * 1000) + 'mm DEEP', w = helvW(t, fs, true) + 2;
  out.push(`<rect x="${f2(cx - w / 2)}" y="${f2(cy - fs * 0.95)}" width="${f2(w)}" height="${f2(fs * 1.45)}" fill="#fff" stroke="#000" stroke-width="0.18"/><text x="${f2(cx)}" y="${f2(cy + fs * 0.2)}" text-anchor="middle" font-size="${f2(fs)}" font-weight="700" fill="#000">${t}</text></g>`);
}
// a feature line on the plan: a heavy dash-dot line, a small cross on each vertex and its level beside it (the labels kept off the line, alternately either side)
function flSvg(f, tf, out) {
  const P = f.pts.map(q => tf(q[0], q[1])), Z = flZ(f), cl = flClosed(f), fs = 2.8 * TS * DES, d = P.map((q, i) => (i ? 'L' : 'M') + f2(q[0]) + ' ' + f2(q[1])).join('') + (cl ? 'Z' : ''), g = ['<g pointer-events="none">'];
  g.push(`<path d="${d}" fill="none" stroke="#000" stroke-width="0.4" stroke-dasharray="${f2(5 * TS)} ${f2(1.2 * TS)} ${f2(0.6 * TS)} ${f2(1.2 * TS)}" stroke-linejoin="round"/>`);
  const n = P.length; P.forEach((q, i) => { const k = 0.8 * TS, a = P[cl ? (i - 1 + n) % n : Math.max(0, i - 1)], b = P[cl ? (i + 1) % n : Math.min(n - 1, i + 1)], ux = b[0] - a[0], uy = b[1] - a[1], ul = Math.hypot(ux, uy) || 1, sg = i % 2 ? 1 : -1, nx = -uy / ul * sg, ny = ux / ul * sg;
    g.push(`<path d="M${f2(q[0] - k)} ${f2(q[1] - k)}L${f2(q[0] + k)} ${f2(q[1] + k)}M${f2(q[0] - k)} ${f2(q[1] + k)}L${f2(q[0] + k)} ${f2(q[1] - k)}" stroke="#000" stroke-width="0.25" fill="none"/>`);
    const t = 'RL ' + (+Z[i]).toFixed(2), x = q[0] + nx * 3.2 * TS, y = q[1] + ny * 3.2 * TS + fs * 0.35;
    g.push(`<text x="${f2(x)}" y="${f2(y)}" text-anchor="${nx >= 0.3 ? 'start' : nx <= -0.3 ? 'end' : 'middle'}" font-size="${f2(fs)}" fill="#000" stroke="#fff" stroke-width="${f2(0.5 * TS)}" paint-order="stroke">${t}</text>`); });
  g.push('</g>'); out.push(g.join(''));
}
function earthSvg(model, o, tf) {
  const pads0 = (o.shapes || []).filter(s => s && s.pad && s.pts && s.pts.length >= 3), pads = pads0.map(padGeom), walls = (o.shapes || []).filter(s => s && s.wall && s.pts && s.pts.length >= 2), fls = (o.shapes || []).filter(s => s && s.fl && s.pts && s.pts.length >= 2), pvs = (o.shapes || []).filter(s => s && s.dpave && s.pts && s.pts.length >= 3), bnds = o.editing ? (o.surfBnd || []) : []; if (!pads.length && !walls.length && !fls.length && !pvs.length && !bnds.length) return '';
  const out = [`<g data-layer="PR-EARTHWORKS" font-family="Helvetica, Arial, sans-serif">`], fs = 3.2 * TS * DES, ed = !!o.editing;
  if (o.padGrid) { const g = o.padGrid, B = Object.assign({}, g, { Z: new Float32Array(g.Z.length) }); for (let i = 0; i < g.Z.length; i++) B.Z[i] = g.Z[i] === g.Z[i] ? 1 : 0; gridStats(B);   // the outer line of the pads and batters (where the batters meet the ground)
    const gc = gridContours(B, 0.5, null); for (const f of gc.feats) { if (Math.abs(+f.attributes.elevation_m - 0.5) > 0.01) continue; for (const pth of f.geometry.paths) if (pth.length > 2) out.push(`<path d="${pth.map((q, i) => (i ? 'L' : 'M') + (r => f2(r[0]) + ' ' + f2(r[1]))(tf(q[0], q[1]))).join('')}" fill="none" stroke="#8b4513" stroke-width="0.25" stroke-dasharray="1.6 0.8" pointer-events="none"/>`); } }
  pads0.forEach((p0, pi) => padLabelsSvg(p0, pads[pi], tf, out));
  for (const pv of pvs) paveSvg(pv, tf, out);
  for (const f of fls) flSvg(f, tf, out);
  for (const b of bnds) { const P = b.bnd.map(q => tf(q[0], q[1])); out.push(`<g pointer-events="none"><path d="M${P.map(q => f2(q[0]) + ' ' + f2(q[1])).join('L')}Z" fill="none" stroke="#a4532c" stroke-width="0.3" stroke-dasharray="4 1.5"/><text x="${f2(P[0][0] + 1)}" y="${f2(P[0][1] - 1)}" font-size="${f2(3.2 * TS * DES)}" fill="#a4532c">${esc(String(b.name).toUpperCase())} BOUNDARY</text></g>`); }
  const ze = o.zbAt || o.zeAt || (() => null);   // (the wall height is to what the pad sits on: the imported design where there is one)
  for (const w of walls) { const P = w.pts, L = pathLen(P), labs = Array.isArray(w.wl) ? w.wl : wallLabelsDefault(P);
    labs.forEach((lb, li) => { if (!lb || lb.del) return; const at = pathAt(P, Math.min(L, Math.max(0, +lb.c || 0))), h = wallHeightAt(pads, ze, at.p[0], at.p[1]), q = tf(at.p[0], at.p[1]);
      const nG = [-at.dir[1], at.dir[0]], padSide = pads.some(pp => inPoly(pp.pts, at.p[0] + nG[0], at.p[1] + nG[1])), sg = padSide ? -1 : 1;   // the label goes on the side away from the pad
      const qn = tf(at.p[0] + nG[0], at.p[1] + nG[1]), nx = qn[0] - q[0], ny = qn[1] - q[1], nl = Math.hypot(nx, ny) || 1;
      const dx = lb.dx != null ? +lb.dx : sg * nx / nl * 7 * TS, dy = lb.dy != null ? +lb.dy : sg * ny / nl * 7 * TS, t = 'RW H=' + (h ? Math.abs(h.h).toFixed(2) + 'm' : '?'), tw = helvW(t, fs, true), lx = q[0] + dx, ly = q[1] + dy;
      out.push(`<g class="rwl" data-sid="${esc(String(w.id))}" data-li="${li}" data-dx="${f2(dx)}" data-dy="${f2(dy)}"${ed ? ' style="cursor:move"' : ''}><path d="M${f2(q[0])} ${f2(q[1])}L${f2(lx)} ${f2(ly)}" stroke="#0057b8" stroke-width="0.18" fill="none"/><circle cx="${f2(q[0])}" cy="${f2(q[1])}" r="${f2(0.45 * TS)}" fill="#0057b8"/>`
        + `<rect x="${f2(lx - tw / 2 - 0.8)}" y="${f2(ly - fs * 0.9)}" width="${f2(tw + 1.6)}" height="${f2(fs * 1.35)}" fill="#fff" stroke="#0057b8" stroke-width="0.18"/><text x="${f2(lx)}" y="${f2(ly + fs * 0.2)}" text-anchor="middle" font-size="${f2(fs)}" font-weight="700" fill="#0057b8">${t}</text></g>`); }); }
  out.push('</g>'); return out.join('');
}
// section lines on the plan: a thin solid line with a section marker at each end – a circle split across the middle, the section letter above and its sheet number
// below, and a filled triangle on the side the section is looked at from (A on the left, as the section sheet draws it)
function sectionsSvg(list, tf, ed, sel, dwgs) {
  if (!list || !list.length) return ''; const out = ['<g data-layer="PR-SECTIONS" font-family="Helvetica, Arial, sans-serif">'], r = 6.8 * TS;
  list.forEach((s, idx) => { const G = secPath(s); if (G.length < 2) return; const T = G.map(q => tf(q[0], q[1])), d = T.map((q, i) => (i ? 'L' : 'M') + f2(q[0]) + ' ' + f2(q[1])).join('');
    if (ed && sel === s.id) out.push(`<path d="${d}" fill="none" stroke="#2b7cff" stroke-opacity="0.35" stroke-width="2.6" stroke-linejoin="round" pointer-events="none"/>`);
    out.push(`<path d="${d}" fill="none" stroke="#000" stroke-width="0.25" stroke-linejoin="round"/>`);
    const sheetNo = dwgs && dwgs[idx] != null ? String(dwgs[idx]) : '', nfs = sheetNo ? Math.min(r * 0.55, 1.45 * r / Math.max(0.1, helvW(sheetNo, 1))) : 0;
    // a marker at each end, along its own end segment; the triangle on the side the section is looked at from (left of the line, walking from its start)
    for (const [i0, i1, sg] of [[0, 1, -1], [G.length - 1, G.length - 2, 1]]) {
      const E = G[i0], N = G[i1], a = sg < 0 ? E : N, b = sg < 0 ? N : E, P = T[i0], ta = tf(a[0], a[1]), tb = tf(b[0], b[1]), L = Math.hypot(tb[0] - ta[0], tb[1] - ta[1]) || 1, ux = (tb[0] - ta[0]) / L, uy = (tb[1] - ta[1]) / L;
      const gl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, gd = [-(b[1] - a[1]) / gl, (b[0] - a[0]) / gl], t1 = tf(a[0] + gd[0], a[1] + gd[1]), dl = Math.hypot(t1[0] - ta[0], t1[1] - ta[1]) || 1, dx = (t1[0] - ta[0]) / dl, dy = (t1[1] - ta[1]) / dl;
      const cx = P[0] + ux * sg * r, cy = P[1] + uy * sg * r, rot = (ang, v) => [v[0] * Math.cos(ang) - v[1] * Math.sin(ang), v[0] * Math.sin(ang) + v[1] * Math.cos(ang)], k1 = rot(0.85, [dx, dy]), k2 = rot(-0.85, [dx, dy]);
      out.push(`<path d="M${f2(cx + k1[0] * r)} ${f2(cy + k1[1] * r)}L${f2(cx + dx * r * 1.6)} ${f2(cy + dy * r * 1.6)}L${f2(cx + k2[0] * r)} ${f2(cy + k2[1] * r)}Z" fill="#000" stroke="#000" stroke-width="0.25" stroke-linejoin="miter"/>`,
        `<circle cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(r)}" fill="#fff" stroke="#000" stroke-width="0.35"/><path d="M${f2(cx - r)} ${f2(cy)}H${f2(cx + r)}" stroke="#000" stroke-width="0.3"/>`,
        `<text x="${f2(cx)}" y="${f2(cy - r * 0.18)}" text-anchor="middle" font-size="${f2(r * 0.95)}" font-weight="700" fill="#000">${esc(s.name)}</text>`,
        sheetNo ? `<text x="${f2(cx)}" y="${f2(cy + r * 0.2 + nfs * 0.8)}" text-anchor="middle" font-size="${f2(nfs)}" fill="#000">${esc(sheetNo)}</text>` : '');
    }
    if (ed) out.push(`<path class="xsl" data-id="${s.id}" d="${d}" fill="none" stroke="#000" stroke-opacity="0" stroke-width="3.5" stroke-linejoin="round" pointer-events="stroke" style="cursor:${sel === s.id ? 'move' : 'pointer'}"/>`);
    if (ed && sel === s.id) T.forEach((P, k) => out.push(`<circle class="xsh" data-id="${s.id}" data-end="${k}" cx="${f2(P[0])}" cy="${f2(P[1])}" r="1.5" fill="#fff" stroke="#2b7cff" stroke-width="0.45" style="cursor:crosshair"/>`)); });
  out.push('</g>'); return out.join('');
}
// a cross section on its own sheet (the same frame and title block as the plans): existing and design surfaces, cut / fill hatching, lot boundaries and a band of levels
// drainage long sections on an A1 sheet, laid out as a civil long section set: each line side by side (LINE 1, LINE 2 …), each with its pits named in circles over a table
// of the structures (description, size, grate / lid class), the profile at a standard horizontal scale and a vertical exaggeration (H 1:1000 V 1:100 …) – existing
// surface thin grey dashed, design surface heavy black, pits heavy blue, pipes blue, the hydraulic grade line dashed, each called out – and under it a table with a
// column for each pipe: size, class and bedding; grade and slope; full and part full velocity; flow and capacity; hydraulic grade, depth to invert and invert at each
// end; design (existing) surface level, setout coordinates and chainage at each pit. Thin grey lines tie each pit in the profile to its column in the tables.
// runs: [{ pits, pipes, ground, design, walls, aep }]
const LS_BLUE = '#0038ff';
const LS_GAP = 24, LS_HS = [100, 200, 250, 500, 750, 1000, 1250, 1500, 2000, 2500, 5000, 10000];   // the gap between the lines on a long section sheet (mm); the horizontal scales
// one scale for every long section: the smallest standard horizontal scale every line fits at, and the largest vertical exaggeration every line fits at (V a whole number)
function drnLsScale(meas) {
  const needs = meas.flatMap(r => r.needs || []), hAvail = Math.min(...meas.map(r => r.hAvail).filter(v => v > 0)); if (!needs.length || !isFinite(hAvail)) return null;
  const Dh = needs.reduce((a, n) => Math.max(a, n.Dh), LS_HS[0]), ex = [10, 5, 4, 2, 1].find(e => Number.isInteger(Dh / e) && needs.every(n => n.zr * 1000 * e / Dh <= hAvail)) || 1;
  return { Dh, ex };
}
function drnLsSheetSvg(model, o, runs, info) {
  o = o || {}; info = info || {}; PG.setMode(o.planType, o.frame, o.sideTable); setTS(o); PG.vp = null;
  const OB = PG.outer, M = PG.customTB && PG.mode === 'sketch' ? PG.customTB.map : PG.modes[PG.mode].map, R = [], f = v => f2(v), GR = '#8a8a8a';
  runs = (runs || []).filter(r => r && r.pits && r.pits.length >= 2); if (!runs.length) return null;
  const notesW = 128, labW = 74, gapW = LS_GAP, avail = M.w - notesW - 10, nCols = runs.reduce((a, r) => a + r.pipes.length, 0), colW = Math.max(13, Math.min(25, (avail - labW - gapW * (runs.length - 1)) / Math.max(1, nCols)));
  const yC = M.y + 20, rC = 6.2, yT0 = M.y + 31, hDesc = 46, hCls = 15, yT1 = yT0 + hDesc + hCls;
  const rows = [['PIPE SIZE (mm)|PIPE CLASS|BEDDING SUPPORT TYPE', 22, 'pipe'], ['PIPE GRADE (%)|PIPE SLOPE (1 in X)', 15, 'grade'], ['FULL PIPE FLOW VELOCITY (m/s)|PART FULL FLOW VELOCITY (m/s)', 15, 'vel'], ['PIPE FLOW (L/s)|CAPACITY FLOW (L/s)', 15, 'flow'],
    ['HYDRAULIC GRADE LEVEL (m)', 15, 'hgl'], ['DEPTH TO INVERT (m)', 15, 'dep'], ['PIPE INVERT LEVEL (m)', 15, 'il'], ['DESIGN SURFACE LEVEL|(EXISTING SURFACE LEVEL)', 15, 'sl'], ['SETOUT COORDINATES', 25, 'xy'], ['CHAINAGE', 15, 'ch']];
  const tblH = rows.reduce((a, r) => a + r[1], 0), yB0 = M.y + M.h - tblH - 22, yB1 = yB0 + tblH, pTop = yT1 + 20, pBot = yB0 - 20;
  R.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${PG.W} ${PG.H}" width="841mm" height="594mm" font-family="Arial Narrow, Arial, Helvetica, sans-serif">`, `<rect width="${PG.W}" height="${PG.H}" fill="#fff"/>`);
  const g = ['<g data-layer="PR-DRAINAGE-LONG-SECTION" fill="#000">'], rot = (x, y, t, fs, anchor) => `<text transform="translate(${f(x)} ${f(y)}) rotate(-90)" text-anchor="${anchor || 'end'}" font-size="${f(fs)}">${esc(t)}</text>`;
  const arrow = (x0, x1, y) => { const h = 1.6, w = 0.55; return `<path d="M${f(x0 + h)} ${f(y)}H${f(x1 - h)}" stroke="${GR}" stroke-width="0.18"/><path d="M${f(x0)} ${f(y)}l${h} ${-w}v${2 * w}Z M${f(x1)} ${f(y)}l${-h} ${-w}v${2 * w}Z" fill="${GR}"/>`; };
  const fmt = (v, d) => v == null || !isFinite(v) ? '–' : (+v).toFixed(d);
  let xCur = M.x + 6; const needs = []; let mAvail = 0;
  runs.forEach((run, ri) => {
    const pits = run.pits, pipes = run.pipes, first = ri === 0, xL = xCur, x0 = first ? xL + labW : xL, xc = i => x0 + i * colW, xEnd = xc(pipes.length);
    const ch = [0]; for (let i = 0; i < pipes.length; i++) ch.push(ch[i] + (pipes[i].len || 0)); const total = Math.max(1, ch[ch.length - 1]);
    let zlo = Infinity, zhi = -Infinity; const zz = v => { if (v != null && isFinite(v)) { zlo = Math.min(zlo, v); zhi = Math.max(zhi, v); } };
    for (const p of pits) { zz(p.sl); zz(p.zDes); zz(p.zEx); } for (const q of pipes) { zz(q.usIL); zz(q.dsIL); zz(q.hUs); zz(q.hDs); } for (const q of run.ground || []) zz(q[1]); for (const q of run.design || []) if (q[1] != null) zz(q[1]);
    if (!isFinite(zlo)) { zlo = 0; zhi = 1; }
    const span = xEnd - x0, DhNeed = LS_HS.find(d => total * 1000 / d <= span) || 10000, VX = [10, 5, 4, 2, 1], hAvail = pBot - pTop, zDat = Math.floor((zlo - 0.3) * 100) / 100;
    if (info.measure) { needs.push({ Dh: DhNeed, zr: zhi + 0.2 - zDat }); mAvail = hAvail; return; }   // only what this line needs (for one scale over every long section)
    const SC = info.scale && info.scale.Dh >= DhNeed ? info.scale : null, Dh = SC ? SC.Dh : DhNeed, kx = 1000 / Dh;   // the scale every long section is drawn at (worked out over all the sheets)
    let ex = SC ? SC.ex : VX.find(e => (zhi + 0.2 - zDat) * 1000 * e / Dh <= hAvail) || 1, Dv = Dh / ex; if (Dv !== Math.round(Dv)) { ex = 5; Dv = Dh / 5; } const kz = 1000 / Dv;
    const X = c => x0 + c * kx, Y = z => pBot - (z - zDat) * kz;
    // pit circles and the structure table
    pits.forEach((p, i) => { const x = xc(i); g.push(`<circle cx="${f(x)}" cy="${f(yC)}" r="${f(rC)}" fill="#fff" stroke="#000" stroke-width="0.3"/><text x="${f(x)}" y="${f(yC + 1.55)}" text-anchor="middle" font-size="4.2">${esc(p.name)}</text>`); });
    g.push(`<path d="M${f(xL)} ${f(yT0)}H${f(xEnd)}V${f(yT1)}H${f(xL)}Z M${f(xL)} ${f(yT0 + hDesc)}H${f(xEnd)}" fill="none" stroke="${GR}" stroke-width="0.25"/>`);
    for (let i = 0; i <= pipes.length; i++) g.push(`<path d="M${f(xc(i))} ${f(yT0)}V${f(yT1)}" stroke="${GR}" stroke-width="0.2"/>`);
    if (first) g.push(`<text x="${f(xL + 3)}" y="${f(yT0 + hDesc / 2 - 0.4)}" font-size="3.3">STRUCTURE</text><text x="${f(xL + 3)}" y="${f(yT0 + hDesc / 2 + 3.8)}" font-size="3.3">DESCRIPTION</text><text x="${f(xL + 3)}" y="${f(yT0 + hDesc + hCls / 2 + 1.2)}" font-size="3.3">GRATE/LID CLASS</text>`);
    pits.forEach((p, i) => { const last = i === pits.length - 1, x = last ? xc(i) - 0.9 : xc(i) + 2.7, fs = 2.3, step = 2.9, d = p.desc || {}, L = d.lines || [], D = d.dims || [];
      const lines = []; for (const t of L) { const words = String(t).split(/\s+/); let ln = ''; for (const w of words) { const tr = ln ? ln + ' ' + w : w; if (helvW(tr, fs) > hDesc - 16 && ln) { lines.push(ln); ln = w; } else ln = tr; } if (ln) lines.push(ln); }
      const xs = last ? -1 : 1; lines.slice(0, 4).forEach((t, j) => g.push(rot(x + xs * j * step, yT0 + 1.6, t, fs, 'end')));
      D.forEach((t, j) => g.push(rot(x + xs * j * step, yT0 + hDesc - 1.2, t, fs, 'start')));
      g.push(rot(last ? xc(i) - 0.9 : xc(i) + 2.7, yT0 + hDesc + 1.4, p.lid || 'CLASS TBC', 2.2, 'end')); });
    // the profile: grey ties from the tables to each pit, then the lines
    pits.forEach((p, i) => { const xp = X(ch[i]), xt = xc(i), ilMin = Math.min(p.ilIn != null ? p.ilIn : Infinity, p.ilOut != null ? p.ilOut : Infinity), zt = p.sl != null ? p.sl : zhi, zb = isFinite(ilMin) ? ilMin : zlo;
      g.push(`<path d="M${f(xt)} ${f(yT1)}V${f(yT1 + 5)}L${f(xp)} ${f(yT1 + 14)}V${f(Y(zt))}M${f(xp)} ${f(Y(zb))}V${f(yB0 - 14)}L${f(xt)} ${f(yB0 - 5)}V${f(yB0)}" fill="none" stroke="${GR}" stroke-width="0.18"/>`); });
    if ((run.ground || []).length > 1) g.push(`<path d="M${run.ground.map(q => f(X(q[0])) + ' ' + f(Y(q[1]))).join('L')}" fill="none" stroke="#9a9a9a" stroke-width="0.2" stroke-dasharray="1.4 0.9"/>`);
    let dpath = ''; { let pen = false; for (const q of run.design || []) { if (q[1] == null) { pen = false; continue; } dpath += (pen ? 'L' : 'M') + f(X(q[0])) + ' ' + f(Y(q[1])); pen = true; } } if (dpath) g.push(`<path d="${dpath}" fill="none" stroke="#000" stroke-width="0.6" stroke-linejoin="round"/>`);
    pipes.forEach((q, i) => { if (q.usIL == null || q.dsIL == null) return; const a = X(ch[i]), b = X(ch[i + 1]), d = (q.dia || 375) / 1000; g.push(`<path d="M${f(a)} ${f(Y(q.usIL))}L${f(b)} ${f(Y(q.dsIL))}M${f(a)} ${f(Y(q.usIL + d))}L${f(b)} ${f(Y(q.dsIL + d))}" stroke="${LS_BLUE}" stroke-width="0.25" fill="none"/>`); });
    let hpath = ''; pipes.forEach((q, i) => { if (q.hUs == null || q.hDs == null) return; hpath += 'M' + f(X(ch[i])) + ' ' + f(Y(q.hUs)) + 'L' + f(X(ch[i + 1])) + ' ' + f(Y(q.hDs)); }); if (hpath) g.push(`<path d="${hpath}" fill="none" stroke="#000" stroke-width="0.3" stroke-dasharray="2.6 1.4"/>`);
    pits.forEach((p, i) => { const x = X(ch[i]), ilMin = Math.min(p.ilIn != null ? p.ilIn : Infinity, p.ilOut != null ? p.ilOut : Infinity); if (p.sl == null || !isFinite(ilMin)) return; g.push(`<path d="M${f(x)} ${f(Y(p.sl))}V${f(Y(ilMin - 0.05))}" stroke="${LS_BLUE}" stroke-width="0.9"/>`); });
    for (const w of run.walls || []) if (w.zt != null && w.zb != null) g.push(`<path d="M${f(X(w.c))} ${f(Y(Math.max(w.zt, w.zb)))}V${f(Y(Math.min(w.zt, w.zb)))}" stroke="#0057b8" stroke-width="0.9"/>`);
    // the callouts for the lines, boxed, off the downstream end; each can be dragged (the box) and its leader slid along its line (the dot at its end): the moves are kept on the long section's entry (state.drnLs[].co)
    { const lv = (P, cc) => { for (let i = 1; i < P.length; i++) if (P[i][0] >= cc && P[i - 1][1] != null && P[i][1] != null) { const t = (cc - P[i - 1][0]) / ((P[i][0] - P[i - 1][0]) || 1); return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t; } return null; };
      const hz = cc => { let i = 0; while (i < pipes.length - 1 && ch[i + 1] < cc) i++; const q = pipes[i]; if (!q || q.hUs == null || q.hDs == null) return null; const t = (cc - ch[i]) / ((q.len || 1)); return q.hUs + (q.hDs - q.hUs) * Math.max(0, Math.min(1, t)); };
      const items = [], CO = run.co || {}, ed = !!info.edit, pts = P => P.filter(q => q[1] != null).map(q => f(X(q[0])) + ',' + f(Y(q[1]))).join(' ');
      if (dpath) items.push(['DESIGN SURFACE', 'des', total * 0.85, c => lv(run.design, c), () => { let o = ''; for (const q of run.design || []) { if (q[1] == null) { o += ' |'; continue; } o += ' ' + f(X(q[0])) + ',' + f(Y(q[1])); } return o.trim(); }]);
      if ((run.ground || []).length > 1) items.push(['EXISTING SURFACE', 'ex', total * 0.8, c => lv(run.ground, c), () => pts(run.ground)]);
      if (hpath) items.push([(run.aep || 'DESIGN STORM') + ' HGL', 'hgl', total * 0.75, hz, () => pipes.map((q, i) => q.hUs == null || q.hDs == null ? '|' : f(X(ch[i])) + ',' + f(Y(q.hUs)) + ' ' + f(X(ch[i + 1])) + ',' + f(Y(q.hDs)) + ' |').join(' ')]);
      const bx = Math.min(xEnd + 2, X(total) + 14), by0 = Math.max(pTop + 4, Y(zhi) - 18); let j = 0;
      for (const [t, kd, c0, zf, lineF] of items) { const mv = CO[kd] || {}, d = Array.isArray(mv.d) && mv.d.length === 2 && mv.d.every(isFinite) ? mv.d : [0, 0];
        let cc = mv.c != null && isFinite(+mv.c) ? Math.max(0, Math.min(total, +mv.c)) : c0, z = zf(cc); if (z == null && cc !== c0) { cc = c0; z = zf(cc); } if (z == null) continue;
        const px = X(cc), py = Y(z), y = by0 + (j++) * 6.2 + d[1], x = bx + d[0], w = helvW(t, 2.6) + 2.4, left = x + w / 2 >= px, ex = left ? x : x + w, sx = left ? ex - 6 : ex + 6;
        g.push(`<g class="lsco"${ed && run.lsId ? ` data-k="${esc(run.lsId + '|' + kd)}" data-x0="${f(x0)}" data-kx="${kx.toFixed(5)}" data-cl="${f(X(0))},${f(X(total))}" data-px="${f(px)}" data-py="${f(py)}" data-x="${f(x)}" data-y="${f(y)}" data-w="${f(w)}" data-line="${lineF()}"` : ''}><path class="lscl" d="M${f(px)} ${f(py)}L${f(sx)} ${f(y)}H${f(ex)}" fill="none" stroke="#000" stroke-width="0.18"/><g class="lscb"><rect x="${f(x)}" y="${f(y - 2.4)}" width="${f(w)}" height="4.8" fill="#fff" stroke="#000" stroke-width="0.2"/><text x="${f(x + 1.2)}" y="${f(y + 0.95)}" font-size="2.6">${esc(t)}</text></g>`
          + (ed && run.lsId ? `<circle class="lsct" cx="${f(px)}" cy="${f(py)}" r="1.6" fill="#a4532c" fill-opacity="0"/>` : '') + '</g>'); } }
    // the table under it
    if (first) g.push(`<text x="${f(xL + 3)}" y="${f(yB0 - 3)}" font-size="3.3">DATUM RL ${zDat.toFixed(2)}</text>`); else g.push(`<text x="${f(xL + 1.5)}" y="${f(yB0 - 3)}" font-size="3.3">RL ${zDat.toFixed(2)}</text>`);
    g.push(`<path d="M${f(xL)} ${f(yB0)}H${f(xEnd)}V${f(yB1)}H${f(xL)}Z" fill="none" stroke="${GR}" stroke-width="0.25"/>`); for (let i = 0; i <= pipes.length; i++) g.push(`<path d="M${f(xc(i))} ${f(yB0)}V${f(yB1)}" stroke="${GR}" stroke-width="0.2"/>`);
    let y = yB0; for (const [lab, h, k] of rows) {
      if (y > yB0) g.push(`<path d="M${f(xL)} ${f(y)}H${f(xEnd)}" stroke="${GR}" stroke-width="0.25"/>`);
      if (first) { const L = lab.split('|'), lh = 3.9, y0 = y + h / 2 - (L.length - 1) * lh / 2 + 1.15; L.forEach((t, j) => g.push(`<text x="${f(xL + 3)}" y="${f(y0 + j * lh)}" font-size="3.1">${esc(t)}</text>`)); }
      const mid = i => (xc(i) + xc(i + 1)) / 2, pair = (i, a, b) => { g.push(`<text x="${f(mid(i))}" y="${f(y + h / 2 - 1.6)}" text-anchor="middle" font-size="2.5">${esc(a)}</text>`, arrow(xc(i) + 0.3, xc(i + 1) - 0.3, y + h / 2 + 0.2), `<text x="${f(mid(i))}" y="${f(y + h / 2 + 3.6)}" text-anchor="middle" font-size="2.5">${esc(b)}</text>`); };
      pipes.forEach((q, i) => { const S = q.grade != null && q.grade > 0 ? q.grade : null, us = pits[i], ds = pits[i + 1];
        if (k === 'pipe') { const t1 = (q.dia || 375) + 'mm Ø', t2 = q.cls || String(q.mat || 'RCP').replace(/^UPVC$/i, 'uPVC'), t3 = q.bed || ''; g.push(`<text x="${f(mid(i))}" y="${f(y + 5.4)}" text-anchor="middle" font-size="2.5">${esc(t1)}</text>`, arrow(xc(i) + 0.3, xc(i + 1) - 0.3, y + 7.4), `<text x="${f(mid(i))}" y="${f(y + 12)}" text-anchor="middle" font-size="2.5">${esc(t2)}</text><text x="${f(mid(i))}" y="${f(y + 17.4)}" text-anchor="middle" font-size="2.5">${esc(t3)}</text>`); }
        else if (k === 'grade') pair(i, S ? (S * 100).toFixed(2) + '%' : '–', S ? '1:' + (1 / S).toFixed(2) : '–');
        else if (k === 'vel') pair(i, fmt(q.Vf, 2), fmt(q.V, 2));
        else if (k === 'flow') pair(i, q.Q != null ? String(Math.round(q.Q * 1000)) : '–', q.Qcap != null ? String(Math.round(q.Qcap * 1000)) : '–');
        else if (k === 'hgl' || k === 'dep' || k === 'il') { const a = k === 'hgl' ? q.hUs : k === 'il' ? q.usIL : (us.sl != null && q.usIL != null ? us.sl - q.usIL : null), b = k === 'hgl' ? q.hDs : k === 'il' ? q.dsIL : (ds.sl != null && q.dsIL != null ? ds.sl - q.dsIL : null);
          g.push(rot(xc(i) + 2.6, y + 1.2, fmt(a, 3), 2.5), rot(xc(i + 1) - 0.8, y + 1.2, fmt(b, 3), 2.5)); }
        else if (k === 'ch') g.push(`<text x="${f(mid(i))}" y="${f(y + h / 2 + 1)}" text-anchor="middle" font-size="2.5">${(q.len || 0).toFixed(3)}</text>`); });
      if (k === 'sl' || k === 'xy' || k === 'ch') pits.forEach((p, i) => { const last = i === pits.length - 1, xa = last ? xc(i) - 0.8 - 2.9 : xc(i) + 2.6, xb = xa + 2.9;
        if (k === 'sl') { const d = p.zDes != null ? p.zDes.toFixed(3) : (p.sl != null ? p.sl.toFixed(3) : '–'), e = p.zEx != null ? '(' + p.zEx.toFixed(3) + ')' : ''; g.push(rot(xa, y + 1.2, d, 2.4)); if (e) g.push(rot(xb, y + 1.2, e, 2.4)); }
        else if (k === 'xy') g.push(rot(xa, y + 1.2, (+p.x).toFixed(3) + ' E', 2.4), rot(xb, y + 1.2, (+p.y).toFixed(3) + ' N', 2.4));
        else g.push(rot(last ? xc(i) - 0.8 : xc(i) + 2.6, y + 1.2, ch[i].toFixed(3), 2.4)); });
      y += h; }
    const tt = String(run.title || ('LINE ' + (ri + 1))).toUpperCase(), cx = (xL + xEnd) / 2 + (first ? labW / 2 : 0), sc = 'SCALE:   H 1:' + Dh + '   V 1:' + Dv;
    g.push(`<text x="${f(cx)}" y="${f(yB1 + 8)}" text-anchor="middle" font-size="5">${esc(tt)}</text><text x="${f(cx)}" y="${f(yB1 + 12.6)}" text-anchor="middle" font-size="2.6">${sc}</text>`);
    run._Dh = Dh; xCur = xEnd + gapW; });
  if (info.measure) return { needs, hAvail: mAvail };
  g.push('</g>'); R.push(g.join(''));
  // notes on the right
  { const kx0 = M.x + M.w - notesW, ky0 = M.y + 14, wrapW = notesW - 8, k = ['<g data-layer="PR-SECTION-TEXT" fill="#000" font-size="2.5">']; let y = ky0;
    k.push(`<text x="${f(kx0)}" y="${f(y)}" font-size="3.6">STORMWATER LONG SECTION NOTES</text><path d="M${f(kx0)} ${f(y + 1)}H${f(kx0 + helvW('STORMWATER LONG SECTION NOTES', 3.6))}" stroke="#000" stroke-width="0.25"/>`); y += 7;
    (info.notes || []).forEach((t, j) => { const words = String(t).toUpperCase().split(/\s+/), lines = []; let ln = (j + 1) + '.'; for (const w of words) { const tr = ln + ' ' + w; if (helvW(tr, 2.5) > wrapW - 4 && ln.length > 3) { lines.push(ln); ln = w; } else ln = tr; } lines.push(ln);
      lines.forEach((l, q) => { k.push(`<text x="${f(kx0 + (q ? 4 : 0))}" y="${f(y)}">${esc(l)}</text>`); y += 3.6; }); y += 1.2; });
    k.push('</g>'); R.push(k.join('')); }
  const T = Object.assign({}, model.titles || {}, { sheet: info.sheet || 'STORMWATER DRAINAGE LONG SECTIONS', dwgno: info.dwgno != null ? info.dwgno : (model.titles || {}).dwgno }), Dt = runs[0]._Dh || 1000;
  if (PG.clean) R.push(`<rect data-layer="EX-SHEET-BORDER" x="${OB.x}" y="${OB.y}" width="${OB.w}" height="${OB.h}" fill="none" stroke="#000" stroke-width="0.75"/>`);
  else R.push(PG.customTB ? customTbSvg(T, Dt, false) : pbgSvgBlock(T, Dt, false));
  R.push('</svg>'); return { svg: R.join('\n') };
}
// how many lines go on each long section sheet: side by side while their pipe columns fit (the first line on a sheet has the row labels)
function drnLsPack(counts, model, o) {
  PG.setMode((o || {}).planType, (o || {}).frame, (o || {}).sideTable); const M = PG.customTB && PG.mode === 'sketch' ? PG.customTB.map : PG.modes[PG.mode].map, avail = M.w - 128 - 10, packs = []; let cur = [], w = 0;
  counts.forEach((n, i) => { const need = (cur.length ? LS_GAP : 74) + n * 22; if (cur.length && w + need > avail) { packs.push(cur); cur = []; w = 0; } w += cur.length ? need : 74 + n * 22; cur.push(i); }); if (cur.length) packs.push(cur); return packs;
}
function sectionSheetSvg(model, o, secs, profs, info) {
  // a sheet of up to four sections, spaced evenly down the sheet at one scale, in the usual civil style: proposed finished surface heavy black, existing surface grey dashed,
  // cut and fill as pale tints, RL tags on upright leaders at the main changes of grade, grades along the design, a dash-dot datum line at its true level, and under each section
  // its title with the section marker (the letter over the drawing number of the sheet it was drawn on); the legend and notes in a column on the left; the band of levels is optional
  o = o || {}; if (!Array.isArray(secs)) { secs = [secs]; profs = [profs]; } info = info || {};
  PG.setMode(o.planType, o.frame, o.sideTable); setTS(o); PG.vp = null;
  const OB = PG.outer, M = PG.customTB && PG.mode === 'sketch' ? PG.customTB.map : PG.modes[PG.mode].map, R = [], f = v => f2(v);
  const CUT = CF_CUT, FILL = CF_FILL, DASH_EX = '3 1.6', DASH_DAT = '14 4 0.25 4', colW = 96, n = secs.length, slotH = M.h / Math.max(1, n), anyDes = profs.some(p => p.pts.some(q => q[2] != null));
  R.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${PG.W} ${PG.H}" width="841mm" height="594mm" font-family="Arial, Helvetica, sans-serif">`);
  R.push(`<rect width="${PG.W}" height="${PG.H}" fill="#fff"/>`);
  const box = j => ({ x: M.x + colW, y: M.y + (n - 1 - j) * slotH, w: M.w - colW - 6, h: slotH });   // the first section at the bottom of the sheet, the next ones above it
  function one(sec, prof, B, Dfix) {
    if (prof.pts.some(p => p[2] != null)) prof = Object.assign({}, prof, { pts0: prof.pts, pts: designToGround(prof.pts, (prof.walls || []).map(w => w.c)) });   // the design runs on to meet the existing ground
    const des = prof.pts.some(p => p[2] != null), L = prof.L || 1, PV = prof.paves || [], pvD = c => { let d = 0; for (const v of PV) if (c >= v.c0 - 1e-6 && c <= v.c1 + 1e-6) d = Math.max(d, v.d); return d; };
    const zs = []; for (const p of prof.pts) { if (p[1] != null) zs.push(p[1]); if (p[2] != null) zs.push(p[2]); } for (const pp of prof.pipes || []) zs.push(pp.il - 0.6);   // room for the pipe callouts below the pipes
    const z0 = zs.length ? Math.min(...zs) : 0, z1 = zs.length ? Math.max(...zs) : 1, zr = Math.max(0.5, z1 - z0);
    const band = !!sec.band, rowH = 15, rows = band ? [['EXISTING SURFACE RL', 1]].concat(des ? [['DESIGN SURFACE RL', 2], ['CUT (–) / FILL (+)', 3]] : []).concat([['CHAINAGE', 0]]) : [], bandH = rows.length * rowH + (band ? 4 : 0), labW = band ? 46 : 0, titleH = 22, topM = 34;
    const wAv = B.w - 20 - labW - (band ? 14 : 0), hAv = B.h - bandH - titleH - topM - 4;
    let D = SCALES.find(s => L * 1000 / s <= wAv) || SCALES[SCALES.length - 1];
    while (zr * 1.3 * 1000 / D + 16 > hAv && D < SCALES[SCALES.length - 1]) { const k = SCALES.indexOf(D); D = SCALES[k + 1] || D * 2; }   // true scale: no vertical exaggeration
    if (Dfix == null) return D; D = Dfix;
    const kx = 1000 / D, kz = kx, gw = L * kx;
    const zst = zr <= 2 ? 0.25 : zr <= 5 ? 0.5 : zr <= 12 ? 1 : zr <= 30 ? 2 : 5, zDat = Math.floor((z0 - Math.max(0.3, 12 / kz)) / zst) * zst,   // the datum line: a round level at least 12 mm below the lowest point, drawn at its true level
      zTop = Math.ceil((z1 + Math.max(0.3, zr * 0.15)) / zst) * zst, gh = (zTop - zDat) * kz;
    const blockW = labW + (band ? 14 : 0) + gw, blockH = topM + gh + bandH + titleH, X0 = B.x + (B.w - blockW) / 2 + labW + (band ? 14 : 0), Yt = B.y + Math.max(2, (B.h - blockH) / 2) + topM, Yb = Yt + gh, Yd = Yb;
    const X = c => X0 + c * kx, Y = z => Yb - (z - zDat) * kz;
    const lv = (ch, k) => { const P = prof.pts; if (!P.length) return null; if (ch <= 0) return P[0][k]; if (ch >= L) return P[P.length - 1][k]; let lo = 0, hi = P.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m][0] <= ch) lo = m; else hi = m; } const a = P[lo], b = P[hi]; if (a[k] == null || b[k] == null) return a[k] == null ? b[k] : a[k]; return a[k] + (b[k] - a[k]) * (ch - a[0]) / ((b[0] - a[0]) || 1); };
    const stp = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 500].find(s => s * kx >= 8) || 1000, ch = []; for (let c = 0; c < L - stp * 0.35; c += stp) ch.push(+c.toFixed(3)); ch.push(+L.toFixed(3));
    for (const b of prof.bdy) if (!ch.some(c => Math.abs(c - b) < stp * 0.3)) ch.push(b); ch.sort((a, b) => a - b);
    // cut and fill between the lines: pale tints
    if (des) { const dC = [], dF = [], P = prof.pts, poly = (p, q) => 'M' + f(X(p[0])) + ' ' + f(Y(p[1])) + 'L' + f(X(q[0])) + ' ' + f(Y(q[1])) + 'L' + f(X(q[0])) + ' ' + f(Y(q[2])) + 'L' + f(X(p[0])) + ' ' + f(Y(p[2])) + 'Z';
      for (let k = 1; k < P.length; k++) { let a = P[k - 1], b = P[k]; if (a[1] == null || b[1] == null || a[2] == null || b[2] == null) continue; if (PV.length) { a = [a[0], a[1], a[2] - pvD(a[0])]; b = [b[0], b[1], b[2] - pvD(b[0])]; } const da = a[2] - a[1], db = b[2] - b[1];   // (to the underside of any pavement: the earthworks surface)
        if ((da >= 0) === (db >= 0)) (da >= 0 ? dF : dC).push(poly(a, b)); else { const t = da / (da - db), m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; (da >= 0 ? dF : dC).push(poly(a, m)); (db >= 0 ? dF : dC).push(poly(m, b)); } }
      R.push(`<g data-layer="PR-SECTION-CUT-FILL">${dC.length ? `<path d="${dC.join('')}" fill="${CUT}" stroke="${CUT}" stroke-width="0.05"/>` : ''}${dF.length ? `<path d="${dF.join('')}" fill="${FILL}" stroke="${FILL}" stroke-width="0.05"/>` : ''}</g>`); }
    const line = (k, lay, col, w, dash) => { let d = '', pen = false; for (const p of prof.pts) { if (p[k] == null) { pen = false; continue; } d += (pen ? 'L' : 'M') + f(X(p[0])) + ' ' + f(Y(p[k])); pen = true; } if (d) R.push(`<path data-layer="${lay}" d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`); };
    if (des) for (const v of PV) {   // design pavements the section crosses: the pavement's depth under the design surface, hatched, its underside a line (the earthworks surface)
      const top = [], bot = []; for (const p of prof.pts) { if (p[0] < v.c0 - 1e-6 || p[0] > v.c1 + 1e-6 || p[2] == null) continue; top.push([X(p[0]), Y(p[2])]); bot.push([X(p[0]), Y(p[2] - v.d)]); }
      for (const c of [v.c0, v.c1]) { const z = lv(c, 2); if (z == null) continue; const e = [X(c), Y(z)], e2 = [X(c), Y(z - v.d)]; if (c === v.c0) { top.unshift(e); bot.unshift(e2); } else { top.push(e); bot.push(e2); } }
      if (top.length < 2) continue; const poly = top.concat(bot.slice().reverse()), d = 'M' + poly.map(q => f(q[0]) + ' ' + f(q[1])).join('L') + 'Z';
      R.push(`<g data-layer="PR-SECTION-PAVEMENT"><path d="${d}" fill="#fff" stroke="none"/><path d="${hatchPath(poly, 0.8, 45)}" stroke="#000" stroke-width="0.13" fill="none"/><path d="M${bot.map(q => f(q[0]) + ' ' + f(q[1])).join('L')}" fill="none" stroke="#000" stroke-width="0.35"/>`
        + `<path d="M${f(top[0][0])} ${f(top[0][1])}V${f(bot[0][1])}M${f(top[top.length - 1][0])} ${f(top[top.length - 1][1])}V${f(bot[bot.length - 1][1])}" stroke="#000" stroke-width="0.25"/></g>`);
      const mi = Math.floor(top.length / 2), tx = 'PAVEMENT ' + Math.round(v.d * 1000) + 'mm', tw = helvW(tx, 2.2); if (Math.abs(top[top.length - 1][0] - top[0][0]) > tw + 2) R.push(`<text data-layer="PR-SECTION-TEXT" x="${f(top[mi][0])}" y="${f(bot[mi][1] + 3.2)}" text-anchor="middle" font-size="2.2" fill="#000">${tx}</text>`); }
    line(1, 'PR-SECTION-EXISTING', '#7a7a7a', 0.25, DASH_EX); if (des) line(2, 'PR-SECTION-DESIGN', '#000', 0.7);
    // the key points of a surface: the profile simplified (Douglas-Peucker on the levels, 20 mm), so the changes of grade are tagged and each straight run gets one grade
    const keyPts = k => { const P = prof.pts.filter(p => p[k] != null).map(p => [p[0], p[k]]); if (P.length < 3) return P; const tol = 0.02, keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
      const st = [[0, P.length - 1]]; while (st.length) { const [a, b] = st.pop(); let mx = 0, mi = -1; for (let j = a + 1; j < b; j++) { const t = (P[j][0] - P[a][0]) / ((P[b][0] - P[a][0]) || 1), z = P[a][1] + (P[b][1] - P[a][1]) * t, e = Math.abs(P[j][1] - z); if (e > mx) { mx = e; mi = j; } } if (mx > tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
      return P.filter((_, j) => keep[j]); };
    const kp = keyPts(des ? 2 : 1), FS = 2.5;
    // grades along the design (or the existing ground with no design): % to one decimal, batters steeper than 1 in 5 as 1:x; written along the line, above it
    { const g = [`<g data-layer="PR-SECTION-TEXT" font-size="${FS}" fill="#000" text-anchor="middle">`];
      for (let j = 1; j < kp.length; j++) { const a = kp[j - 1], b = kp[j], dx = (b[0] - a[0]) * kx, dy = -(b[1] - a[1]) * kz, sl = Math.hypot(dx, dy); if (sl < 14) continue; const gr = (b[1] - a[1]) / ((b[0] - a[0]) || 1e-9);
        const t = Math.abs(gr) >= 0.2 ? '1:' + (1 / Math.abs(gr)).toFixed(1) : (Math.abs(gr) < 0.0005 ? 0 : gr * 100).toFixed(1) + '%', ang = Math.atan2(dy, dx) * 180 / Math.PI, mx = (X(a[0]) + X(b[0])) / 2, my = (Y(a[1]) + Y(b[1])) / 2, nx = dy / sl, ny = -dx / sl;
        if (helvW(t, FS) > sl * 0.8) continue; g.push(`<text transform="translate(${f(mx + nx * 1.2)} ${f(my + ny * 1.2)}) rotate(${f(ang)})">${t}</text>`); }
      g.push('</g>'); R.push(g.join('')); }
    // RL tags: an upright leader from each key point (and each lot boundary) up past both surfaces, the level written up the leader; low points get their tag below with a short leader
    let tagTop = Infinity; const tagTops = [];
    { const g = [`<g data-layer="PR-SECTION-TEXT" font-size="${FS}" fill="#000">`], kk = des ? 2 : 1, used = [];
      const top = c => { const zz = [lv(c, 1), lv(c, 2)].filter(v => v != null); return Y(zz.length ? Math.max(...zz) : z1); };
      // only the main ones, about 6 to 10: the two ends, then the biggest changes of grade (lot boundaries only if there is room), kept apart on the sheet
      const gOf = (p, q) => (q[1] - p[1]) / ((q[0] - p[0]) || 1e-9), cand = kp.map((p, j) => ({ c: p[0], z: p[1], low: j > 0 && j < kp.length - 1 && p[1] < kp[j - 1][1] && p[1] < kp[j + 1][1], sc: j === 0 || j === kp.length - 1 ? 1e9 : Math.abs(gOf(p, kp[j + 1]) - gOf(kp[j - 1], p)) }));
      for (const b of prof.bdy) { const z = lv(b, kk); if (z != null) cand.push({ c: b, z, bdy: true, sc: 0.004 }); }
    if (des) {   // the top and the toe of every batter: the pad edges, and where the design surface meets the existing ground
      const PP = prof.pts, P0 = prof.pts0 || PP, lv0 = c => { let best = null, bd = Infinity; for (const p of P0) if (p[2] != null && Math.abs(p[0] - c) < bd) { bd = Math.abs(p[0] - c); best = p[2]; } return bd < 2 ? best : lv(c, 2); };
      for (const c of prof.must || []) { const z = lv0(c); if (z != null) cand.push({ c, z, sc: 2e9, must: true }); }   // the pad edges: the top of the batter (or of the wall), from the pad itself
      for (let k = 1; k < PP.length; k++) if ((PP[k - 1][2] == null) !== (PP[k][2] == null)) { const c = PP[k][2] != null ? PP[k][0] : PP[k - 1][0], z = lv(c, 2); if (z != null) cand.push({ c, z, sc: 1e8, must: true }); } }   // the toes: where the design meets the ground
      if (des) for (const c of [0, L]) if (lv(c, 2) == null || !kp.length || Math.abs(X(c) - X(c ? kp[kp.length - 1][0] : kp[0][0])) > 3) { const z = lv(c, 1); if (z != null) cand.push({ c, z, sc: 0.05 }); }   // the ends of the section on the existing ground, where the design stops short
      cand.sort((a, b) => b.sc - a.sc); const MAXT = 10, MINT = 6, gap = Math.max(FS * 1.4, gw / 16), tags = [];
      for (const t of cand) { if (!t.must && tags.length >= MAXT) break; if (!t.must && tags.length >= MINT && t.sc < 0.01) break; if (tags.some(u => Math.abs(X(u.c) - X(t.c)) < (t.must || u.must ? FS * 1.15 : gap))) continue; tags.push(t); }
      tags.sort((a, b) => a.c - b.c);
      for (const t of tags) { const x = X(t.c), y = Y(t.z), txt = 'RL ' + t.z.toFixed(3) + 'm', tw = helvW(txt, FS);
          if (used.some(u => Math.abs(u - x) < FS * 1.15)) continue; used.push(x);
        const yt = Math.min(y - 3, top(t.c) - 4) - tw - 1.5; tagTop = Math.min(tagTop, yt); tagTops.push([x, yt]); g.push(`<line x1="${f(x)}" y1="${f(y - 0.4)}" x2="${f(x)}" y2="${f(yt)}" stroke="#000" stroke-width="0.13"/><text transform="translate(${f(x - 0.7)} ${f(yt + 0.6)}) rotate(-90)" text-anchor="end">${txt}</text>`); }
      g.push('</g>'); R.push(g.join('')); }
    // the lot boundaries it crosses: BDY over a short upright
    // stormwater pipes the section crosses: the pipe at its true size (an ellipse where the section crosses it on the skew), its invert marked, and a callout with its size, material and invert
    for (const pp of prof.pipes || []) { const D = pp.dia / 1000, rx = D / 2 / pp.skew * kx, ry = D / 2 * kz, cx = X(pp.c), cy = Y(pp.il + D / 2), yi = Y(pp.il), t1 = 'Ø' + pp.dia + ' ' + pp.mat + ' STORMWATER', t2 = 'IL ' + pp.il.toFixed(3), tw = Math.max(helvW(t1, FS), helvW(t2, FS)), ly = yi + 9, lx = cx + 6;
      R.push(`<g data-layer="PR-SECTION-PIPES" font-size="${FS}"><ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(Math.max(0.6, rx))}" ry="${f(Math.max(0.6, ry))}" fill="#cfe0ff" stroke="#0050c8" stroke-width="0.35"/><path d="M${f(cx - 0.9)} ${f(yi)}H${f(cx + 0.9)}" stroke="#0050c8" stroke-width="0.25"/>`
        + `<path d="M${f(cx)} ${f(yi + 0.2)}L${f(lx)} ${f(ly)}H${f(lx + tw + 1)}" fill="none" stroke="#000" stroke-width="0.13"/><text x="${f(lx + 0.5)}" y="${f(ly - 0.8)}" fill="#000">${esc(t1)}</text><text x="${f(lx + 0.5)}" y="${f(ly + FS + 0.2)}" fill="#000">${esc(t2)}</text></g>`); }
    // retaining walls the section crosses: a thick blue upright from the lower ground to the top, its height dimensioned beside it (on the low side)
    for (const w of prof.walls || []) { if (w.zt == null || w.zb == null) continue; const x = X(w.c), zt = Math.max(w.zt, w.zb), zb = Math.min(w.zt, w.zb), yt = Y(zt), yb = Y(zb), h = zt - zb; if (h < 0.01) continue;
      const padL = lv(w.c - 0.3, 2) != null && (lv(w.c + 0.3, 2) == null || Math.abs(lv(w.c - 0.3, 2) - zt) < Math.abs((lv(w.c + 0.3, 2) || -1e9) - zt)), sd = padL ? 1 : -1, xd = x + sd * 5, ah = 1.2, aw = 0.4;
      R.push(`<g data-layer="PR-SECTION-WALL"><path d="M${f(x)} ${f(yb)}V${f(yt)}" stroke="#0057b8" stroke-width="0.9" stroke-linecap="butt"/>`
        + `<path d="M${f(x + sd * 0.8)} ${f(yt)}H${f(xd + sd * 1.2)}M${f(x + sd * 0.8)} ${f(yb)}H${f(xd + sd * 1.2)}M${f(xd)} ${f(yt)}V${f(yb)}" stroke="#000" stroke-width="0.13" fill="none"/>`
        + (yb - yt > 2 * ah + 1 ? `<path d="M${f(xd)} ${f(yt)}l${-aw} ${ah}h${2 * aw}ZM${f(xd)} ${f(yb)}l${-aw} ${-ah}h${2 * aw}Z" fill="#000"/>` : '')
        + `<text transform="translate(${f(xd + sd * 1.4 + (sd > 0 ? 1.8 : 0))} ${f((yt + yb) / 2)}) rotate(-90)" text-anchor="middle" font-size="${FS}" fill="#000">RW ${h.toFixed(2)}m</text></g>`); }
    // the subject site: a dimension across its extents above the ground (over the RL tags), with its length
    let yDim = null, sx0 = null, sx1 = null;
    if (prof.site && (prof.site[1] - prof.site[0]) * kx > 8) { sx0 = X(prof.site[0]); sx1 = X(prof.site[1]); let yS = Infinity;
      for (const p of prof.pts) if (p[0] >= prof.site[0] - 1e-6 && p[0] <= prof.site[1] + 1e-6) for (const k of [1, 2]) if (p[k] != null) yS = Math.min(yS, Y(p[k]));
      if (!isFinite(yS)) yS = Yt; yDim = Math.min(yS - 22, ...tagTops.filter(q => q[0] >= sx0 - 1 && q[0] <= sx1 + 1).map(q => q[1] - 4));
      const dl = prof.site[1] - prof.site[0], t = 'SUBJECT SITE ' + dl.toFixed(2) + 'm', ah = 1.8, aw = 0.55, ext = [];
      for (const [c, x] of [[prof.site[0], sx0], [prof.site[1], sx1]]) if (!prof.bdy.some(v => Math.abs(X(v) - x) < 0.6)) { const zz = [lv(c, 1), lv(c, 2)].filter(v => v != null); ext.push(`M${f(x)} ${f((zz.length ? Y(Math.max(...zz)) : yDim + 10) - 1)}V${f(yDim - 1.5)}`); }
      R.push(`<g data-layer="PR-SECTION-DIMENSION" fill="#000" font-size="2.5">${ext.length ? `<path d="${ext.join('')}" fill="none" stroke="#000" stroke-width="0.13"/>` : ''}<path d="M${f(sx0)} ${f(yDim)}H${f(sx1)}" stroke="#000" stroke-width="0.18"/>`
        + `<path d="M${f(sx0)} ${f(yDim)}l${ah} ${-aw}v${2 * aw}ZM${f(sx1)} ${f(yDim)}l${-ah} ${-aw}v${2 * aw}Z" stroke="none"/><text x="${f((sx0 + sx1) / 2)}" y="${f(yDim - 1.2)}" text-anchor="middle">${t}</text></g>`); }
    // the lot boundaries it crosses: a thin dash-dot upright from the ground, BDY written down it near the top (up to the site dimension at the site's own boundaries)
    { const b = ['<g data-layer="PR-SECTION-BOUNDARY" font-size="2.5" fill="#000">'];
      let lastB = -1e9; for (const c of prof.bdy) { const x = X(c); if (x - lastB < 3) continue; lastB = x; const zz = [lv(c, 1), lv(c, 2)].filter(v => v != null), z = zz.length ? Math.max(...zz) : (zDat + zTop) / 2, y = Y(z), onSite = yDim != null && (Math.abs(x - sx0) < 0.6 || Math.abs(x - sx1) < 0.6), yt = onSite ? yDim - 1.5 : y - 20;
        b.push(`<path d="M${f(x)} ${f(y)}V${f(yt)}M${f(x - 1.6)} ${f(y)}H${f(x)}" fill="none" stroke="#555" stroke-width="0.18" stroke-dasharray="5 1.4 0.3 1.4"/><text transform="translate(${f(tagTops.some(q => Math.abs(q[0] - x) < 3.2) ? x + 0.9 : x - 2.7)} ${f(onSite ? yDim + 2 : yt)}) rotate(90)">BDY</text>`); }   // BDY goes on the right of its line where an RL tag is written on the left
      b.push('</g>'); R.push(b.join('')); }
    // the datum line, at its level
    { const xl = X0 - (band ? labW + 12 : 0), dt = 'DATUM RL ' + zDat.toFixed(3), dw = helvW(dt, 3.2, true);
      R.push(`<g data-layer="PR-SECTION-DATUM" fill="#000"><text x="${f(xl)}" y="${f(Yd - 1.4)}" font-size="3.2" font-weight="700">${dt}</text><path d="M${f(xl)} ${f(Yd)}H${f(xl + dw + 1)}" stroke="#000" stroke-width="0.3"/><path d="M${f(xl + dw + 4)} ${f(Yd)}H${f(X0 + gw)}" stroke="#000" stroke-width="0.25" stroke-dasharray="${DASH_DAT}"/></g>`); }
    // the band of levels (optional)
    if (band) { const b = [`<g data-layer="PR-SECTION-BAND" fill="#000" font-size="2.5">`], xl = X0 - labW - 12, xr = X0 + gw, Y0 = Yd + 4;
      rows.forEach(([lb, k], r) => { const y0 = Y0 + r * rowH; b.push(`<path d="M${f(xl)} ${f(y0 + rowH)}H${f(xr)}" stroke="#000" stroke-width="0.25"/><text x="${f(xl + 1.5)}" y="${f(y0 + rowH / 2 + 0.9)}" font-weight="700">${lb}</text>`);
        for (const c of ch) { const ze = lv(c, 1), zd = lv(c, 2), bd = prof.bdy.some(v => Math.abs(v - c) < 1e-6), t = k === 0 ? c.toFixed(2) : k === 1 ? (ze == null ? '–' : ze.toFixed(2)) : k === 2 ? (zd == null ? '–' : zd.toFixed(2)) : (ze != null && zd != null ? (zd - ze >= 0 ? '+' : '–') + Math.abs(zd - ze).toFixed(2) : '–');
          b.push(`<text transform="translate(${f(X(c) + 0.9)} ${f(y0 + rowH - 2.6)}) rotate(-90)"${bd ? ' font-weight="700"' : ''}>${t}</text>`); } });
      b.push(`<path d="M${f(xl)} ${f(Y0)}H${f(xr)}M${f(xl)} ${f(Y0)}V${f(Y0 + bandH)}M${f(xr)} ${f(Y0)}V${f(Y0 + bandH)}M${f(X0)} ${f(Y0)}V${f(Y0 + bandH)}" stroke="#000" stroke-width="0.25" fill="none"/>`);
      for (const c of ch) b.push(`<path d="M${f(X(c))} ${f(Y0)}v1.5M${f(X(c))} ${f(Y0 + bandH)}v-1.5" stroke="#000" stroke-width="0.18"/>`);
      b.push('</g>'); R.push(b.join('')); }
    // title: SECTION over the scale, beside the section marker (the letter over the drawing number of the sheet the section line is drawn on)
    { const ty = Yd + bandH + 12, cx = X0 + gw / 2, sc = 'SCALE 1:' + D, tw = Math.max(helvW('SECTION', 6), helvW(sc, 3.6)) + 2, r = 6, x1 = cx - (tw + 4 + 2 * r) / 2, mx = x1 + tw + 4 + r, no = String((info.froms && info.froms[secs.indexOf(sec)]) || info.from || 'SK001'), nfs = Math.min(3, 1.5 * r / Math.max(0.1, helvW(no, 1, true)));
      R.push(`<g data-layer="PR-SECTION-TEXT" fill="#000"><text x="${f(x1)}" y="${f(ty - 1.5)}" font-size="6">SECTION</text><path d="M${f(x1)} ${f(ty)}H${f(mx - r)}" stroke="#000" stroke-width="0.3"/><text x="${f(x1)}" y="${f(ty + 5)}" font-size="3.6">${sc}</text>
<circle cx="${f(mx)}" cy="${f(ty)}" r="${r}" fill="#fff" stroke="#000" stroke-width="0.35"/><path d="M${f(mx - r)} ${f(ty)}H${f(mx + r)}" stroke="#000" stroke-width="0.3"/><text x="${f(mx)}" y="${f(ty - 1.3)}" text-anchor="middle" font-size="5">${esc(sec.name)}</text><text x="${f(mx)}" y="${f(ty + 1.2 + nfs * 0.85)}" text-anchor="middle" font-size="${f(nfs)}" font-weight="700">${esc(no)}</text></g>`); }
    return { id: sec.id, X0, Yb, kx, kz, zDat, L, Yt, pts: prof.pts, des, paves: PV };
  }
  // one scale for the sheet: the smallest that fits every section in its place
  const Ds = secs.map((sec, j) => one(sec, profs[j], box(j))), D = Math.max(...Ds), maps = secs.map((sec, j) => one(sec, profs[j], box(j), D));
  // legend and notes (a column on the left of the drawing area)
  { const kx0 = M.x + 8, ky0 = M.y + 12, wrapW = colW - 14, k = [`<g data-layer="PR-SECTION-TEXT" fill="#000" font-size="2.5">`]; let y = ky0;
    k.push(`<text x="${f(kx0)}" y="${f(y)}" font-size="3.5">LEGEND</text><path d="M${f(kx0)} ${f(y + 0.9)}H${f(kx0 + helvW('LEGEND', 3.5))}" stroke="#000" stroke-width="0.25"/>`); y += 7;
    const it = (sym, t) => { k.push(sym(y - 0.9) + `<text x="${f(kx0 + 20)}" y="${f(y)}">${t}</text>`); y += 5; };
    if (anyDes) it(yy => `<line x1="${f(kx0)}" y1="${f(yy)}" x2="${f(kx0 + 16)}" y2="${f(yy)}" stroke="#000" stroke-width="0.7"/>`, 'PROPOSED FINISHED SURFACE');
    it(yy => `<line x1="${f(kx0)}" y1="${f(yy)}" x2="${f(kx0 + 16)}" y2="${f(yy)}" stroke="#7a7a7a" stroke-width="0.25" stroke-dasharray="${DASH_EX}"/>`, 'EXISTING SURFACE');
    it(yy => `<line x1="${f(kx0)}" y1="${f(yy)}" x2="${f(kx0 + 16)}" y2="${f(yy)}" stroke="#000" stroke-width="0.25" stroke-dasharray="6 4.6 0.25 4.6"/>`, 'DATUM LINE');
    if (anyDes) { it(yy => `<rect x="${f(kx0 + 1.5)}" y="${f(yy - 1.8)}" width="13" height="3.6" fill="${CUT}" stroke="#000" stroke-width="0.18"/>`, 'AREA OF CUT'); y += 0.6;
      it(yy => `<rect x="${f(kx0 + 1.5)}" y="${f(yy - 1.8)}" width="13" height="3.6" fill="${FILL}" stroke="#000" stroke-width="0.18"/>`, 'AREA OF FILL'); }
    if (profs.some(p => p.pipes && p.pipes.length)) it(yy => `<ellipse cx="${f(kx0 + 8)}" cy="${f(yy)}" rx="2" ry="2" fill="#cfe0ff" stroke="#0050c8" stroke-width="0.35"/>`, 'STORMWATER PIPE CROSSING (SIZE, MATERIAL, INVERT)');
    y += 3; k.push(`<text x="${f(kx0)}" y="${f(y)}" font-size="3.5">NOTES</text><path d="M${f(kx0)} ${f(y + 0.9)}H${f(kx0 + helvW('NOTES', 3.5))}" stroke="#000" stroke-width="0.25"/>`); y += 6;
    (info.notes || []).forEach((t, j) => { const words = String(t).toUpperCase().split(/\s+/), lines = []; let ln = (j + 1) + '.';
      for (const w of words) { const tr = ln + ' ' + w; if (helvW(tr, 2.5) > wrapW - 4 && ln.length > 3) { lines.push(ln); ln = w; } else ln = tr; } lines.push(ln);
      lines.forEach((l, q) => { k.push(`<text x="${f(kx0 + (q ? 4 : 0))}" y="${f(y)}">${esc(l)}</text>`); y += 3.6; }); y += 1; });
    k.push('</g>'); R.push(k.join('')); }
  const T = Object.assign({}, model.titles || {}, { sheet: info.title || 'SECTIONS', dwgno: info.dwgno != null ? info.dwgno : (model.titles || {}).dwgno });
  if (PG.clean) R.push(`<rect data-layer="EX-SHEET-BORDER" x="${OB.x}" y="${OB.y}" width="${OB.w}" height="${OB.h}" fill="none" stroke="#000" stroke-width="0.75"/>`);
  else R.push(PG.customTB ? customTbSvg(T, D, false) : pbgSvgBlock(T, D, false));
  R.push("</svg>"); return { svg: R.join("\n"), D, maps, map: maps[0] };
}
