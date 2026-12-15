// ==============================================================================================================
// engine/13-existing-services.js – Existing underground services from the councils' and utilities' open data (sewer, water, stormwater, power, comms, gas): the service list (UG), getServices, and labels.
// Each authority is only asked for sites in its own council areas (the lga field).
// ==============================================================================================================
/* ------------------------------------------------------- underground services */
// As-built / GIS-extract services published as open data by councils and water authorities (ArcGIS REST). Indicative only.
const GDA94_TO_2020 = [0.59, 1.39];   // approx. GDA94 -> GDA2020 shift (m) for Queensland, used where a service cannot reproject itself
const SV = {
  uu: 'https://services3.arcgis.com/ocUCNI2h4moKOpKX/arcgis/rest/services/',
  uw: 'https://services2.arcgis.com/tQg86iShPXJPWQWw/ArcGIS/rest/services/',
  bcc: 'https://services2.arcgis.com/dEKgZETqwmDAh1rP/ArcGIS/rest/services/',
  ex: 'https://services.arcgis.com/bfVzktoY0OhzQCDj/ArcGIS/rest/services/Network_Energex/FeatureServer/',
  mb: 'https://services-ap1.arcgis.com/152ojN3Ts9H3cdtl/arcgis/rest/services/DBYD_Underground_Assets/FeatureServer/',
  mbc: 'https://services-ap1.arcgis.com/152ojN3Ts9H3cdtl/arcgis/rest/services/CMB_Council_Assets/FeatureServer/',   // Moreton Bay council assets: stormwater with levels, street trees
  lcc: 'https://services5.arcgis.com/ZUCWDRj8F77Xo351/arcgis/rest/services/LCC_Stormwater_Infrastructure/FeatureServer/',
  rd: 'https://gis.redland.qld.gov.au/arcgis/rest/services/assets/a_asset_mapping/MapServer/',   // Redland City Council (Red-e-Map asset mapping)
  lww: 'https://services5.arcgis.com/ZUCWDRj8F77Xo351/arcgis/rest/services/Water%20Information/FeatureServer/',
  lws: 'https://services5.arcgis.com/ZUCWDRj8F77Xo351/arcgis/rest/services/Sewerage%20Information/FeatureServer/',
  tr: 'https://maps.tr.qld.gov.au/arcgis/rest/services/External/External_TRMaps/MapServer/',   // Toowoomba Regional Council (GDA2020 MGA56)
  scc: 'https://geopublic.scc.qld.gov.au/arcgis/rest/services/UtilitiesCommunication/Utilities_SCRC/MapServer/',   // Sunshine Coast Council: stormwater (water and sewer there are Unitywater's)
  gc: 'https://services-ap1.arcgis.com/lnVW0dLI3fvST2hd/ArcGIS/rest/services/'   // City of Gold Coast open data (Gold Coast Water): stormwater, sewer, water
};
const SCC_LIVE = "Status LIKE 'Active%'";
const GC_LIVE = "(GIS_USER_STATUS IS NULL OR (GIS_USER_STATUS NOT LIKE '%ABND%' AND GIS_USER_STATUS NOT LIKE '%OTSV%'))";   // not abandoned / out of service
const SCC_MAT = { Concrete: 'CONC', GalvSteel: 'GS', RCBC: 'RCBC' };
const sccLab = a => { const d = mmNum(a.PipeDiameter_mm); if (!d) return mmNum(a.BoxWidth_mm) ? mmNum(a.BoxWidth_mm) + 'w' : ''; const m = SCC_MAT[a.Material] || (a.Material && !/^unknown$/i.test(a.Material) ? a.Material : ''); return d + (m ? ' ' + m : ''); };
const sccPitMh = a => /manhole/i.test(a.InletType || '');
const sccPitName = a => sccPitMh(a) ? 'MH' : (!a.InletType || /^(unknown|not applicable)$/i.test(a.InletType) ? 'Pit' : String(a.InletType).replace(/\s*\([CLR]\)/, ''));
const gcPitMh = a => /manhole/i.test(a.DRAINAGE_PIT_USE || '');
const gcPitName = a => gcPitMh(a) ? 'MH' : (/gully/i.test(a.DRAINAGE_PIT_USE || '') ? 'Gully' : 'Pit');
const gcTitle = v => v ? String(v).toLowerCase().replace(/(^|[\s\/-])([a-z])/g, (m, p, c) => p + c.toUpperCase()) : '';
const TR_VAL = v => { const n = mmNum(v); return n && n < 8000 ? n : 0; };   // Toowoomba uses 8888 / 9999 for an unknown size
const TR_LAB = (a, df, mf) => { const d = TR_VAL(a[df]); if (!d) return ''; const m = a[mf] && !/^(unknown|n\/?a)$/i.test(String(a[mf])) ? String(a[mf]).replace(/[-\s].*/, '').toUpperCase() : ''; return d + (m ? ' ' + m : ''); };
const TR_SZ = a => { const d = TR_VAL(a.Diameter), L = TR_VAL(a.Length), W = TR_VAL(a.Width); if (d) return { r: d / 2000 }; if (L && W) return { l: L / 1000, w: W / 1000 }; return { l: 0.6, w: 0.6 }; };
const LW_LIVE = "(STATUS IS NULL OR STATUS NOT IN ('Removed','Retired'))";   // Logan Water: leave out removed and retired assets
const mmNum = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.]/g, '')); return n > 0 ? n : 0; };
const dLab = (a, f, mf, fix) => { const d = mmNum(a[f]); if (!d) return ''; let m = mf && a[mf] && String(a[mf]) !== 'UNKNOWN' ? String(a[mf]).replace(/-.*/, '') : ''; if (fix && fix[m]) m = fix[m]; return d + (m ? ' ' + m : ''); };
const RD_STORM_MAT = a => { const m = /Pipes? - ([A-Za-z]+) -/.exec(a.ASSET_NAME || ''); return m ? m[1].toUpperCase() : ''; };
const BCC_MAT = { PC: 'RCP' };
// extended information: invert levels (IL), surface levels (SL) and asset numbers, printed beside pipes and structures when 'Extended services info' is on
const lvl = v => { const n = parseFloat(v); return v == null || v === '' || !isFinite(n) || n === 0 || Math.abs(n) >= 999 ? null : n.toFixed(2); };   // 0, empty or 999 (placeholder) means "not recorded"
const ilLine = (us, ds, a, tag) => { const u = lvl(a[us]), d = lvl(a[ds]); return (d ? 'DS' + tag + ' ' + d : '') + (d && u ? '  ' : '') + (u ? 'US' + tag + ' ' + u : ''); };
const ptLines = (name, id, a, f) => { const sl = f.sl && lvl(a[f.sl]), il = f.il && lvl(a[f.il]), dp = f.dp && lvl(a[f.dp]); const l2 = [sl ? 'SL ' + sl : (f.sl ? 'SL ???' : ''), il ? 'IL ' + il : '', dp ? 'DEPTH ' + dp : ''].filter(Boolean).join('  '); return id || l2 ? [name + (id ? ' (' + id + ')' : ''), l2] : []; };
// label lines for a point asset. Manholes always carry a surface level (SL) in the detailed labels: the recorded one where the data has it,
// otherwise the cover level worked out from the invert level plus depth, otherwise the ground level interpolated from the contours (both marked ~)
// ---- the existing service under a ground point (for the popup on a slow hover): the nearest line or fitting within tol metres, of the kinds on show.
// Returns { cat, title, lines: [text], at: [x, y] (the spot on the service) } or null.
const SVC_ATT = /(dia|size|width|mat|install|constr|year|date|asset|status|owner|type|class|depth|invert|_il|level|length|grade|pressure|voltage|use|condition|lid|cover|surface|struct|pit|chamber|sump|grate|^rl|_rl)/i;
function svcAt(model, x, y, tol, on) {
  // a pit, manhole or other fitting under the pointer comes first: the pipes run into it, so they are always as close, but the fitting is what the pointer is on
  let best = null, bestPt = null;
  for (const cat of UG_ORDER) { if (on && !on[cat]) continue; const data = svcView(model, cat); if (!data) continue;
    for (const r of data.results) { const it = r.item;
      for (const ft of r.feats) { const g = ft.geometry; if (!g) continue;
        if (it.kind === 'point') { if (g.x == null) continue; const d = Math.hypot(g.x - x, g.y - y); if (d <= tol * 1.6 && (!bestPt || d < bestPt.d)) bestPt = { d, cat, it, ft, at: [g.x, g.y] }; continue; }
        for (const p of g.paths || []) for (let i = 1; i < p.length; i++) { const ax = p[i - 1][0], ay = p[i - 1][1], bx = p[i][0], by = p[i][1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
          const t = L2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)) : 0, qx = ax + t * dx, qy = ay + t * dy, d = Math.hypot(x - qx, y - qy);
          if (d <= tol && (!best || d < best.d)) best = { d, cat, it, ft, at: [qx, qy] }; } } } }
  if (bestPt) best = bestPt;
  if (!best) return null;
  const { cat, it, ft } = best, a = ft.attributes || {}, def = UG[cat], lines = [];
  if (it.kind === 'point') { const xs = ptXp(it, a, model, best.at[0], best.at[1]); if (xs.length) lines.push(...xs); }
  else { const pre = prefixOf(cat, cat === 'sewer' && it.dash && it.dash(a)), lt = it.lab ? it.lab(a) : ''; lines.push((pre + (lt ? ' ' + lt : '')).trim() || def.label); const x2 = it.x2 ? it.x2(a) : ''; if (x2) lines.push(x2); }
  const att = [];
  for (const k of Object.keys(a)) { let v = a[k]; if (v == null || v === '' || typeof v === 'object' || !SVC_ATT.test(k) || /shape|objectid|globalid/i.test(k)) continue;
    if (/date/i.test(k) && +v > 1e11) v = new Date(+v).getFullYear(); else if (typeof v === 'number' && !Number.isInteger(v)) v = +v.toFixed(3);
    const kk = k.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/^./, c => c.toUpperCase()); att.push(kk + ': ' + v); if (att.length >= (it.kind === 'point' ? 12 : 8)) break; }
  return { cat, title: def.label + (it.by ? ' – ' + it.by : ''), lines: lines.concat(att), at: best.at, color: def.color, geo: it.kind === 'point' ? { pt: best.at } : { paths: (ft.geometry && ft.geometry.paths) || [] } };
}
function ptXp(it, a, model, x, y) {
  let ls = it.xp ? it.xp(a).filter(Boolean) : [];
  if (it.sym !== 'mh') return ls;
  if (!ls.length) ls = ['MH'];
  if (ls.some(l => /\bSL -?\d/.test(l))) return ls;
  if (Object.keys(a || {}).some(k => /(surface|cover|lid|top).*(level|rl|elev)|^s_?l$|^(surf|cov|lid)_?rl$/i.test(k) && isFinite(parseFloat(a[k])))) return ls;   // (the authority gives the surface level: no estimate from the contours)
  const txt = ls.join(' '), il = /\bIL (-?\d+(?:\.\d+)?)/.exec(txt), dp = /DEPTH (\d+(?:\.\d+)?)/.exec(txt); let v = null;
  if (il && dp) v = +il[1] + +dp[1]; else { const z = model && x != null ? levelAt(model, x, y) : null; if (z != null) v = z; }
  if (v == null) return ls;
  const sl = 'SL ~' + v.toFixed(2);
  if (ls.length >= 2) ls[1] = sl + (ls[1].replace(/SL \?\?\?\s*/, '') ? '  ' + ls[1].replace(/SL \?\?\?\s*/, '') : ''); else ls.push(sl);
  return ls;
}
const mbPtName = a => { const d = String(a.LONG_DESCR || a.SHORT_DESCR || 'Structure').split(/\s+-\s+/)[0].trim(); return /^null/i.test(d) ? 'Outlet' : d; };   // BCC's 'PC' (precast concrete pipe) is shown as RCP
const prefixOf = (cat, pressure) => pressure ? 'SE(PUMP)' : ({ storm: 'SWD', sewer: 'SE', water: 'W', power: 'E', ohpower: 'E(OH)', comms: 'C', gas: 'G' })[cat] || '';
// true structure footprint in metres from a record's size fields (mm; values under 10 are taken as metres); fb = nominal fallback
const MH_UNK = { r: 0.45, unk: true };   // a sewer manhole whose size is not recorded: 900 mm diameter, drawn dashed
const sizeOf = (a, fb) => { const mm = v => { const n = mmNum(v); return n && n < 10 ? n * 1000 : n; }; const d = mm(a.DIAMETER), L = mm(a.LENGTH), W = mm(a.WIDTH);
  if (d) return { r: d / 2000 }; if (L && W) return { l: L / 1000, w: W / 1000 }; if (W) return { r: W / 2000 }; return fb; };
