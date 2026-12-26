import {endurance} from './skills.js'
import {clamp,hash,decay} from './geo.js'
import {garmentFit} from './garment-care.js'
import {issued} from './wardrobe/ratings.js'

// Horizontal metres per second. Pursuit is tied to the survivor's healthy
// sprint, never to an instantaneous velocity that falls to zero when idle.
export const RUN_SPEED=5.69
export const WALK_SPEED=3.03
export const swimSpeed=immersion=>2.03-.41*immersion
export const CREEP_SPEED=.72
export const CROUCH_SPEED=1.22
export const CROUCH_RUN_SPEED=2.76
export const MIN_PURSUIT_SPEED=RUN_SPEED*.2
export const PURSUIT_SPEED=RUN_SPEED*.99

// Pure horizontal integration shared by ordinary walking and replay. Callers
// own collisions and any effects, exertion or other consequential state.
export function stride(velocity,motion,vel,air,attack,dt){
  const friction=air?4:attack?24:vel?12:19
  for(let k=0;k<2;k++)velocity[k]=decay(velocity[k],motion[k]*vel,friction,dt)
}

// One inclusive roll per identity, independent of model, health and time of day.
// The same hash upgrades existing saves without changing any other spawn rolls.
export function pursuitSpeed(id,seed){
  const percentage=20+hash('pursuit/'+id,seed)%80
  return RUN_SPEED*(percentage/100)
}
export function mobility(g){
  return clamp(1-g.pain*.0032-(g.wellbeing?.legs||0)*.0025-(g.water<7?.17:0)-(g.load>g.capacity?.39:0),.52,1)
}
export function exert(g,dt){
  const cost=.839-(issued[g.equip.feet]?.staminaSaving??0)*garmentFit(g,g.equip.feet)
  g.stamina=Math.max(0,g.stamina-dt*cost/endurance(g.skill('fitness')))
  g.train('fitness',dt*.49)
}
