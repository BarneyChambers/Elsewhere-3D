import {schemaChooseRoutine} from './schema.js'
import {repairChooseRoutine} from './repair.js'
import {rangeChooseRoutine} from './range.js'
import {migrateChooseRoutine} from './migrate.js'
import {diagnosticsChooseRoutine} from './diagnostics.js'

const has=(row,key)=>row!=null&&Object.hasOwn(row,key)

// A schema-1 caller without a mode keeps its original contract. Never treat a
// partially tagged request or a streamed binding as an untagged household.
function tagged(state,context){
  return [state,context,context?.clock].some(row=>has(row,'mode')||has(row,'generation'))||
    has(context?.clock,'policy')||has(context?.binding,'generation')||Array.isArray(context?.binding)
}

// A resumed command or a joined batch must restore the same earlier journey
// facts as a direct commit. Validate all requests first. In a batch the
// first accepted command need not be the principal request.
function staged(state,input,context){
  const result=rangeChooseRoutine(state,input,context)
  if(!result.ok||state.history.every(row=>has(row,'journey')))return result
  const first=result.next.history[state.revision]?.receipt.commandId
  const request=first&&first!==context.command.id
    ?context.partitions.flat().find(row=>row.context.command.id===first)
    :{input,context}
  const upgraded=migrateChooseRoutine(state,request.input,request.context)
  if(!upgraded.ok)return upgraded
  if(result.next===state)return result
  const past=upgraded.next.history.slice(0,state.revision)
  const history=past.concat(result.next.history.slice(state.revision))
  return {...result,next:{...result.next,history}}
}

// Choose a single reservation. The host publishes next and events together.
// Plain commits keep the exact envelope consumed by the native pose reader.
// Only a host asking for diagnostics receives the separate decision details.
export function publicChooseRoutine(state,input,context){
  const explain=context?.diagnostics===true
  const ranked=Array.isArray(input)
  const grouped=has(context,'contender')||has(context,'partitions')
  const checkpoint=has(context,'pending')
  if(!ranked&&!grouped&&!checkpoint&&!tagged(state,context)){
    const result=schemaChooseRoutine(state,input,context)
    if(explain&&context?.phase==='inspect'){
      const view=repairChooseRoutine(state,input,context)
      if(!view.ok)return view
      return {...result,record:view.record,repair:view.repair}
    }
    return result.next===state?result:{...result,next:structuredClone(result.next)}
  }

  // A pending command is already selected. Never drop its checkpoint, or
  // let diagnostics skip a contested reservation or a partition validation.
  if(grouped||checkpoint){
    if(ranked||explain)return {ok:false,next:state,events:[],reason:'invalid_context',receipt:{field:'context'}}
    return staged(state,input,context)
  }
  if(explain)return diagnosticsChooseRoutine(state,input,context)
  if(!ranked&&context?.phase==='inspect')return staged(state,input,context)
  return migrateChooseRoutine(state,input,context)
}
