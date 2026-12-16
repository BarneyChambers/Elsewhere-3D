import {cargoPalette,cargoStacks} from '../Elsewhere/src/port.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {skylineShapes} from './skyline-shapes.js'
import {T,span} from './mesh.js'
import {add,at,basis,centerBox,hash,hits,middle,normal,rect,scale,segments,sub,unit,width} from './geo.js'

const colours=cargoPalette.map(c=>parseInt(c.slice(1),16))
const rail=0x686d69,ink=0x263b46,concrete=0x8d8171,ivory=0xc8c7bd,oxide=0x974b39
const yellow=0xd29b46,waterline=0x723f36,blue=0x345c65,dark=0x282f32,funnel=0x723836

function quay(tile,f,crop){
  const m=tile.base,n=tile.near,y=f.structure.start
  m.poly(crop(f.p,tile.box),y,concrete,T.quay,[],4,f.port.u,f.port.root)
  // Clip only the original rim. A cropped sector must never grow a wall
  // through the middle of a drive or a row of containers.
  segments({p:[...f.p,f.p[0]]},tile.box,(a,b,u,v,s,e,len)=>{
    if(e-s<.01)return
    const p=add(a,u,s),q=add(a,u,e)
    m.wall(p,q,-.9,y+.9,0x7e8783,T.precast,(e-s)/5,1,s/5)
    if(len<180)return
    const inside=unit(sub(f.port.root,middle(a,b)))
    if(inside[0]*v[0]+inside[1]*v[1]<0)v=[-v[0],-v[1]]
    m.flat(add(middle(p,q),v,.88),u,y+.024,e-s,.21,yellow)
    for(let k=12+Math.ceil((s-12)/14)*14;k<e&&k<len-2;k+=14){
      const foot=add(a,u,k)
      if(!tile.owns(foot))continue
      m.box(foot,-.38,1.3,y+.21,.6,dark,T.rust,u)
      const mooring=add(foot,v,1.74)
      m.pole(mooring,y,.68,.22,dark,T.metal,8,.26)
      n.box(mooring,y+.008,.79,.087,.65,dark,T.metal,u)
      // A low winding of hemp rope stays inside the mooring footprint.
      n.pole(mooring,y+.102,.111,.283,0x94785b,T.wood,9,.289)
      n.box(mooring,y+.6,.93,.18,.42,yellow,T.metal,u)
      tile.obstacle(mooring,u,.67,.56,y,.83)
    }
  })
}

// Keep the lane top and its crossing stripes on the surveyed ramp. The
// public footpath shares the first section, then turns off toward customs.
function lane(tile,f){
  const m=tile.base,foot=f.port.kind==='walk',w=width(f.tags)
  segments(f,tile.box,(a,b,u,v,s,e,len,i)=>{
    if(e-s<.01||foot&&i===1)return
    const p=add(a,u,s),q=add(a,u,e)
    const y=structureAt(f.structure,p),z=structureAt(f.structure,q)
    const ramp=i===1&&f.port.kind==='access'
    const rise=foot?.067:.027
    span(m,p,q,v,y+rise,z+rise,w,ramp?.42:0,foot?0xdac8a8:0x676e6e,foot?T.paving:T.asphalt)
    for(const sign of [-1,1]){
      const off=(w*.5-.17)*sign
      span(m,add(p,v,off),add(q,v,off),v,y+rise+.014,z+rise+.014,.113,0,foot?ivory:yellow,T.solid)
    }
    if(foot)return
    for(let k=2+Math.ceil((s-2)/7.5)*7.5;k<e&&k<len-1.35;k+=7.5){
      const stripe=add(a,u,k)
      const approach=ramp||f.port.kind==='access'&&i===2
      const stripeWidth=approach?2.68:.162
      const shift=approach?-w*.5+1.51:0
      m.flat(add(stripe,v,shift),u,structureAt(f.structure,stripe)+.051,approach?.62:3.5,stripeWidth,ivory)
    }
  })
}

