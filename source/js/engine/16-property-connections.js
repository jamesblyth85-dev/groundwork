// ==============================================================================================================
// engine/16-property-connections.js – Property connections: the sewer and water connection points into the site, their notes and leader lines.
// ==============================================================================================================
// ---- property connections: the pipe diameter label, and a leader note for each connection point into the subject site
const connOn = (cat, it, a) => !!it.thin && (cat === 'sewer' || cat === 'water') && (a === undefined || (it.pc ? it.pc(a) : cat === 'sewer'));   // house connections and stubs (water model links are not)
const connDia = a => { for (const k in a) if (/diam/i.test(k)) { const v = mmNum(a[k]); if (v > 0 && v < 8000) return v; } return 0; };   // whichever diameter field the layer has, in mm
const connLv = a => {   // invert and surface levels, where the record carries them
  let il = null, sl = null;
  for (const k in a) { const v = a[k]; if (v == null || v === '' || isNaN(+v)) continue; const n = +v; if (n === 0 || n < -20 || n > 1500) continue;
    if (il == null && /invert|^(us|ds)?_?il(_?m)?$/i.test(k)) il = n; else if (sl == null && /surface|^(us|ds)?_?(sl|rl)(_?m)?$|ground.*lev/i.test(k)) sl = n; }
  return { il, sl };
};
const segX = (a, b, c, d) => {   // intersection of segments ab and cd (or null)
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0]; if (Math.abs(den) < 1e-12) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * r[0], a[1] + t * r[1]] : null;
};
const segDist = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)) : 0; return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
// does a connection line serve the subject site? A property connection is a stub that runs from a main (or manhole) INTO the site, so the test is about direction as well as position:
//  - the end that touches a main or manhole is the main end, the other is the property end (the tip);
//  - a line that crosses the site boundary serves the site when the tip is inside (a stub that starts inside the site and leaves it is a neighbour's connection); the note points at the tip;
//  - a stub lying wholly inside the site (e.g. from a manhole just inside the corner) serves the site, and its tip is where the note points;
//  - a line that stops at the boundary serves the site only if carrying it on a little further goes into the site (not along the boundary into the neighbour).
// cat ('sewer' / 'water') lets it find the mains and manholes. Returns the point the note points at (the end of the pipe), or null.
function connCtx(model, cat) {
  const c = model._connCtx || (model._connCtx = {}), data = svcView(model, cat); if (c[cat] && c[cat].data === data) return c[cat];
  const segs = [], pts = [];
  for (const r of (data && data.results) || []) for (const ft of r.feats || []) {
    const g = ft.geometry; if (!g) continue;
    if (r.item.kind === 'point') { if (g.x != null) pts.push([g.x, g.y]); continue; }
    if (r.item.thin) continue;   // the connection layers themselves are not mains
    for (const p of g.paths || []) for (let i = 1; i < p.length; i++) segs.push([p[i - 1], p[i]]);
  }
  return c[cat] = { segs, pts, data };
}
function connServes(model, p, cat) {
  let ed = model._connEdges;
  const rings = model.subject && !model.locality ? subjOut(model).outer || [] : [];
  if (!ed) { ed = model._connEdges = []; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) ed.push([r[j], r[i]]); }
  if (!ed.length || !p || p.length < 2) return null;
  const ctx = cat ? connCtx(model, cat) : { segs: [], pts: [] }, n = p.length, A = p[0], B = p[n - 1], inside = q => ringsContain(rings, q[0], q[1]);
  const own = new Set(p);   // the line's own vertices: it does not count as touching itself
  const touches = q => ctx.pts.some(m => Math.hypot(m[0] - q[0], m[1] - q[1]) <= 0.7) || ctx.segs.some(s => !own.has(s[0]) && !own.has(s[1]) && segDist(q[0], q[1], s[0], s[1]) <= 0.5);
  const inA = inside(A), inB = inside(B), tA = touches(A), tB = touches(B);
  let cross = null; for (let i = 1; i < n && !cross; i++) for (const e of ed) { const x = segX(p[i - 1], p[i], e[0], e[1]); if (x) { cross = x; break; } }
  // 1. wholly inside the site: a stub from a main or manhole in the site; the tip is the end that is not on the main
  if (inA && inB) { if (tA !== tB) return tA ? [B[0], B[1]] : [A[0], A[1]]; return null; }
  // 2. one end in, one out: it must run from the main end (outside) into the site; a stub that starts in the site and ends outside belongs to a neighbour
  if (inA !== inB) {
    const inT = inA ? tA : tB, outT = inA ? tB : tA;   // does the inside end / the outside end touch a main?
    if (inT && !outT) return null;
    return inA ? [A[0], A[1]] : [B[0], B[1]];   // the tip: the end of the pipe inside the site
  }
  // 3. both ends outside: passes through (reject) unless it stops at the boundary pointing in
  if (cross) return null;
  let best = null;
  for (const [e, o, t, to] of [[A, p[1], tA, tB], [B, p[n - 2], tB, tA]]) {
    if (t && !to) continue;   // that is the main end
    const d = Math.min(...ed.map(q => segDist(e[0], e[1], q[0], q[1]))); if (d > 1) continue;
    const L = Math.hypot(e[0] - o[0], e[1] - o[1]) || 1, ux = (e[0] - o[0]) / L, uy = (e[1] - o[1]) / L;
    if (inside([e[0] + ux * 1.5, e[1] + uy * 1.5]) && inside([e[0] + ux * 0.6, e[1] + uy * 0.6]) && (!best || d < best.d)) best = { e, d };
  }
  return best ? [best.e[0], best.e[1]] : null;
}
// where each water and sewer property connection meets the subject site
function connPoints(model, o) {
  const out = []; if (!model.subject || model.locality) return out;
  const add = (cat, a, pt) => {
    const lv = connLv(a), d = connDia(a), prev = out.find(q => q.cat === cat && Math.hypot(q.x - pt[0], q.y - pt[1]) < 1.5);
    if (prev) { if (!prev.dia && d) prev.dia = d; if (prev.il == null) prev.il = lv.il; if (prev.sl == null) prev.sl = lv.sl; return; }
    out.push({ cat, x: pt[0], y: pt[1], dia: d, il: lv.il, sl: lv.sl, key: connKey(cat, pt[0], pt[1]) });
  };
  for (const cat of ['sewer', 'water']) {
    if (!(o.services && o.services[cat])) continue; const data = svcView(model, cat); if (!data) continue;
    for (const r of data.results) {
      if (!connOn(cat, r.item)) continue;
      for (const ft of r.feats) {
        const a = ft.attributes || {}; if (!connOn(cat, r.item, a)) continue;
        for (const p of (ft.geometry && ft.geometry.paths) || []) { const pt = connServes(model, p, cat); if (pt) add(cat, a, pt); }
      }
    }
    // a sewer stub that the data does not flag as a property connection: if none was found, take a short dead-end line off a manhole or main that points into the site
    if (cat === 'sewer' && !out.some(q => q.cat === 'sewer')) for (const r of data.results) {
      if (r.item.kind === 'point' || r.item.thin) continue;
      for (const ft of r.feats) for (const p of (ft.geometry && ft.geometry.paths) || []) {
        let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
        if (L > 12) continue; const pt = connServes(model, p, cat); if (pt) add(cat, ft.attributes || {}, pt);
      }
    }
  }
  return out;
}
// a callout's lines wrapped to a width (sheet mm): words move to the next line; a word longer than the width keeps a line of its own
function wrapNote(lines, w, fs, bold) {
  const out = [];
  for (const l of lines) {
    const words = String(l).split(/\s+/).filter(Boolean); if (!words.length) { out.push(''); continue; }
    let cur = words[0]; for (const wd of words.slice(1)) { const t = cur + ' ' + wd; if (helvW(t, fs, bold) <= w) cur = t; else { out.push(cur); cur = wd; } } out.push(cur);
  }
  return out;
}
// the look of a callout or text box of your own (anything not set is the default: black outline 0.25 mm, white fill, black text, auto size, left aligned)
const NOTE_KEYS = ['col', 'fill', 'fillOp', 'op', 'lw', 'ls', 'fsz', 'fcol', 'al', 'b', 'i', 'u', 's', 'sup', 'sub', 'sz'];
const NOTE_SZ = { s: 0.75, m: 1, l: 1.5 }, noteSzF = st => NOTE_SZ[st && st.sz] || 1;   // small / medium / large: scales the (auto) text, the arrowhead and the landing
const noteSt = u => { const o = {}; for (const k of NOTE_KEYS) if (u[k] != null && u[k] !== '' && u[k] !== false) o[k] = u[k]; if (o.fill == null && u.bg && u.bg in NOTE_BG) { if (NOTE_BG[u.bg]) o.fill = NOTE_BG[u.bg]; else o.fillOp = 0; } return o; };
// text size (sheet mm) and spacing of a note: the font size is in points on the printed sheet (Auto follows the plan's text size); superscript / subscript text is smaller
function noteMetrics(st, ts) {
  const t = ts > 0 ? ts : 1, f = st && +st.fsz > 0 ? +st.fsz * 0.35278 * t : 4.3 * t * noteSzF(st), te = st && (st.sup || st.sub) ? f * 0.7 : f;
  return { fs: f, te, lh: te * 1.3, pad: f * 0.5, bold: !!(st && st.b) };
}
// the size (sheet mm) of a callout of your own at a text scale, wrapped to ww (mm at 100 % text) if given: used when a box is resized, so its top left corner stays put
function userNoteSize(text, ww, ts, u) {
  const t = ts > 0 ? ts : 1, N = noteMetrics(u ? noteSt(u) : null, t); let lines = String(text || '').toUpperCase().split('\n').map(l => l.trim()); if (ww) lines = wrapNote(lines, ww * t, N.te, N.bold);
  const blank = !lines.join('').trim(), W = Math.max(...lines.map(l => helvW(l, N.te, N.bold))) + 2 * N.pad;
  return { W: blank ? Math.max(W, 30 * t) : W, H: (lines.length - 1) * N.lh + N.te * 0.72 + 2 * N.pad, pad: N.pad };
}
const connNoteLines = c => {
  if (c.lines) return c.lines;   // a callout the person wrote
  const d = [];
  if (c.dia) d.push(c.dia + 'mm DIA'); if (c.il != null) d.push('IL ' + c.il.toFixed(2)); if (c.sl != null) d.push('SL ' + c.sl.toFixed(2));
  return ['EXISTING ' + (c.cat === 'sewer' ? 'SEWER' : 'WATER') + ' PROPERTY', 'CONNECTION' + (d.length ? ' (' + d.join(', ') + ')' : '')];
};
// the notes in sheet mm (y down): a white box of text beside each connection point, joined to it by a leader with an arrowhead at the point and a short landing line at the box.
// avoid: boxes (mkBox form) already on the plan; the boxes keep clear of them, of the subject site and of one another
const connKey = (cat, x, y) => cat + ':' + Math.round(x * 10) + ',' + Math.round(y * 10);   // the same connection keeps its key between redraws, so a moved callout stays where it was put
// leader geometry for a note box r ({x0,x1,y0,y1}, sheet mm) and its connection point p: the landing line leaves the side of the box facing the point,
// the leader runs from there to the point, and the arrowhead is at the point
function connGeom(p, r, ah, aw, land) {
  const yc = (r.y0 + r.y1) / 2, side = (r.x0 + r.x1) / 2 >= p[0] ? 1 : -1, E = [side > 0 ? r.x0 - land : r.x1 + land, yc], edge = side > 0 ? r.x0 : r.x1;
  const ln = Math.hypot(E[0] - p[0], E[1] - p[1]) || 1, a2 = Math.min(ah, ln * 0.8), ux = (E[0] - p[0]) / ln, uy = (E[1] - p[1]) / ln, bm = [p[0] + ux * a2, p[1] + uy * a2], f = v => (+v).toFixed(2);
  return { E, side, leaderD: `M${f(bm[0])} ${f(bm[1])}L${f(E[0])} ${f(E[1])}L${f(edge)} ${f(E[1])}`, arrowD: `M${f(p[0])} ${f(p[1])}L${f(bm[0] - uy * aw)} ${f(bm[1] + ux * aw)}L${f(bm[0] + uy * aw)} ${f(bm[1] - ux * aw)}Z`, bm };
}
// the notes in sheet mm (y down): a white box of text beside each connection point, joined to it by a leader with an arrowhead at the point and a short landing line at the box.
// avoid: boxes (mkBox form) already on the plan; the boxes keep clear of them, of the subject site and of one another. over: notes the person has moved { key: [dx, dy] } (box centre from the point, sheet mm)
function placeConnNotes(model, tf, M, cps, avoid, blocked, over) {
  const fs = 4.3 * TS, lh = fs * 1.3, pad = fs * 0.5, land = 3.4 * TS, out = [], mine = []; over = over || {};
  const subj = (subjOut(model).outer || []).map(r => r.map(q => tf(q[0], q[1]))), c0 = subjectCentroid(model.subject.rings), cc = tf(c0[0], c0[1]);
  const F = { x0: M.x + 3, y0: M.y + 3, x1: M.x + M.w - 3, y1: M.y + M.h - 3 };
  const pts = cps.map(c => tf(c.x, c.y)), size = (lines, c) => ({ W: Math.max(...lines.map(l => helvW(l, fs))) + 2 * pad, H: (lines.length - 1) * lh + fs * 0.72 + 2 * pad });
  const sizeU = (lines, c) => {   // a box of your own just fits its text, in its own font size and weight (an empty one leaves room for 'click to edit')
    if (!c.user) return size(lines, c); const N = noteMetrics(c.st, TS), z = { W: Math.max(...lines.map(l => helvW(l, N.te, N.bold))) + 2 * N.pad, H: (lines.length - 1) * N.lh + N.te * 0.72 + 2 * N.pad };
    if (!lines.join('').trim()) z.W = Math.max(z.W, 30 * TS); return z;
  };
  const linesOf = c => { if (!(c.user && c.ww)) return connNoteLines(c); const N = noteMetrics(c.st, TS); return wrapNote(connNoteLines(c), c.ww * TS, N.te, N.bold); };
  const emit = (c, p, lines, W, H, x0, y0) => { const N = c.user ? noteMetrics(c.st, TS) : null; out.push({ c, p, lines, fs: N ? N.te : fs, lh: N ? N.lh : lh, pad: N ? N.pad : pad, fsBox: N ? N.fs : fs, land: c.user ? land * noteSzF(c.st) : land, x0, x1: x0 + W, y0, y1: y0 + H }); mine.push(mkBox(x0 + W / 2, y0 + H / 2, 0, -W / 2, W / 2, -H / 2, H / 2)); };
  // notes the person has placed by hand go first, exactly where they were put (kept inside the frame)
  cps.forEach((c, k) => {
    const ov = c.off || over[c.key]; if (!ov) return; const p = pts[k], lines = linesOf(c), { W, H } = sizeU(lines, c);
    const x0 = Math.min(Math.max(p[0] + ov[0] - W / 2, F.x0), F.x1 - W), y0 = Math.min(Math.max(p[1] + ov[1] - H / 2, F.y0), F.y1 - H);
    emit(c, p, lines, W, H, x0, y0);
  });
  cps.forEach((c, k) => {
    if (c.off || over[c.key]) return;
    const p = pts[k]; if (p[0] < F.x0 || p[0] > F.x1 || p[1] < F.y0 || p[1] > F.y1) return;
    const lines = linesOf(c), { W, H } = sizeU(lines, c);
    const out0 = Math.atan2(p[1] - cc[1], p[0] - cc[0]), angs = []; for (let i = 0; i < 12; i++) { const d = i * Math.PI / 6; angs.push(out0 + d, out0 - d); }
    const seen = new Set(), order = []; angs.forEach((a, i) => { const k2 = Math.round(a * 1000 % 6283); if (!seen.has(k2)) { seen.add(k2); order.push(a); } });
    let best = null, n = 0;
    for (const r of [30, 36, 44, 22, 54, 14, 9]) for (const a of order) {   // start well clear of the connection point; the closer spots are only for crowded plans
      n++; const E = [p[0] + r * TS * Math.cos(a), p[1] + r * TS * Math.sin(a)], side = Math.cos(a) >= 0 ? 1 : -1;
      const x0 = side > 0 ? E[0] + land : E[0] - land - W, x1 = x0 + W, y0 = E[1] - H / 2, y1 = E[1] + H / 2;
      if (x0 < F.x0 + 2 || x1 > F.x1 - 2 || y0 < F.y0 + 2 || y1 > F.y1 - 2) continue;
      const bx = mkBox((x0 + x1) / 2, (y0 + y1) / 2, 0, -W / 2, W / 2, -H / 2, H / 2);
      let sc = n * 0.01;
      if (blocked.some(q => x1 + 2 > q.x0 && x0 - 2 < q.x1 && y1 + 2 > q.y0 && y0 - 2 < q.y1)) sc += 100;
      let inSite = false; for (let u = x0; u <= x1 + 0.01 && !inSite; u += Math.max(1.5, W / 8)) for (let v = y0; v <= y1 + 0.01; v += Math.max(1.5, H / 3)) if (ringsContain(subj, u, v)) { inSite = true; break; }
      if (inSite) sc += 60;
      sc += 30 * avoid.filter(q => boxHit(bx, q, 0.8)).length + 100 * mine.filter(q => boxHit(bx, q, 1.5)).length;
      if (pts.some((q, j) => j !== k && q[0] > x0 - 2 && q[0] < x1 + 2 && q[1] > y0 - 2 && q[1] < y1 + 2)) sc += 100;
      if (!best || sc < best.sc) best = { sc, x0, y0 };
      if (sc < 1) break;
    }
    if (best) emit(c, p, lines, W, H, best.x0, best.y0);
  });
  return out;
}
