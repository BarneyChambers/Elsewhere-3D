import {T} from './mesh.js'
import {add,at,basis,dist,lerp,normal,rect,scale,TAU} from './geo.js'
import {skylineShapes} from './skyline-shapes.js'

const zinc=0x8d999a,steel=0x556267,dark=0x283238,ceramic=0x50867c,porcelain=0xd6d9ca
const ivory=0xe4e4da,orange=0xd85c32,ochre=0xe0ac46,copper=0xa16940,olive=0x647568
const arms=[22,27,32]
const beam=(m,a,b,r=.062,c=zinc)=>m.beam(a,b,r,c,T.metal,4)
const point=(q,x,z,h)=>at(q(x,z),h)

// A shared rotor outline keeps the horizon and playable blades in phase.
// Each vertex stores its displacement in the plane of the hub.
function windFrame(a){
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw)
  const u=[a.u[0]*c+a.v[0]*s,a.u[1]*c+a.v[1]*s]
  return {u,v:normal(u),q:basis(a.centre,u)}
}
function blades(a,face){
  const {q,v}=windFrame(a)
  const stations=[[.04,.27,0],[.19,.79,-.13],[.42,.65,-.18],[.83,.32,.08],[.94,.21,.19],[1,.079,.36]]
  for(let i=0;i<3;i++){
    const phi=a.phase+TAU*i/3,c=Math.cos(phi),s=Math.sin(phi)
    let last
    for(const [t,width,sweep] of stations){
      const row=[-1,1].map(side=>{
        const offset=side*width+sweep,rad=t*a.blade
        const x=c*rad-s*offset,y=s*rad+c*offset
        const p=q(x,2.24+t*t*.63+side*width*(1-t)*.32)
        return {p,h:a.h+a.hub+y,x,y}
      })
      if(last)face([last[0],last[1],row[1],row[0]],t===.94?orange:ivory,v)
      last=row
    }
  }
}

function turbine(tile,a){
  const {base:m,near:n}=tile,{centre:p,h,hub}=a,{q,u,v}=windFrame(a),top=h+hub
  m.pole(p,h-.12,.47,3,0xa09c8d,T.concrete,16)
  m.pole(p,h+.34,hub-.91,1.55,ivory,T.solid,16,.77)
  for(const t of [.06,.34,.68,.96]){
    const r=1.56-.78*t
    m.pole(p,h+hub*t,.11,r+.015,t===.06?0x599595:0xaeb6b4,T.metal,16)
  }
  m.box(q(0,-.48),top-.87,1.98,1.8,4.91,ivory,T.solid,u,true)
  m.box(q(0,-1.92),top+.92,1.69,.21,1.44,zinc,T.louver,u)
  m.box(q(0,-2.96),top-.55,1.74,1.11,.1,0x426661,T.louver,u)
  m.pole(q(0,-1.55),top+1.12,.26,.131,0xe74324,T.red)
  m.beam(point(q,0,1.75,top),point(q,0,3.42,top),1.01,ivory,T.solid,12,.26,true)
  blades(a,(points,c,axis)=>{
    const i=m.n
    for(const b of points)m.vertex(at(b.p,b.h),[axis[0],0,axis[1]],b.x,b.y,T.rotor,c)
    m.indices.push(i,i+1,i+2,i,i+2,i+3)
  })
  m.box(q(0,1.5),h+.33,1.04,2.14,.19,0x41696a,T.metal,u)
  tile.label(q(0,1.61),u,h+1.82,.8,.43,a.key,0xe2e1cf,1)
  for(let i=0;i<2;i++)n.box(q(0,1.95+i*.28),h+.05,1.53,.23-i*.094,.41,steel,T.metal,u)
  for(let i=0;i<12;i++)n.pole(add(p,[Math.cos(i*TAU/12),Math.sin(i*TAU/12)],1.72),h+.35,.12,.057,steel,T.metal,5)
  tile.solid(p,p,h,hub,null,1.54)
  tile.shadows.push([p,3.4,3.4,0])
}

function insulators(tile,p,h,height){
  tile.base.pole(p,h,height,.167,ceramic,T.ceramic,6)
  for(let i=0;i<6;i++)tile.near.pole(p,h+i*height/6,.075,.237,0x69958c,T.ceramic,7,.18)
}