// offset a polyline sideways by d metres (positive = left of travel), mitred at the corners
function offsetLine(P, d) {
  const n = P.length, out = [], nrm = [];
  for (let i = 0; i < n - 1; i++) { const dx = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], L = Math.hypot(dx, dy) || 1; nrm.push([-dy / L, dx / L]); }
  for (let i = 0; i < n; i++) {
    const a = nrm[Math.max(0, i - 1)], b = nrm[Math.min(n - 2, i)];
    let mx = a[0] + b[0], my = a[1] + b[1]; const ml = Math.hypot(mx, my);
    if (ml < 1e-6) { out.push([P[i][0] + b[0] * d, P[i][1] + b[1] * d]); continue; }
    mx /= ml; my /= ml; const cs = Math.max(0.5, mx * b[0] + my * b[1]);   // miter length limited to 2x
    out.push([P[i][0] + mx * d / cs, P[i][1] + my * d / cs]);
  }
  return out;
}
// ---- Noosa Shire Council stormwater. Council publishes it as open data on data.gov.au: the pits through a web feature service, the pipes as a shapefile
// (15,000 pipes, read once per session and kept). Both are in GDA2020 MGA zone 56 and open to browsers, so no proxy is needed.
const NOOSA_WFS = 'https://data.gov.au/geoserver/noosa-stormwater/wfs';
const NOOSA_PIPE_ZIP = 'https://data.gov.au/data/dataset/6876de83-14ab-44d9-9594-85c34bf7c089/resource/07b049ac-c24c-4e73-8167-1faa79871a62/download/swpipe_polyline.assetno.zip';
async function zipEntries(u8) {   // minimal zip reader: { name: Uint8Array } (stored or deflated entries)
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let e = u8.length - 22; while (e > 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = {};
  for (let i = 0; i < n; i++) {
    const meth = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + el + cl;
    if (!/\.(shp|dbf)$/i.test(name)) continue;
    const lo = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), d = u8.subarray(lo, lo + csz);
    if (meth === 0) { out[name.toLowerCase()] = d; continue; }
    const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(d); w.close();
    out[name.toLowerCase()] = new Uint8Array(await new Response(ds.readable).arrayBuffer());
  }
  return out;
}
function readShapefile(shp, dbf) {   // polylines + attributes -> [{ attributes, geometry: { paths }, bb }]
  const sv = new DataView(shp.buffer, shp.byteOffset, shp.byteLength), dv = new DataView(dbf.buffer, dbf.byteOffset, dbf.byteLength), td = new TextDecoder('latin1');
  const nrec = dv.getUint32(4, true), hl = dv.getUint16(8, true), rl = dv.getUint16(10, true), fields = []; let q = 32, o = 1;
  for (; dbf[q] !== 0x0d; q += 32) { const nm = td.decode(dbf.subarray(q, q + 11)).replace(/\0.*/, ''), len = dbf[q + 16], type = String.fromCharCode(dbf[q + 11]); fields.push({ nm, len, type, o }); o += len; }
  const out = []; let p = 100, k = 0;
  while (p + 8 <= shp.length && k < nrec) {
    const cl = sv.getInt32(p + 4) * 2, c = p + 8; p += 8 + cl; const rec = hl + k * rl; k++;
    if (dbf[rec] === 0x2a || sv.getInt32(c, true) === 0) continue;
    const np = sv.getInt32(c + 36, true), npt = sv.getInt32(c + 40, true), parts = []; for (let i = 0; i < np; i++) parts.push(sv.getInt32(c + 44 + 4 * i, true));
    const pb = c + 44 + 4 * np, paths = [];
    for (let i = 0; i < np; i++) { const a = parts[i], b = i + 1 < np ? parts[i + 1] : npt, path = []; for (let j = a; j < b; j++) path.push([sv.getFloat64(pb + 16 * j, true), sv.getFloat64(pb + 16 * j + 8, true)]); paths.push(path); }
    const at = {}; for (const f of fields) { const t = td.decode(dbf.subarray(rec + f.o, rec + f.o + f.len)).trim(); at[f.nm] = f.type === 'N' || f.type === 'F' ? (t === '' ? null : +t) : t; }
    out.push({ attributes: at, geometry: { paths }, bb: [sv.getFloat64(c + 4, true), sv.getFloat64(c + 12, true), sv.getFloat64(c + 20, true), sv.getFloat64(c + 28, true)] });
  }
  return out;
}
let _noosaPipes = null;
async function loadNoosaPipes(b, wkid) {
  if (wkid !== 7856) return [];
  if (!_noosaPipes) _noosaPipes = (async () => {
    let r; try { r = await _fetch(NOOSA_PIPE_ZIP); logSrc(NOOSA_PIPE_ZIP, r.ok); } catch (e) { logSrc(NOOSA_PIPE_ZIP, false); throw new Error('Could not reach data.gov.au (' + (e.message || e) + ')'); }
    if (!r.ok) throw new Error('HTTP ' + r.status + ' from data.gov.au');
    const z = await zipEntries(new Uint8Array(await r.arrayBuffer())), shp = Object.keys(z).find(n => /\.shp$/.test(n)), dbf = Object.keys(z).find(n => /\.dbf$/.test(n));
    return readShapefile(z[shp], z[dbf]);
  })().catch(e => { _noosaPipes = null; throw e; });
  return (await _noosaPipes).filter(f => f.bb[2] >= b[0] && f.bb[0] <= b[2] && f.bb[3] >= b[1] && f.bb[1] <= b[3]);
}
async function loadNoosaPits(b, wkid) {
  if (wkid !== 7856) return [];
  const url = NOOSA_WFS + '?service=WFS&version=1.1.0&request=GetFeature&typeName=noosa-stormwater:ckan_6876de83_14ab_44d9_9594_85c34bf7c089&outputFormat=application/json&srsName=EPSG:7856&maxFeatures=5000&bbox=' + b.map(v => v.toFixed(1)).join(',') + ',EPSG:7856';
  let r; try { r = await _fetch(url); logSrc(NOOSA_WFS, r.ok); } catch (e) { logSrc(NOOSA_WFS, false); throw new Error('Could not reach data.gov.au (' + (e.message || e) + ')'); }
  if (!r.ok) throw new Error('HTTP ' + r.status + ' from data.gov.au');
  const j = await r.json();
  return (j.features || []).filter(f => f.geometry && f.geometry.type === 'Point').map(f => ({ attributes: f.properties || {}, geometry: { x: f.geometry.coordinates[0], y: f.geometry.coordinates[1] } }));
}
const noosaIsMh = a => /manhole/i.test(a.Type || '');
const noosaPitName = a => noosaIsMh(a) ? 'MH' : String(a.Type || 'Pit').replace(/^Stormwater\s+/i, '');
const UU_WFIT = { 12101: 'BEND', 12123: 'PIGGING POINT', 12102: 'END CAP', 12103: 'CROSS', 12104: 'JOINT', 12105: 'GIBAULT JOINT', 12106: 'TAPPING BAND', 12107: 'TAPPING', 12108: 'REDUCER', 12109: 'WYE', 12110: 'TEE', 12115: 'RESERVOIR INLET', 12125: 'RESERVOIR OUTLET', 12121: 'SCOUR OUTLET', 12126: 'CHEMICAL INJECTION POINT', 12124: 'SAMPLING STATION' };
const UU_WCV = { 12601: 'REFLUX VALVE', 12602: 'SCOUR VALVE', 12603: 'AIR VALVE', 12604: 'PRESSURE SUSTAINING VALVE', 12605: 'PRESSURE REDUCING VALVE', 12606: 'ALTITUDE VALVE', 12607: 'FLOW CONTROL VALVE' };
const UW_WFIT = { 303: 'TEE', 312: 'WYE', 307: 'CROSS', 302: 'END CAP', 308: 'REDUCER', 306: 'TAPPING DEVICE' };
const wFit = (name, dia) => name ? [name + (+dia > 0 ? '  ' + dia + ' mm' : '')] : [];
const UG = {
  storm: { label: 'Stormwater', color: '#1e8a3c', items: [
    { by: 'Brisbane City Council', lga: /BRISBANE/i, url: SV.bcc + 'Stormwater_Pipe_Existing/FeatureServer/0', kind: 'line', fields: 'DIAMETER,WIDTH,MATERIAL_ABB,PIPETYPE,USIL,DSIL,ASSETID', x2: a => ilLine('USIL', 'DSIL', a, 'IL'), where: "RETIRED IS NULL OR RETIRED<>'YES'", dia: a => mmNum(a.DIAMETER) || mmNum(a.WIDTH), lab: a => dLab(a, 'DIAMETER', 'MATERIAL_ABB', BCC_MAT) || (mmNum(a.WIDTH) ? mmNum(a.WIDTH) + 'w' : ''), dash: a => a.PIPETYPE === 'RISING MAIN' },
    { by: 'Brisbane City Council', lga: /BRISBANE/i, url: SV.bcc + 'Stormwater_Manhole_Existing/FeatureServer/0', kind: 'point', sym: 'mh', fields: 'DIAMETER,LENGTH,WIDTH,MANHOLETYPE,IL,DEPTH,ASSETID', xp: a => ptLines('MH', a.ASSETID, a, { il: 'IL', dp: 'DEPTH' }), where: "RETIRED IS NULL OR RETIRED<>'YES'", size: a => sizeOf(a, { r: 0.525 }) },
    { by: 'Brisbane City Council', lga: /BRISBANE/i, url: SV.bcc + 'Stormwater_Gully_Existing/FeatureServer/0', kind: 'point', sym: 'pit', fields: '*', where: "RETIRED IS NULL OR RETIRED<>'YES'", size: a => sizeOf(a, { l: 0.6, w: 0.6 }), xp: a => ptLines('Gully', a.ASSETID, a, { il: 'IL', dp: 'DEPTH' }) },
    { by: 'City of Moreton Bay', lga: /MORETON BAY/i, url: SV.mbc + '25', kind: 'line', fields: 'DIAMETER_MM,WIDTH_MM,PIPE_TYPE,US_INVERT_LEVEL_M,DS_INVERT_LEVEL_M,ASSETNUMBER', where: 'DIAMETER_MM>0 OR WIDTH_MM>0', dia: a => mmNum(a.DIAMETER_MM) || mmNum(a.WIDTH_MM), lab: a => mmNum(a.DIAMETER_MM) ? mmNum(a.DIAMETER_MM) + (a.PIPE_TYPE && a.PIPE_TYPE !== 'TBC' ? ' ' + a.PIPE_TYPE : '') : mmNum(a.WIDTH_MM) + 'w', x2: a => ilLine('US_INVERT_LEVEL_M', 'DS_INVERT_LEVEL_M', a, 'IL') },
    { by: 'City of Moreton Bay', lga: /MORETON BAY/i, url: SV.mbc + '25', kind: 'line', fields: 'DIAMETER_MM', where: '(DIAMETER_MM IS NULL OR DIAMETER_MM=0) AND (WIDTH_MM IS NULL OR WIDTH_MM=0)', dia: () => 0, thin: true, dash: () => true },
    { by: 'City of Moreton Bay', lga: /MORETON BAY/i, url: SV.mbc + '24', kind: 'point', symf: a => /manhole/i.test(a.SEARCH_PATH || a.LONG_DESCR || '') ? 'mh' : 'pit', fields: 'LONG_DESCR,SEARCH_PATH,ASSETNUMBER,CHAMBER_DIAMETER_MM,CHAMBER_LENGTH_MM,CHAMBER_WIDTH_MM,LENGTH_MM,WIDTH_MM,DIAMETER_MM,SURFACE_LEVEL_M,INVERT_LEVEL_M', where: "ASSET_STATUS='C'",
      size: a => sizeOf({ DIAMETER: a.CHAMBER_DIAMETER_MM || a.DIAMETER_MM, LENGTH: a.CHAMBER_LENGTH_MM || a.LENGTH_MM, WIDTH: a.CHAMBER_WIDTH_MM || a.WIDTH_MM }, /manhole/i.test(a.SEARCH_PATH || a.LONG_DESCR || '') ? { r: 0.525 } : { l: 0.9, w: 0.6 }),
      xp: a => ptLines(mbPtName(a), a.ASSETNUMBER, a, { sl: 'SURFACE_LEVEL_M', il: 'INVERT_LEVEL_M' }) },
    { by: 'Logan City Council', lga: /LOGAN/i, url: SV.lcc + '15', kind: 'line', sr: 'gda94', fields: 'Diameter_mm,Width_mm,Material,Culvert_Use,US_InvertLevel_m,DS_Invert_Level_m,Asset_ID', x2: a => ilLine('US_InvertLevel_m', 'DS_Invert_Level_m', a, 'IL'), dia: a => a.Diameter_mm || a.Width_mm || 0, lab: a => (a.Diameter_mm ? a.Diameter_mm + (a.Material ? ' ' + a.Material : '') : (a.Width_mm ? a.Width_mm + 'w' : '')) },
    { by: 'Logan City Council', lga: /LOGAN/i, url: SV.lcc + '12', kind: 'point', sym: 'pit', sr: 'gda94', fields: 'Usage,Asset_ID,Invert_Level_m,Surface_Level_m', xp: a => ptLines('Pit', a.Asset_ID, a, { sl: 'Surface_Level_m', il: 'Invert_Level_m' }) },
    { by: 'Redland City Council', lga: /REDLAND/i, url: SV.rd + '27', kind: 'line', sr: 'gda94', noPage: true, fields: 'ASSET_NAME,PIPE_DIAMETER,PIPE_WIDTH', dia: a => mmNum(a.PIPE_DIAMETER) || mmNum(a.PIPE_WIDTH), lab: a => { const d = mmNum(a.PIPE_DIAMETER); if (!d) return mmNum(a.PIPE_WIDTH) ? mmNum(a.PIPE_WIDTH) + 'w' : ''; const m = RD_STORM_MAT(a); return d + (m ? ' ' + m : ''); } },
    { by: 'Redland City Council', lga: /REDLAND/i, url: SV.rd + '25', kind: 'point', sym: 'pit', sr: 'gda94', noPage: true, fields: 'ASSET_DIAMETER,ASSET_WIDTH,ASSET_LENGTH', size: a => sizeOf({ DIAMETER: a.ASSET_DIAMETER, WIDTH: a.ASSET_WIDTH, LENGTH: a.ASSET_LENGTH }, { l: 0.6, w: 0.6 }) },
    { by: 'Redland City Council', lga: /REDLAND/i, url: SV.rd + '26', kind: 'point', sym: 'pit', sr: 'gda94', noPage: true, fields: 'ASSET_NAME' },
    { by: 'Redland City Council', lga: /REDLAND/i, url: SV.rd + '33', kind: 'line', sr: 'gda94', noPage: true, fields: 'ASSET_WIDTH', dia: () => 0, thin: true },
    { by: 'Toowoomba Regional Council', lga: /TOOWOOMBA/i, url: SV.tr + '36', kind: 'line', fields: 'NominalDiameter,Material,Height,Width', dia: a => TR_VAL(a.NominalDiameter) || TR_VAL(a.Width), lab: a => TR_LAB(a, 'NominalDiameter', 'Material') || (TR_VAL(a.Width) ? TR_VAL(a.Width) + 'w' : '') },
    { by: 'Toowoomba Regional Council', lga: /TOOWOOMBA/i, url: SV.tr + '33', kind: 'point', sym: 'pit', fields: 'Diameter,Length,Width', size: TR_SZ },
    { by: 'Toowoomba Regional Council', lga: /TOOWOOMBA/i, url: SV.tr + '34', kind: 'point', sym: 'pit', fields: 'OBJECTID' },
    { by: 'Toowoomba Regional Council', lga: /TOOWOOMBA/i, url: SV.tr + '35', kind: 'line', fields: 'PipeDiameter', dia: () => 0, thin: true },
    { by: 'Noosa Shire Council', lga: /NOOSA/i, load: loadNoosaPipes, kind: 'line', dia: a => mmNum(a.PipeDia) || mmNum(a.BoxWidth), lab: a => dLab(a, 'PipeDia', 'Material') || (mmNum(a.BoxWidth) ? mmNum(a.BoxWidth) + 'w' : ''), x2: a => ilLine('UsIL', 'DsIL', a, 'IL') },
    { by: 'Noosa Shire Council', lga: /NOOSA/i, load: loadNoosaPits, kind: 'point', symf: a => noosaIsMh(a) ? 'mh' : 'pit', size: a => sizeOf({ DIAMETER: a.Dia, LENGTH: a.Length, WIDTH: a.Width }, noosaIsMh(a) ? { r: 0.525 } : { l: 0.9, w: 0.6 }), xp: a => ptLines(noosaPitName(a), a.AssetNo, a, { sl: 'SL', il: 'IL', dp: 'Depth' }) },
    { by: 'Sunshine Coast Council', lga: /SUNSHINE COAST/i, url: SV.scc + '8', kind: 'line', fields: 'PipeDiameter_mm,BoxWidth_mm,Material,UsIL_m,DsIL_m', where: SCC_LIVE, dia: a => mmNum(a.PipeDiameter_mm) || mmNum(a.BoxWidth_mm), lab: sccLab, x2: a => ilLine('UsIL_m', 'DsIL_m', a, 'IL') },
    { by: 'Sunshine Coast Council', lga: /SUNSHINE COAST/i, url: SV.scc + '9', kind: 'line', fields: 'PipeDiameter_mm,BoxWidth_mm,Material,UsIL_m,DsIL_m', where: SCC_LIVE, dia: a => mmNum(a.PipeDiameter_mm) || mmNum(a.BoxWidth_mm), lab: sccLab, x2: a => ilLine('UsIL_m', 'DsIL_m', a, 'IL') },
    { by: 'Sunshine Coast Council', lga: /SUNSHINE COAST/i, url: SV.scc + '4', kind: 'point', symf: a => sccPitMh(a) ? 'mh' : 'pit', fields: 'central_asset_id,InletType,Diameter_mm,Length_mm,Width_mm,SL,IL,Depth_m', where: SCC_LIVE,
      size: a => sizeOf({ DIAMETER: a.Diameter_mm, LENGTH: a.Length_mm, WIDTH: a.Width_mm }, sccPitMh(a) ? { r: 0.525 } : { l: 0.9, w: 0.6 }), xp: a => ptLines(sccPitName(a), a.central_asset_id, a, { sl: 'SL', il: 'IL', dp: 'Depth_m' }) },
    { by: 'City of Gold Coast', lga: /GOLD COAST/i, url: SV.gc + 'Stormwater_Drainage_Pipe_View/FeatureServer/0', kind: 'line', fields: 'DIAMETER_MM,WIDTH_MM,CIRCULAR_PIPE_MATERIAL,UPSTREAM_INVERT_LEVEL,DOWNSTREAM_INVERT_LEVEL', where: GC_LIVE, dia: a => mmNum(a.DIAMETER_MM) || mmNum(a.WIDTH_MM), lab: a => dLab(a, 'DIAMETER_MM', 'CIRCULAR_PIPE_MATERIAL') || (mmNum(a.WIDTH_MM) ? mmNum(a.WIDTH_MM) + 'w' : ''), x2: a => ilLine('UPSTREAM_INVERT_LEVEL', 'DOWNSTREAM_INVERT_LEVEL', a, 'IL') },
    { by: 'City of Gold Coast', lga: /GOLD COAST/i, url: SV.gc + 'Stormwater_Drainage_Pit_view/FeatureServer/1', kind: 'point', symf: a => gcPitMh(a) ? 'mh' : 'pit', fields: 'DRAINAGE_PIT_USE,DIAMETER_MM,LENGTH_MM,WIDTH_MM,SURFACE_LEVEL_M,INVERT_LEVEL_M,DEPTH_M', where: GC_LIVE,
      size: a => sizeOf({ DIAMETER: a.DIAMETER_MM, LENGTH: a.LENGTH_MM, WIDTH: a.WIDTH_MM }, gcPitMh(a) ? { r: 0.525 } : { l: 0.9, w: 0.6 }), xp: a => ptLines(gcPitName(a), '', a, { sl: 'SURFACE_LEVEL_M', il: 'INVERT_LEVEL_M', dp: 'DEPTH_M' }) }
  ] },
  sewer: { label: 'Sewer', color: '#8b4a1c', items: [
    { by: 'Urban Utilities', lga: /BRISBANE|IPSWICH|LOCKYER|SCENIC RIM|SOMERSET/i, url: SV.uu + 'UU_Sewer_OpenData/FeatureServer/18', kind: 'line', fields: 'DIAMETER,MATERIAL,SUBTYPECD,USIL,DSIL,ASSETID', where: 'SUBTYPECD<>21205', dia: a => a.DIAMETER, lab: a => dLab(a, 'DIAMETER', 'MATERIAL'), x2: a => ilLine('USIL', 'DSIL', a, 'IL') },
    { by: 'Urban Utilities', lga: /BRISBANE|IPSWICH|LOCKYER|SCENIC RIM|SOMERSET/i, url: SV.uu + 'UU_Sewer_OpenData/FeatureServer/25', kind: 'line', fields: 'DIAMETER,MATERIAL', dia: a => a.DIAMETER, lab: a => dLab(a, 'DIAMETER', 'MATERIAL'), dash: () => true },
    { by: 'Urban Utilities', lga: /BRISBANE|IPSWICH|LOCKYER|SCENIC RIM|SOMERSET/i, url: SV.uu + 'UU_Sewer_OpenData/FeatureServer/30', kind: 'line', fields: 'DIAMETER', dia: () => 0, thin: true },
    { by: 'Urban Utilities', lga: /BRISBANE|IPSWICH|LOCKYER|SCENIC RIM|SOMERSET/i, url: SV.uu + 'UU_Sewer_OpenData/FeatureServer/20', kind: 'point', sym: 'mh', fields: 'MANHOLEUSE,ASSETID,IL,DEPTH', xp: a => ptLines('MH', a.ASSETID, a, { il: 'IL', dp: 'DEPTH' }) },
    { by: 'Unitywater', lga: /MORETON BAY|SUNSHINE COAST|NOOSA/i, url: SV.uw + 'UWPublicAccessSewerInfrastructureLayers/FeatureServer/11', kind: 'line', fields: 'NominalDiameter,Material,USIL,DSIL,MXASSETNUM', dia: a => a.NominalDiameter, lab: a => dLab(a, 'NominalDiameter', 'Material'), x2: a => ilLine('USIL', 'DSIL', a, 'IL') },
    { by: 'Unitywater', lga: /MORETON BAY|SUNSHINE COAST|NOOSA/i, url: SV.uw + 'UWPublicAccessSewerInfrastructureLayers/FeatureServer/12', kind: 'line', fields: 'InternalDiameter_mm,Material,USSL,DSSL', dia: a => a.InternalDiameter_mm, lab: a => dLab(a, 'InternalDiameter_mm', 'Material'), dash: () => true, x2: a => ilLine('USSL', 'DSSL', a, 'SL') },
    { by: 'Unitywater', lga: /MORETON BAY|SUNSHINE COAST|NOOSA/i, url: SV.uw + 'UWPublicAccessSewerInfrastructureLayers/FeatureServer/5', kind: 'point', sym: 'mh', fields: 'SubtypeCD,MXASSETNUM,IL,SL', xp: a => ptLines('MH', a.MXASSETNUM, a, { sl: 'SL', il: 'IL' }) },
    { by: 'Logan City Council', lga: /LOGAN/i, url: SV.lws + '1', kind: 'line', sr: 'gda94', fields: 'DIAMETER_mm,MATERIAL,USE_,US_INVERTLEVEL_m,DS_INVERTLEVEL_m,Asset_ID', where: "(USE_ IS NULL OR USE_<>'Stub') AND " + LW_LIVE, dia: a => a.DIAMETER_mm, lab: a => dLab(a, 'DIAMETER_mm', 'MATERIAL'), x2: a => ilLine('US_INVERTLEVEL_m', 'DS_INVERTLEVEL_m', a, 'IL') },
    { by: 'Logan City Council', lga: /LOGAN/i, url: SV.lws + '1', kind: 'line', sr: 'gda94', fields: 'DIAMETER_mm', where: "USE_='Stub' AND " + LW_LIVE, dia: () => 0, thin: true },
    { by: 'Logan City Council', lga: /LOGAN/i, url: SV.lws + '4', kind: 'line', sr: 'gda94', fields: 'DIAMETER_mm,MATERIAL', where: LW_LIVE, dia: a => a.DIAMETER_mm, lab: a => dLab(a, 'DIAMETER_mm', 'MATERIAL'), dash: () => true },
    { by: 'Logan City Council', lga: /LOGAN/i, url: SV.lws + '2', kind: 'point', sym: 'mh', sr: 'gda94', fields: 'USE_,Asset_ID,INVERTLEVEL_m', where: LW_LIVE, xp: a => ptLines('MH', a.Asset_ID, a, { il: 'INVERTLEVEL_m' }) },
    { by: 'Redland City Council', lga: /REDLAND/i, url: SV.rd + '16', kind: 'line', sr: 'gda94', noPage: true, fields: 'ASSET_DIAMETER,PIPE_MATERIAL', dia: a => a.ASSET_DIAMETER, lab: a => dLab(a, 'ASSET_DIAMETER', 'PIPE_MATERIAL') },
    { by: 'Redland City Council', lga: /REDLAND/i, url: SV.rd + '17', kind: 'line', sr: 'gda94', noPage: true, fields: 'DIAMETER,PIPE_MATERIAL', dia: a => a.DIAMETER, lab: a => dLab(a, 'DIAMETER', 'PIPE_MATERIAL'), dash: () => true },
    { by: 'Redland City Council', lga: /REDLAND/i, url: SV.rd + '15', kind: 'line', sr: 'gda94', noPage: true, fields: 'PIPE_MATERIAL', dia: () => 0, thin: true, dash: () => true },
    { by: 'Redland City Council', lga: /REDLAND/i, url: SV.rd + '13', kind: 'point', sym: 'mh', sr: 'gda94', noPage: true, fields: 'ASSET_DIAMETER', size: a => sizeOf({ DIAMETER: a.ASSET_DIAMETER }, MH_UNK) },
    { by: 'City of Gold Coast', lga: /GOLD COAST/i, url: SV.gc + 'Sewer_Pipe_Non_Pressure_view/FeatureServer/0', kind: 'line', fields: 'DIAMETER_MM,PIPE_NON_PRESSURE_MATERIAL,UPSTREAM_INVERT_LEVEL,DOWNSTREAM_INVERT_LEVEL', where: "(PIPE_NON_PRESSURE_USE IS NULL OR PIPE_NON_PRESSURE_USE<>'STUB') AND " + GC_LIVE, dia: a => a.DIAMETER_MM, lab: a => dLab(a, 'DIAMETER_MM', 'PIPE_NON_PRESSURE_MATERIAL'), x2: a => ilLine('UPSTREAM_INVERT_LEVEL', 'DOWNSTREAM_INVERT_LEVEL', a, 'IL') },
    { by: 'City of Gold Coast', lga: /GOLD COAST/i, url: SV.gc + 'Sewer_Pipe_Non_Pressure_view/FeatureServer/0', kind: 'line', fields: 'DIAMETER_MM', where: "PIPE_NON_PRESSURE_USE='STUB' AND " + GC_LIVE, dia: () => 0, thin: true },
    { by: 'City of Gold Coast', lga: /GOLD COAST/i, url: SV.gc + 'Sewer_Pipe_Pressure_view/FeatureServer/0', kind: 'line', fields: 'DIAMETER_MM,PIPE_PRESSURE_MATERIAL', where: GC_LIVE, dia: a => a.DIAMETER_MM, lab: a => dLab(a, 'DIAMETER_MM', 'PIPE_PRESSURE_MATERIAL'), dash: () => true },
    { by: 'City of Gold Coast', lga: /GOLD COAST/i, url: SV.gc + 'Sewer_House_Connection_view/FeatureServer/0', kind: 'line', fields: '*', dia: () => 0, thin: true, dash: () => true },
    { by: 'City of Gold Coast', lga: /GOLD COAST/i, url: SV.gc + 'Sewer_Maintenance_Hole_view/FeatureServer/0', kind: 'point', sym: 'mh', where: GC_LIVE, xp: a => ptLines('MH', a.MH_NUMBER, a, { sl: 'SURFACE_LEVEL_M' }) },
    { by: 'Toowoomba Regional Council', lga: /TOOWOOMBA/i, url: SV.tr + '43', kind: 'line', fields: 'NominalDiameter,Material', dia: a => TR_VAL(a.NominalDiameter), lab: a => TR_LAB(a, 'NominalDiameter', 'Material') },
    { by: 'Toowoomba Regional Council', lga: /TOOWOOMBA/i, url: SV.tr + '44', kind: 'line', fields: 'NominalDiameter,Material', dia: a => TR_VAL(a.NominalDiameter), lab: a => TR_LAB(a, 'NominalDiameter', 'Material'), dash: () => true },
    { by: 'Toowoomba Regional Council', lga: /TOOWOOMBA/i, url: SV.tr + '45', kind: 'line', fields: 'ServiceUse', dia: () => 0, thin: true },
    { by: 'Toowoomba Regional Council', lga: /TOOWOOMBA/i, url: SV.tr + '42', kind: 'point', sym: 'mh', fields: 'Diameter', size: a => sizeOf({ DIAMETER: TR_VAL(a.Diameter) }, MH_UNK) }
  ] },
  water: { label: 'Water', color: '#1f6fd1', items: [
    { by: 'Urban Utilities', lga: /BRISBANE|IPSWICH|LOCKYER|SCENIC RIM|SOMERSET/i, url: SV.uu + 'UU_Water_OpenData/FeatureServer/21', kind: 'line', fields: 'DIAMETER,MATERIAL,WATERTYPE', where: 'SUBTYPECD<>11104', dia: a => a.DIAMETER, lab: a => dLab(a, 'DIAMETER', 'MATERIAL') },
    { by: 'Urban Utilities', lga: /BRISBANE|IPSWICH|LOCKYER|SCENIC RIM|SOMERSET/i, url: SV.uu + 'UU_Water_OpenData/FeatureServer/28', kind: 'line', fields: 'DIAMETER,SUBTYPECD', dia: () => 0, thin: true, pc: a => a.SUBTYPECD != 11202 },   // property connections (model links are not)
    { by: 'Urban Utilities', lga: /BRISBANE|IPSWICH|LOCKYER|SCENIC RIM|SOMERSET/i, url: SV.uu + 'UU_Water_OpenData/FeatureServer/15', kind: 'point', sym: 'hyd', fields: 'HYDRANTTYPE' },
    { by: 'Urban Utilities', lga: /BRISBANE|IPSWICH|LOCKYER|SCENIC RIM|SOMERSET/i, url: SV.uu + 'UU_Water_OpenData/FeatureServer/33', kind: 'point', sym: 'valve', fields: 'DIAMETER' },
    { by: 'Unitywater', lga: /MORETON BAY|SUNSHINE COAST|NOOSA/i, url: SV.uw + 'UWPublicAccessWaterInfrastructureLayers/FeatureServer/10', kind: 'line', fields: 'NominalDiameter,Material', dia: a => a.NominalDiameter, lab: a => dLab(a, 'NominalDiameter', 'Material') },
    { by: 'Unitywater', lga: /MORETON BAY|SUNSHINE COAST|NOOSA/i, url: SV.uw + 'UWPublicAccessWaterInfrastructureLayers/FeatureServer/7', kind: 'point', sym: 'hyd', fields: 'SubtypeCD' },
    { by: 'Unitywater', lga: /MORETON BAY|SUNSHINE COAST|NOOSA/i, url: SV.uw + 'UWPublicAccessWaterInfrastructureLayers/FeatureServer/5', kind: 'point', sym: 'valve', fields: 'SubtypeCD' },
    { by: 'Logan City Council', lga: /LOGAN/i, url: SV.lww + '8', kind: 'line', sr: 'gda94', fields: 'DIAMETER_mm,MATERIAL,USE_', where: "(USE_ IS NULL OR USE_<>'Service') AND " + LW_LIVE, dia: a => a.DIAMETER_mm, lab: a => dLab(a, 'DIAMETER_mm', 'MATERIAL') },
    { by: 'Logan City Council', lga: /LOGAN/i, url: SV.lww + '8', kind: 'line', sr: 'gda94', fields: 'DIAMETER_mm', where: "USE_='Service' AND " + LW_LIVE, dia: () => 0, thin: true, pc: () => true },
    { by: 'Logan City Council', lga: /LOGAN/i, url: SV.lww + '3', kind: 'point', sym: 'hyd', sr: 'gda94', fields: 'USE_', where: LW_LIVE },
    { by: 'Logan City Council', lga: /LOGAN/i, url: SV.lww + '11', kind: 'point', sym: 'valve', sr: 'gda94', fields: 'USE_', where: LW_LIVE },
    { by: 'Redland City Council', lga: /REDLAND/i, url: SV.rd + '7', kind: 'line', sr: 'gda94', noPage: true, fields: 'ASSET_DIAMETER,PIPE_MATERIAL', dia: a => a.ASSET_DIAMETER, lab: a => dLab(a, 'ASSET_DIAMETER', 'PIPE_MATERIAL') },
    { by: 'Redland City Council', lga: /REDLAND/i, url: SV.rd + '5', kind: 'point', sym: 'hyd', sr: 'gda94', noPage: true, fields: 'ASSET_SUBTYPE' },
    { by: 'Redland City Council', lga: /REDLAND/i, url: SV.rd + '4', kind: 'point', sym: 'valve', sr: 'gda94', noPage: true, fields: 'VALVE_TYPE' },
    { by: 'City of Gold Coast', lga: /GOLD COAST/i, url: SV.gc + 'Water_Pipe_Potable_view/FeatureServer/0', kind: 'line', fields: 'DIAMETER_MM,WATER_PIPE_MATERIAL', where: GC_LIVE, dia: a => a.DIAMETER_MM, lab: a => dLab(a, 'DIAMETER_MM', 'WATER_PIPE_MATERIAL') },
    { by: 'City of Gold Coast', lga: /GOLD COAST/i, url: SV.gc + 'Water_Pipe_Recycled_view/FeatureServer/0', kind: 'line', fields: '*', where: GC_LIVE, dia: a => a.DIAMETER_MM, lab: a => { const d = dLab(a, 'DIAMETER_MM', 'WATER_PIPE_MATERIAL'); return d ? d + ' REC' : ''; }, dash: () => true },
    { by: 'City of Gold Coast', lga: /GOLD COAST/i, url: SV.gc + 'Water_Service_Connection_View/FeatureServer/0', kind: 'line', fields: '*', dia: () => 0, thin: true, pc: () => true },
    { by: 'City of Gold Coast', lga: /GOLD COAST/i, url: SV.gc + 'Water_Hydrant_view/FeatureServer/0', kind: 'point', sym: 'hyd', fields: 'HYDRANT_TYPE', where: GC_LIVE },
    { by: 'City of Gold Coast', lga: /GOLD COAST/i, url: SV.gc + 'Water_Valve_view/FeatureServer/0', kind: 'point', sym: 'valve', fields: '*', where: GC_LIVE, xp: a => wFit(a.WATER_VALVE_TYPE ? gcTitle(a.WATER_VALVE_TYPE) + ' Valve' : '', a.DIAMETER_MM) },
    { by: 'City of Gold Coast', lga: /GOLD COAST/i, url: SV.gc + 'Water_Fitting_view/FeatureServer/0', kind: 'point', sym: 'fit', fields: 'WATER_FITTING_TYPE,BODY_SIZE_MM', where: GC_LIVE, xp: a => wFit(gcTitle(a.WATER_FITTING_TYPE), a.BODY_SIZE_MM) },
    { by: 'Toowoomba Regional Council', lga: /TOOWOOMBA/i, url: SV.tr + '29', kind: 'line', fields: 'NominalDiameter,Material', dia: a => TR_VAL(a.NominalDiameter), lab: a => TR_LAB(a, 'NominalDiameter', 'Material') },
    { by: 'Toowoomba Regional Council', lga: /TOOWOOMBA/i, url: SV.tr + '30', kind: 'line', fields: 'NominalDiameter', dia: () => 0, thin: true, pc: () => true },
    { by: 'Toowoomba Regional Council', lga: /TOOWOOMBA/i, url: SV.tr + '28', kind: 'point', sym: 'hyd', fields: 'BranchDiameter' },
    { by: 'Toowoomba Regional Council', lga: /TOOWOOMBA/i, url: SV.tr + '26', kind: 'point', sym: 'valve', fields: 'ValveType' },
    // all the other fittings the authorities publish: control valves, devices, tees, bends, end caps, meters and so on
    { by: 'Urban Utilities', lga: /BRISBANE|IPSWICH|LOCKYER|SCENIC RIM|SOMERSET/i, url: SV.uu + 'UU_Water_OpenData/FeatureServer/1', kind: 'point', sym: 'valve', fields: 'SUBTYPECD,DIAMETER', xp: a => wFit(UU_WCV[a.SUBTYPECD], a.DIAMETER) },
    { by: 'Urban Utilities', lga: /BRISBANE|IPSWICH|LOCKYER|SCENIC RIM|SOMERSET/i, url: SV.uu + 'UU_Water_OpenData/FeatureServer/13', kind: 'point', sym: 'fit', fields: 'SUBTYPECD,DIAMETER' },
    { by: 'Urban Utilities', lga: /BRISBANE|IPSWICH|LOCKYER|SCENIC RIM|SOMERSET/i, url: SV.uu + 'UU_Water_OpenData/FeatureServer/14', kind: 'point', sym: 'fit', fields: 'SUBTYPECD,DIAMETER', xp: a => wFit(UU_WFIT[a.SUBTYPECD], a.DIAMETER) },
    { by: 'Unitywater', lga: /MORETON BAY|SUNSHINE COAST|NOOSA/i, url: SV.uw + 'UWPublicAccessWaterInfrastructureLayers/FeatureServer/3', kind: 'point', sym: 'fit', fields: 'Diameter' },
    { by: 'Unitywater', lga: /MORETON BAY|SUNSHINE COAST|NOOSA/i, url: SV.uw + 'UWPublicAccessWaterInfrastructureLayers/FeatureServer/4', kind: 'point', sym: 'valve', fields: 'SubtypeCD' },
    { by: 'Unitywater', lga: /MORETON BAY|SUNSHINE COAST|NOOSA/i, url: SV.uw + 'UWPublicAccessWaterInfrastructureLayers/FeatureServer/6', kind: 'point', sym: 'valve', fields: 'SubtypeCD' },
    { by: 'Unitywater', lga: /MORETON BAY|SUNSHINE COAST|NOOSA/i, url: SV.uw + 'UWPublicAccessWaterInfrastructureLayers/FeatureServer/8', kind: 'point', sym: 'fit', fields: 'SubtypeCD', xp: a => wFit(UW_WFIT[a.SubtypeCD]) },
    { by: 'Logan City Council', lga: /LOGAN/i, url: SV.lww + '2', kind: 'point', sym: 'fit', sr: 'gda94', fields: '*', where: LW_LIVE }
  ] },
  power: { label: 'Electricity (underground)', color: '#d11f1f', items: [
    { by: 'Energex', url: SV.ex + '13', kind: 'line', fields: 'VOLTAGE', dia: () => 0, lab: a => a.VOLTAGE || 'LV' },
    { by: 'Energex', url: SV.ex + '11', kind: 'line', fields: 'VOLTAGE', dia: () => 200, lab: a => a.VOLTAGE || '11kV' },
    { by: 'Energex', url: SV.ex + '9', kind: 'line', fields: 'VOLTAGE', dia: () => 300, lab: a => a.VOLTAGE || '33kV' },
    { by: 'Energex', url: SV.ex + '7', kind: 'line', fields: 'VOLTAGE', dia: () => 300, lab: a => a.VOLTAGE || '110kV' },
    { by: 'Energex', url: SV.ex + '5', kind: 'line', fields: 'VOLTAGE', dia: () => 300, lab: a => a.VOLTAGE || '132kV' },
    { by: 'Energex', url: SV.ex + '3', kind: 'point', sym: 'pillar', fields: 'SITE_REF' },
    { by: 'Energex', url: SV.ex + '1', kind: 'point', sym: 'sub', fields: 'TR_TYPE' }
  ] },
  ohpower: { label: 'Electricity (overhead)', color: '#d11f1f', items: [
    { by: 'Energex', url: SV.ex + '12', kind: 'line', fields: 'VOLTAGE', dia: () => 0, dash: () => true, lab: a => a.VOLTAGE || 'LV' },
    { by: 'Energex', url: SV.ex + '10', kind: 'line', fields: 'VOLTAGE', dia: () => 0, dash: () => true, lab: a => a.VOLTAGE || '11kV' },
    { by: 'Energex', url: SV.ex + '8', kind: 'line', fields: 'VOLTAGE', dia: () => 0, dash: () => true, lab: a => a.VOLTAGE || '33kV' },
    { by: 'Energex', url: SV.ex + '6', kind: 'line', fields: 'VOLTAGE', dia: () => 0, dash: () => true, lab: a => a.VOLTAGE || '110kV' },
    { by: 'Energex', url: SV.ex + '4', kind: 'line', fields: 'VOLTAGE', dia: () => 0, dash: () => true, lab: a => a.VOLTAGE || '132kV' },
    { by: 'Energex', url: SV.ex + '2', kind: 'point', sym: 'pole', fields: 'SITE_REF' }
  ] },
  comms: { label: 'Communications', color: '#e07b00', items: [
    { by: 'City of Moreton Bay', lga: /MORETON BAY/i, url: SV.mb + '1', kind: 'line', fields: 'SHORT_DESCR', dia: () => 0, lab: () => '' }
  ] },
  gas: { label: 'Gas', color: '#c9a400', items: [] }   // no open data: only what is drawn in (traced from a BYDA plan)
};
for (const it of UG.sewer.items) if (it.lab) { const l0 = it.lab; it.lab = a => String(l0(a) || '').replace(/\bEW\b/g, 'VC'); }   // earthenware (EW) is shown as vitrified clay (VC)
// sewer manholes are drawn at their real size: the size is read from whatever size field the layer has, and is taken as 900 mm diameter (drawn dashed) when it is not recorded
const mhRec = a => {
  const pick = re => { for (const key of Object.keys(a || {})) if (re.test(key) && !/PIPE|INLET|OUTLET|COVER|LID|STEP|SHAFT/i.test(key) && mmNum(a[key])) return a[key]; return null; };
  return { d: pick(/DIAM|^DIA(_|$)/i), l: pick(/LENGTH|^LEN(_|$)/i), w: pick(/WIDTH/i) };
};
const mhSize = a => { const m = mhRec(a); return sizeOf({ DIAMETER: m.d, LENGTH: m.l, WIDTH: m.w }, MH_UNK); };
// the manhole diameter (or size, for a rectangular chamber) goes into the detailed label when the data records it
const mhDiaLine = a => { const m = mhRec(a), mm = v => { const n = mmNum(v); return n && n < 10 ? n * 1000 : n; }, d = mm(m.d); if (d) return 'DIA ' + Math.round(d); const L = mm(m.l), W = mm(m.w); return L && W ? 'SIZE ' + Math.round(L) + ' x ' + Math.round(W) : ''; };
for (const cat of Object.keys(UG)) for (const it of UG[cat].items) if (it.kind === 'point' && it.xp && (it.sym === 'mh' || it.symf)) {
  const x0 = it.xp, symf = it.symf; it.xp = a => { const ls = x0(a); if (symf && symf(a) !== 'mh') return ls; const d = mhDiaLine(a); return d && ls.length ? [ls[0], d].concat(ls.slice(1)) : ls; };
}
for (const it of UG.sewer.items) if (it.kind === 'point' && it.sym === 'mh' && !it.size) { it.fields = '*'; it.size = mhSize; }
const UG_ORDER = ['storm', 'sewer', 'water', 'power', 'ohpower', 'comms', 'gas'];   // communications: council conduit where published; gas: no open data, so only what is drawn in

