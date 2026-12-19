import {guns} from './field-kit.js'
import {clamp} from './geo.js'

// Re-orchestrate the existing licensed stage recordings. Each entry sets
// report pitch and level, close mechanism, mechanism pitch and return gain.
// Manual actions get their own strokes on the animation clock below.
const voices={
  pistol:        [1.02,.69,'snap',1.31,.104],
  revolver:      [.81,.76,'switch',.91,.159],
  machinepistol: [1.17,.46,'parts',1.47,.091],
  smg:           [.98,.49,'snap',1.24,.116],
  pdw:           [1.09,.51,'switch',1.39,.084],
  carbine:       [1.14,.59,'rack',1.36,.131],
  assault:       [1,  .61,'snap',.97,.143],
  bullpup:       [1.08,.57,'parts',1.26,.123],
  support:       [.83,.65,'rack',.95,.165],
  lever:         [1.12,.73,'buckle',1.04,.139],
  bolt:          [.96,.79,'switch',.85,.171],
  marksman:      [1.06,.75,'rack',1.12,.149],
  pump:          [.99,.82,'parts',.86,.185],
  double:        [.86,.85,'switch',.81,.209],
  launcher:      [.99,.66,'knock',.67,.184]
}
export const weaponCues={}
for(const [id,gun] of Object.entries(guns)){
  const [base,gain]=voices[gun.family]
  const pitch=base*clamp(1.13-.14*gun.weight+.043*Math.sin(gun.variant*5.19)+.009*Math.cos(gun.number||0),.82,1.12)
  const spacing=Math.min(.15,gun.period*.39)
  weaponCues[id]=[gun.voice,gain,gun.period<.13?7:8,spacing,pitch,gun.period<.15?.041:.027]
}
// The specialist props have their own envelopes and no metallic ejection.
weaponCues.fw188=['comet',.32,7,.075,.74,.083]
weaponCues.fw189=['snap',.67,8,.091,1.62,.043]
weaponCues.fw190=['throw',.5,7,.14,1.46,.058]
for(const id of ['fw060','fw078']){
  weaponCues[id][1]*=.53
  weaponCues[id][4]*=.87
}
const ejection={auto:0,slide:0,bolt:.22,lever:.22,pump:.22}

