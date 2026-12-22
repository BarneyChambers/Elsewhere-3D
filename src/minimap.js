import {visibleCamp,activeRadius,lightRadius,drawCoverage} from './camp-light.js'
import {harbourMark,drawHarbourMark} from './harbour-chart.js'
import {raidBeacon} from './raid-alert.js'
import {keyName} from './key-bindings.js'
import {isBike} from './cycles/catalogue.js'
import {SIZE,HALF,GRID,TAU,tile,street,width,water,dist,basis,sub,unit,middle,dot} from './geo.js'

// The chart is north up like the field map. One sector across on foot,
// two behind the wheel. CSS can resize it without repainting the sectors.
const side=320,centre=side/2,ink='#0a202a',paper='#fff0ca',ochre='#ffc35a',cyan='#a0f6ed'
const sheets=new WeakMap()
function start(canvas){
  const chart={c:canvas.getContext('2d',{alpha:false}),ready:false,active:[],probe:[0,0],
    cards:[],seen:new WeakMap(),stamp:0}
  canvas.addEventListener('contextrestored',()=>{chart.ready=false})
  sheets.set(canvas,chart)
  return chart
}

// Reuse a 3 × 3 ring even when a trip crosses thousands of sectors.
// An identity stamp avoids retaining old sector data after it streams out.
const slot=n=>(n%3+3)%3
function paperTile(chart,canvas,size=side){
  const el=canvas.ownerDocument.createElement('canvas')
  el.width=el.height=size
  const card={el,c:el.getContext('2d',{alpha:false}),stamp:0}
  el.addEventListener('contextrestored',()=>{card.stamp=0;chart.ready=false})
  return card
}
const green='#435747',pool='#39758d',roof='#9a8269'
const cover={forest:'#354e40',wood:'#354e40',grass:'#50644d',meadow:'#566546',
  steppe:'#776f52',savanna:'#796f4c',scrub:'#625e46',tundra:'#5e6454',upland:'#516048',
  taiga:'#354e40',rainforest:'#305248',desert:'#9a825e',dunes:'#aa9367',
  alpine:'#716f60',scree:'#716f60',glacier:'#7b8784',grassland:'#50644d',heath:'#536147',
  commercial:'#40494a',industrial:'#525251',retail:'#494c46',residential:'#3a4744',
  farmland:'#697048',farmyard:'#6d654e',orchard:'#4c6344',park:'#486846',garden:'#486846',
  beach:'#a89a70',sand:'#a89a70',wetland:'#44655c',bare_rock:'#716f60',ice:'#7b8784'}
