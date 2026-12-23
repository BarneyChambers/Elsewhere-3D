import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {dir,dist} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {skyline} from '../src/roofline.js'
import {worksPlan,worksRoof} from '../src/roof-works.js'
import {Land} from '../src/tiles.js'
import {assertNearReplay} from './mesh-replay.mjs'

const locations=[
  ['Halcyon',-3770,-93495,'hillside',[
    'p0/-9/-224/b1cffuw7~bbbbaba/lot2-0',
    'p0/-9/-224/b1cffuw7~bbbbaba/lot2-2'
  ]],
  ['Salt-1XQQGTC',159405,-63701,'coastal',[
    'p0/382/-153/b1ci8pub~bbbbbaaab/lot5-1'
  ]]
]

test('the jacket, storage cylinder and screen house stay in the original water reservation',()=>{
  const p=[-482159.614,5728573.75],forms=new Set()
  for(const [,,,district,ids] of locations)for(const id of ids)for(const radius of [4.26,5.68,8.2]){
    const u=dir(radius*1.763)
    const plan=(address,kind='apartments')=>worksPlan({id,tags:{
      building:kind,'building:levels':'5','elsewhere:district':address
    }},p,u,radius)
    const tag='ar/'+district+'/walkup',utility=plan(tag),standard=plan('ar/depot/works')
    assert.equal(utility.type,'tank')
    assert.deepEqual(utility,{...standard,arabian:district})
    assert.deepEqual(standard,plan('ar/'+district+'/merchant'))
    assert.deepEqual(plan(tag,'industrial'),plan('ar/depot/works','industrial'))
    const draw=M=>{
      const tile={base:new M(p),near:new M(p)}
      worksRoof(tile,utility,0)
      return tile
    }
    const tile=draw(Batch),repeat=draw(BatchLayout)
    let top=0
    for(const part of ['base','near']){
      const {data,indices}=tile[part].bake()
      assert.equal(tile[part].n,repeat[part].n)
      assert.equal(indices.length,repeat[part].indices.length)
      assert(data.every(Number.isFinite)&&indices.every(i=>i>=0&&i<tile[part].n))
      for(let k=0;k<data.length;k+=STRIDE){
        assert(Math.hypot(data[k],data[k+2])<=1.2*utility.r)
        assert(data[k+1]>=0&&data[k+8]!==T.tube)
        top=Math.max(top,data[k+1])
      }
    }
    const points=[],indices=[],{data}=tile.base.bake()
    skyline({utility},0,p,(...v)=>points.push(v)-1,indices)
    assert(indices.every(i=>i>=0&&i<points.length)&&points.length<=72)
    assert.equal(Math.max(...points.map(v=>v[1])),utility.apex)
    assert(Math.abs(top-utility.apex)<.0001)
    for(const [x,y,z] of points){
      let found=false
      for(let k=0;k<data.length;k+=STRIDE){
        if(Math.abs(x-data[k])+Math.abs(y-data[k+1])+Math.abs(z-data[k+2])<.001){found=true;break}
      }
      assert(found,id+' displaced cistern corner '+[x,y,z])
    }
    forms.add(points.length)
  }
  assert.equal(forms.size,3)
})

for(const [seed,i,j,district,ids] of locations)test(district+' apartment taps still serve the same homes',()=>{
  const land=new Land(new World(seed,{cacheScale:.064})),b=land.generate(i,j,0,'explore')
  for(const id of ids){
    const room=b.rooms.find(r=>r.id===id),tap=b.fixtures.find(f=>f.id===id+'/utility')
    assert.equal(room.service.type,'water')
    assert.equal(tap.site,id)
    assert.equal(tap.type,'water')
    assert(dist(room.service.p,tap.p)<.001)
  }
  assertNearReplay(land,i,j,b.near)
})
