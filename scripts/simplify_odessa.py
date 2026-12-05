"""One-time local Odessa/Romanian border simplification without crossing rivers."""
import json,hashlib
from pathlib import Path
from shapely import STRtree
from shapely.geometry import shape,mapping
from shapely.ops import unary_union
from shapely.affinity import translate
from geography_topology import RiverBarriers,clean,polygons,point
ROOT=Path(__file__).resolve().parents[1];path=ROOT/'public/world.json';raw=path.read_bytes();w=json.loads(raw)
assert hashlib.sha256(raw).hexdigest()=='4d2f8cb2a4edde14089b5f254069b1a6946db3839c23da7f5a5f3225fe6f6aa9','Use the reviewed 0.7.1 map only'
(ROOT/'.cache').mkdir(exist_ok=True)
(ROOT/'.cache/odessa-input.json').write_bytes(raw)
barriers=RiverBarriers(w);geoms={p['id']:shape(p['geometry']) for p in w['provinces']};aliases={};retired=[];changes=[]
for sid,target in [('SOV-state-0100',8),('ROM-state-0311',5)]:
 before=sum(p['stateId']==sid for p in w['provinces'])
 while True:
  items=[p for p in w['provinces'] if p['stateId']==sid]
  if len(items)<=target:break
  candidates=[]
  for i,a in enumerate(items):
   for b in items[i+1:]:
    if a['cityId'] and b['cityId']:continue
    ga,gb=geoms[a['id']],geoms[b['id']];edge=ga.boundary.intersection(gb.boundary).length
    if edge<1e-6:continue
    union=clean(ga.union(gb))
    if len(polygons(union))>max(len(polygons(ga)),len(polygons(gb))) or not barriers.safe(union):continue
    cells=[union]+[geoms[p['id']] for p in items if p not in [a,b]];coverage=unary_union(cells)
    if any(g.difference(coverage).area>1e-8 for g in cells):continue
    candidates.append((min(ga.area,gb.area)/edge,a,b,union))
  if not candidates:break
  _,a,b,union=min(candidates,key=lambda item:item[0])
  keep,remove=(a,b) if a['cityId'] or a['isCapital'] or (not b['cityId'] and not b['isCapital'] and geoms[a['id']].area>=geoms[b['id']].area) else (b,a)
  retired.append({k:remove[k] for k in ['id','ownerId','controllerId','cityId','isCapital','name']})
  aliases[remove['id']]=keep['id'];aliases={k:keep['id'] if v==remove['id'] else v for k,v in aliases.items()}
  geoms[keep['id']]=union;keep.update(geometry=mapping(union),bounds=list(union.bounds),center=point(union))
  w['provinces'].remove(remove)
 state=next(s for s in w['states'] if s['id']==sid);state['provinceIds']=[p['id'] for p in w['provinces'] if p['stateId']==sid];state['provinceDensity'].update(count=len(state['provinceIds']),ruleId='river-safe-simplification',label='강 경계 유지 간소화')
 changes.append(dict(stateId=sid,before=before,after=len(state['provinceIds'])))
ps=w['provinces'];gs=[geoms[p['id']] for p in ps];tree=STRtree(gs)
for p in ps:p['neighborIds']=[]
for i,g in enumerate(gs):
 for dx in [0,-360,360]:
  if dx and (dx<0 and g.bounds[2]<179 or dx>0 and g.bounds[0]>-179):continue
  moved=translate(g,xoff=dx)
  for j in tree.query(moved.buffer(1e-9)):
   j=int(j)
   if j>i and moved.boundary.intersection(gs[j].boundary.buffer(1e-9)).length>1e-6:
    ps[i]['neighborIds'].append(ps[j]['id']);ps[j]['neighborIds'].append(ps[i]['id'])
for p in ps:p['neighborIds']=sorted(set(p['neighborIds']))
w['metadata']['odessaSimplification']=dict(inputSha256=hashlib.sha256(raw).hexdigest(),provinceAliases=aliases,retiredProvinces=retired,changes=changes)
path.write_text(json.dumps(w,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print(json.dumps(changes));print('retired',len(aliases),'provinces',len(ps))
