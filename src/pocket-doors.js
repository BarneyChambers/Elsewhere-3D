import {pocketEntry} from '../Elsewhere/src/installation.js'
import {unitName} from './room-power.js'
import {add,dist2,normal,segDist2,sub} from './geo.js'

// A pursuer can plan to force a leaf. It must still collide with it,
// and the fixed jamb and lintel always constrain the route.
export const routePastPanels=Symbol('route past interior panels')

const rooms={guestRoom:'Guest room',privateStudy:'Study',musicRoom:'Music room',bedroom:'Bedroom',
  bathroom:'Bathroom',treatment:'Consulting room',fitting:'Changing room'}

// Use a tenancy key for self-contained rooms. A hotel or surgery can
// repeat one function several times along the same partition. Its address
// is relative to this floor, independent of the order of the furniture.
function entryKey(room,jamb,p){
  if(jamb.chamber)return jamb.wing+'/bedroom/'+jamb.chamber+'/door'
  if(jamb.wing)return jamb.wing+(jamb.frame==='bathroom'?'/bathroom/door':'/door')
  const [x,y]=sub(p,room.center)
  return room.id+'/door/'+jamb.frame+'/'+Math.round(x*100)+'/'+Math.round(y*100)
}

// Both the fitter and the final assembly measure from the end of the
// same wall. A rejected placement must not leave a collider behind.
export const framedOpening=1.38
export function pocketGuide(brief,jamb){
  const design=pocketEntry(brief,jamb.frame,jamb.w,framedOpening,jamb.kind)
  if(!design)return
  const u=jamb.u,w=design.width,p=add(jamb.p,u,(jamb.w+framedOpening)/2)
  return {...design,p,u,w,a:add(p,u,-w/2),b:add(p,u,w/2)}
}

// Solve only committed partitions, including a studio's internal washroom
// whose gate is perpendicular to the residential entrance. An upstairs room
// is created lazily, without adding a shopfront or a step to street queries.
export function fitPockets(tile,room){
  room.pockets=null
  const solids=room.level?room.solids:tile.solids
  for(const jamb of room.fittings){
    if(!jamb.frame)continue
    const design=pocketGuide(room.brief,jamb)
    if(!design)continue
    const {a,b,p,u}=design,id=entryKey(room,jamb,p),y=room.y
    const name=jamb.letter?unitName({letter:jamb.letter,role:jamb.frame}):rooms[jamb.frame]
    // The parked stile remains exposed. The moving segment retracts
    // towards it, never through the person standing beside the pull.
    const stop=add(b,u,-design.travel)
    const post={a,b:stop,y,h:2.085,r:.041,entity:id}
    const span={a:stop,b,y,h:2.085,r:.041,entity:id,door:id,pocket:true}
    const lintel={a,b,y:y+2.085,h:Math.max(.081,jamb.h-2.085),r:.052,entity:id+'/head'}
    // Keep the measured pocket depth (metres) on the fitted door.
    // Only the jamb and the collision span use a boolean marker.
    const f={...design,id,out:normal(u),y,name,role:jamb.frame,room:room.id}
    jamb.pocket=true
    room.pockets??=[]
    room.pockets.push(f)
    if(solids)solids.push(post,span,lintel)
  }
}

export function pocketPull(f,open,side=1){
  const p=add(f.b,f.u,-.074-open*f.travel)
  return {p:add(p,f.out,side*.024+(f.leaves===2?.023:0)),y:f.y+f.handle}
}

export function inPassage(f,p,y,r=.35){
  if(!p||!(Math.abs(f.y-y)<1.62))return false
  const half=(f.w||0)*.5
  const a=f.a||(f.u?add(f.p,f.u,-half):f.p)
  const b=f.b||(f.u?add(f.p,f.u,half):f.p)
  return segDist2(p,a,b)<(r+.055)**2
}

export function passageObstructed(g,f){
  if(inPassage(f,g.p,g.y))return true
  if(g.occupiedByPeer?.(f))return true
  const peer=g.coopWorld?.peer
  if(peer&&!peer.dead&&inPassage(f,peer.p,peer.y))return true
  const companion=g.partner
  if(companion?.health>0&&inPassage(f,companion.p,companion.y??companion.floorY))return true
  const radius=Math.max(1.2,(f.w||0)*.5+.46)
  if(g.raids?.actors)for(const a of g.raids.actors.values())if(a.hp>0&&dist2(a.p,f.p)<radius**2&&
    inPassage(f,a.p,a.y))return true
  for(const e of g.enemies||[])if(e.hp>0&&dist2(e.p,f.p)<radius**2&&
    inPassage(f,e.p,e.floorY??e.y??g.space.ground(e.p)))return true
  return false
}

// Network channels and pursuit use the actor's actual floor. Keep the
// exterior address list unchanged for encounters, businesses and boarding.
export function nearbyDoors(space,actor,radius){
  const {p}=actor,y=actor.floorY??actor.y
  const room=space.room(p,y)
  const doors=space.nearby(p,'doors',radius)
  if(room?.pockets)for(const f of room.pockets)if(dist2(f.p,p)<radius*radius)doors.push(f)
  return doors
}

export function canReachPanel(space,actor,f,open){
  const y=actor.floorY??actor.y
  if(!Number.isFinite(y)||Math.abs(f.y-y)>1.58)return false
  const point=open?pocketPull(f,1).p:f.p
  return dist2(point,actor.p)<(open?3.65:2.75)**2&&
    space.cast(actor.p,y+1.25,point,f.y+f.handle,.017,f.id)>.995
}
