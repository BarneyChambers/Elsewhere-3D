import {add,at,basis,dir,dot,hash,normal,random,scale,sub,TAU} from './geo.js'
import {T} from './mesh.js'
import {ceilingHoles} from './gallery.js'
import {wellOpening} from './stairs.js'
import {metal,steel,ivory} from './fitting-tools.js'

// Intersect a family of parallel lines with the actual ceiling polygon. The
// even/odd spans exclude stair voids, atria and the missing part of L plans.
export function crossSections(room,axis,pitch,offset,emit){
  const [x,z]=room.box
  const origin=[(x+room.box[2])/2,(z+room.box[3])/2],v=normal(axis)
  const frame=basis(origin,axis)
  const rings=[room.p,...ceilingHoles(room)]
  if(room.stairs&&(room.level||0)+1<room.stairs.levels)rings.push(wellOpening(room.stairs))
  const local=rings.map(ring=>ring.map(p=>[dot(sub(p,origin),axis),dot(sub(p,origin),v)]))
  const low=Math.min(...local[0].map(p=>p[1])),high=Math.max(...local[0].map(p=>p[1]))
  const n=Math.ceil((low+.061-offset)/pitch)
  for(let k=n;k*pitch+offset<high-.061;k++){
    const y=k*pitch+offset,edges=[]
    for(const ring of local)for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length]
      if((a[1]>y)!==(b[1]>y))edges.push(a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]))
    }
    edges.sort((a,b)=>a-b)
    for(let i=0;i+1<edges.length;i+=2){
      const L=edges[i]+.072,R=edges[i+1]-.072
      if(R-L>.23)emit(frame((L+R)/2,y),axis,R-L,k)
    }
  }
}

function fan(m,p,y,u){
  const witness=m.n
  m.pole(p,y-.262,.261,.021,metal,T.metal)
  m.pole(p,y-.321,.108,.124,0x505754,T.enamel,12,.109)
  for(let j=0;j<4;j++){
    const a=dir(Math.atan2(u[1],u[0])+j*TAU/4)
    const blade=add(p,a,.442)
    m.box(blade,y-.319,.713,.027,.152,0x636b62,T.metal,a,true)
    m.box(add(blade,a,.311),y-.292,.046,.008,.147,steel,T.metal,a)
  }
  m.pole(p,y-.441,.132,.063,ivory,T.porcelain,11,.121)
  m.observe?.(witness,'fan')
}

// Service spaces use suspended twin tubes. Hospitality and retail use
// timber joists, recessed warm lamps and pendants above the table groups.
function tradeCeiling(m,room,y,u,v,scheme,style,coarse){
  const cold=scheme.industrial
  const lamp=cold?0xe2edfa:0xffd29a
  if(!coarse){
    crossSections(room,u,3.05,1.525,(p,a,w)=>{
      m.box(p,y-.149,w,.147,.094,cold?metal:style.wood,cold?T.metal:T.wood,a,true)
      if(cold)m.box(p,y-.178,w,.033,.192,metal,T.metal,a,true)
    })
  }
  for(const p of scheme.panels){
    if(coarse){
      m.flat(p,u,y-(cold?.225:.087),cold?1.174:.285,cold?.179:.285,lamp,T.light)
    }else if(cold){
      m.box(p,y-.197,1.232,.065,.246,metal,T.metal,u,true)
      for(const k of [-1,1]){
        m.box(add(p,u,k*.469),y-.144,.019,.144,.019,steel,T.metal,u)
        m.box(add(p,v,k*.058),y-.224,1.159,.036,.039,lamp,T.tube,u,true)
      }
    }else{
      m.pole(p,y-.074,.072,.157,metal,T.metal,10,.138)
      m.pole(p,y-.085,.014,.117,lamp,T.light,10)
    }
  }
}

// One draw per eligible opening, in wall order. The room's light survey
// can replay the same slat heights without building the ceiling mesh.
export function officeBlinds(room){
  const scheme=room.office||room.workplace
  if(!scheme||scheme.warm||scheme.industrial)return
  if(room.workplace&&!['medical','school','laboratory','books','office','bank'].includes(room.workplace.kind))return
  const r=random(hash('blinds',room.salt))
  return h=>Math.floor(r(.274,.86)*h/.082)
}

