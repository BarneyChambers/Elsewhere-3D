import {drawShireRoof} from './shire-roofs.js'
import {cottageStyle,cottageFront} from './shire-cottages.js'
import {cottageWindows} from './shire-windows.js'
import {shireLeaf} from './shire-doors.js'
import {municipalNotice,postNotice} from './municipal-notices.js'
import {hotelCanopy} from './venues/hospitality.js'
import {shopWall} from './venues/high-street.js'
import {waystationFront} from './venues/waystations.js'
import {transportFront} from './venues/transport.js'
import {fieldFront} from './venues/field-stations.js'
import {homeFront} from './venues/homes.js'
import {serviceFront} from './venues/services.js'
import {gymOpening} from './venues/gymnasium.js'
import {mallAtrium} from './venues/mall.js'
import {ceilingHoles} from './gallery.js'
import {farmFront} from './venues/farm-front.js'
import {factoryFront} from './venues/factory-front.js'
import {leaseWall} from './venues/leases.js'
import {instituteWall} from './venues/campus.js'
import {venueSite,businessRole} from './venues/sites.js'
import {buildVenue} from './venues/structure.js'
import {naveOpening} from './venues/naves.js'
import {worshipWall,worshipOpening} from './venues/fronts.js'
import {layFloor} from './room-style.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {drawAatRoof,aatRoofSkin} from './aat-roofs.js'
import {fabricFinish,footing,roofOutlet} from './aat-foundations.js'
import {articulateFacade} from './aat-facades.js'
import {roundFrame} from './aat-round.js'
import {drawTerrace} from './aat-terraces.js'
import {masonryFinish,masonryCourses} from './aat-masonry.js'
import {districtFinish,districtBays} from './aat-styles.js'
import {entrancePlan} from '../Elsewhere/src/entrance.js'
import {entranceDetail} from './aat-entrance.js'
import {rainDetail} from './aat-rain.js'
import {wallPipe} from './wall-rain.js'
import {recess,shadeCode,shadeSalt,shadeUV} from './window-dressing.js'
import {enclosedCourt} from './aat-courts.js'
import {innerCasement} from './arabian-courts.js'
import {pavedWell,courtProfile,courtEaves} from './chinese-court-roofs.js'
import {courtWall} from './chinese-courts.js'
import {courtPassage} from './chinese-court-passage.js'
import {rearYard} from './chinese-rear-plan.js'
import {rearWall} from './chinese-rear.js'
import {canalFront} from './lowlands.js'
import {collegeUse,collegeEntrance} from './university.js'
import {joinery,houseWindow,houseWall,threshold} from './house-trim.js'
import {attic} from './attics.js'
import {identity} from './places.js'
import {tenant,tradeDesign,serviceTenant} from './companies.js'
import {streetCanopy} from './shop-display.js'
import {shopFront,tradePane,tradeTrim,posterSpace,approachName} from './shopfronts.js'
import {districtWall} from './worksite.js'
import {serviceWall} from './service-wall.js'
import {worksRoof} from './roof-works.js'
import {plantRoom} from './works-roofs.js'
import {civic,religious,straightWalls} from './roofline.js'
import {facingBlock,officeFace,officeUV} from './office-windows.js'
import {officeBays,officeWall} from './commercial-towers.js'
import {exterior,projection} from './neighbourhood-walls.js'
import {architecture,massing,wallSkin} from './regions.js'
import {cladding} from './outskirts/cladding.js'
import {ridge} from './chinese-roofs.js'
import {civicBuilding} from './civic-buildings.js'
import {fireWalls} from './chinese-gables.js'
import {chineseDisplay} from './chinese-streets.js'
import {medinaDisplay} from './medina.js'
import {cityRoof,raisedRoof} from './city-roofs.js'
import {localTenant,fascia,storeType} from './regional-signs.js'
import {perimeterBlock,streetOrder} from './russian-attics.js'
import {courtArch} from './russian-passages.js'
import {hoursBoard,shopAddress} from './russian-signs.js'
import {exchangeNotice} from './russian-exchange.js'
import {localStyle,localPane,dressWall,regionalWindow} from './regional-trim.js'
import {archedLight,civicWall,landmarkRoof} from './landmarks.js'
import {decoration,dressWindow,poster,trailingIvy} from './frontage.js'
import {domestic} from './plots.js'
import {neighbourhood,upkeep,houseDetails} from './neighbourhoods.js'
import {openGarage} from './garages.js'
import {livingSpace,inBay,shutterHeight} from './garage-space.js'
import {fitStairs,stairBarriers,wellOpening} from './stairs.js'
import {floorFinish} from '../Elsewhere/src/grade.js'
import {planRoom,roomWalls,wallPanels} from './interior.js'
import {T,faceNormal} from './mesh.js'
import {add,dist,scale,at,unit,normal,sub,dot,area,centroid,rect,inShape,clamp,segDist2,nearest,random,hash,middle,basis,dir,TAU} from './geo.js'

