import {mallSizes,mallRoom,mallFeature} from './venues/mall-shops.js'
import {sportSizes,sportPiece,sportRoom} from './venues/sport-rooms.js'
import {civicSizes,civicPiece,communityRoom} from './venues/community-rooms.js'
import {naveSizes,navePiece,furnishNave} from './venues/naves.js'
import {sanctuarySizes,sanctuary,sanctuaryPiece} from './venues/sanctuary.js'
import {T} from './mesh.js'
import {add,area,at,dir,normal,sub,dot,clamp,scale,basis,hash,random,TAU} from './geo.js'
import {insideFloor} from './floor-space.js'
import {inBay} from './garage-space.js'
import {reserved} from './stair-frame.js'
import {furniture} from './furnishings.js'

export const hallSizes={...naveSizes,...sanctuarySizes,...civicSizes,...sportSizes,...mallSizes,pew:[2.76,.706,1.04],lectern:[.851,.635,1.232],exhibit:[1.82,1.242,2.03],
  alternator:[4.27,4.27,2.19],pump:[4.75,2.26,2.24],fishstall:[3.4,1.53,1.27]}

// Width, depth and height in metres. Imported models use width, height, depth.
const sizes={
  ...hallSizes,
  cot:[1.956,.881,.615],sinkUnit:[.984,.544,1.019],console:[1.34,.49,.87],trunk:[1.04,.54,.59],
  noticeboard:[2.84,.21,2.16],pupilDesk:[1.35,1.09,1.05],
  shelf:[1.62,.47,1.92],
  kitchen:[2.85,.73,1.04],table:[1.83,1.22,.8],
  bench:[2.46,.74,.91],fridge:[.81,.76,1.93],plant:[.48,.48,.72],
  desk:[1.92,.82,1.12],pallet:[1.41,1.21,1.16],
  rack:[2.08,.67,1.86],...Object.fromEntries(Object.entries(furniture).map(([key,[w,h,d]])=>[key,[w,d,h]]))
}
const tones=[0xe7d9c7,0xddd5cc,0xb6bdc1,0xc3c59e,0xf1debb,0xe1e6e8]

export function hallPlan(room,e,f){
  const {walls,fittings:pieces,garage:bay,salt}=room,door=e.p
  const r=random(salt),style=random(hash('furniture',salt))
  const flip=area(f.p)>0?1:-1
  const threshold=1.41
  const shapeOK=(p,u,w,d)=>!reserved(room.stairs,p,u,w,d)&&!inBay(bay,p,u,w,d)&&insideFloor(f,p,u,w,d)
  const clear=[door,add(door,e.out,-1.25),add(door,e.out,-2.48)]
  if(f.wing)for(let i=.4;i<f.wing.depth;i+=.55)clear.push(add(door,e.out,-i))
  clear.push(room.center)
  if(bay)clear.push(add(add(bay.door,bay.out,-1.52),bay.u,-Math.sign(bay.offset)*(bay.width*.5+.41)))
  const place=(type,p,u,moving)=>{
    const [w,d,h]=sizes[type]
    if(!shapeOK(p,u,w+.13,d+.14))return false
    const v=normal(u),local=q=>[Math.abs(dot(u,sub(q,p))),Math.abs(dot(v,sub(q,p)))]
    // Keep the central aisle and the doorway clear.
    for(const q of clear){
      const [x,z]=local(q)
      if(x<w*.5+threshold&&z<d*.5+threshold+.09)return false
    }
    for(const other of pieces){
      if(other===moving)continue
      const [x,z]=local(other.p),r=other.w*.5,s=other.d*.5
      const a=Math.abs(dot(other.u,u)),b=Math.abs(dot(other.u,v))
      if(x<r*a+s*b+w*.5+.24&&z<r*b+s*a+d*.5+.24)return false
    }
    if(moving){
      moving.p=p;moving.u=u
      if(moving.model)moving.theta=-Math.atan2(u[1],u[0])
      return moving
    }
    const piece={type,p,u,w,d,h}
    if(furniture[type]){
      piece.model=type==='couch'&&style()<.52?'sofa':type
      piece.theta=-Math.atan2(u[1],u[0])
      piece.tone=type==='market'?0xb5ae9e:style.pick(tones)
    }
    pieces.push(piece)
    return piece
  }
  // Halls retain the long central runner and their own seating rules.
  function along(type,front=false){
    const [w,d]=sizes[type]
    const start=front?e.wall:r.int(0,walls.length-1)
    for(let j=0;j<walls.length;j++){
      const wall=walls[(start+j)%walls.length]
      if(wall.len<w+.58)continue
      const u=wall.u.map(x=>x*flip)
      const offset=add(wall.a,wall.inward,d/2+.19)
      const spots=front?[.16,.84,.5,.35,.65]:[r(.23,.77),.19,.81,.5,.34,.66]
      for(const a of spots){
        const p=add(offset,wall.u,clamp(a*wall.len,w*.5+.24,wall.len-w*.5-.24))
        const item=place(type,p,u)
        if(item)return item
      }
    }
  }
  const shelf=along('shelf',true)
  arrangeHall(room,e,place,shapeOK,along,style)
  if(room.gallery?.worship||room.venue==='bell-gable'&&room.level)furnishNave(room,place,shapeOK,shelf)
  return shelf
}

