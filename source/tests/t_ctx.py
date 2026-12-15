"""Right-click menus: on a pit, a pipe, a pad, a polyline, a catchment and empty ground; every item is clicked once (deletes last)."""
import os, asyncio, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hx import *
async def main():
    app = sys.argv[1]
    async with async_playwright() as p:
        t = await open_app(p, app)
        t.pg.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
        t.ctx.on('page', lambda pg: asyncio.ensure_future(pg.close()))
        c = await site_c(t); P = lambda dx, dy: scr(t, c[0] + dx, c[1] + dy); m = t.pg.mouse
        async def tool(tid, pts, dbl=True):
            await t.S("(i)=>document.getElementById(i).click()", tid); await t.pg.wait_for_timeout(150)
            for i, q in enumerate(pts):
                xy = await P(*q)
                if dbl and i == len(pts) - 1 and len(pts) > 1: await m.dblclick(*xy)
                else: await m.click(*xy)
                await t.pg.wait_for_timeout(150)
            await t.settle(90); await t.pg.keyboard.press('Escape'); await t.S("window.__setTool && window.__setTool(null)")
        if app == 'sandpit': await tool('dCatPt', [(4, -17)])
        if app == 'sandpit': await tool('dPad', [(-8, -14), (-2, -14), (-2, -6), (-8, -6)])
        if app == 'sandpit': await tool('dPitPipe', [(-7, 14), (0, 15), (6, 18)])
        await tool('dPoly', [(3, -4), (7, -4), (7, 4)])
        await tool('dRect', [(-8, -18), (-3, -16)], dbl=False)
        targets = {'rectangle': (-8, -17), 'pit': (-7, 14), 'pipe': (-3.5, 14.5), 'pad edge': (-5, -14), 'polyline': (5, -4), 'catchment point': (4, -17), 'ground': (30, 45)}
        total = 0
        for name, q in targets.items():
            async def open_menu():
                await t.pg.keyboard.press('Escape'); xy = await P(*q); await m.click(*xy, button='right'); await t.pg.wait_for_timeout(250)
                return await t.S("[...document.querySelectorAll('#ctxMenu .cmItem')].map(b=>[b.textContent, b.disabled])")
            items = await open_menu()
            print(name, '->', len(items), 'items:', ', '.join(i[0].strip()[:28] for i in items)[:300])
            order = [j for j, it in enumerate(items) if not it[1] and not any(w in it[0] for w in ['Delete', 'Remove', 'Street View'])] + [j for j, it in enumerate(items) if not it[1] and any(w in it[0] for w in ['Delete', 'Remove'])]
            for j in order:
                it = await open_menu()
                if j >= len(it): continue
                e0 = len(t.errs) + len(t.cons)
                await t.S("(j)=>[...document.querySelectorAll('#ctxMenu .cmItem')][j].click()", j); await t.pg.wait_for_timeout(300)
                for _ in range(3):   # close any dialog it opened
                    await t.S("(()=>{ for (const b of document.querySelectorAll('.askDlg button, .dlgBox button')) if (/Cancel|Close/.test(b.textContent)) { b.click(); break } })()")
                await t.pg.keyboard.press('Escape'); await t.S("window.__setTool && window.__setTool(null)"); await t.settle(30)
                await t.S("(()=>{ const st=window.__SPState; if (st.sheet>0 || !st.ms) { const b=document.querySelector('#sheetTabs .sTab[data-k=MS]'); if (b) b.click(); } })()"); await t.pg.wait_for_timeout(300); await t.settle(30)
                new = [e for e in (t.errs + t.cons)[e0:] if 'Failed to load resource' not in e]
                total += 1
                if '-v' in sys.argv and 'Peak' in it[j][0]: await t.pg.screenshot(path='/tmp/peak.png'); print('    top el', await t.S("(()=>{const e=document.elementFromPoint(800,500); return e.tagName+'#'+e.id+'.'+e.className}) ()"))
                if '-v' in sys.argv: print('    ', it[j][0].strip()[:30], await t.S("(()=>{const st=window.__SPState; const d=[...document.querySelectorAll('div[class*=ask], div[class*=dlg], div[class*=Dlg], div[class*=modal]')].filter(x=>x.offsetParent).map(x=>x.className); return [st.ms, st.sheet, st.tool, st.busy, d.join(' ')]})()"))
                if new: print('   !!', name, it[j][0], '::', new[0][:260])
        print('context menu items clicked:', total)
        report(t, app + ' context menus'); await t.b.close()
asyncio.run(main())
