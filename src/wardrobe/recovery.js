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
