import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {add,dist,dist2,dot,facing,SIZE,sub} from '../src/geo.js'
import {MAX_INFECTED,infected} from '../src/horde.js'
import {lastVisible,roamingGround,spawnExposed} from '../src/population.js'
import {chooseSpawn} from '../src/spawn.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {Land} from '../src/tiles.js'
import {startingSectors} from '../src/travel-load.js'
import {flat,input,world} from './fixture.mjs'

function look(g,[x,z]=facing(g.camYaw)){
  g.aim={p:g.p.slice(),axis:[x,0,z],y:g.y+1.57,aspect:16/9,fov:76}
}

test('the full Wrenwall hillside wave can reach a stationary defender through hedges and yards',()=>{
  const seed='Hollow-18PWFT0',nonce=47
  const atlas=new World(seed),land=new Land(atlas)
  const start=chooseSpawn(atlas,nonce,[-3720922.7,8773095.3])
  const g=new Game({...start,seed},{mode:'horde',nonce})
  for(const [i,j] of startingSectors(g.p))g.integrate(land.generate(i,j,0,'horde','full',nonce))
  g.readyAtSpawn()
  assert.equal(g.round.size,MAX_INFECTED)
  look(g)
  const positions=new Map(g.enemies.map(z=>[z,z.p]))
  let last=0
  for(let i=0;i<20*105&&!g.dead&&!g.round.cleared;i++){
    g.update(.05,input)
    assert(g.horde.climbs.probes<=5)
    const next=g.horde.flow.nextDetour
    if(next!==last){assert(next-last>=.108-1e-6);last=next}
    for(const z of g.enemies){
      if(z.hp<=0)continue
      assert(positions.has(z)&&dist2(z.p,positions.get(z))<.65**2,z.id)
      positions.set(z,z.p)
      // Count a clean shot only inside contact range, with both actors
      // on the same level and no solid cover between them.
      if(dist2(z.p,g.p)>3.2**2)continue
      const y=z.floorY??g.space.height(z.p)
      if(Math.abs(g.y-y)<1.25&&g.space.cast(z.p,y+1,g.p,g.y+1,.066)>.995)g.horde.hurt(z,999)
    }
  }
  assert(g.round.cleared)
  assert.equal(g.stats.kills,MAX_INFECTED)
  assert.equal(g.round.series.down,MAX_INFECTED)
  assert.equal(g.horde.count,0)
})

test('the last distant Clock pursuer finds the short crossing on the Wrenwall slope',()=>{
  // The third round approaches from behind the defender. One joint
  // stands between two usable spans at different elevations.
  const seed='Hollow-18PWFT0',nonce=47,p=[-3720922.7,8773095.3]
  const g=new Game({seed,p,town:'Wrenwall',centre:p.slice(),yaw:0},{mode:'horde',nonce})
  const land=new Land(new World(seed))
  g.integrate(land.generate(-29070,68540,0,'horde','full',nonce))
  g.y=g.space.height(g.p)
  const z=infected('wave/3/39',[-3720919.5358859133,8773146.33778164],g.seedInt,true)
  g.enemies=[z]
  let crossed=false
  for(let i=0;i<30*70&&dist2(z.p,g.p)>3.2**2;i++){
    const before=z.p
    g.time+=1/30;g.horde.update(1/30)
    if(z.vault&&dist(z.p,g.p)>35)crossed=true
    assert(dist(before,z.p)*30<z.pursuit+.001)
  }
  assert(crossed)
  assert(dist(z.p,g.p)<=3.2)
})

test('a last pursuer in a narrow gap follows the fence until there is room for a real crossing',()=>{
  for(const [angle,height] of [[0,0],[1.7,0],[.43,.32]]){
    const t=flat(),v=facing(angle),u=[-v[1],v[0]],mid=add([0,0],v,23)
    const q=(along,back)=>add(add(mid,u,along),v,back)
    t.solids.push({a:q(-7,.75),b:q(7,.75),r:.06,y:0,h:3})
    for(let i=-8;i<8;i++)t.solids.push({a:q(2*i,0),b:q(2*i+2,0),r:.07,y:height,h:.96,fence:true})
    const g=world({mode:'horde'},t),z=infected('wave/1/7',q(0,.363),g.seedInt,true)
    g.enemies=[z]
    let crossing,extent=0
    for(let i=0;i<20*40&&dist2(z.p,g.p)>3.2**2;i++){
      const before=z.p
      g.time+=.05;g.horde.update(.05)
      const along=Math.abs(dot(sub(z.p,mid),u))
      if(z.vault)crossing??=along
      else assert(!g.space.solid(z.p,0,.29,1.6))
      extent=Math.max(extent,along)
      assert(dist2(before,z.p)<.36**2)
    }
    assert(dist(z.p,g.p)<3.2)
    if(!height)assert(crossing>7&&crossing<16)
    else{
      // The raised span is too high to start a vault from this side.
      assert.equal(crossing,undefined)
      assert(extent>16)
    }
  }
})

test('a cached fence at a sector edge sees the actual ground when the adjacent sector arrives',()=>{
  const t=flat()
  // Enough fixed geometry to use the shared wall mask.
  for(let i=0;i<SIZE;i++)t.solids.push({a:[-53,-31],b:[-53,-32],h:.28,y:0,r:.09})
  t.solids.push({a:[62,0],b:[68,0],h:1,y:0,r:.07,fence:true})
  const g=world({mode:'horde'},t),field=g.horde.flow
  field.update(g,true)
  const next=flat(1,0)
  next.heights.fill(-1.14)
  g.integrate(next)
  field.update(g,true)
  assert.equal(field.wall[field.index([65,0])],1)
})

