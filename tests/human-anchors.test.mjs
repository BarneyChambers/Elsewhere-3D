import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Group,Raycaster,Texture,Vector3} from 'three'
import {generateAppearance,encodeAppearance} from '../Elsewhere/characters/appearance.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {createLibrary} from '../src/human/avatar.js'
import {equipHuman} from '../src/human/persistence.js'
import {Survivor} from '../src/survivor.js'
import {Gear} from '../src/gear.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {equip,dress} from '../src/wardrobe/wardrobe.js'
import {world,input} from './fixture.mjs'

const read=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
const wardrobe=id=>equip({...dress(1,290),items:[]},id)

async function scene(){
  const library=await createLibrary(read,async()=>new Texture())
  const {scene:root,mesh,animations}=await motionReference()
  const origin=new Vector3(),view={settings:{quality:2},material:()=>({defines:{},dispose(){}}),
    uniforms:{lampOrigin:{value:origin}}}
  const actor=view.player=new Survivor(view,'hiker',{root,mesh,animations})
  const g=world({mode:'explore'})
  equipHuman(g,encodeAppearance(generateAppearance(992,'Builder')))
  actor.humanAssets=library
  const sample=()=>{actor.pose(g,g.time,1/60);root.updateMatrixWorld(true)}
  sample()
  return {actor,g,view,sample,origin,dispose(){actor.dispose();library.dispose()}}
}

function ride(g,key){
  const bike=orderVehicle(buildOrder('bright sky',key))
  Object.assign(bike,{p:[0,0],y:0,u:[1,0],yaw:Math.PI/2,v:1,hp:100,fuel:50})
  g.driving=bike.id;g.vehicles[bike.id]=bike
  return bike
}

function separation(actor,vertex,axis){
  const {at,positions}=actor.humanAvatar.pose,head=at.head
  head.bone.updateWorldMatrix(true,true)
  const point=new Vector3().fromArray(positions,3*vertex).sub(head.bind)
    .addScaledVector(axis,.45).applyMatrix4(head.bone.matrixWorld)
  const ray=new Raycaster(point,axis.negate().transformDirection(head.bone.matrixWorld))
  const hit=ray.intersectObject(actor.helmet.mesh,false)[0]
  assert.ok(hit)
  return .45-hit.distance
}

test('borrowed riding shells adapt to skull width, clear the chin and return to the authored head',async()=>{
  const {actor,g,sample,dispose}=await scene()
  try{
    const bike=ride(g,'superbike'),widths=[]
    for(const size of [-1,0,1]){
      const person=generateAppearance(992,'Builder')
      Object.assign(person.morphs,{'head-scale-horiz-decr-incr':size,
        'head-scale-vert-decr-incr':size,weight:.5+.5*size,height:.5+.5*size})
      g.human=encodeAppearance(person)
      sample()
      const shell=actor.helmet.mesh
      assert.equal(shell.parent,actor.humanAvatar.pose.at.head.bone)
      widths.push(shell.scale.x)
      for(const [id,axis] of [[881,[0,1,0]],[791,[0,-1,0]],[5399,[-1,0,0]],[11998,[1,0,0]]]){
        const gap=separation(actor,id,new Vector3(...axis))
        assert.ok(gap>.002&&gap<.062,'clearance at '+id+' was '+gap)
      }
    }
    assert.ok(widths[2]>widths[0])
    const old=actor.helmet.mesh
    bike.finish=3
    sample()
    assert.notEqual(actor.helmet.mesh,old)
    assert.equal(actor.helmet.mesh.parent,actor.humanAvatar.pose.at.head.bone)
    assert.equal(old.parent,null)
    ride(g,'citybike')
    sample()
    assert.equal(actor.helmet.coverage,'open')
    assert.ok(separation(actor,881,new Vector3(0,1,0))>.01)
    const shell=actor.helmet.mesh
    equipHuman(g,undefined)
    sample()
    assert.equal(shell.parent,actor.head)
    assert.deepEqual(shell.position.toArray(),[0,0,0])
    assert.deepEqual(shell.scale.toArray(),[1,1,1])
    g.driving=null
    sample()
    assert.equal(actor.helmet.mesh,null)
    assert.equal(shell.parent,null)
  }finally{dispose()}
})

test('lamp clip follows the animated outer surface through refits and restores the legacy torch for costumes',async()=>{
  const {actor,g,view,sample,origin,dispose}=await scene()
  const lamp=new Group(),lens=new Group(),ray=new Raycaster()
  const gear=Object.assign(new Gear(),{root:new Group(),slots:{lamp},lens,rations:new Map()})
  gear.root.matrixAutoUpdate=false
  gear.root.add(lamp);lamp.add(lens);lens.position.set(0,.155,.039)
  function clearance(y){
    const avatar=actor.humanAvatar
    const layers=[avatar.outfit.group.getObjectByName('HM08 cloth'),...avatar.gear?.group.children??[]]
    ray.ray.origin.set(0,y,.12).applyMatrix4(lamp.matrixWorld)
    ray.ray.direction.set(0,0,-1).transformDirection(lamp.matrixWorld)
    return (ray.intersectObjects(layers,false)[0]?.distance??Infinity)-.12
  }
  try{
    for(const id of ['tee','fieldJacket','plateCarrier']){
      g.wardrobe=wardrobe(id)
      for(const keys of [{},{s:true,run:true},{s:true,crouch:true}]){
        for(let i=0;i<9;i++){
          g.update(1/60,{...input,...keys})
          sample()
          g.torch=true
          gear.sync(view,g)
        }
        assert.ok(gear.root.visible)
        assert.equal(gear.fitting,null)
        assert.ok(lens.getWorldPosition(new Vector3()).distanceTo(origin)<1e-6)
        assert.ok(Math.abs(clearance(.122)-.015)<.0002,id)
        assert.ok(clearance(.155)>-.01&&clearance(.06)<.045)
      }
    }
    g.wardrobe=wardrobe('banana')
    sample()
    gear.sync(view,g)
    assert.equal(actor.humanAvatar.root.visible,false)
    assert.equal(gear.fitting,actor.clothes.geometry.id)
    g.torch=false
    gear.sync(view,g)
    assert.equal(gear.root.visible,false)
  }finally{dispose()}
})
