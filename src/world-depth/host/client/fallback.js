import {releaseApplyCommand} from './release.js'

// The structured settlement is mandatory even when the panel is hidden.
// A second row permits the owner's explanatory text. An unusable layout
// hint selects the compact view, without changing the host decision.
const fullRows = 2

// Use the independently reopened save and the pending command's original
// context. Let the owner reconcile the session before choosing any layout.
export function fallbackApplyCommand(state,input,context,rows = fullRows) {
  const view = releaseApplyCommand(state,input,context)
  if (Number.isInteger(rows) && rows >= fullRows && rows <= 4294967295) return view

  // Preserve the original receipt, any resync and the current pack separately.
  // In particular, a historical receipt cannot establish current availability.
  // A malformed budget must never resurrect a dismissed pending request.
  const compact = {...view}
  delete compact.text
  return compact
}
