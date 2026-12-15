// ==============================================================================================================
// engine/01-config.js – Settings that do not change: the web service addresses (SVC), the sheet sizes and scales (PG), plan defaults and the text-size helpers.
// ==============================================================================================================
/* ------------------------------------------------------------------ config */
const SVC = {
  cad: 'https://spatial-gis.information.qld.gov.au/arcgis/rest/services/PlanningCadastre/QSCF_LandParcelPropertyFramework/MapServer',
  cont: 'https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Elevation/Contours/MapServer',
  roads: 'https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Transportation/RoadsAndTracks/MapServer/10',
  bld: 'https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Structure/BuildingsAndSettlements/MapServer/11',
  img: 'https://spatial-img.information.qld.gov.au/arcgis/rest/services/TimeSeries/AerialOrtho_AllUsers/ImageServer'
};
const LYR = { address: 0, lot: 120, road: 145, easement: 130 };
const CONTOUR_LAYER = { 1: 30, 5: 20, 10: 10 };

// A1 landscape layout in mm, built around the Pitch Black Group title block (frame 10 mm inside the sheet, 40 mm strip along the bottom).
const PG = {
  W: 841, H: 594,
  outer: { x: 10, y: 10, w: 820, h: 574 },
  map: { x: 10, y: 10, w: 820, h: 534.04 },           // picture window: everything inside the frame above the title strip
  logo: null
};
PG.gap = 3;                                          // mm between the frame and the map content (everything is trimmed at this gap)
PG.pan = 150;                                        // mm of extra data fetched around the window so the layout can be panned that far
PG.compass = { x: 0, y: 9999, r: 0, m: 0 };          // no compass notch in this layout (the window is a plain rectangle)
// two layouts: 'sketch' (PBG title block along the bottom) and 'clean' (no title block; the map fills the same outer frame, 10 mm in from the sheet edge)
PG.modes = {
  sketch: { outer: { x: 10, y: 10, w: 820, h: 574 }, map: { x: 10, y: 10, w: 820, h: 534.04 } },
  clean: { outer: { x: 10, y: 10, w: 820, h: 574 }, map: { x: 10, y: 10, w: 820, h: 574 } },   // the simple frame and no title block: the same outer frame as the PBG title block sheet, with the plan all the way down inside it
  map: { outer: { x: 5, y: 5, w: 831, h: 584 }, map: { x: 5, y: 5, w: 831, h: 584 } },   // services map: like the clean map, with the subject site highlighted in red
  locality: { outer: { x: 5, y: 5, w: 831, h: 584 }, map: { x: 5, y: 5, w: 831, h: 584 } }   // locality plan: street map all over the frame
};
PG.SIDE_W = 112;
PG.COL_W = 136; PG.colSide = 'left';    // layout plans: the column down the left of the sheet that holds the legend, site details and drainage boxes (the plan is cropped there); its boxes are COL_W - 6 wide
PG.BAND_H = 18;    // height of the site information band along the bottom of the simple frame   // width of the side table on the due diligence plan
// m: sketch (PBG title block) | clean (full frame) | map | locality. frame: 'pbg' | 'simple' | 'none' - the furniture drawn on a layout plan. The geometry of a layout plan (centre, fitted scale, data extent)
// does not depend on the frame, so switching frames only redraws the picture: the plan always covers the whole sheet area and the frame just masks / adds around it.
// model space: no sheet at all – the plan fills a 'paper' the size of the screen at true size (PG.msPaper, mm), true north up, with the data drawn out past
// it by a wide margin (PG.msPad) so it can be moved around a long way before more is fetched. Nothing on it but the plan: no frame, title block, legend, side column or north arrow.
PG.msPaper = { w: 400, h: 250 }; PG.msPad = 190;
// The data fetched round the model space screen, each side (mm at its scale): as much as keeps the aerial for it to about 44 tiles of 512 px (at the resolution model space
// asks for), up to a screen and a quarter every way – so a site opens quickly and can still be moved about a fair way before more is fetched.
const MS_TILES = 18, msPpm = (D, res) => Math.min(4, Math.max(3, 1.5 * (D || 500) / (10 * (res || 10))));   // aerial pixels a mm in model space (the screen shows ~4)
const msPadOf = (P, D) => {
  const w = +P.w || 0, h = +P.h || 0, A = MS_TILES * 512 * 512 / Math.pow(msPpm(D), 2), p = (-2 * (w + h) + Math.sqrt(4 * (w + h) * (w + h) - 16 * (w * h - A))) / 8;   // (w + 2p)(h + 2p) = A
  return Math.round(Math.max(120, Math.min(1.25 * Math.max(w, h), p || 0)));
};
PG.setModel = function (paper, pad) { if (paper && +paper.w > 40 && +paper.h > 40) { PG.msPaper = { w: Math.round(+paper.w * 10) / 10, h: Math.round(+paper.h * 10) / 10 }; PG.msPad = +pad > 0 ? +pad : msPadOf(PG.msPaper); } };
PG.setMode = function (m, frame, side, rep) {   // rep: a map of its own size (the site report's A4 pages): { x, y, w, h } in mm, for the map and locality modes
  if (m === 'model') {
    const P = PG.msPaper, g = PG.msPad; PG.mode = 'model'; PG.clean = true; PG.frame = null; PG.side = false; PG.col = null;
    PG.outer = { x: 0, y: 0, w: P.w, h: P.h }; PG.map = { x: -g, y: -g, w: P.w + 2 * g, h: P.h + 2 * g }; PG.fit = { x: 0, y: 0, w: P.w, h: P.h }; PG.canvas = PG.fit;
    PG.cx = P.w / 2; PG.cy = P.h / 2; PG.north = { r: 0, k: 1, x: -1e5, y: -1e5 }; return;
  }
  m = PG.modes[m] ? m : 'sketch'; PG.mode = m; PG.clean = m !== 'sketch';
  const lay = m === 'sketch' || m === 'clean';
  PG.frame = lay ? (m === 'sketch' ? 'pbg' : frame === 'simple' ? 'simple' : 'none') : null; PG.side = lay && !!side;
  PG.outer = PG.modes[m].outer; PG.map = PG.modes[m].map; const repOn = !!(rep && +rep.w > 20 && +rep.h > 20 && (m === 'map' || m === 'locality')); if (repOn) { PG.outer = { x: +rep.x || 0, y: +rep.y || 0, w: +rep.w, h: +rep.h }; PG.map = Object.assign({}, PG.outer); } const CT = PG.customTB && m === 'sketch' ? PG.customTB : null; if (CT) { PG.outer = CT.outer; PG.map = CT.map; }
  if (PG.frame === 'simple') PG.map = { x: PG.map.x, y: PG.map.y, w: PG.map.w, h: PG.map.h - PG.BAND_H };   // the band along the bottom of the simple frame takes the foot of the window
  // the information column (legend, site details, drainage boxes): down the left (default) or right of the plan, or a band along its top or bottom; the plan is cropped there
  const cs = PG.colSide || 'left', W0 = PG.COL_W, cut = (B, t) => cs === 'right' ? { col: { x: B.x + B.w - t, y: B.y, w: t, h: B.h }, map: { x: B.x, y: B.y, w: B.w - t, h: B.h } }
    : cs === 'top' ? { col: { x: B.x, y: B.y, w: B.w, h: t }, map: { x: B.x, y: B.y + t, w: B.w, h: B.h - t } }
    : cs === 'bottom' ? { col: { x: B.x, y: B.y + B.h - t, w: B.w, h: t }, map: { x: B.x, y: B.y, w: B.w, h: B.h - t } }
    : { col: { x: B.x, y: B.y, w: t, h: B.h }, map: { x: B.x + t, y: B.y, w: B.w - t, h: B.h } };
  const band = cs === 'top' || cs === 'bottom', T0 = band ? Math.min(Math.max(W0, PG.bandMin || 0), PG.map.h * 0.6) : Math.min(W0, PG.map.w * 0.45);   // (a band grows past the chosen height when that is too small for what it holds)
  if (lay) { const c = cut(PG.map, T0); PG.col = Object.assign(c.col, { side: cs, band }); PG.map = c.map; } else PG.col = null;
  const S = CT ? CT.map : PG.modes.sketch.map;
  PG.fit = lay ? cut(S, T0).map : PG.map;   // (the due diligence plan's site details are in the information column too)   // the window the lot is fitted to and centred in
  PG.canvas = lay ? { x: 5, y: 5, w: 831, h: 584 } : PG.map;                                                  // the area of ground that is fetched
  PG.cx = PG.fit.x + PG.fit.w / 2; PG.cy = PG.fit.y + PG.fit.h / 2;
  const nk = PG.nScale > 0 ? PG.nScale : 1, nr = 18.9 * nk * (repOn ? 0.3 : 1);   // (a site report map: a small north arrow)   // the north arrow's size (Settings)
  PG.north = { r: nr, k: nk, x: PG.map.x + PG.map.w - 8 - nr - (PG.side && !lay ? PG.SIDE_W + 4 : 0), y: PG.map.y + 8 + nr };   // north arrow: circle 8 mm in from the top and right edges of the map
};
PG.setMode('sketch');
// text size on the plan (labels, legend, info strip): 1 = normal; the +/- buttons change it
let TS = 1, DES = 1;   // TS: the text size; DES: the design labels' size on top of it (larger in model space, where text is drawn at half size, so the levels and grades read on the screen)
const setTS = o => { const v = +(o && o.textScale); TS = v > 0 ? Math.min(3.4, Math.max(o && o.repBox ? 0.2 : 0.4, v)) : 1; DES = o && o.planType === 'model' ? 1.6 : 1; };   // (the site report's A4 maps can go smaller)

