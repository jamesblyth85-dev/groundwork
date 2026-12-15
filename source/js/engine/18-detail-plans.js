// ==============================================================================================================
// engine/18-detail-plans.js – Detail plans: a rectangle drawn on a layout becomes its own sheet at a standard scale (detailModel, detailOpts and the view helpers).
// ==============================================================================================================
// ---- detail plans: a rectangle drawn on the layout becomes its own sheet, at the nearest standard scale that fits it, with the same title block
const DETAIL_SCALES = [5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000];
function detailView() {   // the part of the sheet the plan is drawn in (inside the frame gap, clear of the title strip and side table), and where the plan centre sits on it
  const M = PG.map, g = PG.mode === 'map' ? 0 : PG.gap, x1 = PG.side ? PG.fit.x + PG.fit.w : M.x + M.w;
  return { x: M.x + g, y: M.y + g, w: x1 - M.x - 2 * g, h: M.h - 2 * g, cx: PG.cx, cy: PG.cy };
}
function planWindow() { if (PG.vp) return PG.vp.slice(); const V = detailView(); return [V.x, V.y, V.w, V.h]; }
function detailVpRect(vp) {   // a part-sheet detail: its viewport (vp = [w, h] sheet mm), in the middle of the plan window
  const V = detailView(), w = Math.min(vp[0], V.w), h = Math.min(vp[1], V.h); return { x: V.x + (V.w - w) / 2, y: V.y + (V.h - h) / 2, w, h };
}   // the plan window of the sheet being drawn, sheet mm
function detailCorners(det) {   // the ground corners of exactly what the detail sheet shows (top left, top right, bottom right, bottom left as seen on the sheet)
  const V = detailView(), k = det.D / 1000, c = Math.cos(det.theta), s = Math.sin(det.theta), B = det.vp ? detailVpRect(det.vp) : V;
  return [[B.x, B.y], [B.x + B.w, B.y], [B.x + B.w, B.y + B.h], [B.x, B.y + B.h]].map(([X, Y]) => { const u = (X - V.cx) * k, v = (V.cy - Y) * k; return [det.c[0] + c * u - s * v, det.c[1] + s * u + c * v]; });
}
// a rectangle drawn on the layout (ground centre cg, ground width w and height h along the sheet) as a detail plan: the standard scale whose sheet best matches its size, centred on it
function detailFromRect(cg, w, h, theta, planType, frame, side) {
  PG.setMode(planType, frame, side); const V = detailView(), ideal = Math.sqrt(w * h * 1e6 / (V.w * V.h));
  let D = DETAIL_SCALES[0]; for (const sc of DETAIL_SCALES) if (Math.abs(Math.log(sc / ideal)) < Math.abs(Math.log(D / ideal))) D = sc;
  const k = D / 1000, du = (V.x + V.w / 2 - V.cx) * k, dv = (V.cy - (V.y + V.h / 2)) * k, c = Math.cos(theta), sn = Math.sin(theta);
  return { c: [cg[0] - (c * du - sn * dv), cg[1] - (sn * du + c * dv)], theta, D };
}
// part sheet: the rectangle keeps its shape; the largest standard scale it fits the plan window at, shown in a viewport of the same shape
function detailFromRectPart(cg, w, h, theta, planType, frame, side) {
  PG.setMode(planType, frame, side); const V = detailView(); let D = DETAIL_SCALES[DETAIL_SCALES.length - 1];
  for (const sc of DETAIL_SCALES) if (w * 1000 / sc <= V.w * 0.98 && h * 1000 / sc <= V.h * 0.98) { D = sc; break; }
  const k = D / 1000, du = (V.x + V.w / 2 - V.cx) * k, dv = (V.cy - (V.y + V.h / 2)) * k, c = Math.cos(theta), sn = Math.sin(theta);
  return { c: [cg[0] - (c * du - sn * dv), cg[1] - (sn * du + c * dv)], theta, D, vp: [+(w * 1000 / D).toFixed(2), +(h * 1000 / D).toFixed(2)] };
}
// panning and scaling a detail sheet: the drag (sheet mm, +y down) moves what it shows; a new scale keeps the ground point under (X, Y) where it is
function detailPan(det, dxmm, dymm) { const k = det.D / 1000, c = Math.cos(det.theta), s = Math.sin(det.theta), u = -dxmm * k, v = dymm * k; return Object.assign({}, det, { c: [det.c[0] + c * u - s * v, det.c[1] + s * u + c * v] }); }
function detailStep(D, f) {   // the next standard scale in the direction of the zoom f (>1 zooms in), at least one step
  const want = D / f; let i = DETAIL_SCALES.indexOf(D); if (i < 0) i = DETAIL_SCALES.findIndex(v => v >= D);
  let best = DETAIL_SCALES.reduce((b, v) => Math.abs(Math.log(v / want)) < Math.abs(Math.log(b / want)) ? v : b, DETAIL_SCALES[0]);
  if (best === D) best = DETAIL_SCALES[Math.max(0, Math.min(DETAIL_SCALES.length - 1, i + (f > 1 ? -1 : 1)))];
  return best;
}
function detailZoom(det, D1, X, Y, planType, frame, side) {
  PG.setMode(planType, frame, side); const V = detailView(), c = Math.cos(det.theta), s = Math.sin(det.theta), k0 = det.D / 1000, k1 = D1 / 1000;
  if (X == null) { X = V.x + V.w / 2; Y = V.y + V.h / 2; }
  const u0 = (X - V.cx) * k0, v0 = (V.cy - Y) * k0, G = [det.c[0] + c * u0 - s * v0, det.c[1] + s * u0 + c * v0], u1 = (X - V.cx) * k1, v1 = (V.cy - Y) * k1;
  return Object.assign({}, det, { D: D1, c: [G[0] - (c * u1 - s * v1), G[1] - (s * u1 + c * v1)] });
}
// drawing numbers: the layout is the first (SK001 unless one is typed in the title block), and each sheet after it counts on from there (SK002, SK003 …)
function dwgNo(base, k) { base = String(base || '').trim() || 'SK001'; k = k | 0; const m = /^(.*?)(\d+)$/.exec(base); if (!m) return k ? base + '-' + (k + 1) : base; const v = String(+m[2] + k); return m[1] + (v.length < m[2].length ? '0'.repeat(m[2].length - v.length) + v : v); }
const SEC_PER_SHEET = 4;
function detailModel(model, det, i, n) {   // the same site seen through the detail: centred on the rectangle, at its scale, titled DETAIL PLAN i OF n
  const m = Object.assign({}, model);
  m.plan = Object.assign({}, model.plan, { D: det.D, cx: det.c[0], cy: det.c[1], theta: det.theta });
  m.titles = Object.assign({}, model.titles || {}, { sheet: 'DETAIL PLAN ' + i + ' OF ' + n, dwgno: dwgNo((model.titles || {}).dwgBase, i + ((model.titles || {}).dwgOff || 0)) });
  m.isDetail = i; m.detVp = det.vp || null; return m;
}
function detailOpts(o) { return Object.assign({}, o, { pan: [0, 0], details: null, infoBox: false, boxOver: {}, editing: false }); }
const DET_COL = '#d4006a';   // detail plan references stand out from the black linework: magenta, heavier, long dash-dot, a light tint inside
// a detail reference's look (d.ref, set in Properties): line colour, weight, line type, tint, its text, text size and where the text sits (offset in ground metres)
const DET_LT = { dashdot: [8, 2, 1.5, 2], dash: [5, 2.5], solid: null };
