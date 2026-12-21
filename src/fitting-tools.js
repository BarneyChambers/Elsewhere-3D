import {T} from './mesh.js'
import {add,at,basis,normal,scale,TAU} from './geo.js'
import {chairFrame,diningDepth,diningOffset,writingDepth} from './fitted-seats.js'

// Street distance only. Preserve the installed dimensions, seat heights,
// work surfaces and glazing while dropping small items behind the windows.
export function streetFitting(g,f,s){
  const {w,h,d,type}=f,{box,pole}=g
  switch(type){
    case 'partition':case 'hearth':return false
    case 'cot':case 'bed':
      if(f.berth){
        for(const sign of [-1,1])box(0,sign*(d/2-.046),0,w,h,.081,s.wood,T.wood)
        for(const b of [.198,h-.494])box(0,0,b,w,.205,d-.123,s.fabric,T.knit)
        break
      }
      box(0,0,0,w,h*.57,d,s.wood,T.wood)
      box(0,0,h*.57,w,h*.43,d,s.fabric,T.cloth)
      box(-w*.34,0,h,w*.19,.095,d*.84,0xe1dacb,T.cloth)
      break
    case 'sofa':case 'couch':case 'armchair':{
      const level=f.seat||.438
      box(0,0,0,w,level,d,s.fabric,T.cloth)
      box(0,-d*.38,level,w,Math.max(.035,h-level),d*.24,s.fabric,T.cloth)
      for(const hand of [-1,1])box(hand*w*.445,0,level,w*.11,.138,d,s.fabric,T.cloth)
      break
    }
    case 'island':{
      const z=(f.counterDepth-d)/2
      box(0,z-.13,0,w,h-.08,f.counterDepth-.26,s.cabinets,T.wood)
      box(0,z,h-.08,w,.08,f.counterDepth,s.counter,T.wood)
      for(let i=0;i<f.stools;i++){
        const c=chairFrame(f,i)
        box(c.x,c.z,c.h-.087,.413,.087,.37,s.wood,T.wood)
      }
      break
    }
    case 'kitchen':case 'kitchenette':case 'sinkUnit':case 'worktop':
      box(0,0,0,w,h-.08,d,s.cabinets,T.wood)
      box(0,0,h-.08,w,.08,d,s.counter,T.wood)
      if(f.uppers)for(const upper of f.uppers){
        if(upper.kind==='open')box(upper.x,-d*.27,1.521,upper.w,.047,.242,s.wood,T.wood)
        else box(upper.x,-d*.26,1.523,upper.w,.7,.303,s.cabinets,T.wood)
      }
      break
    case 'desk':case 'coffeeTable':case 'table':case 'dining':{
      const desk=type==='desk',top=desk?.765:h
      const depth=desk?writingDepth(f):diningDepth(f)
      const z=desk?(depth-d)/2:diningOffset(f)
      for(const side of [-1,1])box(side*w*.42,z,0,.063,top-.077,depth*.86,s.trim,T.wood)
      box(0,z,top-.077,w,.077,depth,s.wood,T.wood)
      if(f.ledge&&f.chairs){
        const c=chairFrame(f)
        box(c.x,c.z,c.h-.067,.437,.067,c.depth,s.ink,T.cloth)
        box(c.x,c.z+.173,.012,.391,.892,.042,s.wood,T.wood)
      }
      if(desk){
        if(f.stationKit?.machine==='typewriter')box(0,z,top,.385,.159,.336,0x627371,T.enamel)
        else box(.083,z-.074,top,.588,.47,.167,0x393938,T.metal)
        if(f.chair)box(0,d/2-.096,.342,.504,.602,.166,s.fabric,T.cloth)
      }
      break
    }
    case 'lamp':case 'plant':
      pole(0,0,0,h*.61,w*.112,s.trim,T.wood,5)
      pole(0,0,h*.55,h*.45,w*.43,type==='plant'?0x527042:s.spot,T.solid,6,w*.29)
      break
    default:
      box(0,0,0,w,h,d,type==='fridge'?0xb9bfb9:type==='television'?0x332e2b:s.wood,T.wood)
  }
  return true
}

