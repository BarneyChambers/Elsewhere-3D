import {at,basis,dir,rect,roll,scale} from '../geo.js'
import {T} from '../surfaces.js'
import {barrier} from '../streets.js'
import {benches,quarryColour} from './quarry.js'
import {fence,parked,placard,plinth,supply} from './site.js'

const safety=0xce8834,steel=0x534e43,concrete=0xaca595

// Each 20-foot container is a solid stack with seams, latches and a
// contrasting upper box. Never model doors where there is no room behind.
function stack(g,x,z,c,two=false){
  const {tile,u,m,n,q}=g,h=two?5.18:2.59
  const pad=plinth(g,x,z,6.06,2.44,h,c,T.seam)
  if(!pad)return
  const {p,y}=pad
  if(two)m.box(p,y-2.57,6.12,2.58,2.48,0x647979,T.seam,u)
  m.box(p,y,6.13,.096,2.52,scale(c,.87),T.rust,u)
  for(const dx of [-3.1,3.1]){
    m.box(q(x+dx,z),y-h,.155,h,2.45,scale(c,.75),T.metal,u)
    for(let i=0;i<(two?2:1);i++)for(const j of [-1,1])
      n.pole(q(x+dx*1.028,z+j*.374),y-2.42-i*2.59,2.23,.043,concrete,T.metal,4)
  }
  if(roll(g.s,25)<.5)tile.prop('cone',q(x-2.69,z-1.82),u)
}

function enclosure(g){
  const {q,w,d}=g,x=w*.5-1,z=d*.5-1
  fence(g,q(-x,-z),q(-x,z),true)
  fence(g,q(-x,z),q(x,z),true,g.side<0?2:-1)
  fence(g,q(x,z),q(x,-z),true,g.side<0?-1:3)
  fence(g,q(-x,-z),q(-5,-z),true)
  fence(g,q(x,-z),q(5,-z),true)
  placard(g,-7.42,-z-.52,g.name,0x415467)
}

function scrap(g){
  const {q,tile,m,n,u}=g
  for(let i=0;i<4;i++){
    const p=q(18+(i%2)*2.8,4.65+(i>>1)*4)
    if(!tile.owns(p))continue
    const y=tile.h(p)-.17,h=1.17+roll(g.s,i+62)*1.61
    tile.obstacle(p,u,2.43,2.57,y,h)
    m.box(p,y,2.4,h*.69,2.47,0x614739,T.rust,u)
    for(let j=0;j<5;j++){
      const axis=dir(.89*i+4.63*j)
      m.box(p,y+h*(.52+.093*j),2.35-j*.11,h*.126,1.24+j*.16,
        j%2?0x965734:0x716655,j%3?T.rust:T.hatch,axis)
    }
    n.pole(p,y+h,.22,.56,0x34312b,T.rust,9)
  }
  for(let i=0;i<3;i++)parked(g,'breaker'+i,7.44+i*3.68,5+3*roll(g.s,i+12),g.v,false,i)
  parked(g,'chassis',-16,-8,g.u,false,2)
  stack(g,13,-10,0x8a4531,g.side<0)
  stack(g,12,14,0x526c67,g.side>0)
  supply(g,'sort',10,11,'scrap','Sorted salvage')
}

function freight(g){
  stack(g,-13,-13,0x516a6f,g.side<0)
  stack(g,14,-8,0x96604b,true)
  stack(g,14,-11,0x5e6c51)
  parked(g,'delivery',7.05,-10,g.v,roll(g.s,7)<.36,3)
  parked(g,'fleet',18.87,-1.03,g.v,false,2)
  const {q,u,tile}=g
  for(let j=0;j<4;j++){
    const p=q(-17+j*.91,-5.9)
    if(!tile.owns(p))continue
    const y=tile.h(p)
    tile.prop('box',p,u,y,0xa28b68)
    if(j<2)tile.prop('box',p,u,y+.65,0xb79d77)
    tile.obstacle(p,u,.84,.67,y,j<2?1.3:.65)
  }
  supply(g,'dispatch',-17,-6.83,'crate','Undelivered parcel')
}

