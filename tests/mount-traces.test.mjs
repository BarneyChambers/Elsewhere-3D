import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector2,Vector4} from 'three'
import {Plumes} from '../src/plumes.js'

function scene(){
  const u=value=>({value})
  const view={scene:new Scene(),settings:{motion:true},quality:2,origin:[2**31,-(2**31)],
    uniforms:{cloud:u(null),windVelocity:u(new Vector2(2.8,-1.3)),day:u(.7),blastLight:u(new Vector4())}}
  const g={time:1.036,effects:{flying:[],blasts:[]}}
  const fx=new Plumes(view)
  const shot=(kind,surface='air')=>({time:1,vehicle:'MX',kind,surface,hits:0,kills:0,
    a:[2**31+.75,131.125,-(2**31)-2.5],b:[2**31+34.5,124,-(2**31)-54.25]})
  return {view,g,fx,shot}
}

test('a mounted tracer shares the existing depth-tested batch and survives a floating-origin change',()=>{
  const {view,g,fx,shot}=scene()
  const layers=view.scene.children.length
  fx.update(view,g)
  assert(!fx.mesh.visible)
  g.mountTraces=[shot('cannon')]
  const before=structuredClone(g)
  fx.update(view,g)
  assert(fx.mesh.visible&&fx.mesh.material.depthTest&&!fx.mesh.material.depthWrite)
  assert.equal(view.scene.children.length,layers)
  assert.equal(fx.mesh.geometry.instanceCount,fx.count)
  assert.equal(fx.shape.getW(0),-2)
  assert.deepEqual([...fx.centre.array.slice(0,3)],[.75,131.125,-2.5])
  assert.deepEqual([...fx.shape.array.slice(0,3)],[34.5,124,-54.25])
  view.origin[0]-=128
  view.origin[1]+=128
  fx.update(view,g)
  assert.deepEqual([...fx.centre.array.slice(0,3)],[128.75,131.125,-130.5])
  assert.deepEqual([...fx.shape.array.slice(0,3)],[162.5,124,-182.25])
  assert.deepEqual(g,before)
  g.time=1.39
  fx.update(view,g)
  assert.equal(fx.count,0)
  assert(!fx.mesh.visible)
})

test('gunner optics omit the aligned muzzle streak but keep the offset pod and distant impacts',()=>{
  const {view,g,fx,shot}=scene()
  g.gunner={sight:true,id:'MX'}
  for(const kind of ['rotary','cannon','grenade']){
    g.mountTraces=[shot(kind,'actor')]
    fx.update(view,g)
    assert.equal(fx.count,0)
  }
  g.mountTraces=[shot('rotary','wall')]
  fx.update(view,g)
  assert(fx.count>1)
  view.cam={position:{x:34.5,y:124,z:-54.25}}
  fx.update(view,g)
  assert.equal(fx.count,0)
  g.mountTraces=[shot('rocket','actor')]
  fx.update(view,g)
  assert(fx.count>3)
  for(let i=0;i<fx.count;i++)assert(fx.ink.getW(i)<=.25)
  g.gunner.id='another'
  fx.update(view,g)
  assert(Array.from({length:fx.count},(_,i)=>fx.ink.getW(i)).some(a=>a>.25))
})

test('flash reduction removes hot ribbons and sparks and still motion keeps smoke in place',()=>{
  const {view,g,fx,shot}=scene()
  g.mountTraces=[shot('rotary','wall'),shot('cannon','water'),shot('rocket','ground')]
  view.settings.flashMode=1
  fx.update(view,g)
  assert(fx.count>0)
  for(let i=0;i<fx.count;i++){
    assert(fx.shape.getW(i)>=-1)
    assert(Math.max(fx.ink.getX(i),fx.ink.getY(i),fx.ink.getZ(i))<=1)
  }
  view.settings.motion=false
  fx.update(view,g)
  const frozen=fx.centre.array.slice(0,fx.count*4)
  g.time+=.05
  fx.update(view,g)
  assert.deepEqual(fx.centre.array.slice(0,fx.count*4),frozen)
})

test('overlapping peer trails have a fixed budget and no invalid vertices on degenerate contacts',()=>{
  const {view,g,fx,shot}=scene()
  g.mountTraces=Array.from({length:16},()=>shot('rocket','wall'))
  for(const q of [0,1,2]){
    view.quality=q
    fx.update(view,g)
    assert(fx.count>0&&fx.count<=(q?88:44))
    assert.equal(fx.omitted,0)
    for(const attribute of [fx.centre,fx.ink,fx.shape])
      assert(attribute.array.slice(0,4*fx.count).every(Number.isFinite))
  }
  const zero=shot('cannon','wall')
  zero.b=zero.a
  g.mountTraces=[zero,{...shot('rocket'),time:g.time+1}]
  fx.update(view,g)
  assert(!fx.mesh.visible)
})
