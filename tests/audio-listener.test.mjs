import assert from 'node:assert/strict'
import test from 'node:test'
import {Sound} from '../src/audio.js'
import {closestThreats,insideCab,occupiedVehicle,ringingLure,spatial,trafficMix} from '../src/audio-space.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {paneKey} from '../src/windows.js'
import {flat,world} from './fixture.mjs'

const wall=(d,x=-8,end=8)=>({a:[x,-d],b:[end,-d],r:.055,h:3,y:0})
const lane=(...walls)=>world({},flat(0,0,walls))
const actor=(p,floorY=0)=>({p,hp:100,alert:2,speed:3,floorY})
const muted=()=>new Sound({captionMode:2,mute:true},()=>assert.fail('sampled a recording while muted'))
const labels=s=>s.captions.read()?.lines.map(l=>l.text)||[]
function trace(g){
  const cast=g.space.cast.bind(g.space),lengths=[]
  g.space.cast=(p,y,q,...args)=>{
    lengths.push(Math.hypot(p[0]-q[0],p[1]-q[1]))
    return cast(p,y,q,...args)
  }
  return lengths
}

test('sound stays behind one or two partitions at arm’s length and beyond the old ray limit',()=>{
  const clear=lane(),one=lane(wall(.55)),two=lane(wall(.55),wall(3))
  const rays=trace(two)
  for(const d of [1.37,1.39,4,36.99,37.01,54,170]){
    const source=[0,-d]
    const a=spatial(clear,source,0),b=spatial(one,source,0),c=spatial(two,source,0)
    assert.ok(b.gain<a.gain*.5&&b.cutoff<a.cutoff)
    if(d>3)assert.ok(c.gain<b.gain*.65&&c.cutoff<b.cutoff)
    const danger=spatial(two,source,0,true)
    assert.ok(danger.gain>b.gain&&danger.cutoff>b.cutoff)
  }
  assert.ok(Math.max(...rays)<=54.001)
})

test('opening a nearby door softens the shadow around the frame only if both paths are clear',()=>{
  const d=flat(0,0,[wall(2,-8,1),{...wall(2,1,2.72),door:'gate'},wall(2,2.72,8)])
  d.doors.push({id:'gate',a:[1,-2],b:[2.72,-2],p:[1.86,-2],y:0,w:1.72,u:[1,0],out:[0,1]})
  const g=world({},d),rays=trace(g)
  const across=()=>spatial(g,[0,-4],0)
  const closed=across()
  g.space.open.add('gate')
  rays.length=0
  const open=across()
  assert.ok(open.gain>closed.gain&&open.cutoff>closed.cutoff&&open.obstructed)
  assert.equal(rays.length,3)
  g.space.blocked.add('gate')
  assert.equal(across().gain,closed.gain)
  for(const depth of [1,3]){
    const other={...d,solids:[...d.solids,wall(depth,.6,1.2)]}
    const side=world({},other)
    side.space.open.add('gate')
    assert.equal(spatial(side,[0,-4],0).gain,closed.gain)
  }
})

test('glass stays glass across the street and opening each pane releases a separate filter',()=>{
  const cut={x:8,w:1.63,b:.755,h:1.72}
  const panes=[2,5].map(d=>{
    const w=wall(d)
    return {...w,glazing:{a:w.a,room:'shop',wall:d,y:0,u:[1,0],out:[0,-1],rise:3.2,levels:[[cut]]}}
  })
  const g=lane(...panes),at=d=>spatial(g,[0,-d],0)
  const both=at(23.99)
  assert.equal(at(24.01).transmission,both.transmission)
  assert.ok(both.transmission>spatial(lane(wall(2)),[0,-24],0).transmission)
  for(const [i,pane] of panes.entries()){
    g.brokenPanes[paneKey(pane.glazing,cut,0)]=true;g.glassVersion++
    const r=at(24.01)
    assert.ok(r.transmission>both.transmission&&r.cutoff>both.cutoff)
    assert.equal(r.obstructed,i===0)
  }
})

