// ==============================================================================================================
// password.js – the password screen shown when the page opens (4006). It is a lock on the door, not a safe: it keeps casual
// visitors out, but the page itself is public. Unlocked once per browser tab (sessionStorage).
// ==============================================================================================================
(function () {   // (a lock on the door, not a safe: it keeps casual visitors out; the page itself is still public)
  var g = document.getElementById('pwGate'), f = g.querySelector('form'), inp = document.getElementById('pwIn'), err = g.querySelector('.pwE'), app = String(window.__GW_APP || '').toLowerCase() === 'sandpit' ? 'Sandpit' : 'Groundwork', key = 'pwOk_' + app;
  g.querySelector('.pwT').innerHTML = app === 'Sandpit' ? 'SAND<i>PIT</i>' : 'GROUND<i>WORK</i>';
  var h = function (t) { var x = 2166136261; for (var i = 0; i < t.length; i++) { x ^= t.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x; };
  var focus = function () { try { inp.focus(); } catch (e) { /* later */ } };
  var ok = false; try { ok = sessionStorage.getItem(key) === '1'; } catch (e) { ok = false; }
  var block = function (e) { if (g.hidden || (e.target && g.contains(e.target))) return; e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault();
    if (e.type === 'keydown') { if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) inp.value += e.key; else if (e.key === 'Enter') f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit', { cancelable: true })); }
    if (e.type === 'keydown' || e.type === 'pointerdown' || e.type === 'mousedown') setTimeout(focus, 0); };   // (whatever is pressed or clicked goes to the password box)
  var evs = ['keydown', 'keyup', 'keypress', 'pointerdown', 'mousedown', 'click', 'wheel', 'contextmenu', 'touchstart', 'dragover', 'drop', 'paste'];
  var open = function () { g.hidden = true; for (var i = 0; i < evs.length; i++) window.removeEventListener(evs[i], block, true); document.documentElement.style.overflow = ''; };
  if (ok) { open(); return; }
  for (var i = 0; i < evs.length; i++) window.addEventListener(evs[i], block, { capture: true, passive: false });
  document.documentElement.style.overflow = 'hidden';
  focus(); setTimeout(focus, 50); window.addEventListener('load', focus);
  f.addEventListener('submit', function (e) { e.preventDefault();
    if (h(inp.value.trim()) === 3600682263) { try { sessionStorage.setItem(key, '1'); } catch (x) { /* no storage */ } open(); }
    else { err.textContent = 'Incorrect password'; inp.value = ''; f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); focus(); } });
})();
