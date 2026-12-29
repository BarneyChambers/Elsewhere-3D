/**
 * Opt-in ARC snapshot. The host publishes the returned snapshot and its effects
 * together. Existing saves need no ARC fields until a campaign is selected.
 *
 * household is the shared rights holder. lead is the requested active lead ID.
 * chapter is the destination chapter (unsigned byte). base is the destination
 * logical home role ID. facts and paused are exact ordered snapshots of earned
 * fact IDs and temporarily unavailable contact IDs. They grant no new rights.
 * next is an optional action ID. Omit it to inspect free-roam re-entry. All
 * input IDs are exact nonempty strings. No input field accepts null.
 *
 * Entry 0 requires the selected campaign's offer. Visit is voluntary and locks
 * the contact list until recovery. Recovery records the visit and releases the
 * lock. Handover cuts to 1 and permanently records an unvisited offer as missed.
 * Either lead can switch in 1 or 2. Cut from 1 to 2 closes the story. Resume
 * and inspect are read only. Failure leaves the old public return available.
 * Replay a published command by its original ID and payload, even after a cut.
 *
 * The authenticated host supplies the selected route, accessibility, projected
 * resolveRole receipt and settled CLOCK position. A logical binding can omit
 * both siteId and at until the placement owner resolves it. The entity tuple
 * binds the world, canonical role and physical slot. A placed alias may use
 * its own progress slot. Keep both slots across all later checks and retries.
 * A completed placement is permanent. Earlier logical receipts remain intact.
 * Never infer a position from another world. Coordinates are metres, positive
 * y up. Level is i16, slot u16. Clock counters are unsigned safe integers or
 * canonical decimal u64 strings above the safe range. gameMs starts at Monday
 * midnight. CLOCK omits pending after settlement. A projection may use null.
 * ARC never advances time. Revisions, money in minor units and stack counts
 * are safe integers. Each lead owns its journal, perceptions and balance.
 * The single home record owns both rights and storage. The host keeps the
 * immutable grant and complete ARC history with this campaign snapshot.
 * command.tick is the unsigned issue tick, not part of retry identity. Older
 * unticked requests remain readable. Only settled CLOCK time drives effects.
 */
const actions=['visit','recover','handover','switch','cut']
const fields=['household','lead','chapter','base','facts','paused']
const id=x=>typeof x==='string'&&x.length>0
const natural=x=>Number.isSafeInteger(x)&&x>=0
const u64=x=>natural(x)||typeof x==='string'&&/^[1-9][0-9]{15,19}$/.test(x)&&
  BigInt(x)>9007199254740991n&&BigInt(x)<=18446744073709551615n
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&
  [Object.getPrototypeOf({}),null].includes(Object.getPrototypeOf(x))
