import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {tile,add} from '../src/geo.js'
import {View} from '../src/renderer.js'
import {standardRules} from '../src/world-rules.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {gameFormat} from '../src/saves.js'
import {checkpoint,restoreCheckpoint} from '../src/coop-save.js'
import {breakWindow} from '../src/windows.js'
import {patchWindow} from '../src/window-repair.js'
import {openAmount} from '../src/interaction.js'
import {garageDrop} from '../src/garage-space.js'
import {roofHeight} from '../src/roof-height.js'
import {RoomDaylight} from '../src/daylight/view.js'
import {lightThrough} from '../src/daylight/cuts.js'
import {area,side,rows} from '../src/daylight/layout.js'
import {fragment} from '../src/shaders.js'
import {daylightFinish} from '../src/daylight/finish.js'
import {advance} from './fixture.mjs'

const json=x=>JSON.parse(JSON.stringify(x))
function address(seed,p,yaw){
  const sector=new Land(new World(seed)).generate(...p.map(tile),0,'explore','coarse')
  const start={seed,p,yaw,centre:p,town:'Light study'}
  const opts={mode:'explore',nonce:320812,testKit:false,rules:{...standardRules,population:0}}
  const make=saved=>{
    const g=new Game(start,{...opts,saved})
    g.traffic.active=false
    g.integrate(structuredClone(sector));g.readyAtSpawn(true)
    if(!saved){
      g.p=p.slice();g.y=g.space.ground(p)
      g.camYaw=g.yaw=yaw;g.pitch=.4;g.clock=756;g.walkView=true
      delete g.equip.gun;delete g.equip.blade
    }
    g.updateContext()
    return g
  }
  return {g:make(),make,sector}
}

function sampleAt(slot,p){
  const {x,z,step}=slot.plan
  const i=Math.floor((p[0]-x)/step),j=Math.floor((p[1]-z)/step)
  const k=(j*side+i)*4
  return {exposure:slot.data[k],mask:slot.data[k+3]}
}

test('real moving garage door admits rain and sky after it starts to lift and restores with a guest checkpoint',()=>{
  const {g,make,sector}=address('Hollow-18PWFT0',[-3722340.025,8773539.675],1.291)
  const room=g.room,door=g.prompt.item
  assert(room.garage&&door.roller)
  const {p,out}=door
  const at=add(p,out,-.76),view=new RoomDaylight()
  const draw=()=>view.sync(room,g,sector.origin)
  draw()
  const slot=view.slots[0],map=view.uniforms.daylightMap.value
  assert.equal(view.uniforms.daylightTerms.value.y,garageDrop)
  const dark=sampleAt(slot,at)
  assert.equal(dark.mask,192)
  assert.equal(sampleAt(slot,add(p,out,.4)).mask,0,'outside the slab')
  assert(!slot.plan.items.find(port=>port.id===door.id).source)
  const mark=slot.plan.paint.slice(),other=slot.plan.items.find(port=>port.id===room.id)
  assert(!other.source)
  const stamp=map.version
  let started=false,partial=false
  g.interact()
  for(let i=0;i<162;i++){
    advance(g,1/60);draw()
    if(!g.space.open.has(door.id))continue
    const amount=openAmount(g,door)
    if(amount<.25){
      started=true
      assert(!lightThrough(g,door.id))
      assert.equal(map.version,stamp)
    }else if(amount>.73&&amount<1){
      partial=true
      assert.equal(map.version,stamp+1)
    }
  }
  assert(started&&partial)
  assert.equal(map.version,stamp+1)
  assert(!other.source,'front entrance is still shut')
  assert.deepEqual(mark,slot.plan.paint)
  const wet=sampleAt(slot,at)
  assert(wet.exposure>dark.exposure+85&&wet.mask>212)
  assert.equal(sampleAt(slot,add(p,out,.4)).mask,0)
  // No renderer state in the save or the shared open-door channel.
  const native=validateSurvivor(json(g.snapshot()))
  const shared=checkpoint(g,true).shared,guest=checkpoint(g,false).personal
  const restored=restoreCheckpoint(g,json(guest),json(shared))
  assert.equal(native.format,gameFormat)
  for(const save of [native,restored]){
    const h=make(save),next=new RoomDaylight()
    assert(h.space.open.has(door.id))
    assert.equal(h.room.id,room.id)
    next.sync(h.room,h,sector.origin)
    const layer=next.slots[0].data
    assert.deepEqual(layer.subarray(0,area*4),slot.data.subarray(0,area*4))
    assert.deepEqual(layer.subarray(area*8),slot.data.subarray(area*8))
  }
})

