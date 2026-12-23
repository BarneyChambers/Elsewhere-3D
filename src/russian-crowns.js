import {add,at,scale} from './geo.js'
import {T} from './surfaces.js'
import {exchangeFrame} from './russian-tower-frames.js'

// The first collar reserves the same roof space as the original mechanical
// plant. The upper profiles stay inside it, including the projecting light.
const frost=[0xb7ebff,0xe1e7ff,0x9ac4f2,0x8fc9eb]
export function exchangeCrown(a,p,plan,levels){
  const {variant:v,ink,trim,c}=a
  const tall=levels>=30,sign=(a.seed>>>11)%2?1:-1
  const h=(tall?25.316:13.692)+v*1.638
  const sides=v===3?8:4,r=.94/Math.cos(Math.PI/sides)
  const light=frost[v],bands=[[0,r]]
  const cap={p,u:plan.u,sides,bands,aspect:plan.span*.5,width:plan.depth*.5,feature:'fin',region:'ru',light}
  const layer=(top,width,mat,col,slope=0,offset=0)=>
    bands.push([top*h,width*r,mat,col,h*slope,sign*offset])
  layer(.052,1,T.louver,ink)
  layer(.067,1,T.tube,light)
  layer(.109,.941,T.metal,trim)
  if(exchangeFrame(cap,a,levels,h,sign,layer))return cap
  if(v===0){
    // A long glazed chisel with a second, higher standing seam.
    const cut=sign<0?-.727:.727,b=sign<0?.923:.196
    layer(.138,.897,T.louver,ink)
    layer(b,.881,T.curtain,c,cut,.103)
    layer(b+.021,.881,T.tube,light,cut,.103)
    layer(b+.067,.856,T.metal,trim,cut,.104)
    layer(b+.074,.805,T.metal,ink,cut,.108)
  }else if(v===1){
    // Offset lift houses sit on a common deck. The gap between them
    // shows sky even from the pavement below a wide frontage.
    layer(.245,.847,T.curtain,c)
    layer(.281,.847,T.metal,ink)
    layer(.298,.824,T.tube,light)
    layer(.313,.338,T.metal,trim,0,.408)
    layer(.886,.308,T.curtain,c,.126,.443)
    layer(.919,.308,T.tube,light,.126,.443)
    layer(.941,.295,T.metal,ink,.126,.443)
    const at=add(p,plan.u,-sign*plan.span*.226)
    cap.spires=[{p:at,u:plan.u,sides:4,aspect:plan.span*.155,width:plan.depth*.174,feature:'fin',light,
      region:'ru',bands:[[.299*h,r],[.654*h,r,T.curtain,c,.108*h],[.702*h,r,T.louver,ink,.108*h],
        [.725*h,.98*r,T.metal,trim,.108*h]]}]
  }else if(v===2){
    // Two diagonal cut lines converge over a narrow steel ridge.
    layer(.197,.904,T.curtain,c,.291)
    layer(.217,.904,T.tube,light,.291)
    layer(.235,.846,T.metal,trim,.291)
    layer(.745,.581,T.curtain,c,-.196,-.163)
    layer(.774,.581,T.tube,light,-.196,-.163)
    layer(.822,.518,T.louver,ink,-.196,-.169)
    layer(1,.122,T.metal,trim,0,-.428)
  }else{
    // A faceted drum carries a central aerial above its weather screens.
    layer(.229,.922,T.curtain,c)
    layer(.267,.922,T.metal,trim)
    layer(.344,.687,T.metal,ink)
    layer(.603,.647,T.curtain,c)
    layer(.629,.647,T.tube,light)
    layer(.663,.589,T.metal,trim)
    layer(.703,.427,T.louver,ink)
    layer(.822,.402,T.louver,ink)
    layer(.859,.297,T.metal,trim)
    cap.feature='mast'
  }
  return cap
}

// A folded steel rib occupies a solid pier between two panes. The
// shoulder shifts at the opaque transfer floor, leaving the glass clear.
// Use the same fold and illuminated edge in both render distances.
export function exchangeRibs(a,w,face,detail){
  const {q,len,cols,dy,y,levels,clearAbove=0}=w
  const {ink,trim,variant:v}=a
  const unit=len/cols,light=frost[v],shadow=scale(ink,.8)
  const start=Math.max(2,Math.ceil((clearAbove+.285)/dy))
  if(start>=levels)return
  const floors=[6,9,5,6][v],span=Math.max(1,Math.floor(cols*.258))
  const phase=(a.seed>>>7)%2
  const p=(x,i,d,z=0)=>at(q(x,d),y+i*dy+z)
  for(const side of [0,1]){
    const centre=k=>side?len-k*unit:k*unit
    const pier=(k,i,d,s=0)=>p(centre(k)+s,i,d)
    let old
    for(let lo=start,j=0;lo<levels;lo+=floors,j++){
      const hi=Math.min(lo+floors,levels),even=(j+phase+side)%2===0
      const bay=v===0?(even?span:1):v===1?span:v===2?(1+j%span):even?1:span
      const x=centre(bay)
      const foot=even?.494:1.053,tip=even?1.053:.494
      const wide=v===1?.143:.126
      const flat=(from,to,a,b,c,mat)=>face(
        pier(bay,lo,foot+a,from),pier(bay,lo,foot+b,to),
        pier(bay,hi,tip+b,to),pier(bay,hi,tip+a,from),c,mat)
      if(v===1||even){
        flat(-wide,-.041,0,0,trim,T.metal)
        flat(-.041,.041,0,0,light,T.tube)
        flat(.041,wide,0,0,trim,T.metal)
      }else flat(-wide,wide,0,0,trim,T.metal)
      if(old!=null&&old!==x){
        const l=Math.min(old,x)-wide,r=Math.max(old,x)+wide
        const band=(h,d,b,e,c,t)=>face(p(l,lo,d,h),p(r,lo,d,h),p(r,lo,e,b),p(l,lo,e,b),c,t)
        band(-.184,foot+.029,.184,foot+.029,trim,T.metal)
        if(detail){
          band(-.184,.112,-.184,foot+.029,shadow,T.metal)
          band(.184,foot+.029,.184,.112,ink,T.metal)
        }
      }
      if(detail){
        for(const s of [-wide,wide])
          face(p(x+s,lo,.089),p(x+s,lo,foot),p(x+s,hi,tip),p(x+s,hi,.089),s<0?ink:shadow,T.metal)
        const z=foot+.044
        face(p(x-.153,lo,z,-.274),p(x+.153,lo,z,-.274),
          p(x+.153,lo,z,.274),p(x-.153,lo,z,.274),ink,T.metal)
      }
      old=x
    }
  }
}