const ocean=new Set(['ocean','lake','pond'])
const railDash=[1,2],noDash=[]
function path(c,ring,o){
  c.moveTo(ring[0][0]-o[0],ring[0][1]-o[1])
  for(let i=1;i<ring.length;i++)c.lineTo(ring[i][0]-o[0],ring[i][1]-o[1])
}
function fill(c,f,o,colour){
  c.beginPath();path(c,f.p,o);c.closePath()
  if(f.holes)for(const hole of f.holes){path(c,hole,o);c.closePath()}
  c.fillStyle=colour;c.fill('evenodd')
}
// Four-metre contours from the ground grid. Work in sector coordinates
// to preserve sub-metre detail even near the edge of the projection.
function contours(c,h){
  const step=SIZE*2/GRID,stride=GRID+1
  c.beginPath()
  for(let j=0;j<GRID;j+=2)for(let i=0;i<GRID;i+=2){
    const k=i+j*stride,a=h[k],b=h[k+2],d=h[k+stride*2],e=h[k+stride*2+2]
    const low=Math.min(a,b,d,e),high=Math.max(a,b,d,e)
    // Limit the density on sheer cliffs.
    const gap=high-low>64?16:4
    for(let y=(Math.floor(low/gap)+1)*gap;y<=high;y+=gap){
      const x=i*SIZE/GRID-HALF,z=j*SIZE/GRID-HALF
      let start=true
      if((a<y)!==(b<y)){c.moveTo(x+step*(y-a)/(b-a),z);start=false}
      if((b<y)!==(e<y)){
        const v=z+step*(y-b)/(e-b)
        if(start)c.moveTo(x+step,v)
        else c.lineTo(x+step,v)
        start=!start
      }
      if((d<y)!==(e<y)){
        const u=x+step*(y-d)/(e-d)
        if(start)c.moveTo(u,z+step)
        else c.lineTo(u,z+step)
      }
      if((a<y)!==(d<y))c.lineTo(x,z+step*(y-a)/(d-a))
    }
  }
  c.strokeStyle='#d0c28c55';c.lineWidth=.6;c.stroke()
}
function woodland(c,d){
  c.beginPath()
  for(const s of d.solids)if(s.tree&&!s.tree.fall){
    const x=s.a[0]-d.origin[0],z=s.a[1]-d.origin[1],r=Math.min(3,s.tree.h*.21)
    c.moveTo(x+r,z);c.arc(x,z,r,0,TAU)
  }
  c.fillStyle='#547250';c.fill()
  c.strokeStyle='#243f31';c.lineWidth=.65;c.stroke()
}
// Follow the same one-metre water samples used for walking, including
// islands, seasonal banks and the open strip beneath a mapped bridge.
function shore(c,mask){
  c.beginPath()
  for(let j=0;j<SIZE;j++){
    const row=j*SIZE
    for(let x=0;x<SIZE;){
      if(!mask[row+x]){x++;continue}
      const start=x++
      while(x<SIZE&&mask[row+x])x++
      c.rect(start-HALF,j-HALF,x-start,1)
    }
  }
  c.fillStyle=pool;c.fill()
}
function print(card,d){
  const {c}=card,{origin:o,features}=d
  const biome=d.env?.biome
  c.setTransform(side/SIZE,0,0,side/SIZE,centre,centre)
  c.lineCap='round';c.lineJoin='round'
  c.fillStyle=!d.shore&&ocean.has(biome)?pool:cover[biome]||green
  c.fillRect(-HALF,-HALF,SIZE,SIZE)
  for(const f of features){
    const t=f.tags
    if(f.kind!=='area'||t.building||water(t))continue
    const hue=cover[t.natural]||cover[t.landuse]||cover[t.leisure]||
      (t.amenity==='parking'||t.aeroway||f.port?.kind==='deck'?'#60635b':null)
    if(hue)fill(c,f,o,hue)
  }
  contours(c,d.heights)
  woodland(c,d)
  if(d.shore)shore(c,d.shore)
  for(const f of features){
    const t=f.tags
    if(harbourMark(f)){
      drawHarbourMark(c,f,p=>sub(p,o))
      continue
    }
    if(f.kind==='area'&&t.building){
      fill(c,f,o,t.shop||t.building==='retail'?'#b98255':t.ruins?'#715f53':roof)
      c.lineWidth=.57;c.strokeStyle='#443d33';c.stroke()
    }
    if(f.kind!=='line'||f.transit||t.bridge)continue
    if(t.railway==='platform_edge'){
      c.beginPath();path(c,f.p,o)
      c.lineWidth=1.25;c.strokeStyle='#e6bc57';c.stroke()
    }else if(t.railway||t.highway&&!street(t)){
      c.beginPath();path(c,f.p,o)
      c.lineWidth=t.railway?1.8:1
      c.strokeStyle=t.railway?'#262c2a':'#898c78'
      if(t.railway)c.setLineDash(railDash)
      c.stroke()
      if(t.railway)c.setLineDash(noDash)
    }
  }
  // Case all roads before filling any of them so junctions remain open.
  // Lay elevated crossings after water, paths and ordinary streets.
  for(let pass=0;pass<3;pass++)for(const f of features){
    const t=f.tags,bridge=t.bridge||t.man_made==='pier'
    if(f.kind!=='line'||f.transit||(bridge?pass!==2:pass===2||!street(t)&&!t.aeroway))continue
    c.beginPath();path(c,f.p,o)
    const w=width(t)
    c.lineCap=bridge?'butt':'round'
    if(!pass||bridge){
      c.strokeStyle=bridge?ink:'#303d3d'
      let span=w+(bridge?2.5:1.55)
      if(bridge&&d.crossings)for(const deck of d.crossings){
        if(deck.id===f.id)span=Math.max(span,deck.r*2+.5)
      }
      c.lineWidth=span;c.stroke()
    }
    if(pass){
      c.strokeStyle=bridge?'#efc382':t.tunnel?'#767769':w>=8?'#dccca6':'#bcb393'
      c.lineWidth=w;c.stroke()
    }
  }
}

