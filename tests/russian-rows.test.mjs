import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {facadeSpace,projection} from '../src/facade-space.js'
import {cityRoof} from '../src/city-roofs.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {estatePlan,exposedFloor} from '../src/russian-panels.js'
import {estateWall} from '../src/russian-estates.js'
import {estateRow,lowRoofEdge,smallRoof,timberWalkup} from '../src/russian-row-roofs.js'
import {architecture,massing} from '../src/regions.js'
import {centerBox,centroid,dot,random} from '../src/geo.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {trailingIvy} from '../src/frontage.js'
import {threshold} from '../src/house-trim.js'

const seed='Salt-1XQQGTC'
const lot={id:'a',kind:'area',p:[[0,0],[12,0],[12,-10],[0,-10]],box:[0,-10,12,0],
  tags:{building:'apartments','building:levels':'15'}}
const row={region:'ru',district:'estate',form:'row'}
const walkup={region:'ru',district:'timber',form:'walkup'}
const wall={q:(x,z=0)=>[x,z],u:[1,0],out:[0,1],index:0,len:12,cols:4,levels:3,gap:2.15,y:0,top:9.78}
const style={quarter:row,tex:T.brick,seed:371,variant:2,c:0xb25f47,ink:0x426a63,trim:0xf1dfce,roof:0x573c3f}

test('narrow rows and timber walk-ups fit each roof edge inside its clear frontage',()=>{
  assert(estateRow(row)&&!estateRow({...row,district:'perimeter'}))
  assert(timberWalkup(walkup)&&!timberWalkup({...walkup,region:'zh'}))
  const pitched={ps:[[0,0],[0,-18],[12,-18],[12,0]],inset:0,rise:3.6,depth:12}
  for(const [quarter,roof,kind] of [[row,pitched,'pediment'],[row,{...pitched,inset:1},'piers'],[walkup,{rise:0},'landing']]){
    const a={...style,quarter},w={...wall,roof}
    assert.equal(smallRoof(a,w).kind,kind)
    assert(!smallRoof(a,{...w,gap:.31}))
    assert(!smallRoof(a,{...w,index:2}))
    for(const gap of [.741,2.15]){
      const build=C=>{
        const tile={base:new C(),near:new C()}
        lowRoofEdge(tile,a,{...w,gap})
        return tile
      }
      const t=build(Batch),layout=build(BatchLayout)
      for(const key of ['base','near']){
        assert.equal(t[key].n,layout[key].n)
        assert.equal(t[key].indices.length,layout[key].indices.length)
        const {data}=t[key].bake()
        assert(data.length&&data.every(Number.isFinite))
        for(let i=0;i<data.length;i+=STRIDE){
          assert(data[i]>0&&data[i]<w.len)
          assert(data[i+1]>w.top-.21)
          assert(data[i+2]<gap)
        }
      }
    }
  }
})

test('a high return clears the lower roof while a tall neighbour or folded wing suppresses the stack',()=>{
  const neighbour={...lot,id:'b',p:[[8,.16],[10,.16],[10,8],[8,8]],box:[8,.16,10,8]}
  const short={...neighbour,tags:{...lot.tags,'building:levels':'4'}}
  const folded={...lot,p:[[0,0],[12,0],[12,-10],[-3,-10],[-3,4],[3,4],[3,1],[0,1]]}
  const {dy,height,levels}=massing(lot)
  const w={...wall,index:1,dy,top:height,levels,gap:projection(lot,wall,[short])}
  const a={...style,quarter:{...row,form:'point'},tex:T.precast,block:15}
  assert(w.gap<.18)
  assert.equal(exposedFloor(lot,w,[neighbour]),0)
  assert.equal(exposedFloor(folded,w,[short]),0)
  const raised=exposedFloor(lot,w,[short])
  assert.equal(raised,6)
  assert(!estatePlan(a,w).stacks.length)
  assert.equal(estatePlan(a,w,null,raised).stacks.length,1)
  const tile={base:new Batch(),near:new Batch(),blocks:[short]}
  estateWall(tile,lot,a,w)
  const {rise}=facadeSpace(lot,w,[short]),{data}=tile.base.bake()
  assert(data.length)
  for(let i=0;i<data.length;i+=STRIDE)assert(data[i+1]>=rise)
  assert(tile.weatherGlass?.length&&tile.weatherGlass.every(p=>p[2]>=rise))
})

test('ivy stays on a clear pier without changing the draws for later rooms',()=>{
  const cuts=Array.from({length:4},(_,k)=>({x:1.5+k*3,w:1.68}))
  const render=pier=>{
    const n=new Batch(),r=random(1521)
    trailingIvy(n,wall.q,wall.u,12,42,42,null,r,pier)
    return {next:r(),data:n.bake().data}
  }
  const free=render({cols:4,cuts,gap:2.15}),closed=render({cols:4,cuts,gap:.17})
  assert.equal(free.next,render().next)
  assert.equal(free.next,closed.next)
  assert(free.data.length&&!closed.data.length)
  for(let j=0;j<free.data.length;j+=STRIDE)
    assert(cuts.every(o=>Math.abs(free.data[j]-o.x)>o.w*.5))
})

