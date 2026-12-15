#!/usr/bin/env python3
"""Build Groundwork and Sandpit from this source tree.

Both tools are one code base: page.html is the page, and each '@@INCLUDE path@@' in it is replaced by
that file's contents. The only differences between the two are in apps.json (the app id, the browser
tab's title and icon); the code reads window.__GW_APP to know which tool it is running as.

    python3 build.py            -> dist/groundwork/index.html and dist/sandpit/index.html
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
INCLUDE = re.compile(r'@@INCLUDE ([^@]+)@@')


def read(rel):
    with open(os.path.join(ROOT, rel), encoding='utf-8', newline='') as f:
        return f.read()


def page_for(app_id, app):
    html = read('page.html')
    for _ in range(5):   # an included file can include others (js/engine/00-start.js includes vendor/delaunator.js)
        if '@@INCLUDE' not in html:
            break
        html = INCLUDE.sub(lambda m: read(m.group(1)), html)
    for key, val in (('{{APP_ID}}', app_id), ('{{APP_TITLE}}', app['title']), ('{{APP_ICON}}', app['icon'])):
        html = html.replace(key, val, 1)
    if '@@INCLUDE' in html or '{{APP_' in html:
        sys.exit('build: a placeholder was left unfilled')
    return html


def main():
    apps = json.loads(read('apps.json'))
    for app_id, app in apps.items():
        out = os.path.join(ROOT, 'dist', app_id, 'index.html')
        os.makedirs(os.path.dirname(out), exist_ok=True)
        html = page_for(app_id, app)
        with open(out, 'w', encoding='utf-8', newline='') as f:
            f.write(html)
        print(f'{out}  {len(html):,} characters')


if __name__ == '__main__':
    main()
