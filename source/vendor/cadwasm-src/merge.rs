//! Into a template: the drawing (a DXF from the tools) put into a DWG template (DWT), so the result carries the template's
//! layers, linetypes, text and dimension styles, blocks, plot style, page setup and Civil 3D objects.
//!
//! The template is the base document and keeps every handle it has (custom objects such as Civil 3D styles hold
//! handles inside their raw bytes, so they must not move). Its drawing objects (model space and every paper-space
//! layout) are removed. The drawing's table entries that the template has no entry of that name for are added
//! (where both have one, the template's wins), then its blocks, then its entities, each with a new handle.
//! The template's (first) layout keeps its page setup; the drawing's paper space goes onto it, and it takes the
//! layout name given.

use acadrust::entities::EntityType;
use acadrust::objects::ObjectType;
use acadrust::tables::{BlockRecord, Layer, LineType, TextStyle};
use acadrust::types::Handle;
use acadrust::CadDocument;
use std::collections::HashMap;

fn reset_common(e: &mut EntityType, owner: Handle) {
    let c = e.common_mut();
    c.handle = Handle::NULL;
    c.owner_handle = owner;
    c.layer_handle = None;
    c.linetype_handle = None;
    c.plotstyle_handle = None;
    c.material_handle = None;
    c.color_book_handle = None;
    c.full_visual_style_handle = None;
    c.face_visual_style_handle = None;
    c.edge_visual_style_handle = None;
    c.reactors.clear();
    c.xdictionary_handle = None;
}

/// An entity copied from the drawing, ready to be added to the template: no handles of the drawing left in it.
fn prepared(src: &EntityType, owner: Handle, tpl: &mut CadDocument, imgdefs: &HashMap<Handle, Handle>) -> Option<EntityType> {
    let mut e = src.clone();
    if matches!(e, EntityType::Block(_) | EntityType::BlockEnd(_) | EntityType::AttributeEntity(_)) { return None; }
    reset_common(&mut e, owner);
    match &mut e {
        EntityType::Insert(i) => {
            i.view_rep_handle = None;
            i.seqend_handle = None;
            for a in i.attributes.iter_mut() {
                a.common.handle = tpl.allocate_handle();
                a.common.layer_handle = None;
                a.common.linetype_handle = None;
                a.common.plotstyle_handle = None;
                a.common.material_handle = None;
                a.common.reactors.clear();
                a.common.xdictionary_handle = None;
                a.attdef_handle = Handle::NULL;
            }
        }
        EntityType::Viewport(v) => {
            v.frozen_layers.clear();
            v.clip_boundary_handle = Handle::NULL;
            v.ucs_handle = Handle::NULL;
            v.base_ucs_handle = Handle::NULL;
            v.background_handle = Handle::NULL;
            v.shade_plot_handle = Handle::NULL;
            v.visual_style_handle = Handle::NULL;
            v.sun_handle = Handle::NULL;
        }
        EntityType::RasterImage(r) => {
            r.definition_handle = r.definition_handle.and_then(|h| imgdefs.get(&h).copied());
            r.definition_reactor_handle = None;
            if r.definition_handle.is_none() { return None; }
        }
        EntityType::Hatch(h) => { for p in h.paths.iter_mut() { p.boundary_handles.clear(); } }
        _ => {}
    }
    Some(e)
}

pub struct MergeReport { pub removed: usize, pub added: usize, pub layers: usize, pub linetypes: usize, pub styles: usize, pub blocks: usize, pub layout: String }

