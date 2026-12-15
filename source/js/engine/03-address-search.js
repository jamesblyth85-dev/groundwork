// ==============================================================================================================
// engine/03-address-search.js – Finding an address: parseAddress, findAddresses and suggestAddresses against the Queensland address and cadastre services; lot on plan lookups.
// ==============================================================================================================
/* ------------------------------------------------------------ address search */
function parseAddress(raw) {
  let s = String(raw || '').trim().replace(/\s+/g, ' ');
  s = s.replace(/,?\s*(australia)\s*$/i, '').replace(/,?\s*\b(QLD|Queensland)\b\s*(\d{4})?\s*$/i, '').replace(/,?\s*\b\d{4}\s*$/, '');
  const lp = s.replace(/\s|\//g, '').toUpperCase();
  if (/^(LOT)?\d+(ON)?[A-Z]{1,5}\d+$/.test(lp) && /\d/.test(lp) && !/\s[A-Za-z]{3,}/.test(s.replace(/lot|on/ig, ''))) {
    return { lotplan: lp.replace(/^LOT/, '').replace('ON', '') };
  }
  const parts = s.split(',').map(x => x.trim()).filter(Boolean);
  const m = /^(?:(?:unit|u|apt|apartment|flat)?\s*(\w+)\s*\/\s*)?(\d+[A-Za-z]?)(?:\s*-\s*(\d+[A-Za-z]?))?\s+(.+)$/i.exec(parts[0] || '');
  if (!m) return { text: s };
  const unit = m[1] || null;
  const num = m[3] ? (m[2] + '-' + m[3]) : m[2];
  const words = m[4].split(' ');
  let name = null, type = null, loc = parts.slice(1).join(' ') || null;
  let ti = -1;
  for (let i = 1; i < words.length; i++) { if (TYPES[words[i].toUpperCase().replace(/\./g, '')]) { ti = i; break; } }
  if (ti > 0) {
    name = words.slice(0, ti).join(' ');
    type = TYPES[words[ti].toUpperCase().replace(/\./g, '')];
    if (!loc && words.length > ti + 1) loc = words.slice(ti + 1).join(' ');
  } else {
    name = words.join(' ');
    if (!loc && words.length > 1) { /* maybe "37 Glenbrae The Gap" – keep whole as name prefix search */ }
  }
  return { unit, num, name, type, loc };
}

async function findAddresses(raw) {
  const p = parseAddress(raw);
  const url = SVC.cad + '/' + LYR.address;
  const fields = 'address,lotplan,latitude,longitude,locality,street_number,street_name,street_type,unit_number,address_status';
  const base = { outFields: fields, returnGeometry: false, orderByFields: 'address' };
  if (p.lotplan) {
    return { recs: [{ address: 'Lot/Plan ' + p.lotplan, lotplan: p.lotplan, lotOnly: true }], fuzzy: false };
  }
  if (p.text !== undefined) throw new Error('I could not read that address. Try the form "37 Glenbrae St, The Gap".');
  const clause = (useType, useLoc) => {
    const n = sq(p.num.toUpperCase());
    let w = `(UPPER(street_number)='${n}' OR street_no_1='${n}' OR street_no_2='${n}') AND UPPER(street_name) LIKE '${sq(p.name.toUpperCase())}%'`;
    if (p.unit) w += ` AND UPPER(unit_number)='${sq(p.unit.toUpperCase())}'`;
    if (useType && p.type) w += ` AND UPPER(street_type)='${sq(p.type.toUpperCase())}'`;
    if (useLoc && p.loc) w += ` AND UPPER(locality) LIKE '${sq(p.loc.toUpperCase())}%'`;
    return w;
  };
  let feats = [], fuzzy = false;
  for (const [t, l] of [[true, true], [false, true], [true, false], [false, false]]) {
    if (!p.type && t) continue;
    if (!p.loc && l) continue;
    feats = await queryAll(url, Object.assign({ where: clause(t, l) }, base), 1);
    if (feats.length) { fuzzy = (p.type && !t) || (p.loc && !l) ? true : false; break; }
  }
  const seen = new Set();
  const out = [];
  for (const f of feats) {
    const a = f.attributes;
    const key = a.address + '|' + a.lotplan;
    if (seen.has(key)) continue; seen.add(key);
    out.push({
      address: a.address, lotplan: a.lotplan, lat: a.latitude, lon: a.longitude, locality: a.locality,
      number: a.street_number, street: a.street_name, type: a.street_type, unit: a.unit_number, status: a.address_status
    });
  }
  out.sort((a, b) => (a.status === 'P' ? 0 : 1) - (b.status === 'P' ? 0 : 1));
  return { recs: out, fuzzy };
}

// as-you-type suggestions: street number first, then the start of the street name (and optionally type / suburb)
async function suggestAddresses(raw) {
  const m = /^(?:(?:unit|u|apt|apartment|flat)?\s*(\w+)\s*\/\s*)?(\d+[A-Za-z]?)(?:\s*-\s*(\d+[A-Za-z]?))?\s+(.+)$/i.exec(String(raw || '').trim());
  if (!m) return [];
  const unit = m[1] || null, num = (m[3] ? m[2] + '-' + m[3] : m[2]).toUpperCase();
  const toks = m[4].split(/[\s,]+/).filter(Boolean).map(t => t.replace(/\./g, '').toUpperCase());
  if (!toks.length || toks[0].length < 2) return [];
  let w = `(UPPER(street_number)='${sq(num)}' OR street_no_1='${sq(num)}' OR street_no_2='${sq(num)}') AND UPPER(street_name) LIKE '${sq(toks[0])}%'`;
  if (unit) w += ` AND UPPER(unit_number)='${sq(unit.toUpperCase())}'`;
  const fields = 'address,lotplan,latitude,longitude,locality,street_number,street_name,street_type,unit_number,address_status';
  const j = await getJSON(SVC.cad + '/' + LYR.address + '/query', { where: w, outFields: fields, returnGeometry: false, orderByFields: 'street_name,locality', resultRecordCount: 60 });
  // the remaining typed words must each begin a later word of the address, in order ("rd" also matches "Road")
  const wants = toks.map(t => [t.toLowerCase(), (TYPES[t] || '').toLowerCase()]);
  const out = [], seen = new Set();
  for (const f of j.features || []) {
    const a = f.attributes, words = String(a.address || '').toLowerCase().split(/\s+/).filter(x => !/^\d/.test(x));
    let wi = 0, ok = true;
    for (const [t, ex] of wants) {
      while (wi < words.length && !(words[wi].replace(/^\(/, '').startsWith(t) || (ex && words[wi].startsWith(ex)))) wi++;
      if (wi >= words.length) { ok = false; break; }
      wi++;
    }
    const key = a.address + '|' + a.lotplan;
    if (!ok || seen.has(key)) continue; seen.add(key);
    out.push({ address: a.address, lotplan: a.lotplan, lat: a.latitude, lon: a.longitude, locality: a.locality, number: a.street_number, street: a.street_name, type: a.street_type, unit: a.unit_number, status: a.address_status });
  }
  out.sort((a, b) => (a.status === 'P' ? 0 : 1) - (b.status === 'P' ? 0 : 1));
  return out.slice(0, 8);
}

// "103RP28657" -> "LOT 103 ON RP28657"; several lots on one plan -> "LOTS 103 AND 104 ON RP28657"; anything that does not read as lot + plan is left as it is
function lotOnPlan(str) {
  const parts = String(str || '').split(/\s*[,;&]\s*|\s+AND\s+/i).map(p => p.trim().toUpperCase()).filter(Boolean), by = new Map(); let bad = false;
  for (const p of parts) { const m = /^(?:LOT\s*)?(\d+)\s*(?:\/|\s+ON\s+)?\s*([A-Z]{1,4}\d+)$/.exec(p.replace(/\s+/g, ' ')); if (!m) { bad = true; break; } if (!by.has(m[2])) by.set(m[2], []); by.get(m[2]).push(m[1]); }
  if (bad || !by.size) return String(str || '').toUpperCase();
  return [...by].map(([pl, lots]) => (lots.length > 1 ? 'LOTS ' + lots.slice(0, -1).join(', ') + ' AND ' + lots[lots.length - 1] : 'LOT ' + lots[0]) + ' ON ' + pl).join(', ');
}
function planAddressLine(rec) {
  if (rec.lotOnly) return lotOnPlan(rec.lotplan);
  const loc = String(rec.locality || '').replace(/\s*\(.*\)\s*$/, '');
  const type = ABBR[rec.type] || rec.type || '';
  const unit = rec.unit ? rec.unit + '/' : '';
  return (unit + rec.number + ' ' + rec.street + ' ' + type + (loc ? ', ' + loc : '')).replace(/\s+/g, ' ').toUpperCase();
}

// one address line for a site made of several lots: "37 & 39 GLENBRAE ST, THE GAP" when they share a street, otherwise the lines joined with " & "
function planAddressLineMulti(rec, extra) {
  const all = [rec].concat(extra || []);
  if (all.length < 2 || all.some(r => r.lotOnly)) return planAddressLine(rec);
  const key = r => [r.street, r.type, r.locality].join('|').toUpperCase();
  if (all.every(r => key(r) === key(rec))) {
    const nums = all.map(r => (r.unit ? r.unit + '/' : '') + r.number), tail = planAddressLine(rec).replace(/^\S+\s+/, '');
    return (nums.length > 2 ? nums.slice(0, -1).join(', ') + ' & ' + nums[nums.length - 1] : nums.join(' & ')) + ' ' + tail;
  }
  return all.map(planAddressLine).join(' & ');
}

