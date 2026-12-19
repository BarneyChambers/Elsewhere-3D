import {decodeDNA,cuts,pickIndex} from './dna.js'
import {underwearField} from './physique.js'
import {validDNA} from '../dna-format.mjs'
import {dress} from './wardrobe.js'

export function parseSurvivor(text,selected,rigs){
  const parts=text.trim().split('.')
  const dna=parts.pop(),outfit=parts[0]??selected
  if(!validDNA(dna)||parts.length>1||!rigs.includes(outfit))return null
  return {dna,outfit}
}

// Only these two fields may cross from local preferences into a new run.
export function starterLook(profile,rigs){
  const {outfit,dna}=profile??{}
  if(typeof outfit!=='string'||!Object.hasOwn(rigs,outfit)||dna!==undefined&&!validDNA(dna))return null
  return {outfit,dna}
}

// Try again reuses these options. An unchecked box only requests a clear
// when this setup actually opened with a remembered look.
export function starterSelection({outfit,dna,rememberLook,storedLook}){
  const selection={outfit,dna}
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
  if(!look&&old&&app.outfit===old.outfit&&app.dna===old.dna){
    app.outfit='hiker'
    app.dna=undefined
  }
  app.storedLook=look
}

export function identity(code,stage=-1){
  const {seed,values}=decodeDNA(code)
  const state=dress(cuts[pickIndex(values[37],cuts.length)],seed,stage)
  // The base layer is part of the body. It gives no inventory or armour.
  if(values[underwearField])state.items=[]
  return {state,traits:values}
}