function tower(tile,a){
  const m=tile.base,q=basis(a.centre,a.u),h=a.h
  const levels=[[0,3.1],[5,2.39],[11,1.71],[16,1.07],[22,.89],[27,.81],[32,.71],[35,.21]]
  const joints=levels.map(([y,w])=>[[-w,-w],[w,-w],[w,w],[-w,w]].map(([x,z])=>point(q,x,z,h+y)))
  for(let i=0;i<4;i++){
    const j=(i+1)%4,p=joints[0][i],foot=[p[0],p[2]]
    m.box(foot,h-.1,1.02,.79,1.02,0x989184,T.concrete,a.u)
    tile.solid(foot,foot,h,4.9,null,.53)
    for(let k=1;k<joints.length;k++){
      const low=joints[k-1],high=joints[k]
      beam(m,low[i],high[i],.106,steel)
      beam(m,low[i],high[j]);beam(m,low[j],high[i])
      beam(m,high[i],high[j],.067,steel)
    }
  }
  for(const axis of a.junction?[a.v,a.u]:[a.turn?a.u:a.v]){
    for(const y of arms)for(const side of [-1,1]){
      const p=add(a.centre,axis,6.2*side)
      beam(m,at(a.centre,h+y),at(p,h+y),.129,steel)
      beam(m,at(a.centre,h+y+1.24),at(p,h+y),.085)
      beam(m,at(add(a.centre,axis,side*3),h+y+.64),at(add(a.centre,axis,side*1.9),h+y))
      insulators(tile,p,h+y-1.6,1.6)
    }
  }
  const plate=add(a.centre,a.v,2.86)
  m.box(plate,h+2.05,1.19,.61,.08,ochre,T.metal,a.u)
  tile.label(add(plate,a.v,.05),a.u,h+2.36,1.11,.51,a.key,0x563824,1)
}

function wires(tile,f){
  const a=f.yard,m=tile.base,[p,q,last]=f.p,h=a.h
  function cable(start,end,y,z,sag,r=.036){
    const n=sag>1?10:5
    let prev=at(start,h+y)
    for(let i=1;i<=n;i++){
      const t=i/n,next=at(lerp(start,end,t),h+y+(z-y)*t-4*sag*t*(1-t))
      beam(m,prev,next,r,dark)
      prev=next
    }
  }
  if(a.type==='line'){
    const axis=dist(add(p,a.u,dist(p,q)),q)<.01?a.v:a.u
    const sag=dist(p,q)*.047
    for(const y of arms)for(const side of [-1,1])
      cable(add(p,axis,side*6.2),add(q,axis,side*6.2),y-1.6,y-1.6,sag,.051)
    cable(p,q,35,35,sag*.82)
  }else if(a.type==='distribution'){
    for(const x of [-1.5,0,1.5])cable(add(p,a.v,x),add(q,a.v,x),9.97,9.97,.76)
  }else for(const x of [-3.2,0,3.2]){
    if(a.type==='drop'){
      const i=Math.round(x/3.2)+1
      cable(add(p,a.v,a.side*6.2),add(q,a.u,x),arms[i]-1.6,14.91,2.3,.056)
    }else{
      cable(add(p,a.u,x),add(q,a.u,x),14.91,8.2,.48,.054)
      cable(add(q,a.u,x),add(last,a.u,x),8.2,7.2,.93,.053)
    }
  }
}

function pole(tile,a){
  const m=tile.base,p=a.centre,h=a.h
  m.pole(p,h,10,.157,0x77563d,T.bark,7,.117)
  m.box(p,h+9.37,3.57,.19,.17,0x71553e,T.wood,a.v)
  for(const x of [-1.5,0,1.5])insulators(tile,add(p,a.v,x),h+9.56,.41)
  for(const side of [-1,1])beam(m,at(p,h+8.42),at(add(p,a.v,side*1.22),h+9.37),.038)
  if(a.outlet){
    m.pole(add(p,a.u,.56),h+6.2,1.2,.46,olive,T.metal,10)
    m.box(p,h+6,2,.17,.55,steel,T.metal,a.u)
    beam(m,at(add(p,a.u,.23),h),at(add(p,a.u,.23),h+8.55),.04,dark)
  }
  tile.solid(p,p,h,10,null,.18)
}

