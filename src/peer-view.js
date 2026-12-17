import {bikeType,hasSidecar} from './cycles/catalogue.js'
import {Sphere,Vector3} from 'three'
import {Survivor,outfits} from './survivor.js'
import {cars} from './car-models.js'
import {dist2,heading,sub,turn,readableDistance} from './geo.js'
import {storey} from './stairs.js'
import {esc,icon} from './icons.js'

// The HUD remains useful even when the other player is outside streamed land.
export function peerMarker(g,view){
  const a=g.peer
  if(!a||g.photo?.hide||a.passenger||g.passenger)return ''
  const at=view.project(a.p,a.y+(a.car?2.34:a.dead?.64:a.crouch?1.59:2.04))
  const off=!at||at.x<.04||at.x>.96
  const left=off&&turn(g.camYaw,heading(sub(a.p,g.p)))<0
  const place=off?(left?'left':'right')+':3%;top:37%;transform:translateY(-50%)':
    'left:clamp(min(42vw,132px),'+(at.x*100).toFixed(2)+'%,max(58vw,100% - 132px));top:clamp(14%,'+(at.y*100).toFixed(2)+'%,79%)'
  const distance=readableDistance(Math.sqrt(dist2(a.p,g.p)+(a.y-g.y)**2))
  const glyph=off?left?'back':'arrow':a.dead?'skull':a.car?bikeType(a.car)?.kind||'car':'crew'
  const arrowRight=off&&!left
  return '<span class="target peer" style="'+place+';color:#a9f5de;background:#041c29e6;border-bottom:2px solid #79d9b2;padding:4px 8px;white-space:nowrap">'+
    (arrowRight?'':icon(glyph,16))+'<b style="max-width:min(25vw,14ch);overflow:hidden;text-overflow:ellipsis">'+esc(a.name)+'</b>'+
    (a.paused?'Paused · ':'')+distance+(arrowRight?icon(glyph,16):'')+'</span>'
}

// Only the presentation sees this character and its car. Never add either to
// the local vehicle registry, contact queries, companion AI or save slots.
export class PeerView{
  constructor(load=Survivor.create){
    this.load=load
    this.car={u:[0,0]}
    this.pose={equip:{},horde:{nearest:Infinity},attack:0,stagger:0,pitch:.12,stamina:100,
      velocity:[0,0],vehicles:{peer:this.car},footfall(){}}
    this.elapsed=0
  }
  reset(){
    this.actor?.dispose()
    this.actor=this.outfit=null
    this.elapsed=this.retry=0
    this.pose.space=this.pose.room=this.pose.deathTime=null
  }
  prepare(view,outfit){
    if(this.outfit!==outfit){
      this.reset()
      this.outfit=outfit
    }
    if(this.actor||this.pending||performance.now()<this.retry)return
    // Allow only one decode in flight, including during reconnect and reset.
    this.pending=this.load(view,outfit).then(actor=>{
      if(this.outfit!==outfit){actor.dispose();return}
      actor.mesh.layers.disable(3) // local silhouette pass
      // A conservative local sphere covers the animated limbs on all three
      // metre-scale rigs without scanning the 41k triangles on each pose.
      actor.mesh.boundingSphere=new Sphere(new Vector3(0,.87,0),2.5)
      actor.mesh.frustumCulled=true
      actor.root.visible=false
      this.actor=actor
    },error=>{
      console.warn('Could not load the other player',error)
      this.retry=performance.now()+10000
    }).finally(()=>{this.pending=null})
  }
  vehicle(a){
    const car=a.car,v=this.car
    if(!car||!Number.isInteger(car.model)||!cars[car.model])return null
    if(v.source!==car.id){v.source=car.id;v.id='peer/'+car.id}
    const trim=car.trim
    v.model=car.model;v.variant=trim?.legacy?undefined:car.variant;v.scheme=car.scheme
    v.operator=trim?.operator??undefined;v.finish=trim?.finish??undefined;v.livery=trim?.livery??undefined
    v.rack=!!trim?.rack;v.headlights=!!trim?.lights;v.wheelAngle=trim?.steer||0;v.travel=trim?.travel||0
    v.v=a.speed||0;v.crank=trim?.crank||0;v.brake=!!trim?.brake
    v.pedalling=!!trim?.effort;v.sprinting=trim?.effort===2
    v.ride=car.ride||0;v.pitch=car.pitch||0;v.bank=car.bank||0
    v.p=car.p??a.p;v.y=car.y??a.y;v.yaw=car.yaw??a.yaw
    v.tip=car.tip
    v.u[0]=Math.sin(v.yaw);v.u[1]=-Math.cos(v.yaw)
    return v
  }
  sync(view,g,dt,shadow){
    const a=g.peer
    const passenger=a?.passenger&&a.passenger===g.driving&&g.vehicles[g.driving]
    const chair=hasSidecar(passenger)
    if(!a||a.passenger&&!chair){
      if(this.outfit)this.reset()
      return null
    }
    const at=chair?passenger:a
    const d=dist2(at.p,g.p)+(at.y-g.y)**2
    const loaded=d<170**2&&g.space.get(at.p)
    const car=loaded?this.vehicle(a):null
    // Beyond the detailed cabin only the instanced body is visible.
    if(!loaded||d>(car?[15,26,39][view.quality]:68)**2||g.photo?.hide&&g.photo.subject==='free'){
      if(this.actor?.root.visible){
        this.actor.root.visible=false
        this.actor.root.removeFromParent()
      }
      return car
    }
    this.prepare(view,Object.hasOwn(outfits,a.outfit)?a.outfit:'hiker')
    if(!this.actor)return car
    const {root}=this.actor,s=this.pose,visible=root.visible
    if(!visible)view.scene.add(root)
    view.pos(at.p,at.y,root.position)
    root.visible=true
    if(!car&&!chair)shadow.set(root.position.x,a.y,root.position.z,1)
    // Keep the interpolated root at display rate. Sample the expensive
    // skeleton and boot placement less often when it occupies few pixels.
    this.elapsed+=dt
    if(!car&&!chair&&!s.driving&&visible&&this.elapsed<(d>35**2?1/12:d>14**2?1/24:0)){
      root.rotation.y=Math.PI-a.yaw
      return null
    }
    s.p=at.p;s.y=at.y;s.yaw=s.camYaw=at.yaw;s.time=g.time
    s.speed=car||chair||a.paused?0:a.speed
    s.velocity[0]=Math.sin(a.yaw)*s.speed;s.velocity[1]=-Math.cos(a.yaw)*s.speed
    s.crouch=a.crouch;s.air=a.air;s.immersion=a.immersion||0;s.swimming=s.immersion>.28
    s.vehicles.peer=chair?passenger:this.car
    s.passenger=chair
    s.board=car&&a.car.board&&bikeType(car)?{...a.car.board,id:'peer'}:null
    s.driving=s.board?.pickup||s.board?.exit?null:car||chair?'peer':null
    s.dead=a.dead;s.deathTime=a.dead?(s.deathTime??g.time):null
    s.rain=g.rain;s.dark=g.dark;s.degrees=g.degrees??16;s.space=g.space
    // Space.level registers collision and loot. Use the camera's read-only
    // floor cache instead, even if the peer is standing upstairs.
    const room=car||chair?null:g.space.room(a.p)
    s.room=room?.stairs?view.flightLevel(room,storey(room.stairs,a.y)):room
    this.actor.pose(s,g.time,this.elapsed)
    this.elapsed=0
    return car
  }
}
