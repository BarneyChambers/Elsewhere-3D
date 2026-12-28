import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Texture} from 'three'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {generateAppearance,encodeAppearance} from '../Elsewhere/characters/appearance.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {createLibrary} from '../src/human/avatar.js'
import {Survivor} from '../src/survivor.js'
import {equipHuman} from '../src/human/persistence.js'
import {world} from './fixture.mjs'

test('the live actor swaps only its visible body, follows wear, reuses fits and restores old appearances',async()=>{
  const read=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
  const library=await createLibrary(read,async()=>new Texture())
  const {scene:root,mesh,animations}=await motionReference()
  const view={settings:{quality:2},material:()=>({defines:{},dispose(){}})}
  const actor=view.player=new Survivor(view,'hiker',{root,mesh,animations})
  const g=world({mode:'explore'})
  const person=generateAppearance(992,'Builder')
  equipHuman(g,encodeAppearance(person))
  actor.humanAssets=library
  actor.pose(g,0,1/60)
  const avatar=actor.humanAvatar
  assert.ok(avatar?.root.visible)
  assert.equal(actor.clothes.visible,false)
  const skin=avatar.body.geometry,shape=avatar.morph.version
  g.humanState.wetness=.8
  actor.pose(g,.1,.1)
  assert.equal(avatar.body.geometry,skin)
  assert.equal(avatar.morph.version,shape)
  assert.ok(avatar.body.material.userData.hmWeather.value.x>=.8)
  g.humanState.infection=5
  g.equip.hands='gloves'
  actor.pose(g,.2,.1)
  assert.ok(avatar.morph.version>shape)
  assert.ok(avatar.gear.group.children.length)
  assert.equal(g.human,encodeAppearance(person))
  equipHuman(g,undefined)
  actor.pose(g,.3,.1)
  assert.ok(actor.clothes.visible)
  assert.ok(!avatar.root.parent)
  actor.dispose()
  library.dispose()
})
