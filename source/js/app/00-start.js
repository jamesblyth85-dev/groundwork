// ==============================================================================================================
// app/00-start.js – The start of the page code (the UI): the state of the drawing, status messages and the loading notice. Everything in js/app/ runs only in a browser
// and reaches the engine through SP. Files 10 to 16 are the inside of init(), which wires the page up once it has loaded.
// ==============================================================================================================
/* =========================================================================
   Browser UI glue
   ========================================================================= */
if (typeof document !== 'undefined') (() => {
  const $ = id => document.getElementById(id);
  let state = { ovs: [], mlayers: [{ id: 'm0', name: 'MARKUP', on: true }], curLayer: 'm0', markupsOn: true, noteDef: {}, details: [], sheet: 0, selNote: null, hoseOv: {}, bldHide: false, viewOff: [0, 0], boxOver: {}, tipOver: {}, shapes: [], shapeSeq: 1, tool: null, sel: null, extra: [], preset: 'concept', frame: 'pbg', sideTable: false, ts: 1, svcBefore: null, planType: 'sketch', rec: null, model: null, imageHref: null, imageKey: null, busy: false, addrEdited: false, noteOver: {}, noteText: {}, userNotes: [], noteSeq: 1, tipIdx: 0, tipsOff: false };

  const store = {   // nothing is remembered between sessions: every open starts from the defaults
    get(k, d) { return d; },
    set(k, v) { /* not kept */ }
  };

  function today() {
    const d = new Date(); const p = n => String(n).padStart(2, '0');
    return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + String(d.getFullYear()).slice(2);
  }

  const isSmall = () => /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 900);
  const outDpi = () => isSmall() ? 100 : 150;   // A1: 150 dpi is already ~17 Mpx
  function setStatus(msg, kind) {
    const el = $('status'); el.className = 'status ' + (kind || ''); el.textContent = msg || '';
    if ($('loading').classList.contains('on') && msg && !kind) $('loadingMsg').textContent = msg;   // progress messages also show in the floating notice
  }
  // floating "working" notice (visible wherever the page is scrolled) and a dimmed plan while it refreshes
  function showLoading(msg, light) {   // light: the plan is not dimmed (the aerial tiles coming in show on it)
    $('loadingMsg').textContent = msg || 'Updating plan…'; $('loading').classList.add('on'); $('plan').classList.toggle('updating', !light);
  }
  let svcLoading = 0;
