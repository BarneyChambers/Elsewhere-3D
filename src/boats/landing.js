import {viewWorldKey} from '../../Elsewhere/app/view-link.js'
import {classifyLanding} from '../../Elsewhere/src/world-depth/coast/contract.js'
import {GENERATOR_ID} from '../../Elsewhere/src/revision.js'
import {add,bounds,dist,dot,hash,lerp,normal,segDist2,SIZE,tile} from '../geo.js'
import {boatClearance,boatFootprint,boatLanding} from '../boat-water.js'
import {berthBlocked} from './berths.js'

// This advisory is for a loaded, public pier and the hull actually there.
// Never infer a place to land from the boat's original ID after it moves.
function station(g,b){
  if(!g.ready||g.mode!=='explore'||g.seedInt!==hash(g.seed)||g.dead||g.replica||g.serverReplica||g.benchmark||g.arrivalPending||
    !b||g.boats.get(b.id)!==b||g.boatOccupied?.(b.id)||Math.hypot(b.v,b.drift)>.04||
    Math.abs(b.spin)>.01||b.waterY!==0||
    b.kind!=='sea'||dist(g.p,b.p)>240||!Number.isInteger(g.navVersion)||g.navVersion<1)return
  const d=g.space?.get?.(b.p)
  const s=d?.boatSites?.find(site=>site.id===b.id)
  if(!s?.gate||s.water!=='sea'||s.site!==b.site||d.seed!==g.seedInt||
    dist(s.p,b.p)>.01||dot(s.u,b.u)<.99999||!Number.isFinite(s.depth))return
  return s
}

function publicPier(g,q,gate){
  const d=g.space.get(q)
  if(!d||d.seed!==g.seedInt||d.stages?.length)return
  return d.waterAccess?.find(f=>f.id===gate&&f.tags.man_made==='pier'&&!f.tags.bridge&&
    f.p.some((end,i)=>i&&segDist2(q,f.p[i-1],end)<((+f.tags.width||5)/2)**2))
}

function transfer(g,b,s){
  const {space}=g
  const landing=boatLanding(space,b.p,b.yaw,b.plan,b.id)
  if(!landing||landing.side!==-s.side)return
  const pier=publicPier(g,landing.p,s.gate.id)
  if(!pier)return
  const tags=pier.tags
  if(tags.access&&!['yes','public','permissive'].includes(tags.access)||tags.foot==='no'||
    tags.barrier||tags.protected==='yes'||tags.boundary==='protected_area')return
  const ramp=b.plan.boarding.find(([x])=>Math.sign(x)===landing.side)
  if(!ramp)return
  const centre=add(s.edge,normal(s.u),-s.side*(+tags.width||5)*.5)
  const inland=add(centre,s.u,-2)
  let p=landing.p,y=landing.y,low=y,grade=0
  for(const to of [centre,inland]){
    const from=p,n=Math.max(1,Math.ceil(dist(p,to)/.2))
    for(let i=1;i<=n;i++){
      const q=lerp(from,to,i/n),h=space.ground(q,y)
      if(!publicPier(g,q,s.gate.id)||!Number.isFinite(h)||space.water(q,h)||space.room(q,h)||
        space.solid(q,h,.35,1.85)||Math.abs(h-y)>.24||
        space.cast(p,y+.38,q,h+.38,.215)<.999||space.cast(p,y+1.27,q,h+1.27,.27)<.999)return
      const slope=(h-y)/(dist(p,q)||1)
      if(Math.abs(slope)>Math.abs(grade))grade=slope
      low=Math.min(low,h)
      p=q;y=h
    }
  }
  return {landing,low,grade,deck:ramp[1]}
}

