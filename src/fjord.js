import {fjordSample} from '../Elsewhere/src/fjord.js'
import {add,at,clamp,dir,dist2,dot,gridHash,normal,random,scale,sub,TAU,unit} from './geo.js'
import {T} from './mesh.js'
import {slab} from './talus.js'

// Glacial plucking leaves jointed ribs on the steeper faces. Follow the
// uphill direction at this particular point, not the island's long axis.
// Both ends of a rib and its outer edges disappear back into the slope.
function granite(tile,p,y,r,up,grade,c){
  const u=normal(up),w=r(1.2,5.1),d=w*r(.38,.76)
  const h=Math.min(19,grade*d*r(1.04,2.26)),lean=r(-.48,.48)
  const cuts=[[-1,-.48],[-.75,.38],[-.43,1],[.26,.89],[.81,.31],[1,-.47]]
  const rings=[[-1,-.27],[-.72,.57],[.23,1],[.61,.84],[.83,.53],[1,-.46]]
  let previous
  const head=r(-.25,.25)
  for(const [t,k] of rings){
    const row=cuts.map(([x,b])=>{
      const lateral=w*(x+t*lean+r(-.07,.07))
      const retreat=d*(.14+t*.37-Math.min(b,k)+r(-.052,.052))
      return at(add(add(p,u,lateral),up,retreat),y+h*(t+x*head+r(-.052,.052)))
    })
    if(previous)for(let j=1;j<row.length;j++){
      const tint=scale(c,r(.88,1.1)*(t<0?.74:t===1?1.17:1))
      tile.base.quad(previous[j-1],previous[j],row[j],row[j-1],tint,T.stone,1,.2,null,0,.4*(t+1))
    }
    previous=row
  }
}

// Wind from the open sound bends the crown inland. Long lower limbs
// droop and a few bare branches project through the shorter needle fans.
function spruce(tile,p,y,r,wind){
  const m=tile.base,h=r(3.1,8.6),w=h*r(.014,.023),lean=r(.04,.18)
  const bark=r.pick([0x604c40,0x675447,0x4e493e]),leaves=r.pick([0x405943,0x536844,0x354c44])
  const trunk=t=>at(add(p,wind,lean*h*t*t),y+t*h)
  m.beam(trunk(-.07),trunk(.48),w*1.33,bark,T.bark,6,w*.73)
  m.beam(trunk(.48),trunk(1),w*.73,bark,T.bark,5,.012)
  for(let j=0;j<18;j++){
    const t=(j+.5)/18,level=.17+.78*t,u=dir(j*2.4+r(-.13,.13))
    const radius=h*(.21-.162*t)*r(.84,1.24)*(1+dot(u,wind)*.31)
    const base=trunk(level),tip=add([base[0],base[2]],u,radius)
    const end=at(tip,base[1]-radius*r(.05,.37))
    if(j<10)tile.near.beam(base,end,w*.31,bark,T.bark,3,.009)
    if(j<2&&r()<.5)continue
    const v=normal(u),s=radius*.61
    const corner=(q,d)=>[q[0]+v[0]*d,q[1]-.09*s,q[2]+v[1]*d]
    m.quad(corner(end,-s),corner(end,s),corner(base,s*.67),corner(base,-s*.67),
      scale(leaves,r(.78,1.23)),T.leaf,1,1,[u[0]*.6,.8,u[1]*.6])
    m.panel(tip,v,end[1]-s*.74,s*2,s*1.77,scale(leaves,r(.84,1.1)),T.leaf)
  }
  tile.solid(p,p,y,h*.71,null,w*1.15)
  tile.shadows.push([p,h*.27,h*.24,0])
}

function heather(tile,p,y,r){
  const h=r(.21,.76),c=r.pick([0x66713b,0x818b46,0x696d3c,0x717843])
  const bloom=r.pick([0xe49da4,0xc581aa,0xbf84af,0xe7dec6])
  for(let i=0;i<5;i++){
    const u=dir(i*2.4),q=add(p,u,r(.07,.68)*h),k=h*r(.58,1.02)
    tile.base.panel(q,normal(u),y-h*.17,h*1.22,k,scale(c,r(.83,1.17)),T.leaf)
    tile.near.panel(q,u,y-.04,k*1.25,k*.93,c,T.weeds)
    if(r()<.37)tile.near.pole(q,y+k*.64,.09,.038,bloom,T.solid,5,.018)
  }
  tile.shadows.push([p,h*1.14,h,0])
}

// The same broken rock weathers into dark, tide-washed shingle below
// the cliffs. Keep collision on the large erratics, not the loose chips.
function erratic(tile,p,y,r,axis,c,beach){
  const size=beach?r(.18,1.09):r(.3,1.84),h=size*r(.39,.88)
  slab(tile.base,p,y,r,axis,size,h,c,size<.4)
  tile.shadows.push([p,size*1.23,size,Math.atan2(axis[1],axis[0])])
  if(h>.36)tile.solid(p,p,y,h,null,size*.71)
  const count=beach?8:3
  for(let i=0;i<count;i++){
    const q=add(p,dir(r(0,TAU)),size*r(.8,2.1))
    if(!tile.owns(q))continue
    const s=r(.07,.27)*size
    const level=tile.h(q)
    if(level>.02&&Math.abs(level-y)<size)
      slab(tile.near,q,level,r,axis,s,s*r(.27,.67),scale(c,r(.78,1.23)),true)
  }
}

export function buildFjord(tile,site){
  const [x0,z0,x1,z1]=tile.box,step=5
  const look=unit(sub(site.stops[0].look,site.lookout))
  for(let i=Math.floor(x0/step);i*step<x1;i++)for(let j=Math.floor(z0/step);j*step<z1;j++){
    const r=random(gridHash(site.seed+381,i,j))
    const p=[(i+r(.06,.94))*step,(j+r(.06,.94))*step]
    if(!tile.owns(p))continue
    const a=fjordSample(site,...p)
    if(!a||a.water||a.shore<.25)continue
    const distance=dist2(p,site.lookout)
    if(distance<18)continue
    const y=tile.h(p),x=p[0],z=p[1]
    if(y<.02)continue
    const delta=[tile.h([x+1,z])-tile.h([x-1,z]),tile.h([x,z+1])-tile.h([x,z-1])]
    const grade=Math.hypot(...delta)*.5
    const beach=a.cover==='gravel',snow=a.cover==='snow',green=a.cover==='grassland'
    const c=scale(snow?0xc5cdd1:beach?0x656267:0x88858a,r(.76,1.17))
    if(grade>1.12){
      if(distance>196&&r()<.17)granite(tile,p,y,r,unit(delta),grade,c)
    }else if(grade<.6&&green&&r()<.8){
      const visible=distance<1024&&dot(look,unit(sub(p,site.lookout)))>.34
      if(!visible&&distance>76&&r()<.32)spruce(tile,p,y,r,site.u)
      else heather(tile,p,y,r)
    }else if(distance>64&&(beach||r()<clamp(.34-grade*.2,.05,.34))){
      erratic(tile,p,y,r,site.u,c,beach)
    }
  }
}
