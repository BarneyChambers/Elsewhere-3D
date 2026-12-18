import assert from 'node:assert/strict'
import {defend} from './net-defence.mjs'
import {dist,tile,tileAt,add,sub,lerp,mix,heading} from '../src/geo.js'
import {Space} from '../src/space.js'
import {withinReach} from '../src/vicinity.js'
import {openWorldStore} from './world-store.mjs'
import {stageRoom} from './net-stage.mjs'
import {interchangeJourney,plannedJourney} from './underworld-route.mjs'

// The bots have the same generated walls at both stations. Sample each
// leg at most eight metres apart with a margin for the 16 m aim query.
export function sightTiles(nodes){
  const tiles=new Map()
  for(let i=1;i<nodes.length;i++){
    const a=nodes[i-1][0],b=nodes[i][0]
    const count=Math.max(1,Math.ceil(dist(a,b)/8))
    for(let k=0;k<=count;k++){
      const [x,z]=lerp(a,b,k/count)
      for(const dx of [-20,20])for(const dz of [-20,20]){
        const p=[x+dx,z+dz]
        tiles.set(tileAt(p),{i:tile(p[0]),j:tile(p[1])})
      }
    }
  }
  return tiles
}

export function waitForParty(tracks,track,p,y,target){
  if(!target)return false
  for(const other of tracks){
    if(!other.lastP||other.next>track.next)continue
    if(dist(other.lastP,p)<5&&Math.abs(other.lastY-y)<2.8)continue
    if(other.next<track.next||dist(other.lastP,target[0])>dist(p,target[0]))return true
  }
  return false
}

function luggage(g,route){
  const bags=[...g.space.sectors.values()].flatMap(t=>t.containers.filter(f=>f.metro))
  const actor=Object.create(g)
  let best
  for(let i=1;i<route.length;i++){
    const [a,y]=route[i-1],[b,h]=route[i]
    if(route[i][2]==='track'||route[i][2]==='checkpoint')break
    const n=Math.max(1,Math.ceil(dist(a,b)/.32))
    for(let k=1;k<=n;k++){
      actor.p=lerp(a,b,k/n)
      actor.y=mix(y,h,k/n)
      for(const f of bags){
        if(Math.abs(f.y-actor.y)>1.3)continue
        const d=dist(actor.p,f.p)
        if(best&&best.d<=d||!withinReach(actor,f))continue
        const stock=g.peekLoot(f)
        const item=Object.keys(stock).find(k=>k!=='ammo'&&stock[k]===1)
        if(item)best={p:actor.p,y:actor.y,i,d,id:f.id,name:f.name,item,amount:stock[item]}
      }
    }
  }
  assert(best,'No reachable bag on the platform route')
  route.splice(best.i,0,[best.p,best.y,'bag'])
  return best
}

// Seed a disposable room with a normal checkpoint at the street entrance.
// All subsequent movement, combat and claims are live client commands.
export async function prepareJourney(worldDir,game,players,interchange=false){
  const plan=interchange?interchangeJourney(game.seed):plannedJourney(game.seed)
  const p=plan.nodes[0][0]
  const room=await stageRoom(worldDir,game,players,()=>({p}),(g,i)=>{
    if(!i){
      if(plan.interchange){
        const [q,y]=plan.nodes[plan.halfway]
        plan.track=g.space.publicFloor(q,y)?.id
        assert(plan.track,'Unsupported checkpoint on the lowest deck')
      }
      plan.bag=luggage(g,plan.nodes)
      plan.sight=new Space(g.clock)
    }
    assert(dist(g.p,p)<.2)
    assert(!g.space.solid(g.p,g.y,.33,1.74))
  },async terrain=>{
    for(const tile of sightTiles(plan.nodes).values())plan.sight.add(await terrain.ask('tile',tile))
  })
  return {...plan,room}
}

export function moveOnRoute(plan,c,track,rtt){
  const {p,y,velocity}=c.state,nodes=plan.nodes
  track.tiles.add(tileAt(p))
  if(track.lastP)track.metres+=dist(p,track.lastP)
  track.lastP=p
  track.lastY=y
  track.low=Math.min(track.low,y)
  for(;track.next<nodes.length;track.next++){
    const [q,h,mark]=nodes[track.next]
    const d=dist(p,q),dy=Math.abs(h-y)
    if(d>.19||dy>.8){
      const anticipate=add(p,velocity??[0,0],.042+rtt*.0008)
      const yaw=heading(sub(q,anticipate))
      return {input:{w:true,run:d>4.7,slow:d<1.14},yaw}
    }
    if(mark&&mark!=='track'){
      track.visits.push({mark,seq:c.state.seq,p,y})
      if(mark==='platform'&&!track.platform)
        track.platform={arrival:c.state.time,health:Math.round(c.state.actor.health),shots:0}
      if(mark==='bag'||mark==='checkpoint'){
        track.pending=mark
        track.next++
        return {input:{},yaw:c.state.yaw}
      }
    }
  }
  return {input:{},yaw:c.state.yaw}
}

