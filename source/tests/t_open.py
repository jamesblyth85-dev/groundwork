import os, asyncio, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hx import *
async def main():
    async with async_playwright() as p:
        for app in ['groundwork', 'sandpit']:
            t = await open_app(p, app)
            st = await t.S("(()=>{const s=window.__SPState, m=s.model; return m ? [m.rec && m.rec.address, m.subject && m.subject.lotplan, (m.lots||[]).length, (m.buildings||[]).length, m.cont && m.cont.feats && m.cont.feats.length, (m.easements||[]).length, (m.roads||[]).length, s.ms] : null})()")
            print(app, st, 'status:', (await t.S("document.getElementById('status').textContent"))[:150])
            await t.pg.screenshot(path='/tmp/open_%s.png' % app)
            print(' refused:', sorted(set(t.refused))[:20])
            report(t, app); await t.b.close()
asyncio.run(main())