const own=(x,k)=>Object.hasOwn(x,k)
function data(x,k) {
  const d=Object.getOwnPropertyDescriptor(x,k)
  return !!d?.enumerable&&own(d,'value')
}
function shape(x,keys) {
  return record(x)&&Reflect.ownKeys(x).length===keys.length&&keys.every(k=>data(x,k))
}
function list(x,valid) {
  if(!Array.isArray(x)||Object.getPrototypeOf(x)!==Object.getPrototypeOf([])||Reflect.ownKeys(x).length!==x.length+1)return false
  for(let i=0;i<x.length;i++)if(!data(x,i)||!valid(x[i]))return false
  return true
}
const unique=rows=>rows.every((v,i)=>rows.indexOf(v)===i)
const ids=x=>list(x,id)&&unique(x)
function frozen(value) {
  if(value!==null&&typeof value==='object') {
    for(const child of Object.values(value))frozen(child)
    Object.freeze(value)
  }
  return value
}
// Freeze detached copies only. Inspections and denials still return the
// original state by identity, without freezing any caller-owned objects.
const copy=x=>frozen(JSON.parse(JSON.stringify(x)))
function reply(next,receipt,events=[],reason=null) {
  return Object.freeze({ok:reason===null,next,events:frozen(events),reason,receipt:copy(receipt)})
}
function same(expected,actual) {
  if(Array.isArray(expected))return list(actual,()=>true)&&expected.length===actual.length&&
    expected.every((v,i)=>same(v,actual[i]))
  if(record(expected))return shape(actual,Object.keys(expected))&&Object.keys(expected).every(k=>same(expected[k],actual[k]))
  return expected===actual
}
function world(key,pair) {
  if(!id(key)||!record(pair)||!['game','atlas','pin','generator'].every(k=>data(pair,k)&&id(pair[k]))||pair.pin!==pair.atlas)return false
  try {
    const tuple=JSON.parse(key)
    if(!Array.isArray(tuple))return false
    const seed=tuple[1]
    return id(seed)&&seed.length<=80&&seed.trim()===seed&&!/[\r\n]/.test(seed)&&
      key===JSON.stringify([pair.generator,seed,'world',1])
  } catch {
    return false
  }
}
function inputError(input) {
  if(!record(input))return ['invalid_input','input']
  for(const key of fields)if(!data(input,key))return ['missing_field','input.'+key]
  for(const key of Reflect.ownKeys(input)) {
    if(typeof key!=='string')return ['unknown_field','input']
    if(!fields.includes(key)&&key!=='next')return ['unknown_field','input.'+key]
  }
  for(const key of ['household','lead','base'])if(!id(input[key]))return ['invalid_id','input.'+key]
  if(!natural(input.chapter)||input.chapter>255)return ['invalid_chapter','input.chapter']
  for(const key of ['facts','paused'])if(!ids(input[key]))return ['invalid_ids','input.'+key]
  if(own(input,'next')&&(!data(input,'next')||!actions.includes(input.next)))return ['invalid_action','input.next']
  return null
}
const clockKeys=['tick','gameMs','revision','mode']
function validClock(c,external=false) {
  const keys=external?[...clockKeys,'planKey']:clockKeys
  if(external&&record(c)&&own(c,'pending'))keys.push('pending')
  return shape(c,keys)&&['tick','gameMs','revision'].every(k=>u64(c[k]))&&
    ['explore','survival','horde'].includes(c.mode)
}
function follows(a,b) {
  if(a.mode!==b.mode)return false
  const change=BigInt(b.revision)-BigInt(a.revision)
  return change>=0n&&BigInt(b.tick)>=BigInt(a.tick)&&BigInt(b.gameMs)>=BigInt(a.gameMs)&&
    (change>0n||a.tick===b.tick&&a.gameMs===b.gameMs)
}
function lead(row) {
  return shape(row,['id','money','perceptions','journal'])&&id(row.id)&&natural(row.money)&&
    ids(row.perceptions)&&list(row.journal,id)
}
function validState(s) {
  const keys=['schema','planKey','actor','payer','owner','epoch','household','campaign','revision','chapter','lead',
    'leads','home','publicReturn','contacts','paused','facts','changes','lock','clock','links','history']
  if(!shape(s,keys)||s.schema!==1||!u64(s.epoch)||!natural(s.revision)||![0,1,2].includes(s.chapter)||
    ![s.planKey,s.actor,s.payer,s.owner,s.household,s.campaign,s.publicReturn].every(id)||
    !list(s.leads,lead)||s.leads.length!==2||s.leads[0].id===s.leads[1].id||!s.leads.some(l=>l.id===s.lead)||
    !shape(s.home,['base','rights','storage'])||!id(s.home.base)||!ids(s.home.rights)||s.home.rights.length!==2||
    !s.leads.every(l=>s.home.rights.includes(l.id))||
    !list(s.home.storage,r=>shape(r,['id','count'])&&id(r.id)&&natural(r.count)&&r.count>0)||
    !unique(s.home.storage.map(r=>r.id))||!ids(s.contacts)||!ids(s.paused)||!ids(s.facts)||!ids(s.changes)||
    !s.paused.every(k=>s.contacts.includes(k))||![null,'visit'].includes(s.lock)||!validClock(s.clock)||
    !shape(s.links,['vehicle','companion','jobBoard'])||!Object.values(s.links).every(id)||
    !list(s.history,record)||s.history.length!==s.revision)return false
  return true
}
function routeError(route,s) {
  if(!shape(route,['campaign','from','base','returnRole','requires','accessible','binding'])||
    ![route.from,route.base,route.returnRole].every(id)||route.from===route.base||!ids(route.requires)||
    typeof route.accessible!=='boolean')return ['invalid_route','context.route']
  if(route.campaign!==s.campaign)return ['wrong_campaign','context.route.campaign']
  if(s.home.base!==(s.chapter===0?route.from:route.base))return ['wrong_base','state.home.base']
  if(s.chapter!==0&&s.publicReturn!==route.returnRole)return ['wrong_return','state.publicReturn']
  return null
}
function destination(route,key) {
  const b=route.binding,field='context.route.binding'
  if(b===null)return {error:['missing_destination',field]}
  if(!record(b))return {error:['invalid_binding',field]}
  const keys=['schema','planKey','role','canonicalRole','entity','slot','level','progressKey']
  const placed=own(b,'at')||own(b,'siteId')
  if(placed)keys.push('at','siteId')
  if(own(b,'source'))keys.push('source')
  if(!shape(b,keys)||b.schema!==1||!id(b.entity)||!id(b.canonicalRole)||!natural(b.slot)||b.slot>65535||
    !Number.isInteger(b.level)||b.level< -32768||b.level>32767||own(b,'source')&&!id(b.source))
    return {error:['invalid_binding',field]}
  if(b.planKey!==key)return {error:['wrong_world',field+'.planKey']}
  if(b.role!==route.base||b.progressKey!==JSON.stringify([key,'progress',b.role,b.slot]))
    return {error:['wrong_role',field+'.role']}
  // The ID owner preserves the canonical entity when an alias has its
  // own interaction slot. A logical-only projection cannot attest a
  // different physical slot. Never reinterpret an unplaced tuple.
  let physical=b.slot
  if(placed&&b.role!==b.canonicalRole) {
    try { physical=JSON.parse(b.entity)?.[3] } catch { physical=null }
  }
  if(!natural(physical)||physical>65535||b.entity!==JSON.stringify([key,'entity',b.canonicalRole,physical]))
    return {error:['binding_conflict',field+'.entity']}
  if(placed&&(!id(b.siteId)||!list(b.at,Number.isFinite)||b.at.length!==3))return {error:['invalid_position',field+'.at']}
  if(!route.accessible)return {error:['inaccessible_destination','context.route.accessible']}
  return {role:b.role,canonicalRole:b.canonicalRole,slot:b.slot,level:b.level,
    ...(physical!==b.slot?{canonicalSlot:physical}:{}),
    ...(placed?{siteId:b.siteId,at:b.at}:{}),...(own(b,'source')?{source:b.source}:{})}
}
function savedDestination(d,base) {
  if(!record(d))return false
  const keys=['role','canonicalRole','slot','level']
  if(own(d,'source'))keys.push('source')
  if(own(d,'at'))keys.push('at','siteId')
  if(own(d,'canonicalSlot')) {
    keys.push('canonicalSlot')
    if(!shape(d,keys)||!own(d,'at')||d.role===d.canonicalRole||
      !natural(d.canonicalSlot)||d.canonicalSlot>65535||d.canonicalSlot===d.slot)return false
  }
  return shape(d,keys)&&d.role===base&&id(d.canonicalRole)&&natural(d.slot)&&d.slot<=65535&&
    Number.isInteger(d.level)&&d.level>=-32768&&d.level<=32767&&(!own(d,'source')||id(d.source))&&
    (!own(d,'at')||id(d.siteId)&&list(d.at,Number.isFinite)&&d.at.length===3)
}
// A logical identity can gain its complete physical placement once. Apply
// the same transition rule during history reconstruction and live play.
function continuesDestination(previous,place) {
  if(!previous)return true
  if(own(previous,'at')||!own(place,'at'))return same(previous,place)
  return same({...previous,siteId:place.siteId,at:place.at},place)
}
// Story facts supplied at entry may include external campaign predecessors.
// Reserve these outcomes for the graph itself so an entry cannot forge a cut.
const earned=['visited','missed','handed-over','closed']
function entry(s) {
  return s.chapter===0&&s.lock===null&&s.facts.includes('offer')&&!earned.some(k=>s.facts.includes(k))&&
    !s.changes.includes('home-transferred')
}
function resume(s) {
  return {home:s.home.base,...s.links,freeRoam:s.publicReturn,available:s.contacts.filter(k=>!s.paused.includes(k))}
}
function progress(s,input,route,clock) {
  const action=input.next
  if(input.household!==s.household)return {error:['wrong_household','input.household']}
  if(!s.leads.some(l=>l.id===input.lead))return {error:['unknown_lead','input.lead']}
  if(!same(s.facts,input.facts))return {error:['facts_conflict','input.facts']}
  if(!same(s.paused,input.paused))return {error:['contacts_conflict','input.paused']}
  if(s.lock!==null&&action&&action!=='recover')return {error:['locked','state.lock']}
  if(action==='visit'&&(s.chapter!==0||s.facts.includes('visited')))return {error:['visit_closed','input.next']}
  if(action==='recover'&&s.lock!=='visit')return {error:['no_lock','input.next']}
  if(action==='handover'&&s.chapter!==0||action==='switch'&&s.chapter===0||action==='cut'&&s.chapter!==1)
    return {error:['invalid_transition','input.next']}
  if((action==='switch')===(input.lead===s.lead))return {error:['wrong_lead','input.lead']}
  const moving=action==='handover'
  if(input.chapter!==(moving?1:action==='cut'?2:s.chapter))return {error:['invalid_transition','input.chapter']}
  if(input.base!==(moving?route.base:s.home.base))return {error:['wrong_base','input.base']}
  if(moving&&!route.requires.every(k=>s.facts.includes(k)))return {error:['missing_predecessor','context.route.requires']}
  const next={...s,lead:input.lead,chapter:input.chapter,clock,revision:s.revision+1}
  if(action==='visit') {
    next.lock='visit'
    next.paused=s.contacts.slice()
  } else if(action==='recover') {
    next.lock=null
    next.paused=s.history.at(-1).input.paused.slice()
    next.facts=[...s.facts,'visited']
  } else if(moving) {
    next.home={...s.home,base:route.base}
    next.publicReturn=route.returnRole
    next.facts=[...s.facts,...(s.facts.includes('visited')?[]:['missed']),'handed-over']
    next.changes=[...s.changes,'home-transferred']
  } else if(action==='cut')next.facts=[...s.facts,'closed']
  return {next}
}
function acknowledgement(s,commandId,action,place) {
  return {commandId,revision:s.revision,action,lead:s.lead,chapter:s.chapter,clock:s.clock,
    destination:place,resume:resume(s)}
}
// Reconstruct the story from its first accepted checkpoint. The journal and
// inventory are owned separately and can change between chapter commands.
function verify(s,route) {
  if(!s.history.length)return entry(s)?{previous:null}:null
  const initial=s.history[0]
  if(!data(initial,'start')||!shape(initial.start,['lead','publicReturn','facts','paused','changes','clock','grant'])||
    !same({planKey:s.planKey,actor:s.actor,payer:s.payer,owner:s.owner,epoch:s.epoch,household:s.household,
      campaign:s.campaign,from:route.from,base:route.base,returnRole:route.returnRole,requires:route.requires,
      leads:s.leads.map(l=>l.id),contacts:s.contacts,links:s.links},initial.start.grant))return null
  const start=initial.start
  let current={...s,revision:0,chapter:0,lead:start.lead,publicReturn:start.publicReturn,home:{...s.home,base:route.from},
    facts:start.facts,paused:start.paused,changes:start.changes,clock:start.clock,lock:null,history:[]}
  if(!validState(current)||!entry(current))return null
  let previous=null,homePlace=null
  const seen=[]
  for(const [i,row] of s.history.entries()) {
    const keys=['id','input','receipt']
    if(i===0)keys.push('start')
    if(!shape(row,keys)||!id(row.id)||seen.includes(row.id)||inputError(row.input)||!own(row.input,'next')||
      !record(row.receipt)||!data(row.receipt,'clock')||!data(row.receipt,'destination'))return null
    const {clock,destination:place}=row.receipt
    if(!validClock(clock)||!follows(current.clock,clock))return null
    const step=progress(current,row.input,route,clock)
    if(step.error)return null
    if(step.next.chapter===0) {
      if(place!==null)return null
    } else {
      if(!savedDestination(place,route.base)||!continuesDestination(homePlace,place))return null
      homePlace=place
    }
    const expected=acknowledgement(step.next,row.id,row.input.next,place)
    if(!same(expected,row.receipt))return null
    seen.push(row.id)
    previous=expected
    current=step.next
    current.history.push(row)
  }
  for(const key of ['revision','chapter','lead','home','publicReturn','facts','paused','changes','clock','lock']) {
    if(!same(current[key],s[key]))return null
  }
  return {previous,homePlace}
}
function checkpoint(s,route) {
  const {lead,publicReturn,facts,paused,changes,clock,planKey,actor,payer,owner,epoch,household,campaign,contacts,links}=s
  const {from,base,returnRole,requires}=route
  return {lead,publicReturn,facts,paused,changes,clock,grant:{planKey,actor,payer,owner,epoch,household,campaign,
    from,base,returnRole,requires,leads:s.leads.map(l=>l.id),contacts,links}}
}

