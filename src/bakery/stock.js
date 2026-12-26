import {teaMenu} from '../food/tearoom.js'
import {dist2} from '../geo.js'

// These are the actual local café dishes and the ordinary two-loaf bake.
// A house with no language market gets an equally playable pantry menu.
const menus=Object.fromEntries(Object.entries(teaMenu).map(([code,[cup,bite]])=>[code,['bread',bite,cup]]))
const plain=['bread','pastry','teaBrew']
export const breakfast=room=>Object.hasOwn(menus,room.marketRegion)?menus[room.marketRegion]:plain

// Storage normally settles dates on opening. A view through the glass
// must agree even before then without ageing, rolling or claiming stock.
export function spoiled(n,expires,now){
  if(!Array.isArray(expires))return expires!=null&&expires<=now?n:0
  let old=0
  for(let i=0;i<expires.length&&expires[i][0]<=now;i++)old+=expires[i][1]
  return old
}

export const extra=8,stale=16,covered=32
export function trayStatus(g,room){
  const plan=room.workplace?.bakehouse,key=plan?.drawer,bag=key&&g.cache?.[key]
  // Outside the dedicated room's seven-metre stock window an old replica
  // row may still be present. Keep the lid shut until the player returns.
  if(g.serverReplica&&key&&(g.room?.id!==room.id||dist2(g.p,plan.p)>=49))return covered
  if(!bag)return g.serverReplica?covered:0
  const dates=g.storedExpiry?.[key],order=breakfast(room)
  let state=0
  for(const id in bag){
    const old=spoiled(bag[id],dates?.[id],g.clock),n=bag[id]-old
    if(old||id==='spoiled')state|=stale
    if(!n||id==='spoiled')continue
    const i=order.indexOf(id)
    if(i>=0)state|=1<<i
    if(i<0||n>1)state|=extra
  }
  return state
}

// A single representative portion for each public stack, up to one per
// tray. Everything else remains in its packet with the complete Search list.
export const counterGoods=['','packet','spoiled','bread','pastry','tart','pie','brownie','flour','sugar',
  'eggs','marmalade','yeast','raisins','cornmeal','cocoa','ryeBread','raisinLoaf','cornbread','pumpkinPie',
  'teaBrew',...Object.values(teaMenu).flat()]
const racks=Object.fromEntries(counterGoods.map((id,i)=>[id,i]))
function publicTrays(g,key,limit){
  const bag=g.cache?.[key]
  if(!bag)return -1
  const dates=g.storedExpiry?.[key]
  let packed=0,shift=0
  for(const id in bag){
    const n=bag[id],old=spoiled(n,dates?.[id],g.clock)
    if(n>old){
      packed|=(racks[id]||1)<<shift
      shift+=6
      if(shift>=limit)break
    }
    if(old){
      packed|=2<<shift
      shift+=6
      if(shift>=limit)break
    }
  }
  return packed
}

// Reuse the exact previous result throughout a visit. No allocation on
// a steady frame. One tiny integer per stocked case, even at a large shop.
export function bakeState(g,room,previous,reduced=false){
  const plan=room.workplace?.bakehouse
  if(!plan)return
  const tray=trayStatus(g,room)
  let cases=previous?.cases
  for(let i=0;i<plan.cases.length;i++){
    const stock=plan.cases[i],next=publicTrays(g,room.stockKeys[stock],plan.stock===stock?12:24)
    if(cases?.[stock]===next)continue
    if(!cases)cases=[]
    else if(previous?.cases===cases)cases=cases.slice()
    cases[stock]=next
  }
  if(previous&&cases===previous.cases&&tray===previous.tray&&reduced===previous.reduced)return previous
  return {cases,tray,reduced}
}
