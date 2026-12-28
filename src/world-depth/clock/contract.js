/**
 * Pure calendar proposal. The host atomically publishes next and events once.
 * Input fields are required and non-null. tick and gameMs are absolute target
 * counts of admitted active ticks and elapsed game milliseconds since Monday
 * day 1 at 00:00. A new Exploration begins at tick 0, gameMs 28800000.
 * phase is step, rest, travel or unload. mode is explore, survival or horde.
 * events lists the due IDs or the next complete settlement page, in any order.
 * paused is boolean. A request carries at most 64 IDs. Use the chronologically
 * first limit IDs (ties by ID) for larger groups. The host can follow resume.
 * All IDs are nonempty exact strings. Counters use JSON-safe unsigned integers
 * or canonical unsigned decimal strings above MAX_SAFE_INTEGER, up to u64.
 *
 * State fixes the exact world, resolved ID role and target, grant, mode,
 * session (offline or private-host) and calendar policy. start is a checkpoint
 * with tick, gameMs, sequence and revision. The schedule contains {id,at,reason}
 * in absolute game milliseconds. The cursor counts settled entries after sort.
 * limit bounds settlements per proposal, capped at 64. A pending position
 * advances the settlement cursor but holds the original clock. Follow the
 * receipt.resume command with zero additional admitted ticks. Only the final
 * page commits elapsed time. Store each page with its event IDs atomically.
 *
 * Keep the latest eight rows. Before swapping a full window, archive its
 * oldest {start,command,receipt} under the exact world, target and ID. The
 * authenticated host may supply receiptFor(id,world,target) as a read-only
 * index into those retired records. Null means proven absent. Missing cold
 * history cannot authorize reuse. For fresh commands the reserved calendar-N
 * ID uses the next revision N, so the hot path needs no archive lookup.
 * Local weekday 1 is Monday. Years have 365 days and days start at midnight.
 *
 * Context carries the authenticated actor, payer, owner, epoch, ID binding,
 * authority (host or guest), phase (inspect or commit), command, allowSkip and
 * admitted tick count from the capped play clock. A retained clock also needs
 * retainedMs, the exact absolute target from its existing mode owner. A skip
 * advances calendar deadlines only. It never creates an active player action.
 * Receipt.interval splits elapsed time at midnight. Leading and trailing
 * partial days use integer milliseconds. Full intervening days use a count.
 * Receipt.grant ties the original command to its checkpoint and ID role.
 * issuedTick records its submitted tick, independent of a later retry tick.
 * Clock transitions propose reconciliation order for the existing B owners.
 */
const WINDOW=8
const PAGE=64
const MAX=(1n<<64n)-1n
const SAFE=BigInt(Number.MAX_SAFE_INTEGER)
const phases=['step','rest','travel','unload']
const modes=['explore','survival','horde']
const fields=['tick','gameMs','phase','mode','events','paused']
const commandFields=['id','actor','payer','world','kind','target','revision','tick','payload']
const counters=['tick','gameMs','sequence','revision']
const order=['needs','queues','reservations','weather']
const id=x=>typeof x==='string'&&x.length>0
const natural=x=>Number.isSafeInteger(x)&&x>=0
const wire=n=>n<=SAFE?Number(n):String(n)
const u64=x=>natural(x)||(typeof x==='string'&&/^[1-9][0-9]{15,19}$/.test(x)&&BigInt(x)>SAFE&&BigInt(x)<=MAX)
const record=x=>x!==null&&typeof x==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(x))
const data=(obj,key)=>{
  const d=Object.getOwnPropertyDescriptor(obj,key)
  return d?.enumerable&&Object.hasOwn(d,'value')
}
const shape=(x,names)=>record(x)&&Reflect.ownKeys(x).length===names.length&&names.every(k=>data(x,k))
function list(value,valid){
  if(!Array.isArray(value)||Reflect.ownKeys(value).length!==value.length+1)return false
  for(let i=0;i<value.length;i++)if(!data(value,i)||!valid(value[i]))return false
  return true
}
function matches(expected,actual){
  if(Array.isArray(expected))return list(actual,()=>true)&&expected.length===actual.length&&
    expected.every((v,i)=>matches(v,actual[i]))
  if(record(expected))return shape(actual,Object.keys(expected))&&
    Object.keys(expected).every(k=>matches(expected[k],actual[k]))
  return actual===expected
}
function freeze(x){
  if(x&&typeof x==='object'){
    for(const v of Object.values(x))freeze(v)
    Object.freeze(x)
  }
  return x
}
const copy=x=>freeze(JSON.parse(JSON.stringify(x)))

