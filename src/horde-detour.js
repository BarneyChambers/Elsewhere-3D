import {add,dist,dist2,dot,nearest,sub,unit} from './geo.js'

// A metre-wide field can lead to a fenced corner or the wrong side of a
// parked bike. After several seconds without leaving the same small area,
// look for a walk back onto a cheaper part of the *same* pursuit field.
// No new sighting, destination, actor position or saved movement state.
const width=27,area=width*width,half=(width-1)/2,step=.515
const offsets=[1,-1,width,-width]
const waiting=new WeakMap()
let patch

function workspace(){
  return {width,height:width,step,
    wall:new Uint8Array(area),seen:new Uint16Array(area),
    via:new Uint16Array(area),queue:new Uint16Array(area),
    point(i){return [this.x+(i%width)*step,this.z+Math.floor(i/width)*step]}
  }
}

// Share one 13 m patch. Only the resulting short sequence of turns
// belongs to an actor. Actual movement still sweeps every stride.
function turns(space,p,y,field,cost){
  const grid=patch??=workspace(),origin=half*width+half
  const {seen,wall,via,queue}=grid
  seen.fill(0);wall.fill(0)
  grid.x=p[0]-half*step;grid.z=p[1]-half*step
  for(let i=0;i<width;i++)wall[i]=wall[area-width+i]=wall[width*i]=wall[width*i+width-1]=1
  space.floorWalls(grid,y,.291,1.6)
  queue[0]=origin;seen[origin]=1
  let best=origin,score=cost[field.index(p)]??65535,end=1
  for(let i=0;i<end;i++){
    const k=queue[i]
    for(const offset of offsets){
      const q=k+offset
      if(seen[q]||wall[q])continue
      const point=grid.point(q)
      if(!space.get(point)||field.hasWater&&space.water(point))continue
      seen[q]=seen[k]+1;via[q]=k;queue[end++]=q
      const n=field.index(point)
      if(n<0||cost[n]===65535||seen[q]<4)continue
      const value=cost[n]+.16*seen[q]+.2*dist(point,field.position(n))
      if(value<score){best=q;score=value}
    }
  }
  if(best===origin)return
  const points=[]
  for(let q=best;q!==origin;){
    points.push(grid.point(q))
    const direction=q-via[q]
    do q=via[q];while(q!==origin&&q-via[q]===direction)
  }
  return points
}

// The gap between a hedge and a house can be just wide enough for the
// capsule and still have no connected samples on either square grid.
// Feel along the fence itself, keeping the same side until it blocks.
function fenceTurn(space,p,y,field,cost,row){
  let fence,gap=.54
  space.each(p,.62,s=>{
    if(!s.fence||s.snapped||s.y>y+1.55||s.y+s.h<y+.024)return
    const d=dist(nearest(p,s.a,s.b),p)-s.r
    if(d<gap){fence=s;gap=d}
  })
  if(!fence)return
  const u=unit(sub(fence.a,fence.b))
  // If we have come back to the same joint, try a closer landing.
  // A long sidestep can skip a single climbable span on uneven ground.
  const stride=row.lastFence&&dist2(row.lastFence,p)<1.66**2?1.62:3.36
  row.lastFence=p
  let best,score=Infinity
  for(const sign of [1,-1]){
    const delta=[u[0]*sign*stride,u[1]*sign*stride]
    const q=space.move(p,delta,y,.291,1.6)
    if(dist2(add(p,delta),q)>.29**2||!space.get(q)||space.water(q)||field.crossesWater(p,q))continue
    const value=cost[field.index(q)]??65535
    // Turn back only when we failed to reach the last clear stretch.
    if(row.edge&&(dot(delta,row.along)>0)===(dist2(row.edge,p)<1.2**2)){best=q;break}
    if(value<score){score=value;best=q}
  }
  if(!best)return
  // In an open yard prefer the field again after this step. Persist
  // along the fence only while a wall prevents backing up for a vault.
  const away=unit(sub(p,nearest(p,fence.a,fence.b)))
  row.edge=space.solid(add(p,away,.33),y,.291,1.6)?best:undefined
  row.along=sub(best,p)
  return [best]
}

export function clearDetour(z){
  waiting.delete(z)
}

export function hordeDetour(g,z,aim,ground,field,cost){
  let row=waiting.get(z)
  if(!row){
    if(!z.tryAt&&z.stuck<.31)return
    row={};waiting.set(z,row)
  }
  const {time,space}=g
  // A new clue or a change of level cancels the old way round. Skip a
  // corner only if both boots and shoulders have a clear line through.
  const changed=!row.goal||dist2(row.goal,aim)>1.6**2||Math.abs(row.y-ground)>1.24
  if(!changed&&row.points&&row.until>time){
    const points=row.points
    while(points.length&&dist2(z.p,points.at(-1))<.31**2)points.pop()
    if(points.length){
      for(let i=Math.max(0,points.length-4);i<points.length-1;i++){
        const q=points[i]
        if(dist2(z.p,q)<3.1**2&&!field.crossesWater(z.p,q)&&
          space.cast(z.p,ground+.5,q,ground+.5,.29)>.995&&space.cast(z.p,ground+1.2,q,ground+1.2,.29)>.995){
          points.length=i+1
          break
        }
      }
      return points.at(-1)
    }
  }
  row.points=null
  if(changed||dist2(row.at,z.p)>3.8**2){
    if(changed)row.lastFence=undefined
    if(changed||row.edge&&dist2(row.edge,z.p)>4**2)row.edge=undefined
    row.at=z.p;row.goal=aim;row.y=ground;row.check=time+4.15
    return
  }
  // Bound work even when the entire wave arrives at the same bottleneck.
  if(time<row.check||time<field.nextDetour||!cost)return
  field.nextDetour=time+.108
  row.at=z.p;row.goal=aim;row.check=time+4.15
  // Returning to cheaper cells in the same narrow gap just undoes a
  // successful sidestep. Continue along that fence while it lasts.
  let points=row.edge&&fenceTurn(space,z.p,ground,field,cost,row)
  if(!points)points=turns(space,z.p,ground,field,cost)
  if(!points&&!row.edge)points=fenceTurn(space,z.p,ground,field,cost,row)
  if(!points)return
  row.points=points;row.y=ground
  row.until=time+Math.min(9,13/z.pursuit+1.63)
  return points.at(-1)
}
