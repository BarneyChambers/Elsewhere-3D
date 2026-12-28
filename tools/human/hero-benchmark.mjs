// Run with --expose-gc for retained heap samples. Timings are observations,
// never thresholds for assorted developer machines or CI hosts.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {cpus} from 'node:os'
import {AnimationMixer,Texture} from 'three'
import {generateAppearance,encodeAppearance,decodeAppearance} from '../../Elsewhere/characters/appearance.js'
import {HumanAvatar,createLibrary} from '../../src/human/avatar.js'
import {motionReference,geometryBytes,summary} from './benchmark.mjs'
import {visibleStorage} from './load/measure.js'

const compressed=id=>readFileSync(new URL('../../assets/human/'+id+'.bin',import.meta.url))
const bytes=id=>gunzipSync(compressed(id))
const sampleCount=32
const memory=async()=>{
  // V8 can free backing stores on the next turn after a collection.
  if(globalThis.gc)for(let i=0;i<2;i++){
    globalThis.gc()
    await new Promise(resolve=>setImmediate(resolve))
  }
  const {heapUsed,arrayBuffers}=process.memoryUsage()
  return {heapUsed,arrayBuffers}
}
const summarize=times=>Object.fromEntries(Object.entries(summary(times)).map(([name,v])=>[name,+v.toFixed(4)]))
function edits(a){
  const timings={}
  for(const [group,id] of [['style','tone'],['style','irisLeft'],['style','hairLength'],
    ['morphs','nose-scale-horiz-decr-incr'],['morphs','l-eye-scale-decr-incr'],['morphs','height']]){
    const measurements=[]
    for(let i=-4;i<sampleCount;i++){
      const v=(i+4)/(sampleCount+4)
      const p=a.person
      p[group][id]=id==='irisLeft'?Math.round(0xaabbff*v):.27+.54*v
      const t=performance.now()
      a.fit(p)
      const ms=performance.now()-t
      if(i>=0)measurements.push(ms)
      a.update(i*.12,{mood:'Smile',curl:.22})
    }
    timings[id]=summarize(measurements)
  }
  return timings
}
function builds(library,skeleton){
  const creation=[],sizes=[]
  for(let i=-3;i<sampleCount;i++){
    const code=encodeAppearance(generateAppearance(2026+i))
    const start=performance.now()
    const a=new HumanAvatar(library,skeleton).fit(decodeAppearance(code))
    if(i>=0){
      creation.push(performance.now()-start)
      sizes.push(Buffer.byteLength(code))
    }
    a.dispose()
  }
  return {buildMs:summarize(creation),encodedBytes:summary(sizes)}
}
function walk({scene,skeleton,animations},a){
  const mixer=new AnimationMixer(scene),times=[]
  mixer.clipAction(animations.find(c=>c.name==='walk')).play()
  scene.add(a.root)
  for(let i=0;i<144;i++){
    const t=performance.now()
    mixer.update(1/60)
    a.update(i/60)
    scene.updateMatrixWorld(true)
    skeleton.update()
    a.pose.skeleton.update()
    if(i>=24)times.push(performance.now()-t)
  }
  mixer.stopAllAction()
  mixer.uncacheRoot(scene)
  a.root.removeFromParent()
  return summarize(times)
}

const rig=await motionReference('hiker')
const cpu=process.cpuUsage(),before=await memory(),start=performance.now()
const library=await createLibrary(bytes,async()=>new Texture())
const decodedMs=+(performance.now()-start).toFixed(3)
const report={node:process.version,cpu:cpus()[0].model,sampleCount,explicitGC:!!globalThis.gc,decodedMs,
  gzipBytes:Object.fromEntries(['core','rig','outfit','core-adult'].map(id=>[id,compressed(id).length]))}
const p=generateAppearance(12345)
Object.assign(p.style,{hair:'short02',beard:'full',top:'shirt',outer:'jacket'})
const a=new HumanAvatar(library,rig.skeleton).fit(p)
try{
  const geometry=[]
  a.root.traverse(m=>{if(m.isMesh)geometry.push(m.geometry)})
  report.first={...visibleStorage(a.root,{tier:()=>'HM08 '+a.lod}),allocatedMeshes:geometry.length,
    bytesIncludingShared:geometry.reduce((n,g)=>n+geometryBytes(g),0)}
  report.editMs=edits(a)
  report.walkMs=walk(rig,a)
}finally{a.dispose()}
Object.assign(report,builds(library,rig.skeleton))
report.memory={before,warm:await memory()}
builds(library,rig.skeleton)
report.memory.afterRepeat=await memory()
report.cpuUs=process.cpuUsage(cpu)
library.dispose()
rig.scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
rig.skeleton.dispose()
console.log(JSON.stringify(report,null,2))