function world(key){
  if(!id(key))return false
  try{
    const [generator,seed]=JSON.parse(key)
    return id(generator)&&id(seed)&&seed.length<=80&&seed.trim()===seed&&!/[\r\n]/.test(seed)&&
      key===JSON.stringify([generator,seed,'world',1])
  }catch{return false}
}

function inputError(input){
  if(!record(input))return ['invalid_input','input']
  for(const name of fields)if(!data(input,name))return ['missing_field','input.'+name]
  if(!shape(input,fields))return ['unknown_field','input']
  for(const key of ['tick','gameMs']){
    if(!u64(input[key]))return [Number.isFinite(input[key])&&input[key]<0?'negative_delta':'invalid_counter','input.'+key]
  }
  if(!phases.includes(input.phase))return ['invalid_phase','input.phase']
  if(!modes.includes(input.mode))return ['invalid_mode','input.mode']
  if(typeof input.paused!=='boolean')return ['invalid_pause','input.paused']
  if(Array.isArray(input.events)&&input.events.length>PAGE)return ['capacity','input.events']
  if(!list(input.events,id)||new Set(input.events).size!==input.events.length)return ['invalid_events','input.events']
  return null
}

function commandError(cmd,state){
  if(!shape(cmd,commandFields)||!id(cmd.id)||!u64(cmd.tick)||!u64(cmd.revision))
    return ['invalid_command','context.command']
  if(cmd.world!==state.planKey)return ['wrong_world','context.command.world']
  if(cmd.actor!==state.actor)return ['wrong_actor','context.command.actor']
  if(cmd.payer!==state.payer)return ['wrong_payer','context.command.payer']
  if(cmd.kind!=='advanceCalendar')return ['wrong_kind','context.command.kind']
  if(cmd.target!==state.target)return ['wrong_target','context.command.target']
  return null
}

function localTime(ms){
  const days=ms/86400000n
  return {year:Number(days/365n)+1,day:Number(days%365n)+1,weekday:Number(days%7n)+1,
    hour:Number(ms/3600000n%24n),minute:Number(ms/60000n%60n)}
}

// Split [start, end) at midnight without a loop over possibly billions of days.
function interval(start,end){
  const day=86400000n
  const delta=end-start
  const until=start%day===0n?0n:day-start%day
  const head=delta<until?delta:until
  const rest=delta-head
  return {leadingMs:Number(head),fullDays:Number(rest/day),trailingMs:Number(rest%day)}
}

