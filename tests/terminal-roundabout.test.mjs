import assert from 'node:assert/strict'
import test from 'node:test'
import {World,roadGraph,pathfind,StreetNetwork} from '../Elsewhere/src/index.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {moveCar} from '../src/car-impact.js'
import {cars} from '../src/car-models.js'
import {Navigation} from '../src/navigation.js'
import {along,bounds,dist,length,lerp,pad,sub,tile,unit} from '../src/geo.js'

function install(world,paths){
  const space=new Space(),land=new Land(world),traffic=new StreetNetwork(),labels=[]
  const [left,top,right,bottom]=pad(bounds(paths.flatMap(f=>f.p)),4).map(tile)
  for(let i=left;i<=right;i++)for(let j=top;j<=bottom;j++){
    const sector=land.generate(i,j,0,'survival')
    space.add(sector)
    traffic.attach(sector.key,sector.streets)
    labels.push(...sector.labels.map(l=>l.text))
  }
  return {space,traffic,labels}
}

function drive(space,path,model){
  const nav=new Navigation(path)
  const car={id:'check',model,p:path[0],u:unit(sub(path[1],path[0])),y:space.height(path[0]),v:0,lateral:0,spin:0}
  const span=length(path),n=Math.ceil(span/.24)
  for(let i=1;i<=n;i++){
    const target=along(path,i*span/n),u=unit(sub(target,car.p))
    assert.ok(moveCar({space},car,u,target.slice(),cars[model]),'blocked at '+target)
    assert.ok(dist(car.p,target)<.01,'vehicle deflected at '+target)
    const guide=nav.guide(car.p,true)
    assert.ok(Math.abs(guide.remaining-span*(1-i/n))<.01)
  }
  return n
}

function walk(space,path){
  const span=length(path),n=Math.ceil(span/.18)
  for(let i=0;i<=n;i++){
    const p=along(path,i*span/n),y=space.height(p)
    assert.ok(!space.solid(p,y,.45,1.82),'90 cm walkway obstructed at '+p)
    assert.ok(!space.water(p,y))
    if(i)assert.ok(Math.abs(space.height(along(path,(i-1)*span/n))-y)<.012)
  }
  return n+1
}

for(const seed of ['Aviation-c1cfcef3ed','Aviation-2b3123d8fa'])test(seed+' six roundabout lanes clear the islands and join the live traffic network',t=>{
  const w=new World(seed),site=w.startingFacilities().find(s=>s.terminal)
  const ring=site.roads.find(f=>f.rotary?.kind==='ring')
  assert.ok(ring)
  const arms=site.roads.filter(f=>f.rotary?.kind==='arm')
  const walks=site.roads.filter(f=>f.rotary&&f.tags.highway==='footway')
  const {space,traffic,labels}=install(w,[...walks,...arms])
  const graph=roadGraph(site.roads)
  const inbound=arms.filter(f=>f.rotary.inbound),outbound=arms.filter(f=>!f.rotary.inbound)
  assert.equal(inbound.length,3)
  assert.equal(outbound.length,3)
  for(const f of outbound)assert.ok(labels.includes('↑ '+f.tags.destination),f.tags.destination)
  const lanes=[...traffic.edges.values()]
  assert.ok(lanes.filter(l=>l.way===ring.id).length>=ring.p.length-1)
  for(const f of inbound){
    const entry=lanes.find(l=>l.way===f.id&&dist(l.to.p,f.p.at(-1))<.01)
    const turns=traffic.turns(entry)
    assert.deepEqual(turns.map(l=>l.way),[ring.id])
    assert.ok(turns[0].priority>entry.priority)
  }
  for(const f of outbound){
    const entry=lanes.find(l=>l.way===ring.id&&dist(l.to.p,f.p[0])<.01)
    assert.deepEqual(traffic.turns(entry).map(l=>l.way).sort(),[ring.id,f.id].sort())
  }
  const islands=site.features.filter(f=>f.rotary?.kind==='island')
  assert.equal(islands.length,5)
  for(const f of islands){
    const edge=f.p.some((a,i)=>{
      const p=lerp(a,f.p[(i+1)%f.p.length],.5)
      return space.solid(p,space.height(p),.1,.2)
    })
    assert.ok(edge,'missing kerb at '+f.id)
  }
  let checks=0,routes=0,foot=0
  for(const a of inbound)for(const b of outbound){
    // Two opposite lanes share their seam at the interchange with the
    // two-way trunk. Request the trip between their separated centres.
    const path=pathfind(graph,a.p[1],b.p.at(-2),{maxSnap:.01})
    assert.ok(path?.ways.includes(ring.id))
    for(const model of [0,2]){
      checks+=drive(space,[a.p[0],...path.p,b.p.at(-1)],model)
      routes++
    }
  }
  for(const f of walks){
    foot+=walk(space,f.p)
    foot+=walk(space,f.p.slice().reverse())
  }
  t.diagnostic(routes+' car and van trips, '+checks+' vehicle samples and '+foot+' footway samples')
})
