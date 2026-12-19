import {Quaternion,Vector2,Vector3} from 'three'
import {clamp,decay,roll,TAU} from './geo.js'
import {Driver} from './driver.js'
import {FieldPose} from './field-pose.js'
import {reach} from './grip.js'

// One solver per town skeleton, not per actor. Write a complete local
// pose on each visit. Only small timing and attachment records live with
// individual raiders, so two people can share the rig in the same draw.
const names=['Idle_Loop','walk','run','Driving_Loop','Death01']
const reset=()=>{}
export class RaiderPose{
  constructor({root,mesh},clips,model){
    const bone=name=>root.getObjectByName(name)
    this.name=model===1?'female-mechanic':model===3?'fisherman':'hiker'
    this.root=root;this.mesh=mesh;this.clips=clips
    this.hips=bone('Hips');this.head=bone('Head')
    this.lowerBack=bone('Spine02');this.chest=bone('Spine')
    this.bend=new Vector2()
    this.standing=this.hips.position.clone()
    this.turn=new Quaternion()
    this.poses={}
    for(const name of names){
      const clip=clips[name],curves=new Map(clip.tracks.map(t=>[t.name,t]))
      const joints=mesh.skeleton.bones.map(b=>({bone:b,rest:b.quaternion.clone(),
        channel:curves.get(b.name+'.quaternion')?.createInterpolant()}))
      this.poses[name]={joints,duration:clip.duration,hip:curves.get('Hips.position')?.createInterpolant()}
    }
    this.neutral=this.poses.Idle_Loop.hip.evaluate(0)[1]
    this.feet={reset,legs:['Left','Right'].map(s=>({
      upper:bone(s+'UpLeg'),lower:bone(s+'Leg'),boot:bone(s+'Foot')
    }))}
    this.swing={reset}
    this.driver=new Driver(this)
    this.field=new FieldPose(this)
    this.scene={equip:{},loaded:{},vehicles:{}}
    this.reload={};this.shot={}
  }
  sample(name,phase,weight=1){
    const {joints,duration,hip}=this.poses[name],time=duration*phase
    for(const {bone,rest,channel} of joints){
      const rotation=channel?this.turn.fromArray(channel.evaluate(time)):rest
      if(weight===1)bone.quaternion.copy(rotation)
      else bone.quaternion.slerp(rotation,weight)
    }
    // Keep authored gait height and the full pelvis drop. Horizontal
    // motion belongs to the host, including on a rebased replica.
    const h=this.standing.y+(hip?hip.evaluate(time)[1]-this.neutral:0)
    const p=this.hips.position
    p.y+=(h-p.y)*weight
  }
  drive(e,v,dt){
    this.sample('Driving_Loop',this.time/this.poses.Driving_Loop.duration%1)
    // Hunch towards the wheel, but keep the eyes above the dashboard.
    this.lowerBack.rotateX(.182)
    this.lowerBack.rotateZ(-.102)
    this.chest.rotateX(.074)
    this.head.rotateX(-.182)
    const s=this.scene
    s.p=v.p;s.y=v.y;s.yaw=v.yaw;s.driving=v.id;s.vehicles[v.id]=v
    // Brief mirror checks between steering corrections.
    s.camYaw=v.yaw-.92*Math.max(0,Math.sin(this.time*1.37))**12
    this.driver.look=e.look||0;this.driver.brake=e.brake||0
    this.driver.fit(this,s,dt)
    e.look=this.driver.look;e.brake=this.driver.brake
    delete s.vehicles[v.id];s.driving=null
    // Preserve suspension and cushion offsets in the instance, leaving
    // just articulated joints in the pose texture.
    e.mount.copy(this.root.matrix)
    this.root.position.set(0,0,0);this.root.quaternion.identity()
  }
  carry(e,time,dt){
    const a=e.actor,s=this.scene,id=e.gun
    const speed=a.speed||0,run=clamp((speed-1.8)/1.35)
    const stride=(e.phase+(a.travel??time*speed)/(1.46+run*1.26))%1
    this.phase=stride*TAU;this.sprint=run;this.move=clamp(speed/.85)
    this.breath=this.time*1.87;this.exertion=this.move*.75
    this.sample('Idle_Loop',this.time/this.poses.Idle_Loop.duration%1)
    if(this.move)this.sample('walk',stride,this.move)
    if(run)this.sample('run',(stride+.366)%1,run)
    const hit=time-(a.hitAt??-Infinity)
    const flinch=hit>=0&&hit<.46?Math.sin(Math.PI*Math.sqrt(hit/.46))*(1-hit/.46):0
    const warn=a.state==='warn'
    if(id){
      const pose=this.field
      s.time=time;s.equip.gun=id;s.loaded[id]=1
      s.focus=warn||a.state==='aim'
      this.shot.id=id;this.shot.time=a.shotAt;this.shot.focused=true
      s.shotFX=a.shotAt!=null&&time>=a.shotAt?this.shot:null
      this.reload.id=id;this.reload.progress=clamp((time-(a.reloadAt??time))/1.7)
      s.reload=a.state==='reload'?this.reload:null
      s.breathPhase=this.breath;s.breathAmount=.46
      // The warning stops at low ready. The stock seats and the muzzle
      // rises onto the actual sight line before the first round.
      const pitch=(a.pitch||0)+(warn?.27:0)
      e.pitch=decay(e.pitch??pitch,pitch,a.state==='aim'?29:15,dt)
      s.pitch=e.pitch-.22*flinch
      pose.reset()
      pose.id=id;pose.age=pose.blend=1;pose.raise=e.raise??0
      pose.layer(this,s,dt)
      e.raise=pose.raise
    }
    this.lowerBack.rotateX(-.26*flinch)
    this.chest.rotateZ(.19*flinch*e.side)
    this.head.rotateX(.23*flinch+(warn?-.14:0))
    this.head.rotateY(a.state==='guard'?.26*Math.sin(this.time*1.4):0)
    if(id){
      this.field.fit(this,s)
      e.position.copy(this.field.position);e.rotation.copy(this.field.rotation)
      Object.assign(e.mechanics,this.field.mechanics)
    }
  }
  fall(e,age){
    const phase=Math.min(.999,age/1.47)
    this.sample('Death01',phase,clamp(age/.16))
    const settle=clamp((phase-.61)/.34)
    if(!settle)return
    // Carrying a pack props the shoulders up. Let the forearms settle
    // independently, without moving the body away from the loot point.
    const load=e.pack*settle
    this.hips.position.y+=.026*load
    this.lowerBack.rotateX(.227*load)
    this.chest.rotateX(-.094*load)
    this.head.rotateY(.33*e.side*settle)
    this.root.updateMatrixWorld(true)
    for(const {upper,wrist,hand,side} of this.driver.arms){
      const target=new Vector3().setFromMatrixPosition(hand.matrixWorld)
      target.x*=1-(.05+.12*e.phase)*settle
      target.z*=1-.085*settle
      target.y+=(.079-target.y)*settle
      reach(upper,wrist,hand,target,new Vector3(-side*.33,-.13,.066),settle)
    }
  }
  solve(e,time,v){
    const a=e.actor,elapsed=time-e.sampled
    const dt=elapsed>=0?Math.min(.6,elapsed):.6
    this.time=time+e.phase*7
    this.bend.setScalar(0)
    this.hips.position.copy(this.standing)
    if(v)this.drive(e,v,dt)
    else{
      const age=e.dead?Math.max(0,time-(a.deathAt??-Infinity)):0
      if(age<.16)this.carry(e,time,dt)
      if(e.dead)this.fall(e,age)
    }
    this.root.updateMatrixWorld(true)
    this.mesh.skeleton.update()
    e.sampled=time
    return this.mesh.skeleton.boneMatrices
  }
}

export function posture(seed){
  return {phase:roll(seed,57),side:roll(seed,64)<.5?-1:1}
}
