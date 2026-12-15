// ==============================================================================================================
// engine/25-surface-files-and-coordinates.js – Reading surface files (ASCII grid, XYZ, GeoTIFF) and coordinate systems: Transverse Mercator, GDA94 -> GDA2020, reprojecting a grid.
// ==============================================================================================================
// ---- reading surfaces from files
function surfAsciiGrid(txt) {   // ESRI ASCII grid (.asc): a header, then rows from north to south
  const lines = txt.split(/\r?\n/); const H0 = {}; let k = 0;
  for (; k < lines.length && k < 12; k++) { const m = /^\s*([a-zA-Z_]+)\s+([-+0-9.eE]+)\s*$/.exec(lines[k]); if (!m) break; H0[m[1].toLowerCase()] = +m[2]; }
  const W = H0.ncols | 0, H = H0.nrows | 0, cs = H0.cellsize || H0.dx, cy0 = H0.cellsize || H0.dy || cs; if (!(W > 1 && H > 1 && cs > 0)) throw new Error('not an ASCII grid (no ncols / nrows / cellsize)');
  const x0 = H0.xllcenter != null ? H0.xllcenter : H0.xllcorner + cs / 2, y0 = H0.yllcenter != null ? H0.yllcenter : H0.yllcorner + cy0 / 2, nd = H0.nodata_value;
  const Z = new Float32Array(W * H).fill(NaN); let r = 0, col = 0;
  for (; k < lines.length && r < H; k++) { const t = lines[k].trim(); if (!t) continue; for (const v of t.split(/\s+/)) { const z = +v; const row = H - 1 - r; Z[row * W + col] = (nd != null && Math.abs(z - nd) < 1e-6) || !isFinite(z) ? NaN : z; if (++col >= W) { col = 0; r++; if (r >= H) break; } } }
  return gridStats({ x0, y0, cx: cs, cy: cy0, W, H, Z });
}
function surfXYZ(txt) {   // points x y z (space, comma or tab separated) on a regular grid; gaps stay without a level
  const P = []; for (const line of txt.split(/\r?\n/)) { const v = line.trim().split(/[\s,;]+/); if (v.length < 3) continue; const x = +v[0], y = +v[1], z = +v[2]; if (isFinite(x) && isFinite(y) && isFinite(z)) P.push(x, y, z); }
  const n = P.length / 3; if (n < 9) throw new Error('no x y z points found');
  const step = (o) => { const vals = new Float64Array(n); for (let i = 0; i < n; i++) vals[i] = P[3 * i + o]; vals.sort(); const cnt = new Map(); for (let i = 1; i < n; i++) { const d = Math.round((vals[i] - vals[i - 1]) * 1000) / 1000; if (d > 0) cnt.set(d, (cnt.get(d) || 0) + 1); } let best = 0, bd = 0; for (const [d, c] of cnt) if (c > best) { best = c; bd = d; } return { lo: vals[0], hi: vals[n - 1], d: bd }; };
  const sx = step(0), sy = step(1), c = Math.max(sx.d, sy.d) || 1, W = Math.round((sx.hi - sx.lo) / c) + 1, H = Math.round((sy.hi - sy.lo) / c) + 1;
  if (W * H > 30e6) throw new Error('the points are too far apart or too many for a grid');
  const Z = new Float32Array(W * H).fill(NaN); for (let i = 0; i < n; i++) { const gx = Math.round((P[3 * i] - sx.lo) / c), gy = Math.round((P[3 * i + 1] - sy.lo) / c); Z[gy * W + gx] = P[3 * i + 2]; }
  return gridStats({ x0: sx.lo, y0: sy.lo, cx: c, cy: c, W, H, Z });
}
async function surfGeoTiff(bytes) {   // a GeoTIFF DEM: uncompressed, LZW or Deflate; strips or tiles; float or integer levels; georeferenced by tie point and pixel size
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), le = u8[0] === 0x49;
  const g16 = o => dv.getUint16(o, le), g32 = o => dv.getUint32(o, le);
  if (g16(2) === 43) throw new Error('BigTIFF files are not supported: save it as a standard GeoTIFF or an ASCII grid');
  if (g16(2) !== 42) throw new Error('not a TIFF file');
  const SZ = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 }, T = {}, ifd = g32(4), nt = g16(ifd);
  for (let i = 0; i < nt; i++) {
    const e = ifd + 2 + i * 12, tag = g16(e), type = g16(e + 2), cnt = g32(e + 4), sz = (SZ[type] || 1) * cnt, off = sz <= 4 ? e + 8 : g32(e + 8), v = [];
    if (type === 2) { let s = ''; for (let k = 0; k < cnt; k++) { const ch = u8[off + k]; if (!ch) break; s += String.fromCharCode(ch); } T[tag] = s; continue; }
    for (let k = 0; k < cnt && k < 1e6; k++) { const o = off + k * (SZ[type] || 1); v.push(type === 3 ? g16(o) : type === 4 ? g32(o) : type === 8 ? dv.getInt16(o, le) : type === 9 ? dv.getInt32(o, le) : type === 11 ? dv.getFloat32(o, le) : type === 12 ? dv.getFloat64(o, le) : type === 5 ? g32(o) / g32(o + 4) : u8[o]); }
    T[tag] = v;
  }
  const W = T[256][0], H = T[257][0], bps = (T[258] || [32])[0], comp = (T[259] || [1])[0], pred = (T[317] || [1])[0], spp = (T[277] || [1])[0], fmt = (T[339] || [bps === 32 || bps === 64 ? 3 : 1])[0], planar = (T[284] || [1])[0];
  if (![1, 5, 8, 32946].includes(comp)) throw new Error('this GeoTIFF uses a compression that cannot be read here (code ' + comp + '): save it uncompressed, LZW or Deflate, or as an ASCII grid');
  const B = bps / 8, tiled = !!T[322], tw = tiled ? T[322][0] : W, th = tiled ? T[323][0] : (T[278] ? T[278][0] : H), offs = tiled ? T[324] : T[273], cnts = tiled ? T[325] : T[279];
  const nodata = T[42113] != null ? parseFloat(T[42113]) : null, Z = new Float32Array(W * H).fill(NaN);
  const inflate = async (src) => new Uint8Array(await new Response(new Blob([src]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const lzw = (src, size) => {
    const out = new Uint8Array(size), pre = new Int32Array(4096), suf = new Uint8Array(4096), len = new Int32Array(4096), fst = new Uint8Array(4096); for (let i = 0; i < 256; i++) { pre[i] = -1; suf[i] = i; len[i] = 1; fst[i] = i; }
    let op = 0, bp = 0, next = 258, w = 9, old = -1; const nb = src.length * 8;
    const emit = c => { const L = len[c]; let p = op + L - 1, k = c; while (k >= 0) { if (p < size) out[p] = suf[k]; p--; k = pre[k]; } op += L; };
    while (bp + w <= nb && op < size) {
      let cde = 0; for (let k = 0; k < w; k++) { cde = (cde << 1) | ((src[bp >> 3] >> (7 - (bp & 7))) & 1); bp++; }
      if (cde === 257) break; if (cde === 256) { next = 258; w = 9; old = -1; continue; }
      if (old < 0) { emit(cde); old = cde; continue; }
      if (cde < next) { emit(cde); if (next < 4096) { pre[next] = old; suf[next] = fst[cde]; len[next] = len[old] + 1; fst[next] = fst[old]; next++; } }
      else { if (next < 4096) { pre[next] = old; suf[next] = fst[old]; len[next] = len[old] + 1; fst[next] = fst[old]; next++; } emit(cde); }
      old = cde; if (next + 1 >= (1 << w) && w < 12) w++;
    }
    return out;
  };
  const samples = planar === 2 ? 1 : spp;   // only the first band is used
  for (let t = 0; t < offs.length; t++) {
    if (planar === 2 && t >= offs.length / spp) break;
    const tilesAcross = Math.ceil(W / tw), tx0 = tiled ? (t % tilesAcross) * tw : 0, ty0 = tiled ? Math.floor(t / tilesAcross) * th : t * th, rows = tiled ? th : Math.min(th, H - ty0), cols = tw, need = rows * cols * samples * B;
    let raw = u8.subarray(offs[t], offs[t] + cnts[t]);
    raw = comp === 1 ? raw : comp === 5 ? lzw(raw, need) : await inflate(raw);
    let buf = new Uint8Array(need); buf.set(raw.subarray(0, Math.min(need, raw.length)));
    const rowB = cols * samples * B; let bd = new DataView(buf.buffer), bigE = !le;
    if (pred === 2) {   // horizontal differencing, sample by sample
      for (let r = 0; r < rows; r++) { const o = r * rowB; for (let c2 = samples; c2 < cols * samples; c2++) { const a = o + c2 * B, b = a - samples * B;
        if (B === 1) buf[a] = (buf[a] + buf[b]) & 255; else if (B === 2) bd.setUint16(a, (bd.getUint16(a, le) + bd.getUint16(b, le)) & 0xffff, le); else bd.setUint32(a, (bd.getUint32(a, le) + bd.getUint32(b, le)) >>> 0, le); } }
    } else if (pred === 3) {   // floating point: bytes differenced along the row, then split by byte significance (most significant first)
      const nb2 = new Uint8Array(need);
      for (let r = 0; r < rows; r++) { const o = r * rowB; for (let k = 1; k < rowB; k++) buf[o + k] = (buf[o + k] + buf[o + k - 1]) & 255; const n2 = cols * samples; for (let s2 = 0; s2 < n2; s2++) for (let b = 0; b < B; b++) nb2[o + s2 * B + b] = buf[o + b * n2 + s2]; }
      buf = nb2; bd = new DataView(buf.buffer); bigE = true;
    }
    const rd = o => fmt === 3 ? (B === 4 ? bd.getFloat32(o, !bigE) : bd.getFloat64(o, !bigE)) : fmt === 2 ? (B === 2 ? bd.getInt16(o, !bigE) : B === 4 ? bd.getInt32(o, !bigE) : (buf[o] << 24 >> 24)) : (B === 2 ? bd.getUint16(o, !bigE) : B === 4 ? bd.getUint32(o, !bigE) : buf[o]);
    for (let r = 0; r < rows; r++) { const y = ty0 + r; if (y >= H) break; for (let c2 = 0; c2 < cols; c2++) { const x = tx0 + c2; if (x >= W) break; const z = rd(r * rowB + c2 * samples * B); Z[(H - 1 - y) * W + x] = !isFinite(z) || (nodata != null && Math.abs(z - nodata) < 1e-6) || z < -1000 ? NaN : z; } }
  }
  // georeference
  let ox, oy, sx, sy; const keys = T[34735] || [], gk = {}; for (let i = 4; i + 3 < keys.length; i += 4) gk[keys[i]] = keys[i + 3];
  const isPoint = gk[1025] === 2;
  if (T[33550] && T[33922]) { const [px, py] = T[33550], tp = T[33922]; sx = px; sy = py; ox = tp[3] - tp[0] * px; oy = tp[4] + tp[1] * py; }
  else if (T[34264]) { const m = T[34264]; sx = m[0]; sy = -m[5]; ox = m[3]; oy = m[7]; }
  else throw new Error('this TIFF has no georeference (it is not a GeoTIFF)');
  const half = isPoint ? 0 : 0.5, x0 = ox + half * sx, yTop = oy - half * sy;   // the centre of the top-left cell
  return gridStats({ x0, y0: yTop - (H - 1) * sy, cx: sx, cy: sy, W, H, Z, epsg: gk[3072] || gk[2048] || null });
}
// ---- coordinate systems for imported surfaces: MGA zones on GDA94 or GDA2020 (and latitude / longitude), converted exactly (Krüger series for the
// transverse Mercator projection, and the published 7-parameter transformation between GDA94 and GDA2020). crs: { d: '94' | '20', z: zone } or { d, geo: true }
const TM = (() => { const a = 6378137, f = 1 / 298.257222101, n = f / (2 - f), n2 = n * n, n3 = n2 * n, A = a / (1 + n) * (1 + n2 / 4 + n2 * n2 / 64);
  return { a, f, e2: f * (2 - f), n, A, k0: 0.9996, al: [n / 2 - 2 * n2 / 3 + 5 * n3 / 16, 13 * n2 / 48 - 3 * n3 / 5, 61 * n3 / 240], be: [n / 2 - 2 * n2 / 3 + 37 * n3 / 96, n2 / 48 + n3 / 15, 17 * n3 / 480], de: [2 * n - 2 * n2 / 3 - 2 * n3, 7 * n2 / 3 - 8 * n3 / 5, 56 * n3 / 15] }; })();
function tmFwd(lat, lon, zone) {   // degrees -> MGA easting, northing
  const p = lat * Math.PI / 180, dl = (lon - (zone * 6 - 183)) * Math.PI / 180, c = 2 * Math.sqrt(TM.n) / (1 + TM.n);
  const t = Math.sinh(Math.atanh(Math.sin(p)) - c * Math.atanh(c * Math.sin(p))), xi = Math.atan(t / Math.cos(dl)), eta = Math.atanh(Math.sin(dl) / Math.sqrt(1 + t * t));
  let E = eta, N = xi; for (let j = 1; j <= 3; j++) { E += TM.al[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta); N += TM.al[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta); }
  return [500000 + TM.k0 * TM.A * E, 10000000 + TM.k0 * TM.A * N];
}
function tmInv(E, N, zone) {   // MGA easting, northing -> degrees
  const xi = (N - 10000000) / (TM.k0 * TM.A), eta = (E - 500000) / (TM.k0 * TM.A); let xp = xi, ep = eta;
  for (let j = 1; j <= 3; j++) { xp -= TM.be[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta); ep -= TM.be[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta); }
  const chi = Math.asin(Math.sin(xp) / Math.cosh(ep)); let p = chi; for (let j = 1; j <= 3; j++) p += TM.de[j - 1] * Math.sin(2 * j * chi);
  return [p * 180 / Math.PI, zone * 6 - 183 + Math.atan(Math.sinh(ep) / Math.cos(xp)) * 180 / Math.PI];
}
function gda94to20(lat, lon, back) {   // the GDA94 -> GDA2020 transformation (ICSM, 7 parameters, coordinate frame rotations); back: the other way
  const p = lat * Math.PI / 180, l = lon * Math.PI / 180, a = TM.a, e2 = TM.e2, Nn = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2);
  const X = Nn * Math.cos(p) * Math.cos(l), Y = Nn * Math.cos(p) * Math.sin(l), Z = Nn * (1 - e2) * Math.sin(p), sg = back ? -1 : 1, as = Math.PI / 648000;
  const tx = 0.06155 * sg, ty = -0.01087 * sg, tz = -0.04019 * sg, s = -0.009994e-6 * sg, rx = -0.0394924 * as * sg, ry = -0.0327221 * as * sg, rz = -0.0328979 * as * sg;
  const X2 = tx + (1 + s) * (X + rz * Y - ry * Z), Y2 = ty + (1 + s) * (-rz * X + Y + rx * Z), Z2 = tz + (1 + s) * (ry * X - rx * Y + Z);
  const pr = Math.hypot(X2, Y2); let p2 = Math.atan2(Z2, pr * (1 - e2)); for (let i = 0; i < 6; i++) { const N2 = a / Math.sqrt(1 - e2 * Math.sin(p2) ** 2); p2 = Math.atan2(Z2 + e2 * N2 * Math.sin(p2), pr); }
  return [p2 * 180 / Math.PI, Math.atan2(Y2, X2) * 180 / Math.PI];
}
function crsConv(x, y, from, to) {   // a point from one coordinate system to another
  if (from.d === to.d && !!from.geo === !!to.geo && (from.geo || from.z === to.z)) return [x, y];
  let ll = from.geo ? [y, x] : tmInv(x, y, from.z);
  if (from.d !== to.d) ll = gda94to20(ll[0], ll[1], from.d === '20');
  return to.geo ? [ll[1], ll[0]] : tmFwd(ll[0], ll[1], to.z);
}
const crsOfEpsg = e => { e = +e; if (e >= 28348 && e <= 28358) return { d: '94', z: e - 28300 }; if (e >= 7846 && e <= 7859) return { d: '20', z: e - 7800 }; if (e === 4283) return { d: '94', geo: true }; if (e === 7844 || e === 4326) return { d: '20', geo: true }; return null; };
const crsName = c => c ? (c.d === '94' ? 'GDA94' : 'GDA2020') + (c.geo ? ' latitude / longitude' : ' / MGA zone ' + c.z) : '';
const crsSame = (a, b) => !!a && !!b && a.d === b.d && !!a.geo === !!b.geo && (a.geo || a.z === b.z);
// a grid from its own coordinate system onto the project's: every cell of a new grid (square to the project's axes) looks up its level in the old one.
// The conversion is worked exactly on a coarse lattice and interpolated between (it is smooth), so a big DEM is quick.
function gridReproject(g, from, to) {
  const xs = [g.x0, g.x0 + (g.W - 1) * g.cx], ys = [g.y0, g.y0 + (g.H - 1) * g.cy], cs = []; for (const x of xs) for (const y of ys) cs.push(crsConv(x, y, from, to));
  const mx = g.x0 + (g.W - 1) * g.cx / 2, my = g.y0 + (g.H - 1) * g.cy / 2, p0 = crsConv(mx, my, from, to), p1 = crsConv(mx + g.cx, my, from, to), p2 = crsConv(mx, my + g.cy, from, to);
  let c = Math.max(0.1, Math.min(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), Math.hypot(p2[0] - p0[0], p2[1] - p0[1])));   // the source cell size, in the new system
  const x0 = Math.min(...cs.map(q => q[0])), y0 = Math.min(...cs.map(q => q[1])), x1 = Math.max(...cs.map(q => q[0])), y1 = Math.max(...cs.map(q => q[1])), n0 = ((x1 - x0) / c + 1) * ((y1 - y0) / c + 1); if (n0 > 16e6) c *= Math.sqrt(n0 / 16e6);
  const W = Math.floor((x1 - x0) / c) + 1, H = Math.floor((y1 - y0) / c) + 1, Z = new Float32Array(W * H), S = 16, LW = Math.ceil((W - 1) / S) + 1, LH = Math.ceil((H - 1) / S) + 1, LX = new Float64Array(LW * LH), LY = new Float64Array(LW * LH);
  for (let j = 0; j < LH; j++) for (let i = 0; i < LW; i++) { const q = crsConv(x0 + Math.min(W - 1, i * S) * c, y0 + Math.min(H - 1, j * S) * c, to, from); LX[j * LW + i] = q[0]; LY[j * LW + i] = q[1]; }
  for (let j = 0; j < H; j++) { const lj = Math.min(LH - 2, Math.floor(j / S)), j0 = lj * S, j1 = Math.min(H - 1, (lj + 1) * S), ty = j1 > j0 ? (j - j0) / (j1 - j0) : 0;
    for (let i = 0; i < W; i++) { const li = Math.min(LW - 2, Math.floor(i / S)), i0 = li * S, i1 = Math.min(W - 1, (li + 1) * S), tx = i1 > i0 ? (i - i0) / (i1 - i0) : 0, k00 = lj * LW + li, k10 = k00 + 1, k01 = k00 + LW, k11 = k01 + 1;
      const sx = (LX[k00] * (1 - tx) + LX[k10] * tx) * (1 - ty) + (LX[k01] * (1 - tx) + LX[k11] * tx) * ty, sy = (LY[k00] * (1 - tx) + LY[k10] * tx) * (1 - ty) + (LY[k01] * (1 - tx) + LY[k11] * tx) * ty;
      Z[j * W + i] = gridAt(g, sx, sy); } }
  return gridStats({ x0, y0, cx: c, cy: c, W, H, Z, epsg: null });
}
// a grid in a local survey datum, laid onto MGA through an overlay's transform T (rotation, scale, shift): resampled onto a grid square to MGA
function gridToGround(g, T) {
  const cs = [[g.x0, g.y0], [g.x0 + (g.W - 1) * g.cx, g.y0], [g.x0, g.y0 + (g.H - 1) * g.cy], [g.x0 + (g.W - 1) * g.cx, g.y0 + (g.H - 1) * g.cy]].map(q => ovToGround(T, q[0], q[1]));
  const x0 = Math.min(...cs.map(q => q[0])), y0 = Math.min(...cs.map(q => q[1])), x1 = Math.max(...cs.map(q => q[0])), y1 = Math.max(...cs.map(q => q[1]));
  let c = Math.min(g.cx, g.cy) * T.s; const n0 = ((x1 - x0) / c + 1) * ((y1 - y0) / c + 1); if (n0 > 16e6) c *= Math.sqrt(n0 / 16e6);
  const W = Math.floor((x1 - x0) / c) + 1, H = Math.floor((y1 - y0) / c) + 1, Z = new Float32Array(W * H), kz = T.s < 0.01 && g.zmax > 1700 ? 0.001 : 1;   // (a survey in millimetres has its levels in millimetres too)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const l = ovToLocal(T, x0 + i * c, y0 + j * c); Z[j * W + i] = gridAt(g, l[0], l[1]) * kz; }
  return gridStats({ x0, y0, cx: c, cy: c, W, H, Z, epsg: null, mm: kz !== 1 });
}
function tinBBox(txt) {   // the extent of the 3D faces in a DXF (its own coordinates), to tell which datum it is in
  const L = txt.split(/\r?\n/); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, inF = false;
  for (let i = 0; i + 1 < L.length; i += 2) { const c = L[i].trim(), v = L[i + 1].trim(); if (c === '0') { inF = v === '3DFACE'; continue; } if (!inF) continue; const n = +c; if (n >= 10 && n <= 13) { const x = +v; if (isFinite(x)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } } else if (n >= 20 && n <= 23) { const y = +v; if (isFinite(y)) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } }
  return isFinite(x0) && isFinite(y0) ? [x0, y0, x1, y1] : null;
}
// a shrink-wrap round a gridded TIN: the grid nodes not reached from the edge of the grid through empty nodes are inside the wrap. Any of those with no level
// (a gap or crack between faces, or a hole in the TIN) are filled from the levels round them (layer by layer inwards, then smoothed); the outside stays empty.
// Returns how many nodes were filled
function shrinkWrapFill(Z, W, H) {
  const N = W * H, out = new Uint8Array(N), st = []; const push = k => { if (!out[k] && !(Z[k] === Z[k])) { out[k] = 1; st.push(k); } };
  for (let i = 0; i < W; i++) { push(i); push((H - 1) * W + i); } for (let j = 0; j < H; j++) { push(j * W); push(j * W + W - 1); }
  while (st.length) { const k = st.pop(), i = k % W, j = (k - i) / W; if (i > 0) push(k - 1); if (i < W - 1) push(k + 1); if (j > 0) push(k - W); if (j < H - 1) push(k + W); }
  const hole = []; for (let k = 0; k < N; k++) if (!out[k] && !(Z[k] === Z[k])) hole.push(k); if (!hole.length) return 0;
  const isH = new Uint8Array(N); for (const k of hole) isH[k] = 1;
  const nb8 = (k, fn) => { const i = k % W, j = (k - i) / W; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < W && b < H) fn(b * W + a); } };
  // inwards from the levels round the gap (breadth first): each node the mean of its neighbours that already have a level
  const seen = new Uint8Array(N), q = []; for (const k of hole) { let edge = false; nb8(k, n => { if (!isH[n] && Z[n] === Z[n]) edge = true; }); if (edge) { seen[k] = 1; q.push(k); } }
  for (let h = 0; h < q.length; h++) { const k = q[h]; let s = 0, m = 0; nb8(k, n => { const v = Z[n]; if (v === v) { s += v; m++; } else if (isH[n] && !seen[n]) { seen[n] = 1; q.push(n); } }); if (m) Z[k] = s / m; }
  for (let it = 0; it < 30; it++) for (const k of hole) { let s = 0, m = 0; const i = k % W, j = (k - i) / W;   // then smoothed (the levels round it stay as they are)
    for (const n of [i > 0 ? k - 1 : -1, i < W - 1 ? k + 1 : -1, j > 0 ? k - W : -1, j < H - 1 ? k + W : -1]) { if (n < 0) continue; const v = Z[n]; if (v === v) { s += v; m++; } } if (m) Z[k] = s / m; }
  return hole.length;
}
function surfTinDxf(txt, centre, T, opt) {   // T: the faces are in a local survey datum, placed on MGA through that overlay's transform   // 3D faces in a DXF: a triangle mesh, laid onto a grid; centre: the site, to tell a mesh in millimetres
  const L = txt.split(/\r?\n/), tris = []; let inEnt = false, sec = '';
  const scan = (all) => { for (let i = 0; i + 1 < L.length; i += 2) { const code = L[i].trim(), val = L[i + 1].trim();
      if (code === '0' && val === 'SECTION') { sec = ''; continue; } if (code === '2' && sec === '' && /^[A-Z]+$/.test(val) && L[i - 2] && L[i - 2].trim() === '0') { sec = val; continue; }
      inEnt = all || sec === 'ENTITIES';
      if (inEnt && code === '0' && val === '3DFACE') { const v = {}; let j = i + 2; for (; j + 1 < L.length; j += 2) { const cc = L[j].trim(); if (cc === '0') break; const n = +cc; if (n >= 10 && n <= 33) v[n] = +L[j + 1]; }
        const p = k => [v[10 + k], v[20 + k], v[30 + k] || 0]; if ([10, 20, 11, 21, 12, 22].every(k => isFinite(v[k]))) { const a = p(0), b = p(1), c = p(2), d = isFinite(v[13]) ? p(3) : c; tris.push([a, b, c]); if (Math.hypot(d[0] - c[0], d[1] - c[1]) > 1e-9) tris.push([a, c, d]); } i = j - 2; } } };
  scan(false); if (!tris.length) scan(true);
  if (!tris.length) throw new Error('no 3D faces found in that DXF');
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, zh = -Infinity; for (const t of tris) for (const p of t) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; if (p[2] > zh) zh = p[2]; }
  if (T) {   // local datum (an overlay's transform) or another coordinate system (a function): every vertex onto the project's coordinates (levels in millimetres when the survey is in millimetres)
    const fx = typeof T === 'function' ? T : (x, y) => ovToGround(T, x, y), kz0 = typeof T !== 'function' && T.s < 0.01 && zh > 1700 ? 0.001 : 1; x0 = y0 = Infinity; x1 = y1 = -Infinity; zh = -Infinity;
    for (const t of tris) for (const p of t) { const q = fx(p[0], p[1]); p[0] = q[0]; p[1] = q[1]; p[2] *= kz0; if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; if (p[2] > zh) zh = p[2]; }
    centre = null;
  }
  let k = 1; if (centre) { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; if (Math.hypot(cx - centre[0], cy - centre[1]) > 50000 && Math.hypot(cx / 1000 - centre[0], cy / 1000 - centre[1]) < 50000) k = 0.001; }   // a mesh in millimetres
  const kz = k === 0.001 || zh > 1700 ? 0.001 : 1;   // (no site in Queensland is higher than 1700 m)
  if (k !== 1 || kz !== 1) { for (const t of tris) for (const p of t) { p[0] *= k; p[1] *= k; p[2] *= kz; } x0 *= k; y0 *= k; x1 *= k; y1 *= k; }
  let filled = 0;
  let A = 0; for (const t of tris) A += Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2;
  const c = Math.max(0.25, Math.sqrt((x1 - x0) * (y1 - y0) / 4e6), Math.min(2, Math.sqrt(A / Math.max(1, tris.length)) / 3)), W = Math.floor((x1 - x0) / c) + 2, H = Math.floor((y1 - y0) / c) + 2, Z = new Float32Array(W * H).fill(NaN);
  for (const [a, b, d] of tris) {
    const den = (b[1] - d[1]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[1] - d[1]); if (Math.abs(den) < 1e-12) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(a[0], b[0], d[0]) - x0) / c)), i1 = Math.min(W - 1, Math.floor((Math.max(a[0], b[0], d[0]) - x0) / c)), j0 = Math.max(0, Math.ceil((Math.min(a[1], b[1], d[1]) - y0) / c)), j1 = Math.min(H - 1, Math.floor((Math.max(a[1], b[1], d[1]) - y0) / c));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + i * c, y = y0 + j * c, l1 = ((b[1] - d[1]) * (x - d[0]) + (d[0] - b[0]) * (y - d[1])) / den, l2 = ((d[1] - a[1]) * (x - d[0]) + (a[0] - d[0]) * (y - d[1])) / den, l3 = 1 - l1 - l2;
      if (l1 >= -1e-9 && l2 >= -1e-9 && l3 >= -1e-9) Z[j * W + i] = l1 * a[2] + l2 * b[2] + l3 * d[2]; }
  }
  if (opt && opt.trim) filled = shrinkWrapFill(Z, W, H);   // every face is kept (thin ones too); the surface is the area inside a shrink-wrap round all of them: gaps inside it are filled, nothing outside
  return gridStats({ x0, y0, cx: c, cy: c, W, H, Z, tris: tris.length, filled, wrap: !!(opt && opt.trim), mm: k !== 1 || kz !== 1 });
}
const contMajor = iv => iv === 1 ? 5 : iv === 5 ? 25 : iv > 0 && iv < 5 ? iv * 5 : 50;   // the interval between the heavier, labelled contours
const isMajorLv = (e, idx) => Math.abs(e / idx - Math.round(e / idx)) < 1e-6;


