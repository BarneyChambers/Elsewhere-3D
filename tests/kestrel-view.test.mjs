import assert from 'node:assert/strict'
import test from 'node:test'
import {MeshBasicMaterial,Scene} from 'three'
import {AircraftView} from '../src/aircraft-view.js'

test('both shafts share cached geometry, but only the running helicopter turns and draws trails',()=>{
  const view={scene:new Scene(),mat:new MeshBasicMaterial(),settings:{motion:true},uniforms:{drawLimit:{value:240}},
    pos:(p,y,out)=>out.set(p[0],y,p[1])}
  const draw=new AircraftView()
  const a={id:'alpha',type:'kestrel',paint:0,p:[0,0],y:22,bank:.16,pitch:.08,yaw:.28,throttle:.89,airborne:true,agl:22}
  const b={...a,id:'bravo',throttle:0,p:[40,30],y:0,airborne:false,agl:0}
  const g={p:a.p,pilot:a,planes:new Map([[a.id,a],[b.id,b]]),space:{sectors:new Map()}}
  draw.sync(view,g,1/60)
  const active=draw.roots.get(a.id),parked=draw.roots.get(b.id)
  assert.equal(draw.models.size,1)
  assert.equal(active.geometry,parked.geometry)
  assert(!active.userData.legs)
  assert.equal(active.userData.blades.length,2)
  for(const [index,rotor] of active.userData.blades.entries()){
    const other=parked.userData.blades[index],axis=index?'z':'y'
    assert.equal(rotor.geometry,other.geometry)
    const pos=rotor.geometry.attributes.position
    let radius=0
    for(let j=0;j<pos.count;j++)radius=Math.max(radius,Math.hypot(pos.getX(j),index?pos.getY(j):pos.getZ(j)))
    assert(Math.abs(radius-(index?1.25:7.31))<.01)
    assert.equal(rotor.children[0].geometry,other.children[0].geometry)
    assert.equal(rotor.children[0].geometry.attributes.color.itemSize,4)
    assert(rotor.children[0].visible&&!other.children[0].visible)
    assert(rotor.rotation[axis]>0)
    assert.equal(other.rotation[axis],0)
    if(index)assert(rotor.position.x< -8&&rotor.position.y>3)
    else assert.equal(rotor.position.length(),0)
  }
  const [main,tail]=active.userData.blades,angle=main.rotation.y
  view.settings.motion=false
  draw.sync(view,g,.1)
  assert.equal(main.rotation.y,angle)
  assert(!main.children[0].visible&&!tail.children[0].visible)
  b.p=[310,0]
  draw.sync(view,g,.05)
  assert.equal(parked.parent,null)
  draw.clear()
  assert.equal(view.scene.children.length,0)
})
