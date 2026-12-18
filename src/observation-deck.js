import {T} from './mesh.js'
import {add,at,basis,dist,middle,normal,sub,unit} from './geo.js'

const steel=0x35515a,dark=0x182e38,bronze=0xba8155,ivory=0xf1e2bc

// Stone plinths follow the surveyed seven-sided footprints. The four
// inclined steel legs meet these tops rather than a second set of piers.
export function towerPlinth(tile,f){
  const ring=f.p,y=tile.h(ring[0]),top=y+Number(f.tags.height)
  const low=Math.min(...ring.map(p=>tile.h(p)))-.45
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length]
    tile.base.wall(a,b,low,top-low,0xb9a695,T.ashlar)
    tile.base.wall(b,a,low,top-low,0xb9a695,T.ashlar)
    tile.base.beam(at(a,top),at(b,top),.18,0xd4c6b0,T.stone,5)
    tile.solid(a,b,low,top-low)
  }
  tile.base.poly(ring,top,0xc5b3a6,T.slab)
}

function lattice(tile,f){
  const m=tile.base,{span,base,elevation}=f.viewing
  const p=f.p[0],u=f.design.axis,q=basis(p,u)
  const y=base+4,h=elevation-y-1
  const bays=Math.ceil(h/14)
  const corner=(i,j)=>{
    const t=j/bays,r=8.9+(span-8.9)*(1-t)**3
    return at(q(i===1||i===2?r:-r,i>1?r:-r),j?y+h*t:base-1)
  }
  for(let i=0;i<4;i++){
    const k=(i+1)%4
    for(let j=0;j<bays;j++){
      const a=corner(i,j),b=corner(k,j),c=corner(i,j+1),d=corner(k,j+1)
      // The first cross-braces start a full bay above the public paths.
      m.beam(a,c,.54-.24*j/bays,steel,T.metal,7)
      m.beam(c,d,j%5?.18:.42,j%5?steel:bronze,T.metal,5)
      if(j){
        m.beam(a,d,.126,steel,T.metal,4)
        m.beam(b,c,.126,steel,T.metal,4)
      }
    }
  }
  // The advertised height includes the signal cap.
  const peak=base+Number(f.tags.height)
  m.pole(p,elevation,3.25,.81,dark,T.metal,12,.64)
  tile.solid(p,p,elevation,3.25,null,.81)
  m.pole(p,elevation+3.25,peak-elevation-3.64,.38,steel,T.metal,9,.12)
  m.pole(p,peak-.39,.39,.21,0xff492a,T.red)
  m.box(p,elevation-1,26,1,26,dark,T.metal,u,true)
  m.flat(p,u,elevation+.007,25.66,25.66,0xbcaf95,T.terrazzo,10,10)
  m.box(p,elevation+3.12,5,.28,5,bronze,T.metal,u,true)
}

function parapet(tile,f){
  const m=tile.base,{floor,elevation:y}=f.viewing
  for(const [i,a] of floor.entries()){
    const b=floor[(i+1)%4],u=unit(sub(b,a)),v=normal(u),mid=middle(a,b)
    const w=dist(a,b)
    // Thin stainless cables protect the outlook above a continuous rail.
    tile.solid(a,b,y-.16,2.78,null,.11)
    m.box(mid,y,w,.23,.31,dark,T.metal,u)
    for(let j=0;j<10;j++)m.pole(add(a,u,w*j/10),y,2.46,.047,steel,T.metal,6)
    for(const h of [.47,.71,.95,1.12,1.99,2.44])
      m.beam(at(a,y+h),at(b,y+h),h===1.12?.064:h===2.44?.037:.018,h===1.12?bronze:steel,T.metal,6)
    // Mark the bearing of the actual outward normal, even on a rotated site.
    const deg=(Math.round(Math.atan2(-v[0],v[1])*180/Math.PI)+360)%360
    const bearing=['N','NE','E','SE','S','SW','W','NW'][Math.round(deg/45)%8]
    const sign=add(mid,v,.113)
    m.box(sign,y+.73,1.7,.36,.09,dark,T.metal,u)
    tile.label(add(sign,v,.052),u,y+.746,1.58,.31,bearing+'  '+deg+'°',dark,1,{ink:ivory})
  }
}

function viewingLift(tile,f){
  const m=tile.base,{shaft,base,lift,height,elevation}=f.viewing
  const p=f.arrival,u=f.design.axis,v=normal(u),axis=[-v[0],-v[1]],ground=tile.h(p)
  const low=Math.min(ground,base)-.61,top=elevation+3.32,front=add(shaft,v,-1.206)
  m.box(shaft,low,2.75,top-low,2.4,steel,T.seam,u,true)
  m.box(shaft,top-.24,2.93,.24,2.62,bronze,T.metal,u,true)
  tile.obstacle(shaft,u,2.75,2.4,low,top-low)
  const levels=[{p,y:ground,level:0},{p,y:elevation,level:1}]
  for(const {y,level} of levels){
    for(const side of [-1,1]){
      m.box(add(front,u,side*.403),y+.02,.795,2.21,.077,0x9dafab,T.metal,u)
      m.box(add(front,u,side*.86),y,.092,2.36,.22,bronze,T.brass,u)
    }
    m.box(add(front,u,1.065),y+1.12,.16,.29,.14,ivory,T.light,u)
    m.box(front,y+2.38,2.62,.48,.22,dark,T.enamel,u,true)
    tile.label(add(front,v,-.116),u,y+2.405,2.48,.42,level?'↓   Plaza':'↑   Deck  '+height+' m',dark,-1,{ink:ivory,glow:true})
    tile.lights.push({p,y:y+2.56,kind:'strip'})
    tile.fixtures.push({id:lift,type:'transit',service:'Observation tower',level,levels,viewing:height,
      code:'A',axis,p,y:y+1.29,u,name:'Lift  ·  '+f.tags.name})
  }
}

export function observationTower(tile,f){
  if(tile.owns(f.p[0])){
    lattice(tile,f)
    parapet(tile,f)
  }
  // Own both landings in the sector with the actual finished pavement.
  if(tile.owns(f.arrival))viewingLift(tile,f)
}
