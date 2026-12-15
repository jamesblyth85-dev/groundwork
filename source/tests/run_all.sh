#!/bin/bash
# The whole test suite, both tools (build first: python3 build.py). Needs: pip install playwright pyproj shapely; playwright install chromium. Writes /tmp/suite.log
cd "$(dirname "$0")"
F="agent-proxy|bom.gov|Allowed domains|If a host|README|github.io|google|^- |connect_rejected"
{
for t in t_open.py; do echo "### $t"; timeout 300 python3 $t 2>&1 | grep -Ev "$F" | tail -4; done
for a in groundwork sandpit; do
  for t in t_menus.py t_draw.py t_panes.py t_ctx.py t_flow.py; do echo "### $t $a"; timeout 1500 python3 $t $a 2>&1 | grep -Ev "$F" | grep -E "ERROR|!!|OK|PASS|FAIL|error|NO DOWNLOAD|clicked|SAME|DIFF|objects|tabs" | tail -12; done
done
echo "### t_ribbon"; timeout 900 python3 t_ribbon.py 2>&1 | grep -Ev "$F" | tail -5
echo "### t_esc"; timeout 400 python3 t_esc.py 2>&1 | grep -Ev "$F" | tail -4
echo "### DONE"
} > /tmp/suite.log 2>&1
