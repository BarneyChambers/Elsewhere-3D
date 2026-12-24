import {at,dot,hash,random,scale} from './geo.js'
import {T} from './surfaces.js'
import {frontPlanting} from './shire-planting.js'
import {highStreet} from './shire-shops.js'

const wood=0x544133,iron=0x313332
const homePaint=[0x576b62,0x43584b,0x713632,0x334a4d,0x354354,0x847f61,0x4c3329,0x315647,0x6e7764,0x82918b]
const tradePaint={florist:0x416752,convenience:0x324959,cafe:0x496560,bakery:0x784136}
const inns=[0x502f2b,0x1d3e34,0x253b48,0x40262c,0x233537]
const stones=[0xd4c39f,0xccc0a6,0xd9c8a9,0xc0b293,0xc5b292,0xd5bc8c]

export function cottageStyle(f,plan,style,trade){
  const t=f.tags,roof=plan.shire
  const r=random(hash(f.id+'/masonry'))
  const role=trade?.shop||trade?.amenity,pub=role==='pub'
  const plaster=t['building:material']==='plaster'
  const c=roof?.wall??(/^#[a-f0-9]{6}$/i.test(t['building:colour'])?parseInt(t['building:colour'].slice(1),16):0xc6af88)
  const stone=r.pick(stones)
  const paint=pub?r.pick(inns):tradePaint[role]??r.pick(homePaint)
  const frame=roof?.frame??r.pick([0xe7decc,0x40372a,0x566148])
  const leaded=r()<.365||pub
  const mullion=!plaster&&(leaded||r()<.387)
  Object.assign(style,{c,trim:stone,tex:plaster?T.plaster:T.limestone,designed:true})
  return {stone,frame,paint,plaster,leaded,mullion,role,pub,quoin:!plaster&&r()<.43,hood:r(),hand:r()<.5?-1:1}
}

function lintel(tile,wall,finish){
  const {q,u,flip,mid,dw,y,store}=wall,m=tile.base,n=tile.near
  const casing=store?finish.paint:finish.stone
  const skin=store?T.woodwork:T.dressedStone
  for(const sign of [-1,1]){
    const x=mid+sign*(dw*.5+.087)
    m.box(q(x,.037),y-.055,.178,2.479,.228,casing,skin,u)
    n.box(q(x-sign*.067,.091),y,.039,2.378,.143,scale(finish.paint,.783),T.woodwork,u)
    n.box(q(x,.056),y-.04,.215,.287,.275,scale(casing,.769),skin,u)
    if(store)continue
    for(const h of [.403,.916,1.37,1.833,2.175])n.panel(q(x,.154),u,y+h,.178,.015,
      scale(casing,.659),T.slab)
    n.box(q(x,.049),y+2.289,.196,.089,.239,scale(casing,1.077),skin,u)
  }
  m.box(q(mid,.077),y+2.365,dw+.524,.144,.281,casing,skin,u,true)
  n.box(q(mid,.122),y+2.35,dw+.043,.035,.048,scale(finish.paint,.679),T.woodwork,u)
  if(store)return
  const threshold=scale(finish.stone,.774)
  n.box(q(mid,.262),y-.121,dw+.294,.13,.586,threshold,T.dressedStone,u,true)
  if(finish.hood<.343){
    n.box(q(mid,.098),y+2.503,dw+.584,.079,.369,finish.stone,T.dressedStone,u,true)
  }else{
    const eave=y+2.572,crown=eave+(finish.hood>.646?.575:.047)
    const x=dw*.5+.371,run=finish.hood>.646?.888:.647
    const point=(xx,z,h)=>at(q(mid+xx,z),h)
    const depth=finish.hood>.646?.043:.363
    for(const a of [-1,1]){
      n.beam(point(a*(x-.233),.081,eave-.422),point(a*(x-.233),run-.102,eave-.046),.059,wood,T.woodwork,4)
      m.beam(point(a*(x-.23),0,eave-.083),point(a*(x-.23),run,eave-.083),.069,wood,T.woodwork,4)
      const A=point(a*x,0,eave+depth),B=point(a*x,run,eave)
      const C=point(0,run,crown),D=point(0,0,crown+depth)
      m.quad(A,B,C,D,0x655c50,T.stoneTile,run,x)
      m.beam(B,C,.067,wood,T.woodwork,4)
      m.beam(A,B,.054,wood,T.woodwork,4)
      if(finish.hood>.646)n.beam(point(0,run-.014,eave),point(a*x*.409,run-.014,eave+.309),.032,wood,T.woodwork,4)
    }
    if(finish.hood>.646){
      n.beam(point(0,run,eave),point(0,run,crown),.049,wood,T.woodwork,4)
      n.beam(point(0,0,crown+depth),point(0,run+.04,crown),.066,0x766550,T.slab,6)
    }
    m.beam(point(-x,run,eave-.042),point(x,run,eave-.042),.073,wood,T.woodwork,4)
  }
  if(finish.number)tile.label(q(mid,.222),u,y+2.372,.46,.132,finish.number,finish.paint,flip,{ink:0xffecc2})
}

function porchLamp(tile,wall,x){
  const {q,y}=wall,m=tile.near,h=y+1.99
  m.beam(at(q(x,.022),h+.173),at(q(x,.328),h+.173),.022,iron,T.metal,5)
  const p=q(x,.293)
  m.pole(p,h-.214,.056,.067,iron,T.metal,5,.13)
  m.pole(p,h-.158,.233,.099,0xe0c08b,T.frosted,5,.136)
  m.pole(p,h+.074,.107,.179,iron,T.metal,5,.042)
  m.pole(p,h+.175,.055,.037,0x927955,T.brass,6,.023)
  for(const s of [-1,1])m.beam(at(q(x+s*.078,.332),h-.158),at(q(x+s*.109,.339),h+.077),.011,iron,T.metal,4)
}

function drain(tile,{q,top,len,y},side){
  const n=tile.near,x=side<0?.312:len-.312
  const spout=(z,h)=>at(q(x,z),h)
  const c=0x393a34
  const points=[spout(.217,top-.145),spout(.217,top-.317),spout(.081,top-.468),
    spout(.081,y+.225),spout(.202,y+.11)]
  for(let j=1;j<points.length;j++)n.beam(points[j-1],points[j],.047,c,T.metal,6)
  for(let h=top-.644;h>y+.247;h-=1.522)n.pole(q(x,.081),h,.049,.062,iron,T.metal,6)
  n.pole(q(x,.219),y+.051,.101,.079,iron,T.metal,6,.116)
}

function courses(tile,wall,finish){
  const {q,u,y,top,len,front,dw,mid}=wall,m=tile.base,n=tile.near
  const intervals=front?[[0,mid-dw*.5-.187],[mid+dw*.5+.187,len]]:[[0,len]]
  for(const [l,b] of intervals)if(b-l>.1){
    const c=scale(finish.stone,.71)
    m.wall(q(l,.018),q(b,.018),y-.154,.394,c,T.limestone,b-l,.394,l,0)
    n.box(q((l+b)/2,.028),y+.234,b-l,.048,.079,scale(c,1.08),T.dressedStone,u)
  }
  if(!finish.quoin)return
  const count=Math.floor((top-y-.113)/.313),h=(top-y-.192)/count
  for(const side of [-1,1]){
    const edge=side===-1?0:len
    const nearby=wall.windows.some(({x,w})=>Math.abs(x-edge)-w*.5<.509)
    if(nearby||front&&Math.abs(mid-edge)-dw*.5<.58)continue
    for(let j=0;j<count;j++){
      const size=(j+wall.i)%2?.436:.254
      const a=edge-side*size
      const c=scale(finish.stone,j%3===0?.917:1)
      n.wall(q(edge,.032),q(a,.032),y+.172+j*h,h-.012,c,T.dressedStone)
      n.wall(q(a,.032),q(a),y+.172+j*h,h-.012,c,T.dressedStone)
    }
  }
}

export function cottageFront(tile,f,wall,plan,finish,name){
  const {front,store,mid,dw,windows}=wall
  if(front){
    finish.number=f.tags['addr:housenumber']
    lintel(tile,wall,finish)
    if(store)highStreet(tile,wall,finish,name)
    const lampX=mid+finish.hand*(dw*.5+.378)
    if(lampX>.347&&lampX<wall.len-.347&&!windows.some(a=>!a.level&&Math.abs(a.x-lampX)<a.w*.5+.294))
      porchLamp(tile,wall,lampX)
  }
  if(!front||!store)courses(tile,wall,finish)
  const form=plan.shire?.form
  if(form&&form.cover!=='thatch'&&form.row!=='side'&&Math.abs(dot(wall.u,form.u))>.999)
    drain(tile,wall,finish.hand)
  if(f.tags.house!=='terraced'||front||wall.i%2===0)frontPlanting(tile,f,wall,finish)
}
