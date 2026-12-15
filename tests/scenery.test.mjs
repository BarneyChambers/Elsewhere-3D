import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Euler,Color,InstancedMesh,BufferGeometry,MeshBasicMaterial} from 'three'
import {Scenery} from '../src/scenery.js'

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
  return {sector,view,game,group,sync,versions,x}
}

const planter=(x,tone=0x90afa0)=>({key:'planter',p:[x,1],theta:.4,y:2,tone,scale:1,tilt:0})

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
