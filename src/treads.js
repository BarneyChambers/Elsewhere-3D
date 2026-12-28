import {Vector3,Quaternion} from 'three'
import {local,onStair,stairHeight} from './stairs.js'
import {clamp,dot,facing,heading,mix,turn} from './geo.js'
import {arc as sweep,beneath,flightList,spiralPoint,spiralTangent,turnPoint,turnTravel,turnTangent} from './stair-frame.js'

const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const up=new Vector3(0,1,0)
export function soleProfile(leg,mesh){
  const {skeleton:sk,geometry:{attributes:{position:p}}}=mesh
  const inv=bone=>sk.boneInverses[sk.bones.indexOf(bone)]
  const axis=inv(leg.boot).clone().invert()
  const ankle=new Vector3().setFromMatrixPosition(axis)
  const toe=leg.boot.children.find(c=>c.name.includes('Toe'))
  const localToe=toe?new Quaternion().setFromRotationMatrix(inv(leg.boot).clone().multiply(inv(toe).clone().invert())):null
  let heel=0,front=0,bottom=0
  for(let i=0;i<p.count;i++){
    if(p.getY(i)>.116||p.getX(i)*ankle.x<0)continue
    heel=Math.max(heel,ankle.z-p.getZ(i));front=Math.max(front,p.getZ(i)-ankle.z)
    bottom=Math.max(bottom,ankle.y-p.getY(i))
  }
  return {heel,front,bottom,ankleZ:ankle.z,bind:new Quaternion().setFromRotationMatrix(axis),toe,localToe}
}

