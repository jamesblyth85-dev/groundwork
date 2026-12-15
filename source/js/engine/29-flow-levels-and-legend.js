// ==============================================================================================================
// engine/29-flow-levels-and-legend.js – Direction of fall arrows, surface level spots and the sheet's legend.
// ==============================================================================================================
// flow arrows (direction of fall) and surface levels, drawn on the sheet
const gradePct = g => { const p = (+g || 0) * 100; return (p < 10 ? p.toFixed(1) : Math.round(p)) + '%'; };   // a grade as a percentage
// direction of fall arrows (each with its grade in %, when that is switched on in Settings). Drawn first, underneath everything else on the plan.
function drawFlow(model, o, tf, M, blocked) {
  if (!o.flow || !hasContours(model)) return '';
  const plan = model.plan, out = [], cands = [];
  const hit = (q, pad) => blocked.some(r => q[0] > r.x0 - pad && q[0] < r.x1 + pad && q[1] > r.y0 - pad && q[1] < r.y1 + pad);
  const win = groundBBox(plan); let d = '', dh = '', lbl = '';
  const MSF = PG.mode === 'model', FLEN = FLOW_LEN * (MSF ? 0.6 : 1), HL = 2.4 * (MSF ? 0.65 : 1), GS = MSF ? 1.7 : 1;   // (model space: smaller arrows, bigger grades)
  for (const [x, y] of flowLattice(plan, win)) {
    const q = tf(x, y); if (q[0] < M.x + 7 || q[0] > M.x + M.w - 7 || q[1] < M.y + 7 || q[1] > M.y + M.h - 7 || hit(q, 6)) continue;
    const fd = fallAt(model, x, y); if (!fd) continue;
    const q2 = tf(x + fd[0], y + fd[1]), L = Math.hypot(q2[0] - q[0], q2[1] - q[1]) || 1, ux = (q2[0] - q[0]) / L, uy = (q2[1] - q[1]) / L;
    const tx = q[0] - ux * FLEN / 2, ty = q[1] - uy * FLEN / 2, hx = q[0] + ux * FLEN / 2, hy = q[1] + uy * FLEN / 2, hl = HL, ca = Math.cos(0.45), sa = Math.sin(0.45);
    const b1 = [hx - hl * (ux * ca - uy * sa), hy - hl * (uy * ca + ux * sa)], b2 = [hx - hl * (ux * ca + uy * sa), hy - hl * (uy * ca - ux * sa)];
    d += `M${f2(tx)} ${f2(ty)}L${f2(hx)} ${f2(hy)}`; dh += `M${f2(b1[0])} ${f2(b1[1])}L${f2(hx)} ${f2(hy)}L${f2(b2[0])} ${f2(b2[1])}`;
    if (!hit(q, 9) && q[0] > M.x + 9 && q[0] < M.x + M.w - 9 && q[1] > M.y + 9 && q[1] < M.y + M.h - 9) cands.push({ x, y, fd, q, u: [ux, uy] });
  }
  if (PG.flowGrades) for (const c of cands) {   // grades (Settings): every arrow, in % only
    let a = Math.atan2(c.u[1], c.u[0]) * 180 / Math.PI; if (a > 90 || a < -90) a += 180;   // along the arrow, reading upright, just above it
    lbl += `<text transform="translate(${f2(c.q[0])} ${f2(c.q[1])}) rotate(${f2(a)})" x="0" y="${f2(-1.4 * TS * GS)}" text-anchor="middle" font-size="${f2(2.9 * TS * GS)}" fill="${FLOW_BLUE}" stroke="#fff" stroke-width="${f2(1.0 * TS * GS)}" stroke-linejoin="round" paint-order="stroke">${esc(gradePct(c.fd[2]))}</text>`;
  }
  if (d) out.push(`<g data-layer="EX-FLOW-ARROWS" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}${dh}" stroke="#fff" stroke-opacity="0.75" stroke-width="1.5"/><path d="${d}${dh}" stroke="${FLOW_BLUE}" stroke-width="0.45"/></g>`);
  if (lbl) out.push(`<g data-layer="EX-FLOW-SLOPE" font-family="Helvetica, Arial, sans-serif">${lbl}</g>`);
  return out.join('');
}
// surface levels (the flow arrows are drawn by drawFlow)
function drawFall(model, o, tf, M, blocked) {
  if (!hasContours(model)) return '';
  const plan = model.plan, out = [];
  if (o.levels) {
    let cross = '', txt = '';
    for (const p of levelPoints(model, 3.5 * plan.D / 1000)) {
      const q = tf(p.x, p.y), m = tf(p.px, p.py); if (q[0] < M.x + 4 || q[0] > M.x + M.w - 4 || q[1] < M.y + 4 || q[1] > M.y + M.h - 4) continue;
      const z = levelAt(model, p.px, p.py); if (z == null) continue;
      const c = tf(p.cx, p.cy); let dx = q[0] - c[0], dy = q[1] - c[1]; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      const anchor = dx > 0.3 ? 'start' : dx < -0.3 ? 'end' : 'middle', tx = q[0] + (anchor === 'start' ? 2.8 : anchor === 'end' ? -2.8 : 0) * TS, ty = q[1] + (dy > 0.3 ? 6.4 : dy < -0.3 ? -3.4 : 1.7) * TS;
      cross += `M${f2(m[0] - 1.6)} ${f2(m[1])}L${f2(m[0] + 1.6)} ${f2(m[1])}M${f2(m[0])} ${f2(m[1] - 1.6)}L${f2(m[0])} ${f2(m[1] + 1.6)}`;
      txt += `<text data-layer="EX-SURFACE-LEVELS" x="${f2(tx)}" y="${f2(ty)}" text-anchor="${anchor}" font-size="${f2(4.8 * TS)}" font-weight="700" fill="#000" stroke="#fff" stroke-width="${f2(1.6 * TS)}" stroke-linejoin="round" paint-order="stroke">RL ${z.toFixed(1)}</text>`;
    }
    if (cross) out.push(`<path data-layer="EX-SURFACE-LEVELS" d="${cross}" fill="none" stroke="#fff" stroke-opacity="0.8" stroke-width="1.3"/><path data-layer="EX-SURFACE-LEVELS" d="${cross}" fill="none" stroke="#000" stroke-width="0.35"/>` + txt);
  }
  return out.join('');
}

