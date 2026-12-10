"""Split only Canada into strategic states, preserving every province polygon and ID."""
import hashlib
import json
from pathlib import Path
from shapely.geometry import mapping, shape
from shapely.ops import unary_union
from functools import lru_cache
from geography_topology import mainland_groups, polygons, EPS

root = Path(__file__).resolve().parents[1]
world_path = root / 'public/world.json'
raw = world_path.read_bytes()
expected = 'ec6a1f6235dc34ddf152091d578366d2165fa34f15b15ab6dd3b0d5db1c3b489'
assert hashlib.sha256(raw).hexdigest() == expected, 'Use the reviewed pre-Canada world'
world = json.loads(raw)
provinces = {p['id']: p for p in world['provinces']}
geometries = {p['id']: shape(p['geometry']) for p in provinces.values() if p['ownerId'] == 'CAN'}
names = [
    ['오타와·온타리오', '퀘벡·대서양'],
    ['브리티시컬럼비아', '유콘·서부 내륙'],
    ['중부 대평원', '허드슨만', '서부 북극제도', '동부 북극제도', '북극해 연안'],
]
canada = next(c for c in world['countries'] if c['id'] == 'CAN')
land = polygons(shape(canada['geometry']))

@lru_cache(maxsize=800)
def fragments(group):
    merged = unary_union([geometries[id] for id in group])
    return sum(max(0, sum(part.area > EPS for part in parts) - 1)
               for parts in mainland_groups(merged, land).values())

def repair_groups(groups):
    for _ in range(12):
        faults = [fragments(tuple(g)) for g in groups]
        if not sum(faults):
            return groups
        for i, a in enumerate(groups):
            if not faults[i]:
                continue
            improved = False
            for j, b in enumerate(groups):
                if j == i:
                    continue
                for ai, x in enumerate(a):
                    if improved:
                        break
                    for bj, y in enumerate(b):
                        new_a = a[:ai] + [y] + a[ai+1:]
                        new_b = b[:bj] + [x] + b[bj+1:]
                        if fragments(tuple(new_a)) + fragments(tuple(new_b)) < faults[i] + faults[j]:
                            groups[i], groups[j] = new_a, new_b
                            improved = True
                            break
                if improved:
                    break
            if improved:
                break
        else:
            break
    raise ValueError('Canadian state group has disconnected mainland')

replacements = {}
lookup = {}
for old, labels in zip([s for s in world['states'] if s['ownerId']=='CAN'], names):
    ids = old['provinceIds']
    # West-to-east order in large mainland states; north inventory also uses latitude.
    spread = sorted(ids, key=lambda id: provinces[id]['center'][0] +
                    (0.6 if len(labels) == 5 else 0.15) * provinces[id]['center'][1])
    groups = [spread[i*len(ids)//len(labels):(i+1)*len(ids)//len(labels)] for i in range(len(labels))]
    groups = repair_groups(groups)
    center = next((i for i,g in enumerate(groups) if any(provinces[id]['isCapital'] for id in g)),0)
    groups[0], groups[center] = groups[center], groups[0]
    out = []
    for i, (label, group) in enumerate(zip(labels, groups)):
        union = unary_union([geometries[id] for id in group])
        assert len(group) >= 5 and union.is_valid
        point = union.representative_point()
        state_id = old['id'] if i == 0 else old['id'] + '-' + str(i+1)
        for id in group:
            provinces[id]['stateId'] = state_id
            lookup[id] = state_id
        state = dict(old,id=state_id,name=label,provinceIds=group,cityIds=[],
                     geometry=mapping(union),bounds=union.bounds,center=[point.x,point.y],
                     isCapital=any(provinces[id]['isCapital'] for id in group),
                     isFrontier=any(provinces[n]['ownerId'] != 'CAN' for id in group for n in provinces[id]['neighborIds']),
                     provinceDensity={'count':len(group),'ruleId':'canada-repartition','label':'캐나다 전략 지역'})
        out.append(state)
    replacements[old['id']] = out
world['states'] = [p for s in world['states'] for p in replacements.get(s['id'],[s])]
by_state = {s['id']:s for s in world['states']}
for city in world['cities']:
    if city['provinceId'] in lookup:
        city['stateId'] = lookup[city['provinceId']]
        by_state[city['stateId']]['cityIds'].append(city['id'])
for country in world['countries']:
    for field in ['ownedStateIds','coreStateIds']:
        country[field] = [r['id'] for id in country[field] for r in replacements.get(id,[{'id':id}])]
world['metadata']['canadaSubdivision'] = {'previousWorldSha256':expected,'states':sum(map(len,replacements.values()))}
world_path.write_text(json.dumps(world,ensure_ascii=False,separators=(',',':')),encoding='utf8')
minor_path = root/'public/minor-cities.json'
minor = json.loads(minor_path.read_text(encoding='utf8'))
for city in minor:
    if city['provinceId'] in lookup:
        city['stateId'] = lookup[city['provinceId']]
minor_path.write_text(json.dumps(minor,ensure_ascii=False,separators=(',',':')),encoding='utf8')
