import {Grid,pad} from './geo.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {estateApartment,estateOutline,exposedFloor} from './russian-panels.js'
import {sweptCottage} from './russian-eaves.js'
import {timberHome,timberOutline} from './russian-verges.js'
import {estateRow,lowRoofOutline,timberWalkup} from './russian-row-roofs.js'
import {atticOutline,perimeterBlock,streetOrder} from './russian-attics.js'
import {turretOutline} from './russian-turrets.js'
import {T} from './surfaces.js'
import {windowStyles,windowCode} from './horizon-windows.js'
import {exchangeOffice,exchangeFinish,exchangeOutline} from './russian-exchange.js'
import {estateHousing} from './chinese-housing.js'
import {chineseOutline} from './chinese-skyline.js'
import {courtOutline,terraceOutline} from './arabian-skyline.js'
import {hallOutline} from './arabian-headwalls.js'
import {portOutline} from './arabian-port.js'
import {loggiaEnd} from './arabian-loggias.js'
import {foundryOutline} from './russian-foundries.js'
import {millOutline} from './chinese-mill-ends.js'
import {depotOutline} from './arabian-depot-walls.js'
import {hillOutline} from './arabian-hills.js'
import {yardOutline} from './arabian-roof-screens.js'
import {partyRoof} from './arabian-party-roofs.js'
import {roofPlan} from './roofline.js'
import {villaOutline} from './arabian-villa-forms.js'
import {tradingOffice,tradingOutline} from './arabian-trading.js'
import {boulevardOutline} from './arabian-offices.js'
import {officeBays} from './commercial-towers.js'
import {outsideWall} from './facade-space.js'
import {shopParapet} from './chinese-shophouses.js'

export function housingStyle(a,venue){
  if(!a?.quarter||venue||a.glazed||a.tex===T.curtain||a.publicHall)return
  const q=a.quarter
  if(q.region==='ar'){
    if(q.district==='hillside')return windowStyles.hillside
    if(q.district==='boulevard'&&q.form==='office')return windowStyles.stone
    if(['courts','souk','coastal','villas'].includes(q.district))return windowStyles.courtyard
  }
  if(q.region==='zh'&&['gardens','workUnits','quay','lilong'].includes(q.district))return windowStyles.compound
  if(exchangeOffice(q)&&a.tex===T.ashlar)return windowStyles.stone
  if(estateApartment(q))return windowStyles.panel
  if(perimeterBlock(q))return a.tex===T.siding?windowStyles.timber:windowStyles.perimeter
  if(timberHome(q))return a.tex===T.siding?windowStyles.timber:windowStyles.stone
}

export {outsideWall}

