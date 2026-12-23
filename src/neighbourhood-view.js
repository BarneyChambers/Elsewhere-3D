import {add,area,clamp,dist,Grid,normal,pad,scale,sub,unit} from './geo.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {estateApartment,estateOutline,exposedFloor} from './russian-panels.js'
import {timberHome,timberOutline} from './russian-verges.js'
import {estateRow,lowRoofOutline,timberWalkup} from './russian-row-roofs.js'
import {atticOutline,perimeterBlock,streetOrder} from './russian-attics.js'
import {T} from './surfaces.js'
import {exchangeOffice,exchangeFinish,exchangeOutline} from './russian-exchange.js'
import {estateHousing,gardenBays} from './chinese-housing.js'
import {courtOutline} from './arabian-skyline.js'
import {portOutline} from './arabian-port.js'
import {hillOutline} from './arabian-hills.js'
import {villaOutline} from './arabian-villa-forms.js'
import {boulevardOutline} from './arabian-offices.js'
import {officeBays} from './commercial-towers.js'
import {projection} from './neighbourhood-walls.js'
import {shopParapet} from './chinese-shophouses.js'

// Use the same outward wall frame in metres as the walkable building.
// Keep the phase tied to the wall index through changes of origin.
export function outsideWall(f,index,levels,blocks){
  const a=f.p[index],b=f.p[(index+1)%f.p.length]
  const len=dist(a,b)
  if(len<2.62)return
  const flip=area(f.p)>0?-1:1,u=unit(sub(b,a)),out=normal(u).map(x=>x*flip)
  const cols=clamp(Math.floor(len/2.7),1,28)
  const q=(x,d=0)=>add(add(a,u,x),out,d)
  const w={q,len,u,out,index,cols,levels}
  w.gap=projection(f,w,blocks)
  return w
}

function housing(w,a,base,top,quad){
  const {stacks,phase,masonry,band,up,depth:d}=gardenBays(a,w)
  const {q}=w
  const lid=top+up,bottom=base+(top-base)/w.levels-.1
  const line=phase%3!==0
  for(const {left:l,right:r} of stacks){
    const face=(x,z,p,b,y,c,m)=>quad(q(x,z),q(p,z),b,y,c,m)
    // Group the windows into one shaded, inhabited face. Project the
    // returns, top rail and side piers separately so the sky shows through.
    face(l,d,r,bottom,top,scale(a.c,line?.741:.871),6)
    for(const x of [l,r])quad(q(x,.018),q(x,d),bottom,lid,band)
    for(const x of [l,r-.157])face(x,d+.015,x+.157,bottom,lid,band)
    face(l,d+.024,r,lid-.301,lid+.013,band)
    if(!line)face(l+.195,d+.029,r-.195,lid-.265,lid-.209,0xf8b35d,79)
    face(l,d+.018,r,top-.185,top+.06,masonry)
  }
}

// The panorama can include thousands of buildings. Index it once to
// check each apron against the same nearby lots as the street mesh.
const surveys=new WeakMap()
function vicinity(f,blocks){
  if(!f.box||!blocks||blocks.length<128)return blocks
  let grid=surveys.get(blocks)
  if(!grid){
    grid=new Grid(38)
    for(const g of blocks)if(g.box&&(g.kind==='area'&&g.tags.building||g.kind==='point'&&g.id.endsWith('/business')))
      grid.add(g.box,g)
    surveys.set(blocks,grid)
  }
  return grid.query(pad(f.box,2.16))
}

