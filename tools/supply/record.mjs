import {dist} from '../../src/geo.js'
import {items} from '../../src/items.js'
import {nearbyRoad} from '../../src/road-recovery.js'

// Count safe, ready-to-eat points. A carrot, a sack of flour and
// untreated water should not be interchangeable in an emergency.
function stock(){
  return {units:0,food:0,water:0,care:0,supplies:0,salvage:0,fuel:0}
}
function credit(group,id,n){
  const item=items[id]
  group.units+=n
  if(item.group==='Care')group.care+=n
  if(item.group==='Salvage')group.salvage+=n
  if(id==='fuel'||id==='roadTin')group.fuel+=n
  else if(item.group==='Supplies')group.supplies+=n
  if(item.group==='Provisions'&&!item.risk&&!item.ingredient){
    group.food+=Math.max(0,item.food||0)*n
    group.water+=Math.max(0,item.water||0)*n
  }
}

export function stockOf(bag){
  const result=stock()
  for(const [id,n] of Object.entries(bag))credit(result,id,n)
  return result
}

export const vitals=['health','food','water','warmth','energy']
const read=g=>Object.fromEntries(vitals.map(k=>[k,Math.round(g[k])]))
const delta=(a,b,k)=>(b[k]||0)-(a[k]||0)

export function recorder(origin,detail){
  const seen=new Set(),outdoor=stock(),taken=stock(),spent=stock(),counts={}
  const donors=new Set(),log=[]
  let low,spoiled=0
  const tally=(key,n=1)=>{counts[key]=(counts[key]||0)+n}
  // A census is an opportunity estimate. Record distinct external sites
  // once, within a 60 m straight-line radius of a daily stop. This never
  // counts the survivor's own drops, the contents of houses or a second
  // visit to the same container after regrowth.
  function sample(g){
    const car=nearbyRoad(g,'donor')
    if(car)donors.add(car.id)
    for(const f of g.space.nearby(g.p,'containers',60)){
      if(f.room||f.type==='stash'||f.id.startsWith('drop/')||seen.has(f.id))continue
      seen.add(f.id)
      for(const [id,n] of Object.entries(g.peekLoot(f)))credit(outdoor,id,n)
    }
  }
  function check(g){
    for(const k of vitals)low[k]=Math.min(low[k],g[k])
    const n=g.bag.spoiled||0
    if(n>spoiled)tally('spoiled',n-spoiled)
    spoiled=n
  }
  function begin(g){
    low=Object.fromEntries(vitals.map(k=>[k,g[k]]))
    log.length=0
    sample(g)
    check(g)
    return (type,id,fn)=>{
      check(g)
      const before={...g.bag},from=g.clock,food=g.food,water=g.water
      const result=fn()
      check(g)
      const changes={}
      for(const key of new Set([...Object.keys(before),...Object.keys(g.bag)])){
        const n=delta(before,g.bag,key)
        if(!n)continue
        if(detail)changes[key]=n
        if(n>0&&key!=='spoiled'&&(type==='find'||type==='gather'||type==='post'&&id==='gather'))credit(taken,key,n)
        if(n<0&&['make','use','pitch','post','load','heat'].includes(type)&&
          !(items[key].perish&&delta(before,g.bag,'spoiled')>0))credit(spent,key,-n)
        if(type==='drop'&&n<0)tally('dropped',-n)
        if(type==='tend'&&id==='plot'&&n>0&&key!=='seed'&&key!=='spoiled')tally('harvested',n)
        if(type==='take'&&key===id&&n>0)tally('dried',n)
        if(type==='tend'&&id==='collector'&&n>0&&key==='water')tally('rain',n)
        if(type==='use'&&id==='line'&&key==='freshfish'&&n>0)tally('caught',n)
        if(type==='make'&&id==='water'&&key==='dirty'&&n<0)tally('boiled',-n)
      }
      if(g.food>food)tally('foodRestored',g.food-food)
      if(g.water>water)tally('waterRestored',g.water-water)
      if(detail&&result&&type!=='awake')log.push({type,id,minutes:Math.round(g.clock-from),changes})
      return result
    }
  }
  function finish(g,day,success){
    check(g)
    sample(g)
    const totals=Object.fromEntries(Object.entries(counts).map(([k,n])=>[k,Math.round(n)]))
    return {day,alive:!g.dead,success:!!success,minute:Math.round(g.clock),at:g.p.map(Math.round),
      distance:Math.round(g.stats.distance),displacement:Math.round(dist(g.p,origin)),vitals:read(g),low:read(low),
      supplies:stockOf(g.bag),sites:seen.size,outdoor:{...outdoor},taken:{...taken},spent:{...spent},
      handovers:g.postRun?.count||0,stamps:g.postRun?.stamps||0,donors:donors.size,totals,
      camp:g.structures.map(b=>b.type),...(detail?{actions:log.slice(),pack:{...g.bag}}:{}),
      ...(g.dead?{cause:g.deathCause}:{})}
  }
  return {tally,begin,finish}
}
