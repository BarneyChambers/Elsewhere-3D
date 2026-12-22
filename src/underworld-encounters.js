import {add,clamp,dir,dist2,hash,random,TAU} from './geo.js'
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
const open=new Set(['platform','hall','transfer','shelter','throat','tunnel'])
const caches={
  civilDefence:['Emergency reserve',0x3e5049],
  response:['Response case',0x395570],
  vaultArms:['Sealed armoury case',0x333f44],
  vaultRescue:['Expedition chest',0x863f37]
}

export {pressure,supplies,open,caches}

function luggage(tile,slot,stock='metro'){
  const {id,p,y,kind}=slot
  const [pool,place,name,colour]=supplies[kind]??supplies.hall
  const u=dir(random(hash(id+'/case',tile.seed))()*TAU),m=tile.base
  const cache=caches[stock]
  m.box(p,y,.57,.2,.36,cache?.[1]??colour,cache?T.metal:T.cloth,u)
  m.box(p,y+.14,.58,.032,.37,0x292d31,T.metal,u)
  for(const side of [-1,1])m.box(add(p,u,side*.19),y+.008,.034,.205,.372,0x38393d,T.clothDark,u)
  if(!cache&&kind==='clinic'){
    for(const [w,d] of [[.19,.05],[.05,.19]])m.box(p,y+.202,w,.01,d,0xfcf5e9,T.enamel,u)
  }else{
    m.box(p,y+.2,.128,.05,.042,0x343638,T.metal,u)
    if(cache)m.box(add(p,u,.12),y+.2,.06,.01,.31,0xe4b854,T.enamel,u)
    if(kind==='vault')m.box(add(p,u,-.12),y+.2,.06,.01,.31,0xe4b854,T.enamel,u)
  }
  tile.loot(id+'/bag',p,y+.14,cache?'crate':pool,cache?.[0]??name,null,{place,metro:true,stock,...kind==='checkpoint'&&{guard:true}})
}

export function populateUnderground(tile){
  for(const {station:s,spots} of tile.metroSites||[]){
    if(!spots.length)continue
    if(spots[0].kind==='pack'){
      for(const [i,{p,y,slot}] of spots.entries()){
        // Keep the old pack leader and IDs. In a track group the first
        // pair watches both shoulders, even across a sector boundary.
        const id=s.id+'/z'+(slot??i),watch=slot==null?i===0:slot<2
        tile.spawns.push({id,p,y,metro:s.id,dormant:!watch&&hash(id,tile.seed)%3!==0})
      }
      continue
    }
    const tunnel=spots[0].kind==='tunnel'
    const site=random(hash(s.id+'/outbreak',tile.seed))
    const traffic=clamp((s.capacity-450)/4000)
    const levels=s.platforms.length-1,history=pressure[s.history]??.72
    const risk=history*(.37+traffic*.78+.16*levels)
    const reserve=!tunnel&&risk>.65&&site()<.058*clamp(risk,.6,1.35)
    // Extra bays and annexes have their own counters. Inserting a room
    // must not renumber the original saved bags or killed occupants.
    const slots=[],ranked=[],annex=[],serial={throat:0,vault:0,guard:0}
    for(const {p,y,kind} of spots){
      const key=Object.hasOwn(serial,kind)?kind+serial[kind]++:'slot'+ranked.length
      const id=s.id+'/'+key,r=random(hash(id,tile.seed))
      if(kind==='vault'||kind==='guard'){
        annex.push({p,y})
        if(kind==='vault')luggage(tile,{p,y,id,kind},serial.vault%2?'vaultArms':'vaultRescue')
        else tile.spawns.push({id:id+'/z0',p,y,metro:s.id,dormant:true})
        continue
      }
      const score=r()+(supplies[kind]&&kind!=='hall'?.5:0)+(kind===s.history?.32:0)
      const slot={id,p,y,kind,r,score}
      slots.push(slot)
      if(kind!=='throat')ranked.push(slot)
    }
    // Keep all former luggage sites on the same rank order. Leave at
    // least one tunnel slot free for a pack when adding track supplies.
    if(tunnel){
      const roll=site()
      if(roll<.12)ranked[0].loot=true
      else if(roll<.48&&ranked[1])ranked[1].loot=true
    }else{
      const cases=Math.ceil(ranked.length*site(.2,.29)+clamp(risk))
      ranked.sort((a,b)=>b.score-a.score)
      for(const slot of ranked.slice(0,cases))slot.loot=true
    }
    let cache=reserve?'civilDefence':site()<(tunnel?.1:.26+.45*clamp(risk))?'response':undefined
    // Raise the minimum station watch without changing luggage rolls or
    // saved identities. Quiet platforms still have a lookout at each post.
    const density=tunnel?(site()<.16?.25:site(1.2,3.3)):.12+history*(2.5+traffic*1.12+.25*levels)
    const ranks=[[],[],[],[]]
    for(const slot of slots){
      if(slot.loot){
        luggage(tile,slot,cache)
        cache=undefined
        continue
      }
      const {id,p,y,kind,r}=slot
      const hot=kind===s.history||kind==='train'&&s.history==='derailment'||
        kind==='shelter'&&['overrun','camp'].includes(s.history)
      const wanted=density*(hot?1.7:kind==='platform'?1.21:1)
      const n=Math.max(kind==='platform'?1:0,Math.min(open.has(kind)?4:1,Math.floor(wanted+r())))
      const start=r()*TAU
      for(let j=0;j<n;j++){
        const q=n===1?p:add(p,dir(start+TAU*j/n),n===4?.71:.635)
        if(annex.some(a=>Math.abs(a.y-y)<1.5&&dist2(a.p,q)<1.21))continue
        ranks[j].push({id:id+'/z'+j,p:q,y,metro:s.id,dormant:r()<(kind==='train'?.92:.69)})
      }
    }
    // Seed the first occupant on every deck before filling out groups.
    // Leave room under the underground limit for adjacent tunnels.
    let remaining=176-serial.guard
    for(const rank of ranks){
      if(remaining<=0)break
      tile.spawns.push(...rank.slice(0,remaining))
      remaining-=rank.length
    }
  }
}
