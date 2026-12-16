import {T} from './mesh.js'
import {add,at,basis,dir,dist,lerp,normal,scale,sub,TAU,unit} from './geo.js'
import {skylineShapes} from './skyline-shapes.js'

const steel=0x78898c,ink=0x283b43,cream=0xeee5cc,amber=0xf2a630,cement=0xbdb5a3
const enamel={water:0x20788c,sewage:0x486752,heat:0xa04531,glass:0x287661}
const invert=u=>[-u[0],-u[1]]

function sign(tile,f,q){
  const {u,w,h,code}=f.yard,m=tile.base
  for(const x of [-6,6]){
    m.box(q(x,0),h-.1,.25,3.52,.25,ink,T.metal,u)
    tile.solid(q(x,0),q(x,0),h,3.4,null,.18)
  }
  m.box(q(0,0),h+.83,w,2.49,.4,enamel[code],T.metal,u,true)
  m.box(q(0,0),h+3.32,w+.21,.14,.6,cream,T.metal,u,true)
  m.box(q(0,.23),h+.92,w-.19,.14,.07,amber,T.solid,u)
  tile.solid(q(-w/2,0),q(w/2,0),h+.83,2.49,null,.19)
  tile.label(q(0,.22),u,h+1.21,w-.6,1.77,f.tags.name.toUpperCase(),enamel[code],1,{ink:cream})
}

function hall(tile,f,q){
  const {centre:c,u,v,w,d,h,height:H,code}=f.yard
  const m=tile.base,n=tile.near,paint=enamel[code],boilers=code==='heat',top=h+H
  tile.obstacle(c,u,w,d,h-.18,H+.18,f.id)
  m.box(c,h-.18,w,1.12,d,cement,T.precast,u)
  m.box(c,h+.94,w-.09,H-1.13,d-.09,boilers?0x994c35:0xc7cbbe,boilers?T.brick:T.siding,u)
  m.box(c,top-.23,w+.56,.27,d+.52,ink,T.metal,u,true)
  m.box(c,top-.81,w+.19,.58,d+.18,paint,T.enamel,u)
  for(const side of [-1,1]){
    const face=side*d/2,axis=side===1?u:invert(u)
    const sideAxis=side===1?invert(v):v
    m.panel(q(side*w/2,0),sideAxis,h+H*.49,d-.45,H*.29,0x417886,T.curtain,d/3.2,1)
    for(let i=0;i<=6;i++)m.box(q(side*w/2,(i/6-.5)*(d-.31)),h,.29,H-.6,.24,cream,T.metal,u)
    for(const x of [-w*.29,0,w*.29]){
      const p=q(x,face)
      m.panel(p,axis,h+.21,6,Math.min(4.1,H*.5),paint,T.shutter)
      m.box(q(x,face+side*.76),h+Math.min(4.37,H*.5+.28),6.64,.24,1.65,ink,T.metal,u,true)
      for(const j of [-1,1]){
        const post=q(x+j*3.28,face+side*.8)
        n.pole(post,h,1.01,.113,amber,T.metal)
        n.pole(post,h+.65,.16,.119,ink)
        tile.solid(post,post,h,1.01,null,.115)
      }
    }
    m.panel(q(0,face),axis,top-1.96,w-1.1,1.06,0x628d94,T.curtain,w/2.6,1)
    tile.label(q(0,face+side*.08),u,top-2.09,Math.min(w-2,22),1.53,f.tags.name,paint,side,{ink:cream})
  }
  for(const x of [-w*.28,0,w*.28]){
    const p=q(x,d*.13)
    m.box(p,top,6.6,1.43,3.41,steel,T.louver,u)
    for(const side of [-1,1]){
      const a=q(x+side*1.55,d*.13)
      m.pole(a,top+1.41,.16,1.16,ink,T.metal,12)
      n.pole(a,top+1.57,.09,.32,steel,T.metal)
      for(let i=0;i<3;i++)n.flat(a,dir(i*TAU/3),top+1.59,.21,2.11,steel,T.metal)
    }
  }
}

