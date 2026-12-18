import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {openDistrict} from '../src/district.js'

function sample(){
  const header={version:'1',generatorId:'b'.repeat(64),seed:'Test',bounds:[0,0,40,30]}
  const p=[[2,6],[18,6],[28,6],[22,20]]
  const nodes=p.map((p,id)=>({id,p,next:[]}))
  const features=[],edges=[]
  for(const [a,b,way,oneway] of [[0,1,'main',false],[1,2,'east',false],[1,3,'ramp',true]]){
    features.push({id:way,kind:'line',p:[p[a],p[b]],tags:{highway:way==='ramp'?'motorway_link':'motorway',...(oneway&&{oneway:'yes'})}})
    const metres=Math.hypot(p[a][0]-p[b][0],p[a][1]-p[b][1])
    edges.push({a,b,metres,seconds:metres/2,oneway,way})
    nodes[a].next.push([b,metres,way])
    if(!oneway)nodes[b].next.push([a,metres,way])
  }
  features.push({id:'park',kind:'area',tags:{leisure:'park'},p:[[1,10],[15,10],[15,21],[1,21]],
    holes:[[[5,13],[5,16],[9,16],[9,13]]]})
  const turns={ways:{main:'motorway',east:'motorway',ramp:'motorway_link'},
    states:[{at:1,blocked:[2,3]},{at:1,blocked:[0]}],arrivals:{1:{2:4,0:5}}}
  return [{...header,features},{...header,nodes,edges,turns,units:'m'}]
}

test('a saved road trip honours partial edges, one-way travel and approach-specific turns',()=>{
  const client=openDistrict(...sample())
  const trip=client.route([6,6],[20,13])
  assert.deepEqual(trip.ways,['main','ramp'])
  assert.deepEqual(trip.p,[[6,6],[18,6],[20,13]])
  assert.ok(Math.abs(trip.metres-12-Math.hypot(2,7))<1e-8)
  assert.equal(trip.seconds,trip.metres/2)
  assert.equal(client.route([20,13],[6,6]),null)
  // The reverse approach can still turn at the end of the road.
  assert.deepEqual(client.route([24,6],[20,13]).p,[[24,6],[18,6],[2,6],[18,6],[20,13]])
  const [w,g]=sample()
  g.turns.arrivals[0]={1:6}
  g.turns.states.push({at:0,blocked:[1]})
  assert.equal(openDistrict(w,g).route([24,6],[20,13]),null)
  assert.equal(client.route([19,9.5],[21,16.5]).ways.length,1)
  assert.equal(client.route([21,16.5],[19,9.5]),null)
  assert.deepEqual(client.route([15,6],[5,6]).p,[[15,6],[5,6]])
  assert.equal(client.route([-4,6],[22,20]),null)
  assert.equal(client.route([6,6],[10,22],1),null)
})
test('lookup uses exported identities and respects holes in a footprint',()=>{
  const client=openDistrict(...sample())
  assert.equal(client.feature('main').tags.highway,'motorway')
  assert.equal(client.feature('missing'),null)
  assert.equal(client.at([4,15],.1).id,'park')
  assert.equal(client.at([7,15],.1),null)
  assert.equal(client.at([5,14],.1).id,'park')
  assert.equal(client.at([11,6.75],1).id,'main')
})
test('mismatched districts, damaged edges and incomplete turn maps fail at import',()=>{
  for(const damage of [
    (w,g)=>{g.seed+='x'}, (w,g)=>{g.bounds=[1,0,40,30]}, (w,g)=>{g.generatorId='c'.repeat(64)},
    (w,g)=>{g.edges[0].way='missing'}, (w,g)=>{g.edges[0].metres=NaN},
    (w,g)=>{g.nodes[0].next[0][0]=78},(w,g)=>{g.edges[0].b=78},
    (w,g)=>{g.turns.arrivals={}},(w,g)=>{g.turns.states[0].blocked=[98]},
    w=>{w.features.push(w.features[0])},w=>{w.features.at(-1).p[0]=[80,12]}
  ]){
    const args=sample()
    damage(...args)
    assert.throws(()=>openDistrict(...args))
  }
})
test('a district without streets supports exploration and never invents a route',()=>{
  const [w,g]=sample()
  w.features=w.features.slice(-1)
  const client=openDistrict(w,{...g,turns:null,edges:[],nodes:[]})
  assert.equal(client.route([1,10],[15,21]),null)
  assert.equal(client.at([1,10],.5).id,'park')
})
test('the district client has no generator, library or network dependencies',()=>{
  const source=readFileSync(new URL('../src/district.js',import.meta.url),'utf8')
  assert.doesNotMatch(source,/\bimport\b|require\(|fetch\(|new World\(/)
})

test('the travelling map carries only the route request and escapes arbitrary district data', async()=>{
  const {districtViewer}=await import('../tools/district-viewer.mjs')
  const [world,streets]=sample()
  world.features[0].tags.name='</script><img onerror="$&">'
  const journey={start:[3,6],end:[23,6],metres:9999,p:[[0,0],[1,1]],ways:['do-not-copy']}
  const result=districtViewer([{name:'01-town',world,streets,journey}])
  assert.doesNotMatch(result,/<img onerror|do-not-copy|<script[^>]+src=|import\s.+from\s/)
  const [stored]=JSON.parse(result.match(/id="districts" type="application\/json">(.+?)<\/script>/s)[1])
  assert.deepEqual(stored,{name:'01-town',world,streets,journey:{start:[3,6],end:[23,6]}})
  const trip=openDistrict(stored.world,stored.streets).route(stored.journey.start,stored.journey.end)
  assert.equal(trip.metres,20)
  assert.throws(()=>districtViewer([]))
  const entry={world,streets,name:'01-town'}
  assert.throws(()=>districtViewer([entry,entry]))
  assert.throws(()=>districtViewer([{...entry,journey:{start:[-100,2],end:[3,6]}}]))
  assert.throws(()=>districtViewer([{...entry,streets:{...streets,seed:'different'}}]))
})

test('the trip clock follows the driving cost of each road and its partial connections', async()=>{
  const {tripFrame}=await import('../tools/district-map.mjs')
  const [w,g]=sample()
  g.edges[1].seconds*=2
  const trip=openDistrict(w,g).route([8,6],[24,6])
  assert.equal(trip.seconds,11)
  assert.deepEqual(tripFrame(trip,-1).p,[8,6])
  assert.deepEqual(tripFrame(trip,4).p,[16,6])
  assert.deepEqual(tripFrame(trip,6).p,[19,6])
  assert.equal(tripFrame(trip,6).metres,11)
  assert.equal(tripFrame(trip,6).way,'east')
  assert.deepEqual(tripFrame(trip,100).p,[24,6])
  const zero=openDistrict(w,g).route([8,6],[8,6])
  assert.deepEqual(tripFrame(zero,1).p,[8,6])
})
