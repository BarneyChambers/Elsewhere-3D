import {AnimationClip,Euler,Quaternion,QuaternionKeyframeTrack,Vector3,VectorKeyframeTrack} from 'three'
import {walkClip,previewSprint} from './walk.js'
import {garments} from './wardrobe/catalogue.js'
import {physique} from './wardrobe/physique.js'

export const travelLoops=['walk','run','Sprint_Loop','Crouch_Fwd_Loop','Running_Strafe_Left','Running_Strafe_Right','Walking_Backwards']

// The native motion ends a frame short of a full cycle. Centre the
// mismatch around the seam, applying a fraction of the missing rotation
// to each neighbouring key. Never stretch the cycle or move a marker.
export function closeLoop(clip){
  const a=new Quaternion(),b=new Quaternion(),delta=new Quaternion(),q=new Quaternion()
  for(const track of clip.tracks){
    const {times,values}=track,n=track.getValueSize(),end=values.length-n
    if(!end)continue
    const angle=n===4
    if(angle){
      a.fromArray(values).normalize();b.fromArray(values,end).normalize()
      if(a.angleTo(b)<.000001)continue
      delta.copy(b).multiply(a.invert()).normalize()
    }
    const diff=angle?null:values.slice(end).map((v,j)=>v-values[j])
    for(let i=0;i<times.length;i++){
      const phase=times[i]/clip.duration,t=1-Math.min(phase,1-phase)/.144
      if(t<=0)continue
      const weight=t*t*(3-2*t)*.5
      if(angle){
        q.fromArray(values,i*n)
        a.identity().slerp(delta,weight)
        if(phase>.5)a.invert()
        q.premultiply(a).normalize().toArray(values,i*n)
      }else for(let j=0;j<n;j++)values[i*n+j]+=diff[j]*(phase>.5?-weight:weight)
    }
  }
  return clip
}

// Match the run's shoulder roll to the sprint's toe-off, retaining the
// authored sprint legs, hip translations and full motion of the feet.
export function sprintClip(sprint,run){
  const frequencies=32
  const tracks=sprint.tracks.map(track=>{
    const name=track.name
    if(!name.endsWith('.quaternion')||!/Shoulder|Spine|Head|neck/.test(name))return track
    const wt=name.includes('Shoulder')?.84:name.startsWith('Spine')?.34:.42
    const native=run.tracks.find(t=>t.name===name)
    if(!native)return track
    const normal=native.createInterpolant(),fast=track.createInterpolant()
    const q=new Quaternion(),other=new Quaternion(),prev=new Quaternion()
    const times=[],values=[]
    for(let k=0;k<=frequencies;k++){
      const f=k/frequencies
      const forward=(f+.366-.107-.061)%1
      q.fromArray(fast.evaluate(f*sprint.duration))
      other.fromArray(normal.evaluate(forward*run.duration))
      q.slerp(other,wt).normalize()
      if(k&&q.dot(prev)<0)q.set(-q.x,-q.y,-q.z,-q.w)
      times.push(f*sprint.duration);q.toArray(values,k*4)
      prev.copy(q)
    }
    return new QuaternionKeyframeTrack(name,times,values)
  })
  return new AnimationClip('Sprint_Loop',sprint.duration,tracks)
}

// Swing in the direction of travel, independently of the forward lean and
// roll of the chest. Peaks are fractions of the native cycle, opposite the
// reaching boot. Angles are measured from the vertical in radians.
const strides={
  Crouch_Fwd_Loop:{peak:.616,gaze:.18,clearance:1.25,samples:18},
  Crouch_Idle_Loop:{peak:.13,gaze:.17,clearance:1.25,samples:14},
  walk:{peak:.73,arm:-.12,swing:.32,fore:.243,reach:.475,gaze:.167,clearance:1.04},
  run:{peak:.574,arm:-.289,swing:.579,fore:1.146,reach:.831,gaze:.224,clearance:1.5},
  Sprint_Loop:{peak:.344,arm:-.231,swing:.654,fore:1.396,reach:1.008,gaze:.18,clearance:1.62}
}