function gather(chart,canvas,g,px,x,z){
  const {probe,active,cards,seen}=chart
  const size=px*SIZE,left=tile((x-centre)/px),top=tile((z-centre)/px)
  let changed=false,count=0
  for(let j=top,y=centre-z+(top-.5)*size;y<side;j++,y+=size){
    probe[1]=j*SIZE
    for(let i=left,u=centre-x+(left-.5)*size;u<side;i++,u+=size){
      probe[0]=i*SIZE
      const d=g.space.get(probe)
      if(!d)continue
      const k=slot(i)+slot(j)*3
      const card=cards[k]??=paperTile(chart,canvas)
      if(!card.stamp||seen.get(d)!==card.stamp||card.wet!==d.wetLimit){
        print(card,d)
        card.wet=d.wetLimit
        seen.set(d,card.stamp=++chart.stamp)
        changed=true
      }
      card.x=u;card.y=y
      if(active[count]!==card)changed=true
      active[count++]=card
    }
  }
  if(active.length!==count){active.length=count;changed=true}
  return changed
}

// A stair, platform and street can share a plan position. Match the actual
// support polygon to the owner of the station, even across a sector seam.
export function metroLocation(g){
  if(g.flight||g.pilot||g.helm||g.trainTrip)return null
  const floor=g.space.metro?.(g.p,g.y)
  if(!floor)return null
  const {id,y}=floor,depth=Math.max(0,Math.round(g.space.height(g.p)-y))
  const sector=g.space.get(g.p),surface=sector?.underground?.find(s=>s.id===id),refuge=surface?.refuge
  // A branch can contain its own protected rooms. Passing either
  // threshold only reveals that room, even if its door closes again.
  let inside
  if(refuge){
    let door
    for(const d of g.space.metroSectors)door??=d.doors.find(f=>f.id===refuge)
    if(!door?.out||dot(sub(g.p,door.p),door.out)<0)inside=refuge
  }
  if(surface?.branch){
    const below=Math.round(surface.datum-y)
    return {y,depth,title:surface.site,branch:surface.branch,...(inside&&{refuge:inside}),
      ...(surface.bunker&&{bunker:surface.code,room:surface.planName||(surface.structure.a?'Stairs':'Passage')}),
      label:surface.code+' · '+(below>0?below+' m below rail':'Rail access')}
  }
  if(inside){
    let title='Underground'
    for(const d of g.space.metroSectors)for(const s of d.metroStops||[])if(refuge===s.id+'/refuge')title=s.name
    return {y,depth,title,label:'Refuge',refuge}
  }
  for(const d of g.space.metroSectors)for(const s of d.metroStops||[]){
    if(!id.startsWith(s.id+'/floor'))continue
    const index=s.platforms.findIndex(p=>Math.abs(p.y+.3-y)<.65)
    let label='Stairs'
    if(index>=0){
      const up=s.platforms[index-1]?.line.ref||'Exit',down=s.platforms[index+1]?.line.ref
      label=s.platforms[index].line.ref+' · Platform '+(index+1)+' · ↑ '+up+(down?' ↓ '+down:'')
    }else if(Math.abs(y-s.y-6.3)<.65)label='Ticket hall · ↓ '+s.platforms[0].line.ref
    return {y,depth,title:s.name,label}
  }
  const tunnel=sector?.features.find(f=>f.id===id)?.underworld
  return {y,depth,title:tunnel?'Metro tunnel':'Underground',label:tunnel?.ref||''}
}

