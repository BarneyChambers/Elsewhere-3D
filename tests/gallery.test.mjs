import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {sit,stand} from '../src/seating.js'
import {aimAt} from './fixture.mjs'
import {area,basis,contains,dist,dot,inShape,lerp,normal,sub,tile} from '../src/geo.js'
import {roomBatch,upperRoom} from '../src/interior.js'
import {insideFloor,walkingGrid,needsApproach} from '../src/floor-space.js'
import {reserved} from '../src/stairs.js'
import {STRIDE,T} from '../src/mesh.js'

const start=JSON.parse(readFileSync(new URL('../assets/postcards/arcades.json',import.meta.url)))
const data=new Land(new World(start.seed)).generate(...start.p.map(tile),0)
const id='p0/0/0/ward/2t~bbaabb/lot2-2'
function visit(saved){
  const g=new Game(start,{mode:'explore',nonce:47,saved})
  const sector=structuredClone(data)
  g.integrate(sector)
  g.readyAtSpawn(!!saved)
  return {g,base:sector.rooms.find(f=>f.id===id)}
}

test('a music conversion spans two real floors with a clear return gallery, in either stream order',()=>{
  const {base,g}=visit()
  const deck=g.space.level(base,3),studio=g.space.level(base,2)
  assert(studio.gallery,'the tailor’s studio needs a double-height bay')
  const {p,u,w,d,ring}=studio.gallery
  assert(!studio.gallery.deck&&deck.gallery.deck)
  assert.deepEqual(deck.gallery.ring,ring)
  assert.deepEqual(upperRoom(structuredClone(base),2).gallery,studio.gallery)
  assert.deepEqual(upperRoom(structuredClone(base),3).gallery,deck.gallery)
  assert.equal(g.space.level(base,1).gallery,undefined)
  assert(w*d>24&&w*d<Math.abs(area(studio.p))*.42)
  assert(insideFloor(studio,p,u,w+2.3,d+2.3))
  assert(!reserved(base.stairs,p,u,w,d,.48))
  assert(inShape(p,studio)&&!inShape(p,deck))
  for(const room of [studio,deck]){
    assert(room.switch&&room.zones.length&&!room.unsuitable)
    const grid=walkingGrid(room,room.door)
    assert(grid.walk(room.fittings))
    for(const f of room.fittings){
      assert(insideFloor(room,f.p,f.u,f.w,f.d),f.type)
      if(needsApproach(f))assert(grid.approach(f),f.type)
    }
    for(const type of ['bed','kitchen','bath'])assert(room.fittings.some(f=>f.type===type),type)
    assert(room.containers.find(f=>f.id===room.id+'/shelf'))
  }
})

test('large conversion ceilings simplify for the street and pipe straps reach the slab',async()=>{
  const {residence}=await import('../tools/interior-samples.js')
  const {Batch}=await import('../src/mesh.js')
  const {studioCeiling}=await import('../src/ceiling.js')
  for(const seed of [6,22,1550,1622]){
    const {room,adjacent}=residence(seed)
    const coarse=roomBatch(room,false,null,0,null,{coarse:true})
    assert(coarse.indices.length/3<=17000,seed+' exceeded street budget '+coarse.indices.length/3)
    for(const r of [room,adjacent.room]){
      const mesh=new Batch(r.center)
      studioCeiling(mesh,r,{trim:0x997755})
      const {data}=mesh.bake(),top=r.y+r.stairs.ceiling
      let supported=0,collars=0
      for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.brass){
        if(data[i+1]>top-.03)supported++
        if(data[i+1]<top-.38)collars++
      }
      assert(supported>=8&&collars>=8,r.id+' unsupported pipe')
    }
  }
})

// Sample triangles in world coordinates. A correct floor plan can still
// leave a second, opaque face between the two rooms in the player's mesh.
function covered(room,points,height,texture){
  const {data,indices}=roomBatch(room)
  const triangle=[]
  for(let i=0;i<indices.length;i+=3){
    triangle.length=0
    for(let j=i;j<i+3;j++){
      const a=indices[j]*STRIDE
      if(Math.abs(data[a+1]-height)>.001||data[a+8]!==texture)break
      triangle.push([data[a]+room.center[0],data[a+2]+room.center[1]])
    }
    if(triangle.length===3&&points.some(p=>contains(p,triangle)))return true
  }
  return false
}