pub fn merge(tpl: &mut CadDocument, src: &CadDocument, layout_name: &str) -> Result<MergeReport, String> {
    // 1. the template's own drawing objects go: model space and every layout (block definitions stay)
    let ms = tpl.header.model_space_block_handle;
    let mut space_blocks: Vec<String> = Vec::new();
    for br in tpl.block_records.iter() {
        let n = br.name.to_ascii_uppercase();
        if n == "*MODEL_SPACE" || n.starts_with("*PAPER_SPACE") { space_blocks.push(br.name.clone()); }
    }
    let mut gone: Vec<Handle> = Vec::new();
    for name in &space_blocks { if let Some(br) = tpl.block_records.get(name) { gone.extend(br.entity_handles.iter().copied()); } }
    let removed = tpl.remove_entities(gone).len();

    // 2. tables: what the template has not got (by name)
    let mut n_lt = 0; let mut n_st = 0; let mut n_ly = 0;
    let mut style_name_by_src: HashMap<Handle, String> = HashMap::new();
    for s in src.text_styles.iter() { style_name_by_src.insert(s.handle, s.name.clone()); }
    for s in src.text_styles.iter() {
        if tpl.text_styles.contains(&s.name) { continue; }
        let mut t: TextStyle = s.clone(); t.handle = tpl.allocate_handle();
        if tpl.text_styles.add(t).is_ok() { n_st += 1; }
    }
    for l in src.line_types.iter() {
        if tpl.line_types.contains(&l.name) { continue; }
        let mut t: LineType = l.clone(); t.handle = tpl.allocate_handle();
        for el in t.elements.iter_mut() {
            if let Some(c) = el.complex.as_mut() {
                let nm = style_name_by_src.get(&c.style_handle).cloned().unwrap_or_else(|| "Standard".into());
                c.style_handle = tpl.text_styles.get(&nm).map(|s| s.handle).unwrap_or(Handle::NULL);
            }
        }
        if tpl.line_types.add(t).is_ok() { n_lt += 1; }
    }
    let (mat0, ps0) = tpl.layers.get("0").map(|l| (l.material, l.plotstyle_handle)).unwrap_or((Handle::NULL, Handle::NULL));
    for l in src.layers.iter() {
        if tpl.layers.contains(&l.name) { continue; }
        let mut t: Layer = l.clone(); t.handle = tpl.allocate_handle(); t.material = mat0; t.plotstyle_handle = ps0;
        if !tpl.line_types.contains(&t.line_type) { t.line_type = "Continuous".into(); }
        if tpl.layers.add(t).is_ok() { n_ly += 1; }
    }

    // 3. images: their definitions, in the template's image dictionary
    let mut imgdefs: HashMap<Handle, Handle> = HashMap::new();
    let mut defs: Vec<(String, ObjectType)> = Vec::new();
    for (h, o) in src.objects.iter() {
        if let ObjectType::ImageDefinition(d) = o {
            let name = src.objects.values().find_map(|x| if let ObjectType::Dictionary(dd) = x { dd.entries.iter().find(|(_, hh)| hh == h).map(|(k, _)| k.clone()) } else { None }).unwrap_or_else(|| format!("IMG{}", h.value()));
            defs.push((name, ObjectType::ImageDefinition(d.clone())));
        }
    }
    if !defs.is_empty() {
        let dict = tpl.ensure_subdictionary("ACAD_IMAGE_DICT");
        for (name, mut o) in defs {
            let old = o.intrinsic_handle(); let nh = tpl.allocate_handle();
            if let ObjectType::ImageDefinition(d) = &mut o { d.handle = nh; d.owner = dict; d.reactors.clear(); }
            tpl.objects.insert(nh, o);
            if let Some(ObjectType::Dictionary(dd)) = tpl.objects.get_mut(&dict) { dd.entries.retain(|(k, _)| k != &name); dd.entries.push((name, nh)); }
            imgdefs.insert(old, nh);
        }
    }

    // 4. blocks (other than the spaces), then their contents
    let mut n_bl = 0;
    let mut src_blocks: Vec<&BlockRecord> = Vec::new();
    for br in src.block_records.iter() {
        let n = br.name.to_ascii_uppercase();
        if n == "*MODEL_SPACE" || n.starts_with("*PAPER_SPACE") || tpl.block_records.contains(&br.name) { continue; }
        src_blocks.push(br);
    }
    let mut new_blocks: Vec<(String, Handle)> = Vec::new();
    for br in &src_blocks {
        let mut b = BlockRecord::new(&br.name);
        b.handle = tpl.allocate_handle(); b.block_entity_handle = tpl.allocate_handle(); b.block_end_handle = tpl.allocate_handle();
        b.flags = br.flags.clone(); b.base_point = br.base_point; b.units = br.units; b.explodable = br.explodable; b.scale_uniformly = br.scale_uniformly; b.description = br.description.clone();
        new_blocks.push((br.name.clone(), b.handle));
        tpl.block_records.add(b).map_err(|e| format!("adding block {}: {e}", br.name))?;
        n_bl += 1;
    }
    let mut added = 0;
    for (name, h) in &new_blocks {
        let ents: Vec<EntityType> = src.entities_in_block(name).cloned().collect();
        for e in ents { if let Some(p) = prepared(&e, *h, tpl, &imgdefs) { tpl.add_entity(p).map_err(|e| e.to_string())?; added += 1; } }
    }

    // 5. model space
    let ents: Vec<EntityType> = src.model_space_entities().cloned().collect();
    for e in ents { if let Some(p) = prepared(&e, ms, tpl, &imgdefs) { tpl.add_entity(p).map_err(|e| e.to_string())?; added += 1; } }

    // 6. paper space: onto the template's first layout, which keeps its page setup (printer, paper, plot style) and takes the name given
    let mut lay: Option<(Handle, Handle, String)> = None;   // (layout object, its block record, its name)
    for (h, o) in tpl.objects.iter() {
        if let ObjectType::Layout(l) = o {
            if l.name.eq_ignore_ascii_case("Model") { continue; }
            if lay.as_ref().is_none_or(|x| l.tab_order < tpl.objects.get(&x.0).and_then(|o| if let ObjectType::Layout(ll) = o { Some(ll.tab_order) } else { None }).unwrap_or(i16::MAX)) {
                lay = Some((*h, l.block_record, l.name.clone()));
            }
        }
    }
    let (lay_h, lay_br, old_name) = lay.ok_or("the template has no layout")?;
    let src_ps: Vec<EntityType> = src.entities_in_block("*Paper_Space").cloned().collect();
    let mut main_vp: Option<Handle> = None; let mut vps: Vec<Handle> = Vec::new();
    for e in src_ps {
        let is_vp1 = matches!(&e, EntityType::Viewport(v) if v.id == 1);
        let is_vp = matches!(&e, EntityType::Viewport(_));
        if let Some(p) = prepared(&e, lay_br, tpl, &imgdefs) {
            let h = tpl.add_entity(p).map_err(|e| e.to_string())?; added += 1;
            if is_vp1 { main_vp = Some(h); } if is_vp { vps.push(h); }
        }
    }
    let new_name = if layout_name.trim().is_empty() { old_name.clone() } else { layout_name.trim().to_string() };
    if let Some(ObjectType::Layout(l)) = tpl.objects.get_mut(&lay_h) {
        if let Some(v) = main_vp { l.viewport = v; }
        l.viewports = vps.clone();
        l.name = new_name.clone();
    }
    if new_name != old_name {
        for o in tpl.objects.values_mut() {
            if let ObjectType::Dictionary(d) = o {
                for (k, h) in d.entries.iter_mut() { if *h == lay_h && *k == old_name { *k = new_name.clone(); } }
            }
        }
    }
    // the header: the drawing's extents
    tpl.header.model_space_extents_min = src.header.model_space_extents_min;
    tpl.header.model_space_extents_max = src.header.model_space_extents_max;
    Ok(MergeReport { removed, added, layers: n_ly, linetypes: n_lt, styles: n_st, blocks: n_bl, layout: new_name })
}
