import type { Coordinate, World, Geometry, State, Province, Lens } from './types';

export interface MapView {
  countryId: string; playerId: string | null; stateId: string | null;
  provinceId: string | null; lens: Lens; cities: boolean; labels: boolean; terrain: boolean;
}
const project = ([x,y]: Coordinate): Coordinate => [x + 180, 90 - y];
function pathOf(geometry: Geometry, tolerance=0): Path2D {
  const path = new Path2D();
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  for (const polygon of polygons) for (const ring of polygon) {
    let last=ring[0];ring.forEach((c,i) => {if(i && i<ring.length-1 && Math.hypot(c[0]-last[0],c[1]-last[1])<tolerance)return;last=c;const [x,y]=project(c);if(i)path.lineTo(x,y);else path.moveTo(x,y);});
    path.closePath();
  }
  return path;
}

export class WorldMap {
  private ctx: CanvasRenderingContext2D;
  private statePaths: Path2D[];
  private provincePaths: Path2D[];
  private backdrop: Path2D[];
  private cache=document.createElement('canvas');
  private cacheKey=''; private cacheCamera={k:1,tx:0,ty:0}; private lastRender=0; private settleTimer=0;
  private hoverPoint:Coordinate|null=null; private hoverPending=false;
  private stateGrid=new Map<string,number[]>();
  private countryParts:{id:string;bounds:number[];paths:Path2D[]}[]=[];
  private countryArea=new Map<string,number>();
  private riverPaths:Path2D[]=[]; private mountainPaths:Path2D[]=[];
  private countries: Map<string,World['countries'][number]>;
  private stateIndex: Map<string,number>;
  private provinceIndex: Map<string,number>;
  private width=1; private height=1; private k=1; private tx=0; private ty=0;
  private baseScale=1; private initialized=false; private pending=false;
  private hoverIndex: number | null=null; private drag: {x:number;y:number;tx:number;ty:number;distance:number}|null=null;
  private pointers = new Map<number,Coordinate>(); private pinchDistance=0;
  private view: MapView={countryId:'GER',playerId:null,stateId:null,provinceId:null,lens:'political',cities:true,labels:true,terrain:true};
  onPick: (state: State, province: Province|null, cityId: string|null)=>void=()=>{};
  onHover: (state: State|null, province: Province|null, x:number,y:number)=>void=()=>{};
  onCamera: (zoom:number)=>void=()=>{};

