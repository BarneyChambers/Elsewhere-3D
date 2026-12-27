import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {add,dist,dot,facing,normal,sub,tile} from '../src/geo.js'
import {aimAt,advance,flat,world} from './fixture.mjs'
import {recoverParking} from '../src/parking.js'
import {carSpec} from '../src/range.js'
import {carPair} from '../src/car-pair.js'

const seed='Salt-1XQQGTC',gables=[2239946.151,446727.441]
const pickup='p0/42/8/inner/3/22/2'
const town=new Land(new World(seed))
const generateStreet=()=>town.generate(...gables.map(tile),0,'coarse')
let gablesStreet
const street=()=>structuredClone(gablesStreet??=generateStreet())

test('correct a stranded driver only for a deep fence overlap beside a clear road',()=>{
  const frozen={p:[0,0],u:[0,-1],y:0,model:0,id:'driver',hp:80,v:0}
  const span=z=>({a:[-2,z],b:[2,z],span:['rail'],r:.055,y:0,h:.94})
  const scene=(...obstacles)=>{
    const d=flat(0,0,obstacles)
    d.features=[{kind:'line',p:[[-12,-5],[12,-5]],tags:{highway:'residential'}}]
    return world({mode:'explore'},d).space
  }
  for(const [obstacles,v] of [
    [[span(-.44)],{v:.01}],[[span(-.44)],{tow:'trailer'}],[[span(-.44)],{tumble:{}}],
    [[span(-2.11)],{}],[[span(-.44),span(-6.3)],{}],[[{...span(-.4),span:null}],{}]]){
    const car={...frozen,...v}
    assert.equal(recoverParking(scene(...obstacles),car),undefined)
    assert.deepEqual(car,{...frozen,...v})
  }
  const v=structuredClone(frozen)
  assert.deepEqual(recoverParking(scene(span(-.44)),v),[0,-5])
  assert.deepEqual(v,{...frozen,p:[0,-5]})
})

test('the pickup on the Gables street can be entered and driven from the pavement',()=>{
  const d=street()
  const g=world({mode:'explore'},d)
  const v=g.vehicles[pickup]
  assert(v&&v.hp>0&&v.fuel>0,'the nearest intact parked vehicle must be usable')
  assert(dist(v.p,[2239949.706,446724.582])<.01)
  assert(!d.wrecks.some(w=>w.id===pickup))
  assert(!d.solids.some(s=>s.entity===pickup))
  assert(!d.containers.some(c=>c.id===pickup))
  const start=v.p.slice()
  for(const side of [-1,1]){
    g.p=add(v.p,normal(v.u),side*1.71)
    g.y=g.space.ground(g.p)
    if(g.space.solid(g.p,g.y,.33))continue
    aimAt(g,v.p,v.y+1.12)
    if(g.prompt?.item===v)break
  }
  assert.equal(g.prompt?.action,'car')
  assert.match(g.prompt.label,/Drive/)
  g.interact()
  assert.equal(g.driving,pickup)
  advance(g,2)
  advance(g,1.5,{w:true})
  assert(dist(v.p,start)>1.5)
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  assert.deepEqual(Object.keys(saved.vehicles),[pickup])
  assert(!('former' in saved.vehicles[pickup]))
  const restored=world({saved},street())
  const parked=restored.vehicles[pickup]
  assert.deepEqual(parked.p,v.p)
  assert.equal(restored.driving,pickup)
  assert.equal(parked.variant,v.variant)
  assert.equal(parked.fuel,v.fuel)
  assert.deepEqual(restored.cache['boot/'+pickup],g.cache['boot/'+pickup])
  restored.unload(d.key)
  restored.integrate(street())
  assert.equal(restored.space.decks.get(pickup).v,parked)
  assert(!restored.space.sectors.get(d.key).wrecks.some(w=>w.id===pickup))
})

test('new roadside spaces yield to the player and previously parked cars in old saves',()=>{
  const d=street(),bay=d.vehicles.find(v=>v.kerb)
  assert(bay)
  const saved={p:bay.p.slice()}
  assert(!world({saved},d).vehicles[bay.id])
  const car={id:'my-old-wagon',u:[1,0],yaw:Math.PI/2,p:bay.p.slice(),y:bay.y,model:1,modified:true,fuel:20,hp:72}
  const g=world({saved:{vehicles:{[car.id]:car}}},street())
  assert(!g.vehicles[bay.id])
  assert.equal(g.space.decks.get(car.id).v,car)
  g.unload(d.key)
  g.integrate(street())
  assert(!g.vehicles[bay.id])
  assert.equal(g.vehicles[car.id].hp,72)
  const fresh=world({},street())
  assert(fresh.vehicles[bay.id])
  assert(!('kerb' in fresh.vehicles[bay.id]))
  assert.deepEqual(fresh.snapshot().vehicles,{})
})

