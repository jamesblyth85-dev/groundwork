# Rebuilding cadwasm.wasm

`cadwasm.wasm.gz` in `scripts/` is the acadrust library compiled to WebAssembly behind the small C
interface in `lib.rs`. Rebuild it only to pick up a newer acadrust or to change `lib.rs`.

## What you need
- Rust (stable) with cargo. Built with rustc 1.97.0.
- The `wasm32-unknown-unknown` standard library. Either `rustup target add wasm32-unknown-unknown`,
  or, where rustup cannot download (the Claude workspace blocks static.rust-lang.org), build the
  standard library from source:
  1. `git clone --depth 1 --branch <rustc version> --filter=blob:none --sparse https://github.com/rust-lang/rust`
     then `git sparse-checkout set library` and `git submodule update --init --depth 1 library/backtrace`
  2. link it in as the toolchain's source: `ln -sfn <clone> $(rustc --print sysroot)/lib/rustlib/src/rust`
  3. add `-Zbuild-std=std,panic_abort` to the build and set `RUSTC_BOOTSTRAP=1` (as below).
- `wasm-opt` (npm package `binaryen`) for the last size pass.

## Build
```
RUSTC_BOOTSTRAP=1 cargo rustc --release -j1 -Zbuild-std=std,panic_abort --target wasm32-unknown-unknown -- \
    -C link-arg=--allow-undefined -C link-arg=-zstack-size=8388608
wasm-opt -Oz --strip-debug --strip-producers --enable-bulk-memory --enable-bulk-memory-opt --enable-sign-ext \
    --enable-nontrapping-float-to-int --enable-mutable-globals --enable-multivalue --enable-reference-types \
    --enable-call-indirect-overlong target/wasm32-unknown-unknown/release/cadwasm.wasm -o cadwasm.wasm
gzip -9 -c cadwasm.wasm > ../scripts/cadwasm.wasm.gz
```
With `rustup target add` available, drop `RUSTC_BOOTSTRAP=1` and `-Zbuild-std=...`.

Notes from the first build:
- acadrust is a very large crate: compile with `-j1` on an 8 GB machine or the compiler is killed for memory.
  First build about 10 minutes; a change to `lib.rs` alone relinks in under a minute.
- `--allow-undefined` turns the one host function (`cad_now_ms`, the clock) into a wasm import. The module
  must end up with exactly one import, `env.cad_now_ms`; check with
  `node -e "console.log(WebAssembly.Module.imports(new WebAssembly.Module(require('fs').readFileSync('cadwasm.wasm'))))"`.
- `webtime-stub/` stands in for the `web-time` crate so the module needs no wasm-bindgen glue.
- The 8 MB stack is deliberate; the default 1 MB is small for deeply nested drawings.

## After rebuilding
Run the checks in SKILL.md ("Check before delivering") on a sheet with a viewport, a drawing with 3D solids
and one with MTEXT, and open the results in AutoCAD if you can: acadrust changes quickly, and the fixes in
`tidy()` exist because AutoCAD rejected or flagged what an earlier build wrote.
