import {T} from './mesh.js'
import {mural} from './frontage.js'
import {at,basis,rect,normal,inShape,add} from './geo.js'
import {brands,forecourtAxis,motorSite} from './motor-sites.js'
import {placeCar} from './streets.js'

const enamel=0xf5e4b4,steel=0x85918c,rubber=0x272a2b,ivory=0xffefc5
const black=0x151c21
function pump(tile,bay,x,brand,top,site){
  const {q,u,v}=bay,m=tile.base,n=tile.near
  const p=q(x,0),y=tile.h(p),a=Math.sign(x)
  const pos=(z,h,b=0)=>at(q(x+b,z),y+h)
  const body=(z,h,w,r,d,tone,skin=T.metal,base=m)=>base.box(q(x,z),y+h,w,r,d,tone,skin,v,true)
  const {color,ink,trim}=brand
  const ends=[-1,1]
  const ys=ends.map(i=>tile.h(q(x,i*1.94)))
  const bottom=Math.min(...ys,y)-.075
  m.box(p,bottom,1.08,y+.144-bottom,4.24,0xb4aa96,T.concrete,u)
  m.box(p,y+.108,1.09,.058,4.245,trim,T.metal,u,true)
  tile.shadows.push([p,2.9,1.03,Math.atan2(v[1],v[0])])
  for(const side of ends){
    const foot=q(x,side*1.51),h=tile.h(foot)
    // The pylons carry the canopy all the way down through the plinth.
    m.pole(foot,h-.1,top-h+.1,.132,steel,T.metal,8)
    m.pole(foot,h+.061,.871,.187,ink,T.metal,8)
    for(const offset of [.62,.72])n.pole(foot,h+offset,.056,.191,trim,T.metal,8)
    m.beam(at(foot,top-.84),at(add(foot,u,-a*.86),top),.074,ink,T.metal,5)
    tile.solid(foot,foot,h,top-h,null,.176)
  }
  body(0,.15,1.24,.201,.822,0x695546,T.rust)
  body(0,.335,1.13,.91,.74,color,T.concrete)
  body(0,1.18,1.212,.713,.772,enamel,T.plaster)
  body(0,1.87,1.247,.083,.818,steel)
  body(0,1.95,1.156,.084,.717,color)
  body(0,1.334,.997,.41,.79,ink)
  body(0,1.102,1.173,.053,.756,trim)
  tile.obstacle(p,v,1.22,.796,y,2.04)
  // Face the aisle on both islands. The price drum and hose couplings
  // share the existing sign sheet and near geometry batch.
  tile.label(q(x-a*.404,0),v,y+1.361,.945,.356,'0'+(a<0?1:2)+'  /  FUEL',ink,a,4)
  tile.label(q(x-a*.374,0),v,y+.57,.953,.374,brand.name,color,a,brand.style)
  for(let j=-1;j<=1;j++)n.beam(pos(j*.218,1.257,-a*.38),pos(j*.218,1.257,-a*.409),.047,j>0?color:j<0?0x357951:steel,T.metal,8,.047,true)
  mural(n,q(x+a*.373,0),v,y+.519,.976,site.brand,-a)
  const hose=[[.556,1.77,0],[.782,1.85,0],[.939,1.633,0],[1.06,.611,-a*.143],
    [.979,.391,-a*.351],[.904,.353,-a*.421],[.793,.421,-a*.488],[.656,1.13,-a*.427]]
  for(let i=1;i<hose.length;i++)n.beam(pos(...hose[i-1]),pos(...hose[i]),.034,rubber,T.metal,6)
  n.beam(pos(.654,1.107,-a*.427),pos(.542,1.42,-a*.421),.062,ink,T.metal,6,.069,true)
  n.beam(pos(.542,1.42,-a*.421),pos(.485,1.49,-a*.32),.033,steel,T.metal)
  n.beam(pos(.679,1.141,-a*.436),pos(.711,1.323,-a*.46),.035,trim,T.metal)
  for(let j=0;j<5;j++)n.box(q(x,.36-.18*j),y+.436,.123,.035,.751,ink,T.metal,v)
  tile.fixtures.push({...site,id:site.id+'/pump/'+a,station:site.id,p:q(x-a*.407,0),centre:site.p,y:y+1.13,u})
}