// Align each rig's arm and forearm bind axes with gravity. The shoulder,
// elbow and wrist bones all point along their own positive Y axis.
function armBind(skeleton){
  const bind={}
  for(const [i,b] of skeleton.bones.entries()){
    if(!/Arm|Hand|Head/.test(b.name))continue
    const q=new Quaternion().setFromRotationMatrix(skeleton.boneInverses[i]).invert()
    if(b.name.endsWith('Arm')){
      const from=new Vector3(0,1,0).applyQuaternion(q)
      q.premultiply(new Quaternion().setFromUnitVectors(from,new Vector3(0,-1,0)))
    }
    bind[b.name]=q
  }
  return bind
}

// Bake root-space targets back into local rotations once on load. Retain
// the hips, boots, duration and all contact markers from the source.
function strideClip(clip,bind,arms){
  const gait=strides[clip.name],walking=clip.name==='walk'
  const sprint=clip.name==='Sprint_Loop'
  const crouched=clip.name.startsWith('Crouch_'),idle=clip.name==='Crouch_Idle_Loop'
  const samples=gait.samples||32,times=new Float32Array(samples+1)
  const source={},keys={},axes={LeftArm:[],RightArm:[]}
  for(const track of clip.tracks)if(track.name.endsWith('.quaternion')){
    const joint=track.name.split('.')[0]
    if(/Hips|Spine|neck|Head|Shoulder/.test(joint))source[joint]=track.createInterpolant()
  }
  const rotate=(x,y=0,z=0)=>new Quaternion().setFromEuler(new Euler(x,y,z))
  const ahead=rotate(gait.gaze).multiply(bind.Head)
  for(let i=0;i<=samples;i++){
    const phase=i/samples,t=phase*clip.duration
    times[i]=t
    const read=b=>new Quaternion().fromArray(source[b].evaluate(t))
    const write=(b,parent,q)=>{
      const out=keys[b]??=new Float32Array(times.length*4)
      parent.clone().invert().multiply(q).normalize().toArray(out,i*4)
    }
    const pelvis=read('Hips'),spine=pelvis.clone().multiply(read('Spine02'))
    const chest=spine.clone().multiply(read('Spine01')).multiply(read('Spine'))
    const neck=chest.clone().multiply(read('neck'))
    const gaze=neck.clone().multiply(read('Head')).slerp(ahead,.81)
    const angle=(phase-gait.peak)*Math.PI*2
    if(!crouched){
      // Load the ribcage over the supporting hip. The native jog barely
      // tilts at all, while the sprint rolls almost twenty degrees. Ease
      // the difference across the pace change without rocking the gaze.
      const side=(walking?.038:sprint?-.043:.071)*Math.cos(angle+.24)
      const pitch=(walking?.018:sprint?-.062:.031)-(walking?.007:.015)*Math.cos(2*angle+.27)
      const load=rotate(pitch,0,-side)
      write('Spine02',pelvis,spine.premultiply(load))
      chest.premultiply(load);neck.premultiply(load)
    }
    write('Head',neck,gaze)
    for(const sign of [1,-1]){
      const side=sign===1?'Left':'Right'
      const shoulder=side+'Shoulder',arm=side+'Arm',fore=side+'ForeArm',hand=side+'Hand'
      const socket=chest.clone().multiply(read(shoulder))
      // Ease the shrug without losing the native shoulder counter-rotation.
      const lift=new Vector3(0,1,0).applyQuaternion(socket).y
      socket.premultiply(rotate(0,crouched?.116:0,-sign*(.76*lift+.04)))
      // Let the forearm trail the upper arm through the bottom of the
      // arc, then bring the hand inward as it rises past the belt.
      const swing=sign*Math.cos(angle),follow=sign*Math.cos(angle-(walking||crouched?.21:.27))
      const pass=walking||crouched?0:1-swing*swing
      const cross=Math.max(0,(follow+.4)/1.4)**2
      // In a low stance keep the trailing elbow beside the ribs, the
      // other palm ahead of the knee. Counter-swing with the legs and
      // let the wrist trail the elbow as it turns towards the ground.
      const lead=idle?.5-.449*sign+.04*swing:.5-.327*sign+.166*swing
      const followLead=idle?.5-.449*sign+.04*follow:.5-.327*sign+.166*follow
      const width=crouched?.243-.064*lead:(walking?.228:.18)+(sprint?.085:.025)*Math.max(0,-swing)
      const reach=crouched?.192-.573*followLead:.137+(sprint?.066:0)*Math.max(0,-follow)-(walking?.29:.6)*cross
      const liftArm=crouched?.844-.955*lead:-gait.arm-gait.swing*swing+.104*pass
      const liftFore=crouched?-1.02-.949*followLead:-gait.fore-gait.reach*follow+.074*pass
      const upper=rotate(liftArm,0,sign*width).multiply(bind[arm])
      const lower=rotate(liftFore,0,sign*reach)
      const drop=crouched?.064+.346*followLead:-.04
      const palm=lower.clone().multiply(rotate(drop+.068*sign*Math.sin(angle),-sign*(crouched?.64:.205),-sign*.19)).multiply(bind[hand])
      lower.multiply(bind[fore])
      axes[arm].push(new Vector3(0,0,sign).applyQuaternion(socket.clone().invert()))
      write(shoulder,chest,socket)
      write(arm,socket,upper)
      write(fore,upper,lower)
      write(hand,lower,palm)
    }
  }
  for(const joint in axes){
    arms.push({gain:gait.clearance,axes:axes[joint],keys:keys[joint],base:keys[joint].slice()})
  }
  const tracks=clip.tracks.map(t=>{
    const out=keys[t.name.split('.')[0]]
    return out&&t.name.endsWith('.quaternion')?new QuaternionKeyframeTrack(t.name,times,out):t
  })
  return new AnimationClip(clip.name,clip.duration,tracks)
}

