import {clamp} from './geo.js'

// Animation reads this odometer once per drawn pose. Only count motion the
// controller asked for along the path actually travelled. A push out of a
// wall, moving platform, world rebase or saved position supplies no stride.
export function groundStep(actor,from,to,requested,supported=true){
  const meter=actor.groundTravel??Object.defineProperty(actor,'groundTravel',{
    value:{distance:0,last:0}
  }).groundTravel
  const x=to[0]-from[0],z=to[1]-from[1],len=Math.hypot(x,z)
  const along=supported&&len>1e-7?(x*requested[0]+z*requested[1])/len:0
  meter.last=clamp(along,0,len)
  meter.distance+=meter.last
}

// Distance per complete left/right cycle. Short grounded steps use a flat
// sole in stance and a heel-leading arc in swing. Timings are expressed in
// cycles so stops, crouch transitions and diagonals share a contact clock.
export const steps={
  contact:{lead:.11,sprintDelay:.047,otherFoot:.5},
  side:{stride:1.02,lift:.104,stance:.169,halfWidth:.079},
  back:{stride:1.37,lift:.104,stance:.213},
  lowSide:{stride:.912,lift:.069,stance:.193},
  lowBack:{stride:1.06,lift:.076,stance:.227},
  push:{hold:.206,release:.524,end:.933},
  brake:{hold:.146,release:.349,end:.391},
  cut:{land:.061,hold:.104,release:.201,end:.24},
  pivot:{quarter:Math.PI/2,half:Math.PI,plant:.115,land:.942}
}

export function walkingStride(actor,forward,side){
  const {back,jog,sprint,crouch}=actor
  const run=(1-jog)*1.42+jog*(2.69+sprint*.74)
  const high=forward*run+side*(steps.side.stride+jog*.64)+back*steps.back.stride
  const low=forward*(1.4+jog*.18)+side*steps.lowSide.stride+back*steps.lowBack.stride
  return high+(low-high)*crouch
}
