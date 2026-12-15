// ==============================================================================================================
// app/08-lot-picking-aerial-export-colours.js – Picking lots on the plan, exporting the aerial with a world file, and the AutoCAD colour picker.
// ==============================================================================================================
  // ---- lots added to (or taken off) the site by clicking them on the plan: Pick lots on the plan (a toggle, by Add lot), or right-click a lot
  state.lotPick = false;
  function lotGround(e) { const svg = document.querySelector('#plan svg'), M = svg && svg.getScreenCTM(); if (!M || !state.model) return null; const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(M.inverse()); return SP.sheetToGround(state.model, { pan: [+$('panx').value || 0, -(+$('pany').value || 0)] }, q.x, q.y); }
  function lotAt(G) { const m = state.model; if (!m || !G) return null; for (const f of m.lots || []) { const rg = f.geometry && f.geometry.rings, lp = String((f.attributes || {}).lotplan || '').trim(); if (lp && rg && SP.ringsContain(rg, G[0], G[1])) return lp; } return null; }
  function lotIs(lp) {   // 'main' (the lot searched for), 'extra' (added) or ''
    const U = x => String(x || '').toUpperCase(), m = state.model; if (state.extra.some(x => U(x.lotplan) === U(lp))) return 'extra';
    if (U(state.rec && state.rec.lotplan) === U(lp) || (m && m.subject && m.subject.ids && [...m.subject.ids].some(x => U(x) === U(lp)))) return 'main'; return '';
  }
  function lotToggle(lp) {
    if (!state.rec || !lp) return; const w = lotIs(lp);
    if (w === 'main') { setStatus(SP.lotOnPlan(lp) + ' is the lot the site was found by: search another address to change it.', 'warn'); return; }
    if (w === 'extra') { state.extra = state.extra.filter(x => String(x.lotplan || '').toUpperCase() !== lp.toUpperCase()); renderExtra(); setStatus(SP.lotOnPlan(lp) + ' taken off the site – redrawing…'); queueRedraw(0); return; }
    addExtra({ address: 'Lot/Plan ' + lp, lotplan: lp, lotOnly: true });
  }
  function lotPickSet(on) { state.lotPick = !!on; document.body.classList.toggle('lotPick', state.lotPick); const b = $('lotPick'); if (b) { b.classList.toggle('on', state.lotPick); b.setAttribute('aria-pressed', String(state.lotPick)); b.textContent = state.lotPick ? 'Picking lots – click to stop' : 'Pick lots on the plan'; }
    if (state.lotPick) { if (window.__setTool) window.__setTool(null); setStatus('Click inside a lot on the plan to add it to the site (click a lot you added to take it off again). Esc, or the button again, to stop.'); } }
  window.__lotPick = lotPickSet;
  const overPlan = e => { const pl = $('plan'), r = pl && pl.getBoundingClientRect(), t = e.target; if (!r || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom || !t || !t.closest) return false;   // (the click lands on the overlay over the plan, not the plan itself)
    return !!(t.closest('#plan') || t.closest('#wsCanvas')) && !t.closest('#wsZoomBox, #sheetTabs, #wsMsHud, #drawBar, #tipBox, #loading, button, input, select, a'); };
  document.addEventListener('click', e => {
    if (e.target.closest && e.target.closest('#lotPick')) { lotPickSet(!state.lotPick); return; }
    if (!state.lotPick || !overPlan(e) || state.tool || state.sheet || !state.model || state.model.locality) return;
    const lp = lotAt(lotGround(e)); e.stopPropagation(); if (!lp) { setStatus('There is no lot there (a road, or past the edge of what has been fetched).', 'warn'); return; } lotToggle(lp);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.lotPick) lotPickSet(false); });
  window.__lotMenu = e => {   // the right-click menu on the plan itself starts with the lot under the pointer: add it to the site or take it off
    if (state.sheet || !state.model || state.model.locality || !state.rec) return []; const lp = lotAt(lotGround(e)); if (!lp) return []; const w = lotIs(lp);
    return [{ head: SP.lotOnPlan(lp) + (w === 'main' ? ' – the site' : w === 'extra' ? ' – part of the site' : '') },
      w === 'extra' ? { label: 'Take this lot off the site', fn: () => lotToggle(lp) } : { label: 'Add this lot to the site', off: w === 'main', fn: () => lotToggle(lp) },
      { label: state.lotPick ? 'Stop picking lots' : 'Pick lots by clicking them…', fn: () => lotPickSet(!state.lotPick) }, '-'];
  };
  async function addByText() {
    const text = $('addr2').value.trim(); if (!text) return;
    if (!state.rec) { setStatus('Search for the main address first, then add further lots.', 'err'); return; }
    if (state.picked2 && text === state.picked2Label) { addExtra(state.picked2); return; }
    $('choices2').innerHTML = ''; setStatus('Searching Queensland addresses…');
    let recs; try { ({ recs } = await SP.findAddresses(text)); } catch (e) { setStatus(e.message, 'err'); return; }
    if (!recs.length) { setStatus('No matching address found for the extra lot.', 'err'); return; }
    if (recs.length === 1) { addExtra(recs[0]); return; }
    setStatus('Several addresses match – pick the lot to add:');
    recs.slice(0, 20).forEach(r => { const b = document.createElement('button'); b.type = 'button'; b.className = 'choice'; b.textContent = r.address + (r.lotplan ? '  (' + r.lotplan + ')' : ''); b.onclick = () => addExtra(r); $('choices2').appendChild(b); });
  }
  function newSite(rec) {
    const open = () => { state.extra = []; renderExtra(); $('extraBox').hidden = false; run(rec); };
    if (!state.model && window.__startMap && window.__startMap.on()) { setStatus('Finding ' + (rec.address || rec.lotplan || 'the site') + '…'); window.__startMap.fly(rec).then(() => { state.holdCam = window.__startMap.cam(); open(); }, open); return; }   // the start map flies in to it first
    open();
  }
  window.__startSite = rec => newSite(rec);
  async function go() {
    if (state.busy) return;
    const text = $('addr').value.trim();
    if (!text) { setStatus('Type an address first.', 'err'); return; }
    $('choices').innerHTML = '';
    if (state.picked && text === state.pickedLabel) { newSite(state.picked); return; }
    setBusy(true); setStatus('Searching Queensland addresses…');
    let recs, fuzzy;
    try { ({ recs, fuzzy } = await SP.findAddresses(text)); } catch (e) { setStatus(e.message, 'err'); setBusy(false); return; }
    setBusy(false);
    if (!recs.length) { setStatus('No matching address found. Check the spelling, or try the street name without the suburb.', 'err'); return; }
    if (recs.length === 1 && !fuzzy) { newSite(recs[0]); return; }
    setStatus(fuzzy ? 'No exact match – closest addresses (pick the right one):' : 'Several addresses match – pick one:');
    const box = $('choices');
    recs.slice(0, 20).forEach(r => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'choice';
      b.textContent = r.address + (r.lotplan ? '  (' + r.lotplan + ')' : '');
      b.onclick = () => { box.innerHTML = ''; newSite(r); };
      box.appendChild(b);
    });
  }

  // ---- georeferenced aerial: ZIP (stored) of JPG + world file + .prj, for IMAGEATTACH in CAD / GIS
  const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zipStore(files) {
    const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
    for (const f of files) {
      const nm = enc.encode(f.name), crc = crc32(f.data), n = f.data.length;
      const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true); lh.setUint32(14, crc, true); lh.setUint32(18, n, true); lh.setUint32(22, n, true); lh.setUint16(26, nm.length, true);
      parts.push(new Uint8Array(lh.buffer), nm, f.data);
      const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true); ch.setUint32(16, crc, true); ch.setUint32(20, n, true); ch.setUint32(24, n, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
      cd.push(new Uint8Array(ch.buffer), nm); off += 30 + nm.length + n;
    }
    const cdLen = cd.reduce((a, u) => a + u.length, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdLen, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...cd, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }
  async function aerialFiles(LT) {   // LT: an overlay's transform, for the aerial in that overlay's own coordinates (a rotated world file, no .prj)
    const m = state.model; if (!m || !state.imageHref) throw new Error('Load the aerial first (tick “Aerial photo”), then try again.');
    const bytes = new Uint8Array(await (await fetch(state.imageHref)).arrayBuffer());
    const bm = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' })), wpx = bm.width, hpx = bm.height; if (bm.close) bm.close();
    const b = m.imgBBox, th = m.plan.theta, c = Math.cos(th), s = Math.sin(th);
    // the slider shifts the aerial along the page axes; express that shift in ground metres (page x right, y up)
    const a0 = +$('aerx').value || 0, a1 = +$('aery').value || 0, gx = c * a0 - s * a1, gy = s * a0 + c * a1;
    const A = (b[2] - b[0]) / wpx, E = -(b[3] - b[1]) / hpx;
    const wld = [A, 0, 0, E, b[0] + A / 2 + gx, b[3] + E / 2 + gy].map(v => v.toFixed(6)).join('\r\n') + '\r\n';
    const zone = (m.subject.wkid || 7856) - 7800;
    const prj = 'PROJCS["GDA2020 / MGA zone ' + zone + '",GEOGCS["GDA2020",DATUM["GDA2020",SPHEROID["GRS_1980",6378137,298.257222101]],PRIMEM["Greenwich",0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",' + (6 * zone - 183) + '],PARAMETER["scale_factor",0.9996],PARAMETER["false_easting",500000],PARAMETER["false_northing",10000000],UNIT["Metre",1]]';
    const base = fileBase() + '_aerial', enc = new TextEncoder();
    const readme = 'Georeferenced aerial for ' + base + '\r\nCRS: GDA2020 / MGA zone ' + zone + ' (EPSG:' + (m.subject.wkid || 7856) + '), units metres, north up.\r\nPixel size: ' + A.toFixed(4) + ' m. The image is the full-colour aerial with no opacity applied.\r\n'
      + 'The DWG (or DXF) in this ZIP already has the aerial attached as an image on layer E_AERIAL, in place under the linework: keep ' + base + '.jpg in the same folder as the DXF and it opens with it (AutoCAD, BricsCAD, Civil 3D). To attach it again by hand: IMAGEATTACH ' + base + '.jpg at the lower-left corner given in the .jgw, or use MAPIINSERT / QGIS, which read the world file. Set the image fade in its properties.\r\n'
      + 'Copyright: Aerial imagery © State of Queensland (Dept of Resources), CC BY.\r\n';
    if (LT) {   // the same picture in the overlay's coordinates: the world file carries the rotation and scale
      const C0 = b[0] + A / 2 + gx, F0 = b[3] + E / 2 + gy, cr = Math.cos(LT.r) / LT.s, sr = Math.sin(LT.r) / LT.s, o0 = SP.ovToLocal(LT, C0, F0);
      const w2 = [cr * A, -sr * A, sr * E, cr * E, o0[0], o0[1]].map(v => v.toFixed(8)).join('\r\n') + '\r\n';
      const rd2 = 'Aerial for ' + base + ' in the local coordinates of the overlay used for the DXF (its own datum, from fitting it to the site). The .jgw world file includes the rotation and scale, so use software that reads rotated world files (e.g. Civil 3D / Map 3D MAPIINSERT, QGIS). Plain AutoCAD IMAGEATTACH ignores world files.\r\nCopyright: Aerial imagery © State of Queensland (Dept of Resources), CC BY.\r\n';
      return [{ name: base + '.jpg', data: bytes }, { name: base + '.jgw', data: enc.encode(w2) }, { name: 'README_aerial.txt', data: enc.encode(rd2) }];
    }
    const out = [{ name: base + '.jpg', data: bytes }, { name: base + '.jgw', data: enc.encode(wld) }, { name: base + '.prj', data: enc.encode(prj) }, { name: 'README_aerial.txt', data: enc.encode(readme) }];
    out.meta = { name: base + '.jpg', w: wpx, h: hpx, x0: b[0] + gx, y0: b[1] + gy, A, Ah: -E };   // for the image attached in the DXF itself: its lower-left corner and pixel size in MGA metres
    return out;
  }

  function fileBase() {
    const a = ($('t_addr').value || state.rec && state.rec.address || 'site-plan').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
    return 'SitePlan_' + a;
  }
  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  async function rasterise(dpi, mm, oo) {   // mm / oo: another model and options (the infrastructure maps ZIP); by default the plan on screen
    const m = mm || state.model; const w = Math.round(SP.PG.W / 25.4 * dpi), h = Math.round(SP.PG.H / 25.4 * dpi);
    if (!mm) m.imageHref = state.imageHref;
    const svg = SP.buildSVG(m, oo || drawOpts(), { w, h });
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Could not draw the plan to an image.')); img.src = url; });
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(url);
    return cv;
  }
  async function rasterSvg(svg0, dpi) {   // a sheet already drawn (a section sheet) to a canvas
    const w = Math.round(SP.PG.W / 25.4 * dpi), h = Math.round(SP.PG.H / 25.4 * dpi), svg = svg0.replace('width="841mm" height="594mm"', 'width="' + w + '" height="' + h + '"');
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })), img = new Image();
    try { await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Could not draw the section to an image.')); img.src = url; });
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h); return cv; } finally { URL.revokeObjectURL(url); }
  }
  function pdfFromJpeg(jpeg, wpx, hpx) {
    const enc = new TextEncoder(); const chunks = []; const offs = []; let pos = 0;
    const push = x => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); pos += b.length; };
    const W = +(SP.PG.W * 72 / 25.4).toFixed(2), H = +(SP.PG.H * 72 / 25.4).toFixed(2);
    push('%PDF-1.4\n');
    const obj = (n, body) => { offs[n] = pos; push(n + ' 0 obj\n'); push(body); push('\nendobj\n'); };
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
    offs[4] = pos; push('4 0 obj\n'); push(`<< /Type /XObject /Subtype /Image /Width ${wpx} /Height ${hpx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`); push(jpeg); push('\nendstream\nendobj\n');
    const content = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    const xref = pos; let x = 'xref\n0 6\n0000000000 65535 f \n';
    for (let i = 1; i <= 5; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    push(x); push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(chunks, { type: 'application/pdf' });
  }

  function updNudge() {
    const f = v => (v > 0 ? '+' : '') + (+v).toFixed(1) + ' m';
    $('bxVal').textContent = f($('bx').value); $('byVal').textContent = f($('by').value);
    $('bscVal').textContent = (+$('bsc').value).toFixed(1) + '%'; $('brotVal').textContent = (+$('brot').value > 0 ? '+' : '') + (+$('brot').value).toFixed(1) + '°';
    const g = v => (v > 0 ? '+' : '') + (+v).toFixed(1) + ' mm';
    $('panxVal').textContent = g($('panx').value); $('panyVal').textContent = g($('pany').value);
    const h = v => (v > 0 ? '+' : '') + (+v).toFixed(1) + ' m';
    $('aerxVal').textContent = (+$('aerx').value || +$('aery').value) ? 'Moved ' + h($('aerx').value) + ' across, ' + h($('aery').value) + ' up' : '';
    $('aeryVal').textContent = '';
  }

  // ---- colour pickers: every colour control opens the AutoCAD index colour palette (standard colours 1-9, the 10-249 grid, greys 250-255)
  function setupAciPicker() {
    const pop = document.createElement('div'); pop.id = 'aciPop'; pop.hidden = true; document.body.appendChild(pop); let cur = null;
    const hexOf = n => SP.aciTrue(n), sw = (n, big) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'aciSw' + (big ? ' big' : '') + (n === 7 ? ' a7' : ''); b.style.background = n === 7 ? 'linear-gradient(135deg,#fff 50%,#000 50%)' : hexOf(n); b.dataset.n = n; b.title = 'Index colour ' + n + ' (' + hexOf(n).toUpperCase() + ')'; return b; };
    const close = () => { pop.hidden = true; cur = null; document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', esc, true); };
    const outside = e => { if (!pop.contains(e.target) && !(cur && cur.anchor.contains(e.target))) close(); }, esc = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    // anchor: the swatch button; sel: the ACI number now in use (or null); extra: [[label, value]] (e.g. Same as line); pick: called with an ACI number or an extra value
    function open(anchor, sel, extra, pick) {
      if (cur && cur.anchor === anchor) { close(); return; }
      pop.innerHTML = ''; cur = { anchor, pick };
      const hd = document.createElement('div'); hd.className = 'aciHd'; hd.textContent = 'Index Color'; pop.appendChild(hd);
      const grid = document.createElement('div'); grid.className = 'aciGrid';
      for (const half of [[0, 2, 4, 6, 8], [1, 3, 5, 7, 9]]) for (const v of half) for (let hcol = 0; hcol < 24; hcol++) grid.appendChild(sw(10 + hcol * 10 + v));
      pop.appendChild(grid);
      const row = (ns, cls) => { const r = document.createElement('div'); r.className = 'aciRow ' + cls; for (const n of ns) r.appendChild(sw(n, true)); pop.appendChild(r); };
      row([1, 2, 3, 4, 5, 6, 7, 8, 9], 'std'); row([250, 251, 252, 253, 254, 255], 'grey');
      const ft = document.createElement('div'); ft.className = 'aciFt'; const info = document.createElement('span'); info.className = 'aciInfo'; info.textContent = sel ? 'Index colour: ' + sel : ''; ft.appendChild(info);
      for (const [lab, val] of extra || []) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.textContent = lab; b.onclick = () => { close(); pick(val); }; ft.appendChild(b); }
      pop.appendChild(ft);
      for (const b of pop.querySelectorAll('.aciSw')) { if (+b.dataset.n === sel) b.classList.add('on'); b.onmouseenter = () => { info.textContent = 'Index colour: ' + b.dataset.n + '   ' + hexOf(+b.dataset.n).toUpperCase(); }; b.onclick = () => { const n = +b.dataset.n; close(); pick(n); }; }
      pop.hidden = false; const r = anchor.getBoundingClientRect(), W = pop.offsetWidth, H = pop.offsetHeight;
      pop.style.left = Math.max(6, Math.min(r.left, innerWidth - W - 6)) + 'px'; pop.style.top = (r.bottom + H + 6 < innerHeight ? r.bottom + 4 : Math.max(6, r.top - H - 4)) + 'px';
      setTimeout(() => { document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', esc, true); }, 0);
    }
    window.__aciOpen = open;   // (the catchment properties use the same picker)
    const aciOfHex = h => { h = String(h || '').toLowerCase(); for (let n = 1; n <= 255; n++) if (hexOf(n) === h) return n; return null; };
    const swatches = [], pairs = [];
    const mkBtn = (ctrl, label) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'aciBtn'; b.innerHTML = '<i></i><span></span>'; b.title = ctrl.title || label || 'Colour'; ctrl.insertAdjacentElement('afterend', b); ctrl.classList.add('aciHidden'); pairs.push([ctrl, b]); return b; };
    // drawing colours: selects of colour names (dCol, and dFc with "Same as line"): an index colour is stored as aciN
    for (const id of ['dCol', 'dFc']) {
      const el = $(id); if (!el) continue; for (let n = 1; n <= 255; n++) { const o = document.createElement('option'); o.value = 'aci' + n; o.textContent = 'Index colour ' + n; el.appendChild(o); }
      const b = mkBtn(el), same = id === 'dFc';
      b.onclick = () => { if (el.disabled) return; const v = el.value, m = /^aci(\d+)$/.exec(v); open(b, m ? +m[1] : SP.MARK_ACI[v] || null, same ? [['Same as line', '']] : [], val => { el.value = typeof val === 'number' ? 'aci' + val : val; el.dispatchEvent(new Event('change', { bubbles: true })); }); };
      swatches.push(() => { const v = el.value, hex = v ? SP.MARK_COL[v] : null, i = b.querySelector('i'), sp = b.querySelector('span'), tx = v ? SP.colName(v) : 'Same as line'; if (i.dataset.c !== v) { i.dataset.c = v; i.style.background = hex || 'repeating-linear-gradient(45deg,#fff 0 3px,#ccc 3px 6px)'; } if (sp.textContent !== tx) sp.textContent = tx; if (b.disabled !== el.disabled) b.disabled = el.disabled; });
    }
    // colours kept as #rrggbb (callouts, text boxes, overlays): the palette sets the hex of the index colour
    for (const el of document.querySelectorAll('input[type=color]')) {
      const b = mkBtn(el);
      b.onclick = () => { if (el.disabled) return; open(b, aciOfHex(el.value), [], n => { el.value = hexOf(n); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }); };
      swatches.push(() => { const n = aciOfHex(el.value), i = b.querySelector('i'), sp = b.querySelector('span'), tx = n ? String(n) : el.value.toUpperCase(); if (i.dataset.c !== el.value) { i.dataset.c = el.value; i.style.background = el.value; } if (sp.textContent !== tx) sp.textContent = tx; if (b.disabled !== el.disabled) b.disabled = el.disabled; });   // (only what changed: this runs a few times a second)
    }
    const syncAll = () => { for (const f of swatches) f(); for (const [c, b] of pairs) if (c.nextElementSibling !== b) c.insertAdjacentElement('afterend', b); }; syncAll(); setInterval(syncAll, 300);   // (a control moved by the workspace takes its button with it)
  }
  // the user manual in a window of its own (so it can sit beside the plan while you work): bright, every section open, a contents list and a search box
  let manWin = null;
  function openManual() {
    try { if (manWin && !manWin.closed) { manWin.focus(); return true; } } catch (e) { manWin = null; }
    const w = window.open('', 'GroundworkManual', 'width=900,height=980,resizable=yes,scrollbars=yes'); if (!w) return false; manWin = w;
    const box = $('manualBox').cloneNode(true); for (const b of box.querySelectorAll('.manBtns')) b.remove();
    const secs = [...box.querySelectorAll(':scope > details')]; secs.forEach((d, i) => { d.setAttribute('open', ''); d.id = 'sec' + (i + 1); });
    const toc = secs.map(d => '<a href="#' + d.id + '">' + (d.querySelector('summary') ? d.querySelector('summary').textContent : '').replace(/^\s*\d+\.\s*/, '') + '</a>').join('');
    const css = `*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:120px}body{margin:0;background:#fff;color:#1d1d1f;font:14.5px/1.6 -apple-system,"Segoe UI",Helvetica,Arial,sans-serif}
      header{position:sticky;top:0;z-index:2;background:#fff;border-bottom:1px solid #e6e6e6;padding:14px 28px 10px}
      .brand{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.brand h1{margin:0;font-size:21px;letter-spacing:.06em;font-weight:800}.brand h1 span{color:#a4532c}.brand .sub{color:#6e6e73;font-size:13px}
      .tools{margin-left:auto;display:flex;gap:8px;align-items:center}input[type=search]{width:220px;padding:7px 10px;border:1px solid #d2d2d7;border-radius:8px;font:inherit;font-size:13.5px}input[type=search]:focus{outline:2px solid #a4532c33;border-color:#a4532c}
      button{font:inherit;font-size:13px;padding:6px 12px;border:1px solid #d2d2d7;background:#fff;border-radius:8px;cursor:pointer}button:hover{border-color:#a4532c;color:#a4532c}
      nav{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}nav a{font-size:12.5px;color:#1d1d1f;text-decoration:none;padding:3px 10px;border-radius:999px;background:#f2f2f4}nav a:hover{background:#f7e9e2;color:#a4532c}
      main{max-width:860px;margin:0 auto;padding:18px 28px 60px}.manIntro{font-size:15px;color:#3a3a3c;background:#faf6f3;border-left:4px solid #a4532c;padding:12px 16px;border-radius:6px}
      details{border:1px solid #ececec;border-radius:10px;margin:14px 0;padding:0 18px;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.04)}summary{cursor:pointer;list-style:none;font-weight:700;font-size:16.5px;padding:12px 0;color:#a4532c}summary::-webkit-details-marker{display:none}summary::before{content:"▸";display:inline-block;width:18px;color:#c9c9cc;transition:transform .15s}details[open] summary::before{transform:rotate(90deg)}
      ul{margin:0 0 14px 4px;padding-left:18px}li{margin:0 0 8px}li::marker{color:#a4532c}b{color:#111}i{color:#3a3a3c}kbd{display:inline-block;min-width:20px;padding:1px 6px;border:1px solid #c7c7cc;border-bottom-width:2px;border-radius:5px;background:#f8f8f8;font:600 12px/1.4 Helvetica,Arial,sans-serif;text-align:center}
      mark{background:#ffe7a3;padding:0 1px}.hide{display:none!important}.none{color:#6e6e73;padding:20px 0}footer{color:#8e8e93;font-size:12px;text-align:center;padding:20px}
      @media print{header{position:static}nav,.tools{display:none}details{box-shadow:none;break-inside:avoid-page}}`;
    w.document.open();
    w.document.write('<!DOCTYPE html><html lang="en-AU"><head><meta charset="utf-8"><title>' + APPN + ' – User manual</title><style>' + css + '</style></head><body><header><div class="brand"><h1>GROUND<span>WORK</span></h1><span class="sub">User manual</span><div class="tools"><input type="search" id="q" placeholder="Search the manual…"><button id="ex" type="button">Collapse all</button><button id="pr" type="button">Print</button></div></div><nav>' + toc + '</nav></header><main>' + box.innerHTML + '<div class="none hide" id="nores">Nothing in the manual matches that.</div></main><footer>Groundwork v1.0 · Developed by James Blyth using Claude.</footer></body></html>');
    w.document.close();
    const d = w.document, q = d.getElementById('q'), all = [...d.querySelectorAll('main details')], items = [...d.querySelectorAll('main li, main .manIntro')];
    for (const el of items) el.dataset.t = el.innerHTML;
    q.addEventListener('input', () => {
      const t = q.value.trim().toLowerCase(), esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); let any = false;
      for (const el of items) { el.innerHTML = el.dataset.t; const hit = !t || el.textContent.toLowerCase().includes(t); el.classList.toggle('hide', !hit); if (hit && t) el.innerHTML = el.innerHTML.replace(new RegExp('(?![^<]*>)(' + esc + ')', 'gi'), '<mark>$1</mark>'); }
      for (const s2 of all) { const vis = !t || [...s2.querySelectorAll('li')].some(li => !li.classList.contains('hide')) || s2.querySelector('summary').textContent.toLowerCase().includes(t); s2.classList.toggle('hide', !vis); if (t && vis) s2.open = true; if (vis) any = true; }
      d.getElementById('nores').classList.toggle('hide', any || !t);
    });
    d.getElementById('ex').onclick = () => { const open = all.some(x => x.open); for (const x of all) x.open = !open; d.getElementById('ex').textContent = open ? 'Expand all' : 'Collapse all'; };
    d.getElementById('pr').onclick = () => { for (const x of all) x.open = true; w.print(); };
    try { w.focus(); } catch (e) { /* ignore */ }
    return true;
  }
  window.__openManual = openManual;
