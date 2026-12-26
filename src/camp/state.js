import {items,weight} from '../items.js'
import {campIntegrity} from '../skills.js'

// A reinforced defence uses its ordinary health. No separate durability
// timer, private client flag or permanent upgrade to a packed item.
export const soundHealth=campIntegrity(0)
export const builtHealth=campIntegrity(10)
export const bracedHealth=230
export const defence=s=>s.type==='wall'||s.type==='board'||s.type==='snare'
export const impact=s=>s.type==='snare'?23:17
export const contacts=s=>Math.ceil(s.hp/impact(s))
// Older saves recorded only current health. Honour every serviceable
// legacy defence at the basic rating, regardless of the reader's skill.
export const rating=s=>s.ratedHealth??soundHealth
export const salvagePart=s=>defence(s)&&s.hp<rating(s)?s.type==='snare'?'wire':'wood':null
// A legacy expert build may have up to 195 health without rivets.
export const riveted=s=>defence(s)&&s.hp>(s.ratedHealth??builtHealth)
// Freeze the meaning of the prompt, including whether packing would
// drain a little rainwater. The host and guest can use different bindings.
export function campOffer(g,s,label){
  if(defence(s))return salvagePart(s)||(riveted(s)?'riveted':'kit')
  if(s.type==='fire')return s.until>g.clock?'cook':'light'
  if(s.type==='collector')return s.litres>=1?'bottle':s.litres>0?'drain':'empty'
  if(s.type==='bedroll')return g.shelter?.some(site=>site.id===s.id)?'watch':'rest'
  if(s.type==='stash')return Object.keys(g.cache[s.id]||{}).length?'loaded':'empty'
  return s.type==='plot'?label:'kit'
}
export function wear(s){
  if(!(s.hp>0))return 'plain'
  if(riveted(s))return 'braced'
  if(s.hp<=impact(s)*2)return 'failing'
  return s.hp<rating(s)?'worn':'plain'
}

// Reject delayed requests against the previous position or condition.
// Water accumulating between whole bottles still moves with the barrel.
// A crate always keeps the *live* contents. No client inventory is copied.
export function campTag(g,s){
  if(!s||typeof s.id!=='string'||!/^[a-zA-Z0-9_./-]{1,80}$/.test(s.id)||!s.p||!s.u||!items[s.type]?.place)return ''
  let state=''
  if(s.type==='stash'){
    const bag=g.cache[s.id]
    if(!bag||!s.storage)return ''
    const count=Object.values(bag).reduce((a,n)=>a+n,0)
    state=count+','+Math.round(weight(bag)*1000)
  }
  if(s.type==='collector')state=Math.floor(s.litres)
  if(s.type==='fire')state=s.until
  if(defence(s))state=s.hp
  if(![...s.p,s.y,...s.u].every(Number.isFinite)||s.type!=='stash'&&state!==''&&!Number.isFinite(state))return ''
  const rack=s.rack?[s.rack.id,s.rack.n,s.rack.end]:[]
  const token=[s.id,s.type,...s.p,s.y,...s.u,state,...rack].join('|')
  return token.length<224?token:''
}

export function campTarget(g,token){
  if(typeof token!=='string'||!token||token.length>=224)return
  const id=token.slice(0,token.indexOf('|'))
  const s=g.structures.find(o=>o.id===id)
  if(s&&campTag(g,s)===token)return s
}
