import {add,at,basis,dist,hash,lerp,normal,random,rect,roll,scale} from '../geo.js'
import {T} from '../surfaces.js'
import {placeCar} from '../streets.js'

// Use the uncut atlas parcel as a local frame. Each prop has a single
// owner even when the yard, gate and house occupy three different sectors.
// Stable salts keep placement independent of both clipping and near replay.
export function site(tile,g){
  const {centre,u,id}=g,v=normal(u),q=basis(centre,u),s=hash(id,tile.seed)
  return {...g,q,v,tile,s,m:tile.base,n:tile.near,side:roll(s,3)<.5?-1:1}
}

// The low edge is embedded in the slope. Do not stamp a level rectangle
// across the yard or through the road profile.
export function plinth(g,x,z,w,d,h,c,t=T.concrete){
  const {tile,q,m,u}=g,p=q(x,z)
  if(!tile.owns(p))return
  const samples=rect(p,u,w,d).map(a=>tile.h(a))
  const low=Math.min(...samples)-.12,y=Math.max(...samples)+h
  m.box(p,low,w,y-low,d,c,t,u)
  tile.obstacle(p,u,w,d,low,y-low)
  return {p,y}
}

export function supply(g,key,x,z,kind,name,tone=0x9e7146){
  const {tile,q,u,v,id,n}=g,p=q(x,z)
  if(!tile.owns(p))return
  const y=tile.h(p)
  tile.prop('box',p,u,y,tone)
  tile.shadows.push([p,.7,.57,Math.atan2(u[1],u[0])])
  n.box(p,y+.646,.17,.035,.68,0x524538,T.metal,u)
  tile.obstacle(p,u,.84,.67,y-.075,.725)
  tile.loot(id+'/'+key,add(p,v,-.46),y+.38,kind,name)
}

export function parked(g,key,x,z,axis=g.v,drivable=false,model){
  const p=g.q(x,z),id=g.id+'/'+key
  if(g.tile.owns(p))placeCar(g.tile,p,axis,id,random(hash(id,g.tile.seed)),drivable,model)
}

// Walk the fence by equal bays rather than sampling the two end elevations
// once. A missing bay stays open for the player as well as the renderer.
export function fence(g,a,b,wire=false,missing=-1){
  const {tile,m,n}=g,count=Math.ceil(dist(a,b)/3.65)
  const c=wire?0x525954:0x826346,t=wire?T.metal:T.wood,h=wire?1.91:1.15
  let p=a
  for(let i=0;i<=count;i++){
    const y=tile.h(p)
    if(tile.owns(p))m.pole(p,y-.08,h+.16,wire?.051:.079,c,t,4)
    if(i===count)break
    const r=lerp(a,b,(i+1)/count)
    if(i!==missing&&tile.owns(lerp(p,r,.5))){
      const z=tile.h(r)
      if(wire){
        // A metre of UV for a metre of diamond mesh. Construction
        // hoardings and salvaged sheet cover some of the lower bays.
        const span=dist(p,r),salt=hash(p.join(),g.s)
        const cover=g.kind==='works'&&roll(salt,5)<.74?1.62:
          g.kind==='salvage'&&roll(salt,6)<.56?.75+.44*roll(salt,7):0
        if(cover){
          const works=g.kind==='works',shade=works?0x397078:0x94614b
          m.quad(at(p,y),at(r,z),at(r,z+cover),at(p,y+cover),
            scale(shade,.72+.42*roll(salt,8)),works?T.seam:T.rust,span/2,cover)
          n.beam(at(p,y+cover),at(r,z+cover),.03,c,t,4)
        }
        m.quad(at(p,y+cover),at(r,z+cover),at(r,z+h),at(p,y+h),0x7f8583,T.chainLink,span,h-cover)
        m.beam(at(p,y+h),at(r,z+h),.037,c,t,4)
        m.beam(at(p,y+.11),at(r,z+.11),.029,c,t,4)
        if(i===0||i===count-1||i===missing+1)n.beam(at(p,y+.15),at(r,z+h-.1),.026,c,t,4)
      }else for(const k of [.44,.91])m.beam(at(p,y+k),at(r,z+k),.063,c,t,4)
      tile.solid(p,r,Math.min(y,z)-.06,h+Math.abs(z-y)+.1,null,.07)
    }
    p=r
  }
}

export function placard(g,x,z,text,c=0x345551){
  const {tile,m,q,u}=g,p=q(x,z)
  if(!tile.owns(p))return
  const y=tile.h(p)
  for(const s of [-1,1]){
    const post=q(x+s*1.12,z),low=tile.h(post)-.1
    m.box(post,low,.096,y+2.05-low,.12,0x665544,T.rust,u)
  }
  m.box(p,y+1.11,3.06,1.05,.125,c,T.enamel,u,true)
  tile.label(q(x,z-.074),u,y+1.22,2.89,.79,text,c)
  tile.solid(q(x-1.54,z),q(x+1.54,z),y-.17,2.33,null,.07)
}
