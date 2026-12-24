import {add,at,basis,rect,scale} from './geo.js'
import {T} from './surfaces.js'
import {pitches,ridgeSet} from './shire-roof-form.js'

// The mouths are hollow even in the middle-distance pass. Sink the soot
// beneath each lip so a slant view picks up the interior terracotta too.
function pot(tile,p,crown,{height,c}){
  const m=tile.base,n=tile.near,y=crown+height
  m.pole(p,crown-.009,height+.009,.13,c,T.slab,8,.103,false)
  n.pole(p,crown,.072,.145,scale(c,.89),T.slab,8,.138,false)
  n.pole(p,y-.117,.041,.119,scale(c,.88),T.slab,8,.115,false)
  n.pole(p,y-.058,.058,.115,scale(c,1.09),T.slab,8,.129,false)
  const black=0x281e17
  const centre=m.vertex(at(p,y-.083),[0,1,0],0,0,T.solid,black)
  const top=[],hole=[]
  for(let i=0;i<8;i++){
    const t=i*Math.PI*.25,u=[Math.cos(t),Math.sin(t)]
    const ring=(batch,r,colour)=>batch.vertex(at(add(p,u,r),y),[0,1,0],u[0],u[1],T.slab,colour)
    top.push(ring(n,.129,scale(c,1.08)))
    hole.push(ring(n,.084,scale(c,.84)))
    const k=m.vertex(at(add(p,u,.108),y-.083),[0,1,0],u[0],u[1],T.solid,black)
    if(i)m.indices.push(centre,k,k-1)
  }
  m.indices.push(centre,centre+1,centre+8)
  for(let i=0;i<8;i++){
    const j=(i+1)%8
    n.indices.push(top[i],hole[i],hole[j],hole[j],top[j],top[i])
  }
}

// The apron turns up the brickwork and follows each roof pitch over
// the ridge. Its low edge sits outside the corbel at the foot of the flue.
function apron(n,form,{xs,bands},s,y){
  const q=basis(s.p,form.u),ink=0x606361
  const w=.016+.5*(s.cross?s.depth:s.width),d=.016+.5*(s.cross?s.width:s.depth)
  const height=z=>{
    for(let i=1;i<bands.length;i++)if(z>=bands[i][0]){
      const [a,h]=bands[i-1],[b,k]=bands[i]
      return h+(k-h)*(z-a)/(b-a)
    }
    return form.rise
  }
  const reed=form.cover==='thatch',set=ridgeSet(xs,s.x)
  // Dress a lead skirt down over the first sound course. Its upper
  // edge is level on the brick, while the hem follows the settled reed.
  const e=d+(reed?.173:.138),end=w+.109
  for(const side of pitches){
    const level=(x,z,h)=>at(q(x,side*z),y+set+h)
    const pt=(x,z,h)=>at(q(x,side*z),y+ridgeSet(xs,s.x+x)+height(z)+h)
    const rise=height(d)+.198,hem=reed?.094:.041
    n.quad(pt(-w,d,-.114),pt(w,d,-.114),level(w,d,rise),level(-w,d,rise),ink,T.metal)
    n.quad(level(-w,d,rise),level(w,d,rise),level(w,d+.018,rise-.028),
      level(-w,d+.018,rise-.028),0x838988,T.metal)
    n.quad(pt(-end,e,hem),pt(end,e,hem),pt(w,d,.118),pt(-w,d,.118),0x757975,T.metal)
    n.quad(pt(-end,e,hem),pt(end,e,hem),pt(end,e+.007,-.022),pt(-end,e+.007,-.022),0x484b48,T.metal)
    // Separate soakers are chased into the horizontal mortar beds
    // instead of a painted diagonal line up the side of the stack.
    const count=Math.max(2,Math.ceil(d/.242))
    for(const sign of pitches){
      const x=sign*w,lip=sign*end
      for(let i=0;i<count;i++){
        const a=i*d/count,b=(i+1)*d/count,h=height(a)+.163
        n.quad(pt(x,a,-.092),pt(x,b,-.092),level(x,b,h),level(x,a,h),
          i%2?0x535958:ink,T.metal)
        n.quad(pt(x,a,.118),pt(x,b,.118),pt(lip,b,hem),pt(lip,a,hem),0x707570,T.metal)
      }
      n.tri(pt(x,d,.118),pt(lip,d,hem),pt(lip,e,hem),0x757975,T.metal)
    }
  }
}

export function drawFlues(tile,shire,grid,y,reserve){
  const {base:m,near:n}=tile,{form,flues}=shire
  for(const s of flues){
    const {p,u,width:w,depth:d,stone,c,crown,pots}=s
    const top=y+crown
    const bed=y+Math.max(.13,form.rise-1.18)
    const skin=stone?T.limestone:T.brick
    const cap=stone?scale(c,1.16):0xa39780
    reserve(p,u,w+.224,d+.224)
    m.box(p,bed,w,top-bed-.08,d,c,skin,u)
    apron(n,form,grid,s,y)
    // A wider course under the crown, a recessed shadow and a projecting
    // drip edge make the cap legible from the lane below the cottage.
    n.box(p,top-.394,w+.056,.092,d+.056,scale(c,.82),skin,u,true)
    n.box(p,top-.291,w+.101,.124,d+.101,scale(c,1.06),skin,u,true)
    n.box(p,top-.185,w+.115,.046,d+.115,scale(c,.55),T.slab,u)
    m.box(p,top-.144,w+.187,.144,d+.187,cap,T.slab,u,true)
    for(const t of pots)pot(tile,add(p,u,t.offset),top,t)
  }
}

export function flueSkyline(shire,put,indices){
  for(const {p,u,width:w,depth:d,c,crown,pots} of shire.flues){
    const ring=(width,depth,h,paint)=>rect(p,u,width,depth).map(q=>put(q,h,paint,78))
    const wall=(a,b)=>{
      for(let i=0;i<4;i++){
        const j=(i+1)%4
        indices.push(a[i],a[j],b[j],b[j],b[i],a[i])
      }
    }
    const base=ring(w,d,shire.form.rise-1.18,c)
    const top=ring(w+.147,d+.147,crown,scale(c,1.14))
    wall(base,top)
    const tips=ring(w-.246,.226,crown+Math.max(...pots.map(t=>t.height)),pots[0].c)
    wall(top,tips)
    indices.push(tips[0],tips[2],tips[1],tips[0],tips[3],tips[2])
  }
}
