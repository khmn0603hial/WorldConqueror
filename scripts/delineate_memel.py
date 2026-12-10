"""Add a separate Memel state to the reviewed map using the 1920 historical outline."""
import hashlib
import json
from pathlib import Path

from shapely.geometry import Point, Polygon, mapping, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

from geography_topology import polygons

ROOT = Path(__file__).resolve().parents[1]
WORLD = ROOT / 'public/world.json'
MINOR = ROOT / 'public/minor-cities.json'
PREVIOUS = '3ef2aa932c513d0e14d6ec8fa3385ae1fcfed2345493b4f4e1e5e21fa366494e'
MEMEL = 'LIT-state-memel'
WEST = 'LIT-state-0370'
KAUNAS = 'LIT-state-0369'
# Baltic coast near Nemirseta, then the former German–Russian border east to
# Smalininkai. Clip the south against the scenario's Lithuanian/Neman border.
OUTLINE = Polygon([
    (20.8, 55.875), (21.080, 55.875), (21.192, 55.844), (21.257, 55.796),
    (21.383, 55.704), (21.439, 55.634), (21.493, 55.549), (21.571, 55.496),
    (21.668, 55.421), (21.799, 55.361), (21.917, 55.317), (22.043, 55.252),
    (22.174, 55.197), (22.331, 55.167), (22.438, 55.150), (22.553, 55.108),
    (22.602, 55.087), (22.617, 55.037), (22.617, 54.99), (20.8, 54.99),
])


def polygonal(g):
    return unary_union(polygons(g))


def update_geometry(record, g, center=None):
    anchor = g.representative_point()
    record.update(geometry=mapping(g), bounds=g.bounds, center=center or [anchor.x, anchor.y])


raw = WORLD.read_bytes()
assert hashlib.sha256(raw).hexdigest() == PREVIOUS
world = json.loads(raw)
minor = json.loads(MINOR.read_text(encoding='utf8'))
settlements = world['cities'] + minor
cities = {city['provinceId']: city for city in settlements}
states = {state['id']: state for state in world['states']}
provinces = {province['id']: province for province in world['provinces']}
old_geometry = {pid: shape(p['geometry']) for pid, p in provinces.items()}
updated = dict(old_geometry)
west = states[WEST]
west.update(name='서부 리투아니아 주', historicalRegion=None)
memel = {
    **west, 'id': MEMEL, 'name': '메멜 주', 'historicalRegion': '메멜',
    'provinceDensity': {'ruleId': 'historical-memel', 'label': '메멜 자치령'},
}
states[MEMEL] = memel
moved = set()
for pid, province in list(provinces.items()):
    if province['ownerId'] != 'LIT':
        continue
    if pid == 'LIT-state-0370-R003':
        province['stateId'] = WEST
    g = old_geometry[pid]
    inside = polygonal(g.intersection(OUTLINE))
    if inside.area < 1e-10:
        continue
    outside = polygonal(g.difference(OUTLINE))
    if outside.area < 1e-10:
        province['stateId'] = MEMEL
        continue
    city = cities.get(pid)
    anchor = Point(city['mapCoordinate']) if city else Point(province['center'])
    keep_inside = inside.covers(anchor)
    other_id = f'{pid}-memel-cut'
    other = {**province, 'id': other_id, 'cityId': None, 'isCapital': False, 'neighborIds': []}
    memel_part, lithuanian_part = (province, other) if keep_inside else (other, province)
    memel_part.update(stateId=MEMEL, name=city['name'] if city and keep_inside else '메멜 지역')
    # The old member keeps the settlement or province anchor for save continuity.
    if keep_inside:
        lithuanian_part['name'] = '서부 리투아니아'
    updated[memel_part['id']], updated[lithuanian_part['id']] = inside, outside
    provinces[other_id] = other
    moved.update([pid, other_id])

for state in [west, memel, states[KAUNAS]]:
    members = [p for p in provinces.values() if p['stateId'] == state['id']]
    assert len(members) >= 2, state['id']
    state['provinceIds'] = [p['id'] for p in members]
    state['cityIds'] = [p['cityId'] for p in members if p['cityId']]
    state['provinceDensity']['count'] = len(members)
    update_geometry(state, unary_union([updated[p['id']] for p in members]))
for pid in moved:
    city = cities.get(pid)
    update_geometry(provinces[pid], updated[pid], city['mapCoordinate'] if city else None)

# Refresh shared edges only for the clipped provinces and their neighbors.
province_ids = list(provinces)
tree = STRtree([updated[pid] for pid in province_ids])
for province in provinces.values():
    province['neighborIds'] = [pid for pid in province['neighborIds'] if pid not in moved]
for pid in moved:
    g = updated[pid]
    provinces[pid]['neighborIds'] = []
for pid in moved:
    g = updated[pid]
    for index in tree.query(g.buffer(1e-9)):
        other = province_ids[index]
        if other == pid or other in moved and other < pid:
            continue
        if g.boundary.intersection(updated[other].boundary.buffer(1e-9)).length > 1e-6:
            provinces[pid]['neighborIds'].append(other)
            provinces[other]['neighborIds'].append(pid)
for province in provinces.values():
    province['neighborIds'].sort()
for city in settlements:
    city['stateId'] = provinces[city['provinceId']]['stateId']
lithuania = next(country for country in world['countries'] if country['id'] == 'LIT')
lithuania['ownedStateIds'].append(MEMEL)
lithuania['coreStateIds'].append(MEMEL)
world['states'] = list(states.values())
world['provinces'] = list(provinces.values())
world['metadata']['memelDelineation'] = {'previousWorldSha256': PREVIOUS, 'stateId': MEMEL}
assert shape(memel['geometry']).covers(Point(21.1443, 55.7033))
assert not shape(memel['geometry']).covers(Point(21.068, 55.917))
for path, data in [(WORLD, world), (MINOR, minor)]:
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
