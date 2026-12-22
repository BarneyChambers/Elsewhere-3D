import {T} from './mesh.js'
import {at,basis,contains,dot,hash,lerp,normal,random,rect,scale,sub} from './geo.js'
import {overlap} from './interior-space.js'
import {insideFloor} from './floor-space.js'
import {inBay} from './garage-space.js'
import {reserved} from './stair-frame.js'

// Flooring is chosen per address and storey. Keep patterns aligned with
// the front wall, including rooms rotated far from the world axes.
const floors={
  timber:[T.fir,0xa27045,0x9a7052,0xae8765,0x97735b],
  parquet:[T.parquet,0xb18561,0x9d724d,0x9c6844,0xbd9172],
  stone:[T.terrazzo,0xa1aaa5,0x999488,0x838783,0xb5a891],
  glazed:[T.ceramic,0xb0aaa1,0xb4b5a4,0xb9aa91,0x9ea9a5],
  carpet:[T.carpet,0x657e79,0x985a47,0x6b7884,0x928360]
}
const floorBook={
  workshop:['stone'],market:['stone','glazed'],clinic:['glazed','stone'],bakery:['glazed','timber'],
  dining:['glazed','parquet','timber'],library:['parquet','carpet'],classroom:['stone','timber'],
  pub:['timber','parquet'],office:['carpet','stone'],salon:['glazed','stone'],boutique:['parquet','stone'],
  lodgings:['carpet','timber'],family:['timber','parquet'],study:['carpet','parquet'],parlour:['parquet','carpet'],
  terrace:['glazed','timber'],galley:['glazed','stone','timber'],atelier:['timber','stone']
}

// Window sections and cornices belong to the building. Different tenants
// share the same joinery even when the paint and furniture change.
const joinery={
  brick:{rail:.49,cornice:T.wood,sill:T.slab},
  stone:{rail:.68,post:.108,sill:T.ashlar,cornice:T.plaster,band:.177},
  timber:{rail:.5,post:.12,band:.21,mullions:[-.17,.17]},
  glass:{frame:T.metal,post:.049,sill:T.metal,rail:0,cornice:T.metal,band:.064},
  panel:{frame:T.enamel,post:.065,sill:T.precast,rail:.76,mullions:[-.146],cornice:T.precast},
  lantern:{rail:.74,post:.069,mullions:[-.25,0,.25],cornice:T.fret,band:.204},
  gallery:{rail:.64,post:.097,cornice:T.fret,band:.276,sill:T.enamel},
  tile:{rail:.57,frame:T.enamel,cornice:T.azulejo,band:.225,sill:T.porcelain},
  court:{rail:.79,post:.117,cornice:T.screen,band:.268,sill:T.ashlar},
  veranda:{rail:.71,mullions:[-.16,.16],cornice:T.lace,band:.18}
}
export const roomTrim=room=>joinery[room.architecture]||{}

export function roomFinish(room){
  const r=random(hash('finishes',room.salt))
  const name=['post_office','bank'].includes(room.layout)?'office':room.layout
  const tile=['tile','court','veranda','gallery'].includes(room.architecture)
  const cold=['clinic','workshop','repair','office','market','classroom','salon'].includes(name)
  const home=room.type==='home'&&!room.hall&&!room.store
  const kinds=floorBook[name]||(home?['timber','carpet','parquet']:['glazed','stone','timber'])
  const regional=tile?'glazed':room.architecture==='timber'?'timber':room.architecture==='glass'?'stone':null
  const upgraded=home&&room.tier>0,basic=home&&room.tier<0
  const finish=home&&regional&&r()<.39?regional:upgraded?r.pick(['parquet','stone','glazed']):basic?r.pick(['timber','carpet']):r.pick(kinds)
  // A narrow split landing shares the floor of its sleeping area.
  const [tex,...palette]=floors[home&&room.shelter&&name==='galley'&&!tile?'timber':finish]
  const color=scale(r.pick(palette),upgraded?1.064:basic?.797:1)
  const shade=cold?'panel':room.hall?'lantern':basic?'pendant':upgraded?r.pick(['drum','lantern','globe']):r.pick(['pendant','drum','lantern','globe'])
  const wall=cold||basic?T.limewash:upgraded&&r()<.67?T.wainscot:tile?r.pick([T.limewash,T.paperwall,T.wainscot]):r.pick([T.wainscot,T.paperwall,T.limewash])
  return {tex,color,shade,wall,cold}
}

