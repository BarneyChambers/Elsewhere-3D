import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {signalPlan} from '../src/signals.js'
import {T,STRIDE} from '../src/mesh.js'
import {add,centerBox,line,point,segDist2,street,width,tileAt,normal,dot,sub,dist2} from '../src/geo.js'

function outsideRoads(p,features){
  for(const f of features){
    if(f.kind!=='line'||!street(f.tags)||f.tags.tunnel)continue
    for(let i=1;i<f.p.length;i++){
      assert(segDist2(p,f.p[i-1],f.p[i])>=(width(f.tags)/2+.55)**2,f.id+' at '+p)
    }
  }
}
test('a signal post shifts along its approach to retain the pavement to station link',()=>{
  const node=point('junction',[0,0],{highway:'traffic_signals'})
  const fs=[node,line('west',[[-36,0],[36,0]],{highway:'primary'}),
    line('south',[[0,-36],[0,36]],{highway:'primary'})]
  const before=signalPlan(node,fs),first=before[0],p=first.p
  const away=normal(first.u)
  const walk=line('approach',[add(p,away,4),add(p,away,2)],{highway:'footway'},{roadAnchor:add(p,away,-4)})
  const after=signalPlan(node,[...fs,walk])
  assert.equal(after.length,before.length)
  assert.ok(after.some(post=>post.group===first.group&&dist2(post.p,p)>1))
  for(const post of after)
    assert.ok(segDist2(post.p,walk.p.at(-1),walk.roadAnchor)>=(width(walk.tags)/2+.56)**2)
})

test('signal posts clear every lane, face inbound traffic and agree across tile edges in Briar',()=>{
  const w=new World('Briar-AFCQWT'),land=new Land(w)
  const fs=w.query(centerBox([11945503.376,6504345.685],220),19)
  const junctions=fs.filter(f=>f.tags.highway==='traffic_signals')
  assert.equal(junctions.length,4)
  const expected=junctions.flatMap(f=>signalPlan(f,fs))
  assert.equal(expected.length,17)
  const tiles=new Set(expected.map(a=>tileAt(a.p)))
  assert.equal(tiles.size,3)
  const actual=[]
  for(const key of tiles){
    const d=land.generate(...key.split(':').map(Number),0)
    for(const post of d.solids.filter(s=>s.lamp?.signal)){
      assert.equal(tileAt(post.a),key)
      assert.deepEqual(post.a,post.b)
      const item=expected.find(a=>a.id===post.lamp.signal&&dist2(a.p,post.a)<.01)
      assert(item)
      actual.push(item)
      outsideRoads(post.a,fs)
      const node=junctions.find(n=>n.id===item.id)
      assert(dot(normal(post.lamp.u),sub(node.p[0],post.a))>3)
      const {base,n}=post.lamp,discs=new Set()
      for(let i=base;i<base+n;i++){
        const k=i*STRIDE
        if(d.base.data[k+8]===T.signal)discs.add(d.base.data[k+9])
      }
      assert.deepEqual([...discs],[0,1,2].map(i=>item.timing+(i<<16)))
    }
  }
  assert.equal(new Set(actual).size,expected.length)
  assert.equal(actual.length,expected.length)
})
test('split and one-way approaches, invisible tunnels and blocked kerbs',()=>{
  const node=point('junction',[0,0],{highway:'traffic_signals'})
  const road=(id,a,b,extra)=>line(id,[a,b],{highway:'primary',...extra})
  const fs=[node,road('west',[-38,0],[0,0]),road('east',[0,0],[44,0]),
    road('second',[-17,0],[44,0]),road('cross',[-10,-27],[10,27],{oneway:'yes'}),
    road('tunnel',[13,-29],[-13,29],{tunnel:'yes'})]
  const result=signalPlan(node,fs)
  assert.equal(result.length,3)
  assert.deepEqual(result,signalPlan(node,[...fs].reverse()))
  assert.equal(new Set(result.map(a=>a.group)).size,2)
  for(const post of result)outsideRoads(post.p,fs)
  assert.deepEqual(signalPlan(node,[node]),[])
  const blocked=[...fs,road('obstacle',[-40,0],[40,0],{width:60})]
  assert.equal(signalPlan(node,blocked).length,0)
})

