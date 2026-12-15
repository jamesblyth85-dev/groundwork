"""Model space zoomed in and out (and moved) with a flood study layer on: the layer stays on the plan, and the scale readout follows the zoom."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hx import *
ADD = """([cx, cy]) => {   // a made-up flood study: a pond of depth round the site, 300 m square at 2 m cells
  const m = window.__SPState.model, W = 150, H = 150, Z = new Float32Array(W * H); let n = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = (i - W / 2) * 2, y = (j - H / 2) * 2, r = Math.hypot(x, y - 30); const v = r < 90 ? 1.2 - r / 80 : NaN; Z[j * W + i] = v > 0.02 ? v : NaN; if (Z[j * W + i] === Z[j * W + i]) n++; }
  const grid = { x0: cx - W, y0: cy - H, cx: 2, cy: 2, W, H, Z, n }, L = { id: 'TEST', on: true, grid, pic: { sk: 'none' }, res: 'd', name: 'Test creek flood study', short: 'Test creek', evLabel: '1% AEP', bbox: [cx - 1e5, cy - 1e5, cx + 1e5, cy + 1e5], want: '|||' };
  window.__floodPage(m, { id: 'TEST', L }); m.flood.found = { studies: [{ id: 'TEST', kind: 'creek', name: 'Test creek flood study' }] };
  const f = document.getElementById('floodSet'); f.value = JSON.stringify({ L: { TEST: { on: true } } });
  window.__floodEnsure(); window.__renderSoon(); }"""
async def main():
    async with async_playwright() as p:
        t = await open_app(p, 'groundwork'); c = await site_c(t)
        for id in ['floodCont', 'floodArr']: await t.S("(i)=>{const e=document.getElementById(i); if(e) e.checked=false}", id)
        await t.S(ADD, list(c)); await t.pg.wait_for_timeout(1500); await t.settle(30)
        cnt = lambda: t.S("document.querySelectorAll('#plan [data-layer^=\"EX-FLOOD-D\"], #plan g[data-layer^=\"EX-FLOOD\"] image').length")
        sc = lambda: t.S("document.getElementById('scaleVal').textContent")
        print('start: flood pictures', await cnt(), 'scale', await sc())
        box = await t.S("(()=>{const r=document.getElementById('plan').getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]})()")
        await t.pg.mouse.move(*box); bad = 0
        for k, (dy, steps) in enumerate([(240, 4), (-240, 7), (240, 6), (-240, 3), (240, 2), (-240, 5)]):
            seen = []
            for _ in range(steps):
                await t.pg.mouse.wheel(0, dy); await t.pg.wait_for_timeout(120); seen.append(await sc())
            await t.pg.wait_for_timeout(600); await t.settle(60); await t.pg.wait_for_timeout(800); await t.settle(60)
            n = await cnt(); bad += n == 0
            print('zoom', 'out' if dy > 0 else 'in ', steps, 'notches: scale while zooming', ' '.join(seen), '| settled', await sc(), '| flood pictures', n)
            await t.pg.mouse.move(box[0] + (60 if k % 2 else -60), box[1] + 40)
        print('FLOOD LOST' if bad else 'flood layer stayed on every time')
        report(t, 'flood zoom'); await t.b.close()
asyncio.run(main())