function shiftGeom(g, sh) {
  if (!g) return;
  if (g.x != null) { g.x += sh[0]; g.y += sh[1]; }
  for (const k of ['paths', 'rings']) if (g[k]) for (const r of g[k]) for (const p of r) { p[0] += sh[0]; p[1] += sh[1]; }
}

// one house number per lot of the subject site: the number that was searched for that lot (or the address point's own number)
function subjectNumbers(model) {
  const nums = model.subject.nums || {}, by = new Map(), mainLp = model.rec && model.rec.lotplan, want = String((model.rec && model.rec.number) || '').toUpperCase();
  for (const a of model.addrs || []) {
    const num = a.attributes.street_number, lp = a.attributes.lotplan; if (!num || !a.geometry || !model.subject.ids.has(lp)) continue;
    const wn = String(nums[lp] || (lp === mainLp ? want : '')).toUpperCase(), cur = by.get(lp), hit = !!wn && String(num).toUpperCase() === wn;
    if (!cur || (hit && !cur.hit)) by.set(lp, { x: a.geometry.x, y: a.geometry.y, text: wn || String(num), hit, main: lp === mainLp, lp });
  }
  const list = [...by.values()]; if (list.length && !list.some(v => v.main)) list[0].main = true;
  return list;
}
// lot on plan as it is written on a plan: 12RP123456 -> L12 RP123456
function lotPlanText(lp) { const t = String(lp || '').toUpperCase().replace(/\s+/g, ''), m = /^(\d+)([A-Z]{1,4}\d+)$/.exec(t) || /^([A-Z]{1,2})((?:RP|SP|CP|BUP|GTP|SL|AP|CG)\d+)$/.exec(t); return m ? m[1] + ' ' + m[2] : t; }   // (the lot number and plan, e.g. 1 RP100175)
function lotInterior(rings) {   // a point well inside a lot (its largest ring): the centroid if it is comfortably inside, otherwise the inside sample point furthest from the edges
  let R = null, A = 0; for (const r of rings || []) { const a = Math.abs(ringArea(r)); if (a > A) { A = a; R = r; } } if (!R || R.length < 4) return null;
  const inR = (x, y) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const dEdge = (x, y) => { let d = Infinity; for (let i = 0; i < R.length - 1; i++) { const a = R[i], b = R[i + 1], vx = b[0] - a[0], vy = b[1] - a[1], L2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / L2)); d = Math.min(d, Math.hypot(x - a[0] - t * vx, y - a[1] - t * vy)); } return d; };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of R) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  const c = ringCentroid(R); let best = inR(c[0], c[1]) ? [c[0], c[1], dEdge(c[0], c[1])] : null; if (best && best[2] > 0.25 * Math.min(x1 - x0, y1 - y0)) return [best[0], best[1]];
  for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const x = x0 + (x1 - x0) * i / 10, y = y0 + (y1 - y0) * j / 10; if (!inR(x, y)) continue; const d = dEdge(x, y); if (!best || d > best[2]) best = [x, y, d]; }
  return best ? [best[0], best[1]] : null;
}
// the label of each lot: its house number (one per lot; each lot of the site shows the number that was searched) and, with o.lotPlan, its lot on plan in smaller text under it
// (a lot with no house number gets its lot on plan alone, well inside the lot). A label dragged with Shift is moved by o.numOff[key] (ground metres; key: the lot on plan).
function lotLabels(model, o) {
  o = o || {}; const showN = o.numbers !== false, showL = !!o.lotPlan, off = o.numOff || {}, out = new Map(); if ((!showN && !showL) || !model || model.locality) return [];
  for (const a of model.addrs || []) { const num = a.attributes.street_number, lp = a.attributes.lotplan; if (!num || !a.geometry || model.subject.ids.has(lp)) continue; const key = lp || (a.geometry.x + ',' + a.geometry.y); if (!out.has(key)) out.set(key, { key, x: a.geometry.x, y: a.geometry.y, num: String(num), subj: false, main: false, lp: lp || '' }); }
  for (const v of subjectNumbers(model)) { const key = v.lp || ('S' + v.x + ',' + v.y); out.set(key, { key, x: v.x, y: v.y, num: v.text, subj: true, main: !!v.main, lp: v.lp || '' }); }
  if (showL) for (const l of model.lots || []) { const lp = l.attributes && l.attributes.lotplan; if (!lp || out.has(lp) || !l.geometry) continue; const pt = lotInterior(l.geometry.rings); if (pt) out.set(lp, { key: lp, x: pt[0], y: pt[1], num: '', subj: model.subject.ids.has(lp), main: false, lp }); }
  if (showL) { const ids = [...model.subject.ids].filter(lp => lp && !out.has(lp)); if (ids.length === 1 && model.subject.ids.size === 1) { const pt = lotInterior(model.subject.rings); if (pt) out.set(ids[0], { key: ids[0], x: pt[0], y: pt[1], num: '', subj: true, main: true, lp: ids[0] }); } }   // the site itself (one lot) when it has no house number
  const L = []; for (const v of out.values()) { const d = off[v.key], num = showN ? v.num : '', lpt = showL && v.lp ? lotPlanText(v.lp) : ''; if (!num && !lpt) continue; L.push(Object.assign({}, v, { x: v.x + (d ? +d[0] || 0 : 0), y: v.y + (d ? +d[1] || 0 : 0), num, lpt })); }
  return L;
}
const LOTNUM_FS = subj => (subj ? 7.2 : 6) * TS, LOTPLAN_FS = () => 3.8 * TS, LOTPLAN_GAP = () => 1.8 * TS;   // (the gap: between the house number and the lot on plan under it)   // house number and lot on plan text heights (sheet mm)
function ringCentroid(r) {
  // worked relative to the first vertex: Web Mercator coordinates are ~1e7 m, and the cross products would otherwise lose the precision the centroid needs
  const ox = r[0][0], oy = r[0][1];
  let a = 0, cx = 0, cy = 0; for (let i = 0; i < r.length - 1; i++) { const x0 = r[i][0] - ox, y0 = r[i][1] - oy, x1 = r[i + 1][0] - ox, y1 = r[i + 1][1] - oy, k = x0 * y1 - x1 * y0; a += k; cx += (x0 + x1) * k; cy += (y0 + y1) * k; }
  if (Math.abs(a) < 1e-9) { const p = ringPts([r]); return [p.reduce((s2, q) => s2 + q[0], 0) / p.length, p.reduce((s2, q) => s2 + q[1], 0) / p.length]; }
  return [ox + cx / (3 * a), oy + cy / (3 * a)];
}
// fetch one category of services for the plan window; each service is independent, so one failing doesn't spoil the rest
async function getServices(cat, model, opt) {   // opt: { bbox, filter }: a different window and/or only some of the layers (used for the hydrants around the site)
  opt = opt || {};
  const def = UG[cat], plan = model.plan, wkid = model.subject.wkid, bbox = opt.bbox || groundBBox(plan);
  const results = await Promise.all(def.items.filter(it => !opt.filter || opt.filter(it)).map(async item => {
    if (item.lga && model.subject.lga && !item.lga.test(String(model.subject.lga))) return { item, feats: [] };   // an authority that only covers its own council areas (a site with no council name tries them all)
    if (item.load) {   // sources that are not ArcGIS REST layers: a loader returns the features for the window (ground coordinates)
      try { const feats = await item.load([bbox[0] - 3, bbox[1] - 3, bbox[2] + 3, bbox[3] + 3], wkid); return { item, feats: feats.filter(f => f.geometry) }; } catch (e) { return { item, feats: [], error: e.message }; }
    }
    const gda94 = item.sr === 'gda94', sh = gda94 ? GDA94_TO_2020 : [0, 0], qw = gda94 ? wkid - 7800 + 28300 : wkid;
    try {
      const qp = { where: item.where || '1=1', geometryType: 'esriGeometryEnvelope', inSR: qw, spatialRel: 'esriSpatialRelIntersects', outFields: item.fields || '*', outSR: qw }, wb = [bbox[0] - sh[0], bbox[1] - sh[1], bbox[2] - sh[0], bbox[3] - sh[1]];
      const feats = item.noPage ? await queryTiled(item.url, qp, wb, qw, 3, 0) : await queryAll(item.url, Object.assign({ geometry: envelope(wb, qw, 3) }, qp), 4);
      if (gda94) for (const f of feats) shiftGeom(f.geometry, sh);
      return { item, feats: feats.filter(f => f.geometry) };
    } catch (e) { return { item, feats: [], error: e.message }; }
  }));
  const by = new Set(); let n = 0, err = 0;
  for (const r of results) { if (r.feats.length) { n += r.feats.length; by.add(r.item.by); } if (r.error) err++; }
  return { cat, results, count: n, by: [...by], failed: err, tried: results.length };
}

