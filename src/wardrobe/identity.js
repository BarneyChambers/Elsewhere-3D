import {decodeDNA,cuts,pickIndex} from './dna.js'
import {validDNA} from '../dna-format.mjs'
import {dress} from './wardrobe.js'

export function parseSurvivor(text,selected,rigs){
  const parts=text.trim().split('.')
  const dna=parts.pop(),outfit=parts[0]??selected
  if(!validDNA(dna)||parts.length>1||!rigs.includes(outfit))return null
  return {dna,outfit}
}

export function identity(code,stage=-1){
  const {seed,values}=decodeDNA(code)
  const state=dress(cuts[pickIndex(values[37],cuts.length)],seed,stage)
  return {state,traits:values}
}
