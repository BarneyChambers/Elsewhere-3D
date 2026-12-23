import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,basis,dist,heading,sub,tile} from '../src/geo.js'
import {onStair} from '../src/stairs.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {sit,stand,restStep} from '../src/seating.js'
import {walkingGrid} from '../src/floor-space.js'
import {livingSpace} from '../src/garage-space.js'
import {advance,aimAt} from './fixture.mjs'
import {roomBatch} from '../src/interior.js'
import {STRIDE,T} from '../src/mesh.js'
import {interiorRun,positionInterior,visitRun,positionVisit} from '../src/benchmark-camera.js'

test('an interior visit is a fresh playable Explore start and a save can resume there',()=>{
  assert.equal(visitRun('toString'),undefined)
  const run=visitRun('kitchen'),start=JSON.parse(readFileSync(new URL('../assets/postcards/arcades.json',import.meta.url)))
  assert(!run.benchmark)
  assert.equal(run.mode,'explore')
  assert.equal(run.visit,'kitchen')
  assert(Number.isInteger(run.nonce)&&run.nonce>=0)
  assert.equal(run.seed,start.seed)
  const tileData=new Land(new World(start.seed)).generate(...start.p.map(tile),0)
  const game=new Game(start,run)
  game.integrate(structuredClone(tileData))
  game.readyAtSpawn(false)
  assert.throws(()=>positionInterior(game,'kitchen'),/benchmark/i)
  positionVisit(game,run.visit)
  assert(!game.interiorTest&&!game.benchmark&&game.walkView)
  const room=game.room
  assert(room.fittings.some(f=>f.type==='island'))
  const stool=room.fixtures.find(f=>f.place==='island')
  assert(stool)
  game.p=stool.stand
  assert(sit(game,stool))
  stand(game)
  const saved=JSON.parse(JSON.stringify(game.snapshot()))
  validateSurvivor(saved)
  const resume=new Game(start,{saved,nonce:run.nonce,mode:run.mode})
  resume.integrate(tileData)
  resume.readyAtSpawn(true)
  assert.equal(resume.room.id,room.id)
  assert(dist(resume.p,game.p)<.01)
  assert.throws(()=>positionVisit(new Game(start,{mode:'survival'}),'clinic'),/explore/i)
})

test('upstairs camera runs enter the requested flat or office through the live sector cache',()=>{
  for(const [card,keys] of [['arcades',['office','loft','gallery','kitchen','flat','music','records','collecting']],['bluehour',['gaming']]]){
    const start=JSON.parse(readFileSync(new URL('../assets/postcards/'+card+'.json',import.meta.url)))
    const g=new Game(start,{mode:'explore',benchmark:true,nonce:47})
    g.integrate(new Land(new World(start.seed)).generate(...start.p.map(tile),0))
    g.readyAtSpawn(false)
    for(const key of keys){
      const run=interiorRun(key)
      assert(run&&run.benchmark,key)
      assert.deepEqual(run.point,start.p)
      assert.equal(run.seed,start.seed)
      positionInterior(g,key)
      assert.equal(g.room.id,g.interiorTest.id)
      assert.equal(g.space.room(g.p,g.y),g.room)
      assert(!g.space.solid(g.p,g.y,.36))
      assert(g.room.id.includes('/level/'))
      if(key==='gallery')assert(g.room.gallery.deck&&g.pitch>.23)
      else if(key==='office')assert.equal(g.room.layout,'office')
      else if(key==='flat')assert(g.room.units.length&&g.street.endsWith('Studio B'))
      else if(key==='kitchen')assert(g.room.fittings.some(f=>f.type==='island'))
      else assert.equal(g.room.brief.activity,key==='loft'?'music':key)
    }
    g.space.solid=()=>true
    assert.throws(()=>positionInterior(g,keys[0]),/blocked/i)
  }
})

test('an indoor performance result identifies the room and distinguishes the test from the horde',async t=>{
  const {panel}=await import('../src/panels.js')
  const element={querySelectorAll:()=>[]}
  globalThis.document={getElementById:()=>element}
  t.after(()=>{delete globalThis.document})
  const result={interior:{label:'Studio B'},status:'Unattended',flags:[],details:{}}
  panel({panelId:'results',result})
  assert.match(element.innerHTML,/Studio B test/)
  assert.match(element.innerHTML,/Unattended\s*\/\s*Interior/)
})

