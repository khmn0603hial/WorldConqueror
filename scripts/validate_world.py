"""Meaningful spatial invariants: no empty cells, no overlap, no gaps or ocean cities."""
import json
from pathlib import Path
from shapely import STRtree
from shapely.geometry import shape, Point
from shapely.ops import unary_union

root=Path(__file__).resolve().parents[1]
w=json.loads((root/'public/world.json').read_text(encoding='utf-8'))
states={s['id']:s for s in w['states']}; provinces={p['id']:p for p in w['provinces']}
assert len(states)==len(w['states']) and len(provinces)==len(w['provinces']),'Duplicate geographic IDs'
geoms={p['id']:shape(p['geometry']) for p in w['provinces']}
state_geoms={s['id']:shape(s['geometry']) for s in w['states']}
for p in w['provinces']:
    g=geoms[p['id']]
    assert g.is_valid and g.area>1e-10, p['id']
    assert g.difference(state_geoms[p['stateId']]).area<1e-8, p['id']
for s in w['states']:
    assert s['provinceDensity']['count'] >= 2,s['id']
    assert len(s['provinceIds'])==s['provinceDensity']['count'],s['id']
    parts=[geoms[pid] for pid in s['provinceIds']]
    union=unary_union(parts)
    assert union.symmetric_difference(state_geoms[s['id']]).area<1e-7,s['id']
    assert abs(sum(g.area for g in parts)-union.area)<1e-7,s['id']
for city in w['cities']:
    point=Point(city['mapCoordinate'])
    assert geoms[city['provinceId']].covers(point), city['name']
    assert state_geoms[city['stateId']].covers(point),city['name']
    assert point.distance(Point(city['coordinate']))<.2,city['name']
all_states=list(state_geoms.values());tree=STRtree(all_states)
for i,g in enumerate(all_states):
    for j in tree.query(g):
        if j>i: assert g.intersection(all_states[j]).area<1e-7,(i,j)
checks=[('Berlin',13.405,52.52,'GER'),('Vienna',16.373,48.208,'AUS'),('Warsaw',21.012,52.23,'POL'),('Prague',14.42,50.08,'CZE'),('Seoul',126.98,37.56,'JPN'),('Taipei',121.56,25.03,'JPN'),('Shenyang',123.43,41.8,'CHN'),('Moscow',37.618,55.756,'SOV'),('Dublin',-6.26,53.35,'IRE'),('Belfast',-5.93,54.6,'GBR'),('Addis Ababa',38.75,9.03,'ETH'),('Northern Algeria inland',3,36.4,'FRA'),('Ankara',32.86,39.93,'TUR'),('Erzurum',41.27,39.9,'TUR')]
for name,x,y,owner in checks:
    matches=[s for s in w['states'] if state_geoms[s['id']].covers(Point(x,y))]
    assert len(matches)==1 and matches[0]['ownerId']==owner,(name,[(s['name'],s['ownerId']) for s in matches])
# Whole-country coverage and the capital-city/province link survive regrouping.
for c in w['countries']:
    if not c['playable']:continue
    covered=unary_union([state_geoms[sid] for sid in c['ownedStateIds']])
    assert covered.symmetric_difference(shape(c['geometry'])).area<1e-7,c['id']
    capital=[p for p in w['provinces'] if p['ownerId']==c['id'] and p['isCapital']]
    assert len(capital)==1,c['id']
    assert capital[0]['name']==c['capitalName'],c['id']
    for s in w['states']:
        if s['provinceDensity']['ruleId']=='sparse-interior':assert not s['isCapital'] and not s['isFrontier'],s['id']
for group in ('rivers','mountains'):
    assert len(w['terrain'][group])>100
    for f in w['terrain'][group]:
        g=shape(f['geometry'])
        assert g.is_valid and not g.is_empty,f['id']
country_geoms={c['id']:shape(c['geometry']) for c in w['countries'] if c['playable']}
for s in w['states']:
    if s['provinceDensity']['ruleId']!='sparse-interior':continue
    for tag,g in country_geoms.items():
        if tag!=s['ownerId']:
            assert state_geoms[s['id']].boundary.intersection(g.boundary).length<1e-7,(s['id'],tag)
print(f"PASS: {len(states)} states tile country land; {len(provinces)} valid provinces; {len(w['cities'])} cities on core land; {len(checks)} historical checks; capitals and terrain valid.")

minor_path=root/'public/minor-cities.json'
if minor_path.exists():
    minor=json.loads(minor_path.read_text(encoding='utf-8'));ids={c['id'] for c in w['cities']};occupied={c['provinceId'] for c in w['cities']}
    for city in minor:
        assert city['id'] not in ids and city['provinceId'] not in occupied,city['id']
        ids.add(city['id']);occupied.add(city['provinceId'])
        p=provinces[city['provinceId']];assert p['ownerId']==city['ownerId'] and p['stateId']==city['stateId'],city['id']
        assert geoms[p['id']].covers(Point(city['mapCoordinate'])),city['id']
        assert Point(city['coordinate']).distance(Point(city['mapCoordinate']))<.2,city['id']
    print(f'PASS: {len(minor)} additional minor settlement anchors remain on owned land.')
