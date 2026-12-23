import assert from 'node:assert/strict'
import test from 'node:test'
import {furnishCourts} from '../src/market.js'
import {marketStyle} from '../src/market-style.js'
import {dot,normal} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'

const p=[0,0],u=[.6,.8],v=normal(u),districts=['avenue','lane','wharf']
function plaza(Mesh=Batch){
  return {seed:3145,h:()=>21,fs:[],owns:()=>true,fixtures:[],lights:[],shadows:[],solids:[],labels:[],
    base:new Mesh(),near:new Mesh(),solid(...args){this.solids.push(args)},label(...args){this.labels.push(args)}}
}

function sample(kind,code,art=false){
  const id='p1/2/3/site/square',tile=plaza()
  tile.world={s:tile.seed,terrainAt:()=>({biome:'grass',temperature:.42,moisture:.55}),languageAt:()=>({code})}
  tile.courts=[{id,p,theme:2,nodes:[{id:id+'/'+kind,type:kind,p,u}]}]
  if(art)tile.fs.push({kind:'area',p:[p],tags:{tourism:'artwork'}})
  furnishCourts(tile)
  return tile
}

test('Chinese markets retain every water tap, pool boundary, shaft, light and mapped artwork',()=>{
  for(const kind of ['clock','fountain']){
    const local=sample(kind,'zh'),other=sample(kind,'ja')
    for(const key of ['solids','fixtures','lights','shadows'])assert.deepEqual(local[key],other[key])
    assert.equal(local.fixtures.length,kind==='clock'?8:5)
    assert.ok(local.fixtures.every(f=>f.type==='water'))
    assert.notEqual(local.base.n,other.base.n)
  }
  assert.deepEqual(sample('fountain','zh',true).base.bake(),sample('fountain','ja',true).base.bake())
})

function draw(chinese,part){
  const tile=plaza(),layout=plaza(BatchLayout)
  const build=marketStyle({lang:'zh',chinese,name:'清陵'},false,1)[part](u)
  for(const sector of [tile,layout])build(sector,p,0,2.726)
  assert.deepEqual(tile.labels,layout.labels)
  for(const part of ['base','near']){
    assert.equal(tile[part].n,layout[part].n)
    assert.equal(tile[part].indices.length,layout[part].indices.length)
  }
  return tile
}
function inspect(tile,visit){
  for(const key of ['base','near']){
    const {data,indices}=tile[key].bake()
    assert.ok(data.every(Number.isFinite)&&indices.every(i=>i<tile[key].n))
    for(let i=0;i<data.length;i+=STRIDE){
      const p=[data[i],data[i+2]]
      visit(dot(u,p),dot(v,p),data[i+1],data[i+8],[data[i+6],data[i+7]])
    }
  }
}

test('three clock profiles leave all four live dials clear and the jets outside the plinth',()=>{
  const spans=new Set()
  for(const chinese of districts){
    const tile=draw(chinese,'clock'),faces=[]
    assert.equal(tile.labels.length,4)
    assert.ok(tile.labels.every(l=>l[5]===(chinese==='avenue'?'清陵市场':'清陵市集')&&l[8].vertical))
    let radius=0
    inspect(tile,(x,z,h,skin,uv)=>{
      const r=Math.hypot(x,z)
      if(h<=.63)assert.ok(r<1.78)
      if(skin===T.fret)assert.ok(uv[1]>=0&&uv[1]<=1)
      if(skin===T.clock)faces.push(uv)
      else if(h>6.33&&h<8.61&&Math.min(Math.abs(x),Math.abs(z))<1.133){
        assert.ok(Math.max(Math.abs(x),Math.abs(z))<1.574)
      }
      assert.ok(h<13.87&&r<3.55)
      radius=Math.max(radius,r)
    })
    assert.equal(faces.length,16)
    for(let i=0;i<16;i+=4)assert.deepEqual(faces.slice(i,i+4),[[0,0],[1,0],[1,1],[0,1]])
    spans.add(Math.round(10*radius))
  }
  assert.equal(spans.size,3)
})

test('the bronze lotus fits the fountain core and all five streams land inside the rim',()=>{
  for(const chinese of districts){
    const tile=draw(chinese,'basin'),jets=new Set()
    inspect(tile,(x,z,h,skin)=>{
      const radius=Math.hypot(x,z)
      assert.ok(h+.493<2.22)
      if(skin===T.pool){
        assert.ok(radius<2.726-.41)
        if(radius>1.7)jets.add(Math.round(Math.atan2(z,x)*5/(2*Math.PI)))
      }else assert.ok(radius<2.726*.48)
    })
    assert.equal(jets.size,5)
  }
})
