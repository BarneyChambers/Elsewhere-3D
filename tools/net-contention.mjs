import assert from 'node:assert/strict'
import {add,heading,normal,sub} from '../src/geo.js'
import {planCamp} from '../src/camp-plan.js'
import {choiceKey} from '../src/interaction-choice.js'
import {spawnCar} from '../src/exploration-cars.js'
import {motorway} from './net-road.mjs'
import {stageRoom} from './net-stage.mjs'
import {openWorldStore} from './world-store.mjs'

const item='diary'

// Give the disposable group one stack in a parked car, one barricade kit
// each and the same accessible build site. All actual edits are commands.
export async function prepareContention(worldDir,game,players){
  const {path,start,lane}=motorway(game)
  const position=path.at(start,lane)
  let car,choice,spot,view,yaw,boot
  const room=await stageRoom(worldDir,game,players,()=>position,(g,i)=>{
    if(!i){
      g.camYaw=position.yaw
      const result=spawnCar(g,5,0)
      assert(result.v,result.error)
      car=result.v
      spot=g.space.safeSpot(add(car.p,normal(car.u),-1.88),.4,true,2.2)
      assert(spot)
      view=heading(sub(car.p,spot))
    }
    g.p=spot.slice()
    g.y=g.space.ground(spot)
    g.yaw=g.camYaw=view
    g.updateContext()
    assert(!g.bag[item])
    g.bag.wall=1
    const offer=g.interactionChoices.find(f=>f.action==='car'&&f.item.id===car.id)
    assert(offer,'Missing driver action')
    const f=g.bootSource()
    assert.equal(f?.id,'boot/'+car.id)
    if(!i){
      choice='pick/'+choiceKey(offer)
      boot=f.id
      g.cache[boot]={[item]:1}
      for(let j=0;j<24;j++){
        g.camYaw=view+Math.PI+j*Math.PI/12
        if(!planCamp(g,'wall').reason){yaw=g.camYaw;break}
      }
      assert(Number.isFinite(yaw),'No accessible building site')
      g.camYaw=view
    }
  })
  return {room,car:car.id,choice,view,yaw,boot}
}

function verifyContention(plan,group,worldDir,revision){
  const db=openWorldStore(worldDir,1,true)
  try{
    let kits=0,held=0
    for(const c of group){
      const {personal,shared,revision:stored}=db.load(plan.room,c.welcome.role)
      assert(stored>=revision&&personal)
      assert(!personal.driving&&!personal.passenger)
      assert(!shared.cache[plan.boot]?.[item])
      assert.equal(shared.structures.filter(f=>f.type==='wall').length,1)
      assert.equal(personal.bag[item],c.state.pack.bag[item])
      assert.equal(personal.bag.wall,c.state.pack.bag.wall)
      kits+=personal.bag.wall||0
      held+=personal.bag[item]||0
    }
    assert.equal(kits+1,group.length)
    assert.equal(held,1)
  }finally{db.close()}
}

// One round is outstanding at a time. A previous frame or a duplicate
// decision cannot settle another player's current request.
export function contest(wait,score){
  const pending=new Map(),attempts=new Map()
  function observe(c,decisions){
    const a=pending.get(c)
    if(a)for(const [seq,ok] of decisions||[])if(seq===a.seq&&a.ok===undefined)a.ok=ok
  }
  async function compete(kind,clients,command){
    pending.clear()
    // Rotate the first sender. Simulated delay can change the eventual winner.
    const offset=attempts.get(kind)??0
    attempts.set(kind,(offset+1)%clients.length)
    for(let i=0;i<clients.length;i++){
      const c=clients[(i+offset)%clients.length]
      c.act(command)
      pending.set(c,{seq:c.seq})
    }
    await wait(()=>clients.every(c=>pending.get(c).ok!==undefined),kind+' decisions')
    const winners=clients.filter(c=>pending.get(c).ok)
    assert.equal(winners.length,1,'Expected one '+kind+' decision')
    const winner=winners[0]
    if(Object.hasOwn(score[winner.i],kind))score[winner.i][kind]++
    return winner
  }
  return {compete,observe}
}

