import test from 'node:test'
import assert from 'node:assert/strict'
import {world,input,flat} from './fixture.mjs'
import {add,normal,facing,dist,tileAt,turn,sub,dot} from '../src/geo.js'
import {infected} from '../src/horde.js'
import {Game} from '../src/game.js'
import {roadSpeed} from '../src/chassis.js'
import {serviceBay,estimate,garageVisit} from '../src/garage.js'
import {campSource,camper,makeCaravan,hitch,socket,caravanHit,towFraming} from '../src/caravan.js'
import {shell,galleyCover,touringWheel} from '../src/caravan-body.js'
import {couple,hitchGuide,workshopTrailer,vacantHitch,followAxle} from '../src/tow.js'
import {vicinity,takeNearby} from '../src/vicinity.js'

function ride(model=0,walls=[],attached=true){
  const g=world({mode:'explore',testKit:false},flat(0,0,walls))
  for(let i=-1;i<=1;i++)for(let j=-2;j<=1;j++)if(i||j)g.integrate(flat(i,j))
  const v={id:'estate',type:'car',p:[0,0],u:facing(0),y:0,yaw:0,model,v:0,hp:100,fuel:96,modified:true}
  g.vehicles[v.id]=v;g.driving=v.id;g.camYaw=g.yaw=0;g.reindex()
  const t=attached?workshopTrailer(g,v,'a'):null,sounds=[]
  g.sound=name=>sounds.push(name)
  const go=(duration,key={},hz=60,fn)=>{
    for(let i=0;i<Math.round(duration*hz);i++){
      const dt=1/hz
      g.time+=dt;g.tick++;g.motor({...input,...key},dt)
      if(t&&v.tow){
        assert(dist(hitch(v),socket(t))<.000001)
        assert(Math.abs(turn(v.yaw,t.yaw))<=camper.limit+1e-6)
        assert(Number.isFinite(t.bank+t.pitch+t.y+t.travel))
      }
      fn?.()
    }
  }
  return {g,v,t,sounds,go}
}

test('the axle rolls on an arc, stays still while parked and retraces in reverse',()=>{
  const {v,t}=ride()
  const old=socket(t),ball=add(add(hitch(v),v.u,1.98),normal(v.u),.716)
  const next=followAxle(t,ball)
  assert(Math.abs(dot(sub(next.p,t.p),normal(facing((t.yaw+next.yaw)*.5))))<1e-9)
  assert(dist(next.p,followAxle(next,ball).p)<1e-10)
  assert(dist(t.p,followAxle(next,old).p)<1e-10)
})

test('the loaded outfit accelerates and stops more slowly, leans in turns and survives full lock in reverse',()=>{
  for(const model of [0,1,2,3]){
    const solo=ride(model,[],false),empty=ride(model),full=ride(model)
    full.g.cache[full.t.id]={water:153}
    for(const r of [solo,empty,full])r.go(3,{w:true})
    assert(solo.v.v>empty.v.v&&empty.v.v>full.v.v)
    const brake=r=>{
      r.v.v=17
      const p=r.v.p.slice()
      for(let i=0;i<360&&r.v.v>.09;i++)r.go(1/60,{s:true})
      return dist(r.v.p,p)
    }
    assert(brake(full)>brake(solo)+1.38)
    for(const hz of [30,60,144])for(const steer of ['a','d']){
      const {v,t,go}=ride(model)
      go(2.28,{s:true,[steer]:true},hz)
      assert(Math.abs(t.bend)>1.02)
      assert.equal(v.v,0)
      go(1.88,{w:true},hz)
      assert(Math.abs(t.bend)<.098&&v.v>7)
      let lean=0
      go(1.19,{w:true,[steer]:true},hz,()=>{lean=Math.max(lean,Math.abs(t.bank))})
      assert(lean>.041)
    }
  }
})

test('a real hit on the caravan stops both bodies and produces one impact',()=>{
  const s={a:[-4,13],b:[4,13],h:2,y:0,r:.05}
  const {v,t,go,sounds}=ride(1,[s])
  go(3.18,{s:true})
  assert(v.hp<100)
  assert.equal(sounds.filter(n=>n==='crash').length,1)
  assert(!caravanHit(t,s))
  assert.equal(roadSpeed(v),0)
  assert(t.p[1]>10.8&&t.p[1]<11.15)
  go(1.5,{w:true})
  assert(v.v>8)
})

test('shallow side contact at the corner of an angled wreck deflects without a frame-dependent head-on stop',()=>{
  const s={a:[2.518,-27.188],b:[.929,-28.174],h:1.72,y:0,r:.055}
  const e={a:s.b,b:[3.254,-31.921],h:s.h,y:0,r:s.r}
  for(const hz of [30,60,96,144,240,300])for(const speed of [21,22,26.47,28,33,37.17]){
    const {v,t,go}=ride(0,[{...s},{...e}])
    v.v=speed
    let max=0
    go(2,{w:true},hz,()=>{
      assert(!caravanHit(t,s)&&!caravanHit(t,e))
      max=Math.max(max,Math.abs(t.bend))
    })
    assert(max>.018&&max<.157)
    assert.equal(v.hp,100)
    assert(v.v>18)
  }
})

test('a reversing caravan contacts an infected even when the car has not reached it',()=>{
  const {v,t,g}=ride(1)
  v.v=t.v=-8
  const z=infected('crossing',[.1,9],1)
  z.wait=2;z.hp=100;g.enemies=[z]
  for(let i=0;i<22&&!z.ragdoll;i++)g.update(1/60,{...input,s:true})
  assert.equal(z.ragdoll?.carId,t.id)
  assert(z.hp<100&&v.hp<100)
  assert(dist(z.p,v.p)>4.9)
})

