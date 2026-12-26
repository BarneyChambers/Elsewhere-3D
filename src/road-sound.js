import {add,clamp,normal} from './geo.js'
import {runningGear} from './coach/plan.js'
import {roadContact} from './road-grip.js'
import {poolAt,roadWetness} from './road-water.js'
import {insideCab,surfaceProfile} from './audio-space.js'

// At most one tyre and one loose-surface recording. Aggregate the
// supported wheel loads before computing gain so an axle crossing the
// edge of the carriageway doesn't double the total acoustic energy.
function track(family){
  return {family,mass:0,gain:0,pitch:0,cut:0,pan:0}
}
function contribute(track,weight,gain,pitch,cut,pan){
  track.mass+=weight
  track.gain+=weight*gain
  track.pitch+=weight*pitch
  track.cut+=weight*cut
  track.pan+=weight*pan
}

export function tyreMix(g,v,m){
  if(!m||v.airborne||v.tumble)return null
  const load=v.supported
  const total=load?load[0]+load[1]+load[2]+load[3]:1
  if(!(total>.001))return null
  const hard=track('tyre'),loose=track('gravel'),wet=roadWetness(g)
  const yaw=(v.yaw||0)-(g.camYaw||0),side=Math.cos(yaw),along=Math.sin(yaw)
  const fast=1-Math.exp(-Math.max(0,m.speed-12)/27)
  const cabin=g.cockpit&&insideCab(g)
  const [,baseGain,basePitch,baseCut]=surfaceProfile(v.surface)
  const volume=m.road/baseGain*(1+.24*fast)*(cabin?.77:1)
  const spin=m.roadRate/basePitch+.53*fast
  const treble=(m.roadCut/baseCut+.31*fast)*(cabin?.58:1)
  // Use the chassis telemetry for a uniform dry road. Only mixed or
  // damp contact needs four read-only samples at the actual track width.
  const sample=v.p&&v.u&&g.space?.get&&g.space?.height&&
    (v.roadLabel==='Mixed'||!v.surface||wet||g.leaks?.size)
  const fit=sample&&runningGear(v),axis=fit&&normal(v.u)
  let rubber=0,frictionPan=0
  for(let i=0;i<4;i++){
    const w=load?load[i]/total:.25
    if(!w)continue
    const sign=fit?.single&&i>1?0:i%2?1:-1
    const pan=sign*side*.43+(i>1?.17:-.17)*along
    let material=v.surface,rough=v.rough,water=wet
    if(fit){
      const p=add(add(v.p,v.u,fit.axle[i>>1]),axis,sign*(fit.z-.11))
      const d=g.space.get(p)
      if(d?.roads&&d.features){
        const y=g.space.height(p,v.y),pool=poolAt(g,p,y)
        const lane=roadContact(g.space,p,g.packSnow>.48,wet>.66||pool>.66,y)
        material=lane.name;rough=lane.bump
        water=Math.max(pool,lane.covered?0:wet)
      }
    }
    const [family,level,pitch,cut,bite]=surfaceProfile(material)
    const paved=family==='tyre'
    const texture=paved?clamp(((rough??.002)-.001)/.023):0
    const spray=material==='snow'?0:water*(paved?1:.34)
    contribute(paved?hard:loose,w,level*(1+.24*spray+.17*texture),pitch*(1+.077*texture),
      cut*(1+.29*texture)+1750*spray,pan)
    // Coarse setts and patched asphalt have a low rattle under the hiss.
    if(texture>.25)contribute(loose,w*(texture-.25)*.28,.55,.59,1360,pan)
    const rub=w*(bite*(1-.39*spray))**2
    rubber+=rub;frictionPan+=rub*pan
  }
  for(const layer of [hard,loose])if(layer.mass){
    layer.gain*=volume/Math.sqrt(layer.mass)
    layer.pitch*=spin/layer.mass
    layer.cut*=treble/layer.mass
    layer.pan=clamp(layer.pan/layer.mass+m.pan*side*.19,-.75,.75)
  }
  const pan=frictionPan/Math.max(.001,rubber)+m.pan*side*.65
  return {hard,loose,cabin,pan:clamp(pan,-.76,.76),squeal:m.slide*.24*Math.sqrt(rubber)*(cabin?.78:1)}
}

export function tyres(sound,g,v,m){
  const mixer=sound.mixer,contact=tyreMix(g,v,m)
  if(!contact){
    for(const key of ['road','shoulder','rubber','links'])mixer.releaseLoop(key,.042)
    sound.sliding=false
    return
  }
  const {hard,loose,cabin,pan,squeal}=contact
  // Keep both playheads through a split surface, even as the heavier
  // side changes. Promote the survivor when the other surface ends.
  const existing=mixer.loops.get('road')?.plan.family
  const soft=!hard.mass||loose.mass&&(existing?existing==='gravel':loose.gain>hard.gain)
  const main=soft?loose:hard,other=soft?hard:loose
  if(mixer.loops.get('shoulder')?.plan.family===main.family)mixer.promoteLoop('shoulder','road')
  mixer.loop('road',main.family,main.gain,main.pitch,main.cut,main.pan,'effects',0,.047)
  mixer.loop('shoulder',other.family,other.gain,other.pitch,other.cut,other.pan,'effects',0,.047)
  mixer.loop('rubber','rubber',squeal,.812+.228*m.slide+.194*clamp(m.speed/28),
    2150+m.slide*2040,pan,'effects',0,.042)
  if(v.chains&&m.speed>.42)mixer.loop('links','chainRoll',clamp(m.speed/5)*.079,
    clamp(m.speed*.093,.321,2.5),cabin?2040:5280,pan,'effects',0,.044)
  else mixer.releaseLoop('links')
  if(m.skid&&!sound.sliding)sound.play('skid',g,null,.369*m.slide,undefined,{loose:hard.mass<.42})
  sound.sliding=m.skid||sound.sliding&&m.slide>.072
}
