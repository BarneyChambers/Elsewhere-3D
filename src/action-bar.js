import {items} from './items.js'
import {carePlan,dressingOrder} from './care.js'
import {slotCodes} from './control-actions.js'
import {quickCode} from './field-kit.js'
import {keyLabel} from './key-bindings.js'
import {consumptionWarning} from './condition-guide.js'

// Bindings are references, never additional inventory. Only a null entry
// is free for a pickup. A depleted binding stays put for the next refill.
export const actionKeys=slotCodes
export const slotLabel=index=>actionKeys[index]&&keyLabel('slot'+(index+1))
export const keyCaps=actionKeys.map((_,i)=>slotLabel(i))
const supplies=new Set(['service','cell','powerStation','radio','book','token','lure','fuel','line','empty','rag','seed'])
export const canUse=i=>!!i&&!i.ingredient&&(i.group!=='Supplies'||i.throwable===true||!!i.sows||supplies.has(i.id))
export const bindable=id=>id==='torch'||id==='grenade'||typeof id==='string'&&Object.hasOwn(items,id)&&canUse(items[id])
export const actionName=id=>id==='torch'?'Torch':items[id]?.name||'Empty'
export const binding=(g,id)=>slotLabel(g.actionBar?g.actionBar.indexOf(id):actionKeys.indexOf(quickCode[id]))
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
  if(g.dead||g.health<=0||g.flight||g.board||g.pilot||g.helm||g.trainTrip||shift&&actionKeys[index]==='KeyG')return
  const id=g.actionBar?.[index]
  if(id&&g.bag[id]&&consumptionWarning(g,items[id]))return id
}
export function useAction(g,index){
  if(g.dead||g.health<=0||g.flight||g.board||g.pilot||g.helm||g.trainTrip)return false
  const id=g.actionBar[index]
  if(!id){g.message('Empty slot · assign an item in your backpack',1.5);return false}
  if(id==='torch'){g.toggleLight();return true}
  if(id==='grenade'||items[id]?.throwable)return g.effects.throw(g,id)
  if(!g.bag[id]){g.message('Out of '+actionName(id),1.5);return false}
  if(g.driving&&handItem(id))return false
  return useShortcut(g,id)
}

export function quickAidItem(g){
  const carried=dressingOrder.filter(k=>g.bag[k])
  return carried.find(k=>carePlan(g,items[k])?.useful)??carried[0]
}
export function quickAid(g){
  const id=quickAidItem(g)
  return !!id&&useShortcut(g,id)
}
function useShortcut(g,id){
  if(items[id].group==='Care'&&!carePlan(g,items[id])?.useful){
    const reason=dressingOrder.includes(id)?'No injuries or bleeding':'No benefit'
    g.message(reason+' · '+actionName(id)+' kept',1.8)
    return false
  }
  // A clock tick after a drink leaves a fractional deficit while the
  // HUD still reads 100%. Keep deliberate backpack use independent.
  if(id==='water'&&Math.round(g.water)>=100){
    g.message('Already hydrated · Spring water kept',1.8)
    return false
  }
  return g.use(id)
}

export const needsHands=id=>['Provisions','Care'].includes(items[id]?.group)&&canUse(items[id])
export const inHands=g=>g.equip.gun||g.equip.blade||(g.heldItem&&g.bag[g.heldItem]?g.heldItem:undefined)
