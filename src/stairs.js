import {add,sub,dot,dist,unit,normal,rect,inShape,area,clamp,at,centroid,hash} from './geo.js'
import {T} from './mesh.js'

import {local,onStair,inWell} from './stair-frame.js'
import {ceilingHoles,galleryFloor,galleryStructure} from './gallery.js'
import {layFloor} from './room-style.js'
import {walkingGrid} from './floor-space.js'
import {dressStair,stairGuard} from './aat-stairs.js'

export {local,onStair,inWell}
export function wellOpening(s){
  return rect(onStair(s,s.length*.5,0),s.u,s.length+.026,2*s.half+.028)
}
export {reserved} from './stair-frame.js'
function fits(s,f,e){
  const [dx,dz]=local(s,e.p)
  if(dx> -1.897&&dx<s.length+1.74&&Math.abs(dz)<s.half+1.59)return false
  // Reject concave cuts and courtyard edges, even if all four corners fit.
  const a=-1.755,b=s.length+.225,w=s.half+.257
  if(![a,0,b].every(x=>[-w,w].every(z=>inShape(onStair(s,x,z),f))))return false
  for(const ring of [f.p,...(f.holes||[])]){
    for(let i=0;i<ring.length;i++){
      const [x,z]=local(s,ring[i]),[xx,zz]=local(s,ring[(i+1)%ring.length])
      if(Math.max(x,xx)<=a||Math.min(x,xx)>=b||Math.max(z,zz)<=-w||Math.min(z,zz)>=w)continue
      const test=[-(zz-z),xx-x]
      const mid=(a+b)*.5
      if(Math.abs((x-mid)*test[0]+z*test[1])<=.5*(b-a)*Math.abs(test[0])+w*Math.abs(test[1]))return false
    }
  }
  return true
}
export function fitStairs(f,e,y,levels,rise,seed,hall=null){
  return dressStair(fitWell(f,e,y,levels,rise,seed,hall),f)
}
function fitWell(f,e,y,levels,rise,seed,hall){
  if(!Number.isInteger(levels)||levels<2||rise<2.98||rise>(hall?8.2:4.28)||Math.abs(area(f.p))<39)return null
  const steps=Math.ceil(rise/.387)
  const ceiling=hall?Math.max(2.92,rise-.265):2.92
  const s={id:f.id,y,levels,rise,seed,steps,ceiling,half:1.383,run:steps*.263}
  s.length=s.run+1.42
  const offer=(p,u)=>{
    s.p=p;s.u=u;s.v=normal(u)
    if(!fits(s,f,e))return false
    if(f.wing)for(let d=0;d<f.wing.depth;d+=.27){
      if(inWell(s,add(e.p,e.out,-d),.92))return false
    }
    // A stair that fills the short wing of an L can leave its lobby on
    // the wrong side of the flight. Reject that orientation while fitting.
    return walkingGrid({...f,stairs:s},add(e.p,e.out,-.87)).walk([])
  }
  const u=e.out.map(v=>-v),v=normal(u)
  const depth=Math.max(...f.p.map(p=>dot(sub(p,e.p),u)))
  const far=depth-s.length-.343
  // Prefer a direct sightline from the threshold on a floor with wings.
  // Regular footprints can also run a flight along a side or rear wall.
  const style=hall?0:hash(f.id+'/staircase',seed)%5
  const offsets=style===1?[2.413,.692,-2.413,-.692,0]:style===2?[-2.413,2.413,-.692,.692,0]:[-.692,.692,-2.413,2.413,0]
  if(hall&&e.w>17)offsets.unshift(.37*e.w,-.37*e.w)
  const straight=()=>{
    for(const lateral of offsets){
      for(const x of [far,Math.min(far,4.416),2.889]){
        if(x>2.3&&offer(add(add(e.p,u,x),v,lateral),u))return true
      }
    }
  }
  const direct=style<3||f.p.length>4
  if(direct&&straight())return s
  // Recesses, L-shaped houses, long shops and buildings with courtyards.
  const ps=f.p,sign=area(ps)>0?1:-1
  for(let k=0;k<ps.length;k++){
    const i=(k+(style===3?1:style===4?2:0))%ps.length
    const a=ps[i],b=ps[(i+1)%ps.length],len=dist(a,b)
    if(len<s.length+2.11)continue
    const along=unit(sub(b,a)),inside=normal(along).map(x=>sign*x)
    for(const t of [1,-1]){
      const axis=along.map(x=>x*t),wall=t>0?a:b
      for(const q of [len-s.length-.34,2.1,(len-s.length+1.8)/2]){
        if(offer(add(add(wall,axis,q),inside,s.half+.372),axis))return s
      }
    }
  }
  if(!direct&&straight())return s
  const p=centroid(f.p)
  for(const axis of [u,v,u.map(a=>-a),v.map(a=>-a)]){
    if(offer(add(p,axis,-1.083),axis))return s
  }
  return null
}
export function stairBarriers(tile,s){
  const p=(x,z)=>onStair(s,x,z)
  const block=(a,b,y=s.y,h=s.rise*s.levels)=>tile.solid(a,b,y,h,null,.068)
  for(const side of [-s.half,s.half])block(p(0,side),p(s.length,side))
  block(p(s.length,s.half),p(s.length,-s.half))
  block(p(0,0),p(s.run,0))
  // No descent below ground level and no open drop above the last flight.
  block(p(0,-s.half),p(0,0),s.y,s.rise-.584)
  block(p(0,0),p(0,s.half),s.y+(s.levels-1)*s.rise,s.rise)
}
export function storey(s,ref){
  return Number.isFinite(ref)?clamp(Math.round((ref-s.y)/s.rise),0,s.levels-1):0
}
export function stairHeight(s,p,ref,stepped=false){
  const [x,z]=local(s,p)
  if(x<0||x>s.length||Math.abs(z)>s.half)return s.y+storey(s,ref)*s.rise
  let t=Math.min(x/s.run,1)
  if(stepped)t=Math.min(s.steps,Math.floor(t*s.steps)+(z>=0?1:0))/s.steps
  const fraction=z>=0?t*.5:1-t*.5
  // At a half-landing the two adjacent flights are equally far from
  // a whole-floor reference. Resolve the tie by side, independently of
  // rounding after subtracting the world altitude.
  const target=((ref??s.y)-s.y)/s.rise-fraction
  const start=clamp(Math.round(target+(z>=0?1:-1)*1e-9),0,s.levels-2)
  return s.y+(start+fraction)*s.rise
}
// A ceiling changes height at the lip of the opening. Constraining the
// endpoint alone misses the slab between a high lens and a lower subject.
export function stairCamera(s,p,y,q,dy,ref,limit=1){
  if(!s||!inWell(s,p,2.19))return limit
  const n=Math.max(5,Math.ceil(dist(p,q)*limit/.089))
  const ceiling=s.ceiling||2.92,top=s.y+s.rise*(s.levels-1)+ceiling
  let h=ref,t=0
  for(let i=1;i<=n;i++){
    const k=i*limit/n
    const a=[p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k]
    const inside=inWell(s,a)
    h=stairHeight(s,a,h)
    const lens=y+k*dy,roof=inside?Math.min(top,h+s.rise-.239):h+ceiling
    if(lens>roof-.163||lens<h+.236)return Math.max(.02,t)
    t=k
  }
  return limit
}
export function stairMesh(m,room){
  const s=room.stairs,level=room.level||0,y=room.y,top=level===s.levels-1
  const paint=room.store?0xb7c4c2:0xb7a687
  const iron=0x323a39,rail=0x594330,edge=0xbd9a61
  const p=(x,z)=>onStair(s,x,z),pt=(x,z,h)=>at(p(x,z),y+h)
  const wall=(x,z,X,Z,h,c)=>m.wall(p(x,z),p(X,Z),y,h,c,T.paperwall)
  const W=s.half,L=s.length,R=s.run,ceiling=s.ceiling||2.92
  for(const side of [-W,W]){
    wall(0,side,L,side,s.rise,paint)
    m.wall(p(0,side-.006*Math.sign(side)),p(L,side-.006*Math.sign(side)),y,.802,0x526662,T.wood)
  }
  wall(L,-W,L,W,s.rise,paint)
  if(!level)wall(0,-W,0,0,s.rise-.32,0x59635d)
  if(top)wall(0,0,0,W,ceiling-.005,paint)
  if(level){
    layFloor(m,room,[...galleryFloor(room),wellOpening(s)])
    if(room.gallery?.deck)galleryStructure(m,room)

    m.poly(room.p,y+ceiling,0xc7c5b9,T.ceiling,[...ceilingHoles(room),...(top?[]:[wellOpening(s)])])
    if(top)m.flat(p(L/2,0),s.u,y+ceiling-.007,L,2*W,paint,T.ceiling)
    for(let i=0;i<4;i++){
      const hole=wellOpening(s)
      m.wall(hole[i],hole[(i+1)%4],y+ceiling-s.rise,s.rise-ceiling,iron,T.concrete)
    }
  }
  if(top)return
  const tread=s.run/s.steps,riser=s.rise*.5/s.steps
  const lamp=p(L-.057,0)
  m.box(lamp,y+s.rise-.133,.109,.301,.547,iron,T.metal,s.u,true)
  m.box(p(L-.126,0),y+s.rise-.109,.032,.24,.483,0xffd29a,T.light,s.u,true)
  m.box(p((L+R)*.5,0),y+s.rise*.5-.167,L-R,.167,2*W,0x79624c,T.boards,s.u,true)
  for(const side of [-1,1]){
    const up=side===1,z=side*W*.5
    for(let i=0;i<s.steps;i++){
      const a=i*tread,h=(up?i+1:s.steps*2-i)*riser
      const line=up?a:a+tread
      const mat=room.store?T.slab:T.boards
      m.flat(p(a+tread*.5,z),s.u,y+h,tread+.002,W,room.store?0x908878:0x896848,mat)
      m.wall(p(line,z-W*.5),p(line,z+W*.5),y+h-riser,riser,0x5d5145,T.wood)
      m.flat(p(line+side*.022,z),s.u,y+h+.002,.043,W,edge,T.metal)
      if(!s.railing&&!(i%2)){
        m.pole(p(a+tread*.5,side*.072),y+h-.042,.913,.022,iron,T.metal,5)
      }
    }
    const h=up?0:s.rise,mid=s.rise*.5
    if(!s.railing)for(const offset of [.076,W-.066]){
      m.beam(pt(.048,side*offset,h+.914),pt(R-.045,side*offset,mid+.914),.036,rail,T.wood,7,.036,true)
    }
    for(const offset of [.028,W-.012]){
      m.beam(pt(0,side*offset,h-.061),pt(R,side*offset,mid-.061),.116,iron,T.wood,4)
    }
    m.quad(pt(0,z-W*.5,h-.143),pt(0,z+W*.5,h-.143),pt(R,z+W*.5,mid-.143),pt(R,z-W*.5,mid-.143),paint,T.paperwall,1,1.7)
  }
  if(s.railing)stairGuard(m,s,y)
}

