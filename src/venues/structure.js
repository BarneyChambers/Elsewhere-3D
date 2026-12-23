import {add,at,dist,dot,middle,normal,sub,TAU,unit} from '../geo.js'
import {T} from '../mesh.js'
import {straightWalls} from '../roofline.js'

// Work in metres about the footprint centre. A mapped entry can be a
// redundant fifth vertex. Keep it on the real wall and in the path graph.
// Reject sheared plots, courts and wings instead of spanning their voids.
export function rectangle(f){
  if(f.holes?.length)return
  const ps=straightWalls(f.p)
  if(ps.length!==4)return
  const [a,b,c,d]=ps,w=dist(a,b),depth=dist(a,d)
  if(!Number.isFinite(w+depth)||w<3||depth<3||dist(middle(a,c),middle(b,d))>.003)return
  const u=unit(sub(b,a)),v=normal(u)
  if(Math.abs(dot(sub(d,a),u))>.003)return
  if(dot(sub(d,a),v)<0){u[0]*=-1;u[1]*=-1;v[0]*=-1;v[1]*=-1}
  return {w,d:depth,p:middle(a,c),u,v}
}

// The same rings describe the silhouette and the full-size structure.
// Heights are relative to the eaves. Rectangular bands specify full width
// and depth, circular ones specify a radius. Each band carries the finish
// of the surface below it. Small details use the ordinary tile batches.
function builder(site,top,tile,reserve,far,room){
  const {w,d,p,u,v,rise}=site
  const q=(x,z)=>add(add(p,u,x),v,z)
  const pt=(x,z,h)=>at(q(x,z),top+h)
  const m=tile?.base,n=tile?.near
  const footprint=(x,z,width,depth)=>reserve?.(q(x,z),u,width,depth)
  function shell(x,z,levels,sides){
    const count=sides?(far?Math.min(sides,8):sides):4
    let last,colour,skin
    for(const [h,a,b,c,t] of levels){
      colour=sides?b:c
      skin=(sides?c:t)??T.slab
      const pts=[]
      for(let i=0;i<count;i++){
        const angle=(i+.5)*TAU/count
        const dx=sides?a*Math.cos(angle):(i===0||i===3?-.5:.5)*a
        const dz=sides?a*Math.sin(angle):(i<2?-.5:.5)*b
        const point=pt(x+dx,z+dz,h)
        pts.push(far?far.put(point,colour??0x706f63,skin):point)
      }
      if(last)for(let i=0;i<count;i++){
        const j=(i+1)%count
        if(far)far.indices.push(last[i],last[j],pts[j],last[i],pts[j],pts[i])
        else{
          const a=last[i],b=last[j],c=pts[i]
          m.quad(a,b,pts[j],c,colour,skin,Math.hypot(b[0]-a[0],b[2]-a[2])/2.5,
            Math.hypot(c[0]-a[0],c[1]-a[1],c[2]-a[2])/2.5)
        }
      }
      last=pts
    }
    for(let i=2;i<count;i++){
      if(far)far.indices.push(last[0],last[i],last[i-1])
      else m.tri(last[0],last[i],last[i-1],colour,skin)
    }
  }
  // Sweep a clockwise convex profile across the depth. The section
  // can be asymmetric, so opposing pitches can meet at a valley.
  function section(x,z,depth,profile,c,t=T.slab,wall=c,face=t){
    const ring=sign=>profile.map(([dx,h])=>{
      const p=pt(x+dx,z+sign*depth*.5,h)
      return far?far.put(p,c,t):p
    })
    const a=ring(-1),b=ring(1)
    for(let i=0;i<profile.length;i++){
      const j=(i+1)%profile.length
      if(far)far.indices.push(a[i],b[i],b[j],a[i],b[j],a[j])
      else m.quad(a[i],b[i],b[j],a[j],c,t,depth/2.4,1)
      if(i<2)continue
      if(far)far.indices.push(a[0],a[i-1],a[i],b[0],b[i],b[i-1])
      else{
        m.tri(a[0],a[i-1],a[i],wall,face)
        m.tri(b[0],b[i],b[i-1],wall,face)
      }
    }
  }
  // A full roof, unlike a vent or a spire, can support the player.
  // Store exactly the same eave/ridge stations as the visible section.
  function cover(x,z,depth,profile,c,t,wall,face){
    const left=profile[0][0],right=profile.at(-1)[0]
    section(x,z,depth,[[left,0],...profile,[right,0]],c,t,wall,face)
    if(room){
      const roof=room.roof??={shape:'farm',p,u,v,bays:[]}
      roof.bays.push({x,z,depth,profile})
    }
  }
  // Keep a whole face on one material, including lit collars above a
  // roof. Adjacent structural courses should not inherit the glow.
  const face=(a,b,c,d,colour,t,width,height)=>{
    if(m)return m.quad(a,b,c,d,colour,t,width,height)
    const [i,j,k,l]=[a,b,c,d].map(point=>far.put(point,colour,t))
    far.indices.push(i,j,k,k,l,i)
  }
  const tiers=(x,z,bands)=>shell(x,z,bands,0)
  const drum=(x,z,bands,count=12)=>shell(x,z,bands,count)
  const block=(x,z,h,width,depth,height,c,t=T.slab)=>{
    if(m)m.box(q(x,z),top+h,width,height,depth,c,t,u)
    else tiers(x,z,[[h,width,depth,c,t],[h+height,width,depth,c,t]])
  }
  return {w,d,rise,room,inset:site.inset??0,u,v,p,m,n,q,pt,top,footprint,tiers,drum,block,section,cover,face}
}

export function buildVenue(tile,site,top,reserve,room){
  site.model.draw(builder(site,top,tile,reserve,null,room))
}

export function venueSkyline(site,top,origin,vertex,indices){
  const put=([x,y,z],colour,skin)=>vertex(x-origin[0],y,z-origin[1],colour,skin===T.tube?79:skin===T.curtain?5:4)
  site.model.draw(builder(site,top,null,null,{put,indices}))
}
