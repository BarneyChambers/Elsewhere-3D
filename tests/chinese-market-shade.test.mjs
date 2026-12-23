import assert from 'node:assert/strict'
import test from 'node:test'
import {furnishCourts} from '../src/market.js'
import {marketStyle} from '../src/market-style.js'
import {basis,dir,dot,normal} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'

const id='p1/7/13/lot/use/square',u=dir(.882),v=normal(u),q=basis([0,0],u)
const nodes=[{type:'pergola',p:q(0,0),u,id:id+'/pergola/1'}]
for(let i=1;i<=5;i++)nodes.push({type:'cafe',p:q(i*8,0),u,id:id+'/cafe/'+i})
function fixture(code='zh',Mesh=Batch){
  return {seed:29,world:{s:29,terrainAt:()=>({biome:'grass',temperature:.44,moisture:.57}),languageAt:()=>({code})},
    fs:[],courts:[{id,p:[0,0],theme:1,nodes}],base:new Mesh(),near:new Mesh(),owns:()=>true,
    h:p=>15+.055*dot(p,u)-.139*dot(p,v),fixtures:[],shadows:[],solids:[],fittings:[],benches:[],stock:[],
    solid(...args){this.solids.push(args)},obstacle(...args){this.fittings.push(args)},
    prop(...args){this.benches.push(args)},loot(...args){this.stock.push(args)}}
}

test('market shade keeps service, every post and all playable seats in their original positions',()=>{
  const local=fixture(),other=fixture('ja'),replay=fixture('zh',BatchLayout)
  for(const tile of [local,other,replay])furnishCourts(tile)
  for(const key of ['fixtures','stock','shadows','solids','fittings','benches'])assert.deepEqual(local[key],other[key])
  assert.equal(local.benches.length,2)
  assert.ok(local.fixtures.length>=17)
  assert.ok(local.stock.length)
  for(const name of ['base','near']){
    assert.equal(local[name].n,replay[name].n)
    assert.equal(local[name].indices.length,replay[name].indices.length)
  }
})

function vertices(tile,visit){
  for(const name of ['base','near']){
    const {data,indices}=tile[name].bake()
    assert.ok(data.every(Number.isFinite))
    assert.ok(indices.every(i=>i<tile[name].n))
    for(let i=0;i<data.length;i+=STRIDE){
      const p=[data[i],data[i+2]],y=data[i+1]
      visit(Math.hypot(...p),y-15,y-tile.h(p),data[i+8])
    }
  }
}
test('sloping walks pass under each trellis, gallery or louvred arcade within its reserved footprint',()=>{
  const peaks=new Set()
  for(const [chinese,skin] of [['lane',T.leaf],['wharf',T.greyTile],['avenue',T.enamel]]){
    const tile=fixture(),style=marketStyle({lang:'zh',chinese},false,1)
    style.pergola(tile,[0,0],u,15)
    let top=0
    const skins=new Set()
    vertices(tile,(r,y,clearance,t)=>{
      assert.ok(clearance>2.04&&r<3.45&&y<4.12)
      top=Math.max(top,y)
      skins.add(t)
    })
    assert.ok(skins.has(skin))
    peaks.add(Math.round(top*10))
  }
  assert.equal(peaks.size,3)
})
test('the tea service fits between the mast and the cups, and hems clear uphill chairs',()=>{
  for(const chinese of ['lane','wharf','avenue']){
    const tile=fixture(),style=marketStyle({lang:'zh',chinese},false,0)
    style.parasol(tile,[0,0],u,15,0xa55a48,id+'/table')
    const skins=new Set()
    vertices(tile,(r,y,clearance,t)=>{
      if(y<1.22)assert.ok(r>.096&&r<.589&&y>=.899)
      else assert.ok(r<2.32&&clearance>2.025&&y<3.52)
      skins.add(t)
    })
    assert.ok(skins.has(T.porcelain))
    assert.ok(skins.has(chinese==='avenue'?T.screen:T.brass))
  }
})
