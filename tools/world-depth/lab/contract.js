/**
 * Pure proposal for one host-owned measurement. The caller atomically stores
 * next and publishes events, or retains receipt.failure in its diagnostic log.
 * Never include saves, player names, machine IDs or free-form logs.
 *
 * All fields below are required and non-null. IDs are exact opaque strings.
 * All counters are nonnegative safe integers. Windows are half-open in ticks.
 * input.pair uses game/atlas/pin commits and a generator digest. input.seed
 * preserves 1–80 exact UTF-16 units. input.tier selects L or R. input.route
 * identifies a script, and input.result is complete, failed or cancelled.
 * input.settings carries the pinned hardware (model and software IDs, physical
 * RAM bytes and display Hz), profile, mode, cohort, session and quality codes.
 * input.samples is ordered by frame number. Frame and edge indices start at 0.
 * state holds actor, payer, owner, epoch, revision, planKey, manifest, capacity and
 * ordered accepted runs. Reconnect validates each command, window and derived
 * receipt before any read, replay or write. Only the last verified receipt can
 * be exposed on failure. The manifest fixes pair, tier, route, seed and settings.
 * context supplies the same grant, pair and planKey, phase, command and gameMs.
 * Grant payer is an exact required ID on state, context and command, including
 * retries. A capture never debits that payer. The failure bundle retains only
 * declared measurement fields. Unavailable or unsafe leaf values become null.
 * command.payload is the complete decoded input. Retry identity excludes tick.
 * Settings record viewport pixels, ordered controls and input edges. Each
 * sample spans contiguous frames and ticks. frameUs holds raw frame durations,
 * activeUs excludes loading and setup, memoryBytes is the sampled working set,
 * actions are trace sequence numbers, arrival and omissions are exact role IDs.
 * Setup and loading durations in us are reported once, in the first sample.
 * Exploration measures active ticks at 60 Hz. Other modes report their own
 * active duration. Never infer active time from render rate or the game clock.
 * receipt.runKey fixes the accepted authority, original command and complete
 * configuration in a stable field order. A retry may arrive on a later tick,
 * but it cannot alter the original command, measurements or run configuration.
 * receipt.measurementKey is an exact versioned encoding of every validated
 * sample in the field order below. Reordering object keys does not change it.
 * Timing order, omissions and zeroes are preserved without lossy aggregation.
 */
const record=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype
const id=x=>typeof x==='string'&&x.length>0
const count=x=>Number.isSafeInteger(x)&&x>=0
const positive=x=>count(x)&&x>0
const dense=x=>Array.isArray(x)&&Object.keys(x).length===x.length&&
  Object.keys(x).every((name,index)=>name===String(index))
const shape=(x,fields)=>record(x)&&Object.keys(x).length===fields.length&&fields.every(k=>Object.hasOwn(x,k))
const commitment=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x)
const hardwareIds=['cpu','gpu','renderer','driver','os','browser','firmware']
const manifestFields=['pair','tier','route','seed','settings']
const sampleFields=['firstTick','endTick','firstFrame','frameCount','frameUs','activeUs',
  'setupUs','loadingUs','memoryBytes','actions','arrival','omissions']
const commandFields=['id','actor','payer','world','kind','target','revision','tick','payload']

// Project only declared scalar measurement fields. Never retain arbitrary JSON,
// private saves, input names, account details or unknown nested sample fields.
const fields=names=>Object.fromEntries(names.map(name=>[name,true]))
const bundleFields={
  ...fields(['tier','route','seed','result']),pair:fields(['game','atlas','pin','generator']),
  settings:{...fields(['profile','mode','session','cohort','quality']),viewport:[true],
    controls:[fields(['action','binding'])],window:fields(['firstTick','endTick']),
    trace:[fields(['seq','tick','action','edge'])],hardware:fields([...hardwareIds,'ramBytes','displayHz'])},
  samples:[{...fields(sampleFields),frameUs:[true],actions:[true],omissions:[true]}]
}
function project(value,schema){
  if(schema===true)return typeof value==='string'||Number.isSafeInteger(value)?value:null
  if(Array.isArray(schema))return Array.isArray(value)?Array.from(value,x=>project(x,schema[0])):[]
  if(!record(value))return null
  const out={}
  for(const name of Object.keys(schema)){
    const property=Object.getOwnPropertyDescriptor(value,name)
    if(property&&Object.hasOwn(property,'value'))out[name]=project(property.value,schema[name])
  }
  return out
}

