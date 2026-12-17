import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {ShaderMaterial,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {world,flat} from './fixture.mjs'
import {outfits,Survivor} from '../src/survivor.js'
import {blades,weaponMove} from '../src/melee-kit.js'
import {meleeMesh} from '../src/melee-model.js'
import {selectGun} from '../src/field-state.js'
import {infected} from '../src/horde.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
const ids=Object.keys(blades)

test('the 50 hand tools have unique silhouettes and a bounded single draw',()=>{
  const variants=new Set()
  for(const id of ids){
    const geo=meleeMesh(id)
    const {position,normal,partData,alloy}=geo.attributes
    for(const attr of [position,normal,partData,alloy]){
      assert.equal(attr.count,position.count,id)
      assert(attr.array.every(Number.isFinite),id)
    }
    assert.equal(geo.groups.length,0,id)
    assert(geo.index.count/3<=5500,id)
    assert(geo.index.array.every(i=>i<position.count),id)
    assert(Math.abs(geo.boundingBox.max.z-blades[id].length*.001)<.025,id)
    variants.add(createHash('sha256').update(position.array).digest('hex'))
    geo.dispose()
  }
  assert.equal(ids.length,50)
  assert.equal(variants.size,50)
})

test('each tool costs stamina, has a contact frame and cannot hit twice or through cover',()=>{
  for(const id of ids){
    const g=world({mode:'explore'})
    assert(selectGun(g,id))
    const hp=600,z=infected('test',[0,-.93],2,true)
    z.hp=hp
    g.enemies=[z]
    const start=g.stamina,ammo=g.bag.ammo
    g.melee.start(g)
    const a=g.melee.active
    assert(a&&a.style===blades[id]&&g.stamina<start,id)
    a.age=a.move.hit-.001;g.melee.impact(g)
    assert.equal(z.hp,hp,id)
    a.age=a.move.hit;g.melee.impact(g)
    const after=z.hp
    assert(after<hp&&a.pause>0,id)
    assert.equal(g.melee.event.weapon,id)
    if(id==='fw136')assert(z.stagger>1.4)
    g.melee.impact(g)
    assert.equal(z.hp,after,id)
    assert.equal(g.bag.ammo,ammo)
    assert(g.give(id,-1))
    assert(!g.equip.blade&&!g.melee.active)
  }
  const g=world({mode:'explore'},flat(0,0,[{a:[-2,-.74],b:[2,-.74],r:.09,y:0,h:3}]))
  const z=infected('blocked',[0,-1.54],2,true)
  g.enemies=[z]
  assert(selectGun(g,'fw143'))
  g.melee.start(g)
  g.melee.active.age=g.melee.active.move.hit;g.melee.impact(g)
  assert.equal(g.melee.event,null)
})

for(const name of Object.keys(outfits))test(name+' keeps the handle planted at rest, during the wind-up and through contact',async()=>{
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  const actor=new Survivor({material:uniforms=>new ShaderMaterial({uniforms})},name,{root,mesh,animations})
  const [left,right]=actor.driver.arms
  const palm=hand=>hand.palm.clone().applyMatrix4(hand.hand.matrixWorld)
  const g=world({mode:'explore',outfit:name})
  const pose=actor.fight.weapon
  for(const id of ids){
    assert(selectGun(g,id))
    actor.reset()
    const style=blades[id]
    const sample=(kind,time)=>{
      g.time+=1/60
      actor.pose(g,g.time,1/60)
      root.updateMatrixWorld()
      assert(palm(right).distanceTo(pose.position)<.002,id)
      if(style.grip){
        const p=new Vector3(0,style.family==='saw'?.126:style.n===150?.082:0,style.grip*.001)
        const d=palm(left).distanceTo(p.applyQuaternion(pose.rotation).add(pose.position))
        assert(d<.003,id+' '+kind+' phase '+time+' left palm '+d)
      }
    }
    sample('rest',0)
    for(const kind of ['rising','return','turn','riposte']){
      const move=weaponMove(style,kind)
      for(const age of [move.hit*.54,move.hit,move.hit+(move.end-move.hit)*.36]){
        g.melee.active={kind,style,move,age,step:0,point:{p:[0,-1.23],y:1.21}}
        g.attack=1-age/move.end
        root.position.set(age>=move.hit?128:0,0,0)
        sample(kind,age)
      }
    }
    g.melee.reset(g)
  }
})
