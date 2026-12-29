import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {receiveRestoreLedger} from './receive.js'

function fields(record,keys){
  if(!record||typeof record!=='object'||Object.getPrototypeOf(record)!==Object.prototype||
    Reflect.ownKeys(record).length!==keys.length)return false
  return keys.every(key=>{
    const item=Object.getOwnPropertyDescriptor(record,key)
    return item?.enumerable&&Object.hasOwn(item,'value')
  })
}

// Anchor comes from reopening the original native backup. Storage supplies
// the checkpoint and ID context separately from an optional host result.
// A delayed receipt names its own command, not the slot to open.
export function bindRestoreLedger(state,frame,anchor){
  const refuse=(reason,field,recover=false)=>({
    ok:false,next:state,events:[],reason,
    receipt:Object.freeze(recover?{field,recovery:'open_pinned_version',alternative:'migrate_explicit_copy'}:
      {field,recovery:'preserve_original'}),published:null,staged:false
  })
  if(!fields(anchor,['seed','lead','baseDigest'])||typeof anchor.seed!=='string'||
    typeof anchor.lead!=='string'||!anchor.lead||typeof anchor.baseDigest!=='string'||
    !/^[0-9a-f]{64}$/.test(anchor.baseDigest))return refuse('missing_base','anchor')
  const host=frame&&typeof frame==='object'&&Object.getOwnPropertyDescriptor(frame,'mode')?.value==='host'
  if(!fields(frame,host?['mode','input','context','result']:['mode','input','context'])||
      !host&&frame.mode!=='local')return refuse('invalid_frame','frame')
  const {input,context}=frame
  // The owner binds its crew reply to one native export. Strip only this
  // explicitly checked extension before validating the full pure transition.
  const proof=host&&fields(frame.result,['ok','next','events','reason','receipt','nativeDigest'])
  let result=host&&frame.result,nativeDigest
  if(proof){
    const {nativeDigest:digest,...transition}=result
    if(typeof digest!=='string'||!/^[a-f0-9]{64}$/.test(digest))return refuse('result_mismatch','result.nativeDigest')
    nativeDigest=digest
    result=transition
  }
  const checked=host?receiveRestoreLedger(state,input,context,result):
    receiveRestoreLedger(state,input,context)
  if(!checked.ok)return {...checked,published:null,staged:false}
  if(host&&proof!==(checked.next.slots[checked.next.active].shared.role==='crew-pack'))
    return refuse('result_mismatch','result.nativeDigest')
  if(context.generator!==GENERATOR_ID||context.base.world!==JSON.stringify([GENERATOR_ID,anchor.seed,'world',1]))
    return refuse('foreign_world','context.base.world',true)
  if(context.lead!==anchor.lead)return refuse('wrong_lead','context.lead')
  if(context.baseDigest!==anchor.baseDigest)return refuse('base_mismatch','context.baseDigest',true)
  // This reader cannot commit a marker. Even a valid proposal must be
  // reopened under the storage owner's published marker before importing.
  return {...checked,...proof&&{nativeDigest},published:state.active,staged:checked.next!==state}
}
