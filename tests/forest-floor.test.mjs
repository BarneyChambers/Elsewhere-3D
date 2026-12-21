import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {forestFloor} from '../src/forest-floor.js'
import {centerBox,dist2,gridHash,line,polygon,rect} from '../src/geo.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {Land} from '../src/tiles.js'

const origin=[0,0]
function plot(fs=[]){
  return {fs,box:centerBox(origin,64),base:new Batch(),near:new Batch(),h:()=>20,
    shadows:[],stations:[],junctions:[],solids:[],doors:[],containers:[],
    loot(id,p,y,kind,name){this.containers.push({id,p,y,kind,name})}}
}
const gap=(x,z,seed=84)=>({p:[x,z],x,z,h:gridHash(seed,x,z)})
const windfalls=s=>s.containers.filter(f=>f.id.startsWith('windfall/'))

test('fallen timber and rock groups stay out of paths, banks, doorways and parcel edges',()=>{
  const d=plot([
    line('path',[[-56,-32],[56,-32]],{highway:'path',width:2}),
    polygon('water',rect([-16,0],[1,0],9,9),{natural:'water'}),
    polygon('shed',rect([14,0],[1,0],8,8),{building:'shed'}),
    line('rail',[[-60,43],[60,43]],{railway:'rail'})
  ])
  d.solids.push({a:[30,-2],b:[30,3],r:.1})
  d.doors.push({p:[-40,0]})
  d.containers.push({id:'fruit',p:[-29,16]})
  const sites=[[-40,-29.4],[-10,0],[9,0],[12,40],[-37,0],[31.5,0],[-28,18],[63,0]]
  forestFloor(d,sites.map(([x,z])=>gap(x,z)))
  assert.equal(d.base.n+d.near.n,0)
  assert.equal(d.shadows.length,0)
  d.h=([x])=>20+x*.4
  forestFloor(d,[gap(0,14)])
  assert.equal(d.shadows.length,0)
  d.h=([x])=>20+x*.06
  forestFloor(d,[gap(0,14)])
  assert.equal(d.shadows.length,1)
  assert.equal(d.solids.length,1)
})

test('the open ground budget favours gaps and respects seed and detail limits',()=>{
  function populate(seed,reverse=false){
    const d=plot(),sites=[]
    for(let x=-60;x<=60;x+=4)for(let z=-60;z<=60;z+=4)sites.push(gap(x,z,seed))
    // Regular cover on one side leaves a large open glade on the other.
    d.shadows=sites.filter(g=>g.x<0).map(g=>[g.p,1,1,0])
    const start=d.shadows.length
    forestFloor(d,reverse?sites.reverse():sites)
    const added=d.shadows.slice(start)
    assert.equal(added.length,32)
    assert.ok(added.every(([p])=>p[0]>=0))
    for(let i=0;i<added.length;i++)for(let j=0;j<i;j++)assert.ok(dist2(added[i][0],added[j][0])>=100)
    assert.ok(windfalls(d).length<=2)
    assert.equal(d.solids.length,0)
    assert.ok(d.base.n+d.near.n<=10500)
    for(const m of [d.base,d.near]){
      const {data,indices}=m.bake()
      assert.ok(data.every(Number.isFinite))
      assert.ok(indices.every(i=>i<data.length/STRIDE))
    }
    return {added,loot:d.containers}
  }
  assert.deepEqual(populate(14),populate(14,true))
  assert.notDeepEqual(populate(14),populate(456))
})

test('a Halcyon windfall survives coarse loading, the near replay and a separate sector visit',()=>{
  const land=new Land(new World('Halcyon')),i=-45313,j=-9220
  const d=land.generate(i,j,0,'explore')
  const loot=windfalls(d)
  assert.ok(loot.length>0&&loot.length<=2)
  for(const {p,kind} of loot){
    assert.equal(kind,'woodland')
    assert.ok(d.solids.every(s=>dist2(s.a,p)>1.85**2))
  }
  const east=land.generate(i+1,j,0,'explore')
  const ids=[...loot,...windfalls(east)].map(c=>c.id)
  assert.equal(ids.length,new Set(ids).size)
  const coarse=land.generate(i,j,0,'explore','coarse')
  assert.deepEqual(coarse.detailLayout,[d.near.data.length/STRIDE,d.near.indices.length])
  assert.deepEqual(coarse.base,d.base)
  assert.deepEqual(coarse.containers,d.containers)
  const restored=new Land(new World('Halcyon')).generate(i,j,0,'explore','near')
  assert.deepEqual(restored,d.near)
})
