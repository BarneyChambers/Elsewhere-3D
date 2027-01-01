import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat} from './fixture.mjs'
import {planRoom,roomBatch} from '../src/interior.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {facadeAge,visibleWear,weatherFacade} from '../src/facade-age.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {advanceShelter,shelterAction,shelterObjects,shelterPanel,shelterWarning,validShelter} from '../src/shelter-care.js'

function house(options={}){
  const tile=flat(),room={id:'parcel/0',name:'Rose & Crown',type:'home',store:false,business:'house',y:0,
    p:[[-6,-8],[6,-8],[6,8],[-6,8]],box:[-6,-8,6,8],u:[1,0],door:[0,-8]}
  planRoom({seed:2286,fixtures:tile.fixtures,obstacle(){},loot(){}},room,room,
    {wall:0,w:12,p:room.door,out:[0,-1],u:room.u})
  tile.rooms.push(room)
  return world({testKit:false,...options},tile)
}
function camp(){
  const g=world({testKit:false})
  g.bag={wall:1,wood:3,water:2,dirty:1,bedroll:1}
  assert(g.use('bedroll'))
  g.camYaw=Math.PI*.5
  assert(g.use('wall'))
  return g
}

test('shelter care is opt-in and binds a generated bed and work surface to the correct room',()=>{
  const g=house()
  assert(!g.shelter&&!g.snapshot().shelter)
  assert.match(shelterPanel(g),/Rose &amp; Crown/)
  assert.match(shelterPanel(g),/data-do="shelter:claim"/)
  assert(shelterAction(g,'claim'))
  assert(!shelterAction(g,'rescue'))
  assert(validShelter(g.shelter))
  const [s]=g.shelter,fixtures=g.space.nearby(g.p,'fixtures',22,g.space.room(g.p,g.y))
  assert.equal(s.id,'parcel/0')
  assert.deepEqual(s.sites[1].p,fixtures.find(f=>f.type==='bed').p)
  assert(s.sites[0].lift>0)
  assert.deepEqual(shelterObjects(g),[])
  const old=g.clock
  g.clock+=360*10
  advanceShelter(g,old)
  assert.equal(s.condition,40)
  assert.equal(shelterObjects(g).length,2)
  assert.match(g.records.at(-1).text,/timber/)
  assert(!shelterAction(g,'repair/0'))
  assert(g.give('wood')&&shelterAction(g,'repair/0'))
  assert.equal(s.condition,80)
  assert(shelterAction(g,'release/0'))
  assert(!g.shelter)
  for(const mode of ['explore','horde'])assert(!shelterAction(house({mode}),'claim'))
})

test('smoke costs the full energy dose and blocks ordinary recovery while exposed',()=>{
  const g=camp()
  assert(shelterAction(g,'rescue'))
  g.energy=40
  assert(g.advance(1))
  assert(Math.abs(g.energy-39.68)<1e-8)
  g.energy=0
  assert(g.advance(1))
  assert.equal(g.energy,0)
  assert(shelterAction(g,'douse/0'))
  assert(g.advance(1))
  assert(Math.abs(g.energy-.1)<1e-8)
})

test('an urgent fire advances to the bed, damages local walls and persists until put out or burned out',()=>{
  const g=camp(),wall=g.structures.find(b=>b.type==='wall')
  assert(shelterAction(g,'rescue'))
  const start=g.clock
  assert.equal(shelterObjects(g).filter(o=>o.lit).length,1)
  assert.match(shelterWarning(g),/Shelter fire/)
  assert(!shelterAction(g,'repair/0')&&!shelterAction(g,'release/0'))
  g.clock+=15
  advanceShelter(g,start)
  assert.equal(shelterObjects(g).filter(o=>o.lit).length,2)
  assert.equal(wall.hp,100)
  assert(g.energy<90&&g.wellbeing.stress>0)
  assert.match(shelterPanel(g),/data-do="shelter:douse\/0"/)
  assert(shelterAction(g,'douse/0'))
  assert(!shelterAction(g,'douse/0'))
  assert.equal(g.bag.empty,1)
  assert(!g.bag.dirty&&g.bag.water===2)
  assert(!shelterObjects(g).some(o=>o.lit))
  assert.match(shelterWarning(g),/Repair/)
  assert(shelterAction(g,'repair/0'))
  assert.equal(wall.hp,140)
  assert.equal(shelterWarning(g),'')
  assert.equal(g.bag.wood,2)
})

test('an imminent shelter fire interrupts a nap at the exact ignition minute without smoke before waking',()=>{
  const g=camp()
  assert(shelterAction(g,'claim'))
  const [s]=g.shelter
  s.condition=25
  s.next=g.clock+4.75
  g.wellbeing.stress=0
  const before=g.energy
  assert.equal(g.sleep(30),4.75)
  assert.equal(s.stage,1)
  assert.equal(g.wellbeing.stress,0)
  assert(Math.abs(g.energy-(before+4.75*.186))<1e-8)
  assert.match(g.messages.at(-1).text,/Woke.*Shelter fire/)
  assert(g.advance(1))
  assert(g.wellbeing.stress>0)
})

