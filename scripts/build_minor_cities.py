"""Allocate 1930 ownership totals to existing cities + zoom-only minor settlement catchments."""
import json,math
from collections import defaultdict
from pathlib import Path
from shapely import STRtree
from shapely.geometry import shape,Point
from shapely.ops import nearest_points
ROOT=Path(__file__).resolve().parents[1]
def read(path):return json.loads((ROOT/path).read_text(encoding='utf-8'))
def write(path,data): (ROOT/path).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
w=read('public/world.json');mapping=read('data/population-territories.json');raw=read('data/sources/national-population-1930.json')
reference={r['geo']:int(float(r['population_total'])) for r in raw['records']};reference.update(mapping['custom'])
states={s['id']:s for s in w['states']};countries={c['id']:c for c in w['countries']};provinces={p['id']:p for p in w['provinces']};geoms={p['id']:shape(p['geometry']) for p in w['provinces']}
def unit(s):
 return next((core for core in s['coreCountryIds'] if not countries[core]['playable'] and core in mapping['units']),s['ownerId'])
units=defaultdict(list)
for p in w['provinces']:units[(p['ownerId'],unit(states[p['stateId']]))].append(p)
claims=defaultdict(list)
for key,items in units.items():
 area=sum(geoms[p['id']].area*max(.05,math.cos(math.radians(p['center'][1]))) for p in items)
 for token in mapping['units'][key[1]]:
  geo,*share=token.split('@');assert geo in reference,geo
  claims[geo].append((key,float(share[0]) if share else area))
totals=defaultdict(int)
for geo,group in claims.items():
 denominator=sum(weight for _,weight in group);count=reference[geo];assigned=0
 for i,(key,weight) in enumerate(group):
  value=count-assigned if i==len(group)-1 else round(count*weight/denominator)
  totals[key]+=value;assigned+=value
for owner,delta in mapping['adjustments'].items():totals[(owner,owner)]+=delta
for owner,record in mapping.get('overrides',{}).items():totals[(owner,owner)]=record['population']
# Place at most one additional marker in an empty province, using real place names when available.
places=read('data/sources/places.json');items=list(w['provinces']);tree=STRtree([geoms[p['id']] for p in items]);candidates=defaultdict(list)
old_cities=w['cities'];used_names={(c['ownerId'],c['name']) for c in old_cities}
for place in places:
 xy=place['coordinate'];pt=Point(xy)
 for j in tree.query(pt):
  p=items[int(j)]
  if p['cityId'] or not geoms[p['id']].covers(pt) or (p['ownerId'],place['name']) in used_names:continue
  if any(c['ownerId']==p['ownerId'] and math.hypot((xy[0]-c['coordinate'][0])*math.cos(math.radians(xy[1])),xy[1]-c['coordinate'][1])<.09 for c in old_cities):continue
  candidates[p['id']].append(place)
minor=[];chosen=set()
existing_capitals={c['ownerId'] for c in old_cities if c.get('capital')}
capital_provinces={c['id']:min((p for p in items if p['ownerId']==c['id']),key=lambda p:geoms[p['id']].distance(Point(c['capital'])))['id'] for c in w['countries'] if c['playable'] and c['id'] not in existing_capitals}
def add(p,place=None):
 g=geoms[p['id']];xy=place['coordinate'] if place else p['center'];country=countries[p['ownerId']]
 is_capital=capital_provinces.get(p['ownerId'])==p['id']
 if is_capital:
  xy=country['capital']
 display=xy
 if not g.covers(Point(xy)):
  inside=nearest_points(g.buffer(-1e-5),Point(xy))[0];display=[inside.x,inside.y];assert inside.distance(Point(xy))<.2
 name=country.get('capitalName',p['name']) if is_capital else place['name'] if place else p['name']+' 지역거점'
 marker=dict(id='minor-'+p['id'],name=name,ownerId=p['ownerId'],stateId=p['stateId'],provinceId=p['id'],coordinate=xy,mapCoordinate=display,populationMinimum=None,capital=is_capital,role='minor',populationBasis='1930 국가 총인구에 맞춘 소도시권 배분 · 주변 농촌 포함',sourceId='natural-earth-'+place['id'] if place else 'scenario-regional-center')
 minor.append(marker);chosen.add(p['id']);used_names.add((p['ownerId'],name))
