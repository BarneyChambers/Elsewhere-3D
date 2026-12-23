import {at,dist2,dot,scale,sub} from './geo.js'
import {T} from './surfaces.js'

const sides=[-1,1]

// The rafters and louvre already occupy the first 14 cm of a gable.
// Seat the returns on the flat cornice, entirely outside the roof deck.
// Use each wing's own width and rise, including when two ridges land
// on a single long wall. Never close a hip, courtyard or internal join.
export function laneEnds(a,w,roof,tile,sky){
  if(!a.lane||!w.open||w.gap<=.73||w.front||w.len<4.24||!roof?.finish||!roof.rise||roof.shell||
    roof.pyramid||roof.utility||roof.main||a.lane==='village')return
  if(a.lane!=='shikumen'&&w.facing*w.facing>.41)return
  const {u,out,q,len}=w,start=q(0)
  for(const part of roof.parts||[roof]){
    if(part.pyramid||part.inset||part.rise<1.56||part.depth<4.24||part.span<1||!part.ps)continue
    const sign=dot(part.u,out)
    if(Math.abs(sign)<.999)continue
    const i=sign>0?1:0,p=part.ps[i],end=part.ps[3-i]
    if(roof.fireWalls?.some(v=>!v.p||dist2(v.p,p)<.016**2))continue
    const l=sub(p,start),r=sub(end,start)
    if(Math.abs(dot(l,out))>.016||Math.abs(dot(r,out))>.016)continue
    const x=dot(l,u),z=dot(r,u),lo=Math.min(x,z),hi=Math.max(x,z)
    if(lo<-.016||hi>len+.016||hi-lo<4.24)continue
    const half=(hi-lo)*.5,mid=(lo+hi)*.5
    const forward=u[0]*out[1]-u[1]*out[0]>0?1:-1
    // A warm tiled attic has an octagonal grille with a lower sill
    // and higher head than the rectangular louvre in colder districts.
    const round=!roof.parts&&roof.finish.ridge&&!roof.finish.cold
    const g={tile,sky,w,a,mid,half,forward,round,rise:part.rise,metal:roof.finish.skin===T.seam}
    if(a.lane==='timber')timberFrame(g)
    else endSteps(g)
    // The ordinary front and single-span attic already have vents.
    if(roof.parts&&roof.finish.ridge)endVent(g)
  }
}

const face=.178,back=.019,lip=.239

// Each free corner lifts over the outer end of a course of coping.
// The far mesh keeps the outer silhouette without the undersides.
function coping({tile,sky,a,w,metal},left,right,height,turn){
  const {q}=w,ink=a.roof,base=height-.154
  const tip=turn===0?.031:metal?.163:.243,knee=Math.min(.469,Math.abs(right-left)*.37)
  const l=turn<=0?tip:0,r=turn>=0?tip:0
  if(sky){
    const i=sky.point(q(left,lip),base,ink),j=sky.point(q(right,lip),base,ink)
    const k=sky.point(q(right,lip),height+r,ink),h=sky.point(q(left,lip),height+l,ink)
    sky.indices.push(i,j,k,k,h,i)
    return
  }
  const m=tile.base,s=Math.sign(right-left)
  m.quad(at(q(left,face),base),at(q(right,face),base),at(q(right,lip),base),at(q(left,lip),base),ink,T.slab)
  const rows=[[left,height+l]]
  if(l)rows.push([left+s*knee,height])
  if(r)rows.push([right-s*knee,height])
  rows.push([right,height+r])
  for(let j=1;j<rows.length;j++){
    const [a,h]=rows[j-1],[b,z]=rows[j],width=Math.abs(a-b)
    const p=at(q(a,lip),h),r=at(q(b,lip),z),x=at(q(a,back),h),y=at(q(b,back),z)
    m.quad(at(q(a,lip),base),at(q(b,lip),base),r,p,ink,T.seam,width/.255,1)
    m.quad(p,r,y,x,ink,metal?T.seam:T.greyTile,width/2.19,.138)
    if(h!==z){
      if(h>z)m.tri(at(q(a,back),height),x,y,ink,T.slab)
      else m.tri(at(q(b,back),height),x,y,ink,T.slab)
    }
  }
  m.wall(q(left,back),q(left,lip),base,height+l-base,ink,T.slab)
  m.wall(q(right,lip),q(right,back),base,height+r-base,ink,T.slab)
}

