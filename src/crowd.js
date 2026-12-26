import {selectedQuality} from './display-options.js'
import {crowdFrame} from './wardrobe/physique.js'
import {clothingKey,uniformFor} from './wardrobe/distributions.js'
import {rewards} from './professions.js'
import {infectionStage} from './wardrobe/encounters.js'
import {FittingRoom} from './wardrobe/live.js'
import {proxyPortrait} from './wardrobe/portrait.js'
import {skinAtlas} from './wardrobe/weave.js'
import {infectedFemale,infectedRig} from './infected-identity.js'
import {costumeFor} from './wardrobe/costume-loot.js'
import * as THREE from 'three'
import {uploadInstances} from './instance-upload.js'
import {loadRig} from './survivor.js'
import {readBank} from './pose-bank.js'
import {wallContact} from './windows.js'
import {RagdollAtlas} from './ragdoll-pose.js'
import {MAX_INFECTED} from './horde.js'
import {crowdRange,crowdPresence,lensCoverage} from './population.js'
import {bodyGeometry,fittings} from './infected-body.js'
import {bakeInjuries,injuryClip,injuryRow,injuredRows,sampleCount} from './injured-motion.js'
import {WoundView,fragmentLimit} from './wound-view.js'
import {garments,wornGear} from './infected-gear.js'
import {InfectedPacks} from './infected-wear.js'
import {crowdRow,costumeTexture,fitCostumes} from './infected-costumes.js'
import {TAU,clamp,dist2,facing} from './geo.js'
import {alertTurn,reachPair,lastCue,contact,motionTrack,pursuitStyle,chooseCue,transitionPose,launchGait,changePose,matchStride,
  gaitSlot,strideFrames,restPhase,cuePhase} from './infected-motion.js'
import {preparePursuit,pursue,leadSide} from './infected-pursuit.js'
import {idlePose,searchPose,swipePose,recoilPose,pressPose} from './infected-rest.js'
import {plantStep,treadTable,turnStep} from './infected-footwork.js'
import {InfectedSteps} from './infected-steps.js'

const capacity=MAX_INFECTED+fragmentLimit

