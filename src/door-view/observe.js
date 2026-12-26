import {clamp,dist2,dot,facing,hash,sub} from '../geo.js'
import {openAmount} from '../interaction.js'
import {offeredChoice} from '../interaction-choice.js'
import {unitAt} from '../room-power.js'
import {holdoutId} from '../raider-sites.js'
import {phrase} from '../message-format.js'
import {viewerAxis,viewerDesign} from './fit.js'

// This is a local optical attachment, never a travel or aim mode. There
// is no world flag for a host, save or character replica to remember.
const raised=new WeakMap()
export const atViewer=g=>raised.get(g)
export function lowerViewer(g){
  const state=atViewer(g)
  if(!state)return false
  // During a look, only pan and HUD keys have been accepted. Release
  // them before a forced door can steer the restored shoulder camera.
  state.keys?.clear()
  return raised.delete(g)
}

function free(g){
  return g?.ready&&g.health>0&&!g.dead&&!g.benchmark&&!g.photo&&!g.glasses&&!g.talking&&
    !g.driving&&!g.passenger&&!g.trainTrip&&!g.board&&!g.rideBoard&&!g.pilot&&!g.helm&&!g.flight&&
    !g.gunner&&!g.placement&&!g.seat&&!g.vault&&!g.swimming&&!g.descent&&!g.air&&!g.evading&&
    !g.focus&&!g.attack&&!g.reload&&!g.interaction&&!g.waitingTerrain&&!(g.stagger>.01)&&!(g.damage>.03)
}

function possible(g,f,room){
  if(!free(g)||g.room!==room||g.space.room(g.p,g.y)!==room||
    Math.abs(g.y-f.y)>.097||g.space.open.has(f.id)||g.space.blocked.has(f.id)||
    openAmount(g,f)!==0)return false
  const tile=g.space.sectors.get(room.owner)
  if(!tile||tile.garrison)return false
  if(f.pocket){
    if(!room.pockets?.includes(f)||unitAt(room,g.p)?.unit+'/door'!==f.id)return false
  }else if(!tile.doors.includes(f))return false
  return true
}

function clipped(actor,lens,space){
  if(!actor?.p||actor.dead||actor.hp<=0||actor.health<=0||dist2(actor.p,lens.eye)>=.291**2)return false
  const y=actor.floorY??actor.y??space.ground(actor.p)
  return y<lens.y+.18&&y>lens.y-2.1
}

// Do not use the door's own transparency for any neighbour. The body
// must see the inner end of the tube, both faces must still be clear,
// and its finite near plane needs space on the far side. A boarding,
// sliding partition, vehicle, or other obstacle may have just moved.
function clear(g,f,room,lens){
  const {space}=g,{eye,y,inside,beyond}=lens
  if(!space.get(eye)||!space.get(beyond)||space.room(inside,f.y)!==room)return false
  const corridor=space.room(beyond,f.y)
  if(f.pocket?corridor!==room||unitAt(room,beyond):!!corridor)return false
  const own=f.pocket?f.id:f
  // The widest visible point on the near plane is .065/cos(52°)
  // from the glass. Sweep a capsule around the full tube so even an
  // oblique obstacle meeting its edge blocks the view at every tilt.
  if(space.cast(g.p,g.y+1.57,eye,y,.019,own)<.999||
    space.cast(inside,y,beyond,y,.127,own)<.999||
    space.solid(beyond,y-.116,.116,.232,f.id))return false
  if(clipped(g.partner,lens,space)||clipped(g.peer,lens,space)||clipped(g.coopWorld?.peer,lens,space))return false
  for(const a of g.enemies)if(clipped(a,lens,space))return false
  if(g.raids?.actors?.size){
    // A live holdout can hang a solid warning board across the barrel.
    // Match raidDoors, never the site's unvisited population roll.
    const sign=!f.pocket&&g.mode==='survival'&&holdoutId(f.id,g.seedInt)
    for(const a of g.raids.actors.values()){
      if(sign&&a.group===sign&&a.hp>0&&a.role!=='driver'||clipped(a,lens,space))return false
    }
  }
  return true
}

export function viewerOffer(g,offer=offeredChoice(g)){
  if(offer?.action!=='door')return
  const {item:f}=offer,room=g.room,design=viewerDesign(room,f)
  if(!design||!possible(g,f,room))return
  const lens=viewerAxis(f,design)
  const toward=sub(lens.p,g.p)
  if(dot(toward,f.out)<.22||dot(facing(g.camYaw),f.out)<.54)return
  if(g.crouch)return {hint:phrase('viewer.stand','Stand to use the peephole')}
  if(dist2(g.p,lens.p)>1.14**2||Math.abs(dot(toward,f.u))>.46)
    return {hint:phrase('viewer.step','Move closer to the peephole')}
  if(g.speed>.16)return
  if(!clear(g,f,room,lens))return {hint:phrase('viewer.blocked','Peephole obstructed'),blocked:true}
  return {f,room,design,lens,key:hash(f.id+'/glass').toString(36)}
}

const connected=s=>!s||!s.suspended&&s.state==='online'&&(!s.dedicated||s.simReady)
export function useViewer(app,key){
  const {game:g,online}=app
  if(!app.playing||!g)return false
  if(key==='lower'||key===undefined&&atViewer(g))return lowerViewer(g)
  if(atViewer(g)||!connected(online))return false
  const plan=viewerOffer(g)
  if(!plan?.key||key!==undefined&&plan.key!==key){
    g.message(plan?.hint||phrase('viewer.near','Face a closed door with a peephole from inside the home.'),3)
    return false
  }
  app.clearControls()
  const present=()=>app.game===g&&app.playing&&app.online===online&&connected(online)
  raised.set(g,{...plan,origin:g.p.slice(),hp:g.health,keys:app.keys,present,
    latchHits:g.doorDamage?.[plan.f.id],yaw:0,pitch:.143})
  return true
}

export function liveViewer(g){
  const active=atViewer(g)
  if(!active)return
  const {f,room,lens,origin,hp}=active
  if(!active.present()||!possible(g,f,room)||g.crouch||g.speed>.16||
    dist2(g.p,origin)>.059**2||hp-g.health>.5||!clear(g,f,room,lens)){
    lowerViewer(g)
    return
  }
  active.latchHits=g.doorDamage?.[f.id]
  return active
}

// A viewer has a fixed centre. Tilting the eye can inspect the edges
// of a landing, never translate the viewpoint or turn around a corner.
export function lookViewer(g,x,y){
  const v=atViewer(g)
  if(!v)return false
  v.yaw=clamp(v.yaw+x,-.364,.364)
  v.pitch=clamp(v.pitch+y,-.189,.336)
  return true
}

export function viewerKey(app,action){
  const {game:g}=app,{id}=action
  if(id==='peephole'){
    useViewer(app)
    return true
  }
  if(!atViewer(g)||id.startsWith('look')||id==='hud')return false
  if(id==='sprint')return true
  lowerViewer(g)
  // Let a physical step or Pack behave as expected. A click, escape,
  // shot, swing or interaction needs a fresh press outside the viewer.
  return !['forward','backward','left','right','pack','quickPack','journal','map','atlas','inspect'].includes(id)
}
