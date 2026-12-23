import {add,blocksWalk,centerBox,clamp,dist2,dot,hits,inShape,normal,segDist2,street,sub,unit,width,water} from './geo.js'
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
      if(blocksWalk(f,p,clearance,.24))return false
      if(f.rotary?.kind==='walk'){
        for(let j=1;j<f.p.length;j++)if(segDist2(p,f.p[j-1],f.p[j])<.72**2)return false
      }
      if(!road(t)&&!f.campus&&!water(t)&&!t.barrier)continue
      const gap=t.barrier?.46:width(t)*.5+clearance
      for(let j=1;j<f.p.length;j++)if(segDist2(p,f.p[j-1],f.p[j])<gap*gap)return false
    }else if(f.kind==='area'&&(t.building||water(t)||t['area:highway']||t.aeroway==='apron')){
      if(inShape(p,f)||f.p.some((q,j)=>segDist2(p,q,f.p[(j+1)%f.p.length])<.44**2))return false
    }else if(f.kind==='point'&&(f.cycleSign||t.entrance||t.amenity||t.natural==='tree'||t.highway)&&dist2(p,f.p[0])<1.36**2)return false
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
  const gaps=features.some(f=>f.pavement===parent)?[.84,1.27,.63,2.35]:[.84,1.27,.63]
  // Shift along the same kerb at side streets. Never jump to the other
  // side of the road or place a light in the lane if the verge is full.
  for(const offset of [0,1.6,-1.6,3.2,-3.2,5,-5,7,-7]){
    const s=along+offset
    if(s<0||s>span)continue
    const line=add(a,u,s)
    for(const gap of gaps){
      const p=add(line,n,side*(w+gap))
      if(!touchesJunction(junctions,p,clearance)&&clearLamp(p,features,node.id))return {p,u:arm}
    }
  }
}

// A place is often labelled at the exact centre of a crossroads. Plan the
// full board in world space before either sector decides it owns the post.
export function* signPositions(node,features,junctions=[]){
  const origin=node.p[0],near=centerBox(origin,44)
  const nearby=features.filter(f=>hits(near,f.box)&&f.id!==node.id)
  const paths=nearby.filter(f=>f.kind==='line'&&!f.tags.tunnel&&f.tags.highway&&!road(f.tags))
  function fits(p,u){
    for(const d of [0,-1.4,1.4,-.7,.7]){
      const at=add(p,u,d)
      if(touchesJunction(junctions,at,.58)||!clearLamp(at,nearby,node.id))return false
      for(const f of paths){
        const gap=width(f.tags)*.5+.28
        for(let i=1;i<f.p.length;i++)if(segDist2(at,f.p[i-1],f.p[i])<gap*gap)return false
      }
    }
    return true
  }
  const options=[]
  for(const f of nearby){
    if(f.kind!=='line'||!street(f.tags)||f.tags.tunnel||f.tags.bridge)continue
    const w=width(f.tags)*.5
    for(let i=1;i<f.p.length;i++){
      const a=f.p[i-1],b=f.p[i],d=segDist2(origin,a,b)
      if(d>18**2||dist2(a,b)<.01)continue
      const u=unit(sub(b,a)),n=normal(u),s=dot(sub(origin,a),u),length=Math.sqrt(dist2(a,b))
      options.push({a,u,n,s,length,w,d,id:f.id,i})
    }
  }
  options.sort((a,b)=>a.d-b.d||(a.id<b.id?-1:a.id>b.id?1:a.i-b.i))
  const axis=options[0]?.u||[1,0]
  if(fits(origin,axis))yield {p:origin,u:axis}
  for(const step of [0,2,4,6,8,10,12,14,16]){
    for(const {a,u,n,s,length,w} of options){
      const side=dot(sub(origin,a),n)<0?-1:1
      for(const offset of step?[step,-step]:[0]){
        if(s+offset<0||s+offset>length)continue
        const base=add(a,u,s+offset)
        for(const gap of [.93,1.75,3.25,4.3])for(const sign of [side,-side]){
          const p=add(base,n,sign*(w+gap))
          if(dist2(p,origin)<=20**2&&fits(p,u))yield {p,u}
        }
      }
    }
  }
}