test('the deck is open in the floor, studio ceiling, overhead framing and cross-storey sight tests',()=>{
  const {g,base}=visit(),s=base.stairs
  const studio=g.space.level(base,2),deck=g.space.level(base,3)
  const {p,u,w,d,ring}=studio.gallery
  const q=basis(p,u),inside=[p,...ring.map(a=>lerp(p,a,.81))]
  const outside=[q(0,-d*.5-.64),q(w*.5+.64,0)]
  for(const [room,y,texture] of [[deck,deck.y,deck.finish.tex],[studio,studio.y+s.ceiling,T.ceiling]]){
    assert(!covered(room,inside,y,texture),room.id+' has a slab in the opening')
    assert(covered(room,outside,y,texture),room.id+' is missing the gallery')
  }
  assert(covered(deck,inside,deck.y+s.ceiling,T.ceiling))
  for(const a of inside)assert.equal(g.space.cast(a,studio.y+1.68,a,deck.y+1.68),1)
  for(const a of outside)assert(g.space.cast(a,studio.y+1.68,a,deck.y+1.68)<1)
  assert(g.space.cast(p,base.y+1.68,p,deck.y+1.68)<1)
})

test('all gallery edges stop movement and old saves in the aperture find clear decking',()=>{
  const {g,base}=visit()
  const deck=g.space.level(base,3)
  const {p,ring}=deck.gallery
  for(const [i,a] of ring.entries()){
    const q=lerp(a,ring[(i+1)%4],.5)
    assert(g.space.solid(q,deck.y,.334))
    assert(g.space.solid(q,deck.y+1,.18))
    assert(!g.space.solid(q,deck.y+1.28,.05,.09))
  }
  assert.equal(g.space.ground(p,deck.y),deck.y-base.stairs.rise)
  g.p=p.slice();g.y=deck.y;g.room=deck
  const {g:restored}=visit(JSON.parse(JSON.stringify(g.snapshot())))
  assert.equal(restored.room.id,deck.id)
  assert(inShape(restored.p,deck))
  assert(!restored.space.solid(restored.p,deck.y,.33))
  assert(dist(restored.p,p)<8)
})

test('studio lighting rises into the opening and shares the lower switch',()=>{
  const {g,base}=visit()
  const studio=g.space.level(base,2),s=base.stairs
  const lights=studio.luminaires.filter(l=>l.group==='gallery')
  assert(lights.length>=3)
  for(const l of lights){
    assert(contains(l.p,studio.gallery.ring))
    assert(l.h>s.ceiling-.45&&l.h<s.rise+s.ceiling)
  }
  function count(dark){
    const {data}=roomBatch(studio,false,null,0,null,{dark})
    let n=0
    for(let j=0;j<data.length;j+=STRIDE)
      if(data[j+8]===T.light&&data[j+1]>studio.y+s.ceiling-.45)n++
    return n
  }
  assert(count(false)>50)
  assert.equal(count(true),0)
})

test('the double-height room has a usable facing lounge under the opening',()=>{
  const {g,base}=visit()
  const studio=g.space.level(base,2),bay=studio.gallery
  const group=studio.zones.find(z=>z.role==='conversation')
  assert(group&&contains(group.p,bay.ring),'no conversation group in the open bay')
  const grid=walkingGrid(studio,studio.door)
  assert(grid.walk(studio.fittings))
  const seats=studio.fittings.filter(f=>f.pair&&f.seat)
  const table=studio.fittings.find(f=>f.pair&&f.type==='coffeeTable')
  assert(table&&seats.length>=2)
  assert(dot(seats[0].u,seats[1].u)<-.98)
  for(const f of seats){
    assert(dot(normal(f.u),sub(table.p,f.p))>1.47)
    const seat=studio.fixtures.find(v=>v.p===f.p)
    g.p=grid.approach(f);g.y=studio.y;g.room=studio
    aimAt(g,seat.p,seat.y)
    assert.equal(g.prompt.item.id,seat.id)
    assert(sit(g,seat))
    stand(g)
  }
})