test('open-door approach stays in its own footprint, fades at five metres and never activates underground',()=>{
  const {g,sector}=address('Salt-1XQQGTC',[12.90755,132.478446],.42569)
  const door=g.prompt.item
  assert.equal(door.name,'Cabinet médical Lorier')
  const room=g.space.room(add(door.p,door.out,-.72)),view=new RoomDaylight()
  const u=view.uniforms
  function draw(buried=false){
    view.offer(g,null,room)
    view.sync(null,g,sector.origin,buried)
    return u.daylightLinks.value.w
  }
  assert.equal(draw(),0)
  assert.equal(u.daylightMap.value,null)
  g.space.open.add(door.id)
  assert.equal(draw(),1)
  assert.equal(sampleAt(view.slots[0],g.p).mask,0)
  assert(sampleAt(view.slots[0],add(door.p,door.out,-.83)).mask>200)
  g.p=add(door.p,door.out,4.4)
  const fade=draw()
  assert(fade>0&&fade<.6)
  g.p=add(door.p,door.out,5.2)
  assert.equal(draw(),0)
  g.p=door.p
  assert.equal(draw(true),0)
  assert.equal(u.daylightFrame.value.w,0)
  g.flight={y:g.y+1}
  assert.equal(draw(),0)
  g.flight=null;g.y-=4.82
  assert.equal(draw(),0)
  g.y=door.y;g.space.blocked.add(door.id)
  assert.equal(draw(),0)
  g.time+=3;draw()
  assert(!view.slots[0].plan,'unloaded geometry is released')
})

