import {AnimationClip,Quaternion,QuaternionKeyframeTrack} from 'three'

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

