// ==============================================================================================================
// app/10-init-start.js – init(): run once when the page has loaded. Its body carries on through files 11 to 16.
// ==============================================================================================================
  function init() {
    setTimeout(setupAciPicker, 0);
    if ($('srcPane')) $('srcPane').hidden = false;
    // ---- detail references on the layout: click one to select it (Properties: its look and text); Shift + drag its text to move the text
    { const plan = $('plan'); let dd = null;
      const detSet = (i, fn, msg) => { const d = state.details[i]; if (!d) return; if (window.__undoPush) window.__undoPush(); d.ref = Object.assign({}, d.ref || {}); fn(d.ref); for (const k of Object.keys(d.ref)) if (d.ref[k] == null || d.ref[k] === '') delete d.ref[k]; renderSoon(msg); };
      window.__detSet = detSet;
      plan.addEventListener('pointerdown', e => {
        if (e.button || state.sheet > 0 || !state.model || state.model.locality) return; const t = e.target.closest && e.target.closest('.detr, .dett'), canvasHand = $('wsCanvas') && $('wsCanvas').classList.contains('hand');
        if (!t) { if (state.selDet != null && !state.tool) { state.selDet = null; renderSoon(); } return; }
        if (canvasHand || (state.tool && !/^edit/.test(state.tool))) return;
        const i = +t.dataset.di; e.preventDefault(); e.stopImmediatePropagation();
        if (window.__clearObjSel) window.__clearObjSel('det'); if (state.selDet !== i) { state.selDet = i; renderSoon(); }
        if (e.shiftKey && t.classList.contains('dett')) { const svg = plan.querySelector('svg'); try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } dd = { i, svg, el: t, c0: [e.clientX, e.clientY], moved: false }; }
        else setStatus('Detail reference ' + (i + 1) + ' selected: change its look and text in Properties. Hold Shift and drag its text to move the text.', 'ok');
      }, true);
      const sheetPt = (svg, e) => { const m = svg.getScreenCTM(), pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(m.inverse()); return [q.x, q.y]; };
      plan.addEventListener('pointermove', e => { if (!dd) return; e.stopImmediatePropagation(); const a = sheetPt(dd.svg, { clientX: dd.c0[0], clientY: dd.c0[1] }), b = sheetPt(dd.svg, e); dd.moved = dd.moved || Math.hypot(e.clientX - dd.c0[0], e.clientY - dd.c0[1]) > 2; dd.el.setAttribute('transform', 'translate(' + (b[0] - a[0]).toFixed(2) + ' ' + (b[1] - a[1]).toFixed(2) + ')'); }, true);
      plan.addEventListener('pointerup', e => { if (!dd) return; e.stopImmediatePropagation(); const was = dd; dd = null; if (!was.moved) return;
        const pan = [+$('panx').value || 0, -(+$('pany').value || 0)], a = sheetPt(was.svg, { clientX: was.c0[0], clientY: was.c0[1] }), b = sheetPt(was.svg, e), ga = SP.sheetToGround(state.model, { pan }, a[0], a[1]), gb = SP.sheetToGround(state.model, { pan }, b[0], b[1]);
        detSet(was.i, r => { const o0 = Array.isArray(r.toff) ? r.toff : [0, 0]; r.toff = [+(o0[0] + gb[0] - ga[0]).toFixed(3), +(o0[1] + gb[1] - ga[1]).toFixed(3)]; }, 'Moving the text…'); }, true);
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.selDet != null && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) { state.selDet = null; renderSoon(); } });
    }
    // ---- proposed stormwater network (Drainage → Pits and pipes): click to place pits, each joined to the last by a pipe; select, drag, right-click and
    // Properties to change them; surface levels from the surfaces in use, inverts from the cover, grade and drops in Settings → Drainage design
