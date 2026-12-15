// ==============================================================================================================
// app/07-sheets-and-catchment-properties.js – The Sheets list (previews, tabs, right-click menus), drawing a sheet (renderSheet), and the catchment properties table.
// ==============================================================================================================
  // ---- sheet previews in the Sheets list: a small picture of each sheet as it was last drawn (taken from the plan on screen a moment after it is drawn;
  // the aerial photo goes in as a small copy, everything else as drawn; handles and tool overlays are left out)
  const thumbs = {}; let thumbT = null, aerSmall = { src: null, data: null };
  const smallImg = async src => { if (aerSmall.src === src) return aerSmall.data; const im = new Image(); im.src = src; await im.decode(); const k = Math.min(1, 700 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); aerSmall = { src, data: c.toDataURL('image/jpeg', 0.75) }; return aerSmall.data; };
  let thumbVer = 0;
  async function grabThumb() {   // the sheet on screen; then (while the Sheets list is open) any other sheet with no preview or an old one, drawn off screen
    const svg = $('plan') && $('plan').querySelector('svg'), k = state.ms && state.sheet === 0 ? 'MS' : state.sheet === 0 ? 'L' + (state.lay || 0) : state.sheet; if (!svg || !state.model || state.model.locality) return;
    if (state.ms && !(state.model.plan && state.model.plan.ms)) return;
    await thumbOf(svg, k, thumbVer); if (state.ms) return;   // (in model space the sheets keep the previews they have: each is drawn from its own plan)
    const list = $('sheetList'); if (!list || !list.offsetParent) return;
    for (let j = 0; j <= state.details.length + secPages() + drnPages(); j++) {
      const tk = j === 0 ? 'L' + (state.lay || 0) : j; if (j === state.sheet || (thumbs[tk] && thumbs[tk].ver === thumbVer)) continue;
      const m = state.model, vp0 = SP.pgVp(); let str = '';
      try { const sx = secOf(j), lx = drnLsOf(j); str = sx ? (secSheet(j) || {}).svg || '' : lx ? (drnSheet(j) || {}).svg || '' : j ? SP.buildSVG(SP.detailModel(m, state.details[j - 1], j, state.details.length), SP.detailOpts(drawOpts())) : SP.buildSVG(m, drawOpts()); } catch (e) { continue; } finally { SP.pgVp(vp0); }
      const host = document.createElement('div'); host.innerHTML = str; const el = host.querySelector('svg'); if (el) await thumbOf(el, tk, thumbVer);
      await new Promise(r => setTimeout(r, 40)); if (state.busy) return;
    }
  }
  async function thumbOf(svg, k, ver) {
    const cl = svg.cloneNode(true); for (const el of cl.querySelectorAll('#drawov, .vh, .rh, .catlh, .pbh, .cnr, .cnh, .shph, .cbh, .pbx > rect.pbm')) el.remove();
    for (const im of [...cl.querySelectorAll('image')]) { const h = im.getAttribute('href') || im.getAttribute('xlink:href') || ''; if (/^data:/.test(h)) continue; if (/^blob:/.test(h) && im.id === 'aerial') { try { const d = await smallImg(h); im.setAttribute('href', d); im.removeAttribute('xlink:href'); } catch (e) { im.remove(); } } else im.remove(); }
    const vb = svg.viewBox.baseVal, W = 300, H = Math.round(W * vb.height / vb.width); cl.setAttribute('width', W * 2); cl.setAttribute('height', H * 2); cl.removeAttribute('style'); cl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(cl)], { type: 'image/svg+xml' }));
    try { const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      thumbs[k] = { data: c.toDataURL('image/jpeg', 0.82), ver }; paintThumbs(); } catch (e) { /* no preview */ } finally { URL.revokeObjectURL(url); }
  }
  window.__sheetThumbs = () => thumbSoon();
  const thumbSoon = () => { clearTimeout(thumbT); thumbT = setTimeout(() => { if (!state.busy) grabThumb(); else thumbSoon(); }, 900); };
  function paintThumbs() { for (const row of document.querySelectorAll('#sheetList .sheetRow')) { const k = row.dataset.k, t = thumbs[k], im = row.querySelector('.sheetThumb'); if (!im) continue; if (t) { im.src = t.data; im.classList.remove('none'); } else { im.removeAttribute('src'); im.classList.add('none'); } } }
  // cross sections: each one is a sheet after the detail plans (layout, detail plans, then sections)
  // section sheets: after the detail plans, up to four sections to a sheet (sections 1-4 on the first, 5-8 on the next …)
  const secPages = () => Math.ceil((state.sections || []).length / SP.SEC_PER_SHEET);
  const secPageOf = idx => state.details.length + 1 + Math.floor(idx / SP.SEC_PER_SHEET);   // the sheet a section is on
  const secOf = k => { const nd = state.details.length, L = state.sections || [], p = k - nd - 1; if (!(k > nd) || p >= secPages()) return null; const r = L.slice(p * SP.SEC_PER_SHEET, (p + 1) * SP.SEC_PER_SHEET); return r.length ? r : null; };
  window.__secOf = secOf; window.__secPageOf = secPageOf;
  // drainage long section sheets: after the section sheets, one reach on each (from the top of a line to the outlet)
  // the long section sheets: the lines packed side by side while they fit; each sheet is a list of entries of state.drnLs (kept for a moment, as working the lines out takes a while)
  let lsPackC = { key: null, packs: [] };
  const drnPacks = () => { const L = state.drnLs || []; if (!L.length || !window.__drnLsRun) return []; const key = ((state.drn && state.drn.pipes) || []).map(q => q.id + ':' + q.us + '>' + q.ds).join(',') + '|' + ((state.drn && state.drn.pits) || []).map(q => q.id + ':' + q.line).join(',') + '|' + L.map(x => x.from).join(',') + '|' + (state.planType || '') + (state.tbStyle || '');
    if (lsPackC.key === key && lsPackC.L === L) return lsPackC.packs; const runs = L.map(x => window.__drnLsRun(x.from)), ok = L.map((x, i) => runs[i] ? i : -1).filter(i => i >= 0);
    const packs = SP.drnLsPack(ok.map(i => runs[i].pipes.length), state.model, drawOpts()).map(pk => pk.map(j => L[ok[j]])); lsPackC = { key, packs, L }; return packs; };
  const drnPages = () => drnPacks().length;
  const drnLsOf = k => { const i = k - state.details.length - secPages() - 1; const P = i >= 0 ? drnPacks() : []; return i >= 0 && i < P.length ? P[i] : null; };
  const fixedSheet = k => !!(secOf(k) || drnLsOf(k));   // a sheet drawn from the plan (sections, long sections): it does not pan or zoom like a plan
  window.__drnLsOf = drnLsOf; window.__fixedSheet = fixedSheet; window.__drnLsK = i => state.details.length + secPages() + 1 + i; window.__drnPages = () => drnPages();
  const sheetDwg = k => SP.dwgNo($('t_dwg').value, k === 0 ? state.lay || 0 : k + (state.layouts || [0]).length - 1);   // layout sheets first (SK001 …), then the detail plans, then the section sheets
  const layDwg = j => SP.dwgNo($('t_dwg').value, j);
  window.__sheetDwg = sheetDwg;
  function secSheet(k, oo) {
    const m = state.model, list = secOf(k); if (!m || m.locality || !list) return null; const o = oo || drawOpts(), SL = o.surfaces || (window.__surfOpts && window.__surfOpts()) || [];
    if (SL && SL.length) SP.applySurfaces(m, SL);
    const pads = state.shapes.filter(x => x.pad && x.pts && x.pts.length >= 3).map(SP.padGeom), walls = state.shapes.filter(x => x.wall && x.pts && x.pts.length >= 2), zeF = (x, y) => SP.surfLevel(m, SL, x, y);
    const secs = [], profs = []; for (const sec of list) { const G = SP.secPath(sec), prof = SP.sectionProfile(m, SL, desEff() ? desEff().grid : null, G); if (!prof.pts.some(p => p[1] != null)) continue;
      if (pads.length) { prof.must = []; for (const pd of pads) for (const x of SP.pathCross(G, pd.pts, true)) prof.must.push(x.c);   // the pad edges: the tops of the batters (or of the walls)
        prof.walls = []; for (const w of walls) for (const x of SP.pathCross(G, w.pts, false)) { const h = SP.wallHeightAt(pads, (window.__zBase && window.__zBase()) || zeF, x.p[0], x.p[1]); if (h) prof.walls.push({ c: x.c, zt: h.zp, zb: h.ze }); } }
      { const D = state.drn; if (D && D.pipes && D.pipes.length) { prof.pipes = []; const pitAt = id => D.pits.find(x => x.id === id);   // the stormwater pipes it crosses: where, the invert there, the size and material
          for (const q of D.pipes) { const a = pitAt(q.us), b = pitAt(q.ds); if (!a || !b || q.usIL == null || q.dsIL == null) continue; const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
            for (const x of SP.pathCross(G, [[a.x, a.y], [b.x, b.y]], false)) { const t = Math.hypot(x.p[0] - a.x, x.p[1] - a.y) / L, il = q.usIL + (q.dsIL - q.usIL) * t;
              let sa = 1; { let acc = 0; for (let i = 1; i < G.length; i++) { const l = Math.hypot(G[i][0] - G[i - 1][0], G[i][1] - G[i - 1][1]); if (acc + l >= x.c - 1e-6) { const ux = (G[i][0] - G[i - 1][0]) / (l || 1), uy = (G[i][1] - G[i - 1][1]) / (l || 1), vx = (b.x - a.x) / L, vy = (b.y - a.y) / L; sa = Math.max(0.2, Math.abs(ux * vy - uy * vx)); break; } acc += l; } }
              prof.pipes.push({ c: x.c, il: +il.toFixed(3), dia: q.dia || 375, mat: q.mat || 'RCP', skew: sa, name: (a.nameSet || (a.num + '/' + a.line)) + '–' + (b.nameSet || (b.num + '/' + b.line)) }); } } } }
      { const PV = pavesOf(); if (PV.length) { prof.paves = []; for (const v of PV) { const xs = SP.pathCross(G, v.pts, true).map(x => x.c); if (SP.inPoly(v.pts, G[0][0], G[0][1])) xs.unshift(0); if (SP.inPoly(v.pts, G[G.length - 1][0], G[G.length - 1][1])) xs.push(prof.L); xs.sort((a, b) => a - b);
          for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k + 1] - xs[k] > 0.05) prof.paves.push({ c0: +xs[k].toFixed(3), c1: +xs[k + 1].toFixed(3), d: Math.max(0, +v.pd || 0.3), id: v.id }); } } }   // design pavements it crosses
      secs.push(sec); profs.push(prof); }
    if (!secs.length) return null;
    const notes = ['Levels are in metres AHD.', 'Existing surface from ' + (window.__surfDesc ? window.__surfDesc() : 'the surfaces in use') + '.'];
    if (desEff()) notes.push('Design surface from ' + desEff().name + '.'); if (pavesOf().length) notes.push('Hatched: design pavements, to their depth under the design surface; cut and fill are to their underside (the earthworks surface). Right-click a pavement to change its depth.'); notes.push('RL tags at the main changes of grade; grades in % (batters as 1:x).', 'BDY: lot boundary crossed by the section line (cadastre, not survey accurate).', 'Generated by Groundwork – check all levels before use.');
    const p = k - state.details.length, np = secPages();
    return SP.sectionSheetSvg(m, o, secs, profs, { notes, from: layDwg(secs[0].on || 0), froms: secs.map(x => layDwg(x.on || 0)), dwgno: sheetDwg(k), title: 'SECTIONS - SHEET ' + p + ' OF ' + np });
  }
  window.__secSheet = secSheet;
  // every long section on every sheet at one scale (H and V): what each line needs, over all the sheets (kept until the network, the surfaces or the sheets change)
  let lsScaleC = { key: null, sc: null };
  function lsScale(oo, m) {
    const P = drnPacks(); if (!P.length || !window.__drnLsRun) return null;
    const key = JSON.stringify([state.drn && state.drn.pits && state.drn.pits.map(p => [p.id, p.x, p.y, p.sl, p.slSet, p.line]), state.drn && state.drn.pipes && state.drn.pipes.map(q => [q.us, q.ds, q.usIL, q.dsIL, q.dia]), state.design ? state.design.grid.id || 'dg' : '-', state.padGrid ? 1 : 0, state.ifd ? 1 : 0, P.map(pk => pk.map(x => x.from)), state.planType || '', state.tbStyle || '', JSON.stringify((window.__surfOpts && window.__surfOpts() || []).map(x => [x.kind, x.id || x.name || '']))]);
    if (lsScaleC.key === key) return lsScaleC.sc;
    const o = oo || drawOpts(), meas = []; for (const pk of P) { const runs = pk.map(x => window.__drnLsRun(x.from)).filter(Boolean); if (!runs.length) continue; const r = SP.drnLsSheetSvg(m, o, runs, { measure: true }); if (r) meas.push(r); }
    const sc = SP.drnLsScale(meas); lsScaleC = { key, sc }; return sc;
  }
  function drnSheet(k, oo, ed) {   // ed: drawn on screen, where the line callouts can be dragged
    const L = drnLsOf(k), m = state.model; if (!L || !m || m.locality || !window.__drnLsRun) return null; const runs = L.map(x => { const r = window.__drnLsRun(x.from); if (r) { x.name = r.raw.pits[0].name + ' to ' + r.raw.pits[r.raw.pits.length - 1].name; r.lsId = x.id; r.co = x.co || null; } return r; }).filter(Boolean); if (!runs.length) return null;
    const notes = ['All levels are in metres AHD.', 'Existing surface from ' + (window.__surfDesc ? window.__surfDesc() : 'the surfaces in use') + '.'];
    if (desEff()) notes.push('Design surface from ' + desEff().name + '.');
    notes.push('Pipe sizes, grades and inverts from the Groundwork drainage network.', state.ifd ? 'Flows, velocities and the hydraulic grade line are for the design storm (QUDM; hydraulic grade line to QUDM 7.16).' : 'Capacity and full pipe velocity at the pipe grade; pipe flows and the hydraulic grade line appear once a design storm is set.',
      '* Bedding support type: rigid pipes HS2 to AS/NZS 3725, flexible pipes to AS/NZS 2566 – confirm with the pipe supplier.', 'Grate / lid class to be confirmed (class D in trafficable areas, class B elsewhere, to AS 3996).', 'Setout coordinates are to the centre of each structure, in the plan grid.', 'Generated by Groundwork – check all levels before use.');
    const idx = drnPacks().findIndex(pk => pk === L), np = drnPages(), sc = lsScale(oo, m);
    return SP.drnLsSheetSvg(m, oo || drawOpts(), runs, { scale: sc, edit: !!ed, notes, dwgno: sheetDwg(k), sheet: 'STORMWATER DRAINAGE LONG SECTIONS' + (np > 1 ? ' – SHEET ' + (idx + 1) + ' OF ' + np : '') });
  }
  window.__drnSheet = drnSheet;
  window.__renderSoon = () => renderSoon();
  const sheetFit = () => { const V = window.__wsView; if (V && V.fitView) requestAnimationFrame(() => V.fitView()); };   // a sheet opened from the Sheets panel (or its tab) starts zoomed to its extents
  // a long section of a drainage reach on a sheet of its own (right-click a pit or pipe): the same reach is not added twice
  // every line of every pipe network goes on the long section sheets by itself: as soon as a network has a pipe, and as lines (or new networks) are added.
  // A line is known by the pit at its top (as the long section finds it: up the same line as far as it goes). Lines whose sheet was deleted are kept off (state.drnLsOff)
  // until put back with Long section on a sheet. Entries that come to the same line (lines joined or renumbered) are kept once
  let lsAutoKey = null;
  function lsTops() {
    const n = state.drn || {}, P = n.pits || [], byId = new Map(P.map(p => [p.id, p])), into = new Map(), outOf = new Map();
    for (const q of n.pipes || []) { if (!byId.has(q.us) || !byId.has(q.ds)) continue; outOf.set(q.us, q); if (!into.has(q.ds)) into.set(q.ds, []); into.get(q.ds).push(q); }
    const topOf = id => { let p = byId.get(id); if (!p) return null; const seen = new Set([p.id]); for (let g = 0; g < 500; g++) { const inc = (into.get(p.id) || []).map(q => byId.get(q.us)).filter(x => x && !seen.has(x.id)); if (!inc.length) break; const same = inc.filter(x => x.line === p.line); if (!same.length) break; p = same[0]; seen.add(p.id); } return p; };
    const tops = P.filter(p => outOf.has(p.id) && topOf(p.id) === p).sort((a, b) => (+a.line || 1e9) - (+b.line || 1e9) || String(a.name || '').localeCompare(String(b.name || '')));
    const outlet = p => { const seen = new Set(); let x = p; while (x && outOf.has(x.id) && !seen.has(x.id)) { seen.add(x.id); x = byId.get(outOf.get(x.id).ds); } return x || p; };
    return { tops, topOf, outlet };
  }
  function drnLsAuto() {
    const n = state.drn, m = state.model; if (!m || m.locality || !n || !(n.pipes || []).length) return 0;
    const keyOf = () => (n.pipes || []).map(q => q.id + ':' + q.us + '>' + q.ds).join(',') + '|' + (n.pits || []).map(p => p.id + ':' + p.line).join(',') + '|' + (state.drnLs || []).map(x => x.id + ':' + x.from).join(',') + '|' + (state.drnLsOff || []).join(',');
    if (keyOf() === lsAutoKey) return 0;
    const T = lsTops(), off = new Set(state.drnLsOff || []), L = state.drnLs = state.drnLs || [], have = new Map();
    for (const x of L.slice()) { const t = T.topOf(x.from); if (!t) continue; if (have.has(t.id)) { L.splice(L.indexOf(x), 1); continue; } have.set(t.id, x); }   // the same line twice: once
    let added = 0; const stamp = Date.now().toString(36);
    for (const t of T.tops) { if (have.has(t.id) || off.has(t.id)) continue; const o2 = T.outlet(t); L.push({ id: 'ls' + stamp + '_' + (added++), from: t.id, name: (t.name || '') + ' to ' + (o2.name || ''), auto: true }); have.set(t.id, true); }
    if (added) { lsPackC.key = null; for (const t in thumbs) delete thumbs[t]; }
    lsAutoKey = keyOf(); return added;
  }
  function drnLsAdd(pitId) {
    if (!window.__drnLsRun) return; const run = window.__drnLsRun(pitId); if (!run) { setStatus('That pit has no pipe downstream of it, so there is no long section to draw.', 'warn'); return; }
    const top = run.raw.pits[0].id; state.drnLs = state.drnLs || []; if ((state.drnLsOff || []).includes(top)) state.drnLsOff = state.drnLsOff.filter(x => x !== top);
    let i = state.drnLs.findIndex(L => { const r = window.__drnLsRun(L.from); return r && r.raw.pits[0].id === top; }), fresh = false;
    if (i < 0) { if (window.__undoPush) window.__undoPush(); state.drnLs.push({ id: 'ls' + Date.now().toString(36) + 'm', from: top, name: run.raw.pits[0].name + ' to ' + run.raw.pits[run.raw.pits.length - 1].name }); i = state.drnLs.length - 1; fresh = true; }
    lsPackC.key = null; const pi = Math.max(0, drnPacks().findIndex(pk => pk.includes(state.drnLs[i]))), k = state.details.length + secPages() + 1 + pi; state._freshSheet = k; setTimeout(() => { if (state._freshSheet === k) { state._freshSheet = null; const r = document.querySelector('#sheetList .sheetRow.fresh'); if (r) r.classList.remove('fresh'); } }, 4000);
    for (const t in thumbs) if (+t >= k) delete thumbs[t]; render(); if (window.__wsOpenPane) window.__wsOpenPane('sheets');
    setStatus((fresh ? 'Long section of ' : 'The long section of ') + state.drnLs[i].name + (fresh ? ' added to the long section sheets, on ' : ' is already on ') + sheetDwg(k) + ' (in Sheets, or the tabs along the bottom). It follows the network as you change it.', 'ok');
  }
  window.__drnLsAdd = drnLsAdd;
  function sheetDelete(k) {
    const sx = secOf(k), lx = drnLsOf(k), nd = state.details.length; if (k <= 0) return; if (window.__undoPush) window.__undoPush();
    if (sx) state.sections = state.sections.filter(x => !sx.includes(x)); else if (lx) { const T = lsTops(); state.drnLsOff = [...new Set((state.drnLsOff || []).concat(lx.map(x => { const t = T.topOf(x.from); return t ? t.id : x.from; })))]; state.drnLs = state.drnLs.filter(x => !lx.includes(x)); lsPackC.key = null; } else state.details.splice(k - 1, 1);
    if (state.sheet === k) state.sheet = 0; else if (state.sheet > k) state.sheet--;
    for (const t in thumbs) delete thumbs[t]; render(); setStatus(lx ? 'Long section sheet deleted (' + lx.map(x => x.name).join(', ') + '; the network is unchanged). Ctrl + Z brings it back.' : (sx ? (sx.length > 1 ? 'Sections ' + sx.map(x => x.name).join(', ') + ' and their lines' : 'Section ' + sx[0].name + ' and its line') + ' on the plan' : 'Detail plan ' + k + ' (and its rectangle on the layout)') + ' deleted. Ctrl + Z brings it back.', 'ok'); void nd;
  }
  window.__sheetDelete = sheetDelete;
  function renderSheets() {   // the sheets of the plan: the layout, then a detail plan for each rectangle drawn with the Detail plan tool
    const box = $('sheetList'); if (!box) return; const m = state.model; box.innerHTML = '';
    const add = (label, sub, k) => {
      const row = document.createElement('div'); row.className = 'sheetRow' + (state.sheet === k ? ' on' : '') + (state._freshSheet === k ? ' fresh' : '');
      row.dataset.k = k; const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sheetBtn'; b.innerHTML = '<img class="sheetThumb none" alt=""><b></b><span></span>'; b.querySelector('b').textContent = label; b.querySelector('span').textContent = sub;
      b.onclick = async () => { if (state.sheet === k && !state.ms) { sheetFit(); return; } if (state.busy) { viewWant({ sheet: k }, label); return; } if (state.ms) { if (!(await layGo(state.lay, true))) return; } state.sheet = k; state.selNote = null; if (window.__setTool) window.__setTool(null); render(); sheetFit(); }; row.appendChild(b);   // (from model space: the layout sheet's plan first, as the detail plans and sections are drawn from it)
      if (k > 0) { const x = document.createElement('button'); x.type = 'button'; x.className = 'btn sheetDel'; x.title = secOf(k) ? 'Delete this section sheet (its sections and their lines on the plan)' : drnLsOf(k) ? 'Delete this long section sheet (the network stays as it is)' : 'Delete this detail plan'; x.textContent = '×'; x.onclick = () => sheetDelete(k); row.appendChild(x); }
      row.addEventListener('contextmenu', e => { e.preventDefault(); if (!window.__cmShow) return; const sx = secOf(k); const items = [{ head: label }, { label: 'Open the sheet', fn: () => { state.sheet = k; state.selNote = null; if (window.__setTool) window.__setTool(null); render(); sheetFit(); } }];
        if (sx) for (const q of sx) items.push('-', { head: 'Section ' + q.name }, { label: 'Reverse its direction', fn: () => { if (window.__undoPush) window.__undoPush(); [q.a, q.b] = [q.b, q.a]; if (Array.isArray(q.pts)) q.pts.reverse(); render(); } }, { label: 'Band of levels under it' + (q.band ? '  ✓' : ''), fn: () => { if (window.__undoPush) window.__undoPush(); if (q.band) delete q.band; else q.band = true; render(); } }, { label: 'Delete section ' + q.name, fn: () => { if (window.__undoPush) window.__undoPush(); state.sections = state.sections.filter(x => x !== q); if (state.sheet > state.details.length + secPages()) state.sheet = Math.max(0, state.details.length + secPages()); render(); } });
        if (k > 0) items.push('-', { label: sx ? 'Delete this sheet (all its sections)' : drnLsOf(k) ? 'Delete this long section sheet' : 'Delete detail plan', fn: () => sheetDelete(k) });
        window.__cmShow(e.clientX, e.clientY, items); });
      box.appendChild(row);
    };
    if (!m || m.locality) { box.textContent = 'Detail plans and sections are for layout plans.'; return; }
    if (MS_ON) {   // model space first: the plan on its own, true north, with no sheet round it
      const row = document.createElement('div'); row.className = 'sheetRow msRow' + (state.ms ? ' on' : ''); row.dataset.k = 'MS';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sheetBtn'; b.innerHTML = '<img class="sheetThumb none" alt=""><b>Model space</b><span></span>';
      b.querySelector('span').textContent = 'True north · no title block' + (state.ms && m.plan && m.plan.ms ? ' · about 1:' + m.plan.D : '');
      b.onclick = async () => { if (state.ms) { sheetFit(); return; } await msGo(); sheetFit(); }; row.appendChild(b);
      row.addEventListener('contextmenu', e => { e.preventDefault(); if (!window.__cmShow) return; window.__cmShow(e.clientX, e.clientY, [{ head: 'Model space' }, { label: 'Open model space', fn: () => msGo().then(sheetFit) }, { label: 'Zoom to the site', fn: () => msHome() }, { label: 'New layout sheet…', fn: () => layAdd() }]); });
      box.appendChild(row);
    }
    // the layout sheets (SK001 …), each its own preset, layers and scale; then a button for another one
    state.layouts.forEach((L, j) => {
      const on = state.sheet === 0 && state.lay === j && !state.ms, D = on ? m.plan.D : L.cache && L.cache.model && L.cache.model.plan ? L.cache.model.plan.D : null;
      const row = document.createElement('div'); row.className = 'sheetRow' + (on ? ' on' : '') + (state._freshSheet === 'L' + j ? ' fresh' : ''); row.dataset.k = 'L' + j;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sheetBtn'; b.innerHTML = '<img class="sheetThumb none" alt=""><b></b><span></span>'; b.querySelector('b').textContent = layName(j); b.querySelector('span').textContent = layDwg(j) + (D ? ' · 1:' + D : '') + ' · layout';
      b.onclick = async () => { if (on) { if (state.sheet === 0) sheetFit(); return; } await layGo(j); sheetFit(); }; row.appendChild(b);
      if (state.layouts.length > 1) { const x = document.createElement('button'); x.type = 'button'; x.className = 'btn sheetDel'; x.title = 'Delete this layout sheet (your drawings stay on the other layout sheets)'; x.textContent = '×'; x.onclick = () => layDelete(j); row.appendChild(x); }
      row.addEventListener('contextmenu', e => { e.preventDefault(); if (!window.__cmShow) return;
        window.__cmShow(e.clientX, e.clientY, [{ head: layName(j) + ' – ' + layDwg(j) }, { label: 'Open the sheet', fn: () => layGo(j) },
          { label: 'Rename…', fn: () => window.__askText('Layout sheet name', [['Name (shown in Sheets; the title block uses the sheet title in Sheet layout)', layName(j)]], v => { const t = String(v[0] || '').trim(); state.layouts[j].name = t; renderSheets(); }) },
          { label: 'New layout sheet…', fn: () => layAdd() }, '-', { label: 'Move up', off: j === 0, fn: () => layMove(j, -1) }, { label: 'Move down', off: j === state.layouts.length - 1, fn: () => layMove(j, 1) },
          '-', { label: 'Delete this layout sheet', off: state.layouts.length < 2, fn: () => layDelete(j) }]); });
      box.appendChild(row); });
    { const nb = document.createElement('button'); nb.type = 'button'; nb.className = 'btn sm sheetNew'; nb.textContent = '+ New layout sheet'; nb.title = 'Add another layout sheet of this site – for example a concept services plan, a catchment plan and an external catchment plan – each with its own layers, scale and title'; nb.onclick = () => layAdd(); box.appendChild(nb); }
    state.details.forEach((d, i) => add('Detail plan ' + (i + 1) + ' of ' + state.details.length, sheetDwg(i + 1) + ' · 1:' + d.D + (d.vp ? ' · part sheet' : ' · full sheet'), i + 1));
    for (let p = 1, np = secPages(); p <= np; p++) { const k = state.details.length + p, L = secOf(k) || []; add('Sections – Sheet ' + p + ' of ' + np, sheetDwg(k) + ' · ' + (L.length > 1 ? 'sections ' + L[0].name + '–' + L[L.length - 1].name : 'section ' + (L[0] ? L[0].name : '')), k); }
    { const P = drnPacks(), np = P.length; P.forEach((L, i) => { const k = state.details.length + secPages() + 1 + i; add('Long sections – Sheet ' + (i + 1) + ' of ' + np, sheetDwg(k) + ' · ' + L.map(x => x.name).join(', '), k); }); }
    [...box.querySelectorAll('.sheetRow')].forEach(row => { const k = +row.dataset.k; if (!(k > 0) || k > state.details.length) return; const d = state.details[k - 1], sel = document.createElement('select'); sel.className = 'sheetSc'; sel.title = 'Scale of this detail plan (or turn on Move the layout and use the wheel on the detail sheet)';
      for (const sc of SP.DETAIL_SCALES) { const o = document.createElement('option'); o.value = sc; o.textContent = '1:' + sc; sel.appendChild(o); } sel.value = String(d.D);
      sel.onchange = () => { if (window.__undoPush) window.__undoPush(); state.details[k - 1] = SP.detailZoom(state.details[k - 1], +sel.value, null, null, state.planType, state.frame, state.sideTable); render(); };
      row.insertBefore(sel, row.querySelector('.sheetDel')); });
    thumbVer++; paintThumbs(); thumbSoon();
    if (state.sheet > 0 && secOf(state.sheet)) { const p = document.createElement('div'); p.className = 'hint'; p.textContent = 'On a section sheet, point at the drawing to read the chainage and levels, and click two points to measure between them (Esc clears). Right-click a sheet for more.'; box.appendChild(p); }
    else if (state.sheet > 0 && drnLsOf(state.sheet)) { const p = document.createElement('div'); p.className = 'hint'; p.textContent = 'Stormwater long sections: the lines sit side by side while they fit, and are drawn again from the network whenever the pits or pipes change. Right-click a pit or pipe → Long section on a sheet to add another line; × deletes this sheet (the network stays).'; box.appendChild(p); }
    else if (state.sheet > 0) { const p = document.createElement('div'); p.className = 'hint'; p.textContent = 'Turn on Move the layout to drag this detail around, and use the wheel to step through the standard scales. Its rectangle on the layout follows.'; box.appendChild(p); }
    if (!state.details.length && !(state.sections || []).length) { const p = document.createElement('div'); p.className = 'hint'; p.textContent = 'No other sheets yet: pick Detail plan in the drawing tools and drag a rectangle on the layout, or draw a Cross section line. Right-click a sheet to delete it.'; box.appendChild(p); }
    sheetTabs();
  }
  // sheet tabs along the bottom left of the drawing area (as in CAD): one tab per sheet – the layout sheets, the detail plans and the section sheets – and + for a new layout sheet.
  // A tab does what its row in Sheets does: click to open the sheet, right-click for the same menu.
  function sheetTabs() {
    const plan = $('plan'); if (!plan) return; let bar = $('sheetTabs'); const host = document.body.classList.contains('ws') ? plan.parentElement : null; if (!host) { if (bar) bar.remove(); return; }
    if (!bar) { bar = document.createElement('div'); bar.id = 'sheetTabs'; host.appendChild(bar); bar.addEventListener('wheel', e => { e.stopPropagation(); if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { bar.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
      for (const ev of ['pointerdown', 'mousedown', 'dblclick']) bar.addEventListener(ev, e => e.stopPropagation()); }
    const m = state.model, rows = [...document.querySelectorAll('#sheetList .sheetRow')]; bar.innerHTML = ''; bar.hidden = !m || m.locality || !rows.length;
    for (const row of rows) { const k = row.dataset.k, lab = (row.querySelector('.sheetBtn b') || {}).textContent || '', sub = (row.querySelector('.sheetBtn span') || {}).textContent || '';
      const t = document.createElement('button'); t.type = 'button'; t.className = 'sTab' + (row.classList.contains('on') ? ' on' : '') + (row.classList.contains('fresh') ? ' fresh' : ''); t.dataset.k = k;
      const short = k === 'MS' ? 'Model' : /^L\d+$/.test(k) ? lab : lab.replace(/^Detail plan (\d+) of \d+$/, 'Detail $1').replace(/^Sections – Sheet (\d+) of \d+$/, 'Sections $1').replace(/^Long sections – Sheet (\d+) of \d+$/, 'Long sections $1'); t.textContent = short; t.title = lab + (sub ? ' – ' + sub : '') + '. Right-click for more.';
      if (k === 'MS') { t.classList.add('ms'); t.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 .8 9.6 11 6 8.6 2.4 11Z"/></svg>Model'; t.title = 'Model space: the plan on its own, true north, with no sheet round it – move around it and check the data and overlays. The layout sheets are to the right.'; }
      t.onclick = () => { const b = row.querySelector('.sheetBtn'); if (b) b.click(); };
      if (/^L\d+$/.test(k)) {   // a layout sheet's tab can be dragged to another place among the layout sheets: the sheets and their drawing numbers take the new order
        t.draggable = true; t.title += ' Drag to reorder the layout sheets.';
        const side = e => { const r = t.getBoundingClientRect(); return e.clientX < r.left + r.width / 2 ? 'L' : 'R'; }, clear = () => { for (const x of bar.querySelectorAll('.dropL, .dropR, .dragging')) x.classList.remove('dropL', 'dropR', 'dragging'); };
        t.addEventListener('dragstart', e => { bar._drag = +k.slice(1); t.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', k); } catch (x) { /* some browsers */ } });
        t.addEventListener('dragover', e => { if (bar._drag == null) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; const s = side(e); t.classList.toggle('dropL', s === 'L'); t.classList.toggle('dropR', s === 'R'); });
        t.addEventListener('dragleave', () => t.classList.remove('dropL', 'dropR'));
        t.addEventListener('drop', e => { e.preventDefault(); const from = bar._drag, j = +k.slice(1); bar._drag = null; clear(); if (from == null) return; let to = side(e) === 'L' ? j : j + 1; if (from < to) to--; layMoveTo(from, to); });
        t.addEventListener('dragend', () => { bar._drag = null; clear(); });
      }
      t.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY })); });
      bar.appendChild(t); }
    const add = document.createElement('button'); add.type = 'button'; add.className = 'sTab sAdd'; add.textContent = '+'; add.title = 'New layout sheet'; add.onclick = () => layAdd(); bar.appendChild(add);
    { // a sheet just made (Generate plans, +, a copy): its tab glows, scrolled into view, with a tag above it so the eye goes to it
      const ft = bar.querySelector('.sTab.fresh:not(.ms)'); let tip = document.getElementById('freshTip');
      if (ft) { try { ft.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* old browser */ }
        if (!tip) { tip = document.createElement('div'); tip.id = 'freshTip'; host.appendChild(tip); }
        const n = bar.querySelectorAll('.sTab.fresh:not(.ms)').length; tip.textContent = (n > 1 ? n + ' new layout sheets' : 'New layout sheet') + ' ↓';
        const hr = host.getBoundingClientRect(), r = ft.getBoundingClientRect(); tip.style.left = Math.max(6, r.left - hr.left + r.width / 2) + 'px'; tip.style.top = (r.top - hr.top - 34) + 'px';
        tip.classList.remove('on'); void tip.offsetWidth; tip.classList.add('on'); }
      else if (tip) tip.classList.remove('on'); }
    const on = bar.querySelector('.sTab.on'); if (on) { const r = on.getBoundingClientRect(), br = bar.getBoundingClientRect(); if (r.left < br.left || r.right > br.right) bar.scrollLeft += r.left - br.left - 20; }
  }
  function syncUnits() { if ($('colSide') && $('colW')) SP.setColumn($('colSide').value, $('colW').value); if ($('setFlowG')) SP.setFlowGrades($('setFlowG').checked); if ($('setLen')) SP.setUnits({ len: $('setLen').value, area: $('setArea').value }); if ($('setNorthK')) SP.setNorthScale(0.75 * (+$('setNorthK').value || 100) / 100); /* 100 % on the slider is three quarters of the original arrow */ if ($('setFlowD')) SP.setFlowDensity((+$('setFlowD').value || 100) / 100); }
  if ($('setFlowG')) $('setFlowG').addEventListener('change', () => { syncUnits(); if (state.model && $('showFlow').checked) renderSoon($('setFlowG').checked ? 'Adding the grades…' : 'Taking the grades off…'); });
  if ($('setFlowD')) { $('setFlowD').addEventListener('input', () => { $('setFlowDVal').textContent = $('setFlowD').value + '%'; }); $('setFlowD').addEventListener('change', () => { syncUnits(); if (state.model && $('showFlow').checked) renderSoon('Spacing the flow arrows…'); }); }
  if ($('setNorthK')) { $('setNorthK').addEventListener('input', () => { $('setNorthVal').textContent = $('setNorthK').value + '%'; }); $('setNorthK').addEventListener('change', () => { $('setNorthVal').textContent = $('setNorthK').value + '%'; syncUnits(); if (state.model) renderSoon('Resizing the north arrow…'); }); }
  for (const id of ['setLen', 'setArea']) if ($(id)) $(id).addEventListener('change', () => { syncUnits(); if (state.model) renderSoon('Changing units…'); if (window.__syncUnitUi) window.__syncUnitUi(); });
  // ---- catchment properties: every catchment listed (click one to select it), and the selected one's name and fraction impervious, which can be changed
  function catPropsUi() {
    const box = $('catProps'); if (!box) return; const m = state.model; box.innerHTML = '';
    const cs = (state.shapes || []).filter(x => x.cat), figs = new Map(((m && m._cats) || []).map(c => [c.id, c]));
    if (!cs.length) { box.textContent = drnTools() ? 'No catchments yet: draw one with Catchment, or click a point with Catchment to a point.' : 'Turn on Drainage catchments (Sheet layout) to work with catchments.'; box.className = 'hint'; return; }
    box.className = 'catProps';
    const ha = a => a >= 10000 ? (a / 10000).toFixed(3) + ' ha' : Math.round(a).toLocaleString('en-AU') + ' m²';
    const tbl = document.createElement('table'); tbl.className = 'catTbl'; tbl.innerHTML = '<tr><th>Name</th><th>Area</th><th>FI</th></tr>';
    for (const s of cs) { const f = figs.get(s.id), tr = document.createElement('tr'); if (String(state.sel) === String(s.id)) tr.className = 'on';
      tr.innerHTML = '<td></td><td></td><td></td>'; tr.children[0].textContent = s.name || '-'; tr.children[1].textContent = ha(f ? f.area : SP.shapeArea(s)); tr.children[2].textContent = f ? f.fi.toFixed(2) + (f.manual ? ' *' : '') : s.fi != null ? (+s.fi).toFixed(2) + ' *' : '-';
      tr.title = 'Select ' + (s.name || 'this catchment'); tr.onclick = () => { if (window.__selectShape) window.__selectShape(s.id); catPropsUi(); }; tbl.appendChild(tr); }
    box.appendChild(tbl);
    const note = document.createElement('div'); note.className = 'hint'; note.textContent = '* FI typed in (the rest are worked out from the roofs and pavement inside each catchment).'; if (cs.some(s => s.fi != null)) box.appendChild(note);
    const s = cs.find(x => String(x.id) === String(state.sel)); if (!s) { const h = document.createElement('div'); h.className = 'hint'; h.textContent = 'Select a catchment (click it on the plan or in the list) to change its name or fraction impervious.'; box.appendChild(h); return; }
    const f = figs.get(s.id), row = (lab, el) => { const r = document.createElement('div'); r.className = 'catRow'; const l = document.createElement('span'); l.textContent = lab; r.append(l, el); box.appendChild(r); return r; };
    const nm = document.createElement('input'); nm.type = 'text'; nm.value = s.name || ''; nm.maxLength = 16;
    nm.onchange = () => { const t = nm.value.trim().toUpperCase(); if (!t || t === s.name) { nm.value = s.name || ''; return; } if (cs.some(x => x !== s && x.name === t)) { setStatus('Another catchment is already called ' + t + '.', 'warn'); nm.value = s.name || ''; return; } window.__catSet(s.id, x => { x.name = t; if (/^(PR|EX|EXT)\d+$/.test(t)) delete x.nameTyped; else x.nameTyped = true; }); };
    nm.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') nm.blur(); }; row('Name', nm);
    const txt = v => { const e = document.createElement('b'); e.textContent = v; return e; };
    if (f) { row('Area', txt(ha(f.area))); row('Roof', txt(ha(f.roof))); row('Pavement', txt(ha(f.pav))); row('Pervious', txt(ha(f.gnd))); }
    const fiW = document.createElement('span'), fi = document.createElement('input'), au = document.createElement('label'), cb = document.createElement('input'); fiW.className = 'catFi';
    fi.type = 'number'; fi.min = '0'; fi.max = '1'; fi.step = '0.01'; cb.type = 'checkbox'; cb.checked = s.fi == null; au.append(cb, ' Auto' + (f ? ' (' + f.fiAuto.toFixed(2) + ')' : ''));
    fi.value = f ? f.fi.toFixed(2) : (s.fi != null ? (+s.fi).toFixed(2) : ''); fi.disabled = cb.checked;
    fi.onchange = () => { let n = parseFloat(fi.value); if (n > 1 && n <= 100) n /= 100; if (!isFinite(n) || n < 0 || n > 1) { setStatus('Type a fraction impervious between 0 and 1.', 'warn'); fi.value = f ? f.fi.toFixed(2) : ''; return; } window.__catSet(s.id, x => { x.fi = +n.toFixed(3); }); };
    fi.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') fi.blur(); };
    cb.onchange = () => { if (cb.checked) window.__catSet(s.id, x => { delete x.fi; }); else { fi.disabled = false; fi.focus(); fi.select(); } };
    fiW.append(fi, au); row('Fraction impervious', fiW);
    { const w = document.createElement('span'), t = document.createElement('input'); w.className = 'catFi'; t.type = 'number'; t.min = '1'; t.step = '1'; t.style.width = '70px'; t.placeholder = String(+(($('dnTc') || {}).value || 10)); t.value = s.tc != null ? s.tc : ''; t.title = 'Time of concentration for the Rational Method (blank: the default in Settings → Rational method)';
      t.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') t.blur(); }; t.onchange = () => { const v = parseFloat(t.value); window.__catSet(s.id, x => { if (isFinite(v) && v > 0) x.tc = +v.toFixed(1); else delete x.tc; }); }; w.append(t, ' min'); row('tc', w); }
    { const c2 = document.createElement('input'); c2.type = 'checkbox'; c2.checked = s.showFi !== false; const lb = document.createElement('label'); lb.className = 'catChk'; lb.append(c2, ' Show FI under the area'); c2.onchange = () => window.__catSet(s.id, x => { if (c2.checked) delete x.showFi; else x.showFi = false; }); /* shown unless turned off */ row('FI on plan', lb); }
    { const sel = document.createElement('select'); for (const k of ['pr', 'ex', 'ext']) { const o2 = document.createElement('option'); o2.value = k; o2.textContent = SP.CAT_KIND[k].name + ' (' + SP.CAT_KIND[k].pre + '01…)'; sel.appendChild(o2); } sel.value = SP.catKind(s); sel.title = 'Proposed (PR01 …) or existing (EX01 …), both blue, or external (EXT01 …, purple); the name follows unless you typed one'; sel.onchange = () => window.__catKindSet && window.__catKindSet(s.id, sel.value); row('Type', sel); }
    // appearance: line colour, fill colour, fill opacity, line weight and line type (each back to the default with Default)
    const hd = document.createElement('div'); hd.className = 'catSub'; hd.textContent = 'Appearance'; box.appendChild(hd);
    const sty = SP.catSty(s), base = SP.catSty({ cat: true, name: s.name, ext: s.ext, exist: s.exist }), aciN = k => { const mm = /^aci(\d+)$/.exec(k || ''); return mm ? +mm[1] : (SP.MARK_ACI[k] || null); };
    const swBtn = (hex, title, onOpen) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'aciBtn catSw'; b.innerHTML = '<i></i><span></span>'; b.querySelector('i').style.background = hex; b.querySelector('span').textContent = hex.toUpperCase(); b.title = title; b.onclick = () => onOpen(b); return b; };
    row('Line colour', swBtn(sty.line, 'Line colour of ' + (s.name || 'this catchment'), b => window.__aciOpen && window.__aciOpen(b, aciN(s.cl), [['Default', '']], v => window.__catSet(s.id, x => { if (typeof v === 'number') x.cl = 'aci' + v; else delete x.cl; }))));
    row('Fill colour', swBtn(sty.fill, 'Fill colour of ' + (s.name || 'this catchment'), b => window.__aciOpen && window.__aciOpen(b, aciN(s.cfc), [['Same as line', 'line'], ['Default', '']], v => window.__catSet(s.id, x => { if (typeof v === 'number') x.cfc = 'aci' + v; else if (v === 'line') x.cfc = 'line'; else delete x.cfc; }))));
    { const w = document.createElement('span'), r = document.createElement('input'), v = document.createElement('b'); w.className = 'catFa'; r.type = 'range'; r.min = '0'; r.max = '100'; r.step = '5'; r.value = Math.round(sty.fa * 100); v.textContent = r.value + '%';
      r.oninput = () => { v.textContent = r.value + '%'; }; r.onchange = () => window.__catSet(s.id, x => { const n = +r.value / 100; if (Math.abs(n - base.fa) < 0.001) delete x.cfa; else x.cfa = n; }); w.append(r, v); row('Fill opacity', w); }
    { const w = document.createElement('span'), n = document.createElement('input'), mk = (t, d) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.textContent = t; b.onclick = () => { const val = Math.max(0.1, Math.min(3, Math.round(((+n.value || sty.w) + d) * 100) / 100)); n.value = val; n.onchange(); }; return b; };
      w.className = 'catW'; n.type = 'number'; n.min = '0.1'; n.max = '3'; n.step = '0.05'; n.value = sty.w;
      n.onchange = () => { const val = +n.value; if (!(val > 0)) { n.value = sty.w; return; } window.__catSet(s.id, x => { if (Math.abs(val - base.w) < 0.001) delete x.cw; else x.cw = Math.min(3, val); }); };
      n.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') n.blur(); }; w.append(mk('−', -0.1), n, mk('+', 0.1), ' mm'); row('Line weight', w); }
    { const sel = document.createElement('select'); sel.innerHTML = '<option value="">Dashed</option><option value="solid">Solid</option>'; sel.value = s.clt === 'solid' ? 'solid' : ''; sel.onchange = () => window.__catSet(s.id, x => { if (sel.value) x.clt = sel.value; else delete x.clt; }); row('Line type', sel); }
    { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.textContent = 'Default look'; b.disabled = !sty.custom; b.title = 'Back to the default colours, opacity, weight and line type';
      b.onclick = () => window.__catSet(s.id, x => { for (const k of ['cl', 'cfc', 'cfa', 'cw', 'clt']) delete x[k]; });
      const b2 = document.createElement('button'); b2.type = 'button'; b2.className = 'btn sm'; b2.textContent = 'Apply look to all'; b2.title = 'Give every ' + SP.CAT_KIND[SP.catKind(s)].name.toLowerCase() + ' this look';
      b2.onclick = () => { const keys = ['cl', 'cfc', 'cfa', 'cw', 'clt'], kd = SP.catKind(s); for (const x of cs) if (x !== s && SP.catKind(x) === kd) window.__catSet(x.id, y => { for (const k of keys) { if (s[k] != null) y[k] = s[k]; else delete y[k]; } }); };
      const w = document.createElement('span'); w.className = 'catBtns'; w.append(b, b2); row('', w); }
  }
  window.__catPropsUi = () => catPropsUi();
  function render() {
    try { extSync(); } catch (e) { /* the catchments keep their kind */ }
    try { extRoofSync(); } catch (e) { console.error(e); }
    try { padSync(); } catch (e) { console.error(e); state.padGrid = null; }
    try { lotSvcSync(); } catch (e) { console.error(e); }
    setTimeout(() => { try { renderEarth(); } catch (e) { console.error(e); } }, 0);
    if (window.__drnCompute) try { window.__drnCompute(); } catch (e) { /* the network is drawn as it is */ }
    try { const nA = drnLsAuto(); if (nA && !state.tool && !state.busy) setStatus((nA === 1 ? 'The new drainage line is' : nA + ' drainage lines are') + ' on the long section sheets (Sheets, or the tabs along the bottom). Every line goes on by itself; × on a long section sheet takes its lines off.', 'ok'); } catch (e) { console.error(e); }
    syncUnits(); { const sb = $('srcBox'); if (sb && sb.offsetParent) setTimeout(srcRender, 0); } const m = state.model; if (!m) { markPreset(); return; }
    if (!m.locality && !!(m.plan && m.plan.ms) !== !!state.ms) { markPreset(); renderSheets(); msHud(); return; }   // model space and a sheet each wait for their own plan (it is on its way)
    setTimeout(ensureHose, 0); setTimeout(ensureZone, 0); setTimeout(ensurePovl, 0); if (window.__floodEnsure) setTimeout(window.__floodEnsure, 0);
    // the preview uses a short blob URL so panning stays fast
    m.imageHref = state.imageBlob || state.imageHref; m.titles = titles();
    const ep = currentEpoch();
    const sv = m.svc ? SP.UG_ORDER.filter(c => $(SVC_BOX[c]).checked && m.svc[c] && m.svc[c].count).reduce((s, c) => { m.svc[c].by.forEach(b => s.add(b)); return s; }, new Set()) : new Set();
    $('credit').textContent = 'Not printed on the plan – ' + attribution(m, state.imageHref ? ep : null) + (sv.size ? ' Existing services © ' + [...sv].join(', ') + ' (open data, indicative only).' : '') + (window.__floodCredit ? window.__floodCredit() : '');
    const hasB = !!(m.buildings && m.buildings.length);
    $('panMode').disabled = false;
    $('bFit').disabled = $('bRefit').disabled = !hasB || !$('buildings').checked || !m.buildings.some(b => b.rings1);
    $('bx').disabled = $('by').disabled = $('bsc').disabled = $('brot').disabled = $('nudgeReset').disabled = !hasB || !$('buildings').checked;
    markPreset();
    $('opacity').disabled = !$('showAerial').checked;
    $('showContLabels').disabled = !$('showContours').checked; $('contLabelMode').disabled = !$('showContours').checked || !$('showContLabels').checked;
    // aerial slide range: up to 15 m, but never further than the extra imagery that was fetched
    const lim = Math.min(15, Math.floor(0.9 * SP.PG.pan * m.plan.D / 100) / 10);
    ['aerx', 'aery'].forEach(id => { $(id).min = -lim; $(id).max = lim; if (Math.abs(+$(id).value) > lim) $(id).value = Math.sign(+$(id).value) * lim; });
    updNudge(); syncScaleUI();
    const sx = !m.locality ? secOf(state.sheet) : null, lx = !m.locality && !sx ? drnLsOf(state.sheet) : null, det = !m.locality && !sx && !lx && state.sheet > 0 ? state.details[state.sheet - 1] : null; if (!det && !sx && !lx) state.sheet = 0;
    let sxr = null; if (sx || lx) { try { sxr = sx ? secSheet(state.sheet) : drnSheet(state.sheet, null, true); } catch (e) { console.error(e); sxr = null; } if (!sxr) { state.sheet = 0; } }
    state._secMap = sxr && sx ? sxr.maps : null;
    const msNow = state.ms && !det && !sxr && m.plan.ms, V = window.__wsView; let keepV = null;
    if (msNow && V && V.cur) {   // model space: the plan fetched again around a moved view keeps the view on the same ground (msNav); otherwise a new model space plan starts fitted
      const P0 = state._msPlan, P1 = m.plan, moved = !P0 || P0.cx !== P1.cx || P0.cy !== P1.cy || P0.D !== P1.D || P0.pc[0] !== P1.pc[0] || P0.pc[1] !== P1.pc[1];
      if (moved && P0 && state._msKeep) { const c = V.cur(); if (c) keepV = { G: [P0.cx + (c.cx - P0.pc[0]) * P0.D / 1000, P0.cy - (c.cy - P0.pc[1]) * P0.D / 1000], mpp: P0.D / 1000 / c.s }; }
      else if (moved) keepV = 'fit';
      state._msKeep = false; state._msPlan = { cx: P1.cx, cy: P1.cy, D: P1.D, pc: P1.pc.slice() };
    }
    $('plan').innerHTML = sxr ? sxr.svg : det ? SP.buildSVG(SP.detailModel(m, det, state.sheet, state.details.length), SP.detailOpts(drawOpts())) : SP.buildSVG(m, Object.assign(drawOpts(), { editing: true }, msNow ? MS_DRAW : {}));
    if (keepV === 'fit') V.fitView(); else if (keepV) { const P1 = m.plan, k1 = 1000 / P1.D; V.put(P1.pc[0] + (keepV.G[0] - P1.cx) * k1, P1.pc[1] - (keepV.G[1] - P1.cy) * k1, P1.D / 1000 / keepV.mpp); }
    msHud(); if (msNow) requestAnimationFrame(syncScaleUI); if (aerLive.list.length && !det && !sxr) aerLivePaint();   // (the scale readout: the view as it is on the screen once laid out)   // aerial tiles still coming in stay on the plan
    $('plan').classList.remove('empty'); $('plan').classList.toggle('detailview', !!det || !!sxr); $('plan').classList.toggle('secview', !!sxr);
    $('panReset').disabled = !!det || !!sxr || msNow; if ($('panMode')) { $('panMode').disabled = !!sxr || msNow; if (msNow && $('panMode').classList.contains('on') && window.__setPanMode) window.__setPanMode(false); }   // (model space moves by itself: drag it, and the wheel zooms)
    if (state.selCnKey != null) { const g = $('plan').querySelector('.cn[data-key="' + state.selCnKey + '"]'); if (g) g.classList.add('sel'); else { state.selCnKey = null; state.selNote = null; } }
    if (state.selBox != null) { const g = $('plan').querySelector('.pbx[data-pbox="' + state.selBox + '"]'); if (g) g.classList.add('sel'); else state.selBox = null; }
    renderSheets(); catPropsUi(); msPg();
    if (window.__markupRefresh) window.__markupRefresh(m);
    if (window.__ovRefresh) window.__ovRefresh();
    $('actions').hidden = false; $('dlbar').hidden = false;
    const ar = m.subject.area ? Math.round(m.subject.area) + ' m²' : '—';
    $('info').innerHTML =
      '<span class="ii"><b>' + escapeHtml(SP.lotOnPlan(m.subject.lotplan || '')) + '</b> · ' + ar + ' · ' + escapeHtml(m.subject.tenure || '') + '</span>' +
      (m.plan.ms ? '' : ' <span class="sep">&nbsp;|&nbsp;</span> <span class="ii"><span class="scalebadge">' + (m.plan.ms ? 'Model space, about 1:' + m.plan.D : 'Scale 1:' + m.plan.D + ' @ A1') + '</span></span> <span class="sep">&nbsp;|&nbsp;</span> <span class="ii">' + (m.plan.ms ? 'True north' : 'Rotation ' + (Math.round(m.plan.theta * 1800 / Math.PI) / 10) + '°') + '</span> ' +
      '<span class="sep">&nbsp;|&nbsp;</span> <span class="ii">Contours: ' + (m.cont && m.cont.interval ? m.cont.interval + ' m' : 'none available') + '</span>');   // (in model space: just the lot, no scale, north or contour line)
    if (m.locality) $('info').innerHTML = '<b>' + escapeHtml(SP.lotOnPlan(m.subject.lotplan || '')) + '</b> · ' + ar + ' &nbsp;|&nbsp; <span class="scalebadge">Locality plan 1:' + m.plan.D + ' @ A1</span> &nbsp;|&nbsp; Street map: ' + (m.baseAttr ? escapeHtml(m.baseAttr) : 'loading…');
    $('dlDxf').disabled = $('dxfAerial').disabled = !!m.locality || !!sx || !!lx;   // (a section sheet has no plan for a CAD drawing)
    $('dlDxf').title = m.locality ? 'The locality plan is a street-map image, so there is no CAD drawing of it – use the PDF or JPG' : sx || lx ? 'A section sheet has no plan to put in a CAD drawing – use the PDF or JPG' : 'The sheet on screen as a CAD drawing: a DWG (AutoCAD 2018 format) in MGA coordinates, title block in paper space (a DXF if "as DXF instead" is ticked)';
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function currentEpoch() {
    const m = state.model; if (!m || !m.epochs.length) return null;
    const id = +$('epoch').value; return m.epochs.find(e => e.id === id) || SP.defaultEpoch(m.epochs);
  }

  function fillEpochs(m, keepId) {
    const sel = $('epoch'); sel.innerHTML = '';
    if (!m.epochs.length) { sel.innerHTML = '<option value="">No imagery found</option>'; return; }
    const def = SP.defaultEpoch(m.epochs);
    for (const e of m.epochs) {
      const o = document.createElement('option'); o.value = e.id;
      const d = e.when ? new Date(e.when).toLocaleDateString('en-AU', { month: 'short', year: 'numeric' }) : e.year;
      o.textContent = e.base ? 'Latest · fast (state basemap, about 13 cm)' : d + ' · ' + e.res + ' cm · ' + e.name.replace(/_SISP.*$/, '').replace(/_/g, ' ');
      sel.appendChild(o);
    }
    const want = keepId && m.epochs.some(e => e.id === keepId) ? keepId : def.id;
    sel.value = String(want);
  }

  async function run(rec, quiet) {
    if (state.busy) return;
    document.body.classList.add('started');   // an address has been entered: show the rest of the page
    setBusy(true);
    try {
      if (MS_ON && !state.keepSettings && !(state.model && state.model.rec === rec)) msNewSite();   // Groundwork: a new site opens in model space, with no sheets until plans are generated
      if (state.holdCam && state.ms) { const D = ulHoldD(state.holdCam); if (D >= 20 && D <= 25000) { $('scale').value = 'custom'; setCustom(niceD(D)); syncScaleUI(); } else state.holdCam = null; }   // (at the scale the start map shows it at)
      state.rec = rec; $('extraBox').hidden = false;
      const o = opts();
      const keepEpoch = state.pendingEpoch != null ? +state.pendingEpoch : state.model && state.model.rec === rec ? +$('epoch').value : null; state.pendingEpoch = null;
      const keepSet = !!state.keepSettings; state.keepSettings = false;
      if (!state.clashLoop) state.zoomOut = 0; state.clashLoop = false;   // the automatic zoom-out steps start again unless this redraw is itself one of them   // a settings file has just been loaded: its drawings and boxes belong to this site
      if (!keepSet && !(state.model && state.model.rec === rec) && window.__ovClear) window.__ovClear();   // a proposed plan belongs to one site
      if (!(state.model && state.model.rec === rec) && !(state.rec && rec && (state.rec.lotplan || state.rec.address) === (rec.lotplan || rec.address))) SP.srcReset();   // a new site: a new list of sources
      if (!keepSet && !(state.model && state.model.rec === rec)) { state.drn = { pits: [], pipes: [], seq: 1 }; state.sections = []; state.selSec = null; state.design = null; state.cutfill = null; if (window.__designUi) window.__designUi(); state.ifd = null; if (window.__ifdUi) window.__ifdUi(); state.selDrn = null; state.userNotes = []; state.details = []; state.sheet = 0; state.selNote = null; if (window.__undoClear) window.__undoClear(); state.boxOver = {}; state.noteOver = {}; state.noteText = {}; state.tipOver = {}; state.numOff = {}; state.cfOp = 100; if (window.__cfOpUi) window.__cfOpUi(); state.plotNames = []; state.lotSvc = null; state.drnLs = []; state.drnLsOff = []; state._earthAuto = false; state.shapes = []; state.bldHide = false; state.hoseOv = {}; state.sel = null; if (window.__setTool) window.__setTool(null); }   // callouts belong to the site they were drawn on
      if (!keepSet && !(state.model && state.model.rec === rec)) { state.viewOff = [0, 0]; $('bx').value = 0; $('by').value = 0; $('bsc').value = 100; $('brot').value = 0; $('panx').value = 0; $('pany').value = 0; $('aerx').value = 0; $('aery').value = 0; updNudge(); }
      if (state.planType === 'locality') {
        const lm = await SP.generateLocality(rec, o, m => setStatus(m));
        state.model = lm; lm.svc = {};
        if (!state.addrEdited) $('t_addr').value = SP.planAddressLineMulti(rec, state.extra);
        await setImage(null); render();
        setStatus('Fetching the street map…');
        try {
          const r = await fetchLocalityBase(lm, (d, n) => setStatus(typeof d === 'string' ? d : 'Fetching street map tiles – ' + d + ' of ' + n + '…'));
          lm.baseAttr = r.attr; await setImage(r.url);
          render();
          try { setStatus('Fetching the lot boundaries…'); const li = await locLots(lm); if (li && state.model === lm) { lm.lotImg = li; render(); } } catch (e) { /* the map is fine without them */ }
          setStatus('Done. ' + (r.failed ? r.failed + ' map tile(s) could not be loaded. ' : '') + (r.note || '') + 'Use the scale +/- buttons to zoom, and the text size buttons to make the map text larger or smaller.', r.failed || r.note ? 'warn' : 'ok');
        } catch (e) { setStatus('Plan drawn without the street map: ' + e.message, 'warn'); render(); return; }
        if (!quiet) $('plan').scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      const sameSite = !!(state.model && state.model.rec === rec);
      const model = await SP.generate(rec, o, m => setStatus(m));
      if (!sameSite || !state._povlCols) state._povlCols = new Map(); model._povlCol = state._povlCols;   // the overlay areas keep their colours for the site, on every sheet and in model space
      state.model = model; model.svc = {}; svcFill(model);
      if (!state.addrEdited) $('t_addr').value = SP.planAddressLineMulti(rec, state.extra);
      fillEpochs(model, keepEpoch);
      // aerial
      const ep = currentEpoch();
      await setImage(null);
      render();
      if (state.holdCam) { const hc = state.holdCam; state.holdCam = null; let n = 0; const tryHold = () => { if (ulHoldView(hc)) { state.heldAt = Date.now(); return; } if (++n < 30) requestAnimationFrame(tryHold); }; tryHold(); }   // the start map flew in to the site: model space opens on that same view
      if (ep && $('showAerial').checked && !ulCan()) {
        setStatus('Fetching aerial imagery (' + ep.year + ')…');
        try {
          { const hi = !(model.plan && model.plan.ms), lab = hi ? 'Downloading the high-resolution aerial tiles for the sheet (' + ep.year + ')' : 'Fetching aerial imagery (' + ep.year + ')';
            showLoading(lab + '…', true); const href = await fetchImagery(model, ep, (d, n) => { const t = lab + ' – ' + d + ' of ' + n + ' tiles…'; setStatus(t); $('loadingMsg').textContent = t; }, { live: aerLiveStart() }); aerLiveClear(true); await setImage(href); }   // (each tile shows on the plan as it comes in)
          setStatus('Fitting the building outlines to the aerial…'); await new Promise(r => setTimeout(r, 30)); fitBuildings(model);
        } catch (e) { setStatus('Plan drawn without aerial: ' + e.message, 'warn'); render(); setBusy(false); return; }
      }
      render();
      ensureServices();
      { const r = boxFit(); if (r === 'redraw') return; if (r === 'warn') { setStatus('Done. Some of the information boxes cover part of the site at this scale: move them, or zoom out with the scale – button.', 'warn'); if (!quiet) $('plan').scrollIntoView({ behavior: 'smooth', block: 'start' }); if (window.__surveyPending) window.__surveyPending(); return; } }
      setStatus('Done. Check the plan, adjust the details below, then save.', 'ok');
      if (!quiet) $('plan').scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (window.__surveyPending) window.__surveyPending();   // a survey picked on the start screen: laid over the site now it is drawn
    } catch (e) {
      setStatus(e.message || String(e), 'err');
    } finally { setBusy(false); if (state.again && state.rec) { state.again = false; setTimeout(() => run(state.rec, true), 0); } }
  }

  window.__runRec = rec => newSite(rec);
  // further lots for the same site (the bold outline and highlight wrap all of them)
  const niceRec = r => { const loc = String(r.locality || '').replace(/\s*\(.*\)\s*$/, ''); return (r.unit ? r.unit + '/' : '') + r.number + ' ' + r.street + (r.type ? ' ' + r.type : '') + (loc ? ', ' + loc : ''); };
  function renderExtra() {
    const box = $('extraList'); box.innerHTML = '';
    state.extra.forEach((r, i) => {
      const c = document.createElement('span'); c.className = 'chip'; c.textContent = (r.lotOnly ? r.lotplan : niceRec(r)) + (r.lotplan && !r.lotOnly ? '  (' + r.lotplan + ')' : '') + '  ';
      const x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.title = 'Remove this lot from the site';
      x.onclick = () => { state.extra.splice(i, 1); renderExtra(); if (state.rec) { setStatus('Redrawing…'); queueRedraw(0); } };
      c.appendChild(x); box.appendChild(c);
    });
  }
  function addExtra(rec) {
    if (!state.rec) { setStatus('Search for the main address first, then add further lots.', 'err'); return; }
    if (rec.lotplan && (rec.lotplan === state.rec.lotplan || state.extra.some(e => e.lotplan === rec.lotplan))) { setStatus('That lot is already part of the site.', 'warn'); return; }
    state.extra.push(rec); $('addr2').value = ''; $('choices2').innerHTML = ''; renderExtra();
    setStatus('Added ' + (rec.lotOnly ? SP.lotOnPlan(rec.lotplan) : niceRec(rec)) + ' to the site – redrawing…'); queueRedraw(0);
  }