export function layFloor(m,room,holes=room.holes){
  const {tex,color,fields}=room.finish
  const main=m.n
  if(!fields){
    m.poly(room.p,room.y,color,tex,holes,1,room.u)
    if(tex===T.ceramic&&m.n>main)m.observe?.(main,'tileFloor')
    return
  }
  const rings=fields.map(f=>rect(f.p,f.u,f.w,f.d))
  m.poly(room.p,room.y,color,tex,[...(holes||[]),...rings],1,room.u)
  if(tex===T.ceramic&&m.n>main)m.observe?.(main,'tileFloor')
  for(const [i,{tex,color,u}] of fields.entries()){
    const start=m.n
    m.poly(rings[i],room.y,color,tex,[],1,u,room.p[0])
    if(tex===T.ceramic&&m.n>start)m.observe?.(start,'tileFloor')
  }
}

// A shadow across a threshold can span two finishes. Split its five
// convex faces at the same edges as the slab, carrying the fade through
// the cuts. Only the fragments outside one inlay can meet the next.
function splitShadow(m,room,outer,inner,fields){
  const n=[0,1,0],anchor=room.p[0]
  function patch(poly,field){
    const {tex,color}=field||room.finish,u=field?.u||room.u,v=normal(u)
    const start=m.n
    for(const {p,light} of poly){
      const delta=sub(p,anchor)
      m.vertex(at(p,room.y+.004),n,dot(delta,u),dot(delta,v),tex,scale(color,light))
    }
    for(let j=2;j<poly.length;j++)m.indices.push(start,start+j-1,start+j)
  }
  function cut(poly,i=0){
    if(!fields[i])return patch(poly)
    const {p,u,w,d}=fields[i],v=normal(u)
    for(const [axis,half] of [[u,w/2],[v,d/2]])for(const sign of [-1,1]){
      const gap=q=>sign*dot(sub(q.p,p),axis)-half
      const inside=[],outside=[]
      let a=poly.at(-1),x=gap(a)
      for(const b of poly){
        const y=gap(b)
        if(x*y<0){
          const t=x/(x-y)
          const edge={p:lerp(a.p,b.p,t),light:a.light+(b.light-a.light)*t}
          inside.push(edge);outside.push(edge)
        }
        if(y<=0)inside.push(b)
        if(y>=0)outside.push(b)
        a=b;x=y
      }
      if(outside.length>=3)cut(outside,i+1)
      if(inside.length<3)return
      poly=inside
    }
    patch(poly,fields[i])
  }
  const outerRing=outer.map(p=>({p,light:1})),core=inner.map(p=>({p,light:.53}))
  for(let j=0;j<4;j++){
    const k=(j+1)%4
    cut([outerRing[j],outerRing[k],core[k],core[j]])
  }
  cut(core)
}

// Sample the floor under a fitting in exactly the same metre coordinates as
// the full polygon. Shade the inner vertices to fade gently into the floor.
export function floorShadow(m,room,f){
  const outer=rect(f.p,f.u,f.w+.307,f.d+.307),inner=rect(f.p,f.u,f.w-.029,f.d-.029)
  let area
  if(room.finish.fields){
    const footprint={p:f.p,u:f.u,w:f.w+.307,d:f.d+.307}
    const fields=room.finish.fields.filter(q=>overlap(q,footprint))
    if(fields.length){
      area=fields[0]
      const ring=rect(area.p,area.u,area.w,area.d)
      if(!outer.every(p=>contains(p,ring))){
        // Only bake a contact patch across a seam in a detailed room.
        // On distant or crowded floors the extra fan at every dividing
        // wall can exhaust the geometry budget for the whole floor.
        if(!m.coarse&&!m.lightDetail)splitShadow(m,room,outer,inner,fields)
        return
      }
    }
  }
  const {tex,color}=area||room.finish,dark=scale(color,.53),a=m.n
  const u=area?.u||room.u
  const n=[0,1,0],v=normal(u)
  for(const ring of [outer,inner]){
    for(const q of ring){
      const delta=sub(q,room.p[0])
      m.vertex(at(q,room.y+.004),n,dot(delta,u),dot(delta,v),tex,ring===outer?color:dark)
    }
  }
  for(let j=0;j<4;j++){
    const i=a+j,k=a+(j+1)%4
    m.indices.push(i,k,k+4,i,k+4,i+4)
  }
  m.indices.push(a+4,a+5,a+6,a+4,a+6,a+7)
}

