import test from 'node:test'
import assert from 'node:assert/strict'
import {MAX_INFECTED,infected} from '../src/horde.js'
import {toggleFlight} from '../src/flight.js'
import {dist,heading,sub} from '../src/geo.js'
import {world,flat,advance} from './fixture.mjs'

const enemy=(p,id='test')=>infected(id,p,3)
function blocked(solid){
  const t=flat()
  t.solids.push({a:[-3,-3],b:[3,-3],r:.07,y:0,h:2.8,...solid})
  return world({mode:'horde'},t)
}
function island(radius){
  const t=flat(),ring=r=>[[-r,-r],[r,-r],[r,r],[-r,r]]
  t.features.push({kind:'area',p:ring(50),box:[-50,-50,50,50],holes:radius?[ring(radius)]:[],tags:{natural:'water'}})
  return t
}
test('a confined island needs a rally, while a larger island admits a smaller winnable wave',()=>{
  const small=world({mode:'horde'},island(8))
  small.readyAtSpawn()
  assert(!small.space.water(small.p))
  assert(small.needsRally&&!small.ready)
  const g=world({mode:'horde'},island(17))
  g.readyAtSpawn()
  const n=g.round.size
  assert(g.ready&&!g.needsRally&&n>0&&n<MAX_INFECTED)
  assert.equal(g.horde.count,n)
  assert(g.enemies.every(z=>Math.max(...z.p.map(Math.abs))<17))
  for(const z of g.enemies)g.horde.hurt(z,101)
  advance(g,.05)
  assert(g.round.cleared)
  assert.equal(g.stats.kills,n)
  const saves=[]
  g.onSave=()=>saves.push(g.round.size)
  // Leave the island before requesting a new wave. The mainland is in
  // spawn range but there is no dry route to this point in the water.
  g.p=[28,0]
  g.nextRound()
  assert(g.needsRally&&!g.ready)
  assert.deepEqual(saves,[])
  assert.equal(g.wave,1)
  const p=[0,0]
  g.relocate({town:'Field',p,centre:p})
  g.integrate(flat())
  g.readyAtSpawn()
  assert.equal(g.round.number,2)
  assert.equal(g.wave,2)
  assert.equal(g.round.size,MAX_INFECTED)
  assert.match(g.objective().hint,/^0 down/)
  assert.equal(g.stats.kills,n)
})
test('a relocation cannot discard pursuers on a small island or reuse the previous camera view',()=>{
  const g=world({mode:'horde'})
  g.readyAtSpawn()
  for(const z of g.enemies.slice(0,10))g.horde.hurt(z,101)
  const p=[0,0]
  g.aim={p:[0,10000],axis:[0,0,-1]}
  g.relocate({town:'Island',p,centre:p})
  g.integrate(island(17))
  g.readyAtSpawn(false,true)
  assert(g.needsRally&&!g.ready)
  assert.equal(g.enemies.length,0)
  assert.equal(g.round.remaining,MAX_INFECTED-10)
  g.relocate({town:'Field',p,centre:p})
  g.integrate(flat())
  g.readyAtSpawn()
  assert(g.ready&&!g.needsRally)
  assert.equal(g.round.remaining,undefined)
  assert.equal(g.horde.count,MAX_INFECTED-10)
  assert.equal(g.round.size,MAX_INFECTED)
  assert.equal(g.wave,2)
  assert.match(g.objective().hint,/^10 down/)
  for(const z of g.enemies)g.horde.hurt(z,101)
  g.relocate({town:'Field',p,centre:p})
  g.integrate(flat())
  g.readyAtSpawn(false,true)
  advance(g,.05)
  assert(g.round.cleared)
  assert.equal(g.wave,2)
})
test('an empty Horde save in noclip stays airborne until a wave can start',()=>{
  const saved=structuredClone(world({mode:'horde'}).snapshot())
  saved.flight={scale:1,origin:[0,0],y:8,clock:0}
  const g=world({saved},island(8))
  g.readyAtSpawn(true)
  let saves=0
  g.onSave=()=>saves++
  toggleFlight(g)
  assert(g.flight&&!g.flight.pending)
  assert.match(g.messages.at(-1).text,/move.*U/i)
  assert.equal(saves,0)
  assert.equal(g.wave,0)
  const mainland=flat(1)
  g.integrate(mainland)
  g.p=mainland.origin.slice()
  toggleFlight(g)
  assert(!g.flight&&g.ready&&!g.needsRally)
  assert.equal(g.round.size,MAX_INFECTED)
  assert.equal(g.horde.count,g.round.size)
  assert.equal(saves,1)
})
test('250 distinct actors pursue the survivor and share a navigation field',()=>{
  const g=world({mode:'horde',benchmark:true})
  g.readyAtSpawn()
  assert.equal(g.horde.wave(310),MAX_INFECTED)
  assert.equal(new Set(g.enemies.map(z=>z.id)).size,250)
  const range=()=>g.enemies.reduce((n,z)=>n+dist(z.p,g.p),0)/g.enemies.length
  const start=range()
  advance(g,4,{},45)
  assert.equal(g.horde.count,250)
  assert.equal(g.horde.alerted,250)
  assert(range()<start-6)
  assert(g.horde.nearest>0)
  assert(g.enemies.every(z=>z.p.every(Number.isFinite)&&z.hp>0))
})
test('mixed gear and awareness keep the same crowd layout across a JSON save',()=>{
  const g=world({mode:'horde',benchmark:true})
  g.readyAtSpawn()
  const keys=Object.keys(g.enemies[0])
  advance(g,8/90,{},90)
  assert.ok(g.enemies.some(z=>z.gear)&&g.enemies.some(z=>!z.gear))
  assert.ok(g.enemies.some(z=>z.memory)&&g.enemies.some(z=>!z.memory))
  for(const z of g.enemies)assert.deepEqual(Object.keys(z),keys)
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  assert.ok(saved.enemies.some(z=>!Object.hasOwn(z,'gear')))
  const resumed=world({mode:'horde',saved})
  assert.ok(saved.enemies.every(z=>!Object.hasOwn(z,'i')&&!Object.hasOwn(z,'j')))
  assert.deepEqual(resumed.enemies,g.enemies.map(z=>({...z,i:undefined,j:undefined})))
  for(const z of resumed.enemies)assert.deepEqual(Object.keys(z),keys)
})
test('shared pursuit costs match a four-way flood around a wall and through its door',()=>{
  const g=blocked({door:'gate'}),f=g.horde.flow
  const width=Math.sqrt(f.wall.length)
  for(const open of [false,true]){
    if(open){g.space.open.add('gate');g.navVersion++}
    f.update(g,true,g.p)
    const expected=new Uint16Array(f.cost.length).fill(65535),goal=f.index(g.p)
    expected[goal]=0
    const queue=[goal]
    for(const i of queue)for(const n of [i-1,i+1,i-width,i+width]){
      if(f.wall[n]||expected[n]!==65535)continue
      expected[n]=expected[i]+1
      queue.push(n)
    }
    assert.equal(f.reachable,queue.length)
    assert.deepEqual(f.cost,expected)
    assert.equal(f.cost[f.index([0,-8])]===8,open)
  }
})
test('an infected rounds a corner without passing through the wall',()=>{
  const g=blocked()
  const z=enemy([0,-8])
  g.enemies=[z];z.force=true
  let around=false
  for(let j=0;j<360;j++){
    advance(g,1/60)
    assert(!g.space.solid(z.p,0,.24))
    if(Math.abs(z.p[0])>3.15)around=true
  }
  assert(around)
  assert(dist(z.p,g.p)<1.7)
})
test('a lure redirects attention and expires, even for a forced chase',()=>{
  const g=world({mode:'horde'})
  const z=enemy([5,-8])
  z.force=true;z.yaw=heading(sub(g.p,z.p))
  g.enemies=[z]
  g.horde.hear([16,-7],35,2,true)
  advance(g,1)
  assert(z.decoy&&z.p[0]>6)
  advance(g,1.8)
  assert(!z.decoy)
  assert(z.p[0]<11)
})
test('closed and boarded doors block sight, melee and ranged hits',()=>{
  const g=blocked({door:'gate'})
  const z=enemy([0,-4])
  g.p=[0,-2];g.enemies=[z]
  g.horde.sense(z,2,g)
  assert(!z.see)
  const hp=z.hp
  g.horde.shoot()
  assert.equal(z.hp,hp)
  g.horde.strike();g.horde.impact()
  assert.equal(z.hp,hp)
  g.space.open.add('gate');g.space.blocked.add('gate')
  assert(g.space.cast(g.p,1,z.p,1)<1)
  g.space.blocked.clear()
  g.attack=g.cooldown=0
  g.horde.shoot()
  assert(z.hp<=0);assert.equal(g.stats.kills,1)
})
test('the Warden consumes one ammo unit, respects recovery and has no chain effect',()=>{
  const g=world({mode:'horde'})
  g.enemies=[[0,-8],[1,-9],[2,-8],[2.5,-10],[11,-10]].map((p,i)=>enemy(p,String(i)))
  const start=g.bag.ammo
  const hp=g.enemies.map(z=>z.hp)
  g.horde.shoot();g.horde.shoot()
  assert.equal(start-g.bag.ammo,1)
  assert.equal(g.shotFX.id,'warden');assert.equal(g.shotFX.hit,true)
  assert.equal(g.enemies.filter((z,i)=>z.hp<hp[i]).length,1)
  assert.equal(g.enemies.at(-1).hp,hp.at(-1))
  assert.equal(g.stats.kills,g.enemies.filter(z=>z.hp<=0).length)
})
test('movement and vision only pass through open gates',()=>{
  const g=blocked({door:'gate'})
  const z=enemy([0,-5])
  z.yaw=Math.PI
  g.horde.sense(z,5,g);assert(!z.see)
  g.space.open.add('gate')
  g.horde.sense(z,5,g)
  assert(z.see)
  assert.equal(g.space.cast(g.p,1,z.p,1),1)
})

