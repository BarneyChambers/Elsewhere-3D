import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Space} from '../src/space.js'
import {rect,random,dir,add,dist2} from '../src/geo.js'
import {Horde} from '../src/horde.js'
import {listen} from '../src/infected-perception.js'
import {routePastPanels} from '../src/pocket-doors.js'

test('one room query matches individual capsule tests through doors, furniture and vehicle hulls',()=>{
  const x=8221257.9,z=-12566063.7,w=63,d=45
  const space=new Space(0,()=>.53)
  const vehicle={p:[x+6,z+7],id:'truck',y:0,u:dir(.7)}
  space.setDynamic([{...vehicle,vehicle,w:4.2,d:1.86,h:1.75},
    {p:[x+14,z+9],u:dir(-.41),y:0,id:'deck',hull:true,w:5,d:3.3,h:2}])
  const cabinet=rect([x+3,z+3],dir(-.62),2.4,1.38)
  const span=(a,b,extra)=>({a,b,h:2,r:.05,y:0,...extra})
  space.index({key:'block',cells:new Set(),doors:[]},[
    ...cabinet.map((a,k)=>span(a,cabinet[(k+1)%4],{shape:cabinet})),
    span([x+9,z+7],[x+12,z+8],{door:'panel',pocket:true}),
    span([x+5,z+6],[x+18,z+10],{y:3}),
    span([x+2,z+4],[x+10,z+1],{door:'exit'}),
    span([x+1,z+2],[x+20,z+9],{snapped:true}),
    span([x+12,z+2],[x+12,z+2],{r:.15})
  ])
  const visit=space.each.bind(space)
  for(const [step,y,route] of [[.435,0,null],[.312,0,routePastPanels],[.435,3,null]]){
    if(route)space.open.add('exit')
    const wall=new Uint8Array(w*d),expected=wall.slice()
    const point=i=>[x+i%w*step,z+Math.floor(i/w)*step]
    for(let j=1;j<d-1;j++)for(let i=1;i<w-1;i++){
      const k=i+j*w,p=point(k)
      expected[k]=+space.solid(p,y,.319,1.56,route)
      wall[k]=+space.solidVolume(p,y,.319,1.56,route)
    }
    let visits=0
    space.each=(...args)=>{visits++;return visit(...args)}
    space.floorWalls({x,z,width:w,height:d,wall,step,point},y,.319,1.56,route)
    space.each=visit
    assert.equal(visits,1)
    assert.ok(expected.includes(1))
    assert.deepEqual(wall,expected)
  }
})

test('collision lookup keeps moving and parked vehicle sides in resolution order across cells',()=>{
  const space=new Space(),r=random(4711)
  const cars=Array.from({length:14},(_,i)=>({id:'test-'+i,p:[r(-16,16),r(-16,16)],u:dir(r(-3,3)),y:1}))
  space.setDynamic(cars.map(vehicle=>({...vehicle,vehicle,w:4.4,d:1.8,h:1.6})))
  for(let i=0;i<80;i++){
    const car=cars[i%cars.length]
    car.p=[r(-12,12),r(-12,12)];car.u=dir(r(-3,3));space.reposition(car)
    for(const radius of [0,.4,1,2.75,2.76,11]){
      const p=i%4?car.p:[8,-8],seen=[]
      space.each(p,radius,s=>{seen.push(s.order)})
      const expected=space.dynamic.filter(s=>s.x0<=p[0]+radius&&s.x1>=p[0]-radius&&s.z0<=p[1]+radius&&s.z1>=p[1]-radius)
      assert.deepEqual(seen,expected.map(s=>s.order))
    }
  }
  space.setDynamic([])
  assert.equal(space.vehicleCells.size,0)
})

test('short sweeps skip distant vehicle walls without losing their insertion order, history or cell edges',()=>{
  const space=new Space(),r=random(732)
  const cars=Array.from({length:360},(_,i)=>({id:'car-'+i,p:[r(-200,200),r(-200,200)],u:dir(r(-3,3)),y:1}))
  space.setDynamic(cars.map(vehicle=>({...vehicle,vehicle,w:4.6,d:1.9,h:1.65})))
  const past=structuredClone(space.dynamic)
  for(let k=0;k<70;k++){
    const car=cars[k%15]
    car.p=[r(-18,18),r(-18,18)];car.u=dir(r(-3,3));space.reposition(car)
    for(const radius of [2.750001,3.1,6.75,10.75,23,330]){
      const p=k%3?car.p:[8,-8],seen=[]
      const cover=k%7===6?{dynamic:past}:null
      const expected=(cover?past:space.dynamic).filter(s=>s.x0<=p[0]+radius&&s.x1>=p[0]-radius&&s.z0<=p[1]+radius&&s.z1>=p[1]-radius)
      space.each(p,radius,s=>{seen.push(s.order)},null,null,cover)
      assert.deepEqual(seen,expected.map(s=>s.order))
    }
  }
  const far=space.dynamic.find(s=>s.x0>95),x=far.x0
  let visits=0
  Object.defineProperty(far,'x0',{get:()=>{visits++;return x}})
  space.each([0,0],9,()=>false)
  assert.equal(visits,0)
})

