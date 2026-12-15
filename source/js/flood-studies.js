
/* =========================================================================
   Groundwork – flood studies (Brisbane City Council open data)
   Which flood studies cover the site, their result grids fetched from the council's data hub, unpacked in the page and drawn on the plan.
   One self-contained block: the core (no page needed) and, under it, the Flood studies panel.
   ========================================================================= */
const GWFLOOD = (() => {
'use strict';
const HUB = 'https://data.brisbane.qld.gov.au', API = HUB + '/api/explore/v2.1/catalog/datasets/', DL = HUB + '/api/datasets/1.0/';
const ARC = 'https://services2.arcgis.com/dEKgZETqwmDAh1rP/arcgis/rest/services/';
const RIVER_URL = 'https://www.business.qld.gov.au/industries/mining-energy-water/water/maps-data/modelling/brisbane-river-catchment';
const OLF_REF = 'flood-study-citywide-overland-flow-reference';
let _fetch = typeof fetch !== 'undefined' ? (...a) => fetch(...a) : null;
let core = typeof SP !== 'undefined' ? SP : null;   // Groundwork's own core: coordinate conversions, contouring, the sources log
const host = u => { try { return new URL(u).host; } catch (e) { return String(u); } };
const logSrc = (u, ok, n) => { try { if (core && core.logSrc) core.logSrc(u, ok, n); } catch (e) { /* the log is only for the Sources panel */ } };

/* ------------------------------------------------------------------ http */
async function jget(url, logAs) {
  let r;
  try { r = await _fetch(url); } catch (e) { logSrc(logAs || url, false); throw new Error('Could not reach ' + host(url) + ' (' + (e.message || e) + ').'); }
  logSrc(logAs || url, r.ok);
  if (r.status === 429) throw new Error('The Brisbane open data hub has had its limit of requests from this connection for today (5,000 a day). Try again tomorrow.');
  if (!r.ok) throw new Error('HTTP ' + r.status + ' from ' + host(url));
  const j = await r.json();
  if (j && j.error) throw new Error(j.error.message || 'Service error');
  if (j && j.error_code) throw new Error(j.message || j.error_code);
  return j;
}
const arcUrl = (layer, params) => ARC + layer + '/FeatureServer/0/query?' + new URLSearchParams(Object.assign({ f: 'json' }, params)).toString();

/* ---------------------------------------------------------------- events */
// the design event a results file is for, read from its name. The studies name their files every which way: 01PC, 0P50, Q0100, 100y, 100yr, 1in100AEP, 1p, _0100_
const ARI_P = { 1: 63, 2: 50, 5: 20, 10: 10, 20: 5, 50: 2, 100: 1, 200: 0.5, 500: 0.2, 1000: 0.1, 2000: 0.05, 10000: 0.01 };   // the council's own pairing of the old ARI names and the AEP ones
const fmtP = p => String(+(+p).toFixed(3));
function evOf(name) {
  const s = String(name).replace(/\.(asc|txt|zip|flt|tif)$/i, '');
  let p = null, ari = null, m;
  if ((m = /(?:^|[_\-])(\d\d)PC(?=[_\-]|$)/i.exec(s))) p = +m[1];
  else if ((m = /(?:^|[_\-])0P(\d\d)(?=[_\-]|$)/i.exec(s))) p = +('0.' + m[1]);
  else if ((m = /1in(\d+)/i.exec(s))) ari = +m[1];
  else if ((m = /(?:^|_)(\d+)(?:_(\d+))?p(?=_|$)/.exec(s))) p = +(m[1] + (m[2] ? '.' + m[2] : ''));
  else if ((m = /(?:^|[_\-])Q(\d+)/i.exec(s))) ari = +m[1];
  else if ((m = /(?:^|[_\-])(\d+)\s*y(?:rs?|ears?)?(?=[_\-\s]|\d|cc|$)/i.exec(s))) ari = +m[1];
  else if ((m = /(?:^|_)(\d{4})(?=_)/.exec(s)) && ARI_P[+m[1]] != null) ari = +m[1];
  else if ((m = /_(\d+)$/.exec(s)) && ARI_P[+m[1]] != null) ari = +m[1];
  if (p == null && ari == null) return null;
  if (ari != null && !(ari > 0)) return null;
  let cc = '';   // a climate change run, or one of several of them (CC1, CC2b, 2100)
  if ((m = /cc[_\-]?(20[3-9]0|2100)(?![0-9])/i.exec(s))) cc = 'CC ' + m[1];
  else { if ((m = /cc(\d[a-z]?)(?![0-9a-z])/i.exec(s))) cc = 'CC' + m[1].toUpperCase();
    else if (/(?:^|[_\-])cc(?=[_\-]|$)|AEPCC|\dCC(?=[_\-]|$)/i.test(s)) cc = 'CC';
    if ((m = /(?:^|[_\-]|y)(20[3-9]0|2100)(?=[_\-.]|$)/i.exec(s))) cc = (cc ? cc + ' ' : '') + m[1]; }
  const prob = p != null ? p : (ARI_P[ari] != null ? ARI_P[ari] : 100 / ari);
  const label = (p != null ? fmtP(p) + '% AEP' : ari + ' yr ARI' + (ARI_P[ari] != null ? ' (' + fmtP(ARI_P[ari]) + '% AEP)' : '')) + (cc ? ' – ' + cc : '');
  return { p: prob, ari, aep: p, cc, label, key: (p != null ? 'p' + fmtP(p) : 'y' + ari) + (cc ? '|' + cc : '') };
}
// a results attachment on the hub, from its file name: which result (h level, d depth, v velocity, dv hazard), which scenario, and (overland flow, coastal) which event
const RES = { d: 'Depth', h: 'Flood level', v: 'Velocity', dv: 'Hazard (depth × velocity)' };
const SCEN = { ex: 'Existing', 'ex+cc': 'Existing, future climate', ult: 'Ultimate', 'ult+cc': 'Ultimate, future climate' };
function classAtt(title) {
  const t = String(title || '').toLowerCase(); if (!/\.zip$/.test(t)) return null;
  const b = t.replace(/\.zip$/, '').replace(/^\d+_/, '');
  let res = null;
  if (/(^|_)(dv|vxd|hazard)(_|$)/.test(b)) res = 'dv';
  else if (/(^|_)(height|h|wsl|level)(_|$)/.test(b)) res = 'h';
  else if (/(^|_)(depth|d)(_|$)/.test(b)) res = 'd';
  else if (/(^|_)(velocity|v)(_|$)/.test(b)) res = 'v';
  if (!res) return null;
  const scen = (/ultimate/.test(b) ? 'ult' : 'ex') + (/future/.test(b) ? '+cc' : '');
  return { res, scen, ev: evOf(b.replace(/_\d{8}$/, '')) };
}

/* ------------------------------------------------------------------- zip */
// the files in a zip (from its central directory, zip64 too): [{ name, method, csize, usize, start }]
function zipDir(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let e = u8.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('the download is not a zip file');
  let n = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true);
  if ((p === 0xFFFFFFFF || n === 0xFFFF) && e >= 20 && dv.getUint32(e - 20, true) === 0x07064b50) { const z = Number(dv.getBigUint64(e - 12, true)); n = Number(dv.getBigUint64(z + 32, true)); p = Number(dv.getBigUint64(z + 48, true)); }
  const td = new TextDecoder(), out = [];
  for (let i = 0; i < n && p + 46 <= u8.length; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    let csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true), off = dv.getUint32(p + 42, true);
    const name = td.decode(u8.subarray(p + 46, p + 46 + nl));
    for (let x = p + 46 + nl, xe = x + xl; x + 4 <= xe;) { const id = dv.getUint16(x, true), sz = dv.getUint16(x + 2, true); if (id === 1) { let q = x + 4; if (usize === 0xFFFFFFFF) { usize = Number(dv.getBigUint64(q, true)); q += 8; } if (csize === 0xFFFFFFFF) { csize = Number(dv.getBigUint64(q, true)); q += 8; } if (off === 0xFFFFFFFF) off = Number(dv.getBigUint64(q, true)); } x += 4 + sz; }
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    if (!/\/$/.test(name)) out.push({ name, method, csize, usize, start });
    p += 46 + nl + xl + cl;
  }
  return out;
}
// Deflate and Deflate64 (zip method 9, which some of the council's zips use and browsers cannot unpack themselves), written out a piece at a time to sink(bytes);
// sink returning false stops it early. Returns false when stopped.
const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577, 32769, 49153], DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14];
const CLO = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
function huff(lens, off, n) {   // a code's lookup table: (symbol << 4 | length) by the next `bits` bits
  const cnt = new Uint16Array(16); let max = 0;
  for (let i = 0; i < n; i++) { const l = lens[off + i]; cnt[l]++; if (l > max) max = l; }
  if (!max) return { t: new Uint32Array(1), bits: 0 };
  cnt[0] = 0; const next = new Uint16Array(16); let code = 0; for (let b = 1; b <= max; b++) { code = (code + cnt[b - 1]) << 1; next[b] = code; }
  const size = 1 << max, t = new Uint32Array(size);
  for (let i = 0; i < n; i++) { const l = lens[off + i]; if (!l) continue; let c = next[l]++, r = 0; for (let k = 0; k < l; k++) { r = (r << 1) | (c & 1); c >>= 1; }
    const v = (i << 4) | l; for (let k = r; k < size; k += 1 << l) t[k] = v; }
  return { t, bits: max };
}
let FIXED = null;
function inflateRaw(src, d64, sink) {
  const HIST = 65536, CAP = 1 << 20, B = new Uint8Array(HIST + CAP + 66000), n = src.length;
  let op = HIST, ip = 0, bb = 0, bc = 0, total = 0, last = 0;
  const bad = () => { throw new Error('the compressed data is damaged'); };
  const need = k => { while (bc < k) { if (ip >= n) bad(); bb |= src[ip++] << bc; bc += 8; } };
  const flush = () => { if (op > HIST) { total += op - HIST; if (sink(B.subarray(HIST, op)) === false) return false; B.copyWithin(0, op - HIST, op); op = HIST; } return true; };
  do {
    need(3); last = bb & 1; const type = (bb >>> 1) & 3; bb >>>= 3; bc -= 3;
    if (type === 0) {
      if (op >= HIST + CAP && !flush()) return false;
      ip -= bc >> 3; bb = 0; bc = 0; if (ip + 4 > n) bad();
      let len = src[ip] | (src[ip + 1] << 8); ip += 4; if (ip + len > n) bad();
      while (len > 0) { const k = Math.min(len, HIST + CAP - op); B.set(src.subarray(ip, ip + k), op); op += k; ip += k; len -= k; if (op >= HIST + CAP && !flush()) return false; }
      continue;
    }
    let lt, dt;
    if (type === 1) {
      if (!FIXED) { const l = new Uint8Array(288 + 32); l.fill(8, 0, 144); l.fill(9, 144, 256); l.fill(7, 256, 280); l.fill(8, 280, 288); l.fill(5, 288, 320); FIXED = [huff(l, 0, 288), huff(l, 288, 32)]; }
      lt = FIXED[0]; dt = FIXED[1];
    } else if (type === 2) {
      need(14); const hl = (bb & 31) + 257, hd = ((bb >>> 5) & 31) + 1, hc = ((bb >>> 10) & 15) + 4; bb >>>= 14; bc -= 14;
      const cl = new Uint8Array(19); for (let i = 0; i < hc; i++) { need(3); cl[CLO[i]] = bb & 7; bb >>>= 3; bc -= 3; }
      const ct = huff(cl, 0, 19), cm = (1 << ct.bits) - 1, lens = new Uint8Array(hl + hd);
      for (let i = 0; i < hl + hd;) {
        while (bc < ct.bits && ip < n) { bb |= src[ip++] << bc; bc += 8; }
        const e = ct.t[bb & cm], l = e & 15; if (!l || l > bc) bad(); bb >>>= l; bc -= l; const s = e >>> 4;
        if (s < 16) lens[i++] = s;
        else { let rep, v = 0; if (s === 16) { if (!i) bad(); need(2); rep = 3 + (bb & 3); bb >>>= 2; bc -= 2; v = lens[i - 1]; } else if (s === 17) { need(3); rep = 3 + (bb & 7); bb >>>= 3; bc -= 3; } else { need(7); rep = 11 + (bb & 127); bb >>>= 7; bc -= 7; }
          if (i + rep > hl + hd) bad(); while (rep--) lens[i++] = v; }
      }
      lt = huff(lens, 0, hl); dt = huff(lens, hl, hd);
    } else bad();
    const lm = (1 << lt.bits) - 1, dm = (1 << dt.bits) - 1, LT = lt.t, DT = dt.t, lbits = lt.bits, dbits = dt.bits, dmax = d64 ? 31 : 29;
    for (;;) {
      if (op >= HIST + CAP && !flush()) return false;
      while (bc < lbits && ip < n) { bb |= src[ip++] << bc; bc += 8; }
      let e = LT[bb & lm], l = e & 15; if (!l || l > bc) bad(); bb >>>= l; bc -= l; let sym = e >>> 4;
      if (sym < 256) { B[op++] = sym; continue; }
      if (sym === 256) break;
      sym -= 257; if (sym > 28) bad();
      let len;
      if (d64 && sym === 28) { need(16); len = 3 + (bb & 0xffff); bb >>>= 16; bc -= 16; }
      else { const eb = LE[sym]; len = LB[sym]; if (eb) { need(eb); len += bb & ((1 << eb) - 1); bb >>>= eb; bc -= eb; } }
      while (bc < dbits && ip < n) { bb |= src[ip++] << bc; bc += 8; }
      e = DT[bb & dm]; l = e & 15; if (!l || l > bc) bad(); bb >>>= l; bc -= l; const ds = e >>> 4; if (ds > dmax) bad();
      let dist = DB[ds]; const xb = DE[ds]; if (xb) { need(xb); dist += bb & ((1 << xb) - 1); bb >>>= xb; bc -= xb; }
      if (dist > total + op - HIST) bad();
      let s = op - dist; if (dist >= len) { B.copyWithin(op, s, s + len); op += len; } else { for (let k = 0; k < len; k++) B[op++] = B[s++]; }
    }
  } while (!last);
  return flush();
}
// one file of a zip, unpacked a piece at a time into sink(bytes) (false from sink stops it)
async function pump(u8, ent, sink) {
  const data = u8.subarray(ent.start, ent.start + ent.csize);
  if (ent.method === 0) { sink(data); return; }
  if (ent.method === 9 || (ent.method === 8 && typeof DecompressionStream === 'undefined')) { inflateRaw(data, ent.method === 9, sink); return; }
  if (ent.method !== 8) throw new Error('this zip is packed in a way that cannot be read here (method ' + ent.method + ')');
  const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter();
  (async () => { try { const CH = 1 << 20; for (let o = 0; o < data.length; o += CH) await w.write(data.subarray(o, Math.min(o + CH, data.length))); await w.close(); } catch (e) { /* the reader stopped early */ } })();
  const rd = ds.readable.getReader();
  try { for (;;) { const { value, done } = await rd.read(); if (done) break; if (sink(value) === false) break; } }
  finally { try { await rd.cancel(); } catch (e) { /* already closed */ } }
}

