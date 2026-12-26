import {add,dist2,facing,heading,sub,unit} from '../geo.js'
import {depthAt} from '../swim.js'
import {currentAt} from '../water-current.js'
import {boatWater} from '../boat-water.js'
import {exposureRates,MINUTES_PER_SECOND} from '../climate.js'
import {mobility,swimSpeed,WALK_SPEED} from '../pace.js'
import {clearBody} from './routes.js'

export function onFoot(g){
  return !!(g&&!g.benchmark&&!g.dead&&!g.driving&&!g.passenger&&!g.helm&&!g.flight&&!g.pilot&&
    !g.support&&!g.seat&&!g.board&&!g.trainTrip&&!g.placement&&!g.vault&&!g.descent&&!g.evading&&
    g.space?.get?.(g.p)&&Number.isFinite(g.y))
}

function water(s,p,y){
  if(!s.water(p,y))return
  const column=boatWater(s,p)
  const flow=currentAt(s,p)
  return {immersion:depthAt(s,p,y),depth:column?.depth,estimated:!!column?.estimated,
    rate:flow?Math.hypot(...flow):0,bearing:flow?heading(flow):0}
}

export const waterReading=g=>water(g.space,g.p,g.y)

// The first shallow patch says little about the next few metres. Only
// describe a ford after checking a dry stride beyond the opposite lip.
// This preview ends at the first unknown or blocked sample.
function waterAhead(g,u,metres,wet,y,detail){
  const s=g.space,p=g.p
  let left=metres-.45,right=metres
  for(let i=0;i<4;i++){
    const middle=(left+right)/2
    if(s.water(add(p,u,middle),y))right=middle
    else left=middle
  }
  const view={kind:'water',metres:right,wet,peak:wet,flow:wet,bearing:heading(u),extent:metres,
    swimAt:wet.immersion>=.73?metres:undefined}
  let from=add(p,u,metres),level=s.ground(from,y),far
  y=level-wet.immersion*.89
  if(!clearBody(s,from,y,true,.36))return view
  const step=.36
  for(let i=1;i<=(detail?36:11);i++){
    const m=metres+i*step,q=add(p,u,m)
    if(!s.get(q))break
    const next=s.ground(q,y),reading=water(s,q,y),foot=next-(reading?.immersion||0)*.89
    if(!Number.isFinite(foot)||Math.abs(level-next)>step*1.6||s.room(q,foot)||
      !clearBody(s,q,foot,reading,.36)||
      dist2(s.move(from,sub(q,from),y,.36,1.74),q)>1e-6)break
    view.extent=m
    if(reading){
      if(far)break
      if(reading.rate>view.flow.rate)view.flow=reading
      if((reading.depth??reading.immersion*.89)>(view.peak.depth??view.peak.immersion*.89))view.peak=reading
      if(reading.immersion>=.73)view.swimAt??=m
    }else{
      far??=m-step*.5
      if(m-far>=.9){view.exit=far;break}
    }
    from=q;y=foot;level=next
  }
  return view
}

// Ordinary terrain eases up or down. A real airborne drop needs a roof
// or a raised solid under the old foot, exactly as it does in Game.walk.
// Look along actual travel, including strafing. At rest look straight ahead.
export function approach(g,detail=false){
  if(!onFoot(g)||g.swimming||g.room||g.focus||g.attack)return
  const s=g.space
  if(g.air){
    const floor=Math.max(s.ground(g.p,g.y),s.topAt(g.p,g.y+.024))
    if(g.vertical<=0&&g.y>floor+.93)return {kind:'fall',drop:g.y-floor}
    return
  }
  const moving=g.speed>.25&&g.velocity&&Math.hypot(...g.velocity)>.16
  const u=moving?unit(g.velocity):facing(g.camYaw)
  const n=Math.min(14,Math.max(7,Math.ceil(g.speed*2.4)))
  let from=g.p,y=Math.max(s.ground(g.p,g.y),s.topAt(g.p,g.y+.024)),steep,grade=0
  for(let i=1;i<=n;i++){
    const metres=i*.45,p=add(g.p,u,metres)
    if(!s.get(p))break
    const floor=s.ground(p,y)
    const next=Math.max(floor,s.topAt(p,y+.024))
    if(!Number.isFinite(next)||s.room(p,y))break
    const angle=Math.atan((next-y)/.45)*180/Math.PI
    if(dist2(s.move(from,sub(p,from),y,.33,g.crouch?1.24:1.74,null,{}),p)>1e-6)break
    const wet=water(s,p,y)
    if(wet)return waterAhead(g,u,metres,wet,y,detail)
    if(y-next>.23&&(s.topAt(from,y+.024)>next+.2||s.rooftop(from,y)))return {kind:'drop',metres,drop:y-next}
    if(Math.abs(angle)>Math.abs(grade)){
      grade=angle
      if(Math.abs(grade)>=34)steep={kind:'slope',metres,grade}
    }
    from=p;y=next
  }
  return steep||{kind:'grade',grade}
}

export function footingReport(g){
  if(!onFoot(g))return
  const scale=mobility(g),walk=WALK_SPEED*scale,swim=swimSpeed(1)*scale
  const wet=g.swimming&&waterReading(g)
  const report={scale,walk,swim,load:g.load,capacity:g.capacity,danger:g.mode!=='explore',
    approach:wet?undefined:approach(g,true)}
  if(!wet)return report
  const loss=Math.max(0,-exposureRates(g,false).warmth)
  const limit=report.danger&&loss?g.warmth/loss/MINUTES_PER_SECOND:Infinity
  return {...report,wet,loss,limit,stroke:swimSpeed(g.immersion)*scale*(1-(g.horde?.tangle||0))}
}
