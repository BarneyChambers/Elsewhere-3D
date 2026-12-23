import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,basis,centerBox,dir,dist,dot,heading,normal,sub,TAU,tileAt,unit} from '../src/geo.js'
import {courtPlan} from '../src/courtyards.js'
import {fountain} from '../src/fountains.js'
import {marketStyle,marketTitle} from '../src/market-style.js'
import {facingStall} from '../src/arabian-market-shades.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {withinReach} from '../src/vicinity.js'
import {localCounter} from '../src/trade.js'

const p=[19636677.102,-9470315.335],y=923.713,u=dir(.661),v=normal(u),q=basis(p,u)
const market=(medina=false,cold=false)=>marketStyle({lang:'ar',frozen:cold},medina,2)
function square(Mesh=Batch){
  return {base:new Mesh(p),near:new Mesh(p),seed:123,fs:[],h:()=>y,
    shadows:[],fixtures:[],lights:[],solids:[],solid(...a){this.solids.push(a)}}
}
function count(tile,t){
  let n=0
  for(const key of ['base','near']){
    const {data}=tile[key].bake()
    for(let i=8;i<data.length;i+=STRIDE)if(data[i]===t)n++
  }
  return n
}

test('shade belongs to one facing pair and clears the sloped aisle, gates and other square furniture',()=>{
  const a={p:q(6,8),type:'stall',row:1,group:1,u,r:3.1}
  const b={...a,p:q(6,-8),row:-1,u:[-u[0],-u[1]]}
  const plan={p,room:18,nodes:[a,b,{p,type:'fountain',r:3.45}]}
  assert.equal(facingStall(plan,a,[]),b)
  assert(!facingStall(plan,b,[]))
  assert(!facingStall(plan,a,[{p:q(10,0)}]))
  assert(!facingStall({...plan,room:10.5},a,[]))
  assert(!facingStall({...plan,nodes:[a,b,{p:q(6,0),r:1.85}]},a,[]))
  for(const medina of [true,false])for(const slope of [.048,.12])for(const cold of [false,true]){
    const tile=square()
    tile.h=k=>y+slope*dot(sub(k,p),v)
    market(medina,cold).shade(tile,plan,a,[])
    if(cold||slope>.1){
      assert.equal(tile.base.n+tile.near.n,0)
      continue
    }
    const {data}=tile.base.bake()
    assert(count(tile,T.cloth)>0)
    for(let i=0;i<data.length;i+=STRIDE){
      const delta=[data[i],data[i+2]]
      assert(Math.hypot(...delta)<plan.room)
      if(data[i+8]===T.cloth)assert(data[i+1]>tile.h(add(p,delta))+3.45)
    }
    assert.equal(tile.solids.length,0)
  }
})

test('the petalled basin retains original tap positions, collisions and artwork on the central plinth',()=>{
  function draw(style,art=false,Mesh=Batch){
    const tile=square(Mesh)
    if(art)tile.fs.push({tags:{tourism:'artwork'},kind:'area',p:[q(.47,.5)]})
    const ring=Array.from({length:24},(_,i)=>add(p,dir(TAU*i/24),2.75))
    fountain(tile,p,{id:'market',p:ring,kind:'area'},null,style?.basin(u))
    return tile
  }
  const plain=draw()
  assert.equal(plain.fixtures.length,5)
  for(const cold of [true,false])for(const old of [true,false]){
    const style=market(old,cold),tile=draw(style),layout=draw(style,false,BatchLayout)
    for(const k of ['solids','fixtures','shadows'])assert.deepEqual(tile[k],plain[k])
    assert.equal(count(tile,T.shopLamp)>0,cold)
    assert(count(tile,T.azulejo)>0)
    for(const k of ['base','near']){
      assert.equal(tile[k].indices.length,layout[k].indices.length)
      assert.equal(tile[k].n,layout[k].n)
      const {data}=tile[k].bake()
      assert(data.every(Number.isFinite))
      for(let i=0;i<data.length;i+=STRIDE){
        if(data[i+1]<y+.66||data[i+8]===T.pool)continue
        assert(data[i+1]<=y+2.22)
        assert(Math.hypot(data[i],data[i+2])<tile.solids[1][5])
      }
    }
  }
  const art=draw(null,true)
  assert.deepEqual(draw(market(),true).base.bake(),art.base.bake())
})

