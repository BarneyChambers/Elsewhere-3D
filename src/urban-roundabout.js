import {add,at,basis,dir,dot,hash,inShape,normal,random,scale,segDist2,sub,TAU,unit} from './geo.js'
import {refuge} from './roundabout-paving.js'
import {tactilePaving} from './active-street.js'
import {clearLamp} from './streetlights.js'
import {bush} from './flora.js'
import {T} from './mesh.js'

const white=0xf2eddb,limestone=0xd2c6aa,up=[0,1,0]

// Offset every vertex from its own ground sample. The same geometry
// spans a mild crossfall and the seam between two streamed sectors.
function band(tile,m,c,r0,r1,h0,h1,n,ink,texture,divisions=1){
  const edge=(i,r,h)=>{
    const p=add(c,dir((i%n)*TAU/n),r)
    return at(p,tile.h(p)+h)
  }
  for(let i=0;i<n;i++){
    const colour=typeof ink==='function'?ink(i):ink
    m.quad(edge(i,r0,h0),edge(i+1,r0,h0),edge(i+1,r1,h1),edge(i,r1,h1),
      colour,texture,divisions/n,Math.hypot(r1-r0,h1-h0)*.62,r0===r1?null:up,i*divisions/n)
  }
}

// A low textured apron allows the inside wheels of a long vehicle to
// overrun the painted line. Only the raised inner retaining kerb is solid.
function island(tile,plan,id){
  const {centre:c,core:r,apron:s}=plan,m=tile.base,n=64
  const rand=random(hash(id,tile.seed))
  band(tile,m,c,s+.14,s+.33,.026,.026,n,white,T.solid)
  band(tile,m,c,s+.02,s-.19,.012,.076,n,i=>scale(limestone,i%3===0?.84:.96),T.slab,22)
  band(tile,m,c,s-.19,r,.076,.092,n,i=>scale(0xbb7252,rand(.87,1.12)),T.paving,18)
  band(tile,m,c,r+.11,r+.11,.056,.29,n,0x8a8073,T.slab,16)
  band(tile,m,c,r+.11,r-.15,.29,.318,n,i=>scale(limestone,(i%2)*.086+.91),T.slab,16)
  band(tile,m,c,r-.15,r-.15,.318,-.08,n,0x716b5a,T.slab,16)
  for(let i=0;i<32;i++){
    const a=add(c,dir(i*TAU/32),r),b=add(c,dir((i+1)*TAU/32),r)
    const y=tile.h(a),z=tile.h(b)
    tile.solid(a,b,Math.min(y,z)-.075,.393+Math.abs(y-z),null,.115)
  }
  // Leave setbacks for sightlines from the approaches. Bands of
  // planting stop short of the chevron boards, even on the small islands.
  const count=Math.floor(r*5.6)
  for(let i=0;i<count;i++){
    const p=add(c,dir(TAU*i/count),r-1.33+rand(-.16,.12))
    bush(tile,p,rand,rand(.49,.76))
  }
  centrepiece(tile,c,r,rand,plan.arms.length)
}

// A sculpted steel centrepiece, a small stand of conifers, or a dry
// stone garden according to the neighbourhood. All reserve the actual
// footprint of their plinth or trunk.
function centrepiece(tile,p,r,rand,arms){
  const m=tile.base,y=tile.h(p),lang=tile.district?.lang
  const size=Math.min(1,r/5),turn=rand(0,TAU)
  if((lang==='ru'||arms===4&&lang!=='ar')&&rand()<.76){
    for(let k=0;k<3;k++){
      const q=add(p,dir(turn+TAU*k/3),size*.94),z=tile.h(q),h=size*rand(2.5,4.7)
      m.pole(q,z-.08,h*.75,.13,0x594338,T.bark,7,.06)
      for(let j=0;j<5;j++){
        const w=(1-j*.132)*size
        m.pole(q,z+.49+(h-.65)*j*.16,h*.41,w,scale(0x305946,1+j*.088),T.hedge,9,w*.055)
      }
      tile.solid(q,q,z,h*.76,null,.13)
      tile.shadows.push([q,size,size,0])
    }
    return
  }
  const radius=size*1.56
  m.pole(p,y-.28,.71,radius,0x807569,T.slab,16,radius)
  m.pole(p,y+.43,.085,radius+.08,limestone,T.slab,16,radius+.08)
  m.pole(p,y+.515,.46,radius*.77,0x434345,T.stone,16,radius*.77)
  m.pole(p,y+.975,.088,radius*.82,0xb8a48a,T.slab,16,radius*.82)
  tile.solid(p,p,y-.12,1.21,null,radius)
  tile.shadows.push([p,radius+.55,radius+.55,0])
  if(lang==='ar'){
    for(let k=0;k<4;k++){
      const u=dir(turn+k*TAU/4)
      for(const sign of [-1,1]){
        const a=at(add(p,u,sign*size*.79),y+1.05)
        const b=at(add(p,u,sign*size*1.08),y+1.05+size*1.9)
        m.beam(a,b,.145,0xe2ca9e,T.ashlar,6,.206)
        m.beam(b,at(p,y+1.05+size*3.44),.206,0xe2ca9e,T.ashlar,6,.075)
      }
    }
    m.pole(p,y+1.05,size*3.6,.105,0xbd8442,T.brass)
    m.pole(p,y+1.05+size*3.6,size*.49,.17,0xe2b65c,T.brass,8,.018)
    tile.solid(p,p,y+1,4*size,null,1.01*size)
    return
  }
  // Three rising folded vanes around an open core. A thinner gold edge
  // follows the changing radius of each sheet.
  const colour=lang==='zh'?0xd03926:rand.pick([0x467f72,0x427b9c,0xa9583b])
  for(let k=0;k<3;k++){
    const edge=(i,t)=>{
      const f=i/16,angle=turn+k*TAU/3+f*3.57+t*.58
      const radius=(.47+Math.sin(f*Math.PI)*.98)*size*(.87+.24*t)
      return at(add(p,dir(angle),radius),y+1.05+(3.65*f+.57*f*t)*size)
    }
    for(let i=0;i<16;i++){
      const a=edge(i,-1),b=edge(i,1),c=edge(i+1,1),d=edge(i+1,-1)
      m.quad(a,b,c,d,colour,T.metal,.55,.22)
      m.beam(b,c,.043,0xf5b542,T.brass,4)
    }
  }
  tile.solid(p,p,y+1,3.9*size,null,1.11*size)
}