function cargo(tile,f){
  const m=tile.base,n=tile.near,deck=f.structure.start,ashore=f.port.kind==='stack'
  for(const cell of cargoStacks(f)){
    const {p,u,tiers,paint}=cell
    if(!tile.owns(p))continue
    const q=basis(p,u)
    if(ashore){
      tile.obstacle(p,u,12,2.44,deck,2.6*tiers)
      // The perimeter alone allows a flight landing inside a sealed box.
      // Fill the core, leaving the outside walls as the exact collision edge.
      tile.solid(q(-4.8,0),q(4.8,0),deck,2.6*tiers,null,1.2)
      m.flat(p,u,deck+.012,12.57,2.85,0x5f625e,T.concrete,4,.95)
    }
    for(let j=0;j<tiers;j++){
      const colour=colours[(paint+j)%colours.length],y=deck+2.6*j
      m.box(p,y+.02,12,2.55,2.44,colour,T.seam,u)
      for(const side of [-1,1]){
        n.box(q(0,side*1.22),y+2.41,12.03,.16,.084,scale(colour,.76),T.metal,u)
        const end=6.02*side
        n.box(q(end,0),y+.09,.05,2.36,.065,ink,T.metal,u)
        for(const d of [-.84,.84])n.box(q(end,d),y+.18,.075,2.2,.038,0xb8bcac,T.metal,u)
        n.box(q(end,.5),y+1.72,.066,.36,.52,ivory,T.metal,u)
      }
    }
  }
}

// The feet straddle the loading lane. The boom crosses the quay edge
// and covers the beam of a moored vessel even on the widest apron.
function gantryPlan(f){
  const p=f.p[0]
  const {u,across,lane,reach,code}=f.port
  const q=(x,d)=>add(add(p,u,x),across,d)
  const y=f.structure.start
  const a=-lane-5.21,b=reach-5,back=a-14,tip=reach+44
  const tone=f.tags['crane:type']==='portal_crane'?oxide:0x476e72
  const foot=8,top=32,mast=54,head=reach-11
  return {u,across,q,y,a,b,back,tip,tone,foot,top,mast,head,code,reach,lane}
}
function gantry(tile,f){
  if(!tile.owns(f.p[0]))return
  const {u,across,q,y,a,b,back,tip,tone,foot,top,mast,head,code,reach,lane}=gantryPlan(f)
  const m=tile.base,n=tile.near
  const arm=(x,d,h,z,k,j,r,c)=>m.beam(at(q(x,d),y+h),at(q(z,k),y+j),r,c,T.metal,5)
  for(const d of [a,b]){
    m.box(q(0,d),y+1.41,foot*2+4,1.62,1.47,tone,T.metal,u,true)
    tile.obstacle(q(0,d),u,foot*2+4,1.48,y+1.4,1.63)
    for(const x of [-foot,foot]){
      const pt=q(x,d)
      m.box(pt,y,4.65,1.46,1.84,ink,T.metal,u)
      m.box(pt,y+.99,4.72,.51,1.94,yellow,T.metal,u)
      tile.obstacle(pt,u,4.68,1.94,y,3.1)
      for(const k of [-1.58,0,1.58])n.beam(at(q(x+k,d-1),y+.54),at(q(x+k,d+1),y+.54),.53,dark,T.rust,10,.53,true)
      // The joint plate, cap and bolt heads share the near batch.
      n.box(pt,y+2.96,2.64,.89,1.96,scale(tone,.81),T.metal,u)
      n.box(pt,y+3.86,2.71,.09,2.06,dark,T.metal,u)
      for(const side of [-1,1])for(const k of [-.98,.98])
        n.box(q(x+k,d+side),y+3.3,.16,.16,.09,rail,T.metal,u)
      arm(x,d,2,x*.42,d,top,1.07,tone)
      arm(x,d,2,-x*.6,d,23,.35,ivory)
    }
    for(const h of [12,23,top])m.box(q(0,d),y+h,17,1.1,1.69,tone,T.metal,u,true)
  }
  for(const x of [-3.6,3.6]){
    m.box(q(x,(a+b)/2),y+9.1,b-a+2,1.64,1.3,tone,T.metal,across,true)
    arm(x,a,9,x,b,top,.52,tone)
    arm(x,b,9,x,a,top,.52,tone)
    arm(x,a,top,x,head,mast,.77,tone)
    arm(x,b,top,x,head,mast,.72,tone)
    for(const d of [back,tip-18,tip-3])arm(x,head,mast,x,d,top+2.2,.16,ink)
    m.box(q(x,(tip+back)/2),y+top,tip-back,2.1,1.35,tone,T.metal,across,true)
    m.box(q(x,(tip+back)/2),y+top-.36,tip-back,.41,.71,ink,T.metal,across,true)
    for(let d=back+5;d<tip;d+=8)m.box(q(x,d),y+top+2.12,.12,1.4,.12,ivory,T.metal,across)
    m.box(q(x,(tip+back)/2),y+top+3.39,tip-back,.12,.12,ivory,T.metal,across)
  }
  m.box(q(0,head),y+mast-.78,9.4,1.52,1.92,tone,T.metal,u,true)
  m.box(q(0,head),y+mast+.76,.57,.64,.57,0xed472b,T.tail,u)
  m.box(q(0,tip),y+top-.2,9.2,2.4,1.56,ivory,T.metal,u,true)
  m.box(q(0,back+6.4),y+top,10.84,5.72,13,ivory,T.seam,u,true)
  m.box(q(0,back+6.4),y+top+5.7,11.2,.62,13.3,tone,T.metal,u)
  for(const k of [-1,1]){
    const pt=q(k*5.45,back+6.4)
    tile.label(pt,across,y+top+1,10,3.8,code,ink,k)
  }
  const h=hash(f.id),travel=h%3===0?reach+20:-lane,lift=travel>0?23:9+h%7
  m.box(q(0,travel),y+top-1.25,9.4,1.1,5.1,dark,T.metal,u,true)
  m.box(q(5.41,travel),y+top-4.88,2.81,3.73,4.71,ivory,T.metal,u,true)
  m.box(q(5.41,travel),y+top-3.98,2.91,1.88,4.84,ink,T.glass,u)
  for(const x of [-3.7,3.7])for(const d of [-1,1])arm(x,travel+d*2.16,top-1,x,travel+d,lift+.32,.066,dark)
  m.box(q(0,travel),y+lift,10.8,.73,2.3,yellow,T.metal,u,true)
}

