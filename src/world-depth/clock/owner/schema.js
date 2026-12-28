import {advanceCalendar} from '../contract.js'

/**
 * @typedef {number|string} CalendarCounter Unsigned safe integer, or its
 * canonical decimal string above MAX_SAFE_INTEGER through 18446744073709551615.
 * @typedef {object} CalendarInput
 * @property {CalendarCounter} tick Absolute count of admitted active ticks.
 * @property {CalendarCounter} gameMs Absolute milliseconds since Monday midnight.
 * @property {'step'|'rest'|'travel'|'unload'} phase
 * @property {'explore'|'survival'|'horde'} mode
 * @property {string[]} events Dense page of 0–64 distinct nonempty exact IDs.
 * @property {boolean} paused Offline pause or live private-host menu.
 */

/**
 * All six fields are required own enumerable data properties. Pass the
 * original record through synchronously so the contract can distinguish
 * missing keys, accessors, extra keys and malformed counters. Rebuilding it
 * here would erase those distinctions and could invoke caller getters.
 * The contract owns validation order, refusal receipts, admitted ticks,
 * retained clocks, settlement pages and replay of saved commands.
 * @param {object} state Saved calendar checkpoint and history.
 * @param {CalendarInput} input Exact command payload.
 * @param {object} context Authenticated host context and command.
 */
export function schemaAdvanceCalendar(state,input,context) {
  return advanceCalendar(state,input,context)
}
