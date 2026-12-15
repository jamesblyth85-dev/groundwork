// ==============================================================================================================
// engine/07-drawing-helpers.js – Small helpers for drawing the plan as SVG: escaping text, path strings, clipping lines to the sheet and placing street names.
// ==============================================================================================================
/* ----------------------------------------------------------------- drawing */
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f2 = n => (Math.round(n * 100) / 100).toString();

function pathD(rings, tf, close) {
  let d = '';
  for (const r of rings) {
    for (let i = 0; i < r.length; i++) { const q = tf(r[i][0], r[i][1]); d += (i ? 'L' : 'M') + f2(q[0]) + ' ' + f2(q[1]); }
    if (close) d += 'Z';
  }
  return d;
}

function clipSeg(a, b, r) {
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
  const p = [-dx, dx, -dy, dy], q = [a[0] - r.x0, r.x1 - a[0], a[1] - r.y0, r.y1 - a[1]];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return null; }
    else { const t = q[i] / p[i]; if (p[i] < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; } }
  }
  return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
}
function clipLine(pts, r) {
  const out = []; let cur = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const s = clipSeg(pts[i], pts[i + 1], r);
    if (!s) { cur = null; continue; }
    if (!cur) { cur = [s[0], s[1]]; out.push(cur); }
    else { const l = cur[cur.length - 1]; if (Math.hypot(l[0] - s[0][0], l[1] - s[0][1]) < 1e-6) cur.push(s[1]); else { cur = [s[0], s[1]]; out.push(cur); } }
  }
  return out;
}

function streetLabel(a) {
  if (!a.road_name) return a.road_name_full ? String(a.road_name_full).toUpperCase() : '';
  const t = a.road_type ? (ABBR[a.road_type] || a.road_type) : '';
  return (a.road_name + ' ' + t + (a.road_suffix ? ' ' + a.road_suffix : '')).replace(/\s+/g, ' ').trim().toUpperCase();
}
function pointAlong(piece, L, frac) {
  let acc = 0; const target = L * frac;
  for (let i = 1; i < piece.length; i++) {
    const sl = Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]);
    if (acc + sl >= target) {
      const t = (target - acc) / (sl || 1);
      let ang = Math.atan2(piece[i][1] - piece[i - 1][1], piece[i][0] - piece[i - 1][0]) * 180 / Math.PI;
      if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      return [piece[i - 1][0] + t * (piece[i][0] - piece[i - 1][0]), piece[i - 1][1] + t * (piece[i][1] - piece[i - 1][1]), ang];
    }
    acc += sl;
  }
  return null;
}

// Centre of the road reserve at a point: a line is cut across the road polygons at right angles to the street, and the point is moved to the middle
// of the stretch of road reserve it crosses; the street direction is taken from the reserve edges it crosses. Returns { x, y, ang } or null.
function reserveCentre(rings, x, y, ang, maxW) {
  let a = ang * Math.PI / 180, px = x, py = y, ok = false;
  for (let it = 0; it < 3; it++) {
    const dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx, ivs = [];
    for (const ring of rings) {
      const hs = [];
      for (let i = 1; i < ring.length; i++) {
        const x0 = ring[i - 1][0], y0 = ring[i - 1][1], ex = ring[i][0] - x0, ey = ring[i][1] - y0, den = nx * ey - ny * ex;
        if (Math.abs(den) < 1e-12) continue;
        const wx = x0 - px, wy = y0 - py, t = (wx * ey - wy * ex) / den, u = (wx * ny - wy * nx) / den;
        if (u >= 0 && u < 1) hs.push({ t, d: (ex * dx + ey * dy) >= 0 ? [ex, ey] : [-ex, -ey] });
      }
      hs.sort((p, q) => p.t - q.t);
      for (let k = 0; k + 1 < hs.length; k += 2) if (hs[k + 1].t - hs[k].t > 1e-9 && hs[k].t - 1e-6 <= maxW && hs[k + 1].t + 1e-6 >= -maxW) ivs.push([hs[k], hs[k + 1]]);
    }
    // the stretch containing the street point, joined to any neighbouring road polygon that abuts it
    let cur = ivs.find(v => v[0].t <= 1e-9 && v[1].t >= -1e-9); if (!cur) break;
    cur = [cur[0], cur[1]]; const eps = maxW * 0.02; let grew = true;
    while (grew) { grew = false; for (const v of ivs) { if (v[0].t < cur[0].t && v[1].t >= cur[0].t - eps) { cur[0] = v[0]; grew = true; } if (v[1].t > cur[1].t && v[0].t <= cur[1].t + eps) { cur[1] = v[1]; grew = true; } } }
    if (cur[1].t - cur[0].t > maxW || cur[1].t - cur[0].t < 1e-6) break;
    const tm = (cur[0].t + cur[1].t) / 2; px += nx * tm; py += ny * tm; ok = true;
    const e1 = cur[0].d, e2 = cur[1].d, l1 = Math.hypot(e1[0], e1[1]) || 1, l2 = Math.hypot(e2[0], e2[1]) || 1, sx = e1[0] / l1 + e2[0] / l2, sy = e1[1] / l1 + e2[1] / l2;
    if (Math.hypot(sx, sy) > 0.5) a = Math.atan2(sy, sx);
  }
  if (!ok) return null;
  let an = a * 180 / Math.PI; if (an > 90) an -= 180; if (an < -90) an += 180;
  return { x: px, y: py, ang: an };
}
// where a street name goes: the middle of the street piece, turned along the road, then centred in the road reserve (rings: road polygons in the same coordinates)
function streetSpot(piece, L, tw, rings, maxW, fr) {   // fr: how far along the piece the label is centred (0.5 = the middle)
  const h = Math.min(0.5, tw / 2 / (L || 1)); fr = Math.min(1 - h, Math.max(h, fr == null ? 0.5 : fr));
  const m = pointAlong(piece, L, fr); if (!m) return null;
  const p1 = pointAlong(piece, L, fr - h), p2 = pointAlong(piece, L, fr + h);
  let ang = p1 && p2 && Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) > 1e-9 ? Math.atan2(p2[1] - p1[1], p2[0] - p1[0]) * 180 / Math.PI : m[2];
  if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
  const c = rings && rings.length ? reserveCentre(rings, m[0], m[1], ang, maxW) : null;
  return c ? [c.x, c.y, c.ang] : [m[0], m[1], ang];
}

function niceSegment(D, maxMm) {
  const list = [0.25, 0.5, 1, 1.5, 2, 2.5, 5, 10, 15, 20, 25, 50, 100, 150, 200, 250, 500, 1000, 1500, 2000, 2500, 5000];
  let pick = list[0];
  for (const s of list) { if (s * 1000 / D <= (maxMm || 22)) pick = s; }
  return pick;
}

