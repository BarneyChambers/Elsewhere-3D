import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Group,MeshBasicMaterial,Raycaster,Triangle,Vector3} from 'three'
import {boatTypes,boatCode,boatOrder} from '../src/boats/catalogue.js'
import {boatPlan} from '../src/boats/plan.js'
import {boatEquipment} from '../src/boats/equipment.js'
import {boatRider,wheelPoint} from '../src/boats/rig.js'
import {buildBoat,poseBoat,disposeBoat} from '../src/boats/build.js'
import {T} from '../src/mesh.js'

function live(){
  return {mat:new MeshBasicMaterial(),stairMat:new MeshBasicMaterial()}
}
const pos=(group,p)=>group.localToWorld(new Vector3(...p))
function outfits(key){
  // Sample every kit instead of assuming unrelated stamps exercise both
  // sides of the deck. Keep the search bounded if the picker changes.
  const bySlot=new Map()
  for(let stamp=0;stamp<128&&bySlot.size<4;stamp++){
    const outfit=boatEquipment({key,stamp})
    assert.ok(outfit.fit,key+' has a named equipment package')
    bySlot.set(outfit.variant,stamp)
  }
  assert.equal(bySlot.size,4,key)
  return bySlot.values()
}
function counts(model,view){
  let triangles=0,calls=0
  const materials=new Set()
  model.traverse(node=>{
    if(!node.isMesh)return
    const g=node.geometry
    const {position,normal,uv,surfaceData}=g.attributes
    assert.ok(g.boundingSphere.radius>0&&Number.isFinite(g.boundingSphere.radius),node.name)
    assert.equal(normal.count,position.count)
    assert.equal(uv.count,position.count)
    assert.equal(surfaceData.count,position.count)
    for(let i=0;i<normal.count;i++){
      const n=normal.getX(i)**2+normal.getY(i)**2+normal.getZ(i)**2
      if(!(Math.abs(n-1)<1e-5))assert.fail('bad normal in '+node.name)
      materials.add(surfaceData.getX(i))
    }
    assert.ok(node.material===view.mat||node.material===view.stairMat)
    triangles+=g.index.count/3;calls++
  })
  return {triangles,calls,materials}
}

// A thin support can miss the centre ray and still obscure the pilot's
// approach. Clip the opaque triangles to a 26° by 12° viewing window
// running from the first-person near plane to the front of the cab.
const limits=[p=>p.z-.045,p=>1.55-p.z,p=>p.z*.235-p.x,p=>p.z*.235+p.x,p=>p.z*.126-p.y,p=>p.y+p.z*.091]
function crossesWindow(points){
  for(const dist of limits){
    let a=points.at(-1),s=dist(a)
    const next=[]
    for(const b of points){
      const e=dist(b)
      if((s>0)!==(e>0))next.push(a.clone().lerp(b,s/(s-e)))
      if(e>0)next.push(b)
      a=b;s=e
    }
    if(!next.length)return false
    points=next
  }
  return true
}
function clearWindow(mesh,origin){
  const {index,attributes:{position}}=mesh.geometry
  const flags=new Uint8Array(position.count),v=new Vector3()
  const local=(i,v=new Vector3())=>{
    v.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).sub(origin)
    v.z=-v.z
    return v
  }
  for(let i=0;i<position.count;i++){
    const {x,y,z}=local(i,v)
    flags[i]=(z<.045?1:0)|(z>1.55?2:0)|(x>z*.235?4:0)|(x< -z*.235?8:0)|(y>z*.126?16:0)|(y< -z*.091?32:0)
  }
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    if(flags[a]&flags[b]&flags[c])continue
    if(crossesWindow([local(a),local(b),local(c)]))return false
  }
  return true
}

