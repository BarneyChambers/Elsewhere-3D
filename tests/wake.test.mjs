import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {Wake,wakeCount,wakePower,wakeUniforms} from '../src/wake.js'
import {Spray,sprayCapacity} from '../src/spray.js'

const vessel=(id='A',x=0,z=0)=>({id,p:[x,z],u:[0,-1],v:8,pitch:0,roll:0,drift:0,heave:0,
  waterY:0,y:0,spin:0,plan:{length:6,beam:2.2,engines:2}})
const scene=(helm=vessel())=>({seedInt:1597,time:0,p:[...helm.p],helm,boats:new Map([[helm.id,helm]])})
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
const origin=[0,0]

test('wake follows the swept transom and a moving camera origin without simulating another boat',()=>{
  const b=vessel(),g=scene(b),wake=new Wake(),u=wakeUniforms()
  for(let i=0;i<=160;i++){
    const t=g.time=i/32
    const heading=.31*t
    b.u=[Math.sin(heading),-Math.cos(heading)]
    b.p=[55-25*Math.cos(heading),40-25*Math.sin(heading)]
    g.p=b.p
    wake.update(g,origin,u,2)
  }
  assert.equal(u.washCount.value,wakeCount)
  const track=u.wash.value
  near(track[0].x,b.p[0]-b.u[0]*2.58)
  near(track[0].y,b.p[1]-b.u[1]*2.58)
  assert.ok(track[0].x>track[7].x&&track[7].x>track[17].x)
  assert.ok(track[11].y>track[7].y)
  const old=track.map(v=>v.clone())
  const frozen=structuredClone(g)
  wake.update(g,[128,-128],u,2)
  assert.deepEqual(g,frozen)
  for(let i=0;i<track.length;i++){
    near(track[i].x,old[i].x-128)
    near(track[i].y,old[i].y+128)
    near(track[i].z,old[i].z)
    assert.ok(i===0||track[i].z>track[i-1].z)
  }
  assert.equal(u.washPlan.value.z,2)
  assert.equal(u.hullSize.value[0].x,3)
  assert.ok(u.hullSize.value[0].z>.8)
})

test('quality thins segment count, a stopped wake ages away, reversing and jumps break the trail',()=>{
  const b=vessel(),g=scene(b),wake=new Wake(),u=wakeUniforms()
  for(let i=0;i<=100;i++){
    g.time=i*.048;b.p[1]=-8*g.time
    wake.update(g,origin,u,2)
  }
  assert.equal(u.washCount.value,19)
  wake.update(g,origin,u,1)
  assert.equal(u.washCount.value,10)
  wake.update(g,origin,u,0)
  assert.equal(u.washCount.value,7)
  b.v=0;g.time+=.31
  wake.update(g,origin,u,2)
  assert.ok(u.washCount.value>1)
  assert.equal(u.hullSize.value[0].z,0)
  g.time+=4
  wake.update(g,origin,u,2)
  assert.equal(u.washCount.value,0)
  for(let i=0;i<8;i++){
    b.v=6;b.p[1]-=.6;g.time+=.1
    wake.update(g,origin,u,2)
  }
  assert.ok(u.washCount.value>1)
  b.v=-1;g.time+=.05
  wake.update(g,origin,u,2)
  assert.equal(u.washCount.value,0)
  assert.ok(u.hullSize.value[0].z<0)
  b.p[1]+=1;g.time+=.1
  wake.update(g,origin,u,2)
  assert.equal(u.washCount.value,2)
  b.p[0]+=250;g.time+=.05
  wake.update(g,origin,u,2)
  assert.equal(u.washCount.value,0)
  b.grounded=true
  assert.equal(wakePower(b),0)
  assert.equal(wakePower(null),0)
})

test('hull contact selects the helm before the nearest two moored boats and drops stale slots',()=>{
  const b=vessel(),g=scene(b),wake=new Wake(),u=wakeUniforms()
  for(const x of [33,23,51,81,3,4]){
    const neighbour=vessel('M'+x,x)
    neighbour.v=0;g.boats.set(neighbour.id,neighbour)
  }
  wake.update(g,origin,u,2)
  assert.deepEqual(u.hullAxis.value.map(v=>v.x),[0,3,4])
  g.helm=null;g.boats.clear();g.time=7
  wake.update(g,origin,u,2)
  assert.ok(u.hullSize.value.every(v=>v.x===0))
  assert.equal(u.washCount.value,0)
  assert.ok(wake.hulls.every(b=>!b))
})

function rig(){
  const g=scene(),spray=new Spray()
  const view={quality:2,scene:new Scene(),origin:[0,0],settings:{motion:true},uniforms:{immersion:{value:{x:0}}}}
  const step=dt=>{
    g.time+=dt
    if(g.helm)g.helm.p[1]-=g.helm.v*dt
    spray.update(view,g)
  }
  return {g,spray,view,step}
}

test('a fixed particle pool stays bounded, follows ballistic arcs and rebases while the boat is frozen',()=>{
  const {step,spray,g,view}=rig()
  step(0)
  step(.025)
  const a=spray.pool[0],position=spray.points.geometry.attributes.position
  step(.012)
  const age=g.time-a.start
  near(position.getY(0),a.y+age*a.vy-4.905*age*age)
  const before=position.getZ(0),count=spray.count
  view.origin[1]=-128
  step(0)
  near(position.getZ(0),before+128,1e-5)
  assert.equal(spray.count,count)
  assert.equal(view.scene.children.length,1)
  for(let i=0;i<200;i++)step(1/30)
  const geo=spray.points.geometry
  assert.equal(geo.drawRange.count,spray.count)
  assert.ok(spray.count>118&&spray.count<=sprayCapacity)
  assert.equal(position.count,sprayCapacity)
  assert.equal(spray.pool.length,sprayCapacity)
  const point=new Vector3()
  for(let i=0;i<spray.count;i++){
    point.fromBufferAttribute(position,i)
    assert.ok(geo.boundingSphere.containsPoint(point))
  }
  view.uniforms.immersion.value.x=1
  step(.018)
  assert.equal(spray.points.visible,false)
})

test('reduced motion and low detail suppress spray, spent spray releases buffers and material once',()=>{
  const {step,spray,view,g}=rig()
  view.quality=0
  step(.12)
  assert.equal(view.scene.children.length,0)
  view.quality=2;view.settings.motion=false
  step(.12)
  assert.equal(view.scene.children.length,0)
  view.settings.motion=true
  step(.08);step(.08)
  assert.ok(spray.count)
  let freed=0
  for(const resource of [spray.points.material,spray.points.geometry])resource.addEventListener('dispose',()=>freed++)
  g.helm=null
  for(let i=0;i<15;i++)step(.1)
  assert.equal(view.scene.children.length,0)
  assert.equal(spray.count,0)
  assert.equal(spray.points,null)
  assert.equal(freed,2)
  spray.clear()
  assert.equal(freed,2)
})
