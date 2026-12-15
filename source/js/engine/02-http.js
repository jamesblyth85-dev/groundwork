// ==============================================================================================================
// engine/02-http.js – Fetching from web services: getJSON with retries and time-outs, ArcGIS queries in pages or tiles (queryAll, queryTiled) and a log of every source used.
// ==============================================================================================================
/* --------------------------------------------------------------------- http */
let _fetch = (typeof fetch !== 'undefined') ? (...a) => fetch(...a) : null;
function setFetch(f) { _fetch = f; }

// every web service the drawing reads from, as it is used (Sources panel): the layer or service address, how often it was asked, how often it failed
const SRC_LOG = new Map();
const srcKey = u => { let k = String(u).split('?')[0]; k = k.replace(/\/(query|exportImage|identify|find|generateRenderer)\/?$/i, ''); return k; };
function logSrc(url, ok, n) { try { const k = srcKey(url); let e = SRC_LOG.get(k); if (!e) SRC_LOG.set(k, e = { url: k, calls: 0, ok: 0, fail: 0, n: 0, first: Date.now() }); e.calls++; if (ok) e.ok++; else e.fail++; if (n) e.n += n; e.last = Date.now(); } catch (e) { /* never in the way */ } }
async function getJSON(url, params) {
  try { const j = await getJSON0(url, params); logSrc(url, true, j && j.features ? j.features.length : 0); return j; } catch (e) { logSrc(url, false); throw e; }
}
async function getJSON0(url, params) {
  const qs = new URLSearchParams();
  for (const k in params) {
    const v = params[k];
    if (v === undefined || v === null) continue;
    qs.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
  }
  qs.set('f', 'json');
  let r;
  try { r = await _fetch(url + '?' + qs.toString()); }
  catch (e) { throw new Error('Could not reach ' + new URL(url).host + ' (' + (e.message || e) + '). Check your internet connection.'); }
  if (!r.ok) throw new Error('HTTP ' + r.status + ' from ' + new URL(url).host);
  const j = await r.json();
  if (j.error) throw new Error((j.error.message || 'Service error') + (j.error.details && j.error.details.length ? ' – ' + j.error.details.join('; ') : ''));
  return j;
}

async function queryAll(layerUrl, params, maxPages = 8) {
  const out = []; let offset = 0;
  for (let i = 0; i < maxPages; i++) {
    const j = await getJSON(layerUrl + '/query', Object.assign({}, params, { resultOffset: offset, resultRecordCount: 2000 }));
    const f = j.features || [];
    out.push(...f);
    if (!j.exceededTransferLimit || !f.length) break;
    offset += f.length;
  }
  return out;
}

// servers that cap results (e.g. 300) and reject paging parameters: split the window into four and ask again until nothing is cut off
async function queryTiled(layerUrl, params, b, wkid, pad, depth) {
  const q = Object.assign({}, params, { geometry: envelope(b, wkid, pad) });
  const j = await getJSON(layerUrl + '/query', q), f = j.features || [];
  if (!j.exceededTransferLimit || depth >= 3) return f;
  const mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2, seen = new Map(), out = [];
  for (const sb of [[b[0], b[1], mx, my], [mx, b[1], b[2], my], [b[0], my, mx, b[3]], [mx, my, b[2], b[3]]])
    for (const ft of await queryTiled(layerUrl, params, sb, wkid, pad, depth + 1)) { const id = ft.attributes && ft.attributes.OBJECTID; if (id == null || !seen.has(id)) { if (id != null) seen.set(id, 1); out.push(ft); } }
  return out;
}
const sq = s => String(s).replace(/'/g, "''");
const mgaWkid = lon => 7800 + Math.floor((lon - 108) / 6) + 49; // GDA2020 MGA zones 49-56 = EPSG 7849-7856

