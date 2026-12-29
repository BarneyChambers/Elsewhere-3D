import {evaluateAdvanceCalendar} from './evaluate.js'

/**
 * Resolve one bounded calendar page in deadline order. The accepted evaluator
 * delegates eligibility and ordering to advanceCalendar, whose priority is the
 * unsigned absolute deadline followed by the exact UTF-16 ID. Schedule IDs
 * are unique, so this order is total and requires no random draw.
 *
 * Keep the submitted ID order in the authenticated payload and receipt. Only
 * the settlement list and emitted deadlines use decision order. Sorting the
 * payload here would change command identity on retry. The contract also owns
 * the continuation cursor and defers reconciliation until the final page.
 */
export function orderAdvanceCalendar(state,input,context) {
  return evaluateAdvanceCalendar(state,input,context)
}
