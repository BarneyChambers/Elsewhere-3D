import {visibilityRestoreLedger} from './visibility.js'

// Only the local owner sees the native source digest and report. Remote
// consumers still receive at most the shared projection. A receipt can
// refer to an older command than the currently published slot.
export function fallbackRestoreLedger(state,frame,anchor,reader,budget) {
  if (!Number.isSafeInteger(budget) || budget<0) {
    return {ok:false,events:[],reason:'invalid_budget',receipt:{field:'budget'},
      local:null,shared:null,owner:null}
  }
  const view=visibilityRestoreLedger(state,frame,anchor,reader)
  if (!view.ok) return view

  // One report slot admits the labelled rows. Without it, expose the same
  // decision, source and exact counters without building presentation data.
  const report={...view,sourceId:anchor.baseDigest,detail:budget?'full':'condensed'}
  if (budget) {
    report.rows=[
      {label:'Published change',value:String(view.shared.seq)},
      {label:'Requested change',value:String(view.receipt.seq)},
      {label:'Companion visits',value:String(view.owner.visits)},
      {label:'Save schema',value:String(view.shared.schema)}
    ]
  }
  return report
}
