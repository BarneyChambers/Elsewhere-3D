// Exercise the exact water, helm, motion and save code on a generated
// open sea. This times simulation only. No browser or display is required.
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {Land,transferList} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {dist,hash,tile,tileKey,turn} from '../src/geo.js'
import {boatTypes,boatCode,boatOrder} from '../src/boats/catalogue.js'
import {helmStep,syncHelm} from '../src/boats/gameplay.js'
import {makeBoat,floatBoat} from '../src/boats/motion.js'
import {boatSnapshot,restoreBoats,validFleet} from '../src/boats/records.js'
import {passage} from '../src/boats/berths.js'

const seed='Harbour',point=[-220384,5900000],hz=60,dt=1/hz
const land=new Land(new World(seed)),space=new Space()
const weather={wind:[10,7],rain:.67,storm:.48}
const all=[],seconds=[],rows=[]
const round=n=>Number(n.toFixed(5))

// Include a margin for both the bow and the next substep. Build a packet
// once per sector and transfer it like a worker, outside measured time.
function load([x,z]){
  for(let i=tile(x-17);i<=tile(x+17);i++)for(let j=tile(z-17);j<=tile(z+17);j++){
    if(space.sectors.has(tileKey(i,j)))continue
    const data=land.generate(i,j,0,'coarse')
    space.add(structuredClone(data,{transfer:transferList(data)}))
  }
}

function measure(values){
  const sorted=values.slice().sort((a,b)=>a-b)
  const nth=p=>round(sorted[Math.ceil(p*sorted.length)-1])
  return {samples:sorted.length,p50:nth(.5),p95:nth(.95),p99:nth(.99),max:nth(1)}
}

function cruise({key,tier}){
  const order=boatOrder('sea trial/'+key,{key})
  const g={space,boats:new Map(),seedInt:hash(seed),localWeather:weather,
    time:0,pitch:.196,camYaw:0,mode:'survival',damage:0,
    sound(){},message:note=>assert.fail(key+' · '+note)}
  const b=g.helm=makeBoat({id:'boat/trial/'+key,order,p:point,yaw:0,site:'launch'})
  g.boats.set(b.id,b)
  b.modified=true
  load(point)
  const q=passage(g,b,point,0)
  assert.ok(q.ok&&q.kind==='sea',key+' · check start')
  b.waterY=b.y=q.level;b.kind=q.kind;b.depth=q.depth
  floatBoat(g,b,0,true)
  syncHelm(g,b)

  let peak=0,wet=Infinity,maxRoll=0
  const frames=[]
  function leg(duration,control,stop=false){
    for(let n=0;n<hz*duration;n++){
      load(b.p)
      g.time+=dt
      const t=performance.now()
      helmStep(g,control,dt)
      const ms=performance.now()-t
      frames.push(ms);all.push(ms)
      assert.ok(!b.waiting&&!b.grounded&&b.kind==='sea'&&b.hp===100,key+' · obstruction')
      assert.ok([b.y,b.yaw,b.pitch,b.roll,b.v,b.drift].every(Number.isFinite),key+' · pose')
      peak=Math.max(peak,b.v)
      wet=Math.min(wet,b.depth-b.plan.draft)
      maxRoll=Math.max(maxRoll,Math.abs(b.roll))
      if(stop&&!b.v&&!b.drift&&!b.spin)return
    }
    if(stop)assert.fail(key+' · failed to stop')
  }
  leg(7,{w:true})
  assert.ok(dist(point,b.p)>10&&peak>1,key+' · forward thrust')
  leg(1,{w:true,d:true})
  assert.ok(turn(0,b.yaw)>.025,key+' · heading')
  const checkpoint={p:g.p.slice()}
  boatSnapshot(g,checkpoint)
  const saved=JSON.parse(JSON.stringify(checkpoint))
  assert.ok(validFleet(saved),key+' · moving checkpoint')
  const reload={}
  restoreBoats(reload,saved)
  assert.deepEqual(reload.helm.p,b.p)
  assert.equal(reload.helm.v,b.v)
  assert.equal(boatCode(reload.helm.order),boatCode(order))
  const from=b.distance
  leg(25,{jump:true},true)
  const braking=b.distance-from
  assert.ok(!b.v&&braking>0&&b.fuel<b.plan.fuel,key+' · brake and fuel')
  const stopped=b.p.slice()
  leg(3,{s:true})
  assert.ok(b.v<0&&dist(stopped,b.p)>.45,key+' · astern')
  leg(12,{jump:true},true)
  assert.ok(wet>0&&maxRoll>.001,key+' · waterline')
  seconds.push(g.time)
  return {key,tier,name:b.plan.name,code:boatCode(order),metres:round(b.distance),
    knots:round(peak*3600/1852),stopMetres:round(braking),minClearance:round(wet),
    maxRollDegrees:round(maxRoll*180/Math.PI),used:round(b.plan.fuel-b.fuel),
    unit:b.plan.drive==='electric'?'kWh':'L',stepMs:measure(frames)}
}
for(const type of boatTypes)rows.push(cruise(type))
console.log(JSON.stringify({seed,point,weather,hz,generator:GENERATOR_ID,node:process.version,
  scope:'Helm, hull clearance, steering, buoyancy and player sync. Excludes generation, the rest of the world and rendering.',
  sectors:space.sectors.size,count:rows.length,simulationSeconds:round(seconds.reduce((a,b)=>a+b,0)),
  metres:round(rows.reduce((a,b)=>a+b.metres,0)),stepMs:measure(all),rows},null,2))
