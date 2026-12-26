import {Quaternion,Vector3} from 'three'
import {clamp,turn} from './geo.js'
import {steps} from './ground-motion.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const up=new Vector3(0,1,0),pitchAxis=new Vector3(1,0,0)
const flexed=new Quaternion()

// The three bind poses put the pelvis at different distances along Z.
// Keep each stride centred under its own hips. The toes also have distinct
// hinge axes, including opposite signs on the two sides of some rigs.
export function strideFrame(mesh,leg){
  const {skeleton:sk}=mesh,{toe,bottom}=leg.profile
  const hips=sk.getBoneByName('Hips')
  const base=sk.boneInverses[sk.bones.indexOf(hips)].clone().invert()
  const hinge=toe&&pitchAxis.clone().transformDirection(sk.boneInverses[sk.bones.indexOf(toe)])
  const height=bottom+leg.lower.position.length()+leg.boot.position.length()-leg.upper.position.y
  return {hinge,height,line:base.elements[14],rotation:new Quaternion(),forward:new Vector3(),weight:0}
}

// Walking crests over the planted boot. Running compresses the loaded
// knee and lifts the hips between contacts. Keep some flexion in reserve
// at heel strike, especially on the shorter legs and on a lateral step.
export function stridePelvis(actor,height,amount=1){
  const {move,crouch,goLeft,goRight,back,phase,hips,sprint}=actor
  const side=goLeft+goRight
  const land=actor.land?smooth((actor.balance.recovery-actor.land)/.238):1
  const release=actor.balance.brake?1-smooth(actor.balance.brake.age/.162):1
  const launch=actor.balance.brake?.launch??actor.balance.launch
  const weight=amount*smooth((move-.26)/.62)*(1-crouch)*smooth((launch-.083)/.59)*release*land
  if(!weight)return
  const jog=(1-side-back)*smooth(actor.jog)
  const stride=Math.cos(2*phase-.23)
  const walking=.044-.027*stride+.032*side+.023*back
  const running=.069+.011*sprint+(.027+.004*sprint)*stride
  const compression=walking+(running-walking)*jog
  hips.position.y+=(height-compression-actor.travelHeight)*weight
  const shift=.054*side*Math.cos(phase+.34)
  hips.position.x+=weight*shift
  actor.lowerBack.rotateZ(weight*shift)
  actor.head.rotateZ(-weight*shift*.77)
}

