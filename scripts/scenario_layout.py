"""Scenario subdivisions. Counts are gameplay rules, not historical development ratings."""
import json, math, random
from collections import defaultdict
from pathlib import Path
from shapely import make_valid, voronoi_polygons, STRtree
from shapely.geometry import shape, mapping, Point, MultiPoint, Polygon, MultiPolygon, box
from shapely.ops import unary_union, nearest_points
from province_density import ProvinceDensity

ROOT=Path(__file__).resolve().parents[1]
RULES=json.loads((ROOT/'data/layout_rules.json').read_text(encoding='utf-8'))
MAJORS=set(RULES['majorStateTargets']); NORDIC=set(RULES['nordic'])
def clean(g):
    g=make_valid(g)
    if isinstance(g,(Polygon,MultiPolygon)):return g
    return unary_union([p for p in g.geoms if isinstance(p,(Polygon,MultiPolygon))])
def geo(g):return mapping(g)
def coordinate(g):
    p=g.representative_point();return [p.x,p.y]
def interior(g,xy):
    p=Point(xy)
    if g.contains(p):return p
    if g.distance(p)>.18:raise ValueError(f'Place outside historical land: {xy}, distance={g.distance(p)}')
    near=nearest_points(g,p)[0]
    options=[Point(near.x+dx,near.y+dy) for dx in (-.025,-.01,-.001,0,.001,.01,.025) for dy in (-.025,-.01,-.001,0,.001,.01,.025)]
    return min((q for q in options if g.contains(q)),key=lambda q:q.distance(p))
def samples(g,n,rng):
    # Sample individual polygons by area, avoiding huge empty dateline bounding boxes.
    parts=list(g.geoms) if isinstance(g,MultiPolygon) else [g]
    out=[]
    while len(out)<n:
        part=rng.choices(parts,weights=[p.area for p in parts])[0];x0,y0,x1,y1=part.bounds
        p=Point(rng.uniform(x0,x1),rng.uniform(y0,y1))
        if part.contains(p):out.append(p)
    return out
def partition(g,seeds):
    if len(seeds)==1:return [(g,seeds[0])]
    polys=voronoi_polygons(MultiPoint([s['point'] for s in seeds]),extend_to=box(-540,-180,540,180),ordered=True)
    return [(clean(p.intersection(g)),s) for p,s in zip(polys.geoms,seeds)]
def spread(g,seeds,count,rng,name):
    seeds=seeds[:]
    if not seeds:seeds=[dict(point=g.representative_point(),name=name)]
    options=samples(g,max(100,count*20),rng)
    while len(seeds)<count:
        p=max(options,key=lambda p:min(p.distance(s['point']) for s in seeds))
        seeds.append(dict(point=p,name=f'{name} {len(seeds)+1}주'))
    return seeds

def terrain():
    rivers=[]; mountains=[]
    translations={'Huang':'황허강','Chang Jiang':'양쯔강','Yangtze':'양쯔강','Jinsha':'진사강','Nile':'나일강','Rhine':'라인강','Danube':'다뉴브강','Mississippi':'미시시피강','Amazonas':'아마존강','Volga':'볼가강'}
    raw=json.loads((ROOT/'data/sources/natural-earth-rivers.geojson').read_text(encoding='utf-8'))
    for i,f in enumerate(raw['features']):
        p=f['properties'];g=shape(f['geometry']).simplify(.025,preserve_topology=True)
        if p['featurecla']!='River' or not p.get('name') or g.is_empty:continue
        rivers.append(dict(id=f'river-{i}',name=translations.get(p['name'],p['name']),rank=p['scalerank'],geometry=mapping(g),bounds=list(g.bounds)))
    raw=json.loads((ROOT/'data/sources/natural-earth-regions.geojson').read_text(encoding='utf-8'))
    for i,f in enumerate(raw['features']):
        p=f['properties']
        if p['FEATURECLA']!='Range/mtn':continue
        g=clean(shape(f['geometry']).simplify(.04,preserve_topology=True))
        if g.is_empty:continue
        mountains.append(dict(id=f'mountain-{i}',name=p.get('NAME_KO') or p['NAME'],geometry=geo(g),center=coordinate(g),bounds=list(g.bounds),rank=p['SCALERANK']))
    return dict(rivers=rivers,mountains=mountains,basis='Natural Earth: modern river centerlines and approximate named mountain areas; no elevation simulation')

