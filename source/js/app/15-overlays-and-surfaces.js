// ==============================================================================================================
// app/15-overlays-and-surfaces.js – (inside init) Imported overlays (PDF, DXF, pictures): placing, cropping and locating them; surfaces brought in from files; the question dialog (__ask).
// ==============================================================================================================
    (function () {   // proposed site plan: import a PDF or DXF, lay it over the plan, and move / rotate / scale / crop / locate it
      const plan = $('plan'), NS = 'http://www.w3.org/2000/svg';
      let mode = null, drag = null, pts3 = [], crop0 = null, importTok = 0;
      const panNow = () => [+$('panx').value || 0, -(+$('pany').value || 0)];
      const tfNow = () => SP.makeTransform(Object.assign({}, state.model.plan, { panX: panNow()[0], panY: panNow()[1] }));
      const svgEl = () => plan.querySelector('svg');
      const toSheet = e => { const svg = svgEl(), m = svg && svg.getScreenCTM(); if (!m) return null; const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(m.inverse()); return [q.x, q.y]; };
      const toGround = q => SP.sheetToGround(state.model, { pan: panNow() }, q[0], q[1]);
      const pxK = () => { const svg = svgEl(); return svg ? (svg.getBoundingClientRect().width / svg.viewBox.baseVal.width) || 1 : 1; };   // screen pixels per sheet mm
      const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
      const unb64 = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
      const PT = 0.352778e-3;   // metres of paper in one PDF point
      const normDeg = a => { a = ((a % 360) + 360) % 360; return a > 180 ? a - 360 : a; };
      const hint = t => { $('ovHint').textContent = t || ''; };

      // ---- PDF: the page's drawing operations become lines, fills and text (in points, y up)
      async function loadPdfjs() {
        if (window.pdfjsLib) return;
        const s = document.createElement('script'); s.textContent = $('pdfsrc').textContent; document.head.appendChild(s);
        if (!window.pdfjsLib) throw new Error('the PDF reader could not start');
        pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([$('pdfwsrc').textContent], { type: 'text/javascript' }));
      }
      // ---- DWG: read in the page by LibreDWG (libredwg-web, WebAssembly, GPL-3.0), written out as a DXF and read like any other DXF. Nothing leaves the computer.
      let dwgLib = null;
      async function loadDwg() {
        if (dwgLib) return dwgLib;
        const b64 = s => Uint8Array.from(atob(s.trim()), c => c.charCodeAt(0));
        const gz = b64($('dwgwasm').textContent), wasm = new Uint8Array(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
        const url = URL.createObjectURL(new Blob([b64($('dwgsrc').textContent)], { type: 'text/javascript' }));
        try { const mod = await import(url); dwgLib = await mod.default({ wasmBinary: wasm, locateFile: f => f, print: () => {}, printErr: () => {} }); /* locateFile: the wasm is given, not fetched */ } finally { URL.revokeObjectURL(url); }
        return dwgLib;
      }
      const isDwg = (bytes, name) => /\.dwg$/i.test(name || '') || (bytes[0] === 0x41 && bytes[1] === 0x43 && bytes[2] === 0x31 && bytes[3] === 0x30);   // "AC10.." version header
      async function dwgToDoc(bytes) {
        const L = await loadDwg(), inF = 'in' + Date.now() + '.dwg', outF = inF.replace('.dwg', '.dxf'); let txt = '';
        L.FS.writeFile(inF, bytes);
        try { const r = L.dwg_write_dxf(inF, outF); let out = null; try { out = L.FS.readFile(outF); } catch (e) { /* none written */ } if (!out || !out.length) throw new Error('that DWG could not be read (LibreDWG error ' + r + '). Save it as a DXF from CAD instead'); txt = new TextDecoder('utf-8').decode(out); }
        finally { try { L.FS.unlink(inF); } catch (e) { /* ignore */ } try { L.FS.unlink(outF); } catch (e) { /* ignore */ } }
        const doc = SP.parseDxf(txt); doc.src = 'dwg'; Object.defineProperty(doc, '_txt', { value: txt, enumerable: false, writable: true }); return doc;
      }
      async function pdfToDoc(bytes, pageNo) {
        await loadPdfjs();
        const pdf = await pdfjsLib.getDocument({ data: bytes.slice(), disableFontFace: true, isEvalSupported: false, useSystemFonts: false }).promise;
        const pages = pdf.numPages; pageNo = Math.min(Math.max(1, pageNo | 0 || 1), pages);
        const page = await pdf.getPage(pageNo), vp = page.getViewport({ scale: 1 }), H = vp.height, V = vp.transform, OPS = pdfjsLib.OPS;
        const toL = (x, y) => [V[0] * x + V[2] * y + V[4], H - (V[1] * x + V[3] * y + V[5])], vScale = Math.sqrt(Math.abs(V[0] * V[3] - V[1] * V[2])) || 1;
        const mul = (A, B) => [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3], A[4] * B[0] + A[5] * B[2] + B[4], A[4] * B[1] + A[5] * B[3] + B[5]];
        const ol = await page.getOperatorList(), fa = ol.fnArray, aa = ol.argsArray, prims = [];
        let ctm = [1, 0, 0, 1, 0, 0], stack = [], sc = '#000000', fc = '#000000', lw = 1, fillPat = false, sub = [], cur = null;
        const hexOf = a => { if (typeof a === 'string') return /^#/.test(a) ? a : '#000000'; if (a && a.length === 3) return ovHexJs(a[0], a[1], a[2]); if (a && a.length === 1) return ovHexJs(a[0], a[0], a[0]); return '#000000'; };
        const ovHexJs = (r, g, b) => { const h = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'); return '#' + h(r) + h(g) + h(b); };
        const cmyk = a => { const k = a[3]; return ovHexJs(255 * (1 - a[0]) * (1 - k), 255 * (1 - a[1]) * (1 - k), 255 * (1 - a[2]) * (1 - k)); };
        const light = h => { const m = /^#(..)(..)(..)$/.exec(h); return !!m && Math.min(parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)) >= 0xf2; };   // white: a background or a mask, not drawing
        const sx = () => Math.sqrt(Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2])) * vScale;
        const P = (x, y) => toL(ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]);
        const mv = (x, y) => { cur = { P: [P(x, y)], c: false }; sub.push(cur); };
        const ln = (x, y) => { if (!cur) mv(x, y); else cur.P.push(P(x, y)); };
        const cv = (x1, y1, x2, y2, x3, y3) => {
          if (!cur) mv(x1, y1); const a = cur.P[cur.P.length - 1], b = P(x1, y1), c = P(x2, y2), d = P(x3, y3);
          for (let i = 1; i <= 8; i++) { const t = i / 8, u = 1 - t; cur.P.push([u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]); }
        };
        const close = () => { if (cur) { cur.c = true; const f = cur.P[0]; cur = { P: [f], c: false, cont: true }; sub.push(cur); } };
        const construct = (opsA, co) => {
          let k = 0;
          for (const op of opsA) {
            if (op === OPS.moveTo) { mv(co[k], co[k + 1]); k += 2; }
            else if (op === OPS.lineTo) { ln(co[k], co[k + 1]); k += 2; }
            else if (op === OPS.curveTo) { cv(co[k], co[k + 1], co[k + 2], co[k + 3], co[k + 4], co[k + 5]); k += 6; }
            else if (op === OPS.curveTo2) { cv2(co[k], co[k + 1], co[k + 2], co[k + 3]); k += 4; }
            else if (op === OPS.curveTo3) { cv(co[k], co[k + 1], co[k + 2], co[k + 3], co[k + 2], co[k + 3]); k += 4; }
            else if (op === OPS.closePath) close();
            else if (op === OPS.rectangle) { const x = co[k], y = co[k + 1], w = co[k + 2], h = co[k + 3]; mv(x, y); ln(x + w, y); ln(x + w, y + h); ln(x, y + h); close(); k += 4; }
          }
        };
        const cv2 = (x2, y2, x3, y3) =>   /* the v operator: the first control point is the current point */ { const a = cur ? cur.P[cur.P.length - 1] : P(x2, y2), b = a, c = P(x2, y2), d = P(x3, y3); if (!cur) mv(x2, y2); for (let i = 1; i <= 8; i++) { const t = i / 8, u = 1 - t; cur.P.push([u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]); } };
        const paths = () => sub.filter(s => !(s.cont && s.P.length < 2)).filter(s => s.P.length >= 2 || s.c);
        const doStroke = isClose => {
          if (light(sc)) return; const w = Math.max(0.1, Math.min(0.7, lw * sx() * 0.3528));
          for (const s of paths()) { if (s.P.length < 2) continue; prims.push({ k: 'p', P: s.P, c: s.c || (isClose && s.P.length > 2), col: sc, w, wt: Math.max(0.05, lw * sx() * 0.3528), lay: '' }); }
        };
        const doFill = () => {
          const L = paths().map(s => s.P).filter(p => p.length >= 3); if (!L.length) return;
          if (!fillPat && light(fc)) return;
          prims.push({ k: 'f', L, col: fillPat ? '#808080' : fc, a: fillPat ? 0.3 : 1, hatch: true, fillPat, lay: '' });
        };
        for (let i = 0; i < fa.length; i++) {
          const op = fa[i], a = aa[i];
          switch (op) {
            case OPS.save: stack.push({ ctm, sc, fc, lw, fillPat }); break;
            case OPS.restore: { const s = stack.pop(); if (s) { ctm = s.ctm; sc = s.sc; fc = s.fc; lw = s.lw; fillPat = s.fillPat; } break; }
            case OPS.transform: ctm = mul(a, ctm); break;
            case OPS.paintFormXObjectBegin: stack.push({ ctm, sc, fc, lw, fillPat }); if (a && a[0]) ctm = mul(a[0], ctm); break;
            case OPS.paintFormXObjectEnd: { const s = stack.pop(); if (s) { ctm = s.ctm; sc = s.sc; fc = s.fc; lw = s.lw; fillPat = s.fillPat; } break; }
            case OPS.setLineWidth: lw = a[0]; break;
            case OPS.setGState: for (const kv of a[0] || []) if (kv[0] === 'LW') lw = kv[1]; break;
            case OPS.setStrokeRGBColor: case OPS.setStrokeGray: sc = hexOf(a); break;
            case OPS.setFillRGBColor: case OPS.setFillGray: fc = hexOf(a); fillPat = false; break;
            case OPS.setStrokeCMYKColor: sc = cmyk(a); break;
            case OPS.setFillCMYKColor: fc = cmyk(a); fillPat = false; break;
            case OPS.setStrokeColorN: if (a && typeof a[0] === 'string' && !/^#/.test(a[0])) { /* a pattern */ } else if (a && a.length === 3) sc = hexOf(a); break;
            case OPS.setFillColorN: if (a && a.length && typeof a[0] === 'string' && !/^#/.test(a[0])) fillPat = true; else if (a && a.length === 3) { fc = hexOf(a); fillPat = false; } break;
            case OPS.constructPath: construct(a[0], a[1]); break;
            case OPS.moveTo: mv(a[0], a[1]); break; case OPS.lineTo: ln(a[0], a[1]); break;
            case OPS.curveTo: cv(a[0], a[1], a[2], a[3], a[4], a[5]); break; case OPS.closePath: close(); break;
            case OPS.rectangle: construct([OPS.rectangle], a); break;
            case OPS.stroke: doStroke(false); sub = []; cur = null; break;
            case OPS.closeStroke: close(); doStroke(true); sub = []; cur = null; break;
            case OPS.fill: case OPS.eoFill: doFill(); sub = []; cur = null; break;
            case OPS.fillStroke: case OPS.eoFillStroke: doFill(); doStroke(false); sub = []; cur = null; break;
            case OPS.closeFillStroke: case OPS.closeEOFillStroke: close(); doFill(); doStroke(true); sub = []; cur = null; break;
            case OPS.endPath: sub = []; cur = null; break;
            default: break;
          }
        }
        let nText = 0;
        try {
          const tc = await page.getTextContent();
          for (const it of tc.items) {
            if (!it.str || !it.str.trim() || !it.transform) continue; const t = it.transform, fs = Math.hypot(t[2], t[3]) * vScale; if (!(fs > 0)) continue;
            const o = toL(t[4], t[5]), dx = V[0] * t[0] + V[2] * t[1], dy = -(V[1] * t[0] + V[3] * t[1]);
            prims.push({ k: 't', x: o[0], y: o[1], h: fs * 0.716, r: Math.atan2(dy, dx), s: it.str, col: '#202020', al: 'l', va: 'b', lay: '' }); nText++;
          }
        } catch (e) { /* no text */ }
        try { SP.ovClassifyPdf(prims); for (const p of prims) if (p.vtxt && p.k === 'f') p.hatch = false; } catch (e) { console.warn('overlay sorting', e); }   // letters drawn as filled outlines are text, not hatching
        const doc = { type: 'pdf', prims, pageSize: [vp.width, vp.height], pages, pageNo };
        if (!prims.length || (prims.length === nText && prims.length < 3)) {   // no vector drawing (a scan or a picture): keep the page as a picture
          const sc2 = Math.min(3, 5000 / Math.max(vp.width, vp.height)), v2 = page.getViewport({ scale: sc2 }), cvs = document.createElement('canvas'); cvs.width = Math.ceil(v2.width); cvs.height = Math.ceil(v2.height);
          const cx = cvs.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cvs.width, cvs.height); await page.render({ canvasContext: cx, viewport: v2 }).promise;
          doc.raster = { href: cvs.toDataURL('image/png'), w: vp.width, h: vp.height }; doc.prims = []; doc.bbox = [0, 0, vp.width, vp.height]; doc.cands = [];
          return doc;
        }
        return SP.ovFinish(doc);
      }

      // ---- the overlay's state
      // several overlays (state.ovs, bottom first); state.ov is the one whose settings are shown and that the move / 3-point / crop tools work on
      let ovSeq = 0; const ovId = v => v.id || (v.id = ++ovSeq);
      const snapOne = v => ({ id: ovId(v), T: Object.assign({}, v.T), crop: v.crop ? v.crop.map(p => p.slice()) : null, noHatch: !!v.noHatch, noText: !!v.noText, lineCol: v.lineCol || null, contShow: v.contShow !== false, contCol: v.contCol || null, contUnit: v.contUnit || 'auto', contUse: !!v.contUse, show: v.show !== false, tr: v.tr });
      const ovSnap = () => state.ovs.length ? state.ovs.map(snapOne) : null;
      const restoreOne = (v, o) => { v.T = o.T; v.crop = o.crop; v.noHatch = !!o.noHatch; v.noText = !!o.noText; v.lineCol = o.lineCol || null; v.contShow = o.contShow !== false; v.contCol = o.contCol || null; v.contUnit = o.contUnit || 'auto'; v.contUse = !!o.contUse; v.show = o.show !== false; v.tr = o.tr; v.op = 1 - (o.tr || 0) / 100; v._vis = null; };
      const ovRestore = o => { if (!o) return; if (!Array.isArray(o)) { if (state.ov) restoreOne(state.ov, o); } else for (const x of o) { const v = state.ovs.find(q => q.id === x.id); if (v) restoreOne(v, x); } sync(); };
      window.__ovSnap = ovSnap; window.__ovRestore = ovRestore;
      const boxCentre = () => { const b = SP.ovLocalBox(state.ov), x = b.reduce((s, p) => s + p[0], 0) / b.length, y = b.reduce((s, p) => s + p[1], 0) / b.length; return [x, y]; };
      const pushUndo = () => { if (window.__undoPush) window.__undoPush(); };
      const apply = msg => { state.ov._vis = null; sync(); renderSoon(msg || 'Updating the proposed plan…'); };
      const scaleText = () => { const ov = state.ov; if (!ov) return ''; if (ov.doc.type === 'pdf') return '1:' + Math.round(ov.T.s / PT); const u = ov.doc.units || 1; return '×' + (+(ov.T.s / u).toPrecision(5)); };
      // the coordinate systems on offer (coordinate readout, DXF export): MGA, and the local coordinates of each DXF overlay placed on the site
      window.__fillCoordSel = sel => {
        if (!sel) return; const cur = sel.value, L = (state.ovs || []).filter(v => v.doc && v.doc.type === 'dxf' && v.T);
        const want = ['mga'].concat(L.map(v => String(v.id))).join('|'), have = [...sel.options].map(o => o.value).join('|');
        if (want !== have || [...sel.options].some((o, i) => i && o.textContent !== 'Local: ' + (L[i - 1].name || 'DXF overlay'))) {
          sel.innerHTML = ''; const o0 = document.createElement('option'); o0.value = 'mga'; o0.textContent = sel.dataset.mga || 'MGA (GDA2020)'; sel.appendChild(o0);
          for (const v of L) { const o = document.createElement('option'); o.value = String(v.id); o.textContent = 'Local: ' + (v.name || 'DXF overlay'); sel.appendChild(o); }
        }
        const v = [...sel.options].some(o => o.value === cur) ? cur : 'mga', dis = sel.options.length < 2, tt = dis ? 'MGA (GDA2020). Add a DXF overlay (e.g. a survey plan on its own datum) to show or export its local coordinates as well.' : 'MGA, or the local coordinates of a DXF overlay (worked out from where it sits on the site)';
        if (sel.value !== v) sel.value = v; if (sel.disabled !== dis) sel.disabled = dis; if (sel.title !== tt) sel.title = tt;   // (only what changed: this runs a few times a second)
      };
      function sync() {
        window.__fillCoordSel($('dxfCoords')); if ($('xySys')) window.__fillCoordSel($('xySys'));
        const ov = state.ov, has = !!ov;
        $('ovCtl').hidden = !has; $('ovName').textContent = has ? ov.name : ''; $('ovImport').textContent = has ? 'Add another overlay' : 'Import PDF, DXF or image';
        renderOvRows();
        if (!has) { setMode(null); return; }
        $('ovShow').checked = ov.show !== false; $('ovNoHatch').checked = !!ov.noHatch; $('ovNoText').checked = !!ov.noText; $('ovForceCol').checked = !!ov.lineCol; if (ov.lineCol) $('ovCol').value = ov.lineCol; { const hc = !!(ov.doc.cont); $('ovContBox').hidden = !hc; if (hc) { $('ovContShow').checked = ov.contShow !== false; $('ovContForce').checked = !!ov.contCol; if (ov.contCol) $('ovContCol').value = ov.contCol; $('ovContCol').disabled = !ov.contCol; $('ovContUnit').value = ov.contUnit || 'auto'; $('ovContUse').checked = !!(state.survey && state.survey.on && state.survey.id === ov.id); $('ovContInfo').textContent = SP.ovContInfo(ov); } }
        $('ovCol').disabled = !ov.lineCol; $('ovForceCol').disabled = $('ovNoText').disabled = !!ov.doc.raster; $('ovTr').value = String(ov.tr == null ? 40 : ov.tr); $('ovTrVal').textContent = $('ovTr').value + '%';
        $('ovRot').value = (+normDeg(ov.T.r * 180 / Math.PI).toFixed(2)); $('ovScale').value = scaleText();
        const pg = ov.doc.pages || 1; $('ovPageRow').hidden = !(ov.doc.type === 'pdf' && pg > 1);
        if (!$('ovPageRow').hidden && $('ovPage').options.length !== pg) { $('ovPage').innerHTML = ''; for (let i = 1; i <= pg; i++) { const o = document.createElement('option'); o.value = String(i); o.textContent = 'Page ' + i + ' of ' + pg; $('ovPage').appendChild(o); } }
        if (!$('ovPageRow').hidden) $('ovPage').value = String(ov.page || 1);
        const raster = !!ov.doc.raster; $('ovNoHatch').disabled = raster; $('ovCrop').disabled = raster; $('ovCropClr').disabled = raster || !ov.crop; $('ovFit').disabled = raster || !(ov.doc.cands && ov.doc.cands.length);
        $('ovMove').classList.toggle('on', mode === 'move'); $('ov3').classList.toggle('on', mode === 'pts3'); $('ovCrop').classList.toggle('on', mode === 'crop');
        for (const id of ['ovMove', 'ov3', 'ovCrop']) $(id).setAttribute('aria-pressed', $(id).classList.contains('on') ? 'true' : 'false');
      }
      function renderOvRows() {
        if (typeof survUi === 'function') try { survUi(); } catch (e) { /* not ready */ }   // the overlays in the Layers list: show / hide each, open its settings, remove it
        const bx = $('ovLayBox'); if (!bx) return; bx.innerHTML = ''; bx.hidden = !state.ovs.length; if ($('ovNone')) $('ovNone').hidden = !!state.ovs.length; if (!state.ovs.length) return;
        const dp = $('detProp'), open = !!dp && !dp.hidden && dp.classList.contains('wsOvSet');
        if (!document.body.classList.contains('ws')) { const h = document.createElement('div'); h.className = 'wsSub'; h.textContent = 'Overlays'; bx.appendChild(h); }   // (in the workspace they have a panel of their own)
        for (const v of state.ovs.slice().reverse()) {   // the top one first, as in a layer list
          const cur = v === state.ov, row = document.createElement('div'); row.className = 'mlRow' + (cur && open ? ' cur' : '');
          const on = document.createElement('input'); on.type = 'checkbox'; on.checked = v.show !== false; on.title = 'Show or hide this overlay';
          on.onchange = () => { pushUndo(); v.show = on.checked; v._vis = null; if (cur) $('ovShow').checked = on.checked; renderSoon('Updating the overlays…'); };
          const nm = document.createElement('span'); nm.className = 'mlName'; nm.textContent = v.name || 'Overlay'; nm.title = v.name || '';
          const st = document.createElement('button'); st.type = 'button'; st.className = 'btn sm' + (cur && open ? ' on' : ''); st.textContent = cur && open ? 'Hide settings' : 'Settings'; st.title = 'Position, scale, transparency and colours of this overlay';
          st.onclick = () => { if (!cur) { setMode(null); state.ov = v; sync(); if (window.__ovSettings) window.__ovSettings(true); } else if (window.__ovSettings) window.__ovSettings(); else { const d = $('detProp'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } } renderOvRows(); };
          const del = document.createElement('button'); del.type = 'button'; del.className = 'btn sm'; del.textContent = '×'; del.title = 'Remove this overlay'; del.onclick = () => { setMode(null); state.ov = v; $('ovRemove').click(); };
          row.append(on, nm, st, del); bx.appendChild(row);
        }
      }
      window.__ovSetBtn = () => renderOvRows();
      function setMode(m) {
        if (m && !(state.ov && state.model && !state.model.locality)) m = null;
        if (m === mode) { if (m === 'pts3') pts3 = []; refresh(); return; }
        mode = m; drag = null; pts3 = []; crop0 = null;
        if (m) { if (window.__setTool) window.__setTool(null); if (window.__setPanMode) window.__setPanMode(false); if (window.__setAerMode) window.__setAerMode(false); }
        plan.classList.toggle('ovmode', !!m); plan.classList.remove('dragging');
        $('ovMove').classList.toggle('on', mode === 'move'); $('ov3').classList.toggle('on', mode === 'pts3'); $('ovCrop').classList.toggle('on', mode === 'crop');
        for (const id of ['ovMove', 'ov3', 'ovCrop']) $(id).setAttribute('aria-pressed', $(id).classList.contains('on') ? 'true' : 'false');
        hint(m === 'move' ? 'Drag the proposed plan to move it. Drag a corner square to scale it, or the round handle to rotate it (Shift turns in 5° steps).' : m === 'pts3' ? 'Click a point on the proposed plan (point 1 of 3).' : m === 'crop' ? 'Drag a rectangle over the part of the proposed plan to keep.' : '');
        refresh();
      }
      window.__setOvMode = setMode;

      // ---- the frame, handles and reference points drawn over the plan (never exported)
      function refresh() {
        const svg = svgEl(); if (!svg) return; for (const id of ['ovh', 'ovp', 'ovc']) { const o = svg.querySelector('#' + id); if (o) o.remove(); }
        if (!state.ov || !state.model || state.model.locality || !mode) return;
        const tf = tfNow(), k = pxK(), ov = state.ov, T = ov.T, hs = 5 / k, lw = 1 / k;
        const mk = (g, tag, a) => { const el = document.createElementNS(NS, tag); for (const n in a) el.setAttribute(n, a[n]); g.appendChild(el); return el; };
        const toS = (x, y) => { const g = SP.ovToGround(T, x, y); return tf(g[0], g[1]); };
        if (mode === 'move') {
          const g = document.createElementNS(NS, 'g'); g.id = 'ovh'; const box = SP.ovLocalBox(ov), C = box.map(p => toS(p[0], p[1]));
          mk(g, 'polygon', { id: 'ovfr', points: C.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' '), fill: 'rgba(255,200,0,0.06)', stroke: '#b36b00', 'stroke-width': lw * 1.2, 'stroke-dasharray': (6 / k) + ' ' + (3 / k) });
          const top = [(C[2][0] + C[3][0]) / 2, (C[2][1] + C[3][1]) / 2], ctr = [(C[0][0] + C[2][0]) / 2, (C[0][1] + C[2][1]) / 2];   // local box: 0,1 bottom corners; 2,3 top corners
          let ux = top[0] - ctr[0], uy = top[1] - ctr[1]; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
          const rp = [top[0] + ux * 14 / k, top[1] + uy * 14 / k];
          mk(g, 'line', { class: 'ovx', x1: top[0], y1: top[1], x2: rp[0], y2: rp[1], stroke: '#b36b00', 'stroke-width': lw });
          mk(g, 'circle', { class: 'ovx', 'data-ovh': 'rot', cx: rp[0], cy: rp[1], r: hs * 1.1, fill: '#fff', stroke: '#b36b00', 'stroke-width': lw * 1.4, style: 'cursor:grab' });
          C.forEach((p, i) => mk(g, 'rect', { class: 'ovx', 'data-ovh': 'c' + i, x: p[0] - hs / 2, y: p[1] - hs / 2, width: hs, height: hs, fill: '#fff', stroke: '#b36b00', 'stroke-width': lw * 1.4, style: 'cursor:nwse-resize' }));
          svg.appendChild(g);
        } else if (mode === 'pts3') {
          const g = document.createElementNS(NS, 'g'); g.id = 'ovp'; g.setAttribute('pointer-events', 'none');
          const pair = (a, b, i) => {
            const A = toS(a[0], a[1]), has = !!b, Bs = has ? tf(b[0], b[1]) : null;
            if (has) mk(g, 'line', { x1: A[0], y1: A[1], x2: Bs[0], y2: Bs[1], stroke: '#555', 'stroke-width': lw, 'stroke-dasharray': (4 / k) + ' ' + (3 / k) });
            mk(g, 'circle', { cx: A[0], cy: A[1], r: 3.2 / k, fill: 'none', stroke: '#d4001a', 'stroke-width': lw * 1.6 }); mk(g, 'line', { x1: A[0] - 5 / k, y1: A[1], x2: A[0] + 5 / k, y2: A[1], stroke: '#d4001a', 'stroke-width': lw }); mk(g, 'line', { x1: A[0], y1: A[1] - 5 / k, x2: A[0], y2: A[1] + 5 / k, stroke: '#d4001a', 'stroke-width': lw });
            const ta = mk(g, 'text', { x: A[0] + 5 / k, y: A[1] - 4 / k, 'font-size': 11 / k, fill: '#d4001a', 'font-weight': 700, stroke: '#fff', 'stroke-width': 3 / k, 'paint-order': 'stroke' }); ta.textContent = 'A' + (i + 1);
            if (has) { mk(g, 'circle', { cx: Bs[0], cy: Bs[1], r: 3.2 / k, fill: 'none', stroke: '#0b4fd0', 'stroke-width': lw * 1.6 }); mk(g, 'line', { x1: Bs[0] - 5 / k, y1: Bs[1], x2: Bs[0] + 5 / k, y2: Bs[1], stroke: '#0b4fd0', 'stroke-width': lw }); mk(g, 'line', { x1: Bs[0], y1: Bs[1] - 5 / k, x2: Bs[0], y2: Bs[1] + 5 / k, stroke: '#0b4fd0', 'stroke-width': lw }); const tb = mk(g, 'text', { x: Bs[0] + 5 / k, y: Bs[1] - 4 / k, 'font-size': 11 / k, fill: '#0b4fd0', 'font-weight': 700, stroke: '#fff', 'stroke-width': 3 / k, 'paint-order': 'stroke' }); tb.textContent = 'B' + (i + 1); }
          };
          pts3.forEach((p, i) => pair(p.a, p.b, i)); svg.appendChild(g);
        }
      }
      window.__ovRefresh = () => { if (mode) refresh(); };

      // ---- placing the overlay
      function defaultCrop(doc, info) {   // a PDF is a whole sheet: keep the part around the matched boundary
        if (doc.type !== 'pdf' || !info || !info.ring || info.method !== 'boundary') return null;
        let x0 = 1e300, y0 = 1e300, x1 = -1e300, y1 = -1e300; for (const p of info.ring) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
        const m = 0.6 * Math.max(x1 - x0, y1 - y0), b = doc.bbox; x0 = Math.max(b[0], x0 - m); y0 = Math.max(b[1], y0 - m); x1 = Math.min(b[2], x1 + m); y1 = Math.min(b[3], y1 + m);
        return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      }
      function frameOf(doc, info) {   // the working frame of the overlay (where the handles are): around the matched boundary, so the handles stay on the plan even when the drawing is much bigger
        if (!info || !info.ring || info.method === 'weak' || info.method === 'centre') return null;
        const R = info.ring; let li = 0, ll = 0; R.forEach((p, i) => { const q = R[(i + 1) % R.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > ll) { ll = l; li = i; } });
        const a = Math.atan2(R[(li + 1) % R.length][1] - R[li][1], R[(li + 1) % R.length][0] - R[li][0]), c = Math.cos(a), s = Math.sin(a);   // a box turned to the boundary's longest side
        let x0 = 1e300, y0 = 1e300, x1 = -1e300, y1 = -1e300; for (const p of R) { const u = c * p[0] + s * p[1], v = -s * p[0] + c * p[1]; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
        const m = 0.25 * Math.max(x1 - x0, y1 - y0); x0 -= m; y0 -= m; x1 += m; y1 += m;
        return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => [c * p[0] - s * p[1], s * p[0] + c * p[1]]);
      }
      const isImg = (bytes, name) => /\.(jpe?g|png|gif|bmp|webp)$/i.test(name || '') || (bytes[0] === 0x89 && bytes[1] === 0x50) || (bytes[0] === 0xFF && bytes[1] === 0xD8) || (bytes[0] === 0x47 && bytes[1] === 0x49) || (bytes[0] === 0x42 && bytes[1] === 0x4D) || (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57);
      async function imgToDoc(bytes) {   // a picture: kept as an image to show, and read for its linework (thick and thin lines) so the site boundary can be found in it
        const bm = await createImageBitmap(new Blob([bytes])); const k = Math.min(1, 4000 / Math.max(bm.width, bm.height)), rW = Math.max(1, Math.round(bm.width * k)), rH = Math.max(1, Math.round(bm.height * k));
        const rc = document.createElement('canvas'); rc.width = rW; rc.height = rH; const rx = rc.getContext('2d'); rx.drawImage(bm, 0, 0, rW, rH);
        const png = bytes[0] === 0x89 && bytes[1] === 0x50, href = rc.toDataURL(png ? 'image/png' : 'image/jpeg', 0.92);
        const a = Math.min(1, 1400 / Math.max(rW, rH)), aW = Math.max(1, Math.round(rW * a)), aH = Math.max(1, Math.round(rH * a)), ac = document.createElement('canvas'); ac.width = aW; ac.height = aH;
        const ax = ac.getContext('2d', { willReadFrequently: true }); ax.fillStyle = '#fff'; ax.fillRect(0, 0, aW, aH); ax.drawImage(rc, 0, 0, aW, aH); if (bm.close) bm.close();
        const r = SP.rasterLines(ax.getImageData(0, 0, aW, aH).data, aW, aH); const doc = SP.imageDoc(r.lines, aW, aH, a * 1, { href, w: rW, h: rH }); doc.imgDiag = r.diag; if (r.ink) doc.ink = { bits: r.ink, W: aW, H: aH, a }; return doc;
      }
      function placeOnSite(doc) {   // no clear match: the picture goes over the middle of the site, about the size of the layout's plan window, turned so its lines run with the lots and roads
        const m = state.model, th = m.plan.theta, c = Math.cos(th), sn = Math.sin(th), pts = [].concat(...m.subject.rings); let u0 = 1e18, u1 = -1e18, v0 = 1e18, v1 = -1e18, cx = 0, cy = 0;
        for (const p of pts) { const u = c * p[0] + sn * p[1], v = -sn * p[0] + c * p[1]; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
        const um = (u0 + u1) / 2, vm = (v0 + v1) / 2; cx = c * um - sn * vm; cy = sn * um + c * vm;
        let rg = { r: th, aligned: false }; try { rg = SP.ovRotGuess(doc, m, th); } catch (e) { /* square to the sheet */ }
        const w = doc.raster ? doc.raster.w : doc.bbox[2] - doc.bbox[0], h = doc.raster ? doc.raster.h : doc.bbox[3] - doc.bbox[1], rel = rg.r - th, iw = Math.abs(Math.cos(rel)) * w + Math.abs(Math.sin(rel)) * h, ih = Math.abs(Math.sin(rel)) * w + Math.abs(Math.cos(rel)) * h;
        let Wg = 0, Hg = 0; try { const V = SP.planWindow(), k = m.plan.D / 1000; Wg = V[2] * k; Hg = V[3] * k; } catch (e) { /* none */ }
        const s = Wg > 0 && Hg > 0 ? Math.min(Wg / iw, Hg / ih) : Math.max(u1 - u0, v1 - v0) * 2.5 / Math.max(w, h);
        const cl = doc.raster ? [w / 2, h / 2] : [(doc.bbox[0] + doc.bbox[2]) / 2, (doc.bbox[1] + doc.bbox[3]) / 2], cr = Math.cos(rg.r) * s, sr = Math.sin(rg.r) * s;
        placeOnSite.last = rg; return { s, r: rg.r, tx: cx - (cr * cl[0] - sr * cl[1]), ty: cy - (sr * cl[0] + cr * cl[1]) };
      }
      const OV_COLS = ['#ff0000', '#0000ff', '#009e3a', '#ff00ff', '#ff7f00', '#00a7c4', '#7f00ff', '#a0522d'];   // the colours new overlays are forced to, in turn
      const nextOvCol = () => { const used = new Set((state.ovs || []).map(v => String(v.lineCol || '').toLowerCase())); return OV_COLS.find(c => !used.has(c)) || OV_COLS[(state.ovs || []).filter(v => v.doc).length % OV_COLS.length]; };
      async function setDoc(doc, name, bytes, page, replace) {   // a new overlay (on top of the others), or (replace) a new page for the current one
        let T, info = {};
        if (doc.type === 'img') { const f = SP.ovFit(doc, state.model); if ((f.info.method === 'boundary' && f.info.iou >= 0.88) || (f.info.method === 'linework' && f.info.cov >= 0.8 && (f.info.covN >= 0.35 || !(state.model.lots || []).length))) { T = f.T; info = f.info; } else { T = placeOnSite(doc); info = { method: 'imgcentre', best: f.info.iou || 0, aligned: !!(placeOnSite.last && placeOnSite.last.aligned) }; } }   // a picture is only placed by its lines when they match the site closely
        else if (doc.raster) { T = placeOnSite(doc); info = { method: 'imgcentre', aligned: false }; } else { const f = SP.ovFit(doc, state.model); T = f.T; info = f.info; }
        const prev = replace ? state.ov : null;
        // a new overlay starts solid (0% transparent) and, if it is a vector drawing, forced to one colour of its own: red for the first, then blue, green, magenta… (a new page keeps the overlay's settings)
        const vec = !doc.raster && doc.type !== 'img', lineCol = prev ? prev.lineCol || null : vec ? nextOvCol() : null;
        const nv = { doc, T, crop: defaultCrop(doc, info), tr: prev ? prev.tr : 0, op: prev ? prev.op : 1, noHatch: false, show: true, name, bytes, page: page || 1, fit: info, frame: frameOf(doc, info), lineCol };
        if (nv.tr == null) { nv.tr = 0; nv.op = 1; }
        const at = prev ? state.ovs.indexOf(prev) : -1; if (at >= 0) { nv.id = prev.id; state.ovs[at] = nv; } else { ovId(nv); state.ovs.push(nv); } state.ov = nv;
        return info;
      }
      // a PDF with several sheets: ask which one is the site plan (thumbnails; the sheet titled "site plan" is chosen to start with)
      function askSheet(bytes, name) {
        return new Promise(async resolve => {
          let pdf; try { await loadPdfjs(); pdf = await pdfjsLib.getDocument({ data: bytes.slice(), disableFontFace: true, isEvalSupported: false, useSystemFonts: false }).promise; } catch (e) { resolve(1); return; }
          const n = pdf.numPages; if (n <= 1) { try { pdf.destroy(); } catch (_) { /* ignore */ } resolve(1); return; }
          const dlg = $('pgDlg'), list = $('pgList'), cells = []; let dead = false, picked = false; list.innerHTML = '';
          const choose = (i, user) => { if (user) picked = true; $('pgNum').value = String(i); cells.forEach((c, k) => c.classList.toggle('on', k + 1 === i)); if (cells[i - 1] && user) cells[i - 1].scrollIntoView({ block: 'nearest' }); };
          for (let i = 1; i <= n; i++) { const b = document.createElement('button'); b.type = 'button'; b.className = 'pgc'; b.setAttribute('aria-label', 'Sheet ' + i); b.innerHTML = '<canvas width="120" height="85"></canvas><span class="pgn">Sheet ' + i + '</span><span class="pgt"></span>'; b.onclick = () => choose(i, true); b.ondblclick = () => $('pgOk').click(); list.appendChild(b); cells.push(b); }
          const done = v => { if (dead) return; dead = true; dlg.hidden = true; document.removeEventListener('keydown', key, true); try { pdf.destroy(); } catch (_) { /* ignore */ } resolve(v); };
          const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); } else if (e.key === 'Enter' && !/BUTTON/.test((e.target && e.target.tagName) || '')) { e.preventDefault(); e.stopPropagation(); $('pgOk').click(); } };
          $('pgSub').textContent = name + ' has ' + n + ' sheets. Choose the one with the proposed site plan.'; $('pgNum').max = String(n);
          $('pgOk').onclick = () => { const v = Math.round(+$('pgNum').value); if (!(v >= 1 && v <= n)) { $('pgNum').focus(); $('pgNum').select(); return; } done(v); };
          $('pgCancel').onclick = () => done(null); $('pgNum').oninput = () => { const v = Math.round(+$('pgNum').value); picked = true; cells.forEach((c, k) => c.classList.toggle('on', k + 1 === v)); };
          document.addEventListener('keydown', key, true); choose(1, false); dlg.hidden = false; setTimeout(() => { $('pgNum').focus(); $('pgNum').select(); }, 30);
          const SITE = /SITE\s*(PLAN|LAYOUT)|PROPOSED\s*SITE|SITE\s*(&|AND)\s*ROOF|SITE\s*\/\s*ROOF/, TITLE = /(COVER\s*SHEET|SITE\s*PLAN|SITE\s*LAYOUT|FLOOR\s*PLAN|GROUND\s*FLOOR|FIRST\s*FLOOR|ROOF\s*PLAN|ELEVATIONS?|SECTIONS?|LANDSCAPE[A-Z ]*|DRAINAGE[A-Z ]*|SHADOW[A-Z ]*|LOCALITY[A-Z ]*|SCHEDULES?|DETAILS?|NOTES|PERSPECTIVES?|3D[A-Z ]*)/;
          for (let i = 1; i <= n && !dead; i++) {
            try {
              const page = await pdf.getPage(i); if (dead) return; const vp0 = page.getViewport({ scale: 1 }), cv = cells[i - 1].querySelector('canvas'), sc = 240 / Math.max(vp0.width, vp0.height), vp = page.getViewport({ scale: sc });
              cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height); const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
              let txt = ''; try { const tc = await page.getTextContent(); txt = tc.items.map(x => x.str).join(' ').replace(/\s+/g, ' ').toUpperCase(); } catch (_) { /* no text */ }
              const hit = SITE.test(txt), tm = TITLE.exec(txt); if (tm) cells[i - 1].querySelector('.pgt').textContent = tm[1].replace(/\s+/g, ' ').trim().toLowerCase().replace(/^./, c => c.toUpperCase());
              if (hit) { cells[i - 1].classList.add('hit'); if (!picked && !cells.some((c, k) => k < i - 1 && c.classList.contains('hit'))) choose(i, false); }
              await page.render({ canvasContext: cx, viewport: vp }).promise; page.cleanup();
            } catch (_) { /* a sheet that cannot be drawn just has no picture */ }
          }
        });
      }
      // a question with a few answers (a dialog): resolves { value, checked } or null when cancelled
      function ask(title, text, choices, check) {
        return new Promise(res => {
          const d = $('askDlg'), C = $('askC'); $('askT').textContent = title; $('askX').textContent = text; C.innerHTML = '';
          const done = v => { d.hidden = true; document.removeEventListener('keydown', key, true); res(v); };
          const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); } };
          for (const c of choices) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (c.primary ? ' pri' : ''); b.disabled = !!c.disabled; b.innerHTML = '<span></span>' + (c.note ? '<small></small>' : ''); b.firstChild.textContent = c.label; if (c.note) b.lastChild.textContent = c.note; b.onclick = () => done({ value: c.value, checked: $('askChk').checked }); C.appendChild(b); }
          $('askChkL').hidden = !check; if (check) { $('askChkT').textContent = check.label; $('askChk').checked = check.checked !== false; }
          $('askCancel').onclick = () => done(null); d.hidden = false; document.addEventListener('keydown', key, true); setTimeout(() => { const b = C.querySelector('button.pri') || C.querySelector('button'); if (b) b.focus(); }, 0);
        });
      }
      window.__ask = ask;
      function setProjDatum(v) {   // the project's coordinates: 'mga', or a DXF overlay (its local survey datum) - the coordinate readout and the DXF export follow it
        state.projDatum = v || 'mga'; for (const id of ['xySys', 'dxfCoords']) { const el = $(id); if (!el) continue; window.__fillCoordSel(el); el.value = [...el.options].some(o => o.value === String(state.projDatum)) ? String(state.projDatum) : 'mga'; }
      }
      window.__setProjDatum = setProjDatum;
      // a survey DXF / DWG with 3D faces: its surface comes from the faces (a TIN), not its contour lines
      function faceCount(ov) { const t = ov && ov.doc && ov.doc._txt; if (!t) return 0; const m = t.match(/(^|\n)[ \t]*0[ \t]*\r?\n[ \t]*3DFACE[ \t]*\r?(?=\n|$)/g); return m && m.length >= 3 ? m.length : 0; }
      async function useSurveyFaces(ov) {
        const nf = faceCount(ov); if (!nf) return false; showLoading('Building the survey surface from ' + nf.toLocaleString('en-AU') + ' 3D faces…'); await new Promise(r => setTimeout(r, 20));
        try {
          const g = SP.surfTinDxf(ov.doc._txt, null, ov.T, { trim: true }); g.localOf = 'the survey'; g.reproj = true;
          const L = surfs(); for (let i = L.length - 1; i >= 0; i--) if (L[i].fromOv === ov.id) L.splice(i, 1);   // the faces of this survey imported before are replaced
          if (state.survey && state.survey.id === ov.id) { const si = L.findIndex(x => x.kind === 'survey'); state.survey = null; if (si >= 0) L.splice(si, 1); }
          const nm = (ov.name || 'Survey') + ' – 3D faces'; addGridSurface('tin', nm, g); const s0 = surfs().find(x => x.name === nm && x.grid); if (s0) s0.fromOv = ov.id;
          ov.contShow = false; ov._vis = null; survUi(); sync(); renderSoon('Using the survey surface…');
          setStatus('Survey surface from ' + (ov.name || 'the survey') + ': ' + g.tris.toLocaleString('en-AU') + ' 3D faces as a TIN (every face kept), trimmed to a shrink-wrap round them' + (g.filled ? ' (gaps inside it filled: about ' + Math.round(g.filled * g.cx * g.cy).toLocaleString('en-AU') + ' m²)' : '') + '. It replaces the GIS contours where it covers, and the levels, contours and fall arrows there come from it; its own contour lines are hidden. Settings → Contours → Surfaces switches it on and off.', 'ok');
          return true;
        } catch (e) { setStatus('The 3D faces of ' + (ov.name || 'the survey') + ' could not be used: ' + (e.message || e) + '. Its contour lines are used instead, if it has any.', 'warn'); return false; } finally { hideLoading(); }
      }
      async function askSurvey(ov, info, isSurvey) {   // just after a DXF / DWG is placed: an existing survey plan, a proposed layout or the design surface? (and, for a survey, which coordinates the project uses)
        if (!ov || !ov.doc || ov.doc.type !== 'dxf') return;
        const mga = info && info.method === 'coordinates', ct = ov.doc.cont, nm = ov.name || 'the DXF', nf = faceCount(ov);
        ov.T0 = ov.T ? Object.assign({}, ov.T) : null;   // where it was placed on import (Settings → Contours → Design surface coordinates: As placed)
        let kind = isSurvey ? 'survey' : null;
        if (!kind) {
          const tinOnly = ov.doc.prims.length > 0 && ov.doc.prims.every(p => p.tin), guess = /design|dsgn|finish|fsl|bulk|earthwork|\btin\b|surface|c3d|\bdes\b/i.test(nm) || tinOnly ? 'design' : /arch|layout|floor|propos|landscape|siteplan|site plan|\bga\b/i.test(nm) ? 'no' : 'survey';   // a drawing of nothing but 3D faces is most likely a design surface
          const sv = state.ovs.find(v => v !== ov && v.isSurvey && v.T);
          const r0 = await ask('What is ' + nm + '?', nm + ' has been placed on the site' + (mga ? ' from its own MGA coordinates.' : ' by fitting it to the site boundary' + (info && info.iou != null ? ' (overlap ' + Math.round(info.iou * 100) + '%)' : '') + '.') + ' Is it the existing survey, a proposed layout, or the design surface?', [
            { label: 'Existing survey plan', value: 'survey', primary: guess === 'survey', note: (nf ? 'Its ' + nf.toLocaleString('en-AU') + ' 3D faces' : ct ? 'Its ' + ct.n + ' contour lines' : 'Its levels') + ' can be the existing surface; ' + (mga ? 'it is in MGA coordinates.' : 'next you choose whether the project uses its local survey coordinates.') },
            { label: 'Proposed design layout (architectural or site layout)', value: 'no', primary: guess === 'no', note: 'Shown over the site as an overlay, nothing more.' },
            { label: 'Design surface (3D faces)', value: 'design', primary: guess === 'design', note: (nf ? 'Its ' + nf.toLocaleString('en-AU') + ' 3D faces' : ct ? 'It has no 3D faces, so its ' + ct.n + ' contour lines' : 'Its 3D faces') + ' become the design surface, read in ' + desCrsName(state.desCrs || 'local') + (state.desCrs === 'local' || !state.desCrs ? (sv ? ' (of ' + (sv.name || 'the survey') + ')' : mga ? ' – there is no survey plan yet and it is drawn in MGA, so it is read in MGA' : ' – there is no survey plan yet, so it stays where it was placed') : '') + '. Change this in Settings → Contours → Design surface coordinates.' }]);
          if (!r0) { ov.isSurvey = false; return; }
          kind = r0.value;
        }
        if (kind === 'design') { ov.isSurvey = false; if (window.__setDesignFromOv) await window.__setDesignFromOv(ov); return; }
        if (kind === 'no') { ov.isSurvey = false; setStatus(nm + ' is shown as a proposed layout overlay.', 'ok'); return; }
        const choices = mga ? [{ label: 'Keep the project in MGA', value: 'mga', primary: true, note: 'It is drawn in MGA coordinates.' }]
          : [{ label: 'Use its local survey datum for the project coordinates', value: 'local', primary: true, note: 'The coordinate readout and DXF export use the survey\'s own coordinates (you can still switch back to MGA). A design surface is read in these coordinates too.' },
             { label: 'Keep the project coordinates in MGA', value: 'mga', note: 'Its local coordinates stay available in the coordinate menus.' }];
        const extra = nf ? { label: 'Also use its ' + nf.toLocaleString('en-AU') + ' 3D faces as the survey surface (a TIN, shrink-wrapped to the faces; it replaces the GIS contours where the survey covers' + (ct ? ', in place of its contour lines' : '') + ')', checked: true } : ct ? { label: 'Also use its ' + ct.n + ' contour lines as a surface (they replace the GIS contours where the survey covers)', checked: true } : null;
        const r = mga && !extra ? { value: 'mga' } : await ask('Survey plan – coordinates', nm + ' is the existing survey plan.' + (mga ? '' : ' It was placed by fitting it to the site boundary: check it lines up before relying on its coordinates.') + ' Which coordinates should the project use?', choices, extra);
        if (!r) { ov.isSurvey = false; return; }
        ov.isSurvey = true; ov.name = ov.name || 'Survey';
        setProjDatum(r.value === 'local' ? ov.id : 'mga');
        if (r.checked && !nf && ct) setSurvey(ov);
        sync(); renderSoon();
        setStatus(nm + ' is the survey plan. ' + (r.value === 'local' ? 'Project coordinates are now its local survey datum: the readout (bottom right) and the DXF export use them. Switch back to MGA in either menu.' : 'Project coordinates stay in MGA; its local coordinates are in the coordinate menus.') + (r.checked && ct && !nf ? ' Its contours are used as a surface (Settings → Contours).' : ''), 'ok');
        if (r.checked && nf) { const msg = (document.getElementById('status') || {}).textContent || ''; if (await useSurveyFaces(ov)) setStatus(msg + ' ' + ((document.getElementById('status') || {}).textContent || ''), 'ok'); }
        if (state.design && (state.desCrs || 'local') === 'local' && window.__setDesignFromOv) { const dv = state.ovs.find(v => v.id === state.design.ovId); if (dv && dv !== ov) await window.__setDesignFromOv(dv, { quiet: true }); }   // a design surface read before the survey arrived: now on the survey's datum
      }
      // the coordinates a design surface DXF is read in (Settings → Contours → Design surface coordinates): the survey's local datum (default), MGA, another zone / datum, or where it was placed
      function desCrsName(k) { const m = state.model, P = m ? (SP.crsOfEpsg(m.subject.wkid) || { d: '20', z: m.subject.wkid % 100 }) : { d: '20', z: 56 };
        if (k === 'local') return 'the local survey coordinates'; if (k === 'fit') return 'the position it was placed at (fitted like an overlay)'; if (k === 'mga') return SP.crsName(P) + ' (the project)';
        const mm = /^(20|94)\/(\d+)$/.exec(k || ''); return mm ? SP.crsName({ d: mm[1], z: +mm[2] }) : 'the local survey coordinates'; }
      window.__desCrsName = desCrsName;
      window.__desTransform = (ov, k) => {   // -> { T: a similarity (for drawing the overlay), fn: exact point conversion (or null), label, warn }
        const m = state.model, P = SP.crsOfEpsg(m.subject.wkid) || { d: '20', z: m.subject.wkid % 100 }; k = k || 'local';
        const fit = () => { const T0 = ov.T0 || ov.T, bb = ov.doc && ov.doc.bbox; if (!T0 || !bb) return { T: T0, fn: null, label: 'where it was placed on import' };   // where it was placed, but at true scale: a surface is never stretched to fit the lot
          const s = T0.s < 0.01 ? 0.001 : 1, cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2, g = SP.ovToGround(T0, cx, cy), c = Math.cos(T0.r) * s, sn = Math.sin(T0.r) * s;
          return { T: { s, r: T0.r, tx: g[0] - (c * cx - sn * cy), ty: g[1] - (sn * cx + c * cy) }, fn: null, label: 'where it was placed on import (at true scale)' }; };
        if (k === 'fit') return fit();
        if (k === 'local') { const sv = state.ovs.find(v => v !== ov && v.isSurvey && v.T) || state.ovs.find(v => v !== ov && v.T && state.projDatum === v.id);
          if (sv) return { T: Object.assign({}, sv.T), fn: null, label: 'the local survey coordinates of ' + (sv.name || 'the survey plan') };
          const t0 = ov.T0 || ov.T; if (t0 && Math.abs(t0.s - 1) < 1e-6 && Math.abs(t0.r) < 1e-9 && Math.abs(t0.tx) < 1e-3 && Math.abs(t0.ty) < 1e-3) return { T: { s: 1, r: 0, tx: 0, ty: 0 }, fn: null, label: SP.crsName(P) + ' (it is drawn in MGA and there is no survey plan)' };   // no survey, but the drawing is in MGA already
          return Object.assign(fit(), { warn: 'There is no survey plan yet to take the local coordinates from, so it stays where it was placed. Import the survey plan (and say it is the survey) and the design surface moves onto its coordinates.' }); }
        const crs = k === 'mga' ? P : (mm => mm ? { d: mm[1], z: +mm[2] } : P)(/^(20|94)\/(\d+)$/.exec(k));
        if (SP.crsSame(crs, P)) return { T: { s: 1, r: 0, tx: 0, ty: 0 }, fn: null, label: SP.crsName(P) };
        const fn = (x, y) => SP.crsConv(x, y, crs, P), bb = ov.doc && ov.doc.bbox, L = bb ? [[bb[0], bb[1]], [bb[2], bb[1]], [bb[2], bb[3]], [bb[0], bb[3]]] : [[0, 0], [1000, 0], [0, 1000]], so = SP.ovSolve(L, L.map(q => fn(q[0], q[1])));
        return { T: so ? so.T : { s: 1, r: 0, tx: 0, ty: 0 }, fn, label: SP.crsName(crs) + ', converted to ' + SP.crsName(P) };
      };
      // which coordinate system an imported DEM or TIN is in (MGA on GDA2020 or GDA94, any Queensland zone; latitude / longitude; or the local datum of a DXF
      // overlay already on the site), and, when that is not the project's, whether to reproject it. Returns { xf (source -> project, or null), T, label } or null
      async function askGridCrs(name, bbox, epsg) {
        const m = state.model, P = SP.crsOfEpsg(m.subject.wkid) || { d: '20', z: m.subject.wkid % 100 }, L = state.ovs.filter(v => v.doc && v.doc.type === 'dxf' && v.T); let cx = 0, cy = 0, n = 0; for (const r of m.subject.rings) for (const p of r) { cx += p[0]; cy += p[1]; n++; } cx /= n; cy /= n;
        const mid = bbox ? [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2] : null, away = g => g ? Math.hypot(g[0] - cx, g[1] - cy) : null, lab = d => d == null ? '' : d < 300 ? 'lands on the site' : 'lands about ' + (d >= 1000 ? (d / 1000).toFixed(d < 10000 ? 1 : 0) + ' km' : Math.round(d) + ' m') + ' from the site';
        const det = SP.crsOfEpsg(epsg), geoLike = mid && Math.abs(mid[0]) <= 180 && Math.abs(mid[1]) <= 90, list = [];
        const addC = (c, tag) => { if (list.some(o => o.crs && SP.crsSame(o.crs, c))) return; const d = mid ? away(SP.crsConv(mid[0], mid[1], c, P)) : null; list.push({ label: SP.crsName(c) + (tag || ''), crs: c, d, value: 'c' + list.length }); };
        if (det) addC(det, ' – from the file' + (epsg ? ' (EPSG ' + epsg + ')' : ''));
        addC(P, ' – the project');
        if (geoLike) { addC({ d: '20', geo: true }); addC({ d: '94', geo: true }); }
        for (const z of [56, 55, 54]) for (const d of ['20', '94']) addC({ d, z });
        for (const v of L) { const d = mid ? away(SP.ovToGround(v.T, mid[0], mid[1])) : null; list.push({ label: 'Local survey datum of ' + (v.name || 'DXF overlay') + (v.isSurvey ? ' (survey)' : ''), T: v.T, tname: v.name, d, value: 'l' + list.length }); }
        const best = det ? list[0] : list.reduce((a, o) => o.d != null && (!a || a.d == null || o.d < a.d - 1) ? o : a, null) || list[0];
        const opts = list.map(o => ({ label: o.label, value: o.value, note: lab(o.d) + (o.T && o.T.s < 0.01 ? '; millimetres' : ''), primary: o === best }));
        if (!L.length) opts.push({ label: 'Local survey datum', value: 'none', disabled: true, note: 'Import the survey DXF (and place it) first to use its local datum.' });
        const r = await ask('Coordinate system of ' + name, 'What coordinate system is ' + name + ' in?' + (det ? ' The file says ' + SP.crsName(det) + '.' : ' The file does not say.') + ' The project is ' + SP.crsName(P) + '.', opts);
        if (!r) return null; const o = list.find(x => x.value === r.value); if (!o) return null;
        if (o.T) return { T: o.T, label: 'the local survey datum of ' + (o.tname || 'the survey') };
        if (SP.crsSame(o.crs, P)) return { xf: null, label: SP.crsName(P) };
        const r2 = await ask('Reproject to ' + SP.crsName(P) + '?', name + ' is in ' + SP.crsName(o.crs) + ', but the project is ' + SP.crsName(P) + '. Reproject it so it lines up' + (o.crs.d !== P.d ? ' (GDA94 and GDA2020 coordinates are about 1.5 m apart here)' : '') + '?', [{ label: 'Yes – reproject it to ' + SP.crsName(P), value: 'yes', primary: true, note: 'Recommended: exact zone and datum conversion.' }, { label: 'No – use its coordinates as they are', value: 'no', note: mid ? 'Used as they are, it ' + lab(away(mid)) + '.' : '' }]);
        if (!r2) return null; if (r2.value === 'no') return { xf: null, label: SP.crsName(o.crs) + ' coordinates, used as they are' };
        return { from: o.crs, to: P, xf: (x, y) => SP.crsConv(x, y, o.crs, P), label: SP.crsName(o.crs) + ', reprojected to ' + SP.crsName(P) };
      }
      window.__importFile = (f, p, o) => importFile(f, p, o);
      async function importFile(file, page, opt) {
        const m = state.model; if (!m || m.locality) { setStatus('Draw a site plan first (search an address), then import the proposed plan.', 'warn'); return; }
        const tok = ++importTok; setStatus('Reading ' + file.name + '…');
        try {
          const bytes = new Uint8Array(await file.arrayBuffer()); const head = String.fromCharCode(...bytes.slice(0, 5)), isPdf = /\.pdf$/i.test(file.name) || head === '%PDF-', img = !isPdf && isImg(bytes, file.name);
          let pageNo = page || 1;
          if (isPdf && !page) { const pn = await askSheet(bytes, file.name); if (tok !== importTok) return; if (pn == null) { setStatus('Import cancelled.'); return; } pageNo = pn; }
          showLoading('Reading the proposed plan…'); await new Promise(r => setTimeout(r, 30));
          const doc = isPdf ? await pdfToDoc(bytes, pageNo) : img ? await imgToDoc(bytes) : isDwg(bytes, file.name) ? (showLoading('Reading the DWG…'), await dwgToDoc(bytes)) : (() => { const t = new TextDecoder('utf-8').decode(bytes), d = SP.parseDxf(t); Object.defineProperty(d, '_txt', { value: t, enumerable: false, writable: true }); return d; })();
          if (tok !== importTok) return;
          if (!doc.prims.length && !doc.raster) throw new Error(doc.type === 'dxf' ? 'nothing that can be drawn was found in that ' + (doc.src === 'dwg' ? 'DWG' : 'DXF') + ' (it may only hold external references or proxy objects: bind the xrefs, or explode them, and save it again. A Civil 3D surface has to be exported as 3D faces first: ExportToAutoCAD, or extract the TIN faces / explode the surface)' : 'nothing that can be drawn was found in that file');
          const info = await setDoc(doc, file.name, bytes, doc.pageNo || 1);
          sync(); renderSoon('Placing the proposed plan…'); reportFit(info, doc);
          if (doc.type === 'dxf') { hideLoading(); if (opt && opt.design) { if (window.__setDesignFromOv) await window.__setDesignFromOv(state.ov); } else await askSurvey(state.ov, info, opt && opt.survey); }
        } catch (e) { setStatus('Could not read that file: ' + (e.message || e), 'err'); } finally { hideLoading(); }
      }
      function reportFit(info, doc) {   // the status line for a placement, plus a word on the north arrow when one was used
        reportFit0(info, doc); if (info && info.bdyLay && $('status')) $('status').textContent += ' The site boundary was taken from layer ' + info.bdyLay + '.'; if (!info || !info.north) return; const el = $('status');
        if (el) el.textContent += ' Its north arrow was used to turn it' + (Math.abs(info.north.r) > 0.02 ? ' (' + Math.round(Math.abs(info.north.r) * 180 / Math.PI) + '°)' : '') + '.';
      }
      function reportFit0(info, doc) {
        const ov = state.ov; if (!ov) return;
        const lw = info.method === 'linework' ? 'The lines on the ' + (doc.type === 'img' ? 'picture' : 'proposed plan') + ' were matched to the site and the lots around it: ' + Math.round((info.cov || 0) * 100) + '% of the site boundary' + (info.covN > 0.05 ? ' and ' + Math.round(info.covN * 100) + '% of the neighbouring lot lines' : '') + ' line up with lines on it.' + (info.lotTxt ? ' The lot numbers on it agree.' : '') + (info.street > 0.5 ? ' The street name agrees with the road.' : '') : '';
        if (lw) { setStatus(lw + ' Check it, then use Move / rotate / scale or Locate with 3 points to adjust.', (info.cov || 0) >= 0.6 ? 'ok' : 'warn'); return; }
        if (doc.type === 'img') {
          if (info.method === 'boundary') setStatus('Picture placed: ' + (info.heavy ? 'the heavy line in it (taken to be its site boundary)' : 'the closest matching outline in it') + ' was lined up with the site boundary (overlap ' + Math.round(info.iou * 100) + '%).' + (info.ambig ? ' The outline is nearly symmetrical, so check it is not turned the wrong way.' : '') + ' Use Move / rotate / scale or Locate with 3 points to adjust.', info.ambig ? 'warn' : 'ok');
          else setStatus('No boundary closely matching the site was found in the picture' + (doc.imgDiag && doc.imgDiag.reason ? ' (' + doc.imgDiag.reason + ')' : '') + ', so it is laid over the middle of the site at about the size of the plan' + (info.aligned ? ', turned so its lines run with the roads and lot lines' : '') + '. Use Locate with 3 points (or Move / rotate / scale) to place it exactly.', 'warn');
          return;
        }
        if (doc.raster) { setStatus('That PDF is a picture, so it has no lines to fit: it is laid over the middle of the site at about the size of the plan. Use Locate with 3 points (or Move / rotate / scale) to place it.', 'warn'); return; }
        const pc = info.iou != null ? Math.round(info.iou * 100) : 0, cropMsg = ov.crop ? ' Cropped to the area around the site; use Clear crop to see the whole sheet.' : '';
        if (info.method === 'coordinates') setStatus('Proposed plan placed from its own coordinates (boundary overlap ' + pc + '%).' + cropMsg, 'ok');
        else if (info.method === 'boundary') {
          const how = info.heavy ? 'The heavy line on the proposed plan (taken to be its site boundary) was lined up with the site boundary' : 'The closest matching outline on the proposed plan was lined up with the site boundary', ext = (info.street > 0.5 ? ' The street name on the plan agrees with the road.' : '') + (info.ambig ? ' The boundary looks the same turned half way round, so check the plan is the right way round.' : '');
          setStatus(how + ' (overlap ' + pc + '%).' + ext + ' Check it, then use Move / rotate / scale or Locate with 3 points to adjust.' + cropMsg, info.ambig ? 'warn' : 'ok');
        }
        else if (info.method === 'weak') setStatus('No proposed boundary matched the site well (best overlap ' + pc + '%), so the position is a best guess. Use Locate with 3 points to place it.', 'warn');
        else setStatus('No site boundary was found in the proposed plan, so it is centred on the site. Use Locate with 3 points to place it.', 'warn');
      }
      $('ovImport').onclick = () => $('ovFile').click();
      const pasteBlob = blob => { const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg'); importFile(new File([blob], 'Pasted image.' + ext, { type: blob.type })); };
      document.addEventListener('paste', e => {   // Ctrl+V with a picture on the clipboard: it is imported as the proposed plan
        const t = e.target; if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
        const it = [...((e.clipboardData && e.clipboardData.items) || [])].find(x => x.kind === 'file' && /^image\//.test(x.type)); if (!it) return;
        e.preventDefault(); const f = it.getAsFile(); if (f) pasteBlob(f);
      });
      $('ovPaste').onclick = async () => {
        try { const items = await navigator.clipboard.read(); for (const it of items) { const ty = it.types.find(x => /^image\//.test(x)); if (ty) { pasteBlob(await it.getType(ty)); return; } } setStatus('There is no picture on the clipboard. Copy an image (or take a screenshot) first, then press Paste image or Ctrl+V.', 'warn'); }
        catch (e) { setStatus('The browser would not let the page read the clipboard. Press Ctrl+V on the page instead.', 'warn'); }
      };
      $('ovFile').onchange = () => { const f = $('ovFile').files[0]; $('ovFile').value = ''; if (f) importFile(f); };
      { // drag and drop: PDF, DXF and picture files dropped anywhere on the page become overlays (several at once, one after another)
        const okF = f => /\.(pdf|dxf|dwg|png|jpe?g|gif|bmp|webp|tiff?|asc|xyz)$/i.test(f.name) || /^image\/|pdf/.test(f.type || '');
        const isDem = f => /\.(tiff?|asc|xyz)$/i.test(f.name) || /tiff/.test(f.type || '');
        const hasFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
        let depth = 0; const on = v => document.body.classList.toggle('ovDrop', !!v);
        document.addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); depth++; on(true); });
        document.addEventListener('dragover', e => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
        document.addEventListener('dragleave', e => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) on(false); });
        document.addEventListener('drop', async e => {
          if (!hasFiles(e)) return; e.preventDefault(); depth = 0; on(false);
          const fs = [...e.dataTransfer.files], good = fs.filter(okF); if (!good.length) { setStatus('Drop a PDF, DXF, DWG or picture to add it as an overlay, or a GeoTIFF / ASCII grid DEM to add it as a surface.', 'warn'); return; }
          if (!state.model || state.model.locality) { setStatus('Draw a site plan first (search an address), then drop the overlay on it.', 'warn'); return; }
          for (const f of good) { if (isDem(f)) await importDem(f); else await importFile(f); }   // a GeoTIFF, ASCII grid or XYZ is a DEM surface; anything else an overlay
          if (good.length < fs.length) setStatus((fs.length - good.length) + ' file(s) skipped: only PDF, DXF, DWG and pictures can be overlays, and GeoTIFF, ASCII grid or XYZ files DEM surfaces.', 'warn');
        });
      }
      $('ovPage').onchange = async () => {
        const ov = state.ov; if (!ov || ov.doc.type !== 'pdf') return; const tok = ++importTok; showLoading('Reading page ' + $('ovPage').value + '…');
        try { const doc = await pdfToDoc(ov.bytes, +$('ovPage').value); if (tok !== importTok) return; pushUndo(); const info = await setDoc(doc, ov.name, ov.bytes, doc.pageNo, true); sync(); renderSoon('Placing the proposed plan…'); reportFit(info, doc); }
        catch (e) { setStatus('Could not read that page: ' + (e.message || e), 'err'); } finally { hideLoading(); }
      };
      $('ovShow').onchange = () => { if (!state.ov) return; pushUndo(); state.ov.show = $('ovShow').checked; apply(); };
      $('ovNoHatch').onchange = () => { if (!state.ov) return; pushUndo(); state.ov.noHatch = $('ovNoHatch').checked; apply('Removing hatches…'); };
      $('ovNoText').onchange = () => { if (!state.ov) return; pushUndo(); state.ov.noText = $('ovNoText').checked; apply('Removing text…'); };
      $('ovForceCol').onchange = () => { if (!state.ov) return; pushUndo(); state.ov.lineCol = $('ovForceCol').checked ? $('ovCol').value : null; apply('Colouring the proposed plan…'); };
      $('ovContShow').onchange = () => { if (!state.ov) return; pushUndo(); state.ov.contShow = $('ovContShow').checked; apply('Updating the contours…'); };
      $('ovContForce').onchange = () => { if (!state.ov) return; pushUndo(); state.ov.contCol = $('ovContForce').checked ? $('ovContCol').value : null; apply('Colouring the contours…'); };
      $('ovContCol').onchange = () => { if (!state.ov) return; pushUndo(); state.ov.contCol = $('ovContCol').value; $('ovContForce').checked = true; apply('Colouring the contours…'); };
      $('ovContUnit').onchange = () => { if (!state.ov) return; pushUndo(); state.ov.contUnit = $('ovContUnit').value; apply('Updating the contour levels…'); };
      $('ovContUse').onchange = () => { if (!state.ov) return; if ($('ovContUse').checked) setSurvey(state.ov); else if (state.survey) { state.survey.on = false; survUi(); renderSoon(); } };
      // ---- survey contours: the contours of a DXF overlay replace the GIS contours over the area the survey covers (Settings: Contours GIS / Survey)
      // ---- surfaces (Settings → Contours): GIS contours, survey contours (a DXF overlay), DEMs and TINs, in the order that decides which is used where they overlap
      const surfs = () => state.surfaces || (state.surfaces = [{ kind: 'gis', on: true }]);
      const SURF_TY = { gis: 'GIS contours', survey: 'Survey contours', dem: 'DEM', tin: 'TIN' };
      function survUi() {   // (the survey contours are one of the surfaces: kept in step with state.survey)
        const sv = state.survey && state.ovs.find(v => v.id === state.survey.id); if (state.survey && !sv) state.survey = null;
        const L = surfs(), si = L.findIndex(x => x.kind === 'survey');
        if (sv && si < 0) L.unshift({ kind: 'survey', on: state.survey.on }); else if (!sv && si >= 0) L.splice(si, 1); else if (sv) L[si].on = !!state.survey.on;
        $('survPick').textContent = sv ? 'Use a different survey DXF…' : '+ Survey contours (DXF/DWG)…';
        if ($('ovContUse')) $('ovContUse').checked = !!(sv && state.ov === sv && state.survey.on);
        renderSurf();
      }
      function renderSurf() {
        const box = $('surfList'); if (!box) return; box.innerHTML = ''; const L = surfs(), sv = state.survey && state.ovs.find(v => v.id === state.survey.id);
        L.forEach((x, i) => {
          const r = document.createElement('div'); r.className = 'surfRow' + (x.on ? '' : ' off');
          const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!x.on; cb.title = 'Use this surface';
          cb.onchange = () => { x.on = cb.checked; if (x.kind === 'survey' && state.survey) state.survey.on = x.on; survUi(); sync(); renderSoon(x.on ? 'Using ' + (x.name || SURF_TY[x.kind]) + '…' : 'Leaving out ' + (x.name || SURF_TY[x.kind]) + '…'); };
          const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = x.kind === 'gis' ? 'GIS contours (Queensland open data)' : x.kind === 'survey' ? (sv && sv.name) || 'Survey DXF' : x.name || SURF_TY[x.kind];
          const ty = document.createElement('span'); ty.className = 'ty'; ty.textContent = x.kind === 'gis' ? '' : SURF_TY[x.kind] + (x.grid ? ' · ' + (+x.grid.cx.toFixed(2)) + ' m' : '');
          nm.title = nm.textContent + (x.grid ? ' – levels ' + x.grid.zmin.toFixed(2) + ' to ' + x.grid.zmax.toFixed(2) + ' m' : '');
          const btn = (t, tip, fn, dis) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.textContent = t; b.title = tip; b.disabled = !!dis; b.onclick = fn; return b; };
          const mv = d => { const j = i + d; if (j < 0 || j >= L.length) return; L.splice(j, 0, L.splice(i, 1)[0]); renderSurf(); renderSoon('Re-ordering the surfaces…'); };
          r.append(cb, nm, ty, btn('▲', 'Higher priority', () => mv(-1), i === 0), btn('▼', 'Lower priority', () => mv(1), i === L.length - 1));
          if (x.kind !== 'gis') r.append(btn('×', 'Remove this surface', () => { if (x.kind === 'survey') { const v = sv; state.survey = null; if (v) { v.contShow = true; v._vis = null; } } L.splice(L.indexOf(x), 1); survUi(); sync(); renderSoon('Removing the surface…'); setStatus((x.name || SURF_TY[x.kind]) + ' removed from the surfaces' + (x.kind === 'survey' ? ' (the DXF stays on the plan as an overlay).' : '.'), 'ok'); }));
          box.appendChild(r);
        });
        if (!L.some(x => x.on)) { const n = document.createElement('div'); n.className = 'hint'; n.textContent = 'No surface is switched on, so there are no contours, fall arrows, levels or catchments.'; box.appendChild(n); }
      }
      window.__surfOpts = () => {   // the surfaces in use, highest priority first, for drawing and the catchments
        if (!state.model || state.model.locality) return null; const sv = state.survey && state.ovs.find(v => v.id === state.survey.id), out = [];
        for (const x of surfs()) { if (!x.on) continue; if (x.kind === 'gis') out.push({ kind: 'gis' }); else if (x.kind === 'survey') { if (sv && sv.doc && sv.doc.cont) out.push({ kind: 'survey', ov: sv }); } else if (x.grid) out.push({ kind: x.kind, grid: x.grid }); }
        return out;
      };
      window.__surfDesc = () => { const sv = state.survey && state.ovs.find(v => v.id === state.survey.id), on = surfs().filter(x => x.on && (x.kind !== 'survey' || sv)); if (on.length === 1 && on[0].kind === 'gis') return 'the GIS contours'; return on.map(x => x.kind === 'gis' ? 'GIS contours' : x.kind === 'survey' ? 'survey contours' : (x.name || SURF_TY[x.kind])).join(', then ') + (on.length > 1 ? ' (in that order where they overlap)' : ''); };
      async function dwgToText(bytes) {
        const Lb = await loadDwg(), inF = 'in' + Date.now() + '.dwg', outF = inF.replace('.dwg', '.dxf'); try { Lb.FS.writeFile(inF, bytes); const r = Lb.dwg_write_dxf(inF, outF); let out = null; try { out = Lb.FS.readFile(outF); } catch (e) { /* none */ } if (!out || !out.length) throw new Error('that DWG could not be read (LibreDWG error ' + r + '). Save it as a DXF from CAD instead'); return new TextDecoder('utf-8').decode(out); }
        finally { try { Lb.FS.unlink(inF); } catch (e) { /* ignore */ } try { Lb.FS.unlink(outF); } catch (e) { /* ignore */ } }
      }
      function addGridSurface(kind, name, g0) {
        const m = state.model, z = m.subject.wkid % 100, ctr = (() => { let x = 0, y = 0, n = 0; for (const r of m.subject.rings) for (const p of r) { x += p[0]; y += p[1]; n++; } return [x / n, y / n]; })();
        const g = SP.gridCrop(g0, [ctr[0] - 2500, ctr[1] - 2500, ctr[0] + 2500, ctr[1] + 2500]);   // only what can matter round the site is kept
        const bb = SP.groundBBox(m.plan);
        if (!g || !g.n) { const gx = g0.x0 + g0.W * g0.cx / 2, gy = g0.y0 + g0.H * g0.cy / 2; setStatus('That ' + SURF_TY[kind] + ' is not near the site (its centre is about ' + Math.round(Math.hypot(gx - ctr[0], gy - ctr[1]) / 1000) + ' km away). It has to be in MGA zone ' + z + ' coordinates, the same as the site' + (g0.epsg ? ' – this one says EPSG ' + g0.epsg : '') + '.', 'err'); return; }
        const covers = g.x0 <= bb[2] && g.x0 + g.W * g.cx >= bb[0] && g.y0 <= bb[3] && g.y0 + g.H * g.cy >= bb[1];
        g.id = 'sf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        const L = surfs(); L.unshift({ kind, on: true, name, grid: g }); renderSurf(); sync(); renderSoon('Using ' + name + '…');
        const epsgZ = g0.epsg && !g0.reproj && !g0.localOf ? g0.epsg % 100 : null, zoneWarn = epsgZ && (g0.epsg >= 28348 && g0.epsg <= 28358 || g0.epsg >= 7846 && g0.epsg <= 7859) && epsgZ !== z ? ' Its coordinates say MGA zone ' + epsgZ + ' but the site is in zone ' + z + ': check it lines up.' : '';
        const datumWarn = g0.epsg && m.subject.wkid !== g0.epsg && epsgZ === z ? ' (It is ' + (g0.epsg < 7000 ? 'GDA2020' : 'GDA94') + ' vs the plan\'s ' + (m.subject.wkid > 7000 ? 'GDA2020' : 'GDA94') + ': about 1.5 m apart.)' : '';
        setStatus(name + ' added as a ' + SURF_TY[kind] + ' surface' + (g0.localOf && g0.reproj ? ' (' + g0.localOf + ')' : '') + ' (' + g.W + ' × ' + g.H + ' cells at ' + (+g.cx.toFixed(2)) + ' m, levels ' + g.zmin.toFixed(2) + ' to ' + g.zmax.toFixed(2) + ' m' + (g0.mm ? ', read as millimetres' : '') + '), at the top of the surface list. It is used wherever it has levels' + (covers ? '' : ' – but it does not reach the plan area, so nothing on the plan changes') + '. Settings → Contours to re-order or switch surfaces.' + zoneWarn + datumWarn, covers && !zoneWarn ? 'ok' : 'warn');
      }
      $('surfDemBtn').onclick = () => { if (!state.model || state.model.locality) { setStatus('Draw a site plan first (search an address).', 'warn'); return; } $('surfDemFile').value = ''; $('surfDemFile').click(); };
      $('surfTinBtn').onclick = () => { if (!state.model || state.model.locality) { setStatus('Draw a site plan first (search an address).', 'warn'); return; } $('surfTinFile').value = ''; $('surfTinFile').click(); };
      async function importDem(f) {
        if (!state.model || state.model.locality) { setStatus('Draw a site plan first (search an address), then add the DEM.', 'warn'); return; }
        showLoading('Reading the DEM…');
        try { const b = new Uint8Array(await f.arrayBuffer()), tif = (b[0] === 0x49 && b[1] === 0x49) || (b[0] === 0x4d && b[1] === 0x4d);
          let g; if (tif) g = await SP.surfGeoTiff(b); else { const t = new TextDecoder('utf-8').decode(b); g = /^\s*ncols/i.test(t) ? SP.surfAsciiGrid(t) : SP.surfXYZ(t); }
          hideLoading(); const dt = await askGridCrs(f.name, [g.x0, g.y0, g.x0 + (g.W - 1) * g.cx, g.y0 + (g.H - 1) * g.cy], g.epsg); if (!dt) { setStatus('DEM import cancelled.'); return; }
          if (dt.T) { showLoading('Placing the DEM on the survey datum…'); await new Promise(r => setTimeout(r, 20)); g = SP.gridToGround(g, dt.T); }
          else if (dt.from) {   // reprojected: only the part round the site, then onto the project's system
            showLoading('Reprojecting the DEM…'); await new Promise(r => setTimeout(r, 20)); const m = state.model; let x = 0, y = 0, n = 0; for (const r of m.subject.rings) for (const p of r) { x += p[0]; y += p[1]; n++; } x /= n; y /= n;
            const cs = [[x - 2600, y - 2600], [x + 2600, y - 2600], [x - 2600, y + 2600], [x + 2600, y + 2600]].map(q => SP.crsConv(q[0], q[1], dt.to, dt.from)), ep = g.epsg;
            const gc = SP.gridCrop(g, [Math.min(...cs.map(q => q[0])), Math.min(...cs.map(q => q[1])), Math.max(...cs.map(q => q[0])), Math.max(...cs.map(q => q[1]))]);
            if (!gc || !gc.n) { hideLoading(); setStatus('Even reprojected, ' + f.name + ' does not reach the site: check its coordinate system.', 'err'); return; }
            g = SP.gridReproject(gc, dt.from, dt.to); g.epsg = ep;
          }
          g.localOf = dt.label; g.reproj = !!dt.from || !!dt.T; addGridSurface('dem', f.name, g);
        } catch (e) { setStatus('That DEM could not be read: ' + (e.message || e), 'err'); } finally { hideLoading(); }
      }
      window.__importDem = importDem;
      $('surfDemFile').addEventListener('change', async () => { const f = $('surfDemFile').files && $('surfDemFile').files[0]; if (f) await importDem(f); });
      $('surfTinFile').addEventListener('change', async () => {
        const f = $('surfTinFile').files && $('surfTinFile').files[0]; if (!f) return; showLoading('Reading the 3D faces…');
        try { const b = new Uint8Array(await f.arrayBuffer()), txt = isDwg(b, f.name) ? await dwgToText(b) : new TextDecoder('utf-8').decode(b), m = state.model;
          let x = 0, y = 0, n = 0; for (const r of m.subject.rings) for (const p of r) { x += p[0]; y += p[1]; n++; }
          const bb = SP.tinBBox(txt); hideLoading(); const dt = await askGridCrs(f.name, bb, null); if (!dt) { setStatus('TIN import cancelled.'); return; }
          showLoading('Building the TIN surface…'); await new Promise(r => setTimeout(r, 20));
          const g = SP.surfTinDxf(txt, [x / n, y / n], dt.T || dt.xf || null); g.localOf = dt.label; g.reproj = !!dt.from || !!dt.T; addGridSurface('tin', f.name, g);
        } catch (e) { setStatus('That TIN could not be read: ' + (e.message || e), 'err'); } finally { hideLoading(); }
      });
      window.__surfSave = () => (state.surfaces || []).map(x => x.grid ? { kind: x.kind, on: !!x.on, name: x.name, g: { x0: x.grid.x0, y0: x.grid.y0, cx: x.grid.cx, cy: x.grid.cy, W: x.grid.W, H: x.grid.H, epsg: x.grid.epsg || null, z: b64(new Uint8Array(x.grid.Z.buffer, x.grid.Z.byteOffset, x.grid.Z.byteLength)) } } : { kind: x.kind, on: !!x.on });
      window.__surfLoad = d => {
        state.surfaces = null; const L = surfs(); L.length = 0;
        for (const x of Array.isArray(d) ? d : []) {
          if (x.kind === 'gis') L.push({ kind: 'gis', on: x.on !== false });
          else if (x.kind === 'survey') { if (state.survey) { state.survey.on = x.on !== false; L.push({ kind: 'survey', on: state.survey.on }); } }
          else if (x.g && x.g.z) { try { const u = unb64(x.g.z), Z = new Float32Array(u.buffer, u.byteOffset, u.byteLength / 4); const g = { x0: x.g.x0, y0: x.g.y0, cx: x.g.cx, cy: x.g.cy, W: x.g.W, H: x.g.H, Z: new Float32Array(Z), epsg: x.g.epsg }; let lo = Infinity, hi = -Infinity, n = 0; for (const v of g.Z) if (v === v) { lo = Math.min(lo, v); hi = Math.max(hi, v); n++; } Object.assign(g, { zmin: lo, zmax: hi, n, id: 'sf' + Math.random().toString(36).slice(2, 8) }); L.push({ kind: x.kind, on: x.on !== false, name: x.name, grid: g }); } catch (e) { /* skipped */ } }
        }
        if (!L.some(x => x.kind === 'gis')) L.push({ kind: 'gis', on: true });
        survUi();
      };
      function setSurvey(v) {
        if (!v || !v.doc || v.doc.type !== 'dxf') { setStatus('Survey contours have to come from a DXF or DWG.', 'warn'); return; }
        if (!v.doc.cont) { setStatus('No contours were found in ' + (v.name || 'that DXF') + ' (contours are polylines at their level, or with level labels). It stays on the plan as an overlay.', 'warn'); survUi(); return; }
        state.survey = { id: v.id, on: true }; v.contShow = false; v._vis = null;   // its own copy of the contours is not drawn twice
        survUi(); sync(); renderSoon('Using the survey contours…');
        { const L = surfs(), si = L.findIndex(x => x.kind === 'survey'); if (si > 0) L.unshift(L.splice(si, 1)[0]); renderSurf(); }   // a newly chosen survey goes to the top of the surfaces
        setStatus('Survey contours from ' + (v.name || 'the DXF') + ' now replace the GIS contours over the area of the survey (with the fall arrows and levels worked out from them). Settings → Contours → Surfaces switches them on and off and sets which surface wins where they overlap.', 'ok');
      }
      const survClose = () => { $('survDlg').hidden = true; };
      $('survPick').onclick = () => {
        if (!state.model || state.model.locality) { setStatus('Draw a site plan first (search an address).', 'warn'); return; }
        const L = $('survList'); L.innerHTML = ''; const dx = state.ovs.filter(v => v.doc && v.doc.type === 'dxf');
        if (!dx.length) { const n = document.createElement('div'); n.className = 'none'; n.textContent = 'No DXF or DWG overlays yet: import one.'; L.appendChild(n); }
        for (const v of dx.slice().reverse()) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = (v.name || 'DXF') + (v.doc.cont ? '' : '  (no contours found)'); b.disabled = !v.doc.cont; b.onclick = () => { survClose(); setSurvey(v); }; L.appendChild(b); }
        $('survDlg').hidden = false;
      };
      $('survCancel').onclick = survClose; $('survDlg').addEventListener('keydown', e => { if (e.key === 'Escape') survClose(); });
      $('survImp').onclick = () => { survClose(); $('survFile').value = ''; $('survFile').click(); };
      $('survFile').addEventListener('change', async () => {
        const f = $('survFile').files && $('survFile').files[0]; if (!f) return; if (!/\.(dxf|dwg)$/i.test(f.name)) { setStatus('Survey contours have to come from a DXF or DWG.', 'warn'); return; }
        const n0 = state.ovs.length; await importFile(f, null, { survey: true }); const v = state.ovs.length > n0 ? state.ovs[state.ovs.length - 1] : null; if (v) { v.isSurvey = true; if (!(await useSurveyFaces(v))) setSurvey(v); }
      });
      // ---- start from a survey plan (the start screen, before there is a site): a DXF or DWG in MGA coordinates finds its own site – the lot under the middle of the
      // survey – and once that is drawn the survey is laid over it (and its contours used). A PDF, a picture or a drawing in local coordinates waits for an address to be searched.
      async function surveyPending() {
        const P = state._pendImport; if (!P || !state.model || state.model.locality) return; state._pendImport = null;
        if (P.dxf) { const n0 = state.ovs.length; await importFile(P.file, null, { survey: true }); const v = state.ovs.length > n0 ? state.ovs[state.ovs.length - 1] : null; if (v) { v.isSurvey = true; try { if (!(await useSurveyFaces(v))) setSurvey(v); } catch (e) { console.error(e); } } }
        else await importFile(P.file);
      }
      window.__surveyPending = () => { if (state._pendImport) setTimeout(surveyPending, 60); };
      window.__surveyStart = async file => {
        if (!file || state.busy) return; const hold = (dxf, why) => { state._pendImport = { file, dxf }; setStatus(why + ' Search for the site\'s address (or lot on plan): ' + file.name + ' is laid over the site as soon as the plan is drawn.', 'warn'); const a = $('addr'); if (a) { a.focus(); a.select(); } };
        try {
          setStatus('Reading ' + file.name + '…'); showLoading('Reading the survey…'); await new Promise(r => setTimeout(r, 30));
          const bytes = new Uint8Array(await file.arrayBuffer()), head = String.fromCharCode(...bytes.slice(0, 5)), isPdf = /\.pdf$/i.test(file.name) || head === '%PDF-';
          if (isPdf || isImg(bytes, file.name)) { hideLoading(); hold(false, file.name + ' is a ' + (isPdf ? 'PDF' : 'picture') + ', so it has no coordinates to find the site from.'); return; }
          const doc = isDwg(bytes, file.name) ? await dwgToDoc(bytes) : SP.parseDxf(new TextDecoder('utf-8').decode(bytes)); hideLoading();
          const bb = doc && doc.bbox, inR = (b, k) => b && Math.abs(b[0]) > 1e5 * k && Math.abs(b[2]) < 9e5 * k && Math.abs(b[1]) > 6.4e6 * k && Math.abs(b[3]) < 9.4e6 * k, u = inR(bb, 1) ? 1 : inR(bb, 1000) ? 0.001 : 0;
          if (!u) { hold(true, file.name + ' is not in MGA coordinates, so it cannot find its own site.'); return; }
          let E = (bb[0] + bb[2]) / 2 * u, N = (bb[1] + bb[3]) / 2 * u;
          if (Math.hypot(bb[2] - bb[0], bb[3] - bb[1]) * u > 3000) { const c = (doc.cands || []).filter(q => q.area * u * u > 100 && q.area * u * u < 5e5).sort((a, b) => b.area - a.area)[0]; if (c && c.ring && c.ring.length) { E = c.ring.reduce((a, q) => a + q[0], 0) / c.ring.length * u; N = c.ring.reduce((a, q) => a + q[1], 0) / c.ring.length * u; } }   // (a drawing spread far and wide: the middle of its biggest outline)
          const zr = await window.__ask('Which MGA zone is ' + file.name + ' in?', 'Its coordinates (E ' + Math.round(E).toLocaleString('en-AU') + ', N ' + Math.round(N).toLocaleString('en-AU') + ') say where the site is, once the zone is known.', [{ label: 'Zone 56', value: '56', primary: true, note: 'South East Queensland, and everything east of 150° E (Brisbane, the Gold and Sunshine Coasts, Toowoomba, Rockhampton)' }, { label: 'Zone 55', value: '55', note: '144° to 150° E: Mackay, Townsville, Cairns' }, { label: 'Zone 54', value: '54', note: 'West of 144° E: Mount Isa and the west' }]);
          const zone = +((zr && (zr.value || zr)) || 0); if (!zone) { setStatus('Survey not used.'); return; }
          const ll = SP.tmInv(E, N, zone); setStatus('Finding the lot under the middle of the survey…'); showLoading('Finding the site…');
          let subj; try { subj = await SP.getSubject({ lon: ll[1], lat: ll[0] }); } finally { hideLoading(); }
          state._pendImport = { file, dxf: true }; const rec = { address: 'Lot/Plan ' + subj.lotplan, lotplan: subj.lotplan, lotOnly: true };
          if ($('addr')) $('addr').value = rec.address; setStatus('The survey is over ' + SP.lotOnPlan(subj.lotplan) + ': drawing the site…'); window.__runRec(rec);
        } catch (e) { hideLoading(); setStatus('Could not start from that survey: ' + (e.message || e) + ' Search for the site\'s address instead.', 'err'); }
      };
      $('ovCol').onchange = () => { if (!state.ov) return; pushUndo(); state.ov.lineCol = $('ovCol').value; $('ovForceCol').checked = true; apply('Colouring the proposed plan…'); };
      $('ovTr').addEventListener('input', () => { if (!state.ov) return; state.ov.tr = +$('ovTr').value; state.ov.op = 1 - state.ov.tr / 100; $('ovTrVal').textContent = $('ovTr').value + '%'; const ix = state.ovs.filter(v => v.doc).indexOf(state.ov), g = document.getElementById('ovl' + (ix > 0 ? ix + 1 : '')); if (g) g.setAttribute('opacity', String(Math.max(0.05, state.ov.op))); });
      $('ovTr').addEventListener('change', () => { if (state.ov) renderSoon(); });
      $('ovMove').onclick = () => { setMode(mode === 'move' ? null : 'move'); $('ovMove').blur(); };
      $('ov3').onclick = () => { setMode(mode === 'pts3' ? null : 'pts3'); $('ov3').blur(); };
      $('ovCrop').onclick = () => { setMode(mode === 'crop' ? null : 'crop'); $('ovCrop').blur(); };
      $('ovCropClr').onclick = () => { if (!state.ov || !state.ov.crop) return; pushUndo(); state.ov.crop = null; apply(); };
      $('ovFit').onclick = () => {
        const ov = state.ov; if (!ov || !state.model) return; pushUndo(); const f = SP.ovFit(ov.doc, state.model); ov.T = f.T; ov.fit = f.info; apply('Fitting to the site boundary…'); reportFit(f.info, ov.doc);
      };
      // half a turn about the middle of the site (its area centroid): a rectangular site where the plan landed the wrong way round
      $('ovFlip').onclick = () => {
        const ov = state.ov, m = state.model; if (!ov || !m || !m.subject || !m.subject.rings) return;
        let A = 0, cx = 0, cy = 0; for (const R of m.subject.rings) for (let i = 0, n = R.length; i < n; i++) { const p = R[i], q = R[(i + 1) % n], k = p[0] * q[1] - q[0] * p[1]; A += k; cx += (p[0] + q[0]) * k; cy += (p[1] + q[1]) * k; }
        if (Math.abs(A) < 1e-9) return; cx /= 3 * A; cy /= 3 * A;
        pushUndo(); const T = ov.T; ov.T = { s: T.s, r: Math.atan2(Math.sin(T.r + Math.PI), Math.cos(T.r + Math.PI)), tx: 2 * cx - T.tx, ty: 2 * cy - T.ty }; apply('Turning the overlay half a turn…'); setStatus('Overlay turned 180° about the middle of the site (Ctrl+Z to undo).', 'ok');
      };
      $('ovRemove').onclick = () => { if (!state.ov) return; clearOv(); renderSoon('Removing the proposed plan…'); setStatus('Proposed plan removed.', 'ok'); };
      function clearOv() { setMode(null); const i = state.ovs.indexOf(state.ov); if (i >= 0) state.ovs.splice(i, 1); state.ov = state.ovs[state.ovs.length - 1] || null; importTok++; sync(); }   // removes the current overlay
      window.__ovClear = () => { setMode(null); state.ovs = []; state.ov = null; state.survey = null; state.surfaces = null; state.projDatum = 'mga'; importTok++; sync(); if (typeof renderSurf === 'function') renderSurf(); };   // a new site: no overlays
      // rotation and scale typed in: about the middle of the proposed plan's frame
      function aboutCentre(newS, newR) {
        const ov = state.ov, T = ov.T, c = boxCentre(), g = SP.ovToGround(T, c[0], c[1]), s = newS == null ? T.s : newS, r = newR == null ? T.r : newR, cr = Math.cos(r) * s, sr = Math.sin(r) * s;
        pushUndo(); ov.T = { s, r, tx: g[0] - (cr * c[0] - sr * c[1]), ty: g[1] - (sr * c[0] + cr * c[1]) }; apply();
      }
      $('ovRot').addEventListener('change', () => { if (!state.ov) return; const v = parseFloat($('ovRot').value); if (!isFinite(v)) { sync(); return; } aboutCentre(null, v * Math.PI / 180); });
      $('ovScale').addEventListener('change', () => {
        const ov = state.ov; if (!ov) return; const raw = $('ovScale').value.trim().replace(/^[×x*]/, ''), m = /^1\s*:\s*([\d.]+)$/.exec(raw), v = m ? +m[1] : parseFloat(raw);
        if (!(v > 0)) { sync(); setStatus('Type a scale such as 1:500 (PDF) or a size multiplier (DXF), then press Enter.', 'warn'); return; }
        if (ov.doc.type === 'pdf') aboutCentre(v * PT, null); else aboutCentre(m ? null : v * (ov.doc.units || 1), null);
      });
      for (const id of ['ovRot', 'ovScale']) $(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $(id).blur(); } });

      // ---- the pointer: move / scale / rotate, crop rectangle, 3 point picking
      const cornerS = () => { const tf = tfNow(), T = state.ov.T; return SP.ovLocalBox(state.ov).map(p => { const g = SP.ovToGround(T, p[0], p[1]); return tf(g[0], g[1]); }); };
      const matStr = M => 'matrix(' + M.map(v => v.toFixed(5)).join(' ') + ')';
      const applyPreview = M => { const g = document.getElementById('ovl'), f = document.getElementById('ovfr'); if (g) g.setAttribute('transform', matStr(M)); if (f) f.setAttribute('transform', matStr(M)); };
      function commitMatrix(M) {   // a sheet-space move / turn / scale of the overlay as it was drawn: worked back into its ground transform
        const ov = state.ov, tf = tfNow(), T = ov.T, bx = SP.ovLocalBox(ov), l0 = [(bx[0][0] + bx[2][0]) / 2, (bx[0][1] + bx[2][1]) / 2], l1 = bx[2], sh = p => { const g = SP.ovToGround(T, p[0], p[1]), s = tf(g[0], g[1]); return [M[0] * s[0] + M[2] * s[1] + M[4], M[1] * s[0] + M[3] * s[1] + M[5]]; };
        const n = SP.ovFrom2(l0, l1, toGround(sh(l0)), toGround(sh(l1))); if (n) { pushUndo(); ov.T = n; }
      }
      plan.addEventListener('pointerdown', e => {
        if (!mode || state.busy || !state.ov || !state.model || (e.button && e.button !== 0)) return;
        if (e.target.closest && e.target.closest('.cn, .pbx, .catlh, .tbf, .cfi, .cnm')) return;
        const q = toSheet(e); if (!q) return; e.preventDefault(); e.stopPropagation();
        try { plan.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        if (mode === 'move') {
          const h = e.target.closest && e.target.closest('[data-ovh]'), C = cornerS(), k = pxK();
          const ctr = [(C[0][0] + C[2][0]) / 2, (C[0][1] + C[2][1]) / 2];
          drag = { id: e.pointerId, q0: q, x: e.clientX, y: e.clientY, k: 1 / k, M: [1, 0, 0, 1, 0, 0], kind: 'move' };
          if (h && h.dataset.ovh === 'rot') { drag.kind = 'rot'; drag.c = ctr; drag.a0 = Math.atan2(q[1] - ctr[1], q[0] - ctr[0]); }
          else if (h && /^c\d$/.test(h.dataset.ovh)) { const i = +h.dataset.ovh[1], opp = C[(i + 2) % 4]; drag.kind = 'scale'; drag.c = opp; drag.d0 = Math.hypot(C[i][0] - opp[0], C[i][1] - opp[1]) || 1; }
          plan.classList.add('dragging');
        } else if (mode === 'crop') { crop0 = { id: e.pointerId, q0: q, q1: q, x: e.clientX, y: e.clientY }; }
        else if (mode === 'pts3') { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'click', q0: q }; }
      }, true);
      plan.addEventListener('pointermove', e => {
        if (!mode) return;
        if (drag && e.pointerId === drag.id && drag.kind !== 'click') {
          const q = toSheet(e); if (!q) return;
          if (drag.kind === 'move') drag.M = [1, 0, 0, 1, q[0] - drag.q0[0], q[1] - drag.q0[1]];
          else if (drag.kind === 'scale') { const f = Math.max(0.02, Math.min(60, Math.hypot(q[0] - drag.c[0], q[1] - drag.c[1]) / drag.d0)); drag.M = [f, 0, 0, f, drag.c[0] * (1 - f), drag.c[1] * (1 - f)]; }
          else { let da = Math.atan2(q[1] - drag.c[1], q[0] - drag.c[0]) - drag.a0; if (e.shiftKey) da = Math.round(da / (5 * Math.PI / 180)) * (5 * Math.PI / 180); const c = Math.cos(da), s = Math.sin(da), cx = drag.c[0], cy = drag.c[1]; drag.M = [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]; }
          applyPreview(drag.M);
          const svg = svgEl(); if (svg) for (const el of svg.querySelectorAll('#ovh .ovx')) el.style.display = 'none';
        } else if (crop0 && e.pointerId === crop0.id) {
          const q = toSheet(e); if (!q) return; crop0.q1 = q; const svg = svgEl(); if (!svg) return; let g = svg.querySelector('#ovc'); if (!g) { g = document.createElementNS(NS, 'rect'); g.id = 'ovc'; g.setAttribute('fill', 'rgba(11,79,208,0.08)'); g.setAttribute('stroke', '#0b4fd0'); g.setAttribute('stroke-dasharray', '4 2'); g.setAttribute('pointer-events', 'none'); svg.appendChild(g); }
          g.setAttribute('stroke-width', 1.2 / pxK()); g.setAttribute('x', Math.min(crop0.q0[0], q[0])); g.setAttribute('y', Math.min(crop0.q0[1], q[1])); g.setAttribute('width', Math.abs(q[0] - crop0.q0[0])); g.setAttribute('height', Math.abs(q[1] - crop0.q0[1]));
        }
      });
      function nearestVertex(q) {   // snap a sheet point to a vertex of the proposed plan (local coords) within a few pixels
        const ov = state.ov, tf = tfNow(), T = ov.T, tol = 14 / pxK(); let best = null;
        const test = p => { const g = SP.ovToGround(T, p[0], p[1]), s = tf(g[0], g[1]), d = Math.hypot(s[0] - q[0], s[1] - q[1]); if (d < tol && (!best || d < best.d)) best = { d, p }; };
        for (const pr of SP.ovVisible(ov)) { if (pr.k === 'p') for (const p of pr.P) test(p); else if (pr.k === 'f') for (const r of pr.L) for (const p of r) test(p); }
        return best && best.p;
      }
      function nearestSite(q) {   // snap to the site boundary, other lots and buildings (ground coords)
        const m = state.model, tf = tfNow(), tol = 14 / pxK(); let best = null;
        const test = p => { const s = tf(p[0], p[1]), d = Math.hypot(s[0] - q[0], s[1] - q[1]); if (d < tol && (!best || d < best.d)) best = { d, p }; };
        for (const r of (m.subject.rings || [])) for (const p of r) test(p);
        for (const f of (m.lots || [])) for (const r of (f.geometry.rings || [])) for (const p of r) test(p);
        for (const b of (m.buildings || [])) for (const r of (b.rings || [])) for (const p of r) test(p);
        for (const s of (state.shapes || [])) if (s.pts) for (const p of s.pts) test(p);
        return best && best.p;
      }
      function pick(q) {
        const ov = state.ov, last = pts3[pts3.length - 1];
        if (!last || last.b) {   // a point on the proposed plan
          const v = nearestVertex(q), g = toGround(q), l = v || SP.ovToLocal(ov.T, g[0], g[1]); pts3.push({ a: l, b: null });
          hint('Point A' + pts3.length + ' set' + (v ? ' (snapped to a corner)' : '') + '. Now click where it belongs on the existing plan (B' + pts3.length + ').');
        } else {
          const v = nearestSite(q); last.b = v || toGround(q);
          if (pts3.length >= 3) { solve3(); return; }
          hint('B' + pts3.length + ' set' + (v ? ' (snapped)' : '') + '. Click the next point on the proposed plan (point ' + (pts3.length + 1) + ' of 3).' + (pts3.length >= 2 ? ' Press Enter to use just these two.' : ''));
        }
        refresh();
      }
      function solve3() {
        const done = pts3.filter(p => p.b); if (done.length < 2) return;
        const sol = SP.ovSolve(done.map(p => p.a), done.map(p => p.b)); if (!sol) { setStatus('Those points are too close together to locate the plan. Choose points that are well apart.', 'warn'); pts3 = []; refresh(); return; }
        pushUndo(); state.ov.T = sol.T; const mx = Math.max(...sol.res), sc = scaleText(); pts3 = [];
        setMode(null); apply('Placing the proposed plan…');
        setStatus('Proposed plan located with ' + done.length + ' points (scale ' + sc + ', turned ' + (+normDeg(sol.T.r * 180 / Math.PI).toFixed(1)) + '°). The reference points are within ' + (mx < 0.005 ? '5 mm' : mx.toFixed(2) + ' m') + ' of their targets' + (mx > 0.5 ? ' – check the points.' : '.'), mx > 0.5 ? 'warn' : 'ok');
      }
      const up = e => {
        if (!mode) return;
        if (drag && e.pointerId === drag.id) {
          const d = drag; drag = null; plan.classList.remove('dragging');
          if (d.kind === 'click') { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) { const q = toSheet(e); if (q) pick(q); } return; }
          if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3 && d.kind === 'move') { applyPreview([1, 0, 0, 1, 0, 0]); refresh(); return; }
          commitMatrix(d.M); apply('Moving the proposed plan…'); return;
        }
        if (crop0 && e.pointerId === crop0.id) {
          const c = crop0; crop0 = null; const svg = svgEl(), r = svg && svg.querySelector('#ovc'); if (r) r.remove();
          if (Math.hypot(c.q1[0] - c.q0[0], c.q1[1] - c.q0[1]) < 4) { return; }
          const xs = [c.q0[0], c.q1[0]], ys = [c.q0[1], c.q1[1]], corners = [[Math.min(...xs), Math.max(...ys)], [Math.max(...xs), Math.max(...ys)], [Math.max(...xs), Math.min(...ys)], [Math.min(...xs), Math.min(...ys)]];
          const loc = corners.map(q => { const g = toGround(q); return SP.ovToLocal(state.ov.T, g[0], g[1]); });
          pushUndo(); state.ov.crop = SP.ovCropRing(loc).map(p => p.slice()); setMode(null); apply('Cropping the proposed plan…'); setStatus('Proposed plan cropped to that area. Clear crop shows all of it again.', 'ok');
        }
      };
      plan.addEventListener('pointerup', up);
      plan.addEventListener('pointercancel', () => { drag = null; crop0 = null; plan.classList.remove('dragging'); if (state.model) render(); });
      document.addEventListener('keydown', e => {
        if (!mode) return; const tag = (e.target && e.target.tagName) || ''; if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
        if (e.key === 'Escape') { setMode(null); setStatus('Proposed plan tool finished.'); }
        else if (mode === 'pts3' && e.key === 'Enter') { solve3(); }
        else if (mode === 'pts3' && e.key === 'Backspace') { e.preventDefault(); const l = pts3[pts3.length - 1]; if (l) { if (l.b) l.b = null; else pts3.pop(); hint('Last point removed. Click point ' + (pts3.filter(p => p.b).length + 1) + ' on the proposed plan.'); refresh(); } }
      });

      // ---- locate by tracing (Groundwork): the overlay's drawing in a pop-out window, the site boundary traced over it by hand; the traced stretches are moved
      // onto the drawing's own lines closest to them, and the drawing is placed so that outline sits on the subject site boundary
      (function () {
        const btn = $('ovTrace'); if (!btn) return;
        if (APPN !== 'Groundwork') { btn.remove(); return; }
        let dlg = null, ov = null, vb = null, base = null, lines = [], cur = null, hov = null, down = null;
        const svgNS = NS, el = (tag, a) => { const e = document.createElementNS(svgNS, tag); for (const n in a) e.setAttribute(n, a[n]); return e; };
        function build() {
          dlg = document.createElement('div'); dlg.id = 'trDlg'; dlg.hidden = true; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'trTitle');
          dlg.innerHTML = '<div class="trBox"><div class="trHd"><b id="trTitle">Locate by tracing the site boundary</b><span id="trName"></span><button type="button" class="btn sm" id="trX" title="Close without placing (Esc)">×</button></div>'
            + '<p class="trTip">Click round the site boundary on the drawing (corners are best: the lines you trace are snapped to the drawing\'s own lines nearest them). Click the first point again to close the outline, or press Enter (or double-click) to end a line and start another. Scroll to zoom, drag to move about.</p>'
            + '<div class="trView" id="trView"><svg id="trSvg" tabindex="0" xmlns="http://www.w3.org/2000/svg"><g id="trDraw"></g><g id="trMarks"></g></svg></div>'
            + '<div class="trFt"><button type="button" class="btn sm" id="trUndo" title="Take off the last point (Backspace)">Undo point</button><button type="button" class="btn sm" id="trEnd" title="End this line and start another (Enter)">End line</button><button type="button" class="btn sm" id="trClear">Clear</button><button type="button" class="btn sm" id="trFitV" title="Show the whole drawing">Whole drawing</button>'
            + '<span id="trMsg"></span><button type="button" class="btn sm" id="trCancel">Cancel</button><button type="button" class="btn sm pri" id="trGo" title="Place the overlay so the traced outline sits on the site boundary">Locate site</button></div></div>';
          document.body.appendChild(dlg);
          const svg = $('trSvg');
          $('trX').onclick = $('trCancel').onclick = () => close(false);
          $('trUndo').onclick = undo; $('trEnd').onclick = () => { endLine(); draw(); }; $('trClear').onclick = () => { lines = []; cur = null; draw(); };
          $('trFitV').onclick = () => { setVb(fullBox(), 0.04); draw(); }; $('trGo').onclick = locate;
          svg.addEventListener('wheel', e => { e.preventDefault(); const q = svgPt(e), f = Math.pow(1.0015, e.deltaY); const w = Math.max(1e-3 * base.W, Math.min(4 * base.W, vb[2] * f)), h = vb[3] * w / vb[2]; vb = [q[0] - (q[0] - vb[0]) * w / vb[2], q[1] - (q[1] - vb[1]) * h / vb[3], w, h]; applyVb(); draw(); }, { passive: false });
          svg.addEventListener('pointerdown', e => { try { svg.focus({ preventScroll: true }); } catch (_) { /* ignore */ } down = { id: e.pointerId, x: e.clientX, y: e.clientY, vb: vb.slice(), pan: e.button !== 0, moved: false }; try { svg.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } e.preventDefault(); });
          svg.addEventListener('pointermove', e => {
            if (down && e.pointerId === down.id) { const dx = e.clientX - down.x, dy = e.clientY - down.y; if (down.moved || Math.hypot(dx, dy) > 4) { down.moved = true; const k = down.vb[2] / svg.clientWidth; vb = [down.vb[0] - dx * k, down.vb[1] - dy * k, vb[2], vb[3]]; applyVb(); svg.classList.add('pan'); return; } }
            hov = svgPt(e); if (cur && cur.pts.length) marks();
          });
          svg.addEventListener('pointerup', e => { const d = down; down = null; svg.classList.remove('pan'); if (!d || e.pointerId !== d.id) return; if (d.moved) { draw(); return; } if (!d.pan) click(svgPt(e)); });
          svg.addEventListener('pointerleave', () => { hov = null; marks(); });
          svg.addEventListener('dblclick', e => { e.preventDefault(); endLine(); draw(); });
          svg.addEventListener('contextmenu', e => e.preventDefault());
          window.addEventListener('keydown', e => {   // while the window is open its keys are its own (the plan's shortcuts wait)
            if (dlg.hidden) return; e.stopPropagation();
            if (e.key === 'Escape') { e.preventDefault(); close(false); }
            else if (e.key === 'Enter' && !/BUTTON/.test((e.target && e.target.tagName) || '')) { e.preventDefault(); endLine(); draw(); }
            else if (e.key === 'Backspace' || ((e.ctrlKey || e.metaKey) && /^z$/i.test(e.key))) { e.preventDefault(); undo(); }
          }, true);
        }
        // the drawing is shown in its own coordinates: x right, y up on the drawing; on screen 1 drawing unit = base.k preview units, y down
        const toV = p => [(p[0] - base.x0) * base.k, (base.y1 - p[1]) * base.k], toL = q => [q[0] / base.k + base.x0, base.y1 - q[1] / base.k];
        const svgPt = e => { const svg = $('trSvg'), m = svg.getScreenCTM(); const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(m.inverse()); return [q.x, q.y]; };
        const pxU = () => vb[2] / Math.max(1, $('trSvg').clientWidth);   // preview units per screen pixel
        const applyVb = () => $('trSvg').setAttribute('viewBox', vb.map(v => v.toFixed(3)).join(' '));
        const fullBox = () => { const B = SP.ovLocalBox({ doc: ov.doc }); return B.map(toV); };
        function setVb(C, pad) {
          const xs = C.map(p => p[0]), ys = C.map(p => p[1]); let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); const w0 = (x1 - x0) || 1, h0 = (y1 - y0) || 1; x0 -= w0 * pad; x1 += w0 * pad; y0 -= h0 * pad; y1 += h0 * pad;
          const svg = $('trSvg'), ar = (svg.clientWidth || 800) / (svg.clientHeight || 500); let w = x1 - x0, h = y1 - y0; if (w / h < ar) { const nw = h * ar; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / ar; y0 -= (nh - h) / 2; h = nh; }
          vb = [x0, y0, w, h]; applyVb();
        }
        function open() {
          ov = state.ov; if (!ov || !state.model || state.model.locality) { setStatus('Open a site and import an overlay first.', 'warn'); return; }
          setMode(null);
          if (!dlg) build();
          const B = SP.ovLocalBox({ doc: ov.doc }), xs = B.map(p => p[0]), ys = B.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), W = Math.max(x1 - x0, y1 - y0) || 1, k = 1000 / W;
          base = { x0, y1, k, W: 1000 };
          const o = { overlay: Object.assign({}, ov, { T: { s: 1, r: 0, tx: 0, ty: 0 }, crop: null, op: 1, show: true, lineCol: null, _vis: null, _visKey: null }), ovIdx: 0 };
          let g = SP.overlaySvg(o, (x, y) => [(x - x0) * k, (y1 - y) * k], { x: -1e7, y: -1e7, w: 2e7, h: 2e7 }, 1000 / k);
          g = g.replace(/^<g id="ovl"/, '<g').replace(/stroke-width="([\d.]+)"/g, (m, w) => 'stroke-width="' + (0.7 + 1.6 * +w).toFixed(2) + '"');
          $('trDraw').innerHTML = g;
          const sv = ov._trace; lines = sv ? sv.map(l => ({ pts: l.pts.map(p => p.slice()), closed: !!l.closed, tol: l.tol })) : []; cur = null;
          $('trName').textContent = ov.name || ''; $('trMsg').textContent = '';
          dlg.hidden = false;
          requestAnimationFrame(() => { setVb((ov.crop || ov.frame ? SP.ovLocalBox(ov) : B).map(toV), 0.08); draw(); try { $('trSvg').focus(); } catch (_) { /* ignore */ } });
        }
        function close(keep) { if (!dlg) return; if (keep !== false || lines.length) ov._trace = lines.filter(l => l.pts.length).map(l => ({ pts: l.pts, closed: l.closed, tol: l.tol })); dlg.hidden = true; down = null; }
        function click(q) {
          const p = toL(q), tol = 14 * pxU() / base.k;
          if (!cur) { cur = { pts: [], closed: false, tol }; lines.push(cur); }
          const P = cur.pts, last = P[P.length - 1];
          if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 3 * pxU() / base.k) { endLine(); draw(); return; }   // the second click of a double-click
          if (P.length >= 3 && Math.hypot(p[0] - P[0][0], p[1] - P[0][1]) < 10 * pxU() / base.k) { cur.closed = true; endLine(); draw(); return; }   // back on the first point: the outline is closed
          P.push(p); cur.tol = Math.min(cur.tol, tol); draw();
        }
        function endLine() { if (cur && cur.pts.length < 2) lines.splice(lines.indexOf(cur), 1); cur = null; }
        function undo() {
          if (!cur) { const l = lines[lines.length - 1]; if (!l) return; if (l.closed) { l.closed = false; cur = l; draw(); return; } cur = l; }
          cur.pts.pop(); if (!cur.pts.length) { lines.splice(lines.indexOf(cur), 1); cur = null; } draw();
        }
        let snapC = null;
        function draw() {
          const g = $('trMarks'); g.innerHTML = ''; const px = pxU(), use = lines.filter(l => l.pts.length >= 2);
          snapC = use.length ? SP.ovSnapTrace(ov.doc, use) : null;
          for (const l of lines) {   // the lines as clicked (dashed)
            if (!l.pts.length) continue; const V = l.pts.map(toV);
            g.appendChild(el(l.closed ? 'polygon' : 'polyline', { points: V.map(v => v[0].toFixed(2) + ',' + v[1].toFixed(2)).join(' '), fill: 'none', stroke: '#a4532c', 'stroke-width': (1.2 * px).toFixed(4), 'stroke-dasharray': (5 * px) + ' ' + (4 * px), opacity: 0.8 }));
            for (const v of V) g.appendChild(el('circle', { cx: v[0], cy: v[1], r: 3 * px, fill: '#fff', stroke: '#a4532c', 'stroke-width': 1.2 * px }));
          }
          if (snapC) for (const l of snapC.lines) {   // the same lines on the drawing's own linework
            const V = l.pts.map(toV); g.appendChild(el(l.closed ? 'polygon' : 'polyline', { points: V.map(v => v[0].toFixed(2) + ',' + v[1].toFixed(2)).join(' '), fill: l.closed ? 'rgba(164,83,44,0.08)' : 'none', stroke: '#a4532c', 'stroke-width': (3 * px).toFixed(4), 'stroke-linejoin': 'round', opacity: 0.9 }));
            V.forEach((v, i) => { if (l.corner[i]) g.appendChild(el('rect', { x: v[0] - 3.5 * px, y: v[1] - 3.5 * px, width: 7 * px, height: 7 * px, fill: '#a4532c' })); });
          }
          marks();
          const n = use.length, msg = !n ? 'Nothing traced yet.' : snapC.snapped + ' of ' + snapC.edges + ' traced stretches follow a line on the drawing' + (snapC.snapped < snapC.edges ? ' (the others are used as traced)' : '') + '.';
          $('trMsg').textContent = msg; $('trGo').disabled = !n; $('trUndo').disabled = !lines.length; $('trEnd').disabled = !cur;
        }
        function marks() {   // the line from the last point to the pointer
          const g = $('trMarks'); const r = g.querySelector('.trRub'); if (r) r.remove();
          if (!cur || !cur.pts.length || !hov) return; const a = toV(cur.pts[cur.pts.length - 1]), px = pxU();
          const ln = el('line', { class: 'trRub', x1: a[0], y1: a[1], x2: hov[0], y2: hov[1], stroke: '#a4532c', 'stroke-width': 1.2 * px, 'stroke-dasharray': (3 * px) + ' ' + (3 * px) }); ln.style.pointerEvents = 'none'; g.appendChild(ln);
        }
        function locate() {
          endLine(); const use = lines.filter(l => l.pts.length >= 2); if (!use.length) return;
          const sn = SP.ovSnapTrace(ov.doc, use), f = SP.ovFitTrace(sn.lines, state.model, ov.doc);
          if (!f) { $('trMsg').textContent = 'Those lines could not be fitted to the site boundary. Trace at least two sides (corner to corner).'; return; }
          close(true); pushUndo(); ov.T = f.T; ov.fit = { method: 'trace' }; state.ov = ov; apply('Placing the overlay on the traced boundary…');
          const md = f.md, good = f.cov > 0.3 && md < 1.5;
          setStatus('Overlay located from the traced boundary: ' + sn.snapped + ' of ' + sn.edges + ' traced stretches followed the drawing\'s lines; on the site they lie within ' + (md < 0.05 ? '5 cm' : md.toFixed(2) + ' m') + ' of the boundary on average, covering ' + Math.round(100 * Math.min(1, f.cov)) + '% of it.'
            + (f.ambig ? ' It fits about as well turned another way: check it, and use Flip 180° about the site if it is the wrong way round.' : f.how === 'north' ? ' The north arrow on the drawing decided which way round.' : '') + (good ? '' : ' Check it: trace more of the boundary if it is out.'), good && !f.ambig ? 'ok' : 'warn');
        }
        btn.onclick = () => { btn.blur(); open(); };
        window.__trDbg = () => base; window.__trLines = () => snapC && snapC.lines; window.__trRaw = () => lines;   // (for the tests)
      })();

      // ---- project file
      window.__ovSave = () => state.ovs.length ? state.ovs.map(saveOne) : null;
      const saveOne = ov => {
        const o = { name: ov.name, page: ov.page || 1, T: ov.T, crop: ov.crop, frame: ov.frame || null, tr: ov.tr, noHatch: !!ov.noHatch, noText: !!ov.noText, lineCol: ov.lineCol || null, contShow: ov.contShow !== false, contCol: ov.contCol || null, contUnit: ov.contUnit || 'auto', contUse: !!(state.survey && state.survey.id === ov.id && state.survey.on), surv: !!(state.survey && state.survey.id === ov.id), isSurvey: !!ov.isSurvey, datum: state.projDatum === ov.id, show: ov.show !== false };
        if (ov.bytes && ov.bytes.length < 40e6) o.b64 = b64(ov.bytes); else o.tooBig = true; return o;
      };
      window.__ovLoad = async d0 => {
        window.__ovClear(); if (!d0) return;
        for (const d of Array.isArray(d0) ? d0 : [d0]) await loadOne(d);
        sync();
      };
      const loadOne = async d => {
        if (!d.b64) { setStatus('The project\'s overlay ' + (d.name || '') + ' was too large to be stored in the file: import it again.', 'warn'); return; }
        try {
          const bytes = unb64(d.b64), isPdf = String.fromCharCode(...bytes.slice(0, 5)) === '%PDF-';
          const doc = isPdf ? await pdfToDoc(bytes, d.page || 1) : isImg(bytes, d.name) ? await imgToDoc(bytes) : isDwg(bytes, d.name) ? await dwgToDoc(bytes) : SP.parseDxf(new TextDecoder('utf-8').decode(bytes));
          const nv = { doc, T: d.T, crop: d.crop || null, frame: d.frame || null, tr: d.tr == null ? 40 : d.tr, op: 1 - (d.tr == null ? 40 : d.tr) / 100, noHatch: !!d.noHatch, noText: !!d.noText, lineCol: d.lineCol || null, contShow: d.contShow !== false, contCol: d.contCol || null, contUnit: d.contUnit || 'auto', contUse: !!d.contUse, show: d.show !== false, name: d.name || 'Proposed plan', bytes, page: d.page || 1, fit: {} }; ovId(nv); state.ovs.push(nv); state.ov = nv; if (d.surv || d.contUse) state.survey = { id: nv.id, on: !!d.contUse }; nv.isSurvey = !!d.isSurvey; if (d.datum) setTimeout(() => setProjDatum(nv.id), 0);
        } catch (e) { setStatus('The proposed plan in the project file could not be read: ' + (e.message || e), 'warn'); }
      };
      sync();
    })();