const trim=[0xeac697,0xb6c5af,0xe4dbbf,0x688080,0xceb793,0xe3ddc2]
const shopColors=[0x8e241b,0x19555b,0x183b5a,0x7c3824,0x40613c,0xb0391c,0x1d3645]
const wallTypes={
  brick:[0xae766a,0x9c5743,0xc28965,0x906455,0xb4a58b,0x825850],
  stone:[0xa59d8d,0x847f75,0xb4aa98],
  wood:[0xa23f2a,0x4d7674,0xc4873d,0xcbb698,0x477980,0x968063,0xbb6346,0xd5ba85,0xe2d4ad,0x68948a,0x617284,0x4d614a],
  concrete:[0x858883,0x9b9c91,0x9a8d76,0xb9ae99,0x807b73],
  plaster:[0xe3c69e,0xd89c51,0xc7765a,0x9bbdb5,0xb7b481,0xc5ad9b,0xbf6441],
  metal:[0x636968,0x8a8a83,0x586067]
}
function profile(t,r){
  const noble=civic(t)
  const industrial=['barn','industrial','hangar','warehouse','shed'].includes(t.building)
  const modern=t.aeroway==='terminal'||t.building==='hospital'
  const material=t['building:material']||(noble?'stone':industrial?'metal':modern?'concrete':r.pick(['brick','brick','brick','concrete','plaster']))
  const tex=wallSkin(material,T.brick),palette=wallTypes[material]||wallTypes.brick
  return {tex,c:r.pick(palette),trim:r.pick(trim),noble,industrial,modern}
}
function cornice(mesh,p,u,y,w,h,d,c,tex=T.solid){
  mesh.box(p,y,w,h,d,c,tex,u,true)
}
// Decoration uses its own sequence, so a new trim style never changes
// a parcel's openings, room contents, or safety along the pavement.
function storefront(tile,f,business,q,u,flip,y,len,mid,dw,r,color,shop,regional,door){
  const n=tile.near,m=tile.base,t=f.tags,rr=random(hash(f.id+'/front',tile.seed))
  const face=fascia(regional,shop)
  const name=business?.tags.name||t.name||shop?.name
  const number=t['addr:housenumber'],street=t['addr:street']
  const address=[number,street].filter(Boolean).join(' ')
  const postal=(shop||business?.ink)&&len>4.952?address:null
  const russian=regional?.quarter?.region==='ru'&&!door.venueLeaf
  const family=shop?.style||rr.int(1,4),gilt=family===1||family===3
  const paint=gilt?0xbf9f68:scale(color,1.31),iron=0x393b38
  const cloth=r()<.56||!!shop
  if(regional?.chinese||regional?.medina){
    // The regional wall supplies the sign and canopy.
    if(regional.medina)return
    if(address)tile.label(q(mid,.408),u,y+2.376,dw+.147,.142,address,0x244867,flip,{ink:0xf0efe3})
    return
  }
  const kind=!shop&&len>dw+1.4?shopFront(door.tags):undefined
  if(kind)door.shopfront=kind
  const salon=kind==='salon',dining=kind==='dining',jeweller=kind==='jeweller'
  const canopy=kind?dining||salon&&cloth&&family!==3:cloth
  const hotel=door.venueLeaf==='hotel'
  const marquee=hotel||shop&&[1,4,7].includes(shop.index)
  const width=Math.min(len-.26,salon?Math.max(3.8,Math.min(6.2,name?.length*.32||4)):name?Math.max(4.4,Math.min(10,name.length*.46+1.6)):number?rr(3.2,5.8):3.8)
  const x=clamp(mid,width*.5+.08,len-width*.5-.08)
  const title=name||(number&&family!==1?number:address)
  const w=Math.min(len-.14,canopy?Math.max(width,7.38):width+.44)
  const z=canopy?2.57:2.52
  const board=salon?0xead8b8:jeweller?scale(color,.53):color
  const subtitle=regional?.city.lang==='en'&&(salon?'HAIR SALON':jeweller?'FINE JEWELLERY':null)
  const lettering=salon||jeweller?{ink:salon?0x623c35:0xeacd8e,subtitle}:dining?3:face||family
  if(title&&!marquee){
    cornice(m,q(x,.129),u,y+z-.05,width,.69,.274,board)
    tile.label(q(x,.278),u,y+z,width-.14,.57,title,board,flip,lettering)
    for(const h of [z-.066,z+.578])cornice(n,q(x,.178),u,y+h,width+.088,.056,.291,paint,T.metal)
    for(const s of [-1,1])cornice(n,q(x+s*(width*.5-.027),.23),u,y+z-.012,.069,.603,.13,paint,T.metal)
  }
  // Keep both shades on the same circuit. A lamp over a marquee
  // projects beyond its leading edge and has no awning under its beam.
  function lamps(cx,span,back,height){
    if(!hotel&&(width<=4.3||family===3))return
    const depth=back+.37
    door.shopLamp={kind:'fascia',p:q(cx,depth),y:y+height+.103,out:door.out,gap:span*.33}
    for(const a of [-.33,.33]){
      const xx=cx+a*span
      n.beam(at(q(xx,back),y+height),at(q(xx,depth),y+height+.19),.023,iron,T.metal)
      n.pole(q(xx,depth),y+height+.112,.091,.127,iron,T.metal,8,.061)
      n.pole(q(xx,depth),y+height+.103,.012,.106,0xe2bd78,T.shopLamp,7)
    }
  }
  if(title&&!marquee)lamps(x,width,.26,z+.62)
  const start=clamp(x-w*.5,.066,len-w-.066)
  const edge=(mid,depth,h,span)=>{
    const a=q(mid-span*.5,depth),b=q(mid+span*.5,depth)
    door.awning={p:q(mid,depth),y:y+h,depth,span,left:tile.h(a),right:tile.h(b)}
    if(door.shopLamp&&!marquee)door.shopLamp.depth=depth
  }
  if(hotel||shop&&![3,6].includes(shop.index)){
    const centre=start+w*.5
    const depth=hotel?hotelCanopy(tile,q,u,y,centre,w):streetCanopy(tile,shop,q,u,centre,w,y)
    if(marquee&&title){
      const trim=shop?.trim??0xbd8a4d
      // Move the lettering out to the canopy lip. At arm's length the
      // sightline to the wall passes through the underside of the roof.
      m.box(q(centre,depth+.026),y+2.21,w+.077,.602,.096,color,T.metal,u,true)
      tile.label(q(centre,depth+.081),u,y+2.244,w-.105,.525,title,color,flip,lettering)
      lamps(centre,w,depth+.053,2.781)
      approachName(tile,q,u,flip,y,mid,dw,centre,w,title,color,trim)
      for(const h of [2.218,2.777])n.box(q(centre,depth+.066),y+h,w+.083,.031,.077,trim,T.metal,u)
    }
    edge(centre,depth,2.19,w)
  }else if(canopy){
    const count=Math.floor(w/rr(.35,.52))|1,deep=rr(.74,1.41)
    edge(start+w*.5,deep,2.054,w)
    // A plate on the valance needs the supporting cloth at both distances.
    const cover=russian&&postal?m:n
    const scallop=dining&&(family===2||family===4)
    const light=dining?0xe9d6b6:family===1||family===2?0xd9c8ac:scale(color,1.17)
    for(let j=0;j<count;j++){
      const px=start+w*j/count,dx=w/count,col=j%2===0?color:light
      cover.quad(at(q(px,.17),y+2.477),at(q(px+dx,.17),y+2.477),at(q(px+dx,deep),y+2.197),at(q(px,deep),y+2.197),col,T.cloth,1,2)
      n.wall(q(px,deep),q(px+dx,deep),y+2.054,.15,col,T.cloth)
      if(scallop){
        // A folded corner on each drop. Keep the end points at the
        // measured drip height so rain still falls from the cloth.
        const drop=(a,z)=>at(q(px+dx*a,deep),y+z)
        n.quad(drop(0,2.054),drop(.21,1.991),drop(.79,1.991),drop(1,2.054),col,T.cloth)
        n.wall(q(px+.21*dx,deep+.004),q(px+.79*dx,deep+.004),y+1.995,.013,0xe5d0aa)
      }else{
        n.wall(q(px,deep+.004),q(px+dx,deep+.004),y+2.062,.014,0xd6bf95)
      }
    }
    for(const px of [start,start+w]){
      n.beam(at(q(px,.12),y+1.79),at(q(px,deep),y+2.18),.021,iron,T.metal)
      n.beam(at(q(px,.13),y+2.45),at(q(px,deep),y+2.18),.024,iron,T.metal)
    }
    n.wall(q(start,deep-.063),q(start+w,deep-.063),y+2.108,.028,iron,T.metal)
  }
  for(const s of [-1,1]){
    const px=mid+s*(dw*.5+.129)
    n.box(q(px,.173),y,.171,2.49,.132,color,T.wood,u)
    n.box(q(px,.189),y+.011,.23,.235,.17,iron,T.metal,u)
    n.box(q(px,.185),y+2.313,.246,.094,.185,paint,T.wood,u)
  }
  if(kind)tradeTrim(tile,kind,q,u,y,mid,dw,len,color)
  if(len>5.6&&(name||number)&&rr()<.61&&!face&&!kind&&!exterior(regional)){
    // Project a small two-sided blade sign perpendicular to the facade.
    const pos=mid>len/2?.65:len-.65,axis=normal(u)
    const mark=name?name.split(/\s+/u).slice(-2).map(a=>Array.from(a)[0]).join(''):number
    n.beam(at(q(pos,.01),y+3.14),at(q(pos,1.18),y+3.14),.034,iron,T.metal)
    for(const d of [.46,1.02])n.pole(q(pos,d),y+2.92,.22,.018,iron,T.metal,5)
    n.box(q(pos,.74),y+2.207,.824,.782,.098,color,T.metal,axis,true)
    for(const side of [-1,1])tile.label(q(pos-side*.055,.74),axis,y+2.23,.79,.73,mark,color,side,2)
  }
  const plate=title!==number?number:null
  if(russian)return shopAddress(tile,door,{q,u,flip,y,len,mid,dw,marquee},postal,plate)
  if(postal){
    // Keep the full postal address even when there is a new marque above
    // the door. The lintel is solid on every entrance.
    tile.label(q(mid,.247),u,y+2.383,dw+.147,.152,address,iron,flip,2)
  }
  if(plate)tile.label(q(mid+.5*dw+.37,.078),u,y+1.78,.33,.211,number,color,flip)
}
export function entry(tile,f){
  const ps=f.p
  const owner=f.id.endsWith('/court/wing')?f.id.slice(0,-5):f.id
  const door=tile.ids.get(owner+'/door')||tile.entrances.find(g=>g.id.startsWith(f.id+'/'))
  let wall=0,d=Infinity
  if(door)for(let k=0;k<ps.length;k++){
    const a=ps[k],b=ps[(k+1)%ps.length],dd=segDist2(door.p[0],a,b)
    if(dd<d&&dist(a,b)>2.4){d=dd;wall=k}
  }
  if(dist(ps[wall],ps[(wall+1)%ps.length])<2.5&&!door)
    for(let k=1;k<ps.length;k++)if(dist(ps[k],ps[(k+1)%ps.length])>dist(ps[wall],ps[(wall+1)%ps.length]))wall=k
  const a=ps[wall],b=ps[(wall+1)%ps.length],u=unit(sub(b,a)),w=dist(a,b)
  const offset=door&&w>2.5?clamp(dot(sub(door.p[0],a),u),1.18,w-1.18):w/2
  const out=normal(u).map(v=>area(ps)>0?-v:v)
  const p=add(a,u,offset)
  return {p,u,out,w,wall,door}
}
export function lootType(t){
  const tag=t.shop||t.amenity||t.building||t.aeroway
  if(['dentist','doctors','hospital','pharmacy','optician'].includes(tag))return 'medical'
  if(tag==='police')return 'parts'
  if(tag==='fire_station')return 'tools'
  if(['cafe','pub','bar','bakery','restaurant','supermarket','convenience','butcher','fast_food','greengrocer','deli','ice_cream'].includes(tag))return 'food'
  if(['industrial','barn','farm','warehouse','hangar','shed','bicycle','weapons'].includes(tag))return 'tools'
  if(['electronics','bank','post_office','commercial','terminal','transportation'].includes(tag))return 'parts'
  if(['clothes','shoes','laundry','beauty','hairdresser'].includes(tag))return 'clothes'
  if(['books','school','museum','theatre'].includes(tag))return 'library'
  if(['florist','gift','jewelry'].includes(tag))return 'garden'
  return 'home'
}
function roof(tile,f,y,center,u,w,r,style,plan,home,room,reserve){
  if(plan.shire)return drawShireRoof(tile,plan,y,style,room,reserve)
  const m=tile.base,t=f.tags,kind=t['roof:material']
  const {rise}=plan
  if(rise)room.roof={shape:plan.shell?.shape||t['roof:shape']||'gabled',height:t['roof:height'],building:t.building,cover:plan.shell?.cover}
  const fixture=plan.main||plan.reservation
  if(fixture){
    const {p,u,r}=fixture
    reserve(p,u,2.1*r,2.1*r)
  }
  const local=style.chinese||style.medina
  const c=plan.finish?.colour??(local&&rise&&kind!=='copper'?style.roof:plan.colour)
  const tex=plan.finish?.skin??aatRoofSkin(kind)??plan.skin??(kind==='metal'||kind==='copper'?T.seam:kind==='roof_tiles'?T.clay:T.roof)
  if(plan.shell){
    drawAatRoof(tile,plan,y,style)
    if(plan.extraction)plantRoom(tile,plan.extraction,y,reserve)
  }else if(!rise){
    const works=['industrial','warehouse'].includes(t.building)
    const skin=plan.finish?.skin??aatRoofSkin(kind)??(kind==='copper'?T.seam:works?T.tarRoof:T.concrete)
    m.poly(f.p,y,c,skin,f.holes,undefined,works?plan.u:undefined)
    if(works){
      for(let i=0;i<f.p.length;i++){
        const a=f.p[i],b=f.p[(i+1)%f.p.length],len=dist(a,b)
        if(len<.279)continue
        const axis=unit(sub(b,a)),p=middle(a,b)
        m.box(p,y-.069,len+.135,.287,.168,0x565553,T.slab,axis)
        m.box(p,y+.217,len+.189,.053,.209,0x81817b,T.metal,axis)
      }
    }
    if(plan.utility){
      const {p,u,type,s,half,depth,count,apex,r}=plan.utility
      if(type==='northlight')room.roof={shape:type,p,u,half,depth,count,apex}
      else if(type==='plant')reserve(p,u,s*3.61,s*2.31)
      else reserve(p,u,2.4*r,2.4*r)
      worksRoof(tile,plan.utility,y,reserve)
    }
    if(plan.accent){
      const {p,u,sides,bands,aspect=1,width=1}=plan.accent
      const span=2*Math.cos(Math.PI/sides)*Math.max(...bands.map(b=>b[1]+Math.abs(b[5]||0)))
      reserve(p,u,span*aspect,span*width)
      raisedRoof(tile,plan.accent,y)
    }
    else if(!plan.utility&&!style.designed&&!plan.main&&w>6&&r()<.65&&inShape(center,f)){
      reserve(center,u,2.35,1.7)
      m.box(center,y,2.2,.8,1.65,0x757973,T.rust,u)
      m.box(center,y+.71,2.35,.16,1.7,0x494c48,T.metal,u)
    }
  }else{
    for(const part of plan.parts||[plan]){
      const [a,b,c0,d]=part.ps
      const {span,depth,inset,rise,pyramid}=part
      const l=at(part.left,y+rise),h=at(part.right,y+rise)
      const tiled=tex===T.clay||tex===T.greyTile
      const tw=tex===T.stoneTile?1:tiled?3.69:3.18,th=tex===T.stoneTile?1:tiled?2.81:2.56
      const slope=Math.hypot(rise,depth*.5)/th
      // Shorten the UVs on the ridge of a hip. Every course then keeps
      // its true size as the roof narrows towards the top.
      const facet=(a,b,p,q)=>{
        const i=m.n,n=faceNormal(at(a,y),at(b,y),p)
        m.vertex(at(a,y),n,0,0,tex,c);m.vertex(at(b,y),n,span/tw,0,tex,c)
        m.vertex(p,n,(span-inset)/tw,slope,tex,c);m.vertex(q,n,inset/tw,slope,tex,c)
        m.indices.push(i,i+1,i+2,i,i+2,i+3)
      }
      if(pyramid){
        m.tri(at(a,y),at(b,y),l,c,tex,span/tw,slope)
        m.tri(at(c0,y),at(d,y),l,c,tex,span/tw,slope)
      }else{facet(a,b,h,l);facet(c0,d,l,h)}
      const pitch=style.tex===T.limestone?1:2.55
      const sh=inset?Math.hypot(rise,inset)/th:rise/pitch
      m.tri(at(d,y),at(a,y),l,inset?c:style.c,inset?tex:style.tex,depth/(inset?tw:pitch),sh)
      m.tri(at(b,y),at(c0,y),h,inset?c:style.c,inset?tex:style.tex,dist(b,c0)/(inset?tw:pitch),sh)
      for(const [v,q,start] of [[d,l,a],[a,l,a],[b,h,b],[c0,h,b]]){
        // The tile line on a raised party wall replaces the old exposed
        // rafters. A bare hip remains visible at the other end of a wing.
        if(!inset&&plan.fireWalls?.some(end=>end.p===start))continue
        m.beam(at(v,y),q,inset?.081:.122,inset?scale(c,1.21):style.trim,inset?T.metal:T.wood,4)
      }
      if(plan.finish?.ridge){
        plan.finish.ridge(tile,plan,part,y)
        continue
      }
      if(style.chinese&&style.chinese!=='avenue'||plan.fireWalls&&!pyramid)ridge(tile,part,y,style.roof)
      else if(!pyramid)m.beam(l,h,.121,scale(c,1.24),T.metal,5)
      if(!inset&&depth>4&&rise>1.35&&!style.medina&&!plan.fireWalls){
        for(const [side,side2] of [[a,d],[c0,b]]){
          const axis=unit(sub(side2,side)),p=middle(side,side2)
          const out=unit(sub(p,middle(a,c0)))
          const base=y+rise*.27
          tile.near.panel(add(p,out,.064),axis,base,.941,.546,style.trim,T.wood)
          tile.near.panel(add(p,out,.075),axis,base+.07,.817,.406,0x434841,T.louver)
        }
      }
    }
    if(home&&!plan.main&&!local&&!room.venue)attic(tile,f,plan,y,home.out,home.decor,home.scene,tex,reserve)
    else if(!room.venue&&!room.storageFor&&!local&&!fixture&&w>6&&r()<.74){
      const p=add(middle(plan.ps[0],plan.ps[2]),plan.u,plan.span*.24)
      reserve(p,u,.98,.82)
      m.box(p,y-.2,.84,rise+.94,.68,0x845245,T.brick,u)
      m.box(p,y+rise+.62,.98,.19,.82,0x999586,T.concrete,u)
      for(let i=-1;i<=1;i+=2)m.pole(add(p,u,i*.19),y+rise+.79,.36,.14,0x835041,T.brick,7)
    }
  }
  if(plan.fireWalls)fireWalls(tile,plan.fireWalls,y,reserve)
  landmarkRoof(tile,f,plan.main,y)
}
export function businessAt(tile,f){
  return tile.ids.get(f.id+'/business')||tile.pois.find(g=>g.id.startsWith(f.id+'/')||inShape(g.p[0],f))
}
// Evaluate vacant civic leases once for the entire padded atlas query.
// Neighbouring sectors get the very same entrance even when its physical
// building hasn't been streamed in yet. Real atlas tenants take priority.
export function serviceLocations(fs,seed){
  const services=new Map()
  let block
  for(const f of fs){
    if(f.kind!=='area'||!['commercial','retail'].includes(f.tags.building)||f.split||f.propertyId)continue
    const business=serviceTenant(f,seed,tenant(f,seed))
    if(!business)continue
    block??={ids:new Map(fs.map(g=>[g.id,g])),entrances:fs.filter(g=>g.tags.entrance),
      pois:fs.filter(g=>g.kind==='point'&&(g.tags.shop||g.tags.amenity||g.tags.tourism))}
    if(businessAt(block,f))continue
    const e=entry(block,f)
    if(e.w>5)services.set(f.id,{id:f.id,p:e.p,business})
  }
  return services
}
export function building(tile,f){
  const t=f.tags,church=religious(t)
  // A shared court's walk joins the middle of the wing's front wall.
  // Its entrance vertex is for routing. Keep one wall for the physical opening.
  const cargo=f.airportId&&t.building==='warehouse'
  if(t['elsewhere:village']==='english'||church||civic(t)||t.building==='school'||cargo||f.id.endsWith('/court/wing'))f={...f,p:straightWalls(f.p)}
  const ps=f.p
  if(ps.length<3)return
  const center=centroid(ps)
  if(!f.wing&&!tile.owns(center))return
  const r=random(hash(f.id,tile.seed)),style=profile(t,r),e=entry(tile,f)
  const regional=architecture(tile.world,f,center)
  const fabric=fabricFor(t)
  const round=fabric?.plan==='radial'
  const {height,levels,dy}=massing(f)
  const plan=cityRoof(f,center,regional,levels)
  const existing=businessAt(tile,f)
  const shop=tenant(f,tile.seed,existing)
  const occupied=existing||tile.serviceLocations?.get(f.id)?.business
  // A specialised roof replaces the skyline equipment. Keep the original
  // wall service so existing taps, lockers, hobs and chargers still work.
  const service=plan.utility
  const venue=venueSite(f,plan,businessRole(occupied?.tags||t),shop?.index,regional,!occupied&&!shop)
  const hall=civicBuilding(tile.world,f,regional,plan,venue)
  const lease=venue?.model.lease
  const business=lease?{tags:{amenity:lease.amenity,name:venue.model.title},ink:venue.model.trim}:occupied
  const campusName=venue?.model.campus&&tile.ids.get(f.id.replace(/\/main$/,'/use'))?.tags.name
  const shire=t['elsewhere:village']==='english'
  const cottage=shire&&!church
  const design=shire?null:tradeDesign(f,e,tile.seed,shop)
  const address=[t['addr:housenumber'],t['addr:street']].filter(Boolean).join(' ')
  const farmName=(venue?.model.farm||venue?.model.field)&&venue.model.title+(address?' · '+address:'')
  const name=business?.tags.name||t.name||campusName||farmName||address||shop?.name||t.building.replaceAll('_',' ')
  const store=!!business||['retail','commercial'].includes(t.building)
  const college=collegeUse[f.campus?.role]
  const abbey=f.abbey?.kind
  const relic=f.ghost?.kind
  const kind=(relic==='school'?'library':relic==='store'?'parts':null)||
    college?.type||(abbey==='library'?'library':abbey==='refectory'?'food':null)||shop?.type||lease?.supply||lootType({...t,...business?.tags})
  const accessible=e.w>2.48&&Math.abs(area(ps))>8
  const y=f.wing?.y??tile.relief.floor(f,tile.ids,tile.profiles,tile.airfields)+floorFinish,top=y+height
  const m=tile.base,n=tile.near
  if(church){style.c=0xa0917a;style.tex=wallSkin(t['building:material'],T.brick);style.trim=0xb9ae92}
  if(design&&!t['building:material']&&!style.noble&&!church){
    const field=design.h>>>6
    style.tex=[T.brick,T.plaster,style.industrial?T.seam:T.slab][design.family]
    style.c=[[0x985d4b,0x986752,0xac7961,0x775e51],[0xb9aa91,0xc7b791,0x98a7a0,0xc2a977],[0x778180,0xa09887,0x6e7773,0x8e948c]][design.family][field%4]
    style.trim=design.family===2?0xb4b19c:0xd8c8a5
  }
  const decor=decoration(f,tile.seed),home=!store&&!relic&&domestic.has(t.building)
  const join=home?joinery(f,tile.seed,decor):null
  if(join){style.trim=join.trim;decor.stain=join.stain}
  localStyle(regional,style,join,decor)
  if(fabric){
    // A new shell replaces the district's default wall dress. The regional
    // sign system and street palette still belong to the surrounding town.
    style.chinese=style.medina=false
    style.tex=wallSkin(fabric.wall,style.tex)
    style.designed=true
    fabricFinish(style,fabric,hash(f.id,tile.seed))
    masonryFinish(fabric,style)
    districtFinish(fabric,style)
  }
  if(relic){
    const brick=f.ghost.product==='brick'
    style.tex=brick?T.brick:T.ashlar
    style.c=brick?0x965b47:0x998b72
    style.trim=0xa29978
    style.roof=0x67564b
  }
  if(abbey){
    style.tex=T.ashlar
    style.c=church?0xb8a687:0xab997a
    style.trim=0xe4d3b2
    style.roof=church?0x465357:0x845c49
  }
  if(venue){
    const {wall,material,trim}=venue.model
    if(!t['building:material']){style.c=wall;style.tex=material}
    style.trim=trim;style.designed=true
    if(venue.model.home&&join){
      join.kind=venue.model.join
      join.trim=trim
    }
  }
  const tier=home?neighbourhood(tile.seed,f,center,regional?.city):0
  upkeep(tier,style,decor,join)
  const glazed=regional?.glazed&&fabric&&levels>=3
  const districtFace=!round&&!glazed&&exterior(regional,venue)
  const souk=districtFace&&regional.quarter?.district==='souk'&&e.w>=2.62
  const boulevard=(glazed||districtFace)&&regional.quarter?.region==='ar'&&regional.quarter.district==='boulevard'&&e.w>=2.62
  const towerLobby=(glazed&&regional.quarter.form==='tower'||boulevard)&&!venue
  const publicLease=regional?.quarter&&!existing&&occupied?.tags.amenity
  const tenantTitle=publicLease?storeType(regional.city.lang,publicLease):
    business?.tags.name||t.name||localTenant(regional,shop)||shop?.name
  if(regional?.quarter){
    const {c,tex,trim,roof}=regional
    Object.assign(style,{c,tex,trim,roof})
  }
  const local=style.chinese||style.medina
  if(hall)Object.assign(style,hall.finish)
  if(f.fringe&&style.industrial)cladding(tile,f,style,y,top,e)
  const finish=cottage&&cottageStyle(f,plan,style,business?.tags)
  const repeat=style.tex===T.limestone?1:2.55
  const c=style.c,trimColor=style.trim,storeColor=r.pick(shopColors)
  const frame=style.noble?0xe4cfa3:home?decor.paint:trimColor
  if(f.polder)canalFront(tile,f,plan,y,top,style)
  const dw=store?1.83:1.42
  const room={id:f.id,p:ps,box:f.box,holes:f.holes,y,top,name,type:kind,door:e.p,store,u:e.u,business:business?.tags.shop||business?.tags.amenity||t.shop||t.amenity||t.building}
  if(shire)room.shire=true
  if(plan.shire)room.flueTargets=plan.shire.flues.map(s=>s.p)
  if(venue?.model.storageFor)room.storageFor=venue.model.storageFor
  else if(venue)room.venue=venue.model.id
  if(venue?.model.highStreet)room.business=venue.model.role
  if(lease)room.hall='community'
  // The mill front is an industrial skin. It must not place a new
  // residential yard or change the existing tenant's stock or joinery.
  if(regional&&!regional.works){room.architecture=regional.family;room.marketRegion=regional.city.lang}
  if(regional?.quarter)room.district=regional.quarter
  if(business?.tags.cuisine)room.cuisine=business.tags.cuisine
  if(fabric)room.fabricPlan=fabric.plan
  if(f.highwayStop&&t.tourism==='motel')room.business='motel'
  if(relic){
    room.ghost=relic
    room.hall='abandoned'
    room.business='former '+relic
  }
  if(abbey){
    room.abbey=abbey
    if(abbey==='refectory'){room.hall='refectory';room.business='refectory'}
    if(abbey==='guest')room.business='guest_house'
  }
  if(home)room.tier=tier
  if(f.wing){
    room.propertyId=f.wing.id
    room.shelter=f.wing.shelter
    room.roof=f.wing.roof
  }
  if(f.hydro?.kind==='hall'){
    room.hall='turbines'
    room.business='hydroelectric station'
    room.machines=tile.fs.filter(g=>g.hydro?.id===f.hydro.id&&g.hydro.kind==='penstock').length
  }
  if(shop){room.company=shop.index;room.business=shop.business}
  if(f.polder?.kind==='pump'){
    room.hall='pumps'
    room.business='pumping station'
  }
  if(f.polder?.kind==='market'){
    room.hall='fishmarket'
    room.business='fish market'
  }
  if(college){
    room.campus=f.campus.role
    room.business=college.business
    if(college.hall)room.hall=college.hall
  }
  if(t.tourism==='museum'||t.building==='museum')room.hall='gallery'
  else if(church)room.hall=['church','chapel','cathedral'].includes(t.building)?'nave':'hall'
  tile.rooms.push(room)
  let lintel,door,ceiling=2.92
  if(accessible){
    const a=add(e.p,e.u,-dw/2),b=add(e.p,e.u,dw/2)
    const parking=home&&tile.garages?.get(f.id)
    door={id:f.id,p:e.p,u:e.u,out:e.out,a,b,y,w:dw,name,kind,store,tags:business?.tags||t}
    if(shire)door.shireLeaf=shireLeaf(f,finish,store)
    if(venue?.model.farm)door.farmLeaf=venue.model.id
    if(venue?.model.highStreet||venue?.model.waystation||venue?.model.service||venue?.model.home||venue?.model.field||venue?.model.transport)
      door.venueLeaf=room.storageFor||venue.model.id
    if(home)door.tier=tier
    if(fabric&&!store&&!parking&&fabric.portal!=='plain')door.fittedPortal=true
    if(door.fittedPortal)door.entrance=entrancePlan(fabric)?.leaf
    tile.doors.push(door)
    tile.solid(a,b,y,2.37,f.id)
    tile.solid(a,b,y+2.37,height-2.37)
    lintel=tile.solids.at(-1)
    if(parking){
      room.garage=parking.g
      door.bay=parking.g.offset
      openGarage(tile,room,parking.g,style)
    }
    const s=room.stairs=parking?(parking.stairs?{...parking.stairs,y}:null):fitStairs(f,e,y,levels,dy,tile.seed,room.hall,room.business)
    if(s){
      ceiling=s.ceiling
      stairBarriers(tile,s)
      s.windows=Array.from({length:levels},()=>[])
      s.wall=e.wall
      s.out=e.out
    }


    if(venue&&church)room.gallery=naveOpening(room)
    if(venue?.model.id==='mall')room.gallery=mallAtrium(venue,s)
    if(venue?.model.id==='gymnasium')room.gallery=gymOpening(venue,s)
    // Single-storey cottages carry their own plaster lining up to the ridge.
    if(!plan.shire||s||levels>1)m.poly(ps,y+ceiling,0xbcb9af,T.ceiling,s?[...ceilingHoles(room),wellOpening(s)]:f.holes)
    else room.shireVault=true
    room.walls=roomWalls(f)
  }
  const low=Math.min(y-.47,...ps.map(q=>tile.h(q)-.3))
  const datum=style.tex===T.limestone?top:low
  const elevated=fabric?.foundation==='piers'||fabric?.foundation==='posts'
  if(elevated)m.poly(ps,y-.15,0x554638,T.boards,f.holes)
  const court=fabric?.plan==='ring'&&regional&&pavedWell(f)?courtProfile(regional):null
  const fitCourt=court&&accessible&&home
  const yard=home&&fabric?.plan==='court'&&rearYard(f,fabric)
  for(const ring of [ps,...(f.holes||[])]){
    const well=court&&ring===f.holes[0]
    // All exterior windows are known here. Plan the occupied rooms once
    // before cutting the inner gate so no saved fitting has to move.
    if(well&&fitCourt)court.offset=courtPassage(room,planRoom(tile,f,room,e,room.walls))
    const flip=(area(ring)>0?-1:1)*(ring===ps?1:-1)
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length],len=dist(a,b)
      if(len<.02)continue
      const u=unit(sub(b,a)),out=normal(u).map(j=>j*flip),p=middle(a,b)
      const q=(x,d=0)=>add(add(a,u,x),out,d)
      const front=ring===ps&&i===e.wall&&accessible
      const passage=ring!==ps&&i===2&&accessible&&fabric?.plan==='ring'&&home&&len>3
      const centerline=passage?len/2+(court?.offset||0):0
      const mid=front?dist(a,e.p):0
      const bay=front&&room.garage
      const interior=ring===ps&&accessible?room.walls[i]:null
      const stairs=interior&&room.stairs
      if(f.wing&&i===2){
        // Both wings face the same open stair. Leave the opening in the
        // interior lining as well as in the exterior and collision mesh.
        const left=(len-1.68)*.5,right=len-left
        interior.holes.push({x:len*.5,w:1.68,b:0,h:2.61,door:true})
        for(const [l,r] of [[0,left],[right,len]]){
          m.wall(q(l),q(r),low,top-low,c,style.tex)
          tile.solid(q(l),q(r),low,top-low)
        }
        m.wall(q(left),q(right),y+2.61,height-2.61,c,style.tex)
        tile.solid(q(left),q(right),y+2.61,height-2.61)
        continue
      }
      // The transparent panels, window collisions and infected contacts
      // refer to these same cuts. Only windows backed by a real room open.
      const glazing=interior?{room:f.id,wall:i,a,u,out,y,levels:[interior.holes],rise:dy}:null
      if(front&&glazing)lintel.glazing=glazing
      const upperBase=stairs?dy:height
      if(interior&&front)interior.holes.push({x:mid,w:dw,b:0,h:2.37,door:true})
      const face=(l,h)=>{
        if(h-l<.01)return
        if(interior){
          if(!elevated)m.wall(q(l),q(h),low,y-low,c,style.tex,(h-l)/repeat,(y-low)/repeat,l/repeat,(low-datum)/repeat)
          m.wall(q(l),q(h),y+ceiling,upperBase-ceiling,c,style.tex,(h-l)/repeat,(upperBase-ceiling)/repeat,l/repeat,(y+ceiling-datum)/repeat)
        }else m.wall(q(l),q(h),low,top-low,c,style.tex,(h-l)/repeat,(top-low)/repeat,l/repeat,(low-datum)/repeat)
        if(!fabric&&!shire)m.wall(q(l,.024),q(h,.024),low,y-low+.39,0x68645c,T.concrete)
        tile.solid(q(l),q(h),low,top-low)
        if(glazing)tile.solids.at(-1).glazing=glazing
        if(!shire&&h-l>2&&r()<.63){
          const w=Math.min(h-l, r(1.3,4.2))
          // Keep decal fragments below the lowest window sill.
          const fade=r(1,2.9)
          n.panel(q((l+h)*.5,.039),u,y-.06,w,Math.min(.44,fade*.21),scale(c,.57),T.grime)
        }
      }
      if(well&&passage)footing(tile,fabric,q,u,len,y,low,true,centerline,1.64)
      else if(fabric&&!bay)footing(tile,fabric,q,u,len,y,low,front,mid,dw)
      let notice=false,paper=false,sheet
      if(front){
        let left=0,right=len
        if(bay){
          const x=mid+bay.offset,w=bay.w,l=x-w*.5,r=x+w*.5
          interior.holes.push({x,w,b:0,h:shutterHeight,door:true})
          if(x<mid){face(0,l);left=r}
          else{face(r,len);right=l}
          m.wall(q(l),q(r),y+ceiling,upperBase-ceiling,c,style.tex,w/repeat,(upperBase-ceiling)/repeat)
          m.wall(q(l),q(r),low,y-low-.077,0x746d62,T.concrete)
        }
        face(left,mid-dw/2);face(mid+dw/2,right)
        if(home&&!shire)houseDetails(tile,f,room,q,u,y,mid,len,style)
        m.wall(q(mid-dw/2),q(mid+dw/2),y+ceiling,upperBase-ceiling,c,style.tex,dw/repeat,(upperBase-ceiling)/repeat,shire?(mid-dw/2)/repeat:0,shire?(y+ceiling-datum)/repeat:.01)
        m.wall(q(mid-dw/2),q(mid+dw/2),low,y-low,0x746d62,T.concrete)
        if(!shire)for(const s of [-1,1])m.box(q(mid+s*(dw/2+.073),.06),y,.16,2.52,.29,frame,T.concrete,u)
        if(!shire)cornice(m,q(mid,.06),u,y+2.37,dw+.39,.18,.36,frame,T.concrete)
        if(!cottage||store)n.box(q(mid,.24),y-.13,dw+.32,.14,.54,0x948b7e,T.slab,u)
        if(shire){
          door.fittedPortal=true
        }else if(towerLobby||souk){
          if(store)r() // preserve the ordinary storefront's awning draw
          const kind=!shop&&(towerLobby||len>dw+1.4)&&shopFront(door.tags)
          if(kind)door.shopfront=kind
        }else if(store){
          if(venue?.model.service||venue?.model.transport)r() // consume the ordinary shop shade draw
          else if(!lease)storefront(tile,f,business,q,u,flip,y,len,mid,dw,r,shop?.ink||business?.ink||(venue?.model.highStreet?venue.model.trim:storeColor),shop,regional,door)
        }else{
          if(!fabric&&!home&&!church&&!venue&&!style.noble&&!style.medina)cornice(n,q(mid,.34),u,y+2.51,dw+.62,.14,.82,0x4c5754,T.rust)
          if(!home&&t['addr:housenumber'])tile.label(q(mid+dw*.5+.42,.06),u,y+1.59,.44,.25,t['addr:housenumber'],0x293638,flip)
        }
        if(!shire&&r()<.55&&mid>dw*.5+.85){
          if(store)notice=true
          else if(hall?.notice)hall.notice(tile,q,u,flip,mid-dw*.5-.61,y+.844)
          else if(!home){
            sheet=municipalNotice(tile,regional?.city?.lang,hall)
            if(!sheet)n.panel(q(mid-dw*.5-.61,.093),u,y+.844,.395,.55,0xffffff,T.paper)
          }else paper=decor.stock
        }
      }else if(passage){
        // The front wing opens into the court. Leave a real gap in both
        // the wall and the movement surface, with a solid lintel above.
        const left=centerline-.82,right=centerline+.82
        face(0,left);face(right,len)
        m.wall(q(left),q(right),y+2.48,height-2.48,c,style.tex)
        tile.solid(q(left),q(right),y+2.48,height-2.48)
        if(!well){
          for(const x of [left,right])n.box(q(x),y,.084,2.48,.23,frame,T.wood,u)
          n.box(q(centerline),y+2.438,1.78,.126,.24,frame,T.wood,u)
          if(perimeterBlock(regional?.quarter))
            courtArch(tile,{q,u,y,dy,mid:centerline,dw:right-left},streetOrder(regional,fabric))
        }
      }else face(0,len)
      if(len<1.5){
        if(interior)m.wall(a,b,y,stairs?height:2.92,c,style.tex)
        continue
      }
      const custom=districtFace&&ring===ps&&len>=2.62
      const localFace=!hall&&(local||custom)&&ring===ps&&len>=2.62
      if(!shire&&!glazed&&!localFace&&!round&&!hall&&!well)cornice(m,add(p,out,.022),u,top-.226,len+.11,.249,.368,home?scale(frame,.72):0x645a4a,T.concrete)
      if(!shire&&home&&!localFace&&!round&&!well){
        cornice(n,add(p,out,.133),u,top-.068,len+.272,.083,.205,frame,T.wood)
        n.box(q(.056,.022),y+.024,.127,height-.194,.114,frame,T.wood,u)
        n.box(q(len-.056,.022),y+.024,.127,height-.194,.114,frame,T.wood,u)
      }
      if(!shire&&levels>1)n.wall(q(0,.047),q(len,.047),y+dy-.085,.14,frame,T.concrete)
      const opposite=glazed&&stairs&&levels>=20?facingBlock(f,a,u,out,len,tile.blocks):0
      const cols=glazed?officeBays(len):clamp(Math.floor(len/(style.industrial?4.5:2.7)),1,28)
      const streetside=home&&ring===ps&&dot(out,e.out)>.961
      if(!shire&&home&&ring===ps&&!local&&!fabric&&!custom)houseWall(tile,join,q,u,y,top,len,cols,levels,dy,streetside)
      const dock=design&&ring===ps&&!church&&!style.noble&&districtWall(tile,f,{i,q,u,flip,y,top,len,cols,dy,levels,front,mid,dw,bay,glazing,chinese:style.chinese,medina:style.medina,
        lang:regional?.city.lang,works:regional?.works},design)
      const panels=sheet||front&&home&&regional?.city?.lang==='zh'&&(paper||t['addr:housenumber'])?[]:null
      const facade=!hall&&regional&&ring===ps&&len>=2.62?{
        q,u,flip,out,index:i,y,top,len,cols,levels,dy,mid,dw,store,front,home,dock,bay,pitched:!!plan.rise,
        facing:dot(out,e.out),type:towerLobby&&room.business==='commercial'?'office':room.business,
        address,number:t['addr:housenumber'],title:tenantTitle,
        chain:(local||souk)&&!(business?.tags.name||t.name)?shop?.name:null
      }:null
      if(panels&&facade)facade.posts=panels
      if(custom){
        facade.gap=projection(f,facade,tile.blocks)
        facade.open=facade.gap>.73
        facade.plaza=!front&&facade.open&&store&&len>4.28&&facade.facing<-.71
      }else if(facade&&(!fabric||store))dressWall(tile,f,regional,facade,!!fabric)
      const cuts=fabric||custom||hall||cottage?[]:null
      const localWall=cottage&&{q,u,flip,len,front,mid,dw,store,y,top,dy,levels,i,windows:cuts}
      // Fixed panes are single-sided too. A courtyard winds in the
      // opposite direction from the street face around its perimeter.
      const paneAxis=flip<0&&perimeterBlock(regional?.quarter)?[-u[0],-u[1]]:u
      if(cottage)cottageWindows(tile,f,room,localWall,finish,interior,stairs,glazing)
      else if(hall?.openings&&ring===ps)hall.openings(tile,hall,{q,u,out,index:i,flip,y,top,len,cols,mid,front,dw,dy,levels,windows:cuts},interior,stairs,glazing)
      else for(let level=0;level<levels;level++){
        if(level>0&&style.industrial)break
        const retail=front&&store&&level===0
        const household=home?shadeSalt(f.id,level,tile.seed):0
        for(let k=0;k<cols;k++){
          if(dock&&!level&&k>=dock.first&&k<dock.last)continue
          const dx=len/cols
          const x=(k+.5)*dx
          const curtain=glazed&&level>0
          const w=curtain?dx-.32:Math.min(dx-.5,retail?3.5:style.modern?2.5:style.industrial?2.3:r(1.22,1.68))
          const h=curtain?dy-.94:retail?1.83:style.industrial?.94:Math.min(dy-.87,1.7)
          const base=y+level*dy+(curtain?.5:retail?.45:.81)
          if(front&&level===0&&Math.abs(x-mid)<w*.5+dw*.5+.24)continue
          if(passage&&!level&&Math.abs(x-centerline)<w*.5+(well?1.086:1))continue
          if(!level&&room.garage&&inBay(room.garage,q(x),u,w+.33,.276))continue
          if(w<.66||base+h>top-.1)continue
          if(round)continue
          if(cuts)cuts.push({x,w,h,base,level,k,retail})
          const glassColor=curtain?scale(c,r(.881,1.137)):localPane(regional,(r.pick([0xbdbebb,0x989b99,0xe2e1db,0xcbc3ba,0xa4b0af,0x909392])&0xffff00)|decor.r.int(0,255),level)
          const cut=glazing&&(!level||stairs)?{x,w,b:base-y-level*dy,h,slot:tile.glass.n}:null
          const shade=home?shadeCode(household,i,x,tier):0
          const [sx,sy]=curtain&&stairs?officeUV(k,level,officeFace(regional.seed,i,flip),opposite):
            retail&&door.shopfront?shadeUV(tradePane[door.shopfront]):home?shadeUV(shade):[0,0]
          const depth=cut&&home&&!level?recess(m,q,u,x,w,h,base,frame,household):.056
          if(interior&&level===0){
            interior.holes.push(cut)
            // The glass faces out. From inside, look through the real opening.
            tile.glass.panel(q(x,depth),flip===1?u:[-u[0],-u[1]],base,w,h,glassColor,retail?T.marketGlass:T.homeGlass,1,1,sx,sy)
          }else if(stairs){
            const windows=stairs.windows[level]
            glazing.levels[level]=windows[i]??=[]
            windows[i].push(cut)
            // Opaque from the street until occupied. Look out from the inside.
            tile.glass.panel(q(x,depth),flip===1?u:[-u[0],-u[1]],base,w,h,glassColor,curtain?T.officeGlass:T.pane,1,1,sx,sy)
          }else if(ring!==ps&&fabric?.plan==='ring'&&regional?.quarter?.region==='ar'&&!curtain){
            innerCasement(tile,regional,q,u,x,w,base,h,level,i,k)
          }else m.panel(q(x,depth),paneAxis,base,w,h,glassColor,curtain?T.curtain:retail?T.store:T.pane,1,1,sx,sy)
          if(curtain||shire)continue
          if(level===0){
            const casing=retail&&!local?(shop?.ink||storeColor):frame
            for(const s of [-1,1]){
              n.box(q(x+s*(w*.5+.031),.046),base-.013,.092,h+.065,.132,casing,T.woodwork,u)
              if(retail)n.box(q(x+s*(w*.5+.031),.045),y,.127,base-y,.133,casing,T.wood,u)
            }
            if(retail){
              n.box(q(x,.029),y+.015,w,.364,.085,casing,T.wood,u)
              n.box(q(x,.094),y+.059,w-.13,.243,.057,scale(casing,1.29),T.wood,u)
              n.box(q(x,.142),y+.085,w-.227,.188,.045,scale(casing,.81),T.wood,u)
            }
          }else if(level<5){
            for(const s of [-1,1])n.panel(q(x+s*(w/2+.024),.064),u,base-.02,.101,h+.028,scale(frame,.79),T.wood,.08,.58)
          }
          if(facade&&!fabric&&!custom)regionalWindow(tile,regional,facade,k,x,w,h,base,level)
          if(level<3){
            // Local sills and lintels come from the same window cut.
            if(!hall&&(!localFace||!facade.open)){
              n.box(q(x,.086),base-.099,w+.19,.105,.24,frame,T.slab,u,true)
              if(level===0||style.noble)n.box(q(x,.063),base+h,w+.15,.13,.17,frame,T.slab,u,true)
            }
            if(church&&venue&&!hall)worshipOpening(tile,venue,{q,u,x,w,base,h,dy})
            else if(church&&!hall)archedLight(n,q,x,base+h+.093,w,dy-h-.956)
            // Keep inherited window boxes, their obstacles and the trim
            // rolls that select the next pane on Russian housing.
            if(home&&!local&&!fabric&&(!custom||regional.quarter.region==='ru')){
              dressWindow(tile,decor,q,u,flip,x,dx,w,h,base,level,front,store,mid,shade,!!custom)
              if(!custom)houseWindow(tile,join,q,u,x,dx,w,h,base,level,dy,streetside,t.building==='apartments')
            }
            if(level===0&&r()<(retail?.31:.19)){
              for(let j=0;j<r.int(2,5);j++){
                const yy=base+.26+j*.33,tilt=r(-.26,.26)
                if(tier>0&&(i+k+(regional?.seed||0))%5)continue
                if(cut)(cut.boards??=[]).push([yy-base,tilt])
                n.quad(at(q(x-w*.58,.11),yy),at(q(x+w*.58,.11),yy+tilt),at(q(x+w*.58,.11),yy+tilt+.19),at(q(x-w*.58,.11),yy+.19),r.pick([0x8d7050,0x71593d,0x95755d]),T.wood,1,.13)
              }
            }
            else if(retail&&(decor.r()<.59||!decor.displayed)){
              const idx=(decor.ink+(decor.displayed||0))%4
              const wide=Math.min(.892,w*.46)
              if(!cut)poster(n,q(x,.131),u,base+.71-wide*.75,wide,idx,flip,0xf7dab9)
              else notice=true
              decor.displayed=(decor.displayed||0)+1
            }
            if(level>0&&t.building==='apartments'&&r()<.27&&!regional&&!fabric){
              n.box(q(x,.48),base-.64,w+.65,.15,1,0x86837b,T.concrete,u,true)
              n.beam(at(q(x-w*.64,.95),base+.32),at(q(x+w*.64,.95),base+.32),.037,0x383c3d)
              for(let j=0;j<8;j++)n.pole(q(x+w*.64*(j/3.5-1),.95),base-.55,.88,.02,0x454541,T.metal,4)
            }
          }
        }
      }
      if(well)courtWall(tile,court,{q,u,len,y,dy,levels,top,windows:cuts,passage})
      const posts=panels??(notice&&fabric?[]:undefined)
      if(custom){
        const wall={...facade,windows:cuts,door,holes:interior?.holes||[],posts,fabric,roof:plan}
        if(regional.works){
          wall.factory=venue?.model.work
          wall.glazing=glazing
        }
        districtFace(tile,f,regional,wall)
        if(yard)rearWall(tile,regional,wall)
        if(fabric)rainDetail(tile,f,fabric,wall,plan)
      }else if(fabric&&ring===ps&&(!round||front)){
        const wall={q,u,out,index:i,y,top,len,cols,levels,dy,mid,dw,store,front,bay,dock,windows:cuts}
        if(glazed)officeWall(tile,f,regional,{...wall,flip,door,posts,towerLobby,title:tenantTitle,type:facade?.type})
        else{
          articulateFacade(tile,f,fabric,style,wall,interior?.holes||[],posts)
          masonryCourses(tile,f,fabric,style,wall,interior?.holes||[])
          if(front)entranceDetail(tile,f,fabric,style,wall,interior?.holes||[])
          rainDetail(tile,f,fabric,wall,plan)
          if(front)districtBays(tile,fabric,style,wall)
        }
      }
      if(interior){
        if(stairs)for(let level=1;level<levels;level++){
          const holes=stairs.windows[level][i]||[]
          wallPanels({len,holes},(l,h,base,top)=>{
            const bottom=y+level*dy+base
            m.wall(q(l),q(h),bottom,top-base,c,style.tex,(h-l)/repeat,(top-base)/repeat,l/repeat,(bottom-datum)/repeat)
          },dy)
        }
        interior.holes.sort((a,b)=>a.x-b.x)
        if(sheet)postNotice(tile,sheet,q,u,flip,y,mid,dw,interior,posts)
        if(front&&home&&!store&&!shire)threshold(tile,f,door,room,interior,q,u,flip,y,mid,paper,style,panels)
        // A two-sided print over glazing reads backwards from the inside
        // and hangs in the air once shattered. Use the widest solid pier.
        const arabic=localFace&&regional.city.lang==='ar'
        const display=localFace&&(arabic||regional.chinese)&&
          (arabic?medinaDisplay:chineseDisplay)(tile,regional,facade,interior.holes)
        if(store&&notice&&!display&&!publicLease){
          const spot=posterSpace(interior.holes,len,posts)
          const russian=spot&&facade&&(custom||glazed)&&regional.quarter.region==='ru'
          const posted=russian&&(hoursBoard(tile,door.tags,facade,spot)||
            regional.quarter.district==='exchange'&&exchangeNotice(tile,t,facade,spot))
          if(spot&&!posted){
            const {w,centre}=spot
            n.box(q(centre,.079),y+1.47-w*.75-.044,w+.088,w*1.5+.088,.091,0x563020,T.wood,u)
            poster(n,q(centre,.131),u,y+1.47-w*.75,w,decor.ink,flip,0xf7dab9)
          }
        }
        wallPanels(interior,(l,h,base,top)=>{
          m.wall(q(l),q(h),y+base,top-base,c,style.tex,(h-l)/repeat,(top-base)/repeat,l/repeat,(y+base-datum)/repeat)
        },ceiling)
      }
      if(!shire&&!round&&len>3.4&&r()<.73&&!fabric){
        wallPipe(tile,{q,u,y,top,len,levels,dy,front,mid,dw,bay})
      }
      if(!shire&&!glazed&&!round&&len>3&&r()<.57&&!bay&&tier<=0){
        const pier=custom&&(regional.arcade||regional.works||regional.quarter.region==='ru')?{cols,cuts,gap:facade.gap}:null
        trailingIvy(n,q,u,len,top,height,front?mid:null,r,pier)
      }
      if(cottage)cottageFront(tile,f,localWall,plan,finish,name)
      else if(hall&&ring===ps)hall.front(tile,f,hall,{q,u,out,index:i,flip,y,top,len,cols,mid,front,dw,dy,levels,windows:cuts},name,door)
      else if(lease&&ring===ps)leaseWall(tile,venue,{q,u,flip,y,top,len,cols,mid,front,dw,dy},name,door)
      else if(venue?.model.highStreet&&ring===ps)shopWall(tile,venue.model,{q,u,y,top,len,cols,mid,front,dw,levels,dy})
      else if(venue?.model.waystation&&ring===ps)waystationFront(tile,venue.model,{q,u,flip,y,top,len,mid,front,dw},door)
      else if(venue?.model.transport&&ring===ps)transportFront(tile,venue.model,{q,u,flip,y,top,len,mid,front,dw},door,name,t['addr:housenumber'])
      else if(venue?.model.field&&ring===ps)fieldFront(tile,venue,{q,u,flip,y,top,len,cols,mid,front,dw},door)
      else if(venue?.model.home&&ring===ps)homeFront(tile,venue.model,{q,u,y,top,len,cols,mid,front,dw,dy})
      else if(venue?.model.service&&ring===ps)serviceFront(tile,venue,{q,u,flip,y,top,len,cols,mid,front,dw,dy},name,door,address)
      else if(venue?.model.work&&ring===ps)factoryFront(tile,f,venue.model,{q,u,flip,y,top,len,cols,mid,front,dw,title:regional?.works&&tenantTitle},shop,door)
      else if(venue?.model.farm&&ring===ps)farmFront(tile,venue,{q,u,flip,y,top,len,cols,mid,front,dw},door)
      else if(venue&&!church&&ring===ps)instituteWall(tile,venue,{q,u,flip,y,top,len,cols,mid,front,dw,dy,levels},name,door)
      else if(venue&&church&&ring===ps)worshipWall(tile,f,venue,{q,u,flip,y,top,len,cols,mid,front,dw})
      else if((style.noble||church)&&ring===ps)civicWall(tile,f,{q,u,flip,y,top,len,cols,mid,front:front&&!store,dw,dy,church})
    }
  }
  if(accessible){
    if(!fitCourt)planRoom(tile,f,room,e,room.walls)
    layFloor(m,livingSpace(room,room.garage))
  }
  if(college)collegeEntrance(tile,f,e,y,top)
  if(f.wing)return
  if(round)roundFrame(tile,f,fabric,y,top,style)
  if(fabric?.plan==='ring')enclosedCourt(tile,f,fabric,y,accessible&&home,court)
  if(court)courtEaves(tile,f.holes[0],court,top)
  // Send only the occupied outlines of rooftop fixtures to the simulation.
  const reserve=(p,u,w,d)=>(room.roofObstacles??=[]).push([p,u,w/2,d/2])
  roof(tile,f,top,center,e.u,e.w,r,style,plan,home?{out:e.out,decor,scene:identity(room)}:null,room,reserve)
  if(hall||venue)buildVenue(tile,hall||venue,top,reserve,room)
  if(fabric&&!plan.accent?.outlet)roofOutlet(tile,f,fabric,plan,top,e)
  if(home&&!hall&&!venue)plan.finish?.flues?.(tile,plan,top,reserve)
  if(fabric?.roof==='flat')drawTerrace(tile,f,fabric,top,reserve,regional)
  if(service)serviceWall(tile,f,room,e,service)
}

