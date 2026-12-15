// ==============================================================================================================
// engine/11-plan-drawing.js – buildSVG: draws a whole sheet (or model space) as SVG from the model and the drawing options. Every layer of the plan is drawn from here.
// ==============================================================================================================
function buildSVG(model, o, px) {
  if (model && model.locality) return buildLocalitySVG(model, o || {}, px);
  o = o || {}; if (o.planType === 'model' && model.plan && model.plan.paper) PG.setModel(model.plan.paper, model.plan.pad); PG.setMode(o.planType === 'model' && !(model.plan && model.plan.ms) ? 'clean' : o.planType, o.frame, o.sideTable, o.repBox); setTS(o); if (o.surfaces) applySurfaces(model, o.surfaces); else applyOvCont(model, o.survey || null);
  model._usvc = (o.shapes || []).filter(s => s && s.usvc);   // existing services drawn in by the person: they join the GIS services
  const pan = o.pan || [0, 0];
  const tf = makeTransform(Object.assign({}, model.plan, { panX: pan[0], panY: pan[1] }));
  const D = model.plan.D, thetaDeg = model.plan.theta * 180 / Math.PI;
  const OB = PG.outer;
  const M = PG.map;
  const R = [];
  const W = px ? px.w : '841mm', H = px ? px.h : '594mm', MS = PG.mode === 'model';
  if (MS) R.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${PG.msPaper.w} ${PG.msPaper.h}" width="${f2(PG.msPaper.w)}mm" height="${f2(PG.msPaper.h)}mm" data-ms="1" data-ext="${f2(M.x)} ${f2(M.y)} ${f2(M.w)} ${f2(M.h)}" font-family="Arial, Helvetica, sans-serif">`);
  else R.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${PG.W} ${PG.H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif">`);
  const GAPF = PG.mode === 'map' || MS ? 0 : PG.gap;   // layout plans: a gap between the frame and the map content; everything (aerial, linework, services, labels) is trimmed there
  const VPR = model.detVp ? detailVpRect(model.detVp) : null; PG.vp = VPR ? [VPR.x, VPR.y, VPR.w, VPR.h] : null;   // a part-sheet detail is only drawn inside its viewport
  R.push(`<defs><clipPath id="mapclip"><path d="${VPR ? windowPath(VPR) : windowPath({ x: M.x + GAPF, y: M.y + GAPF, w: M.w - 2 * GAPF, h: M.h - 2 * GAPF })}"/></clipPath></defs>`);
  if (MS) R.push(`<rect id="msExt" x="${f2(M.x)}" y="${f2(M.y)}" width="${f2(M.w)}" height="${f2(M.h)}" fill="#fff"/>`); else R.push(`<rect width="${PG.W}" height="${PG.H}" fill="#fff"/>`);

  // ---- map content (the inner group is what panning mode moves / scales while dragging, so the frame, legend, north arrow and title block stay put)
  R.push(`<g clip-path="url(#mapclip)"><g id="mapcontent">`);
  R.push(`<rect x="${M.x}" y="${M.y}" width="${M.w}" height="${M.h}" fill="#fff"/>`);
  if (model.imageHref && o.aerial !== false) {
    const GAPA = 0;
    const b = model.imgBBox, k = 1000 / D;
    if (GAPA) R.push(`<defs><clipPath id="aerialclip"><path d="M${f2(M.x + GAPA)} ${f2(M.y + GAPA)}H${f2(M.x + M.w - GAPA)}V${f2(M.y + M.h - GAPA)}H${f2(M.x + GAPA)}Z"/></clipPath></defs><g clip-path="url(#aerialclip)">`);
    // image covers the ground bbox centred on the plan centre, then is rotated about the frame centre
    const iw = (b[2] - b[0]) * k, ih = (b[3] - b[1]) * k;
    const ao = o.aerialOffset || [0, 0], ak = 1000 / D;   // slide the aerial only (metres along the page axes; +y = up)
    const IC = tf((b[0] + b[2]) / 2, (b[1] + b[3]) / 2);   // the middle of the photo on the sheet (on the layout that is the plan centre; a detail plan looks at another part of it)
    const arot = `rotate(${f2(thetaDeg)} ${f2(IC[0])} ${f2(IC[1])})`;
    R.push(`<image id="aerial" data-layer="EX-AERIAL" data-rot="${arot}" x="${f2(IC[0] - iw / 2)}" y="${f2(IC[1] - ih / 2)}" width="${f2(iw)}" height="${f2(ih)}" preserveAspectRatio="none" opacity="${o.opacity == null ? 0.5 : o.opacity}" transform="translate(${f2(ao[0] * ak)} ${f2(-ao[1] * ak)}) ${arot}" xlink:href="${model.imageHref}"/>`);
    if (GAPA) R.push('</g>');
  }

  const flowSlot = R.length; R.push('');
  const dc0 = (o.drain || (o.drainCats && o.impShow)) && !model.locality && PG.mode !== 'map' ? drainCatch(model, o, tf, M) : null, dc = o.drain ? dc0 : null;   // (Sandpit: the catchments' figures always worked out; the hatching and its boxes only with Drainage catchments on)
  if (dc0 && !dc && !model.isDetail) { model._cats = dc0.cats || []; o._catFi = new Map((dc0.cats || []).map(c => [String(c.id), c.fi])); } if (dc && !model.isDetail) model._cats = dc.cats || []; if (dc) o._catFi = new Map((dc.cats || []).map(c => [String(c.id), c.fi]));   // drainage analysis: catchment hatching goes just above the flow arrows, under everything else
  R.push(dc ? dc.svg : '');   // direction-of-fall arrows are filled in here later
  if (o.povl && model.povl && !model.locality) { const pv = povlSvg(model, o, tf, M); R.push(pv.svg); o._povlLeg = pv.leg; } else o._povlLeg = [];   // planning overlays: tinted areas over the aerial, under the linework: above the aerial, under every other drawing object
  { let fv = null; if (floodHook && model.flood && !model.locality) { try { fv = floodHook(model, o, tf, M); } catch (e) { console.error(e); } } R.push(fv ? fv.svg : ''); o._floodLeg = fv ? fv.leg : []; }   // flood study results: over the aerial and the planning overlays, under the linework

  // contours
  const labels = [], obst = [];   // obst: label boxes (sheet mm) that later labels keep clear of
  if (o.contours !== false && model.cont && model.cont.feats.length) {
    const idx = contMajor(model.cont.interval);
    let thin = '', thick = '';
    const inset = { x0: M.x + 5, y0: M.y + 5, x1: M.x + M.w - 5, y1: M.y + M.h - 5 };
    const placed = [];
    const feats = model.cont.feats.slice().sort((a, b) => isMajorLv(b.attributes.elevation_m, idx) - isMajorLv(a.attributes.elevation_m, idx));
    const frameR = { x0: M.x - 1, y0: M.y - 1, x1: M.x + M.w + 1, y1: M.y + M.h + 1 };
    for (const f of feats) {
      const e = f.attributes.elevation_m; const paths = f.geometry.paths || [];
      // clip to the map frame first: contour features run for kilometres beyond the page
      const vis = [];
      for (const p of paths) for (const piece of clipLine(p.map(q => tf(q[0], q[1])), frameR)) vis.push(piece);
      let d = '';
      for (const piece of vis) for (let i = 0; i < piece.length; i++) d += (i ? 'L' : 'M') + f2(piece[i][0]) + ' ' + f2(piece[i][1]);
      if (isMajorLv(e, idx)) thick += d; else thin += d;
      // labels: every contour (or just the 5 m ones), repeated along long lines, kept clear of each other
      const isMajor = Math.abs(e % 5) < 1e-6;
      if (o.contLabels !== false && (o.contLabelMode === '5' ? isMajor : true)) {
        for (const pc of vis) for (const piece of clipLine(pc, inset)) {
          let L = 0; for (let i = 1; i < piece.length; i++) L += Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]);
          if (L < (isMajor ? 44 : 68)) continue;
          const n = Math.max(1, Math.floor(L / 220));
          for (let i = 0; i < n; i++) {
            const pos = pointAlong(piece, L, (i + 0.5) / n);
            if (!pos || placed.some(q => Math.hypot(q[0] - pos[0], q[1] - pos[1]) < (isMajor ? 68 : 60) * Math.max(1, TS))) continue;
            placed.push(pos); { const cw = helvW(String(Math.round(e * 10) / 10), 4.4 * TS) / 2 + 0.5; obst.push(mkBox(pos[0], pos[1], pos[2], -cw, cw, 1.5 * TS - 3.3 * TS, 1.5 * TS + 0.9 * TS)); }
            labels.push(`<text data-layer="EX-CONTOUR-LABELS" transform="translate(${f2(pos[0])} ${f2(pos[1])}) rotate(${f2(pos[2])})" text-anchor="middle" dy="${f2(1.5 * TS)}" font-size="${f2(4.4 * TS)}" fill="#222" stroke="#fff" stroke-width="${f2(1.3 * TS)}" stroke-linejoin="round" paint-order="stroke">${esc(Math.round(e * 10) / 10)}</text>`);
          }
        }
      }
    }
    R.push(`<g fill="none" stroke-linejoin="round">`);
    const MSc = PG.mode === 'model' ? MS_CONT : null;   // model space: lighter, finer contours with short dashes
    if (thin) R.push(`<path data-layer="EX-CONTOURS-MINOR" d="${thin}" stroke="${MSc ? MSc.minor : '#333'}" stroke-width="${MSc ? MSc.w : 0.32}" stroke-dasharray="${MSc ? MSc.da : '6.4 2.8'}"/>`);
    if (thick) R.push(`<path data-layer="EX-CONTOURS-MAJOR" d="${thick}" stroke="${MSc ? MSc.major : '#333'}" stroke-width="${MSc ? MSc.w : 0.32}" stroke-dasharray="${MSc ? MSc.da : '6.4 2.8'}"/>`);
    R.push(`</g>`);
  }

  // roads + lots
  let lotD = '', subjD = '';
  for (const f of model.lots || []) { if (!model.subject.ids.has(f.attributes.lotplan)) lotD += pathD(f.geometry.rings, tf, true); }
  subjD = pathD(subjOut(model).outer, tf, true);
  for (const sg of subjOut(model).inner) lotD += `M${f2(tf(sg[0][0], sg[0][1])[0])} ${f2(tf(sg[0][0], sg[0][1])[1])}L${f2(tf(sg[1][0], sg[1][1])[0])} ${f2(tf(sg[1][0], sg[1][1])[1])}`;   // lot lines inside a multi-lot site
  R.push(`<g fill="none" stroke-linejoin="round" stroke-linecap="round">`);
  if (lotD) R.push(`<path data-layer="EX-LOT-BOUNDARIES" d="${lotD}" stroke="#000" stroke-width="0.25"/>`);
  const eIn = (x, y) => { const q = tf(x, y); return q[0] > M.x + GAPF + 3 && q[0] < M.x + M.w - GAPF - 3 && q[1] > M.y + GAPF + 3 && q[1] < M.y + M.h - GAPF - 3; };
  const FSE = 6 * TS, ease = o.easements !== false && !model.locality ? easeList(model, eIn, helvW('EMT', FSE) / 2 * D / 1000) : [];
  if (ease.length) { let ed = ''; for (const e of ease) ed += pathD(e.rings, tf, true);
    if (o.easeHatch) R.push(`<path data-layer="EX-EASEMENTS" d="${ed}" fill="${EASE_FILL}" fill-opacity="0.4" stroke="none"/>`);   // Groundwork: a light yellow see-through fill, no outline
    else R.push(`<path data-layer="EX-EASEMENTS" d="${ed}" stroke="${EASE_COL}" stroke-width="0.5" stroke-dasharray="5 1.2 0.8 1.2" stroke-linecap="butt"/>`); }
  if (PG.mode === 'map' && o.redSite !== false) R.push(`<path data-layer="EX-SUBJECT-HIGHLIGHT" d="${subjD}" fill="#e8141c" fill-opacity="0.34" stroke="none"/><path data-layer="EX-SUBJECT-BOUNDARY" d="${subjD}" stroke="#ee1111" stroke-width="1.3"/>`);
  else if (PG.mode === 'map') R.push(`<path data-layer="EX-SUBJECT-BOUNDARY" d="${subjD}" stroke="#000" stroke-width="1.3"/>`);
  else R.push(`<path data-layer="EX-SUBJECT-BOUNDARY" d="${subjD}" stroke="#000" stroke-width="1.0"/>`);
  R.push(`</g>`);
  if (o.kerbs !== false) {
    const kf = { x0: M.x - 1, y0: M.y - 1, x1: M.x + M.w + 1, y1: M.y + M.h + 1 }; let kd = '';
    for (const l of kerbLines(model)) for (const piece of clipLine(l.map(q => tf(q[0], q[1])), kf)) for (let i = 0; i < piece.length; i++) kd += (i ? 'L' : 'M') + f2(piece[i][0]) + ' ' + f2(piece[i][1]);
    if (kd) R.push(`<path id="kerbs" data-layer="EX-KERBS" d="${kd}" fill="none" stroke="#555" stroke-width="0.22" stroke-dasharray="3.5 1 0.5 1" stroke-linejoin="round" stroke-linecap="butt"/>`);   // dash-dot
  }
  // easement labels (EMT, in the house-number style) and house numbers go first: they are fixed, and the service and street labels keep clear of them
  const LL0 = lotLabels(model, o);
  const numsOff = (() => {   // zoomed out so far that the house numbers would run into each other: the neighbours' numbers (and lot on plan under them) are left off
    const B = []; for (const v of LL0) { if (v.subj || !v.num) continue; const q = tf(v.x, v.y); if (q[0] < M.x || q[0] > M.x + M.w || q[1] < M.y || q[1] > M.y + M.h) continue; const fs = LOTNUM_FS(false), w = helvW(String(v.num), fs, false) / 2 + 0.4; B.push([q[0] - w, q[1] + 2 * TS - fs - 0.3, q[0] + w, q[1] + 2 * TS + 0.3]); }
    if (B.length < 4) return false; B.sort((a, b) => a[0] - b[0]); let hit = 0;
    for (let i = 0; i < B.length; i++) { let h = false; for (let j = i + 1; j < B.length && B[j][0] < B[i][2]; j++) if (B[j][1] < B[i][3] && B[j][3] > B[i][1]) { h = true; break; } if (!h) for (let j = i - 1; j >= 0 && B[i][0] < B[j][2]; j--) if (B[j][1] < B[i][3] && B[j][3] > B[i][1]) { h = true; break; } if (h) hit++; }
    return hit > 0.1 * B.length;
  })();
  const eLbl = numsOff || (o.easeHatch && D > 100) ? [] : ease.map(e => ({ p0: tf(e.pos[0], e.pos[1]), t: 'EMT' }));   // horizontal, in the house-number style (left off with the neighbours' house numbers when zoomed right out)
  for (const l of eLbl) { const w = helvW(l.t, FSE) / 2 + 0.6; obst.push(mkBox(l.p0[0], l.p0[1], 0, -w, w, 2 * TS - 0.75 * FSE, 2 * TS + 0.22 * FSE)); }
  for (const b of numberBoxes(model, tf, M, o)) obst.push(b);
  const sv = drawServices(model, o, tf, M, obst); R.push(sv.svg);
  if (eLbl.length) {
    const tl = eLbl.map(l => `<text x="${f2(l.p0[0])}" y="${f2(l.p0[1])}" text-anchor="middle" dy="${f2(2 * TS)}">${l.t}</text>`);
    R.push(`<g data-layer="EX-EASEMENTS-LABELS" font-size="${f2(FSE)}" fill="#000" stroke="#fff" stroke-width="${f2(1.6 * TS)}" stroke-linejoin="round" paint-order="stroke">${tl.join('')}</g>`);
  }
  const NOBOX = { svg: '', box: { x: -1e5, y: -1e5, w: 0, h: 0 } };
  const BO = o.boxOver || {};
  const siteR = PG.mode === 'map' ? null : (subjOut(model).outer || []).filter(r => r.length >= 3).map(r => r.map(q => tf(q[0], q[1]))), placedB = [];   // outside the infrastructure maps the boxes keep off the subject site
  model.boxClash = false;   // set when a box that was not placed by the person still has to cover part of the subject site (the app then zooms out a step when the scale is automatic)
  const putBox = (r, ov, def) => { const pb = placeBox(r, ov, autoBoxPos(r, ov, def, M, placedB, siteR), M); if (pb.box.w > 0) { placedB.push(pb.box); if (siteR && !(ov && isFinite(ov.x)) && rectHitsRings(pb.box, siteR)) model.boxClash = true; } return pb; };
  const COL = PG.col, CG = 3, BW = COL ? (COL.band ? 132 : COL.w - 2 * CG) : 0, COLM = COL ? { x: COL.x, y: COL.y, w: COL.w, h: COL.h } : null;
  o._catLeg = []; o._tcLeg = null;   // the legend's catchment rows: one for each kind (and look) of catchment that can be seen in the plan window
  if (o.drainCats) { const seen = new Map(), NM = { pr: 'PROPOSED CATCHMENT', ex: 'EXISTING CATCHMENT', ext: 'EXTERNAL CATCHMENT' };
    for (const c of o.shapes || []) { if (!c || !c.cat || !c.pts || c.pts.length < 3) continue; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of c.pts) { const p = tf(q[0], q[1]); if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
      if (x1 < M.x || x0 > M.x + M.w || y1 < M.y || y0 > M.y + M.h) continue; const st = catSty(c), kd = catKind(c), key = kd + '|' + st.line + '|' + st.fill + '|' + st.fa + '|' + st.dash;
      if (!seen.has(key)) seen.set(key, { kd, st, names: [], sids: [] }); if (c.name) seen.get(key).names.push(c.name); seen.get(key).sids.push(String(c.id)); }
    for (const v of [...seen.values()].sort((a, b) => ['pr', 'ex', 'ext'].indexOf(a.kd) - ['pr', 'ex', 'ext'].indexOf(b.kd))) { const nm = v.names.sort(), n = nm.length;
      o._catLeg.push({ t: NM[v.kd] + (n > 1 ? 'S' : '') + (n ? ' (' + (n <= 4 ? nm.join(', ') : nm[0] + ' TO ' + nm[n - 1]) + ')' : ''), line: v.st.line, fill: v.st.fill, fa: v.st.fa, w: v.st.w, dash: v.st.dash, sids: v.sids }); }
    const tcs = (o.shapes || []).find(c => hasTcPath(c) && c.qpt.path.some(q => { const p = tf(q[0], q[1]); return p[0] >= M.x && p[0] <= M.x + M.w && p[1] >= M.y && p[1] <= M.y + M.h; }));
    o._tcLeg = tcs ? catSty(tcs).line : null; }
  if (PG.mode === 'model' || o.legRows) { try { model._msLeg = drawLegend(sv.legend, M, Object.assign({}, o, { hasCont: hasContours(model), contInt: model.cont && model.cont.interval, hasEase: ease.length > 0, msLeg: true }), D); } catch (e) { console.error(e); model._msLeg = null; } }
  const legR = o.legend === false ? null : drawLegend(sv.legend, M, Object.assign({}, o, { hasCont: hasContours(model), contInt: model.cont && model.cont.interval, hasEase: ease.length > 0, boxW: BW }), D);
  let LG = !legR ? NOBOX : COL ? NOBOX : putBox(legR, BO.legend, [legR.box.x, legR.box.y]); const SF = PG.frame === 'simple' ? drawSimpleFrame(model, M, D, o) : null;
  let IB = NOBOX, colBoxes = null;
  if (COL) {   // the information column: legend, site details, drainage box and catchment table, one under another, all the same width (a wider one is scaled to fit)
    const dcx = dc, list = [];
    if (legR) list.push(['legend', legR]);
    const drR = dcx && o.drainBox !== false ? drainBoxSvg(drainBoxGeom(dcx, BW)) : null, ctR = dcx && o.drainBox !== false && dcx.cats && dcx.cats.length ? catBoxBuild(dcx.cats, !!o.editing, BW) : null, ewR = o.earthTab ? earthBoxBuild(o.earthTab, BW) : null;
    const hOf = r => r.box.h * Math.min(1, BW / r.box.w), used = list.reduce((a, q) => a + hOf(q[1]) + CG, CG) + (drR ? hOf(drR) + CG : 0) + (ctR ? hOf(ctR) + CG : 0) + (ewR ? hOf(ewR) + CG : 0);
    if (PG.side || o.infoBox !== false) list.push(['info', drawSiteBox(model, o, drainCatch(model, Object.assign({}, o, { shapes: (o.shapes || []).filter(x => x && x.struct), buildings: o.buildings }), tf, M), M, COL.band ? COL.h - 2 * CG : Math.max(40, COL.h - used - CG), BW)]);
    if (drR) list.push(['drain', drR]); if (ctR) list.push(['cat', ctR]); if (ewR) list.push(['earth', ewR]);
    let yy = COL.y + CG; colBoxes = {};
    if (COL.band) {   // a band along the top or bottom: the boxes side by side at full size; a box too tall for the band runs on into more columns; if they still do not fit, the band is made as low as it can be while everything fits
      const legO = Object.assign({}, o, { hasCont: hasContours(model), contInt: model.cont && model.cont.interval, hasEase: ease.length > 0, boxW: BW }), siteDc = (PG.side || o.infoBox !== false) ? drainCatch(model, Object.assign({}, o, { shapes: (o.shapes || []).filter(x => x && x.struct), buildings: o.buildings }), tf, M) : null;
      const mk = Hb => { const L = []; if (legR) L.push(['legend', drawLegend(sv.legend, M, Object.assign({}, legO, { maxH: Hb }), D)]); if (PG.side || o.infoBox !== false) L.push(['info', drawSiteBox(model, o, siteDc, M, Hb, BW, true)]); if (drR) L.push(['drain', drR]); if (ctR) L.push(['cat', ctR]); if (ewR) L.push(['earth', ewR]); return L; };
      const fits = (L, Hb) => L.every(([, r]) => r.box.h <= Hb + 0.05) && L.reduce((a, [, r]) => a + r.box.w, 0) + CG * Math.max(0, L.length - 1) <= COL.w - 2 * CG + 0.05;
      const Hsel = Math.min(PG.COL_W, PG.map.h + COL.h) - 2 * CG; let need = Hsel;   // the smallest band, from the height chosen upwards, that holds everything
      if (!fits(mk(Hsel), Hsel)) { need = null; for (let h2 = Hsel + 2; h2 <= 400; h2 += 2) if (fits(mk(h2), h2)) { need = h2; break; } if (need == null) need = 400; }
      const needT = need + 2 * CG;
      if (Math.abs(needT - COL.h) > 0.6 && !o._bandRetry && (needT > COL.h || PG.bandMin)) { PG.bandMin = needT > PG.COL_W + 0.5 ? needT : 0; if (o.annots) o.annots.length = 0; return buildSVG(model, Object.assign({}, o, { _bandRetry: true }), px); }   // drawn again with the band at that height
      const L = mk(COL.h - 2 * CG); let xx = COL.x + CG;
      for (const [key, r] of L) { const pb = placeBox(r, { x: xx, y: COL.y + CG, k: 1 }, [xx, COL.y + CG], { x: COLM.x - 1e4, y: COLM.y - 1e4, w: COLM.w + 2e4, h: COLM.h + 2e4 }); colBoxes[key] = pb; xx += pb.box.w + CG; if (r.hits) pb.hits = bakeBox(r.hits, pb.k, pb.box.x - pb.k * r.box.x, pb.box.y - pb.k * r.box.y); }
      list.length = 0;
    }
    for (const [key, r] of list) { const k = Math.min(1, BW / r.box.w), pb = placeBox(r, { x: COL.x + CG, y: yy, k }, [COL.x + CG, yy], { x: COLM.x, y: COLM.y - 1e4, w: COLM.w, h: COLM.h + 2e4 }); colBoxes[key] = pb; yy += pb.box.h + CG; if (r.hits) pb.hits = bakeBox(r.hits, pb.k, pb.box.x - pb.k * r.box.x, pb.box.y - pb.k * r.box.y); }
    if (colBoxes.legend) LG = colBoxes.legend; if (colBoxes.info) IB = colBoxes.info;
  }
  if (!COL && (PG.side || o.infoBox !== false)) {   // the site details box: docked at the right of the due diligence plan, otherwise bottom left of the map
    const r = drawSiteBox(model, o, drainCatch(model, Object.assign({}, o, { shapes: (o.shapes || []).filter(x => x && x.struct), buildings: o.buildings }), tf, M), M), S0 = PG.modes.sketch.map;
    IB = PG.side ? placeBox(r, BO.info, [S0.x + S0.w - PG.SIDE_W, S0.y], M) : putBox(r, BO.info, [M.x + 4, M.y + M.h - 4 - r.box.h]);
  }
  // leader notes at the water and sewer property connection points into the subject site
  let connSvg = '';
  const userCps = model.locality ? [] : (o.userNotes || []).map(u => ({ cat: 'user', user: true, id: u.id, key: 'u' + u.id, tb: !!u.tb, x: u.x, y: u.y, off: u.off, ww: +u.ww || 0, bg: u.bg || '', st: noteSt(u), lines: String(u.text || '').toUpperCase().split('\n').map(l => l.trim()) }));
  if (((o.connNotes && o.services) || userCps.length) && !model.locality) {
    const cps = (o.connNotes && o.services ? connPoints(model, o).map(c => { const t = o.tipOver && o.tipOver[c.key], tx = o.noteText && o.noteText[c.key]; return t || tx ? Object.assign({}, c, t ? { x: t[0], y: t[1] } : {}, tx ? { lines: tx.split('\n') } : {}) : c; }) : []).concat(userCps);   // an arrow end the person has moved (tipOver, ground coordinates) replaces the pipe end
    if (cps.length) {
      const blk = [{ x0: PG.north.x - PG.north.r - 4, y0: PG.north.y - PG.north.r - 4, x1: PG.north.x + PG.north.r + 4, y1: PG.north.y + PG.north.r + 4 }, { x0: LG.box.x, y0: LG.box.y, x1: LG.box.x + LG.box.w, y1: LG.box.y + LG.box.h }, { x0: IB.box.x, y0: IB.box.y, x1: IB.box.x + IB.box.w, y1: IB.box.y + IB.box.h }];
      const notes = placeConnNotes(model, tf, M, cps, obst.concat(sv.lbl), blk, o.noteOver);
      connSvg = connNotesSvg(notes, o.editing, o.annots);
      for (const n of notes) sv.lbl.push(mkBox((n.x0 + n.x1) / 2, (n.y0 + n.y1) / 2, 0, -(n.x1 - n.x0) / 2, (n.x1 - n.x0) / 2, -(n.y1 - n.y0) / 2, (n.y1 - n.y0) / 2));   // street names keep clear of them
    }
  }
  if (o.buildings !== false && !o.bldHide && !o.bldOff && model.buildings && model.buildings.length) {
    let bd = ''; for (const b of model.buildings) bd += pathD(b.rings, tf, true);
    // manual adjustment: nudge (metres along the page axes; +y = up the page), scale and rotation about the middle of the outlines
    let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    for (const b of model.buildings) for (const r of b.rings) for (const q of r) { const t = tf(q[0], q[1]); bx0 = Math.min(bx0, t[0]); bx1 = Math.max(bx1, t[0]); by0 = Math.min(by0, t[1]); by1 = Math.max(by1, t[1]); }
    const bpv = [(bx0 + bx1) / 2, (by0 + by1) / 2];
    R.push(`<g id="bldg" data-layer="EX-BUILDINGS" data-px="${f2(bpv[0])}" data-py="${f2(bpv[1])}" transform="${bldgTransform(o.bOffset, o.bScale, o.bRot, D, bpv)}" fill="none" stroke-linejoin="round"><path d="${bd}" stroke="#fff" stroke-opacity="0.65" stroke-width="0.9"/><path d="${bd}" stroke="#666" stroke-width="0.35"/></g>`);
  }
  R.push(labels.join(''));
  if (!model.locality) ovList(o).forEach((ov, i) => R.push(overlaySvg(Object.assign({}, o, { overlay: ov, ovIdx: i }), tf, M, D)));   // the proposed site plan, above the existing linework and under the drawings and boxes
  if (o.cutfill && o.cutfill.D && !model.locality && PG.mode !== 'map') R.push(cutFillSvg(o.cutfill, tf, o.cfOp != null ? o.cfOp / 100 : 1));   // the cut / fill hatching: under the drawings, the earthworks and the design contours
  if (daHook && !model.locality) { let dv = null; try { dv = daHook(model, o, tf, M); } catch (e) { console.error(e); } if (dv) R.push(dv.svg); }   // development applications: numbered markers above the existing linework, under the drawings
  R.push(markupSvg(model, o, tf));
  if (!model.locality && PG.mode !== 'map') R.push(earthSvg(model, o, tf));
  if (!model.locality) R.push(propSvcSvg(model, o, tf));
  if (!model.locality && PG.mode !== 'map') R.push(propLotsSvg(model, o, tf));
  if (o.details && o.details.length && !model.locality && !model.isDetail) R.push(detailRefSvg(o, tf));
  if (o.design && o.design.grid && !model.locality && PG.mode !== 'map') { const gb = groundBBox(model.plan); R.push(designContSvg(o.design.grid, tf, [gb[0] - 20, gb[1] - 20, gb[2] + 20, gb[3] + 20], o.design.iv)); }
  if (o.drn && !model.locality && PG.mode !== 'map') R.push(drnSvg(o, tf, D));
  if (o.sections && o.sections.length && !model.locality && PG.mode !== 'map') R.push(sectionsSvg(o.sections, tf, !!o.editing, o.selSec, o.secDwg));
  if (connSvg) R.push(connSvg);

  // direction of fall arrows and surface levels (both optional)
  if (o.flow || o.levels) {   // (the arrows themselves go into the slot kept under everything, just after the aerial)
    const fb = [{ x0: PG.north.x - PG.north.r - 2, y0: PG.north.y - PG.north.r - 2, x1: PG.north.x + PG.north.r + 2, y1: PG.north.y + PG.north.r + 2 }]; fb.push({ x0: LG.box.x, y0: LG.box.y, x1: LG.box.x + LG.box.w, y1: LG.box.y + LG.box.h }, { x0: IB.box.x, y0: IB.box.y, x1: IB.box.x + IB.box.w, y1: IB.box.y + IB.box.h });
    if (o.flow) R[flowSlot] = drawFlow(model, o, tf, M, fb);
    if (o.levels) R.push(drawFall(model, o, tf, M, fb));
  }

  // street names along road centrelines
  if (o.streets !== false && model.streets && model.streets.length) {
    const inset2 = { x0: M.x + 8, y0: M.y + 8, x1: M.x + M.w - 8, y1: M.y + M.h - 8 };
    const byName = new Map(), rawLines = new Map();
    for (const f of model.streets) {
      const name = streetLabel(f.attributes); if (!name || !f.geometry) continue;
      for (const p of f.geometry.paths || []) {
        const ptsP = p.map(q => tf(q[0], q[1]));
        if (!rawLines.has(name)) rawLines.set(name, []);
        rawLines.get(name).push(ptsP);
      }
      for (const p of f.geometry.paths || []) for (const piece of clipLine(p.map(q => tf(q[0], q[1])), inset2)) {
        let L = 0; for (let i = 1; i < piece.length; i++) L += Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]);
        if (!byName.has(name)) byName.set(name, []);
        byName.get(name).push({ piece, L });
      }
    }
    const blocked = [{ x0: PG.north.x - PG.north.r - 6, y0: PG.north.y - PG.north.r - 6, x1: PG.north.x + PG.north.r + 6, y1: PG.north.y + PG.north.r + 6 }]; blocked.push({ x0: LG.box.x - 2, y0: LG.box.y - 2, x1: LG.box.x + LG.box.w + 2, y1: LG.box.y + LG.box.h + 2 }, { x0: IB.box.x - 2, y0: IB.box.y - 2, x1: IB.box.x + IB.box.w + 2, y1: IB.box.y + IB.box.h + 2 });
    const placedS = [], sboxes = [], doneS = new Set(), roadRings = (model.roads || []).flatMap(f => ((f.geometry && f.geometry.rings) || []).map(r => r.map(q => tf(q[0], q[1])))), maxRW = 60 * 1000 / D;
    const SN = [];   // the road names placed: { svg, box } – put on the plan at the end, once it is known whether they run into each other
    const streetText = (name, pos, size) => `<text data-layer="EX-ROAD-NAMES" transform="translate(${f2(pos[0])} ${f2(pos[1])}) rotate(${f2(pos[2])})" text-anchor="middle" dy="${f2(2.2 * TS)}" font-size="${f2(size)}" letter-spacing="0.5" fill="#000" stroke="#fff" stroke-width="${f2(1.6 * TS)}" stroke-linejoin="round" paint-order="stroke">${esc(name)}</text>`;
    for (const [name, pieces] of byName) {
      pieces.sort((a, b) => b.L - a.L); let gfb = null;
      for (const pc of pieces) {
        if (pc.L < 12) break;
        const size = Math.max(4.4, Math.min(6.8, pc.L * 0.85 / (name.length * 0.62))) * TS;
        const tw = name.length * size * 0.62; if (tw > pc.L) continue;
        // the middle of the road piece, or the nearest spot along it where the name is clear of the service labels, house numbers and other names
        const bw = tw + 0.5 * name.length, sbox = p => mkBox(p[0], p[1], p[2], -bw / 2 - 0.6, bw / 2 + 0.6, 2.2 * TS - 0.78 * size, 2.2 * TS + 0.25 * size);
        const hw = tw / 2 + 2, hh = 6 * Math.max(1, TS); let pos = null, fb = null;
        for (const fr of [0.5, 0.36, 0.64, 0.24, 0.76, 0.14, 0.86]) {
          const p = streetSpot(pc.piece, pc.L, tw, roadRings, maxRW, fr); if (!p) continue;
          const hit = r => p[0] + hw > r.x0 && p[0] - hw < r.x1 && p[1] + hh > r.y0 && p[1] - hh < r.y1;
          if (blocked.some(hit) || placedS.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 80)) continue;
          const b = sbox(p), n = obst.filter(q => boxHit(b, q, 0.6)).length + sv.lbl.filter(q => boxHit(b, q, 0.6)).length + sboxes.filter(q => boxHit(b, q, 0.6)).length;
          if (!n) { pos = p; break; }
          if (!fb || n < fb.n) fb = { p, n };
        }
        if (fb && (!gfb || fb.n < gfb.n)) gfb = { p: fb.p, n: fb.n, size, bw };
        if (!pos && fb && fb.n <= 1) pos = fb.p;   // no clear spot on this piece: take the least-crowded one if it only brushes a single label
        if (!pos) continue;
        placedS.push(pos); sboxes.push(sbox(pos)); doneS.add(name);
        SN.push({ svg: streetText(name, pos, size), box: sbox(pos) });
        break;
      }
      if (!doneS.has(name) && gfb) { placedS.push(gfb.p); sboxes.push(mkBox(gfb.p[0], gfb.p[1], gfb.p[2], -gfb.bw / 2, gfb.bw / 2, 2.2 * TS - 0.78 * gfb.size, 2.2 * TS + 0.25 * gfb.size)); doneS.add(name); SN.push({ svg: streetText(name, gfb.p, gfb.size), box: sboxes[sboxes.length - 1] }); }   // nowhere is clear: the least-crowded spot found
    }
    // streets whose centreline lies just outside the frame: label them at the frame edge, parallel to the road
    for (const [name, lines] of rawLines) {
      if (doneS.has(name)) continue;
      // find the part of the road within ~18 m of the frame
      const ex = 18 * 1000 / D, rectE = { x0: M.x - ex, y0: M.y - ex, x1: M.x + M.w + ex, y1: M.y + M.h + ex };
      let best = null;
      for (const ln of lines) for (let i = 1; i < ln.length; i++) {
        const c = clipSeg(ln[i - 1], ln[i], rectE); if (!c) continue;
        const L = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]);
        const mx = (c[0][0] + c[1][0]) / 2, my = (c[0][1] + c[1][1]) / 2;
        const d = Math.hypot(Math.max(M.x - mx, 0, mx - (M.x + M.w)), Math.max(M.y - my, 0, my - (M.y + M.h)));
        if (!best || d < best.d - 1e-6 || (Math.abs(d - best.d) < 1e-6 && L > best.L)) best = { d, L, a: ln[i - 1], b: ln[i], mx, my };
      }
      if (!best) continue;
      let ang = Math.atan2(best.b[1] - best.a[1], best.b[0] - best.a[0]) * 180 / Math.PI;
      if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      const size = 6 * TS, tw = name.length * size * 0.62, r = ang * Math.PI / 180;
      const hx = Math.abs(Math.cos(r)) * tw / 2 + Math.abs(Math.sin(r)) * 4, hy = Math.abs(Math.sin(r)) * tw / 2 + Math.abs(Math.cos(r)) * 4;
      let px = Math.min(Math.max(best.mx, M.x + 6 + hx), M.x + M.w - 6 - hx), py = Math.min(Math.max(best.my, M.y + 6 + hy), M.y + M.h - 6 - hy);
      // slide along the road's direction to keep clear of the north arrow / scale bar
      const pos = [px, py, ang];
      const hit = rc => pos[0] + hx > rc.x0 && pos[0] - hx < rc.x1 && pos[1] + hy > rc.y0 && pos[1] - hy < rc.y1;
      if (blocked.some(hit) || placedS.some(q => Math.hypot(q[0] - pos[0], q[1] - pos[1]) < 80)) continue;
      placedS.push(pos); doneS.add(name);
      SN.push({ svg: streetText(name, pos, size), box: mkBox(pos[0], pos[1], pos[2], -tw / 2, tw / 2, 2.2 * TS - 0.78 * size, 2.2 * TS + 0.25 * size) });
    }
    { let n = 0; const keep = []; for (const L of SN) { if (keep.some(K => boxHit(L.box, K.box, 0.4))) { n++; continue; } keep.push(L); }   // (names that would run into each other)
      if (!(SN.length >= 3 && n > 0.25 * SN.length)) for (const L of keep) R.push(L.svg); }   // zoomed out so far that many would: the road names are left off
  }

  // house numbers: one per lot; the subject lot always shows the number that was searched; with Lot on plan on, the lot on plan in smaller text under each (Shift + drag moves a lot's label)
  let subjPt = null; const wantNum = String((model.rec && model.rec.number) || '').toUpperCase(), LL = LL0;
  for (const v of LL) if (v.main && v.num) subjPt = [v.x, v.y, v.num];
  for (const v of LL) {
    if (numsOff && !v.subj) continue;
    const q = tf(v.x, v.y); if (q[0] < M.x + 6 || q[0] > M.x + M.w - 6 || q[1] < M.y + 6 || q[1] > M.y + M.h - 6) continue; const fs = LOTNUM_FS(v.subj), fl = LOTPLAN_FS(), ed = o.editing ? ` class="hnum" data-k="${esc(v.key)}"` : '';
    if (v.num) R.push(`<text data-layer="EX-HOUSE-NUMBERS"${ed} x="${f2(q[0])}" y="${f2(q[1])}" text-anchor="middle" dy="${f2(2 * TS)}" font-size="${f2(fs)}" font-weight="${v.subj ? 700 : 400}" fill="#000" stroke="#fff" stroke-width="${f2(1.6 * TS)}" stroke-linejoin="round" paint-order="stroke">${esc(v.num)}</text>`);
    if (v.lpt) R.push(`<text data-layer="EX-LOT-ON-PLAN"${ed} x="${f2(q[0])}" y="${f2(q[1] + (v.num ? 2 * TS + LOTPLAN_GAP() + 0.78 * fl : 0.35 * fl))}" text-anchor="middle" font-size="${f2(fl)}" fill="#000" stroke="#fff" stroke-width="${f2(1.1 * TS)}" stroke-linejoin="round" paint-order="stroke">${esc(v.lpt)}</text>`);
  }
  if (PG.mode === 'map') {   // SUBJECT SITE label at the middle of the lot
    const c = subjectCentroid(model.subject.rings), q = tf(c[0], c[1]), fs = 7 * TS, tw = helvW('SUBJECT SITE', fs, true) + 8 * TS, th = fs + 5 * TS;
    if (o.numbers !== false && subjPt) {   // keep the house number clear: the label moves up above it when they would overlap
      const n = tf(subjPt[0], subjPt[1]), nh = 7.2 * TS, nw = helvW(String(wantNum || subjPt[2]), nh, true);
      if (Math.abs(n[0] - q[0]) < tw / 2 + nw / 2 && Math.abs(n[1] - q[1]) < th / 2 + nh / 2) q[1] = n[1] - nh / 2 - th / 2 - 1.5 * TS;
    }
    R.push(`<g data-layer="EX-SUBJECT-LABEL"><rect x="${f2(q[0] - tw / 2)}" y="${f2(q[1] - th / 2)}" width="${f2(tw)}" height="${f2(th)}" fill="#fdf1a0" stroke="#3a3a3a" stroke-width="0.25"/><text x="${f2(q[0])}" y="${f2(q[1] + fs * 0.35)}" text-anchor="middle" font-size="${f2(fs)}" font-weight="700" fill="#000">SUBJECT SITE</text></g>`);
  }
  R.push(`</g></g>`);
  if (VPR) R.push(`<rect data-layer="EX-VIEWPORT" x="${f2(VPR.x)}" y="${f2(VPR.y)}" width="${f2(VPR.w)}" height="${f2(VPR.h)}" fill="none" stroke="#000" stroke-width="0.35"/>`);
  R.push(LG.svg); R.push(IB.svg);
  if (SF) R.push(SF.svg);
  let DB = null;
  if (COL) DB = colBoxes.drain || null; if (DB) R.push(DB.svg);
  else if (dc && o.drainBox !== false) { DB = putBox(drainBoxSvg(drainBoxGeom(dc)), BO.drain, LG.box.w > 0 ? [LG.box.x, LG.box.y + LG.box.h + 3] : [M.x + 4, M.y + 4]); R.push(DB.svg); }   // the catchment box sits under the legend
  let CB = null;   // the catchment summary table, once catchments have been drawn: under the catchment box
  if (COL) { CB = colBoxes.cat || null; if (CB) R.push(CB.svg); }
  else if (dc && o.drainBox !== false && dc.cats && dc.cats.length) {
    const cx = catBoxBuild(dc.cats, !!o.editing), def = DB ? [DB.box.x, DB.box.y + DB.box.h + 3] : LG.box.w > 0 ? [LG.box.x, LG.box.y + LG.box.h + 3] : [M.x + 4, M.y + 4];
    CB = putBox(cx, BO.cat, def); R.push(CB.svg); CB.hits = cx.hits ? bakeBox(cx.hits, CB.k, CB.box.x, CB.box.y) : '';
  }
  let EB = null;   // the earthworks summary (on the earthworks concept plan): under the other boxes
  if (COL) { EB = colBoxes.earth || null; if (EB) R.push(EB.svg); }
  else if (o.earthTab) { const ex = earthBoxBuild(o.earthTab), def = CB ? [CB.box.x, CB.box.y + CB.box.h + 3] : DB ? [DB.box.x, DB.box.y + DB.box.h + 3] : LG.box.w > 0 ? [LG.box.x, LG.box.y + LG.box.h + 3] : [M.x + 4, M.y + 4]; EB = putBox(ex, BO.earth, def); R.push(EB.svg); }
  if (o.editing && COL && PG.mode !== 'map') { const t = 3, hx = COL.side === 'right' ? [COL.x - t / 2, COL.y, t, COL.h] : COL.side === 'top' ? [COL.x, COL.y + COL.h - t / 2, COL.w, t] : COL.side === 'bottom' ? [COL.x, COL.y - t / 2, COL.w, t] : [COL.x + COL.w - t / 2, COL.y, t, COL.h]; R.push(`<rect class="colh" x="${f2(hx[0])}" y="${f2(hx[1])}" width="${f2(hx[2])}" height="${f2(hx[3])}" fill="#000" fill-opacity="0" pointer-events="all" style="cursor:${COL.band ? 'ns-resize' : 'ew-resize'}"><title>Drag to resize the legend and site details; right-click the column to move it</title></rect>`); }
  if (o.editing) { if (!COL) R.push(boxHandles('legend', LG.box.w > 0 ? LG : null), boxHandles('info', IB.box.w > 0 ? IB : null), boxHandles('drain', DB), boxHandles('cat', CB), boxHandles('earth', EB)); if (CB && CB.hits) R.push(`<g class="cbh">${CB.hits}</g>`); }   // the boxes in the information column stay where they are

  // ---- north arrow (top right of the map; turns with the plan) and the PBG title block (model space has neither: it is always true north, with no sheet)
  if (MS) { R.push(`</svg>`); return R.join('\n'); }
  {
    const NX = PG.north.x, NY = PG.north.y;
    R.push(`<g data-layer="EX-NORTH-ARROW" transform="translate(${NX} ${NY}) rotate(${f2(thetaDeg)}) scale(${f2(PG.north.r / 10.5)})"><circle cx="0" cy="0" r="10.5" fill="#fff" stroke="#000" stroke-width="0.14"/>`
      + `<text x="0" y="-5.6" text-anchor="middle" font-size="4.2" font-weight="700" fill="#000">N</text>`
      + `<path d="M0 -3.6L-3.4 7.4L0 4.8Z" fill="#000"/><path d="M0 -3.6L3.4 7.4L0 4.8Z" fill="#fff" stroke="#000" stroke-width="0.14" stroke-linejoin="miter"/></g>`);
  }
  if (PG.clean) R.push(`<rect data-layer="EX-SHEET-BORDER" x="${OB.x}" y="${OB.y}" width="${OB.w}" height="${OB.h}" fill="none" stroke="#000" stroke-width="0.75"/>`);
  else R.push(PG.customTB ? customTbSvg(model.titles, D, o.editing) : pbgSvgBlock(model.titles, D, o.editing));
  R.push(`</svg>`);
  return R.join('\n');
}

