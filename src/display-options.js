// Preflight may create the WebGL context before the renderer. Only the
// full-screen colour pass targets the canvas. Scene, reflection, actor
// and shadow passes each carry their own offscreen depth attachment.
export const gameCanvasOptions=Object.freeze({
  powerPreference:'high-performance',antialias:false,alpha:false,depth:false,stencil:false
})

// Modes are device preferences. The live renderer, sound and menus keep the
// same settings object across media changes, reset and survivor switches.
export const displayDefaults=Object.freeze({motionMode:0,flashMode:0,textScale:100,hudScale:100,highContrast:false,captionMode:0,captionDirection:0,impactMode:0})
export const displayScales=Object.freeze([100,125,150,200])
export const qualityNames=Object.freeze(['Performance','Balanced','High'])

// Combat visibility, hit poses and warning budgets follow the player's
// chosen preset. Only cosmetic detail follows the adaptive step.
export const selectedQuality=view=>view.settings?.quality??view.quality
export const flashesAllowed=(s={})=>s.flashMode===2||s.flashMode!==1&&s.motion!==false

export function loadDisplay(saved){
  const options={...saved}
  // Old versions persisted the old default (true) even for volume changes.
  // Preserve an explicit request for a still camera. Let other old profiles
  // start following their operating system like a new installation.
  if(options.motionMode==null&&options.motion===false)options.motionMode=1
  for(const key of ['motionMode','flashMode','captionMode','captionDirection','impactMode'])if(![1,2].includes(options[key]))options[key]=0
  for(const key of ['textScale','hudScale'])if(!displayScales.includes(options[key]))options[key]=100
  options.highContrast=options.highContrast===true
  return options
}

export function applyDisplay(settings,systemReduced,root){
  settings.motion=settings.motionMode===2||settings.motionMode!==1&&!systemReduced
  root.dataset.motion=settings.motion?'full':'reduced'
  root.dataset.flashes=flashesAllowed(settings)?'full':'reduced'
  root.dataset.text=String(settings.textScale)
  root.dataset.hud=String(settings.hudScale)
  root.dataset.contrast=settings.highContrast?'high':'standard'
  const message=root.querySelector('#effectStatus')
  if(message&&message.textContent!==effectStatus(settings))message.textContent=effectStatus(settings)
}
export function effectStatus(s){
  return 'Motion '+(s.motion===false?'reduced':'full')+' · Flashes '+(flashesAllowed(s)?'full':'reduced')
}
