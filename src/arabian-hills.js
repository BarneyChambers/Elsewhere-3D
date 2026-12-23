import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {loggiaFaces} from './arabian-loggias.js'
import {screenAboveYard} from './arabian-roof-screens.js'
import {stoneEaves} from './arabian-stone-eaves.js'
import {cornerStones,ridgeFaces} from './arabian-ridges.js'

const sides=[-1,1],iron=0x353631
const stone=[0x937052,0x896956,0x927c6e,0x806659]
const panes=[0x96512d,0x2a686b,0xc28e4b,0x4b526b]

// A stone base carries the timber or rendered storeys above. Trace the
// existing cuts, including doors on an offset garage and glazed shops.
function baseCourse(tile,w,c,trim){
  const {len,q,u,windows,holes,y,dy}=w
  const cuts=windows.filter(o=>!o.level).map(o=>({x:o.x,w:o.w,b:o.base-y,h:o.h}))
  for(const h of holes)if(h.door)cuts.push(h)
  if(w.front&&!cuts.some(h=>h.door))cuts.push({x:w.mid,w:w.dw,b:0,h:2.37})
  cuts.sort((a,b)=>a.x-b.x)
  let x=0
  const panel=(l,r,b,h)=>{
    if(r-l>.014&&h>.015)tile.base.panel(q((l+r)/2,.029),u,y+b,r-l,h,c,T.ashlar,
      (r-l)*.442,h*.442,l*.442,b*.442)
  }
  for(const cut of cuts){
    const l=cut.x-cut.w*.5,r=cut.x+cut.w*.5
    panel(x,l,0,dy)
    panel(l,r,0,cut.b)
    panel(l,r,cut.b+cut.h,dy-cut.b-cut.h)
    x=r
  }
  panel(x,len,0,dy)
  tile.base.panel(q(len/2,.145),u,y+dy-.157,len,.167,trim,T.ashlar,len*.424,.11)
  tile.near.flat(q(len/2,.073),u,y+dy-.157,len,.145,scale(c,.718),T.ashlar)
}

// The gallery follows the hall windows. On taller frontages an upper
// tier steps back, sometimes over just two bays of the broader arcade.
function halls(a,w){
  const {gap,cols,levels,len,index,dy,y}=w
  if(index||gap<.873||cols<2||levels<2||dy<2.98)return []
  const pair=cols<3||cols===4&&a.variant===3
  const high=levels>=4&&a.variant!==2,step=len/cols
  const stack=high?[1,2]:[levels>2&&a.variant===1?levels-1:1]
  return stack.map((level,i)=>{
    const count=pair||i&&a.variant!==0?2:3
    const side=(a.seed>>>8)%2
    const first=Math.floor((cols-count+side)/2)
    const l=first*step+.122,r=(first+count)*step-.122
    const d=Math.min(gap-.138,1.293+.118*(a.pattern.tier%3))-i*.216
    const low=y+dy*level+.137,height=y+dy*(level+1)-.124
    return {count,first,step,d,l,r,low,height,level,spring:low+1.651}
  })
}

// The shoulders of the arch turn in outside the rectangular glass. Their
// height and intrados follow the actual opening, including a wide sash.
function arch(tile,w,o,bay,left,right,c,stone){
  const {q}=w,{height:top,spring,d}=bay
  const head=o.base+o.h+.009,shade=scale(c,.701)
  for(const sign of sides){
    const leg=sign<0?left:right,edge=o.x+sign*(o.w*.5+.016)
    const profile=[[leg,spring],[leg+(edge-leg)*.179,spring+.397],[edge,head],
      [o.x+(edge-o.x)*.551,head+.424*(top-head)],[o.x,top-.116]]
    const point=(i,z,band=0)=>{
      const [x,y]=profile[i]
      return at(q(x+sign*band*(i===0?0:1-i*.25),z),y+band)
    }
    const crest=i=>at(q(profile[i][0],d+.012),top)
    for(let k=0;k<4;k++){
      const p=point(k,d+.012),b=point(k+1,d+.012)
      tile.base.quad(p,b,crest(k+1),crest(k),stone,T.ashlar,.267,.391)
      tile.near.quad(p,point(k,d-.245),point(k+1,d-.245),b,shade,T.ashlar,.149,.19)
      tile.near.quad(point(k,d+.021),point(k+1,d+.021),point(k+1,d+.021,.104),point(k,d+.021,.104),
        k%2?c:stone,T.ashlar,.223,.088)
    }
  }
}

