import {Vector3 as V,Quaternion as Q,Euler} from 'three'
import {clamp,decay,turn,mix,normal,dot,sub} from '../geo.js'
import {reach} from '../grip.js'
import {footPoint,gripPoint} from './rig.js'
import {position,rotation,forward,orient,smooth,bootHeights,reachShoulders} from './limbs.js'
import {liftRider,groundApproach} from './lifting.js'

function approach(actor,g,q,b){
  const {root}=actor
  const incoming=b.pickup?b.direction:b.yaw+turn(b.yaw,b.direction)*b.stepping
  const line=new Q().setFromEuler(new Euler(0,Math.PI-incoming,0))
  const face=q.clone().multiply(forward).multiply(new Q().setFromAxisAngle(new V(0,1,0),b.side*.39))
  root.quaternion.copy(line).slerp(face,b.pickup?0:smooth((b.approach-.617)/.383))
  root.position.x+=b.walk[0]-g.p[0]
  root.position.z+=b.walk[1]-g.p[1]
  root.position.y+=g.space.ground(b.walk,b.y)-g.y
  root.updateMatrixWorld(true)
}

// The inside boot stays planted while the far boot clears the saddle.
// Step through a low frame or ahead of a tall rack and luggage.
function stepAcross(b,p,side,goal,point,height){
  const f=b.progress
  const swing=side!==b.side
  const from=point([p.seatX+(swing?-.117:.03),height,b.side*(b.clearance+(swing?.083:-.108))])
  if(!swing)return goal.lerp(from,1-smooth((f-.564)/.409))
  const through=p.step||p.has('sissy')||p.kit.trunk||p.kit.panniers||p.form==='stepbike'||p.form==='fold'
  const high=p.step?.584:p.form==='stepbike'?.716:p.seat+.096
  const t=smooth((f-.222)/.652)
  const crest=point([p.seatX+(through?.163:-.294),high+height,0])
  if(t<.5){
    const a=t*2
    from.y=mix(from.y,crest.y,smooth(a*1.39))
    return from.lerp(crest,smooth(a))
  }
  const down=2*t-1
  const end=goal.clone()
  end.y=mix(crest.y,end.y,smooth((down-.182)*1.222))
  return crest.lerp(end,smooth(down))
}

function rideSidecar(actor,g,v,p,q,point){
  const {root,hips,lowerBack,head}=actor
  const x=p.seatX+.061,z=p.sideZ
  const b=g.board?.sidecar&&g.board
  if(b&&!b.progress)return approach(actor,g,q,b)
  const f=b?b.progress:1
  const seat=b?b.seated:1
  const brace=b?b.hold*(1-smooth((f-.362)/.32)):0
  const outside=b&&dot(sub(b.goal,v.p),normal(v.u))
  const deck=b&&root.position.y+g.space.ground(b.goal,v.y)-g.y
  let walk
  if(b&&f<.102){
    approach(actor,g,q,b)
    walk=capture(actor)
  }
  root.quaternion.copy(q).multiply(forward)
  if(b)root.rotateY((1-seat)*.39+brace*.451)
  root.updateMatrixWorld(true)
  const hip=point([x,.679,z])
  if(b){
    // Stand at the rail and transfer weight over it before sitting. The
    // passenger leads with the inside boot and keeps the other planted.
    const height=actor.name==='hiker'?.967:actor.name==='fisherman'?.885:.899
    const y=hip.y
    hip.lerp(point([x+.144,0,outside-.138*brace]),1-seat)
    hip.y=mix(deck+height,y,smooth((f-.501)/.4))-.109*brace+
      .121*Math.sin(Math.PI*smooth((f-.264)/.536))
  }
  root.position.add(hip.sub(position(hips)))
  lowerBack.rotateX(.073*seat+.458*brace)
  head.rotateY(-clamp(turn(v.yaw,g.camYaw),-1,1)*.69*seat)
  root.updateMatrixWorld(true)
  for(const [i,{boot,upper,lower}] of actor.feet.legs.entries()){
    const side=i?1:-1
    const rot=rotation(boot)
    const foot=point([x+.429,.464,z+side*.116])
    if(b){
      const t=smooth((f-(i?.326:.107))/.529)
      const target=foot.y
      foot.lerp(point([x+.173-side*.052,0,outside+side*.116]),1-smooth((t-.183)/.612))
      const heel=bootHeights[actor.name]
      const lip=point([x+.267,.778+heel,z+.314]).y
      foot.y=t<.5?mix(deck+heel,lip,smooth(t*2.71)):mix(lip,target,smooth((t-.583)/.417))
    }
    reach(upper,lower,boot,foot,new V(.23,.34,side*.071).applyQuaternion(q))
    orient(boot,rot)
  }
  for(const {side,upper,wrist,hand,palm} of actor.driver.arms){
    const rot=rotation(hand)
    const goal=point([x+.165,.654,z+side*.266]).sub(palm.clone().applyQuaternion(rot))
    if(b)goal.lerp(position(hand),1-(side===1?b.hold:smooth((f-.351)/.336)))
    reach(upper,wrist,hand,goal,new V(-.215,-.19,side*.14).applyQuaternion(q))
    orient(hand,rot)
  }
  walk?.(1-smooth(f/.102))
}

