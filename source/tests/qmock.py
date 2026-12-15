"""A synthetic Queensland site that answers the state's ArcGIS services the way the real ones do, so the
real Groundwork / Sandpit code can be tested offline.

The site: a grid of lots on streets in MGA zone 56 (GDA2020), a valley running down the middle (so flow arrows and
catchments have somewhere to go), buildings on the lots, an easement along the back of the subject lot.
Subject: 12 SMITH ST, BARDON (lot 12 on RP900001)."""
import os, json, math, io, re, urllib.parse
from pyproj import Transformer
from PIL import Image, ImageDraw

E0, N0 = 496000.0, 6961000.0          # the middle of the site (MGA 56)
WK = 7856
LOT_W, LOT_D, ROAD = 18.0, 40.0, 20.0
COLS, ROWS = 9, 4                     # lots across, blocks down (each block: two rows of lots back to back)
_tf = {}
def tf(a, b):
    k = (a, b)
    if k not in _tf: _tf[k] = Transformer.from_crs(a, b, always_xy=True)
    return _tf[k]
def to_ll(x, y): return tf(WK, 4326).transform(x, y)
def from_ll(lon, lat): return tf(4326, WK).transform(lon, lat)
def conv(pt, sr):
    if sr in (None, WK, '7856'): return pt
    return list(tf(WK, int(sr)).transform(pt[0], pt[1]))

# ---- the lots: blocks of two rows of lots back to back, a street above and below each block
LOTS, STREETS, ADDRS = [], [], []
NAMES = ['SMITH', 'JONES', 'BROWN', 'TAYLOR', 'WHITE']
n = 0
for b in range(ROWS):
    y_top = N0 + 60 - b * (2 * LOT_D + ROAD)            # the north edge of block b
    STREETS.append(('%s ST' % NAMES[b], y_top + ROAD / 2))
    for row in range(2):
        for c in range(COLS):
            n += 1
            x0 = E0 - COLS * LOT_W / 2 + c * LOT_W
            y1 = y_top - row * LOT_D; y0 = y1 - LOT_D
            ring = [[x0, y0], [x0, y1], [x0 + LOT_W, y1], [x0 + LOT_W, y0], [x0, y0]]
            lp = '%dRP900001' % n
            street = NAMES[b] if row == 0 else NAMES[b + 1]
            LOTS.append({'lotplan': lp, 'ring': ring, 'num': n, 'street': street})
            ADDRS.append({'address': '%d %s ST, BARDON' % (n, street), 'lotplan': lp, 'street_number': str(n), 'street_name': street, 'street_type': 'ST',
                          'locality': 'BARDON', 'unit_number': None, 'address_status': 'P', 'pt': [x0 + LOT_W / 2, y0 + LOT_D / 2]})
STREETS.append(('%s ST' % NAMES[ROWS], N0 + 60 - ROWS * (2 * LOT_D + ROAD) + ROAD / 2))
SUBJ = next(l for l in LOTS if l['num'] == 14)
SUBJECT_ADDRESS = ADDRS[13]['address']

def bld_of(l):   # a house on each lot, set back 6 m from the street
    (x0, y0), (_, y1) = l['ring'][0], l['ring'][1]
    front_top = abs(y1 - next(s[1] for s in STREETS if s[0].startswith(l['street']))) < abs(y0 - next(s[1] for s in STREETS if s[0].startswith(l['street'])))
    if front_top: by1 = y1 - 6; by0 = by1 - 14
    else: by0 = y0 + 6; by1 = by0 + 14
    return [[x0 + 3, by0], [x0 + 3, by1], [x0 + LOT_W - 3, by1], [x0 + LOT_W - 3, by0], [x0 + 3, by0]]

# ---- the ground: a valley down the middle (x = E0) falling to the south, and contours every metre
def z_at(x, y): return 40 + 0.05 * (y - N0) + 0.004 * (x - E0) ** 2
CONTS = {}
for i, c in enumerate(range(20, 80)):
    pts = []
    for k in range(-60, 61):
        dx = k * 3.0                                    # along the valley's cross-section
        y = N0 + (c - 40 - 0.004 * dx * dx) / 0.05
        pts.append([E0 + dx, y])
    pts = [p for p in pts if abs(p[1] - N0) < 600]
    if len(pts) > 1: CONTS[i + 1] = (c, pts)

