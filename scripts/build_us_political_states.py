"""Generate the 48-state political overlay from Census CB 2024 20m and the 1928 election."""
import json
import sys
import re
from zipfile import ZipFile
from pathlib import Path
import shapefile
from shapely.geometry import shape, mapping

election = Path(sys.argv[2]).read_text(encoding='utf-8')
shares = {}
for row in re.findall(r'<tr\b[^>]*>(.*?)</tr>', election, re.S | re.I):
    fields = [re.sub(r'<[^>]+>', '', value).strip()
              for value in re.findall(r'<td\b[^>]*>(.*?)</td>',row,re.S | re.I)]
    if len(fields) == 8 and fields[2].replace(',', '').isdigit() and fields[5].replace(',', '').isdigit():
        republican, democratic = (int(fields[i].replace(',', '')) for i in (2, 5))
        if republican + democratic:
            shares[fields[0]] = round(democratic / (republican + democratic), 5)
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
    states.append(dict(code=code, name=name, democratShare=shares[name],
                       geometry=mapping(geometry), bounds=geometry.bounds))
assert len(states) == 48
target = Path(__file__).resolve().parents[1] / 'src/data/us-political-states.json'
target.write_text(json.dumps(states, separators=(',', ':')), encoding='utf8')
