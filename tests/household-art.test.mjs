import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,dist,normal,hash} from '../src/geo.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {fittingFrame} from '../src/fitting-tools.js'
import {interiorStyle} from '../src/interior-art.js'
import {roomPalette} from '../src/room-palette.js'
import {groundName} from '../src/stock/loose.js'
import {walkingGrid} from '../src/floor-space.js'
import {livingSpace} from '../src/garage-space.js'
import {householdState} from '../src/household/packing.js'
import {householdPress,footFolio} from '../src/household/press.js'
import {pressReading} from '../src/household/reading.js'
import {roomBatch} from '../src/interior.js'
import {aimAt} from './fixture.mjs'

// A real block in the district used for the Winds postcard. Include one
// home per street entrance in the block review, even on taller buildings.
const seed='Salt-1XQQGTC',p=[-107575.8761813094,-6643918.808141721]
const district=new Land(new World(seed)).generate(-840,-51906,0,'survival','coarse')
function town(){
  const g=new Game({seed,p,centre:p,town:'برج الرمل',yaw:0},{mode:'explore',nonce:320812,testKit:false})
  const t=structuredClone(district)
  g.integrate(t)
  g.readyAtSpawn(true)
  return {g,t}
}

function* rooms(g,t){
  for(const base of t.rooms){
    if(!base.fittings)continue
    for(let i=0;i<(base.stairs?.levels||1);i++){
      const room=i?g.space.level(base,i):base
      const state=householdState(g,room)
      if(!state)continue
      for(const bay of state.bays){
        const c=(room.containers||t.containers).find(c=>c.id===bay.plan.id)
        yield {room,c,base,state,bay}
      }
    }
  }
}

function inspect(g,room,c,f){
  for(const step of [1.55,1.34,1.02,.86,.71,.56]){
    for(const dx of [0,-.29,.29,-.5,.5]){
      const p=add(add(f.p,normal(f.u),f.d/2+step),f.u,dx)
      if(!g.space.get(p)||g.space.room(p,room.y)!==room||g.space.solid(p,room.y,.333,1.81)||
        Math.abs(g.space.ground(p,room.y)-room.y)>.045)continue
      g.p=p;g.y=room.y
      aimAt(g,c.p,c.y)
      if(g.prompt?.item===c&&g.prompt.action==='search')return p
    }
  }
}

function geometry(room,bay,bed=false){
  const piece=bed?bay.plan.bed:bay.plan.f
  if(!piece)return
  const m=new Batch([0,0]),f={...piece,p:[0,0],u:[1,0]},frame=fittingFrame(m,f,0)
  if(bed)footFolio(frame,f,bay)
  else householdPress(frame,f,roomPalette(room,interiorStyle(room)),bay)
  const {data,indices}=m.bake(),limit=f.h+(bed?.434:bay.plan.tall?0:.333)
  assert(data.every(Number.isFinite))
  const points=[]
  for(let j=0;j<data.length;j+=STRIDE){
    const x=data[j],z=data[j+2],y=data[j+1]
    assert(Math.abs(x)<=f.w*.5+.001&&Math.abs(z)<=f.d*.5+.001&&y>=-.001&&y<=limit+.001,
      [bay.plan.activity,f.type,f.w,f.d,f.h,x,y,z].join(' '))
    assert.notEqual(data[j+8],T.paper,'The radio poster must not be printed on a personal label')
    points.push(Math.round(x*1000),Math.round(y*1000),Math.round(z*1000))
  }
  return {triangles:indices.length/3,shape:hash(points.join(',')),data}
}

test('twenty neighbouring addresses have usable cabinets, distinct arrangements, local activities and clear walking space',t=>{
  const {g,t:tile}=town(),addresses=new Set(),things=new Set(),layouts=new Set(),poses=new Set(),shapes=new Set()
  let upper=0,low=0,beds=0,linked=0
  for(const {room,c,base,bay} of rooms(g,tile)){
    if(addresses.has(base.id))continue
    const {f,bed,activity,phase,tall}=bay.plan
    assert.equal(activity,room.brief.activity)
    if(!inspect(g,room,c,f))continue
    const grid=walkingGrid(livingSpace(room,room.garage),room.door)
    assert(grid.walk(room.fittings),room.name)
    assert(grid.approach(f),room.name)
    assert.equal(groundName(g,c),tall?'Wardrobe':'Clothes drawers')
    assert.equal(dist(f.p,c.p),0)
    const shape=geometry(room,bay).shape
    // Hash vertex positions only. Recolouring an otherwise identical
    // arrangement, rotating the house or changing the address won't pass.
    assert(!shapes.has(shape),room.name)
    shapes.add(shape)
    layouts.add(room.layout);addresses.add(base.id);things.add(activity);poses.add(phase)
    if(room.level)upper++
    if(!tall)low++
    if(bed){beds++;assert.equal(f.wing,bed.wing)}
    assert.equal(pressReading(g,c),'')
    const original=geometry(room,bay,true)
    g.reveal(c)
    assert(pressReading(g,c))
    const after=householdState(g,room)
    const active=after.byPiece.get(f)
    assert.deepEqual(active.goods.map(o=>o.key),Object.keys(g.cache[c.id]))
    assert(active.goods.length>0)
    assert.notEqual(geometry(room,active).shape,shape)
    if(original){
      assert.equal(after.byPiece.get(bed),active)
      assert.deepEqual(geometry(room,active,true),original)
      linked++
    }
    if(addresses.size===20)break
  }
  assert.equal(addresses.size,20)
  assert(things.size>=10&&shapes.size===20&&layouts.size>=4)
  assert.deepEqual(poses,new Set([0,1,2]))
  assert(upper>0&&upper<20&&low>0&&low<20&&beds>=15&&beds===linked)
  t.diagnostic([addresses.size+' addresses',things.size+' activities',layouts.size+' plans',upper+' upper',low+' low',beds+' linked beds'].join(' · '))
})

