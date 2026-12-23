import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Euler,Color,InstancedMesh,BufferGeometry,MeshBasicMaterial,BoxGeometry,Frustum,Plane,Vector3,Scene} from 'three'
import {Scenery} from '../src/scenery.js'
import {StreetActors} from '../src/street-actors.js'

function sample(){
  const scene=new Scenery()
  const group=new InstancedMesh(new BufferGeometry(),new MeshBasicMaterial(),256)
  group.placed=[]
  group.setColorAt(0,new Color())
  Object.assign(scene,{instance:new Matrix4(),rotation:new Euler(),spin:new Matrix4(),color:new Color(),
    groups:new Map([['planter',group]])})
  const sector={origin:[0,0],scenery:[]},view={origin:[0,0],quality:2,interiors:new Map()}
  const game={p:[0,0],time:0,space:{sectors:new Map([['0,0',sector]])}}
  const sync=()=>scene.sync(view,game)
  const versions=()=>[group.instanceMatrix.version,group.instanceColor.version]
  const x=i=>group.instanceMatrix.array[i*16+12]
  return {sector,view,game,group,scene,sync,versions,x}
}

const planter=(x,tone=0x90afa0)=>({key:'planter',p:[x,1],theta:.4,y:2,tone,scale:1,tilt:0})

test('a shed built into the tile leaves the ordinary shed instances and their GPU slots intact',()=>{
  const {sector,scene,group,sync,versions,x}=sample()
  scene.groups.set('shed',group)
  scene.groups.delete('planter')
  const sheds=[9,12,14].map(n=>({...planter(n),key:'shed'}))
  sheds[1].baked=true
  sector.scenery.push(...sheds)
  sync()
  assert.equal(group.count,2)
  assert.deepEqual([x(0),x(1)],[9,14])
  const stored=versions()
  sector.scenery.splice(1,1)
  sync()
  assert.deepEqual(versions(),stored)
})

test('automatic detail changes keep street obstacles in the same GPU slots until the preset changes',()=>{
  const {sector,view,group,sync,versions,x}=sample()
  sector.scenery.push(planter(9),planter(46),planter(74))
  view.settings={quality:2}
  sync()
  const stored=versions()
  for(const q of [1,0,1,0]){
    view.quality=q
    sync()
    assert.equal(group.count,3)
    assert.deepEqual([x(0),x(1),x(2)],[9,46,74])
    assert.deepEqual(versions(),stored)
  }
  view.settings.quality=1;sync()
  assert.equal(group.count,2)
  view.settings.quality=0;sync()
  assert.equal(group.count,1)
})

test('legacy walkers, ordinary cars and abandoned getaway cars never draw occupants',()=>{
  const {view,game:g}=sample()
  const actors=new StreetActors(view,[])
  const people=new Map([20,96].map(x=>[x,{id:'walk'+x,p:[x,0],y:0,yaw:0,v:0}]))
  g.seedInt=7
  const cars=new Map([[1,{p:[1,0],driverHP:100}],[2,{p:[2,0],getaway:true,driverHP:0}]])
  g.traffic={cars,people,pose:()=>assert.fail('requested pose for a retired street actor')}
  for(const quality of [0,1,2]){
    view.quality=quality
    assert.equal(actors.sync(view,g,0),0)
    assert.equal(actors.actors.size,0)
  }
})

test('stationary street and room props keep their GPU data until a slot or origin changes',()=>{
  const {sector,view,game,group,sync,versions,x}=sample()
  sector.scenery.push(planter(-77),planter(4,0xff0000))
  const room={y:7,fittings:[{...planter(13),model:'planter'}]},mesh={visible:true}
  view.interiors.set(room,{mesh})
  sync()
  assert.equal(group.count,3)
  assert.deepEqual([x(0),x(1),x(2)],[-77,4,13])
  const stored=versions()
  game.p[0]=1
  sync()
  assert.deepEqual(versions(),stored)
  game.p[0]=38
  sync()
  assert.deepEqual([x(0),x(1)],[4,13])
  assert.equal(group.count,2)
  assert.deepEqual([...group.instanceColor.array.slice(0,3)],[1,0,0])
  assert.notDeepEqual(versions(),stored)
  view.origin[0]=128
  sync()
  assert.deepEqual([x(0),x(1)],[-124,-115])
  mesh.visible=false
  sector.scenery=[]
  sync()
  assert.equal(group.count,0)
  assert.equal(group.visible,false)
  assert.equal(group.placed.length,0)
  mesh.visible=true
  sync()
  assert.equal(group.count,1)
  assert.equal(x(0),-115)
  assert.ok(Math.abs(group.instanceMatrix.array[13]-7.013)<.00001)
})

