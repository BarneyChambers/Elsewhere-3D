import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world,advance} from './fixture.mjs'
import {add,heading,sub} from '../src/geo.js'
import {doorHandle} from '../src/interaction.js'

function entrance(t,id,p,w=1.42,sign=1){
  const u=[sign,0],a=add(p,u,-w/2),b=add(p,u,w/2)
  const f={id,p,w,u,out:[0,-1],a,b,y:0,name:id}
  t.doors.push(f)
  t.solids.push({a,b,y:0,h:2.37,r:.055,door:id})
  return f
}
function look(g,target,y=1.2){
  const [x,z]=sub(target,g.p)
  g.camYaw=heading([x,z])
  g.pitch=Math.atan2(1.23-y,Math.hypot(x,z))
  g.updateContext()
  return g.prompt?.item
}
test('the reticle can select a farther door past a nearer door and a bag at knee height',()=>{
  const t=flat(),near=entrance(t,'Hall',[-1,-.76]),far=entrance(t,'Kitchen',[.16,-2.31])
  const bag={p:[.06,-1.02],id:'bag',y:.22,kind:'bag',name:'Holdall'}
  t.containers.push(bag)
  const g=world({mode:'explore'},t)
  assert.equal(look(g,near.p),near)
  assert.equal(look(g,bag.p,bag.y),bag)
  assert.equal(look(g,far.p),far)
  assert.match(g.prompt.label,/^Open.*Kitchen/)
  g.interact()
  advance(g,2.5)
  assert(g.space.open.has(far.id))
  assert(!g.space.open.has(near.id))
})
test('either hinge and both door widths offer the swung leaf and the open frame',()=>{
  for(const sign of [1,-1])for(const w of [1.42,1.83]){
    const t=flat(),door=entrance(t,'Market',[0,-4.45],w,sign)
    t.containers.push({p:[.77,-.8],id:'crate',y:.42,kind:'crate',name:'Crate'})
    const g=world({mode:'explore'},t)
    g.space.open.add(door.id)
    assert.equal(look(g,door.p),door)
    assert.match(g.prompt.label,/^Close/)
    const handle=doorHandle(door,1,sign)
    assert.equal(look(g,handle.p,handle.y),door)
    assert.notEqual(look(g,[0,1]),door)
    g.p=[0,1]
    assert.notEqual(look(g,door.p),door)
  }
})
test('a visible object through an open frame wins, closing the door hides it again',()=>{
  const t=flat(),door=entrance(t,'Entry',[0,-1.46])
  const pack={p:[0,-2.3],id:'supply',y:.59,kind:'bag',name:'Pack'}
  t.containers.push(pack)
  const g=world({mode:'explore'},t)
  assert.equal(look(g,pack.p,pack.y),door)
  g.space.open.add(door.id)
  assert.equal(look(g,pack.p,pack.y),pack)
  assert.equal(look(g,door.p,1.8),door)
  g.interact()
  advance(g,2.5)
  assert(!g.space.open.has(door.id))
  assert.notEqual(look(g,pack.p,pack.y),pack)
})
test('a wall, a sealed entrance and a door behind the player cannot be used through the camera',()=>{
  const t=flat(),front=entrance(t,'Inside',[0,-2.18])
  entrance(t,'Behind',[0,.92])
  t.solids.push({a:[-3,-1.1],b:[3,-1.1],r:.055,y:0,h:3})
  const g=world({mode:'explore'},t)
  g.aim={p:[0,2.8],y:1.2,axis:[0,0,-1]}
  g.updateContext()
  assert.equal(g.prompt,null)
  g.interact()
  assert(!g.interaction&&!g.space.open.size)
  const a=flat(),blocked=entrance(a,front.id,[0,-1.46])
  const b=world({mode:'explore'},a)
  b.space.blocked.add(blocked.id)
  assert.equal(look(b,blocked.p),undefined)
})
test('two reachable parked cars use the one in view for both E and its boot',()=>{
  const t=flat()
  t.vehicles=[{id:'left',p:[-1.56,-.14],y:0,yaw:0,model:0},{id:'right',p:[1.89,-1.55],y:0,yaw:0,model:1}]
  const g=world({mode:'explore'},t)
  assert.equal(look(g,g.vehicles.left.p),g.vehicles.left)
  assert.equal(look(g,g.vehicles.right.p),g.vehicles.right)
  assert.equal(g.bootSource().vehicle,'right')
  g.interact()
  assert.equal(g.driving,'right')
})
