// ==============================================================================================================
// engine/26-overlay-fitting.js – Fitting an imported plan to the site: a picture turned into lines, then the plan's site boundary matched to the cadastre (scale, rotation, shift).
// ==============================================================================================================
// ---- a picture of a plan (JPG, PNG, a screenshot) turned into lines, so the proposed-plan fit can look for the site boundary in it as it does in a PDF.
// px: RGBA pixels, W x H. Returns { lines: [{ P: [[x, y] pixel coordinates, y down], c (closed), w (line thickness, px) }], diag }.
function rasterLines(px, W, H, opt) {
  opt = Object.assign({ minLen: 10, textFrac: 0.012 }, opt || {});
  const N = W * H, L = new Uint8Array(N), diag = {};
  const hist = new Uint32Array(256);
  for (let i = 0; i < N; i++) { const r = px[4 * i], g = px[4 * i + 1], b = px[4 * i + 2], a = px[4 * i + 3]; const l = a < 128 ? 255 : Math.round(0.299 * r + 0.587 * g + 0.114 * b); L[i] = l; hist[l]++; }
  // ink: clearly darker than the paper (Otsu threshold, never above 200), or a strong colour on light paper
  let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t]; let sB = 0, wB = 0, best = 0, th = 128;
  for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = N - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; th = t; } }
  th = Math.min(th, 200); diag.th = th;
  const ink = new Uint8Array(N); let nInk = 0;
  for (let i = 0; i < N; i++) { const r = px[4 * i], g = px[4 * i + 1], b = px[4 * i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (L[i] <= th || (mx - mn > 90 && L[i] < 215)) { ink[i] = 1; nInk++; } }
  diag.inkFrac = nInk / N; if (diag.inkFrac > 0.45) { diag.reason = 'the picture is mostly dark or busy (a photo?), so no linework was read'; return { lines: [], diag }; }
  // a second, more generous ink mask (faint and thin lines too) for matching the picture to the site by its linework; letters taken out the same way below
  const ink2 = new Uint8Array(N); for (let i = 0; i < N; i++) { const r = px[4 * i], g = px[4 * i + 1], b = px[4 * i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (L[i] <= Math.max(th, 222) || (mx - mn > 60 && L[i] < 235)) ink2[i] = 1; }
  // small blobs (letters, numbers, symbols) are taken out
  const lab = new Int32Array(N).fill(-1), st = [], lim = opt.textFrac * Math.max(W, H);
  { const lab2 = new Int32Array(N).fill(-1), st2 = [];
    for (let i = 0; i < N; i++) if (ink2[i] && lab2[i] < 0) { const cells = []; st2.length = 0; st2.push(i); lab2[i] = i; let x0 = W, y0 = H, x1 = 0, y1 = 0;
      while (st2.length) { const k = st2.pop(); cells.push(k); const x = k % W, y = (k - x) / W; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (ink2[q] && lab2[q] < 0) { lab2[q] = i; st2.push(q); } } }
      const ext = Math.max(x1 - x0, y1 - y0) + 1, thin = cells.length / ext < 2.2 && ext >= 4;   // a dash of a dashed line is thin and straight: kept; a letter is not
      if (ext < lim * 0.8 && !thin) for (const k of cells) ink2[k] = 0; }
    diag.ink2 = ink2; }
  for (let i = 0; i < N; i++) if (ink[i] && lab[i] < 0) {
    const cells = []; st.length = 0; st.push(i); lab[i] = i; let x0 = W, y0 = H, x1 = 0, y1 = 0;
    while (st.length) { const k = st.pop(); cells.push(k); const x = k % W, y = (k - x) / W; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (ink[q] && lab[q] < 0) { lab[q] = i; st.push(q); } } }
    if (Math.max(x1 - x0, y1 - y0) < lim) for (const k of cells) ink[k] = 0;
  }
  // thickness: chamfer distance to the paper
  const D = new Float32Array(N); for (let i = 0; i < N; i++) D[i] = ink[i] ? 1e6 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = y * W + x; if (!D[k]) continue; let v = D[k]; if (x > 0) v = Math.min(v, D[k - 1] + 1); if (y > 0) { v = Math.min(v, D[k - W] + 1); if (x > 0) v = Math.min(v, D[k - W - 1] + 1.414); if (x < W - 1) v = Math.min(v, D[k - W + 1] + 1.414); } D[k] = v; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const k = y * W + x; if (!D[k]) continue; let v = D[k]; if (x < W - 1) v = Math.min(v, D[k + 1] + 1); if (y < H - 1) { v = Math.min(v, D[k + W] + 1); if (x < W - 1) v = Math.min(v, D[k + W + 1] + 1.414); if (x > 0) v = Math.min(v, D[k + W - 1] + 1.414); } D[k] = v; }
  // centre lines (Zhang-Suen thinning)
  const S = ink.slice(), del = [];
  for (let it = 0, ch = true; ch && it < 200; it++) {
    ch = false;
    for (let pass = 0; pass < 2; pass++) {
      del.length = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const k = y * W + x; if (!S[k]) continue;
        const p2 = S[k - W], p3 = S[k - W + 1], p4 = S[k + 1], p5 = S[k + W + 1], p6 = S[k + W], p7 = S[k + W - 1], p8 = S[k - 1], p9 = S[k - W - 1];
        const b = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (b < 2 || b > 6) continue;
        const a = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2); if (a !== 1) continue;
        if (pass === 0 ? (p2 * p4 * p6 || p4 * p6 * p8) : (p2 * p4 * p8 || p2 * p6 * p8)) continue;
        del.push(k);
      }
      if (del.length) { ch = true; for (const k of del) S[k] = 0; }
    }
  }
  for (let x = 0; x < W; x++) { S[x] = 0; S[(H - 1) * W + x] = 0; } for (let y = 0; y < H; y++) { S[y * W] = 0; S[y * W + W - 1] = 0; }
  const NB = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1], deg = new Uint8Array(N);
  for (let k = 0; k < N; k++) if (S[k]) { let d = 0; for (const o of NB) if (S[k + o]) d++; deg[k] = d; }
  // junctions next to each other are one node, at their middle
  const node = new Int32Array(N).fill(-1), nodes = [];
  for (let k = 0; k < N; k++) if (S[k] && deg[k] !== 2 && node[k] < 0) {
    const id = nodes.length, cl = [k]; node[k] = id; for (let j = 0; j < cl.length; j++) for (const o of NB) { const q = cl[j] + o; if (S[q] && deg[q] !== 2 && node[q] < 0) { node[q] = id; cl.push(q); } }
    let sx = 0, sy = 0; for (const q of cl) { sx += q % W; sy += (q - q % W) / W; } nodes.push([sx / cl.length, sy / cl.length]);
  }
  const seen = new Uint8Array(N), lines = [], xy = k => [k % W, (k - k % W) / W];
  const finishPath = (ks, a, b, closed) => {
    if (ks.length < 2 && a == null) return; const P = ks.map(xy); if (a != null) P.unshift(nodes[a]); if (b != null) P.push(nodes[b]);
    let len = 0; for (let i = 1; i < P.length; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (len < opt.minLen) return;
    const ws = ks.map(k => D[k]).sort((p, q) => p - q), w = ws.length ? 2 * ws[ws.length >> 1] : 1;
    lines.push({ P: ovDP(P, 1.2), c: closed || (a != null && a === b), w });
  };
  for (let k = 0; k < N; k++) if (node[k] >= 0) for (const o of NB) {
    const q = k + o; if (!S[q] || node[q] >= 0 || seen[q]) continue;
    const ks = []; let prev = k, cur = q, end = null;
    while (true) { seen[cur] = 1; ks.push(cur); let nx = -1; for (const o2 of NB) { const r = cur + o2; if (r === prev || !S[r]) continue; if (node[r] >= 0) { if (node[r] !== node[k] || ks.length > 2) { end = node[r]; nx = -2; break; } continue; } if (!seen[r]) { nx = r; break; } } if (nx < 0) break; prev = cur; cur = nx; }
    finishPath(ks, node[k], end, false);
  }
  for (let k = 0; k < N; k++) if (S[k] && !seen[k] && node[k] < 0) {   // loops with no junction on them
    const ks = []; let prev = -1, cur = k;
    while (cur >= 0 && !seen[cur]) { seen[cur] = 1; ks.push(cur); let nx = -1; for (const o of NB) { const r = cur + o; if (r !== prev && S[r] && !seen[r]) { nx = r; break; } } prev = cur; cur = nx; }
    if (ks.length > 3) { ks.push(ks[0]); finishPath(ks, null, null, true); }
  }
  diag.lines = lines.length; const ink2m = diag.ink2; delete diag.ink2; return { lines, diag, ink: ink2m };
}

