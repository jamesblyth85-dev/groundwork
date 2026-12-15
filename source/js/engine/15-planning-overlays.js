// ==============================================================================================================
// engine/15-planning-overlays.js – Planning scheme overlays (flooding, coastal, waterways, vegetation, bushfire, landslide, acid sulfate soils, heritage): their sources, fetching and drawing; easements.
// ==============================================================================================================
// ---- planning scheme overlays from the councils' open data (and the state's regulated vegetation): a few themes, each switched on its own in the Planning overlays panel
const POVL_T = [
  { k: 'floodr', label: 'Flooding – river, creek and flood hazard', short: 'FLOOD', col: '#1f6fd1', aci: 5 },
  { k: 'floodo', label: 'Flooding – overland flow', short: 'OVERLAND FLOW', col: '#0aa0c8', aci: 4 },
  { k: 'coast', label: 'Coastal hazard – storm tide, erosion, sea level rise', short: 'COASTAL HAZARD', col: '#3949ab', aci: 170 },
  { k: 'water', label: 'Waterways, wetlands and riparian corridors', short: 'WATERWAY / WETLAND', col: '#00897b', aci: 130 },
  { k: 'veg', label: 'Vegetation and biodiversity (incl. koala habitat)', short: 'VEGETATION / BIODIVERSITY', col: '#2e7d32', aci: 3 },
  { k: 'fire', label: 'Bushfire hazard', short: 'BUSHFIRE', col: '#e65100', aci: 30 },
  { k: 'slide', label: 'Landslide and steep land', short: 'LANDSLIDE', col: '#8d6e63', aci: 32 },
  { k: 'acid', label: 'Acid sulfate soils', short: 'ACID SULFATE SOILS', col: '#8e24aa', aci: 6 },
  { k: 'herit', label: 'Heritage', short: 'HERITAGE', col: '#ad1457', aci: 240 }];
