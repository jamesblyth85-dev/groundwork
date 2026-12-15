// ==============================================================================================================
// engine/21-overlay-import.js – Importing a proposed plan or survey: PDF and DXF read into simple primitives (lines, arcs, text, hatches) in their own coordinates; contours found in them.
// ==============================================================================================================
/* ----------------------------------------------------------------- proposed site plan overlay
   An imported PDF or DXF is kept as a list of simple primitives in its own (local, y up) coordinates:
     { k:'p', P:[[x,y]..], c:closed, col:'#rrggbb', w:mm, lay, hatch? }   a line / polyline
     { k:'f', L:[ring..], col, a:0-1, hatch:true, lay }                  a filled area or hatch (even-odd)
     { k:'t', x, y, h, r:radians, s, col, al:'l'|'c'|'r', va:'b'|'m'|'t', lay }   text (h = cap height)
   The overlay's transform T = { s, r, tx, ty } maps local to ground:  g = t + s * R(r) * p                              */
const OV_HAIR = 0.18;
function ovHex(r, g, b) { const h = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'); return '#' + h(r) + h(g) + h(b); }
function ovHsv(h, s, v) { const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c; const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return ovHex((r + m) * 255, (g + m) * 255, (b + m) * 255); }
function aciRgb(n) {   // AutoCAD index colour on a white page (7 = black; very light colours are darkened a little)
  n = Math.abs(n | 0);
  if (n === 7 || n === 0) return '#000000';
  const base = { 1: '#ff0000', 2: '#d4a800', 3: '#00a000', 4: '#00a8b0', 5: '#0000ff', 6: '#d000d0', 8: '#808080', 9: '#b0b0b0' }; if (base[n]) return base[n];
  if (n >= 250) return ['#333333', '#5b5b5b', '#848484', '#adadad', '#d6d6d6', '#bbbbbb'][n - 250] || '#000000';
  if (n >= 10 && n <= 249) { const hue = Math.floor((n - 10) / 10) * 15, k = (n - 10) % 10, V = [1, 0.65, 0.5, 0.3, 0.15][k >> 1]; return ovHsv(hue, k % 2 ? 0.5 : 1, V); }
  return '#000000';
}
function ovArcPts(a, b, bulge) {   // the points between two vertices joined by a bulge arc (not including a, including b)
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy); if (!bulge || d < 1e-12) return [b];
  const ang = 4 * Math.atan(bulge), R = d / (2 * Math.sin(Math.abs(ang) / 2)), h = R * Math.cos(Math.abs(ang) / 2) * Math.sign(bulge);   // the centre is off the chord: to the left for a positive (counter-clockwise) bulge
  const ctr = [(a[0] + b[0]) / 2 - dy / d * h, (a[1] + b[1]) / 2 + dx / d * h];
  const a0 = Math.atan2(a[1] - ctr[1], a[0] - ctr[0]), n = Math.max(2, Math.ceil(Math.abs(ang) / (Math.PI / 24))), out = [];
  for (let i = 1; i < n; i++) { const t = a0 + ang * i / n; out.push([ctr[0] + R * Math.cos(t), ctr[1] + R * Math.sin(t)]); }
  out.push(b); return out;
}
function ovArc(c, r, a0, a1, ccw) {   // points on an arc, angles in radians
  let sw = ccw ? a1 - a0 : a0 - a1; while (sw <= 1e-9) sw += 2 * Math.PI; while (sw > 2 * Math.PI + 1e-9) sw -= 2 * Math.PI;
  const n = Math.max(4, Math.ceil(sw / (Math.PI / 36))), out = [];
  for (let i = 0; i <= n; i++) { const t = a0 + (ccw ? 1 : -1) * sw * i / n; out.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]); }
  return out;
}
function ovSplinePts(deg, knots, cps) {   // uniform sampling of a B-spline by de Boor
  const n = cps.length - 1; if (n < deg || knots.length < n + deg + 2) return cps;
  const lo = knots[deg], hi = knots[n + 1], out = [], N = Math.max(24, cps.length * 8);
  for (let i = 0; i <= N; i++) {
    const u = i === N ? hi - 1e-9 * (hi - lo) : lo + (hi - lo) * i / N; let k = deg; while (k < n && u >= knots[k + 1]) k++;
    const d = []; for (let j = 0; j <= deg; j++) d.push(cps[j + k - deg].slice());
    for (let r = 1; r <= deg; r++) for (let j = deg; j >= r; j--) { const den = knots[j + 1 + k - r] - knots[j + k - deg]; const al = den ? (u - knots[j + k - deg]) / den : 0; d[j] = [(1 - al) * d[j - 1][0] + al * d[j][0], (1 - al) * d[j - 1][1] + al * d[j][1]]; }
    out.push(d[deg]);
  }
  return out;
}
const ovMul = (A, B) => [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3], A[4] * B[0] + A[5] * B[2] + B[4], A[4] * B[1] + A[5] * B[3] + B[5]];   // A then B (row-vector convention): x' = a x + c y + e
const ovApply = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];

