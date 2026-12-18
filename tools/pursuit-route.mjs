// A deterministic queue with one changeable bottleneck, a bridge deck and
// a second-floor finish. Movement, flooding, sight, attacks and the attack
// cooldown all run in the game. Withdraw each actor after its first bite.
import {Game} from '../src/game.js'
import {infected,MAX_INFECTED} from '../src/horde.js'
import {rect,bounds,dist,dist2} from '../src/geo.js'
import {stairBarriers} from '../src/stairs.js'
import {route} from '../src/stair-frame.js'
import {flat} from '../tests/fixture.mjs'
import {PursuitTrace} from './pursuit-trace.mjs'

const gate='yard',rate=20,seed='Concourse',a=[.45,7],b=[4.85,7]
function course(){
  const d=flat()
  const wall=(a,b,door)=>d.solids.push({a,b,r:.08,h:3,y:0,door})
  wall([-1,16],[62,16])
  wall([-62,7],a);wall(a,b,gate);wall(b,[62,7])
  d.doors=[{id:gate,p:[2.65,7],a,b,u:[1,0],out:[0,1],w:4.4,y:0}]
  const water=rect([0,-5],[1,0],128,6)
  d.features=[
    {kind:'area',p:water,box:bounds(water),tags:{natural:'water'}},
    {kind:'line',p:[[-2,-1],[-2,-9]],tags:{highway:'footway',bridge:'yes',width:'4.3'}}
  ]
  const p=rect([0,-17],[1,0],11,14)
  const stairs={kind:'straight',id:'hall',y:0,levels:2,rise:3.12,run:6,length:6,half:1.51,steps:18,
    p:[0,-13],u:[0,-1],v:[1,0],seed:29,design:{frame:'timber'},windows:[[],[]],wall:0}
  d.rooms=[{id:'hall',name:'Hall',type:'home',p,box:bounds(p),stairs,y:0,top:6.24,door:[0,-10],u:[-1,0]}]
  stairBarriers({solid:(a,b,y,h,door,r)=>d.solids.push({a,b,y,h,r})},stairs)
  const target=route(stairs,1).at(-1)
  const g=new Game({seed,town:'Yard',p:target,centre:target,yaw:0},{mode:'horde'})
  g.integrate(d)
  g.y=stairs.rise;g.room=g.space.room(g.p,g.y)
  g.space.open.add(gate)
  return g
}

function track(z,g){
  const distance=Math.hypot(dist(z.p,g.p),g.y)
  return {id:z.id,start:z.p.slice(),p:z.p.slice(),y:0,initial:distance,goal:distance,metres:0,
    cap:z.pursuit,peak:0,stuck:0,stall:0,pursuit:0,points:{},contact:null}
}
export function pursuitRoute(count=MAX_INFECTED,selected){
  if(!Number.isInteger(count)||count<1||count>MAX_INFECTED)throw Error('Select 1 to 250 pursuers')
  const g=course(),trace=selected&&new PursuitTrace(selected,7200)
  const actors=[],live=new Map(),events=[],failures=[]
  for(let i=0;i<count;i++){
    const slot=i*37%MAX_INFECTED
    const z=infected('queue/'+i,[(slot%25-12)*1.11+2,21+Math.floor(slot/25)*1.16],g.seedInt,true)
    const row=track(z,g)
    live.set(z,{row,mark:z.p,still:0});actors.push(row);g.enemies.push(z)
  }
  const fail=(row,reason)=>{
    if(!row.error){row.error=reason;failures.push({id:row.id,at:g.time,p:row.p,y:row.y,reason})}
  }
  g.bite=z=>{
    const {row}=live.get(z)
    if(row.contact!==null||z.hp<=0||Math.abs((z.floorY??0)-g.y)>=1.04||dist(z.p,g.p)>=1.247||
       g.space.cast(z.p,z.floorY+1.24,g.p,g.y+1,.065)<.99)fail(row,'contact')
    row.contact=g.time
  }
  const maxTicks=(90+count)*rate
  for(let tick=0;tick<maxTicks&&live.size;tick++){
    if(tick===rate||tick===rate*6){
      if(tick===rate)g.space.blocked.add(gate)
      else g.space.blocked.delete(gate)
      g.navVersion++
      events.push({tick,blocked:g.space.blocked.has(gate),nav:g.navVersion})
    }
    g.time=(tick+1)/rate
    g.horde.update(1/rate)
    trace?.sample(g)
    if(events.at(-1)?.tick===tick)events.at(-1).field=g.horde.flow.version
    if(live.size!==g.enemies.length)throw Error('A pursuer disappeared')
    let withdraw=false
    for(const z of g.enemies){
      const entry=live.get(z),{row}=entry,p=z.p,[x,depth]=p,y=z.floorY??0
      const metres=dist(row.p,p)
      const crossing=at=>row.p[0]+(x-row.p[0])*(at-row.p[1])/(depth-row.p[1])
      row.metres+=metres;row.peak=Math.max(row.peak,metres*rate)
      row.stuck=Math.max(row.stuck,z.stuck)
      if(dist2(entry.mark,p)>.35**2){entry.mark=p;entry.still=g.time}
      row.stall=Math.max(row.stall,g.time-entry.still)
      if(z.force||z.alert>0)row.pursuit++
      if(row.peak>row.cap+.00001||Math.abs(y-row.y)>.24)fail(row,'jump')
      if(g.space.solid(p,y,.291,1.6)||g.space.water(p))fail(row,'collision')
      if(depth<16){
        if(!row.points.bend&&crossing(16)>=-1.32)fail(row,'bend')
        row.points.bend??=g.time
      }
      if(depth<7){
        if(!row.points.gate&&(crossing(7)<a[0]+.32||crossing(7)>b[0]-.32||g.space.blocked.has(gate)))fail(row,'gate')
        row.points.gate??=g.time
      }
      if(depth< -5){
        if(!row.points.bridge&&Math.abs(crossing(-5)+2)>2.15)fail(row,'bridge')
        row.points.bridge??=g.time
      }
      if(y>.2)row.points.stair??=g.time
      row.p=p.slice();row.y=y;row.goal=Math.hypot(dist(p,g.p),y-g.y)
      if(row.contact!==null){
        if(!row.points.stair)fail(row,'floor')
        live.delete(z);withdraw=true
      }
    }
    if(withdraw)g.enemies=g.enemies.filter(z=>live.has(z))
  }
  for(const {row} of live.values())fail(row,'lost')
  return {seed,rate,events,ticks:g.horde.tick,arrived:count-live.size,failures,actors,trace:trace?.report()}
}
if(import.meta.main)console.log(JSON.stringify(pursuitRoute(MAX_INFECTED,process.argv[2])))
