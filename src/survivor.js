import {Helmet} from './cycles/helmet.js'
import {syncHuman,dropHuman} from './human/live.js'
import {fitSurvivor,hasFittedHelmet} from './wardrobe/live.js'
import {FieldPose} from './field-pose.js'
import {WeaponHands} from './combat-grip.js'
import {ServicePose} from './service-pose.js'
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {seatedPose} from './seating.js'
import {seatFit,seatHands} from './seat-contact.js'
import {Grip,fingerArcs} from './grip.js'
import {sitAboard} from './boats/seating.js'
import {Driver} from './driver.js'
import {ArmSwing} from './swing.js'
import {RestingArm} from './resting-arm.js'
import {FightPose,fitSleeves} from './fight-pose.js'
import {fistShape} from './fist.js'
import {motionClips} from './stride.js'
import {stairGait} from './treads.js'
import {Footing} from './footing.js'
import {walkingStride} from './ground-motion.js'
import {BodyMotion} from './body-motion.js'
import {ShelterEyes} from './shelter-eyes.js'
import {braceLedge} from './climb-pose.js'
import {climbLadder,ladderYaw} from './ladder-pose.js'
import {Expression} from './expression.js'
import {compressed} from './files.js'
import {clamp,decay,turn,heading,sub,mix,TAU} from './geo.js'

export const outfits={hiker:'Hiker', 'female-mechanic':'Mechanic',fisherman:'Fisherman'}
export async function loadRig(name){
  const data=await compressed(GAME_FILES.rigs[name]??GAME_FILES.townspeople[name]).arrayBuffer()
  const gltf=await new GLTFLoader().parseAsync(data,'')
  const meshes=[]
  gltf.scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o)})
  meshes.sort((a,b)=>b.geometry.index.count-a.geometry.index.count)
  for(const skin of meshes)skin.visible=false
  const mesh=meshes[0]
  if(!mesh)throw Error('Missing character skin in '+name)
  mesh.frustumCulled=false
  return {root:gltf.scene,mesh,meshes,animations:gltf.animations}
}

