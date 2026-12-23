import {add,area,at,dist,dist2,normal,unit,sub} from './geo.js'
import {T} from './mesh.js'
import {corridor} from './worksite.js'

const steel=0x5b6561,cream=0xe5d6a5,brass=0x916039,body=0x394e56,iron=0x353635,deepGrey=0x363c38
const plates={
  tank:['WATER',0x2a727f,'water','Fill bottle at tower tap'],
  stack:['CANTEEN',0x9a4325,'boiler','Cook on the steam hob'],
  mast:['MAINS',0x3b675a,'charger','Charge torch at the mains'],
  northlight:['SPARES',0x6d4837,'parts','Maintenance locker']
}

// Work outwards from the front, checking the wall openings, other lots,
// neighbouring doors, display furniture and the grade of the pavement.
// A shared party wall never acquires a tap inside the next building.
function location(tile,f,room,entry){
  const ps=f.p,flip=area(ps)>0?-1:1
  if(!room.walls)return
  for(let step=0;step<ps.length;step++){
    const i=(entry.wall+step)%ps.length
    const a=ps[i],b=ps[(i+1)%ps.length],len=dist(a,b)
    if(len<5.8||!room.walls[i])continue
    const u=unit(sub(b,a)),out=normal(u).map(v=>v*flip)
    const q=(x,d)=>add(add(a,u,x),out,d)
    const holes=room.walls[i].holes
    const sites=[len-.909,.907]
    for(let j=1;j<holes.length;j++){
      const before=holes[j-1],after=holes[j]
      sites.push((before.x+before.w*.5+after.x-after.w*.5)*.5)
    }
    for(const x of sites){
      if(x<.8||x>len-.8||holes.some(h=>Math.abs(x-h.x)<h.w*.5+.581))continue
      const p=q(x,.428)
      if(dist2(entry.p,p)<2.44**2)continue
      const y=tile.h(p)
      if(Math.abs(y-room.y)>.66||Math.abs(tile.h(q(x,1.31))-y)>.259)continue
      if(!corridor(tile,f,q,x,1.191,1.65))continue
      if(tile.containers.some(s=>!s.room&&dist2(p,s.p)<1.715**2)||tile.fixtures.some(s=>dist2(p,s.p)<1.585**2))continue
      if(tile.solids.some(s=>s.entity&&dist2(p,s.a)<1.328**2))continue
      return {p,y,u,out,flip,point:(d,z)=>q(x+d,z)}
    }
  }
}
export function serviceWall(tile,f,room,entry,plan){
  const sign=plates[plan?.type]
  if(!sign)return
  const spot=location(tile,f,room,entry)
  if(!spot)return
  const [title,colour,type,name]=sign
  const m=tile.base,n=tile.near,id=f.id+'/utility'
  const {p,y,u,flip,point:q}=spot
  const pipe=q(.364,.264),top=room.top
  const tap=type==='water',hob=type==='boiler'
  const cubby=type==='parts'
  const panel=(z,h,w,d,c,t=T.metal)=>n.panel(q(0,z),u,y+h,w,d,c,t)
  const bar=(a,b,r,c)=>n.beam(a,b,r,c,T.metal,6,r,true)
  m.box(q(0,.216),y+.427,.846,1.258,.376,body,T.rust,u,true)
  m.box(q(0,.257),y+1.664,.937,.094,.537,steel,T.seam,u,true)
  m.box(q(0,.389),y+1.276,.843,.356,.132,colour,T.metal,u)
  const local=room.marketRegion==='ru'?{water:'ВОДА',boiler:'КУХНЯ',charger:'СЕТЬ',parts:'ЗАПЧАСТИ'}[type]
    :tile.district?.lang==='ar'?{water:'مياه',boiler:'مطعم',charger:'شحن',parts:'قطع غيار'}[type]
    :tile.district?.chinese&&{water:'水站',boiler:'食堂',charger:'电源',parts:'备件'}[type]
  tile.label(q(0,.46),u,y+1.306,.783,.257,local||title,colour,flip)
  panel(.413,.516,.727,.683,iron)
  if(!cubby){
    const r=tap?.085:.061
    m.pole(pipe,y-.096,top-y+.431,r,steel,T.metal,6)
    for(let k=1.822;k<top-y;k+=1.501)n.pole(pipe,y+k,.109,r+.019,iron,T.metal,6)
    // Take services over the parapet, under the roof rather than
    // crossing light wells or projecting unsupported pipe into a court.
    bar(at(pipe,top+.31),at(q(.364,-.603),top+.31),r,steel)
    n.pole(q(.364,-.601),top-.019,.33,r,steel,T.metal,6)
  }
  if(tap){
    bar(at(q(0,.402),y+1.04),at(q(0,.656),y+1.04),.045,brass)
    n.pole(q(0,.653),y+.924,.142,.051,brass,T.metal,7)
    n.pole(q(0,.524),y+1.047,.114,.019,brass,T.metal,7)
    n.pole(q(0,.524),y+1.147,.033,.104,0x992b1a,T.metal,8)
    m.box(q(0,.536),y+.551,.654,.131,.432,cream,T.slab,u,true)
    n.flat(q(0,.536),u,y+.686,.557,.301,body,T.metal)
    n.pole(q(0,.596),y+.684,.009,.064,iron,T.metal,7)
  }else if(hob){
    m.box(q(0,.524),y+.736,.859,.192,.424,steel,T.rust,u,true)
    for(const j of [-1,1]){
      n.pole(q(.206*j,.579),y+.918,.055,.153,iron,T.metal,10)
      n.pole(q(.206*j,.579),y+.971,.012,.099,0xe97837,T.light,10)
      bar(at(q(.201*j,.72),y+.832),at(q(.201*j,.766),y+.832),.049,iron)
    }
    panel(.418,1.021,.581,.153,steel,T.louver)
  }else if(cubby){
    for(const j of [-1,1]){
      n.box(q(.183*j,.433),y+.511,.354,.685,.063,0x778478,T.rust,u)
      n.box(q(.081*j,.493),y+.733,.034,.191,.071,cream,T.metal,u)
      n.panel(q(.178*j,.469),u,y+.967,.252,.162,deepGrey,T.louver)
    }
  }else{
    panel(.418,1.04,.487,.093,0x82b981,T.light)
    n.box(q(0,.437),y+.65,.573,.308,.113,cream,T.slab,u)
    for(const j of [-1,1]){
      bar(at(q(.142*j,.468),y+.807),at(q(.142*j,.521),y+.807),.079,iron)
      for(const side of [-1,1])bar(at(q(.142*j+.031*side,.51),y+.807),at(q(.142*j+.031*side,.529),y+.807),.013,brass)
    }
  }
  // Only the body of a cabinet obstructs motion. Reach the controls
  // from outside the wall, including at a corner or on a sloped street.
  tile.obstacle(q(0,.263),u,.862,tap||hob?.672:.464,y-.076,1.817,id)
  const target=q(0,tap||hob?.72:.571)
  const info={id,p:target,y:y+.973,name,type,out:spot.out,site:room.id}
  if(cubby)tile.loot(id,target,y+.903,'tools',name,null,{fitting:'bench',place:'hardware'})
  else tile.fixtures.push(info)
  room.service={type,p:target}
  tile.shadows.push([p,1.088,.799,Math.atan2(u[1],u[0])])
}
