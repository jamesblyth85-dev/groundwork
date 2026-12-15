// ==============================================================================================================
// engine/06-site-data.js – Site data: the subject lot (getSubject), its neighbours and roads, and the contours (getContours, read from JSON or PBF).
// ==============================================================================================================
/* -------------------------------------------------------------------- data */
async function getSubject(rec, forceWkid) {
  const lotUrl = SVC.cad + '/' + LYR.lot;
  const fields = 'lotplan,statedarea,tenure,locality,lga';
  let lon = rec.lon, lat = rec.lat;
  if (lon == null) {
    const f = await queryAll(lotUrl, { where: `lotplan='${sq(rec.lotplan)}'`, outFields: 'lotplan', outSR: 4326 }, 1);
    if (!f.length) throw new Error('No lot found for ' + rec.lotplan);
    lon = f[0].geometry.rings[0][0][0]; lat = f[0].geometry.rings[0][0][1];
  }
  const wkid = forceWkid || mgaWkid(lon);
  let feats = [];
  if (rec.lotplan) feats = await queryAll(lotUrl, { where: `lotplan='${sq(rec.lotplan)}'`, outFields: fields, outSR: wkid }, 1);
  if (!feats.length && lat != null) {
    feats = await queryAll(lotUrl, { geometry: { x: lon, y: lat, spatialReference: { wkid: 4326 } }, geometryType: 'esriGeometryPoint', inSR: 4326, spatialRel: 'esriSpatialRelIntersects', outFields: fields, outSR: wkid }, 1);
  }
  if (!feats.length) throw new Error('The address was found but no lot boundary came back for it (it may be a strata or road address).');
  const rings = []; for (const f of feats) for (const r of f.geometry.rings) rings.push(r);
  return { wkid, lon, lat, rings, lotplan: feats[0].attributes.lotplan, area: feats[0].attributes.statedarea, tenure: feats[0].attributes.tenure, locality: feats[0].attributes.locality, lga: feats[0].attributes.lga, ids: new Set(feats.map(f => f.attributes.lotplan)) };
}

function envelope(b, wkid, pad) {
  const p = pad || 0;
  return { xmin: b[0] - p, ymin: b[1] - p, xmax: b[2] + p, ymax: b[3] + p, spatialReference: { wkid } };
}

/* ----------------------------------------------------------------- contours
 * The State's contour layers hold each contour as one line that can run for tens of kilometres, and a query sends every line that touches the window whole: some 130 MB of JSON for one
 * suburban lot, nearly all of it thrown away once it has arrived. So the lines are fetched another way:
 *   1. the lines that touch the window are listed first, without their geometry (their ids and levels);
 *   2. only the lines not already held are fetched, a few at a time, as PBF with the coordinates on a 50 mm grid: about a fourteenth of the JSON;
 *   3. whole lines are held, compactly, while the page is open, so moving or widening the window needs little or no new download;
 *   4. the drawing is given only the part of each line within CONT_KEEP metres of the window, not the kilometres beyond it.
 * A server that will not answer one of these is asked the next plainer way, ending with the old single JSON query. */
const CONT_KEEP = 180;          // m of each line kept past the window asked for (a level is read off contours up to 160 m away)
const CONT_MOST = 250;          // 'auto': more 1 m lines than this across the window (some 50 MB) and the next interval up is used
const CONT_HOLD = 7e6;          // vertices of whole lines held (about 56 MB)
const CONT_LINES = new Map();   // 'layer address|wkid|id' -> { z, ox, oy, parts: [Float32Array of x, y offsets from (ox, oy)], n }
let CONT_HELD = 0;

