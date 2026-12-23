import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {housingWall} from '../src/chinese-housing.js'
import {rowHood} from '../src/chinese-row-doors.js'

const a={quarter:{region:'zh',form:'row',district:'workUnits'},block:563,variant:2,
  roof:0x474445,tex:T.brick,trim:0xe6ce9e,c:0x928066,seed:497}
const door={id:'site'}
const frame=flip=>({u:[1,0],flip,q:(x,z=0)=>[x,flip*z],y:0,dy:3.24,top:3.24,
  len:12,cols:4,levels:1,index:0,mid:6,gap:2.15,front:true,dw:1.42,door})
const gate=Mesh=>({base:new Mesh([0,0]),near:new Mesh([0,0])})
const span=2.385,reach=.788

test('the row hood leaves fitted portals, tenants, tight passages and unrelated houses alone',()=>{
  const w=frame(1)
  for(const fields of [{door:{fittedPortal:true}},{door:null},{store:true},{front:false},{dock:true},{dy:3},{gap:.79}]){
    const m=gate(Batch)
    assert.equal(rowHood(m,a,{...w,...fields},span,reach),false)
    assert.equal(m.porchCovers,undefined)
    assert.equal(m.base.n+m.near.n,0)
  }
  for(const fields of [{form:'walkup'},{region:'ru'},{district:'quay'}]){
    const b={...a,quarter:{...a.quarter,...fields}}
    assert.equal(rowHood(gate(Batch),b,w,span,reach),false)
  }
})

test('the single tiled cover meets both actual posts without crossing the address, sill or upper floor',()=>{
  for(const flip of [-1,1])for(const deck of [null,{width:3.51,depth:1.634},{width:6.88,depth:2.21}]){
    const w=frame(flip)
    const mesh=gate(Batch),layout=gate(BatchLayout)
    for(const m of [mesh,layout]){
      assert.ok(rowHood(m,a,w,span,reach))
      assert.equal(m.porchCovers.size,1)
      const cover=m.porchCovers.get(door)
      assert.ok(cover.timber)
      if(deck)Object.assign(cover,deck)
      cover.draw(m,cover)
    }
    const edges=[],bearings=[]
    for(const layer of ['base','near']){
      const {data,indices}=mesh[layer].bake()
      assert.equal(layout[layer].n*STRIDE,data.length)
      assert.equal(layout[layer].indices.length,indices.length)
      for(let i=0;i<data.length;i+=STRIDE){
        const x=data[i]-w.mid,y=data[i+1],z=flip*data[i+2]
        assert.ok(z>=-.001&&z<w.gap)
        assert.ok(Math.abs(x)<(deck?.width??span)*.5+.001)
        assert.ok(y>.029&&y<w.dy-.145)
        if(y<2.371)assert.ok(Math.abs(x)>w.dw*.5+.009&&Math.abs(x)<w.dw*.5+.23)
        if(data[i+8]===T.greyTile){
          assert.ok(data[i+4]>.6)
          edges.push([x,y,z])
        }
        if(deck&&Math.abs(y-2.559)<.001)bearings.push([x,z])
      }
    }
    assert.equal(edges.length,24)
    const projection=Math.max(...edges.map(t=>t[2]))
    const lip=edges.filter(t=>Math.abs(t[2]-projection)<.001).map(t=>t[1])
    assert.ok(Math.max(...lip)-Math.min(...lip)>.12)
    if(deck)for(const side of [-1,1]){
      const x=side*(deck.width*.5-.224),z=deck.depth-.174
      assert.ok(projection>z)
      for(const sign of [-1,1])assert.ok(bearings.some(([u,v])=>
        Math.abs(u-x)<.105&&(v-z)*sign>.094))
    }
  }
})

test('a window next to the garage keeps its pane clear without a second awning through the lintel',()=>{
  const w=frame(1),tile=gate(Batch),labels=[]
  tile.label=(...args)=>labels.push(args)
  const windows=[{level:0,k:0,x:7.63,w:1.34,h:1.7,base:.81}]
  const home={...w,windows,number:'16',bay:{offset:-3.9,w:3.9}}
  housingWall(tile,{},a,home)
  assert.equal(labels.length,1)
  assert.equal(labels[0][5],'16号楼')
  assert.ok(Math.abs(labels[0][0][1]-reach-.036)<.0001)
  const {data}=tile.base.bake()
  for(let i=0;i<data.length;i+=STRIDE){
    const [x,y]=data.slice(i,i+2)
    assert.notEqual(data[i+8],T.seam)
    if(y>=.81&&y<=2.51)assert.ok(Math.abs(x-7.63)>.67)
  }
})
