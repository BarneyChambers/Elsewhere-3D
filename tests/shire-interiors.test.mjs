import assert from 'node:assert/strict'
import test from 'node:test'
import {basis,dir,dot,normal,polygon,rect} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {needsApproach,walkingGrid} from '../src/floor-space.js'
import {floorSpace,overlap} from '../src/interior-space.js'
import {upstairsUse} from '../src/floor-plans.js'
import {planRoom,roomBatch,roomStock,roomWalls,upperRoom} from '../src/interior.js'
import {fitStairs} from '../src/stairs.js'
import {roofPlan} from '../src/roofline.js'
import {drawShireRoof} from '../src/shire-roofs.js'
import {shireLining,shireHeadroom} from '../src/shire-interiors-vault.js'
import {shireHearth} from '../src/shire-interiors-hearth.js'
import {shireFitting} from '../src/shire-interiors.js'
import {fittingFrame} from '../src/fitting-tools.js'

const origin=[3871843.391,-1691124.536]
const style={trim:0x472f28,wood:0x825643,wall:0xd5bd95,c:0xbfaa8b,ink:0x294a40,
  cabinets:0x657955,spot:0xb98a41,counter:0xc7a886,fabric:0x833c34,print:1}

function shell(business='house',i=0,w=13.64,d=10.12){
  const u=dir(.417+i*.769),q=basis(origin,u),y=43.654
  const p=rect(origin,u,w,d),store=business!=='house'
  const entry={u,p:q(0,-d/2),out:normal(u).map(k=>-k),w,wall:0}
  const f=polygon('village/'+business+'/'+i,p,{building:store?'retail':'house',
    'elsewhere:village':'english','roof:shape':'gabled','roof:material':i%2?'stone':'thatch',
    'roof:height':String(d*.505)})
  const room={id:f.id,p,box:f.box,y,top:y+3.42,door:entry.p,u,shire:true,business,store,
    type:store?business==='florist'?'garden':'food':'home',name:business}
  room.walls=roomWalls(f)
  const b=store?.591:.855,h=store?1.756:1.427
  room.walls[0].holes=[
    {x:w*.245,w:1.46,b,h,panes:3,retail:store},
    {x:w/2,w:store?1.83:1.42,b:0,h:2.37,door:true},
    {x:w*.755,w:1.39,b,h,panes:2,retail:store}]
  return {room,entry,f,q}
}

function arrange({room,entry,f},stacks=false){
  const tile={seed:772,fixtures:[],containers:[],colliders:[],
    obstacle(...args){this.colliders.push(args)},
    loot(id,p,y,kind,name,room,details){this.containers.push({id,p,y,kind,name,room,...details})}}
  const plan=roofPlan(f)
  if(stacks)room.flueTargets=plan.shire.flues.map(s=>s.p)
  if(room.shire&&!room.store&&!room.stairs)room.shireVault=true
  const grid=planRoom(tile,f,room,entry,room.walls)
  if(stacks||room.shireVault)drawShireRoof({base:new Batch(origin),near:new Batch(origin)},
    plan,room.top,style,room,()=>{})
  return {tile,room,grid,plan}
}

function valid(mesh){
  assert(mesh.indices.length>0&&mesh.indices.length%3===0)
  assert(mesh.indices.every(i=>i>=0&&i<mesh.data.length/STRIDE))
  assert(mesh.data.every(Number.isFinite))
}
function has(mesh,skin){
  for(let i=8;i<mesh.data.length;i+=STRIDE)if(mesh.data[i]===skin)return true
  return false
}

