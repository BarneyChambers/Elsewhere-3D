import {districtFor} from '../Elsewhere/src/districts.js'
import {add,area,bounds,contains,dist,dot,hash,hits,inShape,intersection,normal,pad,ringsIntersect,
  segDist2,sub,unit,water,width} from './geo.js'
import {roadEdge} from './road-edge.js'

// Match the paved parts of a private plot to its construction and the
// actual way to the door. The centre of each block remains a garden.
// The seed is shared by the row, including across sector boundaries.
function frontage(q,flats,style){
  const {district,region}=q
  if(region==='ar'){
    if(district==='hillside'||district==='coastal'||district==='courts')
      return {span:flats?11:14,depth:district==='coastal'?3.1:3.62,tone:district==='hillside'?213:205,
        border:2,rear:district==='coastal'?2.11:2.74}
  }else if(region==='zh'){
    if(district==='lilong'||district==='quay')return {span:12,depth:2.82,tone:171,border:1}
    if(flats&&(district==='gardens'||district==='workUnits'))
      return {span:style&1?9.6:7.9,depth:3.63,tone:188,border:1}
  }else if(region==='ru'){
    if(district==='perimeter')return {span:8.8,depth:2.37,tone:183,border:1}
    if(flats&&district==='estate')return {span:5.46,depth:3.26,tone:162,border:0}
  }
}

// At the kerb the pavement already owns a strip. At an unsurfaced
// edge stop on the house side of the verge. Never bridge a long lawn.
function reach(way,paths){
  const [gate,door]=way.p
  for(const f of paths){
    if(f===way)continue
    for(let i=1;i<f.p.length;i++){
      const a=f.p[i-1],b=f.p[i]
      if(segDist2(gate,a,b)>.04)continue
      const n=normal(unit(sub(b,a)))
      if(Math.abs(dot(n,unit(sub(gate,door))))<.99)continue
      const edge=roadEdge(f),walk=edge.walk||f.tags.footway==='sidewalk'
      const margin=walk?(edge.walk?edge.margin:0)-.23:edge.garden+.16
      return Math.abs(dot(n,sub(door,a)))-width(f.tags)*.5-margin
    }
  }
}

function within(plot,p){
  if(p.some(v=>!inShape(v,plot)))return false
  // Four corners alone miss the notch in a cut-back or folded site.
  for(let i=0;i<plot.p.length;i++){
    const a=plot.p[i],b=plot.p[(i+1)%plot.p.length]
    if(p.some((x,j)=>intersection(a,b,x,p[(j+1)%p.length])))return false
  }
  return !plot.holes?.some(ring=>ringsIntersect(p,ring))
}

function landing(tile,plot,f,style,keep,trees,out,a,b,mid,depth,toward,rear=false){
  if(depth<.52)return
  const u=unit(sub(b,a)),v=normal(u).map(x=>x*toward)
  const start=Math.max(.05,mid-style.span*.5),end=Math.min(dist(a,b)-.05,mid+style.span*.5)
  if(end-start<2.66)return
  const l=add(a,u,start),r=add(a,u,end)
  const p=[add(l,v,-.087),add(r,v,-.087),add(r,v,depth),add(l,v,depth)]
  const box=bounds(p)
  if(!hits(tile.box,box)||!within(plot,p))return
  for(const g of keep)if(g!==f&&hits(box,g.box)&&ringsIntersect(p,g.p))return
  // Retain room for every recorded trunk, even if another sector
  // generates the tree. A planted garden has priority over flagstones.
  for(const t of trees){
    const d=sub(t,l),x=dot(d,u),z=dot(d,v)
    if(x>-.72&&x<end-start+.72&&z>-.75&&z<depth+.72)return
  }
  out.push({p,box,tone:rear?style.tone-9:style.tone,border:rear?1:style.border})
}

export function homeCourts(tile){
  const out=[],nearby=pad(tile.box,6),local=pad(nearby,28)
  let streets,keep,trees
  for(const way of tile.paths){
    const t=way.tags
    if(t.access!=='private'||t.highway!=='footway'||way.p.length!==2||t.tunnel||t.bridge||
      !way.id.endsWith('/access')||!hits(way.box,local))continue
    const f=tile.ids.get(way.id.slice(0,-7))
    if(!f?.tags.building||f.split||f.ghost||f.propertyId||!hits(f.box,nearby))continue
    const q=districtFor(f.tags),k=f.id.lastIndexOf('/lot')
    if(!q||k<0)continue
    const block=f.id.slice(0,k),plot=tile.ids.get(block+'/use')
    if(plot?.tags.landuse!=='residential')continue
    const style=frontage(q,f.tags.building==='apartments',hash(block))
    if(!style)continue
    const [a,b]=f.p,[gate,door]=way.p,u=unit(sub(b,a)),mid=dot(sub(door,a),u)
    const toward=area(f.p)>0?-1:1,n=normal(u).map(x=>x*toward)
    if(segDist2(door,a,b)>.01||dot(sub(gate,door),n)<.55||Math.abs(dot(sub(gate,door),u))>.35)continue
    streets??=tile.paths.filter(g=>!g.tags.bridge&&!g.tags.tunnel&&!g.rotary&&
      (g.tags.footway==='sidewalk'||g.tags.access!=='private'&&g.tags.highway!=='footway'))
    keep??=tile.fs.filter(g=>g.kind==='area'&&(g.tags.building||g.tags.leisure||g.tags.amenity||g.tags.aeroway||water(g.tags)))
    trees??=tile.fs.filter(g=>g.kind==='point'&&g.tags.natural==='tree').map(g=>g.p[0])
    const d=reach(way,streets)
    if(d!=null&&f.p.every(p=>dot(sub(p,a),n)<.04))
      landing(tile,plot,f,style,keep,trees,out,a,b,mid,Math.min(d,style.depth),toward)
    if(!style.rear||f.holes?.length)continue
    // Only the outermost, parallel rear wall can carry a private terrace.
    const z=Math.min(...f.p.map(p=>dot(sub(p,a),n)))
    for(let i=2;i<f.p.length-1;i++){
      const c=f.p[i],e=f.p[i+1],w=dist(c,e)
      if(w<3.64||Math.max(dot(sub(c,a),n),dot(sub(e,a),n))>z+.025||dot(sub(e,c),u)>0)continue
      landing(tile,plot,f,style,keep,trees,out,c,e,w*.5,style.rear,toward,true)
    }
  }
  return out
}
