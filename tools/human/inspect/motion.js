import {AnimationClip,AnimationMixer,Bone,Group,Matrix4,Skeleton} from 'three'

// Only motion data enters the inspector. Keep the exact bind inverses, even
// when the GLB stores a first frame different from its rest configuration.
export function motionData({skeleton,animations}){
  const {bones,boneInverses}=skeleton
  return {
    bones:bones.map((b,i)=>({name:b.name,parent:bones.indexOf(b.parent),position:b.position.toArray(),
      quaternion:b.quaternion.toArray(),scale:b.scale.toArray(),inverse:boneInverses[i].toArray()})),
    // AnimationMixer keys actions by UUID. Replace loader randomness with
    // stable local IDs so rebuilding the same source yields identical bytes.
    clips:animations.map((c,i)=>({...c.toJSON(),uuid:'hm08-motion-'+i}))
  }
}

export function motionPlayer(data){
  const root=new Group()
  const bones=data.bones.map(b=>{
    const bone=new Bone()
    bone.name=b.name
    bone.position.fromArray(b.position)
    bone.quaternion.fromArray(b.quaternion)
    bone.scale.fromArray(b.scale)
    return bone
  })
  data.bones.forEach(({parent},i)=>(bones[parent]??root).add(bones[i]))
  const skeleton=new Skeleton(bones,data.bones.map(b=>new Matrix4().fromArray(b.inverse)))
  const clips=new Map(data.clips.map(data=>[data.name,AnimationClip.parse(data)]))
  const mixer=new AnimationMixer(root)
  let current
  return {
    skeleton,clips,
    sample(name,phase){
      const clip=clips.get(name)
      if(clip!==current){
        mixer.stopAllAction()
        if(clip)mixer.clipAction(clip).reset().play()
        current=clip
      }
      if(clip)mixer.setTime(Math.min(.999999,Math.max(0,phase))*clip.duration)
      return !!clip
    },
    dispose(){
      mixer.stopAllAction()
      mixer.uncacheRoot(root)
      skeleton.dispose()
    }
  }
}
