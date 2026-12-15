// ==============================================================================================================
// engine/12-pdf-writer.js – svgToPdf: turns a sheet's SVG into a vector PDF, each element on its own named PDF layer (EX-, PR- and so on).
// ==============================================================================================================
/* ------------------------------------------------------- vector PDF with named layers (EX- prefix)
   Converts the plan SVG into a real vector PDF: every element carries a data-layer name and ends up in its own PDF layer
   (optional content group), so the layers can be switched on and off in Acrobat, Illustrator, Bluebeam, Affinity etc.
   env = { DOMParser, deflate(Uint8Array) -> Promise<Uint8Array>, pngToRaw(href) -> Promise<{w,h,rgb,alpha}> } */
async function svgToPdf(svgText, data, env) {   // svgText: one sheet, or a list of sheets (one page each)
  const texts = Array.isArray(svgText) ? svgText : [svgText];
  let doc, root, vb, PW, PH, S, FLIP, clipDefs = {}, patDefs = {};
  const setPage = t => {
    doc = new env.DOMParser().parseFromString(t, 'image/svg+xml'); root = doc.documentElement; vb = root.getAttribute('viewBox').split(/[ ,]+/).map(Number);
    PW = +(vb[2] * 72 / 25.4).toFixed(2); PH = +(vb[3] * 72 / 25.4).toFixed(2); S = PW / vb[2]; FLIP = `${S.toFixed(5)} 0 0 ${(-S).toFixed(5)} 0 ${PH} cm`;
    clipDefs = {}; for (const cp of doc.getElementsByTagName('clipPath')) clipDefs[cp.getAttribute('id')] = cp;
    patDefs = {}; for (const pt of doc.getElementsByTagName('pattern')) patDefs[pt.getAttribute('id')] = pt;   // hatch patterns (cut / fill): a tint and lines clipped to the shape
  };
  setPage(texts[0]);
  const FONTS = data.fonts || data;
  const L1 = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255);
  const objs = [];
  const reserve = () => objs.push(null);
  const setObj = (id, chunks) => { objs[id - 1] = Array.isArray(chunks) ? chunks : [chunks]; };
  const addObj = chunks => { const id = reserve(); setObj(id, chunks); return id; };
  const streamChunks = (dict, bytes) => [`<< ${dict} /Length ${bytes.length} >>\nstream\n`, bytes, '\nendstream'];
  const b64 = s => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const n = v => { const r = Math.round(v * 1000) / 1000; return String(Object.is(r, -0) ? 0 : r); };

  // ---- resources, created on first use
  const fontIds = {}, fontNames = {}, imgIds = new Map(), gsIds = new Map(), ocIds = new Map();
  const fontOf = (fam, weight) => {
    const bold = /bold/i.test(weight) || +weight >= 600, nun = /nunito/i.test(fam || '');
    const key = nun ? (bold ? 'F4' : 'F3') : (bold ? 'F2' : 'F1');
    if (!fontIds[key]) {
      const f = FONTS[key];
      if (f.ttf) {
        const ff = addObj(streamChunks(`/Filter /FlateDecode /Length1 ${f.len}`, b64(f.ttf)));
        const fd = addObj(`<< /Type /FontDescriptor /FontName /${f.base} /Flags 32 /FontBBox [${f.bbox.join(' ')}] /ItalicAngle 0 /Ascent ${f.asc} /Descent ${f.desc} /CapHeight ${f.cap} /StemV ${bold ? 140 : 80} /FontFile2 ${ff} 0 R >>`);
        fontIds[key] = addObj(`<< /Type /Font /Subtype /TrueType /BaseFont /${f.base} /FirstChar 32 /LastChar 255 /Widths [${f.w.join(' ')}] /FontDescriptor ${fd} 0 R /Encoding /WinAnsiEncoding >>`);
      } else fontIds[key] = addObj(`<< /Type /Font /Subtype /Type1 /BaseFont /${f.base} /Encoding /WinAnsiEncoding >>`);
      fontNames[key] = key;
    }
    return key;
  };
  const gsOf = (ca, cc) => {
    const k = n(ca) + '/' + n(cc); if (!gsIds.has(k)) gsIds.set(k, { name: 'G' + (gsIds.size + 1), id: addObj(`<< /Type /ExtGState /CA ${n(ca)} /ca ${n(cc)} >>`) });
    return gsIds.get(k).name;
  };
  const ocOf = name => {
    if (!ocIds.has(name)) ocIds.set(name, { name: 'OC' + (ocIds.size + 1), id: addObj(`<< /Type /OCG /Name (${name}) >>`) });
    return ocIds.get(name).name;
  };
  const imageOf = async href => {
    if (imgIds.has(href)) return imgIds.get(href);
    let id;
    const m = /^data:image\/(jpeg|png);base64,(.*)$/.exec(href); if (!m) return null;
    if (m[1] === 'jpeg') {
      const u = b64(m[2]); let w = 0, h = 0;
      for (let i = 2; i < u.length - 9;) {
        if (u[i] !== 0xff) { i++; continue; }
        const mk = u[i + 1]; if (mk === 0xd8 || mk === 0x01 || (mk >= 0xd0 && mk <= 0xd7)) { i += 2; continue; }
        const len = (u[i + 2] << 8) | u[i + 3];
        if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) { h = (u[i + 5] << 8) | u[i + 6]; w = (u[i + 7] << 8) | u[i + 8]; break; }
        i += 2 + len;
      }
      const comps = u[(function () { for (let i = 2; i < u.length - 9;) { if (u[i] !== 0xff) { i++; continue; } const mk = u[i + 1]; if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) return i + 9; i += 2 + ((u[i + 2] << 8) | u[i + 3]); } return 0; })()];
      id = addObj(streamChunks(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace ${comps === 1 ? '/DeviceGray' : '/DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode`, u));
    } else {
      const r = await env.pngToRaw(href);
      const sm = addObj(streamChunks(`/Type /XObject /Subtype /Image /Width ${r.w} /Height ${r.h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`, await env.deflate(r.alpha)));
      id = addObj(streamChunks(`/Type /XObject /Subtype /Image /Width ${r.w} /Height ${r.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /SMask ${sm} 0 R`, await env.deflate(r.rgb)));
    }
    const rec = { name: 'Im' + (imgIds.size + 1), id }; imgIds.set(href, rec); return rec;
  };

  // ---- SVG helpers
  const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  const parseTf = t => {
    let M = [1, 0, 0, 1, 0, 0]; if (!t) return M;
    const re = /(translate|rotate|scale|matrix)\(([^)]*)\)/g; let m;
    while ((m = re.exec(t))) {
      const a = m[2].split(/[ ,]+/).filter(Boolean).map(Number); let T;
      if (m[1] === 'translate') T = [1, 0, 0, 1, a[0], a[1] || 0];
      else if (m[1] === 'scale') T = [a[0], 0, 0, a.length > 1 ? a[1] : a[0], 0, 0];
      else if (m[1] === 'matrix') T = a;
      else { const r = a[0] * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); T = [c, s, -s, c, 0, 0]; if (a.length > 2) T = mul(mul([1, 0, 0, 1, a[1], a[2]], T), [1, 0, 0, 1, -a[1], -a[2]]); }
      M = mul(M, T);
    }
    return M;
  };
  const NAMED = { white: '#ffffff', black: '#000000' };
  const rgb = c => {
    if (!c || c === 'none') return null; c = NAMED[c] || c; let m;
    if ((m = /^#([0-9a-f]{3})$/i.exec(c))) return [...m[1]].map(h => parseInt(h + h, 16) / 255);
    if ((m = /^#([0-9a-f]{6})$/i.exec(c))) return [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16) / 255);
    if ((m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(c))) return [m[1], m[2], m[3]].map(v => +v / 255);
    return [0, 0, 0];
  };
  const col = (c, stroke) => c.map(n).join(' ') + (stroke ? ' RG' : ' rg');
  // path data -> PDF operators (absolute and relative M L H V C S Q A Z)
  const arcToBez = (x1, y1, rx, ry, phi, fa, fs, x2, y2) => {
    if (!rx || !ry) return [['L', x2, y2]];
    rx = Math.abs(rx); ry = Math.abs(ry); const p = phi * Math.PI / 180, cp = Math.cos(p), sp = Math.sin(p);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
    const lam = x1p * x1p / (rx * rx) + y1p * y1p / (ry * ry); if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
    const sg = fa === fs ? -1 : 1, num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p, den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
    const co = sg * Math.sqrt(Math.max(0, num / den)), cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx;
    const cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
    const ang = (ux, uy, vx, vy) => { const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; };
    let th1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry), dth = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!fs && dth > 0) dth -= 2 * Math.PI; else if (fs && dth < 0) dth += 2 * Math.PI;
    const segs = Math.max(1, Math.ceil(Math.abs(dth) / (Math.PI / 2) - 1e-9)), out = [], d = dth / segs, t = 4 / 3 * Math.tan(d / 4);
    for (let i = 0; i < segs; i++) {
      const a1 = th1 + i * d, a2 = a1 + d, c1 = Math.cos(a1), s1 = Math.sin(a1), c2 = Math.cos(a2), s2 = Math.sin(a2);
      const pt = (x, y) => [cp * rx * x - sp * ry * y + cx, sp * rx * x + cp * ry * y + cy];
      const q1 = pt(c1 - t * s1, s1 + t * c1), q2 = pt(c2 + t * s2, s2 - t * c2), q3 = pt(c2, s2);
      out.push(['C', q1[0], q1[1], q2[0], q2[1], q3[0], q3[1]]);
    }
    return out;
  };
  const pathOps = d => {
    const toks = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || []; let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, o = '';
    const num = () => +toks[i++];
    while (i < toks.length) {
      if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++]; const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
      if (C === 'Z') { o += 'h '; x = sx; y = sy; continue; }
      if (C === 'M') { let a = num(), b = num(); if (rel) { a += x; b += y; } x = sx = a; y = sy = b; o += `${n(x)} ${n(y)} m `; cmd = rel ? 'l' : 'L'; }
      else if (C === 'L') { let a = num(), b = num(); if (rel) { a += x; b += y; } x = a; y = b; o += `${n(x)} ${n(y)} l `; }
      else if (C === 'H') { let a = num(); if (rel) a += x; x = a; o += `${n(x)} ${n(y)} l `; }
      else if (C === 'V') { let b = num(); if (rel) b += y; y = b; o += `${n(x)} ${n(y)} l `; }
      else if (C === 'C') { const v = [num(), num(), num(), num(), num(), num()]; if (rel) for (let k = 0; k < 6; k += 2) { v[k] += x; v[k + 1] += y; } o += `${v.map(n).join(' ')} c `; x = v[4]; y = v[5]; }
      else if (C === 'Q') { const v = [num(), num(), num(), num()]; if (rel) for (let k = 0; k < 4; k += 2) { v[k] += x; v[k + 1] += y; }
        const c1 = [x + 2 / 3 * (v[0] - x), y + 2 / 3 * (v[1] - y)], c2 = [v[2] + 2 / 3 * (v[0] - v[2]), v[3] + 2 / 3 * (v[1] - v[3])]; o += `${n(c1[0])} ${n(c1[1])} ${n(c2[0])} ${n(c2[1])} ${n(v[2])} ${n(v[3])} c `; x = v[2]; y = v[3]; }
      else if (C === 'A') { const rx = num(), ry = num(), ph = num(), fa = num(), fs = num(); let a = num(), b = num(); if (rel) { a += x; b += y; }
        for (const s of arcToBez(x, y, rx, ry, ph, fa, fs, a, b)) o += s[0] === 'L' ? `${n(s[1])} ${n(s[2])} l ` : `${s.slice(1).map(n).join(' ')} c `; x = a; y = b; }
      else { i++; }
    }
    return o;
  };
  const rectOps = (x, y, w, h, rx) => {
    if (!rx) return `${n(x)} ${n(y)} ${n(w)} ${n(h)} re `;
    const r = Math.min(rx, w / 2, h / 2), k = 0.5523 * r;
    return `${n(x + r)} ${n(y)} m ${n(x + w - r)} ${n(y)} l ${n(x + w - r + k)} ${n(y)} ${n(x + w)} ${n(y + r - k)} ${n(x + w)} ${n(y + r)} c ${n(x + w)} ${n(y + h - r)} l ` +
      `${n(x + w)} ${n(y + h - r + k)} ${n(x + w - r + k)} ${n(y + h)} ${n(x + w - r)} ${n(y + h)} c ${n(x + r)} ${n(y + h)} l ${n(x + r - k)} ${n(y + h)} ${n(x)} ${n(y + h - r + k)} ${n(x)} ${n(y + h - r)} c ` +
      `${n(x)} ${n(y + r)} l ${n(x)} ${n(y + r - k)} ${n(x + r - k)} ${n(y)} ${n(x + r)} ${n(y)} c h `;
  };
  const circleOps = (cx, cy, r) => { const k = 0.5523 * r; return `${n(cx + r)} ${n(cy)} m ${n(cx + r)} ${n(cy + k)} ${n(cx + k)} ${n(cy + r)} ${n(cx)} ${n(cy + r)} c ${n(cx - k)} ${n(cy + r)} ${n(cx - r)} ${n(cy + k)} ${n(cx - r)} ${n(cy)} c ${n(cx - r)} ${n(cy - k)} ${n(cx - k)} ${n(cy - r)} ${n(cx)} ${n(cy - r)} c ${n(cx + k)} ${n(cy - r)} ${n(cx + r)} ${n(cy - k)} ${n(cx + r)} ${n(cy)} c h `; };
  const pdfStr = s => { let o = ''; for (let ch of s) { let c = ch.charCodeAt(0); const SP = { 0x2013: 0x96, 0x2014: 0x97, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2026: 0x85, 0x20ac: 0x80 }; if (SP[c]) c = SP[c]; else if (c > 255 || (c >= 0x80 && c < 0xa0)) c = 63; o += (c === 40 || c === 41 || c === 92) ? '\\' + String.fromCharCode(c) : String.fromCharCode(c); } return '(' + o + ')'; };
  const textWidth = (key, s, size, ls) => { const w = FONTS[key].w; let t = 0; for (const ch of s) { let c = ch.charCodeAt(0); if (c > 255) c = 63; t += (w[c - 32] != null ? w[c - 32] : 500) / 1000 * size + ls; } return t; };

  // ---- walk the tree
  const INH = ['fill', 'stroke', 'stroke-width', 'stroke-linejoin', 'stroke-linecap', 'stroke-dasharray', 'stroke-opacity', 'fill-opacity', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'letter-spacing', 'paint-order', 'fill-rule'];
  const parts = [], layerOrder = [];
  const emit = (layer, body) => { if (layer) { const nm = ocOf(layer); if (!layerOrder.includes(layer)) layerOrder.push(layer); parts.push(`/OC /${nm} BDC\n${body}\nEMC\n`); } else parts.push(body + '\n'); };
  const clipOps = (cp, st) => {
    let o = '';
    for (const ch of cp.childNodes) {
      if (ch.nodeType !== 1) continue; const t = ch.tagName;
      if (t === 'path') o += pathOps(ch.getAttribute('d')); else if (t === 'rect') o += rectOps(+ch.getAttribute('x') || 0, +ch.getAttribute('y') || 0, +ch.getAttribute('width'), +ch.getAttribute('height'), +ch.getAttribute('rx') || 0);
    }
    return o + 'W n ';
  };
  async function walk(el, st) {
    if (el.nodeType !== 1) return; const tag = el.tagName; if (tag === 'defs' || tag === 'clipPath' || tag === 'style') return;
    const s = { ...st, style: { ...st.style } };
    for (const k of INH) if (el.hasAttribute(k)) s.style[k] = el.getAttribute(k);
    if (el.hasAttribute('opacity')) s.opacity = st.opacity * +el.getAttribute('opacity');
    if (el.hasAttribute('data-layer')) s.layer = el.getAttribute('data-layer');
    if (el.hasAttribute('transform') && tag !== 'svg') s.m = mul(st.m, parseTf(el.getAttribute('transform')));
    const cpa = el.getAttribute('clip-path'); if (cpa) { const id = /url\(#([^)]*)\)/.exec(cpa); if (id && clipDefs[id[1]]) s.clips = st.clips.concat([{ ops: clipOps(clipDefs[id[1]], st), m: s.m }]); }
    if (tag === 'g' || tag === 'svg') { for (const ch of el.childNodes) await walk(ch, s); return; }
    const sty = s.style;
    const patM = tag !== 'line' && sty.fill && /^url\(#([^)]*)\)/.exec(sty.fill), pat = patM ? patDefs[patM[1]] : null;
    const fillC = tag === 'line' || patM ? null : rgb(sty.fill === undefined ? '#000' : sty.fill), strokeC = rgb(sty.stroke);
    const sw = sty['stroke-width'] === undefined ? 1 : +sty['stroke-width'];
    const fo = (sty['fill-opacity'] === undefined ? 1 : +sty['fill-opacity']) * s.opacity, so = (sty['stroke-opacity'] === undefined ? 1 : +sty['stroke-opacity']) * s.opacity;
    // each clip is set in its own coordinate system, then the element's matrix is applied relative to it
    const inv = A => { const d = A[0] * A[3] - A[1] * A[2]; return [A[3] / d, -A[1] / d, -A[2] / d, A[0] / d, (A[2] * A[5] - A[3] * A[4]) / d, (A[1] * A[4] - A[0] * A[5]) / d]; };
    let head = `q ${FLIP} `, cur = [1, 0, 0, 1, 0, 0];
    for (const c of s.clips) { head += `${mul(inv(cur), c.m).map(n).join(' ')} cm ${c.ops}`; cur = c.m; }
    head += `${mul(inv(cur), s.m).map(n).join(' ')} cm `;
    const gsFor = (a, b) => (a < 0.999 || b < 0.999) ? `/${gsOf(Math.max(0, Math.min(1, b)), Math.max(0, Math.min(1, a)))} gs ` : '';
    const strokeSetup = () => {
      let o = `${n(sw)} w `; o += sty['stroke-linejoin'] === 'round' ? '1 j ' : (sty['stroke-linejoin'] === 'bevel' ? '2 j ' : '0 j '); o += sty['stroke-linecap'] === 'round' ? '1 J ' : (sty['stroke-linecap'] === 'square' ? '2 J ' : '0 J ');
      if (sty['stroke-dasharray'] && sty['stroke-dasharray'] !== 'none') { let da = sty['stroke-dasharray'].split(/[ ,]+/).filter(Boolean).map(Number); if (da.length % 2) da = da.concat(da); o += `[${da.map(n).join(' ')}] 0 d `; }
      return o + col(strokeC, true) + ' ';
    };
    const paint = (ops) => {
      const eo = sty['fill-rule'] === 'evenodd' ? '*' : '';
      if (pat) {   // a hatch: the pattern's tint over the shape, then its lines (spaced and turned as in the pattern) clipped to the shape
        const w = +pat.getAttribute('width') || 2, rm = /rotate\(\s*([-0-9.]+)/.exec(pat.getAttribute('patternTransform') || ''), a = (rm ? +rm[1] : 0) * Math.PI / 180;
        const rc = pat.getElementsByTagName('rect')[0], ln = pat.getElementsByTagName('line')[0], tc = rc ? rgb(rc.getAttribute('fill')) : null, to = rc ? +(rc.getAttribute('fill-opacity') || 1) : 1, lc = ln ? rgb(ln.getAttribute('stroke')) : null, lw = ln ? +(ln.getAttribute('stroke-width') || 0.2) : 0.2;
        const xs = [], ys = []; for (const m of ops.matchAll(/(-?[0-9.]+) (-?[0-9.]+) [ml] /g)) { xs.push(+m[1]); ys.push(+m[2]); }
        { const r = /(-?[0-9.]+) (-?[0-9.]+) (-?[0-9.]+) (-?[0-9.]+) re/.exec(ops); if (r) { xs.push(+r[1], +r[1] + +r[3]); ys.push(+r[2], +r[2] + +r[4]); } }
        let body = head;
        if (tc) body += gsFor(fo * to, 1) + col(tc) + ' ' + ops + 'f' + eo + ' ';
        if (lc && xs.length) { const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, Rr = Math.hypot(x1 - x0, y1 - y0) / 2 + w;
          const dx = -Math.sin(a), dy = Math.cos(a), nx = Math.cos(a), ny = Math.sin(a), tcn = cx * nx + cy * ny, tcd = cx * dx + cy * dy; let L = '';
          for (let t = Math.floor((tcn - Rr) / w) * w; t <= tcn + Rr; t += w) { const bx = nx * t + dx * tcd, by = ny * t + dy * tcd; L += `${n(bx - dx * Rr)} ${n(by - dy * Rr)} m ${n(bx + dx * Rr)} ${n(by + dy * Rr)} l `; }
          body += `q ${ops}W${eo} n ${gsFor(1, s.opacity)}${n(lw)} w 0 J ${col(lc, true)} ${L}S Q `; }
        if (strokeC) body += gsFor(1, so) + strokeSetup() + ops + 'S ';
        emit(s.layer, body + 'Q'); return;
      }
      let body = head + gsFor(fo, so);
      if (fillC) body += col(fillC) + ' ';
      if (strokeC) body += strokeSetup();
      body += ops;
      body += fillC && strokeC ? 'B' + eo : fillC ? 'f' + eo : strokeC ? 'S' : 'n';
      emit(s.layer, body + ' Q');
    };
    if (tag === 'path') { paint(pathOps(el.getAttribute('d') || '')); }
    else if (tag === 'rect') { paint(rectOps(+el.getAttribute('x') || 0, +el.getAttribute('y') || 0, +el.getAttribute('width'), +el.getAttribute('height'), +el.getAttribute('rx') || 0)); }
    else if (tag === 'circle') { paint(circleOps(+el.getAttribute('cx'), +el.getAttribute('cy'), +el.getAttribute('r'))); }
    else if (tag === 'line') { paint(`${n(+el.getAttribute('x1'))} ${n(+el.getAttribute('y1'))} m ${n(+el.getAttribute('x2'))} ${n(+el.getAttribute('y2'))} l `); }
    else if (tag === 'image') {
      const rec = await imageOf(el.getAttribute('xlink:href') || el.getAttribute('href')); if (!rec) return;
      const x = +el.getAttribute('x') || 0, y = +el.getAttribute('y') || 0, w = +el.getAttribute('width'), h = +el.getAttribute('height');
      emit(s.layer, `${head}${gsFor(s.opacity, s.opacity)}${n(w)} 0 0 ${n(-h)} ${n(x)} ${n(y + h)} cm /${rec.name} Do Q`);
    } else if (tag === 'text') {
      const txt = el.textContent; if (!txt) return;
      const fk = fontOf(sty['font-family'], sty['font-weight']), size = +sty['font-size'] || 10, ls = +sty['letter-spacing'] || 0;
      let x = +el.getAttribute('x') || 0; const y = (+el.getAttribute('y') || 0) + (+el.getAttribute('dy') || 0);
      const w = textWidth(fk, txt, size, ls), anc = sty['text-anchor'];
      if (anc === 'middle') x -= w / 2; else if (anc === 'end') x -= w;
      const show = `BT /${fontNames[fk]} ${n(size)} Tf ${n(ls)} Tc 1 0 ${sty['font-style'] === 'italic' ? '0.21' : '0'} -1 ${n(x)} ${n(y)} Tm ${pdfStr(txt)} Tj ET `;   // italic: the regular font slanted
      let body = head;
      if (strokeC && sw > 0 && sty['paint-order'] && /stroke/.test(sty['paint-order'])) {
        body += gsFor(so, so) + col(strokeC, true) + ` ${n(sw)} w 1 j 1 Tr ` + show;
        body += gsFor(fo, fo) + (fillC ? col(fillC) : '0 g') + ' 0 Tr ' + show;
      } else body += gsFor(fo, fo) + (fillC ? col(fillC) : '0 g') + ' ' + show;
      emit(s.layer, body + 'Q');
    }
  }
  const pages = [];
  for (let pi = 0; pi < texts.length; pi++) {
    if (pi) setPage(texts[pi]); parts.length = 0;
    await walk(root, { style: {}, m: [1, 0, 0, 1, 0, 0], opacity: 1, clips: [], layer: null });
    pages.push({ id: addObj(streamChunks('/Filter /FlateDecode', await env.deflate(L1(parts.join(''))))), PW, PH });
  }

  // ---- assemble
  const res = [];
  const fk = Object.keys(fontNames); if (fk.length) res.push(`/Font << ${fk.map(k => `/${k} ${fontIds[k]} 0 R`).join(' ')} >>`);
  if (imgIds.size) res.push(`/XObject << ${[...imgIds.values()].map(v => `/${v.name} ${v.id} 0 R`).join(' ')} >>`);
  if (gsIds.size) res.push(`/ExtGState << ${[...gsIds.values()].map(v => `/${v.name} ${v.id} 0 R`).join(' ')} >>`);
  if (ocIds.size) res.push(`/Properties << ${[...ocIds.values()].map(v => `/${v.name} ${v.id} 0 R`).join(' ')} >>`);
  const pagesId = reserve(), pageIds = pages.map(() => reserve());
  // ---- editable markups (PDF annotations in the form Bluebeam Revu writes them): each with its own appearance, colours, line style, layer and text
  const AF = {}, afont = k => { if (!AF[k]) AF[k] = addObj(`<< /Type /Font /Subtype /Type1 /BaseFont /${({ Helv: 'Helvetica', HeBo: 'Helvetica-Bold', HeOb: 'Helvetica-Oblique', HeBO: 'Helvetica-BoldOblique' })[k]} /Encoding /WinAnsiEncoding >>`); return AF[k]; };
  const now = (() => { const d = new Date(), p = v => String(v).padStart(2, '0'), o = -d.getTimezoneOffset(); return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${o >= 0 ? '+' : '-'}${p(Math.floor(Math.abs(o) / 60))}'${p(Math.abs(o) % 60)}'`; })();
  const rgbOf = h => { h = String(h || '#000000').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); return [0, 2, 4].map(i => +(parseInt(h.substr(i, 2), 16) / 255).toFixed(4)); };
  let nmSeq = 0; const nmOf = id => { const base = String(id).replace(/[^A-Za-z0-9]/g, '').toUpperCase(); return ('IS' + base + 'X' + (++nmSeq).toString(36).toUpperCase() + 'QWERTYUIOPASDF').slice(0, 16); };
  const xmlEsc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const headFill = (fills, dots, pt, col) => {   // filled arrowheads and dots, in the line colour
    if (!fills.length && !dots.length) return ''; let o = 'q /GS0 gs ' + col.join(' ') + ' rg ';
    for (const t of fills) { const P = t.map(pt); P.forEach(p => 0); o += P.map((p, i) => `${n(p[0])} ${n(p[1])} ${i ? 'l' : 'm'}`).join(' ') + ' h f '; }
    for (const [x, y, r0] of dots) { const c = pt([x, y]), r = Math.abs(pt([x + r0, y])[0] - c[0]), k = 0.5523 * r; o += `${n(c[0] + r)} ${n(c[1])} m ${n(c[0] + r)} ${n(c[1] + k)} ${n(c[0] + k)} ${n(c[1] + r)} ${n(c[0])} ${n(c[1] + r)} c ${n(c[0] - k)} ${n(c[1] + r)} ${n(c[0] - r)} ${n(c[1] + k)} ${n(c[0] - r)} ${n(c[1])} c ${n(c[0] - r)} ${n(c[1] - k)} ${n(c[0] - k)} ${n(c[1] - r)} ${n(c[0])} ${n(c[1] - r)} c ${n(c[0] + k)} ${n(c[1] - r)} ${n(c[0] + r)} ${n(c[1] - k)} ${n(c[0] + r)} ${n(c[1])} c h f `; }
    return o + 'Q ';
  };
  const annotsOf = (list, pageId, PH, Sk) => {
    const ids = [];
    for (const a of list || []) {
      const X = x => x * Sk, Y = y => PH - y * Sk, sw = (a.sw || 0) * Sk, op = a.op != null ? a.op : 1, fo = a.fillOp != null ? a.fillOp : 0, sc = rgbOf(a.stroke), fc = a.fill ? rgbOf(a.fill) : null;
      const dashPt = a.dash && a.dash.length ? a.dash.map(v => n(v * Sk)) : null, ocId = (() => { if (!a.layer) return null; ocOf(a.layer); if (!layerOrder.includes(a.layer)) layerOrder.push(a.layer); return ocIds.get(a.layer).id; })();
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const grow = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
      const gs = `/GS0 << /Type /ExtGState /CA ${n(op)} /ca ${n(op)} >> /GS1 << /Type /ExtGState /CA ${n(op)} /ca ${n(fo * op)} >>`;
      let ap = '', dict = '', fonts = [];
      const strokeOps = `${sc.join(' ')} RG ${n(sw)} w ${dashPt ? '[' + dashPt.join(' ') + '] 0 d' : '[] 0 d'} 1 j 1 J `;
      if (a.kind === 'line' || a.kind === 'polyline' || a.kind === 'polygon') {
        const P = a.pts.map(p => [X(p[0]), Y(p[1])]); P.forEach(p => grow(p[0], p[1]));
        const path = P.map((p, i) => `${n(p[0])} ${n(p[1])} ${i ? 'l' : 'm'}`).join(' ') + (a.kind === 'polygon' ? ' h' : '');
        if (a.kind === 'polygon' && fc && fo > 0) ap += `q /GS1 gs ${fc.join(' ')} rg ${path} f Q `;
        if (sw > 0) ap += `q /GS0 gs ${strokeOps}${path} S Q `;
        if (a.dimP) {   // a dimension: the measured points are the line (/L); its appearance is the dimension line, the extension lines, the arrowheads and the figure
          ap = ''; const Q = a.dimP, pt = p => [X(p[0]), Y(p[1])], segs = [[Q.E1, Q.E2], ...Q.heads, ...Q.legs].map(sg => sg.map(pt)); segs.forEach(sg => sg.forEach(p => grow(p[0], p[1])));
          if (sw > 0) ap += `q /GS0 gs ${sc.join(' ')} RG ${n(sw)} w [] 0 d 1 j 1 J ` + segs.map(sg => sg.map((p, i) => `${n(p[0])} ${n(p[1])} ${i ? 'l' : 'm'}`).join(' ') + ' S').join(' ') + ' Q ';
          ap += headFill(Q.hfill, Q.hdots, pt, sc);
          const A = pt(a.pts[0]), B = pt(a.pts[1]), A1 = pt(Q.A1), L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, nx = -(B[1] - A[1]) / L, ny = (B[0] - A[0]) / L; a.llPt = (A1[0] - A[0]) * nx + (A1[1] - A[1]) * ny;
        }
        else if (a.headG) {   // an arrow: the shaft to where the head starts, then the head (strokes and fills)
          ap = ''; const H = a.headG, pt = p => [X(p[0]), Y(p[1])], segs = [[a.pts[0], H.end], ...H.strokes].map(sg => sg.map(pt)); segs.forEach(sg => sg.forEach(p => grow(p[0], p[1]))); grow(X(a.pts[1][0]), Y(a.pts[1][1]));
          if (sw > 0) ap += `q /GS0 gs ${sc.join(' ')} RG ${n(sw)} w ${dashPt ? '[' + dashPt.join(' ') + '] 0 d' : '[] 0 d'} 1 j 1 J ` + segs.map(sg => sg.map((p, i) => `${n(p[0])} ${n(p[1])} ${i ? 'l' : 'm'}`).join(' ') + ' S').join(' ') + ' Q ';
          ap += headFill(H.fills, H.dots, pt, sc);
        }
        else if (a.kind === 'line' && (a.le || a.ext)) {   // arrowheads (open), and a dimension's extension ticks
          const A = P[0], B = P[P.length - 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, nx = -(B[1] - A[1]) / L, ny = (B[0] - A[0]) / L, hl = (a.hl || 3) * Sk, e = (a.ext || 0) * Sk;
          const V = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, c = Math.cos(0.42), sn = Math.sin(0.42); return [[q[0] - hl * (ux * c - uy * sn), q[1] - hl * (uy * c + ux * sn)], q, [q[0] - hl * (ux * c + uy * sn), q[1] - hl * (uy * c - ux * sn)]]; };
          const segs = []; if (a.le && a.le[0] !== 'None') segs.push(V(B, A)); if (a.le && a.le[1] !== 'None') segs.push(V(A, B)); if (e) { segs.push([[A[0] - nx * e, A[1] - ny * e], [A[0] + nx * e, A[1] + ny * e]]); segs.push([[B[0] - nx * e, B[1] - ny * e], [B[0] + nx * e, B[1] + ny * e]]); }
          for (const sg of segs) sg.forEach(p => grow(p[0], p[1]));
          if (sw > 0 && segs.length) ap += `q /GS0 gs ${sc.join(' ')} RG ${n(sw)} w [] 0 d 1 j 1 J ` + segs.map(sg => sg.map((p, i) => `${n(p[0])} ${n(p[1])} ${i ? 'l' : 'm'}`).join(' ') + ' S').join(' ') + ' Q ';
        }
        if (a.cap) {   // the dimension figure, upright over the middle of the line
          const c = a.cap, fs = c.fs * Sk, tw = textWidth('F1', c.text, fs, 0), r = -c.ang * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r), ox = X(c.x), oy = Y(c.y);
          const tx = ox - cs * tw / 2, ty = oy - sn * tw / 2; fonts.push('Helv');
          [[0, 0], [tw, 0], [tw, fs * 0.75], [0, fs * 0.75]].forEach(q => grow(tx + q[0] * cs - q[1] * sn, ty + q[0] * sn + q[1] * cs));
          ap += `q /GS0 gs BT /Helv ${n(fs)} Tf ${sc.join(' ')} rg ${n(cs)} ${n(sn)} ${n(-sn)} ${n(cs)} ${n(tx)} ${n(ty)} Tm ${pdfStr(c.text)} Tj ET Q `;
        }
        dict = a.kind === 'line' ? `/Subtype /Line /L [${n(P[0][0])} ${n(P[0][1])} ${n(P[P.length - 1][0])} ${n(P[P.length - 1][1])}]` + (a.le ? ` /LE [/${a.le[0]} /${a.le[1]}]` : '') + ((a.headG && (a.headG.fills.length || a.headG.dots.length)) || (a.dimP && (a.dimP.hfill.length || a.dimP.hdots.length)) ? ` /IC [${sc.join(' ')}]` : '') + (a.cap ? ` /IT /LineDimension /Cap true /CP /Top /Contents ${pdfStr(a.cap.text)}` + (a.ext ? ` /LL ${n(a.llPt || 0)} /LLE ${n(a.ext * Sk)}` : '') : '') : `/Subtype /${a.kind === 'polygon' ? 'Polygon' : 'PolyLine'} /Vertices [${P.map(p => n(p[0]) + ' ' + n(p[1])).join(' ')}]` + (a.kind === 'polyline' && a.le ? ` /LE [/${a.le[0]} /${a.le[1]}]` : '') + (a.contents ? ` /Contents ${pdfStr(a.contents)}` : '');
        if (a.kind === 'polygon' && fc) dict += ` /IC [${fc.join(' ')}] /FillOpacity ${n(fo)}`;
      } else if (a.kind === 'circle') {
        const cx = X(a.cx), cy = Y(a.cy), r = a.r * Sk, k = 0.5523 * r; grow(cx - r, cy - r); grow(cx + r, cy + r);
        const path = `${n(cx + r)} ${n(cy)} m ${n(cx + r)} ${n(cy + k)} ${n(cx + k)} ${n(cy + r)} ${n(cx)} ${n(cy + r)} c ${n(cx - k)} ${n(cy + r)} ${n(cx - r)} ${n(cy + k)} ${n(cx - r)} ${n(cy)} c ${n(cx - r)} ${n(cy - k)} ${n(cx - k)} ${n(cy - r)} ${n(cx)} ${n(cy - r)} c ${n(cx + k)} ${n(cy - r)} ${n(cx + r)} ${n(cy - k)} ${n(cx + r)} ${n(cy)} c h`;
        if (fc && fo > 0) ap += `q /GS1 gs ${fc.join(' ')} rg ${path} f Q `;
        if (sw > 0) ap += `q /GS0 gs ${strokeOps}${path} S Q `;
        dict = `/Subtype /Circle /RD [1 1 1 1]` + (fc ? ` /IC [${fc.join(' ')}] /FillOpacity ${n(fo)}` : '');
      } else if (a.kind === 'square') {   // a rectangle square to the sheet: Revu's Rectangle markup
        const P = a.pts.map(p => [X(p[0]), Y(p[1])]); P.forEach(p => grow(p[0], p[1]));
        const path = `${n(x0)} ${n(y0)} ${n(x1 - x0)} ${n(y1 - y0)} re`;
        if (fc && fo > 0) ap += `q /GS1 gs ${fc.join(' ')} rg ${path} f Q `;
        if (sw > 0) ap += `q /GS0 gs ${strokeOps}${path} S Q `;
        dict = `/Subtype /Square /RD [1 1 1 1]` + (fc ? ` /IC [${fc.join(' ')}] /FillOpacity ${n(fo)}` : '');
      } else {   // text box or callout
        const bx0 = X(a.rect[0]), bx1 = X(a.rect[2]), by1 = Y(a.rect[1]), by0 = Y(a.rect[3]); grow(bx0, by0); grow(bx1, by1);
        const fs = a.fs * Sk, lh = a.lh * Sk, pad = a.pad * Sk, fk = a.bold ? (a.italic ? 'HeBO' : 'HeBo') : a.italic ? 'HeOb' : 'Helv', tc = rgbOf(a.fcol); fonts.push(fk);
        if (fc && fo > 0) ap += `q /GS1 gs ${fc.join(' ')} rg ${n(bx0)} ${n(by0)} ${n(bx1 - bx0)} ${n(by1 - by0)} re f Q `;
        if (sw > 0) ap += `q /GS0 gs ${strokeOps}${n(bx0)} ${n(by0)} ${n(bx1 - bx0)} ${n(by1 - by0)} re S Q `;
        let cl = '';
        if (a.leader) {   // the leader: arrow tip, knee, and the point on the box
          const L = a.leader.map(p => [X(p[0]), Y(p[1])]); L.forEach(p => grow(p[0], p[1]));
          const ux = L[1][0] - L[0][0], uy = L[1][1] - L[0][1], ln = Math.hypot(ux, uy) || 1, ah = Math.min((a.ah || 4) * Sk, ln * 0.8), aw = (a.aw || 1.2) * Sk, bm = [L[0][0] + ux / ln * ah, L[0][1] + uy / ln * ah];
          ap += `q /GS0 gs ${sc.join(' ')} RG ${n(Math.max(sw, 0.5 * Sk * 0.5 * 2))} w [] 0 d ${n(bm[0])} ${n(bm[1])} m ${n(L[1][0])} ${n(L[1][1])} l ${n(L[2][0])} ${n(L[2][1])} l S ${sc.join(' ')} rg ${n(L[0][0])} ${n(L[0][1])} m ${n(bm[0] - uy / ln * aw)} ${n(bm[1] + ux / ln * aw)} l ${n(bm[0] + uy / ln * aw)} ${n(bm[1] - ux / ln * aw)} l h f Q `;
          cl = ` /CL [${L.map(p => n(p[0]) + ' ' + n(p[1])).join(' ')}] /LE /ClosedArrow /IT /FreeTextCallout`;
        }
        const tw = l => textWidth(a.bold ? 'F2' : 'F1', l, fs, 0);
        ap += `q /GS0 gs BT /${fk} ${n(fs)} Tf ${tc.join(' ')} rg `;
        const deco = [];
        a.lines.forEach((l, i) => {
          const w = tw(l), tx = a.align === 'c' ? (bx0 + bx1) / 2 - w / 2 : a.align === 'r' ? bx1 - pad - w : bx0 + pad, ty = by1 - pad - fs * 0.72 - i * lh;
          ap += `1 0 0 1 ${n(tx)} ${n(ty)} Tm ${pdfStr(l)} Tj `;
          if (a.under) deco.push([tx, ty - fs * 0.14, w]); if (a.strike) deco.push([tx, ty + fs * 0.33, w]);
        });
        ap += 'ET ';
        if (deco.length) ap += `${tc.join(' ')} RG ${n(fs * 0.07)} w [] 0 d ` + deco.map(d => `${n(d[0])} ${n(d[1])} m ${n(d[0] + d[2])} ${n(d[1])} l S`).join(' ') + ' ';
        ap += 'Q ';
        const style = `font: ${a.bold ? 'bold ' : ''}${a.italic ? 'italic ' : ''}Helvetica ${n(fs)}pt; text-align:${a.align === 'c' ? 'center' : a.align === 'r' ? 'right' : 'left'}; margin:${n(pad)}pt; line-height:${n(lh)}pt; color:#${tc.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
        const rc = `<?xml version="1.0"?><body xmlns="http://www.w3.org/1999/xhtml" xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/" xfa:contentType="text/html" xfa:APIVersion="BluebeamPDFRevu:2018" xfa:spec="2.2.0" style="${style}"><p>${a.lines.map(xmlEsc).join('<br/>')}</p></body>`;
        const rdL = bx0 - (x0 - sw / 2 - 1), rdB = by0 - (y0 - sw / 2 - 1), rdR = (x1 + sw / 2 + 1) - bx1, rdT = (y1 + sw / 2 + 1) - by1;
        dict = `/Subtype /FreeText /DA (${tc.join(' ')} rg /${fk} ${n(fs)} Tf) /DS ${pdfStr(style)} /RC ${pdfStr(rc)} /Contents ${pdfStr(a.lines.join('\r'))} /RD [${n(rdL)} ${n(rdB)} ${n(rdR)} ${n(rdT)}]${cl}` + (fc && fo > 0 ? ` /C [${fc.join(' ')}] /FillOpacity ${n(fo)}` : ' /C []');
      }
      const m = sw / 2 + 1, rect = [x0 - m, y0 - m, x1 + m, y1 + m].map(n);
      const res2 = `/ExtGState << ${gs} >>` + (fonts.length ? ` /Font << ${fonts.map(k => `/${k} ${afont(k)} 0 R`).join(' ')} >>` : '');
      const apId = addObj(streamChunks(`/Type /XObject /Subtype /Form /FormType 1 /BBox [${rect.join(' ')}] /Resources << ${res2} >>`, L1(ap)));
      const colKey = a.kind === 'text' || a.kind === 'callout' ? '' : ` /C [${sc.join(' ')}]`;
      ids.push(addObj(`<< /Type /Annot ${dict}${colKey} /Rect [${rect.join(' ')}] /P ${pageId} 0 R /F 4 /T (Groundwork) /Subj ${pdfStr(a.subj || '')} /NM (${nmOf(a.id)}) /CreationDate (${now}) /M (${now}) /CA ${n(op)} /BS << /Type /Border /W ${n(sw)} /S /${dashPt ? 'D' : 'S'}${dashPt ? ' /D [' + dashPt.join(' ') + ']' : ''} >>` + (ocId ? ` /OC ${ocId} 0 R` : '') + ` /AP << /N ${apId} 0 R >> >>`));
    }
    return ids;
  };
  pages.forEach((pg, i) => {
    const ann = annotsOf(env.annots && env.annots[i], pageIds[i], pg.PH, 72 / 25.4), meta = env.meta && env.meta[i];
    let vp = '';
    if (meta && meta.D && meta.win) {   // the plan's scale for measuring in Bluebeam (and other PDF viewers): a viewport over the plan window
      const k = 72 / 25.4, w = meta.win, C = 0.0254 / 72 * meta.D;
      vp = ` /VP [<< /Type /Viewport /BBox [${n(w[0] * k)} ${n(pg.PH - (w[1] + w[3]) * k)} ${n((w[0] + w[2]) * k)} ${n(pg.PH - w[1] * k)}] /Name (Plan 1:${meta.D}) /Measure << /Type /Measure /Subtype /RL /R (1:${meta.D}) /X [<< /Type /NumberFormat /U (m) /C ${C.toPrecision(7)} /D 100 /SS () >>] /D [<< /Type /NumberFormat /U (m) /C 1 /D 100 /SS () >>] /A [<< /Type /NumberFormat /U (sq m) /C 1 /D 100 /FD true /SS () >>] >> >>]`;
    }
    setObj(pageIds[i], `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pg.PW} ${pg.PH}] /Resources << ${res.join(' ')} >> /Contents ${pg.id} 0 R` + (ann.length ? ` /Annots [${ann.map(x => x + ' 0 R').join(' ')}]` : '') + vp + ' >>');
  });
  setObj(pagesId, `<< /Type /Pages /Kids [${pageIds.map(i => i + ' 0 R').join(' ')}] /Count ${pageIds.length} >>`);
  const ocgRefs = layerOrder.map(nm => ocIds.get(nm).id + ' 0 R').join(' '), ocgRev = layerOrder.slice().reverse().map(nm => ocIds.get(nm).id + ' 0 R').join(' ');
  const catId = addObj(`<< /Type /Catalog /Pages ${pagesId} 0 R` + (ocIds.size ? ` /OCProperties << /OCGs [${ocgRefs}] /D << /Name (Layers) /Order [${ocgRev}] /ON [${ocgRefs}] >> >>` : '') + ' >>');
  const infoId = addObj('<< /Producer (Groundwork) /Creator (Groundwork) >>');
  const out = []; let pos = 0; const offs = [];
  const push = c => { const b = typeof c === 'string' ? L1(c) : c; out.push(b); pos += b.length; };
  push('%PDF-1.5\n%\xe2\xe3\xcf\xd3\n');
  objs.forEach((chunks, i) => { offs[i] = pos; push(`${i + 1} 0 obj\n`); for (const c of chunks) push(c); push('\nendobj\n'); });
  const xr = pos; let x = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offs.forEach(o => { x += String(o).padStart(10, '0') + ' 00000 n \n'; });
  push(x + `trailer\n<< /Size ${objs.length + 1} /Root ${catId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xr}\n%%EOF`);
  let total = 0; for (const b of out) total += b.length; const res2 = new Uint8Array(total); let p = 0; for (const b of out) { res2.set(b, p); p += b.length; }
  return res2;
}

