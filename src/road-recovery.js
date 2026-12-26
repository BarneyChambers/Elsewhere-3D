import {dist2,heading,sub} from './geo.js'
import {change} from './items.js'
import {roomFor} from './packing.js'
import {coachPlan} from './coach/plan.js'
import {isBike} from './cycles/catalogue.js'
import {registration} from './motor-record.js'
import {nearbyWreck} from './motor-service.js'
import {petrolSpec,rangeKm,remainingLitres} from './petrol.js'
import {canTalk} from './company.js'
import {keyName} from './key-bindings.js'

// One tin is always one litre. Using the ordinary 44%-of-a-tank can for a
// transfer would turn a moped's tank into a truckful of free petrol.
export const reserveL=1,leaveL=.5
const jobs={
  draw:{name:'Fill reserve tin',cost:{scrap:1},gain:{roadTin:1},seconds:3.6,noise:18},
  patch:{name:'Field repair',cost:{scrap:2,wire:1},seconds:5.4,noise:36},
  strip:{name:'Strip wreck',gain:{scrap:3,wire:1},seconds:4.8,noise:48}
}
export const roadJob=kind=>jobs[kind]
export const petrolCar=v=>{
  if(!v)return false
  if(!isBike(v))return true
  const plan=coachPlan(v)
  return !plan.pedal&&!plan.electric
}
export const stopped=v=>!!v&&!v.tumble&&!v.rolling&&!v.fall&&!v.airborne&&!v.burnout&&
  Math.hypot(v.v||0,v.lateral||0)<=.12&&Math.abs(v.spin||0)<.022
export function roadAlert(g,v,hp,fuel){
  if(g.serverReplica||g.dead||!v||g.driving!==v.id)return
  const disabled=hp>0&&v.hp<=0
  if(disabled||fuel>0&&v.fuel<=0){
    const status=disabled?'Disabled':petrolCar(v)?'Tank empty':'Battery flat'
    g.message(status+' · Stop and open storage for recovery options',4.8,'road')
  }else if(fuel>=1&&v.fuel<1&&petrolCar(v)){
    g.message('Below 1% · '+rangeKm(v).toFixed(1)+' km rated · Find fuel on the map',4.5,'road')
  }
}
const unclaimed=v=>v.generated&&v.tripTime==null&&!v.metres&&!v.parked&&!v.nick&&!v.favourite&&
  !v.homeGarage&&!v.military&&!v.tow&&!v.traffic&&!v.getaway
export function claimRoadCar(g,v,issued=false){
  // The first seat to drive a public vehicle keeps its field-service
  // rights. A later driver cannot take over by sitting down and exiting.
  if(g.roadSeat&&!g.serverReplica&&!v.roadKeeper&&(issued||unclaimed(v)))v.roadKeeper=g.roadSeat
  if(g.roadReturn?.id===v.id&&!g.serverReplica)delete g.roadReturn
}
function authority(g,v){
  if(g.coopWorld)return 'Field work needs a dedicated host'
  if(g.driverOf?.(v.id)||g.passengerOf?.(v.id)||g.partner?.ride===v.id||g.partner?.board?.id===v.id||
    g.roadOccupied?.(v.id))return 'Vehicle occupied'
  if(v.traffic||v.getaway||v.driverHP>0)return 'Vehicle in use'
  if(g.roadSeat||g.serverReplica||g.driverOf){
    if(v.roadKeeper)return v.roadKeeper===g.roadSeat?'':'Another driver’s vehicle'
    // Pre-claim saves and commissioned or private vehicles do not imply
    // permission. A generated, unclaimed public vehicle is a valid donor.
    if(!unclaimed(v))return 'Reserved vehicle'
  }
  return ''
}

export function roadTarget(g){
  const record=g.roadReturn
  if(!record)return
  const live=g.vehicles?.[record.id]
  const v=live?.roadKeeper&&live.roadKeeper!==g.roadSeat?undefined:live
  return {id:record.id,p:v?.p??record.p,v}
}
export function canMarkRoadCar(g,f){
  const v=g.vehicles?.[f?.vehicle]
  if(g.dead||g.coopWorld||g.passenger||!v||typeof v.id!=='string'||v.id.length>512||!stopped(v)||!g.canReachCar(v)||
    f.id!=='boot/'+v.id||g.bootSource()?.id!==f.id)return false
  if(g.roadSeat&&(v.id===g.driving?v.roadKeeper!==g.roadSeat:authority(g,v)))return false
  return true
}
export function markRoadCar(g,f){
  if(g.serverReplica||!canMarkRoadCar(g,f))return false
  const v=g.vehicles[f.vehicle]
  v.modified=true
  g.roadReturn={id:v.id,p:v.p.slice()}
  g.message('Return saved · Map → Vehicles · '+registration(v),4,'road')
  return true
}