def bbox_of(pts): xs = [p[0] for p in pts]; ys = [p[1] for p in pts]; return min(xs), min(ys), max(xs), max(ys)
def hits(b, q): return not (b[2] < q[0] or b[0] > q[2] or b[3] < q[1] or b[1] > q[3])
def in_ring(p, r):
    x, y = p; c = False
    for i in range(len(r) - 1):
        (x1, y1), (x2, y2) = r[i], r[i + 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c

def query_box(P):
    g = P.get('geometry')
    if not g: return None, None
    try: g = json.loads(g)
    except Exception:
        try: v = [float(t) for t in g.split(',')]; g = {'xmin': v[0], 'ymin': v[1], 'xmax': v[2], 'ymax': v[3]}
        except Exception: return None, None
    sr = P.get('inSR') or (g.get('spatialReference') or {}).get('wkid') or WK
    if 'xmin' in g:
        a = conv_in([g['xmin'], g['ymin']], sr); b = conv_in([g['xmax'], g['ymax']], sr)
        return (min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])), None
    if 'x' in g:
        p = conv_in([g['x'], g['y']], sr); return (p[0] - 1, p[1] - 1, p[0] + 1, p[1] + 1), p
    if 'rings' in g or 'paths' in g:
        pts = [conv_in(q, sr) for r in (g.get('rings') or g.get('paths')) for q in r]; return bbox_of(pts), None
    return None, None
def conv_in(pt, sr):
    sr = int(sr)
    if sr == WK: return pt
    return list(tf(sr, WK).transform(pt[0], pt[1]))

def feats_json(feats, P, gtype):
    sr = P.get('outSR'); sr = int(json.loads(sr)['wkid']) if sr and sr.startswith('{') else (int(sr) if sr else WK)
    out = []
    for a, geom in feats:
        f = {'attributes': a}
        if P.get('returnGeometry', 'true') != 'false' and geom is not None:
            if gtype == 'polygon': f['geometry'] = {'rings': [[conv(p, sr) for p in r] for r in geom]}
            elif gtype == 'polyline': f['geometry'] = {'paths': [[conv(p, sr) for p in r] for r in geom]}
            else: f['geometry'] = dict(zip(('x', 'y'), conv(geom, sr)))
        out.append(f)
    return {'features': out, 'geometryType': {'polygon': 'esriGeometryPolygon', 'polyline': 'esriGeometryPolyline', 'point': 'esriGeometryPoint'}[gtype], 'spatialReference': {'wkid': sr}, 'exceededTransferLimit': False}

def where_match(w, a):
    if not w or w.strip() == '1=1': return True
    m = re.search(r"lotplan\s*=\s*'([^']+)'", w, re.I)
    if m and 'street' not in w: return a.get('lotplan') == m.group(1)
    m = re.search(r"lotplan\s+IN\s*\(([^)]*)\)", w, re.I)
    if m: return a.get('lotplan') in re.findall(r"'([^']+)'", m.group(1))
    num = re.search(r"UPPER\(street_number\)='([^']*)'", w); name = re.search(r"UPPER\(street_name\) LIKE '([^'%]*)%'", w)
    if num or name:
        ok = True
        if num: ok = ok and str(a.get('street_number', '')).upper() == num.group(1)
        if name: ok = ok and str(a.get('street_name', '')).upper().startswith(name.group(1))
        return ok
    m = re.search(r"UPPER\(address\) LIKE '([^']*)'", w)
    if m: return str(a.get('address', '')).upper().startswith(m.group(1).rstrip('%'))
    return True

def png(w, h, seed=0):
    w = max(1, min(int(w), 4096)); h = max(1, min(int(h), 4096))
    im = Image.new('RGB', (w, h), (118, 140, 96)); d = ImageDraw.Draw(im)
    for i in range(0, w, 37): d.line([(i, 0), (i, h)], fill=(126, 148, 104))
    for j in range(0, h, 41): d.line([(0, j), (w, j)], fill=(110, 132, 90))
    b = io.BytesIO(); im.save(b, 'JPEG', quality=70); return b.getvalue()

