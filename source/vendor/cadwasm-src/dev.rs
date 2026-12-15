// Native test of the merge: dev <template.dwt> <drawing.dxf> <out.dwg> [layout name]
#[path = "merge.rs"] mod merge;
use acadrust::{DwgReader, DwgWriter, DxfReader, DxfVersion};
use std::io::Cursor;
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let t0 = std::time::Instant::now();
    let mut tpl = DwgReader::from_stream(Cursor::new(std::fs::read(&a[1]).unwrap())).read().unwrap();
    let src = DxfReader::from_reader(Cursor::new(std::fs::read(&a[2]).unwrap())).unwrap().read().unwrap();
    println!("read {:?} + {} entities in {:?}", tpl.version, src.entities().count(), t0.elapsed());
    let r = merge::merge(&mut tpl, &src, a.get(4).map(|s| s.as_str()).unwrap_or("")).unwrap();
    println!("removed {} added {} layers {} linetypes {} styles {} blocks {} layout {}", r.removed, r.added, r.layers, r.linetypes, r.styles, r.blocks, r.layout);
    tpl.version = DxfVersion::AC1032;
    let out = DwgWriter::write_to_vec(&tpl).unwrap();
    std::fs::write(&a[3], &out).unwrap();
    println!("wrote {} bytes in {:?}", out.len(), t0.elapsed());
}
