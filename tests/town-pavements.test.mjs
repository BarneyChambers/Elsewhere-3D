import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {add,basis,bounds,centerBox,dist,dist2,dot,lerp,normal,sub,unit,width} from '../src/geo.js'
import {Batch} from '../src/mesh.js'
import {streetFeatures} from '../src/street-lots.js'
import {gravelStrips,roadEdge} from '../src/road-edge.js'
import {roadContact} from '../src/road-grip.js'
import {mapRecords} from '../src/tiles.js'
import {planJunctions} from '../src/junctions.js'
import {kerbs} from '../src/roadside.js'

const world=new World('Salt-1XQQGTC',{cacheScale:.1})
const p=[3968133.599783628,-1348323.6388635729]
const id='p0/74/-25/budbxa7~baabbb/s'
const street=fs=>fs.find(f=>f.id===id)

test('a shopping street keeps its pavement when only one end is in view',()=>{
  const box=centerBox(p,210),source=world.query(box,19)
  const original=street(source),snapshot=structuredClone(original)
  const fs=streetFeatures(world,box,19,source),f=street(fs)
  const before=roadEdge(original),after=roadEdge(f)
  assert.equal(f.tags.name,'Советская улица')
  assert.equal(f.roadSurface,'concrete')
  assert.equal(width(f.tags),6.6)
  assert.equal(after.margin,2.075)
  assert.ok(after.walk&&!after.gravel)
  for(const key of ['setback','garden','planting','grounds'])assert.equal(after[key],before[key])
  assert.deepEqual(f.tags,original.tags)
  assert.deepEqual(f.p,original.p)
  assert.equal(before.gravel,true)
  const [a,b]=f.p
  for(const t of [.995,.5,.01])for(const z of [15,17,19]){
    const g=street(streetFeatures(world,centerBox(lerp(a,b,t),6),z))
    assert.equal(roadEdge(g),after)
  }
  assert.deepEqual(original,snapshot)
  assert.equal(street(world.query(box,19)).pavedVerge,undefined)
  const j=planJunctions(fs,centerBox(a,20)).find(j=>dist2(j.centre,a)<.01)
  assert.equal(j.arms.length,4)
  const u=unit(sub(b,a)),incoming=j.arms.findIndex(r=>dot(u,r.u)>.999)
  assert.ok(j.arms[incoming].walk)
  assert.equal(j.corners[incoming].walkA,true)
  assert.equal(j.corners.at(incoming-1).walkB,true)
  // The shared lane opposite the shops has no raised margin.
  assert.equal(j.arms[(incoming+2)%4].walk,false)
})

test('worker records carry the same pavement, tyre boundary and kerb through both sides of a seam',()=>{
  const f=street(streetFeatures(world,centerBox(p,25)))
  const [a,b]=f.p,mid=lerp(a,b,.5),u=unit(sub(b,a)),v=normal(u),len=dist(a,b),half=width(f.tags)/2
  const margin=roadEdge(f).margin
  for(const centre of [add(mid,[1,0],-64),add(mid,[1,0],64)]){
    const box=centerBox(centre,64),roads=mapRecords([f],box)
    assert.equal(roads.length,1)
    assert.equal(roadEdge(roads[0]),roadEdge(f))
    const sector={env:{biome:'grass'},roads,features:[]}
    const space={get:()=>sector}
    const tile={fs:[f],box,owns:()=>true,h:()=>0,near:new Batch(),seed:world.s}
    kerbs(tile,f,u,basis(a,u),len*.5-12,len*.5+12,len,1)
    assert.ok(tile.near.n>0)
    gravelStrips(f,box,()=>assert.fail('gravel leaked onto a city pavement'))
    for(const side of [-1,1]){
      const probe=(offset,snow=false,wet=false)=>roadContact(space,add(mid,v,(half+offset)*side),snow,wet)
      assert.equal(probe(-.01).label,'Concrete')
      assert.equal(probe(.01).name,'asphalt')
      assert.equal(probe(.01),probe(margin-.01,false,true))
      assert.equal(probe(margin-.01,true).name,'snow')
      assert.equal(probe(margin+.01).name,'grass')
      assert.equal(probe(margin+.01,false,true).name,'mud')
      assert.ok(probe(margin+.01,true).grip<probe(margin-.01,true).grip)
    }
  }
})

test('foot restrictions, mapped walks, grade changes and village roads take precedence',()=>{
  const f=street(world.query(centerBox(p,24),19))
  const finish=(props={},tags={})=>{
    const source={...f,...props,tags:{...f.tags,...tags}}
    return streetFeatures(world,centerBox(source.p[0],5),19,[source]).find(g=>g.id===source.id)
  }
  assert.ok(finish().pavedVerge)
  for(const tags of [{foot:'no'},{access:'private'},{access:'no'},{access:'customers'},{sidewalk:'no'},
    {sidewalk:'separate'},{sidewalk:'both'},{highway:'living_street'},{highway:'service'},
    {maxspeed:'60'},{bridge:'yes'},{tunnel:'yes'},{junction:'roundabout'},{layer:'1'}])
    assert.ok(!finish({},tags).pavedVerge,JSON.stringify(tags))
  assert.ok(roadEdge(finish({},{sidewalk:'both'})).walk)
  const far=f.p.map(q=>add(q,[1,0],3000))
  for(const props of [{id:'p2/74/-25/budbxa7~baabbb/s'},{id:'country/track'},{tier:2},
    {rotary:{kind:'arm'}},{p:far,box:bounds(far)},{roadSurface:'gravel'},{roadSurface:'dirt'}])
    assert.ok(!finish(props).pavedVerge,JSON.stringify(props))
})