function arcade(tile,a,w,bay,used,finish){
  const {q,u,windows}=w,{l,r,count,step,d,first,low,height,level,spring}=bay
  const {wood}=finish,m=tile.base,n=tile.near,span=r-l,c=(l+r)/2
  const warm=!a.city.frozen&&!a.city.mountain
  const trim=a.trim,face=scale(trim,.834),shade=scale(trim,.641),base=low+.131
  const row=windows.filter(o=>o.level===level&&o.k>=first&&o.k<first+count)
  if(row.length!==count||row.some(o=>o.base<base+.5||o.base+o.h>height-.158))return
  m.flat(q(c,d/2),u,low,span,d,shade,T.slab)
  m.panel(q(c,d),u,low,span,.131,trim,T.ashlar,span*.43,.079)
  n.flat(q(c,d/2),u,base,span,d,face,T.ashlar)
  m.flat(q(c,d/2),u,height,span,d,face,T.ashlar,span*.47,d*.47)
  const line=base+.414
  m.panel(q(c,d-.053),u,base,span,.413,warm?wood:iron,warm?T.screen:T.iron,Math.round(span/.18),1)
  n.panel(q(c,d-.039),u,line,span,.054,wood,T.woodwork)
  for(const x of [l,r]){
    m.wall(q(x,.036),q(x,d),base,.461,iron,T.iron,Math.round(d/.181))
    m.wall(q(x,.036),q(x,d),spring,height-spring,shade,T.ashlar)
  }
  for(let k=0;k<=count;k++){
    const x=k===0?l+.093:k===count?r-.093:(first+k)*step
    m.box(q(x,d-.073),base,.186,spring-base,.183,trim,T.ashlar,u)
    for(const b of [base,spring-.131])n.box(q(x,d-.071),b,.249,.133,.237,face,T.ashlar,u)
    if(!w.store)for(const side of sides){
      const point=(t,b)=>at(q(x+side*.071,t),low+b)
      n.tri(point(.051,0),point(d-.11,0),point(.051,-.445),shade,T.ashlar)
    }
    if(!k)continue
    const prev=k===1?l:(first+k-1)*step,next=k===count?r:(first+k)*step
    arch(tile,w,row[k-1],bay,prev,next,stone[(a.block>>>7)%4],trim)
  }
  if((a.seed+level)%3===1){
    const o=row[(a.seed>>>9)%row.length]
    n.panel(q(o.x,d+.034),u,line-.512,o.w*.788,.51,panes[a.variant],T.rug)
  }
  for(const o of row)used.add(o)
}

// A coloured fan or paired lights sit in the masonry above the sash.
// The lower rail continues the jambs so the arch reads as one opening.
function fanlight(tile,a,w,o,trim,recess){
  const {base,h,x,w:width,k,level}=o,{q,u}=w,n=tile.near
  const bottom=base+h+.117,room=w.y+(level+1)*w.dy-bottom-(recess?.248:.117)
  if(room<.257)return
  const span=width+Math.min(.319,(w.len/w.cols-width)*.63)
  const paired=recess&&a.city.frozen||a.variant===2||a.variant===3&&level===w.levels-1
  const rise=Math.min(room,paired?.451:.674),r=span/(paired?4:2)
  const tint=(a.seed>>>9)%4
  const count=paired?4:6
  const d=Math.min(w.gap-.067,.283),m=recess?tile.base:n
  for(const cx of paired?[x-r,x+r]:[x]){
    const point=(i,size,z)=>{
      const t=Math.PI*i/count
      return at(q(cx+Math.cos(t)*r*size,d+z),bottom+Math.sin(t)*rise*size)
    }
    for(let i=0;i<count;i++){
      const color=panes[(tint+(k+level)%2+Math.min(i,count-1-i))%4]
      m.tri(at(q(cx,d),bottom),point(i,.766,0),point(i+1,.766,0),color,T.frosted)
      if(i)n.tri(at(q(cx,d+.016),bottom),point(i-.107,.801,.016),point(i+.107,.801,.016),trim,T.plaster)
      if(recess)n.quad(point(i,1,.009),point(i,1,-d),point(i+1,1,-d),point(i+1,1,.009),recess,T.ashlar)
      m.quad(point(i,.765,.009),point(i+1,.765,.009),point(i+1,1,.009),point(i,1,.009),trim,T.plaster)
    }
  }
  n.panel(q(x,d+.014),u,bottom-.016,span,.057,trim,T.plaster)
}

