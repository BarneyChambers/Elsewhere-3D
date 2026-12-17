import {bikeType,hasSidecar} from './cycles/catalogue.js'
import {Sphere,Vector3,Mesh,Quaternion,ShaderMaterial} from 'three'
import {guns} from './field-kit.js'
import {opticChoices} from './weapon-design.js'
import {blades,weaponMove} from './melee-kit.js'
import {ordnance} from './ordnance.js'
import {setMechanism,setMelee} from './weapon-finish.js'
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

const distanceLimit=[17**2,27**2,38**2]
const swordMove={rising:{clip:'A',hit:.4,peak:.547,end:1},return:{clip:'B',hit:.34,peak:.451,end:1},
  turn:{clip:'C',hit:.25,peak:.097,end:1},riposte:{clip:'A',hit:.28,peak:.547,end:1}}

// Share geometry, lighting and the finish sheet with the local prop cache.
// The remote mechanism needs its own uniforms even with identical equipment.
function peerFinish(base){
  const {vertexShader,fragmentShader,side}=base,u=base.uniforms
  return new ShaderMaterial({vertexShader,fragmentShader,side,uniforms:{
    ...u,movement:{value:u.movement.value.clone()},travel:{value:u.travel.value.clone()},spin:{value:0}
  }})
}

// Only the presentation sees this character and its car. Never add either to
// the local vehicle registry, contact queries, companion AI or save slots.
export class PeerView{
  constructor(load=Survivor.create){
    this.load=load
    this.car={u:[0,0]}
    this.shot={};this.reload={};this.toss={};this.inverse=new Quaternion()
    this.pose={equip:{},gunOptics:{},melee:{readyUntil:0},effects:{},loaded:{},horde:{nearest:Infinity},attack:0,stagger:0,pitch:.12,stamina:100,
      velocity:[0,0],vehicles:{peer:this.car},footfall(){}}
    this.elapsed=0
  }
  reset(){
    this.prop?.removeFromParent()
    this.finish?.dispose()
    this.finish=this.prop=this.handOffset=this.cut=null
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
  held(kit){
    const s=this.pose
    s.effects.toss=s.shotFX=s.reload=s.melee.active=s.equip.gun=s.equip.blade=null
    s.focus=false;s.pitch=.12
    if(!Array.isArray(kit)||kit.length!==5&&kit.length!==6||s.dead||s.air||s.driving||s.board||s.swimming)return
    const [id,pitch,focus,phase,t,optic]=kit
    if(typeof id!=='string'||!Number.isFinite(pitch)||Math.abs(pitch)>1.58||
       typeof focus!=='boolean'||!Number.isFinite(t)||t<0||t>1)return
    if(kit.length===6&&(!Object.hasOwn(guns,id)||typeof optic!=='string'||
       s.gunOptics[id]!==optic&&!opticChoices(id).includes(optic)))return
    if(Object.hasOwn(guns,id)){
      s.equip.gun=id
      s.gunOptics[id]=optic
      if(phase==='load'){
        this.reload.id=id;this.reload.progress=t;s.reload=this.reload;s.loaded[id]=0
      }else if(phase==='shot'){
        this.shot.id=id;this.shot.time=s.time-t;this.shot.focused=focus;s.shotFX=this.shot
      }
    }else if(id==='sword'||Object.hasOwn(blades,id)){
      s.equip.blade=id
      if(typeof phase==='string'&&Object.hasOwn(swordMove,phase)){
        if(this.cut?.id!==id||this.cut.kind!==phase){
          const move=id==='sword'?swordMove[phase]:weaponMove(blades[id],phase)
          this.cut={id,move,kind:phase}
        }
        this.cut.age=t*this.cut.move.end
        s.melee.active=this.cut
      }
    }else if(phase==='toss'&&(id==='grenade'||Object.hasOwn(ordnance,id))){
      this.toss.progress=t;this.toss.released=t>=.427
      s.effects.toss=this.toss
      if(this.toss.released)return
    }else return
    s.focus=focus;s.pitch=pitch
    return id
  }
  propPose(view,id){
    if(this.prop)this.prop.visible=false
    if(!id)return
    const {root,driver,fieldPose,fight}=this.actor
    const gun=this.pose.equip.gun
    if(gun&&!fieldPose.show)return
    const optic=this.pose.gunOptics[id]
    // A remote sight can differ from the local sight on the very same gun.
    // Peek at the cached variant without churning the local LRU on every pose.
    if(id!==this.sourceId||optic!==this.sourceOptic){
      this.sourceId=id;this.sourceOptic=optic
      this.sourceKey=optic?id+'/'+optic:id
    }
    const src=view.props.meshes?.get(this.sourceKey)??view.props.get(id,optic)
    const prop=this.prop??=new Mesh(src.geometry,src.material)
    if(!prop.parent)root.add(prop)
    prop.geometry=src.geometry
    prop.material=src.material===view.props.material?(this.finish??=peerFinish(src.material)):src.material
    prop.visible=true
    if(gun||this.pose.equip.blade){
      const fitted=gun?fieldPose:fight.weapon
      prop.position.copy(fitted.position);prop.quaternion.copy(fitted.rotation)
    }else{
      const arm=driver.arms[1]
      arm.hand.updateWorldMatrix(true,false)
      prop.position.copy(arm.palm).applyMatrix4(arm.hand.matrixWorld)
      prop.quaternion.setFromRotationMatrix(arm.hand.matrixWorld).multiply(this.handOffset??=arm.offset.clone().invert())
    }
    root.worldToLocal(prop.position)
    prop.quaternion.premultiply(this.inverse.copy(root.quaternion).invert())
    if(gun)setMechanism(prop.material,fieldPose.mechanics)
    else setMelee(prop.material,id,this.pose.melee.active)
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
    s.wardrobe=a.wardrobe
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
    const id=this.held(view.props&&d<distanceLimit[view.quality]?a.kit:null)
    this.actor.pose(s,g.time,this.elapsed)
    this.propPose(view,id)
    this.elapsed=0
    return car
  }
}