test('spice mounds and copperware follow their Arabic signs while only the medina sells folded cloth',()=>{
  for(const old of [true,false]){
    const style=market(old)
    for(const seller of ['hardware','grocery']){
      const tile=square()
      assert(style.goods(tile,{p,u,seller},y))
      assert(count(tile,T.brass)>0)
      if(seller==='grocery')assert(count(tile,T.plaster)>0)
    }
    assert.equal(style.goods(square(),{p,u,seller:'clothes'},y),old)
    assert(!style.goods(square(),{p,u,seller:'electronics'},y))
  }
})

test('clock squares keep all four dials, the room light and the original central obstacle',()=>{
  const tile=square()
  market().clock(u)(tile,p,y)
  assert.equal(count(tile,T.clock),16)
  assert.deepEqual(tile.solids,[[p,p,y,13.87,null,1.36]])
  assert.deepEqual(tile.lights,[{p,y:y+7.45,kind:'room'}])
  assert(!marketStyle({lang:'en'},false,1).clock)
})

test('the Kafr al-Salam market spans two sectors with eight reachable shops, five water taps and both aisles clear',()=>{
  const seed='Elsewhere',w=new World(seed),land=new Land(w)
  const g=new Game({seed,p,centre:p,town:'كفر السلام',yaw:0},{mode:'explore'})
  const fs=w.query(centerBox(p,181),19),area=fs.find(f=>f.id==='p0/368/-177/b1k9128j~aaabbb/use')
  const plan=courtPlan(area,fs,w.s),stalls=plan.nodes.filter(n=>n.type==='stall')
  const sectors=[...new Set(stalls.map(n=>tileAt(n.p)))].map(k=>{
    const d=land.generate(...k.split(':').map(Number),0)
    g.integrate(d)
    return d
  })
  assert.equal(sectors.length,2)
  const stock=sectors.flatMap(d=>d.containers).filter(c=>c.court&&c.id.startsWith(plan.id))
  assert.equal(stock.length,8)
  let crossings=0
  for(const node of stalls){
    const goods=stock.find(c=>c.id===node.id),front=normal(node.u)
    const title=marketTitle('ar',node.seller,goods.name)
    const d=sectors.find(d=>d.key===tileAt(node.p))
    assert(/\p{Script=Arabic}/u.test(title)&&d.labels.some(l=>l.style?.rtl&&l.text===title))
    g.p=add(goods.p,front,-1.43)
    g.y=g.space.height(g.p);g.camYaw=heading(front)
    g.updateContext()
    assert.equal(g.prompt?.item,goods)
    assert.equal(localCounter(g),goods)
    assert(withinReach(g,goods)&&!g.space.solid(g.p,g.y,.32,1.84))
    const peer=facingStall(plan,node,[])
    if(!peer)continue
    crossings++
    const span=dist(node.p,peer.p)
    for(let i=2.22;i<span-2.22;i+=.405){
      const a=add(node.p,front,-i)
      assert(!g.space.solid(a,g.space.height(a),.32,1.84))
    }
  }
  assert.equal(crossings,2)
  const taps=sectors.flatMap(d=>d.fixtures).filter(f=>f.type==='water'&&f.id.startsWith(plan.id))
  assert.equal(taps.length,5)
  for(const tap of taps){
    const front=unit(sub(plan.p,tap.p))
    g.p=add(tap.p,front,-1.727)
    g.y=g.space.height(g.p);g.camYaw=heading(front)
    g.pitch=Math.atan2(g.y+1.23-tap.y-.08,1.727)
    g.updateContext()
    assert(!g.space.solid(g.p,g.y,.32,1.84))
    assert.equal(g.prompt?.item,tap)
  }
})
