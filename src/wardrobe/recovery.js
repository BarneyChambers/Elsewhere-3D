import {fabricAt} from '../stock/workwear.js'
import {patterns} from './catalogue.js'
import {survivorIdentity} from './gameplay.js'
import {inventoryGear,recoverable} from './ratings.js'
import {garmentFabric} from './wardrobe.js'

// Accept only the dye and print of a real stack. The equipped cut,
// condition and all gameplay properties come from the usual inventory.
const record=v=>v!==null&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v))
export function validFabrics(rows,bag){
  return record(rows)&&record(bag)&&Object.entries(rows).every(([id,f])=>
    Number.isSafeInteger(bag[id])&&bag[id]>0&&recoverable.get(inventoryGear[id])?.id===id&&record(f)&&Object.keys(f).length===2&&
    Number.isInteger(f.color)&&f.color>=0&&f.color<=0xffffff&&patterns.includes(f.pattern))
}

// Freeze the existing look of a pre-fabric find when it changes hands.
// Ordinary stock from a shop or a shelf keeps its usual outfit defaults.
export function transferFabric(g,id){
  if(g.fabrics?.[id])return g.fabrics[id]
  const cut=inventoryGear[id]
  if(cut&&recoverable.get(cut)?.existing===false)return garmentFabric(g.wardrobe??survivorIdentity(g).state,cut)
}

export function withoutFabric(rows,id){
  const copy={...rows}
  delete copy[id]
  if(Object.keys(copy).length)return copy
}

// Compare the same defaults shown in the pack. One side can be a shop
// purchase or an older save with no recorded fabric.
function fabricDifference(g,id,held,stored){
  if(!held&&!stored)return ''
  if(!held||!stored){
    const base=garmentFabric(g.wardrobe??survivorIdentity(g).state,inventoryGear[id])
    held??=base
    stored??=base
  }
  const colour=held.color!==stored.color,print=held.pattern!==stored.pattern
  return colour&&print?'colour and print':colour?'colour':print?'print':''
}
export function stackNote(g,source,id,deposit=false){
  if(!g.bag[id]||deposit&&!g.cache[source.id]?.[id])return ''
  const change=fabricDifference(g,id,g.fabrics?.[id],fabricAt(g,source,id))
  return change&&(deposit?'Uses the stored stack’s ':'Uses your stack’s ')+change
}

// Taking either item alone would keep its dye. Taking both at once can
// also combine two nearby stacks before the survivor owns either one.
export function takeAllNote(g,sources){
  if(sources.length<2)return ''
  const first=new Map()
  for(const {f,bag} of sources)for(const id in bag){
    if(g.bag[id]||!inventoryGear[id])continue
    const fabric=fabricAt(g,f,id)
    if(first.has(id)&&fabricDifference(g,id,first.get(id),fabric))
      return 'Take all keeps the first colour and print in each stack.'
    first.set(id,fabric)
  }
  return ''
}

// The destination stack keeps its look. A split copies the dye, and
// removing the last copy frees the key for the next garment of that cut.
export function takeFabric(g,key,id,n){
  const rows=g.storedFabrics[key]
  if(g.bag[id]===n){
    const fabric=rows?.[id]??transferFabric(g,id)
    if(fabric)g.fabrics={...g.fabrics,[id]:fabric}
  }
  if(rows?.[id]&&!g.cache[key][id]){
    delete rows[id]
    if(!Object.keys(rows).length)delete g.storedFabrics[key]
  }
}
