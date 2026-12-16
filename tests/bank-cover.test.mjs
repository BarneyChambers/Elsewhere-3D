import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {sampleWaterscape} from '../Elsewhere/src/waterscapes.js'
import {tile,tileAt,centerBox,HALF,SIZE,add,sub,dot,dist,unit} from '../src/geo.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {buildBankCover} from '../src/bank-cover.js'

const world=new World('Halcyon')
const stops=world.waterscapeDestinations().filter(s=>s.feature.waterscape.code!=='fjord')
const lookup=stop=>world.waterscapesIn(centerBox(stop.p,10)).find(s=>s.id===stop.feature.waterscape.id)

// Only ordinary decoration batches are available here. Calling a collider
// or registering any additional traversal surfaces would fail this test.
function patch(site,p){
  const origin=p.map(x=>SIZE*tile(x)),key=tileAt(p)
  const t={origin,box:centerBox(origin,HALF),base:new Batch(origin),near:new Batch(origin),shadows:[],
    owns:q=>tileAt(q)===key,h:q=>sampleWaterscape(site,...q,site.level||0)?.height??0}
  buildBankCover(t,site)
  return {origin,base:t.base.bake(),near:t.near.bake(),shadows:t.shadows}
}

test('all seven shore approaches have a clear eye line and visible foreground at walking scale',()=>{
  assert.equal(stops.length,7)
  for(const stop of stops){
    const site=lookup(stop)
    const {p,look,name}=stop,u=unit(sub(look,p)),ground=sampleWaterscape(site,...p,0).height
    let foreground=false
    const {base,near,origin}=patch(site,p)
    for(const {data,indices} of [base,near]){
      assert.ok(data.length>0&&data.every(Number.isFinite),name)
      assert.ok(indices.length%3===0&&indices.every(i=>i<data.length/STRIDE),name)
      for(let k=0;k<data.length;k+=STRIDE){
        const q=add(origin,[data[k],data[k+2]]),d=dist(q,p)
        assert.ok(d>1.35,name)
        if(d<9&&dot(u,sub(q,p))>.64*d){
          if(data[k+1]>ground+.05)foreground=true
          assert.ok(data[k+1]<ground+1.36,name)
        }
      }
    }
    assert.ok(foreground,name)
    assert.ok(base.data.length/STRIDE<13000&&near.data.length/STRIDE<19000,name)
  }
})

test('bar gravel, driftwood, reeds and marram are stable across sector reloads',()=>{
  const materials=new Set()
  for(const key of ['braids','flats','lagoon']){
    const stop=stops.find(s=>s.feature.waterscape.code===key)
    const site=lookup(stop),a=patch(site,stop.p)
    const b=patch(site,add(stop.p,[SIZE,0]))
    const again=patch(site,stop.p)
    assert.deepEqual(a,again)
    assert.notDeepEqual(a.origin,b.origin)
    for(const {data} of [a.base,a.near])for(let i=8;i<data.length;i+=STRIDE)materials.add(data[i])
  }
  for(const material of [T.weeds,T.solid,T.stone,T.bark])assert.ok(materials.has(material))
})
