//! cadwasm: a minimal C-ABI wrapper around acadrust (MPL-2.0, https://github.com/hakanaktt/acadrust)
//! for use from JavaScript (browser or Node). DXF or DWG bytes in, DWG or DXF bytes out.
//! No wasm-bindgen: the host needs only `memory` and the `cad_*` exports, and supplies one import,
//! `env.cad_now_ms() -> f64` (Date.now).
use acadrust::classes::civil::{CivilKind, TinSurface};
use acadrust::entities::{EntityType, ExtendedEntityData};
use acadrust::objects::ObjectType;
use acadrust::types::Handle;
use acadrust::{CadDocument, DwgReader, DwgWriter, DxfReader, DxfVersion, DxfWriter};
use std::collections::HashSet;
use std::io::Cursor;

mod merge;

static mut OUT: Vec<u8> = Vec::new();
static mut LOG: Vec<u8> = Vec::new();
static mut FLAGS: u32 = 0;

/// Test switches (0 in normal use). 1: leave the drawing exactly as read (no tidy-up).
/// 2: leave out MTEXT. 4: leave out raster images.
#[no_mangle]
pub unsafe extern "C" fn cad_set_flags(flags: u32) { *std::ptr::addr_of_mut!(FLAGS) = flags; }

#[no_mangle]
pub extern "C" fn cad_alloc(len: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(len.max(1));
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}
#[no_mangle]
pub unsafe extern "C" fn cad_free(ptr: *mut u8, len: usize) { drop(Vec::from_raw_parts(ptr, 0, len.max(1))); }
#[no_mangle]
pub unsafe extern "C" fn cad_out_ptr() -> *const u8 { (*std::ptr::addr_of!(OUT)).as_ptr() }
#[no_mangle]
pub unsafe extern "C" fn cad_out_len() -> usize { (*std::ptr::addr_of!(OUT)).len() }
#[no_mangle]
pub unsafe extern "C" fn cad_log_ptr() -> *const u8 { (*std::ptr::addr_of!(LOG)).as_ptr() }
#[no_mangle]
pub unsafe extern "C" fn cad_log_len() -> usize { (*std::ptr::addr_of!(LOG)).len() }

fn version_of(code: u32) -> Option<DxfVersion> {
    Some(match code {
        1014 => DxfVersion::AC1014, 1015 => DxfVersion::AC1015, 1018 => DxfVersion::AC1018,
        1021 => DxfVersion::AC1021, 1024 => DxfVersion::AC1024, 1027 => DxfVersion::AC1027,
        1032 => DxfVersion::AC1032, _ => return None,
    })
}

/// Custom (vendor) objects and entities can only be written to DWG as their original bytes, and only
/// in the version they were read from. Anything else is removed here, with its dictionary entries,
/// so the rest of the drawing can still be written. Returns the names of what was removed.
fn prune_unwritable(doc: &mut CadDocument) -> Vec<String> {
    let target = doc.version;
    let mut dropped: Vec<String> = Vec::new();
    let mut gone: HashSet<Handle> = HashSet::new();
    for (h, o) in doc.objects.iter() {
        if let ObjectType::Unknown { type_name, raw_dwg_data, raw_dwg_version, .. } = o {
            if raw_dwg_data.is_none() || raw_dwg_version.is_some_and(|v| v != target) {
                gone.insert(*h);
                dropped.push(type_name.clone());
            }
        }
    }
    // custom objects owned by a removed custom object go with it
    loop {
        let mut more: Vec<Handle> = Vec::new();
        for (h, o) in doc.objects.iter() {
            if gone.contains(h) { continue; }
            if let ObjectType::Unknown { owner, type_name, .. } = o {
                if gone.contains(owner) { more.push(*h); dropped.push(type_name.clone()); }
            }
        }
        if more.is_empty() { break; }
        gone.extend(more);
    }
    if !gone.is_empty() {
        doc.objects.retain(|h, _| !gone.contains(h));
        for o in doc.objects.values_mut() {
            if let ObjectType::Dictionary(d) = o {
                let before: Vec<String> = d.entries.iter().filter(|(_, h)| gone.contains(h)).map(|(k, _)| k.clone()).collect();
                d.entries.retain(|(_, h)| !gone.contains(h));
                d.hard_owner_entries.retain(|k| !before.contains(k));
            }
        }
    }
    let mut ents: Vec<(Handle, String)> = Vec::new();
    for e in doc.entities() {
        if let EntityType::Unknown(u) = e {
            if u.raw_dwg_data.is_none() || u.dwg_source_version.is_some_and(|v| v != target) {
                ents.push((u.common.handle, u.dxf_name.clone()));
            }
        }
    }
    for (h, name) in ents {
        let _ = doc.remove_entity(h);
        dropped.push(name);
    }
    dropped
}

