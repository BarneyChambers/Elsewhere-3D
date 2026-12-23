import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {GRID,HALF,SIZE,bounds,centerBox,dist,lerp,sub,surface} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {quayBridge} from '../src/chinese-bridges.js'
import {buildRevetments} from '../src/chinese-revetments.js'
import {buildRiverBridge} from '../src/river-bridges.js'
import {supportPoint} from '../src/levels.js'
import {riverDepth} from '../src/riverbed.js'
import {paint} from '../src/ground.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'

const path=[[0,-16],[0,16]]
const lane={id:'lane',tags:{highway:'residential',bridge:'yes',width:'5.36'},kind:'line',p:path,box:bounds(path)}
const houses=[-1,1].map(side=>{
  const p=[[7,side*13],[14,side*13],[14,side*23],[7,side*23]]
  return {kind:'area',p,box:bounds(p),tags:{building:'house','elsewhere:district':'zh/quay/row'}}
})
const channel={row:{x:-82,z:0,dx:171,dz:0},width:6,level:9.7,gap:-3}

test('only small local crossings in a surveyed waterside district get carved stonework',()=>{
  const finish=(houses,street=lane,water=channel)=>quayBridge(street,houses,water,32,3.12,[13,13.1])
  const quay=finish(houses)
  assert.ok(quay&&!quay.timber&&quay.height>1.6)
  assert.equal(finish(houses.slice(1)),undefined)
  assert.equal(finish(houses.map(h=>({...h,tags:{building:'house','elsewhere:district':'zh/lilong/row'}}))),undefined)
  assert.equal(finish(houses,lane,{...channel,gap:2}),undefined)
  for(const tags of [{highway:'primary'},{maxspeed:'70'},{railway:'rail'},{bridge:undefined}])
    assert.equal(finish(houses,{...lane,tags:{...lane.tags,...tags}}),undefined)
  assert.ok(finish(houses,{...lane,tags:{...lane.tags,highway:'footway'}}).timber)

  const draw=(quay,C=Batch)=>{
    const tile={base:new C(),near:new C(),owns:()=>true,solids:[],solid(...args){this.solids.push(args)}}
    const structure={path:[[0,-16],[0,-8],[0,0],[0,8],[0,16]],heights:[13,13.28,13.42,13.31,13.1]}
    const plan={quay,surface:{structure,r:3.12,slab:.46},half:2.85,length:32,joins:[],seats:[8,8]}
    buildRiverBridge(tile,plan,face=>face)
    return tile
  }
  const original=draw(),dressed=draw(quay),layout=draw(quay,BatchLayout)
  assert.deepEqual(dressed.solids,original.solids)
  assert.deepEqual(dressed.riverRoad,original.riverRoad)
  for(const name of ['base','near']){
    assert.equal(dressed[name].n,layout[name].n)
    assert.equal(dressed[name].indices.length,layout[name].indices.length)
  }
  const {data}=dressed.base.bake(),textures=new Set()
  for(let k=8;k<data.length;k+=STRIDE)textures.add(data[k])
  assert.ok(textures.has(T.ashlar)&&(textures.has(T.fret)||textures.has(T.screen)))
})

function slope(origin,C){
  const heights=new Float32Array((GRID+1)**2),depth=new Float32Array(heights.length)
  const box=centerBox(origin,HALF)
  for(let k=0;k<heights.length;k++){
    const x=box[0]+(k%(GRID+1))*SIZE/GRID,z=box[1]+Math.floor(k/(GRID+1))*SIZE/GRID
    const rise=(Math.abs(z-1.48*Math.sin(x*.061))-4.06)*.391+.064*Math.sin(x*.59+z*.32)
    heights[k]=30.4+rise-x*.009
    depth[k]=-rise
  }
  const bank={p:[64,0],u:[1,0],v:[0,1],height:1.926,half:4,span:13.41,slope:.61}
  const tile={base:new C(origin),origin,box,heights,riverDepth:depth,quayBridges:[bank],paths:[],blocks:[],containers:[]}
  const covered=buildRevetments(tile)
  assert.ok(covered([64,6],.3)&&!covered([88,6],.3))
  return tile
}

