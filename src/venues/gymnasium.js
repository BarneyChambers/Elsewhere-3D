import {at,basis,dot,normal,rect,TAU} from '../geo.js'
import {T} from '../mesh.js'
import {reserved} from '../stair-frame.js'

const ink=0x1e3854,steel=0x49637a,ivory=0xf4eed9,clay=0xce5629,blue=0x33688b

// Work across the doorway even when the parcel's first edge is a side wall.
// The upper deck needs an uninterrupted walk on all four sides, including
// the stair landing. Leave the original floor intact if that cannot fit.
export function gymOpening(site,stairs){
  if(!stairs||stairs.levels<2||stairs.rise+stairs.ceiling<5.5)return
  const {p}=site,u=normal(stairs.out),across=Math.abs(dot(site.u,u))>.99
  const span=Math.min(18,(across?site.w:site.d)-4.8)
  const depth=Math.min(21,(across?site.d:site.w)-4.6)
  for(const trim of [0,1.6,3.2,4.8,6.4,8]){
    const w=span-trim,d=depth
    if(w<9.6||d<9.3||reserved(stairs,p,u,w,d,1.48))continue
    return {p,u,w,d,ring:rect(p,u,w,d),deck:false}
  }
}

// The same fitted opening determines the painted key, backboard and
// spectator seats. On a shallow site use a smaller single-storey court.
export function gymRoom(room,place,along,shapeOK,q,u,depth){
  const bay=room.gallery
  if(bay){
    const {p,u,w,d,deck}=bay,pt=basis(p,u),side=normal(u)
    for(const s of [-1,1]){
      const face=side.map(x=>x*s)
      for(const z of [-.28,0,.28]){
        const x=s*(w*.5+(deck?1.48:1.22))
        if(deck||z>=0)place('bench',pt(x,d*z),face)
      }
    }
    if(deck)return
    const back=u.map(t=>-t),z=d*.5-1.17
    const hoop=place('hoopStand',pt(0,z),back)
    if(hoop){
      hoop.h=3.96
      room.court={p,u,w:w-.9,d:d-1.18}
    }
    for(const s of [-1,1])place('ballRack',pt(s*(w*.5+.84),-d*.29),side.map(x=>s*x))
    return
  }
  const back=u.map(t=>-t),z=depth-1.07
  const hoop=place('hoopStand',q(0,z),back)
  if(!hoop)along('hoopStand')
  if(hoop&&shapeOK(q(0,z-2.995),u,6.764,6.217))
    room.court={p:q(0,z-2.995),u,w:6.43,d:5.97}
  for(const s of [-1,1])place('ballRack',q(s*5.079,3.5),back)
  for(const extra of ['bench','bench','cabinet','bench'])along(extra)
}

export function gymFloor(m,room){
  const {p,u,w,d}=room.court,q=basis(p,u),y=room.y+.016
  const end=d/2,scale=Math.min(1,w/15,d/12)
  const paint=(x,z,width,depth,c=ivory,h=.007)=>m.flat(q(x,z),u,y+h,width,depth,c,T.mark)
  function arc(x,z,r,from,to,width=.065,c=ivory){
    const n=Math.ceil((to-from)*12)
    const edge=(i,a)=>{
      const t=from+(to-from)*i/n
      return at(q(x+a*Math.cos(t),z+a*Math.sin(t)),y+.012)
    }
    for(let i=0;i<n;i++)
      m.quad(edge(i,r-width/2),edge(i,r+width/2),edge(i+1,r+width/2),edge(i+1,r-width/2),c,T.mark)
  }
  m.flat(p,u,y,w+.37,d+.37,0xdfad75,T.boards,w/2.5,d/2.5)
  const key=4.86*scale,line=end-5.72*scale,r=1.8*scale
  paint(0,(line+end)/2,key,end-line,blue,.003)
  paint(0,line,key,.068)
  for(const s of [-1,1]){
    paint(0,s*end,w+.18,.173,ink,.004)
    paint(s*w*.5,0,.173,d,ink,.004)
    paint(0,s*end,w,.066)
    paint(s*w*.5,0,.066,d)
    paint(s*key*.5,(end+line)/2,.063,end-line)
    for(const a of [1.52,2.21,3.12,4.03,4.94])paint(s*(key*.5+.12),end-scale*a,.223,.069)
  }
  arc(0,line,r,0,TAU)
  arc(0,end-1.46*scale,1.24*scale,Math.PI,TAU)
  arc(0,end-1.46*scale,6.66*scale,Math.PI,TAU)
  for(const s of [-1,1])paint(s*6.66*scale,end-.73*scale,.065,1.46*scale)
  arc(0,-end,1.79*scale,0,Math.PI,.084,clay)
}

// Tie open steel webs into the ceiling above the upper ring. Fixtures
// are hung off the chord instead of hanging at the old shop ceiling.
export function gymTrusses(m,room){
  const {p,u,w,d}=room.gallery,q=basis(p,u)
  const y=room.y,s=room.stairs,h=y+s.rise+s.ceiling
  const n=Math.max(3,Math.ceil(d/3.8)),bays=Math.ceil(w/2.2)
  const X=i=>w*(i/bays-.5)
  for(let i=0;i<=n;i++){
    const z=d*(i/n-.5),beam=q(0,z)
    m.box(beam,h-.13,w+.21,.143,.161,steel,T.metal,u,true)
    m.box(beam,h-.79,w+.21,.107,.122,ink,T.metal,u,true)
    for(let j=0;j<bays;j++){
      const a=at(q(X(j),z),h-.731),b=at(q(X(j+.5),z),h-.089),c=at(q(X(j+1),z),h-.731)
      m.beam(a,b,.046,ivory,T.metal,5)
      m.beam(c,b,.046,ivory,T.metal,5)
    }
    for(const sign of [-1,1]){
      const x=sign*w*.5
      m.box(q(x,z),h-.786,.134,.722,.137,steel,T.metal,u)
      if(!i||i===n)continue
      const lamp=q(x*.61,z)
      m.box(lamp,h-.887,2.481,.102,.429,steel,T.metal,u,true)
      m.box(lamp,h-.923,2.372,.042,.362,0xfff8df,T.light,u,true)
    }
  }
  for(const sign of [-1,1]){
    const z=sign*d*.5
    m.box(q(0,z),y+s.rise-.285,w,.221,.13,ink,T.enamel,u,true)
    m.box(q(0,z),y+s.rise-.158,w,.069,.146,clay,T.enamel,u)
  }
  for(const x of [-.46,-.23,0,.23,.46])
    m.box(q(x*w,0),h-.073,.092,.078,d,0x9ca8b3,T.metal,u)
}
