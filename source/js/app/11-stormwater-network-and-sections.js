// ==============================================================================================================
// app/11-stormwater-network-and-sections.js – (inside init) Pits and pipes: drawing, editing, sizing and right-click menus; long sections and cross sections; the IFD question.
// ==============================================================================================================
    {
      const plan = $('plan'), D0 = () => ({ pits: [], pipes: [], seq: 1 }); if (!state.drn) state.drn = D0();
      const N = () => state.drn || (state.drn = D0()), pitById = id => N().pits.find(p => p.id === id), pipeById = id => N().pipes.find(q => q.id === id);
      const panNow = () => [+$('panx').value || 0, -(+$('pany').value || 0)], tfNow = () => SP.makeTransform(Object.assign({}, state.model.plan, { panX: panNow()[0], panY: panNow()[1] }));
      const sheetOf = e => { const svg = plan.querySelector('svg'), m = svg && svg.getScreenCTM(); if (!m) return null; const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(m.inverse()); return [q.x, q.y]; };
      const groundOf = q => SP.sheetToGround(state.model, { pan: panNow() }, q[0], q[1]);
      const num = (id, d) => { const v = parseFloat(($(id) || {}).value); return isFinite(v) ? v : d; };
      const numN = id => { const v = parseFloat(($(id) || {}).value); return isFinite(v) ? v : null; };
      const design = () => ({ cv: Object.fromEntries([['road', 'dnCovRoad', 600, 600], ['verge', 'dnCovVerge', 450, 600], ['traffic', 'dnCovTraf', 450, 450], ['land', 'dnCovLand', 300, 450]].map(([k, id, r, f]) => [k, [num(id, r) / 1000, num(id + 'F', f) / 1000]])), grade: numN('dnGrade') != null ? numN('dnGrade') / 100 : null, pitAuto: !$('dnPitAuto') || $('dnPitAuto').checked, dS: num('dnDropS', 30) / 1000, dB: num('dnDropB', 50) / 1000, dJ: num('dnDropJ', 70) / 1000, dia: +(($('dnDia') || {}).value || 375) });
      const pitName = p => p.nameSet || (p.num + '/' + p.line);
      const isInlet = p => SP.pitType(p.type).inlet;
      // levels, inverts, grades, cover and catchments: worked out before every drawing
      function drnCompute() {
        const n = N(), m = state.model; if (!m || m.locality || !n.pits.length) return;
        const SL = window.__surfOpts && window.__surfOpts(); if (SL) SP.applySurfaces(m, SL);
        const DGc = window.__desEff && window.__desEff(), zc = (x, y) => { if (DGc && DGc.grid) { const v = SP.gridAt(DGc.grid, x, y); if (v === v) return v; } return SP.surfLevel(m, SL || [], x, y); };   // the finished surface: the design surface where there is one, the existing ground elsewhere
        const ds = design(), outOf = new Map(), into = new Map();
        for (const p of n.pits) { p.name = pitName(p); p.slAuto = (v => v == null ? null : Math.round(v * 1000) / 1000)(zc(p.x, p.y)); p.sl = p.slSet != null && isFinite(+p.slSet) ? +p.slSet : (p.slAuto != null ? p.slAuto : null); p.ilIn = null; p.ilOut = null; into.set(p.id, []); }
        for (const q of n.pipes) { const a = pitById(q.us), b = pitById(q.ds); if (!a || !b) continue; q.len = Math.hypot(b.x - a.x, b.y - a.y); outOf.set(a.id, q); into.get(b.id).push(q); }
        const indeg = new Map(n.pits.map(p => [p.id, into.get(p.id).length])), queue = n.pits.filter(p => !indeg.get(p.id)), order = [];
        while (queue.length) { const p = queue.shift(); order.push(p); const q = outOf.get(p.id); if (q) { indeg.set(q.ds, indeg.get(q.ds) - 1); if (!indeg.get(q.ds)) queue.push(pitById(q.ds)); } }
        for (const p of order) {
          const q = outOf.get(p.id), inc = into.get(p.id); if (inc.length) { const v = inc.map(i => i.dsIL).filter(x => x != null && isFinite(x)); p.ilIn = v.length ? Math.min(...v) : null; }
          if (!q) continue; const b = pitById(q.ds), D = (q.dia || 375) / 1000, cov = SP.coverOf(q.loc || 'road', q.mat || 'RCP', ds.cv), gmin = ds.grade != null ? ds.grade : SP.gradeLim(q.dia || 375).min;
          let u0 = Infinity;   // from the pipes coming in: a drop through the pit, and the outgoing obvert no higher than an incoming one
          for (const i of inc) { if (i.dsIL == null) continue; const a1 = pitById(i.us), dIn = [p.x - a1.x, p.y - a1.y], dOut = [b.x - p.x, b.y - p.y], cosA = (dIn[0] * dOut[0] + dIn[1] * dOut[1]) / ((Math.hypot(...dIn) * Math.hypot(...dOut)) || 1), defl = Math.acos(Math.max(-1, Math.min(1, cosA))) * 180 / Math.PI;
            const drop = inc.length > 1 ? ds.dJ : defl > 15 ? ds.dB : ds.dS; u0 = Math.min(u0, i.dsIL - drop, i.dsIL + (i.dia || 375) / 1000 - D - drop); }
          // the ceiling along the whole pipe: the ground (pit surface levels at the ends) less the minimum cover and the diameter
          const nS = Math.max(2, Math.min(80, Math.ceil(q.len / 1))), ceil = [], gr = [];
          for (let k = 0; k <= nS; k++) { const t = q.len * k / nS, x = p.x + (b.x - p.x) * k / nS, y = p.y + (b.y - p.y) * k / nS, z = k === 0 ? p.sl : k === nS ? b.sl : zc(x, y); if (z != null && isFinite(z)) { ceil.push([t, z - cov - D]); gr.push([t, z]); } }
          if (q.manUS && q.usIL != null && !(q.manDS && q.dsIL != null)) { const r = SP.pipeLine(q.usIL, Infinity, q.len, gmin, ceil.filter(c => c[0] > 1e-6)); q.dsIL = r.ds; }
          else if (!q.manUS || q.usIL == null) { const r = SP.pipeLine(u0, q.manDS && q.dsIL != null ? q.dsIL : Infinity, q.len, gmin, q.manDS && q.dsIL != null ? ceil.filter(c => c[0] < q.len - 1e-6) : ceil); q.usIL = isFinite(r.us) ? r.us : null; if (!(q.manDS && q.dsIL != null)) q.dsIL = q.usIL != null && isFinite(r.ds) ? r.ds : null; }
          q.grade = q.usIL != null && q.dsIL != null && q.len > 0 ? (q.usIL - q.dsIL) / q.len : null;
          q.covUS = p.sl != null && q.usIL != null ? p.sl - q.usIL - D : null; q.covDS = b.sl != null && q.dsIL != null ? b.sl - q.dsIL - D : null; q.covMin = cov; q.gmin = gmin;
          q.covLow = null; if (q.usIL != null && q.dsIL != null) for (const [t, z] of gr) { const c = z - (q.usIL + (q.dsIL - q.usIL) * t / (q.len || 1)) - D; if (q.covLow == null || c < q.covLow.c) q.covLow = { c, t }; }
          // the stretches of the pipe short of the minimum cover: [from, to, least cover, where] (m along the pipe), for the red callouts on the long section
          q.covBad = null; if (q.usIL != null && q.dsIL != null && gr.length) { const thr = cov - 0.005, r3 = v => Math.round(v * 1000) / 1000, cs = gr.map(([t, z]) => [t, z - (q.usIL + (q.dsIL - q.usIL) * t / (q.len || 1)) - D]), B = []; let cur = null;
            for (let k = 0; k < cs.length; k++) { const [t, c] = cs[k], bad = c < thr;
              if (bad && !cur) { let t0 = t; if (k) { const [tp, cp] = cs[k - 1]; t0 = Math.min(t, Math.max(tp, tp + (t - tp) * (cp - cov) / ((cp - c) || 1))); } cur = { a: Math.max(0, t0), b: t, c, t }; }
              if (bad) { cur.b = t; if (c < cur.c) { cur.c = c; cur.t = t; } }
              else if (cur) { const [tp, cp] = cs[k - 1]; cur.b = Math.min(t, Math.max(tp, tp + (t - tp) * (cov - cp) / ((c - cp) || 1))); B.push(cur); cur = null; } }
            if (cur) B.push(cur); if (B.length) q.covBad = B.map(x => [r3(x.a), r3(x.b), r3(x.c), r3(x.t)]); }
          p.ilOut = q.usIL;
        }
        for (const p of n.pits) {   // pit depths and (automatic) sizes from them
          const ils = [p.ilIn, p.ilOut].filter(v => v != null && isFinite(v)); p.depth = p.sl != null && ils.length ? p.sl - Math.min(...ils) : null;
          const dMax = Math.max(0, ...n.pipes.filter(q => q.us === p.id || q.ds === p.id).map(q => q.dia || 375));
          p.sizeAuto = p.depth != null ? SP.pitSizeFor(p.type, p.depth, dMax) : null;
          if (p.sizeAuto && p.sizeMin) { const L = SP.pitType(p.type).sizes, a = L.indexOf(p.sizeAuto), b = L.indexOf(p.sizeMin); if (b > a && a >= 0) p.sizeAuto = p.sizeMin; }   // drawn pits start at 600 × 900 and only get bigger with depth
          if (ds.pitAuto && !p.sizeSet && p.sizeAuto) p.size = p.sizeAuto;
        }
        // the catchment each inlet pit most likely takes: the one whose outlet it sits at, otherwise the lowest inlet pit inside (or right beside) the catchment
        const cats = state.shapes.filter(x => x.cat && x.pts && x.pts.length >= 3), inl = n.pits.filter(isInlet), take = new Map();
        const inside = (R, x, y) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b2 = R[j]; if ((a[1] > y) !== (b2[1] > y) && x < (b2[0] - a[0]) * (y - a[1]) / (b2[1] - a[1]) + a[0]) c = !c; } return c; };
        const edgeD = (R, x, y) => { let d = Infinity; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[j], b2 = R[i], dx = b2[0] - a[0], dy = b2[1] - a[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)); d = Math.min(d, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)); } return d; };
        for (const c of cats) {
          let pick = null; const pour = c.from && c.from.catpt;
          if (pour) { let bd = 8; for (const p of inl) { const d = Math.hypot(p.x - pour[0], p.y - pour[1]); if (d < bd) { bd = d; pick = p; } } }
          if (!pick) { const cand = inl.filter(p => inside(c.pts, p.x, p.y) || edgeD(c.pts, p.x, p.y) < 3); if (cand.length) pick = cand.reduce((a, p) => (p.sl ?? 1e9) < (a.sl ?? 1e9) ? p : a, cand[0]); }
          if (pick) { const area = Math.abs(c.pts.reduce((s2, p, i, R) => s2 + p[0] * R[(i + 1) % R.length][1] - R[(i + 1) % R.length][0] * p[1], 0) / 2), cur2 = take.get(pick.id); if (!cur2 || area > cur2.area) take.set(pick.id, { id: c.id, area }); }
        }
        for (const p of n.pits) { p.catAuto = isInlet(p) && take.has(p.id) ? take.get(p.id).id : null; p.cat = !isInlet(p) ? null : p.catSet === 'none' ? null : p.catSet != null && state.shapes.some(x => x.id === p.catSet) ? p.catSet : p.catAuto; }
      }
      window.__drnCompute = drnCompute;
      // ---- drawing: each click a pit, joined to the one before; a click on an existing pit joins the run to it (and ends the run); Esc, Enter, a double-click or right-click ends it
      let run = null, prevEl = null;
      const clearPrev = () => { if (prevEl) { prevEl.remove(); prevEl = null; } };
      const endRun = (msg) => { run = null; clearPrev(); if (msg !== false) setStatus(msg || 'Run finished. Click to start another run (its first click is the outlet, or click an existing pit to branch into it); Esc to leave the tool.', 'ok'); };
      window.__drnEnd = endRun;
      const nearPit = g => { const lim = 2.8 * state.model.plan.D / 1000; let best = null, bd = lim; for (const p of N().pits) { const d = Math.hypot(p.x - g[0], p.y - g[1]); if (d < bd) { bd = d; best = p; } } return best; };
      const newPit = (g, line, numb, type) => { const n = N(), p = type === 'HW' ? { id: 'p' + (n.seq++), x: g[0], y: g[1], type: 'HW', size: 'To suit pipe', line, num: numb } : { id: 'p' + (n.seq++), x: g[0], y: g[1], type: 'FIP', size: '600 × 900', sizeMin: '600 × 900', line, num: numb }; n.pits.push(p); return p; };
      const newPipe = (a, b) => { const n = N(), ds = design(); const q = { id: 'q' + (n.seq++), us: a.id, ds: b.id, dia: ds.dia, mat: 'RCP', loc: 'road' }; n.pipes.push(q); return q; };
      const renumber = (topId, line) => { const n = N(); let p = pitById(topId), k = 1; const seen = new Set(); while (p && p.line === line && !seen.has(p.id)) { seen.add(p.id); p.num = k++; const q = n.pipes.find(x => x.us === p.id); p = q ? pitById(q.ds) : null; } };   // a line is numbered from its top end down: 1/1, 2/1 …
      // drawing goes upstream: the first click is the outlet (a headwall), each click after it the next pit upstream (a 600 × 900 grated field inlet), joined by a pipe draining to the pit before
      window.__drnClick = g => {
        const n = N(), hit = nearPit(g);
        if (!run) {
          const line = Math.max(0, ...n.pits.map(p => p.line || 0)) + 1;
          if (hit) { run = { from: hit.id, line, start: hit.id }; setStatus('Branching into pit ' + pitName(hit) + ' (line ' + line + '): click the next pit upstream.', 'ok'); return; }
          window.__undoPush(); const p = newPit(g, line, 1, 'HW'); run = { from: p.id, line, start: p.id }; state.selDrn = { k: 'pit', id: p.id }; renderSoon(); setStatus('Outlet ' + pitName(p) + ' placed (a headwall): click where the next pit goes upstream. Click an existing pit to bring that line in here.', 'ok'); return;
        }
        const from = pitById(run.from); if (!from) { run = null; return; }
        if (hit && hit.id === from.id) return;
        if (hit) { if (n.pipes.some(q => q.us === hit.id)) { setStatus('Pit ' + pitName(hit) + ' already drains to another pit, so it cannot drain here too. Finish the run (double-click or Enter), or click somewhere else for a new pit.', 'warn'); return; }
          window.__undoPush(); newPipe(hit, from); renumber(run.from, run.line); state.selDrn = { k: 'pit', id: hit.id }; endRun('Pit ' + pitName(hit) + ' now drains to ' + pitName(from) + '. Click to start another run (the first click is its outlet, or an existing pit to branch into), or Esc to leave the tool.'); renderSoon(); return; }
        window.__undoPush(); const p = newPit(g, run.line, 1); newPipe(p, from); run.from = p.id; renumber(p.id, run.line); state.selDrn = { k: 'pit', id: p.id }; renderSoon(); setStatus('Pit ' + pitName(p) + ' placed upstream and joined. Click the next pit upstream, or double-click / Enter / right-click to finish the run.', 'ok');
      };
      plan.addEventListener('pointermove', e => {
        if (state.tool !== 'pitpipe' || !run || !state.model) { clearPrev(); return; } const svg = plan.querySelector('svg'), q = sheetOf(e), a = pitById(run.from); if (!svg || !q || !a) return; const A = tfNow()(a.x, a.y);
        if (!prevEl || !svg.contains(prevEl)) { prevEl = document.createElementNS('http://www.w3.org/2000/svg', 'line'); prevEl.setAttribute('stroke', '#0050c8'); prevEl.setAttribute('stroke-width', '0.6'); prevEl.setAttribute('stroke-dasharray', '2 1.2'); prevEl.setAttribute('pointer-events', 'none'); svg.appendChild(prevEl); }
        prevEl.setAttribute('x1', A[0]); prevEl.setAttribute('y1', A[1]); prevEl.setAttribute('x2', q[0]); prevEl.setAttribute('y2', q[1]);
      });
      document.addEventListener('keydown', e => {
        if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) return;
        if (state.tool === 'pitpipe' && run && (e.key === 'Escape' || e.key === 'Enter')) { e.preventDefault(); e.stopImmediatePropagation(); endRun(); return; }
        if (!state.tool && state.selDrn && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); e.stopImmediatePropagation(); drnDelete(state.selDrn); }
        else if (state.selDrn && e.key === 'Escape' && !state.tool) { state.selDrn = null; renderSoon(); }
      }, true);
      plan.addEventListener('dblclick', e => { if (state.tool === 'pitpipe' && run) { e.preventDefault(); e.stopImmediatePropagation(); endRun(); } }, true);
      function drnDelete(sel) {
        const n = N(); window.__undoPush();
        if (sel.k === 'pit') {   // a pit in the middle: the pits either side are joined by one pipe; at the top or bottom end the network just stops at the next pit
          const p = pitById(sel.id), nm0 = p ? pitName(p) : '', out = n.pipes.find(q => q.us === sel.id), inc = n.pipes.filter(q => q.ds === sel.id);
          if (out && inc.length) {
            const b = pitById(out.ds), main = inc.find(q => { const a = pitById(q.us); return a && p && a.line === p.line; }) || inc[0];
            for (const q of inc) { q.ds = out.ds; if (out.manDS) { q.dsIL = out.dsIL; q.manDS = true; } else { delete q.manDS; } if (q === main) { q.dia = Math.max(q.dia || 375, out.dia || 375); if (!q.mat) q.mat = out.mat; } }
            n.pipes = n.pipes.filter(q => q !== out); n.pits = n.pits.filter(x => x.id !== sel.id);
            const ups = inc.map(q => pitById(q.us)).filter(Boolean).map(pitName);
            setStatus('Pit ' + nm0 + ' deleted; ' + ups.join(', ') + ' now join' + (ups.length === 1 ? 's' : '') + ' straight to ' + (b ? pitName(b) : 'the next pit') + '. Ctrl + Z brings it back.', 'ok');
          } else {
            n.pits = n.pits.filter(x => x.id !== sel.id); n.pipes = n.pipes.filter(q => q.us !== sel.id && q.ds !== sel.id);
            const nx = out ? pitById(out.ds) : inc.length === 1 ? pitById(inc[0].us) : null;
            setStatus('Pit ' + nm0 + ' deleted' + (out ? '; the line now starts at ' + (nx ? pitName(nx) : 'the next pit') : inc.length ? '; the network now ends at ' + (nx ? pitName(nx) : 'the pits above it') : '') + '. Ctrl + Z brings it back.', 'ok');
          }
        }
        else { n.pipes = n.pipes.filter(q => q.id !== sel.id); setStatus('Pipe deleted. Ctrl + Z brings it back.', 'ok'); }
        state.selDrn = null; renderSoon();
      }
      // ---- selecting and dragging (no tool on): a click selects a pit or pipe; dragging a pit moves it (its pipes follow)
      let dg = null;
      plan.addEventListener('pointerdown', e => {
        if (e.button || state.sheet > 0 || !state.model || state.model.locality) return;
        const t = e.target.closest && e.target.closest('.drnp, .drnl');
        if (!t) { if (state.selDrn && !state.tool) { state.selDrn = null; renderSoon(); } return; }
        if (state.tool && state.tool !== 'pitpipe') return; if (state.tool === 'pitpipe') return;   // (while drawing, a click on a pit joins to it)
        if ($('wsCanvas') && $('wsCanvas').classList.contains('hand')) return;
        e.preventDefault(); e.stopImmediatePropagation(); if (window.__clearObjSel) window.__clearObjSel('drn');
        const k = t.classList.contains('drnp') ? 'pit' : 'pipe', id = t.dataset.id; state.selDrn = { k, id }; renderSoon();
        if (k === 'pit') { try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } dg = { id, c0: [e.clientX, e.clientY], q0: sheetOf(e), moved: false, snap: null }; }
      }, true);
      plan.addEventListener('pointermove', e => { if (!dg) return; e.stopImmediatePropagation(); if (!dg.moved && Math.hypot(e.clientX - dg.c0[0], e.clientY - dg.c0[1]) < 3) return; if (!dg.moved) { dg.moved = true; window.__undoPush(); } const p = pitById(dg.id), q = sheetOf(e); if (!p || !q) return; const g = groundOf(q); p.x = g[0]; p.y = g[1]; renderSoon(); }, true);
      plan.addEventListener('pointerup', e => { if (!dg) return; e.stopImmediatePropagation(); dg = null; }, true);
      // ---- right-click: a pit's type, size and catchment; a pipe's diameter and material; a long section; delete. While drawing: finish the run
      plan.addEventListener('contextmenu', e => {
        if (!state.model || state.model.locality || state.sheet > 0) return;
        if (state.tool === 'pitpipe' && run) { e.preventDefault(); e.stopImmediatePropagation(); endRun(); return; }
        const t = e.target.closest && e.target.closest('.drnp, .drnl'); if (!t || (state.tool && state.tool !== 'pitpipe') || !window.__cmShow) return;
        e.preventDefault(); e.stopImmediatePropagation(); const id = t.dataset.id;
        if (t.classList.contains('drnp')) {
          const p = pitById(id); if (!p) return; state.selDrn = { k: 'pit', id }; renderSoon(); const T = SP.pitType(p.type), ck = b => b ? '✓ ' : '  ';
          const items = [{ head: 'Pit ' + pitName(p) + ' – type' }, ...SP.PIT_TYPES.map(tp => ({ label: ck(tp.k === p.type) + tp.name, fn: () => drnSet('pit', id, x => { x.type = tp.k; if (!tp.sizes.includes(x.size)) x.size = tp.def; }) })), '-', { head: 'Size' }, { label: ck(!p.sizeSet) + 'Auto (by depth)', fn: () => drnSet('pit', id, x => { delete x.sizeSet; }) }, ...T.sizes.map(sz => ({ label: ck(p.sizeSet && sz === p.size) + sz, fn: () => drnSet('pit', id, x => { x.size = sz; x.sizeSet = true; }) }))];
          if (T.inlet) { const cats = state.shapes.filter(x => x.cat); items.push('-', { head: 'Catchment' }, { label: ck(p.catSet == null) + 'Automatic' + (p.catAuto ? ' (' + ((state.shapes.find(x => x.id === p.catAuto) || {}).name || '?') + ')' : ' (none found)'), fn: () => drnSet('pit', id, x => { delete x.catSet; }) }, { label: ck(p.catSet === 'none') + 'None', fn: () => drnSet('pit', id, x => { x.catSet = 'none'; }) }, ...cats.map(c => ({ label: ck(p.catSet === c.id) + (c.name || 'Catchment'), fn: () => drnSet('pit', id, x => { x.catSet = c.id; }) }))); }
          { const rot = v => drnSet('pit', id, x => { const r = ((+v % 360) + 540) % 360 - 180; if (Math.abs(r) < 1e-6) delete x.rot; else x.rot = +r.toFixed(1); });
            items.push('-', { label: 'Rotate…' + (p.rot ? ' (' + (+p.rot) + '°)' : ''), fn: () => window.__askText('Rotate pit ' + pitName(p), [['Rotation in degrees, any angle (clockwise; negative turns it anticlockwise; 0 puts it back). It adds to the line of its pipe.', String(+p.rot || 0)]], v => { const n = parseFloat(v[0]); if (isFinite(n)) rot(n); }) }); }
          items.push('-', { label: 'Reverse line ' + p.line + ' (whole string)', fn: () => drnReverse(p.line) }, { label: 'Long section of this reach…', fn: () => longSection(id) }, { label: 'Long section on a sheet', fn: () => window.__drnLsAdd && window.__drnLsAdd(id) }, { label: 'Delete pit', key: 'Del', fn: () => drnDelete({ k: 'pit', id }) });
          window.__cmShow(e.clientX, e.clientY, items);
        } else {
          const q = pipeById(id); if (!q) return; state.selDrn = { k: 'pipe', id }; renderSoon(); const ck = b => b ? '✓ ' : '  ';
          const Lq = lineOfSel({ k: 'pipe', id });
          window.__cmShow(e.clientX, e.clientY, [{ label: 'Reverse line ' + Lq + ' (whole string)', fn: () => drnReverse(Lq) }, '-', { head: 'Pipe diameter (mm)' }, ...SP.PIPE_DIA.map(d => ({ label: ck(d === q.dia) + d, fn: () => drnSet('pipe', id, x => { x.dia = d; }) })), '-', { head: 'Material' }, ...SP.PIPE_MAT.map(mt => ({ label: ck(mt === q.mat) + mt + ' – ' + SP.PIPE_MAT_NAME[mt], fn: () => drnSet('pipe', id, x => { x.mat = mt; }) })), '-',
            { label: 'Long section of this reach…', fn: () => longSection(q.us) }, { label: 'Long section on a sheet', fn: () => window.__drnLsAdd && window.__drnLsAdd(q.us) }, { label: 'Delete pipe', key: 'Del', fn: () => drnDelete({ k: 'pipe', id }) }]);
        }
      }, true);
      function drnSet(k, id, fn, msg) { const o = k === 'pit' ? pitById(id) : pipeById(id); if (!o) return; window.__undoPush(); fn(o); renderSoon(msg); }
      document.addEventListener('keydown', e => {   // [ and ] turn the selected pit 10° anticlockwise / clockwise
        if ((e.key !== '[' && e.key !== ']') || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || !state.selDrn || state.selDrn.k !== 'pit') return; const p = pitById(state.selDrn.id); if (!p) return; e.preventDefault();
        drnSet('pit', p.id, x => { const r = (((+x.rot || 0) + (e.key === ']' ? 10 : -10)) % 360 + 540) % 360 - 180; if (Math.abs(r) < 1e-6) delete x.rot; else x.rot = +r.toFixed(1); }); setStatus('Pit ' + pitName(p) + ' rotated to ' + (+p.rot || 0) + '°.', 'ok'); });
      window.__drnSet = drnSet;
      // ---- reverse a whole line (string) of pits and pipes: every pipe between pits of that line turns round, the pits are numbered again from the new top end,
      // and fixed inverts swap ends. Lines joining into it keep draining into the same pits.
      const lineOfSel = sel => { if (!sel) return null; if (sel.k === 'pit') { const p = pitById(sel.id); return p ? p.line : null; } const q = pipeById(sel.id), a = q && pitById(q.us), b = q && pitById(q.ds); return a && b && a.line === b.line ? a.line : a ? a.line : null; };
      function drnReverse(L) {
        const n = N(), pits = n.pits.filter(p => p.line === L), ids = new Set(pits.map(p => p.id)); const inner = n.pipes.filter(q => ids.has(q.us) && ids.has(q.ds));
        if (!inner.length && !n.pipes.some(q => ids.has(q.us))) { setStatus('Line ' + L + ' has no pipes to reverse.', 'warn'); return; }
        const top = pits.find(p => !inner.some(q => q.ds === p.id)), end = pits.find(p => !inner.some(q => q.us === p.id));
        const order = []; for (let p = top, g = 0; p && g++ < 1000; ) { order.push(p); const q = inner.find(x => x.us === p.id); p = q ? pitById(q.ds) : null; }
        if (order.length !== pits.length) { setStatus('Line ' + L + ' is not one continuous string of pipes, so it cannot be reversed as a whole.', 'warn'); return; }
        const out = n.pipes.find(q => q.us === end.id && !ids.has(q.ds)), X = out && pitById(out.ds);
        if (out && X && n.pipes.some(q => q.us === X.id)) { setStatus('Line ' + L + ' joins into pit ' + pitName(X) + ' on line ' + X.line + '. Reversed, pit ' + pitName(X) + ' would drain two ways (back up line ' + L + ' and on down line ' + X.line + '), so line ' + L + ' was left as it is. Delete the pipe ' + pitName(end) + ' – ' + pitName(X) + ' first, then reverse it.', 'warn'); return; }
        window.__undoPush();
        const flip = q => { [q.us, q.ds] = [q.ds, q.us]; [q.usIL, q.dsIL] = [q.dsIL, q.usIL]; const mu = q.manUS, md = q.manDS; delete q.manUS; delete q.manDS; if (md) q.manUS = true; if (mu) q.manDS = true; };
        for (const q of inner) flip(q); if (out && X) flip(out);
        const newOrder = order.slice().reverse(), was = pitName(newOrder[0]); newOrder.forEach((p, i) => { p.num = i + 1; });
        state.selDrn = state.selDrn && (pitById(state.selDrn.id) || pipeById(state.selDrn.id)) ? state.selDrn : null; drnCompute(); renderSoon('Reversing the line…');
        setStatus('Line ' + L + ' reversed: it now runs from ' + pitName(newOrder[0]) + (was !== pitName(newOrder[0]) ? ' (was ' + was + ')' : '') + ' down to ' + (out && X ? pitName(X) : pitName(newOrder[newOrder.length - 1])) + ' (' + inner.length + (out && X ? ' + 1' : '') + ' pipes, pits numbered again from the top end; automatic inverts worked out again, fixed ones swapped ends). Ctrl + Z undoes it.', 'ok');
      }
      window.__drnReverse = drnReverse; window.__drnLineOf = lineOfSel;
      // ---- the longitudinal section from a pit down to the outlet, in a window of its own
      const escH = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      // ---- the long section window is also an editor: raise or lower the whole line or either end of a pipe (by the step, or a typed amount), and change any pit or
      // pipe detail in its tables (Enter or a pick in a list applies it at once). Raising a pipe lifts the pipes coming into it to suit (keeping their grades); lowering leaves them
      let lsFrom = null, lsStep = 0.05, lsSel = new Set(), lsSelFor = null, lsAnchor = null;   // the pipes picked in the long section window (a section of the line), for raising or lowering together
      const lsDrop = (qIn, qOut) => Math.max(0, (qIn.dsIL != null && qOut.usIL != null) ? qIn.dsIL - qOut.usIL : 0);
      function lsLiftUp(pitId, il, keep, seen) {   // the pipes coming into pitId: their downstream inverts no lower than il + the drop they had (each lifted whole, and on up the line)
        for (const j of N().pipes.filter(x => x.ds === pitId)) { if (seen.has(j.id) || j.dsIL == null || j.usIL == null) continue; const need = il + (keep.get(j.id) || 0) - j.dsIL; if (need <= 1e-6) continue;
          seen.add(j.id); j.usIL = +(j.usIL + need).toFixed(3); j.dsIL = +(j.dsIL + need).toFixed(3); j.manUS = j.manDS = true; lsLiftUp(j.us, j.usIL, keep, seen); }
      }
      function lsMove(pipesIn, end, d) {   // move the pipes (both ends, or just one end) by d metres; a raise lifts the pipes upstream to suit
        if (!d) return; const n = N(), keep = new Map(); for (const j of n.pipes) { const out = n.pipes.find(x => x.us === j.ds); if (out) keep.set(j.id, lsDrop(j, out)); }
        window.__undoPush(); const moved = new Set(pipesIn.map(q => q.id));
        for (const q of pipesIn) { if (q.usIL == null || q.dsIL == null) continue; if (end !== 'ds') q.usIL = +(q.usIL + d).toFixed(3); if (end !== 'us') q.dsIL = +(q.dsIL + d).toFixed(3); q.manUS = q.manDS = true; }
        if (d > 0) for (const q of pipesIn) if (end !== 'ds') lsLiftUp(q.us, q.usIL, keep, moved);
        drnCompute(); renderSoon(); if (lsFrom) longSection(lsFrom);
      }
      // a reach for a long section: from the top of the line the pit is on (up its own line's pipes; the longest way up where a junction has no pipe of that line) down to
      // the outlet, with the ground and the design surface along it, the retaining walls it crosses and (once there is a design storm) the hydraulic grade line
      function lsRun(fromId) {
        drnCompute(); const n = N(), pits = [], pipes = []; let p = pitById(fromId), guard = 0;
        if (p) { const seen = new Set([p.id]); for (let g = 0; g < 500; g++) { const inc = n.pipes.filter(q => q.ds === p.id).map(q => pitById(q.us)).filter(x => x && !seen.has(x.id)); if (!inc.length) break;
          const same = inc.filter(x => x.line === p.line); if (!same.length) break; p = same[0]; seen.add(p.id); } }
        while (p && guard++ < 500) { pits.push(p); const q = n.pipes.find(x => x.us === p.id); if (!q) break; pipes.push(q); p = pitById(q.ds); }
        if (pits.length < 2) return null;
        const m = state.model, ground = [], dsg = [], SLs = (window.__surfOpts && window.__surfOpts()) || [], DG = window.__desEff && window.__desEff(); let c0 = 0;
        for (let i = 0; i < pipes.length; i++) { const a = pits[i], b = pits[i + 1], L = pipes[i].len, n2 = Math.max(2, Math.ceil(L / 1)); for (let j = 0; j <= n2; j++) { if (i && !j) continue; const t = j / n2, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = SP.surfLevel(m, SLs, x, y); if (z != null) ground.push([c0 + L * t, z]);
          if (DG && DG.grid) { const v = SP.gridAt(DG.grid, x, y); dsg.push([c0 + L * t, z, v === v ? v : null]); } } c0 += L; }
        // retaining walls the line crosses: the design runs up to the wall (its top, or its foot for a pad in cut) and the wall is drawn as the step down to the ground
        const padsL = state.shapes.filter(x => x.pad && x.pts && x.pts.length >= 3).map(SP.padGeom), wallsL = state.shapes.filter(x => x.wall && x.pts && x.pts.length >= 2), lsWalls = [];
        if (padsL.length && wallsL.length) { const zeF = (x, y) => SP.surfLevel(m, SLs, x, y), path = pits.map(pt => [pt.x, pt.y]);
          for (const wl of wallsL) for (const x of SP.pathCross(path, wl.pts, false)) { const h = SP.wallHeightAt(padsL, (window.__zBase && window.__zBase()) || zeF, x.p[0], x.p[1]); if (h) lsWalls.push({ c: x.c, zt: h.zp, zb: h.ze }); } }
        { const D2 = dsg.length ? SP.designToGround(dsg, lsWalls.map(w => w.c)) : []; dsg.length = 0; for (const q of D2) dsg.push([q[0], q[2]]); }   // the design runs on to meet the existing ground (or a wall)
        let H = null, RR = null; if (state.ifd) try { RR = ratRun(); H = hglRun(RR); } catch (e) { H = null; }   // the hydraulic grade line (QUDM 7.16.16) once there is a design storm
        const ro = ratOpt(), aep = +ro.aep, aepT = aep >= 63 ? '1 EY' : (Math.round(aep * 100) / 100) + '% AEP', rigid = /^(RCP|FRC|RCBC|DICL)$/i;
        const desc = p => { const T = SP.PIT_TYPES.find(t => t.k === p.type) || {}, nm = String(T.name || p.type || 'PIT').toUpperCase().replace(/\s*–\s*/g, ' – '), sz = String(p.size || ''), m2 = /(\d+)\s*×\s*(\d+)/.exec(sz), md = /(\d+)\s*dia/i.exec(sz);
          return { lines: [md ? md[1] + 'Ø ' + nm : nm], dims: m2 ? [m2[1] + ' (L)', m2[2] + ' (W)'] : md ? [] : sz && sz !== '—' ? [sz.toUpperCase()] : [] }; };
        const zPit = p => { const ze = SP.surfLevel(m, SLs, p.x, p.y), zd = DG && DG.grid ? SP.gridAt(DG.grid, p.x, p.y) : null; return { zEx: ze != null ? ze : null, zDes: zd === zd && zd != null ? zd : null }; };
        const pipeX = q => { const x = RR && RR.pipes.get(q.id); let Vf = x ? x.Vf : null, Qcap = x ? x.Qcap : null; if (!x && q.grade > 0) try { const c = SP.pipeFull((q.dia || 375) / 1000, q.grade, SP.pipeFric(q, ro)); Vf = c.V; Qcap = c.Q; } catch (e) { /* no capacity */ }
          return { Vf, Qcap, Q: x ? x.Q : null, V: x ? x.V : null, bed: rigid.test(q.mat || 'RCP') ? 'HS2*' : 'FLEXIBLE*' }; };
        const lineNo = pits[0].line != null ? pits[0].line : (/\/(\d+)$/.exec(pits[0].name || '') || [])[1];
        return { pits: pits.map(x => Object.assign({}, x, { desc: desc(x) }, zPit(x), H && H.pits.get(x.id) ? { hgl: H.pits.get(x.id).hgl, wse: H.pits.get(x.id).wse } : {})), pipes: pipes.map(x => Object.assign({}, x, pipeX(x), H && H.pipes.get(x.id) ? { hUs: H.pipes.get(x.id).hUs, hDs: H.pipes.get(x.id).hDs } : {})), ground, design: dsg, walls: lsWalls, raw: { pits, pipes }, aep: state.ifd ? aepT : null, title: lineNo != null ? 'LINE ' + lineNo : null };
      }
      window.__drnLsRun = lsRun;
      function longSection(fromId) {
        lsFrom = fromId; const run = lsRun(fromId); if (!run) { setStatus('That pit has no pipe downstream of it, so there is no section to draw.', 'warn'); return; }
        const pits = run.raw.pits, pipes = run.raw.pipes; if (lsSelFor !== pits[0].id) { lsSel = new Set(); lsAnchor = null; lsSelFor = pits[0].id; } for (const id of [...lsSel]) if (!pipes.some(q => q.id === id)) lsSel.delete(id);
        const svg = SP.longSectionSvg({ pits: run.pits, pipes: run.pipes, ground: run.ground, design: run.design, walls: run.walls }, { title: 'Longitudinal section – ' + pits[0].name + ' to ' + pits[pits.length - 1].name, hs: '', edit: true, noTable: true, sel: lsSel });
        const w = window.open('', 'GroundworkLongSection', 'width=1220,height=900,resizable=yes,scrollbars=yes'); if (!w) { setStatus('Allow pop-ups for this page to see the long section in its own window.', 'warn'); return; }
        const sy = w.document && w.document.scrollingElement ? w.document.scrollingElement.scrollTop : 0, f3 = v => v != null && isFinite(v) ? (+v).toFixed(3) : '';
        const opt2 = (list, cur) => list.map(([v, t]) => `<option value="${escH(v)}"${String(v) === String(cur) ? ' selected' : ''}>${escH(t)}</option>`).join('');
        const pitRows = pits.map(p => { const T = SP.pitType(p.type), il = Math.min(p.ilIn ?? Infinity, p.ilOut ?? Infinity);
          return `<tr data-p="${escH(p.id)}"><td><input class="nm" value="${escH(p.name)}" size="6"></td><td><select class="ty">${opt2(SP.PIT_TYPES.map(t => [t.k, t.name]), p.type)}</select></td>`
            + `<td><select class="sz">${opt2([['', 'Auto' + (p.sizeAuto ? ' (' + p.sizeAuto + ')' : '')]].concat(T.sizes.map(z => [z, z])), p.sizeSet ? (p.size || T.def) : '')}</select></td>`
            + `<td><input class="sl" value="${p.slSet != null ? f3(p.slSet) : ''}" placeholder="${p.slAuto != null ? f3(p.slAuto) + ' (auto)' : 'auto'}" size="13"></td><td>${f3(p.ilIn)}</td><td>${f3(p.ilOut)}</td><td>${p.sl != null && isFinite(il) ? (p.sl - il).toFixed(2) : ''}</td></tr>`; }).join('');
        const pipeRows = pipes.map((q, i) => `<tr data-q="${escH(q.id)}"><td>${escH(pits[i].name)} → ${escH(pits[i + 1].name)}</td><td><select class="dia">${opt2(SP.PIPE_DIA.map(d => [d, d + ' mm']), q.dia || 375)}</select></td><td><select class="mat">${opt2(SP.PIPE_MAT.map(mt => [mt, mt]), q.mat || 'RCP')}</select></td>`
          + `<td><input class="us" value="${f3(q.usIL)}" size="8"></td><td><input class="ds" value="${f3(q.dsIL)}" size="8"></td><td>${q.len != null ? q.len.toFixed(2) : ''}</td><td><input class="gr" value="${q.grade != null ? (q.grade * 100).toFixed(2) : ''}" size="6"></td>`
          + `<td>${q.manUS || q.manDS ? 'fixed <button class="auto" title="Let Groundwork work this pipe\'s inverts out again (cover, grade and drops)">auto</button>' : 'auto'}</td></tr>`).join('');
        w.document.open(); w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Long section – ' + escH(pits[0].name) + ' to ' + escH(pits[pits.length - 1].name) + '</title><style>body{margin:0;background:#f4f4f5;font:13px Helvetica,Arial,sans-serif}header{display:flex;gap:10px;align-items:center;padding:10px 16px;background:#fff;border-bottom:1px solid #ddd;position:sticky;top:0;z-index:2;flex-wrap:wrap}header b{font-size:15px}.selbar{flex-basis:100%}.selbar #lsSelTxt{color:#a4532c;min-width:220px}.lsPipe{cursor:pointer}.lsPipe:hover{fill:#b9d0ff}.lsPipe.sel{fill:#f6c8b4;stroke:#e4572e;stroke-width:2.4}.selbar button:disabled{opacity:.45;cursor:default}header span{color:#666}button{font:inherit;padding:4px 10px;border:1px solid #ccc;background:#fff;border-radius:6px;cursor:pointer}button:hover{border-color:#a4532c;color:#a4532c}.bar{display:flex;gap:6px;align-items:center;margin-left:auto;flex-wrap:wrap}.bar input{width:70px;font:inherit;padding:3px 5px}main{padding:14px}svg{width:100%;height:auto;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.12)}.lsb:hover circle{fill:#fbeee6}h3{margin:16px 0 6px;font-size:14px}table{border-collapse:collapse;background:#fff;width:100%;box-shadow:0 1px 3px rgba(0,0,0,.12)}th,td{padding:4px 8px;border-bottom:1px solid #e6e6e6;text-align:left;white-space:nowrap}th{background:#fafafa;font-weight:600}td input,td select{font:inherit;padding:2px 4px;border:1px solid #ccc;border-radius:4px}td input:focus,td select:focus{outline:2px solid #a4532c55}.hint{color:#666;margin:6px 0}@media print{header .bar,.hint,button.auto,.lsb{display:none}main{padding:0}svg,table{box-shadow:none}td input,td select{border:none;appearance:none;-webkit-appearance:none;background:none}}</style></head><body>'
          + '<header><b>GROUND<span style="color:#a4532c">WORK</span></b><span>Longitudinal section · ground from ' + escH(window.__surfDesc ? window.__surfDesc() : 'the GIS contours') + ' (indicative)</span>'
          + '<div class="bar"><span>Step</span><input id="lsStep" type="number" step="0.01" value="' + lsStep.toFixed(3) + '"><span>m</span><span style="margin-left:8px">Whole line</span><button id="lsUp" title="Raise every pipe in this line by the step (the pipes coming into it are lifted to suit)">+ Raise</button><button id="lsDn" title="Lower every pipe in this line by the step">− Lower</button><span style="margin-left:8px">Move by</span><input id="lsBy" type="number" step="0.01" placeholder="e.g. -0.15"><span>m</span><button id="lsGo">Apply</button><button id="lsPrint" style="margin-left:8px">Print</button></div>'
          + '<div class="bar selbar"><span><b>Selected pipes</b></span><span id="lsSelTxt"></span><button id="lsSUp" title="Raise the selected pipes (both ends) by the step; the pipes upstream are lifted to suit">+ Raise</button><button id="lsSDn" title="Lower the selected pipes (both ends) by the step; the pipes upstream stay where they are">− Lower</button><span>Move by</span><input id="lsSBy" type="number" step="0.01" placeholder="e.g. 0.10"><span>m</span><button id="lsSGo">Apply</button><button id="lsSClr" title="Clear the selection (Esc)">Clear</button></div></header>'
          + '<main>' + svg + '<p class="hint">The + / − buttons at each end of a pipe raise or lower just that end by the step. Click a pipe to select it (Shift + click another to select the run between them) and use <b>Selected pipes</b> to raise or lower that section of the line as a whole. Raising lifts the pipes coming into it to suit; lowering leaves them where they are. Edit any value in the tables and press Enter (or pick from a list) to apply it.</p>'
          + '<h3>Pits</h3><table><tr><th>Pit</th><th>Type</th><th>Size</th><th>Surface level</th><th>Invert in</th><th>Invert out</th><th>Depth to invert</th></tr>' + pitRows + '</table>'
          + '<h3>Pipes</h3><table><tr><th>Pipe</th><th>Diameter</th><th>Material</th><th>US invert</th><th>DS invert</th><th>Length (m)</th><th>Grade (%)</th><th>Inverts</th></tr>' + pipeRows + '</table></main></body></html>');
        w.document.close(); try { w.focus(); } catch (_) { /* ignore */ }
        const D = w.document, num = v => { const n2 = parseFloat(String(v).replace(/[^0-9.+\-]/g, '')); return isFinite(n2) ? n2 : null; }, stepNow = () => { const v = num(D.getElementById('lsStep').value); if (v != null && v > 0) lsStep = v; return lsStep; };
        if (sy) try { D.scrollingElement.scrollTop = sy; } catch (_) { /* ignore */ }
        D.getElementById('lsPrint').onclick = () => w.print();
        D.getElementById('lsUp').onclick = () => lsMove(pipes, 'both', stepNow()); D.getElementById('lsDn').onclick = () => lsMove(pipes, 'both', -stepNow());
        const goBy = () => { const v = num(D.getElementById('lsBy').value); if (v) lsMove(pipes, 'both', v); }; D.getElementById('lsGo').onclick = goBy; D.getElementById('lsBy').onkeydown = e => { if (e.key === 'Enter') goBy(); };
        D.getElementById('lsStep').onkeydown = e => { if (e.key === 'Enter') stepNow(); }; D.getElementById('lsStep').onchange = stepNow;
        for (const g of D.querySelectorAll('.lsb')) g.addEventListener('click', () => { const q = pipes[+g.dataset.i]; if (q) lsMove([q], g.dataset.end, +g.dataset.sg * stepNow()); });
        { // a section of pipe: click a pipe to pick it, Shift + click another to pick everything between, click a picked one again to drop it (Esc clears); then raise or lower them together
          const selPipes = () => pipes.filter(q => lsSel.has(q.id)), txt = D.getElementById('lsSelTxt'), btns = ['lsSUp', 'lsSDn', 'lsSGo', 'lsSClr'].map(id => D.getElementById(id));
          const sync = () => { const S2 = selPipes(); for (const el of D.querySelectorAll('.lsPipe')) el.classList.toggle('sel', lsSel.has((pipes[+el.dataset.i] || {}).id));
            txt.textContent = S2.length ? (S2.length === 1 ? pits[pipes.indexOf(S2[0])].name + ' → ' + pits[pipes.indexOf(S2[0]) + 1].name : pits[pipes.indexOf(S2[0])].name + ' → ' + pits[pipes.indexOf(S2[S2.length - 1]) + 1].name + ' (' + S2.length + ' pipes)') : 'Click a pipe in the section (Shift + click to pick a run of them)';
            for (const b of btns) b.disabled = !S2.length; };
          for (const el of D.querySelectorAll('.lsPipe')) el.addEventListener('click', e => { const i = +el.dataset.i, q = pipes[i]; if (!q) return;
            if (e.shiftKey && lsAnchor != null) { const a = Math.min(lsAnchor, i), b = Math.max(lsAnchor, i); lsSel = new Set(pipes.slice(a, b + 1).map(x => x.id)); }
            else if (lsSel.has(q.id) && lsSel.size === 1) { lsSel.clear(); lsAnchor = null; } else { lsSel = new Set([q.id]); lsAnchor = i; } sync(); });
          const moveSel = d => { const S2 = selPipes(); if (!S2.length || !d) return; lsMove(S2, 'both', d);
            const last = S2[S2.length - 1], out = N().pipes.find(x => x.us === last.ds); if (out && out.usIL != null && last.dsIL != null && last.dsIL < out.usIL - 1e-6) setStatus('The lowered pipes now come into ' + (pitById(last.ds) || {}).name + ' ' + ((out.usIL - last.dsIL) * 1000).toFixed(0) + ' mm below the pipe leaving it: lower that pipe too, or raise these back.', 'warn'); };
          D.getElementById('lsSUp').onclick = () => moveSel(stepNow()); D.getElementById('lsSDn').onclick = () => moveSel(-stepNow());
          const goS = () => { const v = num(D.getElementById('lsSBy').value); if (v) moveSel(v); }; D.getElementById('lsSGo').onclick = goS; D.getElementById('lsSBy').onkeydown = e => { if (e.key === 'Enter') goS(); };
          D.getElementById('lsSClr').onclick = () => { lsSel.clear(); lsAnchor = null; sync(); }; D.addEventListener('keydown', e => { if (e.key === 'Escape' && lsSel.size) { lsSel.clear(); lsAnchor = null; sync(); } });
          sync(); }
        { const svgL = D.querySelector('main svg'), tot = pipes.reduce((a2, q) => a2 + (q.len || 0), 0) || 1, chs = [0]; for (const q of pipes) chs.push(chs[chs.length - 1] + (q.len || 0));   // the cursor along the section, and the marker on the plan
          if (svgL) { const NS2 = 'http://www.w3.org/2000/svg', H2 = svgL.viewBox.baseVal.height, cur = D.createElementNS(NS2, 'g'); cur.setAttribute('pointer-events', 'none'); cur.style.display = 'none';
            const ln = D.createElementNS(NS2, 'line'), tx = D.createElementNS(NS2, 'text'); ln.setAttribute('y1', '28'); ln.setAttribute('y2', String(H2 - 6)); ln.setAttribute('stroke', '#e4572e'); ln.setAttribute('stroke-width', '1.2'); ln.setAttribute('stroke-dasharray', '5 3');
            tx.setAttribute('y', '42'); tx.setAttribute('fill', '#e4572e'); tx.setAttribute('font-size', '11'); tx.setAttribute('font-weight', '700'); tx.setAttribute('stroke', '#fff'); tx.setAttribute('stroke-width', '3'); tx.setAttribute('paint-order', 'stroke'); cur.append(ln, tx); svgL.appendChild(cur);
            const lvAt = (P, c) => { for (let i = 1; i < P.length; i++) if (P[i][0] >= c) { const a2 = P[i - 1], b2 = P[i], t = (c - a2[0]) / ((b2[0] - a2[0]) || 1); return a2[1] == null || b2[1] == null ? null : a2[1] + (b2[1] - a2[1]) * t; } return null; };
            const hide = () => { cur.style.display = 'none'; if (window.__planCursor) window.__planCursor(null); };
            svgL.addEventListener('mousemove', e => { const pt = svgL.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const loc = pt.matrixTransform(svgL.getScreenCTM().inverse()), c = (loc.x - 170) / (1110 - 170) * tot; if (c < -tot * 0.03 || c > tot * 1.03) { hide(); return; }
              const cc = Math.max(0, Math.min(tot, c)); let i = 0; while (i < pipes.length - 1 && chs[i + 1] < cc) i++; const q = pipes[i], a2 = pits[i], b2 = pits[i + 1], t = Math.max(0, Math.min(1, (cc - chs[i]) / ((q.len || 0) || 1)));
              const x = 170 + cc / tot * (1110 - 170), il = q.usIL != null && q.dsIL != null ? q.usIL + (q.dsIL - q.usIL) * t : null, gl = lvAt(run.ground, cc), dl = run.design && run.design.length ? lvAt(run.design, cc) : null;
              ln.setAttribute('x1', x.toFixed(1)); ln.setAttribute('x2', x.toFixed(1)); tx.setAttribute('x', (x + (x > 900 ? -6 : 6)).toFixed(1)); tx.setAttribute('text-anchor', x > 900 ? 'end' : 'start');
              tx.textContent = 'CH ' + cc.toFixed(2) + ' m' + (il != null ? ' · IL ' + il.toFixed(3) : '') + (dl != null ? ' · FSL ' + dl.toFixed(2) : gl != null ? ' · NSL ' + gl.toFixed(2) : '') + (il != null && (dl ?? gl) != null ? ' · cover ' + ((dl ?? gl) - il - (q.dia || 375) / 1000).toFixed(2) + ' m' : '');
              cur.style.display = ''; if (window.__planCursor) window.__planCursor([a2.x + (b2.x - a2.x) * t, a2.y + (b2.y - a2.y) * t], [b2.x - a2.x, b2.y - a2.y], 'CH ' + cc.toFixed(1)); });
            svgL.addEventListener('mouseleave', hide); w.addEventListener('pagehide', () => { if (window.__planCursor) window.__planCursor(null); }); w.addEventListener('blur', () => { if (window.__planCursor) window.__planCursor(null); }); } }
        const apply = fn => { window.__undoPush(); fn(); drnCompute(); renderSoon(); longSection(fromId); };
        const onEnter = (el, fn) => { el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); fn(el.value); } }); };
        for (const tr of D.querySelectorAll('tr[data-p]')) { const pt = pitById(tr.dataset.p); if (!pt) continue;
          onEnter(tr.querySelector('.nm'), v => apply(() => { const t = String(v).trim(); if (!t || t === pt.num + '/' + pt.line) delete pt.nameSet; else pt.nameSet = t; }));
          tr.querySelector('.ty').onchange = e => apply(() => { pt.type = e.target.value; const T = SP.pitType(pt.type); if (!T.sizes.includes(pt.size)) pt.size = T.def; });
          tr.querySelector('.sz').onchange = e => apply(() => { const v = e.target.value; if (!v) { delete pt.sizeSet; if (pt.sizeAuto) pt.size = pt.sizeAuto; } else { pt.size = v; pt.sizeSet = true; } });
          onEnter(tr.querySelector('.sl'), v => apply(() => { const n2 = num(v); if (n2 == null) delete pt.slSet; else pt.slSet = +n2.toFixed(3); })); }
        for (const tr of D.querySelectorAll('tr[data-q]')) { const q = pipeById(tr.dataset.q); if (!q) continue;
          tr.querySelector('.dia').onchange = e => apply(() => { q.dia = +e.target.value; });
          tr.querySelector('.mat').onchange = e => apply(() => { q.mat = e.target.value; });
          onEnter(tr.querySelector('.us'), v => { const n2 = num(v); if (n2 == null || q.usIL == null) return; lsMove([q], 'us', +(n2 - q.usIL).toFixed(3)); });
          onEnter(tr.querySelector('.ds'), v => { const n2 = num(v); if (n2 == null || q.dsIL == null) return; lsMove([q], 'ds', +(n2 - q.dsIL).toFixed(3)); });
          onEnter(tr.querySelector('.gr'), v => { const g = num(v); if (g == null || q.usIL == null || !q.len) return; lsMove([q], 'ds', +((q.usIL - g / 100 * q.len) - q.dsIL).toFixed(3)); });
          const au = tr.querySelector('.auto'); if (au) au.onclick = () => apply(() => { delete q.manUS; delete q.manDS; }); }
      }
      window.__drnLong = longSection;
      // ---- catchments for a network drawn first: link the catchments already drawn, or work out one for every inlet pit (no overlaps)
      async function drnApplyCats() {
        const n = N(), inl = n.pits.filter(isInlet); if (!inl.length) { setStatus('There are no inlet pits in the network (kerb inlets, gullies, field inlets) to give catchments to.', 'warn'); return; }
        const nCats = state.shapes.filter(x => x.cat).length;
        const r = await window.__ask('Catchments for the pipe network', inl.length + ' inlet pit' + (inl.length > 1 ? 's' : '') + ' in the network' + (nCats ? ', ' + nCats + ' catchment' + (nCats > 1 ? 's' : '') + ' drawn.' : ', no catchments drawn yet.'), [
          { label: 'Work out a catchment for every inlet pit', value: 'make', primary: !nCats, note: 'From the surfaces in use: each pit takes the ground whose water reaches it first, so they do not overlap. Catchments made this way before are replaced; your own are kept.' },
          { label: 'Link the catchments already drawn', value: 'link', primary: !!nCats, disabled: !nCats, note: 'Each inlet pit takes the catchment that drains to it (choices made by hand are reset to Automatic).' }]);
        if (!r) return;
        if (r.value === 'link') { window.__undoPush(); for (const p of inl) delete p.catSet; drnCompute(); const got = inl.filter(p => p.cat).length; renderSoon(); setStatus(got + ' of ' + inl.length + ' inlet pits now take a catchment' + (got < inl.length ? ' (the rest have no catchment draining to them – right-click a pit to set one)' : '') + '.', got ? 'ok' : 'warn'); return; }
        const out = await window.__catchForPits(inl); if (!out) return; if (out.err) { setStatus('The catchments could not be worked out: ' + out.err, 'err'); return; }
        window.__undoPush(); const ids = new Set(inl.map(p => p.id));
        state.shapes = state.shapes.filter(x => !(x.from && x.from.pitcat && ids.has(x.from.pitcat)));
        if (!$('drainMode').checked && APPN !== 'Sandpit') $('drainMode').checked = true;
        const used = new Set(state.shapes.filter(x => x.cat).map(x => x.name)); let made = 0, area = 0;
        for (const rr of out.res) { const p = inl[rr.i]; let nm = String(p.name || pitName(p)).toUpperCase(), k = 2; while (used.has(nm)) nm = String(p.name).toUpperCase() + '-' + k++; used.add(nm);
          const sh = { id: state.shapeSeq++, type: 'polygon', pts: rr.parts[0].ring, col: 'red', w: 0.5, cat: true, name: nm, area: true, from: { catpt: rr.pour.map(v => +v.toFixed(2)), pitcat: p.id } }; if (APPN === 'Groundwork') sh.ml = catLayer();
          state.shapes.push(sh); p.catSet = sh.id; made++; area += rr.area; }
        for (const p of inl) if (!out.res.some(rr => inl[rr.i] === p)) p.catSet = 'none';
        renderSoon('Drawing the catchments…');
        setStatus(made + ' catchment' + (made !== 1 ? 's' : '') + ' worked out for ' + inl.length + ' inlet pit' + (inl.length > 1 ? 's' : '') + ' (' + Math.round(area).toLocaleString('en-AU') + ' m² in all), each named after its pit, from ' + out.desc + '.' + (made < inl.length ? ' ' + (inl.length - made) + ' pit' + (inl.length - made > 1 ? 's take' : ' takes') + ' no ground (on a ridge, or everything round it reaches another pit first).' : '') + (out.res.some(rr => rr.edge) ? ' Some run to the edge of the contour data, so they may be bigger.' : '') + ' Approximate: from contours.', 'ok');
      }
      window.__drnApplyCats = drnApplyCats;
      if ($('dDrnCat')) $('dDrnCat').onclick = () => drnApplyCats();
      // ---- Rational Method (QUDM): IFD table, flows down the network, pipe sizing and the calculation spreadsheet
      const ratOpt = () => { const ifd = state.ifd || null; return { aep: +(($('dnAep') || {}).value || 39.35), tc0: numN('dnTc'), land: ($('dnLand') || {}).value || 'grassM', fb: num('dnFb', 150) / 1000, tw: numN('dnTw'), blk: num('dnBlk', 50) / 100, pond: num('dnPond', 0.15), c10p: $('dnC10p') && $('dnC10p').value !== '' && isFinite(+$('dnC10p').value) ? Math.max(0, Math.min(1, +$('dnC10p').value)) : null, uplift: num('dnUplift', 0), fric: ($('dnFric') || {}).value === 'cw' ? 'cw' : 'man', n: Object.fromEntries(SP.PIPE_MAT.map(mt => [mt, num('dnN_' + mt, SP.PIPE_N[mt])])), ifd, i110: ifd ? SP.ifdI(ifd, 60, 10) : null, dmin: +(($('dnDmin') || {}).value || 375) }; };
      window.__ratOpt = ratOpt;
      const ringArea = R => Math.abs(R.reduce((s2, p, i) => s2 + p[0] * R[(i + 1) % R.length][1] - R[(i + 1) % R.length][0] * p[1], 0) / 2);
      // QUDM Table 4.6.2 standard inlet time: 5 min for road surfaces and paved areas, otherwise by the slope of the land at the top of the catchment (to its pit)
      const tcStd = (s, fi) => { if (fi >= 0.9) return 5; const m = state.model, SL = window.__surfOpts && window.__surfOpts(), pit = N().pits.find(p => String(p.cat) === String(s.id)); if (!m || !pit) return null;
        let zt = null, far = 0; for (const q of s.pts) { const z = SP.surfLevel(m, SL || [], q[0], q[1]); const d = Math.hypot(q[0] - pit.x, q[1] - pit.y); if (d > far) far = d; if (z != null && (zt == null || z > zt.z)) zt = { z, d }; }
        const z0 = pit.sl != null ? pit.sl : SP.surfLevel(m, SL || [], pit.x, pit.y); if (!zt || z0 == null || !(zt.d > 1)) return null; const sl = Math.max(0, (zt.z - z0) / zt.d) * 100;
        return sl > 15 ? 5 : sl > 10 ? 8 : sl > 6 ? 10 : sl > 3 ? 13 : 15; };
      const catsMap = () => { const figs = new Map(((state.model && state.model._cats) || []).map(c => [String(c.id), c])), mp = new Map();
        for (const s of state.shapes) if (s.cat && s.pts && s.pts.length >= 3) { const f = figs.get(String(s.id)), fi = s.fi != null && s.fi !== '' && isFinite(+s.fi) ? +s.fi : f ? f.fi : null; mp.set(String(s.id), { name: s.name || 'Catchment', area: f ? f.area : ringArea(s.pts), fi: fi != null ? fi : 0, fiKnown: fi != null, tc: +s.tc > 0 ? +s.tc : null, tcAuto: tcStd(s, fi != null ? fi : 0) }); }
        return mp; };
      const ratRun = () => { drnCompute(); return SP.ratNet(N(), catsMap(), ratOpt()); };
      const hglRun = R => { const o = ratOpt(), ku = {}; for (const p of N().pits) if (p.kuSet != null && isFinite(+p.kuSet)) ku[p.id] = +p.kuSet; return SP.hglNet(N(), R, { tw: o.tw, fb: o.fb, ku }); };
      window.__hglRun = hglRun;
      window.__ratRun = ratRun;
      const whenDrawn = () => new Promise(r => { const t0 = Date.now(), k = () => ((!state.busy && Date.now() - t0 > 300) || Date.now() - t0 > 10000) ? r() : setTimeout(k, 100); setTimeout(k, 150); });
      const ensureCats = async () => { if (!$('drainMode').checked && APPN !== 'Sandpit') { $('drainMode').checked = true; $('drainMode').dispatchEvent(new Event('change', { bubbles: true })); renderSoon(); } await whenDrawn(); };
      // the IFD table
      const AEP_STD = [63.2, 39.35, 18.13, 10, 5, 2, 1];
      function ifdUi() {
        const box = $('ifdInfo'), sel = $('dnAep'); if (!box || !sel) return; const f = state.ifd, o = ratOpt(), cur = +sel.value || +(($('dnDevCat') || {}).value) || 39.35; if ($('dnNBox')) $('dnNBox').hidden = o.fric === 'cw';
        const list = [...new Set(AEP_STD.concat(f ? f.aeps.filter(a => !AEP_STD.some(b => Math.abs(a - b) < 0.05)) : []))].sort((a, b) => b - a); sel.innerHTML = ''; for (const a of list) { const op = document.createElement('option'); op.value = String(a); op.textContent = SP.aepLabel(a); sel.appendChild(op); }
        const best = list.reduce((b, a) => Math.abs(Math.log(a / cur)) < Math.abs(Math.log(b / cur)) ? a : b, list[0]); sel.value = String(best);
        if (!f) { box.textContent = 'No IFD table loaded yet: press Get this site\'s IFD to fetch it from the ARR Data Hub, or paste or load one from the Data Hub or the BoM (durations down the side, AEPs across the top).'; return; }
        const i110 = SP.ifdI(f, 60, 10), c10p = o.c10p != null ? o.c10p : SP.c10Zero(i110, o.land);
        box.textContent = f.src + (f.label ? ' – ' + f.label : '') + (f.lat != null ? ' (' + f.lat.toFixed(4) + ', ' + f.lon.toFixed(4) + ')' : '') + (f.hub ? ': ' + f.hub.about + (f.hub.datasets ? ', ' + f.hub.datasets : '') : '') + ': ' + f.aeps.length + ' AEPs × ' + f.durs.length + ' durations, read as ' + (f.kind === 'depth' ? 'depths (mm) and turned into intensities' : 'intensities (mm/h)') + '. ¹I₁₀ (1 hour, 10% AEP) = ' + (i110 != null ? i110.toFixed(1) + ' mm/h' : '–') + ', so C10 at fi = 0 is ' + c10p.toFixed(2) + (o.c10p != null ? ' (typed in)' : ' (QUDM Table 4.5.4)') + ' and C10 at fi = 1 is 0.90 (Table 4.5.3).';
      }
      window.__ifdUi = ifdUi;
      // the BoM 2016 IFD depths at the Brisbane CBD (-27.4698, 153.0251), kept in the page for a quick pipe size check when the site's own table has not been loaded
      const BNE_IFD = `Copyright Commonwealth of Australia 2016 Bureau of Meteorology (ABN 92 637 533 532)

IFD Design Rainfall Depth (mm)
Issued:,02 December 2026
Location Label:,
Requested coordinate:,Latitude,-27.4698,Longitude,153.0251
Nearest grid cell:,Latitude,27.4625 (S),Longitude,153.0375 (E)

,,Annual Exceedance Probability (AEP)
Duration,Duration in min,63.2%,50%,20%,10%,5%,2%,1%
1 min,1,2.63,2.98,4.06,4.78,5.49,6.41,7.10
2 min,2,4.37,4.95,6.80,8.08,9.33,11.0,12.3
3 min,3,6.16,6.97,9.55,11.3,13.1,15.4,17.1
4 min,4,7.83,8.87,12.1,14.3,16.5,19.4,21.5
5 min,5,9.38,10.6,14.5,17.1,19.6,23.0,25.5
10 min,10,15.4,17.5,23.7,27.9,32.0,37.2,41.2
15 min,15,19.6,22.2,30.2,35.5,40.7,47.3,52.4
20 min,20,22.8,25.8,35.1,41.3,47.3,55.1,61.0
25 min,25,25.3,28.6,38.9,45.9,52.6,61.4,68.1
30 min,30,27.3,30.9,42.1,49.7,57.0,66.6,74.0
45 min,45,31.8,36.0,49.3,58.2,67.0,78.7,87.6
1 hour,60,35.0,39.7,54.4,64.4,74.4,87.6,97.8
1.5 hour,90,39.7,45.0,61.8,73.5,85.1,101,113
2 hour,120,43.2,49.0,67.4,80.4,93.3,111,125
3 hour,180,48.6,55.1,76.2,91.1,106,127,143
4.5 hour,270,54.9,62.3,86.5,104,121,146,165
6 hour,360,60.1,68.3,95.1,114,134,161,183
9 hour,540,68.7,78.2,110,132,156,188,215
12 hour,720,75.7,86.5,122,148,174,212,242
18 hour,1080,87.3,100,143,174,206,251,288
24 hour,1440,96.5,111,160,196,233,285,328
30 hour,1800,104,121,175,215,256,314,362
36 hour,2160,111,128,188,231,276,340,392
48 hour,2880,121,141,208,258,309,382,442
72 hour,4320,136,159,237,295,355,442,514
96 hour,5760,145,170,255,318,384,479,558
120 hour,7200,151,177,265,331,400,499,582
144 hour,8640,156,182,271,337,407,508,594
168 hour,10080,158,184,273,339,409,508,595`;
      function ifdBrisbane() {
        const f = SP.ifdParse(BNE_IFD); if (f.err) { setStatus('The Brisbane CBD IFD table could not be read.', 'err'); return false; }
        if (f.kind !== 'depth') { f.I = f.I.map((row, i) => row.map(v => v == null ? null : +(v / (f.durs[i] / 60)).toFixed(3))); f.kind = 'depth'; }
        f.label = 'Brisbane CBD (-27.4698, 153.0251) – quick check only'; f.quick = true; state.ifd = f; ifdUi(); if (window.__noteSel) window.__noteSel(); return true;
      }
      // the IFD tables of a Data Hub answer: which one to use, then it becomes the site's IFD table (depths, so no depth-or-intensity question)
      async function ifdHubTake(T, name, ll) {
        let t = T[0];
        if (T.length > 1) { const la = T[0].lat != null ? T[0].lat : ll ? ll[0] : null, lo = T[0].lon != null ? T[0].lon : ll ? ll[1] : null;
          const r = await window.__ask('Which IFD table?', 'The ARR Data Hub has ' + T.length + ' IFD depth tables' + (la != null ? ' for ' + (+la).toFixed(4) + ', ' + (+lo).toFixed(4) : '') + (name ? ' (' + name + ')' : '') + '. The first is its default for the place. They differ, so check which one the council or the job asks for.',
            T.map((x, i) => ({ label: x.name, value: x.name, primary: i === 0, note: SP.arrIfdNote(x) }))); if (!r) return false; t = T.find(x => x.name === r.value) || T[0]; }
        const f = SP.arrIfdTable(t, ll ? ll[0] : null, ll ? ll[1] : null), up = num('dnUplift', 0); if (f.hub) { f.hub.others = T.map(x => ({ name: x.name, d: [[60, 10], [60, 1], [1440, 10], [1440, 1]].map(q => SP.arrIfdAt(x, q[0], q[1])) })); if (f.lat != null && f.lon != null) f.hub.url = SP.arrIfdUrl(f.lat, f.lon); if (name) f.hub.file = name; }   // for the IFD report
        state.ifd = f; ifdUi(); if (window.__noteSel) window.__noteSel();
        setStatus('IFD table loaded from the ARR Data Hub: ' + t.name + ', ' + f.aeps.length + ' AEPs × ' + f.durs.length + ' durations (5 min to ' + (f.durs[f.durs.length - 1] / 60) + ' hours). ¹I₁₀ = ' + (SP.ifdI(f, 60, 10) || 0).toFixed(1) + ' mm/h.' + (up > 0 && /2030/.test(t.name) ? ' This table is already scaled to 2030: check the ' + up + '% rainfall uplift is meant on top of that.' : window.__GW_APP === 'sandpit' ? ' Pipes can now be sized (Drainage → Size pipes).' : ' Flows at a point can now be worked out (Steps → Drainage).'), up > 0 && /2030/.test(t.name) ? 'warn' : 'ok'); return true;
      }
      async function ifdTake(text, name) {
        { const T = SP.arrIfdTables(text); if (T.length) return ifdHubTake(T, name, null); }
        let t = text; try { const j = JSON.parse(text); if (j && typeof j === 'object') t = JSON.stringify(j, null, 1).replace(/[{}\[\]"]/g, ' '); } catch (_) { /* text, not JSON */ }
        const f = SP.ifdParse(t); if (f.err) { setStatus('That IFD table could not be read: ' + f.err + ' Copy the whole table from the ARR Data Hub or the BoM IFD page, including the row of AEPs.', 'err'); return false; }
        const r = await window.__ask('IFD table', f.src + ': ' + f.aeps.length + ' AEPs (' + f.aeps.map(a => +a.toFixed(2) + '%').join(', ') + ') and ' + f.durs.length + ' durations, from ' + f.durs[0] + ' min to ' + (f.durs[f.durs.length - 1] >= 120 ? (f.durs[f.durs.length - 1] / 60) + ' hours' : f.durs[f.durs.length - 1] + ' min') + '. Are the values rainfall depths or intensities?', [
          { label: 'Depths (mm)', value: 'depth', primary: f.kind === 'depth', note: 'As the BoM and the ARR Data Hub give them by default: turned into intensities (depth ÷ duration).' },
          { label: 'Intensities (mm/h)', value: 'int', primary: f.kind === 'int' }]);
        if (!r) return false;
        if (r.value !== f.kind) { f.I = f.I.map((row, i) => row.map(v => v == null ? null : +(r.value === 'depth' ? v / (f.durs[i] / 60) : v * (f.durs[i] / 60)).toFixed(3))); f.kind = r.value; }
        if (name) f.label = name; state.ifd = f; ifdUi(); if (window.__noteSel) window.__noteSel();
        setStatus('IFD table loaded: ' + f.aeps.length + ' AEPs × ' + f.durs.length + ' durations. ¹I₁₀ = ' + (SP.ifdI(f, 60, 10) || 0).toFixed(1) + ' mm/h. Pipes can now be sized (Drainage → Size pipes).', 'ok'); return true;
      }
      function ifdPasteDlg() {
        return new Promise(res => {
          const d = $('ifdDlg'), ta = $('ifdTxt'); ta.value = ''; d.hidden = false; setTimeout(() => ta.focus(), 0);
          const done = v => { d.hidden = true; document.removeEventListener('keydown', key, true); res(v); };
          const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); } };
          $('ifdOk').onclick = () => done(ta.value); $('ifdCancel').onclick = () => done(null); document.addEventListener('keydown', key, true);
        });
      }
      window.__ifdPaste = async () => { const t = await ifdPasteDlg(); if (t && t.trim()) return ifdTake(t); return false; };
      window.__ifdTake = ifdTake;
      // this site's IFD tables straight from the ARR Data Hub (a plain GET to its documented API): the point is the middle of the catchments or of the site; with no site drawn, one typed in
      const llOk = ll => ll && ll[0] <= -9 && ll[0] >= -44.5 && ll[1] >= 110 && ll[1] <= 155, ifdWhere = window.__GW_APP === 'sandpit' ? 'Settings → Rational method' : 'Steps → Drainage → Set the rainfall (IFD)…', ifdApp = window.__GW_APP === 'sandpit' ? 'Sandpit' : 'Groundwork';
      const ARR_RELAY = 'https://arr-ifd.jamesblyth85.workers.dev/';   // the Data Hub relay (a Cloudflare Worker that adds the permission a web page needs to read the Data Hub's answer); '' = none, ask the Data Hub directly
      const askLL = () => new Promise(res => { let got = false; window.__askText('IFD for a location', [['Latitude (decimal degrees, south is negative, e.g. -27.4698)', ''], ['Longitude (decimal degrees, e.g. 153.0251)', '']], v => { got = true; res([parseFloat(v[0]), parseFloat(v[1])]); });
        const k = setInterval(() => { if ($('tbDlg').hidden) { clearInterval(k); setTimeout(() => { if (!got) res(null); }, 0); } }, 150); });
      async function ifdGet() {
        let ll = siteLL(), typed = false; if (!ll) { ll = await askLL(); typed = true; if (!ll) return false; }
        if (!llOk(ll)) { setStatus(typed ? 'That is not a place in Australia: the latitude runs from -9 to -44 (south is negative) and the longitude from 110 to 155, in decimal degrees.' : 'The site is outside the area the ARR Data Hub covers.', 'warn'); return false; }
        const url = SP.arrIfdUrl(ll[0], ll[1]), at = ll[0].toFixed(5) + ', ' + ll[1].toFixed(5); let txt = null; try { txt = sessionStorage.getItem('gw.arrifd:' + url); } catch (_) { /* no storage here */ }
        if (!txt) {
          setStatus('Asking the ARR Data Hub for the IFD tables at ' + at + '…', '');
          try { txt = await SP.arrIfdFetch(ll[0], ll[1], ARR_RELAY); }
          catch (e) { const why = navigator.onLine === false ? 'there is no internet connection' : e.message;
            setStatus('The ARR Data Hub could not be reached from this page (' + why + ').', 'warn');
            const r = await window.__ask('The ARR Data Hub could not be reached', ifdApp + ' asked the ARR Data Hub for the IFD tables at ' + at + ', but ' + why + '.\n\nThe same results open in a new tab. There, save the page as a text file (Ctrl + S) and press “Load IFD file…” here, or select everything (Ctrl + A), copy it (Ctrl + C) and press “Paste IFD table…”. Every IFD table in it is read and you choose which to use.',
              [{ label: 'Open the IFD results in a new tab', value: 'open', primary: true, note: 'data.arr-software.org, at ' + at }, { label: 'Load IFD file…', value: 'load', note: 'I have saved the results already' }, { label: 'Paste IFD table…', value: 'paste', note: 'I have copied the results already' }]);
            if (!r) return false; if (r.value === 'load') { $('ifdFile').click(); return false; } if (r.value === 'paste') return !!(await window.__ifdPaste());
            window.open(url, '_blank', 'noopener'); setStatus('The ARR Data Hub results for ' + at + ' opened in a new tab. Save that page as a text file and press Load IFD file…, or copy all of it and press Paste IFD table… (' + ifdWhere + ').', 'ok'); return false; }
        }
        const T = SP.arrIfdTables(txt); if (!T.length) { setStatus('The ARR Data Hub answered, but there was no IFD table in what it sent for ' + at + '. Check the place is on land in Australia.', 'warn'); return false; }
        try { sessionStorage.setItem('gw.arrifd:' + url, txt); } catch (_) { /* no storage here */ }
        return ifdHubTake(T, '', ll);
      }
      window.__ifdGet = ifdGet;
      window.__ensureIfd = async force => {   // a rainfall (IFD) table for the Rational Method: this site's, or the Brisbane CBD one for a quick check (force: choose again)
        if (state.ifd && !force) return true;
        const r = await window.__ask('Design rainfall (IFD)', 'The Rational Method needs the design rainfall intensities (IFD) for this site. Get this site\'s tables from the ARR Data Hub, load one yourself, or use the Brisbane CBD table for a quick check.', [
          { label: 'Get this site\'s IFD from the ARR Data Hub', value: 'get', primary: true, note: 'Fetched for the middle of the catchments or the site: you choose which table to use' }, { label: 'Paste IFD table…', value: 'paste', note: 'Copied from the ARR Data Hub or the BoM' }, { label: 'Load IFD file…', value: 'load', note: 'A .txt or .csv from the Data Hub or the BoM' },
          { label: 'Open the ARR Data Hub at this site', value: 'hub', note: 'Shows what to copy there' }, { label: 'Use the Brisbane CBD table', value: 'bne', note: 'A quick check only: not this site\'s own rainfall' }]);
        if (!r) return false; if (r.value === 'bne') { const ok = ifdBrisbane(); if (ok) setStatus('Using the Brisbane CBD IFD table (a quick check only).', 'warn'); return ok; }
        if (r.value === 'get') return !!(await ifdGet()); if (r.value === 'paste') return !!(await window.__ifdPaste()); if (r.value === 'load') { $('ifdFile').click(); return false; } if (r.value === 'hub') { window.__ifdHubGuide(); return false; } return false; };
      // the point for the ARR Data Hub and the BoM: the middle of the catchments (the Data Hub asks for the catchment centroid), otherwise of the site, otherwise the address
      const siteLL = () => { const m = state.model; if (!m) return null; const zone = ((m.subject && m.subject.wkid) || 7856) - 7800;
        const cats = state.shapes.filter(x => x.cat && x.pts && x.pts.length >= 3); let pts = cats.flatMap(x => x.pts); if (!pts.length) pts = ((m.subject && m.subject.rings) || []).flat();
        if (pts.length && zone >= 49 && zone <= 56) { let x0 = 1e300, y0 = 1e300, x1 = -1e300, y1 = -1e300; for (const q of pts) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); } if (isFinite(x0) && x1 > 1e5 && y1 > 1e6) return SP.tmInv((x0 + x1) / 2, (y0 + y1) / 2, zone); }
        const r = m.rec; return r && isFinite(+r.lat) && isFinite(+r.lon) ? [+r.lat, +r.lon] : null; };
      window.__siteLL = siteLL;
      // ---- the IFD report: the design rainfall set out and summarised – where it is for (a map of Australia and the aerial round the site), the table in use and how it
      // compares with the others the Data Hub gave, a chart, and the intensities the drainage works with. It opens in a new tab to print, or saves as a web page
      // Australia's coast (mainland, Tasmania and the larger islands): Natural Earth 1:50 000 000 (public domain), simplified; lon,lat pairs, one ring to each |
      const AUS_COAST = '143.18,-11.96 143.11,-12.30 143.40,-12.64 143.59,-13.44 143.55,-13.74 143.75,-14.35 143.96,-14.46 144.47,-14.23 144.65,-14.49 145.29,-14.94 145.27,-15.48 145.46,-16.06 145.43,-16.41 145.76,-16.88 145.91,-16.91 145.90,-17.07 146.13,-17.64 146.03,-18.27 146.33,-18.55 146.30,-18.84 146.38,-18.98 146.69,-19.19 147.00,-19.26 147.14,-19.39 147.42,-19.38 147.74,-19.77 148.60,-20.15 148.76,-20.29 148.88,-20.48 148.73,-20.47 148.68,-20.58 149.21,-21.12 149.33,-21.48 149.45,-21.58 149.59,-22.26 149.71,-22.44 149.82,-22.39 149.98,-22.55 149.94,-22.31 149.98,-22.18 150.08,-22.16 150.23,-22.37 150.54,-22.56 150.57,-22.38 150.67,-22.42 150.76,-22.58 150.84,-23.46 151.15,-23.78 151.83,-24.12 152.13,-24.60 152.46,-24.80 152.65,-25.20 152.91,-25.43 152.92,-25.69 153.17,-25.96 153.08,-26.30 153.16,-26.98 153.12,-27.19 153.58,-28.24 153.62,-28.67 153.60,-28.86 153.35,-29.29 153.27,-29.89 153.03,-30.56 152.95,-31.43 152.79,-31.79 152.56,-32.05 152.47,-32.44 152.14,-32.68 152.16,-32.76 151.81,-32.90 151.43,-33.52 151.29,-33.58 151.28,-33.93 151.12,-34.01 151.23,-34.03 150.96,-34.30 150.87,-34.50 150.80,-35.01 150.70,-35.04 150.69,-35.18 150.57,-35.21 150.20,-35.83 149.96,-36.85 149.93,-37.53 149.48,-37.77 148.26,-37.83 147.88,-37.93 146.86,-38.66 146.22,-38.73 146.34,-38.89 146.47,-38.84 146.48,-39.06 146.40,-39.15 146.16,-38.87 145.94,-38.90 145.79,-38.67 145.40,-38.54 145.54,-38.39 145.48,-38.24 145.29,-38.24 145.19,-38.38 144.96,-38.50 144.72,-38.34 144.91,-38.34 145.12,-38.09 144.89,-37.90 144.40,-38.14 144.67,-38.21 143.54,-38.82 142.46,-38.39 142.19,-38.40 141.72,-38.27 141.59,-38.39 141.43,-38.36 141.01,-38.08 140.63,-38.03 140.39,-37.90 139.78,-37.25 139.74,-37.06 139.86,-36.66 139.73,-36.37 139.55,-36.10 138.97,-35.58 139.18,-35.52 139.29,-35.61 139.28,-35.38 139.19,-35.35 138.52,-35.64 138.19,-35.61 138.40,-35.33 138.51,-35.02 138.49,-34.76 138.09,-34.17 137.69,-35.14 136.88,-35.24 137.02,-34.92 137.39,-34.91 137.49,-34.60 137.49,-34.16 137.65,-33.86 137.93,-33.58 137.85,-33.20 137.99,-33.09 137.78,-32.58 137.79,-32.82 137.44,-33.19 137.24,-33.63 136.43,-34.03 135.89,-34.66 135.97,-34.98 135.79,-34.86 135.65,-34.94 135.32,-34.64 135.12,-34.59 135.22,-34.49 135.45,-34.58 135.22,-33.96 134.89,-33.63 134.72,-33.26 134.30,-33.17 134.10,-32.75 134.23,-32.73 134.23,-32.55 133.66,-32.21 133.21,-32.18 132.76,-31.96 132.21,-32.01 131.72,-31.70 131.14,-31.50 130.78,-31.60 130.13,-31.58 128.95,-31.70 128.07,-32.07 127.32,-32.26 125.92,-32.30 124.76,-32.88 124.24,-33.01 123.87,-33.60 123.51,-33.92 123.21,-33.99 123.07,-33.90 122.78,-33.89 122.15,-33.99 122.06,-33.87 121.41,-33.83 119.85,-33.97 119.63,-34.10 119.45,-34.37 118.90,-34.48 118.14,-34.99 117.86,-35.05 117.58,-35.10 116.52,-34.99 115.99,-34.80 115.57,-34.43 115.01,-34.26 114.99,-33.51 115.18,-33.64 115.36,-33.64 115.52,-33.53 115.68,-33.19 115.62,-32.67 115.72,-32.40 115.70,-31.70 115.08,-30.56 114.97,-30.04 114.96,-29.43 114.86,-29.14 114.63,-28.87 114.54,-28.54 114.17,-28.08 114.03,-27.35 113.18,-26.18 113.32,-26.24 113.36,-26.08 113.58,-26.56 113.73,-26.59 113.83,-26.50 113.85,-26.33 113.59,-26.10 113.40,-25.71 113.45,-25.60 113.71,-25.83 113.72,-26.13 113.77,-26.16 113.85,-26.02 113.99,-26.32 114.09,-26.39 114.22,-26.29 114.21,-25.85 113.42,-24.44 113.49,-23.87 113.76,-23.42 113.80,-22.91 113.68,-22.64 114.02,-21.88 114.12,-21.83 114.14,-21.91 114.14,-22.48 114.38,-22.34 114.71,-21.82 115.45,-21.49 116.01,-21.03 116.71,-20.65 117.14,-20.64 117.41,-20.72 118.20,-20.37 118.75,-20.26 119.11,-19.99 119.58,-20.04 120.43,-19.84 121.00,-19.60 121.34,-19.32 121.83,-18.48 122.35,-18.11 122.36,-18.04 122.24,-17.97 122.14,-17.43 122.33,-17.06 122.72,-16.79 122.97,-16.44 123.14,-16.86 123.56,-17.52 123.59,-17.03 123.83,-17.12 123.88,-16.92 123.49,-16.49 123.63,-16.42 123.61,-16.22 123.73,-16.19 123.86,-16.38 124.04,-16.27 124.30,-16.39 124.77,-16.40 124.40,-16.30 124.42,-16.13 124.58,-16.11 124.65,-15.87 124.61,-15.82 124.51,-15.97 124.38,-15.76 124.44,-15.49 124.56,-15.50 124.69,-15.27 125.06,-15.44 125.07,-15.31 124.91,-15.31 124.84,-15.16 125.04,-15.00 125.36,-15.12 125.38,-15.02 125.24,-14.94 125.18,-14.72 125.28,-14.58 125.58,-14.48 125.63,-14.26 125.70,-14.29 125.66,-14.53 125.74,-14.44 125.82,-14.47 125.89,-14.62 126.02,-14.50 126.11,-14.11 126.05,-13.98 126.18,-14.00 126.26,-14.16 126.40,-14.02 126.57,-14.16 126.78,-13.96 126.78,-13.79 126.90,-13.74 127.46,-14.03 128.18,-14.71 128.07,-15.33 128.16,-15.23 128.25,-15.30 128.17,-15.10 128.22,-14.99 128.58,-14.77 129.06,-14.88 129.21,-15.16 129.27,-14.87 129.46,-14.93 129.64,-15.14 129.64,-14.85 129.85,-14.83 129.60,-14.65 129.70,-14.56 129.38,-14.39 129.46,-14.21 129.71,-13.98 129.84,-13.57 130.14,-13.45 130.26,-13.30 130.14,-13.15 130.17,-12.96 130.32,-12.88 130.40,-12.69 130.62,-12.65 130.62,-12.43 130.74,-12.43 130.87,-12.56 130.87,-12.37 131.03,-12.34 131.02,-12.21 131.22,-12.18 131.29,-12.07 131.44,-12.28 132.07,-12.28 132.25,-12.19 132.41,-12.30 132.51,-12.13 132.71,-12.12 132.63,-12.04 132.67,-11.65 132.48,-11.49 132.07,-11.47 131.82,-11.30 131.96,-11.18 132.16,-11.31 132.26,-11.20 132.34,-11.22 132.68,-11.51 132.96,-11.41 133.19,-11.71 133.91,-11.83 134.42,-12.05 134.73,-11.98 135.03,-12.19 135.22,-12.22 135.92,-11.83 135.84,-11.90 135.89,-11.99 135.71,-12.21 135.94,-12.15 136.08,-12.42 136.26,-12.43 136.33,-12.31 136.27,-12.13 136.44,-11.95 136.54,-11.96 136.61,-12.13 136.90,-12.24 136.95,-12.35 136.54,-12.79 136.59,-13.00 136.46,-13.23 136.30,-13.14 135.93,-13.30 135.95,-13.93 135.89,-14.15 135.41,-14.76 135.45,-14.92 136.21,-15.40 136.29,-15.57 136.58,-15.71 136.71,-15.69 136.70,-15.84 136.79,-15.89 137.00,-15.88 137.70,-16.23 138.25,-16.72 139.01,-16.90 139.25,-17.33 140.04,-17.70 140.51,-17.63 140.83,-17.41 140.96,-17.01 141.22,-16.65 141.41,-16.07 141.45,-15.61 141.63,-15.06 141.52,-14.47 141.59,-14.15 141.47,-13.80 141.65,-13.26 141.61,-12.94 141.78,-12.78 141.92,-12.80 141.88,-12.61 141.68,-12.49 141.69,-12.35 141.87,-11.98 141.96,-12.05 142.17,-10.95 142.33,-10.88 142.46,-10.71 142.61,-10.75 142.55,-10.87 142.72,-11.01 142.84,-11.31 142.87,-11.82|145.04,-40.79 145.28,-40.77 146.32,-41.16 146.72,-41.08 146.85,-41.17 146.86,-41.06 146.99,-40.99 147.46,-41.00 147.62,-40.84 147.87,-40.87 147.97,-40.78 148.22,-40.85 148.29,-40.95 148.34,-42.22 148.29,-42.26 148.18,-42.06 148.22,-41.97 148.02,-42.26 147.91,-42.66 147.98,-43.16 147.79,-43.22 147.65,-43.02 147.77,-43.00 147.80,-42.93 147.57,-42.85 147.54,-43.00 147.45,-43.03 147.30,-42.79 147.34,-42.96 147.24,-43.22 147.17,-43.26 147.00,-43.16 147.08,-43.28 146.87,-43.61 146.55,-43.51 146.04,-43.55 145.99,-43.38 146.21,-43.32 145.87,-43.29 145.49,-42.93 145.27,-42.54 145.20,-42.23 145.47,-42.49 145.52,-42.35 145.33,-42.15 145.23,-42.20 145.24,-42.02 144.77,-41.39 144.65,-40.98 144.72,-40.67|130.62,-11.38 131.02,-11.33 131.27,-11.19 131.54,-11.44 131.46,-11.59 130.95,-11.93 130.51,-11.62 130.37,-11.22 130.43,-11.18|137.60,-35.74 137.93,-35.73 138.12,-35.85 137.67,-35.90 137.59,-36.03 137.45,-36.08 137.21,-35.98 136.76,-36.03 136.54,-35.89 136.64,-35.75 137.33,-35.59 137.58,-35.62|136.71,-13.80 136.89,-13.79 136.75,-14.07 136.79,-14.16 136.95,-14.18 136.89,-14.29 136.34,-14.21 136.43,-14.13 136.43,-13.86 136.66,-13.68';
      const rEsc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      const rN = (v, d) => (+v).toLocaleString('en-AU', { minimumFractionDigits: d, maximumFractionDigits: d });
      const rAep = a => SP.aepLabel(a).split(' AEP')[0], rDur = d => d < 60 ? d + ' min' : d === 60 ? '1 hour' : +(d / 60).toFixed(2) + ' hours';
      const rI = v => v == null || !isFinite(v) ? '' : v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : v.toFixed(0);
      const RPT_FONT = 'Helvetica,Arial,sans-serif';
      const RPT_CSS = '@page{size:A4;margin:14mm 13mm 15mm}*{box-sizing:border-box}html{background:#fff}body{margin:0 auto;max-width:186mm;padding:8mm 0 12mm;color:#111;font:9.6pt/1.42 ' + RPT_FONT + '}'
        + '.brand{font-weight:800;letter-spacing:.06em;font-size:15pt}.brand span{color:#a4532c}h1{font-size:17pt;margin:3pt 0 1pt}.lead{font-size:11pt;margin:0 0 6pt;color:#333}'
        + 'h2{font-size:12pt;border-bottom:1.2pt solid #111;padding-bottom:2pt;margin:15pt 0 6pt;break-after:avoid}h3{font-size:10pt;margin:10pt 0 3pt;break-after:avoid}p{margin:3pt 0 6pt}'
        + 'table{border-collapse:collapse;width:100%;margin:3pt 0 8pt}th,td{border:.6pt solid #9a9a9a;padding:2.4pt 4pt;text-align:left;vertical-align:top}th{background:#eee;font-weight:700}td.n,th.n{text-align:right}tr{break-inside:avoid}'
        + 'table.kv td:first-child{width:29%;background:#f5f5f5;font-weight:600}table.wide{font-size:6.9pt}table.wide th,table.wide td{padding:1.4pt 2pt}table.wide th{white-space:nowrap}a{color:#111}td a{overflow-wrap:anywhere}.url{font-size:7pt;color:#555;word-break:break-all}'
        + '.fig{display:flex;gap:10pt;align-items:flex-start;margin:6pt 0 10pt;break-inside:avoid}.fig figure{margin:0;flex:1 1 0}figcaption,.cap{font-size:8pt;color:#333;margin-top:2pt}svg.ch{width:100%;height:auto;display:block}'
        + '.keep{break-inside:avoid}.warn{border:1pt solid #a4532c;background:#faf6f3;padding:4pt 8pt;margin:4pt 0 8pt}.small{font-size:8.4pt}.foot{display:flex;justify-content:space-between;gap:10pt;border-top:.6pt solid #999;margin-top:14pt;padding-top:4pt;font-size:8pt;color:#555}'
        + '.tb{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:#fff;border-bottom:1px solid #ddd;padding:8px 0;margin:-8mm 0 8px;font-size:10pt}.tb span{color:#555;margin-right:auto}'
        + '.tb button{font:inherit;padding:5px 12px;border:1px solid #c9c9cc;background:#fff;border-radius:7px;cursor:pointer}.tb button:hover{border-color:#a4532c;color:#a4532c}'
        + '@media screen and (max-width:700px){body{padding:4mm 3mm}.fig{flex-direction:column}table.wide{display:block;overflow-x:auto}}@media print{.tb{display:none}body{padding:0;max-width:none}}';
      // where the IFD table is for: the point the Data Hub was asked about, the point in a loaded file, Brisbane CBD for the kept table; else the site's middle
      function rptPlace() {
        const f = state.ifd, s = siteLL();
        if (f && f.quick) return { lat: -27.4698, lon: 153.0251, from: 'Brisbane CBD: the table kept in ' + ifdApp + ' for a quick check, not this site’s own rainfall', site: s, quick: true };
        if (f && f.lat != null && isFinite(+f.lat) && f.lon != null && isFinite(+f.lon)) return { lat: +f.lat, lon: +f.lon, from: f.hub ? 'the point the ARR Data Hub was asked about' : 'the point named in the IFD table', site: s };
        if (s) return { lat: s[0], lon: s[1], from: 'the middle of the catchments or the site (the IFD table names no place of its own)', site: s, own: true };
        return null;
      }
      const rDist = (a, b) => { const r = Math.PI / 180, m = Math.sin((b[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2; return 2 * 6371000 * Math.asin(Math.sqrt(m)); };
      // Australia with the place marked (drawn here from the coast above: no connection needed)
      function rptAusMap(lat, lon) {
        const k = Math.cos(26 * Math.PI / 180), W = 300, x0 = 112.5, x1 = 154.5, y0 = -9.5, y1 = -44.2, sx = W / ((x1 - x0) * k), H = Math.round((y0 - y1) * sx), X = v => ((v - x0) * k * sx).toFixed(1), Y = v => ((y0 - v) * sx).toFixed(1);
        const rings = AUS_COAST.split('|').map(r => 'M' + r.split(' ').map(q => { const p = q.split(','); return X(+p[0]) + ',' + Y(+p[1]); }).join('L') + 'Z').join('');
        const px = +X(lon), py = +Y(lat), lab = Math.abs(lat).toFixed(4) + '°S, ' + lon.toFixed(4) + '°E', right = px < W * 0.62;
        return '<svg class="ch" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Map of Australia with the place marked"><rect width="' + W + '" height="' + H + '" fill="#fff"/><path d="' + rings + '" fill="#ececec" stroke="#111" stroke-width=".8" stroke-linejoin="round"/>'
          + '<circle cx="' + px + '" cy="' + py + '" r="9" fill="none" stroke="#a4532c" stroke-width="1.6"/><circle cx="' + px + '" cy="' + py + '" r="2.8" fill="#111"/>'
          + '<text x="' + (right ? px + 13 : px - 13) + '" y="' + (py + 3.5) + '" font-size="10" font-family="' + RPT_FONT + '" text-anchor="' + (right ? 'start' : 'end') + '" fill="#111" stroke="#fff" stroke-width="3" paint-order="stroke">' + rEsc(lab) + '</text></svg>';
      }
      // the Queensland aerial round the place with the site, the catchments and the point drawn on it. geo: { wkid, rings: [[[E, N], …]], cats: [{ pts, kind }], epoch } in MGA metres
      async function rptLocalMap(lat, lon, geo) {
        if (!(lat <= -9 && lat >= -29.3 && lon >= 137.9 && lon <= 153.7)) return { svg: null, why: 'the Queensland aerial covers Queensland only' };
        const zl = Math.floor((lon + 180) / 6) + 1, zg = geo && geo.wkid ? +geo.wkid - 7800 : null, z = zg >= 49 && zg <= 56 ? zg : zl, wkid = 7800 + z, P = SP.tmFwd(lat, lon, z), E = P[0], N = P[1];
        const near = q => q && isFinite(q[0]) && isFinite(q[1]) && Math.hypot(q[0] - E, q[1] - N) < 3000, rings = ((geo && geo.rings) || []).filter(r => r && r.length > 2 && r.every(near)), cats = ((geo && geo.cats) || []).filter(c => c && c.pts && c.pts.length > 2 && c.pts.every(near));
        const pts = [].concat(...rings, ...cats.map(c => c.pts)); let a0 = E, b0 = N, a1 = E, b1 = N; for (const q of pts) { a0 = Math.min(a0, q[0]); b0 = Math.min(b0, q[1]); a1 = Math.max(a1, q[0]); b1 = Math.max(b1, q[1]); }
        let w = pts.length ? Math.max(250, (a1 - a0) * 1.3) : 1000, h = pts.length ? Math.max(250, (b1 - b0) * 1.3) : 1000; if (h / w < 0.62) h = w * 0.62; if (h / w > 1.1) w = h / 1.1;
        const cx = (a0 + a1) / 2, cy = (b0 + b1) / 2, box = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], W = 640, H = Math.round(W * h / w); let url = null, why = '';
        try { const prm = new URLSearchParams({ bbox: box.map(v => v.toFixed(2)).join(','), bboxSR: String(wkid), imageSR: String(wkid), size: W + ',' + H, format: 'jpgpng', interpolation: 'RSP_BilinearInterpolation', f: 'image' });
          if (geo && geo.epoch != null) prm.set('mosaicRule', JSON.stringify({ mosaicMethod: 'esriMosaicLockRaster', lockRasterIds: [geo.epoch], ascending: true, mosaicOperation: 'MT_FIRST' }));
          const ac = new AbortController(), to = setTimeout(() => ac.abort(), 25000); let r; try { r = await fetch(SP.SVC.img + '/exportImage?' + prm.toString(), { signal: ac.signal }); } finally { clearTimeout(to); }
          if (!r.ok) throw new Error('it answered ' + r.status); const b = await r.blob(); if (!/^image\//.test(b.type || '')) throw new Error('it did not send a picture');
          url = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(null); fr.readAsDataURL(b); }); if (!url) throw new Error('the picture could not be read'); }
        catch (e) { url = null; why = 'the Queensland aerial could not be fetched (' + (e && e.name === 'AbortError' ? 'no answer in 25 seconds' : (e && e.message) || 'no connection') + ')'; }
        if (!url && !pts.length) return { svg: null, why };
        const s = W / w, X = x => ((x - box[0]) * s).toFixed(1), Y = y => ((box[3] - y) * s).toFixed(1), path = r => 'M' + r.map(q => X(q[0]) + ' ' + Y(q[1])).join('L') + 'Z', col = k => k === 'ext' ? '#7a1fd6' : k === 'ex' ? '#1c50ad' : '#d62828';
        let g = '<svg class="ch" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Aerial photograph round the place">'
          + (url ? '<image href="' + url + '" x="0" y="0" width="' + W + '" height="' + H + '" preserveAspectRatio="none"/>' : '<rect width="' + W + '" height="' + H + '" fill="#e9ecef"/><text x="' + W / 2 + '" y="22" text-anchor="middle" font-size="13" font-family="' + RPT_FONT + '" fill="#555">No aerial photograph</text>');
        for (const c of cats) g += '<path d="' + path(c.pts) + '" fill="' + col(c.kind) + '" fill-opacity=".16" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><path d="' + path(c.pts) + '" fill="none" stroke="' + col(c.kind) + '" stroke-width="2.4" stroke-dasharray="10 6" stroke-linejoin="round"/>';
        for (const r of rings) g += '<path d="' + path(r) + '" fill="none" stroke="#fff" stroke-width="5.5" stroke-linejoin="round"/><path d="' + path(r) + '" fill="none" stroke="#000" stroke-width="2.4" stroke-linejoin="round"/>';
        const px = +X(E), py = +Y(N), arm = (c, k) => '<path d="M' + (px - 26) + ' ' + py + 'h17M' + (px + 9) + ' ' + py + 'h17M' + px + ' ' + (py - 26) + 'v17M' + px + ' ' + (py + 9) + 'v17" stroke="' + c + '" stroke-width="' + k + '" stroke-linecap="round"/>';
        g += arm('#fff', 7) + arm('#a4532c', 3.2) + '<circle cx="' + px + '" cy="' + py + '" r="4" fill="#111" stroke="#fff" stroke-width="2"/>';
        const bar = [10, 20, 25, 50, 100, 200, 250, 500, 1000].reduce((b, v) => (v * s <= W * 0.26 ? v : b), 10);
        g += '<g font-family="' + RPT_FONT + '" font-size="15"><rect x="12" y="' + (H - 44) + '" width="' + (bar * s + 18).toFixed(1) + '" height="34" fill="#fff" opacity=".9"/><path d="M21 ' + (H - 20) + 'h' + (bar * s).toFixed(1) + '" stroke="#111" stroke-width="4"/><text x="21" y="' + (H - 27) + '" fill="#111">' + bar + ' m</text>'
          + '<rect x="' + (W - 42) + '" y="10" width="32" height="44" fill="#fff" opacity=".9"/><path d="M' + (W - 26) + ' 18l9 22h-18z" fill="#111"/><text x="' + (W - 26) + '" y="51" text-anchor="middle" font-size="11" fill="#111">N</text></g></svg>';
        return { svg: g, why, aerial: !!url, across: w, site: rings.length > 0, cats: cats.length };
      }
      // intensity against duration, both on log scales, a line for each design AEP
      function rptChart(f) {
        const A = AEP_STD.filter(a => SP.ifdI(f, 60, a) > 0), durs = f.durs.filter(d => d >= 5), W = 640, Hh = 300, pl = 54, pr = 92, pt = 12, pb = 38; if (durs.length < 2 || !A.length) return '';
        const ys = []; for (const a of A) for (const d of durs) { const v = SP.ifdI(f, d, a); if (v > 0) ys.push(v); } if (!ys.length) return '';
        const lx0 = Math.log(durs[0]), lx1 = Math.log(durs[durs.length - 1]), ly0 = Math.log(Math.pow(10, Math.floor(Math.log10(Math.min(...ys))))), ly1 = Math.log(Math.pow(10, Math.ceil(Math.log10(Math.max(...ys)))));
        const X = d => pl + (Math.log(d) - lx0) / (lx1 - lx0) * (W - pl - pr), Y = v => pt + (ly1 - Math.log(v)) / (ly1 - ly0) * (Hh - pt - pb), dash = ['', '8 4', '2 3', '9 3 2 3', '4 4', '1 2', '14 3 3 3'];
        let g = '<svg class="ch" viewBox="0 0 ' + W + ' ' + Hh + '" xmlns="http://www.w3.org/2000/svg" font-family="' + RPT_FONT + '" font-size="10"><rect width="' + W + '" height="' + Hh + '" fill="#fff"/>';
        for (const [d, l] of [[5, '5 min'], [10, '10 min'], [30, '30 min'], [60, '1 h'], [180, '3 h'], [360, '6 h'], [720, '12 h'], [1440, '24 h'], [4320, '3 d'], [10080, '7 d']]) if (d >= durs[0] && d <= durs[durs.length - 1]) g += '<path d="M' + X(d).toFixed(1) + ' ' + pt + 'V' + (Hh - pb) + '" stroke="#ccc" stroke-width=".6"/><text x="' + X(d).toFixed(1) + '" y="' + (Hh - pb + 13) + '" text-anchor="middle" fill="#333">' + l + '</text>';
        for (let e = Math.round(ly0 / Math.LN10); e <= Math.round(ly1 / Math.LN10); e++) for (const m of [1, 2, 5]) { const v = m * Math.pow(10, e); if (Math.log(v) < ly0 - 1e-9 || Math.log(v) > ly1 + 1e-9) continue; g += '<path d="M' + pl + ' ' + Y(v).toFixed(1) + 'H' + (W - pr) + '" stroke="' + (m === 1 ? '#bbb' : '#e2e2e2') + '" stroke-width=".6"/><text x="' + (pl - 5) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" text-anchor="end" fill="#333">' + (v < 1 ? v : v.toLocaleString('en-AU')) + '</text>'; }
        const labs = []; A.forEach((a, i) => { const p = durs.map(d => [d, SP.ifdI(f, d, a)]).filter(q => q[1] > 0); if (p.length < 2) return; g += '<path d="M' + p.map(q => X(q[0]).toFixed(1) + ' ' + Y(q[1]).toFixed(1)).join('L') + '" fill="none" stroke="#111" stroke-width="1.4"' + (dash[i] ? ' stroke-dasharray="' + dash[i] + '"' : '') + '/>';
          const q = p[p.length - 1]; labs.push({ x: X(q[0]) + 5, y: Y(q[1]) + 3.5, t: rAep(a), dash: dash[i] }); });
        labs.sort((p, q) => p.y - q.y); for (let i = 1; i < labs.length; i++) labs[i].y = Math.max(labs[i].y, labs[i - 1].y + 12);   // labels kept 12 px apart, a short key of the line beside each,
        const low = Hh - pb - 2; if (labs.length && labs[labs.length - 1].y > low) { labs[labs.length - 1].y = low; for (let i = labs.length - 2; i >= 0; i--) labs[i].y = Math.min(labs[i].y, labs[i + 1].y - 12); }   // and above the axis
        for (const l of labs) g += '<path d="M' + l.x.toFixed(1) + ' ' + (l.y - 3.5).toFixed(1) + 'h14" stroke="#111" stroke-width="1.4"' + (l.dash ? ' stroke-dasharray="' + l.dash + '"' : '') + '/><text x="' + (l.x + 17).toFixed(1) + '" y="' + l.y.toFixed(1) + '" fill="#111">' + rEsc(l.t) + '</text>';
        return g + '<path d="M' + pl + ' ' + pt + 'V' + (Hh - pb) + 'H' + (W - pr) + '" fill="none" stroke="#111" stroke-width=".9"/><text x="' + ((pl + W - pr) / 2) + '" y="' + (Hh - 6) + '" text-anchor="middle" fill="#111">Duration</text><text transform="translate(13 ' + ((pt + Hh - pb) / 2) + ') rotate(-90)" text-anchor="middle" fill="#111">Rainfall intensity (mm/h)</text></svg>';
      }
      async function ifdReportHtml() {
        const f = state.ifd; if (!f) throw new Error('there is no IFD table yet');
        const pl = rptPlace(), o = ratOpt(), up = 1 + (+o.uplift || 0) / 100, H = f.hub || null, m = state.model, rec = state.rec || (m && m.rec) || null, addr = (rec && rec.address) || '', lot = (m && m.subject && m.subject.lotplan) || (rec && rec.lotplan) || '';
        const T = (head, rows, cls) => '<table' + (cls ? ' class="' + cls + '"' : '') + '>' + (head ? '<thead><tr>' + head.map(h => '<th' + (/^#/.test(h) ? ' class="n"' : '') + '>' + rEsc(h.replace(/^#/, '')) + '</th>').join('') + '</tr></thead>' : '') + rows.filter(Boolean).map(r => '<tr>' + r.map((c, i) => '<td' + (head && /^#/.test(head[i] || '') ? ' class="n"' : '') + '>' + (c && c.html != null ? c.html : rEsc(c)) + '</td>').join('') + '</tr>').join('') + '</table>';
        const KV = rows => T(null, rows, 'kv'), P = t => '<p>' + rEsc(t) + '</p>', H2 = t => '<h2>' + rEsc(t) + '</h2>', H3 = t => '<h3>' + rEsc(t) + '</h3>', link = (label, url) => ({ html: '<a href="' + rEsc(url) + '">' + rEsc(label) + '</a><div class="url">' + rEsc(url) + '</div>' });
        const ifdName = (H ? f.src + ' – ' : '') + (f.label || f.src || 'IFD table'), i110 = SP.ifdI(f, 60, 10), c10 = o.c10p != null ? o.c10p : SP.c10Zero(o.i110, o.land), selTxt = id => { const s = $(id); return s && s.selectedIndex >= 0 ? s.options[s.selectedIndex].textContent : ''; };
        const what = f.quick ? 'Bureau of Meteorology 2016 IFD for Brisbane CBD, kept in ' + ifdApp + ' for a quick check' : H ? H.about : f.src === 'BoM 2016 IFD' ? 'Bureau of Meteorology 2016 IFD, from a table pasted or loaded' : 'A table pasted or loaded';
        const cats = [...catsMap().values()].sort((a, b) => String(a.name).localeCompare(String(b.name), 'en', { numeric: true })), qpts = state.shapes.filter(x => x.qpt && x.qpt.rows && x.pts && x.pts.length >= 3);
        const tcOf = c => c.tc > 0 ? [c.tc, 'its own'] : o.tc0 ? [o.tc0, 'the default'] : c.tcAuto ? [c.tcAuto, 'QUDM Table 4.6.2'] : [10, 'assumed'];
        let ep = null; try { ep = m && typeof currentEpoch === 'function' ? currentEpoch() : null; } catch (e) { ep = null; }
        const geo = m && m.subject ? { wkid: m.subject.wkid, rings: m.subject.rings || [], cats: state.shapes.filter(x => x.cat && x.pts && x.pts.length >= 3).map(x => ({ pts: x.pts, kind: SP.catKind ? SP.catKind(x) : 'cat' })), epoch: ep && ep.id != null ? ep.id : null } : null;
        const map = pl ? await rptLocalMap(pl.lat, pl.lon, geo) : { svg: null, why: 'the table names no place and there is no site' };
        const Z = pl ? Math.floor((pl.lon + 180) / 6) + 1 : null, EN = pl ? SP.tmFwd(pl.lat, pl.lon, Z) : null, far = pl && pl.site && !pl.own && !pl.quick ? rDist([pl.lat, pl.lon], pl.site) : null;
        const brand = window.__GW_APP === 'sandpit' ? 'SAND<span>PIT</span>' : 'GROUND<span>WORK</span>', made = ifdApp + ' v1.0', now = new Date(), out = [];
        out.push('<div class="brand">' + brand + '</div><h1>Design rainfall (IFD) report</h1><p class="lead">' + rEsc([addr, lot ? 'Lot ' + lot.replace(/^(\d+)/, '$1 on ') : ''].filter(Boolean).join(' · ') || (pl ? 'IFD at ' + Math.abs(pl.lat).toFixed(4) + '°S, ' + pl.lon.toFixed(4) + '°E' : 'IFD')) + '</p>',
          KV([['Printed', now.toLocaleString('en-AU', { dateStyle: 'long', timeStyle: 'short' })], ['Made with', made]]),
          P('The design rainfall this ' + (window.__GW_APP === 'sandpit' ? 'concept design' : 'site') + ' works with: where it is for, the IFD table in use and where it came from, how it compares with the other tables for the place, and the rainfall intensities the drainage takes from it. Check it against what the council or the job asks for.'));
        out.push(H2('At a glance'), KV([pl ? ['Place', Math.abs(pl.lat).toFixed(4) + '°S, ' + pl.lon.toFixed(4) + '°E (GDA2020) · MGA zone ' + Z + ': ' + rN(EN[0], 0) + ' E, ' + rN(EN[1], 0) + ' N'] : ['Place', 'not known: the table names none and there is no site'], pl ? ['Place from', pl.from] : null,
          ['IFD table', ifdName], ['What it is', what + (H && H.datasets ? ': ' + H.datasets : '')], ['¹I₁₀ (1 hour, 10% AEP)', i110 != null ? rN(i110, 1) + ' mm/h' : '–'],
          ['Design storm (minor system)', SP.aepLabel(o.aep) + (selTxt('dnDevCat') ? ' · development category: ' + selTxt('dnDevCat') : '')], ['Rainfall uplift', (+o.uplift || 0) ? '+' + (+o.uplift) + '% on every intensity' : 'none'],
          ['C10 at fraction impervious 0', rN(c10, 2) + (o.c10p != null ? ' (typed in)' : ' (QUDM Table 4.5.4: ' + selTxt('dnLand') + ', from ¹I₁₀)')],
          ['Catchments', cats.length ? cats.length + ' (section 2)' : 'none drawn yet'], ['Flows at a point', qpts.length ? qpts.length + ' (section 2)' : 'none worked out yet']]));
        if (pl && pl.quick) out.push('<div class="warn"><b>A quick check only.</b> The Brisbane CBD table is not this site’s own rainfall: get this site’s IFD (' + rEsc(ifdWhere) + ') before relying on any flow or pipe size.</div>');
        if (far != null && far > 1000) out.push('<div class="warn"><b>The IFD table is for a point ' + rN(far / 1000, 1) + ' km from the middle of the catchments or the site.</b> Get this site’s IFD again if the site has changed since.</div>');
        if ((+o.uplift || 0) > 0 && H && /2030/.test(H.table || '')) out.push('<div class="warn"><b>Uplift on a 2030 table.</b> ' + rEsc(H.table) + ' is already scaled for warming to 2030; check the +' + (+o.uplift) + '% rainfall uplift is meant on top of that.</div>');
        out.push('<div class="fig"><figure>' + (pl ? rptAusMap(pl.lat, pl.lon) : '') + '<figcaption>' + (pl ? 'The place in Australia. Coast: Natural Earth.' : 'No place to show.') + '</figcaption></figure>'
          + (map.svg ? '<figure>' + map.svg + '<figcaption>The IFD point (cross)' + (map.site ? ', the site (black)' : '') + (map.cats ? ', the catchments (dashed)' : '') + (map.aerial ? ' on the Queensland aerial' : '') + ', ' + (map.across >= 1000 ? +(map.across / 1000).toFixed(1) + ' km' : Math.round(map.across) + ' m') + ' across.' + (map.aerial ? ' Aerial © State of Queensland, CC BY 4.0.' : ' ' + rEsc(map.why) + '.') + '</figcaption></figure>' : '<figure><p class="cap">No close-up map: ' + rEsc(map.why) + '.</p></figure>') + '</div>');
        // 1. the table
        out.push(H2('1. Design rainfall (IFD)'), KV([['Table in use', ifdName], ['What it is', what], H && H.datasets ? ['Datasets', H.datasets] : null, H && H.baseline ? ['Baseline', H.baseline] : null, H && H.version ? ['Data Hub version', H.version] : null, H && H.at ? ['Accessed', H.at] : null, H && H.file ? ['Read from', H.file] : null,
          ['Size', f.durs.length + ' durations (' + rDur(f.durs[0]) + ' to ' + rDur(f.durs[f.durs.length - 1]) + ') by ' + f.aeps.length + ' AEPs (' + rAep(f.aeps[0]) + ' to ' + rAep(f.aeps[f.aeps.length - 1]) + ')'], ['Read as', f.kind === 'depth' ? 'depths (mm), turned into intensities (depth ÷ duration)' : 'intensities (mm/h)'],
          H && H.url ? ['The Data Hub’s answer', link('Open it', H.url)] : null]));
        if (H && H.others && H.others.length > 1) out.push(H3('The tables the Data Hub gave for this place'), P('Depths in mm. They differ: check which one the council or the job asks for.'),
          T(['Table', '#1 h, 10%', '#1 h, 1%', '#24 h, 10%', '#24 h, 1%', 'In use'], H.others.map(t => [t.name].concat(t.d.map(v => v == null ? '' : rN(v, 1)), [t.name === H.table ? 'yes' : '']))));
        out.push(H3('Intensity against duration'), '<div class="fig"><figure>' + rptChart(f) + '<figcaption>The table in use, for the design AEPs (63.2% to 1%), without uplift.</figcaption></figure></div>',
          H3('The table in use'), P('Rainfall intensity (mm/h) by duration and annual exceedance probability, as ' + ifdApp + ' reads it' + (f.kind === 'depth' ? ' (the depth in mm is the intensity times the duration in hours)' : '') + '. No uplift.'),
          T(['Duration'].concat(f.aeps.map(a => '#' + rAep(a))), f.durs.map((d, i) => [rDur(d)].concat(f.I[i].map(rI))), 'wide'));
        // 2. what the drainage takes from it
        out.push(H2('2. The rainfall the drainage uses'), P('The Rational Method (QUDM chapter 4) takes the intensity for the storm’s AEP at the time of concentration, read between tabulated durations on a log-log scale and between AEPs on a log scale' + ((+o.uplift || 0) ? ', and adds the ' + (+o.uplift) + '% uplift' : '') + '.'),
          H3('The design storm: ' + SP.aepLabel(o.aep)), T(['Duration', '#Intensity (mm/h)'].concat((+o.uplift || 0) ? ['#With +' + (+o.uplift) + '% (mm/h)'] : [], ['#Depth (mm)']),
            [5, 10, 15, 20, 25, 30, 45, 60, 90, 120, 180, 270, 360].filter(d => d >= f.durs[0] && d <= f.durs[f.durs.length - 1]).map(d => { const v = SP.ifdI(f, d, o.aep); return v == null ? null : [rDur(d), rI(v)].concat((+o.uplift || 0) ? [rI(v * up)] : [], [rN(v * up * d / 60, 1)]); })));
        if (cats.length) out.push(H3('Catchments'), P('Each catchment’s intensity at its own time of concentration (its inlet), for the design storm. Further down a pipe network the time is longer and the intensity lower: the drainage results have those.'),
          T(['Catchment', '#Area (ha)', '#Fraction impervious', '#tc (min)', 'tc from', '#I (mm/h)'], cats.map(c => { const t = tcOf(c), v = SP.ifdI(f, Math.max(5, Math.round(t[0])), o.aep); return [c.name, rN(c.area / 1e4, c.area < 1e5 ? 3 : 2), c.fiKnown ? rN(c.fi, 2) : 'not set', rN(t[0], t[0] % 1 ? 1 : 0), t[1], v == null ? '' : rI(v * up)]; })));
        if (qpts.length) { const As = [...new Set([].concat(...qpts.map(x => x.qpt.rows.map(r => +r[0]))))].sort((a, b) => b - a);
          out.push(H3('Flows at a point'), P('The intensity each point’s flows were worked out with, at its time of concentration' + ((+o.uplift || 0) ? ', uplift included' : '') + ' (mm/h).'),
            T(['Point', '#Area (ha)', '#tc (min)'].concat(As.map(a => '#' + rAep(a)), ['Worked out with']), qpts.map(x => { const q = x.qpt, by = new Map(q.rows.map(r => [+r[0], +r[1]])); return [x.name || 'Catchment', rN(q.A / 1e4, q.A < 1e5 ? 3 : 2), rN(q.tc, 1) + (q.tcSet ? ' (typed)' : '')].concat(As.map(a => by.has(a) ? rI(by.get(a)) : ''), [(q.ifd || '') + (q.ifd && q.ifd !== ifdName ? ' (not the table in use now: work it out again)' : '') + (q.at ? ', ' + q.at : '')]); }))); }
        // 3. sources
        const src = [];
        if (f.quick) src.push(['Design rainfall (IFD)', 'Bureau of Meteorology 2016 design rainfall, Brisbane CBD (-27.4698, 153.0251). © Commonwealth of Australia (Bureau of Meteorology), CC BY 4.0', 'http://www.bom.gov.au/water/designRainfalls/revised-ifd/']);
        else if (H) src.push(['Design rainfall (IFD)', 'ARR Data Hub' + (H.version ? ' ' + H.version : '') + (H.at ? ', accessed ' + H.at : '') + ': ' + H.table + '. BoM IFD (2016) © Commonwealth of Australia (Bureau of Meteorology), CC BY 4.0; the enveloped and rebaselined tables are the Data Hub’s adaptations, not endorsed by the Bureau', H.url || 'https://data.arr-software.org/']);
        else src.push(['Design rainfall (IFD)', (f.src === 'BoM 2016 IFD' ? 'Bureau of Meteorology 2016 IFD, © Commonwealth of Australia (Bureau of Meteorology), CC BY 4.0' : 'An IFD table pasted or loaded') + (f.label ? ': ' + f.label : ''), f.src === 'BoM 2016 IFD' ? 'http://www.bom.gov.au/water/designRainfalls/revised-ifd/' : '']);
        if (H) src.push(['How it was fetched', ifdApp + ' asks the ARR Data Hub through a small relay (a Cloudflare Worker) that passes the request on and lets the page read the answer; only the latitude and longitude are sent.', '']);
        src.push(['Rational Method', 'Queensland Urban Drainage Manual (QUDM), 4th edition 2016 (published 2017), IPWEA Qld: chapter 4', 'https://www.ipweaq.com/qudm'],
          ['Design rainfall and climate change', 'Ball J et al. (editors) (2019). Australian Rainfall and Runoff: A Guide to Flood Estimation, Books 1 and 2. © Commonwealth of Australia (Geoscience Australia), CC BY 4.0', 'https://arr.ga.gov.au/'],
          ['Map of Australia', 'Natural Earth 1:50 million coastline, public domain, simplified', 'https://www.naturalearthdata.com/']);
        if (map.aerial) src.push(['Aerial photograph', 'Queensland aerial imagery © State of Queensland (Department of Resources), CC BY 4.0', SP.SVC.img]);
        out.push('<div class="keep">' + H2('3. Sources') + T(['What', 'Source', 'Link'], src.map(r => [r[0], r[1], r[2] ? link(r[2].replace(/^https?:\/\//, '').split(/[/?]/)[0], r[2]) : ''])) + '</div>',
          '<div class="foot"><span>' + rEsc(made) + ' · Developed by James Blyth using Claude.</span><span>' + rEsc(now.toLocaleDateString('en-AU')) + '</span></div>');
        const base = addr ? (typeof fileBase === 'function' ? fileBase().replace(/^SitePlan_/, '') : addr.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')) : pl ? 'IFD_' + Math.abs(pl.lat).toFixed(4) + 'S_' + pl.lon.toFixed(4) + 'E' : 'IFD';
        const title = ifdApp + ' IFD report' + (addr ? ': ' + addr : '');
        return { html: '<!DOCTYPE html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + rEsc(title) + '</title><style>' + RPT_CSS + '</style></head><body>' + out.join('\n') + '</body></html>', name: base + '_IFD_report.html' };
      }
      const rptSave = (html, name, doc) => { const D = doc || document, a = D.createElement('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = name; D.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); };
      // the button: a new tab with the report (print it or save it from there); with no IFD table yet, one is asked for first
      async function ifdReport() {
        if (!state.ifd) { const ok = window.__ensureIfd ? await window.__ensureIfd() : false; if (!ok || !state.ifd) { setStatus('The IFD report needs an IFD table first: get this site’s IFD, or paste or load one (' + ifdWhere + ').', 'warn'); return false; } }
        let w = null; try { w = window.open('', '_blank'); } catch (e) { w = null; }   // opened straight away, while the click still counts, then filled in
        if (w) try { w.document.open(); w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>IFD report</title></head><body style="font:14px ' + RPT_FONT + ';padding:30px;color:#444">Putting the IFD report together…</body></html>'); w.document.close(); } catch (e) { /* filled in below */ }
        setStatus('Putting the IFD report together…', ''); let R;
        try { R = await ifdReportHtml(); } catch (e) { if (w) try { w.close(); } catch (_) { /* gone */ } setStatus('The IFD report could not be made: ' + ((e && e.message) || e) + '.', 'err'); return false; }
        if (!w || w.closed) { rptSave(R.html, R.name); setStatus('The browser would not open a new tab, so the IFD report was saved as a web page (' + R.name + '): open it to read or print it.', 'warn'); return true; }
        w.document.open(); w.document.write(R.html.replace('<body>', '<body><div class="tb"><b>IFD report</b><span>Print it (Save as PDF keeps the links), or keep it as a web page.</span><button type="button" id="rpPrint">Print…</button><button type="button" id="rpSave">Save as a web page (.html)</button></div>')); w.document.close();
        const d = w.document; d.getElementById('rpPrint').onclick = () => w.print(); d.getElementById('rpSave').onclick = () => rptSave(R.html, R.name, d); try { w.focus(); } catch (e) { /* the tab is open */ }
        setStatus('The IFD report is open in a new tab: print it or save it from there.', 'ok'); return true;
      }
      window.__ifdReport = ifdReport; window.__ifdReportHtml = ifdReportHtml; window.__ifdRptMap = rptLocalMap;
      if ($('ifdGet')) $('ifdGet').onclick = () => ifdGet();
      if ($('ifdPaste')) $('ifdPaste').onclick = () => window.__ifdPaste();
      if ($('ifdLoad')) $('ifdLoad').onclick = () => $('ifdFile').click();
      if ($('ifdRpt')) $('ifdRpt').onclick = () => ifdReport();
      if ($('ifdFile')) $('ifdFile').onchange = async () => { const fl = $('ifdFile').files[0]; $('ifdFile').value = ''; if (!fl) return; ifdTake(await fl.text(), fl.name); };
      // the ARR Data Hub: first what to click there to get the IFD table, then open it at this site
      async function ifdHubGuide() {
        const ll = siteLL(), cats = state.shapes.some(x => x.cat && x.pts && x.pts.length >= 3);
        const txt = (ll ? 'The Data Hub opens in a new tab with this site\'s point already filled in:\nLatitude ' + ll[0].toFixed(5) + ', Longitude ' + ll[1].toFixed(5) + (cats ? ' (the middle of the catchments).' : ' (the middle of the site).') : 'Draw a site first so its coordinates can go across; for now the Data Hub opens empty.') +
          '\n\nOn the Data Hub:' +
          '\n1. The results for this point load straight away. If you see the input form instead, check the latitude and longitude, tick “Default IFD Depths” and “All IFD Datasets” and press the button to get the results.' +
          '\n2. The IFD tables are under “Default IFD Depths” (the Data Hub\'s default for the place, on the 2030 and the 1961–1990 baselines) and “All IFD Datasets” (each dataset on its own, such as BoM IFD 2016): durations down the left from 5 minutes to 7 days, AEPs across the top, rainfall depths in mm.' +
          '\n3. Download the results as a text file (.txt) and press “Load IFD file…” here; or select the whole page (Ctrl + A), copy it (Ctrl + C), come back and press “Paste IFD table…”. Every IFD table in it is read and you are asked which to use. One table copied on its own works too.' +
          '\n\n“Get this site\'s IFD” does all of this in one step when the Data Hub can be reached from this page.' +
          '\n\nThe default table on the 2030 baseline already allows for warming to 2030. For later years, tick “Climate Change Adjusted IFD Datasets” on the Data Hub and use that table, or set the rainfall uplift in Settings → Rational method.';
        const r = await window.__ask('IFD from the ARR Data Hub', txt, [{ label: 'Open the ARR Data Hub', value: 'open', primary: true, note: ll ? 'In a new tab, at this site' : 'In a new tab' }, { label: 'Paste IFD table…', value: 'paste', note: 'I have copied the table already' }, { label: 'Load IFD file…', value: 'load', note: 'I have downloaded the .txt or .csv already' }]);
        if (!r) return; if (r.value === 'paste') { window.__ifdPaste(); return; } if (r.value === 'load') { $('ifdFile').click(); return; }
        hubOpen();
      }
      window.__ifdHubGuide = ifdHubGuide;
      const hubOpen = () => { const ll = siteLL(); window.open('https://data.arr-software.org/' + (ll ? '?lon_coord=' + ll[1].toFixed(5) + '&lat_coord=' + ll[0].toFixed(5) + '&type=html&All=1&BoMIFD=1&AllIFDDatasets=1' : ''), '_blank', 'noopener'); setStatus(ll ? 'ARR Data Hub opened in a new tab at ' + ll[0].toFixed(5) + ', ' + ll[1].toFixed(5) + '. Download the results there as a .txt (or copy the whole page), then come back and press Load IFD file… (or Paste IFD table…) in Settings → Rational method.' : 'ARR Data Hub opened in a new tab: draw a site first so its coordinates go across.', ll ? 'ok' : 'warn'); };
      if ($('ifdHub')) $('ifdHub').onclick = () => ifdHubGuide();
      if ($('ifdBom')) $('ifdBom').onclick = () => { const ll = siteLL(); window.open('https://www.bom.gov.au/water/designRainfalls/revised-ifd/' + (ll ? '?year=2016&coordinate_type=dd&latitude=' + ll[0].toFixed(5) + '&longitude=' + ll[1].toFixed(5) + '&sdmin=true&sdhr=true&sdday=true&user_label=' : ''), '_blank', 'noopener'); setStatus('BoM IFD page opened in a new tab. Download the table as CSV, then use Load IFD file (or copy it and use Paste IFD table).', 'ok'); };
      if ($('ifdClr')) $('ifdClr').onclick = () => { state.ifd = null; ifdUi(); setStatus('IFD table removed.', 'ok'); };
      if ($('dnDevCat')) $('dnDevCat').addEventListener('change', () => { const v = $('dnDevCat').value; if ($('dnAep') && [...$('dnAep').options].some(op => op.value === v)) $('dnAep').value = v; ifdUi(); });
      for (const id of ['dnAep', 'dnTc', 'dnC10p', 'dnUplift', 'dnLand', 'dnFb', 'dnTw', 'dnBlk', 'dnPond', 'dnFric', ...SP.PIPE_MAT.map(mt => 'dnN_' + mt)]) if ($(id)) $(id).addEventListener('change', () => { ifdUi(); if (window.__noteSel) window.__noteSel(); });
      ifdUi();
      // sizing: the smallest standard pipe that carries the flow full, worked down the network (bigger pipes change the cover, so the inverts and grades are worked out again until nothing changes)
      async function drnSize() {
        const n = N(); if (!n.pipes.length) { setStatus('Draw the pits and pipes first (Drainage → Pits and pipes).', 'warn'); return; }
        if (!state.ifd) { const r = await window.__ask('No IFD table yet', 'The Rational Method needs the design rainfall intensities for this site. Get it from the ARR Data Hub, or paste or load a table, first (Settings → Rational method).', [{ label: 'Get this site\'s IFD from the ARR Data Hub', value: 'get', primary: true, note: 'Fetched for the middle of the catchments or the site: you choose which table to use' }, { label: 'Paste IFD table…', value: 'paste' }, { label: 'Load IFD file…', value: 'load' }, { label: 'Open the ARR Data Hub at this site', value: 'hub' }, { label: 'Quick check with Brisbane CBD IFDs', value: 'bne', note: 'BoM 2016 IFD depths at the Brisbane CBD (-27.47, 153.03), built in: for a quick pipe size check only – load this site\'s own IFD table for the design' }]); if (!r) return; if (r.value === 'load') { $('ifdFile').click(); return; } if (r.value === 'hub') { ifdHubGuide(); return; } if (r.value === 'get') { if (!(await ifdGet())) return; }
          else if (r.value === 'bne') { if (!ifdBrisbane()) return; setStatus('Using the Brisbane CBD IFD table for a quick check (¹I₁₀ = ' + (SP.ifdI(state.ifd, 60, 10) || 0).toFixed(1) + ' mm/h). Load this site\'s own IFD table for the design.', 'warn'); }
          else if (!(await window.__ifdPaste())) return; }
        await ensureCats(); drnCompute();
        if (!n.pits.some(p => isInlet(p) && p.cat)) { const r = await window.__ask('No catchments on the inlet pits', 'None of the inlet pits has a catchment, so there is no flow to size the pipes for.', [{ label: 'Work out catchments for the network…', value: 'cat', primary: true }]); if (r) drnApplyCats(); return; }
        const o = ratOpt(), r = await window.__ask('Size pipes – Rational Method', 'Design storm ' + SP.aepLabel(o.aep) + ' (Fy ' + SP.fyOf(o.aep).toFixed(2) + '), Q = C·I·A / 360 with the catchments on the inlet pits, full-pipe capacity by ' + (o.fric === 'cw' ? 'Colebrook-White (ks by material)' : "Manning (n by material)") + '. Pipes no smaller than ' + o.dmin + ' mm, or than the pipes coming in.' + (o.uplift ? ' Rainfall increased by ' + o.uplift + '% for climate change.' : ''), [
          { label: 'Size every pipe', value: 'all', primary: true, note: 'Each pipe gets the smallest standard diameter that carries its flow, so some may get smaller.' },
          { label: 'Only make pipes bigger', value: 'up', note: 'Pipes already big enough keep their size.' }]);
        if (!r) return;
        window.__undoPush(); const orig = new Map(n.pipes.map(q => [q.id, q.dia || 375])), fix = new Map(); let R = null, it = 0;
        const ordered = () => { const R0 = SP.ratNet(N(), catsMap(), ratOpt()); return R0.order; };
        const keepUp = () => { for (const id of ordered()) { const q = pipeById(id); if (!q) continue; const inc = n.pipes.filter(p => p.ds === q.us).map(p => p.dia || 375); const d = Math.max(q.dia || 375, ...inc); if (d !== q.dia) q.dia = d; } };
        for (; it < 10; it++) {   // capacity: the smallest standard pipe that carries the flow full (Manning), never smaller than the pipes coming in (QUDM Table 7.6.2) or the smallest allowed
          R = ratRun(); let changed = false;
          for (const id of R.order) { const q = pipeById(id), x = R.pipes.get(id); if (!q || !x) continue;
            const inc = n.pipes.filter(p => p.ds === q.us).map(p => p.dia || 375), dMin = Math.max(o.dmin, ...inc, r.value === 'up' ? orig.get(id) : 0, fix.get(id) || 0);
            const need = SP.ratPick(x.Q, x.S, x.fr, dMin); fix.set(id, need); if ((q.dia || 375) !== need) { q.dia = need; changed = true; } }
          if (!changed) break;
        }
        let hIt = 0;   // the hydraulic grade line (QUDM 7.16): where the water surface in a pit comes within the freeboard, the pipe out of it goes up a size, and the network is worked out again
        for (; hIt < 15; hIt++) {
          R = ratRun(); const H = hglRun(R), bad = [...H.pits].filter(([, v]) => !v.ok && !v.outlet).map(([id]) => id); if (!bad.length) break;
          let changed = false; for (const pid of bad) { const q = n.pipes.find(x => x.us === pid); if (!q) continue; const k = SP.PIPE_DIA.indexOf(q.dia || 375); if (k >= 0 && k < SP.PIPE_DIA.length - 1) { q.dia = SP.PIPE_DIA[k + 1]; fix.set(q.id, q.dia); changed = true; }
            const qd = n.pipes.find(x => x.us === q.ds); if (qd && (qd.dia || 375) < q.dia) { qd.dia = q.dia; changed = true; } }
          keepUp(); if (!changed) break;
        }
        R = ratRun(); const C = drnChecks(R), ch = n.pipes.filter(q => orig.get(q.id) !== q.dia).length;
        const outQ = R.order.length ? R.pipes.get(R.order[R.order.length - 1]) : null;
        renderSoon('Sizing the pipes…');
        setStatus(ch + ' of ' + n.pipes.length + ' pipes resized for the ' + SP.aepLabel(o.aep) + ' storm' + (outQ ? ' (' + Math.round(outQ.Q * 1000) + ' L/s at the outlet, tc ' + outQ.tcR + ' min)' : '') + (hIt ? ', ' + hIt + ' round' + (hIt > 1 ? 's' : '') + ' of upsizing for the hydraulic grade line' : '') + '. ' + (C.all.length ? C.all.length + ' QUDM / ARR check' + (C.all.length > 1 ? 's' : '') + ' to look at: ' + C.all.slice(0, 4).join('; ') + (C.all.length > 4 ? ' … (all in the spreadsheet and Properties)' : '') + '.' : 'Every QUDM / ARR check passes.') + ' Ctrl + Z undoes it.', C.all.length ? 'warn' : 'ok');
      }
      // QUDM (2017) and ARR (2019) checks on the network: pipe capacity, cover along the pipe, grades and velocities, access chamber spacing, deflections, freeboard at pits (HGL), inlet capacity
      function drnChecks(R) {
        R = R || ratRun(); const n = N(), o = ratOpt(), H = hglRun(R), pipe = new Map(), pit = new Map(), all = [], add = (mp, id, t) => { if (!mp.has(id)) mp.set(id, []); mp.get(id).push(t); };
        const nm = q => { const a = pitById(q.us), b = pitById(q.ds); return (a ? pitName(a) : '?') + '–' + (b ? pitName(b) : '?'); };
        let R63 = null; try { if (!R.noIfd && Math.abs(o.aep - 63.2) > 0.1) R63 = SP.ratNet(n, catsMap(), Object.assign({}, o, { aep: 63.2 })); } catch (_) { /* no 63% check */ }
        for (const q of n.pipes) { const x = R.pipes.get(q.id); if (!x) continue; const d = q.dia || 375, gl = SP.gradeLim(d), L = [];
          if (!(x.S > 0)) L.push('no grade (levels missing)'); else if (!x.ok) L.push('over capacity flowing full (' + Math.round(x.Q * 1000) + ' > ' + Math.round(x.Qcap * 1000) + ' L/s)');
          if (q.covLow && q.covLow.c < q.covMin - 0.005) L.push('cover ' + Math.round(q.covLow.c * 1000) + ' mm at ' + q.covLow.t.toFixed(1) + ' m, under the ' + Math.round(q.covMin * 1000) + ' mm minimum (Table 7.10.1)');
          if (q.grade != null && q.grade < (q.gmin || gl.min) - 1e-6) L.push('grade ' + (q.grade * 100).toFixed(2) + '% under the ' + ((q.gmin || gl.min) * 100).toFixed(2) + '% minimum (Table 7.12.1)');
          if (q.grade != null && q.grade > gl.max + 1e-6 && !((x.ratio || 0) < 0.5 && (x.V || 0) <= 7)) L.push('grade ' + (q.grade * 100).toFixed(1) + '% over the ' + (gl.max * 100).toFixed(1) + '% maximum (Table 7.12.1)');
          if (x.Q > 0 && x.Vf > 6) L.push('velocity full ' + x.Vf.toFixed(1) + ' m/s over 6.0 m/s (Table 7.11.1)');
          const x63 = R63 && R63.pipes.get(q.id); if (x63 && x63.Q > 0 && x63.V != null && x63.V < ((x63.ratio || 0) >= 1 ? 0.6 : 0.7)) L.push('velocity ' + x63.V.toFixed(2) + ' m/s in the 63% AEP storm, under the self-cleansing minimum (Table 7.11.1)');
          if ((q.len || 0) > (d >= 1200 ? 150 : 100)) L.push('length ' + q.len.toFixed(0) + ' m over the ' + (d >= 1200 ? 150 : 100) + ' m access chamber spacing (Table 7.6.1)');
          if (d < 375) L.push(d + ' mm under the 375 mm minimum (QUDM 7.8; 300 mm only for a single gully connection)');
          const inc = n.pipes.filter(i => i.ds === q.us); if (inc.some(i => (i.dia || 375) > d)) L.push('smaller than a pipe coming in (Table 7.6.2)');
          const a = pitById(q.us), b = pitById(q.ds); for (const i of inc) { const u = pitById(i.us); if (!u || !a || !b) continue; const v1 = [a.x - u.x, a.y - u.y], v2 = [b.x - a.x, b.y - a.y], cs = (v1[0] * v2[0] + v1[1] * v2[1]) / ((Math.hypot(...v1) * Math.hypot(...v2)) || 1), defl = Math.acos(Math.max(-1, Math.min(1, cs))) * 180 / Math.PI, lim = d >= 600 ? 67.5 : 90; if (defl > lim + 0.5) L.push('deflection ' + Math.round(defl) + '° at pit ' + pitName(a) + ', over ' + lim + '° (QUDM 7.6.3)'); }
          for (const t of L) { add(pipe, q.id, t); all.push('pipe ' + nm(q) + ': ' + t); } }
        for (const p of n.pits) { const h = H.pits.get(p.id), r0 = R.pits.get(p.id), T = SP.pitType(p.type), L = [];
          if (h && !h.ok && !h.outlet) L.push('water surface ' + h.wse.toFixed(2) + ' m, ' + (h.fb != null ? Math.round(h.fb * 1000) + ' mm' : '?') + ' below the surface – under the ' + Math.round(o.fb * 1000) + ' mm freeboard (Table 7.16.1)');
          if (T.inlet && r0 && r0.qOwn > 0) { if (['FIP', 'GP', 'APG'].includes(T.k)) { const cap = SP.grateCap(p.size || T.def, o.pond, 1 - o.blk, T.k !== 'FIP'); if (cap != null && r0.qOwn > cap) L.push('inflow ' + Math.round(r0.qOwn * 1000) + ' L/s over the grate capacity ' + Math.round(cap * 1000) + ' L/s at ' + Math.round(o.pond * 1000) + ' mm ponding, ' + Math.round(o.blk * 100) + '% blocked (ARR Book 9 eq. 9.5.1)'); }
            else L.push('check the kerb inlet capacity (' + Math.round(r0.qOwn * 1000) + ' L/s) with the QUDM / manufacturer charts'); }
          for (const t of L) { add(pit, p.id, t); if (!/^check the kerb/.test(t)) all.push('pit ' + pitName(p) + ': ' + t); } }
        return { R, H, R63, pipe, pit, all };
      }
      window.__drnChecks = drnChecks;
      window.__drnSize = drnSize;
      if ($('dDrnSize')) $('dDrnSize').onclick = () => drnSize();
      // the calculation spreadsheet: inputs, IFD, catchments, pits and the pipe-by-pipe calculation, with formulas in the cells (and their values) for checking
      async function drnXls() {
        const n = N(); if (!n.pits.length) { setStatus('Draw the pits and pipes first (Drainage → Pits and pipes).', 'warn'); return; }
        await ensureCats(); const o = ratOpt(), R = ratRun(), C = drnChecks(R), H = C.H, cm = catsMap(), f = state.ifd, m = state.model;
        const A = (v, d) => v == null || !isFinite(v) ? '' : +(+v).toFixed(d == null ? 4 : d), cell = (fm, v, s) => ({ f: fm, v: v == null || (typeof v === 'number' && !isFinite(v)) ? '' : v, s });
        const addr = (m && m.rec && m.rec.address) || ($('addr') && $('addr').value) || '', today = new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
        const i110 = o.i110, c0 = R.c0, row10 = SP.QUDM_C10[(() => { const v = +i110 || 0; for (let k = 0; k < SP.QUDM_C10.length; k++) if (v <= SP.QUDM_C10[k][0]) return k; return SP.QUDM_C10.length - 1; })()][1];
        const IN = [[{ v: APPN + ' – stormwater drainage calculations (QUDM 2017 / ARR 2019)', s: 't' }], [addr], ['Prepared ' + today + ' with Groundwork v1.0. Check every value before use.'], [],
          ['Input', 'Value', 'Units', 'Notes'],
          ['Design storm AEP', o.aep, '%', SP.aepLabel(o.aep) + ' – ' + (($('dnDevCat') || {}).selectedOptions ? [...$('dnDevCat').selectedOptions].map(x => x.textContent).join('') : '') + ' (QUDM Table 7.3.1)'],
          ['Frequency factor Fy', SP.fyOf(o.aep), '', 'QUDM Table 4.5.2 (log-interpolated for AEPs not tabulated)'],
          ['¹I₁₀ (1 hour, 10% AEP intensity)', A(i110, 2), 'mm/h', 'From the IFD sheet'],
          ['Pervious land', SP.C10_ZERO_NAME[o.land] || o.land, '', 'QUDM Table 4.5.4'],
          ['C10 at fi = 0', c0, '', o.c10p != null ? 'Typed in' : 'QUDM Table 4.5.4 for the land and ¹I₁₀'],
          ...[0.2, 0.4, 0.6, 0.8, 0.9, 1.0].map((fi, k) => ['C10 at fi = ' + fi.toFixed(1), row10[k], '', 'QUDM Table 4.5.3 for ¹I₁₀ = ' + A(i110, 1) + ' mm/h']),
          ['Rainfall uplift (climate change)', o.uplift, '%', 'ARR 2019 Book 1 Chapter 6'],
          ['Kinematic viscosity ν', 1.0e-6, 'm²/s', 'Water at about 20 °C'],
          ['Gravity g', 9.81, 'm/s²', ''],
          ['Default catchment tc', o.tc0 != null ? o.tc0 : 'QUDM Table 4.6.2', 'min', 'Catchments without their own tc'],
          ['Smallest pipe', o.dmin, 'mm', 'QUDM 7.8: 375 mm (300 mm for a single gully connection)'],
          ['Pipe friction', o.fric === 'cw' ? 'Colebrook-White' : 'Manning', '', o.fric === 'cw' ? 'ks by material (mm): ' + SP.PIPE_MAT.map(mt => mt + ' ' + SP.PIPE_KS[mt]).join(', ') : "Manning's n by material (QUDM Table 7.16.3): " + SP.PIPE_MAT.map(mt => mt + ' ' + o.n[mt]).join(', ')],
          ['Freeboard at pits', o.fb * 1000, 'mm', 'QUDM Table 7.16.1'],
          ['Tailwater at the outlet', o.tw != null ? o.tw : 'free outfall', 'm', 'QUDM 7.16.5'],
          ['Grated inlet blockage', o.blk * 100, '%', 'ARR 2019 Book 9 Table 9.5.1 / QUDM Table 7.5.1'],
          ['Ponding depth at sag grates', o.pond, 'm', 'For the grated inlet capacity']];
        const REF = { fy: 'Inputs!$B$7', c: k => 'Inputs!$B$' + (10 + k), up: 'Inputs!$B$17', nu: 'Inputs!$B$18', g: 'Inputs!$B$19' };
        IN.push([], [{ v: 'Method and assumptions', s: 'b' }],
          ['Q = Cy · I · A / 360 (Q m³/s, I mm/h, A ha); Cy = min(1, Fy · C10) (QUDM eq. 4.3); C10 from QUDM Tables 4.5.3 and 4.5.4, linear between the tabulated fractions impervious.'],
          ['Time of concentration: the catchment tc (QUDM Table 4.6.2 standard inlet time when none is given), then the longest path down the network (pipe travel at the design velocity), rounded to the nearest minute and at least 5 min (QUDM 4.6.1, 4.6.2).'],
          ['Partial area check (QUDM 4.7): the impervious part of each catchment alone (C10 = 0.90) at the paved standard inlet time of 5 min; the larger flow is adopted.'],
          ['I from the IFD table at the design tc (log-log between durations, log between AEPs), increased by the uplift (ARR 2019 Book 1 Chapter 6, Book 2).'],
          ['Pipe capacity flowing full by ' + (o.fric === 'cw' ? 'Colebrook-White' : "Manning's equation (QUDM eq. 7.10)") + '; minimum cover along the whole pipe (QUDM Table 7.10.1); grades and velocities to QUDM Tables 7.11.1 and 7.12.1; access chamber spacing to Table 7.6.1.'],
          ['Hydraulic grade line worked up from the outlet (QUDM 7.16): friction loss Sf·L, structure losses ku·Vo²/2g with initial ku from ARR 2019 Book 9 Figure 9.5.14 (or as set on the pit), water surface by QUDM eq. 7.9, freeboard to Table 7.16.1.'],
          ['Inlet capacity of sag grates by ARR 2019 Book 9 eq. 9.5.1 / 9.5.2 (QUDM eq. 7.4 / 7.5) with the blockage above and a 50% clear opening; kerb inlets need the QUDM / manufacturer charts. Bypass is not routed on.'],
          ['ku values are initial estimates; confirm critical networks with the QUDM Appendix 2 (Missouri / Hare) charts or a full model (e.g. DRAINS).'],
          [], [{ v: 'References', s: 'b' }],
          ['Queensland Urban Drainage Manual, 4th edition (2016, published 2017), Institute of Public Works Engineering Australasia Queensland.'],
          ['Ball J, Babister M, Nathan R, Weeks W, Weinmann E, Retallick M, Testoni I (Editors), Australian Rainfall and Runoff: A Guide to Flood Estimation, Commonwealth of Australia (Geoscience Australia), 2019 (version 4.2).']);
        const IF = f ? [[{ v: 'Design rainfall intensities (mm/h)' + (f.kind === 'depth' ? ' – from depths ÷ duration' : ''), s: 't' }], [f.src + (f.label ? ' – ' + f.label : '') + (f.lat != null ? '  (' + f.lat + ', ' + f.lon + ')' : '') + (f.hub ? ' – ' + f.hub.about + (f.hub.datasets ? ': ' + f.hub.datasets : '') + (f.hub.version ? '; Data Hub ' + f.hub.version : '') + (f.hub.at ? ', accessed ' + f.hub.at : '') : '')], ['Uplift is applied in the Pipes sheet, not here.'], [], ['Duration (min)', ...f.aeps.map(a => +a.toFixed(2) + '% AEP')], ...f.durs.map((d, i) => [d, ...f.I[i].map(v => A(v, 2))])] : [[{ v: 'No IFD table loaded: flows are zero. Load one in Settings → Rational method.', s: 'bad' }]];
        const c10f = r => { const D = 'D' + r, c = REF.c; return `IF(${D}<=0.2,${c(0)}+(${c(1)}-${c(0)})*${D}/0.2,IF(${D}<=0.4,${c(1)}+(${c(2)}-${c(1)})*(${D}-0.2)/0.2,IF(${D}<=0.6,${c(2)}+(${c(3)}-${c(2)})*(${D}-0.4)/0.2,IF(${D}<=0.8,${c(3)}+(${c(4)}-${c(3)})*(${D}-0.6)/0.2,IF(${D}<=0.9,${c(4)}+(${c(5)}-${c(4)})*(${D}-0.8)/0.1,${c(5)}+(${c(6)}-${c(5)})*(${D}-0.9)/0.1)))))`; };
        const catRow = new Map(), CR = [['Catchment', 'Area (m²)', 'Area (ha)', 'FI', 'C10', 'Cy', 'C·A (ha)', 'tc (min)', 'tc from', 'Impervious C·A (ha)', 'Inlet pit']]; let rr = 2;
        for (const [id, c] of cm) { const pit = n.pits.find(p => String(p.cat) === id), r0 = pit ? R.pits.get(pit.id) : null, c10 = SP.c10Of(c.fi, i110, c0), cy = Math.min(1, R.fy * c10);
          CR.push([c.name, A(c.area, 1), cell('B' + rr + '/10000', A(c.area / 1e4, 4), 'n4'), A(c.fi, 3), cell(c10f(rr), A(c10, 4), 'n3'), cell('MIN(1,' + REF.fy + '*E' + rr + ')', A(cy, 4), 'n3'), cell('F' + rr + '*C' + rr, A(cy * c.area / 1e4, 5), 'n4'), r0 ? r0.tcOwn : (c.tc || c.tcAuto || o.tc0 || ''), r0 ? r0.tcSrc : '', cell('MIN(1,' + REF.fy + '*0.9)*C' + rr + '*D' + rr, A(Math.min(1, R.fy * 0.9) * c.area / 1e4 * c.fi, 5), 'n4'), pit ? pitName(pit) : '(none)']);
          catRow.set(id, rr); rr++; }
        const K = ['pipe', 'us', 'ds', 'cat', 'ca', 'sca', 'tcc', 'tc', 'tcd', 'I', 'Iu', 'qw', 'scai', 'Ii', 'qi', 'q', 'ql', 'dia', 'mat', 'rough', 'len', 'usil', 'dsil', 'gr', 'cap', 'vf', 'rat', 'v', 'tt', 'cus', 'cds', 'cmin', 'hds', 'hus', 'chk'], col = k => { let i = K.indexOf(k) + 1, s2 = ''; while (i) { const mm = (i - 1) % 26; s2 = String.fromCharCode(65 + mm) + s2; i = Math.floor((i - 1) / 26); } return s2; };
        const PR = [['Pipe', 'US pit', 'DS pit', 'Catchment at US pit', 'C·A at US pit (ha)', 'ΣC·A (ha)', 'Catchment tc (min)', 'tc (min)', 'Design tc (min)', 'I (mm/h)', 'I with uplift (mm/h)', 'Q whole area (m³/s)', 'ΣC·A impervious (ha)', 'I impervious, with uplift (mm/h)', 'Q impervious only (m³/s)', 'Design Q (m³/s)', 'Design Q (L/s)', 'Diameter (mm)', 'Material', o.fric === 'cw' ? 'ks (mm)' : "Manning's n", 'Length (m)', 'US invert (m)', 'DS invert (m)', 'Grade (m/m)', 'Capacity full (m³/s)', 'V full (m/s)', 'Q / capacity', 'V at design flow (m/s)', 'Travel time (min)', 'Cover US (m)', 'Cover DS (m)', 'Least cover along (m)', 'HGL DS (m)', 'HGL US (m)', 'QUDM / ARR checks']];
        const rowOf = new Map(); R.order.forEach((id, i) => rowOf.set(id, i + 2));
        for (const id of R.order) {
          const q = pipeById(id), x = R.pipes.get(id), p = R.pits.get(q.us), a = pitById(q.us), b = pitById(q.ds), r0 = rowOf.get(id), inc = n.pipes.filter(z => z.ds === q.us && rowOf.has(z.id)).map(z => rowOf.get(z.id)), h = H.pipes.get(id);
          const cr = a && a.cat != null ? catRow.get(String(a.cat)) : null, c = k => col(k) + r0, Dm = '(' + c('dia') + '/1000)', Sx = c('gr'), rt = 'SQRT(2*' + REF.g + '*' + Dm + '*' + Sx + ')';
          const vf = o.fric === 'cw' ? 'IF(' + Sx + '>0,-2*' + rt + '*LOG10(' + c('rough') + '/1000/(3.7*' + Dm + ')+2.51*' + REF.nu + '/(' + Dm + '*' + rt + ')),0)' : 'IF(AND(' + Sx + '>0,' + c('rough') + '>0),(' + Dm + '/4)^(2/3)*SQRT(' + Sx + ')/' + c('rough') + ',0)';
          const Ii = x.scai > 0 && x.qImp > 0 ? x.qImp * 360 / x.scai : null, notes = C.pipe.get(id) || [];
          const V = { pipe: (a ? pitName(a) : '?') + ' – ' + (b ? pitName(b) : '?'), us: a ? pitName(a) : '', ds: b ? pitName(b) : '', cat: cr ? CR[cr - 1][0] : '',
            ca: cr ? cell('Catchments!G' + cr, A(p.ca, 5), 'n4') : 0, sca: cell(col('ca') + r0 + inc.map(k => '+' + col('sca') + k).join(''), A(x.sca, 5), 'n4'),
            tcc: cr ? cell('Catchments!H' + cr, p.tcOwn) : '', tc: cell('MAX(0' + (cr ? ',' + c('tcc') : '') + inc.map(k => ',' + col('tc') + k + '+' + col('tt') + k).join('') + ')', A(x.tc, 3), 'n2'), tcd: cell('MAX(5,ROUND(' + c('tc') + ',0))', x.tcR),
            I: x.I != null ? { v: A(x.I, 2), s: 'n2' } : '', Iu: cell(c('I') + '*(1+' + REF.up + '/100)', A(x.Iu, 2), 'n2'), qw: cell(c('sca') + '*' + c('Iu') + '/360', A(x.qFull, 5), 'n4'),
            scai: { v: A(x.scai, 5), s: 'n4' }, Ii: Ii != null ? { v: A(Ii, 2), s: 'n2' } : '', qi: cell(c('scai') + '*N(' + c('Ii') + ')/360', A(x.qImp, 5), 'n4'), q: cell('MAX(' + c('qw') + ',' + c('qi') + ')', A(x.Q, 5), 'n4'), ql: cell(c('q') + '*1000', A(x.Q * 1000, 1), 'n2'),
            dia: q.dia || 375, mat: q.mat || 'RCP', rough: o.fric === 'cw' ? x.ks : { v: x.n, s: 'n3' }, len: A(q.len, 2), usil: A(q.usIL, 3), dsil: A(q.dsIL, 3), gr: cell('IF(' + c('len') + '>0,(' + c('usil') + '-' + c('dsil') + ')/' + c('len') + ',0)', A(x.S, 5), 'n4'),
            cap: cell(vf + '*PI()*' + Dm + '^2/4', A(x.Qcap, 5), 'n4'), vf: cell(vf, A(x.Vf, 3), 'n2'), rat: cell('IF(' + c('cap') + '>0,' + c('q') + '/' + c('cap') + ',0)', A(x.ratio || 0, 4), 'p'),
            v: x.V != null ? { v: A(x.V, 3), s: 'n2' } : '', tt: cell('IF(N(' + c('v') + ')>0,' + c('len') + '/' + c('v') + '/60,0)', A(x.tt, 3), 'n2'), cus: A(q.covUS, 3), cds: A(q.covDS, 3), cmin: q.covLow ? A(q.covLow.c, 3) : '',
            hds: h ? A(h.hDs, 3) : '', hus: h ? A(h.hUs, 3) : '', chk: notes.length ? { v: notes.join('; '), s: 'bad' } : 'OK' };
          PR.push(K.map(k => V[k]));
        }
        const PI = [['Pit', 'Type', 'Size', 'Surface level (m)', 'Invert in (m)', 'Invert out (m)', 'Depth (m)', 'Catchment', 'Own inflow (L/s)', 'Grate capacity (L/s)', 'tc at pit (min)', 'ΣC·A to pit (ha)', 'ku', 'HGL (m)', 'Water surface (m)', 'Freeboard (m)', 'QUDM / ARR checks', 'Easting (MGA)', 'Northing (MGA)']];
        for (const id of R.pitOrder) { const p = pitById(id), x = R.pits.get(id), T = SP.pitType(p.type), c = p.cat != null ? cm.get(String(p.cat)) : null, h = H.pits.get(id), cap = ['FIP', 'GP', 'APG'].includes(T.k) ? SP.grateCap(p.size || T.def, o.pond, 1 - o.blk, T.k !== 'FIP') : null, nt = C.pit.get(id) || [];
          PI.push([pitName(p), T.name, p.size || T.def, A(p.sl, 3), A(p.ilIn, 3), A(p.ilOut, 3), A(p.depth, 3), c ? c.name : '', x.qOwn > 0 ? A(x.qOwn * 1000, 1) : '', cap != null ? A(cap * 1000, 1) : '', A(x.tc, 2), A(x.sca, 5), h && h.ku != null ? A(h.ku, 2) : '', h ? A(h.hgl, 3) : '', h ? A(h.wse, 3) : '', h && h.fb != null ? A(h.fb, 3) : '', nt.length ? { v: nt.join('; '), s: nt.some(t => !/^check the kerb/.test(t)) ? 'bad' : undefined } : 'OK', A(p.x, 3), A(p.y, 3)]); }
        const sheets = [{ name: 'Inputs', rows: IN, head: 4, widths: [38, 18, 9, 100] }, { name: 'IFD', rows: IF, head: f ? 4 : null, widths: [16, ...(f ? f.aeps.map(() => 13) : [])] },
          { name: 'Catchments', rows: CR, head: 0, freeze: 1, widths: [14, 12, 11, 8, 9, 9, 11, 9, 18, 13, 11] }, { name: 'Pits', rows: PI, head: 0, freeze: 1, widths: [10, 30, 16, 12, 12, 12, 10, 12, 11, 11, 11, 12, 8, 10, 11, 10, 60, 14, 14] },
          { name: 'Pipes', rows: PR, head: 0, freeze: 1, widths: K.map(k => k === 'chk' ? 70 : k === 'pipe' ? 16 : 11) }];
        const blob = new Blob([zipStore(SP.xlsxFiles(sheets).map(x => x))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const fn = 'Groundwork drainage calcs' + (addr ? ' – ' + addr.replace(/[\\/:*?"<>|]+/g, ' ').trim() : '') + '.xlsx';
        download(blob, fn);
        setStatus('Drainage calculations saved: ' + fn + ' (' + R.order.length + ' pipes, ' + cm.size + ' catchments' + (f ? '' : ' – no IFD table, so the flows are zero') + (C.all.length ? '; ' + C.all.length + ' QUDM / ARR checks flagged' : '') + ').', f && !C.all.length ? 'ok' : 'warn');
        return { sheets, R };
      }
      window.__drnXls = drnXls;
      if ($('dDrnXls')) $('dDrnXls').onclick = () => drnXls();
      // DRAINS import XML: the network and the catchments on its inlet pits (EIA and PA from the fraction impervious)
      async function drnDrains() {
        const n = N(); if (!n.pits.length) { setStatus('Draw the pits and pipes first (Drainage → Pits and pipes).', 'warn'); return; }
        await ensureCats(); drnCompute(); const o = ratOpt(), cm = catsMap(), val = id => (($(id) || {}).value || '').trim();
        const pitMap = p => /^(KIP|KIL)$/.test(p.type) ? { family: val('dxFamK') || 'IPWEA Field Inlets', size: val('dxSizeK') || 'IPWEA Type 1 900x900' } : { family: val('dxFamF') || 'IPWEA Field Inlets', size: val('dxSizeF') || 'IPWEA Type 1 900x900' };
        const net = { pits: n.pits.map(p => Object.assign({}, p, { name: pitName(p) })), pipes: n.pipes.map(q => Object.assign({}, q, { n: SP.pipeFric(q, o).n })) };
        const tcPa = parseFloat(val('dxTcPa')), r = SP.drainsXml(net, cm, { tc0: o.tc0, tcPa: isFinite(tcPa) && tcPa > 0 ? tcPa : null, typeConc: val('dxTypeC'), typePlas: val('dxTypeP'), pitMap, pond: num('dxPond', 0.15), safeMinor: num('dxSafeMin', 0.15), safeMajor: num('dxSafeMaj', 0.3), desc: 'Stormwater network exported from Groundwork' + ((state.model && state.model.rec && state.model.rec.address) ? ' - ' + state.model.rec.address : '') });
        const inlNoCat = n.pits.filter(p => isInlet(p) && p.cat == null).map(pitName), loose = [...cm.keys()].filter(id => !n.pits.some(p => String(p.cat) === id)).length;
        const addr = (state.model && state.model.rec && state.model.rec.address) || '', fn = 'Groundwork DRAINS import' + (addr ? ' – ' + addr.replace(/[\\/:*?"<>|]+/g, ' ').trim() : '') + '.xml';
        download(new Blob([r.text], { type: 'application/xml' }), fn);
        setStatus('DRAINS XML saved (this export is still being developed and may not work yet): ' + fn + ' – ' + r.counts.nodes + ' nodes (' + r.counts.sag + ' sag pits), ' + r.counts.pipes + ' pipes, ' + r.counts.catchments + ' catchments (EIA and PA from FI). In DRAINS: File → Import XML into a new or empty model (importing never deletes or replaces anything already there).' + (inlNoCat.length ? ' Inlet pits with no catchment: ' + inlNoCat.join(', ') + '.' : '') + (loose ? ' ' + loose + ' catchment' + (loose > 1 ? 's are' : ' is') + ' not on any pit, so left out.' : '') + (r.warn.length ? ' Check: ' + r.warn.slice(0, 4).join('; ') + (r.warn.length > 4 ? ' …' : '') + '.' : ''), r.warn.length || inlNoCat.length ? 'warn' : 'ok');
        return r;
      }
      window.__drnDrains = drnDrains;
      // ---- Civil 3D: the network as LandXML, which Civil 3D imports as a pipe network
      function drnLandXml() {
        const n = N(); if (!n.pipes.length) { setStatus('Draw the pits and pipes first (Drainage → Pits and pipes).', 'warn'); return null; }
        drnCompute();
        const net = { pits: n.pits.map(p => Object.assign({}, p, { name: pitName(p) })), pipes: n.pipes };
        const cs = $('dxfCoords') ? $('dxfCoords').value : 'mga', lov = cs !== 'mga' ? (state.ovs || []).find(v => String(v.id) === cs && v.T) : null;   // the same coordinates as the DXF (Export → DXF → Coordinates)
        const wk = state.model && state.model.subject && state.model.subject.wkid; let xy = null, zone = wk ? wk - 7800 : null, how = 'MGA zone ' + zone + ' (GDA2020) coordinates';
        if (lov) { if (Math.abs(lov.T.s - 1) < 0.05) { xy = (x, y) => SP.ovToLocal(lov.T, x, y); zone = null; how = 'the local coordinates of ' + (lov.name || 'the overlay'); } else how += ' (the overlay chosen for the DXF is not drawn in metres)'; }
        const addr = (state.model && state.model.rec && state.model.rec.address) || '', r = SP.landxmlPipes(net, { xy, zone, project: addr || 'Groundwork', network: 'SW' });
        const fn = 'Groundwork_C3D_pipes' + (addr ? '_' + addr.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') : '') + '.xml';
        download(new Blob([r.text], { type: 'application/xml' }), fn);
        const ren = net.pits.filter(p => r.names.get(p.id) && r.names.get(p.id) !== p.name).map(p => p.name + ' → ' + r.names.get(p.id));
        setStatus('Civil 3D pipe network saved (this export is still being developed and may not work yet): ' + fn + ' – ' + r.counts.structs + ' structures, ' + r.counts.pipes + ' pipes, in ' + how + '. In Civil 3D: Insert → LandXML (set the parts list in the LandXML settings first).' + (ren.length ? ' Renamed for Civil 3D: ' + ren.slice(0, 6).join(', ') + (ren.length > 6 ? ' …' : '') + '.' : '') + (r.warn.length ? ' Check: ' + r.warn.slice(0, 4).join('; ') + (r.warn.length > 4 ? ' …' : '') + '.' : ''), r.warn.length ? 'warn' : 'ok');
        return r;
      }
      window.__drnLandXml = drnLandXml;
      if ($('dDrnLxml')) $('dDrnLxml').onclick = () => drnLandXml();
      if ($('dDrnXml')) $('dDrnXml').onclick = () => drnDrains();
      // ---- the section window: existing and design ground, the cut and fill between them, lot boundaries; hover for levels, Measure for distances and grades
      // ---- design surface, cross sections and cut / fill
      if (!state.sections) state.sections = []; if (state.design === undefined) state.design = null;
      const desIv = g => { const r = (g.zmax - g.zmin) || 1; return r <= 2 ? 0.1 : r <= 6 ? 0.25 : r <= 20 ? 0.5 : 1; };
      function designUi() {
        const box = $('desInfo'); if (!box) return; const d = state.design;
        box.textContent = d ? d.name + ' – from its ' + (d.src === 'faces' ? (d.grid.tris || '') + ' 3D faces (a TIN, every face kept, trimmed to a shrink-wrap round them' + (d.grid.filled ? '; gaps inside filled' : '') + ')' : 'contour lines') + (d.crsLabel ? ', read in ' + d.crsLabel : '') + ', levels ' + d.grid.zmin.toFixed(2) + ' to ' + d.grid.zmax.toFixed(2) + ' m.' : 'No design surface yet: import a design DXF or DWG (3D faces, in the local survey coordinates unless set otherwise below).';
        const cs = $('desCrs'); if (cs) { const P = state.model ? (SP.crsOfEpsg(state.model.subject.wkid) || { d: '20', z: state.model.subject.wkid % 100 }) : { d: '20', z: 56 }, want = ['local', 'mga'].concat(['20', '94'].flatMap(dd => [56, 55, 54].map(z => dd + '/' + z)).filter(k => { const mm = k.split('/'); return !SP.crsSame({ d: mm[0], z: +mm[1] }, P); })).concat(['fit']);
          if (cs.dataset.k !== want.join() + !!window.__desCrsName) { cs.innerHTML = ''; for (const k of want) { const o = document.createElement('option'); o.value = k; o.textContent = k === 'local' ? 'Local survey coordinates (the survey plan\'s)' : k === 'fit' ? 'As placed on the plan (fitted like an overlay)' : window.__desCrsName ? window.__desCrsName(k) : k; cs.appendChild(o); } cs.dataset.k = want.join() + !!window.__desCrsName; }
          cs.value = state.desCrs || 'local'; }
        if ($('desClr')) $('desClr').disabled = !d; if ($('desShow')) { $('desShow').disabled = !d; $('desShow').checked = !d || d.show !== false; }
      }
      window.__designUi = designUi;
      async function setDesignFromOv(ov, opt) {   // the design surface: 3D faces read in the local survey coordinates by default (Settings → Contours → Design surface coordinates)
        const m = state.model; if (!ov || !ov.doc || ov.doc.type !== 'dxf' || !m) return false; opt = opt || {};
        const t = ov.doc._txt, nf = t ? (t.match(/(^|\n)[ \t]*0[ \t]*\r?\n[ \t]*3DFACE[ \t]*\r?(?=\n|$)/g) || []).length : 0;
        if (!ov.T0 && ov.T) ov.T0 = Object.assign({}, ov.T);
        const crsK = state.desCrs || 'local', tr = window.__desTransform ? window.__desTransform(ov, crsK) : { T: ov.T, fn: null, label: 'where it was placed' };
        const T0 = ov.T; if (tr.T) { ov.T = Object.assign({}, tr.T); ov._vis = null; }   // the overlay's linework goes where the surface is
        showLoading('Building the design surface…'); await new Promise(r => setTimeout(r, 20));
        try {
          let g, src;
          if (nf >= 3) { g = SP.surfTinDxf(t, null, tr.fn || ov.T, { trim: true }); src = 'faces'; }
          else { const sc = SP.ovSiteCont(m, ov); const feats = sc && sc.feats ? sc.feats.filter(f => f.imported) : []; if (!feats.length) throw new Error('it has no 3D faces and no contour lines at their levels'); g = SP.contGrid(feats, sc.covers, sc.interval); src = 'contours'; ov.contShow = false; ov._vis = null; }
          let x = 0, y = 0, n = 0; for (const r of m.subject.rings) for (const p of r) { x += p[0]; y += p[1]; n++; }
          const gc = SP.gridCrop(g, [x / n - 2500, y / n - 2500, x / n + 2500, y / n + 2500]); if (!gc || !gc.n) throw new Error('read in ' + tr.label + ', it is not near the site – choose its coordinates in Settings → Contours → Design surface coordinates');
          gc.tris = g.tris; window.__undoPush(); for (const v of state.ovs) if (v !== ov) delete v.isDesign; ov.isDesign = true;
          gc.id = 'dg' + Date.now().toString(36); (window.__designKeep = window.__designKeep || {})[gc.id] = gc; if (state.design) window.__designKeep[state.design.grid.id || (state.design.grid.id = 'dg0')] = state.design.grid;
          state.design = { name: ov.name || 'Design', ovId: ov.id, src, grid: gc, show: true, iv: desIv(gc), crs: crsK, crsLabel: tr.label }; state.cutfill = null;
          designUi(); renderSoon('Drawing the design contours…'); if (window.__earthPlanAuto && !opt.quiet) setTimeout(() => window.__earthPlanAuto('design surface'), 50);
          setStatus('Design surface from ' + (ov.name || 'the DXF') + ': ' + (src === 'faces' ? nf.toLocaleString('en-AU') + ' 3D faces (a TIN, shrink-wrapped)' : 'no 3D faces, so its contour lines') + ', read in ' + tr.label + ', levels ' + gc.zmin.toFixed(2) + ' to ' + gc.zmax.toFixed(2) + ' m.' + (tr.warn ? ' ' + tr.warn : opt.quiet ? '' : ' Its contours are drawn in brown; use Cross section and Cut / fill to compare it with the existing ground. If it does not line up, change Settings → Contours → Design surface coordinates.'), tr.warn ? 'warn' : 'ok');
          return true;
        } catch (e) { ov.T = T0; ov._vis = null; renderSoon(); setStatus('That DXF could not be used as the design surface: ' + (e.message || e) + '. It stays on the plan as an overlay.', 'warn'); return false; } finally { hideLoading(); }
      }
      window.__setDesignFromOv = setDesignFromOv;
      if ($('desImp')) $('desImp').onclick = () => { if (!state.model || state.model.locality) { setStatus('Draw a site plan first (search an address).', 'warn'); return; } $('desFile').value = ''; $('desFile').click(); };
      if ($('desFile')) $('desFile').addEventListener('change', async () => { const f = $('desFile').files && $('desFile').files[0]; if (!f) return; if (!/\.(dxf|dwg)$/i.test(f.name)) { setStatus('The design surface has to come from a DXF or DWG.', 'warn'); return; } if (window.__importFile) await window.__importFile(f, null, { design: true }); });
      if ($('desClr')) $('desClr').onclick = () => { if (!state.design) return; window.__undoPush(); (window.__designKeep = window.__designKeep || {})[state.design.grid.id || (state.design.grid.id = 'dg0')] = state.design.grid; const v = state.ovs.find(o => o.id === state.design.ovId); if (v) { delete v.isDesign; v.contShow = true; v._vis = null; } state.design = null; state.cutfill = null; designUi(); renderSoon(); setStatus('Design surface removed (its DXF stays on the plan as an overlay).', 'ok'); };
      if ($('desCrs')) $('desCrs').onchange = async () => { state.desCrs = $('desCrs').value; if (!state.design) { setStatus('A design surface imported from now on is read in ' + (window.__desCrsName ? window.__desCrsName(state.desCrs) : state.desCrs) + '.', 'ok'); return; }
        const ov = state.ovs.find(v => v.id === state.design.ovId), prev = state.design.crs || 'local'; if (!ov) { state.desCrs = prev; setStatus('The design surface\'s DXF is no longer on the plan, so it cannot be read again in other coordinates: import it again.', 'warn'); designUi(); return; } if (!(await setDesignFromOv(ov))) { state.desCrs = prev; designUi(); } };
      if ($('desShow')) $('desShow').onchange = () => { if (!state.design) return; state.design.show = $('desShow').checked; renderSoon(); };
      window.__designSave = () => { const d = state.design; if (!d) return null; const g = d.grid, Z = new Uint8Array(g.Z.buffer, g.Z.byteOffset, g.Z.byteLength); let s = ''; for (let i = 0; i < Z.length; i += 0x8000) s += String.fromCharCode.apply(null, Z.subarray(i, i + 0x8000));
        return { name: d.name, ovId: d.ovId, src: d.src, show: d.show !== false, iv: d.iv, crs: state.desCrs || 'local', crsLabel: d.crsLabel || null, tris: g.tris || null, g: { x0: g.x0, y0: g.y0, cx: g.cx, cy: g.cy, W: g.W, H: g.H, z: btoa(s) } }; };
      window.__designLoad = o => { state.cutfill = null; if (!o || !o.g) { state.design = null; designUi(); return; } const bin = atob(o.g.z), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        const g = SP.gridStats ? SP.gridStats({ x0: o.g.x0, y0: o.g.y0, cx: o.g.cx, cy: o.g.cy, W: o.g.W, H: o.g.H, Z: new Float32Array(u.buffer) }) : null; if (g) g.tris = o.tris; state.desCrs = o.crs || 'local'; state.design = g ? { name: o.name, ovId: o.ovId, src: o.src, show: o.show !== false, iv: o.iv || desIv(g), grid: g, crs: state.desCrs, crsLabel: o.crsLabel || null } : null; designUi(); };
      designUi();
      // cross sections: drawn with the Cross section tool (two clicks), kept on the plan as A–A, B–B …; click one to open it, right-click for more
      const secName = () => { const used = new Set(state.sections.map(s => s.name)); for (let i = 0; i < 702; i++) { const nm = i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + i % 26); if (!used.has(nm)) return nm; } return 'S' + state.sections.length; };
      function openSection(id) {
        const sec = state.sections.find(s => s.id === id), m = state.model; if (!sec || !m) return;
        const SL = window.__surfOpts && window.__surfOpts(); if (SL) SP.applySurfaces(m, SL);
        const prof = SP.sectionProfile(m, SL || [], window.__desEff() ? window.__desEff().grid : null, SP.secPath(sec));
        if (!prof.pts.some(p => p[1] != null)) { setStatus('There are no existing levels along section ' + sec.name + ', so its sheet is empty.', 'warn'); return; }
        state.sheet = window.__secPageOf(state.sections.indexOf(sec)); state.selSec = null; state.selNote = null; if (window.__setTool) window.__setTool(null); renderSoon('Drawing section ' + sec.name + '…');
      }
      window.__xsecOpen = openSection;
      window.__xsecAdd = pts => {
        if (!pts || pts.length < 2) { setStatus('A section line needs at least two points.', 'warn'); return; } const P = pts.map(q => q.map(v => +v.toFixed(3))); if (SP.pathLen(P) < 0.5) { setStatus('Draw a longer section line.', 'warn'); return; }
        const a = P[0], b = P[P.length - 1], keep = !!state.tool;   // still drawing sections: the new one is not selected (the next click starts another)
        window.__undoPush(); const sec = { id: 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: secName(), a: a.slice(), b: b.slice(), pts: P, on: state.lay || 0 }; state.sections.push(sec); if (!keep) state.selSec = sec.id; renderSoon();
        // stay on the plan; open the Sheets panel so the new (or updated) section sheet can be seen, and mark its row for a moment
        const idx = state.sections.indexOf(sec), pg = window.__secPageOf(idx), no = window.__sheetDwg(pg), fresh = idx % SP.SEC_PER_SHEET === 0, pn = pg - state.details.length;
        state._freshSheet = pg; setTimeout(() => { if (state._freshSheet === pg) { state._freshSheet = null; const r = document.querySelector('#sheetList .sheetRow.fresh'); if (r) r.classList.remove('fresh'); } }, 4000);
        if (window.__wsOpenPane) window.__wsOpenPane('sheets');
        setStatus('Section ' + sec.name + ' (' + SP.pathLen(P).toFixed(1) + ' m' + (P.length > 2 ? ', ' + (P.length - 2) + ' bend' + (P.length > 3 ? 's' : '') : '') + ') drawn' + (fresh ? ' on a new sheet, ' : ' on ') + no + ' (Sections – Sheet ' + pn + ' in Sheets). ' + (keep ? 'Click to start the next section line, or press Esc to stop drawing sections.' : 'Pick its sheet in Sheets, or double-click the line, to see it.'), 'ok');
      };
      const secDelete = id => { const s = state.sections.find(x => x.id === id); if (!s) return; window.__undoPush(); state.sections = state.sections.filter(x => x.id !== id); if (state.selSec === id) state.selSec = null; renderSoon(); setStatus('Section ' + s.name + ' deleted. Ctrl + Z brings it back.', 'ok'); };
      // click a section line to select it (its ends get handles): drag an end to stretch or swing it, drag the line to move it; its sheet follows. Double-click it to go to its sheet
      { let sd = null; const svgOf = () => plan.querySelector('svg'), sp = (svg, e) => { const m = svg.getScreenCTM(), pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(m.inverse()); return [q.x, q.y]; };
        const pan = () => [+$('panx').value || 0, -(+$('pany').value || 0)], toG = q => SP.sheetToGround(state.model, { pan: pan() }, q[0], q[1]), tfS = () => SP.makeTransform(Object.assign({}, state.model.plan, { panX: pan()[0], panY: pan()[1] }));
        const preview = (svg, G) => { let g = svg.querySelector('#xsPrev'); if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.id = 'xsPrev'; g.setAttribute('pointer-events', 'none'); svg.appendChild(g); } const tf = tfS(), T = G.map(q => tf(q[0], q[1]));
          g.innerHTML = `<path d="${T.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(2) + ' ' + q[1].toFixed(2)).join('')}" fill="none" stroke="#2b7cff" stroke-width="0.6" stroke-dasharray="3 1.5"/>` + T.map(q => `<circle cx="${q[0].toFixed(2)}" cy="${q[1].toFixed(2)}" r="1.5" fill="#2b7cff"/>`).join(''); };
        plan.addEventListener('pointerdown', e => { if (e.button || state.tool || state.sheet > 0) return; const t = e.target.closest && e.target.closest('.xsh, .xsl'); if (!t) { if (state.selSec) { state.selSec = null; renderSoon(); } return; }
          e.preventDefault(); e.stopImmediatePropagation(); const s = state.sections.find(x => x.id === t.dataset.id), svg = svgOf(); if (!s || !svg) return;
          if (state.selSec !== s.id) { state.selSec = s.id; renderSoon(); setStatus('Section ' + s.name + ' selected: drag a vertex to move it (an end stretches or swings the line), drag the line to move it all (its sheet follows). Double-click it, or right-click → Go to its sheet, to see the section. Delete removes it.', 'ok'); }
          sd = { id: s.id, end: t.classList.contains('xsh') ? +t.dataset.end : null, g0: toG(sp(svg, e)), G: SP.secPath(s).map(q => q.slice()), moved: false, x: e.clientX, y: e.clientY, pid: e.pointerId }; }, true);
        plan.addEventListener('pointermove', e => { if (!sd) return; const svg = svgOf(); if (!svg) return; if (!sd.moved && Math.hypot(e.clientX - sd.x, e.clientY - sd.y) < 4) return; if (!sd.moved) { try { plan.setPointerCapture(sd.pid); } catch (_) { /* ignore */ } } sd.moved = true; e.preventDefault(); e.stopImmediatePropagation();
          const g = toG(sp(svg, e)), dx = g[0] - sd.g0[0], dy = g[1] - sd.g0[1], G = sd.G.map(q => q.slice());
          if (sd.end != null) { let m = [g[0], g[1]]; const nb = sd.end > 0 ? G[sd.end - 1] : G[1];
            if (e.shiftKey && nb) { const th = state.model.plan.theta, ang = Math.atan2(m[1] - nb[1], m[0] - nb[0]) - th, st = Math.PI / 12, an = Math.round(ang / st) * st + th, L = Math.hypot(m[0] - nb[0], m[1] - nb[1]); m = [nb[0] + L * Math.cos(an), nb[1] + L * Math.sin(an)]; }   // Shift: in 15° steps to the sheet from the next vertex
            G[sd.end] = m; } else for (const q of G) { q[0] += dx; q[1] += dy; }
          sd.nG = G; preview(svg, G); setStatus('Section ' + (state.sections.find(x => x.id === sd.id) || {}).name + ': ' + SP.pathLen(G).toFixed(2) + ' m long' + (sd.end != null ? ' (hold Shift for 15° steps)' : ''), ''); }, true);
        const end = e => { if (!sd) return; const d = sd; sd = null; if (!d.moved || !d.nG) return; e.preventDefault(); const s = state.sections.find(x => x.id === d.id); if (!s) return;
          if (SP.pathLen(d.nG) < 0.5) { setStatus('A section line needs to be longer than that.', 'warn'); renderSoon(); return; }
          window.__undoPush(); s.pts = d.nG.map(q => q.map(v => +v.toFixed(3))); s.a = s.pts[0].slice(); s.b = s.pts[s.pts.length - 1].slice(); renderSoon(); setStatus('Section ' + s.name + ' ' + (d.end != null ? 'reshaped' : 'moved') + ': now ' + SP.pathLen(s.pts).toFixed(2) + ' m long. Its sheet has been updated. Ctrl + Z undoes it.', 'ok'); };
        plan.addEventListener('pointerup', end, true); plan.addEventListener('pointercancel', () => { sd = null; renderSoon(); }, true);
        plan.addEventListener('dblclick', e => { if (state.tool || state.sheet > 0) return; const t = e.target.closest && e.target.closest('.xsl, .xsh'); if (!t) return; e.preventDefault(); e.stopImmediatePropagation(); openSection(t.dataset.id); }, true); }
      plan.addEventListener('contextmenu', e => { const t = e.target.closest && e.target.closest('.xsl'); if (!t || state.tool || !window.__cmShow) return; e.preventDefault(); e.stopImmediatePropagation(); const id = t.dataset.id, s = state.sections.find(x => x.id === id); if (!s) return; state.selSec = id; renderSoon();
        window.__cmShow(e.clientX, e.clientY, [{ head: 'Section ' + s.name }, { label: 'Go to its sheet', fn: () => openSection(id) }, { label: 'Reverse its direction', fn: () => { window.__undoPush(); [s.a, s.b] = [s.b, s.a]; if (Array.isArray(s.pts)) s.pts.reverse(); renderSoon(); } }, '-', { label: 'Delete section (and its sheet)', key: 'Del', fn: () => secDelete(id) }]); }, true);
      document.addEventListener('keydown', e => { if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || !state.selSec || state.tool) return; if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); secDelete(state.selSec); } else if (e.key === 'Escape') { state.selSec = null; renderSoon(); } }, true);
      // section sheets: point at the drawing to read the chainage and levels; click two points to measure between them (snapping to the surface lines); Esc clears
      (function () {
        let mp = [], forSvg = null;
        const lvAt = (P, ch, k) => { if (!P.length) return null; if (ch <= P[0][0]) return P[0][k]; if (ch >= P[P.length - 1][0]) return P[P.length - 1][k]; let lo = 0, hi = P.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m][0] <= ch) lo = m; else hi = m; } const a = P[lo], b = P[hi]; if (a[k] == null || b[k] == null) return a[k] == null ? b[k] : a[k]; return a[k] + (b[k] - a[k]) * (ch - a[0]) / ((b[0] - a[0]) || 1); };
        const at = e => { const svg = plan.querySelector('svg'), Ms = state._secMap; if (!svg || !Ms || !Ms.length || !window.__secOf || !window.__secOf(state.sheet)) return null; const ctm = svg.getScreenCTM(); if (!ctm) return null; const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(ctm.inverse());
          const M = Ms.find(M => { const c = (q.x - M.X0) / M.kx; return c >= 0 && c <= M.L && q.y >= M.Yt - 4 && q.y <= M.Yb + 1; }); if (!M) return null;   // the section under the pointer
          const ch = (q.x - M.X0) / M.kx; let z = M.zDat + (M.Yb - q.y) / M.kz, snap = 0;
          for (const k of M.des ? [1, 2] : [1]) { const v = lvAt(M.pts, ch, k); if (v == null) continue; const d = Math.abs((M.Yb - (v - M.zDat) * M.kz) - q.y); if (d < 2.5 && (!snap || d < snap.d)) snap = { d, z: v, k }; }
          if (snap) z = snap.z; return { svg, M, ch, z, snap: snap ? snap.k : 0, ze: lvAt(M.pts, ch, 1), zd: M.des ? lvAt(M.pts, ch, 2) : null }; };
        const X = (M, c) => M.X0 + c * M.kx, Y = (M, z) => M.Yb - (z - M.zDat) * M.kz, f = v => v.toFixed(2);
        const read = (a, b) => { const dh = Math.abs(b.ch - a.ch), dv = b.z - a.z, g = dh > 0 ? dv / dh : 0; return 'Horizontal ' + dh.toFixed(3) + ' m · vertical ' + (dv >= 0 ? '+' : '') + dv.toFixed(3) + ' m · grade ' + (g * 100).toFixed(2) + '%' + (Math.abs(g) > 1e-6 ? ' (1 in ' + Math.abs(1 / g).toFixed(1) + ')' : '') + ' · slope length ' + Math.hypot(dh, dv).toFixed(3) + ' m'; };
        const draw = (h) => { const svg = plan.querySelector('svg'); if (!svg || !state._secMap) return; if (forSvg !== svg) { mp = mp.length && forSvg && forSvg.isConnected ? mp : []; forSvg = svg; }
          const M = (h && h.M) || (mp[0] && mp[0].M); if (!M) { const g0 = svg.querySelector('#secMeas'); if (g0) g0.innerHTML = ''; return; }
          let g = svg.querySelector('#secMeas'); if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.id = 'secMeas'; g.setAttribute('pointer-events', 'none'); svg.appendChild(g); }
          let o = ''; if (h) o += `<line x1="${f(X(M, h.ch))}" y1="${f(M.Yt)}" x2="${f(X(M, h.ch))}" y2="${f(M.Yb)}" stroke="#2b7cff" stroke-width="0.25" stroke-dasharray="1.5 1"/>` + (h.snap ? `<circle cx="${f(X(M, h.ch))}" cy="${f(Y(M, h.z))}" r="0.9" fill="#2b7cff"/>` : '');
          for (const p of mp) if (p.M === M) o += `<circle cx="${f(X(M, p.ch))}" cy="${f(Y(M, p.z))}" r="1.1" fill="#2b7cff"/>`;
          const B = mp.length === 2 ? mp[1] : mp.length === 1 && h ? h : null; if (B && mp.length && mp[0].M === M && (B.M || M) === M) { const A = mp[0]; o += `<line x1="${f(X(M, A.ch))}" y1="${f(Y(M, A.z))}" x2="${f(X(M, B.ch))}" y2="${f(Y(M, B.z))}" stroke="#2b7cff" stroke-width="0.4"/><path d="M${f(X(M, A.ch))} ${f(Y(M, A.z))}H${f(X(M, B.ch))}V${f(Y(M, B.z))}" fill="none" stroke="#2b7cff" stroke-width="0.25" stroke-dasharray="1.2 0.8"/>`
            + `<text x="${f((X(M, A.ch) + X(M, B.ch)) / 2)}" y="${f(Y(M, A.z) + 3.4)}" text-anchor="middle" font-size="2.6" font-weight="700" fill="#2b7cff" stroke="#fff" stroke-width="0.6" paint-order="stroke">${Math.abs(B.ch - A.ch).toFixed(2)} m</text><text x="${f(X(M, B.ch) + 1.4)}" y="${f((Y(M, A.z) + Y(M, B.z)) / 2)}" font-size="2.6" font-weight="700" fill="#2b7cff" stroke="#fff" stroke-width="0.6" paint-order="stroke">${(B.z - A.z >= 0 ? '+' : '') + (B.z - A.z).toFixed(3)} m</text>`; }
          g.innerHTML = o; };
        plan.addEventListener('contextmenu', e => { const h = at(e); if (!h || !h.M.paves || !h.M.paves.length || !window.__cmShow) return; const zd = h.zd; if (zd == null) return; const q = (() => { const svg = h.svg, ctm = svg.getScreenCTM(), pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(ctm.inverse()); })();
          const zq = h.M.zDat + (h.M.Yb - q.y) / h.M.kz, v = h.M.paves.find(v2 => h.ch >= v2.c0 && h.ch <= v2.c1 && zq <= zd + 0.25 && zq >= zd - v2.d - 0.25); if (!v) return; e.preventDefault(); e.stopImmediatePropagation();
          window.__cmShow(e.clientX, e.clientY, [{ head: 'Design pavement – ' + Math.round(v.d * 1000) + ' mm deep' }, { label: 'Pavement depth…', fn: () => window.__paveDepth(v.id) }]); }, true);
        plan.addEventListener('pointermove', e => { const h = at(e); if (!state._secMap || !window.__secOf || !window.__secOf(state.sheet)) return; if (!h) { draw(null); return; }
          draw(h); setStatus(mp.length === 1 && mp[0].M === h.M ? read(mp[0], h) : 'Chainage ' + h.ch.toFixed(2) + ' m · existing ' + (h.ze == null ? '–' : h.ze.toFixed(3)) + (h.zd != null ? ' · design ' + h.zd.toFixed(3) + (h.ze != null ? ' · ' + (h.zd >= h.ze ? 'fill ' : 'cut ') + Math.abs(h.zd - h.ze).toFixed(3) + ' m' : '') : '') + (h.snap ? '' : ' · pointer RL ' + h.z.toFixed(3)) + '  (click two points to measure)', ''); });
        plan.addEventListener('pointerdown', e => { if (e.button) return; const h = at(e); if (!h) return; e.preventDefault(); if (mp.length >= 2 || (mp.length && mp[0].M !== h.M)) mp = []; mp.push({ ch: h.ch, z: h.z, M: h.M }); draw(h); if (mp.length === 2) setStatus(read(mp[0], mp[1]), 'ok'); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && mp.length && state._secMap) { mp = []; draw(null); setStatus('', ''); } });
      })();
      // the long section sheets: drag a line's callout (DESIGN SURFACE, EXISTING SURFACE, the HGL) to move its box; drag the dot at the end of its leader to slide it along its line; right-click to put it back
      (function () {
        let dg = null;
        const entry = k => { const id = String(k).split('|')[0]; return (state.drnLs || []).find(x => x.id === id) || null; };
        const toSvg = (svg, e) => { const m = svg.getScreenCTM(); if (!m) return null; const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(m.inverse()); return [q.x, q.y]; };
        const segs = s => String(s || '').split('|').map(t => t.trim().split(/\s+/).filter(Boolean).map(p => p.split(',').map(Number)).filter(p => p.length === 2 && p.every(isFinite))).filter(a => a.length);
        const onLine = (S, x) => { for (const P of S) for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; if (x >= Math.min(a[0], b[0]) - 1e-6 && x <= Math.max(a[0], b[0]) + 1e-6) { const t = (x - a[0]) / ((b[0] - a[0]) || 1); return [x, a[1] + (b[1] - a[1]) * t]; } }
          let best = null; for (const P of S) for (const p of [P[0], P[P.length - 1]]) if (!best || Math.abs(p[0] - x) < Math.abs(best[0] - x)) best = p; return best; };   // past the ends of the line (or in a gap): the nearest end
        const leader = (px, py, x, y, w) => { const left = x + w / 2 >= px, ex = left ? x : x + w, sx = left ? ex - 6 : ex + 6; return 'M' + px.toFixed(2) + ' ' + py.toFixed(2) + 'L' + sx.toFixed(2) + ' ' + y.toFixed(2) + 'H' + ex.toFixed(2); };
        plan.addEventListener('pointerdown', e => {
          const g = e.target.closest && e.target.closest('.lsco[data-k]'); if (!g || e.button || state.busy || state.tool) return;
          const svg = g.ownerSVGElement, s0 = svg && toSvg(svg, e); if (!s0) return; e.preventDefault(); e.stopImmediatePropagation();
          const n = k => +g.dataset[k], tip = !!e.target.closest('.lsct');
          dg = { g, svg, s0, tip, px: n('px'), py: n('py'), x: n('x'), y: n('y'), w: n('w'), nx: n('px'), ny: n('py'), dx: 0, dy: 0, S: tip ? segs(g.dataset.line) : null, moved: false };
          try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
          g.classList.add('drag');
        }, true);
        plan.addEventListener('pointermove', e => {
          if (!dg) return; const s1 = toSvg(dg.svg, e); if (!s1) return; let dx = s1[0] - dg.s0[0], dy = s1[1] - dg.s0[1]; if (Math.abs(dx) + Math.abs(dy) > 0.4) dg.moved = true; if (!dg.moved) return;
          const ld = dg.g.querySelector('.lscl'), tp = dg.g.querySelector('.lsct');
          if (dg.tip) { const q = dg.S && dg.S.length ? onLine(dg.S, dg.px + dx) : null; if (!q) return; dg.nx = q[0]; dg.ny = q[1]; ld.setAttribute('d', leader(dg.nx, dg.ny, dg.x, dg.y, dg.w)); if (tp) { tp.setAttribute('cx', dg.nx.toFixed(2)); tp.setAttribute('cy', dg.ny.toFixed(2)); } return; }
          const vb = dg.svg.viewBox.baseVal; dx = Math.min(Math.max(dx, vb.x + 2 - dg.x), vb.x + vb.width - 2 - dg.w - dg.x); dy = Math.min(Math.max(dy, vb.y + 4 - dg.y), vb.y + vb.height - 4 - dg.y); dg.dx = dx; dg.dy = dy;
          dg.g.querySelector('.lscb').setAttribute('transform', 'translate(' + dx.toFixed(2) + ' ' + dy.toFixed(2) + ')'); ld.setAttribute('d', leader(dg.px, dg.py, dg.x + dx, dg.y + dy, dg.w));
        });
        const end = () => {
          if (!dg) return; const q = dg; dg = null; q.g.classList.remove('drag'); if (!q.moved) return;
          const k = q.g.dataset.k, kd = k.split('|')[1], E = entry(k); if (!E) { renderSoon(); return; } if (window.__undoPush) window.__undoPush();
          const co = Object.assign({}, E.co), cur = Object.assign({}, co[kd]), r2 = v => Math.round(v * 100) / 100;
          if (q.tip) { const kx = +q.g.dataset.kx; if (!(kx > 0)) return; cur.c = Math.round((q.nx - +q.g.dataset.x0) / kx * 1000) / 1000; }
          else { const d0 = Array.isArray(cur.d) ? cur.d : [0, 0]; cur.d = [r2(d0[0] + q.dx), r2(d0[1] + q.dy)]; }
          co[kd] = cur; E.co = co; renderSoon(); setStatus(q.tip ? 'Leader moved along the line. Right-click the callout to put it back.' : 'Callout moved. Right-click it to put it back.', 'ok');
        };
        plan.addEventListener('pointerup', end); plan.addEventListener('pointercancel', end);
        plan.addEventListener('contextmenu', e => {
          const g = e.target.closest && e.target.closest('.lsco[data-k]'); if (!g || !window.__cmShow) return; e.preventDefault(); e.stopImmediatePropagation();
          const k = g.dataset.k, kd = k.split('|')[1], E = entry(k), t = (g.querySelector('text') || {}).textContent || 'Callout', L = (window.__drnLsOf && window.__drnLsOf(state.sheet)) || [], any = L.some(x => x.co && Object.keys(x.co).length);
          const reset = list => { if (window.__undoPush) window.__undoPush(); for (const x of list) delete x.co; renderSoon(); };
          window.__cmShow(e.clientX, e.clientY, [{ head: t.charAt(0) + t.slice(1).toLowerCase() + ' callout' + (E && E.name ? ' – ' + E.name : '') },
            { label: 'Drag the box to move it; drag the dot at the end of its leader to slide it along the line', off: true, fn: () => {} }, '-',
            { label: 'Put this callout back', off: !(E && E.co && E.co[kd]), fn: () => { if (window.__undoPush) window.__undoPush(); const co = Object.assign({}, E.co); delete co[kd]; if (Object.keys(co).length) E.co = co; else delete E.co; renderSoon(); } },
            { label: 'Put back all the callouts on this sheet', off: !any, fn: () => reset(L) }]);
        }, true);
      })();
      // cut / fill: the design surface less the existing ground, over the design surface (or inside the selected drawing or catchment)
      async function cutFillRun() {
        const m = state.model; if (!m || m.locality) return; const DE = (window.__ewEff && window.__ewEff()) || window.__desEff(); if (!DE) { const r = await window.__ask('Cut / fill', 'Cut and fill compare a design surface with the existing ground, and there is no design surface yet.', [{ label: 'Import a design surface (DXF or DWG)…', value: 'imp', primary: true }]); if (r) $('desImp').click(); return; }
        const sh = state.sel != null ? state.shapes.find(x => String(x.id) === String(state.sel) && x.pts && x.pts.length >= 3 && (x.type === 'polygon' || x.cat || x.imp || x.type === 'rect')) : null;
        const poly = sh ? (sh.type === 'rect' ? [sh.pts[0], [sh.pts[1][0], sh.pts[0][1]], sh.pts[1], [sh.pts[0][0], sh.pts[1][1]]] : sh.pts) : null;
        showLoading('Working out the cut and fill…'); await new Promise(r => setTimeout(r, 30));
        let res; try { const SL = window.__surfOpts && window.__surfOpts(); if (SL) SP.applySurfaces(m, SL); res = SP.cutFill(m, SL || [], DE.grid, { poly, tol: 0.005 }); } finally { hideLoading(); }
        if (!res || !res.n) { setStatus('The design surface and the existing ground do not overlap' + (poly ? ' inside the selected area' : '') + ', so there is nothing to compare.', 'warn'); return; }
        state.cutfill = { res, show: true, area: poly ? (sh.name || 'the selected area') : null }; renderSoon('Hatching the cut and fill…');
        const v = x => Math.round(x).toLocaleString('en-AU'), a = x => (x >= 10000 ? (x / 10000).toFixed(2) + ' ha' : Math.round(x).toLocaleString('en-AU') + ' m²');
        const txt = 'Design surface: ' + DE.name + '\nCompared over: ' + (poly ? (sh.name || 'the selected area') : 'the whole design surface') + ' (' + a(res.area) + ', ' + res.c.toFixed(2) + ' m cells)\n\nCut: ' + v(res.cut) + ' m³ over ' + a(res.aCut) + '\nFill: ' + v(res.fill) + ' m³ over ' + a(res.aFill) + '\nNet: ' + (res.net >= 0 ? v(res.net) + ' m³ fill (import)' : v(-res.net) + ' m³ cut (export)')
          + '\n\nBulk volumes (no bulking or compaction factors). Cut is hatched red, fill blue.' + (res.miss ? '\n' + res.miss + ' cells had no existing level and were left out.' : '') + (poly ? '' : '\nSelect a polygon or catchment first to compare inside it only.');
        setStatus('Cut ' + v(res.cut) + ' m³, fill ' + v(res.fill) + ' m³, net ' + (res.net >= 0 ? v(res.net) + ' m³ fill' : v(-res.net) + ' m³ cut') + ' (design surface less existing' + (poly ? ', inside ' + (sh.name || 'the selected area') : '') + ').', 'ok');
        const r = await window.__ask('Cut / fill', txt, [{ label: 'OK', value: 'ok', primary: true }, { label: 'Hide the hatching', value: 'hide' }]);
        if (r && r.value === 'hide') { state.cutfill = null; renderSoon(); }
      }
      window.__cutFill = cutFillRun;
      if ($('dCutFill')) $('dCutFill').onclick = () => cutFillRun();
      // ---- Properties
      window.__drnUi = () => {
        const box = $('drnProps'); if (!box) return; box.innerHTML = ''; const sel = state.selDrn; if (!sel) return; drnCompute();
        const row = (lab, el) => { const w = document.createElement('div'); w.className = 'catRow'; const l = document.createElement('span'); l.textContent = lab; w.append(l, el); box.appendChild(w); return w; };
        const txt = v => { const b = document.createElement('b'); b.textContent = v; return b; }, sel2 = (opts, val, fn) => { const s = document.createElement('select'); for (const [v, l] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = l; s.appendChild(o); } s.value = val; s.onchange = () => fn(s.value); return s; };
        const numIn = (val, fn, step) => { const n = document.createElement('input'); n.type = 'number'; n.step = step || '0.01'; n.style.width = '90px'; n.value = val != null && isFinite(val) ? (+val).toFixed(3) : ''; n.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') n.blur(); }; n.onchange = () => fn(n.value === '' ? null : +n.value); return n; };
        const auto = (on, fn) => { const l = document.createElement('label'); l.className = 'catChk'; const c = document.createElement('input'); c.type = 'checkbox'; c.checked = on; c.onchange = () => fn(c.checked); l.append(c, ' Auto'); return l; };
        const hd = document.createElement('div'); hd.className = 'catSub'; hd.style.marginTop = '0'; box.appendChild(hd);
        if (sel.k === 'pit') {
          const p = pitById(sel.id); if (!p) return; const T = SP.pitType(p.type); hd.textContent = 'Pit ' + pitName(p);
          const nm = document.createElement('input'); nm.type = 'text'; nm.value = pitName(p); nm.style.width = '90px'; nm.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') nm.blur(); }; nm.onchange = () => drnSet('pit', p.id, x => { const v = nm.value.trim(); if (!v || v === x.num + '/' + x.line) delete x.nameSet; else x.nameSet = v; }); row('Name', nm);
          row('Type', sel2(SP.PIT_TYPES.map(t => [t.k, t.name]), p.type, v => drnSet('pit', p.id, x => { x.type = v; const t = SP.pitType(v); if (!t.sizes.includes(x.size)) x.size = t.def; })));
          { const w = document.createElement('span'); w.className = 'catFi'; const mk = (t, fn, tip) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.textContent = t; b.title = tip; b.onclick = fn; return b; };
            const setR = v => drnSet('pit', p.id, x => { const r = ((+v % 360) + 540) % 360 - 180; if (Math.abs(r) < 1e-6) delete x.rot; else x.rot = +r.toFixed(1); });
            const ri = numIn(+p.rot || 0, v => setR(v == null ? 0 : v), '1'); ri.value = String(+p.rot || 0); ri.style.width = '64px'; ri.title = 'Rotation in degrees, clockwise (it adds to the line of the pit\'s pipe). Type an angle and press Enter';
            w.append(mk('−10°', () => setR((+p.rot || 0) - 10), 'Rotate 10° anticlockwise'), ri, mk('+10°', () => setR((+p.rot || 0) + 10), 'Rotate 10° clockwise')); row('Rotation (°)', w); }
          row('Size', sel2([['', 'Auto' + (p.sizeAuto ? ' – ' + p.sizeAuto + ' (depth ' + (p.depth != null ? p.depth.toFixed(2) + ' m' : '?') + ')' : ' (by depth)')], ...T.sizes.map(z => [z, z])], p.sizeSet ? (p.size || T.def) : '', v => drnSet('pit', p.id, x => { if (!v) { delete x.sizeSet; if (x.sizeAuto) x.size = x.sizeAuto; } else { x.size = v; x.sizeSet = true; } })));
          { const w = document.createElement('span'); w.className = 'catFi'; w.append(numIn(p.sl, v => drnSet('pit', p.id, x => { if (v == null) delete x.slSet; else x.slSet = v; })), auto(p.slSet == null, on => drnSet('pit', p.id, x => { if (on) delete x.slSet; else x.slSet = x.slAuto != null ? +x.slAuto.toFixed(3) : 0; }))); row('Surface level', w); }
          row('Invert in', txt(p.ilIn != null ? p.ilIn.toFixed(3) : '–')); row('Invert out', txt(p.ilOut != null ? p.ilOut.toFixed(3) : '–'));
          if (p.sl != null) { const il = Math.min(p.ilIn ?? Infinity, p.ilOut ?? Infinity); row('Depth', txt(isFinite(il) ? (p.sl - il).toFixed(2) + ' m' : '–')); }
          if (window.__ratRun && N().pipes.length) { try { const R = window.__ratRun(); if (!R.noIfd) { const C = drnChecks(R), h = C.H.pits.get(p.id), r0 = R.pits.get(p.id);
            if (r0 && r0.qOwn > 0) row('Inflow (own catchment)', txt((r0.qOwn * 1000).toFixed(1) + ' L/s (tc ' + Math.max(5, Math.round(r0.tcOwn)) + ' min, ' + r0.tcSrc + ')'));
            if (h) { row('HGL / water surface', txt(h.hgl.toFixed(3) + ' / ' + h.wse.toFixed(3) + (h.fb != null ? ' (freeboard ' + Math.round(h.fb * 1000) + ' mm)' : ''))); }
            if (h && !h.outlet) { const w = document.createElement('span'); w.className = 'catFi'; const ki = numIn(h.ku, v => drnSet('pit', p.id, x => { if (v == null) delete x.kuSet; else x.kuSet = v; })); ki.step = '0.1'; ki.value = (+h.ku).toFixed(2); ki.title = 'Pressure change coefficient ku of this pit (Auto: ARR 2019 Book 9 Figure 9.5.14)'; w.append(ki, auto(p.kuSet == null, on => drnSet('pit', p.id, x => { if (on) delete x.kuSet; else x.kuSet = +(+h.ku).toFixed(2); }))); row('ku', w); }
            const L = C.pit.get(p.id) || []; const ck = row('QUDM / ARR checks', txt(L.length ? L.join('; ') : 'all pass')); ck.lastChild.style.color = L.filter(t => !/^check the kerb/.test(t)).length ? '#e66' : ''; ck.lastChild.style.whiteSpace = 'normal'; } } catch (err) { console.error(err); } }
          if (T.inlet) { const cats = state.shapes.filter(x => x.cat); row('Catchment', sel2([['', 'Automatic' + (p.catAuto ? ' (' + ((state.shapes.find(x => x.id === p.catAuto) || {}).name || '?') + ')' : ' – none found')], ['none', 'None'], ...cats.map(c => [String(c.id), c.name || 'Catchment'])], p.catSet == null ? '' : String(p.catSet), v => drnSet('pit', p.id, x => { if (!v) delete x.catSet; else x.catSet = v === 'none' ? 'none' : (cats.find(c => String(c.id) === v) || {}).id; }))); }
          const w = document.createElement('span'); w.className = 'catBtns'; const b1 = document.createElement('button'); b1.type = 'button'; b1.className = 'btn sm'; b1.textContent = 'Long section'; b1.onclick = () => longSection(p.id); const b2 = document.createElement('button'); b2.type = 'button'; b2.className = 'btn sm'; b2.textContent = 'Delete pit'; b2.onclick = () => drnDelete({ k: 'pit', id: p.id }); const b3 = document.createElement('button'); b3.type = 'button'; b3.className = 'btn sm'; b3.textContent = 'Reverse line ' + p.line; b3.title = 'Turn the whole line ' + p.line + ' round: every pipe between its pits flows the other way'; b3.onclick = () => drnReverse(p.line); w.append(b1, b3, b2); row('', w);
        } else {
          const q = pipeById(sel.id); if (!q) return; const a = pitById(q.us), b = pitById(q.ds); hd.textContent = 'Pipe ' + (a ? pitName(a) : '?') + ' → ' + (b ? pitName(b) : '?');
          row('Diameter', sel2(SP.PIPE_DIA.map(d => [String(d), d + ' mm']), String(q.dia || 375), v => drnSet('pipe', q.id, x => { x.dia = +v; })));
          row('Material', sel2(SP.PIPE_MAT.map(m2 => [m2, m2 + ' – ' + SP.PIPE_MAT_NAME[m2]]), q.mat || 'RCP', v => drnSet('pipe', q.id, x => { x.mat = v; })));
          { const o2 = ratOpt(), fr = SP.pipeFric(q, o2);
            if (o2.fric === 'cw') row('Roughness ks', txt(fr.ks + ' mm (' + (q.mat || 'RCP') + ', Colebrook-White)'));
            else { const w = document.createElement('span'); w.className = 'catFi'; const ni = numIn(fr.n, v => drnSet('pipe', q.id, x => { if (v == null || !(v > 0)) delete x.nSet; else x.nSet = +(+v).toFixed(4); })); ni.step = '0.001'; ni.value = fr.n.toFixed(3); ni.title = "Manning's n of this pipe (Auto: the value for its material in Settings → Rational method)";
              w.append(ni, auto(fr.nAuto, on => drnSet('pipe', q.id, x => { if (on) delete x.nSet; else x.nSet = fr.n; }))); row("Manning's n", w); } }
          row('Location (cover)', sel2(Object.entries(SP.COVER_LOC), q.loc || 'road', v => drnSet('pipe', q.id, x => { x.loc = v; })));
          for (const [lab, key, man] of [['Upstream invert', 'usIL', 'manUS'], ['Downstream invert', 'dsIL', 'manDS']]) { const w = document.createElement('span'); w.className = 'catFi'; w.append(numIn(q[key], v => drnSet('pipe', q.id, x => { if (v == null) { delete x[man]; } else { x[key] = v; x[man] = true; } })), auto(!q[man], on => drnSet('pipe', q.id, x => { if (on) delete x[man]; else x[man] = true; }))); row(lab, w); }
          { const E = $('showDrnEnds'), c2 = document.createElement('input'); c2.type = 'checkbox'; c2.checked = !!(E && E.checked); const lb = document.createElement('label'); lb.className = 'catChk'; lb.title = 'The invert level at each end of every pipe, in every network, written along the pipe near each pit (the same as Layers → Stormwater network → Pipe inverts at each end)';
            lb.append(c2, ' On every pipe, all networks'); c2.onchange = () => { if (!E) return; E.checked = c2.checked; E.dispatchEvent(new Event('change', { bubbles: true })); setStatus(c2.checked ? 'Invert labels on: the invert at each end of every pipe, in every network.' : 'Invert labels off.', 'ok'); }; row('Invert labels', lb); }
          row('Length', txt(q.len != null ? q.len.toFixed(2) + ' m' : '–')); row('Grade', txt(q.grade != null ? (q.grade * 100).toFixed(2) + ' %' : '–'));
          const cv = v => v == null ? '–' : v.toFixed(2) + ' m' + (v < (q.covMin || 0) - 0.005 ? ' (below the ' + Math.round((q.covMin || 0) * 1000) + ' mm minimum)' : '');
          const r1 = row('Cover (US / DS)', txt(cv(q.covUS) + ' / ' + cv(q.covDS)));
          if (window.__ratRun && N().pits.some(p => p.cat)) { try { const R = window.__ratRun(), x = R.pipes.get(q.id); if (x) { const hd2 = document.createElement('div'); hd2.className = 'catSub'; hd2.textContent = 'Rational Method (' + SP.aepLabel(ratOpt().aep) + ')'; box.appendChild(hd2);
            if (R.noIfd) row('Flow', txt('no IFD table (Settings → Rational method)'));
            else { row('Design flow', txt((x.Q * 1000).toFixed(1) + ' L/s (tc ' + x.tcR + ' min, I ' + (x.Iu || 0).toFixed(0) + ' mm/h' + (x.partial ? '; impervious area alone governs – partial area' : '') + ')')); const rc = row('Capacity full', txt((x.Qcap * 1000).toFixed(1) + ' L/s, ' + x.Vf.toFixed(2) + ' m/s' + (x.ratio != null ? ' – ' + Math.round(x.ratio * 100) + '% used' : ''))); if (!x.ok) rc.lastChild.style.color = '#e66';
              if (x.V != null) row('Velocity', txt(x.V.toFixed(2) + ' m/s at ' + Math.round((x.y || 0) * 100) + '% depth'));
              const C = drnChecks(R), h = C.H.pipes.get(q.id); if (h) row('HGL (US / DS)', txt(h.hUs.toFixed(3) + ' / ' + h.hDs.toFixed(3) + (h.full ? ' (surcharged)' : '')));
              if (q.covLow) row('Least cover', txt(Math.round(q.covLow.c * 1000) + ' mm at ' + q.covLow.t.toFixed(1) + ' m'));
              const L = C.pipe.get(q.id) || []; const ck = row('QUDM / ARR checks', txt(L.length ? L.join('; ') : 'all pass')); ck.lastChild.style.color = L.length ? '#e66' : ''; ck.lastChild.style.whiteSpace = 'normal'; } } } catch (err) { console.error(err); } } if ((q.covUS != null && q.covUS < q.covMin - 0.005) || (q.covDS != null && q.covDS < q.covMin - 0.005)) r1.lastChild.style.color = '#e66';
          const w = document.createElement('span'); w.className = 'catBtns'; const b1 = document.createElement('button'); b1.type = 'button'; b1.className = 'btn sm'; b1.textContent = 'Long section'; b1.onclick = () => longSection(q.us); const b2 = document.createElement('button'); b2.type = 'button'; b2.className = 'btn sm'; b2.textContent = 'Delete pipe'; b2.onclick = () => drnDelete({ k: 'pipe', id: q.id }); const Lq = lineOfSel({ k: 'pipe', id: q.id }), b3 = document.createElement('button'); b3.type = 'button'; b3.className = 'btn sm'; b3.textContent = 'Reverse line ' + Lq; b3.title = 'Turn the whole line ' + Lq + ' round: every pipe between its pits flows the other way'; b3.onclick = () => drnReverse(Lq); w.append(b1, b3, b2); row('', w);
        }
      };
      for (const id of ['dnCovRoad', 'dnCovVerge', 'dnCovLand', 'dnGrade', 'dnDropS', 'dnDropB', 'dnDropJ']) if ($(id)) $(id).addEventListener('change', () => { if (N().pits.length) renderSoon('Working out the inverts again…'); });
      for (const id of ['dnLevels', 'showDrn', 'showDrnNames', 'showDrnPipe', 'showDrnEnds']) if ($(id)) $(id).addEventListener('change', () => { if (id === 'showDrn') for (const k of ['dnLevels', 'showDrnNames', 'showDrnPipe', 'showDrnEnds']) if ($(k)) $(k).disabled = !$('showDrn').checked; renderSoon(); });
    }