// Only locate things which the current terrain stream has actually
// instantiated. Do not open an unknown boot or scan through garage doors.
export function* roadLeads(g,kind,skip,away){
  if(!['donor','wreck','ride'].includes(kind))return
  for(const {v,wreck} of g.space.decks.values()){
    if(!v||v.id===skip||!!wreck!==(kind==='wreck'))continue
    const d=dist2(v.p,g.p)
    if(d>=180**2||Math.abs(v.y-g.y)>18||v.homeGarage||away&&dist2(v.p,away)<12**2||!stopped(v)||!g.space.get(v.p))continue
    if(wreck){
      if(g.salvaged?.[v.id])continue
    }else{
      if(g.vehicles[v.id]!==v||authority(g,v))continue
      if(kind==='donor'&&(v.sealed||!petrolCar(v)||remainingLitres(v)<reserveL+leaveL))continue
      if(kind==='ride'&&(v.hp<=0||v.fuel<=0&&!(isBike(v)&&coachPlan(v).pedal)))continue
    }
    yield v
  }
}
export function nearbyRoad(g,kind,skip,away){
  let best=180**2,found
  for(const v of roadLeads(g,kind,skip,away)){
    const d=dist2(v.p,g.p)
    if(d<best){best=d;found=v}
  }
  return found&&{p:found.p.slice(),metres:Math.ceil(Math.sqrt(best)),id:found.id}
}

function workSite(g,v){
  if(g.dead||g.health<=0||g.driving||g.passenger||g.flight||g.pilot||g.helm||g.seat||g.vault||g.descent||
    g.board||g.swimming||g.air||g.support||g.evading||g.trainTrip)return 'Stand beside it on foot'
  if(!stopped(v)||g.space.decks.get(v.id)?.v!==v||!g.space.get(v.p))return 'Wait for it to stop'
  if(Math.abs(g.y-v.y)>1.45||!g.canReachCar(v))return 'Move closer'
  return authority(g,v)
}
function sourceOf(g,f,kind){
  if(kind==='strip')return f?.kind==='car'&&!f.vehicle&&typeof f.id==='string'&&f.id&&
    Object.hasOwn(g.cache,f.id)&&nearbyWreck(g,f.id)
  if(!f?.vehicle||f.id!=='boot/'+f.vehicle||!Object.hasOwn(g.vehicles,f.vehicle))return
  return g.vehicles[f.vehicle]
}
function helped(g){
  const a=g.partner
  return !!(a?.joined&&a.follow&&a.health>0&&a.outfit==='female-mechanic'&&!a.board&&canTalk(g,a))
}
export function workPlan(g,f,kind){
  if(typeof kind!=='string')return
  const quiet=kind.startsWith('quiet-')
  if(quiet)kind=kind.slice(6)
  if(!Object.hasOwn(jobs,kind))return
  const v=sourceOf(g,f,kind)
  if(!v)return
  const spec=jobs[kind],helper=helped(g)
  // Work by hand takes longer in the open. No extra stock or clock
  // advance. Crew skill and pace affect actual hearing events together.
  const seconds=Math.round(spec.seconds*(quiet?16:10)*(helper?.75:1))/10
  const noise=Math.ceil(spec.noise*(quiet?.4:1)*(helper?.67:1))
  const plan={v,kind,name:spec.name+(quiet?' quietly':''),quiet,helper,seconds,noise,pack:{...spec.gain},boot:{}}
  let error=g.coopWorld?'Field work needs a dedicated host':''
  if(kind==='strip'){
    if(!stopped(v)||g.passenger||g.pilot||g.helm||g.board||g.air||g.evading||g.descent||g.trainTrip)error='Stand beside the wreck'
    if(g.roadOccupied?.(v.id))error='Another survivor is working here'
  }else{
    error=workSite(g,v)
    if(!error&&(!Object.hasOwn(g.cache,f.id)||v.sealed))error='Open this vehicle’s storage first'
    if(!error&&kind==='draw'){
      if(!petrolCar(v))error='Petrol engines only'
      else if(!(remainingLitres(v)>=reserveL+leaveL))error='Leave at least 0.5 L in the tank'
    }
    if(!error&&kind==='patch'&&v.hp>0)error='For disabled vehicles only'
  }
  if(!error&&(g.damage>0||g.attack||g.reload||g.stagger>0))error='Get clear before working'
  if(!error&&(g.roadWork||g.roadPose))error='Finish the current job first'
  if(!error){
    const missing=[]
    for(const [id,n] of Object.entries(spec.cost||{})){
      const stored=Math.min(n,g.cache[f.id]?.[id]||0)
      if(stored)plan.boot[id]=stored
      const held=n-stored
      if(held>(g.bag[id]||0))missing.push((held-(g.bag[id]||0))+' '+id)
      if(held)plan.pack[id]=-held
    }
    error=missing.length?'Need '+missing.join(' + '):roomFor(g,plan.pack)
  }
  if(error)plan.error=error
  return plan
}

