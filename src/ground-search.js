import {add,dist2,facing,heading,sub,TAU,unit} from './geo.js'
import {walkingRoute,walkingStep} from './walking-route.js'
import {contourTrails,fieldWalk,fieldStep} from './ground-walk.js'

// On request only. Look for a turn from here before asking the player
// to walk. Snap proposed stances to the real walker's grid and route
// to the exact sample that passed the footprint test.
const rings=[3,6,11,18,27,34,40]
export const searchRadius=rings.at(-1)*walkingStep
const turns=Array.from({length:32},(_,i)=>i%2?(i+1)/2:-i/2)
const directions=[0,1,-1,2,-2,3,-3,4,-4,5,-5,6]
const scan=[0,Math.PI/2,-Math.PI/2,Math.PI]
const margin=[[0,1],[0,-1],[1,0],[-1,0]]

// A thin strip of level shore can lie between every spoke. Follow
// the local height contour in both directions, sampling the bank and
// its shoulders. These are proposals only. The walk still has to pass.
function* stances(g,bearing){
  const tracks=[g.p,g.p],s=g.space
  const snap=q=>add(g.p,sub(q,g.p).map(n=>Math.round(n/walkingStep)),walkingStep)
  let n=0
  for(const r of rings){
    for(const t of directions){
      const angle=bearing+t*TAU/12
      yield [snap(add(g.p,facing(angle),r*walkingStep)),angle,r]
    }
    while(n*2.27<r*walkingStep){
      for(let i=0;i<2;i++){
        const p=tracks[i]
        if(!p||!s.get(p))continue
        const h=(x,z)=>s.ground(add(p,[x,z],.47),g.y)
        const slope=[h(1,0)-h(-1,0),h(0,1)-h(0,-1)]
        if(!(Math.hypot(...slope)>.09)){tracks[i]=null;continue}
        const across=heading(slope),tangent=across+(i?1:-1)*Math.PI/2
        tracks[i]=add(p,facing(tangent),2.27)
        if(!n)continue
        for(const d of [0,1,-1,3]){
          const q=snap(add(p,facing(across),d*walkingStep))
          if(dist2(q,g.p)>1)yield [q,across,r]
        }
      }
      n++
    }
  }
}

export function groundSearch(g,bearing,trySite,canStand){
  const view=Object.create(g),s=g.space
  const check=camYaw=>{
    view.camYaw=camYaw
    return trySite(view)
  }
  const stand=(p,y)=>{
    if(!s.get(p)||!Number.isFinite(y)||s.water(p,y)||s.solid(p,y,.34,1.74)||s.room(p,y))return false
    view.p=p
    view.y=y
    return canStand(view)
  }
  if(stand(g.p,g.y))for(const n of turns){
    const site=check(g.camYaw+n*TAU/32)
    if(site)return {site,p:g.p.slice(),y:g.y,yaw:view.camYaw,points:[g.p.slice()],metres:0}
  }
  let budget=1400,best,score=-1,tries=0
  for(const [p,angle,r] of stances(g,bearing)){
    if(!s.get(p)||!stand(p,s.ground(p,g.y)))continue
    let site
    for(const a of scan){
      site=check(angle+a)
      if(site)break
    }
    if(!site)continue
    const yaw=view.camYaw,level=view.y
    // Someone following the sketch on foot rarely stops at the exact
    // centre of the mark. Prefer sites usable from a small area around it.
    const room=q=>{
      return s.get(q)&&stand(q,s.ground(q,level))&&check(yaw)
    }
    const confidence=margin.filter(offset=>room(add(p,offset,.36))).length
    if(confidence+4<=score)continue
    const landed=(q,y)=>dist2(p,q)<.001&&Math.abs(y-level)<.01
    const path=walkingRoute(s,g.p,g.y,p,landed,Math.min(budget,90+r*6),fieldStep)
    budget-=path.visits
    if(path.points){
      const trail=fieldWalk(g,path.points)
      if(trail){
        const approach=unit(sub(trail.p.at(-2),p))
        const stops=[.16,.32].filter(d=>room(add(p,approach,d)))
        const rank=confidence+stops.length*2
        if(rank>score){
          best={p:trail.p.at(-1),y:path.y,site,yaw,metres:trail.metres,points:trail.p,precise:rank<7}
          score=rank
          if(score>=7)return best
        }
      }
    }
    if(budget<=0||++tries>=12)break
  }
  if(best)return best
  // Use the curved approach only if ordinary turns and walks failed.
  // A usable stance on a narrow shoulder may face along the slope.
  for(const {p,y,across,points} of contourTrails(g)){
    if(!stand(p,y))continue
    for(const n of turns){
      const site=check(across+n*TAU/32)
      if(!site)continue
      const path=fieldWalk(g,points)
      if(!path||!fieldWalk(g,path.p))break
      const yaw=view.camYaw
      const approach=unit(sub(points.at(-2),p))
      const q=add(p,approach,.27)
      const precise=!s.get(q)||!stand(q,s.ground(q,y))||!check(yaw)
      return {site,p,y,yaw,metres:path.metres,points:path.p,precise,traverse:Math.round(y-g.y)}
    }
  }
}