// One cycle per left/right pair. In support, sweep back exactly as far
// as the controller advanced. During recovery add one stride with zero
// relative velocity at both endpoints. Short steps leave the ground more
// slowly, with less knee lift and a shorter period between supports.
export function fitStride(g,actor,leg,target,phase,ground,platform,cut,approach=1){
  const {goRight,goLeft,back,crouch,move,stride,poseYaw:yaw}=actor
  const side=goRight+goLeft
  const across=(goRight-goLeft)/Math.sqrt(Math.max(side,.0001))
  const ahead=(1-side-2*back)/Math.sqrt(Math.max(1-side,.0001))
  const lateral=Math.abs(across)
  const sign=leg.offset?1:-1
  const short=smooth(side+back+crouch)
  const load=smooth((move-.056)/(.72-.43*short))*smooth((actor.balance.launch-.077)/.487)
  const weight=Math.max(cut,load*approach)
  if(weight<.0001)return
  const {root}=actor,{bottom,toe,localToe,bind}=leg.profile
  const step=leg.stride
  const s=Math.sin(yaw),c=Math.cos(yaw),t=phase<0?1+phase:phase
  const jog=(1-short)*smooth(actor.jog),sprint=jog*actor.sprint
  const low=steps.lowBack.stance+(steps.lowSide.stance-steps.lowBack.stance)*lateral
  const high=steps.back.stance+(steps.side.stance-steps.back.stance)*lateral
  // During a change of gait, the clip weights and the measured stride
  // can settle at different rates. Keep the heel within a step of the hip.
  const contact=Math.min(high+(low-high)*crouch-.092*jog-.032*sprint,(.358-.173*lateral)/stride)
  const swing=clamp((t-contact)/(1-2*contact))
  const runStep=smooth((stride-1.57)/1.12)
  const reach=(.041*runStep+.075*sprint)*smooth((t-.514)/.227)*smooth((.951-t)/.185)
  // A sharp change in heading is a sequence of short steps. Extending
  // the swinging leg to full reach sweeps a wide arc through the other
  // shin before the hips have caught up with the change of direction.
  const corner=actor.balance.corner
  const travel=stride*(smooth(swing)-t)-reach
  step.support=contact
  const arc=Math.sin(Math.PI*swing)**2
  const clear=smooth(swing/.137)*smooth((1-swing)/.137)
  const lift=steps.back.lift+(steps.side.lift-steps.back.lift)*lateral
  const crouched=steps.lowBack.lift+(steps.lowSide.lift-steps.lowBack.lift)*lateral
  const peak=lift+(crouched-lift)*crouch+.073*jog+.06*sprint+.022*crouch*actor.jog
  const lead=steps.contact.lead-steps.contact.sprintDelay*actor.sprint
  const prepare=leg.locked?0:corner*smooth((t-.32)/.19)*smooth((1-t-lead)/.064)
  const landing=actor.land?actor.balance.recovery-actor.land:0
  const absorb=smooth(landing/.064)*smooth((.239-landing)/.142)
  const rise=peak*(arc+(.36-.152*lateral-.19*jog)*(clear-arc))*(1-.35*corner)*(1-.49*absorb)+prepare*.047
  step.clearance=rise
  // Roll from heel to flat to ball. The ankle moves forwards as the heel
  // rises, but the metatarsals stay over the same point until toe-off.
  // The running heel follows the shin without folding back over the calf.
  const push=smooth((t-.159+.095*jog+.027*sprint)/(.187+.04*jog))
  const recover=smooth((.559+.135*jog-t)/(.214+.071*jog))
  const strike=smooth((t-.556-.057*jog)/.14)*smooth((.839+.088*jog-t)/.116)
  const roll=(1-short)*(.552*push*recover-.223*strike)+jog*.586*push*recover+sprint*.17*push*recover
  const pitch=(roll+short*arc*(.064+.251*(1-2*swing))*ahead)*(1-cut)
  const flex=(1-cut)*(.191*(1-short)+.183*jog)*smooth((t-.163+.094*jog)/.102)*smooth((.409+.073*jog-t)/.109)
  const lever=roll>0?.102:-.091
  const rock=bottom*Math.sin(roll)+lever*(1-Math.cos(roll))
  step.rock=rock*(1-smooth((t-.215)/.231)*smooth((.734-t)/.139))
  // Open the stance in the direction of a side step. Stagger the heels
  // to let the passing knee clear the knee carrying the load.
  const width=.101+.045*corner+.039*crouch+(.147-.045*crouch)*lateral+.078*lateral*(1-lateral)
  const x=sign*clamp(width+arc*.019+sign*across*travel*(1-corner),steps.side.halfWidth,.442)
  const z=step.line+ahead*travel*(1-corner)-.029-.009*runStep-.034*sprint-.057*crouch+.024*arc-sign*.053*lateral
  const toeOut=step.toeOut=sign*(.062+.135*side)+.051*across
  let dx=c*x+s*z+Math.sin(yaw+toeOut)*step.rock,dz=s*x-c*z-Math.cos(yaw+toeOut)*step.rock
  if(corner){
    // Keep the incoming momentum while the shoulders turn. Limit its
    // sideways component so the passing ankle stays on its own side.
    const [vx,vz]=g.velocity
    const carry=travel*corner/Math.max(2.4,g.speed)
    const lane=sign*clamp(sign*(x+(c*vx+s*vz)*carry),steps.side.halfWidth,.442)-x
    const advance=(s*vx-c*vz)*carry
    dx+=c*lane+s*advance
    dz+=s*lane-c*advance
  }
  if(cut){
    dx+=cut*(actor.balance.cutX-g.p[0]-dx)
    dz+=cut*(actor.balance.cutZ-g.p[1]-dz)
  }
  if(platform){
    const foot=leg.probe
    foot[0]=g.p[0]+dx;foot[1]=g.p[1]+dz
    ground=g.space.ground(foot,g.y)
  }
  const tx=root.position.x+dx,tz=root.position.z+dz
  const depth=bottom+Math.min(.094,Math.abs(pitch)*(pitch>0?.107:.09))
  target.x+=(tx-target.x)*weight
  target.z+=(tz-target.z)*weight
  target.y+=(ground+depth+.005+rise*(1-cut)+.062*(1-weight)-target.y)*weight
  leg.tread=step
  const bearing=cut?yaw+turn(yaw,actor.balance.cutYaw)*cut:yaw
  step.rotation.setFromAxisAngle(up,Math.PI-bearing-toeOut)
    .multiply(leg.tilt.setFromAxisAngle(pitchAxis,pitch)).multiply(bind)
  step.forward.set(s+sign*.21*c*side,0,-c+sign*.21*s*side)
  step.weight=weight
  if(toe){
    flexed.copy(localToe).multiply(leg.tilt.setFromAxisAngle(step.hinge,-flex))
    toe.quaternion.slerp(flexed,weight)
  }
  leg.shadow.x+=(tx+s*.052-leg.shadow.x)*weight
  leg.shadow.z+=(tz-c*.052-leg.shadow.z)*weight
  leg.shadow.y+=(ground-leg.shadow.y)*weight
  leg.shadow.opacity+=(1-clamp(rise/.114)-leg.shadow.opacity)*weight
}

