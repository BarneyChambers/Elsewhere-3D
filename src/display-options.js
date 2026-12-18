// Modes are device preferences. The live renderer, sound and menus keep the
// same settings object across media changes, reset and survivor switches.
export const displayDefaults=Object.freeze({motionMode:0,flashMode:0})
export const flashesAllowed=(s={})=>s.flashMode===2||s.flashMode!==1&&s.motion!==false

export function loadDisplay(saved){
  const options={...saved}
  // Old versions persisted the old default (true) even for volume changes.
  // Preserve an explicit request for a still camera. Let other old profiles
  // start following their operating system like a new installation.
  if(options.motionMode==null&&options.motion===false)options.motionMode=1
  for(const key of ['motionMode','flashMode'])if(![1,2].includes(options[key]))options[key]=0
  return options
}

export function applyDisplay(settings,systemReduced,root){
  settings.motion=settings.motionMode===2||settings.motionMode!==1&&!systemReduced
  root.dataset.motion=settings.motion?'full':'reduced'
  root.dataset.flashes=flashesAllowed(settings)?'full':'reduced'
  const message=root.querySelector('#effectStatus')
  if(message&&message.textContent!==effectStatus(settings))message.textContent=effectStatus(settings)
}
export function effectStatus(s){
  return 'Motion '+(s.motion===false?'reduced':'full')+' · Flashes '+(flashesAllowed(s)?'full':'reduced')
}
