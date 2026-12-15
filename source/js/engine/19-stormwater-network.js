// ==============================================================================================================
// engine/19-stormwater-network.js – The proposed stormwater network: IPWEA pit types and sizes, pipes, cover and grades, the hydraulic grade line, IFD tables and the Rational Method.
// ==============================================================================================================
// ---- proposed stormwater network: pits and pipes drawn by the person. Pit types follow the IPWEA (Qld) standard drawings; levels and inverts are
// worked out in the app (surface levels from the surfaces in use, inverts from the cover and drops set in Settings) and only drawn here.
const PIT_TYPES = [
  { k: 'KIP', name: 'Kerb inlet pit – lip in line', inlet: true, sizes: ['1.2 m lintel', '1.8 m lintel', '2.4 m lintel', '3.0 m lintel', '3.6 m lintel'], def: '2.4 m lintel' },
  { k: 'KIL', name: 'Kerb inlet pit – kerb in line', inlet: true, sizes: ['1.2 m lintel', '1.8 m lintel', '2.4 m lintel', '3.0 m lintel', '3.6 m lintel'], def: '2.4 m lintel' },
  { k: 'APG', name: 'Anti-ponding gully', inlet: true, sizes: ['600 × 450 grate', '900 × 450 grate'], def: '600 × 450 grate' },
  { k: 'FIP', name: 'Field inlet pit (grated)', inlet: true, sizes: ['450 × 450', '600 × 600', '600 × 900', '900 × 900', '1050 × 1050', '1200 × 1200'], def: '600 × 600' },
  { k: 'GP', name: 'Grated gully pit', inlet: true, sizes: ['600 × 900', '900 × 900', '1200 × 900'], def: '900 × 900' },
  { k: 'MH', name: 'Manhole (access chamber)', inlet: false, sizes: ['1050 dia', '1200 dia', '1500 dia', '1800 dia', '2100 dia'], def: '1050 dia' },
  { k: 'JP', name: 'Junction pit (sealed lid)', inlet: false, sizes: ['450 × 450', '600 × 600', '600 × 900', '900 × 900', '1050 × 1050', '1200 × 1200'], def: '600 × 600' },
  { k: 'HW', name: 'Headwall / outlet', inlet: false, sizes: ['To suit pipe'], def: 'To suit pipe' },
  { k: 'ND', name: 'Node / bend (no pit)', inlet: false, sizes: ['—'], def: '—' }
];
const PIPE_DIA = [225, 300, 375, 450, 525, 600, 675, 750, 825, 900, 1050, 1200, 1350, 1500, 1650, 1800];
const PIPE_MAT = ['RCP', 'FRC', 'uPVC', 'HDPE', 'PP', 'GRP', 'DICL', 'CSP', 'RCBC'];
const PIPE_MAT_NAME = { RCP: 'Reinforced concrete', FRC: 'Fibre reinforced concrete', uPVC: 'PVC (uPVC)', HDPE: 'HDPE (smooth bore)', PP: 'Polypropylene', GRP: 'Glass reinforced plastic', DICL: 'Ductile iron, cement lined', CSP: 'Corrugated steel', RCBC: 'Reinforced concrete box culvert' };
const PIPE_N = { RCP: 0.013, FRC: 0.013, uPVC: 0.011, HDPE: 0.011, PP: 0.011, GRP: 0.011, DICL: 0.012, CSP: 0.024, RCBC: 0.013 };   // QUDM Table 7.16.3 (RCP, RCBC, FRC, uPVC, GRP); the others typical – check with the manufacturer   // Manning's n by material (typical values; each can be changed in Settings or on a pipe)
// ---- QUDM (IPWEA Qld 2017, 4th ed.) and ARR 2019 (v4.2) design values
// Table 4.5.3: C10 by 1-hour 10% AEP intensity (bands) and fraction impervious 0.2 … 1.0; fi = 0 from Table 4.5.4 (land cover and soil)
const QUDM_C10 = [[44, [0.44, 0.55, 0.67, 0.78, 0.84, 0.90]], [49, [0.49, 0.60, 0.70, 0.80, 0.85, 0.90]], [54, [0.55, 0.64, 0.72, 0.81, 0.86, 0.90]], [59, [0.60, 0.68, 0.75, 0.83, 0.86, 0.90]], [64, [0.65, 0.72, 0.78, 0.84, 0.87, 0.90]], [69, [0.71, 0.76, 0.80, 0.85, 0.88, 0.90]], [1e9, [0.74, 0.78, 0.82, 0.86, 0.88, 0.90]]];
const QUDM_C10_ZERO = {   // Table 4.5.4 columns: land description × soil permeability (rows by 1I10 band as above)
  bushH: [0.08, 0.10, 0.12, 0.13, 0.15, 0.17, 0.18], bushM: [0.24, 0.29, 0.35, 0.40, 0.44, 0.50, 0.53], bushL: [0.32, 0.39, 0.46, 0.53, 0.59, 0.66, 0.70],
  grassH: [0.16, 0.20, 0.23, 0.27, 0.30, 0.33, 0.35], grassM: [0.32, 0.39, 0.46, 0.53, 0.59, 0.66, 0.70], grassL: [0.40, 0.49, 0.58, 0.66, 0.70, 0.70, 0.70],
  poorH: [0.24, 0.29, 0.35, 0.40, 0.44, 0.50, 0.53], poorM: [0.40, 0.49, 0.58, 0.66, 0.70, 0.70, 0.70], poorL: [0.48, 0.59, 0.69, 0.70, 0.70, 0.70, 0.70] };
const C10_ZERO_NAME = { bushH: 'Dense bushland – high permeability', bushM: 'Dense bushland – medium permeability', bushL: 'Dense bushland – low permeability', grassH: 'Good grass cover / medium bush – high permeability', grassM: 'Good grass cover / medium bush – medium permeability', grassL: 'Good grass cover / medium bush – low permeability', poorH: 'Light cover / poor grass – high permeability', poorM: 'Light cover / poor grass – medium permeability', poorL: 'Light cover / poor grass – low permeability' };
const c10Band = i110 => { const v = +i110 || 0; for (let k = 0; k < QUDM_C10.length; k++) if (v <= QUDM_C10[k][0]) return k; return QUDM_C10.length - 1; };
const c10Zero = (i110, land) => (QUDM_C10_ZERO[land] || QUDM_C10_ZERO.grassM)[c10Band(i110)];
function c10Of(fi, i110, c0) {   // linear between the tabulated fraction impervious values
  const row = QUDM_C10[c10Band(i110)][1], F = [0, 0.2, 0.4, 0.6, 0.8, 0.9, 1.0], V = [c0 != null ? c0 : c10Zero(i110, 'grassM'), ...row], f = Math.max(0, Math.min(1, +fi || 0));
  for (let i = 1; i < F.length; i++) if (f <= F[i] + 1e-9) return V[i - 1] + (V[i] - V[i - 1]) * (f - F[i - 1]) / (F[i] - F[i - 1]);
  return 0.9;
}
// Table 7.12.1: acceptable grades (pipes flowing full) by diameter
const QUDM_GRADE = [[300, 20.0, 0.50], [375, 15.0, 0.40], [450, 11.0, 0.30], [525, 9.0, 0.25], [600, 7.5, 0.20], [675, 6.5, 0.18], [750, 5.5, 0.15], [900, 4.5, 0.12], [1050, 3.5, 0.10], [1200, 3.0, 0.10], [1350, 2.5, 0.10], [1500, 2.2, 0.10], [1650, 2.0, 0.10], [1800, 1.7, 0.10]];
const gradeLim = d => { let r = QUDM_GRADE[0]; for (const g of QUDM_GRADE) if ((d || 375) >= g[0]) r = g; return { max: r[1] / 100, min: r[2] / 100 }; };
// Table 7.10.1: minimum cover (m) by location, rigid (concrete, FRC) or flexible (plastic, thin metal) pipe; never under 300 mm
const PIPE_RIGID = { RCP: true, FRC: true, RCBC: true, DICL: true };
const COVER_LOC = { road: 'Road pavement / under kerb and channel', verge: 'Footpath / verge', traffic: 'Private property or park – occasional traffic', land: 'Private property or park – no traffic' };
function coverOf(loc, mat, cv) { const rigid = !!PIPE_RIGID[mat || 'RCP'], t = (cv && cv[loc || 'road']) || null; const def = { road: [0.6, 0.6], verge: [0.45, 0.6], traffic: [0.45, 0.45], land: [0.3, 0.45] }[loc || 'road'] || [0.6, 0.6]; const v = t ? (rigid ? t[0] : t[1]) : (rigid ? def[0] : def[1]); return Math.max(0.3, v); }
// Table 7.11.1: velocity limits (m/s) [absolute min, desirable min, desirable max, absolute max]
const QUDM_V = { part: [0.7, 1.2, 4.7, 7.0], full: [0.6, 1.0, 4.0, 6.0] };
// pit size from its depth to invert (QUDM Table 7.13.8 for allotment pits: up to 0.75 m 600 × 600, deeper 600 × 900; AS/NZS 3500.3 style steps), and big enough for its biggest pipe (150 mm clear each side)
const PIT_DEPTH_SIZES = [[0.6, '450 × 450'], [0.75, '600 × 600'], [1.2, '600 × 900'], [3.0, '900 × 900'], [4.0, '1050 × 1050'], [1e9, '1200 × 1200']];
function pitSizeFor(type, depth, dMax, steps) {
  const t = pitType(type); if (!['FIP', 'JP'].includes(t.k)) return null; const st = steps || PIT_DEPTH_SIZES, need = (dMax || 0) / 1000 * 1.2 + 0.3;
  let k = st.findIndex(s => depth <= s[0]); if (k < 0) k = st.length - 1;
  for (; k < st.length; k++) { const m = /(\d+)\s*×\s*(\d+)/.exec(st[k][1]); if (m && Math.min(+m[1], +m[2]) / 1000 >= need - 1e-6 && t.sizes.includes(st[k][1])) return st[k][1]; }
  return t.sizes[t.sizes.length - 1];
}
// ARR 2019 Book 9 Figure 9.5.14: initial pressure change coefficients ku at inlet structures (QUDM Table 7.16.10 for the bends)
function kuAuto(nIn, defl, grate, alignedIn) {
  if (!nIn) return 4.0;   // first pit at the top of a line
  if (nIn >= 2) return alignedIn ? 2.2 : 2.0;   // straight through with sidelines; right-angle change from opposed inflows
  if (grate) return defl <= 10 ? 1.4 : 1.4 + 0.3 * Math.min(1, defl / 90);   // with grate inflow: straight 1.4, 90° 1.7
  return defl <= 10 ? 0.2 : defl <= 45 ? 0.75 : 1.0;   // no grate inflow
}
// the lowest-cost line for a pipe: as high as it can be (shallow) while staying below every ceiling point (ground less cover and diameter, along its length),
// no steeper than it must be and no flatter than the minimum grade; u0, d0: the highest it may start and end (pit constraints); ceil: [[t, z]] along the pipe
function pipeLine(u0, d0, L, gmin, ceil) {
  const C = ceil.filter(c => c[1] != null && isFinite(c[1])); let u1 = u0; for (const c of C) if (c[0] <= 1e-6) u1 = Math.min(u1, c[1]);
  if (!(L > 0) || !isFinite(u1)) return { us: u1, ds: d0 };
  const dOf = u => { let d = Math.min(d0, u - gmin * L); for (const [t, z] of C) if (t > 1e-6) { const f = t / L; d = Math.min(d, (z - (1 - f) * u) / f); } return d; };
  let best = null; for (let k = 0; k <= 600; k++) { const u = u1 - k * 0.005, d = dOf(u); if (!isFinite(d)) continue; const f = u + d; if (!best || f > best.f + 1e-9) best = { f, u, d }; }
  return best ? { us: best.u, ds: best.d } : { us: u1, ds: dOf(u1) };
}
// critical depth / D of a circular pipe for a flow
function critDepth(Q, D) { if (!(Q > 0) || !(D > 0)) return 0; let lo = 1e-4, hi = 2 * Math.PI - 1e-4; for (let i = 0; i < 60; i++) { const th = (lo + hi) / 2, A = D * D / 8 * (th - Math.sin(th)), T = D * Math.sin(th / 2); if (Q * Q / 9.81 > A * A * A / T) lo = th; else hi = th; } const th = (lo + hi) / 2; return (1 - Math.cos(th / 2)) / 2; }
// sag grated inlet capacity (ARR 2019 Book 9 eq. 9.5.1 / 9.5.2; QUDM eq. 7.4 / 7.5): weir to 0.12 m of ponding, orifice beyond 0.43 m (weir between)
function grateCap(size, d, bf, kerbSide) { const m = /(\d+)\s*×\s*(\d+)/.exec(String(size || '')); if (!m || !(d > 0)) return null; const a = +m[1] / 1000, b = +m[2] / 1000, P = 2 * (a + b) - (kerbSide ? Math.max(a, b) : 0), A = a * b * 0.5, F = bf != null ? bf : 0.5;
  const weir = F * 1.66 * P * Math.pow(d, 1.5), orif = F * 0.67 * A * Math.sqrt(2 * 9.81 * d); return d <= 0.43 ? weir : orif; }
