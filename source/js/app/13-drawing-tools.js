// ==============================================================================================================
// app/13-drawing-tools.js – (inside init) The drawing tools: every markup and design tool, selecting and editing objects, right-click menus, markup layers, Street View,
// and Sandpit's work shown read only in Groundwork.
// ==============================================================================================================
    (function () {
      const plan = $('plan'), NS = 'http://www.w3.org/2000/svg', COL = SP.MARK_COL, tools = { svcl: $('dSvcLine'), svcp: $('dSvcPt'), xsec: $('dXsec'), pad: $('dPad'), rwall: $('dWall'), plb: $('dPlb'), pitpipe: $('dPitPipe'), catpt: $('dCatPt'), qpt: $('dQpt'), catline: $('dCatLine'), catcut: $('dCatCut'), line: $('dLine'), arrow: $('dArrow'), arc: $('dArc'), dim: $('dDim'), rect: $('dRect'), poly: $('dPoly'), polygon: $('dPolygon'), circle: $('dCircle'), imp: $('dImp'), cat: $('dCat'), callout: $('addNote'), textbox: $('addText'), edit: $('dEdit'), editimp: $('dEditImp'), editcat: $('dEditCat'), struct: $('dStruct'), editstruct: $('dEditStruct'), edithose: $('dEditHose'), measure: $('dMeasure'), detail: $('dDetail'), detailp: $('dDetailP'), fl: $('dFl'), vz: $('dVz'), offs: $('dOffs'), join: $('dJoin'), brk: $('dBrk'), dpave: $('dDpave'), sbnd: $('dSbnd') };
      let filPick = false, filPickSet = () => {}; let draft = null, cur = null, press = null, mv = null, rd = null, rq = false;
      let meas = [], measKey = '', snapPts = null, snapHit = null, snapOn = false, snapSkip = null;   // snapOn: the Snap button (F3) - drawing tools and grips snap to corners and edges   // the measuring tool: finished measurements (ground points, kept only on screen), where the snap marker is
      // undo / redo of everything done with the drawing tools (drawings and your own callouts): a snapshot is kept before each change
      const ustack = [], rstack = [], snap = () => JSON.stringify({ xs: state.sections || [], dg: state.design ? { name: state.design.name, ovId: state.design.ovId, src: state.design.src, show: state.design.show, iv: state.design.iv, id: state.design.grid.id || (state.design.grid.id = 'dg' + Date.now()) } : null, dn: state.drn || null, dt: state.details, s: state.shapes, n: state.userNotes, h: !!state.bldHide, hv: state.hoseOv, no: state.numOff || {}, co: state.cfOp != null ? state.cfOp : 100, pn: state.plotNames || [], ls: state.lotSvc || null, dl: state.drnLs || [], dlo: state.drnLsOff || [], sf: state.surfs || [], sc: state.surfCur || null, ov: window.__ovSnap ? window.__ovSnap() : null });
      const updUndo = () => { for (const id of ['dUndo2']) if ($(id)) $(id).disabled = !ustack.length; if ($('dRedo')) $('dRedo').disabled = !rstack.length; };
      const undoPushRaw = str => { if (ustack.length && ustack[ustack.length - 1] === str) return; ustack.push(str); if (ustack.length > 100) ustack.shift(); rstack.length = 0; updUndo(); };
      const undoPush = () => undoPushRaw(snap());
      const restore = str => { const o = JSON.parse(str); state.numOff = o.no || {}; state.cfOp = o.co != null ? o.co : 100; if (window.__cfOpUi) window.__cfOpUi(); state.plotNames = o.pn || []; state.lotSvc = o.ls || null; state.drnLs = o.dl || []; state.drnLsOff = o.dlo || []; state.surfs = o.sf || []; state.surfCur = o.sc || null; state.sections = o.xs || []; state.selSec = null; if (!o.dg) { if (state.design) { state.design = null; state.cutfill = null; } } else if (state.design && state.design.grid.id === o.dg.id) Object.assign(state.design, { show: o.dg.show }); else if (window.__designKeep && window.__designKeep[o.dg.id]) { state.design = Object.assign({}, o.dg, { grid: window.__designKeep[o.dg.id] }); } if (window.__designUi) window.__designUi(); state.drn = o.dn || { pits: [], pipes: [], seq: 1 }; state.selDrn = null; state.details = o.dt || []; if (state.sheet > state.details.length + state.sections.length + (state.drnLs || []).length) state.sheet = 0; state.shapes = o.s; state.userNotes = o.n; state.bldHide = !!o.h; state.hoseOv = o.hv || {}; if (window.__ovRestore) window.__ovRestore(o.ov); state.sel = null; draft = null; cur = null; };
      const undo = () => { if (!ustack.length) return; rstack.push(snap()); restore(ustack.pop()); updUndo(); renderSoon('Undoing…'); };
      const redo = () => { if (!rstack.length) return; ustack.push(snap()); restore(rstack.pop()); updUndo(); renderSoon('Redoing…'); };
      window.__undoPush = undoPush; window.__undoClear = () => { ustack.length = 0; rstack.length = 0; updUndo(); };
      const svgEl = () => plan.querySelector('svg');
      const panNow = () => [+$('panx').value || 0, -(+$('pany').value || 0)];
      const tfNow = () => SP.makeTransform(Object.assign({}, state.model.plan, { panX: panNow()[0], panY: panNow()[1] }));
      const toSheet = e => { const svg = svgEl(), m = svg && svg.getScreenCTM(); if (!m) return null; const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(m.inverse()); return [q.x, q.y]; };
      const toGround = q => SP.sheetToGround(state.model, { pan: panNow() }, q[0], q[1]);
      const constrain = (q, e) => {   // Shift while drawing: a rectangle becomes a square; a line, arrow, dimension or the next leg of a polyline stays horizontal or vertical
        if (q && draft && draft.type === 'detail' && !draft.part && draft.pts.length && state.model) {   // a full-sheet detail: the rectangle always has the shape of the plan window
          const W = SP.planWindow(), asp = W[2] / W[3], a = tfNow()(draft.pts[0][0], draft.pts[0][1]), dx = q[0] - a[0], dy = q[1] - a[1], w = Math.max(Math.abs(dx), Math.abs(dy) * asp), h = w / asp;
          return [a[0] + (dx < 0 ? -w : w), a[1] + (dy < 0 ? -h : h)];
        }
        if (!q || !e || !e.shiftKey || !draft || !draft.pts.length || !state.model) return q; const t = draft.type, a = tfNow()(draft.pts[draft.pts.length - 1][0], draft.pts[draft.pts.length - 1][1]), dx = q[0] - a[0], dy = q[1] - a[1];
        if (t === 'rect') { const m = Math.max(Math.abs(dx), Math.abs(dy)); return [a[0] + (dx < 0 ? -m : m), a[1] + (dy < 0 ? -m : m)]; }
        if (t === 'detail') return q;
        if (t === 'dim' && draft.pts.length >= 2) return q;   // the dimension line can go anywhere
        if (t === 'line' || t === 'arrow' || t === 'dim' || t === 'poly' || t === 'polygon') return Math.abs(dx) >= Math.abs(dy) ? [q[0], a[1]] : [a[0], q[1]];
        return q;
      };
      const shape = id => String(id).startsWith('hose:') ? hoseShape(id) : state.shapes.find(s => String(s.id) === String(id));
      // a hydrant hose lay, edited like a polyline: its vertices are kept as an override in state.hoseOv (the first vertex, at the hydrant, stays put)
      const hoseShape = key => {
        const lay = state.model && SP.hoseLays(state.model, { hoseOv: state.hoseOv }).find(l => l.key === key); if (!lay) return null;
        return { id: key, type: 'poly', hose: true, col: 'red', w: 0.5, get pts() { return state.hoseOv[key] || lay.path.map(q => [q[0], q[1]]); }, set pts(v) { state.hoseOv[key] = v.map(q => [q[0], q[1]]); } };
      };
      const setPts = (s, np) => { SP.bsFollow(s, np); s.pts = np; };
      const canIns = s => !!s && (s.hose || s.type === 'line' || s.type === 'poly' || s.type === 'polygon');
      const minPts = s => s.hose ? 2 : s.type === 'polygon' ? 3 : 2, fixedPts = s => !s.hose && (s.type === 'rect' || s.type === 'arc' || s.type === 'arrow' || s.type === 'dim' || s.type === 'circle');
      const edgeHit = (s, q) => {   // the nearest point on the outline of a drawing to a sheet point, if within reach of the pointer
        const svg = svgEl(); if (!q || !svg || s.type === 'circle') return null;
        const tf = tfNow(), P = s.pts.map(p => tf(p[0], p[1])), closed = s.type === 'polygon' || s.type === 'rect', tol = 8 / ((svg.getBoundingClientRect().width / svg.viewBox.baseVal.width) || 1); let best = null;
        for (let i = 0; i < P.length - (closed ? 0 : 1); i++) {
          const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, tt = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2)), d = Math.hypot(a[0] + dx * tt - q[0], a[1] + dy * tt - q[1]);
          if (!best || d < best.d) best = { d, i, t: tt };
        }
        return best && best.d <= tol ? best : null;
      };
      const insertAt = (s, best) => { const a = s.pts[best.i], b = s.pts[(best.i + 1) % s.pts.length], np = s.pts.map(p => p.slice()); np.splice(best.i + 1, 0, [a[0] + (b[0] - a[0]) * best.t, a[1] + (b[1] - a[1]) * best.t]); setPts(s, np); if (Array.isArray(s.fr)) s.fr.splice(best.i + 1, 0, 0); if (Array.isArray(s.z)) { const za = +s.z[best.i], zb = +s.z[(best.i + 1) % s.z.length]; s.z.splice(best.i + 1, 0, isFinite(za) && isFinite(zb) ? +(za + (zb - za) * best.t).toFixed(3) : null); } return best.i + 1; };
      const ok = () => !!state.model && !state.model.locality;
      const okFor2 = t => ok() || (t === 'measure' && !!state.model);
      const okFor = () => ok() || (state.tool === 'measure' && !!state.model);
      const MCOL = '#d6007f';
      const fmtD = v => v >= 1000 && (SP.UNITS.len === 'm' || SP.UNITS.len === 'm3') ? (v / 1000).toFixed(2) + ' km' : SP.fmtLen(v);
      const gd = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);   // plan ground (or locality map) metres are true metres at any scale
      const measSync = m => {   // measurements belong to one site (or to one view of a locality plan)
        const key = !m ? '' : m.locality ? 'L:' + [m.plan.cx, m.plan.cy, m.plan.D].join(',') : 'S:' + String(m.rec && (m.rec.lotplan || m.rec.address || ''));
        if (key !== measKey) { measKey = key; meas = []; if (draft && draft.type === 'measure') { draft = null; cur = null; } }
      };
      const ovSnapKey = () => (state.ovs || []).map(v => v.id + ':' + (v.show !== false) + ':' + [v.T.s, v.T.r, v.T.tx, v.T.ty].join(',') + ':' + (v.crop ? v.crop.map(p => p.join(',')).join(';') : '') + (v.noHatch ? 'H' : '') + (v.noText ? 'T' : '') + (v.contShow === false ? 'C' : '')).join('|');
      let snapKey = '';
      const snapSet = () => {   // corners and edges of the site boundary, the neighbouring lots, the buildings, the overlays and your own drawings
        const sk = ovSnapKey(); if (snapPts && sk === snapKey) return snapPts; snapKey = sk; const m = state.model, V = [], E = [];
        const ring = (r, closed) => { if (!r || r.length < 2) return; for (let i = 0; i < r.length; i++) { V.push(r[i]); if (i + 1 < r.length || closed) E.push([r[i], r[(i + 1) % r.length]]); } };
        if (m && !m.locality) {
          const so = m.subject && m.subject.outline; for (const r of (so && so.outer) || (m.subject && m.subject.rings) || []) ring(r, true); for (const r of (so && so.inner) || []) ring(r, false);
          for (const f of m.lots || []) for (const r of (f.geometry && f.geometry.rings) || []) ring(r, true);
          try { for (const rs of SP.bldgAdjusted(m, drawOpts())) for (const r of rs) ring(r, true); } catch (e) { /* no buildings */ }
          const SB = { sewer: 'svcSewer', water: 'svcWater', storm: 'svcStorm', power: 'svcPower', ohpower: 'svcOverhead', comms: 'svcComms', gas: 'svcGas' };
          for (const cat in SB) if ($(SB[cat]) && $(SB[cat]).checked && m.svc && m.svc[cat]) for (const r of m.svc[cat].results || []) for (const ft of r.feats || []) { const g = ft.geometry; if (!g) continue; if (g.x != null) V.push([g.x, g.y]); for (const pth of g.paths || []) ring(pth, false); for (const rg of g.rings || []) ring(rg, true); }
          if ($('showKerbs') && $('showKerbs').checked) try { for (const l of SP.kerbLines(m)) ring(l, false); } catch (e) { /* no road data */ }
          for (const f of m.easements || []) for (const rg of (f.geometry && f.geometry.rings) || []) ring(rg, true);
          try { for (const l of SP.hoseLays(m, { hoseOv: state.hoseOv })) if ($('hydAn').checked) ring(state.hoseOv[l.key] || l.path, false); } catch (e) { /* no hose lays */ }
          { // the overlays (PDF and DXF linework): their corners and sides, within the plan window (a very large drawing is capped so the pointer stays quick)
            const bb = SP.groundBBox(m.plan), pad = 20, X0 = bb[0] - pad, Y0 = bb[1] - pad, X1 = bb[2] + pad, Y1 = bb[3] + pad; let budget = 80000;
            for (const v of state.ovs || []) { if (v.show === false || !v.doc || v.doc.raster || !v.doc.prims) continue; let vis; try { vis = SP.ovVisible(v); } catch (e) { continue; }
              for (const p of vis) { if (p.k !== 'p' || budget <= 0) continue; const G = p.P.map(q => SP.ovToGround(v.T, q[0], q[1])); let inW = false; for (const g of G) if (g[0] > X0 && g[0] < X1 && g[1] > Y0 && g[1] < Y1) { inW = true; break; } if (!inW) continue; budget -= G.length; ring(G, !!p.c); } }
          }
          for (const sh of drawOpts().shapes) if (sh.pts && sh.type !== 'circle' && String(sh.id) !== String(snapSkip)) ring(sh.type === 'arc' && sh.pts.length >= 3 ? [sh.pts[0], sh.pts[2]] : sh.type === 'dim' ? sh.pts.slice(0, 2) : SP.effPts(sh), sh.type === 'polygon' || sh.type === 'rect');
        }
        return (snapPts = { V, E });
      };
      const mSnap = (q, e) => {   // the point to measure from / to: snapped to a corner or an edge (Alt turns that off); Shift keeps the line straight on the sheet
        let qq = q;
        if (e && e.shiftKey && draft && draft.pts.length) { const t0 = tfNow()(draft.pts[draft.pts.length - 1][0], draft.pts[draft.pts.length - 1][1]); qq = Math.abs(q[0] - t0[0]) >= Math.abs(q[1] - t0[1]) ? [q[0], t0[1]] : [t0[0], q[1]]; return { q: qq, g: toGround(qq), kind: null }; }
        if (!(e && e.altKey) && ok()) {
          const svg = svgEl(), k = svg ? (svg.getBoundingClientRect().width / svg.viewBox.baseVal.width) || 1 : 1, tol = 10 / k, S = snapSet(), tf = tfNow(); let hit = null, bd = tol;
          for (const v of S.V) { const p = tf(v[0], v[1]), d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; hit = { q: p, g: v, kind: 'v' }; } }
          if (!hit) for (const [a, b] of S.E) {
            const A = tf(a[0], a[1]), B = tf(b[0], b[1]), dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy; if (L2 < 1e-9) continue;
            const t = Math.max(0, Math.min(1, ((q[0] - A[0]) * dx + (q[1] - A[1]) * dy) / L2)), d = Math.hypot(A[0] + dx * t - q[0], A[1] + dy * t - q[1]);
            if (d < bd) { bd = d; hit = { q: [A[0] + dx * t, A[1] + dy * t], g: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], kind: 'e' }; }
          }
          if (hit) return hit;
        }
        return { q, g: toGround(q), kind: null };
      };
      const dSnap = (q, e) => { if (!snapOn || !q || (e && (e.altKey || e.shiftKey)) || !ok()) return null; const h = mSnap(q, {}); return h.kind ? h : null; };   // with Snap on: the corner or edge near the pointer (Alt ignores it, Shift keeps the line straight instead)
      const setSnap = v => { snapOn = !!v; const b = $('dSnap'); if (b) { b.classList.toggle('on', snapOn); b.setAttribute('aria-pressed', snapOn ? 'true' : 'false'); } if (!snapOn && state.tool !== 'measure') snapHit = null; snapPts = null; refresh(); hint(); setStatus(snapOn ? 'Snap on: points snap to the corners and edges of the boundaries, buildings, overlays and your drawings (hold Alt to place a point freely). F3 turns it off.' : 'Snap off.', 'ok'); };
      if ($('dSnap')) $('dSnap').onclick = () => { setSnap(!snapOn); $('dSnap').blur(); };
      document.addEventListener('keydown', e => { if (e.key === 'F3') { e.preventDefault(); setSnap(!snapOn); } });
      const fmt = v => v < 100 ? v.toFixed(2) : v.toFixed(1);
      const isEdit = () => state.tool === 'edit' || state.tool === 'editimp' || state.tool === 'editcat' || state.tool === 'editstruct' || state.tool === 'edithose';
      const catName = (pre = 'PR') => { const used = new Set(state.shapes.filter(x => x.cat).map(x => x.name)); let n = 1; while (used.has(pre + String(n).padStart(2, '0'))) n++; return pre + String(n).padStart(2, '0'); };   /* PR01 … for catchments, EXT01 … for external ones */
      const catKindSet = (s, k) => { if (!s || !s.cat || !SP.CAT_KIND[k] || k === SP.catKind(s)) return; undoPush(); s.ckSet = true; delete s.extAuto; delete s.exAuto;   // proposed / existing / external, by hand
        if (k === 'ext') s.ext = true; else delete s.ext; if (k === 'ex') s.exist = true; else delete s.exist;
        if (!s.nameTyped) s.name = catName(SP.CAT_KIND[k].pre); renderSoon(); const hid = window.__onThisPlan && !window.__onThisPlan(s); setStatus('Catchment ' + s.name + ' is now ' + SP.CAT_KIND[k].name.toLowerCase().replace('catchment', '').trim() + '.' + (hid ? (k === 'ex' ? ' Existing catchments show on the Existing site plan (a preset in Sheet layout), so it is hidden here.' : ' Proposed catchments are left off the Existing site plan, so it is hidden here.') : ''), hid ? 'warn' : 'ok'); };
      window.__catKindSet = (id, k) => catKindSet(state.shapes.find(x => x.id === id), k);
      // ---- catchment to a point: the contours round the point (fetched wider than the plan when the catchment needs it; survey contours where there is a survey),
      // a surface grown between them, and the area that drains through the point drawn as a catchment (drainage catchments on) or a blue area (otherwise)
      const catCache = new Map(); let catBusy = false;
      // GIS contours for a box on the ground (cached once fetched): the plan's interval for a small box, else 1 m where there are not too many lines, else 5 m – and if
      // a fetch fails (a busy service, too many lines) the next coarser one, before falling back to the plan's own contours (which stop where the plan stops)
      async function contoursIn(bb) {
        const m = state.model, iv = (m._contPub || m.cont || {}).interval, R = Math.max(bb[2] - bb[0], bb[3] - bb[1]) / 2, key = bb.map(v => Math.round(v / 25)).concat([iv]).join(','); if (catCache.has(key)) return catCache.get(key);
        // (the plan's interval only when it is one the state publishes – 1, 5 or 10 m; a finer one drawn on the plan is worked from the 1 m lines)
        const ivF = [1, 5, 10].includes(+iv) ? +iv : null; let feats = null, ivOut = iv; const modes = [...new Set((ivF && R <= 300 ? [String(ivF)] : []).concat(['auto', '5', '10']))];
        for (const md of modes) { try { const r = await SP.getContours(bb, m.subject.wkid, m.plan.D, md); if (r && r.feats && r.feats.length) { feats = r.feats; ivOut = r.interval; break; } } catch (e) { /* offline, refused or too many lines: the next coarser */ } }
        const plan = ((m._contPub || m.cont || {}).feats) || [];
        // (coarser lines than the plan's: the plan's own finer ones are used too, where they are)
        const res = { feats: feats ? (ivOut > (ivF || 1) ? feats.concat(plan) : feats) : plan, wide: !!feats, iv: ivOut }; if (feats) catCache.set(key, res); return res;
      }
      // ---- the catchment sums run in a worker of their own, so the page stays live while they work (they can take a long time on flat ground) and Esc stops them:
      //      the worker is stopped there and then, and nothing is added
      let catW = null, catRej = null, catCancelled = false, catWUrl = null;
      const catWorkerUrl = () => { if (catWUrl) return catWUrl;
        const src = SP.catchWorkerSrc() + '\nonmessage = e => { const d = e.data; try { let fl = d.fl || null, res = null; if (!fl) { fl = catchFlow(d.feats, d.box, d.fopt || {}); if (fl.err) { postMessage({ fl }); return; } } if (d.target) res = catchTo(fl, d.target, d.topt || {}); postMessage({ fl: d.fl ? null : fl, res }); } catch (err) { postMessage({ error: String((err && err.message) || err) }); } };';
        catWUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); return catWUrl; };
      function catJob(d) {   // d: { feats, box } and/or { fl }, with { target, topt } for what drains to it; resolves { fl, res }
        return new Promise((resolve, reject) => {
          if (catCancelled) { reject(new Error('cancelled')); return; }
          let w = null; try { w = new Worker(catWorkerUrl()); } catch (e) { w = null; }
          if (!w) { try { const fl = d.fl || SP.catchFlow(d.feats, d.box, d.fopt || {}); resolve({ fl, res: !fl.err && d.target ? SP.catchTo(fl, d.target, d.topt || {}) : null }); } catch (err) { reject(err); } return; }   // (no workers here: worked out on the page)
          const done = () => { try { w.terminate(); } catch (e) { /* gone */ } if (catW === w) { catW = null; catRej = null; } };
          catW = w; catRej = reject;
          w.onmessage = e => { done(); const r = e.data || {}; if (r.error) reject(new Error(r.error)); else resolve({ fl: d.fl || r.fl, res: r.res || null }); };
          w.onerror = e => { done(); if (e && e.preventDefault) e.preventDefault(); reject(new Error((e && e.message) || 'the catchment worker failed')); };
          w.postMessage(d);
        });
      }
      const catStop = () => { catCancelled = true; if (catW) { try { catW.terminate(); } catch (e) { /* gone */ } catW = null; } if (catRej) { const r = catRej; catRej = null; r(new Error('cancelled')); } };
      document.addEventListener('keydown', e => { if (e.key !== 'Escape' || !(catBusy || qptBusy) || ($('askDlg') && !$('askDlg').hidden)) return;   // (with a question open, Esc closes the question)
      e.preventDefault(); e.stopImmediatePropagation(); catStop(); setStatus('Stopping…', 'warn'); }, true);
      window.__catStop = catStop;
      const isStop = e => !!(e && e.message === 'cancelled');
      const siteRings = () => { const m = state.model, so = m.subject && m.subject.outline; return ((so && so.outer) || m.subject.rings || []).filter(r => r && r.length >= 3); };
      const fmtHa = a => a >= 10000 ? (a / 10000).toFixed(2) + ' ha' : Math.round(a).toLocaleString('en-AU') + ' m²';
      // the catchment draining to a point, to a line, or into the site from outside it (external catchments): contours round the target (fetched wider while the
      // catchment runs to the edge of what was fetched; survey contours where there is a survey), a surface grown between them, and what drains to the target
      // drawn as drainage catchments (drainage catchments on) or blue areas (otherwise)
      async function catchmentFor0(target) {
        const m = state.model; if (!m || catBusy) return; catBusy = true; catCancelled = false; showLoading((target.area ? 'Working out the external catchments…' : 'Working out the catchment…') + ' (Esc to stop)'); await new Promise(r => setTimeout(r, 30));
        try {
          const SL = window.__surfOpts ? window.__surfOpts() : null, sv = SL && !(SL.length === 1 && SL[0].kind === 'gis') ? SL : null;   // surfaces other than the GIS contours alone
          const P = target.pt ? [target.pt] : target.line ? target.line : [].concat(...target.area);
          let a0 = 1e300, b0 = 1e300, a1 = -1e300, b1 = -1e300; for (const q of P) { a0 = Math.min(a0, q[0]); b0 = Math.min(b0, q[1]); a1 = Math.max(a1, q[0]); b1 = Math.max(b1, q[1]); }
          const cx = (a0 + a1) / 2, cy = (b0 + b1) / 2, half = Math.max(a1 - a0, b1 - b0) / 2;
          let R = half + 260, res = null, src = null, fl = null, good = null;
          for (let tries = 0; tries < 4; tries++) {
            const bb = [cx - R, cy - R, cx + R, cy + R]; src = await contoursIn(bb); if (catCancelled) throw new Error('cancelled'); let feats = src.feats;
            // a wider fetch that failed (a busy service, too many lines) falls back to the plan's own contours, which stop where the plan stops and would cut the
            // catchment off in a straight line there: keep the wider result already worked out instead
            if (!src.wide && good) { ({ res, src, fl } = good); break; }
            if (sv) { const merged = SP.mergeSurfaces(m, sv, { feats, interval: src.iv }, bb); if (merged && merged.feats) feats = merged.feats; }   // the surfaces in their order, the wider GIS contours where none of the others has levels   // the survey's contours inside its outline, GIS round it
            let bx = bb.slice();
            if (!src.wide) { let a = 1e300, b = 1e300, c = -1e300, d = -1e300; for (const f of feats) for (const p of f.geometry.paths || []) for (const q of p) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } bx = [Math.max(bx[0], a), Math.max(bx[1], b), Math.min(bx[2], c), Math.min(bx[3], d)]; }
            await new Promise(r => setTimeout(r, 10));
            ({ fl, res } = await catJob({ feats, box: bx, target, topt: { minArea: target.area ? 40 : target.line ? 20 : 0, snap: 6, cap: 2, ens: 7 } })); if (fl.err) { res = fl; break; }   // (a point: moved up to 6 m onto the main flow line, and taking the water within 2 m of it, as an inlet does; 7 runs for the sensitivity)
            if (res.err || !res.edge || !src.wide) break; good = { res, src, fl }; R = half + (R - half) * 2.3;   // it runs to the edge of the contours fetched: look wider (up to four times)
          }
          if (catCancelled) throw new Error('cancelled');
          const what = target.area ? 'the site' : target.line ? 'that line' : 'that point';
          if (res.err) { setStatus(res.err === 'no contours' || res.err === 'no contours here' ? 'There are no contours at ' + what + ' to work the catchment out from.' : res.err === 'too small' ? (target.area ? 'No outside ground drains into the site that the contours show (it sits higher than the land round it, or the land falls away from it).' : 'Hardly anything drains to ' + what + ' (it is on a ridge or a slope). Try a low point or a drainage line.') : res.err === 'area too large' ? 'That is too big an area to work out a catchment for here.' : 'The catchment could not be worked out there (' + res.err + ').', 'warn'); return; }
          const drain = drnTools(), added = [];
          undoPush();
          for (const part of res.parts) {
            const s = { id: state.shapeSeq++, type: 'polygon', pts: part.ring, col: 'red', w: 0.5 };
            if (drain) { s.cat = true; const exN = state.preset === 'exsite' || APPN === 'Groundwork'; s.name = catName(target.area ? 'EXT' : exN ? 'EX' : 'PR'); s.area = true; if (target.area) s.ext = true; else if (exN) { s.exist = true; s.exAuto = true; } }   // (its type then goes by where it is, as one drawn by hand: mostly outside the site = external)
            else { s.ml = state.curLayer || 'm0'; s.col = target.area ? 'aci190' : 'aci5'; s.w = 0.5; s.fill = true; s.fa = 0.15; s.area = true; }
            if (APPN === 'Groundwork') s.ml = catLayer();   // (Groundwork: the catchments, external ones too, go on a layer of their own)
            s.from = target.pt ? { catpt: res.pour.map(v => +v.toFixed(2)) } : target.line ? { catline: target.line.map(q => q.map(v => +v.toFixed(2))) } : { catext: true };
            state.shapes.push(s); added.push(s);
          }
          const cb = commonBounds(added);   // where the new catchment overlaps one already there, they share a boundary down the middle of the overlap
          state.sel = null; renderSoon('Drawing the catchment' + (added.length > 1 ? 's' : '') + '…');   // (made, then left unselected)
          const names = drain ? ' (added as catchment' + (added.length > 1 ? 's ' : ' ') + added.map(x => x.name).join(', ') + ')' : '', from = ', from ' + (window.__surfDesc ? window.__surfDesc() : 'the GIS contours') + '.';
          let msg;
          if (target.area) msg = added.length + ' external catchment' + (added.length > 1 ? 's drain' : ' drains') + ' into the site: about ' + fmtHa(res.area) + ' in all' + (added.length > 1 ? ' (' + res.parts.map(p => fmtHa(p.area)).join(', ') + ')' : '') + names + from;
          else if (target.line) msg = 'Catchment draining to that line: about ' + fmtHa(res.area) + (added.length > 1 ? ' in ' + added.length + ' pieces' : '') + names + from;
          else msg = 'Catchment to that point: about ' + fmtHa(res.area) + names + from + (Math.hypot(res.pour[0] - target.pt[0], res.pour[1] - target.pt[1]) > 0.8 ? ' The point was moved ' + Math.hypot(res.pour[0] - target.pt[0], res.pour[1] - target.pt[1]).toFixed(1) + ' m onto the flow line.' : '') + (res.area < 60 ? ' Very little drains there: it is on an even slope or a ridge. Click on a low point or a drainage line for its catchment.' : '');
          if (cb.n) msg += ' Where it overlapped ' + cb.names.filter(x => !added.some(a => (a.name || a.id) === x)).join(', ') + ', they now share a boundary down the middle of the overlap.';
          let sens = ''; const E = res.ens; if (E && E.max > 0) { const lo = Math.min(E.min, res.area), hi = Math.max(E.max, res.area), wide = hi > 1.25 * lo;   // the sensitivity check
            sens = ' Sensitivity: with the ground between the contours varied by up to half a contour interval (' + E.K + ' runs; every low point filled until it overflows), the area is ' + (Math.abs(hi - lo) < 0.03 * hi ? 'the same' : fmtHa(lo) + ' to ' + fmtHa(hi)) + (wide ? ' – the ground is flat or the catchment is close to tipping into a neighbouring one, so treat its boundary as approximate.' : '.'); }
          const full = msg + (res.edge ? ' It runs to the edge of the contour data, so the real catchment may be bigger.' : '') + sens + ' Approximate: from contours, not a survey of the drainage paths.', lvl = res.edge || (target.pt && res.area < 60) || (E && Math.max(E.max, res.area) > 1.25 * Math.min(E.min, res.area)) ? 'warn' : 'ok';
          setStatus(full, lvl); return { added, res, msg: full, lvl, drain, fl };
        } catch (e) { if (isStop(e)) setStatus('Stopped: the ' + (target.area ? 'external catchments were' : 'catchment was') + ' not worked out, and nothing was added.', 'warn'); else setStatus('The catchment could not be worked out: ' + (e.message || e), 'err'); }
        finally { catBusy = false; catCancelled = false; hideLoading(); }
      }
      // the fraction impervious of a catchment worked out from the contours (an external one has no roofs or pavements drawn): asked for, with QUDM's typical values
      async function askFi(list) {
        const cats = list.filter(x => x.cat); if (!cats.length) return null; const nm = cats.map(x => x.name || 'the catchment').join(', ');
        const r = await window.__ask('Fraction impervious – ' + nm, 'How much of ' + (cats.length > 1 ? 'these catchments' : 'this catchment') + ' is hard surface (roofs, roads, driveways and paving)? It sets the runoff coefficient (QUDM Tables 4.5.1 to 4.5.3). Look at the aerial and the zoning, and pick the closest:', [
          { label: '0.00 – bushland, parkland, undeveloped', value: 0 }, { label: '0.10 – rural, acreage', value: 0.1 }, { label: '0.45 – low density residential (houses)', value: 0.45, primary: true },
          { label: '0.70 – medium density residential', value: 0.7 }, { label: '0.90 – high density, commercial, industrial', value: 0.9 }, { label: 'Another value…', value: 'x', note: 'Type it in (0 to 1)' }]);
        if (!r) return null; let v = r.value;
        if (v === 'x') { const t = window.prompt('Fraction impervious of ' + nm + ' (0 to 1):', '0.5'); if (t == null) return null; v = parseFloat(t); if (!isFinite(v)) return null; if (v > 1 && v <= 100) v /= 100; v = Math.max(0, Math.min(1, v)); }
        for (const x of cats) x.fi = +(+v).toFixed(2); renderSoon(); if (window.__stepsRefresh) setTimeout(window.__stepsRefresh, 0); return +v;
      }
      window.__askFi = askFi;
      // Site investigation: a catchment worked out from the contours is shown at once (the layout zooms out to it and the site), and its fraction impervious asked for
      async function catchmentFor(target, quiet) {
        const r = await catchmentFor0(target); if (!r || !r.added || !r.added.length || quiet || !document.body.classList.contains('modeSI')) return r;
        if (window.__zoomShapes) await window.__zoomShapes(r.added);
        if (r.drain) await askFi(r.added);
        setTimeout(() => { setStatus(r.msg + ' The layout is zoomed out to show it.', r.lvl); if (window.__stepsRefresh) window.__stepsRefresh(); }, 900); return r;
      }
      // flows at a point: the catchment that drains there (from the contours), its fraction impervious, and its peak flow for each storm by the Rational Method (QUDM):
      // Q = Cy·I·A / 360, Cy = Fy·C10 (C10 from the fraction impervious and ¹I₁₀), tc by Bransby–Williams (the longest flow path, its fall, the area), I from the IFD table
      const QPT_AEPS = [63.2, 39.35, 18.13, 10, 5, 2, 1];
      // path: the longest flow path to the point (from the routing), when there is one – its length and the fall along it set the time of concentration;
      // otherwise the furthest corner of the catchment in a straight line, and the highest ground in it
      function qptCalc(list, pour, fi, tcSet, path) {
        const m = state.model, SL = (window.__surfOpts && window.__surfOpts()) || [];
        const A = list.reduce((a, x) => a + ringArea(x.pts), 0); let L = 0, zmax = null;
        let z0 = SP.surfLevel(m, SL, pour[0], pour[1]);
        if (path && path.pts && path.pts.length >= 2 && path.L > 1) { L = path.L; const t = path.pts[0];   // the levels of the surface the path was traced on; the plan's own where that has none
          if (path.zTop != null && path.zEnd != null) { zmax = path.zTop; z0 = path.zEnd; } else zmax = SP.surfLevel(m, SL, t[0], t[1]); }
        else for (const x of list) for (const q of x.pts) { L = Math.max(L, Math.hypot(q[0] - pour[0], q[1] - pour[1])); const z = SP.surfLevel(m, SL, q[0], q[1]); if (z != null && (zmax == null || z > zmax)) zmax = z; }
        const S = zmax != null && z0 != null && L > 1 ? Math.max(0.0005, (zmax - z0) / L) : 0.01;
        return qptRates(A, L, S, z0, zmax, fi, tcSet);
      }
      function qptRates(A, L, S, z0, zmax, fi, tcSet) {   // the Rational Method from the catchment's area, flow path and slope
        const o = window.__ratOpt ? window.__ratOpt() : { ifd: state.ifd };
        const tcBW = Math.max(5, Math.min(360, 58 * (L / 1000) / (Math.pow(Math.max(1e-6, A / 1e6), 0.1) * Math.pow(S * 1000, 0.2)))), tc = tcSet > 0 ? tcSet : tcBW;
        const ifd = o.ifd || state.ifd, i110 = SP.ifdI(ifd, 60, 10), c10 = o.c10p != null ? SP.c10Of(fi, i110, o.c10p) : SP.c10Of(fi, i110), up = 1 + (+o.uplift || 0) / 100, rows = [];
        for (const aep of QPT_AEPS) { const I0 = SP.ifdI(ifd, tc, aep); if (!(I0 > 0)) continue; const I = I0 * up, fy = SP.fyOf(aep), cy = Math.min(1, fy * c10); rows.push({ aep, I, fy, cy, Q: cy * I * (A / 1e4) / 360 }); }
        return { A, L, S, z0, zmax, tc, tcBW, tcSet: tcSet > 0 ? tcSet : null, fi, i110, c10, up, rows, ifdName: (ifd && ((ifd.hub ? ifd.src + ' – ' : '') + (ifd.label || ifd.src))) || 'IFD table' };
      }
      const qptText = (nm, R) => nm + ': ' + (R.A / 1e4).toFixed(R.A < 1e5 ? 3 : 2) + ' ha, fraction impervious ' + R.fi.toFixed(2) + ', C10 ' + R.c10.toFixed(2) + ' (¹I₁₀ ' + (R.i110 || 0).toFixed(1) + ' mm/h).\n'
        + 'Time of concentration ' + R.tc.toFixed(1) + ' min' + (R.tcSet ? ' (set by you; Bransby–Williams gives ' + R.tcBW.toFixed(1) + ' min)' : ' (Bransby–Williams: flow path ' + Math.round(R.L) + ' m falling ' + (R.S * 100).toFixed(1) + '%; minimum 5 min)') + '.\n'
        + (R.path ? 'The flow path used is drawn on the plan (dashed, with an arrow to the point): the longest route the water takes to the point, from the contours.\n' : '')
        + 'Rainfall: ' + R.ifdName + (R.up > 1 ? ', plus ' + Math.round((R.up - 1) * 100) + '% uplift' : '') + '.\n\n'
        + R.rows.map(w => SP.aepLabel(w.aep) + ':  I ' + w.I.toFixed(1) + ' mm/h,  C ' + w.cy.toFixed(2) + ',  Q ' + (w.Q * 1000 >= 1000 ? w.Q.toFixed(2) + ' m³/s' : Math.round(w.Q * 1000) + ' L/s')).join('\n')
        + '\n\nRational Method (QUDM): approximate – the catchment is from contours and the time of concentration from a formula for rural catchments. Check it before relying on it.';
      async function flowsAt(g) {
        if (!state.model || state.model.locality) return; if (!window.__ensureIfd || !(await window.__ensureIfd())) { setStatus('The flows need a rainfall (IFD) table: load one, or use the Brisbane CBD table, then click the point again.', 'warn'); return; }
        if (!$('drainMode').checked && APPN !== 'Sandpit') { $('drainMode').checked = true; $('drainMode').dispatchEvent(new Event('change', { bubbles: true })); }
        const r = await catchmentFor0({ pt: g }); if (!r || !r.added || !r.added.length) return;
        const list = r.added, pour = r.res.pour || g, head = list[0], nm = list.map(x => x.name || 'Catchment').join(' + ');
        let path = null; try { path = r.fl ? SP.catchPath(r.fl, r.res) : null; } catch (e) { console.error(e); path = null; }
        if (window.__zoomShapes && document.body.classList.contains('modeSI')) await window.__zoomShapes(list);
        let fi = await askFi(list); if (fi == null) { fi = 0.45; for (const x of list) if (x.cat && x.fi == null) x.fi = fi; }   // (not answered: low density residential)
        let tcSet = null;
        for (let k = 0; k < 10; k++) {
          const R = qptCalc(list, pour, fi, tcSet, path); R.path = path; head.qpt = qptStore(R, pour, path);
          if (list.length > 1) for (const x of list.slice(1)) delete x.qpt; renderSoon(); setStatus('Flows at ' + nm + ': ' + R.rows.map(w => SP.aepLabel(w.aep).replace(/ \(.*\)/, '') + ' ' + (w.Q * 1000 >= 1000 ? w.Q.toFixed(2) + ' m³/s' : Math.round(w.Q * 1000) + ' L/s')).join(', ') + '.', 'ok');
          const c = await window.__ask('Flows at the point – Rational Method', qptText(nm, R), [{ label: 'OK', value: 'ok', primary: true }, { label: 'Override the time of concentration…', value: 'tc' }, { label: 'Change the fraction impervious…', value: 'fi' }]);
          if (!c || c.value === 'ok') break;
          if (c.value === 'tc') { const t = window.prompt('Time of concentration (minutes) to use instead of Bransby–Williams (' + R.tcBW.toFixed(1) + ' min). Leave it empty to go back to Bransby–Williams:', R.tcSet ? String(+R.tcSet.toFixed(1)) : R.tc.toFixed(1)); if (t == null) continue; const v = parseFloat(t); tcSet = isFinite(v) && v > 0 ? v : null; }
          if (c.value === 'fi') { const v = await askFi(list); if (v != null) fi = v; }
        }
        if (window.__stepsRefresh) window.__stepsRefresh();
      }
      window.__flowsAt = flowsAt;
      function qptStore(R, pour, path) {
        return { pour: pour.map(v => +(+v).toFixed(2)), A: +R.A.toFixed(1), fi: R.fi, tc: +R.tc.toFixed(2), tcSet: R.tcSet, tcBW: +R.tcBW.toFixed(2), L: +R.L.toFixed(1), S: +R.S.toFixed(5), z0: R.z0 != null ? +(+R.z0).toFixed(3) : null, zTop: R.zmax != null ? +(+R.zmax).toFixed(3) : null,
          path: path && path.pts ? path.pts : null, rows: R.rows.map(w => [w.aep, +w.I.toFixed(2), +w.cy.toFixed(3), +w.Q.toFixed(4)]), ifd: R.ifdName, at: new Date().toISOString().slice(0, 10) };
      }
      // the time of concentration of flows worked out before: typed in (overriding Bransby–Williams), or back to Bransby–Williams; the flows are worked again
      async function qptTc(id, reset) {
        const s = state.shapes.find(x => String(x.id) === String(id)); if (!s || !s.qpt) return; const q = s.qpt;
        const fi = s.fi != null && s.fi !== '' && isFinite(+s.fi) ? +s.fi : q.fi, bw = q.tcBW != null ? +q.tcBW : null;
        let tcSet = null;
        if (reset === 'again') tcSet = q.tcSet > 0 ? +q.tcSet : null;
        else if (!reset) { const t = window.prompt('Time of concentration for ' + (s.name || 'the catchment') + ' (minutes), to use instead of Bransby–Williams' + (bw != null ? ' (' + bw.toFixed(1) + ' min)' : '') + '. Leave it empty to go back to Bransby–Williams:', String(+(+q.tc).toFixed(1)));
          if (t == null) return; const v = parseFloat(t); tcSet = isFinite(v) && v > 0 ? v : null; }
        undoPush();
        const R = q.L != null && q.S != null ? qptRates(q.A, q.L, q.S, q.z0, q.zTop, fi, tcSet) : qptCalc([s], q.pour, fi, tcSet); R.path = q.path ? { pts: q.path } : null;
        s.qpt = Object.assign(qptStore(R, q.pour, q.path ? { pts: q.path } : null), q.hc ? { hc: 1 } : {}, q.cq ? { cq: q.cq } : {}); renderSoon();
        setStatus('Flows at ' + (s.name || 'the catchment') + ' with a time of concentration of ' + R.tc.toFixed(1) + ' min' + (R.tcSet ? ' (typed in; Bransby–Williams gives ' + R.tcBW.toFixed(1) + ' min)' : ' (Bransby–Williams)') + ': ' + R.rows.map(w => SP.aepLabel(w.aep).replace(/ \(.*\)/, '') + ' ' + (w.Q * 1000 >= 1000 ? w.Q.toFixed(2) + ' m³/s' : Math.round(w.Q * 1000) + ' L/s')).join(', ') + '.', 'ok');
        if (window.__stepsRefresh) window.__stepsRefresh();
      }
      window.__qptTc = qptTc;
      // ---- the peak flows of a catchment as it is drawn (right-click → Peak flows at its outlet, or again whenever a catchment with flows is reshaped or split):
      // the ground round it from the contours, its outlet (where the most water leaves it, unless the point is given), the longest flow path inside it to the outlet,
      // then the Rational Method as for Flows at a point
      const ptsKey = P => P.length + ':' + P.reduce((a, p, i) => a + (p[0] * (i % 7 + 1) + p[1] * (i % 5 + 3)), 0).toFixed(2);
      const inPolyT = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
      const edgeD = (P, x, y) => { let d = Infinity; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)) : 0; d = Math.min(d, Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y)); } return d; };
      const nearCat = (P, q, tol) => inPolyT(P, q[0], q[1]) || edgeD(P, q[0], q[1]) <= (tol || 6);
      let qptBusy = false;
      async function qptAuto(s, opt) {
        opt = opt || {}; const m = state.model; if (!m || !s || !s.cat || !s.pts || s.pts.length < 3 || qptBusy) return false; qptBusy = true; catCancelled = false;
        try {
          if (!window.__ensureIfd || !(await window.__ensureIfd())) { setStatus('The flows need a rainfall (IFD) table: load one, or use the Brisbane CBD table, then try again.', 'warn'); return false; }
          if (!opt.quiet) showLoading('Working out the peak flows of ' + (s.name || 'the catchment') + '… (Esc to stop)'); await new Promise(r => setTimeout(r, 20));
          let a0 = 1e300, b0 = 1e300, a1 = -1e300, b1 = -1e300; for (const q of s.pts) { a0 = Math.min(a0, q[0]); b0 = Math.min(b0, q[1]); a1 = Math.max(a1, q[0]); b1 = Math.max(b1, q[1]); }
          const pad = Math.max(40, 0.15 * Math.max(a1 - a0, b1 - b0)), bb = [a0 - pad, b0 - pad, a1 + pad, b1 + pad];
          let fl = null; try { const src = await contoursIn(bb); let feats = src.feats; const SL = window.__surfOpts ? window.__surfOpts() : null, sv = SL && !(SL.length === 1 && SL[0].kind === 'gis') ? SL : null;
            if (sv) { const mg = SP.mergeSurfaces(m, sv, { feats, interval: src.iv }, bb); if (mg && mg.feats) feats = mg.feats; } fl = feats && feats.length ? (await catJob({ feats, box: bb })).fl : null; if (fl && fl.err) fl = null; } catch (e) { if (isStop(e)) throw e; fl = null; }
          // the outlet: the point given, else where the most water leaves it (the cell inside it with the most flow running through), else its lowest corner
          let pour = opt.pour || null;
          if (!pour && fl) { let best = -1, bi = -1; const { W, N, cell, x0, y0, acc } = fl; for (let i = 0; i < N; i++) { if (!(acc[i] > best)) continue; const x = x0 + (i % W) * cell, y = y0 + Math.floor(i / W) * cell; if (inPolyT(s.pts, x, y)) { best = acc[i]; bi = i; } }
            if (bi >= 0) pour = [x0 + (bi % W) * cell, y0 + Math.floor(bi / W) * cell]; }
          if (!pour) { const SL = (window.__surfOpts && window.__surfOpts()) || []; let lo = Infinity; for (const q of s.pts) { const z = SP.surfLevel(m, SL, q[0], q[1]); if (z != null && z < lo) { lo = z; pour = q.slice(); } } }
          if (!pour) { let x = 0, y = 0; for (const q of s.pts) { x += q[0]; y += q[1]; } pour = [x / s.pts.length, y / s.pts.length]; }
          // the longest flow path inside it, to the outlet
          let path = null;
          if (fl) { try { const r0 = (await catJob({ fl, target: { pt: pour }, topt: { snap: 0, cap: 2 } })).res; if (r0 && !r0.err && r0.rt) { const { W, N, cell, x0, y0 } = fl, mk = new Uint8Array(N);
              for (let i = 0; i < N; i++) if (inPolyT(s.pts, x0 + (i % W) * cell, y0 + Math.floor(i / W) * cell)) mk[i] = 1;
              path = SP.catchPath(fl, { mask: mk, tmask: r0.tmask, rt: r0.rt, pour }); } } catch (e) { if (isStop(e)) throw e; console.error(e); path = null; } }
          let fi = s.fi != null && s.fi !== '' && isFinite(+s.fi) ? +s.fi : opt.fi != null ? opt.fi : null;
          if (fi == null) { fi = await askFi([s]); if (fi == null) fi = 0.45; s.fi = fi; }
          const old = s.qpt, tcSet = old && old.tcSet > 0 && opt.keepTc !== false ? +old.tcSet : null;
          const R = qptCalc([s], pour, fi, tcSet, path); R.path = path; if (!opt.noUndo) undoPush();
          s.qpt = Object.assign(qptStore(R, pour, path), old && old.hc ? { hc: 1 } : {}, old && old.cq ? { cq: old.cq } : {}); Object.defineProperty(s.qpt, '_pk', { value: ptsKey(s.pts), writable: true, configurable: true, enumerable: false });
          renderSoon(); if (window.__stepsRefresh) window.__stepsRefresh();
          setStatus((opt.why ? opt.why + ' ' : '') + 'Peak flows at ' + (s.name || 'the catchment') + ' (' + (R.A / 1e4).toFixed(R.A < 1e5 ? 3 : 2) + ' ha, tc ' + R.tc.toFixed(1) + ' min' + (path ? ', flow path ' + Math.round(R.L) + ' m' : '') + '): ' + R.rows.map(w => qptAep(w.aep) + ' ' + qptQ(w.Q)).join(', ') + '. Right-click the Q icon for more.', 'ok');
          return true;
        } catch (e) { if (isStop(e)) { setStatus('Stopped: the peak flows of ' + (s.name || 'the catchment') + ' were not worked out.', 'warn'); return false; } throw e; }
        finally { qptBusy = false; catCancelled = false; hideLoading(); }
      }
      window.__qptAuto = (id, o) => { const s = state.shapes.find(x => String(x.id) === String(id)); return s ? qptAuto(s, o) : Promise.resolve(false); };
      // a catchment with flows that is reshaped or split: its flows are worked out again (on the piece that still holds the outlet; otherwise at its new outlet)
      let qptWatchT = 0;
      function qptWatch() {
        if (qptBusy || !state.model || !state.shapes) return;
        for (const s of state.shapes) {
          const q = s.qpt; if (!s.cat || !q || !s.pts) continue; const k = ptsKey(s.pts);
          if (q._pk == null) { Object.defineProperty(q, '_pk', { value: k, writable: true, configurable: true, enumerable: false }); continue; }
          if (q._pk === k) continue; q._pk = k;
          const pour = q.pour; let host = s;
          if (pour && !nearCat(s.pts, pour)) { const o = state.shapes.find(x => x !== s && x.cat && x.pts && !x.qpt && nearCat(x.pts, pour)); if (o) { o.qpt = q; delete s.qpt; host = o; if (o.fi == null && s.fi != null) o.fi = s.fi; } }
          const keep = pour && nearCat(host.pts, pour);
          clearTimeout(qptWatchT); qptWatchT = setTimeout(() => qptAuto(host, { pour: keep ? pour : null, fi: q.fi, quiet: true, noUndo: true, why: host === s ? (s.name || 'The catchment') + ' changed:' : 'Split: the flows went with ' + (host.name || 'the piece') + ', which holds the outlet.' }).then(() => { if (host !== s && s.qpt == null) qptAuto(s, { fi: q.fi, quiet: true, noUndo: true, why: '' }); }), 500);
          return;
        }
      }
      setInterval(qptWatch, 1200);
      // ---- the flows icon: right-click it for the workings, the time of concentration, the callout, an Excel file of the workings, or to remove it
      const qptAep = SP.qptAep, qptQ = SP.qptQ;
      const qptOf = id => state.shapes.find(x => String(x.id) === String(id) && x.qpt);
      function qptWork(s) {   // the workings, as text, from what was worked out
        const q = s.qpt, nm = s.name || 'the catchment';
        return 'Flows at ' + nm + ' (point E ' + q.pour[0].toFixed(2) + ', N ' + q.pour[1].toFixed(2) + '), worked out ' + (q.at || '') + '.\n\n'
          + 'Area ' + Math.round(q.A).toLocaleString('en-AU') + ' m² (' + (q.A / 1e4).toFixed(q.A < 1e5 ? 3 : 2) + ' ha), fraction impervious ' + (+q.fi).toFixed(2) + '.\n'
          + (q.L != null ? 'Flow path ' + Math.round(q.L) + ' m' + (q.zTop != null && q.z0 != null ? ', from RL ' + (+q.zTop).toFixed(2) + ' to RL ' + (+q.z0).toFixed(2) : '') + ', grade ' + (+q.S * 100).toFixed(2) + '%' + (q.path ? ' (drawn on the plan)' : '') + '.\n' : '')
          + 'Bransby–Williams tc = 58 L / (A^0.1 S^0.2) = ' + (q.tcBW != null ? (+q.tcBW).toFixed(1) : '?') + ' min (L km, A km², S m/km; 5 min at least).\n'
          + 'Time of concentration used: ' + (+q.tc).toFixed(1) + ' min' + (q.tcSet ? ' (typed in)' : ' (Bransby–Williams)') + '.\nRainfall: ' + (q.ifd || 'IFD table') + '.\n\n'
          + (q.rows || []).map(w => qptAep(w[0]) + ':  I ' + (+w[1]).toFixed(1) + ' mm/h,  C ' + (+w[2]).toFixed(2) + ',  Q = C·I·A/360 = ' + qptQ(w[3])).join('\n')
          + '\n\nRational Method (QUDM): approximate – the catchment is from contours and the time of concentration from a formula for rural catchments. Check it before relying on it.';
      }
      // a map of the catchment for the spreadsheet: the aerial photo under it (one picture from the state's imagery service), the site, the catchment, the flow path
      // and the point; a PNG (Uint8Array) and its size, or null
      async function qptMap(s) {
        const q = s.qpt, m = state.model; if (!m || !m.subject) return null; const wkid = m.subject.wkid, P = s.pts.concat(q.path || [], [q.pour]);
        let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity; for (const p of P) { a0 = Math.min(a0, p[0]); b0 = Math.min(b0, p[1]); a1 = Math.max(a1, p[0]); b1 = Math.max(b1, p[1]); }
        let w = Math.max(40, a1 - a0) * 1.16, h = Math.max(40, b1 - b0) * 1.16; const cx = (a0 + a1) / 2, cy = (b0 + b1) / 2; if (h / w < 0.62) h = w * 0.62; if (h / w > 1.1) w = h / 1.1;
        const bb = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], W = 1400, H = Math.round(W * h / w), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
        c.fillStyle = '#e9ecef'; c.fillRect(0, 0, W, H); let aer = null, ep = null; try { ep = currentEpoch(); } catch (e) { ep = null; }
        try { const prm = new URLSearchParams({ bbox: bb.join(','), bboxSR: String(wkid), imageSR: String(wkid), size: W + ',' + H, format: 'jpgpng', interpolation: 'RSP_BilinearInterpolation', f: 'image' });
          if (ep && ep.id != null) prm.set('mosaicRule', JSON.stringify({ mosaicMethod: 'esriMosaicLockRaster', lockRasterIds: [ep.id], ascending: true, mosaicOperation: 'MT_FIRST' }));
          const ac = new AbortController(), to = setTimeout(() => ac.abort(), 30000); let r; try { r = await fetch(SP.SVC.img + '/exportImage?' + prm.toString(), { signal: ac.signal }); } finally { clearTimeout(to); }
          if (r.ok) { const bm = await createImageBitmap(await r.blob()); c.drawImage(bm, 0, 0, W, H); if (bm.close) bm.close(); aer = ep && ep.year ? ep.year : 'latest'; } } catch (e) { aer = null; }
        const G = (x, y) => [(x - bb[0]) / (bb[2] - bb[0]) * W, (bb[3] - y) / (bb[3] - bb[1]) * H];
        const line = (pts, col, wd, dash, close, halo) => { c.beginPath(); pts.forEach((p, i) => { const g = G(p[0], p[1]); i ? c.lineTo(g[0], g[1]) : c.moveTo(g[0], g[1]); }); if (close) c.closePath();
          c.lineJoin = 'round'; c.lineCap = 'round'; if (halo) { c.setLineDash([]); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = wd + 4; c.stroke(); } c.setLineDash(dash || []); c.strokeStyle = col; c.lineWidth = wd; c.stroke(); c.setLineDash([]); };
        const kc = SP.catKind(s) === 'ext' ? '#7a1fd6' : SP.catKind(s) === 'ex' ? '#1c50ad' : '#d62828';
        c.beginPath(); s.pts.forEach((p, i) => { const g = G(p[0], p[1]); i ? c.lineTo(g[0], g[1]) : c.moveTo(g[0], g[1]); }); c.closePath(); c.fillStyle = kc + '33'; c.fill();
        line(s.pts, kc, 3.5, [16, 8], true, true);
        for (const rg of m.subject.rings || []) line(rg, '#000', 3, null, true, true);
        if (q.path && q.path.length > 1) { line(q.path, '#ffd60a', 3, [10, 6], false, false); const n = q.path.length, A = G(...q.path[n - 2]), B = G(...q.path[n - 1]), an = Math.atan2(B[1] - A[1], B[0] - A[0]);
          c.beginPath(); c.moveTo(B[0], B[1]); c.lineTo(B[0] - 16 * Math.cos(an) + 7 * Math.sin(an), B[1] - 16 * Math.sin(an) - 7 * Math.cos(an)); c.lineTo(B[0] - 16 * Math.cos(an) - 7 * Math.sin(an), B[1] - 16 * Math.sin(an) + 7 * Math.cos(an)); c.closePath(); c.fillStyle = '#ffd60a'; c.fill(); }
        const Q = G(q.pour[0], q.pour[1]); c.beginPath(); c.arc(Q[0], Q[1], 19, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#000'; c.stroke(); c.beginPath(); c.arc(Q[0], Q[1], 15, 0, 7); c.fillStyle = '#0b3d91'; c.fill();
        c.fillStyle = '#fff'; c.font = 'bold 20px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Q', Q[0], Q[1] + 1);
        // the title, a scale bar, north and the source of the photo
        const box = (x, y, t, f) => { c.font = f; const tw = c.measureText(t).width; c.fillStyle = 'rgba(255,255,255,0.92)'; c.fillRect(x - 8, y - 4, tw + 16, parseInt(f.replace(/^\D*/, '')) + 10); c.fillStyle = '#000'; c.textAlign = 'left'; c.textBaseline = 'top'; c.fillText(t, x, y); };
        box(18, 16, 'Flows at ' + (s.name || 'the catchment') + ' – ' + (q.A / 1e4).toFixed(q.A < 1e5 ? 3 : 2) + ' ha, tc ' + (+q.tc).toFixed(1) + ' min', 'bold 22px Helvetica, Arial, sans-serif');
        box(18, 52, 'Catchment (dashed), site (black), flow path to the point (yellow), the point (Q)', '15px Helvetica, Arial, sans-serif');
        const mpp = (bb[2] - bb[0]) / W, want = W * 0.18 * mpp, e = Math.pow(10, Math.floor(Math.log10(want))), L = [1, 2, 5, 10].map(k => k * e).filter(v => v <= want).pop() || e, px = L / mpp, sx = 24, sy = H - 34;
        c.fillStyle = 'rgba(255,255,255,0.92)'; c.fillRect(sx - 10, sy - 26, px + 90, 46); c.fillStyle = '#000'; c.fillRect(sx, sy, px, 6); c.fillStyle = '#fff'; c.fillRect(sx + px / 2, sy + 1, px / 2 - 1, 4);
        c.fillStyle = '#000'; c.font = '14px Helvetica, Arial, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'bottom'; c.fillText('0', sx - 3, sy - 3); c.textAlign = 'center'; c.fillText(L + ' m', sx + px, sy - 3);
        c.save(); c.translate(W - 40, H - 46); c.fillStyle = 'rgba(255,255,255,0.92)'; c.beginPath(); c.arc(0, 0, 26, 0, 7); c.fill(); c.fillStyle = '#000'; c.beginPath(); c.moveTo(0, -20); c.lineTo(9, 12); c.lineTo(0, 6); c.lineTo(-9, 12); c.closePath(); c.fill();
        c.font = 'bold 13px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', 0, 19.5); c.restore();
        const src = aer ? 'Aerial: Queensland Government imagery (' + aer + ')' : 'No aerial photo could be had for this area';
        c.font = '12px Helvetica, Arial, sans-serif'; const tw = c.measureText(src).width; c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillRect(W - tw - 92, H - 22, tw + 12, 18); c.fillStyle = '#000'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(src, W - tw - 86, H - 13);
        const blob = await new Promise(res => cv.toBlob(res, 'image/png')); if (!blob) return null;
        return { png: new Uint8Array(await blob.arrayBuffer()), w: W, h: H, aer };
      }
      async function qptXls(s) {   // the workings as a spreadsheet: the inputs and the formulas (with their values), the flow path, and the IFD table used
        const q = s.qpt, f = state.ifd, m = state.model, o = window.__ratOpt ? window.__ratOpt() : {}, A = (v, d) => v == null || !isFinite(v) ? '' : +(+v).toFixed(d == null ? 4 : d), cell = (fm, v, st) => ({ f: fm, v: v == null || (typeof v === 'number' && !isFinite(v)) ? '' : v, s: st });
        const addr = (m && m.rec && m.rec.address) || ($('addr') && $('addr').value) || '', nm = s.name || 'Catchment', today = new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
        const i110 = f ? SP.ifdI(f, 60, 10) : null, c10 = i110 != null ? (o.c10p != null ? SP.c10Of(q.fi, i110, o.c10p) : SP.c10Of(q.fi, i110)) : null, up = +o.uplift || 0;
        const W = [[{ v: APPN + ' – peak flows at a point (Rational Method, QUDM 2017 / ARR 2019)', s: 't' }], [addr], ['Prepared ' + today + ' with ' + APPN + ' v1.0 (flows worked out ' + (q.at || '') + '). Check every value before use.'], [],
          [{ v: 'Inputs', s: 'b' }, '', 'Unit', 'Notes'],
          ['Catchment', nm], ['Point – easting', A(q.pour[0], 3), 'm', 'MGA'], ['Point – northing', A(q.pour[1], 3), 'm', 'MGA'],
          ['Area', A(q.A, 1), 'm²', 'the catchment drawn on the plan'], ['Area', cell('B9/10000', A(q.A / 1e4, 4), 'n4'), 'ha'],                                       // row 9, 10
          ['Fraction impervious', A(q.fi, 3), '', ''],                                                                                                              // 11
          ['Flow path length', A(q.L, 1), 'm', q.path ? 'the longest flow path to the point, traced along the flow lines from the contours (sheet Flow path)' : 'furthest point of the catchment in a straight line'],   // 12
          ['Level at the top of the flow path', A(q.zTop, 3), 'm AHD'], ['Level at the point', A(q.z0, 3), 'm AHD'],                                                // 13, 14
          ['Grade of the flow path', cell('IF(AND(B12>1,ISNUMBER(B13),ISNUMBER(B14)),MAX(0.0005,(B13-B14)/B12),0.01)', A(q.S, 5), 'p'), 'm/m', 'fall ÷ length (0.05% at least)'],   // 15
          ['tc by Bransby–Williams', cell('MAX(5,MIN(360,58*(B12/1000)/(((B9/1000000)^0.1)*((B15*1000)^0.2))))', A(q.tcBW, 2), 'n2'), 'min', 'QUDM eq. 4.6: tc = 58 L / (A^0.1 S^0.2), L km, A km², S m/km; 5 min at least'],   // 16
          ['tc typed in', q.tcSet ? A(q.tcSet, 2) : '', 'min', 'leave empty to use Bransby–Williams'],                                                              // 17
          ['tc used', cell('IF(N(B17)>0,B17,B16)', A(q.tc, 2), 'n2'), 'min'],                                                                                        // 18
          ['¹I₁₀ (1 hour, 10% AEP)', A(i110, 2), 'mm/h', 'from the IFD table'],                                                                                      // 19
          ['C10', A(c10, 3), '', 'QUDM Tables 4.5.3 / 4.5.4 at this fraction impervious and ¹I₁₀' + (o.c10p != null ? ' (C10 at fi = 0 typed in: ' + o.c10p + ')' : '')],   // 20
          ['Climate change uplift on rainfall', up, '%'], ['Rainfall', q.ifd || (f ? f.label || f.src : 'IFD table')], [],                                          // 21, 22, 23
          [{ v: 'Peak flows', s: 'b' }],                                                                                                                                    // 24
          ['AEP', 'I at tc (mm/h)', 'I with uplift (mm/h)', 'Frequency factor Fy', 'Cy = min(1, Fy·C10)', 'Q = Cy·I·A/360 (m³/s)', 'Q (L/s)']];                      // 25
        const r0 = W.length + 1;
        (q.rows || []).forEach((w, i) => { const r = r0 + i, I0 = up ? +w[1] / (1 + up / 100) : +w[1], fy = SP.fyOf(w[0]);
          W.push([qptAep(w[0]), A(I0, 2), cell('B' + r + '*(1+$B$21/100)', A(w[1], 2), 'n2'), A(fy, 2), cell('MIN(1,D' + r + '*$B$20)', A(w[2], 3), 'n3'), cell('E' + r + '*C' + r + '*$B$10/360', A(w[3], 4), 'n4'), cell('F' + r + '*1000', A(w[3] * 1000, 1), 'n2')]); });
        W.push([], ['I at tc is read from the IFD table at the tc used (log–log between durations, log between AEPs); if you change the tc here, read I again from the IFD sheet.'],
          ['Rational Method (QUDM 2017 section 4.3): approximate – the catchment is from contours and the time of concentration from a formula for rural catchments.']);
        const P = [['Vertex', 'Easting (m)', 'Northing (m)', 'Chainage (m)']]; (q.path || []).forEach((p, i) => P.push([i + 1, A(p[0], 2), A(p[1], 2), i ? cell('D' + (i + 1) + '+SQRT((B' + (i + 2) + '-B' + (i + 1) + ')^2+(C' + (i + 2) + '-C' + (i + 1) + ')^2)', null, 'n2') : 0]));
        if (!q.path) P.push(['No flow path was traced for these flows: the straight-line distance to the furthest point of the catchment was used.']);
        const IF = f && f.durs ? [[{ v: 'Design rainfall intensities (mm/h)', s: 't' }], [(f.src || '') + (f.label ? ' – ' + f.label : '') + (f.lat != null ? '  (' + f.lat + ', ' + f.lon + ')' : '')], [], ['Duration (min)', ...f.aeps.map(a => +(+a).toFixed(2) + '% AEP')], ...f.durs.map((d, i) => [d, ...f.I[i].map(v => A(v, 2))])] : [['No IFD table is loaded now.']];
        const B = [['Catchment boundary', nm], ['Vertex', 'Easting (m)', 'Northing (m)'], ...s.pts.map((p, i) => [i + 1, A(p[0], 2), A(p[1], 2)])];
        // the map of the catchment on the aerial
        setStatus('Making the map of ' + nm + ' on the aerial for the spreadsheet…', '');
        let map = null; try { map = await qptMap(s); } catch (e) { console.error(e); map = null; }
        const flowsDraw = map ? [{ png: map.png, at: [8, 1], w: 760, h: Math.round(760 * map.h / map.w), descr: 'Catchment ' + nm + ' on the aerial' }] : [];
        const sheets = [{ name: 'Flows', rows: W, head: 24, widths: [34, 16, 16, 14, 16, 18, 10], draw: flowsDraw },           ...(map ? [{ name: 'Map', rows: [[{ v: 'Catchment ' + nm + ' – on the aerial', s: 't' }], [map.aer ? 'Aerial: Queensland Government imagery (' + map.aer + '). The catchment is from contours: check it on site.' : 'No aerial photo could be had for this area.']], draw: [{ png: map.png, at: [0, 3], w: 1100, h: Math.round(1100 * map.h / map.w), descr: 'Catchment ' + nm + ' on the aerial' }] }] : []), { name: 'Flow path', rows: P, head: 0, freeze: 1, widths: [9, 14, 14, 13] }, { name: 'IFD', rows: IF, head: f && f.durs ? 3 : null, widths: [16, ...(f && f.aeps ? f.aeps.map(() => 13) : [])] }, { name: 'Catchment', rows: B, head: 1, widths: [20, 14, 14] }];
        const blob = new Blob([zipStore(SP.xlsxFiles(sheets))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const fn = APPN + ' peak flows at ' + String(nm).replace(/[\\/:*?"<>|]+/g, ' ').trim() + (addr ? ' – ' + addr.replace(/[\\/:*?"<>|]+/g, ' ').trim() : '') + '.xlsx';
        download(blob, fn); setStatus('The workings of the flows at ' + nm + ' saved: ' + fn + (map ? '' : ' (no map: the aerial could not be had)') + '.', 'ok');
      }
      function qptMenu(s, x, y) {
        const q = s.qpt, nm = s.name || 'the catchment', set = (fn2) => { undoPush(); fn2(q); renderSoon(); };
        window.__cmShow(x, y, [{ head: 'Peak flows at ' + nm + ' – ' + (q.rows || []).length + ' storms, tc ' + (+q.tc).toFixed(1) + ' min' },
          { label: 'Show the workings…', fn: () => window.__ask('Flows at ' + nm, qptWork(s), [{ label: 'Export the workings (Excel)…', value: 'x' }, { label: 'Close', value: 'ok', primary: true }]).then(r => { if (r && r.value === 'x') qptXls(s); }) },
          { label: 'Export the workings (Excel)…', fn: () => qptXls(s) }, '-',
          { label: 'Override the time of concentration…', fn: () => qptTc(s.id) },
          { label: 'Back to Bransby–Williams' + (q.tcBW != null ? ' (' + (+q.tcBW).toFixed(1) + ' min)' : ''), off: !q.tcSet, fn: () => qptTc(s.id, true) },
          { label: 'Work the flows out again (the rainfall and settings now)', fn: () => qptTc(s.id, 'again') }, '-',
          { label: q.hc ? 'Show the callout' : 'Hide the callout', fn: () => set(z => { if (z.hc) delete z.hc; else z.hc = 1; }) },
          { label: 'Move the callout round the point', off: !!q.hc, fn: () => set(z => { z.cq = ((+z.cq || 0) + 1) % 4; }) },
          { label: 'Zoom to the catchment', fn: () => window.__zoomShapes && window.__zoomShapes([s]) }, '-',
          { label: 'Remove these flows (keep the catchment)', fn: () => set(() => { delete s.qpt; }) }]);
      }
      // ---- model space: the flows icon and callout over the plan, at screen size (they keep their size as the view zooms), following their point
      const qLay = document.createElement('div'); qLay.id = 'qptLay';
      const qEsc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      const qBuild = (s, el) => { const q = s.qpt, nm = s.name || 'the catchment', D = ['ne', 'se', 'sw', 'nw'][(+q.cq || 0) % 4];
        el.className = 'qptH q' + D + (q.hc ? ' qhc' : ''); el.dataset.id = s.id;
        el.innerHTML = '<div class="qptIcon" title="' + qEsc('Peak flows (Rational Method) from ' + nm + '. Right-click for more.') + '">Q</div><svg class="qptLead" viewBox="0 0 40 40"><path d="M0 40L40 0"/></svg>'
          + '<div class="qptCall"><div class="qh"><b>PEAK FLOWS FROM ' + qEsc(String(nm).toUpperCase()) + '</b><small>' + (q.A / 1e4).toFixed(q.A < 1e5 ? 3 : 2) + ' ha · FI ' + (+q.fi).toFixed(2) + ' · tc ' + (+q.tc).toFixed(1) + ' min' + (q.tcSet ? ' (SET)' : '') + '</small></div>'
          + '<table>' + (q.rows || []).map(w => '<tr><td>' + qEsc(qptAep(w[0])) + '</td><td>' + qEsc(qptQ(w[3])) + '</td></tr>').join('') + '</table><a class="qx" href="#" role="button">Export the data to Excel ›</a></div>';
        el.querySelector('.qx').onclick = ev => { ev.preventDefault(); ev.stopPropagation(); qptXls(s); };
        // the callout drags anywhere (kept with the catchment: q.co, its top left from the icon in screen pixels); a leader then runs from the icon to its nearest side
        const call = el.querySelector('.qptCall'), lead2 = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); lead2.setAttribute('class', 'qptLead2'); lead2.innerHTML = '<path/>'; el.appendChild(lead2);
        const place = () => { const co = q.co; el.classList.toggle('qco', !!co); if (!co) return; call.style.left = co[0] + 'px'; call.style.top = co[1] + 'px'; call.style.right = call.style.bottom = 'auto';
          const w = call.offsetWidth, h = call.offsetHeight, tx = Math.max(co[0], Math.min(co[0] + w, 0)), ty = Math.max(co[1], Math.min(co[1] + h, 0)), L = Math.hypot(tx, ty);
          lead2.querySelector('path').setAttribute('d', L > 14 ? 'M' + (tx / L * 13).toFixed(1) + ' ' + (ty / L * 13).toFixed(1) + 'L' + tx.toFixed(1) + ' ' + ty.toFixed(1) : ''); };
        el.__place = place; place();
        call.addEventListener('pointerdown', ev => { if (ev.button !== 0 || ev.target.closest('.qx')) return; ev.preventDefault(); ev.stopPropagation();
          const r0 = call.getBoundingClientRect(), hr = el.getBoundingClientRect(), st = { x: ev.clientX, y: ev.clientY, l: r0.left - hr.left, t: r0.top - hr.top }; call.setPointerCapture(ev.pointerId); call.classList.add('drag');
          const mv = e2 => { q.co = [Math.round(st.l + e2.clientX - st.x), Math.round(st.t + e2.clientY - st.y)]; place(); };
          const up = () => { call.removeEventListener('pointermove', mv); call.removeEventListener('pointerup', up); call.removeEventListener('pointercancel', up); call.classList.remove('drag'); };
          call.addEventListener('pointermove', mv); call.addEventListener('pointerup', up); call.addEventListener('pointercancel', up); });
        call.addEventListener('dblclick', ev => { ev.stopPropagation(); if (q.co) { delete q.co; call.style.cssText = ''; place(); } });   // (double-click: back to its place beside the icon)
        el.oncontextmenu = ev => { ev.preventDefault(); ev.stopPropagation(); if (window.__cmShow) qptMenu(s, ev.clientX, ev.clientY); };
        for (const ev2 of ['pointerdown', 'dblclick']) el.addEventListener(ev2, ev => ev.stopPropagation()); };
      const qLoop = () => {
        requestAnimationFrame(qLoop); const svg = state.ms && !state.sheet ? plan.querySelector('svg') : null, A = svg ? svg.querySelectorAll('.qptA') : [];
        if (!A.length) { if (!qLay.hidden) { qLay.hidden = true; qLay.textContent = ''; } return; }
        if (!qLay.isConnected) { const h = document.getElementById('wsCanvas') || plan.parentNode; if (!h) return; h.appendChild(qLay); }
        qLay.hidden = false; const hr = qLay.parentNode.getBoundingClientRect(), seen = new Set();
        for (const a of A) { const id = a.getAttribute('data-id'), s = qptOf(id); if (!s) continue; seen.add(id); const q = s.qpt, sig = JSON.stringify([s.name, q.A, q.fi, q.tc, q.tcSet, q.rows, q.hc || 0, q.cq || 0]);
          let el = qLay.querySelector('.qptH[data-id="' + id + '"]'); if (!el) { el = document.createElement('div'); qLay.appendChild(el); } if (el.__sig !== sig) { el.__sig = sig; qBuild(s, el); }
          const r = a.getBoundingClientRect(), x = r.left + r.width / 2 - hr.left, y = r.top + r.height / 2 - hr.top; el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; }
        for (const el of [...qLay.children]) if (!seen.has(el.dataset.id)) el.remove();
      };
      requestAnimationFrame(qLoop);
      window.__qptXls = id => { const s = qptOf(id); if (s) qptXls(s); };
      plan.addEventListener('pointerdown', e => { const t = e.target.closest && e.target.closest('.qptXl'); if (!t || state.tool || e.button) return; e.preventDefault(); e.stopImmediatePropagation(); window.__qptXls(t.dataset.id); }, true);
      window.__qptMenu = (id, x, y) => { const s = qptOf(id); if (s && window.__cmShow) qptMenu(s, x, y); };
      // right-click on the icon or its callout (found by where they are on the screen, as a selected catchment's highlight can lie over them); not while drawing
      const qptHit = (x, y) => { for (const g of [...plan.querySelectorAll('.qptIc')].reverse()) { const c = g.querySelector('circle'), b = g.querySelector('rect');
        const in_ = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2; };
        if (in_(c) || in_(b)) return g.dataset.id; } return null; };
      plan.addEventListener('contextmenu', e => { if (!window.__cmShow || (state.tool && !/^(qpt|catpt|catline)$/.test(state.tool)) || (state.tool && draft)) return; const id = qptHit(e.clientX, e.clientY), s = id != null ? qptOf(id) : null; if (!s) return;
        e.preventDefault(); e.stopImmediatePropagation(); qptMenu(s, e.clientX, e.clientY); }, true);
      window.__qptList = () => state.shapes.filter(x => x.qpt && x.pts && x.pts.length >= 3).map(x => ({ id: x.id, name: x.name || 'Catchment', q: x.qpt }));
      const catchmentAt = g => catchmentFor({ pt: g });
      // a catchment for each of a set of pits (the inlet pits of a network), with no overlaps: each takes the ground whose water reaches it first
      window.__catchForPits = async pits => {
        const m = state.model; if (!m || catBusy || !pits.length) return null; catBusy = true; showLoading('Working out the catchments of the inlet pits…'); await new Promise(r => setTimeout(r, 30));
        try {
          const SL = window.__surfOpts ? window.__surfOpts() : null, sv = SL && !(SL.length === 1 && SL[0].kind === 'gis') ? SL : null;
          let a0 = 1e300, b0 = 1e300, a1 = -1e300, b1 = -1e300; for (const p of pits) { a0 = Math.min(a0, p.x); b0 = Math.min(b0, p.y); a1 = Math.max(a1, p.x); b1 = Math.max(b1, p.y); }
          const cx = (a0 + a1) / 2, cy = (b0 + b1) / 2, half = Math.max(a1 - a0, b1 - b0) / 2; let R = half + 220, res = null, good = null;
          for (let tries = 0; tries < 4; tries++) {
            const bb = [cx - R, cy - R, cx + R, cy + R], src = await contoursIn(bb); let feats = src.feats;
            if (!src.wide && good) { res = good; break; }   // (a wider fetch that failed: keep the wider result already worked out, not the plan's own contours)
            if (sv) { const mg = SP.mergeSurfaces(m, sv, { feats, interval: src.iv }, bb); if (mg && mg.feats) feats = mg.feats; }
            let bx = bb.slice(); if (!src.wide) { let a = 1e300, b = 1e300, c = -1e300, d = -1e300; for (const f of feats) for (const pth of f.geometry.paths || []) for (const q of pth) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } bx = [Math.max(bx[0], a), Math.max(bx[1], b), Math.min(bx[2], c), Math.min(bx[3], d)]; }
            await new Promise(r => setTimeout(r, 10));
            const fl = SP.catchFlow(feats, bx, {}); if (fl.err) return { err: fl.err };
            res = SP.catchToMany(fl, pits.map(p => [p.x, p.y]), { minArea: 8 });
            if (!res.some(r => r.edge) || !src.wide) break; good = res; R = half + (R - half) * 2.3;
          }
          return { res, desc: window.__surfDesc ? window.__surfDesc() : 'the GIS contours' };
        } catch (e) { return { err: e.message || String(e) }; } finally { catBusy = false; hideLoading(); }
      };
      $('dCatClr').onclick = () => { const n = state.shapes.filter(isCatch).length; if (!n) return; undoPush(); state.shapes = state.shapes.filter(x => !isCatch(x)); state.sel = null; renderSoon('Clearing the catchments…'); setStatus('Cleared ' + n + ' catchment' + (n > 1 ? 's' : '') + '. Ctrl + Z brings them back.', 'ok'); };
      window.__extCatch = () => { const rs = state.model ? siteRings() : []; return rs.length ? catchmentFor({ area: rs }) : Promise.resolve(); };
      window.__extCatchQuiet = () => { const rs = state.model ? siteRings() : []; return rs.length ? catchmentFor({ area: rs }, true) : Promise.resolve(null); };   // (the site report: no questions, no zooming)
      // cut catchments along a line (a road or kerb that takes the flow away): each one the line runs right across becomes separate pieces; the largest keeps
      // the name, the others are new catchments (or blue areas) that can be renamed, given their own fraction impervious, or deleted
      const isCatch = x => x.cat || (x.type === 'polygon' && x.from && (x.from.catpt || x.from.catline || x.from.catext || x.from.slice));
      // overlapping catchments share one boundary down the middle of the overlap (only = the catchments to check against all the others; none = every pair)
      function commonBounds(only) {
        const L = state.shapes.filter(x => isCatch(x) && x.pts && x.pts.length >= 3 && !(x.fr && x.fr.some(v => v))), bb = x => { let a = 1e18, b = 1e18, c = -1e18, d = -1e18; for (const p of x.pts) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); } return [a, b, c, d]; };
        let n = 0; const pairs = new Set();
        for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
          const A = L[i], B = L[j]; if (only && !only.includes(A) && !only.includes(B)) continue;
          const a = bb(A), b = bb(B); if (a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1]) continue;
          const r = SP.commonEdge(A.pts, B.pts); if (!r.n) continue; A.pts = r.a; B.pts = r.b; A.touched = B.touched = true; n += r.n; pairs.add(A.name || A.id); pairs.add(B.name || B.id);
        }
        return { n, names: [...pairs] };
      }
      $('dCatCommon').onclick = () => { if (!state.shapes.some(isCatch)) return; const snap0 = snap(), r = commonBounds(null); if (!r.n) { setStatus('No catchments overlap, so there is nothing to change.', 'ok'); return; } undoPushRaw(snap0); renderSoon('Joining the catchment boundaries…'); setStatus('Overlaps resolved: ' + r.n + ' overlap' + (r.n > 1 ? 's' : '') + ' between ' + r.names.join(', ') + ' now share a boundary down the middle. Ctrl + Z puts them back.', 'ok'); };
      function sliceCatch(line) {
        const sel = state.sel != null && shape(state.sel), targets = sel && isCatch(sel) ? [sel] : state.shapes.filter(isCatch);
        const ringA = R => { let a = 0; for (let i = 0, j = R.length - 1; i < R.length; j = i++) a += (R[j][0] + R[i][0]) * (R[j][1] - R[i][1]); return Math.abs(a) / 2; };
        const plan = [];
        for (const s of targets) { if (!s.pts || s.pts.length < 3 || (s.fr && s.fr.some(v => v))) continue; const parts = SP.slicePoly(s.pts, line).filter(r => r.length >= 3 && ringA(r) >= 1); if (parts.length > 1) plan.push([s, parts.sort((a, b) => ringA(b) - ringA(a))]); }
        if (!plan.length) { setStatus('The line does not run right across ' + (sel && isCatch(sel) ? 'the selected catchment' : 'any catchment') + ': draw it from outside, across, and out the other side.', 'warn'); return; }
        undoPush(); const made = [];
        for (const [s, parts] of plan) {
          s.pts = parts[0]; delete s.lo; delete s.rot; s.touched = true;
          for (const r of parts.slice(1)) { const c = JSON.parse(JSON.stringify(s)); c.id = state.shapeSeq++; c.pts = r; delete c.lo; delete c.auto; c.from = { slice: true }; if (c.cat) c.name = catName(SP.CAT_KIND[SP.catKind(s)].pre); state.shapes.push(c); made.push(c); }
        }
        state.sel = null; renderSoon('Cutting the catchment' + (plan.length > 1 ? 's' : '') + '…');
        setStatus('Cut ' + plan.length + ' catchment' + (plan.length > 1 ? 's' : '') + ' along the line' + (made.some(x => x.cat) ? ': new catchment' + (made.length > 1 ? 's ' : ' ') + made.map(x => x.name).join(', ') : ' into ' + (made.length + plan.length) + ' pieces') + '. Select a piece that no longer drains this way and press Delete, or rename it and set its fraction impervious in Properties.', 'ok');
      }
      $('dCatExt').onclick = () => { if (!state.model) return; const rs = siteRings(); if (!rs.length) { setStatus('There is no site boundary to work the external catchments out for.', 'warn'); return; } if (state.tool) setTool(null); catchmentFor({ area: rs }); };
      function hint() {
        const t = state.tool, el = $('drawHint'); if (!t) { el.textContent = ''; return; }
        if (isEdit()) {
          el.textContent = (t === 'editimp' ? 'Click a pavement area to select it. ' : t === 'editcat' ? 'Click a catchment to select it. ' : t === 'editstruct' ? 'Click a roof area to select it. ' : t === 'edithose' ? 'Click a hose lay to select it. ' : 'Click a drawing to select it. ') + 'Then drag it to move it, or drag a round handle to move a corner. Ctrl + drag copies it; hold Shift to keep the move horizontal or vertical. Double-click a corner to remove it, or a line to add one. Delete removes it' + (t === 'edithose' ? ' (a hose lay goes back to the worked-out route)' : '') + '; Esc to finish.';
          $('dDone').hidden = true; $('dUndo').disabled = !state.shapes.length; return;
        }
        const n = draft ? draft.pts.length : 0; let msg;
        if (t === 'qpt') msg = 'Flows at a point: click where the water goes (a culvert, a low corner, a creek, the site boundary). The catchment that drains there is worked out from the contours, you are asked how much of it is hard surface, and its peak flows for each storm come up (Rational Method).';
        if (t === 'catpt') msg = 'Click the point the water drains to (a pit, a low corner, a culvert, a creek): the area that drains to it is worked out from the contours' + ' (' + (window.__surfDesc ? window.__surfDesc() : 'the GIS contours') + '). Esc to finish.';
        else if (t === 'catline') msg = (n ? 'Click the next point; double-click, Enter or right-click to finish the line' : 'Click the first point of the line the water drains to (a boundary, a kerb, a swale, a fence line)') + ': the area that drains to the line is worked out from the contours' + ' (' + (window.__surfDesc ? window.__surfDesc() : 'the GIS contours') + '). Esc to cancel.';
        else if (t === 'catcut') msg = (n ? 'Click the next point; double-click, Enter or right-click to cut' : 'Draw a line right across the catchment (along a road, kerb or drain that cuts off the flow); click its first point') + ': each catchment it crosses is split into separate catchments, and you can delete the piece that no longer drains this way.' + (state.sel && shape(state.sel) && (shape(state.sel).cat || shape(state.sel).type === 'polygon') ? ' Only the selected one is cut.' : '') + ' Esc to cancel.';
        else if (t === 'svcl') { const T = SP.SVC_LINE_T.find(o2 => o2.k === state.usvcLine) || SP.SVC_LINE_T[0]; msg = (state.svcNew ? 'New (proposed) service line – ' : 'Existing service line – ') + T.label + ': click along it (it snaps to overlay linework, e.g. a survey or DBYD drawing), double-click or Enter to finish. Right-click the plan to change the kind; Esc leaves the tool.'; }
        else if (t === 'svcp') { const T = SP.SVC_PT_T.find(o2 => o2.k === state.usvcPt) || SP.SVC_PT_T[0]; msg = (state.svcNew ? 'New (proposed) fitting – ' : 'Existing fitting / node – ') + T.label + ': click each one. Right-click the plan to change the kind; Esc leaves the tool.'; }
        else if (t === 'pad') msg = 'Earthworks pad: click each corner of the pad, then right-click (or double-click, or press Enter) to finish. It starts flat at the existing level in its middle. Right-click a corner to set its level, or the pad to raise or lower it or set its batter slope (1 in 2 to start with). Its batters run to the existing ground; a retaining wall along an edge stops the batter there.';
        else if (t === 'fl') msg = 'Feature line on ' + surfCur().name + ': click along the line, then right-click (or double-click, or press Enter) to finish. The design surface is triangulated through it (a break line); each vertex starts at the level under it.';
        else if (t === 'dpave') msg = 'Design pavement: click each corner, then right-click (or double-click, or press Enter) to finish. It is ' + Math.round(paveDef() * 1000) + ' mm deep (change it in the Earthworks panel or right-click it); the earthworks surface is taken down to its underside.';
        else if (t === 'sbnd') msg = 'Boundary for ' + surfName(state.sbndFor) + ': click each corner of the boundary, then right-click (or double-click, or press Enter) to finish. The surface is kept inside it only.';
        else if (t === 'vz') msg = 'Vertex level: every vertex of the feature lines and pads shows its level. Click one to type its level. Esc leaves the tool.';
        else if (t === 'offs') msg = !state.lt || !state.lt.a ? 'Offset: click the line (a feature line, pad, polyline, line or wall) to offset.' : 'Offset: now click on the side to offset it to. Then type the distance and any vertical step.';
        else if (t === 'join') msg = !state.lt || !state.lt.a ? 'Join: click the first line.' : 'Join: now click the line to join to it. They are joined between their nearest ends.';
        else if (t === 'brk') msg = 'Break: click on a line where it should be broken. An open line becomes two; a closed line opens there.';
        else if (t === 'plb') msg = 'Proposed lot boundary: click along the new boundary, right across the site (snap helps on the site boundary), then right-click (or double-click, or press Enter) to finish. The site is cut into proposed lots along it.';
        else if (t === 'rwall') msg = 'Retaining wall: click along the wall – usually along a pad edge – then right-click (or double-click, or press Enter) to finish. Its height (the pad level less the existing ground) is labelled along it; drag a label to move it, right-click it to delete it, or right-click the wall to add one.';
        else if (t === 'xsec') msg = 'Cross section: click each point of the section line (it can bend), then right-click (or double-click, or press Enter) to finish it. The next click starts another section line; Esc stops. Sections go on section sheets, up to four to a sheet (listed under Sheets); each line stays on the layout, where you can drag its vertices or move it.';
        else if (t === 'pitpipe') msg = 'Click the outlet first (a headwall), then each pit upstream in turn (600 × 900 grated field inlets): each is joined to the pit before by a pipe draining towards the outlet. Start on an existing pit to branch into it; click an existing pit while drawing to bring its line in. Double-click, Enter or right-click finishes a run; Esc leaves the tool.';
        else if (t === 'textbox') msg = 'Click on the plan where the text box should go. Esc to cancel.';
        else if (t === 'callout') msg = draft ? 'Now click where the text box should go. Esc to cancel.' : 'Click on the plan where the callout arrowhead should point. Esc to cancel.';
        else if (t === 'measure') {
          msg = n ? 'Click the next point; double-click or press Finish to end this measurement. Shift keeps it straight.' : 'Click the point to measure from. It snaps to corners and edges (hold Alt to turn that off). Esc leaves the tool.';
          if (draft && cur) { const G = draft.pts.concat([toGround(cur)]); let tot = 0; for (let i = 1; i < G.length; i++) tot += gd(G[i - 1], G[i]); msg += '  Last ' + fmtD(gd(G[G.length - 2], G[G.length - 1])) + (G.length > 2 ? ', total ' + fmtD(tot) : ''); }
          el.textContent = msg; $('dDone').hidden = false; $('dDone').disabled = !(draft && draft.pts.length >= 2); $('dUndo').disabled = !draft && !meas.length; return;
        }
        else if (t === 'detail' || t === 'detailp') {
          const part = t === 'detailp';
          msg = n ? 'Click the opposite corner of the detail area.' : part ? 'Detail plan (part sheet): click one corner, then the opposite corner. Any shape: the detail sheet shows exactly this area in a viewport of the same shape, at the largest standard scale that fits.' : 'Detail plan (full sheet): click one corner, then the opposite corner. The rectangle keeps the shape of the sheet; it goes on its own sheet at the nearest standard scale.';
          if (n && cur && ok()) { const tf = tfNow(), a = tf(draft.pts[0][0], draft.pts[0][1]), D = state.model.plan.D, w = Math.abs(cur[0] - a[0]) * D / 1000, h = Math.abs(cur[1] - a[1]) * D / 1000; if (w > 0.5 && h > 0.5) msg += '  ' + fmt(w) + ' × ' + fmt(h) + ' m → 1:' + (part ? SP.detailFromRectPart : SP.detailFromRect)([0, 0], w, h, 0, state.planType, state.frame, state.sideTable).D; }
          el.textContent = msg; $('dDone').hidden = true; $('dUndo').disabled = !draft; return;
        }
        else if (t === 'line') msg = n ? 'Click the end of the line. Shift keeps it horizontal or vertical.' : 'Click the start of the line.';
        else if (t === 'arrow') msg = n ? 'Click where the arrow points. Shift keeps it horizontal or vertical.' : 'Click the tail of the arrow.';
        else if (t === 'dim') msg = n === 2 ? 'Click where the dimension line and its figure go: pull it away from the object (or click on the line to keep it there).' : n ? 'Click the second point. Shift keeps it horizontal or vertical.' : 'Click the first point to dimension.';
        else if (t === 'rect') msg = n ? 'Click the opposite corner. Hold Shift for a square.' : 'Click one corner of the rectangle.';
        else if (t === 'arc') msg = n === 2 ? 'Click a point the arc passes through.' : n ? 'Click the end of the arc.' : 'Click the start of the arc.';
        else if (t === 'circle') msg = n ? 'Click a point on the circle.' : 'Click the centre of the circle.';
        else msg = n ? 'Click the next point; double-click or press Finish to end the ' + (t === 'poly' ? 'polyline' : t === 'imp' ? 'pavement area' : t === 'cat' ? 'catchment' : t === 'struct' ? 'roof area' : 'polygon') + '.' : 'Click the first point of the ' + (t === 'poly' ? 'polyline' : t === 'imp' ? 'pavement area' : t === 'cat' ? 'catchment' : t === 'struct' ? 'roof area' : 'polygon') + '.';
        if (draft && draft.type !== 'callout' && cur && ok()) {
          if (t === 'rect') { const tf = tfNow(), a = tf(draft.pts[0][0], draft.pts[0][1]), D = state.model.plan.D; msg += '  ' + SP.fmtLen(Math.abs(cur[0] - a[0]) * D / 1000) + ' × ' + SP.fmtLen(Math.abs(cur[1] - a[1]) * D / 1000); }
          else if (!((t === 'arc' || t === 'dim') && n === 2)) { const g = toGround(cur), a = draft.pts[t === 'circle' ? 0 : n - 1], d = Math.hypot(g[0] - a[0], g[1] - a[1]); msg += '  ' + (t === 'circle' ? 'Radius ' : 'Length ') + SP.fmtLen(d); }
        }
        if (snapOn && t !== 'textbox') msg += '  Snap on (Alt: free point).';
        if ((MARK_T[t] || t === 'callout' || t === 'textbox') && state.mlayers.length > 1) msg += '  Layer: ' + mlName2(state.curLayer) + '.';
        el.textContent = msg; $('dDone').hidden = !(t === 'poly' || t === 'fl' || t === 'dpave' || t === 'sbnd' || t === 'catline' || t === 'catcut' || t === 'polygon' || t === 'imp' || t === 'cat' || t === 'struct'); $('dDone').disabled = !(draft && draft.pts.length >= (t === 'polygon' || t === 'imp' || t === 'cat' || t === 'struct' ? 3 : 2)); $('dUndo').disabled = !draft && !state.shapes.length;
      }
      function refresh() {   // the overlay on the plan: what is being drawn, and the handles of the selected drawing (never exported)
        const svg = svgEl(); if (!svg) return; const old = svg.querySelector('#drawov'); if (old) old.remove(); if (state.sheet > 0) return;
        if (state.sel != null) { const h = svg.querySelector('.shph[data-sid="' + state.sel + '"]'); if (h && !h.classList.contains('selh')) h.classList.add('selh'); } if ($('dMeasClr')) $('dMeasClr').disabled = !meas.length; if (!state.model) return;
        ltOverlay(svg); bsOverlay(svg); const sh = ok() ? state.sel && shape(state.sel) : null; if (!draft && !sh && !meas.length && !snapHit && !filPick) return;
        const tf = tfNow(), D = state.model.plan.D, vb = svg.viewBox.baseVal, k = (svg.getBoundingClientRect().width / vb.width) || 1, hr = 3.8 / k, lw = 1 / k;
        const g = document.createElementNS(NS, 'g'); g.id = 'drawov';
        const add = (tag, a) => { const el = document.createElementNS(NS, tag); for (const n in a) el.setAttribute(n, a[n]); g.appendChild(el); return el; };
        const drawM = (pts, live) => {   // a measurement: the line, a label for each leg and the total
          const Pp = pts.map(p => tf(p[0], p[1])), G = live && cur ? pts.concat([toGround(cur)]) : pts, Q = live && cur ? Pp.concat([cur]) : Pp, fs = Math.max(3.4 * (state.ts || 1), 11 / k), halo = { 'paint-order': 'stroke', stroke: '#fff', 'stroke-width': fs * 0.28, 'stroke-linejoin': 'round' };
          if (Q.length > 1) add('path', { d: 'M' + Q.map(q => q[0].toFixed(2) + ' ' + q[1].toFixed(2)).join('L'), fill: 'none', stroke: MCOL, 'stroke-width': lw * 1.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': live ? (4 / k) + ' ' + (2.5 / k) : 'none' });
          for (const q of Q) add('circle', { cx: q[0], cy: q[1], r: hr * 0.5, fill: '#fff', stroke: MCOL, 'stroke-width': lw * 1.4 });
          let tot = 0;
          for (let i = 1; i < G.length; i++) {
            const d = gd(G[i - 1], G[i]); tot += d; const a = Q[i - 1], b = Q[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue;
            if (G.length > 2 && L < fs * 2.6) continue;   // a short leg of several: left to the total
            let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; if (ang > 90 || ang < -90) ang += ang > 0 ? -180 : 180;
            const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, off = fs * 0.75, sg = ang !== Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI ? -1 : 1;
            const t = add('text', Object.assign({ transform: 'translate(' + (mx - nx * off * sg).toFixed(2) + ' ' + (my - ny * off * sg).toFixed(2) + ') rotate(' + ang.toFixed(2) + ')', 'text-anchor': 'middle', 'font-size': fs, 'font-weight': 700, 'font-family': 'Helvetica, Arial, sans-serif', fill: MCOL, 'pointer-events': 'none' }, halo)); t.textContent = fmtD(d);
          }
          if (G.length > 2) { const e = Q[Q.length - 1], t = add('text', Object.assign({ x: (e[0] + hr * 1.4).toFixed(2), y: (e[1] + fs * 1.3).toFixed(2), 'font-size': fs * 1.05, 'font-weight': 700, 'font-family': 'Helvetica, Arial, sans-serif', fill: '#000', 'pointer-events': 'none' }, halo)); t.textContent = 'Total ' + fmtD(tot); }
        };
        if (filPick && window.__filCorners) for (const c of window.__filCorners()) { const q = tf(c.p[0], c.p[1]), r = hr * 0.85, on = Array.isArray(c.s.fr) && +c.s.fr[c.i] > 0; add('rect', { class: 'fpk', x: q[0] - r, y: q[1] - r, width: 2 * r, height: 2 * r, fill: on ? '#ffd400' : '#fff', stroke: '#000', 'stroke-width': lw * 1.2, 'pointer-events': 'none' }); }   // F: the corners that can be rounded
        for (const m of meas) drawM(m, false);
        if (snapHit) { const sp = snapHit.p, r = hr * 1.3; if (snapHit.kind === 'v') add('rect', { x: sp[0] - r, y: sp[1] - r, width: 2 * r, height: 2 * r, fill: 'none', stroke: MCOL, 'stroke-width': lw * 2, 'pointer-events': 'none' }); else add('circle', { cx: sp[0], cy: sp[1], r: r * 0.75, fill: 'none', stroke: MCOL, 'stroke-width': lw * 2, 'pointer-events': 'none' }); }
        if (draft && draft.type === 'measure') drawM(draft.pts, true);
        else if (draft && draft.type === 'callout') {   // the arrowhead is down: a leader and a box follow the pointer
          const tp = tf(draft.pts[0][0], draft.pts[0][1]);
          if (cur) {   // the callout as it will look: the default style, its box where the pointer is and its leader to the arrowhead
            const u = Object.assign({ x: draft.pts[0][0], y: draft.pts[0][1], off: [cur[0] - tp[0], cur[1] - tp[1]] }, JSON.parse(JSON.stringify(state.noteDef || {})));
            const pv = document.createElementNS(NS, 'g'); pv.setAttribute('pointer-events', 'none'); pv.setAttribute('opacity', '0.85'); pv.innerHTML = SP.calloutPreview(state.model, tf, u, 'CALLOUT TEXT').replace(/ id="[^"]*"/g, ''); g.appendChild(pv);
            if (!pv.childNodes.length) add('line', { x1: tp[0], y1: tp[1], x2: cur[0], y2: cur[1], stroke: '#000', 'stroke-width': lw });
          } else add('circle', { cx: tp[0], cy: tp[1], r: hr, fill: '#000' });
        } else if (draft) {
          const col = draft.cat ? '#0b4fd0' : draft.struct ? '#666' : draft.imp ? '#1668e8' : (COL[$('dCol').value] || COL.red), w = draft.cat ? 1 : draft.struct ? 0.5 : draft.imp ? 0.4 : (+$('dW').value || 0.5), P = draft.pts.map(p => tf(p[0], p[1]));
          if (draft.type === 'rect' && cur) { const x0 = Math.min(P[0][0], cur[0]), y0 = Math.min(P[0][1], cur[1]); add('rect', { x: x0, y: y0, width: Math.abs(cur[0] - P[0][0]), height: Math.abs(cur[1] - P[0][1]), fill: 'none', stroke: col, 'stroke-width': w }); }
          else if (draft.type !== 'detail' && (draft.type === 'arrow' || draft.type === 'dim' || draft.type === 'arc')) {
            const fake = { type: draft.type, w, pts: draft.type === 'arc' ? (P.length === 2 && cur ? [draft.pts[0], toGround(cur), draft.pts[1]] : null) : !cur ? null : draft.type === 'dim' && P.length === 2 ? [draft.pts[0], draft.pts[1], toGround(cur)] : [draft.pts[0], toGround(cur)] };
            if (fake.pts) { add('path', { d: SP.markupGeom(fake, tf, D).d, fill: 'none', stroke: col, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }); if (draft.type === 'dim') { const dl = SP.dimLabel(fake, tf), t = add('text', { transform: 'translate(' + dl.x.toFixed(2) + ' ' + dl.y.toFixed(2) + ') rotate(' + dl.ang.toFixed(2) + ')', 'text-anchor': 'middle', 'font-size': dl.fs, 'font-family': 'Helvetica, Arial, sans-serif', fill: col, 'pointer-events': 'none' }); t.textContent = dl.text; } }
            else if (cur) add('path', { d: 'M' + P[P.length - 1][0].toFixed(2) + ' ' + P[P.length - 1][1].toFixed(2) + 'L' + cur[0].toFixed(2) + ' ' + cur[1].toFixed(2), fill: 'none', stroke: col, 'stroke-width': w, 'stroke-linecap': 'round' });
          }
          else if (draft.type === 'detail') { if (cur) { const x0 = Math.min(P[0][0], cur[0]), y0 = Math.min(P[0][1], cur[1]); add('rect', { x: x0, y: y0, width: Math.abs(cur[0] - P[0][0]), height: Math.abs(cur[1] - P[0][1]), fill: 'rgba(0,120,255,.06)', stroke: '#0a64d8', 'stroke-width': lw * 1.5, 'stroke-dasharray': (5 / k) + ' ' + (3 / k) }); } }
          else if (draft.type === 'circle') { if (cur) add('circle', { cx: P[0][0], cy: P[0][1], r: Math.hypot(cur[0] - P[0][0], cur[1] - P[0][1]), fill: 'none', stroke: col, 'stroke-width': w }); }
          else {
            const Q = cur ? P.concat([cur]) : P; if (Q.length > 1) add('path', { d: 'M' + Q.map(q => q[0].toFixed(2) + ' ' + q[1].toFixed(2)).join('L'), fill: 'none', stroke: col, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
            if (draft.type === 'polygon' && Q.length > 2) add('path', { d: 'M' + Q[Q.length - 1][0].toFixed(2) + ' ' + Q[Q.length - 1][1].toFixed(2) + 'L' + Q[0][0].toFixed(2) + ' ' + Q[0][1].toFixed(2), fill: 'none', stroke: col, 'stroke-width': w * 0.7, 'stroke-dasharray': (3 / k) + ' ' + (2 / k) });
          }
          for (const q of P) add('circle', { cx: q[0], cy: q[1], r: hr * 0.45, fill: '#fff', stroke: '#000', 'stroke-width': lw * 0.7 });
        } else if (sh) {
          const smooth = i => { if (!sh.fil || sh.pts.length < 3) return false; const n = sh.pts.length, cl = sh.type === 'polygon'; if (!cl && (i === 0 || i === n - 1)) return false; const a = sh.pts[(i - 1 + n) % n], b = sh.pts[i], c = sh.pts[(i + 1) % n], t1 = Math.atan2(b[1] - a[1], b[0] - a[0]), t2 = Math.atan2(c[1] - b[1], c[0] - b[0]); let d = Math.abs(t2 - t1); if (d > Math.PI) d = 2 * Math.PI - d; return d < 0.2; };   // the points along a rounded corner get no grip
          const frs = SP.hasFil(sh) ? sh.fr : null;
          if (frs) { const n = sh.pts.length, cl = sh.type === 'polygon' || sh.type === 'rect'; sh.pts.forEach((p, i) => { if (!(+frs[i] > 0) || (!cl && (i === 0 || i === n - 1))) return; const one = SP.filletPts(sh.pts, cl, frs.map((v, j) => j === i ? v : 0)).pts, q = tf(p[0], p[1]), k0 = one.length - n; const t1 = one[i], t2 = one[i + k0]; if (!t1 || !t2) return;
            for (const tt of [t1, t2]) { const qq = tf(tt[0], tt[1]); add('line', { x1: q[0], y1: q[1], x2: qq[0], y2: qq[1], stroke: '#000', 'stroke-width': lw * 0.8, 'stroke-dasharray': (3 * lw) + ' ' + (2 * lw), 'pointer-events': 'none' }); } }); }
          sh.pts.forEach((p, i) => { if (sh.hose && i === 0) return; if (smooth(i)) return; const q = tf(p[0], p[1]);
            if (frs && +frs[i] > 0) add('rect', { class: 'vh', 'data-i': i, x: q[0] - hr * 0.9, y: q[1] - hr * 0.9, width: hr * 1.8, height: hr * 1.8, fill: '#fff', 'fill-opacity': 0.85, stroke: '#000', 'stroke-width': lw, 'pointer-events': 'all' });   // the virtual corner of a fillet
            else add('circle', { class: 'vh', 'data-i': i, cx: q[0], cy: q[1], r: hr, fill: '#fff', 'fill-opacity': 0.85, stroke: '#000', 'stroke-width': lw, 'pointer-events': 'all' }); });
          if (!sh.hose && sh.pts.length >= 2) {   // the rotation handle: above the drawing (turning with it), on a dashed stalk from its centre
            const cg = SP.rotCentre(sh), c = tf(cg[0], cg[1]); let R = 0;
            if (sh.type === 'circle') { const e2 = tf(sh.pts[1][0], sh.pts[1][1]); R = Math.hypot(e2[0] - c[0], e2[1] - c[1]); }
            else for (const p of SP.effPts(sh)) { const q = tf(p[0], p[1]); R = Math.max(R, Math.hypot(q[0] - c[0], q[1] - c[1])); }
            const a = (+sh.rot || 0) * Math.PI / 180, ux = -Math.sin(a), uy = -Math.cos(a), rr = 7.5 / k, d = R + 24 / k, hx = c[0] + ux * d, hy = c[1] + uy * d, cs = 4 / k;
            let r0 = sh.type === 'circle' ? R : 0;   // the stalk starts where it leaves the outline (from the centre for a line)
            if (SP.isClosedT(sh.type) && sh.type !== 'circle') { const E = SP.effPts(sh).map(p => tf(p[0], p[1])); for (let i = 0; i < E.length; i++) { const A = E[i], B = E[(i + 1) % E.length], ex2 = B[0] - A[0], ey2 = B[1] - A[1], den = ux * ey2 - uy * ex2; if (Math.abs(den) < 1e-12) continue; const t1 = ((A[0] - c[0]) * ey2 - (A[1] - c[1]) * ex2) / den, t2 = ((A[0] - c[0]) * uy - (A[1] - c[1]) * ux) / den; if (t1 > 0 && t2 >= 0 && t2 <= 1) r0 = Math.max(r0, t1); } }
            add('line', { x1: c[0] + ux * r0, y1: c[1] + uy * r0, x2: hx - ux * rr, y2: hy - uy * rr, stroke: '#000', 'stroke-width': lw * 0.9, 'stroke-dasharray': (3 / k) + ' ' + (2 / k), 'pointer-events': 'none' });
            if (rd) add('path', { d: 'M' + (c[0] - cs) + ' ' + c[1] + 'L' + (c[0] + cs) + ' ' + c[1] + 'M' + c[0] + ' ' + (c[1] - cs) + 'L' + c[0] + ' ' + (c[1] + cs), stroke: '#000', 'stroke-width': lw * 1.2, 'pointer-events': 'none' });   // the centre it turns about
            const hg = document.createElementNS(NS, 'g'); hg.setAttribute('class', 'rh'); hg.setAttribute('transform', 'translate(' + hx.toFixed(3) + ' ' + hy.toFixed(3) + ')'); hg.setAttribute('pointer-events', 'all');
            const ri = rr * 0.56, A1 = -60 * Math.PI / 180, A2 = 200 * Math.PI / 180, sx = ri * Math.cos(A1), sy = ri * Math.sin(A1), ex = ri * Math.cos(A2), ey = ri * Math.sin(A2), tx = -Math.sin(A2), ty = Math.cos(A2), ah = rr * 0.42;
            for (const [tag, at] of [['circle', { r: rr, fill: '#fff', stroke: '#000', 'stroke-width': lw * 1.2 }],
              ['path', { d: 'M' + sx + ' ' + sy + 'A' + ri + ' ' + ri + ' 0 1 1 ' + ex + ' ' + ey, fill: 'none', stroke: '#000', 'stroke-width': lw * 1.3, 'stroke-linecap': 'round' }],
              ['path', { d: 'M' + (ex + tx * ah) + ' ' + (ey + ty * ah) + 'L' + (ex - ty * ah * 0.6) + ' ' + (ey + tx * ah * 0.6) + 'L' + (ex + ty * ah * 0.6) + ' ' + (ey - tx * ah * 0.6) + 'Z', fill: '#000' }]]) { const el = document.createElementNS(NS, tag); for (const n in at) el.setAttribute(n, at[n]); hg.appendChild(el); }
            const ttl = document.createElementNS(NS, 'title'); ttl.textContent = 'Drag to rotate about the centre (Shift: 15° steps)'; hg.appendChild(ttl); g.appendChild(hg);
            if (rd) { const fs = 12 / k, t = add('text', { x: (hx + rr + 4 / k).toFixed(2), y: (hy + fs * 0.35).toFixed(2), 'font-size': fs, 'font-weight': 700, 'font-family': 'Helvetica, Arial, sans-serif', fill: '#000', 'paint-order': 'stroke', stroke: '#fff', 'stroke-width': fs * 0.3, 'pointer-events': 'none' }); t.textContent = (Math.round((+sh.rot || 0) * 10) / 10) + '°'; }
          }
          if ($('dRot') && document.activeElement !== $('dRot')) $('dRot').value = String(Math.round((+sh.rot || 0) * 10) / 10);
        }
        svg.appendChild(g);
      }
      const later = () => { if (rq) return; rq = true; requestAnimationFrame(() => { rq = false; refresh(); hint(); }); };
      const closedType = () => { const s = state.sel && shape(state.sel); const t = s ? s.type : state.tool; return SP.isClosedT(t); };
      // drawing styles: each kind of drawing has its own default (state.styleDef), which only changes when you set it (with that tool picked, or Make style default);
      // selecting a drawing shows its own style, and changing it changes only that drawing
      const BASE_ST = { col: 'red', w: 0.5, fill: false, fa: 0.3, fc: '', area: false, lo: 1, aht: 'open', ahs: 1 }, MARK_T = { line: 1, arrow: 1, arc: 1, poly: 1, dim: 1, rect: 1, circle: 1, polygon: 1 };
      const defFor = t => Object.assign({}, BASE_ST, (state.styleDef || {})[t] || {});
      const styleOf = sh => ({ col: sh.col in COL ? sh.col : 'red', w: +sh.w || 0.5, fill: !!sh.fill, fa: +sh.fa || 0.3, fc: sh.fc && sh.fc in COL ? sh.fc : '', area: !!sh.area, lo: SP.lineOp(sh), aht: sh.aht || 'open', ahs: +sh.ahs || 1 });
      const readCtl = () => ({ col: $('dCol').value, w: +$('dW').value || 0.5, fill: $('dFill').checked, fa: (+$('dFa').value || 30) / 100, fc: $('dFc').value || '', area: $('dArea').checked, lo: (+$('dLo').value || 100) / 100, aht: $('dAht').value || 'open', ahs: +$('dAhs').value || 1 });
      const writeCtl = st => { $('dCol').value = st.col; { const wv = String(st.w); if (![...$('dW').options].some(o => o.value === wv)) { const op = document.createElement('option'); op.value = wv; op.textContent = wv + ' mm'; $('dW').appendChild(op); } $('dW').value = wv; }
        $('dFill').checked = !!st.fill; $('dArea').checked = !!st.area; $('dFa').value = String(Math.round(st.fa * 100)); $('dFc').value = st.fc || ''; $('dLo').value = String(Math.round((st.lo != null ? st.lo : 1) * 100)); $('dLoVal').textContent = $('dLo').value + '%';
        $('dAht').value = st.aht || 'open'; { const hv = String(st.ahs || 1); if (![...$('dAhs').options].some(o => o.value === hv)) { const op = document.createElement('option'); op.value = hv; op.textContent = Math.round(+hv * 100) + '%'; $('dAhs').appendChild(op); } $('dAhs').value = hv; } };
      const applySt = (sh, st) => { sh.col = st.col; sh.w = st.w; if (typeof sh.lo === 'number') delete sh.lo; if (st.lo < 0.999) sh.lop = st.lo; else delete sh.lop;
        if (sh.type === 'arrow' || sh.type === 'dim') { if (st.aht && st.aht !== 'open') sh.aht = st.aht; else delete sh.aht; if (st.ahs && Math.abs(st.ahs - 1) > 1e-6) sh.ahs = st.ahs; else delete sh.ahs; } if (SP.isClosedT(sh.type)) { sh.fill = st.fill; sh.fa = st.fa; sh.area = st.area; if (st.fc) sh.fc = st.fc; else delete sh.fc; } };
      function fillUi() {   // the fill controls follow the selected drawing (or the tool being drawn with)
        const s = state.sel && shape(state.sel), ok2 = closedType() || (!s && (!state.tool || isEdit()));
        $('dArea').disabled = !ok2; $('dArea').parentNode.classList.toggle('off', $('dArea').disabled);
        $('dFill').disabled = $('dFa').disabled = $('dFc').disabled = !ok2 || !!(s && (s.imp || s.cat || s.struct)) || state.tool === 'struct'; $('dFill').parentNode.classList.toggle('off', $('dFill').disabled); $('dFa').parentNode.classList.toggle('off', $('dFill').disabled || !$('dFill').checked);
        $('dFaVal').textContent = $('dFa').value + '%'; $('dLoVal').textContent = $('dLo').value + '%';
        { // the properties show only what applies to this kind of drawing (or the tool in use)
          const t = s ? s.type : state.tool, sp = !!(s && (s.imp || s.cat || s.struct || s.hose)) || state.tool === 'struct' || state.tool === 'imp' || state.tool === 'cat', cl = !!t && SP.isClosedT(t), any = !t;
          const row = id => $(id).closest('.wsPRow') || $(id).closest('label') || $(id), show = (id, on) => { row(id).hidden = !on; };
          show('dAht', any || t === 'arrow' || t === 'dim'); show('dAhs', any || t === 'arrow' || t === 'dim');
          show('dFill', any || (cl && !sp)); show('dFc', any || (cl && !sp && $('dFill').checked)); show('dFa', any || (cl && !sp && $('dFill').checked));
          show('dArea', any || cl); show('dAu', false); show('dLo', any || !sp);
          show('dRotBox', !!s && !s.hose); show('dUn', false);
          if (s) { $('dRot').value = String(Math.round((+s.rot || 0) * 10) / 10); $('dUn').value = s.un || ''; $('dAu').value = s.au || ''; }
        }
        $('dLo').disabled = !!(s && (s.imp || s.cat || s.struct || s.hose)) || state.tool === 'struct' || state.tool === 'imp' || state.tool === 'cat'; $('dLo').parentNode.classList.toggle('off', $('dLo').disabled);
      }
      function select(id) {
        if (id != null) { const s0 = shape(id), L0 = s0 && !s0.imp && !s0.cat && !s0.struct && state.mlayers.find(l => l.id === (s0.ml || 'm0')); if (L0 && L0.lock) { setStatus('Layer ' + L0.name + ' is locked: unlock it in the layer list to change its drawings.', 'warn'); id = null; } }   // a locked layer's drawings can't be selected
        if (id != null && window.__clearObjSel) window.__clearObjSel('shape');
        state.sel = id == null ? null : id; for (const h of plan.querySelectorAll('.shph.selh')) h.classList.remove('selh'); if (id != null) { const h = plan.querySelector('.shph[data-sid="' + id + '"]'); if (h) h.classList.add('selh'); } const s = id == null ? null : shape(id);
        $('dDel').disabled = !s; writeCtl(s ? styleOf(s) : defFor(state.tool));   // a drawing's own style, or the default of the tool in use
        refresh(); fillUi();
      }
      // existing services drawn in: which kind the line tool draws / the fitting tool places (asked when the tool is picked; right-click the plan while drawing to change it)
      const svcAskKind = async t => { const L = t === 'svcl' ? SP.SVC_LINE_T : SP.SVC_PT_T, cur0 = t === 'svcl' ? state.usvcLine : state.usvcPt;
        const r = await window.__ask((state.svcNew ? 'New ' : 'Existing ') + (t === 'svcl' ? 'service line' : 'fitting / node') + (state.svcNew ? ' (proposed)' : ''), t === 'svcl' ? 'What are you tracing? Click along it (it snaps to the overlay linework, e.g. a survey plan or DBYD drawing) and double-click to finish. It is drawn like the GIS services of that kind.' : 'What are you placing? Click each one; Esc when done.', L.map(o2 => ({ label: o2.label, value: o2.k, primary: cur0 ? cur0 === o2.k : o2 === L[0] })));
        if (!r) return null; if (t === 'svcl') state.usvcLine = r.value; else state.usvcPt = r.value; return r.value; };
      const svcOn = cat => { const id = { water: 'svcWater', sewer: 'svcSewer', storm: 'svcStorm', power: 'svcPower', ohpower: 'svcOverhead', comms: 'svcComms', gas: 'svcGas' }[cat], el = id && $(id); if (el && !el.checked) { el.checked = true; el.dispatchEvent(new Event('change')); } };
      async function svcLineAdd(pts) {
        const T = SP.SVC_LINE_T.find(o2 => o2.k === state.usvcLine) || SP.SVC_LINE_T[0], s = { id: state.shapeSeq++, type: 'poly', pts, col: 'red', w: 0.5, [state.svcNew ? 'psvc' : 'usvc']: { cat: T.cat, kind: T.kind, dia: T.dia || 0, mat: T.mat || '' } };
        if (state.svcNew) { undoPush(); state.shapes.push(s); renderSoon('Adding the proposed ' + T.label.toLowerCase() + '…'); setStatus('Proposed ' + T.label.toLowerCase() + ' drawn (' + SP.pathLen(pts).toFixed(1) + ' m). Right-click it for its size, material and more; draw the next one, or Esc to finish.', 'ok'); return; }
        undoPush(); state.shapes.push(s); svcOn(T.cat); renderSoon('Adding the ' + T.label.toLowerCase() + '…');
        const W = 3, nr = T.kind === 'conn' ? null : SP.svcNear(state.model, T.cat, pts, W);
        if (nr && nr.len >= Math.min(5, nr.tot * 0.5)) {
          const r = await window.__ask('Replace the GIS ' + SP.UG[T.cat].label.toLowerCase() + ' line here?', 'Your ' + T.label.toLowerCase() + ' runs along a GIS ' + SP.UG[T.cat].label.toLowerCase() + ' line for about ' + Math.round(nr.len) + ' m (within ' + W + ' m)' + (nr.pts ? ', with ' + nr.pts + ' GIS fitting' + (nr.pts > 1 ? 's' : '') + ' beside it' : '') + '. Use your line in place of that section of the GIS one?', [
            { label: 'Replace that section of the GIS service' + (nr.pts ? ' (and its fittings along it)' : ''), value: 'yes', primary: true, note: 'The GIS line is hidden where it runs along yours' + (nr.pts ? ', and so are the GIS fittings beside it (draw your own with Existing fitting / node)' : '') + '. Delete your line to bring the GIS one back.' },
            { label: 'Keep both', value: 'no', note: 'Both are drawn.' }]);
          if (r && r.value === 'yes') { s.usvc.cut = W; renderSoon(); setStatus(T.label + ' drawn; it replaces about ' + Math.round(nr.len) + ' m of the GIS ' + SP.UG[T.cat].label.toLowerCase() + ' line' + (nr.pts ? ' and ' + nr.pts + ' fitting' + (nr.pts > 1 ? 's' : '') : '') + '. Right-click it for its size, material and more.', 'ok'); return; }
        }
        setStatus(T.label + ' drawn (' + Math.round(pts.reduce((a, q, i) => i ? a + Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0, 0)) + ' m). Right-click it for its size, material and more; draw the next one, or Esc to finish.', 'ok');
      }
      function svcPtAdd(g) {
        const T = SP.SVC_PT_T.find(o2 => o2.k === state.usvcPt) || SP.SVC_PT_T[0], s = { id: state.shapeSeq++, type: 'circle', pts: [g, [g[0] + 0.3, g[1]]], col: 'red', w: 0.5, [state.svcNew ? 'psvc' : 'usvc']: { cat: T.cat, sym: T.sym, label: '' } };
        undoPush(); state.shapes.push(s); if (!state.svcNew) svcOn(T.cat); renderSoon(); setStatus((state.svcNew ? 'Proposed ' + T.label.toLowerCase() : T.label) + ' placed. Click the next one, or Esc to finish; right-click it to change it.', 'ok');
      }
      window.__svcAskKind = svcAskKind;
      function setTool(t, asked) {
        if (t && !okFor2(t)) t = null;
        if ((t === 'svcl' || t === 'svcp') && state.tool !== t && !asked) { svcAskKind(t).then(k => { if (k) setTool(t, true); else setTool(null); }); return; } if (t !== 'pitpipe' && window.__drnEnd) window.__drnEnd(false);
        if (filPick) { filPick = false; plan.classList.remove('filpick'); }
        state.tool = t || null; draft = null; cur = null; press = null; snapHit = null; snapPts = null; state.lt = null; vzHov = null; if (t && state.selNote != null && window.__selectNote) window.__selectNote(null);
        for (const n in tools) { const on = n === t && !((n === 'svcl' || n === 'svcp') && state.svcNew); tools[n].classList.toggle('on', on); tools[n].setAttribute('aria-pressed', on ? 'true' : 'false'); }
        for (const [id, n] of [['dNSvcLine', 'svcl'], ['dNSvcPt', 'svcp']]) { const b = $(id); if (b) { const on = t === n && !!state.svcNew; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); } }
        const ed = t === 'edit' || t === 'editimp' || t === 'editcat' || t === 'editstruct' || t === 'edithose';
        plan.classList.toggle('drawing', !!t && !ed); plan.classList.toggle('editmode', ed); $('drawBar').hidden = !t; fillUi();
        if (t && window.__setPanMode) window.__setPanMode(false); if (t && window.__setAerMode) window.__setAerMode(false); if (t && window.__setOvMode) window.__setOvMode(null);
        { const ks = t === 'catcut' && state.sel != null ? shape(state.sel) : null; select(ks && isCatch(ks) ? ks.id : null); }   /* slicing keeps a selected catchment: only it is cut */
        refresh(); hint();
      }
      window.__setTool = setTool; window.__selectShape = id => select(id);
      const bndMsg = (sf, a) => { let g = null; try { if (window.__padSync) window.__padSync(); g = (state.surfGrids || {})[sf.id]; } catch (e) { g = null; }
        const has = window.__surfItemsOf(sf.id).length || (sf.paste || []).length; if (has && (!g || !g.n)) setStatus(sf.name + ': the boundary leaves nothing of the surface – it does not overlap its pads and lines. Draw it again, or remove it (Boundary… on its card).', 'warn');
        else setStatus(sf.name + ' now has a boundary' + (a ? ' (' + Math.round(a) + ' m²)' : '') + ': it is kept inside it only.', 'ok'); };
      // ---- feature lines and line tools: Vertex level, Offset (with a vertical step for 3D lines), Join and Break
      let vzHov = null, lastOff = ['1.0', '0'];
      const LT_OK = x => x && x.pts && x.pts.length >= 2 && !x.cat && !x.struct && !x.imp && !x.usvc && !x.psvc && !x.hose && !x.plb && ['line', 'arrow', 'poly', 'polygon', 'rect'].includes(x.type);
      const clT = x => x.type === 'polygon' || x.type === 'rect';
      const pxK = () => { const svg = svgEl(); return svg ? (svg.getBoundingClientRect().width / svg.viewBox.baseVal.width) || 1 : 1; };
      function lineHit(q, filt) {   // the line nearest the click (within 10 px): the drawing, the side it was on (i) and how far along it (t)
        const tf = tfNow(), lim = 10 / pxK(); let best = null;
        for (const x of state.shapes) { if (!LT_OK(x) || (filt && !filt(x))) continue; const P = x.pts.map(p => tf(p[0], p[1])), m = clT(x) ? P.length : P.length - 1;
          for (let i = 0; i < m; i++) { const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey || 1e-12; let t = ((q[0] - a[0]) * ex + (q[1] - a[1]) * ey) / L2; t = Math.max(0, Math.min(1, t));
            const d = Math.hypot(q[0] - a[0] - ex * t, q[1] - a[1] - ey * t); if (d < lim && (!best || d < best.d)) best = { s: x, i, t, d }; } }
        return best;
      }
      function vertexHit(q) { const tf = tfNow(), lim = 12 / pxK(); let best = null;
        for (const x of state.shapes) { if (!SP.is3dLine(x) || !x.pts) continue; x.pts.forEach((p, i) => { const pp = tf(p[0], p[1]), d = Math.hypot(pp[0] - q[0], pp[1] - q[1]); if (d < lim && (!best || d < best.d)) best = { s: x, i, d }; }); }
        return best; }
      const kindOf = x => x.pad ? 'pad' : x.fl ? 'feature line' : x.wall ? 'retaining wall' : ({ line: 'line', arrow: 'arrow', poly: 'polyline', polygon: 'polygon', rect: 'rectangle' })[x.type] || 'line';
      const zsOf = x => x.pad ? SP.padZ(x) : x.fl ? SP.flZ(x) : null;
      function vzSet(x, i) { const Z = zsOf(x); if (!Z) return; const z = Z[i];
        window.__askText('Level at this vertex', [['Level (m AHD) – ' + kindOf(x) + ', vertex ' + (i + 1) + ' of ' + x.pts.length + ' (now RL ' + z.toFixed(3) + ')', z.toFixed(3), 0.1]], v => { const n = parseFloat(String(v[0]).replace(/[^0-9.+\-]/g, '')); if (!isFinite(n)) { setStatus('Type the level in metres AHD, e.g. 12.35.', 'warn'); return; }
          undoPush(); const zz = zsOf(x).slice(); zz[i] = +n.toFixed(3); x.z = zz; x.touched = true; renderSoon('Updating the level…'); setStatus('Vertex ' + (i + 1) + ' of the ' + kindOf(x) + ' now at RL ' + n.toFixed(3) + ' (was ' + z.toFixed(3) + ').', 'ok'); }); }
      window.__vzSet = (id, i) => { const x = shape(id); if (x) vzSet(x, i); };
      function toFl(x, levels) {   // any line becomes a feature line (its levels: those under it, or one level for all), on the current design surface
        if (!LT_OK(x) || x.fl || x.pad || x.dpave) return; const go = Z => { undoPush(); const cl = clT(x); x.fl = true; x.type = cl ? 'polygon' : 'poly'; x.z = Z; x.surf = surfCur().id; x.col = 'black'; x.w = 0.35; for (const k of ['fill', 'fa', 'fc', 'area', 'ah', 'ah2', 'ml', 'fr', 'wall', 'wl']) delete x[k];
          x.touched = true; renderSoon('Making it a feature line…'); setStatus('The ' + (cl ? 'closed ' : '') + 'line is now a feature line on ' + surfCur().name + '. Set its levels with the Vertex level tool or right-click it.', 'ok'); };
        if (levels === 'one') window.__askText('Feature line level', [['One level for every vertex (m AHD)', (() => { const L = window.__flLevels(x.pts).filter(v => v != null); return L.length ? (L.reduce((a, b) => a + b, 0) / L.length).toFixed(2) : '0.00'; })(), 0.1]], v => { const n = parseFloat(String(v[0]).replace(/[^0-9.+\-]/g, '')); if (isFinite(n)) go(x.pts.map(() => +n.toFixed(3))); });
        else go(window.__flLevels(x.pts)); }
      window.__toFl = (id, lv) => { const x = shape(id); if (x) toFl(x, lv); };
      function brk(hit) { const x = hit.s; if (x.pad || x.dpave) { setStatus(x.pad ? 'A pad can\'t be broken. Offset it to make a feature line, or break that.' : 'A design pavement can\'t be broken: it stays a closed area.', 'warn'); return; }
        const n = x.pts.length, cl = clT(x), i = hit.i, j = (i + 1) % n, t = hit.t, a = x.pts[i], b = x.pts[j], g = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], Z = zsOf(x), zg = Z ? Z[i] + (Z[j] - Z[i]) * t : null;
        const atA = t < 1e-4, atB = t > 1 - 1e-4;
        if (cl) { undoPush(); delete x.fr; const k0 = atA ? i : atB ? j : null, ord = []; if (k0 == null) { ord.push([g, zg]); for (let k = 1; k <= n; k++) { const m = (i + k) % n; ord.push([x.pts[m], Z ? Z[m] : null]); } ord.push([g, zg]); } else { for (let k = 0; k <= n; k++) { const m = (k0 + k) % n; ord.push([x.pts[m].slice(), Z ? Z[m] : null]); } }
          const k0n = kindOf(x); x.pts = ord.map(o => o[0].slice()); if (Z) x.z = ord.map(o => +(+o[1]).toFixed(3)); x.type = 'poly'; if (x.wall) x.wl = SP.wallLabelsDefault(x.pts); x.touched = true; renderSoon('Breaking the line…'); setStatus('The ' + (x.fl ? 'closed feature line' : k0n) + ' is opened there: it starts and ends at that point.', 'ok'); return; }
        if ((i === 0 && atA) || (j === n - 1 && atB)) { setStatus('That is the end of the line: click somewhere along it to break it.', 'warn'); return; }
        undoPush(); delete x.fr; const cut = atA ? i : atB ? j : null, P1 = cut != null ? x.pts.slice(0, cut + 1) : x.pts.slice(0, i + 1).concat([g]), P2 = cut != null ? x.pts.slice(cut) : [g].concat(x.pts.slice(i + 1));
        const Z1 = Z ? (cut != null ? Z.slice(0, cut + 1) : Z.slice(0, i + 1).concat([zg])) : null, Z2 = Z ? (cut != null ? Z.slice(cut) : [zg].concat(Z.slice(i + 1))) : null;
        const y = JSON.parse(JSON.stringify(x)); y.id = state.shapeSeq++; delete y.auto; delete y.from;
        x.pts = P1.map(p => p.slice()); y.pts = P2.map(p => p.slice()); if (Z) { x.z = Z1.map(v => +(+v).toFixed(3)); y.z = Z2.map(v => +(+v).toFixed(3)); }
        for (const o of [x, y]) { if (o.type === 'line' || o.type === 'arrow') o.type = o.pts.length > 2 ? 'poly' : o.type; if (o.wall) o.wl = SP.wallLabelsDefault(o.pts); o.touched = true; }
        if (x.type === 'arrow') x.type = x.pts.length > 2 ? 'poly' : 'line';   // (the arrowhead stays with the end it was on)
        state.shapes.splice(state.shapes.indexOf(x) + 1, 0, y); renderSoon('Breaking the line…'); setStatus('The ' + kindOf(x) + ' is broken in two there.', 'ok'); }
      function join(a, b) {
        if (a === b) { setStatus('Click a different line to join to it.', 'warn'); return false; } if (clT(a) || clT(b) || a.pad || b.pad) { setStatus('Only open lines can be joined (break a closed line first).', 'warn'); return false; }
        const E = [[0, 0], [0, 1], [1, 0], [1, 1]].map(([ea, eb]) => { const p = ea ? a.pts[a.pts.length - 1] : a.pts[0], q = eb ? b.pts[b.pts.length - 1] : b.pts[0]; return { ea, eb, d: Math.hypot(p[0] - q[0], p[1] - q[1]) }; }).sort((u, v) => u.d - v.d)[0];
        const za = zsOf(a) || (b.fl ? window.__flLevels(a.pts) : null), zb = zsOf(b) || (a.fl ? window.__flLevels(b.pts) : null);
        let PA = a.pts.map(p => p.slice()), PB = b.pts.map(p => p.slice()), ZA = za ? za.slice() : null, ZB = zb ? zb.slice() : null;
        if (!E.ea) { PA.reverse(); if (ZA) ZA.reverse(); } if (E.eb) { PB.reverse(); if (ZB) ZB.reverse(); }
        if (E.d < 1e-3) { PB.shift(); if (ZB) ZB.shift(); }
        undoPush(); const fl = !!(a.fl || b.fl); a.pts = PA.concat(PB); if (ZA && ZB) a.z = ZA.concat(ZB).map(v => v == null ? null : +(+v).toFixed(3)); if (fl && !a.fl) { a.fl = true; a.surf = b.surf || surfCur().id; a.col = 'black'; a.w = 0.35; for (const k of ['fill', 'fa', 'fc', 'area', 'ah', 'ah2', 'ml']) delete a[k]; }
        a.type = 'poly'; delete a.fr; delete a.ah; if (a.wall) a.wl = SP.wallLabelsDefault(a.pts); a.touched = true; state.shapes = state.shapes.filter(x => x !== b); state.sel = null;
        renderSoon('Joining…'); setStatus('Joined into one ' + kindOf(a) + ' (' + a.pts.length + ' vertices)' + (E.d >= 1e-3 ? ', a new side between the ends ' + E.d.toFixed(2) + ' m apart' : '') + '.', 'ok'); return true; }
      function offset(x, side) {
        const cl = clT(x), is3 = !!(x.pad || x.fl), Z0 = zsOf(x);
        window.__askText('Offset the ' + kindOf(x), [['Distance (m)', lastOff[0]], ['Vertical step (m): + up, – down' + (is3 ? '' : ' – the new line is then a feature line at the levels under this one plus the step'), lastOff[1], 0.1]], v => {
          const d = parseFloat(String(v[0]).replace(',', '.')), dz = parseFloat(String(v[1] || '0').replace(',', '.')) || 0; if (!(d > 0)) { setStatus('Type the offset distance in metres, e.g. 2.5.', 'warn'); return; } lastOff = [String(d), String(dz)];
          const P = SP.offsetPts(x.pts, side * d, cl), sa = Q => { let a2 = 0; for (let i = 0; i < Q.length; i++) { const u = Q[i], w = Q[(i + 1) % Q.length]; a2 += u[0] * w[1] - w[0] * u[1]; } return a2 / 2; };
          if (cl) { const a0 = sa(x.pts), a1 = sa(P), crosses = (() => { const n = P.length; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; const p1 = P[i], p2 = P[(i + 1) % n], q1 = P[j], q2 = P[(j + 1) % n], d1 = (q2[0] - q1[0]) * (p1[1] - q1[1]) - (q2[1] - q1[1]) * (p1[0] - q1[0]), d2 = (q2[0] - q1[0]) * (p2[1] - q1[1]) - (q2[1] - q1[1]) * (p2[0] - q1[0]), d3 = (p2[0] - p1[0]) * (q1[1] - p1[1]) - (p2[1] - p1[1]) * (q1[0] - p1[0]), d4 = (p2[0] - p1[0]) * (q2[1] - p1[1]) - (p2[1] - p1[1]) * (q2[0] - p1[0]); if (d1 * d2 < 0 && d3 * d4 < 0) return true; } return false; })();
            const flips = P.some((q, i) => { const j = (i + 1) % P.length, u = [x.pts[j][0] - x.pts[i][0], x.pts[j][1] - x.pts[i][1]], w = [P[j][0] - q[0], P[j][1] - q[1]]; return Math.hypot(...u) > 1e-6 && u[0] * w[0] + u[1] * w[1] <= 0; });
            if (flips || Math.sign(a1) !== Math.sign(a0) || Math.abs(a1) < 0.01 * Math.abs(a0) || crosses) { setStatus('That is too far in: the ' + kindOf(x) + ' is not that wide. Try a smaller distance.', 'warn'); return; } }
          const y = JSON.parse(JSON.stringify(x)); y.id = state.shapeSeq++; for (const k of ['auto', 'from', 'fr', 'touched', 'bs']) delete y[k]; y.pts = P;
          if (x.pad) { Object.assign(y, { fl: true, type: 'polygon', z: Z0.map(z => +(z + dz).toFixed(3)), surf: x.surf || surfCur().id }); delete y.pad; }   // a pad's offset: a closed feature line on its surface
          else if (x.fl) y.z = Z0.map(z => +(z + dz).toFixed(3));
          else if (dz) { const L = window.__flLevels(x.pts); Object.assign(y, { fl: true, type: cl ? 'polygon' : 'poly', z: L.map(z => z == null ? null : +(z + dz).toFixed(3)), surf: surfCur().id, col: 'black', w: 0.35 }); for (const k of ['fill', 'fa', 'fc', 'area', 'ah', 'ah2', 'ml', 'wall', 'wl']) delete y[k]; }
          if (y.wall) y.wl = SP.wallLabelsDefault(y.pts); undoPush(); state.shapes.push(y); state.lt = null; renderSoon('Offsetting…');
          setStatus('Offset ' + d + ' m' + (y.fl && (x.fl || x.pad || dz) ? (dz ? ', ' + (dz > 0 ? 'up ' : 'down ') + Math.abs(dz) + ' m' : ' at the same levels') + ': a feature line on ' + surfName(y.surf) : '') + '. Click another line to offset, or Esc.', 'ok'); hint(); refresh(); });
      }
      function lineTool(q, e) {
        const t = state.tool;
        if (t === 'vz') { const h = vertexHit(q); if (!h) { setStatus('Click on a vertex of a feature line or a pad (they are marked while this tool is on).', 'warn'); return; } vzSet(h.s, h.i); return; }
        if (t === 'offs' && state.lt && state.lt.a) { const x = shape(state.lt.a); if (!x) { state.lt = null; hint(); refresh(); return; } const g = toGround(q), cl = clT(x), P = x.pts, m = cl ? P.length : P.length - 1; let bd = Infinity, sg = 1;
          for (let i = 0; i < m; i++) { const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey || 1e-12; let tt = ((g[0] - a[0]) * ex + (g[1] - a[1]) * ey) / L2; tt = Math.max(0, Math.min(1, tt)); const d = Math.hypot(g[0] - a[0] - ex * tt, g[1] - a[1] - ey * tt); if (d < bd) { bd = d; sg = (ex * (g[1] - a[1]) - ey * (g[0] - a[0])) >= 0 ? 1 : -1; } }
          offset(x, sg); return; }
        const h = lineHit(q); if (!h) { setStatus('Click on a line (a feature line, pad, polyline, line or wall).', 'warn'); return; }
        if (t === 'brk') { brk(h); return; }
        if (t === 'offs') { state.lt = { a: h.s.id }; hint(); refresh(); setStatus('Offset the ' + kindOf(h.s) + ': now click on the side to offset it to.', 'ok'); return; }
        if (t === 'join') { if (!state.lt || !state.lt.a) { if (clT(h.s) || h.s.pad) { setStatus('Only open lines can be joined (break a closed line first).', 'warn'); return; } state.lt = { a: h.s.id }; hint(); refresh(); setStatus('Join: now click the line to join to the ' + kindOf(h.s) + '.', 'ok'); return; }
          const a = shape(state.lt.a); if (!a) { state.lt = null; return; } if (join(a, h.s)) { state.lt = null; hint(); } return; }
      }
      // ---- a batter that varies along a pad: right-click a batter to split it into sections (at a point you pick) and set each section's slope; the transitions
      // between sections (2 m by default) and the splits are moved with small diamonds along the pad edge, shown while the pad is selected
      function batterHere(g) { const G0 = state.padGrid; if (!G0) return null; const v = SP.gridAt(G0, g[0], g[1]); if (!(v === v)) return null;
        const i = Math.round((g[0] - G0.x0) / G0.cx), j = Math.round((g[1] - G0.y0) / G0.cy); if (i >= 0 && j >= 0 && i < G0.W && j < G0.H && G0.inside[j * G0.W + i]) return null;
        let best = null; for (const x of state.shapes) { if (!x.pad || !x.pts || x.pts.length < 3) continue; const G = SP.padGeom(x), r = SP.ringProj(G.pts, g[0], g[1]); if (r && (!best || r.d < best.r.d)) best = { s: x, G, r }; }
        if (!best || best.r.d > 90) return null; const fn = SP.batSlopeFn(best.s, best.G); best.N = fn ? fn.at(best.r.c) : Math.max(0.2, +best.s.bat || 2); return best; }
      // the section a point on the edge is in: the split that starts it (an index into s.bs), or -1 with no splits
      function bsSection(x, c) { const B = SP.batSplits(x); if (!B.sp.length) return -1; let k = B.sp[B.sp.length - 1].k; for (const S of B.sp) if (S.c <= c) k = S.k; return k; }
      const slopeAsk = (title, N0, cb) => window.__askText(title, [['Batter: 1 vertical in N horizontal, e.g. 1:3 – or an angle, e.g. 26°', '1:' + (+(+N0).toFixed(2))]], v => { const t = String(v[0] || '').trim(); let N = null;
        if (/°|deg/i.test(t)) { const a = parseFloat(t); if (a > 0 && a < 90) N = 1 / Math.tan(a * Math.PI / 180); } else { const m2 = /^\s*1\s*[:in ]+\s*([0-9.]+)/i.exec(t); N = m2 ? +m2[1] : parseFloat(t); }
        if (!(N >= 0.2 && N <= 50)) { setStatus('Type the batter as 1:N (N from 0.2 to 50), or an angle in degrees.', 'warn'); return; } cb(+N.toFixed(2)); });
      function bsSplit(x, g) { const G = SP.padGeom(x), r = SP.ringProj(G.pts, g[0], g[1]); if (!r) return; const fn = SP.batSlopeFn(x, G), N = fn ? fn.at(r.c) : Math.max(0.2, +x.bat || 2);
        undoPush(); x.bs = Array.isArray(x.bs) ? x.bs : []; x.bs.push({ p: [+r.p[0].toFixed(3), +r.p[1].toFixed(3)], a: 1, b: 1, n: +(+N).toFixed(2) }); x.touched = true; state.sel = x.id; renderSoon('Splitting the batter…');
        const n = x.bs.length; setStatus(n === 1 ? 'The batter is split there. Split it again somewhere else to make a second section, then right-click a section to change its slope.' : 'The batter is now in ' + n + ' sections. Right-click a section to change its slope; drag the diamonds on the pad edge to move a split or its transition (2 m).', 'ok'); }
      window.__bsPick = id => { state.bsPick = id; plan.classList.add('picking'); setStatus('Click where to split the batter (anywhere beside the pad edge: the split goes on the edge nearest). Esc cancels.', 'ok'); };
      plan.addEventListener('click', e => { if (state.bsPick == null) return; e.preventDefault(); e.stopImmediatePropagation(); const x = shape(state.bsPick), q = toSheet(e); state.bsPick = null; plan.classList.remove('picking'); if (x && q) bsSplit(x, toGround(q)); }, true);
      plan.addEventListener('click', e => { if (state.sbPick == null) return; e.preventDefault(); e.stopImmediatePropagation(); const id = state.sbPick, q = toSheet(e); state.sbPick = null; plan.classList.remove('picking'); if (!q) return; const g = toGround(q);
        let best = null; for (const x of state.shapes) { if (!x.pts || x.pts.length < 3 || !(x.type === 'polygon' || x.type === 'rect') || x.cat || x.struct) continue; const P = x.pad ? SP.padGeom(x).pts : x.pts; if (!SP.inPoly(P, g[0], g[1])) continue; let a = 0; for (let i = 0; i < P.length; i++) { const u = P[i], w = P[(i + 1) % P.length]; a += u[0] * w[1] - w[0] * u[1]; } a = Math.abs(a / 2); if (!best || a < best.a) best = { P, a }; }
        const sf = (state.surfs || []).find(x => x.id === id); if (!sf) return; if (!best) { setStatus('There is no polygon there: click inside a polygon, rectangle, pad, closed feature line or pavement.', 'warn'); return; }
        undoPush(); sf.bnd = best.P.map(p2 => [+p2[0].toFixed(3), +p2[1].toFixed(3)]); renderSoon('Trimming the surface…'); bndMsg(sf, best.a); }, true);
      window.addEventListener('keydown', e => { if (e.key === 'Escape' && state.sbPick != null) { state.sbPick = null; plan.classList.remove('picking'); setStatus('Boundary cancelled.', 'ok'); } });
      window.addEventListener('keydown', e => { if (e.key === 'Escape' && state.bsPick != null) { state.bsPick = null; plan.classList.remove('picking'); setStatus('Split cancelled.', 'ok'); } });
      function batterItems(bt, g) { const x = bt.s, k = bsSection(x, bt.r.c), n = Array.isArray(x.bs) ? x.bs.length : 0;
        const it = [{ head: 'Batter – 1:' + (+bt.N.toFixed(2)) + ' here' + (n ? ' (section ' + (k >= 0 ? SP.batSplits(x).sp.findIndex(S => S.k === k) + 1 : 1) + ' of ' + Math.max(1, n) + ')' : '') }];
        it.push({ label: 'Split the batter into sections…', fn: () => window.__bsPick(x.id) }, { label: 'Split it here', fn: () => bsSplit(x, g) });
        it.push({ label: n > 1 ? 'Change the slope of this section…' : 'Change the slope (all round)…', fn: () => slopeAsk(n > 1 ? 'Slope of this batter section' : 'Batter slope', n > 1 && k >= 0 ? x.bs[k].n : bt.N, N => { undoPush(); if (n > 1 && k >= 0) x.bs[k].n = N; else { x.bat = N; if (Array.isArray(x.bs)) for (const b of x.bs) b.n = N; } x.touched = true; renderSoon('Changing the batter…'); setStatus('Batter ' + (n > 1 ? 'section' : '') + ' now 1:' + N + '.', 'ok'); }) });
        if (n) it.push({ label: 'One slope all round again (remove the splits)', fn: () => { undoPush(); delete x.bs; renderSoon(); } });
        it.push({ label: 'Select the pad', fn: () => select(x.id) }); return it; }
      function bsOverlay(svg) {
        const old = svg.querySelector('#bsov'); if (old) old.remove(); if (!state.model || state.sheet > 0) return; const x = state.sel != null ? shape(state.sel) : null; if (!x || !x.pad || !ok()) return;
        const B = SP.batSplits(x), tf = tfNow(), k = pxK(), g = document.createElementNS(NS, 'g'); g.id = 'bsov'; const C = '#a4532c';
        const add = (tag, a, txt) => { const el = document.createElementNS(NS, tag); for (const n in a) el.setAttribute(n, a[n]); if (txt != null) el.textContent = txt; g.appendChild(el); return el; };
        const outN = (c) => { const at = SP.ringAt(B.P, c), q = tf(at.p[0], at.p[1]), q2 = tf(at.p[0] + at.dir[0], at.p[1] + at.dir[1]), ux = q2[0] - q[0], uy = q2[1] - q[1], ul = Math.hypot(ux, uy) || 1; let nx = uy / ul, ny = -ux / ul;
          const tq = tf(at.p[0] - at.dir[1] * 0.5, at.p[1] + at.dir[0] * 0.5); if (SP.inPoly && SP.inPoly(B.P, at.p[0] - at.dir[1] * 0.5, at.p[1] + at.dir[0] * 0.5)) { nx = (tq[0] - q[0]); ny = (tq[1] - q[1]); const l = Math.hypot(nx, ny) || 1; nx = -nx / l; ny = -ny / l; } return { q, nx, ny }; };
        const fn = SP.batSlopeFn(x);
        if (B.sp.length > 1) B.sp.forEach((S, i) => { const nx = B.sp[(i + 1) % B.sp.length], len = ((nx.c - S.c) % B.L + B.L) % B.L || B.L, mid = S.c + len / 2, o = outN(mid);   // each section's slope, outside the edge at its middle
          add('text', { x: o.q[0] + o.nx * 14 / k, y: o.q[1] + o.ny * 14 / k + 4 / k, 'text-anchor': 'middle', 'font-size': 12 / k, 'font-weight': 700, 'font-family': 'Helvetica, Arial, sans-serif', fill: C, stroke: '#fff', 'stroke-width': 3 / k, 'paint-order': 'stroke', 'pointer-events': 'none' }, '1:' + (+S.n.toFixed(2))); });
        else { const o = outN(B.L * 0.125); add('text', { x: o.q[0] + o.nx * 14 / k, y: o.q[1] + o.ny * 14 / k + 4 / k, 'text-anchor': 'middle', 'font-size': 12 / k, 'font-weight': 700, 'font-family': 'Helvetica, Arial, sans-serif', fill: C, stroke: '#fff', 'stroke-width': 3 / k, 'paint-order': 'stroke', 'pointer-events': 'none' }, '1:' + (fn ? +fn.at(B.L * 0.125).toFixed(2) : (+x.bat || 2))); }
        const dia = (q, r, fill, cls) => add('path', Object.assign({ d: `M${q[0]} ${q[1] - r}L${q[0] + r} ${q[1]}L${q[0]} ${q[1] + r}L${q[0] - r} ${q[1]}Z`, fill, stroke: C, 'stroke-width': 1.4 / k, style: 'cursor:grab', 'pointer-events': 'all' }, cls));
        for (const S of B.sp) { const Q = []; for (let t = 0; t <= 12; t++) { const pp = SP.ringAt(B.P, S.c - S.a + (S.a + S.b) * t / 12).p; Q.push(tf(pp[0], pp[1])); }
          add('path', { d: 'M' + Q.map(q => q[0].toFixed(2) + ' ' + q[1].toFixed(2)).join('L'), fill: 'none', stroke: C, 'stroke-opacity': 0.6, 'stroke-width': 4 / k, 'stroke-linecap': 'round', 'pointer-events': 'none' });
          const pc = SP.ringAt(B.P, S.c).p; dia(tf(pc[0], pc[1]), 7 / k, C, { class: 'bsh', 'data-k': S.k, 'data-w': 'c' });   // the split on the edge; its transition's start and end just outside it (on a short stalk), on top
          for (const [cc, w] of [[S.c - S.a, 'a'], [S.c + S.b, 'b']]) { const o = outN(cc), q2 = [o.q[0] + o.nx * 11 / k, o.q[1] + o.ny * 11 / k]; add('path', { d: `M${o.q[0]} ${o.q[1]}L${q2[0]} ${q2[1]}`, stroke: C, 'stroke-width': 1.2 / k, 'pointer-events': 'none' }); dia(q2, 5 / k, '#fff', { class: 'bsh', 'data-k': S.k, 'data-w': w }); } }
        svg.appendChild(g);
      }
      let bsd = null;   // dragging a diamond: the split itself (c) or the start (a) or end (b) of its transition, along the pad edge
      plan.addEventListener('pointerdown', e => { const h = e.target.closest && e.target.closest('.bsh'); if (!h || (e.button && e.button !== 0)) return; const x = state.sel != null ? shape(state.sel) : null; if (!x || !x.pad || !Array.isArray(x.bs)) return;
        e.preventDefault(); e.stopImmediatePropagation(); bsd = { x, k: +h.dataset.k, w: h.dataset.w, snap: snap(), moved: false }; try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } }, true);
      plan.addEventListener('pointermove', e => { if (!bsd) return; e.stopImmediatePropagation(); const q = toSheet(e); if (!q) return; const g0 = toGround(q), G = SP.padGeom(bsd.x), r = SP.ringProj(G.pts, g0[0], g0[1]); if (!r) return; const b = bsd.x.bs[bsd.k]; if (!b) return;
        const L = SP.ringLen(G.pts), c0 = (SP.ringProj(G.pts, b.p[0], b.p[1]) || { c: 0 }).c, d = ((r.c - c0 + L / 2) % L + L) % L - L / 2; bsd.moved = true;
        if (bsd.w === 'c') b.p = [+r.p[0].toFixed(3), +r.p[1].toFixed(3)]; else if (bsd.w === 'a') b.a = +Math.max(0, Math.min(L * 0.45, -d)).toFixed(2); else b.b = +Math.max(0, Math.min(L * 0.45, d)).toFixed(2);
        refresh(); $('drawHint').textContent = bsd.w === 'c' ? 'Moving the split along the pad edge.' : 'Transition ' + (bsd.w === 'a' ? 'starts ' + b.a : 'ends ' + b.b) + ' m from the split (' + ((+b.a) + (+b.b)).toFixed(2) + ' m in all).'; }, true);
      const bsUp = e => { if (!bsd) return; const was = bsd; bsd = null; e.stopImmediatePropagation(); if (was.moved) { was.x.touched = true; undoPushRaw(was.snap); renderSoon('Changing the batter…'); } };
      plan.addEventListener('pointerup', bsUp, true); plan.addEventListener('pointercancel', bsUp, true);
      // the overlay for these tools: the line picked, and (Vertex level) every 3D vertex with its level
      function ltOverlay(svg) {
        const old = svg.querySelector('#ltov'); if (old) old.remove(); const t = state.tool; if (!['vz', 'offs', 'join', 'brk'].includes(t) || !state.model || state.sheet > 0) return;
        const tf = tfNow(), k = pxK(), g = document.createElementNS(NS, 'g'); g.id = 'ltov'; g.setAttribute('pointer-events', 'none');
        const add = (tag, a, txt) => { const el = document.createElementNS(NS, tag); for (const n in a) el.setAttribute(n, a[n]); if (txt != null) el.textContent = txt; g.appendChild(el); return el; };
        if (state.lt && state.lt.a) { const x = shape(state.lt.a); if (x) { const P = x.pts.map(p => tf(p[0], p[1])); add('path', { d: 'M' + P.map(q => q[0].toFixed(2) + ' ' + q[1].toFixed(2)).join('L') + (clT(x) ? 'Z' : ''), fill: 'none', stroke: '#a4532c', 'stroke-opacity': 0.55, 'stroke-width': 7 / k, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }); } }
        if (t === 'vz') { const fs = 11 / k;
          for (const x of state.shapes) { if (!SP.is3dLine(x)) continue; const Z = zsOf(x); x.pts.forEach((p, i) => { const q = tf(p[0], p[1]), on = vzHov && String(vzHov.id) === String(x.id) && vzHov.i === i, r = (on ? 6 : 4) / k;
            add('path', { d: `M${q[0]} ${q[1] - r}L${q[0] + r} ${q[1]}L${q[0]} ${q[1] + r}L${q[0] - r} ${q[1]}Z`, fill: on ? '#a4532c' : '#fff', stroke: on ? '#a4532c' : '#000', 'stroke-width': 1.2 / k });
            add('text', { x: q[0] + 8 / k, y: q[1] - 6 / k, 'font-size': on ? fs * 1.25 : fs, 'font-weight': on ? 700 : 400, 'font-family': 'Helvetica, Arial, sans-serif', fill: on ? '#a4532c' : '#000', stroke: '#fff', 'stroke-width': 3 / k, 'paint-order': 'stroke' }, 'RL ' + (+Z[i]).toFixed(3)); }); } }
        svg.appendChild(g);
      }
      plan.addEventListener('pointermove', e => { if (state.tool !== 'vz' || !ok()) return; const q = toSheet(e); if (!q) return; const h = vertexHit(q), nv = h ? { id: h.s.id, i: h.i } : null;
        if ((nv && vzHov && String(nv.id) === String(vzHov.id) && nv.i === vzHov.i) || (!nv && !vzHov)) return; vzHov = nv; refresh();
        if (h) { const Z = zsOf(h.s); $('drawHint').textContent = 'Vertex ' + (h.i + 1) + ' of the ' + kindOf(h.s) + ': RL ' + (+Z[h.i]).toFixed(3) + ' – click to change it.'; } else hint(); });
      // Edit structures: the mapped building outlines (with the nudge applied) become structures the person can move, reshape and delete; Restore puts the mapped outlines back
      function convertBuildings() {
        const m = state.model; if (!m || m.locality || state.bldHide || !m.buildings || !m.buildings.length || !$('buildings').checked) return;
        const shoe = r => { let a = 0; for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }, add = [];
        for (const rings of SP.bldgAdjusted(m, drawOpts())) {
          const rs = rings.filter(r => r.length >= 3); if (!rs.length) continue; const s0 = Math.sign(shoe(rs[0])) || 1;
          for (const r of rs) { if ((Math.sign(shoe(r)) || 1) !== s0) continue; const pts = r.map(q => [q[0], q[1]]); if (pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop(); add.push({ id: state.shapeSeq++, type: 'polygon', pts, col: 'red', w: 0.5, struct: true, from: true }); }
        }
        if (!add.length) return; undoPush(); state.shapes.push(...add); state.bldHide = true; renderSoon('Making the building outlines editable…');
      }
      $('dPavAuto').onclick = () => { undoPush(); const r = pavRun(); renderSoon(r.n ? 'Drawing the pavement…' : 'Updating…'); setStatus(pavMsg(r), r.n ? undefined : 'warn'); };
      $('dHoseReset').onclick = () => { if (!Object.keys(state.hoseOv).length) return; undoPush(); state.hoseOv = {}; state.sel = null; renderSoon('Putting the hose lays back…'); };
      $('dStructRestore').onclick = () => { if (!state.bldHide) return; undoPush(); state.shapes = state.shapes.filter(x => !(x.struct && x.from)); state.bldHide = false; state.sel = null; renderSoon('Putting back the mapped building outlines…'); };
      { const KEYS = { poly: 'P', line: 'L', textbox: 'T', dim: 'D', measure: 'M', arrow: 'A', rect: 'R', circle: 'C', callout: 'Q' }; for (const n in KEYS) if (tools[n]) tools[n].title = (tools[n].title || '') + ' (shortcut: ' + KEYS[n] + ')'; }
      for (const [id, n, nw] of [['dSvcLine', 'svcl', false], ['dSvcPt', 'svcp', false], ['dNSvcLine', 'svcl', true], ['dNSvcPt', 'svcp', true]]) { const b = $(id); if (!b) continue;   // the existing and the new (proposed) service tools share the drawing: a flag says which
        b.addEventListener('click', e => { if (state.tool === n && !!state.svcNew === nw) { setTool(null); b.blur(); e.stopImmediatePropagation(); return; } state.svcNew = nw; if (state.tool === n) { setTool(null); } setTool(n); b.blur(); e.stopImmediatePropagation(); }, true); }
      for (const n in tools) tools[n].onclick = () => { if (n === 'editstruct' && state.tool !== n) convertBuildings(); setTool(state.tool === n ? null : n); tools[n].blur(); };
      function finish() {
        const d = draft; draft = null; cur = null; if (!d) return;
        if (d.type === 'measure') { if (d.pts.length >= 2) meas.push(d.pts); refresh(); hint(); return; }
        if (d.xsec) { refresh(); hint(); if (window.__xsecAdd) window.__xsecAdd(d.pts); return; }   // the Cross section tool stays on: the next click starts another section line
        if (d.svc) { refresh(); hint(); if (d.pts.length < 2) { setStatus('An existing service line needs at least two points.', 'warn'); return; } svcLineAdd(d.pts); return; }
        if (d.catcut) { refresh(); hint(); if (d.pts.length < 2) { setStatus('Draw the cut line with at least two points, right across the catchment.', 'warn'); return; } sliceCatch(d.pts); return; }
        if (d.catline) { refresh(); hint(); if (d.pts.length < 2 || Math.hypot(d.pts[d.pts.length - 1][0] - d.pts[0][0], d.pts[d.pts.length - 1][1] - d.pts[0][1]) < 0.3) { setStatus('Draw a line of at least two different points for its catchment.', 'warn'); return; } catchmentFor({ line: d.pts }); return; }
        if (d.type === 'detail') {   // a detail plan: the standard scale that best matches the rectangle, centred on it; its outline on the layout is exactly what its sheet shows
          const tf = tfNow(), a = tf(d.pts[0][0], d.pts[0][1]), b = tf(d.pts[1][0], d.pts[1][1]), D = state.model.plan.D, w = Math.abs(b[0] - a[0]) * D / 1000, h = Math.abs(b[1] - a[1]) * D / 1000;
          if (w < 0.5 || h < 0.5) { setStatus('Drag a bigger rectangle for the detail plan.', 'warn'); refresh(); hint(); return; }
          const det = (d.part ? SP.detailFromRectPart : SP.detailFromRect)(toGround([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), w, h, state.model.plan.theta, state.planType, state.frame, state.sideTable);
          undoPush(); state.details.push(det); setTool(null); state.sheet = state.details.length; state.selNote = null; state.selCnKey = null; renderSoon('Drawing detail plan ' + state.details.length + '…');
          setStatus('Detail plan ' + state.details.length + ' drawn at 1:' + det.D + (d.part ? ' in a viewport the shape of your rectangle.' : ' (the standard scale closest to your rectangle).') + ' The layout shows its exact extent with REFER TO DETAIL SHEET ' + state.details.length + '. Use Sheets to go back to the layout.', 'ok'); return;
        }
        if (d.type === 'arc' && d.pts.length === 3) d.pts = [d.pts[0], d.pts[2], d.pts[1]];   // kept as start, a point on it, end
        if (d.type === 'rect' && d.pts.length === 2) {   // the rectangle is square to the sheet: its four corners on the ground
          const tf = tfNow(), a = tf(d.pts[0][0], d.pts[0][1]), b = tf(d.pts[1][0], d.pts[1][1]);
          if (Math.abs(b[0] - a[0]) < 0.3 || Math.abs(b[1] - a[1]) < 0.3) { setStatus('Drag a bigger rectangle.', 'warn'); refresh(); hint(); return; }
          d.pts = [a, [b[0], a[1]], b, [a[0], b[1]]].map(q => toGround(q));
        }
        const need = d.type === 'polygon' || d.type === 'arc' ? 3 : 2, bad = d.pts.length < need || (d.type !== 'polygon' && d.type !== 'poly' && d.type !== 'rect' && Math.hypot(d.pts[d.type === 'dim' ? 1 : d.pts.length - 1][0] - d.pts[0][0], d.pts[d.type === 'dim' ? 1 : d.pts.length - 1][1] - d.pts[0][1]) < 0.01) || (d.type === 'arc' && Math.hypot(d.pts[1][0] - d.pts[0][0], d.pts[1][1] - d.pts[0][1]) < 0.01);
        if (bad) { setStatus('That drawing needs ' + (need === 3 ? 'at least three points' : 'two different points') + '.', 'warn'); refresh(); hint(); return; }
        if (d.sbnd) { const sf = (state.surfs || []).find(x => x.id === state.sbndFor); setTool(null); if (!sf) return; undoPush(); sf.bnd = d.pts.map(q => [+q[0].toFixed(3), +q[1].toFixed(3)]); renderSoon('Trimming the surface…'); bndMsg(sf); return; }
        const s = { id: state.shapeSeq++, type: d.type, pts: d.pts, col: 'red', w: 0.5 }; if (d.cat) { s.cat = true; s.area = true; if (state.preset === 'exsite' || APPN === 'Groundwork') { s.exist = true; s.exAuto = true; s.name = catName('EX'); } else s.name = catName(); }   // (on the Existing site plan a new catchment is an existing one – or external, if it is mostly outside the site)
        else if (d.struct) s.struct = true; else if (d.imp) s.imp = true;
        else { s.ml = state.curLayer || 'm0'; const st = defFor(d.type); applySt(s, st); if (!st.fill) { delete s.fill; delete s.fa; delete s.fc; } if (!st.area) delete s.area; }   // drawn in the default style of its kind
        if (d.cat && APPN === 'Groundwork') s.ml = catLayer();
        if (d.struct) s.type = 'polygon';
        if (d.pad) {   // an earthworks pad: flat at the existing level in its middle, batters 1 in 2
          const m = state.model, SL = window.__surfOpts ? window.__surfOpts() : null; if (SL) SP.applySurfaces(m, SL); let cx = 0, cy = 0; for (const q of s.pts) { cx += q[0]; cy += q[1]; } cx /= s.pts.length; cy /= s.pts.length;
          const zB = (window.__zBase && window.__zBase()) || ((x, y) => SP.surfLevel(m, SL || [], x, y));   // the imported design surface where there is one, the existing ground elsewhere
          let z0 = zB(cx, cy); if (z0 == null) { const zs = s.pts.map(q => zB(q[0], q[1])).filter(v => v != null); z0 = zs.length ? zs.reduce((a, b) => a + b, 0) / zs.length : 0; }
          z0 = Math.round(z0 * 100) / 100; Object.assign(s, { pad: true, z: s.pts.map(() => z0), bat: Math.min(50, Math.max(0.2, +($('eaBat') && $('eaBat').value) || 2)), col: 'black', w: 0.35, surf: surfCur().id }); delete s.fill; delete s.fa; delete s.fc; delete s.area; delete s.ah;
          setStatus('Earthworks pad drawn on ' + surfCur().name + ', flat at RL ' + z0.toFixed(2) + ' (the ' + (state.design ? 'design' : 'existing') + ' level in its middle), batters 1 in 2. Right-click a corner to set its level, or the pad to raise or lower it or change the batter.', 'ok'); }
        if (d.dpave) { Object.assign(s, { type: 'polygon', dpave: true, pd: paveDef(), col: 'black', w: 0.35 }); for (const k of ['fill', 'fa', 'fc', 'area', 'ah', 'ah2', 'ml']) delete s[k];
          setStatus('Design pavement drawn, ' + Math.round(s.pd * 1000) + ' mm deep: the earthworks surface is taken down to its underside, and the earthworks quantities are to it. Right-click it to change the depth.', 'ok'); }
        if (d.fl) {   // a feature line: each vertex at the level under it (the design surface where there is one, else the existing ground), on the current design surface
          Object.assign(s, { type: 'poly', fl: true, z: flLevels(s.pts), bat: Math.min(50, Math.max(0.2, +($('eaBat') && $('eaBat').value) || 2)), col: 'black', w: 0.35, surf: surfCur().id }); for (const k of ['fill', 'fa', 'fc', 'area', 'ah', 'ah2', 'ml']) delete s[k];
          setStatus('Feature line drawn on ' + surfCur().name + ' (' + s.pts.length + ' vertices, at the levels under them). Set its levels with the Vertex level tool, or right-click it.', 'ok'); }
        if (d.plb) { Object.assign(s, { plb: true, col: 'red', w: 0.6 }); delete s.ah; delete s.fill; delete s.fa; delete s.fc; delete s.area; delete s.ah2; }
        if (d.wall) { Object.assign(s, { wall: true, col: 'blue', w: 0.9, wl: SP.wallLabelsDefault(s.pts) }); delete s.ah; delete s.fill; setStatus('Retaining wall drawn: its height is labelled along it. Drag a label to move it; right-click it to delete it, or right-click the wall to add another.', 'ok'); }
        undoPush(); state.shapes.push(s); state.sel = null; renderSoon('Adding drawing…');
        if (s.struct || s.imp) { let a2 = 0; for (let i = 0; i < s.pts.length; i++) { const p = s.pts[i], q = s.pts[(i + 1) % s.pts.length]; a2 += p[0] * q[1] - q[0] * p[1]; } a2 = Math.abs(a2 / 2);
          setStatus((s.struct ? 'Roof area' : 'Pavement area') + ' drawn (' + (a2 < 100 ? a2.toFixed(1) : Math.round(a2).toLocaleString('en-AU')) + ' m²): it counts as ' + (s.struct ? 'roof' : 'pavement') + ' in the drainage catchments and the fraction impervious. Draw another, or press Esc.', 'ok'); }
        if ((s.pad || s.wall || s.fl || s.dpave) && window.__earthPlanAuto) window.__earthPlanAuto(s.pad ? 'pad' : s.fl ? 'feature line' : s.dpave ? 'design pavement' : 'retaining wall');
        if (s.plb) setTimeout(() => { const n = window.__plotsNow ? window.__plotsNow().length : 0; setStatus(n ? 'Proposed lot boundary drawn: the site is now ' + n + ' proposed lots (' + window.__plotsNow().map(l => l.name).join(', ') + '). Right-click a lot label to rename it. Draw another boundary, or press Esc.' : 'Proposed lot boundary drawn, but it does not cut right across the site yet: run it from one side of the site boundary to the other (turn Snap on to land on the boundary).', n ? 'ok' : 'warn'); }, 60);
      }
      function addPoint(g, q) {
        if (!draft) { draft = { xsec: state.tool === 'xsec', svc: state.tool === 'svcl', type: state.tool === 'xsec' ? 'poly' : state.tool === 'detailp' ? 'detail' : state.tool === 'catline' || state.tool === 'catcut' || state.tool === 'svcl' || state.tool === 'rwall' || state.tool === 'plb' || state.tool === 'fl' ? 'poly' : state.tool === 'imp' || state.tool === 'cat' || state.tool === 'struct' || state.tool === 'pad' || state.tool === 'dpave' || state.tool === 'sbnd' ? 'polygon' : state.tool, pad: state.tool === 'pad', dpave: state.tool === 'dpave', sbnd: state.tool === 'sbnd', fl: state.tool === 'fl', wall: state.tool === 'rwall', plb: state.tool === 'plb', imp: state.tool === 'imp', cat: state.tool === 'cat', struct: state.tool === 'struct', catline: state.tool === 'catline', catcut: state.tool === 'catcut', part: state.tool === 'detailp', pts: [g] }; cur = q; refresh(); hint(); return; }
        const two = draft.type === 'line' || draft.type === 'arrow' || draft.type === 'circle' || draft.type === 'rect' || draft.type === 'detail';
        if (!two && draft.type !== 'dim') {
          const last = svgEl() && tfNow()(draft.pts[draft.pts.length - 1][0], draft.pts[draft.pts.length - 1][1]); const svg = svgEl(), k = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
          if (last && Math.hypot(q[0] - last[0], q[1] - last[1]) * k < 6) return;   // a double-click's second click lands on the same spot
        }
        draft.pts.push(g); cur = q;
        if (two || ((draft.type === 'arc' || draft.type === 'dim') && draft.pts.length === 3)) finish(); else { refresh(); hint(); }
      }
      $('dDone').onclick = () => finish(); $('dCancel').onclick = () => setTool(null);
      const undoStep = () => { if (draft) { draft.pts.pop(); if (!draft.pts.length) draft = null; refresh(); hint(); } else if (state.tool === 'measure' && meas.length) { meas.pop(); refresh(); hint(); } else undo(); };
      $('dMeasClr').onclick = () => { meas = []; if (draft && draft.type === 'measure') { draft = null; cur = null; } refresh(); hint(); };
      $('dUndo').onclick = undoStep; $('dUndo2').onclick = undoStep; $('dRedo').onclick = redo;
      $('dDel').onclick = () => { if (!state.sel) return; if (String(state.sel).startsWith('hose:')) { if (!state.hoseOv[state.sel]) return; undoPush(); delete state.hoseOv[state.sel]; renderSoon('Putting the hose lay back…'); return; } undoPush(); state.shapes = state.shapes.filter(s => String(s.id) !== String(state.sel)); state.sel = null; renderSoon('Removing drawing…'); };
      $('dClr').onclick = () => { const keep = APPN === 'Groundwork' ? state.shapes.filter(SP.isSpShape) : []; if (state.shapes.length === keep.length) return; if (!window.confirm(keep.length ? 'Remove every Groundwork drawing from the plan? (The Sandpit work stays: it is read only here.)' : 'Remove every drawing from the plan?')) return; undoPush(); state.shapes = keep; state.bldHide = false; state.sel = null; setTool(null); renderSoon('Clearing drawings…'); };
      $('dCatReset').onclick = () => { if (!state.shapes.some(x => x.cat && x.fi != null)) return; undoPush(); for (const x of state.shapes) if (x.cat) delete x.fi; renderSoon('Resetting FI values…'); };
      window.__catSet = (id, fn) => { const x = shape(id); if (!x) return; undoPush(); fn(x); renderSoon(); };
      let faPush = false;
      const styleChanged = e => {
        const s = state.sel && shape(state.sel);
        if (s) { if (!(e && (e.target === $('dFa') || e.target === $('dLo')))) undoPush(); applySt(s, readCtl()); renderSoon(); }
        else { if (MARK_T[state.tool]) { state.styleDef = state.styleDef || {}; state.styleDef[state.tool] = readCtl(); } refresh(); }   // with a drawing tool picked and nothing selected: that tool's default
        fillUi();
      };
      $('dCol').addEventListener('change', styleChanged); $('dFc').addEventListener('change', styleChanged); $('dAht').addEventListener('change', styleChanged); $('dAhs').addEventListener('change', styleChanged); $('dW').addEventListener('change', styleChanged); $('dFill').addEventListener('change', styleChanged); $('dArea').addEventListener('change', styleChanged);
      $('dFa').addEventListener('input', () => { if (!faPush) { faPush = true; undoPush(); } $('dFaVal').textContent = $('dFa').value + '%'; const s = state.sel && shape(state.sel); if (s && s.fill) { s.fa = (+$('dFa').value || 30) / 100; for (const el of plan.querySelectorAll('.shf[data-sid="' + s.id + '"]')) el.setAttribute('fill-opacity', s.fa); } });
      $('dFa').addEventListener('change', e => { faPush = false; styleChanged(e); });
      let loPush = false;
      for (const b of document.querySelectorAll('button[data-lwfor]')) b.addEventListener('click', e => {   // - / + beside a line width: the next thinner or thicker width in its list
        e.preventDefault(); const sel = $(b.dataset.lwfor); if (!sel || sel.disabled) return; const cur = +sel.value, vals = [...new Set([...sel.options].map(o => +o.value).filter(v => isFinite(v)))].sort((a, c) => a - c);
        const nx = +b.dataset.step > 0 ? vals.find(v => v > cur + 1e-9) : vals.slice().reverse().find(v => v < cur - 1e-9); if (nx == null) return;
        sel.value = [...sel.options].find(o => Math.abs(+o.value - nx) < 1e-9).value; sel.dispatchEvent(new Event('change', { bubbles: true }));
      });
      for (const [id, key] of [['dUn', 'un'], ['dAu', 'au']]) $(id).addEventListener('change', () => { const s = state.sel != null && shape(state.sel); if (!s) return; undoPush(); if ($(id).value) s[key] = $(id).value; else delete s[key]; renderSoon(); });
      { // Rotation in the properties: - and + turn the selected drawing 1° (Shift: 15°); typing an angle sets it
        const turn = (s, d) => { if (!s || s.hose || !s.pts || s.pts.length < 2 || !isFinite(d) || Math.abs(d) < 1e-9) return; undoPush(); SP.rotateShape(s, d); s.touched = true; $('dRot').value = String(Math.round((+s.rot || 0) * 10) / 10); liveUpdate(s); refresh(); renderSoon(); };
        const selS = () => state.sel != null && shape(state.sel);
        $('dRotM').addEventListener('click', e => turn(selS(), e.shiftKey ? -15 : -1));
        $('dRotP').addEventListener('click', e => turn(selS(), e.shiftKey ? 15 : 1));
        const typed = () => { const s = selS(); if (!s) return; const v = parseFloat($('dRot').value); if (!isFinite(v)) { $('dRot').value = String(Math.round((+s.rot || 0) * 10) / 10); return; } turn(s, SP.normDeg(v) - (+s.rot || 0)); };
        $('dRot').addEventListener('change', typed); $('dRot').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); typed(); $('dRot').blur(); } e.stopPropagation(); });
      }
      $('dLo').addEventListener('input', () => { $('dLoVal').textContent = $('dLo').value + '%'; const s = state.sel && shape(state.sel); if (!s) return; if (!loPush) { loPush = true; undoPush(); } if (typeof s.lo === 'number') delete s.lo; s.lop = (+$('dLo').value || 100) / 100; for (const el of plan.querySelectorAll('.shp[data-sid="' + s.id + '"], .shd[data-lid="' + s.id + '"]')) el.setAttribute(el.classList.contains('shd') ? 'fill-opacity' : 'stroke-opacity', s.lop); });
      $('dLo').addEventListener('change', e => { loPush = false; styleChanged(e); });
      // pointer handling
      const liveUpdate = s => {
        const gm = SP.markupGeom(s, tfNow(), state.model.plan.D); for (const el of plan.querySelectorAll('[data-sid="' + s.id + '"]')) for (const n in gm) if (n !== 'hd') el.setAttribute(n, typeof gm[n] === 'number' ? gm[n].toFixed(2) : gm[n]);
        for (const el of plan.querySelectorAll('[data-hid="' + s.id + '"]')) el.setAttribute('d', gm.hd || '');
        const lb = plan.querySelector('[data-lid="' + s.id + '"]'); if (lb && lb.classList.contains('catl')) { const lp = SP.markupLabel(s, tfNow()); lb.setAttribute('transform', 'translate(' + lp[0].toFixed(2) + ' ' + lp[1].toFixed(2) + ')'); const lh = plan.querySelector('.catlh[data-cid="' + s.id + '"]'); if (lh) lh.setAttribute('transform', 'translate(' + lp[0].toFixed(2) + ' ' + lp[1].toFixed(2) + ')'); } else if (lb && lb.classList.contains('shd')) { const dl = SP.dimLabel(s, tfNow()); lb.setAttribute('transform', 'translate(' + dl.x.toFixed(2) + ' ' + dl.y.toFixed(2) + ') rotate(' + dl.ang.toFixed(2) + ')'); lb.textContent = dl.text; } else if (lb && SP.isClosedT(s.type)) { const lp = SP.markupLabel(s, tfNow()); lb.setAttribute('x', lp[0].toFixed(2)); lb.setAttribute('y', (lp[1] + 1.5 * (state.ts || 1)).toFixed(2)); }
      };
      // drag a catchment label (name and area) to a new place: the offset from the middle of the catchment is kept, so the label still follows the catchment when that is moved
      let lm = null;
      plan.addEventListener('pointerdown', e => {
        if (state.busy || !ok() || (e.button && e.button !== 0) || !svgEl() || (state.tool && !isEdit()) || plan.classList.contains('panmode')) return;
        const h = e.target.closest && e.target.closest('.catlh'); if (!h) return; const s = shape(h.dataset.cid), q = toSheet(e); if (!s || !q) return;
        e.preventDefault(); e.stopImmediatePropagation(); lm = { s, snap: snap(), g0: toGround(q), lo0: Array.isArray(s.lo) ? s.lo.slice() : [0, 0], c0: [e.clientX, e.clientY], moved: false };
        try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      }, true);
      plan.addEventListener('pointermove', e => {
        if (!lm) return; if (!lm.moved && Math.hypot(e.clientX - lm.c0[0], e.clientY - lm.c0[1]) < 3) return; lm.moved = true;
        const q = toSheet(e); if (!q) return; const g = toGround(q); lm.s.lo = [lm.lo0[0] + g[0] - lm.g0[0], lm.lo0[1] + g[1] - lm.g0[1]]; liveUpdate(lm.s);
      });
      plan.addEventListener('pointerup', () => { if (!lm) return; const was = lm; lm = null; if (was.moved) { undoPushRaw(was.snap); renderSoon(); } });
      plan.addEventListener('pointercancel', () => { lm = null; });
      // Shift + drag on a catchment (with no drawing tool on) moves the whole catchment, its label with it; without Shift a drag pans or selects as before
      // a marker on the layout plan that follows the cursor along a drainage long section (in its window): a line across the pipe at that chainage, with the chainage beside it
      window.__planCursor = (pt, dir, label) => {
        const svg = svgEl(); let g = svg && svg.querySelector('#lsCursor'); if (!pt || !svg || state.sheet !== 0 || !state.model) { if (g) g.remove(); return; }
        if (!g) { g = document.createElementNS(NS, 'g'); g.id = 'lsCursor'; g.setAttribute('pointer-events', 'none'); svg.appendChild(g); }
        const tf = tfNow(), q = tf(pt[0], pt[1]), q2 = tf(pt[0] + dir[0], pt[1] + dir[1]), ux = q2[0] - q[0], uy = q2[1] - q[1], ul = Math.hypot(ux, uy) || 1, nx = -uy / ul, ny = ux / ul, L = 12, fs = 3.2 * (state.ts || 1);
        g.innerHTML = `<path d="M${(q[0] - nx * L).toFixed(2)} ${(q[1] - ny * L).toFixed(2)}L${(q[0] + nx * L).toFixed(2)} ${(q[1] + ny * L).toFixed(2)}" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><path d="M${(q[0] - nx * L).toFixed(2)} ${(q[1] - ny * L).toFixed(2)}L${(q[0] + nx * L).toFixed(2)} ${(q[1] + ny * L).toFixed(2)}" stroke="#e4572e" stroke-width="0.8" stroke-linecap="round"/>`
          + `<circle cx="${q[0].toFixed(2)}" cy="${q[1].toFixed(2)}" r="1.3" fill="#e4572e" stroke="#fff" stroke-width="0.4"/><text x="${(q[0] + nx * (L + 1.5)).toFixed(2)}" y="${(q[1] + ny * (L + 1.5) + fs * 0.35).toFixed(2)}" text-anchor="${nx >= 0 ? 'start' : 'end'}" font-size="${fs.toFixed(2)}" font-weight="700" font-family="Helvetica, Arial, sans-serif" fill="#e4572e" stroke="#fff" stroke-width="${(0.9 * (state.ts || 1)).toFixed(2)}" paint-order="stroke">${String(label || '').replace(/[<&>]/g, '')}</text>`;
      };
      // proposed lots: right-click (or double-click) a lot's label to rename it, or give it back its number; the name is kept with a point in the lot, so it stays with that lot
      const plotHit = e => { if (!plan.contains(e.target)) return null; for (const g of plan.querySelectorAll('g.plbl')) { const r = g.getBoundingClientRect(); if (e.clientX >= r.left - 2 && e.clientX <= r.right + 2 && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2) return +g.getAttribute('data-i'); } return null; };
      const plotRename = i => { const L = window.__plotsNow ? window.__plotsNow() : [], l = L[i]; if (!l) return; window.__askText('Proposed lot name', [['Name (shown on the plan)', l.name]], v => { const t = String(v[0] || '').trim().toUpperCase(); if (!t || t === l.name) return; undoPush();
        const inR = (r, p) => { let k = false; for (let a = 0, b = r.length - 1; a < r.length; b = a++) { const A = r[a], B = r[b]; if ((A[1] > p[1]) !== (B[1] > p[1]) && p[0] < (B[0] - A[0]) * (p[1] - A[1]) / (B[1] - A[1]) + A[0]) k = !k; } return k; };
        state.plotNames = (state.plotNames || []).filter(e => !inR(l.ring, e.p)).concat([{ p: [+l.at[0].toFixed(2), +l.at[1].toFixed(2)], name: t }]); renderSoon(); setStatus(l.name + ' is now ' + t + '.', 'ok'); }); };
      window.addEventListener('contextmenu', e => { if (state.tool || !window.__cmShow || state.sheet > 0) return; const i = plotHit(e); if (i == null) return; e.preventDefault(); e.stopImmediatePropagation(); const L = window.__plotsNow ? window.__plotsNow() : [], l = L[i]; if (!l) return;
        window.__cmShow(e.clientX, e.clientY, [{ head: l.name }, { label: 'Rename…', fn: () => plotRename(i) }, ...(l.typed ? [{ label: 'Back to its number (PROPOSED LOT ' + (i + 1) + ')', fn: () => { undoPush(); const inR = (r, p) => { let k = false; for (let a = 0, b = r.length - 1; a < r.length; b = a++) { const A = r[a], B = r[b]; if ((A[1] > p[1]) !== (B[1] > p[1]) && p[0] < (B[0] - A[0]) * (p[1] - A[1]) / (B[1] - A[1]) + A[0]) k = !k; } return k; }; state.plotNames = (state.plotNames || []).filter(e => !inR(l.ring, e.p)); renderSoon(); } }] : [])]); }, true);
      window.addEventListener('dblclick', e => { if (state.tool || state.sheet > 0) return; const i = plotHit(e); if (i == null) return; e.preventDefault(); e.stopImmediatePropagation(); plotRename(i); }, true);
      // Shift + drag a lot's house number (or its lot on plan) to move the label; the move is kept in ground metres, so it stays put at any scale
      let hmv = null;
      window.addEventListener('pointerdown', e => {
        if (!e.shiftKey || state.tool || state.busy || !ok() || (e.button && e.button !== 0) || !svgEl() || draft || state.sheet > 0 || !plan.contains(e.target)) return;
        let hit = null, ha = Infinity; for (const t of plan.querySelectorAll('text.hnum')) { const r = t.getBoundingClientRect(); if (e.clientX >= r.left - 2 && e.clientX <= r.right + 2 && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2 && r.width * r.height < ha) { ha = r.width * r.height; hit = t; } }
        if (!hit) return; const q = toSheet(e); if (!q) return; e.preventDefault(); e.stopImmediatePropagation();
        const key = hit.getAttribute('data-k'), els = [...plan.querySelectorAll('text.hnum')].filter(t => t.getAttribute('data-k') === key), o0 = (state.numOff || {})[key];
        hmv = { key, els, q0: q, g0: toGround(q), orig: o0 ? o0.slice() : [0, 0], moved: false }; try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } plan.style.cursor = 'move';
      }, true);
      window.addEventListener('pointermove', e => { if (!hmv) return; const q = toSheet(e); if (!q) return; e.stopImmediatePropagation(); const dx = q[0] - hmv.q0[0], dy = q[1] - hmv.q0[1]; if (!hmv.moved && Math.hypot(dx, dy) < 0.4) return; hmv.moved = true; for (const t of hmv.els) t.setAttribute('transform', `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`); }, true);
      const hEnd = e => { if (!hmv) return; const m = hmv; hmv = null; plan.style.cursor = ''; e.stopImmediatePropagation(); if (!m.moved) return; const q = toSheet(e); if (!q) { renderSoon(); return; } const g = toGround(q);
        window.__undoPush(); state.numOff = Object.assign({}, state.numOff || {}, { [m.key]: [+(m.orig[0] + g[0] - m.g0[0]).toFixed(2), +(m.orig[1] + g[1] - m.g0[1]).toFixed(2)] }); renderSoon('Moving the lot label…'); setStatus('Lot label moved. Right-click it to put it back (Ctrl + Z undoes it).', 'ok'); };
      window.addEventListener('pointerup', hEnd, true); window.addEventListener('pointercancel', hEnd, true);
      window.addEventListener('contextmenu', e => {   // right-click a lot label: put it back (one, or all of them)
        if (state.tool || !plan.contains(e.target) || !window.__cmShow || state.sheet > 0) return; let hit = null; for (const t of plan.querySelectorAll('text.hnum')) { const r = t.getBoundingClientRect(); if (e.clientX >= r.left - 2 && e.clientX <= r.right + 2 && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2) { hit = t; break; } }
        if (!hit) return; e.preventDefault(); e.stopImmediatePropagation(); const key = hit.getAttribute('data-k'), N = state.numOff || {}, n = Object.keys(N).length;
        window.__cmShow(e.clientX, e.clientY, [{ head: 'Lot label' + (/^\d/.test(key) ? ' – ' + key : '') }, { label: 'Shift + drag to move it', fn: () => setStatus('Hold Shift and drag a house number (or lot on plan) to move it.', 'ok') },
          ...(N[key] ? [{ label: 'Put this label back', fn: () => { window.__undoPush(); const o = Object.assign({}, N); delete o[key]; state.numOff = o; renderSoon(); } }] : []),
          ...(n ? [{ label: 'Put all lot labels back (' + n + ' moved)', fn: () => { window.__undoPush(); state.numOff = {}; renderSoon(); } }] : [])]); }, true);
      let cmv = null;
      const inRing = (R, p) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
      const ringArea = R => { let a = 0; for (let i = 0, j = R.length - 1; i < R.length; j = i++) a += (R[j][0] + R[i][0]) * (R[j][1] - R[i][1]); return Math.abs(a) / 2; };
      plan.addEventListener('pointerdown', e => {
        if (!e.shiftKey || state.tool || state.busy || !ok() || (e.button && e.button !== 0) || !svgEl() || draft || state.sheet > 0) return;
        if (e.target.closest && e.target.closest('.catlh, .vh, .rh, .cn, .pbx')) return;
        const q = toSheet(e); if (!q) return; const g = toGround(q);
        let best = null, ba = Infinity;   // the smallest catchment under the pointer (so one drawn inside another can be picked)
        for (const x of state.shapes) { if (!(x.cat || (x.type === 'polygon' && x.from && (x.from.catpt || x.from.catline || x.from.catext || x.from.slice)))) continue; if (!x.pts || x.pts.length < 3 || (window.__onThisPlan && !window.__onThisPlan(x))) continue;
          const P = SP.effPts ? SP.effPts(x) : x.pts; if (!inRing(P, g)) continue; const a = ringArea(P); if (a < ba) { ba = a; best = x; } }
        if (!best) return;
        e.preventDefault(); e.stopImmediatePropagation();
        cmv = { s: best, snap: snap(), g0: g, orig: best.pts.map(p => p.slice()), c0: [e.clientX, e.clientY], moved: false };
        try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        if (state.sel !== best.id) select(best.id);
      }, true);
      plan.addEventListener('pointermove', e => {
        if (!cmv) return; if (!cmv.moved && Math.hypot(e.clientX - cmv.c0[0], e.clientY - cmv.c0[1]) < 3) return; cmv.moved = true; e.stopImmediatePropagation();
        const q = toSheet(e); if (!q) return; const g = toGround(q), dx = g[0] - cmv.g0[0], dy = g[1] - cmv.g0[1];
        setPts(cmv.s, cmv.orig.map(p => [p[0] + dx, p[1] + dy])); liveUpdate(cmv.s); refresh();
      }, true);
      plan.addEventListener('pointerup', e => { if (!cmv) return; e.stopImmediatePropagation(); const was = cmv; cmv = null; if (was.moved) { was.s.touched = true; undoPushRaw(was.snap); renderSoon('Moving the catchment…'); setStatus('Moved ' + (was.s.name ? 'catchment ' + was.s.name : 'the catchment') + '. Ctrl + Z puts it back.', 'ok'); } }, true);
      plan.addEventListener('pointercancel', () => { if (cmv) { setPts(cmv.s, cmv.orig); cmv = null; renderSoon(); } });
      plan.addEventListener('pointerdown', e => {
        if (state.busy || !okFor() || (e.button && e.button !== 0) || !svgEl()) return;
        if (state.tool && !isEdit()) {
          e.preventDefault(); press = { x: e.clientX, y: e.clientY, id: e.pointerId };
          if (!draft && (state.tool === 'rect' || state.tool === 'circle' || state.tool === 'detail' || state.tool === 'detailp') && ok()) {   // a rectangle or circle can also be dragged out: the first corner (or the centre) goes down now
            const q = toSheet(e); if (q) { const sh = dSnap(q, e); press.started = true; addPoint(sh ? sh.g : toGround(q), sh ? sh.q : q); try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } }
          }
          return;
        }
        if ((state.tool && !isEdit()) || plan.classList.contains('panmode') || state.sheet > 0) return;   // with no tool (or an Edit tool) a click picks the object under the pointer
        const t = e.target, vh = t.closest && t.closest('.vh'); let hit = t.closest && t.closest('.shph');
        const rhh = t.closest && t.closest('.rh');
        if (rhh) {   // the rotation handle: turn the drawing about its centre
          const s = state.sel != null && shape(state.sel), q = toSheet(e); if (!s || !q || s.hose) return; e.preventDefault(); e.stopPropagation();
          const c = SP.rotCentre(s), g0 = toGround(q); rd = { s, c, a0: Math.atan2(g0[1] - c[1], g0[0] - c[0]), base: { pts: s.pts.map(p => p.slice()), lo: Array.isArray(s.lo) ? s.lo.slice() : s.lo, rot: +s.rot || 0 }, snap: snap(), moved: false };
          plan.classList.add('rotating'); try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } refresh(); return;
        }
        if (hit && state.tool === 'editimp') { const hs0 = shape(hit.dataset.sid); if (!(hs0 && hs0.imp)) hit = null; }
        if (hit && state.tool === 'editcat') { const hs1 = shape(hit.dataset.sid); if (!(hs1 && hs1.cat)) hit = null; }
        if (hit && state.tool === 'editstruct') { const hs2 = shape(hit.dataset.sid); if (!(hs2 && hs2.struct)) hit = null; }
        if (hit && state.tool === 'edithose') { const hs3 = shape(hit.dataset.sid); if (!(hs3 && hs3.hose)) hit = null; }   // Edit pavement area only touches pavement areas
        if (hit && !state.tool) { const hs4 = shape(hit.dataset.sid); if (!hs4 || hs4.hose) hit = null; }   // hose lays are changed with their own tool
        if (!vh && !hit) { if (state.sel && !(t.closest && (t.closest('.cn') || t.closest('.pbx')))) select(null); return; }
        const id = vh ? state.sel : hit.dataset.sid, s = shape(id), q = toSheet(e); if (!s || !q) return; e.preventDefault();
        if (vh && e.shiftKey) {   // Shift + click on a corner: delete it
          const i = +vh.getAttribute('data-i'); e.stopPropagation();
          if (fixedPts(s) || (s.hose && i === 0)) { setStatus('That corner cannot be deleted (this kind of drawing keeps its points).', 'warn'); return; }
          if (s.pts.length <= minPts(s)) { setStatus('A ' + (s.type === 'polygon' ? 'polygon needs at least three' : 'line needs at least two') + ' corners.', 'warn'); return; }
          undoPush(); const np = s.pts.map(p => p.slice()); np.splice(i, 1); setPts(s, np); if (Array.isArray(s.fr)) s.fr.splice(i, 1); if (Array.isArray(s.z)) s.z.splice(i, 1); renderSoon('Removing corner…'); return;
        }
        const insEdge = !vh && e.shiftKey && canIns(s) ? edgeHit(s, q) : null;   // Shift + click on a side: a new corner there (Shift + drag still moves the drawing straight)
        if (!vh && String(state.sel) !== String(id) && !insEdge) { select(id); return; }   // the first click only selects; once selected, a drag moves it (Ctrl copies, Shift keeps it straight)
        if (insEdge && String(state.sel) !== String(id)) select(id);
        if (s.hose && !vh && !insEdge) return;   // a hose lay is reshaped by its corners; it is not moved as a whole
        if (vh && snapOn) { snapSkip = s.id; snapPts = null; }   // a corner being dragged snaps to everything but its own drawing
        mv = { snap: snap(), s, vh: vh ? +vh.getAttribute('data-i') : -1, g0: toGround(q), q0: q, orig: s.pts.map(p => p.slice()), moved: false, c0: [e.clientX, e.clientY], dup: !vh && (e.ctrlKey || e.metaKey), copied: false, insAt: insEdge };
        try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      });
      plan.addEventListener('pointermove', e => {
        if (rd) {
          const q = toSheet(e); if (!q) return; const g = toGround(q); let d = (Math.atan2(g[1] - rd.c[1], g[0] - rd.c[0]) - rd.a0) * 180 / Math.PI;
          const tot = e.shiftKey ? Math.round((rd.base.rot + d) / 15) * 15 : Math.round((rd.base.rot + d) * 10) / 10; d = tot - rd.base.rot;   // whole tenths of a degree; Shift: 15° steps
          rd.moved = true; SP.rotateShape(rd.s, d, rd.c, rd.base); liveUpdate(rd.s); refresh(); return;
        }
        if (mv) {
          let q = toSheet(e); if (!q) return; if (mv.insAt && mv.s.hose) return;
          if (!mv.moved && Math.hypot(e.clientX - mv.c0[0], e.clientY - mv.c0[1]) < 3) return; mv.moved = true;
          if (e.shiftKey) { const ax = q[0] - mv.q0[0], ay = q[1] - mv.q0[1]; q = Math.abs(ax) >= Math.abs(ay) ? [q[0], mv.q0[1]] : [mv.q0[0], q[1]]; }   // Shift: only along the sheet's horizontal or vertical
          const shv = mv.vh >= 0 ? dSnap(q, e) : null; snapHit = shv ? { p: shv.q, kind: shv.kind } : (snapOn ? null : snapHit);
          const g = toGround(q); let dx = g[0] - mv.g0[0], dy = g[1] - mv.g0[1]; if (shv) { dx = shv.g[0] - mv.orig[mv.vh][0]; dy = shv.g[1] - mv.orig[mv.vh][1]; }
          if (mv.dup && !mv.copied) {   // Ctrl: the copy is made as the drag starts, and it is the copy that moves
            mv.copied = true; const c = JSON.parse(JSON.stringify(mv.s)); c.id = state.shapeSeq++; delete c.auto; delete c.touched; if (c.cat) { c.name = catName(SP.CAT_KIND[SP.catKind(c)].pre); delete c.fi; } delete c.from; state.shapes.push(c); state.sel = c.id; render();
            mv.s = c; mv.orig = c.pts.map(p => p.slice());
          }
          const whole = mv.vh < 0 || (mv.s.type === 'circle' && mv.vh === 0);   // dragging the drawing itself (or a circle's centre) moves all of it
          if (!whole && mv.s.type === 'rect' && mv.orig.length === 4) setPts(mv.s, SP.rectDrag(mv.orig, mv.vh, [mv.orig[mv.vh][0] + dx, mv.orig[mv.vh][1] + dy]));   // a rectangle stays a rectangle
          else setPts(mv.s, mv.orig.map((p, j) => whole || j === mv.vh ? [p[0] + dx, p[1] + dy] : p.slice()));
          liveUpdate(mv.s); refresh(); return;
        }
        if (state.tool === 'measure' && okFor()) { const q = toSheet(e); if (q) { const sp = mSnap(q, e); cur = sp.q; snapHit = sp.kind ? { p: sp.q, kind: sp.kind } : null; later(); } return; }
        if (state.tool && !isEdit() && state.tool !== 'textbox' && ok() && (draft || snapOn)) {
          const q0 = toSheet(e); if (!q0) return; const sh = dSnap(q0, e); snapHit = sh ? { p: sh.q, kind: sh.kind } : null;
          if (draft) cur = sh ? sh.q : constrain(q0, e); later();
        }
      });
      const up = e => {
        if (rd) { const was = rd; rd = null; plan.classList.remove('rotating'); if (was.moved) { was.s.touched = true; undoPushRaw(was.snap); renderSoon(); } refresh(); return; }
        if (mv) { const was = mv; mv = null; if (snapSkip != null) { snapSkip = null; snapPts = null; snapHit = null; }
          if (!was.moved && was.insAt) { undoPushRaw(was.snap); insertAt(was.s, was.insAt); if (was.s.type === 'line') was.s.type = 'poly'; was.s.touched = true; renderSoon('Adding corner…'); return; }
          if (was.moved || was.ins) { if (was.s) was.s.touched = true; undoPushRaw(was.snap); renderSoon(); } return; }
        if (!press || e.pointerId !== press.id) return; const p0 = press; press = null;
        if (p0.started) {   // pressed with a rectangle or circle tool: a drag finishes it where the button comes up; a plain click leaves it waiting for the second click
          if (draft && Math.hypot(e.clientX - p0.x, e.clientY - p0.y) > 8) { const q1 = toSheet(e); if (q1) { const sh = dSnap(q1, e), qc = sh ? sh.q : constrain(q1, e); addPoint(sh ? sh.g : toGround(qc), qc); } }
          return;
        }
        if (!state.tool || Math.hypot(e.clientX - p0.x, e.clientY - p0.y) > 8) return;
        let q = toSheet(e); if (!q) return;
        if (state.tool === 'textbox') {   // one click: the box is centred on it, then the text is asked for
          const g = toGround(q), u = { id: state.noteSeq++, text: '', x: g[0], y: g[1], off: [0, 0], tb: true }; Object.assign(u, JSON.parse(JSON.stringify(state.noteDef))); u.ml = state.curLayer || 'm0';
          undoPush(); state.userNotes.push(u); setTool(null); renderSoon('Adding text box…'); openNote(u); return;
        }
        if (state.tool === 'callout') {   // first click: where the arrowhead points; second click: where the text box goes; then the text is asked for
          const shc = !draft ? dSnap(q, e) : null; if (shc) q = shc.q; const g = shc ? shc.g : toGround(q);
          if (!draft) { draft = { type: 'callout', pts: [g] }; cur = q; refresh(); hint(); return; }
          const tp = tfNow()(draft.pts[0][0], draft.pts[0][1]), u = { id: state.noteSeq++, text: '', x: draft.pts[0][0], y: draft.pts[0][1], off: [q[0] - tp[0], q[1] - tp[1]] }; Object.assign(u, JSON.parse(JSON.stringify(state.noteDef))); u.ml = state.curLayer || 'm0';
          draft = null; cur = null; undoPush(); state.userNotes.push(u); setTool(null); renderSoon('Adding callout…'); openNote(u); return;
        }
        if (state.tool === 'catpt') { catchmentAt(toGround(q)); return; }
        if (state.tool === 'qpt') { if (window.__flowsAt) window.__flowsAt(toGround(q)); return; }
        if (state.tool === 'offs' || state.tool === 'join' || state.tool === 'brk' || state.tool === 'vz') { lineTool(q, e); return; }
        if (state.tool === 'svcp') { const sh = dSnap(q, e); svcPtAdd(sh ? sh.g : toGround(q)); return; }
        if (state.tool === 'pitpipe') { const sh = dSnap(q, e); if (window.__drnClick) window.__drnClick(sh ? sh.g : toGround(q)); return; }
        if (state.tool === 'measure') { const sp = mSnap(q, e); addPoint(sp.g, sp.q); return; }
        const sh = dSnap(q, e), qc = sh ? sh.q : constrain(q, e); addPoint(sh ? sh.g : toGround(qc), qc);
      };
      plan.addEventListener('pointerup', up); plan.addEventListener('pointercancel', () => { mv = null; press = null; if (rd) { const was = rd; rd = null; plan.classList.remove('rotating'); SP.rotateShape(was.s, 0, was.c, was.base); renderSoon(); } });
      plan.addEventListener('dblclick', e => {
        if (state.tool === 'poly' || state.tool === 'xsec' || state.tool === 'pad' || state.tool === 'dpave' || state.tool === 'sbnd' || state.tool === 'fl' || state.tool === 'rwall' || state.tool === 'plb' || state.tool === 'svcl' || state.tool === 'catline' || state.tool === 'catcut' || state.tool === 'polygon' || state.tool === 'imp' || state.tool === 'cat' || state.tool === 'struct' || state.tool === 'measure') { e.preventDefault(); finish(); return; }
        if (!isEdit() || state.busy || !ok()) return; const s = state.sel && shape(state.sel); if (!s || fixedPts(s)) return;
        let vhi = -1;   // (the pointer is captured by the plan, so the corner under the pointer is found by position)
        for (const h of plan.querySelectorAll('.vh')) { const r = h.getBoundingClientRect(); if (Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) <= Math.max(10, r.width)) { vhi = +h.getAttribute('data-i'); break; } }
        if (vhi >= 0) {   // double-click a corner: remove it
          if (s.pts.length > minPts(s)) { e.preventDefault(); undoPush(); const np = s.pts.map(p => p.slice()); np.splice(vhi, 1); setPts(s, np); if (Array.isArray(s.fr)) s.fr.splice(vhi, 1); if (Array.isArray(s.z)) s.z.splice(vhi, 1); renderSoon('Removing corner…'); }
          return;
        }
        const eh = edgeHit(s, toSheet(e));   // double-click on an edge: add a corner there
        if (eh) { e.preventDefault(); undoPush(); insertAt(s, eh); renderSoon('Adding corner…'); }
      });
      document.addEventListener('keydown', e => {
        const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return; if (!$('noteDlg').hidden) return;
        if ((e.ctrlKey || e.metaKey) && /^z$/i.test(e.key) && !e.shiftKey && ok()) { e.preventDefault(); undoStep(); }
        else if ((e.ctrlKey || e.metaKey) && (/^y$/i.test(e.key) || (/^z$/i.test(e.key) && e.shiftKey)) && ok()) { e.preventDefault(); redo(); }
        else if (e.key === 'Escape' && filPick) { filPickSet(false); setStatus('', ''); }
        else if (!e.ctrlKey && !e.metaKey && !e.altKey && !draft && /^[pltdmfarcq]$/i.test(e.key) && ok() && !document.body.classList.contains('wsPhone')) {   // one-key tools: P polyline, L line, T text box, D dimension, M measure, F fillet a corner, A arrow, R rectangle, C circle, Q callout
          const k = e.key.toLowerCase(); e.preventDefault();
          if (k === 'f') { if (state.tool) setTool(null); filPickSet(true); return; }
          const n = { p: 'poly', l: 'line', t: 'textbox', d: 'dim', m: 'measure', a: 'arrow', r: 'rect', c: 'circle', q: 'callout' }[k], b = tools[n]; if (!b || b.disabled) return; if (state.tool !== n) setTool(n);
        }
        else if (e.key === 'Escape') { if (draft) { draft = null; cur = null; refresh(); hint(); } else if (isEdit() && state.sel) select(null); else if (state.tool) setTool(null); else if (state.sel) select(null); }
        else if (e.key === 'Enter' && draft && (draft.type === 'poly' || draft.type === 'polygon' || draft.type === 'measure' || draft.imp || draft.cat || draft.struct)) { e.preventDefault(); finish(); }
        else if ((e.key === 'Backspace' || e.key === 'Delete') && (draft || state.sel)) { e.preventDefault(); if (draft) $('dUndo').click(); else $('dDel').click(); }
      });
      // ---- right-click menu on a drawing (or a callout / text box): corners, fillets, draw order, convert to another kind, duplicate, delete
      const cm = document.createElement('div'); cm.id = 'ctxMenu'; cm.hidden = true; document.body.appendChild(cm);
      const cmClose = () => { cm.hidden = true; cm.innerHTML = ''; };
      document.addEventListener('pointerdown', e => { if (!cm.hidden && !cm.contains(e.target)) cmClose(); }, true);
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !cm.hidden) cmClose(); });
      window.addEventListener('blur', cmClose); window.addEventListener('resize', cmClose);
      const cmShow = (x, y, items) => { window.__cmShowSet = 1; items = svAdd(x, y, items);
        cm.innerHTML = '';
        for (const it of items) {
          if (it === '-') { cm.appendChild(Object.assign(document.createElement('div'), { className: 'cmSep' })); continue; }
          if (it.head) { cm.appendChild(Object.assign(document.createElement('div'), { className: 'cmHead', textContent: it.head })); continue; }
          const b = document.createElement('button'); b.type = 'button'; b.className = 'cmItem'; b.textContent = it.label; if (it.key) { const k = document.createElement('span'); k.className = 'cmKey'; k.textContent = it.key; b.appendChild(k); }
          b.disabled = !!it.off; b.onclick = () => { cmClose(); it.fn(); }; cm.appendChild(b);
        }
        while (cm.lastChild && cm.lastChild.className === 'cmSep') cm.lastChild.remove();
        cm.hidden = false; const W = cm.offsetWidth, H = cm.offsetHeight; cm.style.left = Math.max(4, Math.min(x, innerWidth - W - 4)) + 'px'; cm.style.top = Math.max(4, Math.min(y, innerHeight - H - 4)) + 'px';
      };
      const KIND = { line: 'Line', arrow: 'Arrow', arc: 'Arc', poly: 'Polyline', dim: 'Dimension', rect: 'Rectangle', circle: 'Circle', polygon: 'Polygon' };
      const ptsAs = (s, closed) => {   // the drawing's outline as a run of ground points (a circle or arc made of short straight sides)
        if (s.type === 'circle') return SP.circlePts(s.pts[0], Math.hypot(s.pts[1][0] - s.pts[0][0], s.pts[1][1] - s.pts[0][1]), 48);
        if (s.type === 'arc' && s.pts.length >= 3) return SP.arcPts(s.pts[0], s.pts[1], s.pts[2]);
        const P = s.pts.map(p => p.slice()); if (!closed && (s.type === 'polygon' || s.type === 'rect') && P.length > 2) P.push(P[0].slice()); return P;
      };
      const convOpts = s => {   // what a drawing can become
        const o = [], two = s.type === 'dim' || (s.pts.length === 2 && (s.type === 'line' || s.type === 'arrow' || s.type === 'poly'));
        if (s.imp || s.cat || s.struct) { o.push(['markup', 'Polygon (plain drawing)']); if (!s.imp) o.push(['imp', 'Pavement area']); if (!s.cat) o.push(['cat', 'Catchment']); if (!s.struct) o.push(['struct', 'Structure']); return o; }
        if (two) for (const t of ['line', 'arrow', 'dim']) if (t !== s.type) o.push([t, KIND[t]]);
        if (s.type !== 'poly' && s.type !== 'dim' && s.type !== 'arrow' && !(s.type === 'line' && s.pts.length < 2)) o.push(['poly', 'Polyline']);
        if (s.type !== 'polygon' && (isClosedLike(s) || s.pts.length >= 3)) o.push(['polygon', 'Polygon']);
        if (s.type === 'polygon' || s.type === 'rect' || s.type === 'circle') { o.push(['imp', 'Pavement area']); o.push(['cat', 'Catchment']); o.push(['struct', 'Structure']); }
        return o;
      };
      const isClosedLike = s => s.type === 'rect' || s.type === 'circle' || s.type === 'arc';
      const convert = (s, to) => {
        undoPush(); const closedNow = s.type === 'polygon' || s.type === 'rect' || s.type === 'circle'; if (SP.hasFil(s)) s.pts = SP.effPts(s).map(p => p.slice()); delete s.fr;
        if (to === 'markup') { delete s.imp; delete s.cat; delete s.struct; delete s.name; delete s.fi; s.type = 'polygon'; }
        else if (to === 'imp' || to === 'cat' || to === 'struct') { s.pts = ptsAs(s, true); s.type = 'polygon'; delete s.imp; delete s.cat; delete s.struct; delete s.fill; s[to] = true; if (to === 'cat') { s.name = s.name || catName(); s.area = true; } if ((to === 'cat' || to === 'imp') && APPN !== 'Sandpit') { $('drainMode').checked = true; } }
        else if (to === 'line' || to === 'arrow' || to === 'dim') { s.pts = [s.pts[0], s.pts[s.type === 'dim' ? 1 : s.pts.length - 1]]; s.type = to; }
        else if (to === 'poly') { s.pts = ptsAs(s, false); s.type = 'poly'; delete s.fill; delete s.area; }
        else if (to === 'polygon') { let P = ptsAs(s, true); if (!closedNow && P.length > 3) { const a = P[0], b = P[P.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) P = P.slice(0, -1); } s.pts = P; s.type = 'polygon'; }
        s.touched = true; renderSoon('Converting…');
      };
      const order = (s, how) => {
        const L = state.shapes, i = L.indexOf(s); if (i < 0) return; undoPush(); L.splice(i, 1);
        if (how === 'front') L.push(s); else if (how === 'back') L.unshift(s); else if (how === 'up') L.splice(Math.min(L.length, i + 1), 0, s); else L.splice(Math.max(0, i - 1), 0, s);
        renderSoon();
      };
      let lastR = '1.0';
      // an earthworks pad's actions (vi: the corner right-clicked, or -1): its right-click menu and its Properties both use these
      function padActions(s, vi) {
        const items = [];
          const Z = SP.padZ(s), setZ = fn => { undoPush(); s.z = fn(Z.slice()).map(v => +(+v).toFixed(3)); renderSoon('Updating the pad…'); }, num = t => { const n = parseFloat(String(t).replace(/[^0-9.+\-]/g, '')); return isFinite(n) ? n : null; };
        items.push({ head: 'Earthworks pad – batters 1:' + (+s.bat || 2) });
        if (vi >= 0) items.push({ label: 'Set the level at this corner…  (RL ' + Z[vi].toFixed(2) + ')', fn: () => window.__askText('Level at this corner', [['Finished surface level (m AHD)', Z[vi].toFixed(Math.abs(Z[vi] * 100 - Math.round(Z[vi] * 100)) > 1e-6 ? 3 : 2), 0.1]], v => { const n = num(v[0]); if (n == null) return; setZ(z => { z[vi] = n; return z; }); setStatus('Pad corner set to RL ' + n.toFixed(2) + '.', 'ok'); }) });
        items.push({ label: 'Raise or lower the pad…', fn: () => window.__askText('Raise or lower the pad', [['By how much (m): + raises it, – lowers it', '0.10']], v => { const n = num(v[0]); if (!n) return; setZ(z => z.map(x => x + n)); setStatus('Pad ' + (n > 0 ? 'raised' : 'lowered') + ' by ' + Math.abs(n).toFixed(3) + ' m.', 'ok'); }) },
          { label: 'Set one level for the whole pad…', fn: () => window.__askText('Pad level', [['Finished surface level for every corner (m AHD)', (Z.reduce((a, b) => a + b, 0) / Z.length).toFixed(2), 0.1]], v => { const n = num(v[0]); if (n == null) return; setZ(z => z.map(() => n)); setStatus('Pad flat at RL ' + n.toFixed(2) + '.', 'ok'); }) },
          { label: 'Batter slope…  (1:' + (+s.bat || 2) + ')', fn: () => window.__askText('Batter slope', [['Batter: 1 vertical in N horizontal, e.g. 1:2 or 3 – or an angle, e.g. 26°', '1:' + (+s.bat || 2)]], v => { const t = String(v[0] || '').trim(); let N = null;
            if (/°|deg/i.test(t)) { const a = parseFloat(t); if (a > 0 && a < 90) N = 1 / Math.tan(a * Math.PI / 180); } else { const m2 = /^\s*1\s*[:in ]+\s*([0-9.]+)/i.exec(t); N = m2 ? +m2[1] : parseFloat(t); }
            if (!(N >= 0.2 && N <= 50)) { setStatus('Type the batter as 1:N (N from 0.2 to 50), or an angle in degrees.', 'warn'); return; } undoPush(); s.bat = +N.toFixed(2); renderSoon('Updating the batters…'); setStatus('Pad batters now 1:' + s.bat + '.', 'ok'); }) });
        return items;
      }
      // the Properties of a selected earthworks pad: everything on its right-click menu, each corner's level, and the fillets (box: where they go, rebuilt whenever the pad changes)
      window.__padUi = box => {   // a property grid, as in a CAD properties palette: what it is on the left, its value, then the buttons that change it
        if (!box) return; box.textContent = ''; const s = (state.shapes || []).find(x => String(x.id) === String(state.sel)); if (!s || !s.pad) return;
        const Z = SP.padZ(s), mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
        const btn = (txt, fn, title) => { const b = mk('button', 'btn sm', txt); b.type = 'button'; if (title) b.title = title; b.onclick = fn || (() => {}); return b; };
        const setZ = fn => { undoPush(); s.z = fn(SP.padZ(s).slice()).map(v => +(+v).toFixed(3)); renderSoon('Updating the pad…'); };
        const flat = Z.every(z => Math.abs(z - Z[0]) < 5e-4), A = padActions(s, -1), act = re => (A.find(it => it && it.label && re.test(it.label)) || {}).fn;
        const prop = (label, value, ...ctrls) => { const r = mk('div', 'pgRow'), c = mk('span', 'pgC'); r.append(mk('span', 'pgL', label), mk('span', 'pgV', value)); c.append(...ctrls.filter(Boolean)); r.append(c); return r; };
        const g = mk('div', 'pgGrid');
        g.append(prop('Surface', surfName(s.surf), btn('Move…', () => window.__surfMoveTo(s.id), 'Move the pad to another design surface')),
          prop('Level', flat ? 'RL ' + Z[0].toFixed(3) : 'RL ' + Math.min(...Z).toFixed(3) + ' to ' + Math.max(...Z).toFixed(3) + ' (sloped)', btn('One level…', act(/one level/i), 'Set one level for the whole pad')),
          prop('Batters', '1 in ' + (+s.bat || 2), btn('Slope…', act(/batter/i), 'The batter slope: 1 vertical in N horizontal, or an angle in degrees')),
          prop('Raise / lower', '', btn('−100 mm', () => setZ(z => z.map(x => x - 0.1)), 'Lower the whole pad by 100 mm'), btn('+100 mm', () => setZ(z => z.map(x => x + 0.1)), 'Raise the whole pad by 100 mm'), btn('By…', act(/raise or lower/i), 'Raise or lower the whole pad by any amount')),
          prop('Shape', '', btn('Offset…', () => { setTool('offs'); state.lt = { a: s.id }; hint(); refresh(); }, 'A parallel copy of the pad outline, with a step up or down'), btn('Fillet…', () => fillet(s, -1), 'Round off all the corners to a radius'), SP.hasFil(s) ? btn('No fillets', () => { undoPush(); delete s.fr; renderSoon(); }, 'Take the fillets off all the corners') : null));
        box.append(g, mk('div', 'pgHd', 'Corner levels'));
        const cn = mk('div', 'padCnrs');
        Z.forEach((z, i) => { const r = mk('div', 'padCnr'), set = padActions(s, i).find(it => it && it.label && /this corner/.test(it.label));
          r.append(mk('span', 'pgN', String(i + 1)), mk('b', '', 'RL ' + z.toFixed(3)), btn('Set…', set ? set.fn : null, 'Type the level at corner ' + (i + 1)), btn('−0.1', () => setZ(q => { q[i] -= 0.1; return q; }), 'Lower this corner by 100 mm'), btn('+0.1', () => setZ(q => { q[i] += 0.1; return q; }), 'Raise this corner by 100 mm'));
          cn.append(r); });
        box.append(cn);
      };
      // how solid the cut / fill colours are (0% see-through … 100% solid): changes on screen at once, redrawn when let go
      window.__cfOpUi = () => { const v = state.cfOp != null ? state.cfOp : 100; if ($('cfOp')) $('cfOp').value = String(v); if ($('cfOpVal')) $('cfOpVal').textContent = v + '%'; };
      if ($('cfOp')) { let cfU = false;
        $('cfOp').addEventListener('input', () => { if (!cfU) { undoPush(); cfU = true; } state.cfOp = +$('cfOp').value; $('cfOpVal').textContent = state.cfOp + '%'; const op = String(Math.max(0.05, state.cfOp / 100)); for (const p of plan.querySelectorAll('[data-layer="PR-CUT-FILL"] path')) p.setAttribute('fill-opacity', op); });
        $('cfOp').addEventListener('change', () => { cfU = false; renderSoon(); }); }
      const fillet = (s, which) => {   // a radius on the corner (s.fr): the corner point stays a vertex you can move, and the arc is drawn from it
        const closed = s.type === 'polygon' || s.type === 'rect', n = s.pts.length, fr0 = Array.isArray(s.fr) ? s.fr : [], cur0 = which >= 0 && +fr0[which] > 0 ? String(fr0[which]) : lastR;
        window.__askText(which >= 0 ? 'Fillet corner' : 'Fillet all corners', [['Radius (m)', cur0]], v => {
          const r = parseFloat(String(v[0]).replace(',', '.')); if (!(r >= 0)) { setStatus('Type a radius in metres, e.g. 1.5 (0 takes the fillet off).', 'warn'); return; } if (r > 0) lastR = String(r);
          const fr = Array.from({ length: n }, (_, i) => +fr0[i] || 0); let cnt = 0;
          for (let i = 0; i < n; i++) if ((which < 0 || i === which) && (closed || (i > 0 && i < n - 1))) { fr[i] = r; cnt++; }
          if (!cnt) { setStatus('There is no corner there to round off.', 'warn'); return; }
          undoPush(); s.fr = fr; if (s.type === 'line') s.type = 'poly'; s.touched = true; renderSoon('Rounding corners…');
          const chk = SP.filletPts(s.pts, closed, fr); setStatus(r > 0 ? (cnt === 1 ? 'Corner' : cnt + ' corners') + ' rounded to ' + r + ' m. Drag the corner point to move it; the curve follows.' + (chk.cut ? ' Where a side is too short, the radius is drawn smaller to fit.' : '') : 'Fillet taken off.', chk.cut ? 'warn' : 'ok');
        });
      };
      // F: fillet a corner: every corner that can be rounded gets a grip; click one and type the radius (Esc, or picking a tool, ends it)
      const filOk = s => s && !s.hose && !s.imp && !s.cat && !s.struct && (s.type === 'poly' || s.type === 'polygon' || s.type === 'rect' || (s.type === 'line' && s.pts.length >= 3));
      const filCorners = () => { const out = []; for (const s of drawOpts().shapes) { if (!filOk(s)) continue; const cl = s.type === 'polygon' || s.type === 'rect', n = s.pts.length; s.pts.forEach((p, i) => { if (cl || (i > 0 && i < n - 1)) out.push({ s, i, p }); }); } return out; };
      filPickSet = on => { filPick = !!on && ok(); plan.classList.toggle('filpick', filPick); if (filPick) setStatus('Fillet: click a corner to round it off (Esc to stop).', 'ok'); refresh(); };
      window.__filCorners = filCorners;
      plan.addEventListener('pointerdown', e => {
        if (!filPick || (e.button && e.button !== 0)) return; e.preventDefault(); e.stopImmediatePropagation();
        const svg = svgEl(), q = svg && toSheet(e); if (!q) return; const tf = tfNow(), k = (svg.getBoundingClientRect().width / svg.viewBox.baseVal.width) || 1; let best = null, bd = 14 / k;
        for (const c of filCorners()) { const pp = tf(c.p[0], c.p[1]), d = Math.hypot(pp[0] - q[0], pp[1] - q[1]); if (d < bd) { bd = d; best = c; } }
        if (!best) { setStatus('Click on a corner of a polyline, polygon or rectangle (Esc to stop).', 'warn'); return; }
        select(best.s.id); fillet(best.s, best.i);
      }, true);

      window.__cmShow = (x, y, items) => cmShow(x, y, items);
      // ---- Street View: right-click anywhere in model space – "View Street View here" joins whatever menu comes up, or is the menu over empty ground
      let svCtx = null;
      document.addEventListener('contextmenu', e => { svCtx = null;
        if (!state.model || state.model.locality || !state.ms || state.sheet > 0 || state.tool || !e.target.closest || !e.target.closest('#plan')) return;
        const q = toSheet(e); if (!q) return; const g = toGround(q); if (g && isFinite(g[0]) && isFinite(g[1]) && g[0] > 1e5 && g[1] > 1e6) svCtx = { x: e.clientX, y: e.clientY, g, t: Date.now() };
      }, true);
      document.addEventListener('contextmenu', e => { if (e.defaultPrevented || !svCtx || Date.now() - svCtx.t > 1500 || Math.abs(e.clientX - svCtx.x) > 2 || Math.abs(e.clientY - svCtx.y) > 2) return; e.preventDefault(); cmShow(e.clientX, e.clientY, [{ head: 'This spot' }]); });
      function svAdd(x, y, items) {
        const c = svCtx; if (!c || Date.now() - c.t > 1500 || Math.abs(x - c.x) > 2 || Math.abs(y - c.y) > 2 || !Array.isArray(items)) return items;
        svCtx = null; const out = items.slice(); if (out.length && !(out.length === 1 && out[0].head)) out.push('-');
        out.push({ label: 'View Street View here', fn: () => svOpen(c.g) }, { label: 'Street View in a new tab', fn: () => { const u = svUrls(c.g); if (u) window.open(u.tab, '_blank', 'noopener'); } });
        return out;
      }
      function svUrls(g) {   // the spot as latitude/longitude, facing the site when you clicked outside it
        const m = state.model, wk = (m && m.subject && m.subject.wkid) || 7856, zone = wk >= 28300 ? wk - 28300 : wk - 7800; if (!(zone >= 49 && zone <= 56)) return null;
        const ll = SP.tmInv(g[0], g[1], zone), lat = +ll[0].toFixed(7), lng = +ll[1].toFixed(7); let hd = null;
        const R = (m.subject && m.subject.rings) || []; const P = R.flat(); if (P.length) { let cx = 0, cy = 0; for (const p of P) { cx += p[0]; cy += p[1]; } cx /= P.length; cy /= P.length;
          const inside = R.some(r => SP.inPoly(r, g[0], g[1])); if (!inside && Math.hypot(cx - g[0], cy - g[1]) > 5) hd = Math.round(((Math.atan2(cx - g[0], cy - g[1]) * 180 / Math.PI) + 360) % 360); }
        return { lat, lng, hd, embed: 'https://www.google.com/maps?layer=c&cbll=' + lat + ',' + lng + '&cbp=11,' + (hd == null ? 0 : hd) + ',0,0,0&output=svembed',
          tab: 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=' + lat + ',' + lng + (hd == null ? '' : '&heading=' + hd) };
      }
      function svOpen(g) {
        const u = svUrls(g); if (!u) { setStatus('Street View needs the site in MGA coordinates.', 'warn'); return; }
        let w = document.getElementById('svPop');
        if (!w) { w = document.createElement('div'); w.id = 'svPop';
          w.innerHTML = '<div class="svHd"><b>Street View</b><span class="svWhere"></span><a class="svTab" target="_blank" rel="noopener">Open in Google Maps ↗</a><button type="button" class="svX" title="Close">×</button></div><iframe allowfullscreen referrerpolicy="no-referrer-when-downgrade"></iframe><div class="svFt">Drag to look round, scroll to zoom, click the arrows to move along the street. Nothing showing? Use <i>Open in Google Maps</i>.</div>';
          document.body.appendChild(w); w.querySelector('.svX').onclick = () => { w.remove(); };
          const hd = w.querySelector('.svHd'); hd.addEventListener('pointerdown', e => { if (e.target.closest('a, button')) return; e.preventDefault(); const r = w.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top; hd.setPointerCapture(e.pointerId);
            const mv = ev => { w.style.left = Math.max(0, Math.min(innerWidth - 80, ev.clientX - ox)) + 'px'; w.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - oy)) + 'px'; w.style.right = 'auto'; };
            const up = () => { hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); }; hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', up); });
          document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('svPop') && !e.target.closest('input, textarea')) w.remove(); }); }
        w.querySelector('.svWhere').textContent = u.lat.toFixed(5) + ', ' + u.lng.toFixed(5) + (u.hd == null ? '' : ' · facing ' + u.hd + '°');
        w.querySelector('.svTab').href = u.tab; w.querySelector('iframe').src = u.embed;
      }
      window.__svOpen = svOpen; window.__svUrls = svUrls;
      window.__padActs = (id, vi) => { const s = shape(id); return s && s.pad ? padActions(s, vi) : []; };   // (the selection bar's Level… and Batter… buttons)
      // ---- Groundwork: Sandpit's work is shown but read only – a click, double-click or right-click on it (with no drawing tool on) says so, with the way to Sandpit
      if (APPN === 'Groundwork') {
        const roOf = t => {
          if (!t || !t.closest) return null;
          const h = t.closest('[data-sid], [data-lid], [data-cid]');
          if (h) { const s = shape(h.dataset.sid != null ? h.dataset.sid : h.dataset.lid != null ? h.dataset.lid : h.dataset.cid); return s && SP.isSpShape(s) ? SP.spKindName(s) : null; }
          return t.closest('.xsl, .xsh') ? 'Cross section' : t.closest('.drnp') ? 'Stormwater pit' : t.closest('.drnl') ? 'Stormwater pipe' : t.closest('.plbl') ? 'Proposed lot' : t.closest('.lsb') ? 'Stormwater long section' : null;
        };
        const spSheet = () => state.sheet > 0 && ((window.__secOf && window.__secOf(state.sheet)) ? 'Section sheet' : (window.__drnLsOf && window.__drnLsOf(state.sheet)) ? 'Long section sheet' : null);
        for (const ev of ['pointerdown', 'dblclick', 'contextmenu']) document.addEventListener(ev, e => {
          if (!plan.contains(e.target) || (ev === 'pointerdown' && e.button !== 0) || state.busy) return;
          if ((state.tool && !isEdit()) || plan.classList.contains('panmode') || ($('wsCanvas') && $('wsCanvas').classList.contains('hand'))) return;   // drawing (a markup over it is fine), or looking round
          const w = spSheet() || roOf(e.target); if (!w) return;
          e.preventDefault(); e.stopImmediatePropagation(); if (window.__roPrompt) window.__roPrompt(w);
        }, true);
      }
      window.__spWork = () => { const S = state.shapes || [], sh = S.filter(SP.isSpShape).length, pits = ((state.drn && state.drn.pits) || []).length, secs = (state.sections || []).length; return { n: sh + pits + secs, shapes: sh, pits, secs }; };   // how much of the concept design is in this project
      // merging catchments: after Merge with another catchment…, the next click on a catchment joins it into the first (they must touch or overlap)
      const mergeEnd = msg => { state.mergePick = null; plan.classList.remove('picking'); if (msg) setStatus(msg, 'warn'); };
      window.addEventListener('pointerdown', e => { if (!state.mergePick || e.button || !plan.contains(e.target)) return; e.preventDefault(); e.stopImmediatePropagation();
        const A = shape(state.mergePick); if (!A) { mergeEnd(); return; } const q0 = toSheet(e); if (!q0) return; const g = toGround(q0);
        const inP = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
        const cand = state.shapes.filter(x => x.cat && x !== A && x.pts && x.pts.length >= 3 && inP(SP.effPts ? SP.effPts(x) : x.pts, g[0], g[1])).sort((x, y) => { const ar = z => { const P = SP.effPts(z); let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], r = P[(i + 1) % P.length]; a += p[0] * r[1] - r[0] * p[1]; } return Math.abs(a); }; return ar(x) - ar(y); });   // the smallest catchment under the click
        const B = cand[0]; if (!B) { mergeEnd('That is not another catchment: merge cancelled.'); return; }
        const pc = typeof polygonClipping !== 'undefined' ? polygonClipping : null; if (!pc) { mergeEnd('Merging is not available here.'); return; }
        const ring = x => { const P = (SP.effPts ? SP.effPts(x) : x.pts).map(p => [p[0], p[1]]); P.push(P[0].slice()); return [P]; };
        let U; try { U = pc.union(ring(A), ring(B)); } catch (er) { mergeEnd('Those two catchments could not be merged.'); return; }
        if (!U || U.length !== 1) { mergeEnd(A.name + ' and ' + B.name + ' do not touch or overlap, so they were not merged.'); return; }
        const out = U[0][0].slice(0, -1).map(p => [+p[0].toFixed(3), +p[1].toFixed(3)]); undoPush(); A.pts = out; delete A.fr; if (A.type === 'rect') A.type = 'polygon';
        state.shapes = state.shapes.filter(x => x !== B); state.sel = A.id; mergeEnd(); renderSoon('Merging the catchments…'); setStatus(B.name + ' merged into ' + A.name + (U[0].length > 1 ? ' (a gap left between them was filled in).' : '.'), 'ok');
        if (U[0].length > 1) { /* holes inside the merged outline are not kept */ } }, true);
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.mergePick) { mergeEnd(); setStatus('Merge cancelled.', ''); } }, true);
      // retaining wall height labels: drag one to move it, right-click it to delete it or put it back
      { let ld = null; const svgP = e => { const svg = svgEl(); if (!svg) return null; const m = svg.getScreenCTM(), pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const r = pt.matrixTransform(m.inverse()); return [r.x, r.y]; };
        const labOf = el => { const s2 = shape(el.dataset.sid); if (!s2) return null; if (!Array.isArray(s2.wl)) s2.wl = SP.wallLabelsDefault(s2.pts); return { s: s2, li: +el.dataset.li }; };
        plan.addEventListener('pointerdown', e => { if (e.button || state.tool || state.mergePick) return; const el = e.target.closest && e.target.closest('.rwl'); if (!el) return; e.preventDefault(); e.stopImmediatePropagation();
          const p0 = svgP(e); ld = { el, p0, x: e.clientX, y: e.clientY, moved: false, pid: e.pointerId }; }, true);
        plan.addEventListener('pointermove', e => { if (!ld) return; if (!ld.moved && Math.hypot(e.clientX - ld.x, e.clientY - ld.y) < 3) return; if (!ld.moved) { try { plan.setPointerCapture(ld.pid); } catch (_) { /* ignore */ } } ld.moved = true; e.preventDefault(); e.stopImmediatePropagation();
          const p = svgP(e); if (!p) return; const dx = p[0] - ld.p0[0], dy = p[1] - ld.p0[1]; const lab = ld.el.querySelectorAll('rect, text'); for (const x of lab) x.setAttribute('transform', `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`); ld.d = [dx, dy]; }, true);
        plan.addEventListener('pointerup', e => { if (!ld) return; const d = ld; ld = null; if (!d.moved || !d.d) return; e.preventDefault(); const L = labOf(d.el); if (!L) return; const lb = L.s.wl[L.li]; if (!lb) return;
          undoPush(); lb.dx = +(+d.el.dataset.dx + d.d[0]).toFixed(2); lb.dy = +(+d.el.dataset.dy + d.d[1]).toFixed(2); renderSoon(); }, true);
        plan.addEventListener('contextmenu', e => { const el = e.target.closest && e.target.closest('.rwl'); if (!el || state.tool) return; e.preventDefault(); e.stopImmediatePropagation(); const L = labOf(el); if (!L) return;
          cmShow(e.clientX, e.clientY, [{ head: 'Wall height label' }, { label: 'Delete this label', fn: () => { undoPush(); L.s.wl.splice(L.li, 1); renderSoon(); } }, { label: 'Put it back beside the wall', fn: () => { undoPush(); delete L.s.wl[L.li].dx; delete L.s.wl[L.li].dy; renderSoon(); } }]); }, true); }
      plan.addEventListener('contextmenu', e => {
        if (state.busy || !state.model || state.sheet > 0) return;
        if (draft) {   // right-click while drawing finishes the object: a polyline or polygon ends at its last point; anything else takes its last point from where you right-clicked
          e.preventDefault();
          if (draft.type === 'poly' || draft.type === 'polygon' || draft.type === 'measure' || draft.imp || draft.cat || draft.struct) { finish(); return; }
          const q0 = toSheet(e); if (!q0) { draft = null; cur = null; refresh(); hint(); return; }
          if (draft.type === 'callout') { const tp = tfNow()(draft.pts[0][0], draft.pts[0][1]), u = { id: state.noteSeq++, text: '', x: draft.pts[0][0], y: draft.pts[0][1], off: [q0[0] - tp[0], q0[1] - tp[1]] }; Object.assign(u, JSON.parse(JSON.stringify(state.noteDef))); u.ml = state.curLayer || 'm0'; draft = null; cur = null; undoPush(); state.userNotes.push(u); setTool(null); renderSoon('Adding callout…'); openNote(u); return; }
          const sh = dSnap(q0, e), qc = sh ? sh.q : constrain(q0, e); addPoint(sh ? sh.g : toGround(qc), qc); return;
        }
        if ((state.tool === 'svcl' || state.tool === 'svcp') && !(e.target.closest && e.target.closest('.shph'))) { e.preventDefault(); svcAskKind(state.tool).then(k => { if (k) hint(); }); return; }   // right-click while placing services: change the kind
        if (!ok()) return;
        const t = e.target, q = toSheet(e); if (!q) return;
        { const C = SP.PG.col; if (C && !state.ms && !state.model.locality && q[0] >= C.x && q[0] <= C.x + C.w && q[1] >= C.y && q[1] <= C.y + C.h && !(t.closest && t.closest('.cn[data-uid]'))) {   // the legend / site details column: where it sits
          e.preventDefault(); const cur0 = $('colSide').value, pick = v => { if (cur0 === v) return; $('colSide').value = v; $('colSide').dispatchEvent(new Event('change')); };
          cmShow(e.clientX, e.clientY, [{ head: 'Legend and site details' }, ...[['left', 'Left side'], ['right', 'Right side'], ['top', 'Along the top'], ['bottom', 'Along the bottom']].map(([v, l]) => ({ label: (cur0 === v ? '✓ ' : '\u2003 ') + l, fn: () => pick(v) })), '-',
            { label: 'Default width', fn: () => { $('colW').value = 136; $('colW').dispatchEvent(new Event('input')); $('colW').dispatchEvent(new Event('change')); } }]);
          return; } }
        const cn = t.closest && t.closest('.cn[data-uid]');
        if (cn) {   // a callout or text box
          const u = state.userNotes.find(x => String(x.id) === String(cn.dataset.uid)); if (!u) return; e.preventDefault(); if (window.__selectNote) window.__selectNote(u.id);
          const L = state.userNotes, mvN = how => { const i = L.indexOf(u); undoPush(); L.splice(i, 1); if (how === 'front') L.push(u); else L.unshift(u); renderSoon(); };
          cmShow(e.clientX, e.clientY, [{ label: 'Edit text…', fn: () => openNote(u) }, '-', { head: 'Size' }, ...[['s', 'Small'], ['m', 'Medium'], ['l', 'Large']].map(([k, l]) => ({ label: ((u.sz || 'm') === k && !u.fsz ? '✓ ' : '\u2003 ') + l, fn: () => window.__noteSize(u, k) })), '-', { label: 'Make style default', fn: () => { const st = {}; for (const k of SP.NOTE_KEYS) if (u[k] != null) st[k] = JSON.parse(JSON.stringify(u[k])); state.noteDef = st; setStatus('New callouts and text boxes will use this style.', 'ok'); } }, '-', { label: 'Bring to front', fn: () => mvN('front') }, { label: 'Send to back', fn: () => mvN('back') }, '-',
            u.tb ? { label: 'Convert to callout', fn: () => { undoPush(); u.tb = false; u.off = [25, -18]; renderSoon(); } } : { label: 'Convert to text box', fn: () => { undoPush(); const tp = tfNow()(u.x, u.y), g = toGround([tp[0] + (u.off ? u.off[0] : 0), tp[1] + (u.off ? u.off[1] : 0)]); u.tb = true; u.x = g[0]; u.y = g[1]; u.off = [0, 0]; renderSoon(); } }, '-',
            { label: 'Duplicate', fn: () => { undoPush(); const c = JSON.parse(JSON.stringify(u)); c.id = state.noteSeq++; const tp = tfNow()(u.x, u.y), g = toGround([tp[0] + 8, tp[1] + 8]); c.x = g[0]; c.y = g[1]; state.userNotes.push(c); renderSoon(); } },
            { label: 'Delete', key: 'Del', fn: () => { undoPush(); state.userNotes = state.userNotes.filter(x => x !== u); state.selNote = null; renderSoon(); } }, ...moveItems(u)]);
          return;
        }
        const vh = t.closest && t.closest('.vh'); let hit = t.closest && t.closest('.shph');
        if (!vh && !hit) { const lb = t.closest && t.closest('[data-lid], .catlh'), lid = lb && (lb.getAttribute('data-lid') || lb.getAttribute('data-cid')); if (lid != null && shape(lid)) hit = { dataset: { sid: lid } }; }   // (its label: the drawing's own menu)
        if (!vh && !hit) {   // the plan itself: the measurement units for the whole plan
          const bt0 = !draft && !(t.closest && t.closest('.pbx')) ? batterHere(toGround(q)) : null;   // a batter: its menu, even with a drawing tool on (nothing being drawn)
          if (bt0 && APPN === 'Groundwork') { e.preventDefault(); if (window.__roPrompt) window.__roPrompt('The batter of an earthworks pad'); return; }   // (Sandpit's work: read only here)
          if (bt0 && state.tool && !isEdit()) { e.preventDefault(); const g0 = toGround(q); cmShow(e.clientX, e.clientY, batterItems(bt0, g0).map(it => it && it.fn ? Object.assign({}, it, { fn: () => { setTool(null); it.fn(); } }) : it)); return; }
          if ((state.tool && !isEdit() && state.tool !== 'measure') || (t.closest && t.closest('.pbx'))) return; e.preventDefault();
          const bt = bt0, items = (bt ? batterItems(bt, toGround(q)).concat(['-']) : []).concat(window.__lotMenu ? window.__lotMenu(e) : []).concat(window.__viewMenu ? window.__viewMenu() : []);
          items.push('-', { label: 'Settings… (units and the rest)', fn: () => { const b = document.querySelector('#wsRail button[aria-label="Settings"]'); if (b) { if (!document.querySelector('#wsPanel:not(.closed) .wsPane.on[data-k="settings"]')) b.click(); } else { const d = $('detSettings'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } } } });
          cmShow(e.clientX, e.clientY, items); return;
        }
        const id = vh ? state.sel : hit.dataset.sid, s = shape(id); if (!s) return; e.preventDefault();
        if (String(state.sel) !== String(id)) select(id);
        const tf = tfNow(), svg = svgEl(), k = (svg.getBoundingClientRect().width / svg.viewBox.baseVal.width) || 1;
        let vi = vh ? +vh.getAttribute('data-i') : -1;
        if (vi < 0) { let bd = 12 / k; s.pts.forEach((p, i) => { const pp = tf(p[0], p[1]), d = Math.hypot(pp[0] - q[0], pp[1] - q[1]); if (d < bd) { bd = d; vi = i; } }); }
        const eh = vi < 0 && canIns(s) ? edgeHit(s, q) : null, items = [];
        if (s.usvc || s.psvc) {   // a drawn-in existing (or proposed) service: its kind, size, material, note, whether it replaces the GIS one, and delete
          const u = s.usvc || s.psvc, prop = !!s.psvc, pt = s.type === 'circle', L = pt ? SP.SVC_PT_T : SP.SVC_LINE_T, T = L.find(o2 => o2.cat === u.cat && (pt ? o2.sym === u.sym : o2.kind === u.kind)) || L[0], set = fn => { undoPush(); fn(u); renderSoon(); };
          const it2 = [{ head: (prop ? 'Proposed ' + T.label.toLowerCase() : T.label + ' (drawn in)') }];
          if (!pt && eh) it2.push({ label: 'Insert vertex here', fn: () => { undoPush(); insertAt(s, eh); renderSoon(); } });
          if (!pt && vi >= 0) it2.push({ label: 'Delete vertex', off: s.pts.length <= 2, fn: () => { undoPush(); const np = s.pts.map(p => p.slice()); np.splice(vi, 1); setPts(s, np); renderSoon(); } });
          it2.push({ label: 'Change kind…', fn: async () => { const r = await window.__ask('Change kind', 'What is it?', L.map(o2 => ({ label: o2.label, value: o2.k, primary: o2 === T }))); if (!r) return; const N2 = L.find(o2 => o2.k === r.value); set(x => { x.cat = N2.cat; if (pt) x.sym = N2.sym; else { x.kind = N2.kind; if (!x.dia && N2.dia) x.dia = N2.dia; if (!x.mat && N2.mat) x.mat = N2.mat; } }); svcOn(N2.cat); } });
          if (!pt && u.cat !== 'power' && u.cat !== 'ohpower') it2.push({ label: 'Diameter and material…' + (u.dia || u.mat ? '  (' + [u.dia ? u.dia : '', u.mat || ''].join(' ').trim() + ')' : ''), fn: () => window.__askText('Diameter and material', [['Diameter (mm)', u.dia ? String(u.dia) : ''], ['Material (e.g. PVC, DICL, AC, RCP, PE)', u.mat || '']], v => set(x => { x.dia = Math.max(0, Math.round(+String(v[0] || '').replace(/[^0-9.]/g, '')) || 0); x.mat = String(v[1] || '').trim().toUpperCase(); })) });
          it2.push({ label: 'Note / label…' + (u.note ? '  (' + u.note + ')' : ''), fn: () => window.__askText('Note', [['Text shown with it (with Extended service details on for fittings), e.g. SV 100, IL 12.34', u.note || '']], v => set(x => { x.note = String(v[0] || '').trim().toUpperCase(); })) });
          if (!pt && !prop) it2.push(u.cut > 0 ? { label: 'Show the GIS line along it again', fn: () => set(x => { delete x.cut; }) } : { label: 'Replace the GIS line along it (and fittings beside it)', fn: () => set(x => { x.cut = 3; }) });
          it2.push('-', { label: 'Delete', key: 'Del', fn: () => { undoPush(); state.shapes = state.shapes.filter(x => x !== s); state.sel = null; renderSoon(); } });
          cmShow(e.clientX, e.clientY, it2); return;
        }
        if (eh) items.push({ label: 'Insert vertex here', key: 'Shift+click', fn: () => { undoPush(); insertAt(s, eh); if (s.type === 'line') s.type = 'poly'; s.touched = true; renderSoon('Adding corner…'); } });
        if (vi >= 0 && !fixedPts(s)) items.push({ label: 'Delete vertex', key: 'Shift+click', off: s.pts.length <= minPts(s) || (s.hose && vi === 0), fn: () => { undoPush(); const np = s.pts.map(p => p.slice()); np.splice(vi, 1); setPts(s, np); if (Array.isArray(s.fr)) s.fr.splice(vi, 1); if (Array.isArray(s.z)) s.z.splice(vi, 1); renderSoon('Removing corner…'); } });
        if (s.hose) { items.push('-', { label: 'Reset this hose lay', off: !state.hoseOv[s.id], fn: () => { undoPush(); delete state.hoseOv[s.id]; state.sel = null; renderSoon(); } }); cmShow(e.clientX, e.clientY, items); return; }
        const canFil = !s.fl && !s.dpave && (s.type === 'poly' || s.type === 'polygon' || s.type === 'rect' || (s.type === 'line' && s.pts.length >= 3)), closed = s.type === 'polygon' || s.type === 'rect', inner = vi >= 0 && (closed || (vi > 0 && vi < s.pts.length - 1));
        if (canFil) { items.push({ label: Array.isArray(s.fr) && +s.fr[vi] > 0 ? 'Change fillet radius…' : 'Fillet this corner…', off: !inner, fn: () => fillet(s, vi) }); items.push({ label: 'Fillet all corners…', off: s.pts.length < 3, fn: () => fillet(s, -1) });
          if (vi >= 0 && Array.isArray(s.fr) && +s.fr[vi] > 0) items.push({ label: 'Remove this fillet', fn: () => { undoPush(); s.fr[vi] = 0; renderSoon(); } }); if (SP.hasFil(s)) items.push({ label: 'Remove all fillets', fn: () => { undoPush(); delete s.fr; renderSoon(); } }); }
        if (s.pad) { items.push(...padActions(s, vi)); items.push('-'); }   // an earthworks pad: the level at a corner, raise or lower it all, one level for all of it, and its batter slope (the same as in its Properties)
        if (s.wall) {   // a retaining wall: add a height label where it was right-clicked, or put them all back
          const P = s.pts, g0 = toGround(q); let best = { d: Infinity, c: 0 }, acc = 0;
          for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey || 1e-12, l = Math.sqrt(L2); let t = ((g0[0] - a[0]) * ex + (g0[1] - a[1]) * ey) / L2; t = Math.max(0, Math.min(1, t)); const d = Math.hypot(g0[0] - a[0] - ex * t, g0[1] - a[1] - ey * t); if (d < best.d) best = { d, c: acc + t * l }; acc += l; }
          items.push({ head: 'Retaining wall' }, { label: 'Add a height label here', fn: () => { undoPush(); if (!Array.isArray(s.wl)) s.wl = SP.wallLabelsDefault(P); s.wl.push({ c: +best.c.toFixed(2) }); renderSoon(); } },
            { label: 'Put the height labels back', fn: () => { undoPush(); s.wl = SP.wallLabelsDefault(P); renderSoon(); } }, '-');
        }
        if (s.cat) {   // a catchment's type: proposed (PR01) or existing (EX01), both blue, or external (EXT01, purple); the name follows unless it was typed
          items.push({ head: 'Peak flows' }, { label: s.qpt ? 'Work its peak flows out again' : 'Peak flows at its outlet (Rational Method)', tip: 'Works out where it drains out, its longest flow path and the peak flow of each storm, and puts the Q icon at the outlet', fn: () => window.__qptAuto(s.id, s.qpt ? { pour: s.qpt.pour } : {}) }, '-');
          items.push({ head: 'Split' }, { label: 'Split it in two with a line…', fn: () => { select(s.id); setTool('catcut'); setStatus('Split ' + (s.name || 'the catchment') + ': draw a line right across it (along a road, kerb or drain that cuts off the flow); double-click, Enter or right-click to cut it in two. Esc cancels.', 'ok'); } }, '-');
          const ck = SP.catKind(s); items.push({ head: 'Catchment type – ' + SP.CAT_KIND[ck].name.toLowerCase().replace(' catchment', '') });
          for (const k of ['pr', 'ex', 'ext']) items.push({ label: SP.CAT_KIND[k].name + ' (' + SP.CAT_KIND[k].pre + '01…)' + (k === ck ? '  ✓' : ''), fn: () => catKindSet(s, k) });
          if (s.ckSet) items.push({ label: 'Type set by position (outside the site = external)', fn: () => { undoPush(); delete s.ckSet; delete s.exist; delete s.ext; delete s.extAuto; const exN = state.preset === 'exsite' || APPN === 'Groundwork'; if (exN) { s.exist = true; s.exAuto = true; } if (!s.nameTyped) s.name = catName(exN ? 'EX' : 'PR'); Object.defineProperty(s, '_extK', { value: '', writable: true, configurable: true, enumerable: false }); renderSoon(); } });
          if (ck === 'ext') { const nB = state.shapes.filter(y => y.struct && y.extB === s.id).length;
            items.push('-', { label: nB ? 'Bring the building outlines in again (' + nB + ' roof area' + (nB === 1 ? '' : 's') + ' now)' : 'Bring in the building outlines as roof areas', fn: () => { delete s._bldFail; window.__extRoofs(s, true); } });
            if (nB) items.push({ label: 'Take out the roof areas brought in (' + nB + ')', fn: () => { undoPush(); state.shapes = state.shapes.filter(y => !(y.struct && y.extB === s.id)); s.bldImp = 0; state.sel = null; renderSoon('Taking out the roof areas…'); } }); }
          items.push('-'); }
        if (s.cat) items.push({ label: 'Merge with another catchment…', fn: () => { state.mergePick = s.id; plan.classList.add('picking'); setStatus('Merge ' + (s.name || 'catchment') + ': click the catchment to merge into it (it keeps the name ' + (s.name || '') + '). Esc cancels.', 'ok'); } }, '-');
        if (s.cat) {   // a catchment: type its fraction impervious, or go back to the value worked out from the roofs and pavement in it
          const fg = ((state.model && state.model._cats) || []).find(c => String(c.id) === String(s.id)), man = s.fi != null && s.fi !== '' && isFinite(+s.fi), auto = fg ? fg.fiAuto : null, cur = man ? +s.fi : fg ? fg.fi : null;
          items.push('-', { head: 'Fraction impervious' + (cur != null ? ' – ' + cur.toFixed(2) + (man ? ' (typed)' : ' (auto)') : '') },
            { label: 'Set fraction impervious…', fn: () => window.__askText('Fraction impervious – ' + (s.name || 'catchment'), [['FI from 0 to 1 (or a percentage, e.g. 45%)' + (auto != null ? '. Automatic value: ' + auto.toFixed(2) + '.' : ''), cur != null ? cur.toFixed(2) : '']], v => {
              const t = String(v[0] || '').trim(); if (!t) return; let n = parseFloat(t.replace('%', '')); if (/%\s*$/.test(t)) n /= 100; else if (n > 1 && n <= 100) n /= 100;
              if (!isFinite(n) || n < 0 || n > 1) { setStatus('Type a fraction impervious between 0 and 1 (or as a percentage, e.g. 45%).', 'warn'); return; }
              window.__catSet(s.id, x => { x.fi = +n.toFixed(3); }); setStatus((s.name || 'Catchment') + ': fraction impervious set to ' + n.toFixed(2) + '.', 'ok'); }) },
            { label: 'Reset to auto' + (auto != null ? ' (' + auto.toFixed(2) + ')' : ''), off: !man, fn: () => { window.__catSet(s.id, x => { delete x.fi; }); setStatus((s.name || 'Catchment') + ': fraction impervious back to the automatic value' + (auto != null ? ', ' + auto.toFixed(2) : '') + '.', 'ok'); } });
        }
        if (s.cat && s.qpt) items.push('-', { head: 'Time of concentration – ' + (+s.qpt.tc).toFixed(1) + ' min' + (s.qpt.tcSet ? ' (typed in)' : ' (Bransby–Williams)') },
          { label: 'Override the time of concentration…', fn: () => window.__qptTc(s.id) },
          { label: 'Back to Bransby–Williams' + (s.qpt.tcBW != null ? ' (' + (+s.qpt.tcBW).toFixed(1) + ' min)' : ''), off: !s.qpt.tcSet, fn: () => window.__qptTc(s.id, true) });
        if (s.dpave) items.push({ head: 'Design pavement – ' + Math.round((+s.pd || 0.3) * 1000) + ' mm deep' }, { label: 'Pavement depth…', fn: () => window.__paveDepth(s.id) }, '-');
        if (s.fl) {   // a feature line: its levels and batter
          const Z = SP.flZ(s), setZ = fn => { undoPush(); s.z = fn(Z.slice()).map(v => +(+v).toFixed(3)); renderSoon('Updating the feature line…'); }, numT = t => { const n = parseFloat(String(t).replace(/[^0-9.+\-]/g, '')); return isFinite(n) ? n : null; };
          items.push({ head: 'Feature line – RL ' + Math.min(...Z).toFixed(2) + (Math.max(...Z) - Math.min(...Z) > 0.005 ? ' to ' + Math.max(...Z).toFixed(2) : '') });
          if (vi >= 0) items.push({ label: 'Set the level at this vertex…  (RL ' + Z[vi].toFixed(3) + ')', fn: () => vzSet(s, vi) });
          items.push({ label: 'Raise or lower the line…', fn: () => window.__askText('Raise or lower the feature line', [['By how much (m): + raises it, – lowers it', '0.10', 0.1]], v => { const n = numT(v[0]); if (n) setZ(z => z.map(x => x + n)); }) },
            { label: 'One level for the whole line…', fn: () => window.__askText('Feature line level', [['Level for every vertex (m AHD)', (Z.reduce((a2, b2) => a2 + b2, 0) / Z.length).toFixed(2), 0.1]], v => { const n = numT(v[0]); if (n != null) setZ(z => z.map(() => n)); }) },
            { label: 'Levels from the ground under it', fn: () => { undoPush(); s.z = window.__flLevels(s.pts); renderSoon(); } },
            { label: 'Batter slope…  (1:' + (+s.bat || 2) + ')', fn: () => window.__askText('Batter slope', [['Batter from this line where it is the edge of the surface: 1 vertical in N horizontal', '1:' + (+s.bat || 2)]], v => { const m2 = /^\s*1\s*[:in ]+\s*([0-9.]+)/i.exec(String(v[0] || '')), N = m2 ? +m2[1] : parseFloat(v[0]); if (!(N >= 0.2 && N <= 50)) { setStatus('Type the batter as 1:N (N from 0.2 to 50).', 'warn'); return; } undoPush(); s.bat = +N.toFixed(2); renderSoon(); }) },
            { label: 'Back to a plain line (not a feature line)', fn: () => { undoPush(); delete s.fl; delete s.z; delete s.surf; delete s.bat; s.col = 'red'; s.w = 0.5; renderSoon(); } }, '-'); }
        if (s.fl || s.pad) items.push({ head: 'Design surface – ' + surfName(s.surf) }, { label: 'Move to another design surface…', fn: () => window.__surfMoveTo(s.id) }, { label: 'Raise or lower all of ' + surfName(s.surf) + '…', fn: () => window.__surfMoveAsk(s.surf) }, '-');
        if (LT_OK(s) && !s.fl && !s.pad && !s.wall && !s.dpave) items.push({ head: 'Feature line' }, { label: 'Make it a feature line (the levels under it)', fn: () => toFl(s) }, { label: 'Make it a feature line at one level…', fn: () => toFl(s, 'one') }, '-');
        if (LT_OK(s)) { const bh = lineHit(q, x => x === s);
          items.push({ head: 'Line tools' }, { label: 'Offset…', fn: () => { setTool('offs'); state.lt = { a: s.id }; hint(); refresh(); setStatus('Offset the ' + kindOf(s) + ': click on the side to offset it to.', 'ok'); } },
            { label: 'Break here', off: !bh || s.pad || s.dpave, fn: () => { if (bh) brk(bh); } }, { label: 'Join to another line…', off: clT(s) || !!s.pad, fn: () => { setTool('join'); state.lt = { a: s.id }; hint(); refresh(); setStatus('Join: click the line to join to the ' + kindOf(s) + '.', 'ok'); } }, '-'); }
        { const turn = d => { undoPush(); SP.rotateShape(s, d); s.touched = true; renderSoon(); };
          // one Rotate… for every drawing: type the angle it should be at (clockwise; 0 puts it back as drawn)
          const cw = +(-(+s.rot || 0)).toFixed(2);
          items.push('-', { label: 'Rotate…' + (cw ? ' (' + cw + '°)' : ''), fn: () => window.__askText('Rotate ' + (s.cat ? (s.name || 'the catchment') : 'the ' + (kindOf(s) || 'drawing')), [['Rotation in degrees, any angle (clockwise; negative turns it anticlockwise; 0 puts it back as drawn). It turns about its middle.', String(cw)]], v => { const n = parseFloat(String(v[0]).replace('°', '')); if (!isFinite(n) || Math.abs(n - cw) < 1e-9) return; turn(-(n - cw)); }) }); }
        items.push('-', { head: 'Draw order' }, { label: 'Bring to front', fn: () => order(s, 'front') }, { label: 'Bring forward', fn: () => order(s, 'up') }, { label: 'Send backward', fn: () => order(s, 'down') }, { label: 'Send to back', fn: () => order(s, 'back') });
        const co = convOpts(s); if (co.length) { items.push('-', { head: 'Convert to' }); for (const [to, lbl] of co) items.push({ label: lbl, fn: () => convert(s, to) }); }
        if (MARK_T[s.type] && !s.imp && !s.cat && !s.struct) items.push(...moveItems(s, () => { state.sel = null; }));
        if (MARK_T[s.type] && !s.imp && !s.cat && !s.struct && !s.fl) items.push('-', { label: 'Make style default', fn: () => { state.styleDef = state.styleDef || {}; state.styleDef[s.type] = styleOf(s); setStatus('New ' + ({ poly: 'polylines', dim: 'dimensions', rect: 'rectangles', circle: 'circles', polygon: 'polygons', line: 'lines', arrow: 'arrows', arc: 'arcs' })[s.type] + ' will be drawn in this style.', 'ok'); } });
        items.push('-', { label: 'Duplicate', key: 'Ctrl+drag', fn: () => { undoPush(); const c = JSON.parse(JSON.stringify(s)); c.id = state.shapeSeq++; delete c.from; delete c.auto; if (c.cat) { c.name = catName(SP.CAT_KIND[SP.catKind(c)].pre); delete c.fi; } const d = 6 * state.model.plan.D / 1000; c.pts = c.pts.map(p => [p[0] + d, p[1] - d]); if (Array.isArray(c.bs)) for (const b of c.bs) b.p = [b.p[0] + d, b.p[1] - d]; state.shapes.push(c); state.sel = c.id; renderSoon(); } },
          { label: 'Delete', key: 'Del', fn: () => $('dDel').click() }, { label: 'Properties…', fn: () => { if (window.__propsFly) { window.__propsFly(true); return; } const b = document.querySelector('#wsRail button[aria-label="Properties"]'); if (b && !document.querySelector('#wsPanel:not(.closed) .wsPane.on[data-k="props"]')) b.click(); } });
        cmShow(e.clientX, e.clientY, items);
      });
      // ---- the context options in the top bar: what can be done with what is selected – a catchment: split it, merge it, its fraction impervious, its type, zoom to
      // it, delete it; another drawing: delete it or open its properties – or, with nothing selected in drainage mode, the catchment tools
      window.__ctx = () => {
        if (!state.model || state.model.locality || state.sheet) return null;
        const s = state.sel != null && !String(state.sel).startsWith('hose:') ? shape(state.sel) : null;
        const props = () => { if (window.__propsFly) { window.__propsFly(true); return; } const b = document.querySelector('#wsRail button[aria-label="Properties"]'); if (b && !document.querySelector('#wsPanel:not(.closed) .wsPane.on[data-k="props"]')) b.click(); };
        if (s && s.cat) {
          const ck = SP.catKind(s), ro = APPN === 'Groundwork' && SP.isSpShape(s), nm = s.name || 'Catchment';
          if (ro) return { key: 'catro' + s.id, title: nm + ' (Sandpit)', items: [{ label: 'Zoom to it', fn: () => window.__zoomShapes && window.__zoomShapes([s]) }] };
          const fiFn = () => window.__askText('Fraction impervious – ' + nm, [['FI from 0 to 1 (or a percentage, e.g. 45%)', s.fi != null && s.fi !== '' ? String(s.fi) : '']], v => {
            const t = String(v[0] || '').trim(); if (!t) return; let n = parseFloat(t.replace('%', '')); if (/%\s*$/.test(t)) n /= 100; else if (n > 1 && n <= 100) n /= 100;
            if (!isFinite(n) || n < 0 || n > 1) { setStatus('Type a fraction impervious between 0 and 1 (or as a percentage, e.g. 45%).', 'warn'); return; }
            window.__catSet(s.id, x => { x.fi = +n.toFixed(3); }); setStatus(nm + ': fraction impervious set to ' + n.toFixed(2) + '.', 'ok'); });
          return { key: 'cat' + s.id + ck + (s.fi != null ? s.fi : '') + (s.qpt ? 'q' + s.qpt.tc : '') + state.tool, title: SP.CAT_KIND[ck].name + ' ' + nm, items: [
            { label: 'Split', tip: 'Split ' + nm + ': draw a line right across it (along a road, kerb or drain that cuts off the flow)', on: state.tool === 'catcut', fn: () => setTool(state.tool === 'catcut' ? null : 'catcut') },
            { label: 'Merge…', tip: 'Merge another catchment into ' + nm + ': click it next', fn: () => { state.mergePick = s.id; plan.classList.add('picking'); setStatus('Merge ' + nm + ': click the catchment to merge into it (it keeps the name ' + nm + '). Esc cancels.', 'ok'); } },
            { label: 'Fraction impervious' + (s.fi != null && s.fi !== '' ? ' ' + (+s.fi).toFixed(2) : '') + '…', tip: 'How much of ' + nm + ' is hard surface', fn: fiFn },
            ...(s.qpt ? [{ label: 'tc ' + (+s.qpt.tc).toFixed(1) + ' min' + (s.qpt.tcSet ? ' (typed in)' : '') + '…', tip: 'Override the time of concentration of the flows at ' + nm + ' (Bransby–Williams gives ' + (+(s.qpt.tcBW != null ? s.qpt.tcBW : s.qpt.tc)).toFixed(1) + ' min along the flow path drawn); the flows are worked out again', fn: () => window.__qptTc(s.id) }] : []),
            ...['pr', 'ex', 'ext'].filter(k => APPN !== 'Groundwork' || k !== 'pr').map(k => ({ label: SP.CAT_KIND[k].name.replace(' catchment', ''), tip: 'Make ' + nm + ' ' + (k === 'ext' || k === 'ex' ? 'an ' : 'a ') + SP.CAT_KIND[k].name.toLowerCase(), on: k === ck, fn: () => catKindSet(s, k) })),
            { label: 'Zoom to it', fn: () => window.__zoomShapes && window.__zoomShapes([s]) },
            { label: 'Delete', tip: 'Delete ' + nm + ' (Del)', fn: () => $('dDel').click() }] };
        }
        if (s) { const ro = APPN === 'Groundwork' && SP.isSpShape(s), nm = s.usvc ? 'Service (drawn in)' : s.struct ? 'Roof area' : s.imp ? 'Pavement area' : (kindOf(s) || 'drawing').replace(/^./, c => c.toUpperCase());
          return { key: 'sh' + s.id, title: nm, items: ro ? [] : [{ label: 'Properties', fn: props }, { label: 'Delete', tip: 'Delete it (Del)', fn: () => $('dDel').click() }] }; }
        return null;
      };
      // ---- markup layers: switch them on and off, add, rename and delete them, and pick the current one (new drawings, callouts and text boxes go on it)
      const mlName2 = id => { const L = state.mlayers.find(l => l.id === (id || 'm0')); return L ? L.name : 'MARKUP'; };
      function renderMl() {
        const box = $('mlBox'); if (!box) return; box.innerHTML = '';
        const top = document.createElement('label'); top.className = 'chk mlAll'; top.innerHTML = '<input type="checkbox"> Show markups'; const ta = top.querySelector('input'); ta.checked = state.markupsOn !== false;
        ta.onchange = () => { state.markupsOn = ta.checked; state.sel = null; renderSoon(); renderMl(); }; box.appendChild(top);
        const list = document.createElement('div'); list.className = 'mlList'; box.appendChild(list);
        for (const L of state.mlayers) {
          const row = document.createElement('div'); row.className = 'mlRow' + (L.id === state.curLayer ? ' cur' : '');
          const on = document.createElement('input'); on.type = 'checkbox'; on.checked = L.on !== false; on.title = 'Show or hide this layer'; on.disabled = state.markupsOn === false;
          on.onchange = () => { L.on = on.checked; state.sel = null; renderSoon(); };
          const nm = document.createElement('span'); nm.className = 'mlName'; nm.textContent = L.name; const n = state.shapes.filter(x => !x.imp && !x.cat && !x.struct && (x.ml || 'm0') === L.id).length + state.userNotes.filter(u => (u.ml || 'm0') === L.id).length;
          const cnt = document.createElement('span'); cnt.className = 'mlCnt'; cnt.textContent = n;
          const cur = document.createElement('button'); cur.type = 'button'; cur.className = 'btn sm mlCur'; cur.textContent = L.id === state.curLayer ? 'Current' : 'Set current'; cur.disabled = L.id === state.curLayer; cur.title = 'New markups are drawn on the current layer';
          cur.onclick = () => { state.curLayer = L.id; if (L.on === false) { L.on = true; renderSoon(); } renderMl(); hint(); setStatus('New markups go on layer ' + L.name + '.', 'ok'); };
          const ren = document.createElement('button'); ren.type = 'button'; ren.className = 'btn sm'; ren.textContent = 'Rename'; ren.onclick = () => window.__askText('Rename layer', [['Layer name', L.name]], v => { const t = String(v[0] || '').trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, ''); if (!t) return; L.name = t; renderSoon(); renderMl(); });
          const del = document.createElement('button'); del.type = 'button'; del.className = 'btn sm'; del.textContent = '×'; del.title = 'Delete this layer (its markups move to the first layer)'; del.disabled = state.mlayers.length < 2;
          del.onclick = () => { if (!window.confirm('Delete layer ' + L.name + '? Its markups move to layer ' + state.mlayers.find(x => x !== L).name + '.')) return; undoPush(); const to = state.mlayers.find(x => x !== L).id; for (const x of state.shapes) if ((x.ml || 'm0') === L.id) x.ml = to; for (const u of state.userNotes) if ((u.ml || 'm0') === L.id) u.ml = to; state.mlayers = state.mlayers.filter(x => x !== L); if (state.curLayer === L.id) state.curLayer = to; renderSoon(); renderMl(); };
          row.append(on, nm, cnt, cur, ren, del); list.appendChild(row);
        }
        const add = document.createElement('button'); add.type = 'button'; add.className = 'btn sm mlAdd'; add.textContent = '+ New markup layer';
        add.onclick = () => window.__askText('New markup layer', [['Layer name', 'LAYER ' + (state.mlayers.length + 1)]], v => { const t = String(v[0] || '').trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, ''); if (!t) return; const id = 'm' + Date.now().toString(36); state.mlayers.push({ id, name: t, on: true }); state.curLayer = id; renderMl(); hint(); setStatus('Layer ' + t + ' added: new markups go on it.', 'ok'); });
        box.appendChild(add);
      }
      window.__renderMl = renderMl; renderMl();
      // the layer control in Sandpit's ribbon (like Civil 3D's): the layers with on / off, lock and colour, and the current one
      window.__mlApi = {
        list: () => state.mlayers.map(L => ({ id: L.id, name: L.name, on: L.on !== false, lock: !!L.lock, col: L.col || null, cur: L.id === state.curLayer, n: state.shapes.filter(x => !x.imp && !x.cat && !x.struct && (x.ml || 'm0') === L.id).length + state.userNotes.filter(u => (u.ml || 'm0') === L.id).length })),
        all: () => state.markupsOn !== false,
        setCur: id => { const L = state.mlayers.find(l => l.id === id); if (!L) return; state.curLayer = id; if (L.on === false) { L.on = true; renderSoon(); } if (L.col && !state.sel && $('dCol').value !== L.col) { $('dCol').value = L.col; $('dCol').dispatchEvent(new Event('change')); } renderMl(); hint(); setStatus('New markups go on layer ' + L.name + '.', 'ok'); },
        toggleOn: id => { const L = state.mlayers.find(l => l.id === id); if (!L) return; L.on = L.on === false; if (!L.on) state.sel = null; renderSoon(); renderMl(); },
        toggleLock: id => { const L = state.mlayers.find(l => l.id === id); if (!L) return; L.lock = !L.lock; if (L.lock) { const sh = state.sel && shape(state.sel); if (sh && (sh.ml || 'm0') === id) select(null); } renderMl(); setStatus('Layer ' + L.name + (L.lock ? ' locked: its drawings can\'t be selected or changed.' : ' unlocked.'), 'ok'); },
        setCol: (id, col) => { const L = state.mlayers.find(l => l.id === id); if (!L || !SP.MARK_COL[col]) return; undoPush(); L.col = col; for (const x of state.shapes) if (!x.imp && !x.cat && !x.struct && (x.ml || 'm0') === id) x.col = col; if (id === state.curLayer && !state.sel) { $('dCol').value = col; $('dCol').dispatchEvent(new Event('change')); } renderSoon(); renderMl(); },
        add: () => { const b = document.querySelector('#mlBox .mlAdd'); if (b) b.click(); },
        cols: () => Object.assign({}, SP.MARK_COL)
      };
      const moveItems = (obj, done) => { const out = []; const others = state.mlayers.filter(L => L.id !== (obj.ml || 'm0')); if (!others.length) return out; out.push('-', { head: 'Move to layer' }); for (const L of others) out.push({ label: L.name, fn: () => { undoPush(); obj.ml = L.id; if (L.on === false) L.on = true; renderSoon(); renderMl(); if (done) done(); } }); return out; };
      window.__markupRefresh = m => {   // after every redraw: put the overlay back and set the buttons
        measSync(m); snapPts = null; const off = !!(m && m.locality); if (off && state.tool && state.tool !== 'measure') setTool(null);
        if (!drnTools() && (state.tool === 'imp' || state.tool === 'editimp' || state.tool === 'cat' || state.tool === 'editcat')) setTool(null);
        const hoseOn = !!(m && !m.locality && $('hydAn').checked && $('svcWater').checked && m.hose && m.hose.ha && m.hose.ha.lays && m.hose.ha.lays.length);
        if (!hoseOn && state.tool === 'edithose') setTool(null);
        { const sh = state.sel && shape(state.sel); if (sh && (sh.imp || sh.cat) && !drnTools()) state.sel = null; }
        for (const n in tools) tools[n].disabled = state.sheet > 0 || (n === 'measure' ? !m : n === 'catpt' || n === 'qpt' || n === 'catline' || n === 'pitpipe' || n === 'xsec' || n === 'pad' || n === 'dpave' || n === 'sbnd' || n === 'fl' || n === 'vz' || n === 'offs' || n === 'join' || n === 'brk' || n === 'rwall' || n === 'plb' || n === 'svcl' || n === 'svcp' ? off || !m || !!m.locality : n === 'catcut' ? off || !m || !state.shapes.some(x => x.cat || (x.type === 'polygon' && x.from && (x.from.catpt || x.from.catline || x.from.catext))) : n === 'detail' || n === 'detailp' ? off || state.planType === 'map' || state.planType === 'locality' : off || ((n === 'imp' || n === 'editimp' || n === 'cat' || n === 'editcat') && !drnTools())); $('dPavAuto').disabled = off || !m || !!m.locality || !drnTools() || !fetchImagery.last || fetchImagery.lastFor !== m; $('dCatExt').disabled = off || !m || !!m.locality || catBusy; $('dCatClr').disabled = $('dCatCommon').disabled = off || !state.shapes.some(isCatch); if ($('dDrnCat')) $('dDrnCat').disabled = off || !m || !!m.locality || !(state.drn && state.drn.pits.some(p => SP.pitType(p.type).inlet)); if ($('dDrnSize')) $('dDrnSize').disabled = off || !m || !!m.locality || !(state.drn && state.drn.pipes.length); if ($('dDrnXls')) $('dDrnXls').disabled = off || !m || !!m.locality || !(state.drn && state.drn.pits.length); if ($('dDrnXml')) $('dDrnXml').disabled = off || !m || !!m.locality || !(state.drn && state.drn.pits.length); if ($('dCutFill')) $('dCutFill').disabled = off || !m || !!m.locality; $('dStructRestore').disabled = off || !state.bldHide; tools.edithose.disabled = off || !hoseOn; $('dHoseReset').disabled = off || !Object.keys(state.hoseOv).length; $('dClr').disabled = off || !state.shapes.length; $('dCatReset').disabled = off || !state.shapes.some(x => x.cat && x.fi != null); updUndo(); $('dCol').disabled = $('dW').disabled = off;
        if (state.sel && !shape(state.sel)) state.sel = null; $('dDel').disabled = off || !state.sel; if (window.__aerBtn) window.__aerBtn(m); refresh(); hint();
      };
    })();
    // ---- save all settings to a file, and load them back