test('outdoor ground resolves a given storey only once and still honours doorsteps',()=>{
  const space=new Space()
  let lookups=0
  space.publicFloor=()=>null
  space.height=()=>5
  space.room=()=>{lookups++;return null}
  assert.equal(space.ground([1,2],5),5)
  assert.equal(lookups,1)
  space.stepAt=()=>({y:6})
  assert.equal(space.ground([1,2],5),6.01)
  assert.equal(space.ground([1,2]),6.01)
  assert.equal(lookups,2)
})

test('nearby containers follow a rolling wreck and disappear on removal',()=>{
  const space=new Space()
  const v={id:'wreck',model:1,p:[2,0],y:0,u:[1,0],wreck:true}
  space.setDynamic([{...v,vehicle:v,w:4.4,d:1.87,h:1.7}])
  const boot=space.nearby([0,0],'containers',1)[0]
  assert.equal(boot.id,'wreck')
  v.p=[18,0]
  space.reposition(v)
  assert.deepEqual(space.nearby([0,0],'containers',1),[])
  assert.equal(space.nearby([16,0],'containers',1)[0],boot)
  space.setDynamic([])
  assert.deepEqual(space.nearby([16,0],'containers',1),[])
})

test('a room can reach into an adjacent sector loaded before its owner and disappear on eviction',()=>{
  const space=new Space()
  const a={key:'0:0',origin:[0,0],solids:[],rooms:[],wrecks:[],features:[],shore:null}
  const room={p:rect([64,0],[1,0],8,10),box:[60,-5,68,5]}
  const b={...a,key:'1:0',origin:[128,0],rooms:[room]}
  const c={...a,key:'0:1',origin:[0,128]}
  space.add(a);space.add(c)
  assert.equal(space.room([63,0]),null)
  space.add(b)
  for(const x of [60.1,63,64,67])assert.equal(space.room([x,0]),room)
  space.remove(b.key)
  assert.equal(space.room([63,0]),null)
})

