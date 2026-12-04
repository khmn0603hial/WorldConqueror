"""Meaningful spatial invariants: no empty cells, no overlap, no gaps or ocean cities."""
import json
from pathlib import Path
from shapely import STRtree
from shapely.geometry import shape, Point
from shapely.ops import unary_union

root=Path(__file__).resolve().parents[1]
w=json.loads((root/'public/world.json').read_text(encoding='utf-8'))
states={s['id']:s for s in w['states']}; provinces={p['id']:p for p in w['provinces']}
geoms={p['id']:shape(p['geometry']) for p in w['provinces']}
state_geoms={s['id']:shape(s['geometry']) for s in w['states']}
for p in w['provinces']:
    g=geoms[p['id']]
    assert g.is_valid and g.area>1e-10, p['id']
    assert g.difference(state_geoms[p['stateId']]).area<1e-8, p['id']
for s in w['states']:
    assert s['provinceDensity']['count'] in (3,10),s['id']
    assert len(s['provinceIds'])==s['provinceDensity']['count'],s['id']
    parts=[geoms[pid] for pid in s['provinceIds']]
    union=unary_union(parts)
    assert union.symmetric_difference(state_geoms[s['id']]).area<1e-7,s['id']
    assert abs(sum(g.area for g in parts)-union.area)<1e-7,s['id']
for city in w['cities']:
    point=Point(city['mapCoordinate'])
    assert geoms[city['provinceId']].covers(point), city['name']
    assert state_geoms[city['stateId']].covers(point),city['name']
    assert point.distance(Point(city['coordinate']))<.1,city['name']
all_states=list(state_geoms.values());tree=STRtree(all_states)
for i,g in enumerate(all_states):
    for j in tree.query(g):
        if j>i: assert g.intersection(all_states[j]).area<1e-7,(i,j)
checks=[('Berlin',13.405,52.52,'GER'),('Vienna',16.373,48.208,'AUS'),('Warsaw',21.012,52.23,'POL'),('Prague',14.42,50.08,'CZE'),('Seoul',126.98,37.56,'JPN'),('Taipei',121.56,25.03,'JPN'),('Shenyang',123.43,41.8,'CHN'),('Moscow',37.618,55.756,'SOV'),('Dublin',-6.26,53.35,'IRE'),('Belfast',-5.93,54.6,'GBR'),('Addis Ababa',38.75,9.03,'ETH'),('Northern Algeria inland',3,36.4,'FRA'),('Ankara',32.86,39.93,'TUR'),('Erzurum',41.27,39.9,'TUR')]
for name,x,y,owner in checks:
    matches=[s for s in w['states'] if state_geoms[s['id']].covers(Point(x,y))]
    assert len(matches)==1 and matches[0]['ownerId']==owner,(name,[(s['name'],s['ownerId']) for s in matches])
density_checks=[('Berlin',13.405,52.52,10),('Paris',2.352,48.857,10),('Moscow',37.618,55.756,10),
    ('Cairo',31.236,30.044,3),('Canada inland',-106,57,3),('Australia inland',134,-25,3),
    ('Brazil inland',-53,-10,3),('India inland',79,23,3),('Vietnam inland',106,21,3),
    ('Java inland',110,-7.5,3),('Siberia inland',100,60,3),('Arabian Desert',46,24,3),
    ('Gobi Desert',105,43,3),('Taklamakan Desert',83,39,3),('Nevada Desert',-116,38.5,3)]
for name,x,y,count in density_checks:
    matches=[s for s in w['states'] if state_geoms[s['id']].covers(Point(x,y))]
    assert len(matches)==1 and len(matches[0]['provinceIds'])==count,(name,[(s['name'],len(s['provinceIds'])) for s in matches])
print(f"PASS: {len(states)} states tile correctly; {len(provinces)} valid provinces; {len(w['cities'])} cities on core land; {len(checks)} historical ownership checks; {len(density_checks)} geographic density checks.")
