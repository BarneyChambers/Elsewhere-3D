import {writeNote} from './field-log.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {roleRequirements} from '../Elsewhere/src/world-depth/index.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {gameFormat} from './saves.js'
import {postLedger} from './world-depth/cash/contract.js'
import {dist2,facing,hash,lerp,roll} from './geo.js'
import {garageOccupied} from './garage-parking.js'
import {factory,fitSetup,handling,sameSetup,validSetup} from './tuning.js'
import {learning} from './wellbeing.js'
import {walkStep} from './walking-route.js'
import {withinReach} from './vicinity.js'

const pair=Object.freeze({game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID})
const visitors=new WeakMap(),names=['Final drive','Spring trim','Damping']
const shared=new WeakSet()
export function suppressMotel(g){shared.add(g)}
const solo=g=>!shared.has(g)&&g.mode==='explore'&&!g.benchmark&&!g.replica&&!g.serverReplica&&!g.guest&&
  !g.coopWorld&&!g.coopLive&&!g.otherSimulation&&!g.metroParty&&g.seatId==null&&g.roadSeat==null
const due=at=>(Math.floor(at/1440)+1)*1440+540
function request(id,seed){
  const n=hash(id,hash(seed))
  return [1+n%3,-1-(n>>>5)%3,1+(n>>>10)%3,0,0]
}

// Keep the guest's one promised item reward separate from the player's
// spendable balance. CASH reserves twenty physical coins and the native
// backpack must take the whole stack before its receipt can be published.
let roles
export function motelPlan(planKey,r,points){
  const {aliasOf,belongsTo}=roles??=roleRequirements()
  const root=aliasOf.EV004
  if(!root||belongsTo[aliasOf.EVP006]!==root)return
  const entity=role=>JSON.stringify([planKey,'entity',role,0])
  const bindings=['EV004','EVP006'].flatMap((alias,i)=>{
    const role=aliasOf[alias],{p,y}=points[i],at=Object.freeze([p[0],y,p[1]])
    return [Object.freeze({role,at,slot:0,level:0,id:entity(role),source:r.room,siteId:r.station,
      ...i&&{parentId:entity(root)}}),Object.freeze({role:alias,aliasOf:role,slot:0})]
  })
  return Object.freeze({key:planKey,seed:r.seed,version:1,bindings:Object.freeze(bindings)})
}

function payment(g,s,paid){
  const planKey=viewWorldKey(g.seed),role=(roles??=roleRequirements()).aliasOf.EV004
  const source=JSON.stringify([planKey,'explore',g.nonce]),sink=JSON.stringify([planKey,'entity',role,0])
  const identity={planKey,schema:1,slot:0,role,entity:sink}
  const request=JSON.stringify([source,s.id,s.at])
  const wallet={posted:0,available:0,capacity:20}
  const accounts=[{...wallet,id:'pocket',owner:source,stock:[]},
    {...wallet,id:sink,owner:sink,stock:[{item:'coins',quantity:20}]}]
  const input={request,wallet:'pocket',source,sink,item:'coins',quantity:20,amount:0,state:'reserve'}
  const ctx={pair,seed:g.seed,identity,authority:'host',access:true,payer:source,target:sink,
    price:0,reason:'Quiet hours',expectedRevision:0}
  const hold=postLedger({planKey,revision:0,accounts,pending:[],receipts:[]},input,ctx)
  if(!hold.ok)return
  if(!paid)return hold.next.pending[0]
  const held=s.paid===null?s.order:hold.next.pending[0]
  const result=postLedger({...hold.next,pending:[held]},{...input,state:'commit'},{...ctx,expectedRevision:1})
  if(result.ok&&result.next.accounts[0].stock.some(o=>o.item==='coins'&&o.quantity===20))return result.receipt
}

