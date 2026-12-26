import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {canyonSample} from '../Elsewhere/src/canyons.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {add,centerBox,facing,right,SIZE,tile} from '../src/geo.js'
import {flat} from './fixture.mjs'
import {mirrorCamera,mirrorDatum,reusableMirror,forwardMirror} from '../src/water-mirror.js'

function lens(level=0,yaw=.28,pitch=.26,roll=0){
  const c=new PerspectiveCamera(68,1.72,.065,8200)
  c.position.set(36,level+3.74,13)
  c.rotation.set(-pitch,-yaw,roll,'YXZ')
  c.updateMatrixWorld()
  return c
}
function close(a,b,eps=1e-7){assert.ok(Math.abs(a-b)<eps,a+' vs '+b)}

test('a flat reflection projects onto the exact mirrored ray, including a rolling helm and raised lakes',()=>{
  for(const [level,yaw,pitch,roll] of [[0,.64,.16,.15],[81,2.03,.31,-.11],[1234,-2.17,.43,0]]){
    const cam=lens(level,yaw,pitch,roll),c=cam.clone()
    mirrorCamera(c,cam,level,true)
    const at=cam.getWorldDirection(new Vector3()).multiplyScalar(11).add(cam.position)
    const p=at.clone()
    p.y=level+.004
    for(const shift of [-4,0,4]){
      const v=p.clone().add(new Vector3(shift,0,0))
      const eye=v.clone().project(cam)
      const reflection=v.clone().project(c)
      close(eye.x,reflection.x)
      close(eye.y,-reflection.y)
      // The horizon and all points along this reflected ray map to the
      // very same texel on still water irrespective of the probe reach.
      const ray=v.clone().sub(cam.position).normalize()
      ray.y=-ray.y
      const q=v.clone().addScaledVector(ray,8).project(c)
      close(q.x,reflection.x)
      close(q.y,reflection.y)
      const rebuilt=q.clone().unproject(c).sub(v).normalize()
      close(rebuilt.dot(ray),1)
    }
  }
})

test('the sailing mirror clips submerged hulls without changing a reflected landmark or a street camera',()=>{
  const level=74.3,cam=lens(level),under=cam.clone(),ordinary=cam.clone()
  mirrorCamera(under,cam,level,true)
  mirrorCamera(ordinary,cam,level,false)
  for(const y of [-1,-.5,-.12,0,.1,3.7,7.8]){
    const p=new Vector3(39,level+y,-5)
    const a=p.clone().project(under),b=p.clone().project(ordinary)
    close(a.x,b.x);close(a.y,b.y)
    if(y===-.12)close(a.z,-1)
    else assert.equal(a.z< -1,y<-.12)
    assert.ok(a.z<1&&b.z> -1&&b.z<1)
  }
  cam.position.y=level+.08
  mirrorCamera(under,cam,level,true)
  assert.ok(under.projectionMatrix.equals(cam.projectionMatrix))
  mirrorCamera(under,cam,level,false)
  assert.ok(under.projectionMatrix.equals(ordinary.projectionMatrix))
})

test('small movement and wrapped yaw can reuse one sampled view, camera cuts and water steps cannot',()=>{
  const cam=lens(0,Math.PI-.008),c=cam.clone()
  mirrorCamera(c,cam,0,true)
  assert.ok(reusableMirror(c,cam,0))
  cam.position.x+=.22
  cam.rotation.y=Math.PI-.015
  assert.ok(reusableMirror(c,cam,0))
  assert.ok(!reusableMirror(c,cam,.9))
  cam.rotation.y+=.28
  assert.ok(!reusableMirror(c,cam,0))
  cam.rotation.y-=.28
  cam.fov+=7
  assert.ok(!reusableMirror(c,cam,0))
  cam.fov-=7
  cam.position.z+=1
  assert.ok(!reusableMirror(c,cam,0))
})