function gantry(tile,a){
  const m=tile.base,q=basis(a.centre,a.u),h=a.h
  for(const x of [-18,0,18]){
    const p=q(x,0)
    m.box(p,h,1.71,.56,2.4,0xaba085,T.concrete,a.u)
    for(const side of [-1,1])m.pole(q(x,side*.7),h,14.45,.16,zinc,T.metal)
    for(let i=0;i<7;i++)beam(m,point(q,x,i%2?.7:-.7,h+i*2),point(q,x,i%2?-.7:.7,h+i*2+2),.094,steel)
    tile.solid(p,p,h,14.5,null,.83)
  }
  for(const y of [13,14.32])m.box(a.centre,h+y,39,.24,1.72,zinc,T.metal,a.u,true)
  for(let i=0;i<24;i++){
    const x=-19.44+i*1.62
    beam(m,point(q,x,.72,h+(i%2?13:14.32)),point(q,x+1.62,.72,h+(i%2?14.32:13)),.097,steel)
  }
  for(const dx of [-12,0,12])for(const offset of [-3.2,0,3.2])
    insulators(tile,q(dx+offset,0),h+14.5,.41)
}

function transformer(tile,a){
  const {base:m,near:n}=tile,q=basis(a.centre,a.u),h=a.h
  m.box(a.centre,h-.06,13,.42,9,0xa89e89,T.slab,a.u)
  m.box(a.centre,h+.35,9.8,4.76,4.81,olive,T.metal,a.u)
  for(const y of [.59,4.84])m.box(a.centre,h+y,10.22,.31,5.23,steel,T.metal,a.u)
  for(const side of [-1,1]){
    for(let i=-8;i<=8;i++){
      m.box(q(i*.56,side*2.88),h+1.04,.235,3.25,1.38,0x748783,T.metal,a.u)
      n.box(q(i*.56,side*3.55),h+1.04,.266,3.25,.068,0x96a19b,T.metal,a.u)
    }
    beam(m,point(q,-4.84,side*3.18,h+4.32),point(q,4.84,side*3.18,h+4.32),.12,steel)
  }
  for(const x of [-3.2,0,3.2]){
    m.pole(q(x,0),h+5.11,.32,.51,steel,T.metal)
    insulators(tile,q(x,0),h+5.41,1.79)
    m.pole(q(x,0),h+7.2,.22,.154,copper,T.metal)
    insulators(tile,q(x,1.58),h+5.05,.81)
  }
  m.beam(point(q,-3.9,-1.73,h+5.83),point(q,3.9,-1.73,h+5.83),.62,0xb1b8a8,T.metal,12,.62,true)
  m.box(q(5.38,0),h+1.4,.96,1.78,2.7,porcelain,T.metal,a.u)
  m.box(q(0,3.64),h+1.85,2,.86,.08,ochre,T.metal,a.u)
  tile.label(q(0,3.69),a.u,h+2.29,1.9,.75,a.key.slice(-2),0x312d24,1)
  tile.obstacle(a.centre,a.u,11.6,7.24,h,5.14)
}

function breakers(tile,a){
  const m=tile.base,h=a.h,q=basis(a.centre,a.u)
  m.box(a.centre,h-.03,12,.29,6,0xa8a290,T.slab,a.u)
  for(const x of [-3.2,0,3.2]){
    const p=q(x,0)
    for(const z of [-1,1]){
      m.pole(q(x,z),h,2.73,.139,zinc,T.metal)
      insulators(tile,q(x,z),h+2.87,2.68)
    }
    m.box(p,h+2.62,1.76,.3,3.2,steel,T.metal,a.u)
    m.beam(point(q,x,-1.4,h+5.56),point(q,x,1.4,h+5.56),.35,porcelain,T.metal,8,.35,true)
    insulators(tile,p,h+5.87,2.33)
    tile.solid(q(x,-1),q(x,1),h,5.73,null,.71)
  }
}