function imageDoc(lines, aW, aH, a, raster) {   // the lines read from a picture (at analysis scale a) as a proposed-plan document in the picture's own pixels (y up)
  const prims = lines.map(l => ({ k: 'p', P: l.P.map(p => [p[0] / a, (aH - p[1]) / a]), c: !!l.c, col: '#000000', w: OV_HAIR, wt: l.w / a, lay: 'IMAGE' }));
  const doc = ovFinish({ type: 'img', prims, units: 0 }); doc.raster = raster; return doc;
}
// ---- shared geometry helpers
const ovAreaS = r => { let a = 0; for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
function ovCentroid(r) { let A = 0, X = 0, Y = 0; for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[(i + 1) % n], c = p[0] * q[1] - q[0] * p[1]; A += c; X += (p[0] + q[0]) * c; Y += (p[1] + q[1]) * c; } if (Math.abs(A) < 1e-12) { let sx = 0, sy = 0; for (const p of r) { sx += p[0]; sy += p[1]; } return [sx / r.length, sy / r.length]; } return [X / (3 * A), Y / (3 * A)]; }
function ovClean(ring) {   // drop the repeated last point, duplicates and points on a straight run
  let r = ring.slice(); if (r.length > 1 && Math.hypot(r[0][0] - r[r.length - 1][0], r[0][1] - r[r.length - 1][1]) < 1e-9) r.pop();
  const sz = Math.sqrt(Math.abs(ovAreaS(r))) || 1, tol = 0.002 * sz;
  for (let pass = 0; pass < 3; pass++) {
    const out = []; for (let i = 0; i < r.length; i++) {
      const a = out.length ? out[out.length - 1] : r[(i + r.length - 1) % r.length], b = r[i], c = r[(i + 1) % r.length];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < tol) continue;
      const dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy) || 1, d = Math.abs((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / L; if (d < tol * 0.5) continue; out.push(b);
    }
    if (out.length === r.length || out.length < 3) { r = out.length >= 3 ? out : r; break; } r = out;
  }
  return r;
}
function ovMpArea(mp) { let a = 0; for (const poly of mp || []) { poly.forEach((r, i) => { a += (i ? -1 : 1) * Math.abs(ovAreaS(r)); }); } return a; }
function ovIoU(A, B, aA, aB) {
  const pc = polyClip(); if (!pc) return 0;
  try { const inter = ovMpArea(pc.intersection([[A.concat([A[0]])]], [[B.concat([B[0]])]])); return inter / (aA + aB - inter || 1); } catch (e) { return 0; }
}
const ovPlen = P => { let s = 0; for (let i = 1; i < P.length; i++) s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return s; };
// the drawing's usual line weight and which weights count as heavy (a site boundary is usually drawn heavier than everything round it)
function ovWeightStats(doc) {
  const seg = []; let tot = 0;
  for (const p of doc.prims) if (p.k === 'p' && !p.hatch && p.wt > 0) { const L = ovPlen(p.P); if (L > 0) { seg.push([p.wt, L]); tot += L; } }
  doc.wmed = 0; doc.wmax = 0; doc.wHeavy = 0; if (seg.length < 5 || !(tot > 0)) return;
  seg.sort((a, b) => a[0] - b[0]); let acc = 0, med = seg[seg.length - 1][0];
  for (const [w, L] of seg) { acc += L; if (acc >= tot / 2) { med = w; break; } }
  const mx = seg[seg.length - 1][0]; doc.wmed = med; doc.wmax = mx; const hv = Math.max(med * 1.3, med + 0.05); doc.wHeavy = mx >= hv ? hv : 0;   // heavier than the usual line by a clear step
}
// every closed outline in the drawing: closed polylines, and runs of lines that join up (exactly, or across small gaps for heavy lines)
function ovCandidates(doc) {
  const out = [], open = [], seen = new Set(), diag = Math.hypot(doc.bbox[2] - doc.bbox[0], doc.bbox[3] - doc.bbox[1]) || 1, tol = Math.max(1e-7, diag * 2e-6), hv = doc.wHeavy || 0;
  const addRing = (ring, lay, wt, gap) => {
    if (ring.length < 3) return; const a = Math.abs(ovAreaS(ring)), c = ovCentroid(ring), k = Math.round(a / (diag * diag) * 1e7) + '|' + Math.round(c[0] / diag * 2e3) + '|' + Math.round(c[1] / diag * 2e3);
    if (seen.has(k)) return; seen.add(k); out.push({ ring, lay, wt, gap: !!gap });
  };
  for (const p of doc.prims) {
    if (p.k !== 'p' || p.P.length < 2) continue;
    const e0 = p.P[0], e1 = p.P[p.P.length - 1], closed = p.c || (p.P.length > 3 && Math.hypot(e0[0] - e1[0], e0[1] - e1[1]) < tol);
    if (closed && p.P.length >= 3) addRing(p.c ? p.P : p.P.slice(0, -1), p.lay || '', p.wt || 0, false); else if (!p.hatch) open.push({ P: p.P, lay: p.lay || '', wt: p.wt || 0, L: ovPlen(p.P) });
  }
  let budget = 0, maxDepth = 400;
  const chainPass = (items, gapTol, gap, bud, depthMax) => {
    if (items.length < 2 || items.length > 60000) return; budget = bud; maxDepth = depthMax;
    const cell = Math.max(gapTol, 1e-9), grid = new Map(), used = new Uint8Array(items.length), seeded = new Uint8Array(items.length);
    items.forEach((o, i) => { for (const e of [0, 1]) { const p = e ? o.P[o.P.length - 1] : o.P[0], k = Math.floor(p[0] / cell) + ',' + Math.floor(p[1] / cell); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push({ i, e }); } });
    const near = (p, wt, head) => {
      const res = [], cx = Math.floor(p[0] / cell), cy = Math.floor(p[1] / cell);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const a = grid.get((cx + dx) + ',' + (cy + dy)); if (!a) continue;
        for (const c of a) { if (used[c.i]) continue; const o = items[c.i], q = c.e ? o.P[o.P.length - 1] : o.P[0], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > gapTol) continue; const fe = c.e ? o.P[0] : o.P[o.P.length - 1]; res.push({ c, sc: d + 1e-3 * gapTol * (Math.hypot(fe[0] - head[0], fe[1] - head[1]) / diag + (wt > 0 && o.wt > 0 ? Math.abs(Math.log(o.wt / wt)) : 0)) }); }
      }
      return res.sort((u, v) => u.sc - v.sc);
    };
    const walk = (chain, st, trail, depth) => {
      if (--budget < 0 || depth > maxDepth) return false;
      const tail = chain[chain.length - 1];
      if (chain.length > 2 && st.l > 3 * gapTol && Math.hypot(tail[0] - chain[0][0], tail[1] - chain[0][1]) <= gapTol) return true;
      const cs = near(tail, st.last, chain[0]); if (!cs.length) return false;
      for (const { c } of cs.slice(0, 3)) {
        const o = items[c.i], n0 = chain.length, prev = { l: st.l, wl: st.wl, last: st.last }; used[c.i] = 1; trail.push(c.i);
        if (c.e === 0) for (const q of o.P) chain.push(q); else for (let k = o.P.length - 1; k >= 0; k--) chain.push(o.P[k]);
        st.l += o.L; st.wl += o.wt * o.L; if (o.wt > 0) st.last = o.wt;
        if (walk(chain, st, trail, depth + 1)) return true;
        chain.length = n0; st.l = prev.l; st.wl = prev.wl; st.last = prev.last; used[c.i] = 0; trail.pop();
      }
      return false;
    };
    for (let i = 0; i < items.length && budget > 0; i++) {
      if (seeded[i]) continue; const o = items[i];
      for (const rev of [false, true]) {
        const chain = rev ? o.P.slice().reverse() : o.P.slice(), st = { l: o.L, wl: o.wt * o.L, last: o.wt }, trail = [i]; used[i] = 1;
        const ok = walk(chain, st, trail, 0);
        if (ok) { addRing(chain, o.lay, st.l > 0 ? st.wl / st.l : 0, gap); for (const j of trail) seeded[j] = 1; }
        for (const j of trail) used[j] = 0;
        if (ok) break;
      }
      seeded[i] = 1;
    }
  };
  if (open.length) {
    chainPass(open, tol, false, 4e5, 80);
    if (hv) { const H = open.filter(o => o.wt >= hv); chainPass(H, tol, false, 1e6, 400); chainPass(H, Math.max(tol * 20, diag * 0.004), true, 1e6, 400); chainPass(H, diag * 0.012, true, 1e6, 400); }
  }
  return out;
}
// ---- hatch lines: many parallel, evenly spaced lines of one colour are a hatch pattern that has been exploded into lines
function ovMarkHatchLines(doc) {
  const segs = doc.prims.filter(p => p.k === 'p' && !p.c && p.P.length === 2 && !p.hatch); if (segs.length < 8) return;
  const diag = Math.hypot(doc.bbox[2] - doc.bbox[0], doc.bbox[3] - doc.bbox[1]) || 1, groups = new Map();
  for (const p of segs) {
    const dx = p.P[1][0] - p.P[0][0], dy = p.P[1][1] - p.P[0][1], L = Math.hypot(dx, dy); if (L < 1e-9 || L > 0.5 * diag) continue;
    let a = Math.atan2(dy, dx); if (a < 0) a += Math.PI; if (a >= Math.PI - 1e-9) a -= Math.PI; const key = p.col + '|' + Math.round(a * 180 / Math.PI * 2);
    let g = groups.get(key); if (!g) { g = { a, l: [] }; groups.set(key, g); } g.l.push(p);
  }
  for (const g of groups.values()) {
    if (g.l.length < 8) continue; const ca = Math.cos(g.a), sa = Math.sin(g.a);
    const rows = g.l.map(p => ({ p, d: -sa * (p.P[0][0] + p.P[1][0]) / 2 + ca * (p.P[0][1] + p.P[1][1]) / 2 })).sort((u, v) => u.d - v.d);
    let run = [rows[0]], gaps = [];
    const flush = () => {
      if (run.length >= 8) { const gs = gaps.filter(x => x > 1e-9 * diag); if (gs.length >= 6) { const m = gs.reduce((s, x) => s + x, 0) / gs.length, sd = Math.sqrt(gs.reduce((s, x) => s + (x - m) * (x - m), 0) / gs.length); if (sd / m < 0.4 && m < 0.02 * diag && m > 4e-4 * diag) for (const r of run) r.p.hatch = true; } }
      run = []; gaps = [];
    };
    for (let i = 1; i < rows.length; i++) {
      const gap = rows[i].d - rows[i - 1].d, ref = gaps.length >= 3 ? gaps.slice().sort((u, v) => u - v)[gaps.length >> 1] : null;
      if (ref != null && gap > 2.5 * ref + 1e-9 * diag) { flush(); run = [rows[i]]; continue; }
      if (!run.length) run = [rows[i - 1]]; run.push(rows[i]); gaps.push(gap);
    }
    flush();
  }
}
function ovBBox(prims) {
  let x0 = 1e300, y0 = 1e300, x1 = -1e300, y1 = -1e300; const add = p => { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; };
  for (const p of prims) { if (p.k === 'p') for (const q of p.P) add(q); else if (p.k === 'f') { for (const r of p.L) for (const q of r) add(q); } else add([p.x, p.y]); }
  return x0 > x1 ? [0, 0, 1, 1] : [x0, y0, x1, y1];
}
function ovFinish(doc) {   // bounding box, exploded hatch lines, line weights and the closed outlines (for the boundary fit)
  doc.bbox = ovBBox(doc.prims); ovMarkHatchLines(doc); ovWeightStats(doc);
  const cs = ovCandidates(doc); const ext = Math.hypot(doc.bbox[2] - doc.bbox[0], doc.bbox[3] - doc.bbox[1]) || 1;
  const whole = (doc.bbox[2] - doc.bbox[0]) * (doc.bbox[3] - doc.bbox[1]);   // an outline that fills the whole drawing is probably the sheet border: it is only a last choice
  doc.cands = cs.map(c => { const r = ovClean(c.ring), a = Math.abs(ovAreaS(r)); return { ring: r, area: a, lay: c.lay, whole: a > 0.8 * whole, wt: c.wt || 0, heavy: !!doc.wHeavy && (c.wt || 0) >= doc.wHeavy, gap: !!c.gap }; }).filter(c => c.ring.length >= 3 && c.area > 1e-6 * ext * ext);
  doc.cands.sort((a, b) => b.area - a.area); if (doc.cands.length > 4000) doc.cands.length = 4000;
  return doc;
}