function vessel(tile,f,crop){
  const {centre,u,across,metres}=f.port
  const q=(x,d=0)=>add(add(centre,u,x*metres),across,d)
  const m=tile.base,n=tile.near,y=f.structure.start
  m.poly(crop(f.p,tile.box),y,0x647a79,T.metal,[],3,u)
  segments({p:[...f.p,f.p[0]]},tile.box,(a,b,d,v,s,e)=>{
    if(e-s<.01)return
    const p=add(a,d,s),r=add(a,d,e)
    m.wall(p,r,-1.7,3.48,waterline,T.metal)
    m.wall(p,r,1.78,y-1.57,ink,T.hull,e-s,y-1.57,s)
    m.wall(p,r,y+.21,.31,ivory,T.metal)
    tile.solid(p,r,-1.7,y+2.22)
    n.beam(at(p,y+1.37),at(r,y+1.37),.076,ivory,T.metal,4)
    for(let k=Math.ceil(s/3)*3;k<e;k+=3)n.pole(add(a,d,k),y+.48,.89,.059,ivory,T.metal,4)
  })
  cargo(tile,f)
  if(tile.owns(q(-.4))){
    // The wheelhouse overhangs both bridge wings at the aft end.
    m.box(q(-.4),y,15,17,24,ivory,T.metal,u)
    m.box(q(-.4),y+16,18,1.24,33,ivory,T.metal,u,true)
    m.box(q(-.4),y+17.24,14,2.26,28,0x204753,T.glass,u)
    m.box(q(-.4),y+19.5,17,.81,31,ivory,T.metal,u,true)
    for(const h of [3,6.5,10,13.5]){
      m.box(q(-.4),y+h,15.12,1.38,24.12,ink,T.glass,u)
      m.box(q(-.4),y+h-.26,15.96,.29,25.16,concrete,T.metal,u,true)
      for(const d of [-12.13,12.13])for(let k=-6;k<=6;k+=2.4)
        m.box(add(q(-.4,d),u,k),y+h,.56,1.38,.21,ivory,T.metal,u)
    }
    for(let d=-14;d<15;d+=2.8)m.box(add(q(-.4,d),u,7.12),y+17,.28,2.5,.23,ivory,T.metal,u)
    m.box(q(-.462),y,7.1,12.9,10,funnel,T.metal,u)
    m.box(q(-.462),y+12.9,7.26,2.3,10.16,dark,T.metal,u)
    for(const d of [-3,0,3])m.pole(q(-.462,d),y+15.2,2.7,1.01,dark,T.rust,8)
    m.pole(q(-.4),y+20,11,.36,ivory,T.metal,6,.12)
    for(const h of [24,27])m.box(q(-.4),y+h,.4,.36,8,ivory,T.metal,u)
    for(const d of [-9,9])m.pole(q(-.4,d),y+20.2,2.1,.81,ivory,T.metal,7)
    for(const k of [-1,1])tile.label(q(-.384,k*17.04),u,2.75,26,2.35,f.tags.name.toUpperCase(),ink,k)
  }
  if(tile.owns(q(.41))){
    m.pole(q(.41),y,12,.25,ivory,T.metal,6,.1)
    for(const d of [-6,6]){
      m.box(q(.38,d),y,4.4,1.27,3,blue,T.metal,u)
      m.pole(q(.405,d),y,1.28,.68,ink,T.metal)
      m.beam(at(q(.41),y+9),at(q(.385,d),y),.06,dark,T.metal,4)
    }
  }
}