test('an impact animates the same slot to rest and a second collision restarts motion',()=>{
  const {sector,game,sync,versions,x}=sample()
  const o=planter(1)
  sector.scenery.push(o)
  sync()
  o.fall={yaw:0,down:1.3,spin:.2,end:[3,1],y:2,w:.3,h:.6,d:.3,hop:.2,at:0,life:1}
  game.time=.5
  sync()
  const mid=x(0)
  assert.notEqual(mid,1)
  game.time=1.1
  sync()
  assert.notEqual(x(0),mid)
  const settled=versions()
  game.time=3
  sync()
  assert.deepEqual(versions(),settled)
  o.fall={...o.fall,at:3,end:[8,1]}
  game.time=4.1
  const before=x(0)
  sync()
  assert.ok(Math.abs(x(0)-before-5)<.00001)
  delete o.fall
  sync()
  assert.equal(x(0),1)
})


test('street batches keep separate camera, sun and mirror prefixes including scaled and falling props',()=>{
  const {sector,game,group,sync,scene,view}=sample()
  group.geometry=new BoxGeometry(1,1,1)
  const root=new Scene()
  scene.preparePasses(root)
  const left=planter(-4,0x441122),right=planter(4,0x553311)
  sector.scenery.push(left,right,{...planter(-1.25),scale:2})
  const half=sign=>{
    const frustum=new Frustum()
    for(const plane of frustum.planes)plane.constant=500
    frustum.planes[0]=new Plane(new Vector3(sign,0,0),0)
    return frustum
  }
  function draw(sign,mask){
    scene.clip(half(sign),mask)
    const list=[]
    root.traverseVisible(o=>{if(o.isInstancedMesh&&(o.layers.mask&mask))list.push(o)})
    assert(list.length<=1)
    return list[0]
  }
  sync()
  const main=draw(1,1),sun=draw(-1,2),mirror=draw(1,4)
  assert.equal(main.count,2)
  assert.equal(sun.count,2)
  assert.notEqual(mirror,main)
  assert.equal(sun.instanceMatrix.array[12],-4)
  assert.equal(main.instanceMatrix.array[12],4)
  assert.equal(main.instanceMatrix.array[15],2)
  assert.equal(main.instanceColor.array[0],Math.fround(85/255))
  const version=main.instanceMatrix.version
  sync()
  assert.equal(draw(1,1).instanceMatrix.version,version)
  assert(draw(-1,1).instanceMatrix.version>version)
  assert.equal(main.instanceMatrix.array[12],-4)
  assert.equal(mirror.instanceMatrix.array[12],4)
  // Move one prop without changing its place or the other camera's cache.
  left.fall={at:1,life:1,end:[6,1],h:.5,w:.3,d:.3,y:2,yaw:0,down:0,hop:0,spin:0}
  game.time=2
  sync()
  assert.equal(draw(1,4).count,3)
  assert.equal(mirror.instanceMatrix.array[12],6)
  view.origin=[128,0]
  sync()
  assert.equal(draw(1,4),undefined)
  assert.equal(draw(-1,2).instanceMatrix.array[12],-122)
  game.p=[400,400]
  sync()
  assert.equal(draw(-1,2),undefined)
})

test('overflow keeps the same closest fittings and street obstacles in both sector orders',()=>{
  const {game,view,scene,group,sync,x,versions}=sample()
  const far=Array.from({length:320},(_,i)=>planter(11+i*.2))
  const sectors=[['far',{origin:[64,0],scenery:far}],['near',{origin:[0,0],scenery:[planter(2)]}]]
  const room={y:1,fittings:[{...planter(1.5),model:'planter'}]}
  view.interiors.set(room,{mesh:{visible:true}})
  game.y=1
  let first
  for(const order of [sectors,sectors.slice().reverse()]){
    game.space.sectors=new Map(order)
    sync()
    assert.equal(group.count,256)
    assert.equal(scene.omitted,66)
    assert.equal(scene.nearOmitted,0)
    assert.equal(x(0),1.5)
    assert.equal(x(1),2)
    const current=Array.from({length:256},(_,j)=>x(j))
    if(first)assert.deepEqual(current,first)
    else first=current
    const v=versions()
    sync()
    assert.deepEqual(versions(),v)
    assert.ok(group.queue.every(r=>!r.room&&!r.prop))
  }
  game.p=[71,1]
  sync()
  assert.ok(x(0)>70)
  game.space.sectors.clear()
  view.interiors.clear()
  sync()
  assert.equal(scene.omitted,0)
  assert.equal(group.queue.length,0)
})
