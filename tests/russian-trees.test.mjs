import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {geometry} from '../src/actors.js'
import {tree} from '../src/flora.js'
import {centerBox,dist,polygon,rect} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {avenueSpecies} from '../src/russian-trees.js'
import {Land} from '../src/tiles.js'
import {bendTrees,restoreTree} from '../src/tree-impact.js'

const origin=[0,0],poplar='road/0',birch='road/1'
function model(avenue,{C=Batch,decor=true,gap=12,mode='garden',city={},env={},bed=false}={}){
  const wall=polygon('wall',rect([0,3+gap],[1,0],24,6),{building:'apartments'})
  const t={seed:83,key:'0:0',origin,box:centerBox(origin,64),fs:[],blocks:[wall],
    district:{lang:'ru',large:true,...city},env:{biome:'grass',temperature:.42,...env},base:new C(),near:new C(),
    solids:[],shadows:[],lootSites:[],h:([x,z])=>.06*x-.03*z,loot(...args){this.lootSites.push(args)},
    solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})}}
  assert(tree(t,origin,'row/111',9,mode,decor,bed,avenue))
  return t
}

test('the avenue selects each ornamental species while natural trunks, forage, pines and hot climates keep their plan',()=>{
  const t=model()
  assert.equal(avenueSpecies(t,poplar,'broad'),'poplar')
  assert.equal(avenueSpecies(t,birch,'garden'),'birch')
  for(const options of [{decor:false,mode:'broad'},{mode:'pine'},{mode:'bare'},{city:{lang:'en'}},
    {city:{family:'court',hot:true},env:{biome:'savanna',temperature:.87}}]){
    const a=model(undefined,options),b=model(birch,options)
    for(const k of ['solids','shadows','lootSites'])assert.deepEqual(a[k],b[k])
    for(const k of ['base','near'])assert.deepEqual(a[k].bake(),b[k].bake())
  }
})

test('two crown profiles clear the wall, keep the verge weeds and share all impact anchors with the original tree',()=>{
  const spans=[]
  for(const gap of [12,1.162]){
    const reference=model(undefined,{gap}),original=reference.solids[0].tree
    for(const avenue of [poplar,birch]){
      const t=model(avenue,{gap}),layout=model(avenue,{gap,C:BatchLayout})
      const {tree:stem,...solid}=t.solids[0],{n,m}=stem
      assert.deepEqual(layout.solids,t.solids)
      assert.deepEqual({...solid,tree:{...stem,n:original.n,m:original.m}},reference.solids[0])
      assert.deepEqual(t.shadows,reference.shadows)
      const tail=(tile,offset)=>tile.near.bake().data.slice(offset*STRIDE)
      assert.deepEqual(tail(t,m),tail(reference,original.m))
      assert(n<360&&m<580)
      let peak=0,span=0
      for(const kind of ['base','near']){
        const {data,indices}=t[kind].bake()
        assert(data.every(Number.isFinite)&&indices.every(i=>i<t[kind].n))
        assert.equal(layout[kind].n,t[kind].n)
        assert.equal(layout[kind].indices.length,indices.length)
        for(let k=0;k<data.length;k+=STRIDE){
          if(data[k+8]!==T.leaf)continue
          const x=data[k],y=data[k+1],z=data[k+2],q=y*y/stem.h
          assert(y>2.35&&Math.hypot(x,z)<gap)
          peak=Math.max(peak,y)
          span=Math.max(span,Math.hypot(x-stem.lx*q,z-stem.lz*q))
        }
      }
      assert(peak>=.97*stem.h&&peak<1.09*stem.h)
      if(gap===12)spans.push(span)
    }
  }
  assert(spans[0]<spans[1]*.75)
})

test('limewashed root flares close around the grade without lifting their toes off a slope',()=>{
  const t=model(poplar),data=t.near.bake().data
  const step=3*STRIDE,rad=t.solids[0].r
  let ridges=0
  for(let j=0;j<12;j++){
    const k=j*step,x=data[k],z=data[k+2]
    assert(data[k+1]<t.h([x,z]))
    if(Math.hypot(x,z)>rad*2)ridges++
    assert(data[k+STRIDE+1]>data[k+1])
    assert(data[k+2*STRIDE+1]>data[k+STRIDE+1])
  }
  assert.equal(ridges,4)
  for(let j=0;j<3;j++)assert.deepEqual(data.slice(j*STRIDE,j*STRIDE+3),data.slice(12*step+j*STRIDE,12*step+j*STRIDE+3))
})

test('a saved impact lowers the bark and crown together when near detail arrives late',()=>{
  for(const avenue of [poplar,birch]){
    const fall=late=>{
      const t=model(avenue)
      for(const band of [t.base,t.near])band.box([9,4],1,1,1,1,0x629785,T.metal)
      const d={...t,base:t.base.bake(),near:t.near.bake()},s=d.solids[0]
      const tail=d.near.data.slice(s.tree.m*STRIDE)
      const mesh={d,base:{geometry:geometry(d.base)},near:late?null:{geometry:geometry(d.near)}}
      const breaks=new Map([['0:0/tree/0,0',[.22,.88,.87,.041,.117,0,0,0,0,0]]])
      restoreTree({breaks},d,s)
      bendTrees(mesh,2)
      if(late){
        mesh.near={geometry:geometry(d.near)}
        bendTrees(mesh,2,true)
      }
      assert(s.snapped&&s.tree.fall.complete)
      assert.deepEqual(d.near.data.slice(s.tree.m*STRIDE),tail)
      for(const [mesh,n] of [[d.base,s.tree.n],[d.near,s.tree.m]]){
        for(let k=0;k<n*STRIDE;k+=STRIDE){
          assert(mesh.data[k+1]>=-.001)
          assert.notEqual(mesh.data[k+8],T.leaf)
        }
      }
      return [d.base.data,d.near.data]
    }
    assert.deepEqual(fall(true),fall(false))
  }
})

test('the mapped school streets keep their two planting runs across full and deferred loads',()=>{
  const land=new Land(new World('Salt-1XQQGTC')),sector=(pass)=>land.generate(145148,70014,0,'explore',pass)
  const full=sector('full'),coarse=sector('coarse')
  assert.deepEqual(coarse.base,full.base)
  assert.deepEqual(coarse.detailLayout,[full.near.data.length/STRIDE,full.near.indices.length])
  assert.deepEqual(sector('near'),full.near)
  for(const [p,bark] of [[[18578921.0761,8961811.0134],0xd5cfb8],[[18579002.6814,8961791.0434],0xe6e0ce]]){
    const post=full.solids.find(s=>s.tree&&dist(p,s.a)<.005)
    const {base,n}=post.tree
    assert(full.base.data.slice(base*STRIDE,(base+n)*STRIDE).some((v,k)=>k%STRIDE===9&&v===bark))
  }
})
