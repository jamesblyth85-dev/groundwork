// ==============================================================================================================
// engine/04-geometry.js – Geometry of the site: the outline of several lots (subjectOutline), centroid, convex hull, the plan's rotation and extent (makePlan) and the ground <-> sheet transform.
// ==============================================================================================================
/* ----------------------------------------------------------------- geometry */
// outline of a site made of several lots: the shared (internal) edges cancel, leaving the outer boundary as closed rings plus the internal lot lines
function subjectOutline(rings) {
  if (!rings || rings.length < 2) return { outer: rings || [], inner: [] };
  const R = rings.map(r => { const p = r.slice(); if (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop(); return p; });
  const K = p => Math.round(p[0] * 1000) + ',' + Math.round(p[1] * 1000), all = [].concat(...R);
  const segs = [];
  for (const r of R) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; if (L2 < 1e-8) continue;
    const cuts = [];   // vertices of the other lots that sit on this edge split it (T-junctions)
    for (const q of all) { const t = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2; if (t <= 1e-6 || t >= 1 - 1e-6) continue; if (Math.hypot(a[0] + t * dx - q[0], a[1] + t * dy - q[1]) < 0.02) cuts.push([t, q]); }
    cuts.sort((u, v) => u[0] - v[0]);
    const pts = [a].concat(cuts.map(c => c[1]), [b]);
    for (let j = 0; j + 1 < pts.length; j++) if (K(pts[j]) !== K(pts[j + 1])) segs.push([pts[j], pts[j + 1]]);
  }
  const cnt = new Map(); for (const sg of segs) { const k1 = K(sg[0]), k2 = K(sg[1]), k = k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1; cnt.set(k, (cnt.get(k) || 0) + 1); }
  const outerS = [], inner = [], seen = new Set();
  for (const sg of segs) { const k1 = K(sg[0]), k2 = K(sg[1]), k = k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1; if (cnt.get(k) === 1) outerS.push(sg); else if (!seen.has(k)) { seen.add(k); inner.push(sg); } }
  const adj = new Map(); outerS.forEach((sg, i) => { for (const p of sg) { const k = K(p); if (!adj.has(k)) adj.set(k, []); adj.get(k).push(i); } });
  const used = new Array(outerS.length).fill(false), outer = [];
  for (let i = 0; i < outerS.length; i++) {
    if (used[i]) continue; used[i] = true; const ring = [outerS[i][0], outerS[i][1]]; let guard = 0;
    while (K(ring[ring.length - 1]) !== K(ring[0]) && guard++ < 100000) {
      const k = K(ring[ring.length - 1]), nx = (adj.get(k) || []).find(j => !used[j]); if (nx == null) break;
      used[nx] = true; const sg = outerS[nx]; ring.push(K(sg[0]) === k ? sg[1] : sg[0]);
    }
    if (K(ring[ring.length - 1]) !== K(ring[0])) return { outer: rings, inner: [] };   // could not close the outline: fall back to the lots as drawn
    outer.push(ring);
  }
  return outer.length ? { outer, inner } : { outer: rings, inner: [] };
}
const subjOut = model => model.subject.outline || { outer: model.subject.rings, inner: [] };
// middle of the site: area-weighted centre of the lots
function subjectCentroid(rings) {
  let A = 0, X = 0, Y = 0;
  for (const r of rings) { let a = 0; const ox = r[0][0], oy = r[0][1]; for (let i = 0; i < r.length - 1; i++) a += (r[i][0] - ox) * (r[i + 1][1] - oy) - (r[i + 1][0] - ox) * (r[i][1] - oy); a = Math.abs(a / 2); const c = ringCentroid(r); A += a; X += c[0] * a; Y += c[1] * a; }
  return A > 0 ? [X / A, Y / A] : ringCentroid(rings[0]);
}
function ringPts(rings) { const o = []; for (const r of rings) for (const p of r) o.push(p); return o; }

function convexHull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = []; for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  const up = []; for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop(); return lo.concat(up);
}

