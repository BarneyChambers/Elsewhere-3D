import {scale} from './geo.js'
import {T} from './surfaces.js'
import {roofPlan} from './roofline.js'
import {eaveSection} from './arabian-stone-eaves.js'
import {pointedArch} from './arabian-souk.js'

// Use the measured slope over this shop. Even an unrecorded shop roof
// can be much lower than the neighbouring gable on the same street.
export function shopPediment(a,w,f){
  if(a.quarter.form!=='market'||f.tags.building!=='retail'||w.index||w.levels<2||
    w.cols<2||w.len>14||!w.pitched||w.fabric?.plan==='radial')return
  const roof=w.roof||roofPlan(f)
  const section=eaveSection({...w,roof},f)
  if(!section)return
  const {l,r,h,gable}=section,width=r-l
  if(width<4.33)return
  const cold=a.city.frozen||a.city.mountain
  const shoulders=Math.min(width*.32,1.209+.329*(((a.block>>>8)+(a.seed>>>12))%4))
  const left=l+shoulders,right=r-shoulders
  const body=w.top-.143,high=w.top+h
  const sill=w.top+.134,beam=high-Math.min(.196,h*.219)
  const edge=Math.min(beam-.037,w.top+h*((cold?.629:.527)+.092*((a.seed>>>7)%3)))
  // The existing attic vent sits forward of the gable at x = width/2.
  // Let the centre breathe through an open arch all the way past its head.
  const vent=gable&&roof.rise>1.35?w.top+roof.rise*.27+.546:sill
  const spring=Math.max(sill+.102,w.top+h*.449,vent+.079)
  const pair=vent===sill&&right-left>2.719&&((a.seed>>>6)%3!==0||a.city.hot)
  return {l,r,body,high,left,right,edge,sill,beam,spring,cold,pair}
}

// The front range projects from the masonry cornice. Leave the actual
// ridge, gutter, wet roof and receiving walks on their original profiles.
export function marketRoof(a,w,f,finish,tile,far){
  const plan=shopPediment(a,w,f)
  if(!plan)return
  const {l,r,body,high,left,right,edge,sill,beam,spring,cold,pair}=plan
  const {q,u}=w,{wood,glaze,stone}=finish
  const front=.517,back=.313,shade=scale(stone,.709)
  const wall=scale(a.c,cold?1.067:.993)
  if(far){
    const {point,face}=far
    const p=(x,y,c)=>point(x,front,y,c)
    face(p(l,body,wall),p(r,body,wall),p(r,edge,stone),p(l,edge,stone))
    face(p(left,edge,wall),p(right,edge,wall),p(right,high,stone),p(left,high,stone))
    return
  }

  const m=tile.base,n=tile.near
  const ledge=(a,b,bottom,top,colour,start=bottom,end=bottom)=>{
    const width=b-a,x=(a+b)*.5
    m.wall(q(a,front),q(b,front),bottom,top-bottom,colour,T.ashlar,width*.47,(top-bottom)*.47)
    m.wall(q(b,back),q(a,back),bottom,top-bottom,shade,T.ashlar)
    if(start<top)m.wall(q(a,back),q(a,front),start,top-start,shade,T.ashlar)
    if(end<top)m.wall(q(b,back),q(b,front),end,top-end,shade,T.ashlar)
    m.flat(q(x,(back+front)/2),u,top,width,front-back,stone,T.ashlar)
  }
  // Return under the gutter to the existing 246 mm masonry cornice.
  ledge(l,r,body,sill,stone)
  const seat=.246
  m.flat(q((l+r)/2,(seat+front)/2),u,body,r-l,front-seat,shade,T.ashlar)
  m.flat(q((l+r)/2,(seat+back)/2),u,body+.036,r-l,back-seat,stone,T.ashlar)
  for(const x of [l,r])m.wall(q(x,seat),q(x,back),body,.036,shade,T.ashlar)
  for(const [a,b] of [[l,left],[right,r]]){
    const span=b-a,x=(a+b)/2,room=edge-sill
    ledge(a,b,sill,edge,wall,a===l?sill:edge,b===r?sill:edge)
    const stripe=Math.min(.147,room*.287)
    m.panel(q(x,front+.012),u,edge-stripe,span,stripe,stone,T.ashlar)
    if(room>.565){
      const margin=Math.min(.27,room*.192),rise=room-2*margin
      const repeats=Math.ceil((span-.338)/.277)
      m.panel(q(x,front+.009),u,sill+margin,span-.338,rise,wood,cold?T.louver:T.boards)
      n.panel(q(x,front+.023),u,sill+margin,span-.338,rise,stone,T.fret,repeats,1)
    }
  }

  const post=.219,span=right-left,mid=(right+left)/2
  ledge(left,left+post,sill,beam,wall,edge)
  ledge(right-post,right,sill,beam,wall,sill,edge)
  ledge(left,right,beam,high,stone)
  n.flat(q(mid,(back+front)/2),u,beam,span-2*post,front-back,shade,T.ashlar)
  n.panel(q(mid,front+.014),u,high-(high-beam)*.79,span-.163,(high-beam)*.614,
    cold?wood:glaze,cold?T.woodwork:T.azulejo,Math.ceil(span/.217),1)
  const rise=beam-spring-.074
  if(pair){
    const half=.091,radius=(span*.5-post-half)/2
    ledge(mid-half,mid+half,sill,beam,wall)
    if(rise>.123)for(const s of [-1,1]){
      const x=mid+s*(half+radius)
      pointedArch(tile,q,x,radius,back,front-.013,spring,rise,stone,wall,.052)
    }
  }else if(rise>.123)pointedArch(tile,q,mid,span*.5-post,back,front-.013,spring,rise,stone,wall,.052)
}