// outline of the picture window: a rectangle with a square notch taken out of the bottom-left corner for the compass
function windowPath(win) {
  const m = win || PG.map, c = PG.compass, x0 = m.x, y0 = m.y, x1 = m.x + m.w, yb = m.y + m.h;
  const nx = c.x + c.r + c.m, ny = c.y - c.r - c.m, f = v => +v.toFixed(3);
  return ny >= yb ? `M${f(x0)} ${f(y0)}H${f(x1)}V${f(yb)}H${f(x0)}Z` : `M${f(x0)} ${f(y0)}H${f(x1)}V${f(yb)}H${f(nx)}V${f(ny)}H${f(x0)}Z`;
}

const SCALES = [20, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000, 15000, 20000];
const FILL = 0.85; // subject lot may fill this fraction of the map frame

const TYPES = { ST:'Street', STREET:'Street', RD:'Road', ROAD:'Road', AVE:'Avenue', AV:'Avenue', AVENUE:'Avenue',
  TCE:'Terrace', TERRACE:'Terrace', DR:'Drive', DRV:'Drive', DRIVE:'Drive', CT:'Court', COURT:'Court', PL:'Place', PLACE:'Place',
  CRES:'Crescent', CR:'Crescent', CRESCENT:'Crescent', HWY:'Highway', HIGHWAY:'Highway', LN:'Lane', LANE:'Lane',
  BLVD:'Boulevard', BVD:'Boulevard', BOULEVARD:'Boulevard', PDE:'Parade', PARADE:'Parade', CL:'Close', CLOSE:'Close', WAY:'Way',
  CCT:'Circuit', CIRCUIT:'Circuit', ESP:'Esplanade', ESPLANADE:'Esplanade', GR:'Grove', GROVE:'Grove', PKWY:'Parkway',
  PARKWAY:'Parkway', RISE:'Rise', TRL:'Trail', TRAIL:'Trail', SQ:'Square', SQUARE:'Square', ALY:'Alley', ALLEY:'Alley',
  GLADE:'Glade', LOOP:'Loop', VW:'View', VIEW:'View', WALK:'Walk', MEWS:'Mews', RDGE:'Ridge', RIDGE:'Ridge', PWY:'Pathway', ROW:'Row' };
const ABBR = { Street:'ST', Road:'RD', Avenue:'AVE', Terrace:'TCE', Drive:'DR', Court:'CT', Place:'PL', Crescent:'CRES',
  Highway:'HWY', Lane:'LN', Boulevard:'BLVD', Parade:'PDE', Close:'CL', Circuit:'CCT', Esplanade:'ESP', Grove:'GR', Parkway:'PKWY', Square:'SQ', Trail:'TRL' };

