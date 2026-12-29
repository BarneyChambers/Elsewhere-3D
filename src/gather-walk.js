import {clamp,dist,dist2,HALF,SIZE,tile,tileAt} from './geo.js'
import {fieldStep,fieldWalk} from './ground-walk.js'
import {walkingRoute} from './walking-route.js'
import {MINUTES_PER_SECOND,hasCalendar} from './climate.js'
import {items} from './items.js'
import {packingAfter} from './packing.js'
import {spoil} from './food/freshness.js'
import {deposits} from './trade-goods.js'
import {neededItems} from './transfer-plan.js'
import {minutesToFlood,pickedToday,pickMinutes} from './wild-signs.js'
import {phrase} from './message-format.js'

// The four material yields share one daily choice with the wild patches.
// Use the same ground test at the desk, at a proposed stop and on arrival.
export const occupied=g=>g.driving||g.flight||g.pilot||g.helm||g.swimming||g.air||g.board||g.trainTrip||g.vault||g.evading||g.descent
const dailyCount=g=>g.tradeskills?.day===g.day?g.tradeskills.squares.length:0
export function gatherGround(g,p=g.p,y=g.y){
  const data=g.space.get(p)?.fieldwork?.materials,square=tileAt(p)
  const reason=!data||g.space.room(p,y)||occupied(g)||g.space.water(p,y)||g.seat||
    Math.abs(g.space.height(p)-y)>1.5?'Stand on open, dry ground':
    dailyCount(g)>=144?'Daily limit reached · Try again tomorrow':
    pickedToday(g,square)?'Gathered today · try the next square':''
  return {data,reason,square}
}

export function fieldNeeds(g,target='list'){
  if(deposits.includes(target))return {[target]:1}
  if(target!=='list'||!g.shopping?.length)return {}
  const need=neededItems(g)
  return Object.fromEntries(deposits.filter(id=>need.has(id)).map(id=>[id,need.get(id)]))
}
const sameNeeds=(a,b)=>deposits.every(id=>a[id]===b[id])

function unavailable(g){
  if(g.mode==='horde'||g.dead||g.health<=0||g.benchmark)return 'Gathering unavailable'
  if(dailyCount(g)>=144)return 'Daily limit reached · Try again tomorrow'
  if(occupied(g)||g.passenger||g.support||g.seat||g.interaction||g.placement||
    !g.space.get(g.p)||g.space.room(g.p,g.y)||g.space.water(g.p,g.y)||
    Math.abs(g.space.height(g.p)-g.y)>1.5)return 'Stand on open, dry ground'
  if(g.enemies.some(z=>z.hp>0&&dist2(z.p,g.p)<12**2))return 'Stop somewhere safe first'
  return ''
}

// An admitted exploration second is 60 ticks of 100 game milliseconds.
// Retained worlds keep the legacy pace. Only unbound weather controls
// can bring a walk forward or push it into tomorrow.
const walkMinutes=(g,path)=>g.calendar?.policy==='exploration'?path.seconds/10:
  path.seconds*MINUTES_PER_SECOND*(!hasCalendar(g)&&g.mode==='explore'?g.climateControl?.rate??1:1)
// A dry bank can go under during the approach. Include earlier stops
// and walks, and check for the crest even if the tide is out at arrival.
// Cache one forecast per landing for this search only.
function windowProblem(g,p,arrival,forecasts){
  const left=1440-g.clock%1440
  if(arrival>=left)return 'Tomorrow starts before you reach this square. Check again after midnight.'
  const finish=Math.ceil(arrival+pickMinutes)
  let wet=forecasts?.get(p)
  if(wet===undefined){
    wet=minutesToFlood(g,p,forecasts?Math.ceil(left)+pickMinutes:finish)
    forecasts?.set(p,wet)
  }
  return wet<=finish?'Water rising · try a higher bank':''
}