// Only the direct report competes with urgent game cues. Keep foley and
// echoes at lower priority, within the same mixer limits as footsteps.
export function reportLayers(s,g,plan,rel,amp,origin){
  const gun=guns[plan.event]
  if(!gun)return
  const [,level,latch,pitch,tail]=voices[gun.family]
  const t=s.ctx.currentTime
  if(origin){
    // A defender's report comes from their end of the firing line. Return
    // a short room slap through the same opening, never the player's last
    // impact, shoulder latch or case landing at the listener's feet.
    const inside=!!g.space?.room?.(origin.p,origin.y)
    const bounce={...rel,cutoff:Math.min(rel.cutoff,inside?3350:1540),pan:rel.pan*.72}
    s.layer(plan.family,tail*amp*(inside?1.19:.79),plan.rate*.84,
      inside?.039:.158,'effects',2,bounce,plan.room*.53)
    s.field.disturb(g,t)
    return
  }
  const inside=!!g?.room,metro=g?.space?.metro?.(g.p,g.y)
  if(gun.number>=188){
    if(gun.number===188&&s.due('jet',t,.37))s.layer('kindle',.341*amp,1.38,.027,'effects',5,rel,plan.room)
    if(gun.number===189)for(const delay of [.038,.077,.129])s.layer('switch',.192*amp,1.77,delay,'effects',4,rel,plan.room)
    if(gun.number===190){
      s.layer('swing',.291*amp,1.47,.023,'effects',5,rel,plan.room)
      s.layer('buckle',.193*amp,1.13,.002,'effects',5,rel,plan.room)
    }
    return
  }
  const fx=g?.shotFX?.id===plan.event?g.shotFX:null
  const point=fx?.point,dx=point?point.p[0]-g.p[0]:0,dz=point?point.p[1]-g.p[1]:0
  const d=point?Math.hypot(dx,dz):46
  const nearWall=fx?.surface==='wall'&&d<21
  const side=g?.shoulder<0?-1:1
  const pan=clamp(rel.pan+side*.18,-1,1)
  const fast=gun.period<.18
  const smallRoom=inside&&!g.room.hall
  // A running burst shares one diffuse return. A visible nearby surface
  // gives an earlier, brighter slap than the distant open countryside.
  if(gun.number!==60&&gun.number!==78&&s.due('gunEcho',t,.24)){
    const delay=metro?.076:smallRoom?.029:inside?.067:nearWall?.041+d*.004:s.randomBetween(.142,.231)
    const cutoff=metro?3100:smallRoom?4900:inside?3260:nearWall?2540:1340
    const bounce={...rel,cutoff:Math.min(rel.cutoff,cutoff),pan:-side*s.randomBetween(.26,.63)}
    s.layer(plan.family,tail*amp*(inside?1.16:1),plan.rate*s.randomBetween(.79,.91),
      delay,'effects',2,bounce,plan.room*.57)
    if(metro)s.layer(plan.family,tail*amp*.69,plan.rate*.73,.217,'effects',2,
      {...bounce,pan:-bounce.pan,cutoff:1340},.74)
  }
  if(!fast||s.due('gunLatch',t,.106)){
    const delay=Math.min(.119,gun.period*.41)
    const close={...rel,pan,cutoff:Math.min(rel.cutoff,13500)}
    s.layer(latch,level*amp*(g?.firstPerson?.34:.236),pitch*s.randomBetween(.92,1.09),
      delay,'effects',4,close,plan.room*.31)
  }
  // The cases are already loose in the world. Their landing can outlive
  // the held prop, but only hard surfaces earn a separate, quiet voice.
  const eject=gun.family==='launcher'?undefined:ejection[gun.action]
  if(g&&eject!==undefined&&s.due('gunCase',t,.32,.46)&&
     (inside||g.support||g.space?.road?.(g.p)?.d<6.2)){
    const landing={...rel,pan:side*s.randomBetween(.39,.72),cutoff:Math.min(rel.cutoff,11000)}
    const delay=eject+s.randomBetween(.716,.783)-(g.crouch?.108:0)
    s.layer('parts',amp*(inside?.113:.078),s.randomBetween(1.44,1.92),delay,
      'effects',2,landing,plan.room*.7)
  }
  // The simulation already creates a spatial hit voice for each body.
  // Use the world contact only for independent environmental feedback.
  const surface=fx?.surface
  if((surface==='wall'||surface==='water'||surface==='ground')&&s.due('surfaceHit',t,.099)){
    const family=surface==='wall'?'parts':surface==='water'?'wet':'pave'
    const offset=(dx*Math.cos(g.camYaw)+dz*Math.sin(g.camYaw))/Math.max(1.5,d)
    const contact={...rel,pan:clamp(offset*.87,-1,1),cutoff:Math.min(rel.cutoff,11800/(1+.071*d))}
    s.layer(family,.317*amp/(1+.069*d),s.randomBetween(.83,1.37),
      .021+.0046*d,'effects',3,contact,plan.room)
  }
  s.field.disturb(g,t)
}

const cycle={
  pump:[[.406,'rack',.261,.83],[.68,'snap',.213,.85]],
  bolt:[[.474,'parts',.219,1.11],[.727,'snap',.205,1.13]],
  lever:[[.332,'rack',.174,1.07],[.594,'buckle',.218,.96]]
}
const magazine=[[.164,'parts',.155,1.17],[.764,'rack',.182,1.14],[.884,'switch',.173,.84]]
const loading={
  cylinder:[[.232,'buckle',.218,.87],[.821,'snap',.235,.89]],
  break:[[.232,'knock',.205,.89],[.821,'rack',.262,.75]],
  tube:[[.688,'panel',.248,.76]]
}

// Observe actual pose progress, including interruptions. Avoid long delayed
// audio nodes that would continue cycling after a holster, dodge or menu.
export function actionFoley(s,g){
  const event=g?.reload||g?.shotFX
  if(!event||event.id!==g.equip.gun||g.dead){s.action=null;return}
  if(event!==s.action){
    s.action=event
    const gun=guns[event.id]
    s.strokes=g.reload?loading[gun.action]||magazine:gun.number===190?null:cycle[gun.action]
    s.stroke=0
  }
  if(!s.strokes||s.stroke===s.strokes.length)return
  const gun=guns[event.id]
  const f=g.reload?event.progress:(g.time-event.time)/gun.period
  const start=s.stroke
  while(s.stroke<s.strokes.length&&s.strokes[s.stroke][0]<=f)s.stroke++
  if(start===s.stroke||f>=1)return
  const [,family,gain,pitch]=s.strokes[s.stroke-1]
  s.layer(family,gain,pitch*s.randomBetween(.94,1.06),0,'effects',5,
    undefined,g.room?.327:.018)
}