// Use the same closed loops in the studio and in play. Keep the imported
// glTF tracks independent of the active survivor and any later refit.
export function motionClips(animations,skeleton,name,preview=false){
  const clips=Object.fromEntries(animations.map(a=>[a.name,a]))
  const arms=[],bind=armBind(skeleton)
  const poses=preview?['walk','Sprint_Loop']:Object.keys(strides)
  for(const key of preview?[...poses,'run']:[...travelLoops,'Crouch_Idle_Loop'])clips[key]=closeLoop(clips[key].clone())
  clips.walk=walkClip(clips.walk,skeleton,preview)
  clips.Sprint_Loop=sprintClip(clips.Sprint_Loop,clips.run)
  if(preview)clips.Sprint_Loop=previewSprint(clips.Sprint_Loop,skeleton)
  for(const key of poses)clips[key]=strideClip(clips[key],bind,arms)
  clips.Idle_Talking_Loop=talkingClip(clips.Idle_Talking_Loop,skeleton)
  clips.Standing=standingClip(clips.Idle_Loop,skeleton,name,clips.Idle_Talking_Loop)
  const q=new Quaternion(),offset=new Quaternion()
  let last
  const fit=(state,traits)=>{
    const spread=clips.Standing.fit(state,traits)
    if(spread===last)return
    last=spread
    // The shorter mechanic's arms sweep closer to the tool belt. Widen
    // the original arc around the body's forward axis in shoulder space.
    for(const {gain,axes,keys,base} of arms){
      const angle=spread*(name==='female-mechanic'?1.92:gain)
      for(let i=0;i<axes.length;i++){
        offset.setFromAxisAngle(axes[i],angle)
        q.fromArray(base,i*4).premultiply(offset).toArray(keys,i*4)
      }
    }
  }
  return {clips,fit}
}

