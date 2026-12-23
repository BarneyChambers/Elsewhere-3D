import assert from 'node:assert/strict'
import test from 'node:test'
import {parkCourt,parkPaving} from '../src/park-courts.js'
import {bedSpans,parkPlan,pavedGarden} from '../src/park-plans.js'
import {parkPavilion} from '../src/chinese-pavilions.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,bounds,centerBox,dist,inside,rect,segDist2,sub} from '../src/geo.js'

const center=[64.728,4.331],id='p0/-321/106/court',seat=[center[0]+22,center[1]+2.2]
function fixture(seed=1,code='zh',origin=[128,0],Mesh=Batch){
  const lot={kind:'area',id:id+'/use',tags:{leisure:'park'},p:rect(center,[1,0],88,92)}
  const world={s:seed,terrainAt:()=>({biome:'grass',temperature:.39,moisture:.46}),languageAt:()=>({code})}
  const box=centerBox(origin,64),fs=[lot]
  for(const [i,u] of [[1,0],[-1,0],[0,1],[0,-1]].entries()){
    fs.push({id:id+'/walk'+i,kind:'line',tags:{highway:'footway'},p:[add(center,u,42),center]})
  }
  const bench={id:id+'/bench',tags:{amenity:'bench'},kind:'point',p:[seat]}
  fs.push(bench)
  for(const f of fs)f.box=bounds(f.p)
  const fixtures=[{id:bench.id,p:seat,floor:25,y:25.492,type:'seat',front:[0,-1]}]
  const tile={world,fs,seed,ids:new Map(fs.map(f=>[f.id,f])),origin,box,fixtures,shadows:[],
    owns:p=>inside(p,box),h:p=>25+.013*(p[0]-seat[0]),base:new Mesh(origin),near:new Mesh(origin)}
  return {tile,lot}
}

test('the court crosses a sector boundary once, with clear footways and identical paving on both sides',()=>{
  const west=fixture(1,'zh',[0,0]),east=fixture()
  let beds=0
  const calls=[]
  for(const {tile,lot} of [west,east]){
    parkCourt(tile,lot)
    const [plan]=tile.gardenCourts
    const {hub,walks}=plan
    assert(hub.r>5)
    assert(pavedGarden(tile,center))
    assert(!pavedGarden(tile,add(center,[0,1],8)))
    const {data}=tile.base.bake()
    for(let k=0;k<data.length;k+=STRIDE){
      if(data[k+8]!==T.hedge)continue
      const p=add(tile.origin,[data[k],data[k+2]])
      assert(dist(p,hub.p)>hub.r)
      for(const w of walks)assert(segDist2(p,w.a,w.b)>(w.half+.58)**2)
      beds++
    }
    const trace=[],ctx={}
    for(const method of ['save','restore','arc','fill','beginPath','fillRect','moveTo','lineTo','rotate','translate']){
      ctx[method]=(...args)=>{
        if(method==='translate')args=add(args,tile.origin)
        assert(args.every(Number.isFinite))
        trace.push([method,...args])
      }
    }
    parkPaving(ctx,{hub,theme:plan.theme,lang:plan.lang},tile.origin,m=>{assert.equal(m,3);return 'paving'},3)
    calls.push(trace)
  }
  assert.deepEqual(west.tile.gardenCourts[0].hub,east.tile.gardenCourts[0].hub)
  assert.deepEqual(calls[0],calls[1])
  assert(calls[0].length>64)
  const spans=bedSpans(east.tile.gardenCourts[0])
  assert.equal(beds,spans.reduce((n,s)=>n+20+12*(Number(s.first)+Number(s.last)),0))
})

