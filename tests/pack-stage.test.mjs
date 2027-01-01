import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DoubleSide,Group,Mesh,Raycaster,Scene,ShaderMaterial,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {starterDNA} from '../src/wardrobe/identity.js'
import {changeBuild} from '../src/wardrobe/dna.js'
import {world,input} from './fixture.mjs'
import {outfits,Survivor} from '../src/survivor.js'
import {gunIds} from '../src/field-kit.js'
import {FieldProps,propMesh} from '../src/field-props.js'
import {Gear} from '../src/gear.js'
import {PackStage} from '../src/pack-stage.js'
import {tryOn} from '../src/wardrobe/try-on.js'
import {mirrorPose} from '../src/wardrobe/try-on-panel.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
globalThis.ImageData=class {}

for(const name of Object.keys(outfits))test(name+' inventory attaches the equipped model to the posed hand, then clears it',async()=>{
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  const actor=new Survivor({material:uniforms=>new ShaderMaterial({uniforms})},name,{root,mesh,animations})
  const stage=Object.assign(new PackStage(),{name,pending:Promise.resolve(actor)})
  const game=world({mode:'explore',outfit:name})
  const scene=new Scene(),player={root:new Group(),name}
  scene.matrixWorldAutoUpdate=scene.matrixAutoUpdate=false
  const gear=Object.assign(new Gear(),{root:new Group(),slots:{pack:new Group(),roll:new Group(),lamp:new Group()},rations:new Map()})
  gear.root.matrixAutoUpdate=false
  const meshes=new Map([...gunIds,'sword','grenade'].map(id=>{
    const prop=new Mesh(propMesh(id))
    prop.visible=false
    prop.layers.enable(3)
    scene.add(prop)
    return [id,prop]
  }))
  const props=Object.assign(Object.create(FieldProps.prototype),{meshes,flash:{},smoke:{},dust:{}})
  const canvas={isConnected:true,clientWidth:100,clientHeight:150,getContext:()=>({putImageData(){}})}
  const gl={getClearAlpha:()=>1,getRenderTarget:()=>null,setClearAlpha(){},setRenderTarget(){},readRenderTargetPixels(){}}
  const view={scene,player,props,gear,gl,uniforms:{inPack:{value:0}}}
  scene.add(gear.root,player.root)
  // The main renderer normally writes world-space transforms at the end of each frame.
  // A paused inventory must not depend on another frame, or walk the loaded town.
  scene.updateMatrixWorld=()=>assert.fail('unexpected world update')
  for(const id of [...gunIds,'sword',null]){
    game.equip={back:'ruck',...(!id?{}:id==='sword'?{blade:id}:{gun:id})}
    if(!id)game.effects.toss={released:false,progress:.2}
    for(const obj of [gear.root,...meshes.values()])obj.matrixWorld.makeTranslation(140,30,-91)
    gl.render=(_,camera)=>{
      const drawn=[...meshes].filter(([,obj])=>obj.visible&&camera.layers.test(obj.layers))
      assert.deepEqual(drawn.map(([key])=>key),id?[id]:[])
      assert(!gear.root.visible,'the pack is already fitted to the survivor')
      assert.equal(actor.fittedHero,true,'use the studio mesh on the inventory actor')
      assert(actor.fitted.items.some(i=>i.id==='expeditionPack'))
      assert(actor.clothes.visible&&camera.layers.test(actor.clothes.layers))
      assert(!actor.mesh.visible)
      if(!id)return
      const right=actor.driver.arms[1]
      const palm=right.palm.clone().applyMatrix4(right.hand.matrixWorld)
      const item=new Vector3().setFromMatrixPosition(drawn[0][1].matrixWorld)
      assert(item.distanceTo(palm)<.002,id+' missed palm')
      camera.updateMatrixWorld()
      const prop=drawn[0][1],points=prop.geometry.attributes.position
      for(let i=0;i<points.count;i++){
        item.fromBufferAttribute(points,i).applyMatrix4(prop.matrixWorld).project(camera)
        assert(Math.max(Math.abs(item.x),Math.abs(item.y),Math.abs(item.z))<1,id+' clipped')
      }
    }
    for(const angle of [-.46,1.21,2.9,-2.06]){
      stage.angle=angle
      await stage.draw({view,game},canvas)
    }
    assert.equal(root.parent,null)
    assert(player.root.visible)
  }
  // Paused worlds do not normally update scene matrices. Check that a
  // supply is in the same palm as the live pose even before the next frame.
  for(const id of ['water','bandage','beans','water',null]){
    if(id){
      game.bag[id]=1
      assert(game.holdItem(id))
    }else game.clearHands()
    for(const prop of gear.rations.values())prop.matrixWorld.makeTranslation(99,4,-91)
    gl.render=(_,camera)=>{
      const visible=[...gear.rations.values()].filter(prop=>prop.visible&&camera.layers.test(prop.layers))
      assert.equal(visible.length,id?1:0)
      if(!id)return
      const prop=visible[0]
      assert.equal(actor.grip.item,id)
      assert(prop.geometry.attributes.position.count>0)
      const point=new Vector3().setFromMatrixPosition(prop.matrixWorld)
      assert(point.distanceTo(actor.grip.position)<.001,'misplaced '+id)
      camera.updateMatrixWorld()
      point.project(camera)
      assert(Math.max(Math.abs(point.x),Math.abs(point.y))<1,'clipped '+id)
    }
    await stage.draw({view,game},canvas)
  }
  const id='found_chefJacket',red={color:0x912c2a,pattern:'floral'}
  const {look}=tryOn(game,id,red)
  const fitting={look,camera:mirrorPose(id),active:()=>true}
  const equipped={...game.equip}
  const rotation=stage.angle
  let paints=0
  gear.sync=props.update=()=>assert.fail('a fitting must not move live equipment')
  gl.render=(privateScene,camera)=>{
    paints++
    assert.notEqual(privateScene,scene)
    assert.equal(root.parent,privateScene)
    assert.equal(player.root.visible,true)
    assert.equal(view.uniforms.inPack.value,1)
    assert(actor.fitted.items.some(i=>i.id==='chefJacket'&&i.pattern===red.pattern&&i.color===red.color))
    assert(camera.layers.test(actor.clothes.layers))
    camera.updateMatrixWorld()
    for(const y of [0,1.96])assert(Math.abs(new Vector3(0,y,0).project(camera).y)<1)
  }
  for(const yaw of [0,1.4,3]){
    fitting.camera.yaw=yaw
    await stage.draw({view,game},canvas,fitting)
    assert.deepEqual(game.equip,equipped)
    assert.equal(root.parent,null)
    assert.equal(view.uniforms.inPack.value,0)
    assert.equal(stage.angle,rotation)
  }
  const late=stage.draw({view,game},canvas,fitting)
  fitting.active=()=>false
  await late
  assert.equal(paints,3)
})

