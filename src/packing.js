import {carryBonus} from './skills.js'
import {items,change,weight} from './items.js'
import {rack} from './field-kit.js'
import {obstructingGear,packSlots} from './wardrobe/loadout.js'

// Worn pieces, the lantern hook and both shoulder positions each reserve
// one copy in the bag. Every additional stack occupies a grid cell.
export const pockets=12
export const clothing=packSlots
export const shoulder=['warden','grouse']
const stacks={
  raspberry:8,blackberry:8,blueberry:8,currant:8,cloudberry:8,mulberry:8,peach:6,plum:6,guava:6,fig:6,
  dates:8,hazelnuts:8,walnuts:8,chestnuts:8,pineNuts:8,chanterelle:8,dateBites:8,
  slides:12,orange:6,valve:5,coins:99,ticket:12,diary:6,postcard:24,letter:24,apple:6,pear:6,tomato:6,mushroom:8,coffee:6,lemon:6,sugar:8,
  yeast:12,stockCube:12,spices:10,blackTea:10,cocoa:8,salt:8,paste:6,nuts:8,raisins:8,oatBar:8,trailMix:8,
  ammo:600,grenade:5,sword:1,bandage:6,wrap:8,lure:6,matches:6,water:3,dirty:3,empty:4,seed:16,berries:8,herbs:8,
  cloth:8,thread:9,scrap:6,wire:8,wood:5,soap:3,cell:5,fuse:5,parts:5,tablets:8,worms:10,rag:4
}
export function stackSize(id){
  const i=items[id]
  if(i?.throwable)return 3
  if(i?.sows)return stacks.seed
  if(i?.printed)return stacks.ticket
  return stacks[id]??(i?.slot||i?.place||i?.weight>=1||id==='radio'?1:4)
}
export const slotBonus=id=>items[id]?.slots||0
export const kgLimit=(g,equip=g.equip)=>17+(items[equip.back]?.carry||0)+(items[equip.suit]?.carry||0)+carryBonus(g.skill('fitness'))
export const slotLimit=equip=>clothing.reduce((total,key)=>total+slotBonus(equip[key]),pockets)
// The optional test rack can only hold the newly issued props. It grants
// no general storage and no bonus capacity after you put its contents down.
export const onRack=(id,bag,testKit,loan,loanCount=1)=>testKit?Math.min(id===loan?loanCount:rack[id]||0,bag[id]||0):0
export function packMass(bag,testKit,loan,loanCount=1){
  let mass=weight(bag)
  if(testKit)for(const id in rack)mass-=onRack(id,bag,true)*items[id].weight
  if(testKit&&loan&&bag[loan])mass-=items[loan].weight*Math.min(loanCount,bag[loan])
  return Math.max(0,mass)
}
export function storedCount(id,bag,equip,testKit=false,loan,loanCount=1){
  const slot=items[id]?.slot
  const worn=id==='lantern'||shoulder.includes(id)||clothing.includes(slot)&&equip[slot]===id
  return Math.max(0,(bag[id]||0)-(worn?1:0)-onRack(id,bag,testKit,loan,loanCount))
}
export function usedSlots(bag,equip,testKit=false,loan,loanCount=1){
  let count=0
  for(const id in bag)count+=Math.ceil(storedCount(id,bag,equip,testKit,loan,loanCount)/stackSize(id))
  return count
}
export function packing(g){
  const groups=[{name:'Pockets',id:'pockets',size:pockets}]
  for(const key of clothing){
    const id=g.equip[key],size=slotBonus(id)
    if(size)groups.push({name:items[id].name,id,size})
  }
  // Keys describe placement only. Quantities always come from the bag,
  // so a missing, repeated or stale key in an old layout creates no loot.
  const stacks=new Map()
  for(const id of Object.keys(g.bag)){
    if(!Object.hasOwn(items,id))continue
    const size=stackSize(id)
    let i=0
    for(let n=storedCount(id,g.bag,g.equip,g.testKit,g.loan,g.loanCount);n>0;n-=size){
      const key=i?id+':'+i:id
      stacks.set(key,{id,n:Math.min(n,size),key})
      i++
    }
  }
  const limit=slotLimit(g.equip),used=stacks.size
  // A survivor can outlive a change to inventory rules. Keep every stack
  // visible, including anything above the new limit.
  if(used>limit)groups.push({name:'Overflow',id:'overflow',size:used-limit})
  const cells=Array(Math.max(used,limit)).fill(null)
  for(let i=0;i<cells.length;i++){
    const key=g.order?.[i]
    if(stacks.has(key)){
      cells[i]=stacks.get(key)
      stacks.delete(key)
    }
  }
  const pending=stacks.values()
  for(let i=0;i<cells.length;i++)if(!cells[i])cells[i]=pending.next().value||null
  let start=0
  for(const group of groups){
    group.start=start
    group.cells=cells.slice(start,start+group.size)
    start+=group.size
  }
  return {groups,limit,used,order:cells.map(row=>row?.key??null)}
}
export function placeStack(g,id,destination,source){
  const {order}=packing(g)
  // For loot coming from outside, move the new stack. When all the loot
  // fitted into an existing stack, keep that stack in its previous place.
  const from=source??order.findIndex((key,i)=>key?.split(':')[0]===id&&key!==g.order?.[i])
  if(!Number.isInteger(from)||order[from]?.split(':')[0]!==id)return false
  if(!Number.isInteger(destination)||destination<0||destination>=order.length)return false
  const previous=order[destination]
  order[destination]=order[from]
  order[from]=previous
  g.order=order
  return true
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
  if(equip!==g.equip)for(const slot of clothing){
    if(after[slot]&&after[slot]!==g.equip[slot]){
      const held=obstructingGear(after,after[slot],slot)
      if(held)return 'Remove '+items[held].name+' first'
    }
  }
  const mass=packMass(bag,g.testKit,g.loan,g.loanCount)-kgLimit(g,after)
  if(mass>.00001&&mass>g.load-g.capacity+.00001)return 'Weight limit reached'
  const excess=usedSlots(bag,after,g.testKit,g.loan,g.loanCount)-slotLimit(after)
  if(excess>0&&excess>usedSlots(g.bag,g.equip,g.testKit,g.loan,g.loanCount)-slotLimit(g.equip))return 'Pockets full · free '+excess+' slot'+(excess===1?'':'s')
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
