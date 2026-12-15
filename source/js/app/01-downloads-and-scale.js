// ==============================================================================================================
// app/01-downloads-and-scale.js – Stopping downloads, saving files to the computer, and the plan scale and text size controls.
// ==============================================================================================================
  // ---- Stop downloading (the top bar, while data is coming in): every request the page makes goes through here with a signal, so it can be called off. Stopping
  // aborts what is in flight and, for a couple of seconds, refuses new requests (so retries stop too); what has arrived stays, the loading box goes.
  const DL = { ctl: new AbortController(), live: new Map(), seq: 0, block: 0 };
  { const f0 = window.fetch.bind(window);
    window.fetch = (input, init) => {
      if (Date.now() < DL.block) return Promise.reject(new DOMException('Download stopped', 'AbortError'));
      init = Object.assign({}, init || {}); const outer = init.signal, ctl = DL.ctl;
      if (outer && outer !== ctl.signal) { if (outer.aborted) return Promise.reject(new DOMException('Download stopped', 'AbortError')); const both = new AbortController(); const ab = () => both.abort(); outer.addEventListener('abort', ab); ctl.signal.addEventListener('abort', ab); init.signal = both.signal; }
      else init.signal = ctl.signal;
      const id = ++DL.seq; DL.live.set(id, Date.now());
      return f0(input, init).finally(() => DL.live.delete(id));
    };
  }
  function stopDownloads() {
    DL.block = Date.now() + 2500; const c = DL.ctl; DL.ctl = new AbortController(); try { c.abort(); } catch (e) { /* (already) */ }
    DL.live.clear(); try { aerLiveClear(true); } catch (e) { /* (none) */ }
    svcLoading = 0; $('loading').classList.remove('on'); $('plan').classList.remove('updating');
    if (state.busy) { state.busy = false; $('go').disabled = false; $('go').textContent = 'Go'; }
    setStatus('Downloading stopped: what had arrived is kept. Redraw (or move the view) to try again.', 'warn');
    setTimeout(() => { try { if (state.model) render(); } catch (e) { console.warn(e); } }, 50);
  }
  window.__stopDownloads = stopDownloads;
  { const b = $('dlCancel'); if (b) b.onclick = stopDownloads; }
  setInterval(() => {   // the button shows while data is coming in: the loading box is up, the plan is being made, or a request has been going for more than two seconds
    const b = $('dlCancel'); if (!b) return; const now = Date.now(); let old = false; for (const t of DL.live.values()) if (now - t > 2000) { old = true; break; }
    const on = $('loading').classList.contains('on') || !!state.busy || old; if (b.hidden === on) b.hidden = !on;
  }, 300);
  function hideLoading() { if (svcLoading > 0) return; $('loading').classList.remove('on'); $('plan').classList.remove('updating'); }
  function setBusy(b) {
    state.busy = b; $('go').disabled = b; $('go').textContent = b ? 'Working…' : 'Go';
    if (b) showLoading(state.model ? 'Redrawing plan…' : 'Working…'); else if (!pendingRedraw) hideLoading();
    if (!b && state.wantView) setTimeout(viewWanted, 0);   // a sheet (or model space) picked while the plan was being drawn: opened now
  }
  // a sheet or model space picked while a plan is still being drawn: remembered (the last one picked wins), its tab shown as picked, and opened as soon as the drawing finishes
  function viewWant(w, label) { state.wantView = w; setStatus('Opening ' + label + ' as soon as the plan on screen is drawn…'); const bar = $('sheetTabs'); if (bar) for (const t of bar.querySelectorAll('.sTab')) t.classList.toggle('want', t.dataset.k === (w.ms ? 'MS' : w.lay != null ? 'L' + w.lay : String(w.sheet))); }
  async function viewWanted() {
    const w = state.wantView; if (!w || state.busy) return; state.wantView = null; for (const t of document.querySelectorAll('#sheetTabs .sTab.want')) t.classList.remove('want');
    try { if (w.ms) { await msGo(); } else if (w.lay != null) { await layGo(w.lay); } else if (w.sheet != null) { if (state.ms) { if (!(await layGo(state.lay, true))) return; } state.sheet = w.sheet; state.selNote = null; if (window.__setTool) window.__setTool(null); render(); } } catch (e) { console.error(e); }
    const V = window.__wsView; if (V && V.fitView && !state.ms) requestAnimationFrame(() => V.fitView());
  }
  // quick redraws (layer switches and similar) happen on the page itself: let the notice paint first, then draw
  // The legend, site details and catchments boxes must not cover the subject site. With an automatic scale, zoom out one standard step at a time until they have room.
  // Returns 'redraw' (a redraw has been queued), 'warn' (they still cover it and the scale is not ours to change) or '' (clear).
  function boxFit() {
    const m = state.model; if (!m || !m.boxClash || !isLayout()) return '';
    if (state.viewOff[0] || state.viewOff[1] || +$('panx').value || +$('pany').value) return '';   // the person has moved the layout themselves
    if (!scaleValue() && (state.zoomOut || 0) < 4 && m.plan.D < SP.SCALES[SP.SCALES.length - 1]) { state.zoomOut = (state.zoomOut || 0) + 1; state.clashLoop = true; setStatus('Making room for the information boxes…'); queueRedraw(0); return 'redraw'; }
    return 'warn';
  }
  function renderSoon(msg) {
    if (!state.model) { render(); return; }
    showLoading(msg || 'Updating plan…');
    const tok = ++renderTok;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (tok !== renderTok) return; try { render(); const r = boxFit(); if (r === 'warn') setStatus('Some of the information boxes cover part of the site at this scale: move them, or zoom out with the scale – button.', 'warn'); } finally { if (!state.busy && !pendingRedraw) hideLoading(); } }));
  }
  let renderTok = 0, pendingRedraw = false;

  // ---- scale controls: preset list, custom value and slider all stay in step
  // a typed custom scale only counts once Enter has been pressed (customScale holds the entered value); until then nothing redraws
  let customScale = '';
  const setCustom = n => { customScale = n ? String(n) : ''; $('scaleCustom').value = customScale; };
  function scaleValue() {
    const v = $('scale').value;
    if (v === 'custom') { const n = Math.round(+String(customScale).replace(/[^0-9.]/g, '')); return n >= 10 ? String(Math.min(n, 25000)) : ''; }
    return v;
  }
  function syncScaleUI() {
    const v = scaleValue(), m = state.model, live = msLiveD(), D = live || (v ? +v : (m ? m.plan.D : 0));
    $('scaleVal').textContent = D ? '1:' + D + (v || live !== (m && m.plan.D) ? '' : ' (auto)') : 'auto';
    if (live && v && document.activeElement !== $('scaleCustom')) $('scaleCustom').value = String(live);   // (shown only: the plan is drawn at it when the view settles)
  }
  // CAD files: DWG by default, a DXF when "as DXF instead" is ticked (or asked for by name). The DWG is built on the PBG civil template
  // (assets/pbg-civil-template.dwt, in #dwgTemplate): its drawing objects removed, its layers, styles, blocks, page setup and plot style kept,
  // and the drawing put into it, in the page by the acadrust engine (vendor/dwgkit.js, the engine in #dwgEngine; both loaded on first use).
  let dwgKitP = null, dwgTplP = null;
  const dwgKit = () => dwgKitP || (dwgKitP = DwgKit.load($('dwgEngine').textContent.trim()).catch(e => { dwgKitP = null; throw e; }));
  const dwgKitTpl = () => dwgTplP || (dwgTplP = dwgKit().then(async kit => { if ($('dwgTemplate')) await kit.setTemplate($('dwgTemplate').textContent); return kit; }).catch(e => { dwgTplP = null; throw e; }));
  const cadFmt = () => ($('cadDxf') && $('cadDxf').checked ? 'dxf' : 'dwg');
  async function cadFile(dxfText, fmt, layoutName) {   // -> { ext, data, type, note }
    if ((fmt || cadFmt()) === 'dxf') return { ext: 'dxf', data: new TextEncoder().encode(dxfText), type: 'application/dxf', note: '' };
    let kit, data, note = '';
    try { kit = await dwgKitTpl(); data = kit.dxfIntoTemplate(dxfText, String(layoutName || '').replace(/[<>\/":;?*|,=`]/g, '-').slice(0, 250)); }
    catch (e) { console.error(e); kit = await dwgKit(); data = kit.dxfToDwg(dxfText); note = ' (The PBG template could not be used, so this DWG is not on it: ' + (e.message || e) + '.)'; }   // (a drawing the merge cannot take still comes out, plain)
    const dr = (kit.lastLog && kit.lastLog.dropped) || [];
    return { ext: 'dwg', data, type: 'application/acad', note: note + (dr.length ? ' Not carried over into the DWG: ' + dr.join(', ') + '.' : '') };
  }
  async function saveCad(dxfText, base, layoutName) { const c = await cadFile(dxfText, null, layoutName); download(new Blob([c.data], { type: c.type }), base + '.' + c.ext); return c; }
  window.__scaleLive = () => { try { syncScaleUI(); } catch (e) { /* the page is still starting */ } };   // called as the view zooms
  let redrawTimer = null;
  function queueRedraw(delay) {
    clearTimeout(redrawTimer);
    if (state.rec) { pendingRedraw = true; showLoading('Redrawing plan…'); }
    redrawTimer = setTimeout(() => { pendingRedraw = false; if (!state.rec) { hideLoading(); return; } if (state.busy) state.again = true; else run(state.rec, true); }, delay);
  }
  function commitScale() { syncScaleUI(); queueRedraw(0); }
  window.__layIdle = async () => { for (let i = 0; i < 900; i++) { if (!state.busy && !pendingRedraw && !svcLoading && !(window.__floodBusy && window.__floodBusy())) break; await new Promise(r => setTimeout(r, 100)); } await new Promise(r => setTimeout(r, 120)); };   // the plan has finished drawing (and its services are in)
  // + / - jump to the next standard scale: + zooms in (smaller number after the 1:), - zooms out
  function stepScale(dir) {
    const m = state.model, cur = +(scaleValue() || (m && m.plan.D) || 0); if (!cur) return;
    const S = SP.SCALES; let nx = null;
    if (dir > 0) { for (let i = S.length - 1; i >= 0; i--) if (S[i] < cur - 0.5) { nx = S[i]; break; } } else nx = S.find(v => v > cur + 0.5);
    if (!nx) { setStatus('Already at the ' + (dir > 0 ? 'largest' : 'smallest') + ' standard scale (1:' + cur + ').', 'warn'); return; }
    $('scale').value = String(nx); setCustom(nx); commitScale();
  }
  function syncSvcAll() {
    const n = Object.values(SVC_BOX).filter(id => $(id).checked).length, t = Object.keys(SVC_BOX).length;
    $('svcAll').checked = n === t; $('svcAll').indeterminate = n > 0 && n < t;
  }
  function opts() {
    const o = {
      aerial: $('showAerial').checked, orient: $('orient').value, rotation: $('rotation').value.trim(), scale: scaleValue(), viewOff: state.viewOff.slice(),
      contours: $('contours').value, planType: state.planType, frame: state.frame, sideTable: state.sideTable, extra: state.extra.slice(), zoomOut: state.planType === 'map' ? 2 : (state.planType === 'sketch' || state.planType === 'clean') && !state.noFitSteps ? (state.zoomOut || 0) : 0   // service maps open two standard scales further out, to show the surrounding infrastructure
    };
    if (state.ms) { SP.PG.setModel(msPaperNow()); Object.assign(o, { planType: 'model', frame: 'none', sideTable: false, rotation: '0', orient: 'north', zoomOut: 0, msPaper: Object.assign({}, SP.PG.msPaper), msRing: state.msRing || 0 }); }   // model space: true north, no sheet
    return o;
  }
