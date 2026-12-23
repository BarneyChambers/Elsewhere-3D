import assert from 'node:assert/strict'
import {assertNearReplay} from './mesh-replay.mjs'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {arabianPark} from '../src/arabian-park.js'
import {add,bounds,centerBox,dist,dot,inside,middle,normal,rect,segDist2,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {parkCourt,parkPaving} from '../src/park-courts.js'
import {bedSpans,pavedGarden} from '../src/park-plans.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'

const seat={type:'seat',p:[0,0],id:'park/bench',front:[.8,-.6],floor:1904.7}
function slope(Mesh=Batch){
  return {fixtures:[seat],base:new Mesh(),near:new Mesh(),shadows:[],owns:()=>true,
    h:([x,z])=>seat.floor+.046*x-.013*z}
}

test('five garden roofs carry their load on the two bench ends and clear the sloping approach',()=>{
  const climates=[
    [{arid:true},'arish',T.boards],[{port:true},'sail',T.cloth],[{},'bower',T.fret],
    [{port:true,frozen:true},'ridge',T.seam],[{hot:true,frozen:true,mountain:true},'lantern',T.louver]
  ]
  for(const [city,cover,material] of climates){
    const plan={theme:77,shelter:{id:seat.id,p:seat.p}}
    const tile=slope(),layout=slope(BatchLayout),saved=structuredClone(tile.fixtures)
    for(const t of [tile,layout])arabianPark(t,plan,city)
    assert.deepEqual(tile.fixtures,saved)
    assert.equal(tile.shadows.length,1)
    assert.equal(plan.cover,cover)
    const posts=new Set()
    let skin=0
    for(const name of ['base','near']){
      const {data,indices}=tile[name].bake()
      assert.equal(data.length,layout[name].n*STRIDE)
      assert.equal(indices.length,layout[name].indices.length)
      assert(data.every(Number.isFinite)&&indices.every(j=>j<tile[name].n))
      for(let i=0;i<data.length;i+=STRIDE){
        const p=[data[i],data[i+2]],y=data[i+1]
        assert(Math.hypot(...p)<2.284&&y<seat.floor+5.17)
        if(y>seat.floor+3.07&&data[i+8]===material)skin++
        if(y-tile.h(p)>=2.11)continue
        const x=dot(p,normal(seat.front)),z=dot(p,seat.front)
        assert(Math.abs(x)>.696&&Math.abs(x)<.92&&z<-.123&&z>-.327)
        assert(y>=seat.floor+.92)
        if(y<seat.floor+1.068)posts.add(Math.sign(x))
      }
    }
    assert.equal(posts.size,2)
    assert(skin>4)
    assert(tile.base.n+tile.near.n<1700)
  }
})

test('both spring points of every curved trellis rib seat into the wooden carriers',()=>{
  const tile=slope(),bench={...seat,front:[0,-1]}
  tile.fixtures=[bench]
  arabianPark(tile,{theme:22,shelter:bench},{})
  const {data}=tile.base.bake()
  const deck=tile.h([1.78,-1.31])+2.909
  for(const x of [-1.48,-.811,.811,1.48])for(const z of [-.928,.928]){
    let tenons=0
    for(let i=0;i<data.length;i+=STRIDE){
      if(data[i+8]===T.metal&&data[i+1]<deck-.015&&data[i+1]>deck-.143&&
        Math.abs(data[i]-x)<.064&&Math.abs(data[i+2]-z)<.064)tenons++
    }
    assert(tenons>=3)
  }
})

test('never erect a freestanding roof for a suppressed, unrelated or neighbouring seat',()=>{
  for(const reason of ['suppressed','unrelated','neighbour']){
    const tile=slope()
    if(reason==='suppressed')tile.fixtures=[]
    if(reason==='unrelated')tile.fixtures=[{...seat,id:'another/bench'}]
    if(reason==='neighbour')tile.owns=()=>false
    arabianPark(tile,{theme:22,shelter:seat},{arid:true})
    assert.equal(tile.base.n+tile.near.n+tile.shadows.length,0)
  }
})

const centre=[64.728,4.331],id='p0/-123/17/court'
function garden(origin){
  const world={s:1,terrainAt:()=>({biome:'steppe',temperature:.87,moisture:.19}),languageAt:()=>({code:'ar'})}
  const lot={kind:'area',id:id+'/use',tags:{leisure:'park'},p:rect(centre,[1,0],88,92)}
  const box=centerBox(origin,64),fs=[lot]
  for(const [i,u] of [[1,0],[-1,0],[0,1],[0,-1]].entries()){
    fs.push({id:id+'/walk'+i,kind:'line',tags:{highway:'footway'},p:[add(centre,u,42),centre]})
  }
  for(const f of fs)f.box=bounds(f.p)
  const tile={world,fs,seed:1,ids:new Map(fs.map(f=>[f.id,f])),origin,box,fixtures:[],shadows:[],
    owns:p=>inside(p,box),h:p=>65+.031*p[1],base:new Batch(origin),near:new Batch(origin)}
  parkCourt(tile,lot)
  return tile
}

test('one continuous stone star and one planted border leave all four surveyed walks open',()=>{
  const tiles=[garden([0,0]),garden([128,0])]
  const calls=[],roots=new Set()
  const key=p=>p.map(x=>x.toFixed(3)).join()
  for(const tile of tiles){
    const [plan]=tile.gardenCourts
    const {hub,walks}=plan
    assert.equal(plan.cover,'arish')
    assert(hub.r>5&&pavedGarden(tile,centre))
    const trace=[],ctx={}
    for(const method of ['save','restore','beginPath','fill','moveTo','lineTo','rotate','translate']){
      ctx[method]=(...args)=>{
        if(method==='translate')args=add(args,tile.origin)
        assert(args.every(Number.isFinite))
        trace.push([method,...args])
      }
    }
    parkPaving(ctx,plan,tile.origin,(m,...args)=>{assert.equal(m,3);return args.join()},3)
    calls.push(trace)
    for(const {data} of [tile.base.bake(),tile.near.bake()]){
      for(let i=0;i<data.length;i+=STRIDE){
        const p=add(tile.origin,[data[i],data[i+2]])
        assert(dist(p,hub.p)>hub.r+.32)
        for(const w of walks)assert(segDist2(p,w.a,w.b)>(w.half+.58)**2)
        if(data[i+8]===T.hedge&&data[i+1]<tile.h(p)){
          assert(tile.owns(p))
          roots.add(key(p))
        }
      }
    }
  }
  assert.deepEqual(tiles[0].gardenCourts,tiles[1].gardenCourts)
  assert.deepEqual(calls[0],calls[1])
  assert(calls[0].length>90)
  const spans=bedSpans(tiles[0].gardenCourts[0])
  assert(spans.length>20)
  assert.deepEqual(roots,new Set(spans.map(({a,b})=>key(middle(a.p,b.p)))))
})

test('the real coastal seat and its adjacent crossing remain accessible on detail replay',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.08}),land=new Land(world),space=new Space()
  const tile=land.generate(-62985,206883,0,'explore')
  space.add(tile)
  space.add(land.generate(-62986,206883,0,'explore'))
  const root='p0/-151/496/b19zslt0~abbabba/'
  const seat=tile.fixtures.find(f=>f.id===root+'bench'&&f.type==='seat')
  assert(seat)
  const move=(a,b)=>assert(dist(space.move(a,sub(b,a),space.height(a)),b)<.001)
  move(add(seat.p,seat.front,1.72),add(seat.p,seat.front,.86))
  const walks=world.query(centerBox(seat.p,112),19).filter(f=>f.id.startsWith(root+'walk'))
  assert.equal(walks.length,4)
  for(const {p:[a,b]} of walks)move(add(b,sub(a,b),5/dist(a,b)),b)
  assertNearReplay(land,-62985,206883,tile.near)
})
