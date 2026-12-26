import {dist,dist2,heading,sub} from '../geo.js'
import {groundSearch,searchRadius} from '../ground-search.js'
import {campDistance} from '../camp-plan.js'
import {markGround} from '../map-return.js'
import {besidePost,outdoors,postSite} from './posts.js'
import {serial} from './book.js'
import {postDesk} from './work.js'

export function canSurvey(g,d){
  if(!d||g.serverReplica||d.danger||!outdoors(g)||d.near)return false
  if(d.origin&&dist(g.p,d.origin.p)+searchRadius+campDistance+1<d.job.metres)return false
  return ['start','deliver','move'].includes(d.offers[0]?.action)
}

// Suggestions are temporary. Nothing reserves land, changes a waypoint
// or spends game time until the player makes a separate choice.
export function surveyPost(g){
  const d=postDesk(g)
  if(!canSurvey(g,d))return
  const {origin,job}=d
  const bearing=origin?heading(sub(g.p,origin.p)):g.camYaw
  const stand=v=>!besidePost(v)&&(!origin||dist(v.p,origin.p)+campDistance>=job.metres)&&
    !g.enemies.some(z=>z.hp>0&&dist2(z.p,v.p)<12**2)
  const check=v=>{
    const {site}=postSite(v)
    if(!site||origin&&dist(site.p,origin.p)<job.metres)return
    return site
  }
  const plan=groundSearch(g,bearing,check,stand)
  if(!plan)return
  return {...plan,revision:serial(g),action:d.offers[0].action}
}

export function acceptSurvey(g,plan,action){
  if(!plan||plan.revision!==serial(g)||!canSurvey(g,postDesk(g))||
    dist2(g.p,plan.points[0])>.01**2||!Number.isFinite(plan.yaw))return false
  const view=Object.assign(Object.create(g),{p:plan.p,y:plan.y,camYaw:plan.yaw})
  const choice=postDesk(view)?.offers[0]
  if(!choice||choice.reason||choice.action!==plan.action||!choice.place||
    dist2(choice.place.p,plan.site.p)>.01**2||Math.abs(choice.place.y-plan.site.y)>.02)return false
  if(action==='mark'&&plan.metres>0){
    if(g.space.solid(plan.p,plan.y,.34,1.74)||g.space.water(plan.p,plan.y)||g.space.room(plan.p,plan.y)||
      !g.space.get(plan.p)||Math.abs(g.space.ground(plan.p,plan.y)-plan.y)>.02)return false
    return markGround(g,plan,'post')
  }
  if(action!=='face'||plan.metres||Math.abs(g.y-plan.y)>.02)return false
  g.camYaw=plan.yaw
  return true
}