test('walk from B to C and back, use both studios, save and keep the doors, lights and contents separate',async()=>{
  const {unitAt,circuitMask}=await import('../src/room-power.js')
  const {fixtureLights}=await import('../src/local-lights.js')
  const run=visitRun('flat'),start=JSON.parse(readFileSync(new URL('../assets/postcards/arcades.json',import.meta.url)))
  assert(run)
  const data=new Land(new World(start.seed)).generate(...start.p.map(tile),0)
  function play(saved){
    const g=new Game(start,{...run,saved})
    g.integrate(structuredClone(data))
    g.readyAtSpawn(!!saved)
    if(!saved)positionVisit(g,'flat')
    g.updateContext()
    return g
  }
  let g=play()
  const r=g.room,z=unitAt(r,g.p)
  assert(z&&z.letter==='B'&&g.street.endsWith('Studio B'))
  const fixtures=r.fixtures.filter(f=>f.circuit===z.unit)
  assert.equal(fixtures.length,1)
  const key=z.unit,control=fixtures[0],q=basis(z.p,z.u)
  function walk(point){
    for(let i=0;i<660&&dist(g.p,point)>.127;i++){
      g.camYaw=heading(sub(point,g.p))
      advance(g,1/60,{w:true})
    }
    advance(g,.32)
    assert(dist(g.p,point)<.205,'blocked on '+point+' at '+g.p)
  }
  function use(item){
    aimAt(g,item.p,item.y)
    assert.equal(g.prompt?.item?.id,item.id)
    g.interact()
    advance(g,.64)
  }
  const grid=walkingGrid(r,r.door)
  assert(grid.walk(r.fittings))
  const lamps=()=>{
    const items=[]
    fixtureLights(items,g,g.room)
    return items
  }
  assert(lamps().some(l=>unitAt(r,l.p)))
  const normal=roomBatch(r)
  walk(grid.approach(z.switch))
  use(control)
  assert(g.unlit[key]&&!g.unlit[r.id])
  assert(!lamps().some(l=>unitAt(r,l.p)?.unit===key))
  const off=roomBatch(r,false,null,0,null,{circuitMask:circuitMask(g,r)})
  assert.equal(off.data.length,normal.data.length)
  let changed=0,preserved=0
  for(let i=0;i<normal.data.length;i+=STRIDE){
    if(![T.light,T.tube].includes(normal.data[i+8]))continue
    if(unitAt(r,[normal.data[i]+r.center[0],normal.data[i+2]+r.center[1]])?.unit===key){
      assert.equal(off.data[i+8],T.solid)
      changed++
    }else{
      assert.equal(off.data[i+8],normal.data[i+8])
      preserved++
    }
  }
  assert(changed>10&&preserved>10)
  const kitchen=r.fittings.find(f=>f.wing===key&&f.hob!=null)
  g.give('empty',1)
  const before=g.bag.water||0
  walk(q(1.478,.924))
  walk(q(1.463,-.668))
  walk(grid.approach(kitchen,kitchen.sink))
  use(r.fixtures.find(f=>f.id.startsWith(key+'/')&&f.type==='water'))
  assert.equal(g.bag.water,before+1)
  const save=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())),start.seed)
  g=play(save)
  assert.equal(unitAt(g.room,g.p).unit,key)
  assert.equal(g.bag.water,before+1)
  assert(g.unlit[key]&&!g.unlit[r.id])
  walk(q(1.492,-.67))
  walk(q(1.44,1.58))
  walk(grid.approach(z.switch))
  use(control)
  assert(!g.unlit[key])
  const axis=z.w/2-.795,front=q(axis,z.d/2-.83),outside=q(axis,z.d/2+.83)
  const findDoor=()=>g.room.pockets?.find(f=>f.id===key+'/door')
  const door=findDoor()
  assert(door,'the framed opening into a studio needs a working door')
  assert.equal(door.name,'Studio B')
  assert.equal(g.space.open.has(door.id),false)
  walk(front)
  assert(g.space.solid(door.p,g.y,.335))
  assert(g.space.cast(front,g.y+1.1,outside,g.y+1.1,.105)<.65)
  function operate(panel,d=door){
    aimAt(g,panel,g.y+d.handle)
    assert.equal(g.prompt?.action,'door',g.prompt?.label)
    assert.equal(g.prompt.item.id,d.id)
    g.interact()
    advance(g,1.86)
  }
  operate(door.p)
  assert(g.space.open.has(door.id))
  assert(!g.space.solid(door.p,g.y,.335))
  assert.equal(g.space.cast(front,g.y+1.1,outside,g.y+1.1,.105),1)
  const doorSave=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())),start.seed)
  g=play(doorSave)
  assert.equal(findDoor().id,door.id)
  assert(g.space.open.has(door.id))
  walk(front)
  walk(door.p)
  const pull=add(door.p,door.u,door.w*.5-door.travel-.074)
  operate(pull)
  assert(g.space.open.has(door.id),'cannot close across the survivor')
  walk(outside)
  aimAt(g,door.p,g.y+1.1)
  assert.notEqual(g.prompt?.item?.id,door.id,'look through an empty doorway')
  operate(pull)
  assert(!g.space.open.has(door.id))
  assert(g.space.solid(door.p,g.y,.335))
  assert(!unitAt(g.room,g.p)&&!g.street.includes('Studio B'))
  assert.equal(g.room.id,r.id)

  // The entire common corridor is walked using held movement keys.
  // Both studios have similar appliances and independently saved stock.
  const c=r.units.find(f=>f.letter==='C'),entry=r.pockets.find(d=>d.id===c.unit+'/door')
  const local=basis(c.p,c.u),x=c.w/2-.795,entryC=local(x,c.d/2+.87),hallC=local(x,c.d/2-.87)
  const switchC=r.fixtures.find(f=>f.circuit===c.unit)
  const desk=r.fixtures.find(f=>f.place==='desk'&&f.id.startsWith(c.unit+'/'))
  const fridge=unit=>r.containers.find(f=>f.fitting==='fridge'&&f.id.startsWith(unit+'/'))
  // Follow the aisle behind the coffee table, then turn in to C.
  const turn=add(entryC,entry.out,1.46)
  walk(outside)
  walk(turn)
  walk(entryC)
  assert(!unitAt(r,g.p))
  operate(entry.p,entry)
  walk(entryC)
  walk(hallC)
  assert(g.street.endsWith('Studio C'))
  walk(grid.approach(c.switch))
  use(switchC)
  assert(g.unlit[c.unit]&&!g.unlit[key])
  walk(local(2.26,.47))
  use(fridge(c.unit))
  advance(g,1.18)
  assert(Object.hasOwn(g.cache,fridge(c.unit).id))
  assert(!Object.hasOwn(g.cache,fridge(key).id))
  walk(local(1.75,-.57))
  walk(desk.stand)
  use(desk)
  advance(g,1.73)
  assert.equal(g.seat?.phase,'idle')
  assert.equal(g.prompt?.action,'rise')
  g.interact()
  advance(g,1)
  assert(!g.seat&&!g.space.solid(g.p,g.y,.33))
  const inC=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())),start.seed)
  g=play(inC)
  assert.equal(unitAt(g.room,g.p).unit,c.unit)
  assert(g.unlit[c.unit]&&!g.unlit[key])
  assert(g.space.open.has(entry.id)&&!g.space.open.has(door.id))
  assert(Object.hasOwn(g.cache,fridge(c.unit).id)&&!Object.hasOwn(g.cache,fridge(key).id))
  walk(local(1.75,-.57))
  walk(local(2.26,.47))
  walk(hallC)
  walk(entryC)
  operate(add(entry.p,entry.u,entry.w*.5-entry.travel-.074),entry)
  assert(!g.space.open.has(entry.id))
  walk(entryC)
  walk(turn)
  walk(outside)
  operate(door.p)
  walk(outside)
  walk(front)
  assert.equal(unitAt(g.room,g.p).unit,key)
  assert(g.unlit[c.unit]&&!g.unlit[key])
  assert(g.space.open.has(door.id)&&!g.space.open.has(entry.id))
  assert.equal(g.bag.water,before+1)
})

