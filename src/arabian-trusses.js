import {at,basis,TAU} from './geo.js'
import {T} from './surfaces.js'

const signs=[-1,1]

// Stations are height, two offsets and two half widths, all fractions of
// the real roof. Connect the four skins of a tapered pier. The front and
// rear of the sail carry curtain panels with a steel flange on each edge.
function pier(g,stations,colour,material=T.metal,lid=false){
  const {point,face,detail,finish:{trim,edge,ink}}=g
  const glass=material===T.curtain
  const corners=([h,x,z,r,d])=>[
    point(x-r,z-d,h),point(x+r,z-d,h),point(x+r,z+d,h),point(x-r,z+d,h)
  ]
  let below=corners(stations[0])
  for(let i=1;i<stations.length;i++){
    const next=corners(stations[i])
    for(let j=0;j<4;j++){
      const k=(j+1)%4
      face(below[j],below[k],next[k],next[j],j%2?edge:colour,j%2?T.metal:material,3,3)
    }
    const pin=([h,x,z,r,d],s,t)=>point(x+t*r,z+s*(d+.004),h)
    const lo=stations[i-1],hi=stations[i]
    if(glass){
      for(const s of signs){
        const flange=(t,w,near)=>face(pin(lo,s,t-w),pin(lo,s,t+w),pin(hi,s,t+w),pin(hi,s,t-w),
          trim,T.metal,1,2,near)
        for(const side of signs)flange(.914*side,.086,false)
        if(detail)for(const t of [-.42,0,.42])flange(t,.014,true)
      }
    }else if(material===T.metal&&!lid){
      // A deep intake line splits the broad outer face of each upright.
      const s=Math.sign(lo[2])
      face(pin(lo,s,-.254),pin(lo,s,.254),pin(hi,s,.254),pin(hi,s,-.254),ink,T.louver,
        1,Math.ceil((hi[0]-lo[0])*16))
    }
    below=next
  }
  if(lid)face(...below,trim,T.metal)
}

// Pairs of pointed arches spring from the intake deck and meet under the
// glazed top room. Two separate planes leave the central opening visible.
function portal(g){
  const {finish:{trim},phase}=g
  const foot=.627+.026*phase
  for(const x of signs){
    const shoulder=x*(foot-.042)
    pier(g,[[.534,shoulder,0,.049,.238],[.568,shoulder,0,.049,.238]],g.finish.ink,T.louver,true)
    for(const z of signs)pier(g,[
      [.172,x*foot,z*.274,.097,.103],
      [.551,x*(foot-.042),z*.261,.087,.079],
      [.687,x*.495,z*.207,.071,.071],
      [.857,x*.155,z*.125,.061,.054]
    ],trim)
  }
}

// Each wind tower has two solid piers and a dark, recessed intake beneath
// its own rain cap. The bridge through both towers is a glazed sky lobby.
function fork(g){
  const {finish:{trim,ink},phase}=g
  for(const side of signs){
    const head=side===1?.992:.859+.02*phase,x=side*.591
    for(const z of signs) pier(g,[
      [.17,x,z*.317,.111,.094],
      [.566,x,z*.308,.079,.072],
      [head-.038,x,z*.345,.083,.069]
    ],trim)
    pier(g,[[head-.138,x,0,.064,.318],[head-.037,x,0,.064,.318]],ink,T.louver)
    pier(g,[[head-.043,x,0,.112,.441],[head,x,0,.112,.441]],trim,T.metal,true)
  }
}

// Opposing folded glass blades feed back into a narrow central service
// spine. Give the lee blade a lower crest and turn the fold into the wind.
function sail(g){
  for(const side of signs){
    const h=side===1?.997:.654+.061*g.phase
    pier(g,[
      [.173,side*.473,0,.322,.331],
      [.199+h*.257,side*.512,side*.037,.278,.253],
      [.11+h*.628,side*.379,side*.067,.214,.17],
      [h,side*.13,side*.04,.089,.081]
    ],g.finish.glass,T.curtain,true)
  }
}

// The opposing diagonals pass on different radii at every crossing. Each
// starts behind the lower coping and ends inside the brass mast collar.
function lattice(g){
  const {point,face,finish:{trim,edge}}=g
  const curve=[[.174,.872],[.458,.82],[.758,.623],[.985,.088]]
  for(let i=0;i<8;i++){
    let last
    for(let j=0;j<curve.length;j++){
      const [h,r]=curve[j],hand=i%2?1:-1
      const theta=i*TAU/8+hand*j*(.489+.037*g.phase),a=Math.cos(theta),b=Math.sin(theta)
      const radius=r*(i%2?.928:1),width=j===3?.016:.051
      const p=(d,w)=>point(a*d-b*w,b*d+a*w,h)
      const row=[p(radius,-width),p(radius,width),p(radius-.054,width)]
      if(last){
        face(last[0],last[1],row[1],row[0],i%2?trim:edge,T.metal)
        face(last[1],last[2],row[2],row[1],edge,T.metal)
      }
      last=row
    }
  }
}

const frames={portal,sail,fork,lattice}

export function crownTruss(accent,base,face,detail){
  const {p,u,aspect,width,height,form,hand,phase,finish}=accent
  const map=basis(p,u),turn=width>aspect
  const point=(x,z,h)=>at(map((turn?z:x*hand)*aspect,(turn?x*hand:z)*width),base+h*height)
  frames[form]({point,face,detail,phase,finish})
}
