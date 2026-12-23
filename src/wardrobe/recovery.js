import {fabricAt} from '../stock/workwear.js'
import {survivorIdentity} from './gameplay.js'
import {inventoryGear,recoverable} from './ratings.js'
import {garmentFabric} from './wardrobe.js'
import {validDyes,joinDyes,splitDyes} from './fabric-stack.js'

// A dye can only describe copies already present. The cut, condition and
// all gameplay properties come from the usual inventory.
const record=v=>v!==null&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v))
export function validFabrics(rows,bag){
  return record(rows)&&record(bag)&&Object.entries(rows).every(([id,f])=>
    recoverable.get(inventoryGear[id])?.id===id&&validDyes(f,bag[id]))
}

const baseDye=(g,id)=>garmentFabric(g.wardrobe??survivorIdentity(g).state,inventoryGear[id])
// A pre-fabric find freezes its original look on first transfer. Ordinary
// clothes only need a saved default when a second dye joins that stack.
export function transferFabric(g,id,n){
  const f=g.fabrics?.[id]
  if(f)return splitDyes(f,g.bag[id],n??g.bag[id]).taken
  const cut=inventoryGear[id]
  if(cut&&recoverable.get(cut)?.existing===false)return baseDye(g,id)
}

export function removeDyes(rows,id,total,n){
  if(!rows?.[id])return rows
  const {left}=splitDyes(rows[id],total,n)
  if(left===rows[id])return rows
  const copy={...rows}
  if(left)copy[id]=left
  else delete copy[id]
  if(Object.keys(copy).length)return copy
}

function merged(g,id,existing,total,found,n,wear=false){
  if(!total)return found
  if(!existing&&!found)return
  existing??=baseDye(g,id)
  found??=baseDye(g,id)
  return wear?joinDyes(found,n,existing,total):joinDyes(existing,total,found,n)
}

// Purchases and recipes are not copies of a dyed find. If a transfer
// accompanies this grant, its own dye replaces this provisional default.
export function addDefaultDye(g,id,n){
  const f=g.fabrics?.[id]
  if(!f)return
  g.fabrics={...g.fabrics,[id]:merged(g,id,f,g.bag[id]-n,undefined,n)}
}

export function stowFabric(g,key,id,n,found){
  const rows=g.storedFabrics[key]
  if(!found&&!rows?.[id])return
  const f=merged(g,id,rows?.[id],g.cache[key][id]-n,found,n)
  if(f)g.storedFabrics[key]={...rows,[id]:f}
}

// The physical counts have already moved. Use the old source count to
// determine how many pieces of each dye were included in this transfer.
export function takeFabric(g,key,id,n,wear=false,held=g.fabrics?.[id]){
  const rows=g.storedFabrics[key],old=rows?.[id],total=(g.cache[key][id]||0)+n
  const previous=g.bag[id]-n
  const found=old?splitDyes(old,total,n).taken:!previous?transferFabric(g,id):undefined
  const f=merged(g,id,held,previous,found,n,wear)
  if(f)g.fabrics={...g.fabrics,[id]:f}
  if(old){
    const rest=removeDyes(rows,id,total,n)
    if(rest)g.storedFabrics[key]=rest
    else delete g.storedFabrics[key]
  }
}

function different(g,id,a,b){
  if(!a&&!b)return false
  a??=baseDye(g,id)
  b??=baseDye(g,id)
  return a.color!==b.color||a.pattern!==b.pattern
}
export function stackNote(g,source,id,deposit=false){
  const stored=fabricAt(g,source,id)
  if(!deposit&&stored?.spares)return (stored.spares.length+1)+' fabrics · Take to choose'
  if(!g.bag[id]||deposit&&!g.cache[source.id]?.[id])return ''
  return different(g,id,g.fabrics?.[id],stored)?'Both fabrics kept':''
}

export function takeAllNote(g,sources){
  if(sources.length<2)return ''
  const first=new Map()
  for(const {f,bag} of sources)for(const id in bag){
    if(g.bag[id]||!inventoryGear[id])continue
    const fabric=fabricAt(g,f,id)
    if(first.has(id)&&different(g,id,first.get(id),fabric))
      return 'Take all keeps each fabric. Choose a colour in your pack.'
    first.set(id,fabric)
  }
  return ''
}
