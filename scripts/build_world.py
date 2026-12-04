"""Reproducible 1930 scenario. Source geometries are retained; no network at runtime.

States and provinces are gameplay subdivisions, NOT historical admin boundaries.
Core assignments are conservative scenario choices, not territorial claims.
"""
import json
import math
import random
from collections import defaultdict
from pathlib import Path
from shapely import make_valid, voronoi_polygons, STRtree
from shapely.geometry import shape, mapping, Point, MultiPoint, Polygon, MultiPolygon, box
from shapely.ops import unary_union, nearest_points

ROOT = Path(__file__).resolve().parents[1]
config = json.loads((ROOT / 'data/scenario.json').read_text(encoding='utf-8'))
source = json.loads((ROOT / 'data/sources/world_1930.geojson').read_text(encoding='utf-8'))
later = json.loads((ROOT / 'data/sources/world_1938.geojson').read_text(encoding='utf-8'))
modern = json.loads((ROOT / 'data/sources/natural-earth-countries.geojson').read_text(encoding='utf-8'))

def clean(g):
    g = make_valid(g)
    if isinstance(g, (Polygon, MultiPolygon)):
        return g
    return unary_union([part for part in g.geoms if isinstance(part, (Polygon, MultiPolygon))])

def geo(g):
    return mapping(g)

def coord(g):
    p = g.representative_point()
    return [round(p.x, 6), round(p.y, 6)]

def slug(s):
    return ''.join(c.lower() if c.isalnum() else '-' for c in s).strip('-')

