import {add,basis,dist2,dot,normal,rect,sub} from '../geo.js'
import {deckSpace} from '../gallery.js'
import {overlap} from '../interior-space.js'
import {reserved} from '../stair-frame.js'
import {T} from '../mesh.js'
import {prayerBays,prayerHall} from './prayer-halls.js'

const oak=0x673b23,walnut=0x402523,brass=0xce9649
const stone=0xb4a182,limestone=0xe2cda1,ivory=0xffebc0,ink=0x203551

// At places of worship the door faces the broad wall. Keep a continuous
// walk upstairs, with both stair approaches outside the guarded bay.
export function naveOpening({venue,stairs,u,p,door}){
  if(!stairs||stairs.levels!==2||stairs.ceiling<2.92)return
  const wood=venue==='stave',parish=venue==='parish'
  const bay=prayerBays.get(venue)
  if(!bay&&!wood&&!parish&&venue!=='basilica')return
  const v=normal(u)
  const depth=Math.max(...p.map(a=>dot(sub(a,door),v)))
  const width=2*Math.min(-Math.min(...p.map(a=>dot(sub(a,door),u))),Math.max(...p.map(a=>dot(sub(a,door),u))))
  // The parish opens across the nave, the basilica along the aisle.
  const [w,z,rear]=bay||[parish?16.1:10.18,parish?5.76:wood?3.07:2.94,wood?2.3:2.96]
  const d=depth-z-rear,centre=add(door,v,z+d*.5)
  if(d<(bay?5.32:3.45)||width<depth*1.94||w>width-5||reserved(stairs,centre,u,w,d,1.26))return
  return {p:centre,u,w,d,ring:rect(centre,u,w,d),choir:!bay,worship:true,deck:false}
}

export const naveSizes={timberPost:[.54,.54,2.92],stonePier:[.55,.55,2.92],font:[1.22,1.22,1.12],
  votiveStand:[2.38,.83,1.78],highAltar:[2.21,.918,2.489]}

// Lay out the old choir floor before cutting its balcony. A shelf, desk or
// displayed find keeps its ordinal and stock key if it needs moving.
// Search the four edges of the opening with the hall's placement checks.
function choir(room,g,place){
  deckSpace(room,g)
  const q=basis(g.p,g.u)
  for(const piece of room.fittings){
    if(!overlap(piece,g,1.48))continue
    const {type,w,d}=piece
    const dx=(g.w+d)*.5+1.62,dz=(g.d+d)*.5+1.39
    // Keep the front of relocated furniture facing the walking space.
    const candidates=[]
    for(const s of [-1,1]){
      const across=normal(g.u).map(x=>s*x),along=g.u.map(x=>-s*x)
      for(let j=-g.d*.5-1.64;j<g.d*.5+1.64;j+=.82)candidates.push({p:q(s*dx,j),u:across})
      for(let j=-g.w*.5;j<g.w*.5;j+=.82)candidates.push({p:q(j,s*dz),u:along})
    }
    candidates.sort((a,b)=>dist2(a.p,piece.p)-dist2(b.p,piece.p))
    for(const {p,u} of candidates){
      if(room.fittings.some(f=>f!==piece&&overlap(f,{p,u,w,d},.89)))continue
      if(place(type,p,u,piece))break
    }
  }
}

// In a narrow chapel the upper shelf can end up between the stair
// guard and the front wall. Use an open wall opposite the landing.
function chapelShelf(room,shelf,place){
  if(!shelf||!reserved(room.stairs,shelf.p,shelf.u,shelf.w,shelf.d,1.16))return
  for(const wall of room.walls){
    const u=[wall.inward[1],-wall.inward[0]]
    for(const t of [.25,.75,.5]){
      const p=add(add(wall.a,wall.u,t*wall.len),wall.inward,.425)
      if(reserved(room.stairs,p,u,shelf.w,shelf.d,1.16))continue
      if(place('shelf',p,u,shelf))return
    }
  }
}

export function furnishNave(room,place,shapeOK,shelf){
  const {venue,gallery:g}=room
  if(venue==='bell-gable')return chapelShelf(room,shelf,place)
  if(room.level)return choir(room,g,place)
  if(!g.choir)return prayerHall(room,place,shapeOK)
  const q=basis(g.p,g.u),wood=venue==='stave',parish=venue==='parish'
  // Centre the pillars under the trusses and arch feet, leaving a clear
  // route down the side aisles to the end pews.
  const rows=wood||parish?2:4
  const span=parish?5.14:g.w*.5-.098
  const run=g.d-(wood?.292:.524)
  for(const side of [-1,1])for(let i=0;i<rows;i++){
    const z=run*(i/(rows-1)-.5)
    place(wood?'timberPost':'stonePier',q(side*span,z),g.u)
  }
  if(!parish)return
  const front=basis(room.door,g.u)
  for(const x of [7.526,-7.526,5.223,-5.223,2.614,-2.614])if(place('font',front(x,1.486),g.u))break
  // The outer pews turn in toward the reader, with the same seat IDs
  // and approach tests as the parallel pews beside the centre aisle.
  for(const f of room.fittings){
    const x=dot(sub(f.p,g.p),g.u)
    if(f.type!=='pew'||Math.abs(x)<6.8)continue
    const t=Math.sign(x)*(Math.abs(x)>11?.437:.264)
    const u=add(g.u.map(v=>v*Math.cos(t)),normal(g.u),Math.sin(t))
    if(shapeOK(f.p,u,f.w+.16,f.d+.16)&&!room.fittings.some(b=>b!==f&&overlap({...f,u},b,.292)))f.u=u
  }
}

