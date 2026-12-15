import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {courtPlan,gateSites} from '../src/courtyards.js'
import {add,centerBox,dist2,heading,inShape,line,normal,polygon,rect,segDist2,tile,tileAt} from '../src/geo.js'
import {Game} from '../src/game.js'
import {T} from '../src/mesh.js'
import {Land} from '../src/tiles.js'
import {localCounter,marketDay} from '../src/trade.js'
import {withinReach} from '../src/vicinity.js'

const seed='Salt-1XQQGTC',p=[13674687.4,1433636.4]
test('the photographed block keeps its buildings, one clock and independently accessible market stalls',()=>{
  const w=new World(seed),l=new Land(w),g=new Game({seed,p,centre:p,town:'गोविंदविहार',yaw:0},{mode:'explore'})
  const features=w.query(centerBox(p,175),19)
  const f=features.find(f=>f.tags.landuse==='retail'&&inShape(p,f))
  const plan=courtPlan(f,features,w.s)
  assert.equal(plan.kind,'clock')
  assert(plan.room>30)
  const stalls=plan.nodes.filter(o=>o.type==='stall')
  assert(stalls.length>=8)
  assert.equal(new Set(stalls.map(o=>o.seller)).size,8)
  const data=[...new Set(plan.nodes.map(o=>tileAt(o.p)))].map(k=>{
    const d=l.generate(...k.split(':').map(Number),0)
    g.integrate(d)
    return d
  })
  assert(data.length>1)
  assert.equal(data.flatMap(d=>d.squares).filter(c=>dist2(c.p,plan.p)<.01).length,1)
  const clock=data.find(d=>d.key===tileAt(plan.p))
  let faces=0
  for(let i=8;i<clock.base.data.length;i+=10)if(clock.base.data[i]===T.clock)faces++
  assert.equal(faces,16)
  const fittings=data.flatMap(d=>d.fixtures).filter(f=>f.id?.startsWith(plan.id))
  assert(fittings.some(f=>f.type==='seat')&&fittings.some(f=>f.type==='water'))
  const goods=data.flatMap(d=>d.containers).filter(f=>f.court&&f.id.startsWith(plan.id))
  assert.equal(goods.length,stalls.length)
  for(const node of stalls){
    const stock=goods.find(f=>f.id===node.id)
    const front=normal(node.u)
    g.p=add(stock.p,front,-1.43)
    g.y=g.space.height(g.p);g.camYaw=heading(front)
    assert(!g.space.solid(g.p,g.y,.32,1.84))
    g.updateContext()
    assert.equal(g.prompt?.item,stock)
    assert(withinReach(g,stock))
    assert.equal(localCounter(g),stock)
    assert(Object.keys(g.peekLoot(stock)).length)
    assert.deepEqual(marketDay(g,stock),marketDay(g,stock))
    const sector=data.find(d=>d.key===tileAt(node.p))
    assert(sector.labels.some(l=>l.text===stock.name.toUpperCase()))
  }
  // World generation and collision data do not depend on which side was seen first.
  const rebuilt=new Land(new World(seed)).generate(tile(plan.p[0]),tile(plan.p[1]),0)
  assert.deepEqual(rebuilt.containers.filter(c=>c.court),clock.containers.filter(c=>c.court))
})
test('the souq gates leave a clear passage and all eight traders accessible',()=>{
  const p=[-12020966.3,3316704.11]
  const w=new World(seed),land=new Land(w)
  const fs=w.query(centerBox(p,181),19)
  const area=fs.find(f=>f.id==='p1/-766/211/bge7bpx~aba/use')
  const plan=courtPlan(area,fs,w.s)
  const gates=gateSites(plan,fs)
  assert.equal(gates.length,2)
  assert.deepEqual(gates,gateSites(plan,fs.slice().reverse()))
  const g=new Game({seed,p,centre:p,town:'سوق الأمل',yaw:0},{mode:'explore'})
  const sector=land.generate(...p.map(tile),0)
  g.integrate(sector)
  for(const gate of gates){
    for(const x of [-1.68,0,1.68])for(let step=-4;step<=4;step++){
      const test=add(add(gate.p,gate.u,x),normal(gate.u),step*.45)
      assert(!g.space.solid(test,g.space.height(test),.32,1.84))
    }
    for(const sign of [-1,1]){
      const pier=add(gate.p,gate.u,sign*2.48)
      assert(g.space.solid(pier,g.space.height(pier),.32,1.84))
    }
  }
  const goods=sector.containers.filter(c=>c.court&&c.id.startsWith(plan.id))
  assert.equal(goods.length,8)
  for(const stock of goods){
    const node=plan.nodes.find(n=>n.id===stock.id)
    const front=normal(node.u)
    g.p=add(stock.p,front,-1.43)
    g.y=g.space.height(g.p);g.camYaw=heading(front)
    assert(!g.space.solid(g.p,g.y,.32,1.84))
    g.updateContext()
    assert.equal(g.prompt?.item,stock)
    assert(withinReach(g,stock))
    assert(sector.labels.some(l=>l.text===stock.name.toUpperCase()&&l.style?.rtl&&/\p{Script=Arabic}/u.test(l.style.local)))
  }
  for(const mesh of [sector.base,sector.near]){
    assert.ok(mesh.data.every(Number.isFinite))
    assert.ok(mesh.indices.every(i=>i<mesh.data.length/10))
  }
})

test('two-sided plazas keep public routes, water, buildings and inner courtyards clear regardless of query order',()=>{
  const rectAt=(x,z,w,d)=>rect([x,z],[1,0],w,d)
  const block=polygon('border/use',rectAt(0,0,188,141),{landuse:'commercial'})
  const water=polygon('water',rectAt(32,11,23,29),{natural:'water'})
  const house=polygon('house',rectAt(-62,-45,36,34),{building:'house'})
  const road=line('way',[[0,-93],[0,93]],{highway:'residential',width:'7'})
  block.holes=[rectAt(-64,26,31,21)]
  const features=[house,road,water,block]
  const kinds=new Set()
  for(let seed=0;seed<14;seed++){
    const court=courtPlan(block,features,seed)
    assert.deepEqual(court,courtPlan(block,features.slice().reverse(),seed))
    kinds.add(court.kind)
    const {nodes}=court
    for(let i=0;i<nodes.length;i++){
      const o=nodes[i]
      assert(inShape(o.p,block))
      assert(!inShape(o.p,house)&&!inShape(o.p,water))
      assert(Math.abs(o.p[0])>=o.r+3.5)
      for(const ring of [block.p,block.holes[0],water.p,house.p]){
        for(let k=0;k<ring.length;k++)assert(segDist2(o.p,ring[k],ring[(k+1)%ring.length])>=o.r**2)
      }
      for(let j=0;j<i;j++)assert(dist2(o.p,nodes[j].p)>=(o.r+nodes[j].r+1.4)**2)
    }
  }
  assert(kinds.size>1)
  const garage=polygon('full',block.p,{amenity:'parking'})
  assert.equal(courtPlan(block,[block,garage],12),undefined)
})
