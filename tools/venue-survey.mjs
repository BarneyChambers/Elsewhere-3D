// Run with no arguments for the whole building tour, or supply design IDs
// to revisit individual streets. Use the same source, collision grid and
// room builder as the offline client.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {add,area,centerBox,centroid,dist,lerp,tile} from '../src/geo.js'
import {streetFeatures} from '../src/street-lots.js'
import {branchFrame} from '../src/underworld-branch.js'
import {roomBatch} from '../src/interior.js'
import {buildingVisits} from '../src/venues/visits.js'
import {venues} from '../src/venues/sites.js'
import {positionVisit,visitRun} from '../src/benchmark-camera.js'

export function inspectVisit(id,land){
  const key='building-'+id
  const visit=visitRun(key)
  assert.equal(visit?.mode,'explore',key)
  const {seed,point}=visit,{parcel}=buildingVisits.get(key)
  land??=new Land(new World(seed))
  assert.equal(land.w.seed,seed)
  const bounds=centerBox(point,128)
  const fs=parcel.startsWith('highway/')||parcel.includes('/buildings/')?streetFeatures(land.w,bounds,19):land.w.query(bounds,19)
  const space=new Space()
  function sample(p){
    if(!space.get(p))space.add(land.generate(...p.map(tile),0,'explore'))
    return space.get(p)
  }
  if(id==='bunker'){
    const bore=fs.find(f=>f.underworld?.branch?.id+'/shelter'===parcel)
    assert.ok(bore,'Missing bunker branch')
    const {q,low}=branchFrame(bore)
    const sector=sample(q(41.5,44)),door=sector.doors.find(d=>d.id===parcel)
    assert.ok(door)
    sample(point)
    const g={mode:visit.mode,space,updateContext(){}}
    positionVisit(g,key)
    assert.equal(g.y,low)
    assert.ok(g.torch)
    let p=point
    assert.ok(space.cast(q(41.5,43),low+1,q(41.5,45),low+1,.33)<1)
    space.open.add(door.id)
    for(const [x,z] of [[41.5,43],[41.5,55],[49,55],[49,57],[53.75,57],[53.75,63.5],[55,63.5],[55,75],[41.5,75],[41.5,77]]){
      const end=q(x,z),n=Math.ceil(dist(p,end)*6)
      for(let i=1;i<=n;i++){
        const step=lerp(p,end,i/n)
        sample(step)
        assert.equal(space.metro(step,low)?.y,low)
        assert.ok(!space.solid(step,low,.33,1.74),'Obstruction in bunker on the way to '+[x,z])
      }
      p=end
    }
    for(const s of space.sectors.values())for(const mesh of [s.base,s.near])
      assert.ok(mesh.data.every(Number.isFinite),'Invalid bunker sector mesh')
    return {seed,point,door,sector,area:9*6+28*31}
  }
  const f=fs.find(g=>g.id===parcel)
  assert.ok(f,'Missing atlas parcel at '+key)
  const sector=sample(centroid(f.p)),room=sector.rooms.find(q=>q.id===parcel)
  assert.equal(room?.venue,id,'Wrong design at '+key)
  const door=sector.doors.find(q=>q.id===parcel)
  assert.ok(door,'Missing entrance at '+key)
  const entrance=fs.find(g=>g.id===parcel+'/door')
  if(entrance)assert.ok(dist(entrance.p[0],door.p)<.02,'Door moved at '+key)
  const a=add(door.p,door.out,2.5),b=add(door.p,door.out,-.99),y=door.y+1.385
  sample(a);sample(b);sample(point)
  const game={mode:visit.mode,space,updateContext(){}}
  positionVisit(game,key)
  assert.deepEqual(game.p,point)
  assert.ok(space.cast(a,y,b,y,.344)<1,'Closed door missed at '+key)
  space.open.add(door.id)
  assert.equal(space.cast(a,y,b,y,.344),1,'Obstructed threshold at '+key)
  assert.equal(space.room(b,door.y)?.id,room.id,'Wrong room inside '+key)
  const steps=Math.ceil(dist(a,point)*5)
  for(let i=0;i<=steps;i++){
    const p=lerp(point,a,i/steps)
    sample(p)
    assert.ok(!space.solid(p,space.height(p),.357),'Obstructed approach to '+key+' at '+i+'/'+steps)
  }
  for(const mesh of [sector.base,sector.near,sector.glass,roomBatch(room)])
    assert.ok(mesh.data.every(Number.isFinite),'Invalid mesh for '+key)
  return {seed,point,room,door,sector,space,area:Math.abs(area(f.p))}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const ids=process.argv.length>2?process.argv.slice(2):venues.map(v=>v.id)
  let land
  for(const id of ids){
    const visit=buildingVisits.get('building-'+id)
    assert.ok(visit,'Missing visit for '+id)
    if(land?.w.seed!==visit.seed)land=new Land(new World(visit.seed,{cacheScale:.25}))
    const {seed,point,area,door}=inspectVisit(id,land)
    console.log(id,seed,point.join(', '),Math.round(area)+' m²',door.name)
  }
  console.log('Verified '+ids.length+' building visits')
}