function same(a,b){
  if(Object.is(a,b))return true
  if(dense(a))return dense(b)&&a.length===b.length&&a.every((v,i)=>same(v,b[i]))
  return record(a)&&shape(b,Object.keys(a))&&Object.keys(a).every(k=>same(a[k],b[k]))
}

function freeze(x){
  if(x&&typeof x==='object'){
    for(const value of Object.values(x))freeze(value)
    Object.freeze(x)
  }
  return x
}
const copy=x=>freeze(JSON.parse(JSON.stringify(x)))

function settingsError(s){
  if(!shape(s,['profile','mode','session','cohort','quality','viewport','controls','window','trace','hardware']))return ''
  if(!['clean','warm'].includes(s.profile))return '.profile'
  if(!['explore','survival','horde'].includes(s.mode))return '.mode'
  if(!['offline','trusted-host'].includes(s.session))return '.session'
  if(!['regression','holdout'].includes(s.cohort))return '.cohort'
  if(!['Performance','Balanced','High'].includes(s.quality))return '.quality'
  if(!shape(s.hardware,[...hardwareIds,'ramBytes','displayHz'])||
     !hardwareIds.every(key=>id(s.hardware[key]))||!positive(s.hardware.ramBytes)||
     !positive(s.hardware.displayHz))return '.hardware'
  if(!dense(s.viewport)||s.viewport.length!==2||!s.viewport.every(positive))return '.viewport'
  if(!shape(s.window,['firstTick','endTick'])||!count(s.window.firstTick)||
     !positive(s.window.endTick)||s.window.firstTick>=s.window.endTick)return '.window'
  if(!dense(s.controls)||!s.controls.length)return '.controls'
  const actions=new Set()
  for(const [i,c] of s.controls.entries()){
    if(!shape(c,['action','binding'])||!id(c.action)||!id(c.binding)||actions.has(c.action))return '.controls.'+i
    actions.add(c.action)
  }
  if(!dense(s.trace))return '.trace'
  let tick=s.window.firstTick
  for(const [i,e] of s.trace.entries()){
    if(!shape(e,['seq','tick','action','edge'])||e.seq!==i||!count(e.tick)||e.tick<tick||
       e.tick>=s.window.endTick||!actions.has(e.action)||!['press','release','tap'].includes(e.edge))return '.trace.'+i
    tick=e.tick
  }
  return null
}

function measure(samples,settings,fail){
  if(!dense(samples)||!samples.length)return fail('missing_counter','input.samples')
  let tick=settings.window.firstTick,frame=0,activeUs=0,seq=0
  for(const [i,s] of samples.entries()){
    const at='input.samples.'+i+'.'
    if(!count(s?.firstFrame)||s.firstFrame!==frame)return fail('missing_counter',at+'firstFrame')
    if(!positive(s.frameCount))return fail('missing_counter',at+'frameCount')
    if(!dense(s.frameUs)||s.frameUs.length!==s.frameCount||!s.frameUs.every(positive))return fail('missing_counter',at+'frameUs')
    if(!shape(s,sampleFields))return fail('invalid_sample','input.samples.'+i)
    if(s.firstTick!==tick)return fail('window_drift',at+'firstTick')
    if(!count(s.endTick)||s.endTick<=tick||s.endTick>settings.window.endTick||
       (i===samples.length-1&&s.endTick!==settings.window.endTick))
      return fail('window_drift',at+'endTick')
    if(!positive(s.activeUs))return fail('invalid_sample',at+'activeUs')
    if(!count(s.memoryBytes))return fail('invalid_sample',at+'memoryBytes')
    for(const field of ['setupUs','loadingUs']){
      if(!count(s[field])||(i>0&&s[field]!==0))return fail('invalid_sample',at+field)
    }
    if(!id(s.arrival))return fail('invalid_sample',at+'arrival')
    if(!dense(s.omissions)||!s.omissions.every(id))return fail('invalid_sample',at+'omissions')
    const consumed=[]
    while(seq<settings.trace.length&&settings.trace[seq].tick<s.endTick)consumed.push(seq++)
    if(!same(consumed,s.actions))return fail('trace_drift',at+'actions')
    tick=s.endTick
    frame+=s.frameCount
    activeUs+=s.activeUs
    if(!count(frame)||!count(activeUs))return fail('overflow',at+'activeUs')
    // Round the cumulative window once, including a partial 60 Hz tick group.
    // Equal and opposite per-window clock errors must not cancel each other.
    const ticks=tick-settings.window.firstTick
    const elapsed=Math.floor(ticks/3)*50000+Math.round((ticks%3)*50000/3)
    if(settings.mode==='explore'&&activeUs!==elapsed)return fail('clock_drift',at+'activeUs')
  }
  if(tick!==settings.window.endTick)return fail('window_drift','input.samples')
  // A replacement trace can have identical duration, counts and action history.
  // Encode each typed row in declared order, including every raw frame, so an
  // identical damaged command and retry cannot replace the archived measurement.
  const rows=samples.map(sample=>sampleFields.map(name=>{
    const value=sample[name]
    return Array.isArray(value)?value.slice():value
  }))
  const measurementKey=JSON.stringify(['lab.measurements/1',rows])
  return {frameCount:frame,activeSeconds:activeUs/1e6,actionHistory:settings.trace,measurementKey}
}