// The face is built in its own plane. Both the white arrows and the
// inverted triangle remain recognisable from the driver's seat.
function yieldBoard(tile,p,u,id){
  const m=tile.base,z=tile.h(p),v=normal(u)
  const q=(x,y,d=.048)=>at(add(add(p,v,-x),u,d),z+y)
  m.pole(p,z,3.14,.052,0x68696a,T.metal)
  tile.solid(p,p,z,3.14,null,.055)
  tile.solids.at(-1).sign=id
  for(const [d,s,ink] of [[.051,.67,0xcb3321],[.063,.465,white]]){
    m.tri(q(0,2.84-s,d),q(.866*s,2.84+s*.5,d),q(-.866*s,2.84+s*.5,d),ink,T.metal)
  }
  const disk=(a,r,d)=>q(Math.cos(a)*r,1.59+Math.sin(a)*r,d)
  for(const [d,r,ink] of [[.052,.444,white],[.065,.412,0x145082]]){
    for(let i=0;i<18;i++)
      m.tri(q(0,1.59,d),disk(i*TAU/18,r,d),disk((i+1)*TAU/18,r,d),ink,T.metal)
  }
  for(let k=0;k<3;k++){
    const a=k*TAU/3,edge=(t,r)=>disk(a+t,r,.077)
    for(let j=0;j<5;j++){
      const t=j*.224
      m.quad(edge(t,.19),edge(t,.269),edge(t+.224,.269),edge(t+.224,.19),white)
    }
    m.tri(edge(1.06,.109),edge(1.06,.356),edge(1.85,.244),white)
  }
}

// Set back the post along the right-hand kerb of the incoming lane.
// Move it round the return on a short approach or beside a crossing.
function* boardPositions(tile,plan,i){
  const a=plan.arms[i],c=plan.corners.at(i-1)
  const left=normal(a.u),q=basis(a.origin,a.u)
  const along=Math.max(a.edges[0]+.41,a.line+.61)
  const clear=p=>!inShape(p,plan)&&clearLamp(p,tile.fs)
  for(let x=along;x<a.limit;x+=.78){
    if(Math.abs(x-a.crossing)<1.43)continue
    for(const gap of [1.78,2.17]){
      const p=q(x,-a.w-gap)
      if(clear(p))yield p
    }
  }
  // On a thin nose the path turns tightly around the tip. A post goes
  // into the widening wedge behind the walk and clear of both lanes.
  for(const f of [.976,.91,.83,.77,.63,.5,.39]){
    const k=Math.floor((c.p.length-1)*f)
    for(const gap of [1.84,2.52,3.16]){
      const p=add(c.p[k],c.normals[k],gap)
      if(dot(sub(p,a.origin),left)<-a.w&&clear(p))yield p
    }
  }
  // Some wedges become wide enough only beyond the adjoining crossing.
  // Search along the nose bisector before omitting a roadside sign.
  if(c.nose)for(let k=Math.floor(c.p.length*.69);k>=c.p.length*.4;k--){
    for(const gap of [3.84,4.28,4.56,4.84]){
      const p=add(c.p[k],c.normals[k],gap)
      if(dot(sub(p,a.origin),left)<-a.w&&clear(p))yield p
    }
  }
}

