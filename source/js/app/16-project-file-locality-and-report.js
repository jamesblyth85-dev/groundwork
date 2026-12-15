// ==============================================================================================================
// app/16-project-file-locality-and-report.js – (inside init) The remaining controls: aerial nudges, building fit, the project file (save / open), the locality plan, the site report and the exports.
// ==============================================================================================================
    $('aerReset').onclick = () => { $('aerx').value = 0; $('aery').value = 0; updNudge(); render(); };
    $('bFit').addEventListener('change', () => { const m = state.model; if (m) { m.hose = null; showFitInfo(m); } renderSoon('Updating building outlines…'); });
    $('bRefit').onclick = () => { const m = state.model; if (!m) return; fitBuildings(m); m.hose = null; renderSoon('Fitting building outlines…'); };
    $('nudgeReset').onclick = () => { $('bx').value = 0; $('by').value = 0; $('bsc').value = 100; $('brot').value = 0; updNudge(); render(); };
    updNudge();
    $('opacity').addEventListener('input', () => {
      $('opVal').textContent = $('opacity').value + '%';
      const im = document.getElementById('aerial'); if (im) im.setAttribute('opacity', +$('opacity').value / 100);
      const lg = document.querySelector('#plan svg #aerLive'); if (lg) lg.setAttribute('opacity', +$('opacity').value / 100);
      if (window.__aerTrSync) window.__aerTrSync();
    });
    // the PDF is vector, with every feature on its own layer (EX-...), so it can be switched on and off in a PDF editor
    const deflate = async u8 => { const cs = new CompressionStream('deflate'); const w = cs.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(cs.readable).arrayBuffer()); };
    const pngToRaw = async href => {
      const img = new Image(); await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = href; });
      const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight; const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
      const px = cx.getImageData(0, 0, cv.width, cv.height).data, n = cv.width * cv.height, rgb = new Uint8Array(n * 3), alpha = new Uint8Array(n);
      for (let i = 0; i < n; i++) { const a = px[i * 4 + 3] / 255 || 1; rgb[i * 3] = Math.min(255, px[i * 4] / a); rgb[i * 3 + 1] = Math.min(255, px[i * 4 + 1] / a); rgb[i * 3 + 2] = Math.min(255, px[i * 4 + 2] / a); alpha[i] = px[i * 4 + 3]; }
      return { w: cv.width, h: cv.height, rgb, alpha };
    };
    $('dlPdf').onclick = async () => {
      const one = !!window.__pdfOneOnce && !(window.__msOn && window.__msOn()); window.__pdfOneOnce = false;   // (Export sheet › PDF of this sheet: the sheet on screen alone)
      try {
        setStatus('Creating PDF…'); let m = state.model; m.imageHref = state.imageHref;
        if (typeof CompressionStream !== 'undefined' && window.SP_PDFDATA) {
          const o = drawOpts(), dets = m.locality || one ? [] : state.details, mk = !!($('pdfMarkups') && $('pdfMarkups').checked), annots = [], meta = [];
          const sheet = (mm, oo) => { const a = mk ? [] : null; const svg = SP.buildSVG(mm, mk ? Object.assign({}, oo, { annots: a }) : oo); annots.push(a || []); meta.push(mm.locality ? null : { D: mm.plan.D, win: SP.planWindow() }); return svg; };   // planWindow: the plan window of the sheet just drawn
          const msB = !!(window.__msOn && window.__msOn()), svgs = [], nL = one || m.locality || !window.__layGo ? 1 : state.layouts.length, back = state.lay, back0 = state.sheet;
          if (msB && !nL) { setStatus('There are no sheets yet: tick the plans you want in Generate plans (step 7), or add one with + at the bottom.', 'warn'); return; }
          if (nL > 1 || msB) {   // every layout sheet: each one drawn as it is set up (its own plan is fetched first if it has not been drawn at its scale yet), then back to the one on screen
            for (let j = 0; j < nL; j++) { setStatus('Creating PDF – layout sheet ' + (j + 1) + ' of ' + nL + '…'); if (j !== state.lay || (window.__msOn && window.__msOn())) { await window.__layGo(j, true); await window.__layIdle(); } const mm = state.model; mm.imageHref = state.imageHref; mm.titles = window.__titles(); svgs.push(sheet(mm, drawOpts())); }
            if (state.lay !== back) { await window.__layGo(back, true); await window.__layIdle(); } if (back0) { state.sheet = back0; render(); } m = state.model; m.imageHref = state.imageHref; m.titles = window.__titles();
          } else svgs.push(sheet(m, o));
          const o2 = nL > 1 ? drawOpts() : o; dets.forEach((d, i) => svgs.push(sheet(SP.detailModel(m, d, i + 1, dets.length), SP.detailOpts(o2))));   // then each detail plan on its own page
          let nSec = 0; if (!one && !m.locality && window.__secSheet) for (let k = state.details.length + 1; window.__secOf(k); k++) { const r = window.__secSheet(k, o2); if (!r) continue; svgs.push(r.svg); annots.push([]); meta.push(null); nSec++; }   // then each cross section
          let nLs = 0; if (!one && !m.locality && window.__drnSheet) for (let i = 0, np = window.__drnPages ? window.__drnPages() : 0; i < np; i++) { const r = window.__drnSheet(window.__drnLsK(i), o2); if (!r) continue; svgs.push(r.svg); annots.push([]); meta.push(null); nLs++; }   // then each drainage long section
          if (msB) window.__msGo(true);   // back to model space (its plan is fetched again while the PDF is put together)
          const bytes = await SP.svgToPdf(svgs, window.SP_PDFDATA, { DOMParser: window.DOMParser, deflate, pngToRaw, annots, meta });
          download(new Blob([bytes], { type: 'application/pdf' }), fileBase() + (one && window.__layName ? ' - ' + String(window.__layName(state.lay) || 'sheet').replace(/[\\/:*?"<>|]+/g, '') : '') + '.pdf'); setStatus('PDF saved to your Downloads folder (vector, with EX- layers' + (svgs.length > 1 ? '; ' + svgs.length + ' sheets: ' + (nL > 1 ? nL + ' layout sheets' : 'the layout') + (dets.length ? ', ' + dets.length + ' detail plan' + (dets.length > 1 ? 's' : '') : '') + (nSec ? ', ' + nSec + ' section sheet' + (nSec > 1 ? 's' : '') : '') + (nLs ? ', ' + nLs + ' long section sheet' + (nLs > 1 ? 's' : '') : '') : '') + ').', 'ok');
        } else {
          const cv = await rasterise(outDpi()); const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92)); const bytes = new Uint8Array(await blob.arrayBuffer());
          download(pdfFromJpeg(bytes, cv.width, cv.height), fileBase() + '.pdf'); setStatus('PDF saved to your Downloads folder.', 'ok');
        }
      } catch (e) { setStatus(e.message, 'err'); }
    };
    // ---- the locality plan on its own: drawn in a popup (the layout sheets are left as they are), zoomed with − / +, and saved as a JPG
    { const LOC_SC = [500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000, 15000, 20000, 25000]; let LP = null;
      const msg = t => { if ($('locMsg')) $('locMsg').textContent = t || ''; };
      const draw = async D => {
        if (!LP || LP.busy || !state.rec) return; LP.busy = true; const me = LP; ['locOut', 'locIn', 'locJpg'].forEach(id => $(id).disabled = true);
        try {
          if (!me.lm) me.lm = await SP.generateLocality(state.rec, Object.assign(opts(), { planType: 'locality', scale: D || '', viewOff: [0, 0] }), msg); else me.lm.plan.D = D;
          if (LP !== me) return; me.o = Object.assign({}, drawOpts(), { planType: 'locality', textScale: 1.6, legend: false, infoBox: false, noteOver: {} }); let note = '';
          try { const r = await fetchLocalityBase(me.lm, (d, n) => msg(typeof d === 'string' ? d : 'Fetching street map tiles – ' + d + ' of ' + n + '…')); me.lm.baseAttr = r.attr; me.lm.imageHref = r.url; note = (r.failed ? r.failed + ' map tile(s) could not be loaded. ' : '') + (r.note || ''); }
          catch (e) { me.lm.imageHref = null; note = 'Drawn without the street map: ' + (e.message || e); }
          if (LP !== me) return; msg('Drawing…'); const cv = await rasterise(60, me.lm, me.o), url = cv.toDataURL('image/jpeg', 0.85); if (LP !== me) return;
          $('locView').innerHTML = ''; const im = new Image(); im.alt = 'Locality plan'; im.src = url; $('locView').appendChild(im);
          $('locScale').textContent = '1:' + me.lm.plan.D + ' @ A1'; msg(note || (me.lm.baseAttr ? 'Street map ' + me.lm.baseAttr + '.' : ''));
        } catch (e) { msg('The locality plan could not be drawn: ' + (e.message || e)); }
        finally { me.busy = false; ['locOut', 'locIn', 'locJpg'].forEach(id => { if ($(id)) $(id).disabled = false; }); if (state.model) render(); }   // the plan on screen is drawn again in its own sheet layout
      };
      const step = sg => { if (!LP || !LP.lm || LP.busy) return; const D = LP.lm.plan.D; let i = LOC_SC.findIndex(v => v >= D); if (i < 0) i = LOC_SC.length - 1; if (LOC_SC[i] !== D && sg < 0) i--; const n = Math.max(0, Math.min(LOC_SC.length - 1, i + sg)); if (LOC_SC[n] !== D) draw(LOC_SC[n]); };
      const close = () => { LP = null; $('locDlg').hidden = true; $('locView').innerHTML = ''; };
      if ($('locPopBtn')) $('locPopBtn').onclick = () => { if (!state.rec) { setStatus('Find a site first: the locality plan is made for the site on the plan.', 'warn'); return; } LP = { busy: false }; $('locDlg').hidden = false; $('locScale').textContent = '–'; $('locView').innerHTML = ''; draw(null); };
      if ($('locOut')) $('locOut').onclick = () => step(1); if ($('locIn')) $('locIn').onclick = () => step(-1);
      if ($('locClose')) $('locClose').onclick = close; if ($('locDlg')) $('locDlg').addEventListener('click', e => { if (e.target === $('locDlg')) close(); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('locDlg') && !$('locDlg').hidden) close(); });
      if ($('locJpg')) $('locJpg').onclick = async () => { if (!LP || !LP.lm || LP.busy) return; const me = LP; me.busy = true; msg('Creating the JPG…');
        try { const cv = await rasterise(outDpi(), me.lm, me.o), blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.93)); download(blob, fileBase() + '_Locality_plan_1-' + me.lm.plan.D + '.jpg'); msg('JPG saved (A1, 1:' + me.lm.plan.D + ').'); }
        catch (e) { msg('The JPG could not be made: ' + (e.message || e)); } finally { me.busy = false; if (state.model) render(); } };
      window.__locPop = () => $('locPopBtn') && $('locPopBtn').click(); }
    const msNoSheet = () => { if (!(window.__msOn && window.__msOn() && !state.sheet)) return false; setStatus(state.layouts.length ? 'Model space has no sheet to download: open a sheet from the tabs at the bottom, then download it (or use PDF for every sheet).' : 'There are no sheets yet: tick the plans you want in Generate plans (step 7), or add one with + at the bottom.', 'warn'); return true; };
    $('dlJpg').onclick = async () => { if (msNoSheet()) return;
      try { setStatus('Creating JPG…'); const m0 = state.model, lx = m0 && !m0.locality && window.__drnLsOf ? window.__drnLsOf(state.sheet) : null; if (lx) { const r = window.__drnSheet(state.sheet); if (!r) throw new Error('That long section has nothing to draw.'); const cv = await rasterSvg(r.svg, outDpi()); const blob = await new Promise(rs => cv.toBlob(rs, 'image/jpeg', 0.93)); download(blob, fileBase() + ' – ' + window.__sheetDwg(state.sheet) + ' long section.jpg'); setStatus('JPG of the long section saved.', 'ok'); return; }
        const m = state.model, sx = m && !m.locality && window.__secOf ? window.__secOf(state.sheet) : null, det = m && !m.locality && !sx && state.sheet > 0 ? state.details[state.sheet - 1] : null; if (det) m.imageHref = state.imageHref;
        if (sx) { const r = window.__secSheet(state.sheet); if (!r) throw new Error('Those sections have no levels to draw.'); const cv = await rasterSvg(r.svg, outDpi()); const blob = await new Promise(rs => cv.toBlob(rs, 'image/jpeg', 0.93)); const dn = window.__sheetDwg ? window.__sheetDwg(state.sheet) : 'sections'; download(blob, fileBase() + ' – ' + dn + ' sections.jpg'); setStatus('JPG of sections sheet ' + dn + ' saved.', 'ok'); return; }
        const cv = det ? await rasterise(outDpi(), SP.detailModel(m, det, state.sheet, state.details.length), SP.detailOpts(drawOpts())) : await rasterise(outDpi()); const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.93));
        download(blob, fileBase() + '.jpg'); setStatus('JPG saved.', 'ok'); } catch (e) { setStatus(e.message, 'err'); }
    };
    $('redraw').onclick = () => { if (!state.rec) return; setStatus('Redrawing…'); queueRedraw(0); };
    // all four infrastructure maps (all services, sewer, water, stormwater) in one ZIP, in the chosen format
    // the four infrastructure maps as files (fmt: pdf, jpg or dxf), drawn for the ZIP when the plan on screen is not one of them
    async function mapFiles(fmt) {
        const SETS = [['All_services', ['sewer', 'water', 'storm', 'power', 'ohpower', 'comms', 'gas']], ['Sewer', ['sewer']], ['Water', ['water']], ['Stormwater', ['storm']]];
        let m, img = null, own = false;
        if (state.planType === 'map' && state.model && !state.model.locality) { m = state.model; img = state.imageHref; }
        else {   // the plan on screen is not an infrastructure map: draw one for the ZIP (the screen is left as it is)
          own = true; setStatus('Drawing the infrastructure maps…');
          m = await SP.generate(state.rec, Object.assign(opts(), { planType: 'map', zoomOut: 2, scale: '' }, state.ms ? { rotation: $('rotation').value.trim(), orient: $('orient').value, viewOff: [0, 0] } : {}), msg => setStatus(msg));
          const ep = m.epochs.find(e => e.id === +$('epoch').value) || SP.defaultEpoch(m.epochs);
          if ($('showAerial').checked && ep && fmt !== 'dxf') { try { img = await fetchImagery(m, ep, (d, n) => setStatus('Fetching aerial imagery (' + ep.year + ') – ' + d + ' of ' + n + ' tiles…')); } catch (e) { setStatus('Maps drawn without the aerial: ' + e.message, 'warn'); } }
        }
        m.svc = m.svc || {};
        const need = SP.UG_ORDER.filter(c => !m.svc[c]); setStatus('Loading the services…');
        await Promise.all(need.map(async c => { try { m.svc[c] = await svcGet(c, m); } catch (e) { m.svc[c] = { cat: c, results: [], count: 0, by: [], failed: 1, tried: 1 }; } }));
        const base = drawOpts(), files = [], keepHref = m.imageHref; m.imageHref = img;
        let i = 0;
        for (const [nm, list] of SETS) {
          i++; setStatus('Creating map ' + i + ' of 4 (' + nm.replace('_', ' ').toLowerCase() + ')…');
          const o = Object.assign({}, base, { planType: 'map', textScale: own ? 1.4 : state.ts, legend: false, infoBox: false, flow: false, levels: false, svcExt: false, hydAn: false, connNotes: list.includes('water'), noteOver: own ? {} : base.noteOver, userNotes: own ? [] : base.userNotes, shapes: own ? [] : base.shapes, drain: false, redSite: own ? true : $('redSite').checked, pan: own ? [0, 0] : base.pan,
            services: { sewer: list.includes('sewer'), water: list.includes('water'), storm: list.includes('storm'), power: list.includes('power'), ohpower: list.includes('ohpower'), comms: list.includes('comms'), gas: list.includes('gas') } });
          const nameBase = fileBase() + '_Map_' + nm;
          if (fmt === 'dxf') files.push({ name: nameBase + '.dxf', data: new TextEncoder().encode(SP.buildDXF(m, o)) });
          else if (fmt === 'jpg') { const cv = await rasterise(outDpi(), m, o); const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92)); files.push({ name: nameBase + '.jpg', data: new Uint8Array(await blob.arrayBuffer()) }); }
          else if (typeof CompressionStream !== 'undefined' && window.SP_PDFDATA) files.push({ name: nameBase + '.pdf', data: await SP.svgToPdf(SP.buildSVG(m, o), window.SP_PDFDATA, { DOMParser: window.DOMParser, deflate, pngToRaw }) });
          else { const cv = await rasterise(outDpi(), m, o); const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92)); files.push({ name: nameBase + '.pdf', data: new Uint8Array(await pdfFromJpeg(new Uint8Array(await blob.arrayBuffer()), cv.width, cv.height).arrayBuffer()) }); }
        }
        m.imageHref = keepHref;
        return files;
    }
    // the locality plan as a file (a street map, so PDF or JPG: a DXF choice gives a PDF), drawn for the ZIP when the plan on screen is not the locality plan
    async function localityFile(fmt) {
      let lm, img;
      if (state.model && state.model.locality) { lm = state.model; img = state.imageHref; }
      else {
        setStatus('Drawing the locality plan…');
        lm = await SP.generateLocality(state.rec, Object.assign(opts(), { planType: 'locality', scale: '', viewOff: [0, 0] }), msg => setStatus(msg));
        try { const r = await fetchLocalityBase(lm, (d, n) => setStatus(typeof d === 'string' ? d : 'Fetching street map tiles for the locality plan – ' + d + ' of ' + n + '…')); lm.baseAttr = r.attr; img = r.url; }
        catch (e) { setStatus('Locality plan drawn without the street map: ' + e.message, 'warn'); img = null; }
      }
      const keep = lm.imageHref; lm.imageHref = img;
      const o = Object.assign({}, drawOpts(), { planType: 'locality', textScale: state.model && state.model.locality ? state.ts : 1.6, legend: false, infoBox: false, noteOver: state.model && state.model.locality ? drawOpts().noteOver : {} });
      const nameBase = fileBase() + '_Locality_plan', f2 = fmt === 'dxf' ? 'pdf' : fmt; let out;
      try {
        if (f2 === 'jpg') { const cv = await rasterise(outDpi(), lm, o); const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92)); out = { name: nameBase + '.jpg', data: new Uint8Array(await blob.arrayBuffer()) }; }
        else if (typeof CompressionStream !== 'undefined' && window.SP_PDFDATA) out = { name: nameBase + '.pdf', data: await SP.svgToPdf(SP.buildSVG(lm, o), window.SP_PDFDATA, { DOMParser: window.DOMParser, deflate, pngToRaw }) };
        else { const cv = await rasterise(outDpi(), lm, o); const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92)); out = { name: nameBase + '.pdf', data: new Uint8Array(await pdfFromJpeg(new Uint8Array(await blob.arrayBuffer()), cv.width, cv.height).arrayBuffer()) }; }
      } finally { lm.imageHref = keep; }
      return out;
    }
    // ---- the full site report: an A4 PDF, drawn for the report (the screen is left as it is). A summary of the site details and of what affects the site, then
    // the locality plan, the site on the aerial, the services (all, then each one), a page for each planning overlay over the site and for each flood study that
    // covers it, and the external catchments. Each map is drawn at its true scale for the A4 page, with its own legend and notes under it.
    async function siteReport() {
      const m0 = state.model; if (!state.rec || !m0 || m0.locality) { setStatus('Search for a site first: the report is of the site on screen.', 'warn'); return; }
      if (!(typeof CompressionStream !== 'undefined' && window.SP_PDFDATA)) { setStatus('This browser cannot make the PDF report.', 'err'); return; }
      if (state.busy) { setStatus('The plan is still being drawn – wait for it to finish, then try again.', 'warn'); return; }
      setBusy(true); svcLoading++;
      const say = t => { if (!$('loading').classList.contains('on')) showLoading(t, true); $('loadingMsg').textContent = t; setStatus(t); };
      try {
        say('Site report: getting the site ready…');
        const MAP = { x: 5, y: 5, w: 190, h: 133.5 }, MX = 10, MY = 30, ACC = '#a4532c', ACCT = '#a4532c';   // the map window on the page (true scale, A4) and where it goes
        const b0 = opts(); delete b0.msPaper; delete b0.msRing;
        const base = Object.assign(b0, { planType: 'map', frame: 'none', sideTable: false, scale: '', viewOff: [0, 0], rotation: '0', orient: 'north', zoomOut: 1, repBox: MAP });
        const ep0 = () => +$('epoch').value;
        const aerial = async (m, what) => { const ep = m.epochs.find(e => e.id === ep0()) || SP.defaultEpoch(m.epochs); if (!ep || !$('showAerial').checked) return null;
          try { return await fetchImagery(m, ep, (d, n) => say('Site report – aerial for ' + what + ' (' + ep.year + '): ' + d + ' of ' + n + ' tiles…')); } catch (e) { return null; } };
        // the site and its surroundings, north up, at a scale that fits the A4 map
        const rm = await SP.generate(state.rec, base, msg => say('Site report – ' + msg)); rm.imageHref = await aerial(rm, 'the site');
        rm.zone = rm.zone || m0.zone; rm.titles = m0.titles; rm.svc = {};
        say('Site report – loading the services…');
        await Promise.all(SP.UG_ORDER.map(async c => { try { rm.svc[c] = await svcGet(c, rm); } catch (e) { rm.svc[c] = { cat: c, results: [], count: 0, by: [], failed: 1, tried: 1 }; } }));
        // every planning overlay theme, and which of its areas are over the site
        rm.povl = {}; let got = 0;
        await Promise.all(SP.POVL_T.map(async T => { try { rm.povl[T.k] = await SP.getPlanOverlay(T.k, rm); } catch (e) { rm.povl[T.k] = { theme: T.k, results: [], count: 0, by: [], error: String(e.message || e) }; } got++; say('Site report – planning overlays: ' + got + ' of ' + SP.POVL_T.length + '…'); }));
        const onSite = {}; for (const T of SP.POVL_T) { const d = rm.povl[T.k]; onSite[T.k] = d && d.count ? SP.povlOnSite(rm, d, null) : []; }
        // the flood studies that cover the site (Brisbane): each drawn as depth, 1% AEP
        const FR = window.__floodReport ? await window.__floodReport(rm, t => say('Site report – ' + t)) : { studies: [] };
        // the external catchments draining to the site: worked out afresh for the report (as External catchments to the site does, in drainage mode) and kept
        // on the project – the ones worked out before are replaced (keeping the fraction impervious set for each), the ones drawn by hand are left as they are
        const isExt = s => s && s.cat && s.pts && s.pts.length >= 3 && (s.ext || /^EXT\d/.test(s.name || ''));
        const hasC = !!(m0.cont && m0.cont.feats && m0.cont.feats.length);
        if (window.__extCatchQuiet && hasC) {
          say('Site report – working out the external catchments draining to the site…');
          const dm = $('drainMode'), was = dm ? dm.checked : true, old = state.shapes.filter(s => isExt(s) && s.from && s.from.catext), fi = new Map(old.map(s => [s.name, s.fi]));
          for (const s of old) { const i = state.shapes.indexOf(s); if (i >= 0) state.shapes.splice(i, 1); }
          if (dm) dm.checked = true; let r = null;
          try { r = await window.__extCatchQuiet(); } catch (e) { console.warn(e); } finally { if (dm) dm.checked = was; }
          if (r && r.added && r.added.length) { for (const s of r.added) if (fi.has(s.name) && fi.get(s.name) != null && s.fi == null) s.fi = fi.get(s.name); }
          else for (const s of old) state.shapes.push(s);   // (nothing came of it: the ones there before are kept)
        }
        const ext = state.shapes.filter(isExt);
        let em = null;
        if (ext.length) {
          let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18; const add = q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); };
          for (const s of ext) s.pts.forEach(add); for (const r of rm.subject.rings || []) r.forEach(add);
          const need = Math.max((x1 - x0) * 1.12 + 6, 10) * 1000 / MAP.w, needV = Math.max((y1 - y0) * 1.12 + 6, 10) * 1000 / MAP.h, nd = Math.max(need, needV), D = SP.SCALES.find(n => n >= nd) || Math.ceil(nd / 500) * 500;
          em = await SP.generate(state.rec, Object.assign({}, base, { scale: D, zoomOut: 0, viewOff: [(x0 + x1) / 2 - rm.plan.cx0, (y0 + y1) / 2 - rm.plan.cy0] }), msg => say('Site report – external catchments: ' + msg));
          em.imageHref = await aerial(em, 'the external catchments'); em.svc = {};
        }
        // the locality plan: the site on a street map
        let lm = null;
        try { lm = await SP.generateLocality(state.rec, Object.assign({}, base, { planType: 'locality', scale: 7500, viewOff: [0, 0] }), msg => say('Site report – locality plan: ' + msg));
          lm.plan.locTs = 0.55; const r = await fetchLocalityBase(lm, (d, n) => say(typeof d === 'string' ? 'Site report – ' + d : 'Site report – street map for the locality plan: ' + d + ' of ' + n + ' tiles…')); lm.baseAttr = r.attr; lm.imageHref = r.url; }
        catch (e) { console.warn(e); if (lm) lm.imageHref = null; }

        // ---- the pages
        say('Site report – drawing the pages…');
        const X = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        const n2 = v => String(Math.round(v * 100) / 100);
        const wrapT = (t, fs, w, bold) => { const out = []; for (const para of String(t).split('\n')) { let line = ''; for (const wd of para.split(/\s+/).filter(Boolean)) { const tl = line ? line + ' ' + wd : wd; if (line && SP.helvW(tl, fs, bold) > w) { out.push(line); line = wd; } else line = tl; } out.push(line); } return out; };
        const pages = [];   // { title, body: [svg] }
        const dO = drawOpts(), NOSVC = { sewer: false, water: false, storm: false, power: false, ohpower: false, comms: false, gas: false };
        const mo = extra => Object.assign({}, dO, { planType: 'map', frame: 'none', sideTable: false, repBox: MAP, textScale: 0.42, legend: false, infoBox: false, drainBox: false, earthTab: null, flow: false, levels: false,
          svcExt: false, hydAn: false, connNotes: false, noteOver: {}, userNotes: [], shapes: [], drain: false, drainCats: false, redSite: false, pan: [0, 0], povl: null, povlOff: [], services: NOSVC, legRows: true,
          design: null, cutfill: null, propLots: [], sections: [], details: [], overlays: [], drn: null, hoseOv: {}, contours: false, boxOver: {} }, extra || {});
        const mapPage = (title, m, o, notes) => {   // a map page: the map at true scale, its scale bar, its legend and the notes under it
          if (!o._keepFlood) rm.flood = null;
          m._msLeg = null; const svg = SP.buildSVG(m, o), LG = m._msLeg, D = m.plan.D, inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
          const B = [`<defs><clipPath id="rpMap"><rect x="${MX}" y="${MY}" width="${MAP.w}" height="${MAP.h}"/></clipPath></defs><g clip-path="url(#rpMap)"><g transform="translate(${n2(MX - MAP.x)} ${n2(MY - MAP.y)})">${inner}</g></g>`,
            `<rect x="${MX}" y="${MY}" width="${MAP.w}" height="${MAP.h}" fill="none" stroke="#000" stroke-width="0.35"/>`];
          let y = MY + MAP.h + 5;
          if (!m.locality) {   // scale bar: a round length about 40 mm long on the page
            const raw = 40 * D / 1000, mag = Math.pow(10, Math.floor(Math.log10(raw))), L = [1, 2, 2.5, 5, 10].map(f => f * mag).filter(v => v <= raw).pop() || mag, bw = L * 1000 / D;
            B.push(`<g font-size="2.4" fill="#000"><text x="${MX}" y="${n2(y + 0.6)}" font-weight="700">SCALE 1:${D} (A4)</text>`);
            const bx = MX + 34; for (let i = 0; i < 4; i++) B.push(`<rect x="${n2(bx + i * bw / 4)}" y="${n2(y - 1.6)}" width="${n2(bw / 4)}" height="1.6" fill="${i % 2 ? '#fff' : '#000'}" stroke="#000" stroke-width="0.15"/>`);
            B.push(`<text x="${n2(bx)}" y="${n2(y + 2.6)}" text-anchor="middle" font-size="2">0</text><text x="${n2(bx + bw)}" y="${n2(y + 2.6)}" text-anchor="middle" font-size="2">${n2(L)} m</text></g>`);
            y += 6;
          } else { B.push(`<text x="${MX}" y="${n2(y + 0.6)}" font-size="2.4" font-weight="700">SCALE 1:${D} (A4) – STREET MAP${m.baseAttr ? ' ' + X(String(m.baseAttr)) : ''}</text>`); y += 6; }
          const rows = LG && LG.ms ? LG.rows.filter(r => r.vk !== 'X') : [];
          if (rows.length) {
            B.push(`<text x="${MX}" y="${n2(y + 1.5)}" font-size="2.8" font-weight="700" fill="${ACCT}">LEGEND</text>`); y += 4;
            let k = 2.3 / LG.fs; const wMax = Math.max(...rows.map(r => r.w)) * k, two = wMax <= 92 && rows.length > 3; if (!two && wMax > 190) k *= 190 / wMax;
            const per = two ? Math.ceil(rows.length / 2) : rows.length; let cy = y, col = 0, yEnd = y;
            rows.forEach((r, i) => { if (two && i === per) { col = 1; cy = y; }
              B.push(`<g transform="translate(${n2(MX + col * 96)} ${n2(cy)}) scale(${k.toFixed(5)}) translate(${n2(-LG.x)} ${n2(-(LG.y + LG.pad + LG.rh - 0.7 * LG.fs / 4.6))})">${r.svg}</g>`); cy += r.h * k; yEnd = Math.max(yEnd, cy); });
            y = yEnd + 3;
          }
          pages.push({ title, body: B, notes: notes || [], y });
        };
        // the details of the site: the due diligence table, with the overlays found for the report
        const site = []; for (const T of SP.POVL_T) for (const lb of onSite[T.k]) site.push(T.short + ' (' + lb + ')');
        const rmD = Object.assign({}, m0, { _povlSite: site });
        let items = []; try { items = SP.ddItems(rmD, dO, null); } catch (e) { console.warn(e); }
        if (!items.some(r => r[0] === 'PLANNING OVERLAYS (SITE)')) items.push(['PLANNING OVERLAYS (SITE)', site.length ? site.join('; ').toUpperCase() : 'NONE OF THE MAPPED OVERLAYS COVER THE SITE']);
        // services: how much of each there is round the site, whose it is and how close it comes
        const rings = (rm.subject.outline && rm.subject.outline.outer && rm.subject.outline.outer.length ? rm.subject.outline.outer : rm.subject.rings) || [];
        const inR = (x, y) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], q = r[j]; if ((a[1] > y) !== (q[1] > y) && x < (q[0] - a[0]) * (y - a[1]) / (q[1] - a[1]) + a[0]) c = !c; } return c; };
        const dPS = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
        const edges = []; for (const r of rings) for (let i = 0; i < r.length; i++) edges.push([r[i], r[(i + 1) % r.length]]);
        const dSite = (a, b) => { if (inR(a[0], a[1]) || (b && inR(b[0], b[1]))) return 0; let d = 1e18; for (const [p, q] of edges) { d = Math.min(d, dPS(p, a, b || a)); if (b) d = Math.min(d, dPS(a, p, q), dPS(b, p, q)); } return d; };
        const SVCN = { sewer: 'Sewer', water: 'Water', storm: 'Stormwater', power: 'Electrical (underground)', ohpower: 'Electrical (overhead)', comms: 'Communications', gas: 'Gas' };
        const svcSum = c => { const S = rm.svc[c]; let n = 0, d = 1e18; for (const r of (S && S.results) || []) for (const ft of r.feats || []) { const g = ft.geometry || {}; n++;
            if (g.paths) for (const P of g.paths) for (let i = 1; i < P.length; i++) d = Math.min(d, dSite(P[i - 1], P[i])); else if (g.x != null) d = Math.min(d, dSite([g.x, g.y])); else if (g.points) for (const p of g.points) d = Math.min(d, dSite(p)); }
          const by = [...new Set(((S && S.by) || []).map(String))].join(', ');
          return { n, d, by, t: SVCN[c] + ': ' + (n ? n + ' feature' + (n > 1 ? 's' : '') + ' in the map area' + (by ? ' (' + by + ')' : '') + (d < 1e17 ? (d < 0.5 ? '; one is on the site' : '; the nearest is about ' + Math.round(d) + ' m from the site') : '') : (S && S.failed ? 'could not be fetched' : 'no public data here')) + '.' };
        };
        const SV = {}; for (const c of SP.UG_ORDER) SV[c] = svcSum(c);
        const fam = window.__floodFam && FR.found ? window.__floodFam(FR.found) : [];
        const ringA = P => { let a = 0; for (let i = 0, n = P.length; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };
        // page: the locality plan, the site, the services
        if (lm) mapPage('Locality plan', lm, Object.assign({}, dO, { planType: 'locality', repBox: MAP, textScale: 0.45, legend: false, infoBox: false, noteOver: {}, userNotes: [], shapes: [] }), [['', 'The site in its neighbourhood, on a street map.']]);
        mapPage('The site', rm, mo({ contours: true, contLabels: true }), [['Site', items.filter(r => /^(SITE AREA|PLANNING ZONE|LOCAL COUNCIL|EASEMENTS)$/.test(r[0])).map(r => r[0].charAt(0) + r[0].slice(1).toLowerCase() + ': ' + r[1]).join('\n')]]);
        mapPage('Existing services', rm, mo({ redSite: true, services: Object.assign({}, NOSVC, ...SP.UG_ORDER.map(c => ({ [c]: true }))), connNotes: true, svcLabels: true }), [['Services round the site', SP.UG_ORDER.map(c => SV[c].t).join('\n')], ['', 'Existing services are indicative only, from the authorities\' open data: confirm them with a Before You Dig Australia (BYDA) enquiry and a survey before relying on them.']]);
        for (const [c, nm] of [['sewer', 'Sewer'], ['water', 'Water'], ['storm', 'Stormwater'], ['power', 'Electrical']]) {
          const cs = c === 'power' ? ['power', 'ohpower'] : [c]; if (!cs.some(x => SV[x].n)) continue;
          mapPage('Existing services – ' + nm, rm, mo({ redSite: true, services: Object.assign({}, NOSVC, ...cs.map(x => ({ [x]: true }))), connNotes: c === 'water', svcLabels: true }), [[nm, cs.map(x => SV[x].t).join('\n')]]);
        }
        // a page for each planning overlay over the site
        const ovPages = SP.POVL_T.filter(T => onSite[T.k].length);
        for (const T of ovPages) { const d = rm.povl[T.k];
          mapPage('Planning overlay – ' + T.label.replace(/\s*\(.*\)\s*$/, ''), rm, mo({ povl: { [T.k]: true } }), [['Over the site', onSite[T.k].join('\n')], ['Source', ([...new Set((d.by || []).map(String))].join(', ') || 'Council open data') + '. Indicative only: confirm with the council\'s planning scheme mapping.']]); }
        // a page for each flood study that covers the site
        for (const st of FR.studies || []) {
          if (window.__floodPage) window.__floodPage(rm, st, FR.D);
          mapPage('Flood study – ' + st.short, rm, Object.assign(mo(), { _keepFlood: true }), [['Study', st.name + (st.L && st.L.evLabel ? ' – ' + st.L.evLabel : '') + ', existing floodplain, depth of water'], ['On the site', st.line.charAt(0).toUpperCase() + st.line.slice(1) + '.'], ['Source', 'Brisbane City Council flood study results (open data, CC BY 4.0). Indicative only: get a FloodWise Property Report and the council\'s flood levels before relying on them.']]);
        }
        rm.flood = null;
        // the external catchments
        if (em && ext.length) {
          const tot = ext.reduce((a, s) => a + ringA(s.pts), 0);
          mapPage('External catchments', em, mo({ shapes: ext, drainCats: true, contours: true }), [['Catchments draining onto the site', ext.map(s => (s.name || 'Catchment') + ': ' + (ringA(s.pts) / 1e4).toFixed(3) + ' ha' + (s.fi != null && s.fi !== '' ? ', fraction impervious ' + (+s.fi).toFixed(2) : '')).join('\n') + '\nTotal ' + (tot / 1e4).toFixed(3) + ' ha.'], ['', 'Worked out from the contours for this report (External catchments to the site): indicative only. They are kept on the project, on the DRAINAGE CATCHMENTS layer.']]);
        }
        // the summary at the front (it can run onto a second page)
        const sum = [];
        sum.push({ big: (items.find(r => r[0] === 'SITE ADDRESS') || ['', ''])[1] || (state.rec.address || '') });
        sum.push({ h: 'Site details' }); for (const [k, v] of items) sum.push({ kv: [k, v] });
        sum.push({ h: 'What affects the site' });
        sum.push({ kv: ['PLANNING OVERLAYS', site.length ? site.join('; ') : 'None of the planning overlays mapped for this council area cover the site (coverage varies by council: check the planning scheme).'] });
        const inBne = !!(window.__floodBrisbane && window.__floodBrisbane());
        sum.push({ kv: ['FLOOD STUDIES', inBne ? ((FR.studies || []).length ? FR.studies.map(s => s.short + ': ' + s.line).join('\n') : 'No council flood study covers the site.') : 'Flood study results are published by Brisbane City Council only' + (rm.subject.lga ? '; this site is in ' + String(rm.subject.lga).trim() + '.' : '.')] });
        if (fam.length) sum.push({ kv: ['COUNCIL FLOOD LEVELS', fam.map(f => 'Lot ' + f.lot + ': ' + f.lines.join('; ')).join('\n')] });
        sum.push({ kv: ['SERVICES', SP.UG_ORDER.map(c => SV[c].t).join('\n')] });
        sum.push({ kv: ['EXTERNAL CATCHMENTS', ext.length ? ext.length + ' catchment' + (ext.length > 1 ? 's' : '') + ' draining onto the site, ' + (ext.reduce((a, s) => a + ringA(s.pts), 0) / 1e4).toFixed(3) + ' ha in all.' : hasC ? 'No land outside the site drains onto it (from the contours).' : 'Not worked out: there are no contours for this site.'] });
        sum.push({ h: 'Contents' }); sum.push({ contents: true });
        // lay the summary out over as many pages as it takes
        const sumPages = []; let cur = { title: 'Site summary', body: [] }, y = MY; sumPages.push(cur);
        const need = h => { if (y + h > 279) { cur = { title: 'Site summary (continued)', body: [] }; sumPages.push(cur); y = MY; } };
        const mapList = () => pages.map((p, i) => [p.title, i]);
        for (const b of sum) {
          if (b.big) { const L = wrapT(b.big, 6, 190, true); need(L.length * 7 + 8); L.forEach((ln, i) => cur.body.push(`<text x="${MX}" y="${n2(y + 5 + i * 7)}" font-size="6" font-weight="700">${X(ln)}</text>`)); y += L.length * 7 + 2;
            cur.body.push(`<text x="${MX}" y="${n2(y + 3)}" font-size="2.6" fill="#444">Prepared ${X(new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }))} with Groundwork, from public open data.</text>`); y += 8; continue; }
          if (b.h) { need(10); cur.body.push(`<text x="${MX}" y="${n2(y + 4)}" font-size="3.4" font-weight="700" fill="${ACCT}">${X(b.h.toUpperCase())}</text><line x1="${MX}" y1="${n2(y + 5.4)}" x2="200" y2="${n2(y + 5.4)}" stroke="#000" stroke-width="0.2"/>`); y += 8; continue; }
          if (b.kv) { const L = wrapT(String(b.kv[1]), 2.55, 136), lk = wrapT(String(b.kv[0]).toUpperCase(), 2.2, 50, true), h = Math.max(L.length, lk.length) * 3.3 + 1.4; need(h);
            lk.forEach((ln, i) => cur.body.push(`<text x="${MX}" y="${n2(y + 2.6 + i * 3.3)}" font-size="2.2" font-weight="700" fill="#333">${X(ln)}</text>`)); L.forEach((ln, i) => cur.body.push(`<text x="64" y="${n2(y + 2.6 + i * 3.3)}" font-size="2.55">${X(ln)}</text>`));
            y += h; cur.body.push(`<line x1="${MX}" y1="${n2(y - 0.7)}" x2="200" y2="${n2(y - 0.7)}" stroke="#bbb" stroke-width="0.12"/>`); continue; }
          if (b.contents) { const L = mapList(); need(L.length * 3.6 + 2); cur._contents = { y, list: L }; y += L.length * 3.6 + 2; }
        }
        // the map pages' notes, under each legend (a page whose notes do not fit runs on into a text page after it)
        const all = [];
        for (const sp of sumPages) all.push(sp);
        for (const p of pages) {
          all.push(p); let yy = p.y, pg = p;
          for (const [h, t] of p.notes) { const L = wrapT(t, 2.55, 190); const hh = (h ? 4.2 : 0) + L.length * 3.4 + 2;
            if (yy + hh > 279) { pg = { title: p.title + ' (continued)', body: [] }; all.push(pg); yy = MY; }
            if (h) { pg.body.push(`<text x="${MX}" y="${n2(yy + 2.8)}" font-size="2.8" font-weight="700" fill="${ACCT}">${X(h.toUpperCase())}</text>`); yy += 4.2; }
            L.forEach((ln, i) => pg.body.push(`<text x="${MX}" y="${n2(yy + 2.6 + i * 3.4)}" font-size="2.55">${X(ln)}</text>`)); yy += L.length * 3.4 + 2; }
        }
        // the contents, now that the page numbers are known
        for (const sp of sumPages) if (sp._contents) { const C = sp._contents; C.list.forEach(([t], i) => { const pn = all.indexOf(pages[i]) + 1;
          sp.body.push(`<text x="${MX}" y="${n2(C.y + 2.6 + i * 3.6)}" font-size="2.55">${X(t)}</text><text x="200" y="${n2(C.y + 2.6 + i * 3.6)}" font-size="2.55" text-anchor="end">${pn}</text>`); }); }
        const addr = (items.find(r => r[0] === 'SITE ADDRESS') || ['', ''])[1], lot = (items.find(r => r[0] === 'LOT ON PLAN') || ['', ''])[1], N = all.length;
        const svgs = all.map((p, i) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 210 297" width="210mm" height="297mm" font-family="Arial, Helvetica, sans-serif"><rect width="210" height="297" fill="#fff"/>`
          + `<rect x="${MX}" y="10" width="1.6" height="14" fill="${ACC}"/><text x="14" y="14.2" font-size="2.6" font-weight="700" fill="${ACCT}">SITE REPORT</text><text x="14" y="21.4" font-size="5" font-weight="700">${X(p.title.length > 62 ? p.title.slice(0, 60) + '…' : p.title)}</text>`
          + `<text x="200" y="14.2" font-size="2.6" font-weight="700" text-anchor="end">${X(String(addr).slice(0, 70))}</text><text x="200" y="18.4" font-size="2.3" text-anchor="end" fill="#444">${X(lot)}</text>`
          + `<line x1="${MX}" y1="25.6" x2="200" y2="25.6" stroke="#000" stroke-width="0.35"/>` + p.body.join('')
          + `<line x1="${MX}" y1="283.4" x2="200" y2="283.4" stroke="#000" stroke-width="0.2"/><text x="${MX}" y="287" font-size="2.2">${APPN} v1.0 · Developed by James Blyth using Claude.</text><text x="200" y="287" font-size="2.2" text-anchor="end">Page ${i + 1} of ${N}</text>`
          + `<text x="${MX}" y="290.6" font-size="1.9" fill="#555">Indicative only, from public open data (Queensland Government, councils and authorities): confirm with the authorities, a survey and a BYDA enquiry before relying on it.</text></svg>`);
        say('Site report – making the PDF (' + N + ' pages)…');
        const bytes = await SP.svgToPdf(svgs, window.SP_PDFDATA, { DOMParser: window.DOMParser, deflate, pngToRaw, meta: { title: 'Site report – ' + addr } });
        download(new Blob([bytes], { type: 'application/pdf' }), fileBase() + '_Site_report.pdf');
        setStatus('Site report saved: ' + N + ' A4 pages – the site details, ' + [lm ? 'the locality plan' : '', 'the services', ovPages.length ? ovPages.length + ' planning overlay' + (ovPages.length > 1 ? 's' : '') : '', (FR.studies || []).length ? FR.studies.length + ' flood stud' + (FR.studies.length > 1 ? 'ies' : 'y') : '', ext.length ? 'the external catchments' : ''].filter(Boolean).join(', ') + '.', 'ok');
        if (window.__siteReportDone) window.__siteReportDone({ pages: all.map(p => p.title), svgs });
      } catch (e) { console.error(e); setStatus('The site report could not be made: ' + (e.message || e), 'err'); }
      finally { svcLoading = Math.max(0, svcLoading - 1); hideLoading(); setBusy(false); if (window.__msPg) window.__msPg(); render(); }
    }
    window.__siteReport = siteReport;
    $('dlMaps').onclick = async () => {
      if (!state.rec) { setStatus('Search for an address first.', 'err'); return; }
      if (state.busy) { setStatus('The plan is still being drawn – wait for it to finish, then try again.', 'warn'); return; }
      setBusy(true);
      try {
        const fmt = $('mapsFmt').value, files = await mapFiles(fmt);
        download(zipStore(files), fileBase() + '_infrastructure_maps_' + fmt + '.zip');
        setStatus('ZIP saved: all services, sewer, water and stormwater maps (' + fmt.toUpperCase() + ').', 'ok');
      } catch (e) { setStatus(e.message || String(e), 'err'); }
      finally { setBusy(false); if (window.__msPg) window.__msPg(); }
    };
    $('dlMapsLoc').onclick = async () => {   // the four infrastructure maps and the locality plan, in one ZIP
      if (!state.rec) { setStatus('Search for an address first.', 'err'); return; }
      if (state.busy) { setStatus('The plan is still being drawn – wait for it to finish, then try again.', 'warn'); return; }
      setBusy(true);
      try {
        const fmt = $('mapsFmt').value, files = await mapFiles(fmt);
        setStatus('Creating the locality plan…'); files.push(await localityFile(fmt));
        download(zipStore(files), fileBase() + '_maps_and_locality_' + fmt + '.zip');
        setStatus('ZIP saved: all services, sewer, water and stormwater maps and the locality plan (' + fmt.toUpperCase() + (fmt === 'dxf' ? '; the locality plan is a street map, so it is a PDF' : '') + ').', 'ok');
      } catch (e) { setStatus(e.message || String(e), 'err'); }
      finally { setBusy(false); if (window.__msPg) window.__msPg(); }
    };
    const dlCad = async asDwg => { if (msNoSheet()) { window.__dxfAerOnce = false; return; }
      try {
        const cs = $('dxfCoords') ? $('dxfCoords').value : 'mga', lov = cs !== 'mga' ? (state.ovs || []).find(v => String(v.id) === cs && v.T) : null;
        if (cs !== 'mga' && !lov) { setStatus('That overlay is no longer on the plan: pick the coordinates again.', 'warn'); return; }
        const k = state.sheet, det = k > 0 && !state.model.locality && !secOf(k) && !drnLsOf(k) ? state.details[k - 1] : null;   // a detail plan sheet: its own window and scale
        if (k > 0 && !det) { setStatus('A section sheet has no plan to put in a DXF: download it as a PDF or JPG.', 'warn'); return; }
        const o2 = det ? SP.detailOpts(drawOpts()) : drawOpts(); if (lov) o2.localDatum = { T: lov.T, name: lov.name || 'overlay' };
        const aer = ($('dxfAerial').checked || window.__dxfAerOnce) ? await aerialFiles(lov ? lov.T : null) : null; if (aer && aer.meta && !lov) o2.aerialImg = aer.meta;   // (in MGA the aerial goes into the DXF too, as an attached image)
        const dxf = SP.buildDXF(det ? SP.detailModel(state.model, det, k, state.details.length) : state.model, o2), tag = lov ? '_local' : '', how = lov ? 'in the local coordinates of ' + (lov.name || 'the overlay') + ' (its own datum, from fitting it to the site)' : 'georeferenced: GDA2020 MGA, real-world coordinates in metres, north up';
        let cad = null; const ext = asDwg ? '.dwg' : '.dxf', KIND = asDwg ? 'DWG' : 'DXF';
        if (asDwg) { setStatus('Creating DWG…'); cad = (await window.DwgBridge.dxfToDwg(dxf)).bytes; }   // the DXF, written as a DWG (2018 format)
        if (!aer) { download(asDwg ? new Blob([cad], { type: 'application/acad' }) : new Blob([dxf], { type: 'application/dxf' }), fileBase() + tag + ext); setStatus(KIND + ' saved (' + how + ', no aerial).', 'ok'); return; }
        setStatus('Creating ZIP…');
        const files = [{ name: fileBase() + tag + ext, data: asDwg ? cad : new TextEncoder().encode(dxf) }, ...aer];
        download(zipStore(files), fileBase() + tag + '_' + ext.slice(1) + '_aerial.zip'); setStatus('ZIP saved: ' + KIND + ' + aerial with its world file (' + how + (o2.aerialImg ? '; the aerial is attached in the ' + KIND + ', under the linework – keep the JPG beside the ' + KIND : '') + ').', 'ok');
      } catch (e) { setStatus((asDwg ? 'The DWG could not be made: ' : '') + (e.message || e), 'err'); }
    };
    $('dlDxf').onclick = () => dlCad(false); if ($('dlDwg')) $('dlDwg').onclick = () => dlCad(true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.__SPState = state;
})();

