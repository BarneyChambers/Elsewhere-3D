import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {add,centerBox,dist,hash,heading,inShape,middle,normal,rect,sub,tile,unit} from '../src/geo.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {roofPlan,skyline} from '../src/roofline.js'
import {roofBays,worksPlan,worksRoof} from '../src/roof-works.js'
import {roofClear,roofHeight} from '../src/roof-height.js'
import {withinReach,vicinity} from '../src/vicinity.js'

const origin=[-3721083.3,8773124.6]
const world=new World('Hollow-18PWFT0'),land=new Land(world)
const buildings=world.query(centerBox(origin,980),17).filter(f=>f.kind==='area'&&f.tags.building)
const works=buildings.map(f=>[f,roofPlan(f)]).filter(([,a])=>a.utility)
  .sort((a,b)=>dist(a[1].utility.p,origin)-dist(b[1].utility.p,origin))
const game=p=>new Game({seed:world.seed,town:'Wrenwall',centre:p,p,yaw:0},{mode:'explore',testKit:false})

test('rooftop equipment fits the actual footprint and its height matches the distant skyline',()=>{
  const kinds=new Set()
  for(const [f,plan] of works){
    const t=plan.utility
    if(kinds.has(t.type))continue
    kinds.add(t.type)
    const points=[],indices=[]
    skyline(plan,0,t.p,(...p)=>points.push(p)-1,indices)
    assert(points.every(p=>p.every(Number.isFinite)))
    assert(indices.every(i=>i>=0&&i<points.length))
    assert.equal(indices.length%3,0)
    const top=Math.max(...points.map(p=>p[1]))
    assert.equal(top,t.apex)
    const mock={base:new Batch(t.p),near:new Batch(t.p),outlets:[]}
    worksRoof(mock,t,0)
    let local=-Infinity
    for(const b of [mock.base,mock.near]){
      assert(b.data.every(Number.isFinite))
      for(let i=0;i<b.n*10;i+=10){
        assert(inShape(add(t.p,[b.data[i],b.data[i+2]]),f),t.type)
        local=Math.max(local,b.data[i+1])
      }
    }
    assert(Math.abs(local-top)<.13,t.type)
    assert.equal(mock.outlets.length,Number(t.type==='stack'))
  }
  assert.deepEqual([...kinds].sort(),['mast','northlight','plant','stack','tank'])
})

test('north lights keep the 486 mm curb, roof pitches and walking surface across the skyline fade',()=>{
  const top=179.617,p=add(origin,[17,-23])
  for(const [building,u,clearance] of [
    ['industrial',[.6,.8],6.45],['warehouse',[0,1],10.1],['industrial',[-.8,.6],15.49]
  ]){
    const t=worksPlan({id:building+'/1',tags:{building}},p,u,clearance)
    assert.equal(t.type,'northlight')
    const base=new Batch(origin),near=new Batch(origin)
    worksRoof({base,near},t,top)
    // The panorama omits the metal ridge caps. Expand its actual indices,
    // including reused corners and a nonzero offset into the sector mesh.
    const key=(x,y,z)=>[x,y,z].map(Math.fround).join('/')
    const ids=new Map(),points=new Map(),indices=[]
    skyline({utility:t},top,origin,(x,y,z)=>{
      const k=key(x,y,z)
      if(!ids.has(k)){ids.set(k,ids.size*2+7);points.set(ids.get(k),k)}
      return ids.get(k)
    },indices)
    const {data}=base
    const street=base.indices.filter(i=>data[i*STRIDE+8]!==T.metal)
    assert.equal(indices.length,18*t.count+24)
    const corner=i=>key(...data.subarray(i*STRIDE,i*STRIDE+3))
    assert.deepEqual(indices.map(i=>points.get(i)),street.map(corner))
    const curb=street.filter(i=>data[i*STRIDE+8]===T.slab).map(corner)
    const ends=rect(p,t.u,t.half*2,t.depth).flatMap(([x,z])=>
      [top,top+.486].map(y=>key(x-origin[0],y,z-origin[1])))
    assert.deepEqual(new Set(curb),new Set(ends))
    const room={p:rect(p,t.u,t.half*2+6,t.depth+6),top,roof:{...t,shape:t.type}}
    roofBays(t,(a,b,l,h,c,d)=>{
      const eave=middle(a,b),ridge=middle(l,h),glass=middle(ridge,middle(c,d))
      assert(Math.abs(roofHeight(room,eave)-top-.486)<1e-6)
      assert(Math.abs(roofHeight(room,ridge)-top-t.apex)<1e-6)
      assert(roofClear(room,middle(eave,ridge))&&!roofClear(room,glass))
    })
  }
})

