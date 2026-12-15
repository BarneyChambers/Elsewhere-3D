import {T} from './mesh.js'
import {add,area,at,basis,centroid,contains,dist2,dot,normal,rect,segDist2,sub,unit} from './geo.js'

const cache=new WeakMap()
const trim=0xa9b4b9,steel=0x525f68,glass=0x416b7a
export const roofDeck=0x75838a

// The near building and the aerial silhouette use the same roof plan. Lay
// the barrel vaults and plant on one grid for the whole terminal, even when
// the two ends of the concourse are in different streaming regions.
export function terminalPlan(f){
  if(cache.has(f))return cache.get(f)
  const ring=f.p.filter((p,i,a)=>segDist2(p,a.at(i-1),a[(i+1)%a.length])>.001)
  if(area(ring)<0)ring.reverse()
  const origin=ring[0],axis=unit(sub(ring[1],origin)),v=normal(axis)
  const X=ring.map(p=>dot(sub(p,origin),axis)),Z=ring.map(p=>dot(sub(p,origin),v))
  const x0=Math.min(...X),z0=Math.min(...Z),w=Math.max(...X)-x0,d=Math.max(...Z)-z0
  const nx=Math.max(1,Math.floor((w-3)/41)),nz=Math.max(1,Math.floor((d-3)/24))
  const dx=(w-3)/nx,dz=(d-3)/nz,c=centroid(f.p),roof=[],q=basis(origin,axis)
  const plan={ring,axis,roof}
  cache.set(f,plan)
  if(dx<21||dz<13)return plan
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    const p=q(x0+1.5+(i+.5)*dx,z0+1.5+(j+.5)*dz)
    if(!rect(p,axis,dx-.3,dz-.3).every(t=>contains(t,ring)))continue
    // Leave the control tower shaft and its service access clear.
    if(dist2(c,p)<18**2)continue
    const centre=Math.abs(i+.5-nx*.5)/nx
    if(j%3===0||centre<.13){
      const depth=dz-.42,rise=centre<.13?5.38:3.19,sections=[]
      for(let k=0;k<=8;k++){
        const t=k/4-1,mid=add(p,axis,t*(dx-.41)*.5)
        sections.push({a:add(mid,v,-depth*.5),b:add(mid,v,depth*.5),h:.49+rise*(1-t*t)})
      }
      roof.push({p,sections,depth})
    }else if((i+j)%4===1){
      roof.push({p,service:true})
    }else roof.push({p})
  }
  return plan
}

export function terminalCover(tile,plan,y){
  const m=tile.base,n=tile.near,{axis}=plan
  for(const part of plan.roof){
    const {p,sections,depth}=part
    if(!tile.owns(p))continue
    const q=basis(p,axis)
    if(sections){
      for(let j=1;j<sections.length;j++){
        const a=sections[j-1],b=sections[j],skylight=j===4||j===5
        m.quad(at(a.a,y+a.h),at(a.b,y+a.h),at(b.b,y+b.h),at(b.a,y+b.h),
          skylight?glass:trim,skylight?T.glass:T.seam,depth*.5,2.2)
        if(j===3||j===5)m.beam(at(b.a,y+b.h),at(b.b,y+b.h),.131,steel,T.metal,4)
        for(const edge of ['a','b']){
          m.quad(at(a[edge],y),at(b[edge],y),at(b[edge],y+b.h),at(a[edge],y+a.h),glass,T.curtain,1.6,1)
          n.beam(at(a[edge],y+a.h),at(b[edge],y+b.h),.12,steel,T.metal,4)
        }
      }
      for(const j of [0,8])m.wall(sections[j].a,sections[j].b,y,.5,steel,T.metal)
      m.box(p,y-.68,8.4,.43,depth,steel,T.metal,axis,true)
      for(const s of [-1,1])m.box(q(s*3.82,0),y-.74,.24,.092,depth,0xffe7bb,T.light,axis,true)
    }else if(part.service){
      m.box(p,y,18.4,.47,9.3,steel,T.metal,axis)
      for(const s of [-1,1]){
        const a=q(s*4.6,0)
        m.box(a,y+.46,8.4,2.6,6.1,0x949fa2,T.louver,axis)
        m.box(a,y+3,8.69,.32,6.37,trim,T.metal,axis)
        for(const k of [-1,1])m.pole(q(s*4.6+k*1.94,0),y+3.3,.18,1.64,steel,T.metal,10)
      }
    }else{
      m.box(p,y,20,.87,8.3,steel,T.metal,axis)
      m.box(p,y+.86,18.9,.42,7.2,glass,T.glass,axis)
      for(let j=-4;j<=4;j++)m.box(q(j*2.31,0),y+1.27,.14,.092,7.24,trim,T.metal,axis)
      m.box(p,y-.48,20,.41,8.36,trim,T.metal,axis,true)
      for(const s of [-1,1])m.box(q(0,3.8*s),y-.59,18,.16,.21,0xffe7bb,T.light,axis,true)
    }
  }
}
