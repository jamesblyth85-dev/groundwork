// ==============================================================================================================
// engine/00-start.js – The start of SP, the drawing engine: works out which tool this is (Groundwork or Sandpit) and opens the SP module.
// Everything in js/engine/ is inside SP and has no page (DOM) code, so it also runs in Node for tests. 31-generate-and-exports.js closes it.
// ==============================================================================================================
'use strict';
/* Groundwork – site plan generator (core + UI glue). No external dependencies. */
// one source, two tools: Groundwork (the site as it is) and Sandpit (the concept design); the build sets window.__GW_APP
const APPN = typeof window !== 'undefined' && window.__GW_APP === 'sandpit' ? 'Sandpit' : 'Groundwork', APP_EXT = APPN === 'Sandpit' ? '.spt' : '.gwk';
const SP = (() => {
// Delaunator 5.1.0 (https://github.com/mapbox/delaunator), ISC License, Copyright (c) Mapbox – fast Delaunay triangulation (used for the design surfaces)
@@INCLUDE vendor/delaunator.js@@

