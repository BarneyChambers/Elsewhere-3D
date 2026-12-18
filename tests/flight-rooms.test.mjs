import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {tile} from '../src/geo.js'
import {View} from '../src/renderer.js'
import {stairLight} from '../src/stair-landing.js'
import {unitAt} from '../src/room-power.js'
import {Land} from '../src/tiles.js'
import {advance,world} from './fixture.mjs'
import {toggleFlight,eye} from '../src/flight.js'
import {roofHeight,roofClear} from '../src/roof-height.js'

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

test('landing in the rendered apartment selects its visible floor, landing above it selects the roof',()=>{
  const {g,base,s}=inspect()
  g.ready=true;g.flight=null
  for(const [alt,level] of [[s.y+s.rise*2+.5,2],[s.y+s.rise*3+1.9,3],[base.top+24,null]]){
    toggleFlight(g)
    g.flight.y=alt;g.y=alt-eye;g.p=p.slice()
    toggleFlight(g)
    assert.equal(g.flight,null)
    advance(g,.28)
    if(level==null){
      assert.ok(roofClear(base,g.p,.399))
      assert.ok(Math.abs(g.y-roofHeight(base,g.p))<.01)
      assert.equal(g.room,null)
    }else{
      assert.equal(g.room?.level,level)
      assert.ok(Math.abs(g.y-g.room.y)<.01)
    }
  }
})

test('noclip renders the camera floor and adjoining landings without activating gameplay',()=>{
  const {g,base,s,draw,visible,view}=inspect()
  const lights=[]
  const eye=s.y+2*s.rise+2.17
  const active=draw(eye,lights)
  assert.equal(active.level,2)
  assert(active.fittings.length>0)
  assert.deepEqual(visible(),[1,2,3])
  const flat=unitAt(active,g.p)
  assert.equal(flat.letter,'B')
  const lamps=lights.filter(l=>l.fitting&&l.floor===active.y)
  assert(lamps.length&&lamps.every(l=>unitAt(active,l.p)===flat))
  assert(!lights.some(l=>l.kind==='room'&&l.y===active.y+2.32))
  const hall=[]
  g.p=active.door
  assert.equal(draw(eye,hall),active)
  assert(hall.some(l=>l.kind==='room'&&l.y===active.y+2.32))
  assert(!hall.some(l=>l.fitting&&unitAt(active,l.p)))
  g.p=p
  assert(!lights.some(l=>l.kind==='stair'),'no light from the landing inside a private unit')
  const landing=hall.filter(l=>l.kind==='stair')
  assert.equal(landing.length,2)
  for(const i of [1,2]){
    const mount=stairLight(s,i)
    const source=landing.find(l=>l.floor===s.y+i*s.rise)
    assert.equal(source.y,mount.y)
    assert.deepEqual(source.p,mount.p)
  }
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

test('the live renderer uses the installed lights and refreshes only the switched floor',()=>{
  const {g,base,s,draw,view}=inspect()
  g.flight=null
  const r=g.room=g.space.level(base,2)
  const accent=r.luminaires.find(l=>l.kind==='accent')
  assert.ok(accent?.circuit)
  const lamp=r.luminaires.find(l=>l.circuit===accent.circuit&&l.kind!=='accent')
  assert.ok(lamp)
  g.y=s.y+2*s.rise
  g.p=lamp.p
  const lights=[]
  draw(null,lights)
  assert.ok(lights.some(l=>l.fitting&&l.p===lamp.p&&l.floor===g.y))
  const first=view.interiors.get(r).mesh
  const other=view.interiors.get(g.space.level(base,1)).mesh
  draw()
  assert.equal(view.interiors.get(r).mesh===first,true)
  g.unlit={[accent.circuit]:true}
  const unlit=[]
  draw(null,unlit)
  // A switch keeps a console on standby. A neighbouring studio is on
  // its own circuit and must not spend any of the six lights in this room.
  assert.ok(!unlit.some(l=>l.fitting&&l.kind!=='accent'&&l.floor===g.y))
  assert.ok(unlit.some(l=>l.kind==='accent'&&l.p===accent.p&&l.floor===g.y))
  const adjacent=[]
  g.p=p
  draw(null,adjacent)
  assert.ok(adjacent.some(l=>l.fitting&&l.floor===g.y&&unitAt(r,l.p)?.letter==='B'))
  assert.ok(!adjacent.some(l=>l.p===accent.p))
  assert.equal(view.interiors.get(r).mesh!==first,true)
  assert.equal(view.interiors.get(g.space.level(base,1)).mesh===other,true)
  assert.equal(first.parent,null)
})

test('the street keeps one low detail batch until the player approaches a furnished floor',()=>{
  const {g,base,draw,view}=inspect()
  g.flight=null
  g.room=null
  const [x,z,,end]=base.box
  function from(distance){
    g.p=[x-distance,(z+end)*.5]
    draw()
    return view.interiors.get(base)
  }
  const far=from(14)
  assert(far.coarse)
  const near=from(3)
  assert(!near.coarse)
  assert(near.mesh.geometry.index.count>far.mesh.geometry.index.count)
  assert.equal(far.mesh.parent,null)
  assert(from(8).mesh===near.mesh)
  assert(from(13).coarse)
  assert.equal(view.interiors.size,1)
})
