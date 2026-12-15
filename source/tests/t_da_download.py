"""Development applications: a document downloaded through the panel shows its progress (MB so far, %) in the tray at the bottom right, and Download all shows the bytes too."""
import asyncio, sys, os, subprocess, socket, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hx import *
HERE = os.path.dirname(os.path.abspath(__file__))
async def main():
    s = socket.socket()
    if s.connect_ex(('127.0.0.1', 8766)) != 0: subprocess.Popen([sys.executable, os.path.join(HERE, 'damock.py'), '8766'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    s.close()
    async with async_playwright() as p:
        t = await open_app(p, 'groundwork')
        await t.pg.route('http://127.0.0.1:8766/**', lambda r: r.continue_())   # (the mock proxy is allowed through)
        await t.S("localStorage.setItem('gw.daProxy', 'http://127.0.0.1:8766')")
        await t.S("window.__wsOpenPane('das')"); await t.pg.wait_for_timeout(400)
        await t.S("document.getElementById('daFind').click()")
        for _ in range(60):
            if await t.S("document.querySelectorAll('#daList .daApp').length") >= 2: break
            await t.pg.wait_for_timeout(250)
        await t.pg.wait_for_timeout(1500)
        print('applications listed:', await t.S("document.querySelectorAll('#daList .daApp').length"))
        await t.S("(()=>{const d=document.querySelector('#daList .daApp[data-id=\"A006000001\"] details.daDocs'); d.open=true; d.dispatchEvent(new Event('toggle'))})()"); await t.pg.wait_for_timeout(500)
        # one document
        async with t.pg.expect_download(timeout=30000) as dl:
            await t.S("document.querySelector('#daList .daDoc[data-doc=\"D1\"] a[data-a=dl]').click()")
            seen = []
            for _ in range(14):
                await t.pg.wait_for_timeout(250); v = await t.S("(()=>{const r=document.querySelector('#daDlTray .daDlRow'); return r ? r.querySelector('b').textContent + ' | ' + r.querySelector('small').textContent + ' | bar ' + r.querySelector('.daDlF').style.width : ''})()")
                if v and (not seen or seen[-1] != v): seen.append(v)
        d = await dl.value; path = await d.path()
        for v in seen[:6]: print('  tray:', v)
        print('saved', d.suggested_filename, os.path.getsize(path), 'bytes; tray left open:', await t.S("!!document.getElementById('daDlTray')"))
        # Stop
        await t.S("document.querySelector('#daList .daDoc[data-doc=\"D1\"] a[data-a=dl]').click()"); await t.pg.wait_for_timeout(1000)
        await t.S("document.querySelector('#daDlTray .daDlRow button').click()"); await t.pg.wait_for_timeout(600)
        print('after Stop: tray', await t.S("!!document.getElementById('daDlTray')"), '| status:', await t.S("document.getElementById('status').textContent"))
        # the preview's Download and its loading note
        await t.S("document.querySelector('#daList .daDoc[data-doc=\"D2\"] button[data-a=prev]').click()"); await t.pg.wait_for_timeout(300)
        print('preview note:', await t.S("(()=>{const l=document.querySelector('#daPv .daPvLd'); return l ? (l.hidden ? '(hidden) ' : '') + l.textContent : 'none'})()"))
        async with t.pg.expect_download(timeout=30000) as dl2:
            await t.S("document.querySelector('#daPv [data-m=dl]').click()")
        print('preview download:', (await dl2.value).suggested_filename)
        await t.S("document.querySelector('#daPv [data-m=x]').click()")
        # Download all (zip)
        await t.S("(()=>{const b=document.querySelector('#daList .daApp[data-id=\"A006000001\"] [data-a=zip]'); b.click()})()")
        seen = []
        async with t.pg.expect_download(timeout=40000) as dl3:
            for _ in range(16):
                await t.pg.wait_for_timeout(250); v = await t.S("(()=>{const p=document.getElementById('daProgT'); return p && !document.getElementById('daProg').hidden ? p.textContent : ''})()")
                if v and (not seen or seen[-1] != v): seen.append(v)
        for v in seen[:5]: print('  panel:', v)
        print('zip:', (await dl3.value).suggested_filename)
        report(t, 'DA downloads'); await t.b.close()
asyncio.run(main())
