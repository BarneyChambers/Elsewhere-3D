import {commitAdvanceCalendar} from './commit.js'

/**
 * Propose one authenticated calendar page. Pass the original records through
 * once so validation, inspection and archived retries share the same decision.
 * The host publishes next and events together. A pending page keeps the clock
 * at its checkpoint until the host follows receipt.resume with no new ticks.
 * Discarding an unpublished proposal leaves the supplied save intact.
 */
export function publicAdvanceCalendar(state,input,context) {
  return commitAdvanceCalendar(state,input,context)
}