// A nave or exhibition gallery keeps its centre line clear even if a
// side wing, a courtyard or the stair landing takes up one of the bays.
function arrangeHall(room,e,place,shapeOK,along,r){
  const out=e.out,u=normal(out),v=out.map(x=>-x),q=basis(e.p,u)
  const depth=Math.max(...room.p.map(p=>dot(sub(p,e.p),v)))
  const breadth=Math.max(...room.p.map(p=>Math.abs(dot(sub(p,e.p),u))))
  const nave=room.hall==='nave'&&!room.level,gallery=room.hall==='gallery'
  const lecture=room.hall==='lecture'
  const hydro=['turbines','pumps'].includes(room.hall)
  if(room.hall==='abandoned'){
    // No trading counter, working tap, household or electric lamps.
    // Keep the surviving furniture and salvage away from the door.
    if(room.ghost==='school'){
      place('lectern',q(0,depth-2.32),u)
      for(const x of [-9.31,-5.6,-2.23,2.23,5.6,9.31])for(const z of [3.22,6.17,9.52]){
        if(r()<.82)place('pupilDesk',q(x,z),u)
      }
      for(const t of ['noticeboard','bookcase','files','cabinet'])along(t)
    }else if(room.ghost==='store'){
      for(const s of [-1,1]){
        for(const z of [4.34,7.22])place('rack',q(s*4.4,z),u)
      }
      for(const t of ['counter','files','pallet','shelf','rack'])along(t)
    }else{
      for(const t of ['trunk','cot','armchair','cabinet','table'])if(r()<.8)along(t)
    }
    return
  }
  if(room.hall==='community'){
    if(room.venue==='mall')mallRoom(room,place)
    else if(!communityRoom(room,place,along,q,u,breadth,depth))sportRoom(room,place,along,shapeOK,q,u,breadth,depth)
  }else if(room.hall==='refectory'){
    // Two long banks of benches, with a central aisle to the stair.
    for(const side of [-1,1])for(const x of [2.64,5.48,8.31]){
      const p=side*x
      if(place('table',q(p,depth*.56),u)){
        for(const z of [-1.43,1.43])place('pew',q(p,depth*.56+z),z>0?u:u.map(a=>-a))
      }
    }
    for(const name of ['kitchen','cabinet','sinkUnit','cabinet','counter'])along(name)
  }else if(room.hall==='fishmarket'){
    for(const side of [-1,1])for(const x of [4.45,10.12]){
      for(const z of [3.8,8.64,13.32]){
        place(room.level?'desk':'fishstall',q(x*side,z),u)
      }
    }
    for(const name of ['counter','rack','shelf','bench'])along(name)
  }else if(room.hall==='pumps'){
    for(const side of [-1,1]){
      if(!room.level){
        // Face the two intakes on the west wall from the south door.
        for(const x of [7.53,4.5,10.15])
          if(place('pump',q(x,depth/2+side*3.43),u))break
      }
      for(const z of [5.68,12.39,18.6]){
        place(room.level?'desk':'console',q(side*4,z),u)
        place(room.level?'files':'industrial',q(side*11.78,z),u)
      }
    }
  }else if(hydro){
    // Leave a central maintenance aisle and the stair landing clear.
    if(!room.level){
      for(let i=0;i<room.machines;i++){
        const x=(i-(room.machines-1)/2)*8
        for(const z of [depth-7.25,depth-12.5,8]){
          if(place('alternator',q(x,z),u))break
        }
      }
    }
    for(const s of [-1,1])for(const z of [5,11,17,23]){
      place(room.level?'desk':'industrial',q(s*(breadth-4.5),z),u)
      if(room.level)place('console',q(6*s,z),u)
    }
  }else if(room.venue&&sanctuary(room,place,shapeOK,q,u,breadth,depth)){
    // Leave the centre of the hall clear for the rows of mats.
  }else if(nave||lecture){
    // The service end faces the entrance. No sitting spot blocks an
    // adjacent seat, the stair or the central strip back to the door.
    const altar=nave&&room.venue==='basilica'&&place('highAltar',q(0,depth-1.34),u)
    if(depth>6.72)place('lectern',q(altar?-1.964:0,depth-1.34),u)
    if(nave&&room.venue&&depth>8){
      const piece=room.venue==='parish'?'votiveStand':'organ'
      const side=room.venue==='stave'?-1:1
      for(const x of [3.5,-3.5,6,-6]){
        const f=place(piece,q(side*x,depth-.836),u)
        if(f){f.design=room.venue;break}
      }
    }
    const cols=clamp(Math.floor((breadth-.8)/4.68),1,3)
    for(let i=0;i<cols;i++)for(const s of [-1,1]){
      const x=s*(3.08+i*4.82)
      for(let z=3.31;z<Math.min(depth-2.8,26);z+=2.147){
        if(Math.abs(z-depth*.5)<1.05&&depth>=14)continue
        const p=q(x,z)
        if(shapeOK(p,u,3.68,1.77)){
          const seat=place('pew',p,u)
          if(lecture&&seat)seat.lecture=true
        }
      }
    }
    if(!lecture&&depth>6&&shapeOK(q(0,(depth-1.96)*.5),u,1.73,depth-2.22)){
      room.runner={p:q(0,(depth-1.96)*.5),u,length:depth-2.22}
    }
  }else{
    const cols=clamp(Math.floor((breadth-1)/5.89),1,9)
    const rows=clamp(Math.floor((depth-.9)/5.31),1,15)
    const offset=r.int(0,3)
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)for(const s of [-1,1]){
      if(room.fittings.length>=43)break
      const x=s*(3.526+i*5.89),z=3.84+j*5.31
      const p=q(x,z)
      if(!shapeOK(p,u,3.26,2.61))continue
      if(gallery){
        const piece=place('exhibit',p,u)
        if(piece)piece.variant=(offset+i+j*3+(s<0?2:0))%4
      }else place(r.pick(['table','bookcase','desk','plant']),p,u)
    }
  }
  // The shallow chapel uses these side walls as access to the pews.
  const chapel=room.venue==='bell-gable'&&!room.level&&depth<=6.72
  if(!chapel&&room.hall!=='community')for(const name of hydro?['bench','industrial','files','desk','cabinet','rack']:gallery?['counter','files','bookcase','desk','cabinet','plant']:['bookcase','plant','cabinet','plant','desk'])along(name)
  // Pendant locations are also used by the local light pool pass.
  for(let j=0;j<Math.min(depth-1,56);j+=7.79){
    for(const s of [-1,1])for(let i=3.52;i<Math.min(breadth,34);i+=11.78){
      const p=q(i*s,j+2.39)
      if(room.gallery&&!room.gallery.deck&&Math.abs(dot(sub(p,room.gallery.p),room.gallery.u))<room.gallery.w*.5+1.43&&
        Math.abs(dot(sub(p,room.gallery.p),normal(room.gallery.u)))<room.gallery.d*.5+1.43)continue
      if(shapeOK(p,u,2.72,.86))room.lamps.push(p)
    }
  }
}

