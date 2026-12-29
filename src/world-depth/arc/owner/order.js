import {evaluateMoveChapter} from './evaluate.js'

// The host may submit a group of decisions for the same household, clock,
// route and expected revision. Each alternative declares its own command ID,
// payload and priority. All other authority and identity fields stay fixed.
// Higher integers win. Distinct IDs give a total order without a random draw.
const own=Object.hasOwn
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&
  [Object.getPrototypeOf({}),null].includes(Object.getPrototypeOf(x))

function data(row,key) {
  const d=Object.getOwnPropertyDescriptor(row,key)
  return !!d?.enumerable&&own(d,'value')
}

function shape(row,keys) {
  return plain(row)&&Reflect.ownKeys(row).length===keys.length&&keys.every(k=>data(row,k))
}

function compare(a,b) {
  if(a.priority!==b.priority)return a.priority>b.priority?-1:1
  return a.id<b.id?-1:a.id>b.id?1:0
}

function refusal(state,reason,field,previous,publicReturn) {
  const receipt=Object.freeze({field,previous,publicReturn})
  return Object.freeze({ok:false,next:state,events:Object.freeze([]),reason,receipt})
}

// Only graph eligibility can eliminate a well-formed live candidate.
const ineligible=Object.freeze([
  'locked','visit_closed','no_lock','invalid_transition','wrong_lead',
  'missing_predecessor','missing_destination','inaccessible_destination'
])

// An input error can precede command validation in the contract. Only read
// a complete data envelope when arranging such candidates for validation.
function sortableEnvelope(context) {
  if(!shape(context,['actor','payer','owner','epoch','authority','phase','pair','clock','route','command']))return false
  const command=context.command
  const keys=['id','actor','payer','world','kind','target','revision','payload']
  if(plain(command)&&own(command,'tick'))keys.push('tick')
  return shape(command,keys)&&typeof command.id==='string'&&command.id.length>0&&
    Number.isSafeInteger(command.revision)&&command.revision>=0
}

/**
 * Keep the ordinary three-argument operation intact. The optional fourth
 * argument is {priority,alternatives:[{id,priority,input}]}. The primary
 * command participates in exactly the same ordering as the alternatives.
 * Never alter ordered fact or contact snapshots to manufacture eligibility.
 * A published winner retains its original receipt on a valid group retry.
 */
export function orderMoveChapter(state,input,context,order) {
  const primary=evaluateMoveChapter(state,input,context)
  if(order===undefined)return primary

  // The evaluator checks state, route and history before checking input.
  // Keep malformed inputs in the ordered pass so that multiple bad payloads
  // have the same refusal precedence whichever command was supplied first.
  const inputFailure=!primary.ok&&(primary.receipt.field==='input'||primary.receipt.field.startsWith('input.'))
  const deferred=inputFailure||primary.reason==='id_conflict'||primary.reason==='payload_mismatch'
  if(deferred&&!sortableEnvelope(context))return primary
  const stale=primary.reason==='stale_revision'&&context.command.revision<state.revision
  if(!primary.ok&&!deferred&&!stale&&!ineligible.includes(primary.reason))return primary
  const previous=state.history.at(-1)?.receipt??null
  const fail=(reason,field)=>refusal(state,reason,field,
    previous===null?null:JSON.parse(JSON.stringify(previous)),state.publicReturn)
  if(!shape(order,['priority','alternatives'])||!Number.isSafeInteger(order.priority))
    return fail('invalid_priority','order.priority')
  const alternatives=order.alternatives
  if(!Array.isArray(alternatives)||Object.getPrototypeOf(alternatives)!==Object.getPrototypeOf([])||
    Reflect.ownKeys(alternatives).length!==alternatives.length+1)
    return fail('invalid_candidates','order.alternatives')
  const rows=[{id:context.command.id,priority:order.priority,input,primary:true}]
  for(let i=0;i<alternatives.length;i++) {
    if(!data(alternatives,i))return fail('invalid_candidates','order.alternatives')
    const row=alternatives[i]
    if(!shape(row,['id','priority','input'])||typeof row.id!=='string'||!row.id.length)
      return fail('invalid_candidate','order.alternatives')
    if(!Number.isSafeInteger(row.priority))return fail('invalid_priority','order.alternatives.priority')
    rows.push({id:row.id,priority:row.priority,input:row.input,primary:false})
  }
  rows.sort(compare)
  const ids=rows.map(row=>row.id).sort()
  if(ids.some((id,i)=>i>0&&id===ids[i-1]))return fail('duplicate_candidate','order.alternatives.id')

  const revision=context.command.revision
  const published=state.history[revision]
  let firstFailure=null,winner=null
  for(const row of rows) {
    // Reuse the original primary result so its supplied payload cannot be
    // silently repaired. Alternatives inherit the same validated host fields.
    const command={...context.command,id:row.id,payload:row.input}
    const result=row.primary?primary:evaluateMoveChapter(state,row.input,{...context,command})
    if(published) {
      // A losing command has no published row at this revision. The contract
      // reports stale_revision only after checking its structure and payload.
      // All other refusals, including a conflicting saved ID, fail the group.
      if(!result.ok) {
        if(result.reason!=='stale_revision')return result
        firstFailure??=result
      } else if(row.id===published.id)winner=result
      continue
    }
    if(!result.ok) {
      if(!ineligible.includes(result.reason))return result
      firstFailure??=result
    } else if(!winner)winner=result
  }
  return winner??firstFailure
}

Object.defineProperty(orderMoveChapter,'graph',{
  value:evaluateMoveChapter.graph,enumerable:true
})