names = {
 'Germany':'GER','East Prussia':'GER','United Kingdom of Great Britain and Ireland':'GBR',
 'United Kingdom':'GBR','France':'FRA','White Russia':'SOV','Far Eastern SSR':'SOV',
 'Azerbaijan':'SOV','Armenia':'SOV','Georgia':'SOV','United States':'USA',
 'Empire of Japan':'JPN','Chinese Warlords':'CHN','Manchuria':'CHN','Xinjiang':'CHN',
 'Italy':'ITA','Poland':'POL','Austria':'AUS','Czechoslovakia':'CZE','Hungary':'HUN',
 'Romania':'ROM','Yugoslavia':'YUG','Bulgaria':'BUL','Greece':'GRE','Albania':'ALB',
 'Republic of Turkey':'TUR','Turkey':'TUR','Spain':'SPR','Portugal':'POR',
 'Belgium':'BEL','Netherlands':'HOL','Switzerland':'SWI','Denmark':'DEN','Norway':'NOR',
 'Sweden':'SWE','Finland':'FIN','Estonia':'EST','Latvia':'LAT','Lithuania':'LIT',
 'Iceland':'ICE','Luxembourg':'LUX','Danzig':'DZG','Canada':'CAN','Australia':'AST',
 'New Zealand':'NZL','Union of South Africa':'SAF','British Raj':'RAJ','Egypt':'EGY',
 'Ethiopia':'ETH','Liberia':'LIB','Iran':'PER','Afghanistan':'AFG','Nepal':'NEP',
 'Bhutan':'BHU','Rattanakosin Kingdom':'SIA','Mongolia':'MON','Tibet':'TIB',
 'Hail':'SAU','Hejaz':'SAU',"Emirate of Bin Shal'an":'SAU','Yemen':'YEM',
 'Muscat and Oman':'OMA','Mexico':'MEX','Brazil':'BRA','Argentina':'ARG','Chile':'CHL',
 'Peru':'PRU','Bolivia':'BOL','Paraguay':'PAR','Uruguay':'URU','Colombia':'COL',
 'Venezuela':'VEN','Ecuador':'ECU','Cuba':'CUB','Haiti':'HAI','Dominican Republic':'DOM',
 'Guatemala':'GUA','Honduras':'HON','El Salvador':'ELS','Nicaragua':'NIC',
 'Costa Rica':'COS','Panama':'PAN',
}
colonies = {
 'GBR': 'Hong Kong|Fiji|Tonga|Dominion of Newfoundland|Saint Vincent and the Grenadines|Saint Lucia|Saint Kitts and Nevis|Anguilla|Montserrat|Grenada|Dominica|Barbados|Antigua and Barbuda|Mesopotamia (GB)|British Somaliland|Mandatory Palestine (GB)|Nigeria|Malaysia|Ghana|Belize|Lesotho|Swaziland|Botswana|Zimbabwe|Malawi|Zambia|Tanzania, United Republic of|Guyana|Ceylon|Sierra Leone|Jamaica|Trucial Oman|Qatar|Uganda|Kenya|Brunei|Trinidad|Gambia, The|Sudan|Bahamas|Turks and Caicos Islands',
 'FRA': 'Wallis and Futuna Islands|Saint Barthelemy|Saint Martin|Guadeloupe|Martinique|French Indo-China|Cochin China|Annam|French Equatorial Africa|French West Africa|Syria (France)|French Cameroons|French Guiana|Togo|Morocco|Algeria|Tunisia|Madagascar (France)|French Somaliland',
 'ITA': 'Italian Somaliland|Libya (IT)|Eritrea|Dodecanese Islands',
 'POR': 'Mozambique|Angola|Guinea-Bissau',
 'HOL': 'Netherlands Antilles|Suriname|Dutch East Indies',
 'BEL': 'Burundi|Rwanda (Belgium)|Zaire (Belgium)',
 'SPR': 'Rio De Oro|Spanish Sahara|Spanish Guinea|Spanish Morocco',
 'USA': 'American Samoa|United States Virgin Islands|Puerto Rico|Philippines',
 'AST': 'Papua New Guinea', 'NZL': 'Samoa|Niue', 'CHL': 'Rapa Nui',
}
colony_owners = {n: owner for owner, values in colonies.items() for n in values.split('|')}
translations = {
 'East Prussia':'동프로이센', 'Manchuria':'만주', 'Xinjiang':'신장',
 'Far Eastern SSR':'극동', 'Azerbaijan':'아제르바이잔', 'Armenia':'아르메니아', 'Georgia':'조지아',
 'Hong Kong':'홍콩', 'British Raj':'인도', 'French Indo-China':'프랑스령 인도차이나',
 'Cochin China':'코친차이나','Annam':'안남','French West Africa':'프랑스령 서아프리카',
 'French Equatorial Africa':'프랑스령 적도아프리카','Algeria':'알제리','Morocco':'모로코',
 'Tunisia':'튀니지','Madagascar (France)':'마다가스카르','French Cameroons':'카메룬',
 'French Somaliland':'프랑스령 소말릴란드','British Somaliland':'영국령 소말릴란드',
 'Italian Somaliland':'이탈리아령 소말릴란드','Libya (IT)':'리비아','Eritrea':'에리트레아',
 'Zaire (Belgium)':'벨기에령 콩고','Rwanda (Belgium)':'르완다','Burundi':'부룬디',
 'Dutch East Indies':'네덜란드령 동인도','Papua New Guinea':'파푸아·뉴기니',
 'Mesopotamia (GB)':'이라크 위임통치령','Syria (France)':'시리아·레바논 위임통치령',
 'Mandatory Palestine (GB)':'팔레스타인 위임통치령','Malaysia':'말라야·보르네오',
 'Nigeria':'나이지리아','Ghana':'골드코스트','Togo':'토고','Uganda':'우간다','Kenya':'케냐',
 'Tanzania, United Republic of':'탕가니카','Sudan':'영국·이집트령 수단','Angola':'앙골라',
 'Mozambique':'모잠비크','Guinea-Bissau':'포르투갈령 기니','Botswana':'베추아날란드',
 'Zimbabwe':'남로디지아','Zambia':'북로디지아','Malawi':'니아살란드','Lesotho':'바수톨란드',
 'Swaziland':'스와질란드','Ceylon':'실론','Philippines':'필리핀','Jamaica':'자메이카',
 'Guyana':'영국령 기아나','French Guiana':'프랑스령 기아나','Suriname':'수리남',
 'Dominion of Newfoundland':'뉴펀들랜드','Spanish Morocco':'스페인령 모로코',
 'Spanish Sahara':'스페인령 사하라','Rio De Oro':'리오데오로','Spanish Guinea':'스페인령 기니',
 'Dodecanese Islands':'도데카니사','Sierra Leone':'시에라리온','Belize':'영국령 온두라스',
 'Trucial Oman':'휴전 오만','Qatar':'카타르','Bahamas':'바하마','Gambia, The':'감비아',
 'Brunei':'브루나이','Fiji':'피지','Tonga':'통가','Samoa':'서사모아','Niue':'니우에',
 'Rapa Nui':'이스터섬','Puerto Rico':'푸에르토리코','Trinidad':'트리니다드',
 'American Samoa':'미국령 사모아','United States Virgin Islands':'미국령 버진아일랜드',
 'Netherlands Antilles':'네덜란드령 안틸레스','Wallis and Futuna Islands':'왈리스·푸투나',
 'Saint Barthelemy':'생바르텔레미','Saint Martin':'생마르탱','Guadeloupe':'과들루프',
 'Martinique':'마르티니크','Saint Vincent and the Grenadines':'세인트빈센트',
 'Saint Lucia':'세인트루시아','Saint Kitts and Nevis':'세인트키츠·네비스',
 'Anguilla':'앵귈라','Montserrat':'몬트세랫','Grenada':'그레나다','Dominica':'도미니카',
 'Barbados':'바베이도스','Antigua and Barbuda':'앤티가·바부다','Turks and Caicos Islands':'터크스·케이커스',
}

