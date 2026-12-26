import {guns} from './field-kit.js'
import {clamp,hash,roll,TAU} from './geo.js'
import {head} from './injury.js'
import {aimBreath,recoil} from './field-motion.js'

// Fictional game tuning. Movement error, impulse per shot, error at full
// bloom, start of damage fade, horde hearing distance and optional fan.
// Each column is independent. The support family trades a very steady
// planted hold for the largest penalty when moving with a long burst.
const families={
  pistol:        [.028,.32,.039,23,43],
  revolver:      [.032,.46,.042,29,57],
  machinepistol: [.034,.38,.071,16,42],
  smg:           [.031,.29,.052,19,49],
  pdw:           [.023,.32,.046,21,46],
  carbine:       [.027,.29,.039,30,55],
  assault:       [.035,.37,.042,34,62],
  bullpup:       [.029,.34,.045,31,58],
  support:       [.063,.25,.032,36,72],
  lever:         [.038,.46,.041,38,60],
  bolt:          [.049,.47,.038,46,69],
  marksman:      [.046,.42,.036,42,64],
  pump:          [.037,.48,.051,14,67,.115],
  double:        [.042,.60,.064,11,72,.143],
  launcher:      [.058,.61,.043,46,77]
}

function tune(gun){
  const [move,impulse,bloom,fade,noise,fan=0]=families[gun.family]
  const balance=clamp(.94+.36*(gun.weight/gun.mass-.7),.83,1.17)
  const marksman=(gun.family==='marksman'||gun.family==='bolt')&&gun.number!==190
  const long=gun.family==='bullpup'||gun.family==='assault'||gun.family==='support'
  const profile={
    move:move*balance,impulse:impulse*clamp(.73+gun.kick*3.7,.84,1.23),
    bloom:bloom*balance,fade,noise:Math.round(noise*(.85+.15*gun.weight)),
    fan:fan*clamp(1.08-.08*gun.weight,.86,1.12),limit:gun.limit,
    tumble:fan?11:marksman?9:long?4.75:gun.family==='lever'?6:0,
    injury:fan?15:marksman?46:long?6:gun.family==='lever'?18:0
  }
  if(gun.number===60||gun.number===78)profile.noise=gun.number===60?21:26
  if(gun.number===188)Object.assign(profile,{range:9,noise:31,fan:.145,limit:4})
  if(gun.number===189)Object.assign(profile,{range:9.5,noise:12})
  if(gun.number===190)profile.noise=9
  return profile
}
export const handling=Object.fromEntries(Object.entries(guns).map(([id,gun])=>[id,tune(gun)]))

// A settled shoulder hold clears a low sill. The private host can
// recover this height from an accepted stance and weapon, without
// trusting a camera position. Tubes retain their lower launch point.
export function muzzleHeight(id,y,crouch,focus){
  const raised=focus&&guns[id].family!=='launcher'&&id!=='fw190'
  return y+(crouch?(raised?1:.97):raised?1.43:1.37)
}

// Recover by elapsed simulation time, with no per-frame updates or
// persistent save fields. Stowing, switching and reloading clear the burst.
function remaining(g,id){
  const prev=g.shotFX
  if(!prev?.heat||prev.id!==id||g.reload)return 0
  const age=g.time-prev.time
  return age>=0&&age<.57?prev.heat*(1-age/.57)**1.4:0
}
export function dispersion(g){
  const id=g.equip.gun,style=handling[id]
  if(!style||g.focus&&g.holdingBreath)return 0
  const movement=clamp(((g.speed||0)-.08)/3,0,1.65)
  const cone=movement*style.move+remaining(g,id)*style.bloom
  return cone*(g.focus?.37:1)*(g.crouch?.67:1)
}

// A dedicated world receives look angles and stance but has no rendered
// camera. Reconstruct the focused ray from those controls on the server.
// Keep the original flat hip shot for headless, unfocused simulation.
export function fieldRay(g,height){
  if(g.aim)return g.aim
  const focused=g.focus||g.firstPerson
  const response=focused&&recoil(g)
  const breath=aimBreath(g)
  const yaw=g.camYaw+(response?.yaw||0)+(breath?.yaw||0)
  const pitch=focused?clamp(g.pitch+(response?.pitch||0)+(breath?.pitch||0),-1.2,1.27):0
  const y=g.firstPerson?g.y+(g.crouch?1.072:1.569):height
  const c=Math.cos(pitch)
  return {p:g.p,y,axis:[Math.sin(yaw)*c,-Math.sin(pitch),-Math.cos(yaw)*c]}
}

export function startShot(g,source){
  const id=g.equip.gun,gun=guns[id],style=handling[id],prev=g.shotFX
  // Carry the fraction of a frame that crossed a repeat boundary. Never
  // bank missed shots or accelerate the first shot after a pause.
  const late=prev?.id===id?g.time-prev.next:0
  g.cooldown=gun.period-(late>0&&late<Math.min(.055,gun.period*.65)?late:0)
  const spread=dispersion(g)
  const fx={
    id,time:g.time,next:g.time+g.cooldown,focused:g.focus,spread,
    heat:clamp(remaining(g,id)+style.impulse),count:0,down:0,hit:false
  }
  // The rested first shot goes straight through the crosshair. For a
  // moving shot, rotate a disk in the view plane into world coordinates.
  // Use the spent inventory count so camera frames and audio variation
  // never contribute to the simulation's random sequence.
  if(!spread)return {aim:source,fx}
  const seed=hash(id,g.seedInt^(g.bag.ammo||0))
  const angle=TAU*roll(seed,1),radius=Math.sqrt(roll(seed,2))*spread
  const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius
  const [a,b,c]=source.axis,h=Math.hypot(a,c)
  const u=h?a/h:0,v=h?c/h:-1,scale=1/Math.sqrt(1+radius*radius)
  const axis=[(a-v*x-u*b*y)*scale,(b+h*y)*scale,(c+u*x-v*b*y)*scale]
  return {aim:{...source,axis,spread},fx}
}

// Direct silhouette hits keep their priority over the outer fan. Distance
// scales from the survivor, so moving the camera cannot change the damage.
export function shotPower(id,distance,part,outer){
  const gun=guns[id],style=handling[id]
  if(style.range)return gun.power
  const far=clamp((distance-style.fade)/Math.max(10,46-style.fade))
  const scale=1-far*(style.fan?.47:.28)
  return gun.power*scale*(outer&&style.fan?.76:1)*(part===head?1.48:1)
}
