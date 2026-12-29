import {secondaryMoveChapter} from './secondary.js'

const own=Object.hasOwn
const id=value=>typeof value==='string'&&value.length>0
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&
  [Object.getPrototypeOf({}),null].includes(Object.getPrototypeOf(value))

function data(value,key) {
  const d=Object.getOwnPropertyDescriptor(value,key)
  return !!d?.enumerable&&own(d,'value')
}

function shape(value,keys) {
  return record(value)&&Reflect.ownKeys(value).length===keys.length&&keys.every(k=>data(value,k))
}

// Presentation is disposable. Neither a translated label nor a regenerated
// site or list offset participates in selection or command identity.
function item(row) {
  if(!record(row)||!data(row,'id')||!id(row.id))return false
  for(const key of Reflect.ownKeys(row)) {
    if(!['id','label','location'].includes(key)||!data(row,key)||typeof row[key]!=='string')return false
  }
  return true
}

function reconcile(list) {
  if(!shape(list,['parent','selected','items'])||!id(list.parent))return {error:'list'}
  const {parent,selected,items}=list
  if(!id(selected))return {error:'list.selected'}
  if(!Array.isArray(items)||Object.getPrototypeOf(items)!==Object.getPrototypeOf([])||
    Reflect.ownKeys(items).length!==items.length+1)return {error:'list.items'}
  const seen=Object.create(null)
  let index=-1
  for(let i=0;i<items.length;i++) {
    if(!data(items,i)||!item(items[i]))return {error:'list.items'}
    const key=items[i].id
    if(key===parent||own(seen,key))return {error:'list.items'}
    seen[key]=true
    if(key===selected)index=i
  }
  const removed=index===-1&&selected!==parent
  const focus=Object.freeze({parent,id:index===-1?parent:selected,index,
    explanation:removed?'selected_item_removed':null})
  return {focus,removed}
}

function refusal(state,view,focus,reason,field) {
  return Object.freeze({ok:false,next:state,events:Object.freeze([]),reason,
    receipt:Object.freeze({field}),view,focus})
}

function refresh(state,view,focus) {
  return Object.freeze({ok:true,next:state,events:Object.freeze([]),reason:null,
    receipt:Object.freeze({status:'refresh'}),view,focus})
}

// The transport packet remains owned by intentMoveChapter. Only its issuing
// row may present it again. An untrusted restored packet is checked by that
// owner against the complete trusted host request before it can be used.
function wrap(result,focus,pending) {
  if(!own(result,'pending'))return Object.freeze({...result,focus})
  const bound=pending===null?Object.freeze({parent:focus.parent,id:focus.id,packet:result.pending}):pending
  return Object.freeze({...result,pending:bound,focus})
}

/**
 * The first six arguments follow secondaryMoveChapter, with its pending
 * packet wrapped as {parent,id,packet}. Keep this envelope in the host's
 * outstanding request record, separate from the ARC save and displayed view.
 * list is {parent,selected,items} with durable string IDs. Each item has id
 * and optional string label and location. Supply the complete current list,
 * including entries outside the visible window. Parent is a distinct entry.
 *
 * Use null choice and null context for a read-only display refresh with no
 * transport. A null list on that path leaves legacy resume untouched. For
 * an outstanding request refresh with its original choice, context and
 * envelope. The focus index is for display only. A removed selection returns
 * the parent with an explanation and no command. Never submit a parent as a
 * substitute. Retain the original host record separately for reconciliation.
 *
 * Publish next, events, view and focus together after owner acceptance.
 * The five resume destinations come exclusively from the secondary owner.
 * Discard an unpublished result and reopen the original snapshot and bound
 * request to retry. Published retries read history without repeating effects.
 */
export function focusMoveChapter(state,choice,context,pending=null,response=undefined,previous=null,list=null) {
  const idle=choice===null&&context===null&&pending===null&&response===undefined
  if(list===null&&idle)return refresh(state,previous,null)
  const checked=reconcile(list)
  if(checked.error)return refusal(state,previous,null,'invalid_list',checked.error)
  const {focus,removed}=checked
  const fail=(reason,field)=>refusal(state,previous,focus,reason,field)
  if(idle)return refresh(state,previous,focus)
  if(removed)return fail('selection_removed','list.selected')
  if(focus.index===-1)return fail('parent_selected','list.selected')
  if(pending!==null) {
    if(!shape(pending,['parent','id','packet'])||!id(pending.parent)||!id(pending.id)||
      !record(pending.packet))return fail('invalid_pending','pending')
    if(pending.parent!==focus.parent)return fail('selection_conflict','pending.parent')
    if(pending.id!==focus.id)return fail('selection_conflict','pending.id')
  }
  const result=secondaryMoveChapter(state,choice,context,pending===null?null:pending.packet,response,previous)
  return wrap(result,focus,pending)
}
