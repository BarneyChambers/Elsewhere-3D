import test from 'node:test'
import assert from 'node:assert/strict'
import {buildOrder,orderCode} from '../src/coach/catalogue.js'
import {boatCode} from '../src/boats/catalogue.js'
import {openStudioBuild} from '../src/motor-panel.js'
import {studioLink,studioFragment} from '../src/studio-links.js'
import {readLocation} from '../src/location.js'
import {trialLink} from '../tools/boat-studio/library.js'

const seed='Halcyon #12 / 金 + البحر &\u00a0Å'
const motor=orderCode(buildOrder(seed,'citybike'))
const boat='EW1-skiff-bc42b05b-07'
function launch(request){
  const app={show(panel){this.panelId=panel},start(options){this.trip=options}}
  assert(openStudioBuild(app,request))
  return app
}

test('studio buttons leave only the capture opt-out in web requests and keep the exact build in both editions',()=>{
  for(const address of ['file:///Library%20One/Motor%20Pool.html','https://example.invalid/Motor%20Pool.html']){
    const page=new URL(address+'?capture=off&profile=gpu&motorSeed=stale#page=saved')
    for(const key of ['citybike','supercar','cafe']){
      const code=orderCode(buildOrder(seed,key))
      const href=studioLink({motor:code,motorSeed:seed},page)
      assert(href.includes('?capture=off#motor='))
      const dest=new URL(href,page)
      assert.equal(dest.pathname,page.protocol==='file:'?'/Library%20One/Elsewhere%203D.html':'/')
      assert.equal(dest.search,'?capture=off')
      assert(!dest.href.includes('stale'))
      assert.equal(readLocation(dest.hash),null)
      const app=launch(studioFragment(dest.hash))
      assert.equal(app.panelId,'new')
      assert.equal(app.mode,'explore')
      assert.equal(app.lastCar.code,code)
      assert.equal(app.motorSeed,seed)
      assert(!app.trip)
    }
  }
})

test('Boat Yard starts the selected trip from a file or host, preserving legacy queries',()=>{
  for(const origin of ['file:///Library%20One/Boat%20Yard.html','https://example.invalid/Boat%20Yard.html']){
    const start=launch({boat}).trip
    const file=new URL(trialLink(start.boat,'?capture=off&extra=value'),origin)
    assert.equal(file.hash,'#boat='+boat)
    assert.equal(file.search,'?capture=off')
    const old=new URL('./Elsewhere%203D.html?capture=off&boat='+boat,origin)
    for(const request of [studioFragment(file.hash),Object.fromEntries(old.searchParams)]){
      const trial=launch(request).trip
      assert.equal(boatCode(trial.boat),boat)
      assert.equal(trial.seed,start.seed)
      assert.deepEqual(trial.point,start.point)
    }
  }
})

test('named legacy motors stay readable and an unrelated label cannot retitle a build',()=>{
  const url=new URL('https://example.invalid/?'+new URLSearchParams({motor,motorSeed:seed}))
  assert.equal(launch(Object.fromEntries(url.searchParams)).motorSeed,seed)
  const altered=studioLink({motor,motorSeed:'Another name'},{search:'?capture=on&postcard=other'})
  assert(!altered.includes('?'))
  assert.equal(launch(studioFragment(new URL(altered,url).hash)).motorSeed,'')
  assert.equal(launch(studioFragment('#motor='+motor)).lastCar.code,motor)
  assert.equal(studioLink({}),undefined)
})

test('world links, invitations, repeated orders and active runs take priority over a studio request',()=>{
  const world='#seed=雲&x=-0.00012&y=25.101&motor='+motor
  assert.deepEqual(readLocation(world),{seed:'雲',point:[-.00012,25.101]})
  for(const hash of [world,'#join=reserved','#boat='+boat+'&motor='+motor,'#motor=x&motor=y','#boat=x&boat=y',
    '#motor='+motor+'&motorSeed=A&motorSeed=B','#motor='+motor+'&unknown=1','#boat=','?motor='+motor,'']){
    assert.equal(studioFragment(hash),undefined,hash)
  }
  assert.equal(openStudioBuild({},{boat:'invalid'}),false)
  assert.equal(openStudioBuild({},{motor:'invalid'}),false)
  for(const app of [{panelId:'new'},{game:{}},{online:{}},{loading:true}]){
    assert.equal(openStudioBuild(app,{boat}),false)
    assert.equal(openStudioBuild(app,{motor}),false)
  }
})