// ---- DXF reader (ASCII DXF: lines, polylines, circles, arcs, ellipses, splines, text, hatches, solids and block inserts)
function parseDxf(text) {
  if (/^\s*AutoCAD Binary DXF/.test(text.slice(0, 40))) throw new Error('That is a binary DXF. Save it from CAD as an ASCII DXF (or export a PDF instead).');
  const t0 = text.replace(/^\uFEFF/, ''), L = (t0.indexOf('\n') >= 0 ? t0.split('\n') : t0.split('\r')).map(l => l.replace(/\r+$/, '')), recs = []; let cur = null, sec = '';   // Windows, Unix or old Mac line endings (and stray extra carriage returns)   // Windows, Unix or old Mac line endings
  for (let i = 0; i + 1 < L.length; i += 2) {
    const c = parseInt(L[i], 10), v = L[i + 1].replace(/\s+$/, ''); if (isNaN(c)) continue;
    if (c === 0) { cur = { t: v, g: [], sec }; recs.push(cur); if (v === 'SECTION') sec = '?'; else if (v === 'ENDSEC') sec = ''; }
    else if (cur) { cur.g.push([c, v]); if (cur.t === 'SECTION' && c === 2 && sec === '?') { sec = v; cur.sec = v; } }
  }
  let insunits = 0; for (const r of recs) if (r.t === 'SECTION' && r.sec === 'HEADER') { const g = r.g; for (let i = 0; i < g.length; i++) if (g[i][0] === 9 && g[i][1] === '$INSUNITS' && g[i + 1]) insunits = +g[i + 1][1] || 0; }
  const layers = {};
  for (const r of recs) if (r.t === 'LAYER' && r.sec === 'TABLES') {
    const o = { col: '#000000', off: false, lw: 0 }; let name = '', flags = 0, aci = 7, tc = null, lw = 0;
    for (const [c, v] of r.g) { if (c === 2) name = v; else if (c === 70) flags = +v; else if (c === 62) aci = +v; else if (c === 420) tc = +v; else if (c === 370) lw = +v; }
    o.off = !!(flags & 1) || aci < 0; o.col = tc != null && tc >= 0 ? ovHex((tc >> 16) & 255, (tc >> 8) & 255, tc & 255) : aciRgb(aci); o.lw = lw > 0 ? lw / 100 : 0; layers[name] = o;
  }
  // group the records of the BLOCKS and ENTITIES sections into entity lists (POLYLINE takes its VERTEX records)
  const blocks = {}, ents = []; let curB = null;
  const take = (list, i, out) => {
    const r = list[i];
    if (r.t === 'POLYLINE') { const e = { t: 'POLYLINE', g: r.g, v: [] }; let j = i + 1; while (j < list.length && list[j].t === 'VERTEX') { e.v.push(list[j].g); j++; } if (j < list.length && list[j].t === 'SEQEND') j++; out.push(e); return j; }
    out.push(r); return i + 1;
  };
  for (let i = 0; i < recs.length;) {
    const r = recs[i];
    if (r.sec === 'BLOCKS') {
      if (r.t === 'BLOCK') { let name = '', bx = 0, by = 0; for (const [c, v] of r.g) { if (c === 2 && !name) name = v; else if (c === 10) bx = +v; else if (c === 20) by = +v; } curB = { name, bx, by, ents: [] }; blocks[name] = curB; i++; continue; }
      if (r.t === 'ENDBLK') { curB = null; i++; continue; }
      if (curB && r.t !== 'SECTION' && r.t !== 'ENDSEC') { i = take(recs, i, curB.ents); continue; }
    } else if (r.sec === 'ENTITIES' && r.t !== 'SECTION' && r.t !== 'ENDSEC') { i = take(recs, i, ents); continue; }
    i++;
  }
  const prims = [], faces3d = []; let guard = 0;
  const G = (e, c, d) => { for (const x of e.g) if (x[0] === c) return x[1]; return d; };
  const num = (e, c, d) => { const v = G(e, c, null); return v == null ? d : +v; };
  const cleanTxt = s => String(s || '').replace(/\\P/g, '\n').replace(/\\[A-Za-z][^;\\]*;/g, '').replace(/\\~/g, ' ').replace(/[{}]/g, '').replace(/\\\\/g, '\\').replace(/%%[cC]/g, '⌀').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[uUoO]/g, '');
  function walk(list, M, ctx, depth) {
    for (const e of list) {
      if (++guard > 3e6) return;
      if (num(e, 67, 0) === 1 && !ctx.paper) continue;   // paper space (used only when the model space is empty)
      if (ctx.paper && (e.t === 'VIEWPORT' || e.t === 'OLE2FRAME' || e.t === 'IMAGE')) continue;
      let lay = G(e, 8, '0'); if (lay === '0' && ctx.lay) lay = ctx.lay;
      const LY = layers[lay] || { col: '#000000', off: false, lw: 0 }; if (LY.off || /^defpoints$/i.test(lay)) continue;
      const tcv = num(e, 420, null), aci = num(e, 62, 256);
      const colour = tcv != null && tcv >= 0 ? ovHex((tcv >> 16) & 255, (tcv >> 8) & 255, tcv & 255) : aci === 256 || aci === undefined ? LY.col : aci === 0 ? (ctx.col || LY.col) : aciRgb(aci);
      const lwv = num(e, 370, -1), w = lwv > 0 ? Math.min(0.7, Math.max(0.1, lwv / 100)) : LY.lw > 0 ? Math.min(0.7, Math.max(0.1, LY.lw)) : OV_HAIR;
      const ext = num(e, 230, 1) < 0 ? -1 : 1, X = (x, y) => ovApply(M, ext * x, y), wt = lwv > 0 ? lwv / 100 : LY.lw > 0 ? LY.lw : 0.25;
      const flatZ = zs => { zs = zs.filter(v => isFinite(v)); if (!zs.length) return null; let lo = Infinity, hi = -Infinity; for (const v of zs) { if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo <= 1e-6 * Math.max(1, Math.abs(hi)) && Math.abs(hi) > 1e-9 ? (lo + hi) / 2 : null; };   // the level of a line, if all of it is at one level (a contour)
      const P = (pts, closed, z) => { if (pts.length >= 2) { const pr = { k: 'p', P: pts.map(q => X(q[0], q[1])), c: !!closed, col: colour, w, wt, lay }; if (z != null) pr.z = z; prims.push(pr); } };
      try { switch (e.t) {
        case 'LINE': P([[num(e, 10, 0), num(e, 20, 0)], [num(e, 11, 0), num(e, 21, 0)]], false, flatZ([num(e, 30, 0), num(e, 31, 0)])); break;
        case 'LWPOLYLINE': {
          const vs = []; let cv = null;
          for (const [c, v] of e.g) { if (c === 10) { cv = [+v, 0, 0]; vs.push(cv); } else if (c === 20 && cv) cv[1] = +v; else if (c === 42 && cv) cv[2] = +v; }
          const closed = (num(e, 70, 0) & 1) === 1, pts = []; if (!vs.length) break; pts.push([vs[0][0], vs[0][1]]);
          const n = vs.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = vs[i], b = vs[(i + 1) % n]; for (const q of ovArcPts([a[0], a[1]], [b[0], b[1]], a[2])) pts.push(q); }
          if (closed && pts.length > 1) pts.pop(); P(pts, closed, flatZ([num(e, 38, 0)])); break;
        }
        case 'POLYLINE': {
          if (num(e, 70, 0) & (16 | 32 | 64)) break;   // 3D meshes
          const vs = e.v.map(g => { const o = { x: 0, y: 0, b: 0, fl: 0 }; for (const [c, v] of g) { if (c === 10) o.x = +v; else if (c === 20) o.y = +v; else if (c === 42) o.b = +v; else if (c === 70) o.fl = +v; else if (c === 30) o.z = +v; } return o; }).filter(v => !(v.fl & 16));
          const closed = (num(e, 70, 0) & 1) === 1, pts = []; if (!vs.length) break; pts.push([vs[0].x, vs[0].y]);
          const n = vs.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = vs[i], b = vs[(i + 1) % n]; for (const q of ovArcPts([a.x, a.y], [b.x, b.y], a.b)) pts.push(q); }
          if (closed && pts.length > 1) pts.pop(); P(pts, closed, flatZ(vs.map(v => v.z != null ? v.z : num(e, 30, 0)))); break;
        }
        case 'CIRCLE': { const c = [num(e, 10, 0), num(e, 20, 0)], r = num(e, 40, 0); if (r > 0) { const pts = ovArc(c, r, 0, 2 * Math.PI, true); pts.pop(); P(pts, true); } break; }
        case 'ARC': { const c = [num(e, 10, 0), num(e, 20, 0)], r = num(e, 40, 0); if (r > 0) P(ovArc(c, r, num(e, 50, 0) * Math.PI / 180, num(e, 51, 360) * Math.PI / 180, true), false); break; }
        case 'ELLIPSE': {
          const c = [num(e, 10, 0), num(e, 20, 0)], mj = [num(e, 11, 1), num(e, 21, 0)], ra = num(e, 40, 1), t0 = num(e, 41, 0), t1 = num(e, 42, 2 * Math.PI), mn = [-mj[1] * ra, mj[0] * ra], pts = [];
          let sw = t1 - t0; while (sw <= 1e-9) sw += 2 * Math.PI; const n = Math.max(12, Math.ceil(sw / (Math.PI / 36)));
          for (let i = 0; i <= n; i++) { const t = t0 + sw * i / n; pts.push([c[0] + Math.cos(t) * mj[0] + Math.sin(t) * mn[0], c[1] + Math.cos(t) * mj[1] + Math.sin(t) * mn[1]]); }
          const closedE = sw >= 2 * Math.PI - 1e-6; if (closedE) pts.pop(); P(pts, closedE); break;
        }
        case 'SPLINE': {
          const cps = [], fit = [], knots = [], zsp = []; let cc = null, ff = null;
          for (const [c, v] of e.g) { if (c === 10) { cc = [+v, 0]; cps.push(cc); } else if (c === 20 && cc) cc[1] = +v; else if (c === 11) { ff = [+v, 0]; fit.push(ff); } else if (c === 21 && ff) ff[1] = +v; else if (c === 40) knots.push(+v); else if (c === 30) zsp.push(+v); }
          const deg = num(e, 71, 3); P(cps.length > deg ? ovSplinePts(deg, knots, cps) : fit.length > 1 ? fit : cps, (num(e, 70, 0) & 1) === 1, flatZ(zsp)); break;
        }
        case '3DFACE': { const q = [0, 1, 2, 3].map(i => X(num(e, 10 + i, 0), num(e, 20 + i, 0))); faces3d.push({ q, col: colour, lay }); break; }   // a TIN: kept apart (drawn only if the drawing has nothing else)
        case 'SOLID': case 'TRACE': {
          const q = [0, 1, 2, 3].map(i => [num(e, 10 + i, 0), num(e, 20 + i, 0)]), ring = [q[0], q[1], q[3], q[2]].filter((p, i, a) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
          if (ring.length >= 3) prims.push({ k: 'f', L: [ring.map(p => X(p[0], p[1]))], col: colour, a: 1, hatch: true, lay }); break;
        }
        case 'HATCH': {
          const loops = []; let nl = 0, idx = 0; const g = e.g;
          // walk the groups: 91 = number of loops, then per loop 92 (type flags) and its edges
          while (idx < g.length && g[idx][0] !== 91) idx++; nl = idx < g.length ? +g[idx][1] : 0; idx++;
          for (let li = 0; li < nl && idx < g.length; li++) {
            while (idx < g.length && g[idx][0] !== 92) idx++; if (idx >= g.length) break; const fl = +g[idx][1]; idx++; const ring = [];
            if (fl & 2) {   // polyline loop
              let hasB = 0, nv = 0; while (idx < g.length && g[idx][0] !== 93) { if (g[idx][0] === 72) hasB = +g[idx][1]; idx++; } nv = idx < g.length ? +g[idx][1] : 0; idx++;
              const vs = []; let k = 0; while (k < nv && idx < g.length) { if (g[idx][0] === 10) { const vv = [+g[idx][1], 0, 0]; if (g[idx + 1] && g[idx + 1][0] === 20) vv[1] = +g[idx + 1][1]; idx += 2; if (hasB && g[idx] && g[idx][0] === 42) { vv[2] = +g[idx][1]; idx++; } vs.push(vv); k++; } else idx++; }
              for (let i = 0; i < vs.length; i++) { const a = vs[i], b = vs[(i + 1) % vs.length]; ring.push([a[0], a[1]]); if (a[2]) for (const q of ovArcPts([a[0], a[1]], [b[0], b[1]], a[2]).slice(0, -1)) ring.push(q); }
            } else {
              let ne = 0; while (idx < g.length && g[idx][0] !== 93) idx++; ne = idx < g.length ? +g[idx][1] : 0; idx++;
              for (let ei = 0; ei < ne && idx < g.length; ei++) {
                while (idx < g.length && g[idx][0] !== 72) idx++; if (idx >= g.length) break; const et = +g[idx][1]; idx++; const gv = {}; const stop = new Set([72, 97, 75, 76, 91, 92]);
                while (idx < g.length && !stop.has(g[idx][0]) && g[idx][0] !== 93) { const c = g[idx][0]; (gv[c] = gv[c] || []).push(+g[idx][1]); idx++; }
                if (et === 1) { ring.push([gv[10][0], gv[20][0]]); ring.push([gv[11][0], gv[21][0]]); }
                else if (et === 2) { const ccw = gv[73] ? gv[73][0] !== 0 : true; for (const q of ovArc([gv[10][0], gv[20][0]], gv[40][0], gv[50][0] * Math.PI / 180, gv[51][0] * Math.PI / 180, ccw)) ring.push(q); }
                else if (et === 3) { const c = [gv[10][0], gv[20][0]], mj = [gv[11][0], gv[21][0]], ra = gv[40][0], t0 = gv[50][0] * Math.PI / 180, t1 = gv[51][0] * Math.PI / 180, mn = [-mj[1] * ra, mj[0] * ra]; let sw = t1 - t0; while (sw <= 1e-9) sw += 2 * Math.PI; for (let i = 0; i <= 24; i++) { const t = t0 + sw * i / 24; ring.push([c[0] + Math.cos(t) * mj[0] + Math.sin(t) * mn[0], c[1] + Math.cos(t) * mj[1] + Math.sin(t) * mn[1]]); } }
                else if (et === 4) { const xs = gv[10] || [], ys = gv[20] || [], cps = xs.map((x, i) => [x, ys[i]]); for (const q of ovSplinePts(gv[94] ? gv[94][0] : 3, gv[40] || [], cps)) ring.push(q); }
              }
            }
            // skip source-object handles (330) of the loop
            const clean = ring.filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-9); if (clean.length >= 3) loops.push(clean.map(p => X(p[0], p[1])));
          }
          if (loops.length) prims.push({ k: 'f', L: loops, col: colour, a: num(e, 70, 0) === 1 ? 1 : 0.35, hatch: true, lay });
          break;
        }
        case 'TEXT': case 'ATTRIB': case 'MTEXT': case 'ATTDEF': {
          if (e.t === 'ATTDEF' && depth > 0) break;   // attribute definitions inside a block only show through the attributes of its inserts
          const atag = e.t === 'ATTRIB' || e.t === 'ATTDEF' ? G(e, 2, '') : ''; if (atag && (num(e, 70, 0) & 1)) break;   // an invisible attribute
          const mt = e.t === 'MTEXT', s = cleanTxt(mt ? e.g.filter(x => x[0] === 3).map(x => x[1]).join('') + G(e, 1, '') : G(e, 1, '')); if (!s.trim() && !atag) break;
          const hh = num(e, 40, 0) || 2.5, h1 = hh * Math.hypot(M[2], M[3]);
          let rot = num(e, 50, 0) * Math.PI / 180; if (mt && G(e, 11, null) != null) rot = Math.atan2(num(e, 21, 0), num(e, 11, 1));
          const ha = num(e, 72, 0), va = num(e, 73, 0), at = num(e, 71, 1); let al = 'l', vq = 'b', px = num(e, 10, 0), py = num(e, 20, 0);
          if (mt) { al = at % 3 === 1 ? 'l' : at % 3 === 2 ? 'c' : 'r'; vq = at <= 3 ? 't' : at <= 6 ? 'm' : 'b'; }
          else { al = ha === 0 || ha === 3 || ha === 5 ? 'l' : ha === 1 || ha === 4 ? 'c' : 'r'; vq = va === 3 ? 't' : va === 2 ? 'm' : 'b'; if ((ha || va) && G(e, 11, null) != null && ha !== 5 && ha !== 3) { px = num(e, 11, px); py = num(e, 21, py); } }
          const o = X(px, py), ang = Math.atan2(M[1], M[0]) + rot;
          const raw = G(e, 1, ''); prims.push(Object.assign({ k: 't', x: o[0], y: o[1], h: h1, r: ang, s, col: colour, al, va: vq, lay }, atag ? { tag: atag } : {}, /\{[^}]*\}/.test(raw) ? { raw: raw.replace(/\\[A-Za-z][^;\\]*;/g, '') } : {})); break;
        }
        case 'INSERT': case 'DIMENSION': {
          const bn = G(e, 2, ''), B = blocks[bn]; if (!B || depth > 8) break;
          const sx = e.t === 'INSERT' ? num(e, 41, 1) : 1, sy = e.t === 'INSERT' ? num(e, 42, sx) : 1, rot = e.t === 'INSERT' ? num(e, 50, 0) * Math.PI / 180 : 0, ix = e.t === 'INSERT' ? num(e, 10, 0) : 0, iy = e.t === 'INSERT' ? num(e, 20, 0) : 0;
          const co = Math.cos(rot), si = Math.sin(rot), cols = Math.max(1, num(e, 70, 1)), rows = Math.max(1, num(e, 71, 1)), dc = num(e, 44, 0), dr = num(e, 45, 0);
          for (let rr = 0; rr < Math.min(rows, 50); rr++) for (let cc2 = 0; cc2 < Math.min(cols, 50); cc2++) {
            // block point p -> (p - base) scaled, rotated, moved to the insert point (array offsets are along the block's rotated axes)
            const ox = ix + (co * cc2 * dc - si * rr * dr), oy = iy + (si * cc2 * dc + co * rr * dr);
            const m1 = [sx * co, sx * si, -sy * si, sy * co, ox - (sx * co * B.bx - sy * si * B.by), oy - (sx * si * B.bx + sy * co * B.by)];
            walk(B.ents, ovMul(m1, M), { lay: lay, col: colour }, depth + 1);
          }
          break;
        }
        default: break;
      } } catch (err) { /* one entity that cannot be read is skipped, not the whole file */ }
    }
  }
  walk(ents, [1, 0, 0, 1, 0, 0], {}, 0);
  let paperOnly = false; if (!prims.length) { walk(ents, [1, 0, 0, 1, 0, 0], { paper: true }, 0); if (!prims.length) for (const k in blocks) if (/^\*paper_space/i.test(k)) { walk(blocks[k].ents, [1, 0, 0, 1, 0, 0], { paper: true }, 0); if (prims.length) break; } paperOnly = prims.length > 0; }   // everything drawn in a layout (paper space): use that, in sheet units
  if (!prims.length && faces3d.length) {   // only 3D faces (a design surface or a survey TIN from Civil 3D): draw the triangle edges (just the outline of a big one) so it can be seen and placed
    const K = p => Math.round(p[0] * 1000) + ',' + Math.round(p[1] * 1000), cnt = new Map(), all = faces3d.length <= 5000;
    for (const f of faces3d) { const r = f.q.filter((p, i, a) => i === 0 || K(p) !== K(a[i - 1])); if (r.length > 2 && K(r[r.length - 1]) === K(r[0])) r.pop(); for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], ka = K(a), kb = K(b); if (ka === kb) continue; const k = ka < kb ? ka + '|' + kb : kb + '|' + ka, c = cnt.get(k); if (c) c.n++; else cnt.set(k, { n: 1, a, b, col: f.col, lay: f.lay }); } }
    for (const c of cnt.values()) if (all || c.n === 1) prims.push({ k: 'p', P: [c.a, c.b], c: false, col: c.n === 1 ? c.col : '#9a9a9a', w: c.n === 1 ? 0.25 : 0.1, wt: 0, lay: c.lay, tin: true });
  }
  const doc = { type: 'dxf', paperOnly, prims, units: ({ 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1, 7: 1000, 14: 0.1, 13: 1e-6 })[insunits] || 0 };
  ovFindContours(doc);
  return ovFinish(doc);
}