// ---- your own data sources: the layers of an ArcGIS REST service (a MapServer or FeatureServer pasted in), each given the kind of service it holds.
// They join the open data services of that kind – fetched for the same window, drawn and labelled the same way, and in the legend, the DXF and the PDF.
// list: [{ id, url, name, by, layers: [{ id, url, name, geom, cat, sym, gda94, noPage }] }] (layers with no kind are left out)
const CUSTOM_DIA = /^(nom(inal)?[_ ]?)?(pipe[_ ]?|main[_ ]?)?(dia(m|meter)?|size|nominal[_ ]?size)([_ ]?mm)?$/i, CUSTOM_MAT = /^(pipe[_ ]?)?mat(l|erial)?([_ ]?(abb|code|type|desc))?$/i;
const customKey = (a, re) => { for (const k in a || {}) if (re.test(k) && a[k] != null && String(a[k]).trim() !== '') return k; return null; };
const CUSTOM_SYM = { sewer: 'mh', water: 'valve', storm: 'pit', power: 'pit', ohpower: 'pole', comms: 'pit', gas: 'valve' };
function customItem(src, L) {
  const pt = /Point/.test(L.geom || ''), poly = /Polygon/.test(L.geom || ''), url = L.url;
  const dia = a => { const k = customKey(a, CUSTOM_DIA); return k ? mmNum(a[k]) : 0; };
  const it = { by: src.by || src.name || 'Your data source', custom: true, srcId: src.id, srcUrl: url, kind: pt ? 'point' : 'line' };
  if (pt) it.sym = L.sym || CUSTOM_SYM[L.cat] || 'pit';
  else { it.dia = dia; it.lab = a => { const d = dia(a), k = customKey(a, CUSTOM_MAT); return d ? Math.round(d) + (k ? ' ' + String(a[k]).trim().toUpperCase().slice(0, 8) : '') : ''; }; if (L.cat === 'ohpower') it.dash = () => true; }
  it.load = async (bb, wkid) => {   // the features in the window, in the site's MGA coordinates (a GDA94 layer is moved onto GDA2020 like the built-in ones)
    const sh = L.gda94 ? GDA94_TO_2020 : [0, 0], qw = L.gda94 ? wkid - 7800 + 28300 : wkid, wb = [bb[0] - sh[0], bb[1] - sh[1], bb[2] - sh[0], bb[3] - sh[1]];
    const qp = { where: L.where || '1=1', geometryType: 'esriGeometryEnvelope', inSR: qw, spatialRel: 'esriSpatialRelIntersects', outFields: '*', outSR: qw, returnGeometry: true };
    const feats = L.noPage ? await queryTiled(url, qp, wb, qw, 0, 0) : await queryAll(url, Object.assign({ geometry: envelope(wb, qw, 0) }, qp), 4);
    for (const f of feats) { if (!f.geometry) continue; if (L.gda94) shiftGeom(f.geometry, sh); if (poly && f.geometry.rings) { f.geometry = { paths: f.geometry.rings.map(r => r.slice()) }; } if (f.geometry.points && f.geometry.points.length) f.geometry = { x: f.geometry.points[0][0], y: f.geometry.points[0][1] }; }
    return feats;
  };
  return it;
}
function setCustomSources(list) {
  for (const c of Object.keys(UG)) UG[c].items = UG[c].items.filter(it => !it.custom);
  for (const src of list || []) for (const L of src.layers || []) if (L.cat && UG[L.cat] && L.url) UG[L.cat].items.push(customItem(src, L));
}
// what is at a pasted address: a service (its layers), a single layer, or a folder of services (its services, to pick from)
async function readArcRest(url) {
  url = String(url || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, ''); if (!/^https?:\/\/.+\/rest\/services/i.test(url)) throw new Error('that is not an ArcGIS REST address (it should have /rest/services/ in it, e.g. https://…/arcgis/rest/services/Water/MapServer)');
  const j = await getJSON(url, {}); if (j && j.error) throw new Error((j.error.message || 'the server said no') + (j.error.code ? ' (' + j.error.code + ')' : ''));
  const srOf = x => { const sr = (x && (x.spatialReference || (x.extent && x.extent.spatialReference))) || {}; return +(sr.latestWkid || sr.wkid) || 0; }, isG94 = w => (w >= 28348 && w <= 28358) || w === 4283;
  const lay = (base, x, svcSr) => { const w = srOf(x) || svcSr; return { id: x.id, url: base + '/' + x.id, name: x.name || 'Layer ' + x.id, geom: x.geometryType || '', gda94: isG94(w), noPage: !!(x.advancedQueryCapabilities && x.advancedQueryCapabilities.supportsPagination === false) }; };
  if (/\/(MapServer|FeatureServer)\/\d+$/i.test(url)) { const base = url.replace(/\/\d+$/, ''); return { kind: 'service', url: base, name: (j.name || '') , by: hostOf(url), layers: [lay(base, j, 0)] }; }
  if (/\/(MapServer|FeatureServer)$/i.test(url)) {
    const svcSr = srOf(j), list = (j.layers || []).filter(x => !(x.subLayerIds && x.subLayerIds.length)), out = [];
    let det = null; try { det = await getJSON(url + '/layers', {}); } catch (e) { /* the layer list from the service is enough */ }
    const dmap = new Map(((det && det.layers) || []).map(x => [x.id, x]));
    for (const x of list) { const d = dmap.get(x.id); out.push(lay(url, Object.assign({}, x, d || {}), svcSr)); }
    return { kind: 'service', url, name: j.documentInfo && j.documentInfo.Title || j.mapName || url.split('/').slice(-2, -1)[0] || '', by: hostOf(url), layers: out.filter(x => !x.geom || /Point|Polyline|Polygon|Multipoint/.test(x.geom)) };
  }
  const svcs = (j.services || []).filter(x => /MapServer|FeatureServer/.test(x.type)).map(x => ({ name: x.name, type: x.type, url: url.replace(/\/rest\/services.*$/i, '/rest/services') + '/' + x.name + '/' + x.type }));
  const folders = (j.folders || []).map(f => ({ name: f, url: url + '/' + f.split('/').pop() }));
  if (!svcs.length && !folders.length) throw new Error('nothing that can be drawn was found there');
  return { kind: 'folder', url, services: svcs, folders };
}
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return 'Your data source'; } };
// a first guess at the kind of service a layer holds, from its name (and the service's): the person checks and changes it
function guessSvcCat(name, svcName) {
  const t = (String(name || '') + ' ' + String(svcName || '')).toLowerCase(), n = String(name || '').toLowerCase();
  const by = s => /sewer|sewage|wastewater|waste water|sanitary|\bsm\b|rising main|pump station/.test(s) ? 'sewer' : /storm|drainage|\bdrain|gully|culvert|\bsw\b|headwall/.test(s) ? 'storm' : /\bgas\b/.test(s) ? 'gas'
    : /overhead|\bpole|\bohl?\b|aerial cable/.test(s) && /power|electric|energy|elec|line|pole|ohl/.test(s) ? 'ohpower' : /power|electric|energy|substation|transformer|\belec/.test(s) ? 'power' : /telstra|telecom|comms|communication|nbn|fibre|fiber|optic/.test(s) ? 'comms'
    : /water|hydrant|\bwm\b|valve|meter|reservoir/.test(s) ? 'water' : '';
  if (/parcel|cadast|\blots?\b|boundar|\bzon(e|ing)|contour|building|\broads?\b|suburb|locality|imagery|aerial|label|annotation|grid|index/.test(n)) return by(n);   // not a service: only if its own name says so
  return by(n) || by(t) || '';
}
function guessSvcSym(name, cat) {
  const n = String(name || '').toLowerCase();
  return /hydrant/.test(n) ? 'hyd' : /valve/.test(n) ? 'valve' : /meter/.test(n) ? 'meter' : /manhole|maintenance hole|access chamber|\bmh\b/.test(n) ? 'mh' : /pit|gully|inlet|field inlet/.test(n) ? 'pit'
    : /\bpole/.test(n) ? 'pole' : /pillar|cabinet|kiosk/.test(n) ? 'pillar' : /substation|transformer/.test(n) ? 'sub' : /\bcap\b|bung|end ?cap/.test(n) ? 'cap' : /inspection|\bio\b|connection point/.test(n) ? 'io' : CUSTOM_SYM[cat] || 'pit';
}

