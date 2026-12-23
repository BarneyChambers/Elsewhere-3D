import {at,clamp,scale} from './geo.js'
import {cityAt} from './regions.js'
import {T} from './surfaces.js'
import {platformRoof} from './arabian-rail-roofs.js'

const brass=0xc29049,cream=0xffecc1,ink=0x15323b,sides=[-1,1]

// Fit the shaft and two shoes to the actual metal post. On narrow halts
// one foot can land outside the shelter, on the clear side of an approach.
function columns(g){
  const {supports,m,n,q,u,y,colour,depth,centre}=g
  for(const {x,z,foot,base} of supports){
    const low=Math.min(z,centre-depth*.455),high=Math.max(z,centre+depth*.455)
    m.box(q(x,(low+high)*.5),y+3.053,.183,.123,high-low+.081,ink,T.metal,u,true)
    if(y+2.193<=base+.679)continue
    const lift=base+.564
    m.pole(foot,lift,y+2.197-lift,.089,colour,T.enamel,8,.089,false)
    for(const h of [base+.47,y+2.17])m.pole(foot,h,.112,.113,brass,T.brass,8,.099,'base')
    for(const s of sides)n.panel(q(x,z+s*.094),u,lift,.073,y+2.173-lift,cream,T.azulejo,1,13)
  }
}

export function arabianRail(g){
  const {tile,f,p,m,n,u,y,span,depth,centre,roof,hub,q,colour,supports}=g
  const id=f.railStop.id||f.id
  const city=(tile.world?.terrainAt&&id&&cityAt(tile.world,id,p))||tile.district||{}
  columns(g)
  m.box(roof,y+3.102,span,.091,depth,ink,T.woodwork,u,true)
  if(hub)for(const s of sides){
    // Hang the real two-sided departure board below the rafters.
    m.box(q(span*.358*s,0),y+2.943,.051,.176,.044,brass,T.brass,u,true)
  }
  for(const s of sides){
    const z=centre+s*(depth*.5-.057)
    m.box(q(0,z),y+3.14,span+.058,.109,.153,colour,T.enamel,u,true)
    n.panel(q(0,z+s*.081),u,y+3.168,span+.043,.054,cream,T.ceramic)
  }
  if(supports.length<2)return
  const point=(x,z,h)=>at(q(x,centre+z),y+h)
  platformRoof({...g,point,half:span*.5,edge:depth*.5-.047},city)
}

function clock({m,q,y,u,z,side}){
  const front=side===1?u:[-u[0],-u[1]],p=d=>q(0,z+side*d)
  m.box(q(0,z),y+2.199,.92,.893,.118,ink,T.enamel,u,true)
  m.beam(at(p(.104),y+2.646),at(p(.044),y+2.646),.403,brass,T.brass,16,.437,'base')
  m.panel(p(.109),front,y+2.268,.756,.756,cream,T.clock)
}

function endScreen(g,s,x){
  const {m,n,u,q,y,span,z,side,colour}=g
  const reach=span*.5-.084,room=reach-x
  if(room<.144)return
  const mid=s*(reach+x)*.5
  const count=Math.max(1,Math.round(room/.353))
  m.panel(q(mid,z+side*.021),u,y+2.486,room,.561,colour,T.fret,count,1)
  m.box(q(mid,z),y+2.451,room+.052,.061,.085,brass,T.metal,u,true)
  for(let i=0;i<count;i+=2){
    const a=s*(reach-(i+.5)*room/count)
    n.panel(q(a,z+side*.052),u,y+2.933,room/count*.711,.105,cream,T.azulejo,2,1)
  }
}

// Reserve the route strip before the name, just as on the shared sign.
// A clock divides the destination and name at a long station. On a halt
// they stack inside the actual posts, even when those face the tracks.
export function arabianRailBoard(g){
  const {m,n,q,u,y,side,z,name,title,span,colour,tile}=g
  const field=scale(colour,.732)
  const line=(x,h,w,t,text,route)=>tile.label(q(x,z+side*.084),u,y+h,w,t,text,
    route?cream:field,side,{rtl:true,ink:route?ink:cream},route)
  m.box(q(0,z),y+3.022,span-.072,.094,.151,field,T.enamel,u,true)
  if(span<7.69){
    const width=span*.82-.346
    m.box(q(0,z),y+2.216,width+.174,.851,.134,field,T.enamel,u,true)
    line(0,2.253,width,.319,title,true)
    line(0,2.605,width,.414,name,false)
    for(const s of sides){
      n.box(q(s*(width*.5+.047),z),y+2.213,.031,.846,.151,brass,T.brass,u,true)
      endScreen(g,s,width*.5+.083)
    }
    return
  }
  clock(g)
  for(const route of [true,false]){
    const text=route?title:name,s=route?-side:side
    const width=clamp(text.length*(route?.203:.273)+.616,2.616,Math.min(4.527,span*.5-.827))
    const edge=width+.612,x=s*(.543+width*.5)
    m.box(q(x,z),y+2.211,width+.178,.855,.135,route?ink:field,T.enamel,u,true)
    line(x,2.281,width,.709,text,route)
    for(const h of [2.217,3.009])n.box(q(x,z+side*.061),y+h,width+.141,.036,.041,brass,T.brass,u,true)
    endScreen(g,s,edge)
  }
}
