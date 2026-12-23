import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat} from './fixture.mjs'
import {dist} from '../src/geo.js'
import {dropPoint,dropRadius} from '../src/stock/placing.js'
import {takeNearby,vicinity,withinReach} from '../src/vicinity.js'
import {looseId} from '../src/stock/loose.js'

function spaced(g){
  for(const [i,a] of g.drops.entries()){
    assert.ok(withinReach(g,a),a.id)
    for(const b of g.drops.slice(i+1)){
      const min=dropRadius(looseId(g,a))+dropRadius(looseId(g,b))
      assert.ok(dist(a.p,b.p)>min,a.id+' overlaps '+b.id)
    }
  }
}

test('dropping a mixture of sizes uses the view direction and never shifts earlier drops',()=>{
  const g=world({testKit:false})
  g.camYaw=Math.PI/2
  const first=g.drop('water',2)
  assert.ok(first)
  const before=structuredClone(g.drops[0])
  assert.ok(before.p[0]>.7&&Math.abs(before.p[1])<1e-7)
  for(const id of ['pie','deskFan','braveBear','stampBook','found_toque','fw144','milk','found_chefJacket','kit','tapeDeck','spare']){
    assert.ok(g.give(id)&&g.drop(id),id)
    assert.deepEqual(g.drops[0],before)
  }
  spaced(g)
  assert.equal(vicinity(g).length,g.drops.length)
  const h=world({testKit:false,saved:structuredClone(g.snapshot())})
  spaced(h)
  assert.deepEqual(h.drops.map(d=>d.p),g.drops.map(d=>d.p))
  assert.equal(takeNearby(h,before.id,'water',2),2)
  assert.equal(h.drops.length,g.drops.length-1)
  assert.equal(takeNearby(h,before.id,'water',2),0)
})

test('even a very low wall blocks a drop, with openings behind and to the side still available',()=>{
  for(const height of [.26,2.4]){
    const g=world({},flat(0,0,[{a:[-4,-.52],b:[4,-.52],y:0,h:height,r:.035}]))
    for(let i=0;i<13;i++){
      const p=dropPoint(g,'water')
      assert.ok(p[1]>-.36)
      assert.ok(!g.space.solid(p,0,.15,.45))
      g.addDrop(p,'dropped',null,{water:1})
    }
    spaced(g)
  }
})

test('a possible floor must have room at its edges, an unbroken path, and stay on the same level',()=>{
  for(const gap of ['height','water','streaming','room','edges']){
    const g=world(),s=g.space
    if(gap==='height')s.ground=p=>p[1]<-.48?-3:0
    if(gap==='water')s.water=p=>p[1]<-.35&&p[1]>-.62
    if(gap==='room')s.room=p=>p[1]<-.4?{id:'neighbour'}:null
    if(gap==='edges')s.water=p=>p[1]<-1
    if(gap==='streaming'){
      const get=s.get.bind(s)
      s.get=p=>p[1]<-.3?undefined:get(p)
    }
    assert.ok(g.drop('water'))
    const f=g.drops.at(-1)
    assert.ok(f.p[1]>-.89,gap)
    assert.equal(f.y,.12,gap)
    assert.ok(withinReach(g,f),gap)
  }
})

test('blocked on every side, a drop stays at the player and keeps its expiry and quantity',()=>{
  const corners=[[-.43,-.43],[.43,-.43],[.43,.43],[-.43,.43]]
  const g=world({},flat(0,0,corners.map((a,i)=>({a,b:corners[(i+1)%4],y:0,r:.04,h:2}))))
  assert.ok(g.give('milk',2))
  const expiry=g.perishable.milk
  for(const n of [0,.5,NaN,'1',-1,3])assert.equal(g.drop('milk',n),false)
  assert.equal(g.drops.length,0)
  assert.ok(g.drop('milk',2))
  const f=g.drops.at(-1)
  assert.deepEqual(f.p,g.p)
  assert.equal(g.storedExpiry[f.id].milk,expiry)
  assert.equal(takeNearby(g,f.id,'milk',2),2)
  assert.equal(g.perishable.milk,expiry)
})

test('the same view and occupied floor give identical positions and leave authored coordinates alone',()=>{
  const sample=()=>{
    const g=world(),original=[0,-.94]
    const f=g.addDrop(original,'dropped',null,{kit:1,water:1})
    for(let i=0;i<32;i++)g.addDrop(dropPoint(g,'tomato'),'dropped',null,{tomato:2})
    spaced(g)
    assert.deepEqual(f.p,original)
    return g.drops.map(d=>d.p)
  }
  assert.deepEqual(sample(),sample())
})