// ---- existing services drawn in by the person (traced from a survey plan or a DBYD overlay): drawings (shapes) carrying s.usvc. They join the GIS services of their kind,
// drawn the same way; a drawn line can replace the GIS line it runs along (and the GIS fittings beside it) – s.usvc.cut is how close (m) counts as along it
const SVC_LINE_T = [
  { k: 'water/main', cat: 'water', kind: 'main', label: 'Water main', dia: 100, mat: 'PVC' }, { k: 'water/conn', cat: 'water', kind: 'conn', label: 'Water service (property connection)', dia: 20, mat: 'PE' },
  { k: 'sewer/main', cat: 'sewer', kind: 'main', label: 'Sewer gravity main', dia: 150, mat: 'PVC' }, { k: 'sewer/rising', cat: 'sewer', kind: 'rising', label: 'Sewer rising main (pressure)', dia: 100, mat: 'PE' },
  { k: 'sewer/conn', cat: 'sewer', kind: 'conn', label: 'Sewer house connection', dia: 100, mat: 'PVC' }, { k: 'storm/main', cat: 'storm', kind: 'main', label: 'Stormwater pipe', dia: 375, mat: 'RCP' },
  { k: 'power/main', cat: 'power', kind: 'main', label: 'Power – underground cable', dia: 0, mat: '' }, { k: 'ohpower/main', cat: 'ohpower', kind: 'main', label: 'Power – overhead line', dia: 0, mat: '' },
  { k: 'comms/main', cat: 'comms', kind: 'main', label: 'Communications (telecoms / NBN conduit or cable)', dia: 0, mat: '' }, { k: 'comms/oh', cat: 'comms', kind: 'oh', label: 'Communications – overhead cable', dia: 0, mat: '' },
  { k: 'gas/main', cat: 'gas', kind: 'main', label: 'Gas main', dia: 50, mat: 'PE' }, { k: 'gas/conn', cat: 'gas', kind: 'conn', label: 'Gas service (property connection)', dia: 20, mat: 'PE' }];
