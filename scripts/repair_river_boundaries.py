"""Repair connected-river cuts missed by individual-line splitting. Keep every existing ID."""
import json,hashlib
from pathlib import Path
from shapely import STRtree
from shapely.geometry import shape,mapping,Point
from shapely.ops import unary_union,polygonize
from shapely.affinity import translate
root=Path(__file__).resolve().parents[1];path=root/'public/world.json'
source=path.read_bytes();w=json.loads(source)
if w['metadata'].get('connectedRiverRepair'):raise SystemExit('Repair already applied')
rivers=[shape(r['geometry']) for r in w['terrain']['rivers']];tree=STRtree(rivers)
states={s['id']:s for s in w['states']};cities={c['id']:c for c in w['cities']};all_repaired=[];original_count=len(w['provinces'])
for iteration in range(8):
 out=[];repaired=[];used_ids={p['id'] for p in w['provinces']}
 for p in w['provinces']:
  g=shape(p['geometry'])
  if states[p['stateId']]['provinceDensity']['ruleId']=='small-island':out.append(p);continue
  hits=[rivers[int(i)].intersection(g) for i in tree.query(g)]
  hits=[h for h in hits if h.length>1e-7]
  if not hits:out.append(p);continue
  pieces=[q for q in polygonize(unary_union([g.boundary,*hits])) if q.area>1e-8 and g.covers(q.representative_point())]
  if len(pieces)<2 or abs(sum(q.area for q in pieces)-g.area)>1e-7:out.append(p);continue
  # Keep the city and its province ID intact; otherwise keep the largest component under the old ID.
  city=cities.get(p['cityId']);anchor=Point(city['mapCoordinate']) if city else None
  pieces.sort(key=lambda q:(bool(anchor and q.covers(anchor)),q.area),reverse=True)
  repaired.append(p['id']);ids=[]
  for i,q in enumerate(pieces):
   part=dict(p);part['id']=p['id'] if i==0 else f"{p['id']}-F{i+1:02}"
   if i:
    suffix=i+1
    while part['id'] in used_ids:
     suffix+=1;part['id']=f"{p['id']}-F{suffix:02}"
    used_ids.add(part['id'])
   part['geometry']=mapping(q);part['bounds']=list(q.bounds)
   point=q.representative_point();part['center']=[point.x,point.y]
   if i:part.update(cityId=None,isCapital=False,name=f"{p['name']} · {i+1}")
   out.append(part);ids.append(part['id'])
  state=states[p['stateId']];at=state['provinceIds'].index(p['id']);state['provinceIds'][at:at+1]=ids
  state['provinceDensity']['count']=len(state['provinceIds'])
 w['provinces']=out;all_repaired.extend(repaired)
 if not repaired:break
# Regenerate topological neighbors, including wrapped shared edges.
geoms=[shape(p['geometry']) for p in out];tree=STRtree(geoms)
for p in out:p['neighborIds']=[]
for i,g in enumerate(geoms):
 for dx in [0,-360,360]:
  if dx and (dx<0 and g.bounds[2]<179 or dx>0 and g.bounds[0]>-179):continue
  shifted=translate(g,xoff=dx)
  for j in tree.query(shifted):
   j=int(j)
   if j==i:continue
   if shifted.boundary.intersection(geoms[j].boundary).length>1e-6:
    if out[j]['id'] not in out[i]['neighborIds']:out[i]['neighborIds'].append(out[j]['id'])
    if out[i]['id'] not in out[j]['neighborIds']:out[j]['neighborIds'].append(out[i]['id'])
w['provinces']=out
w['metadata']['connectedRiverRepair']={'inputSha256':hashlib.sha256(source).hexdigest(),'repairedProvinceIds':all_repaired,'additionalProvinces':len(out)-original_count}
path.write_text(json.dumps(w,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print(json.dumps(dict(repaired=len(all_repaired),provinces=len(out)),ensure_ascii=False))
