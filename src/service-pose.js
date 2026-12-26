import {Vector3 as V,Quaternion as Q,Euler} from 'three'
import {Contact} from './field-pose.js'
import {checkPanel,servicePanel} from './service-panel.js'
import {observedRoadTool} from './road-recovery.js'
import {garments} from './wardrobe/catalogue.js'
import {clamp,mix,turn} from './geo.js'

const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const forward=new V(0,0,1)
const armPose=[new Q(),new Q(),new Q()]
// Fit a 19 mm radius through the four closing pads and the thumb.
// Rows are bare and gloved. Palm centre, two knuckle slopes and curl
// come from the visible wardrobe hands on each skeleton.
const holds={
  hiker:[[.087,.05,.039,-.25,.66,.64],[.101,.036,.036,.38,.66,.81]],
  'female-mechanic':[[.075,.047,.04,.02,.59,.64],[.087,.037,.051,.23,.54,.69]],
  fisherman:[[.08,.049,.03,.09,.66,.64],[.094,.038,.037,.35,.58,.76]]
}
function sockets(actor){
  return actor.driver.arms.map(arm=>{
    const side=-arm.side,other=side>0?'right':'left'
    const glove=actor.fitted?.items?.some(g=>g.side!==other&&garments[g.id]?.slot==='gloves')
    const [h,t,r,x,z,bend]=holds[actor.name][glove?1:0]
    const offset=new Q().setFromEuler(new Euler(x*side,0,z,'ZXY')).multiply(arm.offset)
    const palm=new V(h,t,r*side).applyQuaternion(offset.clone().invert())
    return {...arm,offset,palm,bend}
  })
}
function grip(contact,arm,at,root,w){
  const {upper,wrist,hand}=arm
  if(w<1){
    armPose[0].copy(upper.quaternion)
    armPose[1].copy(wrist.quaternion)
    armPose[2].copy(hand.quaternion)
  }
  contact.solve(arm,at,root,1)
  if(w<1){
    upper.quaternion.slerp(armPose[0],1-w)
    wrist.quaternion.slerp(armPose[1],1-w)
    hand.quaternion.slerp(armPose[2],1-w)
    upper.updateMatrixWorld(true)
  }
}

// Draw a tin, tighten a clamp and lever a seam at their own rhythms.
// The last loaded stroke spans the tick that rechecks and spends stock.
function pressure(t,kind){
  const strip=kind==='strip'
  const cycle=t*((kind==='patch'?4:3)+(strip?.742:.562))
  const f=cycle%1
  return strip?smooth((f-.107)/.59)*smooth((1-f)/.232):
    smooth(f/.47)*smooth((1-f)/.391)
}

