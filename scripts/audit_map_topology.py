"""Read-only audit of repaired mainland connectivity and frozen city/province identity."""
import json,sys
from pathlib import Path
from shapely.geometry import shape
from geography_topology import mainland_groups,polygons,EPS
root=Path(__file__).resolve().parents[1]
w=json.loads((root/'public/world.json').read_text(encoding='utf-8'))
land={c['id']:polygons(shape(c['geometry'])) for c in w['countries'] if c['playable']}
report={}
for group in ['states','provinces']:
    report[group]=[f['id'] for f in w[group] if any(sum(p.area>EPS for p in parts)>1 for parts in mainland_groups(shape(f['geometry']),land[f['ownerId']]).values())]
(root/'test-results').mkdir(exist_ok=True)
(root/'test-results/topology-audit.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps({key:len(value) for key,value in report.items()}))
if any(report.values()):raise SystemExit(1)
