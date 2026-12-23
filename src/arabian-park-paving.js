import {sub,TAU} from './geo.js'

// Work on the ground mask. Alternate limestone and coloured stone
// without adding a raised surface at the junction of the footways.
export function arabianPaving(ctx,{hub,shelter,cover,theme},o,colour,paving){
  const pale=colour(paving,245),basalt=colour(paving,112),sand=colour(paving,192)
  const blue=colour(paving,161,248),ochre=colour(paving,174,-232)
  const warm=cover==='arish'||cover==='ridge'
  const accent=warm?ochre:blue,inset=warm?blue:ochre
  const polygon=(colour,sides,outer,inner=outer)=>{
    ctx.fillStyle=colour
    ctx.beginPath()
    for(let i=0;i<sides;i++){
      const r=i%2?inner:outer,a=i*TAU/sides
      const x=r*Math.cos(a),z=r*Math.sin(a)
      if(i)ctx.lineTo(x,z)
      else ctx.moveTo(x,z)
    }
    ctx.fill()
  }
  if(shelter){
    ctx.save()
    ctx.translate(...sub(shelter.p,o))
    ctx.rotate(TAU/16)
    polygon(basalt,8,1.354)
    polygon(pale,8,1.246)
    polygon(accent,8,1.079)
    polygon(sand,8,.908)
    ctx.restore()
  }
  if(!hub)return
  const {p,r,u}=hub
  const count=r>4.1&&(theme&2)?12:8
  ctx.save()
  ctx.translate(...sub(p,o))
  ctx.rotate(Math.atan2(u[1],u[0]))
  polygon(basalt,count,r)
  polygon(pale,count,r*.954)
  polygon(accent,count,r*.891)
  polygon(basalt,count,r*.824)
  ctx.rotate(TAU/(count*2))
  // The star points are flush with the mapped walks. Wider gaps in the
  // strapwork carry a second course of contrasting diamond inserts.
  for(let i=0;i<count;i++){
    const width=r*(count===8?.163:.111)
    ctx.fillStyle=i%2?inset:accent
    ctx.beginPath()
    ctx.moveTo(.301*r,0)
    ctx.lineTo(.626*r,width)
    ctx.lineTo(.813*r,0)
    ctx.lineTo(.626*r,-width)
    ctx.fill()
    ctx.rotate(TAU/count)
  }
  ctx.rotate(-TAU/(count*2))
  polygon(pale,2*count,.803*r,.432*r)
  polygon(accent,2*count,.61*r,.343*r)
  polygon(pale,2*count,.415*r,.264*r)
  polygon(basalt,8,.196*r)
  polygon(inset,8,.134*r)
  ctx.restore()
}
