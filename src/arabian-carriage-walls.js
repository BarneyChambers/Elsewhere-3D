import {at,dot,scale,sub} from './geo.js'
import {T} from './surfaces.js'
import {pointedArch} from './arabian-souk.js'

// A parked car occupies two or three ground-floor bays. Its long side
// can leave a wholly blank wall to the lane. Measure from the real car
// door, including when a kitchen wing continues beyond the partition.
export function carriageWall(f,a,w,g){
  const {quarter,city}=a
  if(!g||!w.home||w.front||w.dock||w.bay||w.store||w.gap<.741||w.dy<3.08||w.levels>2||
    quarter?.region!=='ar'||city?.lang!=='ar'||a.glazed||f.split||f.wing||
    !['courts','villas','hillside'].includes(quarter.district))return
  const {q,out,u,len}=w,v=sub(g.door,q(0))
  const along=dot(g.out,u),setback=-dot(v,out)-g.width*.5
  if(Math.abs(along)<.999||setback<.026||setback>.227)return
  const entrance=dot(v,u),end=entrance-along*g.d
  // Keep the corner downpipe and its rain barrel, the shutter head
  // and the full width of an open window's timber leaves.
  let l=Math.max(.782,Math.min(entrance,end)+.063)
  let r=Math.min(len-.782,Math.max(entrance,end)-.063)
  const centre=(l+r)/2
  const reserve=o=>{
    if(o.x<centre)l=Math.max(l,o.x+o.w*.5+.629)
    else r=Math.min(r,o.x-o.w*.5-.629)
  }
  for(const o of w.holes){
    if(o.door)return
    reserve(o)
  }
  for(const o of w.windows)if(!o.level)reserve(o)
  if(r-l<4.887)return
  const hill=quarter.district==='hillside',cold=city.frozen||city.mountain
  const boards=f.tags['building:material']==='wood'&&!hill
  const phase=((a.seed>>>6)+(a.block>>>11))%4
  const count=boards?4:phase===2||r-l<5.363?2:3
  const post=boards?.158:hill?.391:cold?.348:.277
  const step=(r-l-post)/count,reach=boards?.159:cold?.204:.221
  const sill=w.y+(cold?.887:.714),head=w.y+Math.min(w.dy-.477,cold?2.847:2.757)
  const rise=boards?.479:Math.min(.863,(step-post)*(hill?.446:.391))
  return {l,r,cold,hill,boards,count,post,step,reach,sill,head,rise,phase}
}

function grille(tile,w,s,finish,x,width){
  const {q,u}=w,m=tile.base,n=tile.near
  const {cold,boards,head,rise,phase}=s,{wood,glaze}=finish
  const base=head-rise-(boards?.15:.179)
  const span=boards?width:Math.min(width*.648,1.125)
  const height=boards?.527:cold?.273:.408
  const c=boards||cold?wood:glaze
  const repeat=Math.ceil(span/.144)
  // A high vent sits against opaque render. Keep it much shallower
  // than a house sash, with no glazing, light or second room behind it.
  m.panel(q(x,.083),u,base,span,height,scale(wood,.64),T.louver,1,1)
  if(!cold)n.panel(q(x,.102),u,base,span,height,c,T.screen,repeat,boards?3:2)
  else n.panel(q(x,.098),u,base,.063,height,finish.stone,T.woodwork)
  for(const y of [base-.058,base+height])n.panel(q(x,.116),u,y,span+.103,.058,c,T.woodwork)
  if(!boards&&phase%2===0)n.panel(q(x,.092),u,s.sill+.045,width-.122,.174,glaze,T.azulejo,repeat,1)
}

// Recesses between the piers stay blind. Timber service wings have
// mitred braces below their long ventilation strip. Stone wings carry
// small pointed relieving arches with alternating cut-stone bands.
export function carriageBays(tile,f,a,w,finish){
  const s=carriageWall(f,a,w,tile.garages?.get(f.id)?.g)
  if(!s)return
  const {q,u}=w,{wood,stone}=finish,m=tile.base,n=tile.near
  const {l,r,cold,hill,boards,count,post,step,reach:d,sill,head,rise}=s
  const x=(l+r)/2,span=r-l,foot=w.y+.007
  const face=boards?wood:stone,tex=boards?T.woodwork:T.ashlar
  const inside=scale(face,.691),wall=scale(a.c,boards?.821:hill?.645:.754)
  const spring=head-rise-.074,cap=d+(cold?.047:.073)
  m.panel(q(x,.061),u,sill,span,head-sill,wall,boards?T.boards:hill?T.ashlar:T.limewash,span*.543,.97)
  m.panel(q(x,d),u,foot,span,sill-foot,scale(stone,.818),T.ashlar,span*.611,(sill-foot)*.561)
  m.flat(q(x,d/2),u,sill,span,d,stone,T.ashlar,span*.542,.121)
  n.panel(q(x,d+.011),u,sill-.097,span,.097,face,tex,span*.552,.066)
  for(const end of [l,r]){
    m.wall(q(end),q(end,d),foot,head-foot,inside,tex)
    n.wall(q(end),q(end,cap),head,.109,face,tex)
  }
  for(let i=0;i<=count;i++){
    const edge=l+i*step,t=edge+post
    m.panel(q(edge+post/2,d),u,sill,post,head-sill,face,tex,post*.453,(head-sill)*.568)
    if(!boards)n.panel(q(edge+post/2,d+.017),u,spring-.084,post+.113,.093,a.trim,T.ashlar,.23,.051)
    if(i===count)continue
    const end=edge+step,width=end-t,c=(t+end)/2
    for(const x of [t,end]){
      m.wall(q(x,.061),q(x,d),sill,spring-sill,inside,tex)
      if(boards)n.tri(at(q(x,d),spring-.356),at(q(x,d),spring-.071),at(q(x+(c-x)*.579,d),spring-.071),face,tex)
    }
    if(boards){
      for(const x of [t,end])m.wall(q(x,.061),q(x,d),spring,head-spring,inside,tex)
      n.panel(q(c,d),u,spring-.071,width,.085,wood,T.woodwork)
    }else pointedArch(tile,q,c,width/2,.061,d,spring,rise,face,a.trim,.066)
    grille(tile,w,s,finish,c,width)
  }
  m.flat(q(x,cap/2),u,head,span,cap,inside,tex,span*.54,.141)
  m.panel(q(x,cap),u,head,span,.109,face,tex,span*.54,.056)
  m.flat(q(x,cap/2),u,head+.109,span,cap,face,tex,span*.54,.141)
  n.flat(q(x,d/2),u,foot,span,d,inside,T.ashlar)
}