test('sitting in eye-level view preserves the table sightline and leaves manual look free',()=>{
  for(const {g,r,fixtures} of flats()){
    const chair=fixtures.find(f=>f.place==='table')
    if(!chair)continue
    g.walkView=true
    face(g,r,chair.stand,chair)
    const {camYaw,pitch}=g
    assert(sit(g,chair))
    for(let i=0;i<115;i++)restStep(g,{},1/60)
    assert.equal(g.seat.phase,'idle')
    assert.equal(g.camYaw,camYaw)
    assert.equal(g.pitch,pitch)
    g.camYaw+=.31
    restStep(g,{},1/60)
    assert.equal(g.camYaw,camYaw+.31)
    stand(g)
    for(let i=0;i<80&&g.seat;i++)restStep(g,{},1/60)
    assert(!g.seat)
    g.walkView=false
    face(g,r,chair.stand,chair)
    assert(sit(g,chair)&&g.seat.view)
    g.walkView=true
    restStep(g,{},1/60)
    assert(!g.seat.view)
    return
  }
  assert.fail('No dining chair')
})

test('eye-level sitting turns away from the backrest without overriding free look',()=>{
  for(const {g,r,fixtures} of flats()){
    const chair=fixtures.find(f=>f.type==='seat'&&f.backrest&&f.depth>0&&
      !g.space.solid(add(f.p,f.front,f.depth*.5+.438),r.y,.34))
    if(!chair)continue
    const front=heading(chair.front)
    g.walkView=true
    g.p=add(chair.p,chair.front,chair.depth*.5+.438)
    g.y=r.y
    g.room=r
    g.camYaw=g.yaw=front+Math.PI-.14
    g.pitch=.62
    assert(sit(g,chair))
    const yaw=g.camYaw
    restStep(g,{},1/60)
    assert.ok(Math.abs(g.camYaw-yaw)<.02,'no initial snap')
    for(let i=0;i<115;i++)restStep(g,{},1/60)
    assert.equal(g.seat.phase,'idle')
    assert.ok(Math.abs(Math.cos(g.camYaw-front)-1)<.00001)
    assert.ok(g.pitch<.4)
    stand(g)
    for(let i=0;i<80&&g.seat;i++)restStep(g,{},1/60)
    assert(!g.seat)
    for(const choice of ['mouse','keyboard','switch','forward','stool']){
      g.camYaw=choice==='forward'?front-.43:yaw
      g.pitch=.51
      g.walkView=true
      const seat=choice==='stool'?{...chair,backrest:false}:chair
      assert(sit(g,seat))
      restStep(g,{},1/60)
      if(choice==='mouse')g.pitch+=.001
      if(choice==='keyboard')g.camYaw-=.002
      if(choice==='switch')g.walkView=false
      const {camYaw,pitch}=g
      for(let i=0;i<115;i++)restStep(g,{},1/60)
      assert.equal(g.camYaw,camYaw)
      assert.equal(g.pitch,pitch)
      stand(g)
      for(let i=0;i<80&&g.seat;i++)restStep(g,{},1/60)
      assert(!g.seat)
    }
    return
  }
  assert.fail('No accessible seat with a backrest')
})