function pier(saved){
  const t=flat(),box=(x,z,X,Z)=>[[x,z],[X,z],[X,Z],[x,Z]]
  t.features.push({kind:'area',p:box(-64,-64,64,64),box:[-64,-64,64,64],
    holes:[box(-8,-3.6,64,3.6)],tags:{natural:'water'}})
  return world({mode:'horde',saved},t)
}

test('the only dry pier stays empty while in view, then admits the last pursuer from the side',()=>{
  const g=pier()
  const z=infected('wave/1/7',[lastVisible+5,0],g.seedInt,true)
  g.enemies=[z];g.time=20
  look(g,[0,-1])
  g.horde.prune()
  assert.deepEqual(z.p,[lastVisible+5,0])
  z.p=[181,0]
  look(g,[1,0])
  g.horde.prune()
  assert.deepEqual(z.p,[181,0])
  look(g,[0,-1])
  for(let i=0;i<6&&z.p[0]===181;i++){
    g.time+=1.2;g.horde.prune()
  }
  assert.equal(g.enemies[0],z)
  assert(dist(z.p,g.p)>=52&&dist(z.p,g.p)<=90)
  assert(!spawnExposed(g,z.p)&&!g.space.water(z.p)&&roamingGround(g.space,z.p,0))
  assert(!g.space.solid(z.p,0,.41))
})

test('a missing final ID can return to a narrow pier and finish the saved round',()=>{
  const g=pier()
  g.readyAtSpawn()
  const missing=g.enemies.at(-1).id
  for(const z of g.enemies.slice(0,-1))g.horde.hurt(z,999)
  g.update(.05,input)
  const partial=structuredClone(g.snapshot())
  partial.enemies=partial.enemies.filter(z=>z.id!==missing)
  const h=pier(validateSurvivor(partial))
  h.camYaw=Math.PI/2;look(h)
  h.readyAtSpawn(true)
  assert.equal(h.horde.count,1)
  assert.deepEqual(h.horde.unplaced,[missing])
  assert(!h.round.cleared)
  h.camYaw=0;look(h)
  for(let i=0;i<8&&h.horde.unplaced;i++){
    h.time=20+i*1.2
    h.horde.recoverRound()
  }
  const live=h.enemies.filter(z=>z.hp>0)
  assert.deepEqual(live.map(z=>z.id),[missing])
  const last=live[0]
  assert(!spawnExposed(h,last.p)&&!h.space.water(last.p))
  assert.equal(h.round.series.down,g.round.size-1)
  for(let i=0;i<20*75&&dist(last.p,h.p)>3.2;i++)h.update(.05,input)
  assert(dist(last.p,h.p)<=3.2)
  h.horde.hurt(last,999)
  h.update(.05,input)
  assert(h.round.cleared)
  assert.equal(h.stats.kills,g.round.size)
})

test('a second observer delays return and a live decoy survives the move',()=>{
  const g=world({mode:'horde'})
  g.integrate(flat(1,0))
  const z=infected('wave/1/3',[164,0],g.seedInt,true),cue=[88,0]
  g.enemies=[z]
  look(g,[-1,0])
  g.horde.flow.update(g,true)
  g.horde.hear(cue,96,3,true,0)
  g.horde.sense(z,164,g,0,1)
  assert(z.decoy)
  g.coopWorld={host:true,peer:{p:[159,0]}}
  assert(!g.horde.returnPursuer(z))
  assert.deepEqual(z.p,[164,0])
  g.coopWorld=null
  assert(g.horde.returnPursuer(z))
  assert(z.decoy&&!z.see)
  assert.deepEqual(z.memory,cue)
})

test('retreat keeps the last wounded actor and score without revealing a new hiding place',()=>{
  const goals=[]
  for(const p of [[1,1],[4,3]]){
    const g=world({mode:'horde'})
    g.readyAtSpawn()
    const z=g.enemies[0]
    for(const a of g.enemies.slice(1))g.horde.hurt(a,999)
    g.time=11;g.p=p;look(g,[0,-1])
    Object.assign(z,{p:[185,0],memory:[181,0],memoryY:0,rally:[185,0],rallyY:0,
      seenVelocity:[1,0],press:{reach:1},hp:52,missing:4,sight:1,see:true})
    g.horde.prune()
    assert.equal(z.seenVelocity,undefined)
    assert.equal(z.press,undefined)
    assert(!z.see&&!z.memory&&!spawnExposed(g,z.p))
    assert.notDeepEqual(z.rally,g.p)
    g.update(.05,input)
    assert(!z.memory)
    goals.push(z.rally)
    const saved=validateSurvivor(structuredClone(g.snapshot()))
    const resumed=world({saved})
    resumed.readyAtSpawn(true)
    const live=resumed.enemies.filter(a=>a.hp>0)
    assert.deepEqual(live.map(a=>[a.id,a.hp,a.missing,a.rally]),[[z.id,52,4,z.rally]])
    assert.equal(resumed.horde.count,1)
    assert.equal(resumed.stats.kills,MAX_INFECTED-1)
    assert.equal(resumed.round.series.down,MAX_INFECTED-1)
    assert(!resumed.round.cleared)
  }
  assert.deepEqual(goals[0],goals[1])
})