// Keep the gesture intact, but raise the forearms above the belt. Only
// the two upper arm tracks need private keys. Always refit from the source.
function talkingClip(source,skeleton){
  const arms=[]
  const tracks=source.tracks.map(track=>{
    const match=/^(Left|Right)Arm\.quaternion$/.exec(track.name)
    if(!match)return track
    const index=skeleton.bones.indexOf(skeleton.getBoneByName(match[1]+'Shoulder'))
    const local=skeleton.boneInverses[index],copy=track.clone()
    arms.push({base:track.values,keys:copy.values,
      wide:new Vector3(0,0,match[1]==='Left'?1:-1).transformDirection(local),
      lift:new Vector3(1,0,0).transformDirection(local)})
    return copy
  })
  const clip=new AnimationClip(source.name,source.duration,tracks)
  const q=new Quaternion(),offset=new Quaternion()
  let last=0
  clip.fit=(pouches,fat)=>{
    const angle=pouches?.1+.219*fat:0
    if(angle===last)return
    last=angle
    for(const {base,keys,wide,lift} of arms){
      if(!pouches){keys.set(base);continue}
      offset.setFromAxisAngle(wide,.23+.046*fat)
      offset.premultiply(q.setFromAxisAngle(lift,-angle))
      for(let i=0;i<base.length;i+=4)q.fromArray(base,i).premultiply(offset).normalize().toArray(keys,i)
    }
  }
  return clip
}

