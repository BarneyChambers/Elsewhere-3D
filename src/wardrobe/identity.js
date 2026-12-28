import {decodeDNA,encodeDNA,generateDNA,fields,cuts,pickIndex} from './dna.js'
import {underwearField} from './physique.js'
import {validDNA} from '../dna-format.mjs'
import {MAX_APPEARANCE_LENGTH,validAppearance} from '../../Elsewhere/characters/appearance.js'
import {dress,equip} from './wardrobe.js'

export const MAX_SURVIVOR_CODE_LENGTH=MAX_APPEARANCE_LENGTH+72
export function survivorCode({outfit,dna,human}){
  if(outfit&&!dna&&!human)dna=starterDNA(outfit)
  return [outfit,dna,human].filter(Boolean).join('.')
}

export function parseSurvivor(text,selected,rigs){
  if(typeof text!=='string'||text.length>MAX_SURVIVOR_CODE_LENGTH)return null
  const parts=text.trim().split('.')
  const outfit=rigs.includes(parts[0])?parts.shift():selected
  if(!rigs.includes(outfit)||parts.length<1||parts.length>2)return null
  const dna=validDNA(parts[0])?parts.shift():undefined
  const human=parts[0]
  if(parts.length>1||(!dna&&!human)||human!==undefined&&!validAppearance(human))return null
  return {dna,outfit,...human&&{human}}
}

// Keep health, inventory and progressive appearance out of a new run.
export function starterLook(profile,rigs){
  const {outfit,dna,human}=profile??{}
  if(typeof outfit!=='string'||!Object.hasOwn(rigs,outfit)||dna!==undefined&&!validDNA(dna)||
    human!==undefined&&!validAppearance(human))return null
  return {outfit,dna,...human&&{human}}
}

// Try again reuses these options. An unchecked box only requests a clear
// when this setup actually opened with a remembered look.
export function starterSelection({outfit,dna,human,rememberLook,storedLook}){
  const selection={outfit,dna,...human&&{human}}
  if(rememberLook||storedLook)selection.rememberLook=!!rememberLook
  return selection
}

export function saveStarterLook(app,game,options,rigs,save){
  if(typeof options.rememberLook!=='boolean'||options.saved||options.benchmark||app.online||
     !game?.ready||app.game!==game||game.nonce!==options.nonce)return
  const look=options.rememberLook?starterLook(game,rigs):null
  if((options.rememberLook&&!look)||!save(look)){
    game.message('Could not update the saved look on this device.',6)
    return
  }
  // Clear the old default from the next setup, leaving an independently
  // edited look in this tab and the survivor already in play untouched.
  const old=app.storedLook
  if(!look&&old&&app.outfit===old.outfit&&app.dna===old.dna&&app.human===old.human){
    app.outfit='hiker'
    app.dna=undefined
    app.human=undefined
  }
  app.storedLook=look
}

// These are ordinary editable, healthy identities. The rig name is a
// stable save key and selects the skeleton for the animation clips.
// Keep the released DNA clothing index unchanged for other survivors.
const starters=new Map(),looks=new Map()
function starter(rig,seed,traits,pieces){
  const profile=decodeDNA(generateDNA(seed))
  for(const [field,value] of Object.entries(traits))profile.values[fields.indexOf(field)]=value
  profile.values[37]=0
  starters.set(rig,encodeDNA(profile))
  looks.set(seed,pieces)
}
starter('hiker',0x3ad96b12,{Age:31,Complexion:33,Haircut:40,'Hair colour':15,'Facial hair':6,Muscle:40},
  {tee:0xc5bca1,fieldJacket:0x536956,cargos:0x614836,workBoots:0x593e2a})
starter('female-mechanic',0x84f61bd5,{Age:26,Complexion:12,Haircut:24,'Hair colour':9,Muscle:39},
  {rolledShirt:0x417283,workPants:0x323844,workBoots:0x613e2c,toolRig:0x73462f})
starter('fisherman',0xfa93270c,{Age:54,Complexion:51,Haircut:6,'Hair colour':22,'Facial hair':4,'Beard length':47},
  {beanie:0x913c23,jumper:0x486672,raincoat:0xc88732,workPants:0x36434a,workBoots:0x48382c})
export const hasStarterOutfit=seed=>looks.has(seed)
export const starterDNA=name=>starters.get(name)??starters.get('hiker')

export function identity(code,stage=-1){
  const {seed,values}=decodeDNA(code)
  let state=dress(cuts[pickIndex(values[37],cuts.length)],seed,stage)
  const pieces=values[37]===0&&looks.get(seed)
  if(pieces){
    state.items=[]
    for(const [id,color] of Object.entries(pieces))state=equip(state,id,{color})
  }
  // The base layer is part of the body. It gives no inventory or armour.
  if(values[underwearField])state.items=[]
  return {state,traits:values}
}