groups = defaultdict(list)
for f in source['features']:
    p = f['properties']; n = p.get('NAME'); fid = p.get('fid')
    if not n:
        n = 'Antarctica' if fid == 132 else ('Denmark' if fid == 56 else 'Sweden' if fid in (88,89) else 'Italy' if fid == 83 else 'Dodecanese Islands' if fid in (233,235) else 'Hejaz' if fid == 79 else 'United Kingdom')
    if fid in (5,9,12,18): n = 'Dodecanese Islands'
    groups[n].append(clean(shape(f['geometry'])))
groups = {n: clean(unary_union(gs)).simplify(.012, preserve_topology=True) for n,gs in groups.items()}
land_antarctica = groups.pop('Antarctica')

# Ireland's partition is missing in the 1930 upstream file; use its 1938 outline.
ireland = clean(unary_union([shape(f['geometry']) for f in later['features'] if f['properties']['NAME']=='Ireland']))
groups['Ireland'] = ireland; names['Ireland'] = 'IRE'
for n in ('United Kingdom', 'United Kingdom of Great Britain and Ireland'):
    if n in groups: groups[n] = clean(groups[n].difference(ireland))

# Upstream Turkey/Armenia retains the unimplemented Sevres border. Replace by the
# Natural Earth outline, excluding Hatay's 1939 annexation (coarse mask).
turkey = clean(unary_union([shape(f['geometry']) for f in modern['features'] if f['properties']['ADM0_A3']=='TUR']))
hatay = turkey.intersection(box(35.5,35.7,36.72,36.85))
turkey = clean(turkey.difference(hatay))
groups['Republic of Turkey'] = turkey; groups.pop('Turkey', None)
groups['Syria (France)'] = clean(groups['Syria (France)'].union(hatay).difference(turkey))
for n in ('Armenia','Georgia','Azerbaijan','White Russia'):
    groups[n] = clean(groups[n].difference(turkey))

# A documented approximate Saar boundary until a detailed 1920-35 source is added.
saar = Polygon([(6.36,49.46),(6.52,49.64),(6.98,49.65),(7.31,49.5),(7.4,49.2),(7.1,49.11),(6.72,49.16),(6.36,49.46)]).intersection(groups['Germany'].union(groups['France']))
groups['Saar'] = saar; names['Saar']='SAR'; translations['Saar']='자르 분지'
groups['Germany'] = clean(groups['Germany'].difference(saar))
groups['France'] = clean(groups['France'].difference(saar))
# Source mistakenly puts Sana'a in Hejaz and labels the Aden area Yemen.
# Approximate north/south correction: retain the source Aden divide, clip to Yemen land.
yemen_land=unary_union([shape(f['geometry']) for f in modern['features'] if f['properties']['ADM0_A3']=='YEM'])
aden=groups['Yemen']
groups['Aden protectorate']=aden;colony_owners['Aden protectorate']='GBR';translations['Aden protectorate']='아덴 보호령'
groups['Yemen']=clean(yemen_land.difference(aden))
groups['Hejaz']=clean(groups['Hejaz'].difference(groups['Yemen']))