function manifestError({pair,tier,route,seed,settings}){
  if(!shape(pair,['game','atlas','pin','generator'])||!commitment(pair.game)||!commitment(pair.atlas)||
     pair.pin!==pair.atlas||typeof pair.generator!=='string'||!/^[a-f0-9]{64}$/.test(pair.generator))
    return ['invalid_pair','pair']
  if(!id(seed)||seed.length>80||seed.trim()!==seed||/[\r\n]/.test(seed))return ['invalid_seed','seed']
  if(!id(route))return ['invalid_input','route']
  if(!['L','R'].includes(tier))return ['invalid_tier','tier']
  const error=settingsError(settings)
  return error===null?null:['invalid_settings','settings'+error]
}

// Derived only from validated fields. Do not compare property insertion order
// or trust a manifest merely because it matches a second restored copy.
function runKey(state,cmd){
  const {pair,tier,route,seed,result,settings:s}=cmd.payload
  return JSON.stringify(['lab.run/1',state.owner,state.epoch,
    cmd.id,cmd.actor,cmd.payer,cmd.kind,cmd.world,cmd.target,cmd.revision,cmd.tick,
    [pair.game,pair.atlas,pair.pin,pair.generator],tier,route,seed,result,
    [s.profile,s.mode,s.session,s.cohort,s.quality,s.viewport.slice(),
      [s.window.firstTick,s.window.endTick],s.controls.map(c=>[c.action,c.binding]),
      s.trace.map(e=>[e.seq,e.tick,e.action,e.edge]),
      [...hardwareIds.map(k=>s.hardware[k]),s.hardware.ramBytes,s.hardware.displayHz]]])
}

function verifiedRun(state,index,seen,fail){
  const row=state.runs[index]
  const at='state.runs.'+index+'.'
  if(!shape(row,['command','receipt']))return fail('invalid_history','state.runs.'+index)
  const cmd=row.command
  const revision=state.revision-state.runs.length+index
  if(!shape(cmd,commandFields)||!id(cmd.id)||seen.has(cmd.id)||!count(cmd.tick)||
     cmd.actor!==state.actor||cmd.payer!==state.payer||cmd.world!==state.planKey||
     cmd.kind!=='captureRun'||cmd.target!==state.manifest.route||cmd.revision!==revision)
    return fail('invalid_history',at+'command')
  const saved=cmd.payload
  if(!shape(saved,[...manifestFields,'samples','result'])||saved.result!=='complete')
    return fail('invalid_history',at+'command.payload')
  for(const key of manifestFields){
    if(!same(state.manifest[key],saved[key]))return fail('config_drift',at+'command.payload.'+key)
  }
  const stats=measure(saved.samples,state.manifest.settings,
    (reason,path)=>fail(reason,at+'command.payload.'+path.slice(6),saved))
  if(stats.ok===false)return stats
  const expected={usable:true,planKey:state.planKey,route:saved.route,version:revision+1,runKey:runKey(state,cmd),...stats}
  if(!same(expected,row.receipt))return fail('invalid_receipt',at+'receipt')
  seen.add(cmd.id)
  return expected
}