/// Small repairs that make AutoCAD accept the drawing without audit findings. Each one fixes
/// something AutoCAD Map 3D 2021 reported on files converted from the toolbelt tools' DXFs.
fn tidy(doc: &mut CadDocument, log: &mut String) {
    let mut vp_fixed = 0usize;
    let mut mt_fixed = 0usize;
    for e in doc.entities_mut() {
        match e {
            // The overall paper-space viewport (id 1) must sit on layer 0; AUDIT flags anything else
            // ("Paperspace vport layer Not 0").
            EntityType::Viewport(v) => {
                if v.id == 1 && v.common.layer != "0" {
                    v.common.layer = "0".to_string();
                    v.common.layer_handle = None;
                    vp_fixed += 1;
                }
            }
            // Background flag 2 ("use the window colour") without flag 1 ("fill on") draws nothing,
            // but the 2018 format stores it ambiguously and AutoCAD rejects the entity on open.
            EntityType::MText(m) => {
                if m.background_fill_flags != 0 && (m.background_fill_flags & 0x11) == 0 {
                    m.background_fill_flags = 0;
                    mt_fixed += 1;
                }
            }
            _ => {}
        }
    }
    // A model view left at the DXF default (centre 0,0, height 1000) opens on empty space when the
    // drawing is in map coordinates: point it at the drawing extents instead.
    let (mn, mx) = (doc.header.model_space_extents_min, doc.header.model_space_extents_max);
    let extents_ok = mn.x.is_finite() && mx.x.is_finite() && mn.x.abs() < 1e19 && mx.x.abs() < 1e19 && mx.x > mn.x && mx.y > mn.y;
    let mut view_fixed = false;
    if extents_ok {
        for vp in doc.vports.iter_mut() {
            if !vp.name.eq_ignore_ascii_case("*Active") { continue; }
            let cx = (mn.x + mx.x) / 2.0; let cy = (mn.y + mx.y) / 2.0;
            let (w, h) = (mx.x - mn.x, mx.y - mn.y);
            let aspect = if vp.aspect_ratio > 0.01 { vp.aspect_ratio } else { 1.5 };
            let inside = (vp.view_center.x - cx).abs() <= w.max(vp.view_height * aspect) && (vp.view_center.y - cy).abs() <= h.max(vp.view_height);
            if !inside {
                vp.view_center.x = cx; vp.view_center.y = cy;
                vp.view_height = (h.max(w / aspect) * 1.05).max(1e-6);
                view_fixed = true;
            }
        }
    }
    if vp_fixed + mt_fixed > 0 || view_fixed {
        log.push_str(&format!("tidied=paper viewport to layer 0 x{vp_fixed}, mtext background flag x{mt_fixed}, model view to extents {}\n", if view_fixed { "yes" } else { "no" }));
    }
}

fn convert(input: Vec<u8>, to_dwg: bool, version: u32, log: &mut String) -> Result<Vec<u8>, String> {
    let flags = unsafe { *std::ptr::addr_of!(FLAGS) };
    let is_dwg = input.len() > 6 && &input[0..2] == b"AC" && input[2..6].iter().all(|b| b.is_ascii_digit() || *b == b'.');
    let mut doc = if is_dwg {
        DwgReader::from_stream(Cursor::new(input)).read().map_err(|e| format!("reading DWG: {e}"))?
    } else {
        DxfReader::from_reader(Cursor::new(input)).map_err(|e| format!("opening DXF: {e}"))?
            .read().map_err(|e| format!("reading DXF: {e}"))?
    };
    log.push_str(&format!("source={} version={:?} entities={}\n", if is_dwg { "DWG" } else { "DXF" }, doc.version, doc.entities().count()));
    if version != 0 {
        doc.version = version_of(version).ok_or_else(|| format!("unknown version {version}"))?;
    }
    let out = if to_dwg {
        if flags & 6 != 0 {
            let mut gone: Vec<Handle> = Vec::new();
            for e in doc.entities() {
                match e {
                    EntityType::MText(m) if flags & 2 != 0 => gone.push(m.common.handle),
                    EntityType::RasterImage(i) if flags & 4 != 0 => gone.push(i.common.handle),
                    _ => {}
                }
            }
            log.push_str(&format!("test=removed {} entities\n", gone.len()));
            for h in gone { let _ = doc.remove_entity(h); }
        }
        if flags & 1 == 0 { tidy(&mut doc, log); }
        let dropped = prune_unwritable(&mut doc);
        if !dropped.is_empty() {
            let mut names = dropped.clone(); names.sort(); 
            let mut counted: Vec<String> = Vec::new();
            let mut i = 0;
            while i < names.len() {
                let mut j = i; while j < names.len() && names[j] == names[i] { j += 1; }
                counted.push(if j - i > 1 { format!("{} x{}", names[i], j - i) } else { names[i].clone() });
                i = j;
            }
            log.push_str(&format!("dropped={}\n", counted.join(", ")));
        }
        DwgWriter::write_to_vec(&doc).map_err(|e| format!("writing DWG: {e}"))?
    } else {
        DxfWriter::new(&doc).write_to_vec().map_err(|e| format!("writing DXF: {e}"))?
    };
    log.push_str(&format!("target={} version={:?} bytes={}\n", if to_dwg { "DWG" } else { "DXF" }, doc.version, out.len()));
    Ok(out)
}

