import {add,facing,right,turn} from '../geo.js'
import {boatClearance} from '../boat-water.js'
import {validBoatOrder,readBoatCode} from './catalogue.js'
import {makeBoat,floatBoat} from './motion.js'
import {berthBlocked,boatApproach} from './berths.js'
import {boardBoat,syncHelm} from './gameplay.js'

// Off Claymoor, facing the outer breakwater. The departure line is
// checked on the actual generated mesh, even for the largest hull.
const start=[333838,33291],heading=.17371192369155086
export function seaTrial(code){
  const boat=readBoatCode(code)
  if(!boat)return
  return {seed:'Halcyon',point:start.slice(),mode:'explore',boat,testKit:false,
    nonce:crypto.getRandomValues(new Uint32Array(1))[0]}
}

function eligible(g,order){
  return g.mode==='explore'&&validBoatOrder(order)&&!g.benchmark&&!g.dead&&!g.serverReplica&&
    !g.passenger&&!g.flight&&!g.driving&&!g.pilot&&!g.board&&!g.seat&&!g.vault&&!g.trainTrip
}

function trialBoat(g,order,p,yaw){
  const previous=g.helm
  if(previous&&(previous.site!=='launch'||Math.hypot(previous.v,previous.drift)>.12))return
  const b=makeBoat({id:previous?.id??'boat/launch/'+(g.serial+1),p,yaw,site:'launch',order})
  if(previous?.crew&&b.plan.seats.length<2)return
  if(berthBlocked(g,p,yaw,b.plan,previous))return
  const q=boatClearance(g.space,p,yaw,b.plan)
  if(!q.ok||!previous&&g.boats.has(b.id))return
  b.depth=q.depth;b.waterY=b.y=q.level;b.kind=q.kind
  b.modified=true;b.crew=!!previous?.crew;b.lights=!!previous?.lights
  if(!previous)g.serial++
  g.boats.set(b.id,b)
  g.helm=b
  floatBoat(g,b,0,true)
  g.camYaw=b.yaw;g.pitch=.25;g.rearView=false
  g.torch=false;g.glasses=0;g.focus=false
  syncHelm(g,b);g.reindex()
  return b
}

export function startTrial(g,order){
  if(!eligible(g,order)||g.seed!=='Halcyon')return false
  const b=trialBoat(g,order,start,heading)
  if(!b)return false
  g.town='Claymoor';g.street='Outer harbour'
  return true
}

// Face the water on a bank or jetty. Align a physical gate on either
// side of the hull with the survivor before committing an Explore spawn.
// A failed proposal must preserve the current boat, serial and prompt.
export function launchNearby(g,order){
  if(!eligible(g,order))return {error:'Use Boats in a solo Explore game.'}
  if(g.helm){
    if(g.helm.site!=='launch')return {error:'Leave this boat first or start a separate sea trial.'}
    if(Math.hypot(g.helm.v,g.helm.drift)>.12)return {error:'Stop before changing boats.'}
    const boat=trialBoat(g,order,g.helm.p,g.helm.yaw)
    return boat?{boat}:{error:'This hull needs a clearer berth or more seats.'}
  }
  if(g.air||g.room||g.interaction||g.support||g.descent||g.evading)return {error:'Face open water from the shore or swim clear.'}
  const id='boat/launch/'+(g.serial+1)
  if(g.boats.has(id))return {error:'Launch berth already in use.'}
  for(const offset of [0,.24,-.24,.56,-.56,1.03,-1.03])for(const side of [-1,1]){
    const yaw=turn(0,g.camYaw+side*Math.PI*.5+offset)
    const b=makeBoat({id,order,p:g.p,yaw,site:'launch'})
    const [x,,z]=b.plan.boarding[side<0?0:1]
    for(const reach of [1.54,1.04,2.04,2.26]){
      const p=b.p=add(add(g.p,facing(yaw),z),right(yaw),-x-side*reach)
      const q=boatClearance(g.space,p,yaw,b.plan)
      if(!q.ok||berthBlocked(g,p,yaw,b.plan))continue
      b.depth=q.depth;b.waterY=b.y=q.level;b.kind=q.kind
      g.boats.set(id,b)
      if(boatApproach(g,b)){
        g.serial++
        if(boardBoat(g,b))return {boat:b}
        g.serial--
      }
      g.boats.delete(id)
    }
  }
  return {error:'No clear water within reach. Try a lower landing or take a sea trial.'}
}