test('ivy stops above the enamel street plate and leaves other piers untouched',()=>{
  const cuts=Array.from({length:4},(_,k)=>({x:1.5+k*3,w:1.68}))
  function lowest(seed,door){
    const n=new Batch(),r=random(seed)
    trailingIvy(n,wall.q,wall.u,12,6.4,6.4,door,r,{cols:4,cuts,gap:3})
    const {data}=n.bake()
    let base=Infinity
    for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.ivy)base=Math.min(base,data[i+1])
    return {base,next:r()}
  }
  const entry=lowest(1521,4.5),plain=lowest(1521,null)
  assert(entry.base>2.36&&entry.base<2.38&&plain.base<1.55)
  assert.equal(entry.next,plain.next)
  assert.deepEqual(lowest(451,4.5),lowest(451,null))
})

test('a Russian home number clears the metal pier but stays off glass and keeps the lamp',()=>{
  const f={id:'test/lot',tags:{'addr:housenumber':'92'}}
  const mid=3.6,entry={x:mid,w:1.42,door:true}
  function draw(district,holes=[entry]){
    const door={},labels=[]
    const tile={base:new Batch(),near:new Batch(),seed:4,label:(...args)=>labels.push(args)}
    threshold(tile,f,door,{district,tier:1},{holes,len:8},wall.q,wall.u,-1,0,mid,false,style)
    assert.equal(labels.length,1)
    return {door,label:labels[0],data:tile.base.bake().data}
  }
  const raised=draw(walkup),plain=draw()
  assert(raised.door.porch)
  assert.deepEqual(raised.door,plain.door)
  assert.equal(raised.label[5],'92')
  assert.equal(raised.label[7],-1)
  assert(raised.label[0][1]>.184&&plain.label[0][1]<.18)
  assert(raised.data.length)
  for(let i=0;i<raised.data.length;i+=STRIDE){
    assert(raised.data[i]>mid+entry.w*.5&&raised.data[i+2]<raised.label[0][1])
    assert.equal(raised.data[i+8],T.enamel)
  }
  const narrow=draw(walkup,[entry,{x:mid+1.67,w:.84}])
  assert(!narrow.data.length&&narrow.label[0][0]===mid&&narrow.label[2]>2.37)
})

const key=(x,y,z)=>[x,y,z].map(Math.fround).join()
test('Малинка and Липовский keep their roof corners and furnished upper floors after a detail reload',()=>{
  const world=new World(seed),land=new Land(world),space=new Space()
  for(const [i,j,ids] of [
    [30999,-10537,['p0/74/-25/budbxa7~baabbaab/lot1-3','p0/74/-25/budbxa7~baabbaab/lot1-8']],
    [145153,70015,['p1/1183/571/b1t4jjlo~bbbb/lot1-2','p1/1183/571/b1t4jjlo~bbbb/lot1-3']],
    [31000,-10538,['p0/74/-25/budbxa7~baababbaaa/lot1-1']]
  ]){
    const tile=land.generate(i,j,0,'explore')
    space.add(tile)
    const far=streetFeatures(world,centerBox(tile.origin,156),16)
    const {data}=tile.base,vertices=new Set()
    for(let k=0;k<data.length;k+=STRIDE)vertices.add(key(data[k],data[k+1],data[k+2]))
    for(const id of ids){
      const r=tile.rooms.find(g=>g.id===id),f=far.find(g=>g.id===id)
      const {height,levels,dy}=massing(f),a=architecture(world,f)
      const roof=cityRoof(f,centroid(f.p),a,levels)
      const upper=space.level(r,levels-1)
      assert.equal(upper.id,id+'/level/'+(levels-1))
      assert(upper.fittings.length||upper.fixtures.length)
      const point=a.quarter.form==='point'
      const w=outsideWall(f,point?1:0,levels,far)
      const glass=r.stairs.windows.at(-1)[w.index]
      assert(glass.length)
      for(const hole of glass){
        const j=hole.slot*STRIDE,d=tile.glass.data
        assert.equal(d[j+8],T.pane)
        assert(dot(w.out,[d[j+3],d[j+5]])>.999)
      }
      const pos=[],indices=[]
      districtOutline(f,a,r.y,height,levels,tile.origin,(...v)=>pos.push(v)-1,indices,far,roof)
      const high=pos.filter(v=>v[1]>r.top+.001)
      assert(high.length&&high.every(v=>vertices.has(key(...v))))
      if(!point)continue
      assert.equal(r.name,'141 Новая улица')
      const level=exposedFloor(f,{...w,dy},far)
      const {stacks}=estatePlan(a,w,fabricFor(f.tags),level)
      assert.equal(level,6)
      assert.equal(stacks.length,1)
      const b=stacks[0],p=w.q(b.left,b.depth)
      const start=key(p[0]-tile.origin[0],r.y+level*dy-.12,p[1]-tile.origin[1])
      assert(vertices.has(start)&&pos.some(v=>key(...v)===start))
    }
    assert.deepEqual(land.generate(i,j,0,'explore','near'),tile.near)
  }
})