/// Convert `len` bytes at `ptr` (ASCII DXF, binary DXF or DWG; detected). `to_dwg` 1 = write DWG,
/// 0 = write DXF. `version` e.g. 1018 or 1032 (0 = keep the input's version). Returns 0 on success
/// (result in cad_out_*), 1 on error (UTF-8 message in cad_out_*). Notes are left in cad_log_*.
#[no_mangle]
pub unsafe extern "C" fn cad_convert(ptr: *const u8, len: usize, to_dwg: u32, version: u32) -> u32 {
    let input = std::slice::from_raw_parts(ptr, len).to_vec();
    let mut log = String::new();
    let r = convert(input, to_dwg != 0, version, &mut log);
    let out = &mut *std::ptr::addr_of_mut!(OUT);
    *std::ptr::addr_of_mut!(LOG) = log.into_bytes();
    match r {
        Ok(bytes) => { *out = bytes; 0 }
        Err(msg) => { *out = msg.into_bytes(); 1 }
    }
}

// ───────────────────────── Into a template ─────────────────────────

static mut TEMPLATE: Option<CadDocument> = None;

/// Read a DWG template (DWT or DWG) and keep it for cad_merge. Returns 0, or 1 with the message in cad_out_*.
#[no_mangle]
pub unsafe extern "C" fn cad_set_template(ptr: *const u8, len: usize) -> u32 {
    let input = std::slice::from_raw_parts(ptr, len).to_vec();
    let out = &mut *std::ptr::addr_of_mut!(OUT);
    match DwgReader::from_stream(Cursor::new(input)).read() {
        Ok(doc) => { *out = format!("{:?} {} entities", doc.version, doc.entities().count()).into_bytes(); *std::ptr::addr_of_mut!(TEMPLATE) = Some(doc); 0 }
        Err(e) => { *out = format!("reading the template: {e}").into_bytes(); 1 }
    }
}

/// The DXF at `ptr` put into a copy of the template given to cad_set_template (its drawing objects removed: see merge.rs),
/// saved as a DWG in the template's own version, the paper-space layout named `name` (UTF-8; empty keeps the template's).
/// Returns 0 with the DWG in cad_out_*, or 1 with the message there. Notes are left in cad_log_*.
#[no_mangle]
pub unsafe extern "C" fn cad_merge(ptr: *const u8, len: usize, name_ptr: *const u8, name_len: usize) -> u32 {
    let input = std::slice::from_raw_parts(ptr, len).to_vec();
    let name = String::from_utf8_lossy(std::slice::from_raw_parts(name_ptr, name_len)).to_string();
    let mut log = String::new();
    let r = (|| -> Result<Vec<u8>, String> {
        let tpl = (*std::ptr::addr_of!(TEMPLATE)).as_ref().ok_or("no template has been given")?;
        let src = DxfReader::from_reader(Cursor::new(input)).map_err(|e| format!("opening DXF: {e}"))?.read().map_err(|e| format!("reading DXF: {e}"))?;
        log.push_str(&format!("source=DXF version={:?} entities={}\n", src.version, src.entities().count()));
        let mut doc = tpl.clone();
        let m = merge::merge(&mut doc, &src, &name)?;
        log.push_str(&format!("template=removed {} objects; added {} entities, {} layers, {} linetypes, {} text styles, {} blocks; layout {}\n", m.removed, m.added, m.layers, m.linetypes, m.styles, m.blocks, m.layout));
        tidy(&mut doc, &mut log);
        let dropped = prune_unwritable(&mut doc);
        if !dropped.is_empty() { log.push_str(&format!("dropped={}\n", dropped.join(", "))); }
        let out = DwgWriter::write_to_vec(&doc).map_err(|e| format!("writing DWG: {e}"))?;
        log.push_str(&format!("target=DWG version={:?} bytes={}\n", doc.version, out.len()));
        Ok(out)
    })();
    let out = &mut *std::ptr::addr_of_mut!(OUT);
    *std::ptr::addr_of_mut!(LOG) = log.into_bytes();
    match r { Ok(b) => { *out = b; 0 } Err(m) => { *out = m.into_bytes(); 1 } }
}

