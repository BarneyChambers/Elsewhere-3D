import {at,basis,scale} from './geo.js'
import {T} from './surfaces.js'
import {brickOutline,shopSite,shopStack} from './russian-flues.js'

const brick=[0x924d39,0x784738,0x9c5c47],white=0xd9cdb1,metal=0x3c484c
const soot=0x231f1c,iron=0x3c3732,cap=0x89867e
const sides=[-1,1]

// The atlas outlet lies at the centre of the largest pitch. An occupied
// house can also have a hearth, with its own offset and reserved footprint.
function outlet({p,width:w,height,code}){
  const washed=(code>>>8)%4===0,c=washed?white:brick[(code>>>4)%3]
  return {p,w,d:w,height,c,washed,lip:washed?brick[code%3]:scale(c,1.22)}
}

export function stoveOutlet(tile,plan,y,site){
  const {u}=plan,m=tile.base,n=tile.near
  const {p,w,height,c,washed,lip}=outlet(site)
  const ridge=y+plan.rise,top=ridge+height
  m.box(p,y-.08,w,plan.rise+height-.016,w,c,washed?T.limewash:T.brick,u)
  m.box(p,top-.108,w+.182,.143,w+.182,lip,T.slab,u,true)
  n.box(p,ridge-.379,w+.088,.427,w+.088,metal,T.metal,u)
  n.box(p,top-.244,w+.081,.101,w+.081,lip,T.brick,u)
  n.box(p,top+.035,w*.73,.019,w*.73,soot,T.dark,u)
}

// A folded metal hood stands over the existing hearth. The ridge stays
// at the height of the tallest pot and all four legs land on the coping.
function hood({p,w,brick,height,pots}){
  const washed=pots.length!==1
  const peak=height+Math.max(...pots)+.096
  const trim=pots.length===2?0x385c50:metal
  return {p,w,d:.545,height,washed,c:washed?white:brick,brick,trim,peak,
    a:w*.5+.061,b:.329,h:peak-.167,ridge:w*(pots.length===3?.336:.519)}
}

export function stoveStack(tile,plan,y,site){
  const {u}=plan,m=tile.base,n=tile.near
  const {p,w,d,c,height,washed,brick,trim,a,b,h,peak,ridge}=hood(site)
  const foot=y+plan.rise,top=foot+height,q=basis(p,u)
  const pt=(x,z,t)=>at(q(x,z),foot+t)
  m.box(p,foot-.33,w,height+.33,d,c,washed?T.limewash:T.brick,u)
  m.box(p,top-.037,w+.132,.103,.668,washed?brick:cap,T.brick,u,true)
  n.box(p,foot-.254,w+.138,.327,.675,metal,T.metal,u)
  n.box(p,top-.248,w+.086,.084,.609,washed?brick:scale(c,1.17),T.brick,u)
  n.flat(p,u,top+.071,w-.143,.311,soot,T.dark)
  const left=pt(-ridge,0,peak),right=pt(ridge,0,peak)
  const underside=(x,z)=>pt(x,z,h+(peak-h)*Math.min((a-Math.abs(x))/(a-ridge),1-Math.abs(z)/b))
  for(const s of sides){
    const l=pt(-a,b*s,h),r=pt(a,b*s,h)
    m.quad(l,r,right,left,trim,T.seam,w/.74,.389)
    m.tri(pt(a*s,-b,h),pt(a*s,b,h),s<0?left:right,trim,T.seam)
    m.quad(pt(-a,b*s,h-.043),pt(a,b*s,h-.043),r,l,iron,T.metal)
    for(const i of sides){
      const x=i*(w*.5-.049),z=.239*s
      const base=height+.058
      m.quad(pt(x-.023,z,base),pt(x+.023,z,base),underside(x+.023,z),underside(x-.023,z),iron,T.metal)
      m.quad(pt(x,z-.023,base),pt(x,z+.023,base),underside(x,z+.023),underside(x,z-.023),iron,T.metal)
    }
  }
  n.beam(left,right,.019,trim,T.metal,5)
}

// Ten points capture the entire hooded profile. The lower course of
// each stack starts inside the roof so a steep return cannot show sky.
function silhouette(plan,stack,put,indices){
  const {p,w,d,c,peak,trim,ridge}=stack
  const q=basis(p,plan.u),h=plan.rise
  const y=stack.h??stack.height+.035
  const a=stack.a??w*.5+.091,b=stack.b??d*.5+.091
  const lower=[],upper=[]
  for(const [x,z] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    lower.push(put(q(x*w*.5,z*d*.5),stack.h?h-.33:-.08,c))
    upper.push(put(q(x*a,z*b),h+y,peak?c:stack.lip))
  }
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    indices.push(lower[i],lower[j],upper[j],upper[j],upper[i],lower[i])
  }
  const [l,r,s,t]=upper
  if(peak){
    const left=put(q(-ridge,0),h+peak,trim),right=put(q(ridge,0),h+peak,trim)
    indices.push(l,r,right,l,right,left,s,t,left,s,left,right,t,l,left,r,s,right)
  }else indices.push(l,r,s,s,t,l)
}

export function stoveOutline(plan,centre,chimney,put,indices){
  if(centre)silhouette(plan,outlet(centre),put,indices)
  if(chimney)silhouette(plan,hood(chimney),put,indices)
}

// In town the mapped outlet and the offset household stack can coexist.
// A shop retains its central outlet even when there is no domestic loft.
export function masonryOutline(plan,centre,chimney,put,indices,farOrigin){
  if(centre&&plan.finish.outlet===shopStack)brickOutline(plan,shopSite(centre),put,indices,farOrigin)
  else if(centre){
    const {p,width:w,height}=centre,c=0x8e5b47
    silhouette(plan,{p,w,d:w,height,c,lip:scale(c,1.21)},put,indices)
  }
  if(chimney)brickOutline(plan,chimney,put,indices,farOrigin)
}
