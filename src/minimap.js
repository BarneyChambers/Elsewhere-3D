import {isBike} from './cycles/catalogue.js'
import {SIZE,HALF,GRID,TAU,tile,street,width,water} from './geo.js'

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
function paperTile(chart,canvas){
  const el=canvas.ownerDocument.createElement('canvas')
  el.width=el.height=side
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
    if(f.kind==='area'&&t.building){
      fill(c,f,o,t.shop||t.building==='retail'?'#b98255':t.ruins?'#715f53':roof)
      c.lineWidth=.57;c.strokeStyle='#443d33';c.stroke()
    }
    if(f.kind!=='line'||f.transit||t.bridge)continue
    if(t.railway||t.highway&&!street(t)){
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

function key(c,wide,x,y){
  const n=x<65&&y<83?side-42:0,bar=x<166&&y>side-64?side-146:0
  c.fillStyle=ink
  c.fillRect(n,0,42,66)
  c.fillRect(bar,side-42,146,42)
  c.fillStyle=ochre
  c.beginPath();c.moveTo(n+20,6);c.lineTo(n+9,31);c.lineTo(n+20,25);c.lineTo(n+31,31);c.fill()
  c.fillStyle=paper
  c.font='700 26px Barlow,sans-serif'
  c.fillText('N',n+13,57)
  const length=25*side/SIZE
  c.fillRect(bar+10,side-16,length,3)
  c.fillRect(bar+10,side-23,3,8);c.fillRect(bar+7+length,side-23,3,8)
  c.font='600 24px Barlow,sans-serif'
  c.fillText(wide?'50 m':'25 m',bar+81,side-13)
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

function survivor(c,yaw){
  c.save();c.translate(centre,centre);c.rotate(yaw)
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

export function minimap(g,canvas,enabled=true,objective,partner,meeting){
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
  const {c}=chart,wide=!!(g.driving||g.passenger||g.trainTrip||g.pilot||g.flight)
  const px=side/(wide?2*SIZE:SIZE)
  const x=Math.round(g.p[0]*px),z=Math.round(g.p[1]*px)
  const changed=gather(chart,canvas,g,px,x,z)
  const pin=!!g.marker,goal=g.marker||objective
  const route=pin&&g.route,next=route&&g.directions?.next
  const index=route&&g.navigator?.path===route?Math.max(1,g.navigator.index):1
  const team=localPixel(partner,px,x,z),rally=localPixel(meeting,px,x,z)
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
  if(!changed&&!moved&&chart.ready&&chart.peer===peer&&chart.team===team&&chart.rally===rally&&chart.x===x&&chart.z===z&&chart.wide===wide&&chart.yaw===g.camYaw&&
    chart.route===route&&chart.index===index&&chart.nextX===next?.[0]&&chart.nextZ===next?.[1]&&
    chart.pin===pin&&chart.goalX===goal?.[0]&&chart.goalZ===goal?.[1])return
  c.fillStyle=ink;c.fillRect(0,0,side,side)
  for(const card of chart.active)c.drawImage(card.el,card.x,card.y,px*SIZE,px*SIZE)
  if(goal){
    const dx=goal[0]*px-x,dz=goal[1]*px-z
    const k=Math.max(1,Math.max(Math.abs(dx),Math.abs(dz))/(centre-17))
    const mx=centre+dx/k,my=centre+dz/k
    if(pin)course(c,route,index,x-centre,z-centre,px,next,mx,my)
    key(c,wide,mx,my)
    beacon(c,mx,my,pin?cyan:'#ff9a5b',k>1?Math.atan2(dx,-dz):null)
  }else key(c,wide)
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
