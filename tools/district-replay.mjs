// Replay an exported trip with the data-only client. The expected result is
// consulted after route selection. Neither the atlas nor the game is loaded.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {openDistrict} from '../src/district.js'

const read=file=>JSON.parse(readFileSync(file,'utf8'))
const [mode,dir,...args]=process.argv.slice(2)
function load(dir){
  return openDistrict(read(join(dir,'world.json')),read(join(dir,'streets.json')))
}

function replay(row){
  const {name,seed,generatorId,bounds,target,journey}=row
  assert.match(name,/^\d\d-[a-z]+$/)
  const client=load(join(dir,name))
  assert.equal(client.seed,seed)
  assert.equal(client.generatorId,generatorId)
  assert.deepEqual(client.bounds,bounds)
  assert.ok(target,'missing lookup for '+name)
  const f=client.feature(target.id)
  assert.deepEqual({kind:f.kind,p:f.p[0],tags:f.tags,id:f.id},target)
  if(!journey){
    assert.equal(client.route(bounds.slice(0,2),bounds.slice(2),1e6),null)
    return {name,lookup:f.id,points:0,metres:0}
  }
  const trip=client.route(journey.start,journey.end,0.0001)
  assert.ok(trip,'unreachable trip in '+name)
  assert.deepEqual(trip.ways,journey.ways)
  assert.equal(trip.p.length,journey.p.length)
  for(const [i,p] of trip.p.entries()){
    const q=journey.p[i]
    assert.ok(Math.hypot(p[0]-q[0],p[1]-q[1])<1e-5,name+' diverged at '+i)
  }
  assert.ok(Math.abs(trip.metres-journey.metres)<1e-5,'different distance in '+name)
  assert.ok(Math.abs(trip.seconds-journey.seconds)<1e-5,'different travel time in '+name)
  return {name,lookup:f.id,points:trip.p.length,metres:trip.metres,seconds:trip.seconds}
}
if(mode==='--corpus'&&dir){
  const cases=read(join(dir,'cases.json'))
  assert.equal(cases.length,20)
  assert.equal(new Set(cases.map(r=>r.name)).size,cases.length)
  assert.equal(new Set(cases.map(r=>r.generatorId)).size,1)
  const results=cases.map(replay)
  assert.ok(results.find(r=>r.name==='02-small')?.points>1)
  assert.ok(results.find(r=>r.name==='05-waterfall')?.points===0)
  const trips=results.filter(r=>r.points)
  assert.ok(trips.length>=19)
  console.log(JSON.stringify({generatorId:cases[0].generatorId,lookups:results.length,journeys:trips.length,
    points:trips.reduce((n,r)=>n+r.points,0),metres:trips.reduce((n,r)=>n+r.metres,0),results},null,2))
}else if(mode==='--route'&&dir&&args.length===4&&args.map(Number).every(Number.isFinite)){
  const [x,y,u,v]=args.map(Number)
  console.log(JSON.stringify(load(dir).route([x,y],[u,v]),null,2))
}else if(mode==='--feature'&&dir&&args.length===1){
  console.log(JSON.stringify(load(dir).feature(args[0]),null,2))
}else throw Error('Use --corpus folder, --route district x1 y1 x2 y2 or --feature district id')
