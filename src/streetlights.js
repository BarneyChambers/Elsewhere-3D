import {add,centerBox,clamp,dist2,dot,hits,inShape,normal,segDist2,street,sub,unit,width,water} from './geo.js'
import {touchesJunction} from './junctions.js'

// Elsewhere locates a light along a verge. The 3D carriageway can be
// wider, especially on approach to a junction. Use the same metre width
// as the road stencil, and test the entire foot of the pole on every way.
const clearance=.58
const road=t=>!t.tunnel&&(street(t)||t.highway==='track'||t.railway==='rail'||t.aeroway)
export function clearLamp(p,features,id){
  const vicinity=centerBox(p,24)
  for(const f of features){
    if(f.id===id||!hits(vicinity,f.box))continue
    const t=f.tags
    if(f.kind==='line'){
      if(!road(t)&&!f.campus&&!water(t)&&!t.barrier)continue
      const gap=t.barrier?.46:width(t)*.5+clearance
      for(let j=1;j<f.p.length;j++)if(segDist2(p,f.p[j-1],f.p[j])<gap*gap)return false
    }else if(f.kind==='area'&&(t.building||water(t)||t['area:highway']||t.aeroway==='apron')){
      if(inShape(p,f)||f.p.some((q,j)=>segDist2(p,q,f.p[(j+1)%f.p.length])<.44**2))return false
    }else if(f.kind==='point'&&(t.entrance||t.amenity||t.natural==='tree'||t.highway)&&dist2(p,f.p[0])<1.36**2)return false
  }
  return true
}

export function vergeLamp(node,features,junctions){
  const origin=node.p[0],box=centerBox(origin,23)
  const parent=node.id.split('/lamp/')[0]
  let best,score=Infinity
  for(const f of features){
    if(f.kind!=='line'||!street(f.tags)||f.tags.tunnel||f.tags.bridge||!hits(f.box,box))continue
    const w=width(f.tags)/2
    for(let j=1;j<f.p.length;j++){
      const a=f.p[j-1],b=f.p[j]
      const d2=segDist2(origin,a,b)
      if(d2>(w+5)**2)continue
      const cost=d2+(parent===f.id?0:1000)
      if(cost>=score||dist2(a,b)<.01)continue
      score=cost
      best={a,b,w}
    }
  }
  if(!best)return
  const {a,b,w}=best,u=unit(sub(b,a)),n=normal(u),span=Math.sqrt(dist2(a,b))
  const v=sub(origin,a),side=dot(n,v)<0?-1:1,along=clamp(dot(u,v),0,span)
  const arm=[-n[0]*side,-n[1]*side]
  // Shift along the same kerb at side streets. Never jump to the other
  // side of the road or place a light in the lane if the verge is full.
  for(const offset of [0,1.6,-1.6,3.2,-3.2,5,-5,7,-7]){
    const s=along+offset
    if(s<0||s>span)continue
    const line=add(a,u,s)
    for(const gap of [.84,1.27,.63]){
      const p=add(line,n,side*(w+gap))
      if(!touchesJunction(junctions,p,clearance)&&clearLamp(p,features,node.id))return {p,u:arm}
    }
  }
}