function endSteps(g){
  const {tile,sky,w,a,mid,half,rise,forward}=g
  const {q,top}=w,m=tile?.base,n=tile?.near
  const form=(a.block>>>8)%3
  const count=half<3.24||form===1&&half<4.93?1:half>5.2&&form===2?3:2
  const run=Math.min(half*(form===1?.647:.755),half-.987,half*(1-.692/rise))
  const lime=a.lane==='court'||a.tex===T.limewash
  const render=!lime&&!g.metal&&form===0
  const body=render?scale(a.trim,1.047):lime?a.c:scale(a.c,.947)
  const skin=lime||render?T.limewash:T.brick
  const stone=lime||render?scale(body,.746):a.trim,side=scale(body,.816)
  const foot=top+.011
  const wall=(l,r,b,h,c)=>{
    const p=q(l,face),e=q(r,face)
    if(m){
      const width=Math.abs(r-l)/2.55
      m.wall(p,e,b,h-b,c,skin,width,(h-b)/2.55)
      m.wall(q(r,back),q(l,back),b,h-b,side,skin,width,(h-b)/2.55)
    }else sky.quad(p,e,b,h,c)
  }
  const cheek=(x,sign,b,t)=>{
    if(!m)return
    const p=q(x,sign>0?face:back),e=q(x,sign>0?back:face)
    m.wall(p,e,b,t-b,side,skin,.071,(t-b)/2.55)
  }
  const tier=(l,r,b,h,turn)=>{
    const low=h-.154,band=Math.max(b+.034,h-.361)
    if(m){
      wall(l,r,b,band,body)
      m.wall(q(l,face),q(r,face),band,low-band,stone,T.ashlar,Math.abs(r-l)/2.11,.079)
      m.wall(q(r,back),q(l,back),band,h-band,side,skin)
    }else wall(l,r,b,low,body)
    coping(g,l,r,h,turn)
  }
  // A bridge of masonry over the recessed attic vent joins the two
  // rising shoulders. Retain the actual ridge and both roof slopes.
  // The cap's return ends below the existing raised ridge.
  const peak=top+rise+.081,base=top+rise*(g.round?.703:.648)
  const sill=top+rise*(g.round?.101:.167)
  const end=half-run
  for(const s of sides){
    const x=t=>mid+forward*s*(half-t)
    let prev=foot
    for(let i=0;i<count;i++){
      const l=i?run*i/count:.069,r=run*(i+1)/count
      const height=top+rise*r/half+.231
      tier(x(s<0?l:r),x(s<0?r:l),foot,height,s)
      cheek(x(l),s,prev,height-.154)
      if(n&&height-top>.674){
        const front=forward>0?w.u:[-w.u[0],-w.u[1]]
        n.box(q(x(l+.149),face+.003),height-.568,.192,.21,.021,stone,T.dressedStone,w.u,true)
        n.panel(q(x(l+.149),face+.019),front,height-.532,.124,.126,a.roof,T.fret)
      }
      prev=height
    }
    const edge=mid+forward*s*end,jamb=mid+forward*s*.762
    if(!sky||sky.detail){
      wall(s<0?edge:jamb,s<0?jamb:edge,foot,base,body)
      cheek(jamb,-s,sill,base)
    }
    cheek(edge,s,prev,peak-.154)
  }
  if(!sky||sky.detail)wall(mid-forward*.762,mid+forward*.762,foot,sill,body)
  tier(mid-forward*end,mid+forward*end,sky&&!sky.detail?foot:base,peak,0)
  if(m){
    m.flat(q(mid,(face+back)*.5),w.u,sill,1.524,face-back,stone,T.slab)
    const rim=(s,d)=>at(q(mid+s*forward*.762,d),base)
    m.quad(rim(-1,back),rim(1,back),rim(1,face),rim(-1,face),side,T.slab)
  }
}

// Through beams and short posts support successive courses of purlins.
// Leave the central opening and its sill visible between the inner posts.
function timberFrame({tile,sky,w,a,mid,half,rise,forward,round}){
  const {q,u,top}=w
  const beam=(l,r,b,t,d)=>{
    if(tile)tile.base.box(q(mid+(l+r)*.5,(d+.012)*.5),top+b,r-l,t-b,d-.012,a.ink,T.woodwork,u,true)
    else sky.quad(q(mid+(forward>0?l:r),d),q(mid+(forward>0?r:l),d),top+b,top+t,a.ink)
  }
  const tie=Math.min(.334,rise*(round?.116:.178)),end=half*(1-(tie+.062)/rise)
  beam(-end,end,tie-.154,tie,.203)
  const collar=rise*.699,full=rise>(round?2.26:1.91)&&half>3.18
  if(full){
    const offset=half*.29
    beam(-offset,offset,collar-.137,collar,.221)
    beam(-.081,.081,collar,rise*(1-.081/half)-.054,.172)
  }
  for(const s of sides){
    for(const x of [s*.819,s*half*.557]){
      const h=rise*(1-(Math.abs(x)+.073)/half)
      const ceiling=full&&Math.abs(x)<1?collar-.137:h-.029
      beam(x-.073,x+.073,tie,ceiling,.185)
      if(tile)tile.near.box(q(mid+x,.15),top+tie,.289,.089,.146,a.trim,T.wood,u)
    }
  }
}

function endVent({tile,sky,w,a,mid,rise,forward}){
  const {q,u,top}=w,base=top+rise*.268,h=Math.min(.613,rise*.296)
  if(!tile){
    if(sky.detail)sky.quad(q(mid-.554,.034),q(mid+.554,.034),base,base+h,a.ink)
    return
  }
  const m=tile.base,n=tile.near,front=forward>0?u:[-u[0],-u[1]]
  m.panel(q(mid,.034),front,base,1.108,h,a.ink,T.woodwork)
  m.panel(q(mid,.046),front,base+.063,.916,h-.126,0x293232,T.louver)
  for(let i=-1;i<=1;i++)n.panel(q(mid+i*.241,.062),front,base+.052,.039,h-.104,a.trim,T.wood)
  n.box(q(mid,.078),base-.062,1.267,.078,.124,a.trim,T.dressedStone,u,true)
}
