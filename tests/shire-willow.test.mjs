import test from 'node:test'
import assert from 'node:assert/strict'
import {canopy} from '../src/aerial.js'
import {add,centerBox,dir,dist,hash,noise,polygon,rect,scale} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {leaves,planting,shireTreeMode} from '../src/planting.js'
import {shireGarden} from '../src/shire-gardens.js'
import {pollardHead} from '../src/shire-willow.js'
import {gatheringFor} from '../src/stock/gathering.js'

const env={biome:'grass',temperature:.473,moisture:.517}
const origin=[-2679194.8,4706653.89]
function willow(p,h,water){
  return {kind:'point',id:'p2/-57/9/willow/64f',p:[p],box:centerBox(p,0),
    shire:{kind:'tree',toWater:water},
    tags:{natural:'tree',genus:'Salix',leaf_type:'broadleaved',height:String(h),'elsewhere:village':'english'}}
}
function bank(f,seed,Mesh=Batch){
  const [p]=f.p
  return {seed,env,origin:p,box:centerBox(p,64),fs:[f],blocks:[],district:{shire:true},
    h:q=>14-.053*(q[0]-p[0]),owns:()=>true,base:new Mesh(p),near:new Mesh(p),
    shadows:[],solids:[],solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})},
    finds:[],loot(id,p,y,kind,name,room,detail){this.finds.push({id,p,y,kind,name,room,...detail})}}
}

test('the surveyed willow uses one species, height and palette from the bank to the horizon',()=>{
  const p=[8,4],f=willow(p,9,[.8,.6]),seed=567
  const mode=shireTreeMode(f)
  assert.equal(mode,'shireWillow')
  assert.equal(shireTreeMode({...f,shire:undefined}),undefined)
  assert.equal(shireTreeMode({...f,tags:{genus:'Quercus'}}),'shireOak')
  assert.equal(shireTreeMode({...f,tags:{genus:'Malus'}}),'shireApple')
  assert.equal(planting(env,{shire:true},p,seed,mode),mode)
  assert.equal(planting({biome:'taiga'},null,p,seed,mode),mode)
  const w={s:seed,terrainAt:()=>env}
  const distant=canopy({w},[f],[0,0],64).find(([q])=>q===p)
  const id=hash(f.id,seed)
  const tint=leaves[mode][(id>>>0)%leaves[mode].length]
  const shade=.81+((id>>>8)%29)*.01+.21*noise(seed+5240,p[0]/73,p[1]/85)
  assert.deepEqual(distant.slice(0,4),[p,9,0,scale(tint,shade)])
})

test('pollards keep the bank passable and the low pendants, forage and impact ranges repeatable',()=>{
  let low=0,forage=0
  for(let i=0;i<16;i++){
    const h=6+i%5,u=dir(2.399*i),f=willow(origin,h,u)
    const open=bank(f,792+i),layout=bank(f,792+i,BatchLayout)
    const gap=i%3===0?1.827:h*.81
    for(const tile of [open,layout]){
      if(i%3===0)tile.blocks.push(polygon('barn',rect(add(origin,u,gap+2),u,4,7),{building:'barn'}))
      shireGarden(tile,f)
    }
    assert.deepEqual(open.solids,layout.solids)
    assert.deepEqual(open.finds,layout.finds)
    assert.equal(open.solids.length,1)
    const {tree,r,h:solid}=open.solids[0]
    assert.ok(r>.2&&r<.315&&solid>pollardHead(h)&&solid<h*.5)
    assert.equal(tree.h,h)
    assert.ok(tree.lx*u[0]+tree.lz*u[1]>0)
    assert.equal(tree.base+tree.n,open.base.n)
    assert.equal(tree.near+tree.m,open.near.n-12) // The three clumps at ground level stay rooted.
    assert.ok(tree.n<=750&&tree.m<=530)
    for(const band of ['base','near']){
      assert.equal(open[band].n,layout[band].n)
      assert.equal(open[band].indices.length,layout[band].indices.length)
      const {data,indices}=open[band].bake()
      assert.ok(data.every(Number.isFinite)&&indices.every(j=>j<open[band].n))
      let curved=0
      for(let k=0;k<data.length;k+=STRIDE){
        if(data[k+8]!==T.leaf)continue
        const x=data[k],y=data[k+1]-14,z=data[k+2],toward=x*u[0]+z*u[1]
        assert.ok(Math.hypot(x,z)<=Math.min(gap,.5*h))
        assert.ok(y>=.626&&y<=h*1.04)
        if(toward<-.01)assert.ok(y>=2.15)
        if(toward>0&&y<1.95)low++
        if(data[k+7]>0&&data[k+7]<1)curved++
      }
      assert.ok(curved>=100)
    }
    for(const item of open.finds){
      assert.equal(item.id,f.id+'/wood')
      assert.ok(gatheringFor(item)?.regrowth.wood)
      assert.ok(dist(item.p,origin)>r*2)
      forage++
    }
  }
  assert.ok(low>0&&forage>0)
})

test('a skipped or neighbouring trunk creates no mesh, collision or loot',()=>{
  const f=willow(origin,7,[1,0])
  for(const deny of ['owns','roadSpace']){
    const tile=bank(f,12)
    tile[deny]=()=>false
    shireGarden(tile,f)
    assert.equal(tile.base.n+tile.near.n+tile.solids.length+tile.finds.length+tile.shadows.length,0)
  }
})