test('pitched stone follows the carved terrain triangles and meets across a sector seam',()=>{
  const edges=[]
  for(const x of [0,128]){
    const d=slope([x,0],Batch),layout=slope([x,0],BatchLayout)
    assert.equal(layout.base.n,d.base.n)
    assert.equal(layout.base.indices.length,d.base.indices.length)
    const {data,indices}=d.base.bake(),edge=new Set()
    const check=(x,y,z)=>{
      assert.ok(Math.abs(y-surface(d.heights,d.origin,x,z)-.023)<.0001)
      const rise=-riverDepth(d,[x,z])
      assert.ok(rise>=-.0901&&rise<=1.9261)
    }
    for(let k=0;k<data.length;k+=STRIDE){
      const px=x+data[k],y=data[k+1],z=data[k+2]
      check(px,y,z)
      if(Math.abs(px-64)<.0001)edge.add([y,z,data[k+8]].join('/'))
    }
    for(let k=0;k<indices.length;k+=3){
      const mean=j=>(data[indices[k]*STRIDE+j]+data[indices[k+1]*STRIDE+j]+data[indices[k+2]*STRIDE+j])/3
      check(x+mean(0),mean(1),mean(2))
    }
    assert.ok(edge.size>=10)
    edges.push(edge)
  }
  assert.deepEqual(edges[0],edges[1])
})

test('the grass mask is one fill beneath the bridge paint, without strokes along the triangles',t=>{
  const operations=[]
  globalThis.Path2D=class{
    rings=0
    moveTo(){this.rings++}
    lineTo(){} closePath(){}
  }
  globalThis.OffscreenCanvas=class{
    getContext(){return this}
    save(){} restore(){} beginPath(){} setTransform(){} fillRect(){} setLineDash(){}
    stroke(p){operations.push(['stroke',p.rings])}
    fill(p){operations.push(['fill',p.rings])}
    getImageData(x,y,w,h){return {data:new Uint8ClampedArray(4*w*h)}}
    isContextLost(){return true}
  }
  t.after(()=>{delete globalThis.OffscreenCanvas;delete globalThis.Path2D})
  const origin=[0,0],box=centerBox(origin,HALF),quaySlopes=[[[1,1],[2,1],[1,2]],[[2,1],[2,2],[1,2]]]
  paint({origin,box,quaySlopes,env:{biome:'grass'},fs:[lane],shadows:[]},8)
  assert.deepEqual(operations[0],['fill',2])
  assert.ok(operations.length>1&&operations.slice(1).every(([cmd,n])=>cmd==='stroke'&&n===1))
})

test('兴溪路 stays dry across 安村 while the water beneath the deck stays open',()=>{
  const d=new Land(new World('Salt-1XQQGTC')).generate(83791,-18269,0,'explore')
  const bridge=d.crossings.find(s=>s.id==='p1/683/-149/b13y6jz4~b/s/bridge/163552')
  const space=new Space()
  space.add(d)
  const {path}=bridge.structure
  let wet=0
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],steps=Math.ceil(dist(a,b)/.12)
    for(let k=0;k<steps;k++){
      const p=lerp(a,b,k/steps),q=lerp(a,b,(k+1)/steps)
      const y=supportPoint(bridge,p)
      assert.equal(space.ground(p,y),y)
      assert.ok(!space.water(p,y)&&!space.solid(p,y,.36,1.84))
      assert.ok(dist(space.move(p,sub(q,p),y,.36,1.84),q)<.001)
      if(riverDepth(d,p)>.22&&space.water(p,space.height(p,y-4)))wet++
    }
  }
  assert.ok(wet>20)
})
