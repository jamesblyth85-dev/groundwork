// ==============================================================================================================
// app/14-settings-file.js – (inside init) Settings files: saving and loading the settings on their own.
// ==============================================================================================================
    const SET_SKIP = new Set(['uiMode', 'srcUrl', 'dRot', 'dUn', 'dAu', 'addr', 'addr2', 'noteTxt', 'setFile', 'scale', 'scaleCustom', 'epoch', 'ovShow', 'ovTr', 'ovNoHatch', 'ovNoText', 'ovForceCol', 'ovCol', 'ovContShow', 'ovContForce', 'ovContCol', 'ovContUnit', 'ovContUse', 'ovRot', 'ovScale', 'ovPage']);
    function settingsData() {
      const controls = {};
      document.querySelectorAll('input[id], select[id], textarea[id]').forEach(el => { if (SET_SKIP.has(el.id) || el.type === 'file') return; controls[el.id] = el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value; });
      if (window.__layKeep) window.__layKeep();
      return { app: APPN, kind: APP_EXT.slice(1), format: 2, saved: new Date().toISOString(), from: APPN === 'Sandpit' ? state.fromGwk || null : undefined, fromSpt: APPN === 'Groundwork' ? state.fromSpt || null : undefined, layouts: { list: (state.layouts || []).map(L => ({ id: L.id, name: L.name || '', snap: L.snap || null })), lay: state.lay || 0, ms: MS_ON ? !!state.ms : undefined, msSnap: MS_ON && state.msL && state.msL.snap ? state.msL.snap : undefined },
        site: { address: $('addr').value, rec: state.rec || null, extra: state.extra || [] },
        view: { scale: $('scale').value, customScale, epoch: $('epoch').value, preset: state.preset, frame: state.frame, planType: state.planType, sideTable: !!state.sideTable, ts: state.ts, viewOff: state.viewOff, addrEdited: !!state.addrEdited },
        overlay: window.__ovSave ? window.__ovSave() : null, surfaces: window.__surfSave ? window.__surfSave() : null,
        work: { srcCustom: state.srcCustom && state.srcCustom.length ? state.srcCustom : undefined, mlayers: state.mlayers, curLayer: state.curLayer, markupsOn: state.markupsOn !== false, styleDef: state.styleDef || {}, noteDef: state.noteDef || {}, titleBlock: state.customTB || null, details: state.details, sections: state.sections || [], design: window.__designSave ? window.__designSave() : null, drn: state.drn || null, rat: { ifd: state.ifd || null, aep: $('dnAep') ? $('dnAep').value : null, tc: $('dnTc') ? $('dnTc').value : null, c10p: $('dnC10p') ? $('dnC10p').value : null, uplift: $('dnUplift') ? $('dnUplift').value : null, dmin: $('dnDmin') ? $('dnDmin').value : null, fric: $('dnFric') ? $('dnFric').value : null, dx: Object.fromEntries(['dxFamF', 'dxSizeF', 'dxFamK', 'dxSizeK', 'dxTypeC', 'dxTypeP', 'dxTcPa', 'dxPond', 'dxSafeMin', 'dxSafeMaj'].filter(k => $(k)).map(k => [k, $(k).value])), n: Object.fromEntries(SP.PIPE_MAT.filter(mt => $('dnN_' + mt)).map(mt => [mt, $('dnN_' + mt).value])) }, shapes: state.shapes, shapeSeq: state.shapeSeq, surfs: state.surfs || [], surfCur: state.surfCur || null, surfSeq: state.surfSeq || 0, userNotes: state.userNotes, noteSeq: state.noteSeq, boxOver: state.boxOver, noteOver: state.noteOver, noteText: state.noteText, tipOver: state.tipOver, cfOp: state.cfOp != null ? state.cfOp : 100, numOff: state.numOff || {}, plotNames: state.plotNames || [], lotSvc: state.lotSvc || null, drnLs: state.drnLs || [], drnLsOff: state.drnLsOff || [], bldHide: !!state.bldHide, hoseOv: state.hoseOv },
        controls };
    }
    const projName = () => (fileBase().replace(/^SitePlan_/, '') || 'Site') + APP_EXT;
    async function saveSettings(opt) {   // the project file (.gwk for Groundwork, .spt for Sandpit): where the browser can, a Save As box to name it and choose the folder; otherwise a download. Gives the file name, or null if cancelled
      opt = opt || {}; const d = settingsData(), txt = JSON.stringify(d, null, 1), name = projName(), type = APPN === 'Sandpit' ? 'application/x-sandpit+json' : 'application/x-groundwork+json';
      const done = n => { state.projName = n; if (window.__siteChip) window.__siteChip(); setStatus(APPN + ' project saved: ' + n + '. Use File → Open project to open it again.', 'ok'); return n; };
      if (window.showSaveFilePicker && !opt.download) {
        try { const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: APPN + ' project', accept: { [type]: [APP_EXT] } }] }); const w = await h.createWritable(); await w.write(txt); await w.close(); return done(h.name); }
        catch (e) { if (e && e.name === 'AbortError') { setStatus('Not saved.', 'warn'); return null; } console.warn(e); }
      }
      download(new Blob([txt], { type: 'application/json' }), name); return done(name);
    }
    window.__projectSave = saveSettings; window.__projectData = settingsData; window.__projectName = projName;
    async function loadSettings(file) {   // a project file: Groundwork opens .gwk (and the older .json), Sandpit opens .spt and .gwk (a site from Groundwork)
      if (!file) return; let d; try { d = JSON.parse(await file.text()); } catch (e) { d = null; }
      return loadProject(d, file.name);
    }
    async function loadProject(d, name, via) {
      if (state.busy) { setStatus('Wait for the plan to finish drawing, then open the project again.', 'warn'); return false; }
      if (!d || !['Groundwork', 'Sandpit', 'iSITE', 'PBG Site Plan Generator'].includes(d.app) || !d.controls || !d.work || !d.view) { setStatus('That file is not a Groundwork or Sandpit project.', 'err'); return false; }
      if (APPN === 'Groundwork') state.fromSpt = d.app === 'Sandpit' ? { name: name || '', saved: d.saved || null } : d.fromSpt || null;
      if (APPN === 'Sandpit') state.fromGwk = d.app === 'Sandpit' ? d.from || null : { name: name || '', saved: d.saved || null, address: (d.site && (d.site.address || d.site.rec && d.site.rec.address)) || '' };
      state.projName = d.app === APPN ? name || '' : ''; if (window.__siteChip) window.__siteChip();
      const spIn = APPN === 'Groundwork' && ((d.work && Array.isArray(d.work.shapes) && d.work.shapes.some(SP.isSpShape)) || (d.work && d.work.drn && d.work.drn.pits && d.work.drn.pits.length) || (d.work && d.work.sections && d.work.sections.length));
      const loadMsg = t => (via === 'groundwork' ? 'Site received from Groundwork. ' : via === 'sandpit' ? 'Project received from Sandpit. ' : d.app === 'Groundwork' && APPN === 'Sandpit' ? 'Groundwork site opened: the concept design carries on from it (save it as a Sandpit project, .spt). ' : d.app === 'Sandpit' && APPN === 'Groundwork' ? 'Sandpit project opened. ' : 'Project opened. ') + (spIn ? 'Its concept work is shown read only: change it in Sandpit (Push to Sandpit). ' : '') + t;
      const C = d.controls, V = d.view, W = d.work, rec = d.site && d.site.rec, sameSite = !!(rec && state.rec && state.model && (state.rec.lotplan || state.rec.address) === (rec.lotplan || rec.address));
      for (const id of Object.keys(C)) { const el = $(id); if (!el || SET_SKIP.has(id) || el.type === 'file') continue; if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!C[id]; else if (el.tagName === 'SELECT') { if ([...el.options].some(o => o.value === String(C[id]))) el.value = String(C[id]); } else el.value = C[id]; }
      if ([...$('scale').options].some(o => o.value === String(V.scale))) $('scale').value = String(V.scale); setCustom(V.customScale || '');
      state.frame = FRAME_IDS[V.frame] ? V.frame : 'pbg'; state.preset = PRESETS[V.preset] ? V.preset : 'concept'; state.planType = V.planType || planTypeOf(PRESETS[state.preset]); state.sideTable = !!V.sideTable; state.ts = Math.min(2.5, Math.max(0.5, +V.ts || 1)); state.viewOff = Array.isArray(V.viewOff) ? V.viewOff : [0, 0]; state.addrEdited = !!V.addrEdited;
      useTitleBlock(W.titleBlock && W.titleBlock.prims ? W.titleBlock : null, true); state.styleDef = W.styleDef && typeof W.styleDef === 'object' ? W.styleDef : {};
      if (Array.isArray(W.srcCustom) && window.__srcLoad) window.__srcLoad(W.srcCustom);   // your own data sources come with the project
      state.mlayers = Array.isArray(W.mlayers) && W.mlayers.length ? W.mlayers : [{ id: 'm0', name: 'MARKUP', on: true }]; state.curLayer = state.mlayers.some(l => l.id === W.curLayer) ? W.curLayer : state.mlayers[0].id; state.markupsOn = W.markupsOn !== false; if (window.__renderMl) window.__renderMl(); if (W.noteDef && typeof W.noteDef === 'object') state.noteDef = W.noteDef; state.details = Array.isArray(W.details) ? W.details : []; state.drn = W.drn && Array.isArray(W.drn.pits) ? W.drn : { pits: [], pipes: [], seq: 1 }; state.sections = Array.isArray(W.sections) ? W.sections : []; state.selSec = null; if (window.__designLoad) window.__designLoad(W.design || null); { const RT = W.rat || {}; state.ifd = RT.ifd && Array.isArray(RT.ifd.durs) ? RT.ifd : null; for (const [id, k] of [['dnTc', 'tc'], ['dnC10p', 'c10p'], ['dnUplift', 'uplift'], ['dnDmin', 'dmin'], ['dnFric', 'fric']]) if ($(id) && RT[k] != null) $(id).value = RT[k]; if (RT.dx) for (const k in RT.dx) if ($(k) && RT.dx[k] != null) $(k).value = RT.dx[k]; if (RT.n) for (const mt in RT.n) if ($('dnN_' + mt) && RT.n[mt] != null && RT.n[mt] !== '') $('dnN_' + mt).value = RT.n[mt]; if (window.__ifdUi) window.__ifdUi(); if ($('dnAep') && RT.aep != null && [...$('dnAep').options].some(o => o.value === String(RT.aep))) $('dnAep').value = String(RT.aep); } state.selDrn = null; state.sheet = 0; state.selNote = null; state.shapes = Array.isArray(W.shapes) ? W.shapes : []; state.shapeSeq = Math.max(+W.shapeSeq || 1, ...state.shapes.map(x => (+x.id || 0) + 1)); for (const x of state.shapes) if (x && x.cat && x.bldImp == null && SP.catKind(x) === 'ext') x.bldImp = -1;   /* external catchments saved before their building outlines came in by themselves: left as they were (right-click one to bring them in) */ state.userNotes = Array.isArray(W.userNotes) ? W.userNotes : []; state.noteSeq = Math.max(+W.noteSeq || 1, ...state.userNotes.map(x => (+x.id || 0) + 1));
      if (d.layouts && Array.isArray(d.layouts.list) && (d.layouts.list.length || MS_ON)) { state.layouts = d.layouts.list.map(L => ({ id: L.id || 'L' + Math.random().toString(36).slice(2, 8), name: L.name || '', snap: L.snap || null })); state.lay = Math.min(Math.max(0, +d.layouts.lay || 0), Math.max(0, state.layouts.length - 1)); }
      else { state.layouts = [{ id: 'L' + Date.now().toString(36), name: '' }]; state.lay = 0; }
      if (MS_ON) {   // Groundwork opens in model space: the model space saved with the project, or (an older project, or one from Sandpit) one like its first sheet with the overlays off
        const L0 = state.layouts[state.lay], saved = d.layouts && d.layouts.msSnap;
        if (L0 && !L0.snap && !(d.layouts && d.layouts.ms)) L0.snap = layGrab();   // (the controls in the file are the layout sheet's)
        state.msL = { id: 'MS', name: 'Model space', snap: saved || null }; state.ms = true; state._msPlan = null;
        if (!saved) state.msL.snap = msBase();
        if (!(d.layouts && d.layouts.ms) || !saved) layPut(state.msL.snap); msBody();
      }
      state.boxOver = W.boxOver || {}; state.noteOver = W.noteOver || {}; state.noteText = W.noteText || {}; state.tipOver = W.tipOver || {}; state.numOff = W.numOff || {}; state.cfOp = W.cfOp != null ? +W.cfOp : 100; if (window.__cfOpUi) window.__cfOpUi(); state.plotNames = W.plotNames || []; state.lotSvc = W.lotSvc || null; state.drnLs = W.drnLs || []; state.drnLsOff = Array.isArray(W.drnLsOff) ? W.drnLsOff : []; state.surfs = Array.isArray(W.surfs) ? W.surfs : []; state.surfCur = W.surfCur || null; state.surfSeq = +W.surfSeq || 0; state.bldHide = !!W.bldHide; state.hoseOv = W.hoseOv || {}; state.sel = null; state.tipIdx = 0;
      if (window.__undoClear) window.__undoClear(); if (window.__setTool) window.__setTool(null);
      if (window.__ovLoad) await window.__ovLoad(d.overlay || null); if (window.__surfLoad && d.surfaces) window.__surfLoad(d.surfaces);   // the proposed site plan comes back with the project
      $('opVal').textContent = $('opacity').value + '%'; $('dFaVal').textContent = $('dFa').value + '%'; if ($('setNorthVal')) $('setNorthVal').textContent = $('setNorthK').value + '%'; if ($('setFlowDVal')) $('setFlowDVal').textContent = $('setFlowD').value + '%'; syncSvcAll(); updNudge(); syncScaleUI(); markPreset();
      if (sameSite) {
        if ([...$('epoch').options].some(o => o.value === String(V.epoch))) $('epoch').value = String(V.epoch);
        state.keepSettings = true; setStatus(loadMsg('Redrawing…')); queueRedraw(0); return true;
      }
      if (rec) {   // another site (or none yet): draw it, then everything is put back
        state.extra = Array.isArray(d.site.extra) ? d.site.extra : []; renderExtra(); $('addr').value = d.site.address || rec.address || ''; state.picked = null; state.keepSettings = true; state.pendingEpoch = V.epoch || null;
        setStatus(loadMsg('Drawing ' + (rec.address || 'the site') + '…')); run(rec); return true;
      }
      setStatus('Project loaded (the file has no site in it' + (APPN === 'Sandpit' ? ': open a site from Groundwork).' : ', so search for an address to draw the plan).'), 'ok'); if (state.model) queueRedraw(0); return true;
    }
    $('saveSet').onclick = () => saveSettings(); $('loadSet').onclick = () => $('setFile').click(); window.__projectLoad = loadProject;
    $('setFile').accept = APPN === 'Sandpit' ? '.spt,.gwk,.json' : '.gwk,.json';
    $('setFile').onchange = () => { const f = $('setFile').files[0]; $('setFile').value = ''; loadSettings(f); };
    $('panReset').onclick = () => { const was = state.viewOff[0] || state.viewOff[1]; $('panx').value = 0; $('pany').value = 0; state.viewOff = [0, 0]; updNudge(); if (was && state.rec) { setStatus('Redrawing…'); queueRedraw(0); } else render(); };
    $('showAerial').addEventListener('change', () => { renderSoon(); ensureAerial(); });
    ['numbers', 'showLotPlan', 'buildings', 'showLegend', 'showInfo', 'showDrainBox', 'redSite', 'locDist'].forEach(id => $(id) && $(id).addEventListener('change', () => renderSoon()));
    { const dbSync = () => { const off = !$('drainMode').checked; if ($('showDrainBox').disabled !== off) $('showDrainBox').disabled = off; $('showDrainBox').closest('label').classList.toggle('off', off); }; $('drainMode').addEventListener('change', dbSync); setInterval(dbSync, 500); dbSync(); }   // the box only exists with drainage catchments on
    Object.values(SVC_BOX).forEach(id => $(id).addEventListener('change', () => { syncSvcAll(); renderSoon('Updating services…'); ensureServices(); }));
    if ($('povlAll')) { $('povlAll').addEventListener('change', () => { for (const b of povlBoxes()) b.checked = $('povlAll').checked; if ($('povlAll').checked) state.povlOff = []; syncPovlAll(); povlAreasUi(); renderSoon(); });
      for (const b of povlBoxes()) b.addEventListener('change', () => { syncPovlAll(); povlAreasUi(); renderSoon(); }); }   // render asks for any theme not yet fetched
    if ($('povlFlood')) $('povlFlood').addEventListener('change', () => { const v = $('povlFlood').checked; for (const k of POVL_FLOOD) if ($('povl_' + k)) $('povl_' + k).checked = v;   // every flood overlay (and every flood area) on, or all off
      state.povlOff = (state.povlOff || []).filter(x => !POVL_FLOOD.includes(x.split('|')[0])); syncPovlAll(); povlAreasUi(); renderSoon(); if (v) { const g = $('povlFloodBody'); if (g) { g.hidden = false; const c = $('povlFloodTog'); if (c) c.setAttribute('aria-expanded', 'true'); } } });
    if ($('povlAllTog')) $('povlAllTog').addEventListener('click', () => {   // every overlay folded up, or all opened out (opened out to start with)
      const d = $('detPovl'), shut = !d.classList.contains('povlShut'); d.classList.toggle('povlShut', shut); const g = $('povlFloodBody'); if (g) g.hidden = shut; if ($('povlFloodTog')) $('povlFloodTog').setAttribute('aria-expanded', String(!shut)); $('povlAllTog').textContent = shut ? 'Expand all' : 'Collapse all'; });
    if ($('povlFloodTog')) { const tg = () => { const g = $('povlFloodBody'), o = g.hidden; g.hidden = !o; $('povlFloodTog').setAttribute('aria-expanded', String(o)); }; $('povlFloodTog').addEventListener('click', tg); if ($('povlFloodLbl')) $('povlFloodLbl').addEventListener('click', tg); }
    $('svcAll').addEventListener('change', () => { Object.values(SVC_BOX).forEach(id => { $(id).checked = $('svcAll').checked; }); syncSvcAll(); renderSoon('Updating services…'); ensureServices(); });
    // scale: select, custom box and slider (a change redraws, because the map data depends on the scale)
    $('scDown').onclick = () => stepScale(-1); $('scUp').onclick = () => stepScale(1);
    $('locBase').addEventListener('change', () => { if (state.model && state.model.locality) { setStatus('Redrawing…'); queueRedraw(0); } });
    $('scale').addEventListener('change', () => {
      const v = $('scale').value, m = state.model;
      if (v === 'custom' && !customScale && m) setCustom(m.plan.D);
      else if (v && v !== 'custom') setCustom(v);
      else if (!v) setCustom('');
      commitScale();
    });
    // typing a custom scale does nothing until ENTER is pressed with a number in the box; leaving the box without Enter puts the current scale back
    $('scaleCustom').addEventListener('keydown', e => {
      if (e.key !== 'Enter') return; e.preventDefault();
      const raw = $('scaleCustom').value.trim();
      if (!raw) { $('scale').value = ''; setCustom(''); commitScale(); return; }
      const n = Math.round(+raw.replace(/[^0-9.]/g, ''));
      if (!(n >= 10)) { setStatus('Type a scale of 1:10 or larger, e.g. 350, then press Enter.', 'warn'); return; }
      const nn = Math.min(n, 25000); $('scale').value = 'custom'; setCustom(nn); commitScale();
    });
    $('scaleCustom').addEventListener('blur', () => { $('scaleCustom').value = $('scale').value === 'custom' ? customScale : ($('scale').value || ''); });
    // everything that changes the layout redraws by itself (typed values wait for a short pause; a redraw that is already running is repeated once it finishes)
    $('orient').addEventListener('change', () => queueRedraw(0));
    $('contours').addEventListener('change', () => queueRedraw(0));
    $('epoch').addEventListener('change', () => queueRedraw(0));
    $('rotation').addEventListener('input', () => queueRedraw(900));
    $('rotation').addEventListener('change', () => queueRedraw(0));
    $('rotation').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('rotation').blur(); } });
    $('svcLabels').addEventListener('change', () => renderSoon());
    if ($('svcFlowArr')) $('svcFlowArr').addEventListener('change', () => renderSoon('Updating the flow arrows…'));
    $('svcExt').addEventListener('change', () => { $('detailMode').checked = $('svcExt').checked; renderSoon('Updating service labels…'); });
    $('connNotes').addEventListener('change', () => renderSoon('Updating connection notes…'));
    $('hydAn').addEventListener('change', () => { if (state.model && state.model.hose && state.model.hose.failed) state.model.hose = null; renderSoon('Updating hydrant coverage check…'); });
    for (const k of Object.keys(PRESET_IDS)) $(PRESET_IDS[k]).onclick = () => applyPreset(k);
    for (const k of Object.keys(FRAME_IDS)) $(FRAME_IDS[k]).onclick = () => setFrame(k);

    $('tsDown').onclick = () => setTextScale(state.ts - 0.1); $('tsUp').onclick = () => setTextScale(state.ts + 0.1);
    markPreset();
    // building outline nudge sliders (live: move the group in the preview without redrawing)
    ['bx', 'by', 'bsc', 'brot'].forEach(id => $(id).addEventListener('input', () => {
      updNudge(); const m = state.model, g = document.getElementById('bldg');
      if (m && g) g.setAttribute('transform', SP.bldgTransform([+$('bx').value, +$('by').value], +$('bsc').value / 100, +$('brot').value, m.plan.D, [+g.getAttribute('data-px'), +g.getAttribute('data-py')]));
    }));
    // aerial-only slide (live: moves just the picture in the preview)
    ['aerx', 'aery'].forEach(id => $(id).addEventListener('input', () => { updNudge(); const m = state.model, g = document.getElementById('aerial'); if (m && g) { const k = 1000 / m.plan.D; g.setAttribute('transform', 'translate(' + (+$('aerx').value * k).toFixed(2) + ' ' + (-$('aery').value * k).toFixed(2) + ') ' + g.getAttribute('data-rot')); } }));
    // Move aerial: drag the plan to slide the aerial photo only (the linework stays where it is)
    (function () {
      const plan = $('plan'), btn = $('aerMove'); let on = false, drag = null;
      const g0 = () => document.getElementById('aerial');
      const setOn = v => {
        if (v && !(state.model && !state.model.locality && $('showAerial').checked && g0())) { setStatus('Switch on the aerial photo (and wait for it to load) to move it.', 'warn'); v = false; }
        on = v; btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on ? 'true' : 'false'); plan.classList.toggle('aermode', on); if (!on) { drag = null; plan.classList.remove('dragging'); }
        else { if (window.__setTool) window.__setTool(null); if (window.__setPanMode) window.__setPanMode(false); if (window.__setOvMode) window.__setOvMode(null); setStatus('Move aerial: drag the plan to slide the aerial photo under the linework. Click Move aerial again (or press Esc) to finish.'); }
      };
      window.__setAerMode = setOn; btn.onclick = () => { setOn(!on); btn.blur(); };
      window.__aerBtn = m => { const can = !!(m && !m.locality && $('showAerial').checked); btn.disabled = !can; if (!can && on) setOn(false); };
      plan.addEventListener('pointerdown', e => {
        if (!on || state.busy || !state.model || (e.button && e.button !== 0)) return;
        if (e.target.closest && e.target.closest('.cn, .pbx, .catlh, .tbf, .cfi, .cnm')) return;
        const svg = plan.querySelector('svg'), g = g0(); if (!svg || !g) return; e.preventDefault();
        try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal; drag = { x: e.clientX, y: e.clientY, k: vb.width / r.width, dx: 0, dy: 0, id: e.pointerId }; plan.classList.add('dragging');
      }, true);
      plan.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return; const g = g0(); if (!g) return; drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y;
        const k = 1000 / state.model.plan.D; g.setAttribute('transform', 'translate(' + (+$('aerx').value * k + drag.dx * drag.k).toFixed(2) + ' ' + (-$('aery').value * k + drag.dy * drag.k).toFixed(2) + ') ' + g.getAttribute('data-rot'));
      });
      const up = e => {
        if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; plan.classList.remove('dragging'); const m = state.model; if (!m) return;
        if (Math.hypot(d.dx, d.dy) < 3) return; const k = 1000 / m.plan.D, lim = +$('aerx').max || 15;   // the move in metres along the page axes (+y up)
        const clamp = v => Math.max(-lim, Math.min(lim, v));
        $('aerx').value = clamp((+$('aerx').value || 0) + d.dx * d.k / k).toFixed(1); $('aery').value = clamp((+$('aery').value || 0) - d.dy * d.k / k).toFixed(1); updNudge(); renderSoon('Moving the aerial…');
      };
      plan.addEventListener('pointerup', up); plan.addEventListener('pointercancel', () => { drag = null; plan.classList.remove('dragging'); render(); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && on) setOn(false); });
    })();
