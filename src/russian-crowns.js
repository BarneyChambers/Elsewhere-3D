import {add} from './geo.js'
import {T} from './surfaces.js'
import {exchangeFrame} from './russian-tower-frames.js'
import {exchangeSteel} from './russian-tower-walls.js'
export {exchangeRibs} from './russian-tower-walls.js'

// The first collar reserves the same roof space as the original mechanical
// plant. The upper profiles stay inside it, including the projecting light.
export function exchangeCrown(a,p,plan,levels){
  const {variant:v,ink,trim,c}=a
  const tall=levels>=30,sign=(a.seed>>>11)%2?1:-1
  const h=(tall?25.316:13.692)+v*1.638
  const sides=v===3?8:4,r=.94/Math.cos(Math.PI/sides)
  const light=exchangeSteel[v].lamp,bands=[[0,r]]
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
