import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {tile,dist,add,area,heading,line,point,polygon} from '../src/geo.js'
import {residentialDrives} from '../src/garage-plans.js'
import {garageDrop,inBay,inGarage,livingSpace} from '../src/garage-space.js'
import {reserved} from '../src/stairs.js'
import {Space} from '../src/space.js'
import {bodyContact} from '../src/body-contact.js'
import {Game} from '../src/game.js'
import {moveCar} from '../src/car-impact.js'
import {carSpec} from '../src/range.js'
import {openAmount} from '../src/interaction.js'
import {parkHomeCars} from '../src/garage-parking.js'
import {aimAt} from './fixture.mjs'

const seed='Hollow-18PWFT0',land=new Land(new World(seed))
// Different streets of Wrenwall, all within a single regional style.
const grove=[-3720973.535,8773173.306],york=[-3722312.125,8773486.423]
const generate=p=>land.generate(...p.map(tile),0)
const sectors=[generate(grove),generate(york),generate(add(york,[1,0],128))]
const houses=t=>t.rooms.filter(q=>!q.level&&q.type==='home')

test('neighbouring houses share upkeep, but poorer and wealthier streets keep their local architecture',()=>{
  const low=houses(sectors[0]),high=houses(sectors[1])
  assert(low.length>=10&&high.length>=8)
  assert(low.filter(r=>r.tier===-1).length>low.length*.7)
  assert(high.filter(r=>r.tier===1).length>high.length*.7)
  assert([...low,...high].every(r=>r.architecture==='timber'))
  assert(low.some(r=>r.layout==='shared'&&r.finish.shade==='pendant'))
  assert(high.some(r=>r.layout==='parlour'&&r.finish.shade!=='pendant'))
  for(const street of [low,high])assert(new Set(street.map(r=>r.layout)).size>=4)
  const reverse=new Land(new World(seed))
  reverse.generate(tile(grove[0])+1,tile(grove[1]),0)
  const revisit=reverse.generate(...grove.map(tile),0)
  assert.deepEqual(revisit.doors,sectors[0].doors)
  assert.deepEqual(revisit.drives,sectors[0].drives)
})

test('garages are inside the footprint, clear of stairs, furnishings, traffic lanes and street props',()=>{
  const space=new Space()
  for(const t of sectors)space.add(t)
  const drives=new Map(sectors.flatMap(t=>t.drives||[]).map(f=>[f.id,f]))
  let count=0
  for(const t of sectors){
    assert(!t.features.some(f=>f.localDrive||f.id?.endsWith('/garage-drive')))
    for(const door of t.doors.filter(d=>d.roller)){
      const r=t.rooms.find(v=>v.id===door.room),bay=r.garage
      assert(t.doors.some(d=>d.id===r.id&&!d.roller))
      assert(t.containers.some(o=>o.room===r.id&&o.kind==='tools'&&o.place==='workshop'))
      const free=livingSpace(r,bay)
      assert(Math.abs(Math.abs(area(free.p))+bay.width*bay.d-Math.abs(area(r.p)))<.0001)
      assert(!r.stairs||!reserved(r.stairs,bay.p,bay.u,bay.width,bay.d))
      assert(!r.fittings.some(o=>inBay(bay,o.p,o.u,o.w,o.d)))
      assert(inGarage(r,bay.p)&&!inGarage({...r,level:1},bay.p))
      const path=drives.get(r.id+'/garage-drive')
      // A building is owned by its centre. Its driveway can belong to a neighbour.
      if(!path)continue
      assert.deepEqual(path.p[0],door.p)
      assert.equal(path.tags.service,'driveway')
      assert.equal(path.tags.surface,r.tier>0?'paving_stones':r.tier<0?'compacted':'asphalt')
      const end=dist(...path.p),length=(end+5.78)*.5,mid=add(door.p,door.out,end-length)
      space.each(mid,length+2.08,s=>{
        const y=space.height(s.a)
        if(s.door===door.id||s.y>y+2.15||s.y+s.h<y+.14)return
        assert(!bodyContact(mid,door.out,s,length,1.09),r.name+' blocked')
      })
      count++
    }
  }
  assert(count>=15)
})