function refuse(g,reason){
  g.message(reason,3.35,'road')
  return false
}
export function clearRoadWork(g){
  delete g.roadWork
  delete g.roadPose
  requests.delete(g)
  if(g.gesture?.road){
    if(g.lastHandGesture===g.gesture)g.handBusy=g.time
    g.gesture=null
  }
}
function kneel(g,job){
  const remaining=job.plan.seconds-job.elapsed
  const length=remaining/Math.ceil(remaining/1.48)
  job.poseEnd=job.elapsed+length
  g.gesture={name:'Fixing_Kneeling',length,road:true}
}
// A dedicated observer receives only knee timing. The survivor who
// requested this action knows the tool too. Retain that hint outside
// game state and reveal it only while the server confirms the pose.
const requests=new WeakMap()
export function requestRoadTool(g,{kind,v,seconds}){
  if(!g.serverReplica||g.roadPose)return
  requests.set(g,{kind,id:v.id,seconds,p:g.p.slice(),until:performance.now()+1600})
}
export function observedRoadTool(g){
  const hint=requests.get(g)
  if(!hint?.plan||!g.roadPose)return
  if(performance.now()>hint.until||g.space.decks.get(hint.id)?.v!==hint.plan.v){
    requests.delete(g)
    return
  }
  hint.elapsed=Math.min(hint.seconds,Math.max(hint.elapsed,g.time-hint.started))
  return hint
}
export function receiveRoadPose(g,length){
  const prior=g.roadPose
  const hint=requests.get(g)
  if(hint){
    const now=performance.now()
    if(now>hint.until||dist2(hint.p,g.p)>.3**2)requests.delete(g)
    else if(length){
      if(!prior){
        const {kind,id,seconds}=hint,v=g.space.decks.get(id)?.v
        if(v&&stopped(v)){
          hint.plan={kind,v,seconds}
          hint.elapsed=Math.max(0,seconds/Math.ceil(seconds/1.48)-length)
          hint.started=g.time-hint.elapsed
        }
      }
      hint.until=now+650
    }
  }
  if(length){
    if(!prior||length>prior)g.gesture={name:'Fixing_Kneeling',length,road:true}
    g.roadPose=length
  }else if(prior)clearRoadWork(g)
  return !!length!==!!prior
}
export function startRoadWork(g,f,kind){
  if(g.serverReplica||g.coopWorld||g.roadWork||g.dead||g.health<=0||g.interaction&&!g.interaction.done)return false
  const plan=workPlan(g,f,kind)
  if(!plan||plan.error)return refuse(g,plan?.error||'Check the vehicle again')
  const {v,name,seconds,noise}=plan
  g.roadWork={kind,f:{id:f.id,vehicle:f.vehicle,kind:f.kind},plan,elapsed:0,space:g.space,p:g.p.slice(),from:v.p.slice(),health:g.health}
  g.yaw=heading(sub(v.p,g.p));g.focus=false;g.speed=0;g.velocity=[0,0]
  kneel(g,g.roadWork)
  g.horde.hear(v.p,noise,seconds,false,v.y,null,v.id)
  g.message(name+' · '+seconds.toFixed(1)+' s · Move to cancel',seconds+.2,'road')
  return true
}
// Work runs on ordinary live ticks. There is no skip of the shared clock,
// reservation or saveable pending output. Every input is checked again at
// hand contact, including the wreck's one shared salvage claim.
export function stepRoadWork(g,dt,input,continueWalk){
  const job=g.roadWork
  if(!job)return
  const {plan,f,kind}=job,v=plan.v
  if(g.serverReplica||g.space!==job.space||g.dead||g.health<job.health||g.damage>0||g.stagger>0||
    g.driving||g.passenger||g.board||g.flight||g.pilot||g.helm||g.attack||g.reload||g.focus||g.air||
    g.evading||g.support||g.seat||g.vault||g.swimming||g.descent||g.trainTrip||
    input.w||input.a||input.s||input.d||input.jump||input.hit||dist2(g.p,job.p)>.3**2||g.gesture&&!g.gesture.road||
    !stopped(v)||dist2(v.p,job.from)>.25**2||g.interaction&&!g.interaction.done){
    clearRoadWork(g)
    return refuse(g,'Work stopped · supplies kept')
  }
  job.elapsed+=dt
  if(job.elapsed+1e-8<plan.seconds){
    const left=Math.ceil(plan.seconds-job.elapsed)
    if(left<Math.ceil(plan.seconds)&&left!==job.left){
      job.left=left
      g.message(plan.name+' · '+left+' s left · Move to cancel',left+.2,'road')
    }
    if(job.elapsed>=job.poseEnd&&plan.seconds-job.elapsed>.25)kneel(g,job)
    return
  }
  clearRoadWork(g)
  const next=workPlan(g,f,kind)
  if(!next||next.v!==v||next.error||plan.helper&&!next.helper||
    Object.keys(plan.boot).some(id=>next.boot[id]!==plan.boot[id])||
    Object.keys(plan.pack).some(id=>next.pack[id]!==plan.pack[id])||!g.exchange(next.pack))
    return refuse(g,next?.error||'Work stopped · check crew, vehicle and supplies')
  for(const [id,n] of Object.entries(next.boot))change(g.cache[f.id],id,-n)
  let note
  if(plan.kind==='strip'){
    g.salvaged??={}
    g.salvaged[v.id]='parts'
    note='3 scrap + 1 wire · No spare remains'
  }else{
    v.modified=true
    if(plan.kind==='draw'){
      v.fuel=(remainingLitres(v)-reserveL)*100/petrolSpec(v).litres
      note=g.roadReturn?'1 L ready':'1 L in your pack · Open storage at the empty vehicle'
    }else{
      v.hp=12
      note='Field repair · 12% condition · Use a kit for a lasting repair'
    }
  }
  // Only the previously displayed local job sees this completion marker.
  // Its supplies have committed, so the last stroke can withdraw normally.
  job.finished=true
  g.train('drive',1)
  if(g.roadReturn&&plan.kind!=='patch')note+=' · '+(continueWalk?.(g,job)||keyName('journal')+' → Cars for the next walk')
  g.message(note,4.2,'road')
  g.updateContext()
  g.onSave()
  return true
}

