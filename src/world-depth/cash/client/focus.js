import {secondaryPostLedger} from './secondary.js'

const own=Object.hasOwn
const id=value=>typeof value==='string'&&value.length>0
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&
  [Object.getPrototypeOf({}),null].includes(Object.getPrototypeOf(value))

function data(row,key) {
  const descriptor=Object.getOwnPropertyDescriptor(row,key)
  return descriptor?.enumerable&&own(descriptor,'value')
}

function fields(row,allowed,required=[]) {
  return record(row)&&required.every(key=>own(row,key))&&
    Reflect.ownKeys(row).every(key=>allowed.includes(key)&&data(row,key))
}

// A complete list is necessary to distinguish a removed entry from a
// malformed refresh. Labels and positions never participate in identity.
function resolve(list) {
  if(!fields(list,['parent','selected','items'],['parent'])||!id(list.parent))return {error:'list'}
  const {parent,selected,items}=list
  if(!own(list,'selected')||!id(selected))return {error:'list.selected'}
  if(!own(list,'items')||!Array.isArray(items)||Object.getPrototypeOf(items)!==Object.getPrototypeOf([])||
    Reflect.ownKeys(items).length!==items.length+1)return {error:'list.items'}
  let index=-1
  const seen=[parent]
  for(let i=0;i<items.length;i++){
    if(!data(items,i))return {error:'list.items'}
    const row=items[i]
    if(!fields(row,['id','label','location'],['id'])||!id(row.id)||seen.includes(row.id)||
      Object.values(row).some(value=>typeof value!=='string'))return {error:'list.items'}
    seen.push(row.id)
    if(row.id===selected)index=i
  }
  const removed=index===-1&&selected!==parent
  return {focus:Object.freeze({parent,id:index<0?parent:selected,index,
    explanation:removed?'selected_item_removed':null})}
}

// Check the command itself even on a fresh dispatch or a receipt lookup.
// Leave malformed IDs and itemless payments to the CASH validator. Inspect
// data descriptors so an invalid accessor cannot run during this check.
function itemConflict(command,selected) {
  if(!command||typeof command!=='object'||Array.isArray(command))return false
  const item=Object.getOwnPropertyDescriptor(command,'item')
  return item?.enumerable&&own(item,'value')&&id(item.value)&&item.value!==selected
}

// intentPostLedger creates a fresh packet, including a fresh retry flag.
// Freeze only this new command, never the caller's snapshot or options.
function bind(packet,focus) {
  Object.freeze(packet.input)
  Object.freeze(packet.pair)
  return Object.freeze({parent:focus.parent,id:focus.id,packet:Object.freeze(packet)})
}

/**
 * Supply the full list {parent,selected,items}. A row has a durable string
 * id and optional label and location. Use null input and null context with
 * no options for a display refresh. The index is for presentation only.
 *
 * Persist the pending envelope separately from the ledger before sending.
 * A refresh never consumes it. Keep the original envelope on failure and
 * replace it with the returned envelope on retry. A missing selection can
 * display its parent but cannot dispatch or consume the old transaction.
 * Reconcile a detached reply with the original host request and packet.
 * Publish the accepted next, journal and events together.
 */
export function focusPostLedger(state,input,context,list,options={}) {
  const {focus=null,error}=resolve(list)
  const fail=(reason,field)=>({ok:false,next:state,events:[],reason,receipt:{field},focus})
  if(error)return fail('invalid_list',error)
  if(!fields(options,['pending','packet','retry']))return fail('invalid_options','options')
  if(input===null&&context===null&&!Object.keys(options).length)
    return {ok:true,next:state,events:[],reason:null,receipt:{status:'refresh'},focus}
  if(focus.explanation)return fail('selection_removed','list.selected')
  if(focus.index<0)return fail('parent_selected','list.selected')
  const pending=own(options,'pending')?options.pending??null:null
  if(pending!==null){
    const keys=['parent','id','packet']
    if(!fields(pending,keys,keys)||!id(pending.parent)||!id(pending.id)||
      !record(pending.packet))return fail('invalid_pending','pending')
    if(pending.parent!==focus.parent)return fail('selection_conflict','pending.parent')
    if(pending.id!==focus.id)return fail('selection_conflict','pending.id')
  }
  if(itemConflict(input,focus.id))return fail('selection_conflict','input.item')
  if(pending!==null&&data(pending.packet,'input')&&itemConflict(pending.packet.input,focus.id))
    return fail('selection_conflict','pending.packet.input.item')
  const result=secondaryPostLedger(state,input,context,{...options,pending:pending?.packet??null})
  if(!own(result,'pending'))return {...result,focus}
  return {...result,focus,pending:bind(result.pending,focus)}
}