// the answer to an ArcGIS query asked for with f=pbf (Esri's FeatureCollection): the field names, the quantisation, and for each feature its attributes, the vertex count of each part
// and the coordinate numbers (the first vertex of a part as it stands, each later one as a step from the one before)
function pbfFeatures(b) {
  let p = 0; const N = b.length, dv = new DataView(b.buffer, b.byteOffset, N), td = new TextDecoder();
  const vi = () => { let r = 0, m = 1, c; do { if (p >= N) throw new Error('PBF: cut short'); c = b[p++]; r += (c & 127) * m; m *= 128; } while (c & 128); return r; };
  const zz = v => v % 2 ? -(v + 1) / 2 : v / 2, dbl = () => { const v = dv.getFloat64(p, true); p += 8; return v; }, str = () => { const n = vi(), s = td.decode(b.subarray(p, p + n)); p += n; return s; };
  const skip = wt => { if (wt === 0) vi(); else if (wt === 1) p += 8; else if (wt === 2) { const n = vi(); p += n; } else if (wt === 5) p += 4; else throw new Error('PBF: wire type ' + wt); };
  const each = (end, on) => { if (end > N) throw new Error('PBF: cut short'); while (p < end) { const k = vi(), wt = k % 8; if (!on((k - wt) / 8, wt)) skip(wt); } if (p !== end) throw new Error('PBF: a part overran'); };
  const msg = on => { const n = vi(); each(p + n, on); };
  const value = () => { let v = null; msg((f, wt) => { if (f === 1 && wt === 2) v = str(); else if (f === 2 && wt === 5) { v = dv.getFloat32(p, true); p += 4; } else if (f === 3 && wt === 1) v = dbl(); else if ((f === 4 || f === 8) && wt === 0) v = zz(vi()); else if (f >= 5 && f <= 7 && wt === 0) v = vi(); else if (f === 9 && wt === 0) v = !!vi(); else return false; return true; }); return v; };
  const out = { fields: [], feats: [], exceeded: false, tf: { up: true, sx: 1, sy: 1, tx: 0, ty: 0 } }, pair = (a, b2) => msg((f, wt) => { if (wt !== 1 || f > 2) return false; out.tf[f === 1 ? a : b2] = dbl(); return true; });
  each(N, (f, wt) => f === 2 && wt === 2 && (msg((f, wt) => f === 1 && wt === 2 && (msg((f, wt) => {   // FeatureCollection > queryResult > featureResult
    if (f === 9 && wt === 0) out.exceeded = !!vi();
    else if (f === 12 && wt === 2) msg((f, wt) => { if (f === 1 && wt === 0) out.tf.up = vi() !== 1; else if (f === 2 && wt === 2) pair('sx', 'sy'); else if (f === 3 && wt === 2) pair('tx', 'ty'); else return false; return true; });
    else if (f === 13 && wt === 2) { let name = ''; msg((f, wt) => { if (f !== 1 || wt !== 2) return false; name = str(); return true; }); out.fields.push(name); }
    else if (f === 15 && wt === 2) { const F = { attrs: [], lengths: [], xy: null };
      msg((f, wt) => { if (wt !== 2) return false; if (f === 1) F.attrs.push(value()); else if (f === 2) msg((f, wt) => { if (wt !== 2 || (f !== 2 && f !== 3)) return false; const n = vi(), end = p + n; if (end > N) throw new Error('PBF: cut short');
        if (f === 2) while (p < end) F.lengths.push(vi()); else { const C = new Float64Array(n); let m = 0; while (p < end) C[m++] = zz(vi()); F.xy = C.subarray(0, m); } return true; }); else return false; return true; });
      out.feats.push(F); }
    else return false; return true; }), true)), true));
  return out;
}
// a whole line as it is held: each part's vertices as 32-bit offsets from the line's first vertex (good to a few millimetres over 100 km)
function contLine(parts, z) {   // parts: one function per part that calls back with each vertex
  const L = { z, ox: null, oy: null, parts: [], n: 0 };
  for (const [len, walk] of parts) { if (len < 2) continue; const a = new Float32Array(len * 2); let i = 0; walk((X, Y) => { if (L.ox === null) { L.ox = X; L.oy = Y; } a[i++] = X - L.ox; a[i++] = Y - L.oy; }); L.parts.push(a); L.n += len; }
  return L.n ? L : null;
}
const contLineOfPaths = (paths, z) => contLine((paths || []).map(P => [P.length, put => { for (const q of P) put(+q[0], +q[1]); }]), z);
function contLineOfPbf(F, tf, z) {
  let k = 0; return contLine(F.lengths.map(len => [len, put => { let x = 0, y = 0; for (let i = 0; i < len; i++) { const cx = F.xy[k++], cy = F.xy[k++]; if (i) { x += cx; y += cy; } else { x = cx; y = cy; } put(tf.tx + x * tf.sx, tf.up ? tf.ty - y * tf.sy : tf.ty + y * tf.sy); } }]), z);
}
// the runs of a held line inside a box (one vertex kept either side of each run, so nothing is cut short at the edge), as [x, y] pairs to the millimetre
function contClip(L, K) {
  const out = [], r3 = v => Math.round(v * 1000) / 1000;
  for (const a of L.parts) { let run = null, pin = false; for (let i = 0, n = a.length; i < n; i += 2) { const X = L.ox + a[i], Y = L.oy + a[i + 1], cin = X >= K[0] && X <= K[2] && Y >= K[1] && Y <= K[3];
    if (cin || pin) { if (!run) { run = []; if (i) run.push([r3(L.ox + a[i - 2]), r3(L.oy + a[i - 1])]); out.push(run); } run.push([r3(X), r3(Y)]); } else run = null; pin = cin; } }
  return out.filter(r => r.length > 1);
}
function contHold(key, L) {   // keep a whole line; the longest-unused go when too much is held
  const was = CONT_LINES.get(key); if (was) { CONT_HELD -= was.n; CONT_LINES.delete(key); } CONT_LINES.set(key, L); CONT_HELD += L.n;
  for (const [k, v] of CONT_LINES) { if (CONT_HELD <= CONT_HOLD || k === key) break; CONT_LINES.delete(k); CONT_HELD -= v.n; }
}
// lines by their ids, as PBF: a Map of id -> held line. Throws if the answer is not what was asked for, so that the plain way can be tried
async function contPbf(url, ids, wkid, oid) {
  if (!((wkid >= 7846 && wkid <= 7859) || (wkid >= 28346 && wkid <= 28359))) throw new Error('PBF: not a metre grid');   // the 50 mm grid below is in the units of the coordinates
  const qs = new URLSearchParams({ objectIds: ids.join(','), outFields: oid + ',elevation_m', outSR: String(wkid), quantizationParameters: JSON.stringify({ mode: 'view', originPosition: 'upperLeft', tolerance: 0.05, extent: { xmin: 0, ymin: 0, xmax: 1000000, ymax: 10000000, spatialReference: { wkid } } }), f: 'pbf' });
  try {
    const r = await _fetch(url + '?' + qs.toString()); if (!r.ok) throw new Error('HTTP ' + r.status); const b = new Uint8Array(await r.arrayBuffer()); if (!b.length || b[0] === 123 || b[0] === 60) throw new Error('PBF: not sent');   // ({ or <: an error page)
    const d = pbfFeatures(b), io = d.fields.indexOf(oid), iz = d.fields.indexOf('elevation_m'), want = new Set(ids), out = new Map(); if (io < 0 || iz < 0 || !(d.tf.sx > 0 && d.tf.sy > 0)) throw new Error('PBF: not the fields asked for');
    for (const F of d.feats) { const id = F.attrs[io], z = +F.attrs[iz]; let n = 0; for (const l of F.lengths) n += l; if (!want.has(id) || !isFinite(z) || !F.xy || F.xy.length !== 2 * n) throw new Error('PBF: a line does not add up');
      const L = contLineOfPbf(F, d.tf, z); if (!L) continue; if (!(L.ox > 1e5 && L.ox < 9e5 && L.oy > 1e6 && L.oy < 1e7)) throw new Error('PBF: a line is off the map'); out.set(id, L); }
    logSrc(url, true, out.size); return out;
  } catch (e) { logSrc(url, false); throw e; }
}
async function contJson(url, ids, wkid, oid) {   // the same lines as JSON (to the centimetre): several times the download, for a server that does not send PBF
  const j = await getJSON(url, { objectIds: ids.join(','), outFields: oid + ',elevation_m', outSR: wkid, geometryPrecision: 2 }), out = new Map();
  for (const f of j.features || []) { const id = f.attributes && f.attributes[oid], z = f.attributes ? +f.attributes.elevation_m : NaN; if (id == null || !isFinite(z) || !f.geometry) continue; const L = contLineOfPaths(f.geometry.paths, z); if (L) out.set(id, L); }
  return out;
}
// the contours of one layer across a window: [] if there are none, null if there are more lines than `most`
async function contourLines(lay, q, wkid, bbox, most, say, iv) {
  const url = lay + '/query', key = id => lay + '|' + wkid + '|' + id; let oid = 'objectid', ids;
  // 1. which lines touch the window. A count grouped by id is answered from the index in a second or so; asking for the ids outright takes several
  try { const j = await getJSON(url, Object.assign({}, q, { outStatistics: [{ statisticType: 'count', onStatisticField: oid, outStatisticFieldName: 'n' }], groupByFieldsForStatistics: oid }));
    ids = (j.features || []).map(f => f.attributes && f.attributes[oid]); if (j.exceededTransferLimit || ids.some(id => id == null)) throw new Error('not a list of ids'); }
  catch (e) { const j = await getJSON(url, Object.assign({}, q, { returnIdsOnly: true })); oid = j.objectIdFieldName || oid; ids = j.objectIds || []; }
  if (!ids.length) return []; if (ids.length > most) return null;
  // 2. the lines not held yet, twelve to a request, three requests at a time
  const need = ids.filter(id => !CONT_LINES.has(key(id))), got = new Map(), per = 12, batches = []; for (let i = 0; i < need.length; i += per) batches.push(need.slice(i, i + per));
  let next = 0, done = 0; const tell = () => { if (say && batches.length > 1) say('Fetching the ' + iv + ' m contours: ' + done + ' of ' + need.length + ' lines…'); };
  const one = async b => { let left = b; for (let turn = 0; turn < 3 && left.length; turn++) { let m; try { m = await contPbf(url, left, wkid, oid); } catch (e) { m = await contJson(url, left, wkid, oid); } if (!m.size) break; for (const [id, L] of m) got.set(id, L); left = left.filter(id => !m.has(id)); } };
  const worker = async () => { while (next < batches.length) { const b = batches[next++]; await one(b); done += b.length; tell(); } };
  tell(); await Promise.all([worker(), worker(), worker()]);
  // 3. the part of each line near the window
  const K = [bbox[0] - CONT_KEEP, bbox[1] - CONT_KEEP, bbox[2] + CONT_KEEP, bbox[3] + CONT_KEEP], lines = ids.map(id => got.get(id) || CONT_LINES.get(key(id))), feats = [];
  if (lines.some(L => !L)) throw new Error('some contour lines did not arrive');
  for (const L of lines) { const paths = contClip(L, K); if (paths.length) feats.push({ attributes: { elevation_m: L.z }, geometry: { paths } }); }
  ids.forEach((id, i) => contHold(key(id), lines[i])); return feats;
}
async function contoursPlain(lay, q, wkid, bbox) {   // the old way: one JSON query for every line whole. Still trimmed to the window once it is here
  const feats = await queryAll(lay, Object.assign({ outFields: 'elevation_m', outSR: wkid }, q)), K = [bbox[0] - CONT_KEEP, bbox[1] - CONT_KEEP, bbox[2] + CONT_KEEP, bbox[3] + CONT_KEEP], out = [];
  for (const f of feats) { const L = f.geometry && contLineOfPaths(f.geometry.paths, f.attributes && +f.attributes.elevation_m), paths = L ? contClip(L, K) : []; if (paths.length) out.push({ attributes: f.attributes, geometry: { paths } }); }
  return out;
}
async function getContours(bbox, wkid, D, mode, say) {
  if (mode === 'off') return { interval: null, feats: [] };
  // auto = 1 m wherever the state has 1 m LiDAR contours, falling back to 5 m then 10 m
  const pref = mode === 'auto' ? 1 : parseInt(mode, 10);
  const order = pref === 1 ? [1, 5, 10] : pref === 5 ? [5, 10] : [10];
  const one = async (iv, most) => { const lay = SVC.cont + '/' + CONTOUR_LAYER[iv], q = { where: '1=1', geometry: envelope(bbox, wkid, 5), geometryType: 'esriGeometryEnvelope', inSR: wkid, spatialRel: 'esriSpatialRelIntersects' };
    try { return await contourLines(lay, q, wkid, bbox, most, typeof say === 'function' ? say : null, iv); } catch (e) { return contoursPlain(lay, q, wkid, bbox); } };
  let many = false;
  for (const iv of order) {
    // very wide areas (huge lots / tiny scales) cross an unmanageable number of 1 m lines: auto then moves up to 5 m
    const feats = await one(iv, mode === 'auto' && iv === 1 ? CONT_MOST : Infinity);
    if (feats === null) { many = true; continue; }
    if (feats.length) return { interval: iv, feats };
  }
  if (many) { const feats = await one(1, Infinity); if (feats && feats.length) return { interval: 1, feats }; }   // too many 1 m lines for auto, but nothing coarser here: the 1 m lines after all
  return { interval: null, feats: [] };
}