test('pursuit phase follows supported metres and cadence remains continuous through both gait boundaries',async()=>{
  const {strideRate,advanceStride}=await import('../src/infected-motion.js')
  let previous=0
  for(let i=1;i<=600;i++){
    const speed=i/100,rate=strideRate(speed)*speed
    assert(rate>=previous&&rate-previous<=.048)
    previous=rate
  }
  const z=enemy([2,3])
  z.speed=1.45;z.scale=1.1
  const phase=z.phase
  advanceStride(z,0,false)
  assert.equal(z.phase,phase)
  for(let i=0;i<30;i++)advanceStride(z,.02,false)
  const half=z.phase
  z.phase=phase
  for(let i=0;i<120;i++)advanceStride(z,.005,false)
  assert(Math.abs(z.phase-half)<1e-9)
  assert(Math.abs((half-phase+2*Math.PI)%(2*Math.PI)-.6*strideRate(1.45)/1.1)<1e-9)
})

test('Horde setup and field goal agree with the round completion rule',async()=>{
  const {modes}=await import('../src/play-glossary.js')
  assert.match(modes.horde[1],/Defeat every infected to win/)
  assert.ok(modes.horde[1].includes(String(MAX_INFECTED)))
  const g=world({mode:'horde'},island(17))
  g.readyAtSpawn()
  assert.equal(g.objective().title,'Defeat all infected')
  assert.equal(g.objective().hint,'0 down  ·  '+g.round.size+' active')
})

