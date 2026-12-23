import {estateCap} from './chinese-estate-caps.js'
import {transfer,beamDrop} from './chinese-estate-wings.js'
import {laneGable} from './chinese-lane-gables.js'
import {hipReturn} from './chinese-hip-returns.js'
import {laneEnds} from './chinese-lane-ends.js'
import {estateFrame} from './chinese-estate-frames.js'
import {bounds,dist,dot,hits,pad,scale,sub,unit} from './geo.js'
import {bankFront} from './chinese-banks.js'
import {pavedWell,courtProfile,courtOutline} from './chinese-court-roofs.js'
import {rearYard,serviceGallery} from './chinese-rear-plan.js'
import {gardenBays} from './chinese-housing.js'
import {windowCode,windowStyles} from './horizon-windows.js'
import {gallerySpan,laneCanopy,quayCanopy} from './chinese-eaves.js'

// Water polygons can be much larger than a city block. Avoid inserting
// a coastline into every cell of the building grid. Keep original rings,
// including islands, for the same two-bay sight test as the street mesh.
const shores=new WeakMap()
function bankSurvey(f,blocks,nearby){
  if(!blocks)return
  let banks=shores.get(blocks)
  if(!banks){
    banks=blocks.filter(g=>g.kind==='area'&&g.tags.water)
    shores.set(blocks,banks)
  }
  if(!banks.length)return
  const box=f.box||bounds(f.p),search=pad(box,25.12)
  const local=banks.filter(g=>hits(g.box,search))
  if(local.length)return {box,blocks:nearby===blocks?blocks:nearby.concat(local)}
}

// Each run uses the wall's own bay and floor indices. Leave the garden
// towers' light wells open above the last level, also on the rear facade.
function housing(a,w,draw){
  const {point,quad,indices,detail,far}=draw
  const {q,y,top,dy,levels,len,front,store}=w
  const plan=gardenBays(a,w,draw.cap)
  const {stacks,phase,masonry,band,depth:d,tall,older}=plan
  const first=front&&store?2:1,bottom=y+first*dy-.1
  if(levels<=first||tall&&!stacks.length||far&&!tall&&!front&&w.facing>-.67)return
  const line=phase%3!==0&&!older
  const face=(x,z,p,b,t,c,m)=>quad(q(x,z),q(p,z),b,t,c,m)
  if(!far||!tall)face(0,.153,len,top-.337,top+.019,older?scale(a.c,.666):masonry)
  if(detail||!far&&front){
    const i=tall?levels-plan.upper:1,h=y+i*dy
    if(i>=first)face(0,.224,len,h-(tall?beamDrop(plan,i,w):.123),h+(tall?.626:.118),masonry)
  }
  // The projection begins above the shop or communal entrance. Use
  // the same column and storey numbers as the street's window cuts.
  const pane=tall?(plan.order===1?plan.wings.stock.glass:masonry):older?scale(a.c,.677):line?0x597380:scale(a.c,.842)
  const style=line?windowStyles.loggia:windowStyles.balcony
  const corner=(x,h,col,row,closed)=>point(q(x,d),h,closed?plan.unit.palette.tile:pane,6,
    windowCode(closed?windowStyles.loggia:style,a.seed+3*w.index,levels,col,row))
  if(plan.unit?.landing){
    const {landing:{l,r,start,end},palette}=plan.unit
    const cell=(x,h,col,row)=>point(q(x,.283),h,palette.tile,6,
      windowCode(windowStyles.compound,a.seed,levels,col,row))
    const i=cell(l,bottom,start,first),j=cell(r,bottom,end,first)
    const k=cell(r,top,end,levels),last=cell(l,top,start,levels)
    indices.push(i,j,k,k,last,i)
  }
  for(const bay of stacks){
    const {left:l,right:r,first:x0,last:x1,enclosed}=bay
    const i=corner(l,bottom,x0,first,enclosed),j=corner(r,bottom,x1,first,enclosed)
    const k=corner(r,top,x1,levels,enclosed),end=corner(l,top,x0,levels,enclosed)
    indices.push(i,j,k,k,end,i)
    if(tall)estateFrame(w,plan,bay,bottom,null,draw)
    else{
      for(const x of [l,r])quad(q(x,.018),q(x,d),bottom,top,enclosed?plan.unit.palette.tile:older?masonry:band)
      if(detail){
        const width=older?.102:.157
        for(const x of [l,r-width])face(x,d+.015,x+width,bottom,top,older?a.ink:band)
      }
      face(l,d+.018,r,top-.185,top+.06,older?masonry:band)
    }
    if(detail)for(let i=first;i<levels;i++){
      const h=y+i*dy
      if(tall){
        if(transfer(plan,i,levels))face(l,d+.036,r,h-beamDrop(plan,i,w),h+.72,band)
      }else face(l,d+.036,r,h-.115,h+(enclosed?.161:older?.286:.189),enclosed?plan.unit.palette.ceramic:older?band:masonry)
    }
  }
}

