import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {standardRules} from '../src/world-rules.js'
import {guns} from '../src/field-kit.js'
import {add} from '../src/geo.js'
import {world,flat,fillPockets} from './fixture.mjs'
import {observeVicinity} from '../src/weapon-quest.js'
import {takeNearby} from '../src/vicinity.js'
import {validateSurvivor} from '../src/survivor-save.js'

function start(tile=flat(),options={}){
  const g=world({testKit:false,...options},tile)
  g.readyAtSpawn(!!options.saved)
  return g
}

test('Survival tracks actual pickups, remembers a stowed melee weapon and returns to the relay',()=>{
  const g=start()
  const loot=g.addDrop([0,-1],'dropped',null,{fw108:1})
  const goal=()=>g.objective({quests:true})
  assert.equal(goal().title,'Find a melee weapon')
  g.peekLoot(loot)
  assert.equal(goal().title,'Find a melee weapon')
  assert.equal(takeNearby(g,loot.id,'fw108',1,true),1)
  assert.equal(goal().title,'Find a gun')
  assert.ok(g.drop('fw108'))
  const h=start(flat(),{saved:validateSurvivor(structuredClone(g.snapshot()))})
  assert.equal(h.objective({quests:true}).title,'Find a gun')
  assert.ok(h.give('warden'))
  assert.ok(h.drop('warden'))
  assert.deepEqual(h.objective({quests:true}),h.objective())
  assert.match(h.objective().title,/fuse/)
})

test('a gun found first counts, including an existing loadout in an older save',()=>{
  const g=start()
  assert.ok(g.give('fw003'))
  assert.equal(g.objective({quests:true}).title,'Find a melee weapon')
  const saved=structuredClone(g.snapshot())
  delete saved.stats.foundGun
  const h=start(flat(),{saved:validateSurvivor(saved)})
  assert.ok(h.drop('fw003'))
  assert.ok(h.give('grenade'))
  assert.equal(h.objective({quests:true}).title,'Find a melee weapon')
  assert.ok(h.give('sword'))
  assert.equal(h.objective({quests:true}).title,h.objective().title)
  assert.ok(h.records.some(r=>r.text.includes('Before nightfall')))
  saved.stats.foundGun='yes'
  assert.throws(()=>validateSurvivor(saved),/weapon progress/)
})

test('a gun lead names the entrance, then the issued locker, then redirects to live relay stock',()=>{
  const d=flat(),door=[18,0],room={id:'precinct',name:'22 Main Street',door,y:0,top:4,
    box:[18,-4,26,4],p:[[18,-4],[26,-4],[26,4],[18,4]]}
  const locker={id:room.id+'/shelf',room:room.id,p:[21,0],y:1,kind:'parts',issue:'police',
    fitting:'shelf',issueName:'Police equipment locker',name:room.name}
  d.rooms.push(room)
  d.containers.push(locker)
  const g=start(d),goal=()=>g.objective({quests:true})
  assert.ok(g.give('fw122'))
  const pin=g.marker=[1,3]
  assert.deepEqual(goal().p,door)
  assert.match(goal().hint,/22 Main Street/)
  assert.match(goal().hint,/18 m east/)
  assert.equal(g.marker,pin)
  assert.equal(g.cache[locker.id],undefined)
  assert.equal(g.stats.searched,0)
  g.p=[20,0];g.room=room
  assert.deepEqual(goal().p,locker.p)
  assert.match(goal().hint,/Police equipment locker/)
  g.reveal(locker)
  assert.equal(goal().source,locker.id,'opening the locker does not take the gun')
  g.cache[locker.id]={ammo:9}
  const m=g.mission
  assert.equal(goal().source,m.cache)
  assert.deepEqual(goal().p,m.cachePos)
  assert.match(goal().hint,/Relay supplies/)
  const f=g.drops.find(d=>d.id===m.cache)
  assert.equal(g.peekLoot(f).warden,1)
  g.reveal(f)
  assert.equal(goal().source,f.id)
  delete g.cache[f.id].warden
  assert.equal(goal().p,undefined)
  assert.equal(g.marker,pin)
})

test('follow a home entrance to its trunk, then move on from a miss without rolling other stock',()=>{
  const d=flat()
  for(const x of [6,23]){
    const room={id:'home/'+x,door:[x,0],y:0,top:4,name:x+' Oak Road',
      box:[x,-4,x+8,4],p:[[x,-4],[x+8,-4],[x+8,4],[x,4]]}
    d.rooms.push(room)
    d.containers.push({id:room.id+'/shelf',room:room.id,kind:'home',fitting:'shelf',place:'cards',
      p:[x+3,0],y:.61,name:room.name})
  }
  const g=start(d),goal=()=>g.objective({quests:true})
  const [first,next]=d.containers
  assert.deepEqual(goal().p,d.rooms[0].door)
  assert.match(goal().hint,/6 Oak Road/)
  assert.deepEqual(g.cache,{})
  g.room=d.rooms[0];g.p=[7,0]
  assert.deepEqual(goal().p,first.p)
  assert.match(goal().hint,/trunk/i)
  observeVicinity(g,[{f:first,bag:{beans:1}}])
  assert.deepEqual(goal().p,d.rooms[1].door,'the Vicinity preview shows this was a miss')
  assert.deepEqual(g.cache,{})
  assert.equal(g.stats.searched,0)
  g.cache[first.id]={beans:1}
  assert.deepEqual(goal().p,d.rooms[1].door)
  g.space.blocked.add(next.room)
  assert.equal(goal().p,undefined)
  assert.match(goal().hint,/infected/)
  const f=g.addDrop(g.p,'infected','one',{fw124:1})
  assert.equal(goal().source,f.id)
  assert.deepEqual(g.cache[f.id],{fw124:1})
  assert.equal(takeNearby(g,f.id,'fw124'),1)
  assert.equal(goal().title,'Find a gun')
  assert.equal(g.cache[next.id],undefined)
})

