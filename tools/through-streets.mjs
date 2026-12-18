// Replay the same centres and window as the original OSM morphology
// survey. Drive across the nearest aligned pair of historic side streets.
// A planned grid has no aligned cuts, so exercise a full avenue there.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World,roadGraph,pathfind} from '../Elsewhere/src/index.js'
import {add,along,centerBox,dist,dist2,dot,inside,length,sub,tile,unit} from '../src/geo.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'
import {moveCar} from '../src/car-impact.js'
import {cars} from '../src/car-models.js'
import {Navigation} from '../src/navigation.js'

const baseline=new URL('../Elsewhere/docs/street-form.csv',import.meta.url)
const seeds=readFileSync(baseline,'utf8').split(/\r?\n/).filter(s=>s.startsWith('293f948,')).map(s=>s.split(',')[1])
const centre=[0,-165],windowBox=centerBox(centre,800)
const street=/^(motorway|primary|secondary|trunk|tertiary)(_link)?$|^(unclassified|residential|living_street)$/

function crossing(world){
  const roads=world.query(centerBox(centre,1100),14,{roadsOnly:true})
    .filter(f=>f.kind==='line'&&street.test(f.tags.highway))
  const ways=new Map(roads.map(f=>[f.id,f]))
  const graph=roadGraph(roads)
  const choices=[]
  for(const node of graph.nodes){
    if(!inside(node.p,windowBox)||node.next.length!==4)continue
    const arms=node.next.map(([id,span,way])=>({
      way,span,u:unit(sub(graph.nodes[id].p,node.p)),back:graph.nodes[id].next.some(e=>e[0]===node.id)
    }))
    if(arms.some(a=>!a.back||a.span<14))continue
    const sides=arms.filter(a=>arms.filter(b=>b.way===a.way).length===1)
    const aligned=sides.length===2&&arms.every(a=>ways.get(a.way).layout==='historic')
    const options=aligned?[sides]:arms.flatMap((a,i)=>arms.slice(i+1).map(b=>[a,b]))
    for(const [a,b] of options){
      if(dot(a.u,b.u)>-.91)continue
      choices.push({p:node.p,aligned,arms:[a,b]})
    }
  }
  const site=choices.sort((a,b)=>Number(b.aligned)-Number(a.aligned)||dist2(a.p,centre)-dist2(b.p,centre))[0]
  assert.ok(site,world.seed+' lacks a through crossing')
  const ends=site.arms.map(a=>add(site.p,a.u,12))
  const routes=[]
  for(const [i,a] of ends.entries()){
    const trip=pathfind(graph,a,ends[1-i],{maxSnap:.01})
    assert.ok(trip)
    assert.ok(trip.p.some(p=>dist(p,site.p)<.01))
    assert.ok(Math.abs(trip.metres-24)<.01)
    if(site.aligned)assert.deepEqual(trip.ways,[site.arms[i].way,site.arms[1-i].way])
    routes.push(trip.p)
  }
  return {site,routes}
}

function drive(world,{site,routes}){
  const land=new Land(world),space=new Space()
  for(const p of routes[0])for(const dx of [-3,3])for(const dy of [-3,3]){
    const q=add(p,[dx,dy])
    if(!space.get(q))space.add(land.generate(...q.map(tile),0,'explore'))
  }
  let checks=0
  for(const path of routes){
    const nav=new Navigation(path)
    const car={id:'survey',model:0,p:path[0],u:unit(sub(path[1],path[0])),y:space.height(path[0]),v:0}
    const span=length(path),count=Math.ceil(span/.25)
    for(let i=1;i<=count;i++){
      const p=along(path,i*span/count)
      const u=unit(sub(p,car.p))
      assert.ok(moveCar({space},car,u,p,cars[0]),world.seed+' blocked at '+p)
      assert.ok(dist(p,car.p)<.01,world.seed+' deflected at '+p)
      const guide=nav.guide(car.p,true)
      assert.equal(guide.title,'Destination','unnecessary turn at '+world.seed)
      assert.ok(Math.abs(guide.remaining-(span-i*span/count))<.01)
      checks++
    }
  }
  return {seed:world.seed,p:site.p,aligned:site.aligned,ways:site.arms.map(a=>a.way),checks}
}

assert.equal(seeds.length,12)
let historical=0,checked=0
for(const seed of seeds){
  const world=new World(seed)
  const result=drive(world,crossing(world))
  historical+=Number(result.aligned)
  checked+=result.checks
  console.log(JSON.stringify(result))
}
assert.ok(historical>=6)
console.log('Passed both directions in '+seeds.length+' centres including '+historical+' historic alignments and '+checked+' collision checks.')
