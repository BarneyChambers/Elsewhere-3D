import {items} from '../items.js'
import {dyes,transfers} from './dyestuff.js'
import {textiles} from './textiles.js'
import {dyeKey,dyeLots,joinDyes,splitDyes} from './fabric-stack.js'
import {garmentFabric} from './wardrobe.js'
import {survivorIdentity} from './gameplay.js'

export function printFabric(g,id){
  const cloth=textiles[id]
  if(cloth?.printable&&g.bag[id]&&g.loan!==id)
    return g.fabrics?.[id]??garmentFabric(g.wardrobe??survivorIdentity(g).state,cloth.cut)
}

// A player can try any finish before looking for its ingredients.
// The only recognised finishes come from the supply catalogue.
export function printPlan(g,id,key,ink='',sheet=''){
  const f=printFabric(g,id)
  if(!f||ink&&!Object.hasOwn(dyes,ink)||sheet&&!Object.hasOwn(transfers,sheet))return
  const stack=g.bag[id],lots=dyeLots(f,stack)
  const index=lots.findIndex(d=>dyeKey(d)===key)
  if(index<0)return
  const {color,pattern}=lots[index]
  const result={color:ink?dyes[ink][1]:color,pattern:sheet?transfers[sheet][1]:pattern}
  if(result.color===color)ink=''
  if(result.pattern===pattern)sheet=''
  const supplies=[ink,sheet].filter(Boolean)
  const missing=supplies.filter(k=>!g.bag[k])
  const wearing=g.equip[textiles[id].slot]===id&&index===0
  const reason=!supplies.length?'Choose a different colour or print':missing.length?'Missing supplies':
    g.dead||g.health<=0||g.benchmark||g.trainTrip||g.swimming||g.air||g.flight||g.driving||g.pilot||g.helm||
    g.passenger||g.attack||g.horde?.nearest<2.16?'Find a safe place on foot':''
  const token=[id,key,ink,sheet,stack,lots[index].n,dyeKey(f),Number(wearing),...supplies.map(k=>g.bag[k]||0)].join('~')
  return {id,key,ink,sheet,index,wearing,result,supplies,missing,reason,token}
}

// Rebuild the offer on the authority. Never consume a second copy when
// the player chooses only one, or replace an equipped fabric with a spare.
export function applyPrint(g,token){
  if(typeof token!=='string'||token.length>200)return false
  const [id,key,ink,sheet]=token.split('~')
  const plan=printPlan(g,id,key,ink,sheet)
  if(!plan||plan.reason||plan.token!==token)return false
  const count=g.bag[id],f=printFabric(g,id)
  const lots=dyeLots(f,count)
  const previous=lots.slice(0,plan.index).reduce((sum,d)=>sum+d.n,0)
  const {taken:head,left:rest}=splitDyes(f,count,previous)
  const {left:tail}=splitDyes(rest,count-previous,1)
  const changed=joinDyes(plan.result,1,tail,count-previous-1)
  const fabric=joinDyes(head,previous,changed,count-previous)
  if(!g.exchange(Object.fromEntries(plan.supplies.map(k=>[k,-1]))))return false
  g.fabrics={...g.fabrics,[id]:fabric}
  g.sound('craft')
  g.message(items[id].name+' · New fabric finish')
  return true
}
