import test from 'node:test'
import assert from 'node:assert/strict'
import {Euler,Matrix4,Vector3,Scene} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {normal,dist,unit,sub,heading,add,tile,rect} from '../src/geo.js'
import {tipMatrix} from '../src/scenery.js'
import {RoadEffects} from '../src/road-effects.js'
import {pressure,streetKey,updateLeaks} from '../src/loose-props.js'
import {vicinity} from '../src/vicinity.js'
import {flat,world,advance,input,aimAt} from './fixture.mjs'

function street(key='box',x=0,y=-4){
  const p=[x,y],shape=rect(p,[1,0],.79,.71)
  const stock=key==='rail'||key==='hydrant'?null:{p,y:.67,id:'parcel',kind:'crate',name:'Crate'}
  const o={key,p,y:0,mobile:true,contents:stock,theta:1.2,scale:1}
  const d=flat(0,0,shape.map((a,j)=>({a,b:shape[(j+1)%4],y:0,h:.83,r:.055,loose:o})))
  if(stock)d.containers.push(stock)
  d.scenery=[o]
  return d
}
function hit(key,speed=15,hz=60){
  const d=structuredClone(street(key)),o=d.scenery[0]
  const g=world({mode:'explore'},d)
  g.cache.parcel={wire:3}
  g.mission={tower:[85,38],y:0,phase:0,cache:'parcel',cacheName:'Road box',cachePos:o.p}
  g.marker=o.p.slice()
  const v=g.vehicles.estate={model:1,type:'car',p:[0,0],u:[0,-1],v:speed,hp:100,fuel:84,id:'estate',yaw:0,y:0,modified:true}
  g.driving=v.id;g.reindex()
  advance(g,1.5,input,hz)
  return {v,g,d,o}
}
test('four sides give one impact, above a material-specific threshold',()=>{
  const low=hit('hydrant',4.37)
  assert(!low.o.fall&&low.v.p[1]>-2)
  for(const key of ['bin','box','rail','papers','hydrant']){
    for(const hz of [24,60,144]){
      const {g,v,o,d}=hit(key,14,hz)
      assert(o.fall&&v.v>7&&v.v<14&&v.hp>83&&v.hp<100)
      assert(g.breaks.size===1&&g.breaks.has(streetKey(d,o)))
      assert(d.solids.slice(0,4).every(s=>s.snapped))
      assert(!g.space.solid(o.p,0,.35))
      assert(Math.abs(dist(o.p,o.fall.end)-6.1)<.1)
      assert(!g.tossing.size)
    }
  }
})
test('moved stock stays reachable in Tab, including after a second impact and reload',()=>{
  const {g,d,v,o}=hit('box')
  const q=o.fall.end
  assert.equal(g.marker,null) // the car passed through the original waypoint radius
  assert.deepEqual(g.mission.cachePos,q)
  assert.deepEqual(d.containers[0].p,q)
  assert(g.space.solid(q,0,.21))
  const axis=unit(sub(q,o.p))
  v.p=o.p.slice();v.v=12;v.u=axis;g.p=v.p;v.yaw=g.yaw=g.camYaw=heading(axis)
  v.steer=v.lateral=v.spin=0;g.reindex()
  advance(g,1.6)
  const r=o.fall.end
  assert(dist(r,q)>2)
  assert(!g.space.solid(q,0,.21))
  assert.equal(g.breaks.size,1)
  assert.equal(d.solids.length,5)
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  const copy=world({saved},structuredClone(street('box')))
  assert.deepEqual(copy.mission.cachePos,r)
  assert(copy.space.solid(r,0,.21))
  const overlap=world({saved:{...saved,p:r,driving:null}},structuredClone(street('box')))
  assert(!overlap.space.solid(r,0,.21)&&overlap.tossing.size===1)
  overlap.p=[30,35];advance(overlap,.15)
  assert(overlap.space.solid(r,0,.21)&&!overlap.tossing.size)
  copy.driving=null;copy.p=add(r,normal(axis),1.22);copy.reindex()
  assert.deepEqual(vicinity(copy).find(src=>src.f.id==='parcel')?.bag,{wire:3})
  copy.p=o.p
  assert(!vicinity(copy).some(src=>src.f.id==='parcel'))
})
test('tumbling contacts turn about the centre and come to rest on a face',()=>{
  for(const key of ['box','bin','rail','papers','hydrant']){
    const {o}=hit(key)
    const {at,w,h,d,end,life}=o.fall
    const m=new Matrix4()
    for(const t of [0,.03,.217,.51,.72,.8,1,2,16]){
      tipMatrix(m,new Euler(),new Matrix4(),o,at+t*life,[0,0])
      const centre=new Vector3(0,h*.5,0).applyMatrix4(m)
      const p=t===0?o.p:t>=1?end:null
      if(p)assert(dist([centre.x,centre.z],p)<1e-6)
      let lowest=100
      for(const x of [-w*.5,w*.5])for(const y of [0,h])for(const z of [-d*.5,d*.5])
        lowest=Math.min(lowest,new Vector3(x,y,z).applyMatrix4(m).y)
      assert(lowest>=-1e-6)
      if(t>=1)assert(Math.abs(lowest)<1e-5)
    }
  }
})
test('the valve yields water, resumes with less pressure and dries up through travel or rest',()=>{
  const {g,o}=hit('hydrant')
  g.driving=null;g.p=add(o.p,[0,1],1.56);g.bag.empty=2;g.bag.water=0
  aimAt(g,o.p,o.y+.17)
  g.interact()
  assert.equal(g.bag.water,1)
  assert.equal(g.leaks.size,1)
  g.time+=36
  const saved=g.snapshot()
  const b=world({saved},street('hydrant'))
  const f=[...b.leaks][0]
  assert(pressure(b,f)<1&&pressure(b,f)>0)
  const view={scene:new Scene(),origin:[0,0],uniforms:{windVelocity:{value:{x:3,y:-4}}}}
  const fx=new RoadEffects(view)
  fx.draw(view,b)
  assert(fx.spray.visible&&fx.spray.geometry.drawRange.count>60&&fx.tracks.visible)
  b.clock+=125;updateLeaks(b)
  fx.draw(view,b)
  assert(!fx.spray.visible&&!fx.tracks.visible&&!b.leaks.size)
  assert.equal(b.space.nearby(b.p,'fixtures',5).length,0)
  g.unload('0:0')
  assert(!g.leaks.size)
  g.time+=40;g.integrate(street('hydrant'))
  assert(!g.leaks.size)
  assert(!g.use('empty'))
})
test('real generated objects keep their stock and orientation through a tile transfer',()=>{
  const seed='Hollow-18PWFT0',p=[-3720920.18394,8773123.71578]
  const l=new Land(new World(seed))
  const d=structuredClone(l.generate(...p.map(tile),0))
  const g=new Game({seed,p,town:'Wrenwall',centre:p,yaw:0},{mode:'explore'})
  g.integrate(d)
  const o=d.scenery.find(o=>o.key==='box'&&dist(o.p,p)<.01)
  assert(o?.mobile)
  assert.equal(d.solids.filter(s=>s.loose===o).length,4)
  assert(d.containers.includes(o.contents))
})