/* ----------------------------------------------------- ESRI ASCII grids */
// A results grid read as it is unpacked, keeping only the cells inside a window (the plan area) – the whole grid can be hundreds of megabytes of text.
// opt: { win: [x0, y0, x1, y1] in the grid's own coordinates (null: all of it), maxCells: thinned to about this many (the largest value of each block is kept),
//        pos: only values over zero count (depth, velocity, hazard: a zero is dry ground) }
// push(bytes) returns false once it has all it needs; grid() gives { x0, y0 (centres of the south-west cell), cx, cy, W, H, Z (row 0 south), src: the header }
function ascClip(opt) {
  opt = opt || {}; const pos = !!opt.pos, maxCells = opt.maxCells || 3e6;
  let H0 = null, htxt = '', hline = '', atLineStart = true, inHdr = true, done = false, empty = false;
  let ncols = 0, nrows = 0, cs = 1, xll = 0, yll = 0, nd = -9999, c0 = 0, c1 = 0, r0 = 0, r1 = 0, s = 1, W = 0, H = 0, Z = null;
  let row = 0, col = 0, skip = false, lineMode = true, checked = false;
  let inTok = false, neg = false, num = 0, frac = 0, hasE = false, eneg = false, eval_ = 0;
  function header() {
    const h = {}; for (const ln of htxt.split(/\r?\n/)) { const m = /^\s*([A-Za-z_]+)\s+([-+0-9.eE]+)/.exec(ln); if (m) h[m[1].toLowerCase()] = +m[2]; }
    ncols = h.ncols | 0; nrows = h.nrows | 0; cs = h.cellsize || h.dx || 0;
    if (!(ncols > 0 && nrows > 0 && cs > 0)) throw new Error('not an ESRI ASCII grid (no ncols, nrows or cellsize)');
    xll = h.xllcorner != null ? h.xllcorner : h.xllcenter != null ? h.xllcenter - cs / 2 : 0; yll = h.yllcorner != null ? h.yllcorner : h.yllcenter != null ? h.yllcenter - cs / 2 : 0;
    nd = h.nodata_value != null ? h.nodata_value : -9999; H0 = { ncols, nrows, cellsize: cs, xll, yll, nodata: nd };
    const top = yll + nrows * cs, w = opt.win;
    if (opt.headerOnly) { done = true; return; }
    c0 = w ? Math.max(0, Math.floor((w[0] - xll) / cs)) : 0; c1 = w ? Math.min(ncols, Math.ceil((w[2] - xll) / cs)) : ncols;
    r0 = w ? Math.max(0, Math.floor((top - w[3]) / cs)) : 0; r1 = w ? Math.min(nrows, Math.ceil((top - w[1]) / cs)) : nrows;
    if (c1 <= c0 || r1 <= r0) { empty = true; done = true; return; }
    s = Math.max(1, Math.ceil(Math.sqrt((c1 - c0) * (r1 - r0) / maxCells)));
    W = Math.ceil((c1 - c0) / s); H = Math.ceil((r1 - r0) / s); Z = new Float32Array(W * H).fill(NaN);
    skip = false;
  }
  function put(v) {
    if (row >= r0 && row < r1 && col >= c0 && col < c1) {
      if (!(v < -900 || Math.abs(v - nd) < 1e-6 || (pos && !(v > 0)))) { const k = (H - 1 - (((row - r0) / s) | 0)) * W + (((col - c0) / s) | 0), cur = Z[k]; if (cur !== cur || v > cur) Z[k] = v; }
    }
    col++;
    if (!lineMode && col >= ncols) { col = 0; row++; if (row >= r1) done = true; }
  }
  function endTok() {
    let v = neg ? -num : num; if (hasE) v *= Math.pow(10, eneg ? -eval_ : eval_);
    inTok = false; neg = false; num = 0; frac = 0; hasE = false; eneg = false; eval_ = 0; put(v);
  }
  function newline() {
    if (!checked) { if (!col) return; checked = true; if (col === ncols) lineMode = true; else if (col < ncols) { lineMode = false; return; } else throw new Error('the grid has more values in a row than its header says'); }
    if (!lineMode) return;
    if (!col && !skip) return;   // a blank line
    col = 0; row++; if (row >= r1) { done = true; return; }
    skip = row < r0;
  }
  function push(chunk) {
    if (done) return false;
    let i = 0; const L = chunk.length;
    if (inHdr) {
      for (; i < L; i++) {
        const ch = chunk[i];
        if (atLineStart) { if (ch === 32 || ch === 9 || ch === 13 || ch === 10) continue; if ((ch >= 65 && ch <= 90) || (ch >= 97 && ch <= 122)) { atLineStart = false; hline = String.fromCharCode(ch); continue; } inHdr = false; break; }
        if (ch === 10) { htxt += hline + '\n'; hline = ''; atLineStart = true; } else if (ch !== 13) hline += String.fromCharCode(ch);
      }
      if (inHdr) return true;
      header(); if (done) return false;
      skip = lineMode && checked && row < r0;
    }
    while (i < L) {
      if (skip && !inTok) {   // nothing wanted on the rest of this line
        const k = chunk.indexOf(10, i); if (k < 0) return true;
        i = k + 1; col = col || 1; skip = false; newline(); if (done) return false; continue;
      }
      const ch = chunk[i++];
      if (ch >= 48 && ch <= 57) { inTok = true; if (hasE) eval_ = eval_ * 10 + (ch - 48); else if (frac) { num += (ch - 48) * frac; frac *= 0.1; } else num = num * 10 + (ch - 48); }
      else if (ch === 46) { inTok = true; frac = 0.1; }
      else if (ch === 45) { inTok = true; if (hasE) eneg = true; else neg = true; }
      else if (ch === 43) { inTok = true; }
      else if (ch === 101 || ch === 69) { if (inTok) hasE = true; }
      else {
        if (inTok) { endTok(); if (done) return false; if (lineMode && checked && row >= r0 && col >= c1 && ch !== 10) { skip = true; continue; } }
        if (ch === 10) { newline(); if (done) return false; }
      }
    }
    return true;
  }
  function grid() {
    if (inTok && !done) endTok();
    if (!H0 || empty || !Z) return null;
    const top = yll + nrows * cs, c = cs * s;
    const g = { x0: xll + c0 * cs + c / 2, y0: top - (r0 + (H - 1) * s) * cs - c / 2, cx: c, cy: c, W, H, Z, src: H0, thin: s };
    let lo = Infinity, hi = -Infinity, n = 0; for (let k = 0; k < Z.length; k++) { const v = Z[k]; if (v === v) { if (v < lo) lo = v; if (v > hi) hi = v; n++; } }
    g.zmin = lo; g.zmax = hi; g.n = n; return g;
  }
  return { push, grid, header: () => H0, get done() { return done; } };
}

/* --------------------------------------------------- the hub's catalogue */
const catCache = new Map(), zipCache = new Map(), siteCache = new Map(); let zipBytes = 0; const ZIP_KEEP = 320e6;
const kebab = s => String(s).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const olfSlug = name => 'flood-study-citywide-overland-flow-' + kebab(name) + '-sub-model';
const pageOf = slug => HUB + '/explore/dataset/' + slug + '/information/';
// a study's data set on the hub: its results attachments sorted out, its reports and what it says about itself
async function catalog(slug) {
  if (catCache.has(slug)) return catCache.get(slug);
  const p = (async () => {
    const d = await jget(API + encodeURIComponent(slug), API + slug), md = (d.metas && d.metas.default) || {};
    let rows = []; try { const r = await jget(API + encodeURIComponent(slug) + '/records?limit=100', API + slug); rows = (r.results || []).map(x => [String(x.attribute || '').trim(), String(x.attribute_description || '').trim()]).filter(x => x[0]); } catch (e) { /* the study still loads without its notes */ }
    const info = {}; for (const [a, v] of rows) info[a.toLowerCase()] = v;
    const atts = [], pdfs = [];
    for (const a of d.attachments || []) { const c = classAtt(a.title); if (c) atts.push(Object.assign({ id: a.id, title: a.title, url: DL + slug + '/attachments/' + encodeURIComponent(a.id) + '/' }, c)); else if (/\.pdf$/i.test(a.title || '')) pdfs.push({ title: a.title, url: DL + slug + '/attachments/' + encodeURIComponent(a.id) + '/' }); }
    const perEvent = atts.some(a => a.ev);   // overland flow and coastal: a zip for each event; the creek studies: every event in the one zip
    const proj = info['model projection'] || '';
    return { slug, title: md.title || slug, modified: md.modified || '', license: md.license || '', page: pageOf(slug), atts, pdfs, rows, info, perEvent, d: /GDA\s*2020|GDA20\b/i.test(proj) ? '20' : '94', zone: (/zone\s*(\d\d)/i.exec(proj) || [])[1] ? +/zone\s*(\d\d)/i.exec(proj)[1] : 56 };
  })();
  catCache.set(slug, p); p.catch(() => catCache.delete(slug)); return p;
}
// which scenarios and results a study has
function choices(cat) {
  const scen = [...new Set(cat.atts.map(a => a.scen))].sort((a, b) => Object.keys(SCEN).indexOf(a) - Object.keys(SCEN).indexOf(b));
  const res = sc => ['d', 'h', 'v', 'dv'].filter(r => cat.atts.some(a => a.scen === sc && a.res === r));
  return { scen, res };
}
async function fetchZip(att, onProg) {
  if (zipCache.has(att.url)) { const z = zipCache.get(att.url); zipCache.delete(att.url); zipCache.set(att.url, z); return z.p; }   // (moved to the end: most lately used)
  const rec = { n: 0 }; rec.p = (async () => {
    let r; try { r = await _fetch(att.url); } catch (e) { throw new Error('Could not download ' + att.title + ' (' + (e.message || e) + ').'); }
    if (r.status === 429) throw new Error('The Brisbane open data hub has had its limit of requests from this connection for today. Try again tomorrow.');
    if (!r.ok) throw new Error('HTTP ' + r.status + ' downloading ' + att.title);
    const len = +(r.headers && r.headers.get && r.headers.get('content-length')) || 0; let u8;
    if (r.body && r.body.getReader && len > 0) { u8 = new Uint8Array(len); const rd = r.body.getReader(); let o = 0; for (;;) { const { value, done } = await rd.read(); if (done) break; if (o + value.length > u8.length) { const t = new Uint8Array(Math.max(u8.length * 2, o + value.length)); t.set(u8.subarray(0, o)); u8 = t; } u8.set(value, o); o += value.length; if (onProg) onProg(o, len); } if (o !== u8.length) u8 = u8.subarray(0, o); }
    else u8 = new Uint8Array(await r.arrayBuffer());
    rec.n = u8.length; zipBytes += u8.length;
    for (const [k, z] of zipCache) { if (zipBytes <= ZIP_KEEP) break; if (z === rec || !z.n) continue; zipBytes -= z.n; zipCache.delete(k); }   // the oldest downloads make way
    const files = zipDir(u8).filter(f => /\.(asc|txt)$/i.test(f.name));
    if (!files.length) throw new Error(att.title + ' has no ASCII grid in it');
    return { u8, files };
  })();
  zipCache.set(att.url, rec); rec.p.catch(() => zipCache.delete(att.url)); return rec.p;
}
// the events a study has for a scenario and result: [{ key, label, p, att, file }] – commonest first. A creek study's zip is fetched to list its files.
async function events(cat, scen, res, onProg) {
  const A = cat.atts.filter(a => a.scen === scen && a.res === res); if (!A.length) return [];
  let out = [];
  if (cat.perEvent) out = A.filter(a => a.ev).map(a => Object.assign({ att: a, file: null }, a.ev));
  else for (const a of A) { const z = await fetchZip(a, onProg); for (const f of z.files) { const ev = evOf(f.name.split('/').pop()) || { p: -1, key: 'f|' + f.name, label: f.name.split('/').pop(), cc: '' }; out.push(Object.assign({}, ev, { att: a, file: f.name })); } }
  const seen = new Map(); for (const e of out) { if (seen.has(e.key)) { const o = seen.get(e.key); if (!o._dup) { o._dup = true; o.label += ' [' + String(o.file || o.att.title).split('/').pop().replace(/\.(asc|zip)$/i, '') + ']'; o.key += '|' + (o.file || o.att.title); } e.label += ' [' + String(e.file || e.att.title).split('/').pop().replace(/\.(asc|zip)$/i, '') + ']'; e.key += '|' + (e.file || e.att.title); } else seen.set(e.key, e); }
  return out.sort((a, b) => (b.p - a.p) || String(a.cc || '').localeCompare(String(b.cc || '')) || a.label.localeCompare(b.label));
}
const pickEvent = (evs, key) => evs.find(e => e.key === key) || evs.find(e => Math.abs(e.p - 1) < 1e-9 && !e.cc) || evs.find(e => Math.abs(e.p - 1) < 1e-9) || evs[Math.min(evs.length - 1, Math.floor(evs.length / 2))] || null;