function sameOrder(s,row){
  return !!s&&!!row&&Object.keys(row).length===Object.keys(s).length&&Object.keys(row).every(k=>
    Object.hasOwn(s,k)&&(k==='lines'?Array.isArray(s.lines)&&!s.lines.length:s[k]===row[k]))
}

// Only a finished job survives checkout. The preview never mutates a
// vehicle and cannot become a repair, a spare boot or a drivable car.
export function validMotel(g){
  const s=g.motelJob
  if(s===undefined)return true
  if(!s||g.mode!=='explore'||typeof g.seed!=='string'||s.seed!==g.seed||
    typeof s.id!=='string'||s.id.length>512||
    !s.id.startsWith('highway/')||!s.id.endsWith('/carpark/guest-car')||
    !Number.isFinite(s.at)||s.at<0||!(s.paid===null||Number.isFinite(s.paid)&&s.paid>=due(s.at))||
    Object.keys(s).length!==5||!['seed','id','at','paid','order'].every(k=>Object.hasOwn(s,k))||
    !sameOrder(s.order,payment(g,s,s.paid!==null)))return false
  const car=g.vehicles?.[s.id]
  return !car||car.motel===true&&car.id===s.id&&validSetup(car.setup)&&sameSetup(car.setup,request(s.id,s.seed))
}

function clearBay(space,r){
  const level=r.car.y
  for(const corner of r.box){
    const h=space.ground(corner,level)
    if(!space.get(corner)||!Number.isFinite(h)||Math.abs(h-level)>.42||space.water(corner,h)||
      space.solid(corner,h,.14,1.8,r.car.id))return
  }
  for(let i=0;i<=4;i++){
    const p=lerp(lerp(r.box[0],r.box[1],.5),lerp(r.box[3],r.box[2],.5),i/4)
    if(space.solid(p,level,1.16,1.85,r.car.id))return
  }
  return true
}

export function motelPath(space,r){
  if(clearBay(space,r))return meetingPath(space,r)
}

// A visitor who has already reached the appointment can take another
// way in. Keep the guest and the round trip to the actual approach clear.
function meetingPath(space,r,{ignore,local=false}={}){
  let p=local?r.approach:r.walk,y=space.ground(p,r.car.y)
  const steps=[],route=local?[r.guest,r.approach]:[r.path,r.approach,r.guest,r.approach,r.path,r.walk]
  for(const end of route){
    const begin=p,n=Math.ceil(Math.sqrt(dist2(p,end))/.45)
    for(let i=1;i<=n;i++){
      const next=lerp(begin,end,i/n)
      y=walkStep(space,p,next,y,.35,.4,ignore)
      if(!Number.isFinite(y))return
      p=next
    }
    steps.push({p:end,y})
  }
  return local?steps:[steps[2],steps[1]]
}

export function attachMotel(g,d){
  const r=d.motelGuest
  if(solo(g)&&r&&d.seed===g.seedInt&&r.seed===g.seed&&r.car?.id===r.station+'/guest-car'&&
    r.room?.endsWith('/room/01')&&r.room.slice(0,-8)+'/carpark'===r.station)visitors.set(g,{d,r,turn:0})
}

export function releaseMotel(g,key){
  if(visitors.get(g)?.d.key===key)visitors.delete(g)
}

function guestRoom(g,r){
  for(const d of g.space.sectors.values())if(d.rooms.some(o=>o.id===r.room&&o.layout==='motel')&&
    d.doors.some(o=>o.id===r.room))return true
  return false
}

// The car belongs to this generated bay. A parked chassis can be struck
// and retained in the save, but a replacement cannot earn a fitting.
function original(v,d,car){
  return v?.id===car.id&&v.generated===true&&v.motel===true&&v.type==='car'&&
    v.owner===d.key&&v.model===car.model
}
function stopped(g,v){
  return v.hp>0&&!v.v&&!v.lateral&&!v.spin&&!v.rolling&&!v.tumble&&!v.tow&&!v.setup&&
    !g.rolling.has(v.id)&&g.driving!==v.id&&g.support!==v.id
}
const parked=(v,car)=>v.yaw===car.yaw&&dist2(v.p,car.p)<=.01&&Math.abs(v.y-car.y)<.42

