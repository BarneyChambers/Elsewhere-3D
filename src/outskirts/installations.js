import {add,at,basis,lerp,middle,normal,rect,roll} from '../geo.js'
import {T} from '../surfaces.js'
import {fence,placard,plinth,supply} from './site.js'

const pipe=0x535e55,rust=0x95553a,cream=0xd7c6a6
const arms=[-1.05,0,1.05]

// The atlas gives both supports the same nominal height. Drape each
// against its own footing, then sag all three conductors between them.
export function serviceDrop(tile,f){
  const {part,u,id}=f.fringe,[a,b]=f.p,m=tile.base
  if(part==='wire'){
    if(!tile.owns(middle(a,b)))return
    const h=+tile.ids.get(id+'/supply/road').tags.height
    const y=tile.h(a)+h,z=tile.h(b)+h
    for(const x of arms){
      const atT=t=>at(add(lerp(a,b,t),u,x),y+(z-y)*t-2.68*t*(1-t))
      let p=atT(0)
      for(let i=1;i<=4;i++){
        const r=atT(i/4)
        m.beam(p,r,.021,0x2d2a26,T.metal,3)
        p=r
      }
    }
    return
  }
  if(!tile.owns(a))return
  const h=+f.tags.height,y=tile.h(a)
  m.pole(a,y-.16,h+.32,.17,0x715342,T.wood,6,.11)
  m.box(a,y+h-.29,2.52,.16,.15,pipe,T.metal,u,true)
  for(const x of arms)tile.near.pole(add(a,u,x),y+h-.17,.22,.084,cream,T.enamel,5)
  if(f.tags.transformer){
    const c=add(a,u,.51)
    m.pole(c,y+h-2.26,1.29,.41,0x788073,T.metal,8)
    for(const k of [1,2.18])tile.near.pole(c,y+h-k,.066,.444,pipe,T.rust,8)
    tile.near.beam(at(c,y+h-.97),at(a,y+h-.25),.026,pipe,T.metal)
  }
  tile.solid(a,a,y-.16,h+.32,null,.17)
}

export function culvert(tile,f){
  const {u}=f.fringe,p=f.p[1],q=basis(p,u)
  // A buried pipe drains the shoulder at the field end of the drive.
  // Both headwalls stand clear of the finished carriageway and verge.
  for(const s of [-1,1]){
    const x=(+f.tags.width/2+.89)*s,a=q(x,-5.8)
    if(!tile.owns(a))continue
    const m=tile.base,y=tile.h(a)
    m.box(a,y-.31,.34,1,2.53,0x948e7e,T.concrete,u)
    m.box(a,y+.62,.43,.14,2.67,0xb9b399,T.slab,u)
    tile.obstacle(a,u,.41,2.66,y-.31,1.07)
    for(const [delta,r,c] of [[.22,.39,0x968d79],[.24,.29,0x282620]]){
      m.beam(at(a,y+.15),at(q(x+delta*s,-5.8),y+.15),r,c,T.drain,9,r,true)
    }
    tile.near.drape(tile,q(x+s*.97,-5.8),u,.034,1.49,.64,0x685941,T.gravel)
  }
}

function tank(tile,p,u,y,h){
  const m=tile.base,n=tile.near,legs=rect(p,u,3.58,3.58),top=y+h
  for(let i=0;i<4;i++){
    const a=legs[i],b=legs[(i+1)%4],low=tile.h(a)-.32
    m.pole(a,low,top-4.2-low,.2,pipe,T.metal,6)
    tile.solid(a,a,low,top-4.2-low,null,.2)
    m.beam(at(a,y+2.6),at(b,top-4.31),.088,rust,T.rust,4)
    n.beam(at(b,y+2.6),at(a,top-4.31),.074,rust,T.rust,4)
  }
  m.pole(p,y-.3,h-3.96,.27,rust,T.rust,7)
  tile.solid(p,p,y-.3,h-3.96,null,.27)
  m.pole(p,top-5,.92,2.19,pipe,T.rust,12,3.31)
  m.pole(p,top-4.08,3.22,3.31,0x98aaa1,T.seam,12)
  m.pole(p,top-.86,.86,3.45,0x7b4432,T.rust,12,.39)
  for(const k of [4.14,3,1.13])n.pole(p,top-k,.12,3.34,rust,T.rust,12,3.34,false)
  tile.solid(p,p,top-5,5,null,3.33)
}