const SVC_PT_T = [
  { k: 'water/valve', cat: 'water', sym: 'valve', label: 'Water valve' }, { k: 'water/hyd', cat: 'water', sym: 'hyd', label: 'Fire hydrant' }, { k: 'water/meter', cat: 'water', sym: 'meter', label: 'Water meter' },
  { k: 'water/cap', cat: 'water', sym: 'cap', label: 'Water end cap / bung' }, { k: 'sewer/mh', cat: 'sewer', sym: 'mh', label: 'Sewer manhole' }, { k: 'sewer/io', cat: 'sewer', sym: 'io', label: 'Sewer inspection opening / connection point' },
  { k: 'storm/pit', cat: 'storm', sym: 'pit', label: 'Stormwater pit' }, { k: 'storm/mh', cat: 'storm', sym: 'mh', label: 'Stormwater manhole' },
  { k: 'power/pillar', cat: 'power', sym: 'pillar', label: 'Power pillar' }, { k: 'power/pit', cat: 'power', sym: 'pit', label: 'Power pit' }, { k: 'power/sub', cat: 'power', sym: 'sub', label: 'Transformer / substation' }, { k: 'ohpower/pole', cat: 'ohpower', sym: 'pole', label: 'Power pole' },
  { k: 'comms/pit', cat: 'comms', sym: 'pit', label: 'Communications pit (Telstra / NBN)' }, { k: 'comms/pillar', cat: 'comms', sym: 'pillar', label: 'Communications pillar / cabinet' },
  { k: 'gas/valve', cat: 'gas', sym: 'valve', label: 'Gas valve' }, { k: 'gas/meter', cat: 'gas', sym: 'meter', label: 'Gas meter' }, { k: 'gas/cap', cat: 'gas', sym: 'cap', label: 'Gas end cap' }];
