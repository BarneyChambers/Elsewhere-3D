import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {RoadLife} from '../src/road-life.js'
import {startingSectors} from '../src/travel-load.js'
import {add,dot,facing,right,sub} from '../src/geo.js'
import {carPair} from '../src/car-pair.js'
import {carSpec} from '../src/range.js'

const seed='Halcyon',p=[437.11425002688554,999.0235272995349],yaw=2.9835793438620133
const u=facing(yaw),n=right(yaw),way='p0/0/0~p0/0/1:0'
const span=q=>dot(sub(q,p),u),offset=q=>dot(sub(q,p),n)
const road=(d,x=0)=>add(add(p,u,d),n,x)
const before=way+'/1/22/9',after=way+'/1/22/10'

// Keep the physical car, both parked decks and the natural traffic stream.
// Drive the follower along a measured path to isolate clearance from tyre
// slip and braking input. A player holding one fixed offset cannot pass.
function sweep(deck,tune,side){
  const at=span(deck.v.p)
  let hits=0
  for(let i=-120;i<=120;i++)if(carPair({p:road(at+i*.05,side),u},deck,tune))hits++
  return hits
}

test('A57 preview traffic passes the angled kerbside cars and resumes when sector 4:10 arrives',t=>{
  const land=new Land(new World(seed))
  const g=new Game({seed,p:p.slice(),town:'street',centre:p.slice(),yaw},{mode:'explore',nonce:1701,testKit:false})
  g.traffic=new RoadLife(g,null,{preview:true})
  for(const [i,j] of startingSectors(p))g.integrate(land.generate(i,j,0,'explore'))
  g.readyAtSpawn()
  const {traffic,space}=g,{sim,cars}=traffic
  const c=sim.travellers.find(a=>a.id==='street/16')
  assert.ok(c&&c.edge.way===way&&Math.abs(span(c.p)-55.206)<.05)
  const v=cars.get(c.id),nominal=c.edge.offset
  assert.equal(c.edge.width,9)
  assert.ok(nominal>2&&nominal<2.2)
  const driver={id:'drive/stream',model:0,hp:100,fuel:95,modified:true,v:13.5,u,yaw,p:road(0,1.54)}
  g.driving=driver.id
  g.vehicles[driver.id]=driver
  driver.y=space.height(driver.p)
  g.p=driver.p;g.y=driver.y
  g.reindex()
  const tune=carSpec(driver),lead=carSpec(v)
  const checkBay=(id,at)=>{
    const deck=space.decks.get(id)
    assert.ok(deck&&Math.abs(span(deck.v.p)-at)<.1)
    const side=offset(deck.v.p)
    assert.ok(side>3&&side<3.3)
    assert.ok(sweep(deck,tune,nominal)>0)
    assert.ok(sweep(deck,tune,1.54)>0)
    assert.equal(sweep(deck,tune,.8),0)
    t.diagnostic(id+' at '+at+' m, '+side.toFixed(2)+' m right of centre')
  }
  checkBay(before,211.9)
  assert.ok(!space.decks.has(after))
  let distance=0,stoppedAt
  const passed=new Set()
  for(let i=1;i<=27*20;i++){
    if(i===371){
      g.integrate(land.generate(4,10,0,'explore'))
      checkBay(after,233.9)
    }
    const next=Math.min(span(c.p)-10,distance+.05*13.68)
    driver.v=(next-distance)*20
    distance=next
    driver.p=road(next,1.54-.74*Math.min(1,Math.max(0,(next-165)/25)))
    driver.y=space.height(driver.p)
    g.p=driver.p;g.y=driver.y
    space.reposition(driver)
    g.time+=.05
    traffic.update(g,.05)
    assert.equal(cars.get(c.id),v)
    assert.ok(!carPair(driver,space.decks.get(c.id),tune),'following clearance at '+i/20)
    for(const id of [before,after]){
      const deck=space.decks.get(id)
      if(!deck)continue
      assert.ok(!carPair(v,deck,lead),c.id+' hit '+id+' at '+i/20)
      assert.ok(!carPair(driver,deck,tune),'follower hit '+id+' at '+i/20)
      if(Math.abs(span(c.p)-span(deck.v.p))<4.7){
        assert.ok(offset(c.p)>0&&offset(c.p)<1.1,'moved out before passing')
        assert.ok(c.speed<=4.76)
        passed.add(id)
      }
    }
    if(i===299){
      assert.ok(Math.abs(span(c.p)-209.85)<.1)
      assert.equal(c.waiting,'passing')
      assert.ok(c.speed>4)
    }
    if(i===340)stoppedAt=span(c.p)
    if(i>=340&&i<=370){
      assert.equal(c.speed,0)
      assert.equal(c.waiting,'end')
      assert.equal(span(c.p),stoppedAt)
      assert.ok(stoppedAt>216&&stoppedAt<217)
    }
    if(i===371)assert.ok(c.speed>0&&span(c.p)>stoppedAt,'resumed on the next traffic step')
  }
  assert.deepEqual([...passed],[before,after])
  assert.ok(span(c.p)>250&&distance>240)
  assert.ok(Math.abs(offset(c.p)-nominal)<.05)
  t.diagnostic('Stopped at '+stoppedAt.toFixed(2)+' m, reached '+span(c.p).toFixed(2)+' m without deck contacts')
})
