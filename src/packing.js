import {items,change,weight} from './items.js'

// Inventory owns quantities only once. Worn pieces and both shoulder
// positions reserve one copy, and every other stack occupies a grid cell.
export const pockets=12
export const clothing=['body','legs','back','hands','feet']
export const shoulder=['warden','grouse']
const stacks={
  ammo:200,bandage:6,wrap:8,lure:6,matches:6,water:3,dirty:3,empty:4,seed:16,berries:8,herbs:8,
  cloth:8,thread:9,scrap:6,wire:8,wood:5,soap:3,cell:5,fuse:5,parts:5,tablets:8,worms:10,rag:4
}
export function stackSize(id){
  const i=items[id]
  return stacks[id]??(i?.slot||i?.place||i?.weight>=1||id==='radio'?1:4)
}
export const slotBonus=id=>items[id]?.slots||0
export const kgLimit=(g,equip=g.equip)=>17+(items[equip.back]?.carry||0)+g.skill('fitness')*.6
export const slotLimit=equip=>clothing.reduce((total,key)=>total+slotBonus(equip[key]),pockets)
export function storedCount(id,bag,equip){
  const slot=items[id]?.slot
  const worn=shoulder.includes(id)||slot&&slot!=='gun'&&equip[slot]===id
  return Math.max(0,(bag[id]||0)-(worn?1:0))
}
export function usedSlots(bag,equip){
  let count=0
  for(const id in bag)count+=Math.ceil(storedCount(id,bag,equip)/stackSize(id))
  return count
}
export function packing(g){
  const groups=[{name:'Pockets',id:'pockets',size:pockets}]
  for(const key of clothing){
    const id=g.equip[key],size=slotBonus(id)
    if(size)groups.push({name:items[id].name,id,size})
  }
  const rows=[]
  const order=new Set([...(g.order||[]),...Object.keys(g.bag)])
  for(const id of order){
    if(!items[id])continue
    const size=stackSize(id)
    for(let n=storedCount(id,g.bag,g.equip);n>0;n-=size)rows.push({id,n:Math.min(n,size)})
  }
  const limit=slotLimit(g.equip),used=rows.length
  // Saves from builds with only a mass limit may legitimately exceed
  // capacity. Preserve and display every stack until the excess is cleared.
  if(used>limit)groups.push({name:'Overflow',id:'overflow',size:used-limit})
  let start=0
  for(const group of groups){
    group.cells=Array.from({length:group.size},()=>rows[start++])
  }
  return {groups,limit,used}
}
export function reorder(g,id,before){
  if(!g.bag[id]||id===before)return
  const list=Array.from(new Set([...(g.order||[]),...Object.keys(g.bag)])).filter(k=>k!==id&&g.bag[k])
  const i=list.indexOf(before)
  list.splice(i<0?list.length:i,0,id)
  g.order=list
}
// Evaluate a complete transaction, including the item being removed.
// Returning an empty string means both slot and weight constraints passed.
export function roomFor(g,delta,equip=g.equip){
  const bag={...g.bag}
  for(const [id,d] of Object.entries(delta)){
    if(!Object.hasOwn(items,id)||!Number.isSafeInteger(d)||(bag[id]||0)+d<0)return 'Item unavailable'
    change(bag,id,d)
  }
  const after={...equip}
  for(const slot of clothing)if(!bag[after[slot]])delete after[slot]
  const mass=weight(bag)-kgLimit(g,after)
  if(mass>.00001&&mass>g.load-g.capacity+.00001)return 'Weight limit reached'
  const excess=usedSlots(bag,after)-slotLimit(after)
  if(excess>0&&excess>usedSlots(g.bag,g.equip)-slotLimit(g.equip))return 'Pockets full · free '+excess+' slot'+(excess===1?'':'s')
  return ''
}
export function fits(g,id,n){
  if(!Number.isSafeInteger(n)||n<=0)return 0
  let lo=0,hi=n
  while(lo<hi){
    const mid=lo+Math.ceil((hi-lo)/2)
    if(roomFor(g,{[id]:mid}))hi=mid-1
    else lo=mid
  }
  return lo
}