function marquee(tile,bay,brand,height,w,d,stop){
  const {u,q}=bay,m=tile.base,n=tile.near,{color,ink,trim}=brand
  const centre=q(0,0),top=height+.54
  m.box(centre,height,w,.142,d,ivory,T.metal,u,true)
  m.box(centre,height+.12,w+.073,.456,d+.073,color,T.concrete,u,true)
  m.box(centre,top,w+.164,.094,d+.164,trim,T.metal,u,true)
  m.box(centre,top+.09,w+.116,.078,d+.116,ink,T.metal,u,true)
  m.box(centre,top+.165,w-.146,.05,d-.146,0x676e69,T.seam,u)
  for(const s of [-1,1]){
    const e=s*d/2
    m.box(q(0,e),height-.027,4.879,.944,.192,ink,T.metal,u,true)
    tile.label(q(0,e+s*.103),u,height,4.747,.854,stop?'PETROL + MOTEL':'MOTOR SERVICE',color,s,brand.style)
    for(const a of [-1,1]){
      // Backlit speed lines run out toward the corners.
      for(let j=0;j<3;j++){
        const length=w*.5-2.62-j*.25
        m.box(q(a*(2.544+.5*length),e+.043*s),height+.19+j*.125,length,.043,.038,j===1?ivory:trim,j===1?T.light:T.metal,u)
      }
      n.box(q(a*2.27,s*1.8),height-.104,1.127,.133,.24,ink,T.metal,u,true)
      n.box(q(a*2.27,s*1.8),height-.119,1.038,.037,.174,ivory,T.light,u,true)
    }
  }
  tile.lights.push({p:centre,y:height-.35,kind:'lamp'})
}

function pylon(tile,site,bay,brand,sign,stop){
  const m=tile.base,n=tile.near,{u,v,q}=bay,{ink,color,trim}=brand
  const p=q(...sign),y=tile.h(p),h=y+4.45
  m.box(p,y-.31,1.33,.59,.84,0xaba593,T.concrete,u)
  m.pole(p,y,4.98,.168,ink,T.metal,8)
  m.pole(p,y+.26,.834,.274,color,T.metal,8,.195)
  m.box(p,h-1.666,1.83,1.606,.246,enamel,T.metal,u,true)
  m.beam(at(add(p,v,-.142),h+.43),at(add(p,v,.142),h+.43),1.326,ink,T.metal,24,1.326,true)
  m.beam(at(add(p,v,-.15),h+.43),at(add(p,v,.15),h+.43),1.244,trim,T.metal,24,1.244,true)
  m.beam(at(add(p,v,-.161),h+.43),at(add(p,v,.161),h+.43),1.164,color,T.metal,24,1.164,true)
  m.box(p,h-.019,3.551,.846,.397,ink,T.metal,u,true)
  if(stop)m.box(p,h-2.64,3.57,.86,.39,trim,T.metal,u,true)
  for(const s of [-1,1]){
    tile.label(add(p,v,s*.205),u,h+.014,3.44,.777,brand.name,color,s,brand.style)
    tile.label(add(p,v,s*.13),u,h-1.614,1.734,.71,'FUEL  +  OIL',ink,s,2)
    if(stop)tile.label(add(p,v,s*.205),u,h-2.59,3.47,.76,stop.name,ink,s,{ink:trim,glow:true})
    for(const a of [-1,1]){
      n.box(add(p,u,a*1.657),h+.82,.042,.199,.056,rubber,T.metal,u)
      n.box(add(p,u,a*1.657),h+.985,.3,.078,.304,ivory,T.light,u,true)
    }
    const face=add(p,v,s*.17)
    for(let j=-2;j<=2;j++)m.beam(at(add(face,u,.278*j),h+.98),at(add(face,u,.387*j),h+1.389-.061*j*j),.032,trim,T.light)
  }
  tile.solid(p,p,y,5.96,null,.421)
  tile.shadows.push([p,1.13,.85,0])
}

