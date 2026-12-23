import {fabricFor} from '../Elsewhere/src/fabric.js'
import {at,scale} from './geo.js'
import {T} from './surfaces.js'

const pan={tile:T.clay,colour:0x8f3a29}
const ink={tile:T.greyTile,colour:0x344350}
const copper={tile:T.seam,colour:0x2c645e}
const zinc={tile:T.seam,colour:0x355663}

// The pitched piece shelters the exposed top of an older loggia. The
// mapped roof is still a continuous, accessible concrete terrace. Use
// the same construction record on a street wall and in the panorama.
export function estateCap(f,a,record){
  if(a.quarter.district!=='gardens')return
  const fabric=record??(f?.tags&&fabricFor(f.tags))
  if(!fabric||fabric.roof!=='flat'||fabric.renovated||fabric.year>2009)return
  if(fabric.year<2002)return (a.block>>>15)%3===0?ink:pan
  return a.city?.humid||a.city?.port||(a.block>>>18)%2?copper:zinc
}

export function capRise(plan,bay){
  if(!plan.cap||bay.span<4.15||plan.depth<.82)return 0
  return Math.min(plan.up-.401,1.368,plan.depth*1.021,bay.span*.251)
}

// The traditional cover runs all the way to a ridge. Folded metal
// turns in over a narrower flat top. Both bear on the same stone beam
// and keep the full parapet and maintenance route behind the jambs.
export function hipCover(w,plan,bay,head,crest,m,sky){
  const {q,u,out}=w,{left,right,span}=bay
  const {tile,colour}=plan.cap
  const folded=tile===T.seam
  const flip=out&&u[0]*out[1]<u[1]*out[0]
  const l=flip?right:left,r=flip?left:right
  const rear=.018,front=plan.depth+.024,mid=(rear+front)*.5
  const rise=crest-head,depth=front-rear
  const run=Math.min(span*(folded?.174:.281),depth*(folded?.724:1.161))*(flip?-1:1)
  const neck=folded?.137*depth:0
  const point=(x,d,y)=>m?at(q(x,d),y):sky.point(q(x,d),y,colour)
  const a=point(l,front,head),b=point(r,front,head)
  const c=point(r,rear,head),d=point(l,rear,head)
  const e=point(l+run,mid+neck,crest),f=point(r-run,mid+neck,crest)
  const g=folded?point(r-run,mid-neck,crest):f,h=folded?point(l+run,mid-neck,crest):e
  if(m){
    const pitch=folded?.33:2.14
    const slope=Math.hypot(rise,depth*.5-neck)/pitch
    const end=scale(colour,.806),width=depth/pitch,length=Math.hypot(rise,run)/pitch
    m.quad(a,b,f,e,colour,tile,span/pitch,slope)
    m.quad(c,d,h,g,colour,tile,span/pitch,slope)
    if(folded){
      m.quad(b,c,g,f,end,tile,width,length)
      m.quad(d,a,e,h,end,tile,width,length)
      m.quad(e,f,g,h,end,T.metal,span/2.5,neck)
    }else{
      m.tri(b,c,f,end,tile,width,length)
      m.tri(d,a,e,end,tile,width,length)
    }
  }else{
    const {indices}=sky
    indices.push(a,b,f,a,f,e,c,d,h,c,h,g)
    if(folded)indices.push(b,c,g,b,g,f,d,a,e,d,e,h,e,f,g,e,g,h)
    else indices.push(b,c,f,d,a,e)
  }
}