// One old apple in a fresh stack can turn into a separate stack of
// spoiled food during work. Price both sides of that transition on
// copies. Many possible walks share the same goods and expiry window.
function walkPrices(g){
  const times=Object.values(g.perishable||{}).flatMap(v=>Array.isArray(v)?v.map(row=>row[0]):[v]).sort((a,b)=>a-b)
  const prices=new Map()
  return (goods,minutes)=>{
    const end=g.clock+minutes
    let due=0
    while(due<times.length&&times[due]<=end)due++
    const key=deposits.map(k=>goods[k]||0).join('/')+'/'+due
    if(prices.has(key))return prices.get(key)
    let pack=packingAfter(g,goods),loss
    if(due&&!pack.reason){
      const bag={...g.bag},dates={...g.perishable}
      for(const id of Object.keys(dates)){
        const n=spoil(bag,dates,id,end)
        if(n){loss??={};loss[id]=n}
      }
      pack=packingAfter(Object.assign(Object.create(g),{bag}),goods)
      if(pack.reason)pack.reason='Food may spoil during the walk. '+pack.reason
    }
    const {reason,slots,limit,load,capacity}=pack
    const result={reason,slots,limit,load,capacity,loss}
    prices.set(key,result)
    return result
  }
}

function packWalk(g,legs){
  const price=walkPrices(g),goods={}
  let minutes=0,pack
  for(const {id,amount,path} of legs){
    goods[id]=(goods[id]||0)+amount
    minutes+=walkMinutes(g,path)+pickMinutes
    pack=price(goods,minutes)
    if(pack.reason)return pack
  }
  return {...pack,goods}
}

// Stay far enough inside the new square that the ordinary 80 cm trail
// arrival cannot stop on the wrong side. Test several strips of the edge
// when the closest point lands in water, a building or a crowded yard.
function* landings(g,origin,dx,dz){
  const s=g.space,seen=new Set()
  for(const [along,depth] of [[0,2.4],[6,2.4],[-6,2.4],[0,8],[15,3],[-15,3],[0,16],[26,4],[-26,4]]){
    const inset=HALF-depth
    const p=origin.map((n,i)=>clamp(g.p[i]+along*(i?dx:-dz),n-inset,n+inset))
    const key=p.join()
    if(dist2(p,g.p)>96**2||seen.has(key))continue
    seen.add(key)
    const y=s.ground(p,g.y)
    if(!Number.isFinite(y)||gatherGround(g,p,y).reason||s.solid(p,y,.358,1.74)||
      minutesToFlood(g,p)<=pickMinutes)continue
    yield {p,y}
  }
}

function nearbySquares(g){
  const centre=g.p.map(x=>tile(x)*SIZE),sites=[]
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
    if(!dx&&!dz)continue
    const origin=[centre[0]+SIZE*dx,centre[1]+SIZE*dz]
    const data=g.space.get(origin)?.fieldwork?.materials,square=tileAt(origin)
    if(!data||pickedToday(g,square))continue
    const stops=[...landings(g,origin,dx,dz)]
    if(stops.length)sites.push({square,data,stops,distance:dist2(stops[0].p,g.p)})
  }
  return sites.sort((a,b)=>a.distance-b.distance)
}

function connection(g,site,budget,safe){
  // A straight line still checks every step, slope, wall and water edge.
  // Bound both these casts and the more expensive searches for a bend.
  for(const stop of site.stops.slice(0,3)){
    if(budget.lines<=0)break
    budget.lines--
    const path=fieldWalk(g,[g.p,stop.p],'gather')
    if(path&&safe(path))return {...path,y:stop.y}
  }
  if(budget.cells<=0)return
  const target=site.stops[0].p
  const valid=(p,y)=>dist2(p,target)<1.1**2&&!gatherGround(g,p,y).reason&&minutesToFlood(g,p)>pickMinutes
  const route=walkingRoute(g.space,g.p,g.y,target,valid,Math.min(480,budget.cells),fieldStep)
  budget.cells-=route.visits
  if(!route.points)return
  const path=fieldWalk(g,route.points,'gather')
  if(path&&safe(path))return {...path,y:route.y}
}

function better(a,b){
  if(!b)return true
  if(a.complete!==b.complete)return a.complete>b.complete
  if(a.units!==b.units)return a.units>b.units
  if(a.legs.length!==b.legs.length)return a.legs.length<b.legs.length
  return a.metres<b.metres||a.metres===b.metres&&a.load<b.load
}

