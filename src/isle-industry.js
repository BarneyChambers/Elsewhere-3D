import {add,at,basis,normal,scale,TAU} from './geo.js'
import {T} from './mesh.js'
import {crossing,reserve,sections,signboard,upright} from './isle-craft.js'
import {stadium} from './isle-stadium.js'

const xAxis=[1,0],zAxis=[0,1],iron=0x3d494c,steel=0x798c8e,teal=0x29797a
const straw=0xd6a441,red=0xb4442e,cream=0xe3dfcc,wood=0x866045,slate=0x413f3c
function tank(tile,f,p,h){
  const k=f.isle,{height:l,radius:r}=k,m=tile.base,n=tile.near
  const silo=k.role==='silo',column=k.role==='column',chimney=k.role==='chimney',turret=k.role==='turret'
  const c=turret?0xbba886:column?0x9eada7:cream,t=turret?T.ashlar:silo?T.siding:T.metal
  const y=h+l,sides=turret?12:r>10?28:16
  m.pole(p,h-.24,.95,r+.69,0x918a7a,turret?t:T.concrete,sides)
  if(chimney){
    for(let i=0;i<9;i++){
      const w=r*(1-i*.052)
      m.pole(p,h+i*l/9,l/9,w,i>2?i%2?cream:red:0x8b6255,i>2?t:T.brick,16,w-.052*r,false)
    }
    m.pole(p,y-.24,.26,r*.59,iron,T.dark,16)
    m.pole(p,y,.47,.29,red,T.red)
  }else{
    m.pole(p,h+.6,l-.77,r,c,t,sides)
    m.pole(p,y-.19,.38,r+.27,turret?0xd5c49c:steel,t,sides)
    m.pole(p,y+.19,turret?r*1.23:silo?3:1.8,r+.35,turret?0x415868:silo?teal:0xb1b6ab,turret?T.roof:T.seam,sides,.24)
    if(turret){
      for(let i=0;i<sides;i+=2){
        const a=(i+.5)*TAU/sides,u=[Math.cos(a),Math.sin(a)]
        n.box(add(p,u,r*.968),y-3.4,.36,2,.09,0x28221d,T.dark,normal(u))
      }
    }else{
      for(let z=4;z<l-1;z+=column?6:4.25){
        m.pole(p,h+z,column?1.45:.17,r+.041,column?red:steel,T.metal,sides,r+.041,false)
        if(column)m.pole(p,h+z-.13,.17,r+.89,iron,T.metal,sides)
      }
      for(const side of [-1,1])n.pole(add([p[0]+side*.39,p[1]],zAxis,r+.21),h+.4,l+.84,.061,straw,T.metal,5)
      for(let i=.84;i<l+.8;i+=.64)n.box(add(p,zAxis,r+.21),h+i,.82,.055,.055,straw,T.metal)
      if(!column){
        m.pole(p,h+1.9,1.4,r+.028,teal,T.metal,sides,r+.028,false)
        const q=add(p,xAxis,r-.12)
        m.pole(q,y,.84,.94,iron,T.metal,10)
        n.pole(q,y+.83,.24,1.02,cream,T.slab,10)
      }
    }
  }
  tile.solid(p,p,h-.1,l+.1,null,r+.1)
}
function pipe(tile,f){
  const routes=reserve(tile,f),m=tile.base,n=tile.near
  sections(tile,f,13,e=>{
    const {a,b,p,u,v,h}=e
    for(const [d,c] of [[-.62,0xa6a9a1],[.27,teal],[.92,straw]]){
      const r=d<0?.4:.224
      m.beam(at(add(a,v,d),h),at(add(b,v,d),h),r,c,T.metal,8,r,true)
      if(!e.j||e.j%2===1)n.beam(at(add(a,v,d),h),at(add(add(a,v,d),u,.18),h),r+.1,iron,T.metal,8)
    }
    m.box(p,h-.87,e.len,.43,2.74,iron,T.truss,u,true)
    if(crossing(routes,p,1,h,1.84))return
    for(const s of [-1,1]){
      const q=add(p,v,s*1.1)
      upright(tile,q,tile.h(q)-.2,h-.85,.18,steel,T.metal,5)
      n.beam(at(add(q,u,-2.1),h-.86),at(q,h-3.2),.082,iron,T.metal)
      n.beam(at(add(q,u,2.1),h-.86),at(q,h-3.2),.082,iron,T.metal)
    }
  })
}
function gantry(tile,p,h,k){
  const m=tile.base,n=tile.near,y=h+k.height
  for(const side of [-1,1]){
    const q=add(p,zAxis,(k.width*.5-4.6)*side)
    for(const s of [-1,1]){
      const a=add(q,xAxis,s*4)
      m.box(a,h,2,.5,1.9,iron,T.metal)
      m.beam(at(a,h),at(q,y),.72,straw,T.metal,4,.42)
      tile.solid(a,q,h,k.height,null,.69)
    }
    m.box(q,y-4.5,4,.39,.66,red,T.metal)
  }
  m.box(p,y,3.61,2.8,k.width,straw,T.truss,xAxis,true)
  m.box(p,y-.37,3.72,.37,k.width,iron,T.metal,xAxis,true)
  m.box(add(p,zAxis,-19),y-3.44,3.1,3.2,4.8,straw,T.curtain,xAxis,true)
  const q=add(p,zAxis,6)
  for(const s of [-1,1])n.pole(add(q,xAxis,s*.38),y-6.8,6.45,.046,iron,T.metal)
  m.box(q,y-6.92,1.56,.86,1.15,red,T.metal,xAxis,true)
}
function ore(tile,p,h,k){
  const m=tile.base
  for(const s of [-1,1]){
    const q=add(p,zAxis,15*s)
    m.box(q,h,34,3.7,.65,0x807769,T.concrete)
    tile.obstacle(q,xAxis,34,.65,h,3.7)
  }
  for(let j=-1;j<=1;j++){
    const q=add(p,xAxis,j*7),l=k.height*(1-.28*Math.abs(j))
    m.pole(q,h-.14,l,9.8,j?0x684637:0x824f3e,T.gravel,9,1.83)
    tile.solid(q,q,h,l,null,8.9)
  }
}
function loadingBay(tile,p,h,k){
  const m=tile.base,n=tile.near,q=basis(p,xAxis),s=-k.side
  m.box(q(0,s*.29),h,6.52,6.36,.63,0x434949,T.metal)
  m.box(q(0,s*.66),h+.91,4.82,4.72,.16,steel,T.shutter)
  m.box(q(0,s*.8),h,5.1,.92,1.41,0x9e9783,T.precast)
  m.box(q(0,s*1.34),h+6.3,8,.43,3.8,teal,T.seam,xAxis,true)
  for(const sign of [-1,1]){
    n.box(q(sign*2.77,s*.68),h+.91,.31,5,.36,straw,T.metal)
    n.pole(q(sign*3.41,s*1.25),h,1.43,.138,straw,T.metal)
    n.box(q(sign*2.17,s*1.46),h+.2,.45,.69,.27,slate,T.dark)
  }
  signboard(tile,q(0,s*.95),xAxis,h+7,k.text,0x263d42,2)
  tile.obstacle(q(0,s*.58),xAxis,6.55,1.31,h,6.4)
}
function trailer(tile,p,h,k){
  const m=tile.base,n=tile.near,q=basis(p,xAxis),s=k.side
  m.box(p,h+1.18,13,3,2.64,s>0?0xa14c38:0x437d84,T.siding,zAxis,true)
  // A long box whose local span is north-south.
  m.box(p,h+.91,12.9,.29,2.5,iron,T.metal,zAxis,true)
  m.box(q(0,6.52*s),h+1.26,2.58,2.71,.16,cream,T.shutter)
  for(const j of [-1,1]){
    n.box(q(.63*j,6.63*s),h+1.31,.078,2.56,.097,iron,T.metal)
    n.box(q(j,-4.9*s),h,.21,1.08,.24,iron,T.metal)
    for(let l=0;l<3;l++){
      const a=q(j*1.19,s*(2.6+1.06*l))
      n.beam(at(add(a,xAxis,-.21),h+.51),at(add(a,xAxis,.21),h+.51),.51,0x252322,T.dark,9,.51,true)
    }
  }
  tile.obstacle(p,xAxis,2.72,13.08,h,4.19)
}
function bridge(tile,p,h){
  const m=tile.base,n=tile.near
  m.box(p,h+4.2,4.8,4.3,33,0x9eb0b1,T.curtain,xAxis,true)
  for(const z of [4.13,8.53])m.box(p,h+z,5.12,.44,33.5,0xc6cac8,T.seam,xAxis,true)
  const q=add(p,zAxis,15.5)
  m.pole(q,h+3.65,5.65,3.81,steel,T.siding,14)
  m.box(add(q,xAxis,3.8),h+4.22,5.2,4.44,4,iron,T.louver,xAxis,true)
  for(const d of [-12,9,16])upright(tile,add(p,zAxis,d),h,h+4.38,.62,steel,T.metal)
  for(let i=-14;i<14;i+=4)n.box(add(p,zAxis,i),h+3.9,5.15,4.82,.26,cream,T.metal)
  n.flat(add(p,zAxis,32),xAxis,h+.08,.21,24,straw,T.mark)
}