test('staggered Avenida del Olmo has one controller and a physical post per approach',()=>{
  const w=new World('Survey-6e0e91da'),at=[10614697,1228601]
  const fs=w.query(centerBox(at,105),19)
  const nodes=fs.filter(f=>f.tags.highway==='traffic_signals'&&dist2(f.p[0],at)<100)
  assert.equal(nodes.length,1)
  const [node]=nodes,posts=signalPlan(node,fs)
  assert.equal(posts.length,4)
  assert.equal(new Set(posts.map(p=>p.timing)).size,2)
  const land=new Land(w),seen=new Set()
  for(const key of new Set(posts.map(p=>tileAt(p.p)))){
    const tile=land.generate(...key.split(':').map(Number),0)
    for(const item of tile.solids.filter(o=>o.lamp?.signal===node.id)){
      outsideRoads(item.a,fs)
      const post=posts.find(p=>dist2(p.p,item.a)<.01)
      assert(post)
      seen.add(post)
    }
  }
  assert.equal(seen.size,4)
})

test('3D road tiles use the repaired bridge, walking link and bus platform from the atlas',()=>{
  for(const [seed,at,check] of [
    ['Survey-5ced7794',[0,0],fs=>assert.equal(fs.filter(f=>f.tags.bridge&&['花园大街','中峰南路'].includes(f.tags.name)).length,1)],
    ['Survey-13f01103',[-19912622,8886531],fs=>assert(fs.some(f=>f.tags.name==='红湖路'&&f.tags.highway==='footway'))],
    ['Survey-c2bc4733',[615750,7015453],fs=>assert(!fs.some(f=>f.id==='stop/615750098,7015453346'))],
    ['Audit-85e371d7',[-14168,323966],fs=>{
      assert(fs.some(f=>f.tags.bridge&&f.tags.name==='улица Леснское'))
      assert(!fs.some(f=>f.tags.bridge&&f.tags.name==='улица Озеровский'))
    }]
  ]){
    const w=new World(seed),land=new Land(w),key=tileAt(at)
    const d=land.generate(...key.split(':').map(Number),0)
    check(d.features)
  }
})

test('bank streets meet the crossing on dry playable ground',()=>{
  for(const [seed,id,at] of [
    ['Halcyon','bay/ward/c9/s',[-183348,302048]],
    ['Survey-297319e3','p0/0/0/ward/3d~bbb/s',[789,1040]],
    ['Survey-e49fe6ab','bay/ward/51~bbab/s',[-59279,279752]]
  ]){
    const w=new World(seed),land=new Land(w),space=new Space()
    const d=land.generate(...tileAt(at).split(':').map(Number),0)
    space.add(d)
    const approach=d.features.find(f=>f.id===id)
    assert(approach&&!approach.tags.bridge,id)
    const tip=[approach.p[0],approach.p.at(-1)].find(p=>dist2(p,at)<1)
    assert(tip,id)
    const atlas=w.query(centerBox(tip,80),18)
    const landing=atlas.find(f=>f.source&&street(f.tags)&&!f.tags.bridge&&
      f.p.some((q,i)=>i&&segDist2(tip,f.p[i-1],q)<.001))
    const deck=atlas.find(f=>f.source===landing?.source&&f.tags.bridge&&street(f.tags))
    assert(landing&&deck,id)
    assert(d.features.some(f=>f.id===landing.id&&!f.tags.bridge),id)
    assert(d.features.some(f=>f.id===deck.id&&f.tags.bridge),id)
    assert(space.road(tip)?.d<.01,id)
    assert(Number.isFinite(space.ground(tip)),id)
    assert.equal(space.water(tip),false,id)
  }
})