// QUDM 7.16: hydraulic grade line worked up from the outlet. net: pits / pipes with levels, R: ratNet results (flows, velocities), o: { tw (tailwater level or null), ku (pit id -> value), fb (freeboard, m) }
function hglNet(net, R, o) {
  o = o || {}; const byId = new Map(net.pits.map(p => [p.id, p])), outOf = new Map(), into = new Map(net.pits.map(p => [p.id, []])), P = new Map(), Q = new Map(), g2 = 2 * 9.81;
  for (const q of net.pipes) { if (!byId.has(q.us) || !byId.has(q.ds)) continue; outOf.set(q.us, q); into.get(q.ds).push(q); }
  const vh = v => v * v / g2;
  const visit = (pitId, hgl) => {   // the HGL at this pit is known: carry it up every pipe coming in
    for (const q of into.get(pitId)) {
      const x = R.pipes.get(q.id); if (!x) continue; const D = (q.dia || 375) / 1000, A = Math.PI * D * D / 4, ob = q.dsIL + D, obU = q.usIL + D;
      const n = x.n || 0.013, Sf = x.Q > 0 ? Math.pow(x.Q * n / (A * Math.pow(D / 4, 2 / 3)), 2) : 0, yn = x.y != null ? Math.min(1, x.y) * D : 0;
      const hDs = Math.max(hgl, q.dsIL + yn), hUs = Math.max(hDs + Sf * (q.len || 0), q.usIL + yn), full = hUs >= obU - 1e-6 || hDs >= ob - 1e-6;
      Q.set(q.id, { hDs, hUs, Sf, full, Vf: x.Q / A });
      // the pit at the top of this pipe: structure loss on the velocity in this (its outlet) pipe
      const p = byId.get(q.us), ins = into.get(p.id), a = byId.get(q.ds);
      let defl = 0, aligned = false; if (ins.length) { const dOut = [a.x - p.x, a.y - p.y]; const angs = ins.map(i => { const u = byId.get(i.us), dIn = [p.x - u.x, p.y - u.y], c = (dIn[0] * dOut[0] + dIn[1] * dOut[1]) / ((Math.hypot(...dIn) * Math.hypot(...dOut)) || 1); return Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI; }); defl = Math.min(...angs); aligned = defl <= 20; }
      const own = R.pits.get(p.id), grate = !!(own && own.ca > 0), ku = o.ku && o.ku[p.id] != null ? +o.ku[p.id] : kuAuto(ins.length, defl, grate, aligned);
      const Vo = x.Q > 0 ? (full ? x.Q / A : (x.V || x.Q / A)) : 0; let h = hUs + ku * vh(Vo);
      if (!full && h > obU) h = obU + ku * vh(x.Q / A);   // QUDM 7.16.15 case B: assume the outlet pipe runs full from the structure
      let Vu = 0; for (const i of ins) { const xi = R.pipes.get(i.id); if (xi && xi.Q > 0) Vu = Math.max(Vu, xi.Q / (Math.PI * Math.pow((i.dia || 375) / 1000, 2) / 4)); }
      const wse = h > obU ? h + 0.3 * vh(Vu) : h;   // QUDM eq. 7.9 where no chart is used
      const fb = p.sl != null ? p.sl - wse : null; P.set(p.id, { hgl: h, wse, ku, fb, ok: fb == null || fb >= (o.fb != null ? o.fb : 0.15) - 1e-6, defl });
      visit(p.id, h);
    }
  };
  for (const p of net.pits) { if (outOf.has(p.id)) continue;   // an outlet: the starting HGL (QUDM 7.16.5)
    const ins = into.get(p.id); let start = -Infinity;
    for (const q of ins) { const x = R.pipes.get(q.id); if (!x) continue; const D = (q.dia || 375) / 1000, ob = q.dsIL + D, yn = x.y != null ? Math.min(1, x.y) * D : 0, dc = critDepth(x.Q, D) * D, tw = o.tw != null && isFinite(o.tw) ? +o.tw : null;
      const s = tw == null ? q.dsIL + yn : tw > ob ? tw : tw >= q.dsIL + dc ? ob : q.dsIL + yn; start = Math.max(start, s); }
    if (!isFinite(start)) continue; P.set(p.id, { hgl: start, wse: start, ku: null, fb: p.sl != null ? p.sl - start : null, ok: true, outlet: true }); visit(p.id, start);
  }
  return { pits: P, pipes: Q };
}
// ---- Rational Method (QUDM): IFD tables, runoff coefficients, full and part-full pipe capacity (Colebrook-White), flows down the network and pipe sizing
const PIPE_KS = { RCP: 0.6, FRC: 0.3, uPVC: 0.06, HDPE: 0.06, PP: 0.06, GRP: 0.06, DICL: 0.15, CSP: 25, RCBC: 0.6 };   // pipe wall roughness ks (mm) for Colebrook-White
const C10_PERV = [[44, 0.44], [49, 0.49], [54, 0.55], [59, 0.60], [64, 0.65], [69, 0.70], [1e9, 0.70]];   // C10 at zero fraction impervious, by the 1 hour 10% AEP intensity (mm/h): QUDM Table 4.5.3 pattern (impervious C10 = 0.90)
const c10Perv = i110 => { if (!(i110 > 0)) return 0.70; for (const [m, c] of C10_PERV) if (i110 <= m) return c; return 0.70; };
const FY_AEP = [[63.2, 0.80], [39.35, 0.85], [18.13, 0.95], [10, 1.00], [5, 1.05], [2, 1.15], [1, 1.20]];   // QUDM frequency factors (1, 2, 5, 10, 20, 50 and 100 year ARI)
function fyOf(aep) {
  const a = +aep; if (!(a > 0)) return 1; if (a >= FY_AEP[0][0]) return FY_AEP[0][1]; if (a <= 1) return 1.2;
  for (let i = 1; i < FY_AEP.length; i++) { const [a0, f0] = FY_AEP[i - 1], [a1, f1] = FY_AEP[i]; if (a <= a0 && a >= a1) { const t = Math.log(a0 / a) / Math.log(a0 / a1); return +(f0 + (f1 - f0) * t).toFixed(4); } }
  return 1;
}
const aepLabel = a => { const v = +a; if (Math.abs(v - 63.2) < 0.05) return '63.2% AEP (1 EY)'; if (Math.abs(v - 39.35) < 0.05) return '39% AEP (0.5 EY)'; if (Math.abs(v - 18.13) < 0.05) return '18% AEP (0.2 EY)'; return (v >= 1 ? +v.toFixed(2) : v) + '% AEP'; };
// an IFD table pasted or loaded from the ARR Data Hub or the BoM (CSV or text): durations down the side, AEPs (or EYs) across the top, depths (mm) or intensities (mm/h)
function ifdParse(text) {
  const raw = String(text || '').replace(/\r/g, ''); if (!raw.trim()) return { err: 'There is nothing to read.' };
  const lines = raw.split('\n'), split = l => (/\t/.test(l) ? l.split('\t') : /,/.test(l) ? l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/) : l.trim().split(/\s{2,}|\s+(?=\d)/)).map(c => c.replace(/^\s*"|"\s*$/g, '').trim());
  const eyAep = ey => 100 * (1 - Math.exp(-ey));
  const colOf = c => { let s = String(c).replace(/[#*^]+/g, '').trim(); let m = /^(\d+(?:\.\d+)?)\s*%(?:\s*AEP)?$/i.exec(s) || /^AEP\s*(\d+(?:\.\d+)?)\s*%?$/i.exec(s); if (m) return +m[1]; m = /^(\d+(?:\.\d+)?)\s*EY$/i.exec(s); if (m) return +eyAep(+m[1]).toFixed(2); m = /^1\s*in\s*(\d+(?:\.\d+)?)$/i.exec(s); if (m) return +(100 / +m[1]).toFixed(3); m = /^(\d+)\s*(?:yr|year)s?\s*(?:ARI)?$/i.exec(s); if (m) return +eyAep(1 / +m[1]).toFixed(2); return null; };
  const durOf = c => { const s = String(c).trim().toLowerCase(); let m = /^(\d+(?:\.\d+)?)\s*(min|mins|minute|minutes|m)$/.exec(s); if (m) return +m[1]; m = /^(\d+(?:\.\d+)?)\s*(hour|hours|hr|hrs|h)$/.exec(s); if (m) return +m[1] * 60; m = /^(\d+(?:\.\d+)?)\s*(day|days|d)$/.exec(s); if (m) return +m[1] * 1440; return null; };
  let hdr = -1, cols = null;
  {   // a whole Data Hub results file has several tables with AEPs across the top (pre-burst depths, losses …): take the one under an IFD heading
    let best = -1e9; const BAD = /pre-?burst|loss|ratio|factor|temporal|areal|\barf\b|baseflow|increment|probabilit(y|ies) of|climate change factor/i, GOOD = /\bifd\b|intensity|rainfall depth|design rainfall|depths?\s*\(mm\)/i;
    for (let i = 0; i < lines.length; i++) { const c = split(lines[i]), a = c.map(colOf), k = a.filter(v => v != null).length; if (k < 2) continue;
      let sc = k, ctx = ''; for (let j = Math.max(0, i - 8); j < i; j++) ctx += ' ' + lines[j]; if (GOOD.test(ctx) || GOOD.test(lines[i])) sc += 20; if (BAD.test(ctx)) sc -= 30;
      let rows = 0; for (let j = i + 1; j < Math.min(lines.length, i + 60); j++) { const c2 = split(lines[j]); if (c2.length >= 2 && (durOf(c2[0]) != null || /^\d+(\.\d+)?$/.test(c2[0]))) rows++; else if (rows > 2) break; } sc += Math.min(rows, 30) * 0.5;
      if (sc > best) { best = sc; hdr = i; cols = a; } }
  }
  if (hdr < 0) return { err: 'No row of AEPs (such as 63.2%, 50%, 20%, 10%, 5%, 2%, 1%) was found.' };
  const aepIdx = cols.map((v, j) => v != null ? j : -1).filter(j => j >= 0), durs = [], V = [];
  for (let i = hdr + 1; i < lines.length; i++) {
    const c = split(lines[i]); if (c.length < 2) { if (durs.length > 3 && !lines[i].trim()) break; continue; }
    let d = durOf(c[0]); const minCol = c.findIndex((x, j) => j > 0 && j < aepIdx[0] && /^\d+(\.\d+)?$/.test(x)); if (minCol > 0 && /min/i.test(lines[hdr].split(/[,\t]/)[minCol] || '')) d = +c[minCol]; else if (d == null && /^\d+(\.\d+)?$/.test(c[0]) && aepIdx[0] > 0) d = +c[0];
    if (d == null) { if (durs.length > 3 && /[a-z]{4,}/i.test(c[0]) && !durOf(c[0])) break; continue; }
    const row = aepIdx.map(j => { const v = parseFloat(c[j]); return isFinite(v) ? v : null; }); if (row.every(v => v == null)) continue;
    durs.push(d); V.push(row);
  }
  if (durs.length < 2) return { err: 'No durations (such as 5 min, 10 min, 1 hour) with values were found under the AEPs.' };
  const head = lines.slice(0, hdr + 1).join(' ').toLowerCase(), all = raw.toLowerCase();
  let kind = /mm\s*\/\s*h|intensit/.test(head) ? 'int' : /depth|\(mm\)|rainfall depth/.test(head) ? 'depth' : null;
  if (!kind) { const j = durs.findIndex(d => d >= 60), k = durs.findIndex(d => d <= 10); kind = j >= 0 && k >= 0 && V[j][0] > V[k][0] ? 'depth' : 'int'; }   // depths grow with duration, intensities fall
  const I = V.map((r, i) => r.map(v => v == null ? null : kind === 'depth' ? v / (durs[i] / 60) : v));
  const ll = /lat(?:itude)?[^\d-]*(-?\d+\.\d+)[\s\S]{0,80}?lon(?:gitude)?[^\d-]*(-?\d+\.\d+)/i.exec(raw);
  const src = /arr data hub|data\.arr-software/.test(all) ? 'ARR Data Hub' : /bureau of meteorology|bom\.gov|revised-ifd|ifd design rainfall/.test(all) ? 'BoM 2016 IFD' : 'IFD table';
  const ord = durs.map((d, i) => i).sort((a, b) => durs[a] - durs[b]);
  return { src, kind, lat: ll ? +ll[1] : null, lon: ll ? +ll[2] : null, aeps: aepIdx.map(j => cols[j]), durs: ord.map(i => durs[i]), I: ord.map(i => I[i].map(v => v == null ? null : +v.toFixed(3))) };
}
function ifdI(ifd, dur, aep) {   // intensity (mm/h) for a duration (min) and AEP (%): log-log between durations, log between AEPs
  if (!ifd || !ifd.durs || !ifd.durs.length) return null; const D = ifd.durs, A = ifd.aeps, d = Math.max(D[0], Math.min(D[D.length - 1], +dur || D[0]));
  const at = j => { let i = 1; while (i < D.length - 1 && D[i] < d) i++; const d0 = D[i - 1], d1 = D[i], v0 = ifd.I[i - 1][j], v1 = ifd.I[i][j]; if (v0 == null || v1 == null) return v0 ?? v1; if (d <= d0) return v0; const t = Math.log(d / d0) / Math.log(d1 / d0); return Math.exp(Math.log(v0) + (Math.log(v1) - Math.log(v0)) * t); };
  const a = +aep, ex = A.findIndex(x => Math.abs(x - a) < 0.01); if (ex >= 0) return at(ex);
  const idx = A.map((x, j) => j).sort((p, q) => A[q] - A[p]); let lo = null, hi = null;   // AEPs from frequent to rare
  for (const j of idx) { if (A[j] >= a) lo = j; else { hi = j; break; } } if (lo == null || hi == null) return null;
  const v0 = at(lo), v1 = at(hi), t = Math.log(A[lo] / a) / Math.log(A[lo] / A[hi]); return v0 && v1 ? Math.exp(Math.log(v0) + (Math.log(v1) - Math.log(v0)) * t) : null;
}
// ---- the ARR Data Hub (data.arr-software.org, version 2026v1 on) answers a plain GET request with the IFD depth tables for a point: BoMIFD=1 asks for its default table for the place
// (on the 2030 and the 1961-1990 baselines), AllIFDDatasets=1 for every dataset it holds there (BoM 2016 everywhere; QRA SEQ 2025 in south-east Queensland)
const arrIfdUrl = (lat, lon, fmt, base) => (base || 'https://data.arr-software.org/') + '?lon_coord=' + (+lon).toFixed(5) + '&lat_coord=' + (+lat).toFixed(5) + '&type=' + (fmt || 'text') + '&BoMIFD=1&AllIFDDatasets=1';
// asks for the tables, through the relay when there is one and then the Data Hub itself. The Data Hub does not send the header that lets a web page read its answer (Access-Control-Allow-Origin),
// so a relay (a small Cloudflare Worker) passes the same request on and adds it. Resolves with the text of the first answer; rejects with the reasons, in order.
async function arrIfdFetch(lat, lon, relay, ms) {
  const wait = ms || 45000, routes = (relay ? [['the relay', arrIfdUrl(lat, lon, 'text', relay)]] : []).concat([['the Data Hub', arrIfdUrl(lat, lon)]]), whys = [];
  for (const [who, u] of routes) {
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), wait);
    try { const r = await fetch(u, { signal: ac.signal }); if (!r.ok) throw new Error('answered ' + r.status); const t = await r.text(); clearTimeout(to); return t; }
    catch (e) { clearTimeout(to); whys.push(who + ' ' + (e && e.name === 'AbortError' ? 'gave no answer in ' + Math.round(wait / 1000) + ' seconds' : e && /^answered \d/.test(e.message) ? e.message : 'could not be reached by the browser')); }
  }
  const err = new Error(whys.join('; ')); err.whys = whys; throw err;
}
// every IFD depth table in a Data Hub answer – its text or JSON output, the .txt saved from its results page, or the tables copied from that page:
// [{ name, group, durs (min), aeps (%), D (mm, by duration then AEP), meta, lat, lon, version }]. None when the text is not the Data Hub's.
function arrIfdTables(payload) {
  const out = [], numOk = v => typeof v === 'number' && isFinite(v);
  const add = (name, group, durs, aeps, D, meta, c) => {
    if (!(durs.length >= 2 && aeps.length >= 2 && D.length === durs.length) || !durs.every(d => numOk(d) && d > 0) || !aeps.every(a => numOk(a) && a > 0 && a < 100)) return;
    const rows = D.map(r => aeps.map((a, j) => (numOk(r[j]) && r[j] > 0 ? r[j] : null))); if (!rows.some(r => r.some(v => v != null))) return;
    const ord = durs.map((d, i) => i).sort((p, q) => durs[p] - durs[q]); let nm = String(name || '').trim() || 'IFD table ' + (out.length + 1); while (out.some(t => t.name === nm)) nm += ' (2)';
    out.push({ name: nm, group: group || '', durs: ord.map(i => durs[i]), aeps: aeps.slice(), D: ord.map(i => rows[i]), meta: meta || {}, lat: c.lat, lon: c.lon, version: c.version });
  };
  let obj = null; if (payload && typeof payload === 'object') obj = payload; else { const s = String(payload == null ? '' : payload).trim(); if (s[0] === '{') { try { obj = JSON.parse(s); } catch (e) { return out; } } }
  if (obj) {   // type=json: layers.RecIFD and layers.AllIFDDatasets hold tables as { index: [min], columns: [AEP %], data: [[mm]] }
    const inp = obj.input_data || {}, c = { lat: numOk(+inp.Latitude) ? +inp.Latitude : null, lon: numOk(+inp.Longitude) ? +inp.Longitude : null, version: String(obj.datahub_version || '') };
    const walk = (node, group, name, depth) => { if (!node || typeof node !== 'object' || Array.isArray(node) || depth > 4) return;
      if (Array.isArray(node.index) && Array.isArray(node.columns) && Array.isArray(node.data)) { add(name, group, node.index.map(Number), node.columns.map(Number), node.data.map(r => (Array.isArray(r) ? r.map(Number) : [])), {}, c); return; }
      for (const k of Object.keys(node)) walk(node[k], group, name == null ? k : name + ' / ' + k, depth + 1); };
    const L = obj.layers && typeof obj.layers === 'object' ? obj.layers : {}; for (const g of Object.keys(L)) if (/ifd/i.test(g)) walk(L[g], g, null, 0);
    return out;
  }
  const lines = String(payload == null ? '' : payload).replace(/\r/g, '').split('\n'), HDR = /^\s*"?\s*min\s*\(h\)\s*\\\s*AEP\s*\(%\)/i, isTag = l => /^\s*\[[^\]]+\]\s*$/.test(l);
  const clean = x => x.replace(/^\s*"|"\s*$/g, '').trim();   // cells split on tabs (copied from the results page), commas (the text output), or spaces
  const cells = l => { if (/\t/.test(l)) return l.split('\t').map(clean); if (/,/.test(l)) return l.split(',').map(clean); const m = /^\s*(min\s*\(h\)\s*\\\s*AEP\s*\(%\)|\d+(?:\.\d+)?\s*(?:\([^)]*\))?)\s+(.*)$/i.exec(l); return m ? [m[1]].concat(m[2].trim().split(/\s+/)) : [l.trim()]; };
  const txt = lines.join('\n'), lm = /^\s*Latitude\s*[,\t]\s*(-?\d+(?:\.\d+)?)\s*$/im.exec(txt), gm = /^\s*Longitude\s*[,\t]\s*(-?\d+(?:\.\d+)?)\s*$/im.exec(txt), vm = /Data Hub Version\s*[,\t:]\s*([^\n]+)/i.exec(txt);
  const c = { lat: lm ? +lm[1] : null, lon: gm ? +gm[1] : null, version: vm ? vm[1].trim() : '' }, stack = [];
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (isTag(ln)) { const tag = ln.trim().slice(1, -1); if (/^END_/.test(tag)) { if (stack.length && stack[stack.length - 1] === tag.slice(4)) stack.pop(); } else if (!/_META$/.test(tag) && tag !== 'STARTTXT' && tag !== 'ENDTXT') stack.push(tag); continue; }
    if (!HDR.test(ln)) continue;
    const aeps = cells(ln).slice(1).map(parseFloat); while (aeps.length && !numOk(aeps[aeps.length - 1])) aeps.pop();
    let k = i - 1; while (k >= 0 && (!lines[k].trim() || isTag(lines[k]))) k--;
    let name = k >= 0 ? lines[k].replace(/\s*\|\s*Download.*$/i, '').replace(/^#+\s*/, '').trim() : ''; if (name.length > 90 || /^\d/.test(name) || /^[A-Za-z ]+[,\t]/.test(name)) name = '';
    const durs = [], D = []; let j = i + 1, other = /pre-?burst|ratio|loss/i.test(name) || (stack.length > 0 && !/ifd/i.test(stack[0]));   // the pre-burst tables have the same heading row, with a ratio in brackets after each depth
    for (; j < lines.length; j++) { const cc = cells(lines[j]), m = /^(\d+(?:\.\d+)?)\s*(?:\(|$)/.exec(cc[0] || ''); if (!m || cc.length < 2) break; const row = cc.slice(1).map(parseFloat); if (!row.some(numOk)) break; if (cc.slice(1).some(x => /\(/.test(x))) other = true; durs.push(+m[1]); D.push(row); }
    const meta = {};
    if (j < lines.length && /_META\]\s*$/.test(lines[j]) && isTag(lines[j])) { for (j++; j < lines.length && !isTag(lines[j]); j++) { const p = lines[j].indexOf(','); if (p <= 0) continue;
      meta[lines[j].slice(0, p).trim()] = lines[j].slice(p + 1).replace(/<a [^>]*href="([^"]+)"[^>]*>.*?<\/a>/gi, '$1').replace(/(<br\s*\/?>|<\/br>)+/gi, '; ').replace(/<[^>]+>/g, '').replace(/:;\s*/g, ': ').trim(); } }
    if (!other) add(name, stack[0] || '', durs, aeps, D, meta, c); i = j - 1;
  }
  return out;
}
// what a Data Hub table is, in a line, from its name; and the figures to tell the tables apart: the 1 hour depths at 10% and 1% AEP
const arrIfdAbout = t => { const n = t.name, m = t.meta || {};
  return /default.*(current|2030)/i.test(n) ? 'The Data Hub default for this place, scaled to 2030 (its current climate)' : /default.*historical/i.test(n) ? 'The Data Hub default on the 1961–1990 baseline (no warming added)' : /default.*native/i.test(n) ? 'The Data Hub default dataset on its own baseline, as published'
    : /\bbom\b/i.test(n) ? 'Bureau of Meteorology 2016 IFD, as on the BoM page (1961–1990 baseline)' : /qra/i.test(n) ? 'QRA south-east Queensland 2025 IFD on its own (2010 baseline)' : m.Baseline ? 'Baseline ' + m.Baseline : 'A table from the Data Hub'; };
const arrIfdAt = (t, dur, aep) => { const i = t.durs.indexOf(dur), j = t.aeps.findIndex(a => Math.abs(a - aep) < 0.01); return i >= 0 && j >= 0 ? t.D[i][j] : null; };
const arrIfdNote = t => { const a = arrIfdAt(t, 60, 10), b = arrIfdAt(t, 60, 1), m = t.meta || {}; return arrIfdAbout(t) + (m.Datasets ? ' · ' + m.Datasets : '') + (a != null && b != null ? ' · 1 hour: ' + a + ' mm at 10% AEP, ' + b + ' mm at 1% AEP' : ''); };
// one of those tables as the IFD table the page works with (intensities in mm/h, from the depths)
function arrIfdTable(t, lat, lon) {
  const m = t.meta || {}, la = t.lat != null ? t.lat : lat != null && isFinite(+lat) ? +lat : null, lo = t.lon != null ? t.lon : lon != null && isFinite(+lon) ? +lon : null;
  return { src: 'ARR Data Hub', kind: 'depth', lat: la, lon: lo, aeps: t.aeps.slice(), durs: t.durs.slice(), I: t.D.map((r, i) => r.map(v => (v == null ? null : +(v / (t.durs[i] / 60)).toFixed(3)))), label: t.name,
    hub: { table: t.name, about: arrIfdAbout(t), datasets: m.Datasets || '', baseline: m.Baseline || m['Native Baseline'] || '', version: t.version || '', at: m['Time Accessed'] || '' } };
}
const NU = 1.0e-6, G = 9.81;
function cwFull(Dm, S, ksmm, nu) {   // Colebrook-White, pipe flowing full: V (m/s) and Q (m3/s)
  if (!(Dm > 0) || !(S > 0)) return { V: 0, Q: 0 }; const k = (ksmm || 0.6) / 1000, v = nu || NU, r = Math.sqrt(2 * G * Dm * S);
  const V = -2 * r * Math.log10(k / (3.7 * Dm) + 2.51 * v / (Dm * r)); return { V, Q: V * Math.PI * Dm * Dm / 4 };
}
function manFull(Dm, S, n) {   // Manning, pipe flowing full: V = R^(2/3) S^(1/2) / n with R = D / 4
  if (!(Dm > 0) || !(S > 0) || !(n > 0)) return { V: 0, Q: 0 }; const V = Math.pow(Dm / 4, 2 / 3) * Math.sqrt(S) / n; return { V, Q: V * Math.PI * Dm * Dm / 4 };
}
const pipeFull = (Dm, S, fr) => fr && fr.m === 'cw' ? cwFull(Dm, S, fr.ks) : manFull(Dm, S, fr ? fr.n : 0.013);
const pipeFric = (q, o) => { const mat = q.mat || 'RCP', m = o && o.fric === 'cw' ? 'cw' : 'man'; return { m, mat, n: +q.nSet > 0 ? +q.nSet : (o && o.n && +o.n[mat] > 0 ? +o.n[mat] : PIPE_N[mat] || 0.013), nAuto: !(+q.nSet > 0), ks: (o && o.ks && o.ks[mat]) || PIPE_KS[mat] || 0.6 }; };
function partFull(ratio) {   // a circular pipe part full (Manning shape): depth / D and V / Vfull for Q / Qfull
  if (!(ratio > 0)) return { y: 0, v: 0 }; const f = th => { const A = (th - Math.sin(th)) / (2 * Math.PI), P = th / (2 * Math.PI), R = A / P; return { q: A * Math.pow(R, 2 / 3), v: Math.pow(R, 2 / 3), th }; };
  const qMax = f(5.278).q; if (ratio >= qMax) return { y: 1, v: 1, sur: ratio > 1 };
  let a = 1e-4, b = 5.278; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (f(m).q < ratio) a = m; else b = m; } const r = f((a + b) / 2);
  return { y: (1 - Math.cos(r.th / 2)) / 2, v: r.v };
}
// flows down the network: each pit gathers its catchment (C = Fy·C10, C10 from the fraction impervious) and everything upstream; the time of concentration is the longest
// time to the pit (catchment time, then pipe travel at the part-full velocity); Q = C·I·A / 360. net: { pits, pipes } with drnCompute's levels; cats: Map id → { area m², fi, tc min, name }
function ratNet(net, cats, o) {   // QUDM 4.3–4.7: Q = Cy·I·A/360, Cy = Fy·C10 (≤ 1), C10 from Table 4.5.3 / 4.5.4, tc to the nearest minute and at least 5 min; partial area check (impervious part alone at the paved standard inlet time)
  const fy = fyOf(o.aep), c0 = o.c10p != null ? +o.c10p : c10Zero(o.i110, o.land || 'grassM'), up = 1 + (+o.uplift || 0) / 100, byId = new Map(net.pits.map(p => [p.id, p])), outOf = new Map(), into = new Map(net.pits.map(p => [p.id, []]));
  for (const q of net.pipes) { if (!byId.has(q.us) || !byId.has(q.ds)) continue; outOf.set(q.us, q); into.get(q.ds).push(q); }
  const indeg = new Map(net.pits.map(p => [p.id, into.get(p.id).length])), queue = net.pits.filter(p => !indeg.get(p.id)), order = [];
  while (queue.length) { const p = queue.shift(); order.push(p); const q = outOf.get(p.id); if (q) { indeg.set(q.ds, indeg.get(q.ds) - 1); if (!indeg.get(q.ds)) queue.push(byId.get(q.ds)); } }
  const P = new Map(), Q = new Map(), pipeOrder = [], tcR = t => Math.max(5, Math.round(t)), Iat = t => { const I = ifdI(o.ifd, tcR(t), o.aep); return I != null ? I * up : null; };
  for (const p of order) {
    const c = p.cat != null ? cats.get(String(p.cat)) : null, r = { id: p.id, A: 0, fi: null, c10: null, cy: null, ca: 0, cai: 0, tcOwn: null, tcImp: null };
    if (c && c.area > 0) { const fi = Math.max(0, Math.min(1, +c.fi || 0)); r.A = c.area / 1e4; r.fi = fi; r.c10 = c10Of(fi, o.i110, c0); r.cy = Math.min(1, fy * r.c10); r.ca = r.cy * r.A; r.tcOwn = +c.tc > 0 ? +c.tc : (o.tc0 || c.tcAuto || 10); r.tcSrc = +c.tc > 0 ? 'catchment' : o.tc0 ? 'default' : c.tcAuto ? 'QUDM Table 4.6.2' : 'assumed 10 min'; r.cat = c.name;
      if (fi > 0) { r.cai = Math.min(1, fy * 0.9) * r.A * fi; r.tcImp = 5; } }
    let tc = r.tcOwn, sca = r.ca, tci = r.tcImp, scai = r.cai, from = null;
    for (const q of into.get(p.id)) { const s = Q.get(q.id); if (!s) continue; sca += s.sca; scai += s.scai; const t = s.tc + s.tt; if (tc == null || t > tc) { tc = t; from = q.id; } if (s.scai > 0) { const ti = s.tci + s.tt; if (tci == null || ti > tci) tci = ti; } }
    const Ip = tc != null && r.ca > 0 ? Iat(r.tcOwn) : null; r.qOwn = Ip != null ? r.ca * Ip / 360 : 0;   // the flow into this pit from its own catchment (for the inlet capacity check)
    r.tc = tc; r.sca = sca; r.tci = tci; r.scai = scai; r.crit = from; P.set(p.id, r);
    const q = outOf.get(p.id); if (!q) { const Iu = tc != null && sca > 0 ? Iat(tc) : null; r.Q = Iu != null ? sca * Iu / 360 : 0; continue; }
    const Iu = tc != null && sca > 0 ? Iat(tc) : null, I = Iu != null ? Iu / up : null, qFull = Iu != null ? sca * Iu / 360 : 0, Ii = tci != null && scai > 0 ? Iat(tci) : null, qImp = Ii != null ? scai * Ii / 360 : 0, flow = Math.max(qFull, qImp);
    const D = (q.dia || 375) / 1000, S = q.grade != null && q.grade > 0 ? q.grade : null, fr = pipeFric(q, o), ks = fr.ks, cap = S ? pipeFull(D, S, fr) : { V: 0, Q: 0 };
    const pf = cap.Q > 0 ? partFull(flow / cap.Q) : { y: null, v: null }, V = cap.Q > 0 && flow > 0 ? Math.max(0.3, cap.V * pf.v) : cap.V, tt = q.len > 0 && V > 0 ? q.len / V / 60 : 0;
    Q.set(q.id, { id: q.id, tc: tc != null ? tc : 0, tcR: tc != null ? tcR(tc) : null, sca, scai, tci: tci != null ? tci : 0, I, Iu, Q: flow, qFull, qImp, partial: qImp > qFull, D, S, ks, fr, n: fr.n, Qcap: cap.Q, Vf: cap.V, V: flow > 0 ? V : null, y: pf.y, ratio: cap.Q > 0 ? flow / cap.Q : null, tt, ok: cap.Q > 0 ? flow <= cap.Q * 1.0001 : flow <= 0 });
    pipeOrder.push(q.id);
  }
  return { fy, c10p: c0, c0, up, pits: P, pipes: Q, order: pipeOrder, pitOrder: order.map(p => p.id), noIfd: !(o.ifd && o.ifd.durs && o.ifd.durs.length) };
}
// the smallest standard pipe that carries its flow full, never smaller than the pipes coming in (or a minimum diameter)
function ratPick(Qd, S, fr, dMin) { if (typeof fr === 'number') fr = { m: 'cw', ks: fr }; for (const d of PIPE_DIA) { if (d < dMin) continue; if (!(S > 0)) return d; const c = pipeFull(d / 1000, S, fr); if (c.Q >= Qd) return d; } return PIPE_DIA[PIPE_DIA.length - 1]; }
// ---- DRAINS (Watercom) import XML: header, catchments, pipes, nodes; one tab per level, CRLF. Catchments attach to the node nearest their coordinates,
// pipes by node names. Catchments go in as EIA (PavedPct) and PA (GrassedPct) from the fraction impervious, RIA (SuppPct) 0.
function drainsXml(net, cats, o) {
  o = o || {}; const T = '\t', L = [], tag = (k, v, d) => L.push(T.repeat(d || 1) + '<' + k + '>' + String(v == null ? '' : v).replace(/[–—]/g, '-').replace(/×/g, 'x').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7e]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</' + k + '>');
  const f3 = v => v == null || !isFinite(v) ? '' : (+v).toFixed(3), f2 = v => v == null || !isFinite(v) ? '' : (+v).toFixed(2);
  let id = +o.idStart || 1001; const warn = [], byId = new Map(net.pits.map(p => [p.id, p])), outOf = new Set(net.pipes.map(q => q.us)), nm = p => String(p.name || (p.num + '/' + p.line));
  L.push('<Header>'); tag('Description', o.desc || 'Stormwater network exported from Groundwork'); tag('Company', o.company || ''); tag('Web', ''); tag('Application', 'DRAINS'); tag('DrainsVersion', o.drainsVersion || '2024.11'); tag('DocumentVersion', o.docVersion || '1'); L.push('</Header>');
  let nc = 0; const taken = new Set(net.pits.map(nm).concat(net.pipes.map(q => { const a = byId.get(q.us), b = byId.get(q.ds); return a && b ? nm(a) + '-' + nm(b) : ''; })));
  for (const p of net.pits) {
    if (p.cat == null) continue; const c = cats.get(String(p.cat)); if (!c || !(c.area > 0)) continue;
    const fi = Math.max(0, Math.min(1, +c.fi || 0)), eia = Math.round(fi * 1000) / 10, tc = +c.tc > 0 ? +c.tc : (+o.tc0 || 5);
    let cn = String(c.name || nm(p)); if (taken.has(cn)) cn = 'C' + cn; while (taken.has(cn)) cn += '_'; taken.add(cn);
    L.push('<Catchment>'); tag('Name', cn); tag('DRAINSid', id++); tag('Area_ha', (c.area / 1e4).toFixed(4)); tag('PavedPct', eia.toFixed(1)); tag('GrassedPct', (100 - eia).toFixed(1)); tag('SuppPct', '0');
    tag('PavedTime', f2(tc)); tag('SuppTime', f2(o.tcRia || 2)); tag('GrassTime', f2(o.tcPa > 0 ? o.tcPa : tc)); tag('Xcoord', f3(p.x + 0.07)); tag('Ycoord', f3(p.y + 0.14)); L.push('</Catchment>'); nc++;
  }
  let np = 0;
  for (const q of net.pipes) {
    const a = byId.get(q.us), b = byId.get(q.ds); if (!a || !b) continue; const mat = q.mat || 'RCP', conc = /^(RCP|FRC|RCBC)$/.test(mat);
    if (q.usIL == null || q.dsIL == null) warn.push('pipe ' + nm(a) + '–' + nm(b) + ' has no inverts');
    if (a.sl != null && q.usIL != null && q.usIL + (q.dia || 375) / 1000 > a.sl) warn.push('pipe ' + nm(a) + '–' + nm(b) + ' obvert above pit ' + nm(a) + ' surface');
    L.push('<Pipe>'); tag('Name', o.pipeName ? o.pipeName(q, a, b) : nm(a) + '-' + nm(b)); tag('DRAINSid', id++); tag('FromNode', nm(a)); tag('ToNode', nm(b)); tag('Length', f2(q.len != null ? q.len : Math.hypot(b.x - a.x, b.y - a.y)));
    tag('UpStreamIL', f3(q.usIL)); tag('DownStrmIL', f3(q.dsIL)); tag('Type', conc ? (o.typeConc || 'Concrete, not under roads, 1% minimum slope') : (o.typePlas || o.typeConc || 'Concrete, not under roads, 1% minimum slope'));
    tag('NomDia', q.dia || 375); tag('Roughness', (+q.n > 0 ? +q.n : 0.013).toFixed(3)); tag('Status', 'New'); tag('NumPipes', 1);
    tag('U_S_Xcoord', f3(a.x)); tag('U_S_Ycoord', f3(a.y)); tag('D_S_Xcoord', f3(b.x)); tag('D_S_Ycoord', f3(b.y)); L.push('</Pipe>'); np++;
  }
  let nn = 0, ns = 0;
  for (const p of net.pits) {
    const t = pitType(p.type), sag = t.inlet && outOf.has(p.id), m = sag ? ((o.pitMap && o.pitMap(p)) || { family: 'IPWEA Field Inlets', size: 'IPWEA Type 1 900x900' }) : null;
    if (p.sl == null) warn.push('pit ' + nm(p) + ' has no surface level');
    L.push('<Node>'); tag('Name', nm(p));
    if (sag) { tag('Type', 'Sag'); tag('DRAINSid', id++); tag('Xcoord', f3(p.x)); tag('Ycoord', f3(p.y)); tag('SurfaceEl', f3(p.sl)); tag('Family', m.family); tag('Size', m.size); tag('Status', 'New'); tag('Ku', o.ku != null ? o.ku : 1.5); tag('BlockFactr', 0); tag('BoltDnLid', 'No'); tag('QUDM_Pit_Width', ''); tag('PondDepth', f2(o.pond != null ? o.pond : 0.15)); tag('SagSafeDMinor', f2(o.safeMinor != null ? o.safeMinor : 0.15)); tag('SagSafeDMajor', f2(o.safeMajor != null ? o.safeMajor : 0.3)); tag('BaseFlow', 0); tag('FlowEnters', 0); ns++; }
    else { tag('DRAINSid', id++); tag('Xcoord', f3(p.x)); tag('Ycoord', f3(p.y)); tag('Type', 'Node'); tag('SurfaceEl', f3(p.sl)); }
    L.push('</Node>'); nn++;
  }
  return { text: L.join('\r\n') + '\r\n', counts: { catchments: nc, pipes: np, nodes: nn, sag: ns }, warn, nextId: id };
}
/* ---- Civil 3D pipe network exchange: LandXML 1.2 <PipeNetworks>, laid out as Civil 3D 2026 writes it (Home → Import → LandXML, or Insert → LandXML).
   Structures at the pit centres ("northing easting"), rim = surface level, sump = the lowest invert; every pipe end as an Invert on its structure (in / out);
   pipes from pit centre to pit centre with the 3D length and the grade as a fraction. Diameters in mm (the Units say so), lengths and wall thicknesses in metres. */
