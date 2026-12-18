import test from 'node:test'
import assert from 'node:assert/strict'
import {boatOrder,boatTypes} from '../src/boats/catalogue.js'
import {makeBoat} from '../src/boats/motion.js'
import {boatSnapshot,restoreBoats,validFleet} from '../src/boats/records.js'

function trip(){
  const g={}
  restoreBoats(g)
  for(const {key} of boatTypes){
    const id='boat/marina/'+key
    const b=makeBoat({id,order:boatOrder(71,{key}),p:[73672.2,313.18],y:0,yaw:.7,site:'marina',water:'sea'})
    b.modified=true
    g.boats.set(id,b)
  }
  const b=g.helm=g.boats.values().next().value
  Object.assign(b,{v:3.16,spin:.23,drift:-.32,distance:6619,fuel:12,hp:87,lights:true,first:true,crew:true})
  b.debug={back:b}
  const s={p:b.p.slice()}
  boatSnapshot(g,s)
  return {b,g,s}
}

test('legacy trips and untouched generated boats carry no fleet payload',()=>{
  assert.ok(validFleet({}))
  const {g}=trip(),s={}
  g.helm=null
  for(const b of g.boats.values())b.modified=false
  boatSnapshot(g,s)
  assert.deepEqual(s,{})
  restoreBoats(g)
  assert.equal(g.boats.size,0)
  assert.equal(g.helm,null)
})

test('all blueprints restore without copying meshes, transient waves or mutable state',()=>{
  const {s,g,b}=trip()
  assert.ok(validFleet(s))
  assert.equal(s.boats.length,boatTypes.length)
  assert.equal(s.helm,b.id)
  assert.ok(s.boats.every(t=>!t.plan&&!t.debug&&!t.roll&&!t.u&&!t.boarding))
  const h={}
  restoreBoats(h,JSON.parse(JSON.stringify(s)))
  assert.equal(h.boats.size,g.boats.size)
  assert.equal(h.helm,h.boats.get(b.id))
  for(const k of ['v','drift','spin','fuel','hp','first','lights','crew','distance'])assert.equal(h.helm[k],b[k])
  for(const [id,t] of h.boats){
    assert.deepEqual(t.plan,g.boats.get(id).plan)
    assert.ok(t.modified)
  }
  b.p[0]=14;b.order.scheme=321
  assert.equal(s.boats[0].p[0],73672.2)
  assert.ok(validFleet(s))
  const snap={}
  boatSnapshot(h,snap)
  assert.deepEqual(snap.boats,s.boats)
})

test('reject malformed loads, duplicate ownership and contradictory seats before restoration',()=>{
  const {s}=trip()
  for(const bad of [{boats:{}},{boats:[null]},{boats:[...s.boats,s.boats[0]]},{helm:'boat/absent'},
    {driving:'car/123'},{flight:{v:4}},{pilot:'plane/x'},{p:[9999,55]},{helm:null}]){
    assert.equal(validFleet({...s,...bad}),false,JSON.stringify(Object.keys(bad)))
  }
  for(const [key,value] of Object.entries({id:'',order:{key:'tug'},p:[1e14,52],v:1e5,spin:NaN,
    drift:Infinity,yaw:'1',water:'lava',site:'stadium',y:1e9,hp:-1,fuel:100000,
    distance:-1,first:'yes',crew:1,lights:[]})){
    assert.equal(validFleet({...s,boats:[{...s.boats[0],[key]:value}]}),false,key)
  }
  const g={}
  restoreBoats(g,{...s,boats:[{...s.boats[0],order:null}]})
  assert.equal(g.helm,null)
  assert.equal(g.boats.size,0)
})