const POVL_SRC = (() => {
  const B = 'https://services2.arcgis.com/dEKgZETqwmDAh1rP/arcgis/rest/services/', G = 'https://services-ap1.arcgis.com/lnVW0dLI3fvST2hd/arcgis/rest/services/City_Plan_Version_13_Open_Data/FeatureServer/',
    M = 'https://services-ap1.arcgis.com/152ojN3Ts9H3cdtl/arcgis/rest/services/', S = 'https://services-ap1.arcgis.com/YQyt7djuXN7rQyg4/arcgis/rest/services/PlanningScheme_SunshineCoast_Overlays_SCC_OpenData/FeatureServer/',
    T = 'https://services3.arcgis.com/WmI4ABszUaKf2Vqq/arcgis/rest/services/External_Planning_Scheme_V29_Online/FeatureServer/', L = [];
  const add = (t, lga, by, urls, where) => { for (const u of urls) L.push({ t, lga, by, url: u, where }); };
  const bcc = /BRISBANE/i, gc = /GOLD COAST/i, mb = /MORETON BAY/i, sc = /SUNSHINE COAST/i, tw = /TOOWOOMBA/i;
  add('floodr', bcc, 'Brisbane City Council', [B + 'Flood_overlay_Brisbane_River_flood_planning_area/FeatureServer/0', B + 'Flood_overlay_Creek_waterway_flood_planning_area/FeatureServer/0']);
  add('floodo', bcc, 'Brisbane City Council', [B + 'Flood_overlay_Overland_flow/FeatureServer/0']);
  add('coast', bcc, 'Brisbane City Council', [B + 'Coastal_hazard_overlay_Storm_tide/FeatureServer/0', B + 'Coastal_hazard_overlay_coastal_erosion/FeatureServer/0', B + 'Coastal_hazard_overlay_Sea_level_rise/FeatureServer/0']);
  add('water', bcc, 'Brisbane City Council', [B + 'Waterway_corridors_overlay_Waterway_corridors/FeatureServer/0', B + 'Wetlands_overlay/FeatureServer/0']);
  add('veg', bcc, 'Brisbane City Council', [B + 'Biodiversity_areas_overlay_Biodiversity_areas/FeatureServer/0', B + 'Biodiversity_areas_overlay_Koala_habitat_areas/FeatureServer/0']);
  add('fire', bcc, 'Brisbane City Council', [B + 'Bushfire_overlay/FeatureServer/0']);
  add('slide', bcc, 'Brisbane City Council', [B + 'Landslide_overlay/FeatureServer/0']);
  add('acid', bcc, 'Brisbane City Council', [B + 'City_Plan_2014_PotentialAndActual_acid_sulfate_soils_overlay/FeatureServer/0']);
  add('herit', bcc, 'Brisbane City Council', [B + 'Heritage_overlay_State_heritage_area/FeatureServer/0', B + 'Hertiage_overlay_Local_heritage_area/FeatureServer/0']);
  add('floodr', gc, 'City of Gold Coast', ['https://services-ap1.arcgis.com/lnVW0dLI3fvST2hd/arcgis/rest/services/Flood_Risk_Overlay_2026/FeatureServer/0', G + '81']);
  add('water', gc, 'City of Gold Coast', [G + '66', G + '68', G + '69']);
  add('veg', gc, 'City of Gold Coast', [G + '48', G + '49', G + '50', G + '51', G + '55', G + '60']);
  add('fire', gc, 'City of Gold Coast', [G + '35']); add('slide', gc, 'City of Gold Coast', [G + '95']); add('herit', gc, 'City of Gold Coast', [G + '83']);
  add('floodr', mb, 'City of Moreton Bay', [M + 'OM_Flood_Hazard_WebMercator_OpenData/FeatureServer/0']);
  add('floodo', mb, 'City of Moreton Bay', [M + 'OM_Overland_Flow_Path_WebMercator_OpenData/FeatureServer/0']);
  add('coast', mb, 'City of Moreton Bay', [M + 'OM_Coastal_Hazard_Storm_Tide_WebMercator_OpenData/FeatureServer/0', M + 'MBRC_PlanningScheme_OM_CoastalHazardErosion/FeatureServer/0']);
  add('water', mb, 'City of Moreton Bay', [M + 'OM_Riparian_Wetland_Setbacks_WebMercator_OpenData/FeatureServer/0', M + 'MBRC_PlanningScheme_Riparian_Wetland_Setbacks_Overlay_Waterways/FeatureServer/0']);
  add('veg', mb, 'City of Moreton Bay', [M + 'OM_Environmental_Areas_WebMercator_OpenData/FeatureServer/0']);
  add('fire', mb, 'City of Moreton Bay', [M + 'MBRC_PlanningScheme_OM_BushfireHazard/FeatureServer/0']); add('slide', mb, 'City of Moreton Bay', [M + 'MBRC_PlanningScheme_LandslideHazardOverlay/FeatureServer/0']);
  add('acid', mb, 'City of Moreton Bay', [M + 'MBRC_PlanningScheme_OM_AcidSulfateSoils/FeatureServer/0']); add('herit', mb, 'City of Moreton Bay', [M + 'MBRC_PlanningScheme_HeritageAreas/FeatureServer/0']);
  add('floodr', sc, 'Sunshine Coast Council', [S + '46', 'https://services-ap1.arcgis.com/YQyt7djuXN7rQyg4/arcgis/rest/services/Flood_Hazard_Overlay_i_Flood_Risk_Area/FeatureServer/0']);
  add('coast', sc, 'Sunshine Coast Council', [S + '37']); add('water', sc, 'Sunshine Coast Council', [S + '24', S + '26', S + '28']); add('veg', sc, 'Sunshine Coast Council', [S + '30']);
  add('fire', sc, 'Sunshine Coast Council', [S + '32', S + '34']); add('slide', sc, 'Sunshine Coast Council', [S + '58', S + '59']); add('acid', sc, 'Sunshine Coast Council', [S + '0']); add('herit', sc, 'Sunshine Coast Council', [S + '54']);
  add('floodr', /LOGAN/i, 'Logan City Council', ['https://services5.arcgis.com/ZUCWDRj8F77Xo351/arcgis/rest/services/Flooding_and_Inundation_Area_WFL1/FeatureServer/1']);
  add('floodr', tw, 'Toowoomba Regional Council', [T + '158', T + '160']); add('water', tw, 'Toowoomba Regional Council', [T + '140']); add('veg', tw, 'Toowoomba Regional Council', [T + '142', T + '143']);
  add('fire', tw, 'Toowoomba Regional Council', [T + '145']); add('slide', tw, 'Toowoomba Regional Council', [T + '155']); add('herit', tw, 'Toowoomba Regional Council', [T + '152']);
  add('floodr', /ROCKHAMPTON/i, 'Rockhampton Regional Council', ['https://services-ap1.arcgis.com/hx2J5p82likyGt5G/arcgis/rest/services/Fitzroy_River_Flood_Hazard_Minus_NRFMA/FeatureServer/0']);
  add('veg', null, 'Queensland Government (regulated vegetation management map)', ['https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Biota/VegetationManagement/MapServer/109'], "rvm_cat <> 'X'");   // category X (not regulated) left out
  return L;
})();
const POVL_FIELDS = ['OVL2_DESC', 'RISK', 'LABEL', 'DESCRIPTION', 'Description', 'DESCRIPT', 'TRPS_Flood', 'Flood_Risk', 'CATEGORY', 'Category', 'CLASS', 'Class', 'RVM_CAT', 'rvm_cat', 'TYPE', 'Type', 'NAME', 'Name', 'OVL_NAME', 'Sub_OVL'];
const povlLabel = (a, lay) => { const keys = Object.keys(a || {}); for (const f of POVL_FIELDS) { const k = keys.find(q => q.toLowerCase() === f.toLowerCase()); const v = k != null ? a[k] : null; if (v != null && typeof v !== 'object' && String(v).trim() && !/^\d+$/.test(String(v).trim())) { const t = String(v).trim(); return f.toLowerCase() === 'rvm_cat' ? 'Regulated vegetation category ' + t : t; } } return lay || 'Overlay area'; };
async function getPlanOverlay(theme, model) {
  const subj = model.subject, lga = String(subj.lga || ''), srcs = POVL_SRC.filter(x => x.t === theme && (!x.lga || x.lga.test(lga))), b = groundBBox(model.plan), wkid = subj.wkid, tol = Math.max(0.05, model.plan.D / 1000 * 0.15);
  const results = await Promise.all(srcs.map(async src => {
    try { let lay = '', rc = null; try { const meta = await getJSON(src.url, {}); lay = meta && meta.name || ''; rc = povlRenderer(meta); } catch (e) { /* the name is only for the legend, the colours only for the look */ }
      const feats = await queryAll(src.url, { where: src.where || '1=1', geometry: envelope(b, wkid, 20), geometryType: 'esriGeometryEnvelope', inSR: wkid, spatialRel: 'esriSpatialRelIntersects', outFields: '*', outSR: wkid, returnGeometry: true, maxAllowableOffset: tol, geometryPrecision: 2 }, 3);
      return { src, lay, rc, feats: feats.filter(f => f.geometry) }; } catch (e) { return { src, feats: [], error: e.message || String(e) }; } }));
  return { theme, results, count: results.reduce((a, r) => a + r.feats.length, 0), by: [...new Set(results.filter(r => r.feats.length).map(r => r.src.by))], tried: srcs.length, failed: results.filter(r => r.error).length };
}
// which overlay areas the site is in (sampled at points inside the lot): [{ theme, label }]
function povlOnSite(model, data, off) {   // off: a Set of 'theme|label' keys switched off (left out)
  const rings = subjOut(model).outer || model.subject.rings; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const r of rings) for (const p of r) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  const inR = (R, x, y) => { let c = false; for (const r of R) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], q = r[j]; if ((a[1] > y) !== (q[1] > y) && x < (q[0] - a[0]) * (y - a[1]) / (q[1] - a[1]) + a[0]) c = !c; } return c; };
  const pts = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const x = x0 + (i + 0.5) / 9 * (x1 - x0), y = y0 + (j + 0.5) / 9 * (y1 - y0); if (inR(rings, x, y)) pts.push([x, y]); }
  const out = [], seen = new Set();
  for (const r of (data && data.results) || []) for (const ft of r.feats) { const R = ft.geometry.rings; if (!R) continue; const lb = povlLabel(ft.attributes, r.lay); if (seen.has(lb) || (off && off.has(data.theme + '|' + lb))) continue; if (pts.some(p => inR(R, p[0], p[1]))) { seen.add(lb); out.push(lb); } }
  return out;
}
// the overlays on the plan: every overlay area (a theme and its category, e.g. FLOOD – FLOOD PLANNING AREA 2) in the council's own colours where its map service gives them (the colours of
// its planning scheme mapping: Brisbane's flood planning areas in blues, darkest for area 1, and so on), otherwise a colour of its own worked out from its name – the same every time.
// An area can be switched off on its own (o.povlOff: 'theme|label' keys)
const POVL_PAL = ['#0050ff', '#e6002e', '#00a33a', '#ff8a00', '#8a2be2', '#00b7d0', '#e000c8', '#8b5a2b', '#b8a300', '#00007a', '#ff5fa2', '#006b5f', '#ff4500', '#5a6b7a', '#7a0000', '#4bd000'];
// a layer's drawing colours from its service description: { f: the field the colours go by, v: { value or label (lower case): colour }, all: one colour for everything }
function povlRenderer(meta) {
  const R = meta && meta.drawingInfo && meta.drawingInfo.renderer; if (!R) return null;
  const hex = sy => { const c = sy && Array.isArray(sy.color) ? sy.color : null; if (!c || c.length < 3) return null; return '#' + c.slice(0, 3).map(v => Math.max(0, Math.min(255, Math.round(+v || 0))).toString(16).padStart(2, '0')).join(''); };
  if (R.type === 'uniqueValue') { const v = {}; for (const u of R.uniqueValueInfos || []) { const c = hex(u.symbol); if (!c) continue; if (u.value != null) v[String(u.value).trim().toLowerCase()] = c; if (u.label) v[String(u.label).trim().toLowerCase()] = v[String(u.label).trim().toLowerCase()] || c; }
    const all = hex(R.defaultSymbol); return Object.keys(v).length || all ? { f: R.field1 || null, v, all } : null; }
  if (R.type === 'simple') { const all = hex(R.symbol); return all ? { f: null, v: {}, all } : null; }
  return null;
}
function povlCol(model, k, lb) {
  const d = model && model.povl && model.povl[k], key = k + '|' + lb;
  if (d) { let C = d._col; if (!(C instanceof Map)) { C = new Map(); Object.defineProperty(d, '_col', { value: C, writable: true, configurable: true, enumerable: false });
      for (const r of d.results || []) { const rc = r.rc; if (!rc) continue;
        for (const ft of r.feats || []) { const l = povlLabel(ft.attributes, r.lay), kk = k + '|' + l; if (C.has(kk)) continue; const a = ft.attributes || {};
          let fv = null; if (rc.f) { const fk = Object.keys(a).find(q => q.toLowerCase() === String(rc.f).toLowerCase()); if (fk != null && a[fk] != null) fv = String(a[fk]).trim().toLowerCase(); }
          const c = (fv != null && rc.v[fv]) || rc.v[l.trim().toLowerCase()] || rc.all; if (c) C.set(kk, c); } } }
    if (C.has(key)) return C.get(key); }
  let h = 2166136261; for (const ch of key) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return POVL_PAL[h % POVL_PAL.length];   // (no colours from the council: one from the area's name, so it is the same each time)
}
function povlAreas(model, k) {   // a theme's areas near the site: [{ label, n (polygons), key, col }] in the order they came
  const d = model && model.povl && model.povl[k], out = new Map(); if (!d) return [];
  for (const r of d.results || []) for (const ft of r.feats) { const lb = povlLabel(ft.attributes, r.lay); if (!out.has(lb)) out.set(lb, { label: lb, n: 0, key: k + '|' + lb, col: povlCol(model, k, lb) }); out.get(lb).n++; }
  return [...out.values()];
}
// a ring (sheet coordinates) cut down to a rectangle (Sutherland–Hodgman): areas that run on far past the map are drawn only over the map
function clipRingRect(P, r) {
  let pts = P;
  for (const [ax, lim, keepBelow] of [[0, r.x0, false], [0, r.x1, true], [1, r.y0, false], [1, r.y1, true]]) {
    const inside = q => keepBelow ? q[ax] <= lim : q[ax] >= lim, out = [];
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) { const t = (lim - a[ax]) / (b[ax] - a[ax]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
    pts = out; if (pts.length < 3) return [];
  }
  return pts;
}
// flood study results (the Flood studies panel): drawn by a hook that the flood block registers – it gives { svg, leg } for a model that has model.flood
let floodHook = null; const setFloodHook = h => { floodHook = typeof h === 'function' ? h : null; };
// development applications (the Development applications panel): numbered markers, drawn by a hook that the block registers – it gives { svg }
let daHook = null; const setDaHook = h => { daHook = typeof h === 'function' ? h : null; };
function povlSvg(model, o, tf, M) {
  const on = o.povl || {}, data = model.povl || {}, off = new Set(o.povlOff || []), g = [], leg = [], FO = 0.28;
  const vis = M ? { x0: M.x - 10, y0: M.y - 10, x1: M.x + M.w + 10, y1: M.y + M.h + 10 } : null;   // (only what is on, or just around, the map is drawn: an overlay area can run on for kilometres)
  const ringD = rg => { let P = rg.map(q => tf(q[0], q[1])); if (vis) P = clipRingRect(P, vis); return P.length < 3 ? '' : P.map((t, j) => (j ? 'L' : 'M') + f2(t[0]) + ' ' + f2(t[1])).join('') + 'Z'; };
  const lineD = pth => { const P = pth.map(q => tf(q[0], q[1])); return (vis ? clipLine(P, vis) : [P]).map(pc => pc.map((t, j) => (j ? 'L' : 'M') + f2(t[0]) + ' ' + f2(t[1])).join('')).join(''); };
  // whether any of it can be seen in the plan window itself (not just in the margin round it): only those go in the legend
  const win = M ? { x0: M.x, y0: M.y, x1: M.x + M.w, y1: M.y + M.h } : null, area = P => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };
  const ringSeen = rg => { if (!win) return true; const P = clipRingRect(rg.map(q => tf(q[0], q[1])), win); return P.length >= 3 && area(P) > 0.5; };
  const lineSeen = pth => { if (!win) return true; for (const pc of clipLine(pth.map(q => tf(q[0], q[1])), win)) { let L = 0; for (let i = 1; i < pc.length; i++) L += Math.hypot(pc[i][0] - pc[i - 1][0], pc[i][1] - pc[i - 1][1]); if (L > 1) return true; } return false; };
  for (const T of POVL_T) { if (!on[T.k] || !data[T.k]) continue; const cls = new Map();
    for (const r of data[T.k].results) for (const ft of r.feats) { const lb = povlLabel(ft.attributes, r.lay); if (!cls.has(lb)) cls.set(lb, []); cls.get(lb).push(ft.geometry); }
    for (const [lb, gs] of cls) { const col = povlCol(model, T.k, lb); if (off.has(T.k + '|' + lb)) continue; let d = '', dl = '', seen = false;
      for (const gm of gs) { for (const rg of gm.rings || []) { const dd = ringD(rg); d += dd; if (dd && !seen && ringSeen(rg)) seen = true; } for (const pth of gm.paths || []) { const dd = lineD(pth); dl += dd; if (dd && !seen && lineSeen(pth)) seen = true; } }
      const ov = esc(T.label + ': ' + lb);   // (what it is: shown when the pointer rests on it)
      if (d) g.push(`<path d="${d}" fill="${col}" fill-opacity="${FO}" fill-rule="evenodd" stroke="${col}" stroke-width="0.35" data-ov="${ov}" data-ovc="${col}"/>`); if (dl) g.push(`<path d="${dl}" fill="none" stroke="${col}" stroke-width="0.6" data-ov="${ov}" data-ovc="${col}"/>`);
      if (seen && leg.length < 24) leg.push({ t: T.short + ' – ' + String(lb).toUpperCase(), col, fo: FO }); } }
  return { svg: g.length ? `<g data-layer="EX-PLANNING-OVERLAYS">${g.join('')}</g>` : '', leg };
}
// Easements: the easement parcels from the cadastre, each labelled EMT at a spot on the strip
const EASE_COL = '#000';
const EASE_FILL = '#ffe866';   // Groundwork's easements: light yellow, see-through (the EMT label only from 1:500 in)
function easeList(model, inside, hl) {   // hl: half the length of the shortest label in ground metres, so the whole label stays inside the window   // inside(x, y): is a ground point where a label may go (inside the visible window)
  const out = [], seen = new Set();
  for (const ft of model.easements || []) {
    const a = ft.attributes || {}, rings = (ft.geometry && ft.geometry.rings) || []; if (!rings.length) continue;
    const key = (a.lotplan || '') + '|' + (rings[0][0] || []).join(','); if (seen.has(key)) continue; seen.add(key);
    let big = rings[0], ba = ringArea(big); for (const r of rings) { const ar = ringArea(r); if (ar > ba) { ba = ar; big = r; } }
    const P = big.slice(); if (P.length > 1 && P[0][0] === P[P.length - 1][0] && P[0][1] === P[P.length - 1][1]) P.pop(); if (P.length < 3) continue;
    // smallest bounding rectangle: its long side is the direction of the strip
    let best = null;
    for (let i = 0; i < P.length; i++) {
      const j = (i + 1) % P.length, dx = P[j][0] - P[i][0], dy = P[j][1] - P[i][1], L = Math.hypot(dx, dy); if (L < 1e-6) continue;
      const ux = dx / L, uy = dy / L; let u0 = 1e18, u1 = -1e18, v0 = 1e18, v1 = -1e18;
      for (const q of P) { const u = q[0] * ux + q[1] * uy, v = -q[0] * uy + q[1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const ar = (u1 - u0) * (v1 - v0); if (!best || ar < best.ar) best = { ar, ux, uy, u0, u1, v0, v1 };
    }
    if (!best) continue;
    const { ux, uy, u0, u1, v0, v1 } = best, um = (u0 + u1) / 2, vm = (v0 + v1) / 2, uLong = (u1 - u0) >= (v1 - v0);
    const ax = uLong ? ux : -uy, ay = uLong ? uy : ux, len = uLong ? u1 - u0 : v1 - v0, wid = uLong ? v1 - v0 : u1 - u0;   // direction of the strip, its length and width
    // label point: the middle of the strip if that is on the easement, otherwise the nearest spot along it that is
    let pos = null;
    for (const f of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9]) {
      const uc = uLong ? u0 + (u1 - u0) * f : um, vc = uLong ? vm : v0 + (v1 - v0) * f, px = uc * ux - vc * uy, py = uc * uy + vc * ux;
      if (ringsContain([big], px, py) && (!inside || (inside(px, py) && inside(px + ax * (hl || 0), py + ay * (hl || 0)) && inside(px - ax * (hl || 0), py - ay * (hl || 0))))) { pos = [px, py]; break; }
    }
    if (!pos) continue;
    const lot = String(a.lot || '').toUpperCase(), plan = String(a.plan || '').toUpperCase();
    let room = len / 2; if (inside) { room = 0; for (let t = 0.5; t <= len / 2; t += 0.5) { if (!inside(pos[0] + ax * t, pos[1] + ay * t) || !inside(pos[0] - ax * t, pos[1] - ay * t)) break; room = t; } }   // how far the label can run each way and stay in the window
    out.push({ rings, pos, ax, ay, len: Math.min(len, 2 * room), wid, name: 'EASEMENT' + (lot ? ' ' + lot : ''), plan, area: a.statedarea });
  }
  return out;
}
// Oriented label boxes in sheet mm (y down): { x, y (centre), a (rad), hw, hh }. Used so that labels do not run over one another.
const mkBox = (x, y, angDeg, x0, x1, y0, y1) => { const a = angDeg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), mx = (x0 + x1) / 2, my = (y0 + y1) / 2; return { x: x + mx * c - my * s, y: y + mx * s + my * c, a, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2 }; };
const boxHit = (A, B, m) => {   // separating-axis test for two oriented boxes, with a margin
  m = m || 0; const dx = B.x - A.x, dy = B.y - A.y;
  if (Math.hypot(dx, dy) > A.hw + A.hh + B.hw + B.hh + m + 2) return false;
  const ax = [Math.cos(A.a), Math.sin(A.a)], ay = [-Math.sin(A.a), Math.cos(A.a)], bx = [Math.cos(B.a), Math.sin(B.a)], by = [-Math.sin(B.a), Math.cos(B.a)];
  for (const u of [ax, ay, bx, by]) {
    const rA = A.hw * Math.abs(u[0] * ax[0] + u[1] * ax[1]) + A.hh * Math.abs(u[0] * ay[0] + u[1] * ay[1]), rB = B.hw * Math.abs(u[0] * bx[0] + u[1] * bx[1]) + B.hh * Math.abs(u[0] * by[0] + u[1] * by[1]);
    if (Math.abs(dx * u[0] + dy * u[1]) > rA + rB + m) return false;
  }
  return true;
};
// the house numbers on the plan (one per lot, as drawn), as label boxes
function numberBoxes(model, tf, M, o) {
  const out = [];
  for (const v of lotLabels(model, o || {})) {
    const q = tf(v.x, v.y); if (!isFinite(q[0])) continue; const fs = LOTNUM_FS(v.subj), fl = LOTPLAN_FS();
    if (v.num) { const w = helvW(String(v.num), fs, v.subj); out.push(mkBox(q[0], q[1], 0, -w / 2, w / 2, 2 * TS - 0.75 * fs, 2 * TS + 0.22 * fs)); }
    if (v.lpt) { const w = helvW(v.lpt, fl, false), y = v.num ? 2 * TS + LOTPLAN_GAP() + 0.78 * fl : 0.35 * fl; out.push(mkBox(q[0], q[1], 0, -w / 2, w / 2, y - 0.78 * fl, y + 0.22 * fl)); }
  }
  return out;
}
