import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {dir,dist,tile} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {worksPlan,worksRoof} from '../src/roof-works.js'
import {skyline} from '../src/roofline.js'

const examples=[
  ['p0/27/194/b10p89mu~abbabaaa/lot0-4','gardens/point',7.26],
  ['p1/-861/-565/b1a0yhu1~babb/lot2-1','workUnits/walkup',6.31],
  ['p1/-861/-565/b1u3ljfj~aba/lot0-6','workUnits/walkup',4.353],
  ['p1/1126/1135/b17q6b2i~bbaba/lot3-0','lilong/walkup',5.127],
  ['p0/-114/-220/b1tql1xo~abbaba/lot1-0','gardens/point',8.19],
  ['p1/1648/-160/bbvizm8~bab/lot2-3','quay/walkup',6.83]
]
const p=[1446714.593,10336732.75]

test('Chinese pressure tanks and collectors keep the service height and the reserved roof footprint',()=>{
  const forms=new Set()
  for(const [i,[id,district,room]] of examples.entries()){
    const u=dir(i*1.373),plan=tag=>worksPlan({id,tags:{building:'apartments',
      'building:levels':'6','elsewhere:district':tag}},p,u,room)
    const utility=plan('zh/'+district),standard=plan('ru/estate/walkup')
    assert.equal(utility.type,'tank')
    assert.deepEqual(utility,{...standard,chinese:district.split('/')[0]})
    assert.deepEqual(standard,plan('zh/finance/office'))
    const draw=Mesh=>{
      const tile={base:new Mesh(p),near:new Mesh(p)}
      worksRoof(tile,utility,0)
      return tile
    }
    const local=draw(Batch),replay=draw(BatchLayout),skins=new Set()
    let top=0
    for(const key of ['base','near']){
      const {data,indices}=local[key].bake()
      assert.ok(data.every(Number.isFinite))
      assert.ok(indices.every(j=>j<local[key].n))
      assert.equal(local[key].n,replay[key].n)
      assert.equal(indices.length,replay[key].indices.length)
      for(let i=0;i<data.length;i+=STRIDE){
        assert.ok(Math.hypot(data[i],data[i+2])<=utility.r*1.2)
        top=Math.max(top,data[i+1])
        skins.add(data[i+8])
      }
    }
    assert.ok(skins.has(T.wallTile)&&skins.has(T.enamel))
    const distant=[],indices=[]
    skyline({utility},0,p,(...args)=>distant.push(args)-1,indices)
    assert.ok(indices.every(j=>j>=0&&j<distant.length))
    assert.ok(distant.every(([x,,z])=>Math.hypot(x,z)<=utility.r*1.2))
    assert.equal(Math.max(...distant.map(row=>row[1])),utility.apex)
    assert.ok(Math.abs(top-utility.apex)<1e-5)
    forms.add(distant.length)
  }
  assert.equal(forms.size,3)
})

test('the water tap on the 白台 apartment wall retains its saved fixture and room address',()=>{
  const land=new Land(new World('Elsewhere',{cacheScale:.12}))
  const data=land.generate(...p.map(tile),0,'explore')
  const id=examples[0][0],home=data.rooms.find(r=>r.id===id)
  const tap=data.fixtures.find(f=>f.id===id+'/utility')
  assert.equal(home.service.type,'water')
  assert.equal(tap.site,id)
  assert.equal(tap.type,'water')
  assert.ok(dist(home.service.p,tap.p)<.001)
})
