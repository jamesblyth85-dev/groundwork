// ==============================================================================================================
// engine/23-design-objects.js – Proposed lots (cut by the lot boundary lines drawn), new services, and earthworks pads (their levels and edges).
// ==============================================================================================================
// ---- proposed lots: the site cut by the proposed lot boundary lines the person draws (shapes with plb). Each line runs on a little past its ends, so a line
// drawn to the site boundary cuts it cleanly; every stretch of a line across the site splits the piece it crosses. The site's own boundary is the outside of the lots.
const PLB_COL = '#d0021b', PLB_DASH = '4 1.2 0.8 1.2';
const plbLine = (P, ext) => { if (P.length < 2) return P; const a = P[0], b = P[1], y = P[P.length - 1], z = P[P.length - 2], u = (p, q) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [(p[0] - q[0]) / d, (p[1] - q[1]) / d]; }, ua = u(a, b), uz = u(y, z);
  return [[a[0] + ua[0] * ext, a[1] + ua[1] * ext]].concat(P.slice(1, -1).map(q => q.slice()), [[y[0] + uz[0] * ext, y[1] + uz[1] * ext]]); };
function propLots(model, shapes) {   // the proposed lots as rings (ground), only once a line actually cuts the site
  const L = (shapes || []).filter(s => s && s.plb && s.pts && s.pts.length >= 2); if (!L.length || !model || model.locality || !model.subject) return [];
  const R0 = ((subjOut(model).outer || model.subject.rings) || []).filter(r => r && r.length >= 3).map(r => { const q = r.map(p => [p[0], p[1]]); if (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) q.pop(); return q; });
  let P = R0; for (const s of L) { const ln = plbLine(s.pts, 0.6), nx = []; for (const r of P) for (const q of slicePoly(r, ln)) nx.push(q); P = nx; }
  P = P.filter(r => r.length >= 3 && ringArea(r) > 0.5); return P.length > R0.length ? P : [];
}
function clipLineToRings(line, rings) {   // the parts of a polyline inside the rings (the proposed boundaries as drawn on the plan: only where they cross the site)
  const inR = (x, y) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const out = []; let cur = null;
  for (let k = 0; k + 1 < line.length; k++) { const p = line[k], q = line[k + 1], ts = [0, 1];
    for (const r of rings) for (let i = 0, n = r.length; i < n; i++) { const a = r[i], b = r[(i + 1) % n], rx = q[0] - p[0], ry = q[1] - p[1], sx = b[0] - a[0], sy = b[1] - a[1], den = rx * sy - ry * sx; if (Math.abs(den) < 1e-12) continue;
      const t = ((a[0] - p[0]) * sy - (a[1] - p[1]) * sx) / den, u = ((a[0] - p[0]) * ry - (a[1] - p[1]) * rx) / den; if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t); }
    ts.sort((x, y) => x - y);
    for (let i = 0; i + 1 < ts.length; i++) { const t0 = ts[i], t1 = ts[i + 1]; if (t1 - t0 < 1e-9) continue; const tm = (t0 + t1) / 2, at = t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], m = at(tm);
      if (inR(m[0], m[1])) { const A = at(t0), B = at(t1); if (cur && Math.hypot(cur[cur.length - 1][0] - A[0], cur[cur.length - 1][1] - A[1]) < 1e-6) cur.push(B); else { cur = [A, B]; out.push(cur); } } else cur = null; } }
  return out;
}
// the proposed lots on the plan: their new boundaries (red, dash-dot, only inside the site) and a label in each lot – its name (PROPOSED LOT 1 …) and its area. o.propLots: [{ ring, name, at }]
function propLotsSvg(model, o, tf) {
  const L = o.propLots || []; if (!L.length || model.locality) return ''; const out = ['<g data-layer="PR-LOT-BOUNDARIES" font-family="Helvetica, Arial, sans-serif">'], site = ((subjOut(model).outer || model.subject.rings) || []).filter(r => r.length >= 3);
  for (const s of (o.shapes || []).filter(x => x && x.plb && x.pts && x.pts.length >= 2)) for (const part of clipLineToRings(plbLine(s.pts, 0.6), site)) out.push(`<path d="${part.map((q, i) => { const t = tf(q[0], q[1]); return (i ? 'L' : 'M') + f2(t[0]) + ' ' + f2(t[1]); }).join('')}" fill="none" stroke="${PLB_COL}" stroke-width="0.6" stroke-dasharray="${PLB_DASH}" stroke-linecap="butt" pointer-events="none"/>`);
  L.forEach((l, i) => { const q = tf(l.at[0], l.at[1]), fs = 4.4 * TS, fa = 3.6 * TS, t = String(l.name || ('PROPOSED LOT ' + (i + 1))).toUpperCase(), ar = areaLabel(ringArea(l.ring)), w = Math.max(helvW(t, fs, true), helvW(ar, fa, false)) + 2;
    out.push(`<g class="plbl" data-i="${i}" transform="translate(${f2(q[0])} ${f2(q[1])})"${o.editing ? '' : ' pointer-events="none"'}>${o.editing ? `<rect x="${f2(-w / 2)}" y="${f2(-fs * 1.05)}" width="${f2(w)}" height="${f2(fs * 1.05 + fa * 1.5)}" fill="#000" fill-opacity="0" style="cursor:pointer"/>` : ''}`
      + `<text text-anchor="middle" y="${f2(-0.15 * fs)}" font-size="${f2(fs)}" font-weight="700" fill="${PLB_COL}" stroke="#fff" stroke-width="${f2(1.2 * TS)}" stroke-linejoin="round" paint-order="stroke" pointer-events="none">${esc(t)}</text>`
      + `<text text-anchor="middle" y="${f2(fa * 1.15)}" font-size="${f2(fa)}" fill="${PLB_COL}" stroke="#fff" stroke-width="${f2(1.0 * TS)}" stroke-linejoin="round" paint-order="stroke" pointer-events="none">${esc(ar)}</text></g>`); });
  out.push('</g>'); return out.join('');
}
// ---- proposed (new) services drawn in: heavier solid lines in the colour of the service, with their size and material; fittings with the usual symbols, larger
const PSVC_SHORT = { 'water/main': 'WATER MAIN', 'water/conn': 'WATER PROPERTY SERVICE', 'sewer/main': 'SEWER', 'sewer/rising': 'SEWER RISING MAIN', 'sewer/conn': 'SEWER PROPERTY CONNECTION', 'storm/main': 'STORMWATER', 'power/main': 'UNDERGROUND POWER', 'ohpower/main': 'OVERHEAD POWER', 'comms/main': 'COMMUNICATIONS', 'comms/oh': 'OVERHEAD COMMUNICATIONS', 'gas/main': 'GAS MAIN', 'gas/conn': 'GAS PROPERTY SERVICE' };
function propSvcSvg(model, o, tf) {
  const L = (o.shapes || []).filter(s => s && s.psvc && s.pts && s.pts.length >= (s.type === 'circle' ? 1 : 2)); if (!L.length) return ''; const out = [], fs = 3.2 * TS * DES;
  for (const s of L) { const u = s.psvc, col = (UG[u.cat] || {}).color || '#000', lay = 'PR-SERVICES-' + String(u.cat).toUpperCase();
    if (s.type === 'circle') { const q = tf(s.pts[0][0], s.pts[0][1]), sy = ugSymbol(u.sym || 'io', 0, 0); out.push(`<g data-layer="${lay}" transform="translate(${f2(q[0])} ${f2(q[1])}) scale(1.4)"><path d="${sy.d}" fill="${sy.fill === 'none' ? 'none' : sy.fill || '#fff'}" stroke="${col}" stroke-width="0.35"/></g>`);
      if (u.label || u.note) out.push(`<text data-layer="${lay}" x="${f2(q[0] + 2.2)}" y="${f2(q[1] - 1.6)}" font-size="${f2(fs)}" fill="${col}" stroke="#fff" stroke-width="0.5" paint-order="stroke">${esc(String(u.label || u.note).toUpperCase())}</text>`); continue; }
    const P = s.pts.map(q => tf(q[0], q[1])), d = P.map((q, i) => (i ? 'L' : 'M') + f2(q[0]) + ' ' + f2(q[1])).join(''), conn = u.kind === 'conn', dash = u.kind === 'rising' || u.kind === 'oh' || u.cat === 'ohpower';
    out.push(`<path data-layer="${lay}" d="${d}" fill="none" stroke="${col}" stroke-width="${conn ? 0.45 : 0.75}" stroke-linejoin="round" stroke-linecap="round"${dash ? ' stroke-dasharray="4 1.5"' : ''}/>`);
    let bi = 1, bl = 0; for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (l > bl) { bl = l; bi = i; } }
    const t = 'PROPOSED ' + [(+u.dia ? u.dia + ' mm' : ''), u.mat || '', PSVC_SHORT[u.cat + '/' + u.kind] || ''].filter(Boolean).join(' ') + (u.note ? ' ' + String(u.note).toUpperCase() : '');
    if (!u.noLabel && bl > helvW(t, fs) + 4) { const a = P[bi - 1], b = P[bi]; let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; if (ang > 90 || ang < -90) ang += 180;
      out.push(`<text data-layer="${lay}" transform="translate(${f2((a[0] + b[0]) / 2)} ${f2((a[1] + b[1]) / 2)}) rotate(${f2(ang)})" y="${f2(-0.9)}" text-anchor="middle" font-size="${f2(fs)}" fill="${col}" stroke="#fff" stroke-width="0.5" paint-order="stroke">${esc(t)}</text>`); } }
  return `<g pointer-events="none">${out.join('')}</g>`;   // the shapes' own hit lines (under it) pick them up
}
// ---- earthworks pads and retaining walls. A pad is a polygon with a finished level at each vertex (flat by default); its surface is the triangulated levels inside it,
// and outside it a batter at 1 in N runs from its edge, down (fill) or up (cut), until it meets the existing ground. A retaining wall drawn along a pad edge stops the batter
// there; its height is the pad level less the existing ground beside it. The pads make a design surface (on its own, or laid over an imported one) for sections and cut / fill
function earclip(P) {   // triangles of a simple polygon: [[i, j, k] …]
  const n = P.length; if (n < 3) return []; let A = 0; for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; A += p[0] * q[1] - q[0] * p[1]; }
  const idx = []; for (let i = 0; i < n; i++) idx.push(A >= 0 ? i : n - 1 - i); const out = [], cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inT = (p, a, b, c) => cr(a, b, p) >= -1e-12 && cr(b, c, p) >= -1e-12 && cr(c, a, p) >= -1e-12;
  let guard = 0; while (idx.length > 3 && guard++ < 5000) { let cut = false;
    for (let k = 0; k < idx.length; k++) { const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length], a = P[i0], b = P[i1], c = P[i2]; if (cr(a, b, c) <= 1e-12) continue;
      let ok = true; for (const j of idx) { if (j === i0 || j === i1 || j === i2) continue; if (inT(P[j], a, b, c)) { ok = false; break; } } if (!ok) continue; out.push([i0, i1, i2]); idx.splice(k, 1); cut = true; break; }
    if (!cut) { for (let k = 1; k + 1 < idx.length; k++) out.push([idx[0], idx[k], idx[k + 1]]); return out; } }   // not simple: a fan
  if (idx.length === 3) out.push(idx.slice()); return out;
}
const padZ = s => { const n = s.pts.length, z = Array.isArray(s.z) ? s.z.slice(0, n) : []; const known = z.map(v => v != null && isFinite(+v)); if (!known.some(Boolean)) return z.map(() => +s.zc || 0);
  return z.map((v, i) => { if (known[i]) return +v; let a = i, b = i, da = 0, db = 0; do { a = (a + n - 1) % n; da++; } while (!known[a]); do { b = (b + 1) % n; db++; } while (!known[b]); return +z[a] + (+z[b] - +z[a]) * da / (da + db); }); };