function landxmlPipes(net, o) {
  o = o || {}; const pits = net.pits || [], pipes = net.pipes || [], byId = new Map(pits.map(p => [p.id, p])), warn = [];
  const X = s => String(s == null ? '' : s).replace(/[–—]/g, '-').replace(/×/g, 'x').replace(/[^\x20-\x7e]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const fin = v => v != null && v !== '' && isFinite(+v);
  const n = v => { const r = Math.round(+v * 1e12) / 1e12; if (!isFinite(r) || Math.abs(r) < 5e-13) return '0.'; return Number.isInteger(r) ? r + '.' : String(r); };   // as Civil 3D writes numbers: 0. 1200. -3.125
  const XY = o.xy || ((x, y) => [x, y]);
  const used = new Set(), nm = new Map();
  for (const p of pits) { let s = String(p.name || (p.num + '/' + p.line)).replace(/[–—]/g, '-').replace(/[^A-Za-z0-9 _.()-]+/g, '-').trim() || 'PIT'; const b = s; let i = 2; while (used.has(s)) s = b + '_' + i++; used.add(s); nm.set(p.id, s); }   // (Civil 3D names cannot have / and a few other characters)
  const ok = pipes.filter(q => byId.has(q.us) && byId.has(q.ds)), pn = new Map();
  for (const q of ok) { let s = 'P' + nm.get(q.us); const b = s; let i = 2; while (used.has(s)) s = b + '_' + i++; used.add(s); pn.set(q, s); }   // each pipe named after the pit it leaves
  const outOf = new Set(ok.map(q => q.us)), ends = new Map();
  for (const q of ok) for (const [id, il, dir] of [[q.ds, q.dsIL, 'in'], [q.us, q.usIL, 'out']]) { if (!ends.has(id)) ends.set(id, []); ends.get(id).push({ q, il, dir }); }
  const now = o.date || new Date(), p2 = v => String(v).padStart(2, '0'), date = now.getFullYear() + '-' + p2(now.getMonth() + 1) + '-' + p2(now.getDate()), time = p2(now.getHours()) + ':' + p2(now.getMinutes()) + ':' + p2(now.getSeconds());
  const T = d => '\t'.repeat(d), L = ['<?xml version="1.0"?>', '<LandXML xmlns="http://www.landxml.org/schema/LandXML-1.2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.landxml.org/schema/LandXML-1.2 http://www.landxml.org/schema/LandXML-1.2/LandXML-1.2.xsd" date="' + date + '" time="' + time + '" version="1.2" language="English" readOnly="false">',
    T(1) + '<Units>', T(2) + '<Metric areaUnit="squareMeter" linearUnit="meter" volumeUnit="cubicMeter" temperatureUnit="celsius" pressureUnit="milliBars" diameterUnit="millimeter" angularUnit="decimal degrees" directionUnit="decimal degrees"></Metric>', T(1) + '</Units>'];
  const z = +o.zone; if (z >= 49 && z <= 56) {   // GDA2020 MGA, as Civil 3D names it (left out for a drawing's own local coordinates)
    const q = '&quot;', cm = z * 6 - 183, wkt = 'PROJCS[' + q + 'MGA/20-' + z + q + ',GEOGCS[' + q + 'GDA2020.LL' + q + ',DATUM[' + q + 'GDA2020-7P' + q + ',SPHEROID[' + q + 'GRS1980' + q + ',6378137.000,298.25722210],TOWGS84[0.0616,-0.0109,-0.0402,-0.003949,-0.032722,-0.032898,-0.00999400]],PRIMEM[' + q + 'Greenwich' + q + ',0],UNIT[' + q + 'Degree' + q + ',0.017453292519943295]],PROJECTION[' + q + 'Transverse_Mercator' + q + '],PARAMETER[' + q + 'false_easting' + q + ',500000.0000],PARAMETER[' + q + 'false_northing' + q + ',10000000.0000],PARAMETER[' + q + 'scale_factor' + q + ',0.999600000000],PARAMETER[' + q + 'central_meridian' + q + ',' + cm.toFixed(14) + '],PARAMETER[' + q + 'latitude_of_origin' + q + ',0.00000000000000],UNIT[' + q + 'Meter' + q + ',1.00000000000000]]';
    L.push(T(1) + '<CoordinateSystem desc="Map Grid of Australia Zone ' + z + ', GDA2020 (7Parameter)" epsgCode="' + (7800 + z) + '" ogcWktCode="' + wkt + '" horizontalDatum="GDA2020-7P" horizontalCoordinateSystemName="MGA/20-' + z + '" fileLocation="AutoCAD Map Zone Name"></CoordinateSystem>');
  }
  L.push(T(1) + '<Project name="' + X(o.project || 'Groundwork') + '"></Project>', T(1) + '<Application name="' + APPN + '" desc="' + APPN + ' site plan" manufacturer="James Blyth" version="1.0" timeStamp="' + date + 'T' + time + '"></Application>',
    T(1) + '<PipeNetworks>', T(2) + '<PipeNetwork name="' + X(o.network || 'SW') + '" pipeNetType="storm" alignmentRef="" desc="' + X(o.desc || 'Stormwater network from Groundwork') + '">', T(3) + '<Structs>');
  let ns = 0;
  for (const p of pits) {
    const E = ends.get(p.id); if (!E) continue;   // (a pit with no pipe is left out: every structure needs an invert)
    E.sort((a, b) => (a.dir === 'in' ? 0 : 1) - (b.dir === 'in' ? 0 : 1));
    const t = pitType(p.type), ft = pitFoot(p), sz = String(p.size || t.def), r = /(\d+)\s*[×x]\s*(\d+)/.exec(sz), lint = /([\d.]+)\s*m lintel/.exec(sz), C = XY(p.x, p.y);
    const ils = E.map(e => e.il).filter(fin).map(Number), sump = ils.length ? Math.min(...ils) : null;
    if (!fin(p.sl)) warn.push('pit ' + nm.get(p.id) + ' has no surface level');
    let shape, desc;
    if (t.k === 'ND' || ft.dot) { shape = '<Connection></Connection>'; desc = 'Node (no structure)'; }
    else if (t.k === 'HW') { const out = !outOf.has(p.id); shape = out ? '<OutletStruct></OutletStruct>' : '<InletStruct></InletStruct>'; desc = 'Headwall' + (out ? ' (outlet)' : ''); }
    else if (ft.circ) { const d = Math.round((ft.circ - 0.3) * 1000); shape = '<CircStruct diameter="' + n(d) + '" thickness="0.15"></CircStruct>'; desc = d + ' mm dia ' + t.name; }
    else { let a, b; if (lint) { a = +lint[1] - 0.2; b = 0.7; } else if (r) { a = +r[1] / 1000; b = +r[2] / 1000; } else { a = ft.rect[0] - 0.2; b = ft.rect[1] - 0.2; }
      shape = '<RectStruct length="' + n(a) + '" width="' + n(b) + '" thickness="0.1"></RectStruct>'; desc = Math.round(a * 1000) + ' x ' + Math.round(b * 1000) + ' mm ' + t.name + (lint ? ' (' + lint[1] + ' m lintel)' : ''); }
    L.push(T(4) + '<Struct name="' + X(nm.get(p.id)) + '" desc="' + X(desc) + '"' + (fin(p.sl) ? ' elevRim="' + n(p.sl) + '"' : '') + (sump != null ? ' elevSump="' + n(sump) + '"' : '') + '>',
      T(5) + '<Center>' + n(C[1]) + ' ' + n(C[0]) + '</Center>', T(5) + shape);
    for (const e of E) L.push(T(5) + '<Invert elev="' + (fin(e.il) ? n(e.il) : '0.') + '" flowDir="' + e.dir + '" refPipe="' + X(pn.get(e.q)) + '"></Invert>');
    L.push(T(5) + '<Feature code="StructureFeature" source="Autodesk Civil 3D">', T(6) + '<Property label="controlSumpBy" value="depth"></Property>', T(5) + '</Feature>', T(4) + '</Struct>'); ns++;
  }
  L.push(T(3) + '</Structs>', T(3) + '<Pipes>');
  for (const q of ok) {
    const a = byId.get(q.us), b = byId.get(q.ds), A = XY(a.x, a.y), B = XY(b.x, b.y), l2 = Math.hypot(B[0] - A[0], B[1] - A[1]), mat = q.mat || 'RCP', s = pipeSect(q);
    if (!fin(q.usIL) || !fin(q.dsIL)) warn.push('pipe ' + pn.get(q) + ' has no inverts');
    const dz = fin(q.usIL) && fin(q.dsIL) ? +q.usIL - +q.dsIL : 0, dia = +q.dia || 375;
    L.push(T(4) + '<Pipe name="' + X(pn.get(q)) + '" refEnd="' + X(nm.get(b.id)) + '" refStart="' + X(nm.get(a.id)) + '" desc="' + X(dia + ' mm ' + (PIPE_MAT_NAME[mat] || mat) + (mat === 'RCBC' ? '' : ' pipe')) + '" length="' + n(Math.hypot(l2, dz)) + '" slope="' + n(l2 > 0 ? dz / l2 : 0) + '">',
      T(5) + (mat === 'RCBC' ? '<RectPipe height="' + n(dia) + '" width="' + n(dia) + '" thickness="' + n(Math.round(s.t * 1000) / 1000) + '"></RectPipe>' : '<CircPipe diameter="' + n(dia) + '" thickness="' + n(Math.round(s.t * 1000) / 1000) + '"></CircPipe>'),
      T(5) + '<PipeFlow flowIn="0." areaCatchment="0." hglDown="0." hglUp="0." runoffCoeff="0." timeInlet="0."></PipeFlow>', T(4) + '</Pipe>');
    if (fin(a.sl) && fin(q.usIL) && +q.usIL + dia / 1000 > +a.sl) warn.push('pipe ' + pn.get(q) + ': obvert above the surface of ' + nm.get(a.id));
  }
  L.push(T(3) + '</Pipes>', T(2) + '</PipeNetwork>', T(1) + '</PipeNetworks>', '</LandXML>');
  return { text: L.join('\r\n') + '\r\n', counts: { structs: ns, pipes: ok.length }, warn, names: nm };
}
// a workbook (.xlsx) from sheets of rows: each cell a number, a string, or { f: formula, v: cached value, s: style }; returns the files to zip
function xlsxFiles(sheets, opt) {
  const X = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const colN = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const enc = new TextEncoder(), files = [], ST = { h: 1, b: 2, n2: 3, n3: 4, n4: 5, p: 6, t: 7, bad: 8 };
  const sheetXml = sh => {
    const rows = sh.rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((c, ci) => {
      if (c == null || c === '') return ''; const ref = colN(ci) + (ri + 1); let o = c; if (typeof c !== 'object') o = { v: c };
      const s = o.s ? ' s="' + (ST[o.s] || 0) + '"' : (ri === (sh.head || 0) && sh.head != null ? ' s="1"' : '');
      if (o.f) return '<c r="' + ref + '"' + s + (typeof o.v === 'string' ? ' t="str"' : '') + '><f>' + X(o.f) + '</f>' + (o.v != null && o.v !== '' && (typeof o.v === 'string' || isFinite(o.v)) ? '<v>' + X(o.v) + '</v>' : '') + '</c>';
      if (typeof o.v === 'number' && isFinite(o.v)) return '<c r="' + ref + '"' + s + '><v>' + o.v + '</v></c>';
      return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">' + X(o.v) + '</t></is></c>';
    }).join('') + '</row>').join('');
    const cols = sh.widths ? '<cols>' + sh.widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols>' : '';
    const fz = sh.freeze ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' + sh.freeze + '" topLeftCell="A' + (sh.freeze + 1) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' + fz + cols + '<sheetData>' + rows + '</sheetData>' + (sh._dr ? '<drawing r:id="rId1"/>' : '') + '</worksheet>';
  };
  const add = (n, s) => files.push({ name: n, data: enc.encode(s) });
  // drawings on a sheet (sh.draw): { chart: { title, xTitle, yTitle, series: [{ name, nameRef, x: 'Sheet'!$A$1:$A$9, y, xv: [], yv: [], col: 'rrggbb' }] } } – a line chart (smooth, no markers),
  // or { png: Uint8Array } – a picture; each at { at: [column, row] (from 0), w, h (pixels) }
  const NS_C = 'http://schemas.openxmlformats.org/drawingml/2006/chart', NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main', NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', REL = NS_R + '/';
  const ctx = []; let nD = 0, nC = 0, nI = 0;
  const rich = (t, sz, b) => '<c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="' + sz + '"' + (b ? ' b="1"' : '') + '/></a:pPr><a:r><a:rPr lang="en-AU" sz="' + sz + '"' + (b ? ' b="1"' : '') + '/><a:t>' + X(t) + '</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/>';
  const cache = (vals, num) => (num ? '<c:numCache><c:formatCode>General</c:formatCode>' : '<c:strCache>') + '<c:ptCount val="' + vals.length + '"/>' + vals.map((v, i) => '<c:pt idx="' + i + '"><c:v>' + X(v) + '</c:v></c:pt>').join('') + (num ? '</c:numCache>' : '</c:strCache>');
  const chartXml = C => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="' + NS_C + '" xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '"><c:roundedCorners val="0"/><c:chart>'
    + (C.title ? '<c:title>' + rich(C.title, 1200, 1) + '</c:title><c:autoTitleDeleted val="0"/>' : '<c:autoTitleDeleted val="1"/>') + '<c:plotArea><c:layout/><c:scatterChart><c:scatterStyle val="smoothMarker"/><c:varyColors val="0"/>'
    + C.series.map((q, i) => '<c:ser><c:idx val="' + i + '"/><c:order val="' + i + '"/><c:tx>' + (q.nameRef ? '<c:strRef><c:f>' + X(q.nameRef) + '</c:f>' + cache([q.name]) + '</c:strRef>' : '<c:v>' + X(q.name) + '</c:v>') + '</c:tx>'
      + '<c:spPr><a:ln w="25400" cap="rnd"><a:solidFill><a:srgbClr val="' + (q.col || '1F77B4').replace('#', '').toUpperCase() + '"/></a:solidFill><a:round/></a:ln></c:spPr><c:marker><c:symbol val="none"/></c:marker>'
      + '<c:xVal><c:numRef><c:f>' + X(q.x) + '</c:f>' + cache(q.xv, 1) + '</c:numRef></c:xVal><c:yVal><c:numRef><c:f>' + X(q.y) + '</c:f>' + cache(q.yv, 1) + '</c:numRef></c:yVal><c:smooth val="1"/></c:ser>').join('')
    + '<c:axId val="510001"/><c:axId val="510002"/></c:scatterChart>'
    + '<c:valAx><c:axId val="510001"/><c:scaling><c:orientation val="minMax"/>' + (C.xMax != null ? '<c:max val="' + C.xMax + '"/>' : '') + '<c:min val="0"/></c:scaling><c:delete val="0"/><c:axPos val="b"/>' + (C.xTitle ? '<c:title>' + rich(C.xTitle, 1000) + '</c:title>' : '') + '<c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="510002"/><c:crosses val="autoZero"/><c:crossBetween val="midCat"/></c:valAx>'
    + '<c:valAx><c:axId val="510002"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="D9D9D9"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>' + (C.yTitle ? '<c:title>' + rich(C.yTitle, 1000) + '</c:title>' : '') + '<c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="510001"/><c:crosses val="autoZero"/><c:crossBetween val="midCat"/></c:valAx>'
    + '</c:plotArea><c:legend><c:legendPos val="r"/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>';
  const EMU = 9525;
  sheets.forEach((sh, si) => {
    if (!sh.draw || !sh.draw.length) return; nD++; sh._dr = nD; const rel = [], anc = [];
    sh.draw.forEach((d, j) => { const rid = 'rId' + (j + 1), from = '<xdr:from><xdr:col>' + d.at[0] + '</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + d.at[1] + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="' + Math.round(d.w * EMU) + '" cy="' + Math.round(d.h * EMU) + '"/>';
      if (d.chart) { nC++; rel.push('<Relationship Id="' + rid + '" Type="' + REL + 'chart" Target="../charts/chart' + nC + '.xml"/>'); add('xl/charts/chart' + nC + '.xml', chartXml(d.chart)); ctx.push('<Override PartName="/xl/charts/chart' + nC + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>');
        anc.push('<xdr:oneCellAnchor>' + from + '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="' + (j + 2) + '" name="Chart ' + (j + 1) + '"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="' + NS_C + '"><c:chart xmlns:c="' + NS_C + '" r:id="' + rid + '"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>'); }
      else if (d.png) { nI++; rel.push('<Relationship Id="' + rid + '" Type="' + REL + 'image" Target="../media/image' + nI + '.png"/>'); files.push({ name: 'xl/media/image' + nI + '.png', data: d.png });
        anc.push('<xdr:oneCellAnchor>' + from + '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="' + (j + 2) + '" name="Picture ' + (j + 1) + '"' + (d.descr ? ' descr="' + X(d.descr) + '"' : '') + '/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>'); } });
    add('xl/drawings/drawing' + nD + '.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '">' + anc.join('') + '</xdr:wsDr>');
    add('xl/drawings/_rels/drawing' + nD + '.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rel.join('') + '</Relationships>');
    add('xl/worksheets/_rels/sheet' + (si + 1) + '.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + REL + 'drawing" Target="../drawings/drawing' + nD + '.xml"/></Relationships>');
    ctx.push('<Override PartName="/xl/drawings/drawing' + nD + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>');
  });
  add('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + (nI ? '<Default Extension="png" ContentType="image/png"/>' : '') + ctx.join('') + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((s, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>');
  add('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  add('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><calcPr calcId="191029" fullCalcOnLoad="1"/><sheets>' + sheets.map((s, i) => '<sheet name="' + X(s.name.slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>'.replace('<calcPr calcId="191029" fullCalcOnLoad="1"/>', ''));
  // (calcPr goes after sheets in the schema order)
  files[files.length - 1].data = enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => '<sheet name="' + X(s.name.slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>');
  add('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  add('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="0.000"/><numFmt numFmtId="165" formatCode="0.0000"/><numFmt numFmtId="166" formatCode="0.0%"/></numFmts><fonts count="4"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="13"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFC00000"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7E6E6"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color auto="1"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>');
  sheets.forEach((s, i) => add('xl/worksheets/sheet' + (i + 1) + '.xml', sheetXml(s)));
  const ci = files.findIndex(f => f.name === '[Content_Types].xml'); if (ci > 0) files.unshift(files.splice(ci, 1)[0]);   // (the content types first in the zip)
  return files;
}
const PIT_COL = '#0050c8';   // the proposed network: blue, heavier than the existing services
const pitType = k => PIT_TYPES.find(t => t.k === k) || PIT_TYPES[3];
function pitFoot(p) {   // a pit's plan size in metres: [along, across] (or a diameter for a manhole), from its type and size
  const t = pitType(p.type), sz = String(p.size || t.def), m = /([\d.]+)\s*m lintel/.exec(sz), r = /(\d+)\s*×\s*(\d+)/.exec(sz), d = /(\d+)\s*dia/.exec(sz);
  if (t.k === 'ND') return { dot: true }; if (t.k === 'HW') return { rect: [0.5, 1.6] };
  if (d) return { circ: +d[1] / 1000 + 0.3 };
  if (m) return { rect: [+m[1], 0.9] };
  if (r) return { rect: [+r[1] / 1000 + 0.2, +r[2] / 1000 + 0.2] };
  return { rect: [1, 1] };
}
// a pit's plan symbol in metres, in its own frame (x along the pipe towards the next pit, y across): closed outlines (filled white), open lines,
// fine lines (grates, the cross of a sealed lid), heavy lines (kerb lintels), circles; ext: its half size, for labels and the selection ring
function pitSymbol(p, diaMm) {
  const t = pitType(p.type), ft = pitFoot(p), S = { closed: [], open: [], fine: [], heavy: [], circ: [], dot: false, ext: 0.5 }, box = (a, b) => [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]];
  if (t.k === 'ND') { S.dot = true; S.ext = 0.3; return S; }
  if (t.k === 'HW') {   // back wall across the pipe, wing walls splayed away from it (three lines)
    const w = Math.max(1.2, (diaMm || 375) / 1000 + 0.9), lw = 0.65 * w, sp = 0.9 * lw;
    S.open.push([[-lw, -(w / 2 + sp)], [0, -w / 2], [0, w / 2], [-lw, w / 2 + sp]]); S.ext = Math.max(lw, w / 2 + sp); return S;
  }
  if (ft.circ) { S.circ.push(ft.circ / 2, ft.circ / 2 * 0.35); S.ext = ft.circ / 2; return S; }
  const [a, b] = ft.rect;
  if (t.k === 'KIP' || t.k === 'KIL') {   // a kerb inlet: the pit across the pipe, the lintel along the kerb on the far side from the pipe
    const d = 0.9, L = a; S.closed.push(box(d, L)); const kx = -d / 2 - 0.12; S.heavy.push([[kx, -L / 2 - 0.25], [kx, L / 2 + 0.25]]);
    if (t.k === 'KIP') S.fine.push([[kx, -L / 2 - 0.25], [kx - 0.3, -L / 2 - 0.55]], [[kx, L / 2 + 0.25], [kx - 0.3, L / 2 + 0.55]]);   // lip in line: the kerb lip turned in at each end
    S.ext = Math.max(d / 2 + 0.4, L / 2 + 0.5); return S;
  }
  S.closed.push(box(a, b)); S.ext = Math.max(a, b) / 2;
  if (t.k === 'JP') { S.fine.push([[-a / 2, -b / 2], [a / 2, b / 2]], [[-a / 2, b / 2], [a / 2, -b / 2]]); return S; }   // sealed lid: a cross
  const nb = t.k === 'GP' ? 5 : 3, gi = 0.15 * Math.min(a, b);   // grates: bars across the pit
  for (let i = 1; i <= nb; i++) { const x = -a / 2 + gi + (a - 2 * gi) * i / (nb + 1); S.fine.push([[x, -b / 2 + gi], [x, b / 2 - gi]]); }
  if (t.k === 'GP' || t.k === 'APG') S.closed.push(box(a - 2 * gi, b - 2 * gi));   // a grate frame
  if (t.k === 'APG') { const kx = -a / 2 - 0.12; S.heavy.push([[kx, -b / 2 - 0.2], [kx, b / 2 + 0.2]]); S.ext += 0.2; }   // in the kerb line
  return S;
}
// the plan: pits at their actual size (outside of the walls), turned to their outgoing pipe; pipes with an arrow; names and levels beside them
function drnSvg(o, tf, D) {
  const N = o.drn; if (!N || !(N.pits || []).length) return '';
  const k = 1000 / D, byId = new Map(N.pits.map(p => [p.id, p])), g = ['<g data-layer="PR-STORMWATER" font-family="Helvetica, Arial, sans-serif">'], ed = !!o.editing, sel = o.selDrn || {};
  const DK = +o.drnK || 1, fs = 2.6 * TS * DK, lab = [], hit = [], L0 = o.drnLay || {}, showNm = L0.names !== false, showPipe = L0.pipe !== false, showEnd = !!L0.ends;
  const extOf = new Map(); for (const p of N.pits) { const q0 = (N.pipes || []).find(q => q.us === p.id || q.ds === p.id), sy = pitSymbol(p, (q0 || {}).dia); extOf.set(p.id, sy.dot ? 0.9 : sy.ext * k); }   // pits are drawn to their actual size
  const boxOf = p => { const P = tf(p.x, p.y), e = extOf.get(p.id) || 1, off = Math.max(2.6, e + 1.4), n = (showNm ? 1 : 0) + (o.drnLevels !== false ? 2 : 0), w = helvW(o.drnLevels !== false ? 'SL 000.00' : String(p.name || '0/0'), fs, false); return n ? [P[0] + off - 0.5, P[1] - off * 0.6 - fs, P[0] + off + w + 0.5, P[1] - off * 0.6 + (n - 1) * fs * 1.15 + 0.6] : null; };   // where a pit's label sits (to keep the end inverts clear of it)
  for (const q of N.pipes || []) {
    const a = byId.get(q.us), b = byId.get(q.ds); if (!a || !b) continue; const A = tf(a.x, a.y), B = tf(b.x, b.y), w = Math.max(0.35, Math.min(1.2, (q.dia || 375) / 1000 * k * 0.5));
    if (ed && sel.k === 'pipe' && sel.id === q.id) g.push(`<line x1="${f2(A[0])}" y1="${f2(A[1])}" x2="${f2(B[0])}" y2="${f2(B[1])}" stroke="#2b7cff" stroke-opacity="0.35" stroke-width="${f2(w + 2.4)}" pointer-events="none"/>`);
    g.push(`<line x1="${f2(A[0])}" y1="${f2(A[1])}" x2="${f2(B[0])}" y2="${f2(B[1])}" stroke="${PIT_COL}" stroke-width="${f2(w)}"/>`);
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L, mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, ah = 2.2;
    if (L > 8) g.push(`<path d="M${f2(mx + ux * ah / 2)} ${f2(my + uy * ah / 2)}L${f2(mx - ux * ah / 2 - uy * ah * 0.45)} ${f2(my - uy * ah / 2 + ux * ah * 0.45)}L${f2(mx - ux * ah / 2 + uy * ah * 0.45)} ${f2(my - uy * ah / 2 - ux * ah * 0.45)}Z" fill="${PIT_COL}"/>`);
    if (showEnd) {   // the inverts at each end, along the pipe near the pit, on the other side from the size label
      let ang = Math.atan2(uy, ux) * 180 / Math.PI; const flip = ang > 90 || ang < -90; if (flip) ang += 180; const fe = fs * 0.85, side = 1.6 + fe * 0.35;
      for (const [P, il, e2, pid] of [[A, q.usIL, 1, q.us], [B, q.dsIL, -1, q.ds]]) { if (il == null || !isFinite(il)) continue; const t = 'IL ' + il.toFixed(2), tw = helvW(t, fe, false), bx = boxOf(byId.get(pid));
        const hitB = (d, sg) => { if (!bx) return false; for (const f of [0, 0.5, 1]) { const c = d + tw * f, x = P[0] + ux * c * e2 + uy * side * sg, y = P[1] + uy * c * e2 - ux * side * sg; if (x > bx[0] - 0.6 && x < bx[2] + 0.6 && y > bx[1] - fe * 0.6 && y < bx[3] + fe * 0.6) return true; } return false; };
        let d = (extOf.get(pid) || 1) + 1.2, sg = 1; if (hitB(d, 1)) { if (!hitB(d, -1)) sg = -1; else { while (d < L / 2 && hitB(d, 1)) d += 0.8; } }   // the side clear of the pit's label (or further along the pipe)
        if (L < 2 * (d + tw) + 1) continue;
        const x = P[0] + ux * d * e2 + uy * side * sg, y = P[1] + uy * d * e2 - ux * side * sg, anc = (e2 > 0) !== flip ? 'start' : 'end';
        lab.push(`<text data-layer="PR-STORMWATER-IL" transform="translate(${f2(x)} ${f2(y)}) rotate(${f2(ang)})" text-anchor="${anc}" dy="${f2(fe * 0.35)}" font-size="${f2(fe)}" fill="${PIT_COL}" stroke="#fff" stroke-width="${f2(0.8 * TS * DK)}" stroke-linejoin="round" paint-order="stroke">${t}</text>`); } }
    if (L > 16 && showPipe) { let ang = Math.atan2(uy, ux) * 180 / Math.PI; if (ang > 90 || ang < -90) ang += 180; const t = (q.dia || 375) + ' ' + (q.mat || 'RCP') + (q.grade != null && isFinite(q.grade) ? ' @ ' + (q.grade * 100).toFixed(2) + '%' : '');
      lab.push(`<text transform="translate(${f2(mx - uy * 2.6 * DK)} ${f2(my + ux * 2.6 * DK)}) rotate(${f2(ang)})" text-anchor="middle" dy="${f2(fs * 0.35)}" font-size="${f2(fs * 0.9)}" fill="${PIT_COL}" stroke="#fff" stroke-width="${f2(0.9 * TS * DK)}" stroke-linejoin="round" paint-order="stroke">${esc(t)}</text>`); }
    if (ed) hit.push(`<line class="drnl" data-id="${q.id}" x1="${f2(A[0])}" y1="${f2(A[1])}" x2="${f2(B[0])}" y2="${f2(B[1])}" stroke="#000" stroke-opacity="0" stroke-width="3.5" pointer-events="stroke" style="cursor:pointer"/>`);
  }
  for (const p of N.pits) {
    const P = tf(p.x, p.y), out = (N.pipes || []).find(q => q.us === p.id), inn = (N.pipes || []).find(q => q.ds === p.id), nb = out ? byId.get(out.ds) : inn ? byId.get(inn.us) : null;
    let ang = 0; if (nb) { const Q = tf(nb.x, nb.y); ang = Math.atan2(Q[1] - P[1], Q[0] - P[0]) * 180 / Math.PI; } ang += +p.rot || 0;   // the pit's own rotation on top of lining up with its pipe
    const sy = pitSymbol(p, (out || inn || {}).dia), isSel = ed && sel.k === 'pit' && sel.id === p.id; let sym;
    const K = k, wf = sy.dot ? 1 : Math.max(0.4, Math.min(1, sy.ext * k / 1.2)), pp = P2 => P2.map((q, i2) => (i2 ? 'L' : 'M') + f2(q[0] * K) + ' ' + f2(q[1] * K)).join('');
    if (sy.dot) sym = `<circle cx="0" cy="0" r="0.9" fill="${PIT_COL}"/>`;
    else sym = sy.closed.map((c, i2) => `<path d="${pp(c)}Z" fill="${i2 ? 'none' : '#fff'}" stroke="${PIT_COL}" stroke-width="${f2((i2 ? 0.25 : 0.4) * wf)}"/>`).join('') + sy.circ.map((r, i2) => `<circle cx="0" cy="0" r="${f2(r * K)}" fill="${i2 ? 'none' : '#fff'}" stroke="${PIT_COL}" stroke-width="${f2((i2 ? 0.25 : 0.4) * wf)}"/>`).join('')
      + sy.fine.map(l => `<path d="${pp(l)}" fill="none" stroke="${PIT_COL}" stroke-width="${f2(0.2 * wf)}"/>`).join('') + sy.open.map(l => `<path d="${pp(l)}" fill="none" stroke="${PIT_COL}" stroke-width="${f2(0.5 * wf)}" stroke-linejoin="miter"/>`).join('') + sy.heavy.map(l => `<path d="${pp(l)}" fill="none" stroke="${PIT_COL}" stroke-width="${f2(0.8 * wf)}"/>`).join('');
    const extS = sy.ext * K;
    if (isSel) g.push(`<circle cx="${f2(P[0])}" cy="${f2(P[1])}" r="${f2(Math.max(3, extS * 1.3 + 1.2))}" fill="#2b7cff" fill-opacity="0.18" stroke="#2b7cff" stroke-width="0.4" pointer-events="none"/>`);
    g.push(`<g transform="translate(${f2(P[0])} ${f2(P[1])}) rotate(${f2(ang)})">${sym}</g>`);
    const lines = showNm ? [p.name || '?'] : [], sl = p.sl, il = p.ilOut != null ? p.ilOut : p.ilIn; if (o.drnLevels !== false) { if (sl != null && isFinite(sl)) lines.push('SL ' + sl.toFixed(2)); if (il != null && isFinite(il)) lines.push('IL ' + il.toFixed(2)); }
    const off = Math.max(2.6, extS + 1.4), lx = P[0] + off, ly = P[1] - off * 0.6;
    if (lines.length) lab.push(`<text x="${f2(lx)}" y="${f2(ly)}" font-size="${f2(fs)}" fill="${PIT_COL}" stroke="#fff" stroke-width="${f2(1 * TS * DK)}" stroke-linejoin="round" paint-order="stroke">${lines.map((t, i) => `<tspan x="${f2(lx)}" dy="${i ? f2(fs * 1.15) : 0}"${i || !showNm ? '' : ' font-weight="700"'}>${esc(t)}</tspan>`).join('')}</text>`);
    if (ed) hit.push(`<circle class="drnp" data-id="${p.id}" cx="${f2(P[0])}" cy="${f2(P[1])}" r="${f2(Math.max(2.4, off - 0.8))}" fill="#000" fill-opacity="0" pointer-events="all" style="cursor:pointer"/>`);
  }
  g.push(lab.join(''), hit.join(''), '</g>'); return g.join('');
}
// a longitudinal section along a run of pits (upstream to downstream): ground, pipes (invert and obvert), pits; vertical exaggeration ex. Returns SVG
function longSectionSvg(run, opt) {
  opt = opt || {}; const pits = run.pits, pipes = run.pipes; if (pits.length < 2) return '';
  const ch = [0]; for (let i = 0; i < pipes.length; i++) ch.push(ch[i] + (pipes[i].len || 0));
  const total = ch[ch.length - 1] || 1, prof = run.ground || [], dprof = run.design || [];
  let zlo = Infinity, zhi = -Infinity; const zz = v => { if (v != null && isFinite(v)) { zlo = Math.min(zlo, v); zhi = Math.max(zhi, v); } };
  for (const p of pits) { zz(p.sl); zz(p.ilIn); zz(p.ilOut); zz(p.hgl); } for (const q of pipes) { zz(q.usIL); zz(q.dsIL); zz(q.usIL + q.dia / 1000); zz(q.hUs); zz(q.hDs); } for (const g of prof) zz(g[1]); for (const g of dprof) if (g[1] != null) zz(g[1]);
  if (!isFinite(zlo)) return ''; zlo = Math.floor(zlo - 0.6); zhi = Math.ceil(zhi + 0.6);
  const W = 1180, X0 = 170, X1 = W - 70, Y0 = 40, H = 420, tblH = opt.noTable ? 10 : 190 + (pipes.some(q => q.hUs != null) ? 40 : 0), ex = opt.ex || Math.min(20, Math.max(2, Math.round(((zhi - zlo) / total) > 0.05 ? 5 : 10)));
  const sx = (X1 - X0) / total, sz = Math.min(H / (zhi - zlo), sx * ex), Yb = Y0 + H, X = c => X0 + c * sx, Y = z => Yb - (z - zlo) * sz, f = v => v.toFixed(2), o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Y0 + H + tblH + 40}" font-family="Helvetica, Arial, sans-serif" font-size="11">`);
  o.push(`<rect x="0" y="0" width="${W}" height="${Y0 + H + tblH + 40}" fill="#fff"/>`);
  o.push(`<text x="${X0}" y="20" font-size="15" font-weight="700">${esc(opt.title || 'Longitudinal section')}</text><text x="${X1}" y="22" font-size="11" text-anchor="end" fill="#555">Vertical exaggeration ×${Math.round(sz / sx * 10) / 10}</text>`);
  for (let z = Math.ceil(zlo); z <= zhi; z++) o.push(`<line x1="${X0}" y1="${f(Y(z))}" x2="${X1}" y2="${f(Y(z))}" stroke="#e3e3e3" stroke-width="0.6"/><text x="${X0 - 6}" y="${f(Y(z) + 4)}" text-anchor="end" fill="#666">${z.toFixed(1)}</text>`);
  o.push(`<text x="${X0 - 52}" y="${f(Y0 + H / 2)}" transform="rotate(-90 ${X0 - 52} ${f(Y0 + H / 2)})" text-anchor="middle" fill="#666">Level (m AHD)</text>`);
  if (prof.length > 1) o.push(`<path d="M${prof.map(g => f(X(g[0])) + ' ' + f(Y(g[1]))).join('L')}" fill="none" stroke="#777" stroke-width="1.3" stroke-dasharray="7 4"/>`);   // the existing surface
  for (const wl of run.walls || []) { if (wl.zt == null || wl.zb == null) continue; const x = X(wl.c); o.push(`<line x1="${f(x)}" y1="${f(Y(Math.max(wl.zt, wl.zb)))}" x2="${f(x)}" y2="${f(Y(Math.min(wl.zt, wl.zb)))}" stroke="#0057b8" stroke-width="4"/><text x="${f(x + 6)}" y="${f((Y(wl.zt) + Y(wl.zb)) / 2 + 4)}" fill="#0057b8" font-size="10.5" font-weight="700">RW ${Math.abs(wl.zt - wl.zb).toFixed(2)}m</text>`); }   // retaining walls
  if (dprof.length > 1) { let d = '', pen = false; for (const g of dprof) { if (g[1] == null) { pen = false; continue; } d += (pen ? 'L' : 'M') + f(X(g[0])) + ' ' + f(Y(g[1])); pen = true; } if (d) o.push(`<path d="${d}" fill="none" stroke="#000" stroke-width="2.2" stroke-linejoin="round"/>`); }   // the design surface (earthworks pads, imported design)
  o.push(`<line x1="${X0}" y1="34" x2="${X0 + 28}" y2="34" stroke="#777" stroke-width="1.3" stroke-dasharray="7 4"/><text x="${X0 + 32}" y="38" fill="#555">Existing surface</text>` + (dprof.some(g => g[1] != null) ? `<line x1="${X0 + 140}" y1="34" x2="${X0 + 168}" y2="34" stroke="#000" stroke-width="2.2"/><text x="${X0 + 172}" y="38" fill="#000">Design surface (cover is taken from it where there is one)</text>` : ''));
  pipes.forEach((q, i) => { const a = X(ch[i]), b = X(ch[i + 1]), d = q.dia / 1000; o.push(`<path class="lsPipe${opt.sel && opt.sel.has(q.id) ? ' sel' : ''}" data-i="${i}" d="M${f(a)} ${f(Y(q.usIL))}L${f(b)} ${f(Y(q.dsIL))}L${f(b)} ${f(Y(q.dsIL + d))}L${f(a)} ${f(Y(q.usIL + d))}Z" fill="#cfe0ff" stroke="${PIT_COL}" stroke-width="1.2"/>`);
    const mx = (a + b) / 2, my = (Y(q.usIL + d) + Y(q.dsIL + d)) / 2 - 8; o.push(`<text x="${f(mx)}" y="${f(my)}" text-anchor="middle" fill="${PIT_COL}" font-size="10.5">${q.dia} ${esc(q.mat || 'RCP')} · ${(q.grade * 100).toFixed(2)}%</text>`); });
  const hasH = pipes.some(q => q.hUs != null && q.hDs != null);
  if (hasH) { let d = ''; pipes.forEach((q, i) => { if (q.hUs == null || q.hDs == null) return; const pu = pits[i].hgl != null ? pits[i].hgl : q.hUs; d += 'M' + f(X(ch[i])) + ' ' + f(Y(pu)) + 'L' + f(X(ch[i]) + 0.01) + ' ' + f(Y(q.hUs)) + 'L' + f(X(ch[i + 1])) + ' ' + f(Y(q.hDs)); }); o.push(`<path d="${d}" fill="none" stroke="#0050c8" stroke-width="1.4" stroke-dasharray="7 4"/>`);
    o.push(`<line x1="${X1 - 250}" y1="34" x2="${X1 - 222}" y2="34" stroke="#0050c8" stroke-width="1.4" stroke-dasharray="7 4"/><text x="${X1 - 218}" y="38" fill="#0050c8">Hydraulic grade line (QUDM 7.16)</text>`); }
  pits.forEach((p, i) => { const x = X(ch[i]), top = p.sl != null ? Y(p.sl) : Y(zhi), il = Math.min(p.ilIn != null ? p.ilIn : Infinity, p.ilOut != null ? p.ilOut : Infinity), bot = isFinite(il) ? Y(il - 0.15) : Yb; o.push(`<rect x="${f(x - 6)}" y="${f(top)}" width="12" height="${f(Math.max(4, bot - top))}" fill="#fff" stroke="#000" stroke-width="1.1"/><text x="${f(x)}" y="${f(top - 6)}" text-anchor="middle" font-weight="700">${esc(p.name)}</text>`); });
  { // red callouts where a pipe falls short of its minimum cover (QUDM Table 7.10.1): the stretch is drawn red along the obvert, and a box points at the least cover
    const RED = '#d0021b', placed = [], ovl = (a, b) => a.x < b.x + b.w + 4 && b.x < a.x + a.w + 4 && a.y < b.y + b.h + 4 && b.y < a.y + a.h + 4;
    pits.forEach((p, i) => { const x = X(ch[i]), top = p.sl != null ? Y(p.sl) : Y(zhi); placed.push({ x: x - 22, y: top - 20, w: 44, h: 18 }); });   // keep clear of the pit names, the pipe labels and the + / − buttons
    pipes.forEach((q, i) => { if (q.usIL == null || q.dsIL == null) return; const a = X(ch[i]), b = X(ch[i + 1]), d = (q.dia || 375) / 1000, my = (Y(q.usIL + d) + Y(q.dsIL + d)) / 2 - 8, tw = helvW(q.dia + ' ' + (q.mat || 'RCP') + ' · 0.00%', 10.5) + 4; placed.push({ x: (a + b) / 2 - tw / 2, y: my - 11, w: tw, h: 14 });
      if (opt.edit) for (const [c, il, dx] of [[ch[i], q.usIL, 16], [ch[i + 1], q.dsIL, -16]]) for (const y of [Y(il + d) - 13, Y(il) + 13]) placed.push({ x: X(c) + dx - 8, y: y - 8, w: 16, h: 16 }); });
    pipes.forEach((q, i) => { const B = q.covBad; if (!B || !B.length || q.usIL == null || q.dsIL == null || !(q.len > 0)) return; const D = (q.dia || 375) / 1000, ob = t => q.usIL + (q.dsIL - q.usIL) * t / q.len + D, mm = Math.round((q.covMin || 0) * 1000);
      for (const [a, b] of B) o.push(`<path d="M${f(X(ch[i] + a))} ${f(Y(ob(a)))}L${f(X(ch[i] + Math.max(b, a + 0.05)))} ${f(Y(ob(Math.max(b, a + 0.05))))}" stroke="${RED}" stroke-width="4" stroke-linecap="round" stroke-opacity="0.85" fill="none" pointer-events="none"/>`);
      const w0 = B.reduce((m, x) => x[2] < m[2] ? x : m, B[0]), t = w0[3], c = w0[2], px = X(ch[i] + t), py = Y(ob(t)), sy = Y(ob(t) + c), top = Math.min(py, sy), bot = Math.max(py, Y(ob(t) - D), sy);
      const l1 = 'Minimum cover of ' + mm + ' mm not achieved here', l2 = c < 0 ? 'The pipe is ' + Math.round(-c * 1000) + ' mm above the surface, ' + t.toFixed(1) + ' m from ' + (pits[i].name || 'the upstream pit') : 'Least cover ' + Math.round(c * 1000) + ' mm, ' + t.toFixed(1) + ' m from ' + (pits[i].name || 'the upstream pit');
      const w = Math.max(helvW(l1, 11, true), helvW(l2, 10)) + 14, h = 34, bx = Math.min(X1 - w, Math.max(X0 + 2, px - w / 2));
      let r = { x: bx, y: top - 28 - h, w, h }, up = true; while (placed.some(z => ovl(r, z)) && r.y > Y0 + 2) r.y -= h + 6;
      if (r.y < Y0 + 2) { up = false; r.y = bot + 28; while (placed.some(z => ovl(r, z)) && r.y + h < Yb) r.y += h + 6; r.y = Math.min(r.y, Yb - h - 2); }
      placed.push(r); const ly = up ? r.y + h : r.y, lx = Math.min(r.x + r.w - 8, Math.max(r.x + 8, px));
      o.push(`<g class="lsCov" pointer-events="none"><line x1="${f(px)}" y1="${f(py)}" x2="${f(px)}" y2="${f(sy)}" stroke="${RED}" stroke-width="1.2" stroke-dasharray="3 2"/><path d="M${f(lx)} ${f(ly)}L${f(px)} ${f(py)}" stroke="${RED}" stroke-width="1.3" fill="none"/><circle cx="${f(px)}" cy="${f(py)}" r="3.2" fill="${RED}"/>`
        + `<rect x="${f(r.x)}" y="${f(r.y)}" width="${f(w)}" height="${h}" rx="3" fill="#fff" stroke="${RED}" stroke-width="1.6"/><text x="${f(r.x + 7)}" y="${f(r.y + 14)}" font-size="11" font-weight="700" fill="${RED}">${esc(l1)}</text><text x="${f(r.x + 7)}" y="${f(r.y + 27)}" font-size="10" fill="${RED}">${esc(l2)}</text></g>`); }); }
  if (opt.edit) pipes.forEach((q, i) => { const d = (q.dia || 375) / 1000;   // small + / - buttons at each end of each pipe: raise or lower that end
    for (const [end, c, il, dx] of [['us', ch[i], q.usIL, 16], ['ds', ch[i + 1], q.dsIL, -16]]) { if (il == null || !isFinite(il)) continue; const x = X(c) + dx, yT = Y(il + d) - 13, yB = Y(il) + 13;
      for (const [sg, y, t] of [[1, yT, '+'], [-1, yB, '−']]) o.push(`<g class="lsb" data-i="${i}" data-end="${end}" data-sg="${sg}" style="cursor:pointer"><circle cx="${f(x)}" cy="${f(y)}" r="7" fill="#fff" stroke="#a4532c" stroke-width="1.2"/><text x="${f(x)}" y="${f(y + 4)}" text-anchor="middle" font-size="12" font-weight="700" fill="#a4532c">${t}</text><title>${sg > 0 ? 'Raise' : 'Lower'} the ${end === 'us' ? 'upstream' : 'downstream'} end of this pipe by the step</title></g>`); } });
  if (opt.noTable) { o.push('</svg>'); return o.join(''); }
  // table
  const ty = Y0 + H + 22, rows = [['Pit', p => p.name], ['Pit type', p => p.type + (p.size && p.size !== '—' ? ' ' + p.size.replace(' lintel', '') : '')], ['Surface level', p => p.sl != null ? f(p.sl) : '-'], ['Invert in', p => p.ilIn != null ? f(p.ilIn) : '-'], ['Invert out', p => p.ilOut != null ? f(p.ilOut) : '-'], ['Depth to invert', p => p.sl != null && isFinite(Math.min(p.ilIn ?? Infinity, p.ilOut ?? Infinity)) ? f(p.sl - Math.min(p.ilIn ?? Infinity, p.ilOut ?? Infinity)) : '-'], ...(hasH ? [['HGL at pit', p => p.hgl != null ? f(p.hgl) : '-'], ['Freeboard', p => p.hgl != null && p.sl != null ? f(p.sl - (p.wse != null ? p.wse : p.hgl)) : '-']] : []), ['Chainage', (p, i) => ch[i].toFixed(2)]];
  rows.forEach(([lb, fn], r) => { const y = ty + r * 19; o.push(`<line x1="10" y1="${f(y - 13)}" x2="${X1}" y2="${f(y - 13)}" stroke="#ddd"/><text x="12" y="${f(y)}" font-weight="700">${lb}</text>`); pits.forEach((p, i) => o.push(`<text x="${f(X(ch[i]))}" y="${f(y)}" text-anchor="middle">${esc(String(fn(p, i)))}</text>`)); });
  const py = ty + rows.length * 19 + 6; o.push(`<line x1="10" y1="${f(py - 13)}" x2="${X1}" y2="${f(py - 13)}" stroke="#ddd"/><text x="12" y="${f(py)}" font-weight="700">Pipe</text>`);
  pipes.forEach((q, i) => o.push(`<text x="${f((X(ch[i]) + X(ch[i + 1])) / 2)}" y="${f(py)}" text-anchor="middle">${q.dia} ${esc(q.mat || '')} · ${q.len.toFixed(2)} m · ${(q.grade * 100).toFixed(2)}%</text>`));
  o.push('</svg>'); return o.join('');
}
function detRefSty(d, i) {
  const r = d.ref || {}, col = (r.col && MARK_COL[r.col]) || DET_COL, lines = String(r.text != null && r.text !== '' ? r.text : 'REFER TO DETAIL SHEET ' + (i + 1)).toUpperCase().split('\n');
  return { col, tcol: (r.tcol && MARK_COL[r.tcol]) || col, w: +r.w > 0 ? +r.w : 0.7, dash: DET_LT[r.lt || 'dashdot'] === undefined ? DET_LT.dashdot : DET_LT[r.lt || 'dashdot'], fa: r.fa != null && isFinite(+r.fa) ? Math.max(0, Math.min(1, +r.fa)) : 0.07, lines, k: +r.tsz > 0 ? +r.tsz : 1, toff: Array.isArray(r.toff) ? r.toff : [0, 0] };
}
function detRefText(d, i, tf) {   // where the text goes on the sheet: above the rectangle's top left corner, moved by the person's offset
  const G = detailCorners(d), P = G.map(q => tf(q[0], q[1])), x0 = Math.min(...P.map(p => p[0])), y0 = Math.min(...P.map(p => p[1])), st = detRefSty(d, i), fs = 3.5 * TS * st.k;
  const a = tf(G[0][0], G[0][1]), b = tf(G[0][0] + st.toff[0], G[0][1] + st.toff[1]), dx = b[0] - a[0], dy = b[1] - a[1];
  return { P, st, fs, x: x0 + dx, y: y0 - 1.6 * TS - (st.lines.length - 1) * fs * 1.2 + dy };
}
function detailRefSvg(o, tf) {   // on the layout: each detail's rectangle and a note pointing to its sheet (click to select it in the editor; Shift + drag its text to move the text)
  const L = o.details || []; if (!L.length) return '';
  if (o.annots) { L.forEach((d, i) => { const t = detRefText(d, i, tf), st = t.st, W = Math.max(...st.lines.map(l => helvW(l, t.fs, true))) + t.fs * 0.6;
    o.annots.push({ kind: 'polygon', id: 'd' + i, layer: 'PR-DETAIL-REF', subj: 'Detail reference', pts: t.P, stroke: st.col, sw: st.w, dash: st.dash, fill: st.col, fillOp: st.fa, op: 1 });
    o.annots.push({ kind: 'text', id: 'dt' + i, layer: 'PR-DETAIL-REF', subj: 'Text Box', rect: [t.x, t.y - t.fs * 1.3, t.x + W, t.y - t.fs * 1.3 + st.lines.length * t.fs * 1.2 + t.fs * 0.4], lines: st.lines, fs: t.fs, lh: t.fs * 1.2, pad: t.fs * 0.3, align: 'l', bold: true, fcol: st.tcol, stroke: null, sw: 0, fill: null, fillOp: 0, op: 1 }); }); return ''; }
  const g = ['<g data-layer="PR-DETAIL-REF" font-family="Helvetica, Arial, sans-serif">'];
  L.forEach((d, i) => {
    const t = detRefText(d, i, tf), st = t.st, pd = 'M' + t.P.map(p => f2(p[0]) + ' ' + f2(p[1])).join('L') + 'Z';
    if (o.editing && o.selDet === i) g.push(`<path d="${pd}" fill="none" stroke="#2b7cff" stroke-opacity="0.35" stroke-width="${f2(st.w + 2.4)}" pointer-events="none"/>`);
    g.push(`<path d="${pd}" fill="${st.col}" fill-opacity="${st.fa}" stroke="${st.col}" stroke-width="${f2(st.w)}"${st.dash ? ` stroke-dasharray="${st.dash.join(' ')}"` : ''}/>`);
    g.push(`<text class="dett" data-di="${i}" x="${f2(t.x)}" y="${f2(t.y)}" font-size="${f2(t.fs)}" font-weight="700" fill="${st.tcol}" stroke="#fff" stroke-width="${f2(1.1 * TS)}" stroke-linejoin="round" paint-order="stroke"${o.editing ? ' pointer-events="all" style="cursor:pointer"' : ''}>${st.lines.map((l, k) => `<tspan x="${f2(t.x)}" dy="${k ? f2(t.fs * 1.2) : 0}">${esc(l)}</tspan>`).join('')}</text>`);
    if (o.editing) g.push(`<path class="detr" data-di="${i}" d="${pd}" fill="none" stroke="#000" stroke-opacity="0" stroke-width="3" pointer-events="stroke" style="cursor:pointer"/>`);
  });
  g.push('</g>'); return g.join('');
}