// One rigid cylinder per raised vessel keeps the service road dry and
// prevents a player from passing through the curved wall between posts.
function vessel(tile,f,q){
  const {centre:c,radius:r,u,h,height:H,type,code}=f.yard
  const m=tile.base,n=tile.near,top=h+H,paint=enamel[code]
  const closed=type==='store'||type==='reservoir',clarifier=type==='clarifier'
  const count=40
  tile.solid(c,c,h-.17,H+.24,null,r)
  m.pole(c,h-.17,H+.17,r,closed?0xc1cbc4:cement,closed?T.metal:T.precast,count)
  m.pole(c,h+.21,.51,r+.08,paint,T.enamel,count)
  m.pole(c,top-.25,.26,r+.13,ink,T.metal,count)
  const rim=(i,radius)=>q(Math.cos(i*TAU/count)*radius,Math.sin(i*TAU/count)*radius)
  if(closed){
    m.pole(c,top-.83,.46,r+.1,paint,T.enamel,count)
    m.pole(c,top,1.42,r,steel,T.metal,count,1.71)
    m.pole(c,top+1.41,.66,1.75,ink,T.louver,12)
    m.pole(c,top+2.07,.15,1.94,paint,T.metal,12)
    for(let i=0;i<count;i+=2){
      n.pole(rim(i,r),h+.26,H-.42,.093,cream,T.metal,5)
      n.beam(at(rim(i,r),top+.05),at(c,top+1.68),.051,cream,T.metal)
    }
    const front=r+.24
    for(const x of [-.4,.4])m.pole(q(x,front),h,H+1.24,.053,amber,T.metal)
    for(let i=.37;i<H+1.16;i+=.38)n.beam(at(q(-.4,front),h+i),at(q(.4,front),h+i),.039,steel,T.metal)
    for(let y=2.42;y<H;y+=1.8){
      for(let i=0;i<8;i++){
        const a=t=>at(q(.55*Math.cos(t),front+.78*Math.sin(t)),h+y)
        n.beam(a(i*Math.PI/8),a((i+1)*Math.PI/8),.035,amber,T.metal)
      }
    }
    return
  }
  m.pole(c,top+.015,.036,r-.59,clarifier?0x4a6b5e:0x278494,T.pool,count)
  m.pole(c,top+.06,.64,2.72,steel,T.metal,20)
  m.pole(c,top+.69,.37,2.29,ink,T.metal,20)
  m.pole(c,top+1.03,1.41,1.04,paint,T.enamel,12)
  for(let i=0;i<count;i++){
    const a=rim(i,r-.17),b=rim(i+1,r-.17)
    m.pole(a,top,1.12,.052,steel,T.metal,5)
    for(const level of [.56,1.1])n.beam(at(a,top+level),at(b,top+level),.044,level===1.1?amber:steel,T.metal)
    n.beam(at(rim(i,r-1.34),top+.156),at(rim(i+1,r-1.34),top+.156),.071,cream,T.metal)
  }
  const heading=unit(sub(q(1,clarifier?.59:-.46),c)),deck=basis(c,heading)
  m.box(c,top+1.07,r*2,.27,1.5,steel,T.metal,heading,true)
  for(const z of [-.71,.71]){
    for(let k=0;k<=14;k++){
      const a=deck(r*(k/7-1),z)
      n.pole(a,top+.22,2.19,.062,amber,T.metal)
      if(k!==14)n.beam(at(a,top+.25),at(deck(r*((k+1)/7-1),z),top+1.07),.069,steel,T.metal)
    }
    m.beam(at(deck(-r,z),top+2.4),at(deck(r,z),top+2.4),.067,amber,T.metal)
  }
  m.box(deck(r-1.5,0),top+1.35,2.1,1.35,1.52,paint,T.louver,heading)
}