function siding(tile,f){
  const m=tile.base,n=tile.near,y=f.structure.start
  segments(f,tile.box,(a,b,u,v,s,e,len,i)=>{
    if(e-s<.01)return
    const q=(x,d)=>add(add(a,u,x),v,d),mid=(e+s)/2
    m.flat(q(mid,0),u,y+.04,e-s,3.42,0x837971,T.gravel,(e-s)/4,1)
    for(let k=Math.ceil(s/.9)*.9;k<e;k+=.9)n.box(q(k,0),y+.046,.21,.1,2.45,0x706350,T.wood,u)
    for(const d of [-.718,.718]){
      m.box(q(mid,d),y+.071,e-s,.13,.125,rail,T.metal,u)
      n.box(q(mid,d),y+.201,e-s,.018,.096,ivory,T.metal,u)
    }
    if(i!==2||f.tags.service!=='yard')return
    for(let k=11;k<len-8;k+=16.5){
      const p=q(k,0)
      if(!tile.owns(p))continue
      for(const x of [-5.7,-4.2,4.2,5.7]){
        const pt=q(k+x,0)
        m.beam(at(add(pt,v,-1.26),y+.68),at(add(pt,v,1.26),y+.68),.51,dark,T.metal,9,.51,true)
      }
      m.box(p,y+.9,16.1,.61,2.67,ink,T.rust,u,true)
      m.box(p,y+1.51,12,2.6,2.44,colours[hash(f.id+k)%colours.length],T.seam,u)
      tile.obstacle(p,u,16.1,2.67,y,4.11)
      tile.solid(q(k-6.8,0),q(k+6.8,0),y,4.11,null,1.25)
    }
  })
}

function shed(tile,f){
  const {centre,u,code}=f.port
  if(!tile.owns(centre))return
  const m=tile.base,q=basis(centre,u),v=normal(u),y=f.structure.start
  for(const d of [-5.8,5.8]){
    m.box(q(0,d),y,30,9.8,.4,blue,T.seam,u)
    tile.obstacle(q(0,d),u,30,.4,y,9.8)
    for(let x=-14;x<15;x+=4)m.box(q(x,d),y,.24,9.9,.8,ivory,T.metal,u)
  }
  m.box(q(-14.8,0),y,.41,9.8,12,ink,T.metal,u)
  tile.obstacle(q(-14.8,0),u,.41,12,y,9.8)
  m.box(centre,y+9.6,31.3,.4,13.6,concrete,T.seam,u,true)
  m.box(q(14.8,0),y+6.4,.4,3.37,12,blue,T.seam,u)
  tile.label(q(15.06,0),v,y+6.81,10.8,2.43,'RAIL  /  '+code,ink,-1)
}

function berth(tile,f){
  const p=f.p[0],{u,code}=f.port
  if(!tile.owns(p))return
  const m=tile.base,q=basis(p,u),v=normal(u),y=f.structure.start
  for(const d of [-6,6]){
    m.box(q(0,d),y,.47,6.6,.47,ink,T.metal,u)
    m.box(q(0,d),y,.73,.86,.73,yellow,T.metal,u)
    tile.obstacle(q(0,d),u,.73,.73,y,6.6)
  }
  m.box(p,y+5.18,.47,1.81,13.1,blue,T.metal,u,true)
  for(const s of [-1,1])tile.label(q(s*.24,0),v,y+5.29,11.4,1.54,'BERTH  '+code,ink,-s)
  // Survey and cargo equipment can also be searched in Survival.
  const crate=q(1.65,7)
  m.box(crate,y,1.14,1.08,1.12,0xac8e5d,T.wood,u)
  for(const x of [1.27,2.03])m.box(q(x,7),y,.085,1.12,1.14,ink,T.metal,u)
  tile.obstacle(crate,u,1.14,1.12,y,1.12)
  tile.loot(f.id+'/kit',crate,y+1.12,'tools',code+' · Dock equipment')
}