function tyreStand(tile,bay,brand,x,id){
  const m=tile.base,n=tile.near,{q,u,v}=bay
  const p=q(x,0),y=tile.h(p)
  m.box(p,y-.17,.92,.941,1.262,brand.ink,T.metal,v,true)
  m.box(p,y+.736,1,.096,1.322,steel,T.metal,v,true)
  for(let i=0;i<4;i++){
    const c=add(p,u,-Math.sign(x)*.646)
    n.box(c,y+.126+i*.149,.824,.117,.04,brand.color,T.metal,v)
    n.box(add(c,u,-Math.sign(x)*.029),y+.188+i*.149,.574,.023,.058,steel,T.metal,v)
  }
  for(const z of [-1.19,1.15]){
    const c=q(x,z),h=tile.h(c)
    for(let i=0;i<(z>0?5:3);i++){
      const a=add(c,u,Math.sin(i*4)*.05)
      m.pole(a,h+i*.197,.211,.384,rubber,T.metal,12)
      m.pole(a,h+.189+i*.197,.038,.338,0x383739,T.metal,12)
      n.pole(a,h+.224+i*.197,.01,.219,black,T.solid,12)
    }
    tile.solid(c,c,h,z>0?1.05:.66,null,.396)
  }
  // Leftover motor oil, the measuring jug and a chipped drain pan.
  for(let i=0;i<3;i++){
    const pt=add(add(p,u,.301-i*.143),v,-.246+i*.238)
    n.pole(pt,y+.828,.244,.087,steel,T.metal,10)
    n.pole(pt,y+.845,.191,.09,i===1?enamel:brand.color,T.plaster,10)
    n.pole(pt,y+.928,.047,.091,i===1?brand.trim:ivory,T.metal,10)
    n.pole(add(pt,v,.024),y+1.072,.026,.032,black,T.metal,7)
  }
  const tray=add(p,u,-.359)
  n.pole(tray,y+.824,.082,.223,0x765449,T.rust,12,.248)
  n.pole(tray,y+.895,.013,.215,black,T.metal,12)
  tile.shadows.push([p,2.51,1.18,Math.atan2(v[1],v[0])])
  tile.obstacle(p,v,.92,1.262,y,.832)
  tile.loot(id+'/toolbox',p,y+.89,'tools','Service trolley',null,{business:'auto'})
}

export function forecourt(tile,f,r){
  const site=motorSite(f)
  if(!site)return false
  const {p,id}=site,brand=brands[site.brand]
  const u=forecourtAxis(f,site,tile.ids.get(id+'/aisle')),v=normal(u),q=basis(p,u),bay={q,u,v}
  const large=rect(p,u,12,8.3).every(a=>inShape(a,f))
  const top=Math.max(...rect(p,u,6.4,4.1).map(a=>tile.h(a)))+3.82
  for(const s of [-1,1])pump(tile,bay,3*s,brand,top,site)
  marquee(tile,bay,brand,top,large?11.81:9.14,large?7.64:5.94,f.highwayStop)
  const sign=[[-5.49,-5.96],[5.49,-5.96],[-4.32,-3.41],[-3.14,-3.43]].find(t=>rect(q(...t),u,2.31,1.03).every(a=>inShape(a,f)))
  if(sign)pylon(tile,site,bay,brand,sign,f.highwayStop)
  if(rect(q(5,0),u,1.5,3.63).every(a=>inShape(a,f)))tyreStand(tile,bay,brand,5,id)
  for(let i=-4;i<=4;i++)if(Math.abs(i)>1){
    const a=q(i*3.34+(i<0?-1:1),0)
    if(rect(a,u,3.1,5.4).every(b=>inShape(b,f))&&r()>.26)placeCar(tile,a,v,id+i,r,r()<.47)
  }
  return true
}
