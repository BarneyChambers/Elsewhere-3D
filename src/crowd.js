import {FittingRoom} from './wardrobe/live.js'
import {costumeFor} from './wardrobe/costume-loot.js'
import * as THREE from 'three'
import {uploadInstances} from './instance-upload.js'
import {loadRig} from './survivor.js'
import {readBank} from './pose-bank.js'
import {wallContact} from './windows.js'
import {reach} from './grip.js'
import {RagdollAtlas} from './ragdoll-pose.js'
import {MAX_INFECTED} from './horde.js'
import {crowdRange,crowdPresence,lensCoverage} from './population.js'
import {bodyGeometry} from './infected-body.js'
import {bakeInjuries,injuryClip,injuryRow,injuredRows,sampleCount} from './injured-motion.js'
import {WoundView,fragmentLimit} from './wound-view.js'
import {garments,wornGear} from './infected-gear.js'
import {InfectedPacks} from './infected-wear.js'
import {costumeRow,costumeTexture,fitCostumes} from './infected-costumes.js'
import {TAU,clamp,dist2,facing} from './geo.js'
import {alertTurn,shuffle,reachPair,lastCue,contact,motionTrack,chooseCue,transitionPose} from './infected-motion.js'

const capacity=MAX_INFECTED+fragmentLimit

export const FRAMES=36
export const stanceKeys=[3,21]
const clips=['Zombie_Idle_Loop','Zombie_Walk_Fwd_Loop','Jog_Fwd_Loop','Sprint_Loop','Zombie_Scratch','Hit_Chest','Death01']
export const library=['man-in-t-shirt','woman-in-sweater','construction-worker','mechanic']
// The 36-key loops retain their original offsets. Short reactions use
// nineteen poses each. Two logical poses per row leave room for all 250
// live bodies plus the detached pieces on a minimum-height WebGL 2 atlas.
const shove=clips.length+6,climb=shove+1,climbFrames=18,pressFrames=7,cueFrames=18
const climbStart=shove*(FRAMES+1)+pressFrames+1
const cueStart=climbStart+climbFrames+1
export const slotStart=slot=>slot>=alertTurn?cueStart+(slot-alertTurn)*(cueFrames+1):
  slot===climb?climbStart:slot*(FRAMES+1)
