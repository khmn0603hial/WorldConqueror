"""Generate the 48-state political overlay from Census CB 2024 20m and the 1928 election."""
import json
import sys
from zipfile import ZipFile
from pathlib import Path
import shapefile
from shapely.geometry import shape, mapping

democratic = {'AL', 'AR', 'GA', 'LA', 'MA', 'MS', 'RI', 'SC'}
excluded = {'AK', 'HI', 'DC', 'PR', 'AS', 'GU', 'MP', 'VI'}
states = []
archive = ZipFile(sys.argv[1])
components = {Path(name).suffix[1:]: archive.open(name) for name in archive.namelist()
              if Path(name).suffix in {'.shp', '.shx', '.dbf'}}
for item in shapefile.Reader(**components).iterShapeRecords():
    code, name = item.record['STUSPS'], item.record['NAME']
    if code in excluded:
        continue
    geometry = shape(item.shape.__geo_interface__).simplify(.075, preserve_topology=True)
    states.append(dict(code=code, name=name, democrat=code in democratic,
                       geometry=mapping(geometry), bounds=geometry.bounds))
assert len(states) == 48
target = Path(__file__).resolve().parents[1] / 'src/data/us-political-states.json'
target.write_text(json.dumps(states, separators=(',', ':')), encoding='utf8')
