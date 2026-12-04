"""Read-only audit: node connected river segments against every province boundary."""
import json
from pathlib import Path
from shapely import STRtree
from shapely.geometry import shape
from shapely.ops import unary_union, polygonize
root=Path(__file__).resolve().parents[1]
w=json.loads((root/'public/world.json').read_text(encoding='utf-8'))
rivers=[shape(r['geometry']) for r in w['terrain']['rivers']];tree=STRtree(rivers)
states={s['id']:s for s in w['states']}
missed=[];interior=0;islands=0;checked=0
for p in w['provinces']:
 g=shape(p['geometry']);hits=[rivers[int(i)].intersection(g) for i in tree.query(g)]
 hits=[h for h in hits if h.length>1e-7]
 if not hits:continue
 checked+=1
 network=unary_union([g.boundary,*hits])
 pieces=[part for part in polygonize(network) if part.area>1e-8 and g.covers(part.representative_point())]
 if len(pieces)>1 and abs(sum(q.area for q in pieces)-g.area)<1e-7:
  if states[p['stateId']]['provinceDensity']['ruleId']=='small-island':islands+=1
  else:missed.append(dict(id=p['id'],name=p['name'],parts=len(pieces),smallestArea=min(q.area for q in pieces)))
 else:interior+=1
report=dict(provinces=len(w['provinces']),riverTouched=checked,missedConnectedCuts=missed,smallIslandExceptions=islands,nonCuttingOrExistingBorders=interior)
(root/'test-results').mkdir(exist_ok=True)
(root/'test-results/river-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({**report,'missedConnectedCuts':len(missed)},ensure_ascii=False))

if missed: raise SystemExit(1)