test('a nearby threat interrupts sitting at a dining chair without trapping the survivor',()=>{
  for(const {g,r,fixtures} of flats()){
    const chair=fixtures.find(f=>f.place==='table')
    if(!chair)continue
    face(g,r,chair.stand,chair)
    g.interact()
    assert(g.seat)
    g.horde.nearest=2.33
    restStep(g,{},1/60)
    assert(!g.seat)
    assert(!g.space.solid(g.p,g.y,.33))
    assert(dist(chair.stand,g.p)<.02)
    return
  }
  assert.fail('No dining chair')
})

test('walk in off Rua do Porto, go upstairs, use the switch and sink, reload and walk back out',()=>{
  const start=JSON.parse(readFileSync(new URL('../assets/postcards/porcelain.json',import.meta.url)))
  const sector=new Land(new World(start.seed)).generate(...start.p.map(tile),0)
  const id='p0/-102/16/b1x6qll8~aaaab/lot2-0'
  const door=sector.doors.find(d=>d.id===id),s=sector.rooms.find(r=>r.id===id).stairs
  start.p=add(door.p,door.out,1.55)
  function play(saved){
    const game=new Game(start,{mode:'explore',nonce:start.nonce,saved})
    game.integrate(structuredClone(sector))
    game.readyAtSpawn(!!saved)
    game.updateContext()
    return game
  }
  let g=play()
  const trace=action=>action+' in '+(g.room?.id||'street outside '+id)+' at '+[...g.p,g.y].join(', ')
  // These are waypoints in the stair frame, not player positions. Every metre
  // including the landing and the threshold goes through normal movement.
  function walk(point){
    const where=()=>trace('W toward '+point.join(', '))
    for(let frame=0;frame<300&&dist(g.p,point)>.16;frame++){
      g.camYaw=heading(sub(point,g.p))
      advance(g,1/60,{w:true})
    }
    advance(g,.32)
    assert(dist(g.p,point)<.22,where())
  }
  const to=(x,z)=>walk(onStair(s,x,z))
  function flights(sign){
    const lane=sign*s.half/2
    to(-.89,lane)
    to(s.run+.68,lane)
    to(s.run+.68,-lane)
    to(-.89,-lane)
  }
  function use(item){
    aimAt(g,item.p,item.y)
    assert.equal(g.prompt?.item?.id,item.id,trace('Aim at '+item.id))
    g.interact()
    advance(g,1.25)
  }
  g.give('empty',1)
  const water=g.bag.water||0
  assert(!g.room)
  use({...door,y:door.y+1.2})
  assert(g.space.open.has(id),trace('Open'))
  to(0,4)
  assert.equal(g.room?.id,id,trace('Enter'))
  to(-.92,2.13)
  flights(1)
  assert.equal(g.room?.id,id+'/level/1',trace('Ascend'))
  const top=g.room,grid=walkingGrid(livingSpace(top,top.garage),top.door)
  assert(grid.walk(top.fittings))
  walk(grid.approach(top.switch))
  use(top.fixtures.find(f=>f.type==='switch'))
  assert(g.unlit[top.id],trace('Lights off'))
  to(-.9,2.03)
  to(1.69,2.12)
  to(1.64,7.39)
  const unit=top.fittings.find(f=>f.hob!=null)
  walk(grid.approach(unit,unit.sink))
  use(top.fixtures.find(f=>f.type==='water'))
  assert.equal(g.bag.water,water+1,trace('Fill'))
  const before=g.p
  g=play(validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())),start.seed))
  assert.equal(g.room?.id,top.id,trace('Resume'))
  assert(dist(before,g.p)<.025)
  assert.equal(g.bag.water,water+1)
  assert(!g.bag.empty)
  assert(g.unlit[top.id]&&!g.unlit[id])
  to(1.64,7.39)
  to(1.69,2.12)
  to(-.9,2.03)
  flights(-1)
  assert.equal(g.room?.id,id,trace('Descend'))
  to(-.92,2.13)
  to(0,4)
  walk(start.p)
  assert(!g.room,trace('Exit'))
})