// All distances on a station plan are in metres. The arrow points uphill
// on the switchbacks and out of the station at an open platform end.
function chevron(c,q,x,r,colour){
  c.beginPath();c.moveTo(...q(x-r,-r));c.lineTo(...q(x,0));c.lineTo(...q(x-r,r))
  c.lineWidth=r*.95;c.strokeStyle=ink;c.stroke()
  c.lineWidth=r*.55;c.strokeStyle=colour;c.stroke()
}
const metroPx=5,planSide=480
function revealed(space,metro,id){
  return metro.branch===id||metro.refuge===id||space.open.has(id)&&!space.blocked.has(id)
}
// The field map and the cached HUD sheet share the same surveyed floors,
// current height and door visibility. Never infer a room from a street lot.
export function metroPlan(sectors,space,metro,y=metro.y){
  const lines=new Map(),refuges=new Map(),floors=[],walls=[],stairs=[],platforms=[]
  function visible(id){
    if(!id)return true
    if(!refuges.has(id))refuges.set(id,revealed(space,metro,id))
    return refuges.get(id)
  }
  for(const d of sectors)for(const f of d.features)if(f.underworld)lines.set(f.id,f.underworld)
  for(const d of sectors){
    for(const s of d.underground){
      const {a,b,start,end=start}=s.structure
      if(y<Math.min(start,end)-1.6||y>Math.max(start,end)+1.6)continue
      if(!visible(s.branch)||!visible(s.refuge))continue
      if(!lines.has(s.id)&&a&&Math.abs(start-end)>.24*dist(a,b))stairs.push(s)
      else floors.push(s)
    }
    for(const wall of d.solids){
      if(!wall.metro||wall.door||wall.y>y+1.5||wall.y+wall.h<y+.15)continue
      if(visible(wall.branch)&&visible(wall.refuge))walls.push(wall)
    }
    for(const s of d.metroStops||[])for(const deck of s.platforms)
      if(Math.abs(deck.y+.3-y)<=1.6)platforms.push({s,deck})
  }
  return {floors,stairs,walls,platforms,lines,refuges}
}

export function drawMetroPlan(c,{floors,stairs,walls,platforms,lines},o){
  c.lineCap='round';c.lineJoin='round'
  for(const s of floors){
    const {a,b}=s.structure,line=lines.get(s.id)
    // The raised island, carriage floors and the lower track bed occupy
    // complementary polygons. Honour cut-outs for trains and stairwells.
    fill(c,s,o,line||s.holes?.length>1?'#365462':'#78989d')
    if(line&&a){
      c.beginPath();path(c,[a,b],o)
      c.lineWidth=1.6;c.strokeStyle=ink;c.stroke()
      c.lineWidth=.92;c.strokeStyle=line.colour;c.stroke()
    }
  }
  for(const s of stairs){
    const {a,b,start,end}=s.structure
    fill(c,s,o,ochre)
    const q=basis(sub(middle(a,b),o),unit(start>end?sub(a,b):sub(b,a)))
    for(const x of [-1.3,.4,2.1])chevron(c,q,x,.75,paper)
  }
  c.beginPath()
  for(const wall of walls)path(c,[wall.a,wall.b],o)
  c.lineWidth=.61;c.strokeStyle='#e4eddc';c.stroke()
  for(const {s,deck} of platforms){
    for(const sign of [-1,1])if(deck.open[sign<0?0:1]){
      const q=basis(sub(s.centre,o),[sign*deck.u[0],sign*deck.u[1]])
      c.beginPath();c.moveTo(...q(28,0));c.lineTo(...q(32,0))
      c.strokeStyle=deck.line.colour;c.lineWidth=1.4;c.stroke()
      chevron(c,q,30.5,2.3,paper)
    }
  }
}

// A single overscanned sheet keeps stair flights and centre-owned walls
// intact at a seam. Pan the raster until the player uses up its 16 m margin.
function gatherPlan(chart,canvas,g,metro,x,z){
  const card=chart.plan??=paperTile(chart,canvas,planSide)
  const y=Math.round(metro.y*2)/2,margin=(planSide-side)/2
  let changed=!card.stamp||card.y!==y||Math.abs(card.x-x)>margin||Math.abs(card.z-z)>margin
  if(!changed)for(const [id,shown] of card.refuges){
    if(shown!==revealed(g.space,metro,id)){changed=true;break}
  }
  if(!changed){
    let count=0
    for(const d of g.space.metroSectors){
      if(!card.sectors.has(d)){changed=true;break}
      count++
    }
    if(count!==card.count)changed=true
  }
  if(changed){
    const sectors=[],extent=HALF+planSide/(2*metroPx)+36
    for(const d of g.space.metroSectors)
      if(Math.abs(d.origin[0]-x/metroPx)<extent&&Math.abs(d.origin[1]-z/metroPx)<extent)sectors.push(d)
    const plan=metroPlan(sectors,g.space,metro,y),{c}=card
    card.refuges=plan.refuges
    c.setTransform(1,0,0,1,0,0)
    c.fillStyle='#0c1922';c.fillRect(0,0,planSide,planSide)
    c.setTransform(metroPx,0,0,metroPx,planSide/2,planSide/2)
    drawMetroPlan(c,plan,[x/metroPx,z/metroPx])
    card.sectors=new WeakSet(g.space.metroSectors)
    card.count=g.space.metroSectors.size
    card.x=x;card.z=z;card.y=y;card.stamp=++chart.stamp
  }
  return changed
}

