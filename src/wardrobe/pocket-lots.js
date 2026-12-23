import {storedCount} from '../packing.js'
import {items} from '../items.js'
import {dyeLots,dyeKey} from './fabric-stack.js'

// Only the copies in pocket cells may be sold or unpicked. The first dye describes
// the worn copy. The exchange must never change it to reach a spare.
export function pocketLots(g,k){
  let count=storedCount(k,g.bag,g.equip,g.testKit,g.loan,g.loanCount)
  if(!count)return []
  const f=g.fabrics?.[k]
  if(!f)return [{count}]
  const rows=[]
  let worn=g.equip[items[k].slot]===k
  for(const dye of dyeLots(f,g.bag[k])){
    const n=Math.min(count,dye.n-Number(worn))
    if(n>0)rows.push({dye,key:dyeKey(dye),count:n})
    count-=n
    worn=false
    if(!count)break
  }
  return rows
}