test('roof felt follows a turned wall even on a roof with a courtyard',()=>{
  const b=new Batch(),u=[.6,.8],v=normal(u),q=(x,d)=>add(add(origin,u,x),v,d)
  const ring=(a,r)=>[q(a,a),q(r,a),q(r,r),q(a,r)]
  b.poly(ring(0,10),0,1,T.tarRoof,[ring(3,6)],2,u)
  for(const [i,x,y] of [[0,0,0],[1,5,0],[3,0,5],[4,1.5,1.5]]){
    assert(Math.abs(b.data[i*10+6]-x)<1e-6)
    assert(Math.abs(b.data[i*10+7]-y)<1e-6)
  }
})

test('four roof types lead to working services outside their own wall',()=>{
  const seen=new Set(),tiles=new Map()
  for(const [f,plan] of works){
    const {p,type}=plan.utility
    if(seen.has(type)||type==='plant')continue
    const key=p.map(tile).join()
    if(!tiles.has(key))tiles.set(key,land.generate(...p.map(tile),0))
    const d=tiles.get(key),r=d.rooms.find(a=>a.id===f.id)
    if(!r?.service)continue
    const a=[...d.fixtures,...d.containers].find(a=>a.id===f.id+'/utility')
    const g=game(p),out=a.out||unit(sub(a.p,p))
    g.integrate(d)
    g.bag={boots:1,ruck:1,empty:1,water:1,herbs:3,beans:2,rice:1,dirty:1,coins:3}
    g.charge=27;g.equip={feet:'boots',back:'ruck'};g.reindex()
    function approach(distance){
      g.p=add(a.p,out,distance);g.y=g.space.height(g.p)
      g.room=g.space.room(g.p,g.y)
      g.camYaw=g.yaw=heading(sub(a.p,g.p))
      g.updateContext()
    }
    approach(1.13)
    if(g.prompt?.item?.id!==a.id)continue
    assert(!g.room)
    assert(!g.space.solid(g.p,g.y))
    let panel
    g.onPanel=(id,o)=>{panel=[id,o.group]}
    g.interact()
    if(type==='stack'){
      assert.deepEqual(panel,['craft','Cooking'])
      assert(g.atFire)
      g.craft('stew')
      assert.equal(g.bag.stew,2)
    }else if(type==='tank'){
      assert.equal(g.bag.water,2)
      assert(!g.bag.empty)
    }else if(type==='northlight'){
      assert(g.interaction)
      assert(withinReach(g,a))
    }else assert.equal(g.charge,100)
    approach(-1.212)
    assert.equal(g.room?.id,r.id)
    assert.notEqual(g.prompt?.item?.id,a.id)
    assert(!g.hob)
    assert(!vicinity(g).some(s=>s.f.id===a.id))
    seen.add(type)
  }
  assert.equal(seen.size,4)
})

test('search real dispatch cargo from the unloading end and never through the container sides',()=>{
  const focus=[-3721171,8772610],x=tile(focus[0]),z=tile(focus[1]),g=game(focus)
  for(let i=x-1;i<=x+1;i++)for(let j=z-2;j<=z;j++)g.integrate(land.generate(i,j,0))
  const ids=new Set(),companies=new Set(),stock=new Set()
  let opened=0
  for(const d of g.space.sectors.values())for(const f of d.containers){
    if(!f.id.includes('/yard/'))continue
    assert(!ids.has(f.id));ids.add(f.id)
    if(f.stock){stock.add(f.stock);continue}
    const [id,wall]=f.id.split('/yard/'),i=Number(wall.split('/')[0])
    const ps=buildings.find(b=>b.id===id).p,u=unit(sub(ps[(i+1)%ps.length],ps[i])),v=normal(u)
    const spot=(x,z)=>add(add(f.p,u,x),v,z)
    companies.add(f.company)
    g.p=spot(1.14,0);g.y=g.space.height(g.p);g.camYaw=g.yaw=heading(sub(f.p,g.p))
    g.room=null;g.updateContext()
    assert(!g.space.solid(g.p,g.y))
    assert.equal(g.prompt?.item?.id,f.id)
    assert(vicinity(g).some(s=>s.f.id===f.id&&Object.keys(s.bag).length))
    if(hash(f.id,d.seed)&4){
      opened++
      assert.equal(g.space.cast(spot(6,0),g.y+.89,spot(.87,0),g.y+.89,.34,f.id),1)
      for(const sign of [-1,1]){
        g.p=spot(.1,sign*1.858)
        assert(!withinReach(g,f))
      }
    }
  }
  assert(opened>=4)
  assert(companies.size>=5)
  assert.deepEqual([...stock].sort(),['drums','lumber','reels','skids'])
})