// Each fitting has its own right-handed working plane. Along a wall the
// positive depth points toward the player. Heights are above finished floor.
export function fittingFrame(m,f,y){
  const {p,u}=f,v=normal(u),q=basis(p,u)
  const axis=a=>a?[u[0]*Math.cos(a)+v[0]*Math.sin(a),u[1]*Math.cos(a)+v[1]*Math.sin(a)]:u
  const pt=(x,z,b)=>at(q(x,z),y+b)
  const box=(x,z,b,w,h,d,c,t=T.solid,a=0,bottom=false)=>m.box(q(x,z),y+b,w,h,d,c,t,axis(a),bottom)
  const flat=(x,z,b,w,d,c,t=T.solid,a=0,s=1,l=1)=>m.flat(q(x,z),axis(a),y+b,w,d,c,t,s,l)
  const face=(x,z,b,w,h,c,t=T.solid,a=0,s=1,l=1)=>m.panel(q(x,z),axis(a),y+b,w,h,c,t,s,l)
  const rod=(x,z,b,X,Z,B,r,c,t=T.metal,n=6,r2=r,cap=false)=>m.beam(pt(x,z,b),pt(X,Z,B),r,c,t,n,r2,cap)
  const pole=(x,z,b,h,r,c,t=T.solid,n=9,r2=r,cap=true)=>m.pole(q(x,z),y+b,h,r,c,t,n,r2,cap)
  const disc=(x,z,b,r,c,t=T.solid,n=12)=>{
    if(m.lightDetail)n=Math.min(n,r<.036?5:r<.105?7:10)
    const start=m.n,dir=at(v,0)
    for(let i=0;i<n;i++){
      const a=Math.cos(TAU*i/n),s=Math.sin(TAU*i/n)
      m.vertex(pt(x+r*a,z,b+r*s),dir,(1+a)*.5,(1+s)*.5,t,c)
      if(i>1)m.indices.push(start,start+i-1,start+i)
    }
  }
  // A shallow ring flush with a surface, such as the inset of a hob.
  function inset(x,z,b,r,c,t,n=10){
    const start=m.n
    for(let i=0;i<n;i++){
      const a=Math.cos(TAU*i/n),s=Math.sin(TAU*i/n)
      m.vertex(pt(x+r*a,z-r*s,b),[0,1,0],(1+a)*.5,(1+s)*.5,t,c)
      if(i>1)m.indices.push(start,start+i-1,start+i)
    }
  }
  // Three swept rounded rectangles plus a crown. Smooth normals keep
  // upholstery soft without multiplying vertices per face like a box grid.
  function cushion(x,z,b,w,h,d,c,t=T.cloth,a=0,bevel=.065){
    const e=axis(a),s=normal(e),origin=q(x,z)
    const radius=Math.min(bevel,w*.16,d*.16,h*.39)
    const layers=m.lightDetail?3:4,steps=m.lightDetail?2:3,n=4*steps,base=m.n
    const point=(x,z,h)=>at(add(add(origin,e,x),s,z),y+b+h)
    const centre=point(0,0,h)
    for(let j=0;j<layers;j++){
      const rim=j===0||j===layers-1
      const height=j===0?0:j===layers-1?h-.006:layers===3?h*.5:j===1?radius:h-radius
      const r=rim?.39*radius:radius
      const color=j===0?scale(c,.74):j===1?scale(c,.93):c
      for(let i=0;i<n;i++){
        const side=Math.floor(i/steps),angle=(side+(i%steps)/(steps-1))*Math.PI/2
        const dx=Math.cos(angle),dz=Math.sin(angle)
        const x=(side===0||side===3?1:-1)*(w/2-radius)+r*dx
        const z=(side<2?1:-1)*(d/2-radius)+r*dz
        const nx=e[0]*dx+s[0]*dz,nz=e[1]*dx+s[1]*dz
        const norm=rim?[nx*.53,j===0?-.848:.848,nz*.53]:[nx,0,nz]
        m.vertex(point(x,z,height),norm,.5+x/w,.5+z/d,t,color)
        const k=base+j*n+i,l=base+j*n+(i+1)%n
        if(j)m.indices.push(k-n,k,l,l,l-n,k-n)
        if(j===layers-1)m.indices.push(k,base+layers*n,l)
        if(j===0&&i>1)m.indices.push(base,k-1,k)
      }
    }
    m.vertex(centre,[0,1,0],.5,.5,t,c)
  }
  const subframe=(x,z,b=0,a=0)=>fittingFrame(m,{p:q(x,z),u:axis(a)},y+b)
  return {m,f,y,q,u,v,pt,axis,box,flat,face,rod,pole,disc,inset,cushion,subframe}
}

export const metal=0x373636,ivory=0xe8dfcf,brass=0xc48e43,steel=0xa1a8a5,black=0x1d2022
export const stains=[0x8d5430,0xa77145,0x94593c,0xc8955e,0x795039,0x724530]