def answer(url, method='GET', body=None):
    """(status, content_type, bytes) for a request, or None to say 'not ours: refuse it'."""
    u = urllib.parse.urlparse(url); P = dict(urllib.parse.parse_qsl(u.query))
    if body and method == 'POST':
        try: P.update(dict(urllib.parse.parse_qsl(body.decode() if isinstance(body, bytes) else body)))
        except Exception: pass
    path = u.path
    J = lambda o: (200, 'application/json', json.dumps(o).encode())
    if '/exportImage' in path:
        sz = P.get('size', '512,512').split(','); return 200, 'image/jpeg', png(sz[0], sz[1])
    if '/tile/' in path: return 200, 'image/jpeg', png(256, 256)
    if 'spatial-img.information.qld.gov.au' in u.netloc and path.endswith('/query'):
        return J({'features': [{'attributes': {'OBJECTID': 1, 'name': 'Brisbane 2024 10cm', 'year': 2024, 'capture_start': 1714521600000, 'res': 10, 'resolution': 0.1, 'Shape_Area': 1e9, 'acqdate': 1714521600000}},
                               {'attributes': {'OBJECTID': 2, 'name': 'Brisbane 2021 15cm', 'year': 2021, 'capture_start': 1620000000000, 'res': 15, 'resolution': 0.15, 'Shape_Area': 1e9, 'acqdate': 1620000000000}}]})
    if 'information.qld.gov.au' not in u.netloc:
        return None
    if not path.endswith('/query'):
        return J({'currentVersion': 11, 'fields': [], 'geometryType': 'esriGeometryPolygon', 'maxRecordCount': 2000, 'objectIdField': 'objectid'})
    box, pt = query_box(P)
    lay = path.split('/')[-2]
    w = P.get('where', '')
    if 'QSCF_LandParcelPropertyFramework' in path:
        if lay == '0':
            fs = [({k: v for k, v in a.items() if k != 'pt'} | {'latitude': to_ll(*a['pt'])[1], 'longitude': to_ll(*a['pt'])[0]}, a['pt']) for a in ADDRS if where_match(w, a) and (box is None or hits(bbox_of([a['pt']]), box))]
            return J(feats_json(fs, P, 'point'))
        if lay == '120':
            fs = []
            for l in LOTS:
                a = {'lotplan': l['lotplan'], 'statedarea': LOT_W * LOT_D, 'tenure': 'FH', 'locality': 'BARDON', 'lga': 'BRISBANE CITY', 'objectid': l['num'], 'lot': str(l['num']), 'plan': 'RP900001', 'parcel_typ': 'Lot Type Parcel', 'cover_typ': 'Base'}
                if not where_match(w, a): continue
                if pt is not None and not in_ring(pt, l['ring']): continue
                if box is not None and not hits(bbox_of(l['ring']), box): continue
                fs.append((a, [l['ring']]))
            if P.get('returnCountOnly') == 'true': return J({'count': len(fs)})
            return J(feats_json(fs, P, 'polygon'))
        if lay == '130':
            r = SUBJ['ring']; x0, y0 = r[0]; ring = [[x0, y0], [x0, y0 + 3], [x0 + LOT_W, y0 + 3], [x0 + LOT_W, y0], [x0, y0]]
            fs = [({'lotplan': 'EMT A RP900001', 'parcel_typ': 'Easement'}, [ring])] if box is None or hits(bbox_of(ring), box) else []
            return J(feats_json(fs, P, 'polygon'))
        if lay == '145':   # road parcels
            fs = []
            for i, (nm, y) in enumerate(STREETS):
                ring = [[E0 - 400, y - ROAD / 2], [E0 - 400, y + ROAD / 2], [E0 + 400, y + ROAD / 2], [E0 + 400, y - ROAD / 2], [E0 - 400, y - ROAD / 2]]
                if box is None or hits(bbox_of(ring), box): fs.append(({'objectid': 900 + i, 'lotplan': None, 'parcel_typ': 'Road Type Parcel'}, [ring]))
            return J(feats_json(fs, P, 'polygon'))
        return J({'features': []})
    if 'Contours' in path:
        ids = [k for k, (c, pts) in CONTS.items() if box is None or hits(bbox_of(pts), box)]
        if P.get('outStatistics'): return J({'features': [{'attributes': {'objectid': k, 'n': 1}} for k in ids]})
        if P.get('returnIdsOnly') == 'true': return J({'objectIdFieldName': 'objectid', 'objectIds': ids})
        if P.get('objectIds'):
            if P.get('f') == 'pbf': return J({'error': 'no pbf here'})
            want = [int(t) for t in P['objectIds'].split(',') if t]
            return J(feats_json([({'objectid': k, 'elevation_m': CONTS[k][0]}, [CONTS[k][1]]) for k in want if k in CONTS], P, 'polyline'))
        return J(feats_json([({'objectid': k, 'elevation_m': CONTS[k][0]}, [CONTS[k][1]]) for k in ids], P, 'polyline'))
    if 'RoadsAndTracks' in path:
        fs = [({'objectid': i + 1, 'name': nm, 'street_name': nm, 'road_name': nm, 'roadname': nm}, [[[E0 - 400, y], [E0 + 400, y]]]) for i, (nm, y) in enumerate(STREETS) if box is None or hits((E0 - 400, y - 1, E0 + 400, y + 1), box)]
        return J(feats_json(fs, P, 'polyline'))
    if 'BuildingsAndSettlements' in path:
        fs = [({'objectid': l['num']}, [bld_of(l)]) for l in LOTS if box is None or hits(bbox_of(l['ring']), box)]
        return J(feats_json(fs, P, 'polygon'))
    return J({'features': []})
