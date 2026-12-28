// Offline CPU measurements. No GPU, display refresh or network is simulated.
import {NodeIO} from '@gltf-transform/core'
import {AnimationMixer} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {cpus} from 'node:os'
import {outfitMesh} from '../../src/wardrobe/outfit-mesh.js'
import {generateDNA} from '../../src/wardrobe/dna.js'
import {identity} from '../../src/wardrobe/identity.js'

export async function motionReference(name='hiker'){
  const io=new NodeIO()
  const doc=await io.read(fileURLToPath(new URL('../../assets/characters/'+name+'.glb',import.meta.url)))
  for(const texture of doc.getRoot().listTextures())texture.dispose()
  const glb=await io.writeBinary(doc)
  const {scene,animations}=await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer,'')
  scene.updateMatrixWorld(true)
  const mesh=scene.getObjectByProperty('isSkinnedMesh',true)
  return {scene,mesh,animations,skeleton:mesh.skeleton}
}
export function geometryBytes(g){
  const arrays=new Set([g.index,...Object.values(g.attributes)].filter(Boolean).map(a=>a.array))
  return [...arrays].reduce((n,a)=>n+a.byteLength,0)
}
export function summary(elapsed){
  const ordered=elapsed.slice().sort((a,b)=>a-b)
  const at=p=>ordered[Math.ceil(p*ordered.length)-1]
  return {median:at(.5),p95:at(.95),max:at(1)}
}
export async function measureWardrobe(samples=25){
  const rig='hiker',start=performance.now()
  const {scene,skeleton,animations}=await motionReference(rig)
  const loaded=performance.now(),times=[]
  let triangles,buffers,identityBytes
  for(let i=-2;i<samples;i++){
    const code=generateDNA(i+2026),t=performance.now()
    const {state,traits}=identity(code)
    const geometry=outfitMesh(skeleton,0,state,{skinned:true,hero:true,traits})
    if(i>=0)times.push(performance.now()-t)
    if(!i){
      triangles=geometry.index.count/3
      buffers=geometryBytes(geometry)
      identityBytes=Buffer.byteLength(code)
    }
    geometry.dispose()
  }
  const mixer=new AnimationMixer(scene)
  mixer.clipAction(animations.find(c=>c.name==='walk')).play()
  const before=performance.now()
  for(let i=0;i<120;i++){
    mixer.update(1/60)
    scene.updateMatrixWorld(true)
    skeleton.update()
  }
  const animationMs=(performance.now()-before)/120
  mixer.stopAllAction()
  mixer.uncacheRoot(scene)
  scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
  skeleton.dispose()
  return {rig,samples,referenceLoadMs:loaded-start,triangles,buffers,identityBytes,
    clips:animations.length,buildMs:summary(times),animationMs}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const cpu=process.cpuUsage(),heap=process.memoryUsage().heapUsed
  const baseline=await measureWardrobe()
  console.log(JSON.stringify({cpu:cpus()[0].model,node:process.version,baseline,
    cpuUs:process.cpuUsage(cpu),heapDelta:process.memoryUsage().heapUsed-heap},null,2))
}