function scope(state){
  return {planKey:state.planKey,actor:state.actor,payer:state.payer,owner:state.owner,epoch:state.epoch,
    role:state.role,target:state.target,policy:state.policy,mode:state.mode,session:state.session,limit:state.limit}
}
const numbered=cmd=>cmd.id==='calendar-'+(BigInt(cmd.revision)+1n)
const reservation=({tick,gameMs,phase,paused})=>({tick,gameMs,phase,paused})
function checkpoint(start,state,calendar){
  if(!shape(start,counters)&&!shape(start,[...counters,'cursor','pending','scope']))return null
  if(!counters.every(k=>u64(start[k])))return null
  if(!Object.hasOwn(start,'cursor'))return {...start,cursor:0,pending:null}
  if(!natural(start.cursor)||start.cursor>calendar.length||!matches(scope(state),start.scope))return null
  const p=start.pending,at=BigInt(start.gameMs)
  if(p!==null){
    if(!shape(p,['tick','gameMs','phase','paused'])||!u64(p.tick)||!u64(p.gameMs)||
       !phases.includes(p.phase)||typeof p.paused!=='boolean'||!start.cursor||
       start.cursor===calendar.length||BigInt(calendar[start.cursor-1].at)<=at||
       BigInt(calendar[start.cursor].at)>BigInt(p.gameMs))return null
  }else if(start.cursor&&BigInt(calendar[start.cursor-1].at)>at)return null
  if(start.cursor<calendar.length&&BigInt(calendar[start.cursor].at)<=at)return null
  const {tick,gameMs,sequence,revision,cursor,pending}=start
  return {tick,gameMs,sequence,revision,cursor,pending}
}

// A page consumes at least one ID whenever work remains, even if all due
// times are identical. Its cursor is independent of the calendar's progress.
function advance(state,calendar,from,cmd){
  const input=cmd.payload
  const ticks=BigInt(input.tick)-BigInt(from.tick)
  const end=BigInt(input.gameMs)
  const delta=end-BigInt(from.gameMs)
  if(from.pending&&!matches(from.pending,reservation(input)))return {error:['pending_target','input']}
  if(ticks<0n||delta<0n)return {error:['negative_delta',ticks<0n?'input.tick':'input.gameMs']}
  if(input.mode!==state.mode)return {error:['mode_conflict','input.mode']}
  if(input.paused&&state.session==='offline')return {error:['paused','input.paused']}
  if(input.phase==='step'){
    if(!ticks)return {error:['no_progress','input.tick']}
    if(state.policy==='exploration'){
      if(BigInt(from.gameMs)+ticks*100n>MAX)return {error:['overflow','input.gameMs']}
      if(delta!==ticks*100n)return {error:['clock_drift','input.gameMs']}
    }
  }else{
    if(ticks!==0n)return {error:['skip_ticks','input.tick']}
    if(!delta)return {error:['no_progress','input.gameMs']}
  }
  const version=BigInt(from.revision)+1n
  if(version>MAX)return {error:['overflow','state.revision']}
  let cursor=from.cursor,sequence=BigInt(from.sequence)
  const page=Math.min(PAGE,state.limit)
  const due=new Set(input.events),settled=[],events=[]
  // A full-list request is accepted within the wire bound. A page request
  // must cover the exact next prefix, with no hole or foreign deadline.
  const dueAt=i=>i<calendar.length&&BigInt(calendar[i].at)<=end
  let low=cursor,high=calendar.length
  while(low<high){
    const middle=low+Math.floor((high-low)/2)
    if(dueAt(middle))low=middle+1
    else high=middle
  }
  const remaining=low-cursor
  if(sequence+BigInt(remaining)>MAX)return {error:['overflow','state.sequence']}
  if(BigInt(from.revision)+BigInt(Math.ceil(remaining/page))>MAX)return {error:['overflow','state.revision']}
  for(let i=0;i<input.events.length;i++){
    if(!dueAt(cursor+i)||!due.delete(calendar[cursor+i].id))return {error:['event_mismatch','input.events']}
  }
  if(input.events.length!==page&&dueAt(cursor+input.events.length))return {error:['event_mismatch','input.events']}
  while(settled.length<page&&dueAt(cursor)){
    const item=calendar[cursor++]
    if(++sequence>MAX)return {error:['overflow','state.sequence']}
    const tick=input.phase==='step'&&state.policy==='exploration'?
      wire(BigInt(from.tick)+(BigInt(item.at)-BigInt(from.gameMs)+99n)/100n):input.tick
    const detail={sequence:wire(sequence),reason:item.reason}
    settled.push({...item,sequence:detail.sequence})
    events.push({id:JSON.stringify([state.planKey,'calendar',item.id]),cause:cmd.id,owner:state.owner,
      kind:'deadline',subjects:[state.target,item.id],tick,gameMs:item.at,version:wire(version),detail})
  }
  const pending=dueAt(cursor)?reservation(input):null
  const position={tick:pending?from.tick:input.tick,gameMs:pending?from.gameMs:input.gameMs,
    sequence:wire(sequence),revision:wire(version),cursor}
  const receipt={commandId:cmd.id,planKey:state.planKey,mode:state.mode,phase:input.phase,
    policy:state.policy,session:state.session,paused:input.paused,eventIds:input.events,
    issuedTick:cmd.tick,grant:{actor:state.actor,payer:state.payer,owner:state.owner,
      epoch:state.epoch,role:state.role,target:state.target},interval:interval(BigInt(from.gameMs),BigInt(position.gameMs)),
    ...position,local:localTime(BigInt(position.gameMs)),settled,reconcile:pending?[]:order}
  if(pending){
    const ids=[]
    for(let i=cursor;ids.length<page&&dueAt(i);i++)ids.push(calendar[i].id)
    receipt.resume={admitted:0,id:'calendar-'+(version+1n),revision:position.revision,
      input:{...input,events:ids}}
  }
  return {position:{...position,pending},receipt,events}
}

