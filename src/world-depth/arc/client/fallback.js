import {presentMoveChapter} from './present.js'

// The full report needs one row per resume surface. A single condensed row
// carries the same destinations and contact availability at the boundary.
const surfaces=Object.freeze(['home','vehicle','companion','jobBoard','freeRoam'])

function report(view,budget) {
  const {resume}=view
  if(!Number.isSafeInteger(budget)||budget<=surfaces.length) {
    return Object.freeze({tier:'condensed',rows:Object.freeze([resume])})
  }
  const rows=surfaces.map(surface=>{
    const target=resume[surface]
    if(surface==='home')return Object.freeze({surface,target,rights:view.home.rights,storage:view.home.storage})
    if(surface==='companion')return Object.freeze({surface,target,available:resume.available})
    if(surface==='freeRoam')return Object.freeze({surface,target,lead:view.lead,chapter:view.chapter})
    return Object.freeze({surface,target})
  })
  return Object.freeze({tier:'full',rows:Object.freeze(rows)})
}

/**
 * Opt-in presentation of the original host request and its five-field ARC
 * envelope. The host retains ownership of next and events. Pass the envelope
 * before decorating it with subscription or display metadata. A published
 * command may acknowledge an earlier lead while the view shows today's one.
 *
 * Budget is a presentation row allowance. Keep one row in reserve for the
 * host's recovery or acknowledgement line. Omission selects the full report.
 * An unusable allowance falls back to the single row without affecting ARC.
 * The source belongs to the verified acknowledgement, including inspections.
 * Never substitute a current destination for an older receipt's source.
 */
export function fallbackMoveChapter(state,input,context,result,budget=surfaces.length+1) {
  const display=presentMoveChapter(state,input,context,result)
  if(!display.ok)return Object.freeze({...display,source:null,report:null})
  const source=display.receipt.destination?.source??null
  return Object.freeze({...display,source,report:report(display.view,budget)})
}
