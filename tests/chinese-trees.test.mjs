import assert from 'node:assert/strict'
import test from 'node:test'
import {canopy} from '../src/aerial.js'
import {plantedTree,trainedBoughs} from '../src/chinese-trees.js'
import {tree} from '../src/flora.js'
import {centerBox,hash,noise,polygon,rect,scale} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'

const warm={biome:'savanna',temperature:.68,moisture:.29}
function nursery(seed,lang,env,Mesh=Batch){
  const plot=polygon('p0/1/1/use',rect([0,0],[1,0],64,64),{leisure:'park'})
  return {seed,env,district:{lang,family:'lantern'},fs:[plot],blocks:[],box:centerBox([0,0],64),origin:[0,0],
    base:new Mesh(),near:new Mesh(),h:()=>9,shadows:[],solids:[],containers:[],
    solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})},
    loot(...v){this.containers.push(v)}}
}

test('planted crowns fall with the original trunk and preserve forage, clearance and mesh replay',()=>{
  let changed=0,food=0
  for(const env of [{biome:'grass',temperature:.41,moisture:.51},{biome:'taiga',temperature:.2,moisture:.4},warm]){
    for(let i=0;i<15;i++){
      const local=nursery(192+i,'zh',env),other=nursery(192+i,'ja',env),layout=nursery(192+i,'zh',env,BatchLayout)
      const p=[-10+i*.74,2.68]
      for(const tile of [local,other,layout])assert.ok(tree(tile,p,'town/planting/'+i,9.42))
      const {tree:range,...solid}=local.solids[0],{tree:source,...original}=other.solids[0]
      assert.deepEqual(solid,original)
      assert.deepEqual([range.h,range.lx,range.lz],[source.h,source.lx,source.lz])
      assert.deepEqual(local.shadows,other.shadows)
      assert.deepEqual(local.containers,other.containers)
      assert.deepEqual(local.solids,layout.solids)
      assert.equal(range.base+range.n,local.base.n)
      assert.equal(range.near+range.m,local.near.n-12) // Three ground sprays stay rooted.
      for(const key of ['base','near']){
        assert.equal(local[key].n,layout[key].n)
        assert.equal(local[key].indices.length,layout[key].indices.length)
      }
      if(range.n>source.n)changed++
      food+=local.containers.length
    }
  }
  assert.ok(changed>25&&food>5)
})

test('the upper fork carries all warm-climate branches and the sprays stay inside the building setback',()=>{
  const kinds=new Set()
  for(const mode of ['broad','pine','umbrella'])for(let seed=192;seed<218;seed++){
    const tile=nursery(seed,'zh',warm)
    const plan=plantedTree(tile,[-10+(seed-192)*.74,2.68],mode,true)
    kinds.add(plan.kind)
    const h=8.6,gap=1.67+(seed%5)*1.18
    const trunk=t=>{
      if(mode==='umbrella')assert.ok(t<=.43)
      return [.156*gap*t*t,t*h,0]
    }
    trainedBoughs(tile,plan,mode,trunk,h,h*.021,gap)
    for(const batch of [tile.base,tile.near]){
      const {data}=batch.bake()
      assert.ok(data.length&&data.every(Number.isFinite))
      for(let k=0;k<data.length;k+=STRIDE){
        assert.ok(Math.hypot(data[k],data[k+2])<gap)
        if(data[k+8]===T.leaf)assert.ok(data[k+1]>=4.4&&data[k+1]<=h*1.06)
      }
    }
  }
  assert.deepEqual([...kinds].sort(),['camphor','ginkgo','pine','willow'])
})

test('aerial and street trees use the same planted colour and keep the mapped size and fade',()=>{
  const p=[8,3],seed=352
  const mapped={kind:'point',id:'p0/1/1/tree/3',box:centerBox(p,0),p:[p],tags:{natural:'tree',height:'9'}}
  const tile=nursery(seed,'zh',warm)
  tile.fs.push(mapped,polygon('p0/1/1/b',rect([-29,9],[1,0],14,18),{building:'house'}))
  const sample=code=>{
    const w={s:seed,terrainAt:()=>warm,languageAt:()=>({code})}
    return canopy({w},tile.fs,[0,0],64).find(([q])=>q===p)
  }
  const plan=plantedTree(tile,p,'umbrella'),source=sample('ja')
  const shade=.81+((hash(mapped.id,seed)>>>8)%29)*.01+.21*noise(seed+5240,p[0]/73,p[1]/85)
  assert.equal(plan.kind,'camphor')
  assert.equal(source[2],6)
  assert.deepEqual(sample('zh'),[p,9,0,scale(plan.colour,shade),source[4]])
  assert.equal(plantedTree(tile,[39,33],'pine'),undefined)
  for(const mode of ['bare','date','palm','cypress'])assert.equal(plantedTree(tile,p,mode),undefined)
})