for pid in capital_provinces.values():add(provinces[pid])
for p in items:
 if p['id'] in chosen:continue
 choices=[q for q in candidates[p['id']] if (p['ownerId'],q['name']) not in used_names]
 if choices:add(p,min(choices,key=lambda q:Point(q['coordinate']).distance(Point(p['center']))))
base_pop=read('data/city-populations-reviewed.json');population={c['id']:base_pop[c['id']] for c in old_cities}
base_by_unit=defaultdict(list)
for c in old_cities:base_by_unit[(c['ownerId'],unit(states[c['stateId']]))].append(c)
for key,items in units.items():
 existing=sum(population[c['id']]['population'] for c in base_by_unit[key]);assert existing<=totals[key],(key,existing,totals[key])
 if totals[key]>existing and not any((c['ownerId'],unit(states[c['stateId']]))==key for c in minor):
  empty=[p for p in items if not p['cityId'] and p['id'] not in chosen];assert empty,key
  add(max(empty,key=lambda p:geoms[p['id']].area))
country_totals={};allocation=[]
for key,items in units.items():
 existing=sum(population[c['id']]['population'] for c in base_by_unit[key]);remaining=totals[key]-existing
 settlements=[c for c in minor if (c['ownerId'],unit(states[c['stateId']]))==key]
 weights=[]
 for c in settlements:
  g=geoms[c['provinceId']];lat=c['coordinate'][1]
  weight=max(.2,(g.area*max(.05,math.cos(math.radians(lat))))**.3)
  if abs(lat)>58:weight*=math.exp(-(abs(lat)-58)*.14)
  if key[0]=='SOV' and c['coordinate'][0]>60:weight*=.45
  weights.append(weight)
 denominator=sum(weights);assigned=0
 for i,(c,weight) in enumerate(zip(settlements,weights)):
  count=remaining-assigned if i==len(settlements)-1 else round(remaining*weight/denominator);assigned+=count
  population[c['id']]=dict(population=count,year=1930,sourceName='National total allocation',sourceId='national-population-allocation',sourceUrl=raw['source'],approximate=True,note='국가 총인구에 맞춘 소도시권 추정 · 주변 농촌 포함')
 assert assigned==remaining,key
 owner=key[0];country_totals.setdefault(owner,dict(population=0,year=1930,territories=[]));country_totals[owner]['population']+=totals[key];country_totals[owner]['territories'].append(dict(core=key[1],population=totals[key],minorCities=len(settlements)))
for owner in country_totals:
 actual=sum(record['population'] for c in old_cities+minor if c['ownerId']==owner for record in [population[c['id']]])
 assert actual==country_totals[owner]['population'],owner
write('public/minor-cities.json',minor);write('data/city-population-detail.json',population);write('src/data/national-population.json',country_totals)
sources=[];source_ids={};packed={}
for city_id,record in population.items():
 source=(record['sourceName'],record['sourceId'],record['sourceUrl'],record.get('note',''),record.get('approximate',False))
 if source not in source_ids:source_ids[source]=len(sources);sources.append(source)
 packed[city_id]=[record['population'],record['year'],source_ids[source]]
write('src/data/city-populations.json',dict(schemaVersion=2,sources=sources,records=packed))
print('minor cities',len(minor),'total',len(old_cities)+len(minor));print({k:v['population'] for k,v in country_totals.items() if k in ['USA','GBR','FRA','JPN','SOV','ITA','CHN','RAJ']})
