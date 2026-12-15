"""A whole job: draw some design, make the layout sheets, open each one, export everything, save the project and open it again."""
import asyncio, sys, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hx import *
async def tabs(t): return await t.S("[...document.querySelectorAll('#sheetTabs .sTab')].map(x=>x.dataset.k)")
async def click_tab(t, k):
    r = await t.S("(k)=>{const e=document.querySelector('#sheetTabs .sTab[data-k=\"'+k+'\"]'); if(!e) return null; e.scrollIntoView({block:'nearest', inline:'nearest'}); const b=e.getBoundingClientRect(); return [b.x+b.width/2,b.y+b.height/2, b.right <= innerWidth && b.left >= 0]}", k)
    if r and not r[2]: print('   (tab', k, 'is off the screen)')
    if r: await t.pg.mouse.click(r[0], r[1]); await t.pg.wait_for_timeout(600); await t.settle(120)
async def dl(t, js, label, wait=60):
    n = len(t.dl); e0 = len(t.errs) + len(t.cons)
    await t.S(js)
    for _ in range(wait * 4):
        await t.pg.wait_for_timeout(250)
        if len(t.dl) > n: break
    await t.settle(120)
    got = t.dl[n:]; out = []
    for d in got:
        p = '/tmp/dl_%s_%s' % (t.app, d.suggested_filename); await d.save_as(p); out.append((d.suggested_filename, os.path.getsize(p)))
    new = [e for e in (t.errs + t.cons)[e0:] if 'Failed to load resource' not in e]
    st = (await t.S("document.getElementById('status').textContent"))[:160]
    print('  ', label, '->', out if out else 'NO DOWNLOAD', ('ERR ' + new[0][:200]) if new else '', '' if out else '| status: ' + st)
    return out
async def main():
    app = sys.argv[1]
    async with async_playwright() as p:
        t = await open_app(p, app)
        t.pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        pops = []; t.ctx.on('page', lambda pg: (pops.append(pg), None))
        c = await site_c(t)
        P = lambda dx, dy: scr(t, c[0] + dx, c[1] + dy)
        m = t.pg.mouse
        # a little design: a catchment to a point, a pad, pits and pipes, a polyline and a callout
        async def tool(tid, pts, dbl=True):
            await t.S("(i)=>document.getElementById(i).click()", tid); await t.pg.wait_for_timeout(150)
            for i, q in enumerate(pts):
                xy = await P(*q)
                if dbl and i == len(pts) - 1 and len(pts) > 1: await m.dblclick(*xy)
                else: await m.click(*xy)
                await t.pg.wait_for_timeout(150)
            await t.settle(90); await t.pg.keyboard.press('Escape'); await t.S("window.__setTool && window.__setTool(null)")
        await tool('dCatPt', [(0, -15)])
        await tool('dPad', [(-6, -6), (6, -6), (6, 6), (-6, 6)])
        await tool('dPitPipe', [(-6, 12), (0, 0), (2, -18)])
        await tool('dPoly', [(-8, -10), (8, -10), (8, 10)])
        print(app, 'objects:', await t.S("({shapes: window.__SPState.shapes.length, pits: (window.__SPState.drn||{pits:[]}).pits.length, pipes: (window.__SPState.drn||{pipes:[]}).pipes.length})"))
        # the layout sheets
        if app == 'groundwork':
            await t.S("window.__wsOpenPane('gplans')"); await t.pg.wait_for_timeout(600)
            n = await t.S("(()=>{const p=document.querySelector('.wsPane[data-k=gplans]'); let n=0; for(const c of p.querySelectorAll('input[type=checkbox]')) if(!c.checked && !c.disabled){ c.click(); n++; } return n})()")
            await t.pg.wait_for_timeout(800); await t.settle(120)
        else:
            for k in ['concept', 'drain', 'extc', 'earth', 'prsite']:
                await t.S("(k)=>{ try { window.__layAddBg && window.__layAddBg(k, true) } catch(e) { console.error(e) } }", k)
            await t.pg.wait_for_timeout(800); await t.settle(120)
        T = [k for k in await tabs(t) if k]; print('  sheet tabs:', T)
        await t.pg.screenshot(path='/tmp/flow_tabs_%s.png' % app)
        for k in T:
            await click_tab(t, k)
            st = await t.S("(()=>{const s=window.__SPState; return [s.ms, s.lay, s.sheet, !!document.querySelector('#plan svg')]})()")
            print('   tab', k, st, 'errors so far', len(t.errs) + len([c for c in t.cons if 'Failed to load' not in c]))
            if k != 'MS':
                await dl(t, "document.getElementById('dlJpg').click()", 'JPG ' + k)
                await dl(t, "document.getElementById('dlDxf').click()", 'DXF ' + k)
        await dl(t, "document.getElementById('dlPdf').click()", 'PDF (all sheets)', 120)
        if not await t.S("document.getElementById('dDrnXls').disabled"): await dl(t, "document.getElementById('dDrnXls').click()", 'drainage calcs XLSX')
        if not await t.S("document.getElementById('dDrnXml').disabled"): await dl(t, "document.getElementById('dDrnXml').click()", 'DRAINS XML')
        if await t.S("!!document.getElementById('dDrnLxml') && !document.getElementById('dDrnLxml').disabled"): await dl(t, "document.getElementById('dDrnLxml').click()", 'LandXML')
        saved = await dl(t, "document.getElementById('saveSet').click()", 'save project')
        before = await t.S("JSON.stringify({sh: window.__SPState.shapes.length, lay: window.__SPState.layouts.length, pits: (window.__SPState.drn||{pits:[]}).pits.length, addr: window.__SPState.model.rec.address})")
        report(t, app + ' first page')
        await t.b.close()
        # a new page: open the saved project
        if saved:
            t2 = await open_app(p, app, site=False)
            t2.pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
            async with t2.pg.expect_file_chooser() as fc:
                await t2.S("document.getElementById('loadSet').click()")
            ch = await fc.value; await ch.set_files('/tmp/dl_%s_%s' % (app, saved[0][0]))
            for _ in range(120):
                await t2.pg.wait_for_timeout(500)
                if await t2.S("!!(window.__SPState && window.__SPState.model)"): break
            await t2.settle(120)
            after = await t2.S("JSON.stringify({sh: window.__SPState.shapes.length, lay: window.__SPState.layouts.length, pits: (window.__SPState.drn||{pits:[]}).pits.length, addr: window.__SPState.model && window.__SPState.model.rec.address})")
            print('  saved:', before); print('  loaded:', after, 'SAME' if before == after else 'DIFFERENT')
            report(t2, app + ' reopened'); await t2.b.close()
asyncio.run(main())