function cabinet(tile,a){
  const {base:m,near:n}=tile,{centre:p,h,w,d,u}=a,q=basis(p,u),room=a.type==='control'
  const high=room?5.54:2.93
  m.box(p,h-.1,w,.37,d,0x959284,T.concrete,u)
  m.box(p,h+.27,w-.25,high,d-.24,room?0xcdbe9f:porcelain,T.siding,u)
  m.box(p,h+high+.27,w+.18,.25,d+.25,0x427275,T.metal,u)
  const count=room?8:4,step=(w-.78)/count
  for(let i=0;i<count;i++){
    const x=step*(i-(count-1)/2)
    m.box(q(x,d/2),h+(i?high*.42:.27),step*.83,i?high*.37:2.23,.26,
      i?0x34494b:0x4e7775,i?room?T.glass:T.louver:T.metal,u)
    if(i)n.box(q(x,d/2+.14),h+high*.59,step*.82,.09,.05,zinc,T.metal,u)
  }
  if(room)tile.label(q(0,d/2+.22),u,h+4.97,12,.94,'EAST SWITCHYARD',0x21565d,1)
  tile.obstacle(p,u,w,d,h,high+.52)
}

function panels(tile,a){
  const m=tile.base,{u,v,h,w,d,centre:p,facing}=a,q=basis(p,u)
  const slope=Math.tan(a.tilt*Math.PI/180)*facing,top=z=>h+2.07-z*slope
  const pt=(x,z,y=0)=>point(q,x,z,top(z)+y)
  const rows=a.rows,cols=a.columns
  const edge=d/2
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=i*w/cols-w/2+.019,z=j*d/rows-edge+.02
    const b=x+w/cols-.038,e=z+d/rows-.04
    m.quad(pt(x,z),pt(x,e),pt(b,e),pt(b,z),i%3===1?0x25496e:0x1b4064,T.photovoltaic)
  }
  for(const z of [-edge,0,edge])m.box(q(0,z),top(z)-.13,w,.14,.082,zinc,T.metal,u,true)
  for(let i=-5;i<=5;i++){
    const x=i*4.65
    m.box(q(x,0),h,.15,2,.184,steel,T.metal,u)
    beam(m,pt(x,-edge,-.12),pt(x,edge,-.12),.076)
    beam(m,point(q,x,0,h+.72),pt(x,-facing*1.6,-.12),.051)
    tile.near.box(q(x,0),h,.47,.24,.47,0x9d9786,T.slab,u)
  }
  tile.obstacle(p,u,w,d,h,2.12)
  tile.shadows.push([p,w*.59,d*.83,Math.atan2(u[1],u[0])])
}

export function buildYard(tile,f){
  const a=f.yard
  if(a.type==='turbine')turbine(tile,a)
  else if(a.type==='tower')tower(tile,a)
  else if(a.type==='pole')pole(tile,a)
  else if(a.type==='gantry')gantry(tile,a)
  else if(a.type==='transformer')transformer(tile,a)
  else if(a.type==='switch')breakers(tile,a)
  else if(a.type==='control'||a.type==='inverter')cabinet(tile,a)
  else if(a.type==='panels')panels(tile,a)
  else if(f.kind==='line'&&a.type!=='road'&&a.type!=='cable')wires(tile,f)
}

export function yardSkyline(f,origin,vertex,indices){
  const a=f.yard,{h,centre:p}=a
  const {put,quad,block}=skylineShapes(origin,vertex,indices)
  if(a.type==='turbine'){
    const {u,q}=windFrame(a)
    block(rect(p,u,1.91,1.91),h,h+a.hub,ivory)
    block(rect(q(0,-.3),u,2.22,5.1),h+a.hub-1,h+a.hub+1,ivory)
    const bearing=Math.round(((Math.atan2(u[1],u[0])/TAU+1)%1)*255)
    blades(a,(ps,c)=>quad(...ps.map(b=>{
      const offset=(Math.round((b.x+16)*8)<<16)|(Math.round((b.y+16)*8)<<8)|bearing
      return put(b.p,b.h,offset,c===orange?253:252)
    })))
  }else if(a.type==='tower'){
    for(const corner of rect(p,a.u,6.2,6.2)){
      const high=lerp(corner,p,.83)
      for(const axis of [a.u,a.v]){
        const end=(q,y,d)=>put(add(q,axis,d),h+y,steel)
        quad(end(corner,0,-.25),end(corner,0,.25),end(high,35,.17),end(high,35,-.17))
      }
    }
    for(const y of arms)block(rect(p,a.turn?a.u:a.v,12.4,.54),h+y,h+y+.64,zinc)
  }else if(a.type==='panels'||a.type==='transformer'||a.type==='control'){
    const solar=a.type==='panels'
    block(rect(p,a.u,a.w,a.d),h+(solar?.86:0),h+(solar?2.39:5.91),solar?steel:olive,solar?0x25496e:zinc)
  }
}
