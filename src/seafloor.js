import {GRID,HALF,SIZE,surface} from './geo.js'

const pitch=SIZE/GRID

// Sample the exact same vertices on both sides of a worker boundary,
// including coastal cells just outside the clipped map polygon. Zero is
// the shoreline and also marks all vertices outside the marine domain.
export function surveySea(world,origin,features){
  if(!world.seafloorAt||!features.some(f=>f.tags.water==='sea'||f.surface==='sea'))return
  let bed
  for(let j=0,k=0;j<=GRID;j++)for(let i=0;i<=GRID;i++,k++){
    const sample=world.seafloorAt(origin[0]-HALF+i*pitch,origin[1]-HALF+j*pitch)
    if(!sample)continue
    bed??=new Float32Array((GRID+1)**2)
    bed[k]=sample.elevation
  }
  return bed
}
export function marineBed(d,p){
  if(!d?.seafloor)return
  const y=surface(d.seafloor,d.origin,p[0],p[1])
  if(y<0)return y
}

// On a triangle both bed elevation and ray height are linear in time.
// Clip first, then partition only at grid edges and the NW-facing
// diagonals x+z=constant. A steep chimney can fit between two clear ends.
function cuts(times,start,delta,lo,hi){
  if(!delta)return
  const a=start+delta*lo,b=start+delta*hi
  for(let k=Math.floor(Math.min(a,b)/pitch)+1;k*pitch<Math.max(a,b);k++)
    times.push((k*pitch-start)/delta)
}
export function castSeafloor(sectors,p,y,q,z,r,limit){
  const dx=q[0]-p[0],dz=q[1]-p[1]
  for(const {origin,seafloor} of sectors){
    const x=origin[0]-p[0],v=origin[1]-p[1]
    if((!dx&&Math.abs(x)>HALF)||(!dz&&Math.abs(v)>HALF))continue
    const left=dx?(x-Math.sign(dx)*HALF)/dx:0,right=dx?(x+Math.sign(dx)*HALF)/dx:1
    const top=dz?(v-Math.sign(dz)*HALF)/dz:0,bottom=dz?(v+Math.sign(dz)*HALF)/dz:1
    const lo=Math.max(0,left,top),hi=Math.min(limit,right,bottom)
    if(hi<=lo)continue
    const times=[lo,hi]
    cuts(times,p[0],dx,lo,hi)
    cuts(times,p[1],dz,lo,hi)
    cuts(times,p[0]+p[1],dx+dz,lo,hi)
    times.sort((a,b)=>a-b)
    let last=lo,clearance
    for(const t of times){
      const bed=surface(seafloor,origin,p[0]+dx*t,p[1]+dz*t)
      const gap=y-r+(z-y)*t-bed
      if(gap<=0&&bed<0&&clearance>0){
        limit=last+(t-last)*clearance/(clearance-gap)
        break
      }
      last=t;clearance=gap
    }
  }
  return limit
}