// Only the large projections, colour changes and occupied skylights
// need vertices beyond the street mesh. Keep low roofs to the roof pass.
export function districtOutline(f,a,base,height,levels,origin,vertex,indices,blocks,roof,venue){
  if(a?.arcade){
    if(levels<2||roof?.rise||a.arcade==='beam')return
    const w=outsideWall(f,0,levels,vicinity(f,blocks))
    if(!w)return
    const point=(p,c)=>vertex(p[0]-origin[0],p[1],p[2]-origin[1],c,78)
    shopParapet(a,{...w,top:base+height},(p,q,r,s,c)=>{
      const i=point(p,c),j=point(q,c),k=point(r,c),l=point(s,c)
      indices.push(i,j,k,k,l,i)
    })
    return
  }
  if(exchangeOffice(a?.quarter)){
    if(levels<4)return
    const w=outsideWall(f,0,levels,vicinity(f,blocks))
    if(w)exchangeOutline(a,{...w,top:base+height},exchangeFinish(a,fabricFor(f.tags)),origin,vertex,indices)
    return
  }
  const perimeter=perimeterBlock(a?.quarter)
  if(perimeter&&a.tex!==T.siding){
    if(levels<2)return
    if(estateRow(a.quarter)){
      const w=outsideWall(f,0,levels,vicinity(f,blocks))
      if(w)lowRoofOutline(a,{...w,roof,top:base+height},origin,vertex,indices)
      return
    }
    const t=streetOrder(a,fabricFor(f.tags))
    if(t.plain&&!t.shop)return
    const w=outsideWall(f,0,levels,vicinity(f,blocks))
    if(w)atticOutline(a,w,t,base+height,origin,vertex,indices)
    return
  }
  if(timberHome(a?.quarter)||perimeter){
    if(!roof?.rise||f.tags['roof:shape']!=='gabled')return
    const nearby=vicinity(f,blocks)
    for(let i=0;i<f.p.length;i++){
      const w=outsideWall(f,i,levels,nearby)
      if(w)timberOutline(w,roof,a,base+height,origin,vertex,indices)
    }
    return
  }
  const q=a?.quarter
  if(!q||venue&&q.region==='ar')return
  if(q.region==='ar'&&!a.glazed&&(q.district==='courts'||q.district==='souk')){
    const w=outsideWall(f,0,levels,vicinity(f,blocks))
    if(w)courtOutline(f,a,{...w,y:base,dy:height/levels,top:base+height,front:true},origin,vertex,indices,roof)
    return
  }
  const estate=estateApartment(q),walkup=timberWalkup(q)
  const villa=q.region==='ar'&&q.district==='villas'&&!a.glazed
  const office=q.region==='ar'&&q.district==='boulevard'&&q.form==='office'
  const front=villa?villaOutline:office?boulevardOutline:q.region==='ar'&&!a.glazed&&
    (q.district==='coastal'?portOutline:q.district==='hillside'?hillOutline:null)
  if(front?!villa&&levels<(office?3:2):estate?levels<(walkup?3:4):levels<8||!estateHousing(a)||q.district==='workUnits')return
  const quad=(p,q,b,t,c,mat=78)=>{
    const point=(v,h)=>vertex(v[0]-origin[0],h,v[1]-origin[1],c,mat)
    const i=point(p,b),j=point(q,b),k=point(q,t),l=point(p,t)
    indices.push(i,j,k,k,l,i)
  }
  if(front){
    const w=outsideWall(f,0,levels,vicinity(f,blocks))
    if(w&&office&&a.glazed)w.cols=officeBays(w.len)
    if(w)front(a,{...w,y:base,dy:height/levels,top:base+height},quad,f)
    return
  }
  const nearby=estate?vicinity(f,blocks):blocks
  const d=estate&&fabricFor(f.tags)
  const store=estate&&nearby?.some(g=>g.id===f.id+'/business')
  for(let i=0;i<f.p.length;i++){
    const w=outsideWall(f,i,levels,nearby)
    if(!w)continue
    if(estate){
      w.dy=height/levels
      const exposed=exposedFloor(f,w,nearby)
      if(w.gap<=.581&&!exposed)continue
      w.front=i===0
      w.store=store
      w.pitched=roof?!!roof.rise:!!f.tags['roof:shape']&&f.tags['roof:shape']!=='flat'
      const stair=estateOutline(a,w,base,height,d,quad,exposed)
      if(walkup&&!i)lowRoofOutline(a,{...w,stair,roof,top:base+height},origin,vertex,indices)
    }else if(w.gap>.581)housing(w,a,base,base+height,quad)
  }
}
