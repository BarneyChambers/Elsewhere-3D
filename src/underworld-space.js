import {lerp,inside,sub,dot} from './geo.js'
import {supportPoint} from './levels.js'

// Unlike a raised road, the land above a buried room can be occupied
// independently. Never infer the deck from plan position alone.
export function metroVolume(d,p,y){
  return metroFloor(d,p,y,true)
}
export function metroFloor(d,p,ref,volume=false){
  if(!d?.underground||!Number.isFinite(ref))return
  let best,delta=Infinity
  for(const s of d.underground){
    const y=supportPoint(s,p)
    if(y==null)continue
    const diff=ref-y
    if(volume?diff<-.15||diff>(s.clearance??4):diff<-.8||diff>1.75)continue
    if(Math.abs(diff)>=delta)continue
    delta=Math.abs(diff)
    best={id:s.id,y,kind:'metro',clearance:s.clearance??4}
    if(s.tunnel)best.tunnel=true
    if(s.rail)best.rail=s.rail
  }
  return best
}

// Trace a ray through the surveyed floor and soffit planes. The side
// walls already live in Space's ordinary 8 m obstacle grid. Each incline
// is a single run so the plane extends linearly to the test endpoints.
function plane(s,p){
  const {a,b,start,end}=s.structure
  if(end==null)return start
  const v=sub(b,a)
  return start+(end-start)*dot(sub(p,a),v)/(dot(v,v)||1)
}
export function castMetro(sectors,p,y,q,z,r,limit){
  const x0=Math.min(p[0],q[0]),x1=Math.max(p[0],q[0])
  const z0=Math.min(p[1],q[1]),z1=Math.max(p[1],q[1])
  for(const d of sectors){
    if(!inside(d.origin,[x0-64,z0-64,x1+64,z1+64]))continue
    for(const s of d.underground){
      const b=s.box
      if(x0>b[2]||x1<b[0]||z0>b[3]||z1<b[1])continue
      const start=y-plane(s,p),end=z-plane(s,q)
      if(Math.abs(end-start)<1e-7)continue
      for(const level of [0,s.clearance??4]){
        const t=(level-start-Math.sign(end-start)*r)/(end-start)
        if(t<=0||t>=limit)continue
        const at=lerp(p,q,t)
        if(supportPoint(s,at)!=null)limit=t
      }
    }
  }
  return limit
}
