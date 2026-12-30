import {test} from 'node:test'
import {prepareHuman,dropHuman} from '../src/human/live.js'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createMorph,createSurface,decodeCore,extendCore} from '../src/human/core.js'
import {humanLibrary,publicLibrary,enableAdult,disableAdult,adultEnabled,retainLibrary,releaseLibrary}
  from '../src/human/library.js'

const packed=id=>readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url))
const extra=packed('core-adult')
const bytes=id=>gunzipSync(packed(id))

test('a validated local overlay reuses immutable body columns but never appends private slots to a public table',()=>{
  const base=decodeCore(bytes('core')),size=base.targets.length
  const extended=extendCore(base,bytes('core-adult'))
  assert.equal(base.adult,false)
  assert.equal(extended.adult,true)
  for(const key of ['base','vertex','uv','lods','contacts','masks'])assert.equal(extended[key],base[key],key)
  for(const key of ['targets','detail','macro','modifiers'])assert.notEqual(extended[key],base[key],key)
  assert.equal(base.targets.length,size)
  assert.ok(extended.targets.length>size)
  for(let i=0;i<size;i++)assert.equal(extended.targets[i],base.targets[i])
  const extraStorage=extended.targets[size].ids.buffer
  assert.notEqual(extraStorage,base.base.buffer)
  assert.ok(extraStorage.byteLength<1024*1024)
  assert.ok(!base.modifiers.some(m=>m.adult))
  const adult=extended.modifiers.find(m=>m.adult&&m.category!=='macro')
  const descriptor={age:31,[adult.id]:adult.max}
  const fresh=createMorph(decodeCore(bytes('core'),bytes('core-adult')))
  const local=createMorph(extended),peer=createMorph(base)
  assert.deepEqual(local.set(descriptor),fresh.set(descriptor))
  assert.notDeepEqual(local.positions,peer.set(descriptor))
  assert.equal(peer.value(adult.id),undefined)
  assert.deepEqual(peer.positions,createMorph(base).set({age:31}))
  const localView=createSurface(extended),publicView=createSurface(base)
  assert.equal(localView.index,publicView.index)
  assert.notEqual(localView.position,publicView.position)
  assert.throws(()=>extendCore(extended,bytes('core-adult')))
  assert.throws(()=>extendCore(base,bytes('core')))
  assert.throws(()=>extendCore({...base,revision:'0'.repeat(40)},bytes('core-adult')))
})

test('loading a saved appearance overlaps terrain and only its own cancellation releases it',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const files=globalThis.GAME_FILES,bitmap=globalThis.createImageBitmap
  const view={},actor=view.player={view,clothes:{visible:true}}
  let opened=0,closed=0
  globalThis.createImageBitmap=async()=>{
    opened++
    return {width:1,height:1,close(){closed++}}
  }
  globalThis.GAME_FILES={human:Object.fromEntries(['core','rig','outfit'].map(id=>[id,packed(id).toString('base64')]))}
  try{
    const first=new AbortController(),second=new AbortController()
    const pending=prepareHuman(actor,first.signal)
    assert(pending instanceof Promise)
    first.abort()
    assert.equal(actor.humanTicket,null)
    assert.equal(prepareHuman(actor,first.signal),undefined)
    await pending
    assert.equal(actor.humanAssets,null)
    assert.equal(actor.humanFailed,false)
    const count=opened
    assert(count>0)
    const current=prepareHuman(actor,second.signal)
    assert.equal(prepareHuman(actor),current)
    await current
    assert.equal(actor.humanAssets,await humanLibrary())
    assert.equal(actor.humanAvatar,null)
    assert.equal(actor.clothes.visible,true)
    assert.equal(opened,count)
    dropHuman(actor)
    const next=prepareHuman(actor)
    second.abort()
    await next
    assert.equal(actor.humanTicket,next)
    assert.equal(actor.humanAssets,await humanLibrary())
    t.mock.timers.tick(45001)
    assert.equal(closed,0)
    dropHuman(actor)
    t.mock.timers.tick(45001)
    assert.equal(closed,count)
    await prepareHuman(actor,AbortSignal.abort())
    assert.equal(actor.humanTicket,null)
  }finally{
    dropHuman(actor)
    t.mock.timers.tick(45001)
    if(files===undefined)delete globalThis.GAME_FILES
    else globalThis.GAME_FILES=files
    if(bitmap===undefined)delete globalThis.createImageBitmap
    else globalThis.createImageBitmap=bitmap
  }
})

test('latest verified activation wins, unload cancels pending work and the last release closes each shared texture',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const previous=globalThis.GAME_FILES,bitmap=globalThis.createImageBitmap
  let closed=0,loaded=0
  globalThis.createImageBitmap=async()=>{
    loaded++
    return {width:1,height:1,close(){closed++}}
  }
  const human=Object.fromEntries(['core','rig','outfit'].map(id=>[id,packed(id).toString('base64')]))
  human.extension={size:extra.length,sha256:createHash('sha256').update(extra).digest('hex')}
  globalThis.GAME_FILES={human}
  const valid=new Blob([extra])
  function delayed(){
    const {resolve,promise}=Promise.withResolvers()
    const activation=enableAdult({size:valid.size,arrayBuffer:()=>promise})
    return {activation,finish:()=>resolve(valid.arrayBuffer())}
  }
  let retained=false
  try{
    await assert.rejects(enableAdult(new Blob([new Uint8Array(extra.length)])),/does not match/)
    await assert.rejects(enableAdult(new Blob([extra.subarray(1)])),/this release/)
    assert.equal(loaded,0)
    retainLibrary()
    retained=true
    const peer=await publicLibrary(),local=await humanLibrary()
    const base=peer.core
    assert.equal(local.core,base)
    const first=delayed()
    assert.equal(await enableAdult(valid),true)
    assert.ok(adultEnabled())
    const selected=local.core
    assert.equal(selected.adult,true)
    assert.equal(selected.base,base.base)
    assert.equal(peer.core,base)
    assert.equal((await publicLibrary()).core,base)
    first.finish()
    assert.equal(await first.activation,false)
    assert.equal(local.core,selected)
    const pending=delayed()
    disableAdult()
    pending.finish()
    assert.equal(await pending.activation,false)
    assert.equal(local.core,base)
    assert.equal(adultEnabled(),false)
    assert.equal(await enableAdult(valid),true)
    t.mock.timers.tick(60000)
    assert.equal(closed,0)
    assert.ok(loaded>0)
    releaseLibrary()
    retained=false
    t.mock.timers.tick(45001)
    assert.equal(closed,loaded)
    assert.equal(adultEnabled(),false)
    assert.equal(local.core,base)
    local.dispose()
    assert.equal(closed,loaded)
  }finally{
    if(retained)releaseLibrary()
    disableAdult()
    t.mock.timers.tick(45001)
    if(previous===undefined)delete globalThis.GAME_FILES
    else globalThis.GAME_FILES=previous
    if(bitmap===undefined)delete globalThis.createImageBitmap
    else globalThis.createImageBitmap=bitmap
  }
})
