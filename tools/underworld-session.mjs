// node tools/underworld-session.mjs [seed east south ticks]
// No socket or file store. Both survivors use the real terrain worker and
// WorldEngine, with a centreline controller in place of keyboard input.
import assert from 'node:assert/strict'
import {createWorld} from '../Elsewhere/src/world.js'
import {centerBox,dist,heading,lerp,mix,SIZE,sub,tileAt,unit} from '../src/geo.js'
import {stationPath} from '../src/underworld-station.js'
import {Game} from '../src/game.js'
import {selectGun} from '../src/field-state.js'
import {queueShot} from '../src/shot-network.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {SharedState,restoreState} from '../src/shared-state.js'
import {stationRouteBudget,stationRouteLimit} from '../src/underworld-navigation.js'
import {takeNearby,withinReach} from '../src/vicinity.js'
import {WorldEngine} from './world-engine.mjs'

const [seed='Halcyon',east='0',south='0',ticks='100']=process.argv.slice(2)
const point=[Number(east),Number(south)],steps=Number(ticks)
assert.ok(point.every(Number.isFinite)&&Number.isSafeInteger(steps)&&steps>0,'Expected seed, east, south and positive ticks')
const config={seed,nonce:2,mode:'survival'}
const wire=value=>JSON.parse(JSON.stringify(value))
const round=n=>Math.round(n*1000)/1000

function descend(g,station){
  const route=stationPath(station)
  let samples=0
  for(let i=1;i<route.length;i++){
    const [a,h]=route[i-1],[b,k]=route[i],n=Math.ceil(dist(a,b)/.2)
    for(let j=1;j<=n;j++){
      const target=lerp(a,b,j/n)
      g.p=g.space.move(g.p,sub(target,g.p),g.y,.34,1.74)
      g.y=g.space.ground(g.p,g.y)
      assert.ok(dist(g.p,target)<.04&&Math.abs(g.y-mix(h,k,j/n))<.09,
        'Blocked on leg '+i+' near '+target+' at '+g.y)
      samples++
    }
  }
  return samples
}

function tryShot(g,actors,frame){
  // Do not manufacture a target in an empty or obstructed platform.
  for(const z of actors){
    const range=dist(z.p,g.p)
    if(Math.abs(z.floorY-g.y)>.4||range<1.2||range>20||
      g.space.cast(g.p,g.y+1.17,z.p,z.floorY+1.17,.1)<.99)continue
    const u=unit(sub(z.p,g.p)),before=g.bag.ammo
    assert.ok(queueShot(g,{id:'courier',serial:1,view:frame.seq,camYaw:heading(u),pitch:0,
      ray:[0,1.17,0,u[0],0,u[1]],focus:false,eye:false}))
    assert.equal(g.bag.ammo,before-1)
    return {range:round(range),contact:g.shotFX.surface,hits:g.shotFX.count}
  }
  return null
}

