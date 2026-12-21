import {AnimationClip,Euler,Quaternion,QuaternionKeyframeTrack,Vector3,VectorKeyframeTrack} from 'three'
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

// The native run carries a relaxed shoulder and a compact arm swing. Match
// its reach to the sprint's toe-off, retaining the authored sprint legs,
// hip translations and full motion of the original feet. Sample once per rig.
export function sprintClip(sprint,run){
  const frequencies=32
  const tracks=sprint.tracks.map(track=>{
    const name=track.name
    if(!name.endsWith('.quaternion')||!/Shoulder|Arm|Hand|Spine|Head|neck/.test(name))return track
    const arm=/Shoulder|Arm|Hand/.test(name)
    const wt=arm?.84:name.startsWith('Spine')?.34:.42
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

// Bake a quiet standing loop once when the rig loads. Work in bind space
// so the two clavicles and the three different arm and shin lengths can
// share a silhouette. The imported action stance remains available on stairs.
export function standingClip(idle,skeleton,name){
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
    const axis=new Vector3(0,0,i?-1:1).applyQuaternion(offset[shoulder].clone().multiply(bind[shoulder]).invert())
    const track=tracks.find(t=>t.name===s+'Arm.quaternion')
    return {axis,track,base:track.values.slice()}
  })
  // Edit only the standing keys on a refit. Restart from the original
  // shoulder angles on every edit without seeking or rebinding the mixer.
  clip.fit=({seed,items},traits)=>{
    const {arm,hip,belt}=physique(seed,name==='female-mechanic',traits)
    const bulk=items.some(i=>i.id==='raincoat')?.054:items.some(i=>i.id==='toolRig')?.042:0
    const width=.2*(hip-1)+.15*(belt-1)+.097*(arm-1)
    const spread=Math.max(-.062,width*(name==='female-mechanic'?.64:1))+bulk
    for(const {axis,track,base} of arms){
      first.setFromAxisAngle(axis,spread)
      for(let i=0;i<base.length;i+=4)q.fromArray(base,i).premultiply(first).toArray(track.values,i)
    }
  }
  return clip
}