export function floorTextiles(m,room,style){
  if(room.hall)return
  const y=room.y
  // Claim one footprint per textile. A rug at the foot of a bed can
  // otherwise run through a thin return into a bathroom or a second unit.
  const occupied=room.fittings.filter(f=>f.type==='partition')
  for(const z of room.zones||[])if(z.role==='bathroom'&&z.w)occupied.push(z)
  if(room.runner)occupied.push({...room.runner,w:1.653,d:room.runner.length})
  function safe(p,u,w,d){
    const mat={p,u,w,d}
    if(reserved(room.stairs,p,u,w,d)||inBay(room.garage,p,u,w,d)||!insideFloor(room,p,u,w,d)||
      occupied.some(f=>overlap(mat,f,.012)))return false
    occupied.push(mat)
    return true
  }
  if(room.workplace)for(const f of room.fittings){
    if(f.lounge&&safe(f.p,f.u,2.434,2.906)){
      m.flat(f.p,f.u,y+.016,2.434,2.906,style.trim,T.cloth)
      m.flat(f.p,f.u,y+.018,2.36,2.822,style.spot,T.rug)
    }else if(f.clinical&&f.type==='bed'){
      m.flat(f.p,f.u,y+.016,f.w-.03,f.d-.061,style.tile,T.ceramic,1.78,.74)
    }else if(f.type==='bench'&&f.tools){
      const q=basis(f.p,f.u),p=q(0,f.d/2+.471)
      if(!safe(p,f.u,f.w,.919))continue
      m.flat(p,f.u,y+.015,f.w,.85,0x514c42,T.knit,3,1)
      for(const a of [-1,1])m.flat(q(a*(f.w/2-.043),f.d/2+.471),f.u,y+.018,.049,.84,0xefaf44,T.mark)
    }
  }
  if(!room.level){
    const wall=room.walls.find(w=>w.holes.some(c=>c.door))
    if(wall){
      const q=basis(room.door,wall.u)
      const dir=dot(normal(wall.u),wall.inward)
      const p=q(0,dir*.684),w=room.store?1.66:1.06
      const runner=room.shelter&&room.layout==='galley'&&q(0,dir*2.18)
      if(runner&&safe(runner,wall.u,1.28,3.74)){
        m.flat(runner,wall.u,y+.011,1.28,3.74,style.trim,T.cloth)
        m.flat(runner,wall.u,y+.013,1.24,3.70,0xb9956c,T.knit,2,6)
        // Each woven medallion has its own bounded edge pattern.
        for(const z of [.97,2.18,3.39])
          m.flat(q(0,dir*z),wall.u,y+.015,1.17,1.21,scale(style.ink,.9),T.rug)
        for(const z of [.439,.486,3.874,3.921])
          m.flat(q(0,dir*z),wall.u,y+.016,1.16,.018,0xc09e74,T.knit)
      }else if(safe(p,wall.u,w,.694)){
        const mat=m.n
        m.flat(p,wall.u,y+.019,w,.694,0x393232,T.cloth)
        m.flat(p,wall.u,y+.021,w-.066,.628,room.store?style.ink:0x926345,T.knit,2.5,.94)
        for(const z of [.443,.92])m.flat(q(0,dir*z),wall.u,y+.023,w-.173,.035,style.trim,T.cloth)
        m.observe?.(mat,'doormat')
      }
    }
  }
  if(room.store||room.workplace)return
  const witness=m.n
  const pair=room.zones?.find(z=>z.role==='conversation')
  if(pair&&safe(pair.p,pair.u,pair.w,pair.d-.24)){
    const {p,u,w,d}=pair,q=basis(p,u),c=style.activity==='music'?0xa94530:style.ink
    m.flat(p,u,y+.011,w,d-.38,0xd0ad79,T.knit,2,3)
    m.flat(p,u,y+.014,w-.117,d-.497,c,T.rug,1,1)
    for(const hand of [-1,1]){
      m.flat(q(hand*(w/2-.126),0),u,y+.016,.039,d-.57,0xe7c08c,T.cloth)
      for(let j=0;j<23;j++)m.flat(q((j-11)*(w-.2)/22,hand*(d/2-.164)),u,
        y+.012,.047,.075,0xdfcaad,T.knit)
    }
    m.observe?.(witness,'rug')
  }

  const seats=new Set()
  if(pair)seats.add(undefined)
  for(const f of room.fittings){
    if(!['couch','sofa','armchair'].includes(f.type)||seats.has(f.wing))continue
    const q=basis(f.p,f.u)
    for(const [w,d] of [[3.14,2.14],[2.12,1.47],[1.61,.97]]){
      const p=q(0,.22+d*.5)
      if(!safe(p,f.u,w+.05,d+.05))continue
      const start=m.n
      m.flat(p,f.u,y+.012,w+.05,d+.05,style.trim,T.cloth)
      m.flat(p,f.u,y+.014,w,d,style.ink,T.rug)
      m.observe?.(start,'rug')
      seats.add(f.wing)
      break
    }
  }
  for(const f of room.fittings){
    const kitchen=f.zone==='kitchen'
    if(!kitchen&&f.zone!=='bedroom'&&f.zone!=='study')continue
    const q=basis(f.p,f.u)
    for(const [w,d] of kitchen?[[Math.min(f.w-.14,2.04),.596],[1.02,.49]]:[[f.w+.23,1.23],[f.w-.05,.76]]){
      const p=q(0,f.d*.5+.119+d/2)
      if(w<.56||!safe(p,f.u,w,d))continue
      const start=m.n
      m.flat(p,f.u,y+.016,w,d,style.trim,T.cloth)
      m.flat(p,f.u,y+.018,w-.074,d-.074,style.spot,kitchen?T.knit:T.rug)
      if(!kitchen)m.observe?.(start,'rug')
      break
    }
  }
  if(!seats.size&&safe(room.center,room.u,2.24,2.87)){
    const start=m.n
    m.flat(room.center,room.u,y+.012,2.24,2.87,style.spot,T.rug)
    m.observe?.(start,'rug')
  }
}

