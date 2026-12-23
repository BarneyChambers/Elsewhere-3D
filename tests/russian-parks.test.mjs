import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,bounds,centerBox,dist,dot,inside,middle,normal,rect,segDist2,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {parkCourt,parkPaving} from '../src/park-courts.js'
import {bedSpans,pavedGarden} from '../src/park-plans.js'
import {parkShelter} from '../src/russian-park-shelters.js'
import {russianPaving} from '../src/russian-park-paving.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const junction=[64.728,4.331],seat=[86.728,6.531],front=[.8,-.6]
const title='Парк «Вятицы»',id='p0/-321/106/court'
const bench={id:id+'/bench',type:'seat',front,p:seat,floor:25,y:25.492}
function setup(x,Mesh=Batch,code='ru'){
  const origin=[x,0],box=centerBox(origin,64),labels=[]
  const world={s:1,terrainAt:()=>({biome:'grass',temperature:.39,moisture:.46}),languageAt:()=>({code})}
  const lot={id:id+'/use',kind:'area',p:rect(junction,[1,0],88,92),tags:{leisure:'park',name:title}}
  const fs=[lot,{id:bench.id,kind:'point',p:[seat],tags:{amenity:'bench'}}]
  for(const [i,u] of [[1,0],[-1,0],[0,1],[0,-1]].entries())
    fs.push({id:id+'/walk'+i,kind:'line',p:[add(junction,u,42),junction],tags:{highway:'footway'}})
  for(const f of fs)f.box=bounds(f.p)
  const tile={fs,origin,box,world,seed:world.s,fixtures:[structuredClone(bench)],shadows:[],
    ids:new Map(fs.map(f=>[f.id,f])),base:new Mesh(origin),near:new Mesh(origin),
    labels,label:(...args)=>labels.push(args),owns:p=>inside(p,box),
    h:p=>25+.043*(p[0]-seat[0])-.074*(p[1]-seat[1])}
  return {tile,lot}
}

test('cupola, folded canopy and carved roof bear on a real seat, above the uphill approach',()=>{
  for(const theme of [0,1,2]){
    const {tile}=setup(128),{tile:layout}=setup(128,BatchLayout)
    for(const t of [tile,layout])parkShelter(t,t.fixtures[0],theme,title)
    assert.deepEqual(tile.fixtures,[bench])
    assert.deepEqual(tile.shadows,layout.shadows)
    assert.equal(tile.labels.length,1)
    const [[p,u,y,,,name,,side]]=tile.labels
    assert.equal(name,title)
    assert.equal(side,-1)
    assert(dot(sub(p,seat),front)>.91&&y>tile.h(p)+2.14)
    assert.deepEqual(u,normal(front))
    const materials=new Set()
    let posts=0,highest=0
    for(const k of ['base','near']){
      const {data,indices}=tile[k].bake()
      assert(data.every(Number.isFinite)&&indices.length<2500)
      assert.equal(layout[k].n*STRIDE,data.length)
      assert.equal(layout[k].indices.length,indices.length)
      for(let j=0;j<data.length;j+=STRIDE){
        const p=add(tile.origin,[data[j],data[j+2]]),v=sub(p,seat)
        const x=Math.abs(dot(v,u)),z=dot(v,front)
        materials.add(data[j+8])
        highest=Math.max(highest,data[j+1]-bench.floor)
        if(data[j+1]-tile.h(p)>=1.98)continue
        assert(x>.69&&x<.92&&z>-.327&&z<-.121)
        posts++
      }
    }
    assert(posts>12&&highest>4&&highest<4.9)
    assert(materials.has([T.tube,T.slab,T.woodwork][theme]))
  }
})

function trace(plan,origin=[0,0],draw=parkPaving){
  const calls=[],ctx={}
  for(const method of ['beginPath','moveTo','lineTo','arc','fill','save','restore','rotate','translate']){
    ctx[method]=(...args)=>{
      assert(args.every(Number.isFinite))
      if(method==='translate')args=add(args,origin)
      calls.push([method,...args])
    }
  }
  draw(ctx,plan,origin,(m,a,line=0)=>{
    assert.equal(m,3)
    assert(a>0&&a<=255&&Math.abs(line)<256)
    return 'paint'
  },3)
  return calls
}

test('the lyre, rocket and rowan pictures fit the same small clearing at any orientation',()=>{
  const hub={p:junction,u:front,r:2.31},counts=new Set()
  for(const theme of [0,1,2]){
    const calls=trace({hub,theme},[0,0],russianPaving)
    counts.add(calls.length)
    for(const [op,x,z,r] of calls)if(['moveTo','lineTo','arc'].includes(op))
      assert(Math.hypot(x,z)+(r||0)<=hub.r+.001)
  }
  assert.equal(counts.size,3)
})

test('flower borders clear every walk across a sector seam and each bed has one owner',()=>{
  const west=setup(0),east=setup(128),both=[west,east]
  const traces=[]
  let vertices=0
  for(const {tile,lot} of both){
    tile.fixtures=[]
    parkCourt(tile,lot)
    const [plan]=tile.gardenCourts
    assert.equal(plan.lang,'ru')
    assert(pavedGarden(tile,junction))
    assert.equal(pavedGarden(tile,seat),tile.owns(seat))
    assert(!tile.labels.length&&!tile.shadows.length)
    // The bench is outside the western survey margin. Only the junction
    // crosses this seam and needs identical world-space paving.
    traces.push(trace({...plan,shelter:undefined},tile.origin))
    const spans=bedSpans(plan).filter(s=>tile.owns(middle(s.a.p,s.b.p)))
    assert(spans.length)
    assert.equal(tile.base.n,spans.reduce((n,s)=>n+32+21*(Number(s.first)+Number(s.last)),0))
    for(const key of ['base','near']){
      const {data}=tile[key].bake()
      assert(data.every(Number.isFinite))
      for(let j=0;j<data.length;j+=STRIDE){
        const p=add(tile.origin,[data[j],data[j+2]])
        assert(dist(p,junction)>plan.hub.r)
        assert(plan.walks.every(w=>segDist2(p,w.a,w.b)>(w.half+.55)**2))
        assert(Math.abs(data[j+1]-tile.h(p))<.52)
        vertices++
      }
    }
  }
  assert.deepEqual(traces[0],traces[1])
  assert(vertices>500)
  const other=setup(128,Batch,'de')
  parkCourt(other.tile,other.lot)
  assert(!other.tile.gardenCourts)
})

test('the surveyed bench at Берёзорск retains the same sitting space through deferred detail',()=>{
  const land=new Land(new World('Salt-1XQQGTC')),space=new Space()
  const tile=land.generate(30996,-10540,0,'coarse')
  const name='Парк «Берёзорск»'
  const seat=tile.fixtures.find(f=>f.id==='p0/74/-25/bokbvmr~bbbbababba/bench')
  assert.equal(seat.type,'seat')
  assert.equal(tile.labels.filter(l=>l.text===name).length,1)
  space.add(tile)
  const a=add(seat.p,seat.front,1.21),b=add(seat.p,seat.front,.807)
  assert(dist(space.move(a,sub(b,a),seat.floor),b)<.01)
  const near=land.generate(30996,-10540,0,'near')
  assert.deepEqual([near.data.length/STRIDE,near.indices.length],tile.detailLayout)
  assert.deepEqual(tile.fixtures,land.generate(30996,-10540,0,'explore').fixtures)
})
