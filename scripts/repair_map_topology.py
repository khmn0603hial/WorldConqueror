"""One-time repair of mainland exclaves and tiny provinces; retain old province IDs and river barriers."""
import json,hashlib,copy
from pathlib import Path
from shapely import STRtree
from shapely.geometry import shape,mapping,Point,LineString
from shapely.ops import unary_union,split
from shapely.affinity import translate
from geography_topology import polygons,clean,point,mainland_groups,compatibility,RiverBarriers,repair_province_parts,enlarge_tiny,EPS
ROOT=Path(__file__).resolve().parents[1]
path=ROOT/'public/world.json';source=path.read_bytes();w=json.loads(source)
if w['metadata'].get('topologyRepair'):raise SystemExit('Topology repair already applied; use the reviewed pre-repair input.')
expected='f947570a99d044b0b2bfb1f12301cac5197b66db1610080ebd788a1497a00ac3'
assert hashlib.sha256(source).hexdigest()==expected,'Unexpected source map'
(ROOT/'.cache').mkdir(exist_ok=True)
(ROOT/'test-results').mkdir(exist_ok=True)
(ROOT/'.cache/topology-input.json').write_bytes(source)
states={s['id']:s for s in w['states']};provinces=w['provinces'];geoms={p['id']:shape(p['geometry']) for p in provinces}
land={c['id']:polygons(shape(c['geometry'])) for c in w['countries'] if c['playable']}
barriers=RiverBarriers(w);original_ids=set(geoms);changed_states=set();split_states=[];transferred=[]
parts=repair_province_parts(w,geoms,states,land,barriers)
grown,blocked=enlarge_tiny(w,geoms,states,barriers)
precision_city_ids=[]

def members(sid):return [p for p in provinces if p['stateId']==sid]
def state_geometry(sid):return clean(unary_union([geoms[p['id']] for p in members(sid)]))
def move_provinces(items,target):
    for p in items:
        changed_states.update([p['stateId'],target]);transferred.append(dict(provinceId=p['id'],fromState=p['stateId'],toState=target));p['stateId']=target

for iteration in range(8):
    count=0
    for s in list(w['states']):
        owned=members(s['id'])
        if not owned:continue
        geometry=state_geometry(s['id'])
        anchors=[Point(c['mapCoordinate']) for c in w['cities'] if c['provinceId'] in {p['id'] for p in owned}]
        capitals=[Point(c['mapCoordinate']) for c in w['cities'] if c.get('capital') and c['provinceId'] in {p['id'] for p in owned}]
        for group in mainland_groups(geometry,land[s['ownerId']]).values():
            significant=[g for g in group if g.area>EPS]
            significant.sort(key=lambda g:(sum(g.covers(p) for p in capitals),sum(g.covers(p) for p in anchors),g.area),reverse=True)
            for component in significant[1:]:
                items=[p for p in members(s['id']) if geoms[p['id']].intersection(component).area>EPS]
                if not items:continue
                # Entire disconnected single provinces belong to the adjacent compatible state.
                adjacent=[]
                if len(items)==1 and len(members(s['id']))>2:
                    for q in provinces:
                        if q['stateId']==s['id'] or compatibility(q,states)!=compatibility(items[0],states):continue
                        edge=geoms[q['id']].boundary.intersection(component.boundary).length
                        if edge>1e-8:adjacent.append((edge,q['stateId']))
                if adjacent:
                    target=max(adjacent)[1];move_provinces(items,target)
                else:
                    n=1
                    while f"{s['id']}-X{n:02}" in states:n+=1
                    sid=f"{s['id']}-X{n:02}"
                    child=copy.deepcopy(s);child.update(id=sid,name=s['name'].split(' · ')[0]+f' · 분리 {n}',isCapital=False)
                    child['provinceDensity']={'count':len(items),'ruleId':'topology-repair','label':'분리된 인접 전략 지역'}
                    w['states'].append(child);states[sid]=child;move_provinces(items,sid)
                    split_states.append(dict(sourceState=s['id'],stateId=sid,provinceIds=[p['id'] for p in items]))
                count+=1
    if not count:break