test('swept and tiered rest shelters land on the back of the mapped bench and keep its approach open',()=>{
  const modes=new Set()
  for(const seed of [1,2,8]){
    const {tile,lot}=fixture(seed)
    const replay=fixture(seed,'zh',[128,0],BatchLayout)
    const initial=structuredClone(tile.fixtures)
    parkCourt(tile,lot)
    parkCourt(replay.tile,replay.lot)
    const [plan]=tile.gardenCourts
    assert(plan.shelter)
    modes.add(plan.theme%4)
    assert.deepEqual(tile.fixtures,initial)
    let supports=0,tiles=0
    for(const name of ['base','near']){
      const {data,indices}=tile[name].bake()
      assert.equal(data.length,replay.tile[name].n*STRIDE)
      assert.equal(indices.length,replay.tile[name].indices.length)
      assert(data.every(Number.isFinite))
      for(let k=0;k<data.length;k+=STRIDE){
        const [x,z]=sub(add(tile.origin,[data[k],data[k+2]]),seat)
        if(Math.hypot(x,z)>4)continue
        if(data[k+8]===T.greyTile)tiles++
        if(data[k+1]<26.96){
          assert(Math.abs(x)>.69&&Math.abs(x)<.921)
          assert(z>.12&&z<.331)
          supports++
        }
      }
    }
    assert(tiles>80&&supports>12)
  }
  assert.equal(modes.size,3)
})

test('preserve planted seats, play spaces, crossings and parks outside the supported regions',()=>{
  const {tile,lot}=fixture()
  const tree=add(seat,[1,0],2.2)
  tile.fs.push({kind:'point',id:'oak',p:[tree],box:bounds([tree]),tags:{natural:'tree'}})
  assert.equal(parkPlan(tile,lot)?.shelter,undefined)
  const p=rect(center,[1,0],7,11)
  tile.fs.push({kind:'area',id:'play',p,box:bounds(p),tags:{leisure:'playground'}})
  assert.equal(parkPlan(tile,lot),undefined)
  const crossing=fixture()
  crossing.tile.fs[1].tags.bridge='yes'
  assert.equal(parkPlan(crossing.tile,crossing.lot),undefined)
  for(const world of [fixture(1,'en').tile.world,undefined]){
    const other=fixture()
    other.tile.world=world
    parkCourt(other.tile,other.lot)
    assert.equal(other.tile.gardenCourts,undefined)
    assert.equal(other.tile.base.n+other.tile.near.n,0)
  }
})

// A purlin can clear the ridge and still poke through the dipped face.
// Project the structural corners onto the actual triangulated tiles.
function clearance([a,b,c],p){
  const dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2]
  const area=dx*ez-dz*ex
  if(Math.abs(area)<1e-7)return Infinity
  const x=p[0]-a[0],z=p[2]-a[2]
  const u=(x*ez-z*ex)/area,v=(z*dx-x*dz)/area
  if(u<-.00001||v<-.00001||u+v>1.00001)return Infinity
  return a[1]+(b[1]-a[1])*u+(c[1]-a[1])*v-p[1]
}

test('no supporting beam breaks the curved lower roof of any rest pavilion',()=>{
  for(const theme of [0,1,2]){
    const tile={base:new Batch(seat),near:new Batch(seat),shadows:[]}
    parkPavilion(tile,{p:seat,front:[.8,-.6],floor:25},theme)
    const triangles=[],supports=[]
    for(const {data,indices} of [tile.base,tile.near]){
      const vertex=i=>data.subarray(i*STRIDE,i*STRIDE+3)
      const tiled=i=>data[i*STRIDE+8]===T.greyTile
      for(let i=0;i<indices.length;i+=3){
        if(!tiled(indices[i]))continue
        triangles.push([vertex(indices[i]),vertex(indices[i+1]),vertex(indices[i+2])])
      }
      for(let i=0;i<data.length/STRIDE&&!tiled(i);i++){
        const p=vertex(i)
        if(p[1]>27.2&&Math.hypot(p[0],p[2])>.16)supports.push(p)
      }
    }
    assert(supports.length>500)
    for(const p of supports){
      const gap=Math.min(...triangles.map(t=>clearance(t,p)))
      assert(Number.isFinite(gap)&&gap>.04)
    }
  }
})
