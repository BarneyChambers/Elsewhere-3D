import {Quaternion,Vector2,Vector3} from 'three'
import {clamp,decay,roll,TAU} from './geo.js'
import {Driver} from './driver.js'
import {FieldPose} from './field-pose.js'
import {reach} from './grip.js'
import {sole} from './footing.js'
import {exitHand,exitStance,leadSide} from './driver-exit.js'
import {RaiderMotion} from './raider-motion.js'
import {arms,legs} from './injury.js'
import {raiderReloadTime} from './raider-injury.js'

// One solver per town skeleton, not per actor. Write a complete local
// pose on each visit. Only small timing and attachment records live with
// individual raiders, so two people can share the rig in the same draw.
const names=['Idle_Loop','walk','run','Walking_Backwards','Running_Strafe_Left','Running_Strafe_Right',
  'Driving_Loop','Death01','Crouch_Fwd_Loop']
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
    this.action=new RaiderMotion()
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
  drive(e,v,dt,time){
    this.sample('Driving_Loop',this.time/this.poses.Driving_Loop.duration%1)
    // Hunch towards the wheel, but keep the eyes above the dashboard.
    this.lowerBack.rotateX(.182)
    this.lowerBack.rotateZ(-.102)
    this.chest.rotateX(.074)
    this.head.rotateX(-.182)
    const t=(time-(e.shockAt??-Infinity)+.011)/.53
    if(t>=0&&t<1){
      // A short startle before the heavier shoulder folds. Apply both
      // above the cushion, before solving the hands against the wheel.
      const snap=e.shock*Math.sin(Math.PI*Math.sqrt(t))*(1-t)*1.21
      const dip=e.shock*Math.sin(Math.PI*t)*(1-t)*1.65
      this.lowerBack.rotateX(.141*dip)
      this.chest.rotateZ(e.side*.13*dip)
      this.chest.rotateY(e.side*.19*snap)
      this.head.rotateX(.39*snap)
      this.head.rotateY(-e.side*.34*snap)
      this.head.rotateZ(e.side*.26*snap)
    }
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
  scramble(e,stride,{duck,brace}){
    // Stay over the checked landing, not an interpolated spot through
    // the door. The leading knee takes the weight as the hands come up.
    this.sample('Crouch_Fwd_Loop',(stride+.402)%1,(.64+.12*brace)*duck)
    this.lowerBack.rotateX(.085*duck+.18*brace)
    this.chest.rotateZ(e.side*(.19*duck-.35*brace))
    this.head.rotateY(e.side*(.6*duck-.48*brace))
    this.head.rotateX(-.07*duck-.135*brace)
    this.root.updateMatrixWorld(true)
    for(const {upper,wrist,hand,side,goal} of this.driver.arms){
      const contact=exitHand(side,e.side===side,brace)
      goal.set(-contact.side,contact.y,contact.forward)
      goal.lerp(new Vector3().setFromMatrixPosition(hand.matrixWorld),1-duck)
      reach(upper,wrist,hand,goal,new Vector3(-side*.19,-.25,-.14),duck)
    }
  }
  landing(e,space){
    // The crouch and sprint have different stride lengths. Measure the
    // skinned soles during the blend so neither cuts through the roadway.
    const point=this.solePoint??=new Vector3(),mesh=this.mesh,p=mesh.geometry.attributes.position
    this.contacts??=[sole(mesh,true),sole(mesh,false)]
    this.root.updateMatrixWorld(true)
    const a=e.actor,yaw=a.yaw-(e.door?e.side*Math.PI/2:0)
    const c=Math.cos(yaw),s=Math.sin(yaw)
    let lift=0
    for(const [index,sole] of this.contacts.entries()){
      let x,y=Infinity,z
      for(const i of sole){
        mesh.applyBoneTransform(i,point.fromBufferAttribute(p,i)).applyMatrix4(mesh.matrixWorld)
        if(point.y<y){x=point.x;y=point.y;z=point.z}
      }
      if(!Number.isFinite(y))continue
      const floor=space?space.ground([a.p[0]-c*x+s*z,a.p[1]-s*x-c*z],a.y)-a.y:0
      const delta=clamp(floor,0,.24)+.016-y
      if(e.dead){
        // Let the knee buckle. Raising the pelvis here lifts the whole
        // casualty back towards standing in the middle of the fall.
        const {upper,lower,boot}=this.feet.legs[index]
        const q=new Quaternion().setFromRotationMatrix(boot.matrixWorld)
        const goal=new Vector3().setFromMatrixPosition(boot.matrixWorld)
        goal.y+=delta
        reach(upper,lower,boot,goal,new Vector3(index?-.22:.22,.65,.55))
        boot.quaternion.setFromRotationMatrix(lower.matrixWorld).invert().multiply(q).normalize()
      }else lift=Math.max(lift,delta)
    }
    this.hips.position.y+=lift
  }
  carry(e,time,dt,space){
    const a=e.actor,s=this.scene,action=this.action
    const id=(e.missing&arms)===arms||(e.missing&legs)===legs?null:e.gun
    const driver=a.role==='driver'&&!(e.missing&legs)
    this.breath=this.time*1.87
    if(driver){
      const speed=a.speed||0,run=clamp((speed-1.8)/1.35),travel=a.travel??time*speed
      // Short catching steps lengthen smoothly through the landing.
      const stride=((e.side<0?.5:0)+travel/2.72+.325*(1-Math.exp(-1.43*travel)))%1
      this.phase=stride*TAU;this.sprint=run;this.move=clamp(speed/.85)
      this.sample('Idle_Loop',this.time/this.poses.Idle_Loop.duration%1)
      if(this.move)this.sample('walk',stride,this.move)
      if(run)this.sample('run',(stride+.366)%1,run)
      const exit=exitStance(e.lean)
      if(exit)this.scramble(e,stride,exit)
      action.hit(e,time,1-(exit?.duck||0))
      action.flinch(this,e)
      return
    }
    action.gait(this,e,time,dt)
    action.hit(e,time)
    const warn=a.state==='warn'
    if(id){
      const pose=this.field
      s.time=time;s.equip.gun=id;s.loaded[id]=1
      s.focus=warn||a.state==='aim'
      this.shot.id=id;this.shot.time=e.shotAt;this.shot.focused=true
      s.shotFX=e.shotAt!=null&&time>=e.shotAt?this.shot:null
      this.reload.id=id;this.reload.progress=clamp((time-(a.reloadAt??time))/raiderReloadTime(a))
      s.reload=a.state==='reload'?this.reload:null
      s.breathPhase=this.breath;s.breathAmount=.46
      // The warning stops at low ready. The stock seats and the muzzle
      // rises onto the actual sight line before the first round.
      const pitch=(a.pitch||0)+(warn?.27:0)
      e.pitch=decay(e.pitch??pitch,pitch,a.state==='aim'?29:15,dt)
      s.pitch=e.pitch+action.kick
      pose.reset()
      pose.id=id;pose.age=pose.blend=1;pose.raise=e.raise??0
      pose.layer(this,s,dt)
      pose.sway-=.17*action.hand*action.power
      if(e.missing&arms){
        const fatigue=.016*Math.sin(this.time*7.8)+.013*Math.sin(this.time*3.9)
        pose.sway+=fatigue*clamp((time-(e.shotAt??-Infinity))/.32)
      }
      e.raise=pose.raise
    }
    action.stance(this,e,time,space)
    action.flinch(this,e)
    if(warn)this.head.rotateX(-.14)
    if(id){
      this.field.fit(this,s)
      action.prop(this,e,time)
      e.position.copy(this.field.position);e.rotation.copy(this.field.rotation)
      Object.assign(e.mechanics,this.field.mechanics)
    }else if(action.floor){
      // A prone casualty must never rise to play the standing death clip.
      action.brace(this,e)
    }
  }
  fall(e,age,low){
    const phase=Math.min(.999,age/1.47),down=clamp(age/.59)
    const blend=low?down*down*(3-2*down):clamp(age/.16)
    this.sample('Death01',low?.999:phase,blend)
    this.hips.position.x+=(this.standing.x-this.hips.position.x)*blend
    this.hips.position.z+=(this.standing.z-this.hips.position.z)*blend
    const settle=low?blend:clamp((phase-.61)/.34)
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
      if(e.door)target.x=clamp(target.x,-.39,.39)
      target.z*=1-.085*settle
      target.y+=(.079-target.y)*settle
      reach(upper,wrist,hand,target,new Vector3(-side*.33,-.13,.066),settle)
    }
  }
  solve(e,time,v,space){
    const a=e.actor,elapsed=time-e.sampled
    const dt=elapsed>=0?Math.min(.6,elapsed):.6
    this.time=time+e.phase*7
    this.bend.setScalar(0)
    this.hips.position.copy(this.standing)
    if(v)this.drive(e,v,dt,time)
    else{
      const age=e.dead?Math.max(0,time-(a.deathAt??-Infinity)):0
      const low=!!(e.missing&legs)||e.folded||e.lean>.27
      if(age<(low?.59:.16))this.carry(e,time,dt,space)
      if(e.dead)this.fall(e,age,low)
      if(e.lean&&(!e.dead||low))this.landing(e,space)
    }
    this.root.updateMatrixWorld(true)
    if(!e.dead&&(e.missing&legs)&&!this.action.floor){
      // Keep the actual pre-impact grip or arm swing through the fall.
      const from=e.braceFrom??={}
      for(const {hand,side} of this.driver.arms)
        (from[side]??=new Vector3()).setFromMatrixPosition(hand.matrixWorld)
    }
    this.mesh.skeleton.update()
    e.sampled=time
    return this.mesh.skeleton.boneMatrices
  }
}

export function posture(seed){
  return {phase:roll(seed,57),side:leadSide(seed)}
}