test('Halcyon leads from 35 Fairington Way to the actual police locker and back to the relay',()=>{
  const seed='Halcyon',land=new Land(new World(seed))
  const d=land.generate(0,2,0,'survival','coarse')
  const home=d.containers.find(f=>f.name==='35 Fairington Way'&&f.fitting==='shelf')
  const police=d.containers.find(f=>f.issue==='police')
  const entry=f=>d.doors.find(e=>e.id===f.room)
  const p=add(entry(home).p,entry(home).out,3)
  const g=new Game({seed,town:'Halcyon',centre:p,p,yaw:0},{nonce:761,rules:{...standardRules,population:0}})
  g.integrate(d)
  g.readyAtSpawn()
  const goal=()=>g.objective({quests:true})
  function approach(f,stand){
    assert.deepEqual(goal().p,entry(f).p)
    g.space.open.add(f.room)
    g.p=stand;g.y=g.space.ground(stand);g.room=g.space.room(stand,g.y)
    assert.equal(g.room.id,f.room)
    assert.ok(!g.space.solid(stand,g.y,.33,1.74))
    assert.deepEqual(goal().p,f.p)
    assert.match(goal().action,/Tab.*Vicinity/)
    assert.ok(!Object.hasOwn(g.cache,f.id))
  }
  approach(home,[7.5,207.67])
  assert.equal(takeNearby(g,home.id,'fw140',1,true),1)
  assert.equal(goal().title,'Find a gun')
  assert.equal(goal().hint.match(/Police station/gi).length,1)
  approach(police,[29.72,200.8])
  const stock=g.peekLoot(police),gun=Object.keys(stock).find(id=>guns[id])
  assert.ok(gun&&stock.ammo)
  assert.equal(takeNearby(g,police.id,gun,1,true),1)
  assert.equal(g.equip.gun,gun)
  assert.equal(takeNearby(g,police.id,'ammo',stock.ammo),stock.ammo)
  assert.deepEqual(goal(),g.objective())
  assert.equal(g.stats.searched,2)
})

test('a rejected transfer does not advance the quest or lose the drop',()=>{
  const g=start(),f=g.addDrop([0,-1],'infected','zombie',{fw108:1})
  fillPockets(g)
  assert.equal(takeNearby(g,f.id,'fw108'),0)
  assert.equal(g.objective({quests:true}).source,f.id)
  assert.equal(g.cache[f.id].fw108,1)
  assert.ok(g.give('radio',-1))
  assert.equal(takeNearby(g,f.id,'fw108'),1)
  assert.equal(g.objective({quests:true}).title,'Find a gun')
})

test('a signed gun shop points to a real stocked rack with ammunition',()=>{
  const seed='Halcyon',land=new Land(new World(seed))
  const d=land.generate(7,702,0,'survival','coarse')
  const f=d.containers.find(f=>f.issue==='sporting')
  const door=d.doors.find(door=>door.id===f.room),p=add(door.p,door.out,4)
  const g=new Game({seed,town:'Halcyon',centre:p,p,yaw:0},{nonce:761,rules:{...standardRules,population:0}})
  g.integrate(d)
  g.readyAtSpawn()
  assert.ok(g.give('fw126'))
  const goal=g.objective({quests:true})
  assert.equal(goal.source,f.id)
  assert.deepEqual(goal.p,door.p)
  assert.match(goal.place,/Gun shop/)
  assert.match(goal.action,/sporting arms rack/i)
  assert.equal(g.cache[f.id],undefined)
  const stock=g.peekLoot(f)
  assert.ok(stock.ammo&&Object.keys(stock).some(id=>guns[id]))
})

test('a workwear label on a shop shelf is not a weapon lead',()=>{
  const d=flat(),clinic={id:'clinic/shelf',p:[4,0],y:1,kind:'medical',place:'medical',
    fitting:'shelf',issueName:'Clinical uniform',name:'Clinic',workwear:'clinic'}
  d.containers.push(clinic)
  const g=start(d)
  assert.equal(g.objective({quests:true}).source,clinic.id)
  assert.doesNotMatch(g.objective({quests:true}).hint,/uniform/i)
})

test('a raised relay crate uses the same loot ray for its prompt and the actual pickup',()=>{
  const d=flat(0,0,[{a:[-1,-9.5],b:[1,-9.5],y:0,h:.73,r:.05}])
  const f={id:'raised',p:[0,-10],y:.7,kind:'crate',name:'Supply crate'}
  d.containers.push(f)
  const g=start(d)
  assert.equal(g.mission.cache,f.id)
  assert.ok(g.give('fw126'))
  g.p=[0,-8.4]
  const goal=g.objective({quests:true})
  assert.equal(goal.source,f.id)
  assert.equal(takeNearby(g,f.id,'warden'),1)
  assert.match(goal.action,/Tab.*Vicinity.*gun and ammo/)
})