// Enclose both ends of each straight move in one swept rectangle. The
// native hull check covers the bed triangles, bank cells, obstacles and
// headroom throughout it. Width and air are verified lower bounds.
function approach(g,b,s,craft){
  const width=craft.sweepMm/2000,half=(b.plan.length+.25)/2
  const plan={...b.plan,length:2*half,height:craft.airMm/1000-.13,
    footprint:[[-width,-half],[width,-half],[width,half],[-width,half]]}
  const node=i=>i?JSON.stringify([s.id,'approach',i*250]):s.id
  const length=(b.plan.length+3.25)/2
  const swept={...plan,footprint:[[-width,-length],[width,-length],[width,length],[-width,length]]}
  const [x,z,a,c]=bounds(boatFootprint(add(b.p,b.u,1.625),b.yaw,swept))
  for(let i=tile(x);i<=tile(a);i++)for(let j=tile(z);j<=tile(c);j++){
    const d=g.space.get([i*SIZE,j*SIZE])
    if(!d||d.seed!==g.seedInt||d.stages?.length)return
  }
  const arc=[]
  for(let i=13;i>0;i--){
    const point=add(b.p,b.u,(i-.5)*.25)
    const clearance=boatClearance(g.space,point,b.yaw,plan,b.id)
    if(!clearance.ok||clearance.kind!=='sea'||clearance.level!==0||
      berthBlocked(g,point,b.yaw,plan,b)||g.boatCrowded?.(b,point,b.yaw))return
    arc.push({from:node(i),to:node(i-1),water:'sea',depthMm:Math.floor(clearance.depth*1000),
      widthMm:craft.sweepMm,clearanceMm:craft.airMm,cover:'open',protected:false})
  }
  return arc
}

export function inspectBerth(g,b,release){
  if(release?.generator!==GENERATOR_ID||!release.source||!release.atlas||
    release.pin!==release.atlas)return
  const s=station(g,b)
  if(!s)return
  const {navVersion:revision,seed}=g
  const pair={game:release.source,atlas:release.atlas,pin:release.pin,generator:release.generator}
  const state={planKey:viewWorldKey(seed),revision}
  const route=transfer(g,b,s)
  if(!route)return {boat:b,reason:'return'}
  const {plan}=b
  const craft={draftMm:Math.ceil(plan.draft*1000),marginMm:300,
    sweepMm:Math.ceil(plan.beam*1000),airMm:Math.ceil((Math.max(plan.height,plan.helm.eye[1]+.18)+.13)*1000),
    deckMm:Math.ceil(route.deck*1000),maxStepMm:1250,maxGradePpm:60000,allowReeds:false}
  const arc=approach(g,b,s,craft)
  if(!arc)return {boat:b,reason:'approach'}
  // Only fixed-level sea piers qualify here. A surveyed drying band needs
  // both physical stages and cannot be treated as a zero-tide quay.
  const rootEdge=s.gate.id
  const input={cell:s.id,depthMm:Math.floor(s.depth*1000),tideMm:0,
    gradePpm:Math.sign(route.grade)*Math.ceil(Math.abs(route.grade)*1e6),rootEdge,
    clearanceMm:craft.airMm,protected:false}
  const end={rootEdge,access:'public',surface:'pier',dryMm:Math.floor(route.low*1000),
    stepMm:Math.floor(route.landing.y*1000),dry:true,clear:true,protected:false}
  const entry={reading:{...input},arc,openWater:arc[0].from,return:end}
  const context={seed,pair,craft,survey:{...state,entries:[entry]}}
  const result=classifyLanding(state,input,context)
  if(!result.ok)return {boat:b,reason:result.reason}
  return {boat:b,step:route.landing.p.slice(),state,pair,receipt:result.receipt}
}

// Recompute against the live chart at selection time. A different boat,
// world, host, terrain revision or step invalidates the displayed result.
export function checkedStep(g,shown,release){
  if(!shown?.step||shown.state.revision!==g.navVersion)return
  const now=inspectBerth(g,shown.boat,release)
  if(!now?.step||now.state.planKey!==shown.state.planKey||shown.pair.game!==now.pair.game||
    shown.pair.atlas!==now.pair.atlas||dist(shown.step,now.step)>1e-5||
    Object.keys(now.receipt).some(key=>now.receipt[key]!==shown.receipt[key]))return
  return now.step
}
