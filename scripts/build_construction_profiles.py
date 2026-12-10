"""Read-only derivation from the frozen map. Never regenerate states or provinces."""
import hashlib
import json
from pathlib import Path
from shapely.geometry import shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
source = (ROOT / 'public/world.json').read_bytes()
world = json.loads(source)
land = unary_union([shape(c['geometry']) for c in world['countries'] if c['playable']])
parts = list(land.geoms) if land.geom_type == 'MultiPolygon' else [land]
# Exterior coastlines exclude inland lake shores and international land borders.
coast = unary_union([part.exterior for part in parts]).buffer(1e-9)
coastal_ids = [p['id'] for p in world['provinces']
               if shape(p['geometry']).boundary.intersection(coast).length > 1e-6]
result = {'schemaVersion': 1, 'worldSha256': hashlib.sha256(source).hexdigest(),
          'basis': 'Exterior coastline of the existing world geometry; no new geographic subdivision',
          'coastalProvinceIds': coastal_ids}
if world['metadata'].get('odessaSimplification'):
    result['previousWorldSha256'] = world['metadata']['odessaSimplification']['inputSha256']
    result['previousWorldSha256s'] = [result['previousWorldSha256'],world['metadata']['topologyRepair']['inputSha256']]
    result['provinceAliases'] = world['metadata']['odessaSimplification']['provinceAliases']
elif world['metadata'].get('topologyRepair'):
    result['previousWorldSha256'] = world['metadata']['topologyRepair']['inputSha256']
elif world['metadata'].get('connectedRiverRepair'):
    result['previousWorldSha256'] = world['metadata']['connectedRiverRepair']['inputSha256']
if world['metadata'].get('canadaSubdivision'):
    result.setdefault('previousWorldSha256s', []).append(
        world['metadata']['canadaSubdivision']['previousWorldSha256']
    )
if world['metadata'].get('memelRegion'):
    result.setdefault('previousWorldSha256s', []).append(world['metadata']['memelRegion']['previousWorldSha256'])
if world['metadata'].get('memelDelineation'):
    result.setdefault('previousWorldSha256s', []).append(world['metadata']['memelDelineation']['previousWorldSha256'])
(ROOT / 'public/construction-profiles.json').write_text(
    json.dumps(result, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(f'Coastal provinces: {len(coastal_ids)}; world unchanged: {result["worldSha256"]}')