// ───────────────────────── Civil 3D surfaces ─────────────────────────

struct Mesh {
    name: String,
    kind: &'static str,
    layer: String,
    handle: u64,
    stored_vertices: usize,
    stored_triangles: usize,
    verts: Vec<[f64; 3]>,
    tris: Vec<[u32; 3]>,
}
static mut MESHES: Vec<Mesh> = Vec::new();

/// The drawn triangles of a stored triangulation, re-indexed to the vertices they use. Civil 3D keeps
/// hidden scaffold triangles (to the four bounding corners) and deleted ones in the record; neither is
/// part of the surface the user sees.
fn drawn_mesh(t: &TinSurface) -> (Vec<[f64; 3]>, Vec<[u32; 3]>) {
    let mut map = vec![u32::MAX; t.vertices.len()];
    let mut verts: Vec<[f64; 3]> = Vec::new();
    let mut tris: Vec<[u32; 3]> = Vec::new();
    for tri in t.triangles.iter().filter(|x| x.is_visible()) {
        let mut out = [0u32; 3];
        let mut ok = true;
        for (k, v) in tri.vertices.iter().enumerate() {
            let i = *v as usize;
            if i >= t.vertices.len() { ok = false; break; }
            if map[i] == u32::MAX {
                map[i] = verts.len() as u32;
                let p = t.vertices[i].position;
                verts.push([p.x, p.y, p.z]);
            }
            out[k] = map[i];
        }
        if ok { tris.push(out); }
    }
    (verts, tris)
}

fn json_str(s: &str) -> String {
    let mut o = String::with_capacity(s.len() + 2);
    o.push('"');
    for c in s.chars() {
        match c {
            '"' => o.push_str("\\\""), '\\' => o.push_str("\\\\"), '\n' => o.push_str("\\n"), '\r' => o.push_str("\\r"), '\t' => o.push_str("\\t"),
            c if (c as u32) < 0x20 => o.push_str(&format!("\\u{:04x}", c as u32)),
            c => o.push(c),
        }
    }
    o.push('"');
    o
}