async function run(){
  const fs=createWorld(seed).query(centerBox(point,180),19)
  const station=fs.find(f=>f.underworld?.kind==='station')?.underworld
  assert.ok(station,'No station in the query. Use coordinates from the atlas.')
  const {name,centre,entry,ground,history,platforms}=station
  const spawn={seed,town:name,p:entry,centre,yaw:0}
  const start=new Game(spawn,config)
  assert.ok(selectGun(start,'courier'))
  const saved=start.snapshot()
  const state=new SharedState(config)
  const engine=new WorldEngine(config,{bind:(role,g)=>state.bind(role,g)})
  const seats=new Map([['host',{input:{}}],['guest',{input:{}}]])
  try{
    const t0=performance.now()
    const a=await engine.add('host',{outfit:'hiker'},structuredClone(saved))
    const b=await engine.add('guest',{outfit:'hiker'},structuredClone(saved))
    const startupMs=round(performance.now()-t0)
    b.p=b.space.safeSpot(centre,.4,true,20)
    assert.ok(b.p,'No clear street position near station')
    b.y=b.space.ground(b.p)
    assert.ok(!b.space.metro(b.p,b.y))
    const d=a.space.sectors.get(tileAt(centre))
    const slots=d.spawns.filter(f=>f.metro===station.id)
    const bags=d.containers.filter(f=>f.metro&&f.id.startsWith(station.id+'/'))
    const samples=descend(a,station),depth=round(ground-a.y)
    for(let i=0;i<9;i++)engine.step(1/30,seats)
    const actors=a.enemies.filter(z=>z.metro&&dist(z.p,a.p)<90&&dist(z.p,b.p)<90)
    assert.ok(actors.every(z=>b.enemies.includes(z)&&z.targetSeat==='host'))
    const replica=new Game(spawn,config)
    replica.serverReplica=true
    const frame=wire(makeFrame(a,{}))
    applyFrame(replica,frame,{})
    if(actors.length)assert.ok(replica.enemies.some(z=>actors.some(other=>
      other.id===z.id&&Math.abs(other.floorY-z.floorY)<.006)))
    const shot=tryShot(a,actors,frame)
    a.horde.hear(a.p,100,6)
    const durations=[]
    let navCells=0,routeFields=0,routeUpdates=0,peakAllowance=0
    for(let i=0;i<steps;i++){
      const before=performance.now()
      engine.step(1/30,seats)
      durations.push(performance.now()-before)
      // Fields are shared by pursuit groups. Count every active deck,
      // including short-lived routes replaced during the session.
      for(const h of [a.horde,b.horde]){
        const fields=h.stationFields||[]
        assert.ok(fields.length<=3&&fields.every(f=>f.queue.length<=stationRouteLimit))
        routeFields=Math.max(routeFields,fields.length)
        navCells=Math.max(navCells,fields.reduce((n,f)=>n+f.queue.length,0))
        if(h.floodTick===h.tick){
          assert.ok(h.floodBudget>=0&&h.floodBudget<=stationRouteBudget)
          peakAllowance=Math.max(peakAllowance,stationRouteBudget-h.floodBudget)
          routeUpdates++
        }
      }
    }
    durations.sort((a,b)=>a-b)
    const percentile=q=>round(durations[Math.ceil(steps*q)-1])
    for(const z of actors)assert.ok(a.space.metro(z.p,z.floorY),'Lost floor under '+z.id)
    // Probe reach separately from the stair traversal. Reopen a shared
    // checkpoint at the last case and verify both players saw the take.
    assert.ok(bags.length)
    for(const bag of bags){
      a.p=bag.p.slice()
      a.y=a.space.ground(a.p,bag.y)
      assert.ok(withinReach(a,bag)&&!a.space.solid(a.p,a.y),'Inaccessible '+bag.id)
    }
    const f=bags.at(-1),stock=a.peekLoot(f)
    b.p=f.p.slice();b.y=a.y
    const item=Object.keys(stock).find(id=>stock[id]===1)??Object.keys(stock)[0]
    const remaining=stock[item]-1
    assert.equal(takeNearby(a,f.id,item),1)
    assert.equal(b.peekLoot(f)[item]||0,remaining)
    const {personal,shared}=wire(state.checkpoint('host'))
    const reopened=restoreState(config,personal,shared)
    const resumed=new Game({...spawn,p:reopened.p},{...config,saved:reopened})
    for(const tile of a.space.sectors.values()){
      const [i,j]=tile.origin.map(x=>x/SIZE)
      resumed.integrate(await engine.terrain.ask('tile',{i,j}))
    }
    resumed.readyAtSpawn(true)
    assert.equal(resumed.y,a.y)
    assert.equal(resumed.peekLoot(f)[item]||0,remaining)
    return {seed,name,entry,history,platforms:platforms.length,samples,depth,stationSlots:slots.length,
      sharedActors:actors.length,shot,navCells,routeFields,routeUpdates,peakAllowance,
      containers:bags.length,item,remaining,restoredY:round(resumed.y),
      startupMs,steps,medianMs:percentile(.5),p95Ms:percentile(.95)}
  }finally{engine.close()}
}

console.log(JSON.stringify(await run(),null,2))
