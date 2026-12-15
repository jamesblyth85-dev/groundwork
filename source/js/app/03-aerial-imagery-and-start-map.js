// ==============================================================================================================
// app/03-aerial-imagery-and-start-map.js – Aerial photos (fetched, cached and placed), the start map shown during the address search, and the locality plan's street map.
// ==============================================================================================================
  // ---- the aerial photos downloaded for the site, kept while the page is open (not saved): model space's first, then the sheets'. At most about 60 megapixels –
  // the oldest sheet photos go first; a new site starts afresh.
  const AER = { list: [] };
  function aerSiteKey(m) { const s = m && m.subject; return s ? (s.wkid + '|' + (s.ids ? [...s.ids].sort().join(',') : String(s.lotplan || ''))) : ''; }
  function aerKeep(a) {
    AER.list = AER.list.filter(x => x.site === a.site && !(x.epoch === a.epoch && x.bbox.every((v, i) => Math.abs(v - a.bbox[i]) < 1e-6)));
    AER.list.push(a); let px = AER.list.reduce((t, x) => t + x.cv.width * x.cv.height, 0);
    while (px > 60e6 && AER.list.length > 1) { const i = AER.list.findIndex(x => !x.ms && x !== a); const k = i >= 0 ? i : AER.list.findIndex(x => x !== a); px -= AER.list[k].cv.width * AER.list[k].cv.height; AER.list.splice(k, 1); }
  }
  // ---- the aerial tiles shown on the plan as they arrive (the whole photo replaces them when it is done). Kept in ground coordinates, so they go on whatever plan is on
  // screen – the one being replaced, while model space fetches round a moved view – and are put back if the plan is drawn again before the photo is in.
  const aerLive = { tok: 0, list: [] };
  function aerLiveStart() { aerLiveClear(); return ++aerLive.tok; }
  function aerLiveAdd(blob, bb, tok) { if (tok !== aerLive.tok) return; const url = URL.createObjectURL(blob); aerLive.list.push({ url, bb }); aerLivePaint(); }
  // (soft: the tiles stay on screen until the plan is drawn again, with the whole photo)
  function aerLiveClear(soft) { const old = aerLive.list; aerLive.list = []; aerLive.tok++; const g = soft ? null : document.querySelector('#plan svg #aerLive'); if (g) g.remove(); if (old.length) setTimeout(() => { for (const t of old) { try { URL.revokeObjectURL(t.url); } catch (e) { /* ignore */ } } }, 3000); }
  function aerLivePaint() {
    const m = state.model, svg = document.querySelector('#plan svg'), mc = svg && svg.querySelector('#mapcontent'); if (!m || m.locality || !mc || state.sheet || !aerLive.list.length) return;
    let g = mc.querySelector('#aerLive'); const NS = 'http://www.w3.org/2000/svg';
    if (!g) { g = document.createElementNS(NS, 'g'); g.id = 'aerLive'; const a = mc.querySelector('#aerial'); if (a) a.after(g); else { const r0 = mc.querySelector('rect'); if (r0) r0.after(g); else mc.prepend(g); } }
    const tf = SP.makeTransform(m.plan), k = 1000 / m.plan.D, deg = m.plan.theta * 180 / Math.PI, op = $('opacity') ? (+$('opacity').value / 100 || 0.5) : 0.5, ao = [+$('aerx').value || 0, +$('aery').value || 0];
    g.setAttribute('opacity', String(op)); g.setAttribute('transform', 'translate(' + (ao[0] * k).toFixed(2) + ' ' + (-ao[1] * k).toFixed(2) + ')');
    for (let i = g.childNodes.length; i < aerLive.list.length; i++) {
      const t = aerLive.list[i], c = tf((t.bb[0] + t.bb[2]) / 2, (t.bb[1] + t.bb[3]) / 2), w = (t.bb[2] - t.bb[0]) * k, h = (t.bb[3] - t.bb[1]) * k, im = document.createElementNS(NS, 'image');
      im.setAttribute('href', t.url); im.setAttribute('x', (c[0] - w / 2).toFixed(2)); im.setAttribute('y', (c[1] - h / 2).toFixed(2)); im.setAttribute('width', (w + 0.05).toFixed(2)); im.setAttribute('height', (h + 0.05).toFixed(2));
      im.setAttribute('preserveAspectRatio', 'none'); if (deg) im.setAttribute('transform', 'rotate(' + deg.toFixed(3) + ' ' + c[0].toFixed(2) + ' ' + c[1].toFixed(2) + ')'); g.appendChild(im);
    }
  }

  // "Google-style" street map for the locality plan: OpenFreeMap vector tiles (OpenStreetMap data) drawn with MapLibre in a Google-like palette,
  // with no business / shop / restaurant icons. It is rendered offscreen at exactly the sheet's map window, so labels are sized in paper mm and follow the text size setting.
  const GS_ATTR = '© OpenStreetMap contributors © OpenMapTiles, OpenFreeMap';
  function gsStyle(ppmm, ts, ppM, cosLat) {
    const mm = v => +(v * ppmm * ts).toFixed(2), W = m => +(m / cosLat * ppM * 1.08).toFixed(2);   // road widths: metres on the ground -> px
    const FONT = ['Noto Sans Regular'], FB = ['Noto Sans Bold'], FI = ['Noto Sans Italic'];
    const nm = ['coalesce', ['get', 'name:latin'], ['get', 'name']], isL = ['==', ['geometry-type'], 'LineString'];
    const cls = (...c) => ['in', ['get', 'class'], ['literal', c]];
    const road = (id, classes, w, col, extra) => ({ id, type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['all', isL, cls(...classes), ['!=', ['get', 'brunnel'], 'tunnel']], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: Object.assign({ 'line-color': col, 'line-width': W(w) }, extra || {}) });
    const halo = { 'text-halo-color': '#ffffff', 'text-halo-width': mm(0.45), 'text-halo-blur': 0 };
    return {
      version: 8, glyphs: 'ofm://fonts/{fontstack}/{range}.pbf',
      sources: { omt: { type: 'vector', url: 'ofm://planet' } },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#f6f6f6' } },
        { id: 'lc', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: cls('grass', 'wood'), paint: { 'fill-color': '#dcefe1' } },
        { id: 'lu_green', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: cls('pitch', 'playground', 'cemetery', 'recreation_ground'), paint: { 'fill-color': '#cfeed9' } },
        { id: 'lu_inst', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: cls('school', 'college', 'university', 'hospital', 'stadium'), paint: { 'fill-color': '#ececf0' } },
        { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': '#c9eed3' } },
        { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#a4daf0' } },
        { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': '#a4daf0', 'line-width': W(4) } },
        { id: 'bldg', type: 'fill', source: 'omt', 'source-layer': 'building', paint: { 'fill-color': '#e3e3e3' } },
        road('path', ['path', 'track'], 1.4, '#dbe2e9'),
        road('service', ['service'], 4.5, '#cfdbe6'),
        road('minor', ['minor'], 7.5, '#c8d6e2'),
        road('tertiary', ['tertiary'], 9, '#c8d6e2'),
        road('secondary', ['secondary'], 11, '#bccddb'),
        road('primary', ['primary'], 13, '#b4c7d7'),
        road('trunk', ['trunk', 'motorway'], 15, '#abc0d2'),
        { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: cls('rail', 'transit'), paint: { 'line-color': '#c9ced4', 'line-width': W(2), 'line-dasharray': [3, 3] } },
        { id: 'water_name', type: 'symbol', source: 'omt', 'source-layer': 'water_name', layout: { 'text-field': nm, 'text-font': FI, 'text-size': mm(5), 'text-max-width': 8 }, paint: { 'text-color': '#5e9cc4', 'text-halo-color': '#a4daf0', 'text-halo-width': mm(0.3) } },
        { id: 'road_name', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', filter: cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'),
          layout: { 'symbol-placement': 'line', 'text-field': nm, 'text-font': FB, 'text-size': mm(4.4), 'symbol-spacing': mm(90), 'text-max-angle': 35, 'text-padding': mm(1), 'text-letter-spacing': 0.02, 'text-pitch-alignment': 'viewport', 'text-rotation-alignment': 'map' },
          paint: Object.assign({ 'text-color': '#3f4d5c' }, halo) },
        { id: 'poi_green', type: 'symbol', source: 'omt', 'source-layer': 'poi', filter: cls('park', 'cemetery', 'golf'), layout: { 'text-field': nm, 'text-font': FONT, 'text-size': mm(4.2), 'text-max-width': 7, 'text-padding': mm(1) }, paint: Object.assign({ 'text-color': '#2f8f55' }, halo) },
        { id: 'poi_inst', type: 'symbol', source: 'omt', 'source-layer': 'poi', filter: cls('school', 'college', 'hospital'), layout: { 'text-field': nm, 'text-font': FONT, 'text-size': mm(3.8), 'text-max-width': 7, 'text-padding': mm(1) }, paint: Object.assign({ 'text-color': '#5f6b77' }, halo) },
        { id: 'place', type: 'symbol', source: 'omt', 'source-layer': 'place', filter: cls('suburb', 'neighbourhood', 'quarter', 'town', 'village', 'city', 'hamlet'), layout: { 'text-field': nm, 'text-font': FB, 'text-size': mm(6.2), 'text-transform': 'uppercase', 'text-letter-spacing': 0.18, 'text-max-width': 8 }, paint: Object.assign({ 'text-color': '#9aa6b2' }, halo) }
      ]
    };
  }
  let mlLoaded = false, ofmReg = false, glMax = 0;
  const ofmStat = { tileFail: 0, glyphFail: 0, last: '', n: { json: 0, tile: 0, font: 0 }, ok: { json: 0, tile: 0, font: 0 }, frames: 0, lost: false };
  // Every OpenFreeMap request (map description, tiles, fonts) goes through here instead of MapLibre's own loader, which has no time limit and no retry:
  // on a phone connection one stalled request used to hold the whole map until the 90 s limit. Each request now gets its own time limit and up to 3 tries.
  async function ofmFetch(params, ac) {
    const url = 'https://tiles.openfreemap.org/' + params.url.slice('ofm://'.length);
    const isGlyph = url.indexOf('/fonts/') > 0, isJson = params.type === 'json';
    const kind = isGlyph ? 'font' : isJson ? 'json' : 'tile'; ofmStat.n[kind]++;
    let lastErr;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (ac && ac.signal && ac.signal.aborted) throw new Error('AbortError');
      const ctl = new AbortController(), onAbort = () => ctl.abort(), to = setTimeout(() => ctl.abort(), 10000 + attempt * 4000);
      if (ac && ac.signal) ac.signal.addEventListener('abort', onAbort);
      try {
        const r = await fetch(url, { signal: ctl.signal }); try { const U = new URL(url); SP.logSrc(U.origin + '/' + (U.pathname.split('/')[1] || ''), r.ok || r.status === 404); } catch (e) { /* ignore */ }
        if (r.status === 404 && !isJson) { ofmStat.ok[kind]++; return { data: new ArrayBuffer(0) }; }   // nothing mapped here: an empty tile / font range
        if (!r.ok) throw new Error('HTTP ' + r.status);
        if (isJson) { const j = await r.json(); if (j && j.tiles) j.tiles = j.tiles.map(t => t.replace('https://tiles.openfreemap.org/', 'ofm://')); ofmStat.ok[kind]++; return { data: j }; }
        const ab = await r.arrayBuffer(); ofmStat.ok[kind]++; return { data: ab };
      } catch (e) {
        if (ac && ac.signal && ac.signal.aborted) throw e;
        lastErr = ctl.signal.aborted ? new Error('no response after ' + ((10000 + attempt * 4000) / 1000) + ' s') : e;
        await new Promise(res => setTimeout(res, 400 * (attempt + 1)));
      } finally { clearTimeout(to); if (ac && ac.signal) ac.signal.removeEventListener('abort', onAbort); }
    }
    if (isGlyph) { ofmStat.glyphFail++; return { data: new ArrayBuffer(0) }; }   // a missing font range only loses some labels
    ofmStat.tileFail++; ofmStat.last = (lastErr && lastErr.message) || 'failed';
    throw lastErr || new Error('request failed');
  }
  // time limit that only counts while the page is visible (a phone pauses drawing in a background tab, so the map cannot finish until the person comes back)
  function visTimer(ms, fn) {
    let left = ms, last = performance.now();
    const id = setInterval(() => { const n = performance.now(); if (!document.hidden) left -= n - last; last = n; if (left <= 0) { clearInterval(id); fn(); } }, 400);
    return () => clearInterval(id);
  }
  const gsDiag = () => ' [map description ' + ofmStat.ok.json + '/' + ofmStat.n.json + ', tiles ' + ofmStat.ok.tile + '/' + ofmStat.n.tile + ', fonts ' + ofmStat.ok.font + '/' + ofmStat.n.font + ', frames drawn ' + ofmStat.frames + (document.hidden ? ', page was in the background' : '') + ']';
  // ---- the start map: with no site open, a live street map in a Google-like palette (OpenFreeMap vector tiles, drawn by MapLibre) fills the drawing area,
  // starting on Brisbane. Pan and zoom it; Aerial shows the state's photo under the roads; zoomed in, the lot boundaries show and a click picks a lot
  // (Open this site loads it). A searched address flies the view in to the site, then the site loads.
  function gsLive() {
    const FONT = ['Noto Sans Regular'], FB = ['Noto Sans Bold'], FI = ['Noto Sans Italic'], nm = ['coalesce', ['get', 'name:latin'], ['get', 'name']], isL = ['==', ['geometry-type'], 'LineString'];
    const cls = (...c) => ['in', ['get', 'class'], ['literal', c]], zi = (...a) => ['interpolate', ['exponential', 1.6], ['zoom'], ...a], zl = (...a) => ['interpolate', ['linear'], ['zoom'], ...a];
    const R = (id, classes, w, col, cas, minz) => {
      const f = ['all', isL, cls(...classes), ['!=', ['get', 'brunnel'], 'tunnel']], wc = w.map((v, i) => i % 2 ? +(v * 1.0 + Math.min(2, 0.6 + v * 0.12)).toFixed(2) : v);
      return [{ id: id + '_c', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: f, minzoom: minz || 0, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': cas, 'line-width': zi(...wc) } },
        { id, type: 'line', source: 'omt', 'source-layer': 'transportation', filter: f, minzoom: minz || 0, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': col, 'line-width': zi(...w) } }];
    };
    const halo = { 'text-halo-color': '#ffffff', 'text-halo-width': 1.4, 'text-halo-blur': 0.2 };
    return {
      version: 8, glyphs: 'ofm://fonts/{fontstack}/{range}.pbf',
      sources: { omt: { type: 'vector', url: 'ofm://planet' },
        // the state's cached aerial basemap (the latest public aerial photos, satellite where there are none): ready-made tiles, so it is quick
        aer: { type: 'raster', tileSize: 256, minzoom: 0, maxzoom: 20, tiles: ['https://spatial-img.information.qld.gov.au/arcgis/rest/services/Basemaps/LatestStateProgram_AllUsers/ImageServer/tile/{z}/{y}/{x}'] },
        lots: { type: 'raster', tileSize: 512, minzoom: 15, maxzoom: 21, tiles: [SP.SVC.cad + '/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=512,512&format=png32&transparent=true&dpi=96&layers=show:120&f=image'] },
        pick: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#f1f3f4' } },
        { id: 'lc', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: cls('grass', 'wood'), paint: { 'fill-color': '#d3ecd1' } },
        { id: 'lu_green', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: cls('pitch', 'playground', 'cemetery', 'recreation_ground'), paint: { 'fill-color': '#c4e5c2' } },
        { id: 'lu_inst', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: cls('school', 'college', 'university', 'hospital', 'stadium'), paint: { 'fill-color': '#e8eaed' } },
        { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': '#bfe3bd' } },
        { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#90d1f4' } },
        { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': '#90d1f4', 'line-width': zi(10, 0.6, 14, 2, 18, 6) } },
        { id: 'aer', type: 'raster', source: 'aer', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 150 } },
        { id: 'bldg', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': '#e8e9ed', 'fill-outline-color': '#d9dbe0' } },
        ...R('path', ['path', 'track'], [14, 0.5, 18, 2, 20, 4], '#ffffff', '#dcdcdc', 14),
        ...R('service', ['service'], [13, 0.5, 16, 2, 18, 6, 20, 16], '#ffffff', '#d8d8d8', 13),
        ...R('minor', ['minor'], [11, 0.5, 14, 1.6, 16, 4, 18, 12, 20, 36], '#ffffff', '#d3d3d3', 11),
        ...R('tertiary', ['tertiary'], [9, 0.6, 12, 1.6, 14, 3, 16, 6, 18, 16, 20, 44], '#ffffff', '#cccccc'),
        ...R('secondary', ['secondary'], [8, 0.6, 12, 2, 14, 3.6, 16, 7, 18, 18, 20, 48], '#ffffff', '#c3cad6'),
        ...R('primary', ['primary'], [6, 0.8, 10, 1.8, 12, 3, 14, 5, 16, 9, 18, 22, 20, 54], '#aebbd1', '#97a7c2'),
        ...R('trunk', ['trunk', 'motorway'], [5, 0.8, 10, 2.2, 12, 3.6, 14, 6, 16, 10, 18, 24, 20, 58], '#8da0c2', '#7487ab'),
        { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: cls('rail', 'transit'), minzoom: 10, paint: { 'line-color': '#c3c3c3', 'line-width': zl(10, 0.8, 16, 2), 'line-dasharray': [3, 3] } },
        { id: 'lots', type: 'raster', source: 'lots', minzoom: 15, paint: { 'raster-opacity': zl(15, 0, 16, 0.75), 'raster-fade-duration': 150 } },
        { id: 'pick_f', type: 'fill', source: 'pick', paint: { 'fill-color': '#a4532c', 'fill-opacity': 0.16 } },
        { id: 'pick_l', type: 'line', source: 'pick', paint: { 'line-color': '#a4532c', 'line-width': 3 } },
        { id: 'water_name', type: 'symbol', source: 'omt', 'source-layer': 'water_name', layout: { 'text-field': nm, 'text-font': FI, 'text-size': 12, 'text-max-width': 8 }, paint: { 'text-color': '#3f84bd', 'text-halo-color': '#90d1f4', 'text-halo-width': 1 } },
        { id: 'road_name', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 12, filter: cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'),
          layout: { 'symbol-placement': 'line', 'text-field': nm, 'text-font': FONT, 'text-size': zl(12, 10, 17, 13, 20, 15), 'symbol-spacing': 320, 'text-max-angle': 35, 'text-padding': 2 }, paint: Object.assign({ 'text-color': '#5f6368' }, halo) },
        { id: 'hnum', type: 'symbol', source: 'omt', 'source-layer': 'housenumber', minzoom: 17, layout: { 'text-field': ['get', 'housenumber'], 'text-font': FONT, 'text-size': 10.5, 'text-padding': 2 }, paint: Object.assign({ 'text-color': '#7c8085' }, halo) },
        { id: 'poi_green', type: 'symbol', source: 'omt', 'source-layer': 'poi', minzoom: 13, filter: cls('park', 'cemetery', 'golf'), layout: { 'text-field': nm, 'text-font': FONT, 'text-size': 12, 'text-max-width': 7, 'text-padding': 4 }, paint: Object.assign({ 'text-color': '#2e7d4b' }, halo) },
        { id: 'place_sub', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 10, filter: cls('suburb', 'neighbourhood', 'quarter', 'village', 'hamlet'), layout: { 'text-field': nm, 'text-font': FB, 'text-size': zl(10, 11.5, 15, 15), 'text-max-width': 8, 'text-padding': 4 }, paint: Object.assign({ 'text-color': '#2b2d30' }, halo) },
        { id: 'place_city', type: 'symbol', source: 'omt', 'source-layer': 'place', filter: cls('city', 'town'), layout: { 'text-field': nm, 'text-font': FB, 'text-size': zl(6, 12, 12, 18), 'text-max-width': 8 }, paint: Object.assign({ 'text-color': '#202124' }, halo) }
      ]
    };
  }
  const SM = { map: null, box: null, ui: null, loaded: false, pin: null, pop: null, aer: true };   // (aer: the start map opens on the aerial)
  const smLL = (rec) => rec && rec.lat != null && rec.lon != null && isFinite(+rec.lat) && isFinite(+rec.lon) ? [+rec.lon, +rec.lat] : null;
  async function smOpen(box, onLoad, onFail) {
    if (SM.map && SM.under) smClose();   // (the map under model space: a fresh one for the start screen)
    if (SM.map) return; SM.box = box; SM.loaded = false;
    try {
      if (!mlLoaded) { if (!window.maplibregl) { const sc = document.createElement('script'); sc.textContent = document.getElementById('mlsrc').textContent; document.head.appendChild(sc); } if (!window.maplibregl) throw new Error('no map engine'); mlLoaded = true; }
      if (!ofmReg) { maplibregl.addProtocol('ofm', ofmFetch); ofmReg = true; }
      const mapEl = document.createElement('div'); mapEl.className = 'smMap'; box.appendChild(mapEl);
      const map = new maplibregl.Map({ container: mapEl, style: gsLive(), center: [153.0251, -27.4698], zoom: 10.6, minZoom: 4, maxZoom: 20.5, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, fadeDuration: 120 });
      map.touchZoomRotate.disableRotation(); SM.map = map;
      if (window.ResizeObserver) new ResizeObserver(() => { try { map.resize(); } catch (e) { /* the map has gone */ } }).observe(mapEl);   // the map fills its box whenever the box changes size (a panel opened or closed, the window resized)
      const ui = document.createElement('div'); ui.className = 'smUi'; SM.ui = ui;
      ui.innerHTML = '<div class="smZoom"><button type="button" data-z="1" title="Zoom in">+</button><button type="button" data-z="-1" title="Zoom out">−</button></div>'
        + '<div class="smLayer"><button type="button" data-l="map" class="on">Map</button><button type="button" data-l="aer">Aerial</button></div>'
        + '<div class="smHint" hidden></div><div class="smPin" hidden></div><div class="smPop" hidden></div><div class="smAttr">© OpenStreetMap contributors · OpenFreeMap · lots and aerial © State of Queensland</div>';
      box.appendChild(ui);
      ui.querySelectorAll('[data-z]').forEach(b => b.onclick = () => map.easeTo({ zoom: map.getZoom() + +b.dataset.z, duration: 300 }));
      ui.querySelectorAll('[data-l]').forEach(b => b.onclick = () => smAerial(b.dataset.l === 'aer'));
      const hint = ui.querySelector('.smHint'); let hintT = 0; const say = (t, ms) => { hint.textContent = t; hint.hidden = !t; clearTimeout(hintT); if (t && ms) hintT = setTimeout(() => { hint.hidden = true; }, ms); };
      SM.say = say;
      const place = () => { for (const k of ['pin', 'pop']) { const o = SM[k]; if (!o || !o.ll) continue; const p = map.project(o.ll), el = ui.querySelector(k === 'pin' ? '.smPin' : '.smPop'); el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; } };
      map.on('move', place); SM.place = place;
      map.on('mousemove', e => { mapEl.style.cursor = map.getZoom() >= 15 ? 'pointer' : ''; });
      map.on('click', e => smPick(e.lngLat));
      let failed = false; const fail = why => { if (failed || SM.loaded) return; failed = true; window.__smErr = why; smClose(); if (onFail) onFail(why); };
      const to = setTimeout(() => fail('timed out'), 25000);
      map.once('load', () => { clearTimeout(to); if (failed) return; SM.loaded = true; try { smAerial(SM.aer !== false); } catch (e) { /* the map stays */ } if (onLoad) onLoad(); say('Search an address, or zoom in and click a lot to open it.', 7000); });
      map.on('error', e => { if (SM.loaded) return; const msg = (e && e.error && e.error.message) || 'error'; if ((e && e.sourceId === 'omt' && !e.tile) || /webgl|context/i.test(msg)) fail(msg); });   // (only the map description failing, or no graphics, gives up; a tile or a warning does not)
      map.getCanvas().addEventListener('webglcontextlost', ev => { ev.preventDefault(); fail('graphics'); });
    } catch (e) { window.__smErr = e.message || String(e); smClose(); if (onFail) onFail(e.message || String(e)); }
  }
  function smClose() { if (SM.map) { try { SM.map.remove(); } catch (e) { /* gone */ } } if (SM.box) SM.box.textContent = ''; if (UL.host) UL.host.textContent = ''; document.body.classList.remove('msUnder'); Object.assign(SM, { map: null, ui: null, loaded: false, pin: null, pop: null, under: false }); }
  function smAerial(on) { SM.aer = !!on; const m = SM.map; if (!m) return; m.setLayoutProperty('aer', 'visibility', on ? 'visible' : 'none'); for (const id of ['lc', 'lu_green', 'lu_inst', 'park', 'water', 'bldg']) m.setLayoutProperty(id, 'visibility', on ? 'none' : 'visible');
    if (SM.ui) SM.ui.querySelectorAll('[data-l]').forEach(b => b.classList.toggle('on', (b.dataset.l === 'aer') === SM.aer)); }
  const smPinAt = ll => { SM.pin = { ll }; const el = SM.ui.querySelector('.smPin'); el.hidden = !ll; if (ll) SM.place(); };
  // a click: the lot under it (zoomed in), its address, and Open this site
  async function smPick(ll) {
    const m = SM.map; if (!m) return; const pop = SM.ui.querySelector('.smPop');
    if (m.getZoom() < 15) { SM.say('Zoom in further to pick a lot (the lot boundaries show from street level).', 3500); return; }
    pop.hidden = true; SM.say('Finding the lot…');
    try {
      const q = (url, o) => fetch(url + '?' + new URLSearchParams(Object.assign({ f: 'json' }, o)).toString()).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
      const j = await q(SP.SVC.cad + '/120/query', { geometry: JSON.stringify({ x: ll.lng, y: ll.lat, spatialReference: { wkid: 4326 } }), geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: 'lotplan,locality', returnGeometry: 'true', outSR: '4326' });
      const f = j && j.features && j.features[0]; if (!f) { SM.say('No lot there (it may be a road or water). Click inside a lot.', 3500); m.getSource('pick').setData({ type: 'FeatureCollection', features: [] }); return; }
      const lp = f.attributes.lotplan; m.getSource('pick').setData({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: f.geometry.rings } }] });
      let adds = []; try { const a = await q(SP.SVC.cad + '/0/query', { where: "lotplan='" + String(lp).replace(/'/g, "''") + "'", outFields: 'address,lotplan,latitude,longitude,locality', returnGeometry: 'false', orderByFields: 'address', resultRecordCount: '20' }); adds = (a.features || []).map(x => x.attributes); } catch (e) { adds = []; }
      const a0 = adds[0], rec = a0 ? { address: a0.address, lotplan: a0.lotplan, lat: a0.latitude, lon: a0.longitude, locality: a0.locality } : { address: 'Lot/Plan ' + lp, lotplan: lp, lat: ll.lat, lon: ll.lng, lotOnly: true };
      const e = s2 => String(s2 == null ? '' : s2).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      pop.innerHTML = '<b>' + e(a0 ? a0.address : 'Lot ' + lp) + '</b><small>' + e(lp) + (f.attributes.locality ? ' · ' + e(f.attributes.locality) : '') + (adds.length > 1 ? ' · ' + adds.length + ' addresses on this lot' : '') + '</small><div class="smPopB"><button type="button" class="smOpen">Open this site</button><button type="button" class="smX" title="Close">×</button></div>';
      pop.querySelector('.smOpen').onclick = () => { pop.hidden = true; $('addr').value = rec.address; window.__startSite(rec); };
      pop.querySelector('.smX').onclick = () => { pop.hidden = true; m.getSource('pick').setData({ type: 'FeatureCollection', features: [] }); };
      SM.pop = { ll: [ll.lng, ll.lat] }; pop.hidden = false; SM.place(); SM.say('');
    } catch (err) { SM.say('The lot could not be looked up (' + (err.message || err) + ').', 4000); }
  }
  // fly to a site (as Google Earth does: out, across and down), with a pin on it; resolves when there (or after a few seconds)
  async function smFly(rec) {
    const m = SM.map; if (!m || !SM.loaded) return;
    let ll = smLL(rec);
    if (!ll && rec && rec.lotplan) { try { const r = await fetch(SP.SVC.cad + '/120/query?' + new URLSearchParams({ f: 'json', where: "lotplan='" + String(rec.lotplan).replace(/'/g, "''") + "'", outFields: 'lotplan', returnGeometry: 'true', outSR: '4326' })).then(x => x.json()); const g = r.features && r.features[0] && r.features[0].geometry.rings[0];
      if (g) { let a = 0, b = 0; for (const p of g) { a += p[0]; b += p[1]; } ll = [a / g.length, b / g.length]; } } catch (e) { ll = null; } }
    if (!ll) return; let bb = null;   // the lot itself: the flight ends framing it, and the site opens on that view
    if (rec && rec.lotplan) { try { const r = await fetch(SP.SVC.cad + '/120/query?' + new URLSearchParams({ f: 'json', where: "lotplan='" + String(rec.lotplan).replace(/'/g, "''") + "'", outFields: 'lotplan', returnGeometry: 'true', outSR: '4326' })).then(x => x.json());
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const f of (r.features || [])) for (const ring of (f.geometry && f.geometry.rings) || []) for (const p of ring) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
      if (x1 > x0 && y1 > y0 && x1 - x0 < 0.05 && y1 - y0 < 0.05) bb = [[x0, y0], [x1, y1]]; } catch (e) { bb = null; } }
    SM.ui.querySelector('.smPop').hidden = true; smPinAt(ll); SM.say('Flying to ' + (rec.address || rec.lotplan || 'the site') + '…');
    await new Promise(res => { let done = false; const fin = () => { if (!done) { done = true; res(); } }; m.once('moveend', fin); setTimeout(fin, 6500);
      if (bb) { const cv = m.getCanvas(), pad = Math.round(Math.min(cv.clientWidth, cv.clientHeight) * 0.2); m.fitBounds(bb, { padding: pad, maxZoom: 20, linear: false, speed: 0.75, curve: 1.55, essential: true }); }
      else m.flyTo({ center: ll, zoom: 18.8, speed: 0.75, curve: 1.55, essential: true }); });
    SM.say('Opening ' + (rec.address || 'the site') + '…');
  }
  // ---- the aerial under model space: the start map itself, moved in under the plan when the site opens (just its aerial layer) and kept in step with the model-space view.
  //      The tiles it already has stay, so the site opens on the picture the map flew in to; moving about only fetches the tiles newly in view, as Google Maps does.
  //      Layout sheets, the exports and a dated capture picked in the imagery list still fetch their own aerial.
  const UL = { host: null, key: '', op: -1, raf: 0 }, MERC_C = 40075016.685578;
  const ulEpochBase = () => { const e = currentEpoch(); return !e || !!e.base; };
  function ulCan() { return !!(SM.map && SM.loaded) && !!state.ms && !state.sheet && $('showAerial').checked && ulEpochBase() && !(state.model && state.model.locality) && state.planType !== 'locality'; }
  const ulActive = () => !!(SM.under && ulCan() && state.model && state.model.plan && state.model.plan.ms && document.body.classList.contains('msOn'));
  function ulHostEl() { if (UL.host && UL.host.isConnected) return UL.host; const plan = $('plan'), cv = $('wsCanvas') || (plan && plan.parentNode); if (!cv) return null;
    const h = document.createElement('div'); h.id = 'msUnder'; cv.insertBefore(h, plan && plan.parentNode === cv ? plan : cv.firstChild); UL.host = h; return h; }
  function smAdopt() {
    const m = SM.map; if (!m || !SM.loaded) return false; const host = ulHostEl(); if (!host) return false;
    try {
      for (const L of m.getStyle().layers) m.setLayoutProperty(L.id, 'visibility', L.id === 'aer' ? 'visible' : 'none');
      m.setMaxZoom(24); m.setMinZoom(0); try { m.getSource('pick').setData({ type: 'FeatureCollection', features: [] }); } catch (e) { /* none */ }
      host.appendChild(m.getContainer()); if (SM.ui) SM.ui.remove(); SM.ui = null; SM.pin = null; SM.pop = null; SM.under = true; SM.aer = true; if (SM.box) SM.box.textContent = '';
      m.resize(); UL.key = ''; UL.op = -1; ulLoop(); return true;
    } catch (e) { console.error(e); return false; }
  }
  function ulLoop() { if (UL.raf) return; const tick = () => { UL.raf = 0; if (!SM.map || !SM.under) { document.body.classList.remove('msUnder'); return; } try { ulSync(); } catch (e) { /* the next frame */ } UL.raf = requestAnimationFrame(tick); }; UL.raf = requestAnimationFrame(tick); }
  function ulSync() {
    const on = ulActive(); document.body.classList.toggle('msUnder', on); if (!on) { UL.key = ''; return; }
    const V = window.__wsView, plan = $('plan'), c = V && V.cur && V.cur(), m = state.model; if (!c || !plan) return; const W = plan.clientWidth, H = plan.clientHeight; if (!W || !H) return;
    const mc = SM.map.getContainer(), op = Math.max(0, Math.min(1, (+$('opacity').value || 100) / 100)); if (op !== UL.op) { mc.style.opacity = String(op); UL.op = op; }
    const P = m.plan, key = [c.cx, c.cy, c.s, W, H, P.cx, P.cy, P.D, P.theta, P.cx0, P.cy0].join(); if (key === UL.key) return; UL.key = key;
    const wk = (m.subject && m.subject.wkid) || 7856, g = (x, y) => { const G = SP.sheetToGround(m, { pan: [0, 0] }, x, y); return SP.mgaToMerc(G[0], G[1], wk); };
    const d = 100 / c.s, C = g(c.cx, c.cy), Rt = g(c.cx + d, c.cy), U = g(c.cx, c.cy - d), mpp = Math.hypot(Rt[0] - C[0], Rt[1] - C[1]) / 100; if (!(mpp > 0)) return;
    let z = Math.log2(MERC_C / (512 * mpp)), over = 0; if (z > 24) { over = z - 24; z = 24; }   // (past the map's deepest zoom: the picture is enlarged)
    const R = 6378137, lng = C[0] / R * 180 / Math.PI, lat = (2 * Math.atan(Math.exp(C[1] / R)) - Math.PI / 2) * 180 / Math.PI, brg = Math.atan2(U[0] - C[0], U[1] - C[1]) * 180 / Math.PI;
    const cv = SM.map.getCanvas(); if (Math.abs(cv.clientWidth - W) > 1 || Math.abs(cv.clientHeight - H) > 1) SM.map.resize();
    SM.map.jumpTo({ center: [lng, lat], zoom: z, bearing: brg }); mc.style.transform = over > 0.001 ? 'scale(' + Math.pow(2, over).toFixed(4) + ')' : '';
  }
  function smCam() { const m = SM.map; if (!m || !SM.loaded) return null; const c = m.getCenter(); return { lng: c.lng, lat: c.lat, zoom: m.getZoom() }; }
  const ulHoldD = hc => MERC_C * Math.cos(hc.lat * Math.PI / 180) / (512 * Math.pow(2, hc.zoom)) * 1000 * MS_K;   // the scale (1:D) at which model space at true size shows what the map showed
  function ulHoldView(hc) {   // model space put on the start map's last view: the same middle, the same zoom
    const V = window.__wsView, m = state.model, plan = $('plan'); if (!hc || !V || !V.put || !V.cur || !m || !m.plan || !m.plan.ms || !plan || !plan.clientWidth) return false;
    const c0 = V.cur(); if (!c0) return false; const wk = (m.subject && m.subject.wkid) || 7856, f = (x, y) => { const G = SP.sheetToGround(m, { pan: [0, 0] }, x, y); return SP.mgaToMerc(G[0], G[1], wk); };
    const R = 6378137, T = [hc.lng * Math.PI / 180 * R, R * Math.log(Math.tan(Math.PI / 4 + hc.lat * Math.PI / 360))]; let x = c0.cx, y = c0.cy;
    for (let i = 0; i < 3; i++) { const a = f(x, y), b = f(x + 1, y), c = f(x, y + 1), j11 = b[0] - a[0], j21 = b[1] - a[1], j12 = c[0] - a[0], j22 = c[1] - a[1], det = j11 * j22 - j12 * j21; if (!det) return false;
      const ex = T[0] - a[0], ey = T[1] - a[1]; x += (j22 * ex - j12 * ey) / det; y += (-j21 * ex + j11 * ey) / det; }
    const a = f(x, y), b = f(x + 1, y), per = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!(per > 0) || !isFinite(x) || !isFinite(y)) return false;
    V.put(x, y, per / (MERC_C / (512 * Math.pow(2, hc.zoom)))); return true;
  }
  window.__ulActive = ulActive;
  window.__startMap = { open: smOpen, close: smClose, fly: smFly, adopt: smAdopt, cam: smCam, on: () => !!(SM.map && SM.loaded) };
  async function renderGoogleStyle(model, ts, progress, lowRes) {
    if (!mlLoaded) {
      progress('Loading the map engine…');
      if (!window.maplibregl) { const s = document.createElement('script'); s.textContent = document.getElementById('mlsrc').textContent; document.head.appendChild(s); }
      if (!window.maplibregl) throw new Error('the map engine could not start');
      mlLoaded = true;
    }
    if (!ofmReg) { maplibregl.addProtocol('ofm', ofmFetch); ofmReg = true; }
    ofmStat.tileFail = 0; ofmStat.glyphFail = 0; ofmStat.last = ''; ofmStat.n = { json: 0, tile: 0, font: 0 }; ofmStat.ok = { json: 0, tile: 0, font: 0 }; ofmStat.frames = 0; ofmStat.lost = false;
    const M = model.plan.rep || SP.PG.modes.locality.map, { D, cosLat, cx, cy } = model.plan, R = 6378137, k = D / (1000 * cosLat);   // k: Mercator metres per paper mm (a site report's locality plan: its own A4 window)
    let maxPx = glMax || 8192; if (!glMax) { try { const g = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl'); if (g) { maxPx = Math.min(maxPx, g.getParameter(g.MAX_RENDERBUFFER_SIZE), g.getParameter(g.MAX_VIEWPORT_DIMS)[0]); const x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } } catch (e) {} glMax = maxPx; }
    let ppmm = lowRes ? 1.6 : isSmall() ? 3 : model.plan.rep ? 9 : 4.2; ppmm = Math.min(ppmm, (maxPx - 8) / M.w, (maxPx - 8) / M.h);
    const Wp = Math.round(M.w * ppmm), Hp = Math.round(M.h * ppmm); ppmm = Wp / M.w;
    const ppM = ppmm / k, zoom = Math.log2(ppM * 2 * Math.PI * R / 512);   // px per Mercator metre -> MapLibre zoom (512 px tiles)
    const lon = cx / R * 180 / Math.PI, lat = Math.atan(Math.sinh(cy / R)) * 180 / Math.PI;
    const box = document.createElement('div'); box.style.cssText = `position:fixed;left:-30000px;top:0;width:${Wp}px;height:${Hp}px;overflow:hidden;`; document.body.appendChild(box);
    let map;
    try {
      progress('Drawing the street map…');
      map = new maplibregl.Map({ container: box, style: gsStyle(ppmm, ts, ppM, cosLat), center: [lon, lat], zoom, bearing: 0, pitch: 0, interactive: false, attributionControl: false, fadeDuration: 0, pixelRatio: 1, trackResize: false, preserveDrawingBuffer: true, canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true } });
      let lastErr = ''; map.on('error', e => { lastErr = (e && e.error && e.error.message) || 'error'; }); map.on('render', () => { ofmStat.frames++; });
      map.getCanvas().addEventListener('webglcontextlost', ev => { ev.preventDefault(); ofmStat.lost = true; });
      await new Promise((res, rej) => {
        const stop = visTimer(75000, () => { clearInterval(watch); rej(new Error('timed out loading the map data' + (ofmStat.last ? ' (' + ofmStat.last + ')' : lastErr ? ' (' + lastErr + ')' : '') + gsDiag())); });
        const watch = setInterval(() => { if (ofmStat.lost) { clearInterval(watch); stop(); const er = new Error('the phone ran out of graphics memory' + gsDiag()); er.gl = true; rej(er); } else if (ofmStat.tileFail) { clearInterval(watch); stop(); rej(new Error('the map tiles could not be downloaded (' + ofmStat.last + ')' + gsDiag())); } }, 300);
        map.once('load', () => { clearInterval(watch); stop(); res(); });
        map.once('error', e => { if (!map.loaded()) { clearInterval(watch); stop(); rej(new Error('the map data could not be reached' + (ofmStat.last ? ' (' + ofmStat.last + ')' : e && e.error && e.error.message ? ' (' + e.error.message + ')' : '') + gsDiag())); } });
      });
      await new Promise(res => { const stop = visTimer(45000, res); const chk = () => { if (map.areTilesLoaded() && map.loaded()) { stop(); res(); } else map.once('idle', chk); }; map.triggerRepaint(); chk(); });
      await new Promise(r => setTimeout(r, 400)); map.triggerRepaint();
      await new Promise(res => { const stop = visTimer(15000, res); map.once('idle', () => { stop(); res(); }); });
      if (ofmStat.tileFail) throw new Error('some map tiles could not be downloaded (' + ofmStat.last + ')' + gsDiag());
      if (!map.isSourceLoaded('omt')) throw new Error('no map data came back' + (lastErr ? ' (' + lastErr + ')' : ''));
      const url = map.getCanvas().toDataURL('image/jpeg', 0.92);
      return { url, attr: GS_ATTR, failed: 0, name: 'Google-style map' };
    } finally { try { if (map) map.remove(); } catch (e) {} box.remove(); }
  }

  // street map for the locality plan: Web Mercator raster tiles stitched into one image that exactly covers the sheet's map window
  const tileCache = new Map();
  async function fetchTiles(model, key, progress) {
    const P = SP.locPlan(model, model.plan.locTs || state.ts, key), src = P.src, n = P.tiles.length, HALF = Math.PI * 6378137;
    const MAX = isSmall() ? 12e6 : 26e6; let sc = 1, cw = P.w, ch = P.h;
    if (cw * ch > MAX) { sc = Math.sqrt(MAX / (cw * ch)); cw = Math.round(cw * sc); ch = Math.round(ch * sc); }
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#f2efe9'; ctx.fillRect(0, 0, cw, ch);
    let done = 0, failed = 0, next = 0, lastErr = null;
    async function one(t) {
      const ck = P.key + '/' + P.z + '/' + t.x + '/' + t.y; let bm = tileCache.get(ck);
      if (!bm) {
        for (let attempt = 0; attempt < 3 && !bm; attempt++) {
          const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 12000 + attempt * 6000);
          try { const r = await fetch(src.url(P.z, t.x, t.y), { signal: ctl.signal }); SP.logSrc(String(src.url(0, 0, 0)).replace(/\/tile\/0\/0\/0$/, '').replace(/\/0\/0\/0(\.\w+)?$/, ''), r.ok); if (!r.ok) throw new Error('HTTP ' + r.status); bm = await createImageBitmap(await r.blob()); }
          catch (e) { lastErr = ctl.signal.aborted ? new Error('no response') : e; await new Promise(res => setTimeout(res, 500 * (attempt + 1))); }
          finally { clearTimeout(to); }
        }
        if (!bm) { failed++; done++; progress(done, n); return; }
        if (tileCache.size > 150) tileCache.delete(tileCache.keys().next().value);
        tileCache.set(ck, bm);
      }
      const x = (t.x * P.tm - HALF - P.win.x0) * P.ppm * sc, y = (P.win.y1 - (HALF - t.y * P.tm)) * P.ppm * sc, s = src.px * sc;
      const xr = Math.round(x), yr = Math.round(y);
      ctx.drawImage(bm, xr, yr, Math.round(x + s) - xr, Math.round(y + s) - yr);   // neighbouring tiles share exact pixel edges, so no hairline gaps
      done++; progress(done, n);
    }
    await Promise.all(Array.from({ length: Math.min(4, n) }, async () => { while (next < n) await one(P.tiles[next++]); }));
    if (failed === n) throw new Error('no map tiles could be loaded from ' + src.name + (lastErr ? ' (' + lastErr.message + ')' : '') + '.');
    return { url: cv.toDataURL('image/jpeg', 0.92), attr: src.attr, failed, name: src.name };
  }
  // the lot boundaries over a locality plan: the state cadastre's own drawing of the lots for the map window, every line made light grey
  async function locLots(model) {
    const M = SP.PG.modes.locality.map, { D, cosLat, cx, cy } = model.plan, k = D / (1000 * cosLat), hw = M.w / 2 * k, hh = M.h / 2 * k;
    const sc = Math.min(4, 4000 / M.w, 4000 / M.h), W = Math.round(M.w * sc), H = Math.round(M.h * sc);
    const q = new URLSearchParams({ bbox: [cx - hw, cy - hh, cx + hw, cy + hh].map(v => v.toFixed(2)).join(','), bboxSR: 3857, imageSR: 3857, size: W + ',' + H, format: 'png32', transparent: 'true', dpi: 96, layers: 'show:' + 120, f: 'image' });
    const res = await fetch(SP.SVC.cad + '/export?' + q.toString()); SP.logSrc(SP.SVC.cad, res.ok); if (!res.ok) throw new Error('HTTP ' + res.status);
    const bmp = await createImageBitmap(await res.blob()), cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; const g = cv.getContext('2d'); g.drawImage(bmp, 0, 0);
    const id = g.getImageData(0, 0, cv.width, cv.height), a = id.data; for (let i = 0; i < a.length; i += 4) { if (!a[i + 3]) continue; a[i] = a[i + 1] = a[i + 2] = 165; a[i + 3] = Math.min(255, a[i + 3]); }
    g.putImageData(id, 0, 0); return { url: cv.toDataURL('image/png'), D, cx, cy };
  }
  async function fetchLocalityBase(model, progress) {
    const want = $('locBase').value || 'qld'; let err;
    for (const key of [want, 'qld', 'osm'].filter((k, i, a) => a.indexOf(k) === i)) {   // fall back to the other sources if one cannot be reached
      try {
        let r;
        if (key === 'gstyle') {
          try { r = await renderGoogleStyle(model, model.plan.locTs || state.ts, m => progress(m)); }
          catch (e1) { if (!e1.gl) throw e1; progress('Phone graphics ran short – redrawing the street map smaller…'); r = await renderGoogleStyle(model, model.plan.locTs || state.ts, m => progress(m), true); }
        } else r = await fetchTiles(model, key, progress);
        if (key !== want) r.note = (want === 'gstyle' ? 'The Google-style map' : ((SP.LOC_SOURCES[want] || {}).name || 'The chosen street map')) + ' could not be created (' + (err && err.message || 'unavailable') + '), so ' + r.name + ' was used instead. ';
        return r;
      } catch (e) { err = e; }
    }
    throw err;
  }

  function attribution(model, epoch) {
    if (model.locality) return model.baseAttr ? 'Street map ' + model.baseAttr + '.' : 'Street map not loaded.';
    const bits = [];
    if (epoch) bits.push('Aerial imagery © State of Queensland (Dept of Resources) ' + (epoch.year || '') + ', CC BY' + (epoch.base ? '; Planet Labs where there is no aerial' : ''));
    if (model.buildings && model.buildings.length) bits.push('Building outlines © State of Queensland (Dept of Resources), LiDAR-derived' + (model.bFitInfo && model.bFitInfo.fitted && model.buildings.some(b => b.rings1 && b.rings === b.rings1) ? ', shifted and rotated slightly to the aerial roof lines' : ''));
    bits.push('Cadastre' + (model.cont && model.cont.interval ? ' and ' + model.cont.interval + ' m contours' : '') + ' © State of Queensland (DNRM)');
    bits.push('Linework indicative only – not survey');
    return bits.join('. ') + '.';
  }

  function setImage(dataUrl) {
    if (state.imageBlob) { try { URL.revokeObjectURL(state.imageBlob); } catch (e) { /* ignore */ } }
    state.imageHref = dataUrl; state.imageBlob = null;
    if (!dataUrl) return Promise.resolve();
    return fetch(dataUrl).then(r => r.blob()).then(b => { state.imageBlob = URL.createObjectURL(b); }).catch(() => { state.imageBlob = null; });
  }
  // building outlines fitted to the aerial roof lines (see bldgFit): a brightness grid is made from the aerial, then each outline is nudged onto the roof edges
  function aerialGrid(m, cv) {
    const b = m.imgBBox, g = Math.max(0.25, Math.max(b[2] - b[0], b[3] - b[1]) / 1600), W = Math.max(8, Math.round((b[2] - b[0]) / g)), H = Math.max(8, Math.round((b[3] - b[1]) / g));
    let cur = cv; while (cur.width / 2 >= W && cur.height / 2 >= H) { const n = document.createElement('canvas'); n.width = Math.floor(cur.width / 2); n.height = Math.floor(cur.height / 2); const c = n.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(cur, 0, 0, n.width, n.height); cur = n; }
    const fin = document.createElement('canvas'); fin.width = W; fin.height = H; const fc = fin.getContext('2d', { willReadFrequently: true }); fc.imageSmoothingQuality = 'high'; fc.drawImage(cur, 0, 0, W, H);
    const d = fc.getImageData(0, 0, W, H).data, L = new Float32Array(W * H); for (let i = 0; i < W * H; i++) L[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2];
    const th = m.plan.theta, c = Math.cos(th), sn = Math.sin(th), a0 = +$('aerx').value || 0, a1 = +$('aery').value || 0;   // the aerial slider moves the picture along the page axes: the fit follows the picture as shown
    return { L, W, H, g: (b[2] - b[0]) / W, x0: b[0], y1: b[3], shift: [c * a0 - sn * a1, sn * a0 + c * a1] };
  }
  function fitBuildings(m) {
    const cv = fetchImagery.lastFor === m ? fetchImagery.last : null; if (!m || m.locality || !m.buildings || !m.buildings.length || !cv) return;
    try {
      for (const b of m.buildings) if (b.rings0) b.rings = b.rings0;   // always start again from the GIS outlines
      const r = SP.bldgFit(m.buildings, aerialGrid(m, cv)); m.bFitInfo = r; SP.applyBldgFit(m, $('bFit').checked);
    } catch (e) { m.bFitInfo = null; }
    showFitInfo(m);
  }
  function showFitInfo(m) {
    const r = m && m.bFitInfo, el = $('bFitInfo'); if (!el) return;
    el.textContent = !r ? (m && m.buildings && m.buildings.length ? 'Needs the aerial photo to be loaded.' : '') : r.fitted ? 'Fitted ' + r.fitted + ' of ' + r.n + ' outlines to the aerial: common shift ' + Math.hypot(r.global[0], r.global[1]).toFixed(1) + ' m, typical move ' + r.median.toFixed(1) + ' m.' : 'The outlines already sit on the aerial roof lines.';
  }
