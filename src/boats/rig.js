import {clamp} from '../../Elsewhere/src/math.js'

// Local targets for the seated body. The shaft and grip use the same
// tilt and angle here and in the animated model.
export const wheelTilt=.47
export const wheelAngle=steer=>clamp(steer,-1,1)*1.19
export const wheelRadius=p=>p.layout==='race'?.154:.172
export function wheelPoint(p,a){
  const [x,y,z]=p.wheel
  const r=wheelRadius(p)
  return [x+Math.cos(a)*r,y+Math.sin(a)*r*Math.cos(wheelTilt),z-Math.sin(a)*r*Math.sin(wheelTilt)]
}
export function tillerPoint(p,steer){
  const [x,y,z]=p.helm.p,a=clamp(steer,-1,1)*.48
  return [x-.32+.239*Math.sin(a),y+.158,z+.116+.239*(1-Math.cos(a))]
}

export function boatRider(plan,seat=0,steer=0){
  const s=plan?.seats?.[seat]
  if(!s)return
  const [x,y,z]=s.p,[fx,fy,fz]=s.feet
  const leftHand=seat? [x-.191,y+.146,z-.321]:plan.tiller?tillerPoint(plan,steer):
    wheelPoint(plan,Math.PI-.316-wheelAngle(steer))
  const rightHand=seat||plan.tiller?[x+.191,y+.146,z-.321]:wheelPoint(plan,.316-wheelAngle(steer))
  return {...s,seat:s,leftHand,rightHand,leftFoot:[fx-.133,fy,fz],rightFoot:[fx+.133,fy,fz]}
}
