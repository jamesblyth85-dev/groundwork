"""Development applications: the keyword and application types in the search panel narrow what is found (before locating and listing documents)."""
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
        async def run(kw, types, label):
            await t.S("([kw, ty])=>{ document.getElementById('daQKw').value = kw; for (const b of document.querySelectorAll('#daQTy [data-qt]')) b.classList.toggle('on', ty.includes(b.dataset.qt)); document.getElementById('daFind').click(); }", [kw, types])
            await t.pg.wait_for_timeout(2500); await t.settle(30)
            ids = await t.S("[...document.querySelectorAll('#daList .daApp')].map(a=>a.dataset.id.slice(-1))")
            print(label.ljust(28), 'apps', ids, '|', await t.S("document.getElementById('daStatus').textContent"))
        await run('', [], 'everything')
        await run('', ['mcu'], 'MCU')
        await run('', ['rol', 'opw'], 'ROL + OPW')
        await run('', ['bw'], 'building work')
        await run('', ['oth'], 'other')
        await run('childcare', [], 'keyword childcare')
        await run('smith', ['opw'], 'smith + OPW')
        await run('"jones st"', [], 'phrase "jones st"')
        await run('zzz', [], 'no match')
        # Enter in the keyword box searches
        await t.S("document.getElementById('daQKw').value='brown'; for (const b of document.querySelectorAll('#daQTy .on')) b.classList.remove('on')"); await t.pg.focus('#daQKw'); await t.pg.keyboard.press('Enter'); await t.pg.wait_for_timeout(2500)
        print('Enter in keyword box'.ljust(28), 'apps', await t.S("[...document.querySelectorAll('#daList .daApp')].map(a=>a.dataset.id.slice(-1))"))
        await t.pg.screenshot(path='/tmp/da_panel.png', clip={'x': 80, 'y': 140, 'width': 380, 'height': 560})
        report(t, 'DA search keyword and types'); await t.b.close()
asyncio.run(main())