function aeration(tile,f,q){
  const {centre:c,u,w,d,h,height:H}=f.yard,m=tile.base,n=tile.near
  const top=h+H
  tile.obstacle(c,u,w,d,h-.17,H+.17,f.id)
  m.box(c,h-.17,w,H+.17,d,cement,T.precast,u)
  for(const side of [-1,1]){
    const z=side*(d/2-.52)
    m.beam(at(q(-w/2,z),top+.94),at(q(w/2,z),top+.94),.067,amber,T.metal)
    for(let i=0;i<=14;i++)n.pole(q(w*(i/14-.5),z),top,1,.055,ink,T.metal)
  }
  for(let k=-1;k<=1;k++){
    const z=k*d/3
    m.flat(q(0,z),u,top+.019,w-1.54,d/3-1.16,0x497263,T.pool)
    for(let i=0;i<14;i++){
      const x=(i-6.5)*2.85
      n.flat(q(x,z+.57*Math.sin(i)),u,top+.04,1.61,4.4,0x98ac94,T.pool)
      for(const s of [-1,1]){
        n.pole(q(x+.6*Math.sin(i*5),z+s*(.62+Math.cos(i*7)*1.4)),top+.043,.029,.23+(i%4)*.082,0xccd5bc,T.pool,7)
      }
    }
    const p=q(0,z-d/6+.55)
    m.box(p,top+.14,w,.38,.51,steel,T.metal,u,true)
    for(const side of [-1,1])m.box(add(p,u,side*18),top+.53,2.8,.89,1.35,0x35716d,T.louver,u)
  }
}

function stack(tile,f,q){
  const {centre:c,h,height:H,radius:r}=f.yard,m=tile.base,n=tile.near
  tile.solid(c,c,h-.16,H,null,r)
  m.pole(c,h-.18,5.2,r,cement,T.precast,20,r-.48)
  for(let i=0;i<10;i++){
    const a=(H-5)/10
    m.pole(c,h+5+i*a,a,3.18-i*.14,i%2?0xd24a31:cream,T.enamel,20,3.04-i*.14)
  }
  for(const y of [h+15,h+34,h+H-.63]){
    const size=3.6-(y-h)*.033
    m.pole(c,y,.34,size+.44,ink,T.metal,20)
    for(let i=0;i<16;i++){
      const p=j=>add(c,dir(j*TAU/16),size+.37)
      n.pole(p(i),y+.3,1.1,.051,amber,T.metal)
      n.beam(at(p(i),y+1.4),at(p(i+1),y+1.4),.055,amber,T.metal)
    }
  }
  m.pole(c,h+H,.18,1.63,ink,T.dark,20)
  for(const side of [-1,1])m.pole(q(side*2.39,0),h+H,.54,.18,0xff3821,T.red,8)
}

// The tunnel and buried lines leave inspection covers at their junctions.
// The overhead crossing uses a rack with enough clearance for lorries.
function pipeRun(tile,f){
  const {h,type,elevated}=f.yard,m=tile.base,n=tile.near
  if(!elevated&&type!=='flue'){
    for(const p of f.p.slice(1,-1)){
      const r=type==='tunnel'?.72:.34
      n.pole(p,h+.012,.031,r,ink,T.metal,12)
      n.pole(p,h+.041,.014,r*.8,steel,T.hatch,12)
    }
    return
  }
  const duct=type==='flue',y=h+(duct?8.21:5.6)
  for(let i=1;i<f.p.length;i++){
    const a=f.p[i-1],b=f.p[i],u=unit(sub(b,a)),v=normal(u),length=dist(a,b)
    if(duct){
      m.box(lerp(a,b,.5),y-.96,length,1.92,2.6,steel,T.siding,u,true)
    }else for(const side of [-1,1]){
      const start=add(a,v,side*.61),end=add(b,v,side*.61)
      const tone=side>0?0xb1c3c6:0xd2cdc5
      m.beam(at(start,y),at(end,y),.47,tone,T.metal,12,.47,true)
      for(let k=2;k<length;k+=4.5)
        n.beam(at(add(start,u,k),y),at(add(start,u,k+.2),y),.51,side>0?0x327e92:0xc04b29,T.enamel,10)
      if(i>1)m.pole(start,y-.48,.96,.64,tone,T.metal,10)
    }
    const clearance=!duct&&i===f.p.length-1?18:5
    for(let step=duct?17:6.5;step<length-clearance;step+=13){
      const p=add(a,u,step)
      m.box(p,y-1.03,.51,.48,3.48,ink,T.metal,u,true)
      for(const side of [-1,1]){
        const leg=add(p,v,1.4*side)
        m.box(leg,h-.14,.34,y-h-.7,.33,steel,T.metal,u)
        m.box(leg,h-.14,.76,.66,.76,cement,T.precast,u)
        tile.solid(leg,leg,h-.14,y-h,null,.32)
      }
    }
  }
}