export class ServicePose{
  left=new Contact()
  right=new Contact()
  position=new V()
  rotation=new Q()
  angle=new Euler(0,0,0,'YXZ')
  axis=new V()
  axisTurn=new Q()
  tip=new V()
  parked=new V()
  socket=new V()
  reset(){
    this.job=this.mark=null
    this.active=this.visible=false
    this.drop=this.back=this.weight=this.scale=this.load=this.grasp=0
  }
  // Run before restoring the mixer so an interruption can release the
  // actual last hand and knee pose. It never holds movement or input.
  begin(actor,g){
    const job=g.roadWork||observedRoadTool(g)
    if(job&&job!==this.job){
      this.arms=sockets(actor)
      this.mark=servicePanel(actor.view,g,job)
      this.job=job
      this.kind=job.plan.kind
      this.finish=null
      this.active=true
    }
    if(!this.active)return
    if(!job&&this.job){
      if(this.job.finished)this.finish=g.time
      this.job=null
    }
    const out=job||this.finish===null?0:g.time-this.finish
    if(!job&&(this.finish===null||out>=.558||g.speed>.11||g.attack||g.focus||g.dead||g.interaction||
      g.stagger||g.gesture||g.reload||g.seat||g.board||g.driving||g.vault||g.evading||g.air||g.melee?.active)){
      if(this.weight>.01&&out<.558)actor.balance.release.capture(actor,actor.poseYaw,.284)
      this.reset()
      return
    }
    const t=job?job.elapsed:Infinity
    if(job)checkPanel(g,job,this.mark)
    const drive=job?clamp((t-.623)/(job.plan.seconds-.749)):1
    this.force=pressure(drive,this.kind)
    this.weight=smooth(t/.389)*smooth((.558-out)/.396)
    this.clip=.277+.029*smooth(t/.502)+.126*this.force+.177*smooth((out-.14)/.376)
    const space=this.mark.stow?this.mark.aim:1
    this.grasp=smooth((t-.045)/.27)*smooth((.535-out)/.268)*space
    this.load=smooth((t-.297)/.326)*smooth((.256-out)/.204)
    this.scale=smooth((t-.315)/.111)*smooth((.267-out)/.109)*space
    this.visible=this.scale>.001
  }
  face(actor){
    actor.poseYaw+=turn(actor.poseYaw,this.mark.yaw)*this.weight
  }
  posture(actor){
    const {gap,aim,back}=this.mark,short=actor.name==='female-mechanic'
    const shift=aim*clamp((gap-.785)*.65,-.248,.111)
    const brace=(this.kind==='strip'?-.066:.039)*this.force
    const lean=(shift+brace)*this.weight
    actor.lowerBack.rotateX(lean)
    actor.hips.position.z+=lean*(short?.43:.28)-back*this.weight*aim
    actor.chest.rotateY((this.force-.5)*.116*this.weight)
    actor.head.rotateX((.116-lean*.35)*this.weight)
  }
  fit(actor,g){
    const {root}=actor,[off,main]=this.arms
    const {kind,mark,force,grasp,scale,load,left,right,position,rotation,angle,tip,axis,parked}=this
    const draw=kind==='draw',strip=kind==='strip'
    const short=actor.name==='female-mechanic'
    root.updateMatrixWorld(true)
    const high=actor.head.matrixWorld.elements[13]-root.position.y
    // Follow the close kneel from just behind the brow. Leave enough
    // room below the lens for a full stroke even on the shorter rigs.
    const near=mark.aim*smooth((.72-mark.gap)/.193)
    const rise=Math.max(0,mark.y-g.y+.318-high)
    this.drop=clamp(1.59-high-near*rise,0,.763)*this.weight
    this.back=mark.back*1.45*mark.aim*this.weight
    if(!grasp)return
    // The socket stays on the vehicle while the grip rotates or pulls
    // back. With a blocked approach, prepare the piece in the lap.
    const roll=draw?.051*force:strip?-.284+.113*force:-.49+.968*force
    angle.set(strip?-.32+.656*force:.034,strip?.098-.19*force:0,roll)
    rotation.copy(root.quaternion).multiply(this.axisTurn.setFromEuler(angle))
    axis.copy(forward).applyQuaternion(rotation)
    tip.set(mark.p[0]-g.p[0],mark.y-g.y,mark.p[1]-g.p[1]).add(root.position)
    const depth=short?.596:.657
    const arm=clamp(mark.gap-depth,.115,.63)
    position.copy(tip).addScaledVector(axis,-arm-(draw?.055*(1-force):0))
    parked.set(0,short?.507:.533,short?.319:.373).applyQuaternion(root.quaternion).add(root.position)
    if(mark.aim<1)parked.addScaledVector(axis,.054*force*(1-mark.aim))
    position.lerp(parked,1-load*mark.aim)

    const span=strip?.134:.132
    left.socket.set(draw?.209:span,0,0)
    right.socket.set(-span,draw?.016*scale:0,0)
    left.prepare(off,rotation,angle.set(.047,0,Math.PI/2),1)
    right.prepare(main,rotation,angle.set(.047,0,-Math.PI/2),1)
    // Constrain the whole piece to both arm lengths, including the
    // knuckle offset, rather than stretching either arm to meet it.
    right.constrain(position);left.constrain(position);right.constrain(position)
    grip(right,main,position,root,grasp)
    grip(left,off,position,root,grasp)
    actor.bend.x=mix(actor.bend.x,off.bend,grasp)
    actor.bend.y=mix(actor.bend.y,main.bend,grasp)
    const end=this.socket.copy(position).addScaledVector(axis,.115)
    end.lerp(tip,load*mark.aim)
  }
}
