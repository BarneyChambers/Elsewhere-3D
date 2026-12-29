import {readResolveRole} from '../../../Elsewhere/src/world-depth/id/owner/read.js'
import {resolveRole as lookup} from '../../../Elsewhere/src/world-depth/resolve.js'

/**
 * DIRECT owns incident proposals. Only the host publishes next and events
 * together. Active rows reserve the site, cast and vehicles atomically.
 *
 * activateScene(state, input, context)
 * All seven input properties are required, enumerable and non-null.
 * variant     Exact nonempty scenario ID.
 * trigger     Exact logical role ID from the resolved approach binding.
 * cast        Dense nonempty array of distinct, exact actor IDs.
 * window      {startMs,endMs}, absolute CLOCK game milliseconds, half-open.
 * exclusionM  Unsigned 16-bit radius in metres, additional to scene minima.
 * cooldownMs  Unsigned 32-bit local quiet period after an episode ends.
 * cancel      'release' permits immediate return after cancellation or
 *             pre-emption. 'cooldown' also cools those two outcomes.
 *             Decline, completion and expiry always cool the locality.
 *             Closure always releases without consuming an opportunity.
 *
 * Absolute clock counts use CLOCK's JSON u64 encoding. Revisions are safe
 * unsigned integers. All IDs are opaque. Positions are [x,y,z] metres,
 * positive y up. Horizontal distances use the x,z plane. No seed folding.
 *
 * Context is a host-authenticated snapshot, including the admitted CLOCK
 * projection {planKey,tick,gameMs,phase}, the actual previous and current
 * player positions in approach.{from,to}, busy external resource IDs,
 * closed physical site IDs and simultaneous offers. Each offer supplies its
 * input, a projection of the paired ID receipt (schema, planKey, role,
 * canonicalRole, entity, siteId, slot, level, at), vehicles, terrain,
 * allowedTerrain, visible, safe and kind ('lead' or 'background'). The host
 * obtains safe from endpoint clearance. busy excludes DIRECT reservations.
 * For offers, survey contains the host pair, immutable ID plan and measured
 * access {planKey,from,reached}. from is the exact current approach.to.
 * Each reached row identifies a reachable {entity,siteId,level,at} in the
 * host plan. at is the canonical address. Alias roles share an address.
 * Refuse missing or stale access. Settlement with no offers needs no survey,
 * so even a removed route can release a cast. Only a step can start an
 * incident. A skip can settle existing reservations.
 *
 * The host submits the complete competing set for one decision. Compare
 * eligible conflicting offers by exact role, then by a deterministic world
 * and episode sample for variations of that role. A losing proposal never
 * publishes its competitor. Submit the winning payload to commit it.
 *
 * command binds id, actor, payer, world, kind, target (physical site),
 * revision, tick, action and payload. Actions are activate, decline, cancel,
 * preempt, close, complete, expire and unload. Terminal commands carry the
 * original payload. A mission owner may preempt a conflicting scene before
 * another activation. close requires actual destination closure. Expired
 * rows are also settled atomically on the next valid activation.
 * Inspect, invalid calls and exact retries never publish an event.
 *
 * Persist the complete ledger with the checkpoint. Each intent retains the
 * submitted command, its owner and epoch, and the admitted game time.
 * Each activation stores physical reservation details separately from the
 * live table. Validate every original identity and reconstruct both tables
 * before any retry or new command. Never fill missing historical identity
 * from the current caller. Retain incomplete saves for owner recovery.
 */
const fields=['variant','trigger','cast','window','exclusionM','cooldownMs','cancel']
const commandFields=['id','actor','payer','world','kind','target','revision','tick','action','payload']
const intentFields=[...commandFields,'owner','epoch','gameMs']
const actions=['activate','decline','cancel','preempt','close','complete','expire','unload']
const outcomes=['reserved','declined','cancelled','preempted','closed','completed','expired','unloaded']
const max64=(1n<<64n)-1n
const safe=BigInt(Number.MAX_SAFE_INTEGER)
const id=x=>typeof x==='string'&&x.length>0
const natural=x=>Number.isSafeInteger(x)&&x>=0
const u16=x=>natural(x)&&x<=65535
const u32=x=>natural(x)&&x<=4294967295
const u64=x=>natural(x)||(typeof x==='string'&&/^[1-9][0-9]{15,19}$/.test(x)&&BigInt(x)>safe&&BigInt(x)<=max64)
const wire=x=>x<=safe?Number(x):String(x)
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&
  [null,Object.getPrototypeOf({})].includes(Object.getPrototypeOf(x))
