"""Bake ocean navigation edges and contiguous sea regions from the scenario coastline."""
import json
from marine_boundaries import marine_boundaries
from collections import deque
from pathlib import Path
import shapely as geo
from shapely.geometry import shape, Point, LineString

root = Path(__file__).resolve().parents[1]
world = json.loads((root / "public/world.json").read_text(encoding="utf8"))
land = geo.union_all([geo.make_valid(shape(g)) for g in world["background"]] +
                     [geo.make_valid(shape(c["geometry"])) for c in world["countries"] if c.get("geometry")])
geo.prepare(land)
width, height = 180, 90
points = [(-179 + 2*(i % width), 89 - 2*(i // width)) for i in range(width*height)]
water = [not land.intersects(Point(p)) for p in points]
edges = [0]*len(points)
for i,(x,y) in enumerate(points):
    if not water[i]: continue
    for bit,j,back in [(1,i//width*width+(i+1)%width,4),(2,i+width,8)]:
        if j >= len(points) or not water[j]: continue
        end = (x+2,y) if bit == 1 else (x,y-2)
        if land.intersects(LineString([(x,y),end])): continue
        edges[i] |= bit
        edges[j] |= back
# Seed named basins, then flood through navigable water only.
seeds = [('북해',3,56),('발트해',19,57),('노르웨이해',1,69),('바렌츠해',45,75),
 ('북대서양',-35,45),('카리브해',-75,15),('멕시코만',-90,25),('남대서양',-27,-30),
 ('지중해 서부',6,38),('지중해 동부',28,34),('흑해',34,43),('홍해',38,20),
 ('아라비아해',63,16),('벵골만',88,14),('인도양 서부',60,-22),('인도양 동부',99,-23),
 ('남중국해',114,14),('동중국해',125,28),('동해',135,40),('오호츠크해',150,54),
 ('필리핀해',137,17),('산호해',155,-17),('태즈먼해',160,-39),('베링해',-175,59),
 ('북서태평양',165,37),('북동태평양',-140,35),('중부 태평양',-165,0),
 ('남서태평양',-175,-33),('남동태평양',-105,-28),('북극해',-110,80),('남극해',10,-62),
 ('기니만',2,0),('래브라도해',-54,57),('페르시아만',51,26),('자바해',112,-5)]
def near(x,y):
    return min((i for i,v in enumerate(edges) if v),key=lambda i:((points[i][0]-x+180)%360-180)**2+(points[i][1]-y)**2)
region = [-1]*len(edges)
q = deque()
for k,(_,x,y) in enumerate(seeds):
    i = near(x,y)
    region[i]=k
    q.append(i)
while q:
    i=q.popleft()
    for bit,j in [(1,i//width*width+(i+1)%width),(2,i+width),(4,i//width*width+(i-1)%width),(8,i-width)]:
        if edges[i]&bit and region[j]<0:
            region[j]=region[i]
            q.append(j)
channel = len(seeds)
seeds.append(('영불해협', -1.7, 50.15))
for i, (x,y) in enumerate(points):
    if region[i] >= 0 and -11 <= x <= -5 and 49 <= y <= 51:
        region[i] = 4  # Atlantic approaches west of the entrance.
    if (x,y) == (-3,49):
        region[i] = channel
out = dict(edges=''.join(format(e,'x') for e in edges), regions=''.join(chr(65+r) if r>=0 else '.' for r in region), names=[s[0] for s in seeds], seeds=[list(points[near(x,y)]) for _,x,y in seeds])
out['seeds'][-1] = [-1.7, 50.15]
out['boundaries'] = marine_boundaries(region, width, points, channel)
(root/'src/data/sea-grid.json').write_text(json.dumps(out,ensure_ascii=False),encoding='utf8')
