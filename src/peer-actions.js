import {mix} from './geo.js'
import {travelFrame} from './traversal.js'
import {seatWeight} from './seating.js'
import {updateBoard} from './boarding.js'

export function visualBoard(b){
  if(b.bike)return {...b}
  const {id,k,side,mount,sill,exit,p,y,goal,yaw,duration,travel,distance,elapsed,motion,hingeY,skin,path}=b
  const board={id,k,side,mount,sill,exit,p,y,goal,yaw,duration,travel,distance,elapsed,motion,hingeY,skin,path}
  if(b.limit!=null)board.limit=b.limit
  if(typeof b.exitClip==='boolean')board.exitClip=b.exitClip
  if(b.sidecar)board.sidecar=true
  updateBoard(board)
  return board
}

// The rig only needs the path and contact surfaces. Never copy the fixture,
// camera, collision registration or vehicle support out of the simulation.
export function peerAction(g){
  if(g.dead||g.driving||g.board)return
  if(g.rideBoard)return {rideBoard:visualBoard(g.rideBoard)}
  if(g.passenger)return
  if(g.vault){
    const {kind,start,land,y,floor,heading,u,length,front,back,step,high,progress,ledge,top,duration,support}=g.vault
    return {vault:{kind,start,land,y,floor,heading,u,length,front,back,step,high,progress,ledge,top,duration,support:!!support}}
  }
  if(g.seat){
    const {phase,time,depth,across,weight,seat,hurry}=g.seat
    return {seat:{phase,time,depth,across,weight,seat:{y:seat.y,depth:seat.depth},hurry:!!hurry}}
  }
}

// A straight chord cuts through the rail at the top of a vault and slides
// the palms along the ledge. Evaluate the same curve as the authoritative
// character, including when the final packet already shows the landing.
export function sampleAction(s,l,r,f,dt){
  if(l.rideBoard){
    const a=l.rideBoard,b=r?.rideBoard
    const same=b?.id===a.id&&a.exit===b.exit&&a.elapsed<=b.elapsed
    const elapsed=same?mix(a.elapsed,b.elapsed,f):a.elapsed+dt
    s.rideBoard={...a,elapsed}
    updateBoard(s.rideBoard)
    return
  }
  if(l.vault||r?.vault){
    const v=l.vault||r.vault,next=r?.vault
    const progress=!l.vault?v.progress-(r.stamp-l.stamp)*.001*(1-f)/v.duration:
      next&&(next.progress>=v.progress||v.kind==='ladder'&&next.kind==='ladder')?
        mix(v.progress,next.progress,f):v.progress+dt/v.duration
    if(progress>=0&&progress<=1){
      s.vault={...v,progress}
      s.y=travelFrame(s,0).y
    }else if(progress>1){
      s.vault=null
      if(!r){s.p=v.land;s.y=v.floor}
    }
    return
  }
  const a=l.seat,b=r?.seat
  if(!a&&!b)return
  // A phase boundary can fall between sends. Count back from the new
  // clip's time instead of joining a high exit weight to an empty aisle.
  let seat=a,time=a&&a.time+dt*(a.hurry?2.58:1)
  if(b){
    if(a&&a.phase===b.phase&&a.time<=b.time)time=mix(a.time,b.time,f)
    else{
      const at=b.time-(r.stamp-l.stamp)*.001*(1-f)*(b.hurry?2.58:1)
      if(at>=0){seat=b;time=at}
    }
  }
  if(!seat)return
  if(seat.phase==='exit'&&time>=.84){s.seat=null;return}
  s.seat={...seat,time,weight:seatWeight(seat.phase,time)}
  if(seat.phase==='enter'&&time>=1){s.seat.phase='idle';s.seat.time-=1}
}