function sector(solids=[]){
  return {key:'0:0',origin:[0,0],solids,rooms:[],wrecks:[],features:[],shore:null,doors:[],containers:[]}
}
test('column sweeps and dense-cell bounds agree with unfiltered cells for movement and sight',()=>{
  class Reference extends Space{
    each(p,r,fn){return super.each(p,r,fn)}
  }
  const world=new Space(),reference=new Reference(),r=random(2345)
  const at=()=>[r(-48,48),r(-48,48)]
  const walls=Array.from({length:560},(_,i)=>{
    const a=at()
    return {a,b:i%3?add(a,dir(r(-3.15,3.15)),r(.02,8)):a,r:i%6?r(.02,.7):r(.7,2),
      entity:i+3000,y:r(-1.9,1.8),h:r(.23,2.7),snapped:i%13===0,door:i%9?null:'gate',fence:i%30===1}
  })
  for(const w of [world,reference]){
    w.add(sector(structuredClone(walls)))
    w.open.add('gate')
    w.setDynamic([{id:'truck',p:[-8,8],u:[1,0],w:5,d:2,y:.1,h:2.8}])
  }
  for(let k=0;k<2500;k++){
    if(k===1250)for(const w of [world,reference])w.blocked.add('gate')
    const p=at(),q=k%3?add(p,dir(r(-3.15,3.15)),r(.001,6)):at()
    if(k%7===0)q[0]=p[0]
    if(k%11===0)q[1]=p[1]
    const args=[p,r(-1,2),q,r(-1,3),r(0,.51),k%2?'truck':null,k%3===0]
    assert.equal(world.cast(...args),reference.cast(...args))
    const step=[p,[r(-.33,.33),r(-.33,.33)],r(-1,1),r(.18,.55),r(.2,2)]
    assert.deepEqual(world.move(...step),reference.move(...step))
  }
})
test('a synchronous hearing sample rechecks the last wall and stops on the first obstruction',()=>{
  const space=new Space(),g={space,time:1},z={p:[-12,1]}
  space.add(sector([{a:[1,-12],b:[1,12],r:.1,y:0,h:2,door:'shelter'}]))
  const cue=i=>({at:1,until:4,radius:44,y:0,p:[15,i*.01]})
  const sounds=Array.from({length:280},(_,i)=>cue(i))
  const each=space.each.bind(space)
  let sweeps=0
  space.each=(...args)=>{sweeps++;return each(...args)}
  assert.equal(listen(g,z,0,sounds),sounds[100])
  assert.equal(sweeps,1)
  // Another direction lacks the obstruction. A cue beyond the partition
  // can take precedence again immediately after the door opens.
  const free={...cue(100),p:[-12,33]}
  sounds.unshift(free)
  assert.equal(listen(g,z,0,sounds),free)
  space.open.add('shelter')
  assert.equal(listen(g,z,0,sounds),sounds[101])
})
test('hearing agrees with nearest-hit traces across dense walls, parked vehicles and latches',()=>{
  const space=new Space(),r=random(3446),at=()=>[r(-48,48),r(-48,48)]
  const walls=Array.from({length:580},(_,i)=>{
    const a=at()
    return {a,b:i%3?add(a,dir(r(-3.15,3.15)),r(.02,8)):a,r:r(.02,.65),
      entity:i+1,y:r(-1,2),h:r(.15,3),snapped:i%15===0,door:i%9?null:'gate',fence:i%5===1}
  })
  space.add(sector(walls))
  space.setDynamic([{id:'truck',p:[2,8],u:[1,0],w:5,d:2,y:0,h:3}])
  for(let j=0;j<32;j++){
    const probe={},p=at(),y=r(-1,2)
    if(j===12)space.open.add('gate')
    for(let i=0;i<400;i++){
      const q=i%3?at():add(p,dir(r(-3.15,3.15)),r(.0001,6))
      const args=[p,y,q,r(-1,2),.035,j%2?'truck':null,true]
      assert.equal(space.cast(...args,false,null,null,probe)<.999,space.cast(...args)<.999)
    }
    assert(probe.wall)
  }
})
test('a later floor and a replaced prop are visible after the cell was scanned',()=>{
  const w=new Space(),wall=x=>({a:[x,1],b:[x,4],r:.1,y:0,h:2}),d=sector([wall(6),wall(5),wall(4)])
  w.add(d)
  const cast=()=>w.cast([1,2],1,[3,2],1,.1)
  assert.equal(cast(),1)
  const cell=Array.from(w.cells.values())[0]
  cell.splice(1,1)
  w.index(d,[wall(2)])
  assert.ok(cast()<.5)
  w.index(d,[wall(1.5)])
  assert.ok(cast()<.25)
  w.remove(d.key)
  assert.equal(cast(),1)
})
test('local pickup queries preserve order and update after changes to a crowded sector',()=>{
  const w=new Space(),d=sector(),r=random(255)
  d.containers=Array.from({length:350},(_,id)=>({p:[r(-64,64),r(-64,64)],id}))
  w.add(d)
  const check=p=>{
    for(const radius of [1,3,4,4.001,8,8.1,18,20,20.001,54,56,56.001,120]){
      const scan=d.containers.filter(f=>dist2(p,f.p)<=radius**2)
      assert.deepEqual(w.nearby(p,'containers',radius),scan)
    }
  }
  for(const p of [[0,0],[-16,16],[-15,-32],[64,64],[-64,-64],[40,24],[7.999,0],[-8.001,-64]])check(p)
  d.containers.push({p:[0,0],id:351});check([0,0])
  d.containers=d.containers.slice(1);check([0,0])
  d.containers[0].p=[0,0];w.vicinity.delete(d.containers);check([0,0])
})
test('crowd cells retain exact coordinates and forget neighbours after a move',()=>{
  const z=(x,y)=>({p:[x,y],hp:10,alert:0,floorY:0})
  const a=z(-.2,.2),b=z(.4,.2),far=z(.4+128*1.52,.2)
  const g={p:[0,0],space:new Space(),enemies:[a,b,far]},horde=new Horde(g)
  horde.organize()
  assert.ok(horde.separation(a)[0]<0)
  horde.warn(a)
  assert.ok(b.alert>0)
  assert.equal(far.alert,0)
  b.p=[-40,-10];horde.organize()
  assert.deepEqual(horde.separation(a),[0,0])
  far.p=[.2,.2];far.floorY=3;horde.organize()
  assert.deepEqual(horde.separation(a),[0,0])
})
