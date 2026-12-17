import {draft} from './plan.js'
import {seedPart} from './design.js'
import {colours} from './finish.js'

// Compare the fitted geometry before allocating any triangles. A paint
// change should never win on its own against a different frame or body.
export function signature(order){
  const p=draft(order),k=p.kit,{paint,mask}=colours(p,order)
  const bike=p.cycle
  const dimensions=bike?
    [p.base*3,p.rr*7,p.fr*7,p.width*6,p.rake*3,p.seat*4,p.handleW*4,p.barY*4,p.top*3,
      (p.tailX-p.seatX)*3,(p.tailH-p.seat)*4]:
    [p.L,p.w*3,p.floor*5,p.roof*3,p.radius*6,p.crown-p.cabEnd,(p.F-p.front)*2,
      (p.rear-p.R)*2,(p.front-p.crown)*3,(p.sill-p.nose)*4,(p.axles.at(-1)-p.axles[0])*1.5,p.payload.top*2]
  const shapes=bike?[k.bodywork,k.fork,k.bars,k.screen,k.carrier,k.guard,p.solo,p.pedal?null:k.exhaust,p.formCut]:
    [p.open,p.crew,p.flatNose,p.fender,p.soft,k.wings,k.carrier,k.payload,k.scoop,k.spare,k.rollbar,k.guard,p.tandem,p.formCut,p.upstairs?.terrace>0,!!p.payload.duty]
  const trim=[k.wheel,p.face.lamp,p.face.grille,k.tyres,k.rimFinish,k.metal,k.number,k.saddle,k.mirrors,mask,p.owner?.kind]
  return {profile:p.design.index,scheme:order.scheme,bike,dimensions,shapes,trim,paint,
    frame:bike?[k.bodywork,k.fork,k.bars].join('/'):null}
}
function distance(a,b){
  let score=0
  for(let i=0;i<a.dimensions.length;i++)score+=Math.min(.92,Math.abs(a.dimensions[i]-b.dimensions[i]))
  for(let i=0;i<a.shapes.length;i++)if(a.shapes[i]!==b.shapes[i])score+=a.bike&&i<3?1.7:.91
  for(let i=0;i<a.trim.length;i++)if(a.trim[i]!==b.trim[i])score+=i===0?1.12:.38
  for(const shift of [0,8,16])score+=Math.abs((a.paint>>shift&255)-(b.paint>>shift&255))/414
  return score
}

// Prefer a new frame, profile and enamel whenever one exists. For the
// neighbours in a strip, maximise distance from the closest prior build.
// Keep every suggestion reproducible with its displayed seed and locks.
export function choose(next,previous,profile){
  const first=previous[0],single=profile==null
  let best,count=0
  for(let i=0;i<112;i++){
    const item=next(i)
    if(!item)break
    if(!single&&seedPart(item.order,'profile').int(0,3)!==profile)continue
    const candidate=signature(item.order)
    let score=Infinity,overlap=0
    for(const other of previous){
      score=Math.min(score,distance(candidate,other))
      if(other.scheme===candidate.scheme)overlap+=40
      if(candidate.bike){
        if(candidate.frame===other.frame)overlap+=23
        if(candidate.shapes[0]===other.shapes[0])overlap+=single?21:4
      }
    }
    if(single&&first.profile===candidate.profile)overlap+=60
    score-=overlap
    if(!best||score>best.score)best={item,candidate,score,overlap}
    if(++count>=12&&(!single||!best.overlap||count>=32||first.profile===candidate.profile&&item.order.spec?.profile))break
  }
  if(!best)return next(0)
  previous.push(best.candidate)
  return best.item
}

export function reroll(order,next){
  return choose(next,[signature(order)])
}
