"""Give Memel a 1930 Lithuanian strategic state using the existing province outlines."""
import hashlib
import json
from pathlib import Path
from shapely.geometry import mapping, shape
from shapely.ops import unary_union

root = Path(__file__).resolve().parents[1]
path = root/'public/world.json'
raw = path.read_bytes()
digest = hashlib.sha256(raw).hexdigest()
assert digest == '087529d1393c0ff797173513d39c4af146c3a8b135ffa0e88f55d11181194d4c'
world = json.loads(raw)
assert 'memelRegion' not in world['metadata']
states = {s['id']:s for s in world['states']}
provinces = {p['id']:p for p in world['provinces']}
memel = states['LIT-state-0370']
kau = states['LIT-state-0369']
province = provinces['LIT-state-0370-R003']
memel['provinceIds'].remove(province['id'])
kau['provinceIds'].append(province['id'])
province['stateId'] = kau['id']
memel.update(name='메멜 주',historicalRegion='메멜')
for state in [kau,memel]:
    geometry = unary_union([shape(provinces[id]['geometry']) for id in state['provinceIds']])
    center = geometry.representative_point()
    state.update(geometry=mapping(geometry),bounds=geometry.bounds,center=[center.x,center.y])
    state['provinceDensity']['count'] = len(state['provinceIds'])
world['metadata']['memelRegion'] = {'previousWorldSha256':digest,'stateId':memel['id']}
path.write_text(json.dumps(world,ensure_ascii=False,separators=(',',':')),encoding='utf8')
minor_path=root/'public/minor-cities.json'
minor=json.loads(minor_path.read_text(encoding='utf8'))
for city in minor:
    if city['provinceId']==province['id']:
        city['stateId']=kau['id']
minor_path.write_text(json.dumps(minor,ensure_ascii=False,separators=(',',':')),encoding='utf8')
