import {at,clamp,scale} from './geo.js'
import {T} from './surfaces.js'
import {eaveSection} from './arabian-stone-eaves.js'

// Windward houses close the attic with rain shutters. On warmer shores,
// the deeper, open lattice sits in the shade of a broad timber hood.
// Rest it on an existing rawshan or directly on the cottage cornice.
function lofts(a,w,s,seats,wood){
  const cold=a.city?.frozen||a.city?.mountain
  const run=s.r-s.l,family=((a.block>>>5)+(a.seed>>>9)%3)%4
  const twin=run>6.42&&family===0
  const rise=Math.min(s.h*(cold?.834:.918),2.33)
  const right=a.seed&8
  const openings=[]
  if(seats.length){
    const side=right?seats.at(-1):seats[0]
    for(const seat of twin&&seats.length>1?[seats[0],seats.at(-1)]:[side]){
      const mid=(seat.l+seat.r)/2
      const half=Math.min((seat.r-seat.l)*.424,3.671)
      const l=Math.max(s.l,mid-half),r=Math.min(s.r,mid+half)
      if(r-l>1.28)openings.push({l,r,seat})
    }
  }else if(twin&&!s.gable){
    openings.push({l:s.l+.123,r:s.l+run*.367},{l:s.r-run*.367,r:s.r-.123})
  }else{
    const length=Math.min(7.47,run*(s.gable?.637:family===1?.442:.757))
    const offset=s.gable||family===3?.5:right?.786:.214
    const l=s.l+offset*(run-length)
    openings.push({l,r:l+length})
  }
  return openings.map(({l,r,seat},i)=>{
    const h=rise*(i&&family===0?.831:1)
    const depth=seat?seat.d-.123:.293
    const edge=seat?seat.d+.079:Math.min(w.gap*.449,cold?.529:.783)
    return {l,r,h,depth,edge,cold,wood:seat?.wood??wood,base:seat?0:Math.min(h*.217,.179)}
  })
}

// Boards on the end walls of the ventilated gallery return all the way
// behind the two end stiles. The cap shares its four measured corners
// with the distant mesh, including a fall towards the drip edge.
function airRoom(tile,a,w,loft,face,cap){
  const {l,r,depth,edge,h,base,cold,wood}=loft
  const {top,q,u,out}=w,back=base>0?.149:.321,b=top+base
  const width=r-l,c=(l+r)/2,shade=scale(wood,.661),rim=scale(wood,1.447)
  const count=clamp(Math.round(width/(cold?.714:.889)),2,9)
  const high=top+h,fall=(edge-back)*(cold?.119:.057)
  const lip=high-fall,thick=Math.min(h*.214,.147)
  const outer=lip-thick,inner=high-thick
  const head=inner-fall*(depth-back)/(edge-back)
  const l0=l-.067,r0=r+.067
  const roof=cold?rim:scale(a.trim,.908)
  const fore=face(q(l0,edge),q(r0,edge),outer,lip,roof,T.woodwork,width*.42,.11)
  const rear=face(q(l0,back),q(r0,back),inner,high,roof,T.woodwork,width*.42,.11)
  if(cap)cap(fore,rear)
  face(q(l,depth),q(r,depth),b,head,wood,cold?T.louver:T.screen,
    cold?count:Math.ceil(width/.174),cold?1:Math.ceil((head-b)/.174))
  if(tile||depth-back>.26)for(const x of [l,r])face(q(x,back),q(x,depth),b,head,shade,T.boards)
  if(!tile)return
  const m=tile.base,n=tile.near,point=(x,d,y)=>at(q(x,d),y)
  const drain=fall/(edge-back),length=Math.hypot(1,drain)
  const cover=(y,z,tint,s)=>m.quad(point(l0,back,y),point(r0,back,y),point(r0,edge,z),point(l0,edge,z),
    tint,T.boards,width,edge-back,[out[0]*drain*s,s,out[1]*drain*s])
  cover(high,lip,roof,1/length)
  cover(inner,outer,shade,-1/length)
  if(cold)m.wall(q(r,back),q(l,back),b,inner-b,shade,T.boards)
  for(const x of [l0,r0]){
    m.quad(point(x,back,inner),point(x,edge,outer),point(x,edge,lip),point(x,back,high),roof,T.woodwork)
  }
  for(const x of [l,r]){
    n.tri(point(x,back,head),point(x,depth,head),point(x,back,inner),shade,T.boards)
  }
  const rail=Math.min(.113,(head-b)*.26)
  m.panel(q(c,depth+.016),u,b,width,rail,rim,T.woodwork)
  for(let i=0;i<=count;i++){
    const x=l+.059+(width-.118)*i/count
    m.panel(q(x,depth+.008),u,b,.118,head-b,rim,T.woodwork)
    if(i===0||i===count||head-b>.673){
      n.tri(point(x,depth+.012,head),point(x,edge-.032,outer),
        point(x,depth+.012,head-Math.min(.273,(head-b)*.654)),wood,T.woodwork)
    }
  }
  if(head-b>.536){
    n.panel(q(c,depth+.021),u,head-.201,width,.191,scale(a.trim,.85),T.fret,Math.ceil(width/.194),1)
    n.panel(q(c,edge+.008),u,outer+.025,width,.076,wood,T.woodwork)
  }
}