export function navePiece(m,{type,p,u},y){
  const box=(h,w,height,c,t)=>m.box(p,y+h,w,height,w,c,t,u,true)
  const pole=(h,height,r,c,t,sides=8,R=r)=>m.pole(p,y+h,height,r,c,t,sides,R)
  if(type==='highAltar'){
    const q=basis(p,u)
    const step=(a,w,h,d,c,t)=>m.box(p,y+a,w,h,d,c,t,u,true)
    step(0,2.21,.178,.91,stone,T.ashlar)
    step(.178,1.867,.706,.674,limestone,T.ashlar)
    step(.884,2.102,.092,.821,brass,T.brass)
    step(.976,2.199,.099,.895,ivory,T.cloth)
    m.box(q(0,-.408),y+.237,.726,.766,.062,0x692248,T.cloth,u)
    m.box(q(0,-.441),y+.423,.056,.498,.013,brass,T.brass,u)
    m.box(q(0,-.441),y+.722,.346,.059,.013,brass,T.brass,u)
    // The screen stands on the altar, clear of the opening behind it.
    m.box(q(0,.334),y+1.075,1.556,1.386,.095,ink,T.azulejo,u,true)
    for(const s of [-1,1])m.box(q(s*.748,.265),y+1.075,.095,1.383,.076,brass,T.brass,u)
    m.box(q(0,.265),y+2.406,1.548,.074,.076,brass,T.brass,u)
    step(1.075,.378,.112,.277,brass,T.brass)
    step(1.184,.103,1.292,.064,brass,T.brass)
    step(1.962,.904,.099,.07,brass,T.brass)
    for(const side of [-1,1])for(const s of [.651,.916]){
      const a=q(side*s,.018),h=s>.7?.462:.274
      m.pole(a,y+1.075,.086,.107,brass,T.brass,8,.042)
      m.pole(a,y+1.161,h,.027,brass,T.brass,8)
      m.pole(a,y+1.161+h,.083,.039,brass,T.brass,8,.093)
      m.pole(a,y+1.244+h,.236,.051,ivory,T.solid,8)
      m.pole(a,y+1.48+h,.137,.039,0xffb051,T.light,6,.006)
    }
  }else if(type==='votiveStand'){
    const q=basis(p,u)
    const rail=(x,z,a,w,h,d,c,t=T.wood)=>m.box(q(x,z),y+a,w,h,d,c,t,u,true)
    for(const s of [-1,1]){
      rail(s,0,0,.22,.28,.78,stone,T.slab)
      rail(s,0,.28,.164,1.17,.19,walnut)
      rail(s,0,1.432,.231,.082,.212,brass,T.brass)
    }
    for(let j=0;j<3;j++){
      const z=.245*(j-1),a=.635+j*.268
      rail(0,z,a,2.368,.084,.24,oak)
      rail(0,z-.103,a+.07,2.374,.039,.038,brass,T.brass)
      for(let i=-4;i<=4;i++){
        const h=.129+(i*i+j)%4*.024,point=q(.212*i,z)
        m.pole(point,y+a+.084,h,.057,ivory,T.solid,7)
        if((i+j)%3)m.pole(point,y+a+.084+h,.126,.043,0xffb051,T.light,6,.007)
      }
    }
  }else if(type==='font'){
    pole(0,.137,.606,stone,T.ashlar)
    pole(.137,.091,.461,limestone,T.slab)
    pole(.228,.142,.373,stone,T.ashlar,8,.226)
    pole(.37,.275,.223,ivory,T.ashlar)
    pole(.645,.294,.246,limestone,T.ashlar,8,.552)
    pole(.93,.12,.552,stone,T.ashlar)
    pole(1.05,.057,.57,ivory,T.slab)
    pole(1.108,.006,.464,ink,T.enamel)
    pole(1.115,.003,.403,0x55959e,T.glass)
  }else if(type==='timberPost'){
    box(0,.54,.2,stone,T.slab)
    pole(.2,2.55,.222,oak,T.boards,8,.177)
    box(2.75,.494,.17,walnut,T.wood)
    for(const h of [.244,.43,2.521,2.699])pole(h,.068,.234,brass,T.brass)
  }else{
    box(0,.55,.179,stone,T.ashlar)
    pole(.179,.139,.278,limestone,T.slab)
    pole(.318,.088,.248,stone,T.slab,12,.207)
    pole(.406,2.09,.207,ivory,T.ashlar,12,.182)
    pole(2.496,.087,.21,stone,T.slab,12,.25)
    pole(2.583,.176,.25,limestone,T.ashlar,8,.286)
    box(2.759,.55,.161,stone,T.slab)
  }
}