// ---- contours on an imported DXF: lines that sit at one level (and are on a layer with several levels, or a layer named for contours) are the contours. They can be switched off, coloured on their own, and used as the site levels.
function ovFindContours(doc) {
  const by = new Map();
  for (const p of doc.prims) if (p.k === 'p' && p.z != null && !p.hatch) { let a = by.get(p.lay); if (!a) by.set(p.lay, a = { n: 0, lv: new Set() }); a.n++; a.lv.add(Math.round(p.z * 1000) / 1000); }
  const NAME = /cont|elev|\brl\b|level|topo|surf/i, lays = new Set();
  for (const [lay, a] of by) if (a.n >= 3 && (a.lv.size >= 3 || (a.lv.size >= 2 && NAME.test(lay)))) lays.add(lay);
  if (!lays.size) { doc.cont = null; return; }
  const lv = new Set(); let n = 0;
  for (const p of doc.prims) {
    if (p.k === 'p' && p.z != null && lays.has(p.lay)) { p.ct = true; lv.add(Math.round(p.z * 1000) / 1000); n++; }
    else if (p.k === 't' && p.lay && (lays.has(p.lay) || [...lays].some(l => p.lay.toUpperCase().startsWith(l.toUpperCase())) || /cont/i.test(p.lay))) p.ct = true;   // the contour labels go with them
  }
  const z = [...lv].sort((a, b) => a - b), mx = Math.max(Math.abs(z[0]), Math.abs(z[z.length - 1]));
  doc.cont = { layers: [...lays], n, zmin: z[0], zmax: z[z.length - 1], levels: z.length, mmAuto: mx > 1700 };   // no site in Queensland is higher than that in metres, so a bigger number is millimetres
}
const ovCtText = (p, ov) => { const t = String(p.s); if (!p.ct || ovContScale(ov) === 1 || !/^\s*-?\d+(\.\d+)?\s*$/.test(t)) return t; return String(+(parseFloat(t) * 0.001).toFixed(3)); };   // a contour label that is just a level in millimetres is shown in metres
const ovContScale = (ov) => { const c = ov && ov.doc && ov.doc.cont; if (!c) return 1; const u = ov.contUnit || 'auto'; return u === 'mm' || (u === 'auto' && c.mmAuto) ? 0.001 : 1; };
function ovContInfo(ov) {
  const c = ov && ov.doc && ov.doc.cont; if (!c) return '';
  const k = ovContScale(ov), lo = c.zmin * k, hi = c.zmax * k, u = (ov.contUnit || 'auto') === 'auto' ? (c.mmAuto ? ' (levels read as mm, e.g. ' + c.zmax + ' = ' + (c.zmax * 0.001).toFixed(3) + ' m)' : '') : '';
  return c.n + ' contour line' + (c.n === 1 ? '' : 's') + ' at ' + c.levels + ' level' + (c.levels === 1 ? '' : 's') + ', ' + (+lo.toFixed(3)) + ' to ' + (+hi.toFixed(3)) + ' m' + u + '.';
}
const ovNearAci = (hex, dflt) => { if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return dflt; const rgb = [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16)); let bd = 1e9, aci = dflt; for (const [n, c] of [[1, [255, 0, 0]], [2, [255, 255, 0]], [3, [0, 255, 0]], [4, [0, 255, 255]], [5, [0, 0, 255]], [6, [255, 0, 255]], [7, [0, 0, 0]], [30, [255, 127, 0]]]) { const d = (rgb[0] - c[0]) ** 2 + (rgb[1] - c[1]) ** 2 + (rgb[2] - c[2]) ** 2; if (d < bd) { bd = d; aci = n; } } return aci; };
// the imported contours as the site contours, over the extent of the imported plan; the public contours stay outside it. Cached while nothing changes.
function ovSiteCont(model, ov, pubOver) {   // pubOver: other GIS contours to merge with (a wider area, for a catchment); not cached
  const c = ov.doc && ov.doc.cont; if (!c || !ov.doc.prims) return null;
  const T = ov.T, k = ovContScale(ov), pub = pubOver || model._contPub;
  const key = [T.s, T.r, T.tx, T.ty, k, ov.crop ? ov.crop.map(p => p[0].toFixed(3) + ',' + p[1].toFixed(3)).join(';') : '', ov.doc.prims.length, pub && pub.feats ? pub.feats.length : 0].join('|');
  if (!pubOver && ov._sc && ov._sc.key === key && ov._sc.doc === ov.doc && ov._sc.pub === pub) return ov._sc.cont;
  const P = ov.doc.prims.filter(p => p.ct && p.k === 'p' && p.z != null);
  let x0 = 1e300, y0 = 1e300, x1 = -1e300, y1 = -1e300; for (const p of P) for (const q of p.P) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
  if (ov.crop && ov.crop.length >= 3) { const xs = ov.crop.map(p => p[0]), ys = ov.crop.map(p => p[1]); x0 = Math.max(x0, Math.min(...xs)); x1 = Math.min(x1, Math.max(...xs)); y0 = Math.max(y0, Math.min(...ys)); y1 = Math.min(y1, Math.max(...ys)); }
  if (!(x1 > x0 && y1 > y0)) { ov._sc = { key, doc: ov.doc, pub, cont: null }; return null; }
  const R = { x0, y0, x1, y1 }, byLv = new Map(), feats = [];
  for (const p of P) {
    const z = Math.round(p.z * k * 1000) / 1000;
    for (const piece of clipLine(p.c ? p.P.concat([p.P[0]]) : p.P, R)) { if (piece.length < 2) continue; let a = byLv.get(z); if (!a) byLv.set(z, a = []); a.push(piece.map(q => ovToGround(T, q[0], q[1]))); }
  }
  for (const [z, paths] of byLv) feats.push({ attributes: { elevation_m: z }, geometry: { paths }, imported: true });
  // the area the survey covers: shrink-wrapped round its contours (not their bounding box), so the GIS contours carry on right up to the survey's edge.
  // The contours are drawn on a grid, the gaps between their ends along the edge are bridged (dilate), everything the outside cannot reach is inside
  // (so the space between contours is filled), then the bridge is taken back (erode). Kept as a mask in the drawing's own units.
  const ext = Math.max(x1 - x0, y1 - y0), gc = ext / 400, gW = Math.ceil((x1 - x0) / gc) + 3, gH = Math.ceil((y1 - y0) / gc) + 3, gx0 = x0 - gc, gy0 = y0 - gc, M = new Uint8Array(gW * gH);
  const ends = []; for (const p of P) { if (!p.c) ends.push({ q: p.P[0], p }, { q: p.P[p.P.length - 1], p }); }
  let rho = 0; if (ends.length >= 4) { const dd = []; for (const e of ends) { let b = 1e300; for (const f of ends) if (f.p !== e.p) { const d = Math.hypot(f.q[0] - e.q[0], f.q[1] - e.q[1]); if (d < b) b = d; } if (b < 1e299) dd.push(b); } dd.sort((a, b) => a - b); rho = dd[Math.floor(dd.length * 0.9)] * 0.6; }
  rho = Math.min(Math.max(rho, gc * 2), ext * 0.15); const rC = Math.ceil(rho / gc);
  for (const p of P) { const pts = p.c ? p.P.concat([p.P[0]]) : p.P; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / (gc * 0.5))); for (let j = 0; j <= n; j++) { const gx = Math.floor((a[0] + (b[0] - a[0]) * j / n - gx0) / gc), gy = Math.floor((a[1] + (b[1] - a[1]) * j / n - gy0) / gc); if (gx >= 0 && gy >= 0 && gx < gW && gy < gH) M[gy * gW + gx] = 1; } } }
  const dist = (src, val) => {   // chamfer distance (in cells) to the cells where src === val
    const D = new Float32Array(gW * gH); for (let i = 0; i < D.length; i++) D[i] = src[i] === val ? 0 : 1e9;
    for (let y = 0; y < gH; y++) for (let x = 0; x < gW; x++) { const i = y * gW + x; let v = D[i]; if (!v) continue; if (x > 0) v = Math.min(v, D[i - 1] + 1); if (y > 0) { v = Math.min(v, D[i - gW] + 1); if (x > 0) v = Math.min(v, D[i - gW - 1] + 1.414); if (x < gW - 1) v = Math.min(v, D[i - gW + 1] + 1.414); } D[i] = v; }
    for (let y = gH - 1; y >= 0; y--) for (let x = gW - 1; x >= 0; x--) { const i = y * gW + x; let v = D[i]; if (!v) continue; if (x < gW - 1) v = Math.min(v, D[i + 1] + 1); if (y < gH - 1) { v = Math.min(v, D[i + gW] + 1); if (x < gW - 1) v = Math.min(v, D[i + gW + 1] + 1.414); if (x > 0) v = Math.min(v, D[i + gW - 1] + 1.414); } D[i] = v; }
    return D;
  };
  const D1 = dist(M, 1), Dil = new Uint8Array(gW * gH); for (let i = 0; i < Dil.length; i++) Dil[i] = D1[i] <= rC ? 1 : 0;
  const out = new Uint8Array(gW * gH), stk = []; for (let x = 0; x < gW; x++) for (const y of [0, gH - 1]) stk.push(y * gW + x); for (let y = 0; y < gH; y++) for (const x of [0, gW - 1]) stk.push(y * gW + x);
  while (stk.length) { const i = stk.pop(); if (out[i] || Dil[i]) continue; out[i] = 1; const x = i % gW, y = (i - x) / gW; if (x > 0) stk.push(i - 1); if (x < gW - 1) stk.push(i + 1); if (y > 0) stk.push(i - gW); if (y < gH - 1) stk.push(i + gW); }
  const D2 = dist(out, 1), inM = new Uint8Array(gW * gH); for (let i = 0; i < inM.length; i++) inM[i] = !out[i] && D2[i] > rC ? 1 : 0;   // inside, less the bridge (and never outside the contours themselves)
  for (let i = 0; i < inM.length; i++) if (M[i]) inM[i] = 1;
  const inSurvey = (lx, ly) => { const gx = Math.floor((lx - gx0) / gc), gy = Math.floor((ly - gy0) / gc); return gx >= 0 && gy >= 0 && gx < gW && gy < gH && inM[gy * gW + gx] === 1; };
  const zs = [...byLv.keys()].sort((a, b) => a - b), cnt = new Map(); for (let i = 1; i < zs.length; i++) { const d = Math.round((zs[i] - zs[i - 1]) * 1000) / 1000; if (d > 0) cnt.set(d, (cnt.get(d) || 0) + 1); }
  let iv = 0, best = 0; for (const [d, n] of cnt) if (n > best || (n === best && d < iv)) { best = n; iv = d; }
  if (pub && pub.feats) for (const f of pub.feats) {   // the public contours, with the part inside the imported extent taken out
    const paths = [];
    for (const path of f.geometry.paths || []) {
      let cur = null; const stepG = gc * T.s * 0.5;
      for (let i = 0; i < path.length; i++) {   // walked in short steps, so a line is cut right at the edge of the survey
        const a = path[i], b = path[i + 1] || null, n = b ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / stepG)) : 1;
        for (let j = 0; j < n; j++) { const q = b ? [a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n] : a, l = ovToLocal(T, q[0], q[1]); if (inSurvey(l[0], l[1])) { cur = null; continue; } if (!cur) { cur = []; paths.push(cur); } cur.push(q); }
      }
    }
    const keep = paths.filter(p => p.length >= 2); if (keep.length) { feats.push({ attributes: f.attributes, geometry: { paths: keep } }); }
  }
  const cont = { feats, interval: iv || (pub && pub.interval) || 1, imported: true, pubInterval: pub && pub.interval, extent: R, covers: (x, y) => { const l = ovToLocal(T, x, y); return inSurvey(l[0], l[1]); } };
  if (!pubOver) ov._sc = { key, doc: ov.doc, pub, cont }; return cont;
}
const ovList = o => (o && (Array.isArray(o.overlays) ? o.overlays : o.overlay ? [o.overlay] : [])).filter(v => v && v.doc);   // the overlays on the plan, bottom first
function applyOvCont(model, ov) {   // called before drawing and exporting: the site contours are the imported ones while the person has chosen that
  if (!model || model.locality) return;
  if (model._contPub === undefined) model._contPub = model.cont || null;
  const want = ov && ov.doc && ov.doc.cont ? ovSiteCont(model, ov) : null;   // ov: the overlay chosen as the survey, while survey contours are switched on
  model.cont = want || model._contPub;
}