function key(c,wide,x,y,metro,large){
  const w=large?161:146,h=large?48:42
  const n=x<65&&y<83?side-42:0,bar=x<w+20&&y>side-h-22?side-w:0
  c.fillStyle=ink
  c.fillRect(n,0,42,66)
  c.fillRect(bar,side-h,w,h)
  c.fillStyle=ochre
  c.beginPath();c.moveTo(n+20,6);c.lineTo(n+9,31);c.lineTo(n+20,25);c.lineTo(n+31,31);c.fill()
  c.fillStyle=paper
  c.font='700 26px Barlow,sans-serif'
  c.fillText('N',n+13,57)
  const length=metro?10*metroPx:25*side/SIZE
  c.fillRect(bar+10,side-16,length,3)
  c.fillRect(bar+10,side-23,3,8);c.fillRect(bar+7+length,side-23,3,8)
  c.font=large?'600 32px Barlow,sans-serif':'600 26px Barlow,sans-serif'
  c.fillText(metro?'10 m':wide?'50 m':'25 m',bar+81,side-13)
}

function beacon(c,x,y,tint,angle){
  c.save();c.translate(x,y);c.beginPath()
  if(angle!=null){
    c.rotate(angle)
    c.moveTo(0,-13);c.lineTo(12,7);c.lineTo(-12,7);c.closePath()
  }else{
    c.moveTo(0,-14);c.lineTo(12,0);c.lineTo(0,14);c.lineTo(-12,0);c.closePath()
  }
  c.strokeStyle=ink;c.lineWidth=7;c.lineJoin='round';c.stroke()
  c.fillStyle=tint;c.fill()
  if(angle==null){
    c.fillStyle=ink;c.beginPath();c.arc(0,0,4,0,TAU);c.fill()
  }
  c.restore()
}

// Use only the live route. A long intercity journey should cost the same
// as a short one here. The navigation window advances with the driver.
const pinDash=[5,7]
function course(c,path,index,x,z,px,next,mx,my){
  c.save();c.lineJoin='round';c.lineCap='round';c.beginPath()
  if(path?.length>1){
    const start=path[index-1]
    c.moveTo(start[0]*px-x,start[1]*px-z)
    for(let i=index;i<path.length&&i<index+128;i++){
      const dx=path[i][0]*px-x,dy=path[i][1]*px-z
      c.lineTo(dx,dy)
      if(dx< -side||dy< -side||dx>2*side||dy>2*side)break
    }
    c.strokeStyle=ink;c.lineWidth=9;c.stroke()
    c.strokeStyle=cyan;c.lineWidth=5;c.stroke()
  }else{
    c.moveTo(centre,centre);c.lineTo(mx,my)
    c.setLineDash(pinDash);c.strokeStyle=cyan;c.lineWidth=3;c.stroke()
  }
  if(next){
    c.translate(next[0]*px-x,next[1]*px-z)
    c.beginPath();c.arc(0,0,6,0,TAU)
    c.fillStyle=cyan;c.fill();c.lineWidth=3;c.strokeStyle=ink;c.stroke()
  }
  c.restore()
}

export function survivor(c,yaw,x=centre,y=centre){
  c.save();c.translate(x,y);c.rotate(yaw)
  c.beginPath();c.moveTo(0,0);c.arc(0,0,55,-1.571-.47,-1.571+.47);c.closePath()
  c.fillStyle='#ffc45c42';c.fill()
  c.beginPath();c.moveTo(0,-22);c.lineTo(15,17);c.lineTo(0,10);c.lineTo(-15,17);c.closePath()
  c.lineJoin='round';c.strokeStyle=ink;c.lineWidth=9;c.stroke()
  c.fillStyle=ochre;c.fill();c.lineWidth=2.5;c.strokeStyle=paper;c.stroke()
  c.restore()
}