export const FRAMES=strideFrames
export const stanceKeys=[3,21]
// Swipes and recoil share a neutral stance with the stationary cues.
const restClip='Zombie_Idle_Loop'
const clips=[restClip,'Zombie_Walk_Fwd_Loop','Jog_Fwd_Loop','Sprint_Loop',restClip,restClip,'Death01']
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
// Source walk loads five keys later than jog and sprint. Shift the
// entire pose. The unbalanced gait favours one side, less at speed.
const load=f=>Math.cos(TAU*(f-stanceKeys[0]/FRAMES))
const delay=(clip,model,style)=>style===1?leadSide(style,model)*(clip===1?1.8:clip===2?1.34:.93):0
function gaitPhase(f,clip,model,style){
  return (f+1+((clip===1?5:0)-delay(clip,model,style)*load(f))/FRAMES)%1
}
// The offline packer samples the four source rigs. Up to 250 independent
// phases use a single GPU texture, including the live rows at the end.
export function bake(rig,model,data,firstRow=model*rows){
  const {mesh,root,animations}=rig,sk=mesh.skeleton,mixer=new THREE.AnimationMixer(root)
  const offsets=sk.bones.length*16
  const spine=root.getObjectByName('Spine01'),head=root.getObjectByName('Head')
  const hips=root.getObjectByName('Hips'),rest=new V()
  const legs=['Left','Right'].map((s,i)=>({side:i?-1:1,thigh:root.getObjectByName(s+'UpLeg'),
    knee:root.getObjectByName(s+'Leg'),foot:root.getObjectByName(s+'Foot'),goal:new V(),rotation:new Q()}))
  const body={head,neck:head.parent,hips,legs,mesh,back:spine,lower:root.getObjectByName('Spine02'),inverse:sk.boneInverses[sk.bones.indexOf(head)],
    arms:['Left','Right'].map(side=>({upper:root.getObjectByName(side+'Arm'),
      elbow:root.getObjectByName(side+'ForeArm'),hand:root.getObjectByName(side+'Hand')}))}
  const posed=[body.lower,spine,body.neck,head,...body.arms.flatMap(a=>[a.upper.parent,a.upper,a.elbow,a.hand])]
  preparePursuit(body,model)
  const walking=[...posed,...legs.flatMap(l=>[l.thigh,l.knee,l.foot,l.toe])]
  for(let slot=0;slot<=lastCue;slot++){
    const i=slot<7||slot>=shove?slot:(slot-7)%3+1
    const samples=duration(i)
    const style=slot<7?0:1+Math.floor((slot-7)/3)
    const cue=i>=alertTurn,swipe=i>=reachPair
    const source=i===climb?'ClimbUp_1m':cue||i===shove?restClip:clips[i]
    const clip=animations.find(a=>a.name===source)
    const action=mixer.clipAction(clip)
    action.reset().play();action.paused=true
    for(let j=0;j<=samples;j++){
      const phase=i<4?j%samples/samples:j/samples
      const f=i===6?phase*.84:swipe?(j<=10?contact*j/10:contact+(1-contact)*(j-10)/8):phase
      // Two short idles return to the same pose as each reaction.
      const stride=i>=1&&i<=3
      action.time=(stride?gaitPhase(f,i,model,style):!i?phase*2%1:source===restClip?0:f)*clip.duration
      mixer.update(0)
      const saved=i<=5||i===shove||cue?walking.map(b=>[b,b.quaternion.clone()]):null
      if(saved)rest.copy(hips.position)
      if(!i)idlePose(body,model,f)
      else if(i===4)swipePose(body,model,f)
      else if(i===5)recoilPose(body,model,f)
      else if(i===shove)pressPose(body,model,f)
      else if(swipe)swipePose(body,model,f,i===reachPair?1:-1,i>reachPair)
      else if(cue)searchPose(body,model,i,f)
      else if(stride)pursue(body,style,model,i,phase*FRAMES-stanceKeys[0],delay(i,model,style))
      root.updateMatrixWorld(true);sk.update()
      data.set(sk.boneMatrices,(firstRow+slotStart(slot)+j)*offsets)
      if(saved)hips.position.copy(rest)
      if(saved)for(const [b,q] of saved)b.quaternion.copy(q)
    }
    action.stop()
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
  geo.setAttribute('bodyFrame',new THREE.InstancedBufferAttribute(new Int8Array(capacity*4),4,true).setUsage(THREE.DynamicDrawUsage))
  for(const name of ['facade','opening']){
    const buffer=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4)
    geo.setAttribute(name,buffer.setUsage(THREE.DynamicDrawUsage))
  }
  fitCostumes(geo,sk.bones,lod)
  const mat=view.material({bloodOn,wardrobe,facialHair:{value:infectedFemale(model)?0:1}})
  if(lod===0)mat.uniforms.dermis=skinAtlas()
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
// The sun sees about 46 texels along a standing body. Borrow the middle
// silhouette, including boots, hands and costume slots, but keep every
// instance stream from the near band. No second pose or vertex upload.
function secondaryBody(near,middle){
  const proxy=new THREE.BufferGeometry()
  proxy.setIndex(middle.index)
  for(const [name,attribute] of Object.entries(middle.attributes))
    proxy.setAttribute(name,attribute.isInstancedBufferAttribute?near.attributes[name]:attribute)
  // The proxy is only attached during a pass. Release its VAO even when
  // the context is lost later, with the colour geometry back in place.
  near.addEventListener('dispose',()=>proxy.dispose())
  return proxy
}

// Use the closest projected body in the entire batch. A narrow lens, a
// nearby reflection or a near-plane crossing can require the full mesh.
function smallReflection(b,camera,height,fitted=false){
  const m=camera.matrixWorldInverse.elements,a=b.instanceMatrix.array
  const focal=.5*height*camera.projectionMatrix.elements[5]
  // A single intact outfit has no detached pieces. Use the size of
  // the portrait in the reflection and retain its close-up detail.
  const limit=fitted?(b.smallMirror?108:96):(b.smallMirror?76:62)
  const reach=(fitted?.9:3)+focal/limit
  for(let i=0;i<b.count*16;i+=16){
    const depth=-(m[2]*a[i+12]+m[6]*a[i+13]+m[10]*a[i+14]+m[14])
    const scale2=a[i]*a[i]+a[i+1]*a[i+1]+a[i+2]*a[i+2]
    if(depth<0&&depth*depth>9*scale2)continue
    if(depth<=0||depth*depth<reach*reach*scale2)return false
  }
  return true
}
// A fitted actor gets its own draw. The next visible actor reuses the
// vacated row. Only the off-camera tail may need sliding down, once,
// before appending detached pieces and uploading the active prefix.
function closeGap(b){
  const count=b.fittedCount
  if(!count)return
  const start=b.inFrame
  b.inFrame-=count
  b.bodies-=count
  if(b.count>start){
    const {crossPose,bodyFrame,facade,opening}=b.geometry.attributes
    slide(b.instanceMatrix,b.inFrame,start,b.count)
    slide(b.instanceColor,b.inFrame,start,b.count)
    slide(crossPose,b.inFrame,start,b.count)
    slide(bodyFrame,b.inFrame,start,b.count)
    slide(facade,b.inFrame,start,b.count)
    slide(opening,b.inFrame,start,b.count)
  }
  b.count-=count
}
function slide({array,itemSize},to,from,end){
  array.copyWithin(to*itemSize,from*itemSize,end*itemSize)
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
    this.swapped=[]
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
    for(let i=0;i<this.bands.length;i+=3){
      const near=this.bands[i]
      near.fullBody=near.geometry
      near.secondaryBody=secondaryBody(near.geometry,this.bands[i+1].geometry)
    }
    this.tint=[new THREE.Color(.94,.89,.81),new THREE.Color(.88,.82,.86),new THREE.Color(.81,.82,.8),new THREE.Color(.88,.89,.8),
      new THREE.Color(.59,.79,.77),new THREE.Color(.53,.58,.63),new THREE.Color(.81,.61,.53),new THREE.Color(.92,.66,.48)]
    this.pool=[];this.usedEntries=0
    this.m=new THREE.Matrix4();this.lean=new THREE.Matrix4();this.visible=[];this.blends=new WeakMap()
    this.frustum=new THREE.Frustum()
    this.bounds=new THREE.Sphere()
    this.live=new RagdollAtlas(poses,rigs,rows,this.blends,injuredRows*rigs.length)
    // Field glasses inspect this frame's admitted figures, including the
    // submission cap and frustum. Share the reused buffer with the poses.
    this.live.figures=this.visible
    this.treads=treadTable(this.live,this.bands)
    this.steps=new InfectedSteps(this.live,this.bands)
    this.packs=new InfectedPacks(view,this.live,MAX_INFECTED)
    if(!bank)bakeInjuries(this.live,rows*rigs.length,FRAMES+1)
    this.wounds=new WoundView(view)
  }
  // A swap must not survive into the main camera, local light or next pose.
  drawSecondary(view,camera,photo){
    const {gl,scene}=view
    if(photo)return gl.render(scene,camera)
    try{
      for(let i=0;i<this.bands.length;i+=3){
        const b=this.bands[i]
        if(!b.visible||b.keepSilhouette)continue
        if(camera===view.refCam){
          b.smallMirror=smallReflection(b,camera,view.reflect.height)
          if(!b.smallMirror)continue
        }
        b.geometry=b.secondaryBody
      }
      if(camera===view.lightCam||camera===view.refCam)for(const entry of this.fittings?.casters??[]){
        const {mesh,caster}=entry
        if(!mesh.visible||entry.keepSilhouette||!mesh.layers.test(camera.layers))continue
        if(camera===view.refCam){
          mesh.smallMirror=smallReflection(mesh,camera,view.reflect.height,true)
          if(!mesh.smallMirror)continue
        }
        this.swapped.push(mesh,mesh.geometry,mesh.material)
        mesh.geometry=caster.geometry
        mesh.material=caster.material
      }
      gl.render(scene,camera)
    }finally{
      const a=this.swapped
      for(let i=0;i<a.length;i+=3){
        a[i].geometry=a[i+1]
        a[i].material=a[i+2]
      }
      a.length=0
      for(let i=0;i<this.bands.length;i+=3)this.bands[i].geometry=this.bands[i].fullBody
    }
  }
  // Shadows and reflections can see bodies behind the player. Only shorten
  // the instance list after those passes, and keep any detached pieces
  // appended after the bodies in the same batch.
  colourPass(){
    this.submitted=0
    for(const b of this.bands){
      if(b.count===b.bodies)b.count=b.inFrame
      b.visible=b.count>0
      this.submitted+=Math.min(b.count,b.bodies)+b.fittedCount
    }
  }
  sync(view,g){
    // A magnified sight can reach the far band. Solo shots sample the
    // displayed contact pose, including its interpolated limbs. Preserve
    // both the visible range and that pose when effects adapt mid-aim.
    const q=selectedQuality(view),origin=view.origin
    g.horde.contacts.palette=this.live
    this.bloodOn.value=view.settings.blood===false?0:1
    this.wounds.begin()
    this.live.omitted=0
    this.packs.begin()
    this.fittings?.begin()
    for(const m of this.bands){
      m.count=m.inFrame=m.bodies=m.fittedCount=0
      m.keepSilhouette=false
    }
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
    // Use native render height, independent of adaptive resolution. The
    // middle outfit keeps the same identity, pose and clothing when a
    // face would be less than about twenty pixels high.
    const focal=cam.isPerspectiveCamera&&!g.photo&&!g.glasses&&!g.focus?
      .5*view.frame?.height/(view.scale||1)*cam.projectionMatrix.elements[5]:0
    buffer.length=0
    this.inFrustum=this.visibleCount=0
    for(const z of g.enemies){
      const d=dist2(z.p,g.p)
      if(d>limit||!g.space.get(z.p))continue
      const depth=(z.p[0]-g.p[0])*ahead[0]+(z.p[1]-g.p[1])*ahead[1]
      if(depth< -22&&d>42**2&&!g.photo)continue
      const y=z.ragdoll?.origin.y??z.blendPose?.height??z.floorY??g.space.ground(z.p)
      this.bounds.center.set(z.p[0]-origin[0],y,z.p[1]-origin[1])
      this.bounds.radius=3*z.scale
      const inside=!frustum||frustum.intersectsSphere(this.bounds)
      if(inside)this.inFrustum++
      const dx=z.p[0]-cx,dz=z.p[1]-cz,dy=y+.94*z.scale-cam.position.y
      const cameraDistance=dx*dx+dz*dz+dy*dy
      const forward=dx*ahead[0]+dz*ahead[1]>=-.55
      let track=this.blends.get(z)
      // A recycled body cannot inherit an old resident's proportions,
      // outfit or held detail slot while its new fitting is pending.
      if(track&&(track.actorId!==z.id||track.worldSeed!==g.seedInt||track.rig!==infectedRig(z.model))){
        this.blends.delete(z)
        track=undefined
      }
      const entry=this.pool[buffer.length]??(this.pool[buffer.length]={})
      entry.z=z;entry.y=y;entry.d=d;entry.cameraDistance=cameraDistance
      entry.slot=-1;entry.inside=inside
      // Distance divided by body height approximates projected size at
      // fixed FOV. Protect an imminent contact, then a recent promotion.
      const threat=z.hp>0&&(z.attack>0||z.see&&d<10)
      const keep=track?.lod===0&&g.time<track.detailUntil
      // Give a newly promoted body 5% exit slack during the priority
      // hold. It still competes for the same bounded detail slots.
      entry.near=cameraDistance<near*(track?.meshLod===0&&g.time<track.detailUntil?1.1025:1)
      const area=cameraDistance/(z.scale*z.scale)+.17*d
      entry.priority=area*(threat?.29:1)*(keep?.72:1)+(inside&&forward?0:inside?190:460)
      if(z.attack>0&&inside&&d<16)entry.priority-=42
      // A collectible must remain recognisable in a dense crowd. Keep
      // the same draw budget and reserve a visible slot for its outfit.
      entry.costume=costumeFor(z.attire&1023)
      if(inside&&entry.costume)entry.priority=Math.min(entry.priority,1)
      buffer.push(entry)
    }
    // Release departed actors even if the previous candidate set
    // exceeded the submission cap. Keep the small entry objects.
    for(let i=buffer.length;i<this.usedEntries;i++)this.pool[i].z=null
    this.usedEntries=buffer.length
    buffer.sort(byPriority)
    // Overlapping survival sectors can exceed a single solo wave. Keep the
    // closest visible threats ahead of dormant bodies in the shared rig bank.
    this.omitted=Math.max(0,buffer.length-MAX_INFECTED)
    this.nearOmitted=0
    for(let i=MAX_INFECTED;i<buffer.length;i++)if(buffer[i].d<10**2)this.nearOmitted++
    if(buffer.length>MAX_INFECTED)buffer.length=MAX_INFECTED
    const detailLimit=[15,32,54][q]
    let detailed=0,posed=0,hits=0,paired=0
    for(const entry of buffer){
      const {z,d,inside}=entry
      const model=infectedRig(z.model)
      // Solo hit capsules read the animation palette. Preserve its
      // original admission order independently of mesh hysteresis.
      const distant=d<mid?1:2
      entry.poseLod=entry.cameraDistance<near&&posed++<detailLimit?0:distant
      entry.interpolate=entry.poseLod===0||entry.poseLod===1&&q>0&&d<(q===2?28:18)**2
      const prior=this.blends.get(z)
      // If the camera leaves mid-action, let the departing actor finish
      // its current fade within the same reservation cap. Otherwise a
      // swipe can lose its entire source pose in a single low-detail tick.
      const finish=!entry.interpolate&&entry.poseLod===1&&inside&&
        (prior?.foot?.pivot||prior?.left&&!prior.paired&&g.time<prior.since+prior.duration)
      entry.retain=paired<detailLimit&&(finish||entry.interpolate&&prior?.match>0&&
        (!entry.poseLod||inside&&prior.clip>=1&&prior.clip<=3&&!prior.altered))
      if(entry.retain)paired++
      const lod=entry.near&&detailed++<detailLimit?0:distant
      const b=this.bands[model*3+lod]
      if(lod===0&&(z.ragdoll||z.missing))b.keepSilhouette=true
      entry.lod=lod
      if(inside||z.ragdoll)entry.slot=b.inFrame++
      b.bodies++
    }
    for(const b of this.bands)b.count=b.inFrame
    for(const {z,d,cameraDistance,lod,poseLod,interpolate,retain,slot:reserved,y,costume} of buffer){
      const model=infectedRig(z.model),b=this.bands[model*3+lod],i=reserved<0?b.count++:reserved-b.fittedCount
      this.visibleCount++
      let track=this.blends.get(z)
      if(!track){
        track=motionTrack(z)
        track.actorId=z.id
        track.worldSeed=g.seedInt
        track.rig=model
        track.personKey=clothingKey(g.seedInt,z.id)
        const fit=fittings[model]
        track.frameShape=crowdFrame(track.personKey,fit.female,fit.waist+fit.rise)
        this.blends.set(z,track)
      }
      const day=g.day??1
      if(track.day!==day||track.attire!==z.attire){
        track.day=day
        const stage=infectionStage(track.personKey,day-1)
        track.style=pursuitStyle(track.personKey,stage)
        track.portrait=proxyPortrait(track.personKey,stage,z.attire&1023,infectedFemale(model))
      }
      if(poseLod===0&&track.lod!==0)track.detailUntil=g.time+.22
      track.lod=poseLod
      track.meshLod=lod
      matchStride(track,retain||!poseLod&&paired++<detailLimit,!poseLod,g.time)
      const motionLod=interpolate?(track.match>0?0:1):retain?1:2
      const cue=chooseCue(z,track,g.time)
      const foot=turnStep(track,z,g.time,poseLod,cue)
      const phase=z.blendPose?.stride??z.phase
      let clip=launchGait(track,z,g.time,motionLod),f=phase/TAU
      if(clip===0)f=restPhase(track,g.time)
      if(foot?.pivot){clip=foot.pivot;f=clamp((g.time-foot.at)/foot.length)}
      if(cue&&cue<reachPair){clip=cue;f=cuePhase(track,g.time)}
      if(z.press){clip=shove;f=z.press.phase}
      if(z.attack>0){clip=cue>=reachPair?cue:4;f=1-z.attack}
      if(z.stagger>.02){clip=5;f=1-clamp(z.stagger/.63)}
      if(z.vault){clip=climb;f=z.vault.progress}
      else if(z.descent){clip=climb;f=.58+.42*z.descent.progress}
      if(z.hp<=0){clip=6;f=z.fall}
      const predicted=z.predictedReaction
      const reaction=z.reaction||(predicted&&g.time-predicted.at<.36?predicted:null)
      const age=reaction?g.time-reaction.at-reaction.pause:Infinity
      const hold=age<=0&&track.last!==undefined
      if(hold){clip=track.clip;f=track.f}
      else if(reaction?.down&&z.hp>0&&age>.08){clip=6;f=clamp(age*.78)}
      else if(reaction&&(z.hp>0||age<.127)){clip=5;f=clamp(age/reaction.length)}
      if(clip===5&&!hold)f+=f*(1-f)*.566*(track.seed-.5)
      const altered=injuryClip(z,clip,g.time,phase,track.seed)
      const samples=altered?sampleCount:duration(clip)
      const key=altered?altered[1]*samples:clip>=reachPair?(f<=contact?10*f/contact:10+8*(f-contact)/(1-contact)):
        (clip<4?f%1:f)*samples
      const frame=clamp(key,0,samples-.0001)
      const slot=gaitSlot(track.style,clip)
      const start=altered?injuryRow(rows*library.length,model,altered[0]):model*rows+slotStart(slot)
      const fresh=track.last===undefined
      if(!hold){
        // Speed thresholds may change the underlying gait mid-fade
        // without changing the actual injured clip. Only hopping
        // switches between a still and travelling key in one bank.
        const planted=altered&&(altered[0]==='hopL'||altered[0]==='hopR')&&((track.clip===0)!==(clip===0))
        if(track.last!==undefined&&(track.start!==start||planted||reaction&&track.reaction!==reaction)){
          changePose(track,clip,altered,g.time)
        }
        track.reaction=reaction
        track.clip=clip;track.last=start+Math.floor(frame);track.start=start;track.f=f;track.altered=altered?.[0]
        track.fraction=interpolate?frame%1:0
        transitionPose(track,z,g.time,motionLod)
        if(!interpolate&&retain&&track.blend){
          // Keep one whole key per channel on this band.
          if(track.fromFraction>=.5)track.from++
          track.fromFraction=0
        }
      }
      const row=track.last
      const roll=reaction?(reaction.side||.36)*.116*Math.sin(Math.PI*clamp(age/.248)):0
      track.roll=roll
      if(clip===shove&&z.press){
        track.shove=(.037+z.press.reach)*z.press.drive
        track.sway=.043*Math.sin(f*TAU)
      }else track.shove=track.sway=0
      plantStep(foot,track,z,this.treads,g.space,y)
      track.live=-1
      const live=z.ragdoll?this.live.write(z):this.steps.write(g,z,track,model,y,reserved>=0,fresh)
      track.live=live
      // The fractional part encodes expression energy. Fallen bodies
      // and unbound parts retain the relaxed pose without another clock.
      const energy=z.hp<=0?0:z.attack>0?.41:z.see?.263:.149
      const gear=wornGear(g,z),garment=(gear?garments[gear]||(gear==='satchel'?-1:-2):0)+energy
      const {facade,opening,crossPose}=b.geometry.attributes
      if(live>=0){
        const recovery=z.ragdoll?.gettingUp
        const rise=recovery?clamp((z.ragdoll.age-recovery.at-.719)/.263):0
        crossPose.setXYZ(i,row,rise*rise*(3-2*rise),garment)
      }else crossPose.setXYZ(i,track.from+track.fromFraction,track.blend,garment)
      if(track.uniform===undefined||track.attire!==z.attire||track.outfit!==z.outfit){
        track.uniform=crowdRow(z,model,g.seedInt,track.personKey)
        // Rare roles have a unique cap, chest and carried kit in all three
        // atlas bands. Their nearest wardrobe preset is a generic trade.
        // Keep the bespoke rig unless an actual alternate suit was issued.
        track.specialist=Object.hasOwn(rewards,z.outfit)&&uniformFor(z.outfit)===(z.attire&1023)
        track.attire=z.attire
        track.outfit=z.outfit
      }
      crossPose.setW(i,track.uniform)
      const shape=track.frameShape
      b.geometry.attributes.bodyFrame.setXYZW(i,shape[0],shape[1],shape[2],shape[3])
      const scale=z.scale,m=this.m
      m.makeRotationY(Math.PI-z.yaw-(foot?.angle||0)+roll*1.83)
      const a=m.elements
      a[0]*=scale;a[2]*=scale;a[5]*=scale;a[8]*=scale;a[10]*=scale
      if(roll)m.multiply(this.lean.makeRotationZ(roll))
      if(track.shove||track.sway){
        m.multiply(this.lean.makeRotationX(track.shove))
        m.multiply(this.lean.makeRotationZ(track.sway))
      }
      // Pack the pose, variation and distant coverage in the unused matrix row.
      a[3]=live>=0?live:row;a[7]=live>=0?0:track.fraction
      a[11]=-(1+(z.missing||0)+track.seed*.99999)
      a[15]=crowdPresence(Math.sqrt(d),q,track.seed)
      if(cameraDistance<10&&shoulder&&z.hp>0){
        a[15]*=lensCoverage(z.p[0]-cx,z.p[1]-cz,cam.position.y-y,scale,axisX,axisZ,reach)
      }
      a[12]=z.p[0]-origin[0]+(foot?.ox||0);a[13]=y+(foot?.oy||0);a[14]=z.p[1]-origin[1]+(foot?.oz||0)
      if(gear&&garment<.5&&!costume)this.packs.add(gear,model,m,crossPose,i)
      wallContact(g,z,y,facade,opening,i)
      if(z.missing&&lod<2)this.wounds.caps(this.live,z,m,b.geometry)
      b.setMatrixAt(i,m)
      if(reserved>=0&&!track.specialist){
        let fitLod=lod
        if(!lod&&focal>0&&d>25&&!z.attack&&!z.ragdoll){
          const eye=cam.matrixWorldInverse.elements
          const depth=-(eye[2]*a[12]+eye[6]*(y+.94*scale)+eye[10]*a[14]+eye[14])
          const threshold=track.staticFace?98:78
          if(depth>(1+focal/threshold)*scale)fitLod=1
        }
        track.staticFace=fitLod>0
        this.fittings?.show(g,z,model,fitLod,b,i,m)
      }
      // These three floats bypass the ordinary instance tint in the
      // infected material. Each packed RGB integer fits exactly.
      const {skin,hair,shape:cut}=track.portrait
      b.instanceColor.setXYZ(i,skin,hair,cut)
      if(d<144&&hits<10){
        // Other actors write first. Never replace a peer, player or foot.
        const contacts=view.uniforms.soles.value
        while(hits<10&&contacts[hits].w)hits++
        if(hits<10)contacts[hits++].set(a[12],y,a[14],1)
      }
    }
    this.fittings?.prepareTurn(g,buffer,this.blends)
    if(!g.photo)this.fittings?.prepareCaster()
    for(const b of this.bands)closeGap(b)
    this.steps.finish()
    this.wounds.sync(view,g,this)
    this.packs.flush()
    this.live.flush()
    for(const b of this.bands){
      b.visible=b.count>0
      if(!b.count)continue
      uploadInstances(b.instanceMatrix,b.count)
      uploadInstances(b.instanceColor,b.count)
      uploadInstances(b.geometry.attributes.crossPose,b.count)
      uploadInstances(b.geometry.attributes.bodyFrame,b.count)
      uploadInstances(b.geometry.attributes.facade,b.count)
      uploadInstances(b.geometry.attributes.opening,b.count)
    }
  }
}
