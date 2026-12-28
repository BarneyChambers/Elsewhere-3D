/**
 * Pure input contract. The host owns commands. This function only proposes one
 * action for one rising edge, or a read-only description. No DOM or audio I/O.
 *
 * key identifies the requested action. actor identifies the eligible target.
 * hint is a localisable text key. cue supplies its icon and sound ID. cancel
 * is the only shortcut for leaving the prompt. Each is an exact nonempty ID.
 * bindings lists distinct physical shortcut IDs in display order. cost is a
 * signed 32-bit count of activity units. blocked is absent, null, busy,
 * unavailable, locked or insufficient. All other fields are required and
 * non-null. State focus and optional returnFocus are exact IDs or null.
 * context carries the exact world key, edge ID and physical binding. Phases
 * are press, inspect and exit. Modes are hold, tap, toggle and assisted.
 * Layer is world or hidden. Capture is boolean. Remap is ready, cancelled
 * or conflict. Invalid records leave the active prompt completely untouched.
 * Press and inspect require a candidate list. Exit may omit it. Distances are squared
 * metres. Tie-breaks use the exact role ID, never locale or insertion order.
 * State carries host bindings, a revision, prior focus and user preferences.
 * activePrompt records the original edge, actor, action and cancel shortcut.
 * Exit always matches the stored press, even after reload or a remap.
 * Callers persist the returned state only after accepting the corresponding
 * edge. A replay across later actions or reload is idempotent. Keep the edge
 * dictionary with the host command history for the life of this world.
 * Assisted mode uses integer elapsed milliseconds heldMs and a user-selected
 * assistMs in [0, 5000]. The same edge can update the prompt before threshold.
 * A denial can restore UI focus. It never sends a world event or edits bindings.
 */
const id=value=>typeof value==='string'&&value.length>0&&value.trim()===value&&!/[\r\n]/.test(value)
const fields=['key','actor','hint','bindings','cost','blocked','cue','cancel']
const plain=value=>!!value&&typeof value==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(value))
const focus=value=>value===null||id(value)
const modes=['tap','hold','toggle','assisted']
const reasons=['busy','unavailable','locked','insufficient']
const units=n=>Number.isInteger(n)&&n>=-2147483648&&n<=2147483647
const threshold=n=>Number.isInteger(n)&&n>=0&&n<=5000
const dataRecord=value=>plain(value)&&Reflect.ownKeys(value).every(name=>{
  const d=Object.getOwnPropertyDescriptor(value,name)
  return typeof name==='string'&&d.enumerable&&Object.hasOwn(d,'value')
})
function list(value,valid){
  if(!Array.isArray(value)||Reflect.ownKeys(value).length!==value.length+1)return false
  for(let i=0;i<value.length;i++){
    const d=Object.getOwnPropertyDescriptor(value,i)
    if(!d?.enumerable||!Object.hasOwn(d,'value')||!valid(d.value))return false
  }
  return true
}
const shortcuts=value=>list(value,id)&&new Set(value).size===value.length
const candidate=c=>dataRecord(c)&&id(c.actor)&&id(c.role)&&typeof c.eligible==='boolean'&&
  Number.isSafeInteger(c.priority)&&Number.isFinite(c.distance2)&&c.distance2>=0
const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&b.every((key,i)=>a[i]===key)

function world(value){
  if(!id(value))return false
  try{
    const [generator,seed,family,revision]=JSON.parse(value)
    return id(generator)&&id(seed)&&seed.length<=80&&family==='world'&&revision===1&&
      value===JSON.stringify([generator,seed,'world',1])
  }catch{return false}
}

function focusOrder(a,b){
  return b.priority-a.priority||a.distance2-b.distance2||(a.role<b.role?-1:a.role>b.role?1:0)
}

// History is persisted as exact signatures. A malformed or foreign saved edge
// cannot authorise a replay or cancel a later prompt.
function validHistory(state,history){
  if(!dataRecord(history))return false
  const edges=Object.keys(history)
  if(edges.length>state.revision||edges.length&&!world(state.planKey))return false
  for(const edge of edges){
    const saved=history[edge]
    if(!id(edge)||typeof saved!=='string')return false
    let row
    try{row=JSON.parse(saved)}catch{return false}
    if(!Array.isArray(row)||row.length!==14||JSON.stringify(row)!==saved)return false
    const [plan,stored,phase,mode,assist,binding,key,actor,hint,bindings,cost,blocked,cue,cancel]=row
    if(plan!==state.planKey||stored!==edge||!['press','exit'].includes(phase)||!modes.includes(mode)||
       !(mode==='assisted'?threshold(assist):assist===null)||![binding,key,actor,hint,cue,cancel].every(id)||
       !shortcuts(bindings)||!bindings.length||!units(cost)||!(blocked===null||reasons.includes(blocked)))return false
    if(phase==='press'?blocked!==null||!bindings.includes(binding):binding!==cancel)return false
  }
  return true
}

