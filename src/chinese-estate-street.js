import {transfer} from './chinese-estate-wings.js'
import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {shutterHeight} from './garage-space.js'

const brackets=[-1,1]
const sheets=[0x467a86,0x80948a,0xb0b6af,0x547881,0x668382]

// The tower's lobby soffit already carries a number and an intercom.
// Turn the stone lip back to the wall and let a narrow band of punched
// metal show through the shadow beneath the second, inset cap.
export function entranceCap(tile,w,plan,width,depth){
  const {mid,q,u,y,dy}=w,{band,masonry}=plan
  if(!plan.tall||dy<3.132||width<2.18||depth<.595)return
  const half=width*.5-.102,d=depth-.073,b=y+2.864
  const dark=scale(masonry,.542),m=tile.base
  m.panel(q(mid,d-.016),u,b,2*half,.144,dark,T.wallTile,2*half,.144)
  tile.near.panel(q(mid,d-.009),u,b+.013,2*half-.06,.117,0xba9565,T.fret,Math.round(half*5.5),1)
  for(const s of brackets){
    const x=mid+half*s
    m.wall(q(x,.023),q(x,d-.016),b-.069,.209,masonry,T.slab)
  }
  m.flat(q(mid,d*.5),u,b+.14,half*2,d,band,T.slab)
  m.panel(q(mid,d),u,b+.117,half*2,.037,band,T.slab)
}

// The garage is an operable part of the ground floor. Keep the spring
// casing, warning light, pushbuttons, rolling panel and drive intact.
// The hood sits above the casing. Paint the existing narrow guides on
// the jambs, staying inside their width on both sides of the opening.
export function garageHead(tile,w,plan,entryWidth){
  if(!w.bay||w.gap<.653)return
  const {q,y,u,dy,len,mid,bay}=w,{older,masonry,band}=plan
  const x=mid+bay.offset,half=bay.w*.5,span=bay.w+.367
  const b=y+shutterHeight+.26,h=Math.min(.237,y+dy-.185-b)
  if(h<.152||Math.min(x,len-x)<half+.399||Math.abs(bay.offset)<span*.5+entryWidth*.5+.141)return
  const m=tile.base,n=tile.near,d=Math.min(w.gap-.092,older?.528:.704)
  if(tile.h)for(const offset of [-half,0,half])if(tile.h(q(x+offset,d))>y+.24)return
  const lintel=older?0x67756d:masonry,dark=scale(lintel,.54)
  // The existing shutter box ends 35.25 cm beyond the wall. Start
  // the soffit there so there are no coincident horizontal panels.
  m.flat(q(x,(d+.3525)*.5),u,b,span,d-.3525,dark,T.slab)
  m.flat(q(x,(d+.024)*.5),u,b+h,span,d-.024,band,older?T.seam:T.slab)
  m.panel(q(x,d),u,b,span,h,lintel,T.slab)
  const tex=older?T.louver:T.fret
  n.panel(q(x,d+.008),u,b+.028,span-.267,h-.065,band,tex,Math.round(span*3.3),1)
  for(const s of brackets){
    m.wall(q(x+s*span*.5,.024),q(x+s*span*.5,d),b,h,dark,T.slab)
    const point=(t,k)=>at(q(x+s*(half+t),.193),y+k)
    n.panel(q(x+s*(half+.056),.189),u,y+.086,.104,.811,0x393e40,T.enamel)
    for(const t of [.004,.108]){
      const edge=x+s*(half+t)
      n.wall(q(edge,.144),q(edge,.189),y+.086,.811,dark,T.metal)
    }
    for(const lift of [.131,.384,.637]){
      n.quad(point(.008,lift),point(.104,lift+.091),point(.104,lift+.219),point(.008,lift+.128),
        older?0xd3b457:0xe6ae42,T.enamel)
    }
  }
}

// Retrofit one balcony at a time. The sheet folds down from the
// underside of the next slab, above the whole openable sash. The front
// box and grilles sit below the sill, behind the existing drying rack.
export function lowerGallery(tile,a,w,plan,bay,first){
  const {q,u,levels,dy,y}=w
  const {depth:d,step,older,masonry,band}=plan
  const eligible=Math.min(3,levels-1-first)
  if(eligible<1||dy<3.061||d<.635)return
  const key=(a.seed+bay.first*347+w.index*929)>>>0
  const hot=a.city?.hot&&!a.city.frozen
  if(!w.front&&(key>>>4)%5>=(hot?3:2))return
  let level=first+(key>>>7)%eligible
  // A deep beam would cross the leading edge of a fitted awning.
  if(plan.tall)for(let i=0;transfer(plan,level+1,levels);i++){
    if(i+1===eligible)return
    level=first+(level-first+1)%eligible
  }
  const col=bay.first+(key>>>12)%(bay.last-bay.first)
  const offset=plan.tall?plan.wings.pier+.109:.261
  const x=(col+.5)*step,half=step*.5-offset,b=y+level*dy
  const m=tile.base,n=tile.near
  const frame=older?masonry:a.ink
  const colour=older||hot?sheets[(key>>>14)%sheets.length]:band
  const rear=Math.max(.13,d-(hot?.798:.581)),edge=d+.014
  const head=b+dy-(plan.tall?.119:.093),lip=head-(hot?.237:.163)
  const pt=(s,z,h)=>at(q(x+s*half,z),h)
  m.quad(pt(-1,rear,head),pt(1,rear,head),pt(1,edge,lip),pt(-1,edge,lip),colour,T.seam,half*8,1)
  m.panel(q(x,edge),u,lip-.077,2*half,.079,frame,T.metal)
  for(const s of brackets)n.tri(pt(s,rear,head),pt(s,edge,lip),pt(s,d-.139,head),frame,T.metal)
  if(older)return
  const span=2*half-.173
  n.panel(q(x,d-.067),u,b+.159,span,.457,frame,T.metal)
  n.panel(q(x,d-.061),u,b+.186,span-.053,.402,band,T.fret,Math.round(span*2.6),1)
}