// Honour the numbered stops the player chose. Starting a fresh search
// from each new square can otherwise turn a three-stop walk into four.
// Rewalk the unspent legs from the survivor's actual feet. If anything
// has changed, discard this suggestion and price a fresh one below.
function continueWalk(g,quote,previous,first){
  if(!previous||previous.day!==g.day||previous.target!==quote.target)return
  const steps=previous.legs.slice(first?0:1)
  if(!steps.length||steps.length+dailyCount(g)>144)return
  const expected={...previous.need}
  if(!first){
    const {id,amount}=previous.legs[0]
    expected[id]-=amount
    if(expected[id]<=0)delete expected[id]
  }
  if(!sameNeeds(expected,quote.need))return
  const legs=[]
  let p=quote.origin,y=g.y,metres=0,elapsed=0
  for(const step of steps){
    const {square,id,amount}=step,here=!legs.length&&!!first
    const points=step.path.p
    if(here&&id!==first||dist2(p,here?points.at(-1):points[0])>4**2)return
    let path={p:[p],y,metres:0,seconds:0}
    if(!here){
      const actor=Object.assign(Object.create(g),{p,y})
      const trail=fieldWalk(actor,dist2(p,points[0])?[p,...points]:points,'gather')
      if(!trail)return
      p=trail.p.at(-1)
      y=g.space.ground(p,step.path.y)
      if(!Number.isFinite(y))return
      path={...trail,y}
    }
    const site=gatherGround(g,p,y)
    if(site.reason||site.square!==square||site.data[id]!==amount)return
    elapsed+=walkMinutes(g,path)
    metres+=path.metres
    if(metres>180||windowProblem(g,p,elapsed))return
    elapsed+=pickMinutes
    legs.push({...step,path})
  }
  const pack=packWalk(g,legs)
  if(pack.reason)return
  const {goods}=pack
  const ids=Object.keys(quote.need)
  const complete=ids.filter(k=>goods[k]>=quote.need[k]).length
  const units=ids.reduce((n,k)=>n+Math.min(quote.need[k],goods[k]||0),0)
  return {...quote,...pack,legs,metres,complete,units}
}

// Price all assignments of these small, reachable sets of squares. For
// example, leave clay for the next square if only this one has enough
// gravel. No collection occurs here, including when the first stop is here.
export function gatherWalk(g,target='list',first,previous){
  const need=fieldNeeds(g,target),ids=Object.keys(need)
  const quote={target,need,day:g.day,origin:g.p.slice(),legs:[],reason:ids.length?unavailable(g):''}
  if(quote.reason||!ids.length)return quote
  if(first&&!need[first])return {...quote,reason:'That material is covered. Recheck the walk for what is left.'}
  const kept=continueWalk(g,quote,previous,first)
  if(kept)return kept
  const budget={cells:960,lines:24},sites=[],here=gatherGround(g)
  const start={p:[quote.origin],y:g.y,metres:0,seconds:0}
  const picks=Math.min(3,144-dailyCount(g))
  const price=walkPrices(g),edges=new Map(),forecasts=new Map()
  let best,blocked
  const safe=(path,arrival=walkMinutes(g,path))=>{
    const reason=windowProblem(g,path.p.at(-1),arrival,forecasts)
    if(reason)blocked??=reason
    return !reason
  }
  function tryPick(leg,legs,goods,metres,elapsed=0){
    const {square,data,path}=leg
    const total=metres+path.metres,arrival=elapsed+walkMinutes(g,path)
    if(total>180||!safe(path,arrival))return
    for(const id of ids){
      if(!legs.length&&first&&first!==id)continue
      const amount=data[id],held=goods[id]||0
      if(!Number.isSafeInteger(amount)||amount<=0||held>=need[id])continue
      const delta={...goods,[id]:held+amount}
      const pack=price(delta,arrival+pickMinutes)
      if(pack.reason){blocked??=pack.reason;continue}
      const route=[...legs,{square,path,id,amount}]
      const complete=ids.filter(k=>delta[k]>=need[k]).length
      const units=ids.reduce((n,k)=>n+Math.min(need[k],delta[k]||0),0)
      const result={legs:route,metres:total,complete,units,...pack,goods:delta}
      if(better(result,best))best=result
      if(route.length>=picks||complete===ids.length)continue
      for(const next of sites){
        if(route.some(r=>r.square===next.square))continue
        const onward=link(leg,next)
        if(onward)tryPick({...next,path:onward},route,delta,total,arrival+pickMinutes)
      }
    }
  }
  function link(from,to){
    const key=from.square+'/'+to.square
    if(edges.has(key))return edges.get(key)
    const back=sites.find(s=>s.square===from.square).path
    if(!back.metres)return to.path
    const a=back.p.at(-1),b=to.path.p.at(-1)
    let path
    if(dist(a,b)<=96&&budget.lines>0){
      budget.lines--
      const actor=Object.assign(Object.create(g),{p:a,y:back.y})
      let trail=fieldWalk(actor,[a,b],'gather')
      // A hedge can divide two good approaches. Try the way back to
      // the common junction before giving up on a second stop. Test the
      // reverse walk as well, even where the outward leg was safe.
      if(!trail&&budget.lines>0&&back.metres+to.path.metres<=96){
        budget.lines--
        trail=fieldWalk(actor,back.p.slice().reverse().concat(to.path.p.slice(1)),'gather')
      }
      if(trail)path={...trail,y:to.path.y}
    }
    edges.set(key,path)
    return path
  }
  if(!here.reason&&safe(start)){
    sites.push({...here,path:start})
    tryPick(sites[0],[],{},0)
    if(best?.complete===ids.length||picks===1&&best&&first)return {...quote,...best}
  }
  for(const site of nearbySquares(g)){
    const path=connection(g,site,budget,safe)
    if(path)sites.push({...site,path})
  }
  for(const site of sites){
    if(first&&site.path.metres)continue
    tryPick(site,[],{},0)
  }
  if(!best)quote.reason=blocked||phrase('gather.noWalk','No short dry walk found. Try nearer open ground or check again tomorrow.')
  return {...quote,...best}
}

