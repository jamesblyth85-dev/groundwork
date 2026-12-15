"""Development applications: a search over 5 km asks first; Cancel and refine stops it, Search anyway goes ahead; over 20 km is refused."""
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
        await t.pg.route('http://127.0.0.1:8766/**', lambda r: r.continue_())
        await t.S("localStorage.setItem('gw.daProxy', 'http://127.0.0.1:8766')"); await t.S("window.__wsOpenPane('das')"); await t.pg.wait_for_timeout(300)
        msg = lambda: t.S("(()=>{const e=document.querySelector('#detDA .daMsg, #daSay, #detDA .daStatus'); return e ? e.textContent : ''})()")
        apps = lambda: t.S("document.querySelectorAll('#daList .daApp').length")
        await t.S("document.getElementById('daRadius').value='25000'; document.getElementById('daFind').click()"); await t.pg.wait_for_timeout(500)
        print('25 km: dialog', await t.S("!!document.getElementById('daDlg')"), '| apps', await apps())
        await t.S("document.getElementById('daRadius').value='12000'; document.getElementById('daFind').click()"); await t.pg.wait_for_timeout(500)
        print('12 km dialog text:', (await t.S("document.querySelector('#daDlg .daDlgBox') ? document.querySelector('#daDlg .daDlgBox').innerText : 'NONE'")).replace('\n', ' / ')[:420])
        await t.S("document.querySelector('#daDlg .daDlgFt [data-k=no]').click()"); await t.pg.wait_for_timeout(800)
        print('after Cancel and refine: dialog', await t.S("!!document.getElementById('daDlg')"), '| apps', await apps(), '| radius box focused', await t.S("document.activeElement.id"))
        await t.S("document.getElementById('daFind').click()"); await t.pg.wait_for_timeout(400)
        await t.S("document.querySelector('#daDlg [data-k=go]').click()")
        for _ in range(40):
            if await apps() >= 2: break
            await t.pg.wait_for_timeout(250)
        print('after Search anyway: apps', await apps())
        await t.S("document.getElementById('daRadius').value='3000'; document.getElementById('daFind').click()"); await t.pg.wait_for_timeout(1500)
        print('3 km: dialog', await t.S("!!document.getElementById('daDlg')"), '| apps', await apps())
        report(t, 'DA big search'); await t.b.close()
asyncio.run(main())
