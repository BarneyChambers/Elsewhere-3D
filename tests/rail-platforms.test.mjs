import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {coastalPlaces} from '../Elsewhere/src/coast.js'
import {walkConnection} from '../Elsewhere/src/topology.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {arrival,departures,finishTrip} from '../src/transit.js'
import {inspect} from '../src/inspection.js'
import {basis,centerBox,dist,lerp,random,sub,tile} from '../src/geo.js'
import {stationAprons} from '../src/ground-cover.js'
import {onApron,weeds} from '../src/flora.js'
import {Batch} from '../src/mesh.js'

const world=new World('Halcyon'),home=new Land(world)
function visit(centre,id,number='1',stay=false,land=home){
  const world=land.w
  const fs=world.query(centerBox(centre,245),19)
  const station=fs.find(f=>f.id===id)
  const platform=station.railStop?.platforms.find(f=>f.number===number)
  const pad=fs.find(f=>f.id===(platform?.id||id+'/platform'))
  const link=fs.find(f=>f.id===(platform?.access||id+'/access'))
  const walk=walkConnection(link).p.slice()
  if(dist(walk[0],pad.p[0])<.02)walk.reverse()
  const g=new Game({seed:world.seed,town:station.tags.name,p:walk[0],centre,yaw:0},{mode:'survival',nonce:2})
  function load(p){
    if(g.space.get(p))return
    const d=land.generate(...p.map(tile),0,'survival')
    assert.ok(d.base.data.every(Number.isFinite)&&d.near.data.every(Number.isFinite))
    g.integrate(d)
  }
  for(const p of walk)load(p)
  g.p=walk[0].slice()
  g.y=g.space.ground(g.p)
  function follow(points){
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],n=Math.ceil(dist(a,b)/.16)
      for(let j=1;j<=n;j++){
        const p=lerp(a,b,j/n)
        load(p)
        g.p=g.space.move(g.p,sub(p,g.p),g.y,.33,1.74)
        g.y=g.footing(.033)
        assert.ok(dist(g.p,p)<.024&&!g.swimming,'Blocked on '+link.id+' at '+p)
      }
    }
  }
  follow(walk)
  assert.ok(dist(g.p,pad.p[0])<.02)
  g.updateContext()
  assert.equal(g.prompt?.action,'transit')
  const fixture=g.prompt.item
  assert.equal(fixture.id,pad.id)
  const sector=g.space.get(g.p)
  assert.ok(!sector.fixtures.some(f=>f.id===id),'Boarding on the tracks')
  const board=departures(world,fixture)
  assert.equal(board.id,id)
  assert.equal(board.approach,pad.tags.wheelchair)
  assert.ok(board.trips.length)
  const labels=sector.labels.map(l=>l.text)
  if(!stay)follow(walk.reverse())
  return {station,pad,labels,board,g}
}

test('the two M1 edges serve opposite destinations and a train returns on the other face',()=>{
  const centre=[5473.225,-23918.731],id='p0/0/0/metro/transit0.0/stop6'
  const visits=['1','2'].map(n=>visit(centre,id,n))
  const back=visits.find(v=>v.board.trips[0].sign===-1)
  const next=visits.find(v=>v.board.trips[0].sign===1)
  assert.deepEqual([back.board.trips.length,next.board.trips.length],[1,22])
  for(const {board,labels,pad} of visits){
    const call=pad.railStop.calls[0]
    assert.equal(board.platform,pad.railStop.number)
    assert.ok(board.trips.every(t=>t.sign===call.sign&&t.direction===call.direction&&t.line===call.line))
    assert.ok(labels.some(t=>t.includes(call.direction)),call.direction)
  }
  const first=back.board.trips[0]
  const terminus=visit(first.p,first.id,'1',true)
  assert.equal(terminus.station.railStop.layout,'terminus')
  assert.ok(terminus.labels.includes('Terminus'))
  assert.deepEqual(arrival(world,first),terminus.pad.p[0])
  const ticket=terminus.board.trips.find(t=>t.id===id)
  assert.equal(ticket.metres,first.metres)
  assert.deepEqual(arrival(world,ticket),next.pad.p[0])
  const {g}=terminus,before=g.clock
  assert.equal(g.prompt.item.id,terminus.pad.id)
  assert.ok(dist(g.p,terminus.pad.p[0])<.02)
  assert.ok(finishTrip(g,ticket))
  assert.equal(g.clock,before+ticket.minutes)
  const details=inspect(world,centre).features.find(f=>f.id===id)
  assert.equal(details.arrival.label,'Platform 1')
  assert.deepEqual(details.arrival.p,visits[0].pad.p[0])
})