function ringsContain(rings, x, y) {
  let inside = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
function ringArea(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a / 2); }
function simplifyRing(r, tol) {
  if (r.length < 6) return r;
  const keep = new Array(r.length).fill(false); keep[0] = keep[r.length - 1] = true;
  const stack = [[0, r.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let dmax = 0, idx = -1;
    const dx = r[b][0] - r[a][0], dy = r[b][1] - r[a][1], L = Math.hypot(dx, dy) || 1e-9;
    for (let i = a + 1; i < b; i++) { const d = Math.abs(dy * (r[i][0] - r[a][0]) - dx * (r[i][1] - r[a][1])) / L; if (d > dmax) { dmax = d; idx = i; } }
    if (dmax > tol && idx > 0) { keep[idx] = true; stack.push([a, idx], [idx, b]); }
  }
  const out = r.filter((_, i) => keep[i]);
  return out.length >= 4 ? out : r;
}

// LiDAR-derived building outlines that sit on the subject lot
async function getBuildings(subj) {
  try {
    const pts = ringPts(subj.rings);
    let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18;
    for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const feats = await queryAll(SVC.bld, { where: '1=1', geometry: envelope([x0, y0, x1, y1], subj.wkid, 6), geometryType: 'esriGeometryEnvelope', inSR: subj.wkid, spatialRel: 'esriSpatialRelIntersects', outFields: 'objectid,capturestartdate', outSR: subj.wkid }, 2);
    feats.sort((a, b) => (b.attributes.capturestartdate || 0) - (a.attributes.capturestartdate || 0));
    const out = [];
    for (const f of feats) {
      const rings = (f.geometry && f.geometry.rings) || []; if (!rings.length) continue;
      if (ringArea(rings[0]) < 5) continue;
      const bp = ringPts(rings); let inN = 0;
      for (const p of bp) if (ringsContain(subj.rings, p[0], p[1])) inN++;
      const cx = bp.reduce((a, p) => a + p[0], 0) / bp.length, cy = bp.reduce((a, p) => a + p[1], 0) / bp.length;
      if (!(ringsContain(subj.rings, cx, cy) || inN >= bp.length / 2)) continue;
      // the layer holds several capture generations of the same building: keep the newest only
      const ctr = [cx, cy];
      if (out.some(o => ringsContain(o.rings, ctr[0], ctr[1]) || ringsContain(rings, o.c[0], o.c[1]))) continue;
      out.push({ rings: rings.map(r => simplifyRing(r, 0.15)), c: ctr });
    }
    return out;
  } catch (e) { return []; }
}

// the building outlines in a ring (an external catchment, off the subject site): the newest capture of each building that has its middle, or a corner, in the ring
// (its outer outline only). Throws when the service cannot be reached, so the caller can say so
async function buildingsIn(ring, wkid, maxN) {
  let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18; for (const p of ring) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const feats = await queryAll(SVC.bld, { where: '1=1', geometry: envelope([x0, y0, x1, y1], wkid, 0), geometryType: 'esriGeometryEnvelope', inSR: wkid, spatialRel: 'esriSpatialRelIntersects', outFields: 'objectid,capturestartdate', outSR: wkid }, 6);
  feats.sort((a, b) => ((b.attributes || {}).capturestartdate || 0) - ((a.attributes || {}).capturestartdate || 0));
  const R = [ring], out = [];
  for (const f of feats) {
    const rings = (f.geometry && f.geometry.rings) || []; let big = null, ba = 0; for (const r of rings) { const a = r.length >= 3 ? ringArea(r) : 0; if (a > ba) { ba = a; big = r; } } if (!big || ba < 5) continue;
    const cx = big.reduce((a, p) => a + p[0], 0) / big.length, cy = big.reduce((a, p) => a + p[1], 0) / big.length;
    if (!(ringsContain(R, cx, cy) || big.some(p => ringsContain(R, p[0], p[1])))) continue;
    if (out.some(o => ringsContain([o.ring], cx, cy) || ringsContain([big], o.c[0], o.c[1]))) continue;   // an older capture of a building already in
    out.push({ ring: simplifyRing(big, 0.15), c: [cx, cy], area: ba }); if (maxN && out.length >= maxN) break;
  }
  return out;
}

async function roadVector(subj) {
  try {
    const pts = ringPts(subj.rings);
    let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18;
    for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const roads = await queryAll(SVC.cad + '/' + LYR.road, { where: '1=1', geometry: envelope([x0, y0, x1, y1], subj.wkid, 40), geometryType: 'esriGeometryEnvelope', inSR: subj.wkid, spatialRel: 'esriSpatialRelIntersects', outFields: 'objectid', outSR: subj.wkid }, 1);
    let best = null; const c = [(x0 + x1) / 2, (y0 + y1) / 2];
    for (const f of roads) for (const r of f.geometry.rings) for (const p of r) for (const q of pts) {
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (!best || d < best.d) best = { d, p };
    }
    return best ? [best.p[0] - c[0], best.p[1] - c[1]] : null;
  } catch (e) { return null; }
}

async function getEpochs(subj) {
  const cx = ringPts(subj.rings).reduce((a, p) => a + p[0], 0) / ringPts(subj.rings).length;
  const cy = ringPts(subj.rings).reduce((a, p) => a + p[1], 0) / ringPts(subj.rings).length;
  let j = {}; try { j = await getJSON(SVC.img + '/query', { geometry: { x: cx, y: cy, spatialReference: { wkid: subj.wkid } }, geometryType: 'esriGeometryPoint', inSR: subj.wkid, spatialRel: 'esriSpatialRelIntersects', where: '1=1', outFields: 'objectid,name,year,capturestart,res_value', returnGeometry: false, orderByFields: 'capturestart DESC' }); } catch (e) { j = {}; }   // (the dated captures can't be listed: the basemap is still there)
  const eps = (j.features || []).map(f => f.attributes).filter(a => a.res_value != null).map(a => ({ id: a.objectid, name: a.name, year: a.year, res: a.res_value, when: a.capturestart }));
  // first, the state's cached basemap: the latest imagery for the area, as ready-made tiles (much faster than having each picture made to order); ~13 cm a pixel at its finest
  const yr = eps.reduce((m, e) => Math.max(m, +e.year || 0), 0);
  eps.unshift({ id: -1, base: true, name: 'State basemap (latest imagery)', year: yr || '', res: 13, when: null });
  return eps;
}

function defaultEpoch(eps) { return eps.find(e => e.base) || eps.find(e => e.res <= 20) || eps[0] || null; }

// MGA (GDA2020 or GDA94) to Web Mercator metres, for the basemap's tiles, which line up with GDA94 / WGS84: a GDA2020 point is taken back to GDA94 with the
// ICSM 7-parameter transformation (about 1.5 m at Brisbane), then projected
const BASE_TILES = 'https://spatial-img.information.qld.gov.au/arcgis/rest/services/Basemaps/LatestStateProgram_AllUsers/ImageServer/tile';
function mgaToMerc(E, N, wkid) {
  const g20 = wkid >= 7846 && wkid <= 7859, zone = g20 ? wkid - 7800 : wkid - 28300;
  let [lat, lon] = tmInv(E, N, zone);
  if (g20) {
    const a = 6378137, f = 1 / 298.257222101, e2 = f * (2 - f), r = Math.PI / 180, as = r / 3600;
    const la = lat * r, lo = lon * r, Nn = a / Math.sqrt(1 - e2 * Math.sin(la) ** 2), X = Nn * Math.cos(la) * Math.cos(lo), Y = Nn * Math.cos(la) * Math.sin(lo), Z = Nn * (1 - e2) * Math.sin(la);
    const tx = 0.06155, ty = -0.01087, tz = -0.04019, k = 1 - 0.009994e-6, rx = -0.0394924 * as, ry = -0.0327221 * as, rz = -0.0328979 * as;   // GDA94 -> GDA2020 (coordinate frame); taken off once, as it is tiny
    const fX = tx + k * (X + rz * Y - ry * Z), fY = ty + k * (-rz * X + Y + rx * Z), fZ = tz + k * (ry * X - rx * Y + Z);
    const X9 = 2 * X - fX, Y9 = 2 * Y - fY, Z9 = 2 * Z - fZ, p = Math.hypot(X9, Y9); let L = Math.atan2(Z9, p * (1 - e2));
    for (let i = 0; i < 5; i++) { const n2 = a / Math.sqrt(1 - e2 * Math.sin(L) ** 2); L = Math.atan2(Z9 + e2 * n2 * Math.sin(L), p); }
    lat = L / r; lon = Math.atan2(Y9, X9) / r;
  }
  const R = 6378137; return [R * lon * Math.PI / 180, R * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)), lat];
}
// the basemap's tiles, kept for the session (moving about model space asks for the same ones again)
const baseTileCache = new Map();
function baseTile(z, x, y) {
  const k = z + '/' + y + '/' + x; let p = baseTileCache.get(k); if (p) { baseTileCache.delete(k); baseTileCache.set(k, p); return p; }
  p = (async () => { for (let i = 0; i < 3; i++) { try { const res = await fetch(BASE_TILES + '/' + k); if (res.status === 404) return null; if (!res.ok) throw new Error('HTTP ' + res.status); return await createImageBitmap(await res.blob()); } catch (e) { if (i === 2) throw e; await new Promise(r => setTimeout(r, 500 * (i + 1))); } } })();
  baseTileCache.set(k, p); p.catch(() => baseTileCache.delete(k));
  if (baseTileCache.size > 600) { const old = baseTileCache.keys().next().value; const q = baseTileCache.get(old); baseTileCache.delete(old); if (q) q.then(b => b && b.close && b.close(), () => {}); }
  return p;
}

