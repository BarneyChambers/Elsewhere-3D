import {add,dist,dist2,facing,heading,sub} from './geo.js'
import {keyName} from './key-bindings.js'
import {isBike,isPedal} from './cycles/catalogue.js'
import {walkStep} from './walking-route.js'
import {stage} from './horde-rules.js'

export const signalRadius=10,escapeRadius=30,clearRadius=5,escapeSeconds=12
export const escapeTarget=number=>1+Math.floor((stage(number)-1)/4)
export const escaped=(b,number)=>b?.runs?.length===escapeTarget(number)
export const escapeMethods={foot:'On foot',bicycle:'Bicycle',motorbike:'Motorbike',car:'Car'}
export const signalNames={call:'Call',horn:'Horn',bell:'Bell'}
const counters=['distance','driven','cycled','motorcycled']
const methods=['foot','car','bicycle','motorbike']
const signalType=g=>!g.driving?'call':isPedal(g.vehicles[g.driving])?'bell':'horn'
const ground=g=>!g.flight&&!g.pilot&&!g.helm&&!g.passenger&&!g.trainTrip&&!g.horde.underground
const elapsed=g=>g.time-g.round.start
const outOfReach=g=>g.horde.count>0&&g.horde.count===g.horde.unplaced?.length
const offsets=[0,2,-2,4,-4,6,-6,8,1,-1,3,-3,5,-5,7,-7]
const turns=[0,.5,-.5,1,-1]
const bearings=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW']
export const openingDirection=(p,q)=>bearings[(Math.round(heading(sub(q,p))*8/Math.PI)+16)%16]
const runout=escapeRadius+8
const epsilon=1e-6
const inBounds=p=>Math.abs(p[0])<=2**39&&Math.abs(p[1])<=2**39
export const escapeSplit=seconds=>(Math.round((seconds+epsilon)*10)/10).toFixed(1)+' s'

// Find an opening before the offer and recheck it before spending a clear.
// The player can leave in any direction. Survey the ground conservatively
// and ignore only the player's own chassis.
export function breakoutLane(g){
  const {space,p,driving}=g
  if(g.mode!=='horde'||!g.ready||!g.round.cleared||g.dead||g.benchmark||g.coopWorld||g.serverReplica||
    !ground(g)||g.board||g.air||g.swimming||g.seat||g.support||g.vault||g.descent||g.evading||
    !inBounds(p)||!space.get(p)||space.water(p,g.y)||space.metro(p,g.y)||space.room(p,g.y))return
  const v=driving&&g.vehicles[driving],deck=driving&&space.decks.get(driving)
  if(driving&&(!v||v.tumble||v.airborne||v.hp<=0||!isPedal(v)&&v.fuel<=0))return
  const r=Math.max(.38,(deck?.d||0)/2+Math.abs(deck?.offset||0)+.05)
  const start=space.ground(p,g.y)
  if(!Number.isFinite(start)||Math.abs(start-g.y)>.45||space.solid(p,start,r,1.74,driving))return
  // Leave room for a full second of sprinting beyond the ring.
  const steps=Math.ceil(runout/.4)
  for(const offset of v?turns:offsets){
    // A foot runner can pivot. A bike or truck needs room to steer into
    // even a shallow opening. Never offer a U-turn through the crowd.
    const angle=offset*Math.PI/8,turnLength=v?Math.max(8,(deck?.w||4)*2.5):0
    const axis=facing((v?v.yaw:g.camYaw)+angle)
    let y=start,q=p
    for(let i=1;i<=steps;i++){
      const along=runout*i/steps
      const aim=along<turnLength&&angle?facing(v.yaw+angle*along/turnLength):axis
      const next=add(p,aim,along)
      if(!inBounds(next))break
      y=walkStep(space,q,next,y,r,.31,driving)
      if(y===undefined||space.room(next,y)||space.metro(next,y)||
        deck?.h>1.74&&space.solid(next,y,r,deck.h,driving))break
      if(i===steps)return next
      q=next
    }
  }
}

export function escapeOrder(number){
  const n=escapeTarget(number)
  return 'Signal within '+signalRadius+' m of an infected. Get '+escapeRadius+' m away and keep a '+
    clearRadius+' m gap for 1 s. '+escapeSeconds+' s per escape · '+n+' needed before the last kill.'
}

export function signalReady(g){
  const h=g.horde
  return !outOfReach(g)&&h.nearest<=signalRadius&&h.closest?.hp>0&&dist2(h.closest.p,g.p)<=signalRadius**2
}

