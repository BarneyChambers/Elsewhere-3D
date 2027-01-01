import {parcelUV} from './parcel-print.js'
import {at,add,basis,normal,unit,sub,scale,hash,random,dist,dist2,segDist2,rect,
  area,centerBox,hits,inShape,street,width} from './geo.js'
import {T} from './mesh.js'
import {mural} from './frontage.js'
import {companies} from './companies.js'

const hues=[0x96372a,0x365569,0x436d63,0x977034,0xb25a2c,0x5b6864]
const rust=0x845243,dark=0x353a39,gold=0xd79626,pale=0xe6d6ad,steel=0x777f7c,oak=0x866342,deepGreen=0x35504b
const types=[
  ['freight',6.05,2.391],['freight',6.05,2.391],['drums',3.13,1.497],
  ['reels',3.783,1.752],['lumber',4.39,1.467],['skids',3.406,1.638]
]

// Slots sit parallel to actual warehouse walls, on the same parcel. A
// two metre footpath runs between the stock and the building. Both an
// open container door and its approach need free space beyond either end.
function fits(tile,yards,slot){
  const {p,u,w,d,source}=slot
  const bounds=centerBox(p,w*.64+2.137)
  const q=basis(p,u)
  const stations=[q(-w*.5,0),p,q(w*.5,0)]
  const extent=rect(p,u,w+2.24,d+1.681)
  const land=yards.find(f=>inShape(p,f))
  if(!land||!extent.every(s=>inShape(s,land)))return false
  for(const f of tile.blocks){
    if(!hits(bounds,f.box))continue
    if(stations.some(s=>inShape(s,f)))return false
    const clearance=f===source?d*.5+1.215:d*.5+2.043
    const ps=f.p
    for(let j=0;j<ps.length;j++)for(const s of stations)
      if(segDist2(s,ps[j],ps[(j+1)%ps.length])<clearance*clearance)return false
  }
  for(const f of tile.fs){
    const t=f.tags
    if(f.kind==='line'&&(t.highway||t.barrier||t.railway)&&!t.tunnel&&!t.bridge){
      const ps=f.p,r=d*.5+1.32+(t.barrier?.32:width(t)*.5)+(street(t)?.99:0)
      if(!hits(centerBox(p,w*.55+r),f.box))continue
      for(let j=1;j<ps.length;j++)for(const s of stations)if(segDist2(s,ps[j-1],ps[j])<r*r)return false
    }else if(f.kind==='area'&&t.amenity==='parking'&&stations.some(s=>inShape(s,f)))return false
    else if(f.kind==='point'&&t.entrance&&stations.some(s=>dist2(f.p[0],s)<5.37**2))return false
  }
  return true
}
function yardSlots(tile,yards){
  const slots=[]
  for(const f of tile.fs){
    if(f.kind!=='area'||!['warehouse','industrial'].includes(f.tags.building))continue
    const ps=f.p,sign=area(ps)>0?-1:1
    for(let i=0;i<ps.length;i++){
      const a=ps[i],b=ps[(i+1)%ps.length],w=dist(a,b)
      if(w<11)continue
      const u=unit(sub(b,a)),v=normal(u)
      const n=Math.min(4,Math.floor(w/16)+1)
      for(let j=0;j<n;j++){
        const id=f.id+'/yard/'+i+'/'+j,h=hash(id,tile.seed),r=random(h)
        if(r()<.282||n%2===1&&j===(n-1)/2&&w>19)continue
        const [type,length,depth]=r.pick(types)
        const x=5.08+(n===1?.5:j/(n-1))*(w-10.16)
        const p=add(add(a,u,x),v,sign*r(3.24,3.58))
        if(!hits(centerBox(p,14),tile.box))continue
        const slot={p,u,w:length,d:depth,source:f,id,type,h}
        if(fits(tile,yards,slot))slots.push(slot)
      }
    }
  }
  // Neighbour sectors can independently choose the same winner without
  // relying on which sector happened to finish its worker pass first.
  return slots.filter(s=>!slots.some(t=>s.h>t.h&&dist2(s.p,t.p)<((s.w+t.w)*.5+2.25)**2))
}
function container(tile,a,q,y,shop,c){
  const {p,u,w,d,id,h}=a,m=tile.base,n=tile.near
  const x=w/2,z=d/2,t=2.53,casing=scale(c,.71),hinge=scale(c,1.25)
  const open=!!(h&4)
  const wall=(aa,bb)=>tile.solid(aa,bb,y-.07,t+.17,null,.087)
  m.box(p,y-.083,w,.191,d,casing,T.rust,u,true)
  m.box(p,y+t-.104,w,.113,d,casing,T.seam,u,true)
  // Unload from the short end. Wall collision is never ignored by a
  // search for the parcel stored inside a shipping container.
  for(const s of [-1,1]){
    const side=s*z
    m.box(q(0,side),y+.081,w,t-.161,.075,c,T.seam,u)
    wall(q(-x,side),q(x,side))
    for(const l of [-x,x])m.box(q(l,side),y,.12,t,.118,hinge,T.rust,u)
    for(const k of [.016,t-.119])n.box(q(0,side+s*.027),y+k,w,.125,.093,hinge,T.metal,u)
    for(const l of [-x+.15,x-.15])n.box(q(l,side+s*.061),y+.824,.101,.448,.032,gold,T.metal,u)
    mural(m,q(-1.24*s,side+s*.043),u,y+.891,1.981,shop.index,s)
    tile.label(q(1.625*s,side+s*.059),u,y+1.649,1.63,.271,'NL  '+(10000+h%89876),casing,s,2)
  }
  const axis=normal(u)
  m.box(q(-x,0),y+.051,.08,t-.11,d,c,T.seam,u)
  wall(q(-x,z),q(-x,-z))
  if(!open)wall(q(x,z),q(x,-z))
  for(const s of [-1,1]){
    const face=open?u:axis
    const atDoor=(depth,distance)=>open?q(x+distance,s*(z+depth)):q(x+depth,s*distance)
    const centre=atDoor(0,z*.5)
    m.box(centre,y+.058,z-.053,t-.123,.116,c,T.seam,face,true)
    for(const r of [.204,z-.192]){
      n.pole(atDoor(.088,r),y+.108,t-.218,.027,steel,T.metal,5)
      n.box(atDoor(.121,r),y+.944,.227,.045,.064,steel,T.metal,face)
    }
    n.panel(atDoor(.064,z*.47),face,y+1.563,.307,.219,pale,T.paper,...parcelUV(tile))
    if(open)wall(q(x,s*z),q(x+z,s*z))
  }
  const label=shop.name+' · '+shop.crate
  if(open){
    const box=q(-1.992,0)
    m.box(box,y+.101,1.074,.873,1.55,oak,T.wood,u)
    for(const j of [-.537,.537])n.box(q(-1.992,j),y+.092,1.113,.917,.081,dark,T.metal,u)
    tile.obstacle(box,u,1.074,1.55,y,.973,id)
    tile.loot(id,q(-1.423,0),y+.83,shop.type,label,null,{fitting:'dispatch',company:shop.index})
  }else{
    tile.loot(id,q(x+.164,0),y+1.12,shop.type,label,null,{fitting:'dispatch',company:shop.index})
  }
}
function pallet(tile,a,q,y,c){
  const {p,u,w,d,id,type}=a,m=tile.base,n=tile.near
  let h=1.08,name='Freight pallet'
  m.box(p,y-.097,w,.222,d,oak,T.wood,u)
  for(let x=-w*.5+.32;x<w*.5;x+=.634)n.box(q(x,0),y-.051,.421,.111,d+.006,dark,T.wood,u)
  if(type==='drums'){
    name='Oil drums'
    for(let i=-1.5;i<2;i++)for(const k of [-1,1]){
      const foot=q(i*.731,k*.344),color=i>.6&&k===1?rust:c
      m.pole(foot,y+.124,.913,.312,color,T.rust,9)
      n.pole(foot,y+1.039,.029,.319,steel,T.metal,9)
      for(const z of [.299,.736])n.pole(foot,y+z,.036,.326,scale(color,.66),T.metal,9,.326,false)
      n.panel(q(i*.731,k*.648),u,y+.437,.219,.183,pale,T.paper,...parcelUV(tile))
    }
  }else if(type==='reels'){
    name='Cable reels';h=1.59
    for(const i of [-.913,.913]){
      const spool=q(i,0)
      m.pole(spool,y+.151,1.282,.639,dark,T.rust,12)
      for(const z of [.121,1.423])m.pole(spool,y+z,.144,.817,oak,T.wood,12)
      for(let j=1;j<12;j++)n.pole(spool,y+.151+j*.103,.024,.655,0x4b4239,T.metal,12,.655,false)
      n.pole(spool,y+1.564,.011,.206,dark,T.dark,8)
    }
  }else if(type==='lumber'){
    name='Timber stack';h=1.25
    for(let j=0;j<8;j++)m.box(q((j%3-1)*.046,0),y+.125+j*.141,w-.164,.134,d-.057,scale(oak,1+j%3*.158),T.wood,u)
    for(const x of [-1.261,1.261])n.box(q(x,0),y+.077,.063,h-.051,d-.033,deepGreen,T.metal,u)
  }else{
    h=1.492
    for(const k of [-1,1]){
      const pile=q(k*.846,0),top=k===-1?h:1.12
      m.box(pile,y+.12,1.607,top-.126,1.434,k===1?c:oak,k===1?T.rust:T.wood,u)
      for(const z of [-.551,.551])n.box(q(k*.846+z,0),y+.07,.085,top-.039,1.461,dark,T.metal,u)
      for(const j of [-1,1])n.panel(q(k*.846,.731*j),u,y+.361,.438,.376,pale,T.paper,...parcelUV(tile))
    }
  }
  tile.obstacle(p,u,w,d,y-.068,h+.063,id)
  tile.loot(id,p,y+h,'tools',name,null,{place:'hardware',fitting:'pallet',stock:type})
}
export function freightYards(tile){
  // Atlas holdings already reserve space for their own deliveries, scrap
  // stacks and switchgear, including on the far side of a sector boundary.
  const yards=tile.fs.filter(f=>!f.hydro&&!f.port&&!f.fringe&&f.tags.landuse==='industrial'&&f.kind==='area')
  if(!yards.length)return
  for(const a of yardSlots(tile,yards)){
    const {p,u,w,d,h,type}=a
    if(!tile.owns(p))continue
    const corners=rect(p,u,w,d).map(q=>tile.h(q))
    const low=Math.min(...corners),high=Math.max(...corners)
    if(high-low>.151)continue
    const y=(low+high)*.5-.014,q=basis(p,u)
    if(tile.containers.some(f=>dist2(p,f.p)<(w*.5+.901)**2))continue
    if(tile.solids.some(s=>s.entity&&segDist2(p,s.a,s.b)<(w*.5+.513)**2))continue
    const c=hues[(h>>>4)%hues.length]
    if(type==='freight')container(tile,a,q,y,companies[(h>>>16)%companies.length],c)
    else pallet(tile,a,q,y,c)
    tile.shadows.push([p,w*.861,d*1.247,Math.atan2(u[1],u[0])])
  }
}