export function buildPort(tile,crop){
  for(const f of tile.fs){
    if(!f.port||!hits(tile.box,f.box))continue
    switch(f.port.kind){
      case 'deck':quay(tile,f,crop);break
      case 'lane':case 'walk':case 'access':lane(tile,f);break
      case 'stack':cargo(tile,f);break
      case 'crane':gantry(tile,f);break
      case 'ship':vessel(tile,f,crop);break
      case 'siding':siding(tile,f);break
      case 'shed':shed(tile,f);break
      case 'berth':berth(tile,f);break
    }
  }
}

// The distant view keeps the working harbour when fine sectors are culled.
// Compact stock plans still produce the exact roof colour and column height.
export function portSkyline(port,origin,vertex,indices){
  if(!port)return
  const {put,quad,block}=skylineShapes(origin,vertex,indices)
  const view=centerBox(origin,1660)
  const box=(p,u,w,d,y,h,c)=>block(rect(p,u,w,d),y,y+h,scale(c,.78),c)
  const beam=(p,q,h,z,v,r,c)=>{
    quad(put(add(p,v,r),h,c),put(add(p,v,-r),h,c),put(add(q,v,-r),z,c),put(add(q,v,r),z,c))
    quad(put(p,h-r,c),put(p,h+r,c),put(q,z+r,c),put(q,z-r,c))
  }
  for(const terminal of port.terminals){
    const f=terminal.deck
    if(!hits(f.box,view))continue
    block(f.p,-.7,f.structure.start,0x838985,concrete)
    for(const g of terminal.cranes){
      const {u,across,q,y,a,b,back,tip,tone,foot,top,mast,head}=gantryPlan(g)
      for(const d of [a,b]){
        box(q(0,d),u,20,1.9,y,3,tone)
        for(const x of [-foot,foot]){
          const s=q(x,d),t=q(x*.42,d)
          beam(s,t,y+2,y+top,across,1.14,tone)
          beam(s,t,y+2,y+top,u,1.14,tone)
        }
      }
      for(const x of [-3.6,3.6]){
        box(q(x,(back+tip)/2),across,tip-back,1.48,y+top,2.2,tone)
        box(q(x,(a+b)/2),across,b-a,1.36,y+9,1.64,tone)
        for(const d of [a,b])beam(q(x,d),q(x,head),y+top,y+mast,u,.97,tone)
        for(const d of [back,tip-3])beam(q(x,d),q(x,head),y+top+2,y+mast,u,.27,ink)
      }
      box(q(0,back+6.4),u,10.84,13,y+top,5.86,ivory)
      box(q(0,head),u,9.4,1.92,y+mast-.78,1.52,tone)
    }
  }
  for(const f of [...port.features,...port.replacements.values()]){
    if(!hits(f.box,view))continue
    const {kind,u,centre,metres}=f.port,y=f.structure.start
    if(kind==='shed')block(f.p,y,y+10,blue,concrete)
    if(kind==='access'||kind==='lane'||kind==='walk'||kind==='siding'){
      const c=kind==='walk'?ivory:0x777979
      for(let i=1;i<f.p.length;i++){
        const a=f.p[i-1],b=f.p[i],v=normal(unit(sub(b,a))),r=width(f.tags)*.5
        const h=structureAt(f.structure,a)+.08,z=structureAt(f.structure,b)+.08
        quad(put(add(a,v,r),h,c),put(add(a,v,-r),h,c),put(add(b,v,-r),z,c),put(add(b,v,r),z,c))
      }
    }
    if(kind==='ship'){
      block(f.p,-.48,1.78,waterline,ink)
      block(f.p,1.78,y,ink,0x647a79)
      const wheel=add(centre,u,-.4*metres)
      box(wheel,u,15,24,y,17,ivory)
      box(wheel,u,14,28,y+17,2.5,ink)
      box(wheel,u,17,31,y+19.5,.81,ivory)
      box(add(centre,u,-.462*metres),u,7.1,10,y,15,funnel)
    }
    if(kind==='stack'||kind==='ship')for(const {p,paint,tiers} of cargoStacks(f)){
      const roof=colours[(paint+tiers-1)%colours.length]
      const points=rect(p,u,12,2.44),top=[],bottom=[]
      for(const a of points){
        top.push(put(a,y+2.6*tiers,roof))
        bottom.push(put(a,y,scale(colours[paint],.78)))
      }
      quad(...top)
      for(let i=0;i<4;i++)quad(top[i],bottom[i],bottom.at(i-1),top.at(i-1))
    }
  }
}
