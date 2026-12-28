import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {AnimationMixer,Texture,Vector3} from 'three'
import {generateAppearance} from '../../Elsewhere/characters/appearance.js'
import {createLibrary,HumanAvatar} from '../../src/human/avatar.js'
import {fitTissue} from '../../src/human/tissue.js'
import {motionReference,summary} from './benchmark.mjs'

// Track a ring of real skin vertices selected once in bind space. Measure
// the RMS distance in the posed joint's bisector plane after GPU-equivalent
// four-weight skinning. This is a local proxy, not the volume of a solid.
function ring(avatar,a,b,c,radius){
  const axis=new Vector3(),v=new Vector3(),centre=b.bind,ids=[]
  function plane(key){
    axis.subVectors(b[key],a[key]).normalize()
    axis.add(v.subVectors(c[key],b[key]).normalize()).normalize()
  }
  plane('bind')
  const {vertex}=avatar.library.core
  for(const i of avatar.tissue.layers[0].vertices){
    v.fromArray(avatar.morph.positions,3*vertex[i]).sub(centre)
    if(Math.abs(v.dot(axis))<.023&&v.length()<radius)ids.push(i)
  }
  return ()=>{
    plane('point')
    let sum=0
    for(const id of ids){
      avatar.body.getVertexPosition(id,v)
      v.sub(b.point)
      sum+=v.lengthSq()-v.dot(axis)**2
    }
    return Math.sqrt(sum/ids.length)*1000
  }
}

export function jointRadii(avatar){
  const {limbs}=avatar.pose
  const rings=[...limbs.map(l=>ring(avatar,l.arm,l.fore,l.hand,.077)),
    ...limbs.map(l=>ring(avatar,l.thigh,l.calf,l.foot,.118))]
  return ()=>{
    avatar.root.updateMatrixWorld(true)
    avatar.pose.skeleton.update()
    return rings.map(r=>+r().toFixed(2))
  }
}

export async function tissueAudit(){
  const read=id=>gunzipSync(readFileSync(new URL('../../assets/human/'+id+'.bin',import.meta.url)))
  const pack=await createLibrary(read,async()=>new Texture())
  const {scene,skeleton,animations}=await motionReference()
  const avatar=new HumanAvatar(pack,skeleton)
  const mixer=new AnimationMixer(scene)
  try{
    const person=generateAppearance(3221,'Athlete')
    Object.assign(person.style,{outer:'none',top:'longshirt',bottom:'pants'})
    avatar.fit(person)
    const tissue=avatar.tissue
    const radii=jointRadii(avatar)
    avatar.pose.follow({neutral:true})
    const rest=radii(),poses=[]
    for(const name of ['Crouch_Idle_Loop','Punch_Jab']){
      const action=mixer.clipAction(animations.find(c=>c.name===name)).play()
      mixer.update(.08)
      scene.updateMatrixWorld(true)
      avatar.pose.follow()
      tissue.update(1,{neutral:true})
      const before=radii()
      tissue.update(1,{dead:true})
      const corrected=radii()
      poses.push({name,before,corrected})
      action.stop()
    }
    const layers=tissue.layers.map(({mesh,vertices,rows,drivers,ranges})=>({
      mesh:mesh.name,vertices:vertices.length,fieldBytes:vertices.byteLength+rows.byteLength+drivers.byteLength,
      uploadBytes:ranges.reduce((n,r)=>n+8*r.count,0)
    }))
    const fit=[],reuse=[],update=[]
    tissue.update(1,{neutral:true})
    for(let i=0;i<9;i++){
      avatar.tissue=null
      const start=performance.now()
      avatar.tissue=fitTissue(avatar)
      fit.push(performance.now()-start)
      const cached=performance.now()
      avatar.tissue=fitTissue(avatar)
      reuse.push(performance.now()-cached)
    }
    mixer.clipAction(animations.find(c=>c.name==='Sprint_Loop')).play()
    for(let i=-12;i<120;i++){
      mixer.update(1/60)
      scene.updateMatrixWorld(true)
      avatar.pose.follow()
      for(const {mesh} of avatar.tissue.layers){
        mesh.geometry.attributes.position.clearUpdateRanges()
        mesh.geometry.attributes.normal.clearUpdateRanges()
      }
      const start=performance.now()
      avatar.tissue.update((i+12)/60,{exertion:1})
      if(i>=0)update.push(performance.now()-start)
    }
    return {node:process.version,units:'mm',order:['left elbow','right elbow','left knee','right knee'],
      rest,poses,layers,fitMs:summary(fit),reuseMs:summary(reuse),updateMs:summary(update)}
  }finally{
    mixer.stopAllAction()
    mixer.uncacheRoot(scene)
    avatar.dispose()
    pack.dispose()
  }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  console.log(JSON.stringify(await tissueAudit(),null,2))