test('the lit torch stays on the outer chest through a refit, walk and sprint',async()=>{
  for(const name of Object.keys(outfits)){
    const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
    const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
    const mesh=root.getObjectByProperty('isSkinnedMesh',true)
    const player=new Survivor({material:()=>new ShaderMaterial({side:DoubleSide})},name,{root,mesh,animations})
    const g=world({mode:'explore',outfit:name})
    const lamp=new Group(),lens=new Group(),origin=new Vector3()
    const gear=Object.assign(new Gear(),{root:new Group(),slots:{lamp},lens,rations:new Map()})
    gear.root.matrixAutoUpdate=false
    gear.root.add(lamp)
    lamp.add(lens)
    lens.position.set(0,.155,.039)
    const view={player,uniforms:{lampOrigin:{value:origin}}}
    const ray=new Raycaster()
    const depth=y=>{
      ray.ray.origin.set(0,y,.08).applyMatrix4(lamp.matrixWorld)
      ray.ray.direction.set(0,0,-1).transformDirection(lamp.matrixWorld)
      return (ray.intersectObject(player.clothes,false)[0]?.distance??Infinity)-.08
    }
    for(const build of ['Regular','Skinny','Heavy']){
      g.dna=changeBuild(starterDNA(name),build)
      for(const keys of [{},{s:true,slow:true},{s:true,run:true}]){
        for(let i=0;i<34;i++){
          g.update(1/60,{...input,...keys})
          player.pose(g,g.time,1/60)
          root.updateMatrixWorld(true)
          if(i%10!==3)continue
          g.torch=true
          gear.sync(view,g)
          assert(gear.root.visible)
          assert(origin.distanceTo(lens.getWorldPosition(new Vector3()))<1e-6)
          const label=name+' '+build+' '+i
          assert(depth(.155)>-.03,'buried lens '+label)
          assert(depth(.13)<.039||depth(.10)<.019,'detached lamp '+label)
        }
      }
    }
    gear.sync(view,{...g,torch:false})
    assert(!gear.root.visible)
  }
})