function chevrons(tile,plan,a){
  const m=tile.base,d=unit(sub(a.join,plan.centre)),v=normal(d)
  const p=add(plan.centre,d,plan.core-.52),y=tile.h(p)
  const q=(x,z)=>at(add(add(p,v,-x),d,.06),y+1.01+z)
  for(const t of [-.57,.57]){
    const post=add(p,v,t)
    m.pole(post,y-.11,1.39,.038,0x797a75,T.metal)
  }
  m.box(p,y+.704,1.68,.598,.091,0x174977,T.metal,v,true)
  for(const x of [-.56,0,.56]){
    for(const z of [-.249,.249]){
      m.quad(q(x+.1,0),q(x-.16,z),q(x+.025,z),q(x+.29,0),white)
    }
  }
}

function circulatingArrow(tile,plan,i){
  const a=plan.arms[i],b=plan.arms[(i+1)%plan.arms.length],r=plan.track
  const gap=(b.heading-a.heading+TAU)%TAU,middle=a.heading+gap*.5
  const q=(x,z)=>{
    const p=add(plan.centre,dir(middle-x/r),r+z)
    return at(p,tile.h(p)+.036)
  }
  const m=tile.base
  for(let j=0;j<5;j++){
    const x=-1.39+j*.36
    m.quad(q(x,-.087),q(x+.36,-.087),q(x+.36,.087),q(x,.087),white,T.solid,1,1,up)
  }
  m.tri(q(.33,-.492),q(.33,.492),q(1.39,0),white)
}

function splitter(tile,a){
  const q=basis(a.origin,a.u),m=tile.base
  const {front:x,back:end,raised}=refuge(a)
  if(!raised)return
  const ps=[[x,0],[x+.27,-.317],[end-.41,-.114],[end,0],[end-.41,.114],[x+.27,.317]]
  const base=ps.map(([d,y])=>q(d,y))
  const mid=q((x+end)*.5,0),z=tile.h(mid)
  for(let i=0;i<base.length;i++){
    const p=base[i],b=base[(i+1)%base.length],h=tile.h(p),k=tile.h(b)
    m.quad(at(p,h-.08),at(b,k-.08),at(b,k+.127),at(p,h+.127),0x8f8470,T.slab)
    m.tri(at(mid,z+.137),at(b,k+.127),at(p,h+.127),limestone,T.slab)
  }
  const post=q(x+.54,0),y=tile.h(post)
  m.pole(post,y+.107,.69,.104,0xce8c29,T.metal,8,.081)
  m.pole(post,y+.505,.16,.113,white,T.metal,8,.1)
  m.pole(post,y+.796,.06,.093,0x34383b,T.metal)
}

function mouth(tile,plan,i,id){
  const a=plan.arms[i],m=tile.base,q=basis(a.origin,a.u)
  // Ownership follows the first valid survey position. If a street
  // fixture already occupies it, shift the post within that sector.
  let assigned=false
  for(const post of boardPositions(tile,plan,i)){
    if(!tile.owns(post)){
      if(!assigned)break
      continue
    }
    assigned=true
    if(tile.solids.some(s=>segDist2(post,s.a,s.b)<(.71+s.r)**2))continue
    yieldBoard(tile,post,a.u,id+'/arm/'+i+'/yield')
    break
  }
  // These are the straight dropped sections on the surveyed pedestrian
  // route. Each landing has its own sector owner at a streaming boundary.
  const {crossing}=refuge(a)
  if(crossing)for(const side of [-1,1]){
    const landing=q(a.crossing,side*(a.w+.36))
    if(tile.owns(landing))tactilePaving(tile,landing,a.u,1.76)
  }
  if(!tile.owns(a.join))return
  const n=Math.floor((a.w-.26)/.51)
  for(let k=0;k<n;k++){
    const offset=-.19-(k+.5)*(a.w-.38)/n
    const v=(x,y)=>{
      const p=q(a.line+x,offset+y)
      return at(p,tile.h(p)+.034)
    }
    m.tri(v(0,-.19),v(0,.19),v(.555,0),white)
  }
  splitter(tile,a)
  // Preserve a vehicle-length gap between the yield teeth and the
  // crosswalk. Tight mouths use the shared unmarked path instead.
  if(crossing){
    const count=Math.round((a.w*2-.76)/.78)
    for(let k=0;k<count;k++){
      const y=(k-(count-1)*.5)*.78
      m.drape(tile,q(a.crossing,y),a.u,.029,2.22,.37,white)
    }
  }
}

export function urbanRoundabout(tile,f){
  const plan=f.circle
  if(tile.owns(plan.centre)){
    island(tile,plan,f.id)
    for(const [i,a] of plan.arms.entries()){
      chevrons(tile,plan,a)
      circulatingArrow(tile,plan,i)
    }
  }
  for(let i=0;i<plan.arms.length;i++)mouth(tile,plan,i,f.id)
}
