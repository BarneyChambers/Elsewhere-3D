// Bedrock support is relative to the visitor's level. Ordinary map
// teleports (no reference height) still address the outside surface.
import {vaultFaces,vaultInterval,vaultDeposits,depositRadius} from '../Elsewhere/src/rock-volume.js'
import {HALF,GRID,SIZE,clamp,surface} from './geo.js'

const details=new WeakMap()
export function indexVault(d){
  const s=d.formations?.find(t=>t.volume)
  if(!s)return false
  const [x,z]=d.origin,box=[x-HALF,z-HALF,x+HALF,z+HALF]
  const reach=s.volume.half+s.volume.radius*4+HALF+12
  if(Math.abs(x-s.p[0])>reach||Math.abs(z-s.p[1])>reach)return false
  details.set(d,{s,box,deposits:vaultDeposits(s,[box[0]-2,box[1]-2,box[2]+2,box[3]+2])})
  return true
}
const floorAt=(d,p)=>surface(d.heights,d.origin,...p)
export function rockHeight(d,p,ref,floor){
  const data=details.get(d)
  if(!data)return floor
  const q=vaultInterval(data.s,...p)
  return q&&(ref==null||ref>=q.ceiling)?Math.max(floor,q.roof):floor
}

export function passageFloor(d,p,ref){
  if(!Number.isFinite(ref))return
  const data=details.get(d)
  if(!data)return
  const q=vaultInterval(data.s,...p)
  if(q&&ref<q.ceiling){
    const y=floorAt(d,p)
    if(y<q.ceiling)return {id:data.s.id+'/passage',y,ceiling:q.ceiling}
  }
}

export function rockCeiling(d,p,ref,r=0){
  const data=details.get(d)
  if(!data)return Infinity
  const q=vaultInterval(data.s,...p)
  let y=q&&ref<q.ceiling?q.ceiling:Infinity
  for(const f of data.deposits){
    if(f.y0<ref||f.y0>=y)continue
    const radius=Math.max(f.r0,f.r1)+r
    if((p[0]-f.p[0])**2+(p[1]-f.p[1])**2<radius*radius)y=f.y0
  }
  return y
}

const offsets=[[0,0],[1,0],[0,1],[-1,0],[0,-1],[.707,.707],[.707,-.707],[-.707,.707],[-.707,-.707]]
export function rockSolid(d,p,y,r,h){
  const data=details.get(d)
  if(!data)return false
  const {s,deposits}=data
  const cap=vaultInterval(s,...p)
  // A walker may stand on sloping rock, but cannot step through a
  // vertical face from either side or slip partly into a low soffit.
  if(!cap||y<cap.roof-.10){
    for(const [a,b] of offsets){
      const slab=a||b?vaultInterval(s,p[0]+r*a,p[1]+r*b):cap
      if(slab&&y+h>slab.ceiling&&y+((a||b)?.28:.065)<slab.roof)return true
    }
  }
  if(y+.45<floorAt(d,p))return true
  for(const f of deposits){
    if(y+h<f.y0||y>=f.y1)continue
    const distance=(p[0]-f.p[0])**2+(p[1]-f.p[1])**2
    if(distance>(r+Math.max(f.r0,f.r1))**2)continue
    const radius=Math.max(depositRadius(f,y),depositRadius(f,y+h))+r
    if(distance<=radius*radius)return true
  }
  return false
}

// Each streamed sector owns a small lazy 8 m mesh index. Elevations
// remain in double precision until the GPU upload. Releasing the sector
// also releases the index and its references to the station table.
const bin=8,span=SIZE/bin
const bucket=(x,min)=>clamp(Math.floor((x-min)/bin),0,span-1)
function indexFaces({s,box}){
  const cells=Array.from({length:span*span},()=>[])
  for(const face of vaultFaces(s,box)){
    const {a,b,c}=face
    const x0=bucket(Math.min(a[0],b[0],c[0]),box[0]),x1=bucket(Math.max(a[0],b[0],c[0]),box[0])
    const z0=bucket(Math.min(a[2],b[2],c[2]),box[1]),z1=bucket(Math.max(a[2],b[2],c[2]),box[1])
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++)cells[i+j*span].push(face)
  }
  return cells
}

// Double-sided segment / triangle intersection, retaining the first
// surface even when the entire ray is vertical.
function contact({a,b,c},x,y,z,dx,dy,dz){
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2]
  const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2]
  const nx=dy*vz-dz*vy,ny=dz*vx-dx*vz,nz=dx*vy-dy*vx
  const det=ux*nx+uy*ny+uz*nz
  if(Math.abs(det)<1e-10)return Infinity
  const px=x-a[0],py=y-a[1],pz=z-a[2]
  const u=(px*nx+py*ny+pz*nz)/det
  if(u< -1e-7||u>1.0000001)return Infinity
  const qx=py*uz-pz*uy,qy=pz*ux-px*uz,qz=px*uy-py*ux
  const v=(dx*qx+dy*qy+dz*qz)/det
  if(v< -1e-7||v+u>1.0000001)return Infinity
  return (vx*qx+vy*qy+vz*qz)/det
}