const DRAWN_BY = 'Drawn in (traced)', DRAWN_IT = {};
const drawnLine = (cat, kind) => DRAWN_IT['l' + cat + kind] || (DRAWN_IT['l' + cat + kind] = { by: DRAWN_BY, drawn: true, kind: 'line', thin: kind === 'conn', dia: a => +a.DIA || 0, dash: () => kind === 'rising' || kind === 'oh' || cat === 'ohpower', lab: a => kind === 'conn' ? '' : [(+a.DIA ? +a.DIA : ''), a.MAT || ''].join(' ').trim() + (a.NOTE ? ' ' + a.NOTE : ''), pc: () => kind === 'conn' });
const drawnPt = sym => DRAWN_IT['p' + sym] || (DRAWN_IT['p' + sym] = { by: DRAWN_BY, drawn: true, kind: 'point', sym, xp: a => [a.LABEL || '', a.NOTE || ''].filter(Boolean) });
function svcCutFeats(item, feats, cuts) {   // the GIS features less what the drawn lines replace: line sections running along a cut line (within its width, roughly parallel), and points beside it
  const near = (x, y, ang) => cuts.some(c => { for (let i = 1; i < c.P.length; i++) { const a = c.P[i - 1], b = c.P[i], vx = b[0] - a[0], vy = b[1] - a[1], L2 = vx * vx + vy * vy; if (!L2) continue; const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / L2));
    if (Math.hypot(x - a[0] - t * vx, y - a[1] - t * vy) > c.w) continue; if (ang == null) return true; let d = Math.abs(Math.atan2(vy, vx) - ang) % Math.PI; d = Math.min(d, Math.PI - d); if (d < 0.6) return true; } return false; });
  const out = [];
  for (const ft of feats) { const g = ft.geometry; if (!g) continue;
    if (item.kind === 'point') { if (!(g.x != null && near(g.x, g.y, null))) out.push(ft); continue; }
    if (item.thin) { out.push(ft); continue; }   // property connections across a replaced main stay
    const paths = []; let changed = false;
    for (const p of g.paths || []) { let run = []; const flush = () => { if (run.length >= 2) paths.push(run.filter((q, i) => q.v || i === 0 || i === run.length - 1 || run[i - 1].seg !== q.seg || run[i + 1].seg !== q.seg).map(q => [q.x, q.y])); run = []; };
      for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), n = Math.max(1, Math.ceil(L / 0.5));
        for (let j = i === 1 ? 0 : 1; j <= n; j++) { const t = j / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
          if (near(x, y, ang)) { changed = true; flush(); } else run.push({ x, y, seg: i, v: j === 0 || j === n }); } }
      flush(); }
    if (!changed) out.push(ft); else if (paths.length) out.push(Object.assign({}, ft, { geometry: Object.assign({}, g, { paths }) })); }
  return out;
}
// the services of one kind as drawn: the GIS features (less what drawn lines replace) and the drawn-in ones. model._usvc: the drawings with s.usvc (set by the page before each drawing)
function svcView(model, cat) {
  const raw = model.svc && model.svc[cat], U = (model._usvc || []).filter(s => s && s.usvc && s.usvc.cat === cat && s.pts && s.pts.length >= (s.type === 'circle' ? 1 : 2));
  if (!U.length) return raw;
  const key = JSON.stringify(U.map(s => [s.id, s.type, s.pts, s.usvc])), C = model._svcV || (model._svcV = {}), c0 = C[cat]; if (c0 && c0.raw === raw && c0.key === key) return c0.data;
  const cuts = U.filter(s => s.type !== 'circle' && +s.usvc.cut > 0).map(s => ({ P: s.pts, w: +s.usvc.cut }));
  const results = raw ? raw.results.map(r => cuts.length && !r.item.drawn ? { item: r.item, feats: svcCutFeats(r.item, r.feats, cuts), error: r.error } : r) : [], groups = new Map();
  for (const s of U) { const u = s.usvc, pt = s.type === 'circle', item = pt ? drawnPt(u.sym || 'io') : drawnLine(cat, u.kind || 'main'),
    ft = pt ? { attributes: { LABEL: u.label || '', NOTE: u.note || '' }, geometry: { x: s.pts[0][0], y: s.pts[0][1] } } : { attributes: { DIA: +u.dia || 0, MAT: u.mat || '', NOTE: u.note || '' }, geometry: { paths: [s.pts.map(q => q.slice())] } };
    if (!groups.has(item)) groups.set(item, []); groups.get(item).push(ft); }
  for (const [item, feats] of groups) results.push({ item, feats });
  const data = { cat, results, count: (raw ? raw.count : 0) + U.length, by: (raw ? raw.by : []).concat([DRAWN_BY]), failed: raw ? raw.failed : 0, tried: raw ? raw.tried : 0 };
  C[cat] = { raw, key, data }; return data;
}
// how much of a drawn line runs along a GIS line of the same kind (within w metres, roughly parallel), and how many GIS fittings sit beside it: to offer to replace them
function svcNear(model, cat, P, w) {
  const raw = model.svc && model.svc[cat]; if (!raw || !P || P.length < 2) return { len: 0, tot: 0, pts: 0 };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of P) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); } x0 -= w; y0 -= w; x1 += w; y1 += w;
  const segs = [], pts = []; for (const r of raw.results) { if (r.item.drawn) continue; for (const ft of r.feats) { const g = ft.geometry; if (!g) continue;
    if (r.item.kind === 'point') { if (g.x != null && g.x > x0 && g.x < x1 && g.y > y0 && g.y < y1) pts.push([g.x, g.y]); continue; } if (r.item.thin) continue;
    for (const p of g.paths || []) for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i]; if (Math.max(a[0], b[0]) < x0 || Math.min(a[0], b[0]) > x1 || Math.max(a[1], b[1]) < y0 || Math.min(a[1], b[1]) > y1) continue; segs.push([a, b]); } } }
  let len = 0, tot = 0;
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), n = Math.max(1, Math.ceil(L / 0.5)), st = L / n;
    for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; tot += st;
      if (segs.some(([c, d]) => { const vx = d[0] - c[0], vy = d[1] - c[1], L2 = vx * vx + vy * vy; if (!L2) return false; const u = Math.max(0, Math.min(1, ((x - c[0]) * vx + (y - c[1]) * vy) / L2)); if (Math.hypot(x - c[0] - u * vx, y - c[1] - u * vy) > w) return false; let dd = Math.abs(Math.atan2(vy, vx) - ang) % Math.PI; dd = Math.min(dd, Math.PI - dd); return dd < 0.6; })) len += st; } }
  const nP = pts.filter(q => { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], vx = b[0] - a[0], vy = b[1] - a[1], L2 = vx * vx + vy * vy || 1, u = Math.max(0, Math.min(1, ((q[0] - a[0]) * vx + (q[1] - a[1]) * vy) / L2)); if (Math.hypot(q[0] - a[0] - u * vx, q[1] - a[1] - u * vy) <= w) return true; } return false; }).length;
  return { len, tot, pts: nP };
}
const SVC_LAYER = { storm: 'EX-SERVICES-STORMWATER', sewer: 'EX-SERVICES-SEWER', water: 'EX-SERVICES-WATER', power: 'EX-SERVICES-POWER-UG', ohpower: 'EX-SERVICES-POWER-OH', comms: 'EX-SERVICES-COMMS', gas: 'EX-SERVICES-GAS' };
function ugSymbol(sym, x, y) {
  const f = v => f2(v);
  switch (sym) {
    case 'mh': { const r = 1; return { d: `M${f(x - r)} ${f(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`, fill: '#fff' }; }
    case 'pit': { const r = 0.8; return { d: `M${f(x - r)} ${f(y - r)}h${2 * r}v${2 * r}h${-2 * r}Z`, fill: '#fff' }; }
    case 'hyd': { const r = 1.7; return { d: `M${f(x)} ${f(y - r)}L${f(x + r)} ${f(y + r * 0.8)}L${f(x - r)} ${f(y + r * 0.8)}Z`, fill: 'self' }; }
    case 'valve': { const r = 0.9; return { d: `M${f(x - r)} ${f(y - r * 0.7)}L${f(x + r)} ${f(y + r * 0.7)}V${f(y - r * 0.7)}L${f(x - r)} ${f(y + r * 0.7)}Z`, fill: 'self' }; }
    case 'sub': { const r = 1.3; return { d: `M${f(x - r)} ${f(y - r)}h${2 * r}v${2 * r}h${-2 * r}Z`, fill: 'self' }; }
    case 'pillar': { const r = 0.7; return { d: `M${f(x - r)} ${f(y - r)}h${2 * r}v${2 * r}h${-2 * r}Z`, fill: 'self' }; }
    case 'meter': { const r = 0.75; return { d: `M${f(x - r)} ${f(y - r * 0.6)}h${2 * r}v${1.2 * r}h${-2 * r}Z`, fill: '#fff' }; }
    case 'cap': { const r = 0.9; return { d: `M${f(x - r * 0.35)} ${f(y - r)}h${0.7 * r}v${2 * r}h${-0.7 * r}Z`, fill: 'self' }; }
    case 'io': { const r = 0.65; return { d: `M${f(x - r)} ${f(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`, fill: '#fff' }; }
    case 'pole': { const r = 0.8; return { d: `M${f(x - r)} ${f(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`, fill: 'self' }; }
    default: { const r = 0.5; return { d: `M${f(x - r)} ${f(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`, fill: 'self' }; }
  }
}
// Where a point label (manhole, pit, fitting) goes. Everything is in one y-up frame (plan millimetres), angles anticlockwise in degrees. Each label is tried
// beside its symbol, level first, then on the other side and then turned, and the first position that does not run over a pipe, a pipe label or an
// earlier label is used (the least-clashing one if none is clear). jobs: [{ p:[x,y], r (symbol radius), w:[line widths] }]; segs: [x0,y0,x1,y1,halfwidth];
// boxes: label boxes already used ({x,y,a (rad),x0,x1,y0,y1} in their own frame; this adds to it). Returns [{ rot, xs, sc }]: rot = turn, xs = where the text starts along its own axis.
const PT_CANDS = [[0, 0], [0, 1], [90, 0], [90, 1], [45, 0], [45, 1], [-45, 0], [-45, 1], [60, 0], [60, 1], [-60, 0], [-60, 1], [30, 0], [30, 1], [-30, 0], [-30, 1], [-90, 0], [-90, 1]];
function placePtLabels(jobs, segs, boxes, TS, bounds) {
  const inBox = (b, x, y) => { const c = Math.cos(b.a), s = Math.sin(b.a), dx = x - b.x, dy = y - b.y, lx = dx * c + dy * s, ly = -dx * s + dy * c; return lx >= b.x0 && lx <= b.x1 && ly >= b.y0 && ly <= b.y1; };
  const dseg = (px, py, g) => { const vx = g[2] - g[0], vy = g[3] - g[1], L2 = vx * vx + vy * vy, t = L2 ? Math.max(0, Math.min(1, ((px - g[0]) * vx + (py - g[1]) * vy) / L2)) : 0; return Math.hypot(px - g[0] - t * vx, py - g[1] - t * vy); };
  const res = [];
  for (const j of jobs) {
    const n = j.w.length, W = Math.max(...j.w), off = Math.max(2.4 * TS, j.r + 1.2), y1 = 4.2 * TS, y0 = 1.3 * TS - (n - 1) * 4.1 * TS - TS, R = off + W + 12;
    const near = segs.filter(g => Math.min(g[0], g[2]) < j.p[0] + R && Math.max(g[0], g[2]) > j.p[0] - R && Math.min(g[1], g[3]) < j.p[1] + R && Math.max(g[1], g[3]) > j.p[1] - R);
    let best = null;
    for (const [rot, side] of PT_CANDS) {
      const a = rot * Math.PI / 180, xs = side ? -off - W : off, c = Math.cos(a), s = Math.sin(a), b = { x: j.p[0], y: j.p[1], a, x0: xs - 0.5, x1: xs + W + 0.5, y0, y1 };
      let sc = 0;
      for (let lx = b.x0; lx <= b.x1 + 0.01; lx += 1.2) for (let ly = y0; ly <= y1 + 0.01; ly += 1.2) {
        const px = j.p[0] + lx * c - ly * s, py = j.p[1] + lx * s + ly * c;
        if (near.some(g => dseg(px, py, g) < g[4] + 0.5)) sc++;
        if (boxes.some(o => inBox(o, px, py))) sc += 3;
        if (bounds && (px < bounds.x0 || px > bounds.x1 || py < bounds.y0 || py > bounds.y1)) sc += 5;
      }
      if (!best || sc < best.sc) best = { sc, rot, xs, b };
      if (sc === 0) break;
    }
    boxes.push(best.b); res.push(best);
  }
  return res;
}
const ugWidth = (dia, thin) => thin ? 0.3 : (dia >= 600 ? 1.4 : dia >= 300 ? 1.0 : dia >= 150 ? 0.76 : 0.56);

