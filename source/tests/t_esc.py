"""Esc while a catchment is being worked out: it stops, and no catchment is left behind."""
import os, asyncio, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hx import *
async def main():
    async with async_playwright() as p:
        for app in ['sandpit', 'groundwork']:
            t = await open_app(p, app); c = await site_c(t)
            n0 = await t.S("window.__SPState.shapes.filter(s=>s.cat).length")
            await t.S("window.__setTool('catpt')"); await t.pg.wait_for_timeout(200)
            xy = await scr(t, c[0] + 2, c[1] - 12); await t.pg.mouse.click(*xy)
            await t.pg.wait_for_timeout(60); await t.pg.keyboard.press('Escape'); await t.pg.wait_for_timeout(1500); await t.settle(30)
            n1 = await t.S("window.__SPState.shapes.filter(s=>s.cat).length")
            st = await t.S("document.getElementById('status') ? document.getElementById('status').textContent : ''")
            # and once more without Esc, to see a catchment is made
            await t.S("window.__setTool('catpt')"); await t.pg.mouse.click(*xy); await t.pg.wait_for_timeout(500); await t.settle(60); await t.pg.keyboard.press('Escape')
            n2 = await t.S("window.__SPState.shapes.filter(s=>s.cat).length")
            print(app, 'catchments before', n0, 'after Esc', n1, 'after a full run', n2, '| status after Esc:', st[:90])
            report(t, app + ' esc'); await t.b.close()
asyncio.run(main())
