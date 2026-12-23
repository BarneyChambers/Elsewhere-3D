import {sub,TAU} from './geo.js'

// Use the ground mask for the stone inlay so it follows the same slope
// as footsteps and meets a neighbouring sector without a second surface.
export function parkPaving(ctx,{theme,hub,shelter},o,colour,paving){
  const dark=colour(paving,134),light=colour(paving,238),grey=colour(paving,186)
  const warm=colour(paving,195,-228),jade=colour(paving,181,227)
  const accent=theme%2?warm:jade
  const ring=(radius,fill)=>{
    ctx.fillStyle=fill
    ctx.beginPath();ctx.arc(0,0,radius,0,TAU);ctx.fill()
  }
  if(shelter){
    ctx.save()
    ctx.translate(...sub(shelter.p,o))
    ring(1.811,dark);ring(1.661,light);ring(1.514,accent);ring(1.352,grey)
    ctx.restore()
  }
  if(!hub)return
  const {p,r,u}=hub
  ctx.save()
  ctx.translate(...sub(p,o))
  ctx.rotate(Math.atan2(u[1],u[0]))
  // A single set of slate and pale granite rings. The outer meander runs
  // between them while the spokes follow the first surveyed walk.
  ring(r,dark);ring(r*.967,light);ring(r*.906,accent);ring(r*.881,dark)
  for(let i=0;i<32;i++){
    ctx.fillStyle=dark
    ctx.fillRect(.921*r,-.028*r,.048*r,.056*r)
    ctx.rotate(TAU/32)
  }
  const count=theme%2?8:6
  for(let i=0;i<count;i++){
    const petal=(s,fill)=>{
      ctx.fillStyle=fill
      ctx.beginPath()
      ctx.moveTo(r*.119,0)
      ctx.lineTo(r*.369,-r*s*.162)
      ctx.lineTo(r*.661,-r*s*.202)
      ctx.lineTo(r*(.676+s*.187),0)
      ctx.lineTo(r*.661,r*s*.202)
      ctx.lineTo(r*.369,r*s*.162)
      ctx.fill()
    }
    petal(1,light)
    petal(.678,i%2?grey:accent)
    ctx.rotate(TAU/count)
  }
  ring(r*.272,light);ring(r*.218,accent);ring(r*.128,dark)
  ctx.fillStyle=light
  ctx.fillRect(-r*.065,-r*.065,r*.13,r*.13)
  ctx.restore()
}
