import {identity,starterDNA} from './identity.js'
import {clamp} from '../geo.js'
import {garments,materials,paired,slots} from './catalogue.js'
import {inventoryGear} from './ratings.js'
import {costumeCare,ownsOutfit} from './costume-loot.js'
import {conflicts,damage,dress,equip,validate} from './wardrobe.js'
import {wornSlots as worn} from './loadout.js'
import {bindPeerLayers,wornHuman} from '../human/wardrobe.js'

const visible=new WeakMap(),encoded=new WeakMap()
const profiles=new WeakMap()
const outer=['shirt','midlayer','jacket','coat','chestArmour']

// The same healthy identity supplies the body, head and clothing in the
// studio, on foot and in the inventory, even for saves without a DNA code.
export function survivorIdentity(g,name=g.outfit,owner=g){
  const code=g.dna||starterDNA(name)
  let profile=profiles.get(owner)
  if(profile?.code!==code){
    profile={code,...identity(code)}
    profiles.set(owner,profile)
  }
  return profile
}
const scale=n=>Math.round(n/5)/20
const inventoryId=(g,slot)=>g.equip?.[slot]

// Keep changes in the saved appearance separate from the inventory. A
// purchased, scavenged or crafted piece wins its slot while worn. A sealed
// suit hides incompatible loose pieces without dropping or duplicating them.
export function visibleWardrobe(g,fallback,owner=g){
  const base=g.wardrobe??fallback??survivorIdentity(g).state
  let key=''
  for(const slot of worn){
    const id=inventoryId(g,slot)
    if(!id)continue
    const c=g.garments?.[id]
    key+='/'+id
    if(c)key+=':'+scale(c.wear)+':'+scale(c.dirt)+':'+scale(c.wet)
  }
  if(!key)return base
  const previous=visible.get(owner)
  if(previous?.base===base&&previous.key===key){
    // Fabric maps are replaced on transfer. A new *packed* item alone
    // must not invalidate the fitted mesh, even on a full server refresh.
    if(previous.fabrics===g.fabrics)return previous.state
    if(worn.every(slot=>{
      const id=inventoryId(g,slot),before=previous.fabrics?.[id],now=g.fabrics?.[id]
      return before?.color===now?.color&&before?.pattern===now?.pattern
    })){
      previous.fabrics=g.fabrics
      return previous.state
    }
  }
  let state=base
  for(const slot of worn){
    const key=inventoryId(g,slot)
    if(!Object.hasOwn(inventoryGear,key))continue
    const id=inventoryGear[key],c=g.garments?.[key]
    // A fitted top replaces cosmetic layers covering the same area.
    // Keep underlying shirts when the recovered item is an outer layer.
    const level=outer.indexOf(garments[id].slot)
    if(level>=0){
      state={...state,items:state.items.filter(i=>outer.indexOf(garments[i.id].slot)<=level)}
    }
    const blocked=conflicts(state,id).filter(other=>garments[other].slot!==garments[id].slot)
    if(blocked.length){
      // Never strip a full suit, or an item worn in another real slot.
      if(blocked.some(other=>slot!=='suit'&&['costume','suit','dress'].includes(garments[other].slot)||
        worn.some(s=>s!==slot&&inventoryGear[inventoryId(g,s)]===other)))continue
      state={...state,items:state.items.filter(i=>!blocked.includes(i.id))}
    }
    const condition=c?{wet:scale(c.wet),dirty:scale(c.dirt),worn:scale(c.wear),torn:clamp((scale(c.wear)-.55)*1.7)}:{}
    const dye=g.fabrics?.[key]
    state=equip(state,id,dye?{color:dye.color,pattern:dye.pattern,condition}:{condition})
  }
  visible.set(owner,{base,key,state,fabrics:g.fabrics})
  return state
}

