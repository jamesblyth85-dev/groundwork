// ==============================================================================================================
// engine/31-generate-and-exports.js – generate: the whole job for an address (site, contours, services, overlays) into a model. Then the end of SP: the list of what SP makes public.
// ==============================================================================================================
/* ------------------------------------------------------------ orchestration */
async function generate(rec, opts, log) {
  log = log || (() => {}); if (opts && opts.planType === 'model' && opts.msPaper) PG.setModel(opts.msPaper); PG.setMode(opts && opts.planType, opts && opts.frame, opts && opts.sideTable, opts && opts.repBox);
  const R = opts && opts.reuse;
  if (R && R.subject && R.rec === rec) {   // the same site again round another part of it (model space moved): only what depends on the area is fetched
    const plan = makePlan(ringPts(R.subject.rings), opts, null), tf = makeTransform(plan), bb = groundBBox(plan), ob = R.imgBBox;
    if (ob && R.lots && bb[0] >= ob[0] && bb[1] >= ob[1] && bb[2] <= ob[2] && bb[3] <= ob[3]) {   // zoomed in, inside what was fetched: the lots and roads are already here (the contours again if the scale changed their spacing)
      const cont = R.plan && R.plan.D === plan.D ? R.cont : await getContours(bb, R.subject.wkid, plan.D, opts.contours || 'auto', log);
      return { rec, subject: R.subject, plan, tf, lots: R.lots, roads: R.roads, addrs: R.addrs, cont, streets: R.streets, easements: R.easements || [], buildings: R.buildings || [], imgBBox: bb, epochs: R.epochs || [], within: true };
    }
    log('Fetching the lots, contours and roads round the view…');
    const v = await gatherVectors(R.subject, plan, opts, log);
    return { rec, subject: R.subject, plan, tf, lots: v.lots, roads: v.roads, addrs: v.addrs, cont: v.cont, streets: v.streets, easements: v.easements || [], buildings: R.buildings || [], imgBBox: v.bbox, epochs: R.epochs || [] };
  }
  log('Finding the lot boundary…');
  const subj = await getSubject(rec);
  subj.nums = {}; if (rec.lotplan && rec.number) subj.nums[rec.lotplan] = rec.number;   // the number searched for each lot of the site
  for (const e of (opts && opts.extra) || []) {   // further lots that make up the same site
    log('Finding the lot boundary for ' + (e.address || e.lotplan) + '…');
    const s2 = await getSubject(e);
    if (s2.wkid !== subj.wkid || [...s2.ids].every(i => subj.ids.has(i))) continue;
    if (e.lotplan && e.number) subj.nums[e.lotplan] = e.number;
    for (const r of s2.rings) subj.rings.push(r);
    for (const i of s2.ids) subj.ids.add(i);
    subj.lotplan = [subj.lotplan, s2.lotplan].filter(Boolean).join(', '); subj.area = (+subj.area || 0) + (+s2.area || 0);
  }
  subj.outline = subjectOutline(subj.rings);
  const pts = ringPts(subj.rings);
  const rv = (opts.rotation === '' || opts.rotation == null) && opts.orient !== 'north' ? await roadVector(subj) : null;
  const plan = makePlan(pts, opts, rv);
  const tf = makeTransform(plan);
  log('Fetching neighbouring lots, contours and house numbers…');
  const v = await gatherVectors(subj, plan, opts, log);
  const buildings = opts.buildings === false ? [] : await getBuildings(subj);
  let epochs = [];
  if (opts.aerial !== false) { try { epochs = await getEpochs(subj); } catch (e) { log('Could not list aerial imagery dates: ' + e.message); } }   // with the aerial layer off, nothing is asked of the imagery service
  return { rec, subject: subj, plan, tf, lots: v.lots, roads: v.roads, addrs: v.addrs, cont: v.cont, streets: v.streets, easements: v.easements || [], buildings, imgBBox: v.bbox, epochs };
}