const own=(x,k)=>{
  const d=Object.getOwnPropertyDescriptor(x,k)
  return d?.enumerable&&Object.hasOwn(d,'value')
}
const shape=(x,keys)=>record(x)&&Reflect.ownKeys(x).length===keys.length&&keys.every(k=>own(x,k))
const copy=x=>JSON.parse(JSON.stringify(x))
function list(x,check) {
  if(!Array.isArray(x)||Reflect.ownKeys(x).length!==x.length+1)return false
  for(let i=0;i<x.length;i++)if(!own(x,i)||!check(x[i],i))return false
  return true
}
const distinct=xs=>xs.every((v,i)=>xs.indexOf(v)===i)
const ids=xs=>list(xs,id)&&distinct(xs)
const point=p=>list(p,Number.isFinite)&&p.length===3
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const equalList=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i])
function sameInput(a,b) {
  return a.variant===b.variant&&a.trigger===b.trigger&&equalList(a.cast,b.cast)&&
    a.window.startMs===b.window.startMs&&a.window.endMs===b.window.endMs&&
    a.exclusionM===b.exclusionM&&a.cooldownMs===b.cooldownMs&&a.cancel===b.cancel
}
function world(key) {
  if(!id(key))return false
  try {
    const tuple=JSON.parse(key)
    if(!Array.isArray(tuple))return false
    const [generator,seed]=tuple
    return id(generator)&&id(seed)&&seed.length<=80&&seed.trim()===seed&&!/[\r\n]/.test(seed)&&
      key===JSON.stringify([generator,seed,'world',1])
  } catch {
    return false
  }
}
function inputError(input,path='input') {
  if(!record(input))return ['invalid_input',path]
  for(const key of fields)if(!own(input,key))return ['missing_field',path+'.'+key]
  if(!shape(input,fields))return ['unknown_field',path]
  for(const key of ['variant','trigger'])if(!id(input[key]))return ['invalid_id',path+'.'+key]
  const cast=input.cast
  if(!Array.isArray(cast)||!cast.length||Reflect.ownKeys(cast).length!==cast.length+1)
    return ['invalid_cast',path+'.cast']
  for(let i=0;i<cast.length;i++) {
    const field=path+'.cast['+i+']'
    if(!own(cast,i)||!id(cast[i]))return ['invalid_id',field]
    if(cast.indexOf(cast[i])!==i)return ['duplicate_cast',field]
  }
  const w=input.window
  if(!shape(w,['startMs','endMs']))return ['invalid_window',path+'.window']
  if(!u64(w.startMs))return ['invalid_window',path+'.window.startMs']
  if(!u64(w.endMs)||BigInt(w.endMs)<=BigInt(w.startMs))return ['invalid_window',path+'.window.endMs']
  if(!u16(input.exclusionM))return ['invalid_exclusion',path+'.exclusionM']
  if(!u32(input.cooldownMs))return ['invalid_cooldown',path+'.cooldownMs']
  if(!['release','cooldown'].includes(input.cancel))return ['invalid_cancel',path+'.cancel']
  if(BigInt(w.endMs)+BigInt(input.cooldownMs)>max64)return ['overflow',path+'.cooldownMs']
  return null
}
function bindingError(b,key,trigger,path) {
  if(!shape(b,['schema','planKey','role','canonicalRole','entity','siteId','slot','level','at']))
    return ['invalid_binding',path]
  if(b.schema!==1||b.planKey!==key)return ['wrong_world',path+'.planKey']
  if(b.role!==trigger)return ['wrong_role',path+'.role']
  for(const k of ['canonicalRole','entity','siteId'])if(!id(b[k]))return ['invalid_id',path+'.'+k]
  if(!u16(b.slot))return ['invalid_slot',path+'.slot']
  if(!Number.isInteger(b.level)||b.level< -32768||b.level>32767)return ['invalid_level',path+'.level']
  if(!point(b.at))return ['invalid_position',path+'.at']
  return null
}
function offerError(offer,index,key) {
  const path='context.offers['+index+']'
  if(!shape(offer,['input','binding','vehicles','terrain','allowedTerrain','visible','safe','kind']))
    return ['invalid_offer',path]
  const invalid=inputError(offer.input,path+'.input')||bindingError(offer.binding,key,offer.input.trigger,path+'.binding')
  if(invalid)return invalid
  if(!ids(offer.vehicles)||offer.vehicles.some(v=>offer.input.cast.includes(v)))return ['invalid_vehicles',path+'.vehicles']
  if(!id(offer.terrain))return ['invalid_terrain',path+'.terrain']
  if(!ids(offer.allowedTerrain)||!offer.allowedTerrain.length)return ['invalid_terrain',path+'.allowedTerrain']
  for(const k of ['visible','safe'])if(typeof offer[k]!=='boolean')return ['invalid_flag',path+'.'+k]
  if(!['lead','background'].includes(offer.kind))return ['invalid_kind',path+'.kind']
  return null
}
function conflict(a,b) {
  if(a.siteId===b.siteId||a.entity===b.entity)return true
  const resources=[...a.cast,...a.vehicles]
  if([...b.cast,...b.vehicles].some(v=>resources.includes(v)))return true
  const floor=a.kind==='lead'&&b.kind==='lead'?120:60
  return distance(a.at,b.at)<=Math.max(floor,a.exclusionM,b.exclusionM)
}
function local(a,b) {
  return a.siteId===b.siteId||distance(a.at,b.at)<=Math.max(60,a.exclusionM,b.exclusionM)
}
function reservation(offer,commandId) {
  const {input,binding,vehicles,kind}=offer
  const {siteId,entity,at}=binding
  return {commandId,siteId,entity,at,kind,vehicles,...input}
}
const activeFields=['commandId','siteId','entity','at','kind','vehicles',...fields]
const payloadOf=row=>Object.fromEntries(fields.map(key=>[key,row[key]]))
function validActive(row) {
  return shape(row,activeFields)&&id(row.commandId)&&id(row.siteId)&&id(row.entity)&&point(row.at)&&
    ['lead','background'].includes(row.kind)&&ids(row.vehicles)&&!inputError(payloadOf(row))&&
    row.vehicles.every(v=>!row.cast.includes(v))
}
function validRecent(row) {
  return shape(row,['siteId','at','exclusionM','variant','untilMs'])&&id(row.siteId)&&point(row.at)&&
    u16(row.exclusionM)&&id(row.variant)&&u64(row.untilMs)
}
function sameActive(a,b) {
  return a.commandId===b.commandId&&a.siteId===b.siteId&&a.entity===b.entity&&
    equalList(a.at,b.at)&&a.kind===b.kind&&equalList(a.vehicles,b.vehicles)&&sameInput(a,b)
}
function sameRecent(a,b) {
  return a.siteId===b.siteId&&equalList(a.at,b.at)&&a.exclusionM===b.exclusionM&&
    a.variant===b.variant&&a.untilMs===b.untilMs
}
function receiptFor(intent,revision,outcome,sceneId) {
  return {commandId:intent.id,revision,outcome,sceneId,target:intent.target,trigger:intent.payload.trigger,
    variant:intent.payload.variant,tick:intent.tick,gameMs:intent.gameMs}
}
function sameReceipt(expected,actual) {
  return shape(actual,Object.keys(expected))&&Object.keys(expected).every(k=>expected[k]===actual[k])
}
// All ledger rows, including releases, belong to the original host grant.
// Check this before looking for a matching ID or rebuilding live resources.
function validHistory(row,index,state) {
  if(!record(row)||!own(row,'intent')||!own(row,'receipt'))return false
  const a=row.intent
  if(!shape(a,intentFields)||!id(a.id)||!id(a.target)||a.kind!=='activateScene'||
    a.world!==state.planKey||a.actor!==state.actor||a.payer!==state.payer||
    a.owner!==state.owner||a.epoch!==state.epoch||a.revision!==index||
    !u64(a.tick)||!u64(a.gameMs)||!actions.includes(a.action)||inputError(a.payload))return false
  if(index>0) {
    const before=state.history[index-1].intent
    if(BigInt(a.tick)<BigInt(before.tick)||BigInt(a.gameMs)<BigInt(before.gameMs))return false
  }
  if(!record(row.receipt)||!own(row.receipt,'sceneId')||!id(row.receipt.sceneId))return false
  if(a.action==='activate') {
    if(!shape(row,['intent','receipt','reservation'])||row.receipt.sceneId!==a.id)return false
    const r=row.reservation
    if(!shape(r,['entity','at','kind','vehicles'])||!id(r.entity)||!point(r.at)||
      !['lead','background'].includes(r.kind)||!ids(r.vehicles)||r.vehicles.some(v=>a.payload.cast.includes(v)))return false
  } else if(!shape(row,['intent','receipt']))return false
  const expected=receiptFor(a,index+1,outcomes[actions.indexOf(a.action)],row.receipt.sceneId)
  return sameReceipt(expected,row.receipt)
}
function cool(recent,row,at) {
  if(!row.cooldownMs)return
  const untilMs=wire(BigInt(at)+BigInt(row.cooldownMs))
  recent.push({siteId:row.siteId,at:row.at,exclusionM:row.exclusionM,variant:row.variant,untilMs})
}
// Use the same deadline and cancellation rules for proposals and replay.
// A time skip can pass both an expiry and its entire cooldown. The row
// recorded by that settlement is pruned on the next accepted command.
function prepare(active,recent,intent) {
  const now=BigInt(intent.gameMs)
  const live=[],quiet=recent.filter(row=>BigInt(row.untilMs)>now),expired=[]
  for(const row of active) {
    if(intent.action==='activate'&&BigInt(row.window.endMs)<=now) {
      expired.push(row)
      cool(quiet,row,row.window.endMs)
    } else live.push(row)
  }
  return {active:live,recent:quiet,expired}
}
function finish(active,recent,index,intent) {
  const row=active[index]
  const expired=BigInt(intent.gameMs)>=BigInt(row.window.endMs)
  const action=intent.action
  if(action!=='close'&&(expired||['decline','complete','expire'].includes(action)||
    (['cancel','preempt'].includes(action)&&row.cancel==='cooldown'))) {
    cool(recent,row,expired?row.window.endMs:intent.gameMs)
  }
  active.splice(index,1)
}
function replay(history) {
  let active=[],recent=[]
  for(const entry of history) {
    const {intent,receipt}=entry
    const now=BigInt(intent.gameMs)
    const prepared=prepare(active,recent,intent)
    active=prepared.active
    recent=prepared.recent
    if(intent.action==='activate') {
      const row={commandId:intent.id,siteId:intent.target,...entry.reservation,...intent.payload}
      if(now<BigInt(row.window.startMs)||now>=BigInt(row.window.endMs)||
        active.some(other=>conflict(row,other))||
        recent.some(other=>BigInt(other.untilMs)>now&&local(row,other)))return null
      active.push(row)
    } else {
      const index=active.findIndex(row=>row.commandId===receipt.sceneId)
      if(index<0)return null
      const row=active[index]
      if(row.siteId!==intent.target||!sameInput(row,intent.payload))return null
      const expired=now>=BigInt(row.window.endMs)
      if((intent.action==='expire'&&!expired)||(intent.action==='complete'&&expired))return null
      finish(active,recent,index,intent)
    }
  }
  return {active,recent}
}
function stateError(state) {
  if(!shape(state,['schema','planKey','actor','payer','owner','epoch','revision','tick','gameMs','active','recent','history'])||
    state.schema!==1||!world(state.planKey)||![state.actor,state.payer,state.owner].every(id)||!u64(state.epoch)||
    !natural(state.revision)||!u64(state.tick)||!u64(state.gameMs))return ['invalid_state','state']
  if(!list(state.history,(row,i)=>validHistory(row,i,state))||state.history.length!==state.revision||
    !distinct(state.history.map(row=>row.intent.id)))return ['invalid_history','state.history']
  const last=state.history.at(-1)
  if(last&&(last.intent.tick!==state.tick||last.intent.gameMs!==state.gameMs))return ['invalid_history','state.gameMs']
  if(!list(state.active,validActive))return ['invalid_state','state.active']
  if(!list(state.recent,validRecent))return ['invalid_state','state.recent']
  const rebuilt=replay(state.history)
  if(!rebuilt)return ['invalid_history','state.history']
  if(rebuilt.active.length!==state.active.length||
    rebuilt.active.some((row,i)=>!sameActive(row,state.active[i])))return ['invalid_history','state.active']
  if(rebuilt.recent.length!==state.recent.length||
    rebuilt.recent.some((row,i)=>!sameRecent(row,state.recent[i])))return ['invalid_history','state.recent']
  return null
}
// The host supplies its own plan and the endpoints reachable from this
// approach. Re-read the pinned identity and compare the whole projection
// before arbitrating a role.
function surveyError(survey,planKey,origin) {
  if(!record(survey))return ['missing_survey','context.survey']
  if(!shape(survey,['pair','plan','access']))return ['invalid_survey','context.survey']
  const {pair,plan,access}=survey
  const [generator,seed]=JSON.parse(planKey)
  if(!record(pair)||!id(pair.game)||!id(pair.atlas)||pair.pin!==pair.atlas||pair.generator!==generator)
    return ['version_conflict','context.survey.pair']
  if(!record(plan)||plan.key!==planKey||plan.seed!==seed||plan.version!==1)
    return ['wrong_world','context.survey.plan']
  if(!shape(access,['planKey','from','reached'])||access.planKey!==planKey)
    return ['wrong_world','context.survey.access.planKey']
  if(!point(access.from)||!equalList(access.from,origin))return ['stale_approach','context.survey.access.from']
  const valid=row=>shape(row,['entity','siteId','level','at'])&&id(row.entity)&&id(row.siteId)&&
    Number.isInteger(row.level)&&row.level>=-32768&&row.level<=32767&&point(row.at)
  if(!list(access.reached,valid))return ['invalid_endpoint','context.survey.access.reached']
  return null
}
function projectionError(binding,index,survey) {
  const {planKey,schema,role,entity,slot,level}=binding
  const {pair,plan}=survey
  const world={seed:plan.seed,generatorId:pair.generator}
  const answer=readResolveRole({planKey},{planKey,schema,role,entity,slot,level},{world,plan,pair,lookup})
  const path='context.offers['+index+'].binding'
  if(!answer.ok) {
    if(answer.reason==='missing_required_role')return [answer.reason,path+'.role']
    if(answer.receipt.field.startsWith('input.'))return [answer.reason,path+answer.receipt.field.slice(5)]
    return [answer.reason,'context.survey.plan']
  }
  const actual=answer.receipt
  for(const key of ['canonicalRole','siteId']) {
    if(binding[key]!==actual[key])return ['binding_conflict',path+'.'+key]
  }
  if(!equalList(binding.at,actual.at))return ['binding_conflict',path+'.at']
  return null
}
function contextError(context,state,input) {
  const keys=['authority','actor','payer','owner','epoch','phase','clock','command','approach','offers','busy','closed']
  if(record(context)&&own(context,'survey'))keys.push('survey')
  if(!shape(context,keys))return ['invalid_context','context']
  if(context.authority!=='host')return ['not_host','context.authority']
  for(const k of ['actor','payer','owner','epoch'])if(context[k]!==state[k])return ['wrong_'+k,'context.'+k]
  if(!['inspect','commit'].includes(context.phase))return ['invalid_phase','context.phase']
  const c=context.clock
  if(!shape(c,['planKey','tick','gameMs','phase'])||!u64(c.tick)||!u64(c.gameMs)||
    !['step','rest','travel','unload'].includes(c.phase))return ['invalid_clock','context.clock']
  if(c.planKey!==state.planKey)return ['wrong_world','context.clock.planKey']
  const cmd=context.command
  if(!shape(cmd,commandFields)||!id(cmd.id)||!id(cmd.target)||!natural(cmd.revision)||!u64(cmd.tick))
    return ['invalid_command','context.command']
  for(const k of ['actor','payer'])if(cmd[k]!==state[k])return ['wrong_'+k,'context.command.'+k]
  if(cmd.world!==state.planKey)return ['wrong_world','context.command.world']
  if(cmd.kind!=='activateScene')return ['wrong_kind','context.command.kind']
  if(!actions.includes(cmd.action))return ['invalid_action','context.command.action']
  if(inputError(cmd.payload)||!sameInput(cmd.payload,input))return ['payload_mismatch','context.command.payload']
  if(!shape(context.approach,['from','to'])||!point(context.approach.from)||!point(context.approach.to))
    return ['invalid_position','context.approach']
  if(!ids(context.busy))return ['invalid_resources','context.busy']
  if(!ids(context.closed))return ['invalid_sites','context.closed']
  if(!list(context.offers,record))return ['invalid_offers','context.offers']
  if(context.offers.length) {
    const invalid=surveyError(context.survey,state.planKey,context.approach.to)
    if(invalid)return invalid
  }
  for(let i=0;i<context.offers.length;i++) {
    const offer=context.offers[i]
    const invalid=offerError(offer,i,state.planKey)||projectionError(offer.binding,i,context.survey)
    if(invalid)return invalid
    for(let j=0;j<i;j++) {
      const other=context.offers[j]
      if(offer.input.trigger===other.input.trigger) {
        if(offer.input.variant===other.input.variant)return ['duplicate_offer','context.offers['+i+']']
        const a=offer.binding,b=other.binding
        if(a.siteId!==b.siteId||a.entity!==b.entity||a.canonicalRole!==b.canonicalRole||
          a.slot!==b.slot||a.level!==b.level||!equalList(a.at,b.at))return ['binding_conflict','context.offers['+i+'].binding']
      }
    }
  }
  return null
}
function eligibility(offer,index,row,context,active,recent) {
  const path='context.offers['+index+']'
  const now=BigInt(context.clock.gameMs)
  if(now<BigInt(row.window.startMs)||now>=BigInt(row.window.endMs))return ['outside_window',path+'.input.window']
  if(!offer.allowedTerrain.includes(offer.terrain))return ['terrain_denied',path+'.terrain']
  if(!offer.visible)return ['not_visible',path+'.visible']
  if(!offer.safe)return ['unsafe_endpoint',path+'.safe']
  if(context.closed.includes(row.siteId))return ['destination_closed','context.closed']
  if(!context.survey.access.reached.some(p=>p.entity===row.entity&&p.siteId===row.siteId&&
    p.level===offer.binding.level&&equalList(p.at,row.at)))return ['unreachable_endpoint',path+'.binding.siteId']
  const before=distance(context.approach.from,row.at),after=distance(context.approach.to,row.at)
  if(!Number.isFinite(before)||!Number.isFinite(after)||after>=before)return ['not_approaching','context.approach']
  if(after>120)return ['too_far','context.approach']
  if(row.kind==='background'&&after<=60)return ['too_close','context.approach']
  if([...row.cast,...row.vehicles].some(v=>context.busy.includes(v)))return ['resource_busy','context.busy']
  if(active.some(other=>conflict(row,other)))return ['reserved','state.active']
  if(recent.some(other=>BigInt(other.untilMs)>now&&local(row,other)))return ['cooldown','state.recent']
  return null
}
// A stable sample over exact UTF-16 units. The full ID breaks hash ties.
function rank(key,revision,row) {
  const text=JSON.stringify([key,revision,row.trigger,row.variant,row.siteId])
  let value=2166136261
  for(let i=0;i<text.length;i++)value=Math.imul(value^text.charCodeAt(i),16777619)>>>0
  return value
}
function precedes(a,b,state) {
  if(a.trigger!==b.trigger)return a.trigger<b.trigger
  const left=rank(state.planKey,state.revision,a),right=rank(state.planKey,state.revision,b)
  return left===right?a.variant<b.variant:left<right
}
function event(state,cmd,row,kind,index,gameMs) {
  return {id:JSON.stringify([state.planKey,'direct',cmd.id,index]),cause:cmd.id,kind,sceneId:row.commandId,
    siteId:row.siteId,cast:row.cast,vehicles:row.vehicles,gameMs}
}

