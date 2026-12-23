import {at,scale} from './geo.js'
import {T} from './surfaces.js'

// The long fronts around a trading square carry a continuous masonry
// parapet. Leave the last part of the cornice free for the downpipe.
// All heights refer to the eave, including those of the two outer piers.
export function merchantParapet(a,w,t){
  const {len,cols}=w
  if(a.quarter.form!=='merchant'||t.plain||!t.year||t.roof==='flat'||w.gap<.96||len<12.71||cols<4)return
  const span=len-.47,end=span*.5,bay=len/cols
  const half=Math.min(6.439,len*.291,bay*(cols>=9?2.38:1.85))
  const period=t.year>1860&&t.year<1918
  const style=period?['bow','shoulders','steps'][(a.seed>>>8)%3]:a.seed%5===1?'bow':'classical'
  const rise=(period?1.717:1.147)+half*.323
  const spring=style==='classical'?.948:1.232
  const low=.621+(a.block>>>8)%3*.064
  const width=Math.min(1.064,bay*.324),inner=end-width
  const post=period?1.398+((a.seed>>>10)%3)*.217:t.brick?1.071:low
  const side=post>low?[[end,post],[inner,post],[inner,low]]:[[end,low]]
  side.push([half,low],[half,spring])
  // Earlier classical tympana have a straight rake. Later brick and
  // rendered frontages use a segmental bow, raised shoulders or steps.
  if(style==='bow')side.push([half*.837,rise*.547],[half*.581,rise*.837],[half*.311,rise*.965])
  if(style==='shoulders')side.push([half*.781,rise*.402],[half*.604,rise*.592],[half*.522,rise*.856],[half*.241,rise*.93])
  if(style==='steps')side.push([half*.781,spring],[half*.781,rise*.641],[half*.553,rise*.641],[half*.553,rise*.831],[half*.291,rise*.831],[half*.291,rise])
  const points=side.map(([x,h])=>[-x,h])
  if(style!=='steps')points.push([0,rise])
  const profile=points.concat(side.reverse()).map(([x,h])=>[x/end,h/rise])
  return {span,rise,profile,merchant:{style,spring,half,post,low,end,inner}}
}

// Keep every return within the projecting cornice. The boxed sill
// below the tympanum and the smaller keystones sit in front of the cap.
export function merchantTrim(tile,a,w,t,g){
  const {style,spring,half,post,low,end,inner}=g.merchant
  const m=tile.base,n=tile.near,mid=w.len*.5,{q,u,top}=w
  const shadow=scale(t.trim,.68),cream=scale(t.trim,1.09)
  const p=(x,d=.277)=>q(mid+x,d)
  const base=spring-.304
  m.box(p(0,.298),top+base,half*2+.263,.135,.105,t.trim,T.slab,u,true)
  n.panel(p(0,.359),u,top+base+.035,half*2+.186,.027,shadow,T.metal)
  if(style!=='steps'){
    const edge=(i,h)=>at(p(g.profile[i][0]*end,.274),top+g.profile[i][1]*g.rise-h)
    for(let i=1;i<g.profile.length;i++){
      const x=g.profile[i][0]*end
      if(x<=-half+.001||x>half+.001||g.profile[i-1][0]===g.profile[i][0])continue
      n.quad(edge(i-1,.276),edge(i,.276),edge(i,.194),edge(i-1,.194),cream,T.plaster)
    }
  }
  for(const sign of [-1,1]){
    const limit=post>low?inner:end
    const width=limit-half-.351
    const x=sign*(limit+half)*.5
    m.panel(p(x),u,top+.058,width,low-.292,shadow,T.plaster)
    n.panel(p(x,.287),u,top+.115,width-.153,low-.411,cream,T.plaster)
    if(post>low){
      const pier=sign*(end+inner)*.5
      m.panel(p(pier),u,top-.061,end-inner-.158,post-.096,t.trim,T.slab)
      m.box(p(pier,.301),top+post-.229,end-inner+.124,.132,.103,cream,T.slab,u,true)
      n.panel(p(pier,.289),u,top+.089,end-inner-.367,post-.481,shadow,T.plaster)
      n.panel(p(pier,.298),u,top+.137,end-inner-.482,post-.591,a.c,a.tex,(end-inner-.482)/2.55,(post-.591)/2.55)
    }
    if(style==='classical')continue
    const centre=sign*half*.396
    const height=g.rise*(style==='steps'?.697:.719)
    m.panel(p(centre,.285),u,top+spring-.139,.324,height-spring,cream,T.plaster)
    n.panel(p(centre,.298),u,top+spring+.028,.166,height-spring-.308,shadow,T.slab)
  }
}

// A round air grille occupies the undated fronts. Flat end faces keep
// the ring evenly lit from below and the shadows off the louvres.
export function merchantVent(n,w,t,g,centre){
  const {q,len,top}=w
  const radius=Math.min(.55,centre-g.merchant.spring+.041,g.rise-centre-.371)
  const p=(d,r=0,i=0)=>at(q(len*.5+Math.cos(i*Math.PI/6)*r,d),top+centre+Math.sin(i*Math.PI/6)*r)
  n.beam(p(.248),p(.316),radius,t.trim,T.plaster,12)
  const hole=radius*.724
  for(let i=0;i<12;i++){
    n.quad(p(.316,radius,i),p(.316,radius,i+1),p(.316,hole,i+1),p(.316,hole,i),t.trim,T.plaster)
    n.tri(p(.316),p(.316,hole,i),p(.316,hole,i+1),t.iron,T.solid)
  }
  for(let i=-3;i<=3;i++){
    const h=i*.232*hole,span=2*Math.sqrt(hole*hole-h*h)
    n.panel(q(len*.5,.325),w.u,top+centre+h-.013,span,.027,t.shadow,T.metal)
  }
}
