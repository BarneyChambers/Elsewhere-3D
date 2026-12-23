import {add,at,sub,unit,normal,clamp,hash,scale,rect,TAU,lerp} from './geo.js'
import {T} from './mesh.js'

const limestone=0xc6b99f,shade=0x877866,light=0xdfd0ad
const slate=0x3b464c,patina=0x426a61,gold=0xc39853,ink=0x262828

function pyramid(m,p,u,y,height,r,top,tone){
  const a=rect(p,u,r*2,r*2),b=rect(p,u,top*2,top*2)
  for(let i=0;i<4;i++){
    const next=(i+1)%4
    m.quad(at(a[i],y),at(a[next],y),at(b[next],y+height),at(b[i],y+height),tone,T.seam,r*1.28,height/2)
    m.beam(at(a[i],y),at(b[i],y+height),.045,scale(tone,1.36),T.metal,4)
  }
}

// A weathered, stopped clock. The same hands and missing marks appear
// on all four sides. Discs and hands are part of the static tile.
function clock(m,q,y,r,seed){
  const pt=(d,a=0,x=0)=>at(q(Math.sin(a)*x*r,d),y+Math.cos(a)*x*r)
  for(const [d,w,c] of [[.024,1.13,shade],[.085,1.04,gold],[.126,.947,ink],[.153,.87,light]])
    m.beam(pt(d),pt(d+.047),r*w,c,T.solid,20,r*w,true)
  for(let i=0;i<12;i++){
    if(i===seed%12)continue
    const a=i*TAU/12
    m.beam(pt(.219,a,.64),pt(.219,a,.816),r*(i%3?.034:.052),ink,T.solid,4)
  }
  for(const [a,x] of [[(seed%59)*TAU/60,.76],[((seed>>>12)%12)*TAU/12,.5]])
    m.beam(pt(.234,a,-.104),pt(.234,a,x),r*.051,ink,T.solid,5)
  m.beam(pt(.24),pt(.3),r*.107,gold,T.metal,9,r*.076,true)
}

function belfry(tile,plan,y,seed){
  const {p,u,r,shoulder,apex,scale:k,cross}=plan
  const m=tile.base,n=tile.near,top=y+shoulder,h=apex-shoulder
  const tier=(level,w,height,c,t=T.slab)=>m.box(p,level,r*2*w,height,r*2*w,c,t,u,true)
  tier(y-.21,1,shoulder+.21,0x957f6b,T.brick)
  for(const dy of [-5.88,-3.09,-.48]){
    const z=top+dy*k
    tier(z,1.05,.19*k,limestone)
    tier(z+.184*k,1.1,.092*k,shade)
  }
  tier(top-.114,1.155,.163,slate,T.seam)
  const corners=rect(p,u,2*r,2*r)
  for(let i=0;i<4;i++){
    const a=corners[i],b=corners[(i+1)%4]
    const face=lerp(a,b,.5),axis=unit(sub(b,a)),out=unit(sub(face,p))
    const q=(x,d)=>add(add(face,axis,x),out,d)
    m.box(lerp(a,p,.026),top-5.77*k,.28*k,5.48*k,.28*k,limestone,T.slab,axis)
    clock(n,q,top-4.38*k,Math.min(1.023*k,r*.66),seed)
    // Twin recessed sound openings beneath the eaves.
    for(const side of [-1,1]){
      const x=side*.36*r,w=r*.483,base=top-2.48*k,peak=top-1.04*k
      m.panel(q(x,.025),axis,base,w,peak-base,0x343633,T.louver)
      m.tri(at(q(x-w/2,.025),peak),at(q(x+w/2,.025),peak),at(q(x,.025),peak+.39*k),ink)
      for(const s of [-1,1]){
        const end=q(x+s*w*.5,.097)
        n.box(end,base,.084*k,peak-base,.112*k,light,T.slab,axis)
        m.beam(at(end,peak),at(q(x,.097),peak+.43*k),.068*k,limestone,T.slab,5)
      }
      n.box(q(x,.098),base-.088,w+.26,.114,.23,limestone,T.slab,axis)
    }
  }
  pyramid(m,p,u,top+.018,h*.179,r*1.164,r*.724,slate)
  pyramid(m,p,u,top+h*.179,h*.821,r*.724,.076,slate)
  m.pole(p,y+apex-.09,.38,.184,gold,T.metal,8,.095)
  m.pole(p,y+apex+.28,k*1.57,.061,ink,T.metal,5)
  if(cross)m.box(p,y+apex+.28+k*1.018,k*1.18,.109,.11,ink,T.metal,u,true)
}