// While the player is away, the guest can straighten the same operable
// car on arrival. Keep the damage, fuel and vehicle identity. Another
// occupant or the saved player always wins the space.
export function parkMotel(g){
  const row=visitors.get(g)
  if(!row||!solo(g)||g.motelJob!==undefined)return
  const {d,r}=row,v=r.car,current=g.vehicles[v.id]
  if(g.space.sectors.get(d.key)!==d||d.motelGuest!==r||g.wreckage[v.id])return
  if(current&&(!original(current,d,v)||!stopped(g,current)||parked(current,v)||
    !current.modified||g.ready&&dist2(g.p,v.p)<45**2))return
  if(!guestRoom(g,r)||garageOccupied(g,v,current)||!clearBay(g.space,r)||
    !meetingPath(g.space,r,{ignore:current?.id}))return
  if(current){
    Object.assign(current,{p:v.p.slice(),y:v.y,yaw:v.yaw,u:facing(v.yaw)})
    delete row.steps
    row.turn++
    return
  }
  g.vehicles[v.id]={...v,p:v.p.slice(),owner:d.key,generated:true,type:'car',motel:true,
    u:facing(v.yaw),fuel:30+roll(hash(v.id),17)*41,hp:100,v:0}
}

export function motelGuest(g){
  const row=visitors.get(g)
  if(!row||!solo(g)||g.dead||g.room||g.driving||g.helm||g.air||g.pilot||g.passenger||g.trainTrip)return
  const {d,r}=row,v=g.vehicles[r.car.id],s=g.motelJob
  const now=g.clock%1440
  if(dist2(g.p,r.guest)>45**2||g.space.sectors.get(d.key)!==d||d.motelGuest!==r||
    g.rain>.9||g.snow>.6||now<360||now>=1260||g.clock<row.declined||!guestRoom(g,r))return
  // The guest owes an accepted job at this address even after checkout.
  // A displaced car still obstructs the actual meeting, like any other car.
  if(s!==undefined){
    if(!s?.order||s.id!==r.car.id||s.seed!==g.seed||v&&!original(v,d,r.car))return
  }else if(!original(v,d,r.car)||!stopped(g,v)||!parked(v,r.car))return
  const y=g.space.ground(r.guest,r.car.y)
  if(!Number.isFinite(y)||g.space.water(r.guest,y)||g.space.solid(r.guest,y,.35,1.74))return
  return {p:r.guest,y,yaw:r.yaw,v,r}
}

function resolveOffer(g){
  const guest=motelGuest(g)
  if(!guest||g.seat||g.swimming||dist2(g.p,guest.r.approach)>.68**2||!withinReach(g,guest))return
  const s=g.motelJob,row=visitors.get(g),{v,p,y}=guest
  const phase=s?(s.paid!==null?'thanks':g.clock>=due(s.at)?'collect':'later'):row.steps?'adjust':'ask'
  const id=guest.r.car.id
  const item={id:JSON.stringify([g.seed,id,phase,row.turn,g.day,row.steps]),p,y:y+1.12}
  return {item,phase,row,v,goal:request(id,g.seed)}
}

const labels={ask:'Help quiet the guest’s car',later:'Check the payment time',
  collect:'Collect 20 coins',thanks:'Talk to the guest'}
