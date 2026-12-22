import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {boatCode,boatIndex,boatTypes,readBoatCode} from '../src/boats/catalogue.js'
import {boatPlan} from '../src/boats/plan.js'
import {buildBoat,disposeBoat} from '../src/boats/build.js'
import {distributionNotices,studioNotices} from '../tools/distribution.mjs'
import {verifyNotices} from '../Elsewhere/tools/notices.mjs'
import {bookmark} from '../tools/boat-studio/cards.js'
import {envelope,orbit,positionCamera,preset,zoom} from '../tools/boat-studio/camera.js'
import {bySeed,drives,hullNames,linkedOrder,trialLink,outfits,readSaved,samples,savedLimit,selectOrders,strip,
  writeSaved} from '../tools/boat-studio/library.js'

test('Boat Yard credits include the installed Three and font licences',()=>{
  const entries=distributionNotices('boats')
  assert.deepEqual(entries.map(([id])=>id.split(' ')[0]),[
    'three','@fontsource/anton','@fontsource/barlow-condensed','@fontsource/ibm-plex-mono'
  ])
  verifyNotices(Buffer.from(studioNotices('boats')),entries)
})

test('the catalogue and shelf each cover every model and the four outfits are playable game codes',()=>{
  for(const list of [samples,strip]){
    assert.equal(list.length,boatTypes.length)
    assert.deepEqual(new Set(list.map(o=>o.key)),new Set(boatIndex.keys()))
  }
  for(const sample of samples){
    const t=boatIndex.get(sample.key)
    assert.ok(hullNames[t.hull]&&drives[t.drive])
    for(const o of [sample,bySeed(sample,'4294967295'),bySeed(sample,'0')]){
      const results=outfits(o)
      assert.deepEqual(results.map(r=>r.variant),[0,1,2,3])
      assert.deepEqual(results[boatPlan(o).equipment.variant].order,o)
      for(const {order,variant,fit} of results){
        const plan=boatPlan(readBoatCode(boatCode(order)))
        assert.equal(plan.key,o.key)
        assert.equal(plan.order.scheme,o.scheme)
        assert.equal(plan.equipment.variant,variant)
        assert.equal(plan.equipment.fit,fit)
      }
    }
  }
  for(const bad of ['',' ','.','-1','1e5','12345678901','4294967296','0x1','0.5'])assert.equal(bySeed(samples[0],bad),undefined)
  for(const sample of samples)assert.deepEqual(linkedOrder('#boat='+boatCode(sample)),sample)
  for(const bad of ['','#boat=garbage','#boat=EW1-skiff-00003039-00&boat=x','#boat=%25'])assert.equal(linkedOrder(bad),undefined)
})

test('Studio and gallery bookmarks announce the next action as the saved state changes',()=>{
  const button={setAttribute(key,value){this[key]=value}}
  for(const shortcut of [true,false])for(const held of [false,true,false]){
    bookmark(button,'Blue Watch',held,shortcut)
    assert.equal(button['aria-pressed'],String(held))
    assert.equal(button.title,(held?'Remove Blue Watch from Saved':'Save Blue Watch')+(shortcut?' (S)':''))
    assert.equal(button['aria-label'],button.title)
  }
})

test('fleet search, filters and sorting are local to the displayed collection',()=>{
  const names=orders=>orders.map(o=>o.key)
  assert.deepEqual(names(selectOrders(samples,{search:' pilot  dawn '})),['pilot'])
  assert.deepEqual(names(selectOrders(samples,{drive:'electric'})),['punt','pram','day','riverbus'])
  assert.deepEqual(names(selectOrders(samples,{tier:'legendary',water:'river'})),[])
  assert.equal(selectOrders(samples,{sort:'speed'})[0].key,'record')
  assert.equal(selectOrders(samples,{sort:'length'})[0].key,'pram')
  assert.ok(selectOrders(samples,{water:'offshore'}).every(o=>boatIndex.get(o.key).offshore))
  assert.deepEqual(selectOrders(samples,{search:boatCode(samples[2])}),[samples[2]])
  assert.deepEqual(names(samples),boatTypes.map(t=>t.key))
})

test('saved boats round-trip, deduplicate on import and reject invalid data without changing existing builds',()=>{
  const before=writeSaved(samples)
  assert.deepEqual(readSaved(before,samples),samples)
  assert.deepEqual(readSaved(before),samples)
  const overflow=Array.from({length:savedLimit+1},(_,stamp)=>({...samples[0],stamp}))
  for(const bad of [null,'','[]','{}','null','{','x'.repeat(65537),writeSaved(overflow),
    before.replace('EW1','EW2'),before.replace('EW1-skiff','EW1-unknown')]){
    assert.throws(()=>readSaved(bad,samples))
    assert.equal(writeSaved(samples),before)
  }
})

test('studio cameras fit every hull and mast on a narrow phone, a gallery card and a landscape screen',()=>{
  const camera=new PerspectiveCamera()
  const v=new Vector3()
  for(const order of samples){
    const plan=boatPlan(order),model=buildBoat(plan)
    try{
      const bounds=envelope(model,plan)
      for(const aspect of [.76,416/226,3.5]){
        for(const name of ['angle','bow','stern','side','top']){
          positionCamera(camera,aspect,bounds,plan,preset(name))
          camera.updateMatrixWorld()
          for(const local of bounds.points){
            v.copy(local).add(bounds.origin).project(camera)
            if(!(Math.abs(v.x)<.93&&Math.abs(v.y)<.88&&v.z>0&&v.z<1))assert.fail(order.key+' '+name+' '+v.toArray())
          }
        }
        const helm=preset('helm')
        positionCamera(camera,aspect,bounds,plan,helm)
        assert.deepEqual(camera.position.toArray(),plan.helm.eye)
        assert.ok(camera.getWorldDirection(v).z<-.95)
        for(const angle of ['helm','drive','angle']){
          const view=preset(angle)
          orbit(view,Math.PI,10);zoom(view,100)
          positionCamera(camera,aspect,bounds,plan,view)
          assert.ok(camera.position.toArray().every(Number.isFinite))
          assert.ok(camera.projectionMatrix.elements.every(Number.isFinite))
        }
      }
    }finally{disposeBoat(model)}
  }
})

test('Drive in Explore opens the adjacent game, passing only the order and any capture opt-out',()=>{
  const code='EW1-trimaran-344efdea-0a',order=readBoatCode(code)
  for(const dir of ['file:///folder%20one/Boat%20Yard.html','http://127.0.0.1:4173/boats']){
    const url=new URL(trialLink(order,'?siege=1&capture=off&profile=2'),dir)
    assert.ok(url.pathname.endsWith('/Elsewhere%203D.html'))
    assert.equal(url.hash,'#boat='+code)
    assert.deepEqual([...url.searchParams],[['capture','off']])
    assert.deepEqual(linkedOrder(url.hash),order)
  }
  assert.equal(trialLink(order,'?capture=on'),'./Elsewhere%203D.html#boat='+code)
  assert.equal(trialLink({key:'bad'}),undefined)
})