test('unhitching leaves a solid, stationary camp and a second car can take it away',()=>{
  const {g,v,t,go}=ride(3)
  assert(couple(g));assert(!v.tow&&!t.puller)
  assert(g.space.solid(t.p,0))
  const anchor=t.p.slice()
  assert(towFraming(g,v).amount===1)
  go(1.57,{w:true})
  assert(!couple(g));assert(!towFraming(g,v))
  assert.deepEqual(t.p,anchor)
  const b={...v,id:'van',model:2,p:[0,-.81],v:0,spin:0,lateral:0}
  g.vehicles[b.id]=b;g.driving=b.id;g.reindex()
  assert(hitchGuide(g,b)?.ready)
  assert(couple(g))
  assert.equal(t.puller,b.id)
  assert.equal(b.tow,t.id)
  assert(dist(socket(t),hitch(b))<.00001)
})

test('the road kitchen and food locker only work when reached on foot',()=>{
  const {g,t,v}=ride()
  g.cache[t.id]={beans:2,apple:2}
  assert(!campSource(g))
  g.driving=null;g.p=add(t.p,normal(t.u),2.09);g.camYaw=-Math.PI/2;g.room=null
  g.equip={back:'ruck'};g.bag={ruck:1,water:2,rice:1}
  const source=campSource(g)
  assert(source&&g.hob?.caravan&&g.atFire)
  assert(vicinity(g).some(a=>a.f.caravan))
  assert.equal(takeNearby(g,t.id,'beans'),1)
  g.craft('stew');assert.equal(g.bag.stew,2)
  assert.equal(g.transfer(source,'stew',1,true),1)
  const expiry=g.storedExpiry[t.id].stew
  assert(expiry>g.clock)
  assert.equal(g.transfer(source,'stew',1),1)
  assert.equal(g.perishable.stew,expiry)
  g.structures.push({id:'screen',y:0,h:1.93,w:2,d:.09,u:t.u,p:add(t.p,normal(t.u),1.438)})
  g.reindex()
  assert(!g.atFire);assert(!campSource(g))
  assert.equal(takeNearby(g,t.id,'beans'),0)
  g.structures=[];g.p=v.p;g.reindex()
  assert(!campSource(g))
})

test('a workshop couples once, charges the correct stores and rejects a blocked pitch',()=>{
  const {g,v}=ride(1,[],false)
  const pump={type:'garage',station:'s',name:'Comet',centre:[0,0],u:[1,0],p:[2.58,0],y:1.13,reserve:100,limit:2}
  g.space.get(v.p).fixtures.push(pump)
  g.bag={coins:4,parts:1};g.cache['boot/estate']={coins:2}
  assert(vacantHitch(g,v))
  g.structures.push({id:'crate',w:.76,d:.74,h:1,p:[0,5.71],y:0,u:[1,0]})
  g.reindex()
  assert(!vacantHitch(g,v))
  assert(!serviceBay(g,pump,'tour'))
  assert.equal(g.bag.coins,4);assert(!v.tow)
  g.structures=[];g.reindex()
  assert(serviceBay(g,pump,'tour'))
  assert(v.tow&&g.caravans[v.tow])
  assert(!g.bag.coins&&!g.cache['boot/estate'].coins&&!g.bag.parts)
  assert(couple(g));assert(!v.tow)
  assert.equal(estimate(g,garageVisit(g,pump),'tour').error,'Sold')
})

test('a moving game save restores the hitch, tilt, cargo and exact path through the next turn',()=>{
  const {g,v,t,go}=ride(2)
  g.cache[t.id]={wood:14,beans:1}
  go(1.9,{w:true});go(.49,{d:true,w:true})
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  const h=new Game({seed:g.seed,town:g.town,p:g.p,centre:g.centre,yaw:g.yaw},{saved,mode:'explore'})
  for(let i=-1;i<=1;i++)for(let j=-2;j<=1;j++)h.integrate(flat(i,j))
  for(let i=0;i<110;i++){
    const controls={...input,w:true,a:i<22}
    g.motor(controls,1/60);h.motor(controls,1/60)
  }
  assert(dist(v.p,h.p)<.000001)
  assert(dist(t.p,h.caravans[t.id].p)<.000001)
  assert.deepEqual(g.cache[t.id],h.cache[t.id])
  assert.equal(h.vehicles[h.driving].tow,t.id)
  assert.equal(g.space.coaches.size,1)
})

test('a generated pair shares one owner on reload and moving it does not leave a duplicate',()=>{
  const d=flat()
  const v={id:'family',p:[0,0],y:0,yaw:0,u:facing(0),model:1}
  const t=makeCaravan(v,'tour/family')
  d.vehicles=[v];d.caravans=[t]
  const g=world({mode:'explore'},d)
  assert(g.vehicles.family.tow)
  assert(!Object.keys(g.snapshot().caravans).length)
  g.unload(tileAt(t.p));assert(!g.caravans[t.id])
  g.integrate(structuredClone(d))
  g.driving=v.id;g.vehicles.family.modified=true
  assert(couple(g))
  const anchor=g.caravans[t.id].p.slice()
  g.unload(d.key);g.integrate(d)
  assert(!g.vehicles.family.tow)
  assert.deepEqual(g.caravans[t.id].p,anchor)
  assert.equal(Object.keys(g.caravans).length,1)
})

test('both detail bands and all five holiday liveries have bounded, finite geometry',()=>{
  for(const k of [0,1,2,3,4]){
    const large=shell(k,true),small=shell(k,false)
    assert(small.indices.length<large.indices.length)
    for(const mesh of [large,small,galleyCover(k),touringWheel()]){
      assert(mesh.data.every(Number.isFinite))
      assert(mesh.indices.length<22000)
      assert(mesh.indices.every(i=>i*10<mesh.data.length))
    }
  }
})
