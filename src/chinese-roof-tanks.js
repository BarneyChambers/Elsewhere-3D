import {at,basis,normal,scale,TAU} from './geo.js'
import {T} from './surfaces.js'

const steel=0xadbbbc,zinc=0x778d8c,iron=0x354549,blue=0x20457b,pipe=0xad6437
const sides=[-1,1]
const finishes={
  gardens:[0xdadbd2,0x456575],workUnits:[0xc6b297,0x506454],
  quay:[0xdad4c8,0x3d514e],lilong:[0xe0d7c4,0x875044]
}

// Keep the utility's footprint, feed pipe and top elevation. Turn the
// collectors towards the equator along whichever roof axis fits best.
function layout(t){
  const {p,u,h,r,apex}=t
  let axis=Math.abs(u[0])>.707?u:normal(u)
  if(normal(axis)[1]*p[1]>0)axis=axis.map(x=>-x)
  const local=basis(p,axis),q=(x,z)=>local(x*r,z*r)
  const form=(h>>>7)%3
  const twin=form===0,panel=form===2
  const [wall,trim]=finishes[t.chinese]
  const deck=apex-(twin?1.536:panel?1.445:1.59)*r
  const centres=twin?[q(-.384,-.299),q(.384,-.299)]:[q(0,-.311)]
  return {axis,q,r,apex,deck,wall,trim,centres,panel,twin,radius:r*(twin?.334:.473)}
}

function pumpRoom(tile,{q,axis,r,deck,wall,trim},y){
  const m=tile.base,n=tile.near,v=normal(axis)
  m.box(q(0,0),y,1.59*r,deck-.114*r,1.451*r,wall,T.wallTile,axis)
  m.box(q(0,0),y,1.637*r,.226*r,1.502*r,trim,T.slab,axis)
  m.box(q(0,0),y+deck-.149*r,1.723*r,.149*r,1.613*r,trim,T.slab,axis,true)
  const head=y+deck-.216*r,door=Math.min(2.057,deck-.254*r)
  for(const s of sides){
    m.panel(q(s*.798,0),v,head-.483*r,1.114*r,.483*r,iron,T.louver,3,2)
    n.box(q(s*.824,0),head-.521*r,.084*r,.047*r,1.183*r,zinc,T.metal,axis)
    if(s===-1||deck-door>.57*r)m.panel(q(0,s*.73),axis,head-.244*r,1.303*r,.244*r,trim,T.louver,4,1)
  }
  m.box(q(-.28,.751),y,.508*r,door,.053*r,iron,T.metal,axis)
  n.panel(q(-.28,.781),axis,y+.087,.447*r,door-.161,scale(trim,1.37),T.enamel)
  n.panel(q(-.28,.786),axis,y+.206,.359*r,.44,iron,T.louver,1,.9)
  n.box(q(-.154,.798),y+1.006,.119*r,.047,.073,steel,T.metal,axis)
  n.box(q(-.28,.823),y+door,.688*r,.09,.248*r,zinc,T.metal,axis,true)
  n.box(q(.379,.756),y+1.15,.369*r,.586,.105*r,zinc,T.metal,axis)
  n.panel(q(.379,.812),axis,y+1.213,.319*r,.47,iron,T.louver,1,1)
  // Reach a side landing beside the tanks, clear of the tubes at the front.
  n.box(q(.899,-.286),y+deck-.066,.255*r,.066,.52*r,iron,T.metal,axis,true)
  for(const z of [-.412,-.16])n.pole(q(1.057,z),y+.183,deck+.449,.03,zinc,T.metal,4)
  for(let h=.42;h<deck;h+=.353)n.box(q(1.057,-.286),y+h,.273*r,.042,.05,iron,T.metal,v)
  for(const h of [.316,deck-.301])for(const z of [-.412,-.16])
    n.box(q(.927,z),y+h,.286*r,.065,.048,iron,T.metal,axis)
}

function cylinders(tile,plan,y){
  const {r,apex,deck,centres,radius:w}=plan,m=tile.base,n=tile.near
  const low=y+deck+.136*r,top=y+apex-.171*r
  for(const c of centres){
    m.pole(c,y+deck,.138*r,w*.821,iron,T.slab,10)
    m.pole(c,low,top-low,w,steel,T.metal,14)
    m.pole(c,top,.089*r,w,zinc,T.metal,14,w*.696)
    m.pole(c,top+.089*r,.082*r,w*.375,iron,T.metal,8,w*.401)
    for(const t of [.012,.215,.427,.634,.842,.957]){
      const ink=t===.012||t===.957?iron:zinc
      n.pole(c,low+(top-low)*t,.029*r,w+.016*r,ink,T.metal,14,w+.016*r,false)
    }
  }
}