// Small interior clearance samples, in metres, avoid counting intended
// contact at a cushion, the sole of a boot or the wheel. Test faces as
// well as vertices so a broad deck panel cannot pass through a shin.
function seatClearance(model,p){
  const checks=[]
  function check(i,name,point,r){
    checks.push({label:p.key+' seat '+i+' '+name,point:new Vector3(...point),r})
  }
  for(const [i,s] of p.seats.entries()){
    const [x,y,z]=s.p,[,fy,fz]=s.feet
    if(s.eye[2]<p.helm.eye[2]-.2){
      const lateral=Math.hypot(s.eye[0]-p.helm.eye[0],s.eye[1]-p.helm.eye[1])
      assert(lateral>.29,p.key+' keeps the passenger out of the forward sightline')
    }
    check(i,'head',s.eye,.1)
    check(i,'chest',[x,y+.392,z-.06],.1)
    check(i,'pelvis',[x,y+.116,z-.068],.116)
    for(const side of [-1,1]){
      check(i,'knee',[x+side*.111,y-.013,z-.351],.07)
      check(i,'shin',[x+side*.133,fy+.176,(fz+z-.351)*.5],.051)
      check(i,'boot',[x+side*.133,fy+.073,fz],.051)
    }
  }
  const tri=new Triangle(),tmp=new Vector3()
  const {a,b,c}=tri
  model.traverseVisible(mesh=>{
    if(!mesh.isMesh)return
    const {index,attributes:{position},boundingBox}=mesh.geometry
    const inverse=mesh.matrixWorld.clone().invert()
    const local=checks.map(({point,r,label})=>({point:point.clone().applyMatrix4(inverse),r,label}))
      .filter(({point,r})=>boundingBox.distanceToPoint(point)<r)
    if(!local.length)return
    for(let i=0;i<index.count;i+=3){
      a.fromBufferAttribute(position,index.getX(i))
      b.fromBufferAttribute(position,index.getX(i+1))
      c.fromBufferAttribute(position,index.getX(i+2))
      const left=Math.min(a.x,b.x,c.x)-.12,right=Math.max(a.x,b.x,c.x)+.12
      const fore=Math.min(a.z,b.z,c.z)-.12,aft=Math.max(a.z,b.z,c.z)+.12
      for(const {point,r,label} of local){
        if(point.x<left||point.x>right||point.z<fore||point.z>aft)continue
        if(tri.closestPointToPoint(point,tmp).distanceToSquared(point)<r*r)assert.fail(label+' intersects '+mesh.name)
      }
    }
  })
}

test('all slip footprints and clearances contain their generated models at all three detail levels',t=>{
  const view=live()
  const max=[0,0,0],calls=[0,0,0]
  let samples=0
  for(const b of boatTypes)for(const stamp of outfits(b.key)){
    const p=boatPlan({key:b.key,stamp,scheme:stamp%32})
    let previous=Infinity
    for(const lod of [0,1,2]){
      const model=buildBoat(p,lod,view)
      assert.equal(model.userData.boat,boatCode(p.order))
      const box=new Box3().setFromObject(model,true)
      const span=(a,b,limit)=>Math.max(-a,b)<=limit+.012
      assert(span(box.min.x,box.max.x,p.beam*.5),b.key+' beam')
      assert(span(box.min.z,box.max.z,p.length*.5),b.key+' length')
      assert(box.min.y>=-p.draft-.012&&box.max.y<=p.height+.012,b.key+' water or air draught')
      assert(box.max.y>.4&&box.min.y<-.04,b.key+' afloat')
      const data=counts(model,view)
      max[lod]=Math.max(max[lod],data.triangles)
      calls[lod]=Math.max(calls[lod],data.calls)
      assert(data.triangles<previous,b.key+' reduces triangles at distance')
      assert(data.triangles<[32000,12500,2300][lod],b.key+' detail budget')
      assert(data.calls<=[18,8,2][lod],b.key+' draw calls')
      if(lod<2){
        const opaque=[]
        model.traverseVisible(o=>{if(o.isMesh&&o.material===view.mat)opaque.push(o)})
        const eye=new Vector3(...p.helm.eye)
        for(const mesh of opaque)assert.ok(clearWindow(mesh,eye),b.key+' keeps both sides of the approach clear')
        for(const y of [0,-.038]){
          const ray=new Raycaster(new Vector3(...p.helm.eye),new Vector3(0,y,-1).normalize(),.004,p.length)
          assert.equal(ray.intersectObjects(opaque,false).length,0,b.key+' pilot looks between the screen posts')
        }
      }
      if(lod===0){
        seatClearance(model,p)
        assert(data.materials.has(T.metal)&&data.materials.has(T.light))
        assert(model.getObjectByName('steer'))
        if(!p.tiller)assert(model.getObjectByName('wheel'))
      }
      previous=data.triangles
      disposeBoat(model)
      samples++
    }
  }
  t.diagnostic(samples+' boats · maximum triangles '+max.join(' / ')+' · maximum live draws '+calls.join(' / '))
})