export function officeCeiling(m,room,coarse=false,style,clock){
  const y=room.y+(room.stairs?.ceiling||2.92)
  const scheme=room.office||room.workplace
  const u=room.street.u,v=normal(u)
  if(scheme.warm||scheme.industrial)return tradeCeiling(m,room,y,u,v,scheme,style,coarse)
  const rail=(p,a,w)=>m.flat(p,a,y-.027,w,.017,0x82847e,T.metal)
  crossSections(room,u,.61,.305,rail)
  crossSections(room,v,.61,.305,(p,a,w)=>m.flat(p,a,y-.029,w,.016,0x82847e,T.metal))
  for(const [i,p] of scheme.panels.entries()){
    if(coarse){
      m.flat(p,u,y-.086,1.152,.533,0xd9eeff,T.light)
      continue
    }
    const fixture=m.n
    if(m.dense&&m.campus){
      // Sealed flush panels over wards and large teaching halls. A
      // 4,400 m² floor can have over four hundred of these luminaires.
      m.flat(p,u,y-.084,1.221,.602,0x777c7a,T.metal)
      for(const side of [-1,1])m.flat(add(p,v,side*.133),u,y-.087,1.146,.237,0xd9eeff,T.light)
      m.observe?.(fixture,'fluorescent')
      continue
    }
    m.box(p,y-.084,1.221,.057,.602,0x777c7a,T.metal,u,true)
    m.flat(p,u,y-.085,1.152,.533,0xd2d8d2,T.enamel)
    const worn=room.brief.wear>.52&&i%7===6
    for(const a of [-1,0,1]){
      m.flat(add(p,v,a*.159),u,y-.087,1.104,.112,worn?0xa8a79d:i%4?0xd9eeff:0xffefcd,worn?T.enamel:T.light)
    }
    for(let k=-4;k<=4;k++)m.flat(add(p,u,k*.114),u,y-.091,.013,.519,0x737c7b,T.metal)
    m.observe?.(fixture,'fluorescent')
  }
  if(coarse)return
  if(clock){
    const {p,u,w}=clock,z=normal(u),start=m.n
    const size=Math.min(w,.478),level=Math.min(y-.54,room.y+2.133)
    m.beam(at(p,level),at(add(p,z,.077),level),size*.5,metal,T.enamel,24,size*.5,true)
    m.panel(add(p,z,.079),u,level-size*.46,size*.92,size*.92,ivory,T.clock)
    m.observe?.(start,'wallClock')
  }
  if(scheme.fan)fan(m,scheme.fan,y,u)
  const rows=officeBlinds(room)
  if(!rows)return
  for(const wall of room.walls){
    const dir=[wall.inward[1],-wall.inward[0]]
    for(const {x,w,b,h,door} of wall.holes){
      if(door||w<.53)continue
      const p=add(add(wall.a,wall.u,x),wall.inward,.172)
      const witness=m.n,high=room.y+b+h
      m.box(p,high-.086,w,.077,.094,metal,T.metal,dir)
      const n=rows(h)
      for(let i=0;i<n;i++){
        const at=high-.126-i*.082
        m.panel(p,dir,at,w-.031,.043,0x979f96,T.metal)
        if(!m.crowdedWard)m.flat(p,dir,at,w-.031,.063,0xb8bbae,T.metal)
      }
      if(n)m.observe?.(witness,'blinds')
      for(const k of [-.329,.329]){
        const cord=add(p,dir,w*k)
        if(m.crowdedWard)m.panel(add(cord,wall.inward,.007),dir,high-n*.082-.105,.008,n*.082+.068,0x61605c,T.cloth)
        else m.pole(cord,high-n*.082-.105,n*.082+.068,.004,0x61605c,T.cloth,4)
      }
    }
  }
}

export function studioCeiling(m,room,s,coarse=false){
  const y=room.y+(room.stairs?.ceiling||2.92)
  const r=random(hash('studio ceiling',room.salt))
  const u=room.u
  if(room.gallery?.deck){
    const bay=room.gallery,q=basis(bay.p,bay.u)
    const p=q(0,bay.d*.114)
    m.box(p,y-.112,bay.w+.16,.105,.144,metal,T.metal,bay.u,true)
    m.pole(p,y-.673,.591,.032,metal,T.metal)
    fan(m,p,y-.67,bay.u)
  }
  crossSections(room,u,r(2.83,3.38),.281,(p,a,w,i)=>{
    const witness=m.n
    if(coarse){
      m.box(p,y-.206,w,.206,.138,metal,T.metal,u)
      if(!(i%2)&&w>=3.7)m.flat(p,u,y-.209,w-.2,.014,0xefbd85,T.light)
      return
    }
    // Close the installation tolerance at each end with a bearing plate.
    for(const side of [-1,1])
      m.box(add(p,u,side*(w/2+.027)),y-.225,.094,.222,.25,metal,T.metal,u,true)
    m.box(p,y-.192,w,.193,.061,metal,T.metal,u)
    m.box(p,y-.217,w,.041,.186,0x343434,T.metal,u,true)
    m.observe?.(witness,'beam')
    // A bowed cable draped between steel beams. The same sample points
    // carry the sockets, making a continuous run even on short returns.
    if(i%2||w<3.7)return
    const n=Math.ceil(w/1.089),q=basis(p,u)
    const height=t=>y-.205-.183*(4*t*(1-t))
    for(let j=0;j<n;j++){
      const t=j/n,v=(j+1)/n,x=w*(t-.5),z=.071
      m.beam(at(q(x,z),height(t)),at(q(w*(v-.5),z),height(v)),.009,metal,T.solid,4)
      if(!j)continue
      m.pole(q(x,z),height(t)-.059,.071,.026,metal,T.metal,7)
      m.pole(q(x,z),height(t)-.136,.077,.039,0xffcf83,T.light,8,.019)
    }
  })
  if(room.brief.conversion){
    crossSections(room,normal(u),5.31,1.331,(p,a,w)=>{
      const color=scale(s.trim,.83)
      if(coarse){
        m.box(p,y-.436,w,.184,.184,color,T.metal,a)
        return
      }
      const line=t=>at(add(p,a,t),y-.344)
      const brass=0x987346
      m.beam(line(w/2),line(-w/2),.098,color,T.metal,9,.098,true)
      // Pipe clips at each cut end, even on the short returns at a
      // gallery edge. Intermediate hangers never cross the missing slab.
      const n=w<.55?0:Math.ceil(w/3.41),length=Math.max(0,w-.3)
      for(let j=0;j<=n;j++){
        const t=n?length*(j/n-.5):0,anchor=add(p,a,t)
        m.beam(line(t-.033),line(t+.033),.115,brass,T.brass,9,.115,true)
        m.box(anchor,y-.25,.041,.245,.047,brass,T.brass,a)
        m.box(anchor,y-.031,.114,.031,.125,metal,T.metal,a,true)
      }
    })
  }
}
