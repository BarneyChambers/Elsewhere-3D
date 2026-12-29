import {refuseMoveChapter} from './refuse.js'
import {schemaMoveChapter} from './schema.js'

// The wire domain and the selected campaign are distinct. In particular,
// 255 is representable but cannot open a fourth chapter. Keep the original
// number through validation so 256 cannot become entry chapter zero.
const {min,max}=schemaMoveChapter.fields.chapter
const cuts=refuseMoveChapter.graph.chapterCut
const limits=Object.freeze({
  chapter:Object.freeze({min,max}),
  campaign:Object.freeze({entry:refuseMoveChapter.graph.entry.chapter,
    handover:cuts.handover[1],last:cuts.cut[1]}),
  slot:Object.freeze({min:0,max:65535}),
  level:Object.freeze({min:-32768,max:32767})
})

/**
 * Inspect the exact host request without publishing. The contract validates
 * both the live values and saved history, including predecessor, placement
 * and payload checks. Never coerce a chapter, slice a list or repair a role
 * before that check. A historical command keeps its original receipt even
 * when the current chapter has moved beyond its destination.
 *
 * The caller receives the detached, validated input on success. On refusal
 * it receives the original checkpoint, exact field and A05 recovery advice.
 * Only the host's moveChapter call can publish the inspected transition.
 */
export function limitsMoveChapter(state,input,context) {
  return refuseMoveChapter(state,input,context)
}

Object.defineProperties(limitsMoveChapter,{
  graph:{value:refuseMoveChapter.graph,enumerable:true},
  limits:{value:limits,enumerable:true}
})