// angle (radians, ccw from east, in (-90,90]) of the long side of the minimum-area rectangle
function autoTheta(pts) {
  const h = convexHull(pts); let best = null;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const c = Math.cos(ang), s = Math.sin(ang);
    let u0 = 1e18, u1 = -1e18, v0 = 1e18, v1 = -1e18;
    for (const q of h) { const u = q[0] * c + q[1] * s, v = -q[0] * s + q[1] * c; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, ang, w: u1 - u0, h: v1 - v0 };
  }
  if (!best) return 0;
  let ang = best.ang; if (best.h > best.w) ang += Math.PI / 2;
  while (ang > Math.PI / 2) ang -= Math.PI;
  while (ang <= -Math.PI / 2) ang += Math.PI;
  return ang;
}

function rotExtent(pts, theta) {
  const c = Math.cos(theta), s = Math.sin(theta);
  let u0 = 1e18, u1 = -1e18, v0 = 1e18, v1 = -1e18;
  for (const q of pts) { const u = q[0] * c + q[1] * s, v = -q[0] * s + q[1] * c; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  return { w: u1 - u0, h: v1 - v0, cx: cu * c - cv * s, cy: cu * s + cv * c };
}

function makePlan(pts, o, roadVec) {
  let theta;
  if (o.rotation !== undefined && o.rotation !== null && o.rotation !== '' && !isNaN(+o.rotation)) theta = (+o.rotation) * Math.PI / 180;
  else if (o.orient === 'north') theta = 0;
  else {
    // long side of the lot horizontal; of the two ways round, the one with north pointing up the page (not down)
    const t0 = autoTheta(pts), cands = [t0, t0 > 0 ? t0 - Math.PI : t0 + Math.PI];
    let best = Math.abs(cands[0]) <= Math.abs(cands[1]) ? 0 : 1;
    if (o.orient === 'auto-flip') best = 1 - best;
    theta = cands[best];
    if (Math.abs(theta) < 4 * Math.PI / 180) theta = 0;
  }
  const e = rotExtent(pts, theta);
  let D;
  if (o.scale && +o.scale > 0) D = +o.scale;
  else {
    D = SCALES[SCALES.length - 1];
    const MP = o.planType === 'model' && o.msPaper, FL = MP ? 0.55 : FILL, FW = MP ? MP.w : PG.fit.w, FH = MP ? MP.h : PG.fit.h;   // (model space opens with some of the land around the site in view)
    for (const d of SCALES) { if (e.w * 1000 / d <= FL * FW && e.h * 1000 / d <= FL * FH) { D = d; break; } }
    if (o.zoomOut > 0) D = SCALES[Math.min(SCALES.indexOf(D) + o.zoomOut, SCALES.length - 1)];
  }
  const vo = o.viewOff || [0, 0];   // the view moved by panning mode: ground metres from the middle of the site
  const MP = o.planType === 'model' && o.msPaper, ms = MP ? { ms: true, paper: { w: MP.w, h: MP.h }, pc: [MP.w / 2, MP.h / 2], pad: msPadOf(MP, D) + Math.round((+o.msRing || 0) * Math.max(MP.w, MP.h)), ring: +o.msRing || 0 } : {};   // (each Expand view ring: another screen's width all round)   // model space: true north, and its own paper, centre and margin
  const RB = !MP && o.repBox && o.planType === 'map' ? o.repBox : null, rp = RB ? { paper: { w: RB.x * 2 + RB.w, h: RB.y * 2 + RB.h }, pc: [RB.x + RB.w / 2, RB.y + RB.h / 2], pad: 6, rep: RB } : {};   // (a site report map: its own small window, fetched for that alone)
  return Object.assign({ theta, cx: e.cx + vo[0], cy: e.cy + vo[1], cx0: e.cx, cy0: e.cy, D, lotW: e.w, lotH: e.h }, ms, rp);
}

const pcOf = plan => plan && plan.pc ? plan.pc : [PG.cx, PG.cy];   // where the plan centre sits on the sheet (a model space plan keeps its own)
function makeTransform(plan) {
  const c = Math.cos(plan.theta), s = Math.sin(plan.theta), k = 1000 / plan.D, P = pcOf(plan);
  const px = plan.panX || 0, py = plan.panY || 0;   // manual pan of the whole layout, in mm on the sheet
  return (x, y) => { const dx = x - plan.cx, dy = y - plan.cy; return [P[0] + px + (c * dx + s * dy) * k, P[1] + py - (-s * dx + c * dy) * k]; };
}

