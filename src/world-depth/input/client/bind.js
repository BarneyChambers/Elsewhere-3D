import {describeAction} from '../contract.js'
import {scopedActionRequest} from '../owner/eligible.js'
import {evaluateDescribeAction} from '../owner/evaluate.js'
import {readDescribeAction} from '../owner/read.js'
import {receiveDescribeAction} from './receive.js'

// Route by the offered action first. Missing scene data is a refusal
// within this route, never permission to interact through another one.
// A late input can outlive the game on return to the title screen.
export function ownsBoardingInput(g,offer){
  return (offer?.action==='transit'||offer?.action==='helm')&&g?.mode==='explore'&&!g.helm&&
    !g.serverReplica&&!g.trafficReplica&&!g.metroParty&&!g.coopWorld
}

// A local owner answers the same request as a remote one. Only omission
// selects the local path. A missing explicit reply is never a local grant.
// The binding owner and decoder are fixed imports, never caller callbacks.
export function bindDescribeAction(state,input,context){
  if(!context||typeof context!=='object'||Array.isArray(context)||
    ![Object.prototype,null].includes(Object.getPrototypeOf(context))||
    !Reflect.ownKeys(context).every(k=>{
      const field=Object.getOwnPropertyDescriptor(context,k)
      return typeof k==='string'&&field.enumerable&&Object.hasOwn(field,'value')
    }))return receiveDescribeAction(state,input,null)
  const {requestId,generation,role,reply,...request}=context
  const answer=Object.hasOwn(context,'reply')?reply:{
    id:requestId,generation,role,schema:1,planKey:request.planKey,
    data:evaluateDescribeAction(state,input,scopedActionRequest(input,request))
  }
  const checked=receiveDescribeAction(state,input,{...context,reply:answer,describeAction})
  if(!checked.ok)return checked
  // Never expose an unchecked display label alongside an accepted event.
  // In particular a stale or ambiguous actor must not become a map hint.
  const read=readDescribeAction(state,input,request)
  return read.ok?{...checked,record:read.record}:read
}