// The mill sails and water wheel reuse the turbine's vertex displacement.
// Store the axle and each corner's local offset for the shadow pass too.
function mill(tile,p,h,wind){
  const m=tile.base,axis=wind?zAxis:xAxis,u=[axis[1],-axis[0]],q=basis(p,u),y=h+(wind?14.3:3.03)
  function blade(angle,corners,c){
    const i=m.n,C=Math.cos(angle),S=Math.sin(angle)
    for(const [d,e,z] of corners){
      const x=C*d-S*e,b=S*d+C*e
      m.vertex(at(q(x,z),y+b),[axis[0],0,axis[1]],x,b,T.rotor,c)
    }
    m.indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  if(wind){
    m.pole(p,h,16.6,4.91,cream,T.plaster,18,2.6)
    m.pole(p,h+16.5,4.7,3.4,0x8c4531,T.roof,18,.41)
    m.pole(p,h+5.2,.42,5.62,wood,T.wood,18)
    m.box(q(0,4.67),h,1.54,2.71,.51,wood,T.door)
    for(let i=0;i<8;i++){
      const a=TAU*i/8,v=[Math.cos(a),Math.sin(a)]
      m.box(add(p,v,3.7),h+7.8,.99,1.44,.34,0x2d4348,T.homeGlass,normal(v))
    }
    m.beam(at(p,y),at(q(0,5.58),y),.56,0x6b4031,T.wood,12,.46,true)
    for(let i=0;i<4;i++){
      const a=TAU*i/4
      blade(a,[[0,-.18,5],[10.73,-.18,5],[10.73,.18,5],[0,.18,5]],wood)
      blade(a,[[2,.14,5.1],[10.72,.14,5.1],[10.72,2.13,5.19],[2,1.19,5.13]],cream)
      for(let j=2;j<11;j+=.88)blade(a,[[j,-.2,5.24],[j+.1,-.2,5.24],[j+.1,1+j*.113,5.25],[j,1+j*.113,5.25]],wood)
    }
    tile.solid(p,p,h,17,null,4.89)
  }else{
    m.beam(at(q(0,-3.2),y),at(q(0,6),y),.42,wood,T.wood,10,.42,true)
    upright(tile,q(0,-2.69),h-.63,y+.42,.42,wood,T.wood)
    for(let i=0;i<20;i++){
      const a=TAU*i/20
      blade(a,[[2.54,0,-1.47],[3.47,0,-1.47],[3.47,.16,1.47],[2.54,.16,1.47]],scale(wood,i%2?.95:1.23))
      for(const s of [-1,1]){
        const z=1.35*s
        blade(a,[[2.63,-.46,z],[3.03,-.5,z],[3.03,.5,z],[2.63,.46,z]],0x593a28)
        if(i%2===0)blade(a,[[0,-.11,z],[2.84,-.11,z],[2.84,.11,z],[0,.11,z]],wood)
      }
    }
    tile.obstacle(p,xAxis,3.1,6.56,h-.4,6.93)
  }
}
function farm(tile,f,p,h,k){
  const m=tile.base,n=tile.near,trough=k.role==='trough',fish=!f.tags.amenity,q=basis(p,xAxis)
  const w=fish?5.1:trough?5.64:8.94
  for(const side of [-1,1]){
    const x=side*w*.47
    m.box(q(x,0),h,.14,fish?2.17:.98,1.52,fish?wood:iron,fish?T.wood:T.metal)
    m.box(q(0,side*.71),h+(fish?1.94:.28),w,fish?.22:.67,.11,wood,T.wood)
  }
  if(fish){
    for(let i=-2;i<=2.01;i+=.38){
      const p=q(i,.71),hue=i>0?0xa6b2a6:0xafa385
      n.pole(p,h+.99,.91,.063,hue,T.metal,6,.146)
      n.pole(p,h+1.81,.18,.153,0x6b8278,T.metal,5,.045)
      n.pole(p,h+.85,.17,.137,0x617874,T.metal,5,.042)
    }
  }else if(trough){
    m.box(p,h+.09,w,.35,1.45,steel,T.metal)
    m.flat(p,xAxis,h+.8,w-.21,1.31,0x68a5a3,T.water)
    n.pole(q(2.39,0),h+.52,.84,.085,iron,T.metal)
  }else{
    m.box(p,h+.33,w-.52,.81,1.3,0xbc964a,T.grass)
    for(let i=-w*.42;i<w*.44;i+=.47)
      for(const s of [-1,1])n.beam(at(q(i,s*.39),h+.41),at(q(i,s*1.1),h+1.62),.064,wood,T.wood,4)
  }
  tile.obstacle(p,xAxis,w,1.5,h,fish?2.2:1.1)
}

export function islandIndustry(tile,f){
  const k=f.isle,role=k.role,p=f.p[0],h=f.structure?.start
  if(role==='pipe')return pipe(tile,f)
  if(role==='stadium')return stadium(tile,f)
  if(f.kind!=='point'||!tile.owns(p))return
  switch(role){
    case 'tank':case 'silo':case 'column':case 'chimney':case 'turret':return tank(tile,f,p,h)
    case 'gantry':return gantry(tile,p,h,k)
    case 'ore':return ore(tile,p,h,k)
    case 'loading':return loadingBay(tile,p,h,k)
    case 'trailer':return trailer(tile,p,h,k)
    case 'airbridge':return bridge(tile,p,h)
    case 'windmill':case 'wheel':return mill(tile,p,h,role==='windmill')
    case 'rack':case 'trough':return farm(tile,f,p,h,k)
  }
}