function chamber(tile,f,q){
  const {centre:c,u,h,w,d,type}=f.yard,m=tile.base,n=tile.near
  const height=type==='outlet'?1.6:.56
  m.box(c,h-.13,w,height+.13,d,cement,T.precast,u)
  tile.obstacle(c,u,w,d,h-.13,height+.13,f.id)
  m.box(c,h+height,w*.84,.064,d*.78,ink,T.hatch,u)
  for(const side of [-1,1]){
    const p=q(side*w*.29,-d*.25),tone=side>0?0x2d788a:0xd16132
    m.pole(p,h+height,1.04,.125,steel,T.metal)
    m.pole(p,h+height+.61,.16,.218,tone,T.metal)
    n.pole(p,h+height+1.04,.07,.29,tone,T.enamel,10)
  }
}

function crops(tile,f,q,wide){
  const {h,d,u,v,crop}=f.yard,m=tile.base,n=tile.near
  const fruit=crop==='peppers'?0xf19b1d:0xd44324
  const length=d/2-4.6,green=wide?0x42803a:0x739944
  // The unplanted central and transverse aisles link the two doors.
  for(let i=1;i<=(wide?5:1);i++)for(const side of [-1,1])for(const end of [-1,1]){
    const x=side*(wide?i*4:2.19),z=end*d/4,p=q(x,z)
    m.box(p,h,1.39,.49,length,wide?0x949d96:0x6c4f39,T.siding,u)
    tile.obstacle(p,u,1.4,length,h,wide?1.46:.65)
    const top=h+(wide?1.66:.81)
    m.box(p,h+.48,1.17,top-h-.53,length,scale(green,.8+i*.04),T.hedge,u)
    if(wide){
      m.beam(at(add(p,v,-length/2),top+.96),at(add(p,v,length/2),top+.96),.028,ink,T.metal)
      for(const s of [-1,1])n.pole(add(p,v,s*length/2),h+.46,2.23,.036,steel,T.metal)
    }
    for(let j=0;j<length/1.4;j++){
      const root=add(p,v,-length/2+.53+j*1.4)
      n.panel(root,i%2?u:v,top-.34,1.4,.77,green,T.leaf)
      if(wide){
        const a=add(root,u,-.54*side)
        n.pole(a,top-.42,.23,.142,fruit,T.solid,5,.076)
        n.pole(root,top,.95,.015,cream,T.metal,3)
      }
    }
  }
}

