import {at,roll} from '../geo.js'
import {barrier} from '../streets.js'
import {T} from '../surfaces.js'
import {fence,parked,placard,plinth,supply} from './site.js'
import {canopy} from './shelters.js'

const tin=0x82918b,rust=0x995235

function silo(g){
  const {q,tile,m,n}=g,p=q(19.87,-3.85)
  if(!tile.owns(p))return
  const y=tile.h(p)
  m.pole(p,y-.42,.89,2.44,0xaca492,T.slab,12)
  m.pole(p,y+.47,6.2,2.25,tin,T.seam,12)
  m.pole(p,y+6.67,1.66,2.36,0x6b614d,T.rust,12,.37)
  tile.solid(p,p,y-.42,7.2,null,2.34)
  for(let i=0;i<5;i++)n.pole(p,y+1.1+i*1.24,.067,2.33,0x616654,T.metal,12,2.33,false)
  n.pole(q(19.87,-6.13),y-.12,7.37,.123,rust,T.rust)
}

function trough(g){
  const {m,u,q}=g
  const bed=plinth(g,18,-11.7,3.83,1.28,.58,0x847260)
  if(!bed)return
  m.flat(bed.p,u,bed.y+.012,3.51,.92,0x665f46,T.water)
  m.pole(q(19.24,-11.19),bed.y,.78,.09,tin,T.rust)
}

// The ordinary residential garden builder retains the house frontage,
// porch and rear planting. The shared drive runs outside its nine metres.
export function residence(g){
  const {kind,q,side:s,tile,u}=g
  if(kind==='farm'){
    silo(g)
    trough(g)
    fence(g,q(22.7,-16.8),q(22.7,-6))
    fence(g,q(22.7,-16.8),q(6,-16.8))
    supply(g,'grain',13.73,-11.4,'garden','Seed stock',0x897554)
    if(roll(g.s,4)<.66)parked(g,'truck',-12,-13,u,false,3)
  }else if(kind==='homes'){
    for(const x of [-20,-8,8,20]){
      const p=q(x,-17.2)
      if(!tile.owns(p))continue
      const y=tile.h(p)
      g.m.pole(p,y-.11,1.19,.087,0x654438,T.wood,4)
      g.m.box(p,y+1,.47,.32,.51,x>0?tin:rust,T.enamel,u,true)
      g.n.box(q(x,-17.47),y+1.23,.39,.048,.09,0x352e25,T.metal,u)
      tile.solid(p,p,y,1.32,null,.155)
    }
    parked(g,'runabout',14.15*s,-13.16,u,roll(g.s,12)<.23)
    if(roll(g.s,42)<.54)parked(g,'estate',-11*s,-14.48,u,false,2)
  }else{
    fence(g,q(15.92,-5.78),q(15.92,11.13),false,2)
    fence(g,q(15.92,11.13),q(8.8,11.13))
    if(g.road||roll(g.s,16)<.43)parked(g,'drive',10,-7,g.v,false,2)
    else supply(g,'store',10,6.04,'garden','Planting supplies')
  }
  if(g.road&&kind!=='homes')placard(g,-7.46,1.83-g.d/2,g.name,0x66543b)
}

function screens(g,x,z){
  const {q,tile,u,m,n}=g,p=q(x,z)
  if(!tile.owns(p))return
  const y=tile.h(p)
  for(const dx of [-1.81,1.81]){
    const a=q(x+dx,z)
    m.pole(a,tile.h(a)-.17,2.34,.109,0x635344,T.wood,6)
  }
  m.box(p,y+.14,3.58,1.83,.18,0x97764e,T.boards,u,true)
  tile.solid(q(x-1.86,z),q(x+1.86,z),y-.13,2.24,null,.108)
  n.beam(at(q(x-1.47,z-.15),y+.31),at(q(x+1.49,z-.15),y+1.82),.11,0x68442f,T.wood,4)
  for(let i=0;i<3;i++)n.panel(q(x+.35*i-.31,z-.19),u,y+1.33-i*.21,.31,.42,0xdac896,T.bill)
}

export function roadside(g){
  const {q,tile,kind,side:s}=g
  if(kind==='fuel'){
    // Leave the pump aisles, pylon and tyre rack to the motor-site plan.
    screens(g,-15.22,8.1)
    parked(g,'recovery',16.48,8.54,g.u,false,3)
    supply(g,'service',-15,6.71,'car','Recovery spares')
    return
  }
  if(kind==='checkpoint'){
    const sign=0x704038
    canopy(g,-9,4,0x7b7b5a)
    screens(g,-13,-1.32)
    supply(g,'relief',-7,.35,'medical','Emergency supplies',0xb5b09a)
    parked(g,'search',10,-7,g.v,false,3)
    parked(g,'abandoned',-13,-9,g.v,false,2)
    for(const [i,x] of [-6,6].entries()){
      const p=q(x,-9.12+i*3.71)
      if(tile.owns(p))barrier(tile,p,g.u,g.id+'/barrier'+i)
    }
    fence(g,q(-16,11),q(16,11),true,s<0?6:2)
    fence(g,q(16,11),q(16,-11),true)
    placard(g,7.1,-13.67,g.name,sign)
    return
  }
  parked(g,'van',-9.58,-6.38,g.v,false,3)
  if(roll(g.s,8)<.68)parked(g,'errand',11.68,-7.24,g.v,roll(g.s,9)<.19)
  screens(g,6,-1.86)
  placard(g,-6,-13.12,g.name,0x993c31)
  supply(g,'drop',-13,-.85,'food','Abandoned delivery')
}
