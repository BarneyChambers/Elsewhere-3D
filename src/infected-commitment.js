import {clamp,dot,hash,roll} from './geo.js'
import {armReach} from './swipe-contact.js'
import {contact} from './infected-motion.js'

// The attack clock runs down from one. The movement controller and
// development trace use the same three boundaries as the turn limiter.
export const swipeRate=1.37,plantAt=.78,recoverAt=.23

// Contact uses the baked palm at 54% of the clip. The shoulders can
// track early, then commit through contact and the rake. Integrate the
// time inside each part of the clip, including on a long simulation tick.
export function swingTurn(attack,dt){
  if(!attack)return 5.8*dt
  const travel=dt*swipeRate
  const early=clamp(attack+travel-plantAt,0,travel)
  const recovery=clamp(recoverAt-attack,0,travel)
  return 5.8*(early+recovery)/swipeRate
}

// The hips have to get over the leading foot before driving the next
// stride. Recoil and hands-on traversal have their own motion controllers.
export function turnStride(angle){
  const error=Math.abs(angle)
  if(error<=.52)return 1
  if(error>=1.51)return 0
  const x=(1.51-error)/.99
  return x*x*(3-2*x)
}

// A moving victim can simply walk out of a standing swipe. Match the
// outward component of the last observed stride, limited to the speed
// already achieved. A sudden reversal after the plant still beats it.
export function closingStride(z,u,pursuit){
  if(!z.seenVelocity||z.observedAt==null||z.missing||z.flight||z.support||z.stagger>0)return 0
  const speed=Math.min(pursuit,z.speed,dot(z.seenVelocity,u))
  return speed>.3?speed:0
}
export function runningReach(z,approach,now,speed){
  const gap=Math.min(speed,1)*.13
  // Compensate for the measured age of the last eye check and the
  // final approach easing. No live position is used to steer between
  // samples. Preserve planted stationary strikes.
  const drift=speed*(clamp(now-z.observedAt,0,.12)+1/12)
  return approach+gap+drift
}

// The collision volume includes a padded shoulder. A pursuer who is
// overtaking can carry enough of that speed to reach the coat at the
// contact frame. Never accelerate into the swing or retarget the step.
export function swingStride(z,closing,gap,reach,pursuit){
  const distance=Math.max(0,gap-(armReach(z,reach)-.23))
  return Math.min(pursuit,z.speed,closing+distance*swipeRate/contact)
}

// Check only neighbours reaching for this same body. A swing from the
// same shoulder crowds the approach longer than one on the far side.
// No global target list, reserved slots or coordination across floors.
export function canSwing(z,p,target,bins,key,swings,gap,reach){
  // Shorter rigs must take the last step before planting. Otherwise
  // the second row repeatedly starts a miss and blocks the first.
  // The outside of a hull has its own contact volume.
  if(reach!=null&&gap>=armReach(z,reach))return false
  const x=z.p[0]-p[0],y=z.p[1]-p[1],distance=Math.hypot(x,y)
  const facing=y*Math.cos(z.yaw)-x*Math.sin(z.yaw)
  if(facing<distance*.44)return false
  for(let i=z.i-2;i<=z.i+2;i++)for(let j=z.j-2;j<=z.j+2;j++){
    const pack=bins[key(i,j)]
    if(!pack)continue
    for(const a of pack){
      if(a===z||a.i!==i||a.j!==j||a.attack<.29||a.hp<=0||a.ragdoll||a.stagger>0||
        a.targetSeat!==z.targetSeat||!!a.metro!==!!z.metro||swings.get(a)!==target)continue
      const u=a.p[0]-p[0],v=a.p[1]-p[1],near=Math.hypot(u,v)
      if(near>1.62)continue
      // Opposite sides of a Horde wave may launch on the very same
      // tick. Once either wind-up is in motion, keep the usual gap.
      const alignment=x*u+y*v
      if(z.force&&a.attack===1&&alignment<-.35*near*distance)continue
      const across=alignment<-.2*near*distance
      const pause=(across?.15:.35)+.1*roll(hash(z.id),182)
      if(a.attack>1-pause*swipeRate)return false
    }
  }
  return true
}
