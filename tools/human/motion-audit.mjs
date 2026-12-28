import {AnimationMixer,Texture,Vector3} from 'three'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import {generateAppearance} from '../../Elsewhere/characters/appearance.js'
import {motionClips} from '../../src/stride.js'
import {createLibrary,HumanAvatar} from '../../src/human/avatar.js'
import {motionReference,summary} from './benchmark.mjs'

const read=id=>gunzipSync(readFileSync(new URL('../../assets/human/'+id+'.bin',import.meta.url)))
// Inspect rendered indices after masking. Evaluate actual four-weight
// skinning independently from the runtime's small contact sample.
export function soleProbe(avatar){
  const samples=[]
  for(const mesh of [avatar.body,...avatar.outfit.group.children]){
    const g=mesh.geometry,p=g.attributes.position
    const used=new Set(g.index.array.subarray(0,g.drawRange.count))
    for(const i of used)if(p.getY(i)<avatar.pose.minY+avatar.pose.height*.077)samples.push({mesh,i})
  }
  const pt=new Vector3()
  return ()=>{
    let low=Infinity
    for(const {mesh,i} of samples)low=Math.min(low,mesh.getVertexPosition(i,pt).y)
    return low+avatar.root.position.y
  }
}

export const grounded=id=>!/^(Jump_|Climb|Swim_|Death|LayTo|Driving|Sitting)/.test(id)
export function clearanceTarget(pose){
  let lift=Infinity
  for(const {foot,toe} of pose.limbs){
    lift=Math.min(lift,foot.sourcePoint.y-foot.origin.y,toe.sourcePoint.y-toe.origin.y)
  }
  return lift<.012?0:lift
}

export async function auditMotion({rigs=['hiker','female-mechanic','fisherman'],only=null,samples=8}={}){
  const library=await createLibrary(read,async()=>new Texture())
  const report={rigs:{},frames:0,supportFrames:0,largestStretch:0,worst:null,invalid:0}
  const all=[],p=new Vector3(),q=new Vector3()
  const people=[['Heavy',0,1,.23,'boots'],['Civilian',.5,.44,.5,'none'],['Athlete',1,.49,1,'shoes']]
  try{
    for(const rig of rigs){
      const {scene,skeleton,animations}=await motionReference(rig)
      const {clips}=motionClips(animations,skeleton,rig,true),mixer=new AnimationMixer(scene)
      const names=(only??Object.keys(clips)).filter(id=>clips[id])
      const results=report.rigs[rig]={clips:names.length}
      for(const [profile,height,weight,muscle,feet] of people){
        const person=generateAppearance(2230721493,profile)
        Object.assign(person.morphs,{height,weight,muscle})
        Object.assign(person.style,{feet,outer:'none',top:'shirt',bottom:'pants'})
        const avatar=new HumanAvatar(library,skeleton).fit(person),probe=soleProbe(avatar)
        const {pose}=avatar,errors=[]
        try{
          for(const id of names){
            const clip=clips[id],action=mixer.clipAction(clip).play(),ground=grounded(id)
            const grip=/Climb|Pistol|Driving|Sword|Farm/.test(id)
            for(let i=0;i<samples;i++){
              const t=clip.duration*i/samples
              mixer.setTime(t)
              avatar.update(t,{ground,grip,carry:grip&&/Pistol|Sword/.test(id),dead:id==='Death01'})
              avatar.root.updateMatrixWorld(true)
              pose.skeleton.update()
              report.frames++
              if(!pose.skeleton.boneMatrices.every(Number.isFinite))report.invalid++
              for(const node of pose.nodes){
                if(!node.parent||node===pose.at.pelvis)continue
                const length=node.bone.getWorldPosition(p).distanceTo(node.parent.bone.getWorldPosition(q))
                report.largestStretch=Math.max(report.largestStretch,Math.abs(length-node.offset.length()))
              }
              if(!ground)continue
              report.supportFrames++
              const observed=probe(),expected=clearanceTarget(pose)
              const error=Math.abs(observed-expected)*1000
              if(!Number.isFinite(error))report.invalid++
              all.push(error)
              errors.push(error)
              if(!report.worst||error>report.worst.error)report.worst={rig,profile,id,i,error,observed,expected}
            }
            action.stop()
          }
        }finally{avatar.dispose()}
        results[profile]=summary(errors)
      }
      mixer.stopAllAction()
      mixer.uncacheRoot(scene)
      scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
      skeleton.dispose()
    }
  }finally{library.dispose()}
  report.contactErrorMm=summary(all)
  return report
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const report=await auditMotion()
  console.log(JSON.stringify(report,null,2))
  if(report.invalid||report.largestStretch>1e-5)process.exitCode=1
}