function inspectTunnel(plan,worldDir,group,requests,revision){
  const db=openWorldStore(worldDir,1,true)
  const floors=[]
  try{
    for(const c of group){
      const {personal,shared,revision:stored}=db.load(plan.room,c.welcome.role)
      assert(stored>=revision)
      assert.equal(personal.floor?.id,plan.track)
      assert(Math.abs(personal.floor.y-c.state.y)<.5)
      assert(dist(personal.p,c.state.p)<.5)
      const t=requests[c.i]
      assert.equal(personal.bag[plan.bag.item]||0,t.before+Number(t.ok))
      assert(Object.hasOwn(shared.cache,plan.bag.id))
      assert(!shared.cache[plan.bag.id][plan.bag.item])
      floors.push({id:personal.floor.id,y:personal.floor.y,p:personal.p})
    }
  }finally{db.close()}
  return floors
}

export function checkReload(c,saved,plan,claim){
  const {personal,shared}=c.welcome
  assert.equal(personal.floor?.id,plan.track)
  assert(Math.abs(c.state.y-saved.y)<.5&&dist(c.state.p,saved.p)<.5,'Moved on tunnel reload')
  assert.equal(c.state.pack.bag[plan.bag.item]||0,claim.before+Number(claim.ok))
  assert(Object.hasOwn(shared.cache,plan.bag.id)&&!shared.cache[plan.bag.id][plan.bag.item])
  assert(!c.state.dead)
}

export function resetControls(t){
  // A fresh connection starts a new command and shot sequence. Only
  // navigation and observed milestones carry across the reload.
  for(const key of ['leg','aimed','blocked','loading','hold','nextHold','careAt'])delete t[key]
  t.fireAt=t.reloadAt=0
}

