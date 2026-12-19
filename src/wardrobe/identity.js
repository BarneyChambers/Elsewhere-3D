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

export function identity(code,stage=-1){
  const {seed,values}=decodeDNA(code)
  const state=dress(cuts[pickIndex(values[37],cuts.length)],seed,stage)
  // The base layer is part of the body. It gives no inventory or armour.
  if(values[underwearField])state.items=[]
  return {state,traits:values}
}
