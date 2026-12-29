import {hash,tile} from '../../../geo.js'
import {Land} from '../../../tiles.js'
import {Space} from '../../../space.js'
import {motelPath,motelPlan} from '../../../motel-guest.js'
import {guestMotel} from '../../activities/episodes/quiet-hours.js'
import {World} from '../../../../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {admitSeed} from '../../../../Elsewhere/src/world-depth/admit.js'
import {viewWorldKey} from '../../../../Elsewhere/app/view-link.js'
import {gameFormat} from '../../../saves.js'

const fail=(next,reason,field)=>({ok:false,next,reason,receipt:{field},events:[]})
function checkShopWorld(world,state,pair){
  if(!(world instanceof World))return fail(state,'missing_provider','world')
  try{admitSeed(world.seed)}catch{return fail(state,'invalid_seed','world.seed')}
  if(world.generatorId!==GENERATOR_ID||world.lakeStage!=='current'||world.s!==hash(world.seed)||
    pair?.generator!==GENERATOR_ID||pair.pin!==GENERATOR_ID||pair.atlas!==GENERATOR_ID||pair.game!==gameFormat)
    return fail(state,'version_conflict','world')
  if(viewWorldKey(world.seed)!==state?.planKey)return fail(state,'version_conflict','state.planKey')
  if('worldPlan' in world&&world.worldPlan?.key!==state.planKey)return fail(state,'version_conflict','world.worldPlan')
  if('worldPlan' in world||'roleSource' in world)return fail(state,'missing_provider','world')
}

// Only the loaded pump island, occupied guest room and dry walking
// loop can witness a tuned car and its approach on the same parcel.
export function surveyMotelGuest(world,state,pair){
  const invalid=checkShopWorld(world,state,pair)
  if(invalid)return invalid
  const fail=reason=>({ok:false,next:state,events:[],reason,receipt:{field:'EV004'}})
  const stop=guestMotel(world)
  if(!stop)return fail('missing_required_role')
  const land=new Land(world),space=new Space()
  const [x,z]=stop.p
  let r,door,room
  for(let i=tile(x-24);i<=tile(x+24);i++)for(let j=tile(z-24);j<=tile(z+24);j++){
    const d=land.generate(i,j,0,'explore','full',0)
    if(d.seed!==world.s||d.key!==i+':'+j)return fail('binding_conflict')
    space.add(d)
    if(d.motelGuest)r=d.motelGuest
    const id=stop.id+'/room/01'
    door??=d.doors.find(o=>o.id===id)
    room??=d.rooms.find(o=>o.id===id&&o.layout==='motel')
  }
  if(!door||!room||!r||r.room!==room.id||r.station!==stop.id+'/carpark'||r.seed!==world.seed)return fail('missing_required_role')
  const points=motelPath(space,r)
  if(!points)return fail('missing_required_role')
  const plan=motelPlan(state.planKey,r,points)
  if(!plan)return fail('binding_conflict')
  return {ok:true,next:state,events:[],reason:null,receipt:{plan,site:{...r,door:door.p.slice(),keys:[...space.sectors.keys()]}}}
}
