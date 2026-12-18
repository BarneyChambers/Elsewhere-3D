// Replay actual sector output on the CPU. This measures capacity and
// ordering, not GPU time. Pair it with the packaged browser benchmark.
import assert from 'node:assert/strict'
import {BoxGeometry,Color,Euler,InstancedMesh,Matrix4,MeshBasicMaterial} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {site} from '../Elsewhere/src/network.js'
import {Land} from '../src/tiles.js'
import {Scenery} from '../src/scenery.js'
import {tile,dist2} from '../src/geo.js'
import {sceneOmissions} from '../src/performance-trace.js'

const samples=[
  ['Halcyon',[0,0]],['Halcyon',[836887,588967]],['Arcades',[23,102]],['Blue Hour',[0,0]],
  ['Survey-401e579a',[-7869,-23984]],['Aviation-c1cfcef3ed',[18142,20945]],
  ...[[0,74,-25],[0,0,0],[0,70,-93],[1,871,91],[0,-2,-124],[0,-102,16],[1,-7,-423],
    [0,65,-189],[0,42,8],[0,7,22]].map(index=>['Salt-1XQQGTC',index])
]
const results=[]
function replay(rows,p,quality){
  const scenery=new Scenery(),interiors=new Map()
  const {groups}=Object.assign(scenery,{groups:new Map(),instance:new Matrix4(),rotation:new Euler(),spin:new Matrix4(),color:new Color()})
  function group(key){
    if(!key||groups.has(key))return
    const m=new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial(),256)
    m.placed=[]
    m.setColorAt(0,new Color())
    groups.set(key,m)
  }
  for(const d of rows){
    for(const prop of d.scenery)group(prop.key)
    for(const room of d.rooms){
      if(!room.fittings)continue
      interiors.set(room,{mesh:{visible:true}})
      for(const f of room.fittings)group(f.model)
    }
  }
  const view={quality,origin:p,interiors,scenery,tiles:new Map(rows.map(d=>[d.key,{d}]))}
  const g={p,time:0,space:{sectors:new Map(rows.map(d=>[d.key,d]))}}
  scenery.sync(view,g)
  const dropped=sceneOmissions(view)||{}
  const counts=[...groups.values()].map(m=>m.count)
  const close=[]
  for(const [key,mesh] of groups)for(const prop of mesh.placed)
    if(prop&&dist2(prop.p,p)<100)close.push([key,...prop.p].join('/'))
  for(const m of groups.values()){m.geometry.dispose();m.material.dispose();m.dispose()}
  return {dropped,peak:Math.max(0,...counts),visible:counts.reduce((a,b)=>a+b,0),close:close.sort()}
}
for(const [seed,position] of samples){
  const world=new World(seed),land=new Land(world)
  const p=position.length===3?site(world,...position).p:position
  const [x,z]=p.map(tile),rows=[]
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)rows.push(land.generate(x+i,z+j,64,'explore'))
  const runs=[]
  for(const quality of [0,1,2]){
    const result=replay(rows,p,quality)
    assert.deepEqual(replay(rows.slice().reverse(),p,quality),result)
    const {dropped,peak,visible,close}=result
    assert.ok(!dropped.nearScenery&&!dropped.directions&&!dropped.missingModels,seed)
    runs.push({quality,peak,visible,within10m:close.length,dropped})
  }
  const labels=Math.max(...rows.map(d=>d.labels.length))
  const buildings=rows.reduce((n,d)=>n+d.rooms.length,0)
  results.push({seed,p,labels,buildings,runs})
  console.error(seed,p,labels,buildings,runs.map(r=>r.peak))
}
console.log(JSON.stringify(results,null,2))
