"""Deterministic requested upgrade, layered over the previous map without changing countries/cities."""
import json, random, hashlib
from pathlib import Path
from shapely import STRtree
from shapely.geometry import shape, mapping, Point, LineString, box
from shapely.ops import split, unary_union
from scenario_layout import clean, partition, spread, coordinate
ROOT = Path(__file__).resolve().parents[1]
path = ROOT / 'public/world.json'
w = json.loads(path.read_text(encoding='utf-8'))
# Idempotence: never recursively subdivide the upgraded output.
if w['metadata'].get('cylindricalUpgrade'):
    raise SystemExit('Already upgraded. Restore the previous committed input before rebuilding.')
regions = {
 'POL': [('바르샤바',21.01,52.23),('포모제·폴란드 회랑',18.6,53.5),('포즈난',16.93,52.4),('우치',19.46,51.76),('크라쿠프',19.94,50.06),('상부 실레지아',18.9,50.25),('루블린',22.57,51.25),('비아위스토크',23.16,53.13),('빌노',25.28,54.69),('폴레시에',26.1,52.1),('볼히니아',25.3,50.7),('르부프·동갈리치아',24.03,49.84)],
 'ITA': [('피에몬테',7.69,45.07),('롬바르디아',9.19,45.46),('베네토',12.3,45.4),('리구리아',8.93,44.4),('에밀리아로마냐',11.34,44.5),('토스카나',11.25,43.77),('라치오·로마',12.5,41.9),('양시칠리아·나폴리',14.27,40.85),('양시칠리아·풀리아',16.87,41.12),('양시칠리아·칼라브리아',16.1,38.9),('양시칠리아·시칠리아',13.36,38.1),('사르데냐',9.12,39.22)],
 'CZE': [('보헤미아·프라하',14.42,50.08),('모라비아',16.61,49.2),('슬로바키아',19.15,48.74),('루테니아',22.7,48.4)]
}
old_provinces = {p['id']:p for p in w['provinces']}
for tag, seeds in regions.items():
    home = [s for s in w['states'] if s['ownerId']==tag and tag in s['coreCountryIds']]
    land = unary_union([shape(s['geometry']) for s in home])
    cells = partition(land,[dict(point=Point(x,y),name=n) for n,x,y in seeds])
    if tag=='CZE':
        # Border belt is an explicitly approximate strategic mask, not an ethnic census boundary.
        belt = land.difference(land.buffer(-.28)).intersection(box(11.8,48.5,17.8,51.2))
        cells = [(clean(g.difference(belt)),seed) for g,seed in cells]
        cells.append((clean(belt),dict(name='주데텐란트',point=belt.representative_point())))
    w['states'] = [s for s in w['states'] if s not in home]
    for i,(g,seed) in enumerate(cells):
        if g.is_empty: continue
        state = dict(home[0]);state.update(id=f'{tag}-history-{i+1:02}',name=seed['name'],geometry=mapping(g),center=coordinate(g),bounds=list(g.bounds),provinceIds=[],cityIds=[],historicalRegion=seed['name'],isCapital=False,isFrontier=False,provinceDensity=dict(count=4,ruleId='historical-strategic',label='역사 지역 전략권 · 근사 경계'))
        w['states'].append(state)
# Every original city retains its identity and exact coordinates; recalculate containing state.
for s in w['states']:
    g=shape(s['geometry'])
    cities=[c for c in w['cities'] if c['ownerId']==s['ownerId'] and g.covers(Point(c['mapCoordinate']))]
    s['cityIds']=[c['id'] for c in cities]
    s['isCapital']=any(c.get('capital') for c in cities) or (s['isCapital'] and not cities)
    for c in cities:c['stateId']=s['id']