test('the Northwick interchange boards regional rail without a duplicate post on the shared track',()=>{
  const hub=visit(world.home.stop,world.home.id+'/station')
  assert.equal(hub.station.railStop.layout,'interchange')
  assert.equal(hub.board.trips.length,5)
  assert.ok(hub.labels.includes('Change here'))
  const lines=hub.board.trips.map(t=>t.line).sort()
  assert.deepEqual(hub.pad.railStop.calls.map(c=>c.line).sort(),lines)
})

for(const [name,id,centre] of [
  ['Goldwall','p0/1/0/station',[59248.307,-2143.681]],
  ['Marshview','p0/2/0/station',[113021.496,17565.61]]
])test('the full '+name+' approach clears both shelter columns and the locker',()=>{
  const {station,g}=visit(centre,id)
  assert.equal(station.tags.name,name+' Station')
  assert.ok(g.space.get(g.p))
})

test('a coastal halt announces only the neighbouring calls, including the last return',()=>{
  const cape=coastalPlaces(world).find(t=>t.id==='cape/1')
  const {station,pad,board,labels}=visit(cape.stop,cape.id+'/halt')
  assert.equal(station.railStop.layout,'halt')
  assert.ok(labels.includes(cape.name+' · Halt'))
  assert.ok(!labels.includes('Change here')&&!labels.includes('Terminus'))
  assert.equal(board.platform,'1')
  assert.deepEqual(board.trips.map(t=>t.id).sort(),['cape/0/halt','cape/2/halt'])
  for(const ticket of board.trips){
    const call=pad.railStop.calls.find(c=>c.line===ticket.line)
    assert.equal(call.next,ticket.id)
    assert.equal(call.direction,ticket.direction)
    assert.ok(labels.some(s=>s.includes(ticket.direction)),ticket.direction)
    const destination=visit(ticket.p,ticket.id)
    assert.deepEqual(arrival(world,ticket),destination.pad.p[0])
    const back=destination.board.trips.find(t=>t.id===station.id)
    assert.equal(back.metres,ticket.metres)
    assert.deepEqual(arrival(world,back),pad.p[0])
    if(ticket.id==='cape/0/halt')assert.equal(destination.board.trips.length,1)
  }
})

test('the three Millhead services and the single northern terminus use their surveyed shelters',()=>{
  const hub=visit([37434.744,-43897.829],'p0/1/-1/station')
  const end=visit([5410.615,-96626.059],'p0/0/-2/station')
  assert.equal(hub.station.tags.name,'Millhead Station')
  assert.ok(hub.g.space.get(hub.g.p))
  assert.ok(hub.labels.includes('Change here'))
  assert.ok(end.labels.includes('Terminus'))
  assert.equal(end.board.trips.length,1)
  assert.equal(hub.board.trips.length,3)
  for(const call of hub.pad.railStop.calls)assert.ok(hub.labels.some(s=>s.includes(call.direction)))
  assert.deepEqual(hub.board.trips.map(t=>t.id).sort(),hub.pad.railStop.calls.map(c=>c.next).sort())
  for(const trip of [...hub.board.trips,...end.board.trips]){
    assert.equal(trip.name,trip.direction)
    assert.equal(trip.platform,'1')
  }
})

test('a nearby bus shelter and abandoned bag leave the full branch approach clear',()=>{
  const w=new World('Ember-Field')
  const cape=coastalPlaces(w).find(t=>t.id==='cape/5')
  const {station,board}=visit(cape.stop,cape.id+'/halt','1',false,new Land(w))
  assert.equal(station.railStop.layout,'halt')
  assert.deepEqual(board.trips.map(t=>t.id),['cape/4/halt'])
})

test('a surveyed pad keeps meadow and weeds off both sides of the sector boundary',()=>{
  const p=[62,0],u=[.8,.6],q=basis(p,u)
  const platform={p:[p],tags:{railway:'platform'},railStop:{u,size:14}}
  const station={p:[q(0,-3.5)],tags:{railway:'station'},railStop:{platforms:[platform]}}
  const patch={p:[0,21],u,w:8,d:4}
  const make=origin=>({origin,stations:[station,platform],cutouts:[patch],h:()=>0,near:new Batch(origin)})
  const west=make([0,0]),east=make([128,0])
  assert.deepEqual(stationAprons(west),stationAprons(east))
  assert.deepEqual(stationAprons(west).filter(a=>a.rail),[{p,u,w:14.8,d:3.9,rail:true}])
  assert(onApron(west,patch.p,0))
  const a=random(11),b=random(11)
  for(const sector of [west,east]){
    for(const x of [-6.99,6.99])for(const z of [-1.54,1.54]){
      const spot=q(x,z)
      assert(!onApron(sector,spot,0))
      assert(onApron(sector,spot,0,true))
      weeds(sector,spot,a)
      weeds(sector,q(x,3.45),b)
    }
    assert.equal(sector.near.n,32)
    assert.equal(a(),b())
  }
})