// Only the two brief handovers need two poses. Blend the solved limbs
// in local space so an unusually tall or low saddle can't snap the hips
// or feet to a new target on the first frame of the next phase.
function capture(actor){
  const {root,hips,lowerBack,chest,head,driver,feet}=actor
  const bones=[root,hips,lowerBack,chest,head,
    ...driver.arms.flatMap(a=>[a.upper.parent,a.upper,a.wrist,a.hand]),
    ...feet.legs.flatMap(a=>[a.upper,a.lower,a.boot])]
  const rotations=bones.map(b=>b.quaternion.clone())
  const pos=root.position.clone()
  return weight=>{
    root.position.lerp(pos,weight)
    for(let i=0;i<bones.length;i++)bones[i].quaternion.slerp(rotations[i],weight)
    root.updateMatrixWorld(true)
  }
}

// Start with the authored seated clip. Use the individual rig's limb
// lengths to fold over the tank, then solve all four contact points in the
// same banked frame as the rotating crank and the steering head.
export function fitRider(driver,actor,g,v,p,q,dt){
  const {root,hips,lowerBack,chest,head}=actor
  const origin=root.position.clone().add(new V(v.p[0]-g.p[0],v.y-g.y+(v.ride||0),v.p[1]-g.p[1]))
  const point=a=>new V(...a).applyQuaternion(q).add(origin)
  if(g.passenger&&p.sidecar)return rideSidecar(actor,g,v,p,q,point)
  const board=g.board?.bike?g.board:null
  const level=board&&(board.pickup||board.exit)?new Q().setFromAxisAngle(new V(0,1,0),-Math.atan2(v.u[1],v.u[0])):q
  if(board&&!board.progress){
    approach(actor,g,level,board)
    const blend=board.hand?.381:.453
    if(board.pickup&&board.approach===1){
      const walk=board.bend<blend?capture(actor):null
      liftRider(actor,g,v,p,board,level,point)
      walk?.(board.hand?(1-board.bend/blend)**2:1-smooth(board.bend/blend))
    }
    if(board.hand&&board.bend<blend)groundApproach(actor,g,v,board,origin,blend)
    return
  }
  const f=board?.progress??1,seated=board?.seated??1
  let lifted
  if(board?.pickup&&f<.212){
    const standing=capture(actor)
    liftRider(actor,g,v,p,board,level,point)
    lifted=capture(actor)
    standing(1)
  }
  const speed=Math.abs(v.v||0),angle=v.wheelAngle||0
  const pedal=v.crank||0,sway=v.pedalling?Math.cos(pedal):0
  const footDown=p.sidecar?0:1-smooth((speed-.18)/1.11)
  const tuck=p.low?.81:p.upright?.155:p.step?.179:p.offroad?.427:p.pedal?.667:.416
  const short=actor.name==='female-mechanic'
  const reachAcross=short?smooth((p.handleW-.33)/.13)*smooth(Math.abs(angle)*2.5)*.064:0
  const leaning=tuck+.081*clamp(speed/22)+(v.sprinting?.074:0)+reachAcross
  const sideLean=(v.bank||0)*.107+sway*(v.sprinting?.034:.009)
  driver.look=decay(driver.look,clamp(turn(v.yaw,g.camYaw),-1.19,1.19)*.77+angle*.56,11,dt)
  driver.brake=decay(driver.brake,v.brake?1:0,12,dt)
  root.quaternion.copy(q).multiply(forward)
  if(board)root.rotateY(board.side*.39*(1-seated))
  root.updateMatrixWorld(true)
  const legs=actor.feet.legs
  const boots=legs.map(({boot})=>rotation(boot))
  const lift=p.pedal&&v.pedalling?(v.sprinting?.037:.004)*Math.sin(pedal)**2:0
  const atSeat=[p.seatX+(short?.044:.014)+driver.brake*.014,p.seat+.093+lift-footDown*.025,sideLean-footDown*.068]
  const hipGoal=point(atSeat)
  if(board){
    const h=actor.name==='hiker'?.967:short?.899:.885
    const over=Math.sin(smooth((f-.201)/.642)*Math.PI)
    const step=board.pickup?1-smooth(f/.53):0
    const from=point([p.seatX-.009+.123*step,h-.049*step,(board.clearance-.049*step)*board.side])
    hipGoal.lerp(from,1-seated)
    hipGoal.y+=over*.105
  }
  root.position.add(hipGoal.sub(position(hips)))
  hips.rotateX((.384+leaning*.416)*smooth((f-.173)/.483))
  lowerBack.rotateX(leaning*.66*smooth(f/.459))
  chest.rotateX(-.162*seated)
  chest.rotateZ(-sideLean*.56)
  // Reach the outside bar by turning the shoulders into the steering head.
  lowerBack.rotateY(-angle*.881)
  root.updateMatrixWorld(true)
  const hands=driver.arms.map(hand=>{
    const {side,upper,wrist}=hand
    const grip=hand.goal.copy(point(gripPoint(p,side,angle)))
    const shoulder=position(upper)
    const length=shoulder.distanceTo(position(wrist))+position(wrist).distanceTo(position(hand.hand))
    const arm=grip.clone().sub(shoulder).applyQuaternion(q.clone().invert())
    const extension=smooth((arm.length()-length+.051)/.173)
    const pitch=clamp(Math.atan2(arm.y,Math.hypot(arm.x,arm.z))+.488,-.86,1.05)
    const yaw=clamp(-Math.atan2(arm.z,arm.x)-side*.173,-.913,.913)
    const curl=-.384-driver.brake*.135
    const orientation=q.clone().multiply(new Q().setFromEuler(
      new Euler(-side*Math.PI*.5,-angle+(yaw+angle)*extension,curl+(pitch-curl)*extension,'YZX'))).multiply(hand.offset)
    const hold=board?.pickup&&side!==board.side?smooth((f-.123)/.42):board?.hold
    if(board)orientation.slerp(rotation(hand.hand),1-hold)
    const goal=grip.clone().sub(hand.palm.clone().applyQuaternion(orientation))
    if(board)goal.lerp(position(hand.hand),1-hold)
    return {hand,orientation,goal,length}
  })
  reachShoulders(hands)
  const headAngle=g.dead?.51:clamp(g.pitch*.51,-.22,.45)-.043
  orient(head,q.clone().multiply(forward).multiply(new Q().setFromEuler(
    new Euler(headAngle,-driver.look,-sideLean*.4,'YXZ'))))
  for(const [i,{upper,lower,boot}] of legs.entries()){
    const side=i?1:-1,foot=footPoint(p,side,pedal)
    const height=bootHeights[actor.name]
    const onPeg=point([foot[0]-(p.pedal?.061:.046),foot[1]+height,foot[2]])
    const down=v.pushing?1:i?0:footDown
    const walk=v.pushing?(v.travel||0)*5.65:0
    const plant=point([p.seatX+.052+.204*side*Math.cos(walk)*(v.pushing?1:0),
      height-.008+.094*Math.max(0,side*Math.sin(walk)),side*(p.pedal?.222:.319)])
    let goal=onPeg.lerp(plant,down)
    if(board)goal=stepAcross(board,p,side,goal,point,height)
    const swing=board&&side!==board.side?Math.sin(smooth((f-.224)/.651)*Math.PI):0
    const outward=p.pedal?.032:p.step?.082:.123
    reach(upper,lower,boot,goal,new V(.427-.311*swing,.045+.137*swing,side*(outward+.367*swing)).applyQuaternion(q))
    orient(boot,boots[i])
  }
  for(const {hand,goal,orientation} of hands){
    const pole=new V(-.16,-.28,hand.side*(p.offroad?.313:.139)).applyQuaternion(q)
    reach(hand.upper,hand.wrist,hand.hand,goal,pole)
    orient(hand.hand,orientation)
  }
  lifted?.(1-smooth(f/.212))
}
