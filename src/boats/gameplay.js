import {clamp,turn} from '../geo.js'
import {resetCompanionMotion,setDownCompanion,together} from '../company.js'
import {cancelField} from '../field-state.js'
import {immersion,depthAt} from '../swim.js'
import {boatWater} from '../boat-water.js'
import {vehicleContact} from '../vehicle-noise.js'
import {advanceHull,hullVelocity,stopBoat,floatBoat} from './motion.js'
import {boatApproach,leavePoint,passage,releaseHelm} from './berths.js'
import {releaseDockFocus,resumeDockFocus,retainDockPress} from './dock-prompt.js'

const notes={
  dry:'Shore contact',shallow:'Not enough water under the keel',drop:'Unsafe drop in water level',
  obstacle:'Hull contact',boat:'Another boat is in the way',bridge:'Insufficient bridge clearance'
}

export function recoveryTip(b){
  const direction=b.contact?.approach
  return direction<0?'Move ahead to clear':direction>0?'Reverse to clear':'Steer clear'
}

export function syncHelm(g,b){
  g.p=b.p;g.y=b.waterY;g.yaw=b.yaw
  g.velocity=hullVelocity(g.space,b)
  g.speed=Math.hypot(...g.velocity)
  g.room=g.prompt=g.aim=null
  g.swimming=g.crouch=g.air=g.sprint=g.vaultHint=false
  g.immersion=g.vertical=0
  if(g.helmSeat>0)return
  if(b.crew&&g.partner){
    const a=g.partner
    a.p=g.p.slice();a.y=g.y;a.yaw=g.yaw;a.speed=0
    a.ride=a.board=a.approach=a.vault=a.support=a.descent=null
    a.air=false;a.velocity=[0,0]
  }else b.crew=false
}

function abandon(g,b){
  // A changed seed or shoreline can invalidate a saved water column.
  // Recover both occupants on the regenerated surface, never inside a hull.
  const crew=!(g.helmSeat>0)&&b.crew&&g.partner
  releaseHelm(g)
  g.boats.delete(b.id)
  const a=g.space
  g.p=a.safeSpot(b.p,.36,true,12)??b.p.slice()
  g.y=a.ground(g.p);g.y=immersion(g,0)
  g.speed=0;g.velocity=[0,0]
  g.reindex()
  if(crew)setDownCompanion(g,crew)
  g.updateContext()
  releaseDockFocus(g,b)
  g.message('The shoreline changed here. Returned to the nearest open surface.',5)
}

function departure(g,b){
  const q=passage(g,b,b.p,b.yaw)
  if(q.ok){
    b.waterY=q.level;b.kind=q.kind;b.depth=q.depth
    b.waiting=b.checkWater=false
    return true
  }
  if(q.reason==='unloaded'){
    b.waiting=b.checkWater=true
    g.waitingTerrain=q.missing
  }else abandon(g,b)
  return false
}

export function resumeHelm(g){
  const b=g.helm
  departure(g,b)
  if(!g.helm)return
  if(!g.helmSeat&&b.crew&&g.partner)resetCompanionMotion(g.partner)
  floatBoat(g,b,0,true)
  syncHelm(g,b)
  resumeDockFocus(g,b)
}

export function boardBoat(g,b){
  if(g.helm||g.pilot||g.flight||g.driving||g.passenger||g.dead||g.board||
    g.evading||g.descent||g.interaction||!boatApproach(g,b))return false
  if(g.joinBoat?.(b))return true
  if(!boatWater(g.space,b.p))return false
  const company=together(g,5)
  if(company&&b.plan.seats.length<2){
    g.message('One seat only. Ask your companion to wait ashore.')
    return false
  }
  // Remove only this boat from the spatial index for a fresh sounding.
  g.helm=b;g.reindex()
  const q=passage(g,b,b.p,b.yaw)
  if(!q.ok){
    g.helm=null;g.reindex()
    if(q.reason==='unloaded')g.waitingTerrain=q.missing
    g.message(q.reason==='unloaded'?'Waiting for the water ahead':notes[q.reason])
    return false
  }
  cancelField(g);g.melee.reset(g)
  g.glasses=g.attack=g.stagger=g.cooldown=0
  g.support=g.descent=g.shotFX=g.gesture=g.aim=null
  g.crouch=g.focus=g.torch=false
  g.pinnedChoice=null;g.interactionChoices=[]
  b.crew=!!company;b.modified=true;b.boarding=null
  if(b.crew)resetCompanionMotion(g.partner)
  b.waterY=q.level;b.kind=q.kind;b.depth=q.depth
  floatBoat(g,b,0,true)
  g.camYaw=b.yaw;g.pitch=(g.helmView??b.first)?.032:.196
  syncHelm(g,b)
  g.introAt=g.time-5;g.volume=0
  vehicleContact(g,b,'splash',9,b.p,b.waterY)
  g.message(b.plan.name+'  ·  '+b.plan.tier+(b.crew?'  ·  '+g.partner.name+' aboard':''))
  retainDockPress(g,b)
  g.onSave()
  return true
}

