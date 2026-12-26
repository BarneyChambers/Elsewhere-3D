import {clamp} from './geo.js'
import {drivingMix,waitingToStart} from './audio-space.js'
import {isBike} from './cycles/catalogue.js'
import {impactNoise} from './impact-noise.js'

// Samples run at the motion cadence, never per wheel or listener. Use
// the same load, tachometer and road blend as the engine mix. Preserve
// the separate pedal, electric and motorbike curves from riding.js.
export function motorReach(g){
  if(g.helm){
    const b=g.helm,plan=b.plan
    const pace=clamp(Math.hypot(b.v,b.drift)/plan.speed)
    const wash=37*Math.sqrt(pace)
    if(!b.hp||!b.fuel)return wash
    const power=Math.abs(b.throttle)
    if(plan.drive==='electric')return 2.6+power*13+wash
    return Math.min(128,(.75+.25*clamp(plan.kw/148))*(31+power*61+wash))
  }
  if(g.pilot)return Math.min(128,46+g.pilot.throttle*68+g.speed*.21)
  const v=g.vehicles?.[g.driving]
  if(!v||isBike(v))return g.volume
  if(waitingToStart(g))return 0
  const mix=drivingMix(v)
  if(!mix)return 0
  const {running,speed,load,rpm,slide,road}=mix
  const tyres=road*54+slide*23
  if(!running)return Math.min(74,tyres+(v.airborne?0:speed*1.74))
  return Math.min(128,23+22*load+13*clamp((rpm-1150)/4100)+Math.min(61,speed*1.85)+tyres)
}

// Latches, luggage and boarding are brief physical contacts, separate
// from a sustained engine. Only the authoritative seat can produce one.
export function vehicleContact(g,v,id,radius,p=v.p,y=v.y){
  g.sound(id,p,1,y)
  if(radius>0)impactNoise(g,p,y,radius,{vehicle:v.id})
}