const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const mod=x=>x-Math.floor(x)
// All movement is in place. Share a left-foot contact phase between different
// gait periods, advancing it by actual movement after collision resolution.
export class Survivor{
  static async create(view,name){
    return new Survivor(view,name,await loadRig(name))
  }
  constructor(view,name,{root,mesh,animations}){
    this.name=name;this.root=root;this.mesh=mesh
    this.view=view
    mesh.visible=false
    mesh.layers.enable(1);mesh.layers.enable(3)
    if(name==='hiker')fitSleeves(mesh)
    this.gripWeight={value:0}
    this.bend=new THREE.Vector2()
    const palmAxis=fingerArcs(mesh,name)
    fistShape(mesh,name)
    this.fist={value:0}
    this.swing=new ArmSwing(this,palmAxis)
    this.face=new Expression(name)
    const motion=motionClips(animations,mesh.skeleton,name)
    this.clips=motion.clips
    this.fitMotion=motion.fit
    this.mixer=new THREE.AnimationMixer(root)
    this.actions={}
    this.used=[]
    for(const a of Object.values(this.clips)){
      this.bindAction(a)
      // Prepare concurrent samples for stair entry and boarding before play.
      if(a.name==='walk'||a.name==='Crouch_Fwd_Loop')this.bindAction(a,a.name+'#1')
    }
    this.head=root.getObjectByName('Head')
    this.chest=root.getObjectByName('Spine')
    this.hips=root.getObjectByName('Hips')
    this.hand=root.getObjectByName('LeftHand')
    this.elbow=root.getObjectByName('LeftForeArm')
    this.lowerBack=root.getObjectByName('Spine02')
    this.grip=new Grip(this)
    this.restingArm=new RestingArm(this)
    this.driver=new Driver(this)
    this.weaponHands=new WeaponHands(this)
    this.fieldPose=new FieldPose(this)
    this.helmet=new Helmet(this,view.mat)
    this.balance=new BodyMotion(this)
    this.shade=new ShelterEyes(this)
    this.fight=new FightPose(this)
    this.feet=new Footing(root,mesh,this.clips.Standing.ankles)
    // Three skips writes for constant animation tracks. Preserve the sampled
    // pose so secondary motion never accumulates on a held keyframe.
    this.restorable=mesh.skeleton.bones.map(b=>[b,b.quaternion.clone()])
    this.rootSample=this.hips.position.clone()
    this.poseSaved=false
    this.reset()
  }
  bindAction(clip,key=clip.name){
    // The mixer caches one action per clip UUID and root. A second phase
    // needs its own time and weight, but can share every keyframe buffer.
    if(key!==clip.name)clip=new THREE.AnimationClip(key,clip.duration,clip.tracks,clip.blendMode)
    const action=this.actions[key]=this.mixer.clipAction(clip)
    action.setEffectiveWeight(0).play()
    action.paused=true
    return action
  }
  reset(){
    this.treads=null
    if(this.clothWeather)this.clothWeather.time=-Infinity
    this.seatRelease=false
    this.service?.reset()
    this.helmet.fit(null)
    this.restore();this.feet.reset();this.face.reset();this.balance.reset()
    this.drive=0;this.exertion=0;this.breath=0;this.rest=0;this.lastSpeed=0
    this.phase=this.move=this.jog=this.sprint=this.crouch=this.swim=0
    this.time=0;this.speed=0;this.jump=0;this.land=0;this.air=false
    this.lastYaw=null;this.raise=0;this.lean=0;this.look=0;this.tilt=0;this.motion=null
    this.relaxed=this.talk=this.fold=this.foldTime=this.brace=0;this.grip.enabled=false
    this.bend.set(.34,.36);this.swing.reset();this.fight.reset()
    this.fieldPose.reset();this.back=0;this.goLeft=0;this.goRight=0
    this.previousHit=0;this.strike='Punch_Jab';this.lastInteraction=null
  }
  restore(){
    this.weaponHands.restore()
    this.feet.restore()
    if(!this.poseSaved)return
    for(const [bone,q] of this.restorable)bone.quaternion.copy(q)
    this.hips.position.copy(this.rootSample)
    this.poseSaved=false
  }
  pose(g,t,dt){
    this.samplePose(g,t,dt)
    if(g.human||this.humanAvatar||this.humanTicket||this.humanFailed)syncHuman(this,g)
  }
  samplePose(g,t,dt){
    const mounting=g.board?.bike
    const ride=mounting?g.vehicles[g.board.id]:g.driving?g.vehicles[g.driving]:null
    this.helmet.fit(ride&&!g.board?.hand&&!hasFittedHelmet(g.wardrobe)?ride:null)
    fitSurvivor(this,g,this.helmet.coverage)
    if(g.roadWork||g.roadPose||this.service?.active){
      this.service??=new ServicePose()
      this.service.begin(this,g)
      if(!this.service.active&&this.motion===this.service)this.motion=null
    }
    const service=this.service?.active&&this.service
    if(g.air&&!this.air&&this.poseSaved&&!g.vault)this.balance.depart(this)
    this.weaponHands.select(this,g)
    this.restore()
    this.fist.value=0
    const ladder=g.vault?.kind==='ladder'
    const previous=this.balance.facing
    this.balance.prepare(this,g,dt)
    if(!this.balance.release.weight)this.seatRelease=false
    if(ladder)this.balance.facing=this.poseYaw=ladderYaw(g.vault,previous??this.poseYaw,dt)
    if(service)service.face(this)
    this.root.rotation.set(0,Math.PI-this.poseYaw,0)
    const speed=ladder||g.helm?0:g.melee?.active?Math.min(g.speed,Math.hypot(...g.velocity)):g.speed
    this.speed=decay(this.speed,speed,speed>this.speed?15:18,dt)
    this.move=decay(this.move,smooth(this.speed/1.09),18,dt)
    this.jog=decay(this.jog,smooth((this.speed-1.75)/1.07),17,dt)
    this.sprint=decay(this.sprint,smooth((this.speed-3.69)/1.51),12,dt)
    const surface=ladder?1+23*smooth(g.vault.progress/.18):12
    this.swim=decay(this.swim,g.air?0:smooth(((g.immersion||0)-.36)/.59),surface,dt)
    this.time+=dt
    this.face.animate(this.time,dt,g,this)
    // Camera-relative locomotion uses actual directional clips. Square the
    // direction cosines so diagonal travel blends to unit total weight.
    const [vx,vz]=g.velocity,k=1/Math.max(.18,Math.hypot(vx,vz))
    const pinned=(g.focus||g.cooldown>0||g.attack>0)&&!g.vault&&!g.evading&&!g.swimming
    const lateral=pinned?(vx*Math.cos(g.camYaw)+vz*Math.sin(g.camYaw))*k:0
    const backward=pinned?(vz*Math.cos(g.camYaw)-vx*Math.sin(g.camYaw))*k:0
    this.goLeft=decay(this.goLeft,Math.min(0,lateral)**2,15,dt)
    this.goRight=decay(this.goRight,Math.max(0,lateral)**2,15,dt)
    this.back=decay(this.back,Math.max(0,backward)**2,15,dt)
    const side=this.goLeft+this.goRight
    const forward=Math.max(0,1-this.back-side)
    const lowRun=this.crouch*this.jog
    this.stride=walkingStride(this,forward,side)
    const contact=this.balance.phase(this,speed,this.stride,dt)
    this.phase=contact*TAU
    const phase=contact+this.balance.phaseOffset
    const layers=[]
    const loop=(name,weight,at=this.time/this.clips[name].duration)=>{
      if(weight>.00001)layers.push({name,weight,f:mod(at)})
    }
    const overlay=(name,weight,f)=>{
      if(weight<=0)return
      weight=clamp(weight)
      for(const l of layers)l.weight*=1-weight
      layers.push({name,weight,f:clamp(f,0,.99998)})
    }
    const walk=(1-this.crouch)*this.move
    loop('Standing',(1-this.crouch)*(1-this.move))
    loop('walk',walk*(forward+side)*(1-this.jog),phase+.54)
    loop('Walking_Backwards',walk*this.back,phase+.838)
    // At walking pace the base provides the arm swing. The legs follow
    // measured side steps with an independent planted and passing foot.
    loop('Running_Strafe_Left',walk*this.goLeft*this.jog,phase+.175)
    loop('Running_Strafe_Right',walk*this.goRight*this.jog,phase+.175)
    loop('run',walk*forward*this.jog*(1-this.sprint),phase+.366)
    loop('Sprint_Loop',walk*forward*this.jog*this.sprint,phase+.107)
    loop('Crouch_Idle_Loop',this.crouch*(1-this.move))
    loop('Crouch_Fwd_Loop',this.crouch*this.move*(1-this.back),phase+.402)
    loop('Crouch_Fwd_Loop',this.crouch*this.move*this.back,.402-phase)
    this.treads=stairGait(g,this.treads,.34)
    if(this.treads){
      const a=this.treads
      const weight=a.amount*this.move*(1-this.crouch*.57)
      overlay('walk',weight,mod(a.dir*a.t*.5+.54))
      overlay('Idle_Loop',weight*(a.stride>1?.39:.32),mod(t/this.clips.Idle_Loop.duration))
    }
    this.balance.jump(this,g,dt,overlay)
    const seated=g.seat&&g.seat.phase!=='approach'
    const fold=this.balance.ambient(this,g,dt)
    // Folded arms can come straight up to guard. Keep the elbows bent
    // until the fight pose takes their weight, bypassing the hanging pose.
    const unarmed=!g.equip.gun&&!g.equip.blade&&!g.melee?.active&&!g.attack
    const guarding=g.focus&&unarmed
    let unfold=fold>0||this.move>.001&&!pinned&&!g.vault&&!g.evading&&!g.interaction?9:17
    if(guarding)unfold=1.8+14*this.fight.guard**2
    else if(unarmed&&this.fight.guard>.001)unfold=3.6+7*(1-this.fold)
    this.fold=decay(this.fold,fold,unfold,dt)
    this.foldTime+=dt
    if(this.fold>.001)overlay('Idle_FoldArms_Loop',this.fold,mod(this.foldTime/this.clips.Idle_FoldArms_Loop.duration))
    const exchange=this.face.conversation
    const dialogue=exchange?.active?exchange:null
    const talking=dialogue?dialogue.gesture:g.talking?1-.86*this.face.listening:0
    this.talk=decay(this.talk,talking,g.talking?11:6,dt)
    if(this.talk>.002){
      const phase=exchange?.visits&&(dialogue||!g.talking)?exchange.clip:mod(this.time/this.clips.Idle_Talking_Loop.duration)
      overlay('Idle_Talking_Loop',this.talk,phase)
    }
    if(service){
      this.lastInteraction=g.gesture
      this.motion=service
      overlay('Fixing_Kneeling',service.weight,service.clip)
    }else if(g.gesture&&g.gesture!==this.lastInteraction){
      this.lastInteraction=g.gesture
      // A restored companion may still carry the original water gesture.
      // Play it once, on the observed change from waiting to joined.
      const welcome=g.post&&g.joined&&g.gesture.name==='Consume'&&g.gesture.item==='water'
      if(!welcome||this.face.conversation?.joinedNow){
        this.motion={...g.gesture,start:this.time}
        if(welcome)this.motion.welcome=g.time+g.gesture.length
      }
    }
    if(g.attack||this.motion?.reach&&!g.interaction||this.motion?.welcome&&g.time>=this.motion.welcome)this.motion=null
    if(this.motion&&!service){
      const {name,start,length}=this.motion,f=this.motion.reach?g.interaction.progress:(this.time-start)/length
      overlay(name,smooth(f*6)*smooth((1-f)*3)*(1-.62*this.move),f)
      if(f>=1)this.motion=null
    }
    const toss=g.effects?.toss,cut=g.melee?.active
    const blade=g.equip.blade&&!toss&&!seated&&!g.interaction&&!g.vault&&!g.swimming&&!g.air&&!g.evading&&
      !g.driving&&!g.board&&!g.dead&&!this.motion&&cut?.kind!=='shove'
    this.blade=!!blade
    // Keep the pose on the same fractional key as the simulated impact.
    // Frames spent in contact hold must not run on into the recovery clip.
    if(toss){
      const u=toss.progress
      overlay('OverhandThrow',smooth(u*6)*smooth((1-u)*4),u<.427?.265*u/.427:.265+.735*(u-.427)/.573)
    }else if(blade){
      // The travelling sword clips contain their own steps. Keep the
      // locomotion under the strike and let the contact solver place it.
      overlay('Sword_Idle',(.85-.598*this.balance.lowered)*(1-this.move)*(1-this.crouch),.27)
    }
    if(seated){
      const {phase,time}=g.seat
      if(phase==='enter')overlay('Sitting_Enter',smooth(time/.185),time)
      if(phase==='idle')overlay('Sitting_Idle_Loop',1,mod(time/this.clips.Sitting_Idle_Loop.duration))
      if(phase==='exit')overlay('Sitting_Exit',smooth((.84-time)/.22),time/.84)
    }
    // Companions retain their autonomous strike timing.
    if(!g.melee){
      if(g.attack>this.previousHit)this.strike=this.strike==='Punch_Jab'?'Punch_Cross':'Punch_Jab'
      this.previousHit=g.attack
    }
    if(!g.melee&&g.attack>0){
      const f=1-g.attack
      overlay(this.strike,smooth(f*6)*smooth((1-f)*3.6),.08+.89*f)
    }
    if(g.evading){
      const f=g.evading.progress
      overlay(g.evading.clip,smooth(f*7)*smooth((1-f)*5),f)
    }
    if(g.vault&&!ladder){
      const f=g.vault.progress
      overlay('ClimbUp_1m',smooth(f*7.5)*smooth((1-f)*7),f)
    }
    if(g.stagger>0)overlay('Hit_Chest',smooth(g.stagger*4)*(g.attack?.21:.82),1-g.stagger/.46)
    if(this.swim>.001){
      for(const l of layers)l.weight*=1-this.swim
      loop('Swim_Idle_Loop',this.swim*(1-this.move))
      loop('Swim_Fwd_Loop',this.swim*this.move)
    }
    if(g.board){
      const {exit,exitClip=exit,stepping,travelled,progress:f}=g.board
      if(stepping)overlay('walk',stepping,mod(travelled/1.43+.54))
      if(mounting)overlay('Driving_Loop',smooth((f-.067)/.669),mod(t/this.clips.Driving_Loop.duration))
      else{
        const weight=smooth(f/.128)
        const seated=smooth((f-.167)/.646)
        overlay(exitClip?'Sitting_Exit':'Sitting_Enter',weight,exitClip?1-seated:seated)
        const stance=g.passenger?'Sitting_Idle_Loop':'Driving_Loop'
        overlay(stance,smooth((f-.566)/.399),mod(t/this.clips[stance].duration))
      }
    }else if(g.driving||g.helm){
      const name=g.passenger||g.helmSeat>0?'Sitting_Idle_Loop':'Driving_Loop'
      overlay(name,1,mod(t/this.clips[name].duration))
    }
    else if(g.dead){
      const elapsed=g.time-g.deathTime
      overlay('Death01',smooth(elapsed/.13),elapsed/Math.min(1.58,this.clips.Death01.duration))
    }
    for(const action of this.used)action.setEffectiveWeight(0)
    this.used.length=0
    for(const {name,weight,f} of layers){
      if(!weight)continue
      let action=this.actions[name]
      for(let i=1;action.weight>0;i++){
        const key=name+'#'+i
        action=this.actions[key]||this.bindAction(this.clips[name],key)
      }
      action.time=f*this.clips[name].duration
      action.setEffectiveWeight(weight)
      this.used.push(action)
    }
    this.mixer.update(0)
    this.rootSample.copy(this.hips.position)
    for(const [bone,q] of this.restorable)q.copy(bone.quaternion)
    this.poseSaved=true
    if(g.driving||g.board||g.helm){
      this.grip.enabled=false;this.gripWeight.value=0;this.fieldPose.reset()
      this.feet.reset()
      if(g.helm){sitAboard(this,g);return}
      const release=g.board?.pickup&&this.balance.release
      if(release)release.startLift(this,g)
      this.driver.fit(this,g,dt)
      if(release)release.finishLift(this,g.board)
      return
    }
    const carrying=this.fieldPose.layer(this,g,dt)||toss||blade
    // Small grounded offsets, reactive torso and gaze. Actions remain on the
    // same skeleton, so changing direction never swaps out a rendered model.
    this.grip.enabled=false;this.gripWeight.value=0
    if(g.dead)return
    const ready=!g.seat&&!g.air&&!g.swimming&&!g.evading&&!g.vault&&!this.motion&&g.attack<=0&&g.stagger<=0&&!carrying
    const nearby=clamp((4.54-(g.horde.nearest??Infinity))/3.52)
    const attacking=g.melee?.active,held=g.melee?smooth((g.melee.readyUntil-g.time)/.414):0
    const alert=ready?Math.max(g.focus?1:held,nearby*.898)*(1-.78*this.sprint):0
    // Let the free hand leave the conversation before the guard takes
    // its full weight. Actual attacks and player aim keep priority.
    const guard=dialogue&&g.foe?5+6*smooth(this.brace/.32):10
    this.brace=decay(this.brace,attacking?1:alert,attacking?29:g.focus?22:ready?guard:21,dt)
    const yawRate=turn(this.lastYaw??g.yaw,g.yaw)/Math.max(dt,.0001)
    this.lastYaw=g.yaw
    const active=!!g.seat&&g.seat.phase!=='idle'||g.air||g.vault||g.evading||g.swimming||g.stagger>0||g.attack>0
    const free=!active&&!this.motion&&!g.focus
    // Curl as the forearm swings forward and relax at extension. Bracing
    // and actions override this, and a carried bottle has its own hand pose.
    const settle=free&&!g.seat&&!g.down&&!this.treads?(1-this.move)*(1-this.talk)*(1-this.fold)*(1-this.brace)*(1-this.crouch):0
    this.relaxed=decay(this.relaxed,settle,settle>this.relaxed?7.6:20,dt)
    const curl=g.attack>0?1:g.vault||g.swimming||this.motion?.095:
      .326+(this.fittedHero?-.124:.116)*this.relaxed+.32*this.jog+.139*this.sprint+.07*this.crouch
    const fist=attacking?.kind==='shove'?.13:Math.max(curl,this.brace,clamp((6-g.degrees)/16)*.43)
    const swing=attacking?0:Math.sin(this.phase)*this.move*.081+
      this.relaxed*(.054*Math.sin(this.breath*.73+this.face.offset)+.021*Math.sin(this.time*2.31))
    const hold=this.motion?.welcome?exchange?.voice.curl:dialogue?.aid!=null?dialogue.voice.press:0
    const left=hold&&(this.motion?.welcome||dialogue.sign===1)
    const palm=ready?mix(clamp(fist+swing),.123,this.balance.repose):clamp(fist+swing)
    this.bend.set(decay(this.bend.x,left?hold:palm,attacking?34:18,dt),
      decay(this.bend.y,hold&&!left?hold:clamp(fist-swing),attacking?34:18,dt))
    const accel=(this.speed-this.lastSpeed)/Math.max(dt,.0001)
    this.lastSpeed=this.speed
    this.drive=decay(this.drive,free?clamp(accel*.0091,-.096,.18):0,11,dt)
    this.lean=decay(this.lean,free?clamp(yawRate*.049,-.24,.24)*this.jog:0,9,dt)
    this.exertion=decay(this.exertion,Math.max(clamp(1-g.stamina/81),this.sprint*.83,lowRun*.56),1.71,dt)
    this.breath+=dt*TAU*(.253+this.exertion*.337)
    this.rest=free&&!g.seat&&this.speed<.18?this.rest+dt:0
    const winded=Math.sin(this.breath)*(.008+this.exertion*.031)
    const gazeTarget=g.interaction?.target.p||g.prompt?.item?.p
    const lookAt=gazeTarget&&this.rest>.23?turn(this.poseYaw,heading(sub(gazeTarget,g.p))):null
    let aim=g.seat?.weight>.2?.25*Math.sin(t*.74):turn(this.poseYaw,g.camYaw)
    const browsing=lookAt!==null&&Math.abs(lookAt)<1.15&&Math.abs(aim)<.83
    // Let the head lead a turn briefly, then face along the stride. Ease
    // the camera's influence across a half turn as movement starts or ends.
    const travelling=walk>.001&&free&&ready&&!pinned&&!attacking&&!g.down&&!g.talking&&!g.interaction
    if((this.balance.idle||travelling||free&&this.balance.lowered>.5)&&Math.abs(aim)>2.1)aim*=smooth((Math.PI-Math.abs(aim))/(Math.PI-2.1))
    if(travelling)aim+=(clamp(yawRate*.045,-.25,.25)-aim)*walk
    const glance=this.balance.scan+.063*smooth((this.rest-2)/1.6)*Math.sin(t*1.17)
    let look=clamp(browsing?lookAt*.67+aim*.33+(g.talking?0:glance*.59):aim+glance,-.81,.81)
    if(service)look*=1-service.weight*.93
    if(ladder)look*=.19
    this.look=decay(this.look,look,10,dt)
    const conversation=!!g.talking||g.prompt?.action==='partner'
    const high=conversation?(g.talking?-.139:-.079):browsing?.154:0
    const tilt=clamp(g.pitch-.12+high,-.54,.52)
    this.tilt=decay(this.tilt,service?mix(tilt,.058,service.weight):ladder?tilt*.32:tilt,10,dt)
    if(g.interaction){
      const v=g.interaction.target
      const h=Math.hypot(v.p[0]-g.p[0],v.p[1]-g.p[1])
      this.look=decay(this.look,clamp(turn(g.yaw,heading(sub(v.p,g.p))),-.7,.7),23,dt)
      this.tilt=decay(this.tilt,clamp(Math.atan2(g.y+1.43-v.y,h)*.67,-.26,.55),21,dt)
    }
    if(this.treads){
      const {amount:w,travel}=this.treads
      this.lowerBack.rotateX(w*(travel>0?.131:.053)*this.move)
      this.head.rotateX(w*(travel>0?.036:.19))
      // Bend deeper on a fast descent. The pelvis is still above its
      // support as the leading leg reaches for the lower tread.
      this.hips.position.y+=w*((g.crouch?.021:.046)-(travel<0?.056:0)*this.sprint)
    }
    const upright=free?lowRun*.115:0
    this.lowerBack.rotateX(upright+this.drive+this.exertion*.069+(free?winded:0))
    this.lowerBack.rotateZ(this.lean*.74)
    this.chest.rotateZ(this.lean*.3)
    this.chest.rotateY(-this.look*.31*(1-this.fieldPose.raise))
    if(service)service.posture(this)
    else if(g.interaction?.weight>.001&&!g.interaction.door){
      const {name,weight:w}=g.interaction
      const low=name==='Fixing_Kneeling'
      if(low||name==='Chest_Open'){
        const bend=w*(this.name==='female-mechanic'?(low?.486:.341):low?.266:.205)
        this.lowerBack.rotateX(bend)
        this.chest.rotateX(bend*.24)
        if(!low)this.hips.position.y-=w*.039
      }
    }
    this.head.rotateZ(-this.lean*.52)
    this.head.rotateY(-this.look*.68)
    const headUp=this.raise=decay(this.raise,free&&!g.seat&&!browsing&&!g.down?.123-.057*this.relaxed:0,21,dt)
    this.head.rotateX(-upright*.91+this.tilt*.81-this.drive*.74-(free?winded*.64:0)-headUp-.115*this.talk)
    if(this.talk>.001)this.head.rotateY(-this.talk*.083)
    this.hips.position.y+=this.swim*(.64+.182*this.move)-walk*forward*((1-this.jog)*.034+this.jog*(1-this.sprint)*.019)
    if(this.swim>.08){
      // The three imported necks differ in length. Anchor the head above
      // the actual surface throughout a moving-to-treading crossfade.
      this.head.updateWorldMatrix(true,false)
      const air=this.head.matrixWorld.elements[13]-g.space.height(g.p)
      const line=.124+Math.sin(t*5.1)*.017
      this.hips.position.y+=clamp((line-air)*.83,-.343,.49)*smooth((this.swim-.08)/.77)
    }
    this.travelHeight=this.hips.position.y
    this.balance.apply(this,g,free||guarding&&ready||this.motion?.welcome||this.fieldPose.show&&!active,dt)
    this.balance.posture(this,g,guarding&&ready)
    this.balance.carry(this,g)
    if(this.fold>.001&&this.fold<.999)this.clips.Standing.clearPouches(this.swing.arms,this.fold)
    if(seated)seatedPose(g,this,seatFit(this))
    if(blade)this.fight.weapon.body(this,g,dt)
    else if(toss)this.fight.reset()
    else this.fight.fit(this,g,dt)
    if(!this.seatRelease)this.balance.release.apply(this,g)
    this.feet.step(g,this,dt)
    const arms=ready?(1-this.talk)*(1-this.fold)*(1-this.brace)*(1-this.fieldPose.blend)*(1-this.crouch):0
    this.swing.fit(this,arms*(1-this.balance.release.weight),dt)
    if(ready&&this.balance.repose>.001&&!g.down&&!g.interaction)this.restingArm.fit(this,this.balance.repose)
    this.fight.hands(this,g)
    this.fieldPose.fit(this,g)
    if(seated)seatHands(g,this)
    if(blade)this.fight.weapon.fit(this,g)
    // The outgoing grip must not turn a newly fired weapon back toward
    // its previous bearing during a quick exchange.
    if(this.fieldPose.shot)this.weaponHands.remaining=0
    this.weaponHands.settle(this,g,dt)
    if(toss)this.bend.y=!toss.released?.94:.08
    if(ladder)climbLadder(this,g)
    else if(g.vault)braceLedge(this,g)
    else if(arms>.1&&!g.interaction&&this.balance.shield>.001)this.shade.fit(this,this.balance.shield*arms)
    if(service)service.fit(this,g)
    else{
      if(g.interaction?.weight>.0001&&!active&&!carrying)this.grip.touch(this,g)
      // Before the seat takes any weight, input may release the action
      // outright. Ease out of the last solved step, including its hands.
      if(seated&&g.seat.phase==='enter'&&g.seat.time<.22&&!this.motion){
        this.balance.release.capture(this,this.poseYaw,g.seat.depth<0?.216:.157)
        this.seatRelease=true
      }else if(this.seatRelease&&!this.motion&&!g.talking&&!g.down){
        // Let Footing remember the real standing stance before blending
        // off the interrupted step, never an ankle still in mid-swing.
        this.balance.release.apply(this,g)
        this.hips.updateMatrixWorld(true)
        for(const {boot,shadow,profile} of this.feet.legs)if(shadow){
          shadow.x=boot.matrixWorld.elements[12]
          shadow.z=boot.matrixWorld.elements[14]
          shadow.opacity*=1-smooth((boot.matrixWorld.elements[13]-shadow.y-profile.bottom)/.132)
        }
      }else this.balance.release.save(this,g.interaction)
    }
    if(dialogue)dialogue.pose(this,g,dt)
    if(this.motion?.name==='Consume'&&!active&&!carrying){
      this.grip.update(this,this.motion,(this.time-this.motion.start)/this.motion.length,
        this.motion.welcome?this.face.conversation?.water:undefined,g.heldItem===this.motion.item)
    }else if(g.heldItem&&g.bag?.[g.heldItem]&&ready&&!g.interaction&&!service&&!dialogue&&!g.down&&!g.helm&&!g.flight){
      this.grip.carry(this,g.heldItem)
    }
  }
  dispose(){
    dropHuman(this)
    this.clothes?.geometry.dispose()
    this.outfitMaterial?.dispose()
    this.root.removeFromParent()
    this.helmet.dispose()
    this.mixer.stopAllAction()
    this.mesh.skeleton.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.map?.dispose()
    this.mesh.material.normalMap?.dispose()
    this.mesh.material.dispose()
  }
}