// Facts checked again before either moving the pin or taking the pick.
// A changed list, another square, a rising bank or a full bag requires a
// new decision. A suggestion can never select a different material.
export function currentPick(g,quote){
  const first=quote?.legs[0]
  if(!first||quote.day!==g.day||dist2(quote.origin,g.p)>.01**2||tileAt(quote.origin)!==tileAt(g.p)||unavailable(g))return
  const {id,amount,path,square}=first
  const p=path.metres?path.p.at(-1):g.p
  const now=gatherGround(g,p,path.metres?path.y:g.y)
  if(now.reason||now.square!==square||now.data[id]!==amount||windowProblem(g,p,walkMinutes(g,path))||
    !sameNeeds(fieldNeeds(g,quote.target),quote.need))return
  const pack=packWalk(g,quote.legs)
  if(pack.reason||pack.load!==quote.load||pack.slots!==quote.slots||pack.capacity!==quote.capacity||
    pack.limit!==quote.limit||JSON.stringify(pack.loss)!==JSON.stringify(quote.loss))return
  return first
}

export const pickName=step=>items[step.id].name+' × '+step.amount

// The sketch belongs to the active route and is never a saved promise.
// Only a traveller who deliberately marked this stop gets a field shortcut.
function ownsWalk(g){
  const plan=g.routePlan
  if(plan?.ground!=='gather'||!plan.pick)return false
  return plan.arrived?!g.marker&&!g.route:plan.p===g.route&&g.marker&&dist2(g.marker,plan.p.at(-1))<.01**2
}

export function activePick(g){
  if(!ownsWalk(g))return
  const {pick,arrived,p}=g.routePlan
  if(pick.day!==g.day||pickedToday(g,pick.square)||arrived&&dist2(g.p,p.at(-1))>6**2)return
  return pick
}

export function endGatherWalk(g){
  if(g.routePlan?.ground!=='gather')return
  if(!ownsWalk(g)){g.routePlan=null;return}
  g.marker=g.routePlan=g.route=g.directions=g.navigator=null
}

export function gatheringHere(g){
  const pick=activePick(g)
  if(!pick||tileAt(g.p)!==pick.square||dist2(g.p,g.routePlan.p.at(-1))>4**2||
    g.room||g.support||g.dead||g.seat||occupied(g))return
  return pick
}

export function gatherArrival(g,key){
  const step=gatheringHere(g)
  g.routePlan.arrived=true
  return (step?pickName(step):'Check the square')+' · '+key+' → Trades'
}
