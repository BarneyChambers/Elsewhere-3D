import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {tile} from '../src/geo.js'
import {View} from '../src/renderer.js'
import {Land} from '../src/tiles.js'
import {world} from './fixture.mjs'

// A rotated five-storey block near the Northwick postcard. Exercise actual
// floor generation and scene visibility without needing a WebGL context.
const p=[3021.51,5469.717]
const sector=new Land(new World('Halcyon')).generate(...p.map(tile),0)
function inspect(){
  const g=world({mode:'explore'},structuredClone(sector))
  g.room=null;g.flight={};g.p=p
  const base=g.space.room(p),s=base.stairs
  const view=Object.assign(Object.create(View.prototype),{
    origin:sector.origin,quality:2,count:0,scene:new Scene(),interiors:new Map(),flightFloors:new WeakMap(),
    tiles:new Map([[sector.key,{d:{rooms:[base]},group:{visible:true}}]])
  })
  const visible=()=>[...view.interiors].filter(([,t])=>t.mesh.visible).map(([r])=>r.level||0).sort()
  const draw=(alt,lights=[])=>{
    if(g.flight)g.flight.y=alt
    view.count++
    return view.roomDetails(g,lights)
  }
  return {g,base,s,view,draw,visible}
}

test('noclip renders the camera floor and adjoining landings without activating gameplay',()=>{
  const {g,base,s,draw,visible,view}=inspect()
  const lights=[]
  const eye=s.y+2*s.rise+2.17
  const active=draw(eye,lights)
  assert.equal(active.level,2)
  assert(active.fittings.length>0)
  assert.deepEqual(visible(),[1,2,3])
  assert(lights.some(l=>l.kind==='room'&&l.y===active.y+2.32))
  for(const i of [2,3])assert(lights.some(l=>l.kind==='room'&&l.y===s.y+i*s.rise))
  assert.equal(draw(s.y+2*s.rise),active)
  assert.equal(draw(s.y+s.rise-.01),base)
  assert.deepEqual(visible(),[0,1])
  assert.equal(draw(base.top-.01).level,s.levels-1)
  assert.deepEqual(visible(),[s.levels-2,s.levels-1])
  assert.equal(g.room,null)
  assert.equal(g.space.floors.has(base),false)
  assert.equal(draw(eye),active)

  // Returning to normal play uses the indexed floor, even on a paused frame.
  g.flight=null
  g.room=g.space.level(base,2)
  assert.equal(draw(),g.room)
  assert.deepEqual(g.room.fittings,active.fittings)
  assert.equal(view.interiors.get(active).mesh.visible,false)
})

test('flyovers, underground views and corners outside a footprint never select an interior',()=>{
  const {g,base,s,view,draw,visible}=inspect()
  g.speed=192
  for(const y of [base.top+100,base.top,base.y-.01,NaN])assert.equal(draw(y),null)
  assert.equal(view.interiors.size,0)
  g.p=base.box.slice(0,2)
  assert.equal(draw(s.y+2*s.rise+1.5),null)
  assert(!view.flightFloors.has(s))
  g.p=p
  draw(s.y+s.rise+1.6)
  assert.deepEqual(visible(),[0,1,2])
  g.time+=3
  assert.equal(draw(base.top+100),null)
  assert.equal(view.interiors.size,0)
  assert.equal(view.scene.children.length,0)
  assert(!view.flightFloors.get(s)?.[1])
})