// The compass handles distant expedition signals. Cache only the pixel
// address so a moving teammate out of range costs no extra repaints.
function localPixel(p,px,x,z){
  if(!p)return 0
  const i=centre+Math.round(p[0]*px)-x,j=centre+Math.round(p[1]*px)-z
  return i>=13&&i<=side-13&&j>=13&&j<=side-13?j*side+i:0
}

function expeditionMark(c,pixel,flag,colour='#93f3c4'){
  c.save();c.translate(pixel%side,Math.floor(pixel/side));c.beginPath()
  c.lineJoin='round';c.lineCap='round';c.strokeStyle=ink;c.lineWidth=6
  if(flag){
    c.moveTo(-5,10);c.lineTo(-5,-10);c.lineTo(10,-4);c.lineTo(-5,2)
    c.stroke();c.fillStyle='#ffe082';c.fill()
    c.strokeStyle=c.fillStyle;c.lineWidth=2;c.stroke()
  }else{
    c.arc(0,0,10,0,TAU);c.stroke()
    c.fillStyle=colour;c.fill()
    c.fillStyle=ink;c.beginPath();c.arc(0,-3,3.5,0,TAU);c.fill()
    c.beginPath();c.arc(0,7,6,Math.PI,TAU);c.fill()
  }
  c.restore()
}

// An expired fire, a picked-up lamp or a rotated preview can change
// coverage without moving the player. Compare in chart pixels.
function campLights(chart,g,px,x,z){
  const dots=chart.lights??=[]
  let size=0
  function mark(b,radius){
    if(!radius)return
    const dx=centre+Math.round(b.p[0]*px)-x,dy=centre+Math.round(b.p[1]*px)-z
    const r=Math.abs(radius)*px
    if(dx< -r||dy< -r||dx>side+r||dy>side+r)return
    if(dots[size]!==dx||dots[size+1]!==dy||dots[size+2]!==radius)chart.ready=false
    dots[size++]=dx;dots[size++]=dy;dots[size++]=radius
  }
  if(g.mode==='survival'){
    for(const b of visibleCamp(g))mark(b,activeRadius(b,g.clock,g.y))
    const plan=g.placement?.plan
    if(plan&&!plan.reason)mark(plan,-lightRadius(plan.type))
  }
  if(dots.length!==size){chart.ready=false;dots.length=size}
  return dots
}