const duration=slot=>slot>=alertTurn?cueFrames:slot===climb?climbFrames:slot===shove?pressFrames:FRAMES
export const rows=slotStart(lastCue)+cueFrames+1
const V=THREE.Vector3,Q=THREE.Quaternion
function turnBone(bone,rotation){
  const parent=bone.parent.getWorldQuaternion(new Q())
  const local=parent.clone().invert().multiply(rotation).multiply(parent)
  bone.quaternion.premultiply(local).normalize()
  bone.updateMatrixWorld(true)
}
function reachOut(upper,end,want,weight){
  const current=end.getWorldPosition(new V()).sub(upper.getWorldPosition(new V())).normalize()
  const target=current.clone().lerp(want.normalize(),weight).normalize()
  turnBone(upper,new Q().setFromUnitVectors(current,target))
}
// Retain the low corners of each boot for heel, flat and toe contact.
function supports(mesh,side){
  const p=mesh.geometry.attributes.position,points=new Set()
  for(const roll of [-3,-1,-.3,0,.3,1,3])for(const edge of [-.42,.42]){
    let low=Infinity,best
    for(let i=0;i<p.count;i++){
      if(p.getY(i)>.104||side*p.getX(i)<0)continue
      const h=p.getY(i)+roll*p.getZ(i)+edge*p.getX(i)
      if(h<low){low=h;best=i}
    }
    points.add(best)
  }
  return points
}
// Source walk loads five keys later than jog and sprint. Shift the
// entire pose. The unbalanced gait favours one side, less at speed.
const load=f=>Math.cos(TAU*(f-3/FRAMES))
const delay=(clip,model,style)=>style===1?(model%2?-1:1)*(clip===1?1.8:clip===2?1.34:.93):0
function gaitPhase(f,clip,model,style){
  return (f+1+((clip===1?5:0)-delay(clip,model,style)*load(f))/FRAMES)%1
}
// Compute each stance once, while baking the shared atlas. Preserve the
// captured foot angle through the knee solve so a planted toe stays down.
function stance({mesh,hips,legs},style,model,clip,f){
  const weight=load(f)
  const heavy=style===0,uneven=style===1,lead=model%2?-1:1
  const width=heavy?.17:uneven?.125:.083
  const sway=heavy?.039:uneven?.049:.009
  const drop=heavy?.05+.03*weight*weight:uneven?.034+.021*lead*weight:.017
  // Match the distance clock in horde.js. Widen the support interval
  // on the heavy beat and let the forward stride release early.
  const step=TAU/FRAMES/(clip===1?4.71:clip===2?2.42:1.93)
  const span=(clip===1?8.5:clip===2?3.3:2.55)+(heavy?.86:uneven?0:-.46)
  const v=new V()
  hips.updateWorldMatrix(true,true)
  for(const leg of legs){
    leg.foot.getWorldPosition(leg.goal)
    leg.foot.getWorldQuaternion(leg.rotation)
    const side=leg.side
    const center=stanceKeys[side>0?0:1]+side*delay(clip,model,style)
    const t=f*FRAMES-center,dt=t-FRAMES*Math.round(t/FRAMES)
    const support=smooth((span+1.8-Math.abs(dt))/3)
    const swing=smooth((Math.abs(dt)-span)/(FRAMES/2-span))
    const goal=leg.goal
    goal.x=side*(width+.019*swing)
    goal.z+=support*((clip===1?-.08:-.04)-dt*step-goal.z)
    if(support){
      let low=Infinity
      for(const i of leg.sole){
        v.fromBufferAttribute(mesh.geometry.attributes.position,i)
        low=Math.min(low,mesh.applyBoneTransform(i,v).applyMatrix4(mesh.matrixWorld).y)
      }
      goal.y+=(.007-low)*support
    }
    if(clip===1)goal.y+=swing*(uneven&&side===lead?.047:.088)
    if(!heavy&&!uneven)goal.z-=.067*swing
  }
  hips.position.x=weight*sway
  hips.position.y-=drop+(clip===3?.053*weight*weight:0)
  if(uneven)hips.position.z+=.034*lead*weight
  hips.updateMatrixWorld(true)
  for(const {thigh,knee,foot,side,goal,rotation} of legs){
    reach(thigh,knee,foot,goal,new V(side*.073,0,.41))
    foot.quaternion.copy(knee.getWorldQuaternion(new Q()).invert().multiply(rotation))
  }
}
// Redirect the bind-space face axis through both cervical pivots. A turn
// about the skull alone pinches the jaw into collars on a stooped rig.
function followGaze({head,neck,inverse},aim){
  const frame=head.matrixWorld.clone().multiply(inverse)
  const forward=new V(0,0,1).transformDirection(frame)
  const turn=new Q().setFromUnitVectors(forward,aim.normalize())
  const neckTurn=new Q().slerp(turn,.59)
  turnBone(neck,neckTurn)
  turnBone(head,turn.multiply(neckTurn.invert()))
}
function restingGaze(body,model,slot,f){
  // A recognisable silhouette even under a low brim. The gaze wanders
  // between breaths, then leads the shoulders when a sound is noticed.
  const {hips,head}=body
  const side=model%2?-1:1
  const beat=TAU*f
  let x=side*.077,y=-.213,tilt=side*.069
  if(slot===0){
    // Lag one wrist behind the glance. Four different reach envelopes
    // keep idle groups from settling into one repeated profile.
    const scan=Math.sin(beat+model*1.427)
    const lag=Math.sin(beat+model*1.427-.62)
    const weight=smooth((lag+.67)/1.61)
    body.back.rotateY(side*(.057+.114*weight))
    hips.updateWorldMatrix(true,true)
    const {upper,elbow,hand}=body.arms[model%2?0:1]
    const height=[.984,1.171,1.238,.931][model]
    const depth=[.37,.472,.282,.518][model]
    if(weight>0){
      const goal=hand.getWorldPosition(new V()).lerp(new V(-side*(.343+.039*lag),height,depth),weight*.74)
      reach(upper,elbow,hand,goal,new V(-side*.413,-.351,-.189),weight*.79)
    }
    x+=.214*scan*(.86+.22*Math.cos(beat*2))
    y+=.061*Math.sin(beat+.45)+.057*Math.cos(beat*2+model)
    tilt+=.096*Math.sin(beat-.42+model)
  }else if(slot===shove){
    x+=side*.094*Math.sin(beat)
    y+=.104*Math.cos(beat)
  }else if(slot>=alertTurn){
    const blocked=slot>=shuffle
    const look=smooth(f/.279)*smooth((1-f)/.62)
    x+=(slot%2?1:-1)*(blocked?.32:1.01)*look
    y+=(blocked?-.206:.194)*look
  }
  hips.updateWorldMatrix(true,true)
  followGaze(body,new V(x,y,1))
  head.rotateZ(tilt)
}
function chasePose(rig,style,model,clip,f){
  stance(rig,style,model,clip,f)
  const {head,back,arms}=rig
  const beat=TAU*f,lean=Math.sin(beat*2+.4)
  const side=model%2===1?-1:1
  const fast=clip===3
  if(clip>=2){
    back.rotateX([.21,.36,.145][style]+.063*lean)
    back.rotateZ(side*(style===1?.105:style===2?-.058:.022)*Math.cos(beat))
  }
  back.updateWorldMatrix(true,true)
  // Preserve the animation's neck roll. Redirect the face in character
  // space so the eyes track the run direction even on a hunched torso.
  const tilt=clip===1?-.152:style===1?-.131:style===0?-.06:.025
  followGaze(rig,new V(.083*Math.sin(beat+model),tilt+.083*lean,1))
  head.rotateZ(side*([.117,-.175,.021][style]+.053*Math.sin(beat)))
  for(let i=0;i<arms.length;i++){
    const {upper,hand}=arms[i],sign=i?-1:1
    const wave=sign*Math.sin(beat+.3)
    const lead=sign===(model%2?1:-1)
    if(style===0&&lead)reachOut(upper,hand,new V(sign*.29,-.42+.18*wave,1),fast?.68:.48)
    if(style===1)reachOut(upper,hand,new V(sign*.45,-.85+.27*wave,lead?.24:-.33),.45)
    if(style===2)reachOut(upper,hand,new V(sign*.26,-.18+.32*wave,1),lead?.92:.68)
  }
}
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
// The stock scratch drops the hand below the waist before gameplay contact.
// Pose the warning, reach and follow-through on the same 36-frame palette as
// locomotion. No per-frame IK or extra texture rows for the 250 agents.
function swipePose(rig,model,f,lead,low=false){
  const {lower,back,arms}=rig
  const wind=smooth((f-.04)/.259)*(1-smooth((f-.317)/.223))
  const drive=smooth((f-.317)/.223)*(1-smooth((f-.564)/.238))
  const active=smooth((f-.04)/.251)*(1-smooth((f-.638)/.326))
  const side=lead??(model%2?-1:1)
  lower.rotateX((low?.436:.351)*drive-.132*wind)
  back.rotateX(.147*drive)
  back.rotateY(side*((low?.445:.539)*drive-.293*wind))
  if(low)back.rotateZ(-side*.212*active)
  lower.updateWorldMatrix(true,true)
  followGaze(rig,new V(side*(.077-.16*wind)*(1-active),-.213+.126*active,1))
  for(const [i,{upper,elbow,hand}] of arms.entries()){
    const s=i?-1:1,leading=s!==side
    const pose=leading?new V(s*(.537-.494*drive),(low?1.298:1.529)-.39*drive,.113+.81*drive):
      new V(s*(.321+.124*drive),.921-.245*drive,.343-.388*drive)
    const goal=hand.getWorldPosition(new V()).lerp(pose,active)
    reach(upper,elbow,hand,goal,new V(s*.154,-.281,-.273),active)
  }
}
// A glance leads with the eyes and shoulders. A blocked step transfers
// weight first, lifts just the free foot and folds back onto both heels.
// Keep the planted ankle fixed and restore all edited joints between keys.
function searchPose(body,clip,f){
  const {lower,back,head,hips,legs,arms}=body
  const blocked=clip>=shuffle,side=clip%2?1:-1
  const load=smooth(f/.29)*smooth((1-f)/.48)
  const follow=smooth((f-.144)/.32)*smooth((1-f)/.34)
  const look=smooth(f/.196)*smooth((1-f)/.65)
  hips.updateWorldMatrix(true,true)
  for(const leg of legs){
    leg.foot.getWorldPosition(leg.goal)
    leg.foot.getWorldQuaternion(leg.rotation)
    if(blocked&&leg.side===side){
      const tap=Math.sin(Math.PI*clamp((f-.121)/.714))**2
      leg.goal.x+=side*.104*tap
      leg.goal.y+=.119*tap
      leg.goal.z-=.165*tap
    }
  }
  hips.position.x-=side*load*(blocked?.062:.026)
  hips.position.y-=load*(blocked?.064:.028)
  hips.position.z+=(blocked?-.049:.025)*follow
  lower.rotateY(side*follow*(blocked?.16:.271))
  lower.rotateX((blocked?-.102:.118)*load+.119*follow)
  back.rotateZ(side*load*(blocked?.126:-.074))
  back.rotateY(side*load*(blocked?-.22:.165))
  head.rotateY(side*(blocked?.083:.156)*look)
  head.rotateZ(side*look*(blocked?.17:-.099))
  head.rotateX(-.057*look-.093*follow)
  hips.updateMatrixWorld(true)
  for(const {side:s,thigh,knee,foot,goal,rotation} of legs){
    reach(thigh,knee,foot,goal,new V(s*.074,0,.39))
    foot.quaternion.copy(knee.getWorldQuaternion(new Q()).invert().multiply(rotation))
  }
  for(const [i,{upper,elbow}] of arms.entries()){
    const s=i?-1:1
    upper.rotateX((s===side?.32:-.184)*follow)
    upper.rotateZ(s*(blocked?.319:.119)*load)
    elbow.rotateY(s*(blocked?.23:-.151)*follow)
  }
}
function recoilPose(rig,model,f){
  const force=smooth(f/.193)*(1-smooth((f-.193)/.781))
  const lag=smooth(f/.292)*(1-smooth((f-.293)/.647))
  const side=model%2?1:-1
  rig.lower.rotateX(-.279*force)
  rig.back.rotateZ(.116*side*force)
  rig.head.rotateX(-.294*lag)
  rig.head.rotateY(.195*side*lag)
  rig.lower.updateWorldMatrix(true,true)
  for(const [i,{upper,hand}] of rig.arms.entries()){
    reachOut(upper,hand,new V(i?-.47:.47,-.21,.358),lag*(i===model%2?.826:.538))
  }
}
// Plant one hand at the sash, pull the opposite shoulder back, knock,
// then rake down the pane. The first and last keys are the same pose.
// Keep the contact key at 3/7 for the knock sound. The two outer
// poses match across the loop. Phase, stance and reach vary per actor.
function pressPose(body,model,f){
  const {lower,back,head,arms}=body,side=model%2?1:-1
  const wind=smooth(f/.194)*(1-smooth((f-.196)/.216))
  const drive=smooth((f-.21)/.215)*(1-smooth((f-.465)/.48))
  const drag=smooth((f-.416)/.288)*(1-smooth((f-.719)/.281))
  const breath=Math.sin(f*TAU)
  const both=model===1, rake=model===2,heavy=model===3
  lower.rotateX(.071+(heavy?.233:.168)*drive-.068*wind)
  lower.rotateZ(side*(.041*breath-.076*drag))
  back.rotateY(side*((both?.084:.195)*drive-.144*wind))
  head.rotateX(-.132+.154*breath+.089*drag)
  head.rotateZ(side*(.126-.224*drive-.042*wind))
  head.rotateY(-side*(.138*drive-.091*drag))
  lower.updateWorldMatrix(true,true)
  for(const [i,{upper,elbow,hand}] of arms.entries()){
    const s=i?-1:1,lead=s===side
    let goal
    if(lead||both){
      const strike=both&&!lead?smooth((f-.32)/.247)*(1-smooth((f-.588)/.39)):drive
      const high=rake?1.576:heavy?1.152:both&&!lead?1.308:1.454
      const x=s*(.224+.107*wind-.104*drag+(both?.064:0))
      const y=high+.241*wind+(rake?.125:.039)*strike-(rake?.413:.139)*drag
      goal=new V(x,y,.362-.203*wind+.284*strike+.133*drag)
    }else{
      // Brace the free palm, then let it slip down the frame on recovery.
      goal=new V(s*(.257-.074*drive),1.168+.192*drive-.12*drag+.079*breath,.506+.079*drive)
    }
    reach(upper,elbow,hand,goal,new V(s*(.324+wind*.19),-.393+.15*wind,-.217),1)
  }
}
// The offline packer samples the four source rigs. Up to 250 independent
// phases use a single GPU texture, including the live rows at the end.
export function bake(rig,model,data){
  const {mesh,root,animations}=rig,sk=mesh.skeleton,mixer=new THREE.AnimationMixer(root)
  const offsets=sk.bones.length*16
  const arm=n=>/Arm|Shoulder|Hand|Neck|Head/.test(n)
  const spine=root.getObjectByName('Spine01'),head=root.getObjectByName('Head')
  const hips=root.getObjectByName('Hips'),rest=new V()
  const legs=['Left','Right'].map((s,i)=>({side:i?-1:1,sole:supports(mesh,i?-1:1),thigh:root.getObjectByName(s+'UpLeg'),
    knee:root.getObjectByName(s+'Leg'),foot:root.getObjectByName(s+'Foot'),goal:new V(),rotation:new Q()}))
  const body={head,neck:head.parent,hips,legs,mesh,back:spine,lower:root.getObjectByName('Spine02'),inverse:sk.boneInverses[sk.bones.indexOf(head)],
    arms:['Left','Right'].map(side=>({upper:root.getObjectByName(side+'Arm'),
      elbow:root.getObjectByName(side+'ForeArm'),hand:root.getObjectByName(side+'Hand')}))}
  const posed=[body.lower,spine,body.neck,head,...body.arms.flatMap(a=>[a.upper,a.elbow])]
  const walking=[...posed,...legs.flatMap(l=>[l.thigh,l.knee,l.foot])]
  const grab=animations.find(a=>a.name===clips[1]).clone()
  grab.tracks=grab.tracks.filter(t=>arm(t.name))
  const reach=mixer.clipAction(grab)
  for(let slot=0;slot<=lastCue;slot++){
    const i=slot<7||slot>=shove?slot:(slot-7)%3+1
    const samples=duration(i)
    const style=slot<7?0:1+Math.floor((slot-7)/3)
    const cue=i>=alertTurn,swipe=i>=reachPair
    const source=i===climb?'ClimbUp_1m':swipe?clips[4]:cue||i===shove?clips[0]:clips[i]
    const clip=animations.find(a=>a.name===source)
    const action=mixer.clipAction(clip)
    action.reset().play();action.paused=true
    const pursuing=i===2||i===3
    if(pursuing){reach.reset().play();reach.paused=true;reach.weight=[1.22,4.39,2.62][style]}
    for(let j=0;j<=samples;j++){
      const phase=i<4?j%samples/samples:j/samples
      const f=i===6?phase*.84:swipe?(j<=10?contact*j/10:contact+(1-contact)*(j-10)/8):phase
      // The first and last keys of the scratch share the resting pose. Use
      // the smaller weight shift at the start as a planted base for the reach.
      const stride=i>=1&&i<=3
      action.time=(stride?gaitPhase(f,i,model,style):i===4||swipe?Math.sin(Math.PI*f)*.086:cue||i===shove?0:f)*clip.duration
      if(pursuing)reach.time=(f+style*.178)%1*grab.duration
      mixer.update(0)
      if(stride||cue)rest.copy(hips.position)
      const saved=i<=5||i===shove||cue?(stride||cue?walking:posed).map(b=>[b,b.quaternion.clone()]):null
      if(i===4)swipePose(body,model,f)
      else if(i===5)recoilPose(body,model,f)
      else if(i===shove)pressPose(body,model,f)
      else if(swipe)swipePose(body,model,f,i===reachPair?-1:1,i>reachPair)
      else if(cue)searchPose(body,i,f)
      else if(stride)chasePose(body,style,model,i,f)
      if(i===0||i===shove||cue&&!swipe)restingGaze(body,model,i,f)
      root.updateMatrixWorld(true);sk.update()
      data.set(sk.boneMatrices,(model*rows+slotStart(slot)+j)*offsets)
      if(stride||cue)hips.position.copy(rest)
      if(saved)for(const [b,q] of saved)b.quaternion.copy(q)
    }
    action.stop();reach.stop()
  }
  mixer.uncacheRoot(root);sk.dispose()
}
// Render new artwork on the four existing skeletons. The original meshes
// still supply animation contacts, independent of the chosen detail band.
function group(sk,model,view,lod,bloodOn,wardrobe){
  const geo=bodyGeometry(sk,model,lod)
  const transitions=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4)
  transitions.setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('crossPose',transitions)
  for(const name of ['facade','opening']){
    const buffer=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4)
    geo.setAttribute(name,buffer.setUsage(THREE.DynamicDrawUsage))
  }
  fitCostumes(geo,sk.bones,lod)
  const mat=view.material({bloodOn,wardrobe})
  mat.defines.INFECTED=1
  if(lod>0)mat.defines.DISTANT=1
  const mesh=new THREE.InstancedMesh(geo,mat,capacity)
  mesh.frustumCulled=false;mesh.count=0
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  if(lod<2)mesh.layers.enable(1)
  if(lod===0)mesh.layers.enable(2)
  mesh.setColorAt(0,new THREE.Color(1,1,1))
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
  view.scene.add(mesh)
  return mesh
}
const byPriority=(a,b)=>a.priority-b.priority
export class Crowd{
  async init(view){
    if(this.bands)return
    const count=(rows+injuredRows)*library.length
    const bank=GAME_FILES.crowd?await readBank(GAME_FILES.crowd,count,capacity):null
    const rigs=bank?.rigs??await Promise.all(library.map(loadRig))
    const joints=rigs[0].mesh.skeleton.bones.length
    this.fittings=new FittingRoom(view,rigs,true)
    // Store two poses side by side to keep every live body and the
    // additional gaits below WebGL 2's minimum 2048px texture limit.
    const height=Math.ceil((count+capacity)/2)
    const data=bank?.data??new Float32Array(joints*32*height)
    this.bloodOn={value:1}
    if(!bank)for(const [i,rig] of rigs.entries()){
      if(rig.mesh.skeleton.bones.length!==joints)throw Error('Mismatched crowd bones')
      bake(rig,i,data)
    }
    const poses=new THREE.DataTexture(data,joints*8,height,THREE.RGBAFormat,THREE.FloatType)
    poses.needsUpdate=true
    view.uniforms.poses.value=poses
    const wardrobe={value:costumeTexture(rigs)}
    if(view.depthMat)view.depthMat.uniforms.wardrobe.value=wardrobe.value
    this.bands=rigs.flatMap(({mesh},model)=>[0,1,2]
      .map(lod=>group(mesh.skeleton,model,view,lod,this.bloodOn,wardrobe)))
    this.tint=[new THREE.Color(.94,.89,.81),new THREE.Color(.88,.82,.86),new THREE.Color(.81,.82,.8),new THREE.Color(.88,.89,.8),
      new THREE.Color(.59,.79,.77),new THREE.Color(.53,.58,.63),new THREE.Color(.81,.61,.53),new THREE.Color(.92,.66,.48)]
    this.pool=[]
    this.m=new THREE.Matrix4();this.lean=new THREE.Matrix4();this.visible=[];this.blends=new WeakMap()
    this.frustum=new THREE.Frustum()
    this.bounds=new THREE.Sphere()
    this.live=new RagdollAtlas(poses,rigs,rows,this.blends,injuredRows*rigs.length)
    this.packs=new InfectedPacks(view,this.live,MAX_INFECTED)
    if(!bank)bakeInjuries(this.live,rows*rigs.length,FRAMES+1)
    this.wounds=new WoundView(view)
  }
  // Shadows and reflections can see bodies behind the player. Only shorten
  // the instance list after those passes, and keep any detached pieces
  // appended after the bodies in the same batch.
  colourPass(){
    this.submitted=0
    for(const b of this.bands){
      if(b.count===b.bodies)b.count=b.inFrame
      b.visible=b.count>(b.fittedCount||0)
      this.submitted+=Math.min(b.count,b.bodies)
    }
  }
  sync(view,g){
    const q=view.quality,origin=view.origin
    g.horde.contacts.palette=this.live
    this.bloodOn.value=view.settings.blood===false?0:1
    this.wounds.begin()
    this.packs.begin()
    this.fittings?.begin()
    for(const m of this.bands)m.count=m.inFrame=m.bodies=m.fittedCount=0
    const near=[8,12,18][q]**2,mid=[21,35,50][q]**2,limit=crowdRange[q]**2
    const ahead=g.aim?.axis?[g.aim.axis[0],g.aim.axis[2]]:facing(g.camYaw),buffer=this.visible
    const cx=view.cam.position.x+origin[0],cz=view.cam.position.z+origin[1]
    // Camera pitch, shoulder offsets and free look can all separate aim
    // from the line to the player. Project onto the actual sightline once.
    const sx=g.p[0]-cx,sz=g.p[1]-cz,reach=Math.sqrt(sx*sx+sz*sz)
    const axisX=sx/(reach||1),axisZ=sz/(reach||1)
    const shoulder=!g.photo&&!g.flight&&!g.driving&&view.camDistance>.81&&reach>.81
    const cam=view.cam,frustum=cam.projectionMatrix&&this.frustum.setFromProjectionMatrix(
      this.m.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse),cam.coordinateSystem,cam.reversedDepth)
    buffer.length=0
    this.inFrustum=this.visibleCount=0
    for(const z of g.enemies){
      const d=dist2(z.p,g.p)
      if(d>limit||!g.space.get(z.p))continue
      const depth=(z.p[0]-g.p[0])*ahead[0]+(z.p[1]-g.p[1])*ahead[1]
      if(depth< -22&&d>42**2&&!g.photo)continue
      const y=z.ragdoll?.origin.y??z.floorY??g.space.ground(z.p)
      this.bounds.center.set(z.p[0]-origin[0],y,z.p[1]-origin[1])
      this.bounds.radius=3*z.scale
      const inside=!frustum||frustum.intersectsSphere(this.bounds)
      if(inside)this.inFrustum++
      const dx=z.p[0]-cx,dz=z.p[1]-cz,dy=y+.94*z.scale-cam.position.y
      const cameraDistance=dx*dx+dz*dz+dy*dy
      const forward=dx*ahead[0]+dz*ahead[1]>=-.55
      const track=this.blends.get(z)
      const entry=this.pool[buffer.length]??(this.pool[buffer.length]={})
      entry.z=z;entry.y=y;entry.d=d;entry.cameraDistance=cameraDistance
      entry.slot=-1;entry.inside=inside
      // Distance divided by body height approximates projected size at
      // fixed FOV. Protect an imminent contact, then a recent promotion.
      const threat=z.hp>0&&(z.attack>0||z.see&&d<10)
      const keep=track?.lod===0&&g.time<track.detailUntil
      const area=cameraDistance/(z.scale*z.scale)+.17*d
      entry.priority=area*(threat?.29:1)*(keep?.72:1)+(inside&&forward?0:inside?190:460)
      if(z.attack>0&&inside&&d<16)entry.priority-=42
      // A collectible must remain recognisable in a dense crowd. Keep
      // the same draw budget and reserve a visible slot for its outfit.
      entry.costume=costumeFor(z.attire&1023)
      if(inside&&entry.costume)entry.priority=Math.min(entry.priority,1)
      buffer.push(entry)
    }
    buffer.sort(byPriority)
    let detailed=0,hits=1
    for(const entry of buffer){
      const {z,d,cameraDistance,inside}=entry
      const model=(z.model-1)%4
      const lod=cameraDistance<near&&detailed++<[15,32,54][q]?0:d<mid?1:2
      const b=this.bands[model*3+lod]
      entry.lod=lod
      if(inside||z.ragdoll)entry.slot=b.inFrame++
      b.bodies++
    }
    for(const b of this.bands)b.count=b.inFrame
    for(const {z,d,cameraDistance,lod,slot:reserved,y,costume} of buffer){
      const model=(z.model-1)%4,b=this.bands[model*3+lod],i=reserved<0?b.count++:reserved
      this.visibleCount++
      let track=this.blends.get(z)
      if(!track){track=motionTrack(z);this.blends.set(z,track)}
      if(lod===0&&track.lod!==0)track.detailUntil=g.time+.22
      track.lod=lod
      const cue=chooseCue(z,track,g.time)
      let clip=track.gait,f=z.phase/TAU
      if(clip===0)f+=g.time*track.idleRate
      if(cue&&cue<reachPair){clip=cue;f=clamp((g.time-track.started)/track.length)}
      if(z.press){clip=shove;f=z.press.phase}
      if(z.attack>0){clip=cue>=reachPair?cue:4;f=1-z.attack}
      if(z.stagger>.02){clip=5;f=1-clamp(z.stagger/.63)}
      if(z.vault){clip=climb;f=z.vault.progress}
      else if(z.descent){clip=climb;f=.58+.42*z.descent.progress}
      if(z.hp<=0){clip=6;f=z.fall}
      const reaction=z.reaction,age=reaction?g.time-reaction.at-reaction.pause:Infinity
      const hold=age<=0&&track
      if(hold){clip=track.clip;f=track.f}
      else if(reaction&&(z.hp>0||age<.127)){clip=5;f=clamp(age/reaction.length)}
      const altered=injuryClip(z,clip,g.time)
      const samples=altered?sampleCount:duration(clip)
      const key=altered?altered[1]*samples:clip>=reachPair?(f<=contact?10*f/contact:10+8*(f-contact)/(1-contact)):
        (clip<4?f%1:f)*samples
      const frame=clamp(key,0,samples-.0001)
      const slot=track.style&&clip>=1&&clip<=3?7+3*(track.style-1)+clip-1:clip
      const start=altered?injuryRow(rows*library.length,model,altered[0]):model*rows+slotStart(slot)
      const row=start+Math.floor(frame)
      if(track.last!==undefined&&(track.clip!==clip||track.altered!==altered?.[0]||reaction&&!hold&&track.reaction!==reaction)){
        track.from=track.last;track.fromFraction=track.fraction
        track.source=track.clip<4&&!track.altered?track.clip:-1
        track.sourceStart=track.start
        track.since=g.time;track.duration=clip===5?.047:clip>=4?.104:.149
      }
      if(!hold)track.reaction=reaction
      track.clip=clip;track.last=row;track.start=start;track.f=f;track.altered=altered?.[0]
      const interpolate=lod===0||lod===1&&q>0&&d<(q===2?28:18)**2
      transitionPose(track,z,g.time,interpolate?lod:2)
      track.fraction=interpolate?frame%1:0
      const live=z.ragdoll?this.live.write(z):-1
      track.live=live
      // The fractional part encodes expression energy. Fallen bodies
      // and unbound parts retain the relaxed pose without another clock.
      const energy=z.hp<=0?0:z.attack>0?.41:z.see?.263:.149
      const gear=wornGear(g,z),garment=(gear?garments[gear]||(gear==='satchel'?-1:-2):0)+energy
      const {facade,opening,crossPose}=b.geometry.attributes
      if(live>=0){
        const recovery=z.ragdoll.gettingUp
        const rise=recovery?clamp((z.ragdoll.age-recovery.at-.719)/.263):0
        crossPose.setXYZ(i,row,rise*rise*(3-2*rise),garment)
      }else crossPose.setXYZ(i,track.from+track.fromFraction,track.blend,garment)
      crossPose.setW(i,costumeRow(z.outfit,model))
      const scale=z.scale,m=this.m
      const roll=reaction?(reaction.side||.36)*.116*Math.sin(Math.PI*clamp(age/.248)):0
      m.makeRotationY(Math.PI-z.yaw+roll*1.83)
      const a=m.elements
      a[0]*=scale;a[2]*=scale;a[5]*=scale;a[8]*=scale;a[10]*=scale
      if(roll)m.multiply(this.lean.makeRotationZ(roll))
      if(clip===shove&&z.press){
        const sway=(.037+z.press.reach)*z.press.drive
        m.multiply(this.lean.makeRotationX(sway))
        m.multiply(this.lean.makeRotationZ(.043*Math.sin(f*TAU)))
      }
      // Pack the pose, variation and distant coverage in the unused matrix row.
      a[3]=live>=0?live:row;a[7]=live>=0?0:track.fraction
      a[11]=-(1+(z.missing||0)+track.seed*.99999)
      a[15]=crowdPresence(Math.sqrt(d),q,track.seed)
      if(cameraDistance<10&&shoulder&&z.hp>0){
        a[15]*=lensCoverage(z.p[0]-cx,z.p[1]-cz,cam.position.y-y,scale,axisX,axisZ,reach)
      }
      a[12]=z.p[0]-origin[0];a[13]=y;a[14]=z.p[1]-origin[1]
      if(gear&&garment<.5&&!costume)this.packs.add(gear,model,m,crossPose,i)
      wallContact(g,z,y,facade,opening,i)
      if(z.missing&&lod<2)this.wounds.caps(this.live,z,m,b.geometry)
      b.setMatrixAt(i,m)
      if(reserved>=0)this.fittings?.show(g,z,model,lod,b,i,m)
      b.setColorAt(i,this.tint[z.model-1])
      if(d<144&&hits<10)view.uniforms.soles.value[hits++].set(a[12],y,a[14],1)
    }
    this.wounds.sync(view,g,this)
    this.packs.flush()
    this.live.flush()
    for(const b of this.bands){
      b.visible=b.count>b.fittedCount
      if(!b.count)continue
      uploadInstances(b.instanceMatrix,b.count)
      uploadInstances(b.instanceColor,b.count)
      uploadInstances(b.geometry.attributes.crossPose,b.count)
      uploadInstances(b.geometry.attributes.facade,b.count)
      uploadInstances(b.geometry.attributes.opening,b.count)
    }
  }
}

