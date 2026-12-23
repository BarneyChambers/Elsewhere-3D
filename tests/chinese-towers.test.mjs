import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {officeBays,officeCrown,officeWall} from '../src/commercial-towers.js'
import {distantRoof,raisedRoof} from '../src/city-roofs.js'
import {avenueGap} from '../src/chinese-tower-frames.js'
import {dot,normal} from '../src/geo.js'

const office=variant=>({quarter:{region:'zh',district:'finance',form:'tower'},seed:3943+variant,
  ink:0x153849,trim:0xc2e9ee,c:0x377b90,variant})

test('avenue crowns keep their reserved roof area and the high gallery stays open on both axes',()=>{
  const p=[3725631.82,-4977878.49],u=[.8,.6],base=105.5
  const shapes=new Set(),lights=new Set()
  const key=v=>v.slice(0,3).map(Math.fround).join()
  for(let i=0;i<4;i++){
    const cap=officeCrown(office(i),p,{u,span:24,depth:18},32)
    const old=Math.cos(Math.PI/4)
    const radius=Math.max(...cap.bands.map(b=>b[1]+Math.abs(b[5]||0)))
    assert.equal(Math.cos(Math.PI/cap.sides)*radius,old*(.94/old))
    shapes.add([cap.feature,cap.sides].join())
    const near={base:new Batch(p),near:new Batch(p)},far=[],indices=[]
    raisedRoof(near,cap,base)
    distantRoof(cap,base,p,(...v)=>far.push(v)-1,indices)
    const {data}=near.base.bake(),corners=new Set()
    for(let k=0;k<data.length;k+=STRIDE)corners.add(key([data[k],data[k+1],data[k+2]]))
    const quadrants=new Set()
    for(const v of far){
      const [x,y,z,c,kind]=v
      const a=dot([x,z],u),b=dot([x,z],normal(u))
      assert(Math.abs(a)<12&&Math.abs(b)<9&&y>=base&&y<base+60)
      if(kind===79)lights.add(c)
      if(!cap.gate||y<=base+6)continue
      assert(corners.has(key(v)))
      if(y>=base+cap.gate.top-7)continue
      assert(Math.abs(a)>4&&Math.abs(b)>3)
      quadrants.add([Math.sign(a),Math.sign(b)].join())
    }
    if(i===0){
      assert.equal(quadrants.size,4)
      for(let j=0;j<indices.length;j+=3){
        const tri=indices.slice(j,j+3).map(k=>far[k])
        if(!tri.some(v=>v[1]<base+14)||!tri.some(v=>v[1]>base+14))continue
        for(const axis of [u,normal(u)]){
          const span=tri.map(([x,,z])=>dot([x,z],axis))
          assert(Math.min(...span)>3||Math.max(...span)<-3)
        }
      }
    }
  }
  assert.equal(shapes.size,4)
  assert.equal(lights.size,4)
})

function frontage(levels,variant,roads=[]){
  const len=variant===2?14.1:variant%2?20:24,cols=officeBays(len),unit=len/cols,dy=3.19
  const mid=len*.5+(variant===1?.46:variant===2?.72:0),dw=variant%2?1.42:1.83
  const windows=[]
  const wall={len,cols,dy,levels,y:0,top:dy*levels,front:true,flip:1,store:dw>1.5,
    towerLobby:levels>=20,door:{name:'银行',out:[0,1]},mid,dw,windows,
    u:[1,0],out:[0,1],q:(x,d=0)=>[x,d]}
  for(let level=0;level<levels;level++)for(let k=0;k<cols;k++){
    const x=(k+.5)*unit
    const w=level?unit-.32:Math.min(unit-.5,wall.store?3.5:2.5)
    if(!level&&Math.abs(x-mid)<w*.5+dw*.5+.24)continue
    const base=level?level*dy+.5:wall.store?.45:.81
    windows.push({level,k,x,w,base,h:level?dy-.94:wall.store?1.83:1.7})
  }
  const labels=[],base=new Batch(),near=new Batch()
  const tile={base,near,blocks:[],fs:roads,h:()=>0,label:(...args)=>labels.push(args)}
  officeWall(tile,{id:'plot'},office(variant),wall)
  return {wall,labels,meshes:[base.bake(),near.bake()]}
}

test('stone piers, friezes and folded corners stay off every real doorway and curtain wall pane',()=>{
  for(const levels of [6,27,32,49,56])for(let i=0;i<4;i++){
    const {wall,labels,meshes}=frontage(levels,i)
    const {mid,dw,windows,door}=wall
    const cuts=[...windows,{x:mid,w:dw,base:0,h:2.37}]
    const surfaces=new Set()
    for(const {data,indices} of meshes){
      assert(data.every(Number.isFinite))
      for(let k=0;k<indices.length;k+=3){
        const [a,b,c]=[indices[k],indices[k+1],indices[k+2]].map(i=>i*STRIDE)
        surfaces.add(data[a+8])
        const left=Math.min(data[a],data[b],data[c]),right=Math.max(data[a],data[b],data[c])
        const low=Math.min(data[a+1],data[b+1],data[c+1]),high=Math.max(data[a+1],data[b+1],data[c+1])
        for(const v of cuts){
          if(right<=v.x-v.w*.5||left>=v.x+v.w*.5)continue
          assert(high<=v.base||low>=v.base+v.h,'the frame crosses an opening')
        }
      }
    }
    assert(surfaces.has(T.dressedStone))
    if(levels<20)continue
    assert(surfaces.has(T.screen))
    assert.equal(labels.length,1)
    assert.equal(labels[0][5],door.name)
    assert.equal(door.awning.depth,1.29)
    assert.deepEqual(door.awning.p,[mid,1.29])
    assert.deepEqual(door.shopLamp.p,[mid,1.29-.219])
  }
})

test('a close highway limits the lobby and projecting ribs, including returns and diagonal crossings',()=>{
  const lane={tags:{highway:'motorway',width:'8'},p:[[-10,4.25],[32,4.25]]}
  const {wall,meshes}=frontage(32,0,[lane])
  assert(!wall.door.awning)
  for(const {data} of meshes)for(let i=2;i<data.length;i+=STRIDE)assert(data[i]<.25)
  const diagonal={tags:{highway:'primary',bridge:'yes',width:'4'},p:[[-25,16],[28,-4]]}
  assert.equal(avenueGap(wall,[diagonal],1.6),0)
  const side={tags:lane.tags,p:[[29,-10],[29,10]]}
  assert.equal(avenueGap(wall,[side],1.5),1.5)
  assert.equal(avenueGap(wall,[side],1.5,1.5),0)
  assert.equal(avenueGap(wall,[{...lane,tags:{...lane.tags,tunnel:'yes'}}],1.6),1.6)
})
