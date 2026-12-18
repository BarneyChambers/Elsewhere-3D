import {add,clamp,dir,hash,random,TAU} from './geo.js'
import {T} from './mesh.js'

// These are potential occupants. The normal survival horde owns activation,
// injury, death, drops and replication, including its per-player actor cap.
const pressure={
  disused:.15,fire:.32,flood:.39,barricade:.48,checkpoint:.6,clinic:.74,
  shelter:.89,camp:.93,derailment:1,evacuation:1.19,overrun:1.32,horde:1.8
}
const supplies={
  clinic:['medical','medical','Triage satchel',0xb24436],
  shelter:['food','grocery','Relief rations',0xb09a68],
  checkpoint:['crate','civic','Guard locker',0x696f45],
  retail:['food','grocery','Kiosk delivery',0xc59850],
  workshop:['tools','hardware','Repair kit',0xdf8630],
  storage:['parts','electronics','Signals spares',0x347e83],
  staff:['clothes','transit','Crew holdall',0x42596e],
  train:['bag','traveller','Left luggage',0x855565],
  tunnel:['tools','hardware','Track bag',0xd7a33e],
  hall:['bag','transit','Unclaimed luggage',0x916849]
}
const open=new Set(['platform','hall','transfer','shelter'])

function luggage(tile,slot,reserve){
  const {id,p,y,kind}=slot
  const [pool,place,name,colour]=supplies[kind]??supplies.hall
  const u=dir(random(hash(id+'/case',tile.seed))()*TAU),m=tile.base
  const c=reserve?0x3e5049:colour
  m.box(p,y,.57,.2,.36,c,T.cloth,u)
  m.box(p,y+.14,.58,.032,.37,0x292d31,T.metal,u)
  for(const side of [-1,1])m.box(add(p,u,side*.19),y+.008,.034,.205,.372,0x38393d,T.clothDark,u)
  if(kind==='clinic'){
    for(const [w,d] of [[.19,.05],[.05,.19]])m.box(p,y+.202,w,.01,d,0xfcf5e9,T.enamel,u)
  }else{
    m.box(p,y+.2,.128,.05,.042,0x343638,T.metal,u)
    if(reserve)m.box(add(p,u,.12),y+.2,.06,.01,.31,0xe4b854,T.enamel,u)
  }
  const info={place,metro:true}
  if(reserve)info.stock='civilDefence'
  tile.loot(id+'/bag',p,y+.14,reserve?'crate':pool,reserve?'Emergency reserve':name,null,info)
}

export function populateUnderground(tile){
  for(const {station:s,spots} of tile.metroSites||[]){
    if(!spots.length)continue
    const tunnel=spots[0].kind==='tunnel'
    const site=random(hash(s.id+'/outbreak',tile.seed))
    const traffic=clamp((s.capacity-450)/4000)
    const density=(pressure[s.history]??.72)*(.37+traffic*.78+.16*(s.platforms.length-1))
    const reserve=!tunnel&&density>.65&&site()<.035*clamp(density,.6,1.5)
    // Only the sector owning the whole station makes the selection. A room
    // on the other side of a sector seam is still stocked exactly once.
    const slots=spots.map(({p,y,kind},i)=>{
      const id=s.id+'/slot'+i,r=random(hash(id,tile.seed))
      const score=r()+(supplies[kind]&&kind!=='hall'?.5:0)+(kind===s.history?.32:0)
      return {id,p,y,kind,r,score}
    })
    const cases=tunnel?Number(site()<.12):Math.ceil(spots.length*site(.1,.17)+clamp(density))
    const chosen=new Set([...slots].sort((a,b)=>b.score-a.score).slice(0,cases))
    let special=reserve
    for(const slot of slots){
      if(chosen.has(slot)){
        luggage(tile,slot,special)
        special=false
        continue
      }
      const {id,p,y,kind,r}=slot
      const hot=kind===s.history||kind==='train'&&s.history==='derailment'||
        kind==='shelter'&&['overrun','camp'].includes(s.history)
      const wanted=tunnel?.31:density*(hot?1.7:kind==='platform'?1.21:1)
      const n=Math.min(open.has(kind)?3:1,Math.floor(wanted+r()))
      const start=r()*TAU
      for(let j=0;j<n;j++){
        const q=n===1?p:add(p,dir(start+TAU*j/n),.635)
        tile.spawns.push({id:id+'/z'+j,p:q,y,metro:s.id,dormant:r()<(kind==='train'?.92:.56)})
      }
    }
  }
}