// A rectangular pressed-steel cistern. Raised pyramids strengthen each
// sheet between the dark bolted seams.
function pressedTank(tile,{q,axis,r,deck,apex},y){
  const m=tile.base,n=tile.near,low=y+deck+.121*r,h=apex-deck-.276*r
  for(const x of [-.56,0,.56])m.box(q(x,-.297),y+deck,.134*r,.123*r,.94*r,iron,T.metal,axis)
  m.box(q(0,-.297),low,1.475*r,h,.814*r,zinc,T.metal,axis,true)
  m.box(q(0,-.297),low+h,1.522*r,.085*r,.863*r,iron,T.metal,axis,true)
  m.pole(q(-.381,-.31),low+h+.085*r,.07*r,.213*r,steel,T.metal,8)
  for(const s of sides)for(const side of [true,false]){
    const cols=side?2:4,w=(side?.814:1.475)/cols
    const pt=(x,t,d)=>at(side?q(s*(.7375+d),-.297+x):q(x,-.297+s*(.407+d)),low+t*h)
    for(let i=0;i<cols;i++)for(let j=0;j<3;j++){
      const x=(i-cols*.5)*w+.017,z=x+w-.034,b=j/3+.017,t=b+1/3-.034
      const corners=[pt(x,b,.003),pt(x,t,.003),pt(z,t,.003),pt(z,b,.003)]
      const tip=pt((x+z)/2,(b+t)/2,.037)
      for(let k=0;k<4;k++)n.tri(corners[k],corners[(k+1)%4],tip,k===1?steel:0xa7babb,T.metal)
    }
  }
}

function solar(tile,{q,r,deck,panel,twin},y){
  const m=tile.base,n=tile.near
  const pt=(x,z,h)=>at(q(x,z),y+deck+r*h)
  const split=!panel&&!twin
  for(const mid of split?[-.362,.362]:[0]){
    const w=split?.314:.678,low=x=>pt(mid+x,.782,.099),top=x=>pt(mid+x,.283,.656)
    m.quad(low(-w),low(w),top(w),top(-w),0x102850,T.metal)
    m.beam(top(-w-.027),top(w+.027),.096*r,steel,T.metal,10,.096*r,true)
    m.beam(low(-w),low(w),.034*r,iron,T.metal,4)
    for(const s of sides){
      const x=w*s
      m.beam(pt(mid+x,.283,0),top(x),.028*r,iron,T.metal,4)
      m.beam(pt(mid+x,.782,0),low(x),.03*r,iron,T.metal,4)
      n.beam(low(x),top(x),.023*r,steel,T.metal,4)
      n.beam(top(x),top(x+.032*s),.101*r,blue,T.enamel,8,.101*r,true)
    }
    const count=split?8:17
    for(let i=0;i<count;i++){
      const x=mid+w*(-.925+1.85*i/(count-1))
      n.beam(pt(x,.796,.129),pt(x,.3,.677),.022*r,i%3?blue:0x2b5583,T.enamel,5)
    }
  }
  const end=pt(.757,.283,.656)
  m.beam(pt(.677,.283,.656),end,.025*r,pipe,T.metal,5)
  // A short return line links the insulated header to the storage vessel.
  for(const x of twin?[-.384,.384]:[.176])n.beam(pt(x,.285,.656),pt(x,-.139,.656),.023*r,pipe,T.metal,5)
  m.beam(end,pt(.757,.283,0),.025*r,pipe,T.metal,5)
}

export function apartmentTank(tile,t,y){
  const plan=layout(t)
  pumpRoom(tile,plan,y)
  if(plan.panel)pressedTank(tile,plan,y)
  else cylinders(tile,plan,y)
  solar(tile,plan,y)
}

export function apartmentTankOutline(t,point,indices){
  const {r,q,wall,trim,centres,radius,deck,apex,panel,twin}=layout(t)
  function shell(ring,levels){
    let last
    for(const [y,w,ink] of levels){
      const row=ring.map(p=>point(p(w),y,ink))
      if(last)for(let i=0;i<row.length;i++){
        const k=(i+1)%row.length
        indices.push(last[i],last[k],row[i],row[i],last[k],row[k])
      }
      last=row
    }
    for(let i=2;i<last.length;i++)indices.push(last[0],last[i-1],last[i])
  }
  const box=(x,z,d)=>[[-x,-z],[x,-z],[x,z],[-x,z]].map(([a,b])=>s=>q(a*s,b*s+d))
  shell(box(.795,.726,0),[[0,1,wall],[deck-r*.149,1,wall],[deck,1.083,trim]])
  if(panel)shell(box(.738,.407,-.297),[[deck,1,iron],[deck+.163*r,1,zinc],[apex,1,steel]])
  else for(const c of centres){
    const count=twin?6:8
    const circle=Array.from({length:count},(_,i)=>{
      const a=TAU*i/count,x=Math.cos(a),z=Math.sin(a)
      return s=>[c[0]+x*s,c[1]+z*s]
    })
    shell(circle,[[deck,radius*.82,iron],[deck+.18*r,radius,steel],[apex-.171*r,radius,steel],[apex,radius*.4,zinc]])
  }
  const points=[]
  for(const s of sides){
    points.push(point(q(s*.678,.782),deck+.099*r,blue),point(q(s*.678,.283),deck+.656*r,blue),
      point(q(s*.678,.283),deck+.752*r,steel))
  }
  const [a,b,c,d,e,f]=points
  indices.push(a,b,d,b,e,d,b,c,e,c,f,e)
}
