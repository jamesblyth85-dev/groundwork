"""Every panel: opened, then every button in it clicked, every tick box toggled (and back) and every drop-down run through
its choices. Errors recorded against the control; downloads and new windows counted."""
import os, asyncio, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hx import *
SKIP = ['New project', 'Start new', 'Push to', 'Open in Groundwork', 'Open in Sandpit', 'Remove', 'Delete', 'Clear all', 'Reset', 'BYDA', 'Lodge', 'Stop downloading']
async def main():
    app = sys.argv[1]
    async with async_playwright() as p:
        t = await open_app(p, app)
        t.pg.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
        pops = []; t.ctx.on('page', lambda pg: (pops.append(pg.url), asyncio.ensure_future(pg.close())))
        keys = await t.S("Object.keys(window.__wsPanelKeys || {}).length ? Object.keys(window.__wsPanelKeys) : [...document.querySelectorAll('.wsPane')].map(p=>p.dataset.k)")
        log = []
        for k in keys:
            if k in ('manual', 'about', 'sources'): continue
            await t.S("(k)=>window.__wsOpenPane && window.__wsOpenPane(k)", k); await t.pg.wait_for_timeout(500); await t.settle(30)
            ctl = await t.S("""(k)=>{ const p=document.querySelector('.wsPane[data-k="'+k+'"]'); if(!p) return []; const out=[];
              p.querySelectorAll('button, input[type=checkbox], select').forEach((e,i)=>{ if(!e.offsetParent) return; e.dataset.auditI=k+'-'+i; out.push([k+'-'+i, e.tagName, e.type||'', (e.textContent||e.title||e.id||'').trim().slice(0,60), e.disabled]); }); return out; }""", k)
            for cid, tag, typ, lab, dis in ctl:
                if dis or any(s.lower() in lab.lower() for s in SKIP): continue
                e0 = len(t.errs) + len(t.cons); d0 = len(t.dl)
                try:
                    if tag == 'SELECT':
                        n = await t.S("(c)=>{const e=document.querySelector('[data-audit-i=\"'+c+'\"]'); return e? e.options.length:0}", cid)
                        for oi in range(min(n, 8)):
                            await t.S("([c,i])=>{const e=document.querySelector('[data-audit-i=\"'+c+'\"]'); if(!e||e.disabled) return; e.selectedIndex=i; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}))}", [cid, oi])
                            await t.pg.wait_for_timeout(150); await t.settle(40)
                        await t.S("(c)=>{const e=document.querySelector('[data-audit-i=\"'+c+'\"]'); if(!e) return; e.selectedIndex=0; e.dispatchEvent(new Event('change',{bubbles:true}))}", cid)
                    elif typ == 'checkbox':
                        for _ in range(2):
                            await t.S("(c)=>{const e=document.querySelector('[data-audit-i=\"'+c+'\"]'); if(e && !e.disabled) e.click()}", cid); await t.pg.wait_for_timeout(150); await t.settle(40)
                    else:
                        await t.S("(c)=>{const e=document.querySelector('[data-audit-i=\"'+c+'\"]'); if(e && !e.disabled) e.click()}", cid); await t.pg.wait_for_timeout(300); await t.settle(60)
                except Exception as ex:
                    t.errs.append('harness: ' + str(ex)[:200])
                for _ in range(2): await t.pg.keyboard.press('Escape'); await t.pg.wait_for_timeout(60)
                await t.S("(k)=>window.__wsOpenPane && window.__wsOpenPane(k)", k); await t.pg.wait_for_timeout(120)
                new = [e for e in (t.errs + t.cons)[e0:] if 'Failed to load resource' not in e]
                log.append({'pane': k, 'ctl': lab, 'tag': tag, 'errs': new, 'downloads': len(t.dl) - d0})
                if new: print('  !!', k, '|', lab, '::', new[0][:240])
        json.dump(log, open('/tmp/panes_%s.json' % app, 'w'), indent=1)
        print(app, len(log), 'controls;', sum(1 for x in log if x['errs']), 'with errors;', len(t.dl), 'downloads;', len(pops), 'new windows')
        for d in t.dl[:40]: print('   download:', d.suggested_filename)
        report(t, app); await t.b.close()
asyncio.run(main())
