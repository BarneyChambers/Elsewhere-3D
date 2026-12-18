import {add,normal,at,dir,scale,TAU,hash,random,clamp} from './geo.js'
import {T,norm,plus,faceNormal} from './mesh.js'
import {runoutClasts} from '../Elsewhere/src/mass-movement.js'

// A broken slab has one dominant bedding plane, a few fractured faces and
// scree that follows the same grain. All stones share the sector's draw call.
export function slab(m,p,y,r,axis,s,h,c,small,bed){
  const center=m.origin,v=normal(axis),steps=small?5:7
  const aspect=r(.55,.94),cut=r(.53,.86),skew=r(-.27,.27)
  const tilt=r(-.3,.34),slope=r(-.23,.26),phase=r(.12,1.16)
  const rings=[[],[],[]]
  const sample=(x,z,level)=>{
    const q=add(add(p,axis,(x+skew*level)*s),v,z*s*aspect)
    // Bury the open base at every downhill corner, including a footprint
    // straddling two height grids. Keep the crest and collision datum fixed.
    const low=level<0&&bed?Math.min(y+h*level,bed(q)-.09):y+h*level
    const point=at(q,low)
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
export function stoneProfile(r,size){
  const c=r.pick([0x6c6663,0x514f4d,0x776e60,0x656669,0x615d55])
  return {c,h:size*r(.37,1.08),axis:dir(r()*TAU)}
}
export function rock(tile,p,r,size){
  const y=tile.h(p),{c,h,axis}=stoneProfile(r,size)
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

const brokenRock={granite:0x8f8075,basalt:0x464144,limestone:0xb5a282,sandstone:0xb6754b,shale:0x625955}
// The owner is the sector containing the surveyed centre even if the
// fragments project over an edge. Space indexes the full collision disc.
export function buildRunout(tile){
  for(const s of tile.formations){
    if(!s.slide?.angular)continue
    for(const b of runoutClasts(s,tile.box)){
      const {p,radius,height,angle}=b
      if(!tile.owns(p))continue
      const r=random(hash(b.id,s.seed))
      const y=tile.h(p),direction=dir(angle)
      const colour=scale(brokenRock[b.rock],r(.78,1.14))
      const fine=radius<.44
      slab(fine?tile.near:tile.base,p,y,r,direction,radius,height,colour,fine,q=>tile.h(q))
      tile.shadows.push([p,radius*1.32,radius,angle])
      if(!fine){
        tile.solid(p,p,y-.1,height+.1,null,radius*.81)
        tile.solids.at(-1).clast=b.id
      }
    }
  }
}
