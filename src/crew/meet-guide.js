import {dist,dist2,readableDistance} from '../geo.js'
import {phrase} from '../message-format.js'
import {callIndex,meeting} from './meet-record.js'
import {meetingWalk} from './meet-walk.js'

function target(g,sequence,p){
  const a=g.partner,t=a&&meeting(a)
  if(t&&a.joined&&a.health&&callIndex(a)===sequence&&p&&dist2(t.site.p,p)<.01**2)return t.site
}

// Trace the surviving side of an agreement again on load. Neither the
// flight nor the Y value of a walk sample comes from the save.
export function stairTrace(g,sequence,p,path){
  const site=target(g,sequence,p)
  if(!site)return
  const room=g.space.room(p,site.y)
  if(!room?.stairs?.p)return
  path??=meetingWalk(g,g,site)
  if(!(path?.length>1))return
  const metres=path.at(-1).d
  return {p:path.map(q=>q.p.slice()),mode:'walk',metres,seconds:metres/1.4,meeting:sequence,
    trace:path,floor:(room.level||0)+1}
}

function levelText(g,site,floor){
  if(Math.abs(site.y-g.y)<.87)return phrase('crew.meet.level','Floor {floor}',{floor})
  return site.y>g.y?phrase('crew.meet.up','Up to floor {floor}',{floor}):
    phrase('crew.meet.down','Down to floor {floor}',{floor})
}

// Successive flights in a return staircase occupy the same map pixels.
// Project onto short, capsule-checked samples in three dimensions. Limit
// the look-ahead at a corner so the guide does not cut through a railing.
export function stairCue(g){
  const plan=g.routePlan
  if(!plan?.meeting||plan.p!==g.route)return
  const site=target(g,plan.meeting,g.marker)
  if(!site)return
  const {trace,floor}=plan
  let i=0,nearest=Infinity
  for(let j=0;j<trace.length;j++){
    const q=trace[j],score=dist2(g.p,q.p)+1.7*(g.y-q.y)**2
    if(score<nearest){i=j;nearest=score}
  }
  const q=trace[i],gap=dist(g.p,q.p),lost=nearest>2.2**2
  let next=q
  if(!lost&&gap<.94)for(let j=i+1;j<trace.length;j++){
    const ahead=trace[j],length=ahead.d-q.d
    if(length>1.5||length>.46&&dist2(ahead.p,q.p)<(length*.94)**2)break
    next=ahead
  }
  const title=lost?phrase('crew.meet.rejoin','Rejoin the stairs'):levelText(g,site,floor)
  const arrow=lost?'↥':Math.abs(site.y-g.y)<.87?'◆':site.y>g.y?'↗':'↘'
  const remaining=Math.max(dist(g.p,site.p),plan.metres-q.d+gap)
  return {title,text:title,arrow,next:next.p,nextY:next.y,preview:true,metres:dist(g.p,next.p),
    remaining,meeting:plan.meeting}
}

export function stairLabel(g,p){
  const plan=g.routePlan
  if(!plan?.meeting||plan.p!==g.route||!p||dist2(p,g.marker||plan.p.at(-1))>=.01**2)return
  const site=target(g,plan.meeting,g.marker)
  if(site)return levelText(g,site,plan.floor)+' · '+
    readableDistance(g.directions?.meeting===plan.meeting?g.directions.remaining:plan.metres)
}