test('Horde debrief counts the current wave and stops at the fatal hit',async t=>{
  const {panel}=await import('../src/panels.js')
  const host={querySelectorAll:()=>[]}
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{getElementById:()=>host}})
  t.after(()=>{if(original)Object.defineProperty(globalThis,'document',original);else delete globalThis.document})
  const g=world({mode:'horde'})
  g.round={start:121,size:17,number:2}
  g.stats.kills=99
  g.horde.count=17
  g.deathCause='Blood loss'
  for(const [length,clock] of [[9.8,'0:09'],[89.2,'1:29']]){
    g.deathTime=g.round.start+length
    g.time=g.deathTime+1.85
    panel({game:g,panelId:'death'})
    assert.ok(host.innerHTML.includes('Round 2 · Survived '+clock+' · 0 of 17 infected down'))
    assert.match(host.innerHTML,/Blood loss/)
    assert.match(host.innerHTML,/on foot/)
    assert.doesNotMatch(host.innerHTML,/99 infected down/)
  }
  g.horde.count=12
  panel({game:g,panelId:'death'})
  assert.match(host.innerHTML,/5 of 17 infected down/)
  g.mode='survival'
  panel({game:g,panelId:'death'})
  assert.match(host.innerHTML,/99 infected down/)
  assert.doesNotMatch(host.innerHTML,/Survived/)
})