export function exitBoat(g){
  const b=g.helm
  if(!b)return false
  if(g.exitBoat?.(b))return true
  if(Math.hypot(b.v,b.drift)>.43||Math.abs(b.spin)>.09){
    g.message('Stop the boat before leaving the helm')
    return false
  }
  const spot=leavePoint(g,b)
  if(!spot){g.message('Find a clear bank or swimming ladder');return false}
  const crew=b.crew&&g.partner
  const second=spot.swim&&crew?leavePoint(g,b,spot.p):null
  if(spot.swim&&crew&&!second){
    g.message('Find a clear ladder for '+crew.name)
    return false
  }
  releaseHelm(g)
  g.speed=0;g.velocity=[0,0]
  g.p=spot.p;g.y=spot.y
  g.y=immersion(g,0)
  g.yaw=g.camYaw=Math.atan2(b.p[0]-g.p[0],g.p[1]-b.p[1])
  g.pitch=g.swimming?-.12:.145
  g.aim=null
  g.reindex()
  if(crew&&second){
    resetCompanionMotion(crew)
    crew.p=second.p;crew.immersion=depthAt(g.space,crew.p,second.y)
    crew.y=g.space.ground(crew.p,second.y)-.89*crew.immersion
    crew.damp=Math.max(crew.damp,Math.min(1,crew.immersion*1.62))
  }else if(crew)setDownCompanion(g,crew)
  g.volume=0
  vehicleContact(g,b,spot.swim?'splash':'carClose',spot.swim?13:10,spot.p,spot.swim?b.waterY:spot.y)
  g.updateContext();releaseDockFocus(g,b);g.onSave()
  return true
}

export function helmStep(g,input,dt){
  const b=g.helm
  if(g.helmSeat>0){syncHelm(g,b);return}
  if(b.checkWater&&!departure(g,b))return
  const yaw=b.yaw,previous=b.contact
  const hit=advanceHull(b,input,dt,(p,a)=>passage(g,b,p,a),g.mode!=='explore',g.space)
  if(previous&&!b.contact)g.clearMessage('boat-contact')
  if(b.waiting)g.waitingTerrain=hit.missing
  else if(hit){
    if(hit.impact>1.7){
      const loss=clamp((hit.impact-1.7)**1.39*1.78,1,78)
      if(g.mode!=='explore')b.hp=Math.max(0,b.hp-loss)
      g.damage=Math.min(1,loss*.026);g.sound('crash',b.p,1,b.waterY)
      g.horde.hear(b.p,Math.min(112,37+hit.impact*6),1.21,false,b.waterY,null,b.id)
    }
    if(!previous||previous.reason!==hit.reason||previous.approach!==hit.approach||!(b.warnUntil>g.time)){
      g.message(notes[hit.reason]+'  ·  '+recoveryTip(b),3.35,'boat-contact')
      b.warnUntil=g.time+2.4
    }
  }
  floatBoat(g,b,dt)
  const keep=input.looking?1:Math.exp(-5*dt)
  const pitch=(g.helmView??b.first)?.032:.196
  g.camYaw=b.yaw+turn(yaw,g.camYaw)*keep
  g.pitch=pitch+(g.pitch-pitch)*keep
  syncHelm(g,b)
}

export function driftBoats(g,dt){
  for(const b of g.boats.values()){
    if(b===g.helm||g.boatOccupied?.(b.id)||!g.space.get(b.p))continue
    floatBoat(g,b,dt)
  }
}

export function secureBoat(g){
  if(g.helm&&!(g.helmSeat>0))stopBoat(g.helm)
}
