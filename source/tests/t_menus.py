"""Every menu item (and sub-menu item) of the menu bar, clicked one after another; errors recorded against the item."""
import os, asyncio, sys, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hx import *
SKIP = ['Start new project', 'Push to', 'Open in Groundwork', 'Open Groundwork', 'Open Sandpit', 'Search tools and settings']

async def items_of(t, mi, path):
    # open top menu mi, follow the sub path (labels), return the labels at that level and whether each has a sub
    await t.S("document.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))")
    await t.S("(i)=>document.querySelectorAll('#wsMenu .wsMb')[i].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))", mi)
    for lab in path:
        ok = await t.S("""(lab)=>{ const L=[...document.querySelectorAll('.wsMd')]; const m=L[L.length-1]; const r=[...m.querySelectorAll('.wsMi')].find(x=>x.querySelector('.lb').textContent===lab); if(!r) return false; r.dispatchEvent(new PointerEvent('pointerenter')); return true; }""", lab)
        if not ok: return None
    return await t.S("""()=>{ const L=[...document.querySelectorAll('.wsMd')]; const m=L[L.length-1]; return [...m.querySelectorAll('.wsMi')].map(x=>[x.querySelector('.lb').textContent, x.classList.contains('hasSub'), x.classList.contains('dis')]); }""")

async def click_item(t, mi, path, lab):
    its = await items_of(t, mi, path)
    if its is None: return 'path gone'
    ok = await t.S("""(lab)=>{ const L=[...document.querySelectorAll('.wsMd')]; const m=L[L.length-1]; const r=[...m.querySelectorAll('.wsMi')].find(x=>x.querySelector('.lb').textContent===lab); if(!r) return false; r.click(); return true; }""", lab)
    return 'ok' if ok else 'item gone'

async def crawl(t, log, depth_max=2):
    names = await t.S("[...document.querySelectorAll('#wsMenu .wsMb')].map(b=>b.textContent)")
    for mi, mname in enumerate(names):
        stack = [[]]
        while stack:
            path = stack.pop()
            its = await items_of(t, mi, path)
            await t.S("document.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))")
            if not its: continue
            for lab, sub, dis in its:
                if dis or any(s in lab for s in SKIP): continue
                if sub:
                    if len(path) < depth_max: stack.append(path + [lab])
                    continue
                n0 = len(t.errs) + len(t.cons)
                r = await click_item(t, mi, path, lab)
                await t.pg.wait_for_timeout(250); await t.settle(40)
                for _ in range(2): await t.pg.keyboard.press('Escape'); await t.pg.wait_for_timeout(80)
                # close stray popups/windows the item opened
                await t.S("for (const s of ['.wsMd','#ctxMenu']) for (const e of document.querySelectorAll(s)) if(e.classList) e.classList.remove('on')")
                new = (t.errs + t.cons)[n0:]
                new = [e for e in new if 'Failed to load resource' not in e]
                log.append({'menu': ' > '.join([mname] + path + [lab]), 'res': r, 'errs': new})
                if new: print('  !!', mname, path, lab, '::', new[0][:220])

async def main():
    app = sys.argv[1]
    async with async_playwright() as p:
        t = await open_app(p, app)
        t.pg.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
        t.pg.on('filechooser', lambda fc: None)
        log = []
        await crawl(t, log)
        json.dump(log, open('/tmp/menus_%s.json' % app, 'w'), indent=1)
        print(app, len(log), 'items clicked;', sum(1 for x in log if x['errs']), 'with errors')
        report(t, app); await t.b.close()
asyncio.run(main())
