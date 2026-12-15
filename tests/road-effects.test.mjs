import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {RoadEffects} from '../src/road-effects.js'
import {world} from './fixture.mjs'

function fixture(slip=0){
  const view={origin:[-3720960,8773120],scene:new Scene(),quality:2,uniforms:{windVelocity:{value:{x:0,y:0}}}}
  const fx=new RoadEffects(view),g=world({mode:'explore'})
  const v=g.vehicles.car={id:'car',model:0,p:view.origin.slice(),u:[0,-1],v:24,lateral:0,yaw:0,hp:100,fuel:85,y:21,slip}
  const d={roads:[]}
  g.space.get=()=>d;g.space.height=()=>21
  g.speed=24;g.driving=v.id;g.p=v.p
  g.wet=g.packSnow=0
  const go=(n=1)=>{
    for(let i=0;i<n;i++){
      g.time+=1/60;v.p[1]-=.4
      fx.draw(view,g)
    }
  }
  return {fx,g,v,view,go}
}

test('dry rolling leaves no visible trail, wheel slip lays tread and rain produces spray',()=>{
  const {fx,g,v,go,view}=fixture()
  go(9)
  assert.ok(!fx.tracks.visible&&!fx.spray.visible)
  v.slip=.97;go(10)
  assert.ok(fx.tracks.visible&&fx.spray.visible)
  const a=fx.tracks.geometry.attributes.position,n=fx.tracks.geometry.drawRange.count
  assert.ok(n>=48&&n%6===0&&Math.abs(a.getX(0))<2&&Math.abs(a.getY(0)-21)<.03)
  const before=a.getZ(0),dust=fx.drops.length
  view.origin[1]-=128
  fx.draw(view,{p:g.p,photo:{game:g}})
  assert.ok(Math.abs(a.getZ(0)-before-128)<.0001)
  assert.equal(fx.drops.length,dust)
  g.driving=null;g.time+=55;fx.draw(view,g)
  assert.ok(!fx.tracks.visible&&!fx.spray.visible)
  v.slip=0;g.driving='car';g.wet=1
  go(30)
  assert.ok(fx.spray.visible&&!fx.tracks.visible)
  assert.ok(fx.drops.some(p=>p.shape===1))
})

test('snow tracks stay bounded, skip jumps and never connect two separate worlds',()=>{
  const {fx,g,v,go,view}=fixture()
  g.packSnow=1;go(790)
  assert.ok(fx.marks.length>200&&fx.marks.length<=720&&fx.drops.length<=208)
  assert.ok(fx.marks.every(f=>f.kind===2))
  const last=fx.marks.at(-1)
  v.airborne=true;go(10)
  assert.equal(last,fx.marks.at(-1))
  v.airborne=false;v.p[1]-=150;go(12)
  assert.ok(fx.marks.every(f=>Math.abs(f.a.p[1]-f.b.p[1])<1))
  const newGame=world()
  fx.draw(view,newGame)
  assert.ok(!fx.spray.visible&&!fx.tracks.visible)
  assert.equal(view.scene.children.length,2)
})

test('one contact sprays fragments only once even if the same event is drawn again',()=>{
  const {fx,g,v,go}=fixture()
  go(2)
  g.carImpact={p:v.p.slice(),time:g.time,out:[.3,.954],intensity:.82,y:21.6}
  go(1)
  const n=fx.drops.length
  assert.ok(n>=27&&fx.drops.some(d=>d.shape===3))
  go(9);assert.equal(fx.drops.length,n)
  go(110);assert.equal(fx.drops.length,0)
  v.hp=10;go(4)
  assert.ok(fx.drops.length>0)
})