export function minimap(g,canvas,enabled=true,objective,partner,meeting,metro=metroLocation(g)){
  if(!enabled||g.glasses||g.photo||g.dead||g.driving&&g.telemetry&&!isBike(g.vehicles?.[g.driving])){
    if(!canvas.hidden){
      canvas.hidden=true
      const chart=sheets.get(canvas)
      if(chart){chart.route=null;chart.ready=false}
    }
    return
  }
  if(canvas.hidden)canvas.hidden=false
  const chart=sheets.get(canvas)||start(canvas)
  const large=canvas.ownerDocument.documentElement?.dataset?.hud>100
  if(chart.large!==large){chart.large=large;chart.ready=false}
  const shortcut=g.placement||g.trainTrip?'':keyName('map')
  if(chart.mapKey!==shortcut){
    chart.mapKey=shortcut
    canvas.setAttribute?.('aria-label','Minimap, north up.'+(shortcut?' Press '+shortcut+' for the local map.':''))
  }
  const {c}=chart,wide=!!(g.driving||g.passenger||g.trainTrip||g.pilot||g.helm||g.flight)
  const px=metro?metroPx:side/(wide?2*SIZE:SIZE)
  const x=Math.round(g.p[0]*px),z=Math.round(g.p[1]*px)
  const lights=campLights(chart,g,px,x,z)
  const changed=metro?gatherPlan(chart,canvas,g,metro,x,z):gather(chart,canvas,g,px,x,z)
  if(chart.metro!==!!metro){chart.metro=!!metro;chart.ready=false}
  const pin=!metro&&!!g.marker,goal=!metro&&(g.marker||objective)
  const route=pin&&!g.directions?.bearing&&g.route,next=route&&g.directions?.next
  const index=route&&g.navigator?.path===route?Math.max(1,g.navigator.index):1
  const team=localPixel(partner,px,x,z),rally=localPixel(meeting,px,x,z)
  const danger=!metro&&localPixel(raidBeacon(g),px,x,z)
  const dangerPhase=danger&&g.raids.notice.phase
  const peer=g.peer&&!g.peer.passenger&&!g.passenger?localPixel(g.peer.p,px,x,z):0
  // Nearby players get dots. Keep the larger, labelled marker for the
  // current partner only, and reuse the canvas when no dot crossed a pixel.
  const dots=chart.dots??=[]
  let count=0,moved=false
  if(g.peers?.length>1)for(const a of g.peers){
    if(a.passenger||a===g.peer)continue
    const pixel=localPixel(a.p,px,x,z)
    if(!pixel||pixel===peer)continue
    if(dots[count]!==pixel)moved=true
    dots[count++]=pixel
  }
  if(dots.length!==count){moved=true;dots.length=count}
  if(!changed&&!moved&&chart.ready&&chart.danger===danger&&chart.dangerPhase===dangerPhase&&chart.peer===peer&&chart.team===team&&chart.rally===rally&&chart.x===x&&chart.z===z&&chart.wide===wide&&chart.yaw===g.camYaw&&
    chart.route===route&&chart.index===index&&chart.nextX===next?.[0]&&chart.nextZ===next?.[1]&&
    chart.pin===pin&&chart.goalX===goal?.[0]&&chart.goalZ===goal?.[1])return
  c.fillStyle=ink;c.fillRect(0,0,side,side)
  if(metro){
    const card=chart.plan,margin=(planSide-side)/2
    c.drawImage(card.el,card.x-x-margin,card.z-z-margin,planSide,planSide)
  }else for(const card of chart.active)c.drawImage(card.el,card.x,card.y,px*SIZE,px*SIZE)
  for(let i=0;i<lights.length;i+=3)
    drawCoverage(c,lights[i],lights[i+1],Math.abs(lights[i+2])*px,lights[i+2]<0)
  if(goal){
    const dx=goal[0]*px-x,dz=goal[1]*px-z
    const k=Math.max(1,Math.max(Math.abs(dx),Math.abs(dz))/(centre-17))
    const mx=centre+dx/k,my=centre+dz/k
    if(pin)course(c,route,index,x-centre,z-centre,px,next,mx,my)
    key(c,wide,mx,my,metro,large)
    beacon(c,mx,my,pin?cyan:'#ff9a5b',k>1?Math.atan2(dx,-dz):null)
  }else key(c,wide,undefined,undefined,metro,large)
  if(danger&&dangerPhase!=='safe'){
    c.save();c.translate(danger%side,Math.floor(danger/side))
    c.beginPath();c.moveTo(0,-12);c.lineTo(12,0);c.lineTo(0,12);c.lineTo(-12,0);c.closePath()
    c.strokeStyle=ink;c.lineWidth=3;c.stroke()
    c.fillStyle=dangerPhase==='clear'?'#93f3c4':dangerPhase==='hostile'?'#ff7855':'#ffcd64';c.fill()
    c.fillStyle=ink;c.fillRect(-1.6,-6,3.2,7);c.fillRect(-1.6,3,3.2,3)
    c.restore()
  }
  chart.danger=danger;chart.dangerPhase=dangerPhase
  if(rally)expeditionMark(c,rally,true)
  if(team)expeditionMark(c,team,false)
  if(dots.length){
    c.fillStyle='#9bdcff'
    for(const pixel of dots)c.fillRect(pixel%side-2,Math.floor(pixel/side)-2,4,4)
  }
  if(peer)expeditionMark(c,peer,false,'#9bdcff')
  chart.team=team;chart.rally=rally;chart.peer=peer
  survivor(c,g.camYaw)
  chart.route=route;chart.index=index;chart.nextX=next?.[0];chart.nextZ=next?.[1]
  chart.pin=pin;chart.goalX=goal?.[0];chart.goalZ=goal?.[1]
  chart.x=x;chart.z=z;chart.wide=wide;chart.yaw=g.camYaw
  chart.ready=canvas.ownerDocument.fonts?.status!=='loading'
}