export function motelChoices(g,push){
  const row=visitors.get(g)
  if(!row)return
  const offer=resolveOffer(g)
  if(!offer){
    if(row.steps){delete row.steps;row.turn++}
    return
  }
  const {phase,item,goal}=offer
  if(phase==='adjust'){
    for(const [i,name] of names.entries()){
      const n=Math.abs(row.steps[i])
      const gauge='▰'.repeat(n)+'▱'.repeat(Math.abs(goal[i])-n)
      push(item,'quiet'+i,name+'  '+gauge+'  '+row.steps[i]+' / '+goal[i]+'  ·  Adjust')
    }
    if(sameSetup(row.steps,goal))push(item,'quietFit','Fit quiet touring setup')
    push(item,'quietLeave','Cancel preview')
  }else{
    push(item,'quietTalk',labels[phase])
    if(phase==='ask')push(item,'quietLeave','Decline the request')
  }
}

export function answerMotel(g,item,action){
  const o=resolveOffer(g)
  if(!o||o.item.id!==item?.id)return false
  const {phase,row,v,goal}=o
  const message=text=>{g.message(text,7);return true}
  if(action==='quietLeave'&&(phase==='ask'||phase==='adjust')){
    if(phase==='ask')row.declined=g.clock+30
    delete row.steps;row.turn++
    return message('No changes made to the car.')
  }
  const points=g.motelJob?meetingPath(g.space,row.r,{local:true}):motelPath(g.space,row.r)
  if(!points||!validMotel(g)||row.d.fixtures.filter(f=>f.station===row.r.station).length!==2)return false
  const planKey=viewWorldKey(g.seed),plan=motelPlan(planKey,row.r,points)
  if(!plan)return false
  for(const b of [plan.bindings[0],plan.bindings[2]]){
    const address={schema:1,planKey,role:b.role,entity:b.id,level:0,slot:0}
    const hit=resolveRole({planKey},address,{plan,pair,lookup})
    if(!hit.ok||hit.receipt.siteId!==b.siteId||hit.receipt.at.some((n,i)=>b.at[i]!==n))return false
  }
  if(phase==='adjust'){
    const i=['quiet0','quiet1','quiet2'].indexOf(action)
    if(i>=0){
      row.steps[i]=row.steps[i]===goal[i]?0:row.steps[i]+Math.sign(goal[i])
      row.turn++
      return message(names[i]+'  '+row.steps[i]+' / '+goal[i]+(sameSetup(row.steps,goal)?'  ·  Ready to fit':''))
    }
    if(action!=='quietFit'||!sameSetup(row.steps,goal))return false
    const before=handling(v),gain=Math.min(1,Math.max(0,800-(g.skills.craft||0))),rate=learning(g,'craft')
    const job={seed:g.seed,id:v.id,at:g.clock,paid:null}
    const order=payment(g,job,false)
    if(!order||!Number.isFinite(rate)||rate<=0||!fitSetup(v,goal))return false
    delete row.steps
    g.motelJob={...job,order}
    if(gain>0)g.train('craft',gain/rate)
    const label=row.r.name+' · Guest · Day '+(2+Math.floor(job.at/1440))+' at 09:00'
    const noted=writeNote(g,'Trail',label,undefined,row.r.approach)
    const pickup=Math.round((1-handling(v).launch/before.launch)*100)
    return message('Longer gears soften launch by '+pickup+'%.'+(gain?' Craft improved.':' Craft at maximum.')+
      ' Collect 20 coins here tomorrow from 09:00.'+(noted?' See field notes.':''))
  }
  if(action!=='quietTalk')return false
  if(phase==='ask'){
    row.steps=factory.slice();row.turn++
    return message('My engine wakes the guests. Match the three tyre and trim gauges, then fit or cancel.')
  }
  if(phase==='later')return message('Collect 20 coins from 09:00 on day '+(2+Math.floor(g.motelJob.at/1440))+'.')
  if(phase==='thanks')return message('Thanks again. Everyone slept through my early start.')
  const order=payment(g,g.motelJob,true)
  if(!order)return false
  if(!g.give(order.item,order.quantity))return message('Make space for 20 coins and come back.')
  g.motelJob={...g.motelJob,paid:g.clock,order}
  return message('You received 20 coins for quieting the car.')
}
