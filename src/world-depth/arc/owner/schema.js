import {moveChapter} from '../contract.js'

// The contract owns validation order, history reconstruction and publication
// receipts. Keep the original record intact, including absent properties.
const fields=Object.freeze({
  household:Object.freeze({required:true,domain:'Id'}),
  lead:Object.freeze({required:true,domain:'Id'}),
  chapter:Object.freeze({required:true,domain:'u8',min:0,max:255}),
  base:Object.freeze({required:true,domain:'Id'}),
  facts:Object.freeze({required:true,domain:'Id[]',unique:true,ordered:true}),
  paused:Object.freeze({required:true,domain:'Id[]',unique:true,ordered:true}),
  next:Object.freeze({required:false,domain:'Id',values:Object.freeze(['visit','recover','handover','switch','cut'])})
})

// Id means an exact nonempty string. Arrays are dense snapshots. Only own,
// enumerable data fields are accepted. Omitting next requests a read-only return.
const graph=Object.freeze({
  entry:Object.freeze({chapter:0,requires:'offer',choices:Object.freeze(['visit','handover','resume'])}),
  visit:Object.freeze({chapter:0,lock:'visit',pause:'all contacts',exit:'recover'}),
  recovery:Object.freeze({action:'recover',restore:'prior paused contacts',record:'visited'}),
  optionalMiss:Object.freeze({action:'handover',without:'visited',record:'missed',permanent:true}),
  failure:Object.freeze({retain:'old public return and last receipt',effects:Object.freeze([]),retry:'restore binding and submit unchanged command'}),
  replay:Object.freeze({key:'original command ID, revision and payload',receipt:'original',effects:Object.freeze([])}),
  chapterCut:Object.freeze({handover:Object.freeze([0,1]),requires:'selected campaign predecessors and accessible destination',cut:Object.freeze([1,2]),switch:Object.freeze([1,2]),closed:'resume or switch only'})
})

/**
 * Synchronous ARC input boundary. Never project a subset of the input here.
 * Projection could admit extra keys, execute getters or hide a missing field.
 * The same contract checks the live record and every saved command on replay.
 */
export function schemaMoveChapter(state,input,context) {
  return moveChapter(state,input,context)
}

Object.defineProperties(schemaMoveChapter,{
  fields:{value:fields,enumerable:true},
  graph:{value:graph,enumerable:true}
})