test('long barriers and the closing edge of a water polygon still veto a driveway',()=>{
  const f=polygon('villa',[[0,0],[16,0],[16,11],[0,11]],{building:'house','building:levels':1})
  const door=point('villa/door',[2.13,0],{entrance:'yes'})
  const path=line('villa/access',[[2.13,0],[2.13,-10]],{highway:'footway'})
  const road=line('lane',[[-18,-10],[28,-10]],{highway:'residential',width:6})
  const generate=obstacle=>{
    const fs=[f,door,path,road,obstacle]
    const tile={seed:147,box:[-40,-36,40,36],fs,blocks:[f],paths:[path,road],pois:[],
      ids:new Map(fs.map(q=>[q.id,q]))}
    residentialDrives(tile,{fs})
    return tile.garages.get(f.id)
  }
  const bank=Array.from({length:65},(_,i)=>[16+i,-4])
  assert(generate(line('bank',bank,{barrier:'wall'})))
  assert(!generate(line('bank',[...bank,[9,-4]],{barrier:'wall'})))
  const shore=[...bank.slice(0,61),[76,-50],[-12,-50],[-12,-4],[9,-4]]
  assert(!generate(polygon('lake',shore,{natural:'water'})))
})

test('use the panel, park, step out, close from inside and drive again after reloading',()=>{
  const start={seed,town:'Wrenwall',p:grove,centre:grove,yaw:0}
  const t=generate(grove),g=new Game(start,{mode:'explore'})
  const d=t.doors.find(o=>o.roller&&dist(o.p,grove)<.01)
  // Reproduce an empty bay in a save from before domestic parking.
  g.integrate({...t,vehicles:t.vehicles.filter(v=>v.homeGarage!==d.room)})
  const r=t.rooms.find(o=>o.id===d.room)
  const aim=(p,look,y=1.205)=>{
    g.p=p;g.y=g.space.ground(p);g.room=g.space.room(p,g.y)
    aimAt(g,look,d.y+y)
    return g.prompt?.item?.id
  }
  const outside=add(d.p,d.out,1.8)
  const entrance=()=>g.space.cast(outside,d.y+1.1,r.garage.p,d.y+1.1,.22)
  assert(entrance()<.52)
  assert.equal(aim(outside,d.p),d.id)
  g.interact()
  assert(g.space.open.has(d.id))
  g.time+=.5
  assert(openAmount(g,d)>0&&openAmount(g,d)<1)
  g.time++
  assert(entrance()>.99)
  assert.notEqual(aim(outside,d.p),d.id,'do not close through an empty opening')
  const switchSide=Math.sign(r.garage.offset)
  assert.equal(aim(add(d.p,d.u,-switchSide*1.24),d.button),d.id)
  g.interact()
  assert(g.space.open.has(d.id),'player in threshold')
  const pavement=add(d.button,d.out,1.63)
  assert.equal(aim(pavement,d.button),d.id)
  const u=d.out.map(v=>-v),p=add(d.p,d.out,3.51)
  const v={id:'garage-test',model:1,p,u,y:g.space.height(p),v:0,lateral:0,spin:0,fuel:40,hp:100,
    yaw:heading(u),type:'car',parked:true,modified:true}
  g.vehicles[v.id]=v;g.reindex()
  const spec=carSpec(v)
  for(let i=17;i>=-17;i--){
    const goal=add(d.p,d.out,i*.2)
    assert(moveCar(g,v,u,goal.slice(),spec)&&dist(v.p,goal)<.005,'clear route from the street')
    g.space.reposition(v)
    if(i===0){
      assert.equal(aim(pavement,d.button),d.id)
      g.interact()
      assert(g.space.open.has(d.id),'vehicle in threshold')
    }
  }
  g.driving=v.id;g.p=v.p.slice();g.y=v.y
  g.drive(v)
  assert.equal(g.driving,null)
  g.board=null
  assert.equal(aim(g.p,v.p,.92),v.id)
  assert(inGarage(g.room,g.p)&&Math.abs(g.y-d.y+garageDrop)<.001)
  assert.equal(aim(add(add(d.inner,d.u,switchSide*.47),d.out,-1.1),d.inner),d.id)
  g.interact();g.time+=1.5
  assert(!g.space.open.has(d.id))
  assert(entrance()<.52)
  const wall=add(r.garage.p,d.u,switchSide*d.w*.74)
  const spot=g.space.safeSpot(wall,.41,true,5,r)
  assert(spot&&inGarage(r,spot),'exit remains inside, even beside a thin wall')
  const h=new Game(start,{mode:'explore',saved:g.snapshot()})
  h.integrate(generate(grove))
  h.readyAtSpawn(true)
  assert(!h.space.open.has(d.id))
  assert.equal(h.room?.id,r.id)
  assert.deepEqual(h.vehicles[v.id].p,v.p)
  assert(!Object.values(h.vehicles).some(v=>v.homeGarage===d.room),'no new car on top of the saved one')
  aimAt(h,v.p,v.y+.91)
  h.interact()
  assert.equal(h.driving,v.id)
})

