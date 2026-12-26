import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {add,dist,facing,heading,sub} from '../src/geo.js'
import {toggleFlight} from '../src/flight.js'
import {courierCourse,courierStop,stopRadius} from '../src/horde-courier.js'
import {bonusAmmo,bonusMet} from '../src/horde-series.js'
import {hordePause,hordeResults} from '../src/horde-panel.js'
import {deathReport} from '../src/after-action-panel.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {exportRun} from '../src/saves.js'
import {readBackup} from '../src/run-session.js'
import {advance,flat,input,world} from './fixture.mjs'

const snapshot=g=>validateSurvivor(structuredClone(g.snapshot()))
function clear(g){
  for(const z of g.enemies)g.horde.hurt(z,999)
  advance(g,1/60)
  assert(g.round.cleared)
}
function ready(profile='practice'){
  const g=world({mode:'horde',hordeProfile:profile,nonce:31,testKit:false})
  g.readyAtSpawn()
  clear(g)
  return g
}

// Real movement and a live pursuing crowd. No position edits or damage
// calls between the offer, the pickup and the return to the marked spot.
function sprint(g,until,max=12){
  const d=g.round.series.delivery,keys={...input}
  for(let i=0;i<max*60&&courierStop(d)&&!g.dead&&!until(d);i++){
    const dest=courierStop(d)
    keys.w=keys.run=dist(g.p,dest)>1.4
    if(keys.run)g.camYaw=heading(sub(dest,g.p))
    g.update(1/60,keys)
  }
  assert(g.health>0&&until(d),d.leg+' · '+g.health+' HP')
}

test('each pace supports collecting and returning on foot against a live wave before earning a single bonus',()=>{
  for(const profile of ['build','practice','standard']){
    const g=ready(profile),size=g.round.size
    const sheet=hordeResults(g)
    assert.match(sheet,/nextRound:courier/)
    assert.match(sheet,/Courier · 20 m N/)
    assert.doesNotMatch(hordeResults(g,'',true),/nextRound:courier/)
    g.aim={p:g.p.slice(),y:1.5,axis:[0,0,-1],fov:76,aspect:2.5}
    const mark=g.marker=[18,3]
    assert(g.nextRound('courier'))
    const {delivery:d}=g.round.series
    assert.equal(g.objective().p,d.pickup)
    assert.equal(g.objective().kind,'pickup')
    assert.equal(g.objective().y,d.pickupY)
    assert.match(hordePause(g),/Collect dispatch · 20 m N/)
    sprint(g,d=>d.leg==='return')
    assert.equal(g.objective().p,d.home)
    assert.equal(g.objective().kind,'deliver')
    assert.match(g.objective().hint,/Return to start/)
    assert.equal(g.horde.count,g.round.size)
    sprint(g,d=>d.leg==='delivered')
    assert.equal(g.marker,mark)
    assert.equal(g.stats.kills,size)
    assert.equal(g.round.series.points,size)
    assert.match(g.objective().hint,/Delivered/)
    assert.equal(g.objective().p,undefined)
    clear(g)
    const total=size+2*g.round.size
    assert.equal(g.round.series.points,total)
    assert(bonusMet(g.round.series.history.at(-1)))
    assert.match(hordeResults(g),/Dispatch delivered/)
    const h=world({saved:snapshot(g)})
    h.readyAtSpawn(true)
    assert(h.nextRound())
    assert.equal(h.bag.ammo,bonusAmmo)
    assert.equal(h.round.series.points,total)
    assert(!h.round.series.delivery)
    assert(!h.nextRound('courier'))
    snapshot(h)
  }
})

test('the Northwick delivery survives a half-second stop, native backup and reload on the return leg',async()=>{
  const map=new World('Halcyon'),nonce=47,start={seed:map.seed,...chooseSpawn(map,nonce,[0,0])}
  const sector=new Land(map).generate(0,0,0,'horde','full',nonce)
  function arrive(saved){
    const g=new Game(start,{mode:'horde',hordeProfile:'practice',testKit:false,nonce,saved})
    g.integrate(structuredClone(sector))
    g.readyAtSpawn(!!saved,!saved)
    return g
  }
  const g=arrive()
  clear(g)
  assert(g.nextRound('courier'))
  sprint(g,d=>d.held>=.49)
  const d=g.round.series.delivery
  assert.equal(d.leg,'pickup')
  assert.match(g.objective().hint,/Stay in the circle/)
  const portable=await readBackup(new Blob([await exportRun(snapshot(g))]),()=>true)
  const h=arrive(portable.saved)
  assert.deepEqual(h.round.series.delivery,d)
  assert.equal(h.horde.count,g.horde.count)
  sprint(h,d=>d.leg==='return')
  const back=arrive(snapshot(h))
  assert.equal(back.objective().kind,'deliver')
  assert.deepEqual(back.objective().p,d.home)
  sprint(back,d=>d.leg==='delivered')
  assert.equal(back.round.series.points,40)
  assert.equal(back.horde.count,40)
  clear(back)
  const winner=arrive(snapshot(back))
  assert.equal(winner.round.series.points,120)
  assert.equal(winner.round.series.history.at(-1).leg,'delivered')
  assert.match(hordeResults(winner),/Bonus won/)
})

