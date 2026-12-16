import {AnimationClip,Quaternion,QuaternionKeyframeTrack} from 'three'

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

