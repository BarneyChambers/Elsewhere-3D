import {add,normal,at,dir,scale,TAU,hash,random,clamp,roll} from './geo.js'
import {T,norm,plus,faceNormal} from './mesh.js'
import {bunchGrass} from './understory.js'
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
// A split crest over five buried corners. Share the rim vertices within
// each chip, including in the layout-only pass. Small pieces have no
// collision proxy and never enter the distant crown survey.
const rim=[[1,.14],[.28,.86],[-.79,.57],[-.94,-.51],[.57,-.78]]
export function looseStone(tile,p,u,radius,r,tint){
  const m=tile.near,v=normal(u),y=tile.h(p),start=m.n
  const rise=radius*r(.32,.72),aspect=r(.61,1.06)
  for(const [x,z] of rim){
    const a=add(add(p,u,x*radius),v,z*radius*aspect)
    const n=norm([u[0]*x+v[0]*z,.28,u[1]*x+v[1]*z])
    m.vertex(at(a,Math.min(tile.h(a)-.019,y-rise*.29)),n,x,0,T.stone,scale(tint,.68))
  }
  const peak=add(p,v,r(-.22,.22)*radius)
  for(const side of [1,-1]){
    const a=add(peak,u,r(.18,.51)*radius*side)
    m.vertex(at(a,y+rise*(side===1?1:.74)),norm([side*u[0]*.31,1,side*u[1]*.31]),0,1,T.stone,tint)
  }
  const a=start,b=a+1,c=a+2,d=a+3,e=a+4,f=a+5,g=a+6
  m.indices.push(a,f,b,b,f,g,b,g,c,c,g,d,d,g,e,e,g,f,e,f,a)
}

const iron=[0x8c6552,0x735242,0xa28067,0x64534e],shale=[0x716967,0x666364,0x80796d,0x645852]
export function screePatch(tile,p,id,q){
  // Wash interiors and active sand stay clear. Collect fragments where
  // the mineral pavement breaks through, with gaps between exposures.
  const dry=tile.env.biome==='desert'||tile.env.biome==='dunes'
  const exposure=clamp(.16+q.stone*.84+(.53-q.patch)*.56)
  const density=((dry?.157:.084)+.69*exposure*exposure)*(1-.97*q.dune**2)*(1-.87*q.wash)
  const stone=roll(id,731)<density
  const mat=dry&&roll(id,736)<(.093+q.patch*.41)*(1-q.dune**2)*(1-q.wash)*(1-.7*q.stone)
  if(!stone&&!mat)return
  // Append after trees, forage and breakable props. Preserve their vertex
  // offsets and the shadow survey that determines forest-floor gaps.
  if(!tile.screeSites){
    tile.screeSites=[]
    const details=tile.exteriorDetails??=[]
    details.push(t=>{for(const site of t.screeSites)drawScree(t,site)})
  }
  tile.screeSites.push({p,id,dry,stone,mat})
}
function drawScree(tile,{p,id,dry,stone,mat}){
  if(mat){
    const rand=random(id^342741)
    const q=stone?add(p,dir(rand(0,TAU)),.31):p
    bunchGrass(tile,q,.24+.56*rand()**1.37,rand)
  }
  if(!stone)return
  const r=random(id^488791),angle=r(0,TAU),u=dir(angle)
  const tint=r.pick(dry?iron:shale),radius=.084+.32*r()**1.7
  looseStone(tile,p,u,radius,r,tint)
  const n=r.int(1,4)
  for(let i=0;i<n;i++){
    const axis=dir(angle+i*2.4+r(-.64,.64))
    const a=add(p,axis,radius+r(.09,.43))
    if(tile.owns(a))looseStone(tile,a,axis,r(.042,.14),r,scale(tint,r(.73,1.29)))
  }
  if(radius>.14)tile.shadows.push([p,radius*1.54,radius*1.17,angle])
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