function dome(tile,feature,y){
  const m=tile.base,n=tile.near
  const {p,shoulder,r,apex,scale:k}=feature,top=y+shoulder
  m.pole(p,y-.09,shoulder+.09,r*.93,0x958977,T.slab,24)
  for(const h of [y+.09,top-.316])m.pole(p,h,.341,r*1.033,limestone,T.slab,24,r*1.067)
  const segment=(step,a)=>{
    const angle=step*Math.PI/16
    return at(add(p,[Math.cos(a),Math.sin(a)],r*(.065+.999*Math.cos(angle))),top+(apex-shoulder)*Math.sin(angle))
  }
  for(let i=0;i<24;i++){
    const a=TAU*i/24,b=TAU*(i+1)/24
    for(let j=0;j<8;j++){
      const l=segment(j,a),h=segment(j+1,a)
      m.quad(l,segment(j,b),segment(j+1,b),h,scale(patina,.84+.16*(i%3)),T.seam,.58,.67)
      if(!(i%2))m.beam(l,h,.05*k,0x796846,T.metal,5)
    }
    if(i%2===0&&shoulder>2){
      const axis=[-Math.sin(a),Math.cos(a)],spot=add(p,normal(axis),-r*.943)
      m.panel(spot,axis,y+shoulder*.23,r*.28,shoulder*.55,ink,T.louver)
      n.box(spot,y+shoulder*.177,r*.323,.114,.22,light,T.slab,axis)
    }
  }
  m.pole(p,y+apex-.23,.31,r*.229,gold,T.metal,12)
  m.pole(p,y+apex,.91*k,r*.146,shade,T.slab,10)
  m.pole(p,y+apex+.91*k,.79*k,r*.218,patina,T.seam,10,.071)
  m.pole(p,y+apex+1.57*k,1.64*k,.065,gold,T.metal,5)
}

export function landmarkRoof(tile,f,feature,y){
  if(!feature)return
  if(feature.type==='dome')return dome(tile,feature,y)
  if(feature.type==='spire')return belfry(tile,feature,y,hash(f.id))
  const {p,r,u,shoulder,apex}=feature,m=tile.base
  m.box(p,y-.14,2*r,shoulder+.14,2*r,0x8c4632,T.wood,u)
  const h=(apex-shoulder)/3
  for(let i=0;i<3;i++)pyramid(m,p,u,y+shoulder+i*h,h,r*(1.32-i*.224),i===2?.117:r*.52,0x8c5036)
  m.pole(p,y+apex,1.19,.074,gold,T.metal)
}

// All columns land on a solid pier or stand clear in front of one. A
// dedicated collision post keeps a run parallel to the full porch clear.
export function porchColumn(tile,p,u,y,h,r,paint=0xbeb297){
  const m=tile.base,n=tile.near
  const floor=Math.min(y-.1,tile.h(p)-.082)
  const block=(base,w,height,c)=>m.box(p,base,w*r,height,w*r,c,T.slab,u,true)
  block(floor,2.93,y-floor+.43,shade)
  block(y+.409,2.84,.17,limestone)
  m.pole(p,y+.531,.22,r*1.394,light,T.slab,12,r*1.13)
  m.pole(p,y+.739,h-1.36,r,paint,T.slab,12,r*.849)
  for(let j=0;j<3;j++)n.pole(p,y+.749+(h-1.36)*(j+1)/4,.064,r*(.99-.04*j),0x9a8c75,T.slab,12)
  m.pole(p,y+h-.64,.33,r*.96,light,T.slab,12,r*1.336)
  block(y+h-.31,2.861,.333,limestone)
  tile.solid(p,p,floor,y+h-floor,null,r*1.401)
  tile.shadows.push([p,r*2.3,r*2.26,0])
}

// A pediment has depth and a pitched top. The name is taken verbatim from
// the generated place. Keep the fascia above the door and below the windows.
function portico(tile,f,q,u,flip,y,mid,postXs,h,rise,depth,r){
  const m=tile.base,n=tile.near
  const l=postXs[0]-.53,b=postXs.at(-1)+.53,x=(l+b)/2,w=b-l
  const top=y+h,ledge=top+.89,rear=.032,front=depth+.573
  const trim=(dy,width,height,d,c,t=T.slab)=>m.box(q(x,d*.5),top+dy,width,height,d,c,t,u,true)
  for(const px of postXs)porchColumn(tile,q(px,depth),u,y,h,r)
  trim(0,w,.84,front,limestone)
  trim(.013,w+.18,.122,front+.082,shade)
  trim(.804,w+.38,.164,front+.149,light)
  const slab=(along,d,lift=0)=>at(q(along,d),ledge+lift)
  const roof=rise>1&&w>8?patina:slate
  m.tri(slab(l,front),slab(b,front),slab(x,front,rise),0xa69779,T.slab,w/3,rise/3)
  m.tri(slab(b,rear),slab(l,rear),slab(x,rear,rise),shade,T.slab,w/3,rise/3)
  for(const end of [l,b]){
    m.quad(slab(end,front+.164),slab(x,front+.164,rise),slab(x,rear,rise),slab(end,rear),roof,T.seam,w/5,.81)
    m.beam(slab(end,front+.134),slab(x,front+.134,rise),.149,light,T.slab,5)
    n.beam(slab(end,front+.207,.128),slab(x,front+.207,rise+.128),.044,gold,T.metal,5)
  }
  if(rise>1){
    const a=slab(x,front,rise*.428),b=slab(x,front+.122,rise*.428)
    m.beam(a,b,rise*.295,shade,T.slab,16,rise*.302,true)
    n.beam(b,slab(x,front+.171,rise*.428),rise*.234,patina,T.metal,16,rise*.234,true)
    // Fluted sunburst medallion.
    for(let i=0;i<12;i++){
      const edge=k=>slab(x+rise*Math.cos(i*TAU/12)*k,front+.19,rise*(.428+Math.sin(i*TAU/12)*k))
      n.beam(edge(.061),edge(.181),.021,gold,T.metal,4)
    }
  }
  if(f.tags.name){
    const length=Math.min(w-.42,Math.max(2.68,f.tags.name.length*.461))
    m.box(q(x,front+.039),top+.146,length+.168,.644,.122,ink,T.metal,u,true)
    tile.label(q(x,front+.115),u,top+.186,length,.559,f.tags.name,0x283f42,flip,3)
  }
  if(h>4.1){
    m.box(q(mid,.196),y+2.615,3.73,.37,.46,shade,T.slab,u,true)
    for(const s of [-1,1]){
      const a=mid+s*1.205
      n.box(q(a,.168),y+1.89,.142,.472,.18,ink,T.metal,u)
      n.box(q(a,.263),y+1.952,.103,.339,.107,0xeeb565,T.light,u)
    }
  }
}

