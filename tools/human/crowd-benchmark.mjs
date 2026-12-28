import {readFileSync} from 'node:fs'
import {cpus} from 'node:os'
import {pathToFileURL} from 'node:url'
import {gunzipSync,gzipSync} from 'node:zlib'
import {PerspectiveCamera,Scene,ShaderMaterial,Texture,Vector4} from 'three'
import {Crowd,library as names} from '../../src/crowd.js'
import {infected,MAX_INFECTED} from '../../src/horde.js'
import {createLibrary} from '../../src/human/avatar.js'
import {createMorph} from '../../src/human/core.js'
import {CrowdHumans} from '../../src/human/crowd.js'
import {attireCode} from '../../src/wardrobe/encounters.js'
import {world} from '../../tests/fixture.mjs'
import {summary} from './benchmark.mjs'

const read=file=>readFileSync(new URL('../../assets/'+file,import.meta.url))
const elapsed=start=>performance.now()-start

// Exercise the real palette baker, frustum, admission limit, reservations,
// outfit cache and proxy compaction. No GPU is attached to this Node scene.
export async function crowdScene(library){
  const crowd=new Crowd()
  const g=world()
  g.p=[0,0]
  g.camYaw=0
  const view={quality:2,crowd,origin:g.p.slice(),frame:{height:1080},scale:1,
    cam:new PerspectiveCamera(60,16/9,.1,180),scene:new Scene(),settings:{quality:2,blood:true},
    uniforms:{poses:{},soles:{value:Array.from({length:10},()=>new Vector4())}},
    material(extra){return new ShaderMaterial({uniforms:{...this.uniforms,...extra}})}}
  view.cam.position.set(0,1.36,0)
  view.cam.updateMatrixWorld()
  const globals=['self','createImageBitmap','GAME_FILES']
  const prior=globals.map(k=>globalThis[k])
  try{
    globalThis.self=globalThis
    globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
    globalThis.GAME_FILES={rigs:Object.fromEntries(names.map(name=>
      [name,gzipSync(read('characters/'+name+'.glb'),{level:1}).toString('base64')]))}
    await crowd.init(view)
  }finally{
    globals.forEach((k,i)=>{
      if(prior[i]===undefined)delete globalThis[k]
      else globalThis[k]=prior[i]
    })
  }
  const solver=createMorph(library.core),bake=[],fit=[],idle=[]
  // Isolate baking cost from the steady frame. Transfer and worker startup
  // are covered separately in tests, not simulated as zero-cost draw work.
  const pool={available:true,submitHuman(values){
    const start=performance.now(),positions=solver.set(values).slice()
    bake.push(elapsed(start))
    return {result:{positions}}
  }}
  const humans=crowd.fittings.humans=new CrowdHumans(view,crowd.fittings.rigs,true,pool,{
    load:async()=>library,idle:fn=>{
      const task={fn}
      idle.push(task)
      return ()=>{task.fn=null}
    }
  })
  const residents=[]
  for(let row=0;residents.length<1000;row++){
    const distance=1.7+row*1.07,width=Math.floor(1.55*distance)
    for(let i=0;i<width;i++){
      const id='bench/'+residents.length,x=i-(width-1)*.5
      const actor=infected(id,[g.p[0]+x,g.p[1]-distance],g.seedInt,true,'resident')
      actor.attire=attireCode(g.seedInt,id,{preset:1+residents.length%12})
      actor.model=1+residents.length%4
      actor.speed=1.3
      residents.push(actor)
    }
  }
  function frame(){
    g.time+=1/60
    for(const z of g.enemies)z.phase+=.11
    // Hold the input cadence constant while timing CPU work in isolation.
    humans.now=performance.now()-1000/60
    crowd.sync(view,g)
    crowd.colourPass()
    view.scene.updateMatrixWorld()
    for(const entry of humans.cache.values())if(entry.mount.visible)entry.avatar.pose.skeleton.update()
  }
  async function settle(count){
    g.enemies=residents.slice(0,count)
    for(let i=0;i<28;i++){
      frame()
      if(humans.loaded)await humans.loaded
      while(idle.length){
        const start=performance.now()
        idle.shift().fn?.()
        fit.push(elapsed(start))
      }
      if(humans.failed)throw humans.failed
    }
  }
  function dispose(){
    crowd.fittings.reset()
    view.scene.traverse(node=>{
      node.geometry?.dispose()
      node.material?.dispose()
      if(node.isInstancedMesh)node.dispose()
    })
    crowd.live.texture.dispose()
  }
  return {g,crowd,humans,view,frame,settle,dispose,bake,fit}
}

function geometryStats(view){
  let draws=0,triangles=0
  const arrays=new Set()
  view.scene.traverseVisible(node=>{
    if(!node.isMesh)return
    const {geometry:g}=node,instances=node.isInstancedMesh?node.count:1
    if(!instances)return
    const count=Math.min(g.index?.count??g.attributes.position.count,g.drawRange.count)
    if(!count)return
    draws++
    triangles+=instances*count/3
    for(const a of [g.index,...Object.values(g.attributes),node.instanceMatrix,node.instanceColor])
      if(a)arrays.add(a.array)
  })
  return {draws,triangles,visibleGeometryBytes:[...arrays].reduce((n,a)=>n+a.byteLength,0)}
}

export async function measureCrowd(samples=30){
  const pack=await createLibrary(id=>gunzipSync(read('human/'+id+'.bin')),async()=>new Texture())
  const scene=await crowdScene(pack)
  const {humans,crowd,view}=scene
  const scenarios=[]
  try{
    for(const count of [1,10,50,100,250,500,1000]){
      await scene.settle(count)
      const times=[]
      for(let i=0;i<samples;i++){
        const start=performance.now()
        scene.frame()
        times.push(elapsed(start))
      }
      const {inFrustum,submitted,omitted}=crowd
      if(inFrustum!==count||submitted!==Math.min(count,MAX_INFECTED)||omitted!==count-submitted)
        throw Error('Invalid crowd counts '+[count,inFrustum,submitted,omitted])
      const levels=[0,0,0]
      for(const {mount,lod} of humans.cache.values())if(mount.visible)levels[lod]++
      scenarios.push({count,inFrustum,submitted,omitted,near:levels[1],medium:levels[2],
        ...geometryStats(view),cpuMs:summary(times)})
    }
    if(!scene.fit.length)throw Error('No human promotions')
    return {node:process.version,cpu:cpus()[0].model,samples,limit:MAX_INFECTED,scenarios,
      fits:scene.fit.length,bakeMs:summary(scene.bake),buildMs:summary(scene.fit)}
  }finally{
    scene.dispose()
    pack.dispose()
  }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  console.log(JSON.stringify(await measureCrowd(),null,2))
