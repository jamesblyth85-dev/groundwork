"""A stand-in for the Development.i proxy: two applications near the site, one with a 6 MB document that comes slowly (for the download progress)."""
import json, time, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
BIG = 6 * 1048576
APPS = [{'ramId': 'A006000001', 'description': '12 JONES ST BARDON QLD 4065 - Material Change of Use - Test Pty Ltd', 'applicationType': 'Material Change of Use', 'dateReceived': 1767225600000, 'progress': 'Decided', 'stage': 'Approved', 'category': 'development', 'useLevel1': 'Residential', 'useLevel2': 'Dual occupancy'},
        {'ramId': 'A006000002', 'description': '16 JONES ST BARDON QLD 4065 - Reconfiguring a Lot - Someone', 'applicationType': 'Reconfiguring a Lot', 'dateReceived': 1764547200000, 'progress': 'In progress', 'stage': 'Assessment', 'category': 'development'},
        {'ramId': 'A006000003', 'description': '20 SMITH ST BARDON QLD 4065 - Operational Work - Civil Co', 'applicationType': 'Operational Work', 'dateReceived': 1760000000000, 'progress': 'Decided', 'stage': 'Approved', 'category': 'development', 'useLevel1': 'Earthworks'},
        {'ramId': 'A006000004', 'description': '22 SMITH ST BARDON QLD 4065 - Material Change of Use;Building Work - Childcare Pty Ltd', 'applicationType': 'Material Change of Use;Building Work', 'dateReceived': 1755000000000, 'progress': 'Decided', 'stage': 'Approved', 'category': 'development', 'useLevel1': 'Community', 'useLevel2': 'Childcare centre'},
        {'ramId': 'A006000005', 'description': '5 BROWN ST BARDON QLD 4065 - Change to Existing Approval - Owner', 'applicationType': 'Change to Existing Approval', 'dateReceived': 1750000000000, 'progress': 'Decided', 'stage': 'Approved', 'category': 'development'}]
DOCS = {'A006000001': [{'documentId': 'D1', 'fileName': 'Big site plans', 'fileextension': 'pdf', 'category': 'Plans', 'fileDate': '02/01/2026', 'fileSize': BIG // 1024},
                       {'documentId': 'D2', 'fileName': 'Decision notice', 'fileextension': 'pdf', 'category': 'Decision', 'fileDate': '20/02/2026', 'fileSize': 300}],
        'A006000002': [{'documentId': 'D3', 'fileName': 'Proposal plan', 'fileextension': 'pdf', 'category': 'Plans', 'fileDate': '01/12/2025', 'fileSize': 900}]}
SIZES = {'D1': BIG, 'D2': 300 * 1024, 'D3': 900 * 1024}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Headers', '*'); self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS'); self.send_header('Access-Control-Expose-Headers', 'Content-Length, Content-Type')
    def do_OPTIONS(self): self.send_response(204); self.cors(); self.end_headers()
    def js(self, o):
        b = json.dumps(o).encode(); self.send_response(200); self.cors(); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0); self.rfile.read(n); p = self.path
        if p.startswith('/Home/ApplicationFilterCSVPaged'): return self.js({'applications': APPS, 'totalRecords': len(APPS)})
        if p.startswith('/Geo/GetApplicationFilterResults'): return self.js({'features': [], 'numberMatched': 0})
        if p.startswith('/DocumentSearch/GetResult'):
            sub = 'isSubCategory=true' in p; aid = p.split('applicationId=')[1].split('&')[0]; return self.js({'data': [] if sub else DOCS.get(aid, [])})
        self.js({})
    def do_GET(self):
        p = self.path
        if p.startswith('/Filter/GetStatusTypes'): return self.js([])
        if p.startswith('/Geo/GetApplicationById'): return self.js({'features': []})
        if p.startswith('/DocumentSearch/downloadFile'):
            fid = p.split('fileId=')[1].split('&')[0]; size = SIZES.get(fid, 1000)
            self.send_response(200); self.cors(); self.send_header('Content-Type', 'application/pdf'); self.send_header('Content-Length', str(size)); self.end_headers()
            head = b'%PDF-1.4\n%test\n'; sent = 0; chunk = max(1, size // 40)
            try:
                while sent < size:
                    k = min(chunk, size - sent); self.wfile.write((head + b'0' * k)[:k] if sent == 0 else b'0' * k); self.wfile.flush(); sent += k
                    if size > 1048576: time.sleep(0.1)
            except (BrokenPipeError, ConnectionResetError): pass
            return
        self.js({})
if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 8766), H).serve_forever()