export function activateScene(state, input, context) {
  const fail=(reason,field)=>({ok:false,next:state,events:[],reason,receipt:{field}})
  const invalid=stateError(state)||inputError(input)||contextError(context,state,input)
  if(invalid)return fail(...invalid)
  const {command:cmd,clock}=context
  const old=state.history.find(row=>row.intent.id===cmd.id)
  if(old) {
    const prior=old.intent
    if(commandFields.some(k=>k!=='payload'&&prior[k]!==cmd[k])||!sameInput(prior.payload,input))
      return fail('id_conflict','context.command.id')
    return {ok:true,next:state,events:[],reason:null,receipt:copy(old.receipt)}
  }
  if(cmd.revision!==state.revision)return fail('stale_revision','context.command.revision')
  if(state.revision===Number.MAX_SAFE_INTEGER)return fail('overflow','state.revision')
  if(cmd.tick!==clock.tick)return fail('tick_mismatch','context.command.tick')
  const now=BigInt(clock.gameMs)
  if(now<BigInt(state.gameMs)||BigInt(clock.tick)<BigInt(state.tick))return fail('clock_regression','context.clock')
  const intent={...cmd,owner:context.owner,epoch:context.epoch,gameMs:clock.gameMs}
  const {active,recent,expired}=prepare(state.active,state.recent,intent)
  const events=[]
  let sceneId,details
  if(cmd.action==='activate') {
    if(clock.phase!=='step')return fail('inactive_approach','context.clock.phase')
    const chosen=context.offers.findIndex(o=>sameInput(o.input,input))
    if(chosen<0)return fail('missing_offer','context.offers')
    if(context.offers[chosen].binding.siteId!==cmd.target)return fail('wrong_target','context.command.target')
    const rows=context.offers.map(o=>reservation(o,cmd.id))
    const selected=rows[chosen]
    const refusal=eligibility(context.offers[chosen],chosen,selected,context,active,recent)
    if(refusal)return fail(...refusal)
    for(let i=0;i<rows.length;i++) {
      if(i===chosen||!conflict(selected,rows[i])||!precedes(rows[i],selected,state))continue
      if(!eligibility(context.offers[i],i,rows[i],context,active,recent))return fail('role_priority','input.trigger')
    }
    for(const row of expired)events.push(event(state,cmd,row,'expired',events.length,row.window.endMs))
    active.push(selected)
    const {entity,at,kind,vehicles}=selected
    details={entity,at,kind,vehicles}
    sceneId=cmd.id
    events.push(event(state,cmd,selected,'reserved',events.length,clock.gameMs))
  } else {
    const index=active.findIndex(row=>row.siteId===cmd.target)
    if(index<0)return fail('not_reserved','context.command.target')
    const row=active[index]
    if(!sameInput(row,input))return fail('scene_mismatch','input')
    if(cmd.action==='close'&&!context.closed.includes(row.siteId))return fail('destination_open','context.closed')
    if(cmd.action==='expire'&&now<BigInt(row.window.endMs))return fail('not_expired','context.clock.gameMs')
    if(cmd.action==='complete'&&(context.closed.includes(row.siteId)||now>=BigInt(row.window.endMs)))
      return fail('unsafe_completion','context.command.action')
    const outcome=outcomes[actions.indexOf(cmd.action)]
    finish(active,recent,index,intent)
    sceneId=row.commandId
    events.push(event(state,cmd,row,outcome,0,cmd.action==='expire'?row.window.endMs:clock.gameMs))
  }
  const revision=state.revision+1
  const receipt=receiptFor(intent,revision,outcomes[actions.indexOf(cmd.action)],sceneId)
  if(context.phase==='inspect')return {ok:true,next:state,events:[],reason:null,receipt:copy(receipt)}
  const entry=details?{intent,receipt,reservation:details}:{intent,receipt}
  const next={...state,revision,tick:clock.tick,gameMs:clock.gameMs,active,recent,
    history:[...state.history,entry]}
  return {ok:true,next:copy(next),events:copy(events),reason:null,receipt:copy(receipt)}
}
