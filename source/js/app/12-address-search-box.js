// ==============================================================================================================
// app/12-address-search-box.js – (inside init) Detail plan properties, the address search box and its suggestions, and catchment labels on the plan.
// ==============================================================================================================
    window.__detRefUi = () => {
      const box = $('detRefProps'); if (!box) return; box.innerHTML = ''; const i = state.selDet, d = i != null ? state.details[i] : null; if (!d) return;
      const st = SP.detRefSty(d, i), r = d.ref || {}, row = (lab, el) => { const w = document.createElement('div'); w.className = 'catRow'; const l = document.createElement('span'); l.textContent = lab; w.append(l, el); box.appendChild(w); return w; };
      const hd = document.createElement('div'); hd.className = 'catSub'; hd.style.marginTop = '0'; hd.textContent = 'Detail ' + (i + 1) + ' at 1:' + d.D; box.appendChild(hd);
      const ta = document.createElement('textarea'); ta.rows = 2; ta.style.cssText = 'width:100%;min-width:150px;text-transform:uppercase;font:inherit'; ta.value = r.text || ''; ta.placeholder = 'REFER TO DETAIL SHEET ' + (i + 1);
      ta.onchange = () => window.__detSet(i, x => { x.text = ta.value.trim(); }, 'Changing the text…'); ta.onkeydown = e => e.stopPropagation(); row('Text', ta);
      const sz = document.createElement('select'); sz.innerHTML = '<option value="0.75">Small</option><option value="1">Medium</option><option value="1.5">Large</option><option value="2">Extra large</option>'; sz.value = String(st.k); if (sz.value !== String(st.k)) { const o = document.createElement('option'); o.value = String(st.k); o.textContent = '×' + st.k; sz.appendChild(o); sz.value = String(st.k); }
      sz.onchange = () => window.__detSet(i, x => { x.tsz = +sz.value === 1 ? null : +sz.value; }, 'Resizing the text…'); row('Text size', sz);
      const swb = document.createElement('button'); swb.type = 'button'; swb.className = 'aciBtn catSw'; swb.innerHTML = '<i></i><span></span>'; swb.querySelector('i').style.background = st.col; swb.querySelector('span').textContent = st.col.toUpperCase();
      swb.onclick = () => { const m = /^aci(\d+)$/.exec(r.col || ''); if (window.__aciOpen) window.__aciOpen(swb, m ? +m[1] : null, [['Default', '']], v => window.__detSet(i, x => { x.col = typeof v === 'number' ? 'aci' + v : null; }, 'Colouring the detail reference…')); }; row('Box colour', swb);
      const swt = document.createElement('button'); swt.type = 'button'; swt.className = 'aciBtn catSw'; swt.innerHTML = '<i></i><span></span>'; swt.querySelector('i').style.background = st.tcol; swt.querySelector('span').textContent = r.tcol ? st.tcol.toUpperCase() : 'Same as box';
      swt.onclick = () => { const m = /^aci(\d+)$/.exec(r.tcol || ''); if (window.__aciOpen) window.__aciOpen(swt, m ? +m[1] : null, [['Same as box', '']], v => window.__detSet(i, x => { x.tcol = typeof v === 'number' ? 'aci' + v : null; }, 'Colouring the text…')); }; row('Text colour', swt);
      { const w = document.createElement('span'), n = document.createElement('input'); w.className = 'catW'; n.type = 'number'; n.min = '0.1'; n.max = '3'; n.step = '0.05'; n.value = st.w; n.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') n.blur(); };
        n.onchange = () => { const v = +n.value; if (v > 0) window.__detSet(i, x => { x.w = Math.abs(v - 0.7) < 1e-6 ? null : Math.min(3, v); }); }; w.append(n, ' mm'); row('Line weight', w); }
      const lt = document.createElement('select'); lt.innerHTML = '<option value="dashdot">Dash-dot</option><option value="dash">Dashed</option><option value="solid">Solid</option>'; lt.value = r.lt || 'dashdot'; lt.onchange = () => window.__detSet(i, x => { x.lt = lt.value === 'dashdot' ? null : lt.value; }); row('Line type', lt);
      { const w = document.createElement('span'), rg = document.createElement('input'), v = document.createElement('b'); w.className = 'catFa'; rg.type = 'range'; rg.min = '0'; rg.max = '50'; rg.step = '1'; rg.value = Math.round(st.fa * 100); v.textContent = rg.value + '%';
        rg.oninput = () => { v.textContent = rg.value + '%'; }; rg.onchange = () => window.__detSet(i, x => { const f = +rg.value / 100; x.fa = Math.abs(f - 0.07) < 0.001 ? null : f; }); w.append(rg, v); row('Tint', w); }
      { const w = document.createElement('span'); w.className = 'catBtns'; const b1 = document.createElement('button'); b1.type = 'button'; b1.className = 'btn sm'; b1.textContent = 'Reset text position'; b1.disabled = !r.toff; b1.onclick = () => window.__detSet(i, x => { x.toff = null; });
        const b2 = document.createElement('button'); b2.type = 'button'; b2.className = 'btn sm'; b2.textContent = 'Default look'; b2.disabled = !Object.keys(r).length; b2.onclick = () => window.__detSet(i, x => { for (const k of Object.keys(x)) delete x[k]; });
        const b3 = document.createElement('button'); b3.type = 'button'; b3.className = 'btn sm'; b3.textContent = 'Open detail sheet'; b3.onclick = () => { state.sheet = i + 1; state.selDet = null; renderSoon('Showing detail plan ' + (i + 1) + '…'); };
        w.append(b1, b2, b3); row('', w); }
      const h = document.createElement('div'); h.className = 'hint'; h.textContent = 'Hold Shift and drag the text on the plan to move it.'; box.appendChild(h);
    };
    // the legend / site details column: where it sits and how wide (or tall) it is; a drag on its inner edge resizes it
    const colApply = msg => { syncUnits(); if (!state.model || state.model.locality) return; if (!scaleValue() && state.rec) { setStatus(msg || 'Redrawing…'); queueRedraw(0); } else renderSoon(msg); };
    const colLbl = () => { const band = $('colSide').value === 'top' || $('colSide').value === 'bottom'; $('colWVal').textContent = $('colW').value + ' mm'; $('colWLbl').firstChild.textContent = band ? 'Height ' : 'Width '; };
    $('colSide').addEventListener('change', () => { colLbl(); colApply('Moving the legend and site details…'); });
    $('colW').addEventListener('input', colLbl); $('colW').addEventListener('change', () => colApply('Resizing the legend and site details…')); colLbl();
    { const plan = $('plan'); let cd = null;
      plan.addEventListener('pointerdown', e => {
        const h = e.target.closest && e.target.closest('.colh'); if (!h || e.button) return; const svg = plan.querySelector('svg'), C = SP.PG.col; if (!svg || !C) return;
        e.preventDefault(); e.stopImmediatePropagation(); try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line'); ln.setAttribute('stroke', '#a4532c'); ln.setAttribute('stroke-width', '0.8'); ln.setAttribute('stroke-dasharray', '3 2'); ln.setAttribute('pointer-events', 'none'); svg.appendChild(ln);
        cd = { svg, C, ln, t: +$('colW').value }; }, true);
      plan.addEventListener('pointermove', e => {
        if (!cd) return; const m = cd.svg.getScreenCTM(); if (!m) return; const pt = cd.svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(m.inverse()), C = cd.C;
        const t = C.side === 'right' ? C.x + C.w - q.x : C.side === 'top' ? q.y - C.y : C.side === 'bottom' ? C.y + C.h - q.y : q.x - C.x; cd.t = Math.round(Math.min(260, Math.max(60, t)) / 2) * 2;
        const L = C.side === 'right' ? [C.x + C.w - cd.t, C.y, C.x + C.w - cd.t, C.y + C.h] : C.side === 'top' ? [C.x, C.y + cd.t, C.x + C.w, C.y + cd.t] : C.side === 'bottom' ? [C.x, C.y + C.h - cd.t, C.x + C.w, C.y + C.h - cd.t] : [C.x + cd.t, C.y, C.x + cd.t, C.y + C.h];
        cd.ln.setAttribute('x1', L[0]); cd.ln.setAttribute('y1', L[1]); cd.ln.setAttribute('x2', L[2]); cd.ln.setAttribute('y2', L[3]); $('colWVal').textContent = cd.t + ' mm'; setStatus((C.band ? 'Height ' : 'Width ') + cd.t + ' mm');
      }, true);
      plan.addEventListener('pointerup', () => { if (!cd) return; const was = cd; cd = null; was.ln.remove(); if (was.t === +$('colW').value) return; $('colW').value = was.t; colLbl(); colApply('Resizing the legend and site details…'); }, true);
    }
    if ($('srcPdf')) $('srcPdf').onclick = () => { if (!state.model) return; try { download(new Blob([sourcesPdf()], { type: 'application/pdf' }), fileBase().replace(/^SitePlan_/, 'Sources_') + '.pdf'); setStatus('Sources saved as a PDF.', 'ok'); } catch (e) { setStatus('The sources PDF could not be made: ' + (e.message || e), 'err'); } };
    if ($('manOpen')) $('manOpen').onclick = () => { if (!openManual()) setStatus('Allow pop-ups for this page to open the manual in its own window (it is also here in the panel).', 'warn'); };
    if ($('manPrint')) $('manPrint').onclick = () => {   // the manual on its own page, every section open, ready to print or save as a PDF
      const box = $('manualBox').cloneNode(true); for (const d of box.querySelectorAll('details')) d.setAttribute('open', ''); const b2 = box.querySelector('.manBtns'); if (b2) b2.remove();
      const w = window.open('', '_blank'); if (!w) { setStatus('Allow pop-ups for this page to print the manual.', 'warn'); return; }
      w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + APPN + ' - User manual</title><style>body{font:12.5px/1.5 Helvetica,Arial,sans-serif;max-width:760px;margin:24px auto;color:#111}h1{font-size:22px;margin:0 0 4px}h1 span{color:#a4532c}summary{font-weight:700;font-size:15px;margin:14px 0 4px;list-style:none;color:#a4532c}summary::-webkit-details-marker{display:none}ul{margin:4px 0 4px 18px;padding:0}li{margin:0 0 4px}kbd{border:1px solid #888;border-bottom-width:2px;border-radius:3px;padding:0 4px;font:600 11px Helvetica,Arial,sans-serif}table{border-collapse:collapse}td{padding:2px 10px 2px 0}@media print{body{margin:0}}</style></head><body><h1>GROUND<span>WORK</span> &ndash; User manual</h1><p style="color:#555;margin:0 0 12px">Groundwork v1.0 &middot; Developed by James Blyth using Claude.</p>' + box.innerHTML + '</body></html>');
      w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* the page is open to print from */ } }, 400);
    };
    $('t_title').value = store.get('pbg_title', 'EXISTING SITE PLAN');
    $('t_by').value = store.get('pbg_by', ''); $('t_designed').value = store.get('pbg_designed', ''); $('t_checked').value = store.get('pbg_checked', ''); $('t_approved').value = store.get('pbg_approved', '');
    $('t_disc').value = store.get('pbg_disc', 'CIVIL');
    $('t_rev').value = store.get('pbg_rev', 'A');
    $('t_date').value = today();
    $('t_status').value = 'PRELIMINARY'; { state.preset = 'concept'; applyPreset('concept', true); state.ts = 1; } $('t_dwg').value = store.get('pbg_dwg', ''); $('t_job').value = store.get('pbg_job', '');
    $('opacity').value = '100'; $('opVal').textContent = $('opacity').value + '%';
    SP.SCALES.forEach(d => { const o = document.createElement('option'); o.value = d; o.textContent = '1:' + d; $('scale').appendChild(o); });
    { const o = document.createElement('option'); o.value = 'custom'; o.textContent = 'Custom…'; $('scale').appendChild(o); }

    $('go').onclick = go;
    $('add2').onclick = addByText;
    { let t2 = null, q2 = 0;
      const hide2 = () => { q2++; clearTimeout(t2); $('sugg2').hidden = true; $('sugg2').innerHTML = ''; };
      $('addr2').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); hide2(); addByText(); } else if (e.key === 'Escape') hide2(); });
      $('addr2').addEventListener('blur', () => setTimeout(hide2, 150));
      $('addr2').addEventListener('input', () => {
        state.picked2 = null; clearTimeout(t2); const v = $('addr2').value;
        if (v.trim().length < 4) { hide2(); return; }
        const my = ++q2;
        t2 = setTimeout(async () => {
          try {
            const list = await SP.suggestAddresses(v); if (my !== q2 || document.activeElement !== $('addr2')) return;
            const box = $('sugg2'); box.innerHTML = '';
            list.forEach(r => { const b = document.createElement('div'); b.className = 'sg'; b.textContent = niceRec(r); b.addEventListener('pointerdown', e => { e.preventDefault(); hide2(); state.picked2 = r; state.picked2Label = niceRec(r); $('addr2').value = state.picked2Label; $('addr2').blur(); addExtra(r); }); box.appendChild(b); });
            box.hidden = !list.length;
          } catch (e) { if (my === q2) hide2(); }
        }, 250);
      });
    }
    // ---- address suggestions (drop-down under the box, like a map search)
    let sTimer = null, sSeq = 0, sItems = [], sIdx = -1;
    const nice = r => { const loc = String(r.locality || '').replace(/\s*\(.*\)\s*$/, ''); return (r.unit ? r.unit + '/' : '') + r.number + ' ' + r.street + (r.type ? ' ' + r.type : '') + (loc ? ', ' + loc : ''); };
    function hideSugg() { sSeq++; clearTimeout(sTimer); sItems = []; sIdx = -1; $('sugg').hidden = true; $('sugg').innerHTML = ''; }
    function markSugg() { [...$('sugg').children].forEach((b, i) => b.classList.toggle('on', i === sIdx)); }
    function showSugg(list) {
      sItems = list; sIdx = -1; const box = $('sugg'); box.innerHTML = '';
      list.forEach((r, i) => {
        const b = document.createElement('div'); b.className = 'sg'; b.textContent = nice(r) + (r.status && r.status !== 'P' ? '  (alternate)' : '');
        b.addEventListener('pointerdown', e => { e.preventDefault(); pickSugg(i); });
        box.appendChild(b);
      });
      box.hidden = !list.length;
    }
    function pickSugg(i) {
      // picking a suggestion is Go: the site opens straight away, from this exact address (no second lookup)
      const r = sItems[i]; if (!r) return; hideSugg();
      $('addr').value = nice(r); state.addrEdited = false; $('choices').innerHTML = '';
      state.picked = r; state.pickedLabel = $('addr').value;
      $('addr').blur(); setTimeout(() => go(), 0);
    }
    $('addr').addEventListener('keydown', e => {
      const open = !$('sugg').hidden && sItems.length;
      if (open && e.key === 'ArrowDown') { e.preventDefault(); sIdx = (sIdx + 1) % sItems.length; markSugg(); }
      else if (open && e.key === 'ArrowUp') { e.preventDefault(); sIdx = (sIdx - 1 + sItems.length) % sItems.length; markSugg(); }
      else if (e.key === 'Escape') hideSugg();
      else if (e.key === 'Enter') { e.preventDefault(); if (open && sIdx >= 0) pickSugg(sIdx); else { hideSugg(); go(); } }
    });
    $('addr').addEventListener('blur', () => setTimeout(hideSugg, 150));
    $('addr').addEventListener('input', () => {
      state.addrEdited = false; state.picked = null;
      clearTimeout(sTimer);
      const v = $('addr').value;
      if (v.trim().length < 4) { hideSugg(); return; }
      const my = ++sSeq;
      sTimer = setTimeout(async () => {
        try { const list = await SP.suggestAddresses(v); if (my === sSeq && document.activeElement === $('addr')) showSugg(list); }
        catch (e) { if (my === sSeq) hideSugg(); }
      }, 250);
    });
    $('t_addr').addEventListener('input', () => { state.addrEdited = true; });
    const SAVED = { t_title: 'pbg_title', t_by: 'pbg_by', t_designed: 'pbg_designed', t_checked: 'pbg_checked', t_approved: 'pbg_approved', t_disc: 'pbg_disc', t_rev: 'pbg_rev', t_dwg: 'pbg_dwg', t_job: 'pbg_job' };
    ['t_title', 't_addr', 't_client', 't_disc', 't_job', 't_dwg', 't_rev', 't_status', 't_designed', 't_by', 't_checked', 't_approved', 't_date', 't_revs'].forEach(id => $(id).addEventListener('input', () => { if (SAVED[id]) store.set(SAVED[id], $(id).value); render(); }));
    // tick boxes
    $('showStreets').addEventListener('change', () => renderSoon());
    $('showKerbs').addEventListener('change', () => renderSoon());
    $('showEase').addEventListener('change', () => renderSoon());
    $('showContours').addEventListener('change', () => renderSoon());
    ['showFlow', 'showLevels'].forEach(id => $(id).addEventListener('change', () => {
      if ($(id).checked && state.model && !SP.hasContours(state.model)) setStatus('No contour data here, so flow arrows and surface levels cannot be worked out.', 'warn');
      renderSoon(id === 'showFlow' ? 'Working out the fall…' : 'Working out surface levels…');
    }));
    $('drainMode').addEventListener('change', () => {
      state.tipIdx = 0;
      if ($('drainMode').checked && state.model && !(state.model.buildings && state.model.buildings.length)) setStatus('No building outlines found for this site, so the buildings catchment is empty. Use the Pavement area tool to add paving.', 'warn');
      renderSoon('Updating…');
    });
    $('detailMode').addEventListener('change', () => {
      setDetail($('detailMode').checked);
      renderSoon('Updating detail…');
    });
    $('showContLabels').addEventListener('change', () => renderSoon());
    $('contLabelMode').addEventListener('change', () => renderSoon());
    // pan the whole layout (redraws so labels re-place themselves; throttled to one redraw per frame)
    let panQueued = false;
    ['panx', 'pany'].forEach(id => $(id).addEventListener('input', () => { updNudge(); if (panQueued) return; panQueued = true; requestAnimationFrame(() => { panQueued = false; render(); }); }));
    // property connection notes: click one in the plan and drag it to a new position (the leader follows); it stays where it was put for the PDF, JPG and DXF.
    // Callouts added with + Callout: click the box to edit its text, drag the box to move it, drag the arrowhead to point it
    $('connReset').onclick = () => { state.boxOver = {}; state.noteOver = {}; state.noteText = {}; state.tipOver = {}; if (state.model) renderSoon('Resetting callouts…'); };
    const userNote = id => state.userNotes.find(u => String(u.id) === String(id));
    const dlg = $('noteDlg'); let editing = null;
    const openNote = u => { editing = u; $('noteTxt').value = u.text || ''; $('noteDel').textContent = u.auto ? 'Reset text' : u.tb ? 'Delete text box' : 'Delete callout'; $('noteDlg').querySelector('.ndt').textContent = u.tb ? 'Text box' : 'Callout text'; dlg.hidden = false; setTimeout(() => $('noteTxt').focus(), 30); };
    const closeNote = () => { dlg.hidden = true; editing = null; };
    $('noteCancel').onclick = closeNote;
    $('noteOk').onclick = () => {
      const t = $('noteTxt').value.toUpperCase().replace(/[ \t]+$/gm, '').trim();
      if (editing && !editing.auto && window.__undoPush && editing.text !== t) window.__undoPush();
      if (editing && editing.auto) { if (t) state.noteText[editing.auto] = t; else delete state.noteText[editing.auto]; } else if (editing) editing.text = t;   // a blank property connection note goes back to the standard wording
      closeNote(); renderSoon('Updating callout…');
    };
    $('noteDel').onclick = () => {
      if (editing && !editing.auto && window.__undoPush) window.__undoPush();
      if (editing && editing.auto) delete state.noteText[editing.auto]; else if (editing) state.userNotes = state.userNotes.filter(u => u !== editing);
      closeNote(); renderSoon(editing && editing.auto ? 'Resetting callout text…' : 'Removing callout…');
    };
    dlg.addEventListener('pointerdown', e => { if (e.target === dlg) closeNote(); });
    // panning mode: drag the plan to move it, scroll wheel (or pinch) to zoom about the pointer. While dragging / zooming the picture is moved or scaled as it is;
    // when let go, a small move just shifts the layout (instant), a bigger move or any zoom centres the plan on the new spot and redraws it at the new scale.
    (function () {
      const plan = $('plan'), btn = $('panMode'); let on = false, drag = null, zoom = null, zt = null; const ptrs = new Map();
      const svgEl = () => plan.querySelector('svg');
      const sheetPt = (svg, cx, cy) => { const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal; return [vb.x + (cx - r.left) * vb.width / r.width, vb.y + (cy - r.top) * vb.height / r.height]; };
      const mc = () => plan.querySelector('#mapcontent');
      const setPreview = t => { const g = mc(); if (g) g.setAttribute('transform', t); };   // preview on the layout group only, in sheet mm
      const clearPreview = () => { const g = mc(); if (g) g.removeAttribute('transform'); };
      const zoomT = (f, p) => 'translate(' + p[0] + ' ' + p[1] + ') scale(' + f + ') translate(' + (-p[0]) + ' ' + (-p[1]) + ')';
      const setOn = v => {
        on = v; btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on ? 'true' : 'false'); plan.classList.toggle('panmode', on);
        if (!on) { drag = null; zoom = null; ptrs.clear(); clearTimeout(zt); clearPreview(); plan.classList.remove('dragging'); }
        else setStatus('Panning mode: drag the plan to move it, and use the scroll wheel (or pinch) to zoom.');
        if (on && window.__setTool) window.__setTool(null);
        if (on && window.__setAerMode) window.__setAerMode(false);
        if (on && window.__setOvMode) window.__setOvMode(null);
      };
      btn.onclick = () => { setOn(!on); btn.blur(); };
      window.__setPanMode = setOn;
      plan.__panOff = () => { if (on) setOn(false); };
      const commitPan = (dxmm, dymm) => {   // dxmm, dymm: how far the picture was dragged, in sheet mm (+y down)
        const m = state.model; if (!m) return; if (window.__fixedSheet && window.__fixedSheet(state.sheet)) { clearPreview(); return; }   // a section sheet does not move
        const det = !m.locality && state.sheet > 0 ? state.details[state.sheet - 1] : null;
        if (det) { if (window.__undoPush) window.__undoPush(); state.details[state.sheet - 1] = SP.detailPan(det, dxmm, dymm); clearPreview(); render(); return; }   // a detail sheet: it shows another part of the site (and its rectangle on the layout follows)
        if (m.locality) {   // locality plan: the map centre moves, in Web Mercator metres
          const kk = m.plan.D / (1000 * m.plan.cosLat); state.viewOff = [state.viewOff[0] - dxmm * kk, state.viewOff[1] + dymm * kk];
          setStatus('Redrawing…'); queueRedraw(0); return;
        }
        const px = (+$('panx').value || 0) + dxmm, py = -(+$('pany').value || 0) + dymm, lim = SP.PG.pan;
        if (Math.abs(px) <= lim && Math.abs(py) <= lim) { $('panx').value = px.toFixed(1); $('pany').value = (-py).toFixed(1); updNudge(); clearPreview(); render(); return; }
        const th = m.plan.theta, c = Math.cos(th), s = Math.sin(th), k = 1000 / m.plan.D, u = -px / k, v = py / k;
        state.viewOff = [state.viewOff[0] + c * u - s * v, state.viewOff[1] + s * u + c * v];
        $('panx').value = 0; $('pany').value = 0; updNudge(); setStatus('Redrawing…'); queueRedraw(0);
      };
      const commitZoom = (f, X, Y) => {   // f: zoom factor (>1 zooms in); X, Y: the sheet point that stays under the pointer
        const m = state.model; if (!m) return; if (window.__fixedSheet && window.__fixedSheet(state.sheet)) { clearPreview(); return; }   // a section sheet does not move
        const det = !m.locality && state.sheet > 0 ? state.details[state.sheet - 1] : null;
        if (det) { const D1 = SP.detailStep(det.D, f); clearPreview(); if (D1 === det.D) return; if (window.__undoPush) window.__undoPush(); state.details[state.sheet - 1] = SP.detailZoom(det, D1, X, Y, state.planType, state.frame, state.sideTable); setStatus('Detail plan ' + state.sheet + ' at 1:' + D1 + '.', 'ok'); render(); return; }   // a detail sheet: the next standard scale
        const D0 = m.plan.D, D1 = Math.min(25000, Math.max(m.locality ? 100 : 10, Math.round(D0 / f)));
        if (D1 === D0) { clearPreview(); return; }
        if (m.locality) {   // keep the map point under the pointer where it is
          const M = SP.PG.modes.locality.map, k0 = D0 / (1000 * m.plan.cosLat), k1 = D1 / (1000 * m.plan.cosLat), gx = m.plan.cx + (X - M.x - M.w / 2) * k0, gy = m.plan.cy - (Y - M.y - M.h / 2) * k0;
          state.viewOff = [gx - (X - M.x - M.w / 2) * k1 - m.plan.cx0, gy + (Y - M.y - M.h / 2) * k1 - m.plan.cy0];
          $('scale').value = 'custom'; setCustom(D1); setStatus('Zoomed to 1:' + D1 + '…'); commitScale(); return;
        }
        const pan = [+$('panx').value || 0, -(+$('pany').value || 0)], G = SP.sheetToGround(m, { pan }, X, Y), th = m.plan.theta, c = Math.cos(th), s = Math.sin(th), k1 = 1000 / D1;
        const u = (X - SP.PG.cx - pan[0]) / k1, v = (SP.PG.cy + pan[1] - Y) / k1;
        state.viewOff = [G[0] - (c * u - s * v) - m.plan.cx0, G[1] - (s * u + c * v) - m.plan.cy0];
        $('scale').value = 'custom'; setCustom(D1); setStatus('Zoomed to 1:' + D1 + '…'); commitScale();
      };
      plan.addEventListener('pointerdown', e => {
        if (!on || state.busy || !state.model || (e.button && e.button !== 0)) return;
        if (e.target.closest && (e.target.closest('.cn') || e.target.closest('.pbx'))) return;   // callouts and the legend / site / catchment boxes keep their own drag
        const svg = svgEl(); if (!svg) return; e.preventDefault();
        try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        ptrs.set(e.pointerId, [e.clientX, e.clientY]);
        const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
        if (ptrs.size === 1) { drag = { x: e.clientX, y: e.clientY, k: vb.width / r.width, dx: 0, dy: 0 }; plan.classList.add('dragging'); }
        else if (ptrs.size === 2) {   // a second finger: pinch to zoom
          drag = null; clearPreview(); const [a, b] = [...ptrs.values()], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
          zoom = { d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, f: 1, ox: mx - r.left, oy: my - r.top, sheet: sheetPt(svg, mx, my) };
        }
      });
      plan.addEventListener('pointermove', e => {
        if (!on || !ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, [e.clientX, e.clientY]); const svg = svgEl(); if (!svg) return;
        if (ptrs.size >= 2 && zoom) { const [a, b] = [...ptrs.values()]; zoom.f = Math.max(0.1, Math.min(10, (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1) / zoom.d0)); setPreview(zoomT(zoom.f, zoom.sheet)); return; }
        if (drag) { drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y; setPreview('translate(' + (drag.dx * drag.k).toFixed(3) + ' ' + (drag.dy * drag.k).toFixed(3) + ')'); }
      });
      const up = e => {
        if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId);
        if (zoom && ptrs.size < 2) { const z = zoom; zoom = null; drag = null; plan.classList.remove('dragging'); ptrs.clear(); if (Math.abs(z.f - 1) > 0.03) commitZoom(z.f, z.sheet[0], z.sheet[1]); else clearPreview(); return; }
        if (drag && ptrs.size === 0) { const d = drag; drag = null; plan.classList.remove('dragging'); if (Math.hypot(d.dx, d.dy) < 4) { clearPreview(); return; } commitPan(d.dx * d.k, d.dy * d.k); }
      };
      plan.addEventListener('pointerup', up); plan.addEventListener('pointercancel', up);
      plan.addEventListener('wheel', e => {   // scroll wheel: zoom about the pointer, redrawn once the wheel stops
        if (!on || !state.model || state.busy || drag || zoom && zoom.pinch || (window.__fixedSheet && window.__fixedSheet(state.sheet))) return; const svg = svgEl(); if (!svg) return; e.preventDefault();
        if (!zt && !wz) { const r = svg.getBoundingClientRect(); wz = { f: 1, ox: e.clientX - r.left, oy: e.clientY - r.top, sheet: sheetPt(svg, e.clientX, e.clientY) }; }
        const m = state.model, D0 = state.sheet > 0 && state.details[state.sheet - 1] ? state.details[state.sheet - 1].D : m.plan.D; wz.f *= Math.exp(-e.deltaY * (e.deltaMode === 1 ? 33 : 1) * 0.0012);
        wz.f = Math.max(D0 / 25000, Math.min(D0 / (m.locality ? 100 : 10), wz.f)); setPreview(zoomT(wz.f, wz.sheet)); showLoading('Zoom 1:' + Math.round(D0 / wz.f) + '…');
        clearTimeout(zt); zt = setTimeout(flushWheel, 900);   // keep scaling the picture while the wheel is turning; redraw only once it has been still for a moment
      }, { passive: false });
      let wz = null;
      function flushWheel() { clearTimeout(zt); zt = null; const z = wz; wz = null; if (!z) return; hideLoading(); if (Math.abs(z.f - 1) > 0.02) commitZoom(z.f, z.sheet[0], z.sheet[1]); else clearPreview(); }
      plan.addEventListener('pointerdown', () => { if (wz) flushWheel(); }, true);   // a drag starting while a zoom is waiting: finish the zoom first
    })();
    (function () {   // title block: double-click any of its text (not the headings) to edit it
      const plan = $('plan'), dlg = $('tbDlg'), body = $('tbBody'); let cur = null;
      const LAB = { t_designed: 'Designed', t_by: 'Drawn', t_checked: 'Checked', t_approved: 'Approved', t_disc: 'Discipline', t_status: 'Status', t_title: 'Sheet title', t_job: 'Project number', t_dwg: 'Drawing number', t_rev: 'Revision', t_client: 'Project / client', t_addr: 'Site address' };
      const RC = { rev: 0, desc: 1, drwn: 2, appd: 3, date: 4 }, RL = { rev: 'Revision', desc: 'Revision details', drwn: 'Drawn by', appd: "Approved by", date: 'Date' };
      const revArr = () => titles().revs.map(r => [r.rev, r.desc, r.drwn, r.appd, r.date]);
      function open(f, rv, col) {
        let rows;
        if (f === 't_proj') rows = [['t_client', $('t_client').value], ['t_addr', $('t_addr').value]];
        else if (f) rows = [[f, $(f).value]];
        else { const a = revArr(), off = Math.max(0, a.length - 7), i = Math.min(off + rv, a.length); rows = [['rv', (a[i] || [])[RC[col]] || '']]; cur = { rv: i, col }; }
        if (f) cur = { f };
        $('tbTitle').textContent = f === 't_proj' ? 'Project and site address' : f ? LAB[f] : RL[col] + ' (revision row ' + (rv + 1) + ')';
        body.innerHTML = ''; cur.rows = rows;
        rows.forEach(([id, val], n) => { const l = document.createElement('label'); l.textContent = f === 't_proj' ? LAB[id] : ''; const inp = document.createElement('input'); inp.type = 'text'; inp.value = val; inp.dataset.n = n; l.appendChild(inp); body.appendChild(l); });
        dlg.hidden = false; const first = body.querySelector('input'); first.focus(); first.select();
      }
      const close = () => { dlg.hidden = true; cur = null; };
      window.__askText = (title, rows, cb) => {   // a small dialog for other parts of the page: rows are [label, value]; cb gets the typed values
        cur = { cb }; $('tbTitle').textContent = title; body.innerHTML = '';
        rows.forEach(([lab, val, step]) => { const l = document.createElement('label'); l.textContent = lab; const inp = document.createElement('input'); inp.type = 'text'; inp.value = val;
          if (!(+step > 0)) { l.appendChild(inp); body.appendChild(l); return; }   // a row with a step: − and + buttons either side of the value (e.g. 100 mm on a level)
          const w = document.createElement('div'); w.className = 'askStep'; const dp = Math.max(2, (String(val).split('.')[1] || '').length), mk = (t, sg) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.textContent = t; b.title = (sg > 0 ? 'Up ' : 'Down ') + (+step * 1000) + ' mm';
            b.onclick = () => { const v = parseFloat(String(inp.value).replace(/[^0-9.+\-]/g, '')); if (!isFinite(v)) return; inp.value = (v + sg * step).toFixed(dp); inp.focus(); }; return b; };
          const mm = Math.round(+step * 1000) + ' mm'; w.append(mk('− ' + mm, -1), inp, mk('+ ' + mm, 1)); l.appendChild(w); body.appendChild(l); });
        dlg.hidden = false; const first = body.querySelector('input'); first.focus(); first.select();
      };
      function ok() {
        if (!cur) return; const ins = [...body.querySelectorAll('input')];
        if (cur.cb) { const cb = cur.cb, vals = ins.map(i => i.value); close(); cb(vals); return; }
        if (cur.f) { cur.rows.forEach(([id], n) => { $(id).value = ins[n].value; if (id === 't_addr') state.addrEdited = true; $(id).dispatchEvent(new Event('input')); }); }
        else { const a = revArr(); while (a.length <= cur.rv) a.push(['', '', '', '', '']); a[cur.rv][RC[cur.col]] = ins[0].value.trim(); $('t_revs').value = a.map(r => r.join(' | ')).join('\n'); $('t_revs').dispatchEvent(new Event('input')); }
        close();
      }
      $('tbOk').onclick = ok; $('tbCancel').onclick = close;
      dlg.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } else if (e.key === 'Escape') { e.preventDefault(); close(); } });
      dlg.addEventListener('pointerdown', e => { if (e.target === dlg) close(); });
      plan.addEventListener('dblclick', e => {
        if (plan.classList.contains('drawing') || plan.classList.contains('panmode') || state.busy) return;
        const els = document.elementsFromPoint(e.clientX, e.clientY);
        const fiEl = els.find(x => x.classList && x.classList.contains('cfi')), nmEl = els.find(x => x.classList && x.classList.contains('cnm'));
        const nameFor = (id, cur0) => { e.preventDefault(); e.stopImmediatePropagation(); window.__askText('Catchment name', [['Name', cur0]], v => { const t = (v[0] || '').trim().toUpperCase(); if (t && t !== cur0) window.__catSet(id, x => { x.name = t; if (/^(PR|EX|EXT)\d+$/.test(t)) delete x.nameTyped; else x.nameTyped = true; }); }); };
        if (fiEl) {   // the FI cell of the catchment table
          e.preventDefault(); e.stopImmediatePropagation(); const id = fiEl.dataset.cid, cur0 = fiEl.dataset.fi, man = fiEl.dataset.man === '1';
          window.__askText('Fraction impervious – ' + fiEl.dataset.name, [['FI from 0 to 1 (or a percentage). Clear the box to go back to the automatic value, ' + fiEl.dataset.auto + '.', cur0]], v => {
            const t = (v[0] || '').trim();
            if (!t) { if (man) window.__catSet(id, x => { delete x.fi; }); return; }
            let n = parseFloat(t.replace('%', '')); if (/%\s*$/.test(t)) n /= 100; else if (n > 1 && n <= 100) n /= 100;
            if (!isFinite(n) || n < 0 || n > 1) { setStatus('Type a fraction impervious between 0 and 1 (or as a percentage, e.g. 45%).', 'warn'); return; }
            n = +n.toFixed(3); if (!man && n.toFixed(2) === cur0) return;
            window.__catSet(id, x => { x.fi = n; });
          });
          return;
        }
        if (nmEl) { nameFor(nmEl.dataset.cid, nmEl.dataset.name); return; }
        for (const L of plan.querySelectorAll('.catl')) {   // the name on the plan
          const r = L.getBoundingClientRect(), pd = 5;
          if (e.clientX >= r.left - pd && e.clientX <= r.right + pd && e.clientY >= r.top - pd && e.clientY <= r.bottom + pd) { const nt = L.querySelector('.catn'); nameFor(L.dataset.cid, nt ? nt.textContent : ''); return; }
        }
        const h = els.find(x => x.classList && x.classList.contains('tbf')); if (!h) return;
        e.preventDefault(); if (h.dataset.f) open(h.dataset.f); else open(null, +h.dataset.rv, h.dataset.col);
      });
    })();
    (function () {   // the legend, site details box and catchment box: drag to move, drag the corner to resize, double-click to put back
      const plan = $('plan'); let d = null; const IDS = { legend: 'svclegend', info: 'svctable', drain: 'svcdrain', cat: 'svccat' };
      const selectBox = key => {   // one click selects a box (its outline and corner grip show); then it can be dragged
        if (key != null && window.__clearObjSel) window.__clearObjSel('box');
        state.selBox = key == null ? null : key; for (const g of plan.querySelectorAll('.pbx.sel')) g.classList.remove('sel');
        if (key != null) { const g = plan.querySelector('.pbx[data-pbox="' + key + '"]'); if (g) g.classList.add('sel'); }
      };
      window.__selectBox = selectBox;
      plan.addEventListener('pointerdown', e => { if (state.selBox != null && !(e.target.closest && e.target.closest('.pbx'))) selectBox(null); }, true);
      const toSheet = (g, e) => { const svg = g.ownerSVGElement, m = svg && svg.getScreenCTM(); if (!m) return null; const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(m.inverse()); return [q.x, q.y]; };
      plan.addEventListener('pointerdown', e => {
        const g = e.target.closest && e.target.closest('.pbx'); if (!g || (e.button && e.button !== 0) || state.busy || state.sheet > 0) return;
        if (state.selBox !== g.dataset.pbox) { e.preventDefault(); selectBox(g.dataset.pbox); return; }   // the first click selects the box; then it can be dragged, or resized by its corner
        const s0 = toSheet(g, e); if (!s0) return; e.preventDefault();
        const nv = k => +g.dataset[k];
        d = { g, key: g.dataset.pbox, rs: !!e.target.closest('.pbr'), s0, x: nv('x'), y: nv('y'), w: nv('w'), h: nv('h'), k: nv('k'), nx: nv('x'), ny: nv('y'), nk: nv('k'), panel: plan.querySelector('#' + IDS[g.dataset.pbox]) };
        try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        g.classList.add('drag');
      });
      plan.addEventListener('pointermove', e => {
        if (!d) return; const s1 = toSheet(d.g, e); if (!s1) return;
        const vb = d.g.ownerSVGElement.viewBox.baseVal, dx = s1[0] - d.s0[0], dy = s1[1] - d.s0[1];
        let tf;
        if (d.rs) {   // the corner: the box keeps its top left corner and grows or shrinks in proportion
          const r = Math.min(3 / d.k, Math.max(0.3 / d.k, Math.max(20, d.w + dx) / d.w)); d.nk = d.k * r; d.nx = d.x; d.ny = d.y;
          tf = 'translate(' + d.x + ' ' + d.y + ') scale(' + r.toFixed(4) + ') translate(' + (-d.x) + ' ' + (-d.y) + ')';
        } else {
          d.nx = Math.min(Math.max(d.x + dx, vb.x + 2), vb.x + vb.width - 2 - d.w); d.ny = Math.min(Math.max(d.y + dy, vb.y + 2), vb.y + vb.height - 2 - d.h); d.nk = d.k;
          tf = 'translate(' + (d.nx - d.x).toFixed(2) + ' ' + (d.ny - d.y).toFixed(2) + ')';
        }
        if (d.panel) d.panel.setAttribute('transform', tf); d.g.setAttribute('transform', d.rs ? '' : tf);
      });
      const end = e => {
        if (!d) return; const q = d; d = null; q.g.classList.remove('drag');
        if (Math.abs(q.nx - q.x) + Math.abs(q.ny - q.y) + Math.abs(q.nk - q.k) < 0.01) return;
        state.boxOver[q.key] = { x: q.nx, y: q.ny, k: q.nk }; renderSoon(q.rs ? 'Resizing box…' : 'Moving box…');
      };
      plan.addEventListener('pointerup', end); plan.addEventListener('pointercancel', end);
      plan.addEventListener('dblclick', e => { const g = (document.elementsFromPoint(e.clientX, e.clientY).find(n => n.classList && n.classList.contains('pbm')) || {}).parentNode; if (!g || !g.dataset || !state.boxOver[g.dataset.pbox]) return; delete state.boxOver[g.dataset.pbox]; renderSoon('Putting the box back…'); });
    })();
    (function () {
      const plan = $('plan'); let drag = null, lastTap = null;
      const selectNote = (id, key) => {   // one click selects a callout or text box (its look can then be changed); a double-click opens its text
        if (id != null && key == null) key = 'u' + id;
        if (key != null && window.__clearObjSel) window.__clearObjSel('note');
        state.selNote = id == null ? null : id; state.selCnKey = key == null ? null : key; for (const g of plan.querySelectorAll('.cn.sel')) g.classList.remove('sel');
        if (key != null) { const g = plan.querySelector('.cn[data-key="' + key + '"]'); if (g) g.classList.add('sel'); }
        noteUi(id != null ? userNote(id) : null); if (window.__noteSel) window.__noteSel(id);
      };
      // right-click your own callout or text box: its properties (the look), edit its wording, delete it
      plan.addEventListener('contextmenu', e => { const g = e.target.closest && e.target.closest('.cn'); if (!g || g.dataset.uid == null || state.tool || state.sheet > 0 || !window.__cmShow) return;
        e.preventDefault(); e.stopImmediatePropagation(); selectNote(g.dataset.uid, g.dataset.key); const u = userNote(g.dataset.uid);
        window.__cmShow(e.clientX, e.clientY, [{ head: u && u.kind === 'textbox' ? 'Text box' : 'Callout' }, ...(window.__propsFly ? [{ label: 'Properties…', fn: () => window.__propsFly(true) }] : []),
          { label: 'Edit the wording…', fn: () => { const r = g.getBoundingClientRect(); g.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); } },
          { label: 'Delete', key: 'Del', fn: () => { const b = $('dDel'); if (b) b.click(); } }]); }, true);
      // the look of callouts and text boxes: the controls show (and change) the selected one, or the look new ones get
      const NP = { col: ['nCol', '#000000'], fill: ['nFill', '#ffffff'], fillOp: ['nFillOp', 100], op: ['nOp', 100], lw: ['nLw', '0.25'], ls: ['nLs', 'solid'], fcol: ['nFcol', '#000000'] };
      function noteUi(u) {
        const o = u ? SP_noteSt(u) : state.noteDef;
        for (const k in NP) $(NP[k][0]).value = String(o[k] != null ? o[k] : NP[k][1]);
        $('nFszAuto').checked = !o.fsz; $('nFsz').disabled = !o.fsz; if (o.fsz) $('nFsz').value = String(o.fsz);
        for (const b of document.querySelectorAll('.nbt[data-al]')) b.classList.toggle('on', (o.al || 'l') === b.dataset.al);
        for (const b of document.querySelectorAll('.nbt[data-st]')) b.classList.toggle('on', !!o[b.dataset.st]);
        for (const b of document.querySelectorAll('.nbt[data-sz]')) b.classList.toggle('on', (o.sz || 'm') === b.dataset.sz && !o.fsz);
      }
      const SP_noteSt = u => { const o = {}; for (const k of SP.NOTE_KEYS) if (u[k] != null && u[k] !== false) o[k] = u[k]; if (o.fill == null && u.bg && u.bg in SP.NOTE_BG) { if (SP.NOTE_BG[u.bg]) o.fill = SP.NOTE_BG[u.bg]; else o.fillOp = 0; } return o; };
      const setNote = (k, v) => {
        const u = state.selNote != null ? userNote(state.selNote) : null, tgt = u || state.noteDef;
        if (u && window.__undoPush) window.__undoPush();
        if (u && u.bg && (k === 'fill' || k === 'fillOp')) { const o0 = SP_noteSt(u); if (o0.fill) u.fill = o0.fill; if (o0.fillOp != null) u.fillOp = o0.fillOp; delete u.bg; }
        const dflt = NP[k] ? String(NP[k][1]) : null;
        if (v == null || v === false || (dflt != null && String(v) === dflt) || (k === 'al' && v === 'l')) delete tgt[k]; else tgt[k] = v;
        noteUi(u); if (u) renderSoon('Updating the callout…');
      };
      for (const k in NP) $(NP[k][0]).addEventListener('change', () => { const el = $(NP[k][0]); setNote(k, el.type === 'number' ? Math.max(0, Math.min(100, +el.value || 0)) : el.value); });
      $('nFsz').addEventListener('change', () => setNote('fsz', +$('nFsz').value));
      $('nFszAuto').addEventListener('change', () => setNote('fsz', $('nFszAuto').checked ? null : +$('nFsz').value));
      for (const b of document.querySelectorAll('.nbt[data-al]')) b.addEventListener('click', () => setNote('al', b.dataset.al));
      for (const b of document.querySelectorAll('.nbt[data-st]')) b.addEventListener('click', () => {
        const k = b.dataset.st, u = state.selNote != null ? userNote(state.selNote) : null, cur = !!(u ? u[k] : state.noteDef[k]);
        if (!cur && (k === 'sup' || k === 'sub')) { const o = k === 'sup' ? 'sub' : 'sup'; const tgt = u || state.noteDef; delete tgt[o]; }
        setNote(k, cur ? null : true);
      });
      const setSize = (sz, u) => {   // small / medium / large: the text goes back to auto size, scaled with its arrowhead; a wrapped box keeps its line breaks
        if (u === undefined) u = state.selNote != null ? userNote(state.selNote) : null; const tgt = u || state.noteDef, f0 = (+tgt.fsz > 0) ? null : (SP.NOTE_SZ[tgt.sz] || 1), f1 = SP.NOTE_SZ[sz] || 1;
        if (u && window.__undoPush) window.__undoPush();
        if (u && +u.ww > 0 && f0) u.ww = +(u.ww * f1 / f0).toFixed(2);
        delete tgt.fsz; if (sz === 'm') delete tgt.sz; else tgt.sz = sz; noteUi(u); if (u) renderSoon('Resizing the callout…');
      };
      for (const b of document.querySelectorAll('.nbt[data-sz]')) b.addEventListener('click', () => setSize(b.dataset.sz));
      window.__noteSize = (u, sz) => setSize(sz, u);
      noteUi(null);
      window.__selectNote = selectNote;
      plan.addEventListener('pointerdown', e => { if (state.selCnKey != null && !(e.target.closest && e.target.closest('.cn'))) selectNote(null); }, true);
      // one selection at a time: shapes, callouts and the info boxes
      window.__clearObjSel = except => {
        if (except !== 'drn' && state.selDrn) { state.selDrn = null; renderSoon(); }
        if (except !== 'det' && state.selDet != null) { state.selDet = null; renderSoon(); }
        if (except !== 'shape' && state.sel != null && window.__selectShape) window.__selectShape(null);
        if (except !== 'note' && state.selCnKey != null) selectNote(null);
        if (except !== 'box' && window.__selectBox) window.__selectBox(null);
      };
      document.addEventListener('keydown', e => {
        const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return; if (!$('noteDlg').hidden || state.selNote == null || state.sel || state.tool) return;
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); const u = userNote(state.selNote); if (!u) return; if (window.__undoPush) window.__undoPush(); state.userNotes = state.userNotes.filter(x => x !== u); selectNote(null); renderSoon('Deleting callout…'); }
        else if (e.key === 'Escape') selectNote(null);
      });
      const toUser = (g, e) => { const m = g.parentNode.getScreenCTM(), svg = g.ownerSVGElement; if (!m || !svg) return null; const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(m.inverse()); return [q.x, q.y]; };
      plan.addEventListener('pointerdown', e => {
        const g = e.target.closest && e.target.closest('.cn'); if (!g || (e.button && e.button !== 0) || state.busy || state.sheet > 0) return;
        if (g.dataset.key !== state.selCnKey && !g.dataset.dbox && !g.dataset.loc) {   // the first click only selects it (grips show); then it can be dragged, and a double-click edits its text
          e.preventDefault(); selectNote(g.dataset.uid != null ? g.dataset.uid : null, g.dataset.key); lastTap = { id: g.dataset.uid != null ? 'u' + g.dataset.uid : g.dataset.key, t: Date.now() }; return;
        }
        const s0 = toUser(g, e); if (!s0) return; e.preventDefault();
        const nv = k => +g.dataset[k], uid = g.dataset.uid, tip = !!(e.target.closest('.cna') || e.target.closest('.cnh'));
        drag = { g, s0, c0: [e.clientX, e.clientY], uid, rs: !!(uid && e.target.closest('.cnr')), tip: tip && !g.dataset.dbox && !g.dataset.loc, dbox: !!g.dataset.dbox, loc: !!g.dataset.loc, stub: nv('stub'), key: g.dataset.key, p: [nv('px'), nv('py')], x0: nv('x0'), y0: nv('y0'), w: nv('w'), h: nv('h'), ah: nv('ah'), aw: nv('aw'), land: nv('land'), d: null, box: g.querySelector('.cnb'), ld: g.querySelector('.cnl'), ar: g.querySelector('.cna'), hd: g.querySelector('.cnh') };
        try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        g.classList.add('drag');
      });
      plan.addEventListener('pointermove', e => {
        if (!drag) return; const s1 = toUser(drag.g, e); if (!s1) return;
        const vb = drag.g.ownerSVGElement.viewBox.baseVal, dx = s1[0] - drag.s0[0], dy = s1[1] - drag.s0[1];
        if (drag.loc) {   // the subject site callout on the locality plan: the box moves, the leader stays on the site
          const x0 = Math.min(Math.max(drag.x0 + dx, vb.x + 2), vb.x + vb.width - 2 - drag.w), y0 = Math.min(Math.max(drag.y0 + dy, vb.y + 2), vb.y + vb.height - 2 - drag.h);
          drag.d = [x0 - drag.x0, y0 - drag.y0]; drag.box.setAttribute('transform', 'translate(' + drag.d[0].toFixed(2) + ' ' + drag.d[1].toFixed(2) + ')');
          const bx = x0 + drag.w / 2, by = y0 + drag.h / 2, sd = bx < drag.p[0] ? 1 : -1, ex = bx + sd * drag.w / 2;
          drag.ld.setAttribute('d', 'M' + ex.toFixed(2) + ' ' + by.toFixed(2) + 'L' + (ex + sd * drag.stub).toFixed(2) + ' ' + by.toFixed(2) + 'L' + drag.p[0] + ' ' + drag.p[1]); return;
        }
        if (drag.dbox) {   // the drainage catchment box: no leader, it just moves
          const x0 = Math.min(Math.max(drag.x0 + dx, vb.x + 2), vb.x + vb.width - 2 - drag.w), y0 = Math.min(Math.max(drag.y0 + dy, vb.y + 2), vb.y + vb.height - 2 - drag.h);
          drag.d = [x0 - drag.x0, y0 - drag.y0]; drag.box.setAttribute('transform', 'translate(' + drag.d[0].toFixed(2) + ' ' + drag.d[1].toFixed(2) + ')'); return;
        }
        if (drag.rs) {   // the corner of a callout of your own: the width it wraps to (the height always follows the text)
          const w1 = Math.max(8 * state.ts, drag.w + dx); drag.d = [w1 - drag.w, 0]; drag.w1 = w1;
          const bp = drag.box.querySelector('path'), rr = drag.g.querySelector('.cnr'); bp.setAttribute('d', 'M' + drag.x0.toFixed(2) + ' ' + drag.y0.toFixed(2) + 'H' + (drag.x0 + w1).toFixed(2) + 'V' + (drag.y0 + drag.h).toFixed(2) + 'H' + drag.x0.toFixed(2) + 'Z'); bp.setAttribute('stroke-dasharray', '1.5 1');
          if (rr) rr.setAttribute('x', (drag.x0 + w1 - 2.2 * state.ts).toFixed(2)); return;
        }
        if (drag.tip) {   // the arrowhead: the box stays, the leader stretches
          const px = Math.min(Math.max(drag.p[0] + dx, vb.x + 1), vb.x + vb.width - 1), py = Math.min(Math.max(drag.p[1] + dy, vb.y + 1), vb.y + vb.height - 1);
          drag.d = [px - drag.p[0], py - drag.p[1]];
          const gm = SP.connGeom([px, py], { x0: drag.x0, x1: drag.x0 + drag.w, y0: drag.y0, y1: drag.y0 + drag.h }, drag.ah, drag.aw, drag.land); drag.ld.setAttribute('d', gm.leaderD); drag.ar.setAttribute('d', gm.arrowD);
          if (drag.hd) { drag.hd.setAttribute('cx', px.toFixed(2)); drag.hd.setAttribute('cy', py.toFixed(2)); }
          return;
        }
        const x0 = Math.min(Math.max(drag.x0 + dx, vb.x + 2), vb.x + vb.width - 2 - drag.w), y0 = Math.min(Math.max(drag.y0 + dy, vb.y + 2), vb.y + vb.height - 2 - drag.h);
        drag.d = [x0 - drag.x0, y0 - drag.y0]; drag.box.setAttribute('transform', 'translate(' + drag.d[0].toFixed(2) + ' ' + drag.d[1].toFixed(2) + ')');
        if (!drag.ld) return;   // a text box has no leader
        const gm = SP.connGeom(drag.p, { x0, x1: x0 + drag.w, y0, y1: y0 + drag.h }, drag.ah, drag.aw, drag.land); drag.ld.setAttribute('d', gm.leaderD); drag.ar.setAttribute('d', gm.arrowD);
      });
      const end = e => {
        if (!drag) return; const d = drag; drag = null; d.g.classList.remove('drag');
        const moved = d.d && Math.abs(d.d[0]) + Math.abs(d.d[1]) > 0.3, tapped = e && e.type === 'pointerup' && Math.hypot(e.clientX - d.c0[0], e.clientY - d.c0[1]) < 6;
        if (d.loc) { if (d.d && Math.abs(d.d[0]) + Math.abs(d.d[1]) > 0.3) { state.noteOver.loc = [d.x0 + d.d[0], d.y0 + d.d[1]]; renderSoon('Moving callout…'); } return; }
        if (d.dbox) { if (d.d && Math.abs(d.d[0]) + Math.abs(d.d[1]) > 0.3) { state.noteOver.drain = [d.x0 + d.d[0], d.y0 + d.d[1]]; renderSoon('Moving box…'); } return; }
        const u = d.uid ? userNote(d.uid) : null;
        if (u && d.rs) {   // resized: wrap to the new width; the top left corner of the box stays where it was
          if (!d.w1 || Math.abs(d.w1 - d.w) < 0.3) return;
          const pad = (+u.fsz > 0 ? +u.fsz * 0.35278 : 4.3 * (SP.NOTE_SZ[u.sz] || 1)) * state.ts * 0.5, ww = Math.max(4, (d.w1 - 2 * pad) / state.ts), z = SP.userNoteSize(u.text, ww, state.ts, u);
          if (window.__undoPush) window.__undoPush(); u.ww = +ww.toFixed(2);
          u.off = [d.x0 + z.W / 2 - d.p[0], d.y0 + z.H / 2 - d.p[1]]; renderSoon('Resizing callout…'); return;
        }
        const dbl = id => { const now = Date.now(), r = lastTap && lastTap.id === id && now - lastTap.t < 450; lastTap = r ? null : { id, t: now }; return r; };
        if (u && !d.tip && tapped) { if (dbl('u' + u.id)) openNote(u); else selectNote(u.id); return; }   // one click selects a callout of your own, a double-click edits its text
        if (!u && !d.tip && tapped && d.key && /^(sewer|water):/.test(d.key) && dbl(d.key)) { openNote({ auto: d.key, text: [...d.g.querySelectorAll('.cnb text')].map(t => t.textContent).join('\n') }); return; }   // a property connection note: edit its wording
        if (!moved) return;
        const bcx = d.x0 + d.w / 2, bcy = d.y0 + d.h / 2;
        if (u && window.__undoPush) window.__undoPush();
        if (d.tip) {   // the arrow end moved; the box stays where it is
          const X = d.p[0] + d.d[0], Y = d.p[1] + d.d[1], g = SP.sheetToGround(state.model, drawOpts(), X, Y);
          if (u) { u.x = g[0]; u.y = g[1]; u.off = [bcx - X, bcy - Y]; } else { state.tipOver[d.key] = [g[0], g[1]]; state.noteOver[d.key] = [bcx - X, bcy - Y]; }
        } else if (u) u.off = [bcx + d.d[0] - d.p[0], bcy + d.d[1] - d.p[1]];
        else state.noteOver[d.key] = [bcx + d.d[0] - d.p[0], bcy + d.d[1] - d.p[1]];
        renderSoon('Moving callout…');
      };
      plan.addEventListener('pointerup', end); plan.addEventListener('pointercancel', end);
    })();
    // drawing tools: line, polyline, polygon and circle. Click to place points (a line and a circle take two clicks; a polyline or polygon is ended with a double-click, Enter or the Finish button).
    // With Edit objects picked, click a drawing to select it: drag it to move it (Ctrl copies it, Shift keeps the move straight), drag its round handles to reshape it, double-click a corner to remove it or an edge to add one, press Delete to remove it.