// Collapse the two tile slopes to a single plane but retain the actual
// ridge height, projecting lip and upturned ends of a swept street eave.
function eave(a,w,y,depth,lift,{point,indices,detail,far}){
  const {q,len}=w,inset=a.quay?.063:0,span=len-inset*2
  if(far&&!w.river){
    const h=y-depth*.266-.08
    const i=point(q(inset),y+.042,a.roof),j=point(q(inset,depth),h,a.ink)
    const k=point(q(len-inset,depth),h,a.ink),l=point(q(len-inset),y+.042,a.roof)
    indices.push(i,j,k,k,l,i)
    return
  }
  const end=Math.min(1.07,span*.211)
  let last
  function row(x,rise){
    const edge=q(x,depth),h=y-depth*.266+rise
    const i=point(q(x),y+.042,a.roof),j=point(edge,h,a.roof),k=point(edge,h-.161,a.ink)
    if(last){
      const [u,v,t]=last
      indices.push(u,v,j,j,i,u,v,t,k,k,j,v)
    }
    last=[i,j,k]
  }
  const curl=lift>.133&&(detail&&w.front||w.river)
  row(inset,curl?lift:0)
  if(curl){
    row(inset+end,0)
    row(len-inset-end,0)
  }
  row(len-inset,curl?lift:0)
}

function gallery(a,w,depth,{quad}){
  const {q,y,dy,levels,front,store}=w
  const first=front&&store?2:1,last=Math.min(levels-1,5)
  if(last<first)return
  const {width,x}=gallerySpan(a,w),l=x-width/2,r=x+width/2
  const d=depth-.222,walkup=a.quay==='walkup',ink=walkup?0x656462:a.ink
  const high=walkup?.887:.706+.041*(a.pattern.columns%3)
  const bottom=y+first*dy-.112,top=y+(last+1)*dy-depth*.242-.163
  for(const px of w.river?[l,x-.073,r-.146]:[l,r-.146])quad(q(px,d+.003),q(px+.146,d+.003),bottom,top,ink)
  for(let j=first;j<=last;j++){
    const h=y+j*dy
    quad(q(l,d-.081),q(r,d-.081),h-.112,h+high,scale(a.trim,1.29))
    if(w.river){
      quad(q(l,d-.033),q(r,d-.033),h+high,h+high+.093,ink)
      for(const px of [l,r])quad(q(px,.069),q(px,d-.081),h-.112,h+high,a.trim)
    }
  }
}

function terraces(a,w,draw,roof){
  const {q,len,y,top,dy,levels,front,river}=w
  const {quad,detail,far}=draw
  const timber=a.quay?a.quay!=='walkup':a.lane!=='shikumen'
  const ink=timber?a.ink:a.quay?0x89847b:scale(a.trim,.84)
  const canopy=a.quay?quayCanopy(a,w):laneCanopy(a,w)
  if(canopy&&(!a.quay||canopy.sweep))eave(a,w,top-(a.quay?.024:.029),canopy.depth,canopy.lift,draw)
  else if(!hipReturn(a,w,roof,null,draw))quad(q(0,.151),q(len,.151),top-.226,top+.015,ink)
  if(far&&!river)return
  if(levels>1&&(front||river||detail&&w.facing<-.66)){
    for(let j=1;j<levels;j++){
      const h=y+j*dy
      quad(q(0,.15),q(len,.15),h-.155,h+.094,ink)
    }
  }
  if(timber&&(detail&&front||river)){
    for(const x of [.015,len-.206])quad(q(x,.118),q(x+.191,.118),y+.112,top,ink)
  }
  if(!a.quay||!canopy.veranda||canopy.depth<.948||len<3.22)return
  if(river&&!front&&levels>1)eave(a,w,y+dy+.044,canopy.depth,.141,draw)
  gallery(a,w,canopy.depth,draw)
}

export function chineseOutline(f,a,base,height,levels,origin,vertex,indices,{wall,blocks,nearby,roof}){
  const home=!a.quay&&!a.lane
  const p=f.p[0],range=dist(p,origin),axis=unit(sub(f.p[1],p))
  const detail=range<451,far=range>786
  const bank=a.quay&&bankSurvey(f,blocks,nearby)
  const store=nearby?.some(g=>g.id===f.id+'/business')
  const point=(p,y,c,m=78,code)=>vertex(p[0]-origin[0],y,p[1]-origin[1],c,m,code)
  if(pavedWell(f))courtOutline(f.holes[0],courtProfile(a),base+height,point,indices)
  if(home&&levels<2)return
  const quad=(p,q,b,t,c,m)=>{
    const i=point(p,b,c,m),j=point(q,b,c,m),k=point(q,t,c,m),l=point(p,t,c,m)
    indices.push(i,j,k,k,l,i)
  }
  const cap=home&&levels>=8?estateCap(f,a):undefined
  const draw={point,quad,indices,detail,far,cap}
  for(let i=0;i<f.p.length;i++){
    const w=wall(i)
    if(!w||w.gap<=.581)continue
    // The camera may move 222 m on either axis before the panorama
    // recentres. Omit only back faces that stay behind the full sweep.
    if(dot(sub(origin,f.p[i]),w.out)<-324)continue
    w.front=i===0
    w.open=w.gap>.73
    w.facing=dot(w.u,axis)
    w.store=store
    w.plaza=store&&!w.front&&w.len>4.28&&w.facing<-.71
    w.pitched=!!roof?.rise
    w.river=!!(bank&&bankFront(bank,w))
    w.y=base
    w.dy=height/levels
    w.top=base+height
    if(w.front&&a.lane==='shikumen')laneGable(a,w,roof,null,draw)
    else if(!w.front&&a.lane)laneEnds(a,w,roof,null,draw)
    if(home)housing(a,w,draw)
    else terraces(a,w,draw,roof)
    if(!home&&!far&&i===4&&f.p.length===8&&rearYard(f)){
      const gallery=serviceGallery(a,w)
      if(gallery){
        const {x,span,d,stone}=gallery,h=base+w.dy
        quad(w.q(x-span*.5,d),w.q(x+span*.5,d),h-.118,h+.655,stone?0x766d61:a.ink)
      }
    }
  }
}
