import {add,area,bounds,dist2,dot,hits,normal,pad,ringsIntersect,segDist2,sub,unit,width} from './geo.js'
import {roadEdge} from './road-edge.js'

// An access line starts at the road centre, or at a separate pavement,
// and ends at the door. Keep its full path for navigation. For a short,
// straight customer approach fill the gap under the display windows too.
function pavement(gate,v,paths){
  for(const f of paths){
    for(let i=1;i<f.p.length;i++){
      const a=f.p[i-1],b=f.p[i]
      if(segDist2(gate,a,b)>.04||dist2(a,b)<4)continue
      const u=unit(sub(b,a)),n=normal(u),d=dot(n,v)
      if(Math.abs(d)<.992)continue
      const edge=width(f.tags)*.5+(f.tags.footway==='sidewalk'?0:roadEdge(f).margin)
      // Find the same edge independently at each end of an angled façade.
      // A quarter metre lap keeps both sides joined through mask filtering.
      return q=>{
        const gap=(dot(sub(a,q),n)-Math.sign(d)*edge)/d
        const end=add(q,v,Math.max(.02,gap+.25/Math.abs(d)))
        if(gap>5.5||dot(sub(end,a),u)<0||dot(sub(end,b),u)>0)return
        return end
      }
    }
  }
}

function landing(f,door,gate,tile,streets){
  const ps=f.p
  for(let i=0;i<ps.length;i++){
    const a=ps[i],b=ps[(i+1)%ps.length]
    if(segDist2(door,a,b)>.01||dist2(a,b)<3.6**2)continue
    const u=unit(sub(b,a)),out=area(ps)>0?-1:1,v=normal(u).map(x=>out*x)
    const dx=sub(gate,door)
    if(Math.abs(dot(dx,u))>.35||dot(dx,v)<=0)return
    const reach=pavement(gate,v,streets)
    if(!reach)return
    const left=add(door,u,Math.max(-7.25,dot(sub(a,door),u)+.075))
    const right=add(door,u,Math.min(7.25,dot(sub(b,door),u)-.075))
    const l=reach(left),r=reach(right)
    if(!l||!r||Math.max(dist2(left,l),dist2(right,r))<.33**2)return
    const p=[add(left,v,-.18),add(right,v,-.18),r,l]
    const box=bounds(p)
    if(!hits(tile.box,box))return
    // Avoid extending across another building or a water body.
    if(tile.blocks.some(g=>g!==f&&hits(box,g.box)&&ringsIntersect(p,g.p)))return
    return {p,box}
  }
}

export function shopAprons(tile){
  const aprons=[],box=pad(tile.box,16)
  let streets
  for(const f of tile.paths){
    const t=f.tags
    if(t.highway!=='footway'||t.access!=='customers'||f.p.length!==2||
      !f.id.endsWith('/access')||!hits(f.box,box)||t.bridge||t.tunnel)continue
    const lot=tile.ids.get(f.id.slice(0,-7))
    if(!lot?.tags.building||lot.split||lot.propertyId)continue
    streets??=tile.paths.filter(g=>!g.tags.bridge&&!g.tags.tunnel&&!g.rotary&&
      (g.tags.footway==='sidewalk'||roadEdge(g).walk))
    const apron=landing(lot,f.p[1],f.p[0],tile,streets)
    if(apron)aprons.push(apron)
  }
  return aprons
}