test('a check during sleep wakes the survivor. A saved fire burns out while the sector is unloaded',()=>{
  const g=camp()
  assert(shelterAction(g,'claim'))
  const [s]=g.shelter
  g.clock=s.next+9*360-12
  assert.equal(g.sleep(180),12)
  assert.equal(g.sleep(60),0)
  assert.equal(s.stage,1)
  const data=validateSurvivor(structuredClone(g.snapshot()))
  const h=world({saved:data})
  assert.equal(h.shelter[0].stage,1)
  h.unload('0:0')
  h.p=[-1200,800]
  assert(!shelterAction(h,'douse/0'))
  assert(shelterAction(h,'locate/0'))
  assert.deepEqual(h.marker,s.p)
  assert(h.advance(45,'travel'))
  assert.equal(h.shelter[0].stage,3)
  assert.equal(h.structures.find(b=>b.type==='wall').hp,25)
  assert.equal(h.wellbeing.stress,0)
  assert.deepEqual(shelterObjects(h),[])
  assert.equal(shelterWarning(h),'')
  h.integrate(flat())
  h.p=[0,0]
  assert.match(shelterWarning(h),/Repair/)
  assert(shelterAction(h,'repair/0'))
  assert(!shelterWarning(h))
  assert(validShelter(h.shelter))
})

test('unattended properties remain independent, bounded and validated',()=>{
  const g=camp()
  assert(shelterAction(g,'claim'))
  for(let i=1;i<=4;i++){
    g.p=[i*10,0]
    g.camYaw=0
    assert(g.give('bedroll')&&g.use('bedroll'))
    assert.equal(shelterAction(g,i===1?'rescue':'claim'),i<4)
  }
  assert.equal(g.shelter.length,4)
  const start=g.clock
  g.clock+=99
  advanceShelter(g,start)
  assert.deepEqual(g.shelter.map(s=>s.stage),[0,3,0,0])
  assert.equal(g.structures.find(b=>b.type==='wall').hp,145)
  const save=validateSurvivor(structuredClone(g.snapshot()))
  const s=save.shelter[0]
  for(const shelter of [null,[s,s],[{...s,next:0}],[{...s,next:g.clock+361}],[{...s,wear:0}],[{...s,stage:8}],
    [{...s,stage:1,next:g.clock+10}],[{...s,walls:[save.structures.find(b=>b.type==='bedroll').id]}],
    [{...s,sites:[{p:[0,50],lift:2},s.sites[1]]}],[{...s,walls:['same','same']}]])
    assert.throws(()=>validateSurvivor({...save,shelter}),/shelter/i)
  delete save.shelter
  assert(!world({saved:validateSurvivor(save)}).shelter)
})

test('extinguishing is atomic with full pockets and a new barricade remains at risk after departure',()=>{
  const g=camp()
  assert(shelterAction(g,'rescue'))
  g.equip={};g.bag={water:2,radio:119}
  assert(!shelterAction(g,'douse/0'))
  assert.deepEqual(g.bag,{water:2,radio:119})
  assert.equal(g.shelter[0].stage,1)
  assert(g.advance(1))
  g.bag={wall:1};g.camYaw=Math.PI
  assert(g.use('wall'))
  const wall=g.structures.at(-1)
  assert(g.advance(1))
  g.p=[-80,0]
  assert(g.advance(13))
  assert.equal(wall.hp,100)
  const save=structuredClone(g.snapshot())
  assert(validShelter(save.shelter,save))
  save.structures.at(-1).y+=3
  assert.throws(()=>validateSurvivor(save),/shelter/i)
})

test('ordinary buildings age on different days, affecting adoption condition and clearing on repair',()=>{
  const g=house(),room=g.space.room(g.p,g.y)
  assert.equal(facadeAge(g,room),0)
  const stages=[]
  for(let i=1;i<=20;i++){
    g.clock=i*1440
    stages.push(visibleWear(g,room))
  }
  assert.deepEqual([...new Set(stages)],[0,1,2,3])
  assert.equal(visibleWear(g,{...room,level:1}),0)
  assert.equal(visibleWear(g,{...room,ghost:true}),0)
  assert.equal(facadeAge({mode:'explore',day:20},room),0)
  assert.notEqual(facadeAge({mode:'survival',day:3},{salt:0}),facadeAge({mode:'survival',day:3},{salt:2}))
  const base=roomBatch(room),aged=roomBatch(room,false,undefined,visibleWear(g,room))
  assert(aged.indices.length>base.indices.length&&aged.indices.length<=base.indices.length+126)
  assert.match(shelterPanel(g),/64% condition/)
  assert(shelterAction(g,'claim'))
  assert.equal(g.shelter[0].condition,64)
  assert.equal(visibleWear(g,room),3)
  assert(g.give('wood')&&shelterAction(g,'repair/0'))
  assert.equal(visibleWear(g,room),0)
  const h=house({saved:validateSurvivor(structuredClone(g.snapshot()))})
  assert.equal(visibleWear(h,h.space.room(h.p,h.y)),0)
  assert.equal(h.shelter[0].condition,100)
})

test('weathering stays on solid strips outside the wall and away from openings',()=>{
  const wall={a:[0,0],u:[1,0],inward:[0,1],len:9,holes:[{x:2,w:1.5},{x:6,w:2,door:true}]}
  const room={walls:[wall],y:1.2,salt:457}
  const make=()=>{const m=new Batch();weatherFacade(m,room,3);return m.bake().data}
  const data=make()
  assert(data.length>0)
  assert.deepEqual(data,make())
  for(let i=0;i<data.length;i+=STRIDE){
    assert((data[i]>0&&data[i]<1.25)||(data[i]>7&&data[i]<9))
    assert(data[i+1]>room.y&&data[i+1]<room.y+2.6&&data[i+2]<0)
  }
  wall.holes=[{x:4.5,w:9}]
  assert.equal(make().length,0)
})
