"""Sandpit's ribbon: every tab, every button, every drop-down's items, the layer control and the Visibility tab's switches."""
import os, asyncio, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hx import *
async def main():
    async with async_playwright() as p:
        t = await open_app(p, 'sandpit')
        t.pg.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
        t.ctx.on('page', lambda pg: asyncio.ensure_future(pg.close()))
        tabs = await t.S("window.__spRibbon.tabs()")
        n = 0; bad = 0
        for tb in tabs:
            await t.S("(x)=>window.__spRibbon.showTab(x)", tb); await t.pg.wait_for_timeout(300)
            cnt = await t.S("document.querySelectorAll('#spRb .rbTab:not([hidden]) .rbB, #spRb .rbTab:not([hidden]) .rbArr').length")
            for i in range(cnt):
                await t.S("(x)=>window.__spRibbon.showTab(x)", tb)
                info = await t.S("(i)=>{ const b=[...document.querySelectorAll('#spRb .rbTab:not([hidden]) .rbB, #spRb .rbTab:not([hidden]) .rbArr')][i]; if(!b) return null; return [b.textContent.trim().slice(0,40), b.disabled, b.classList.contains('rbArr')] }", i)
                if not info or info[1] or any(s in info[0] for s in ['New project', 'Push to', 'Open Groundwork', 'Clear all']): continue
                e0 = len(t.errs) + len(t.cons)
                await t.S("(i)=>[...document.querySelectorAll('#spRb .rbTab:not([hidden]) .rbB, #spRb .rbTab:not([hidden]) .rbArr')][i].click()", i)
                await t.pg.wait_for_timeout(250)
                if info[2]:   # a drop-down: click each of its items in turn
                    m = await t.S("[...document.querySelectorAll('#rbMenu .rbMi')].map(b=>[b.textContent.trim(), b.disabled])")
                    for j, (lab, dis) in enumerate(m):
                        if dis or 'Clear all' in lab: continue
                        await t.S("(i)=>[...document.querySelectorAll('#spRb .rbTab:not([hidden]) .rbB, #spRb .rbTab:not([hidden]) .rbArr')][i].click()", i); await t.pg.wait_for_timeout(120)
                        await t.S("(j)=>{const b=[...document.querySelectorAll('#rbMenu .rbMi')][j]; if(b) b.click()}", j); await t.pg.wait_for_timeout(250); await t.settle(40)
                        await t.pg.keyboard.press('Escape'); await t.S("window.__setTool && window.__setTool(null)")
                        n += 1
                await t.settle(40); await t.pg.keyboard.press('Escape'); await t.pg.keyboard.press('Escape'); await t.S("window.__setTool && window.__setTool(null)")
                n += 1
                new = [e for e in (t.errs + t.cons)[e0:] if 'Failed to load resource' not in e]
                if new: bad += 1; print('  !!', tb, info[0], '::', new[0][:200])
        # the layer control: open it, switch a layer off and on, lock and unlock it, colour it, add a layer, make it current
        e0 = len(t.errs)
        await t.S("window.__spRibbon.showTab('Home')"); await t.S("document.querySelector('.lyCtl').click()"); await t.pg.wait_for_timeout(200)
        for sel in ['#rbLyMenu .lyRow button.lyI:nth-of-type(1)', '#rbLyMenu .lyRow button.lyI:nth-of-type(1)', '#rbLyMenu .lyRow button.lyI:nth-of-type(2)', '#rbLyMenu .lyRow button.lyI:nth-of-type(2)', '#rbLyMenu .lyRow button.lyI:nth-of-type(3)', '#rbLyMenu .lyPal button']:
            await t.S("(s)=>{const b=document.querySelector(s); if(b) b.click()}", sel); await t.pg.wait_for_timeout(200)
        await t.S("(()=>{const b=[...document.querySelectorAll('#rbLyMenu .lyFt button')][0]; if(b) b.click()})()"); await t.pg.wait_for_timeout(400)
        print('layers:', await t.S("window.__mlApi.list().map(l=>l.name+(l.cur?'*':'')+(l.on?'':' off')+(l.lock?' lock':'')+(l.col?' '+l.col:'')).join(', ')"))
        # Ctrl+1 and the quick access buttons
        await t.pg.keyboard.press('Control+1'); await t.pg.wait_for_timeout(300)
        print('props open after Ctrl+1:', await t.S("!document.getElementById('wsPanel').classList.contains('closed')"))
        for b in range(6):
            await t.S("(i)=>{const x=[...document.querySelectorAll('#spQa .rbB')][i]; if(x && !x.disabled && !/New/.test(x.title)) x.click()}", b); await t.pg.wait_for_timeout(250); await t.pg.keyboard.press('Escape')
        print('ribbon:', n, 'buttons and items clicked,', bad, 'with errors')
        report(t, 'sandpit ribbon'); await t.b.close()
asyncio.run(main())
