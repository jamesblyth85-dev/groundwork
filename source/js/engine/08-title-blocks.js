// ==============================================================================================================
// engine/08-title-blocks.js – Title blocks: the Pitch Black Group A1 title block (measured from PBG_Title_Block.dxf), its text fields, and custom title blocks read from a DXF.
// ==============================================================================================================
/* ------------------------------------------------------------ Pitch Black Group title block (A1)
   Geometry, text positions and heights are measured from PBG_Title_Block.dxf (frame 820 x 574 mm, 40 mm strip). Everything is held as
   primitives in the DXF's own coordinates (mm, y up) so the web display / PDF / JPG and the DXF paperspace are built from one description. */
const HELV = {"r": [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584], "b": [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584]};
const helvW = (s, size, bold) => { const t = bold ? HELV.b : HELV.r; let w = 0; for (const ch of String(s)) { const c = ch.charCodeAt(0); w += (c >= 32 && c < 127 ? t[c - 32] : 556) / 1000 * size; } return w; };
const PBG_LOGO = {"w":88.49,"h":65.79,"polys":[{"k":"k","pts":[[0.0,65.79],[88.49,65.79],[88.49,0.0],[0.0,0.0]]},{"k":"w","pts":[[19.22,47.74],[18.77,47.31],[18.26,46.96],[17.68,46.69],[17.01,46.5],[15.72,46.34],[12.91,46.34],[12.9,41.43],[12.84,41.35],[12.65,41.32],[9.53,41.35],[9.17,41.23],[9.07,41.26],[8.99,41.41],[8.96,41.72],[9.0,43.59],[8.99,54.74],[9.04,55.91],[9.1,56.19],[9.2,56.38],[9.34,56.47],[9.52,56.47],[10.09,56.36],[15.28,56.38],[16.3,56.33],[17.02,56.2],[17.67,55.99],[18.23,55.7],[18.78,55.3],[19.46,54.58],[19.96,53.77],[20.28,52.84],[20.43,51.8],[20.4,50.62],[20.18,49.51],[19.78,48.53]]},{"k":"k","pts":[[16.35,51.35],[16.3,51.9],[16.16,52.32],[15.9,52.69],[15.56,52.96],[15.14,53.13],[14.66,53.22],[12.92,53.24],[12.9,49.68],[12.94,49.46],[14.68,49.5],[15.16,49.59],[15.59,49.76],[15.92,50.01],[16.16,50.35],[16.3,50.78]]},{"k":"w","pts":[[26.58,56.38],[22.68,56.38],[22.68,41.32],[26.58,41.32]]},{"k":"w","pts":[[35.5,53.06],[38.75,53.06],[38.75,56.38],[28.41,56.38],[28.41,53.06],[31.59,53.06],[31.59,41.32],[35.5,41.32]]},{"k":"w","pts":[[39.56,48.73],[39.63,49.74],[39.8,50.71],[40.1,51.63],[40.49,52.5],[40.98,53.31],[41.77,54.27],[42.46,54.91],[43.23,55.46],[44.06,55.92],[44.92,56.28],[45.98,56.54],[47.01,56.68],[48.03,56.69],[49.06,56.56],[50.65,56.11],[50.85,56.02],[51.0,55.89],[51.09,55.59],[51.08,51.29],[50.51,51.84],[50.04,52.21],[49.48,52.53],[48.91,52.74],[48.28,52.87],[47.6,52.9],[46.93,52.84],[46.3,52.68],[45.72,52.43],[45.19,52.09],[44.74,51.68],[44.35,51.19],[44.04,50.63],[43.82,50.01],[43.68,49.35],[43.65,48.71],[43.69,48.06],[43.82,47.45],[44.04,46.88],[44.35,46.37],[44.75,45.91],[45.23,45.51],[45.78,45.18],[46.38,44.92],[46.98,44.77],[47.59,44.71],[48.24,44.74],[48.86,44.86],[49.41,45.06],[49.94,45.34],[50.4,45.67],[51.07,46.24],[51.08,41.83],[50.98,41.63],[49.7,41.22],[48.81,41.01],[48.01,40.92],[47.03,40.94],[46.08,41.06],[45.05,41.33],[44.08,41.72],[43.17,42.22],[42.32,42.82],[41.61,43.47],[41.0,44.19],[40.5,44.97],[40.07,45.87],[39.79,46.78],[39.62,47.77]]},{"k":"w","pts":[[58.03,50.56],[58.03,56.38],[54.13,56.38],[54.13,41.32],[58.03,41.32],[58.03,47.51],[63.7,47.51],[63.7,41.32],[67.6,41.32],[67.6,56.38],[63.7,56.38],[63.7,50.56]]},{"k":"w","pts":[[20.48,26.13],[20.43,25.45],[20.29,24.82],[20.07,24.25],[19.76,23.73],[19.38,23.27],[18.93,22.88],[18.33,22.51],[17.74,22.25],[16.7,21.98],[15.6,21.86],[9.21,21.86],[9.04,21.91],[8.99,22.25],[9.0,36.09],[9.04,36.72],[9.1,36.92],[9.21,37.0],[9.35,37.01],[9.81,36.89],[14.52,36.92],[15.57,36.88],[16.42,36.72],[17.02,36.51],[17.53,36.24],[18.0,35.86],[18.27,35.58],[18.5,35.24],[18.86,34.41],[19.03,33.49],[19.03,32.44],[18.88,31.64],[18.59,30.99],[18.14,30.43],[17.45,29.89],[18.26,29.68],[18.81,29.46],[19.27,29.16],[19.67,28.76],[20.01,28.23],[20.26,27.6],[20.42,26.88]]},{"k":"k","pts":[[15.46,32.45],[15.42,32.84],[15.3,33.18],[15.1,33.45],[14.84,33.65],[14.49,33.8],[14.1,33.89],[12.93,33.9],[12.94,30.98],[14.11,31.01],[14.51,31.1],[14.83,31.24],[15.11,31.47],[15.31,31.74],[15.42,32.07]]},{"k":"k","pts":[[15.78,27.8],[15.38,27.95],[14.91,28.03],[12.93,28.06],[12.91,24.9],[14.22,24.92],[15.08,25.01],[15.71,25.2],[16.16,25.5],[16.34,25.72],[16.46,26.02],[16.52,26.36],[16.5,26.75],[16.41,27.08],[16.25,27.38],[16.04,27.62]]},{"k":"w","pts":[[26.86,36.92],[22.96,36.92],[22.96,21.86],[31.56,21.86],[31.56,25.18],[26.86,25.18]]},{"k":"w","pts":[[43.3,24.48],[44.27,21.86],[48.45,21.86],[42.78,36.92],[38.51,36.92],[32.73,21.86],[36.87,21.86],[37.91,24.48]]},{"k":"k","pts":[[42.24,27.46],[38.99,27.46],[40.64,32.27]]},{"k":"w","pts":[[48.99,29.26],[49.06,30.27],[49.23,31.24],[49.52,32.16],[49.92,33.03],[50.41,33.84],[51.2,34.81],[51.89,35.44],[52.66,36.0],[53.48,36.45],[54.35,36.81],[55.4,37.08],[56.44,37.22],[57.45,37.22],[58.48,37.09],[60.08,36.64],[60.28,36.55],[60.43,36.42],[60.52,36.13],[60.51,31.82],[59.94,32.38],[59.47,32.74],[58.91,33.06],[58.34,33.27],[57.71,33.4],[57.03,33.44],[56.36,33.38],[55.73,33.22],[55.15,32.97],[54.62,32.63],[54.17,32.22],[53.78,31.73],[53.47,31.17],[53.24,30.54],[53.11,29.88],[53.08,29.25],[53.12,28.6],[53.25,27.99],[53.47,27.42],[53.78,26.9],[54.18,26.45],[54.66,26.05],[55.21,25.71],[55.81,25.46],[56.41,25.31],[57.01,25.25],[57.67,25.28],[58.29,25.4],[58.83,25.59],[59.37,25.88],[59.83,26.2],[60.5,26.77],[60.51,22.36],[60.4,22.16],[59.13,21.75],[58.24,21.54],[57.44,21.46],[56.45,21.47],[55.51,21.6],[54.48,21.86],[53.51,22.25],[52.59,22.75],[51.74,23.36],[51.04,24.01],[50.42,24.73],[49.92,25.5],[49.5,26.41],[49.22,27.31],[49.04,28.3]]},{"k":"w","pts":[[67.46,30.71],[67.46,36.92],[63.55,36.92],[63.55,21.86],[67.46,21.86],[67.46,28.38],[72.54,21.86],[77.62,21.86],[71.09,29.78],[77.05,36.92],[72.22,36.92]]},{"k":"w","pts":[[11.7,11.63],[12.34,11.18],[13.05,10.92],[13.75,10.88],[14.42,11.06],[14.94,11.36],[15.35,11.77],[15.63,12.23],[15.76,12.76],[15.74,12.79],[13.91,12.79],[13.9,13.84],[17.02,13.86],[16.96,12.77],[16.75,11.93],[16.31,11.17],[15.69,10.55],[15.33,10.31],[14.87,10.07],[13.98,9.83],[13.1,9.82],[12.53,9.92],[12.14,10.05],[11.4,10.43],[10.67,11.06],[10.32,11.5],[10.1,11.86],[9.79,12.66],[9.68,13.24],[9.65,13.69],[9.75,14.59],[10.05,15.43],[10.28,15.85],[10.57,16.24],[11.14,16.79],[11.82,17.22],[12.58,17.5],[13.28,17.61],[14.08,17.59],[14.8,17.43],[15.48,17.12],[16.12,16.67],[16.67,16.08],[15.87,15.32],[15.37,15.86],[14.91,16.21],[14.4,16.44],[13.8,16.54],[13.1,16.51],[12.54,16.35],[11.96,16.04],[11.49,15.6],[11.17,15.15],[10.95,14.66],[10.82,14.12],[10.8,13.52],[10.87,12.98],[11.05,12.48],[11.32,12.03]]},{"k":"w","pts":[[30.86,15.26],[30.75,14.56],[30.44,13.94],[29.96,13.48],[29.63,13.3],[29.26,13.17],[29.23,13.11],[31.49,9.95],[30.12,9.96],[27.97,13.04],[27.78,13.02],[27.77,9.95],[26.84,9.96],[26.7,9.9],[26.65,10.05],[26.64,10.81],[26.63,17.16],[26.68,17.53],[26.85,17.46],[28.13,17.47],[28.82,17.43],[29.35,17.32],[29.78,17.14],[30.22,16.82],[30.57,16.37],[30.79,15.83]]},{"k":"k","pts":[[29.31,16.14],[29.06,16.28],[28.75,16.36],[27.79,16.41],[27.8,14.02],[28.47,14.03],[28.92,14.11],[29.27,14.28],[29.53,14.54],[29.72,14.95],[29.74,15.41],[29.6,15.83]]},{"k":"w","pts":[[40.33,13.74],[40.41,14.52],[40.64,15.24],[41.01,15.9],[41.49,16.48],[42.08,16.95],[42.75,17.31],[43.49,17.54],[44.28,17.62],[45.06,17.54],[45.8,17.31],[46.46,16.95],[47.04,16.47],[47.52,15.89],[47.88,15.23],[48.11,14.49],[48.19,13.71],[48.11,12.92],[47.88,12.18],[47.52,11.52],[47.03,10.94],[46.44,10.46],[45.77,10.11],[45.02,9.88],[44.22,9.8],[43.41,9.89],[42.62,10.16],[41.9,10.58],[41.27,11.13],[40.86,11.69],[40.56,12.31],[40.38,13.0]]},{"k":"k","pts":[[47.05,13.71],[47.0,14.29],[46.84,14.83],[46.59,15.31],[46.25,15.73],[45.84,16.07],[45.37,16.33],[44.84,16.49],[44.26,16.55],[43.7,16.49],[43.17,16.33],[42.69,16.07],[42.28,15.73],[41.94,15.32],[41.68,14.84],[41.52,14.3],[41.47,13.73],[41.52,13.13],[41.67,12.59],[41.93,12.1],[42.3,11.67],[42.73,11.33],[43.21,11.08],[43.71,10.93],[44.23,10.87],[44.81,10.93],[45.34,11.09],[45.82,11.35],[46.24,11.69],[46.58,12.11],[46.84,12.59],[47.0,13.13]]},{"k":"w","pts":[[60.61,9.8],[60.19,9.83],[59.78,9.92],[59.36,10.09],[59.0,10.3],[58.68,10.55],[58.38,10.88],[58.15,11.23],[57.98,11.59],[57.87,12.01],[57.82,12.51],[57.83,17.5],[58.96,17.47],[58.96,12.81],[59.04,12.03],[59.24,11.56],[59.58,11.2],[60.05,10.96],[60.59,10.87],[61.13,10.95],[61.61,11.19],[61.96,11.56],[62.17,12.04],[62.24,12.82],[62.24,17.47],[63.35,17.5],[63.38,17.46],[63.38,12.51],[63.33,12.01],[63.22,11.58],[63.04,11.21],[62.82,10.87],[62.54,10.57],[62.2,10.3],[61.84,10.08],[61.45,9.93],[61.02,9.83]]},{"k":"w","pts":[[76.96,13.65],[76.52,13.32],[75.97,13.11],[75.36,13.02],[74.55,13.01],[74.52,10.02],[74.44,9.95],[73.59,9.96],[73.43,9.88],[73.39,10.32],[73.39,16.94],[73.41,17.35],[73.46,17.53],[73.64,17.46],[75.1,17.47],[75.94,17.38],[76.55,17.16],[77.03,16.77],[77.28,16.44],[77.47,16.05],[77.58,15.63],[77.61,15.19],[77.56,14.76],[77.43,14.34],[77.23,13.97]]},{"k":"k","pts":[[76.1,16.16],[75.85,16.29],[75.53,16.38],[74.54,16.44],[74.55,14.06],[75.23,14.06],[75.68,14.13],[76.03,14.28],[76.28,14.52],[76.48,14.93],[76.51,15.4],[76.38,15.83]]}]};
const PBG = { dx: 14.73, dy: 3, X0: -4.73, X1: 815.27, Y0: 7, Y1: 581, YS: 46.96, NARROW: 0.8, CAP: 0.716, LOGO: { x: -4.73, y: 7, s: 0.6074362 } };
const pbgSx = X => X + PBG.dx, pbgSy = Y => PG.H - (Y + PBG.dy);   // DXF title block coordinates -> sheet mm (y down)
// text width as set in Arial Narrow at cap height h (mm)
const pbgTextW = (s, h, bold) => helvW(s, h / PBG.CAP, bold) * PBG.NARROW;
function pbgSplit2(s) {   // break a long title over two lines near the middle
  s = String(s || '').trim(); if (s.indexOf('\n') >= 0) return s.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 2);
  if (s.length <= 24) return [s]; const mid = s.length / 2; let best = -1;
  for (let i = 0; i < s.length; i++) if (s[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best < 0 ? [s] : [s.slice(0, best), s.slice(best + 1)];
}
function pbgItems(T, D) {
  T = T || {}; const up = v => String(v == null ? '' : v).toUpperCase();
  const L = [], R = [], X = [], F = [], C = [], A = [];   // A: the information fields (tag, position, value) - attributes in the DXF title block
  const ln = (x1, y1, x2, y2, w, grey) => L.push({ x1, y1, x2, y2, w: w || 0.13, grey: !!grey });
  const { X0, X1, Y0, Y1, YS } = PBG;
  R.push({ x: X0, y: Y0, w: X1 - X0, h: Y1 - Y0, lw: 0.75 });
  ln(X0, YS, X1, YS, 0.3);
  for (const x of [204.92, 213.98, 328.74, 340.43, 350.43, 367.02, 385.15, 418.52, 518.52, 535.83, 634.61, 651.93]) ln(x, Y0, x, YS);
  for (const x of [688.21, 705.53, 786.78, 797.31]) ln(x, Y0, x, 16.96);
  for (const y of [17.85, 22.7, 27.56, 32.41, 37.26, 42.11]) ln(204.92, y, 366.94, y, 0.13, true);
  ln(204.92, 13.0, 366.94, 13.0);
  for (const y of [16.99, 26.98, 36.97]) ln(367.02, y, 418.52, y);
  ln(518.61, 16.96, 815.27, 16.96); ln(634.61, 40.16, 815.27, 40.16);
  R.push({ x: 467.02, y: 32.94, w: 25.97, h: 10.01, lw: 0.13 });
  // text: x, y = vertical middle of the capitals; h = cap height; a = l/c/r; b = bold; i = italic
  const tx = (x, y, s, h, a, b, i, maxW, tag) => { s = String(s == null ? '' : s); let hh = h; if (s && maxW) { const w = pbgTextW(s, h, b); if (w > maxW) hh = +(h * maxW / w).toFixed(2); } const rec = { x, y, s, h: hh, a: a || 'c', b: !!b, i: !!i }; if (tag) { rec.tag = tag; A.push(rec); } if (s) X.push(rec); };
  for (const [s, x, y] of [['DESIGNED', 376.08, 41.97], ['DRAWN', 376.08, 31.98], ['CHECKED', 376.08, 21.99], ['APPROVED', 376.08, 12.0], ['PROJECT', 527.2, 31.96], ['DISCIPLINE', 527.22, 12.01]]) tx(x, y, s, 2.5, 'c', true);
  tx(643.27, 43.56, 'STATUS', 2.5, 'c', true); tx(643.27, 28.56 + 1.6, 'SHEET', 2.5, 'c', true); tx(643.27, 28.56 - 1.6, 'TITLE', 2.5, 'c', true);
  tx(643.27, 11.98 + 1.6, 'PROJECT', 2.5, 'c', true); tx(643.27, 11.98 - 1.6, 'NUMBER', 2.5, 'c', true);
  tx(696.87, 11.98 + 1.6, 'DRAWING', 2.5, 'c', true); tx(696.87, 11.98 - 1.6, 'NUMBER', 2.5, 'c', true); tx(792.04, 11.98, 'REV', 2.5, 'c', true);
  for (const [s, x] of [['REV', 209.45], ['REVISION DETAILS', 271.36], ['DRWN', 334.58], ["APP'D", 345.43], ['DATE', 358.69]]) tx(x, 10.0, s, 2.5, 'c');
  [['designed', 41.97], ['drawn', 31.98], ['checked', 21.99], ['approved', 12.0]].forEach(r => tx(401.8, r[1], up(T[r[0]]), 2.5, 'c', false, false, 31, r[0].toUpperCase()));
  const revs = (T.revs || []).slice(-7);
  for (let k = 0; k < 7; k++) { const r = revs[k] || {}, y = 13 + 4.85 * (k + 0.5), n = 'REV_' + (k + 1) + '_';   // seven revision rows, bottom row first, each a set of attributes
    tx(209.45, y, up(r.rev), 2.5, 'c', false, false, 7, n + 'NO'); tx(215.5, y, up(r.desc), 2.5, 'l', false, false, 111, n + 'DETAILS');
    tx(334.58, y, up(r.drwn), 2.5, 'c', false, false, 10, n + 'DRWN'); tx(345.43, y, up(r.appd), 2.5, 'c', false, false, 8.5, n + 'APPD'); tx(358.69, y, up(r.date), 2.5, 'c', false, false, 15, n + 'DATE'); }
  const proj = (T.proj || []).map(up).filter(Boolean).slice(0, 3), np = Math.max(1, proj.length);
  for (let k = 0; k < 3; k++) tx(585.2, 31.96 + (np - 1) * 3.05 - k * 6.1, proj[k] || '', 3.5, 'c', false, false, 96, 'PROJECT_' + (k + 1));
  tx(585.2, 11.98, up(T.disc), 3.5, 'c', false, false, 96, 'DISCIPLINE');
  tx(733.6, 43.56, up(T.status), 3.5, 'c', false, true, 160, 'STATUS');
  const st = pbgSplit2(up(T.sheet)), ns = Math.max(1, st.length); for (let k = 0; k < 2; k++) tx(733.6, 28.56 + (ns - 1) * 3.8 - k * 7.6, st[k] || '', 5.0, 'c', false, false, 158, 'SHEET_TITLE_' + (k + 1));
  tx(670.07, 11.98, up(T.projno), 5.0, 'c', false, false, 34, 'PROJECT_NUMBER'); tx(746.15, 11.98, up(T.dwgno), 5.0, 'c', false, false, 78, 'DRAWING_NUMBER'); tx(806.3, 11.98, up(T.rev), 5.0, 'c', false, false, 16, 'REVISION');
  X.push({ x: 480.0, y: 40.3, s: 'DO NOT SCALE', h: 2.5, a: 'c', b: false, i: false }, { x: 480.0, y: 35.6, s: 'FROM DRAWING', h: 2.5, a: 'c', b: false, i: false });
  // 'this drawing includes coloured information' note (PBG_Colour_Note block, placed as in the template)
  C.push({ x: 426.53, y: 37.39, r: 2.625, rgb: [169, 213, 111], l: 'G' }, { x: 431.32, y: 33.51, r: 2.625, rgb: [0, 101, 164], l: 'B' }, { x: 431.32, y: 40.96, r: 2.625, rgb: [235, 74, 138], l: 'R' });
  for (const c of C) X.push({ x: c.x, y: c.y, s: c.l, h: 2.25, a: 'c', b: true, i: false, col: '#fff' });
  X.push({ x: 449.44, y: 41.5, s: 'THIS DRAWING INCLUDES', h: 1.875, a: 'c', b: false, i: false }, { x: 449.44, y: 38.7, s: 'COLOURED INFORMATION', h: 1.875, a: 'c', b: false, i: false },
    { x: 449.44, y: 35.4, s: 'COPIES OF THIS DRAWING MUST BE', h: 1.35, a: 'c', b: false, i: false }, { x: 449.44, y: 33.6, s: 'PRODUCED IN COLOUR', h: 1.35, a: 'c', b: false, i: false });
  // scale: text and a graphic bar (80 mm long on the sheet, four equal segments)
  const step = niceSegment(D, 20), seg = step * 1000 / D, bx = 423.7, by0 = 16.2, bh = 2.0;
  tx(bx, 12.8, 'SCALE', 2.5, 'l'); tx(bx + 16.8, 12.8, '1: ' + D, 2.5, 'l', false, false, 0, 'SCALE'); tx(bx + 59.2, 12.8, 'SCALE IN m', 2.5, 'l');
  R.push({ x: bx, y: by0, w: 4 * seg, h: bh, lw: 0.13 }); F.push({ x: bx, y: by0, w: seg, h: bh }, { x: bx + 2 * seg, y: by0, w: seg, h: bh });
  for (let i = 0; i <= 4; i++) { ln(bx + i * seg, by0 + bh, bx + i * seg, by0 + bh + 1.2, 0.13); tx(bx + i * seg, 23.2, +(step * i).toFixed(2), 2.5, 'c', false, false, 0, 'SCALE_BAR_' + i); }
  return { L, R, X, F, C, A, step, seg };
}
function pbgLogoPaths() {   // logo polygons in sheet-relative DXF units, as {k:'k'|'w', pts:[[X,Y],...]}
  const s = PBG.LOGO.s; return (PBG_LOGO ? PBG_LOGO.polys : []).map(p => ({ k: p.k, pts: p.pts.map(q => [PBG.LOGO.x + q[0] * s, PBG.LOGO.y + q[1] * s]) }));
}
// the cells of the title block that can be edited by double-clicking (DXF title block coordinates): x0, x1, y0, y1; id = the form field behind each
const PBG_CELLS = [
  { id: 't_designed', x0: 385.15, x1: 418.52, y0: 36.97, y1: 46.96 }, { id: 't_by', x0: 385.15, x1: 418.52, y0: 26.98, y1: 36.97 },
  { id: 't_checked', x0: 385.15, x1: 418.52, y0: 16.99, y1: 26.98 }, { id: 't_approved', x0: 385.15, x1: 418.52, y0: 7, y1: 16.99 },
  { id: 't_proj', x0: 535.83, x1: 634.61, y0: 16.96, y1: 46.96 }, { id: 't_disc', x0: 535.83, x1: 634.61, y0: 7, y1: 16.96 },
  { id: 't_status', x0: 651.93, x1: 815.27, y0: 40.16, y1: 46.96 }, { id: 't_title', x0: 651.93, x1: 815.27, y0: 16.96, y1: 40.16 },
  { id: 't_job', x0: 651.93, x1: 688.21, y0: 7, y1: 16.96 }, { id: 't_dwg', x0: 705.53, x1: 786.78, y0: 7, y1: 16.96 }, { id: 't_rev', x0: 797.31, x1: 815.27, y0: 7, y1: 16.96 }
];
const PBG_REVCOLS = [['rev', 204.92, 213.98], ['desc', 213.98, 328.74], ['drwn', 328.74, 340.43], ['appd', 340.43, 350.43], ['date', 350.43, 366.94]];
/* ---- your own title block, from a DXF: drawn on every sheet instead of the PBG one. A drawing the shape of the sheet is a whole sheet (border and title block) and is
   stretched to it; anything else is a title block on its own, set in the bottom right corner (at its own size when that is in mm) inside a 10 mm border.
   The plan goes in the largest clear rectangle left on the sheet. Attributes and text such as {SCALE}, {DATE}, {DRAWING_NUMBER} are filled in. */
const TB_FIELD = { SCALE: 'scale', DATE: 'date', SHEETTITLE: 'sheet', TITLE: 'sheet', DRAWINGTITLE: 'sheet', SHEETNAME: 'sheet', SHEET1: 'sheet',
  DRAWINGNUMBER: 'dwgno', DRAWINGNO: 'dwgno', DWGNO: 'dwgno', DWGNUMBER: 'dwgno', DRGNO: 'dwgno', REV: 'rev', REVISION: 'rev', REVNO: 'rev',
  PROJECTNUMBER: 'projno', PROJECTNO: 'projno', PROJNO: 'projno', JOBNO: 'projno', JOBNUMBER: 'projno', PROJECT: 'proj0', PROJECT1: 'proj0', PROJECTNAME: 'proj0', CLIENT: 'proj0',
  PROJECT2: 'proj1', ADDRESS: 'addr', SITEADDRESS: 'addr', SITE: 'addr', PROJECT3: 'proj2', DESIGNED: 'designed', DESIGNEDBY: 'designed', DRAWN: 'drawn', DRAWNBY: 'drawn',
  CHECKED: 'checked', CHECKEDBY: 'checked', APPROVED: 'approved', APPROVEDBY: 'approved', DISCIPLINE: 'disc', STATUS: 'status' };
const TB_FORM = { sheet: 't_title', dwgno: 't_dwg', rev: 't_rev', projno: 't_job', proj0: 't_proj', proj1: 't_proj', proj2: 't_proj', addr: 't_proj', designed: 't_designed', drawn: 't_by', checked: 't_checked', approved: 't_approved', disc: 't_disc', status: 't_status' };
const tbKey = t => TB_FIELD[String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '')] || null;
function tbValue(f, T, D) {
  T = T || {}; const up = v => String(v == null ? '' : v).toUpperCase();
  if (f === 'scale') return '1:' + D; if (f === 'date') return genDateStr(); if (f === 'proj0' || f === 'proj1' || f === 'proj2') return up((T.proj || [])[+f.slice(-1)]);
  return up(T[f]);
}
function tbText(t, T, D) {   // what a text of the title block reads on this sheet, and the field behind it (if any)
  const k = t.tag ? tbKey(t.tag) : null; if (k) return { s: tbValue(k, T, D), f: k };
  let f = null; const s = String(t.raw || t.s || '').replace(/[{<\[%]\s*([A-Za-z0-9 _.-]+?)\s*[}>\]%]/g, (m, n) => { const kk = tbKey(n); if (!kk) return m; f = f || kk; return tbValue(kk, T, D); });
  return f ? { s, f } : { s: String(t.s || ''), f: null };   // no field in it: the text as drawn
}
function tbFromDxf(doc, name) {
  const prims = (doc.prims || []).filter(p => !(p.k === 'p' && p.hl)), bb = doc.bbox; if (!prims.length || !bb) throw new Error('There is nothing in that DXF to use as a title block.');
  const w = bb[2] - bb[0], h = bb[3] - bb[1]; if (!(w > 0 && h > 0)) throw new Error('That DXF has no size.');
  const SW = PG.W, SH = PG.H, full = Math.abs(Math.log((w / h) / (SW / SH))) < 0.07; let s, ox, oy;
  if (full) { s = Math.min(SW / w, SH / h); ox = (SW - w * s) / 2; oy = SH - (SH - h * s) / 2; }
  else {
    let s0 = doc.units ? doc.units * 1000 : 1; if (w * s0 < 30 && w * s0 * 25.4 <= 821) s0 *= 25.4;
    s = w * s0 <= 821 && h * s0 <= 574 && w * s0 >= 30 ? s0 : Math.min(821 / w, 574 / h); ox = 830 - w * s; oy = 584;
  }
  const X = x => ox + (x - bb[0]) * s, Y = y => oy - (y - bb[1]) * s, out = [];
  for (const p of prims) {
    if (p.k === 'p') out.push({ k: 'p', P: p.P.map(q => [X(q[0]), Y(q[1])]), c: !!p.c, col: p.col || '#000000', w: Math.max(0.13, Math.min(2, (p.w || 0) > 0 ? p.w : 0.25)) });
    else if (p.k === 'f') out.push({ k: 'f', L: p.L.map(r => r.map(q => [X(q[0]), Y(q[1])])), col: p.col || '#000000', a: p.a == null ? 1 : p.a });
    else if (p.k === 't') out.push({ k: 't', x: X(p.x), y: Y(p.y), h: p.h * s, r: -(p.r || 0) * 180 / Math.PI, s: p.s, raw: p.raw || null, tag: p.tag || null, col: p.col || '#000000', al: p.al || 'l', va: p.va || 'b' });
  }
  if (!full) out.push({ k: 'p', P: [[10, 10], [830, 10], [830, 584], [10, 584]], c: true, col: '#000000', w: 0.75 });   // the sheet border around a title block on its own
  // the largest clear rectangle: a 2 mm grid of the sheet with every line, fill and text marked
  const C = 2, GW = Math.ceil(SW / C), GH = Math.ceil(SH / C), occ = new Uint8Array(GW * GH), mark = (x, y) => { const i = Math.floor(x / C), j = Math.floor(y / C); if (i >= 0 && j >= 0 && i < GW && j < GH) occ[j * GW + i] = 1; };
  const box = (x0, y0, x1, y1) => { for (let j = Math.max(0, Math.floor(y0 / C)); j <= Math.min(GH - 1, Math.floor(y1 / C)); j++) for (let i = Math.max(0, Math.floor(x0 / C)); i <= Math.min(GW - 1, Math.floor(x1 / C)); i++) occ[j * GW + i] = 1; };
  const seg = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (C / 2)) + 1; for (let k = 0; k <= n; k++) mark(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); };
  let ox0 = 1e9, oy0 = 1e9, ox1 = -1e9, oy1 = -1e9; const grow = q => { ox0 = Math.min(ox0, q[0]); oy0 = Math.min(oy0, q[1]); ox1 = Math.max(ox1, q[0]); oy1 = Math.max(oy1, q[1]); };
  for (const p of out) {
    if (p.k === 'p') { p.P.forEach(grow); for (let i = 1; i < p.P.length; i++) seg(p.P[i - 1], p.P[i]); if (p.c && p.P.length > 2) seg(p.P[p.P.length - 1], p.P[0]); }
    else if (p.k === 'f') for (const r of p.L) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of r) { grow(q); a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } box(a, b, c, d); }
    else { const tw = Math.max(p.h, helvW(p.s || 'XXXX', p.h / 0.716) ), r = p.r * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r), x0 = p.al === 'c' ? -tw / 2 : p.al === 'r' ? -tw : 0;
      const pts = [[x0, 0], [x0 + tw, 0], [x0 + tw, -p.h * 1.2], [x0, -p.h * 1.2]].map(q => [p.x + q[0] * cs - q[1] * sn, p.y + q[0] * sn + q[1] * cs]); pts.forEach(grow);
      box(Math.min(...pts.map(q => q[0])), Math.min(...pts.map(q => q[1])), Math.max(...pts.map(q => q[0])), Math.max(...pts.map(q => q[1]))); }
  }
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = (i + 0.5) * C, y = (j + 0.5) * C; if (x < ox0 || x > ox1 || y < oy0 || y > oy1) occ[j * GW + i] = 1; }   // only inside the title block's own extent
  const hgt = new Int32Array(GW); let best = { a: 0 };
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) hgt[i] = occ[j * GW + i] ? 0 : hgt[i] + 1;
    const st = []; for (let i = 0; i <= GW; i++) { const hh = i < GW ? hgt[i] : 0; let start = i; while (st.length && st[st.length - 1][1] >= hh) { const [si, sh] = st.pop(); const a = sh * (i - si); if (a > best.a) best = { a, i0: si, i1: i, j1: j + 1, j0: j + 1 - sh }; start = si; } st.push([start, hh]); }
  }
  if (!best.a || best.a * C * C < 0.2 * SW * SH) throw new Error('No clear space for the plan was found in that title block: it needs a large empty area for the drawing.');
  const map = { x: best.i0 * C + 0.5, y: best.j0 * C + 0.5, w: (best.i1 - best.i0) * C - 1, h: (best.j1 - best.j0) * C - 1 };
  return { name: name || 'title block', full, prims: out, map, outer: { x: +ox0.toFixed(2), y: +oy0.toFixed(2), w: +(ox1 - ox0).toFixed(2), h: +(oy1 - oy0).toFixed(2) }, fields: out.filter(p => p.k === 't' && tbText(p, {}, 100).f).length };
}
function setTitleBlock(tb) { PG.customTB = tb && tb.prims && tb.map ? tb : null; }
function customTbSvg(T, D, edit) {   // the title block from your DXF, with its fields filled in
  const tb = PG.customTB, o = [`<g id="titleblock" data-layer="EX-TITLEBLOCK" class="ctb">`], hits = [];
  for (const p of tb.prims) if (p.k === 'f') o.push(`<path d="${p.L.map(r => r.map((q, i) => (i ? 'L' : 'M') + f2(q[0]) + ' ' + f2(q[1])).join('') + 'Z').join('')}" fill="${p.col}"${p.a < 1 ? ` fill-opacity="${f2(p.a)}"` : ''} fill-rule="evenodd" stroke="none"/>`);
  const byW = new Map(); for (const p of tb.prims) if (p.k === 'p') { const k = p.col + '|' + p.w; byW.set(k, (byW.get(k) || '') + p.P.map((q, i) => (i ? 'L' : 'M') + f2(q[0]) + ' ' + f2(q[1])).join('') + (p.c ? 'Z' : '')); }
  for (const [k, d] of byW) { const [col, w] = k.split('|'); o.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`); }
  for (const p of tb.prims) if (p.k === 't') {
    const v = tbText(p, T, D); if (!v.s && !(edit && v.f)) continue; const fs = p.h / 0.716, anchor = p.al === 'c' ? 'middle' : p.al === 'r' ? 'end' : 'start', dy = p.va === 't' ? fs * 0.72 : p.va === 'm' ? fs * 0.36 : 0;
    const lines = String(v.s).split('\n');
    if (v.f && edit && TB_FORM[v.f]) { const tw = Math.max(16, helvW(lines[0] || '', fs)), x0 = p.al === 'c' ? -tw / 2 : p.al === 'r' ? -tw : 0; hits.push(`<rect class="tbf" data-f="${TB_FORM[v.f]}" transform="translate(${f2(p.x)} ${f2(p.y)})${p.r ? ` rotate(${f2(p.r)})` : ''}" x="${f2(x0 - 1)}" y="${f2(dy - p.h - 1)}" width="${f2(tw + 2)}" height="${f2(p.h + 2)}" fill="#000" fill-opacity="0" pointer-events="all"/>`); }
    o.push(`<text transform="translate(${f2(p.x)} ${f2(p.y)})${p.r ? ` rotate(${f2(p.r)})` : ''}" font-family="Arial, Helvetica, sans-serif" font-size="${f2(fs)}" fill="${p.col === '#ffffff' ? '#000' : p.col}" text-anchor="${anchor}">${lines.map((l, i) => `<tspan x="0" y="${f2(dy + i * fs * 1.25)}">${esc(l)}</tspan>`).join('')}</text>`);
  }
  o.push(...hits, '</g>'); return o.join('');
}
function pbgSvgBlock(T, D, edit) {
  const it = pbgItems(T, D), o = [], fx = v => f2(pbgSx(v)), fy = v => f2(pbgSy(v));
  o.push(`<g id="titleblock" data-layer="EX-TITLEBLOCK">`);
  o.push(`<rect x="${fx(PBG.X0)}" y="${fy(PBG.YS)}" width="${f2(PBG.X1 - PBG.X0)}" height="${f2(PBG.YS - PBG.Y0)}" fill="#fff"/>`);
  for (const [grey, w] of [[false, 0.13], [true, 0.13], [false, 0.3]]) {
    const d = it.L.filter(l => l.grey === grey && l.w === w).map(l => `M${fx(l.x1)} ${fy(l.y1)}L${fx(l.x2)} ${fy(l.y2)}`).join('');
    if (d) o.push(`<path d="${d}" stroke="${grey ? '#6b6b6b' : '#000'}" stroke-width="${w}" fill="none"/>`);
  }
  for (const c of it.C) o.push(`<circle cx="${fx(c.x)}" cy="${fy(c.y)}" r="${f2(c.r)}" fill="rgb(${c.rgb.join(',')})"/>`);
  for (const f of it.F) o.push(`<rect x="${fx(f.x)}" y="${fy(f.y + f.h)}" width="${f2(f.w)}" height="${f2(f.h)}" fill="#000"/>`);
  for (const r of it.R) o.push(`<rect x="${fx(r.x)}" y="${fy(r.y + r.h)}" width="${f2(r.w)}" height="${f2(r.h)}" fill="none" stroke="#000" stroke-width="${r.lw}" stroke-linejoin="miter"/>`);
  // logo: black block with the lettering knocked out in white
  const lg = PBG.LOGO, lw = 88.49 * lg.s, lh = 65.79 * lg.s;
  o.push(`<rect x="${fx(lg.x)}" y="${fy(lg.y + lh)}" width="${f2(lw)}" height="${f2(lh)}" fill="#000"/>`);
  for (const p of pbgLogoPaths().slice(1)) o.push(`<path d="${p.pts.map((q, i) => (i ? 'L' : 'M') + fx(q[0]) + ' ' + fy(q[1])).join('')}Z" fill="${p.k === 'k' ? '#000' : '#fff'}"/>`);
  const k = -0.2126;   // italic slant
  for (const t of it.X) {
    const fs = t.h / PBG.CAP, w = helvW(t.s, fs, t.b) * PBG.NARROW;
    const x0 = t.a === 'c' ? t.x - w / 2 : t.a === 'r' ? t.x - w : t.x, base = t.y - 0.5 * t.h;
    o.push(`<text transform="matrix(${PBG.NARROW} 0 ${f2(t.i ? PBG.NARROW * k : 0)} 1 ${fx(x0)} ${fy(base)})" font-size="${f2(fs)}" font-family="Arial, Helvetica, sans-serif"${t.b ? ' font-weight="700"' : ''} fill="${t.col || '#000'}">${esc(t.s)}</text>`);
  }
  if (edit) {   // invisible hit areas over the editable text (screen only: never in the exported plan)
    const hit = (c, at) => o.push(`<rect class="tbf" ${at} x="${fx(c.x0)}" y="${fy(c.y1)}" width="${f2(c.x1 - c.x0)}" height="${f2(c.y1 - c.y0)}" fill="#000" fill-opacity="0" pointer-events="all"/>`);
    for (const c of PBG_CELLS) hit(c, `data-f="${c.id}"`);
    for (let r = 0; r < 7; r++) for (const [col, a, b] of PBG_REVCOLS) hit({ x0: a, x1: b, y0: 13 + 4.85 * r, y1: 13 + 4.85 * (r + 1) }, `data-rv="${r}" data-col="${col}"`);
  }
  o.push('</g>');
  return o.join('');
}

// transform for the adjustable building-outline group (offset in metres on the page axes, scale factor, rotation in degrees clockwise)
// structures drawn or edited by the person (polygons flagged struct): they follow the Buildings switch
const structList = o => (o && o.buildings !== false ? (o.shapes || []) : []).filter(s => s && s.struct && s.type === 'polygon' && s.pts && s.pts.length >= 3);
// the mapped building outlines in ground coordinates with the manual nudge / scale / rotation of the sliders applied (the same as the DXF), so they can be turned into editable structures
function bldgAdjusted(model, o) {
  const plan = model.plan, D = plan.D, tf = makeTransform(Object.assign({}, plan, { panX: 0, panY: 0 })), k = 1000 / D, c = Math.cos(plan.theta), s = Math.sin(plan.theta);
  const inv = (X, Y) => { const u = (X - PG.cx) / k, v = (PG.cy - Y) / k; return [plan.cx + c * u - s * v, plan.cy + s * u + c * v]; };
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const b of model.buildings || []) for (const r of b.rings) for (const q of r) { const t = tf(q[0], q[1]); x0 = Math.min(x0, t[0]); x1 = Math.max(x1, t[0]); y0 = Math.min(y0, t[1]); y1 = Math.max(y1, t[1]); }
  const pv = [(x0 + x1) / 2, (y0 + y1) / 2], off = (o && o.bOffset) || [0, 0], sc = (o && o.bScale) || 1, rr = ((o && o.bRot) || 0) * Math.PI / 180, cr = Math.cos(rr), sr = Math.sin(rr);
  return (model.buildings || []).map(b => b.rings.map(r => r.map(q => { const t = tf(q[0], q[1]), dx = (t[0] - pv[0]) * sc, dy = (t[1] - pv[1]) * sc; return inv(pv[0] + dx * cr - dy * sr + off[0] * k, pv[1] + dx * sr + dy * cr - off[1] * k); })));
}
function bldgTransform(off, sc, rot, D, pv) {
  off = off || [0, 0]; const k = 1000 / D, f = v => +(+v).toFixed(3);
  return `translate(${f(off[0] * k)} ${f(-off[1] * k)}) translate(${f(pv[0])} ${f(pv[1])}) rotate(${f(rot || 0)}) scale(${f(sc || 1)}) translate(${f(-pv[0])} ${f(-pv[1])})`;
}


