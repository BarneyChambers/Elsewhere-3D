import {add,clamp,dist2,dot,facing,heading,mix,roll,sub} from './geo.js'
import {ordnance} from './ordnance.js'
import {crawling} from './injury.js'
import {raiderHeight} from './raider-injury.js'
import {clearLeg,raiderFooting} from './raider-route-grid.js'

// Only the segment the shot actually crossed can force somebody down.
// Project in 3D so a shot along the roof or into a wall behind a guard
// cannot send the entire street diving. The miss never inflicts damage.
export function incoming(g,from,to){
  const raids=g.raids
  if(!raids?.actors.size||raids.remote||g.serverReplica)return
  const ray=sub(to.p,from.p),length=dot(ray,ray)
  if(length<.25)return
  for(const a of raids.actors.values()){
    if(a.hp<=0||a.role==='driver'||crawling(a)||a.hitAt===g.time||dist2(from.p,a.p)>56**2)continue
    const u=clamp(dot(sub(a.p,from.p),ray)/length)
    const y=mix(from.y,to.y,u)
    if(!u||y<a.y+.26||y>a.y+raiderHeight(a,g.time)+.46)continue
    const p=add(from.p,ray,u)
    if(dist2(p,a.p)>.84**2||g.space.cast(p,y,a.p,a.y+1.02,.035)<.997)continue
    a.pinnedUntil=g.time+.63+.3*roll(a.seed,47)
    const group=raids.groups.get(a.group)
    if(group)group.think=0
  }
}

// Look at live, visible threats only. An approaching guard has no
// knowledge of concealed mines or the future landing of a projectile.
function threat(g,a){
  let best,closest=Infinity
  const live=g.effects.flying,visiting=g.coopWorld?.throws
  for(let i=0;i<live.length+(visiting?.length||0);i++){
    const other=i>=live.length&&visiting[i-live.length]
    if(other?.done)continue
    const e=other?other.e:live[i]
    if(e.fast||Math.abs(e.y-a.y)>2.4)continue
    const spec=ordnance[e.source]
    if(spec?.kind==='smoke'||spec?.category==='Mine'||spec?.kind==='remote')continue
    const zone=e.stage==='zone'
    if(!zone&&!e.stage&&!e.bounced&&Math.hypot(...e.v)>7)continue
    const r=spec?.radius??(zone?1.51:5.09)
    const d=dist2(a.p,e.p)
    if(d>(r+.6)**2||d>=closest)continue
    if(!zone&&!e.bounced&&d>4&&dot(sub(e.p,a.p),facing(a.yaw))<0)continue
    if(g.space.cast(a.p,a.y+raiderHeight(a,g.time),e.p,e.y+.07,.034)<.998)continue
    best={e,r}
    closest=d
  }
  return best
}

function escapePoint(g,group,a,{e,r}){
  const start=dist2(a.p,e.p),direction=heading(sub(a.p,e.p))
  let best,score=start
  for(const span of [3.8,2.26,1.15])for(const offset of [0,1,-1,1.54,-1.54]){
    const p=add(a.p,facing(direction+offset),span)
    const separation=dist2(p,e.p)
    if(separation<start+.38||group.members.some(b=>b!==a&&b.hp>0&&
      (dist2(b.p,p)<.93**2||b.goal&&dist2(b.goal.p,p)<.79**2)))continue
    const y=raiderFooting(g,p,a.y)
    if(y==null||!clearLeg(g.space,a,{p,y}))continue
    const blocked=g.space.cast(e.p,e.y+.05,p,y+.76,.04)<.99
    const rating=separation+(blocked?r*r:0)
    if(rating>score){
      score=rating
      best={p,y,open:false}
      if(blocked||separation>(r+.7)**2)return best
    }
  }
  return best
}

export function evade(g,group,a){
  const risk=threat(g,a)
  let run=a.escape
  if(!risk){
    // Stay put just beyond a burning patch instead of walking back into it.
    if(run&&run.e.stage==='zone'&&g.effects.flying.includes(run.e)&&dist2(a.p,run.e.p)<(run.r+2)**2){
      return {sheltered:true,goal:null}
    }
    a.escape=null
    return
  }
  if(risk.e!==run?.e){
    a.escape=run={...risk,react:g.time+(risk.e.stage==='zone'?0:.16+.17*roll(a.seed,91))}
  }
  if(g.time<run.react)return
  if(!run.next||g.time>=run.next||a.blocked&&g.time>=run.next-.5){
    run.goal=escapePoint(g,group,a,risk)
    run.next=g.time+.92
  }
  return run
}
