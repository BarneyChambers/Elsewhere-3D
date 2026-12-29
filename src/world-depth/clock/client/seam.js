import {unavailableAdvanceCalendar} from './unavailable.js'

// The host supplies the admitted frame in every phase. A restored clock
// still needs a fresh or verifiably replayed owner reply. Only the caller
// can publish the proposal after checking the rest of the game state.
export function seamAdvanceCalendar(game,phase='refresh') {
  if(phase==='startup'||phase==='refresh'||phase==='rejoin'){
    return unavailableAdvanceCalendar(game)
  }
  // Never reach into the host or invoke a property accessor on bad input.
  const next=game&&typeof game==='object'
    ?Object.getOwnPropertyDescriptor(game,'calendar')?.value:undefined
  return {ok:false,next,events:[],reason:'invalid_phase',receipt:{field:'phase',previous:null},
    recovery:true,fresh:false,deltaMs:0,
    ui:{status:'refused',preview:null,inputLocked:false,action:'request_frame',
      message:'Request a verified calendar update from the host.'}}
}
