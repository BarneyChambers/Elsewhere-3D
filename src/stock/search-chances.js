import {presets} from '../wardrobe/catalogue.js'
import {recoverable} from '../wardrobe/ratings.js'
import {boost,tableItems} from './drop-table.js'
import {shelfProfiles} from './shelf-profiles.js'
import {specialties} from './specialties.js'
import {vehicleStock} from './transport.js'
import {harvests} from './gathering.js'
import {ranges,workplaceChance,spareChance} from './workwear.js'

// Entry k holds the probability of exactly k items. An extra parcel is a
// single event giving its whole quantity, never several independent rolls.
export function combineChances(a,b){
  const out=Array(a.length+b.length-1).fill(0)
  for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)out[i+j]+=a[i]*b[j]
  return out
}

export function quantities(table,id,skill=0){
  const {draws:[lo,hi],stock,kind,extra}=table
  const p=(Object.hasOwn(stock,id)?stock[id]:0)/Object.values(stock).reduce((a,b)=>a+b,0)
  const base=Array(hi+1).fill(0)
  let row=[1]
  for(let n=0;n<=hi;n++){
    if(n>=lo)for(let k=0;k<=n;k++)base[k]+=row[k]/(hi-lo+1)
    if(n<hi)row=combineChances(row,[1-p,p])
  }
  const bonus=p*boost(kind,skill)
  const ordinary=combineChances(base,[1-bonus,bonus])
  if(table.chance!==undefined){
    // The extra coin pick contains 2–6. When that pick missed, a till
    // supplies 1–4 coins even if the original handful already had some.
    const picked=p*table.chance
    if(id!=='coins')return combineChances(ordinary,[1-picked,picked])
    const coins=[table.till?0:1-picked,0,0,0,0,0,0]
    for(let i=2;i<=6;i++)coins[i]+=picked/5
    if(table.till)for(let i=1;i<=4;i++)coins[i]+=(1-picked)/4
    return combineChances(ordinary,coins)
  }
  if(!extra)return ordinary
  const weight=extra.choices.reduce((sum,c)=>sum+c.weight,0)
  const parcel=[1]
  for(const c of extra.choices){
    if(!Object.hasOwn(c.items,id))continue
    const n=c.items[id],chance=extra.chance*c.weight/weight
    while(parcel.length<=n)parcel.push(0)
    parcel[0]-=chance
    parcel[n]+=chance
  }
  return combineChances(ordinary,parcel)
}

// The roll first picks a whole set, then keeps a uniform subset under
// its limit. Two occurrences of a preset in a line give it twice the weight.
// A spare is added only when it isn't in the selected set already.
export function uniformChances(line){
  const result=Object.create(null)
  for(const n of line.presets){
    const ids=new Set()
    for(const cut of presets[n-1].items){
      const piece=recoverable.get(cut)
      if(piece&&(!line.slots.length||line.slots.includes(piece.slot)))ids.add(piece.id)
    }
    let kept=1
    if(line.limit&&ids.size){
      kept=0
      for(let k=1;k<=line.limit;k++)kept+=Math.min(k,ids.size)/(ids.size*line.limit)
    }
    for(const id of ids)result[id]=(result[id]||0)+kept/line.presets.length
  }
  const extras=new Map()
  for(const cut of line.spares??[]){
    const id=recoverable.get(cut).id
    extras.set(id,(extras.get(id)||0)+spareChance/line.spares.length)
  }
  for(const [id,part] of extras)result[id]=1-(1-(result[id]||0))*(1-part)
  return result
}

const catalogue=new Map()
function register(id,row){
  if(!catalogue.has(id))catalogue.set(id,[])
  catalogue.get(id).push(row)
}
for(const [type,rows] of [['Specialist',specialties],['Harvest',harvests],['Vehicle',vehicleStock]]){
  for(const [key,table] of Object.entries(rows)){
    const row={type,key,table,name:table.name}
    for(const id of new Set(tableItems(table)))register(id,row)
  }
}
for(const entry of shelfProfiles)for(const id of Object.keys(entry.profile.stock))register(id,entry)
for(const [key,line] of Object.entries(ranges)){
  const availability=workplaceChance(key)
  for(const [id,p] of Object.entries(uniformChances(line))){
    register(id,{type:'Clothing',key,name:line.name,availability,p})
  }
}

export function atLeast(row,need){
  if(need>=row.length)return 0
  let sum=0
  for(let k=need;k<row.length;k++)sum+=row[k]
  return Math.min(1,Math.max(0,sum))
}

// Compare fresh, independent sources of the same kind, without asking
// for a world seed, a container's contents or the player's save.
export function compareChances(id,skill=0,need=1){
  if(!Number.isSafeInteger(need)||need<1||need>99)return []
  return (catalogue.get(id)??[]).map(entry=>{
    const {table,profile,availability,p}=entry
    const odds=table||profile?quantities(table??profile,id,skill):[1-p*availability,p*availability]
    const three=combineChances(combineChances(odds,odds),odds)
    return {...entry,one:atLeast(odds,need),three:atLeast(three,need),
      mean:odds.reduce((sum,x,i)=>sum+i*x,0)}
  }).sort((a,b)=>b.three-a.three||b.one-a.one||b.mean-a.mean||a.name.localeCompare(b.name))
}