# Keep the existing minimum of two provinces per state without deleting saved province IDs.
for s in list(w['states']):
    own=members(s['id'])
    if len(own)!=1:continue
    p=own[0];g=geoms[p['id']];options=[]
    for q in provinces:
        if q['stateId']==s['id'] or q['isCapital'] or compatibility(q,states)!=compatibility(p,states) or len(members(q['stateId']))<=2:continue
        edge=g.boundary.intersection(geoms[q['id']].boundary).length
        if edge>1e-8:
            joined=clean(g.union(geoms[q['id']]))
            if any(sum(part.area>EPS for part in group)>1 for group in mainland_groups(joined,land[p['ownerId']]).values()):continue
            remaining=clean(unary_union([geoms[r['id']] for r in members(q['stateId']) if r['id']!=q['id']]))
            if any(sum(part.area>EPS for part in group)>1 for group in mainland_groups(remaining,land[q['ownerId']]).values()):continue
            options.append((not bool(q['cityId']),edge,q))
    if options:
        options.sort(key=lambda item:(item[0],item[1]),reverse=True);move_provinces([options[0][2]],s['id']);continue
    # Rare isolated two-cell repair: add a boundary inside the original connected polygon.
    components=sorted(polygons(g),key=lambda q:q.area,reverse=True);main=components[0];x0,y0,x1,y1=main.bounds;center=main.representative_point()
    lines=[LineString([(x0+(x1-x0)*t,y0-1),(x0+(x1-x0)*t,y1+1)]) for t in [.5,.25,.75,.1,.9,.4,.6,.05,.95]] + [LineString([(x0-1,y0+(y1-y0)*t),(x1+1,y0+(y1-y0)*t)]) for t in [.5,.25,.75,.1,.9,.4,.6,.05,.95]]
    pieces=[]
    for line in lines:
        result=polygons(split(main,line))
        if len(result)==2 and all(barriers.safe(part) for part in result):pieces=result;break
    assert len(pieces)==2,p['id']
    anchor=next((Point(c['mapCoordinate']) for c in w['cities'] if c['provinceId']==p['id']),None)
    pieces.sort(key=lambda q:(bool(anchor is not None and q.covers(anchor)),q.area),reverse=True)
    geoms[p['id']]=clean(unary_union([pieces[0],*components[1:]]))
    pid=p['id']+'-B02';assert pid not in geoms
    provinces.append({**p,'id':pid,'name':p['name']+' · 외곽','cityId':None,'isCapital':False,'neighborIds':[]});geoms[pid]=pieces[1]

assert original_ids <= set(geoms),'A saved province ID was removed'
for p in provinces:
    g=geoms[p['id']];assert g.is_valid and g.area>1e-10,p['id']
    p['geometry']=mapping(g);p['bounds']=list(g.bounds)
    city=next((c for c in w['cities'] if c['provinceId']==p['id']),None)
    p['center']=city['mapCoordinate'] if city else point(g)
    p['neighborIds']=[]
# Rebuild state membership, capitals, core references and actual counts.
country_geoms={c['id']:shape(c['geometry']) for c in w['countries'] if c['playable']}
for s in w['states']:
    own=members(s['id']);assert len(own)>=2,s['id']
    g=state_geometry(s['id']);
    if g.symmetric_difference(shape(s['geometry'])).area>1e-7:changed_states.add(s['id'])
    assert all(geoms[p['id']].difference(g).area<1e-8 for p in own),s['id']
    s['geometry']=mapping(g);s['bounds']=list(g.bounds);s['center']=point(g)
    s['provinceIds']=[p['id'] for p in own];s['cityIds']=[c['id'] for c in w['cities'] if c['provinceId'] in s['provinceIds']]
    s['isCapital']=any(p['isCapital'] for p in own)
    s['isFrontier']=any(tag!=s['ownerId'] and g.boundary.intersection(land_g.boundary).length>1e-7 for tag,land_g in country_geoms.items())
    s['provinceDensity']['count']=len(own)
    if s['id'] in changed_states:
        s['provinceDensity']['ruleId']='topology-repair';s['provinceDensity']['label']='연속된 전략 지역'
    for city in w['cities']:
        if city['provinceId'] in s['provinceIds']:city['stateId']=s['id']
for c in w['countries']:
    c['ownedStateIds']=[s['id'] for s in w['states'] if s['ownerId']==c['id']]
    c['coreStateIds']=[s['id'] for s in w['states'] if c['id'] in s['coreCountryIds']]
# Reciprocal shared-land borders, including the world seam.
indexed=list(provinces);gs=[geoms[p['id']] for p in indexed];tree=STRtree(gs)
for i,g in enumerate(gs):
    for dx in [0,-360,360]:
        if dx and (dx<0 and g.bounds[2]<179 or dx>0 and g.bounds[0]>-179):continue
        moved=translate(g,xoff=dx)
        for j in tree.query(moved.buffer(1e-9)):
            j=int(j)
            if j<=i:continue
            if moved.boundary.intersection(gs[j].boundary.buffer(1e-9)).length>1e-6:
                indexed[i]['neighborIds'].append(indexed[j]['id']);indexed[j]['neighborIds'].append(indexed[i]['id'])
for p in indexed:p['neighborIds']=sorted(set(p['neighborIds']))
# Assert land and all city anchors survive before publishing a candidate.
for c in w['countries']:
    if c['playable']:
        union=unary_union([state_geometry(s['id']) for s in w['states'] if s['ownerId']==c['id']])
        assert union.symmetric_difference(country_geoms[c['id']]).area<1e-7,c['id']
for city in w['cities']:assert geoms[city['provinceId']].covers(Point(city['mapCoordinate'])),city['id']
report=dict(inputSha256=expected,splitStates=split_states,reassignedFragments=parts,movedProvinces=transferred,enlargedProvinces=grown,riverOrCoastConstrained=blocked,preservedProvinceIds=len(original_ids),precisionAdjustedCityIds=precision_city_ids)
w['metadata']['topologyRepair']=report
(ROOT/'test-results/topology-repair.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
path.write_text(json.dumps(w,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print(json.dumps(dict(states=len(w['states']),provinces=len(provinces),splitStates=len(split_states),fragments=len(parts),enlarged=len({x['provinceId'] for x in grown}),constrained=len(blocked)),ensure_ascii=False))
