// ==============================================================================================================
// app/09-sources.js – The Sources panel: every data source behind the drawing, custom ArcGIS services, and the sources list as a PDF.
// ==============================================================================================================
  // ---- sources: every data source behind the current drawing (the web services it read, the files you brought in, what Groundwork worked out itself)
  function sourcesList() {
    const m = state.model, ep = m && !m.locality ? currentEpoch() : null, groups = new Map(), add = (g, it) => { if (!groups.has(g)) groups.set(g, []); groups.get(g).push(it); };
    for (const e of SP.srcLog().sort((a, b) => a.first - b.first)) {
      const d = SP.describeSrc(e.url);
      if ((d.group === 'Existing underground services' || d.group === 'Planning') && !e.n) {   // layers asked but with nothing for this site: listed apart, briefly
        add(e.ok ? 'Also checked – nothing found for this site' : 'Could not be reached', { name: d.name + (d.by ? ' – ' + d.by : ''), url: e.url, small: true, bad: !e.ok }); continue;
      }
      add(d.group, { name: d.name + (e.url === SP.SVC.img && ep ? ' – ' + ep.year + (ep.label && ep.label !== String(ep.year) ? ' (' + ep.label + ')' : '') : ''), by: d.by, lic: d.lic, url: e.url, st: e.fail && !e.ok ? 'Failed (' + e.fail + ' request' + (e.fail > 1 ? 's' : '') + ')' : e.calls + ' request' + (e.calls > 1 ? 's' : '') + (e.n ? ', ' + e.n.toLocaleString('en-AU') + ' feature' + (e.n > 1 ? 's' : '') : '') + (e.fail ? ', ' + e.fail + ' failed' : ''), bad: !!(e.fail && !e.ok) });
    }
    const own = [];
    for (const v of state.ovs || []) if (v.doc) own.push({ name: (v.name || 'Overlay') + ' – overlay (' + (v.doc.src === 'dwg' ? 'DWG' : String(v.doc.type || '').toUpperCase() || 'file') + ')' + (state.survey && state.survey.id === v.id ? ', used for survey contours' : ''), by: 'Your file', url: '' });
    for (const x of state.surfaces || []) if (x.grid) own.push({ name: (x.name || x.kind) + ' – ' + (x.kind === 'dem' ? 'DEM' : 'TIN') + ' surface' + (x.on ? '' : ' (switched off)'), by: 'Your file', url: '' });
    if (state.customTB) own.push({ name: (state.customTB.name || 'Title block') + ' – title block (DXF)', by: 'Your file', url: '' });
    { const us = state.shapes.filter(x => x.usvc); if (us.length) { const nl = us.filter(x => x.type !== 'circle').length, np = us.length - nl; own.push({ name: 'Existing services drawn in: ' + [nl ? nl + ' line' + (nl > 1 ? 's' : '') : '', np ? np + ' fitting' + (np > 1 ? 's' : '') + ' / node' + (np > 1 ? 's' : '') : ''].filter(Boolean).join(', ') + (us.some(x => x.usvc.cut > 0) ? ' (replacing GIS sections they run along)' : ''), by: 'You (traced from a survey plan or DBYD drawing)', url: '' }); } }
    if (own.length) groups.set('Your files', own);
    if (m && !m.locality) {
      const gen = [{ name: 'Contours, fall arrows, grades and surface levels', by: 'Worked out by Groundwork from ' + (window.__surfDesc ? window.__surfDesc() : 'the GIS contours') + ' (indicative only)' }];
      if (state.shapes.some(x => x.cat)) gen.push({ name: 'Drainage catchments, areas and fraction impervious', by: 'Worked out by Groundwork from the surfaces above, the building outlines and your pavement areas (approximate)' });
      if (m.kerbs || m.kerbLines) gen.push({ name: 'Kerb lines', by: 'Traced by Groundwork from the road parcels and the aerial (approximate only)' });
      if ($('hydAn') && $('hydAn').checked) gen.push({ name: 'Fire hydrant hose reach', by: 'Worked out by Groundwork from the published hydrants' + (state.shapes.some(x => x.usvc && x.usvc.cat === 'water' && (x.type === 'circle' ? x.usvc.sym === 'hyd' : +x.usvc.cut > 0)) ? ' and the hydrants drawn in (traced), which take the place of the published ones they supersede,' : '') + ' and the road and lot layout (indicative)' });
      const dn = state.drn && state.drn.pits && state.drn.pits.length, des = state.design, sx = (state.sections || []).length;
      if (dn) gen.push({ name: 'Stormwater pit and pipe network: levels, inverts, cover, pit sizes, Rational Method flows, pipe sizes, hydraulic grade line and design checks', by: 'Worked out by Groundwork to QUDM 2017 and ARR 2019 (below) from your network and ' + (state.ifd ? (state.ifd.hub ? 'the IFD table from the ARR Data Hub (' + state.ifd.hub.table + ')' : 'the IFD table you loaded') : 'no IFD table yet') + ' (preliminary design only)' });
      if (des) gen.push({ name: 'Design surface' + (sx ? ', cross sections' : '') + (state.cutfill ? ' and cut / fill volumes' : ''), by: 'Worked out by Groundwork from ' + des.name + ' and the existing surfaces' });
      groups.set('Worked out by Groundwork', gen);
      if (dn || state.ifd || state.shapes.some(x => x.cat)) groups.set('Design guidelines', [
        { name: 'Queensland Urban Drainage Manual (QUDM), 4th edition 2016 (published 2017)', by: 'Institute of Public Works Engineering Australasia Queensland (IPWEA Qld) – Rational Method (Chapter 4), minor system design (Chapter 7): AEPs, inlet times, C10, cover, grades, velocities, pit spacing, HGL and freeboard', url: 'https://www.ipweaq.com/qudm' },
        ...(state.ifd && state.ifd.hub ? [{ name: 'Design rainfall (IFD): ' + state.ifd.hub.table + (state.ifd.lat != null ? ' at ' + (+state.ifd.lat).toFixed(4) + ', ' + (+state.ifd.lon).toFixed(4) : ''), by: 'ARR Data Hub' + (state.ifd.hub.version ? ' ' + state.ifd.hub.version : '') + (state.ifd.hub.at ? ', accessed ' + state.ifd.hub.at : '') + ' – ' + state.ifd.hub.about + (state.ifd.hub.datasets ? ': ' + state.ifd.hub.datasets : '') + '. BoM IFD (2016) © Commonwealth of Australia (Bureau of Meteorology), CC BY 4.0; enveloped and rebaselined tables are the Data Hub\'s adaptations, not endorsed by the Bureau', url: 'https://data.arr-software.org/' }] : []),
        { name: 'Australian Rainfall and Runoff: A Guide to Flood Estimation, 2019 (version 4.2)', by: 'Ball J et al. (Editors), Commonwealth of Australia (Geoscience Australia) – design rainfall and climate change (Books 1–2), urban stormwater: inlet capacity, blockage and pit loss coefficients (Book 9)', url: 'https://arr.ga.gov.au' }]);
    }
    return { groups, attr: m ? attribution(m, m.locality ? null : ep) : '', site: m ? ((state.rec && state.rec.address) || $('addr').value || '') : '', lot: m && m.subject ? (m.subject.lotplan || (state.rec && state.rec.lotplan) || '') : '' };
  }
  const SRC_ORDER = ['Queensland Government spatial data', 'Existing underground services', 'Planning', 'Locality plan', 'Other web services', 'Your files', 'Worked out by Groundwork', 'Design guidelines', 'Also checked – nothing found for this site', 'Could not be reached'];
  // ---- your own data sources (Sources panel): an ArcGIS REST service pasted in, its layers each given the kind of service they hold (SP.setCustomSources)
  state.srcCustom = [];
  const SRC_CATS = [['', 'Not used'], ['sewer', 'Sewer'], ['water', 'Water'], ['storm', 'Stormwater'], ['power', 'Electrical – underground'], ['ohpower', 'Electrical – overhead'], ['comms', 'Communications'], ['gas', 'Gas']];
  const SRC_SYMS = [['mh', 'Manhole'], ['pit', 'Pit'], ['valve', 'Valve'], ['hyd', 'Fire hydrant'], ['meter', 'Meter'], ['cap', 'End cap'], ['io', 'Inspection opening'], ['pole', 'Pole'], ['pillar', 'Pillar / cabinet'], ['sub', 'Substation / transformer']];
  const geomName = g => /Point/.test(g || '') ? 'points' : /Polyline/.test(g || '') ? 'lines' : /Polygon/.test(g || '') ? 'areas (drawn as outlines)' : 'no geometry';
  function srcApply(cats) {
    SP.setCustomSources(state.srcCustom); const all = [state.model].concat(state.layouts.map(L => L.cache && L.cache.model), [state.msL && state.msL.cache && state.msL.cache.model]);
    for (const m of all) if (m && m.svc) for (const c of cats) delete m.svc[c];   // fetched again with the new layers
    for (const c of cats) if ($(SVC_BOX[c])) $(SVC_BOX[c]).checked = true; syncSvcAll();
    srcOwnUi(); if (state.model && !state.model.locality) { ensureServices(); renderSoon('Adding your data…'); }
  }
  window.__srcLoad = list => { state.srcCustom = (list || []).filter(x => x && x.url && Array.isArray(x.layers)); SP.setCustomSources(state.srcCustom); srcOwnUi(); };
  function srcOwnUi() {
    const box = $('srcOwnList'); if (!box) return; box.innerHTML = '';
    for (const src of state.srcCustom) {
      const used = src.layers.filter(L => L.cat), row = document.createElement('div'); row.className = 'srcOwnRow';
      const t = document.createElement('div'); t.className = 'srcOwnT'; t.innerHTML = '<b></b><small></small>'; t.querySelector('b').textContent = src.name || src.by || src.url;
      t.querySelector('small').textContent = used.length ? used.length + ' of ' + src.layers.length + ' layer' + (src.layers.length > 1 ? 's' : '') + ': ' + [...new Set(used.map(L => (SRC_CATS.find(c => c[0] === L.cat) || [0, ''])[1]))].join(', ') : 'No layers used yet';
      const ed = document.createElement('button'); ed.type = 'button'; ed.className = 'btn sm'; ed.textContent = 'Layers…'; ed.title = 'Change which layers are used, and as what'; ed.onclick = () => srcDlg(src);
      const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'btn sm'; rm.textContent = '×'; rm.title = 'Remove this data source';
      rm.onclick = () => { const cats = [...new Set(src.layers.map(L => L.cat).filter(Boolean))]; state.srcCustom = state.srcCustom.filter(x => x !== src); srcApply(cats); setStatus('Data source ' + (src.name || src.url) + ' removed.', 'ok'); };
      row.append(t, ed, rm); box.appendChild(row);
    }
  }
  // the layers of a service, each with the kind of service it holds (a first guess from its name) and, for points, the symbol
  function srcDlg(src) {
    const dlg = $('srcDlg'); if (!dlg) return; $('srcDlgT').textContent = src.name || src.by || 'Data source'; $('srcDlgX').textContent = src.url;
    const list = $('srcDlgL'); list.innerHTML = ''; const rows = [];
    if (!src.layers.length) list.textContent = 'This service has no layers that can be drawn.';
    for (const L of src.layers) {
      const r = document.createElement('div'); r.className = 'srcLay'; const nm = document.createElement('div'); nm.className = 'srcLayN'; nm.innerHTML = '<b></b><small></small>'; nm.querySelector('b').textContent = L.name; nm.querySelector('small').textContent = 'Layer ' + L.id + ' · ' + geomName(L.geom) + (L.gda94 ? ' · GDA94 (moved to GDA2020)' : '');
      const sel = document.createElement('select'); sel.title = 'What kind of service this layer holds (Not used leaves it out)'; for (const [v, t] of SRC_CATS) { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); } sel.value = L.cat || '';
      const sym = document.createElement('select'); sym.title = 'The symbol the points are drawn with'; for (const [v, t] of SRC_SYMS) { const o = document.createElement('option'); o.value = v; o.textContent = t; sym.appendChild(o); } sym.value = L.sym || SP.guessSvcSym(L.name, L.cat); sym.hidden = !/Point/.test(L.geom || '') || !sel.value;
      sel.onchange = () => { sym.hidden = !/Point/.test(L.geom || '') || !sel.value; if (sel.value && !L.symSet) sym.value = SP.guessSvcSym(L.name, sel.value); };
      sym.onchange = () => { L.symSet = true; };
      r.append(nm, sel, sym); list.appendChild(r); rows.push([L, sel, sym]);
    }
    const close = () => { dlg.hidden = true; };
    $('srcDlgCancel').onclick = () => { close(); if (!state.srcCustom.includes(src)) setStatus('Data source not added.'); };
    $('srcDlgNone').onclick = () => { for (const [, sel, sym] of rows) { sel.value = ''; sym.hidden = true; } };
    $('srcDlgOk').onclick = () => {
      const before = new Set(src.layers.map(L => L.cat).filter(Boolean));
      for (const [L, sel, sym] of rows) { L.cat = sel.value; if (/Point/.test(L.geom || '') && sel.value) L.sym = sym.value; else delete L.sym; }
      if (!state.srcCustom.includes(src)) state.srcCustom.push(src);
      const now = src.layers.filter(L => L.cat), cats = [...new Set([...before, ...now.map(L => L.cat)])]; close(); srcApply(cats);
      setStatus(now.length ? (src.name || 'Your data source') + ': ' + now.length + ' layer' + (now.length > 1 ? 's' : '') + ' added to the services' + (state.model ? '' : ' (they are drawn once a site is found)') + '.' : 'No layers of ' + (src.name || 'that service') + ' are used: give a layer a kind to draw it.', now.length ? 'ok' : 'warn');
    };
    dlg.hidden = false; setTimeout(() => { const f = list.querySelector('select'); if (f) f.focus(); }, 30);
  }
  async function srcRead() {
    const inp = $('srcUrl'), url = inp ? inp.value.trim() : ''; if (!url) { setStatus('Paste the address of an ArcGIS REST service first.', 'warn'); return; }
    const btn = $('srcRead'); btn.disabled = true; const old = btn.textContent; btn.textContent = 'Reading…';
    try {
      let r = await SP.readArcRest(url);
      if (r.kind === 'folder') {   // a folder of services: pick one (or a folder in it)
        const opts2 = r.services.slice(0, 40).map(x => ({ label: x.name.split('/').pop() + ' (' + x.type + ')', value: x.url })).concat(r.folders.slice(0, 20).map(f => ({ label: 'Folder: ' + f.name, value: f.url })));
        const a = await window.__ask('Which service?', 'That address holds ' + r.services.length + ' service' + (r.services.length === 1 ? '' : 's') + (r.folders.length ? ' and ' + r.folders.length + ' folder' + (r.folders.length > 1 ? 's' : '') : '') + '. Pick the one with the layers you want.', opts2);
        const v = a && (a.value || a); if (!v) return; if (inp) inp.value = v; btn.disabled = false; btn.textContent = old; return srcRead();
      }
      if (state.srcCustom.some(x => x.url === r.url)) { setStatus('That service is already one of your data sources: use its Layers… button to change it.', 'warn'); return; }
      const src = { id: 'src' + Date.now().toString(36), url: r.url, name: r.name || r.by, by: r.by, layers: r.layers.map(L => Object.assign(L, { cat: SP.guessSvcCat(L.name, r.name), sym: undefined })) };
      for (const L of src.layers) if (!L.cat) L.cat = ''; if (inp) inp.value = '';
      srcDlg(src);
    } catch (e) { setStatus('Could not read that service: ' + (e.message || e), 'err'); }
    finally { btn.disabled = false; btn.textContent = old; }
  }
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#srcRead')) srcRead(); });   // (the Sources panel comes after this script in the page)
  document.addEventListener('keydown', e => { if (e.target && e.target.id === 'srcUrl') { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); srcRead(); } } }, true);
  function srcRender() {
    const box = $('srcBox'); if (!box) return; box.innerHTML = ''; const m = state.model;
    if (!m) { box.innerHTML = '<p class="hint">Search an address: the data sources of the plan are listed here as they are used.</p>'; $('srcPdf').disabled = true; return; }
    $('srcPdf').disabled = false; const L = sourcesList();
    const meta = document.createElement('div'); meta.className = 'srcMeta'; meta.textContent = [L.site, L.lot ? 'Lot ' + L.lot.replace(/^(\d+)/, '$1 on ') : ''].filter(Boolean).join(' · '); box.appendChild(meta);
    const keys = [...L.groups.keys()].sort((a, b) => (SRC_ORDER.indexOf(a) + 99) % 99 - (SRC_ORDER.indexOf(b) + 99) % 99);
    for (const g of keys) {
      const h = document.createElement('h5'); h.textContent = g; box.appendChild(h);
      for (const it of L.groups.get(g)) {
        const d = document.createElement('div'); d.className = 'srcIt';
        const n = document.createElement('div'); n.className = 'srcNm'; n.textContent = it.name; d.appendChild(n);
        if (it.by || it.lic) { const b = document.createElement('div'); b.className = 'srcBy'; b.textContent = [it.by, it.lic].filter(Boolean).join(' · '); d.appendChild(b); }
        if (it.url) { const u = document.createElement('div'); u.className = 'srcUrl'; const a = document.createElement('a'); a.href = it.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = it.url; u.appendChild(a); d.appendChild(u); }
        if (it.st) { const st = document.createElement('div'); st.className = 'srcSt' + (it.bad ? ' bad' : ''); st.textContent = it.st; d.appendChild(st); }
        box.appendChild(d);
      }
    }
    if (L.attr) { const h = document.createElement('h5'); h.textContent = 'Attribution'; box.appendChild(h); const p2 = document.createElement('div'); p2.className = 'srcBy'; p2.textContent = L.attr; box.appendChild(p2); }
  }
  window.__srcRender = srcRender;
  // a plain A4 PDF of the list (text only, Helvetica), written directly so it downloads as a file
  function sourcesPdf() {
    const L = sourcesList(), PW = 595.28, PH = 841.89, MX = 48, TOP = 64, BOT = 54, W = PW - 2 * MX, TERRA = '0.643 0.325 0.173 rg', pages = []; let ops = [], y = 0;
    const WIN = { 0x2013: 0x96, 0x2014: 0x97, 0xa9: 0xa9, 0xb2: 0xb2, 0xb7: 0xb7, 0xb0: 0xb0, 0x2019: 0x92, 0x2018: 0x91, 0x201c: 0x93, 0x201d: 0x94, 0xd7: 0xd7, 0x2022: 0x95, 0xb3: 0xb3, 0xe9: 0xe9 };
    const hex = t => { let o = ''; for (const ch of String(t)) { const c = ch.codePointAt(0), b = c < 128 ? c : (WIN[c] || 63); o += b.toString(16).padStart(2, '0'); } return '<' + o + '>'; };
    const wd = (t, sz, bold) => SP.helvW(t, sz, bold);
    const wrap = (t, sz, bold, w, anywhere) => { const out = []; let cur = '';
      if (anywhere) { for (const ch of String(t)) { if (wd(cur + ch, sz, bold) > w && cur) { out.push(cur); cur = ''; } cur += ch; } if (cur) out.push(cur); return out; }
      for (const word of String(t).split(/\s+/)) { const c2 = cur ? cur + ' ' + word : word; if (wd(c2, sz, bold) > w && cur) { out.push(cur); cur = word; } else cur = c2; } if (cur) out.push(cur); return out; };
    const newPage = () => { if (ops.length) pages.push(ops); ops = []; y = PH - TOP; };
    const need = h => { if (y - h < BOT) newPage(); };
    const line = (t, sz, opt) => { opt = opt || {}; ops.push('BT ' + (opt.col || '0.12 0.12 0.12 rg') + ' /' + (opt.bold ? 'F2' : 'F1') + ' ' + sz + ' Tf ' + (MX + (opt.x || 0)).toFixed(2) + ' ' + y.toFixed(2) + ' Td ' + hex(t) + ' Tj ET'); };
    const para = (t, sz, opt) => { opt = opt || {}; const lh = sz * 1.32; for (const ln of wrap(t, sz, opt.bold, W - (opt.x || 0), opt.any)) { need(lh); y -= lh; line(ln, sz, opt); } };
    newPage();
    y -= 4; ops.push('BT 0.1 0.1 0.1 rg /F2 18 Tf ' + MX + ' ' + y.toFixed(2) + ' Td ' + hex('GROUND') + ' Tj ' + TERRA + ' ' + hex('WORK') + ' Tj ET'); y -= 22; line('Data sources for this drawing', 12, { bold: true }); y -= 16;
    para([L.site, L.lot ? 'Lot ' + L.lot.replace(/^(\d+)/, '$1 on ') : ''].filter(Boolean).join('  ·  '), 10);
    para('Generated ' + new Date().toLocaleString('en-AU', { dateStyle: 'long', timeStyle: 'short' }) + ' by ' + APPN + ' v1.0', 9, { col: '0.42 0.42 0.45 rg' }); y -= 6;
    ops.push('0.85 0.85 0.85 RG 0.6 w ' + MX + ' ' + y.toFixed(2) + ' m ' + (PW - MX) + ' ' + y.toFixed(2) + ' l S');
    const keys = [...L.groups.keys()].sort((a, b) => (SRC_ORDER.indexOf(a) + 99) % 99 - (SRC_ORDER.indexOf(b) + 99) % 99);
    for (const g of keys) {
      need(40); y -= 18; line(g.toUpperCase(), 9.5, { bold: true, col: TERRA }); y -= 4;
      for (const it of L.groups.get(g)) {
        if (it.small) { need(22); y -= 1; para(it.name, 8.5, { bold: true, col: it.bad ? '0.75 0.15 0.15 rg' : '0.2 0.2 0.22 rg' }); para(it.url, 7.5, { any: true, col: '0.15 0.25 0.55 rg' }); y -= 2; continue; }
        need(30); y -= 3; para(it.name, 10, { bold: true });
        if (it.by || it.lic) para([it.by, it.lic].filter(Boolean).join('  ·  '), 9, { col: '0.3 0.3 0.32 rg' });
        if (it.url) para(it.url, 8, { any: true, col: '0.15 0.25 0.55 rg' });
        if (it.st) para(it.st, 8, { col: it.bad ? '0.75 0.15 0.15 rg' : '0.45 0.45 0.48 rg' });
        y -= 4;
      }
    }
    if (L.attr) { need(40); y -= 14; line('ATTRIBUTION', 9.5, { bold: true, col: TERRA }); y -= 2; para(L.attr, 9); }
    y -= 10; para('Open data is indicative only and not survey: confirm services with Before You Dig Australia and boundaries with a registered surveyor before relying on them.', 8, { col: '0.45 0.45 0.48 rg' });
    pages.push(ops);
    // the file: catalog, pages, two fonts, one content stream per page (with the page number)
    const objs = [], N = pages.length;
    const fontR = 3, fontB = 4, first = 5; objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[2] = '<< /Type /Pages /Kids [' + pages.map((_, i) => (first + 2 * i) + ' 0 R').join(' ') + '] /Count ' + N + ' >>';
    objs[fontR] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'; objs[fontB] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    pages.forEach((o, i) => {
      const foot = 'BT 0.55 0.55 0.58 rg /F1 8 Tf ' + MX + ' 30 Td ' + hex('Groundwork – data sources' + (L.site ? ' – ' + L.site : '')) + ' Tj ET BT 0.55 0.55 0.58 rg /F1 8 Tf ' + (PW - MX - wd('Page ' + (i + 1) + ' of ' + N, 8)).toFixed(2) + ' 30 Td ' + hex('Page ' + (i + 1) + ' of ' + N) + ' Tj ET';
      const st = o.concat([foot]).join('\n');
      objs[first + 2 * i] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /Font << /F1 ' + fontR + ' 0 R /F2 ' + fontB + ' 0 R >> >> /Contents ' + (first + 2 * i + 1) + ' 0 R >>';
      objs[first + 2 * i + 1] = '<< /Length ' + st.length + ' >>\nstream\n' + st + '\nendstream';
    });
    let out = '%PDF-1.4\n%âãÏÓ\n'; const offs = [];
    const head = out; let body = '';
    for (let i = 1; i < objs.length; i++) { offs[i] = head.length + body.length; body += i + ' 0 obj\n' + objs[i] + '\nendobj\n'; }
    const xref = head.length + body.length; let xr = 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n'; for (let i = 1; i < objs.length; i++) xr += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    const all = head + body + xr + 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R /Info << /Title ' + hex(APPN + ' data sources') + ' /Producer (Groundwork v1.0) >> >>\nstartxref\n' + xref + '\n%%EOF\n';
    const bytes = new Uint8Array(all.length); for (let i = 0; i < all.length; i++) bytes[i] = all.charCodeAt(i) & 255;   // (every character above is single-byte)
    return bytes;
  }
  window.__sourcesPdf = sourcesPdf;