// ---- transforms
const ovToGround = (T, x, y) => { const c = Math.cos(T.r) * T.s, sn = Math.sin(T.r) * T.s; return [T.tx + c * x - sn * y, T.ty + sn * x + c * y]; };
const ovToLocal = (T, X, Y) => { const c = Math.cos(T.r) / T.s, sn = Math.sin(T.r) / T.s, dx = X - T.tx, dy = Y - T.ty; return [c * dx + sn * dy, -sn * dx + c * dy]; };
function ovFrom2(l0, l1, g0, g1) {   // the similarity that takes two local points to two ground points
  const dl = Math.hypot(l1[0] - l0[0], l1[1] - l0[1]), dg = Math.hypot(g1[0] - g0[0], g1[1] - g0[1]); if (dl < 1e-12 || dg < 1e-12) return null;
  const s = dg / dl, r = Math.atan2(g1[1] - g0[1], g1[0] - g0[0]) - Math.atan2(l1[1] - l0[1], l1[0] - l0[0]), c = Math.cos(r) * s, sn = Math.sin(r) * s;
  return { s, r, tx: g0[0] - (c * l0[0] - sn * l0[1]), ty: g0[1] - (sn * l0[0] + c * l0[1]) };
}
function ovSolve(locals, grounds) {   // least-squares similarity (scale, rotation, move) for 2 or more point pairs; returns the transform and the residuals in metres
  const n = locals.length; if (n < 2) return null;
  let lx = 0, ly = 0, gx = 0, gy = 0; for (let i = 0; i < n; i++) { lx += locals[i][0]; ly += locals[i][1]; gx += grounds[i][0]; gy += grounds[i][1]; } lx /= n; ly /= n; gx /= n; gy /= n;
  let re = 0, im = 0, den = 0;   // a = sum conj(p) q / sum |p|^2  (complex)
  for (let i = 0; i < n; i++) { const px = locals[i][0] - lx, py = locals[i][1] - ly, qx = grounds[i][0] - gx, qy = grounds[i][1] - gy; re += px * qx + py * qy; im += px * qy - py * qx; den += px * px + py * py; }
  if (den < 1e-18) return null; re /= den; im /= den; const s = Math.hypot(re, im), r = Math.atan2(im, re); if (s < 1e-12) return null;
  const T = { s, r, tx: gx - (re * lx - im * ly), ty: gy - (im * lx + re * ly) };
  const res = locals.map((p, i) => { const g = ovToGround(T, p[0], p[1]); return Math.hypot(g[0] - grounds[i][0], g[1] - grounds[i][1]); });
  return { T, res };
}

