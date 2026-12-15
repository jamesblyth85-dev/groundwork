// ==============================================================================================================
// app/06-services-overlays-and-hover.js – Services kept per site (not fetched again), the planning overlay notes, and the hover readout over services.
// ==============================================================================================================
  // ---- the services fetched for the site are kept: going back to a step, a redraw, or moving about within what was fetched uses them again rather than fetching them anew.
  //      Fetched again only for a different site (or another lot added), a view reaching past what was fetched, a change to the data sources, or a fetch that partly failed.
  const svcKeep = new Map();   // kind -> { site, sig, wk, bb, v }
  const svcSite = () => state.rec ? String(state.rec.lotplan || state.rec.address || '') + '|' + (state.extra || []).map(r => r.lotplan || r.address).join(',') : '';
  const svcSig = c => { try { return JSON.stringify(((SP.UG[c] && SP.UG[c].items) || []).map(i => [i.url || i.srcUrl || '', i.where || '', i.by || '', i.lga ? String(i.lga) : '', !!i.load])); } catch (e) { return String(Math.random()); } };
  function svcHit(c, m) {
    const bb = SP.groundBBox(m.plan), k = svcKeep.get(c);
    return k && k.site === svcSite() && k.sig === svcSig(c) && k.wk === (m.subject && m.subject.wkid) && k.bb[0] <= bb[0] + 0.5 && k.bb[1] <= bb[1] + 0.5 && k.bb[2] >= bb[2] - 0.5 && k.bb[3] >= bb[3] - 0.5 ? k.v : null;
  }
  function svcFill(m) { if (!m || m.locality) return; m.svc = m.svc || {}; for (const c of SP.UG_ORDER) if (!m.svc[c] && $(SVC_BOX[c]) && $(SVC_BOX[c]).checked) { const v = svcHit(c, m); if (v) m.svc[c] = v; } }   // (straight away, so the plan is never drawn without them)
  async function svcGet(c, m) {
    const hit = svcHit(c, m); if (hit) return hit;
    const bb = SP.groundBBox(m.plan), site = svcSite(), sig = svcSig(c), wk = m.subject && m.subject.wkid;
    const v = await SP.getServices(c, m);
    if (v && !v.failed && svcSite() === site) svcKeep.set(c, { site, sig, wk, bb, v });
    return v;
  }
  window.__svcKeepClear = () => svcKeep.clear();
  async function ensureServices() {
    const m = state.model; if (!m || m.locality) return;
    m.svc = m.svc || {}; svcFill(m);
    const need = SP.UG_ORDER.filter(c => $(SVC_BOX[c]).checked && !m.svc[c]);
    if (!need.length) { $('svcStatus').textContent = svcSummary(m); return; }
    const loadMsg = 'Loading ' + need.map(c => SP.UG[c].label.toLowerCase()).join(', ') + '…';
    $('svcStatus').textContent = loadMsg; showLoading(loadMsg); svcLoading++;
    try { await Promise.all(need.map(async c => { try { m.svc[c] = await svcGet(c, m); } catch (e) { m.svc[c] = { cat: c, results: [], count: 0, by: [], failed: 1, tried: 1 }; } })); }
    finally { svcLoading--; }
    if (state.model !== m) { if (!state.busy && !pendingRedraw) hideLoading(); return; }
    $('svcStatus').textContent = svcSummary(m);
    render();
    if (!state.busy && !pendingRedraw) hideLoading();
  }
  // hydrant coverage check needs the hydrants within 200 m of the site (beyond the plan area) and the lots around them: fetched once per site, then the route is drawn
  async function ensureHose() {
    const m = state.model; if (!m || m.locality || m.hose || m.hoseLoading || !$('hydAn').checked || !$('svcWater').checked) return;
    m.hoseLoading = true; showLoading('Working out the hydrant hose lay route…'); svcLoading++;
    try { m.hose = await SP.getHoseData(m); if (m.hose.err) { setStatus(m.hose.err, 'warn'); m.hose.failed = 1; } }
    catch (e) { m.hose = { ha: null, failed: 1 }; setStatus('Hydrant coverage check: ' + e.message, 'warn'); }
    finally { m.hoseLoading = false; svcLoading--; }
    if (state.model !== m) { if (!state.busy && !pendingRedraw) hideLoading(); return; }
    render(); if (!state.busy && !pendingRedraw) hideLoading();
  }
  // the planning zone for the due diligence table: fetched once per site, then the table is redrawn
  // ---- planning overlays: each ticked theme fetched once per site (kept on the model), drawn while ticked
  const povlBoxes = () => [...document.querySelectorAll('.povlBox')];
  function povlOn() { const o = {}; let n = 0; for (const b of povlBoxes()) if (b.checked) { o[b.dataset.k] = true; n++; } return n ? o : null; }
  function syncPovlAll() { const bs = povlBoxes(), n = bs.filter(b => b.checked).length, a = $('povlAll'), off = (state.povlOff || []).length > 0; if (!a) return; a.checked = n === bs.length && !off; a.indeterminate = n > 0 && !(n === bs.length && !off); if (typeof syncPovlFlood === 'function') syncPovlFlood(); }
  // the flooding group: one tick for every flood overlay, and each flood area (e.g. flood planning area 1 … 5, overland flow) switched on or off on its own
  const POVL_FLOOD = ['floodr', 'floodo'], povlOffSet = () => new Set(state.povlOff || []);
  function syncPovlFlood() { const a = $('povlFlood'); if (!a) return; const bs = POVL_FLOOD.map(k => $('povl_' + k)).filter(Boolean), n = bs.filter(b => b.checked).length, off = (state.povlOff || []).some(x => POVL_FLOOD.includes(x.split('|')[0]));
    a.checked = n === bs.length && !off; a.indeterminate = n > 0 && !(n === bs.length && !off); }
  function povlAreasUi() {   // under each ticked overlay, its areas near the site: each with its colour on the plan (a legend) and a tick
    const m = state.model, off = povlOffSet();
    for (const k of SP.POVL_T.map(T => T.k)) { const box = $('povlAreas_' + k); if (!box) continue; const on = $('povl_' + k) && $('povl_' + k).checked, L = on && m && !m.locality ? SP.povlAreas(m, k) : [];
      const sig = JSON.stringify([L.map(a => [a.key, a.col]), L.map(a => off.has(a.key))]); if (box.dataset.sig === sig) continue; box.dataset.sig = sig; box.textContent = ''; box.hidden = !L.length;
      for (const a of L) { const lb = document.createElement('label'), cb = document.createElement('input'), sw = document.createElement('span'), tx = document.createElement('span');
        lb.className = 'chk wide povlArea'; cb.type = 'checkbox'; cb.checked = !off.has(a.key); cb.dataset.key = a.key; sw.className = 'povlSw'; sw.style.background = a.col; sw.style.borderColor = a.col; tx.textContent = a.label + (a.n > 1 ? ' (' + a.n + ')' : '');
        lb.title = (SP.POVL_T.find(T => T.k === k) || {}).label + ': ' + a.label + (a.n > 1 ? ' (' + a.n + ' areas near the site)' : '') + '. Untick to leave it off the plan.';
        cb.addEventListener('change', () => { const S = povlOffSet(); if (cb.checked) S.delete(a.key); else S.add(a.key); state.povlOff = [...S]; syncPovlFlood(); syncPovlAll(); renderSoon(); });
        lb.append(cb, sw, tx); box.append(lb); } }
    syncPovlFlood();
  }
  function povlNote() {
    povlAreasUi(); const m = state.model, st = $('povlStatus'); if (!st) return; const lines = [];
    for (const T of SP.POVL_T) { const nEl = $('povlN_' + T.k), d = m && m.povl && m.povl[T.k], ld = m && m.povlLoading && m.povlLoading[T.k];
      let txt = ''; if (ld) txt = '– loading…'; else if (d) txt = !d.tried ? '– none for this council' : d.count ? '– ' + d.count + ' area' + (d.count > 1 ? 's' : '') + ' nearby' : d.failed === d.tried ? '– service not responding' : '– none here';
      if (nEl) { nEl.textContent = txt; nEl.style.opacity = 0.7; } }
    m && m._povlSite && m._povlSite.length ? lines.push('Site is in: ' + m._povlSite.join('; ')) : null; st.textContent = lines.join(' ');
  }
  async function ensurePovl() {
    const m = state.model; if (!m || m.locality) { povlNote(); return; } const on = povlOn() || {}; m.povl = m.povl || {}; m.povlLoading = m.povlLoading || {};
    const todo = Object.keys(on).filter(k => !m.povl[k] && !m.povlLoading[k]);
    if (todo.length) { for (const k of todo) m.povlLoading[k] = true; povlNote();
      const nm = k => { const T = SP.POVL_T.find(t => t.k === k); return T ? T.short.toLowerCase() : k; }; let got = 0;
      const msg = () => { const left = todo.filter(k => m.povlLoading[k]); return 'Loading the planning overlays – ' + got + ' of ' + todo.length + ' in' + (left.length ? ' (' + left.slice(0, 3).map(nm).join(', ') + (left.length > 3 ? ' …' : '') + ')' : '') + '…'; };
      showLoading(msg()); svcLoading++;   // (the loading box, as for the aerial and the services)
      try { await Promise.all(todo.map(async k => { try { m.povl[k] = await SP.getPlanOverlay(k, m); } catch (e) { m.povl[k] = { theme: k, results: [], count: 0, tried: 0, failed: 0, by: [], error: String(e.message || e) }; } finally { m.povlLoading[k] = false; got++; if (state.model === m) { $('loadingMsg').textContent = msg(); povlNote(); } } })); }
      finally { svcLoading--; if (!state.busy && !pendingRedraw) hideLoading(); } }
    if (state.model !== m) return;
    const site = []; for (const k of Object.keys(on)) if (m.povl[k] && m.povl[k].count) { const T = SP.POVL_T.find(t => t.k === k); for (const lb of SP.povlOnSite(m, m.povl[k], new Set(state.povlOff || []))) site.push(T.short + ' (' + lb + ')'); }
    const changed = todo.length > 0 || JSON.stringify(site) !== JSON.stringify(m._povlSite || []);   // render only when something new came in (render itself calls this)
    m._povlSite = site; povlNote(); if (todo.length) { const got = todo.filter(k => m.povl[k] && m.povl[k].count).length; setStatus('Planning overlays: ' + (site.length ? 'the site is in ' + site.length + ' overlay area' + (site.length > 1 ? 's' : '') : got ? 'overlays near the site, none over it' : 'none found for this site') + '.', 'ok'); }
    if (changed) render();
  }
  window.__ensurePovl = ensurePovl;
  // ---- what an overlay is: the pointer resting on a planning overlay area or a flood study result on the plan (with no tool picked) brings up a small label after a
  // moment – its colour, the overlay and the area, or the study, the event and its value there (depth, level, velocity, hazard); everything under the pointer is listed.
  // It goes as soon as the pointer moves on.
  {
    let ovT = null, ovAt = null, ovEl = null, ovOn = false;
    const ovHide = () => { clearTimeout(ovT); ovT = null; if (ovEl) ovEl.hidden = true; ovOn = false; };
    const ovShow = () => {
      if (!ovAt) return; const hits = document.elementsFromPoint(ovAt.x, ovAt.y).filter(e => e.getAttribute && e.getAttribute('data-ov') && e.closest('#plan'));
      let fl = []; const m = state.model, svg = document.querySelector('#plan svg');   // the flood studies: their values at the ground point under the pointer
      if (window.__floodHover && m && !m.locality && !state.sheet && svg && svg.querySelector('[data-layer^="EX-FLOOD-"] image')) { const M = svg.getScreenCTM(); if (M) { const pt = svg.createSVGPoint(); pt.x = ovAt.x; pt.y = ovAt.y; const q = pt.matrixTransform(M.inverse()), G = SP.sheetToGround(m, { pan: [+$('panx').value || 0, -(+$('pany').value || 0)] }, q.x, q.y); try { fl = window.__floodHover(G[0], G[1]) || []; } catch (e) { fl = []; } } }
      if (!hits.length && !fl.length) { ovHide(); return; }
      if (!ovEl) { ovEl = document.createElement('div'); ovEl.id = 'ovTip'; ovEl.setAttribute('role', 'tooltip'); document.body.appendChild(ovEl); }
      ovEl.textContent = ''; const seen = new Set();
      for (const e of hits) { const v = e.getAttribute('data-ov'); if (seen.has(v) || seen.size >= 6) continue; seen.add(v);
        const r = document.createElement('div'), sw = document.createElement('span'), tx = document.createElement('span'), c = e.getAttribute('data-ovc') || '#888';
        sw.className = 'povlSw'; sw.style.background = c; sw.style.borderColor = c; tx.textContent = v; r.append(sw, tx); ovEl.appendChild(r); }
      for (const f of fl.slice(0, 6)) { const r = document.createElement('div'), sw = document.createElement('span'), tx = document.createElement('span'); sw.className = 'povlSw'; sw.style.background = f.c; sw.style.borderColor = f.c; tx.textContent = f.t; r.append(sw, tx); ovEl.appendChild(r); }
      ovEl.hidden = false; const W = window.innerWidth, H = window.innerHeight, b = ovEl.getBoundingClientRect();
      ovEl.style.left = Math.min(ovAt.x + 14, W - b.width - 8) + 'px'; ovEl.style.top = (ovAt.y + 18 + b.height > H - 8 ? ovAt.y - b.height - 10 : ovAt.y + 18) + 'px'; ovOn = true;
    };
    document.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' || !e.target.closest || !e.target.closest('#plan') || state.tool || e.buttons) { if (ovOn || ovT) ovHide(); return; }
      const p = { x: e.clientX, y: e.clientY }; if (ovOn && ovAt && Math.hypot(p.x - ovAt.x, p.y - ovAt.y) < 5) return;
      ovAt = p; ovHide(); if (document.querySelector('#plan svg [data-ov], #plan svg [data-layer^="EX-FLOOD-"] image')) ovT = setTimeout(ovShow, 600);
    }, { passive: true });
    for (const ev of ['pointerdown', 'wheel', 'keydown', 'pointerleave']) document.addEventListener(ev, ovHide, { passive: true });
  }
  // ---- an existing service under the pointer (a slow hover, no tool picked): a small popup with its details – the kind, size and material, levels, the asset's
  // own fields – set off to one side with a light leader to the spot on the service
  {
    let svT = null, svAt = null, svBox = null, svLine = null;
    const svHide = () => { clearTimeout(svT); svT = null; if (svBox) svBox.hidden = true; if (svLine) svLine.style.display = 'none'; };
    const svShow = () => {
      const m = state.model, svg = document.querySelector('#plan svg'); if (!svAt || !m || m.locality || state.sheet || !svg || state.tool) return;
      const M = svg.getScreenCTM(); if (!M) return; const pt = svg.createSVGPoint(); pt.x = svAt.x; pt.y = svAt.y; const q = pt.matrixTransform(M.inverse());
      const pan = [+$('panx').value || 0, -(+$('pany').value || 0)], G = SP.sheetToGround(m, { pan }, q.x, q.y), mmPerPx = 1 / Math.hypot(M.a, M.b), tol = 7 * mmPerPx * m.plan.D / 1000;   // 7 screen px, in ground metres
      const on = {}; for (const c of Object.keys(SVC_BOX)) on[c] = $(SVC_BOX[c]).checked; const hit = SP.svcAt(m, G[0], G[1], tol, on); if (!hit) return;
      const tf = SP.makeTransform(Object.assign({}, m.plan, { panX: pan[0], panY: pan[1] })), sp = tf(hit.at[0], hit.at[1]), p2 = svg.createSVGPoint(); p2.x = sp[0]; p2.y = sp[1]; const sc = p2.matrixTransform(M);
      if (!svBox) { svBox = document.createElement('div'); svBox.id = 'svTip'; svBox.setAttribute('role', 'tooltip'); document.body.appendChild(svBox);
        svLine = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svLine.id = 'svLead'; svLine.innerHTML = '<defs><clipPath id="svHlClip"><rect/></clipPath></defs><g class="svHl" clip-path="url(#svHlClip)"></g><line/><circle r="3"/>'; document.body.appendChild(svLine); }
      svBox.textContent = ''; const h = document.createElement('b'); h.textContent = hit.title; h.style.borderLeftColor = hit.color; svBox.appendChild(h);
      for (const l of hit.lines.slice(0, 10)) { const d = document.createElement('div'); d.textContent = l; svBox.appendChild(d); }
      svBox.hidden = false; const W = window.innerWidth, b = svBox.getBoundingClientRect();
      let bx = sc.x + 46, by = sc.y - b.height - 34; if (bx + b.width > W - 8) bx = sc.x - 46 - b.width; if (by < 8) by = sc.y + 34; svBox.style.left = bx + 'px'; svBox.style.top = by + 'px';
      const ex = bx + b.width / 2 < sc.x ? bx + b.width : bx, ey = by + b.height / 2 < sc.y ? by + b.height : by;   // the leader: from the box's nearest corner to the service
      svLine.style.display = 'block'; const ln = svLine.querySelector(':scope > line'), ci = svLine.querySelector(':scope > circle');
      ln.setAttribute('x1', ex); ln.setAttribute('y1', ey); ln.setAttribute('x2', sc.x); ln.setAttribute('y2', sc.y); ci.setAttribute('cx', sc.x); ci.setAttribute('cy', sc.y); ci.setAttribute('fill', hit.color);
      // a gentle highlight on the service it is about: a soft glow along the pipe or cable (the whole feature), or a ring round the fitting
      { const cr = (document.getElementById('wsCanvas') || svg).getBoundingClientRect(), rc = svLine.querySelector('#svHlClip rect'); rc.setAttribute('x', cr.left); rc.setAttribute('y', cr.top); rc.setAttribute('width', cr.width); rc.setAttribute('height', cr.height); }   // (kept to the drawing area)
      const hl = svLine.querySelector('.svHl'), toScr = (gx, gy) => { const a = tf(gx, gy), pp = svg.createSVGPoint(); pp.x = a[0]; pp.y = a[1]; const r = pp.matrixTransform(M); return r.x.toFixed(1) + ' ' + r.y.toFixed(1); };
      if (hit.geo && hit.geo.pt) hl.innerHTML = `<circle cx="${sc.x}" cy="${sc.y}" r="11" fill="${hit.color}" fill-opacity="0.18" stroke="${hit.color}" stroke-opacity="0.55" stroke-width="2.5"/>`;
      else if (hit.geo && hit.geo.paths && hit.geo.paths.length) { const d = hit.geo.paths.map(pa => 'M' + pa.map(q => toScr(q[0], q[1])).join('L')).join(''); hl.innerHTML = `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${hit.color}" stroke-opacity="0.38" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`; }
      else hl.innerHTML = '';
      hl.classList.remove('on'); void hl.getBoundingClientRect(); hl.classList.add('on');
      window.__svHit = hit; const ot = document.getElementById('ovTip'); if (ot) ot.hidden = true;   // (the service has the say over an overlay label at the same spot)
    };
    document.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' || state.tool || e.buttons || !e.target.closest || !(e.target.closest('#plan') || e.target.closest('#wsCanvas'))) { if (svT || (svBox && !svBox.hidden)) svHide(); return; }
      const p = { x: e.clientX, y: e.clientY }; if (svBox && !svBox.hidden && svAt && Math.hypot(p.x - svAt.x, p.y - svAt.y) < 5) return;
      svAt = p; svHide(); svT = setTimeout(svShow, 900);   // (a little wait, so it doesn't pop up on the way past)
    }, { passive: true });
    for (const ev of ['pointerdown', 'wheel', 'keydown', 'pointerleave']) document.addEventListener(ev, svHide, { passive: true });
  }
  async function ensureZone() {
    const m = state.model; if (!m || m.locality || m.zone || m.zoneLoading || m.zoneTried) return;   // the site details box shows the zone on every layout plan (not only the due diligence table)
    m.zoneLoading = true; m.zoneTried = true;
    try { const z = await SP.getZoneInfo(m); m.zone = z && z.zone ? z : null; m.zoneWhy = z && z.none ? z.why : null; } catch (e) { m.zone = null; m.zoneWhy = String(e.message || e); }
    finally { m.zoneLoading = false; }
    if (m.zoneWhy && state.model === m) setStatus('Planning zone not found: ' + m.zoneWhy, 'warn');
    if (state.model === m) render();
  }
