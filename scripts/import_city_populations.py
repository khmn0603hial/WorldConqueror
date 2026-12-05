"""Rebuild population data for existing game cities from reviewed historical observations.
Input records were extracted from the pinned Stadester/Populstat and WorldCityPop sources
in data/sources/city-population-records.json. Overrides and approximate values are separate.
No map or city geometry is regenerated. No network access is required.
"""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
def read(path): return json.loads((ROOT / path).read_text(encoding='utf-8'))
world = read('public/world.json')
result = {}
for record in read('data/sources/city-population-records.json')['records']:
    observations = {int(year): value for year, value in record['observations'].items()}
    year = min(observations, key=lambda y: (abs(y - 1930), y > 1930))
    result[record['cityId']] = dict(population=observations[year], year=year,
        sourceName=record['name'], sourceId=record['key'], sourceUrl=record['source'])
result.update(read('data/city-population-overrides.json'))
for city_id, estimate in read('data/city-population-estimates.json').items():
    result.setdefault(city_id, estimate)
assert set(result) == {city['id'] for city in world['cities']}
(ROOT / 'data/city-populations-reviewed.json').write_text(
    json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(f"Population records: {len(result)}; approximate: {sum(bool(r.get('approximate')) for r in result.values())}")
