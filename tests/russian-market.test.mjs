import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {courtPlan} from '../src/courtyards.js'
import {Game} from '../src/game.js'
import {add,centerBox,heading,normal,random,tileAt} from '../src/geo.js'
import {offeredChoice} from '../src/interaction-choice.js'
import {marketStyle,marketTitle} from '../src/market-style.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {Land} from '../src/tiles.js'
import {localCounter} from '../src/trade.js'
import {withinReach} from '../src/vicinity.js'

const seed='Salt-1XQQGTC',p=[0,0]
const sellers={
  grocery:['Sun orchard','ОВОЩИ И ФРУКТЫ'],bakery:['Daily bread','ХЛЕБ'],florist:['Wild stems','ЦВЕТЫ'],
  books:['Paper moon','КНИГИ'],clothes:['Second wind','ОДЕЖДА'],electronics:['Radio days','ЭЛЕКТРОНИКА'],
  hardware:['Copper & oak','ХОЗТОВАРЫ'],coffee:['Night owl','КОФЕ']
}

function model(draw){
  const make=C=>{
    const t={base:new C(),near:new C(),labels:[],lights:[],solids:[],h:([x,z])=>.094*x-.098*z,
      label(...args){this.labels.push(args)},solid(...args){this.solids.push(args)}}
    draw(t)
    return t
  }
  const t=make(Batch),layout=make(BatchLayout)
  for(const kind of ['base','near']){
    const batch=t[kind],{data,indices}=batch.bake()
    assert(data.every(Number.isFinite)&&indices.every(i=>i<batch.n))
    assert.equal(layout[kind].n,batch.n)
    assert.equal(layout[kind].indices.length,indices.length)
  }
  return t
}

test('four kiosk roofs fit the allotted circle and leave a clear aisle under the uphill sign',()=>{
  const styles=new Set()
  for(let theme=0;theme<4;theme++){
    const style=marketStyle({lang:'ru'},false,theme)
    const node={p,u:[1,0],seller:'books'},c=0x31546d
    const t=model(tile=>{
      style.canopy(tile,node,0,c,1)
      style.header(tile,node,0,c,'КНИГИ')
      style.panel(tile,node,0,c)
    })
    assert.equal(t.labels.length,1)
    assert.equal(t.labels[0][5],'КНИГИ')
    assert(!t.solids.length&&!t.lights.length)
    assert(t.base.n<440&&t.near.n<540)
    const seams=new Set()
    for(const batch of [t.base,t.near]){
      const {data}=batch.bake()
      for(let k=0;k<data.length;k+=STRIDE){
        const [x,y,z]=data.slice(k,k+3)
        assert(Math.hypot(x,z)<3.1)
        if(y<1)assert(z<-1.37&&z> -1.45&&y<.865)
        else assert(y-t.h([x,z])>1.96&&y<3.86)
        if(data[k+8]===T.seam)seams.add(x)
      }
    }
    styles.add(seams.size)
  }
  assert.equal(styles.size,4)
  assert.equal(marketStyle({lang:'en'},false,2).canopy,undefined)
  assert.equal(marketTitle('en','books','Paper moon'),'PAPER MOON')
})

test('all eight trade emblems differ on the same painted counter',()=>{
  const style=marketStyle({lang:'ru'},false,1),marks=new Set()
  for(const seller of Object.keys(sellers)){
    const t=model(tile=>style.panel(tile,{p,u:[1,0],seller},0,0x5d8053))
    const {data}=t.near.bake(),mark=[]
    for(let k=0;k<data.length;k+=STRIDE)if(data[k+2]<-1.426)mark.push(data[k],data[k+1])
    assert(mark.length>0)
    marks.add(mark.join(','))
  }
  assert.equal(marks.size,8)
})

test('samovars and hand tools sit on the existing counter and keep the festoon random sequence',()=>{
  const style=marketStyle({lang:'ru'},false,0)
  for(const seller of Object.keys(sellers)){
    const special=seller==='coffee'||seller==='hardware'
    const t=model(tile=>{
      const r=random(792),original=random(792)
      assert.equal(style.goods(tile,{p,u:[1,0],seller},.973,r,0xc24127),special)
      if(special)for(let j=0;j<5;j++)original(.22,.433)
      assert.equal(r(),original())
    })
    assert(!t.base.n&&!t.labels.length&&!t.solids.length)
    if(!special){assert(!t.near.n);continue}
    assert(t.near.n>0&&t.near.n<800)
    const {data}=t.near.bake()
    let foot=Infinity,top=0
    for(let k=0;k<data.length;k+=STRIDE){
      const [x,y,z]=data.slice(k,k+3)
      assert(Math.abs(x)<1.915&&Math.abs(z+.986)<.4455)
      assert.notEqual(data[k+8],T.paper)
      foot=Math.min(foot,y);top=Math.max(top,y)
    }
    assert(Math.abs(foot-.973)<1e-6&&top>1.42&&top<1.82)
  }
})