function validPrompt(state,history){
  const p=state.activePrompt
  if(!Object.hasOwn(state,'activePrompt'))return !Object.hasOwn(state,'returnFocus')
  if(!dataRecord(p)||!Object.hasOwn(state,'returnFocus')||Object.keys(p).length!==4||
    !['key','actor','cancel','edge'].every(k=>Object.hasOwn(p,k)&&id(p[k]))||
    !Object.hasOwn(history,p.edge)||!world(state.planKey)||typeof history[p.edge]!=='string')return false
  try{
    const record=JSON.parse(history[p.edge])
    return Array.isArray(record)&&record.length===14&&record[0]===state.planKey&&
      record[1]===p.edge&&record[2]==='press'&&record[6]===p.key&&
      record[7]===p.actor&&record[13]===p.cancel
  }catch{return false}
}

export function describeAction(state,input,context){
  const fail=(reason,field,restore=false)=>{
    let next=state
    const active=restore&&state?.activePrompt
    if(restore&&context?.phase==='press'&&plain(state)&&plain(active)&&
      input?.actor===active.actor&&input?.key===active.key&&input?.cancel===active.cancel&&
      context.planKey===state.planKey&&plain(state.acceptedEdges)&&
      !Object.hasOwn(state.acceptedEdges,context.edge)&&validPrompt(state,state.acceptedEdges)&&focus(state.returnFocus)){
      next={...state,focus:state.returnFocus}
      delete next.returnFocus
      delete next.activePrompt
    }
    return {ok:false,next,events:[],reason,receipt:Object.freeze({field})}
  }
  const deny=(reason,field)=>fail(reason,field,true)
  if(!dataRecord(state)||!dataRecord(state.bindings)||!dataRecord(state.settings)||typeof state.settings.muted!=='boolean'||
    !Object.entries(state.bindings).every(([action,keys])=>id(action)&&shortcuts(keys))||
    (Object.hasOwn(state.settings,'textScale')&&(!Number.isFinite(state.settings.textScale)||state.settings.textScale<=0))||
    !Number.isSafeInteger(state.revision)||state.revision<0||!focus(state.focus))
    return fail('invalid_state','state',false)
  if(Object.hasOwn(state,'returnFocus')&&!focus(state.returnFocus))
    return fail('invalid_state','state.returnFocus',false)
  if(!dataRecord(input))return fail('invalid_input','input')
  for(const name of Object.keys(input)){
    if(!fields.includes(name))return fail('unknown_field','input.'+name)
  }
  for(const name of ['key','actor','hint','cue','cancel']){
    if(!Object.hasOwn(input,name)||!id(input[name]))return fail('invalid_id','input.'+name)
  }
  const {key,actor,hint,bindings,cost,blocked,cue,cancel}=input
  if(!shortcuts(bindings)||!bindings.length)return fail('invalid_binding','input.bindings')
  if(!units(cost))return fail('invalid_cost','input.cost')
  if(blocked!==null&&Object.hasOwn(input,'blocked')&&!reasons.includes(blocked))
    return fail('invalid_code','input.blocked')
  if(!dataRecord(context)||!world(context.planKey))return fail('invalid_world','context.planKey')
  const {planKey,mode,layer,capture,remap,edge,phase,binding,candidates}=context
  if(!modes.includes(mode))return fail('invalid_mode','context.mode')
  if(!['press','inspect','exit'].includes(phase))return fail('invalid_phase','context.phase')
  // Validate the shape of every guard before consulting history. A known guard
  // can change since delivery, but malformed values never identify a retry.
  if(!['ready','cancelled','conflict'].includes(remap))return fail('invalid_remap','context.remap')
  if(!['world','hidden'].includes(layer))return fail('invalid_layer','context.layer')
  if(typeof capture!=='boolean')return fail('invalid_capture','context.capture')
  if(!id(binding))return fail('invalid_binding','context.binding')
  if(!id(edge))return fail('invalid_edge','context.edge')
  if(Object.hasOwn(state,'planKey')&&state.planKey!==planKey)return fail('world_conflict','context.planKey')
  const history=Object.hasOwn(state,'acceptedEdges')?state.acceptedEdges:{}
  if(!validHistory(state,history))return fail('invalid_history','state.acceptedEdges',false)
  if(!validPrompt(state,history))return fail('invalid_state','state.activePrompt',false)
  const {assistMs,heldMs}=context
  if((mode==='assisted'||Object.hasOwn(context,'assistMs'))&&!threshold(assistMs))
    return fail('invalid_time','context.assistMs')
  if((mode==='assisted'||Object.hasOwn(context,'heldMs'))&&(!Number.isSafeInteger(heldMs)||heldMs<0))
    return fail('invalid_time','context.heldMs')
  if((phase!=='exit'||Object.hasOwn(context,'candidates'))&&
     (!list(candidates,candidate)||new Set(candidates.map(c=>c.role)).size!==candidates.length))
    return fail('invalid_focus','context.candidates')
  const delivered=phase!=='inspect'&&Object.hasOwn(history,edge)
  const remainingMs=mode==='assisted'&&phase!=='exit'&&!delivered?Math.max(0,assistMs-heldMs):0
  const receipt=Object.freeze({remainingMs,planKey,key,actor,edge,mode,binding,hint,cancel,cost,icon:cue,
    audio:state.settings.muted?null:cue})
  const success=(next=state,events=[])=>({ok:true,next,events,reason:null,receipt})
  const signature=JSON.stringify([planKey,edge,phase,mode,mode==='assisted'?assistMs:null,binding,key,actor,hint,bindings,cost,blocked??null,cue,cancel])
  // An accepted edge belongs to the prior action. Replaying it cannot deny
  // a newer prompt or change its focus, even after remapping or hiding it.
  if(delivered)
    return history[edge]===signature?success():fail('edge_conflict','context.edge',false)
  if(layer!=='world')return deny('hidden_layer','context.layer')
  if(capture)return deny('captured_input','context.capture')
  if(remap!=='ready')return deny(remap==='conflict'?'binding_conflict':'remap_cancelled','context.remap')
  // A key unrelated to cancellation leaves the open prompt intact. In
  // particular, pressing interact again cannot act as the cancel key.
  if(phase==='exit'){
    const active=state.activePrompt
    if(!active)return fail('no_focus','state.activePrompt',false)
    if(key!==active.key)return fail('prompt_conflict','input.key',false)
    if(actor!==active.actor||state.focus!==actor)return fail('prompt_conflict','input.actor',false)
    if(cancel!==active.cancel)return fail('prompt_conflict','input.cancel',false)
    if(binding!==active.cancel)return fail('binding_conflict','context.binding',false)
  }
  if(phase!=='exit'&&(!Object.hasOwn(state.bindings,key)||!same(state.bindings[key],bindings)||!bindings.includes(binding)))
    return deny('binding_conflict','input.bindings')
  const propose=()=>({...state,planKey,revision:state.revision+1,acceptedEdges:{...history,[edge]:signature}})
  if(phase==='exit'){
    if(!Object.hasOwn(state,'returnFocus'))return fail('no_focus','state.returnFocus')
    if(state.revision===Number.MAX_SAFE_INTEGER)return fail('invalid_state','state.revision',false)
    const proposed=propose()
    proposed.focus=state.returnFocus
    delete proposed.returnFocus
    delete proposed.activePrompt
    return success(proposed)
  }
  const first=candidates.filter(c=>c.eligible).sort(focusOrder)[0]
  if(!first||first.actor!==actor)return deny('focus_changed','input.actor')
  if(blocked)return deny(blocked,'input.blocked')
  if(phase==='inspect'||remainingMs)return success()
  if(state.revision===Number.MAX_SAFE_INTEGER)return fail('invalid_state','state.revision',false)
  const proposed=propose()
  proposed.returnFocus=Object.hasOwn(state,'returnFocus')?state.returnFocus:state.focus
  proposed.activePrompt={key,actor,cancel,edge}
  proposed.focus=actor
  return success(proposed,[{key,actor,edge,role:first.role}])
}