test('a pre-existing salvage boot or displaced shell survives streaming without a duplicate car',()=>{
  const d=street(),source=d.vehicles.find(v=>v.id===pickup)
  const saved={cache:{[pickup]:{coins:9}},salvaged:{[pickup]:true}}
  const g=world({saved},d)
  assert(!g.vehicles[pickup])
  assert(g.space.decks.get(pickup)?.wreck)
  assert.equal(d.solids.filter(s=>s.entity===pickup).length,4)
  const boot=d.containers.find(c=>c.id===pickup)
  assert.equal(boot.kind,'car')
  assert.deepEqual(g.peekLoot(boot),{coins:9})
  assert(g.salvaged[pickup])
  const shell=g.space.decks.get(pickup).v
  g.p=add(shell.p,normal(shell.u),1.72)
  g.y=g.space.ground(g.p)
  aimAt(g,shell.p,shell.y+1.08)
  assert.equal(g.prompt?.action,'search')
  assert.equal(g.prompt.item,boot)
  assert.match(g.prompt.label,/wreck/i)
  let panel
  g.onPanel=(name,item)=>{panel=[name,item]}
  g.interact()
  advance(g,2)
  assert.deepEqual(panel,['loot',boot])
  assert(!g.driving)
  const moved={id:pickup,p:[source.p[0]+9,source.p[1]],y:source.y,u:[1,0],yaw:Math.PI/2,
    model:2,modified:true,wreck:true}
  const restored=world({saved:{...saved,wreckage:{[pickup]:moved}}},street())
  assert(!restored.vehicles[pickup])
  assert.equal(restored.space.decks.get(pickup).v,moved)
  const sectors=Array.from(restored.space.sectors.values())
  assert(!sectors.flatMap(s=>s.containers).some(c=>c.id===pickup))
  assert(!sectors.flatMap(s=>s.wrecks).some(c=>c.id===pickup))
})

test('busy Gables gains usable street parking without double parking or obstructing the nearby doors',()=>{
  const d=street(),g=world({mode:'explore'},d)
  const cars=Object.values(g.vehicles)
  // The old layout had 10 vehicles on this 128 m block, including the wrecks.
  assert(d.wrecks.length+cars.length>=12)
  assert(cars.length>=10)
  assert.equal(new Set(cars.map(v=>v.id)).size,cars.length)
  for(const v of cars){
    for(const b of g.space.decks.values())if(b.v!==v)assert(!carPair(v,b,carSpec(v)),v.id+' overlaps '+b.v.id)
    for(const f of d.doors)assert(dist(f.p,v.p)>2.85)
  }
})

test('Gables parking varies both rows while keeping boot IDs, addresses and saved positions',()=>{
  const d=street(),again=generateStreet()
  const changed=d.vehicles.filter(v=>v.survey)
  assert(changed.some(v=>v.kerb))
  const source=changed.find(v=>v.former)
  assert(source)
  const {id,survey,p,yaw}=source
  assert.deepEqual(again.vehicles,d.vehicles,'regenerating the block keeps its gaps')
  for(const v of changed){
    const metres=dist(v.p,v.survey.p)
    assert(metres>.5&&metres<4)
    assert.deepEqual(v.p.map(tile),v.survey.p.map(tile))
    for(const b of [...d.vehicles,...d.wrecks])if(b.id!==v.id){
      assert(dist(v.p,b.p)>5.63)
      if(b.survey)assert(dist(v.p,b.survey.p)>5.63,'legacy position is still available')
    }
  }
  const fresh=world({},d)
  assert.deepEqual(fresh.vehicles[id].p,p)
  assert(!('survey' in fresh.vehicles[id]))
  assert.deepEqual(fresh.snapshot().vehicles,{})
  const door=add(p,normal(facing(yaw)),1.75)
  const g=world({saved:{p:door}},again)
  assert.deepEqual(g.vehicles[id].p,p,'resuming beside the passenger door leaves the car there')
  const restored=world({saved:{cache:{[id]:{coins:4}}}},street())
  const shell=restored.space.decks.get(id)
  assert(shell.wreck&&!restored.vehicles[id])
  assert.deepEqual(shell.v.p,survey.p,'legacy boot is still at the surveyed address')
  const next=street()
  const boot=next.vehicles.find(v=>v.id===id)
  const wagon={id:'old',u:[1,0],p:add(p,facing(yaw),Math.sign(dot(sub(p,survey.p),facing(yaw)))*4.7),
    y:boot.y,model:0,modified:true,yaw:Math.PI/2,hp:99}
  const loaded=world({saved:{vehicles:{old:wagon}}},next)
  assert.deepEqual(loaded.vehicles[id].p,survey.p,'reserved address avoids the parked wagon')
  assert.deepEqual(loaded.vehicles.old.p,wagon.p)
  assert(dist(loaded.vehicles[id].p,wagon.p)>5.68)
})

test('an empty run between driveways gets a visible car even on a narrow residential street',()=>{
  const p=[3968279.491,-1348942.228],u=facing(5.689773)
  const d=town.generate(...p.map(tile),0,'coarse'),g=world({saved:{p}},d)
  const car=Object.values(g.vehicles).find(v=>{
    const q=sub(v.p,p),along=dot(u,q)
    return along>5&&along<28&&Math.abs(dot(normal(u),q))<3.8
  })
  assert(car,'the snowy Blue hour high street has usable kerb space before the junction')
  assert(!g.space.solid(p,g.space.ground(p),.33))
  assert(d.doors.every(f=>dist(f.p,car.p)>2.85))
})

test('narrow roads across sector seams leave room to steer between opposing cars',()=>{
  const land=new Land(new World('Juniper-Moss')),road='p1/352/553/bu3j2sa~abaa/s/5/'
  const g=world({},land.generate(43201,67854,0,'coarse'))
  g.integrate(land.generate(43202,67854,0,'coarse'))
  const row=[...g.space.decks.values()].map(d=>d.v).filter(v=>v.id.startsWith(road))
  assert(row.length>=2)
  for(const a of row)for(const b of row){
    if(dot(a.u,b.u)<0)assert(dist(a.p,b.p)>14,'leave a clear crossover between opposite kerbs')
  }
})

test('a displaced angle at a historic kerb spot is aligned without moving its centre',()=>{
  const land=new Land(new World('Hollow-18PWFT0'))
  const g=world({},land.generate(-29070,68540,0,'coarse'))
  const v=g.space.decks.get('p1/-237/559/b178pmd5~aaaa/s/1/22/2').v
  assert(dist(v.p,[-3721014.494,8773100.14])<.01)
  assert(Math.abs(dot(v.u,[-.412684,.910874]))>.99)
})
