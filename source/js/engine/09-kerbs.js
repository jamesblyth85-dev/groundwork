// ==============================================================================================================
// engine/09-kerbs.js – Kerb lines, estimated from the road reserve in the cadastre (there is no open kerb dataset for Queensland): kerbLines.
// ==============================================================================================================
/* ------------------------------------------------------- kerb lines (estimated) */
// There is no open dataset of kerb lines for Queensland, so they are estimated from the cadastre: the road reserve (union of the road
// parcels) is shrunk inwards by the verge width, which also gives natural kerb-return curves at the corners. The verge width comes from the
// width of the road reserve beside the site (carriageway about 37 % of the reserve). Indicative only, not survey.
function kerbLines(model) {
  if (model.kerb) return model.kerb;
  const out = []; model.kerb = out;
  const roads = (model.roads || []).filter(f => f.geometry && f.geometry.rings && f.geometry.rings.length);
  const bb = model.imgBBox;
  if (!roads.length || !bb) return out;
  const w = bb[2] - bb[0], h = bb[3] - bb[1], cell = Math.max(0.2, Math.max(w, h) / 1400);
  const nx = Math.ceil(w / cell) + 1, ny = Math.ceil(h / cell) + 1, ox = bb[0], oy = bb[1], N = nx * ny;
  // reserve width beside the site: from the road parcel nearest the subject (rectangle-like parcel: short side from area and perimeter)
  const cx = model.plan.cx, cy = model.plan.cy;
  let bestD = 1e18, R = 20;
  for (const f of roads) {
    let A = 0, P = 0, dmin = 1e18;
    for (const r of f.geometry.rings) for (let i = 1; i < r.length; i++) {
      A += (r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1]) / 2; P += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]);
      dmin = Math.min(dmin, Math.hypot(r[i][0] - cx, r[i][1] - cy));
    }
    A = Math.abs(A); if (A < 150 || dmin >= bestD) continue;
    const disc = P * P - 16 * A, est = (P - Math.sqrt(Math.max(disc, 0))) / 4;
    if (est >= 8 && est <= 45) { bestD = dmin; R = est; }
  }
  const W = Math.min(14, Math.max(5.5, 0.37 * R)), v = (R - W) / 2;
  // rasterise the road parcels (even-odd fill per parcel, parcels combined)
  const mask = new Uint8Array(N);
  for (const f of roads) {
    const cross = new Map();
    for (const r of f.geometry.rings) for (let i = 1; i < r.length; i++) {
      const p = r[i - 1], q = r[i]; if (p[1] === q[1]) continue;
      const j0 = Math.max(0, Math.ceil((Math.min(p[1], q[1]) - oy) / cell - 0.5)), j1 = Math.min(ny - 1, Math.floor((Math.max(p[1], q[1]) - oy) / cell - 0.5));
      for (let j = j0; j <= j1; j++) {
        const y = oy + (j + 0.5) * cell, t = (y - p[1]) / (q[1] - p[1]); if (t < 0 || t > 1) continue;
        (cross.get(j) || cross.set(j, []).get(j)).push(p[0] + t * (q[0] - p[0]));
      }
    }
    for (const [j, xs] of cross) {
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k] - ox) / cell - 0.5)), i1 = Math.min(nx - 1, Math.floor((xs[k + 1] - ox) / cell - 0.5));
        for (let i = i0; i <= i1; i++) mask[j * nx + i] = 1;
      }
    }
  }
  // Euclidean distance (cells) from every road cell to the nearest non-road cell (Felzenszwalb & Huttenlocher)
  const INF = 1e12, F = new Float64Array(N);
  for (let i = 0; i < N; i++) F[i] = mask[i] ? INF : 0;
  const m = Math.max(nx, ny), d = new Float64Array(m), g = new Float64Array(m), vv = new Int32Array(m), z = new Float64Array(m + 1);
  const dt1 = n => {
    let k = 0; vv[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = ((g[q] + q * q) - (g[vv[k]] + vv[k] * vv[k])) / (2 * q - 2 * vv[k]);
      while (s <= z[k]) { k--; s = ((g[q] + q * q) - (g[vv[k]] + vv[k] * vv[k])) / (2 * q - 2 * vv[k]); }
      k++; vv[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = vv[k]; d[q] = (q - p) * (q - p) + g[p]; }
  };
  for (let i = 0; i < nx; i++) { for (let j = 0; j < ny; j++) g[j] = F[j * nx + i]; dt1(ny); for (let j = 0; j < ny; j++) F[j * nx + i] = d[j]; }
  for (let j = 0; j < ny; j++) { for (let i = 0; i < nx; i++) g[i] = F[j * nx + i]; dt1(nx); for (let i = 0; i < nx; i++) F[j * nx + i] = d[i]; }
  for (let i = 0; i < N; i++) F[i] = mask[i] ? Math.max(0, (Math.sqrt(Math.min(F[i], INF)) - 0.5) * cell) : -cell;
  // marching squares at the verge distance
  const pts = new Map(), segs = [];
  const ptOf = (key, i0, j0, i1, j1) => {
    let p = pts.get(key); if (p) return p;
    const a = F[j0 * nx + i0], b = F[j1 * nx + i1], t = (v - a) / (b - a);
    p = [ox + (i0 + 0.5 + t * (i1 - i0)) * cell, oy + (j0 + 0.5 + t * (j1 - j0)) * cell]; pts.set(key, p); return p;
  };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const bl = F[j * nx + i], br = F[j * nx + i + 1], tr = F[(j + 1) * nx + i + 1], tl = F[(j + 1) * nx + i];
    const c = (bl >= v ? 1 : 0) | (br >= v ? 2 : 0) | (tr >= v ? 4 : 0) | (tl >= v ? 8 : 0);
    if (c === 0 || c === 15) continue;
    const eB = 2 * (j * nx + i), eL = 2 * (j * nx + i) + 1, eR = 2 * (j * nx + i + 1) + 1, eT = 2 * ((j + 1) * nx + i);
    const P = { B: () => [eB, i, j, i + 1, j], L: () => [eL, i, j, i, j + 1], R: () => [eR, i + 1, j, i + 1, j + 1], T: () => [eT, i, j + 1, i + 1, j + 1] };
    const add = (s1, s2) => segs.push([P[s1](), P[s2]()]);
    const centre = (bl + br + tr + tl) / 4 >= v;
    switch (c) {
      case 1: case 14: add('L', 'B'); break;
      case 2: case 13: add('B', 'R'); break;
      case 3: case 12: add('L', 'R'); break;
      case 4: case 11: add('R', 'T'); break;
      case 6: case 9: add('B', 'T'); break;
      case 7: case 8: add('L', 'T'); break;
      case 5: if (centre) { add('B', 'R'); add('L', 'T'); } else { add('L', 'B'); add('R', 'T'); } break;
      case 10: if (centre) { add('L', 'B'); add('R', 'T'); } else { add('B', 'R'); add('L', 'T'); } break;
    }
  }
  // join the segments into polylines
  const adj = new Map(), ends = [];
  segs.forEach((s, idx) => { for (const e of s) (adj.get(e[0]) || adj.set(e[0], []).get(e[0])).push(idx); ends.push(s.map(e => ptOf(e[0], e[1], e[2], e[3], e[4]))); });
  const done = new Uint8Array(segs.length);
  const walk = start => {
    const line = []; let key = start;
    for (;;) {
      const list = adj.get(key) || []; const idx = list.find(k => !done[k]); if (idx === undefined) break;
      done[idx] = 1; const s = segs[idx], other = s[0][0] === key ? 1 : 0;
      if (!line.length) line.push(pts.get(key)); line.push(pts.get(s[other][0])); key = s[other][0];
    }
    return line;
  };
  const lines = [];
  for (const [key, list] of adj) if (list.length === 1 && !done[list[0]]) lines.push(walk(key));
  for (const [key, list] of adj) if (list.some(k => !done[k])) lines.push(walk(key));
  // ---- refine: the raster contour is only accurate to about a cell, so pull every vertex to its exact offset from the true boundary
  // (this is what makes kerbs on straight roads perfectly straight), and use the local reserve width rather than one global value
  const inMask = (x, y) => { const i = Math.round((x - ox) / cell - 0.5), j = Math.round((y - oy) / cell - 0.5); return i >= 0 && j >= 0 && i < nx && j < ny && mask[j * nx + i] === 1; };
  const GC = 10, gmap = new Map(), pieces = [];
  for (const f of roads) for (const r of f.geometry.rings) for (let i = 1; i < r.length; i++) {
    const A = r[i - 1], B = r[i], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 1e-6) continue;
    const n = Math.max(1, Math.ceil(L / 2)), ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L;
    for (let k = 0; k < n; k++) {
      const a = [A[0] + (B[0] - A[0]) * k / n, A[1] + (B[1] - A[1]) * k / n], b = [A[0] + (B[0] - A[0]) * (k + 1) / n, A[1] + (B[1] - A[1]) * (k + 1) / n];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, e = 1.5 * cell;
      if (inMask(mx - uy * e, my + ux * e) === inMask(mx + uy * e, my - ux * e)) continue;   // internal seam between road parcels, not a reserve edge
      const id = pieces.length; pieces.push([a, b]);
      for (let gx = Math.floor((Math.min(a[0], b[0]) - GC) / GC); gx <= Math.floor((Math.max(a[0], b[0]) + GC) / GC); gx++)
        for (let gy = Math.floor((Math.min(a[1], b[1]) - GC) / GC); gy <= Math.floor((Math.max(a[1], b[1]) + GC) / GC); gy++) {
          const key = gx + ',' + gy; (gmap.get(key) || gmap.set(key, []).get(key)).push(id);
        }
    }
  }
  const nearest = (x, y) => {
    const list = gmap.get(Math.floor(x / GC) + ',' + Math.floor(y / GC)); if (!list) return null;
    let bd = 1e18, bq = null;
    for (const id of list) {
      const [a, b] = pieces[id], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
      const qx = a[0] + t * dx, qy = a[1] + t * dy, dd = (qx - x) * (qx - x) + (qy - y) * (qy - y);
      if (dd < bd - 1e-9) { bd = dd; bq = [qx, qy, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)]; }
    }
    return bq ? [bq[0], bq[1], Math.sqrt(bd), bq[2] > 0.001 && bq[2] < 0.999] : null;
  };
  const vOf = Rl => (Rl - Math.min(14, Math.max(5.5, 0.37 * Rl))) / 2;
  const refine = l => {
    const n = l.length, closed = Math.hypot(l[n - 1][0] - l[0][0], l[n - 1][1] - l[0][1]) < 1e-6, Rl = new Array(n).fill(null);
    // reserve width wherever the line sits beside a straight edge and the ray across lands on a straight edge too
    for (let i = 0; i < n; i++) {
      const q = nearest(l[i][0], l[i][1]); if (!q || q[2] < 1e-6 || !q[3]) continue;
      const dx = (l[i][0] - q[0]) / q[2], dy = (l[i][1] - q[1]) / q[2];
      let s = 0.3; while (s < 60 && inMask(q[0] + dx * s, q[1] + dy * s)) s += 0.25;
      if (s < 7 || s > 40) continue;
      const q2 = nearest(q[0] + dx * s, q[1] + dy * s); if (!q2 || q2[2] > 0.6 || !q2[3]) continue;
      Rl[i] = Math.hypot(q2[0] - q[0], q2[1] - q[1]);
    }
    // median of the valid widths within about 10 m, then linear interpolation across the gaps (junction mouths)
    const half = Math.max(4, Math.round(10 / cell)), med = new Array(n).fill(null);
    for (let i = 0; i < n; i += 1) {
      const w = []; for (let k = Math.max(0, i - half); k <= Math.min(n - 1, i + half); k++) if (Rl[k] !== null) w.push(Rl[k]);
      if (w.length >= 8) med[i] = w.sort((a, b) => a - b)[w.length >> 1];
    }
    const vs = new Array(n); let last = -1;
    for (let i = 0; i < n; i++) {
      if (med[i] === null) continue;
      const vi = vOf(med[i]);
      if (last < 0) for (let k = 0; k < i; k++) vs[k] = vi; else for (let k = last + 1; k < i; k++) vs[k] = vOf(med[last]) + (vi - vOf(med[last])) * (k - last) / (i - last);
      vs[i] = vi; last = i;
    }
    if (last < 0) vs.fill(v); else for (let k = last + 1; k < n; k++) vs[k] = vOf(med[last]);
    const mv = l.map((pt, i) => {
      const q = nearest(pt[0], pt[1]); if (!q || q[2] < 1e-6 || !q[3] || Math.abs(q[2] - vs[i]) > 1.0) return null;
      const k = vs[i] / q[2]; return [q[0] + (pt[0] - q[0]) * k, q[1] + (pt[1] - q[1]) * k];
    });
    // only keep corrections on runs at least 6 m long: that is a straight edge, not the noisy mouth of a side street
    const res = l.slice();
    for (let i = 0; i < n;) {
      if (!mv[i]) { i++; continue; }
      let j = i, len = 0; while (j + 1 < n && mv[j + 1]) { len += Math.hypot(l[j + 1][0] - l[j][0], l[j + 1][1] - l[j][1]); j++; }
      if (len >= 6) for (let k = i; k <= j; k++) res[k] = mv[k];
      i = j + 1;
    }
    if (closed) res[n - 1] = res[0];
    return res;
  };
  const smooth = (l, passes) => { let p = l; for (let it = 0; it < passes; it++) { const q = [p[0]]; for (let i = 1; i < p.length - 1; i++) q.push([0.25 * p[i - 1][0] + 0.5 * p[i][0] + 0.25 * p[i + 1][0], 0.25 * p[i - 1][1] + 0.5 * p[i][1] + 0.25 * p[i + 1][1]]); q.push(p[p.length - 1]); p = q; } return p; };
  const dp = (p, tol) => {
    if (p.length < 3) return p;
    const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; let st = [[0, p.length - 1]];
    // a closed loop has coincident ends: split at the farthest vertex so the chord isn't degenerate
    if (Math.hypot(p[p.length - 1][0] - p[0][0], p[p.length - 1][1] - p[0][1]) < 1e-6) {
      let fi = 1, fd = -1; for (let i = 1; i < p.length - 1; i++) { const dd = Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]); if (dd > fd) { fd = dd; fi = i; } }
      keep[fi] = 1; st = [[0, fi], [fi, p.length - 1]];
    }
    while (st.length) {
      const [a0, b0] = st.pop(); let md = 0, mi = -1; const A = p[a0], B = p[b0], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1e-9;
      for (let i = a0 + 1; i < b0; i++) { const dd = Math.abs((B[0] - A[0]) * (A[1] - p[i][1]) - (A[0] - p[i][0]) * (B[1] - A[1])) / L; if (dd > md) { md = dd; mi = i; } }
      if (md > tol) { keep[mi] = 1; st.push([a0, mi], [mi, b0]); }
    }
    return p.filter((_, i) => keep[i]);
  };
  out.raw = lines;
  for (const l of lines) {
    if (l.length < 3) continue;
    const k = l.length >> 1, a = l[k - 1], b = l[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], dl = Math.hypot(dx, dy) || 1, nx0 = -dy / dl, ny0 = dx / dl, p = l[k];
    const Fat = (x, y) => { const i = Math.round((x - ox) / cell - 0.5), j = Math.round((y - oy) / cell - 0.5); return i >= 0 && j >= 0 && i < nx && j < ny ? F[j * nx + i] : -1; };
    if (Fat(p[0] + nx0 * 3 * cell, p[1] + ny0 * 3 * cell) > Fat(p[0] - nx0 * 3 * cell, p[1] - ny0 * 3 * cell)) l.reverse();
  }
  for (const l of lines) {
    let L = 0; for (let i = 1; i < l.length; i++) L += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
    if (L < 4) continue;
    out.push(dp(smooth(refine(l), 3), 0.06));
  }
  out.verge = v; out.reserve = R;
  return out;
}

