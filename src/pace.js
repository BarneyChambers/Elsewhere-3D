import {clamp} from './geo.js'

// Horizontal metres per second. Pursuit is tied to the survivor's healthy
// sprint, never to an instantaneous velocity that falls to zero when idle.
export const RUN_SPEED=5.69
export const WALK_SPEED=3.03
export const PURSUIT_SPEED=RUN_SPEED*.95
export function mobility(g){
  return clamp(1-g.pain*.0032-(g.water<7?.17:0)-(g.load>g.capacity?.39:0),.52,1)
}
export function exert(g,dt){
  g.stamina=Math.max(0,g.stamina-dt*(g.equip.feet==='boots'?5.7:8.39)/(1+.035*g.skill('fitness')))
  g.train('fitness',dt*.49)
}
