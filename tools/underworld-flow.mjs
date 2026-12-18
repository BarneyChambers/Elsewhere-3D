// Exercise a generated interchange with the infected capsule and the
// production routing budget. Run with no arguments for the three-deck
// Stonview transfer, or pass a seed and a station's east and south metres.
import assert from 'node:assert/strict'
import {createWorld} from '../Elsewhere/src/world.js'
import {centerBox,dist,lerp,mix} from '../src/geo.js'
import {stationPath,stationTrainPath,stationExitPath} from '../src/underworld-station.js'
import {Game} from '../src/game.js'
import {SharedState} from '../src/shared-state.js'
import {WorldEngine} from './world-engine.mjs'
import {UndergroundFlow,stationRouteBudget,stationRouteLimit} from '../src/underworld-navigation.js'

const [seed='Halcyon',east='-25.3297',south='2276.0085']=process.argv.slice(2)
const settings={seed,nonce:2,mode:'survival'},point=[Number(east),Number(south)]
assert(point.every(Number.isFinite),'Expected a seed, easting and southing')
const features=createWorld(seed).query(centerBox(point,180),19)
const station=features.map(f=>f.underworld).filter(s=>s?.kind==='station')
  .sort((a,b)=>dist(a.centre,point)-dist(b.centre,point))[0]
assert(station,'No station at that location')
const {name,entry,centre,platforms}=station

// Sample each authored walking line at most one metre apart. The routing
// domain starts at the first supported stair, below the street entrance.
function samples(path,space){
  const all=[]
  for(let i=1;i<path.length;i++){
    const [a,h]=path[i-1],[b,k]=path[i],n=Math.max(1,Math.ceil(dist(a,b)))
    for(let j=1;j<=n;j++){
      const p=lerp(a,b,j/n),y=mix(h,k,j/n)
      const floor=space.metro(p,y)
      if(floor&&Math.abs(floor.y-y)<.28&&floor.clearance>=1.7&&!space.solid(p,floor.y,.313,1.6))
        all.push([p,floor.y])
    }
  }
  return all
}

const near=(p,y,[q,h])=>dist(p,q)<.78&&Math.abs(y-h)<.6
function trace(flow,space,[p,y],target){
  let distance=0,blocked=0
  for(let i=0;i<5000;i++){
    if(near(p,y,target))return Math.round(distance)
    const u=flow.toward(p,y)
    if(!u)return 'no link'
    const next=space.move(p,[u[0]*.08,u[1]*.08],y,.291,1.6)
    const floor=space.metro(next,y)
    if(!floor||Math.abs(floor.y-y)>=.73)return 'unsupported'
    const d=dist(next,p)
    blocked=d<.01?blocked+1:0
    if(blocked>12)return 'blocked'
    distance+=d
    p=next
    y=floor.y
  }
  return 'did not arrive'
}

function inspect(g,target,points,starts){
  const flow=new UndergroundFlow(),costs=[]
  while(!flow.front||flow.front<flow.queue.length){
    const before=flow.front??0,began=performance.now()
    flow.update(g,...target)
    costs.push(performance.now()-began)
    assert(flow.front>before&&flow.front-before<=stationRouteBudget)
    assert(flow.count<=stationRouteLimit)
  }
  const reached=points.filter(([p,y])=>near(p,y,target)||flow.toward(p,y)).length
  const metres=Object.fromEntries(Object.entries(starts).map(([key,v])=>[key,trace(flow,g.space,v,target)]))
  costs.sort((a,b)=>a-b)
  return {reached,cells:flow.count,ticks:costs.length,
    p95Ms:+costs[Math.ceil(costs.length*.95)-1].toFixed(2),metres}
}

const state=new SharedState(settings),engine=new WorldEngine(settings,{bind:(role,g)=>state.bind(role,g)})
try{
  const start=new Game({seed,town:name,p:entry,centre,yaw:0},settings)
  const g=await engine.add('host',{outfit:'hiker'},start.snapshot())
  const paths={stairs:stationPath(station)}
  for(let i=0;i<platforms.length;i++){
    paths['train'+i]=stationTrainPath(station,i)
    for(const side of [1,-1])paths['aisle'+i+(side>0?'+':'-')]=stationExitPath(station,i,side)
  }
  const points=[],starts={},targets={}
  for(const [key,path] of Object.entries(paths)){
    const line=samples(path,g.space)
    if(!line.length)continue
    points.push(...line)
    starts[key]=key==='stairs'?line[0]:line.at(-1)
    if(!key.startsWith('aisle'))targets[key]=starts[key]
  }
  assert(starts.stairs&&Object.keys(targets).length>1,'Missing a supported stair or train')
  targets.deep=starts.deep=paths.stairs.at(-1)
  const fields=Object.fromEntries(Object.entries(targets).map(([key,t])=>[key,inspect(g,t,points,starts)]))
  console.log(JSON.stringify({seed,name,platforms:platforms.length,samples:points.length,fields}))
  for(const field of Object.values(fields)){
    assert.equal(field.reached,points.length,'Some station samples have no link')
    assert(Object.values(field.metres).every(Number.isFinite),'A capsule missed its destination')
  }
}finally{engine.close()}