// Keep the quarry's office and apron clear. Exposed strata advance into
// the cut at different heights, with fresh spoil beside the conveyor.
function cut(g){
  const {q,m,n,tile,u}=g
  const stone=quarryColour(g.s)
  benches(g)
  for(let i=0;i<9;i++){
    const x=-3.27+i*.93,z=10+roll(g.s,i+12)*5.48,p=q(x,z)
    if(!tile.owns(p))continue
    const y=tile.h(p),r=.87+roll(g.s,i+21)*.7
    m.pole(p,y-.31,r*1.27,r,scale(stone,.88+roll(g.s,i+1)*.28),T.stone,6,r*.57)
    tile.solid(p,p,y-.22,r*1.21,null,r*.97)
  }
  const tail=q(-5,-4),head=q(7,-4),low=tile.h(tail)+1.52,high=tile.h(head)+5.35
  if(tile.owns(tail)){
    for(const j of [-1,1]){
      const a=q(-5,-4+j*.86),b=q(7,-4+j*.86)
      m.beam(at(a,low),at(b,high),.19,safety,T.rust,4)
      // The lower chord and Warren truss sit above the clear route.
      const joint=i=>at(q(-5+i*1.5,-4+j*.86),low+(high-low)*i/8+(i%2?.05:.77))
      m.beam(joint(0),joint(8),.086,safety,T.rust,4)
      for(let i=0;i<8;i++)m.beam(joint(i),joint(i+1),.084,safety,T.rust,4)
      for(const [p,h] of [[a,low],[b,high]]){
        const y=tile.h(p)
        m.pole(p,y,h-y,.16,steel,T.metal,4)
        tile.solid(p,p,y,h-y,null,.16)
      }
    }
    m.quad(at(q(-5,-4.9),low),at(q(7,-4.9),high),at(q(7,-3.1),high),
      at(q(-5,-3.1),low),steel,T.hatch,7,1)
    for(let i=0;i<8;i++){
      const y=low+i*(high-low)/8
      n.beam(at(q(-5+i*1.5,-4.94),y),at(q(-5+i*1.5,-3.06),y),.096,concrete,T.metal)
    }
    // Sheet-metal feed hopper over the existing low-end obstruction.
    const lip=rect(q(-3.78,-4),u,2.52,1.87),throat=rect(q(-3.78,-4),u,1.57,1.11)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      m.quad(at(throat[i],low+.14),at(lip[i],low+1.35),
        at(lip[j],low+1.35),at(throat[j],low+.14),0xa16236,T.rust)
      m.beam(at(lip[i],low+1.35),at(lip[j],low+1.35),.064,steel,T.metal,4)
    }
    m.box(q(-3.78,-4),low+.91,2.08,.13,1.53,scale(stone,.7),T.gravel,u)
    tile.obstacle(q(-3.77,-4),u,2.56,1.89,low-.16,1.56)
  }
  supply(g,'survey',-8,-5,'tools','Survey equipment')
  parked(g,'truck',-15,-5,u,false,3)
  placard(g,-6.34,-15,g.name,0x735238)
}

function crane(g){
  const {q,tile,u,m,n}=g,p=q(7.15,-4)
  if(!tile.owns(p))return
  const y=tile.h(p),a=basis(p,u)
  m.box(p,y-.34,3.72,1.08,3.58,concrete,T.slab,u)
  tile.obstacle(p,u,3.72,3.58,y-.34,1.08)
  tile.obstacle(p,u,1.75,1.75,y+.74,16.85)
  const legs=rect(p,u,1.61,1.61)
  for(let i=0;i<4;i++){
    m.pole(legs[i],y+.72,16.93,.123,safety,T.metal,4)
    for(let j=0;j<8;j++){
      const h=y+.74+j*2.1
      m.beam(at(legs[i],h),at(legs[(i+1)%4],h+2.1),.085,safety,T.rust,4)
    }
  }
  m.box(a(-6,0),y+17.44,25.24,.32,1.38,safety,T.rust,u,true)
  m.box(a(-6,0),y+18.67,25.24,.16,.81,safety,T.rust,u,true)
  for(let i=0;i<18;i++){
    const x=-18.52+i*1.39
    m.beam(at(a(x,0),y+17.68),at(a(x+.7,0),y+18.71),.102,safety,T.metal,4)
    n.beam(at(a(x+.7,0),y+18.71),at(a(x+1.39,0),y+17.68),.085,safety,T.metal,4)
  }
  m.box(a(5.66,0),y+15.83,2.19,2.12,2.35,concrete,T.precast,u,true)
  m.box(a(-1.91,0),y+15.76,1.84,1.93,1.71,0x566465,T.glass,u,true)
  m.box(a(-1.91,0),y+15.69,1.89,.45,1.74,safety,T.metal,u,true)
  const crown=at(p,y+22.85)
  for(const x of [-15,-.62,.62,5.66])m.beam(at(a(x,0),y+18.71),crown,Math.abs(x)<1?.128:.052,steel,T.metal,4)
  for(const z of [-.21,.21])m.pole(a(-12.88,z),y+5.35,12.12,.044,steel,T.metal,4)
  m.box(a(-12.88,0),y+5.03,.59,.52,.67,safety,T.rust,u,true)
}

function works(g){
  const {q,tile,m,n,u}=g,p=q(8.3,5.68)
  crane(g)
  if(tile.owns(p)){
    const posts=rect(p,u,10.93,9.24),top=Math.max(...posts.map(a=>tile.h(a)))+3.63
    for(const [i,a] of posts.entries()){
      const low=tile.h(a)-.23,h=top-low+1.21+roll(g.s,i+83)*2.19
      m.box(a,low,.55,h,.55,concrete,T.precast,u)
      tile.obstacle(a,u,.55,.55,low,h)
      for(const dx of [-.17,.17])n.pole([a[0]+dx,a[1]],low+h,.79,.034,steel,T.rust,4)
    }
    m.box(p,top,11.84,.39,10.35,concrete,T.slab,u,true)
    tile.obstacle(p,u,11.84,10.35,top,.39)
    m.box(q(8.3,10.23),top+.39,8.85,1.32,.25,0x964d33,T.brick,u)
  }
  stack(g,-10,-3,0x436778)
  const a=q(-4.64,-9.41)
  if(tile.owns(a))barrier(tile,a,u,g.id+'/closure')
  supply(g,'crew',-7.82,-5.15,'tools','Site tools')
}

export function industry(g){
  if(g.kind==='quarry')return cut(g)
  enclosure(g)
  if(g.kind==='works')works(g)
  else if(g.kind==='salvage')scrap(g)
  else freight(g)
}