test('dispatches need a real route in both directions and a connected wave before committing a round',()=>{
  const g=ready(),s=g.space,original=snapshot(g)
  const {move,water,room}=s
  let saves=0
  g.onSave=()=>saves++
  const reject=()=>{
    assert(!g.nextRound('courier'))
    assert(!g.needsRally&&g.ready)
    assert.equal(saves,0)
    assert.deepEqual(snapshot(g),original)
  }
  s.water=p=>dist(g.p,p)>7
  assert(!courierCourse(g))
  assert.doesNotMatch(hordeResults(g),/nextRound:courier/)
  reject()
  s.water=p=>dist(g.p,p)>5&&p[1]<-4
  const turn=courierCourse(g)
  assert(turn&&turn.pickup[1]>=-4)
  s.water=water
  // One-way surface. All outbound sweeps succeed. Every return is blocked.
  s.move=(p,delta,...args)=>dist(g.p,add(p,delta))<dist(g.p,p)?p:move.call(s,p,delta,...args)
  assert(!courierCourse(g))
  reject()
  s.move=move
  s.room=()=>({id:'sealed'})
  reject()
  s.room=room
  // Both stops fit but the surrounding water cannot admit any flank.
  s.water=p=>dist(g.p,p)>18
  assert.equal(Math.round(dist(g.p,courierCourse(g).pickup)),16)
  reject()
  assert.match(hordeResults(g,'',false,'courier'),/Courier needs a clear route/)
  s.water=water
  assert(g.nextRound('courier'))
  assert.equal(saves,1)
})

test('the contact must be continuous, at the correct height and on foot',()=>{
  const g=ready()
  assert(g.nextRound('courier'))
  const d=g.round.series.delivery
  sprint(g,d=>d.held>.3)
  g.p=add(d.pickup,facing(0),stopRadius+.3)
  advance(g,1/60)
  assert.equal(d.held,0)
  g.p=d.pickup.slice()
  d.pickupY+=3
  advance(g,.5)
  assert.equal(d.held,0)
  d.pickupY-=3
  advance(g,.45)
  assert.equal(d.leg,'pickup')
  assert(d.held>.4)
  g.seat={p:g.p,yaw:0}
  advance(g,1/60)
  assert.equal(d.held,0)
  g.seat=null
  assert.equal(g.objective().kind,'pickup')
})

test('clearing too early ends the round normally and explains the missed leg',()=>{
  for(const collect of [false,true]){
    const g=ready()
    assert(g.nextRound('courier'))
    if(collect)sprint(g,d=>d.leg==='return')
    clear(g)
    const html=hordeResults(g)
    assert.match(html,/Bonus missed/)
    assert.match(html,collect?/Dispatch collected · Return unfinished/:/Dispatch uncollected/)
    assert.equal(g.round.series.points,80)
    assert.equal(g.round.series.history.at(-1).leg,collect?'return':'pickup')
    snapshot(g)
    assert(g.nextRound('chain'))
    assert(g.bag.ammo<bonusAmmo)
  }
})

test('travel and noclip forfeit only an unfinished delivery, preserve real deaths and keep the clear reachable',()=>{
  for(const choice of ['flight','travel','after']){
    const g=ready()
    assert(g.nextRound('courier'))
    if(choice==='after')sprint(g,d=>d.leg==='delivered')
    for(const z of g.enemies.slice(0,7))g.horde.hurt(z,999)
    advance(g,1/60)
    if(choice==='flight'){
      toggleFlight(g)
      advance(g,1/60)
      toggleFlight(g)
      assert(!g.flight)
    }else{
      const ids=g.enemies.slice(7).map(z=>z.id)
      g.relocate({town:'North',p:[0,0],centre:[0,0]})
      snapshot(g)
      g.integrate(flat());g.readyAtSpawn(false,true)
      assert.deepEqual(g.enemies.map(z=>z.id),ids)
    }
    const h=world({saved:snapshot(g)})
    h.readyAtSpawn(true)
    assert.equal(h.horde.count,33)
    assert.equal(h.round.series.delivery.leg,choice==='after'?'delivered':'missed')
    assert(!h.objective().p)
    clear(h)
    assert.equal(h.round.series.points,choice==='after'?120:80)
    snapshot(h)
  }
  const g=ready()
  assert(g.nextRound('courier'))
  sprint(g,d=>d.leg==='return')
  g.die()
  assert.match(deathReport(g),/Dispatch collected · Return unfinished/)
})

test('delivery validation rejects stray inventory, unearned progress, impossible locations and altered history',()=>{
  const g=ready()
  assert(g.nextRound('courier'))
  const good=snapshot(g)
  for(const patch of [{held:-1},{held:1},{held:.1},{leg:'delivered'},{leg:'constructor'},{leg:'return'},
    {home:[0,2**40]},{pickup:[0,0]},{pickup:[1]},{pickup:[100,100]},{pickupY:100},{bag:{water:7}}]){
    const s=structuredClone(good)
    Object.assign(s.round.series.delivery,patch)
    assert.throws(()=>validateSurvivor(s),/Horde series/)
  }
  for(const choice of ['standard','chain','clock']){
    const s=structuredClone(good)
    s.round.series.choice=choice
    assert.throws(()=>validateSurvivor(s),/Horde series/)
  }
  clear(g)
  const tampered=snapshot(g)
  tampered.round.series.history.at(-1).leg='delivered'
  tampered.round.series.points=120
  assert.throws(()=>validateSurvivor(tampered),/Horde series/)
})
