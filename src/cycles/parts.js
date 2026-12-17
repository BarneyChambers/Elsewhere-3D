import {cross3,norm,minus,plus} from '../mesh.js'
import {TAU} from '../geo.js'
import {M,steel,chrome,black,white,delta,lerp3,sweep,signs} from '../coach/mesh.js'

export const enamel=0xffffff
export const alloy=0xaaa9a1
export const carbon=0x26282b
export const burgundy=0xa71c1c
export const amber=0xe59426
export const bolt=0xd8d1c0
export const ringAt=(p,r,i,n,z=0)=>delta(p,Math.cos(TAU*i/n)*r,Math.sin(TAU*i/n)*r,z)

// Continuous bent tubes with shared cross-sections. Transport a side vector
// along the path so cables and exhaust headers don't twist at steep bends.
export function tube(m,points,r,c=chrome,t=M.chrome,k=7){
  if(!m.near){
    m.beam(points[0],points.at(-1),r,c,t,4,r,false)
    return
  }
  const n=m.fine?k:4,rows=[]
  let u
  for(let j=0;j<points.length;j++){
    const a=points[Math.max(0,j-1)],b=points[Math.min(points.length-1,j+1)],p=points[j]
    const axis=norm(minus(b,a))
    if(!u)u=Math.abs(axis[2])>.92?[0,1,0]:[0,0,1]
    let v=norm(cross3(axis,u))
    if(!v.some(Boolean))v=norm(cross3(axis,Math.abs(axis[0])>.92?[0,1,0]:[1,0,0]))
    u=norm(cross3(v,axis))
    const w=p[3]??r
    const ring=[]
    for(let i=0;i<n;i++){
      const a=i*TAU/n
      ring.push(plus(plus(p,u,w*Math.cos(a)),v,w*Math.sin(a)))
    }
    rows.push(ring)
  }
  sweep(m,rows,c,t,true)
}
export function strut(m,a,b,r,c=carbon,t=M.steel,r2=r){
  m.beam(a,b,r,c,t,m.fine?8:m.near?5:4,r2,false)
}
export function coil(m,a,b,r=.029,c=0xf3b11c,loops=7){
  const axis=norm(minus(b,a)),u=norm(cross3(axis,[0,0,1])),v=norm(cross3(axis,u))
  strut(m,a,b,r*.54,steel,M.chrome)
  for(const f of [.04,.91])strut(m,lerp3(a,b,f),lerp3(a,b,f+.05),r*1.21,carbon)
  if(m.fine){
    const path=[]
    for(let i=0;i<=loops*6;i++){
      const angle=i*TAU/6
      path.push(plus(plus(lerp3(a,b,.09+.82*i/(loops*6)),u,r*Math.cos(angle)),v,r*Math.sin(angle)))
    }
    tube(m,path,r*.189,c,M.steel,4)
  }else if(m.near)strut(m,lerp3(a,b,.11),lerp3(a,b,.77),r,c,M.steel)
}

// Sections run rear to front. Each station specifies x, bottom, crown,
// half-width and optional transverse shift and shoulder width.
export function mould(m,sections,c=white,t=M.paint,power=.738){
  const n=m.fine?12:m.near?8:4
  const shape=x=>Math.sign(x)*Math.pow(Math.abs(x),power)
  const rings=sections.map(([x,b,h,w,z=0,low=1])=>{
    const row=[]
    for(let i=0;i<n;i++){
      const a=i*TAU/n+(n===4?Math.PI/4:0),y=shape(Math.sin(a))
      row.push([x,(b+h)*.5+(h-b)*.5*y,z+shape(Math.cos(a))*w*(1+Math.min(0,y)*(1-low))])
    }
    return row
  })
  sweep(m,rings,c,t,true)
  m.fan(rings[0],c,t)
  m.fan(rings.at(-1).reverse(),c,t)
}
// Pressed side panels, with an optional inset or raised graphic.
export function flank(m,points,z,c=white,t=M.paint,thickness=0){
  for(const s of signs){
    const row=points.map(([x,y,d=0])=>[x,y,s*(d+z)])
    m.fan(row,c,t)
    if(thickness&&m.near){
      const inner=row.map(a=>delta(a,0,0,-s*thickness))
      m.ring(row,inner,c,t)
      m.fan(inner.reverse(),c,t)
    }
  }
}
export function band(m,x,y,z,rad,depth,c,t=M.steel,n=10){
  m.beam([x,y,z-depth*.5],[x,y,z+depth*.5],rad,c,t,m.fine?n:m.near?7:5)
}
export function hollow(m,a,b,r,R,c=chrome,t=M.chrome){
  strut(m,a,b,r,c,t,R)
  if(!m.fine)return
  const v=norm(minus(b,a))
  m.beam(b,plus(b,v,.012),R*1.027,c,t,10)
  m.beam(plus(b,v,.0124),plus(b,v,.014),R*.854,black,M.matte,10)
}
// Tapered strip of armour over a wheel. Angles measured forwards from the top.
export function arch(m,p,center,r,w,a,b,length=0,colour=white,tex=M.paint){
  const count=m.fine?16:m.near?10:5,rows=[]
  for(let i=0;i<=count;i++){
    const u=i/count,theta=a+(b-a)*u
    const q=(k,j)=>delta(center,(r+k)*Math.sin(theta),(r+k)*Math.cos(theta),w*j)
    const d=length*(.43+.57*Math.sin(Math.PI*u))
    rows.push(m.near?[q(-d,-.97),q(-.002,-1),q(.013,-.68),q(.017,0),q(.013,.68),q(-.002,1),q(-d,.97)]:
      [q(0,-1),q(.02,0),q(0,1)])
  }
  sweep(m,rows,colour,tex)
  if(m.fine&&length>.052){
    for(const i of [0,6])for(let j=1;j<rows.length;j++){
      const a=rows[j-1][i],b=rows[j][i]
      m.quad(a,b,delta(b,0,.009),delta(a,0,.009),chrome,M.chrome)
    }
  }
}
