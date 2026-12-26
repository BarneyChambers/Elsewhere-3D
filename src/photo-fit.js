import {add,clamp,dist,dot,facing,heading,middle,normal,right,sub,turn} from './geo.js'
import {footprint} from './coach/plan.js'
import {isBike} from './cycles/catalogue.js'
import {carName} from './motor-record.js'
import {photoOrbit} from './orbit.js'
import {photoAspect,photoHeight,photoRig,rideMark,validPhotoFrame} from './photo-stamp.js'

function visiblePair(g,a=g.partner){
  return a&&!a.ride&&!a.board&&a.mode!=='travel'&&Math.abs(a.y-g.y)<2.1&&dist(a.p,g.p)<18&&
    g.space.cast(g.p,g.y+1.38,a.p,a.y+1.38,.075)>.99
}

// The room can keep moving during a local preview. Do not follow a car
// that left, or use its former ID to bypass some other parked body.
export function stillLocal(g,kind,ride){
  if(!kind||kind==='free')return true
  if(g.flight||g.helm||g.passenger||g.rideBoard||g.board||g.pilot||g.trainTrip)return false
  if(kind==='ride')return !!(ride&&g.vehicles[ride.id]===ride&&!ride.tumble&&Math.abs(ride.y-g.y)<=1.65&&g.canReachCar(ride))
  return !g.driving&&(kind==='portrait'||!!visiblePair(g))
}

// Choose a live subject once on entry. A print can match that vehicle,
// never ask the camera or terrain stream to go looking for another one.
export function photoSubjects(g,glass=0){
  const frames=[['free','Free orbit']]
  if(g.flight||glass||g.helm||g.board||g.passenger||g.rideBoard||g.trainTrip||g.pilot||g.gunner?.sight)return {frames}
  if(!g.driving){
    frames.push(['portrait','My portrait'])
    const a=g.partner
    if(visiblePair(g,a)){
      frames.push(['companion',a.name+'’s portrait'],['pair','Both survivors'])
    }
  }
  const ride=g.targetCar?.()
  if(!ride||ride.tumble||Math.abs(ride.y-g.y)>1.65)return {frames}
  frames.push(['ride',(isBike(ride)?'Bike':'Vehicle')+' · '+carName(ride)])
  return {frames,ride}
}

// This is advisory in the album. Check again before opening a view, even
// in a paused menu, because a connected driver or companion can move.
export function reframeBlock(g,e,subjects){
  const f=e?.frame
  if(!validPhotoFrame(f)||!Array.isArray(e.p)||e.p.length!==2||!e.p.every(Number.isFinite))return 'No angle on this print'
  if(g.board||g.passenger||g.rideBoard||g.pilot||g.trainTrip||g.gunner?.sight||g.dead)return 'Finish travelling first'
  const gap=dist(g.p,e.p)
  if(gap>1.5)return 'Return within 1.5 m of the pin'
  if(photoRig(g,f.power)!==f.rig)return {flight:'Use free flight',deck:'Take the helm',wheel:'Take the wheel',
    glass:'Stand on foot',foot:'Return on foot'}[f.rig]
  const dy=f.y-photoHeight(g)
  if(Math.abs(dy)>1.1)return 'Move '+Math.abs(dy).toFixed(1)+' m '+(dy>0?'higher':'lower')
  if(f.power){
    if(!g.bag.binoculars&&!g.bag.keeper)return 'Bring field glasses'
    if(g.seat||g.swimming||g.air||g.evading||g.vault||g.interaction)return 'Find firm footing'
  }else if(f.fov<27&&!(g.bag.camera&&g.bag.lens))return 'Bring a camera and telephoto lens'
  if(f.subject==='ride'&&(!subjects.ride||rideMark(subjects.ride)!==f.ride))return 'Stand by the original vehicle'
  if(!subjects.frames.some(([k])=>k===f.subject))return 'Bring your companion into view'
  return ''
}

