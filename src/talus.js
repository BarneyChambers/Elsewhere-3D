import {add,normal,at,dir,scale,TAU,hash,random,clamp} from './geo.js'
import {T,norm,plus,faceNormal} from './mesh.js'

// A broken slab has one dominant bedding plane, a few fractured faces and
// scree that follows the same grain. All stones share the sector's draw call.
export function slab(m,p,y,r,axis,s,h,c,small){
  const center=m.origin,v=normal(axis),steps=small?5:7
  const aspect=r(.55,.94),cut=r(.53,.86),skew=r(-.27,.27)
  const tilt=r(-.3,.34),slope=r(-.23,.26),phase=r(.12,1.16)
  const rings=[[],[],[]]
  const sample=(x,z,level)=>{
    const q=add(add(p,axis,(x+skew*level)*s),v,z*s*aspect)
    const point=at(q,y+h*level)
    return {point,n:norm([q[0]-p[0],(level-.27)*s*1.58,q[1]-p[1]]),level}
  }
  for(let i=0;i<steps;i++){
    const a=i*TAU/steps+phase+r(-.18,.18)
    const x=Math.cos(a)*r(.78,1.12),z=Math.sin(a)*r(.75,1.09)
    const top=clamp(1+tilt*x+slope*z,.57,1.21)
    rings[0].push(sample(x*1.1,z*1.1,-.69))
    rings[1].push(sample(x,z,top*r(.19,.72)))
    rings[2].push(sample(x*cut*r(.58,1.06),z*cut*r(.67,1.02),top+r(-.13,.02)))
  }
  function triangle(a,b,d){
    const n=faceNormal(a.point,b.point,d.point)
    const tint=scale(c,r(.92,1.055))
    for(const t of [a,b,d]){
      const q=t.point
      const u=(q[0]-center[0])*axis[0]+(q[2]-center[1])*axis[1]
      const k=m.vertex(q,norm(plus(n,t.n,.43)),u/s,t.level,T.stone,tint)
      m.indices.push(k)
    }
  }
  const crest=sample(r(-.16,.16),r(-.18,.18),r(.92,1.095))
  for(let i=0;i<steps;i++){
    const j=(i+1)%steps
    for(let b=0;b<2;b++){
      const a=rings[b],u=rings[b+1]
      triangle(a[i],u[i],u[j]);triangle(a[i],u[j],a[j])
    }
    triangle(rings[2][i],crest,rings[2][j])
  }
}
export function rock(tile,p,r,size){
  const y=tile.h(p),c=r.pick([0x6c6663,0x514f4d,0x776e60,0x656669,0x615d55])
  const h=size*r(.37,1.08),axis=dir(r()*TAU)
  // Keep additional variation independent of the distribution of objects
  // around a breakwater and of the shape of neighbouring boulders.
  const rand=random(hash(p.join('/'),tile.seed))
  slab(tile.base,p,y,rand,axis,size,h,c,size<.37)
  tile.shadows.push([p,size*1.35,size*1.17,Math.atan2(axis[1],axis[0])])
  if(size>.43)tile.solid(p,p,y,h,null,size*.77)
  if(size>.73){
    const a=rand(0,TAU),count=Math.floor(rand(2,6))
    for(let i=0;i<count;i++){
      const stone=rand(.064,.29)*size
      const q=add(p,dir(a+rand(-1.12,1.12)),size*rand(.8,1.47))
      const b=tile.h(q)
      slab(tile.near,q,b,rand,axis,stone,stone*rand(.3,.76),scale(c,rand(.85,1.27)),true)
      if(stone>.15)tile.shadows.push([q,stone*1.4,stone*1.4,0])
    }
  }
}

