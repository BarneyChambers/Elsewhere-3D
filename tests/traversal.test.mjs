import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,input} from './fixture.mjs'
import {planVault} from '../src/traversal.js'

const rail=(z=-.59,h=1.08)=>({y:0,h,a:[-1.5,z],b:[1.5,z],r:.055})
function example(solids){
  return world({mode:'explore'},flat(0,0,solids))
}
test('vaulting a low rail lands on the far side independently of frame rate',()=>{
  for(const fps of [30,60,120]){
    const g=example([rail(),rail(-.978)])
    g.updateContext()
    assert.equal(g.vaultHint,true)
    g.update(1/fps,{...input,w:true,jump:true})
    assert(g.vault)
    const landing=g.vault.land
    let high=0
    for(let i=0;i<fps&&g.vault;i++){
      high=Math.max(high,g.y)
      const resume=g.snapshot()
      assert(!g.space.solid(resume.p,g.space.ground(resume.p)))
      g.update(1/fps,input)
    }
    assert(!g.vault)
    assert.deepEqual(g.p,landing)
    assert(g.p[1]<-1.48)
    assert.equal(g.y,0)
    assert(high>.69&&high<.94)
    assert(g.stamina<87)
    assert.equal(g.space.solid(g.p,0),false)
  }
})
test('a blocked landing, fence too tall, overhead, or wide prop stays solid',()=>{
  for(const obstacles of [[rail(-.7,1.44)],[rail(),rail(-1.48,2.2)],[rail(),{...rail(-.66,.11),y:1.91}],
     [rail(),rail(-1.87)],[{...rail(),shape:[[-1,-.59],[1,-.59],[1,-2.9],[-1,-2.9]]}]]){
    const g=example(obstacles)
    assert.equal(planVault(g.space,g.p,g.y,[0,-1]),null)
  }
  const g=example([rail()])
  g.space.water=()=>true
  assert.equal(planVault(g.space,g.p,0,[0,-1]),null)
})
test('empty ground retains ordinary jumping and focus retains evasion',()=>{
  const g=example([])
  g.update(.016,{...input,jump:true})
  assert(g.air&&!g.vault)
  const h=example([rail()])
  h.focus=true
  h.update(.016,{...input,jump:true})
  assert(h.evading&&!h.vault)
})