const sheetToGround = (model, o, X, Y) => { const p = model.plan, c = Math.cos(p.theta), s = Math.sin(p.theta), k = 1000 / p.D, pn = o.pan || [0, 0], P = pcOf(p), u = (X - P[0] - pn[0]) / k, v = (P[1] + pn[1] - Y) / k; return [p.cx + c * u - s * v, p.cy + s * u + c * v]; };
return { ovSnapTrace, ovFitTrace, ovSnapLine, ovTraceSegs, overlaySvg, catchWorkerSrc: () => [catchRoute, rimOf, catchFlow, catchTo].map(String).join('\n'), mgaToMerc, baseTile, ddItems, councilFor, wrapWords, svcAt, msPpm, ringsContain, setCustomSources, readArcRest, guessSvcCat, guessSvcSym, setFloodHook, setDaHook, isSpShape, spKindName, catchRoute, bsFollow, hatchPath, inPoly, ringLen, ringProj, ringAt, batSplits, batSlopeFn, flZ, flClosed, is3dLine, z3Of, surfPrep, surfCore, surfFuse, surfPaste, surfFacesDxf, offsetPts, drnLsScale, buildingsIn, landxmlPipes, drn3D, satBody, satEnc, pipeSect, drnLsPack, pipeFull, pipeFric, drnLsSheetSvg, lotInterior, propLots, PLB_COL, CATE, isExCat, catKind, CAT_KIND, padGeom, POVL_PAL, povlCol, povlAreas, designToGround, pathCross, earclip, padZ, padLevelAt, padSurface, gridOver, wallHeightAt, pathAt, wallLabelsDefault, distToPath, secPath, pathLen, dwgNo, SEC_PER_SHEET, POVL_T, POVL_SRC, getPlanOverlay, povlOnSite, povlLabel, ovNorth, svcView, svcNear, SVC_LINE_T, SVC_PT_T, DRAWN_BY, sectionSheetSvg, QUDM_C10, C10_ZERO_NAME, c10Zero, c10Of, gradeLim, coverOf, COVER_LOC, PIPE_RIGID, QUDM_V, PIT_DEPTH_SIZES, pitSizeFor, kuAuto, pipeLine, critDepth, grateCap, hglNet, gridStats, surfLevel, contGrid, lineBoundaries, sectionProfile, cutFill, cutFillSvg, designContSvg, sectionsSvg, levelAtRaw, drainsXml, PIPE_KS, PIPE_N, PIPE_MAT_NAME, manFull, c10Perv, fyOf, aepLabel, ifdParse, ifdI, arrIfdUrl, arrIfdFetch, arrIfdTables, arrIfdTable, arrIfdNote, arrIfdAt, cwFull, partFull, ratNet, ratPick, xlsxFiles, catchToMany, PIT_TYPES, PIPE_DIA, PIPE_MAT, pitType, longSectionSvg, tmFwd, tmInv, gda94to20, crsConv, crsOfEpsg, crsName, crsSame, gridReproject, gridToGround, tinBBox, detRefSty, calloutPreview, srcLog: () => [...SRC_LOG.values()], srcReset: () => SRC_LOG.clear(), logSrc, describeSrc, helvW, gridAt, gridCrop, gridContours, mergeSurfaces, applySurfaces, surfAsciiGrid, surfXYZ, surfGeoTiff, surfTinDxf, isExtCat, catSty, pointCatchment, catchFlow, catchTo, catchPath, qptAep, qptQ, slicePoly, commonEdge, getContours, pgVp: v => { if (v !== undefined) PG.vp = v; return PG.vp ? PG.vp.slice() : null; }, imageDoc, rasterLines, NOTE_KEYS, NOTE_SZ, ovList, ovClassifyPdf, ovRegister, ovRotGuess, planWindow, DETAIL_SCALES, detailFromRect, detailCorners, detailModel, detailOpts, NOTE_BG, userNoteSize, roadEdgeDetect, kerbLines, ovFindContours, ovContInfo, ovSiteCont, pavDetect, parseDxf, ovFinish, ovFit, ovVisible, ovSolve, ovFrom2, ovToGround, ovToLocal, ovLocalBox, ovCropRing, hoseLays, bldgAdjusted, structList, lotOnPlan, markupGeom, lineOp, aciTrue, colName, MARK_ACI, setFlowDensity: v => { PG.flowDens = +v > 0 ? +v : 1; }, setFlowGrades: on => { PG.flowGrades = !!on; }, setNorthScale: k => { PG.nScale = +k > 0 ? +k : 1; }, setColumn: (side, w) => { const sd = ['left', 'right', 'top', 'bottom'].includes(side) ? side : 'left', ww = Math.min(300, Math.max(40, +w || 136)); if (sd !== PG.colSide || ww !== PG.COL_W) PG.bandMin = 0; PG.colSide = sd; PG.COL_W = ww; }, LEN_U, AREA_U, UNITS, setUnits, fmtLen, rotCentre, rotateShape, normDeg, MARK_COL, HEAD_T, effPts, hasFil, dimParts, filletPts, circlePts, arcPts, tbFromDxf, setTitleBlock, tbText, detailFromRectPart, detailPan, detailStep, detailZoom, detailVpRect, dimLabel, rectDrag, arcThrough, isClosedT, headV, arrowLen, bldgFit, applyBldgFit, sheetToGround, connPoints, connGeom, hoseCompute, getHoseData, getZoneInfo, levelCorners, markupLabel, generateLocality, locPlan, LOC_SOURCES, shapeArea, hasContours, levelAt, fallAt, svgToPdf, SVC, PG, SCALES, parseAddress, findAddresses, suggestAddresses, bldgTransform, buildDXF, getServices, UG, UG_ORDER, planAddressLine, planAddressLineMulti, getSubject, makePlan, makeTransform, groundBBox, getEpochs, defaultEpoch, generate, buildSVG, setFetch, mgaWkid, ringPts, autoTheta };
})();

if (typeof module !== 'undefined') module.exports = SP;