// A glass bay has straight rafters. Clad hoops use the very same section
// for the ribs and the flexible cover. Both ends have usable openings.
function greenhouse(tile,f,q){
  const {u,v,h,w,d,type}=f.yard,m=tile.base,n=tile.near,glass=tile.glass
  const wide=type==='glasshouse',colour=wide?0x65b4b5:0xd9e8d7
  const rise=wide?4.48:0,half=w/2,front=d/2,door=wide?2.22:1.23
  const steps=wide?8:12,panels=wide?10:6
  const section=Array.from({length:steps+1},(_,i)=>{
    const angle=Math.PI*i/steps
    return wide?[(i/steps-.5)*w,h+rise+(i%2?2.52:0)]:[-half*Math.cos(angle),h+4*Math.sin(angle)]
  })
  function pane(a,b,c,e){
    // The window pass culls the reverse face. Provide an inside pane too.
    glass.quad(a,b,c,e,colour,T.marketGlass)
    glass.quad(e,c,b,a,colour,T.marketGlass)
  }
  for(let i=1;i<section.length;i++){
    const [x,y]=section[i-1],[xx,yy]=section[i]
    for(let j=0;j<=panels;j++){
      const z=-front+j*d/panels,a=at(q(x,z),y),b=at(q(xx,z),yy)
      m.beam(a,b,wide?.089:.062,cream,T.metal,5)
      if(j===panels)continue
      pane(a,b,at(q(xx,z+d/panels),yy),at(q(x,z+d/panels),y))
    }
    m.beam(at(q(x,-front),y),at(q(x,front),y),.077,steel,T.metal)
    if(wide){
      for(const s of [-1,1]){
        const z=s*front
        const edge=at(q(i%2?xx:x,z),h+rise)
        glass.tri(at(q(x,z),y),at(q(xx,z),yy),edge,colour,T.marketGlass)
        glass.tri(edge,at(q(xx,z),yy),at(q(x,z),y),colour,T.marketGlass)
      }
    }
  }
  for(const side of [-1,1]){
    const x=side*half
    tile.solid(q(x,-front),q(x,front),h,wide?rise:2.75,null,.104)
    if(wide){
      for(let i=0;i<panels;i++){
        const a=q(x,d*(i/panels-.5)),b=q(x,d*((i+1)/panels-.5))
        pane(at(a,h),at(b,h),at(b,h+rise),at(a,h+rise))
        m.box(a,h,.112,rise,.116,cream,T.metal,u)
      }
      m.box(q(x,0),h,.31,.43,d,cement,T.precast,u)
    }
    for(const face of [-1,1]){
      const z=face*front,left=q(side*door,z),right=q(x,z)
      if(!wide)continue
      tile.solid(left,right,h,rise,null,.08)
      for(let i=0;i<5;i++){
        const a=lerp(left,right,i/5),b=lerp(left,right,(i+1)/5)
        pane(at(a,h),at(b,h),at(b,h+rise),at(a,h+rise))
        m.box(a,h,.15,rise,.15,cream,T.metal,u)
      }
      m.box(lerp(left,right,.5),h,half-door,.55,.31,enamel.glass,T.metal,u)
    }
  }
  if(wide)for(const face of [-1,1]){
    m.box(q(0,face*front),h+rise-.11,w,.25,.28,steel,T.metal,u,true)
    m.box(q(0,face*front),h+3.14,door*2,1.22,.25,enamel.glass,T.enamel,u,true)
    tile.label(q(0,face*(front+.14)),u,h+3.33,4.16,.78,f.tags.name,enamel.glass,face,{ink:cream})
    for(const x of [-11.5,11.5]){
      const p=q(x,face*(front+.17))
      n.pole(p,h,4.55,.098,steel,T.metal,6)
    }
  }
  crops(tile,f,q,wide)
}

export function buildYard(tile,f){
  const a=f.yard,q=basis(a.centre,a.u)
  switch(a.type){
    case 'board': return sign(tile,f,q)
    case 'hall': return hall(tile,f,q)
    case 'settler': case 'clarifier': case 'reservoir': case 'store': return vessel(tile,f,q)
    case 'aeration': return aeration(tile,f,q)
    case 'stack': return stack(tile,f,q)
    case 'main': case 'tunnel': case 'flue': return pipeRun(tile,f)
    case 'vault': case 'outlet': return chamber(tile,f,q)
    case 'glasshouse': case 'polytunnel': return greenhouse(tile,f,q)
  }
}

export function yardSkyline(f,origin,vertex,indices){
  const {type,h,height:H}=f.yard
  if(!H||type==='aeration')return
  const {block}=skylineShapes(origin,vertex,indices)
  const glass=type==='glasshouse'||type==='polytunnel'
  const side=glass?0x689582:type==='stack'?0xb34732:enamel[f.yard.code]
  block(f.p,h-.4,h+H,side,glass?0x9cb7af:steel,glass?5:4)
}