export function mug(g,x,z,b,c=ivory){
  const start=g.m.n
  g.pole(x,z,b,.109,.051,c,T.porcelain,9,.056)
  g.pole(x,z,b+.109,.003,.047,0x54311f)
  for(const dy of [.026,.087])g.box(x+.068,z,b+dy,.053,.014,.014,c,T.porcelain)
  g.box(x+.092,z,b+.026,.011,.076,.014,c,T.porcelain)
  g.m.observe?.(start,'mug')
}

export function vessel(g,x,z,b,h,r,c,t=T.porcelain){
  const {pole}=g
  pole(x,z,b,h*.61,r*.65,c,t,8,r,false)
  pole(x,z,b+h*.61,h*.26,r,c,t,8,r*.46,false)
  pole(x,z,b+h*.87,h*.13,r*.46,c,t,8,r*.49)
  pole(x,z,b+h*.99,h*.043,r*.54,scale(c,1.12),t,8)
  pole(x,z,b+h*1.032,h*.009,r*.38,scale(c,.37),T.solid,8)
}

export function potPlant(g,x,z,b,s,r,trailing=false){
  const {pole,m,pt,rod}=g
  const pottery=r.pick([0xd9c5a4,0xb26743,0x566762,0x8d4029,0xb99769])
  pole(x,z,b,.181*s,.084*s,pottery,T.clay,10,.125*s)
  pole(x,z,b+.153*s,.043*s,.134*s,pottery,T.clay,10)
  pole(x,z,b+.196*s,.002*s,.118*s,0x403329)
  const start=b+.202*s
  const leaf=(x,z,y,a,l,h)=>{
    const dx=Math.cos(a)*l,dz=Math.sin(a)*l,w=r(.21,.39)
    const c=r.pick([0x35533b,0x496434,0x849044,0x547439,0x355c43])
    const from=pt(x,z,y),tip=pt(x+dx,z+dz,y+h)
    m.tri(from,pt(x+dx*.45-dz*w,z+dz*.45+dx*w,y+h*.72+.037*s),tip,c,T.cloth)
    m.tri(from,tip,pt(x+dx*.45+dz*w,z+dz*.45-dx*w,y+h*.72+.037*s),scale(c,1.18),T.cloth)
  }
  for(let i=0;i<7;i++){
    const a=i*2.4+r(-.25,.25),l=r(.04,.13)*s,h=r(.08,.34)*s
    const X=x+Math.cos(a)*l,Z=z+Math.sin(a)*l
    rod(x,z,start,X,Z,start+h,.005*s,0x566936,T.wood,4)
    for(let j=1;j<=3;j++)leaf(x+(X-x)*j/3,z+(Z-z)*j/3,start+h*j/3,a+j*2.41,s*r(.098,.196),s*r(-.13,.11))
  }
  if(!trailing)return
  for(let k=0;k<3;k++){
    let X=x,Z=z,Y=start
    for(let i=0;i<7;i++){
      const nx=x+s*(.12*(k-1)+r(-.028,.028)),nz=z+s*r(.207,.24),ny=Y-s*r(.045,.111)
      rod(X,Z,Y,nx,nz,ny,.004*s,0x436635,T.wood,4)
      leaf(nx,nz,ny,r(.04,.92)+i%2*2.17,.119*s,-.109*s)
      X=nx;Z=nz;Y=ny
    }
  }
}

export function books(g,x,z,b,w,h,r,flat=false){
  const {box,face}=g
  const colors=[0x34444b,0x6d8a89,0xddd2a9,0x914737,0xb18944,0x43546c,0x374138,0xc3b995,0x633435]
  let cursor=-w/2
  const count=Math.min(18,Math.ceil(w/.071))
  for(let j=0;j<count;j++){
    const width=flat?.034+r()*.012:Math.min(w/2-cursor,r(.046,.105))
    const height=h*r(.71,1),tone=r.pick(colors)
    if(width<.017)break
    const X=x+cursor+width/2,Z=z+r(-.016,.016)
    if(g.m.lightDetail&&j&&j+1<count&&w/2>cursor+width+.017){
      face(X,Z+.098,b,width-.005,height,tone,T.cloth,0,width/2,height/2)
      g.flat(X,Z,b+height,width-.005,.196,ivory,T.cloth)
    }else box(X,Z,b,width-.005,height,.196,tone,T.cloth)
    face(X,Z+.099,b+height*.71,width*.74,.014,ivory)
    if(j%3===0)face(X,Z+.099,b+height*.147,width*.77,.008,brass)
    cursor+=width
  }
}
