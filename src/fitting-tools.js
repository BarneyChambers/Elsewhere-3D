import {T} from './mesh.js'
import {add,at,basis,normal,scale,TAU} from './geo.js'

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
    const start=m.n,dir=at(v,0)
    for(let i=0;i<n;i++){
      const a=Math.cos(TAU*i/n),s=Math.sin(TAU*i/n)
      m.vertex(pt(x+r*a,z,b+r*s),dir,(1+a)*.5,(1+s)*.5,t,c)
      if(i>1)m.indices.push(start,start+i-1,start+i)
    }
  }
  // Three swept rounded rectangles plus a crown. Smooth normals keep
  // upholstery soft without multiplying vertices per face like a box grid.
  function cushion(x,z,b,w,h,d,c,t=T.cloth,a=0,bevel=.065){
    const e=axis(a),s=normal(e),origin=q(x,z)
    const radius=Math.min(bevel,w*.16,d*.16,h*.39)
    const n=12,base=m.n
    const point=(x,z,h)=>at(add(add(origin,e,x),s,z),y+b+h)
    const centre=point(0,0,h)
    for(let j=0;j<4;j++){
      const rim=j===0||j===3
      const height=j===0?0:j===1?radius:j===2?h-radius:h-.006
      const r=rim?.39*radius:radius
      const color=j===0?scale(c,.74):j===1?scale(c,.93):c
      for(let i=0;i<n;i++){
        const side=Math.floor(i/3),angle=(side+(i%3)*.5)*Math.PI/2
        const dx=Math.cos(angle),dz=Math.sin(angle)
        const x=(side===0||side===3?1:-1)*(w/2-radius)+r*dx
        const z=(side<2?1:-1)*(d/2-radius)+r*dz
        const nx=e[0]*dx+s[0]*dz,nz=e[1]*dx+s[1]*dz
        const norm=rim?[nx*.53,j===0?-.848:.848,nz*.53]:[nx,0,nz]
        m.vertex(point(x,z,height),norm,.5+x/w,.5+z/d,t,color)
        const k=base+j*n+i,l=base+j*n+(i+1)%n
        if(j)m.indices.push(k-n,k,l,l,l-n,k-n)
        if(j===3)m.indices.push(k,base+4*n,l)
        if(j===0&&i>1)m.indices.push(base,k-1,k)
      }
    }
    m.vertex(centre,[0,1,0],.5,.5,t,c)
  }
  const subframe=(x,z,b=0,a=0)=>fittingFrame(m,{p:q(x,z),u:axis(a)},y+b)
  return {m,f,y,q,u,v,pt,axis,box,flat,face,rod,pole,disc,cushion,subframe}
}

export const metal=0x373636,ivory=0xe8dfcf,brass=0xc48e43,steel=0xa1a8a5,black=0x1d2022
export const stains=[0x8d5430,0xa77145,0x94593c,0xc8955e,0x795039,0x724530]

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
    box(X,Z,b,width-.005,height,.196,tone,T.cloth)
    face(X,Z+.099,b+height*.71,width*.74,.014,ivory)
    if(j%3===0)face(X,Z+.099,b+height*.147,width*.77,.008,brass)
    cursor+=width
  }
}