/* ------------------------------------------------- the grid for a window */
// the shift between a study's coordinates (GDA94 unless it says otherwise) and the plan's (GDA2020), worked exactly at the middle of the window: a metre or two
function datumShift(x, y, zone, d) { if (d === '20' || !core || !core.crsConv) return [0, 0]; const q = core.crsConv(x, y, { d: '20', z: zone }, { d: '94', z: zone }); return [x - q[0], y - q[1]]; }
// one event's grid cut down to a window of the plan (plan coordinates): { grid, file }
async function loadGrid(cat, ev, bbox, zone, opt) {
  opt = opt || {}; const z = await fetchZip(ev.att, opt.onProg);
  const f = ev.file ? z.files.find(x => x.name === ev.file) : z.files[0]; if (!f) throw new Error('that event is not in ' + ev.att.title);
  const sh = cat.zone === zone ? datumShift((bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2, zone, cat.d) : null;
  if (!sh) throw new Error('this study is in MGA zone ' + cat.zone + ' and the plan is in zone ' + zone);
  const clip = ascClip({ win: [bbox[0] - sh[0], bbox[1] - sh[1], bbox[2] - sh[0], bbox[3] - sh[1]], maxCells: opt.maxCells || 3e6, pos: ev.att.res !== 'h' });
  if (opt.onStage) opt.onStage('Unpacking ' + f.name.split('/').pop() + '…');
  await pump(z.u8, f, b => clip.push(b));
  const g = clip.grid(); if (g) { g.x0 += sh[0]; g.y0 += sh[1]; }
  return { grid: g, file: f.name, hdr: clip.header() };
}
// figures for the part of a grid on the site (rings: the lots, plan coordinates)
function siteStats(g, rings) {
  if (!g || !rings || !rings.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const r of rings) for (const p of r) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  const inR = (x, y) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], q = r[j]; if ((a[1] > y) !== (q[1] > y) && x < (q[0] - a[0]) * (y - a[1]) / (q[1] - a[1]) + a[0]) c = !c; } return c; };
  const i0 = Math.max(0, Math.floor((x0 - g.x0) / g.cx)), i1 = Math.min(g.W - 1, Math.ceil((x1 - g.x0) / g.cx)), j0 = Math.max(0, Math.floor((y0 - g.y0) / g.cy)), j1 = Math.min(g.H - 1, Math.ceil((y1 - g.y0) / g.cy));
  let n = 0, wet = 0, lo = Infinity, hi = -Infinity, sum = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (!inR(g.x0 + i * g.cx, g.y0 + j * g.cy)) continue; n++; const v = g.Z[j * g.W + i]; if (v === v) { wet++; sum += v; if (v < lo) lo = v; if (v > hi) hi = v; } }
  if (!n) { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, i = Math.round((cx - g.x0) / g.cx), j = Math.round((cy - g.y0) / g.cy); if (i >= 0 && j >= 0 && i < g.W && j < g.H) { n = 1; const v = g.Z[j * g.W + i]; if (v === v) { wet = 1; sum = lo = hi = v; } } }
  return { n, wet, share: n ? wet / n : 0, min: wet ? lo : null, max: wet ? hi : null, mean: wet ? sum / wet : null };
}
// the nearest wet cell to a dry site: { dist (m from the site boundary), v (its value), x, y }
function nearestWet(g, rings) {
  if (!g || !g.n || !rings || !rings.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const r of rings) for (const p of r) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  const dRing = (x, y) => { let best = Infinity; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], b = r[i], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)) : 0, d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); if (d < best) best = d; } return best; };
  let best = null;
  for (let j = 0; j < g.H; j++) { const y = g.y0 + j * g.cy, by = y < y0 ? y0 - y : y > y1 ? y - y1 : 0; if (best && by >= best.dist) continue;
    for (let i = 0; i < g.W; i++) { const v = g.Z[j * g.W + i]; if (v !== v) continue; const x = g.x0 + i * g.cx, bx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0; if (best && Math.hypot(bx, by) >= best.dist) continue; const d = dRing(x, y); if (!best || d < best.dist) best = { dist: d, v, x, y }; } }
  return best;
}
const gridAt = (g, x, y) => { if (!g) return NaN; const i = Math.round((x - g.x0) / g.cx), j = Math.round((y - g.y0) / g.cy); return i >= 0 && j >= 0 && i < g.W && j < g.H ? g.Z[j * g.W + i] : NaN; };