const dark=0x4c3324,walnut=0x785034,metal=0x425b57,gold=0xc19757,cream=0xd2ba91
export function hallPiece(m,f,y,worship=false){
  const {p,u,w,d,type}=f,pt=basis(p,u)
  const box=(x,z,b,width,h,depth,c,t=T.wood)=>m.box(pt(x,z),y+b,width,h,depth,c,t,u,true)
  const beam=(a,b,r,c)=>m.beam(a,b,r,c,T.metal,5)
  if(type==='mallPool'||type==='palmTub')return mallFeature(m,f,y)
  if(Object.hasOwn(sportSizes,type))return sportPiece(m,f,y)
  if(Object.hasOwn(civicSizes,type))return civicPiece(m,f,y)
  if(Object.hasOwn(naveSizes,type))return navePiece(m,f,y)
  if(f.prayer||Object.hasOwn(sanctuarySizes,type))return sanctuaryPiece(m,f,y)
  if(type==='pump'){
    const drum=(a,b,z,r,c,t=T.metal)=>m.beam(at(pt(a,0),y+z),at(pt(b,0),y+z),r,c,t,14,r,true)
    box(0,0,0,4.73,.28,2.25,0x626968,T.slab)
    box(.76,0,.28,2.13,.44,1.24,metal,T.metal)
    drum(-2.26,2.24,1.19,.336,metal)
    drum(-1.61,-.67,1.19,.897,0x177667)
    drum(-.85,-.74,1.19,.921,gold)
    drum(-.5,-.29,1.19,.496,gold)
    drum(.03,1.81,1.19,.647,0x285964,T.louver)
    for(let i=0;i<12;i++)drum(.05+i*.14,.11+i*.14,1.19,.699,0x317779)
    for(const x of [-2.1,2.01])drum(x,x+.09,1.19,.46,0x343e3b)
    m.pole(pt(-1.35,.22),y+1.63,.59,.238,metal,T.metal)
    return
  }
  if(type==='fishstall'){
    box(0,0,0,3.33,.83,1.42,0x47747c,T.siding)
    box(0,0,.82,3.4,.097,1.51,0xc5c3b6,T.metal)
    for(const j of [-1,0,1]){
      const x=j*1.11
      box(x,0,.91,1.04,.21,1.39,j?0x31596a:0x8a6143,T.boards)
      box(x,0,1.107,.98,.025,1.31,0xd6e5e4,T.frosted)
      for(const k of [-1,0,1]){
        const fish=(z,h=1.17)=>at(pt(x+k*.29+z*.12,z),y+h)
        const c=[0x93aab5,0xe49969,0x80968c][j+1]
        m.beam(fish(-.45),fish(-.13),.038,c,T.metal,6,.114)
        m.beam(fish(-.13),fish(.36),.114,c,T.metal,6,.031)
        m.beam(fish(.36),fish(.49),.028,c,T.metal,5,.113,true)
      }
    }
    return
  }
  if(type==='alternator'){
    const drum=(b,h,r,c,t=T.metal)=>m.pole(p,y+b,h,r,c,t,24)
    drum(0,.22,2.13,0x545653,T.concrete)
    drum(.22,1.36,1.91,0x1e6767)
    drum(1.58,.18,2.01,0xe1ac42)
    drum(1.76,.15,1.81,0x467776)
    drum(1.91,.25,.82,0x303e40)
    for(let i=0;i<18;i++){
      const axis=dir(i*TAU/18)
      m.box(add(p,axis,1.91),y+.26,.18,1.31,.114,0x427f77,T.metal,axis)
      m.pole(add(p,axis,1.62),y+1.91,.09,.078,0x383834,T.metal,6)
    }
    return
  }
  if(type==='pew'){
    if(f.lecture){
      for(const x of [-.91,0,.91]){
        box(x,0,.06,.085,.344,.28,metal,T.metal)
        box(x,0,.368,.848,.135,.557,0x1e5555,T.cloth)
        box(x,-.271,.46,.839,.485,.095,0x1e5555,T.cloth)
        box(x,-.316,.904,.856,.078,.109,walnut)
        box(x,-.324,.604,.763,.19,.044,walnut)
      }
      return
    }
    box(0,0,.384,w,.119,.518,walnut)
    // The pew's seat, back and two ends read clearly through the windows.
    // Save the mouldings, armrest caps and hymn book for the close view.
    if(worship&&m.coarse){
      box(0,-.274,.456,w,.512,.091,dark)
      for(const s of [-1,1])box(s*(w*.5-.071),0,0,.143,.811,d,dark)
      return
    }
    box(0,-.274,.456,w,.434,.069,dark)
    box(0,-.265,.886,w+.01,.083,.103,walnut)
    box(0,-.306,.571,w,.064,.095,walnut)
    for(const s of [-1,1]){
      const x=s*(w/2-.071)
      box(x,0,0,.143,.746,d,dark)
      box(x,.01,.728,.161,.081,d,walnut)
      box(x,-.247,.762,.144,.271,.174,dark)
    }
    box(.582,0,.506,.31,.059,.234,0x543534,T.cloth)
    box(.582,0,.512,.298,.043,.24,cream,T.paper)
    return
  }
  if(type==='lectern'){
    box(0,0,0,.78,.221,.58,dark)
    box(0,0,.211,.489,.75,.421,walnut)
    for(const s of [-1,1])box(.227*s,-.196,.211,.069,.748,.09,dark)
    box(0,0,.961,.688,.154,.561,dark)
    box(0,0,1.114,w,.073,d,walnut)
    box(0,0,1.194,.461,.038,.298,cream,T.paper)
    box(0,0,1.229,.008,.012,.301,0x962b22,T.cloth)
    m.pole(pt(0,-.224),y+.713,.02,.11,gold,T.metal,10)
    return
  }
  // Museum plinth, inlaid brass edge, caption card and a rotating set
  // of local exhibits. All surfaces share the room's ordinary draw call.
  box(0,0,0,w,.138,d,dark)
  box(0,0,.115,w-.117,.643,d-.136,0xb7a68c,T.slab)
  box(0,0,.748,w,.124,d,0x43332d)
  box(0,0,.82,w+.01,.025,d+.016,gold,T.metal)
  m.flat(pt(.46,-.477),u,y+.874,.483,.184,cream,T.paper)
  if(f.variant===0){
    // A mounted research launch with a bronze hull.
    for(const x of [-.4,.4])box(x,0,.86,.038,.247,.132,gold,T.metal)
    box(0,0,1.011,1.29,.143,.328,metal,T.metal)
    for(const s of [-1,1])m.tri(at(pt(s*.635,-.166),y+1.015),at(pt(s*.86,0),y+1.203),at(pt(s*.635,.166),y+1.015),metal,T.metal)
    box(0,0,1.148,1.46,.064,.387,walnut)
    box(-.13,0,1.211,.55,.173,.298,cream,T.slab)
    box(-.13,0,1.32,.565,.057,.321,0x273536,T.metal)
    box(-.13,0,1.386,.62,.042,.335,dark)
    m.pole(pt(-.281,0),y+1.39,.216,.064,0x943b31,T.metal)
    m.pole(pt(.374,0),y+1.2,.726,.023,gold,T.metal)
    for(const x of [-.67,.69])beam(at(pt(x,0),y+1.21),at(pt(.374,0),y+1.88),.009,dark)
  }else if(f.variant===1){
    // A small stone scale model.
    box(0,0,.87,1.48,.112,.746,0x948270,T.slab)
    for(let i=0;i<6;i++)for(const s of [-1,1]){
      m.pole(pt((i-2.5)*.234,s*.243),y+.981,.483,.054,cream,T.slab,8,.047)
    }
    box(0,0,1.461,1.417,.136,.733,cream,T.slab)
    for(const s of [-1,1])m.quad(at(pt(-.74,s*.409),y+1.6),at(pt(.74,s*.409),y+1.6),
      at(pt(.74,0),y+1.91),at(pt(-.74,0),y+1.91),metal,T.seam)
    for(const x of [-.712,.712])m.tri(at(pt(x,-.373),y+1.59),at(pt(x,.373),y+1.59),at(pt(x,0),y+1.91),cream,T.slab)
  }else if(f.variant===2){
    // Fragmentary patterned ceramics.
    for(let i=0;i<3;i++){
      const p=pt((i-1)*.558,(i%2)*.22-.126)
      const c=[0x954c2d,0x486d6a,0xb06e42][i],k=i===1?1:.71
      let r=.146,h=.877
      for(const [b,rr,colour] of [[.42,.267,c],[.064,.265,gold],[.208,.245,c],[.176,.09,c],[.16,.09,c],[.035,.14,cream]]){
        m.pole(p,y+h,k*b,r,colour,T.slab,13,rr)
        r=rr;h+=k*b
      }
      m.pole(p,y+h,.003,.111,0x322820,T.solid,13)
    }
  }else{
    const q=(a,i)=>at(add(p,dir(a),.51-i*.031),y+1.424+.41*Math.sin(a+i))
    for(let j=0;j<3;j++)for(let i=0;i<18;i++){
      beam(q(i*TAU/18,j),q((i+1)*TAU/18,j),.069,scale(j===2?gold:metal,.97+.16*Math.cos(i)))
    }
    m.pole(p,y+.87,1.096,.042,metal,T.metal,6)
    m.pole(p,y+1.36,.19,.163,gold,T.metal,12)
  }
}
