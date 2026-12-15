"""Layout sheet tabs dragged to a new order: the sheets and their drawing numbers (SK001 …) follow, and the open sheet stays open."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hx import *
ORDER = "(()=>[...document.querySelectorAll('#sheetTabs .sTab')].filter(b=>/^L/.test(b.dataset.k||'')).map(b=>b.textContent.trim()))()"
TB = "(()=>[...document.querySelectorAll('#plan text')].map(x=>x.textContent).filter(x=>/^SK\\d+$/.test(x))[0] || '')()"
async def main():
    async with async_playwright() as p:
        t = await open_app(p, 'groundwork')
        for k in ['exsite', 'povlmap', 'fsdep', 'floodmap']: await t.S("(k)=>window.__layAddBg(k, true)", k)
        await t.pg.wait_for_timeout(500)
        await t.S("document.querySelector('#sheetTabs .sTab[data-k=L1]').click()"); await t.pg.wait_for_timeout(600); await t.settle(120)
        print('start:   ', await t.S(ORDER), '| open:', await t.S("document.querySelector('#sheetTabs .sTab.on').textContent"), await t.S(TB))
        await t.pg.drag_and_drop('#sheetTabs .sTab[data-k=L3]', '#sheetTabs .sTab[data-k=L0]', target_position={'x': 5, 'y': 10}); await t.pg.wait_for_timeout(600); await t.settle(120)
        print('L3 -> 1st:', await t.S(ORDER), '| open:', await t.S("document.querySelector('#sheetTabs .sTab.on').textContent"), await t.S(TB))
        await t.pg.drag_and_drop('#sheetTabs .sTab[data-k=L0]', '#sheetTabs .sTab[data-k=L3]', target_position={'x': 60, 'y': 10}); await t.pg.wait_for_timeout(600); await t.settle(120)
        print('L0 -> end:', await t.S(ORDER), '| open:', await t.S("document.querySelector('#sheetTabs .sTab.on').textContent"), await t.S(TB))
        tb = await t.S("(()=>{const s=[...document.querySelectorAll('#plan text')].map(x=>x.textContent).filter(x=>/^SK\\d+/.test(x)); return s.slice(0,3)})()")
        print('drawing number in the open sheet title block:', tb, '| status:', await t.S("document.getElementById('status').textContent"))
        report(t, 'reorder'); await t.b.close()
asyncio.run(main())