test('the raised aft helm sees over the cabin and both feet rest on the stepped platform',()=>{
  const ray=new Raycaster()
  for(const key of ['canal','narrow']){
    const p=boatPlan(boatOrder('canal turn',{key})),model=buildBoat(p)
    model.updateMatrixWorld(true)
    assert(p.helm.eye[1]>p.seats[1].eye[1]+.6)
    const pose=boatRider(p)
    for(const foot of [pose.leftFoot,pose.rightFoot]){
      const start=new Vector3(...foot);start.y+=.042
      ray.set(start,new Vector3(0,-1,0))
      const hit=ray.intersectObject(model,true)[0]
      assert(hit&&Math.abs(hit.distance-.042)<.002,key+' footrest')
    }
    ray.set(new Vector3(...p.helm.eye),new Vector3(0,-.032,-1).normalize())
    assert.equal(ray.intersectObject(model,true).length,0)
    disposeBoat(model)
  }
})

test('the hand stays on the wheel during steering and drive articulation never moves the whole hull',()=>{
  for(const key of ['open','runabout','trimaran','pram','lifeboat']){
    const plan=boatPlan(boatOrder('helm',{key}))
    const model=buildBoat(plan)
    const lamps=model.getObjectByName('lamps'),wheel=model.getObjectByName('wheel')
    const motor=model.getObjectByName('steer'),screw=model.getObjectByName('screw')
    const home=motor.quaternion.clone()
    if(plan.drive!=='jet')assert(screw)
    assert(!lamps.visible)
    for(const steer of [-1,0,.725]){
      poseBoat(model,{steer,throttle:.651,phase:1.5,trim:.1,lights:true})
      assert.equal(motor.quaternion.equals(home),steer===0)
      assert.ok(lamps.visible)
      assert.equal(model.position.length(),0)
      if(plan.tiller)continue
      const grip=wheelPoint(plan,.316).map((v,i)=>v-plan.wheel[i])
      const target=boatRider(plan,0,steer).rightHand
      assert(pos(wheel,grip).distanceTo(new Vector3(...target))<.00001)
    }
    disposeBoat(model)
  }
})

test('disposing the studio releases all local buffers while game lighting stays available',()=>{
  const p=boatPlan(boatOrder('release',{key:'classic'}))
  for(const view of [undefined,live()]){
    const parent=new Group(),model=buildBoat(p,0,view)
    const buffers=new Set(),materials=new Set()
    parent.add(model)
    model.traverse(o=>{
      if(!o.isMesh)return
      buffers.add(o.geometry)
      materials.add(o.material)
    })
    assert(buffers.size>3)
    for(const item of [...buffers,...materials])item.addEventListener('dispose',()=>{
      buffers.delete(item);materials.delete(item)
    })
    disposeBoat(model)
    assert.equal(parent.children.length,0)
    assert.equal(buffers.size,0)
    assert.equal(materials.size,view?2:0)
    disposeBoat(model)
  }
})