// Store full states in local saves. For peers running the same build send
// only the deviations from deterministic defaults and the ordered item IDs.
// This string is opaque to the relay and decoded only by the receiving game.
export function appearanceCode(state){
  if(!state)return ''
  if(encoded.has(state))return encoded.get(state)
  validate(state)
  const {preset,seed,stage,items}=state
  const original=dress(preset,seed,stage).items
  const extras=items.map(i=>{
    const match=original.findIndex(row=>row.id===i.id)
    if(match<0||Object.keys(original[match]).some(k=>!Object.hasOwn(i,k)))return i
    const patch={}
    for(const [k,v] of Object.entries(i)){
      if(JSON.stringify(v)!==JSON.stringify(original[match][k]))patch[k]=v
    }
    return Object.keys(patch).length?[match,patch]:match
  })
  const code=JSON.stringify([preset,seed,stage,...extras])
  encoded.set(state,code)
  return code
}
export function readAppearance(code,authority=false){
  if(code==='')return
  // The dedicated owner channel can grow when weather touches every
  // layer. Commands, direct teams and peer poses always use the lower cap.
  if(typeof code!=='string'||code.length>(authority?65536:8192))throw Error('Invalid appearance size')
  const row=JSON.parse(code)
  if(!Array.isArray(row)||row.length<3||row.length>3+slots.length+paired.length)
    throw Error('Invalid appearance rows')
  const [preset,seed,stage,...items]=row
  const original=dress(preset,seed,stage).items
  const result=items.map(i=>{
    if(Number.isInteger(i))return original[i]
    if(!Array.isArray(i))return i
    if(i.length!==2||!Number.isInteger(i[0])||!original[i[0]]||!i[1]||typeof i[1]!=='object'||Array.isArray(i[1]))
      throw Error('Invalid appearance entry')
    return {...original[i[0]],...i[1]}
  })
  return validate({preset,seed,stage,items:result})
}
// A fitted peer packet can include legacy starter garments that are only
// for the fallback rig. Mark equipped rows by index, without sending IDs
// for hidden gear, private traits, or a second copy of the fitted outfit.
// There are at most 46 rows including paired items, within JS safe integers.
const masked=new WeakMap(),maxDigits=Math.ceil((slots.length+paired.length)/4)
export function readPeerAppearance(code,layers){
  if(typeof code!=='string'||code.length>8192)throw Error('Invalid peer appearance size')
  if(code[0]!=='@')return readAppearance(code)
  const start=code.indexOf('[')
  if(!layers||start<2||start>1+maxDigits)throw Error('Invalid clothing layers')
  const raw=code.slice(1,start),mask=Number.parseInt(raw,16)
  if(mask.toString(16)!==raw)throw Error('Invalid clothing layers')
  return bindPeerLayers(readAppearance(code.slice(start)),mask)
}

export function peerAppearance(g,layers=true){
  const state=visibleWardrobe(g)
  if(!state)return ''
  if(layers&&g.human&&!g.wardrobe){
    if(masked.has(state))return masked.get(state)
    const overlay=wornHuman(g,state)
    let mask=0
    for(const item of overlay?.items??[])mask+=2**state.items.indexOf(item)
    const code=mask?'@'+mask.toString(16)+appearanceCode(state):''
    // An empty code leaves the sender's starter rig and H1 clothing
    // intact on the receiving client, even for oversized edits.
    const value=code.length<=8192?code:''
    masked.set(state,value)
    return value
  }
  const code=appearanceCode(state)
  // Pathological developer builds with all damage channels edited on
  // dozens of parts stay local. Remote peers still see the base outfit.
  return code.length<=8192?code:appearanceCode(dress(state.preset,state.seed,state.stage))
}
export function wearOutfit(g,state){
  if(!g||g.dead||g.benchmark||g.trainTrip)return false
  if(state!=null){
    try{validate(state)}
    catch{return false}
    if(!ownsOutfit(g,state))return false
  }
  if(g.serverReplica){
    const code=appearanceCode(state)
    if(g.passenger||!g.sendWardrobe||code.length>8192||g.sendWardrobe(code)===false)return false
  }
  if(state==null)delete g.wardrobe
  else g.wardrobe=costumeCare(g,structuredClone(state))
  return true
}

// Use the same in-world minutes as ordinary garment care. Quantise only
// presentation of equipped inventory. Saved base garments retain fractions.
export function weatherOutfit(g,minutes,rain,drying,effort,submerged=g.swimming){
  if(!g.wardrobe||!minutes)return
  let changed=false
  const items=g.wardrobe.items.map(i=>{
    if(garments[i.id].stagewear)return i
    const c=i.condition,m=materials[i.material],slot=garments[i.id].slot
    const boots=slot==='footwear'
    const wet=clamp(submerged?1:(c.wet||0)+minutes*(rain>.08?rain*.012*(1-.88*m.waterproofing):-drying*.01))
    const dirt=effort*minutes*(boots?.0028:.00065)*(1+rain)
    if(!dirt&&Math.abs(wet-(c.wet||0))<.0001)return i
    changed=true
    const condition={...c,wet,dirty:clamp((c.dirty||0)+dirt),worn:clamp((c.worn||0)+dirt*(1-.7*m.durability)*.35)}
    return {...i,condition}
  })
  if(changed)g.wardrobe={...g.wardrobe,items}
}
const layers=['costume','chestArmour','coat','jacket','midlayer','suit','dress','shirt','undershirt','trousers']
export function biteOutfit(g){
  if(!g.wardrobe)return
  const slot=layers.find(key=>g.wardrobe.items.some(i=>garments[i.id].slot===key))
  if(!slot)return
  const zone=g.serial%2?'leftShoulder':'rightShoulder'
  const cut=damage(g.wardrobe,slot,slot==='chestArmour'?'cracked':'torn',.24,zone)
  g.wardrobe=damage(cut,slot,'blood',.37,zone)
}
