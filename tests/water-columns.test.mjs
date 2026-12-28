import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {surveyWater} from '../Elsewhere/src/boat-water.js'
import {boatWater} from '../src/boat-water.js'
import {Space} from '../src/space.js'
import {depthAt} from '../src/swim.js'
import {Land,transferList} from '../src/tiles.js'
import {GRID,HALF,SIZE,tile,tileKey,surface} from '../src/geo.js'
import {T} from '../src/mesh.js'
import {ground} from '../src/renderer.js'
import {columnDepth,joinWater,surveyTag,vertexColumns,waterTag,wetVertex} from '../src/water-columns.js'
import {floorGeometry,lensDepth} from '../src/underwater.js'
import {sampleWaves} from '../src/waves.js'
import {packColumn,surveyedColumn} from '../src/waterscapes.js'

const width=GRID+1,count=width**2
const near=(a,b,eps=.0001)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)

function sector(i,j,depth,uniform=false,water='sea',level=0){
  const waterColumns=new Uint16Array(uniform?1:SIZE**2).fill(packColumn({water,depth}))
  return {key:tileKey(i,j),origin:[i*SIZE,j*SIZE],waterColumns,
    bands:new Uint8Array(SIZE**2).fill(2),heights:new Float32Array(count).fill(level)}
}
function insert(tiles,d,changed){
  const tile={d,floor:{geometry:ground(d)}}
  tiles.set(d.key,tile)
  joinWater(tiles,d,{drop:tile=>changed?.add(tile)})
  return tile.floor.geometry
}
test('terrain encoding preserves all column kinds and quantised depths in a float attribute',()=>{
  for(const [index,water] of ['sea','lake','river'].entries()){
    for(const depth of [.025,.68,2.6,95,325.7,513]){
      const packed=packColumn({water,depth})
      const attr=Math.fround(waterTag(packed))
      assert.equal(Math.floor(attr+.001),surveyTag+1+index)
      near((attr%1)*819.2,columnDepth(packed))
    }
  }
  assert.equal(waterTag(0),T.grass)
})

test('joining dry or unequal channel soundings changes the velocity on both sides of the seam',()=>{
  for(const reverse of [false,true]){
    const a=sector(0,0,.15,false,'river'),b=sector(1,0,3,false,'river')
    const tiles=new Map()
    for(const d of [a,b]){
      d.cover=new Uint8Array(count).fill(119)
      d.waterCurrent=Float32Array.from({length:50},(_,i)=>i%2?0:1)
    }
    b.waterColumns[0]=0
    for(const d of reverse?[b,a]:[a,b])insert(tiles,d)
    const left=tiles.get(a.key).floor.geometry,right=tiles.get(b.key).floor.geometry
    const byte=(geo,k)=>geo.attributes.surfaceData.getY(k)&65535
    const shallow=byte(left,width),deep=byte(right,width+1)
    assert.ok(shallow<deep)
    for(let i=1;i<width;i++){
      const current=byte(left,i*width+GRID)
      assert.equal(current,byte(right,i*width))
      assert.ok(current>shallow&&current<deep)
      assert.equal(left.attributes.surfaceData.getY(i*width+GRID)>>16,119)
    }
    assert.equal(byte(left,GRID),0)
    assert.equal(byte(right,0),0)
    left.dispose();right.dispose()
  }
})

test('neighbours join the same four corner soundings in either stream order without editing worker packets',()=>{
  for(const order of [[0,1,2,3],[3,0,2,1],[2,1,3,0]]){
    const sectors=[sector(0,0,4,true),sector(1,0,8),sector(0,1,6),sector(1,1,10)]
    const tiles=new Map(),changed=new Set(),corners=[count-1,GRID*width,GRID,0]
    const images=sectors.map(d=>d.waterColumns.slice())
    for(const index of order)insert(tiles,sectors[index],changed)
    assert.ok(changed.has(sectors[0]))
    for(let i=0;i<4;i++){
      const d=sectors[i],geo=tiles.get(d.key).floor.geometry,k=corners[i]
      assert.deepEqual(d.waterColumns,images[i])
      near(columnDepth(wetVertex(vertexColumns(d),k)),7)
      assert.equal(geo.attributes.surfaceData.getX(k),waterTag(packColumn({water:'sea',depth:7})))
      const floor=floorGeometry(d)
      near(floor.attributes.position.getY(k),-7)
      floor.dispose();geo.dispose()
    }
    const a=vertexColumns(sectors[0]),b=vertexColumns(sectors[1])
    for(let j=1;j<GRID;j++){
      assert.equal(a[j*width+GRID],b[j*width])
      near(columnDepth(a[j*width+GRID]),6)
    }
  }
})