// A wardrobe refit can put a longer toe cap on the same ankle. Measure
// both shoes together once per fitted geometry, in the same bind frame
// as the original contact hull. Discard the measurements with the mesh.
const lasts=new WeakMap()
function shoeEdges(skin){
  const geometry=skin.geometry
  let shoes=lasts.get(geometry)
  if(shoes)return shoes
  const p=geometry.attributes.position
  shoes=[{front:-Infinity,back:Infinity},{front:-Infinity,back:Infinity}]
  for(let i=0;i<p.count;i++)if(p.getY(i)<.116){
    const shoe=shoes[p.getX(i)>0?0:1],z=p.getZ(i)
    shoe.front=Math.max(shoe.front,z)
    shoe.back=Math.min(shoe.back,z)
  }
  lasts.set(geometry,shoes)
  return shoes
}
const segments=new WeakMap()
function fittedGait(g,s,x,z,prior,apron){
  if(s.winders){
    if(x<s.run&&z<s.half-s.turn)return
    const [a,d]=turnTravel(s,x,z)
    if(Math.abs(d)>s.turn/2)return
    const steps=s.steps*2+s.winders,run=s.run/s.steps*steps
    if(a<-.499-apron||a>run+.592+apron||Math.abs(g.y-s.y-clamp(a/run)*s.rise)>.39)return
    return gait(g,{indoor:true,source:s,y:s.y,run,steps,rise:s.rise,u:turnTangent(s,a)},a,d,prior,apron)
  }
  if(s.kind==='wind'){
    const angle=Math.atan2(z,x-s.half),radius=Math.hypot(x-s.half,z)
    if(Math.abs(angle)>sweep+.315||radius>s.half||radius<s.core)return
    const t=(sweep-angle)/(2*sweep)
    const level=clamp(Math.round((g.y-s.y)/s.rise-t),0,s.levels-2)
    const path={indoor:true,source:s,y:s.y+level*s.rise,run:s.run,steps:s.steps,rise:s.rise,
      u:spiralTangent(s,angle)}
    return gait(g,path,s.run*t,radius,prior)
  }
  if(!segments.has(s))segments.set(s,flightList(s).map(f=>({...f,indoor:true,y:s.y+f.base})))
  for(const f of segments.get(s)){
    const [a,b]=local(f,g.p)
    if(a<-.499-apron||a>f.run+.592+apron||Math.abs(b)>f.half||Math.abs(g.y-f.y-clamp(a/f.run)*f.rise)>.38)continue
    const step=gait(g,f,a,b,prior,apron)
    if(step)return step
  }
}
// Phase lock the prefab walk to alternate step centres. Give the lead boot
// a head start on the vertical rise and delay its drop when descending.
export function stairGait(g,prior,apron=0){
  if(g.air||g.seat||g.evading||g.driving||g.swimming||g.support||g.vault)return
  const well=g.room?.stairs
  if(well&&!beneath(well,g.p,g.y)){
    const [x,z]=local(well,g.p)
    if(well.kind&&well.kind!=='dogleg'&&well.kind!=='well'){
      const step=fittedGait(g,well,x,z,prior,apron)
      if(step)return step
    }else if(x>=-.499-apron&&x<=well.run+.592+apron&&Math.abs(z)<=well.half)return gait(g,well,x,z,prior,apron)
  }
  // A straight, single flight can border a room on either side. Use
  // height as well as the footprint so the floor above stays untouched.
  const surfaces=g.space.get(g.p)?.surfaces
  if(!surfaces)return
  for(const {flight:s} of surfaces){
    if(!s||g.y<s.y-.33||g.y>s.y+s.rise+.33)continue
    const [x,z]=local(s,g.p)
    if(x<-.499-apron||x>s.run+.592+apron||Math.abs(z)>s.half)continue
    if(Math.abs(g.y-s.y-clamp(x/s.run)*s.rise)<.36)return gait(g,s,x,z,prior,apron)
  }
}
// A stationary quarter turn opens onto the adjoining tread. Hold that
// split stance for a side view. To finish a reversal, close it from the
// other side. Reversing the camera retraces the same four placements.
function turnStep(g,prior,dir,angle,elapsed){
  const p=prior?.pivot
  const still=g.speed<.11||prior&&g.speed<prior.speed-.011
  if(!p&&!still)return
  const from=p?.from??prior?.dir??dir
  const at=angle+(from<0?Math.PI:0),yaw=turn(at,g.yaw)
  if(!p&&Math.abs(yaw)<.806)return
  const sign=p?.sign??Math.sign(yaw)
  const beat=p?.beat??(prior?0:2)
  const across=still&&sign*yaw>=.78&&sign*yaw<=2.364
  const end=across?2:dir===from?0:4
  const pace=prior?.moving>.02&&still?0:elapsed/(still?.14:.057)
  const next=beat+clamp(end-beat,-pace,pace)
  if(next===end&&end!==2)return
  if(next===p?.beat)return p
  return {from,sign,beat:next,mid:at+sign*next*Math.PI*.25}
}
function gait(g,s,x,z,prior,apron=0){
  const cos=dot(s.u,facing(g.yaw)),angle=heading(s.u)
  const tracked=(prior?.s===s||s.source&&prior?.s?.source===s.source)&&prior.amount>.37&&
    Math.abs(x-prior.x)<.68&&Math.abs(z-prior.z)<.43
  const elapsed=tracked?clamp(g.time-prior.time||0,0,.1):0
  const facingDir=cos>=0?1:-1
  const pivot=s.source?null:turnStep(g,tracked?prior:null,facingDir,angle,elapsed)
  const dir=pivot?.from??facingDir
  const aligned=pivot||!s.source&&g.speed<.11?1:smooth((Math.abs(cos)-.29)/.547)
  // The longer procedural stride can put a toe over the first riser
  // before a baked walk has reached it. Start changing cadence on the
  // approach and finish while the trailing heel is still on the flat.
  const span=x<0?.499+.06*apron:.592+.39*apron
  const approach=clamp((x<0?x+.499+apron:s.run+.592+.71*apron-x)/span)
  const amount=aligned*smooth(approach)
  if(!amount)return
  const width=s.run/s.steps
  // A running step clears more risers. Keep that set of landing centres
  // through the flight so a momentary speed change cannot swap the feet.
  const same=tracked&&(prior.dir===dir||prior.pivot&&!pivot)
  const run=same?x-prior.x:0,cross=same?z-prior.z:0
  const across=Math.abs(cross)>Math.max(.0001,Math.abs(run)*3.2)
  const push=same&&!pivot&&(!prior.moving||prior.pivot)&&g.speed>.08&&(across||Math.abs(run)>.0001)
  // Estimate push-off speed one frame into a launch. Keep that choice
  // of stride until the last planted boot has settled.
  const speed=push&&elapsed>0?g.speed+.062*(g.speed-prior.speed)/elapsed:g.speed
  const stride=same&&!push?prior.stride:speed>3.63?3:speed>1.76?2:1
  const drift=Math.abs(run)>.0001?clamp(cross/run,-.8,.8):0
  const base=push?prior.rest:same?prior.base:0
  const position=(x/width-.5-base)/stride
  const travel=s.indoor==null?dir*Math.sign(z||1):dir
  const braking=pivot||g.speed<.08||same&&g.speed<.29&&g.speed<prior.speed
  const moving=!same?(g.speed>.08?1:0):push?1:clamp(prior.moving+elapsed*(braking?-4.07:7.1))
  const rest=same&&moving<1&&prior.moving<1?prior.rest:Math.floor((x+(braking&&elapsed?run*.042/elapsed:0))/width)
  let first=same&&moving?prior.first:null,t=position
  // The walk layer already starts blending during the last placement.
  // Sample it in the outgoing direction, including the phase at launch.
  if(pivot?.beat&&g.speed>.11)t=dir*facingDir*clamp(x/width-.5-rest,-.49,.49)
  if(push&&!across){
    const dir=Math.sign(run),from=(prior.x/width-.5-base)/stride
    const late=Math.max(0,dir*from-.49)
    first={dir,from:from-dir*late,late}
  }
  if(first){
    // Backing out before the first step lands retraces the first arc.
    // Start the opposite step once both boots reach the original tread.
    if(first.dir*(position-first.from)<-.0001&&first.dir*run<0)
      first={dir:-first.dir,from:first.from,late:0}
    // If motion resumes during a turn the body may already be past
    // the tread edge. Spend that extra travel over the next full step.
    const wait=position*first.dir-first.late
    t-=first.dir*first.late*smooth((2.49-wait)/2)
    if(wait>2.49||wait< -1)first=null
  }
  let shuffle=same&&moving?prior.shuffle:null
  if(across&&moving&&!shuffle)shuffle={origin:prior.z,sign:Math.sign(cross),step:rest}
  const sideways=shuffle?clamp(push?1:prior.sideways+elapsed*(across||braking?7:-8)):0
  if(!sideways)shuffle=null
  const incoming=prior?.s===s&&prior.dir===dir&&prior.approach<1?prior.incoming:null
  return {s,x,z,amount,width,t,stride,dir,travel,same,drift,rest,base,first,time:g.time,speed:g.speed,moving,span,approach,incoming,
    shuffle,sideways,pivot,angle:angle+(dir===1?0:Math.PI)}
}
// The survivor and the crowd use the same landing positions. Keep the
// shoe placement independent of the skeleton and footstep emitter.
export function treadGoal(g,leg,gait,target,origin,hipY,shoe,w=gait.amount,t=gait.t){
  const {s,x,z,width,stride,dir,travel,angle,same,drift}=gait
  const {heel,front,bottom,ankleZ,bind}=leg.profile
  const side=leg.offset===0?-1:1
  const rise=s.indoor!=null||z>0
  const stance=stride===1?.5:stride===2?.347:.233
  const land=Math.floor((t-leg.offset*2+stance)*.5)*2+leg.offset*2
  let swing=clamp((t-land-stance)/(2-2*stance))
  let start=gait.base+land*stride,end=start+2*stride
  // Restart from the two boots on the same tread. Let one reach the
  // next one, then release the other into the normal two-step swing.
  const {first}=gait
  if(first&&Math.abs(t)<2-stance&&(!leg.offset||Math.abs(t)<1+stance)){
    const d=first.dir,from=first.from*d
    const uphill=(d>0)===rise
    const lead=uphill?.5+(.5-stance)*.29:1-stance
    const catchUp=.341-(uphill?(leg.offset?.061:.109):0)*smooth(first.late/.315)
    const at=Math.max(leg.offset?lead:stance,stride===1?from+catchUp:0)
    const a=leg.offset?from:at,b=leg.offset?at:2-stance
    const progress=clamp((t*d-a)/(b-a))
    const next=gait.base+d*stride*(leg.offset?1:2)
    start=Math.min(gait.base,next);end=Math.max(gait.base,next)
    swing=d>0?progress:1-progress
  }
  const along=i=>(i+.5)*width
  const height=i=>s.indoor!=null?s.y+s.rise*clamp((i+1)/s.steps):stairHeight(s,onStair(s,Math.min(s.run,along(i)),z),g.y,true)
  const h1=height(start),h2=height(end)
  // Settle the trailing boot first. A running stride can cover several
  // steps, so keep the other on its tread until the weight transfers.
  const {rest,moving}=gait
  const load=Math.abs(Math.round((rest-gait.base)/stride)%2)===leg.offset*2
  const transfer=clamp((moving-(load?0:.461))/.539)
  // Centre the longer edge at the uphill riser and overhang the downhill
  // edge by a few centimetres on the two larger boots.
  // Ignore long flexible fins past the toe cap. The weight still rests
  // on the boot, even when the fitted mesh extends beyond the tread.
  const edgeUp=Math.max(front+.016,shoe?Math.min(shoe.front-ankleZ,front+.056)+.034:0)
  const edgeDown=Math.max(heel,shoe?Math.min(ankleZ-shoe.back,heel+.042):0)+.048
  const edge=travel>0?edgeUp:edgeDown
  const offset=(rise?1:-1)*(width*.5-edge)
  const advance=smooth((swing-.1)/.8)
  const to=mix(along(start),along(end),advance)
  let dx=mix(along(rest),to,smooth((transfer-.11)/.78))-x+offset
  let arc=Math.sin(Math.PI*swing)
  // Project the sidestep to the centre of this support, then hold its
  // cross-flight coordinate until toe-off. Use the walking line so the
  // same lock works on a bend, a spiral and both legs of a return stair.
  let lane=z+clamp((to-x)*drift,-.092,.092)*moving
  const nearest=((swing<.5?start:end)-gait.base)/stride
  if(!same)leg.laneAt=undefined
  if(arc<.05&&leg.laneAt!==nearest){
    leg.laneAt=nearest
    leg.lane=lane
  }
  if(leg.laneAt!==undefined){
    const lock=1-smooth((Math.abs(t-leg.laneAt)-stance)/.39)
    lane+=lock*clamp(leg.lane-lane,-.092,.092)
  }
  // Multiple risers already give a running knee a large vertical arc.
  // Keep the swinging ankle below the hip as it passes underneath it.
  const delay=stride===1?.497:stride===2?.34:.186
  const plant=rise?smooth((swing+.024)/(1.024-delay)):smooth((swing-delay)/(1.024-delay))
  const catchStep=first?.late&&leg.offset&&Math.abs(t)<1
  const lift=Math.pow(arc,.82)*(stride===3?.192:catchStep?.091:.149)
  const base=height(rest),raised=mix(h1,h2,plant)+lift
  const riseFirst=raised>base?smooth(transfer/.54):smooth((transfer-.46)/.54)
  const reach=smooth(Math.abs(to-along(rest))/.16)
  let ground=mix(base,raised,mix(smooth(transfer),riseFirst,reach))+.128*Math.sin(Math.PI*transfer)*reach
  if(arc>.001||transfer>0&&transfer<1){
    // Short legs can fold back past the knee plane at the highest part
    // of a swing. Trim excess lift, preserving clearance over the nosing.
    const sign=rise?1:-1,position=sign*((x+dx-offset)/width-.5)
    const step=Math.floor(position+.245)
    const high=hipY-bottom-(stride===1?.139:.212)
    if(ground>high){
      const ahead=mix(height(step*sign),height((step+1)*sign),smooth((position-step+.245)/.28))
      ground=Math.min(ground,Math.max(high,ahead+.031))
    }
    if(stride>1)ground=Math.max(ground,height(sign*Math.ceil(position-.043))+.034*arc)
  }
  if(gait.shuffle){
    // When facing up or down the flight, the longitudinal phase can
    // stand still for an entire sidestep. Open, then close the stance
    // by distance along this tread. Reversing retraces the same arc.
    leg.laneAt=undefined
    const {origin,sign,step}=gait.shuffle
    const cycle=sign*(z-origin)/.49,lap=Math.floor(cycle),beat=(cycle-lap)*2
    const lead=sign===dir*side,f=clamp(beat-(lead?0:1))
    const at=origin+sign*.49*(lap+smooth((f-.11)/.78))
    const closing=clamp((moving-((beat<1)===lead?.461:0))/.539)
    const clearing=Math.sin(Math.PI*closing)*smooth(Math.abs(at-z)/.073)
    const pick=Math.max(Math.sin(Math.PI*f)**2*closing,clearing)
    const blend=gait.sideways
    dx=mix(dx,along(step)-x+offset,blend)
    lane=mix(lane,mix(z,at,smooth((closing-.14)/.72)),blend)
    ground=mix(ground,height(step)+.087*pick,blend)
    arc=mix(arc,pick,blend)
  }
  let across=lane+dir*side*.121,turnBy=0
  if(gait.pivot&&gait.pivot.beat>0){
    // One boot opens on the higher tread, the other turns below it.
    // Lift before moving over a riser and descend only after clearing it.
    const {beat,sign}=gait.pivot
    const high=side*sign*travel<0
    const first=clamp(beat-(high?0:1)),last=clamp(beat-(high?3:2))
    const swing=first<1?first:last
    const bearing=smooth((first-.13)/.74)+smooth((last-.13)/.74)
    turnBy=sign*bearing*Math.PI*.5
    across=z+dir*side*.121*Math.cos(turnBy)
    const level=high?first-last:0,up=rise?1:-1
    const start=up*dir>0?edgeUp:edgeDown,end=up*dir>0?edgeDown:edgeUp
    const inset=mix(mix(start,.164,Math.min(1,bearing)),end,Math.max(0,bearing-1))
    dx=along(rest+up*smooth((level-.176)/.72))-x+up*(width*.5-inset)
    arc=Math.sin(swing*Math.PI)**2
    const heightAt=mix(base,height(rest+up),smooth(level/.366))
    const limit=hipY-bottom-.168
    ground=heightAt+Math.min(arc*(high?.1:.084),Math.max(limit-heightAt,arc*.046))
  }
  // Keep an opening step inside the stringer and on its own side of
  // the well, including the inside boot on a spiral.
  const half=s.source?(s.source.winders?s.source.turn*.5:s.source.half):s.half
  const edgeIn=s.source?.kind==='wind'?s.source.core+.09:s.indoor==null?(s.gap||0)+.09:-half+.09
  const sideSign=s.indoor==null&&z<0?-1:1
  const footZ=sideSign*clamp(sideSign*across,edgeIn,half-.09)
  // On a winder, rotate both the foot and its centre about the column.
  const winding=s.source?.winders,angleStep=s.source?sweep*(1-2*(x+dx)/s.run):0
  const contact=winding?turnPoint(s.source,x+dx,footZ):s.source?spiralPoint(s.source,angleStep,footZ):onStair(s,x+dx,footZ)
  const px=origin.x+contact[0]-g.p[0],pz=origin.z+contact[1]-g.p[1]
  target.x+=w*(px-target.x)
  target.y+=w*(ground+bottom+.009-target.y)
  target.z+=w*(pz-target.z)
  const forward=winding?turnTangent(s.source,x+dx):s.source?spiralTangent(s.source,angleStep):s.u
  const yaw=s.source?heading(forward)+(dir===1?0:Math.PI):angle+turnBy
  const tread=leg.tread=leg.stride
  tread.rotation.setFromAxisAngle(up,Math.PI-yaw).multiply(bind)
  if(gait.pivot){
    const {mid}=gait.pivot
    tread.forward.set(Math.sin(mid),0,-Math.cos(mid))
  }else tread.forward.set(dir*forward[0],0,dir*forward[1])
  tread.weight=w
  tread.edge=edge
  tread.x=px;tread.z=pz;tread.ground=ground;tread.contact=contact
  tread.touch=arc<.05;tread.opacity=1-arc*(gait.pivot?1:moving)
  tread.floor=moving>.99&&!gait.pivot&&!gait.shuffle?swing<.5?h1:h2:ground
  return tread
}
const approaching=new Quaternion(),direction=new Vector3()
export function matchTread(g,actor,leg,gait,target){
  const shoe=actor.clothes&&shoeEdges(actor.clothes)[leg.offset?1:0]
  const flat=leg.tread?.weight||0
  let blend=gait.amount,t=gait.t
  if(flat){
    // Project which foot will be loaded on the landing. Send the other
    // to its next tread first. Hold that choice through a stop or a
    // reversal, and let the trailing foot follow once weight transfers.
    approaching.copy(leg.tread.rotation)
    direction.copy(leg.tread.forward)
    const {approach:u,span,dir,x,width,stride}=gait
    const d=x<0?span:-span
    const contact=t+(.65-u)*d/(width*stride)
    if(gait.incoming==null){
      const phase=actor.phase+Math.PI*2*dir*d*(.254-u)/actor.stride
      gait.incoming=stride===1?Number(Math.cos(phase)>0):Math.abs(Math.round(contact)%2)
    }
    const receive=gait.incoming===leg.offset*2
    const mark=2*Math.round((contact-gait.incoming)*.5)+gait.incoming
    if(stride===1)t+=flat*clamp(mark-t,-1.12,1.12)*(1-smooth((u-.49)/.48))
    const amount=receive?smooth((u-.063+.063*actor.jog)/(.378+.178*actor.jog)):
      smooth((u-.446+.084*actor.jog)/(.36+.278*actor.jog))
    blend+=flat*(amount-blend)
  }
  const x=target.x,z=target.z
  const tread=treadGoal(g,leg,gait,target,actor.root.position,leg.upper.matrixWorld.elements[13],shoe,blend,t)
  const {weight:w}=tread,{shadow}=leg
  if(flat){
    const total=w+(1-w)*flat
    tread.rotation.slerp(approaching,1-w/total)
    tread.forward.lerp(direction,1-w/total)
    tread.weight=total
    const distance=Math.hypot(x-tread.x,z-tread.z)
    target.y+=4*w*(1-w)*flat*Math.min(distance*.343,.048)
    if(w<1){
      const height=target.y-shadow.y-leg.profile.bottom
      tread.touch=height<.019
      tread.floor=shadow.y
      shadow.x=target.x;shadow.z=target.z
      shadow.opacity=1-clamp(height/.138)
    }
  }
  const {toe,localToe}=leg.profile
  if(toe)toe.quaternion.slerp(localToe,w)
  if(w>.32&&(!flat||w===1)){
    shadow.x=tread.x;shadow.y=tread.ground;shadow.z=tread.z;shadow.opacity=tread.opacity
  }
}

// On a fast descent the leg can reach full extension just before the
// sole touches down. Wait for the solved ankle, including any hip sink.
export function strikeTread(g,actor,leg){
  const {s,stride,width,amount}=actor.treads
  const {touch}=leg.tread
  if(amount>.032&&touch&&!leg.onTread&&actor.move>.43&&g.speed>.115&&
      g.time-actor.feet.lastStep>Math.min(.151,stride*width*.54/g.speed)){
    const p=leg.boot.matrixWorld.elements
    if(p[13]-leg.profile.bottom-leg.tread.floor>.022)return
    actor.feet.lastStep=g.time
    g.footfall([g.p[0]+p[12]-actor.root.position.x,g.p[1]+p[14]-actor.root.position.z],
      leg.offset===0?-1:1,s.indoor!==false?'floor':'step')
  }
  // Entering the blend with a loaded boot is not another heel strike.
  leg.onTread=touch
}
