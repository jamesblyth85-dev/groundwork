// ==============================================================================================================
// app/05-model-space-legend-and-navigation.js – Model space's small legend, moving and zooming about, and adding layout sheets in the background (layAddBg).
// ==============================================================================================================
  // ---- model space's small legend: at the top right of the screen, a row for each thing drawn on the plan that can be seen on screen, and nothing else
  const msLegEl = document.createElement('div'); msLegEl.id = 'msLeg'; msLegEl.hidden = true;
  let msLegSig = '', msLegT = 0, msLegSvg = null, msLegN = 0;
  function msLegNow() {
    if (msLegEl) { msLegEl.hidden = true; if (window.__legSwatchSync) window.__legSwatchSync(); return; }   // (no legend in model space: each layer's line is shown beside it in the side panel instead)
    const m = state.model, LG = m && m._msLeg, svg = $('plan').querySelector('svg');
    if (!msLegEl.isConnected) { const h = document.getElementById('wsCanvas') || $('plan').parentNode; if (h) h.appendChild(msLegEl); }
    if (!(state.ms && !state.sheet && LG && LG.ms && svg && svg.dataset.ms && m.plan && m.plan.ms) || !msLegEl.parentNode) { msLegEl.hidden = true; return; }
    const pr = $('plan').getBoundingClientRect(), hr = msLegEl.parentNode.getBoundingClientRect();
    const V = { l: Math.max(pr.left, hr.left), t: Math.max(pr.top, hr.top), r: Math.min(pr.right, hr.right), b: Math.min(pr.bottom, hr.bottom) }; if (V.r - V.l < 30 || V.b - V.t < 30) { msLegEl.hidden = true; return; }
    const hit = r => (r.width > 0 || r.height > 0) && r.right >= V.l && r.left <= V.r && r.bottom >= V.t && r.top <= V.b, inside = r => r.left >= V.l && r.right <= V.r && r.top >= V.t && r.bottom <= V.b;
    const GEO = 'path,line,polyline,polygon,circle,ellipse,rect,text,image,use';
    const lineVis = e => { if (e.tagName === 'g') { for (const c of e.querySelectorAll(GEO)) if (hit(c.getBoundingClientRect())) return true; return false; } return hit(e.getBoundingClientRect()); };
    const areaVis = e => {   // a filled area: on screen if it is all on screen, or if some of the screen is inside it (or on its outline)
      const r = e.getBoundingClientRect(); if (!hit(r)) return false; if (inside(r) || !e.isPointInFill) return true; const ctm = e.getScreenCTM(); if (!ctm) return true; const inv = ctm.inverse();
      const x0 = Math.max(r.left, V.l), x1 = Math.min(r.right, V.r), y0 = Math.max(r.top, V.t), y1 = Math.min(r.bottom, V.b);
      for (let j = 0; j <= 10; j++) for (let i = 0; i <= 10; i++) { const P = new DOMPoint(x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * j / 10).matrixTransform(inv); try { if (e.isPointInFill(P)) return true; } catch (_) { return true; } }
      return false;
    };
    let fl = null;
    const floodSet = () => { if (fl) return fl; fl = new Set(); if (!window.__floodIn || !svg.getScreenCTM()) return fl; const inv = svg.getScreenCTM().inverse(), G = [[V.l, V.t], [V.r, V.t], [V.l, V.b], [V.r, V.b]].map(([X, Y]) => { const q = new DOMPoint(X, Y).matrixTransform(inv); return SP.sheetToGround(m, { pan: [0, 0] }, q.x, q.y); });
      fl = window.__floodIn(Math.min(...G.map(g => g[0])), Math.min(...G.map(g => g[1])), Math.max(...G.map(g => g[0])), Math.max(...G.map(g => g[1]))); return fl; };
    const memo = new Map(), vis = vk => {
      if (!vk) return true; if (vk === 'X') return false; if (memo.has(vk)) return memo.get(vk); let v = false; const t = vk.slice(0, 2), a = vk.slice(2);
      if (t === 'L:') v = a.split('|').some(n => [...svg.querySelectorAll('[data-layer="' + n + '"]')].some(lineVis));
      else if (t === 'O:') v = [...svg.querySelectorAll('[data-ovc="' + a + '"]')].some(areaVis);
      else if (t === 'C:') v = a.split(',').some(id => [...svg.querySelectorAll('[data-sid="' + id + '"]')].some(e => e.classList.contains('shf') ? areaVis(e) : lineVis(e)));
      else if (t === 'F:') v = floodSet().has(a);
      else if (t === 'H:') v = [...floodSet()].some(k => k.startsWith(a + ':'));
      memo.set(vk, v); return v;
    };
    const rows = LG.rows.filter(r => vis(r.vk)); if (!rows.length) { msLegEl.hidden = true; return; }
    const pad = LG.pad, w = 2 * pad + Math.max(...rows.map(r => r.w), SP.helvW(LG.head, LG.fs + 0.6, true)), TSl = LG.fs / 4.6; let acc = 0; const parts = [];
    for (const r of rows) { parts.push('<g transform="translate(0 ' + f2(acc) + ')">' + r.svg + '</g>'); acc += r.h; }
    const h = pad * 1.6 + LG.rh + acc, k = 10.5 / LG.fs;
    msLegEl.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + [LG.x, LG.y, w, h].map(f2).join(' ') + '" width="' + Math.round(w * k) + '" height="' + Math.round(h * k) + '" font-family="Arial, Helvetica, sans-serif">'
      + '<rect x="' + f2(LG.x) + '" y="' + f2(LG.y) + '" width="' + f2(w) + '" height="' + f2(h) + '" fill="#fff" fill-opacity="0.94" stroke="#000" stroke-width="0.25"/>'
      + '<text x="' + f2(LG.x + pad) + '" y="' + f2(LG.y + pad + 3.9 * TSl) + '" font-size="' + f2(LG.fs + 0.6) + '" font-weight="700" fill="#000">' + LG.head + '</text>' + parts.join('') + '</svg>';
    msLegEl.hidden = false;
  }
  const f2 = v => String(Math.round(v * 100) / 100);
  setInterval(() => {   // looked at again when the plan or the view on it changes (panning, zooming), a moment after it stops
    const svg = $('plan') && $('plan').querySelector('svg'); if (svg !== msLegSvg) { msLegSvg = svg; msLegN++; }
    const c = svg && svg.getScreenCTM ? svg.getScreenCTM() : null, pr = $('plan') ? $('plan').getBoundingClientRect() : null, m = state.model;
    const sig = [msLegN, state.ms ? 1 : 0, state.sheet, m && m._msLeg ? (m._msLegN || (m._msLegN = ++msLegN)) : 0, c ? [c.a, c.d, c.e, c.f].map(v => Math.round(v * 10)).join(',') : '', pr ? [pr.width, pr.height].map(Math.round).join(',') : ''].join('|');
    if (sig === msLegSig) return; msLegSig = sig; clearTimeout(msLegT); msLegT = setTimeout(() => { try { msLegNow(); } catch (e) { console.error(e); msLegEl.hidden = true; } }, 160);
  }, 300);
  window.__msLegNow = msLegNow;
  // each layer's line or symbol, as the legend draws it, for the side panel to show beside the layer's switch (the legend itself is not shown in model space)
  const swCache = new Map(); let swLast = null;
  window.__legSwatches = () => {
    const LG = state.model && state.model._msLeg; if (!LG || !LG.rows || LG === swLast) return swCache; swLast = LG;
    let host = document.getElementById('swMeasure'); if (!host) { host = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); host.id = 'swMeasure'; host.setAttribute('style', 'position:absolute;left:-9999px;top:0;width:10px;height:10px;visibility:hidden;pointer-events:none'); document.body.appendChild(host); }
    for (const r of LG.rows) { if (r.head) continue;
      // the row's words are its rightmost text (the symbol may have letters of its own, as a sewer line's SE): they name it; the rest is the sample
      const TX = [...r.svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)].map(m => ({ s: m[0], x: +((/\bx="([-\d.]+)"/.exec(m[1]) || [])[1] || 0), t: m[2] })); if (!TX.length) continue;
      const xm = Math.max(...TX.map(q => q.x)), lab = TX.filter(q => q.x >= xm - 0.3); const t = lab.map(q => q.t).join(' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim(); if (t.length < 2) continue;
      let g = r.svg; for (const q of lab) g = g.replace(q.s, ''); if (!g.trim()) continue; host.innerHTML = '<g>' + g + '</g>'; let b; try { b = host.firstChild.getBBox(); } catch (e) { continue; } if (!(b.width > 0 || b.height > 0)) continue;
      const pad = Math.max(0.5, Math.max(b.width, b.height) * 0.06), h = Math.max(b.height, 2) + 2 * pad;
      // a line: drawn longer (the sample over again, end to end, as the line runs on the plan) and thicker, for the side panel; a symbol as it is
      const line = b.width > 2.2 * Math.max(b.height, 0.5), n = line ? Math.min(4, Math.max(1, Math.round(6 * h / b.width))) : 1;
      let body = ''; for (let i = 0; i < n; i++) body += i ? '<g transform="translate(' + f2(i * b.width) + ',0)">' + g + '</g>' : g;
      body = body.replace(/stroke-width="([\d.]+)"/g, (q, v) => 'stroke-width="' + f2(+v * (line ? 1.3 : 1.1)) + '"').replace(/stroke-width:\s*([\d.]+)/g, (q, v) => 'stroke-width:' + f2(+v * (line ? 1.3 : 1.1)));
      // (black on the dark panel would not show: drawn light grey there)
      body = body.replace(/((?:stroke|fill)\s*[=:]\s*"?)(#000000|#000|#111111|#111|#1a1a1a|#222222|#222|black|rgb\(0,\s*0,\s*0\))/gi, '$1#e6e6e6');
      // (and the white behind a line's letters, which is the paper on the plan, is the panel here: the letters sit in a gap in the line as they do on the plan)
      body = body.replace(/((?:stroke|fill)\s*[=:]\s*"?)(#ffffff|#fff|white|rgb\(255,\s*255,\s*255\))/gi, '$1#575757');
      // (a line's letters at well over twice the size, to read in the panel, with the gap in the line widened to fit them)
      if (line) body = body.replace(/<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"([^>]*)\/>\s*<text([^>]*?) y="([-\d.]+)"([^>]*?) font-size="([\d.]+)"([^>]*)>([^<]*)<\/text>/g, (q, rx, ry, rw, rh, ra, t1, ty, t2, fs, t3, tx) => {
        const F = +fs * 2.4, cx = +rx + +rw / 2, cy = +ry + +rh / 2, W2 = Math.max(+rw, tx.length * F * 0.62 + F * 0.5), H2 = Math.max(+rh, F * 1.05);
        return `<rect x="${f2(cx - W2 / 2)}" y="${f2(cy - H2 / 2)}" width="${f2(W2)}" height="${f2(H2)}"${ra}/><text${t1} y="${f2(cy + F * 0.36)}"${t2} font-size="${f2(F)}" font-weight="bold"${t3}>${tx}</text>`; });
      const hT = line && /<text/.test(body) ? Math.max(h, 2 * pad + 4.2) : h;
      const w = Math.max(n * b.width, 0.5) + 2 * pad;
      swCache.set(t, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + [b.x - pad, b.y + b.height / 2 - hT / 2, w, hT].map(f2).join(' ') + '" preserveAspectRatio="xMidYMid meet">' + body + '</svg>'); }
    host.innerHTML = ''; return swCache;
  };
  // ---- model space: opened from its box at the left of the sheet tabs (or the top row of Sheets); a new site in Groundwork opens in it
  let msTok = 0;
  function msPg() { const m = state.model; if (state.ms && m && m.plan && m.plan.ms && !state.sheet) { SP.PG.setModel(m.plan.paper); SP.PG.setMode('model'); } }   // the sheet geometry back to model space (the sheet lists work theirs out in between)
  window.__msPg = msPg;
  function msHome(quiet) {   // model space back on the site: centred on it, at the scale that fits it
    if (!state.ms || !state.rec) return; const m = state.model, at = !scaleValue() && !state.viewOff[0] && !state.viewOff[1] && m && m.plan && m.plan.ms;
    state.viewOff = [0, 0]; $('scale').value = ''; setCustom(''); syncScaleUI(); msTok++;
    if (at) { const V = window.__wsView; if (V && V.fitView) V.fitView(); return; }
    if (!quiet) setStatus('Zooming to the site…'); queueRedraw(0);
  }
  window.__msHome = msHome;
  function msExpand() {
    const m = state.model; if (!state.ms || !m || m.locality || !m.plan || !m.plan.ms || state.busy || state.sheet) return;
    if ((state.msRing || 0) >= 4) { setStatus('The view has been expanded four times already: zoom out and move about, and more is fetched round the view as you go.', 'warn'); return; }
    state.msRing = (state.msRing || 0) + 1; const V = window.__wsView, c = V && V.cur && V.cur(), G = c ? SP.sheetToGround(m, { pan: [0, 0] }, c.cx, c.cy) : [m.plan.cx, m.plan.cy];
    setStatus('Expanding the view: another ring of the aerial, the lots, roads and contours, and the services and overlays on show, all round…'); msExpBtn();
    msNav(G, m.plan.D, true);
  }
  function msExpBtn() { const b = $('msExpand'); if (!b) return; const n = state.msRing || 0; let c = b.querySelector('small.msExpN'); if (!c) { c = document.createElement('small'); c.className = 'msExpN'; b.appendChild(c); } c.textContent = n ? '+' + n : ''; c.hidden = !n; b.disabled = n >= 4 || !state.ms; }
  window.__msExpand = msExpand;
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#msExpand')) msExpand(); });
  // a step of the site investigation opened (ws.js): model space with that step's layers – services, contours and labels, levels, flow arrows, planning overlays,
  // flood studies, connection callouts – and everything else off; model space stays at the place and zoom it is at
  let stepTry = 0;
  // one planning overlay (or a group: flooding is both flood overlays) on and the rest off, for stepping through them one at a time
  window.__povlHave = async keys => {   // the planning overlays round the site, fetched (kept for drawing later) to see which have any areas: { theme: 1, 0 none, -1 not known }
    const m = state.model; if (!m || m.locality) return null; m.povl = m.povl || {};
    await Promise.all(keys.filter(k => !m.povl[k]).map(async k => { try { m.povl[k] = await SP.getPlanOverlay(k, m); } catch (e) { m.povl[k] = { theme: k, results: [], count: 0, tried: 1, failed: 1, by: [], error: String(e.message || e) }; } }));
    const out = {}; for (const k of keys) { const d = m.povl[k]; out[k] = !d ? -1 : d.count > 0 ? 1 : d.tried > 0 && d.failed >= d.tried ? -1 : d.tried === 0 ? 0 : 0; } return out;
  };
  window.__povlOnly = keys => { if (!state.model) return; const K = keys === 'all' ? null : new Set(keys); for (const b of povlBoxes()) b.checked = !K || K.has(b.dataset.k); state.povlOff = []; syncPovlAll(); renderSoon('Planning overlays…'); };
  window.__stepLayers = async (P, title) => {
    if (!state.rec) return; if (state.busy || pendingRedraw) { if (++stepTry < 120) setTimeout(() => window.__stepLayers(P, title), 400); return; } stepTry = 0;   // (a site still being drawn: once it is)
    if (!state.ms) { await msGo(true); }
    { const tr = 'aerTr' in P ? +P.aerTr : 30; $('opacity').value = String(100 - tr); $('opacity').dispatchEvent(new Event('input')); }   // the aerial: solid on the Site step, 30% see-through on the others
    if (P.svc) setSvcTicks(P.svc === 'all' ? Object.keys(SVC_BOX) : P.svc);
    if ('cont' in P) $('showContours').checked = !!P.cont; if ('lab' in P && $('showContLabels')) $('showContLabels').checked = !!P.lab;
    if ('bld' in P) $('buildings').checked = !!P.bld;   // (the Site step: no building outlines)
    if ('lev' in P) $('showLevels').checked = !!P.lev; if ('flow' in P) $('showFlow').checked = !!P.flow; if ('conn' in P) $('connNotes').checked = !!P.conn;
    if ('povl' in P) { for (const b of povlBoxes()) b.checked = P.povl === 'all' || (Array.isArray(P.povl) && P.povl.includes(b.dataset.k)); state.povlOff = []; syncPovlAll(); }
    if ('flood' in P) floodStep(!!P.flood);
    if ('cats' in P) { const L = state.mlayers.find(l => l.id === 'mcat'); if (L) { L.on = !!P.cats; if (window.__renderMl) window.__renderMl(); } }   // the drainage catchments' layer
    layKeep(); renderSoon(title ? title + '…' : 'Updating…'); ensureServices();   // model space stays where it is (the same place and zoom): only what is shown changes
  };
  // the flood studies for a step: off keeps the studies chosen (and their results) but draws none; on draws them again, or every study found for the site the first time
  function floodStep(on) {
    const e = $('floodSet'); if (!e) return; let set; try { set = JSON.parse(e.value || '{}'); } catch (x) { set = {}; } if (!set || typeof set !== 'object' || !set.L) set = { L: {} };
    const ids = Object.keys(set.L);
    if (on) { if (ids.length) for (const id of ids) set.L[id].on = set.L[id].off !== true; else set.auto = true; }
    else { for (const id of ids) { if (!set.L[id].on) set.L[id].off = true; else delete set.L[id].off; set.L[id].on = false; } delete set.auto; }
    e.value = JSON.stringify(set);
  }
  // model space for a new site. Groundwork: just the site – the aerial, the cadastre, road names and house numbers – with no services, contours, flow arrows, levels or
  // overlays (the steps turn on what each needs). Sandpit: a base plan to design on, with the services and contours.
  const msBase = () => {
    const sn = laySetup(APPN === 'Sandpit' ? 'concept' : 'exsite'), keep = layGrab();
    try { layPut(sn); $('showFlow').checked = $('showLevels').checked = $('connNotes').checked = $('hydAn').checked = false; state.ts = 0.5; state.tsBefore = null;   // (model space is seen at true size: half-size text reads best)
      if (APPN === 'Groundwork') { setSvcTicks([]); $('showContours').checked = false; }
      $('opacity').value = '100'; $('buildings').checked = false;   // (model space opens on the Site step: the aerial solid)
      if (APPN === 'Sandpit') $('drainMode').checked = false;   // (Sandpit: the catchment hatching – roof, pavement, ground – off to start with; the catchments themselves always show)
      return layGrab(); } finally { layPut(keep); }
  };
  function msNewSite() {
    msTok++; const sn = msBase();
    state.layouts = []; state.lay = 0; state.msL = { id: 'MS', name: 'Model space', snap: sn }; state.ms = true; state.sheet = 0; state._msPlan = null; state.msRing = 0; layPut(sn); msBody();
  }
  function msBody() { document.body.classList.toggle('msOn', !!state.ms); msHud(); msExpBtn(); }
  function msHud(busy) { const h = $('wsMsHud'); if (!h) return; const m = state.model; h.hidden = !state.ms || !m || m.locality; if (h.hidden) return;
    const t = h.querySelector('.msT'); if (t) t.textContent = 'Model space · true north · about 1:' + (m && m.plan ? m.plan.D : '–'); if (busy != null) h.classList.toggle('busy', !!busy); }
  async function msGo(quiet) {
    if (!MS_ON) return false; if (state.busy) { viewWant({ ms: true }, 'model space'); return false; }
    if (state.ms) { if (state.sheet !== 0) { state.sheet = 0; render(); } return true; }
    layKeep(); const k0 = layKey(); state.ms = true; state.sheet = 0; state.selNote = null; state._msPlan = null; if (window.__setTool) window.__setTool(null); msBody();
    const L = state.msL; if (L.snap) layPut(L.snap); else L.snap = layGrab();
    const k1 = layKey();
    if (k1 === k0 || !state.rec) render();
    else if (L.cache && L.cache.model && state.rec && (L.cache.key === k1 || (L.cache.keyMs && L.cache.keyMs === layKeyMs()))) { state.model = L.cache.model; await setImage(L.cache.imageHref || null); render(); ensureServices(); requestAnimationFrame(() => { try { msCheck(); } catch (e) { /* later */ } }); }   // (back to model space: the plan already drawn, nothing fetched again)
    else { if (!quiet) setStatus('Drawing model space…'); queueRedraw(0); }
    return true;
  }
  window.__msGo = msGo; window.__msOn = () => !!state.ms;
  // model space was moved or zoomed (ws.js tells us when the view settles): when the view gets near the edge of what was fetched, or has been zoomed in or out a fair
  // way, the plan is fetched again around the middle of the view at a scale that brings the text back to its size. The old plan stays until the new one is ready.
  const niceD = d => { if (!(d > 0)) return 500; const e = Math.pow(10, Math.floor(Math.log10(d)) - 1); return Math.max(20, Math.min(10000, Math.round(d / e) * e)); };
  function msLiveD() {   // model space: the scale on the screen right now, as the view is zoomed (the plan is drawn again at it once the view has been still a moment)
    const V = window.__wsView, m = state.model; if (!state.ms || !V || !V.cur || !m || m.locality || !m.plan || !m.plan.ms || state.sheet) return 0;
    const c = V.cur(); if (!c || !(c.s > 0)) return 0;
    const d = m.plan.D * MS_K / c.s;   // (model space's paper is at true size, MS_K screen px to the mm, when the plan is drawn at 1:D) if (!(d > 0) || Math.abs(d / m.plan.D - 1) < 0.005) return m.plan.D;
    const e = Math.pow(10, Math.max(0, Math.floor(Math.log10(d)) - 2)); return Math.round(d / e) * e;   // (three figures: 1:437, 1:1240)
  }
  function msCheck() {
    const V = window.__wsView, m = state.model, plan = $('plan'); if (!state.ms || !V || !V.cur || !m || m.locality || !m.plan || !m.plan.ms || state.sheet || !state.rec || state.busy) return;
    const c = V.cur(), P = m.plan.paper, g = m.plan.pad || SP.PG.pan, W = plan.clientWidth, H = plan.clientHeight; if (!c || !W || !H) return;
    const s0 = Math.min(W / P.w, H / P.h), r = c.s / s0, hw = W / 2 / c.s, hh = H / 2 / c.s, room = Math.min(c.cx - hw + g, P.w + g - (c.cx + hw), c.cy - hh + g, P.h + g - (c.cy + hh));
    const np = msPaperNow(), resized = Math.abs(np.w - P.w) > 25 || Math.abs(np.h - P.h) > 25;
    const ring = (m.plan.ring || 0) > 0;   // (Expand view: zooming out shows what is loaded; more is fetched only once the view runs past it)
    // (any zoom, once the view has been still a moment: drawn again at the scale of the view, so the lines, text, arrows and notes are their normal size on the screen; a wide margin is fetched, so a move alone redraws only when the view nears its edge)
    if (!(r > 1.2 || (!ring && r < 0.83) || (room < 0.2 * g && (!ring || r >= 0.9)) || room < -0.02 * g || resized)) return;
    const G = SP.sheetToGround(m, { pan: [0, 0] }, c.cx, c.cy), D1 = r > 0.83 && r < 1.2 ? m.plan.D : niceD(m.plan.D / r);   // only moved: the same scale, so the photo already fetched is used again
    msNav(G, D1);
  }
  window.__msViewChanged = () => { try { msCheck(); } catch (e) { console.error(e); } };
  window.__msViewGround = () => {   // model space: the corners of the view on screen, on the ground (for searching what is in view)
    const V = window.__wsView, m = state.model, plan = $('plan'); if (!state.ms || !V || !V.cur || !m || m.locality || !m.plan || state.sheet) return null;
    const c = V.cur(), W = plan.clientWidth, H = plan.clientHeight; if (!c || !W || !H) return null; const hw = W / 2 / c.s, hh = H / 2 / c.s;
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(d => SP.sheetToGround(m, { pan: [0, 0] }, c.cx + d[0], c.cy + d[1]));
  };
  window.__msShowPt = (gx, gy) => {   // model space: if a point on the ground (e.g. a development application) is off the screen, zoom out about the middle of the view until it shows
    const V = window.__wsView, m = state.model, plan = $('plan'); if (!state.ms || !V || !V.cur || !m || m.locality || !m.plan || !m.plan.ms || state.sheet || state.busy) return false;
    const c = V.cur(), W = plan.clientWidth, H = plan.clientHeight; if (!c || !W || !H) return false;
    const C = SP.sheetToGround(m, { pan: [0, 0] }, c.cx, c.cy), dist = Math.hypot(gx - C[0], gy - C[1]);
    const hw = W / 2 / c.s * m.plan.D / 1000, hh = H / 2 / c.s * m.plan.D / 1000, need = dist / (Math.min(hw, hh) * 0.85);
    if (!(need > 1)) return true; const vw = V.view; if (!vw) return false; vw.s = c.s / need; vw.fit = false; V.apply(); msCheck(); return true;   // (zoomed out on the screen first, then drawn again at that scale, as a zoom by hand)
  };
  async function msNav(G, D1, showAll) {   // showAll: zoom out afterwards to show all that is loaded (Expand view)
    const m0 = state.model; if (!state.ms || !m0 || m0.locality || !m0.plan.ms || !state.rec) return;
    const tok = ++msTok, stale = () => tok !== msTok || !state.ms || state.model !== m0 || state.busy;
    state.viewOff = [G[0] - m0.plan.cx0, G[1] - m0.plan.cy0]; $('scale').value = 'custom'; setCustom(D1); syncScaleUI(); msHud(true);
    showLoading('Fetching more of the plan round the view…', true); svcLoading++; let svcHeld = true;   // (the loading box, not dimming the plan: the aerial tiles show on it as they come in)
    const done = () => { if (svcHeld) { svcHeld = false; svcLoading--; if (!state.busy && !pendingRedraw) hideLoading(); } };
    try {
      const o = Object.assign(opts(), { reuse: m0 }), model = await SP.generate(state.rec, o, () => {}); if (stale()) return;
      model.svc = {}; if (m0.flood) model.flood = m0.flood; model.zone = m0.zone; model.zoneWhy = m0.zoneWhy; model.zoneTried = m0.zoneTried; if (m0.hose) model.hose = m0.hose; model.bFitInfo = m0.bFitInfo; model.epochsTried = m0.epochsTried;
      const ep = currentEpoch(); let href = null;
      const prev = fetchImagery.lastFor === m0 && fetchImagery.last ? { cv: fetchImagery.last, bbox: m0.imgBBox, epoch: fetchImagery.lastEpoch } : null;
      const jobs = [ep && $('showAerial').checked && !ulCan() ? fetchImagery(model, ep, (d, n) => { if (!stale()) $('loadingMsg').textContent = 'Fetching the aerial imagery round the view – ' + d + ' of ' + n + ' tiles…'; }, { live: aerLiveStart(), prev, focus: G, cancel: stale }).then(h => { href = h; }, () => {}) : null];   // the aerial, the services and the overlays on show are all fetched before the plan is swapped, so nothing blinks
      if (model.within) { for (const c in m0.svc || {}) if (m0.svc[c] && !m0.svc[c].failed) model.svc[c] = m0.svc[c]; } svcFill(model);   // zoomed in within what was fetched: the services and overlays already here do
      for (const c of SP.UG_ORDER.filter(c => $(SVC_BOX[c]).checked && !model.svc[c])) jobs.push(svcGet(c, model).then(v => { model.svc[c] = v; }, () => { model.svc[c] = { cat: c, results: [], count: 0, by: [], failed: 1, tried: 1 }; }));
      const on = povlOn() || {}; model.povl = {}; model.povlLoading = {}; if (model.within) for (const k in m0.povl || {}) if (m0.povl[k] && !m0.povl[k].error) model.povl[k] = m0.povl[k];
      for (const k of Object.keys(on).filter(k => !model.povl[k])) jobs.push(SP.getPlanOverlay(k, model).then(v => { model.povl[k] = v; }, e => { model.povl[k] = { theme: k, results: [], count: 0, tried: 0, failed: 0, by: [], error: String(e.message || e) }; }));
      await Promise.all(jobs.filter(Boolean)); if (stale()) return;
      if (m0._povlCol) model._povlCol = m0._povlCol;   // (an overlay area keeps its colour as model space moves)
      state._msKeep = true; state.model = model; aerLiveClear(true); await setImage(href); if (href && !model.bFitInfo) fitBuildings(model);
      render(); setTimeout(ensureServices, 0);
      if (showAll) { const V = window.__wsView, pl = $('plan'), P = model.plan, ew = P.paper.w + 2 * P.pad, eh = P.paper.h + 2 * P.pad; if (V && V.put && pl.clientWidth) V.put(P.pc[0], P.pc[1], Math.min(pl.clientWidth / ew, pl.clientHeight / eh) * 0.98);
        setStatus('View expanded' + (state.msRing > 1 ? ' (' + state.msRing + ' rings)' : '') + ': all that is loaded is in view – zoom in and move about without waiting.', 'ok'); }
    } catch (e) { if (!stale()) setStatus('Model space could not be fetched around the view: ' + (e.message || e), 'warn'); }
    finally { done(); if (tok === msTok) msHud(false); requestAnimationFrame(syncScaleUI); }
  }
  async function layAdd() {
    if (state.busy) return; const opts2 = Object.keys(PRESET_NAME).filter(k => PRESETS[k] && PRESETS[k].type === 'layout').map(k => ({ label: PRESET_NAME[k], value: k, primary: k === 'concept' }));
    const r = await window.__ask('New layout sheet', 'A new layout sheet of the same site, with its own layers, scale and title. Your drawings, detail plans and sections are shared by all the layout sheets. What kind of plan is it?', opts2.concat([{ label: 'A copy of this layout sheet', value: '=' }]));
    const v = r && (r.value || r); if (!v) return; await layAddAs(v);
  }
  async function layAddAs(v) {   // v: a preset key, or '=' for a copy of the current layout sheet
    if (state.busy) return; layKeep(); const cur = state.layouts[state.lay] || null; if (cur && !cur.snap) cur.snap = layGrab(); const L = { id: 'L' + Date.now().toString(36), name: '', snap: JSON.parse(JSON.stringify(cur ? cur.snap : laySetup(v === '=' ? 'exsite' : v))) };   // (no layout sheet yet, in model space: one set up from scratch)
    if (v === '=' && cur && cur.name) L.name = cur.name + ' (copy)';
    const j = state.layouts.length ? state.lay + 1 : 0; state.layouts.splice(j, 0, L);
    if (cur && cur.cache) Object.defineProperty(L, 'cache', { value: cur.cache, writable: true, configurable: true, enumerable: false });
    await layGo(j, true);
    if (v !== '=') { const t = $('t_title').value.trim(); if (!t || Object.values(PRESET_TITLE).includes(t)) $('t_title').value = 'EXISTING SITE PLAN'; applyPreset(v); if (PRESET_TITLE[v]) $('t_title').value = PRESET_TITLE[v]; }
    renderSheets(); setStatus('Layout sheet ' + window.__sheetDwg(0) + ' – ' + layName(j) + ' added. Its layers, scale and title are its own; switch between layout sheets in Sheets.', 'ok');
  }
  // a layout sheet set up from scratch for a plan type (its preset, the PBG title block, its own title, the automatic scale centred on the site, legend and site details on;
  // the overlays and flood studies only where the plan type has them). The controls on screen are put back afterwards.
  function laySetup(key) {
    const keep = layGrab(), ms = state.ms; state.ms = false;
    try {
      state.frame = 'pbg'; state.preset = 'exsite'; state.planType = 'sketch'; applyPreset(key, true);
      const p = PRESETS[key] || {}; if (!p.povl) { for (const b of povlBoxes()) b.checked = false; state.povlOff = []; syncPovlAll(); } if (!p.flood) floodPick('off');
      $('showLegend').checked = $('showInfo').checked = true; $('t_title').value = PRESET_TITLE[key] || PRESET_TITLE.exsite;
      $('scale').value = ''; setCustom(''); state.viewOff = [0, 0]; $('panx').value = 0; $('pany').value = 0; state.ts = APPN === 'Groundwork' && key === 'loc' ? 1.4 : 1; state.tsBefore = null;   // (Groundwork's locality plan: its text 140%)
      $('opacity').value = '70'; $('buildings').checked = false;   // (sheets: the aerial 30% see-through; the building outlines off, still in Layers)
      return layGrab();
    } finally { state.ms = ms; layPut(keep); }
  }
  function layAddBg(key, quiet) {   // a new layout sheet of this type at the end, in the background: the plan is fetched when the sheet is opened (or exported)
    if (!PRESETS[key]) return -1; layKeep(); const L = { id: 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4), name: '', snap: laySetup(key) };
    state.layouts.push(L); const j = state.layouts.length - 1, fk = 'L' + j; state._freshSheet = fk;
    setTimeout(() => { if (state._freshSheet === fk) { state._freshSheet = null; renderSheets(); } }, 4000);
    renderSheets(); if (!quiet) setStatus('Added the layout sheet ' + layDwg(j) + ' – ' + layName(j) + '. Open it from the tabs at the bottom (its plan is drawn then).', 'ok'); return j;
  }
  window.__layKinds = () => state.layouts.map((L, j) => j === state.lay && !state.ms ? state.preset : L.snap && L.snap.preset);
  window.__layAddBg = layAddBg; window.__layDelete = layDelete; window.__layAddAs = layAddAs;
  // an Earthworks concept plan made by itself the first time earthworks appear on a site (a pad, a retaining wall or an imported design surface): a new layout sheet
  // set up like the Earthworks concept preset, added at the end of the layout sheets. The plan on screen stays as it is; the Sheets panel opens with the new sheet picked out.
  function earthPlanAuto(why) {
    if (APPN === 'Groundwork' || !state.model || state.model.locality || state._earthAuto || !isLayout()) return false;
    const has = (state.layouts || []).some((L, j) => j === state.lay && !state.ms ? state.preset === 'earth' : L.snap && L.snap.preset === 'earth'); if (has) { state._earthAuto = true; return false; }
    layKeep(); const keep = layGrab(); applyPreset('earth', true); $('t_title').value = PRESET_TITLE.earth; const snapE = layGrab(); layPut(keep);
    const L = { id: 'L' + Date.now().toString(36), name: '', snap: snapE }; state.layouts.push(L); const j = state.layouts.length - 1; state._earthAuto = true;
    const fk = 'L' + j; state._freshSheet = fk; setTimeout(() => { if (state._freshSheet === fk) { state._freshSheet = null; const r = document.querySelector('#sheetList .sheetRow.fresh'); if (r) r.classList.remove('fresh'); } }, 4000);
    renderSheets(); if (window.__wsOpenPane) window.__wsOpenPane('sheets');
    const prev = (($('status') && $('status').textContent) || '').trim(); setStatus((prev && !/^(Done|Ready)/.test(prev) ? prev + ' ' : '') + 'An earthworks plan (' + layDwg(j) + ' – ' + layName(j) + ') has been added for the ' + (why || 'earthworks') + ': see Sheets.', 'ok'); return true;
  }
  window.__earthPlanAuto = why => setTimeout(() => earthPlanAuto(why), 0);
  function layDelete(j) {
    if (state.layouts.length < (MS_ON ? 1 : 2) || state.busy || !state.layouts[j]) return; const nm = layName(j);
    if (j === state.lay && !state.ms && state.layouts.length < 2) { msGo().then(() => { state.layouts.splice(j, 1); state.lay = 0; renderSheets(); render(); sheetFit(); setStatus('Layout sheet ' + nm + ' deleted. There are no layout sheets now: add one with + at the bottom, or in Generate plans.', 'ok'); }); return; }   // (the last one, in Groundwork: back to model space)
    if (j === state.lay && state.ms) { state.layouts.splice(j, 1); state.lay = Math.max(0, Math.min(state.lay, state.layouts.length - 1)); render(); setStatus('Layout sheet ' + nm + ' deleted.', 'ok'); return; }
    if (j === state.lay) { const to = j > 0 ? j - 1 : 1; layGo(to).then(() => { state.layouts.splice(j, 1); if (state.lay > j) state.lay--; renderSheets(); render(); setStatus('Layout sheet ' + nm + ' deleted.', 'ok'); }); return; }
    state.layouts.splice(j, 1); if (state.lay > j) state.lay--; render(); setStatus('Layout sheet ' + nm + ' deleted.', 'ok');
  }
  function layMove(j, d) { layMoveTo(j, j + d); }
  function layMoveTo(from, to) {   // a layout sheet moved to another place in the order (Move up / down, or dragging its tab): the drawing numbers go by the order, so they follow
    const L = state.layouts; if (state.busy || from === to || !L[from] || to < 0 || to >= L.length) return;
    const cur = L[state.lay], [x] = L.splice(from, 1); L.splice(to, 0, x); state.lay = Math.max(0, L.indexOf(cur));
    renderSheets(); render(); setStatus('Layout sheet moved: ' + layName(to) + ' is now ' + layDwg(to) + ' – the drawing numbers follow the order of the sheets.', 'ok');
  }
  function syncTitle(prevKey, key) {
    const nt = PRESET_TITLE[key]; if (!nt) return; const cur = $('t_title').value.trim();
    if (!cur || cur === 'EXISTING SITE PLAN' || cur === PRESET_TITLE[prevKey]) $('t_title').value = nt;
  }
  // the external catchments preset: the external catchments (worked out first if there are none), and the plan zoomed out to the standard scale that shows
  // them and the site, centred on them
  // a catchment mostly outside the subject site is an external catchment: drawn in the external style and (if it has a standard name, PR01 …) named EXT01 …;
  // one made external this way goes back to a site catchment if it is reshaped to lie mostly inside the site. Worked out by sampling, kept until the shape or the site changes
  function extSync() {
    const m = state.model; if (!m || m.locality || !state.shapes) return; const R = m.subject && m.subject.rings; if (!R || !R.length) return;
    const inR = (rs, x, y) => { let c = false; for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], q = r[j]; if ((a[1] > y) !== (q[1] > y) && x < (q[0] - a[0]) * (y - a[1]) / (q[1] - a[1]) + a[0]) c = !c; } return c; };
    const sk = R.length + ':' + R[0].length + ':' + R[0][0].join(','), used = () => new Set(state.shapes.filter(x => x.cat).map(x => x.name));
    const nm = pre => { const u = used(); let n = 1; while (u.has(pre + String(n).padStart(2, '0'))) n++; return pre + String(n).padStart(2, '0'); };
    for (const x of state.shapes) {
      if (!x.cat || !x.pts || x.pts.length < 3) continue; const P = (SP.effPts ? SP.effPts(x) : null) || x.pts;
      let k = sk + '|' + P.length; for (let i = 0; i < P.length; i += Math.max(1, P.length >> 3)) k += ';' + P[i][0].toFixed(2) + ',' + P[i][1].toFixed(2);
      if (x._extK !== k) { let a0 = 1e300, b0 = 1e300, a1 = -1e300, b1 = -1e300; for (const q of P) { a0 = Math.min(a0, q[0]); b0 = Math.min(b0, q[1]); a1 = Math.max(a1, q[0]); b1 = Math.max(b1, q[1]); }
        let nIn = 0, nOut = 0; const N = 40; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const px = a0 + (i + 0.5) / N * (a1 - a0), py = b0 + (j + 0.5) / N * (b1 - b0); if (!inR([P], px, py)) continue; if (inR(R, px, py)) nIn++; else nOut++; }
        Object.defineProperty(x, '_extK', { value: k, writable: true, configurable: true, enumerable: false }); Object.defineProperty(x, '_extF', { value: nIn + nOut ? nOut / (nIn + nOut) : 0, writable: true, configurable: true, enumerable: false }); }
      // a type picked by right-click, or an existing catchment from before (not one drawn or worked out on the existing site plan, which goes by where it is), is left as it is
      const out = x._extF > 0.5; if (x.ckSet || (x.exist && !x.exAuto)) continue;
      if (out && !x.ext) { x.ext = true; x.extAuto = true; if (/^(PR|EX)\d+$/.test(x.name || '') || !x.name) x.name = nm('EXT'); }
      else if (!out && x.ext && x.extAuto) { delete x.ext; delete x.extAuto; if (/^EXT\d+$/.test(x.name || '')) x.name = nm(x.exist ? 'EX' : 'PR'); }
    }
  }
  window.__extSync = extSync;
  // an external catchment: the building outlines in it come in as roof areas (structures tagged extB with the catchment's id), so its fraction impervious counts them.
  // Done once, when a catchment first becomes external (with drainage mode on); right-click the catchment to bring them in again, or to take them out
  const extRoofBusy = new Set();
  const inRg = (rs, x, y) => { let c = false; for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], q = r[j]; if ((a[1] > y) !== (q[1] > y) && x < (q[0] - a[0]) * (y - a[1]) / (q[1] - a[1]) + a[0]) c = !c; } return c; };
  async function extRoofs(x, again) {
    const m = state.model; if (!m || m.locality || !x || !x.cat || extRoofBusy.has(x.id)) return; const wkid = m.subject && m.subject.wkid; if (!wkid || !SP.buildingsIn) return;
    const P = ((SP.effPts ? SP.effPts(x) : null) || x.pts || []).map(q => [q[0], q[1]]); if (P.length < 3) return;
    extRoofBusy.add(x.id); const nm = x.name || 'the external catchment';
    if (again) setStatus('Fetching the building outlines in ' + nm + '…');
    try {
      const B = await SP.buildingsIn(P, wkid, 2000);
      if (!state.shapes.includes(x) || state.model !== m) return;   // gone (undone, or another site) while the outlines were on their way
      const R = (m.subject && m.subject.rings) || [], old = state.shapes.filter(y => y.struct && y.extB === x.id), keep = again ? state.shapes.filter(y => !old.includes(y)) : state.shapes;
      const have = keep.filter(y => y.struct && y.pts && y.pts.length >= 3).map(y => y.pts), mb = (m.buildings || []).map(b => b.rings && b.rings[0]).filter(Boolean), add = [];
      for (const b of B) { const [cx, cy] = b.c; if (inRg(R, cx, cy) || have.some(r => inRg([r], cx, cy)) || mb.some(r => inRg([r], cx, cy))) continue;   // on the site (the mapped buildings), or already a roof area
        const pts = b.ring.map(q => [Math.round(q[0] * 1000) / 1000, Math.round(q[1] * 1000) / 1000]); if (pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop(); if (pts.length < 3) continue;
        add.push({ id: state.shapeSeq++, type: 'polygon', pts, col: 'red', w: 0.5, struct: true, extB: x.id }); have.push(pts); }
      if (again && window.__undoPush) window.__undoPush();
      if (again) state.shapes = keep; state.shapes.push(...add); x.bldImp = add.length + (again ? 0 : old.length);
      const area = add.reduce((a, y) => { let t = 0; const P2 = y.pts; for (let i = 0; i < P2.length; i++) { const p = P2[i], q = P2[(i + 1) % P2.length]; t += p[0] * q[1] - q[0] * p[1]; } return a + Math.abs(t / 2); }, 0);
      renderSoon(add.length ? 'Adding the roof areas…' : undefined);
      setTimeout(() => { const c = ((state.model && state.model._cats) || []).find(c => String(c.id) === String(x.id)), man = x.fi != null && x.fi !== '' && isFinite(+x.fi);
        setStatus(add.length ? nm + ': ' + add.length + ' building outline' + (add.length === 1 ? '' : 's') + ' brought in as roof areas (' + Math.round(area).toLocaleString('en-AU') + ' m²)' + (c ? '; its fraction impervious is now ' + (man ? c.fiAuto : c.fi).toFixed(2) + (man ? ' worked out (it keeps the ' + (+x.fi).toFixed(2) + ' typed in)' : '') : '') + '. Edit roof areas moves or reshapes them; right-click the catchment to take them out.' : 'No building outlines in ' + nm + (again ? '.' : ' to bring in as roof areas.'), 'ok'); }, 450);
    } catch (e) { Object.defineProperty(x, '_bldFail', { value: true, writable: true, configurable: true, enumerable: false }); setStatus('The building outlines for ' + nm + ' could not be fetched (' + (e.message || e) + '). Right-click the catchment to try again.', 'warn'); }
    finally { extRoofBusy.delete(x.id); }
  }
  function extRoofSync() {
    if (!state.model || state.model.locality || !$('drainMode').checked || document.body.classList.contains('modeSI')) return;
    { const cats = new Set(state.shapes.filter(x => x && x.cat).map(x => x.id)), ext = state.shapes.filter(x => x && x.cat && x.pts && x.pts.length >= 3 && SP.catKind(x) === 'ext');   // roof areas brought in for a catchment since deleted, and not in another external one: out
      const gone = state.shapes.filter(y => y && y.struct && y.extB != null && !cats.has(y.extB) && y.pts && y.pts.length >= 3 && !ext.some(x => { const c = y.pts.reduce((a, p) => [a[0] + p[0] / y.pts.length, a[1] + p[1] / y.pts.length], [0, 0]); return inRg([x.pts], c[0], c[1]); }));
      if (gone.length) state.shapes = state.shapes.filter(y => !gone.includes(y)); }
    for (const x of state.shapes) if (x && x.cat && x.bldImp == null && !x._bldFail && !extRoofBusy.has(x.id) && x.pts && x.pts.length >= 3 && SP.catKind(x) === 'ext') extRoofs(x, false);
  }
  window.__extRoofs = (x, again) => extRoofs(x, again);
  const extShapes = () => state.shapes.filter(x => x.pts && x.pts.length >= 3 && (x.from && x.from.catext || (x.cat && (x.ext || /^EXT\d/.test(x.name || '')))));
  async function extFit(zoomOnly, only) {   // only: zoom to these shapes (and the site) rather than every external catchment
    const m = state.model; if (!m || m.locality) return; extSync();
    if (only && only.length) { const ex = only.filter(x => x.pts && x.pts.length >= 3); if (ex.length) return fitTo(ex, 'Zoomed out to show the catchment and the site'); }
    if (zoomOnly && !extShapes().length) { setStatus('There are no external catchments yet: press External catchments to work them out, or draw a catchment outside the site.', 'warn'); return; }
    if (!extShapes().length && window.__extCatch) { await window.__extCatch(); for (let i = 0; i < 100 && state.busy; i++) await new Promise(r => setTimeout(r, 100)); }
    const mm = state.model; if (!mm || mm.locality) return; const ex = extShapes();
    if (!ex.length) return; fitTo(ex, 'External catchments');
  }
  function fitTo(ex, what) {
    const mm = state.model; if (!mm || mm.locality) return;
    const th = mm.plan.theta, c = Math.cos(th), s = Math.sin(th); let u0 = 1e18, u1 = -1e18, v0 = 1e18, v1 = -1e18;
    const add = q => { const u = c * q[0] + s * q[1], v = -s * q[0] + c * q[1]; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); };
    for (const x of ex) x.pts.forEach(add); for (const r of mm.subject.rings || []) r.forEach(add);
    const W = SP.planWindow(), du = (u1 - u0) * 1.1 + 4, dv = (v1 - v0) * 1.1 + 4, need = Math.max(du / W[2], dv / W[3]) * 1000;
    const D = SP.SCALES.find(n => n >= need) || Math.ceil(need / 500) * 500;
    const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2, G = [c * uc - s * vc, s * uc + c * vc], X = W[0] + W[2] / 2, Y = W[1] + W[3] / 2, k1 = 1000 / D, u = (X - SP.PG.cx) / k1, v = (SP.PG.cy - Y) / k1;
    state.viewOff = [G[0] - (c * u - s * v) - mm.plan.cx0, G[1] - (s * u + c * v) - mm.plan.cy0]; $('panx').value = 0; $('pany').value = 0; updNudge();
    $('scale').value = SP.SCALES.includes(D) ? String(D) : 'custom'; setCustom(D); setStatus(what + (/^Zoomed/.test(what) ? ' (1:' + D + ')…' : ' at 1:' + D + ', zoomed out to show them all…')); commitScale();
  }
  window.__zoomShapes = list => extFit(true, list);
  if ($('eaPad')) $('eaPad').onclick = () => { if ($('dPad')) $('dPad').click(); }; if ($('eaWall')) $('eaWall').onclick = () => { if ($('dWall')) $('dWall').click(); }; if ($('eaFl')) $('eaFl').onclick = () => { if ($('dFl')) $('dFl').click(); }; if ($('eaPave')) $('eaPave').onclick = () => { if ($('dDpave')) $('dDpave').click(); };   // the Earthworks panel's draw buttons are the drawing tools
  if ($('dCatExtZoom')) $('dCatExtZoom').onclick = () => { if (state.busy) return; extFit(true); };   // Drainage: zoom the plan to the site and every external catchment
  function applyPreset(key, init) {
    if (state.ms && !init) { msPreset(key); return; }
    const p = PRESETS[key]; if (!p || (!init && state.preset === key)) { if (p && p.extFit && !init) extFit(); return; }
    syncTitle(state.preset, key);
    const prev = PRESETS[state.preset] || PRESETS.concept, pc = catOf(prev), nc = catOf(p), wasLay = pc === '', isLay = nc === '';
    if (isLay) {
      if (!wasLay && !init) { state.ts = state.tsBefore || 1; state.tsBefore = null; $('showLegend').checked = $('showInfo').checked = true; }
      const c = p.cfg; setSvcTicks(c.svc); $('connNotes').checked = c.conn; $('hydAn').checked = c.hyd; $('showFlow').checked = c.flow; $('showLevels').checked = c.lev; $('drainMode').checked = c.drain; setDetail(c.ext);
      if (p.povl) { for (const b of povlBoxes()) b.checked = p.povl.includes(b.dataset.k); state.povlOff = []; syncPovlAll(); }
      // (the flood study plans: with the flood level contours)
      if (p.flood) { floodPick(p.flood); if (/^auto/.test(p.flood) && $('floodCont')) $('floodCont').checked = true; }
      if ('cont' in p) $('showContours').checked = !!p.cont;
    } else {
      if (wasLay && !init) { state.tsBefore = state.ts; setDetail(false); }
      setSvcTicks(p.svc || ALL_SVC); $('showFlow').checked = $('showLevels').checked = $('drainMode').checked = $('hydAn').checked = false;
      $('connNotes').checked = !!p.svc && p.svc.includes('water');   // property connection notes: only in the maps that show water
      if (wasLay || pc !== nc) { state.ts = nc === 'loc' ? (APPN === 'Groundwork' ? 1.4 : 3.2) : 1.4; $('showLegend').checked = $('showInfo').checked = false; }   // infrastructure and locality plans: larger text and no legend / site details box until switched on
    }
    if (!init && !!prev.loc !== !!p.loc) { $('scale').value = ''; setCustom(''); state.viewOff = [0, 0]; $('panx').value = 0; $('pany').value = 0; }   // a locality plan and a site plan need very different scales: back to automatic
    const sameExtent = isLay && wasLay && !!prev.side === !!p.side;
    state.preset = key; state.planType = planTypeOf(p); state.sideTable = !!p.side; state.tipIdx = 0; markPreset();
    if (init) return;
    if (p.extFit) { render(); extFit(); return; }
    if (sameExtent) { setStatus('Updating…'); render(); const r = boxFit(); if (r !== 'redraw') setStatus(r ? 'Some of the information boxes cover part of the site at this scale: move them, or zoom out with the scale – button.' : 'Done.', r ? 'warn' : 'ok'); return; }
    if (state.rec) { setStatus('Redrawing…'); queueRedraw(0); } else render();
  }
  // model space has no sheet of its own: a sheet type picked there opens the layout sheet of that kind, or adds one
  async function msPreset(key) {
    if (!PRESETS[key] || state.busy) return; const j = state.layouts.findIndex(L => L.snap && L.snap.preset === key);
    if (j >= 0) { await layGo(j); sheetFit(); setStatus('Opened the layout sheet ' + layDwg(j) + ' – ' + layName(j) + '.', 'ok'); return; }
    await layAddAs(key); sheetFit();
  }
  // the flood studies on a sheet: 'auto' ticks every study found for the site (once they are found), 'off' none
  function floodPick(how) { const e = $('floodSet'); if (!e) return; const a = /^auto(?::(\w+))?$/.exec(how || ''); e.value = JSON.stringify(a ? Object.assign({ L: {}, auto: true }, a[1] ? { res: a[1] } : {}) : { L: {} }); }   // auto: every study found for the site (auto:d / auto:h / auto:dv – drawn as depth, flood level or depth × velocity)
  // the three title block styles: only the masking and the furniture change, so the plan is not fetched or laid out again
  function setFrame(fr) {
    if (!FRAME_IDS[fr] || !isLayout() || state.frame === fr) return;
    state.frame = fr; state.planType = fr === 'pbg' ? 'sketch' : 'clean'; markPreset(); render();
  }
  // your own title block (a DXF): drawn on every sheet in place of the PBG one, with the plan in the clear area it leaves
  function useTitleBlock(tb, quiet) {
    state.customTB = tb || null; SP.setTitleBlock(state.customTB);
    $('tbClear').disabled = !tb; $('tbInfo').textContent = tb ? 'Using ' + tb.name + (tb.full ? ' (a whole sheet, fitted to A1)' : ' (in the bottom right corner)') + ': plan area ' + Math.round(tb.map.w) + ' × ' + Math.round(tb.map.h) + ' mm' + (tb.fields ? ', ' + tb.fields + ' field' + (tb.fields > 1 ? 's' : '') + ' filled in.' : '. No fields found to fill in.') : 'Using the built-in PBG title block.';
    { const b = $('frPbg'); if (b) { if (!b.dataset.lbl) b.dataset.lbl = b.textContent; b.textContent = tb ? 'Your title block' : b.dataset.lbl; } }
    if (quiet) return; if (tb && isLayout() && state.frame !== 'pbg') setFrame('pbg'); else if (state.model) render();
  }
  $('tbLoad').onclick = () => $('tbFile').click();
  $('tbFile').onchange = async () => {
    const f = $('tbFile').files[0]; $('tbFile').value = ''; if (!f) return;
    try { const doc = SP.parseDxf(await f.text()), tb = SP.tbFromDxf(doc, f.name); useTitleBlock(tb); setStatus('Title block ' + f.name + ' loaded. ' + $('tbInfo').textContent.replace(/^Using [^:]*: /, ''), 'ok'); }
    catch (e) { setStatus('That title block could not be used: ' + (e && e.message || e), 'err'); }
  };
  $('tbClear').onclick = () => { useTitleBlock(null); setStatus('Back to the built-in PBG title block.', 'ok'); };
  function setTextScale(v) {
    state.ts = Math.min(2.5, Math.max(0.5, Math.round(v * 10) / 10)); store.set('pbg_ts', String(state.ts)); markPreset();
    if (state.model && state.model.locality) { setStatus('Redrawing…'); queueRedraw(0); }   // the street map is redrawn at a different zoom so its own text changes size
    else if (state.model) renderSoon('Resizing text…');
  }
  const SVC_BOX = { sewer: 'svcSewer', water: 'svcWater', storm: 'svcStorm', power: 'svcPower', ohpower: 'svcOverhead', comms: 'svcComms', gas: 'svcGas' };
  function svcSummary(m) {
    const bits = [];
    for (const cat of SP.UG_ORDER) {
      const d = m.svc && m.svc[cat]; if (!d || !$(SVC_BOX[cat]).checked) continue;
      const lbl = SP.UG[cat].label;
      if (d.count) bits.push(lbl + ': ' + d.count + (d.count === 1 ? ' feature (' : ' features (') + d.by.join(', ') + ')' + (d.failed ? ' – ' + d.failed + ' of ' + d.tried + ' sources did not respond' : ''));
      else if (d.tried) bits.push(lbl + ': ' + (d.failed === d.tried ? 'could not reach the services' : 'nothing published for this location'));
    }
    return bits.join('  ·  ');
  }