export function moveChapter(state, input, context) {
  let previous=null,publicReturn=null
  const fail=(reason,field)=>reply(state,{field,previous,publicReturn},[],reason)
  if(!validState(state))return fail('invalid_state','state')
  publicReturn=state.publicReturn
  if(!shape(context,['actor','payer','owner','epoch','authority','phase','pair','clock','route','command']))
    return fail('invalid_context','context')
  const {pair,route,command,clock}=context
  if(!world(state.planKey,pair))return fail('wrong_world','state.planKey')
  const malformed=routeError(route,state)
  if(malformed)return fail(...malformed)
  const verified=verify(state,route)
  if(!verified)return fail('invalid_history','state.history')
  previous=verified.previous
  const bad=inputError(input)
  if(bad)return fail(...bad)
  if(context.authority!=='host')return fail(context.authority==='guest'?'guest':'invalid_authority','context.authority')
  if(!['inspect','commit'].includes(context.phase))return fail('invalid_phase','context.phase')
  for(const key of ['actor','payer','owner','epoch'])if(context[key]!==state[key])return fail('wrong_'+key,'context.'+key)
  const commandKeys=['id','actor','payer','world','kind','target','revision','payload']
  if(record(command)&&own(command,'tick'))commandKeys.push('tick')
  if(!shape(command,commandKeys)||!id(command.id)||!natural(command.revision))
    return fail('invalid_command','context.command')
  if(own(command,'tick')&&!u64(command.tick))return fail('invalid_command','context.command.tick')
  const expected={actor:state.actor,payer:state.payer,world:state.planKey,kind:'moveChapter',target:state.household}
  for(const key of Object.keys(expected))if(command[key]!==expected[key])return fail('wrong_'+key,'context.command.'+key)
  if(!same(input,command.payload))return fail('payload_mismatch','context.command.payload')
  const index=state.history.findIndex(row=>row.id===command.id)
  if(index!==-1) {
    const row=state.history[index]
    if(command.revision!==index||!same(row.input,input))return fail('id_conflict','context.command.id')
    return reply(state,row.receipt)
  }
  if(command.revision!==state.revision)return fail('stale_revision','context.command.revision')
  if(!validClock(clock,true)||clock.planKey!==state.planKey||!follows(state.clock,clock))return fail('invalid_clock','context.clock')
  if(own(clock,'pending')&&clock.pending!==null)return fail('clock_pending','context.clock.pending')
  const local={tick:clock.tick,gameMs:clock.gameMs,revision:clock.revision,mode:clock.mode}
  const step=progress(state,input,route,local)
  if(step.error)return fail(...step.error)
  const next=step.next
  let place=null
  if(next.chapter>0) {
    place=destination(route,state.planKey)
    if(place.error)return fail(...place.error)
    if(!continuesDestination(verified.homePlace,place))return fail('binding_conflict','context.route.binding')
  }
  if(!own(input,'next'))return reply(state,acknowledgement(state,command.id,'resume',place))
  if(!natural(next.revision))return fail('overflow','state.revision')
  const receipt=acknowledgement(next,command.id,input.next,place)
  if(context.phase==='inspect')return reply(state,receipt)
  const row={id:command.id,input,receipt}
  if(!state.history.length)row.start=checkpoint(state,route)
  next.history=[...state.history,row]
  const effects=input.next==='handover'?['handover','reward','scene']:[input.next]
  const events=effects.map(kind=>({id:JSON.stringify([state.planKey,'arc',state.household,command.id,kind]),
    cause:command.id,owner:state.owner,kind,subjects:[state.household,next.lead,next.home.base],
    tick:local.tick,gameMs:local.gameMs,version:next.revision,
    detail:{campaign:state.campaign,chapter:next.chapter,action:input.next}}))
  return reply(copy(next),receipt,events)
}
