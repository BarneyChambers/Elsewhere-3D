import {visibilityMoveChapter} from './visibility.js'
import {moveChapter} from '../contract.js'

function valueOf(record,key) {
  if(record===null||typeof record!=='object')return undefined
  const field=Object.getOwnPropertyDescriptor(record,key)
  return field?.enumerable&&Object.hasOwn(field,'value')?field.value:undefined
}

function record(value) {
  return value!==null&&typeof value==='object'&&!Array.isArray(value)&&
    [Object.getPrototypeOf({}),null].includes(Object.getPrototypeOf(value))
}

function fields(value,keys) {
  return record(value)&&Reflect.ownKeys(value).length===keys.length&&
    keys.every(key=>valueOf(value,key)!==undefined)
}

// Client frames are JSON data. Check descriptors before looking at nested
// values, including the host snapshot used to reconstruct an old receipt.
function portable(value,path=[]) {
  if(value===null||typeof value==='string'||typeof value==='boolean')return true
  if(typeof value==='number')return Number.isFinite(value)
  if(typeof value!=='object'||path.length>=32||path.includes(value))return false
  const array=Array.isArray(value)
  if(array?Object.getPrototypeOf(value)!==Object.getPrototypeOf([]):!record(value))return false
  const keys=Reflect.ownKeys(value)
  if(array&&keys.length!==value.length+1)return false
  path.push(value)
  for(const key of keys) {
    if(array&&key==='length')continue
    if(typeof key!=='string'||array&&(!/^(0|[1-9][0-9]*)$/.test(key)||Number(key)>=value.length)||
      !portable(valueOf(value,key),path))return false
  }
  path.pop()
  return true
}

// Compare the entire issued request, including the settled clock and route.
// Two offers can share a revision. A sequence number alone cannot distinguish
// them, and an old wire reply must never replace the host's selected intent.
function same(a,b) {
  if(a===b)return true
  if(a===null||b===null||typeof a!=='object'||typeof b!=='object'||
    Array.isArray(a)!==Array.isArray(b))return false
  const keys=Object.keys(a)
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]))
}

function empty(status,reason=null,field=null,paint=false) {
  return {status,paint,ok:false,reason,receipt:{field},events:[],shared:null,local:null}
}

function closed() {
  return {...empty('rejected','unavailable','chapter'),local:{
    message:'The chapter change could not be confirmed.',action:'reopen',label:'Reopen the last confirmed save'
  }}
}

// The renderer owns these frame counters. Sample at most once per group of
// four frames while waiting. No clock or cadence participates in settlement.
function repaint(sample) {
  if(!fields(sample,['frame','last']))return false
  const {frame,last}=sample
  if(!Number.isSafeInteger(frame)||frame<0)return false
  return last===null||Number.isSafeInteger(last)&&last>=0&&Math.floor(frame/4)>Math.floor(last/4)
}

function project(game,arcFrame) {
  const host={arc:valueOf(game,'arc'),seed:valueOf(game,'seed'),mode:valueOf(game,'mode'),
    savedGenerator:valueOf(game,'savedGenerator'),arcFrame}
  if(Object.hasOwn(game,'household'))host.household=valueOf(game,'household')
  if(Object.hasOwn(game,'refusal'))host.refusal=valueOf(game,'refusal')
  return visibilityMoveChapter(host)
}

/**
 * The host owns game.arc and the latest selected game.arcFrame {input,context}.
 * Keep that selection separate from asynchronous delivery {input,context,result}.
 * A complete inline arcFrame is also accepted for synchronous consumers.
 * On a new selection replace the pending request as a unit. On superseded,
 * discard the update and retain the current selection and visible view.
 * Only the host can publish the validated private result and events together.
 * A reload reissues the saved request against the saved checkpoint. Published
 * IDs acknowledge their original receipts without re-opening links or scenes.
 */
export function progressMoveChapter(game,delivery=null,sample=null) {
  const state=valueOf(game,'arc')
  if(state==null) {
    if(game&&Object.hasOwn(game,'arc')&&state===undefined)return closed()
    return {status:'idle',paint:false,...visibilityMoveChapter({})}
  }
  const selected=valueOf(game,'arcFrame')
  if(selected==null) {
    if(Object.hasOwn(game,'arcFrame')&&selected===undefined)return closed()
    return delivery===null?empty('idle'):empty('superseded','superseded','chapter')
  }
  const inline=fields(selected,['input','context','result'])
  if(!inline&&!fields(selected,['input','context']))return closed()
  const {input,context}=selected
  if(!portable(state)||!portable(input)||!portable(context)||!record(state)||
    !record(context)||context.phase!=='commit'||!record(context.command))return closed()
  if(Object.hasOwn(game,'refusal')&&valueOf(game,'refusal')===undefined)return closed()
  const frame=delivery===null&&inline?selected:delivery
  const stale=()=>empty('superseded','superseded','chapter')
  if(frame!==null) {
    if(!fields(frame,['input','context','result'])||!portable(frame))return closed()
    if(!same(input,frame.input)||!same(context,frame.context))return stale()
  }
  const expected=moveChapter(state,input,context)
  if(expected.reason==='stale_revision')return stale()
  // A delayed original success still contains the former next and effects.
  // After publication only an actual effect-free replay can be acknowledged.
  const historical=expected.ok&&expected.next===state&&expected.receipt.action!=='resume'
  if(historical&&frame!==null&&!same(expected,frame.result))return stale()
  if(frame===null) {
    // Validate selection and checkpoint through the same visibility boundary
    // before offering pending work. Never expose a speculative success.
    const check=project(game,{input,context,result:expected})
    if(!check.ok&&check.reason==='unavailable')return {status:'rejected',paint:false,...check}
    return empty('pending',null,null,repaint(sample))
  }
  const view=project(game,{input,context,result:frame.result})
  return {status:view.ok?'resolved':'rejected',paint:false,...view}
}
