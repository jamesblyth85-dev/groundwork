"""Every drawing tool: picked from its button, used with a gesture that suits it, then put down. Shapes made and errors recorded."""
import os, asyncio, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hx import *
TOOLS = {'svcl':'line2','svcp':'pt','xsec':'line2','pad':'poly','rwall':'line2','plb':'line2','pitpipe':'line3','catpt':'pt','qpt':'pt','catline':'line2','catcut':'line2','line':'line2','arrow':'line2','arc':'line3','dim':'line2','rect':'drag','poly':'poly','polygon':'poly','circle':'drag','imp':'poly','cat':'poly','callout':'pt2','textbox':'drag','edit':'pt','editimp':'pt','editcat':'pt','struct':'poly','editstruct':'pt','edithose':'pt','measure':'line2','fl':'line3','vz':'pt','offs':'pt','join':'pt','brk':'pt','dpave':'poly','sbnd':'line2','detailp':'drag','detail':'drag'}
IDS = {'svcl':'dSvcLine','svcp':'dSvcPt','xsec':'dXsec','pad':'dPad','rwall':'dWall','plb':'dPlb','pitpipe':'dPitPipe','catpt':'dCatPt','qpt':'dQpt','catline':'dCatLine','catcut':'dCatCut','line':'dLine','arrow':'dArrow','arc':'dArc','dim':'dDim','rect':'dRect','poly':'dPoly','polygon':'dPolygon','circle':'dCircle','imp':'dImp','cat':'dCat','callout':'addNote','textbox':'addText','edit':'dEdit','editimp':'dEditImp','editcat':'dEditCat','struct':'dStruct','editstruct':'dEditStruct','edithose':'dEditHose','measure':'dMeasure','detail':'dDetail','detailp':'dDetailP','fl':'dFl','vz':'dVz','offs':'dOffs','join':'dJoin','brk':'dBrk','dpave':'dDpave','sbnd':'dSbnd'}
async def main():
    app = sys.argv[1]
    async with async_playwright() as p:
        t = await open_app(p, app)
        t.pg.on('dialog', lambda d: asyncio.ensure_future(d.accept('2.5') if d.type == 'prompt' else d.accept()))
        c = await site_c(t)
        P = [await scr(t, c[0] + dx, c[1] + dy) for dx, dy in [(-5, -8), (5, -8), (5, 8), (-5, 8), (0, 0)]]
        out = []
        for tool, g in TOOLS.items():
            dis = await t.S("(id)=>{const b=document.getElementById(id); return !b ? 'none' : b.disabled ? 'disabled' : ''}", IDS[tool])
            if dis: out.append((tool, dis, 0, [])); continue
            n0 = await t.S("window.__SPState.shapes.length + window.__SPState.userNotes.length + ((window.__SPState.drn||{}).pits||[]).length")
            e0 = len(t.errs) + len(t.cons)
            await t.S("(id)=>document.getElementById(id).click()", IDS[tool]); await t.pg.wait_for_timeout(200)
            on = await t.S("window.__SPState.tool")
            m = t.pg.mouse
            if g == 'pt': await m.click(*P[4])
            elif g == 'pt2': await m.click(*P[4]); await t.pg.wait_for_timeout(150); await m.click(*P[1])
            elif g == 'line2': await m.click(*P[0]); await t.pg.wait_for_timeout(120); await m.dblclick(*P[2])
            elif g == 'line3': await m.click(*P[0]); await t.pg.wait_for_timeout(120); await m.click(*P[1]); await t.pg.wait_for_timeout(120); await m.dblclick(*P[2])
            elif g == 'poly':
                for q in P[:3]: await m.click(*q); await t.pg.wait_for_timeout(120)
                await m.dblclick(*P[3])
            elif g == 'drag': await m.move(*P[0]); await m.down(); await m.move(*P[2], steps=6); await m.up()
            await t.pg.wait_for_timeout(400); await t.pg.keyboard.press('Enter'); await t.pg.wait_for_timeout(200)
            await t.settle(60)
            await t.pg.keyboard.press('Escape'); await t.pg.keyboard.press('Escape'); await t.S("window.__setTool && window.__setTool(null)"); await t.pg.wait_for_timeout(150)
            n1 = await t.S("window.__SPState.shapes.length + window.__SPState.userNotes.length + ((window.__SPState.drn||{}).pits||[]).length")
            new = [e for e in (t.errs + t.cons)[e0:] if 'Failed to load resource' not in e]
            out.append((tool, 'on=' + str(on), n1 - n0, new))
            print(' ', tool, g, 'tool on:', on, 'new objects:', n1 - n0, ('ERR ' + new[0][:200]) if new else '')
        json.dump(out, open('/tmp/draw_%s.json' % app, 'w'))
        await t.pg.screenshot(path='/tmp/draw_%s.png' % app)
        report(t, app); await t.b.close()
asyncio.run(main())
