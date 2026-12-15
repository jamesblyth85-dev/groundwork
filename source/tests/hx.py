"""Test harness: open a built Groundwork or Sandpit page against the synthetic site (qmock), past the password screen."""
import os, asyncio, json, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qmock
from playwright.async_api import async_playwright

DIST = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'dist')
import subprocess, socket
def _serve():
    s = socket.socket()
    if s.connect_ex(('127.0.0.1', 8765)) != 0:
        subprocess.Popen(['python3', '-m', 'http.server', '8765', '--bind', '127.0.0.1'], cwd=DIST, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    s.close()
PASS = "try{window.showSaveFilePicker=undefined;window.showOpenFilePicker=undefined;}catch(e){} try{sessionStorage.setItem('pwOk_Groundwork','1');sessionStorage.setItem('pwOk_Sandpit','1')}catch(e){}"

class T:
    pass

async def open_app(p, app='groundwork', vw=1600, vh=950, site=True, gate=False):
    t = T(); t.app = app
    t.b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
    t.ctx = await t.b.new_context(viewport={'width': vw, 'height': vh}, accept_downloads=True)
    if not gate: await t.ctx.add_init_script(PASS)
    t.pg = await t.ctx.new_page(); t.errs = []; t.cons = []; t.refused = []; t.dl = []
    t.pg.on('pageerror', lambda e: t.errs.append('pageerror: ' + str(e) + ' @ ' + ' | '.join(l.strip() for l in (getattr(e, 'stack', '') or '').split('\n')[1:4])))
    t.pg.on('console', lambda m: t.cons.append(m.type + ': ' + m.text) if m.type in ('error',) else None)
    t.pg.on('download', lambda d: t.dl.append(d))
    async def route(r):
        u = r.request.url
        if u.startswith(('file:', 'data:', 'blob:', 'http://127.0.0.1:8765')): return await r.continue_()
        try: a = qmock.answer(u, r.request.method, r.request.post_data_buffer)
        except Exception as e: a = (500, 'text/plain', str(e).encode()); t.errs.append('mock: ' + u[:120] + ' ' + str(e))
        if a is None: t.refused.append(u.split('?')[0]); return await r.fulfill(status=404, body=b'')
        await r.fulfill(status=a[0], body=a[2], headers={'Content-Type': a[1], 'Access-Control-Allow-Origin': '*'})
    await t.pg.route('**/*', route)
    _serve(); await t.pg.goto('http://127.0.0.1:8765/%s/index.html' % app); await t.pg.wait_for_timeout(1200)
    t.S = lambda js, *a: t.pg.evaluate(js, *a)
    async def settle(limit=60):
        t0 = time.time()
        while time.time() - t0 < limit:
            busy = await t.S("(()=>{const s=window.__SPState; const l=document.getElementById('loading'); return !!(s&&s.busy) || !!(l&&l.classList.contains('on'))})()")
            if not busy: await t.pg.wait_for_timeout(400); busy = await t.S("(()=>{const s=window.__SPState; const l=document.getElementById('loading'); return !!(s&&s.busy) || !!(l&&l.classList.contains('on'))})()")
            if not busy: return True
            await t.pg.wait_for_timeout(300)
        return False
    t.settle = settle
    if site:
        await t.S("document.getElementById('addr').value = %s" % json.dumps(qmock.SUBJECT_ADDRESS))
        await t.S("document.getElementById('go').click()")
        for _ in range(120):
            await t.pg.wait_for_timeout(500)
            if await t.S("!!(window.__SPState && window.__SPState.model)"): break
        await settle(90)
    return t

def report(t, label=''):
    errs = t.errs + [c for c in t.cons if 'Failed to load resource' not in c]
    print(('[%s] ' % label if label else '') + ('OK' if not errs else 'ERRORS %d' % len(errs)))
    for e in errs[:12]: print('   ', e[:300])
    return errs

SCRG = """(([E, N]) => { const m = window.__SPState.model, svg = document.querySelector('#plan svg'), tf = SP.makeTransform(m.plan), q = tf(E, N), pt = svg.createSVGPoint(); pt.x = q[0]; pt.y = q[1]; const r = pt.matrixTransform(svg.getScreenCTM()); return [r.x, r.y]; })"""
async def scr(t, E, N): return await t.S(SCRG, [E, N])
async def site_c(t): return await t.S("(()=>{const r=window.__SPState.model.subject.rings[0]; let x=0,y=0; for(const p of r){x+=p[0];y+=p[1]} return [x/r.length,y/r.length]})()")