test('a lone diagonal dry neighbour anchors a shared corner immediately in either order',()=>{
  for(const order of [[0,1],[1,0]]){
    const tiles=new Map(),a=sector(-1,-1,95,true),b=sector(0,0,0)
    delete b.waterColumns
    for(const i of order)insert(tiles,[a,b][i])
    assert.equal(vertexColumns(a)[count-1],0)
    assert.equal(tiles.get(a.key).floor.geometry.attributes.surfaceData.getX(count-1),T.grass)
    for(const tile of tiles.values())tile.floor.geometry.dispose()
  }
})

test('shore, mixed water and exposed rock vertices remain fixed, and uniform offshore neighbours share compact storage',()=>{
  const d=sector(0,0,11)
  d.waterColumns[0]=0
  d.waterColumns[SIZE*2+2]=packColumn({water:'river',depth:1})
  d.heights[12]=2.6
  const columns=vertexColumns(d)
  assert.equal(columns[0],0)
  assert.equal(columns[width+1],0)
  assert.equal(columns[12],0)
  const tiles=new Map(),a=sector(-1,-1,95,true),b=sector(-1,0,95,true)
  const left=insert(tiles,a),right=insert(tiles,b)
  assert.equal(vertexColumns(a),a.waterColumns)
  assert.equal(vertexColumns(b),b.waterColumns)
  left.dispose();right.dispose()
})

test('an inland survey and a shelf use the same local elevation and wave gain for the lens and grid',()=>{
  for(const [kind,level] of [['river',74.5],['lake',125],['sea',0]]){
    const d=sector(0,0,4,false,kind,level)
    const g={seedInt:463,time:41,space:{get:()=>d},localWeather:{wind:[8,1]}}
    const p=[0,0],wave=sampleWaves(g,p,4,kind),probe={}
    near(lensDepth(g,p,level-.5,probe),.5+wave.height)
    assert.equal(probe.inland,kind!=='sea')
    assert.equal(lensDepth(g,p,level-5),0)
    d.bands[HALF*SIZE+HALF]=1
    assert.equal(lensDepth(g,p,level-.5),0)
    const floor=floorGeometry(d)
    near(floor.attributes.position.getY(0),level-4)
    floor.dispose()
  }
})

function checkSubmergedFloor(d,p,data){
  const g={space:{get:()=>d},time:0,seedInt:98}
  const level=surface(d.heights,d.origin,...p)
  const camera=lensDepth(g,p,level-.8)
  assert.ok(camera>.34&&camera<1.27)
  const floor=floorGeometry(d),top=ground(d)
  assert.ok(floor.index.count>0)
  const i=(p[0]-d.origin[0]+HALF)*GRID/SIZE,j=(p[1]-d.origin[1]+HALF)*GRID/SIZE
  const k=Math.round(i)+width*Math.round(j)
  const height=top.attributes.position.getY(k)-floor.attributes.position.getY(k)
  near(height,columnDepth(wetVertex(vertexColumns(d),k)))
  assert.ok(Math.abs(height-data.depth)<1)
  floor.dispose();top.dispose()
}

test('surveyed columns transfer once and agree across boating, swimming and the submerged floor',()=>{
  const world=new World('Halcyon'),delta=new World('Delta-2')
  for(const [w,p,bytes] of [
    [delta,[-115949.5,135346.5],32768],
    [world,[-1979628.5,-815309.5],32768],
    [world,[-2016295.5,-854567.5],2],
    [world,[-568286.5,-2733338.5],0]
  ]){
    const d=new Land(w).generate(...p.map(tile),0,'coarse'),transfer=transferList(d)
    assert.equal(d.waterColumns?.byteLength??0,bytes)
    if(bytes)assert.equal(transfer.filter(b=>b===d.waterColumns.buffer).length,1)
    const copy=structuredClone(d,{transfer}),space=new Space()
    const before=copy.waterColumns?.slice()
    space.add(copy)
    if(bytes)assert.equal(d.waterColumns.byteLength,0)
    const reference=surveyWater(w,p),water=boatWater(space,p)
    assert.equal(water.kind,reference.kind)
    assert.equal(water.estimated,reference.estimated)
    if(bytes){
      const data=surveyedColumn(copy,p)
      assert.equal(data.depth,water.depth)
      checkSubmergedFloor(copy,p,data)
    }
    assert.ok(Math.abs(water.level-reference.level)<.001)
    assert.ok(Math.abs(water.depth-reference.depth)<.025)
    assert.equal(depthAt(space,p),1)
    assert.deepEqual(copy.waterColumns,before)
  }
})