// Cache only the cold streamed sector. Each game must be free to mutate
// doors, fixtures, upper-floor caches, loot and state without sharing them.
const cold=new Map()
function* flats(mode='survival'){
  for(const name of ['porcelain','greenway','dial','spice']){
    const start=JSON.parse(readFileSync(new URL('../assets/postcards/'+name+'.json',import.meta.url)))
    const g=new Game(start,{mode})
    if(!cold.has(name))cold.set(name,new Land(new World(start.seed)).generate(...start.p.map(tile),0))
    const t=structuredClone(cold.get(name))
    g.integrate(t)
    for(const b of t.rooms){
      if(!b.fittings)continue
      const door=t.doors.find(d=>d.id===b.id)
      for(let i=0;i<(b.stairs?.levels||1);i++){
        const r=g.space.level(b,i)
        if(!r.brief||r.store||r.type!=='home')continue
        const floor=i?r:t,entry=i?r.door:add(r.door,door.out,-.87)
        const grid=walkingGrid(livingSpace(r,r.garage),entry)
        assert(grid.walk(r.fittings),r.id)
        const here=o=>o.room===r.id
        yield {g,r,grid,fixtures:floor.fixtures.filter(here),loot:floor.containers.filter(here)}
      }
    }
  }
}

function face(g,r,p,item){
  assert(p,r.id+' missing approach')
  g.p=p;g.y=r.y;g.room=g.space.room(p,r.y)
  assert.equal(g.room?.id,r.id)
  assert(!g.space.solid(p,r.y,.32),r.id+' blocked')
  aimAt(g,item.p,item.y)
  assert.equal(g.prompt?.item?.id,item.id,r.id+' aiming at '+item.name+' got '+g.prompt?.label)
}

