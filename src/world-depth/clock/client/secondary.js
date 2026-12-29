// Read-only journal consumer of intentAdvanceCalendar. The caller supplies
// the accepted checkpoint and typed intent outcome, never a wire packet.
// Only the intent owner verifies packets and publishes commands and effects.
function journal(state) {
  const latest=state.history.at(-1)?.receipt
  return {
    mode:state.mode,
    policy:state.policy,
    session:state.session,
    tick:state.tick,
    gameMs:state.gameMs,
    sequence:state.sequence,
    revision:state.revision,
    cursor:state.cursor,
    commandId:latest?.commandId??null,
    phase:latest?.phase??null,
    paused:latest?.paused??null,
    local:latest?{...latest.local}:null,
    settled:latest?latest.settled.map(item=>({...item})):[],
    reconcile:latest?[...latest.reconcile]:[]
  }
}

// The accepted save bounds comparison. JSON round trips may reorder keys
// and detach every row, including the receipt of a historical command.
function same(expected,actual) {
  if(expected===null||typeof expected!=='object')return Object.is(expected,actual)
  if(actual===null||typeof actual!=='object')return false
  const array=Array.isArray(expected)
  if(array!==Array.isArray(actual)||array&&expected.length!==actual.length)return false
  const keys=Object.keys(expected)
  if(Reflect.ownKeys(actual).length!==keys.length+(array?1:0))return false
  return keys.every(key=>{
    const entry=Object.getOwnPropertyDescriptor(actual,key)
    return entry?.enumerable&&Object.hasOwn(entry,'value')&&same(expected[key],entry.value)
  })
}

function revision(value) {
  if(Number.isSafeInteger(value)&&value>=0)return BigInt(value)
  if(typeof value!=='string'||!/^[1-9][0-9]{15,19}$/.test(value))return null
  const n=BigInt(value)
  return n>BigInt(Number.MAX_SAFE_INTEGER)&&n<(1n<<64n)?n:null
}

const identity=['schema','planKey','target','role','epoch','owner','actor','payer',
  'mode','session','policy','limit']

export function secondaryAdvanceCalendar(state,result) {
  const refuse=(reason,field)=>({ok:false,reason,field,value:journal(state)})
  const show=checkpoint=>({ok:true,reason:null,field:null,value:journal(checkpoint)})
  if(!result?.ok) {
    return refuse(result?.reason??'invalid_result',result?.receipt?.field??'result')
  }
  if(result.request)return show(state)
  const {next,receipt,events}=result
  if(!next||identity.some(key=>next[key]!==state[key])||!same(state.schedule,next.schedule)) {
    return refuse('checkpoint_mismatch','result.next')
  }
  const current=revision(state.revision)
  const proposed=revision(next.revision)
  if(current===null||proposed===null||proposed<current||proposed>current+1n) {
    return refuse('stale_revision','result.next.revision')
  }
  const issued=revision(receipt?.revision)
  if(issued===null||issued>proposed) {
    return refuse('receipt_mismatch','result.receipt.revision')
  }
  if(proposed===current) {
    // A retry returns the whole current checkpoint, even when its receipt
    // belongs to an older command. Never project the old receipt as current.
    if(!same(state,next)||!Array.isArray(events)||events.length) {
      return refuse('checkpoint_mismatch','result.next')
    }
    const row=state.history.find(item=>item.receipt.revision===receipt.revision)
    if(row) {
      if(!same(row.receipt,receipt))return refuse('receipt_mismatch','result.receipt')
    }else {
      // The trusted intent owner can verify a retired row through receiptFor.
      // Such a row must precede or end at the compacted checkpoint.
      if(!Object.hasOwn(state.start,'cursor')||issued>revision(state.start.revision)||
        receipt.planKey!==state.planKey||receipt.grant?.target!==state.target) {
        return refuse('receipt_mismatch','result.receipt.revision')
      }
    }
    return show(state)
  }
  if(issued!==proposed)return refuse('receipt_mismatch','result.receipt.revision')
  const history=next.history
  const row=Array.isArray(history)?history.at(-1):null
  if(!row||row.command?.revision!==state.revision||row.command.id!==receipt.commandId||
    !same(row.receipt,receipt))return refuse('receipt_mismatch','result.receipt')
  const retained=state.history.length===8?state.history.slice(1):state.history
  if(!same(retained,history.slice(0,-1))||
    state.history.length<8&&!same(state.start,next.start)||
    state.history.length===8&&next.start?.revision!==state.history[0].receipt.revision) {
    return refuse('checkpoint_mismatch','result.next')
  }
  for(const key of ['tick','gameMs','sequence','revision','cursor']) {
    if(receipt[key]!==next[key])return refuse('receipt_mismatch','result.receipt.'+key)
  }
  return show(next)
}