function mast(tile,p,u,y,h){
  const m=tile.base,n=tile.near,top=y+h
  let ring=rect(p,u,3.24,3.24)
  for(let i=0;i<4;i++){
    const a=ring[i],low=tile.h(a)-.28
    m.pole(a,low,y+1-low,.27,0x958d79,T.concrete,6)
    tile.solid(a,a,low,3.2,null,.23)
  }
  for(let j=0;j<8;j++){
    const next=rect(p,u,3.24-.333*(j+1),3.24-.333*(j+1))
    const a=y+.85+(h-4.85)*j/8,b=a+(h-4.85)/8,c=j%2?0xba412c:cream
    for(let i=0;i<4;i++){
      const k=(i+1)%4
      m.beam(at(ring[i],a),at(next[i],b),.093,c,T.metal,4)
      m.beam(at(ring[i],a),at(next[k],b),.054,c,T.rust,4)
      n.beam(at(ring[k],a),at(next[i],b),.051,c,T.rust,4)
      n.beam(at(next[i],b),at(next[k],b),.046,c,T.metal,4)
    }
    ring=next
  }
  const q=basis(p,u)
  for(const s of [-1,1]){
    m.box(q(s*.61,0),top-6,.38,2.68,.55,cream,T.enamel,u,true)
    m.beam(at(p,top-8),at(q(s*1.23,0),top-7.68),.15,cream,T.metal,9,.98,true)
  }
  m.pole(p,top-4.5,4.21,.126,pipe,T.metal)
  m.pole(p,top-.29,.29,.21,0xe7452e,T.red)
  // The crossed braces close all four faces from the ground up.
  tile.obstacle(p,u,3.28,3.28,y-.2,4.7)
}

function pump(tile,p,u,y){
  const q=basis(p,u),m=tile.base,n=tile.near
  m.pole(p,y-.21,1,1.13,0x98816b,T.ashlar,12)
  m.pole(p,y+.79,.16,1.22,cream,T.stone,12)
  m.pole(p,y+.95,.013,.88,0x293f3e,T.water,12)
  tile.solid(p,p,y-.21,1.17,null,1.22)
  for(const s of [-1,1]){
    const a=q(1.09*s,0)
    m.box(a,y,.17,2.52,.2,0x704535,T.wood,u)
    tile.solid(a,a,y,2.52,null,.1)
  }
  m.box(p,y+2.47,3.1,.19,2.74,0x874228,T.roof,u,true)
  m.beam(at(q(-1.21,0),y+1.65),at(q(1.41,0),y+1.65),.088,rust,T.wood)
  n.pole(p,y+.98,.71,.026,rust,T.wood)
  n.pole(q(-.6,-.69),y+.95,.34,.184,pipe,T.metal,8,.228)
}

export function installation(tile,f){
  const p=f.p[0]
  if(!tile.owns(p))return
  const {kind,u}=f.fringe,y=tile.h(p)
  if(kind==='well')pump(tile,p,u,y)
  else if(kind==='relay')mast(tile,p,u,y,+f.tags.height)
  else tank(tile,p,u,y,+f.tags.height)
  if(kind==='relay')return
  const well=kind==='well',tap=add(p,normal(u),well?-1.07:-.63)
  if(!well){
    tile.base.beam(at(p,y+1.08),at(tap,y+1.08),.055,rust,T.rust)
    tile.base.pole(tap,y+.94,.16,.07,pipe,T.metal)
  }
  tile.fixtures.push({id:f.id+'/water',p:tap,y:y+.96,type:'water',name:'Collect water'})
}

export function utilityYard(g){
  const {kind,q,u,m,n,side:s}=g
  if(kind==='well'){
    supply(g,'reserve',.3,3,'crate','Travel supplies',0x9cbaac)
    if(roll(g.s,5)<.64)fence(g,q(-7,7),q(7,7),false,2)
    return
  }
  if(kind==='substation'){
    for(const x of [3,10])for(const z of [-3,6]){
      const pad=plinth(g,x,z,4.33,3.4,.42,0xa7a394)
      if(!pad)continue
      const {p,y}=pad
      m.box(p,y,3.41,2.35,2.41,0x54615b,T.louver,u)
      g.tile.obstacle(p,u,3.41,2.41,y,2.41)
      m.box(p,y+2.35,3.62,.19,2.64,0x7f856e,T.metal,u)
      for(const dx of [-1,0,1]){
        const a=q(x+dx,z)
        m.pole(a,y+2.54,1.02,.14,rust,T.enamel,6)
        for(const j of [0,1,2])n.pole(a,y+2.69+j*.26,.09,.23,cream,T.enamel,6)
      }
    }
    fence(g,q(-15,13),q(16,13),true)
    fence(g,q(16,13),q(16,-9),true)
    fence(g,q(16,-9),q(3.7,-9),true)
    placard(g,6,-10,g.name)
    supply(g,'service',-4,-4,'parts','Repair stock')
    return
  }
  fence(g,q(-8,8),q(9,8),true)
  fence(g,q(9,8),q(9,-5),true,1)
  const kiosk=plinth(g,-4,3,2.76,2.01,2.29,0x52665b,T.louver)
  if(kiosk)m.box(kiosk.p,kiosk.y,3.03,.14,2.32,pipe,T.rust,u,true)
  if(g.road)placard(g,6*s,-7.5,g.name)
  if(kind==='relay')supply(g,'service',-4,1,'parts','Radio cabinet')
  else supply(g,'reserve',-4,1,'tools','Valve spares',0x9cbaac)
}