// Bake a quiet standing loop once when the rig loads. Work in bind space
// so the two clavicles and the three different arm and shin lengths can
// share a silhouette. The imported action stance remains available on stairs.
export function standingClip(idle,skeleton,name,talk){
  const bind={},point={}
  for(const [i,b] of skeleton.bones.entries()){
    const m=skeleton.boneInverses[i].clone().invert()
    bind[b.name]=new Quaternion().setFromRotationMatrix(m)
    point[b.name]=new Vector3().setFromMatrixPosition(m)
  }
  const rotate=(x,y=0,z=0)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))
  const aim=(a,b,x,z)=>new Quaternion().setFromUnitVectors(
    point[b].clone().sub(point[a]).normalize(),new Vector3(x,-1,z).normalize())
  const drop=(a,b)=>point[a].clone().sub(point[b]).applyQuaternion(offset[a]).y
  const offset={
    Hips:rotate(0,-.081,-.015),Spine02:rotate(.013,-.048,-.018),Spine01:rotate(.054,.003,-.034),
    Spine:rotate(.135,.026,-.037),neck:rotate(.153,.014,-.02),Head:rotate(.086)
  }
  const hips=point.Hips.clone(),ankles=[]
  hips.x-=.018
  hips.y=Infinity
  for(const sign of [1,-1]){
    const s=sign===1?'Left':'Right'
    const thigh=s+'UpLeg',shin=s+'Leg',foot=s+'Foot'
    // Left boot just ahead, right leg bearing more of the weight.
    offset[thigh]=aim(thigh,shin,sign*.048,.067+sign*.093)
    offset[shin]=aim(shin,foot,sign*.06,-.103+sign*.036)
    offset[foot]=offset[s+'ToeBase']=rotate(0,sign*.179-.066)
    // A yawed sole stays flat. Use the shorter reach for the pelvis,
    // leaving the live foot solver a little room to follow the ground.
    const sole=point[foot].y+.006
    hips.y=Math.min(hips.y,sole+drop('Hips',thigh)+drop(thigh,shin)+drop(shin,foot))
    // A survivor may already be running on its first drawn frame.
    // Retain the relaxed ankle targets even if no idle pose was sampled.
    const ankle=hips.clone()
    for(const [a,b] of [['Hips',thigh],[thigh,shin],[shin,foot]])
      ankle.add(point[b].clone().sub(point[a]).applyQuaternion(offset[a]))
    ankles.push({x:ankle.x,z:ankle.z})
    const arm=s+'Arm',fore=s+'ForeArm',hand=s+'Hand'
    // Let the upper arms hang from the clavicles. The elbows stay clear
    // of the ribcage but the forearms fall back towards the pockets.
    // The forward hand rests a little higher than the trailing one.
    offset[s+'Shoulder']=rotate(.094,-.066-.037*sign,(name==='fisherman'?.022:.04)-sign*.204)
    offset[arm]=aim(arm,fore,sign*(sign>0?.256:.199),sign>0?-.07:-.082)
    offset[fore]=aim(fore,hand,sign>0?.033:-.12,sign>0?.187:.162)
    offset[hand]=rotate(-.17-.115*sign,-sign*(.34+.127*sign),-sign*.053)
  }
  // The source packs two chest rises into 2.5 seconds. Spread them over
  // 7.5 seconds. Scale a copy so the rig's other actions keep their timing.
  const pace=3
  const q=new Quaternion(),first=new Quaternion(),identity=new Quaternion()
  const tracks=idle.tracks.map(track=>{
    const {name,times,values}=track
    if(name==='Hips.position')return new VectorKeyframeTrack(name,[0],hips.toArray())
    const joint=name.split('.')[0],parent=skeleton.getBoneByName(joint).parent.name
    const rest=offset[joint].clone().multiply(bind[joint])
    if(bind[parent])rest.premultiply(bind[parent].clone().invert().multiply(offset[parent].clone().invert()))
    // Keep the breathing, collar lift and small counter-motion of the
    // wrists. Neither the hips nor the boots move under the studio mixer.
    if(/Hips|Leg|Foot|Toe|Hand/.test(joint))return new QuaternionKeyframeTrack(name,[0],rest.toArray())
    const gain=/Arm/.test(joint)?.28:.62
    const out=new Float32Array(values.length)
    first.fromArray(values).invert()
    for(let i=0;i<values.length;i+=4){
      q.fromArray(values,i).premultiply(first)
      q.slerp(identity,1-gain).premultiply(rest).normalize().toArray(out,i)
    }
    return new QuaternionKeyframeTrack(name,times.map(t=>pace*t),out)
  })
  const clip=closeLoop(new AnimationClip('Standing',pace*idle.duration,tracks))
  clip.ankles=ankles
  const arms=['Left','Right'].map((s,i)=>{
    const shoulder=s+'Shoulder'
    const local=offset[shoulder].clone().multiply(bind[shoulder]).invert()
    const axis=new Vector3(0,0,i?-1:1).applyQuaternion(local)
    const back=new Vector3(1,0,0).applyQuaternion(local)
    const track=tracks.find(t=>t.name===s+'Arm.quaternion')
    const gravity=offset[s+'Arm'].clone().multiply(bind[s+'Arm']).invert()
    const elbow=offset[s+'ForeArm'].clone().multiply(bind[s+'ForeArm']).invert()
    return {axis,back,track,base:track.values.slice(),
      swing:new Vector3(1,0,0).applyQuaternion(gravity),bend:new Vector3(1,0,0).applyQuaternion(elbow)}
  })
  const female=name==='female-mechanic'
  let tools
  clip.trail=(limbs,weight,push,turn)=>{
    for(let i=0;i<2;i++){
      const {upper,hand}=limbs[i],{swing,bend}=arms[i]
      const lag=(.147*push+(i?-1:1)*.407*turn)*weight*(tools?.57:1)
      upper.rotateOnAxis(swing,lag)
      hand.parent.rotateOnAxis(bend,-.347*lag)
      hand.rotateZ((i?1:-1)*.53*lag)
    }
  }
  // The weight-bearing side settles first. Allow the loose wrist to
  // follow a fraction of a beat behind the elbow as the hips change side.
  clip.settle=(limbs,weight,bias,t,breath)=>{
    if(!weight)return
    const room=tools?.47:1
    for(let i=0;i<2;i++){
      const {upper,hand}=limbs[i],{swing,bend,axis}=arms[i]
      const side=i?-1:1,load=bias*side
      const drift=Math.sin(.957*t+i*2.72)
      const inhale=Math.sin(breath-.23*i)
      upper.parent.rotateOnAxis(axis,weight*room*(.033*inhale-.041*load+.019*drift))
      upper.rotateOnAxis(swing,weight*room*(.046*load+.069*drift+.026*inhale))
      hand.parent.rotateOnAxis(bend,-weight*room*(.02-.024*load+.036*Math.sin(.957*t+i*2.72-.34)+.051*inhale))
      hand.rotateY(weight*side*(.165*drift-.104*load))
    }
  }
  // The forearms fold around the pouches. Start wide, bending the
  // elbows first, then tuck them in as the hands cross the chest.
  const hinge=new Vector3()
  clip.clearPouches=(limbs,weight)=>{
    if(!tools)return
    const arc=4*weight*(1-weight)
    for(let i=0;i<2;i++){
      const {axis,back}=arms[i],upper=limbs[i].upper.quaternion
      first.setFromAxisAngle(axis,arc*(1-weight)*.45)
      first.premultiply(q.setFromAxisAngle(back,-arc*(.29+.115*weight*weight)))
      upper.premultiply(first)
      // Rotate the forearm in the same plane as its moving shoulder.
      hinge.copy(back).applyQuaternion(q.copy(upper).invert())
      q.setFromAxisAngle(hinge,-arc*(1.58-weight)*1.25)
      limbs[i].hand.parent.quaternion.premultiply(q)
    }
  }
  // Always restart from the original keys on a refit, preserving mixer time.
  clip.fit=({seed,items},traits)=>{
    const {arm,hip,belt,fat}=physique(seed,female,traits)
    const pouches=items.some(i=>i.id==='toolRig')
    const width=.2*(hip-1)+.15*(belt-1)+.097*(arm-1)
    const bulk=items.some(i=>i.id==='raincoat')?.054:0
    const room=Math.max(-.062,width*(female?.64:1))+bulk
    // The pockets follow the outer hip. Rest the thumbs just behind them
    // and allow the longer sleeves room to pass the tools during a stride.
    const hipRoom=(female?.063:.154)+(hip>1?.48:.35)*(hip-1)
    // A padded sleeve needs extra room at the pouch mouth on a turn.
    const layered=pouches&&female&&items.some(i=>i.id==='parka'||i.id==='raincoat'||garments[i.id]?.slot==='gloves')
    const spread=pouches?Math.max(room,.018,hipRoom)+(layered?.04:0):room
    const stride=pouches&&!female?spread*1.5:spread
    talk?.fit(pouches,fat)
    tools=pouches
    // Allow for the weight transfer and chest turn when listening at rest.
    const behind=female&&pouches&&!layered?1-fat:0
    const rest=spread+(pouches?female?.15+.099*fat:.11+.023*fat:0)
    // At rest the thumbs pass the sides of the coat. Open each arm
    // independently when only one hand is padded. The tool belt and
    // the coat occupy the same space, so take their outermost edge.
    const coat=items.some(i=>i.id==='parka')?.052:0
    const ammo=items.some(i=>i.id==='ammoBelt')?(female?.103:.031):0
    for(const arm of arms){
      const {axis,back,track,base}=arm
      const left=track.name.startsWith('Left')
      const glove=items.find(i=>garments[i.id]?.slot==='gloves'&&i.side!==(left?'right':'left'))
      const pad=glove?.id==='boxingGloves'?.111:glove?.id==='mittens'?.063:0
      const lift=pouches?.067+(left?.079:.046)*behind:0
      const angle=Math.max(rest+(left?.012:-.045)*behind,room+coat+ammo+pad)
      if(angle===arm.angle&&lift===arm.lift)continue
      arm.angle=angle;arm.lift=lift
      first.setFromAxisAngle(axis,angle)
      if(lift)first.premultiply(q.setFromAxisAngle(back,lift))
      for(let i=0;i<base.length;i+=4)q.fromArray(base,i).premultiply(first).toArray(track.values,i)
    }
    return stride
  }
  return clip
}