/* ------------------------------------------------------------- the site */
function siteRings(model) { const s = model.subject || {}; return (s.outline && s.outline.outer && s.outline.outer.length ? s.outline.outer : s.rings) || []; }
function siteKey(model) { const s = model.subject || {}; return (s.ids ? [...s.ids].sort().join(',') : String(s.lotplan || '')) + '@' + s.wkid; }
const lotsOf = model => { const s = model.subject || {}; return (s.ids ? [...s.ids] : String(s.lotplan || '').split(/,\s*/)).map(x => String(x).trim()).filter(Boolean); };
const inBrisbane = model => /BRISBANE/i.test(String((model.subject || {}).lga || ''));
const FAM_SRC = [['RIVER', 'River'], ['CREEK', 'Creek'], ['ST', 'Storm tide']], FAM_AEP = [['20AEP', '20%'], ['05AEP', '5%'], ['02AEP', '2%'], ['01AEP', '1%'], ['002AEP', '0.2%']];
// the flood studies for a site: the creek, coastal and overland flow studies whose areas the site is in, and the council's own flood levels for the lots
async function findSite(model) {
  const key = siteKey(model); if (siteCache.has(key)) return siteCache.get(key);
  const p = (async () => {
    const subj = model.subject, zone = subj.wkid - 7800, R = subj.rings || []; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const r of R) for (const q of r) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
    const out = { key, studies: [], notes: [], fam: {}, errors: [], lots: lotsOf(model) };
    if (!inBrisbane(model)) { out.outside = true; return out; }
    const ll = core.tmInv((x0 + x1) / 2, (y0 + y1) / 2, zone);   // [lat, lon]
    const env = JSON.stringify({ xmin: x0, ymin: y0, xmax: x1, ymax: y1, spatialReference: { wkid: subj.wkid } });
    const [A, O, F] = await Promise.allSettled([
      jget(arcUrl('Flood_study_locations', { geometry: env, geometryType: 'esriGeometryEnvelope', inSR: subj.wkid, spatialRel: 'esriSpatialRelIntersects', outFields: 'floodstudy,FloodStudyURL,FloodStudyHyperlink,Type', returnGeometry: 'false' }), ARC + 'Flood_study_locations/FeatureServer/0'),
      jget(API + OLF_REF + '/records?limit=10&select=name&where=' + encodeURIComponent("within_distance(geometry, geom'POINT(" + ll[1].toFixed(6) + ' ' + ll[0].toFixed(6) + ")', 40m)"), API + OLF_REF),
      out.lots.length ? jget(arcUrl('FAM_Property_Parcel_Metrics', { where: 'LOTPLAN IN (' + out.lots.map(l => "'" + l.replace(/'/g, "''") + "'").join(',') + ')', outFields: 'LOTPLAN,METRIC,VALUE', returnGeometry: 'false', resultRecordCount: '2000' }), ARC + 'FAM_Property_Parcel_Metrics/FeatureServer/0') : Promise.resolve({ features: [] })]);
    if (F.status === 'fulfilled') for (const f of F.value.features || []) { const a = f.attributes || {}; (out.fam[a.LOTPLAN] = out.fam[a.LOTPLAN] || {})[a.METRIC] = a.VALUE; } else out.errors.push('Flood levels for the lot: ' + F.reason.message);
    const famHas = re => Object.values(out.fam).some(M => Object.keys(M).some(k => re.test(k) && M[k] != null && M[k] !== ''));
    const famCatch = Object.values(out.fam).flatMap(M => Object.keys(M).filter(k => /_C$/.test(k)).map(k => String(M[k]))).join(' | ').toLowerCase();
    if (O.status === 'fulfilled') { for (const r of O.value.results || []) if (r.name) out.studies.push({ id: olfSlug(r.name), kind: 'olf', name: 'Overland flow – ' + String(r.name).replace(/([a-z])([A-Z])/g, '$1 $2') + ' sub-model', note: 'Citywide creek and overland flow path study (2017): rain on the ground, 2 m model', rel: famHas(/^OLF_FLAG$/) ? 'The council flags an overland flow path on the lot' : '' }); }
    else out.errors.push('Overland flow sub-models: ' + O.reason.message);
    if (A.status === 'fulfilled') for (const f of A.value.features || []) {
      const a = f.attributes || {}, nm = String(a.floodstudy || '').trim(), m = /\/dataset\/(flood-study-[a-z0-9-]+)/i.exec(a.FloodStudyURL || a.FloodStudyHyperlink || '');
      if (m && m[1] !== OLF_REF) {
        const coastal = /coastal/i.test(a.Type || nm), first = nm.toLowerCase().replace(/^the\s+/, '').split(/[\s,/]+/)[0];
        out.studies.push({ id: m[1], kind: coastal ? 'coastal' : 'creek', name: coastal ? 'Coastal flood study (storm tide)' : nm + ' flood study', note: coastal ? 'Storm tide and sea level in Moreton Bay' : 'Creek flooding',
          rel: coastal ? (famHas(/AEP_ST$/) ? 'The council gives storm tide levels for the lot' : '') : (first && famCatch.includes(first) ? 'The council\'s flood levels for the lot come from this creek' : '') });
      } else if (/brisbane river/i.test(nm)) { if (!out.notes.some(n => n.river)) out.notes.push({ river: true, text: 'Brisbane River: ' + (famHas(/AEP_RIVER$/) ? 'the council gives river flood levels for the lot (below). ' : '') + 'The river study is the Queensland Government\'s Brisbane River Catchment Flood Study, which is not on the council\'s data hub.', url: RIVER_URL }); }
      else if (/citywide/i.test(nm)) { /* the citywide study itself: its sub-model is listed from the reference areas */ }
      else if (nm) { const why = String(a.FloodStudyHyperlink || '').replace(/<[^>]+>/g, '').trim(); out.notes.push({ text: nm + ': ' + (/part of the citywide/i.test(why) || !why ? 'no flood study of its own – it is part of the citywide creek and overland flow study.' : why) }); }
    } else out.errors.push('Flood study areas: ' + A.reason.message);
    const rank = s => (s.rel ? 0 : 3) + (s.kind === 'creek' ? 0 : s.kind === 'olf' ? 1 : 2);
    out.studies.sort((a, b) => rank(a) - rank(b));
    if (A.status !== 'fulfilled' && O.status !== 'fulfilled') throw new Error(out.errors.join(' '));
    return out;
  })();
  siteCache.set(key, p); p.catch(() => siteCache.delete(key)); return p;
}

/* ------------------------------------------------------------ the colours */
const RAMP = {
  d: { name: 'FLOOD DEPTH', lay: 'DEPTH', unit: 'm', br: [0.1, 0.3, 0.5, 1, 2], col: ['#cfe6ff', '#9cc9f7', '#5fa2ea', '#2c7bd6', '#1c50ad', '#152b73'] },
  v: { name: 'FLOOD VELOCITY', lay: 'VELOCITY', unit: 'm/s', br: [0.25, 0.5, 1, 2, 3], col: ['#fff6bf', '#ffd76a', '#ffa62b', '#f3722c', '#d62828', '#7b1fa2'] },
  dv: { name: 'FLOOD HAZARD D×V', lay: 'HAZARD', unit: 'm²/s', br: [0.1, 0.3, 0.6, 1, 2], col: ['#d9f0a3', '#fff07a', '#ffb347', '#f3722c', '#d62828', '#7b1fa2'] },
  h: { name: 'FLOOD LEVEL', lay: 'LEVEL', unit: 'm AHD', col: ['#440154', '#414487', '#2a788e', '#22a884', '#7ad151', '#fde725'] }
};
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
// ---- the look of the flood layers: the bands (their limits and colours) for each result, and the lines – the person's own, set in Style of the flood layers,
// saved with the project and in a style file of their own (to give other projects the same look). Anything not set takes the default.
const PALS = { blues: ['#cfe6ff', '#9cc9f7', '#5fa2ea', '#2c7bd6', '#1c50ad', '#152b73'], heat: ['#fff6bf', '#ffd76a', '#ffa62b', '#f3722c', '#d62828', '#7b1fa2'],
  hazard: ['#d9f0a3', '#fff07a', '#ffb347', '#f3722c', '#d62828', '#7b1fa2'], viridis: ['#440154', '#414487', '#2a788e', '#22a884', '#7ad151', '#fde725'],
  spectral: ['#3288bd', '#66c2a5', '#abdda4', '#fee08b', '#fdae61', '#d53e4f'], greys: ['#f0f0f0', '#cccccc', '#999999', '#666666', '#333333', '#000000'], teal: ['#d5f5f0', '#99e2d5', '#5ccab8', '#2aa198', '#13776f', '#0a4a45'] };
const STY0 = () => ({ ver: 1, d: { br: [0.1, 0.3, 0.5, 1, 2], col: PALS.blues.slice() }, v: { br: [0.25, 0.5, 1, 2, 3], col: PALS.heat.slice() }, dv: { br: [0.1, 0.3, 0.6, 1, 2], col: PALS.hazard.slice() },
  h: { step: 0, n: 6, col: PALS.viridis.slice() }, ext: { col: '#0b3d91', w: 0.3 }, cont: { col: '#000000', w: 0.22, dash: true, lab: 1 }, arr: { col: '#000000', w: 0.35 } });
const isCol = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
function styleClean(o) {   // a style as read from the page or a file: checked, with the defaults where something is missing or wrong
  const D = STY0(), S = o && typeof o === 'object' ? o : {}, num = (v, lo, hi, d) => (isFinite(+v) && +v >= lo && +v <= hi ? +v : d);
  for (const k of ['d', 'v', 'dv']) { const x = S[k]; if (!x || !Array.isArray(x.br) || !Array.isArray(x.col)) continue; const br = x.br.map(Number).filter(v => isFinite(v)).sort((a, b) => a - b).filter((v, i, a) => !i || v > a[i - 1]).slice(0, 15);
    const col = x.col.filter(isCol); if (br.length >= 1 && col.length >= br.length + 1) D[k] = { br, col: col.slice(0, br.length + 1) }; }
  if (S.h) { D.h.step = num(S.h.step, 0, 100, 0); D.h.n = Math.round(num(S.h.n, 2, 15, 6)); const c = (S.h.col || []).filter(isCol); if (c.length >= 2) D.h.col = c.slice(0, 16); }
  if (S.ext) { if (isCol(S.ext.col)) D.ext.col = S.ext.col; D.ext.w = num(S.ext.w, 0.05, 3, D.ext.w); }
  if (S.cont) { if (isCol(S.cont.col)) D.cont.col = S.cont.col; D.cont.w = num(S.cont.w, 0.05, 3, D.cont.w); D.cont.dash = S.cont.dash !== false; D.cont.lab = num(S.cont.lab, 0, 3, 1); }
  if (S.arr) { if (isCol(S.arr.col)) D.arr.col = S.arr.col; D.arr.w = num(S.arr.w, 0.05, 3, D.arr.w); }
  return D;
}
let styCache = { k: null, v: null };
function styleNow() { const e = typeof document !== 'undefined' && document.getElementById('floodStyle'), k = e ? e.value || '' : ''; if (styCache.k !== k) { let o = null; try { o = k ? JSON.parse(k) : null; } catch (x) { o = null; } styCache = { k, v: styleClean(o) }; } return styCache.v; }
const styleKey = () => { styleNow(); return styCache.k; };
function lerpCols(cols, n) {   // n colours spread along a list of colours
  if (n <= 1) return [cols[Math.floor(cols.length / 2)]]; const out = []; for (let i = 0; i < n; i++) { const t = i / (n - 1) * (cols.length - 1), a = Math.floor(t), b = Math.min(cols.length - 1, a + 1), f = t - a, A = hex(cols[a]), B = hex(cols[b]);
    out.push('#' + [0, 1, 2].map(j => Math.round(A[j] + (B[j] - A[j]) * f).toString(16).padStart(2, '0')).join('')); } return out; }
const nice = (lo, hi, n) => { const raw = (hi - lo) / n, mag = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / mag; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag; };
// the classes a grid is drawn in: { br: the upper limits but the last, col, labels }
function classesOf(res, g) {
  const R = RAMP[res] || RAMP.d, SY = styleNow();
  if (res !== 'h') { const X = SY[res] || SY.d; return { br: X.br, col: X.col, labels: X.col.map((_, i) => i === 0 ? 'UP TO ' + X.br[0] + ' ' + R.unit : i === X.br.length ? 'OVER ' + X.br[i - 1] + ' ' + R.unit : X.br[i - 1] + ' TO ' + X.br[i] + ' ' + R.unit) }; }
  const lo = g.zmin, hi = g.zmax; if (!(hi - lo > 0.02)) return { br: [], col: [lerpCols(SY.h.col, 3)[1]], labels: [(+lo.toFixed(2)) + ' ' + R.unit] };
  // flood level: bands every so many metres (fixed), or about so many bands across the levels shown (automatic)
  const st = SY.h.step > 0 ? SY.h.step : nice(lo, hi, SY.h.n), b0 = Math.ceil((lo + 1e-9) / st) * st, br = [], most = SY.h.step > 0 ? 24 : SY.h.n - 1; for (let v = b0; v < hi - 1e-9 && br.length < most; v += st) br.push(+v.toFixed(4));
  const dp = st >= 1 ? 0 : st >= 0.1 ? 1 : 2, f = v => v.toFixed(dp), col = lerpCols(SY.h.col, br.length + 1);
  return { br, col, labels: col.map((_, i) => i === 0 ? 'UP TO ' + f(br[0]) + ' ' + R.unit : i === br.length ? 'OVER ' + f(br[i - 1]) + ' ' + R.unit : f(br[i - 1]) + ' TO ' + f(br[i]) + ' ' + R.unit) };
}
// the picture of a grid: one pixel a cell, top row north, see-through where it is dry
function paint(g, res) {
  const C = classesOf(res, g), cols = C.col.map(hex), br = C.br, nb = br.length, W = g.W, H = g.H, px = new Uint8ClampedArray(W * H * 4), used = new Uint8Array(cols.length);
  for (let j = 0; j < H; j++) { const row = (H - 1 - j) * W; for (let i = 0; i < W; i++) { const v = g.Z[row + i]; if (v !== v) continue; let k = 0; while (k < nb && v > br[k]) k++; const c = cols[k], o = (j * W + i) * 4; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255; used[k] = 1; } }
  return { px, W, H, classes: C, used };
}
function picOf(L) {   // a layer's picture, painted again when the style has changed since
  if (!L || !L.grid) return L ? L.pic : null; const k = styleKey(); if (L.pic && L.pic.sk === k) return L.pic;
  const P = paint(L.grid, L.res); L.pic = { href: pngOf(P.px, P.W, P.H), classes: P.classes, used: P.used, sk: k }; return L.pic;
}
let pngOf = (px, W, H) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.getContext('2d').putImageData(new ImageData(px, W, H), 0, 0); return cv.toDataURL('image/png'); };

/* ------------------------------------------------- on the plan (SVG hook) */
const f2 = v => (Math.round(v * 100) / 100).toString(), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function clipSeg(a, b, r) {   // a line cut to a rectangle (Liang–Barsky)
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - r.x0], [dx, r.x1 - a[0]], [-dy, a[1] - r.y0], [dy, r.y1 - a[1]]]) { if (!p) { if (q < 0) return null; continue; } const t = q / p; if (p < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; } }
  return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
}
function pathsD(paths, tf, vis) {   // ground polylines as one SVG path, only what is on (or just round) the map
  let d = '';
  for (const P of paths) { const S = P.map(q => tf(q[0], q[1])); let open = false;
    for (let i = 1; i < S.length; i++) { const c = clipSeg(S[i - 1], S[i], vis); if (!c) { open = false; continue; } if (!open || Math.abs(c[0][0] - S[i - 1][0]) > 1e-6 || Math.abs(c[0][1] - S[i - 1][1]) > 1e-6) d += 'M' + f2(c[0][0]) + ' ' + f2(c[0][1]); d += 'L' + f2(c[1][0]) + ' ' + f2(c[1][1]); open = Math.abs(c[1][0] - S[i][0]) < 1e-6 && Math.abs(c[1][1] - S[i][1]) < 1e-6; } }
  return d;
}
function extentOf(g) {   // the edge of the water: the line round the wet cells
  if (g._ext) return g._ext; const Z = new Float32Array(g.W * g.H); for (let k = 0; k < Z.length; k++) Z[k] = g.Z[k] === g.Z[k] ? 2 : 0;
  const c = core.gridContours({ x0: g.x0, y0: g.y0, cx: g.cx, cy: g.cy, W: g.W, H: g.H, Z }, 1, null), f = (c.feats || []).find(x => Math.abs(x.attributes.elevation_m - 1) < 1e-6);
  return (g._ext = f ? f.geometry.paths : []);
}
function hook(model, o, tf, M) {
  const F = model.flood; if (!F || !F.layers || !core) return null;
  const S = F.set || {}, op = Math.max(0.1, Math.min(1, S.op == null ? 0.7 : +S.op)), TS = Math.min(3, Math.max(0.4, +(o && o.textScale) || 1));
  const vis = { x0: M.x - 5, y0: M.y - 5, x1: M.x + M.w + 5, y1: M.y + M.h + 5 }, out = [], leg = [];
  const ids = F.order || Object.keys(F.layers), lineId = ids.find(id => { const L = F.layers[id]; return L && L.on && L.grid && L.pic && (L.res === 'h' || L.hgrid); });   // contours and arrows: from one study only (the creek or coastal study before the overland flow)
  for (const id of ids) {
    const L = F.layers[id]; if (!L || !L.on || !L.grid || !L.pic) continue; picOf(L);
    const SY = styleNow(), g = L.grid, R = RAMP[L.res] || RAMP.d, xl = g.x0 - g.cx / 2, yt = g.y0 + (g.H - 0.5) * g.cy, o0 = tf(xl, yt), ux = tf(xl + g.W * g.cx, yt), vy = tf(xl, yt - g.H * g.cy);
    const a = [(ux[0] - o0[0]) / g.W, (ux[1] - o0[1]) / g.W], b = [(vy[0] - o0[0]) / g.H, (vy[1] - o0[1]) / g.H];
    out.push(`<g data-layer="EX-FLOOD-${R.lay}" opacity="${f2(op)}"><image x="0" y="0" width="${g.W}" height="${g.H}" preserveAspectRatio="none" style="image-rendering:pixelated" transform="matrix(${a[0].toFixed(6)} ${a[1].toFixed(6)} ${b[0].toFixed(6)} ${b[1].toFixed(6)} ${o0[0].toFixed(3)} ${o0[1].toFixed(3)})" href="${L.pic.href}" xlink:href="${L.pic.href}"/></g>`);
    if (S.ext !== false) { const d = pathsD(extentOf(g), tf, vis); if (d) out.push(`<path data-layer="EX-FLOOD-EXTENT" d="${d}" fill="none" stroke="${SY.ext.col}" stroke-width="${f2(SY.ext.w * TS)}" stroke-linejoin="round"/>`); }
    const hg = id === lineId ? (L.res === 'h' ? g : L.hgrid) : null;
    leg.push({ head: true, k: id, t: String(L.name || L.short || 'FLOOD STUDY').toUpperCase() + (L.evLabel ? ' – ' + L.evLabel.toUpperCase() : '') + (L.scen && L.scen !== 'ex' && SCEN[L.scen] ? ', ' + SCEN[L.scen].toUpperCase() : '') });   // the legend: each study's rows in a group under its name
    if (S.cont && hg && hg.n > 3) {   // flood level contours, each labelled once: at the middle of its longest run on the map
      const iv = +S.contIv > 0 ? +S.contIv : 0.25, c = core.gridContours(hg, iv, null), inM = p => p[0] > M.x + 6 && p[0] < M.x + M.w - 6 && p[1] > M.y + 6 && p[1] < M.y + M.h - 6; let d = ''; const labs = [];
      for (const ft of c.feats || []) { d += pathsD(ft.geometry.paths, tf, vis); let best = null;
        for (const P of ft.geometry.paths) { const Sx = P.map(q => tf(q[0], q[1])); let len = 0; for (let i = 1; i < Sx.length; i++) len += Math.hypot(Sx[i][0] - Sx[i - 1][0], Sx[i][1] - Sx[i - 1][1]); if (len < 14 * TS || (best && len <= best.len)) continue;
          let run = len / 2; for (let i = 1; i < Sx.length; i++) { const a2 = Sx[i - 1], b2 = Sx[i], sl = Math.hypot(b2[0] - a2[0], b2[1] - a2[1]); if (run > sl) { run -= sl; continue; } const t = sl ? run / sl : 0, p = [a2[0] + (b2[0] - a2[0]) * t, a2[1] + (b2[1] - a2[1]) * t]; if (inM(p)) { let ang = Math.atan2(b2[1] - a2[1], b2[0] - a2[0]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180; best = { len, p, ang }; } break; } }
        if (best) labs.push(`<text data-layer="EX-FLOOD-LEVEL-CONTOURS" transform="translate(${f2(best.p[0])} ${f2(best.p[1])}) rotate(${f2(best.ang)})" text-anchor="middle" dy="${f2(1.2 * TS)}" font-size="${f2(3.6 * TS * (SY.cont.lab || 1))}" fill="${SY.cont.col}" stroke="#fff" stroke-width="${f2(1.1 * TS)}" stroke-linejoin="round" paint-order="stroke">${esc((+ft.attributes.elevation_m).toFixed(iv < 1 ? 2 : 1))}</text>`); }
      if (d) { out.push(`<path data-layer="EX-FLOOD-LEVEL-CONTOURS" d="${d}" fill="none" stroke="#fff" stroke-opacity="0.75" stroke-width="${f2(0.6 * TS)}"/><path data-layer="EX-FLOOD-LEVEL-CONTOURS" d="${d}" fill="none" stroke="${SY.cont.col}" stroke-width="${f2(SY.cont.w * TS)}"${SY.cont.dash ? ` stroke-dasharray="${f2(2.4 * TS)} ${f2(1.2 * TS)}"` : ''}/>` + labs.join('')); leg.push({ t: 'FLOOD LEVEL CONTOUR – ' + iv + ' m INTERVAL (m AHD)', sym: 'pline', col: SY.cont.col, w: 0.3, dash: SY.cont.dash, sub: true }); }
    }
    if (S.arr && hg && hg.n > 3 && core.sheetToGround) {   // the way the water runs: down the slope of the flood surface, on a lattice fixed to the sheet
      const gap = 16 * TS, len = 5.5 * TS, k = Math.max(1, Math.round(4 / hg.cx)); let d = '';
      for (let Y = M.y + gap / 2; Y < M.y + M.h; Y += gap) for (let X = M.x + gap / 2 + ((Math.round((Y - M.y) / gap) % 2) ? gap / 2 : 0); X < M.x + M.w; X += gap) {
        const q = core.sheetToGround(model, o || {}, X, Y), i = Math.round((q[0] - hg.x0) / hg.cx), j = Math.round((q[1] - hg.y0) / hg.cy); if (i < k || j < k || i >= hg.W - k || j >= hg.H - k) continue;
        const c0 = hg.Z[j * hg.W + i], e = hg.Z[j * hg.W + i + k], w = hg.Z[j * hg.W + i - k], nn = hg.Z[(j + k) * hg.W + i], ss = hg.Z[(j - k) * hg.W + i]; if (c0 !== c0 || e !== e || w !== w || nn !== nn || ss !== ss) continue;
        const gx = (e - w) / (2 * k * hg.cx), gy = (nn - ss) / (2 * k * hg.cy), sl = Math.hypot(gx, gy); if (sl < 2e-4) continue;
        const p0 = tf(q[0], q[1]), p1 = tf(q[0] - gx / sl, q[1] - gy / sl), ux2 = p1[0] - p0[0], uy2 = p1[1] - p0[1], un = Math.hypot(ux2, uy2) || 1, dx = ux2 / un, dy = uy2 / un;
        const ax = X - dx * len / 2, ay = Y - dy * len / 2, bx = X + dx * len / 2, by = Y + dy * len / 2, hd = 1.5 * TS;
        d += `M${f2(ax)} ${f2(ay)}L${f2(bx)} ${f2(by)}M${f2(bx - dx * hd - dy * hd * 0.6)} ${f2(by - dy * hd + dx * hd * 0.6)}L${f2(bx)} ${f2(by)}L${f2(bx - dx * hd + dy * hd * 0.6)} ${f2(by - dy * hd - dx * hd * 0.6)}`;
      }
      if (d) { out.push(`<path data-layer="EX-FLOOD-FLOW" d="${d}" fill="none" stroke="#fff" stroke-opacity="0.8" stroke-width="${f2(0.9 * TS)}" stroke-linecap="round" stroke-linejoin="round"/><path data-layer="EX-FLOOD-FLOW" d="${d}" fill="none" stroke="${SY.arr.col}" stroke-width="${f2(SY.arr.w * TS)}" stroke-linecap="round" stroke-linejoin="round"/>`); leg.push({ t: 'FLOOD FLOW DIRECTION – DOWN THE FLOOD SURFACE, INDICATIVE', sym: 'pline', col: SY.arr.col, w: 0.35, sub: true }); }
    }
    const C = L.pic.classes, idx = C.col.map((_, i) => i).filter(i => L.pic.used[i]);
    idx.forEach(i => leg.push({ t: R.name + ' ' + C.labels[i], col: C.col[i], fo: op, sub: true, k: id + ':' + i }));
  }
  return out.length ? { svg: out.join(''), leg } : null;
}
// what the flood layers on the plan read at a point (plan coordinates): for the readout under the pointer
function at(model, x, y) {
  const F = model && model.flood; if (!F || !F.layers) return '';
  const parts = [];
  for (const id of F.order || []) { const L = F.layers[id]; if (!L || !L.on || !L.grid) continue; const v = gridAt(L.grid, x, y), h = L.res === 'h' ? v : gridAt(L.hgrid, x, y), bits = [];
    if (v === v && L.res !== 'h') bits.push(RES[L.res].replace(/ \(.*/, '').toLowerCase() + ' ' + v.toFixed(2) + ' ' + RAMP[L.res].unit); if (h === h) bits.push('level ' + h.toFixed(2) + ' m AHD');
    if (bits.length) parts.push((L.short || L.name || '') + ' ' + bits.join(', ')); }
  return parts.length ? 'Flood: ' + parts.join('; ') : '';
}
if (core && core.setFloodHook) core.setFloodHook(hook);

const api = { evOf, classAtt, zipDir, inflateRaw, pump, ascClip, catalog, choices, events, pickEvent, fetchZip, loadGrid, siteStats, nearestWet, findSite, siteKey, siteRings, inBrisbane, classesOf, paint, hook, at, gridAt, olfSlug, RAMP, RES, SCEN, FAM_SRC, FAM_AEP, HUB,
  setFetch: f => { _fetch = f; }, setCore: c => { core = c; if (core && core.setFloodHook) core.setFloodHook(hook); }, setPng: f => { pngOf = f; }, png: (px, W, H) => pngOf(px, W, H), _caches: { catCache, zipCache, siteCache } };
/* ------------------------------------------------- the Flood studies panel */
if (typeof document !== 'undefined') (() => {
  const $ = id => document.getElementById(id);
  const el = (tag, attrs, kids) => { const e = document.createElement(tag); for (const k in attrs || {}) { if (k === 'text') e.textContent = attrs[k]; else if (k === 'html') e.innerHTML = attrs[k]; else e.setAttribute(k, attrs[k]); } for (const c of kids || []) if (c) e.append(c); return e; };
  const model = () => { const s = window.__SPState; return s && s.model && !s.model.locality ? s.model : null; };
  const redraw = () => { if (window.__renderSoon) window.__renderSoon(); };
  const say = (t, kind) => { const s = $('status'); if (s && t) { s.className = 'status ' + (kind || ''); s.textContent = t; } };
  const layerMemo = new Map(); let sig = '', showing = false;
  const getSet = () => { try { const j = JSON.parse(($('floodSet') || {}).value || '{}'); return j && typeof j === 'object' && j.L && typeof j.L === 'object' ? j : { L: {} }; } catch (e) { return { L: {} }; } };
  const putSet = s => { const e = $('floodSet'); if (e) e.value = JSON.stringify(s); };
  const disp = () => ({ op: (+($('floodOp') || {}).value || 70) / 100, ext: !$('floodExt') || $('floodExt').checked, cont: !!($('floodCont') && $('floodCont').checked), contIv: +($('floodContIv') || {}).value || 0.25, arr: !!($('floodArr') && $('floodArr').checked) });
  const wantKey = (sel, D) => [sel.scen || '', sel.res || '', sel.ev || '', D.cont || D.arr ? 'h' : ''].join('|');
  const covers = (b, need) => !!b && b[0] <= need[0] + 1 && b[1] <= need[1] + 1 && b[2] >= need[2] - 1 && b[3] >= need[3] - 1;
  const shortName = s => String(s.name || s.id).replace(/ flood study.*$/i, '').replace(/^Overland flow – /, 'Overland flow, ').replace(/ sub-model$/, '');
  function getF(m) {
    const key = siteKey(m); let F = m.flood;
    if (!F || F.key !== key) { if (!layerMemo.has(key)) { layerMemo.set(key, { layers: {}, found: null }); if (layerMemo.size > 4) layerMemo.delete(layerMemo.keys().next().value); } const memo = layerMemo.get(key); F = m.flood = { key, layers: memo.layers, order: [], set: disp(), found: memo.found, memo, fresh: true }; }
    return F;
  }
  async function find(quiet) {
    const m = model(); if (!m) return; const F = getF(m); if (F.finding) return;
    F.finding = true; F.findErr = null; paintUi(m);
    try { F.found = F.memo.found = await findSite(m); } catch (e) { F.findErr = String(e.message || e); }
    F.finding = false; if (model() !== m) { ensure(); return; }
    if (!quiet) say(F.findErr ? 'Flood studies: ' + F.findErr : F.found.outside ? 'Flood studies: the results are published for Brisbane City Council sites only.' : 'Flood studies: ' + (F.found.studies.length ? F.found.studies.length + ' cover this site – tick one in the Flood panel to draw it.' : 'none found for this site.'), F.findErr ? 'warn' : 'ok');
    ensure();
  }
  function ensure() {
    const m = model(); if (!$('detFlood')) return; if (!m) { paintUi(null); return; }
    const F = getF(m), set = getSet(), D = disp(); F.set = D; if ($('floodOpVal') && $('floodOp')) $('floodOpVal').textContent = $('floodOp').value + '%';
    if (set.auto && F.found && !F.found.outside) { for (const st of F.found.studies) set.L[st.id] = Object.assign({ on: true }, set.L[st.id] || {}, set.res ? { res: set.res } : {}); delete set.auto; delete set.res; putSet(set); }   // (a depth, flood level or hazard plan: drawn as that result where the study has it)   // a flood study map: every study found for the site is ticked
    const ticked = Object.keys(set.L).filter(id => set.L[id] && set.L[id].on), onIds = F.found ? ticked.filter(id => F.found.studies.some(s => s.id === id)) : [];   // (a study ticked for another site is left alone here)
    if (!F.found && !F.finding && !F.findErr && (ticked.length || showing || set.auto) && inBrisbane(m)) find(true);   // (layers kept with a project or a layout sheet are found again by themselves)
    let changed = false;
    if (F.fresh) { F.fresh = false; if (onIds.some(id => F.layers[id] && F.layers[id].pic)) changed = true; }   // a plan drawn afresh (model space moved or zoomed) before its flood layers were put back on it: draw it again with them
    for (const id of Object.keys(F.layers)) { const L = F.layers[id], want = onIds.includes(id); if (!!L.on !== want) { L.on = want; changed = true; } }
    const rank = id => { const s = F.found && F.found.studies.find(x => x.id === id); return s ? (s.kind === 'coastal' ? 0 : s.kind === 'creek' ? 1 : 2) : 3; };
    F.order = onIds.slice().sort((a, b) => rank(a) - rank(b));   // the overland flow paths are drawn over the creek flooding
    if (inBrisbane(m)) { const need = core.groundBBox(m.plan), zone = m.subject.wkid - 7800; for (const id of onIds) start(m, F, id, set.L[id], need, zone, D); }
    paintUi(m); if (changed) redraw();
  }
  function start(m, F, id, sel, need, zone, D) {
    let L = F.layers[id]; const wk = wantKey(sel, D);
    if (L && L.loading) return;   // when it finishes, this is looked at again
    const area = b => (b[2] - b[0]) * (b[3] - b[1]), coarse = !!(L && L.grid && L.grid.thin > 1 && L.bbox && area(need) < 0.45 * area(L.bbox));   // (cut coarse for a bigger plan area: cut again now the plan is closer in)
    if (L && L.want === wk && L.error && L.retryAt > Date.now()) return;   // (a failed cut is tried again after a pause, not on every redraw)
    if (L && L.want === wk && covers(L.bbox, need) && (L.error || L.none || !coarse)) return;   // (dry, or failed, for this window or a bigger one: nothing more to fetch)
    L = F.layers[id] = Object.assign(L || {}, { id, on: true, loading: true, status: 'Starting…', error: null });
    load(m, F, L, sel, need, zone, D);
  }
  async function load(m, F, L, sel, need, zone, D) {
    const stage = t => { L.status = t; tick(L); };
    const prog = (a, b) => { L.status = 'Downloading ' + (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + ' MB: ' + Math.round(100 * a / b) + '%'; tick(L); };
    let used = { scen: sel.scen || '', res: sel.res || '', ev: sel.ev || '' };
    try {
      const study = (F.found && F.found.studies.find(s => s.id === L.id)) || L.study || { id: L.id, name: L.id, kind: '' };
      stage('Reading the study\'s file list…');
      const cat = await catalog(L.id), ch = choices(cat); if (!ch.scen.length) throw new Error('this study has no result grids on the data hub');
      const scen = ch.scen.includes(sel.scen) ? sel.scen : ch.scen[0], rs = ch.res(scen), res = rs.includes(sel.res) ? sel.res : rs[0];
      const evs = await events(cat, scen, res, prog), ev = pickEvent(evs, sel.ev); if (!ev) throw new Error('no events were found in this study\'s files');
      used = { scen, res, ev: ev.key };
      stage('Fetching ' + ev.label + '…');
      const r = await loadGrid(cat, ev, need, zone, { onProg: prog, onStage: stage }); let hgrid = null;
      if (res !== 'h' && (D.cont || D.arr) && rs.includes('h')) {   // the flood levels too, for the contours and the arrows (the layer is still drawn if they cannot be had)
        try { stage('Fetching the flood levels…'); const hv = await events(cat, scen, 'h', prog), he = hv.find(e => e.key === ev.key) || hv.find(e => Math.abs(e.p - ev.p) < 1e-9 && e.cc === ev.cc); if (he) hgrid = (await loadGrid(cat, he, need, zone, { onProg: prog, onStage: stage })).grid; } catch (e) { console.warn(e); L.hwarn = String(e.message || e); } }
      const wet = !!(r.grid && r.grid.n), rings = siteRings(m);
      Object.assign(L, { cat, study, choices: ch, scen, res, evs, ev: ev.key, evLabel: ev.label, name: study.name, short: shortName(study), grid: wet ? r.grid : null, hgrid: hgrid && hgrid.n ? hgrid : null, file: r.file, hdr: r.hdr, bbox: need.slice(), none: !wet, error: null, pic: null, stats: null, hstats: null, hwarn: hgrid || !(res !== 'h' && (D.cont || D.arr)) ? null : (L.hwarn || (rs.includes('h') ? 'no flood levels for this event' : 'this study has no flood level results')), table: L.table && L.table.scen === scen ? L.table : null });
      if (wet) { stage('Drawing…'); const P = paint(r.grid, res); L.pic = { href: pngOf(P.px, P.W, P.H), classes: P.classes, used: P.used, sk: styleKey() }; L.stats = siteStats(r.grid, rings); L.hstats = L.hgrid ? siteStats(L.hgrid, rings) : null; L.near = L.stats && !L.stats.wet ? nearestWet(r.grid, rings) : null; if (L.near && L.hgrid) L.near.h = gridAt(L.hgrid, L.near.x, L.near.y); }
    } catch (e) {
      console.error(e);
      if (L.grid && L.pic) Object.assign(L, { error: String(e.message || e), retryAt: Date.now() + 20000 });   // a new cut for a moved or zoomed view failed: what was drawn stays on the plan, and it is tried again later
      else Object.assign(L, { error: String(e.message || e), retryAt: Date.now() + 20000, pic: null, grid: null, hgrid: null, stats: null, hstats: null, none: false, bbox: need.slice() });
    }
    { const set = getSet(); if (set.L[L.id] && model() === m) { const cur = set.L[L.id]; if ((cur.scen || '') === (sel.scen || '') && (cur.res || '') === (sel.res || '') && (cur.ev || '') === (sel.ev || '')) { Object.assign(cur, used); putSet(set); } } }   // the choices made for the person go into the lists (unless they have picked again meanwhile)
    L.want = wantKey(used, D); L.loading = false; L.status = '';
    if (!L.error && L.on) say('Flood: ' + L.short + ', ' + (L.evLabel || '') + ' – ' + (L.none ? 'no flooding in the plan area.' : statLine(L) + '.'), 'ok'); else if (L.error) say('Flood: ' + L.error, 'warn');
    sig = ''; if (model()) { redraw(); setTimeout(ensure, 0); }
  }
  const fx = (v, d) => v == null ? '–' : (+v).toFixed(d == null ? 2 : d);
  function statLine(L) {
    const s = L.stats, R = RAMP[L.res]; if (!s) return 'drawn';
    if (!s.wet) { const n = L.near; if (!n) return 'dry on the site itself';
      const lv = L.res === 'h' ? n.v : n.h, val = L.res === 'h' ? '' : RES[L.res].replace(/ \(.*/, '').toLowerCase() + ' ' + fx(n.v) + ' ' + R.unit + ' there';
      return 'dry on the site itself; the nearest flooding is ' + (n.dist < 10 ? n.dist.toFixed(1) : Math.round(n.dist)) + ' m from the boundary' + (lv === lv && lv != null ? ', flood level ' + fx(lv) + ' m AHD' : '') + (val && !(lv === lv && lv != null) ? ' (' + val + ')' : ''); }
    let t = 'on the site: ' + (s.share >= 0.995 ? 'all of it' : Math.max(1, Math.round(s.share * 100)) + '% of it') + ' wet, ' + (L.res === 'h' ? 'flood level ' + fx(s.min) + (s.max - s.min > 0.005 ? ' to ' + fx(s.max) : '') + ' m AHD' : RES[L.res].replace(/ \(.*/, '').toLowerCase() + ' up to ' + fx(s.max) + ' ' + R.unit);
    if (L.res !== 'h' && L.hstats && L.hstats.wet) t += ', flood level ' + fx(L.hstats.min) + (L.hstats.max - L.hstats.min > 0.005 ? ' to ' + fx(L.hstats.max) : '') + ' m AHD';
    return t;
  }
  // the levels on the site for every event of the study's scenario (depth and flood level): a table under the study
  async function summarise(id) {
    const m = model(); if (!m) return; const F = getF(m), L = F.layers[id]; if (!L || !L.cat || L.tabling) return;
    L.tabling = true; L.table = null; sig = ''; paintUi(m); const rings = siteRings(m), zone = m.subject.wkid - 7800; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const r of rings) for (const q of r) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
    const box = [x0 - 12, y0 - 12, x1 + 12, y1 + 12], rows = new Map(), stage = t => { L.status = t; tick(L); }, prog = (a, b) => { L.status = 'Downloading ' + (b / 1048576).toFixed(0) + ' MB: ' + Math.round(100 * a / b) + '%'; tick(L); };
    try {
      for (const res of ['d', 'h', 'v']) { if (!L.choices.res(L.scen).includes(res)) continue; const evs = await events(L.cat, L.scen, res, prog);
        for (const ev of evs) { stage('Working out ' + ev.label + ' (' + RES[res].toLowerCase() + ')…'); const r = await loadGrid(L.cat, ev, box, zone, { onProg: prog, maxCells: 4e6 }), s = r.grid ? siteStats(r.grid, rings) : { n: 0, wet: 0, share: 0, min: null, max: null }; if (!rows.has(ev.key)) rows.set(ev.key, { label: ev.label, p: ev.p }); rows.get(ev.key)[res] = s; if (model() !== m) throw new Error('stopped: the plan changed'); } }
      L.table = { scen: L.scen, rows: [...rows.values()].sort((a, b) => b.p - a.p) };
    } catch (e) { console.error(e); L.table = { scen: L.scen, rows: [], error: String(e.message || e) }; }
    L.tabling = false; L.status = ''; sig = ''; paintUi(model());
  }
  function tableEl(L) {
    const T = L.table; if (T.error) return el('div', { class: 'hint', text: 'The table could not be made: ' + T.error });
    const t = el('table', { class: 'fsTbl' }); t.appendChild(el('tr', {}, [el('th', { text: 'Event' }), el('th', { text: 'Site wet' }), el('th', { text: 'Depth, max (m)' }), el('th', { text: 'Level, max (m AHD)' }), el('th', { text: 'Velocity, max (m/s)' })]));
    for (const r of T.rows) { const d = r.d, h = r.h, v = r.v, w = (d || h); t.appendChild(el('tr', {}, [el('td', { text: r.label }), el('td', { text: w && w.wet ? Math.max(1, Math.round(w.share * 100)) + '%' : 'dry' }), el('td', { text: d && d.wet ? fx(d.max) : '–' }), el('td', { text: h && h.wet ? fx(h.max) : '–' }), el('td', { text: v && v.wet ? fx(v.max) : '–' })])); }
    return el('div', {}, [el('div', { class: 'fsSub', text: 'Every event on the site – ' + SCEN[T.scen].toLowerCase() }), t]);
  }
  function famEl(found) {
    const lots = Object.keys(found.fam || {}); if (!lots.length) return found.lots && found.lots.length && !found.errors.some(e => /Flood levels/.test(e)) ? el('div', { class: 'hint', text: 'The council lists no flood levels for ' + (found.lots.length > 1 ? 'these lots' : 'this lot') + ' (' + found.lots.join(', ') + ').' }) : null;
    const box = el('div', {});
    for (const lot of lots.slice(0, 4)) { const M = found.fam[lot], t = el('table', { class: 'fsTbl' }); let any = false;
      t.appendChild(el('tr', {}, [el('th', { text: 'm AHD' })].concat(FAM_AEP.map(a => el('th', { text: a[1] })))));
      for (const [k, nm] of FAM_SRC) { const vals = FAM_AEP.map(a => M[a[0] + '_' + k]); if (!vals.some(v => v != null && v !== '')) continue; any = true; const src = FAM_AEP.map(a => M[a[0] + '_' + k + '_C']).find(Boolean), tr = el('tr', {}, [el('td', { text: nm })].concat(vals.map(v => el('td', { text: v != null && v !== '' ? fx(v) : '–' })))); if (src) tr.title = String(src); t.appendChild(tr); }
      const lines = []; if (M.FL_DFL) lines.push('Defined flood level ' + fx(M.FL_DFL) + ' m AHD' + (M.FL_DFL_C ? ' (' + String(M.FL_DFL_C).replace(/^.*\((.*)\)$/, '$1') + ')' : ''));
      if (M.MIN_GROUND_RL) lines.push('Ground on the lot ' + fx(M.MIN_GROUND_RL, 1) + (M.MAX_GROUND_RL ? ' to ' + fx(M.MAX_GROUND_RL, 1) : '') + ' m AHD');
      for (const k of ['RIVER', 'CREEK', 'ST']) if (M['FL_HIS1_' + k]) lines.push('Highest on record (' + (FAM_SRC.find(x => x[0] === k) || [])[1].toLowerCase() + ') ' + fx(M['FL_HIS1_' + k]) + ' m AHD' + (M['FL_HIS1_' + k + '_DATE'] ? ', ' + M['FL_HIS1_' + k + '_DATE'] : ''));
      if (M.OLF_FLAG) lines.push('An overland flow path is mapped on the lot');
      box.append(el('div', { class: 'fsSub', title: 'The council\'s own flood levels for the property (the figures behind a FloodWise Property Report). They are the council\'s adopted levels and are not read from the grid drawn on the plan, so they can differ from it.', text: 'Council flood levels for lot ' + lot + (any ? ' (annual chance)' : '') }));
      if (any) box.append(t); if (lines.length) box.append(el('div', { class: 'fsLines', text: lines.join(' · ') }));
      { const all = el('div', { class: 'hint fsRawT', text: Object.keys(M).sort().map(k => k + ' = ' + M[k]).join('; ') }), tg = el('button', { class: 'btn sm', type: 'button', text: 'All the council\'s figures for this lot' }); all.hidden = true; tg.onclick = () => { all.hidden = !all.hidden; }; box.append(tg, all); }
    }
    if (lots.length > 4) box.append(el('div', { class: 'hint', text: 'And ' + (lots.length - 4) + ' more lots.' }));
    return box;
  }
  function tick(L) { const e = document.querySelector('.fsSt[data-id="' + L.id + '"]'); if (e) e.textContent = L.status || ''; }
  function setSel(id, patch) { const set = getSet(); set.L[id] = Object.assign({ on: true }, set.L[id] || {}, patch); putSet(set); sig = ''; ensure(); if (patch.on === false) redraw(); }
  function card(F, s, set) {
    const sel = set.L[s.id] || {}, L = F.layers[s.id], on = !!sel.on, cb = el('input', { type: 'checkbox' }); cb.checked = on; cb.onchange = () => setSel(s.id, { on: cb.checked });
    const c = el('div', { class: 'fsCard' + (on ? ' on' : '') }, [el('label', { class: 'chk wide fsHead' }, [cb, el('b', { text: ' ' + s.name })])]);
    const note = el('div', { class: 'fsNote' }); if (s.rel) note.append(el('span', { class: 'fsRel', text: s.rel + '. ' })); if (s.note) note.append(s.note + '. '); note.append(el('a', { href: HUB + '/explore/dataset/' + s.id + '/information/', target: '_blank', rel: 'noopener', text: 'Study and reports ↗' })); c.append(note);
    if (!on) return c;
    if (L && L.cat && L.choices && !L.error) {
      const mk = (opts, val, fn, tip) => { const e = el('select', { title: tip }); for (const [v, t] of opts) { const o = el('option', { value: v, text: t }); e.append(o); } e.value = val; e.onchange = () => fn(e.value); e.disabled = !!L.loading; return e; };
      c.append(el('div', { class: 'fsRow' }, [
        mk(L.choices.scen.map(k => [k, SCEN[k]]), L.scen, v => setSel(s.id, { scen: v }), 'Floodplain condition: existing, or the ultimate (fully developed) floodplain; with or without future climate'),
        mk(L.choices.res(L.scen).map(k => [k, RES[k]]), L.res, v => setSel(s.id, { res: v }), 'What is drawn: depth, flood level, velocity or hazard'),
        mk((L.evs || []).map(e => [e.key, e.label]), L.ev, v => setSel(s.id, { ev: v }), 'The design event')]));
    }
    const st = el('div', { class: 'fsSt', 'data-id': s.id }); c.append(st);
    if (L && L.loading) st.textContent = L.status || 'Working…';
    else if (L && L.error) { c.append(el('div', { class: 'fsErr', text: L.error })); const b = el('button', { class: 'btn sm', type: 'button', text: 'Try again' }); b.onclick = () => { L.want = null; L.error = null; sig = ''; ensure(); }; c.append(b); }
    else if (L && L.cat) {
      c.append(el('div', { class: 'fsInfo', text: L.none ? 'No flooding from this study in the plan area for this event.' : statLine(L).replace(/^./, x => x.toUpperCase()) + '.' }));
      const bits = []; if (L.hdr) bits.push(L.hdr.cellsize + ' m grid' + (L.grid && L.grid.thin > 1 ? ' (drawn at ' + (L.hdr.cellsize * L.grid.thin) + ' m)' : '')); if (L.cat.info['year completed']) bits.push('study of ' + L.cat.info['year completed']); if (L.cat.info['climate change']) bits.push('climate: ' + L.cat.info['climate change']);
      if (bits.length) c.append(el('div', { class: 'fsMeta', text: bits.join(' · ') }));
      if (L.hwarn) c.append(el('div', { class: 'fsMeta', text: 'Contours and arrows are not drawn for this study: ' + L.hwarn + '.' }));
      if (L.table) c.append(tableEl(L));
      else { const n = L.cat.perEvent ? L.cat.atts.filter(a => a.scen === L.scen && ['d', 'h', 'v'].includes(a.res)).length : 0, b = el('button', { class: 'btn sm', type: 'button', text: 'Table of every event on the site' + (n ? ' (downloads ' + n + ' files)' : '') }); b.title = 'The depth, flood level and velocity on the site for each design event of this study'; b.disabled = !!L.tabling; b.onclick = () => summarise(s.id); c.append(b); }
    }
    return c;
  }
  function paintUi(m) {
    const list = $('floodList'), st = $('floodStatus'), fam = $('floodFam'), notes = $('floodNotes'), btn = $('floodFind'); if (!list) return;
    const F = m ? getF(m) : null, set = getSet(), found = F && F.found;
    const s2 = JSON.stringify([m ? F.key : 0, !!found, F && F.finding, F && F.findErr, set, F ? Object.keys(F.layers).map(id => { const L = F.layers[id]; return [id, L.on, !!L.loading, L.error, L.scen, L.res, L.ev, L.none, !!L.pic, !!L.table, !!L.tabling, (L.evs || []).length, L.stats && L.stats.max, L.hstats && L.hstats.max, L.hwarn, L.near && Math.round(L.near.dist)]; }) : 0, m ? inBrisbane(m) : 0]);
    if (s2 === sig) return; sig = s2;
    list.textContent = ''; fam.textContent = ''; notes.textContent = ''; btn.hidden = !m || !inBrisbane(m); btn.disabled = !!(F && F.finding); btn.textContent = found ? 'Look again' : 'Find the flood studies for this site';
    if (!m) { st.textContent = 'Draw a site first: the flood studies are looked up for the lot.'; return; }
    if (!inBrisbane(m)) { st.textContent = 'Flood study results are published as open data by Brisbane City Council only, and this site is in ' + (String(m.subject.lga || '').trim() || 'another council area') + '. The Planning overlays panel has the flood overlays for other councils.'; return; }
    if (F.finding) { st.textContent = 'Looking up the flood studies for this site…'; return; }
    if (F.findErr) { st.textContent = 'The flood studies could not be looked up: ' + F.findErr; return; }
    if (!found) { st.textContent = 'Nothing has been fetched yet.'; return; }
    st.textContent = found.studies.length ? 'Tick a study to fetch its results and draw them on the plan (a download of 1 to 100 MB each, kept while this page is open).' : 'No flood study on the data hub covers this site.';
    for (const s of found.studies) list.append(card(F, s, set));
    const fe = famEl(found); if (fe) fam.append(fe);
    for (const n of found.notes || []) { const d = el('div', { class: 'hint', text: n.text + ' ' }); if (n.url) d.append(el('a', { href: n.url, target: '_blank', rel: 'noopener', text: 'Open ↗' })); notes.append(d); }
    for (const e of found.errors || []) notes.append(el('div', { class: 'fsErr', text: e }));
  }
  // ---- Style of the flood layers: a dialog to set the bands of each result (their limits and colours; flood level by a fixed step or automatically),
  // the extent line, the flood contours and the flow arrows. It applies as it is changed; Export style saves it to a file and Import style brings one in
  // (with the visibility, contour interval and which lines are on), so different projects can look the same.
  function styleUi() {
    const btn = $('floodStyleBtn'), inp = $('floodStyle'); if (!btn || !inp) return;
    const NAMES = { d: 'Depth (m)', v: 'Velocity (m/s)', dv: 'Hazard D×V (m²/s)', h: 'Flood level (m AHD)' };
    let S = null, tab = 'd', tmr = 0;
    const put = () => { const D0 = JSON.stringify(styleClean(null)), v = JSON.stringify(S); inp.value = v === D0 ? '' : v; clearTimeout(tmr); tmr = setTimeout(redraw, 120); };
    const dlg = document.createElement('div'); dlg.id = 'fsDlg'; dlg.hidden = true; document.body.appendChild(dlg);
    const E = (t, a, kids) => { const e = document.createElement(t); for (const k in a || {}) { if (k === 'text') e.textContent = a[k]; else if (k === 'html') e.innerHTML = a[k]; else if (k.startsWith('on')) e[k] = a[k]; else e.setAttribute(k, a[k]); } for (const c of kids || []) if (c) e.appendChild(c); return e; };
    const numIn = (v, step, on, w) => { const e = E('input', { type: 'number', step: String(step), value: String(v), style: 'width:' + (w || 74) + 'px' }); e.onchange = () => on(+e.value); return e; };
    const colIn = (v, on) => { const e = E('input', { type: 'color', value: v }); e.oninput = () => on(e.value); return e; };
    const palSel = (on) => { const e = E('select', {}, [E('option', { value: '', text: 'Colours from…' })].concat(Object.keys(PALS).map(k => E('option', { value: k, text: k.charAt(0).toUpperCase() + k.slice(1) })))); e.onchange = () => { if (e.value) on(PALS[e.value]); e.value = ''; }; return e; };
    const draw = () => {
      dlg.textContent = ''; const box = E('div', { class: 'ndbox' }); dlg.appendChild(box);
      box.appendChild(E('div', { class: 'ndt', text: 'Style of the flood layers' }));
      box.appendChild(E('div', { class: 'survSub', text: 'Set the bands for each result and the look of the lines. It is saved with the project; Export style saves it to a file to bring into other projects.' }));
      const tabs = E('div', { class: 'fsyTabs' }); for (const k of ['d', 'v', 'dv', 'h']) tabs.appendChild(E('button', { type: 'button', class: 'btn sm' + (tab === k ? ' on' : ''), text: NAMES[k], onclick: () => { tab = k; draw(); } })); box.appendChild(tabs);
      const body = E('div', { class: 'fsyBody' }); box.appendChild(body);
      if (tab !== 'h') {
        const X = S[tab], unit = (RAMP[tab] || {}).unit || '';
        const tb = E('table', { class: 'fsyTbl' }); tb.appendChild(E('tr', {}, [E('th', { text: 'Colour' }), E('th', { text: 'Band' }), E('th', {})]));
        X.col.forEach((c, i) => {
          const last = i === X.br.length, lab = E('td', {});
          if (i === 0) lab.append('up to ', numIn(X.br[0], 0.05, v => { X.br[0] = v; tidy(X); put(); draw(); }), ' ' + unit);
          else if (last) lab.append('over ' + X.br[i - 1] + ' ' + unit);
          else lab.append(X.br[i - 1] + ' to ', numIn(X.br[i], 0.05, v => { X.br[i] = v; tidy(X); put(); draw(); }), ' ' + unit);
          const del = X.br.length > 1 ? E('button', { type: 'button', class: 'btn sm', text: '×', title: 'Take this band out', onclick: () => { if (last) { X.br.pop(); X.col.splice(i, 1); } else { X.br.splice(i, 1); X.col.splice(i, 1); } put(); draw(); } }) : null;
          tb.appendChild(E('tr', {}, [E('td', {}, [colIn(c, v => { X.col[i] = v; put(); })]), lab, E('td', {}, [del])]));
        });
        body.appendChild(tb);
        const add = E('button', { type: 'button', class: 'btn sm', text: '+ Add a band', onclick: () => { const b = X.br[X.br.length - 1], st = X.br.length > 1 ? b - X.br[X.br.length - 2] : b || 1; X.br.push(+(b + st).toFixed(4)); X.col.push(X.col[X.col.length - 1]); put(); draw(); } });
        let a0 = X.br[0], stp = X.br.length > 1 ? +(X.br[1] - X.br[0]).toFixed(4) : 0.1, n = X.br.length + 1;
        const even = E('div', { class: 'fsyRow' }); even.append('Even steps: from ', numIn(a0, 0.05, v => { a0 = v; }, 64), ' every ', numIn(stp, 0.05, v => { stp = v; }, 64), ' ' + unit + ', ', numIn(n, 1, v => { n = v; }, 50), ' bands ',
          E('button', { type: 'button', class: 'btn sm', text: 'Make them', onclick: () => { if (!(stp > 0) || !(n >= 2) || n > 16) return; X.br = []; for (let i = 0; i < n - 1; i++) X.br.push(+(a0 + i * stp).toFixed(4)); X.col = lerpCols(X.col, n); put(); draw(); } }));
        body.append(E('div', { class: 'fsyRow' }, [add, palSel(P => { X.col = lerpCols(P, X.col.length); put(); draw(); })]), even);
      } else {
        const H = S.h, row = E('div', { class: 'fsyRow' }), auto = E('input', { type: 'radio', name: 'fsyH' }), fix = E('input', { type: 'radio', name: 'fsyH' }); auto.checked = !(H.step > 0); fix.checked = H.step > 0;
        auto.onchange = () => { H.step = 0; put(); draw(); }; fix.onchange = () => { H.step = H.step > 0 ? H.step : 0.5; put(); draw(); };
        row.append(E('label', {}, [auto]), ' Automatic: about ', numIn(H.n, 1, v => { H.n = Math.max(2, Math.min(15, Math.round(v))); put(); }, 50), ' bands across the levels on the map');
        const row2 = E('div', { class: 'fsyRow' }); row2.append(E('label', {}, [fix]), ' A band every ', numIn(H.step > 0 ? H.step : 0.5, 0.05, v => { if (v > 0) { H.step = v; fix.checked = true; put(); } }, 64), ' m (at whole multiples of it)');
        const cols = E('div', { class: 'fsyRow' }); cols.append('Colours, low to high (spread over the bands): '); H.col.forEach((c, i) => cols.append(colIn(c, v => { H.col[i] = v; put(); })));
        cols.append(E('button', { type: 'button', class: 'btn sm', text: '+', title: 'Another colour', onclick: () => { if (H.col.length < 16) { H.col.push(H.col[H.col.length - 1]); put(); draw(); } } }), E('button', { type: 'button', class: 'btn sm', text: '−', title: 'One colour fewer', onclick: () => { if (H.col.length > 2) { H.col.pop(); put(); draw(); } } }), palSel(P => { H.col = P.slice(); put(); draw(); }));
        body.append(row, row2, cols);
      }
      // the lines
      const L = E('div', { class: 'fsyLines' }); L.appendChild(E('div', { class: 'fsyH', text: 'Lines' }));
      const r1 = E('div', { class: 'fsyRow' }); r1.append('Extent line ', colIn(S.ext.col, v => { S.ext.col = v; put(); }), ' width ', numIn(S.ext.w, 0.05, v => { S.ext.w = v; put(); }, 56), ' mm');
      const r2 = E('div', { class: 'fsyRow' }), dash = E('input', { type: 'checkbox' }); dash.checked = S.cont.dash; dash.onchange = () => { S.cont.dash = dash.checked; put(); };
      r2.append('Flood contours ', colIn(S.cont.col, v => { S.cont.col = v; put(); }), ' width ', numIn(S.cont.w, 0.05, v => { S.cont.w = v; put(); }, 56), ' mm ', E('label', {}, [dash]), ' dashed, labels ×', numIn(S.cont.lab, 0.1, v => { S.cont.lab = v; put(); }, 50));
      const r3 = E('div', { class: 'fsyRow' }); r3.append('Flow arrows ', colIn(S.arr.col, v => { S.arr.col = v; put(); }), ' width ', numIn(S.arr.w, 0.05, v => { S.arr.w = v; put(); }, 56), ' mm');
      L.append(r1, r2, r3); box.appendChild(L);
      const fileIn = E('input', { type: 'file', accept: '.json,.gwfs,application/json', style: 'display:none' });
      fileIn.onchange = async () => { const f = fileIn.files && fileIn.files[0]; fileIn.value = ''; if (!f) return; try { const o = JSON.parse(await f.text()); S = styleClean(o.style || o);
          const sh = o.show || {}; if (sh.op != null && $('floodOp')) { $('floodOp').value = String(Math.round(+sh.op * 100)); $('floodOp').dispatchEvent(new Event('change')); }
          for (const [id, k] of [['floodExt', 'ext'], ['floodCont', 'cont'], ['floodArr', 'arr']]) if (typeof sh[k] === 'boolean' && $(id)) { $(id).checked = sh[k]; $(id).dispatchEvent(new Event('change')); }
          if (sh.contIv && $('floodContIv') && [...$('floodContIv').options].some(x => +x.value === +sh.contIv)) { $('floodContIv').value = String(sh.contIv); $('floodContIv').dispatchEvent(new Event('change')); }
          put(); draw(); say('Flood style brought in from ' + f.name + '.'); } catch (e) { say('That file is not a flood style: ' + (e.message || e), 'err'); } };
      const exp = () => { const o = { app: 'Groundwork flood style', ver: 1, saved: new Date().toISOString(), style: S, show: { op: (+$('floodOp').value || 70) / 100, ext: $('floodExt').checked, cont: $('floodCont').checked, arr: $('floodArr').checked, contIv: +$('floodContIv').value } };
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' })); a.download = 'Flood_style.json'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); say('Flood style saved to Flood_style.json.'); };
      box.appendChild(E('div', { class: 'ndb' }, [E('button', { type: 'button', class: 'btn', text: 'Reset to the defaults', onclick: () => { S = styleClean(null); put(); draw(); } }), E('span', { style: 'flex:1' }),
        E('button', { type: 'button', class: 'btn', text: 'Import style…', onclick: () => fileIn.click() }), E('button', { type: 'button', class: 'btn', text: 'Export style…', onclick: exp }),
        E('button', { type: 'button', class: 'btn primary', text: 'Done', onclick: () => { dlg.hidden = true; } }), fileIn]));
    };
    const tidy = X => { const pairs = X.br.map((b, i) => [b, X.col[i]]).sort((a, b) => a[0] - b[0]); const last = X.col[X.br.length]; X.br = pairs.map(p => p[0]); X.col = pairs.map(p => p[1]).concat([last]); };
    btn.onclick = () => { S = JSON.parse(JSON.stringify(styleNow())); draw(); dlg.hidden = false; };
    dlg.addEventListener('mousedown', e => { if (e.target === dlg) dlg.hidden = true; });
    window.__floodStyleOpen = btn.onclick;
  }
  function init() {
    if (!$('detFlood')) return;
    $('floodFind').onclick = () => { const m = model(); if (m) { siteCacheDrop(m); const F = getF(m); F.found = F.memo.found = null; F.findErr = null; } find(false); };
    const opv = () => { if ($('floodOpVal')) $('floodOpVal').textContent = $('floodOp').value + '%'; };
    $('floodOp').addEventListener('input', opv); $('floodOp').addEventListener('change', () => { opv(); ensure(); redraw(); });
    for (const id of ['floodExt', 'floodCont', 'floodContIv', 'floodArr']) $(id).addEventListener('change', () => { ensure(); redraw(); });
    opv();
    if (typeof IntersectionObserver !== 'undefined') new IntersectionObserver(es => { showing = es[es.length - 1].isIntersecting; if (showing) ensure(); }).observe($('detFlood'));
    window.__floodEnsure = () => { try { ensure(); } catch (e) { console.error(e); } };
    styleUi();
    window.__floodBrisbane = () => { const m = model(); return !!(m && inBrisbane(m)); };
    // what the flood studies on show say at a ground point (for the label on hovering): each study's result there – depth, level, velocity or hazard – with its
    // colour on the plan, and the flood level too where the study has one. Nothing for a dry spot.
    window.__floodHover = (x, y) => {
      const m = model(), F = m && m.flood; if (!F || !F.layers) return [];
      const at = g => { if (!g || !g.Z) return NaN; const i = Math.round((x - g.x0) / g.cx), r = Math.round((y - g.y0) / g.cy); return i < 0 || r < 0 || i >= g.W || r >= g.H ? NaN : g.Z[r * g.W + i]; };
      const out = [];
      for (const id of F.order || Object.keys(F.layers)) {
        const L = F.layers[id]; if (!L || !L.on || !L.grid || !L.pic) continue; const v = at(L.grid); if (v !== v) continue;
        const R = RAMP[L.res] || RAMP.d, C = classesOf(L.res, L.grid); let k = 0; while (k < C.br.length && v > C.br[k]) k++;
        const val = v.toFixed(2) + ' ' + R.unit, lv = L.res !== 'h' && L.hgrid ? at(L.hgrid) : NaN;
        const name = R.name.charAt(0) + R.name.slice(1).toLowerCase(), who = L.short || L.name || 'Flood study';
        out.push({ t: who + (L.evLabel ? ', ' + L.evLabel : '') + (L.scen && L.scen !== 'ex' && SCEN[L.scen] ? ' (' + SCEN[L.scen].toLowerCase() + ')' : '') + ' – ' + name.replace(/^Flood /i, 'flood ') + ' ' + val + (lv === lv ? ', level ' + lv.toFixed(2) + ' m AHD' : ''), c: C.col[Math.min(k, C.col.length - 1)] });
      }
      return out;
    };
    // the site report: every flood study that covers the site, drawn as depth (the 1% AEP event, existing floodplain), each in a layer of its own (the plan on screen keeps its own)
    window.__floodReport = async (m, onMsg) => {
      if (!m || !inBrisbane(m)) return { studies: [], found: null };
      const F = getF(m); let found = F.found;
      if (!found) { try { onMsg && onMsg('Looking up the flood studies for this site…'); found = F.found = F.memo.found = await findSite(m); } catch (e) { return { studies: [], found: null, error: String(e.message || e) }; } }
      if (!found || found.outside) return { studies: [], found };
      const need = core.groundBBox(m.plan), zone = m.subject.wkid - 7800, D = Object.assign({}, disp(), { arr: false, ext: true }), Fr = { found, layers: {} }, out = [];
      let i = 0;
      for (const st of found.studies) {
        i++; const L = { id: st.id, on: true, loading: true, status: '' }; Fr.layers[st.id] = L;
        const tk = setInterval(() => onMsg && onMsg('Flood study ' + i + ' of ' + found.studies.length + ' (' + shortName(st) + '): ' + (L.status || 'working…')), 400);
        try { await load(m, Fr, L, { res: 'd' }, need, zone, D); } finally { clearInterval(tk); }
        out.push({ id: st.id, name: st.name, short: shortName(st), kind: st.kind, rel: st.rel, L, line: L.error ? 'could not be drawn: ' + L.error : L.none ? 'no flooding from this study in the map area for this event' : statLine(L) });
      }
      return { studies: out, found, D };
    };
    window.__floodFam = found => {   // the council's flood levels for each lot, as lines of text (for the site report)
      const out = [];
      for (const lot of Object.keys((found && found.fam) || {})) { const M = found.fam[lot], L = [];
        for (const [k, nm] of FAM_SRC) { const v = FAM_AEP.map(a => [a[1], M[a[0] + '_' + k]]).filter(x => x[1] != null && x[1] !== ''); if (v.length) L.push(nm + ' ' + v.map(x => x[0] + ' ' + fx(x[1])).join(', ') + ' m AHD'); }
        if (M.FL_DFL) L.push('defined flood level ' + fx(M.FL_DFL) + ' m AHD'); if (M.MIN_GROUND_RL) L.push('ground on the lot ' + fx(M.MIN_GROUND_RL, 1) + (M.MAX_GROUND_RL ? ' to ' + fx(M.MAX_GROUND_RL, 1) : '') + ' m AHD');
        if (M.OLF_FLAG) L.push('an overland flow path is mapped on the lot'); if (L.length) out.push({ lot, lines: L }); }
      return out;
    };
    window.__floodPage = (m, st, D) => { m.flood = { key: siteKey(m), layers: { [st.id]: st.L }, order: [st.id], set: D || disp(), found: null }; };   // a report page's flood layer
    window.__floodIn = (x0, y0, x1, y1) => {   // the flood classes drawn inside a ground box: 'study:class' (for the small legend in model space)
      const m = model(), F = m && m.flood, out = new Set(); if (!F || !F.layers) return out;
      for (const id of F.order || Object.keys(F.layers)) {
        const L = F.layers[id]; if (!L || !L.on || !L.grid || !L.pic) continue; const g = L.grid, C = L.pic.classes, nb = C.br.length;
        const i0 = Math.max(0, Math.floor((x0 - g.x0) / g.cx)), i1 = Math.min(g.W - 1, Math.ceil((x1 - g.x0) / g.cx)), r0 = Math.max(0, Math.floor((y0 - g.y0) / g.cy)), r1 = Math.min(g.H - 1, Math.ceil((y1 - g.y0) / g.cy)); if (i1 < i0 || r1 < r0) continue;
        const st = Math.max(1, Math.round(Math.sqrt((i1 - i0 + 1) * (r1 - r0 + 1) / 250000)));   // (a big box is looked at every so many cells)
        for (let r = r0; r <= r1; r += st) for (let i = i0; i <= i1; i += st) { const v = g.Z[r * g.W + i]; if (v !== v) continue; let k = 0; while (k < nb && v > C.br[k]) k++; out.add(id + ':' + k); }
      }
      return out;
    };
    window.__floodAt = (x, y) => { try { return at(model(), x, y); } catch (e) { return ''; } };
    window.__floodBusy = () => {   // a flood layer chosen for the plan on screen is still on its way (each layout sheet has its own choices: an export of several sheets waits for each one's)
      try { const m = model(); if (!m || !$('detFlood') || !inBrisbane(m)) return false; const set = getSet(); if (!set.auto && !Object.keys(set.L).some(id => set.L[id] && set.L[id].on)) return false;
        ensure(); const F = getF(m); if (F.findErr) return false; if (F.finding || !F.found) return true;
        return Object.keys(F.layers).some(id => { const L = F.layers[id]; return L.on && L.loading; }); } catch (e) { return false; } };
    window.__floodCredit = () => { const m = model(), F = m && m.flood; return F && Object.values(F.layers || {}).some(L => L.on && L.pic) ? ' Flood study results © Brisbane City Council (open data, CC BY 4.0), indicative only.' : ''; };
    paintUi(model());
  }
  const siteCacheDrop = m => siteCache.delete(siteKey(m));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
return api;
})();