// The panorama can include thousands of buildings. Index it once to
// check each apron against the same nearby lots as the street mesh.
const surveys=new WeakMap()
function vicinity(f,blocks,radius=2.16){
  if(!f.box||!blocks||blocks.length<128)return blocks
  let grid=surveys.get(blocks)
  if(!grid){
    grid=new Grid(38)
    for(const g of blocks)if(g.box&&(g.kind==='area'&&g.tags.building||g.kind==='point'&&g.id.endsWith('/business')))
      grid.add(g.box,g)
    surveys.set(blocks,grid)
  }
  return grid.query(pad(f.box,radius))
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
  if(estateHousing(a)||a?.quay||a?.lane){
    // Quay galleries depend on the opposite bank as well as party walls.
    const nearby=vicinity(f,blocks,a.quay?25.12:2.16)
    const wall=i=>outsideWall(f,i,levels,nearby)
    return chineseOutline(f,a,base,height,levels,origin,vertex,indices,{wall,blocks,nearby,roof})
  }
  if(exchangeOffice(a?.quarter)){
    if(levels<4)return
    const w=outsideWall(f,0,levels,vicinity(f,blocks))
    if(w&&a.glazed)w.cols=officeBays(w.len)
    if(w)exchangeOutline(a,{...w,y:base,dy:height/levels,top:base+height},exchangeFinish(a,fabricFor(f.tags)),origin,vertex,indices)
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
    if(w){
      atticOutline(a,w,t,base+height,origin,vertex,indices)
      turretOutline(a,w,t,base+height,origin,vertex,indices)
    }
    return
  }
  if(timberHome(a?.quarter)||perimeter){
    if(!roof?.rise||f.tags['roof:shape']!=='gabled'&&!sweptCottage(a,roof))return
    const nearby=vicinity(f,blocks)
    for(let i=0;i<f.p.length;i++){
      const w=outsideWall(f,i,levels,nearby)
      if(w)timberOutline({...w,dy:height/levels},roof,a,base+height,origin,vertex,indices)
    }
    return
  }
  const q=a?.quarter
  if(a?.works==='ru')return foundryOutline(f,a,base,height,levels,roof,vicinity(f,blocks),origin,vertex,indices)
  if(a?.works==='zh'&&roof)return millOutline(f,a,levels,roof,base+height,vicinity(f,blocks),origin,vertex,indices,height)
  if(a?.works==='ar')return depotOutline(f,a,levels,roof,base+height,vicinity(f,blocks),origin,vertex,indices)
  if(!q||venue&&q.region==='ar')return
  if(q.region==='ar'&&!roof?.rise)terraceOutline(f,a,base+height,origin,vertex,indices)
  if(q.region==='ar'&&roof?.rise&&(q.district==='villas'||q.district==='courts'))
    hallOutline(f,a,levels,roof,base+height,vicinity(f,blocks),origin,vertex,indices)
  if(q.region==='ar'&&!a.glazed&&(q.district==='courts'||q.district==='souk')){
    const nearby=vicinity(f,blocks),w=outsideWall(f,0,levels,nearby)
    if(!w)return
    const tenant=f.id+'/business'
    w.store=nearby?.some(g=>g.kind==='point'&&g.id===tenant)
    courtOutline(f,a,{...w,y:base,dy:height/levels,top:base+height,front:true},origin,vertex,indices,roof)
    return
  }
  const estate=estateApartment(q),walkup=timberWalkup(q)
  const villa=q?.region==='ar'&&q.district==='villas'&&!a.glazed
  const trade=tradingOffice(f,a,levels)
  const office=trade||q?.region==='ar'&&q.district==='boulevard'&&q.form==='office'
  const front=villa?villaOutline:trade?tradingOutline:office?boulevardOutline:q?.region==='ar'&&!a.glazed&&
    (q.district==='coastal'?portOutline:q.district==='hillside'?hillOutline:null)
  // Standalone outline requests may omit the precomputed roof.
  const weathered=front===hillOutline||front===portOutline
  if(weathered&&!roof&&f.tags['roof:shape'])roof=roofPlan(f)
  const eaves=weathered&&roof?.rise
  const low=eaves||front===hillOutline&&q.form==='terrace'&&f.tags['roof:shape']==='flat'
  if(front?!villa&&!low&&levels<(office?3:2):!estate||levels<(walkup?3:4))return
  const quad=(p,q,b,t,c,mat=78,grid)=>{
    const point=(v,h,x,y)=>grid?
      vertex(v[0]-origin[0],h,v[1]-origin[1],c,mat,windowCode(grid.style,grid.seed,levels,x,y)):
      vertex(v[0]-origin[0],h,v[1]-origin[1],c,mat)
    const i=point(p,b,0,grid?.start),j=point(q,b,grid?.cols,grid?.start)
    const k=point(q,t,grid?.cols,grid?.end??levels),l=point(p,t,0,grid?.end??levels)
    indices.push(i,j,k,k,l,i)
    return [k,l]
  }
  const cap=([a,b],[c,d])=>indices.push(a,b,c,b,d,c)
  if(front){
    const nearby=vicinity(f,blocks)
    const street=outsideWall(f,0,levels,nearby)
    if(!street)return
    if(office&&a.glazed)street.cols=officeBays(street.len)
    const frame={y:base,dy:height/levels,top:base+height,pitched:!!roof?.rise,roof}
    front(a,{...street,...frame},quad,f,cap)
    if(front===hillOutline&&!eaves)yardOutline(f,a,frame,levels,nearby,origin,vertex,indices)
    const loggia=front===hillOutline&&q.form==='walkup'&&levels>=4&&f.tags['roof:shape']==='flat'
    if(loggia){
      const end=outsideWall(f,loggiaEnd(a,f),levels,nearby)
      if(end)front(a,{...end,...frame,streetGap:street.gap},quad,f,cap)
    }
    if(eaves)for(let i=1;i<f.p.length;i++){
      const w=outsideWall(f,i,levels,nearby)
      if(!w)continue
      const flank={...w,...frame,streetGap:street.gap}
      if(w.gap<.873)partyRoof(a,f,flank,nearby,null,{origin,vertex,indices})
      else front(a,flank,quad,f)
    }
    return
  }
  const nearby=vicinity(f,blocks)
  const d=fabricFor(f.tags)
  const store=nearby?.some(g=>g.id===f.id+'/business')
  for(let i=0;i<f.p.length;i++){
    const w=outsideWall(f,i,levels,nearby)
    if(!w)continue
    w.dy=height/levels
    const exposed=exposedFloor(f,w,nearby)
    if(w.gap<=.581&&!exposed)continue
    w.front=i===0
    w.store=store
    w.pitched=roof?!!roof.rise:!!f.tags['roof:shape']&&f.tags['roof:shape']!=='flat'
    const stair=estateOutline(a,w,base,height,d,quad,exposed,cap)
    if(walkup&&!i)lowRoofOutline(a,{...w,stair,roof,top:base+height},origin,vertex,indices)
  }
}
