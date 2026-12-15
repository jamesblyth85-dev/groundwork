/* dwgkit.js - DXF <-> DWG conversion in the browser or Node, with no server and no CAD software.
 *
 * The work is done by cadwasm.wasm: the acadrust library (MPL-2.0, https://github.com/hakanaktt/acadrust)
 * compiled to WebAssembly behind a five-function C interface (source in ../engine). This file is only
 * the loader and the byte shuffling around it.
 *
 *   const kit = await DwgKit.load(wasmSource);            // once
 *   const dwg = kit.dxfToDwg(dxfText, 'AC1032');           // Uint8Array, ready to save as .dwg
 *   const dxf = kit.dwgToDxf(dwgBytes);                    // Uint8Array of DXF text
 *   kit.lastLog                                            // { source, version, entities, dropped, ... }
 *   const list = kit.surfaces(dwgBytes).surfaces;          // Civil 3D TIN / grid surfaces in a DWG
 *   const mesh = kit.surfaceMesh(list[0].index);           // { vertices: Float64Array, triangles: Uint32Array }
 *   DwgKit.meshToDxf(mesh, { layer }) / meshToLandXml(mesh, { name }) / meshToObj(mesh)
 *
 * wasmSource may be: a Uint8Array / ArrayBuffer of the .wasm (or of the gzipped .wasm), a base64
 * string of either, a URL string to fetch, or a Response. Gzip is detected and inflated with
 * DecompressionStream (every current browser, Node 18+).
 *
 * Versions that can be written: AC1015 (2000), AC1018 (2004), AC1024 (2010), AC1027 (2013),
 * AC1032 (2018, the default). See the skill's SKILL.md for which to pick and why.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DwgKit = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 2018 format: what AutoCAD 2018-2027 saves, and the version checked most thoroughly in AutoCAD
  // (sheets with viewports, ACIS solids, MTEXT, dimensions, hatches). See SKILL.md ("Which version").
  const DEFAULT_DWG_VERSION = 'AC1032';
  const VERSIONS = { AC1014: 1014, AC1015: 1015, AC1018: 1018, AC1021: 1021, AC1024: 1024, AC1027: 1027, AC1032: 1032,
    R14: 1014, R2000: 1015, R2004: 1018, R2007: 1021, R2010: 1024, R2013: 1027, R2018: 1032 };

  function b64ToBytes(s) {
    if (typeof Buffer !== 'undefined' && typeof atob === 'undefined') return new Uint8Array(Buffer.from(s, 'base64'));
    const bin = atob(s), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function gunzip(bytes) {
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function toWasmBytes(src) {
    let bytes;
    if (typeof Response !== 'undefined' && src instanceof Response) bytes = new Uint8Array(await src.arrayBuffer());
    else if (src instanceof ArrayBuffer) bytes = new Uint8Array(src);
    else if (ArrayBuffer.isView(src)) bytes = new Uint8Array(src.buffer, src.byteOffset, src.byteLength);
    else if (typeof src === 'string') {
      // a URL or path if it looks like one, otherwise base64
      if (/^(https?:|file:|blob:|data:|\.{0,2}\/)/.test(src) || (/\.(wasm|gz)(\?.*)?$/.test(src) && src.length < 2048)) {
        const r = await fetch(src);
        if (!r.ok) throw new Error('DwgKit: could not fetch the converter (' + r.status + ' for ' + src + ')');
        bytes = new Uint8Array(await r.arrayBuffer());
      } else bytes = b64ToBytes(src);
    } else throw new Error('DwgKit.load: pass the .wasm as bytes, base64, a URL or a Response');
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = await gunzip(bytes);
    if (!(bytes[0] === 0x00 && bytes[1] === 0x61 && bytes[2] === 0x73 && bytes[3] === 0x6d)) throw new Error('DwgKit: that is not a WebAssembly module');
    return bytes;
  }

  function parseLog(text) {
    const log = { raw: text, dropped: [], tidied: '' };
    for (const line of text.split('\n')) {
      if (!line) continue;
      // whole-line notes first (their text contains spaces and commas)
      const whole = /^(dropped|tidied|test|template)=(.*)$/.exec(line);
      for (const m of (whole ? [whole] : line.matchAll(/(\w+)=((?:(?! \w+=).)*)/g))) {
        const k = m[1], v = m[2].trim();
        if (k === 'dropped') log.dropped = v.split(', ').filter(Boolean);
        else if (k === 'tidied') log.tidied = v;
        else if (k === 'test') log.test = v;
        else if (k === 'template') log.template = v;
        else if (k === 'entities' || k === 'bytes') log[k] = Number(v);
        else if (k === 'version') log[log.target ? 'targetVersion' : 'sourceVersion'] = v;
        else log[k] = v;
      }
    }
    return log;
  }

  class Kit {
    constructor(instance) { this.x = instance.exports; this.lastLog = null; }

    /** input: Uint8Array | ArrayBuffer | string (DXF text). opts: { to: 'dwg' | 'dxf', version: 'AC1032' | ... | null } */
    convert(input, opts) {
      const o = opts || {}, toDwg = (o.to || 'dwg') === 'dwg';
      let ver = 0;
      if (o.version) { ver = VERSIONS[String(o.version).toUpperCase()]; if (!ver) throw new Error('DwgKit: unknown version ' + o.version); }
      let bytes;
      if (typeof input === 'string') bytes = new TextEncoder().encode(input);
      else if (input instanceof ArrayBuffer) bytes = new Uint8Array(input);
      else if (ArrayBuffer.isView(input)) bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
      else throw new Error('DwgKit.convert: input must be bytes or DXF text');
      const x = this.x, ptr = x.cad_alloc(bytes.length);
      let status;
      try {
        new Uint8Array(x.memory.buffer, ptr, bytes.length).set(bytes);
        status = x.cad_convert(ptr, bytes.length, toDwg ? 1 : 0, ver);
      } catch (e) {
        // a trap inside the module (it cannot be reused safely afterwards)
        this.dead = true;
        throw new Error('DwgKit: the converter stopped on this drawing (' + (e && e.message || e) + ')');
      } finally {
        if (!this.dead) x.cad_free(ptr, bytes.length);
      }
      const out = new Uint8Array(x.memory.buffer, x.cad_out_ptr(), x.cad_out_len()).slice();   // copy out of wasm memory
      const logText = new TextDecoder().decode(new Uint8Array(x.memory.buffer, x.cad_log_ptr(), x.cad_log_len()));
      this.lastLog = parseLog(logText);
      if (status !== 0) throw new Error('DwgKit: ' + new TextDecoder().decode(out));
      return out;
    }
    /** A DWG template (DWT) to build drawings on: read once and kept (bytes, or a base64 string of them, gzipped or not). */
    async setTemplate(src) {
      let b = typeof src === 'string' ? b64ToBytes(src.trim()) : src instanceof ArrayBuffer ? new Uint8Array(src) : src;
      if (b[0] === 0x1f && b[1] === 0x8b) b = await gunzip(b);
      if (!this.x.cad_set_template) throw new Error('DwgKit: this engine has no template support');
      const [ptr, len] = this._send(b); let st;
      try { st = this.x.cad_set_template(ptr, len); } catch (e) { this.dead = true; throw new Error('DwgKit: the template could not be read (' + (e && e.message || e) + ')'); } finally { if (!this.dead) this.x.cad_free(ptr, len); }
      const msg = new TextDecoder().decode(this._out()); if (st !== 0) throw new Error('DwgKit: ' + msg); this.template = msg; return msg;
    }
    /** The DXF (text or bytes) put into the template given to setTemplate: the template's drawing objects removed, its
     *  layers, styles, blocks, page setup and plot style kept, the paper-space layout named layoutName. Returns the DWG bytes. */
    dxfIntoTemplate(dxf, layoutName) {
      const x = this.x, d = typeof dxf === 'string' ? new TextEncoder().encode(dxf) : dxf, nm = new TextEncoder().encode(layoutName || '');
      const [p1, l1] = this._send(d), p2 = x.cad_alloc(nm.length); new Uint8Array(x.memory.buffer, p2, nm.length).set(nm); let st;
      try { st = x.cad_merge(p1, l1, p2, nm.length); } catch (e) { this.dead = true; throw new Error('DwgKit: the template merge stopped on this drawing (' + (e && e.message || e) + ')'); }
      finally { if (!this.dead) { x.cad_free(p1, l1); x.cad_free(p2, nm.length); } }
      const out = this._out(); this.lastLog = parseLog(new TextDecoder().decode(new Uint8Array(x.memory.buffer, x.cad_log_ptr(), x.cad_log_len())));
      if (st !== 0) throw new Error('DwgKit: ' + new TextDecoder().decode(out)); return out;
    }
    /** Test switches, 0 in normal use: 1 = no tidy-up, 2 = leave out MTEXT, 4 = leave out raster images. */
    setFlags(bits) { if (this.x.cad_set_flags) this.x.cad_set_flags(bits >>> 0); }
    dxfToDwg(dxf, version) { return this.convert(dxf, { to: 'dwg', version: version || DEFAULT_DWG_VERSION }); }
    dwgToDxf(dwg, version) { return this.convert(dwg, { to: 'dxf', version: version || null }); }
    dwgToDwg(dwg, version) { return this.convert(dwg, { to: 'dwg', version: version || null }); }

    _send(input) {
      let bytes;
      if (input instanceof ArrayBuffer) bytes = new Uint8Array(input);
      else if (ArrayBuffer.isView(input)) bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
      else throw new Error('DwgKit: pass the DWG as bytes');
      const ptr = this.x.cad_alloc(bytes.length);
      new Uint8Array(this.x.memory.buffer, ptr, bytes.length).set(bytes);
      return [ptr, bytes.length];
    }
    _out() { return new Uint8Array(this.x.memory.buffer, this.x.cad_out_ptr(), this.x.cad_out_len()).slice(); }

    /** Civil 3D surfaces (TIN and grid) in a DWG. Returns { version, entities, faces3d, surfaces: [{ index, name, kind,
     *  layer, handle, vertices, triangles, storedVertices, storedTriangles, min, max, area2d, area3d }], notDecoded }.
     *  The meshes stay loaded for surfaceMesh(index) until surfaces() is called again. */
    surfaces(dwg) {
      const x = this.x, [ptr, len] = this._send(dwg);
      let status;
      try { status = x.cad_surfaces(ptr, len); }
      catch (e) { this.dead = true; throw new Error('DwgKit: the reader stopped on this drawing (' + (e && e.message || e) + ')'); }
      finally { if (!this.dead) x.cad_free(ptr, len); }
      const text = new TextDecoder().decode(this._out());
      if (status !== 0) throw new Error('DwgKit: ' + text);
      return JSON.parse(text);
    }

    /** The drawn triangles of one surface from the last surfaces() call:
     *  { vertices: Float64Array [x0,y0,z0, x1,...], triangles: Uint32Array [a0,b0,c0, a1,...] }. */
    surfaceMesh(index) {
      if (this.x.cad_surface_mesh(index) !== 0) throw new Error('DwgKit: ' + new TextDecoder().decode(this._out()));
      const b = this._out(), dv = new DataView(b.buffer), nv = dv.getUint32(0, true), nt = dv.getUint32(4, true);
      return { vertices: new Float64Array(b.buffer, 8, nv * 3), triangles: new Uint32Array(b.buffer, 8 + nv * 24, nt * 3) };
    }
  }

  // ── Mesh exporters (plain text; no engine needed) ──────────────────────────────────────────
  // shortest text that reads back as exactly the same double (no exponent form, which some DXF readers refuse)
  const num = v => { const s = String(v); return s.indexOf('e') >= 0 ? v.toFixed(15).replace(/0+$/, '').replace(/\.$/, '.0') : s; };
  const xmlEsc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  /** A DXF of 3DFACEs, one per triangle, on `layer`. Feed it to dxfToDwg for a DWG. */
  function meshToDxf(mesh, opts) {
    const o = opts || {}, layer = String(o.layer || 'SURFACE').replace(/[<>\/\\":;?*|=`,]/g, '_'), V = mesh.vertices, T = mesh.triangles, out = [];
    let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < V.length; i += 3) for (let k = 0; k < 3; k++) { if (V[i + k] < mn[k]) mn[k] = V[i + k]; if (V[i + k] > mx[k]) mx[k] = V[i + k]; }
    if (!V.length) { mn = [0, 0, 0]; mx = [0, 0, 0]; }
    out.push('0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1015', '9', '$INSUNITS', '70', String(o.insunits == null ? 6 : o.insunits), '9', '$MEASUREMENT', '70', '1',
      '9', '$EXTMIN', '10', num(mn[0]), '20', num(mn[1]), '30', num(mn[2]), '9', '$EXTMAX', '10', num(mx[0]), '20', num(mx[1]), '30', num(mx[2]), '0', 'ENDSEC',
      '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', '2',
      '0', 'LAYER', '2', '0', '70', '0', '62', '7', '6', 'CONTINUOUS',
      '0', 'LAYER', '2', layer, '70', '0', '62', String(o.color || 8), '6', 'CONTINUOUS', '0', 'ENDTAB', '0', 'ENDSEC',
      '0', 'SECTION', '2', 'ENTITIES');
    for (let i = 0; i < T.length; i += 3) {
      const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
      out.push('0', '3DFACE', '8', layer,
        '10', num(V[a]), '20', num(V[a + 1]), '30', num(V[a + 2]), '11', num(V[b]), '21', num(V[b + 1]), '31', num(V[b + 2]),
        '12', num(V[c]), '22', num(V[c + 1]), '32', num(V[c + 2]), '13', num(V[c]), '23', num(V[c + 1]), '33', num(V[c + 2]));
    }
    out.push('0', 'ENDSEC', '0', 'EOF', '');
    return out.join('\n');
  }

  /** LandXML 1.2 TIN surface (points as northing easting elevation, as LandXML wants them). */
  function meshToLandXml(mesh, opts) {
    const o = opts || {}, name = o.name || 'Surface', V = mesh.vertices, T = mesh.triangles, p = [];
    p.push('<?xml version="1.0" encoding="UTF-8"?>', '<LandXML xmlns="http://www.landxml.org/schema/LandXML-1.2" version="1.2">',
      '  <Units><Metric areaUnit="squareMeter" linearUnit="meter" volumeUnit="cubicMeter" temperatureUnit="celsius" pressureUnit="milliBars"/></Units>',
      '  <Application name="dwgkit" desc="Surface read from a Civil 3D DWG"/>', '  <Surfaces>', '    <Surface name="' + xmlEsc(name) + '">',
      '      <Definition surfType="TIN">', '        <Pnts>');
    for (let i = 0, id = 1; i < V.length; i += 3, id++) p.push('          <P id="' + id + '">' + num(V[i + 1]) + ' ' + num(V[i]) + ' ' + num(V[i + 2]) + '</P>');
    p.push('        </Pnts>', '        <Faces>');
    for (let i = 0; i < T.length; i += 3) p.push('          <F>' + (T[i] + 1) + ' ' + (T[i + 1] + 1) + ' ' + (T[i + 2] + 1) + '</F>');
    p.push('        </Faces>', '      </Definition>', '    </Surface>', '  </Surfaces>', '</LandXML>', '');
    return p.join('\n');
  }

  function meshToObj(mesh, opts) {
    const V = mesh.vertices, T = mesh.triangles, p = ['# ' + ((opts && opts.name) || 'surface')];
    for (let i = 0; i < V.length; i += 3) p.push('v ' + num(V[i]) + ' ' + num(V[i + 1]) + ' ' + num(V[i + 2]));
    for (let i = 0; i < T.length; i += 3) p.push('f ' + (T[i] + 1) + ' ' + (T[i + 1] + 1) + ' ' + (T[i + 2] + 1));
    p.push(''); return p.join('\n');
  }

  async function load(wasmSource) {
    const bytes = await toWasmBytes(wasmSource);
    const { instance } = await WebAssembly.instantiate(bytes, { env: { cad_now_ms: () => Date.now() } });
    return new Kit(instance);
  }

  return { load, VERSIONS: Object.keys(VERSIONS), DEFAULT_DWG_VERSION, meshToDxf, meshToLandXml, meshToObj };
});