def build(config,countries,territories):
    rng=random.Random(1930); cities=[]; planned=[]
    legacy_density=ProvinceDensity()
    places=json.loads((ROOT/'data/sources/places.json').read_text(encoding='utf-8'))
    homes={tag:clean(unary_union([t['g'] for t in territories if t['owner']==tag and t['core']==tag])) for tag in config['countries']}
    for tag,xy in RULES['capitalOverrides'].items():countries[tag]['capital']=xy
    caps={tag:interior(g,countries[tag]['capital']) for tag,g in homes.items()}
    for tag,c in countries.items():
        if tag not in homes:continue
        c.update(capitalName=RULES['capitalNames'][tag],category='major' if tag in MAJORS else 'nordic' if tag in NORDIC else 'china' if tag=='CHN' else 'iceland' if tag=='ICE' else 'general')
    old={ (c[2],c[1]):c for c in config['cities'] }
    def add_city(tag,name,x,y,role='scenario',cid=None):
        existing=next((c for c in cities if c['ownerId']==tag and (c['name']==name or Point(c['coordinate']).distance(Point(x,y))<.015)),None)
        if existing:return existing
        p=interior(homes[tag],[x,y]);legacy=old.get((tag,name))
        city=dict(id=cid or (legacy[0] if legacy else f'{tag.lower()}-city-{len(cities)+1}'),name=name,ownerId=tag,coordinate=[x,y],mapCoordinate=[p.x,p.y],populationMinimum=1000000 if legacy else None,populationBasis='1930년 전후 도시권 추정' if legacy else '인구 제한 예외 · 시나리오 도시',sourceId='neurath-1930' if legacy else 'natural-earth-and-scenario',role=role)
        cities.append(city);return city
    for tag in homes:
        capital=countries[tag];name=capital['capitalName'];xy=capital['capital']
        if tag=='ICE':continue # Iceland is explicitly outside the four Nordic city exceptions.
        cap=add_city(tag,name,*xy,role='capital');cap['capital']=True
        if tag in MAJORS:
            for cid,n,owner,x,y in config['cities']:
                if owner==tag:add_city(tag,n,x,y,cid=cid)
            for n,x,y in RULES['majorCities'][tag]:add_city(tag,n,x,y)
        elif tag in NORDIC:
            for i,(n,x,y) in enumerate(RULES['nordicCities'][tag]):add_city(tag,n,x,y,role='capital-region' if i<6 else 'regional')
        elif tag=='CHN':
            for prov,n,x,y in RULES['chinaProvinces']:add_city(tag,n,x,y,role='province-capital')
        else:
            for n,x,y in RULES['extraTowns'].get(tag,[]):add_city(tag,n,x,y,role='capital-region')
            candidates=sorted((p for p in places if homes[tag].contains(Point(p['coordinate']))),key=lambda p:Point(p['coordinate']).distance(caps[tag]))
            for p in candidates:
                if len([c for c in cities if c['ownerId']==tag])>=3:break
                if Point(p['coordinate']).distance(caps[tag])<.08:continue
                add_city(tag,p['name'],*p['coordinate'],role='capital-region')
            assert len([c for c in cities if c['ownerId']==tag])==3,tag

    def plan(g,tag,core,name,count,kind,cap=False,historical=None):
        if g.is_empty or g.area<1e-9:return
        planned.append(dict(g=g,owner=tag,core=core,name=name,count=count,kind=kind,capital=cap,historical=historical))
    for tag,g in homes.items():
        local=[c for c in cities if c['ownerId']==tag];cap=caps[tag]
        if tag=='ICE':plan(g,tag,tag,'아이슬란드',2,'iceland',True);continue
        if tag not in MAJORS and tag!='CHN':
            capital_cities=local[:6] if tag in NORDIC else local
            seeds=[dict(point=Point(c['mapCoordinate']),name='capital') for c in capital_cities]
            if tag in NORDIC:
                seeds += [dict(point=Point(c['mapCoordinate']),name=c['name']+' 주') for c in local[6:]]
            else:
                seeds=spread(g,seeds,len(seeds)+2,rng,countries[tag]['name'])
            grouped=defaultdict(list)
            for part,seed in partition(g,seeds):grouped[seed['name']].append(part)
            for name,parts in grouped.items():
                is_cap=name=='capital';count=(6 if is_cap else 3) if tag in NORDIC else (4 if is_cap else 3)
                plan(clean(unary_union(parts)),tag,tag,countries[tag]['capitalName']+' 수도주' if is_cap else name,count,'nordic' if tag in NORDIC else 'general',is_cap)
            continue
        if tag=='CHN':
            raw=json.loads((ROOT/'data/sources/natural-earth-rivers.geojson').read_text(encoding='utf-8'))
            # River corridors are explicit gameplay approximations, not measured drainage divides.
            remaining=g
            for key,label,names in [('yellow','황허강 유역',{'Huang'}),('yangtze','양쯔강 유역',{'Chang Jiang','Yangtze','Jinsha'})]:
                lines=unary_union([shape(f['geometry']) for f in raw['features'] if f['properties'].get('name') in names])
                basin=clean(remaining.intersection(lines.buffer(1.5)));remaining=clean(remaining.difference(basin))
                seeds=spread(basin,[],10,rng,label)
                for i,(part,seed) in enumerate(partition(basin,seeds)):plan(part,tag,tag,f'{label} {i+1:02}주',6,'china-'+key,part.covers(cap))
            seeds=[dict(point=Point(x,y),name=prov) for prov,n,x,y in RULES['chinaProvinces']]
            for part,seed in partition(g,seeds):
                rest=clean(part.intersection(remaining))
                plan(rest,tag,tag,seed['name'],4,'china-province',rest.covers(cap))
            continue
        special=[]
        if tag=='FRA':
            raw=json.loads((ROOT/'data/sources/alsace-lorraine.geojson').read_text(encoding='utf-8'))
            for name,keys in [('알자스',{'Bas-Rhin','Haute-Rhin'}),('로렌 · 모젤',{'Moselle'})]:
                part=clean(g.intersection(unary_union([shape(f['geometry']) for f in raw['features'] if f['properties']['name'] in keys])))
                plan(part,tag,tag,name,10,'major',False,'독일제국령 알자스·로렌');g=clean(g.difference(part))
        if tag=='SOV':
            modern=json.loads((ROOT/'data/sources/natural-earth-countries.geojson').read_text(encoding='utf-8'))
            kazakh=unary_union([shape(f['geometry']) for f in modern['features'] if f['properties']['ADM0_A3']=='KAZ'])
            for name,mask,target in [('카자흐',kazakh,8),('시베리아·북극해',box(60,49,180,90).union(box(-180,49,-160,90)),20)]:
                part=clean(g.intersection(mask));g=clean(g.difference(part));special.append((part,name,target))
        sections=[(g,countries[tag]['name'],RULES['majorStateTargets'][tag])]+special
        for area,name,target in sections:
            seeds=[dict(point=Point(c['mapCoordinate']),name=c['name']+' 주') for c in local if area.contains(Point(c['mapCoordinate']))]
            for n,x,y in config['regions'].get(tag,[]):
                p=Point(x,y)
                if area.contains(p) and all(p.distance(s['point'])>.65 for s in seeds):seeds.append(dict(point=p,name=n))
            seeds=spread(area,seeds,max(target,len(seeds)),rng,name)
            for part,seed in partition(area,seeds):
                count=legacy_density.classify(dict(owner=tag,core=tag,key='homeland'),part)['count']
                plan(part,tag,tag,seed['name'],3 if name in ('카자흐','시베리아·북극해') else count,'soviet-interior' if name in ('카자흐','시베리아·북극해') else 'major',part.covers(cap))
    # Overseas territory keeps its regional core and independent coarse subdivisions.
    for t in territories:
        if t['core']==t['owner']:continue
        # Preserve the previous overseas target before the selective interior merge.
        # In particular, North Africa and frontier states must not be halved here.
        seeds=spread(t['g'],[],max(1,min(85,math.ceil(t['g'].area/38))),rng,t['name'])
        for part,seed in partition(t['g'],seeds):
            plan(part,t['owner'],t['core'],seed['name'],legacy_density.classify(t,part)['count'],'overseas')

    # Land frontiers exclude coastlines. Capital and frontier states are protected.
    country_shapes={tag:clean(unary_union([t['g'] for t in territories if t['owner']==tag])) for tag in homes}
    borders=[];items=list(country_shapes.items())
    for i,(tag,g) in enumerate(items):
        for other,h in items[i+1:]:
            if g.intersects(h):
                line=g.boundary.intersection(h.boundary)
                if line.length>1e-7:borders.append(line)
    border=unary_union(borders).buffer(.00001)
    modern=json.loads((ROOT/'data/sources/natural-earth-countries.geojson').read_text(encoding='utf-8'))
    africa=clean(unary_union([shape(f['geometry']) for f in modern['features'] if f['properties']['CONTINENT']=='Africa'])).buffer(.1)
    north=unary_union([shape(f['geometry']) for f in modern['features'] if f['properties']['ADM0_A3'] in ('MAR','DZA','TUN','LBY','EGY','SAH')]).buffer(.1)
    africa=clean(africa.difference(north))
    eligible=defaultdict(list);final=[]
    for s in planned:
        s['frontier']=s['g'].intersection(border).area>1e-8
        reduce=s['kind']=='soviet-interior' or s['g'].intersection(africa).area>s['g'].area*.5
        if reduce and not s['capital'] and not s['frontier']:eligible[(s['owner'],s['core'])].append(s)
        else:final.append(s)
    reduced_before=0;reduced_after=0
    for group in eligible.values():
        reduced_before+=len(group)
        while group:
            a=group.pop(0)
            if group:
                b=min(group,key=lambda b:(not a['g'].intersects(b['g']),a['g'].centroid.distance(b['g'].centroid)))
                group.remove(b);a['g']=clean(a['g'].union(b['g']));a['name']+=' · '+b['name']
            a['count']=2;a['kind']='sparse-interior';final.append(a);reduced_after+=1

    states=[];provinces=[];shapes=[]
    for si,s in enumerate(final):
        g=s['g'];tag=s['owner'];sid=f'{tag}-state-{si+1:04}'
        local=[c for c in cities if c['ownerId']==tag and g.covers(Point(c['mapCoordinate']))]
        # All city anchors remain in real locations; unique city seeds keep links unambiguous.
        seeds=[dict(point=Point(c['mapCoordinate']),city=c) for c in local]
        if s['capital'] and not any(c.get('capital') for c in local):seeds.insert(0,dict(point=caps[tag],capital=True))
        assert len(seeds)<=s['count'],(s['name'],len(seeds),s['count'])
        seeds=spread(g,seeds,s['count'],rng,s['name'])
        labels={'major':'강대국 본토','nordic':'북유럽','general':'일반 국가 본토','iceland':'아이슬란드','china-yellow':'황허강 유역 전략권','china-yangtze':'양쯔강 유역 전략권','china-province':'중국 성 전략권','soviet-interior':'소련 아시아 지역','overseas':'해외 영토','sparse-interior':'토후국 간소화 · 내륙'}
        cores=[s['core']]+(['GER'] if tag=='SAR' else [])
        state=dict(id=sid,name=s['name'],ownerId=tag,controllerId=tag,coreCountryIds=cores,provinceIds=[],cityIds=[],geometry=geo(g),center=coordinate(g),bounds=list(g.bounds),boundaryBasis='generated-strategic',provinceDensity=dict(count=s['count'],ruleId=s['kind'],label=labels[s['kind']]),isCapital=s['capital'],isFrontier=s['frontier'],historicalRegion=s['historical'])
        states.append(state);countries[tag]['ownedStateIds'].append(sid)
        for core in cores:countries[core]['coreStateIds'].append(sid)
        for pi,(part,seed) in enumerate(partition(g,seeds)):
            city=seed.get('city');pid=f'{sid}-P{pi+1:02}'
            capital=bool(seed.get('capital') or (city and city.get('capital')))
            name=countries[tag]['capitalName'] if capital else city['name'] if city else f"{s['name']} / {pi+1:02}"
            p=dict(id=pid,stateId=sid,name=name,ownerId=tag,controllerId=tag,cityId=city['id'] if city else None,isCapital=capital,neighborIds=[],geometry=geo(part),center=coordinate(part),bounds=list(part.bounds))
            provinces.append(p);shapes.append(part);state['provinceIds'].append(pid)
            if city:city['stateId']=sid;city['provinceId']=pid;state['cityIds'].append(city['id'])
    tree=STRtree(shapes)
    for i,g in enumerate(shapes):
        for j in tree.query(g):
            j=int(j)
            if j>i and g.boundary.intersection(shapes[j].boundary).length>1e-7:
                provinces[i]['neighborIds'].append(provinces[j]['id']);provinces[j]['neighborIds'].append(provinces[i]['id'])
    for c in cities:assert 'provinceId' in c,c['name']
    for tag,c in countries.items():
        c['playable']=bool(c['ownedStateIds'])
        if c['playable']:c['geometry']=geo(country_shapes[tag])
    return states,provinces,cities,dict(eligibleBefore=reduced_before,interiorAfter=reduced_after,capitalAndFrontierProtected=True)