function corners(out,anchor,y,h,u,w,d){
  const n=normal(u)
  for(const forward of [-w,w])for(const across of [-d,d]){
    const p=add(add(anchor,u,forward),n,across)
    out.push([p,y],[p,y+h])
  }
}
function volume(photo,side){
  const {ride:v,game:g,subject}=photo,out=[],sights=[]
  if(subject==='pair'){
    const a=g.partner
    photo.center=middle(g.p,a.p)
    photo.base=Math.min(g.y,a.y)
    photo.lift=1+Math.abs(g.y-a.y)*.5
    const u=facing(g.yaw)
    for(const person of [g,a]){
      corners(out,person.p,person.y,1.93,u,.31,.38)
      sights.push([person.p,person.y+.19],[person.p,person.y+1.54])
    }
    let angle=heading(sub(a.p,g.p))+Math.PI/2
    if(dot(add(u,facing(a.yaw)),facing(angle))>0)angle+=Math.PI
    return {out,sights,angle,pitch:.107,...side}
  }
  // Include the asymmetric footprint of a sidecar or fallen bike. The
  // rider rises above the bike itself. Allow for wheels and high cargo.
  const {w,d,h,offset=0}=footprint(v),mounted=g.driving&&isBike(v)&&!photo.hide
  const high=Math.max(h+.1,mounted?1.94:0)
  photo.center=add(v.p,normal(v.u),offset)
  photo.base=v.y+(v.ride||0)
  photo.lift=clamp(high*.52,.28,3.5)
  corners(out,photo.center,photo.base-.08,high+.08,v.u,w*.5,d*.5)
  for(const x of [-.38,.38])for(const z of [-.42,.42]){
    sights.push([add(add(photo.center,v.u,x*w),normal(v.u),z*d),photo.base+high*.172])
  }
  sights.push([photo.center,photo.base+high*.72])
  return {out,sights,angle:heading(v.u)+Math.PI,pitch:isBike(v)?.191:.223,...side}
}

// Resolve the near and far corners in perspective. A flat bounding width
// misses the near bumper and clips feet once the lens is pitched down.
function project(points,angle,pitch,aspect,reach){
  const side=right(angle),axis=facing(angle),c=Math.cos(pitch),s=Math.sin(pitch)
  let distance=0,spread=0
  for(const [p,y] of points){
    const along=dot(p,axis),depth=along*c-y*s
    const span=Math.max(Math.abs(dot(p,side))/(aspect*.873),Math.abs(along*s+y*c)/.846)
    distance=Math.max(distance,span/Math.tan(Math.PI/9)-depth)
    if(reach)spread=Math.max(spread,span/Math.max(.01,reach+depth))
  }
  return {distance:clamp(distance,1.3,13),fov:Math.ceil(Math.atan(spread)*360/Math.PI)}
}

export function fitSubjects(photo){
  const aspect=photoAspect(photo.view),pair=photo.subject==='pair'
  const {out,sights,angle,pitch}=volume(photo,photo.fitSide),y=photo.base+photo.lift
  const points=out.map(([p,h])=>[sub(p,photo.center),h-y])
  const primary=pair?0:aspect<.8?.633:1.038
  const side=turn(angle,photo.game.camYaw)>0?1:-1
  const axes=photo.fitSide?[0,.11,-.11,.31,-.31]:pair?[0,.32,-.32,.651,-.651,Math.PI,Math.PI+.42,Math.PI-.42]:
    [primary*side,-primary*side,Math.PI-primary*side,Math.PI+primary*side,1.46,-1.46,.362,-.362]
  let best
  for(const delta of axes){
    const yaw=angle+delta
    const {distance}=project(points,yaw,pitch,aspect)
    const lens=photoOrbit(photo.scene,photo.center,y,yaw,pitch,distance)
    const {fov}=project(points,lens.h,lens.pitch,aspect,lens.reach)
    // A clear centre ray can still leave a shopping cart over the near
    // wheel or a post over one face. Test the actual shortened lens.
    const eye=add(photo.center,facing(lens.h),-lens.reach*Math.cos(lens.pitch))
    const high=y+lens.reach*Math.sin(lens.pitch)
    let blocked=0
    for(const [p,h] of sights)if(photo.game.space.cast(eye,high,p,h,.062,photo.rideId)<.98)blocked++
    const cost=blocked*16+Math.max(0,fov-41)+Math.abs(turn(yaw,lens.h))*12+Math.abs(lens.pitch-pitch)*8+
      (pair?Math.abs(turn(angle,lens.h))*4:0)
    if(!best||cost<best.cost)best={cost,yaw,fov,distance,blocked}
    if(cost<.001)break
  }
  photo.fitAspect=aspect
  photo.cropped=best.fov>89
  photo.obstructed=!!best.blocked
  photo.distance=best.distance
  photo.fov=clamp(best.fov,40,89)
  photo.scene.camYaw=best.yaw
  photo.scene.pitch=pitch
}

export function refit(photo,kind){
  const {scene,subject,ride}=photo
  if(!['ride','pair'].includes(subject)||!photo.available(subject))return
  photo.match=photo.fitSide=null
  if(kind==='reverse')photo.fitSide={angle:scene.camYaw+Math.PI,pitch:scene.pitch}
  if(kind==='profile'&&subject==='ride'){
    const nose=heading(ride.u)
    photo.fitSide={angle:nose+Math.sign(turn(nose,scene.camYaw)||1)*Math.PI/2,pitch:.093}
  }
  fitSubjects(photo)
  photo.update()
}
