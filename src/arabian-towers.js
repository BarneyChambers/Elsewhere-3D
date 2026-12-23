import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {towerFinish,towerForm} from './arabian-cladding.js'
import {towerFins} from './arabian-fins.js'

const bronze=0xba7b46,linen=0xffedcb
const enamel=[0x28585c,0x2d4959,0x364e58,0x315c5b]

// Retain the slab, setback, change of material and top lip at distance.
// On round hoods the horizon can also use alternate posts of the ring.
const deepHood=[0,2,3,5,7,9],shallowHood=[0,2,3,5,8]

// Lower commercial blocks share the setback and footprint calculated
// for their roof plant. A deep sun hood caps the screened service floor.
export function officeHood(a,p,u,r,sides,aspect,width,levels){
  const {variant,trim,ink}=a
  const height=2.319+.136*levels+.381*variant
  const bands=[[0,r],[.167,r,T.metal,ink],[.296,r,T.brass,bronze]]
  const tier=(h,w,t,c)=>bands.push([h*height,w*r,t,c])
  const style=(a.seed>>>9)%4
  const footprint=.526+.086*style
  tier(.092,footprint,T.metal,ink)
  tier(.441,footprint,T.louver,ink)
  tier(.478,footprint+.028,T.brass,trim)
  if(style%2){
    tier(.492,footprint*.734,T.metal,ink)
    tier(.876,footprint*.734,T.curtain,enamel[variant])
    tier(.923,footprint*.783,T.brass,bronze)
    tier(.96,footprint*.783,T.brass,trim)
  }else{
    tier(.711,footprint+.085,T.screen,trim)
    tier(.748,footprint+.106,T.brass,bronze)
    tier(.792,footprint+.106,T.brass,trim)
  }
  return {p,u,sides,bands,aspect,width,feature:'fin',outline:style%2?deepHood:shallowHood}
}

// At each corner the metal frame turns through forty-five degrees. A
// flared collar at every service floor gathers the lower vertical rails.
// Keep the lip above the nearest building in either direction.
function chamfer(a,w,face,detail,start,paint){
  const {q,y,dy,levels}=w
  const point=(x,d,h)=>at(q(-x,d),y+h)
  const {trim,edge,ink,lamp}=paint
  const side=(lo,hi,r,s,c,t)=>face(point(0,r,lo),point(r,0,lo),point(s,0,hi),point(0,s,hi),c,t)
  for(let i=start;i<levels;){
    const next=Math.min(levels,(Math.floor(i/6)+1)*6)
    const r=.569+.095*((i+a.variant)%3)
    const b=i*dy,h=next*dy
    side(b,h-.422,r,1.121,trim,T.metal)
    side(h-.422,h-.212,1.121,1.174,edge,T.metal)
    side(h-.212,h-.074,1.174,1.174,lamp,T.tube)
    const tip=.569+.095*((next+a.variant)%3)
    side(h-.074,h,1.174,tip,ink,T.metal)
    if(detail){
      if(next===levels)face(point(0,.018,h),point(.018,0,h),point(tip,0,h),point(0,tip,h),trim,T.metal)
      for(const corner of [false,true]){
        const p=(r,h)=>corner?point(0,r,h):point(r,0,h)
        face(p(.018,b),p(r,b),p(1.121,h-.422),p(.018,h),ink,T.metal)
      }
    }
    i=next
  }
}

// Fold the screens out from the opaque mullions. The broad part of each
// pleat sits at the slab. The two leaning edges cast shifting shadows on
// adjacent glass without filling the space between the sashes.
export function boulevardRibs(a,w,face,detail){
  const {q,len,cols,y,dy,levels,clearAbove=0}=w
  const {variant}=a
  const step=len/cols,period=variant%2?6:5
  const start=Math.max(2,Math.ceil((clearAbove+.421)/dy))
  if(start>=levels)return
  const form=towerForm(a,levels),paint=towerFinish(a)
  const corner=Math.max(start,Math.ceil(((w.corner||0)+.421)/dy))
  chamfer(a,w,face,detail,corner,paint)
  if(form!=='lattice'&&form!=='dome')return towerFins(w,start,form,paint,face,detail)
  const {edge:metal,trim}=paint
  const first=cols%2&&variant===3?2:1
  for(let k=first;k<cols;k+=2){
    const x=k*step
    const offset=variant===0?0:(k+variant)%4===0?2:0
    const p=(dx,d,h)=>at(q(x+dx,d),y+h)
    for(let i=start;i<levels-1;){
      const end=i===start?i+period-offset:i+period
      const j=end<levels-1?end:levels
      const mid=Math.floor((i+j)/2),peak=mid*dy
      const low=i*dy,high=j*dy
      const width=Math.min(step*.351,1.074+.118*variant)
      for(const dir of [-1,1]){
        const edge=dir*.124,tip=dir*width
        const a=p(edge,.38,low),b=p(edge,1.161,peak),c=p(edge,.38,high)
        const d=p(tip,.8,peak)
        face(b,c,d,a,dir===1?metal:trim,T.metal)
        if(detail){
          const e=p(tip,.123,peak)
          face(d,c,e,a,trim,T.screen,4,(j-i)*2)
        }
      }
      for(const [b,h,d,e] of [[low,peak,.38,1.161],[peak,high,1.161,.38]]){
        face(p(-.124,d,b),p(.124,d,b),p(.124,e,h),p(-.124,e,h),linen,T.brass)
      }
      i=j
    }
  }
}