// One carved surround marks a secondary lane. The return stones sit
// outside the cut and support the patterned fan on a continuous lintel.
export function stoneWindow(tile,a,w,o,trim){
  const {q,u}=w,{x,base,h,level}=o,head=base+h,d=.283
  const step=w.len/w.cols,half=o.w*.5,span=o.w+.319
  if(w.cols<3||step-o.w<.643||w.y+(level+1)*w.dy-head<.632)return
  const m=tile.base,n=tile.near,shade=scale(trim,.718)
  for(const side of sides){
    const edge=x+side*half
    m.panel(q(edge+side*.08,d),u,base,.16,h,trim,T.ashlar)
    m.wall(q(edge),q(edge,d),base,h,shade,T.ashlar)
    n.wall(q(edge+side*.16),q(edge+side*.16,d),base,h,shade,T.ashlar)
    for(let i=1;i<=3;i++)n.panel(q(edge+side*.08,d+.012),u,base+i*h*.25-.08,.16,.16,shade,T.ashlar)
  }
  for(const b of [base-.117,head]){
    m.panel(q(x,d),u,b,span,.117,trim,T.ashlar)
    m.flat(q(x,d*.5),u,b,span,d,shade,T.ashlar)
    n.flat(q(x,d*.5),u,b+.117,span,d,trim,T.ashlar)
    for(const side of sides){
      const end=x+side*span*.5
      n.wall(q(end),q(end,d),b,.117,shade,T.ashlar)
    }
  }
  fanlight(tile,a,w,o,trim,shade)
  return o
}

export function hillFace(tile,a,w,finish,f){
  const {len,q,u,top,dy,levels,y,front,windows,pitched}=w,m=tile.base,n=tile.near
  const used=new Set(),face=stone[(a.block>>>7)%4],trim=scale(a.trim,1.03)
  baseCourse(tile,w,face,trim)
  for(const bay of halls(a,w))arcade(tile,a,w,bay,used,finish)
  const depth=Math.min(w.gap-.089,.292)
  for(let i=2;i<=levels;i++){
    const b=y+i*dy-.158
    m.panel(q(len/2,.077),u,b,len,.148,trim,T.limewash)
    n.panel(q(len/2,.088),u,b-.073,len,.067,face,T.ashlar,len*.577,.06)
  }
  if(!pitched&&(!w.fabric||w.store)){
    m.box(q(len/2,0),top,len,.731,.203,face,T.ashlar,u)
    m.box(q(len/2,0),top+.731,len,.12,.266,trim,T.ashlar,u)
  }
  const faceStone=(p,q,b,t,c)=>m.wall(p,q,b,t-b,c,T.ashlar)
  if(w.roof?.rise)stoneEaves(a,w,f,faceStone,tile)
  else{
    ridgeFaces(a,w,faceStone,tile)
    loggiaFaces(a,w,f,faceStone,null,tile,used,finish.wood)
    if(w.index>=2)screenAboveYard(tile,f,a,w)
  }
  if(front){
    cornerStones(tile,a,w)
    m.flat(q(len/2,depth/2),u,top-.172,len,depth,face,T.ashlar)
    n.panel(q(len/2,depth+.012),u,top-.154,len-.014,.145,face,T.fret,Math.ceil(len/.267),1)
    m.panel(q(len/2,depth),u,top-.172,len,.171,trim,T.ashlar,len*.428,.085)
    for(const o of windows)if(!used.has(o)&&!o.retail&&o.level<4)fanlight(tile,a,w,o,trim)
  }
  return used
}

export function hillOutline(a,w,quad,f,cap){
  const {q}=w
  if(w.roof?.rise)stoneEaves(a,w,f,quad)
  else{
    ridgeFaces(a,w,quad)
    loggiaFaces(a,w,f,quad,cap)
  }
  for(const {l,r,low,d,height,spring} of halls(a,w)){
    quad(q(l,d),q(r,d),low,low+.131,a.trim)
    quad(q(l,d+.012),q(r,d+.012),spring,height,a.trim)
    for(const x of [l,r])quad(q(x,.036),q(x,d),spring,height,scale(a.trim,.761))
  }
}