export function reservePlan(g,f){
  const v=f?sourceOf(g,f,'pour'):g.targetCar()
  if(!v)return {error:'Move closer to a vehicle'}
  if(g.roadWork||g.roadPose)return {error:'Finish the current job first'}
  const error=workSite(g,v)
  if(error)return {error}
  if(!petrolCar(v))return {error:'Petrol engines only'}
  const tank=petrolSpec(v).litres,left=remainingLitres(v)
  if(tank-left<reserveL-1e-8)return {error:'Make room for a full litre'}
  const boot=f&&!v.sealed&&g.cache[f.id]?.roadTin
  if(!boot&&!g.bag.roadTin)return {error:'Bring a 1 L reserve tin'}
  return {v,tank,left,boot}
}
export function pourReserve(g,f){
  if(g.serverReplica||g.coopWorld)return false
  const {v,tank,left,boot,error}=reservePlan(g,f)
  if(error)return refuse(g,error)
  if(boot)change(g.cache[f.id],'roadTin',-1)
  else if(!g.give('roadTin',-1))return false
  v.fuel=Math.min(100,(left+reserveL)*100/tank)
  v.modified=true
  g.gesture={name:'Fixing_Kneeling',length:1.16}
  g.message('Added 1 L · '+remainingLitres(v).toFixed(1)+' L in tank',3.35,'road')
  g.updateContext()
  return true
}
