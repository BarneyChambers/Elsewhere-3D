import {secondaryPostLedger} from './secondary.js'

const own=Object.hasOwn
const id=x=>typeof x==='string'&&x.length>0
const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&
  [Object.prototype,null].includes(Object.getPrototypeOf(x))

function data(row,key) {
  const descriptor=Object.getOwnPropertyDescriptor(row,key)
  return descriptor?.enumerable&&own(descriptor,'value')
}

function fields(row,allowed) {
  return record(row)&&Reflect.ownKeys(row).every(k=>allowed.includes(k)&&data(row,k))
}

function resolve(list) {
  if(!fields(list,['parent','selected','items'])||!id(list.parent))return {error:'list'}
  const {parent,selected,items}=list
  if(!id(selected))return {error:'list.selected'}
  if(!Array.isArray(items)||Object.getPrototypeOf(items)!==Array.prototype||
    Reflect.ownKeys(items).length!==items.length+1)return {error:'list.items'}
  let index=-1
  const seen=new Set([parent])
  for(let i=0;i<items.length;i++){
    if(!data(items,i))return {error:'list.items'}
    const row=items[i]
    if(!fields(row,['id','label','location'])||!id(row.id)||seen.has(row.id)||
      Object.values(row).some(value=>typeof value!=='string'))return {error:'list.items'}
    seen.add(row.id)
    if(row.id===selected)index=i
  }
  const removed=index===-1&&selected!==parent
  return {focus:Object.freeze({parent,id:index<0?parent:selected,index,
    explanation:removed?'selected_item_removed':null})}
}

// intentPostLedger creates a fresh packet, including a new copy on retry.
// The new retried flag must replace its former value in the host record.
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
 * Use the normal secondaryPostLedger options with its pending command
 * enclosed as {parent,id,packet}. Store that envelope before sending. Keep
 * the original record on failure. A missing row returns to its parent with
 * an explanation and cannot forward an outstanding command. Reconcile a
 * detached receipt separately with the original host request and packet.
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
  const pending=options.pending??null
  if(pending!==null){
    if(!fields(pending,['parent','id','packet'])||!id(pending.parent)||!id(pending.id)||
      !record(pending.packet))return fail('invalid_pending','pending')
    if(pending.parent!==focus.parent)return fail('selection_conflict','pending.parent')
    if(pending.id!==focus.id)return fail('selection_conflict','pending.id')
  }
  const result=secondaryPostLedger(state,input,context,{...options,pending:pending?.packet??null})
  if(!own(result,'pending'))return {...result,focus}
  return {...result,focus,pending:bind(result.pending,focus)}
}