test('clock faces, bell and flower jets stay in their respective basins with the existing light and impact height',()=>{
  const u=[.6,.8],style=marketStyle({lang:'ru'},false,2)
  const tower=model(t=>style.clock(u)(t,p,0)),bowl=model(t=>style.basin(u)(t,p,0,2.75))
  assert.deepEqual(tower.lights,[{p,y:7.45,kind:'room'}])
  assert.deepEqual(tower.solids,[[p,p,0,13.87,null,1.36]])
  assert(!bowl.lights.length&&!bowl.solids.length)
  let faces=0,jets=0
  for(const t of [tower,bowl])for(const batch of [t.base,t.near]){
    const {data}=batch.bake()
    for(let k=0;k<data.length;k+=STRIDE){
      const r=Math.hypot(data[k],data[k+2]),h=data[k+1],tex=data[k+8]
      if(t===tower){
        assert(h<=13.87&&r<2.35)
        if(tex===T.clock)faces++
      }else{
        assert(h+.493<2.22&&r<(tex===T.pool?2.12:2.75*.48))
        if(tex===T.pool)jets++
      }
    }
  }
  assert.equal(faces,16)
  assert(jets>0)
})

function visitSquare(p,id,town,lang,count){
  const world=new World(seed),land=new Land(world)
  const fs=world.query(centerBox(p,181),19),f=fs.find(a=>a.id===id)
  const plan=courtPlan(f,fs,world.s),stalls=plan.nodes.filter(o=>o.type==='stall')
  const g=new Game({seed,p,centre:p,town,yaw:0},{mode:'explore'})
  const sectors=new Map()
  for(const node of plan.nodes){
    const key=tileAt(node.p)
    if(sectors.has(key))continue
    const data=land.generate(...key.split(':').map(Number),0,'explore')
    sectors.set(key,data)
    g.integrate(data)
  }
  assert.equal(stalls.length,count)
  assert.equal(new Set(stalls.map(n=>n.seller)).size,8)
  for(const node of stalls){
    const sector=sectors.get(tileAt(node.p)),stock=sector.containers.find(c=>c.id===node.id)
    const [name,ru]=sellers[node.seller],title=marketTitle(lang,node.seller,name)
    if(lang==='ru')assert.equal(title,ru)
    else assert.match(title,/^\p{Script=Han}+$/u)
    assert(sector.labels.some(l=>l.text===title),title)
    assert(!sector.labels.some(l=>l.text===name.toUpperCase()))
    assert(stock.court&&stock.counter&&stock.name===name&&stock.place===node.seller)
    if(lang==='ru'&&['hardware','coffee'].includes(node.seller)){
      const tex=node.seller==='coffee'?T.porcelain:T.wood
      const {data}=sector.near
      const x=stock.p[0]-sector.origin[0],z=stock.p[1]-sector.origin[1]
      let found=false
      for(let k=0;k<data.length;k+=STRIDE){
        if(data[k+8]!==tex||data[k+1]<stock.y||data[k+1]>stock.y+.824)continue
        if(Math.hypot(data[k]-x,data[k+2]-z)<1.52){found=true;break}
      }
      assert(found,node.seller)
    }
    const front=normal(node.u)
    g.p=add(stock.p,front,-1.43)
    g.y=g.space.height(g.p);g.camYaw=heading(front);g.pitch=.147
    assert(!g.space.solid(g.p,g.y,.32,1.84))
    assert(!g.space.solid(node.p,g.space.height(node.p),.33))
    g.updateContext()
    assert.equal(offeredChoice(g)?.item,stock)
    // Aim at the actual lid on a grade, even when the default view points above it.
    g.pitch=Math.atan2(g.y+1.23-stock.y,1.43)
    g.updateContext()
    assert.equal(g.prompt?.item,stock)
    assert(withinReach(g,stock)&&localCounter(g)===stock)
    assert(Object.keys(g.peekLoot(stock)).length)
  }
  const centre=sectors.get(tileAt(plan.p))
  assert(centre.fixtures.some(t=>t.type==='water'&&t.id.startsWith(plan.id)))
  if(lang==='ru'){
    assert(sectors.size>1)
    assert.deepEqual(land.generate(...centre.key.split(':').map(Number),0,'explore','near'),centre.near)
  }
}

test('the clock square keeps ten playable counters and Cyrillic lettering across sector edges',()=>{
  visitSquare([18579502.92,8961761.37],'p1/1183/571/b1t4jjlo~baaa/use','Липовский','ru',10)
})

test('wharf merchants use Chinese signs and keep their stock names and offers on a slope',()=>{
  visitSquare([-14991782.3,5904492.97],'p1/-955/376/bynsco9~bbababbab/use','顺岗','zh',8)
})
