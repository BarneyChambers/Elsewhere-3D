import {finishDockInput} from './dock-history.js'
import {add,dist2,right,ringsIntersect,tile,tileAt,tileKey} from '../geo.js'
import {boatSpawns} from '../boat-sites.js'
import {boatClearance,boatFootprint,boatLanding,boatWater} from '../boat-water.js'
import {makeBoat,stopBoat,floatBoat} from './motion.js'

// Include contained hulls and boats whose driver is in a different
// sector. A wall test alone can miss a launch inside a much wider hull.
export function berthBlocked(g,p,yaw,plan,ignore){
  let ring
  for(const b of g.boats.values()){
    if(b===ignore||dist2(b.p,p)>((b.plan.length+plan.length)*.61)**2)continue
    ring??=boatFootprint(p,yaw,plan)
    if(ringsIntersect(ring,boatFootprint(b.p,b.yaw,b.plan)))return true
  }
  return false
}

export function passage(g,b,p,yaw){
  if(berthBlocked(g,p,yaw,b.plan,b))return {ok:false,reason:'boat'}
  if(g.boatCrowded?.(b,p,yaw))return {ok:false,reason:'obstacle'}
  return boatClearance(g.space,p,yaw,b.plan)
}

function settle(g,b){
  const q=boatWater(g.space,b.p)
  if(!q)return false
  b.waterY=q.level;b.depth=q.depth;b.kind=q.kind
  floatBoat(g,b,0,true)
  return true
}

export function integrateBoats(g,d){
  for(const b of g.boats.values())if(b.modified&&!g.boatOccupied?.(b.id)&&tileAt(b.p)===d.key)settle(g,b)
  if(!d.origin)return
  // An edge berth may have been missing the point of its bow or the
  // opposite side of its quay on the first delivery from the worker.
  const x=tile(d.origin[0]),z=tile(d.origin[1])
  for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++){
    const owner=g.space.sectors.get(tileKey(i,j))
    if(!owner?.boatSites?.some(s=>!g.boats.has(s.id)))continue
    for(const row of boatSpawns(g.space,owner)){
      if(g.boats.has(row.id)||g.boatMoved?.(row.id))continue
      const b=makeBoat(row)
      if(!b||berthBlocked(g,b.p,b.yaw,b.plan)||!settle(g,b))continue
      g.boats.set(b.id,b)
    }
  }
}

export function unloadBoats(g,key){
  for(const [id,b] of g.boats)if(!b.modified&&b!==g.helm&&(!key||tileAt(b.p)===key))g.boats.delete(id)
}

export function releaseHelm(g){
  const b=g.helm
  if(!b)return
  if(!(g.helmSeat>0)){
    if(b.contact)g.clearMessage('boat-contact')
    stopBoat(b);b.crew=false
  }
  finishDockInput(g)
  g.helm=null
  g.helmSeat=g.helmView=undefined
}

export function parkedBoats(g,list){
  for(const b of g.boats.values()){
    if(b===g.helm||g.boatOccupied?.(b.id)||!g.space.get(b.p))continue
    const {id,p,u,waterY,plan}=b
    // A swimmer cannot cut through the hull. Leave the two gangways
    // and the stern ladder outside the body of the collider.
    list.push({id,p,u,hull:true,y:waterY-plan.draft-.35,w:plan.length*.92,d:plan.beam*.92,h:plan.draft+plan.freeboard+.74})
  }
}

function reach(g,b,p,y,to,deck,swim){
  const a=g.space
  if(!a.get(p)||Math.abs(y-b.waterY)>(swim?1.36:1.25))return false
  if(a.solid(p,y,.31,1.68,b.id))return false
  const chest=swim?Math.max(y+1.19,b.waterY+.29):y+1.18
  return a.cast(p,chest,to,deck+1.13,.18,b.id)>=.999&&
    a.cast(p,swim?chest:y+.4,to,deck+.38,.16,b.id)>=.999
}

function foot(b,x,z){
  return add(add(b.p,b.u,-z),right(b.yaw),x)
}

export function boatApproach(g,b){
  if(!b||g.boats.get(b.id)!==b||!g.space.get(b.p)||Math.abs(b.v)>.44||
    dist2(g.p,b.p)>(b.plan.length*.5+3.1)**2||g.air||g.support||g.vault||g.seat)return null
  const {p,y,swimming:swim}=g
  const points=swim?[b.plan.ladder,...b.plan.boarding]:b.plan.boarding
  let best=null
  for(const [x,h,z] of points){
    const side=Math.sign(x),to=foot(b,x,z),gap=dist2(p,to)
    if(gap>(swim?2.12:2.35)**2||best&&gap>=best.gap)continue
    const off=(p[0]-b.p[0])*-b.u[1]+(p[1]-b.p[1])*b.u[0]
    if(side*off<Math.abs(x)-.26)continue
    if(!reach(g,b,p,y,to,b.waterY+h,swim))continue
    best={p:to,y:b.waterY+h,side,gap}
  }
  return best
}

export function boatOffer(g,b,view){
  const gate=boatApproach(g,b)
  if(!gate)return
  const x=gate.p[0]-g.p[0],z=gate.p[1]-g.p[1],d=Math.sqrt(gate.gap)
  const dot=(x*view.axis[0]+z*view.axis[2])/Math.max(.01,d)
  const tier=dot>.75?1:dot>-.18||d<1.44?2:4
  const name=b.plan.name+'  ·  '+b.plan.tier
  const action=g.boatOccupied?.(b.id)?'Ride as passenger':g.swimming?'Climb aboard':'Take helm'
  return {item:b,action:'helm',label:action+'  ·  '+name,
    tier,score:d-dot*.36,d}
}

export function leavePoint(g,b,apart){
  const dry=!apart&&boatLanding(g.space,b.p,b.yaw,b.plan)
  if(dry)return dry
  // Swim clear of the transom, engines and propeller. Reuse the
  // boarding reach tests so a swimmer can always climb back aboard.
  for(const [x,h,z] of [b.plan.ladder,...b.plan.boarding]){
    const side=Math.sign(x),to=foot(b,x,z)
    for(const out of [.73,1.05,.52]){
      const p=foot(b,side*(b.plan.beam*.5+out),z),q=boatWater(g.space,p)
      if(apart&&dist2(p,apart)<.96**2)continue
      if(!q||q.depth<.45||dist2(p,to)>2.12**2||!g.space.water(p,q.level))continue
      const y=q.level-Math.min(.89,q.depth)
      if(!reach(g,b,p,y,to,b.waterY+h,true))continue
      return {p,y:q.level,side,swim:true}
    }
  }
  return null
}
