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
  Crouch_Fwd_Loop:{peak:.13,arm:.15,swing:.21,fore:1.53,reach:.09,gaze:.18,clearance:1.25,samples:18},
  Crouch_Idle_Loop:{peak:.13,arm:.14,swing:.027,fore:1.57,reach:.042,gaze:.17,clearance:1.25,samples:14},
  walk:{peak:.73,arm:-.106,swing:.32,fore:.274,reach:.475,gaze:.167,clearance:1.04},
  run:{peak:.59,arm:-.23,swing:.57,fore:1.20,reach:.79,gaze:.224,clearance:1.5},
  Sprint_Loop:{peak:.39,arm:-.164,swing:.676,fore:1.44,reach:.98,gaze:.18,clearance:1.62}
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
// the spine, hips, boots, duration and all contact markers from the source.
function strideClip(clip,bind,arms){
  const gait=strides[clip.name],walking=clip.name==='walk'
  const sprint=clip.name==='Sprint_Loop'
  const crouched=clip.name.startsWith('Crouch_')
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
    const chest=read('Hips').multiply(read('Spine02')).multiply(read('Spine01')).multiply(read('Spine'))
    const neck=chest.clone().multiply(read('neck'))
    write('Head',neck,neck.clone().multiply(read('Head')).slerp(ahead,.81))
    const angle=(phase-gait.peak)*Math.PI*2
    for(const sign of [1,-1]){
      const side=sign===1?'Left':'Right'
      const shoulder=side+'Shoulder',arm=side+'Arm',fore=side+'ForeArm',hand=side+'Hand'
      const socket=chest.clone().multiply(read(shoulder))
      // Ease the shrug without losing the native shoulder counter-rotation.
      const lift=new Vector3(0,1,0).applyQuaternion(socket).y
      socket.premultiply(rotate(0,0,-sign*(.76*lift+.04)))
      // Let the forearm trail the upper arm through the bottom of the
      // arc, then bring the hand inward as it rises past the belt.
      const swing=sign*Math.cos(angle),follow=sign*Math.cos(angle-.21)
      const cross=Math.max(0,(follow+.4)/1.4)**2
      // Low hands counterbalance the bent trunk. Keep the elbows
      // out and the wrists ahead of a rising knee on both half steps.
      const width=crouched?.31+.07*swing:(walking?.228:.18)+(sprint?.085:.025)*Math.max(0,-swing)
      const reach=crouched?.076:.137+(sprint?.066:0)*Math.max(0,-follow)-(walking?.29:.6)*cross
      // The right knee stays tucked high in the resting crouch.
      // Let the free arm settle below the one guarding that knee.
      const relax=clip.name==='Crouch_Idle_Loop'&&sign===1
      const upper=rotate(-gait.arm-gait.swing*swing+(relax?.10:0),0,sign*width).multiply(bind[arm])
      const lower=rotate(-gait.fore-gait.reach*follow+(relax?.19:0),0,sign*reach)
      const palm=lower.clone().multiply(rotate(-.04+.068*sign*Math.sin(angle),-sign*.205,-sign*.19)).multiply(bind[hand])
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
    Hips:rotate(0,-.055),Spine02:rotate(.015,-.04),Spine01:rotate(.047,-.03),
    Spine:rotate(.111,-.02),neck:rotate(.142),Head:rotate(.086)
  }
  const hips=point.Hips.clone()
  hips.x-=.009
  hips.y=Infinity
  for(const sign of [1,-1]){
    const s=sign===1?'Left':'Right'
    const thigh=s+'UpLeg',shin=s+'Leg',foot=s+'Foot'
    // Left boot just ahead, right leg bearing more of the weight.
    offset[thigh]=aim(thigh,shin,sign*.029,.064+sign*.05)
    offset[shin]=aim(shin,foot,sign*.049,-.085+sign*.04)
    offset[foot]=offset[s+'ToeBase']=rotate(0,sign*.162-.038)
    // A yawed sole stays flat. Use the shorter reach for the pelvis,
    // leaving the live foot solver a little room to follow the ground.
    const sole=point[foot].y+.006
    hips.y=Math.min(hips.y,sole+drop('Hips',thigh)+drop(thigh,shin)+drop(shin,foot))
    const arm=s+'Arm',fore=s+'ForeArm',hand=s+'Hand'
    offset[s+'Shoulder']=rotate(.06,-.04,-sign*.064)
    offset[arm]=aim(arm,fore,sign*.195,-.118+.026*sign)
    offset[fore]=aim(fore,hand,sign*.128,.171+.047*sign)
    offset[hand]=rotate(-.141,-sign*.205,-sign*.207)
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
  const arms=['Left','Right'].map((s,i)=>{
    const shoulder=s+'Shoulder'
    const local=offset[shoulder].clone().multiply(bind[shoulder]).invert()
    const axis=new Vector3(0,0,i?-1:1).applyQuaternion(local)
    const back=new Vector3(1,0,0).applyQuaternion(local)
    const track=tracks.find(t=>t.name===s+'Arm.quaternion')
    return {axis,back,track,base:track.values.slice()}
  })
  const female=name==='female-mechanic'
  let last,tools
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
    if(spread===last&&tools===pouches)return stride
    last=spread;tools=pouches
    // Allow for the weight transfer and chest turn when listening at rest.
    const rest=spread+(pouches?(female?.146:.102):0)
    for(const {axis,back,track,base} of arms){
      first.setFromAxisAngle(axis,rest)
      if(pouches)first.premultiply(q.setFromAxisAngle(back,.067))
      for(let i=0;i<base.length;i+=4)q.fromArray(base,i).premultiply(first).toArray(track.values,i)
    }
    return stride
  }
  return clip
}
