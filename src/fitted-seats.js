import {add,basis,dist2,hash,normal,roll} from './geo.js'

// Compact seats share a swept collision footprint with their table or
// workstation. Keep the cushion, back, facing and landing in one frame.
// The placement stream is separate from the clutter on the desktop.
export const writingDepth=f=>f.chair?Math.min(.773,f.d-.502):f.d
export const diningDepth=f=>f.chairs?f.ledge?.72:.821:f.d
export const diningOffset=f=>f.ledge?(diningDepth(f)-f.d)/2:0

export function chairFrame(f,i=0){
  const key=f.chairSeed||0
  if(f.ledge)return {x:-.265,z:f.d/2-.23,angle:Math.PI,h:.469,depth:.411,hand:1}
  if(f.type==='island')return {x:f.w*((i+.5)/f.stools-.5),z:f.d/2-.23,
    angle:Math.PI,h:.696,depth:.386,hand:1}
  if(f.type==='desk')return {x:(roll(key,0)-.5)*.104,z:f.d/2-.279,
    angle:(roll(key,1)-.5)*.278,h:.493,depth:.478,hand:1}
  const hand=i%2?1:-1,n=(f.chairSlots||f.chairs)/2
  return {x:f.w*((Math.floor(i/2)+.5)/n-.5),z:hand*Math.min(.687,f.d/2-.225),
    angle:(hand>0?Math.PI:0)+(roll(key,i)-.5)*.16,h:.469,depth:.411,hand}
}

function approach(f,i,q,grid){
  const frame=chairFrame(f,i),{x,z,hand}=frame
  const p=q(x,z),aisle=q(x,hand*(f.d/2+.51))
  const stand=grid.landing(aisle,p,f)
  if(stand&&dist2(stand,p)<=1.28**2)return {frame,p,stand}
}

export function usableIsland(f,grid){
  const q=basis(f.p,f.u)
  for(let i=0;i<f.stools;i++)if(!approach(f,i,q,grid))return false
  return true
}

// Index only seats with a reachable, capsule-sized standing position in
// the aisle. The parent footprint remains intact for walkers and pursuers.
// IDs refer to the original chair index even when the next chair is blocked.
export function fittedSeats(tile,room,f,key,grid){
  const desk=f.type==='desk',island=f.type==='island',count=desk?1:island?f.stools:f.chairs
  f.chairSeed=hash(key+'/chairs',room.brief.seed)
  const q=basis(f.p,f.u),v=normal(f.u)
  let mask=0,seats=0
  for(let i=0;i<count;i++){
    const seat=approach(f,i,q,grid)
    if(!seat)continue
    const {p,stand,frame:{angle,h,depth}}=seat,a=desk?angle+Math.PI:angle
    const front=add([v[0]*Math.cos(a),v[1]*Math.cos(a)],f.u,-Math.sin(a))
    mask|=1<<i
    seats++
    tile.fixtures.push({type:'seat',id:key+'/chair/'+i,unit:key,place:desk?'desk':island?'island':'table',
      name:desk?'Sit at desk':island?'Sit at island':f.reading?'Sit at reading table':'Sit at table',room:room.id,
      p,y:room.y+h,floor:room.y,depth,span:0,front,stand})
  }
  if(seats===count||island)return
  if(desk)f.chair=false
  else{
    f.chairSlots=count
    f.chairMask=mask
    f.chairs=seats
  }
}
