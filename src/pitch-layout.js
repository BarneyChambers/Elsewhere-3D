import {basis,normal,sub,TAU} from './geo.js'
import {rectangle} from './venues/structure.js'

// A university field and a neighbourhood pitch can start on opposite
// edges of their rectangles. Work along the length in both cases. The
// same centre and baselines drive the paint and the equipment anchors.
export function pitchLayout(f){
  const frame=rectangle(f)
  if(!frame)return
  const {p,w,d}=frame,sport=f.tags.sport
  const u=w>=d?frame.u:frame.v,v=normal(u),q=basis(p,u)
  let x=Math.max(w,d)*.5-.082,z=Math.min(w,d)*.5-.082
  if(sport==='tennis'){
    const net=Math.min(z,5.485+.914)
    x=Math.min(x,11.885)
    z=Math.min(z,5.485)
    if(x>=9&&z>=4)return {p,u,v,q,x,z,sport,net}
  }else if(sport==='basketball'){
    if(x>=10&&z>=5)return {p,u,v,q,x,z,sport,rim:x-1.573}
  }else if(x>=19&&z>=12){
    const scale=Math.min(1,(x+.082)/40,(z+.082)/25)
    // A trunk rooted just outside the playing field can lean across the
    // goal line. Leave a narrow mown strip behind both crossbars.
    return {p,u,v,q,x:x-.4,z,sport,scale}
  }
}

const ends=[-1,1]
function lines(path,{x,z,sport,rim,scale}){
  const line=(a,b,c,d)=>{path.moveTo(a,b);path.lineTo(c,d)}
  function arc(x,y,r,start=0,end=TAU){
    path.moveTo(x+r*Math.cos(start),y+r*Math.sin(start))
    path.arc(x,y,r,start,end)
  }
  path.rect(-x,-z,x*2,z*2)
  if(sport==='tennis'){
    const singles=z*.751,box=6.4
    for(const s of ends){
      line(-x,s*singles,x,s*singles)
      line(s*box,-singles,s*box,singles)
      line(s*x,0,s*(x-.17),0)
    }
    line(-box,0,box,0)
    return
  }
  line(0,-z,0,z)
  if(sport==='basketball'){
    arc(0,0,1.8)
    const r=6.75,wing=Math.min(r-.18,z-.9),angle=Math.asin(wing/r)
    for(const s of ends){
      const axis=s>0?Math.PI:0
      path.rect(s*x,-2.45,-s*5.8,4.9)
      arc(s*(x-5.8),0,1.8)
      arc(s*rim,0,r,axis-angle,axis+angle)
      for(const j of ends)line(s*x,j*wing,s*(rim-r*Math.cos(angle)),j*wing)
    }
    return
  }
  const r=9.15*scale,angle=Math.acos(5.5/9.15)
  arc(0,0,r)
  for(const s of ends){
    const axis=s>0?Math.PI:0
    for(const depth of [16.5,5.5]){
      const half=(3.66+depth)*scale
      path.rect(s*x,-half,-s*depth*scale,half*2)
    }
    arc(s*(x-11*scale),0,.125*scale)
    arc(s*(x-11*scale),0,r,axis-angle,axis+angle)
  }
}

export function courtLines(ctx,f,origin,material,stroke){
  const layout=pitchLayout(f)
  if(!layout)return
  const marks=new Path2D()
  lines(marks,layout)
  ctx.save()
  ctx.translate(...sub(layout.p,origin))
  ctx.rotate(Math.atan2(layout.u[1],layout.u[0]))
  stroke(ctx,marks,material,layout.sport==='soccer'?.144:.108,202,198)
  ctx.restore()
}