async function gatherVectors(subj, plan, opts, log) {
  const bbox = groundBBox(plan);
  const env = envelope(bbox, subj.wkid, plan.D / 1000 * 3);
  const common = { where: '1=1', geometry: env, geometryType: 'esriGeometryEnvelope', inSR: subj.wkid, spatialRel: 'esriSpatialRelIntersects', outSR: subj.wkid };
  const [lots, roads, addrs, cont, streets, easements] = await Promise.all([
    queryAll(SVC.cad + '/' + LYR.lot, Object.assign({ outFields: 'lotplan' }, common)),
    queryAll(SVC.cad + '/' + LYR.road, Object.assign({ outFields: 'objectid' }, common)).catch(() => []),
    opts.numbers === false ? Promise.resolve([]) : queryAll(SVC.cad + '/' + LYR.address, Object.assign({ outFields: 'street_number,lotplan,unit_number' }, common)).catch(() => []),
    getContours(bbox, subj.wkid, plan.D, opts.contours || 'auto', log),
    opts.streets === false ? Promise.resolve([]) : queryAll(SVC.roads, Object.assign({ outFields: 'road_name,road_type,road_suffix,road_name_full' }, common, { geometry: envelope(bbox, subj.wkid, 25) })).catch(() => []),
    queryAll(SVC.cad + '/' + LYR.easement, Object.assign({ outFields: 'lot,plan,lotplan,statedarea' }, common)).catch(() => [])   // easement parcels (the purpose of each easement is on the title, not in the open data)
  ]);
  return { bbox, lots, roads, addrs, cont, streets, easements };
}