test('the permanent lime liner has no unpaired edges except the four outside wall plates',()=>{
  for(let i=0;i<4;i++){
    const {room,f}=shell('house',i,10.19,7.31)
    room.roof=roofPlan(f).shire.form
    room.finish={shire:'home'}
    room.shireVault=true
    const a=new Batch(origin),b=new BatchLayout(origin)
    shireLining(a,room)
    shireLining(b,structuredClone(room))
    assert.equal(a.n,b.n)
    assert.equal(a.indices.length,b.indices.length)
    const mesh=a.bake(),edges=new Map()
    valid(mesh)
    const point=n=>Array.from(mesh.data.subarray(n*STRIDE,n*STRIDE+3))
    const key=p=>p.map(c=>Math.round(c*10000)).join(',')
    for(let j=0;j<mesh.indices.length;j+=3)for(let k=0;k<3;k++){
      const start=point(mesh.indices[j+k]),end=point(mesh.indices[j+(k+1)%3])
      const id=[key(start),key(end)].sort().join('/')
      if(edges.has(id))edges.delete(id)
      else edges.set(id,[start,end])
    }
    assert.equal(edges.size,4)
    for(const edge of edges.values())for(const [x,y,z] of edge){
      assert(Math.abs(y-room.y-2.908)<.0001)
      assert(room.p.some(p=>Math.hypot(x-p[0]+origin[0],z-p[1]+origin[1])<.00001))
    }
    assert(shireHeadroom(room,origin)>3.9)
    const inside={...room,zones:[{p:origin,u:room.u,w:2.47,d:2.31,door:origin}]}
    const c=new Batch(origin)
    shireLining(c,inside)
    assert(c.n>=a.n+24,'the enclosed suite has a two-sided lid')
    const fallback={...inside,subdivision:{}},closed=new Batch(origin)
    shireLining(closed,fallback)
    assert.equal(fallback.shireVault,false)
    assert.equal(closed.indices.length,6)
  }
})

test('a cooking hearth needs a real flue, a solid pier, a free approach and the full height of its breast',()=>{
  for(const windows of [false,true]){
    const {room,entry,q}=shell()
    room.street={p:entry.p,u:entry.u}
    room.fittings=[]
    room.flueTargets=[q(6.31,0)]
    if(windows)room.walls[1].holes=[{x:5.06,w:8.41,b:.77,h:1.53}]
    const grid=walkingGrid(room,q(0,-4.19))
    const site=floorSpace(room,entry,grid)
    const stove=shireHearth(site)
    if(windows){
      assert(!stove)
      assert.equal(site.pieces.length,0)
    }else{
      assert.equal(stove.wall,1)
      assert.equal(stove.type,'hearth')
      assert.equal(stove.h,site.ceiling)
      assert(stove.plate>.6&&stove.plate<.94)
      assert(grid.approach(stove))
      const m=new Batch(stove.p)
      assert(shireFitting(fittingFrame(m,stove,room.y),stove,room,style,0,false))
      valid(m.bake())
    }
  }
})

test('the occupied cottage keeps genuine kitchen, sleep and water controls beneath the oak trusses',()=>{
  let ranges=0
  for(let i=0;i<8;i++){
    const {room,tile,grid,plan}=arrange(shell('house',i),true)
    assert.equal(room.flueTargets,undefined)
    assert.equal(room.finish.shire,'home')
    assert(room.shireVault)
    assert(tile.fixtures.some(f=>f.type==='bed')&&tile.fixtures.some(f=>f.type==='water'))
    assert(grid.walk(room.fittings,room.pockets))
    const hearths=room.fittings.filter(f=>f.type==='hearth')
    assert(hearths.length<=1)
    for(const f of hearths){
      assert(plan.shire.flues.some(s=>Math.hypot(s.p[0]-f.p[0],s.p[1]-f.p[1])<=2.11))
      ranges++
      const hob=tile.fixtures.find(t=>t.type==='stove'&&t.hearth&&t.p===f.p)
      assert(hob&&Math.abs(hob.y-room.y-f.plate)<.00001&&grid.approach(f))
      assert(room.fittings.every(g=>g===f||!overlap(g,f,-.001)))
      assert(tile.colliders.some(([p,,,,,h])=>f.p===p&&h===f.h))
    }
    if(i===0){
      const before=structuredClone(room),installed=[]
      const live=roomBatch(room,false,undefined,0,undefined,{installed})
      valid(live)
      assert(installed.some(c=>c.selector==='installed.beam'))
      assert.deepEqual(room,before)
      assert.deepEqual(roomBatch(structuredClone(room)),live)
      assert(roomBatch(room,false,undefined,0,undefined,{coarse:true}).indices.length<live.indices.length)
    }
  }
  assert(ranges>0,'an unobstructed chimney pier should take a cooking range')
})