test('about seven garages in ten are occupied, with stable private cars and clear working space',()=>{
  const t=sectors[0],r=t.rooms.find(q=>q.garage)
  const sample={seed:t.seed,key:t.key,vehicles:[],rooms:Array.from({length:5000},(_,i)=>({
    ...r,id:'residence/'+i,tier:i%3-1,garage:{...r.garage,width:3.94,w:3.379}
  }))}
  parkHomeCars(sample)
  assert(sample.vehicles.length>3300&&sample.vehicles.length<3700)
  assert(new Set(sample.vehicles.map(v=>v.variant)).size>120)
  assert(new Set(sample.vehicles.map(v=>v.scheme)).size>25)
  const later={...sample,rooms:sample.rooms.slice().reverse(),vehicles:[]}
  parkHomeCars(later)
  assert.deepEqual(sample.vehicles,later.vehicles.reverse())
  let occupied=0,bays=0
  for(const t of sectors)for(const r of t.rooms){
    if(!r.garage)continue
    bays++
    const v=t.vehicles.find(o=>o.homeGarage===r.id)
    if(!v)continue
    occupied++
    const bay=r.garage,s=carSpec(v)
    assert(!t.caravans.some(o=>o.puller===v.id)&&v.operator==null)
    assert(inGarage(r,v.p)&&v.y===r.y-garageDrop&&heading(bay.out)===v.yaw)
    const length=s.halfLength?s.halfLength+.066:2.23
    const depth=dist(v.p,bay.door)
    assert(depth-length>.71&&bay.d-.77-depth-length>.71)
    for(const wall of t.solids){
      if(wall.y>v.y+s.roof||wall.y+wall.h<v.y+.12)continue
      assert(!bodyContact(v.p,bay.out,wall,length,s.halfLength?s.halfWidth+.064:.965),v.id)
    }
  }
  assert(occupied>5&&occupied<bays)
})

test('open a stocked garage, enter, drive through the shutter and keep one vehicle across streaming and saves',()=>{
  const t=generate(grove),d=t.doors.find(o=>o.roller&&dist(o.p,grove)<.01)
  const data=t.vehicles.find(o=>o.homeGarage===d.room)
  const start={seed,town:'Wrenwall',p:add(d.p,d.out,1.63),centre:grove,yaw:0}
  const g=new Game(start,{mode:'explore'})
  g.integrate(t)
  const v=g.vehicles[data.id]
  assert(v.hp===100&&v.fuel>=30&&v.parked)
  assert(!g.canReachCar(v))
  g.y=g.space.ground(g.p)
  aimAt(g,d.p,d.y+1.1)
  g.interact();g.time+=1.5
  assert(g.space.open.has(d.id))
  g.p=add(d.p,d.out,-.36)
  g.y=g.space.ground(g.p);g.room=g.space.room(g.p,g.y)
  aimAt(g,v.p,v.y+.88)
  assert.equal(g.prompt?.item?.id,v.id)
  g.interact()
  assert.equal(g.driving,v.id)
  g.board=null
  for(let i=1;i<=34;i++){
    const goal=add(data.p,d.out,i*.2)
    assert(moveCar(g,v,v.u,goal.slice(),carSpec(v))&&dist(v.p,goal)<.005,'exit '+i)
    g.space.reposition(v)
  }
  const p=v.p.slice()
  assert(!inGarage(g.room,p))
  g.p=p.slice();g.y=v.y
  g.drive(v)
  assert(!g.driving)
  g.unload(t.key);g.integrate(generate(grove))
  assert.deepEqual(g.vehicles[v.id].p,p)
  const h=new Game(start,{mode:'explore',saved:JSON.parse(JSON.stringify(g.snapshot()))})
  h.integrate(generate(grove))
  assert.deepEqual(h.vehicles[v.id].p,p)
  assert.equal(Object.values(h.vehicles).filter(o=>o.homeGarage===d.room).length,1)
  const legacy=new Game({...start,p:data.p},{mode:'explore'})
  legacy.integrate(t)
  assert(!legacy.vehicles[data.id],'a survivor saved inside the bay keeps the floor')
})
