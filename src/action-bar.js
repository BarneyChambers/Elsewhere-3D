import {items} from './items.js'
import {quickCode,quickLabel} from './field-kit.js'

// Bindings are references, never additional inventory. Only a null entry
// is free for a pickup. A depleted binding stays put for the next refill.
export const actionKeys=['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0','Minus','Equal','KeyG']
export const keyCaps=['1','2','3','4','5','6','7','8','9','0','−','=','G']
const supplies=new Set(['service','cell','radio','book','token','lure','fuel','line','empty','rag','seed'])
export const canUse=i=>!!i&&!i.ingredient&&(i.group!=='Supplies'||i.throwable===true||supplies.has(i.id))
export const bindable=id=>id==='torch'||id==='grenade'||typeof id==='string'&&Object.hasOwn(items,id)&&canUse(items[id])
export const actionName=id=>id==='torch'?'Torch':items[id]?.name||'Empty'
export const binding=(g,id)=>g.actionBar?keyCaps[g.actionBar.indexOf(id)]:quickLabel(id)
const handItem=id=>items[id]?.slot==='gun'||items[id]?.slot==='blade'

export function validBar(bar){
  if(!Array.isArray(bar)||bar.length!==actionKeys.length)return false
  const seen=new Set()
  for(const id of bar){
    if(id===null)continue
    if(!bindable(id)||seen.has(id))return false
    seen.add(id)
  }
  return true
}
export function restoreBar(g,saved){
  if(validBar(saved))return saved.slice()
  const bar=Array(actionKeys.length).fill(null)
  for(const [i,id] of ['water','beans','bandage','lure','torch'].entries())if(id==='torch'||g.bag[id])bar[i]=id
  for(const [id,key] of Object.entries(quickCode))if(g.bag[id])bar[actionKeys.indexOf(key)]=id
  return bar
}
export function bindAction(g,index,id){
  const bar=g.actionBar
  if(!Number.isInteger(index)||index<0||index>=bar.length)return false
  if(id!==null){
    if(!bindable(id))return false
    const old=bar.indexOf(id)
    if(old===-1&&id!=='torch'&&!g.bag[id])return false
    if(old!==-1)bar[old]=bar[index]
  }
  bar[index]=id
  return true
}
export function offerAction(g,id){
  if(!g.actionBar||!handItem(id)&&id!=='grenade'&&!items[id]?.throwable||g.actionBar.includes(id))return
  const free=g.actionBar.indexOf(null)
  if(free!==-1&&g.bag[id])g.actionBar[free]=id
}
// Always show the consequences before a risky shortcut is sent to the
// authority. The ordinary inventory Use button is the deliberate choice.
export function riskyShortcut(g,index,shift=false){
  if(g.dead||g.health<=0||g.flight||g.board||g.pilot||g.trainTrip||shift&&actionKeys[index]==='KeyG')return
  const id=g.actionBar?.[index]
  if(items[id]?.risk&&g.bag[id])return id
}
export function useAction(g,index){
  if(g.dead||g.health<=0||g.flight||g.board||g.pilot||g.trainTrip)return false
  const id=g.actionBar[index]
  if(!id){g.message('Empty slot · assign an item in Tab',1.5);return false}
  if(id==='torch'){g.toggleLight();return true}
  if(id==='grenade'||items[id]?.throwable)return g.effects.throw(g,id)
  if(!g.bag[id]){g.message('Out of '+actionName(id),1.5);return false}
  if(g.driving&&handItem(id))return false
  return g.use(id)
}
