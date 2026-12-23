import {capRise,hipCover} from './chinese-estate-caps.js'
import {scale} from './geo.js'
import {T} from './surfaces.js'

// A developer repeats one section through the compound. The bays turn
// in pairs towards the stair, step out towards the corners, or carry an
// open screen on the taller of two unequal penthouses.
export function estateFrame(w,plan,bay,bottom,street,sky,near){
  const {q,top,dy}=w
  const {stacks,phase,depth:d,masonry,band,up,order,upper,step}=plan
  const {left:l,right:r,span}=bay
  const pair=stacks.length>1,first=stacks[0]===bay
  const high=!pair||order===0||first===(phase%2===0)
  const right=(pair?first:phase%2===0)!==(order===1)
  const rise=high?capRise(plan,bay):0
  const stepped=high&&!rise&&order!==2
  const crest=top+.014+up*(high?1:.512)
  const head=stepped?top+.014+up*(order===0?.498:.622):crest-rise
  const beam=Math.max(top+.077,head-.448)
  const width=Math.min(span*(order===0?.318:.242),2.13)
  const edge=right?r:l,sign=right?-1:1,end=edge+sign*width
  const dark=plan.wings.stock.core,post=order===2?dark:masonry
  const outer=d+.015,front=d+.024
  const lit=high&&(pair||span>4||w.index%2===0)
  const jamb=lit&&order===1,detail=!sky||sky.detail
  const face=(x,z,p,s,b,t,c,skin=T.slab)=>{
    if(street)street.wall(q(x,z),q(p,s),b,t-b,c,skin)
    else sky.quad(q(x,z),q(p,s),b,t,c,skin===T.tube?79:78)
  }
  const strip=(x,p,z,b,t,c,skin)=>face(x,z,p,z,b,t,c,skin)

  // Returns and supports live entirely outside the stair landing and
  // turn in along the measured reveal of the working windows.
  for(const x of [l,r]){
    const side=x===edge,lid=side&&stepped?crest:head
    const inner=x+(x===l?.157:-.157)
    face(x,.018,x,outer,bottom,lid,side?masonry:scale(band,.768),T.precast)
    const cladding=side?post:order===1?masonry:band
    if(detail||side&&jamb)strip(x,inner,outer,bottom,beam,cladding)
    if(street){
      const wide=x+(x===l?1:-1)*plan.wings.pier
      const reveal=scale(cladding,.763)
      if(plan.wings.pier>.158){
        strip(inner,wide,outer,bottom,top-.185,cladding)
        face(wide,.071,wide,outer,bottom,top-.185,reveal,T.plaster)
        face(inner,.071,inner,outer,top-.185,beam,reveal,T.plaster)
      }else face(inner,.071,inner,outer,bottom,beam,reveal,T.plaster)
    }
  }

  // A solid cheek turns around the higher end of the open light well.
  // Retain its face and the return in the distant mesh, including snow.
  if(stepped){
    strip(edge,end,d+.019,top-.151,crest,order===0?masonry:band,T.precast)
    if(detail)face(end,.018,end,d+.019,head,crest,post)
  }
  if(rise)hipCover(w,plan,bay,head,crest,street,sky)
  strip(l,r,front,beam,head,lit?dark:band)
  if(detail)strip(l,r,d+.017,top-.185,top+.06,dark)

  // Set a short opal lens in the deep lintel over the open gallery.
  // The paired blocks face their lamps inwards. Only the taller,
  // cantilevered return also carries a light down its supporting pier.
  if(lit){
    const lamp=order===1?0xcfae78:order===2?0xc58c55:0xd3a367
    if(jamb)strip(edge+sign*.009,edge+sign*.148,d+.021,top-dy*(upper-1)+.779,top-.21,lamp,T.tube)
    const inset=stepped?width+.064:.183
    const available=span-inset-.183
    const length=order===0?Math.min(2.116,available):Math.min(3.22,available*.427)
    const x=order===2?(span-length)*.5:inset
    const low=(head+beam)*.5-.146
    strip(edge+sign*x,edge+sign*(x+length),d+.031,low,low+.292,lamp,T.tube)
    if(near&&length>1.22){
      const mid=edge+sign*(x+length*.5)
      near.wall(q(mid-.052,d+.039),q(mid+.052,d+.039),low,.292,dark,T.metal)
    }
  }
  if(!street)return
  const slab=(x,p,y,c,dz=front)=>street.flat(q((x+p)*.5,(dz+.018)*.5),w.u,y,Math.abs(p-x),dz-.018,c,T.slab)
  slab(l,r,top-.159,scale(band,.674),d+.017)
  slab(l,r,beam,dark)
  slab(l,r,head,band)
  strip(l,r,.018,beam,head,band)
  if(stepped){
    slab(edge,end,crest,post,d+.019)
    strip(edge,end,.018,head,crest,post)
  }
  // Slim sash bars above the spandrels continue all the way up. Their
  // axes are the same masonry joints as those of the apartment below.
  for(let j=bay.first+1;j<bay.last;j++){
    const x=j*step
    const half=Math.min(.232,plan.wings.pier*.412)
    strip(x-half,x+half,d-.009,bottom,beam,order===1?band:dark,T.metal)
  }
  if(order===2&&high){
    const n=Math.max(3,Math.ceil(width/.286))
    for(let i=1;i<=n;i++){
      const x=edge+sign*width*i/n
      strip(x-.044,x+.044,d-.089,top-.06,beam+.009,masonry,T.metal)
    }
  }
}

// The transfer course sits below the last two or three floors. Break
// longer shafts at one or two additional structural floors.
export function estateBelt(plan,level,levels){
  const crown=levels-plan.upper
  return level===crown||level===1||level<crown-2&&(level-1)%6===0
}