provinces=[]; river_splits=0; islands=0
world_coast=unary_union([shape(c['geometry']) for c in w['countries'] if c['playable']]).boundary
rivers=[shape(r['geometry']) for r in w['terrain']['rivers']]
rtree=STRtree(rivers)
for s in w['states']:
    g=shape(s['geometry']);cities=[c for c in w['cities'] if c['id'] in s['cityIds']]
    rebuild=s['provinceDensity']['ruleId']=='historical-strategic'
    # A small offshore state, <= 8 square degrees and <= 2 existing cities.
    owner=next(c for c in w['countries'] if c['id']==s['ownerId'])
    coastline=shape(owner['geometry']).boundary
    offshore=g.area<8 and g.boundary.intersection(world_coast).length/g.boundary.length>.999999 and not s['isFrontier'] and len(cities)<=2 and not s['isCapital']
    if offshore:
        countries=[shape(c['geometry']) for c in w['countries'] if c['playable'] and c['id']!=s['ownerId']]
        offshore=not any(g.boundary.intersection(c.boundary).length>1e-6 for c in countries)
    count=2 if offshore else max(4,len(cities))
    if offshore:islands+=1;rebuild=True;s['provinceDensity'].update(ruleId='small-island',label='작은 섬 · 2개 기본 구획')
    if rebuild:
        seeds=[dict(point=Point(c['mapCoordinate']),name=c['name'],city=c) for c in cities]
        seeds=spread(g,seeds,count,random.Random(s['id']),s['name'])
        cells=[part for part,seed in partition(g,seeds)]
    else:cells=[shape(old_provinces[pid]['geometry']) for pid in s['provinceIds']]
    final=[]
    for cell in cells:
        pieces=[cell]
        # Only actual river segments which cut land into two positive-area parts divide provinces.
        # Small islands retain exactly two cells; river barriers there are display-only.
        if not offshore:
            for ri in rtree.query(cell):
                river=rivers[int(ri)]
                lines=list(river.geoms) if river.geom_type=='MultiLineString' else [river]
                for line in lines:
                    result=[]
                    for part in pieces:
                        try: cut=[clean(p) for p in split(part,line).geoms if p.area>1e-8]
                        except (ValueError,TypeError):cut=[part]
                        if len(cut)>1 and abs(sum(p.area for p in cut)-part.area)<1e-7:
                            river_splits+=len(cut)-1;result.extend(cut)
                        else:result.append(part)
                    pieces=result
        final.extend(pieces)
    s['provinceIds']=[]
    for i,part in enumerate(final):
        city=next((c for c in cities if part.covers(Point(c['mapCoordinate']))),None)
        pid=f"{s['id']}-R{i+1:03}"
        p=dict(id=pid,stateId=s['id'],name=city['name'] if city else f"{s['name']} {i+1}",ownerId=s['ownerId'],controllerId=s['controllerId'],cityId=city['id'] if city else None,neighborIds=[],geometry=mapping(part),isCapital=bool(city and city.get('capital')),center=coordinate(part),bounds=list(part.bounds))
        if not city and s['isCapital'] and not cities and i==0:
            p['isCapital']=True;p['name']=next(c['capitalName'] for c in w['countries'] if c['id']==s['ownerId'])
        if city:city['provinceId']=pid
        s['provinceIds'].append(pid);provinces.append(p)
    s['provinceDensity']['count']=len(final)
# Real shared-edge adjacency, with translated copies for the date line. Never use radius proximity.
geoms=[shape(p['geometry']) for p in provinces];tree=STRtree(geoms)
from shapely.affinity import translate
for i,g in enumerate(geoms):
    for dx in [0,-360,360]:
        if dx and (dx<0 and g.bounds[2]<179 or dx>0 and g.bounds[0]>-179):continue
        shifted=translate(g,xoff=dx)
        for j in tree.query(shifted):
            j=int(j)
            if j==i:continue
            if shifted.boundary.intersection(geoms[j].boundary).length>1e-6:
                if provinces[j]['id'] not in provinces[i]['neighborIds']:provinces[i]['neighborIds'].append(provinces[j]['id'])
                if provinces[i]['id'] not in provinces[j]['neighborIds']:provinces[j]['neighborIds'].append(provinces[i]['id'])
w['provinces']=provinces
for country in w['countries']:
    country['ownedStateIds']=[s['id'] for s in w['states'] if s['ownerId']==country['id']]
    country['coreStateIds']=[s['id'] for s in w['states'] if country['id'] in s['coreCountryIds']]
# Snap mountain display to complete province footprints while following the real source distribution.
for m in w['terrain']['mountains']:
    source=shape(m['geometry']);selected=[]
    for i in tree.query(source):
        g=geoms[int(i)]
        if source.intersection(g).area/g.area>=.2:selected.append(g)
    if selected:
        g=unary_union(selected);m.update(geometry=mapping(g),bounds=list(g.bounds),center=coordinate(g))
    else:
        # Tiny mountain features use their containing province, never a cross-border patch.
        candidates=list(tree.query(source))
        if candidates:
            g=max((geoms[int(i)] for i in candidates),key=lambda g:g.intersection(source).area)
            m.update(geometry=mapping(g),bounds=list(g.bounds),center=coordinate(g))
w['metadata']['cylindricalUpgrade']=dict(riverSplits=river_splits,smallIslandStates=islands,historicalBoundaries='Approximate strategic regions, not exact 1930 administrative or ethnic borders')
path.write_text(json.dumps(w,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print(json.dumps(dict(states=len(w['states']),provinces=len(provinces),cities=len(w['cities']),riverSplits=river_splits,islands=islands)))
