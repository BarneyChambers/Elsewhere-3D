import {Vector3 as V,Quaternion as Q} from 'three'
import {clamp} from '../geo.js'

export const position=b=>new V().setFromMatrixPosition(b.matrixWorld)
export const rotation=b=>new Q().setFromRotationMatrix(b.matrixWorld)
export const forward=new Q().setFromAxisAngle(new V(0,1,0),Math.PI/2)
export function orient(bone,world){
  bone.quaternion.copy(rotation(bone.parent).invert().multiply(world)).normalize()
  bone.updateMatrixWorld(true)
}
export const smooth=x=>clamp(x)**2*(3-2*clamp(x))
export const bootHeights={hiker:.161,'female-mechanic':.141,fisherman:.151}

export function reachShoulders(hands){
  // Rotate the clavicle toward the outside grip. This allows a short
  // rider to steer wide bars without folding their head into the tank.
  for(const {hand,goal,length} of hands){
    const shoulder=hand.upper.parent
    for(let i=0;i<5;i++){
      const start=position(shoulder),joint=position(hand.upper)
      const gap=joint.distanceTo(goal)-length+.008
      if(gap<=.001)break
      const a=joint.sub(start).normalize(),b=goal.clone().sub(start).normalize()
      const swing=new Q().setFromUnitVectors(a,b)
      const step=new Q().slerp(swing,Math.min(.61,gap*12)).multiply(rotation(shoulder))
      orient(shoulder,step)
    }
  }
}