export async function runContention({plan,group,report,wait,worldDir}){
  const [host,...guests]=group
  const start=performance.now(),rounds=report.contend
  const info=report.contention={rounds,placements:0,recoveries:0,claims:0,deposits:0,boards:0,exits:0}
  const score=group.map(()=>({build:0,recover:0,take:0,ride:0}))
  const {compete,observe}=contest(wait,score)
  let reading=0
  for(const c of group)c.onFrame=m=>{
    if(c.state.dead)throw Error('Unexpected death in contention exercise')
    observe(c,m.decisions)
    if(c!==host)return
    const sec=(performance.now()-start)/1000
    if(sec>report.seconds)throw Error('Contention exercise timed out')
    const rss=Math.round(process.memoryUsage().rss/2**20)
    report.peakRssMiB=Math.max(report.peakRssMiB,rss)
    if(report.sustain&&sec>=reading){
      const timeline=report.samples??=[]
      timeline.push({sec:Math.round(sec),rss,heap:m.net.heap,active:m.net.active,late:m.net.late,
        frames:report.serverFrames,checkpoint:m.net.checkpointId,claims:info.claims,boards:info.boards})
      reading+=10
    }
  }
  const wallCount=()=>group.reduce((n,c)=>n+(c.state.pack.bag.wall||0),0)
  const itemCount=()=>group.reduce((n,c)=>n+(c.state.pack.bag[item]||0),0)
  const walls=c=>c.state.structures.filter(s=>s.type==='wall')
  const ride={cmd:'rideAlong',source:plan.car}
  const hand={cmd:'pack',k:item,source:plan.boot,one:true,camYaw:plan.view,pitch:0}
  const settle=async()=>{
    const time=host.state.time+1.16
    await wait(()=>host.state.time>=time,'construction gesture')
  }
  try{
    for(let i=0;i<rounds;i++){
      await compete('build',group,{cmd:'use',k:'wall',camYaw:plan.yaw,pitch:.15})
      await wait(()=>group.every(c=>walls(c).length===1),'replicated barricade')
      const structure=walls(host)[0]
      assert(group.every(c=>walls(c)[0].id===structure.id))
      assert.equal(wallCount(),group.length-1)
      info.placements++
      await settle()
      if(i===rounds-1)break
      const choice='pick/'+choiceKey({action:'build',item:structure,label:'Recover barricade'})
      await compete('recover',group,{cmd:'key',k:'KeyE',choice,camYaw:plan.yaw,pitch:.15})
      await wait(()=>group.every(c=>!walls(c).length),'barricade removal')
      assert.equal(wallCount(),group.length)
      info.recoveries++
      await settle()
    }
    for(let i=0;i<rounds;i++){
      const winner=await compete('take',group,{...hand,kind:'take'})
      assert.equal(itemCount(),1)
      assert.equal(winner.state.pack.bag[item],1)
      info.claims++
      if(i===rounds-1)break
      await compete('deposit',group,{...hand,kind:'deposit'})
      assert.equal(itemCount(),0)
      info.deposits++
    }
    await compete('drive',[host],{cmd:'key',k:'KeyE',choice:plan.choice,camYaw:plan.view,pitch:0})
    const driving=()=>host.state.transport.driving===plan.car&&!host.state.transport.board
    await wait(driving,'driver entry')
    for(let i=0;i<rounds;i++){
      const winner=await compete('ride',guests,ride)
      await wait(()=>winner.state.transport.passenger===plan.car&&!winner.state.transport.rideBoard,'passenger entry')
      assert(driving())
      assert.equal(guests.filter(c=>c.state.transport.passenger).length,1)
      info.boards++
      if(i===rounds-1)break
      await compete('exit',[winner],ride)
      await wait(()=>guests.every(c=>!c.state.transport.passenger&&!c.state.transport.rideBoard),'passenger exit')
      info.exits++
    }
    await wait(()=>group.every(c=>!c.commands.size),'action acknowledgements')
    host.send({type:'save',seq:1})
    await wait(()=>host.saved,'contention checkpoint')
    info.revision=host.saved.revision
    verifyContention(plan,group,worldDir,info.revision)
  }finally{
    for(const c of group)c.onFrame=null
    info.elapsed=+((performance.now()-start)/1000).toFixed(2)
    info.winners=score
  }
}