test('aim separately at the sink and hob, fill a bottle and cook on occupied ground and upper floors',()=>{
  let ground=0,upper=0
  for(const {g,r,grid,fixtures} of flats()){
    const unit=r.fittings.find(f=>f.hob!=null)
    if(!unit)continue
    const tap=fixtures.find(f=>f.type==='water'),stove=fixtures.find(f=>f.type==='stove')
    assert.ok(stove,r.id+' missing stove')
    assert.notEqual(stove.id,tap.id)
    assert(dist(tap.p,add(unit.p,unit.u,unit.sink))<1e-4)
    assert(dist(stove.p,add(unit.p,unit.u,unit.hob))<1e-4)
    g.bag={empty:1,water:1,herbs:3,beans:2,rice:1,dirty:1};g.reindex()
    face(g,r,grid.approach(unit,unit.sink),tap)
    g.interact()
    assert(!g.bag.empty,r.id+' dry sink')
    let panel
    g.onPanel=(name,opts)=>{panel=[name,opts.group]}
    face(g,r,grid.approach(unit,unit.hob),stove)
    g.interact()
    assert.deepEqual(panel,['craft','Cooking'])
    assert.equal(g.hob?.id,stove.id,r.id)
    g.craft('stew')
    assert.equal(g.bag.stew,2,r.id)
    const previous=g.rules
    g.rules={...g.rules,power:0}
    assert.equal(g.hob,undefined,'an outage must stop an electric hob')
    g.interact()
    assert.match(g.prompt.label,/power/i)
    g.rules=previous
    g.room=null
    assert.equal(g.hob,undefined)
    g.room=r;g.y+=3
    assert.equal(g.hob,undefined)
    if(r.level)upper++
    else ground++
    if(ground>=6&&upper>=8)break
  }
  assert(ground>0&&upper>0)
})

test('a hearth needs timber, stays lit through a save and goes cold after seven game hours',()=>{
  const room='house/level/1',hearth={id:room+'/hearth',room,p:[.8,0],y:.63,type:'stove',hearth:true,name:'Cook at the hearth'}
  const start={seed:'Home',p:[0,0],town:'House',centre:[0,0],yaw:0}
  const place=g=>{
    g.p=[0,0];g.y=0;g.rules={...g.rules,power:0}
    g.room={id:room,level:1,fixtures:[hearth],containers:[]}
    g.space.room=()=>g.room
    aimAt(g,hearth.p,hearth.y)
    return g
  }
  const g=place(new Game(start))
  g.bag={wood:1}
  assert.match(g.prompt.label,/timber/i)
  assert(!g.hob)
  g.interact()
  assert(!g.bag.wood)
  assert.equal(g.hob.id,hearth.id)
  const next=place(new Game(start,{saved:structuredClone(g.snapshot())}))
  assert.equal(next.hob.id,hearth.id)
  next.clock+=420
  assert(!next.hob)
  next.interact()
  assert(!next.hob)
})

function lit(batch){
  let count=0
  for(let i=8;i<batch.data.length;i+=STRIDE)if(batch.data[i]===T.light)count++
  return count
}
test('each island stool clears the counter and entrance benches give a seat beside the door',()=>{
  let stools=0,benches=0
  for(const {g,r,fixtures,grid} of flats()){
    for(const f of r.fittings){
      if(f.type==='island'){
        const seats=fixtures.filter(c=>c.place==='island')
        assert.equal(seats.length,f.stools,r.id+' kitchen seats')
        for(const chair of seats){
          face(g,r,chair.stand,chair)
          assert(sit(g,chair),chair.id)
          stand(g)
          stools++
        }
      }else if(f.type==='benchSeat'&&f.boots){
        const bench=fixtures.find(o=>o.type==='seat'&&o.p===f.p)
        assert(bench,r.id+' entry bench')
        face(g,r,grid.approach(f),bench)
        assert(sit(g,bench),bench.id)
        stand(g)
        benches++
      }
    }
  }
  assert(stools>12&&benches>6)
})

