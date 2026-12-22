import {T} from '../mesh.js'
import {at,TAU} from '../geo.js'

// A vaulted roof stands on its actual end walls. Local ribs trace the
// same chord joints as the distant section. The sill need not be flat.
export function vault(k,x,z,y,w,d,h,c,skin=T.seam,trim=0xb5bab1,bays=5){
  const {tiers,m,n,pt}=k
  const shape=[[y,w,d]],steps=7
  for(let j=1;j<=steps;j++){
    const a=j*Math.PI/(steps*2)
    shape.push([y+h*Math.sin(a),w,Math.max(.037,d*Math.cos(a)),c,skin])
  }
  tiers(x,z,shape)
  if(!m)return
  for(let i=0;i<=bays;i++){
    const xx=x+w*(i/bays-.5)
    let previous
    for(let j=0;j<=steps*2;j++){
      const a=j*Math.PI/(steps*2)
      const p=pt(xx,z+Math.cos(a)*d*.501,y+h*Math.sin(a))
      if(previous)(i===0||i===bays?m:n).beam(previous,p,.052,trim,T.metal,4)
      previous=p
    }
  }
}

export function glassHouse(k,x,z,y,w,d,h,colour,frame,bays=6){
  const {m,n,block,q,top,u,v}=k
  block(x,z,y,w,d,h,colour,T.curtain)
  if(!m)return
  for(const step of [0,h-.124])m.box(q(x,z),top+y+step,w+.207,.138,d+.19,frame,T.metal,u)
  for(const side of [-1,1]){
    for(let i=0;i<=bays;i++)
      n.box(q(x+w*(i/bays-.5),z+side*d*.5),top+y,.104,h,.158,frame,T.metal,u)
    for(let i=1;i<4;i++)n.box(q(x+side*w*.5,z+d*(i/4-.5)),top+y,.104,h,.161,frame,T.metal,v)
  }
}

export function louvers(k,x,z,y,w,d,h,colour){
  const {m,n,q,top,u,v}=k
  if(!m)return
  for(const sign of [-1,1]){
    const face=q(x,z+sign*(d*.5+.026))
    m.panel(face,u,top+y,w*.717,h,colour,T.louver)
    m.panel(q(x+sign*(w*.5+.026),z),v,top+y,d*.647,h,colour,T.louver)
    for(const side of [-1,1])n.box(q(x+side*w*.362,z+sign*d*.5),top+y,.104,h,.165,0x8e9b98,T.metal,u)
  }
}

// Round lamps and symbols face the pitch of the wall. Their loops
// are open in the middle, leaving the wall material visible.
export function ring(m,q,x,z,h,w,height,r,c,skin=T.metal,count=16){
  let last
  for(let i=0;i<=count;i++){
    const a=i*TAU/count,p=at(q(x+Math.cos(a)*w,z),h+Math.sin(a)*height)
    if(last)m.beam(last,p,r,c,skin,4)
    last=p
  }
}
