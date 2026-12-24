import {add,at,basis,dot,normal,rect,scale,sub} from './geo.js'
import {T} from './surfaces.js'

// The plaster is part of the permanent shell. It must close the roof
// even before a room is streamed, or after its furniture is discarded.
// Leave room in the loft for the chimney foot, cheeks and reed backing.
const spring=2.92
function vault(room){
  const f=room.roof
  const y=room.y+spring-.012
  const rise=Math.min(2.55,f.rise*.69,room.top+Math.max(.13,f.rise-1.18)-y-.095)
  return {p:f.p,u:f.u,w:f.w-.055,d:f.d-.055,y,rise}
}

export function shireHeadroom(room,p){
  const f=vault(room)
  const z=Math.abs(dot(sub(p,f.p),normal(f.u)))
  return f.y-room.y+f.rise*(1-z/f.d)
}

export function shireLining(m,room){
  const {p,u,w,d,y,rise}=vault(room)
  const lime=0xe1d5be
  if(rise<.52||!room.finish?.shire||room.subdivision||room.garage||room.gallery||room.hall||room.brief?.radial){
    m.poly(room.p,room.y+spring,lime,T.ceiling,room.holes)
    room.shireVault=false
    return
  }
  // Bridge the 55 mm reveal to the surveyed footprint, including any
  // collinear entrance vertices. The inside wall finish overlaps this
  // step and the actual outside wall remains entirely uninterrupted.
  m.poly(room.p,y,lime,T.ceiling,[rect(p,u,2*w,2*d)])
  const q=basis(p,u),tip=x=>at(q(x,0),y+rise)
  for(const s of [-1,1]){
    const a=at(q(-s*w,s*d),y),b=at(q(s*w,s*d),y)
    m.quad(tip(-s*w),tip(s*w),b,a,lime,T.limewash,w*.83,1)
    m.tri(at(q(s*w,-s*d),y),b,tip(s*w),0xd5c5aa,T.limewash,d*.84,1)
  }
  // Enclosed bathrooms and bedrooms keep a separate ceiling. Extend
  // its back edge across the gap between the suite and the wall liner.
  for(const z of room.zones||[])if(z.door){
    const p=add(z.p,normal(z.u),-.036)
    m.box(p,y-.002,z.w+.018,.086,z.d+.086,0xbfa881,T.ceiling,z.u,true)
  }
}

// A rectangular section remains square to the rafter as its pitch
// changes. Each end is housed in a post or beam, hiding the end grain.
function rafter(m,q,x,a,b,A,B,width,depth,c){
  const k=depth*.5/Math.hypot(A-a,B-b),dz=(b-B)*k,dy=(A-a)*k
  const ends=(z,h)=>[
    at(q(x-width/2,z-dz),h-dy),at(q(x+width/2,z-dz),h-dy),
    at(q(x+width/2,z+dz),h+dy),at(q(x-width/2,z+dz),h+dy)]
  const l=ends(a,b),r=ends(A,B)
  for(let j=0;j<4;j++){
    const i=(j+1)%4
    m.quad(l[j],r[j],r[i],l[i],c,T.wood,Math.hypot(A-a,B-b)/2.8,(j%2?depth:width)/2.8)
  }
}

// A short vertical drop fixes the original switchable fitting to the
// sloping plaster. The game still sees the same bulb and switch points.
function hang(m,room,f,q,p){
  const d=sub(p,f.p),z=dot(d,normal(f.u))
  const h=f.rise*(1-Math.abs(z)/f.d)-.012
  if(h<.003)return
  for(const zone of room.zones||[])if(zone.door){
    const v=sub(p,zone.p)
    if(Math.abs(dot(v,zone.u))<=zone.w*.5&&Math.abs(dot(v,normal(zone.u)))<=zone.d*.5)return
  }
  const y=room.y+spring
  m.pole(p,y-.012,h+.047,.014,0x38332e,T.metal,6,.014,false)
  m.pole(p,y-.015,.033,.087,0x64503c,T.brass,8,.059)
  if(m.coarse||h<.144)return
  const x=dot(d,f.u)
  m.box(q(x,z),y+h-.084,.14,.102,.123,0x5a4736,T.wood,f.u,true)
  if(h>.83)m.pole(p,y+.205,.068,.033,0x947143,T.brass,8,.021)
}

export function shireTrusses(m,room,c){
  const f=vault(room),{p,u,w,d,rise,y}=f,q=basis(p,u),v=normal(u)
  const high=y+rise
  const side=scale(c,.79),wood=scale(c,1.16)
  const height=z=>high-rise*Math.abs(z)/d
  const count=Math.max(2,Math.round(2*w/3.15))
  const pitch=2*w/count
  const start=m.n
  m.box(p,high-.164,2*w,.173,.22,c,T.wood,u,true)
  for(const sign of [-1,1]){
    const z=sign*(d-.053)
    m.box(q(0,z),y-.118,2*w,.183,.113,side,T.wood,u,true)
    if(!m.coarse){
      const a=sign*d*.51
      m.box(q(0,a),height(a)-.123,2*w,.149,.167,wood,T.wood,u,true)
    }
  }
  for(let i=1;i<count;i++){
    const x=i*pitch-w
    // Keep a clear head above the partition lids. Near the eaves
    // the ends of each tie disappear into the lined slope.
    const level=y+.114,top=level+.194
    const span=2*d*(1-.092/rise)
    const tie=q(x,0)
    m.box(tie,level,.206,.194,span,c,T.wood,u,true)
    m.box(tie,top-.017,.183,high-top,.193,wood,T.wood,u,true)
    for(const s of [-1,1]){
      rafter(m,q,x,s*d,y-.033,0,high-.046,.154,.172,c)
      if(m.coarse)continue
      // A diagonal strut meets the post just above its iron shoe.
      const run=s*d*.47
      if(height(run)-top>.238)
        rafter(m,q,x,s*.065,top+.065,run,height(run)-.039,.123,.123,wood)
      for(const b of [level+.043,top-.054])
        m.beam(at(q(x+s*.093,0),b),at(q(x+s*.128,0),b),.018,0x362c22,T.wood,6,.016,true)
      if(span>3.1)
        m.box(q(x,s*span*.38),level-.006,.217,.205,.044,0x423e37,T.metal,u,true)
    }
    if(!m.coarse){
      m.box(tie,level-.014,.219,.283,.078,0x524d43,T.metal,u,true)
      m.box(tie,top+.033,.205,.062,.211,side,T.wood,v,true)
    }
  }
  m.observe?.(start,'beam')
  for(const {p,kind} of room.luminaires||[]){
    if(kind==='ceiling'||kind==='pendant'||kind==='panel')hang(m,room,f,q,p)
  }
  if(room.switch?.pull)hang(m,room,f,q,room.switch.p)
  if(!room.workplace&&!room.office&&!room.luminaires?.some(l=>l.kind==='pendant'))
    hang(m,room,f,q,room.center)
}
