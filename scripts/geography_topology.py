"""Shared topology helpers. Rivers are immutable barriers; coast/islands remain land-exact."""
from collections import defaultdict
from shapely import STRtree, make_valid
from shapely.geometry import shape, Point
from shapely.ops import unary_union, polygonize

EPS = 1e-9
def polygons(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    if g.geom_type in ('MultiPolygon','GeometryCollection'):
        return [p for item in g.geoms for p in polygons(item)]
    return []
def clean(g): return unary_union(polygons(make_valid(g)))
def point(g):
    p=g.representative_point(); return [p.x,p.y]
def component_key(g, land):
    p=g.representative_point()
    return min(range(len(land)),key=lambda i: land[i].distance(p))
def mainland_groups(g, land):
    groups=defaultdict(list)
    for part in polygons(g): groups[component_key(part,land)].append(part)
    return groups

class RiverBarriers:
    def __init__(self,world):
        self.rivers=[shape(r['geometry']) for r in world['terrain']['rivers']]
        self.tree=STRtree(self.rivers)
    def faces(self,g):
        hits=[self.rivers[int(i)].intersection(g) for i in self.tree.query(g)]
        hits=[h for h in hits if h.length>1e-7]
        if not hits:return polygons(g)
        return [p for p in polygonize(unary_union([g.boundary,*hits])) if p.area>1e-10 and g.covers(p.representative_point())]
    def safe(self,g):
        return len([p for p in self.faces(g) if p.area>1e-8]) <= len([p for p in polygons(g) if p.area>1e-8])
    def reachable(self,source,donor):
        union=clean(source.union(donor))
        faces=[p for p in self.faces(union) if p.intersection(source).area>1e-10]
        return clean(unary_union(faces).intersection(donor))

def compatibility(p,states):
    s=states[p['stateId']]
    return p['ownerId'],p['controllerId'],tuple(sorted(s['coreCountryIds']))

def repair_province_parts(world,geoms,states,land,barriers):
    provinces=world['provinces']; fragments=[]; changes=[]; ids={p['id'] for p in provinces}
    cities={c['id']:Point(c['mapCoordinate']) for c in world['cities']}
    capitals={c['id']:Point(c['capital']) for c in world['countries'] if c['playable']}
    for p in list(provinces):
        keep=[]; anchor=cities.get(p['cityId']) or (capitals[p['ownerId']] if p['isCapital'] else None)
        for parts in mainland_groups(geoms[p['id']],land[p['ownerId']]).values():
            parts.sort(key=lambda q:(bool(anchor is not None and q.covers(anchor)),q.area),reverse=True)
            keep.append(parts[0])
            for part in parts[1:]:
                if part.area<EPS:keep.append(part)
                else:fragments.append((p,part))
        geoms[p['id']]=clean(unary_union(keep))
    for _ in range(12):
        if not fragments:break
        indexed=list(provinces);tree=STRtree([geoms[p['id']] for p in indexed]);pending=[]
        for source,part in fragments:
            candidates=[]
            for j in tree.query(part.buffer(1e-8)):
                target=indexed[int(j)]
                if target['id']==source['id'] or compatibility(target,states)!=compatibility(source,states):continue
                edge=part.boundary.intersection(geoms[target['id']].boundary).length
                if edge>1e-8:candidates.append((edge,target))
            candidates.sort(key=lambda item:item[0],reverse=True)
            attached=False
            for edge,target in candidates:
                union=clean(geoms[target['id']].union(part))
                if len(polygons(union))>len(polygons(geoms[target['id']])) or not barriers.safe(union):continue
                geoms[target['id']]=union;changes.append(dict(source=source['id'],target=target['id'],area=part.area));attached=True;break
            if not attached:pending.append((source,part))
        if len(pending)==len(fragments):break
        fragments=pending
    # A fragment separated by a river becomes its own province, rather than erasing that river.
    for source,part in fragments:
        candidates=[p for p in provinces if p['id']!=source['id'] and compatibility(p,states)==compatibility(source,states)]
        adjacent=[p for p in candidates if geoms[p['id']].boundary.intersection(part.boundary).length>1e-8]
        target=min(adjacent or candidates,key=lambda p:geoms[p['id']].distance(part)) if candidates else source
        n=1
        while f"{source['id']}-E{n:02}" in ids:n+=1
        pid=f"{source['id']}-E{n:02}";ids.add(pid)
        province={**source,'id':pid,'name':source['name']+' · 분리구역','stateId':target['stateId'],'cityId':None,'isCapital':False,'neighborIds':[]}
        provinces.append(province);geoms[pid]=part
        changes.append(dict(source=source['id'],target=pid,stateId=target['stateId'],area=part.area))
    return changes

def enlarge_tiny(world,geoms,states,barriers):
    import statistics, math
    provinces=world['provinces']; indexed=list(provinces);tree=STRtree([geoms[p['id']] for p in indexed]);changes=[];blocked=[]
    cities={c['provinceId']:Point(c['mapCoordinate']) for c in world['cities']}
    for source in sorted(provinces,key=lambda p:geoms[p['id']].area):
        g=geoms[source['id']]
        if g.area>=.02:continue
        neighbors=[]
        for j in tree.query(g.buffer(.01)):
            donor=indexed[int(j)];d=geoms[donor['id']]
            if donor['id']==source['id'] or compatibility(donor,states)!=compatibility(source,states):continue
            if g.boundary.intersection(d.boundary).length>1e-8:neighbors.append(donor)
        if not neighbors:continue  # Entire tiny islands cannot borrow sea or foreign territory.
        target=min(.02,statistics.median(geoms[p['id']].area for p in neighbors)*.12)
        if g.area>=target*.9:continue
        original_area=g.area
        for donor in sorted(neighbors,key=lambda p:geoms[p['id']].area,reverse=True):
            d=geoms[donor['id']]
            if d.area < target*2:continue
            reachable=barriers.reachable(g,d)
            if reachable.area<1e-9:continue
            desired=min(target-g.area,d.area*.35,reachable.area*.7)
            if desired<=1e-10:continue
            lo,hi=0,math.sqrt(target)*4
            for _ in range(20):
                mid=(lo+hi)/2;take=reachable.intersection(g.buffer(mid,join_style=2))
                if take.area<desired:lo=mid
                else:hi=mid
            take=clean(reachable.intersection(g.buffer(hi,join_style=2)))
            expanded=clean(g.union(take));remainder=clean(d.difference(take))
            if remainder.area<d.area*.5 or len(polygons(remainder))>len(polygons(d)):continue
            if donor['id'] in cities and not remainder.covers(cities[donor['id']]):continue
            if len(polygons(expanded))>len(polygons(g)) or not barriers.safe(expanded) or not barriers.safe(remainder):continue
            combined=clean(unary_union([expanded,remainder]))
            if expanded.difference(combined).area>EPS or remainder.difference(combined).area>EPS or combined.symmetric_difference(clean(g.union(d))).area>EPS:continue
            stable=True
            for sid in {source['stateId'],donor['stateId']}:
                cells=[expanded if p['id']==source['id'] else remainder if p['id']==donor['id'] else geoms[p['id']] for p in provinces if p['stateId']==sid]
                joined=clean(unary_union(cells))
                if any(cell.difference(joined).area>1e-8 for cell in cells):stable=False;break
            if not stable:continue
            geoms[source['id']]=expanded;geoms[donor['id']]=remainder;g=expanded
            changes.append(dict(provinceId=source['id'],donorId=donor['id'],before=original_area,after=g.area))
            if g.area>=target*.9:break
        if g.area<target*.9:blocked.append(source['id'])
    return changes,blocked
