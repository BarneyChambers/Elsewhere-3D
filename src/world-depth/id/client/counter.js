import {World} from '../../../../Elsewhere/src/world.js'
import {viewWorldKey} from '../../../../Elsewhere/app/view-link.js'
import {bindResolveRole} from './bind.js'

// Export the generator's original counter at placement time, before any
// worker transfer, user selection or market ticket. One physical counter
// has one local counter slot. No plan is installed on the shared World.
export function counterPlacement(world,fixture){
  if(!(world instanceof World)||!fixture.counter)return null
  const {id,p,y,room,fitting}=fixture,{seed,generatorId}=world
  const shelf=fitting==='shelf'&&(fixture.court||room&&id===room+'/shelf')
  const prefix=room+'/interior/mallKiosk/'
  const kiosk=fitting==='rack'&&room&&id.startsWith(prefix)&&/^[1-9]\d*$/.test(id.slice(prefix.length))
  if(!shelf&&!kiosk)return null
  const key=viewWorldKey(seed,generatorId)
  if('worldPlan' in world||'roleSource' in world){
    // An installed manifest has precedence, including its refusals.
    try{
      const {receipt}=bindResolveRole(world,fixture)
      if(receipt?.planKey!==key||receipt.role!=='counter'||receipt.entity!==id)return null
      return {seed,generatorId,receipt}
    }catch{return null}
  }
  const at=[p[0],y,p[1]]
  if(!at.every(Number.isFinite))return null
  const entry={id,role:'counter',siteId:room||id,level:0,slot:0,at}
  return {seed,generatorId,plan:{key,seed,version:1,bindings:[entry]}}
}