  constructor(private canvas: HTMLCanvasElement,private world: World) {
    this.ctx=canvas.getContext('2d',{alpha:false})!;
    this.countries=new Map(world.countries.map(c=>[c.id,c]));
    this.statePaths=world.states.map(s=>pathOf(s.geometry));
    this.provincePaths=world.provinces.map(p=>pathOf(p.geometry));
    this.backdrop=world.background.map(pathOf);
    this.stateIndex=new Map(world.states.map((s,i)=>[s.id,i]));
    this.provinceIndex=new Map(world.provinces.map((p,i)=>[p.id,i]));
    for(const c of world.countries){
      this.countryArea.set(c.id,world.states.filter(s=>s.ownerId===c.id&&s.coreCountryIds.includes(c.id)).reduce((n,s)=>n+(s.bounds[2]-s.bounds[0])*(s.bounds[3]-s.bounds[1]),0));
      if(c.geometry){const polygons=c.geometry.type==='Polygon'?[c.geometry.coordinates]:c.geometry.coordinates;
        for(const coordinates of polygons){const points=coordinates.flat(),g:Geometry={type:'Polygon',coordinates};
          this.countryParts.push({id:c.id,bounds:[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))],paths:[pathOf(g,.18),pathOf(g,.04),pathOf(g)]});}}
    }
    world.states.forEach((s,i)=>{for(let x=Math.floor(s.bounds[0]/10);x<=Math.floor(s.bounds[2]/10);x++)for(let y=Math.floor(s.bounds[1]/10);y<=Math.floor(s.bounds[3]/10);y++){const key=x+','+y;const bucket=this.stateGrid.get(key)??[];bucket.push(i);this.stateGrid.set(key,bucket);}});
    this.mountainPaths=world.terrain.mountains.map(m=>pathOf(m.geometry));
    this.riverPaths=world.terrain.rivers.map(r=>{const path=new Path2D();const lines=r.geometry.type==='LineString'?[r.geometry.coordinates]:r.geometry.coordinates;for(const line of lines)line.forEach((p,i)=>{const[x,y]=project(p);if(i)path.lineTo(x,y);else path.moveTo(x,y);});return path;});
    new ResizeObserver(()=>this.resize()).observe(canvas);
    canvas.addEventListener('wheel',e=>{e.preventDefault();this.zoom(Math.exp(-e.deltaY*.0015),e.offsetX,e.offsetY);},{passive:false});
    canvas.addEventListener('pointerdown',e=>{
      canvas.setPointerCapture(e.pointerId);this.pointers.set(e.pointerId,[e.offsetX,e.offsetY]);
      if(this.pointers.size===2){const [a,b]=[...this.pointers.values()];this.pinchDistance=Math.hypot(a[0]-b[0],a[1]-b[1]);this.drag=null;}
      else this.drag={x:e.offsetX,y:e.offsetY,tx:this.tx,ty:this.ty,distance:0};
      canvas.classList.add('dragging');
    });
    canvas.addEventListener('pointermove',e=>{
      if(this.pointers.has(e.pointerId))this.pointers.set(e.pointerId,[e.offsetX,e.offsetY]);
      if(this.pointers.size===2){const [a,b]=[...this.pointers.values()];const d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(this.pinchDistance)this.zoom(d/this.pinchDistance,(a[0]+b[0])/2,(a[1]+b[1])/2);this.pinchDistance=d;return;}
      if(this.drag){const dx=e.offsetX-this.drag.x,dy=e.offsetY-this.drag.y;this.drag.distance=Math.max(this.drag.distance,Math.hypot(dx,dy));this.tx=this.drag.tx+dx;this.ty=this.drag.ty+dy;this.clamp();this.requestDraw();return;}
      this.hoverPoint=[e.offsetX,e.offsetY];
      if(!this.hoverPending){this.hoverPending=true;requestAnimationFrame(()=>{this.hoverPending=false;const point=this.hoverPoint;if(!point||this.drag)return;const hit=this.hit(...point),idx=hit?this.stateIndex.get(hit.state.id)!:null;if(idx!==this.hoverIndex){this.hoverIndex=idx;this.requestDraw();}this.onHover(hit?.state??null,hit?.province??null,...point);});}
    });
    const release=(e:PointerEvent)=>{
      if(e.type==='pointerup' && this.drag && this.drag.distance<6){const hit=this.hit(e.offsetX,e.offsetY);if(hit)this.onPick(hit.state,hit.province,hit.cityId);}
      this.pointers.delete(e.pointerId);this.pinchDistance=0;this.drag=null;canvas.classList.remove('dragging');clearTimeout(this.settleTimer);this.cacheKey='';this.requestDraw();
    };
    canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);
    canvas.addEventListener('pointerleave',()=>{this.hoverPoint=null;this.hoverIndex=null;this.onHover(null,null,0,0);this.requestDraw();});
    canvas.addEventListener('dblclick',e=>this.zoom(1.7,e.offsetX,e.offsetY));
  }
  update(view: MapView){this.view={...view};this.requestDraw();}
  private resize(){const rect=this.canvas.getBoundingClientRect();const oldW=this.width,oldH=this.height;this.width=rect.width;this.height=rect.height;const dpr=Math.min(devicePixelRatio||1,1.5);this.canvas.width=Math.round(this.width*dpr);this.canvas.height=Math.round(this.height*dpr);this.baseScale=Math.min(this.width/380,this.height/190);if(!this.initialized){this.fitWorld();this.initialized=true;}else{this.tx+=(this.width-oldW)/2;this.ty+=(this.height-oldH)/2;this.clamp();}this.requestDraw();}
  private centerX(){return this.width>1100?this.width/2+25:this.width/2;}
  fitWorld(){this.k=Math.min(this.width/380,this.height/190);this.tx=(this.width-360*this.k)/2;this.ty=(this.height-180*this.k)/2;this.requestDraw();}
  focusCountry(id:string){const country=this.countries.get(id);if(!country)return;const home=this.world.states.filter(s=>s.ownerId===id&&s.coreCountryIds.includes(id));if(!home.length){this.focusPoint(country.capital,5);return;}const capital=country.capital;const local=home.filter(s=>Math.abs(s.center[0]-capital[0])<45&&Math.abs(s.center[1]-capital[1])<35);const states=local.length?local:home;this.focusBounds([Math.min(...states.map(s=>s.bounds[0])),Math.min(...states.map(s=>s.bounds[1])),Math.max(...states.map(s=>s.bounds[2])),Math.max(...states.map(s=>s.bounds[3]))]);}
  focusPoint(coordinate:Coordinate,zoom=10){this.k=this.baseScale*zoom;const [x,y]=project(coordinate);this.tx=this.centerX()-x*this.k;this.ty=this.height/2-y*this.k;this.clamp();this.requestDraw();}
  focusState(id:string){const i=this.stateIndex.get(id);if(i!==undefined)this.focusBounds(this.world.states[i].bounds);}
  private focusBounds([x0,y0,x1,y1]:number[]){const space=this.width>1100?this.width-650:this.width>760?this.width-340:this.width;this.k=Math.min(this.baseScale*30,Math.max(this.baseScale*1.5,Math.min(space/Math.max(x1-x0+4,4),(this.height-170)/Math.max(y1-y0+4,4))));const [x,y]=project([(x0+x1)/2,(y0+y1)/2]);this.tx=this.centerX()-x*this.k;this.ty=this.height/2-y*this.k;this.clamp();this.requestDraw();}
  zoom(factor:number,x=this.centerX(),y=this.height/2){const next=Math.max(this.baseScale*.75,Math.min(this.baseScale*36,this.k*factor));const ratio=next/this.k;this.tx=x-(x-this.tx)*ratio;this.ty=y-(y-this.ty)*ratio;this.k=next;this.clamp();this.requestDraw();}
  pan(dx:number,dy:number){this.tx+=dx;this.ty+=dy;this.clamp();this.requestDraw();}
  private clamp(){this.tx=Math.max(-360*this.k+this.width*.15,Math.min(this.width*.85,this.tx));this.ty=Math.max(-180*this.k+this.height*.15,Math.min(this.height*.85,this.ty));}
  screenPoint(coordinate:Coordinate):Coordinate{const [x,y]=project(coordinate);return[x*this.k+this.tx,y*this.k+this.ty];}
  private visible(bounds:number[]){const [x0,y0]=this.screenPoint([bounds[0],bounds[3]]);const[x1,y1]=this.screenPoint([bounds[2],bounds[1]]);return x1>=0&&y1>=0&&x0<=this.width&&y0<=this.height;}
  private hit(x:number,y:number){
    if(this.view.cities){const city=this.world.cities.find(c=>{const [cx,cy]=this.screenPoint(c.mapCoordinate);return Math.hypot(cx-x,cy-y)<9;});if(city){return{state:this.world.states[this.stateIndex.get(city.stateId)!],province:this.world.provinces[this.provinceIndex.get(city.provinceId)!],cityId:city.id};}}
    const px=(x-this.tx)/this.k,py=(y-this.ty)/this.k,lng=px-180,lat=90-py;
    const ctx=this.ctx;ctx.save();ctx.setTransform(1,0,0,1,0,0);
    const candidates=this.stateGrid.get(Math.floor(lng/10)+','+Math.floor(lat/10))??[];
    for(let ci=candidates.length-1;ci>=0;ci--){const i=candidates[ci];const s=this.world.states[i],b=s.bounds;if(lng<b[0]||lng>b[2]||lat<b[1]||lat>b[3])continue;
      if(ctx.isPointInPath(this.statePaths[i],px,py,'evenodd')){let province:Province|null=null;for(const id of s.provinceIds){const pi=this.provinceIndex.get(id)!;if(ctx.isPointInPath(this.provincePaths[pi],px,py,'evenodd')){province=this.world.provinces[pi];break;}}ctx.restore();return{state:s,province,cityId:province?.cityId??null};}}
    ctx.restore();return null;
  }
  requestDraw(){if(this.pending)return;this.pending=true;requestAnimationFrame(()=>{this.pending=false;this.draw();});}
  private draw(){
    // Overscan keeps newly exposed edges available during a bitmap-only pan.
    const padding=180,dpr=Math.min(devicePixelRatio||1,1.5);
    const cacheWidth=Math.round((this.width+padding*2)*dpr),cacheHeight=Math.round((this.height+padding*2)*dpr);
    const key=JSON.stringify(this.view),sameSize=this.cache.width===cacheWidth&&this.cache.height===cacheHeight;
    const cameraSame=this.k===this.cacheCamera.k&&this.tx===this.cacheCamera.tx&&this.ty===this.cacheCamera.ty;
    const now=performance.now(),ratio=this.k/this.cacheCamera.k;
    const dx=this.tx-this.cacheCamera.tx*ratio,dy=this.ty-this.cacheCamera.ty*ratio;
    const covered=dx-padding*ratio<=0&&dy-padding*ratio<=0&&dx+(this.width+padding)*ratio>=this.width&&dy+(this.height+padding)*ratio>=this.height;
    const reuse=sameSize&&key===this.cacheKey&&(cameraSame||(now-this.lastRender<180&&covered&&ratio>.7&&ratio<1.4));
    if(!reuse){
      this.cache.width=cacheWidth;this.cache.height=cacheHeight;
      const previous={ctx:this.ctx,width:this.width,height:this.height,tx:this.tx,ty:this.ty};
      this.ctx=this.cache.getContext('2d',{alpha:false})!;this.width+=padding*2;this.height+=padding*2;this.tx+=padding;this.ty+=padding;
      try{this.drawBase();}finally{Object.assign(this,previous);}
      this.cacheKey=key;this.cacheCamera={k:this.k,tx:this.tx,ty:this.ty};this.lastRender=now;
    }else if(!cameraSame){
      clearTimeout(this.settleTimer);this.settleTimer=window.setTimeout(()=>{this.cacheKey='';this.requestDraw();},190);
    }
    const ctx=this.ctx,r=this.k/this.cacheCamera.k;
    ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#182c31';ctx.fillRect(0,0,this.canvas.width,this.canvas.height);
    ctx.setTransform(r,0,0,r,(this.tx-this.cacheCamera.tx*r-padding*r)*dpr,(this.ty-this.cacheCamera.ty*r-padding*r)*dpr);ctx.drawImage(this.cache,0,0);
    ctx.setTransform(dpr*this.k,0,0,dpr*this.k,dpr*this.tx,dpr*this.ty);
    if(this.hoverIndex!==null&&!this.drag){ctx.fillStyle='#fff5d820';ctx.fill(this.statePaths[this.hoverIndex],'evenodd');ctx.strokeStyle='#f1e2b0';ctx.lineWidth=1.4/this.k;ctx.stroke(this.statePaths[this.hoverIndex]);}
    ctx.setTransform(dpr,0,0,dpr,0,0);this.onCamera(this.k/this.baseScale);
  }
  private drawBase(){
    const ctx=this.ctx,dpr=Math.min(devicePixelRatio||1,1.5),zoom=this.k/this.baseScale;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#182c31';ctx.fillRect(0,0,this.width,this.height);
    const glow=ctx.createRadialGradient(this.width*.5,this.height*.4,0,this.width*.5,this.height*.4,this.width*.75);glow.addColorStop(0,'#294146');glow.addColorStop(1,'#14292d');ctx.fillStyle=glow;ctx.fillRect(0,0,this.width,this.height);
    ctx.save();ctx.translate(this.tx,this.ty);ctx.scale(this.k,this.k);
    // A subtle graticule keeps the screen readable when zoomed far out.
    ctx.strokeStyle='#8da5a112';ctx.lineWidth=.6/this.k;ctx.beginPath();for(let x=0;x<=360;x+=15){ctx.moveTo(x,0);ctx.lineTo(x,180);}for(let y=0;y<=180;y+=15){ctx.moveTo(0,y);ctx.lineTo(360,y);}ctx.stroke();
    for(const path of this.backdrop){ctx.fillStyle='#889494';ctx.globalAlpha=.28;ctx.fill(path,'evenodd');}ctx.globalAlpha=1;
    if(this.view.lens==='political'){
      for(const part of this.countryParts){if(!this.visible(part.bounds))continue;ctx.fillStyle=this.countries.get(part.id)!.color;ctx.fill(part.paths[zoom<3?0:zoom<9?1:2],'evenodd');}
    }
    for(let i=0;i<this.world.states.length;i++){
      const state=this.world.states[i];if(!this.visible(state.bounds))continue;
      const isCore=state.coreCountryIds.includes(this.view.playerId??this.view.countryId);
      ctx.fillStyle=this.view.lens==='cores'?(isCore?'#c6b276':'#52635f'):this.countries.get(state.ownerId)!.color;
      if(this.view.lens!=='political')ctx.fill(this.statePaths[i],'evenodd');
      if(this.view.lens==='states' || zoom>2.3 || state.id===this.view.stateId){ctx.strokeStyle='#17211e70';ctx.lineWidth=.7/this.k;ctx.stroke(this.statePaths[i]);}
    }
    if(this.view.lens==='provinces'||zoom>9){ctx.strokeStyle='#23302b75';ctx.lineWidth=.55/this.k;for(let i=0;i<this.world.provinces.length;i++){if(this.visible(this.world.provinces[i].bounds))ctx.stroke(this.provincePaths[i]);}}
    // Country borders draw after internal lines, and remain legible at world scale.
    ctx.strokeStyle='#17251fbb';ctx.lineWidth=1/this.k;
    for(const part of this.countryParts){if(!this.visible(part.bounds))continue;const path=part.paths[zoom<3?0:zoom<9?1:2];ctx.stroke(path);if(part.id===this.view.countryId){ctx.strokeStyle='#f0dd9b';ctx.lineWidth=1.5/this.k;ctx.stroke(path);ctx.strokeStyle='#17251fbb';ctx.lineWidth=1/this.k;}}
    if(this.view.terrain)this.drawTerrain(zoom);
    if(this.view.stateId){const i=this.stateIndex.get(this.view.stateId);if(i!==undefined){ctx.fillStyle='#e8d17b25';ctx.fill(this.statePaths[i],'evenodd');ctx.strokeStyle='#ffe9a3';ctx.lineWidth=2/this.k;ctx.stroke(this.statePaths[i]);}}
    if(this.view.provinceId){const i=this.provinceIndex.get(this.view.provinceId);if(i!==undefined){ctx.fillStyle='#fff0b450';ctx.fill(this.provincePaths[i],'evenodd');ctx.strokeStyle='#fff4c9';ctx.lineWidth=1.4/this.k;ctx.stroke(this.provincePaths[i]);}}
    ctx.restore();
    if(this.view.labels){this.drawLabels(zoom);if(this.view.terrain)this.drawTerrainLabels(zoom);}
    if(this.view.cities)this.drawCities(zoom);
    // Restrained cartographic framing.
    ctx.strokeStyle='#b9c4ad35';ctx.lineWidth=1;const m=16,n=17;for(const [x,y,sx,sy] of [[m,m,1,1],[this.width-m,m,-1,1],[m,this.height-m,1,-1],[this.width-m,this.height-m,-1,-1]]){ctx.beginPath();ctx.moveTo(x+n*sx,y);ctx.lineTo(x,y);ctx.lineTo(x,y+n*sy);ctx.stroke();}
  }
  private drawTerrain(zoom:number){
    const ctx=this.ctx;
    for(let i=0;i<this.world.terrain.mountains.length;i++){
      const m=this.world.terrain.mountains[i];if(!this.visible(m.bounds))continue;
      ctx.fillStyle='#3d382c30';ctx.fill(this.mountainPaths[i],'evenodd');
      if(zoom>2){ctx.save();ctx.clip(this.mountainPaths[i],'evenodd');ctx.strokeStyle='#ece3c54d';ctx.lineWidth=.65/this.k;
        const step=Math.max(.18,11/this.k),b=m.bounds;ctx.beginPath();
        const [vx0,vy0]=[(0-this.tx)/this.k-180,90-(this.height-this.ty)/this.k], [vx1,vy1]=[(this.width-this.tx)/this.k-180,90-(0-this.ty)/this.k];
        for(let x=Math.max(b[0],vx0);x<Math.min(b[2],vx1);x+=step)for(let y=Math.max(b[1],vy0);y<Math.min(b[3],vy1);y+=step){const[px,py]=project([x,y]);ctx.moveTo(px-step*.3,py);ctx.lineTo(px,py-step*.45);ctx.lineTo(px+step*.3,py);}ctx.stroke();ctx.restore();}
    }
    ctx.lineCap='round';ctx.lineJoin='round';
    for(let i=0;i<this.world.terrain.rivers.length;i++){const r=this.world.terrain.rivers[i];if(!this.visible(r.bounds)||(zoom<2&&r.rank>3)||(zoom<5&&r.rank>5))continue;ctx.strokeStyle='#79b6c8';ctx.lineWidth=(r.rank<3?1.5:1)/this.k;ctx.stroke(this.riverPaths[i]);}
    ctx.lineCap='butt';ctx.lineJoin='miter';
  }
  private drawTerrainLabels(zoom:number){
    if(zoom<4)return;const ctx=this.ctx;ctx.font='italic 11px "Malgun Gothic",sans-serif';ctx.textAlign='center';ctx.fillStyle='#e4dfc6a0';
    for(const m of this.world.terrain.mountains){if(!this.visible(m.bounds)||(m.bounds[2]-m.bounds[0])*this.k<100)continue;const[x,y]=this.screenPoint(m.center);ctx.fillText(m.name,x,y);}
    if(zoom<8)return;ctx.fillStyle='#b8e4f2';
    for(const r of this.world.terrain.rivers){if(!this.visible(r.bounds)||r.rank>4)continue;const lines=r.geometry.type==='LineString'?[r.geometry.coordinates]:r.geometry.coordinates;const line=lines[0],p=line[Math.floor(line.length/2)];if(p){const[x,y]=this.screenPoint(p);ctx.fillText(r.name,x,y-7);}}
  }
  private drawLabels(zoom:number){
    const ctx=this.ctx;ctx.textAlign='center';ctx.textBaseline='middle';
    const oceanLabels:[string,Coordinate][]=[['태 평 양',[-148,9]],['대 서 양',[-32,15]],['인 도 양',[76,-24]],['북 극 해',[0,78]]];
    if(zoom<3){ctx.fillStyle='#b4c7c04d';ctx.font='14px Georgia, serif';for(const [name,p] of oceanLabels){const[x,y]=this.screenPoint(p);ctx.fillText(name,x,y);}}
    const anchors:Record<string,Coordinate>={SOV:[92,61],USA:[-104,40],CAN:[-109,59],BRA:[-53,-10],AST:[134,-25],CHN:[105,35],RAJ:[79,23],GER:[11.5,51],FRA:[2.1,46.5],GBR:[-2.5,54],JPN:[138,38],ARG:[-64,-39],SAU:[45,24],PER:[54,32],ETH:[39,9],SAF:[25,-30],MON:[104,47],TUR:[34,39],SPR:[-4,40],POL:[24,52]};
    const major=new Set(['SOV','USA','CAN','BRA','AST','CHN','RAJ']);
    for(const country of this.world.countries){if(!country.playable)continue;const area=this.countryArea.get(country.id)??0;if(!area)continue;if(area*this.k*this.k<5200 && !major.has(country.id))continue;const p=anchors[country.id]??country.capital;const[x,y]=this.screenPoint(p);if(x<0||y<0||x>this.width||y>this.height)continue;ctx.font=`600 ${zoom<2?12:14}px "Malgun Gothic", sans-serif`;ctx.lineWidth=3;ctx.strokeStyle='#dfdbc53d';ctx.strokeText(country.name,x,y);ctx.fillStyle='#26352e';ctx.fillText(country.name,x,y);}
    if(zoom>6 && this.view.lens!=='political'){ctx.font='12px "Malgun Gothic",sans-serif';ctx.fillStyle='#17291fc4';for(const s of this.world.states){if(!this.visible(s.bounds)||s.cityIds.length)continue;const[x,y]=this.screenPoint(s.center);if((s.bounds[2]-s.bounds[0])*this.k>55)ctx.fillText(s.name,x,y);}}
  }
  private drawCities(zoom:number){
    const ctx=this.ctx;ctx.textBaseline='middle';ctx.textAlign='left';const occupied:number[][]=[];
    const cities=[...this.world.cities].sort((a,b)=>Number(b.ownerId===this.view.countryId)-Number(a.ownerId===this.view.countryId));
    for(const city of cities){const[x,y]=this.screenPoint(city.mapCoordinate);if(x<0||y<0||x>this.width||y>this.height)continue;
      ctx.fillStyle='#e9ddb7';ctx.strokeStyle='#25342d';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(x,y,zoom>3?3.5:2.3,0,Math.PI*2);ctx.fill();ctx.stroke();
      if(zoom<2.8 && !['london','berlin','moscow','tokyo','new-york','shanghai','cairo','sydney'].includes(city.id))continue;
      if(!this.view.labels)continue;ctx.font='12px "Malgun Gothic",sans-serif';const w=ctx.measureText(city.name).width+9;const rect=[x+5,y-8,x+w+8,y+8];
      if(occupied.some(r=>r[0]<rect[2]&&r[2]>rect[0]&&r[1]<rect[3]&&r[3]>rect[1]))continue;
      occupied.push(rect);ctx.lineWidth=3;ctx.strokeStyle='#26322ddd';ctx.strokeText(city.name,x+7,y);ctx.fillStyle='#f1ead6';ctx.fillText(city.name,x+7,y);
    }
  }
}