fn surfaces(input: Vec<u8>) -> Result<(String, Vec<Mesh>), String> {
    let is_dwg = input.len() > 6 && &input[0..2] == b"AC";
    if !is_dwg { return Err("Civil 3D surfaces can only be read from a DWG (a DXF does not carry them in a readable form)".into()); }
    let doc = DwgReader::from_stream(Cursor::new(input)).read().map_err(|e| format!("reading DWG: {e}"))?;
    let mut meshes: Vec<Mesh> = Vec::new();
    let mut other: Vec<String> = Vec::new();
    let mut faces = 0usize;
    for e in doc.entities() {
        match e {
            EntityType::Extended(x) => {
                if let ExtendedEntityData::Arch(d) = &x.data {
                    let (kind, tin) = match d.civil_kind() {
                        Some(CivilKind::TinSurface) => ("tin", d.tin_surface()),
                        Some(CivilKind::GridSurface) => ("grid", d.grid_surface().map(|g| g.to_tin())),
                        _ => { if d.dxf_name.contains("SURFACE") && !d.dxf_name.contains("LABEL") { other.push(d.dxf_name.clone()); } continue; }
                    };
                    let name = d.surface_name().unwrap_or_default();
                    match tin {
                        Some(t) => {
                            let (verts, tris) = drawn_mesh(&t);
                            meshes.push(Mesh { name, kind, layer: x.common.layer.clone(), handle: x.common.handle.value(), stored_vertices: t.vertices.len(), stored_triangles: t.triangles.len(), verts, tris });
                        }
                        None => other.push(format!("{} \"{}\" (triangulation not decoded)", d.dxf_name, name)),
                    }
                }
            }
            EntityType::Face3D(_) => faces += 1,
            _ => {}
        }
    }
    let mut j = String::new();
    j.push_str(&format!("{{\"version\":\"{:?}\",\"entities\":{},\"faces3d\":{},\"surfaces\":[", doc.version, doc.entities().count(), faces));
    for (i, m) in meshes.iter().enumerate() {
        let (mut mn, mut mx) = ([f64::INFINITY; 3], [f64::NEG_INFINITY; 3]);
        for v in &m.verts { for k in 0..3 { if v[k] < mn[k] { mn[k] = v[k]; } if v[k] > mx[k] { mx[k] = v[k]; } } }
        let (mut a2, mut a3) = (0.0f64, 0.0f64);
        for t in &m.tris {
            let (a, b, c) = (m.verts[t[0] as usize], m.verts[t[1] as usize], m.verts[t[2] as usize]);
            let (ux, uy, uz) = (b[0] - a[0], b[1] - a[1], b[2] - a[2]);
            let (vx, vy, vz) = (c[0] - a[0], c[1] - a[1], c[2] - a[2]);
            let (cx, cy, cz) = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
            a2 += cz.abs() / 2.0;
            a3 += (cx * cx + cy * cy + cz * cz).sqrt() / 2.0;
        }
        if i > 0 { j.push(','); }
        let ext = if m.verts.is_empty() { "null,\"max\":null".to_string() } else { format!("[{},{},{}],\"max\":[{},{},{}]", mn[0], mn[1], mn[2], mx[0], mx[1], mx[2]) };
        j.push_str(&format!("{{\"index\":{},\"name\":{},\"kind\":\"{}\",\"layer\":{},\"handle\":\"{:X}\",\"vertices\":{},\"triangles\":{},\"storedVertices\":{},\"storedTriangles\":{},\"min\":{},\"area2d\":{},\"area3d\":{}}}",
            i, json_str(&m.name), m.kind, json_str(&m.layer), m.handle, m.verts.len(), m.tris.len(), m.stored_vertices, m.stored_triangles, ext, a2, a3));
    }
    j.push_str("],\"notDecoded\":[");
    for (i, o) in other.iter().enumerate() { if i > 0 { j.push(','); } j.push_str(&json_str(o)); }
    j.push_str("]}");
    Ok((j, meshes))
}

/// Read the Civil 3D surfaces in the DWG at `ptr`. Returns 0 with a JSON listing in cad_out_*
/// (1 with a message on error). The meshes stay loaded for cad_surface_mesh until the next call.
#[no_mangle]
pub unsafe extern "C" fn cad_surfaces(ptr: *const u8, len: usize) -> u32 {
    let input = std::slice::from_raw_parts(ptr, len).to_vec();
    let out = &mut *std::ptr::addr_of_mut!(OUT);
    match surfaces(input) {
        Ok((json, meshes)) => { *std::ptr::addr_of_mut!(MESHES) = meshes; *out = json.into_bytes(); 0 }
        Err(msg) => { (*std::ptr::addr_of_mut!(MESHES)).clear(); *out = msg.into_bytes(); 1 }
    }
}

/// The mesh of surface `index` from the last cad_surfaces call, in cad_out_*:
/// u32 vertex count, u32 triangle count, then x,y,z as f64 per vertex, then three u32 per triangle (little-endian).
#[no_mangle]
pub unsafe extern "C" fn cad_surface_mesh(index: u32) -> u32 {
    let meshes = &*std::ptr::addr_of!(MESHES);
    let out = &mut *std::ptr::addr_of_mut!(OUT);
    let Some(m) = meshes.get(index as usize) else { *out = b"no such surface".to_vec(); return 1; };
    let mut b: Vec<u8> = Vec::with_capacity(8 + m.verts.len() * 24 + m.tris.len() * 12);
    b.extend_from_slice(&(m.verts.len() as u32).to_le_bytes());
    b.extend_from_slice(&(m.tris.len() as u32).to_le_bytes());
    for v in &m.verts { for k in 0..3 { b.extend_from_slice(&v[k].to_le_bytes()); } }
    for t in &m.tris { for k in 0..3 { b.extend_from_slice(&t[k].to_le_bytes()); } }
    *out = b;
    0
}
