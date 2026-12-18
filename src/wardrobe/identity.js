import {decodeDNA,cuts,pickIndex} from './dna.js'
import {dress} from './wardrobe.js'

export function identity(code,stage=-1){
  const {seed,values}=decodeDNA(code)
  const state=dress(cuts[pickIndex(values[37],cuts.length)],seed,stage)
  return {state,traits:values}
}