const MS_CONT = { minor: '#000', major: '#000', w: 0.24, da: '1.3 0.75' };   // the contours in model space: black (they show on the aerial), fine, short dashes
function drawLegend(rows, M, o, D) {
  o = o || {};
  const fs = 4.6 * TS, rh = 8 * TS, pad = o.boxW ? 4 : 4.8, sw = o.boxW ? 13 : 25, f = v => f2(v);   // a shorter line sample in the narrow information column
  const items = [
    { t: 'SITE BOUNDARY', lt: 'solid', w: 0.7, vk: 'L:EX-SUBJECT-BOUNDARY' },
    { t: 'EXISTING PROPERTY BOUNDARY', lt: 'solid', w: 0.25, vk: 'L:EX-LOT-BOUNDARIES' }
  ];   // (vk: what on the plan the row stands for – for model space's small legend, which shows only the rows for what is on screen)
  if (o.kerbs !== false) items.push({ t: 'EXISTING KERB – APPROXIMATE ONLY', lt: 'kerb', w: 0.22, da: '3.5 1 0.5 1', vk: 'L:EX-KERBS' });
  if (o.hasEase) items.push(o.easeHatch ? { t: 'EASEMENT', sym: 'cat', fill: EASE_FILL, fa: 0.4, line: 'none', w: 0, vk: 'L:EX-EASEMENTS' } : { t: 'EASEMENT (EMT)', lt: 'easement', w: 0.5, da: '5 1.2 0.8 1.2', vk: 'L:EX-EASEMENTS' });
  if (o.hasCont && o.contours !== false) items.push(Object.assign({ t: 'EXISTING CONTOUR – ' + (o.contInt ? o.contInt + ' m INTERVAL' : 'INTERVAL VARIES'), lt: 'cont', w: 0.32, da: '6.4 2.8', vk: 'L:EX-CONTOURS-MINOR|EX-CONTOURS-MAJOR' }, PG.mode === 'model' ? { w: MS_CONT.w, da: MS_CONT.da, ccol: MS_CONT.major } : {}));
  if (o.design && o.design.grid) items.push({ t: 'DESIGN CONTOUR – ' + (o.design.iv || 0.25) + ' m INTERVAL', lt: 'design', w: 0.3, vk: 'L:PR-DESIGN-CONTOURS' });
  if ((o.propLots || []).length) items.push({ t: 'PROPOSED LOT BOUNDARY', lt: 'plb', w: 0.6, da: PLB_DASH, vk: 'L:PR-LOT-BOUNDARIES' });
  for (const pl of o._povlLeg || []) items.push({ t: pl.t, sym: 'povl', col: pl.col, fo: pl.fo, vk: 'O:' + pl.col });
  for (const pl of o._floodLeg || []) items.push(pl.head ? { t: pl.t, head: true, vk: 'H:' + (pl.k || '') } : pl.sym ? { t: pl.t, sym: pl.sym, col: pl.col, w: pl.w, dash: pl.dash, sub: pl.sub, vk: pl.sym === 'pline' && /CONTOUR/.test(pl.t) ? 'L:EX-FLOOD-LEVEL-CONTOURS' : 'L:EX-FLOOD-FLOW' } : { t: pl.t, sym: 'povl', col: pl.col, fo: pl.fo, sub: pl.sub, vk: 'F:' + (pl.k || '') });   // flood study results: under each study's name, a row for each class drawn
  for (const c of o._catLeg || []) items.push({ t: c.t, sym: 'cat', line: c.line, fill: c.fill, fa: c.fa, w: c.w, dash: c.dash, vk: 'C:' + (c.sids || []).join(',') });   // the drainage catchments on the plan
  if (o._tcLeg) items.push({ t: 'TIME OF CONCENTRATION FLOW PATH – LONGEST PATH TO THE POINT, FROM CONTOURS', sym: 'pline', col: o._tcLeg, w: 0.4, dash: true, vk: 'L:PR-DRAIN-TC-PATH' });
  { const seen = new Set(); for (const s of o.shapes || []) { if (!s || !s.psvc) continue; const u = s.psvc, k = s.type === 'circle' ? 'p' + u.cat + u.sym : 'l' + u.cat + u.kind; if (seen.has(k)) continue; seen.add(k);
      const T = (s.type === 'circle' ? SVC_PT_T : SVC_LINE_T).find(x => x.cat === u.cat && (s.type === 'circle' ? x.sym === u.sym : x.kind === u.kind)); items.push({ t: 'PROPOSED ' + String(T ? T.label : u.cat).toUpperCase(), sym: s.type === 'circle' ? 'pdot' : 'pline', col: (UG[u.cat] || {}).color || '#000', w: u.kind === 'conn' ? 0.45 : 0.75, dash: u.kind === 'rising' || u.kind === 'oh' || u.cat === 'ohpower' }); } }
  if (o.cutfill && o.cutfill.D) { if (o.cutfill.aCut > 0) items.push({ t: 'EARTHWORKS CUT', sym: 'cut', vk: 'L:PR-CUT-FILL' }); if (o.cutfill.aFill > 0) items.push({ t: 'EARTHWORKS FILL', sym: 'fill', vk: 'L:PR-CUT-FILL' }); }   // the volumes are in the earthworks summary (or the Cut / fill result)
  if (o.hasCont) {
    if (o.flow) items.push({ t: 'DIRECTION OF FALL – FROM CONTOURS, INDICATIVE ONLY', sym: 'flow', vk: 'L:EX-FLOW-ARROWS' });
    if (o.levels) items.push({ t: 'RL 00.0 SURFACE LEVEL – INTERPOLATED FROM CONTOURS, APPROX.', sym: 'sl', vk: 'L:EX-SURFACE-LEVELS' });
  }
  for (const r of rows) if (r.cat === 'hydAn') items.push({ t: r.none ? 'HYDRANT COVERAGE CHECK (NO FH WITHIN 200 m OF THE SITE)' : 'HYDRANT COVERAGE CHECK – ' + (r.ok ? (r.nl > 1 ? r.nl + ' HOSE LAYS' : 'HOSE LAY') + ' OF ' + r.hose + ' m REACH ALL OF THE SITE' : 'SITE NOT FULLY WITHIN ' + r.hose + ' m HOSE REACH') + (r.fb ? ' (STRAIGHT LINE, NO ROUTE FOUND)' : ''), lt: 'hydan', w: 0.8, da: '3 1.6' }); else items.push({ t: (r.pump ? 'EXISTING SEWER PRESSURE MAIN' : SVC_WHAT[r.cat]) + (r.n ? ' – ' + r.by.map(authAbbr).join(', ') : ' – NO PUBLIC DATA HERE'), cat: r.cat, code: r.pump ? 'SE(PUMP)' : SVC_CODE[r.cat], lt: 'svc', w: 0.9, n: r.n, overhead: r.overhead, vk: r.n ? 'L:' + (SVC_LAYER[r.cat] || '') : 'X' });
  const head = 'LEGEND', foot = 'EXISTING SERVICES ARE INDICATIVE ONLY – CONFIRM WITH BYDA BEFORE DIGGING';
  if (o.msLeg) o.boxW = 0;
  const BWd = +o.boxW || 0, lh = fs * 1.18, ffs = fs - 1.1;   // a fixed width (the information column): long rows wrap
  for (const l of items) l.L = BWd ? wrapWords(l.t, fs, BWd - 2 * pad - (l.head ? 0 : sw + 3)) : [l.t];
  const footL = BWd ? wrapWords(foot, ffs, BWd - 2 * pad) : [foot], extra = items.reduce((a, l) => a + (l.L.length - 1) * lh, 0), footX = (footL.length - 1) * ffs * 1.2;
  const wTxt = Math.max(helvW(head, fs + 0.6, true), helvW(foot, ffs), ...items.map(l => l.head ? helvW(l.t, fs, true) : helvW(l.t, fs) + sw + 3));
  let w = BWd || wTxt + 2 * pad, h = pad * 2 + rh * (items.length + 1) + extra + 4.5 * TS + footX + (PG.frame === 'none' ? rh : 0);
  let acc = rh; for (const l of items) { l.y0 = acc; l.c = 0; acc += rh + (l.L.length - 1) * lh; }
  let footL2 = footL, footX2 = footX;
  if (BWd && o.maxH > 0 && h > o.maxH) {   // too tall for the band it sits in: the rows run on into more columns, side by side (nothing is made smaller)
    const fixed = pad * 2 + rh + 4.5 * TS + (PG.frame === 'none' ? rh : 0), avail = Math.max(rh * 2, o.maxH - fixed - ffs * 2.4);
    let c = 0, y0 = rh; for (const l of items) { const hh = rh + (l.L.length - 1) * lh; if (y0 + hh - rh > avail && y0 > rh) { c++; y0 = rh; } l.c = c; l.y0 = y0; y0 += hh; }
    const nc = c + 1; w = BWd * nc; footL2 = wrapWords(foot, ffs, w - 2 * pad); footX2 = (footL2.length - 1) * ffs * 1.2;
    const colH = Math.max(...items.map(l => l.y0 + rh + (l.L.length - 1) * lh)) - rh; h = pad * 2 + rh + colH + 4.5 * TS + footX2 + (PG.frame === 'none' ? rh : 0);
  }
  const txt = (l, x, yy, fill) => l.L.map((ln, j) => `<text x="${f(x)}" y="${f(yy + j * lh)}" font-size="${f2(fs)}" fill="${fill}">${esc(ln)}</text>`).join('');
  const x = M.x + 4, y = M.y + 4;
  const o2 = [`<g id="svclegend" data-layer="EX-LEGEND"><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="#fff" stroke="#000" stroke-width="0.25"/>`];
  o2.push(`<text x="${f(x + pad)}" y="${f(y + pad + 3.9 * TS)}" font-size="${f2(fs + 0.6)}" font-weight="700" fill="#000">${head}</text>`);
  const rowDraw = (l, i) => {
    const X = x + (l.c || 0) * BWd;
    const yy = y + pad + l.y0 + 3.1 * TS, ly = yy - 1.8 * TS, grey = l.lt === 'svc';
    if (l.head) { o2.push(l.L.map((ln, j) => `<text x="${f(X + pad)}" y="${f(yy + j * lh)}" font-size="${f2(fs)}" font-weight="700" fill="#000">${esc(ln)}</text>`).join('')); return; }   // a group's name (a flood study)
    if (l.sym === 'cat') { o2.push(`<rect data-lt="cat" x="${f(X + pad + 2)}" y="${f(ly - 1.6)}" width="${f(sw - 4)}" height="3.2" fill="${l.fill}" fill-opacity="${f2(l.fa)}" stroke="${l.line}" stroke-width="${f2(Math.min(0.6, l.w || 0.35))}"${l.dash ? ` stroke-dasharray="${l.dash}"` : ''}/>`); o2.push(txt(l, X + pad + sw + 2, yy, '#000')); return; }
    const col = l.lt === 'plb' ? PLB_COL : grey ? (l.n ? UG[l.cat].color : '#aaa') : ((l.lt === 'kerb' || l.lt === 'cont') ? (l.lt === 'cont' ? (l.ccol || '#333') : '#555') : l.lt === 'design' ? DES_COL : l.lt === 'hydan' ? HYD_ORANGE : l.lt === 'easement' ? EASE_COL : '#000');
    if (l.sym === 'flow') {
      const x1 = X + pad + 3, x2 = X + pad + sw - 3, h = 2.2;
      o2.push(`<line data-lt="flow" x1="${f(x1)}" y1="${f(ly)}" x2="${f(x2)}" y2="${f(ly)}" stroke="${FLOW_BLUE}" stroke-width="0.45"/>`, `<line data-lt="flow" x1="${f(x2 - h)}" y1="${f(ly - h * 0.45)}" x2="${f(x2)}" y2="${f(ly)}" stroke="${FLOW_BLUE}" stroke-width="0.45"/>`, `<line data-lt="flow" x1="${f(x2 - h)}" y1="${f(ly + h * 0.45)}" x2="${f(x2)}" y2="${f(ly)}" stroke="${FLOW_BLUE}" stroke-width="0.45"/>`);
      o2.push(txt(l, X + pad + sw + 2, yy, '#000')); return;
    }
    if (l.sym === 'pline') { o2.push(`<line x1="${f(X + pad + 2)}" y1="${f(ly)}" x2="${f(X + pad + sw - 2)}" y2="${f(ly)}" stroke="${l.col}" stroke-width="${l.w}"${l.dash ? ' stroke-dasharray="4 1.5"' : ''}/>`); o2.push(txt(l, X + pad + sw + 2, yy, '#000')); return; }
    if (l.sym === 'pdot') { o2.push(`<circle cx="${f(X + pad + sw / 2)}" cy="${f(ly)}" r="1.3" fill="#fff" stroke="${l.col}" stroke-width="0.35"/>`); o2.push(txt(l, X + pad + sw + 2, yy, '#000')); return; }
    if (l.sym === 'povl') { o2.push(`<rect data-lt="povl" x="${f(X + pad + 2)}" y="${f(ly - 1.6)}" width="${f(sw - 4)}" height="3.2" fill="${l.col}" fill-opacity="${l.fo}" stroke="${l.col}" stroke-width="0.35"/>`); o2.push(txt(l, X + pad + sw + 2, yy, '#000')); return; }
    if (l.sym === 'cut' || l.sym === 'fill') {
      const cc = l.sym === 'cut' ? CF_CUT_L : CF_FILL_L, x1 = X + pad + 2, w0 = sw - 4, h0 = 3.2, y1 = ly - h0 / 2, hs2 = [];
      o2.push(`<rect data-lt="${l.sym}" x="${f(x1)}" y="${f(y1)}" width="${f(w0)}" height="${f(h0)}" fill="${l.sym === 'cut' ? CF_CUT : CF_FILL}" fill-opacity="${f2(o.cfOp != null ? Math.max(0.05, o.cfOp / 100) : 0.95)}" stroke="${cc}" stroke-width="0.2"/>` + hs2.join(''));
      o2.push(txt(l, X + pad + sw + 2, yy, '#000')); return;
    }
    if (l.sym === 'sl') {
      const xm = X + pad + sw / 2;
      o2.push(`<line data-lt="slx" x1="${f(xm - 1.6)}" y1="${f(ly)}" x2="${f(xm + 1.6)}" y2="${f(ly)}" stroke="#000" stroke-width="0.35"/>`, `<line data-lt="slx" x1="${f(xm)}" y1="${f(ly - 1.6)}" x2="${f(xm)}" y2="${f(ly + 1.6)}" stroke="#000" stroke-width="0.35"/>`);
      o2.push(txt(l, X + pad + sw + 2, yy, '#000')); return;
    }
    if (l.code) {
      const xm = X + pad + sw / 2, gw = helvW(l.code, 3.3 * TS) / 2 + 1.4;
      o2.push(`<line data-lt="svc" data-cat="${l.cat}" data-code="${esc(l.code)}" x1="${f(X + pad)}" y1="${f(ly)}" x2="${f(X + pad + sw)}" y2="${f(ly)}" stroke="${col}" stroke-width="${l.w}"${l.overhead ? ' stroke-dasharray="2.4 1.2"' : ''}/>`);
      o2.push(`<rect x="${f(xm - gw)}" y="${f(ly - 2.3 * TS)}" width="${f(2 * gw)}" height="${f(4.6 * TS)}" fill="#fff" stroke="none"/>`);
      o2.push(`<text x="${f(xm)}" y="${f(ly + 1.2 * TS)}" text-anchor="middle" font-size="${f2(3.3 * TS)}" fill="${col}">${esc(l.code)}</text>`);
    } else o2.push(`<line data-lt="${l.lt}" x1="${f(X + pad)}" y1="${f(ly)}" x2="${f(X + pad + sw)}" y2="${f(ly)}" stroke="${col}" stroke-width="${l.w}"${l.da ? ` stroke-dasharray="${l.da}"` : ''}/>`);
    o2.push(txt(l, X + pad + sw + 2, yy, l.n === 0 ? '#777' : '#000'));
  };
  if (o.msLeg) {   // model space: each row on its own, drawn where the first row goes, for the small legend at the top right of the screen (it shows the rows for what is on screen only)
    const rowsOut = items.map((l, i) => { l.y0 = rh; l.c = 0; const i0 = o2.length; rowDraw(l, i); return { vk: l.vk || '', head: !!l.head, svg: o2.splice(i0).join(''), h: rh + (l.L.length - 1) * lh, w: l.head ? helvW(l.t, fs, true) : helvW(l.t, fs) + sw + 3 }; });
    return { ms: true, rows: rowsOut, x, y, pad, rh, fs, head, foot, ffs };
  }
  items.forEach((l, i) => rowDraw(l, i));
  o2.push(footL2.map((ln, j) => `<text x="${f(x + pad)}" y="${f(y + h - pad - footX2 + j * ffs * 1.2)}" font-size="${f2(ffs)}" font-style="italic" fill="#000">${esc(ln)}</text>`).join('') + `${PG.frame === 'none' ? `<text x="${f(x + pad)}" y="${f(y + h - pad - footX2 - rh + 1.5)}" font-size="${f2(fs)}" font-weight="700" fill="#000">SCALE 1:${D} @ A1</text>` : ''}</g>`);
  return { svg: o2.join(''), box: { x, y, w, h } };
}

