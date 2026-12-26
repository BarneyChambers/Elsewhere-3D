import {add,at,basis,dist,hash,lerp,middle,normal,pad,segDist2,segments,unit,sub} from './geo.js'
import {T} from './mesh.js'
import {militaryPlan} from './military-plan.js'
import {militaryGate,sentryTower} from './military-gates.js'

const iron=0x373e3b,wire=0x535d58,steel=0x81847a,fabric=0x62664c
const ivory=0xe8e0c4,amber=0xf5b74c

// The expanded metal is a cutout in the same mesh as the rails. The
// wire follows both end elevations, including on steep hillside plots.
function bay(tile,a,b,u,screen,inner){
  const m=tile.base,n=tile.near,v=normal(u),len=dist(a,b),y=tile.h(a),h=tile.h(b)
  const high=inner?2.64:2.25
  const point=(p,z,e)=>at(add(p,v,z),e)
  function panel(shift,base,top,c,t,w,d){
    m.quad(point(a,shift,y+base),point(b,shift,h+base),point(b,shift,h+top),point(a,shift,y+top),c,t,w,d)
  }
  function strand(d,r,offset=0,batch=m,c=iron){
    batch.beam(point(a,offset,y+d),point(b,offset,h+d),r,c,T.metal,4)
  }
  m.pole(a,y-.17,high+.31,.078,iron,T.metal,5)
  panel(0,screen?1.43:.015,high,wire,T.screen,len*2.1,screen?2.6:5.4)
  if(screen){
    panel(0,-.09,1.48,fabric,T.clothDark,len*.54,1.4)
    strand(1.46,.038)
  }
  strand(.143,.048)
  strand(high,.054)
  n.beam(at(a,y+high),point(a,.31,y+high+.43),.042,iron,T.metal,4)
  strand(high+.21,.017,.15,n,wire)
  strand(high+.41,.017,.3,n,wire)
  // Small crossed barbs in the close pass only.
  if(inner)for(const t of [.14,.5,.86]){
    const k=lerp(a,b,t),height=y+(h-y)*t
    for(const s of [-1,1])n.beam(point(add(k,u,-.09),.13,height+high+.21-s*.093),
      point(add(k,u,.09),.17,height+high+.21+s*.093),.014,wire,T.metal,3)
  }
  const bottom=Math.min(y,h)-.13
  tile.solid(a,b,bottom,Math.max(y,h)-bottom+high+.22,null,.066)
}

export function boundary(tile,f){
  const lanes=militaryPlan(f).lanes
  const ring={p:[...f.p,f.p[0]]}
  segments(ring,pad(tile.box,6),(a,b,u,v,start,end,length,index)=>{
    const count=Math.ceil(length/5.6),spacing=length/count
    for(let j=Math.max(0,Math.floor(start/spacing));j<Math.min(count,Math.ceil(end/spacing));j++){
      const from=lerp(a,b,j/count),to=lerp(a,b,(j+1)/count),p=middle(from,to)
      if(!tile.owns(p))continue
      // Regular pedestrian breaches, and broad gates wherever a service
      // lane meets the real polygon. Never obstruct an existing through way.
      if((j+index*3)%19===11||lanes.some(l=>segDist2(l.b,from,to)<7.6**2))continue
      if(tile.paths.some(path=>path.p.some((q,i)=>i&&segDist2(p,path.p[i-1],q)<13**2)))continue
      bay(tile,from,to,u,j%17<4,false)
      if(j%12===4){
        const y=tile.h(p)
        tile.base.box(p,y+1.26,1.89,.72,.114,iron,T.metal,u,true)
        for(const side of [-1,1])tile.label(add(p,v,side*.062),u,y+1.32,1.78,.6,'RESTRICTED',iron,side,{ink:ivory})
      }
    }
  })
  for(const {b,u,v} of lanes)if(tile.owns(b)){
    // A short pair of direction boards remains legible when the next
    // checkpoint is several sectors beyond the draw distance.
    const post=add(b,v,-5.83),y=tile.h(post)
    tile.base.pole(post,y-.1,3.46,.094,iron,T.metal)
    tile.base.box(post,y+2.25,3.17,.99,.168,iron,T.metal,v,true)
    tile.label(add(post,u,.094),v,y+2.32,3,.82,'00   ↑   COMMAND',iron,-1,{ink:amber})
    tile.label(add(post,u,-.094),v,y+2.32,3,.82,'EXIT',iron,1,{ink:ivory})
    tile.solid(post,post,y,3.32,null,.098)
  }
}

function floodlight(tile,p,u){
  const m=tile.base,n=tile.near,q=basis(p,u),y=tile.h(p)
  m.pole(p,y-.08,8.89,.124,steel,T.metal,7,.081)
  m.pole(p,y,1.12,.241,iron,T.metal,7,.18)
  m.box(p,y+8.12,2.32,.118,.18,iron,T.metal,u,true)
  for(const x of [-.76,0,.76]){
    m.box(q(x,0),y+8.22,.6,.61,.31,iron,T.metal,u,true)
    m.box(q(x,.16),y+8.27,.53,.49,.048,0xffedcb,T.light,u,true)
    n.box(q(x,-.186),y+8.31,.42,.43,.078,steel,T.louver,u,true)
  }
  tile.solid(p,p,y,8.86,null,.14)
  tile.lights.push({p,y:y+7.7,kind:'lamp',ink:0xffebc6})
}

// Tapered concrete blocks with recessed lifting channels and paint at
// each end. These sit outside the 8.6 m through lane.
function divider(tile,p,u){
  const m=tile.base,n=tile.near,y=tile.h(p),q=basis(p,u)
  const end=(s,z,h)=>at(q(s*1.94,z),y+h)
  m.box(p,y-.13,3.88,.44,.82,0x85857b,T.concrete,u)
  m.box(p,y+.3,3.88,.68,.33,0xb7b19e,T.precast,u)
  for(const s of [-1,1]){
    m.quad(end(-s,s*.41,.31),end(s,s*.41,.31),end(s,s*.165,.67),end(-s,s*.165,.67),0xa9a698,T.precast,1.41,.24)
    for(const t of [-1,1]){
      const a=end(t,.41*s,.31),b=end(t,.165*s,.67),c=end(t,.165*s,.31)
      m.tri(a,b,c,0xa3a295,T.precast)
    }
    n.box(q(s*.98,0),y-.014,.39,.175,.84,iron,T.metal,u)
    n.box(q(s*1.52,0),y+.68,.48,.31,.35,amber,T.enamel,u)
  }
  tile.obstacle(p,u,3.88,.8,y,1)
}

export function cordon(tile,camp){
  const {p,code,name}=camp,seed=hash(tile.key,tile.seed)
  const sides=[[1,0],[0,1],[-1,0],[0,-1]]
  for(const [i,u] of sides.entries()){
    const v=normal(u),gate=add(p,v,49.5),q=basis(gate,u)
    militaryGate(tile,gate,u,code,name,i===0)
    for(const s of [-1,1]){
      for(let j=0;j<8;j++){
        const left=s*(5.4+44.1*j/8),right=s*(5.4+44.1*(j+1)/8)
        const a=q(Math.min(left,right),0),b=q(Math.max(left,right),0)
        bay(tile,a,b,u,j===1||j===5&&(i+seed)%2===0,true)
      }
      divider(tile,q(s*7.8,-3.53),u)
    }
    const corner=q(45.28,-4.22),inside=unit(sub(p,corner))
    if(i%2===0)sentryTower(tile,corner,inside,code)
    else floodlight(tile,corner,normal(inside).map(t=>-t))
  }
}
