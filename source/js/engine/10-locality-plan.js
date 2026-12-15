// ==============================================================================================================
// engine/10-locality-plan.js – The locality plan: a street map (raster tiles) under the site, with the site outlined and called out; LOC_SOURCES lists the base maps.
// ==============================================================================================================
/* ------------------------------------------------------------------ locality plan
   A street map (OpenStreetMap-style raster tiles, Web Mercator) all over the sheet, north up, with the subject site outlined and called out.
   Everything on this plan is in Web Mercator metres; one paper mm is D/1000 ground metres, i.e. D/(1000 cos(lat)) Mercator metres. */
const MERC_HALF = Math.PI * 6378137;
const mercLat = y => Math.atan(Math.sinh(y / 6378137));
const LOC_DEFAULT_SCALE = 2000;
// Queensland Government basemaps (same server as the cadastre, so they load wherever the rest of the tool does); cached to zoom 18
const QLD_ATTR = '© State of Queensland (Department of Resources) and © OpenStreetMap contributors';
const qldSrc = (name, label) => ({ name: label, px: 256, maxZ: 18, attr: QLD_ATTR, url: (z, x, y) => `https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Basemaps/${name}/MapServer/tile/${z}/${y}/${x}` });
// what a logged address is: { group, name, by, lic }
const QLD_BY = 'State of Queensland (Department of Resources)', QLD_LIC = 'CC BY 4.0';
function describeSrc(url) {
  const u = String(url), tail = u.split('/').pop(), lid = /^\d+$/.test(tail) ? +tail : null;
  if (u.startsWith(SVC.cad)) { const nm = { [LYR.address]: 'Address points', [LYR.lot]: 'Land parcels (cadastre: lots and plans)', [LYR.easement]: 'Easements', [LYR.road]: 'Road parcels' }[lid]; return { group: 'Queensland Government spatial data', name: nm || 'Land parcel and property framework' + (lid != null ? ' (layer ' + lid + ')' : ''), by: QLD_BY, lic: QLD_LIC }; }
  if (u.startsWith(SVC.cont)) { const iv = Object.keys(CONTOUR_LAYER).find(k => CONTOUR_LAYER[k] === lid); return { group: 'Queensland Government spatial data', name: 'Contours' + (iv ? ' (' + iv + ' m)' : lid != null ? ' (layer ' + lid + ')' : ''), by: QLD_BY, lic: QLD_LIC }; }
  if (u.startsWith(SVC.roads)) return { group: 'Queensland Government spatial data', name: 'Road names (roads and tracks)', by: QLD_BY, lic: QLD_LIC };
  if (u.startsWith(SVC.bld)) return { group: 'Queensland Government spatial data', name: 'Building outlines (LiDAR-derived)', by: QLD_BY, lic: QLD_LIC };
  if (u.startsWith(SVC.img)) return { group: 'Queensland Government spatial data', name: 'Aerial imagery (time-series orthophotos)', by: QLD_BY, lic: QLD_LIC };
  if (/spatial-gis\.information\.qld\.gov\.au\/arcgis\/rest\/services\/Basemaps/i.test(u)) return { group: 'Locality plan', name: 'Queensland base map tiles', by: QLD_BY, lic: QLD_LIC };
  if (/openfreemap/i.test(u)) return { group: 'Locality plan', name: 'Street map tiles (OpenFreeMap / OpenMapTiles)', by: 'OpenStreetMap contributors, OpenMapTiles, OpenFreeMap', lic: 'ODbL' };
  if (/openstreetmap\.org/i.test(u)) return { group: 'Locality plan', name: 'OpenStreetMap tiles', by: 'OpenStreetMap contributors', lic: 'ODbL' };
  const z = ZONE_SRC.find(x => u.startsWith(x.url)); if (z) return { group: 'Planning', name: 'Planning scheme zoning', by: z.by, lic: 'Council open data' };
  const pv = POVL_SRC.find(x => u === x.url || u.startsWith(x.url + '/')); if (pv) return { group: 'Planning', name: 'Planning overlay – ' + (POVL_T.find(t => t.k === pv.t) || {}).label, by: pv.by, lic: pv.lga ? 'Council open data' : QLD_LIC };
  for (const cat of UG_ORDER) for (const it of (UG[cat] && UG[cat].items) || []) if (it.custom && it.srcUrl && srcKey(it.srcUrl) === u) return { group: 'Existing underground services', name: UG[cat].label + ' – your data source', by: it.by, lic: 'Added by you (check its licence and currency)' };
  for (const cat of UG_ORDER) for (const it of (UG[cat] && UG[cat].items) || []) if (it.url && srcKey(it.url) === u) return { group: 'Existing underground services', name: UG[cat].label + (it.sym === 'hyd' ? ' (fire hydrants)' : it.kind === 'point' ? (/power|comms/.test(cat) ? ' (pits, poles, equipment)' : ' (pits, manholes, fittings)') : /power|comms/.test(cat) ? ' (cables)' : ' (pipes)'), by: it.by, lic: 'Open data (indicative only)' };
  if (u === NOOSA_PIPE_ZIP || u === srcKey(NOOSA_WFS)) return { group: 'Existing underground services', name: 'Stormwater (' + (u === NOOSA_PIPE_ZIP ? 'pipes' : 'pits') + ')', by: 'Noosa Shire Council (data.gov.au)', lic: 'Open data (indicative only)' };
  if (/developmenti\.brisbane\.qld\.gov\.au/i.test(u)) return { group: 'Development applications', name: /GetResult|downloadFile/.test(u) ? 'Development application documents (Development.i)' : 'Development applications round the site (Development.i)', by: 'Brisbane City Council', lic: 'Council website: Development.i terms of use' };
  if (/data\.brisbane\.qld\.gov\.au\/api\//i.test(u)) { const sl = (/datasets\/([a-z0-9-]+)/i.exec(u) || [])[1] || ''; return { group: 'Flood studies', name: /overland-flow-reference/.test(sl) ? 'Citywide overland flow study – sub-model areas' : 'Flood study results – ' + sl.replace(/^flood-study-/, '').replace(/citywide-overland-flow-/, 'overland flow, ').replace(/-/g, ' '), by: 'Brisbane City Council (open data hub)', lic: 'CC BY 4.0' }; }
  if (/\/Flood_study_locations\//i.test(u)) return { group: 'Flood studies', name: 'Flood study areas (which study covers where)', by: 'Brisbane City Council', lic: 'Council open data' };
  if (/\/FAM_Property_Parcel_Metrics\//i.test(u)) return { group: 'Flood studies', name: 'Flood awareness property metrics (the council\'s flood levels for a lot)', by: 'Brisbane City Council', lic: 'Council open data' };
  let host = u; try { host = new URL(u).host; } catch (e) { /* not a URL */ }
  return { group: 'Other web services', name: host, by: '', lic: '' };
}
const LOC_SOURCES = {
  qld: qldSrc('QldBase_Colour', 'Queensland Base map (colour)'),
  qldpastel: qldSrc('QldBase_Pastel', 'Queensland Base map (pastel)'),
  qldgrey: qldSrc('QldBase_Grey', 'Queensland Base map (grey)'),
  gstyle: { name: 'Google-style map', px: 256, maxZ: 19, attr: '© OpenStreetMap contributors © OpenMapTiles, OpenFreeMap', url: () => '' },
  osm: { name: 'OpenStreetMap', px: 256, maxZ: 19, attr: '© OpenStreetMap contributors', url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png` }
};
async function generateLocality(rec, opts, log) {
  log = log || (() => {}); PG.setMode('locality', null, null, opts && opts.repBox);
  log('Finding the lot boundary…');
  const subj = await getSubject(rec, 3857);
  subj.nums = {}; if (rec.lotplan && rec.number) subj.nums[rec.lotplan] = rec.number;
  for (const e of (opts && opts.extra) || []) {
    log('Finding the lot boundary for ' + (e.address || e.lotplan) + '…');
    const s2 = await getSubject(e, 3857);
    if ([...s2.ids].every(i => subj.ids.has(i))) continue;
    for (const r of s2.rings) subj.rings.push(r);
    for (const i of s2.ids) subj.ids.add(i);
    subj.lotplan = [subj.lotplan, s2.lotplan].filter(Boolean).join(', '); subj.area = (+subj.area || 0) + (+s2.area || 0);
  }
  subj.outline = subjectOutline(subj.rings);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of ringPts(subj.rings)) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const cx0 = (x0 + x1) / 2, cy0 = (y0 + y1) / 2, vo = (opts && opts.viewOff) || [0, 0], cx = cx0 + (vo[0] || 0), cy = cy0 + (vo[1] || 0), D = Math.max(100, Math.min(25000, +(opts && opts.scale) || LOC_DEFAULT_SCALE));
  return { locality: true, rec, subject: subj, plan: Object.assign({ D, theta: 0, cx, cy, cx0, cy0, cosLat: Math.cos(mercLat(cy0)) }, opts && opts.repBox ? { rep: opts.repBox } : {}), lots: [], roads: [], addrs: [], cont: null, streets: [], buildings: [], epochs: [] };
}
// the tiles needed to cover the sheet's map window: the zoom is the deepest one whose map text still comes out at least ~3.5 mm high on the A1 sheet (times the text-size setting)
function locPlan(model, ts, srcKey) {
  const src = LOC_SOURCES[srcKey] || LOC_SOURCES.qld, M = model.plan.rep || PG.modes.locality.map, { D, cosLat, cx, cy } = model.plan;
  const k = D / (1000 * cosLat), hw = M.w * k / 2, hh = M.h * k / 2, win = { x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh };
  let z = Math.floor(Math.log2(2 * MERC_HALF / 256 * cosLat * 1000 / (D * 0.35 * (ts || 1))));
  z = Math.max(8, Math.min(src.maxZ || 19, z));
  const range = zz => { const tm = 2 * MERC_HALF / Math.pow(2, zz), n = Math.pow(2, zz) - 1, cl = v => Math.max(0, Math.min(n, v));
    return { tm, tx0: cl(Math.floor((win.x0 + MERC_HALF) / tm)), tx1: cl(Math.floor((win.x1 + MERC_HALF) / tm)), ty0: cl(Math.floor((MERC_HALF - win.y1) / tm)), ty1: cl(Math.floor((MERC_HALF - win.y0) / tm)) }; };
  let r = range(z);
  while (z > 8 && (r.tx1 - r.tx0 + 1) * (r.ty1 - r.ty0 + 1) > 150) { z--; r = range(z); }
  const tiles = []; for (let y = r.ty0; y <= r.ty1; y++) for (let x = r.tx0; x <= r.tx1; x++) tiles.push({ x, y });
  const ppm = src.px / r.tm;
  return { z, tm: r.tm, tiles, win, src, ppm, w: Math.ceil((win.x1 - win.x0) * ppm), h: Math.ceil((win.y1 - win.y0) * ppm), key: srcKey in LOC_SOURCES ? srcKey : 'qld' };
}
// CBDs and major landmarks the locality plan can point to (lon, lat); 'C' = major CBD, 'c' = other centre, 'l' = major landmark or hub
const LOC_PLACES = [
  ['BRISBANE CBD', 153.0251, -27.4698, 'C'], ['GOLD COAST (SURFERS PARADISE)', 153.4300, -28.0023, 'C'], ['SOUTHPORT', 153.4120, -27.9680, 'c'], ['SUNSHINE COAST (MAROOCHYDORE)', 153.0910, -26.6560, 'C'],
  ['CALOUNDRA', 153.1330, -26.8000, 'c'], ['NOOSA', 153.0900, -26.3950, 'c'], ['IPSWICH CBD', 152.7610, -27.6140, 'C'], ['LOGAN CENTRAL', 153.1050, -27.6390, 'c'], ['BEENLEIGH', 153.2010, -27.7150, 'c'],
  ['CLEVELAND (REDLANDS)', 153.2650, -27.5260, 'c'], ['CABOOLTURE', 152.9510, -27.0850, 'c'], ['REDCLIFFE', 153.0980, -27.2300, 'c'], ['PETRIE', 152.9780, -27.2680, 'c'], ['SPRINGFIELD CENTRAL', 152.9190, -27.6730, 'c'],
  ['TOOWOOMBA CBD', 151.9540, -27.5598, 'C'], ['WARWICK', 152.0340, -28.2150, 'c'], ['GYMPIE', 152.6650, -26.1900, 'c'], ['KINGAROY', 151.8400, -26.5400, 'c'], ['DALBY', 151.2630, -27.1810, 'c'],
  ['HERVEY BAY', 152.8500, -25.2870, 'C'], ['MARYBOROUGH', 152.7000, -25.5410, 'c'], ['BUNDABERG', 152.3489, -24.8661, 'C'], ['GLADSTONE', 151.2630, -23.8480, 'C'], ['ROCKHAMPTON', 150.5136, -23.3781, 'C'],
  ['EMERALD', 148.1600, -23.5230, 'c'], ['MACKAY', 149.1861, -21.1411, 'C'], ['TOWNSVILLE', 146.8169, -19.2590, 'C'], ['CAIRNS', 145.7710, -16.9203, 'C'], ['MOUNT ISA', 139.4927, -20.7256, 'C'], ['ROMA', 148.7870, -26.5700, 'c'], ['CHARLEVILLE', 146.2420, -26.4040, 'c'],
  ['BRISBANE AIRPORT', 153.1175, -27.3842, 'l'], ['GOLD COAST AIRPORT', 153.5047, -28.1644, 'l'], ['SUNSHINE COAST AIRPORT', 153.0910, -26.6033, 'l'], ['WESTFIELD CHERMSIDE', 153.0300, -27.3860, 'l'],
  ['GARDEN CITY (MT GRAVATT)', 153.0800, -27.5620, 'l'], ['INDOOROOPILLY', 152.9730, -27.5030, 'l'], ['CARINDALE', 153.1000, -27.5040, 'l'], ['MOUNT COOT-THA', 152.9580, -27.4780, 'l'], ['UNIVERSITY OF QUEENSLAND', 153.0130, -27.4975, 'l'],
  ['GOLD COAST UNIVERSITY HOSPITAL', 153.3680, -27.9620, 'l'], ['SUNSHINE COAST UNIVERSITY HOSPITAL', 153.0870, -26.7240, 'l']
];
const kmFmt = d => d < 10 ? d.toFixed(1) : Math.round(d).toLocaleString('en-AU');
// pointers at the edge of the sheet to the nearest CBD and a few nearby landmarks, with the rough straight-line distance
function locIndicators(model, M, blocked) {
  const R6 = 6378137, { cx, cy } = model.plan, lon = cx / R6 * 180 / Math.PI, lat = Math.atan(Math.sinh(cy / R6)) * 180 / Math.PI, rad = Math.PI / 180;
  const all = LOC_PLACES.map(p => {
    const dl = (p[1] - lon) * rad, a = Math.sin((p[2] - lat) * rad / 2) ** 2 + Math.cos(lat * rad) * Math.cos(p[2] * rad) * Math.sin(dl / 2) ** 2;
    const km = 2 * 6371.0088 * Math.asin(Math.sqrt(a)), X = p[1] * rad * R6, Y = R6 * Math.log(Math.tan(Math.PI / 4 + p[2] * rad / 2));   // map direction (the plan is north up)
    const dx = X - cx, dy = Y - cy, L = Math.hypot(dx, dy) || 1; return { name: p[0], type: p[3], km, ux: dx / L, uy: -dy / L };
  }).sort((u, v) => u.km - v.km);
  const pick = [], sepOk = u => pick.every(v => u.ux * v.ux + u.uy * v.uy < Math.cos(22 * rad));
  const win = Math.hypot(M.w, M.h) / 2 * model.plan.D / 1000 / model.plan.cosLat / 1000;   // km from the site to a corner of the map
  const near = all.filter(u => u.km > win);
  const cbd = near.find(u => u.type === 'C'); if (cbd) pick.push(cbd);   // the nearest major CBD is always shown
  for (const u of near) { if (pick.length >= 4) break; if (!pick.includes(u) && (u.km <= 45 || (u.type === 'C' && u.km <= 80)) && sepOk(u)) pick.push(u); }
  const TSx = TS, fn = 4.6 * TSx, fd = 4.2 * TSx, pad = 2.4 * TSx, al = 9 * TSx, aw = 7.5 * TSx, mg = 4, cxs = M.x + M.w / 2, cys = M.y + M.h / 2, placed = blocked.slice(), out = [];
  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  for (const u of pick) {
    const t1 = helvW(u.name, fn, true), t2 = helvW('approx. ' + kmFmt(u.km) + ' km', fd), bw = Math.max(t1, t2) + 2 * pad, bh = fn + fd + 2.6 * pad;
    const edge = (sl) => { const hw = M.w / 2 - mg, hh = M.h / 2 - mg, t = Math.min(Math.abs(u.ux) > 1e-9 ? hw / Math.abs(u.ux) : Infinity, Math.abs(u.uy) > 1e-9 ? hh / Math.abs(u.uy) : Infinity);
      let tx = cxs + u.ux * t, ty = cys + u.uy * t; if (Math.abs(u.ux) * hh > Math.abs(u.uy) * hw) ty += sl; else tx += sl;   // slid along the edge if something is in the way
      const ext = Math.abs(u.ux) * bw / 2 + Math.abs(u.uy) * bh / 2, bc = [tx - u.ux * (al + ext + 1), ty - u.uy * (al + ext + 1)];
      return { tx, ty, rect: { x: bc[0] - bw / 2, y: bc[1] - bh / 2, w: bw, h: bh }, arrow: { x: Math.min(tx, tx - u.ux * al) - aw / 2, y: Math.min(ty, ty - u.uy * al) - aw / 2, w: Math.abs(u.ux * al) + aw, h: Math.abs(u.uy * al) + aw } };
    };
    let c = edge(0);
    for (let k = 1; k < 24 && (placed.some(r => hit(c.rect, r) || hit(c.arrow, r)) || c.rect.x < M.x + 2 || c.rect.x + bw > M.x + M.w - 2 || c.rect.y < M.y + 2 || c.rect.y + bh > M.y + M.h - 2); k++) c = edge((k % 2 ? 1 : -1) * Math.ceil(k / 2) * 9 * TSx);
    placed.push(c.rect, c.arrow);
    const px_ = -u.uy, py_ = u.ux, b0 = [c.tx - u.ux * al, c.ty - u.uy * al];
    out.push(`<g data-layer="EX-DISTANCE-INDICATORS"><path d="M${f2(c.tx)} ${f2(c.ty)}L${f2(b0[0] + px_ * aw / 2)} ${f2(b0[1] + py_ * aw / 2)}L${f2(b0[0] - px_ * aw / 2)} ${f2(b0[1] - py_ * aw / 2)}Z" fill="#222" stroke="#fff" stroke-width="0.4" stroke-linejoin="round"/>`
      + `<rect x="${f2(c.rect.x)}" y="${f2(c.rect.y)}" width="${f2(bw)}" height="${f2(bh)}" fill="#fff" fill-opacity="0.92" stroke="#222" stroke-width="0.45"/>`
      + `<text x="${f2(c.rect.x + bw / 2)}" y="${f2(c.rect.y + pad + fn * 0.82)}" text-anchor="middle" font-size="${f2(fn)}" font-weight="700" fill="#000">${esc(u.name)}</text>`
      + `<text x="${f2(c.rect.x + bw / 2)}" y="${f2(c.rect.y + pad * 1.6 + fn + fd * 0.82)}" text-anchor="middle" font-size="${f2(fd)}" fill="#222">approx. ${kmFmt(u.km)} km</text></g>`);
  }
  return out.join('');
}
function buildLocalitySVG(model, o, px) {
  PG.setMode('locality', null, null, o && o.repBox); setTS(o);
  const M = PG.map, OB = PG.outer, D = model.plan.D, cosLat = model.plan.cosLat, k = 1000 * cosLat / D;
  const tf = (x, y) => [M.x + M.w / 2 + (x - model.plan.cx) * k, M.y + M.h / 2 - (y - model.plan.cy) * k];
  const R = [], W = px ? px.w : '841mm', H = px ? px.h : '594mm';
  R.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${PG.W} ${PG.H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif">`);
  R.push(`<defs><clipPath id="mapclip"><path d="${windowPath(M)}"/></clipPath></defs>`);
  R.push(`<rect width="${PG.W}" height="${PG.H}" fill="#fff"/>`);
  R.push(`<g clip-path="url(#mapclip)"><g id="mapcontent">`);
  R.push(`<rect x="${M.x}" y="${M.y}" width="${M.w}" height="${M.h}" fill="#f2efe9"/>`);
  if (model.imageHref) R.push(`<image id="aerial" data-layer="EX-STREET-MAP" x="${M.x}" y="${M.y}" width="${M.w}" height="${M.h}" preserveAspectRatio="none" xlink:href="${model.imageHref}"/>`);
  const sheetL = !model.plan.rep;   // a locality layout sheet: the lots in light grey, just a thin frame round the map (no information box, scale bar or north arrow)
  if (model.lotImg && model.lotImg.D === D && model.lotImg.cx === model.plan.cx && model.lotImg.cy === model.plan.cy) R.push(`<image data-layer="EX-LOT-BOUNDARIES" x="${M.x}" y="${M.y}" width="${M.w}" height="${M.h}" preserveAspectRatio="none" xlink:href="${model.lotImg.url}"/>`);
  const out = subjOut(model), siteD = pathD(out.outer, tf, true), c = subjectCentroid(model.subject.rings), q = tf(c[0], c[1]);
  let inner = ''; for (const sg of out.inner) { const a = tf(sg[0][0], sg[0][1]), b = tf(sg[1][0], sg[1][1]); inner += `M${f2(a[0])} ${f2(a[1])}L${f2(b[0])} ${f2(b[1])}`; }
  const red = o.redSite !== false;   // red highlight, or just a thick black line
  if (red) R.push(`<path data-layer="EX-SUBJECT-HIGHLIGHT" d="${siteD}" fill="#e8141c" fill-opacity="0.3" stroke="none"/>`);
  if (inner) R.push(`<path data-layer="EX-SUBJECT-BOUNDARY" d="${inner}" fill="none" stroke="${red ? '#e8141c' : '#000'}" stroke-width="0.35"/>`);
  R.push(`<path data-layer="EX-SUBJECT-BOUNDARY" d="${siteD}" fill="none" stroke="${red ? '#e8141c' : '#000'}" stroke-width="${red ? 0.9 : 1.3}" stroke-linejoin="miter"/>`);
  // callout: pale yellow box with a thick black outline and black text, a leader line that leaves the box sideways then runs straight to a black dot on the site
  const fs = 8 * TS, tw = helvW('SUBJECT SITE', fs) + fs * 0.45, th = fs * 1.42, pos = 'bl', stub = fs * 0.9, lw = fs * 0.12;
  const sx = /r$/.test(pos) ? 1 : -1, sy = /^t/.test(pos) ? -1 : 1;
  let bx = q[0] + sx * (30 * TS + tw / 2), by = q[1] + sy * (26 * TS + th / 2);
  const uo = o.noteOver && o.noteOver.loc; if (uo) { bx = uo[0] + tw / 2; by = uo[1] + th / 2; }   // the person dragged the box: its top left corner on the sheet
  bx = Math.min(Math.max(bx, M.x + 6 + tw / 2), M.x + M.w - 6 - tw / 2); by = Math.min(Math.max(by, M.y + 6 + th / 2), M.y + M.h - 6 - th / 2);
  const sd = bx < q[0] ? 1 : -1, ex = bx + sd * tw / 2;   // leave through the side that faces the site
  R.push(`<g data-layer="EX-SUBJECT-LABEL" class="cn" data-key="loc" data-loc="1" data-x0="${f2(bx - tw / 2)}" data-y0="${f2(by - th / 2)}" data-w="${f2(tw)}" data-h="${f2(th)}" data-px="${f2(q[0])}" data-py="${f2(q[1])}" data-stub="${f2(stub)}"><path class="cnl" d="M${f2(ex)} ${f2(by)}L${f2(ex + sd * stub)} ${f2(by)}L${f2(q[0])} ${f2(q[1])}" fill="none" stroke="#000" stroke-width="${f2(lw)}" stroke-linejoin="miter"/><circle cx="${f2(q[0])}" cy="${f2(q[1])}" r="${f2(lw * 1.65)}" fill="#000"/>`
    + `<g class="cnb"><rect x="${f2(bx - tw / 2)}" y="${f2(by - th / 2)}" width="${f2(tw)}" height="${f2(th)}" fill="#ffff80" stroke="#000" stroke-width="${f2(lw)}"/><text x="${f2(bx)}" y="${f2(by + fs * 0.35)}" text-anchor="middle" font-size="${f2(fs)}" fill="#000">SUBJECT SITE</text></g></g>`);
  const blocked = [{ x: bx - tw / 2, y: by - th / 2, w: tw, h: th }, { x: q[0] - 14, y: q[1] - 14, w: 28, h: 28 }, { x: PG.north.x - PG.north.r - 2, y: PG.north.y - PG.north.r - 2, w: 2 * PG.north.r + 4, h: 2 * PG.north.r + 4 }, { x: M.x + M.w - 120 * Math.max(1, TS * 0.8), y: M.y + M.h - 34 * Math.max(1, TS), w: 120 * Math.max(1, TS * 0.8), h: 34 * Math.max(1, TS) }];
  let ib = null; if (o.infoBox !== false && !sheetL) { ib = drawInfoBox(model, M); blocked.push(ib.box); }
  if (o.locDist !== false) R.push(locIndicators(model, M, blocked));
  R.push(`</g></g>`);
  // scale bar (bottom right; none on a locality sheet) and map credit
  if (sheetL) { if (model.baseAttr) R.push(`<text data-layer="EX-STREET-MAP" x="${f2(M.x + M.w - 3)}" y="${f2(M.y + M.h - 2.6)}" text-anchor="end" font-size="3.4" fill="#222" stroke="#fff" stroke-width="1" stroke-linejoin="round" paint-order="stroke">${esc(model.baseAttr)}</text>`); }
  else {
    const mmPerM = 1000 / D, opts = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000], Lm = opts.find(v => v * mmPerM >= 32) || 5000, bw = Lm * mmPerM, seg = bw / 4;
    const tk = model.plan.rep ? Math.max(0.45, TS) : Math.max(1, TS), lab = v => v >= 1000 ? (v / 1000) + ' km' : v + ' m', fz = 3.6 * tk;
    const AP = model.plan.rep ? 'A4' : 'A1', sw = helvW(`SCALE 1:${D} @ ${AP}`, fz, true), x0 = Math.min(M.x + M.w - 10 - helvW(lab(Lm), fz) / 2 - bw, M.x + M.w - 8 - sw), x1 = x0 + bw, y = M.y + M.h - 15 * tk;
    R.push(`<g data-layer="EX-SCALE-BAR"><rect x="${f2(x0 - 6 * tk)}" y="${f2(y - fz - 6 * tk)}" width="${f2(Math.max(bw + 12 * tk + helvW(lab(Lm), fz) / 2, sw + 12 * tk))}" height="${f2(fz * 2 + 12 * tk)}" fill="#fff" fill-opacity="0.85"/>`);
    for (let i = 0; i < 4; i++) R.push(`<rect x="${f2(x0 + i * seg)}" y="${f2(y - 1.4 * tk)}" width="${f2(seg)}" height="${f2(2.8 * tk)}" fill="${i % 2 ? '#fff' : '#000'}" stroke="#000" stroke-width="0.25"/>`);
    R.push(`<text x="${f2(x0)}" y="${f2(y - 2.6)}" text-anchor="middle" font-size="${f2(fz)}" fill="#000">0</text><text x="${f2(x0 + bw / 2)}" y="${f2(y - 2.6)}" text-anchor="middle" font-size="${f2(fz)}" fill="#000">${lab(Lm / 2)}</text><text x="${f2(x1)}" y="${f2(y - 2.6)}" text-anchor="middle" font-size="${f2(fz)}" fill="#000">${lab(Lm)}</text>`);
    R.push(`<text x="${f2(x0)}" y="${f2(y + fz + 3.2)}" font-size="${f2(fz)}" font-weight="700" fill="#000">SCALE 1:${D} @ ${AP}</text></g>`);
    if (model.baseAttr) R.push(`<text data-layer="EX-STREET-MAP" x="${f2(M.x + M.w - 3)}" y="${f2(M.y + M.h - 2.6)}" text-anchor="end" font-size="${f2(model.plan.rep ? 1.9 : 3.4)}" fill="#222" stroke="#fff" stroke-width="${model.plan.rep ? 0.6 : 1}" stroke-linejoin="round" paint-order="stroke">${esc(model.baseAttr)}</text>`);
  }
  if (ib) R.push(ib.svg);
  if (!sheetL) R.push(`<g data-layer="EX-NORTH-ARROW" transform="translate(${PG.north.x} ${PG.north.y}) scale(${f2(PG.north.r / 10.5)})"><circle cx="0" cy="0" r="10.5" fill="#fff" stroke="#000" stroke-width="0.14"/>`
    + `<text x="0" y="-5.6" text-anchor="middle" font-size="4.2" font-weight="700" fill="#000">N</text>`
    + `<path d="M0 -3.6L-3.4 7.4L0 4.8Z" fill="#000"/><path d="M0 -3.6L3.4 7.4L0 4.8Z" fill="#fff" stroke="#000" stroke-width="0.14" stroke-linejoin="miter"/></g>`);
  R.push(`<rect data-layer="EX-SHEET-BORDER" x="${OB.x}" y="${OB.y}" width="${OB.w}" height="${OB.h}" fill="none" stroke="#000" stroke-width="${sheetL ? 0.35 : 0.75}"/>`);
  R.push(`</svg>`);
  return R.join('\n');
}

