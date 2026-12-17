import test from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Mesh,MeshBasicMaterial,Raycaster,Scene,Vector3} from 'three'
import {gunIds,weapons} from '../src/field-kit.js'
import {weaponFit,opticChoices,cleanOptics} from '../src/weapon-design.js'
import {FieldProps,propMesh} from '../src/field-props.js'
import {Cases} from '../src/ejected-cases.js'
import {setMelee,weaponMaterial} from '../src/weapon-finish.js'
import {blades,weaponMove} from '../src/melee-kit.js'

test('chain and powered tools follow the attack clock, freeze on impact and reset at rest',()=>{
  const material=weaponMaterial({})
  const travel=material.uniforms.travel.value
  for(const id of ['fw145','fw146','fw148']){
    const move=weaponMove(blades[id],'rising')
    const action={move,age:move.hit*.72,kind:'rising'}
    setMelee(material,id,action)
    assert(travel.length()>.0001,id)
    action.age=move.hit
    setMelee(material,id,action)
    const frozen=travel.clone()
    setMelee(material,id,action)
    assert(travel.equals(frozen),id)
    if(id==='fw148')assert(travel.distanceTo(new Vector3(0,1,0))<1e-6)
    setMelee(material,id,null)
    assert.equal(travel.length(),0,id)
  }
  material.uniforms.wearSheet.value.dispose()
  material.dispose()
})

test('every optic has a clear centre through all collars and mountings',()=>{
  const surface=new MeshBasicMaterial({side:DoubleSide})
  const ray=new Raycaster()
  for(const id of gunIds)for(const key of opticChoices(id)){
    const fit=weaponFit(id,key)
    assert.equal(fit.opticKey,key)
    if(fit.optic==='iron')continue
    const mesh=new Mesh(propMesh(id,key),surface)
    assert(mesh.geometry.index.count/3<22000,id+' '+key)
    for(const dx of [-.005,0,.005])for(const dy of [-.005,0,.005]){
      ray.set(new Vector3(dx,fit.sight+dy,-.5),new Vector3(0,0,1))
      const hit=ray.intersectObject(mesh)[0]
      assert(!hit,id+' '+key+' blocked at '+hit?.point.toArray())
    }
    mesh.geometry.dispose()
  }
  surface.dispose()
})

test('sights are per weapon, validated, removable and share the preview cache',()=>{
  const scene=new Scene(),material=new MeshBasicMaterial()
  const props=Object.assign(Object.create(FieldProps.prototype),{view:{scene},material,meshes:new Map()})
  const iron=props.get('falcon'),compact=props.get('falcon','scope'),long=props.get('falcon','precision')
  assert.equal(props.get('falcon','iron'),iron)
  assert.equal(props.get('falcon','precision'),long)
  assert.equal(props.meshes.size,3)
  assert(long.geometry.index.count>compact.geometry.index.count)
  assert(compact.geometry.index.count>iron.geometry.index.count)
  assert.deepEqual(cleanOptics({fw073:'iron',courier:'precision',falcon:'scope',fw001:'iron',fw175:'scope',constructor:'scope'}),
    {fw073:'iron',falcon:'scope'})
  assert.deepEqual(cleanOptics(null),{})
  assert.equal(weaponFit('comet','precision').magnification,1)
  for(const mesh of scene.children)mesh.geometry.dispose()
  material.dispose()
})

test('visiting every model retains at most eight single-draw meshes and releases old geometry',()=>{
  const scene=new Scene(),material=new MeshBasicMaterial(),keys=Object.keys(weapons)
  const props=Object.assign(Object.create(FieldProps.prototype),{view:{scene},material,meshes:new Map()})
  let freed=0
  for(const id of keys){
    const mesh=props.get(id)
    assert.equal(props.get(id),mesh)
    const g=mesh.geometry
    assert.equal(g.groups.length,0)
    assert(g.index.count/3<22000,id)
    assert(g.boundingSphere.radius>0&&g.boundingSphere.radius<2,id)
    assert(!mesh.visible)
    const {position,partData,normal,alloy}=g.attributes
    assert([partData,normal,alloy].every(a=>a.count===position.count))
    assert(position.array.every(Number.isFinite))
    g.addEventListener('dispose',()=>freed++)
    assert(props.meshes.size<=8)
  }
  assert.equal(scene.children.length,8)
  assert.equal(freed,keys.length-8)
  for(const mesh of scene.children)mesh.geometry.dispose()
  material.dispose()
})

test('spent cases are bounded, honour motion preferences and follow world-origin changes',()=>{
  const scene=new Scene(),system=new Cases(scene),view={origin:[0,0],settings:{}}
  const g={time:0,y:1},prop=new Mesh()
  prop.position.set(.2,2,.35)
  for(let i=0;i<27;i++)system.emit(view,{id:'falcon',time:0},prop,g,{action:'auto'})
  system.update(view,g)
  assert(!system.mesh.visible)
  g.time=.12;system.update(view,g)
  assert.equal(system.mesh.count,18)
  const x=system.mesh.instanceMatrix.array[12]
  view.origin[0]=128;system.update(view,g)
  assert(Math.abs(x-128-system.mesh.instanceMatrix.array[12])<.0001)
  view.settings.motion=false;system.update(view,g)
  assert(!system.mesh.visible)
  view.settings.motion=true;g.time=2;system.update(view,g)
  assert(!system.mesh.visible)
})
