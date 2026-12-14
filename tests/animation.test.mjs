import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Survivor,outfits} from '../src/survivor.js'
import {world,advance} from './fixture.mjs'

// Decode the real bones, curves and geometry in Node. Only the images and
// material compilation need a browser. No renderer is used in this test.
globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
async function rig(name){
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=scene.getObjectByProperty('isSkinnedMesh',true)
  return new Survivor({material:()=>({defines:{}})},name,{root:scene,mesh,animations})
}
function clearance(actor,g){
  const mesh=actor.mesh,pos=mesh.geometry.attributes.position,v=new Vector3()
  actor.root.updateMatrixWorld(true)
  return actor.feet.legs.map(leg=>{
    let min=Infinity
    for(const i of leg.indices){
      mesh.applyBoneTransform(i,v.fromBufferAttribute(pos,i)).applyMatrix4(mesh.matrixWorld)
      min=Math.min(min,v.y-g.space.height([v.x+g.p[0]-actor.root.position.x,v.z+g.p[1]-actor.root.position.z]))
    }
    return min
  })
}
function pose(actor,g,input,frame){
  advance(g,1/60,input)
  actor.root.position.set(g.p[0]+(frame>66?128:0),g.y,g.p[1])
  actor.pose(g,g.time,1/60)
}
for(const name of Object.keys(outfits)){
  test(name+' anchors boots on grades and alternates footfalls in each direction',async()=>{
    const actor=await rig(name)
    const g=world({mode:'explore'})
    g.space.height=([x,z])=>x*.088+z*.036
    for(let i=0;i<45;i++)pose(actor,g,{},i)
    const resting=clearance(actor,g)
    assert(resting.every(h=>Math.abs(h)<.02),'idle clearance '+resting)
    for(const controls of [{a:true},{d:true},{s:true},{w:true},{w:true,run:true}]){
      const game=world({mode:'explore'})
      game.focus=!controls.w
      const sounds=[]
      game.sound=(name,p)=>sounds.push({name,p})
      actor.reset()
      const lowest=[Infinity,Infinity]
      for(let i=0;i<135;i++){
        pose(actor,game,controls,i)
        if(i>33)clearance(actor,game).forEach((v,j)=>lowest[j]=Math.min(lowest[j],v))
      }
      assert(lowest.every(v=>Math.abs(v)<.02),JSON.stringify(controls)+' boot contact '+lowest)
      assert(sounds.length>=3&&sounds.length<=10,JSON.stringify(controls)+' footfalls '+sounds.length)
      assert(sounds.every(s=>s.name==='grass'&&s.p.every(Number.isFinite)))
      assert(actor.mesh.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)))
    }
  })
}

