// ==============================================================================================================
// engine/17-aerial-pavement-and-road-edges.js – Reading the aerial photo: pavement (driveways, car parks) and road edges picked out by colour. A first pass only; it draws nothing it is unsure of.
// ==============================================================================================================
// ---- first pass at the pavement (driveways, car parks, paths) from the aerial photo. Only what is clear is drawn: if the colours are not distinct enough, or an area is ragged, nothing is drawn for it.
// img: { W, H, data (RGBA), x0 (ground x of the left edge), y1 (ground y of the top edge), gx, gy (metres per pixel), shift: [x, y] ground shift of the picture }
// The work is done on a grid turned to the lot's own direction, so the outlines come out square to the lot. Returns { polys: [{ pts (ground), area, conf }], diag }.
function pavDetect(img, model, opt) {
  opt = Object.assign({ cell: 0.2, sMax: 0.17, vMin: 0.30, vMax: 0.93, exgMax: 0.04, texMax: 10, minArea: 7, minConf: 0.55 }, opt || {});
  const PC = polyClip(), diag = { reason: '', free: 0, cand: 0, comps: 0, kept: 0 }, out = { polys: [], diag };
  const so = subjOut(model), outer = (so.outer || []).filter(r => r.length >= 3), inner = (so.inner || []).filter(r => r.length >= 3);
  if (!outer.length || !img || !img.data) { diag.reason = 'no aerial or no site'; return out; }
  if (Math.max(img.gx, img.gy) > 0.4) { diag.reason = 'the aerial is too coarse to see paving'; return out; }
  const big = outer.slice().sort((a, b) => Math.abs(ovAreaS(b)) - Math.abs(ovAreaS(a)))[0];
  let li = 0, ll = 0; big.forEach((p, i) => { const q = big[(i + 1) % big.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > ll) { ll = l; li = i; } });
  const th = Math.atan2(big[(li + 1) % big.length][1] - big[li][1], big[(li + 1) % big.length][0] - big[li][0]), c = Math.cos(th), s = Math.sin(th);
  const toUV = p => [c * p[0] + s * p[1], -s * p[0] + c * p[1]], toXY = (u, v) => [c * u - s * v, s * u + c * v];
  const sUV = outer.map(r => r.map(toUV)), iUV = inner.map(r => r.map(toUV));
  let u0 = 1e18, v0 = 1e18, u1 = -1e18, v1 = -1e18; for (const r of sUV) for (const p of r) { u0 = Math.min(u0, p[0]); u1 = Math.max(u1, p[0]); v0 = Math.min(v0, p[1]); v1 = Math.max(v1, p[1]); }
  const cs = Math.max(opt.cell, Math.sqrt((u1 - u0 + 3) * (v1 - v0 + 3) / 1.3e6)); u0 -= 1.5; v0 -= 1.5;
  const W = Math.ceil((u1 - u0 + 1.5) / cs), H = Math.ceil((v1 - v0 + 1.5) / cs), N = W * H; if (N < 100) { diag.reason = 'the site is too small'; return out; }
  const raster = (rings, evenOdd) => {   // cells (centres) inside the rings
    const m = new Uint8Array(N), xs = [];
    for (let j = 0; j < H; j++) {
      const y = v0 + (j + 0.5) * cs; xs.length = 0;
      for (const r of rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) { const i0 = Math.max(0, Math.ceil((xs[k] - u0) / cs - 0.5)), i1 = Math.min(W - 1, Math.floor((xs[k + 1] - u0) / cs - 0.5)); for (let i = i0; i <= i1; i++) m[j * W + i] = 1; }
    }
    return m;
  };
  const site = raster(sUV.concat(iUV)), bRings = []; for (const b of model.buildings || []) for (const r of b.rings || []) if (r.length >= 3) bRings.push(r.map(toUV)); for (const r of opt.extraBld || []) if (r.length >= 3) bRings.push(r.map(toUV));
  const bld = new Uint8Array(N); for (const r of bRings) { const m = raster([r]); for (let i = 0; i < N; i++) if (m[i]) bld[i] = 1; }
  const dil = (m, r) => { const t = new Uint8Array(N), o = new Uint8Array(N); for (let j = 0; j < H; j++) { const b = j * W; for (let i = 0; i < W; i++) if (m[b + i]) { for (let k = Math.max(0, i - r); k <= Math.min(W - 1, i + r); k++) t[b + k] = 1; } } for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) if (t[j * W + i]) { for (let k = Math.max(0, j - r); k <= Math.min(H - 1, j + r); k++) o[k * W + i] = 1; } return o; };
  const ero = (m, r) => { const inv = new Uint8Array(N); for (let i = 0; i < N; i++) inv[i] = m[i] ? 0 : 1; const d = dil(inv, r); for (let i = 0; i < N; i++) inv[i] = d[i] ? 0 : 1; return inv; };
  const bufR = Math.max(1, Math.round(0.4 / cs)), bldD = dil(bld, bufR);
  // the photo, one colour for each cell (averaged from four samples)
  const R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N), sh = img.shift || [0, 0], d = img.data, IW = img.W, IH = img.H;
  const samp = (x, y, o) => {
    const u = (x - sh[0] - img.x0) / img.gx - 0.5, v = (img.y1 - (y - sh[1])) / img.gy - 0.5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= IW - 1 || j >= IH - 1) return false;
    const fu = u - i, fv = v - j, k = (j * IW + i) * 4, k2 = k + IW * 4;
    for (let q = 0; q < 3; q++) o[q] += (d[k + q] * (1 - fu) + d[k + 4 + q] * fu) * (1 - fv) + (d[k2 + q] * (1 - fu) + d[k2 + 4 + q] * fu) * fv;
    return true;
  };
  const inImg = new Uint8Array(N), q4 = cs / 4, tmp = [0, 0, 0];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i; if (!site[k]) continue; const uc = u0 + (i + 0.5) * cs, vc = v0 + (j + 0.5) * cs; tmp[0] = tmp[1] = tmp[2] = 0; let n = 0;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = toXY(uc + a * q4, vc + b * q4); if (samp(p[0], p[1], tmp)) n++; }
    if (n === 4) { R[k] = tmp[0] / 4; G[k] = tmp[1] / 4; B[k] = tmp[2] / 4; inImg[k] = 1; }
  }
  const L = new Float32Array(N); for (let k = 0; k < N; k++) L[k] = 0.299 * R[k] + 0.587 * G[k] + 0.114 * B[k];
  const free = new Uint8Array(N); let nFree = 0; for (let k = 0; k < N; k++) if (site[k] && inImg[k] && !bldD[k]) { free[k] = 1; nFree++; }
  diag.free = nFree * cs * cs; if (diag.free < 20) { diag.reason = 'no open ground to look at'; return out; }
  // what each cell looks like: grey (little colour), not green, not blue, not too dark or bright, and smooth
  const cand = new Uint8Array(N); let nCand = 0, nGreen = 0;
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const k = j * W + i; if (!free[k]) continue;
    const r = R[k] / 255, g = G[k] / 255, b = B[k] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx > 0 ? (mx - mn) / mx : 0, exg = 2 * g - r - b;
    if (exg > 0.12 && g > r && g > b) nGreen++;
    if (sat > opt.sMax || mx < opt.vMin || mx > opt.vMax || exg > opt.exgMax || b - r > 0.07) continue;
    let m = 0, m2 = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const v = L[k + dj * W + di]; m += v; m2 += v * v; } m /= 9; const sd = Math.sqrt(Math.max(0, m2 / 9 - m * m));
    if (sd > opt.texMax) continue; cand[k] = 1; nCand++;
  }
  diag.cand = nCand * cs * cs; diag.green = nGreen * cs * cs;
  if (nCand * cs * cs < opt.minArea) { diag.reason = 'no paving that is clear in the aerial'; return out; }
  if (nCand > 0.88 * nFree && nGreen < 0.03 * nFree) { diag.reason = 'almost all of the site looks the same colour, so paving cannot be told apart'; return out; }
  // tidy: take away thin lines, bridge small gaps (tyre marks, joints, cars), fill small holes
  const r1 = 1, r2 = Math.max(1, Math.round(0.5 / cs));
  let m = dil(ero(cand, r1), r1); for (let k = 0; k < N; k++) if (!free[k]) m[k] = 0;
  const orig = m.slice(); m = ero(dil(m, r2), r2); for (let k = 0; k < N; k++) if (!free[k] && !(m[k] && site[k] && inImg[k] && !bld[k])) m[k] = 0;
  const lab = new Int32Array(N).fill(-1), stack = [];
  const label = (mask, want, from, id) => { const cells = []; stack.length = 0; stack.push(from); lab[from] = id; while (stack.length) { const k = stack.pop(); cells.push(k); const i = k % W, j = (k - i) / W; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= W || b >= H) continue; const kk = b * W + a; if (lab[kk] < 0 && !!mask[kk] === want) { lab[kk] = id; stack.push(kk); } } } return cells; };
  // holes: areas that are not pavement but are shut in by pavement; small ones that are not green (cars, bins, markings) are filled
  { lab.fill(-1); let id = 0; for (let k = 0; k < N; k++) if (lab[k] < 0 && !m[k] && site[k]) { const cells = label(m, false, k, id++); let edge = false, green = 0; for (const q of cells) { const i = q % W, j = (q - i) / W; if (i === 0 || j === 0 || i === W - 1 || j === H - 1 || !site[q - 1] || !site[q + 1] || !site[q - W] || !site[q + W]) edge = true; const r = R[q] / 255, g = G[q] / 255, b = B[q] / 255; if (2 * g - r - b > 0.1) green++; } if (!edge && cells.length * cs * cs < 14 && green < 0.3 * cells.length) for (const q of cells) m[q] = 1; } }
  // grow back to the building walls (the cells next to a wall were left out of the colour test)
  { const g = dil(m, bufR); for (let k = 0; k < N; k++) if (g[k] && bldD[k] && !bld[k] && site[k] && inImg[k]) m[k] = 1; }
  const bldNear = dil(bld, Math.max(2, Math.round(1.6 / cs)));   // a thin strip hard against a wall is most likely the edge of a roof that the outline misses, not paving
  lab.fill(-1); let cid = 0; const found = [];
  for (let k = 0; k < N; k++) if (lab[k] < 0 && m[k]) found.push({ id: cid, cells: label(m, true, k, cid++) });
  diag.comps = found.length;
  const keep = [];
  for (const f of found) {
    const cells = f.cells, area = cells.length * cs * cs; if (area < opt.minArea) continue;
    // how clearly the area stands out from what is next to it, how smooth its colour is, how much of it is original (not filled in), and how compact the shape is
    let mr = 0, mg = 0, mb = 0, nOrig = 0; for (const q of cells) { mr += R[q]; mg += G[q]; mb += B[q]; if (orig[q] && cand[q]) nOrig++; } mr /= cells.length; mg /= cells.length; mb /= cells.length;
    const own = new Uint8Array(N); for (const q of cells) own[q] = 1; const ring = dil(own, 2); let nb = 0, dsum = 0;
    for (let q = 0; q < N; q++) if (ring[q] && !own[q] && free[q] && !m[q]) { nb++; dsum += Math.min(0.35, Math.hypot(R[q] - mr, G[q] - mg, B[q] - mb) / 255); }
    const edge = nb >= 25 ? dsum / nb : 0.35;   // an area that is shut in by walls and the boundary has no open edge to judge: it is judged on its colour alone
    let bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1; for (const q of cells) { const i = q % W, j = (q - i) / W; if (i < bx0) bx0 = i; if (i > bx1) bx1 = i; if (j < by0) by0 = j; if (j > by1) by1 = j; }
    let per = 0; for (const q of cells) { const i = q % W; if (!m[q - 1] || i === 0) per++; if (!m[q + 1] || i === W - 1) per++; if (q < W || !m[q - W]) per++; if (q >= N - W || !m[q + W]) per++; }
    const compact = Math.min(1, 4 * Math.sqrt(cells.length) / Math.max(1, per)), origF = nOrig / cells.length, width = 2 * cells.length / Math.max(1, per);
    const conf = 0.35 * Math.min(1, edge / 0.10) + 0.25 * Math.min(1, compact / 0.6) + 0.25 * Math.min(1, Math.max(0, (origF - 0.5) / 0.35)) + 0.15 * Math.min(1, width * cs / 1.6);
    let nw = 0; for (const q of cells) if (bldNear[q]) nw++; const wallF = nw / cells.length;
    f.stat = { area, edge, compact, origF, width: width * cs, conf, wallF };
    if (conf >= opt.minConf && edge >= 0.05 && origF >= 0.6 && width * cs >= 0.9 && !(wallF > 0.75 && width * cs < 2.2)) keep.push(f);
  }
  if (!keep.length) { diag.reason = diag.reason || 'no paving that is clear in the aerial'; return out; }
  // an area that takes in almost everything that is not a building is not believed (it is probably the colour of the whole yard)
  const tot = keep.reduce((a, f) => a + f.stat.area, 0); if (tot > 0.85 * diag.free && nGreen < 0.03 * nFree) { diag.reason = 'almost all of the open ground looks the same colour, so paving cannot be told apart'; return out; }
  // outlines
  const sitePoly = (() => { if (!PC) return null; try { let mp = PC.union(...outer.map(r => [[r.map(p => [p[0], p[1]]).concat([[r[0][0], r[0][1]]])]])); for (const r of inner) mp = PC.difference(mp, [[r.map(p => [p[0], p[1]]).concat([[r[0][0], r[0][1]]])]]); return mp; } catch (e) { return null; } })();
  const dp = (pts, tol) => {   // Douglas-Peucker for a closed ring
    if (pts.length < 5) return pts; let b = 0, best = -1; for (let i = 1; i < pts.length; i++) { const dd = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (dd > best) { best = dd; b = i; } }
    const rec = (lo, hi, o) => { let md = -1, mi = -1; const A = pts[lo % pts.length], Bq = pts[hi % pts.length], dx = Bq[0] - A[0], dy = Bq[1] - A[1], L = Math.hypot(dx, dy) || 1; for (let i = lo + 1; i < hi; i++) { const P = pts[i % pts.length], dd = Math.abs((P[0] - A[0]) * dy - (P[1] - A[1]) * dx) / L; if (dd > md) { md = dd; mi = i; } } if (md > tol) { rec(lo, mi, o); o.push(pts[mi % pts.length]); rec(mi, hi, o); } };
    const o1 = [pts[0]]; rec(0, b, o1); o1.push(pts[b]); rec(b, pts.length, o1); return o1;
  };
  for (const f of keep) {
    const own = new Uint8Array(N); for (const q of f.cells) own[q] = 1;
    // the outer boundary of the cells, followed edge by edge
    const edges = new Map(), key = (x, y) => x * 100003 + y;
    const add = (x0, y0, x1, y1) => { const kk = key(x0, y0); let a = edges.get(kk); if (!a) edges.set(kk, a = []); a.push([x1, y1]); };
    for (const q of f.cells) { const i = q % W, j = (q - i) / W; if (j === 0 || !own[q - W]) add(i, j, i + 1, j); if (i === W - 1 || !own[q + 1]) add(i + 1, j, i + 1, j + 1); if (j === H - 1 || !own[q + W]) add(i + 1, j + 1, i, j + 1); if (i === 0 || !own[q - 1]) add(i, j + 1, i, j); }
    let loops = []; const usedE = new Set();
    for (const [kk, tos] of edges) for (let t = 0; t < tos.length; t++) {
      const id0 = kk + ':' + t; if (usedE.has(id0)) continue; const sx = Math.floor(kk / 100003), sy = kk % 100003, loop = [[sx, sy]]; let cx = sx, cy = sy, ci = t, guard = 0;
      for (;;) { const ck = key(cx, cy), arr = edges.get(ck); usedE.add(ck + ':' + ci); const nx = arr[ci][0], ny = arr[ci][1]; if (nx === sx && ny === sy) break; loop.push([nx, ny]); cx = nx; cy = ny; const na = edges.get(key(cx, cy)); if (!na) break; ci = 0; while (ci < na.length - 1 && usedE.has(key(cx, cy) + ':' + ci)) ci++; if (++guard > 400000) break; }
      loops.push(loop);
    }
    const ar = lp => { let a = 0; for (let i = 0; i < lp.length; i++) { const p = lp[i], q = lp[(i + 1) % lp.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
    loops.sort((a, b) => Math.abs(ar(b)) - Math.abs(ar(a))); const main = loops[0]; if (!main || main.length < 4) continue;
    let holes = 0; for (let i = 1; i < loops.length; i++) holes += Math.abs(ar(loops[i])) * cs * cs; if (holes > Math.max(20, 0.12 * f.stat.area)) { f.stat.reason = 'holes'; continue; }
    const uv = main.map(p => [u0 + p[0] * cs, v0 + p[1] * cs]), simp = dp(uv, Math.max(0.3, 1.5 * cs));
    if (simp.length < 3 || simp.length > 40) { f.stat.reason = 'ragged'; continue; }
    let g = simp.map(p => toXY(p[0], p[1]));
    let polys = [g];
    if (sitePoly) { try { const mp = PC.intersection(sitePoly, [[g.concat([g[0]])]]); polys = mp.map(P => P[0].slice(0, -1)); } catch (e) { /* keep it unclipped */ } }
    for (const P of polys) { if (P.length < 3) continue; const a = Math.abs(ovAreaS(P)); if (a < opt.minArea * 0.6) continue; out.polys.push({ pts: P.map(p => [+p[0].toFixed(3), +p[1].toFixed(3)]), area: a, conf: f.stat.conf }); }
  }
  diag.kept = out.polys.length; diag.stats = found.map(f => f.stat); if (!out.polys.length && !diag.reason) diag.reason = 'no paving that is clear in the aerial';
  return out;
}


// ---- road edges from the aerial photo: the kerb lines estimated from the cadastre are moved onto the edge of the sealed road where the photo shows it clearly.
// Along each estimated line, a profile is taken across the road every metre; the edge is where "sealed road" (dark grey, not green) starts. Runs where the edge is weak,
// jumps about or is hidden (trees, shade, cars) are left out, so only clear edges are drawn. img as for pavDetect. Returns { lines: [{ pts, conf, len }], est: [[pts]], diag }.
function ovDP(pts, tol) {   // Douglas-Peucker for an open line
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) {
    const [i0, i1] = st.pop(), a = pts[i0], b = pts[i1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; let bi = -1, bd = tol;
    for (let i = i0 + 1; i < i1; i++) { const d = Math.abs((pts[i][0] - a[0]) * dy - (pts[i][1] - a[1]) * dx) / L; if (d > bd) { bd = d; bi = i; } }
    if (bi > 0) { keep[bi] = 1; st.push([i0, bi], [bi, i1]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function roadEdgeDetect(img, model, opt) {
  opt = Object.assign({ reach: 40, step: 1.0, R: 6, minEdge: 0.30, minRoad: 0.45, maxJump: 0.7, maxDev: 0.9, minRun: 6, prior: 0.025, setback: 0 }, opt || {});
  const diag = { reason: '', samples: 0, kept: 0, estLen: 0, foundLen: 0 }, out = { lines: [], est: [], diag };
  if (!img || !img.data) { diag.reason = 'no aerial'; return out; }
  if (Math.max(img.gx, img.gy) > 0.5) { diag.reason = 'the aerial is too coarse to see the kerb'; return out; }
  let est; try { est = kerbLines(model); } catch (e) { est = []; }
  if (!est || !est.length) { diag.reason = 'no road reserve beside the site in the cadastre'; return out; }
  const sh = img.shift || [0, 0], d = img.data, IW = img.W, IH = img.H;
  const seal = (x, y) => {   // how much the photo at a ground point looks like a sealed (bitumen) road: 0 to 1, or -1 off the picture
    const u = Math.round((x - sh[0] - img.x0) / img.gx - 0.5), v = Math.round((img.y1 - (y - sh[1])) / img.gy - 0.5); if (u < 0 || v < 0 || u >= IW || v >= IH) return -1;
    const k = (v * IW + u) * 4, r = d[k] / 255, g = d[k + 1] / 255, b = d[k + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx > 0.02 ? (mx - mn) / mx : 0, exg = 2 * g - r - b;
    const c = t => t < 0 ? 0 : t > 1 ? 1 : t;
    return c((0.26 - sat) / 0.12) * c((0.66 - mx) / 0.10) * c((mx - 0.06) / 0.06) * c((0.07 - exg) / 0.06);
  };
  // only near the site
  let sx0 = 1e18, sy0 = 1e18, sx1 = -1e18, sy1 = -1e18; for (const r of model.subject.rings) for (const p of r) { sx0 = Math.min(sx0, p[0]); sx1 = Math.max(sx1, p[0]); sy0 = Math.min(sy0, p[1]); sy1 = Math.max(sy1, p[1]); }
  const ix0 = img.x0 + sh[0] + opt.R + 1, ix1 = img.x0 + sh[0] + IW * img.gx - opt.R - 1, iy1 = img.y1 + sh[1] - opt.R - 1, iy0 = img.y1 + sh[1] - IH * img.gy + opt.R + 1;
  const win = { x0: Math.max(sx0 - opt.reach, ix0), y0: Math.max(sy0 - opt.reach, iy0), x1: Math.min(sx1 + opt.reach, ix1), y1: Math.min(sy1 + opt.reach, iy1) };
  if (!(win.x1 > win.x0 && win.y1 > win.y0)) { diag.reason = 'the aerial does not cover the road'; return out; }
  const nP = Math.round(opt.R / 0.25), offs = []; for (let i = -nP; i <= nP; i++) offs.push(i * 0.25);
  const smooth = (A, h) => A.map((_, i) => { const w = []; for (let j = Math.max(0, i - h); j <= Math.min(A.length - 1, i + h); j++) if (A[j] != null) w.push(A[j]); if (!w.length) return null; w.sort((a, b) => a - b); return w[w.length >> 1]; });
  for (const line of est) for (const piece of clipLine(line, win)) {
    // resample the estimated line every step metres, with the direction across it
    let L = 0; const cum = [0]; for (let i = 1; i < piece.length; i++) { L += Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]); cum.push(L); }
    if (L < opt.minRun) continue; diag.estLen += L; out.est.push(piece);
    const S = []; let seg = 0;
    for (let t = 0; t <= L; t += opt.step) {
      while (seg < piece.length - 2 && cum[seg + 1] < t) seg++;
      const a = piece[seg], b = piece[seg + 1], ll = (cum[seg + 1] - cum[seg]) || 1, f = (t - cum[seg]) / ll, tx = (b[0] - a[0]) / ll, ty = (b[1] - a[1]) / ll;
      S.push({ p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], t: [tx, ty], n: [-ty, tx] });
    }
    // the profile of "sealed road" across the line at each sample (averaged over a metre along it)
    for (const smp of S) {
      smp.prof = offs.map(o => { let a = 0, n = 0; for (const al of [-0.4, 0, 0.4]) { const v = seal(smp.p[0] + smp.n[0] * o + smp.t[0] * al, smp.p[1] + smp.n[1] * o + smp.t[1] * al); if (v >= 0) { a += v; n++; } } return n ? a / n : null; });
    }
    // which side is the road: the side that looks more like seal over the whole line
    let pl = 0, mi = 0; for (const smp of S) for (let i = 0; i < offs.length; i++) { const v = smp.prof[i]; if (v == null) continue; if (offs[i] > 1 && offs[i] < 4) pl += v; else if (offs[i] < -1 && offs[i] > -4) mi += v; }
    const side = pl >= mi ? 1 : -1;
    const wR = Math.round(2 / 0.25), wV = Math.round(1.5 / 0.25);
    for (const smp of S) {
      diag.samples++; let best = null;
      for (let i = wV; i < offs.length - wR; i++) {
        let rs = 0, rn = 0, vs = 0, vn = 0;
        for (let j = 1; j <= wR; j++) { const v = smp.prof[side > 0 ? i + j : i - j]; if (v != null) { rs += v; rn++; } }
        for (let j = 0; j < wV; j++) { const v = smp.prof[side > 0 ? i - j : i + j]; if (v != null) { vs += v; vn++; } }
        if (rn < wR * 0.7 || vn < wV * 0.7) continue;
        const road = rs / rn, verge = vs / vn, e = road - verge - opt.prior * Math.abs(offs[i]);
        if (!best || e > best.e) best = { e, o: offs[i] + 0.125 * side, road, verge };   // the edge is half a step past the last verge sample
      }
      if (best && best.e >= opt.minEdge && best.road >= opt.minRoad) { smp.o = best.o; smp.e = best.e; } else smp.o = null;
    }
    // steady edges only: each offset is checked against its neighbours; then runs of good samples become lines
    const raw = S.map(x => x.o), med = smooth(raw, 3), all = raw.filter(v => v != null).sort((a, b) => a - b), gm = all.length ? all[all.length >> 1] : 0;
    // the kerb runs roughly parallel to the estimate (both follow the road reserve): an edge well away from the line's usual offset is a shadow or a canopy edge
    S.forEach((x, i) => { if (x.o != null && (med[i] == null || Math.abs(x.o - med[i]) > opt.maxJump || Math.abs(x.o - gm) > opt.maxDev)) x.o = null; });
    const med2 = smooth(S.map(x => x.o), 2);
    let run = [], es = 0, gap = 0;
    const flush = () => {
      const len = run.length > 1 ? (run.length - 1) * opt.step : 0;
      if (len >= opt.minRun) { const pts = ovDP(run.map(r => r.q), 0.15); out.lines.push({ pts, conf: +(es / run.length).toFixed(2), len: +len.toFixed(1) }); diag.foundLen += len; diag.kept += run.length; }
      run = []; es = 0; gap = 0;
    };
    S.forEach((x, i) => {
      if (x.o == null || med2[i] == null) { if (run.length && ++gap > 1) flush(); return; }
      gap = 0; const o = med2[i] - opt.setback * side;   // (offsets are along the line's own normal) setback > 0 moves the line from the edge of the seal out towards the verge
      run.push({ q: [x.p[0] + x.n[0] * o, x.p[1] + x.n[1] * o] }); es += x.e;
    });
    flush();
  }
  if (!out.lines.length && !diag.reason) diag.reason = 'no road edge that is clear in the aerial';
  diag.estLen = +diag.estLen.toFixed(1); diag.foundLen = +diag.foundLen.toFixed(1);
  return out;
}