export function civicPorch({y,top,len,cols,mid,front,dw,dy,church}){
  const step=len/cols,cap=top-y,storeys=Math.round(cap/dy)
  const r=clamp(step*.102,.197,.357)
  let posts=[]
  if(front&&len>5.36&&cap>4.59){
    const delta=Math.min(mid,len-mid,church?3.36:12.8)
    for(let i=1;i<cols;i++){
      const x=i*step
      if(Math.abs(x-mid)<dw*.5+1.5*(church?.186:r)+.228||Math.abs(x-mid)>delta)continue
      posts.push(x)
    }
    if(posts.length>6){
      const sides=posts.filter((_,i)=>!i||i===posts.length-1||i%2===1)
      if(sides.some(x=>x<mid)&&sides.some(x=>x>mid))posts=sides
    }
    if(posts.length<2||posts[0]>mid||posts.at(-1)<mid)posts=[]
    if(posts.length){
      // Stop safely below the next sill. A low entrance porch on a
      // two-storey church fits below the upper lights.
      const h=church?2.607:storeys>1&&dy>5.45?dy+2.935:Math.min(cap-.64,dy*2-.471)
      const rise=church?.464:clamp((posts.at(-1)-posts[0])*.168,.67,Math.min(3.78,storeys>2?2*dy-h-.38:3.78))
      return {posts,h,rise,depth:church?1.324:2.35,r:church?.186:r}
    }
  }
  return {posts}
}

export function civicWall(tile,f,wall){
  const {q,u,flip,y,top,len,cols,mid,front,dw,church}=wall
  const m=tile.base,n=tile.near,step=len/cols,cap=top-y
  const {posts,h:height,rise,depth,r}=civicPorch(wall)
  if(posts.length)portico(tile,f,q,u,flip,y,mid,posts,height,rise,depth,r)
  if(len<4.45)return
  // Wall pilasters sit on the same pitch as the actual window cuts,
  // independent of the number of storeys or the length of this street.
  const h=cap-.39
  for(let j=1;j<cols;j+=2){
    const x=j*step
    if(front&&(Math.abs(x-mid)<dw*.5+.678||posts.some(xp=>Math.abs(xp-x)<.3)))continue
    const w=clamp(step*.162,.244,.478)
    m.box(q(x,.061),y-.14,w,h+.244,.204,church?0x968977:limestone,T.slab,u)
    n.box(q(x,.128),y-.052,w+.146,.58,.289,shade,T.slab,u)
    m.box(q(x,.108),y+h-.21,w+.146,.285,.244,light,T.slab,u)
  }
}

export function archedLight(m,q,x,head,w,free){
  // A stone archivolt sits above the rectangular opening. Keep the
  // breakable glass and passage width exactly as represented by the cuts.
  if(free<.44)return
  const rise=Math.min(free-.054,w*.475)
  const point=(a,k,d)=>at(q(x+Math.cos(a)*k*(w*.5+.058),d),head+Math.sin(a)*k*rise)
  for(let j=0;j<8;j++){
    const a=j*Math.PI/8,b=a+Math.PI/8
    m.tri(point(0,0,.048),point(a,.85,.048),point(b,.85,.048),0x424b4c,T.solid)
    m.quad(point(a,.857,.127),point(b,.857,.127),point(b,1,.127),point(a,1,.127),j%2?light:limestone,T.slab)
    if(j%2)m.beam(point(0,0,.064),point(a,.84,.064),.019,0x968463,T.metal,4)
  }
}