export async function runJourney({plan,group,report,wait,kills,seconds,rtt,worldDir,reopen}){
  let host=group[0]
  const tracks=group.map(()=>({next:0,metres:0,visits:[],low:Infinity,tiles:new Set(),fireAt:0,reloadAt:0}))
  report.journey={stations:plan.stations,track:plan.track,bag:plan.bag.name,legs:plan.nodes.length}
  assert.equal(plan.bag.amount,1)
  let take,save
  const started=performance.now()
  let nextReading=0
  function follow(c){
    const t=tracks[c.i]
    const entry=t.entry??={accepted:0,hits:0,down:0}
    const fired=new Set()
    c.onFrame=m=>{
      for(const s of m.data.shots||[])if(fired.delete(s.serial)&&!s.rejected){
        entry.accepted++
        if(s.hit)entry.hits++
        entry.down+=s.down||0
      }
      if(c.state.dead)throw Error('Traveller '+c.i+' died at '+t.next)
      const {input,yaw}=t.pending?{input:{},yaw:c.state.yaw}:moveOnRoute(plan,c,t,rtt)
      const target=plan.nodes[t.next]
      if(target&&!t.pending){
        const d=dist(target[0],c.state.p)
        if(t.leg!==t.next||d<t.best-.05){
          t.leg=t.next;t.best=d;t.lastMove=c.state.time
        }else if(c.state.time-t.lastMove>6){
          throw Error('No progress at '+JSON.stringify({leg:t.leg,target,p:c.state.p,y:c.state.y}))
        }
      }
      const before=report.fired
      const street=t.next<plan.nodes.length/2?plan.nodes[0][1]:plan.nodes.at(-1)[1]
      defend(c,t,report,plan.sight,street,m.data.shots)
      if(c.state.y<plan.nodes[0][1]-1.5)entry.started??=c.state.time
      if(entry.started!==undefined&&c.state.time-entry.started<=30&&report.fired>before)fired.add(c.serial)
      if(t.platform&&report.fired>before){
        const delay=c.state.time-t.platform.arrival
        if(delay<=3)t.platform.shots++
        t.platform.firstShotSeconds??=+delay.toFixed(2)
      }
      if(t.loading!==undefined)input.run=false
      const regroup=waitForParty(tracks,t,c.state.p,c.state.y,target)
      if(regroup)t.lastMove=c.state.time
      c.input(c.state.time<t.hold||regroup?{}:input,yaw)
      if(take&&!report.journey.collected)for(const [seq,ok] of m.decisions||[])
        if(seq===take[c.i].seq)take[c.i].ok=ok
      if(c===host){
        const sec=(performance.now()-started)/1000
        const rss=Math.round(process.memoryUsage().rss/2**20)
        report.peakRssMiB=Math.max(report.peakRssMiB,rss)
        if(report.sustain&&sec>=nextReading){
          const timeline=report.samples??=[]
          timeline.push({sec:Math.round(sec),rss,heap:m.net.heap,active:m.net.active,late:m.net.late,
            frames:report.serverFrames,checkpoint:m.net.checkpointId,kills:kills.size,
            legs:tracks.map(t=>t.next),health:group.map(c=>Math.round(c.state.actor.health))})
          nextReading+=10
        }
      }
    }
  }
  for(const c of group)follow(c)
  try{
    await wait(()=>{
      if(!take&&tracks.every(t=>t.pending==='bag')){
        take=group.map(c=>{
          const before=c.state.pack.bag[plan.bag.item]||0
          c.act({cmd:'pack',kind:'take',source:plan.bag.id,k:plan.bag.item,one:true})
          return {before,seq:c.seq}
        })
      }
      if(take&&!report.journey.collected&&take.every(t=>t.ok!==undefined)){
        assert.equal(take.filter(t=>t.ok).length,1,'Expected one successful claim')
        for(const c of group){
          const t=take[c.i]
          assert.equal(c.state.pack.bag[plan.bag.item]||0,t.before+Number(t.ok))
        }
        report.journey.collected=plan.bag.item
        report.journey.claims=take.map(t=>t.ok)
        for(const track of tracks)track.pending=null
      }
      if(!save&&tracks.every(t=>t.pending==='checkpoint')){
        save=performance.now()
        host.send({type:'save',seq:1})
      }
      return save&&host.saved
    },'first station to checkpoint',seconds*1000)
    const journey=report.journey
    journey.revision=host.saved.revision
    journey.saveMs=Math.round(performance.now()-save)
    journey.floors=inspectTunnel(plan,worldDir,group,take,host.saved.revision)
    if(reopen){
      for(const c of group){c.onFrame=null;c.input()}
      await wait(()=>group.every(c=>!c.commands.size&&!c.shots.size),'midpoint controls')
      journey.reopenMs=Math.round(await reopen())
      host=group[0]
      journey.reopened=host.welcome.revision
      for(const c of group){
        checkReload(c,journey.floors[c.i],plan,take[c.i])
        resetControls(tracks[c.i])
        follow(c)
      }
    }
    for(const t of tracks)t.pending=null
    await wait(()=>tracks.every(t=>t.next===plan.nodes.length),'checkpoint to second station',
      Math.max(1,seconds*1000-(performance.now()-started)))
  }finally{
    report.journey.elapsed=Math.round((performance.now()-started)/1000)
    report.journey.clients=tracks.map(t=>({entry:t.entry,depth:+(plan.nodes[0][1]-t.low).toFixed(2),next:t.next,metres:Math.round(t.metres),sectors:t.tiles.size,
      trainVisits:t.visits.filter(v=>v.mark==='train').length,streetVisits:t.visits.filter(v=>v.mark==='street').length,
      firstPlatform:t.platform,last:t.lastP}))
    for(const c of group){c.onFrame=null;c.input()}
  }
  assert(report.journey.collected&&report.journey.revision)
  for(const t of report.journey.clients){
    assert.equal(t.trainVisits,plan.interchange?3:2)
    assert(t.streetVisits===2&&t.firstPlatform)
    if(plan.interchange)assert(t.depth>=plan.depth-.5)
    else assert(t.sectors>=4)
  }
  assert(report.peakZombies>0)
  await wait(()=>group.every(c=>!c.commands.size&&!c.shots.size),'journey acknowledgements')
  assert.equal(report.fired,report.confirmed+report.rejected)
  assert(report.confirmed&&kills.size,'No recorded combat')
  host.send({type:'save',seq:2})
  await wait(()=>host.saved?.seq===2,'arrival checkpoint')
  report.journey.arrivalRevision=host.saved.revision
  assert(report.journey.arrivalRevision>report.journey.revision)
  report.kills=kills.size
  report.allObserved=[...kills].filter(id=>group.every(c=>c.deaths.has(id))).length
  for(const c of group)assert(!c.state.enemies?.some(z=>z.hp>0&&kills.has(z.id)),'Living replica after kill')
}
