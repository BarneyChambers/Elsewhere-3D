import {dist,readableDistance} from '../geo.js'
import {phrase} from '../message-format.js'
import {publicAddress,confirmedStock} from './stock.js'

// Fuel and repairs are independent. A dry forecourt can still supply a
// working jack. The worker already knows the exact civilian bay positions.
export const repairsLeft=(g,site)=>g.garages?.[site.id]?.repairs??site.limit
const repairCount=n=>n===1?phrase('pit.last','1 repair left'):phrase('pit.count','{n} repairs left',{n})

export function siteLabel(g,site){
  if(!publicAddress(site.id)||!Number.isInteger(site.limit)||!confirmedStock(g,site.id))return site.name
  const n=repairsLeft(g,site)
  return site.name+' · '+(n>0?repairCount(n):phrase('pit.sold','Parts gone'))
}

export function partsDirections(g,site){
  const stock=confirmedStock(g,site.id)?repairCount(repairsLeft(g,site)):phrase('pit.verify','Check stock at the pump')
  const instruction=phrase('pit.face','Face either pump for portable parts')
  return [site.name,readableDistance(dist(g.p,site.p)),stock,instruction].join(' · ')
}

export async function locateRepairs(g,world,current){
  const p=g.p.slice()
  const exhausted=Object.entries(g.garages||{}).filter(([id,row])=>publicAddress(id)&&row?.repairs===0)
  const excluded=exhausted.slice(-128).map(([id])=>id)
  // A distant, old entry may have fallen off the bounded worker request.
  // Also retry if another player used the last case while we were looking.
  for(let i=0;i<4;i++){
    const site=await world.ask('garage',{p,...excluded.length&&{excluded:excluded.slice()}})
    if(!current()||!site||!publicAddress(site.id))return
    if(repairsLeft(g,site)>0)return site
    if(excluded.includes(site.id))return
    if(excluded.length>=128)excluded.shift()
    excluded.push(site.id)
  }
}