test('actual clinic landings reuse matching storeys and react to a repaired pane one flight below',()=>{
  const {g,sector}=address('Salt-1XQQGTC',[17.201586,120.449107],.774)
  const base=g.room,s=base.stairs
  assert(s.levels>=5&&base.layout==='clinic')
  const daylight=new RoomDaylight(),u=daylight.uniforms
  const view=Object.assign(Object.create(View.prototype),{
    daylight,origin:sector.origin,quality:1,count:0,scene:new Scene(),interiors:new Map(),flightFloors:new WeakMap(),
    tiles:new Map([[sector.key,{d:{rooms:[base]},group:{visible:true}}]])
  })
  function draw(level){
    g.room=g.space.level(base,level);g.y=g.room.y
    view.count++
    const room=view.roomDetails(g,[])
    assert.equal(room,g.room)
    daylight.sync(room,g,view.origin)
    assert(Math.abs(u.daylightFrame.value.z-room.y)<.00001)
  }
  draw(2)
  assert.equal(u.daylightLinks.value.x,rows*2)
  assert.equal(u.daylightLinks.value.y,rows)
  assert.equal(u.daylightLinks.value.z,0)
  const map=u.daylightMap.value
  assert.equal(map.version,1,'connected floors share a single upload')
  const old=daylight.slots.map(slot=>slot.plan)
  assert.equal(old[0].room.level,3)
  assert(old[1].items.some(p=>p.intact.clear<p.cut.h*.7),'real clinic blinds')
  const port=old[1].items.find(p=>!p.door&&!p.cut.boards),{p,wall,cut,id}=port
  const key=daylight.slots[1].data.slice(0,area*4)
  const main=daylight.slots[2].data.slice()
  const before=json(g.cache)
  breakWindow(g,{id,p,y:old[1].room.y+cut.b+.46,u:wall.u,out:wall.inward.map(n=>-n)})
  draw(2)
  assert.equal(map.version,2)
  assert.equal(port.source,port.broken)
  assert.notDeepEqual(daylight.slots[1].data.subarray(0,area*4),key)
  assert.deepEqual(daylight.slots[2].data,main)
  const pane={id,p,y:old[1].room.y+cut.b,u:wall.u,w:cut.w,h:cut.h}
  draw(1)
  g.give('wood',1)
  patchWindow(g,pane)
  draw(1)
  assert(!port.source&&g.space.patches.has(id))
  const version=g.glassVersion
  patchWindow(g,{...pane,patch:g.space.patches.get(id)})
  draw(1)
  assert.equal(g.glassVersion,version)
  assert.equal(port.source,port.broken)
  g.give('pane',1)
  patchWindow(g,pane)
  draw(1)
  assert.equal(port.source,port.intact)
  assert.deepEqual(daylight.slots[1].data.subarray(0,area*4),key)
  assert.deepEqual(json(g.cache),before)
  draw(2)
  const third=daylight.slots[0].plan
  draw(3)
  assert(daylight.slots[2].plan===old[2])
  assert(daylight.slots[0].plan===third)
  assert.equal(daylight.slots[1].plan.room.level,4)
  assert.equal(daylight.slots[0].plan.room.level,3)
  assert(Math.abs(u.lowerFrame.value.z-s.y-2*s.rise)<.001)
  assert(Math.abs(u.upperFrame.value.z-s.y-4*s.rise)<.001)
  draw(4)
  assert.equal(u.upperFrame.value.w,0)
  assert.equal(u.lowerFrame.value.z,old[0].room.y)
  assert.equal(u.daylightMap.value,map)
  let disposed=0
  map.addEventListener('dispose',()=>disposed++)
  daylight.reset()
  daylight.reset()
  assert.equal(disposed,1)
  assert.equal(u.daylightMap.value,null)
  assert.equal(u.daylightLinks.value.w,0)
  draw(4)
  assert(u.daylightMap.value&&u.daylightMap.value!==map)
  assert.equal(u.daylightMap.value.version,1)
})

test('static world daylight uses the existing material specialization and leaves preview lighting independent',()=>{
  assert(fragment.includes(daylightFinish))
  assert(daylightFinish.trim().startsWith('#ifdef STAIR_SHADE'))
  assert.equal(daylightFinish.match(/sampler/g)?.length,1)
  assert(!daylightFinish.includes('dFdx')&&!daylightFinish.includes('fwidth'))
  assert(fragment.includes('daylightFrame.w>0.&&inPack<.5'))
  assert(fragment.indexOf('baySheen=roomLightField')<fragment.indexOf('vec3 incident=tintSun'))
})

test('an adjoining gable stops sky above the eaves without materialising a neighbouring floor',()=>{
  const {g,sector}=address('Salt-1XQQGTC',[-107470.98,-6644000.072],1.05)
  const room=g.space.level(g.room,2)
  const at=[-107467.20835869512,-6644001.213324904]
  const behind=add(at,[.94622569,.32350725],.18)
  const other=g.space.room(behind)
  assert(other.top<room.y+.81)
  assert(roofHeight(other,behind)>room.y+2.51)
  const floors=g.space.floors.get(other)?.slice()
  const view=new RoomDaylight()
  view.sync(room,g,sector.origin)
  const slot=view.slots[2],open=slot.plan.items.find(p=>p.p[0]<-107475&&!p.covered)
  const hidden=slot.plan.items.find(p=>Math.abs(p.p[0]-at[0])<.001)
  const sample=p=>sampleAt(slot,add(p.p,p.wall.inward,1.07))
  assert(Math.abs(hidden.covered-hidden.cut.h)<.001)
  assert(sample(hidden).exposure<15)
  assert(sample(open).exposure>90)
  assert.deepEqual(g.space.floors.get(other),floors)
})
