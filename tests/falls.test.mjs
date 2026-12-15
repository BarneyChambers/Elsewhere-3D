import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land,mapRecords} from '../src/tiles.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {basis,sub,unit,tile,tileAt} from '../src/geo.js'
import {waterfall} from '../src/falls.js'

const world=new World('Halcyon')
const falls=world.waterfallDestinations().map(d=>d.feature)

function vertices(sectors,band,material){
  const result=[]
  for(const sector of sectors){
    const [x,z]=sector.origin,d=sector[band].data
    for(let k=0;k<d.length;k+=STRIDE){
      if(d[k+8]!==material)continue
      const row=[d[k]+x,d[k+1],d[k+2]+z,d[k+6],d[k+7]]
      assert.ok(row.every(Number.isFinite))
      result.push(row)
    }
  }
  return result
}

test('all six sheets meet both edges of every surveyed step and feed a rippled basin',()=>{
  const land=new Land(world)
  assert.deepEqual(falls.map(f=>f.fall.type).sort(),['cascade','curtain','drop','horsetail','plunge','tiered'])
  for(const f of falls){
    const {lip,foot,pool,steps,tail}=f.fall,q=basis(lip,unit(sub(foot,lip)))
    const cells=new Map()
    for(const p of [lip,foot,pool]){
      if(!cells.has(tileAt(p)))cells.set(tileAt(p),land.generate(...p.map(tile),0))
    }
    const sectors=[...cells.values()]
    const face=vertices(sectors,'base',T.fall)
    for(const [s,y,w] of steps)for(const side of [-.5,.5]){
      const [x,z]=q(s,side*w)
      assert.ok(face.some(([a,b,c])=>Math.hypot(a-x,c-z)<.002&&Math.abs(b-y)<.08),f.fall.type)
    }
    assert.ok(vertices(sectors,'glass',T.foam).length)
    const spray=vertices(sectors,'near',T.spray)
    assert.ok(spray.length&&spray.every(v=>v[4]>0))
    const poolMesh=vertices(sectors,'base',T.basin)
    assert.ok(poolMesh.some(v=>Math.abs(v[1]-tail-.027)<.001))
    assert.ok(poolMesh.every(v=>Math.abs(v[1]-tail)<.08))
    const records=cells.get(tileAt(foot)).features
    assert.deepEqual(records.find(g=>g.id===f.id).fall,f.fall)
    assert.equal(records.find(g=>g.id===f.id+'/pool').level,tail)
  }
})

test('a plunge spanning sectors emits every face, bank and plume once even without the lip',()=>{
  const f=falls.find(g=>g.fall.type==='plunge')
  const {lip,foot,tail}=f.fall
  assert.notEqual(tileAt(lip),tileAt(foot))
  function bake(owns){
    const base=new Batch(lip),near=new Batch(lip),glass=new Batch(lip)
    waterfall({base,near,glass,seed:world.s,h:()=>tail,owns},f)
    return {origin:lip,base:base.bake(),near:near.bake(),glass:glass.bake()}
  }
  const whole=bake(()=>true),left=bake(p=>tileAt(p)===tileAt(lip)),right=bake(p=>tileAt(p)!==tileAt(lip))
  assert.ok(vertices([left],'base',T.fall).length)
  assert.ok(vertices([right],'base',T.fall).length)
  for(const [band,material] of [['base',T.fall],['base',T.stone],['near',T.spray],['glass',T.foam]]){
    const rows=sectors=>vertices(sectors,band,material).map(row=>row.join(',')).sort()
    assert.deepEqual(rows([left,right]),rows([whole]))
  }
})

test('clipping a widening approach preserves a width at both cut ends and the original station',()=>{
  const stream={id:'brook',kind:'line',tags:{waterway:'stream',width:'2'},
    p:[[-10,0],[0,0],[10,0]],box:[-10,0,10,0],widths:[2,8,4],
    cataract:{steps:[[0,10,8],[10,0,4]]}}
  const [cut]=mapRecords([stream],[-1,2,1,5])
  assert.deepEqual(cut.p,[[-5,0],[0,0],[5,0]])
  assert.deepEqual(cut.widths,[5,8,6])
  assert.equal(cut.cataract,stream.cataract)
})