countries = {}
for tag, (name,full,color,capital,region) in config['countries'].items():
    countries[tag] = dict(id=tag,name=name,fullName=full,color=color,capital=capital,region=region,playable=True,ownedStateIds=[],coreStateIds=[])

territories = []
for name,g in groups.items():
    owner = names.get(name) or colony_owners.get(name)
    if owner is None: raise ValueError(f'Unmapped territory {name}')
    label = translations.get(name, countries[owner]['name'])
    core = owner if name not in colony_owners else 'CORE_'+slug(name)
    if core not in countries:
        countries[core] = dict(id=core,name=label,fullName=label+' · 지역 코어',color=countries[owner]['color'],capital=coord(g),region=countries[owner]['region'],playable=False,ownedStateIds=[],coreStateIds=[])
    territories.append(dict(key=slug(name),name=label,owner=owner,core=core,g=g))

# Split colonial possessions out of large source features before assigning cores.
def split_region(owner, region_name, mask, core_id, new_owner=None):
    for t in list(territories):
        if t['owner'] != owner: continue
        cut = clean(t['g'].intersection(mask))
        if cut.is_empty or cut.area < .001: continue
        t['g'] = clean(t['g'].difference(cut))
        countries.setdefault(core_id, dict(id=core_id,name=region_name,fullName=region_name+' · 지역 코어',color=countries[owner]['color'],capital=coord(cut),region=countries[owner]['region'],playable=False,ownedStateIds=[],coreStateIds=[]))
        territories.append(dict(key=slug(region_name)+str(len(territories)),name=region_name,owner=new_owner or owner,core=core_id,g=cut))

def modern_mask(*codes):
    return clean(unary_union([shape(f['geometry']) for f in modern['features'] if f['properties']['ADM0_A3'] in codes]))

# Use geographic land masks, not rectangles that could include neighbouring homelands.
split_region('JPN','조선',modern_mask('KOR','PRK').buffer(.08),'KOR')
split_region('JPN','타이완',box(119,21,123,26),'TWN')
split_region('DEN','그린란드',box(-80,58,-10,90),'GRL')
split_region('GBR','키프로스',box(31,33,35,36),'CYP')
split_region('GBR','몰타',box(13.5,35,15,37),'MLT')
split_region('SAF','남서아프리카',modern_mask('NAM'),'NAM')

# Resolve source overlaps with small territories taking precedence.
occupied = Polygon()
for t in sorted(territories,key=lambda t:t['g'].area):
    t['g'] = clean(t['g'].difference(occupied))
    occupied = clean(occupied.union(t['g']))
territories = [t for t in territories if not t['g'].is_empty and t['g'].area > 1e-7]

from scenario_layout import build, terrain
states, provinces, cities, reduction = build(config, countries, territories)
world=dict(schemaVersion=1,date=config['date'],metadata=dict(title='IRON & INK',provinceCounts=dict(standard=10,reduced=2),provinceDensityBasis='국가·수도·지역별 2/3/4/6/10 구획',cityPopulationThreshold=1000000,stateBoundaryBasis='전략 구획 · 실제 1930년 행정 경계 아님',borderBasis='Historical Basemaps 1930 + 명시적 보정',coreBasis='본토와 지역별 코어 구분',sourceCommit='2bc211ee968eef5706857a171e68c199ae47c80f',interiorReduction=reduction),countries=list(countries.values()),states=states,provinces=provinces,cities=cities,terrain=terrain(),background=[geo(land_antarctica)])
path=ROOT/'public/world.json'
path.write_text(json.dumps(world,ensure_ascii=False,allow_nan=False,separators=(',',':')),encoding='utf-8')
print(json.dumps(dict(countries=sum(c['playable'] for c in countries.values()),states=len(states),provinces=len(provinces),cities=len(cities),reduction=reduction,megabytes=round(path.stat().st_size/1e6,2))))
