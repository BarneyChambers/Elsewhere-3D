import {mix,v} from '../infected-form.js'
import {roll} from '../geo.js'

// Two parametric panels. A shared rim can have different texture coordinates
// on its two sides. The normal is continuous even at a mirrored pattern seam.
// A trouser leg opens along its upper inseam to meet the opposite half-seat.
export function panels(b,stations,segments,vertex,{skip,omit,relax,cap=0,orientation=1,inseam=false}={}){
  const axis=v(),tangent=v(),out=v(),points=b.points,normals=b.normals
  const both=[],rips=skip&&b.close?new Set():null
  for(let rear=0;rear<2;rear++){
    const rows=[]
    for(let r=0;r<stations.length;r++){
      const row=[]
      for(let k=0;k<=segments;k++)row.push(vertex(stations[r],k/segments,rear,r,k))
      if(r)b.join(rows[r-1],row,true,(skip||omit)&&(k=>{
        if(omit?.(stations[r-1],stations[r],k,rear))return true
        const cut=skip?.(stations[r-1],stations[r],(k+.5)/segments,rear,r)
        if(cut&&rips&&!rear)rips.add(r*segments+k)
        return cut
      }))
      rows.push(row)
    }
    relax?.(b,rows,stations,rear)
    const sign=rear?orientation:-orientation
    for(let r=0;r<rows.length;r++){
      const row=rows[r],above=rows[r+1]||row,below=rows[r-1]||row
      for(let k=0;k<=segments;k++){
        axis.subVectors(points[above[k]],points[below[k]])
        tangent.subVectors(points[row[Math.min(segments,k+1)]],points[row[Math.max(0,k-1)]])
        const n=normals[row[k]].crossVectors(axis,tangent).multiplyScalar(sign)
        if(n.lengthSq()<1e-12)n.set(0,0,rear?-1:1)
        n.normalize()
      }
    }
    both.push(rows)
  }
  const [front,back]=both
  for(let r=0;r<front.length;r++)for(let k=0;k<=segments;k+=segments){
    const a=front[r][k],d=back[r][k]
    if(points[a].distanceToSquared(points[d])>1){
      if(!inseam||k!==0)continue
      for(const i of [a,d]){
        normals[i].x=0
        normals[i].normalize()
      }
    }else{
      out.addVectors(normals[a],normals[d]).normalize()
      normals[a].copy(out)
      normals[d].copy(out)
    }
  }
  const close=r=>b.fan(front.at(r).concat(back.at(r).slice(1,-1).reverse()))
  if(cap&1)close(0)
  if(cap&2)close(-1)
  if(rips?.size)fray(b,front,rips,segments)
  both.stations=stations
  return both
}

function thread(color,u,i,j,t,lit){
  for(let q=0;q<3;q++)
    color[3*u+q]=Math.min(1,mix(color[i*3+q],color[j*3+q],t)*lit+(lit>1.25?.092:0))
}

// Lay a narrow ragged selvedge and loose weft over the actual cut boundary.
// Each new vertex inherits the two skin weights of the torn panel. The
// thread ends flex independently without moving the neighbouring skin.
function fray(b,rows,holes,n){
  const {points,rig,normals}=b
  const sample=(i,j,t,k,reach,lit,flex)=>{
    const a=points[i],d=points[j]
    const p=v().lerpVectors(a,d,t).lerp(points[k],reach)
    const normal=v().lerpVectors(normals[i],normals[j],t).normalize()
    p.addScaledVector(normal,1.5+flex*2.7)
    const m=t<.5?i:j
    const u=b.pin(p,rig.slice(4*m,4*m+4),0,1,flex,b.offset)
    normals[u].copy(normal)
    if(rig[i*4]===rig[j*4]&&rig[i*4+1]===rig[j*4+1])
      rig[u*4+2]=mix(rig[i*4+2],rig[j*4+2],t)
    const {texels,finishData}=b
    b.decorate(thread,u,i,j,t,lit)
    for(let q=0;q<4;q++)finishData[4*u+q]=finishData[m*4+q]
    if(texels[2*i])for(let q=0;q<2;q++)texels[2*u+q]=Math.round(mix(texels[2*i+q],texels[2*j+q],t))
    return u
  }
  for(const key of holes){
    const r=Math.floor(key/n),k=key%n
    const face=[rows[r-1][k],rows[r-1][k+1],rows[r][k+1],rows[r][k]]
    const adjacent=[key-n,key+1,key+n,key-1]
    for(let edge=0;edge<4;edge++){
      if(holes.has(adjacent[edge]))continue
      const a=face[edge],d=face[(edge+1)%4]
      const left=face[(edge+3)%4],right=face[(edge+2)%4]
      const key=31*a+79*d
      let prev=a
      const steps=Math.min(8,3+Math.floor(points[a].distanceTo(points[d])/9))
      for(let j=1;j<steps;j++){
        const t=j/steps,next=t<.5?left:right,rnd=roll(b.seed,key+j)
        const tip=sample(a,d,t,next,.08+.39*rnd,1.07+.54*rnd,.035)
        if(j>1)b.triangles.push(a,prev,tip)
        prev=tip
        if(rnd>.47){
          const u=sample(a,d,t-.02,next,.08,1.6,0)
          const v=sample(a,d,t+.024,next,.065,1.6,0)
          const end=sample(a,d,t,next,.65+.25*rnd,1.49,.22)
          b.triangles.push(u,v,end)
        }
      }
      b.triangles.push(a,prev,d)
    }
  }
}

// Intersect a small number of accessory anchors with the actual front
// triangles. A chain laid across the collar can cross both bare skin
// and a raised fold, even within the same link.
function intercept(a,b,c,x,y){
  const u=b.x-a.x,v=b.y-a.y,r=c.x-a.x,t=c.y-a.y
  const det=u*t-v*r
  if(Math.abs(det)<.0001)return -Infinity
  const wa=((x-a.x)*t-(y-a.y)*r)/det
  const wb=((y-a.y)*u-(x-a.x)*v)/det
  if(wa<-.0001||wb<-.0001||wa+wb>1.0001)return -Infinity
  return a.z+wa*(b.z-a.z)+wb*(c.z-a.z)
}
export function onChest(b,x,y,clearance=3){
  const fit=z=>b.fit('Spine02',x,y,z)
  const point=fit(0)
  let z=-Infinity
  for(const surface of [b.outer,b.base]){
    if(!surface)continue
    const rows=surface.grid[0],pts=b.points
    for(let row=1;row<rows.length;row++){
      const a=rows[row-1],d=rows[row]
      for(let k=1;k<a.length;k++){
        const u=pts[a[k-1]],v=pts[a[k]],p=pts[d[k-1]],q=pts[d[k]]
        if(point.y<Math.min(u.y,v.y,p.y,q.y)||point.y>Math.max(u.y,v.y,p.y,q.y))continue
        z=Math.max(z,intercept(v,u,p,point.x,point.y),intercept(v,p,q,point.x,point.y))
      }
    }
  }
  if(!Number.isFinite(z))return [x,y,y>=1430?40:132]
  // Invert the common fit field in the remaining coordinate.
  let lo=-4,hi=256
  for(let k=0;k<10;k++){
    const mid=(lo+hi)*.5
    if(fit(mid).z<z+clearance)lo=mid
    else hi=mid
  }
  return [x,y,hi]
}
