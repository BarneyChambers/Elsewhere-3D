import {add,facing,dist2,dist} from '../geo.js'
import {campDistance,pennantPlan} from '../camp-plan.js'
import {phrase} from '../message-format.js'
import {currentPost,serial} from './book.js'
import {dispatch} from './dispatches.js'

const reach=2.85
const side=.29
export const outdoors=g=>!g.seat&&!g.room&&!g.flight&&!g.driving&&!g.pilot&&!g.passenger&&!g.helm&&!g.board&&
  !g.air&&!g.trainTrip&&!g.swimming&&!g.vault&&!g.descent&&!g.interaction&&!g.support&&!g.placement
const canReach=(g,p,y)=>g.space.cast(g.p,g.y+(g.crouch?.9:1.26),p,y+.55,.04)>.99

// A route marker is personal, like a pin. Cloth, folded mail pouch and
// flexible stake only. It never adds a collider to another player's map.
export function postSite(g){
  if(!outdoors(g))return {reason:phrase('post.outside','Stand on dry ground outside.')}
  // Leave the path straight ahead free and put the fold just to the
  // right of the survivor's silhouette. Probe that same spot for safety.
  const stance=Object.assign(Object.create(g),{camYaw:g.camYaw+side})
  const plan=pennantPlan(stance)
  if(plan.reason)return {reason:plan.reason}
  const {p,y,u}=plan
  if(g.space.room(p,y)||Math.abs(g.y-y)>.48||g.space.water(p,y)||g.space.solid(p,y,.24,1.54)||!canReach(g,p,y))
    return {reason:phrase('post.level','Face a clear, level spot outside.')}
  if(g.postRun?.posts.some(s=>dist2(p,s.p)<8**2))
    return {reason:phrase('post.spacing','Leave eight metres between posts.')}
  const place=(g.street||g.town||g.seed).replace(/[\s\p{Cc}]+/gu,' ').trim()||g.seed
  const site={name:Array.from(place).slice(0,64).join(''),no:serial(g)+1,p,y,u}
  return {site}
}

export function besidePost(g){
  if(!g.postRun||!outdoors(g))return
  for(const s of g.postRun.posts){
    if(dist2(g.p,s.p)>reach*reach||Math.abs(g.y-s.y)>.59||!g.space.get(s.p))continue
    const y=g.space.ground(s.p,s.y)
    if(!Number.isFinite(y)||g.space.water(s.p,s.y)||g.space.room(s.p,s.y)||Math.abs(y-s.y)>.15)continue
    if(canReach(g,s.p,s.y))return s
  }
}

export function offerPost(g,push){
  const s=besidePost(g)
  if(s)push({id:'post/'+s.no,p:s.p,u:s.u,y:s.y},'post',phrase('post.open','Open relief post'),reach)
}

export function postGoal(g){
  const b=g.postRun
  if(!b?.letter)return
  const origin=currentPost(b),job=dispatch(b.count),near=besidePost(g)
  const title=phrase('post.objective','Carry the dispatch · {job}',{job:job.title})
  if(near&&dist(origin.p,near.p)>=job.metres)return {title,hint:phrase('post.ready','Deliver at the pennant'),
    kind:'post',p:near.p,y:near.y,journal:'Posts'}
  // At the rim, measure the same point the action will accept. A turn
  // toward the centre can put a pennant back inside the circle.
  const stop=near?.p||(outdoors(g)?add(g.p,facing(g.camYaw+side),campDistance):g.p)
  const left=Math.ceil(job.metres-dist(origin.p,stop))
  return {title,hint:left>0?phrase('post.remaining','Go {n} m farther from {place}',{n:left,place:origin.name}):
    phrase('post.out','On foot outside · Posts · Deliver'),journal:'Posts'}
}
