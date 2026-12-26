import {militarySpec} from './range.js'
import {coachPlan} from './coach/plan.js'
import {sentinelRing} from './coach/clearance.js'

// Local metres from the vehicle origin. +X is forward, +Y is up and
// +Z is right. The left pod mirrors the right pod across the centreline.
const kestrel={pivot:[3.92,.69,0],barrel:1.04,pod:[3.19,1.52,2.16]}
const carriers=new WeakMap()
export function mountLayout(v){
  if(v?.type==='kestrel')return kestrel
  if(v?.military!=='carrier'||!militarySpec(v))return
  const plan=coachPlan(v)
  let kit=carriers.get(plan)
  if(!kit){
    kit={pivot:[sentinelRing.forward,plan.roof+sentinelRing.height,0],barrel:1.87,pod:null}
    carriers.set(plan,kit)
  }
  return kit
}