function verified(state,calendar,from,row){
  if(!shape(row,['command','receipt'])||commandError(row.command,state)||inputError(row.command.payload)||
     row.command.revision!==from.revision)return null
  const prior=advance(state,calendar,from,row.command)
  return !prior.error&&matches(prior.receipt,row.receipt)?prior:null
}

export function advanceCalendar(state,input,context){
  let previous=null
  const refuse=(reason,field)=>({ok:false,next:state,events:[],reason,
    receipt:copy({field,previous})})
  const stateKeys=['schema','planKey','role','target','actor','payer','owner','epoch','mode','session',
    'policy','limit','start','schedule','history','cursor',...counters]
  if(record(state)&&data(state,'pending'))stateKeys.push('pending')
  if(!shape(state,stateKeys)||state.schema!==1||!world(state.planKey)||!u64(state.epoch)||
     ![state.role,state.target,state.actor,state.payer,state.owner].every(id)||
     !modes.includes(state.mode)||!['offline','private-host'].includes(state.session)||
     !['exploration','retained'].includes(state.policy)||state.mode!=='explore'&&state.policy!=='retained'||
     !natural(state.limit)||!state.limit||!natural(state.cursor)||!record(state.start)||
     !counters.every(k=>data(state.start,k)&&u64(state[k])&&u64(state.start[k]))||
     !Array.isArray(state.history)||state.history.length>WINDOW||!list(state.history,record))
    return refuse('invalid_state','state')
  const compacted=data(state.start,'cursor')
  if(!list(state.schedule,d=>shape(d,['id','at','reason'])&&id(d.id)&&u64(d.at)&&
     (compacted||BigInt(d.at)>BigInt(state.start.gameMs))&&['expiry','departure','arrival','weather'].includes(d.reason))||
     new Set(state.schedule.map(d=>d.id)).size!==state.schedule.length)
    return refuse('invalid_schedule','state.schedule')
  const calendar=state.schedule.slice().sort((a,b)=>BigInt(a.at)<BigInt(b.at)?-1:
    BigInt(a.at)>BigInt(b.at)?1:a.id<b.id?-1:a.id>b.id?1:0)

  // Only the bounded hot window is reconstructed. Its first position is
  // the durable checkpoint immediately following the most recent eviction.
  let from=checkpoint(state.start,state,calendar)
  if(!from||compacted&&state.history.length!==WINDOW)return refuse('invalid_history','state.start')
  const seen=new Map()
  let nextStart
  for(const [i,row] of state.history.entries()){
    const prior=verified(state,calendar,from,row)
    if(!prior||seen.has(row.command.id))return refuse('invalid_history','state.history.'+i)
    previous=prior.receipt
    from=prior.position
    if(i===0)nextStart={...from,scope:scope(state)}
    seen.set(row.command.id,row)
  }
  if(![...counters,'cursor'].every(k=>state[k]===from[k])||
    !matches(from.pending,Object.hasOwn(state,'pending')?state.pending:null))return refuse('invalid_history','state')
  const invalid=inputError(input)
  if(invalid)return refuse(...invalid)
  const keys=['actor','payer','owner','epoch','authority','binding','phase','admitted','allowSkip','command']
  if(state.policy==='retained')keys.push('retainedMs')
  if(record(context)&&data(context,'receiptFor'))keys.push('receiptFor')
  if(!shape(context,keys)||!['inspect','commit'].includes(context.phase)||typeof context.allowSkip!=='boolean'||
     !u64(context.admitted)||state.policy==='retained'&&!u64(context.retainedMs))
    return refuse('invalid_context','context')
  if(context.authority==='guest')return refuse('guest','context.authority')
  if(context.authority!=='host')return refuse('invalid_authority','context.authority')
  for(const field of ['actor','payer','owner','epoch']){
    if(context[field]!==state[field])return refuse('wrong_'+field,'context.'+field)
  }
  if(!matches({schema:1,planKey:state.planKey,role:state.role,entity:state.target},context.binding))
    return refuse('wrong_role','context.binding')
  const cmd=context.command
  const malformed=commandError(cmd,state)
  if(malformed)return refuse(...malformed)
  if(!matches(input,cmd.payload))return refuse('payload_mismatch','context.command.payload')
  let prior=seen.get(cmd.id)
  if(!prior&&compacted&&(BigInt(cmd.revision)<BigInt(state.start.revision)||!numbered(cmd))){
    if(typeof context.receiptFor!=='function')return refuse('archive_required','context.receiptFor')
    let record
    try{record=context.receiptFor(cmd.id,state.planKey,state.target)}
    catch{return refuse('archive_required','context.receiptFor')}
    if(record!==null){
      if(!shape(record,['start','command','receipt']))return refuse('invalid_archive','context.receiptFor')
      const start=checkpoint(record.start,state,calendar)
      const row={command:record.command,receipt:record.receipt}
      if(!start||!verified(state,calendar,start,row)||row.command.id!==cmd.id||
         BigInt(row.command.revision)>=BigInt(state.start.revision))
        return refuse('invalid_archive','context.receiptFor')
      prior=row
    }
  }
  if(prior){
    if(!matches(prior.command,{...cmd,tick:prior.command.tick}))return refuse('id_conflict','context.command.id')
    return {ok:true,next:state,events:[],reason:null,receipt:copy(prior.receipt)}
  }
  if(cmd.revision!==state.revision)return refuse('stale_revision','context.command.revision')
  if(input.phase!=='step'&&!context.allowSkip)return refuse('unsafe_skip','context.allowSkip')
  const result=advance(state,calendar,from,cmd)
  if(result.error)return refuse(...result.error)
  if(/^calendar-[1-9][0-9]*$/.test(cmd.id)&&!numbered(cmd))return refuse('id_conflict','context.command.id')
  if((from.pending?0n:BigInt(input.tick)-BigInt(from.tick))!==BigInt(context.admitted))
    return refuse('admission_mismatch','context.admitted')
  if(state.policy==='retained'&&context.retainedMs!==input.gameMs)
    return refuse('clock_drift','context.retainedMs')
  const receipt=copy(result.receipt)
  if(context.phase==='inspect')return {ok:true,next:state,events:[],reason:null,receipt}
  const rolling=state.history.length===WINDOW
  const history=[...(rolling?state.history.slice(1):state.history),{command:cmd,receipt}]
  const proposed={...state,...result.position,start:rolling?nextStart:state.start,history}
  if(!result.position.pending)delete proposed.pending
  const next=copy(proposed)
  return {ok:true,next,events:copy(result.events),reason:null,receipt}
}
