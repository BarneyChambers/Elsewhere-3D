import assert from 'node:assert/strict'
import test from 'node:test'
import {furnishCourts} from '../src/market.js'
import {marketStyle,marketTitle} from '../src/market-style.js'
import {basis,dir,dot,normal} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'

const sellers=['grocery','bakery','florist','books','clothes','electronics','hardware','coffee']
const u=dir(.838),v=normal(u),q=basis([0,0],u),id='p1/3/5/lot/use/square'
const nodes=sellers.map((seller,i)=>({type:'stall',p:q(i*7.65,0),u,id:id+'/stall/'+i,seller,row:1,group:1}))

function fixture(code='zh',Mesh=Batch){
  const tile={seed:29,world:{s:29,terrainAt:()=>({biome:'grass',temperature:.4,moisture:.48}),languageAt:()=>({code})},
    fs:[],courts:[{id,p:[0,0],theme:1,nodes}],base:new Mesh(),near:new Mesh(),owns:()=>true,
    h:p=>15+.043*dot(u,p)-.125*dot(v,p),shadows:[],solids:[],fittings:[],labels:[],stock:[],
    solid(...args){this.solids.push(args)},obstacle(...args){this.fittings.push(args)},
    label(...args){this.labels.push(args)},loot(...args){this.stock.push(args)}}
  return tile
}
function inspect(tile,visit){
  for(const name of ['base','near']){
    const {data,indices}=tile[name].bake()
    assert.ok(data.every(Number.isFinite))
    assert.ok(indices.every(i=>i<tile[name].n))
    for(let i=0;i<data.length;i+=STRIDE){
      const p=[data[i],data[i+2]]
      visit(dot(u,p),dot(v,p),data[i+1],data[i+1]-tile.h(p),data[i+8])
    }
  }
}

test('Chinese stalls keep every merchant, product, counter, crate, support and customer approach',()=>{
  const local=fixture(),other=fixture('ja'),replay=fixture('zh',BatchLayout)
  for(const tile of [local,other,replay])furnishCourts(tile)
  for(const key of ['stock','shadows','fittings','solids'])assert.deepEqual(local[key],other[key])
  assert.equal(local.stock.length,sellers.length)
  assert.equal(local.labels.length,sellers.length)
  for(const [i,seller] of sellers.entries()){
    const [key,p,,,,,info]=local.stock[i]
    assert.equal(key,nodes[i].id)
    assert.deepEqual(p,basis(nodes[i].p,u)(0,-.986))
    assert.equal(info.place,seller)
    const [,,,,,text,,side,style]=local.labels[i]
    assert.equal(text,marketTitle('zh',seller,'unused'))
    assert.match(text,/^\p{Script=Han}{4}$/u)
    assert.equal(side,-1)
    assert.equal(style.local,undefined)
  }
  for(const name of ['base','near']){
    assert.equal(local[name].n,replay[name].n)
    assert.equal(local[name].indices.length,replay[name].indices.length)
  }
})

test('each roof and raised nameboard stays inside the stall and clears a sloping aisle',()=>{
  const heights=new Set()
  for(const chinese of ['lane','wharf','avenue']){
    const style=marketStyle({lang:'zh',chinese},false,2),node=nodes[0]
    for(const part of ['canopy','header']){
      const tile=fixture()
      style[part](tile,node,15,0x286754,part==='canopy'?4:'晨光果品')
      let top=0
      const skins=new Set()
      inspect(tile,(x,z,y,clearance,skin)=>{
        top=Math.max(top,y-15)
        assert.ok(Math.hypot(x,z)<3.1)
        assert.ok(clearance>(part==='header'||skin===T.cloth?2.02:1.94))
        skins.add(skin)
      })
      if(part==='canopy'){
        assert.ok(skins.has(chinese==='avenue'?T.frosted:T.greyTile))
        heights.add(Math.round(top*10))
      }
    }
    for(const seller of sellers){
      const tile=fixture()
      style.panel(tile,{...node,seller},15,0x286754)
      inspect(tile,(x,z,y)=>{
        assert.ok(Math.abs(x)<1.916&&z>=-1.438&&z<=-.54)
        assert.ok(y-15<1.43)
      })
    }
  }
  assert.equal(heights.size,3)
})

test('the second shop owns the lantern span and every shade hangs between the eaves',()=>{
  for(const chinese of ['lane','wharf','avenue']){
    const style=marketStyle({lang:'zh',chinese},false,0),tile=fixture()
    const draw=previous=>style.shade(tile,tile.courts[0],nodes[0],[],previous)
    draw(undefined)
    draw(nodes[3])
    assert.equal(tile.base.n+tile.near.n,0)
    draw(nodes[1])
    let glowing=0
    inspect(tile,(x,z,y,clearance,skin)=>{
      assert.ok(Math.abs(z)<.15&&clearance>2.44)
      if(skin!==T.light&&skin!==T.cloth)return
      assert.ok(x>2.46&&x<7.65-2.46&&clearance>2.73)
      if(skin===T.light)glowing++
    })
    assert.ok(glowing>0)
  }
})