export function captureRun(state,input,context){
  let previous=null
  const fail=(reason,field,attempt=input)=>({ok:false,next:state,events:[],reason,receipt:Object.freeze({
    field,usable:false,failure:freeze({reason,field,
      commandId:id(context?.command?.id)?context.command.id:null,
      version:count(state?.revision)?state.revision:null,
      bundle:project(attempt,bundleFields)}),
    previous:previous?copy(previous):null
  })})
  if(!record(state)||!id(state.actor)||!id(state.owner)||!count(state.epoch)||!count(state.revision)||
     !positive(state.capacity)||!dense(state.runs)||state.runs.length>state.capacity||state.runs.length>state.revision)
    return fail('invalid_state','state')
  if(!id(state.payer))return fail('invalid_state','state.payer')
  if(!shape(state.manifest,manifestFields))return fail('missing_manifest','state.manifest')
  const error=manifestError(state.manifest)
  if(error)return fail(error[0],'state.manifest.'+error[1])
  if(state.planKey!==JSON.stringify([state.manifest.pair.generator,state.manifest.seed,'world',1]))
    return fail('wrong_world','state.planKey')
  // The saved command and retry may both have suffered the same partial write.
  // Matching their bytes alone is never sufficient proof of a usable sample.
  const seen=new Set()
  for(let i=0;i<state.runs.length;i++){
    const checked=verifiedRun(state,i,seen,fail)
    if(checked.ok===false)return checked
    previous=checked
  }
  if(!record(context)||!['inspect','commit'].includes(context.phase)||!count(context.gameMs))
    return fail('invalid_context','context')
  if(context.actor!==state.actor)return fail('wrong_actor','context.actor')
  if(context.payer!==state.payer)return fail('wrong_payer','context.payer')
  if(context.owner!==state.owner)return fail('wrong_owner','context.owner')
  if(context.epoch!==state.epoch)return fail('wrong_epoch','context.epoch')
  const cmd=context.command
  if(!shape(cmd,commandFields)||!id(cmd.id)||!count(cmd.tick)||!count(cmd.revision))
    return fail('invalid_command','context.command')
  if(cmd.payer!==state.payer)return fail('wrong_payer','context.command.payer')
  if(cmd.actor!==context.actor)return fail('wrong_actor','context.command.actor')
  if(cmd.kind!=='captureRun')return fail('wrong_kind','context.command.kind')
  if(!shape(input,[...manifestFields,'samples','result']))return fail('invalid_input','input')
  if(!id(input.route))return fail('invalid_input','input.route')
  if(cmd.target!==input.route)return fail('wrong_target','context.command.target')
  const {pair,route,seed,settings,samples,result}=input
  const invalid=manifestError(input)
  if(invalid)return fail(invalid[0],'input.'+invalid[1])
  if(!same(pair,context.pair))return fail('config_drift','context.pair')
  const planKey=JSON.stringify([pair.generator,seed,'world',1])
  if(state.planKey!==planKey)return fail('wrong_world','state.planKey')
  if(context.planKey!==planKey)return fail('wrong_world','context.planKey')
  if(cmd.world!==planKey)return fail('wrong_world','context.command.world')
  if(!['complete','failed','cancelled'].includes(result))return fail('invalid_result','input.result')
  if(!same(input,cmd.payload))return fail('payload_mismatch','context.command.payload')
  const prior=state.runs.find(r=>r.command.id===cmd.id)
  if(prior&&!same({...cmd,tick:prior.command.tick},prior.command))return fail('id_conflict','context.command.id')
  for(const key of manifestFields){
    if(!same(input[key],state.manifest[key]))return fail('config_drift','input.'+key)
  }
  if(prior)return {ok:true,next:state,events:[],reason:null,receipt:copy(prior.receipt)}
  if(cmd.revision!==state.revision)return fail('stale_revision','context.command.revision')
  if(state.runs.length>=state.capacity||!count(state.revision+1))return fail('capacity','state.capacity')
  if(result!=='complete')return fail('run_failed','input.result')
  const stats=measure(samples,settings,fail)
  if(stats.ok===false)return stats
  const version=state.revision+1
  const receipt=copy({usable:true,planKey,route,version,runKey:runKey(state,cmd),...stats})
  if(context.phase==='inspect')return {ok:true,next:state,events:[],reason:null,receipt}
  const next=copy({...state,revision:version,runs:[...state.runs,{command:cmd,receipt}]})
  const event=copy({id:'capture/'+cmd.id,cause:cmd.id,owner:state.owner,kind:'run_captured',
    subjects:[cmd.actor,route],tick:cmd.tick,gameMs:context.gameMs,version,detail:{planKey,result}})
  return {ok:true,next,events:[event],reason:null,receipt}
}