test('desk drawers stay searchable beside playable desk and dining chairs on both storeys',()=>{
  const used=new Set()
  let count=0,shown=0
  for(const {g,r,fixtures,loot} of flats('explore')){
    for(const f of r.fittings)shown+=f.chairs||(f.chair?1:0)
    for(const chair of fixtures.filter(f=>f.type==='seat'&&['desk','table'].includes(f.place))){
      count++
      const key=chair.place+(r.level?'-upper':'-ground')
      face(g,r,chair.stand,chair)
      assert(sit(g,chair),chair.id+' unusable aisle')
      stand(g)
      if(chair.place==='desk'){
        const drawers=loot.find(o=>o.id===chair.unit)
        assert(drawers,chair.id)
        face(g,r,chair.stand,drawers)
        face(g,r,chair.stand,chair)
      }
      if(used.has(key))continue
      g.interact()
      assert(g.seat,chair.id+' cannot sit')
      advance(g,2.25)
      assert.equal(g.seat?.phase,'idle',chair.id)
      assert.equal(g.prompt?.action,'rise')
      assert(dist(g.p,chair.stand)<.02)
      const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())),g.seed)
      assert(!g.space.solid(saved.p,r.y,.33))
      assert(dist(saved.p,chair.stand)<.02)
      g.interact()
      advance(g,1)
      assert(!g.seat&&!g.space.solid(g.p,g.y,.33))
      used.add(key)
    }
  }
  assert(shown>=450,'too few places to sit ('+shown+')')
  assert.equal(count,shown,count+' usable of '+shown+' visible chairs')
  assert.deepEqual([...used].sort(),['desk-ground','desk-upper','table-ground','table-upper'])
})

test('beds and lounge seats can be aimed at around light wells and floor lamps',()=>{
  let beds=0,seats=0
  for(const {g,r,grid,fixtures} of flats())for(const f of r.fittings){
    if(!['bed','cot','couch','armchair','sofa'].includes(f.type))continue
    const item=fixtures.find(o=>o.p===f.p)
    assert(item,r.id+' '+f.type)
    face(g,r,grid.approach(f),item)
    if(item.type==='bed')beds++
    else{
      assert(sit(g,item),item.id+' no landing')
      stand(g)
      seats++
    }
  }
  assert(beds>100&&seats>100)
})

test('a real switch faces the player, changes emitted light and survives a reload independently per floor',()=>{
  let found=0,upper=0
  for(const {g,r,grid,fixtures} of flats()){
    if(!r.luminaires||r.brief.radial)continue
    const control=fixtures.find(f=>f.type==='switch')
    assert(control,r.id+' missing switch')
    const p=grid.approach(r.switch)
    face(g,r,p,control)
    assert.match(g.prompt.label,/off/i)
    if(r.level)upper++
    // Check aiming on every installation. Render and round-trip a smaller
    // sample, including the alternative mounting points on tight floors.
    if(++found>8&&!r.switch.newel&&!r.switch.pull)continue
    const data=roomBatch(r)
    assert(lit(data)>0)
    g.interact()
    assert.match(g.prompt.label,/on/i)
    const dark=roomBatch(r,false,undefined,0,undefined,{dark:true})
    assert.equal(lit(dark),0)
    const start={seed:g.seed,p:g.p,town:g.town,centre:g.centre,yaw:g.yaw}
    const next=new Game(start,{saved:structuredClone(g.snapshot())})
    assert.equal(next.unlit[r.id],true)
    assert(!next.unlit[r.id+'/level/2'])
    g.interact()
    assert(!g.unlit?.[r.id])
  }
  assert(found>8&&upper>0,'too few flats with accessible switches')
})

test('the central sofa group leaves a working dining area for the household',async()=>{
  const {residence}=await import('../tools/interior-samples.js')
  for(const i of [7,31,58,66,71,101,108]){
    const {room,parcel}=residence(i)
    assert(room.zones.some(z=>z.role==='conversation'),parcel.seed+' lost its sofa group')
    const table=room.fittings.find(f=>f.group==='dining'&&f.type==='table')
    assert(table?.chairs>=Math.min(room.brief.people,4),parcel.seed+' missing dining seats')
    assert(table.chairs>=2&&table.chairs<=6)
  }
})