// Pin the sole in world metres, allowing the ankle to rock over it.
// A turn or a cut can carry the body past that contact before toe-off.
export function plantStride(g,actor,leg,target,phase,ox,oz,dt){
  const {support,rock,toeOut}=leg.stride
  const corner=actor.balance.corner,release=.109+.052*corner
  const yaw=actor.poseYaw+toeOut
  // The heel arrives before the ankle is flat. Keep that leading zone
  // through the end of a turn so a slowing pivot cannot drop its anchor.
  const lateral=actor.goLeft+actor.goRight
  // A strafe reversal briefly mixes left and right while the distance
  // clock almost stops. The incoming heel can already be touching
  // before that blend has returned to the normal support window.
  const low=actor.crouch*lateral*smooth((.52-g.speed)/.31)
  const reversal=Math.max(low,smooth(actor.goLeft*actor.goRight/.018))
  const extra=(.036+.016*corner)*(1-lateral)+.055*reversal
  const arrival=leg.locked?Math.max(extra,.059):extra
  if(phase< -support-arrival||phase>support+release){
    leg.locked=false
    return
  }
  const x=target.x+ox,z=target.z+oz
  const arriving=!leg.locked
  if(arriving){
    if(phase>support+extra||target.y-leg.shadow.y>leg.profile.bottom+.069||
       Math.abs(phase)>support&&leg.stride.clearance>.018)return
    leg.locked=true;leg.release=0
    const last=leg.stride.yaw
    const touching=(corner>.05||actor.balance.arrival||reversal&&leg.clearance<.022)&&
      leg.clearance<.054&&Number.isFinite(last)&&Math.hypot(leg.lastX-x,leg.lastZ-z)<.49
    leg.plantYaw=touching?last:yaw
    leg.plantX=(touching?leg.lastX:x)-rock*Math.sin(leg.plantYaw)
    leg.plantZ=(touching?leg.lastZ:z)+rock*Math.cos(leg.plantYaw)
  }
  const dx=leg.plantX+rock*Math.sin(leg.plantYaw)-x,dz=leg.plantZ-rock*Math.cos(leg.plantYaw)-z
  const d=Math.hypot(dx,dz),turnBy=turn(leg.plantYaw,yaw)
  const reach=Math.hypot(leg.plantX-g.p[0],leg.plantZ-g.p[1])
  if(reach>.89){leg.locked=false;return}
  // Release an inside foot before its shin crosses the other ankle.
  // A plant stays in the world even when the camera origin changes.
  const out=(leg.offset?1:-1)*((leg.plantX-g.p[0])*Math.cos(actor.poseYaw)+(leg.plantZ-g.p[1])*Math.sin(actor.poseYaw))
  const crossing=corner>.23&&out<.028&&Math.abs(turnBy)>.247||lateral>.18&&out<.096&&d>.063
  const twisted=Math.abs(turnBy)>(corner>.23?.691:1.73)
  if(leg.release||!arriving&&phase<support&&(crossing||reach>.467||d>.414||twisted))
    leg.release=clamp(leg.release+dt/(.144-.047*corner))
  const hold=1-smooth(Math.max((phase-support-.39*extra)/release,(leg.release-.088)/.824))
  const lift=.069*Math.sin(leg.release*Math.PI)
  // The final fraction can already be touching down at a low frame
  // rate. Let the next sample plant from the actual arriving ankle.
  if(leg.release>.805)leg.locked=false
  target.y+=lift;leg.shadow.opacity*=1-lift/.107
  target.x+=dx*hold;target.z+=dz*hold
  leg.shadow.x+=dx*hold;leg.shadow.z+=dz*hold
  const twist=.68
  leg.lockTwist=clamp(turnBy,-twist,twist)*hold
}