// ---- best fit of the proposed site boundary to the subject site
const ovAng = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
function ovDense(r, n) {   // about n points round a closed ring, vertices included
  const per = r.reduce((s, p, i) => s + Math.hypot(p[0] - r[(i + 1) % r.length][0], p[1] - r[(i + 1) % r.length][1]), 0), st = per / n, out = [];
  for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / st)); for (let j = 0; j < k; j++) out.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]); }
  return out;
}
function ovNearRing(p, R) {   // the nearest point on a closed ring
  let best = null;
  for (let i = 0; i < R.length; i++) {
    const a = R[i], b = R[(i + 1) % R.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0, q = [a[0] + t * dx, a[1] + t * dy], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (!best || d < best.d) best = { d, q };
  }
  return best;
}
function ovIcp(P, Q, T0, iters) {   // slide the proposed outline onto the site outline: pair each point with the nearest point on the other outline, solve, repeat
  const dP = ovDense(P, 160), dQ = ovDense(Q, 160); let T = Object.assign({}, T0);
  for (let it = 0; it < iters; it++) {
    const loc = [], gro = [], dd = [];
    for (const p of dP) { const g = ovToGround(T, p[0], p[1]), n = ovNearRing(g, Q); loc.push(p); gro.push(n.q); dd.push(n.d); }
    for (const q of dQ) { const l = ovToLocal(T, q[0], q[1]), n = ovNearRing(l, P); loc.push(n.q); gro.push(q); const g = ovToGround(T, n.q[0], n.q[1]); dd.push(Math.hypot(g[0] - q[0], g[1] - q[1])); }
    const med = dd.slice().sort((a, b) => a - b)[dd.length >> 1], cut = Math.max(2.5 * med, 1e-6), L2 = [], G2 = [];
    for (let i = 0; i < dd.length; i++) if (dd[i] <= cut) { L2.push(loc[i]); G2.push(gro[i]); }
    if (L2.length < 6) break; const sol = ovSolve(L2, G2); if (!sol) break;
    const moved = Math.hypot(sol.T.tx - T.tx, sol.T.ty - T.ty) + Math.abs(sol.T.r - T.r) * 10 + Math.abs(Math.log(sol.T.s / T.s)) * 10; T = sol.T; if (moved < 1e-7) break;
  }
  return T;
}
// the north arrow on a drawing: an N (or NORTH, TN, MGA NORTH …) beside a pointed shape (an arrow, a half-filled triangle, a needle in a circle) or a line
// pointing at it. Returns { r: the turn that sets the drawing's north to the ground's north, conf 0-1, at: where it is } or null
function ovNorth(doc) {
  if (!doc || !doc.prims || doc.raster) return null;
  const T = doc.prims.filter(p => p.k === 't' && /^\s*(N|NORTH|TN|MN|GN|PN|TRUE\s*NORTH|MGA\s*NORTH|GRID\s*NORTH|PLAN\s*NORTH|MAG(NETIC)?\s*NORTH|N\s*\(?MGA\)?)\s*$/i.test(String(p.s || '')));
  if (!T.length || T.length > 40) return null;
  const shapes = doc.prims.filter(p => (p.k === 'p' || p.k === 'f') && !p.tin), ptsOf = p => p.k === 'p' ? p.P : [].concat(...(p.L || []));
  let best = null;
  for (const t of T) {
    const h = Math.max(1e-6, t.h || 1), R = 9 * h, up = (t.r || 0) + Math.PI / 2;
    for (const p of shapes) {
      const P = ptsOf(p); if (!P || P.length < 2) continue; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, cx = 0, cy = 0;
      for (const q of P) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); cx += q[0]; cy += q[1]; } cx /= P.length; cy /= P.length;
      const dg = Math.hypot(x1 - x0, y1 - y0); if (dg < 1.2 * h || dg > 30 * h) continue;
      const bx = (x0 + x1) / 2, by = (y0 + y1) / 2, dT = Math.hypot(t.x - bx, t.y - by); if (dT > R + dg) continue;
      let tip = null, td = 0, md = 0; for (const q of P) { const d = Math.hypot(q[0] - cx, q[1] - cy); md += d; if (d > td) { td = d; tip = q; } } md /= P.length;
      const toT = Math.atan2(t.y - by, t.x - bx), toTip = Math.atan2(tip[1] - cy, tip[0] - cx), dA = Math.abs(ovAng(toTip - toT)), pointy = td / Math.max(1e-9, md);
      if (p.k === 'p' && P.length === 2) {   // a single line (a needle): it must point at the N
        const a = P[0], b = P[1], near = Math.hypot(a[0] - t.x, a[1] - t.y) < Math.hypot(b[0] - t.x, b[1] - t.y) ? a : b, far = near === a ? b : a, dir = Math.atan2(near[1] - far[1], near[0] - far[0]);
        if (Math.abs(ovAng(dir - Math.atan2(t.y - far[1], t.x - far[0]))) > 0.35 || Math.hypot(near[0] - t.x, near[1] - t.y) > 4 * h) continue;
        const sc = 0.45 + (Math.abs(ovAng(up - dir)) < 0.2 ? 0.25 : 0); if (!best || sc > best.sc) best = { sc, dir, at: [t.x, t.y] }; continue; }
      if (dA > 0.6 || pointy < 1.15) continue;
      const dir = Math.atan2(Math.sin(toTip) + Math.sin(toT), Math.cos(toTip) + Math.cos(toT));
      let sc = 0.5 + Math.min(0.25, (pointy - 1.15) * 0.5) + (p.k === 'f' ? 0.1 : 0) + (dT < 4 * h + dg / 2 ? 0.1 : 0) - dA * 0.3;
      if (Math.abs(ovAng(up - dir)) < 0.2) sc += 0.2;   // the N is written upright to the arrow, as north arrows are
      if (!best || sc > best.sc) best = { sc, dir: Math.abs(ovAng(up - dir)) < 0.2 ? up : dir, at: [t.x, t.y] };
    }
  }
  if (!best || best.sc < 0.55) return null;
  return { r: ovAng(Math.PI / 2 - best.dir), conf: Math.min(1, best.sc), at: best.at };
}
function ovFit(doc, model) {
  const info = { method: '', iou: 0, ring: null };
  const outer = ((subjOut(model).outer) || []).filter(r => r.length >= 3).map(ovClean).sort((a, b) => Math.abs(ovAreaS(b)) - Math.abs(ovAreaS(a)));
  if (!outer.length) return { T: { s: 1, r: 0, tx: model.plan.cx, ty: model.plan.cy }, info: Object.assign(info, { method: 'none' }) };
  const Q = outer[0], aQ = Math.abs(ovAreaS(Q)), cQ = ovCentroid(Q), pQ = Q.reduce((s, p, i) => s + Math.hypot(p[0] - Q[(i + 1) % Q.length][0], p[1] - Q[(i + 1) % Q.length][1]), 0), compQ = 4 * Math.PI * aQ / (pQ * pQ);
  const withT = (ring, T) => ring.map(p => ovToGround(T, p[0], p[1]));
  const bb = doc.bbox, ofS = [1, 0.001, 0.0254, 0.3048, 0.01, doc.units || 0].filter(u => u > 0);
  // a drawing already in ground (MGA) coordinates sits on the site as it is
  if (doc.type === 'dxf' && Math.abs(bb[0]) > 1e5 && Math.abs(bb[1]) > 1e6) {
    let best = null;
    for (const u of ofS) { const T = { s: u, r: 0, tx: 0, ty: 0 }; for (const c of doc.cands.slice(0, 400)) { const g = withT(c.ring, T), a = c.area * u * u; if (a < aQ * 0.2 || a > aQ * 5) continue; const iou = ovIoU(g, Q, a, aQ) + (c.heavy ? 0.05 : 0); if (!best || iou > best.iou) best = { iou, T, ring: c.ring }; } }
    if (best && best.iou > 0.5) return { T: best.T, info: { method: 'coordinates', iou: Math.min(1, best.iou), ring: best.ring } };
  }
  // ---- clues for choosing between outlines that have the same shape: drawing scale, line weight, layer name
  const stdN = [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 600, 750, 1000, 1250, 1500, 2000, 2500, 3000, 5000], PTm = 0.352778e-3, textN = [];
  if (doc.type === 'pdf') for (const p of doc.prims) if (p.k === 't') { const m = /1\s*:\s*(\d{2,5})(?!\d)/.exec(p.s || ''); if (m) textN.push(+m[1]); }
  const scaleDev = s => { let b = 9; if (doc.type === 'img') return b;   // a picture has no drawing units to judge its scale by
     if (doc.type === 'pdf') { const n = s / PTm; for (const q of stdN.concat(textN)) b = Math.min(b, Math.abs(Math.log(n / q))); } else for (const u of ofS) b = Math.min(b, Math.abs(Math.log(s / u))); return b; };
  const NA = doc.type === 'img' ? null : ovNorth(doc), nClue = T => !NA ? 0.02 * Math.cos(T.r) : 0.18 * NA.conf * Math.exp(-Math.pow(ovAng(T.r - NA.r) / 0.12, 2)) - (Math.abs(ovAng(T.r - NA.r)) > 0.5 ? 0.12 * NA.conf : 0);   // the north arrow: the drawing's north should end up north
  // a DXF / DWG with layers named for the boundary (LOT, BOUNDARY, BDY, CADASTRE, PARCEL, TITLE …): its outlines on those layers are taken to be the site boundary
  const BDY_RE = /lot|bound|bdy|bndy|\bbnd|cadas|parcel|title|propert|\bsite\b|site[_ -]?(line|bdy|bound)|bdry|(^|[^a-z])rp([^a-z]|$)/i, bdyLay = c => !!c.lay && BDY_RE.test(c.lay) && !/text|txt|label|anno|dim|hatch|no\.?$|num/i.test(c.lay);
  const useBdy = (doc.type === 'dxf') && doc.cands.some(c => bdyLay(c) && !c.whole);
  const clue = (c, T) => (c.heavy ? 0.04 + 0.13 * Math.pow(c.wt / wRef, 3) : 0) + (bdyLay(c) ? (useBdy ? 0.3 : 0.04) : 0) + 0.10 * Math.exp(-Math.pow(scaleDev(T.s) / 0.035, 2)) + nClue(T) - (c.whole ? 0.15 : 0);
  let wRef = 0; for (const c of doc.cands) if (!c.whole && c.wt > wRef) wRef = c.wt; wRef = wRef || 1;   // the heaviest outline there is: the weight of the others is judged against it
  // shape pre-ranking: compactness and corner count (scale is free, so the shape is what is compared)
  const nQ = Q.length, pre = doc.cands.map(c => {
    const r = c.ring, p = r.reduce((s, q, i) => s + Math.hypot(q[0] - r[(i + 1) % r.length][0], q[1] - r[(i + 1) % r.length][1]), 0), comp = 4 * Math.PI * c.area / (p * p);
    return { c, score: Math.abs(Math.log(comp / compQ)) + 0.25 * Math.abs(r.length - nQ) / Math.max(r.length, nQ) - (c.heavy ? 0.4 : 0) - (bdyLay(c) ? (useBdy ? 1.5 : 0.15) : 0) + (c.whole ? 0.6 : 0) };
  }).filter(x => !useBdy || bdyLay(x.c) || x.score < 0.4).sort((a, b) => a.score - b.score).slice(0, 26);   // with boundary layers, other outlines only stay in as close shape matches
  if (!pre.length) {   // no closed outlines at all: match the lines, or else put the middle of the drawing on the middle of the site
    try { const reg = ovRegister(doc, model, { scales: doc.type === 'pdf' ? textN.map(n => n * PTm) : doc.type === 'dxf' && doc.units ? [doc.units] : [] }); if (reg && reg.sc.covS > 0.35 && !(NA && NA.conf > 0.6 && Math.abs(ovAng(reg.T.r - NA.r)) > 0.5)) return { T: reg.T, info: { method: 'linework', iou: 0, cov: reg.sc.covS, covN: reg.sc.covN, lots: reg.sc.covN, alts: reg.alts.length, north: NA } }; } catch (e) { /* none */ }
    const ext = Math.max(bb[2] - bb[0], bb[3] - bb[1]) || 1, s = doc.units ? doc.units : Math.sqrt(aQ) * 2.2 / ext, r = NA ? NA.r : 0, mx = (bb[0] + bb[2]) / 2, my = (bb[1] + bb[3]) / 2, c = Math.cos(r) * s, sn = Math.sin(r) * s;
    return { T: { s, r, tx: cQ[0] - (c * mx - sn * my), ty: cQ[1] - (sn * mx + c * my) }, info: Object.assign(info, { method: 'centre', north: NA }) };
  }
  const edges = (r, k) => r.map((p, i) => { const q = r[(i + 1) % r.length]; return { a: Math.atan2(q[1] - p[1], q[0] - p[0]), l: Math.hypot(q[0] - p[0], q[1] - p[1]) }; }).sort((u, v) => v.l - u.l).slice(0, k);
  const eQ = edges(Q, 5), evalT = (ring, a0, T) => ovIoU(withT(ring, T), Q, a0 * T.s * T.s, aQ);
  const fromRot = (c, s0, rot) => { const cP = ovCentroid(c.ring), cr = Math.cos(rot) * s0, sr = Math.sin(rot) * s0; return { s: s0, r: rot, tx: cQ[0] - (cr * cP[0] - sr * cP[1]), ty: cQ[1] - (sr * cP[0] + cr * cP[1]) }; };
  // ---- every outline, turned so that its long sides line up with the long sides of the site (the half turn too: a plain lot looks the same both ways round)
  const hyps = [];
  for (const { c } of pre) {
    const s0 = Math.sqrt(aQ / c.area), rots = new Set(), eP = edges(c.ring, 5), found = [];
    for (const a of eP) for (const b of eQ) { rots.add(Math.round(ovAng(b.a - a.a) * 573) / 573); rots.add(Math.round(ovAng(b.a - a.a + Math.PI) * 573) / 573); }
    if (NA) rots.add(NA.r);   // the turn the north arrow gives
    for (const rot of rots) { const T = fromRot(c, s0, rot); found.push({ c, T, iou: evalT(c.ring, c.area, T) }); }
    found.sort((u, v) => v.iou - u.iou); const keep = [];
    for (const h of found) { if (keep.length >= 4) break; if (keep.every(k => Math.abs(ovAng(k.T.r - h.T.r)) > 0.05)) keep.push(h); }
    if (NA && !keep.some(k => Math.abs(ovAng(k.T.r - NA.r)) < 0.15)) { const h = found.filter(f => Math.abs(ovAng(f.T.r - NA.r)) < 0.15).sort((u, v) => v.iou - u.iou)[0]; if (h) keep.push(h); }   // always try it the way the north arrow says
    hyps.push(...keep);
  }
  if (!hyps.length) return { T: { s: 1, r: 0, tx: cQ[0], ty: cQ[1] }, info: Object.assign(info, { method: 'centre' }) };
  hyps.forEach(h => { h.e0 = h.iou + clue(h.c, h.T); }); hyps.sort((a, b) => b.e0 - a.e0);
  // ---- polish the best few: small moves of position, size and turn while the overlap improves, then slide the outlines together point by point
  const sz = Math.sqrt(aQ), polish = h => {
    const P = h.c.ring, a0 = h.c.area; let T = Object.assign({}, h.T), cur = h.iou, st = [0.02 * sz, 0.02 * sz, 0.01, 0.01];
    for (let it = 0; it < 60 && st[0] > 1e-4 * sz; it++) {
      let moved = false;
      for (let k = 0; k < 4; k++) for (const sg of [1, -1]) {
        const U = Object.assign({}, T); if (k === 0) U.tx += sg * st[0]; else if (k === 1) U.ty += sg * st[1]; else if (k === 2) { const f = 1 + sg * st[2], cx = cQ[0], cy = cQ[1]; U.s *= f; U.tx = cx + (U.tx - cx) * f; U.ty = cy + (U.ty - cy) * f; } else { const cr = Math.cos(sg * st[3]), sr = Math.sin(sg * st[3]), cx = cQ[0], cy = cQ[1], dx = U.tx - cx, dy = U.ty - cy; U.r += sg * st[3]; U.tx = cx + cr * dx - sr * dy; U.ty = cy + sr * dx + cr * dy; }
        const v = evalT(P, a0, U); if (v > cur + 1e-5) { cur = v; T = U; moved = true; }
      }
      if (!moved) st = st.map(v => v / 2);
    }
    if (cur > 0.35) { const U = ovIcp(P, Q, T, 14), v = evalT(P, a0, U); if (v >= cur - 0.004) { T = U; cur = Math.max(cur, v); } }
    if (P.length === Q.length && cur > 0.6) {   // same number of corners: match them one by one for an exact fit
      let bestRes = null;
      for (const dir of [1, -1]) for (let sh = 0; sh < Q.length; sh++) { const lp = P.map((_, i) => P[(dir * i + sh + Q.length * 2) % Q.length]); const sol = ovSolve(lp, Q); if (!sol || Math.abs(ovAng(sol.T.r - T.r)) > 0.45 || Math.abs(Math.log(sol.T.s / T.s)) > 0.1) continue; const rms = Math.sqrt(sol.res.reduce((s, v) => s + v * v, 0) / Q.length); if (!bestRes || rms < bestRes.rms) bestRes = { rms, T: sol.T }; }
      if (bestRes) { const iou2 = evalT(P, a0, bestRes.T); if (iou2 >= cur - 0.01) { T = bestRes.T; cur = Math.max(cur, iou2); } }
    }
    return { c: h.c, T, iou: cur, e1: cur + clue(h.c, T) };
  };
  const fin = hyps.slice(0, 10).map(polish).sort((a, b) => b.e1 - a.e1);
  // ---- what is round the boundary decides between near equal answers (the half turned lot, a building drawn the same shape): neighbouring lots, road edges and the street name
  const top = fin.filter(h => h.e1 >= fin[0].e1 - 0.12).slice(0, 5), feat = ovFeatures(doc, model, cQ, sz);
  if (top.length > 1 && feat.any) for (const h of top) { h.f = feat.score(h.T); h.e2 = h.e1 + 0.10 * h.f.lots + 0.14 * h.f.street; }
  else for (const h of top) h.e2 = h.e1;
  top.sort((a, b) => b.e2 - a.e2); const best = top[0];
  // ---- check against all the linework: when the outline found is weak (a boundary drawn in pieces, partly, or a picture), match the lines instead
  try {
    const hintS = doc.type === 'pdf' ? textN.map(n => n * PTm) : doc.type === 'dxf' && doc.units ? [doc.units] : [];
    const reg = ovRegister(doc, model, { scales: hintS, seeds: top.map(h => h.T) });
    if (reg) {
      const stS = feat.any ? feat.score(best.T).street : 0, shapeSc = reg.score(best.T, true).v + 0.05 * stS, regSt = feat.any ? feat.score(reg.T).street : 0, regSc = reg.sc.v + 0.05 * regSt;
      const shapeCov = reg.score(best.T, true).covS, keepShape = (best.iou >= 0.85 && shapeCov >= 0.85) || (best.iou >= 0.85 ? shapeSc >= regSc - 0.06 : shapeSc >= regSc - 0.01);   // a clean outline match that the lines also agree with stands
      if (!keepShape && reg.sc.covS > 0.3 && !(NA && NA.conf > 0.6 && Math.abs(ovAng(reg.T.r - NA.r)) > 0.5)) return { T: reg.T, info: { method: 'linework', north: NA, iou: best.iou, cov: reg.sc.covS, covN: reg.sc.covN, lots: reg.sc.covN, street: regSt, lotTxt: reg.sc.lc > 0, alts: reg.alts.length, ms: reg.ms } };
    }
  } catch (e) { /* the outline fit stands */ }
  return { T: best.T, info: { north: NA, bdyLay: bdyLay(best.c) ? best.c.lay : null, method: best.iou > 0.5 ? 'boundary' : 'weak', iou: best.iou, ring: best.c.ring, heavy: !!best.c.heavy, gap: !!best.c.gap, lots: best.f ? best.f.lots : 0, street: best.f ? best.f.street : 0, alts: top.length, ambig: !(NA && NA.conf > 0.6) && top.some(h => h !== best && Math.abs(ovAng(h.T.r - best.T.r)) > 2.4 && best.e2 - h.e2 < 0.04) } };
}
// ---- placing a drawing by its linework, not only by one closed outline: the subject boundary, the neighbouring lots and the road edges are matched against
// all the lines on the drawing, so a boundary that is broken, partly drawn, drawn as loose lines or only roughly the same shape still places it.
// Distance rasters (chamfer) on both sides; hypotheses from pairs of corners (corners of the drawing, including where two lines would meet across a gap),
// checked by how many other site corners land on drawing corners, then scored by how much of the boundary (and the neighbours) the drawing's lines cover.
function ovDistRaster(segs, x0, y0, cell, W, H) {   // segs: [[a, b]]; distances in cells, 2-pass 3-4 chamfer
  const INF = 1e9, D = new Float32Array(W * H).fill(INF);
  for (const [a, b] of segs) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(L / (cell * 0.5)));
    for (let j = 0; j <= k; j++) { const x = Math.floor((a[0] + (b[0] - a[0]) * j / k - x0) / cell), y = Math.floor((a[1] + (b[1] - a[1]) * j / k - y0) / cell); if (x >= 0 && y >= 0 && x < W && y < H) D[y * W + x] = 0; }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = D[i]; if (v === 0) continue;
    if (x > 0) v = Math.min(v, D[i - 1] + 1); if (y > 0) { v = Math.min(v, D[i - W] + 1); if (x > 0) v = Math.min(v, D[i - W - 1] + 1.414); if (x < W - 1) v = Math.min(v, D[i - W + 1] + 1.414); } D[i] = v; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = D[i]; if (v === 0) continue;
    if (x < W - 1) v = Math.min(v, D[i + 1] + 1); if (y < H - 1) { v = Math.min(v, D[i + W] + 1); if (x < W - 1) v = Math.min(v, D[i + W + 1] + 1.414); if (x > 0) v = Math.min(v, D[i + W - 1] + 1.414); } D[i] = v; }
  return { D, x0, y0, cell, W, H, at(x, y) { const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell); if (i < 0 || j < 0 || i >= W || j >= H) return 1e9; return D[j * W + i] * cell; } };
}
function ovCornersOf(polys, minEdge) {   // corners: [{ p, d: [unit dir 1, unit dir 2], w }] from polylines (closed or not); minEdge: shortest side either side
  const out = [];
  for (const pl of polys) {
    const P = pl.P, n = P.length, cl = pl.c; if (n < 2) continue;
    for (let i = 0; i < n; i++) {
      if (!cl && (i === 0 || i === n - 1)) continue;
      const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n], l1 = Math.hypot(a[0] - b[0], a[1] - b[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]); if (l1 < minEdge || l2 < minEdge) continue;
      const d1 = [(a[0] - b[0]) / l1, (a[1] - b[1]) / l1], d2 = [(c[0] - b[0]) / l2, (c[1] - b[1]) / l2], cs = d1[0] * d2[0] + d1[1] * d2[1]; if (cs > Math.cos(25 * Math.PI / 180) || cs < -Math.cos(25 * Math.PI / 180)) continue;   // a real turn (25-155 degrees)
      out.push({ p: b, d: [d1, d2], w: (pl.w || 1) * Math.min(l1, l2) });
    }
  }
  return out;
}
// the turn that lines a picture's (or drawing's) main directions up with the main directions of the lots and roads round the site (a picture with no clear
// match is laid over the site this way): length-weighted histograms of line direction, folded to a quarter turn; of the four ways that fit, the one nearest r0
function ovRotGuess(doc, model, r0) {
  const H = n => new Float64Array(n), NB = 90, hi = H(NB), hg = H(NB);
  const add = (h, a, b, w) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L <= 0) return; let t = Math.atan2(dy, dx) * 180 / Math.PI; t = ((t % 90) + 90) % 90; h[Math.floor(t) % NB] += L * (w || 1); };
  const bb = doc.raster ? [0, 0, doc.raster.w, doc.raster.h] : doc.bbox, bw = bb[2] - bb[0], bh = bb[3] - bb[1], edge = q => q[0] - bb[0] < 0.04 * bw || bb[2] - q[0] < 0.04 * bw || q[1] - bb[1] < 0.04 * bh || bb[3] - q[1] < 0.04 * bh;
  for (const p of doc.prims || []) if (p.k === 'p' && !p.hatch && !p.vtxt) { const P = p.c && p.P.length > 2 ? p.P.concat([p.P[0]]) : p.P; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; if (edge(a) && edge(b)) continue; if (Math.abs(b[0] - a[0]) > 0.6 * bw || Math.abs(b[1] - a[1]) > 0.6 * bh) continue; add(hi, a, b, p.wt || 1); } }   // (the sheet border and lines along the edge of the picture are left out)
  const outer = (subjOut(model).outer || []), cQ = outer.length ? ovCentroid(ovClean(outer[0])) : [model.plan.cx, model.plan.cy], R = 120;
  const ring = (r, w) => { for (let i = 0; i < r.length - 1; i++) if (Math.hypot(r[i][0] - cQ[0], r[i][1] - cQ[1]) < R) add(hg, r[i], r[i + 1], w); };
  for (const r of outer) ring(r, 2);
  for (const f of model.lots || []) for (const r of (f.geometry && f.geometry.rings) || []) ring(r, 1);
  for (const f of model.roads || []) for (const r of (f.geometry && f.geometry.rings) || []) ring(r, 1);
  for (const f of model.streets || []) for (const pth of (f.geometry && f.geometry.paths) || []) ring(pth, 1.5);
  const peak = h => { let tot = 0; for (const v of h) tot += v; if (tot <= 0) return null; let best = -1, bi = 0; for (let i = 0; i < NB; i++) { let v = 0; for (let k = -2; k <= 2; k++) v += h[(i + k + NB) % NB] * (3 - Math.abs(k)); if (v > best) { best = v; bi = i; } } return { a: (bi + 0.5) * Math.PI / 180, share: best / (9 * tot) }; };
  let pi = peak(hi); const pg = peak(hg); if (!pi || !pg) return { r: r0, aligned: false };
  { const sq = a => Math.min(a, Math.PI / 2 - a) < 3 * Math.PI / 180;   // square to the picture: often the title block and frames; a strong second direction is the plan itself
    if (sq(pi.a)) { const h2 = hi.slice(); for (let k = -4; k <= 4; k++) { h2[(k + NB) % NB] = 0; } const p2 = peak(h2); if (p2 && p2.share * 9 > 0) { let t1 = 0, t2 = 0; for (let i = 0; i < NB; i++) { t1 += hi[i]; } for (let i = 0; i < NB; i++) t2 += h2[i]; if (t2 > 0.3 * t1) pi = p2; } } }
  let bestR = r0, bd = 9; for (let k = -4; k <= 4; k++) { const r = pg.a - pi.a + k * Math.PI / 2, d = Math.abs(ovAng(r - r0)); if (d < bd) { bd = d; bestR = ovAng(r); } }
  return { r: bestR, aligned: true, share: pi.share };
}