export function signalBreakout(g){
  const b=g.round.series?.breakout
  if(!b||b.attempt||g.round.cleared||escaped(b,g.round.number)||!g.ready||g.dead||g.health<=0||
    g.serverReplica||g.coopWorld||!g.horde.count||!ground(g)||g.board||g.swimming||g.seat)return
  if(!signalReady(g)){
    g.message('Let one get within '+signalRadius+' m, then signal again',3,'horde')
    return
  }
  b.attempt={p:g.p.slice(),at:elapsed(g),from:counters.map(k=>g.stats[k]||0),
    signal:signalType(g)}
  g.message('Break away · Get '+escapeRadius+' m from here in '+escapeSeconds+' s',3,'horde')
}

export function interruptEscape(g){
  const b=g.round.series?.breakout
  if(b?.lane)delete b.lane
  if(!b?.attempt)return
  delete b.attempt
  g.message('Escape interrupted · Signal again on land',4,'horde')
}

// Only a completed, authoritative lift claims the saddle. A partial lift
// restores a parked bike on reload. Dismounting also releases this mark.
export function breakoutRide(g,v,recovered){
  const a=g.round.series?.breakout?.attempt
  if(!a||g.serverReplica||g.coopWorld)return
  if(recovered&&g.driving===v.id)a.lift={id:v.id,from:v.metres||0}
  else delete a.lift
}

// Require displacement AND actual travel. Boarding, a stuck recovery or
// moving back and forth in place cannot substitute for the escape. Count
// every leg when someone signals on foot and rushes to a parked bike.
const travel=(g,a,i)=>(g.stats[counters[i]]||0)-a.from[i]
export function escapeDistance(g,a){
  return Math.min(dist(g.p,a.p),travel(g,a,0)+travel(g,a,1)+travel(g,a,2)+travel(g,a,3))
}
function getaway(g,a){
  let most=0
  for(let i=1;i<counters.length;i++)if(travel(g,a,i)>travel(g,a,most))most=i
  return methods[most]
}

export function advanceBreakout(g){
  const r=g.round,b=r.series.breakout,a=b.attempt
  if(g.dead||g.health<=0||!g.horde.count||g.serverReplica||g.coopWorld)return
  if(!ground(g)||outOfReach(g))return interruptEscape(g)
  // The guide belongs to the surveyed launch point. Never steer someone
  // back onto that line if they picked another way out or moved to retry.
  if(b.lane&&dist2(b.lane.start,g.p)>3**2)delete b.lane
  if(!a)return
  if(a.lift&&a.lift.id!==g.driving)delete a.lift
  const age=elapsed(g)-a.at
  if(!g.swimming&&!g.board&&!(g.driving&&g.vehicles[g.driving].tumble)&&Number.isFinite(g.horde.nearest)&&
    g.horde.nearest>=clearRadius&&escapeDistance(g,a)>=escapeRadius){
    a.clear??=age
    if(a.clear+1<=Math.min(age,escapeSeconds)+epsilon){
      const seconds=Math.min(escapeSeconds,a.clear+1)
      const lifted=a.lift&&g.driving===a.lift.id&&g.vehicles[g.driving].metres-a.lift.from>=escapeRadius
      const by=lifted?(isPedal(g.vehicles[g.driving])?'bicycle':'motorbike'):getaway(g,a)
      b.runs.push({by,seconds,signal:a.signal,...(lifted&&{lifted:true})})
      delete b.attempt
      const count=b.runs.length+'/'+escapeTarget(r.number)
      g.message('Escaped '+count+' · '+(lifted?'Lifted bike · ':'')+escapeMethods[by]+' in '+escapeSplit(seconds)+' · '+
        (escaped(b,r.number)?'Clear for double points':'Ease off and signal when they close in'),4,'horde')
      return
    }
  }else delete a.clear
  if(age+epsilon>=escapeSeconds){
    delete b.attempt
    delete b.lane
    b.timeouts++
    const hint=!g.driving&&g.bag?.lure?' · Throw a lure behind you with '+keyName('lure'):''
    g.message('Out of time · Signal again to retry'+hint,5,'horde')
  }
}

