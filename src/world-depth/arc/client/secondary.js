import {intentMoveChapter} from './intent.js'

/**
 * Opt-in client projection for the home, vehicle, companion, job board and
 * free-roam consumers. The first five arguments follow intentMoveChapter.
 * previous is the trusted view already displayed for this campaign. Keep it
 * outside the save and publish the returned view with next and events.
 * A null view leaves an existing non-ARC run on its ordinary resume route.
 *
 * The owner supplies all five destinations and contact availability together.
 * A preview can describe a future home. An old acknowledgement can describe
 * a past one. Neither is a reason to replace the currently displayed view.
 */
export function secondaryMoveChapter(state,choice,context,pending=null,response=undefined,previous=null) {
  const result=intentMoveChapter(state,choice,context,pending,response)
  let view=previous
  if(result.ok&&!result.pending&&context.phase==='commit') {
    const {receipt,events}=result
    // A fresh read has no effects. Published actions replay without effects
    // and must leave the live projection untouched, even after a chapter cut.
    if(events.length>0||receipt.action==='resume')view=receipt.resume
  }
  return Object.freeze({...result,view})
}