// ---- a site boundary traced by hand over the drawing (the trace preview): each traced stretch is moved onto the drawing's own line closest to it,
// the corners are where those lines meet, and the traced outline is then fitted to the subject site boundary
function ovTraceSegs(doc) {   // the drawing's lines as segments [ax, ay, bx, by] (no hatching, text, contours or surface faces)
  if (doc._trSegs) return doc._trSegs; const S = [];
  for (const p of doc.prims || []) {
    if (p.hatch || p.vtxt || p.tin || p.ct) continue;
    if (p.k === 'p') { const P = p.P; for (let i = 0; i + 1 < P.length; i++) S.push([P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]]); if (p.c && P.length > 2) S.push([P[P.length - 1][0], P[P.length - 1][1], P[0][0], P[0][1]]); }
    else if (p.k === 'f') for (const r of p.L) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; S.push([a[0], a[1], b[0], b[1]]); }
  }
  doc._trSegs = S; return S;
}
function ovSnapLine(a, b, segs, tol) {   // the drawing's line closest to the traced stretch a-b (within tol, near parallel, running along a good part of it): { p, d } or null
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 1e-12) return null;
  const ux = dx / L, uy = dy / L, nx = -uy, ny = ux, x0 = Math.min(a[0], b[0]) - tol, x1 = Math.max(a[0], b[0]) + tol, y0 = Math.min(a[1], b[1]) - tol, y1 = Math.max(a[1], b[1]) + tol, C = [];
  for (const s of segs) {
    if (Math.max(s[0], s[2]) < x0 || Math.min(s[0], s[2]) > x1 || Math.max(s[1], s[3]) < y0 || Math.min(s[1], s[3]) > y1) continue;
    const sx = s[2] - s[0], sy = s[3] - s[1], sl = Math.hypot(sx, sy); if (sl < 1e-12 || Math.abs((sx * ux + sy * uy) / sl) < 0.978) continue;   // within about 12° of the trace
    const t0 = (s[0] - a[0]) * ux + (s[1] - a[1]) * uy, t1 = (s[2] - a[0]) * ux + (s[3] - a[1]) * uy, o0 = (s[0] - a[0]) * nx + (s[1] - a[1]) * ny, o1 = (s[2] - a[0]) * nx + (s[3] - a[1]) * ny;
    const lo = Math.max(0, Math.min(t0, t1)), hi = Math.min(L, Math.max(t0, t1)); if (hi - lo < Math.min(0.02 * L, 0.3 * tol)) continue;
    const at = t => Math.abs(t1 - t0) < 1e-12 ? (o0 + o1) / 2 : o0 + (o1 - o0) * (t - t0) / (t1 - t0), oa = at(lo), ob = at(hi);
    if (Math.abs(oa) > tol || Math.abs(ob) > tol) continue;
    C.push({ lo, hi, oa, ob, o: (oa + ob) / 2, w: hi - lo });
  }
  if (!C.length) return null;
  // the pieces grouped into lines (pieces lying on one straight line: a boundary drawn dashed or in bits is one line); the closest line that runs along the trace wins
  C.sort((p, q) => Math.abs(p.o) - Math.abs(q.o)); if (C.length > 400) C.length = 400;
  const band = Math.max(0.03 * tol, 0.002 * L); let best = null;
  for (const sd of C) {
    const m = (sd.ob - sd.oa) / Math.max(1e-12, sd.hi - sd.lo), on = t => sd.oa + m * (t - sd.lo), memb = []; let w = 0, wo = 0;
    for (const c of C) if (Math.abs(c.oa - on(c.lo)) <= band && Math.abs(c.ob - on(c.hi)) <= band) { memb.push(c); w += c.w; wo += c.w * Math.abs(c.o); }
    const cov = Math.min(1, w / L), sc = Math.min(1, cov / 0.4) * Math.exp(-3 * Math.pow(wo / w / tol, 2)); if (!best || sc > best.sc) best = { sc, memb, cov };   // closeness first: a line running along 40% of the stretch or more counts as running along it
  }
  if (best.cov < 0.1) return null;
  let Sw = 0, St = 0, So = 0, Stt = 0, Sto = 0;   // a straight line through the group (o = m t + c, along the trace)
  for (const c of best.memb) for (const [t, o] of [[c.lo, c.oa], [c.hi, c.ob]]) { Sw += c.w; St += c.w * t; So += c.w * o; Stt += c.w * t * t; Sto += c.w * t * o; }
  const den = Sw * Stt - St * St, m = Math.abs(den) > 1e-12 * Sw * Sw * (L * L + 1) ? (Sw * Sto - St * So) / den : 0, c = (So - m * St) / Sw, dl = Math.hypot(1, m);
  return { p: [a[0] + nx * c, a[1] + ny * c], d: [(ux + nx * m) / dl, (uy + ny * m) / dl], cov: best.cov };
}
// lines: [{ pts: [[x, y]…] (drawing coordinates), closed, tol }] → the same lines on the drawing's linework, with which points are true corners
function ovSnapTrace(doc, lines) {
  const segs = ovTraceSegs(doc); let ns = 0, ne = 0;
  const out = lines.filter(l => l.pts.length >= 2).map(ln => {
    const P = ln.pts, n = P.length, cl = !!ln.closed && n >= 3, m = cl ? n : n - 1, tol = ln.tol, Ls = [];
    for (let i = 0; i < m; i++) { const a = P[i], b = P[(i + 1) % n], s = ovSnapLine(a, b, segs, tol); ne++; if (s) ns++; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; Ls.push(s || { p: a, d: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], raw: true }); }
    const cross = (A, B) => { const det = A.d[0] * B.d[1] - A.d[1] * B.d[0]; if (Math.abs(det) < Math.sin(8 * Math.PI / 180)) return null; const t = ((B.p[0] - A.p[0]) * B.d[1] - (B.p[1] - A.p[1]) * B.d[0]) / det; return [A.p[0] + A.d[0] * t, A.p[1] + A.d[1] * t]; };
    const proj = (A, q) => { const t = (q[0] - A.p[0]) * A.d[0] + (q[1] - A.p[1]) * A.d[1]; return [A.p[0] + A.d[0] * t, A.p[1] + A.d[1] * t]; };
    const V = [], corner = [];
    for (let i = 0; i < n; i++) {
      const prev = cl ? Ls[(i - 1 + m) % m] : i > 0 ? Ls[i - 1] : null, next = cl ? Ls[i % m] : i < m ? Ls[i] : null;
      let v = prev && next ? cross(prev, next) : null; if (v && Math.hypot(v[0] - P[i][0], v[1] - P[i][1]) > 4 * tol) v = null;   // a corner far from where it was clicked is not trusted
      corner.push(!!v);
      if (!v) { const q = []; if (prev) q.push(proj(prev, P[i])); if (next) q.push(proj(next, P[i])); v = [q.reduce((s, z) => s + z[0], 0) / q.length, q.reduce((s, z) => s + z[1], 0) / q.length]; }
      V.push(v);
    }
    return { pts: V, closed: cl, corner, raw: Ls.map(l => !!l.raw) };
  });
  return { lines: out, snapped: ns, edges: ne };
}
function ovIcpOpen(D, Q, T0, iters) {   // slide the traced points onto the site outline (one way: the trace may cover only part of it)
  let T = Object.assign({}, T0);
  for (let it = 0; it < iters; it++) {
    const loc = [], gro = [], dd = [];
    for (const p of D) { const g = ovToGround(T, p[0], p[1]), n = ovNearRing(g, Q); loc.push(p); gro.push(n.q); dd.push(n.d); }
    const med = dd.slice().sort((a, b) => a - b)[dd.length >> 1], cut = Math.max(2.5 * med, 1e-6), L2 = [], G2 = [];
    for (let i = 0; i < dd.length; i++) if (dd[i] <= cut) { L2.push(loc[i]); G2.push(gro[i]); }
    if (L2.length < 4) break; const sol = ovSolve(L2, G2); if (!sol) break;
    const moved = Math.hypot(sol.T.tx - T.tx, sol.T.ty - T.ty) + Math.abs(sol.T.r - T.r) * 10 + Math.abs(Math.log(sol.T.s / T.s)) * 10; T = sol.T; if (moved < 1e-7) break;
  }
  return T;
}
// the snapped trace (ovSnapTrace().lines) fitted to the subject site: each full side of the trace is tried on each side of the site (both ways round), scored by how close
// the whole trace then lies to the boundary and how much of the boundary it covers, and the best few are slid into place
function ovFitTrace(lines, model, doc) {
  const outer = ((subjOut(model).outer) || []).filter(r => r.length >= 3).map(ovClean).sort((a, b) => Math.abs(ovAreaS(b)) - Math.abs(ovAreaS(a)));
  const L = lines.filter(l => l.pts.length >= 2); if (!outer.length || !L.length) return null;
  const Q = outer[0], aQ = Math.abs(ovAreaS(Q)), sz = Math.sqrt(aQ), cQ = ovCentroid(Q), perQ = Q.reduce((s, p, i) => s + Math.hypot(p[0] - Q[(i + 1) % Q.length][0], p[1] - Q[(i + 1) % Q.length][1]), 0);
  const segsOf = l => { const S = [], n = l.pts.length; for (let i = 0; i < (l.closed ? n : n - 1); i++) S.push([l.pts[i], l.pts[(i + 1) % n]]); return S; }, TS = [].concat(...L.map(segsOf));
  const tot = TS.reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0); if (tot <= 0) return null;
  const dense = k => { const st = tot / k, out = []; for (const [a, b] of TS) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / st)); for (let j = 0; j <= n; j++) out.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); } return out; };
  const D1 = dense(90), D2 = dense(260), QD = ovDense(Q, 120);
  const rings = L.filter(l => l.closed && l.pts.length >= 3).map(l => ({ r: l.pts, a: Math.abs(ovAreaS(l.pts)) }));
  const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  const cost = (T, D) => {
    let s = 0; for (const p of D) { const g = ovToGround(T, p[0], p[1]); s += Math.min(ovNearRing(g, Q).d, 0.3 * sz); } const md = s / D.length;
    let cv = 0; const tl = 0.04 * sz / T.s; for (const q of QD) { const l = ovToLocal(T, q[0], q[1]); for (const [a, b] of TS) if (segD(l, a, b) < tl) { cv++; break; } } cv /= QD.length;
    let io = 0; for (const R of rings) io += 1 - ovIoU(R.r.map(p => ovToGround(T, p[0], p[1])), Q, R.a * T.s * T.s, aQ);
    return { c: 2 * md / sz + 0.4 * (1 - cv) + 0.5 * io / Math.max(1, rings.length), md, cv };
  };
  // the full sides of the trace (corner to corner); with none, every traced stretch
  let E = [];
  for (const l of L) { const ci = l.pts.map((_, i) => i).filter(i => l.corner[i]); if (l.closed) { if (ci.length >= 2) for (let k = 0; k < ci.length; k++) E.push([l.pts[ci[k]], l.pts[ci[(k + 1) % ci.length]]]); } else for (let k = 0; k + 1 < ci.length; k++) E.push([l.pts[ci[k]], l.pts[ci[k + 1]]]); }
  if (!E.length) E = TS.slice();
  const eMax = Math.max(...E.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]))); E = E.filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.04 * eMax).sort((u, v) => Math.hypot(v[1][0] - v[0][0], v[1][1] - v[0][1]) - Math.hypot(u[1][0] - u[0][0], u[1][1] - u[0][1])).slice(0, 14);
  const hyps = [];
  for (const [p0, p1] of E) for (let i = 0; i < Q.length; i++) {
    const q0 = Q[i], q1 = Q[(i + 1) % Q.length]; if (Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) < 0.005 * perQ) continue;
    for (const [g0, g1] of [[q0, q1], [q1, q0]]) { const T = ovFrom2(p0, p1, g0, g1); if (!T || !(T.s > 0)) continue; hyps.push({ T, k: cost(T, D1).c }); }
  }
  if (!hyps.length) return null;
  hyps.sort((a, b) => a.k - b.k); const keep = [];
  for (const h of hyps) { if (keep.length >= 10) break; if (keep.every(k => Math.abs(ovAng(k.T.r - h.T.r)) > 0.03 || Math.hypot(k.T.tx - h.T.tx, k.T.ty - h.T.ty) > 0.05 * sz || Math.abs(Math.log(k.T.s / h.T.s)) > 0.03)) keep.push(h); }
  const fin = keep.map(h => {
    let T = h.T, c0 = cost(T, D2);
    const U = rings.length === 1 && L.length === 1 ? ovIcp(rings[0].r, Q, T, 14) : ovIcpOpen(D2, Q, T, 16), c1 = cost(U, D2); if (c1.c <= c0.c + 0.002) { T = U; c0 = c1; }
    return { T, c: c0.c, md: c0.md, cv: c0.cv };
  }).sort((a, b) => a.c - b.c);
  // near equal answers (a plain lot traced all round fits both ways round): the north arrow, then the neighbouring lots and the street name, decide
  const near = fin.filter(h => h.c <= fin[0].c + 0.02 && Math.abs(ovAng(h.T.r - fin[0].T.r)) > 0.3);
  let best = fin[0], how = '';
  if (near.length) {
    const cand = [fin[0]].concat(near), NA = doc && doc.type !== 'img' ? ovNorth(doc) : null;
    if (NA && NA.conf > 0.6) { best = cand.slice().sort((a, b) => Math.abs(ovAng(a.T.r - NA.r)) - Math.abs(ovAng(b.T.r - NA.r)))[0]; how = 'north'; }
    else {
      try { const ft = doc ? ovFeatures(doc, model, cQ, sz) : null; if (ft && ft.any) { for (const h of cand) { const f = ft.score(h.T); h.f = 0.10 * f.lots + 0.14 * f.street; } const srt = cand.slice().sort((a, b) => (a.c - a.f) - (b.c - b.f)); if ((srt[1].c - srt[1].f) - (srt[0].c - srt[0].f) > 0.03) { best = srt[0]; how = 'features'; } } } catch (e) { /* the closest fit stands */ }
      if (!how) best = cand.slice().sort((a, b) => Math.abs(ovAng(a.T.r)) - Math.abs(ovAng(b.T.r)))[0];   // nothing to go by: the way that turns the drawing least (most are drawn about north up)
    }
  }
  return { T: best.T, md: best.md, cov: best.cv, cost: best.c, ambig: near.length > 0 && !how, how, alts: near.length };
}
