import {random,hash} from '../geo.js'
import {extraDraw} from '../skills.js'

// The reverse index and catalogue searches use every possible bundle.
export const tableItems=t=>[...Object.keys(t.stock),...t.extra.choices.flatMap(c=>Object.keys(c.items))]

// A table has a named assortment, a closed interval for its number of
// draws, and optionally one independently stocked bundle. All weights are
// positive integers. The release catalogue validates the data at authoring
// time, including every ID, quantity and assignment to a physical fitting.
function weighted(rows){
  let sum=0
  const limits=rows.map(([value,weight])=>({value,limit:sum+=weight}))
  return r=>{
    const ticket=Math.floor(r()*sum)
    for(const row of limits)if(ticket<row.limit)return row.value
    throw Error('Empty drop table')
  }
}

const compiled=new WeakMap()
function selectors(table){
  let entry=compiled.get(table)
  if(!entry){
    entry={primary:weighted(Object.entries(table.stock)),
      bundle:table.extra&&weighted(table.extra.choices.map(({items,weight})=>[items,weight]))}
    compiled.set(table,entry)
  }
  return entry
}

export const boost=(kind,skill)=>kind==='woodland'?0:extraDraw(Math.min(10,Math.max(0,skill)))
export function drawTable(table,id,seed,skill,put){
  const {primary,bundle}=selectors(table)
  // A new parcel cannot move a basic draw. An experienced survivor keeps
  // every original find and can make one extra ordinary draw.
  const r=random(hash(id+'/assortment',seed))
  const n=r.int(...table.draws)+(skill>0&&random(hash(id+'/forage',seed))()<boost(table.kind,skill)?1:0)
  for(let i=0;i<n;i++)put(primary(r),1)
  if(bundle){
    const delivery=random(hash(id+'/bundle',seed))
    if(delivery()<table.extra.chance)
      for(const [item,count] of Object.entries(bundle(delivery)))put(item,count)
  }
}

// Exact marginal odds for this table. A bundle can contain an item also
// present on the shelf and can contain several units. Count it once for
// "at least one" and include its full quantity in the expectation.
export function tableRates({kind,stock,extra,draws:[lo,hi]},skill=0){
  const total=Object.values(stock).reduce((a,b)=>a+b,0)
  const bonus=extra?.choices??[],weight=bonus.reduce((sum,b)=>sum+b.weight,0)
  const ids=new Set([...Object.keys(stock),...bonus.flatMap(b=>Object.keys(b.items))])
  const rates={}
  for(const id of ids){
    const p=(stock[id]??0)/total
    let absent=0,parcel=0,parcelCount=0
    for(let i=lo;i<=hi;i++)absent+=(1-p)**i/(hi-lo+1)
    for(const b of bonus)if(b.items[id]){
      const chance=extra.chance*b.weight/weight
      parcel+=chance
      parcelCount+=chance*b.items[id]
    }
    rates[id]={perDraw:p,chance:1-absent*(1-p*boost(kind,skill))*(1-parcel),
      units:p*((hi+lo)/2+boost(kind,skill))+parcelCount}
  }
  return rates
}