test('extra road motion must follow the original view without drifting, rocking or changing planes',()=>{
  for(const yaw of [-3.14,-.81,0,1.36,Math.PI]){
    const cam=lens(660,yaw),c=cam.clone(),axis=facing(yaw)
    mirrorCamera(c,cam,660,false)
    const shift=(step,lateral=0)=>{
      cam.position.x=c.position.x+step*axis[0]-lateral*axis[1]
      cam.position.z=c.position.z+step*axis[1]+lateral*axis[0]
    }
    shift(.94)
    assert(!reusableMirror(c,cam,660))
    assert(forwardMirror(c,cam,660))
    assert(!forwardMirror(c,cam,660.1))
    shift(.9,.23)
    assert(!forwardMirror(c,cam,660))
    shift(-.9)
    assert(!forwardMirror(c,cam,660))
    shift(1.2)
    assert(!forwardMirror(c,cam,660))
    shift(.94)
    for(const k of ['x','y','z']){
      cam.rotation[k]+=.024
      assert(!forwardMirror(c,cam,660))
      cam.rotation[k]-=.024
    }
    cam.fov+=1
    assert(!forwardMirror(c,cam,660))
  }
})

test('steep, skyward and barely emerged views retain invertible finite projection matrices',()=>{
  for(const pitch of [-1.1,-.55,-.01,.33,1.37]){
    for(const y of [.03,.26,1.8,500]){
      const cam=lens(0,.17,pitch,.08),c=cam.clone()
      cam.position.y=y
      mirrorCamera(c,cam,0,true)
      for(const n of c.projectionMatrix.elements.concat(c.projectionMatrixInverse.elements))assert.ok(Number.isFinite(n))
      const ray=new Vector3(.08,.65,.8)
      const projected=ray.clone().unproject(c).project(c)
      close(projected.distanceTo(ray),0)
    }
  }
})

test('the reflected eye follows the Oxbow and canyon water from the dry approach to the edge',()=>{
  const w=new World('Halcyon'),land=new Land(w)
  for(const id of ['oxbow','riverbank']){
    const {p,yaw}=JSON.parse(readFileSync(new URL('../assets/postcards/'+id+'.json',import.meta.url)))
    const bend=id==='oxbow',u=bend?facing(yaw):right(yaw)
    const space=new Space(),start=add(p,u,bend?46:0)
    space.add(land.generate(...start.map(tile),0))
    const water=bend?w.waterscapesIn(centerBox(p,1))[0].features.find(f=>f.waterscape.part==='oxbow'):w.canyon('gorge')
    for(const distance of bend?[46,49,54,60,65,69]:[0,-4,-8,-11]){
      const q=add(p,u,distance),level=bend?water.level:canyonSample(water,...q).level
      const cam=lens(),mirror=cam.clone()
      cam.position.y=space.height(q)+1.02
      mirrorCamera(mirror,cam,mirrorDatum(space,q),false)
      // Vertical scale of a short reflection at grazing incidence. An
      // eye on the surface collapses the whole channel onto a single row.
      const scale=(cam.position.y-level)/(level-mirror.position.y)
      assert.ok(scale>.8&&scale<1.25,id+' at '+distance+' m: '+scale)
    }
  }
})

test('the bank mirror crosses sectors but skips isolated, tidal and unrelated wet cells',()=>{
  const bank=flat(),lake=flat(1),p=[SIZE/2-4,0]
  const space=new Space()
  bank.heights.fill(8)
  lake.heights.fill(7)
  lake.shore=new Uint8Array(SIZE*SIZE)
  lake.bands=new Uint8Array(SIZE*SIZE)
  space.add(bank);space.add(lake)
  lake.shore[SIZE*SIZE/2+2]=1
  assert.equal(mirrorDatum(space,p),8)
  lake.shore.fill(1);lake.bands.fill(110)
  assert.equal(mirrorDatum(space,p),8)
  lake.bands.fill(2)
  assert.equal(mirrorDatum(space,p),7)
  bank.roads.push({})
  assert.equal(mirrorDatum(space,p,.7),8)
  bank.roads.pop()
  lake.heights.fill(1)
  assert.equal(mirrorDatum(space,p),8)
  lake.heights.fill(7)
  bank.riverDepth=new Float32Array(bank.heights.length).fill(-.4)
  close(mirrorDatum(space,p),7.6)
})