export function portEaves(a,w,f,seats,wood,tile,quad,cap){
  const section=eaveSection(w,f,tile?.blocks)
  if(!section)return
  const {q,u,top,index}=w,{l,r,h,gable,atRight}=section
  const m=tile?.base,stone=scale(a.trim,.926),shadow=scale(stone,.711)
  const face=tile?(p,r,b,t,c,tex,uw,uh)=>m.wall(p,r,b,t-b,c,tex,uw,uh):
    (p,r,b,t,c)=>quad(p,r,b,t,c)
  const ledge=(left,right,height,shelf=false,openEnd)=>{
    const span=right-left
    if(span<.012)return
    const d=index?.291:.329,back=.149,x=(left+right)/2,t=top+height
    face(q(left,d),q(right,d),top-.022,t,stone,T.limewash)
    if(!m)return
    if(index)m.flat(q(x,d/2),u,top-.022,span,d,shadow,T.slab)
    m.wall(q(right,back),q(left,back),top+.042,height-.042,shadow,T.limewash)
    m.flat(q(x,(d+back)/2),u,t,span,d-back,a.trim,T.ashlar)
    if(!shelf&&height>.273)tile.near.panel(q(x,d+.008),u,t-.143,span,.077,wood,T.woodwork)
    for(const end of [left,right]){
      if(end===openEnd||shelf&&end>l+.012&&end<r-.012)continue
      m.wall(q(end,back),q(end,d),top+.042,height-.042,shadow,T.limewash)
    }
  }
  if(index){
    const height=Math.min(h*(gable?.968:.802),2.314)
    const shoulder=height*(gable?.726:.829),start=l+(r-l)*(atRight?.723:.277)
    ledge(l,start,atRight?height:shoulder,false,atRight?undefined:start)
    ledge(start,r,atRight?shoulder:height,false,atRight?start:undefined)
    if(height>.863){
      const width=Math.min((r-l)*.535,5.28),centre=atRight?(l+start)/2:(start+r)/2
      const count=Math.max(2,Math.round(width/1.07)),step=width/count
      const rise=Math.min(height*.449,.974),b=top+height-rise-.214
      const left=centre-width/2
      face(q(left,.302),q(centre+width/2,.302),b,b+rise,wood,T.louver,count,1)
      if(!m)return
      for(let i=0;i<=count;i++)m.panel(q(left+step*i,.313),u,b,.104,rise,stone,T.woodwork)
      m.panel(q(centre,.324),u,b-.093,width+.198,.101,scale(wood,1.263),T.woodwork)
    }
    return
  }
  const rooms=lofts(a,w,section,seats,wood)
  let start=l
  for(const room of rooms){
    const high=Math.min(room.h*.391,.781)
    ledge(start,room.l,high)
    if(room.base)ledge(room.l,room.r,room.base,true)
    airRoom(tile,a,w,room,face,cap)
    start=room.r
  }
  ledge(start,r,Math.min(h*.294,.674))
}
