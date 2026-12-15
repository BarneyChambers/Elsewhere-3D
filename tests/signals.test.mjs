import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {signalPlan} from '../src/signals.js'
import {T,STRIDE} from '../src/mesh.js'
import {centerBox,line,point,segDist2,street,width,tileAt,normal,dot,sub,dist2} from '../src/geo.js'

function outsideRoads(p,features){
  for(const f of features){
    if(f.kind!=='line'||!street(f.tags)||f.tags.tunnel)continue
    for(let i=1;i<f.p.length;i++){
      assert(segDist2(p,f.p[i-1],f.p[i])>=(width(f.tags)/2+.55)**2,f.id+' at '+p)
    }
  }
}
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
