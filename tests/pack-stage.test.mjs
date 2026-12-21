import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group,Mesh,Scene,ShaderMaterial,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {world} from './fixture.mjs'
import {outfits,Survivor} from '../src/survivor.js'
import {gunIds} from '../src/field-kit.js'
import {FieldProps,propMesh} from '../src/field-props.js'
import {Gear} from '../src/gear.js'
import {PackStage} from '../src/pack-stage.js'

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
})