export function escapeProgress(g){
  const {number,series}=g.round,b=series.breakout,a=b.attempt
  if(escaped(b,number))return 'Escaped · Clear the wave'
  if(g.horde.underground)return 'Return to the surface to signal'
  if(outOfReach(g))return 'Move inland to an open street'
  if(!ground(g)||!a&&g.swimming)return 'Return to land to signal'
  const step=(b.runs.length+1)+'/'+escapeTarget(number)+' · '
  const exit=b.lane?' · Gap '+openingDirection(b.lane.start,b.lane.exit):''
  if(!a){
    if(g.board||g.seat)return step+'Finish moving to signal'
    const action=signalNames[signalType(g)]
    const key=keyName(g.driving?'horn':'call')
    if(signalReady(g))return step+key+' · '+action+' now'+exit
    const d=g.horde.nearest
    const live=b.lane&&Number.isFinite(d)?' · '+Math.ceil(d)+' m away':''
    return step+key+' '+action+' at '+signalRadius+' m'+live+exit
  }
  const age=elapsed(g)-a.at,remaining=Math.max(0,Math.ceil(escapeSeconds-age-epsilon))
  const gap=Math.ceil(escapeRadius-escapeDistance(g,a)-epsilon)
  let goal
  if(g.swimming)goal='Reach land'
  else if(g.board?.hand&&g.board.rise===1)goal=keyName('use')+' Park bike, then ride'
  else if(g.board?.pickup)goal='Lifting bike'
  else if(g.driving&&g.vehicles[g.driving].tumble)goal='Right the vehicle or get out'
  else if(gap>0)goal=gap+' m to go'
  else if(a.clear===undefined)goal='Leave a '+clearRadius+' m gap'
  else goal='Stay clear · '+(Math.max(1,Math.ceil((1+a.clear-age-epsilon)*10))/10).toFixed(1)+' s'
  return step+goal+' · '+remaining+' s left'+exit
}

const only=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k))
const knownSignal=id=>typeof id==='string'&&Object.hasOwn(signalNames,id)
// Confirm that separate successes could each have covered a full radius.
// An unfinished attempt cannot lend its distance to earlier results.
export function enoughTravel(checkpoint,series,runs){
  const from=series.breakout?.attempt?.from
  const metres=counters.reduce((sum,k,i)=>sum+(from?from[i]:checkpoint?.stats?.[k]||0),0)
  return metres+epsilon>=escapeRadius*runs
}

// History stores only completed escapes and full timeouts. These consume
// disjoint game time, even if the player moved to a different street.
export function validBreakout(b,number,duration,point,checkpoint){
  if(number<2||!only(b,['runs','timeouts','attempt','lane'])||!Array.isArray(b.runs)||b.runs.length>escapeTarget(number)||
    !Number.isSafeInteger(b.timeouts)||b.timeouts<0)return false
  const stats=checkpoint?.stats
  let spent=b.timeouts*escapeSeconds
  for(const run of b.runs){
    if(!only(run,['by','seconds','signal','lifted'])||!methods.includes(run.by)||!knownSignal(run.signal)||
      !Number.isFinite(run.seconds)||run.seconds<=1||run.seconds>escapeSeconds)return false
    if(run.lifted!==undefined&&(run.lifted!==true||run.by!=='motorbike'&&run.by!=='bicycle'))return false
    // A winning mode covered at least a quarter of the route, even
    // with all four counters contributing. Recovery requires all 30 m.
    const mode=counters[methods.indexOf(run.by)]
    if(!(stats?.[mode]+epsilon>=escapeRadius/(run.lifted?1:methods.length)))return false
    spent+=run.seconds
  }
  if(spent>duration+epsilon)return false
  const lane=b.lane
  if(lane!==undefined&&(!point||spent||!only(lane,['start','exit'])||!point(lane.start)||!point(lane.exit)||
    Math.abs(dist(lane.start,lane.exit)-runout)>.01))return false
  if(b.attempt===undefined)return true
  const a=b.attempt
  if(!point||!stats||escaped(b,number)||!only(a,['p','at','from','clear','signal','lift'])||
    !point(a.p)||!Number.isFinite(a.at)||a.at<spent-epsilon||a.at<0||a.at>duration||
    !knownSignal(a.signal)||!Array.isArray(a.from)||a.from.length!==counters.length)return false
  if(a.lift!==undefined){
    const l=a.lift
    if(!only(l,['id','from'])||typeof l.id!=='string'||!checkpoint.flight&&checkpoint.driving!==l.id)return false
    const v=checkpoint.vehicles?.[l.id]
    if(!v||v.id!==l.id||!isBike(v)||!Number.isFinite(l.from)||l.from<0||
      !Number.isFinite(v.metres??0)||l.from>(v.metres||0))return false
  }
  let moved=0
  for(let i=0;i<counters.length;i++){
    const reading=stats[counters[i]]||0
    if(!Number.isFinite(a.from[i])||a.from[i]<0||a.from[i]>reading)return false
    moved+=reading-a.from[i]
  }
  const age=duration-a.at
  return age<=escapeSeconds+epsilon&&(a.clear===undefined||Number.isFinite(a.clear)&&
    !lane&&moved>=escapeRadius&&a.clear>0&&a.clear<=age&&age-a.clear<1)
}

export function sameBreakout(a,b){
  return !!a===!!b&&(!a||a.timeouts===b.timeouts&&a.runs.length===b.runs.length&&
    a.runs.every((r,i)=>r.by===b.runs[i].by&&r.signal===b.runs[i].signal&&r.seconds===b.runs[i].seconds&&
      r.lifted===b.runs[i].lifted))
}
