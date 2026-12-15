"""CAD export: DWG by default (sheet, sheet with aerial, maps ZIP, surface 3D faces), DXF when ticked."""
import asyncio, sys, os, zipfile, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hx import *
OUT = '/tmp/dwgtest'
async def grab(t, js, name):
    async with t.pg.expect_download(timeout=20000) as d:
        await t.S(js)
    dl = await d.value; p = os.path.join(OUT, name + '_' + dl.suggested_filename); await dl.save_as(p); return p
async def main():
    shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        for app in ['groundwork', 'sandpit']:
            t = await open_app(p, app)
            await t.S("(k)=>window.__layAddBg(k, true)", 'exsite' if app == 'groundwork' else 'concept'); await t.pg.wait_for_timeout(400)
            await t.S("document.querySelector('#sheetTabs .sTab[data-k=L0]').click()"); await t.pg.wait_for_timeout(800); await t.settle(120)
            print(app, 'button:', await t.S("document.getElementById('dlDxf').textContent.trim()"), '| tick:', await t.S("document.getElementById('cadDxfLbl').textContent.trim()"))
            a = await grab(t, "document.getElementById('dlDxf').click()", app + '_sheet'); print('  ', os.path.basename(a), os.path.getsize(a), open(a, 'rb').read(6), '|', await t.S("document.getElementById('status').textContent"))
            await t.S("document.getElementById('cadDxf').checked = true")
            b = await grab(t, "document.getElementById('dlDxf').click()", app + '_sheet'); print('  ', os.path.basename(b), os.path.getsize(b), open(b, 'rb').read(6))
            await t.S("document.getElementById('cadDxf').checked = false; document.getElementById('dxfAerial').checked = true")
            z = await grab(t, "document.getElementById('dlDxf').click()", app + '_aer'); print('  ', os.path.basename(z), zipfile.ZipFile(z).namelist())
            await t.S("document.getElementById('dxfAerial').checked = false; document.getElementById('mapsFmt').value = 'dwg'")
            if app == 'groundwork':
                m = await grab(t, "document.getElementById('dlMaps').click()", app + '_maps'); print('  ', os.path.basename(m), zipfile.ZipFile(m).namelist())
            else:
                c = await site_c(t); await t.S("window.__msGo ? 0 : 0")
                await t.S("document.querySelector('#sheetTabs .sTab[data-k=MS]').click()"); await t.pg.wait_for_timeout(800); await t.settle(60)
                await t.S("document.getElementById('dPad').click()"); await t.pg.wait_for_timeout(150)
                for q in [(-7, -15), (6, -15), (6, 8)]: await t.pg.mouse.click(*(await scr(t, c[0] + q[0], c[1] + q[1]))); await t.pg.wait_for_timeout(120)
                await t.pg.mouse.dblclick(*(await scr(t, c[0] - 7, c[1] + 8))); await t.pg.wait_for_timeout(800); await t.settle(60); await t.pg.keyboard.press('Escape')
                await t.pg.wait_for_timeout(1500); await t.settle(60)
                print('   pads', await t.S("window.__SPState.shapes.filter(s=>s.pad).length"), '| status:', await t.S("document.getElementById('status').textContent"))
                s = await grab(t, "window.__surfDxf(window.__SPState.surfs[0].id)", app + '_surf'); print('  ', os.path.basename(s), os.path.getsize(s), open(s, 'rb').read(6), '|', await t.S("document.getElementById('status').textContent"))
            report(t, app + ' DWG'); await t.b.close()
asyncio.run(main())
