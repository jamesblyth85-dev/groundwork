
/* =========================================================================
   Groundwork – development applications (Brisbane City Council, Development.i)
   Every application lodged with the council within a radius of the site, its documents to preview, download, zip
   or keyword search (PDF text too), and the applications as numbered markers on the plan.
   Development.i does not let other websites read it, so the requests go through a small proxy (a Cloudflare Worker,
   see worker.js): its address is kept in this browser (Connection, at the bottom of the panel).
   ========================================================================= */
const GWDA = (() => {
'use strict';
const DI = 'https://developmenti.brisbane.qld.gov.au';
const LS_PROXY = 'gw.daProxy';
const DEFAULT_PROXY = 'https://gw-devi.jamesblyth85.workers.dev';   // James's Cloudflare Worker (worker.js); Connection can point somewhere else in this browser
const core = typeof SP !== 'undefined' ? SP : null;
const STATUS = [
  { key: 'In Progress', label: 'In progress', short: 'In progress', col: '#c98a00' },
  { key: 'In Progress - On Public Notification', label: 'On public notification', short: 'Public notification', col: '#c0392b' },
  { key: 'Decided', label: 'Decided (current)', short: 'Decided', col: '#2e7d32' },
  { key: 'Past', label: 'Past (superseded)', short: 'Past', col: '#7d7d7d' }
];
const ST = {}; STATUS.forEach(s => { ST[s.key] = s; });

/* ---------------------------------------------------------------- small helpers */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => (n < 10 ? '0' : '') + n;
const fmtDate = ms => { if (!ms || +ms <= 0) return ''; const d = new Date(+ms); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); };
const isoDate = ms => { if (!ms || +ms <= 0) return ''; const d = new Date(+ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const dmyIso = s => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s || ''); return m ? m[3] + '-' + pad(+m[2]) + '-' + pad(+m[1]) : ''; };
const fmtKB = kb => { kb = +kb || 0; return kb >= 1048576 ? (kb / 1048576).toFixed(1) + ' GB' : kb >= 1024 ? (kb / 1024).toFixed(1) + ' MB' : Math.max(1, Math.round(kb)) + ' KB'; };
const fmtDist = m => m == null || isNaN(m) ? '' : m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.round(m) + ' m';
const list = s => String(s || '').split(';').map(x => x.trim()).filter(Boolean);
const cap1 = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const safeName = (s, max) => { s = String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim(); if (max && s.length > max) s = s.slice(0, max).trim(); return s || 'file'; };
const noState = s => String(s || '').replace(/\s+QLD\s+\d{4}\s*$/i, '').replace(/\s{2,}/g, ' ').trim();
const debounce = (fn, ms) => { let t; return function (...a) { clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms); }; };
const csvCell = v => { v = String(v == null ? '' : v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
function distM(lat1, lng1, lat2, lng2) {
  const R = 6371008.8, r = Math.PI / 180, dLa = (lat2 - lat1) * r, dLo = (lng2 - lng1) * r;
  const a = Math.sin(dLa / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}
function circlePoly(lat, lng, radius, n = 64) {
  const pts = [], R = 6371008.8, r = Math.PI / 180, d = radius / R, la = lat * r, lo = lng * r;
  for (let i = 0; i <= n; i++) {
    const b = 2 * Math.PI * (i % n) / n, la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
    pts.push({ Lat: la2 / r, Lng: (lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2))) / r });
  }
  return pts;
}
// run jobs with a limited number at once; stop() says to give up
function pool(items, limit, job, stop) {
  let i = 0, active = 0, done = 0;
  return new Promise(res => {
    if (!items.length) return res();
    const next = () => {
      if (stop && stop()) { if (!active) res(); return; }
      while (active < limit && i < items.length) {
        const k = i++; active++;
        Promise.resolve().then(() => job(items[k], k)).catch(() => {}).then(() => { active--; done++; if (done === items.length || (stop && stop() && !active)) res(); else next(); });
      }
    };
    next();
  });
}

/* ---------------------------------------------------------------- GDA2020 / MGA (Transverse Mercator, Krüger series) */
const TM = (() => {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, FE = 500000, FN = 10000000;
  const n = f / (2 - f), n2 = n * n, n3 = n2 * n, n4 = n3 * n, A = a / (1 + n) * (1 + n2 / 4 + n4 / 64), e = Math.sqrt(f * (2 - f));
  const al = [n / 2 - 2 * n2 / 3 + 5 * n3 / 16 + 41 * n4 / 180, 13 * n2 / 48 - 3 * n3 / 5 + 557 * n4 / 1440, 61 * n3 / 240 - 103 * n4 / 140, 49561 * n4 / 161280];
  const be = [n / 2 - 2 * n2 / 3 + 37 * n3 / 96 - n4 / 360, n2 / 48 + n3 / 15 - 437 * n4 / 1440, 17 * n3 / 480 - 37 * n4 / 840, 4397 * n4 / 161280];
  const r = Math.PI / 180, cm = z => (z * 6 - 183) * r;
  function fwd(lat, lon, zone) {
    const phi = lat * r, lam = lon * r - cm(zone);
    const t = Math.sinh(Math.atanh(Math.sin(phi)) - e * Math.atanh(e * Math.sin(phi)));
    const xi = Math.atan2(t, Math.cos(lam)), eta = Math.atanh(Math.sin(lam) / Math.sqrt(1 + t * t));
    let X = xi, Y = eta; for (let j = 1; j <= 4; j++) { X += al[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta); Y += al[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta); }
    return [FE + k0 * A * Y, FN + k0 * A * X];
  }
  function inv(E, N, zone) {
    const xi = (N - FN) / (k0 * A), eta = (E - FE) / (k0 * A);
    let X = xi, Y = eta; for (let j = 1; j <= 4; j++) { X -= be[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta); Y -= be[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta); }
    const tp = Math.sin(X) / Math.sqrt(Math.sinh(Y) ** 2 + Math.cos(X) ** 2);
    let t = tp; for (let i = 0; i < 6; i++) { const s = t / Math.sqrt(1 + t * t), sig = Math.sinh(e * Math.atanh(e * s)); t -= (t * Math.sqrt(1 + sig * sig) - sig * Math.sqrt(1 + t * t) - tp) / ((1 - e * e) * Math.sqrt(1 + t * t) / (1 + (1 - e * e) * t * t) * Math.sqrt(1 + sig * sig) / Math.sqrt(1 + t * t)); }
    return [Math.atan(t) / r, (cm(zone) + Math.atan2(Math.sinh(Y), Math.cos(X))) / r];
  }
  return { fwd, inv };
})();
const zoneOf = wkid => { wkid = +wkid || 0; return wkid >= 7846 && wkid <= 7859 ? wkid - 7800 : wkid >= 28346 && wkid <= 28359 ? wkid - 28300 : 56; };

/* ---------------------------------------------------------------- the proxy and Development.i requests */
const proxy = () => { let v = ''; try { v = (localStorage.getItem(LS_PROXY) || '').trim(); } catch (e) { /* private window */ } return (v || DEFAULT_PROXY).replace(/\/+$/, ''); };
const setProxy = v => { try { v = String(v || '').trim().replace(/\/+$/, ''); if (v && v !== DEFAULT_PROXY) localStorage.setItem(LS_PROXY, v); else localStorage.removeItem(LS_PROXY); } catch (e) { /* private window */ } };
const logSrc = (path, ok) => { try { if (core && core.logSrc) core.logSrc(DI + path.split('?')[0], ok); } catch (e) { /* only for the Sources panel */ } };
async function req(path, opt) {
  const P = proxy(); if (!P) throw new Error('Set up the Development.i connection first (Connection, at the bottom of this panel).');
  let r;
  try { r = await fetch(P + path, Object.assign({ credentials: 'omit' }, opt || {})); }
  catch (e) { logSrc(path, false); throw new Error('Could not reach the Development.i proxy (' + P.replace(/^https?:\/\//, '') + '). Check the address under Connection, and that you are online.'); }
  logSrc(path, r.ok);
  if (!r.ok) throw new Error(r.status === 403 ? 'The proxy refused the request (403): check worker.js allows this page.' : 'Development.i answered ' + r.status + ' (it may be busy or down: try again in a minute).');
  return r;
}
const getJ = path => req(path).then(r => r.json());
const postJ = (path, body) => req(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
function filterBody(q, start, max, incDA, incBA) {
  return {
    Progress: 'all', StartDateUnixEpochNumber: q.from, EndDateUnixEpochNumber: q.to, DateRangeField: q.df, DateRangeDescriptor: null,
    LotPlan: null, LandNumber: null, PropNumber: null, DANumber: null, BANumber: null, PlumbNumber: null,
    IncludeDA: incDA, IncludeBA: incBA, IncludePlumb: false, LocalityId: null, DivisionId: null, ApplicationTypeId: null, SubCategoryUseId: null, AssessmentLevels: [],
    ShowCode: true, ShowImpact: true, ShowIAGA: true, ShowIAGI: true, ShowNotifiableCode: true, ShowReferralResponse: true, ShowRequest: true,
    PagingStartIndex: start || 0, MaxRecords: max || 500, Boundary: null,
    ViewPort: { BoundaryType: 'POLYGON', GeometryPropertyName: 'geom_point', Boundary: [q.poly || circlePoly(q.lat, q.lng, q.radius)] },
    IncludeAroundMe: false, SortField: q.df === 'decided' ? 'decided' : 'submitted', SortAscending: false, BBox: null, PixelWidth: 800, PixelHeight: 800
  };
}
const docUrl = (d, inline) => proxy() + '/DocumentSearch/downloadFile?fileId=' + encodeURIComponent(d.documentId) + '&fileName=' + encodeURIComponent(d.fileName || 'document') + '&flag=' + (inline ? 'false' : 'true') + '&fileType=' + encodeURIComponent(d.fileextension || 'pdf');
const diAppUrl = a => DI + '/Home/ApplicationDetailsView?appNo=' + encodeURIComponent(a.ramId) + '&type=' + (a.category === 'building' ? 'plan_building_apps' : 'plan_development_apps');

/* ---------------------------------------------------------------- text read from PDFs, kept in this browser */
let idbP = null;
const idb = () => idbP || (idbP = new Promise(res => { try { const q = indexedDB.open('groundwork-da', 1); q.onupgradeneeded = () => q.result.createObjectStore('text'); q.onsuccess = () => res(q.result); q.onerror = () => res(null); } catch (e) { res(null); } }));
const idbGet = keys => idb().then(db => !db || !keys.length ? {} : new Promise(res => { const out = {}, tx = db.transaction('text', 'readonly'), st = tx.objectStore('text'); for (const k of keys) { const r = st.get(k); r.onsuccess = () => { if (r.result) out[k] = r.result; }; } tx.oncomplete = () => res(out); tx.onerror = () => res(out); }));
const idbPut = (k, v) => idb().then(db => db && new Promise(res => { const tx = db.transaction('text', 'readwrite'); tx.objectStore('text').put(v, k); tx.oncomplete = res; tx.onerror = res; }));
const idbClear = () => idb().then(db => db && new Promise(res => { const tx = db.transaction('text', 'readwrite'); tx.objectStore('text').clear(); tx.oncomplete = res; tx.onerror = res; }));
async function pdfLib() {   // Groundwork's own copy of pdf.js (as the overlays use)
  if (!window.pdfjsLib) {
    const src = document.getElementById('pdfsrc'), w = document.getElementById('pdfwsrc');
    if (!src) throw new Error('the PDF reader is not in this page');
    const s = document.createElement('script'); s.textContent = src.textContent; document.head.appendChild(s);
    if (!window.pdfjsLib) throw new Error('the PDF reader could not start');
    if (w) window.pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([w.textContent], { type: 'text/javascript' }));
  }
  return window.pdfjsLib;
}
async function pdfText(buf, stop) {
  const P = await pdfLib(), pdf = await P.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, verbosity: 0 }).promise, pages = [];
  try {
    for (let i = 1; i <= pdf.numPages && !(stop && stop()); i++) {
      let s = '';
      try {
        const tc = await (await pdf.getPage(i)).getTextContent(); let lastY = null, prevEnd = null;
        for (const it of tc.items) {   // lines and spaces rebuilt from the text positions (PDFs often split words into pieces)
          if (typeof it.str !== 'string') continue;
          const tr = it.transform || [1, 0, 0, 10, 0, 0], x = tr[4], y = tr[5], h = Math.abs(tr[3]) || Math.abs(tr[0]) || 10;
          if (lastY != null && Math.abs(y - lastY) > h * 0.5) s += '\n';
          else if (prevEnd != null && it.str && x - prevEnd > h * 0.18 && !/\s$/.test(s) && !/^\s/.test(it.str)) s += ' ';
          s += it.str; if (it.hasEOL) s += '\n'; prevEnd = x + (it.width || 0); lastY = y;
        }
      } catch (e) { s = ''; }
      pages.push(s.replace(/[ \t]+/g, ' '));
    }
  } finally { try { pdf.destroy(); } catch (e) { /* ignore */ } }
  return pages;
}

/* ---------------------------------------------------------------- a zip of stored (not recompressed) files */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipBlob(files) {   // files: [{ name, data: Uint8Array, date }]
  const parts = [], cen = [], enc = new TextEncoder(); let off = 0;
  const dosT = d => ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dosD = d => (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
  for (const f of files) {
    const nm = enc.encode(f.name), d = f.date instanceof Date && !isNaN(f.date) && f.date.getFullYear() >= 1980 ? f.date : new Date(), c = crc32(f.data), sz = f.data.length;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dosT(d), true); h.setUint16(12, dosD(d), true);
    h.setUint32(14, c, true); h.setUint32(18, sz, true); h.setUint32(22, sz, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
    parts.push(h.buffer, nm, f.data);
    const C = new DataView(new ArrayBuffer(46));
    C.setUint32(0, 0x02014b50, true); C.setUint16(4, 20, true); C.setUint16(6, 20, true); C.setUint16(8, 0x0800, true); C.setUint16(10, 0, true); C.setUint16(12, dosT(d), true); C.setUint16(14, dosD(d), true);
    C.setUint32(16, c, true); C.setUint32(20, sz, true); C.setUint32(24, sz, true); C.setUint16(28, nm.length, true); C.setUint32(42, off, true);
    cen.push(C.buffer, nm); off += 30 + nm.length + sz;
  }
  const cl = cen.reduce((t, p) => t + (p.byteLength || p.length), 0), E = new DataView(new ArrayBuffer(22));
  E.setUint32(0, 0x06054b50, true); E.setUint16(8, files.length, true); E.setUint16(10, files.length, true); E.setUint32(12, cl, true); E.setUint32(16, off, true);
  return new Blob(parts.concat(cen, [E.buffer]), { type: 'application/zip' });
}
function saveBlob(blob, name) {
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}

/* ---------------------------------------------------------------- state */
const S = {
  key: '', site: null, q: null, apps: [], byId: {}, docs: {}, subs: {}, pos: {}, text: {}, gen: 0,
  f: { status: Object.fromEntries(STATUS.map(s => [s.key, true])), types: {}, stages: {}, level: '' },
  kw: '', terms: [], sort: 'dist', visible: [], matches: {}, open: {}, num: {}, ft: { run: false, stop: false }
};
const model = () => { const s = window.__SPState; return s && s.model && !s.model.locality ? s.model : null; };
const keyOf = m => { const s = (m && m.subject) || {}; return (s.ids ? [...s.ids].sort().join(',') : String(s.lotplan || '')) + '@' + s.wkid; };
function siteOf(m) {
  if (!m || !m.subject) return null;
  const s = m.subject, zone = zoneOf(s.wkid); let lat = +s.lat, lng = +s.lon;
  const rings = s.rings || []; let cx = 0, cy = 0, n = 0;
  for (const R of rings) for (const p of R) { cx += p[0]; cy += p[1]; n++; }
  if (n) { const ll = TM.inv(cx / n, cy / n, zone); if (isFinite(ll[0]) && isFinite(ll[1])) { lat = ll[0]; lng = ll[1]; } }   // the middle of the site's lots
  if (!isFinite(lat) || !isFinite(lng)) return null;
  const st = window.__SPState || {}, rec = st.rec || {}, adr = noState(rec.address || (document.getElementById('addr') || {}).value || '');
  return { lat, lng, zone, label: adr || ('Lot ' + (s.lotplan || '')), lotplan: s.lotplan || '', lga: String(s.lga || ''), brisbane: /BRISBANE/i.test(String(s.lga || '')), key: keyOf(m) };
}

/* ---------------------------------------------------------------- the plan: numbered markers (a hook the core calls) */
function hook(m, o, tf, M) {
  if (!S.apps.length || !S.site || keyOf(m) !== S.key || !document.getElementById('daPlan') || !document.getElementById('daPlan').checked) return null;
  if (document.querySelector('.wsPane[data-k="das"]') && (!window.__daOn || !(window.__SPState && window.__SPState.ms))) return null;   // (only in model space, while the Nearby DAs panel is open: not on any sheet)
  const TS = Math.min(3, Math.max(0.4, +(o && o.textScale) || 1)), z = S.site.zone, out = [], f2 = v => (+v).toFixed(2);
  const inM = p => p[0] > M.x - 2 && p[0] < M.x + M.w + 2 && p[1] > M.y - 2 && p[1] < M.y + M.h + 2;
  if (S.q.poly) {   // searched in a view: its rectangle
    const P = S.q.poly.map(p => { const g = TM.fwd(p.Lat, p.Lng, z); return tf(g[0], g[1]); });
    out.push(`<path data-layer="EX-DEV-APPLICATIONS" d="M${P.map(q => f2(q[0]) + ' ' + f2(q[1])).join('L')}Z" fill="none" stroke="#a4532c" stroke-width="${f2(0.35 * TS)}" stroke-dasharray="${f2(2.5 * TS)} ${f2(1.5 * TS)}"/>`);
  } else { // the search radius
    const c = TM.fwd(S.site.lat, S.site.lng, z), p0 = tf(c[0], c[1]), p1 = tf(c[0] + S.q.radius, c[1]), rr = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    out.push(`<circle data-layer="EX-DEV-APPLICATIONS" cx="${f2(p0[0])}" cy="${f2(p0[1])}" r="${f2(rr)}" fill="none" stroke="#a4532c" stroke-width="${f2(0.35 * TS)}" stroke-dasharray="${f2(2.5 * TS)} ${f2(1.5 * TS)}"/>`);
  }
  const MS = !!(window.__SPState && window.__SPState.ms), K = MS ? 2 : 1;   // (model space: the markers twice the size)
  if (S.sel && S.lot && S.lot[S.sel]) {   // the application picked in the list: its property outlined in a glow
    let d = ''; for (const R of S.lot[S.sel]) for (const ring of R) d += ring.map((c, i) => { const q = tf(c[0], c[1]); return (i ? 'L' : 'M') + f2(q[0]) + ' ' + f2(q[1]); }).join('') + 'Z';
    if (d) out.push(`<g data-layer="EX-DEV-APPLICATIONS" pointer-events="none"><path d="${d}" fill="#ffd21f" fill-opacity="0.18" stroke="#ffd21f" stroke-opacity="0.55" stroke-width="${f2(2.6 * TS * K)}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#ff6a00" stroke-width="${f2(0.7 * TS * K)}" stroke-linejoin="round"/></g>`);
  }
  const placed = [], r = 2.8 * TS * K, DROP = 9.5 * TS;   // DROP: the markers sit below the lot's house number and lot on plan, a leader back to the spot
  // one marker a property: the applications at the same spot (over the same lot) grouped, the count on the marker, the list when clicked
  const groups = new Map();
  for (const a of S.visible) { const p = S.pos[a.ramId]; if (!p) continue; const g = TM.fwd(p.lat, p.lng, z), q = tf(g[0], g[1]); if (!inM(q)) continue;
    const key = Math.round(g[0] / 2) + ',' + Math.round(g[1] / 2); if (!groups.has(key)) groups.set(key, { q, apps: [] }); groups.get(key).apps.push(a); }
  const rank = a => ({ 'In Progress - On Public Notification': 0, 'In Progress': 1, 'Decided': 2, 'Past': 3 })[a.progress] ?? 4;
  for (const G of [...groups.values()].reverse()) {   // the nearest drawn last, on top
    const q = G.q, apps = G.apps, one = apps.length === 1, top = apps.slice().sort((x, y) => rank(x) - rank(y))[0], y0 = q[1] + DROP + r;
    let x = q[0], y = y0, k = 0;   // separate properties whose markers would overlap fan out
    while (placed.some(P => Math.hypot(P[0] - x, P[1] - y) < r * 1.6) && k < 12) { k++; const ang = k * 2.4; x = q[0] + Math.cos(ang) * r * 1.7 * Math.ceil(k / 6); y = y0 + Math.sin(ang) * r * 1.7 * Math.ceil(k / 6); }
    placed.push([x, y]);
    const s = ST[top.progress] || STATUS[3], lab = one ? String(S.num[top.ramId]) : String(apps.length), selA = apps.some(a => a.ramId === S.sel), R = one ? r : r * 1.12;
    const tip = one ? S.num[top.ramId] + '. ' + top.ramId + ' – ' + top._addr + ' – ' + top.applicationType + ' – ' + s.label : apps.length + ' applications at ' + top._addr + ' – click for the list';
    out.push(`<g data-layer="EX-DEV-APPLICATIONS" class="daMk" data-da="${esc(top.ramId)}" data-dag="${esc(apps.map(a => a.ramId).join('|'))}" style="cursor:pointer"><title>${esc(tip)}</title>` +
      `<path d="M${f2(q[0])} ${f2(q[1])}L${f2(x)} ${f2(y - R)}" stroke="#000" stroke-width="${f2(0.18 * TS * K)}" stroke-dasharray="${f2(0.8 * TS)} ${f2(0.6 * TS)}"/><circle cx="${f2(q[0])}" cy="${f2(q[1])}" r="${f2(0.45 * TS * K)}" fill="#000"/>` +
      (selA ? `<circle cx="${f2(x)}" cy="${f2(y)}" r="${f2(R * 1.55)}" fill="#ffd21f" fill-opacity="0.45" stroke="#ff6a00" stroke-width="${f2(0.35 * TS * K)}"/>` : '') +
      (one ? '' : `<circle cx="${f2(x + R * 0.18)}" cy="${f2(y - R * 0.18)}" r="${f2(R)}" fill="#fff" stroke="#000" stroke-width="${f2(0.25 * TS * K)}"/>`) +
      `<circle cx="${f2(x)}" cy="${f2(y)}" r="${f2(R)}" fill="${s.col}" stroke="#000" stroke-width="${f2(0.25 * TS * K)}"/>` +
      `<text x="${f2(x)}" y="${f2(y + 1.03 * TS * K)}" text-anchor="middle" font-size="${f2((lab.length > 2 ? 2.3 : 2.9) * TS * K)}" font-weight="700" fill="#fff" font-family="Arial" pointer-events="none">${esc(lab)}</text></g>`);
  }
  return { svg: out.join('') };
}
if (core && core.setDaHook) core.setDaHook(hook);

/* ---------------------------------------------------------------- the panel */
if (typeof document !== 'undefined') (() => {
  const $ = id => document.getElementById(id);
  const root = () => $('detDA');
  const q1 = sel => root() && root().querySelector(sel);
  const redraw = () => { if (window.__renderSoon) window.__renderSoon(); };
  const say = (t, kind) => { const e = $('daStatus'); if (e) { e.className = 'daStatus' + (kind ? ' ' + kind : ''); e.textContent = t || ''; } };
  const I = {
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v12M6.5 10.5 12 16l5.5-5.5M4 20h16"/></svg>',
    ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>'
  };

  // ---- the site the panel is for
  function syncSite() {
    const m = model(), box = $('daSite'); if (!box) return;
    const s = siteOf(m);
    if (!s) { box.innerHTML = '<b>No site yet.</b> Find a site first: the applications are searched for round it.'; $('daFind').disabled = true; return; }
    $('daFind').disabled = false; if ($('daFindView')) $('daFindView').disabled = !(window.__SPState && window.__SPState.ms);
    box.innerHTML = 'Round <b>' + esc(s.label) + '</b>' + (s.lotplan ? ' (' + esc(s.lotplan) + ')' : '') + (s.brisbane ? '' : '<br><span class="daWarn">This site is not in Brisbane City Council\'s area: Development.i only holds Brisbane applications.</span>');
    if (S.key && s.key !== S.key && S.apps.length) clearResults('The site changed: find the applications again for this site.');
  }
  function clearResults(msg) {
    S.gen++; S.apps = []; S.byId = {}; S.docs = {}; S.subs = {}; S.pos = {}; S.open = {}; S.matches = {}; S.visible = []; S.num = {}; S.key = ''; S.site = null; S.q = null;
    const r = $('daRes'); if (r) r.hidden = true; const l = $('daList'); if (l) l.innerHTML = '';
    say(msg || ''); stopProg(); redraw();
  }

  // ---- connection
  function paintConn() {
    const P = proxy(), c = q1('.daConn'); if (!c) return;
    q1('[data-k=proxy]').value = P;
    $('daConnState').textContent = P === DEFAULT_PROXY ? '(built in)' : P ? 'through ' + P.replace(/^https?:\/\//, '') : 'Not set up yet';
    $('daConnState').className = 'daConnState ' + (P ? 'ok' : 'warn');
    if (!P) c.open = true;
  }
  async function testConn(btn) {
    const v = q1('[data-k=proxy]').value.trim(); setProxy(v); paintConn();   // an empty box goes back to the built-in proxy
    btn.disabled = true; say('Testing the connection…');
    try { const j = await getJ('/Filter/GetStatusTypes'); if (!Array.isArray(j)) throw new Error('the proxy answered, but not with Development.i\'s data'); say('Connected: Development.i answers through the proxy.', 'ok'); }
    catch (e) { say(e.message, 'err'); }
    btn.disabled = false;
  }

  // ---- search
  const where = q => q.view ? 'in the view' : 'within ' + fmtDist(q.radius);
  // the search's own keyword and types (in the panel, before Find): applications that don't match are left out as they arrive, before the slow part (locating each and listing its documents)
  const kwTerms = s => { const t = []; String(s || '').replace(/"([^"]+)"|(\S+)/g, (m0, a, b) => { const v = (a || b || '').toLowerCase().trim(); if (v) t.push(v); return ''; }); return t; };
  const QTY = { mcu: /material change/i, rol: /reconfigur/i, opw: /operational/i, bw: /building work/i };
  const QTY_NAME = { mcu: 'MCU', rol: 'ROL', opw: 'OPW', bw: 'building work', oth: 'other' };
  const typeOk = (a, ty) => { if (!ty || !ty.length) return true; const ts = a._types.length ? a._types : [a.applicationType || ''];
    return ts.some(t => ty.some(k => k === 'oth' ? !Object.values(QTY).some(rx => rx.test(t)) : QTY[k].test(t))); };
  const qOk = (a, q) => typeOk(a, q.ty) && (!q.terms || q.terms.every(w => a._hay.includes(w)));
  const qNarrow = q => (q.terms && q.terms.length ? 'matching “' + q.kw + '”' : '') + (q.ty && q.ty.length ? (q.terms && q.terms.length ? ', ' : '') + q.ty.map(k => QTY_NAME[k]).join(', ') + ' only' : '');
  function readQ(opt) {
    const s = siteOf(model()); if (!s) { say('Find a site first.', 'warn'); return null; }
    let poly = null, vr = 0;
    if (opt && opt.view) {   // the part of model space on screen: its four corners, as latitude and longitude
      const G = window.__msViewGround && window.__msViewGround(); if (!G) { say('Open model space to search the view.', 'warn'); return null; }
      poly = G.map(g => { const ll = TM.inv(g[0], g[1], s.zone); return { Lat: ll[0], Lng: ll[1] }; }); poly.push(Object.assign({}, poly[0]));
      vr = Math.max(...poly.map(p => distM(s.lat, s.lng, p.Lat, p.Lng)));
      if (vr > 20000) { say('The view is too big to search (it reaches over 20 km from the site): zoom in a little first.', 'warn'); return null; } }
    const radius = Math.round(+$('daRadius').value);
    if (!poly && !(radius >= 10 && radius <= 20000)) { say('The radius must be 10 m to 20 km (20000 m).', 'warn'); return null; }
    const incDA = $('daDA').checked, incBA = $('daBA').checked; if (!incDA && !incBA) { say('Tick at least one kind of application.', 'warn'); return null; }
    const fv = $('daFrom').value, tv = $('daTo').value; let from = fv ? new Date(fv + 'T00:00:00').getTime() : null, to = tv ? new Date(tv + 'T23:59:59').getTime() : null;
    if (from && !to) to = Date.now() + 864e5; if (to && !from) from = new Date('2000-01-01T00:00:00').getTime();
    if (from && to && from > to) { say('The start date is after the end date.', 'warn'); return null; }
    const kw = ($('daQKw') || {}).value ? $('daQKw').value.trim() : '', ty = [...document.querySelectorAll('#daQTy [data-qt].on')].map(b => b.dataset.qt);
    return Object.assign({ site: s, lat: s.lat, lng: s.lng, radius, from, to, df: $('daDF').value === 'decided' ? 'decided' : 'submitted', incDA, incBA, kw, terms: kwTerms(kw), ty }, poly ? { view: true, poly, radius: Math.round(vr) } : {});
  }
  const BIG_R = 5000;   // a search reaching further than this (m) is checked with the person first
  function bigAsk(q) {   // a big search: say it may take a long time and find too many, and offer to narrow it down first. Resolves true to go ahead.
    return new Promise(res => {
      const kinds = q.incDA && q.incBA ? 'development and building applications' : q.incDA ? 'development applications only' : 'building applications only';
      const dates = q.from || q.to ? (q.df === 'decided' ? 'decided ' : 'lodged ') + (q.from ? new Date(q.from).toLocaleDateString('en-AU') : '') + ' to ' + (q.to ? new Date(Math.min(q.to, Date.now())).toLocaleDateString('en-AU') : 'now') : 'all dates';
      const w = dialog('This is a big search',
        '<p>' + (q.view ? 'The view reaches ' : 'This searches ') + fmtDist(q.radius) + (q.view ? ' from the site.' : ' round the site.') + ' A search that big covers a large part of the city: it may take a long time (several minutes), and it can find thousands of applications, which are slow to locate, list and download.</p>' +
        '<p>At the moment it is ' + esc(kinds) + ', ' + esc(dates) + (qNarrow(q) ? ', ' + esc(qNarrow(q)) : '') + '.' + (qNarrow(q) ? ' (The keyword and types narrow the list as it comes in, so the locating and listing is quicker, but every application in the area is still asked for.)' : '') + '</p>' +
        '<p>Would you like to cancel and narrow it down first – a smaller radius, a shorter date range, only development or only building applications, a keyword or some application types – and then search again?</p>',
        [['Cancel and refine', 'no', true], ['Search anyway', 'go']]);
      let done = false; const fin = v => { if (!done) { done = true; ob.disconnect(); res(v); } };
      const ob = new MutationObserver(() => { if (!w.isConnected) fin(false); }); ob.observe(document.body, { childList: true });   // (closed any other way: cancelled)
      w.querySelector('[data-k=go]').onclick = () => { fin(true); w.remove(); };
    });
  }
  async function find(opt) {
    const q = readQ(opt); if (!q) return;
    if (q.radius > BIG_R && !(await bigAsk(q))) { say('Search cancelled. Narrow it down (radius, dates, development or building) and press Find again.'); if (!q.view) { $('daRadius').focus(); $('daRadius').select(); } return; }
    if (!proxy()) { paintConn(); say('Set up the Development.i connection first (Connection, below).', 'warn'); q1('.daConn').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
    const gen = ++S.gen;
    Object.assign(S, { key: q.site.key, site: q.site, q, apps: [], byId: {}, docs: {}, subs: {}, pos: {}, open: {}, matches: {}, visible: [], num: {} });
    S.f.types = {}; S.f.stages = {}; S.f.level = '';
    $('daFind').disabled = true; $('daList').innerHTML = ''; $('daRes').hidden = true;
    prog('Finding applications…', null);
    try {
      const groups = []; if (q.incDA) groups.push([true, false]); if (q.incBA) groups.push([false, true]);
      const seen = {}, nar = qNarrow(q); let got = 0;
      for (const [da, ba] of groups) {   // Development.i keeps the two groups as separate layers, so they are asked for one at a time
        for (let start = 0; start < 20000; start += 500) {
          const d = await postJ('/Home/ApplicationFilterCSVPaged', filterBody(q, start, 500, da, ba)); if (gen !== S.gen) return;
          const a = d.applications || []; for (const x of a) if (!seen[x.ramId]) { seen[x.ramId] = 1; got++; const p = prep(x); if (qOk(p, q)) S.apps.push(p); }
          prog('Finding applications… ' + got + (d.totalRecords ? ' of ' + d.totalRecords : '') + (nar ? ' (' + S.apps.length + ' ' + nar + ')' : ''), d.totalRecords ? got / d.totalRecords : null);
          if (a.length < 500) break;
        }
      }
      S.found = got;
    } catch (e) { if (gen === S.gen) { stopProg(); $('daFind').disabled = false; say(e.message, 'err'); } return; }
    for (const a of S.apps) S.byId[a.ramId] = a;
    $('daFind').disabled = false; stopProg();
    const nar = qNarrow(q);
    if (!S.apps.length) { say(nar && S.found ? S.found + ' application' + (S.found === 1 ? '' : 's') + ' ' + where(q) + ', but none ' + nar + '. Try other words or types, or clear them.' : 'No applications ' + where(q) + ' for those dates. Try ' + (q.view ? 'zooming out' : 'a bigger radius') + ' or a wider date range.', 'warn'); redraw(); return; }
    $('daRes').hidden = false; chips(); apply();
    say(S.apps.length + ' application' + (S.apps.length === 1 ? '' : 's') + ' ' + where(q) + (nar ? ' ' + nar + ' (of ' + S.found + ' found)' : '') + '. Locating them and listing their documents…', 'ok');
    await locate(q, gen); if (gen !== S.gen) return;
    await listAllDocs(gen); if (gen !== S.gen) return;
    say(S.apps.length + ' application' + (S.apps.length === 1 ? '' : 's') + ' ' + (q.view ? 'in the view' : 'within ' + fmtDist(q.radius) + ' of ' + q.site.label) + (nar ? ', ' + nar + ' (of ' + S.found + ' found)' : '') + '.', 'ok');
  }
  function prep(a) {
    const d = a.description || '', t = a.applicationType || ''; let addr = d, who = '';
    const k = t ? d.indexOf(' - ' + t) : -1;
    if (k > 0) { addr = d.slice(0, k); who = d.slice(k + 3 + t.length).replace(/^\s*-\s*/, ''); }
    else if (t && d.indexOf(t) === 0) { addr = ''; who = d.slice(t.length).replace(/^\s*-\s*/, ''); }   // no address on record
    else { const p = d.split(' - '); addr = p[0]; if (p.length > 2) who = p.slice(2).join(' - '); }
    a._addr = noState(addr) || 'Address not listed'; a._who = who.trim(); a._types = list(t); a._u1 = list(a.useLevel1); a._u2 = list(a.useLevel2);
    a._brief = a._u2.length ? cap1(a._u2.join(', ')) : a._u1.length ? a._u1.join(', ') : t;
    a._rec = +a.dateReceived || 0; a._dec = +a.dateDecided || 0;
    a._hay = [a.ramId, d, a.useLevel1, a.useLevel2, a.stage, a.assessmentLevel, a.assessmentOfficer].join(' ').toLowerCase();
    return a;
  }
  async function locate(q, gen) {
    const add = f => {
      const id = f && f.properties && f.properties.application_number; if (!id || !f.geometry || f.geometry.type !== 'Point') return;
      const c = f.geometry.coordinates, dd = distM(q.lat, q.lng, c[1], c[0]), p = S.pos[id];
      if (!p || dd < p.dist) S.pos[id] = { lat: c[1], lng: c[0], dist: dd };
    };
    prog('Locating the applications…', null);
    const groups = []; if (q.incDA) groups.push([true, false]); if (q.incBA) groups.push([false, true]);
    for (const [da, ba] of groups) {   // a point for each land parcel, so a big search has many more points than applications
      try {
        for (let start = 0; start < 100000; start += 10000) {
          const g = await postJ('/Geo/GetApplicationFilterResults', filterBody(q, start, 10000, da, ba)); if (gen !== S.gen) return;
          let n = (g.features || []).length; (g.features || []).forEach(add);
          for (const k of Object.keys(g.multiSpot || {})) for (const f of g.multiSpot[k] || []) { add(f); n++; }
          if (n < 10000 || start + 10000 >= (g.numberMatched || 0)) break;
        }
      } catch (e) { /* the rest are looked up one by one */ }
    }
    if (gen !== S.gen) return; apply(true);
    const miss = S.apps.filter(a => !S.pos[a.ramId]); let n = 0;
    if (miss.length) prog('Locating the applications… 0 of ' + miss.length, 0);
    await pool(miss, 6, a => getJ('/Geo/GetApplicationById?applicationId=' + encodeURIComponent(a.ramId) + '&appType=' + (a.category === 'building' ? 'building' : 'development')).then(g => {
      if (gen !== S.gen) return; (g.features || []).forEach(add); for (const k of Object.keys(g.multiSpot || {})) for (const f of g.multiSpot[k] || []) add(f);
    }).then(() => { n++; if (gen === S.gen) prog('Locating the applications… ' + n + ' of ' + miss.length, n / miss.length); }), () => gen !== S.gen);
    if (gen === S.gen) { stopProg(); apply(true); }
  }

  // ---- documents
  function fetchDocs(id) {
    let r = S.docs[id]; if (r && r.state !== 'error') return r.p;
    r = S.docs[id] = { state: 'loading', list: [] };
    r.p = req('/DocumentSearch/GetResult?searchText=&datefile=&applicationId=' + encodeURIComponent(id) + '&isSubCategory=false', { method: 'POST' }).then(x => x.json()).then(d => {
      r.list = ((d && d.data) || []).map(x => Object.assign(x, { _iso: dmyIso(x.fileDate), _hay: ((x.fileName || '') + ' ' + (x.category || '')).toLowerCase() }));
      r.list.sort((a, b) => a._iso < b._iso ? 1 : a._iso > b._iso ? -1 : 0); r.state = 'done'; return r.list;
    }).catch(e => { r.state = 'error'; r.err = e.message; return []; });
    return r.p;
  }
  function fetchSubs(id) {
    let r = S.subs[id]; if (r) return r.p;
    r = S.subs[id] = { state: 'loading', list: [] };
    r.p = req('/DocumentSearch/GetResult?searchText=&datefile=&applicationId=' + encodeURIComponent(id) + '&isSubCategory=true', { method: 'POST' }).then(x => x.json())
      .then(d => { r.list = ((d && d.data) || []).map(x => Object.assign(x, { _iso: dmyIso(x.fileDate), _sub: true })); r.state = 'done'; return r.list; }).catch(() => { r.state = 'error'; return []; });
    return r.p;
  }
  async function listAllDocs(gen) {
    const ids = S.apps.map(a => a.ramId).filter(id => !S.docs[id] || S.docs[id].state === 'error'); let n = 0;
    if (!ids.length) return;
    prog('Listing documents… 0 of ' + ids.length + ' applications', 0);
    const refresh = debounce(() => { if (gen === S.gen) { counts(); if (S.terms.length) apply(true); } }, 400);
    await pool(ids, 6, id => fetchDocs(id).then(() => { n++; if (gen === S.gen) { prog('Listing documents… ' + n + ' of ' + ids.length + ' applications', n / ids.length); refresh(); } }), () => gen !== S.gen);
    if (gen !== S.gen) return; stopProg(); counts();
    const want = []; for (const a of S.apps) for (const d of (S.docs[a.ramId] || {}).list || []) if (!S.text[d.documentId]) want.push(d.documentId);
    const got = await idbGet(want); Object.assign(S.text, got); if (Object.keys(got).length) { ftBtn(); if (S.terms.length) apply(true); }
  }
  function counts() { for (const el of document.querySelectorAll('#daList .daApp')) { const r = S.docs[el.dataset.id], s = el.querySelector('.daDc'); if (s) s.textContent = !r ? '' : r.state === 'loading' ? '(…)' : r.state === 'error' ? '(!)' : '(' + r.list.length + ')'; } ftBtn(); }
  const isPdf = d => String(d.fileextension || '').toLowerCase() === 'pdf';
  function ftBtn() {
    const b = q1('[data-k=ft]'); if (!b) return; let tot = 0, rd = 0;
    for (const a of S.visible) for (const d of (S.docs[a.ramId] || {}).list || []) if (isPdf(d)) { tot++; if (S.text[d.documentId]) rd++; }
    b.textContent = rd && rd >= tot ? 'PDF text read' : rd ? 'Search inside PDFs (' + rd + '/' + tot + ')' : 'Search inside PDFs';
  }
  function docsHtml(id) {
    const r = S.docs[id];
    if (!r || r.state === 'loading') { fetchDocs(id).then(() => { counts(); paintDocs(id); }); return '<div class="daMsg">Loading documents…</div>'; }
    if (r.state === 'error') return '<div class="daMsg">Could not list the documents (' + esc(r.err) + '). <button type="button" class="daLink" data-a="retry">Try again</button></div>';
    const hit = (S.matches[id] || {}).docs || {};
    let h = r.list.length ? r.list.map(d => docRow(d, !!hit[d.documentId])).join('') : '<div class="daMsg">No documents are published online for this application.</div>';
    const sb = S.subs[id];
    if (!sb) h += '<div class="daSub">Submissions received <button type="button" class="daLink" data-a="subs">show</button></div>';
    else if (sb.state === 'loading') h += '<div class="daSub">Submissions received</div><div class="daMsg">Loading…</div>';
    else h += '<div class="daSub">Submissions received (' + sb.list.length + ')</div>' + (sb.list.length ? sb.list.map(d => docRow(d, false)).join('') : '<div class="daMsg">None.</div>');
    return h;
  }
  function docRow(d, hit) {
    const ext = String(d.fileextension || '').toLowerCase(), t = S.text[d.documentId];
    return '<div class="daDoc' + (hit ? ' hit' : '') + '" data-doc="' + esc(d.documentId) + '"' + (d._sub ? ' data-sub="1"' : '') + '>' +
      '<span class="daExt ' + esc(ext) + '">' + esc(ext || '?') + '</span>' +
      '<div class="daDn"><a data-a="prev" title="Preview: ' + esc(d.fileName) + '">' + hl(d.fileName) + '</a><small>' + hl(d.category || '') + ' · ' + esc(d.fileDate || '') + ' · ' + fmtKB(d.fileSize) + (t && t.n ? ' · ' + t.n + ' pp' : '') + '</small></div>' +
      '<span class="daDa"><button type="button" class="daIb" data-a="prev" title="Preview">' + I.eye + '</button><a class="daIb" href="' + esc(docUrl(d, false)) + '" download data-a="dl" title="Download (its progress shows at the bottom right)">' + I.down + '</a></span></div>';
  }
  function paintDocs(id) { for (const el of document.querySelectorAll('#daList .daApp[data-id="' + id + '"] .daDl, #daPop .daApp[data-id="' + id + '"] .daDl')) el.innerHTML = docsHtml(id); }
  const findDoc = (id, did) => [].concat((S.docs[id] || {}).list || [], (S.subs[id] || {}).list || []).find(d => d.documentId === did) || null;

  // ---- preview (a window over the page)
  let pv = null;
  function preview(id, doc, page) {
    closePv();
    const a = S.byId[id], lst = (doc._sub ? (S.subs[id] || {}).list : (S.docs[id] || {}).list) || [doc];
    const w = document.createElement('div'); w.id = 'daPv'; w.tabIndex = -1;
    w.innerHTML = '<div class="daPvBox" role="dialog" aria-modal="true" aria-label="Document preview"><div class="daPvHd">' +
      '<button type="button" class="daIb" data-m="p" title="Previous document (←)">' + I.prev + '</button><button type="button" class="daIb" data-m="n" title="Next document (→)">' + I.next + '</button>' +
      '<div class="daPvT"></div><a class="btn sm" data-m="dl" download>Download</a><a class="btn sm" data-m="tab" target="_blank" rel="noopener">New tab</a>' +
      '<button type="button" class="daIb" data-m="x" title="Close (Esc)">' + I.x + '</button></div><div class="daPvBd"><iframe title="Document preview"></iframe></div><span class="daPvGrip" title="Drag to resize"></span></div>';
    document.body.appendChild(w); pv = { w, lst, i: Math.max(0, lst.indexOf(doc)) };
    const show = (i, pg) => {
      pv.i = (i + lst.length) % lst.length; const d = lst[pv.i], u = docUrl(d, true) + '#page=' + (pg || 1) + '&view=Fit&zoom=page-fit';   // (opens on the first page, or the page asked for, the whole page in view)
      w.querySelector('.daPvT').innerHTML = '<b>' + esc(d.fileName) + '</b><small>' + esc((a ? a.ramId + ' · ' : '') + (d.category || '') + ' · ' + (d.fileDate || '') + ' · ' + fmtKB(d.fileSize)) + ' · ' + (pv.i + 1) + ' of ' + lst.length + '</small>';
      w.querySelector('[data-m=dl]').href = docUrl(d, false); w.querySelector('[data-m=tab]').href = u;
      const f = document.createElement('iframe'); f.title = 'Document preview'; f.src = u; w.querySelector('iframe').replaceWith(f);
      const bd = w.querySelector('.daPvBd'); let ld = bd.querySelector('.daPvLd'); if (!ld) { ld = document.createElement('div'); ld.className = 'daPvLd'; bd.appendChild(ld); }   // (a large document takes a while to come: say so until it shows)
      ld.textContent = 'Loading ' + (d.fileName || 'the document') + (d.fileSize ? ' (' + fmtKB(d.fileSize) + ')' : '') + '…'; ld.hidden = false;
      const off = () => { if (pv && pv.lst[pv.i] === d) ld.hidden = true; }; f.addEventListener('load', off); setTimeout(off, 120000);
    };
    show(pv.i, page);
    { // drag the corner to resize the window (the frame is covered while dragging, so the PDF doesn't take the pointer)
      const box = w.querySelector('.daPvBox'), grip = w.querySelector('.daPvGrip'); let st = null;
      grip.addEventListener('pointerdown', e => { e.preventDefault(); const r = box.getBoundingClientRect(); st = { x: e.clientX, y: e.clientY, w: r.width, h: r.height }; box.classList.add('sizing'); grip.setPointerCapture(e.pointerId); });
      grip.addEventListener('pointermove', e => { if (!st) return; box.style.width = Math.max(420, Math.min(innerWidth - 16, st.w + 2 * (e.clientX - st.x))) + 'px'; box.style.height = Math.max(300, Math.min(innerHeight - 16, st.h + 2 * (e.clientY - st.y))) + 'px'; });
      const end = () => { st = null; box.classList.remove('sizing'); }; grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
    }
    w.addEventListener('click', e => { if (e.target === w) return closePv(); const b = e.target.closest('[data-m]'); if (!b) return; const k = b.dataset.m; if (k === 'dl') { e.preventDefault(); dlDoc(lst[pv.i]); } else if (k === 'x') closePv(); else if (k === 'p') show(pv.i - 1); else if (k === 'n') show(pv.i + 1); });
    w.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closePv(); } else if (e.key === 'ArrowLeft') show(pv.i - 1); else if (e.key === 'ArrowRight') show(pv.i + 1); });
    w.focus();
  }
  function closePv() { if (pv) { pv.w.remove(); pv = null; } }

  // ---- filters, keyword and the list
  function chips() {
    const ty = {}, sg = {}, lv = {}, sc = {};
    for (const a of S.apps) { for (const t of a._types) ty[t] = (ty[t] || 0) + 1; const s = a.stage || 'Not stated'; sg[s] = (sg[s] || 0) + 1; if (a.assessmentLevel) lv[a.assessmentLevel] = (lv[a.assessmentLevel] || 0) + 1; sc[a.progress] = (sc[a.progress] || 0) + 1; }
    const ch = (o, k) => Object.keys(o).sort((x, y) => o[y] - o[x]).map(v => '<button type="button" class="daChip" data-' + k + '="' + esc(v) + '">' + esc(v) + ' <i>' + o[v] + '</i></button>').join('') || '<span class="hint">None.</span>';
    $('daSt').innerHTML = STATUS.map(s => '<button type="button" class="daChip' + (S.f.status[s.key] ? ' on' : '') + '" data-st="' + esc(s.key) + '"><span class="daDot" style="background:' + s.col + '"></span>' + esc(s.label) + ' <i>' + (sc[s.key] || 0) + '</i></button>').join('');
    $('daStg').innerHTML = ch(sg, 'sg'); $('daTy').innerHTML = ch(ty, 'ty');
    $('daLv').innerHTML = '<option value="">Any assessment level</option>' + Object.keys(lv).sort().map(k => '<option value="' + esc(k) + '">' + esc(k) + ' (' + lv[k] + ')</option>').join('');
  }
  const passes = a => {
    if (ST[a.progress] && !S.f.status[a.progress]) return false;
    const ty = Object.keys(S.f.types); if (ty.length && !a._types.some(t => S.f.types[t])) return false;
    const sg = Object.keys(S.f.stages); if (sg.length && !S.f.stages[a.stage || 'Not stated']) return false;
    if (S.f.level && a.assessmentLevel !== S.f.level) return false;
    return true;
  };
  const allIn = (h, t) => t.every(x => h.indexOf(x) >= 0);
  function match(a) {
    const t = S.terms, hits = [], docs = {};
    for (const d of (S.docs[a.ramId] || {}).list || []) {
      const nm = allIn(d._hay, t), tx = S.text[d.documentId], pages = []; let snip = '';
      if (tx && tx.pages) {
        tx._lc = tx._lc || tx.pages.join('\n').toLowerCase();
        if (allIn(tx._lc, t)) {
          tx._pl = tx._pl || tx.pages.map(p => p.toLowerCase());
          tx._pl.forEach((p, i) => { if (t.some(x => p.indexOf(x) >= 0)) pages.push(i + 1); });
          const fp = tx._pl.findIndex(p => p.indexOf(t[0]) >= 0);
          if (fp >= 0) { const s0 = tx._pl[fp].indexOf(t[0]), o = tx.pages[fp]; snip = hl(o.slice(Math.max(0, s0 - 80), Math.min(o.length, s0 + t[0].length + 100)).replace(/\s+/g, ' ')); }
        }
      }
      if (nm || pages.length) { docs[d.documentId] = true; hits.push({ d, pages, snip }); }
    }
    return allIn(a._hay, t) || hits.length ? { hits, docs } : null;
  }
  function hl(s) {
    s = esc(s); if (!S.terms.length) return s;
    const rx = new RegExp('(' + S.terms.map(t => esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
    return s.replace(rx, '<mark>$1</mark>');
  }
  function apply(keep) {
    const base = S.apps.filter(passes); S.matches = {};
    let vis = base;
    if (S.terms.length) { vis = []; for (const a of base) { const m = match(a); if (m) { S.matches[a.ramId] = m; vis.push(a); } } }
    const D = a => S.pos[a.ramId] ? S.pos[a.ramId].dist : 1e9;
    const SORT = { dist: (x, y) => D(x) - D(y) || y._rec - x._rec, new: (x, y) => y._rec - x._rec, old: (x, y) => x._rec - y._rec, dec: (x, y) => y._dec - x._dec || y._rec - x._rec };
    vis.sort(SORT[S.sort] || SORT.dist);
    S.visible = vis; S.num = {}; vis.forEach((a, i) => { S.num[a.ramId] = i + 1; });
    paintList(keep);
    const hid = S.apps.length - base.length;
    $('daSum').innerHTML = '<b>' + vis.length + '</b> of ' + S.apps.length + ' ' + where(S.q) + (S.q.from || S.q.to ? ', ' + (S.q.df === 'decided' ? 'decided ' : 'lodged ') + fmtDate(S.q.from) + ' – ' + fmtDate(Math.min(S.q.to, Date.now())) : '') + (hid ? ' · ' + hid + ' hidden by the filters' : '') + (S.terms.length ? ' · matching “' + esc(S.kw) + '”' : '');
    const miss = vis.filter(a => !S.pos[a.ramId]).length; $('daPlanN').textContent = miss ? '(' + (vis.length - miss) + ' located so far)' : '';
    ftBtn(); redraw();
  }
  let lim = 40;
  function paintList(keep) {
    if (!keep) lim = 40;
    const L = $('daList');
    if (!S.visible.length) { L.innerHTML = '<div class="daEmpty">Nothing matches the ' + (S.terms.length ? 'keyword and ' : '') + 'filters.' + (S.terms.length && !Object.keys(S.text).length ? ' To search inside the documents, press <b>Search inside PDFs</b>.' : '') + '</div>'; return; }
    let h = S.visible.slice(0, lim).map(card).join('');
    if (S.visible.length > lim) h += '<button type="button" class="btn sm daMore" data-a="more">Show ' + Math.min(40, S.visible.length - lim) + ' more (' + (S.visible.length - lim) + ' left)</button>';
    L.innerHTML = h;
    for (const id of Object.keys(S.open)) { const d = L.querySelector('.daApp[data-id="' + id + '"] details'); if (d) { d.open = true; paintDocs(id); } }
  }
  function card(a) {
    const s = ST[a.progress] || { col: '#555', short: a.progress }, p = S.pos[a.ramId], r = S.docs[a.ramId], m = S.matches[a.ramId];
    const dc = !r ? '' : r.state === 'loading' ? '(…)' : r.state === 'error' ? '(!)' : '(' + r.list.length + ')';
    const meta = ['Lodged <b>' + fmtDate(a._rec) + '</b>'];
    if (a._dec) meta.push('decided <b>' + fmtDate(a._dec) + '</b>');
    if (a.assessmentLevel) meta.push(esc(a.assessmentLevel));
    if (a.appealResult && a.appealResult !== 'Not Applicable') meta.push('appeal: ' + esc(a.appealResult));
    let hits = '';
    if (m && m.hits.length) hits = '<div class="daHits"><div class="daHh">In ' + m.hits.length + ' document' + (m.hits.length === 1 ? '' : 's') + '</div>' + m.hits.slice(0, 5).map(x =>
      '<div class="daHit"><a data-a="hp" data-doc="' + esc(x.d.documentId) + '" data-pg="' + (x.pages[0] || '') + '">' + hl(x.d.fileName) + '</a>' +
      (x.pages.length ? ' <span class="daPg">p.' + x.pages.slice(0, 8).map(n => '<button type="button" data-a="hp" data-doc="' + esc(x.d.documentId) + '" data-pg="' + n + '">' + n + '</button>').join('') + (x.pages.length > 8 ? ' +' + (x.pages.length - 8) : '') + '</span>' : '') +
      (x.snip ? '<small>…' + x.snip + '…</small>' : '') + '</div>').join('') + (m.hits.length > 5 ? '<div class="hint">…and ' + (m.hits.length - 5) + ' more, highlighted under Documents.</div>' : '') + '</div>';
    return '<div class="daApp" data-id="' + esc(a.ramId) + '" style="border-left-color:' + s.col + '">' +
      '<div class="daHd"><span class="daNo" style="background:' + s.col + '" title="Its number on the plan">' + S.num[a.ramId] + '</span><div class="daT"><b>' + hl(a._addr) + '</b><small>' + hl(a.ramId) + (p ? ' · ' + fmtDist(p.dist) : '') + '</small></div></div>' +
      '<div class="daBadge" style="background:' + s.col + '">' + esc(s.short) + (a.stage && a.stage !== 'Public Notification' ? ' · ' + esc(a.stage) : '') + '</div>' +
      '<div class="daTy">' + a._types.map(t => '<span>' + esc(t) + '</span>').join('') + '</div>' +
      '<p class="daBrief">' + hl(a._brief) + '</p>' +
      '<p class="daMeta">' + meta.join(', ') + (a.assessmentOfficer ? '<br>Officer: ' + esc(a.assessmentOfficer) : '') + (a._who ? '<br>' + hl(a._who) : '') + '</p>' + hits +
      '<details class="daDocs"><summary>Documents <span class="daDc">' + dc + '</span></summary><div class="daDl"></div></details>' +
      '<div class="daAct"><button type="button" class="btn sm" data-a="zip" title="Every document of this application, in one zip">Download all</button>' +
      '<a class="btn sm" href="' + esc(diAppUrl(a)) + '" target="_blank" rel="noopener" title="The application on Development.i">Development.i</a></div></div>';
  }

  // ---- progress
  let progStop = null;
  function prog(t, frac, stop) { const p = $('daProg'); if (!p) return; p.hidden = false; $('daProgT').textContent = t; $('daProgF').style.width = frac == null ? '30%' : Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%'; if (stop !== undefined) { progStop = stop; $('daProgX').hidden = !stop; } }
  function stopProg() { const p = $('daProg'); if (p) p.hidden = true; progStop = null; if ($('daProgX')) $('daProgX').hidden = true; }

  // ---- downloads on their way: a tray at the bottom right of the screen (over the preview too), a line for each with the size so far and Stop
  const fmtMB = b => b >= 1048576 ? (b / 1048576).toFixed(b >= 104857600 ? 0 : 1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const dlPath = d => '/DocumentSearch/downloadFile?fileId=' + encodeURIComponent(d.documentId) + '&fileName=' + encodeURIComponent(d.fileName || 'document') + '&flag=true&fileType=' + encodeURIComponent(d.fileextension || 'pdf');
  function dlItem(name, onStop) {
    let tray = $('daDlTray'); if (!tray) { tray = document.createElement('div'); tray.id = 'daDlTray'; document.body.appendChild(tray); }
    const row = document.createElement('div'); row.className = 'daDlRow';
    row.innerHTML = '<div class="daDlT"><b></b><button type="button" class="daLink">Stop</button></div><span class="daDlTrack"><span class="daDlF"></span></span><small></small>';
    row.querySelector('b').textContent = name; row.querySelector('b').title = name; row.querySelector('button').onclick = onStop;
    tray.appendChild(row);
    const it = {
      set(got, tot, note) {   // got and tot in bytes (tot 0: size not known yet)
        const f = tot > 0 ? Math.min(1, got / tot) : null; row.classList.toggle('ind', f == null); row.querySelector('.daDlF').style.width = f == null ? '' : Math.round(f * 100) + '%';
        row.querySelector('small').textContent = (note ? note + (got ? ' – ' : '') : '') + (got ? fmtMB(got) + (tot > 0 ? ' of ' + fmtMB(tot) + ' (' + Math.round(f * 100) + '%)' : '') : '');
      },
      done() { row.remove(); if (!tray.children.length) tray.remove(); }
    };
    it.set(0, 0, 'Asking Development.i for it…'); return it;
  }
  async function readBody(r, onBytes, stopped) {   // a response read as it comes in, telling onBytes(bytes so far, total or 0) on the way
    const len = +(r.headers && r.headers.get && r.headers.get('content-length')) || 0;
    if (!r.body || !r.body.getReader) { const b = new Uint8Array(await r.arrayBuffer()); onBytes(b.length, len || b.length); return b; }
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) {
      if (stopped && stopped()) { try { rd.cancel(); } catch (e) { /* already closed */ } throw new Error('stopped'); }
      const { value, done } = await rd.read(); if (done) break; parts.push(value); got += value.length; onBytes(got, len);
    }
    const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  }
  async function dlDoc(d) {   // one document, saved to the computer, with its progress in the tray
    const ac = new AbortController(), exp = (+d.fileSize || 0) * 1024, ext = String(d.fileextension || 'pdf').toLowerCase(); let stopped = false;
    let name = safeName(d.fileName || 'document', 150); if (ext && !name.toLowerCase().endsWith('.' + ext)) name += '.' + ext;
    const it = dlItem(name, () => { stopped = true; ac.abort(); });
    try {
      const r = await req(dlPath(d), { signal: ac.signal }), b = await readBody(r, (g, l) => it.set(g, l || exp, 'Downloading'), () => stopped);
      saveBlob(new Blob([b], { type: (r.headers.get && r.headers.get('content-type')) || 'application/octet-stream' }), name); say('Downloaded ' + name + ' (' + fmtMB(b.length) + ').', 'ok');
    } catch (e) { say(stopped ? 'Download stopped: ' + name + '.' : 'Could not download ' + name + ': ' + e.message, stopped ? '' : 'err'); }
    finally { it.done(); }
  }

  // ---- PDF text
  function ftDialog() {
    if (S.ft.run) return;
    const apps = S.apps.filter(passes), todo = []; let rd = 0;
    for (const a of apps) for (const d of (S.docs[a.ramId] || {}).list || []) if (isPdf(d)) { if (S.text[d.documentId]) rd++; else todo.push(d); }
    const w = dialog('Search inside PDFs',
      '<p>Downloads the PDFs of the ' + apps.length + ' application' + (apps.length === 1 ? '' : 's') + ' that pass the filters and reads their text, so the keyword box finds words inside them too, with the page. The text is kept in this browser, so next time it is instant.</p>' +
      '<label class="chk"><input type="checkbox" data-k="plans"> Include plans and drawings (big files; their text is often outlined, so rarely searchable)</label><br>' +
      '<label class="chk">Skip PDFs over <input type="number" data-k="max" value="25" min="1" max="500" style="width:64px"> MB</label>' +
      '<p class="hint" data-k="sum"></p><p class="hint">Scanned documents with no text in them can\'t be searched. ' + (rd ? rd + ' are read already. ' : '') + '<button type="button" class="daLink" data-k="clear">Forget the stored text</button></p>',
      [['Read the PDFs', 'go', true], ['Cancel', 'no']]);
    const sel = () => { const pl = w.querySelector('[data-k=plans]').checked, mx = (+w.querySelector('[data-k=max]').value || 25) * 1024; return todo.filter(d => (pl || !/^plan/i.test(d.category || '')) && (+d.fileSize || 0) <= mx); };
    const sum = () => { const s = sel(); w.querySelector('[data-k=sum]').textContent = s.length + ' PDFs to read, about ' + fmtKB(s.reduce((t, d) => t + (+d.fileSize || 0), 0)) + ' to download.'; w.querySelector('[data-k=go]').disabled = !s.length; };
    w.querySelector('[data-k=plans]').onchange = sum; w.querySelector('[data-k=max]').oninput = sum; sum();
    w.querySelector('[data-k=clear]').onclick = async () => { await idbClear(); S.text = {}; w.remove(); apply(true); say('Stored document text forgotten.', 'ok'); };
    w.querySelector('[data-k=go]').onclick = () => { const s = sel(); w.remove(); readPdfs(s); };
  }
  async function readPdfs(docs) {
    const gen = S.gen; S.ft.run = true; S.ft.stop = false; let n = 0, ok = 0, blank = 0, bad = 0;
    const stop = () => S.ft.stop || gen !== S.gen, refresh = debounce(() => { if (S.terms.length) apply(true); else ftBtn(); }, 1200);
    prog('Starting the PDF reader…', 0, () => { S.ft.stop = true; });
    try { await pdfLib(); } catch (e) { S.ft.run = false; stopProg(); say('The PDF reader could not start: ' + e.message, 'err'); return; }
    const tot = docs.reduce((t, d) => t + (+d.fileSize || 0) * 1024, 0), got = new Map(), ac = new AbortController(); let last = 0;
    const halt = () => { S.ft.stop = true; ac.abort(); }, it = dlItem('Reading ' + docs.length + ' PDF' + (docs.length === 1 ? '' : 's') + ' for the keyword search', halt);
    const show = force => { const now = Date.now(); if (!force && now - last < 150) return; last = now; let sum = 0; for (const v of got.values()) sum += v; it.set(sum, Math.max(tot, sum), n + ' of ' + docs.length + ' read');
      if (gen === S.gen) prog('Reading PDFs… ' + n + ' of ' + docs.length + (bad ? ' (' + bad + ' failed)' : '') + ' – ' + fmtMB(sum) + (tot ? ' of about ' + fmtMB(tot) : '') + ' downloaded', tot ? (sum + n * 1) / (tot + docs.length) : n / docs.length, halt); };
    await pool(docs, 3, async d => {
      try {
        const buf = (await readBody(await req(dlPath(Object.assign({}, d, { fileextension: 'pdf' })), { signal: ac.signal }), g => { got.set(d, g); show(); }, stop)).buffer;
        if (stop()) return;
        const pages = await pdfText(buf, stop), rec = { pages, n: pages.length, at: Date.now() };
        if (pages.reduce((t, p) => t + p.trim().length, 0) < 20) { rec.noText = true; blank++; } else ok++;
        S.text[d.documentId] = rec; await idbPut(d.documentId, rec);
      } catch (e) { bad++; }
      n++; show(true); if (gen === S.gen) refresh();
    }, stop);
    it.done(); S.ft.run = false; stopProg(); apply(true);
    say((S.ft.stop ? 'Stopped. ' : '') + 'Read ' + ok + ' PDF' + (ok === 1 ? '' : 's') + (blank ? ', ' + blank + ' had no text (scanned)' : '') + (bad ? ', ' + bad + ' could not be read' : '') + '. The keyword box now searches their text.', 'ok');
  }

  // ---- zips
  const pick = (a, o) => ((S.docs[a.ramId] || {}).list || []).filter(d => (!o || o.plans || !/^plan/i.test(d.category || '')) && (!o || !o.only || !!(S.matches[a.ramId] && S.matches[a.ramId].docs[d.documentId])));
  const folder = a => safeName(a.ramId + ' ' + a._addr, 80);
  function zipDialog() {
    const apps = S.visible.slice(); if (!apps.length) return;
    const kw = S.terms.length > 0, wait = apps.filter(a => !S.docs[a.ramId] || S.docs[a.ramId].state !== 'done').length;
    const w = dialog('Download all documents',
      '<p>One zip with a folder for each of the ' + apps.length + ' application' + (apps.length === 1 ? '' : 's') + ' in the list (filters' + (kw ? ' and keyword' : '') + ' applied), and an index spreadsheet.</p>' +
      (kw ? '<label class="chk"><input type="checkbox" data-k="only" checked> Only the documents matching “' + esc(S.kw) + '”</label><br>' : '') +
      '<label class="chk"><input type="checkbox" data-k="plans" checked> Include plans and drawings</label>' +
      (wait ? '<p class="hint">The documents of ' + wait + ' application' + (wait === 1 ? ' are' : 's are') + ' still being listed; they are fetched first.</p>' : '') + '<p class="hint" data-k="sum"></p>',
      [['Download the zip', 'go', true], ['Cancel', 'no']]);
    const o = () => ({ only: kw && w.querySelector('[data-k=only]').checked, plans: w.querySelector('[data-k=plans]').checked });
    const sum = () => { let n = 0, kb = 0; for (const a of apps) for (const d of pick(a, o())) { n++; kb += +d.fileSize || 0; } w.querySelector('[data-k=sum]').textContent = n + ' documents, about ' + fmtKB(kb) + '.' + (kb > 1536 * 1024 ? ' That is a lot: it may take a while and need plenty of memory.' : ''); };
    for (const i of w.querySelectorAll('input')) i.onchange = sum; sum();
    w.querySelector('[data-k=go]').onclick = () => { const op = o(); w.remove(); zip(apps, op); };
  }
  async function zip(apps, o) {
    const one = apps.length === 1; let stopped = false;
    prog('Preparing the zip…', 0, () => { stopped = true; });
    await pool(apps, 6, a => fetchDocs(a.ramId));
    const jobs = [], used = {}, idx = [['Application', 'Address', 'Status', 'Outcome', 'Type', 'Lodged', 'Decided', 'Document', 'Category', 'Document date', 'Size KB', 'File in zip']];
    for (const a of apps) for (const d of pick(a, o)) {
      const ext = String(d.fileextension || 'pdf').toLowerCase(), base = (one ? '' : folder(a) + '/') + safeName((d._iso ? d._iso + ' ' : '') + d.fileName, 110); let nm = base + '.' + ext, k = 2;
      while (used[nm.toLowerCase()]) nm = base + ' (' + (k++) + ').' + ext; used[nm.toLowerCase()] = 1;
      jobs.push({ d, nm }); idx.push([a.ramId, a._addr, a.progress, a.stage, a.applicationType, fmtDate(a._rec), fmtDate(a._dec), d.fileName, d.category, d.fileDate, d.fileSize, nm]);
    }
    if (!jobs.length) { stopProg(); say(one ? 'This application has no documents online.' : 'No documents to download.', 'warn'); return; }
    const files = [], bad = [], ac = new AbortController(), got = new Map(); let n = 0, last = 0;
    const tot = jobs.reduce((t, j) => t + (+j.d.fileSize || 0) * 1024, 0), stop = () => { stopped = true; ac.abort(); };
    const it = dlItem((one ? folder(apps[0]) : 'Development applications') + '.zip', stop);
    const show = force => { const now = Date.now(); if (!force && now - last < 150) return; last = now; let sum = 0; for (const v of got.values()) sum += v;
      const t = 'Downloading ' + jobs.length + ' document' + (jobs.length === 1 ? '' : 's') + ' (' + n + ' done)'; prog(t + ' – ' + fmtMB(sum) + (tot ? ' of about ' + fmtMB(tot) : '') + '…', tot ? sum / tot : n / jobs.length, stop); it.set(sum, Math.max(tot, sum), t); };
    show(true);
    await pool(jobs, 4, async j => {
      try { const b = await readBody(await req(dlPath(j.d), { signal: ac.signal }), g => { got.set(j, g); show(); }, () => stopped);
        files.push({ name: j.nm, data: b, date: j.d._iso ? new Date(j.d._iso + 'T12:00:00') : null }); } catch (e) { if (!stopped) bad.push(j.nm); }
      n++; show(true);
    }, () => stopped);
    it.done();
    if (stopped) { stopProg(); say('Download stopped.'); return; }
    files.sort((x, y) => x.name < y.name ? -1 : 1);
    const enc = new TextEncoder();
    files.push({ name: '_index.csv', data: enc.encode('\ufeff' + idx.map(r => r.map(csvCell).join(',')).join('\r\n')) });
    if (bad.length) files.push({ name: '_failed downloads.txt', data: enc.encode('These could not be downloaded from Development.i:\r\n' + bad.join('\r\n')) });
    saveBlob(zipBlob(files), (one ? folder(apps[0]) : safeName('Development applications ' + S.site.label + ' ' + S.q.radius + 'm', 100)) + '.zip');
    stopProg(); say('Zip saved: ' + (jobs.length - bad.length) + ' documents' + (bad.length ? ', ' + bad.length + ' failed (listed in the zip)' : '') + '.', 'ok');
  }
  function csv() {
    const rows = [['No.', 'Application', 'Address', 'Distance m', 'Status', 'Outcome', 'Application type', 'Assessment level', 'Lodged', 'Decided', 'Use', 'Use detail', 'Applicant / consultant', 'Officer', 'Appeal', 'Documents', 'Latitude', 'Longitude', 'Development.i']];
    for (const a of S.visible) { const p = S.pos[a.ramId], r = S.docs[a.ramId];
      rows.push([S.num[a.ramId], a.ramId, a._addr, p ? Math.round(p.dist) : '', a.progress, a.stage, a.applicationType, a.assessmentLevel, isoDate(a._rec), isoDate(a._dec), a._u1.join('; '), a._u2.join('; '), a._who, a.assessmentOfficer, a.appealResult, r && r.state === 'done' ? r.list.length : '', p ? p.lat.toFixed(7) : '', p ? p.lng.toFixed(7) : '', diAppUrl(a)]); }
    saveBlob(new Blob(['\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), safeName('Development applications ' + S.site.label + ' ' + S.q.radius + 'm', 100) + '.csv');
  }
  function dialog(title, body, btns) {
    const w = document.createElement('div'); w.id = 'daDlg';
    w.innerHTML = '<div class="daDlgBox" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="daDlgHd"><b>' + esc(title) + '</b><button type="button" class="daIb" data-k="no" title="Close">' + I.x + '</button></div><div class="daDlgBd">' + body + '</div>' +
      '<div class="daDlgFt">' + btns.map(([t, k, p]) => '<button type="button" class="btn sm' + (p ? ' primary' : '') + '" data-k="' + k + '">' + esc(t) + '</button>').join('') + '</div></div>';
    w.addEventListener('click', e => { if (e.target === w || (e.target.closest('[data-k=no]'))) w.remove(); });
    w.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); w.remove(); } });
    document.body.appendChild(w); const f = w.querySelector('.btn.primary'); if (f) f.focus(); return w;
  }

  // ---- wiring
  function init() {
    const R = root(); if (!R || R._daInit) return; R._daInit = true;
    $('daFind').onclick = () => find();
    if ($('daFindView')) $('daFindView').onclick = () => find({ view: true });
    // right-click the plan while on Nearby DAs (model space): search the view, or open the application under the pointer
    document.addEventListener('contextmenu', e => {
      if (!window.__daOn || !window.__cmShow || !(window.__SPState && window.__SPState.ms) || !e.target.closest || !e.target.closest('#plan')) return;
      const mk = e.target.closest('.daMk'); if (!mk && e.target.closest('[data-sid], [data-cid], .cn, .drnp, .drnl, .xsl, .catl, .qptA')) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const items = [{ head: 'Nearby development applications' }];
      if (mk && S.byId[mk.dataset.da]) { const ids = (mk.dataset.dag || mk.dataset.da).split('|'); items.push(ids.length > 1 ? { label: 'Show the ' + ids.length + ' applications here…', fn: () => openGroup(ids) } : { label: 'Open application ' + (S.num[ids[0]] || '') + '…', fn: () => openPop(ids[0]) }, { label: 'Outline the property', fn: () => pickApp(ids[0]) }, '-'); }
      items.push({ label: 'Search all applications in this view', fn: () => find({ view: true }) }, { label: 'Search round the site (' + fmtDist(+$('daRadius').value || 250) + ')', fn: () => find() });
      window.__cmShow(e.clientX, e.clientY, items);
    }, true);
    q1('.daPresets').onclick = e => { const b = e.target.closest('[data-r]'); if (b) $('daRadius').value = b.dataset.r; };
    if ($('daQTy')) $('daQTy').onclick = e => { const b = e.target.closest('[data-qt]'); if (b) b.classList.toggle('on'); };
    if ($('daQKw')) $('daQKw').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('daFind').click(); } });
    q1('.daYrs').onclick = e => { const b = e.target.closest('[data-y]'); if (!b) return; const y = +b.dataset.y; if (!y) { $('daFrom').value = ''; $('daTo').value = ''; return; } const t = new Date(), f = new Date(t); f.setFullYear(t.getFullYear() - y); $('daFrom').value = isoDate(f.getTime()); $('daTo').value = isoDate(t.getTime()); };
    $('daPlan').onchange = redraw;
    q1('[data-k=connTest]').onclick = e => testConn(e.currentTarget);
    q1('[data-k=proxy]').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); testConn(q1('[data-k=connTest]')); } };
    $('daProgX').onclick = () => { if (progStop) progStop(); };
    $('daSt').onclick = e => { const b = e.target.closest('[data-st]'); if (!b) return; const k = b.dataset.st; S.f.status[k] = !S.f.status[k]; b.classList.toggle('on', S.f.status[k]); apply(); };
    $('daStg').onclick = e => { const b = e.target.closest('[data-sg]'); if (!b) return; const k = b.dataset.sg; if (S.f.stages[k]) delete S.f.stages[k]; else S.f.stages[k] = true; b.classList.toggle('on', !!S.f.stages[k]); apply(); };
    $('daTy').onclick = e => { const b = e.target.closest('[data-ty]'); if (!b) return; const k = b.dataset.ty; if (S.f.types[k]) delete S.f.types[k]; else S.f.types[k] = true; b.classList.toggle('on', !!S.f.types[k]); apply(); };
    $('daLv').onchange = e => { S.f.level = e.target.value; apply(); };
    q1('[data-k=reset]').onclick = () => { for (const s of STATUS) S.f.status[s.key] = true; S.f.types = {}; S.f.stages = {}; S.f.level = ''; chips(); apply(); };
    q1('[data-k=kw]').oninput = debounce(e => { S.kw = e.target.value.trim(); S.terms = []; S.kw.replace(/"([^"]+)"|(\S+)/g, (m0, a, b) => { const t = (a || b || '').toLowerCase().trim(); if (t) S.terms.push(t); }); apply(); }, 220);
    q1('[data-k=sort]').onchange = e => { S.sort = e.target.value; apply(); };
    q1('[data-k=ft]').onclick = ftDialog; q1('[data-k=zipall]').onclick = zipDialog; q1('[data-k=csv]').onclick = csv;
    q1('[data-k=wide]').onclick = e => { const on = document.body.classList.toggle('daWide'); e.currentTarget.textContent = on ? 'Narrower panel' : 'Wider panel'; setTimeout(() => window.dispatchEvent(new Event('resize')), 30); };
    wire($('daList'));
    // a marker on the plan: the application in a window over the plan
    document.addEventListener('click', e => { const mk = e.target.closest && e.target.closest('#plan .daMk'); if (!mk) return; e.preventDefault(); e.stopPropagation(); const ids = (mk.dataset.dag || mk.dataset.da).split('|'); if (ids.length > 1) openGroup(ids); else openPop(ids[0]); }, true);
    paintConn(); syncSite();
    setInterval(() => { if (R.offsetParent || S.apps.length) syncSite(); }, 1500);   // the site can change at any time (a new address, another lot added)
  }
  function wire(L) {
    L.addEventListener('click', e => { if (e.target.closest('[data-a], a, button, summary, details, input, select')) return; const c = e.target.closest('.daApp'); if (c && L.id === 'daList') pickApp(c.dataset.id); });
    L.addEventListener('toggle', e => { const d = e.target; if (!d.matches || !d.matches('details.daDocs')) return; const id = d.closest('.daApp').dataset.id; if (d.open) { S.open[id] = true; paintDocs(id); } else delete S.open[id]; }, true);
    L.addEventListener('click', e => {
      const t = e.target.closest('[data-a]'); if (!t) return; const c = t.closest('.daApp'), id = c && c.dataset.id, a = t.dataset.a;
      if (a === 'more') { lim += 40; paintList(true); return; }
      e.preventDefault();
      if (a === 'prev') { const row = t.closest('.daDoc'), d = row && findDoc(id, row.dataset.doc); if (d) preview(id, d); }
      else if (a === 'hp') { const d = findDoc(id, t.dataset.doc); if (d) preview(id, d, +t.dataset.pg || 0); }
      else if (a === 'dl') { const row = t.closest('.daDoc'), d = row && findDoc(id, row.dataset.doc); if (d) dlDoc(d); }
      else if (a === 'zip') zip([S.byId[id]], null);
      else if (a === 'retry') { delete S.docs[id]; paintDocs(id); }
      else if (a === 'subs') { fetchSubs(id).then(() => paintDocs(id)); paintDocs(id); }
    });
  }
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (pv) closePv(); else if ($('daPop')) closePop(); });
  // pick an application in the list: its property outlined on the plan (fetched from the cadastre at its location), and in model space the view zooms out until it shows
  async function pickApp(id) {
    const m = model(), p = S.pos[id]; S.sel = S.sel === id ? null : id; S.lot = S.lot || {};
    for (const el of document.querySelectorAll('#daList .daApp')) el.classList.toggle('sel', el.dataset.id === S.sel);
    redraw(); if (!S.sel || !m || !p) return;
    if (!S.lot[id] && core && core.SVC) { try {
      const q = new URLSearchParams({ geometry: p.lng + ',' + p.lat, geometryType: 'esriGeometryPoint', inSR: 4326, spatialRel: 'esriSpatialRelIntersects', outFields: 'lotplan', returnGeometry: true, outSR: m.subject.wkid, f: 'json' });
      const j = await (await fetch(core.SVC.cad + '/120/query?' + q.toString())).json(); S.lot[id] = (j.features || []).filter(f => f.geometry && f.geometry.rings).map(f => f.geometry.rings); } catch (e) { S.lot[id] = []; } redraw(); }
    if (S.sel !== id || !S.site) return; const g = TM.fwd(p.lat, p.lng, S.site.zone); if (window.__msShowPt) window.__msShowPt(g[0], g[1]);
  }
  // a marker clicked on the plan: the application's card in a larger window
  function openPop(id) {
    const a = S.byId[id]; if (!a) return; closePop();
    const w = document.createElement('div'); w.id = 'daPop'; w.tabIndex = -1;
    w.innerHTML = '<div class="daPopBox" role="dialog" aria-label="Development application"><div class="daPopHd"><b>Development application ' + S.num[id] + '</b><button type="button" class="daIb" data-m="x" title="Close (Esc)">' + I.x + '</button></div><div class="daPopBd">' + card(a) + '</div></div>';
    document.body.appendChild(w); const bd = w.querySelector('.daPopBd'); wire(bd);
    if (S.open[id]) { const d = bd.querySelector('details.daDocs'); if (d) { d.open = true; paintDocs(id); } }
    w.addEventListener('click', e => { if (e.target === w || e.target.closest('[data-m=x]')) closePop(); });
    w.focus();
  }
  function closePop() { const w = $('daPop'); if (w) w.remove(); }
  // a property with several applications: the list, newest first, a line of detail each; click one to open its full card in place (again to fold it)
  function openGroup(ids) {
    const apps = ids.map(id => S.byId[id]).filter(Boolean).sort((x, y) => (+y._rec || 0) - (+x._rec || 0)); if (!apps.length) return; closePop();
    const row = a => { const s = ST[a.progress] || { col: '#555', short: a.progress }; return '<div class="daGrpRow" data-id="' + esc(a.ramId) + '"><button type="button" class="daGrpHd"><span class="daNo" style="background:' + s.col + '">' + S.num[a.ramId] + '</span>'
      + '<span class="daGrpT"><b>' + esc(a.ramId) + '</b> <span class="daGrpBadge" style="background:' + s.col + '">' + esc(s.short) + '</span><small>' + esc(a._types.join(', ') || a.applicationType || '') + (a._rec ? ' · lodged ' + fmtDate(a._rec) : '') + (a._dec ? ' · decided ' + fmtDate(a._dec) : '') + '</small>'
      + '<span class="daGrpB">' + esc(String(a._brief || '').slice(0, 160)) + (String(a._brief || '').length > 160 ? '…' : '') + '</span></span><span class="daGrpChev">›</span></button><div class="daGrpCard" hidden></div></div>'; };
    const w = document.createElement('div'); w.id = 'daPop'; w.tabIndex = -1;
    w.innerHTML = '<div class="daPopBox" role="dialog" aria-label="Development applications at a property"><div class="daPopHd"><b>' + apps.length + ' applications · ' + esc(apps[0]._addr) + '</b><button type="button" class="daIb" data-m="x" title="Close (Esc)">' + I.x + '</button></div><div class="daPopBd">' + apps.map(row).join('') + '</div></div>';
    document.body.appendChild(w); const bd = w.querySelector('.daPopBd');
    bd.addEventListener('click', e => { const h = e.target.closest('.daGrpHd'); if (!h) return; const r = h.closest('.daGrpRow'), c = r.querySelector('.daGrpCard'), id = r.dataset.id;
      if (!c.hidden) { c.hidden = true; r.classList.remove('open'); return; }
      if (!c.__built) { c.innerHTML = card(S.byId[id]); wire(c); c.__built = true; if (S.open[id]) { const d = c.querySelector('details.daDocs'); if (d) { d.open = true; paintDocs(id); } } }
      c.hidden = false; r.classList.add('open'); });
    w.addEventListener('click', e => { if (e.target === w || e.target.closest('[data-m=x]')) closePop(); });
    w.focus();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.__daEnsure = () => { try { init(); syncSite(); } catch (e) { console.error(e); } };
})();

return { hook, TM, zipBlob, crc32, state: S, setProxy, proxy };
})();

