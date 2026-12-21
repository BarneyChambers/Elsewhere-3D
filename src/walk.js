import {AnimationClip,Quaternion,Vector3} from 'three'

// The imported walk holds the heel up and the toe bent back even at
// midstance. Use each boot's own planted key as its neutral orientation.
// Bake only the affected tracks once, before binding the mixer.
export function walkClip(walk,skeleton,preview=false){
  const tracks=Object.fromEntries(walk.tracks.map(t=>[t.name,t]))
  const edit=name=>(tracks[name]=tracks[name].clone())
  const bind=name=>skeleton.boneInverses[skeleton.bones.indexOf(skeleton.getBoneByName(name))].clone().invert()
  const pelvis=tracks['Hips.quaternion'].createInterpolant()
  const hips=preview&&edit('Hips.position')
  const rest=new Quaternion(),shin=new Quaternion(),q=new Quaternion(),joint=new Quaternion()
  const offset=new Vector3(),v=new Vector3()
  for(const side of ['Left','Right']){
    const boot=side+'Foot',toe=side+'ToeBase',stance=side==='Left'?walk.duration*.5:0
    const axis=bind(boot),flat=new Quaternion().setFromRotationMatrix(axis)
    const localToe=new Quaternion().setFromRotationMatrix(axis.clone().invert().multiply(bind(toe)))
    const chain=[side+'UpLeg',side+'Leg',boot].map(name=>({
      position:hips&&tracks[name+'.position'].createInterpolant(),
      rotation:tracks[name+'.quaternion'].createInterpolant()
    }))
    // Sample the leg without posing the live skeleton. For a flat sole
    // the foot's world rotation must equal its bind rotation.
    function ankle(time){
      offset.set(0,0,0)
      q.fromArray(pelvis.evaluate(time))
      for(const bone of chain){
        if(hips)offset.add(v.fromArray(bone.position.evaluate(time)).applyQuaternion(q))
        shin.copy(q)
        q.multiply(joint.fromArray(bone.rotation.evaluate(time)))
      }
      return q
    }
    const level=ankle(stance).clone().invert()
    const roll=time=>ankle(time).multiply(level).slerp(rest,.22)
    const foot=edit(boot+'.quaternion')
    for(const [i,time] of foot.times.entries()){
      const tilt=roll(time)
      shin.invert().multiply(tilt).multiply(flat).normalize().toArray(foot.values,4*i)
    }
    // Leave some flex at push-off, with the toe moving relative to
    // the boot so it follows the heel through the passing swing.
    const tip=edit(toe+'.quaternion')
    const neutral=new Quaternion().fromArray(tip.createInterpolant().evaluate(stance)).invert()
    for(let i=0;i<tip.values.length;i+=4){
      q.fromArray(tip.values,i).multiply(neutral).slerp(rest,.44)
        .multiply(localToe).normalize().toArray(tip.values,i)
    }
    // Gameplay has terrain contact. Studio needs the lower of the
    // two soles on a level floor. Project the heel and ball from the
    // ankle at each pelvis key without changing horizontal travel.
    if(hips){
      const height=axis.elements[13]
      for(const [i,time] of hips.times.entries()){
        const tilt=roll(time)
        const up=v.set(0,1,0).applyQuaternion(tilt.invert())
        const low=offset.y-height*up.y+Math.min(-.09*up.z,.115*up.z)
        const y=3*i+1
        hips.values[y]=side==='Left'?-low:Math.max(-low,hips.values[y])
      }
    }
  }
  return new AnimationClip(walk.name,walk.duration,Object.values(tracks))
}
