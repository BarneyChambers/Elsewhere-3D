import {GENERATOR_ID} from '../../Elsewhere/src/revision.js'
import {bindDescribeAction} from '../world-depth/input/client/bind.js'

// Keep the last request with the owner's accepted edge dictionary. Neither
// saving nor reopening publishes the original event a second time.
const world=g=>JSON.stringify([GENERATOR_ID,g.seed,'world',1])
const own=Object.hasOwn
const edge=(phase,n,actor)=>phase+'/'+(n?n+'/':'')+actor
const closed=(row,names)=>row&&typeof row==='object'&&!Array.isArray(row)&&
  Object.keys(row).length===names.length&&names.every(name=>own(row,name))
function validRequest(input,c){
  if(!closed(input,['key','actor','hint','bindings','cost','cue','cancel'])||
    input.key!=='use'||input.cost!==0||!['helm','transit'].includes(input.hint)||
    input.cue!==(input.hint==='helm'?'splash':'train'))return false
  const fields=['mode','phase','layer','capture','remap','candidates','role','binding','planKey','edge','requestId','generation']
  if(c.mode==='assisted')fields.push('assistMs','heldMs')
  if(!closed(c,fields)||c.phase!=='press'||c.layer!=='world'||c.capture!==false||
    c.remap!=='ready'||c.requestId%2||c.edge!==edge('press',c.requestId,input.actor))return false
  return c.candidates.every(v=>{
    if(!closed(v,['actor','role','eligible','priority','distance2']))return false
    if(input.hint==='transit'||v.actor.startsWith('boat/launch/'))return v.actor===v.role
    if(v.role===v.actor)return v.actor.startsWith('boat/')&&v.actor.length>5
    return v.actor.startsWith('boat/'+v.role+'/')
  })
}
function same(a,b){
  if(a===b)return true
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false
  const keys=Object.keys(a)
  return keys.length===Object.keys(b).length&&keys.every(k=>own(b,k)&&same(a[k],b[k]))
}

export function dockPacket(g,settings,focus,input,request){
  const previous=g.dockInput?.state
  const planKey=world(g),requestId=previous?.revision??0
  const state={...previous,planKey,revision:requestId,focus,
    settings:{muted:settings.mute},bindings:{use:input.bindings.slice()}}
  const context={...request,planKey,edge:edge(request.phase,requestId,input.actor),requestId,generation:g.nonce}
  return {state,input,context}
}

export function dockRequest(g,settings,focus,input,request){
  const {state,context}=dockPacket(g,settings,focus,input,request)
  const result=bindDescribeAction(state,input,context)
  return {result,input,context}
}

// Compare live request values without asking the owner to select again.
// Equivalent candidates can arrive in a different sector visitation order.
export function sameDockPacket(prior,current){
  if(!current||!same(prior.state,current.state)||!same(prior.input,current.input))return false
  const {candidates:before,...a}=prior.context,{candidates:now,...b}=current.context
  if(!same(a,b)||before.length!==now.length)return false
  const roles=new Map(before.map(row=>[row.role,row]))
  for(const row of now)if(!same(roles.get(row.role),row)||!roles.delete(row.role))return false
  return !roles.size
}

function exit(row){
  const {state,input,context}=row
  const result=bindDescribeAction(state,input,{...context,phase:'exit',binding:input.cancel,
    edge:edge('exit',state.revision,input.actor),requestId:state.revision})
  if(result.ok&&!result.events.length)return {...row,state:result.next}
}

export function finishDockInput(g){
  if(!g.dockInput?.state.activePrompt)return
  const closed=exit(g.dockInput)
  if(closed)g.dockInput=closed
}

// Check the actual retained acknowledgement, including its original binding,
// eligibility and timing. Replaying the same edge must be read-only even
// when the boat has since moved, or the player has changed their keys.
export function replayDockInput(g){
  const row=g.dockInput
  if(!row)return
  const {state,input,context,receipt}=row
  if(!validRequest(input,context)||context.generation!==g.nonce||context.planKey!==world(g)||
     state.revision!==Object.keys(state.acceptedEdges).length||
     !own(state.acceptedEdges,context.edge))return
  const retry=bindDescribeAction(state,input,context)
  if(retry.ok&&retry.next===state&&!retry.events.length&&same(retry.receipt,receipt))return retry
}

// A damaged prompt must never turn an ordinary checkpoint into permission
// to board. Reconstruct just the latest press and optional exit through the
// real owner. Older edges are checked by the same contract's history reader.
export function validDockInput(s){
  if(!own(s,'dockInput'))return true
  try{
    const row=s.dockInput,{state,input,context}=row
    if(s.mode!=='explore'||!replayDockInput(s)||
      (state.activePrompt&&(input.hint!=='helm'||input.actor!==s.helm)))return false
    const before={...state.acceptedEdges}
    delete before[context.edge]
    if(!state.activePrompt)delete before[edge('exit',context.requestId+1,input.actor)]
    if(Object.keys(before).length!==context.requestId)return false
    const prior={planKey:world(s),revision:context.requestId,bindings:{use:input.bindings},
      settings:{muted:state.settings.muted},focus:state.activePrompt?state.returnFocus:state.focus}
    if(context.requestId)prior.acceptedEdges=before
    const press=bindDescribeAction(prior,input,context)
    if(!press.ok||press.events.length!==1)return false
    const active={state:press.next,input,context,receipt:press.receipt}
    return same(state.activePrompt?active:exit(active),row)
  }catch{return false}
}

export function snapshotDockInput(g,s){
  if(!g.dockInput||g.serverReplica||g.coopWorld)return
  if(!replayDockInput(g))throw Error('The original boarding receipt could not be verified.')
  s.dockInput=structuredClone(g.dockInput)
}