// The bottom surface is linear inside each raster triangle. Test the
// intersections with its east, south and diagonal grid lines in order.
function bedContact(d,p,y,dx,dy,dz,r,t0,t1){
  const scale=GRID/SIZE
  const x=(p[0]-d.origin[0]+HALF)*scale,z=(p[1]-d.origin[1]+HALF)*scale
  const cuts=[t1]
  function split(a,step){
    if(Math.abs(step)<1e-10)return
    const start=a+step*t0,end=a+step*t1
    for(let k=Math.floor(Math.min(start,end))+1;k<Math.max(start,end);k++)cuts.push((k-a)/step)
  }
  split(x,dx*scale);split(z,dz*scale);split(x+z,(dx+dz)*scale)
  cuts.sort((a,b)=>a-b)
  const gap=t=>y+t*dy-r-surface(d.heights,d.origin,p[0]+dx*t,p[1]+dz*t)
  let last=t0,h=gap(t0)
  if(h<-.0001)return t0
  for(const t of cuts){
    const next=gap(t)
    if(next<-.0001)return last+(t-last)*clamp(h/(h-next))
    h=next;last=t
  }
  return t1
}

function stoneContact(f,p,y,dx,dy,dz,r,t0,t1){
  if(Math.abs(dy)<1e-9){
    if(y<f.y0-r||y>f.y1+r)return t1
  }else{
    const a=(f.y0-r-y)/dy,b=(f.y1+r-y)/dy
    t0=Math.max(t0,Math.min(a,b))
    if(t0>Math.min(t1,Math.max(a,b)))return t1
  }
  const ax=p[0]-f.p[0],az=p[1]-f.p[1],speed=dx*dx+dz*dz
  const k=speed?clamp(-(ax*dx+az*dz)/speed,t0,t1):t0
  if((ax+dx*k)**2+(az+dz*k)**2>(Math.max(f.r0,f.r1)+r)**2)return t1
  const high=Math.abs(dy)>1e-9?Math.min(t1,Math.max((f.y0-r-y)/dy,(f.y1+r-y)/dy)):t1
  // Intersect the seven truncated cones used for display. Their flutes
  // lie inside this solid envelope.
  let out=t1
  for(let i=0;i<7;i++){
    const bottom=f.y0+(f.y1-f.y0)*i/7,top=f.y0+(f.y1-f.y0)*(i+1)/7
    let a=t0,b=high
    if(Math.abs(dy)>1e-9){
      const u=(bottom-y)/dy,v=(top-y)/dy
      a=Math.max(a,Math.min(u,v));b=Math.min(b,Math.max(u,v))
      if(a>b)continue
    }else if(y<bottom||y>top)continue
    const start=depositRadius(f,bottom)+r,rate=(depositRadius(f,top)+r-start)/(top-bottom)
    const radius=start+(y-bottom)*rate,slope=dy*rate
    const A=speed-slope*slope,B=ax*dx+az*dz-radius*slope,C=ax*ax+az*az-radius*radius
    if((A*a+2*B)*a+C<=0)return a
    const disc=B*B-A*C
    if(disc<0)continue
    const root=Math.abs(A)>1e-10?(-B-Math.sqrt(disc))/A:-C/(2*B)
    if(root>=a&&root<=b)out=Math.min(out,root)
  }
  return out
}

export function castRock(sectors,p,y,q,z,r){
  const dx=q[0]-p[0],dy=z-y,dz=q[1]-p[1]
  const pad=r/Math.max(.0001,Math.hypot(dx,dy,dz))
  let hit=1
  for(const d of sectors){
    const data=details.get(d),box=data.box
    if(Math.max(p[0],q[0])<box[0]||Math.max(p[1],q[1])<box[1]||
       Math.min(p[0],q[0])>box[2]||Math.min(p[1],q[1])>box[3])continue
    let a=0,b=hit
    for(let k=0;k<2;k++){
      const step=k?dz:dx
      if(Math.abs(step)<1e-10)continue
      const t=(box[k]-p[k])/step,v=(box[k+2]-p[k])/step
      a=Math.max(a,Math.min(t,v));b=Math.min(b,Math.max(t,v))
    }
    if(a>b)continue
    const floor=bedContact(d,p,y,dx,dy,dz,r,a,b)
    if(floor<b)hit=Math.min(hit,floor)
    // An exactly vertical ray on the boundary of an opening has two
    // adjacent triangles to choose from. Respect the atlas half-open
    // cell rule, even on the centreline of a very distant survey.
    if(Math.abs(dx)+Math.abs(dz)<1e-10){
      const slab=vaultInterval(data.s,...p)
      if(slab&&dy){
        for(const h of [slab.ceiling,slab.roof]){
          const t=(h-y)/dy
          if(t>=a&&t<=b)hit=Math.min(hit,Math.max(0,t-pad))
        }
      }
    }else{
      const cells=data.cells??=indexFaces(data)
      const i0=bucket(p[0]+dx*a,box[0]),i1=bucket(p[0]+dx*b,box[0])
      const j0=bucket(p[1]+dz*a,box[1]),j1=bucket(p[1]+dz*b,box[1])
      for(let j=Math.min(j0,j1);j<=Math.max(j0,j1);j++)for(let i=Math.min(i0,i1);i<=Math.max(i0,i1);i++){
        for(const f of cells[i+j*span]){
          const t=contact(f,p[0],y,p[1],dx,dy,dz)
          if(t>=a-1e-8&&t<=b+1e-8)hit=Math.min(hit,Math.max(0,t-pad))
        }
      }
    }
    for(const f of data.deposits){
      const t=stoneContact(f,p,y,dx,dy,dz,r,a,b)
      if(t<b)hit=Math.min(hit,t)
    }
  }
  return hit
}
