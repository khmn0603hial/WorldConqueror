"""Build the fictional South Manchurian front without rewriting the historical basemap."""
import json
from pathlib import Path
from shapely.geometry import box, mapping, shape

root = Path(__file__).resolve().parents[1] / 'public'
world = json.loads((root / 'world.json').read_text(encoding='utf8'))
source = next(p for p in world['provinces'] if p['id'] == 'CHN-state-0285-R001')
state = next(s for s in world['states'] if s['id'] == source['stateId'])
country = next(c for c in world['countries'] if c['id'] == 'CHN')
land = shape(source['geometry'])
zone = land.intersection(box(124.55, 40.25, 124.95, 40.72))
neighbors = [p['id'] for p in world['provinces'] if p['id'] != source['id']
             and zone.boundary.intersection(shape(p['geometry']).boundary).length > 0.00001]
assert zone.is_valid and zone.area > 0 and any(n.startswith('JPN-') for n in neighbors)
assert abs(land.difference(zone).area + zone.area - land.area) < 1e-8
record = dict(source=source['id'], neighbors=[source['id'], *neighbors], geometry=mapping(zone),
              center=list(zone.representative_point().coords[0]), bounds=list(zone.bounds))
for key, item in [('province',source), ('state',state), ('country',country)]:
    record[key] = mapping(shape(item['geometry']).difference(zone))
(root / 'manchurian-front.json').write_text(json.dumps(record,separators=(',',':')),encoding='utf8')