test('the five village trades keep their saved shelves and accessible shop layout, with individual stock and lighting',()=>{
  for(const [business,kind] of [['pub','pub'],['cafe','coffee'],['bakery','bakery'],
    ['florist','florist'],['convenience','grocery']]){
    const {room,tile,grid}=arrange(shell(business))
    const generic=shell(business)
    delete generic.room.shire
    const old=arrange(generic)
    assert.equal(old.room.finish.shire,undefined)
    assert.deepEqual(tile.colliders,old.tile.colliders)
    assert.deepEqual(tile.containers,old.tile.containers)
    assert.deepEqual(tile.fixtures,old.tile.fixtures)
    assert.equal(room.finish.shire,kind)
    assert.equal(room.finish.cold,false)
    assert(room.switch&&room.luminaires.length)
    assert(grid.walk(room.fittings,room.pockets))
    for(const f of room.fittings)if(needsApproach(f))assert(grid.approach(f),business+' '+f.type)
    const front=room.fittings.find(f=>f.counter)
    const key=room.id+'/shelf'
    assert.equal(room.stockKeys[front.stock],key)
    assert(tile.containers.some(t=>t.id===key&&t.counter))
    const full=roomStock(room,{}),empty=roomStock(room,{[key]:{}},full)
    assert.equal(empty[front.stock],2)
    assert.equal(empty.filter(Boolean).length,1)
    assert.equal(full[front.stock],0)
    const draw=(state,power)=>roomBatch(room,false,undefined,0,state,power)
    const a=draw(full),b=draw(empty),c=draw(full,{coarse:true}),off=draw(full,{outage:true})
    valid(a);valid(b);valid(c)
    assert(a.indices.length>b.indices.length,business+' stock')
    assert(a.indices.length>c.indices.length,business+' detail')
    assert(has(a,T.light)&&!has(off,T.light),business+' lights')
    assert(a.indices.length<65000*3&&c.indices.length<10500*3,business+' budget')
    assert.equal(upstairsUse(room,1),null)
  }
})

test('the publican’s upstairs rooms keep their domestic plan and a real staircase',()=>{
  const base=shell('pub',2)
  const {room,entry,f}=base
  room.top=room.y+6.84
  const stairs=room.stairs=fitStairs(f,entry,room.y,2,3.42,772,null,'pub')
  assert(stairs)
  Object.assign(stairs,{windows:[[],[]],wall:0,out:entry.out})
  arrange(base,true)
  const flat=upperRoom(room,1)
  assert.equal(flat.type,'home')
  assert.equal(flat.business,'apartment')
  assert.equal(flat.finish.shire,'home')
  assert.equal(flat.store,false)
  assert(!flat.shireVault&&!flat.workplace)
  assert(flat.fixtures.some(f=>f.type==='bed'))
  assert(!flat.fittings.some(f=>f.counter||f.plate))
  valid(roomBatch(flat))
})

test('all bespoke merchandise sits inside its existing interaction footprint at both detail levels',()=>{
  const samples=[
    ['pub','counter',2.28,.82,1.056],['pub','counter',1.38,.656,.943],
    ['pub','barstool',.593,.577,.92],['pub','shelf',1.462,.468,1.873],
    ['coffee','displayCase',1.92,.79,1.29],['bakery','displayCase',1.92,.79,1.29],
    ['florist','planter',1.782,.892,.874],['florist','till',1.52,.83,.98],
    ['grocery','market',1.563,.757,1.517],['grocery','till',1.52,.83,.98]
  ]
  for(const [kind,type,w,d,h] of samples)for(const coarse of [false,true]){
    const f={type,w,d,h,p:origin,u:dir(.461),stock:0,seat:.713}
    const room={finish:{shire:kind},workplace:{kind},salt:347,fittings:[f]}
    const m=new Batch(origin)
    assert(shireFitting(fittingFrame(m,f,0),f,room,style,0,coarse))
    const mesh=m.bake(),v=normal(f.u)
    valid(mesh)
    for(let j=0;j<mesh.data.length;j+=STRIDE){
      const p=[mesh.data[j],mesh.data[j+2]]
      assert(Math.abs(dot(p,f.u))<=w/2+.006&&Math.abs(dot(p,v))<=d/2+.006,kind+' '+type)
    }
  }
})