const inPoly = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], q = P[j]; if ((a[1] > y) !== (q[1] > y) && x < (q[0] - a[0]) * (y - a[1]) / (q[1] - a[1]) + a[0]) c = !c; } return c; };
function padLevelAt(pad, x, y) {   // the pad's level at a point inside it (null outside)
  const P = pad.pts, Z = pad.zz || padZ(pad); if (!inPoly(P, x, y)) return null; const T = pad.tris || earclip(P);
  for (const [i, j, k] of T) { const a = P[i], b = P[j], c = P[k], d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-12) continue;
    const l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d, l3 = 1 - l1 - l2;
    if (l1 >= -1e-9 && l2 >= -1e-9 && l3 >= -1e-9) return l1 * Z[i] + l2 * Z[j] + l3 * Z[k]; }
  return Z.reduce((s2, v) => s2 + v, 0) / Z.length;
}
function padEdgeNear(pad, x, y) {   // the nearest point on the pad's edge: distance, the level there and the point
  const P = pad.pts, Z = pad.zz || padZ(pad); let best = null;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey || 1e-12; let t = ((x - a[0]) * ex + (y - a[1]) * ey) / L2; t = Math.max(0, Math.min(1, t));
    const px = a[0] + ex * t, py = a[1] + ey * t, d = Math.hypot(x - px, y - py); if (!best || d < best.d) best = { d, z: Z[i] + (Z[(i + 1) % P.length] - Z[i]) * t, p: [px, py] }; }
  return best;
}
// a pad as built: with rounded (filleted) corners its edge follows the curves – the outline as drawn, each point on it taking the pad's level there – so the top of the batter,
// the batter contours and the surface all follow the curved edge. A pad without fillets is returned as it is.
function padGeom(p) {
  if (!p || !hasFil(p)) return p; const E = effPts(p); if (!E || E.length < 3) return p; const Z0 = padZ(p), base = { pts: p.pts, zz: Z0, tris: earclip(p.pts) };
  const z = E.map(q => { const v = padLevelAt(base, q[0], q[1]); if (v != null) return +v.toFixed(4); const nb = padEdgeNear(base, q[0], q[1]); return nb ? +nb.z.toFixed(4) : Z0[0]; });
  return Object.assign({}, p, { pts: E, z, fr: null, orig: p.pts });
}
const distToPath = (P, x, y) => { let d = Infinity; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey || 1e-12; let t = ((x - a[0]) * ex + (y - a[1]) * ey) / L2; t = Math.max(0, Math.min(1, t)); d = Math.min(d, Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t)); } return d; };
