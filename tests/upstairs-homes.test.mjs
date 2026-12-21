import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {studyParcel} from '../Elsewhere/tools/fabric-lab.mjs'
import {construct} from '../tools/architecture-study.mjs'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,basis,dir,dist,dot,heading,intersection,normal,rect,sub,tile} from '../src/geo.js'
import {approaches,onStair} from '../src/stair-frame.js'
import {pocketPull} from '../src/pocket-doors.js'
import {walkingGrid} from '../src/floor-space.js'
import {overlap} from '../src/interior-space.js'
import {Batch,T} from '../src/mesh.js'
import {dressFurniture,placeFind} from '../src/interior-props.js'
import {chairFrame} from '../src/fitted-seats.js'
import {roomBatch,upperRoom} from '../src/interior.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {advance,aimAt} from './fixture.mjs'

const start={seed:'Halcyon',p:[2216073,-9039200],yaw:0,town:'Ponte del Bosco'}
const sector=new Land(new World(start.seed)).generate(...start.p.map(tile),0)
const shop=sector.rooms.find(r=>r.name==='182 Viale del Parco')

function drawers(room,f){
  const front={p:add(f.p,normal(f.u),f.d),u:f.u,w:f.w,d:f.d}
  for(const other of room.fittings)if(other!==f)
    assert(!overlap(front,other,.01),room.id+' drawers behind '+other.type)
  const grid=walkingGrid(room,room.door)
  assert(grid.walk(room.fittings))
  for(const side of [-1,1])assert(grid.approach(f,side*f.w*.25),room.id+' unreachable handle')
}

function privacy(room,f){
  const zone=room.zones.find(z=>z.role==='bathroom')
  const panel=room.pockets.find(p=>p.role==='bathroom')
  assert(dist(panel.p,zone.door)<.001)
  assert(room.finish.fields.some(z=>z.role==='bathroom'))
  const grid=walkingGrid(room,room.door)
  assert(grid.walk(room.fittings))
  assert(grid.approach(f,f.w*.25))
  for(const sign of [-1,1]){
    const entrance=add(panel.p,panel.out,sign*.68)
    assert(grid.approach({...panel,entrance}),room.id+' inaccessible door')
  }
  // Ignore the leaf. Even when open, solid walls must interrupt the view.
  const bowl=basis(f.p,f.u)(-f.w*.245,.096)
  const walls=room.fittings.filter(v=>v.type==='partition').map(v=>rect(v.p,v.u,v.w,v.d))
  const from=[room.door,...approaches(room.stairs)]
  for(const v of room.fixtures)if(v.type==='seat')from.push(v.p)
  for(const v of room.fittings)if(v.hob!=null)
    for(const x of [v.hob,v.sink])from.push(basis(v.p,v.u)(x,v.d/2+.5))
  for(const p of from)assert(walls.some(r=>r.some((a,i)=>intersection(p,bowl,a,r[(i+1)%4]))),room.id+' exposed WC')
}

test('the two homes above the shop have real privacy, usable furniture and one meal facing the aisle',()=>{
  for(const level of [1,2]){
    const room=upperRoom(shop,level)
    privacy(room,room.fittings.find(f=>f.basin))
    const motion=[],installed=[]
    const near=roomBatch(room,false,null,0,null,{motion,installed})
    const far=roomBatch(room,false,null,0,null,{coarse:true})
    assert(near.indices.length/3<14000&&far.indices.length/3<3700)
    assert(near.data.every(Number.isFinite)&&far.data.every(Number.isFinite))
    assert(installed.some(o=>o.selector==='installed.toilet'))
    assert(motion.some(v=>v.f.role==='bathroom'))
    if(level===1){
      const [chair,...rest]=room.fixtures.filter(f=>f.place==='table')
      const toast=room.containers.find(f=>f.pickup==='toast')
      assert.equal(rest.length,0)
      assert(dot(sub(toast.p,chair.p),chair.front)>.4)
      assert(Math.abs(dot(sub(toast.p,chair.p),normal(chair.front)))<.07)
      assert(roomBatch(room,true).indices.length<near.indices.length)
    }else{
      assert(room.fittings.some(f=>f.type==='sofa'))
      drawers(room,room.fittings.find(f=>f.type==='wardrobe'))
    }
  }
})

test('only reachable chairs get a place setting and a bare worktop keeps its toast',()=>{
  for(const chairMask of [0,1,2,4,8,9]){
    const f={type:'table',p:[2,5],u:dir(.758),w:1.83,d:1.826,chairSlots:4,chairMask,
      chairs:chairMask===9?2:chairMask?1:0}
    const room={type:'home',id:'kitchen',y:0,salt:41,fittings:[f]},m=new Batch(),mats=[]
    let toast
    placeFind({loot:(_,p)=>{toast=p}},room,'meal')
    const flat=m.flat.bind(m)
    m.flat=(p,u,y,w,d,c,t,...rest)=>{
      if(t===T.knit)mats.push({p,u})
      flat(p,u,y,w,d,c,t,...rest)
    }
    dressFurniture(m,room,{scene:'meal',ink:0x556677,spot:0xa05555})
    assert.equal(mats.length,f.chairs)
    assert(toast&&(!mats.length||dist(toast,mats[0].p)<.05))
    for(let i=0;i<4;i++)if(chairMask&(1<<i)){
      const {x,z,hand}=chairFrame(f,i),p=basis(f.p,f.u)(x,z)
      assert(mats.some(mat=>dist(mat.p,p)<.53&&dot(mat.u,f.u)*hand>.99))
    }
  }
})