export function ceilingLamp(m,room,style){
  const {center:p,y,u,finish:{shade}}=room,q=basis(p,u)
  const top=y+(room.stairs?.ceiling||2.92)
  const iron=0x3a3d40,cream=0xf8d99f
  if(shade==='panel'){
    m.box(p,top-.144,1.22,.142,.588,0x757d7e,T.metal,u,true)
    for(const side of [-1,1])m.box(q(0,side*.128),top-.161,1.136,.039,.215,0xe5f5ff,T.light,u,true)
    return
  }
  m.pole(p,top-.057,.057,.089,iron,T.metal,8)
  m.pole(p,y+2.573,top-y-2.593,.014,iron,T.metal,6)
  const shadeInk=room.store?style.ink:style.trim
  if(shade==='globe'){
    m.pole(p,y+2.63,.092,.061,0xab804a,T.brass)
    m.pole(p,y+2.491,.149,.186,cream,T.light,12,.099)
    m.pole(p,y+2.382,.111,.105,cream,T.light,12,.186)
    m.pole(p,y+2.359,.028,.031,cream,T.light,12,.105)
  }else if(shade==='lantern'){
    m.box(p,y+2.343,.294,.298,.294,cream,T.light,u,true)
    for(const h of [2.315,2.641])m.box(p,y+h,.358,.034,.358,iron,T.metal,u,true)
    for(const a of [-1,1])for(const b of [-1,1])m.box(q(a*.148,b*.148),y+2.34,.023,.31,.023,iron,T.metal,u)
  }else if(shade==='drum'){
    m.pole(p,y+2.427,.233,.357,style.spot,T.knit,16,.334)
    m.pole(p,y+2.419,.014,.337,cream,T.light,16)
    for(const h of [2.42,2.653])m.pole(p,y+h,.016,h>2.5?.339:.358,shadeInk,T.metal,16)
  }else{
    m.pole(p,y+2.417,.172,.242,shadeInk,T.metal,14,.082)
    m.pole(p,y+2.412,.015,.223,cream,T.light,14)
  }
}
