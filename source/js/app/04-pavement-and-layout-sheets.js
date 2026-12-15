// ==============================================================================================================
// app/04-pavement-and-layout-sheets.js – Pavement from the aerial (on request) and the layout sheets: the sheet types (PRESETS), adding, copying and switching sheets.
// ==============================================================================================================
  // ---- pavement (driveways, carparks, paths) drawn automatically from the aerial: a first pass that only draws what is clear
  function pavRun() {
    const m = state.model; if (!m || m.locality) return { n: 0, reason: 'no site' };
    const cv = fetchImagery.lastFor === m ? fetchImagery.last : null, b = m.imgBBox; if (!cv || !b) return { n: 0, reason: 'the aerial photo is not loaded' };
    let id; try { id = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height); } catch (e) { return { n: 0, reason: 'the aerial photo could not be read' }; }
    const th = m.plan.theta, c = Math.cos(th), sn = Math.sin(th), a0 = +$('aerx').value || 0, a1 = +$('aery').value || 0;
    const img = { W: cv.width, H: cv.height, data: id.data, x0: b[0], y1: b[3], gx: (b[2] - b[0]) / cv.width, gy: (b[3] - b[1]) / cv.height, shift: [c * a0 - sn * a1, sn * a0 + c * a1] };
    const keep = state.shapes.filter(x => !(x.imp && x.auto && !x.touched)), extra = keep.filter(x => (x.struct || x.imp) && x.pts && x.pts.length >= 3).map(x => x.pts);   // buildings you drew, and pavement you drew or changed, are left alone
    let r; try { r = SP.pavDetect(img, m, { extraBld: extra }); } catch (e) { return { n: 0, reason: 'the aerial could not be interpreted' }; }
    const dropped = state.shapes.length - keep.length; state.shapes = keep;
    let tot = 0; for (const p of r.polys) { state.shapes.push({ id: state.shapeSeq++, type: 'polygon', pts: p.pts, col: 'red', w: 0.5, imp: true, auto: true }); tot += p.area; }
    m._pavDone = true; return { n: r.polys.length, area: tot, reason: r.diag.reason, dropped };
  }
  function pavMsg(r) {
    if (r.n) return 'Pavement from the aerial: ' + r.n + ' area' + (r.n === 1 ? '' : 's') + ' drawn (' + Math.round(r.area) + ' m²). It is only a first pass: check it against the photo, and use Edit pavement area to adjust or delete.';
    return 'No pavement drawn: ' + (r.reason || 'nothing on the aerial was clear enough') + '. Use the Pavement area tool to draw it.';
  }
  async function ensureAerial() {
    const m = state.model; if (!m || m.locality || !$('showAerial').checked || state.imageHref || state.busy || ulCan()) return;
    if (!m.epochs.length && !m.epochsTried) {   // the plan was drawn with the aerial off: find the imagery dates now
      m.epochsTried = true; try { m.epochs = await SP.getEpochs(m.subject); } catch (e) { setStatus('Could not list aerial imagery dates: ' + e.message, 'warn'); }
      if (state.model !== m) return; fillEpochs(m);
    }
    const ep = currentEpoch(); if (!ep) return;
    setBusy(true);
    try { const href = await fetchImagery(m, ep, (d, n) => setStatus('Fetching aerial imagery (' + ep.year + ') – ' + d + ' of ' + n + ' tiles…'), { live: aerLiveStart() }); aerLiveClear(true); await setImage(href); setStatus('Fitting the building outlines to the aerial…'); await new Promise(r => setTimeout(r, 30)); fitBuildings(m); setStatus('Done.', 'ok'); }
    catch (e) { setStatus('Could not fetch the aerial: ' + e.message, 'warn'); }
    finally { setBusy(false); }
    render();
  }
  // layout presets: each one just sets the display switches. The layout presets share one drawing extent, so changing between them (or the title block style) does not refetch anything;
  // the due diligence plan gives up a strip on the right for its table, so changing to or from it redraws. The maps and the locality plan have their own extents.
  const ALL_SVC = ['sewer', 'water', 'storm', 'power', 'ohpower', 'comms', 'gas'];
  const CFG_CONCEPT = { svc: ALL_SVC, conn: true, hyd: false, flow: false, lev: false, drain: false, ext: false };
  const CFG_DRAIN = { svc: ['storm'], conn: false, hyd: false, flow: true, lev: true, drain: true, ext: true };
  const CFG_EARTH = { svc: [], conn: false, hyd: false, flow: false, lev: false, drain: false, ext: false };
  const CFG_EXTC = { svc: ['storm'], conn: false, hyd: false, flow: true, lev: false, drain: true, ext: false };
  const CFG_MAP = { svc: [], conn: false, hyd: false, flow: false, lev: false, drain: false, ext: false };   // the overlay maps: no services, levels or flow – the overlays over the aerial
  const POVL_PLAN = ['coast', 'water', 'veg', 'fire', 'slide', 'acid', 'herit'];
  const CFG_EXSITE = { svc: ALL_SVC, conn: true, hyd: false, flow: false, lev: true, drain: true, ext: false };   // existing site plan: the site as it is – services, levels, flow, existing and external catchments
  const CFG_PRSITE = { svc: ALL_SVC, conn: true, hyd: false, flow: false, lev: false, drain: true, ext: false };   // proposed site plan: the proposed lots and services, proposed and external catchments
  const PRESETS = {
    dd: { type: 'layout', side: true, cfg: CFG_CONCEPT },                                      // concept services plan plus the site details table
    loc: { type: 'locality', loc: true },                                                     // locality plan: street map, subject site called out
    all: { type: 'map', svc: ALL_SVC },                                                        // infrastructure maps: image only
    sewer: { type: 'map', svc: ['sewer'] },
    water: { type: 'map', svc: ['water'] },
    storm: { type: 'map', svc: ['storm'] },
    concept: { type: 'layout', cfg: CFG_CONCEPT },
    drain: { type: 'layout', cfg: CFG_DRAIN },
    extc: { type: 'layout', cfg: CFG_EXTC, extFit: true },                                    // external catchments: worked out if there are none yet, and the plan zoomed out to show them all
    exsite: { type: 'layout', cfg: CFG_EXSITE, cont: true },   // (with the contours)
    prsite: { type: 'layout', cfg: CFG_PRSITE },
    earth: { type: 'layout', cfg: CFG_EARTH },
    povlmap: { type: 'layout', cfg: CFG_MAP, povl: POVL_PLAN, flood: 'off', cont: false },             // planning overlays map: every planning scheme overlay but the flood ones, over the aerial
    floodmap: { type: 'layout', cfg: CFG_MAP, povl: ['floodr', 'floodo'], flood: 'off', cont: false },  // flooding overlays map: the flood overlays (flood planning areas, overland flow)
    fsdep: { type: 'layout', cfg: CFG_MAP, povl: [], flood: 'auto:d', cont: false },                   // flood depth plan: every flood study that covers the site, drawn as depth (Brisbane)
    fslev: { type: 'layout', cfg: CFG_MAP, povl: [], flood: 'auto:h', cont: false },                   // flood level plan: … as flood level (m AHD)
    fsdv: { type: 'layout', cfg: CFG_MAP, povl: [], flood: 'auto:dv', cont: false },                   // flood hazard plan: … as depth × velocity
    fsmap: { type: 'layout', cfg: CFG_MAP, povl: [], flood: 'auto', cont: false }                       // flood study map: the council flood study results that cover the site (Brisbane)                                                  // earthworks concept plan: cut / fill hatching over the pads and batters, design contours, the earthworks summary                                     // external catchments: worked out if there are none yet, and the plan zoomed out to show them all
  };
  const SP_PRESETS = new Set(['prsite', 'concept', 'drain', 'extc', 'earth']);   // Sandpit's sheets (in Groundwork they are shown as they are in Sandpit)
  const PRESET_IDS = { povlmap: 'prPovlMap', floodmap: 'prFloodMap', fsmap: 'prFsMap', fsdep: 'prFsDep', fslev: 'prFsLev', fsdv: 'prFsDv', exsite: 'prExSite', prsite: 'prPrSite', dd: 'prDD', all: 'prAll', sewer: 'prSewer', water: 'prWater', storm: 'prStorm', concept: 'prConcept', drain: 'prDrain', extc: 'prExtC', earth: 'prEarth' };
  const FRAME_IDS = { pbg: 'frPbg', simple: 'frSimple', none: 'frNone' };
  const isLayout = () => state.planType === 'sketch' || state.planType === 'clean';
  function markPreset() {
    for (const k of Object.keys(PRESET_IDS)) $(PRESET_IDS[k]).classList.toggle('active', state.preset === k && !state.ms);
    for (const k of Object.keys(FRAME_IDS)) { const b = $(FRAME_IDS[k]); b.classList.toggle('active', isLayout() && state.frame === k && !state.ms); b.disabled = !isLayout() || state.ms; }   // the title block styles belong to the layout presets (and the layout sheets: not model space)
    if ($('msPresetHint')) $('msPresetHint').hidden = !state.ms;
    $('redSite').disabled = isLayout();   // only the layout and locality plans have a highlight
    $('details').style.display = state.planType !== 'sketch' ? 'none' : '';   // no PBG title block, so no project information to fill in
    $('tsVal').textContent = Math.round(state.ts * 100) + '%';
    $('detailMode').disabled = state.planType === 'locality'; $('drainMode').disabled = !isLayout();
    showTip(false);
  }
  // contextual tips in the box above the plan: the ones that fit what is on screen now come first, then the general ones
  // (there are no tips: the box stays hidden)
  function showTip() { const box = $('tipBox'); if (box) box.hidden = true; }
  // "show detailed service information": invert levels, surface levels, pit details and asset numbers on any preset
  function setDetail(on) { $('detailMode').checked = !!on; $('svcExt').checked = !!on; }
  // the image-only types show just the services they are named for
  function setSvcTicks(list) { for (const c of Object.keys(SVC_BOX)) $(SVC_BOX[c]).checked = list.includes(c); syncSvcAll(); }
  const catOf = p => p.type === 'layout' ? '' : p.loc ? 'loc' : 'svc';   // '' = a layout plan
  const planTypeOf = p => p.type === 'layout' ? (state.frame === 'pbg' ? 'sketch' : 'clean') : p.type;
  // the drawing title in the PBG title block follows the layout preset, unless the person has typed their own
  const PRESET_TITLE = { povlmap: 'PLANNING OVERLAYS MAP', floodmap: 'FLOODING OVERLAYS MAP', fsmap: 'FLOOD STUDY MAP', fsdep: 'FLOOD STUDY – FLOOD DEPTH PLAN', fslev: 'FLOOD STUDY – FLOOD LEVEL PLAN', fsdv: 'FLOOD STUDY – FLOOD HAZARD (D×V) PLAN', exsite: 'EXISTING SITE PLAN', prsite: 'PROPOSED SITE PLAN', dd: 'DUE DILIGENCE PLAN', concept: 'CONCEPT SERVICES PLAN', drain: 'DRAINAGE ANALYSIS PLAN', extc: 'EXTERNAL CATCHMENT PLAN', earth: 'EARTHWORKS CONCEPT PLAN' };
  // ---- layout sheets: the plan can have several layout sheets (a concept services plan, a catchment plan, an external catchment plan …), each with its own preset, layers,
  // services, overlays, scale, view and sheet title; the drawings, detail plans and sections are shared. The settings of the sheet on screen are the live controls;
  // the others are kept as a snapshot, with the plan last drawn for them (so going back to one does not fetch it again unless its scale or view changed)
  state.layouts = [{ id: 'L' + Date.now().toString(36), name: '' }]; state.lay = 0;
  const PRESET_NAME = { povlmap: 'Planning overlays map', floodmap: 'Flooding overlays map', fsmap: 'Flood study map', fsdep: 'Flood depth plan', fslev: 'Flood level plan', fsdv: 'Flood hazard (D×V) plan', exsite: 'Existing site plan', prsite: 'Proposed site plan', concept: 'Concept services plan', dd: 'Due diligence plan', drain: 'Catchment plan', extc: 'External catchment plan', earth: 'Earthworks concept plan', loc: 'Locality plan', all: 'Infrastructure map', sewer: 'Sewer map', water: 'Water map', storm: 'Stormwater map' };
  const LAY_BOX = ['detShow', 'detSvc', 'detPovl', 'detFlood'], LAY_IDS = ['drainMode', 'detailMode', 't_title', 'opacity', 'showContours', 'showContLabels', 'contLabelMode'];   // (the contours: their own on each sheet, whatever the investigation step has on in model space)
  const layName = j => { const L = state.layouts[j]; if (!L) return ''; if (L.name) return L.name; const pk = j === state.lay && !state.ms ? state.preset : L.snap && L.snap.preset; return PRESET_NAME[pk] || 'Layout'; };
  function layGrab() {
    const c = {}, put = el => { if (el && el.id) c[el.id] = el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value; };
    for (const b of LAY_BOX) if ($(b)) $(b).querySelectorAll('input[id], select[id]').forEach(put); for (const id of LAY_IDS) put($(id));
    return { c, scale: $('scale').value, customScale, preset: state.preset, planType: state.planType, frame: state.frame, sideTable: !!state.sideTable, ts: state.ts, tsBefore: state.tsBefore || null, viewOff: state.viewOff.slice(), pan: [+$('panx').value || 0, +$('pany').value || 0], povlOff: (state.povlOff || []).slice() };
  }
  function layPut(S) {
    if (!S) return; for (const id in S.c) { const el = $(id); if (!el) continue; if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!S.c[id]; else el.value = S.c[id]; }
    if ([...$('scale').options].some(o => o.value === String(S.scale))) $('scale').value = String(S.scale); setCustom(S.customScale || '');
    state.preset = PRESETS[S.preset] ? S.preset : 'concept'; state.frame = FRAME_IDS[S.frame] ? S.frame : 'pbg'; state.planType = S.planType || planTypeOf(PRESETS[state.preset]); state.sideTable = !!S.sideTable; state.ts = +S.ts || 1; state.tsBefore = S.tsBefore || null;
    state.viewOff = Array.isArray(S.viewOff) ? S.viewOff.slice() : [0, 0]; state.povlOff = Array.isArray(S.povlOff) ? S.povlOff.slice() : []; $('panx').value = (S.pan || [0, 0])[0]; $('pany').value = (S.pan || [0, 0])[1];
    $('opVal').textContent = $('opacity').value + '%'; syncSvcAll(); syncPovlAll(); updNudge(); syncScaleUI(); markPreset(); if (window.__aerTrSync) window.__aerTrSync();
  }
  const layKey = () => JSON.stringify([state.rec && (state.rec.lotplan || state.rec.address), $('epoch').value, opts()]);
  const layKeyMs = () => { const o = opts(); delete o.msPaper; return JSON.stringify([state.rec && (state.rec.lotplan || state.rec.address), $('epoch').value, o]); };   // (model space: the size of the window on screen left out – a plan already drawn is used again whatever it is; model space fetches more itself if the window has grown)
  function layKeep() {   // the plan on screen is kept with the layout sheet it belongs to (or with model space)
    const L = state.ms ? state.msL : state.layouts[state.lay]; if (!L) return; L.snap = layGrab();
    if (state.model) Object.defineProperty(L, 'cache', { value: { key: layKey(), keyMs: state.ms ? layKeyMs() : null, model: state.model, imageHref: state.imageHref }, writable: true, configurable: true, enumerable: false });
  }
  async function layGo(j, quiet) {
    const L = state.layouts[j]; if (!L) return false; if (state.busy) { viewWant({ lay: j }, layName(j)); return false; } if (j === state.lay && !state.ms) { if (state.sheet !== 0) { state.sheet = 0; render(); } return true; }
    layKeep(); const k0 = layKey(); msTok++; state.ms = false; state._msPlan = null; state.lay = j; state.sheet = 0; state.selNote = null; if (window.__setTool) window.__setTool(null); msBody();
    if (L.snap) layPut(L.snap); else { L.snap = layGrab(); }
    const k1 = layKey();
    if (k1 === k0 || !state.rec) { render(); }
    else if (L.cache && L.cache.key === k1 && L.cache.model && state.rec) { state.model = L.cache.model; await setImage(L.cache.imageHref || null); render(); ensureServices(); }
    else { if (!quiet) setStatus('Drawing ' + layName(j) + '…'); queueRedraw(0); }
    return true;
  }
  window.__layGo = layGo; window.__layKeep = layKeep; window.__layName = layName;
  // the view of a layout sheet (where it is centred and its scale, as moved by panning and zooming): from the sheet on screen to every other sheet, or from another sheet to this one.
  // An automatic scale is carried as the scale it worked out to; locality plans (a very different scale) are left out.
  const isLocLay = L => { const S = L && L.snap, P = S && PRESETS[S.preset]; return !!(P && P.loc); };
  function viewOf(j) {
    const L = state.layouts[j]; if (!L) return null; const live = j === state.lay && !state.ms, S = live ? layGrab() : L.snap; if (!S) return null;
    const m = live ? state.model : L.cache && L.cache.model; let scale = S.scale, cus = S.customScale || '';
    if ((!scale || (scale === 'custom' && !+cus)) && m && m.plan && m.plan.D) { scale = 'custom'; cus = String(m.plan.D); }
    return { scale, customScale: cus, viewOff: (S.viewOff || [0, 0]).slice(), pan: (S.pan || [0, 0]).slice() };
  }
  function viewTo(j, V) {
    const L = state.layouts[j]; if (!L || !V) return; if (!L.snap) return;
    L.snap = Object.assign({}, L.snap, { scale: V.scale, customScale: V.customScale, viewOff: V.viewOff.slice(), pan: V.pan.slice() });
  }
  window.__viewMenu = () => {
    if (state.ms || state.sheet || !state.model || state.model.locality || !state.rec) return [];
    const others = state.layouts.map((L, j) => j).filter(j => j !== state.lay && state.layouts[j].snap && !isLocLay(state.layouts[j])); if (!others.length) return [];
    const out = [{ head: 'View (centre and scale) of this sheet' }, { label: 'Apply this view to all other sheets', fn: () => {
      const V = viewOf(state.lay); if (!V) return; for (const j of others) viewTo(j, V); layKeep(); if (window.__sheetThumbs) window.__sheetThumbs();
      setStatus('The view of ' + layName(state.lay) + ' (1:' + (V.scale === 'custom' ? V.customScale : V.scale || 'auto') + ') is now on ' + (others.length === 1 ? layName(others[0]) : 'the ' + others.length + ' other sheets') + '.', 'ok'); } }];
    for (const j of others.slice(0, 12)) out.push({ label: 'Use the view of ' + layName(j) + ' – ' + layDwg(j), fn: () => {
      const V = viewOf(j); if (!V) return; layKeep(); state.viewOff = V.viewOff.slice(); $('panx').value = V.pan[0]; $('pany').value = V.pan[1];
      if ([...$('scale').options].some(o => o.value === String(V.scale))) $('scale').value = String(V.scale); setCustom(V.customScale || ''); updNudge();
      setStatus('This sheet now has the view of ' + layName(j) + '…'); commitScale(); } });
    out.push('-'); return out;
  };