function smallHouse(seed){
  const parcel=studyParcel(seed,{use:'house',width:8.7,depth:7.7,levels:3,
    u:dir(seed*.672),origin:[51813.877,-317723.069]})
  return construct(parcel).room
}

test('a washroom must leave existing fridge deposits accessible on both upper floors',()=>{
  // These kitchens lost their fridge when an enclosure claimed its space first.
  const floors=[[114,1],[185,1],[209,1],[209,2],[409,1],[410,1],[598,1],[728,2],[779,1],[1068,1]]
  for(const [seed,level] of floors){
    const room=upperRoom(smallHouse(seed),level)
    const store=room.containers.find(c=>c.id===room.id+'/interior/6')
    assert(store?.storage&&store.capacity===24&&store.fitting==='fridge',room.id)
    const grid=walkingGrid(room,room.door)
    const fridge=room.fittings.find(f=>f.type==='fridge'&&dist(f.p,store.p)<.001)
    assert(grid.walk(room.fittings)&&grid.approach(fridge),room.id)
  }
})

test('rotating small homes preserves stair and basin access, privacy and space for drawers',()=>{
  let closed=0,laundry=0,chests=0
  for(let seed=1;seed<=72;seed++){
    const base=smallHouse(seed)
    if(!base.stairs)continue
    const room=upperRoom(base,1)
    const wash=room.fittings.find(f=>f.basin)
    if(!wash)continue
    if(wash.group==='bathroom'){
      closed++
      privacy(room,wash)
    }else if(!wash.compact){
      assert(wash.laundry)
      assert(room.containers.some(c=>c.id===room.id+'/interior/washbasin/1'))
      if(!laundry++){
        const installed=[]
        roomBatch(room,false,null,0,null,{installed})
        assert(!installed.some(o=>o.selector==='installed.toilet'))
        assert(installed.some(o=>o.selector==='installed.towelBar'))
      }
    }
    for(const f of room.fittings)if(f.type==='wardrobe'&&!f.builtIn){
      drawers(room,f)
      chests++
    }
  }
  assert(closed>=8&&laundry>=8&&chests>=8,JSON.stringify({closed,laundry,chests}))
})

test('walk from the street to breakfast, close the bathroom from inside, reload and visit the top floor',()=>{
  const door=sector.doors.find(d=>d.id===shop.id),s=shop.stairs,q=basis(door.p,shop.u)
  function play(saved){
    const g=new Game({...start,p:q(0,-1.57)},{mode:'explore',nonce:77,saved})
    g.integrate(structuredClone(sector))
    g.readyAtSpawn(!!saved)
    return g
  }
  let g=play()
  function walk(p){
    for(let i=0;i<300&&dist(g.p,p)>.11;i++){
      g.camYaw=heading(sub(p,g.p))
      advance(g,1/60,{w:true})
    }
    advance(g,.32)
    assert(dist(g.p,p)<.2,'stalled at '+g.p+' going to '+p)
  }
  function use(f,p=f.p,y=f.y){
    aimAt(g,p,y)
    assert.equal(g.prompt?.item?.id,f.id)
    g.interact()
    advance(g,1.75)
  }
  function climb(sign){
    const lane=sign*s.half/2,end=s.run+.68
    for(const [x,z] of [[-.89,lane],[end,lane],[end,-lane],[-.89,-lane]])walk(onStair(s,x,z))
  }
  use(door,door.p,door.y+1.17)
  walk(q(0,1.73))
  walk(q(-1,1.73))
  climb(1)
  assert.equal(g.room.level,1)
  const chair=g.room.fixtures.find(f=>f.place==='table')
  walk(q(-.1,1.97))
  walk(chair.stand)
  use(chair)
  assert.equal(g.seat?.phase,'idle')
  g.interact()
  advance(g,1)
  const toast=g.room.containers.find(f=>f.id===g.room.id+'/display')
  use(toast)
  assert.deepEqual(g.cache[toast.id],{})
  const wc=g.room.pockets[0],outside=add(wc.p,wc.out,.71),inside=add(wc.p,wc.out,-.71)
  walk(q(1.86,2.07))
  const fridge=g.room.containers.find(f=>f.storage)
  use(fridge)
  assert(g.give('water'))
  const prior=g.cache[fridge.id].water||0
  assert.equal(g.transfer(fridge,'water',1,true),1)
  walk(outside)
  use(wc,wc.p,wc.y+wc.handle)
  assert(g.space.open.has(wc.id))
  walk(outside)
  walk(inside)
  const pull=pocketPull(wc,1,-1)
  use(wc,pull.p,pull.y)
  assert(!g.space.open.has(wc.id))
  use(g.room.containers.find(f=>f.id===g.room.id+'/interior/washbasin/1'))
  g=play(validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())),start.seed))
  assert.equal(g.room.id,wc.room)
  assert(!g.space.open.has(wc.id)&&!g.space.solid(g.p,g.y,.33))
  assert.deepEqual(g.cache[toast.id],{})
  use(g.room.pockets[0],wc.p,wc.y+wc.handle)
  walk(inside)
  walk(outside)
  walk(q(1.86,2.07))
  const restored=g.room.containers.find(f=>f.id===fridge.id)
  use(restored)
  assert.equal(g.cache[restored.id].water,prior+1)
  assert.equal(g.transfer(restored,'water',1),1)
  walk(q(-.1,1.97))
  climb(1)
  assert.equal(g.room.level,2)
  walk(q(-.1,1.97))
  walk(q(2.81,1.48))
  use(g.room.containers.find(f=>f.id===g.room.id+'/interior/7'))
  walk(q(-.1,1.97))
  climb(-1)
  climb(-1)
  assert.equal(g.room.id,shop.id)
})