test('all sixteen real activities fit their own furniture in normal, reduced, disturbed and ageing scenes',t=>{
  const {g,t:tile}=town(),types=new Set(),lines=new Set()
  let peak=0,compact=0,count=0,total=0,small=0,narrow=0
  for(const {room,c,bay} of rooms(g,tile)){
    const {f,activity}=bay.plan
    count++
    if(f.w<1)narrow++
    types.add(activity)
    g.room=room
    g.reveal(c)
    const active=householdState(g,room).byPiece.get(f)
    for(const b of [bay,active,{...active,dusty:true,goods:[]}]){
      const full=geometry(room,b),reduced=geometry(room,{...b,reduced:true})
      assert(reduced.triangles<full.triangles)
      assert.notEqual(reduced.shape,full.shape)
      peak=Math.max(peak,full.triangles);compact=Math.max(compact,reduced.triangles)
      total+=full.triangles;small+=reduced.triangles
      if(b.plan.bed){
        const bed=geometry(room,b,true)
        assert(bed.triangles<170)
      }
    }
    if(!lines.has(activity)){
      const seen=new Set()
      // Reconstruct the three static story editions with their own seed.
      for(let seed=0;seed<48&&seen.size<3;seed++){
        const temp={...room,brief:{...room.brief,seed}}
        const story=pressReading({room:temp,cache:g.cache,space:g.space},c)
        assert(story&&story.length<200,activity)
        seen.add(story)
      }
      assert.equal(seen.size,3,activity)
      lines.add(activity)
    }
  }
  assert(count>=50)
  assert(narrow>0)
  assert.equal(types.size,16)
  assert.equal(lines.size,16)
  assert(peak<830&&compact<650&&small<total*.8)
  t.diagnostic([count+' cabinets',peak+' peak triangles',compact+' reduced',Math.round(100*small/total)+'% reduced share'].join(' · '))
})

test('live details never reroll nearby fittings, grow the street mesh or expose unopened clothing',()=>{
  const {g,t}=town(),{room,bay,c,state}=rooms(g,t).next().value
  const fixtures=structuredClone([room.fittings,room.display,room.stockKeys,t.containers,t.fixtures,t.solids])
  const draw=household=>roomBatch(room,false,null,0,null,{household})
  const plain=draw(),live=draw(state)
  const street=roomBatch(room,false,null,0,null,{coarse:true})
  assert(live.indices.length>plain.indices.length)
  const realStock=g.peekLoot(c)
  assert(realStock.found_swimShorts)
  assert.equal(householdState(g,room,state),state)
  assert.deepEqual(draw(state),live)
  assert(!Object.hasOwn(g.cache,c.id))
  g.reveal(c)
  const known=householdState(g,room,state)
  const inside=draw(known)
  assert.notEqual(inside.indices.length,live.indices.length)
  assert.deepEqual(roomBatch(room,false,null,0,null,{coarse:true,household:known}),street)
  assert.deepEqual(draw(),plain)
  assert.deepEqual([room.fittings,room.display,room.stockKeys,t.containers,t.fixtures,t.solids],fixtures)
  const scene=known.byPiece.get(bay.plan.f)
  assert(scene.goods.every(row=>g.storedFabrics[c.id][row.key].color===row.color))
  assert.equal(g.transfer(c,'found_sunHat'),1)
  const after=householdState(g,room,known)
  assert(after.byPiece.get(bay.plan.f).goods.every(row=>row.key!=='found_sunHat'))
  assert(draw(after).indices.length<inside.indices.length)
  g.cache[c.id]={}
  const empty=householdState(g,room,after)
  assert.notEqual(draw(empty).indices.length,inside.indices.length)
  assert.equal(empty.byPiece.get(bay.plan.f).plan,bay.plan)
  // A historic cache from a mod can hold many more stacks than a
  // generated wardrobe. Keep the display bounded and every stack intact.
  g.cache[c.id]=Object.fromEntries(Object.keys(g.bag).concat(Array.from({length:256},(_,j)=>'legacy'+j)).map(id=>[id,1]))
  const many=householdState(g,room,empty)
  assert.equal(many.byPiece.get(bay.plan.f).goods.length,12)
  assert.equal(householdState(g,room,many),many)
  assert(Object.keys(g.cache[c.id]).length>=256)
  geometry(room,many.byPiece.get(bay.plan.f))
})