test('a street threat wins over a blocked pursuer, upper storey or separate station at bounded cost',()=>{
  const g=lane(wall(2)),rays=trace(g)
  const runner=actor([4,0]),behind=actor([1,-3])
  g.enemies=[behind,runner,actor([.2,0],6),{...actor([.1,0]),metro:'line'},
    {...actor([-.3,0]),ragdoll:{}},...Array.from({length:245},(_,i)=>actor([i%2?7:-7,-4]))]
  const q=closestThreats(g)
  assert.equal(q.count,248)
  assert.equal(q.closest,runner)
  assert.equal(q.right,runner)
  assert.equal(q.moving,runner)
  assert.ok(q.contact===q.nearest&&!q.contact.obstructed)
  assert.ok(rays.length<=18)
  const s=muted()
  s.update(g,true)
  const [line]=s.captions.read().lines
  assert.equal(line.text,'Running infected')
  assert.equal(line.direction,'Right')
})

test('traffic uses relative speed and traces at most four motors before selecting three',()=>{
  const clear=lane(),blocked=lane(wall(3)),cars=blocked.traffic.cars
  const car={id:'a',p:[0,-6],y:0,v:12,model:0,u:[0,1]}
  cars.set(car.id,car);clear.traffic.cars=cars
  const [open]=trafficMix(clear),[wallSide]=trafficMix(blocked)
  assert.ok(wallSide.gain<.5*open.gain&&wallSide.cutoff<open.cutoff)
  clear.velocity=[0,12]
  const [abreast]=trafficMix(clear)
  assert.ok(abreast.rate<open.rate)
  car.p=[0,6]
  assert.equal(trafficMix(clear)[0].rate,abreast.rate)
  for(let i=0;i<120;i++)cars.set(i,{...car,id:i,p:[0,-5]})
  const rays=trace(blocked)
  const mix=trafficMix(blocked)
  assert.equal(mix.length,3)
  assert.equal(mix[0].id,'a')
  assert.ok(rays.length>0&&rays.length<=12)
})

test('both seats get the engine after boarding, with cabin filtering only under a closed roof',()=>{
  for(const seat of ['driving','passenger']){
    const g=lane(),s=muted(),board={id:'c',seated:.05}
    const car=g.vehicles.c={id:'c',model:1,v:0,hp:100,fuel:3}
    g[seat]='c';g[seat==='driving'?'board':'rideBoard']=board
    assert.ok(!insideCab(g)&&!occupiedVehicle(g))
    const air=spatial(g,[0,-6])
    s.update(g,true)
    assert.ok(!labels(s).includes('Engine starts'))
    g.time+=.3;board.seated=.8;s.update(g,true)
    assert.ok(labels(s).includes('Engine starts'))
    assert.equal(occupiedVehicle(g),car)
    assert.ok(insideCab(g)&&spatial(g,[0,-6]).gain<air.gain)
    const close=spatial(g,[0,-1.27]),outside=spatial(g,[0,-1.29])
    assert.ok(Math.abs(close.gain-outside.gain)<.02&&Math.abs(close.cutoff-outside.cutoff)<250)
    g.time+=.3;car.v=10;car.skid=.94;s.update(g,true)
    assert.ok(labels(s).includes('Skidding'))
    g.time+=.3;car.fuel=0;s.update(g,true)
    assert.ok(labels(s).includes('Engine stops'))
    g.vehicles.c=orderVehicle(buildOrder('Windward','targa'))
    assert.ok(!insideCab(g))
    assert.equal(spatial(g,[0,-6]).gain,air.gain)
  }
})

test('a recurring lure stays on its deck and an inaudible repeat leaves no muted caption',()=>{
  const g=lane(),s=muted()
  g.space.metro=(_,y)=>y< -2
  g.lure={p:[4,0],y:-6,until:20}
  assert.equal(ringingLure(g),null)
  s.update(g,true)
  assert.ok(!labels(s).includes('Lure sounds'))
  g.time+=.3;g.lure={p:[4500,0],y:0,until:20}
  s.update(g,true)
  assert.ok(!labels(s).includes('Lure sounds'))
  g.time+=.3;g.lure.p=[4,0];s.update(g,true)
  assert.ok(labels(s).includes('Lure sounds'))
})
