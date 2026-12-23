import {add,at,sub,dist,dist2,unit,normal,lerp,middle,clamp,hash,random,pad,hits,inShape,segDist2,segments,width,lane,water} from './geo.js'
import {roadEdge} from './road-edge.js'
import {metroAccess} from './roadside.js'
import {boundary} from './boundaries.js'
import {bench} from './streets.js'
import {tree,bush} from './flora.js'
import {T} from './mesh.js'
import {groundType,mats} from './ground.js'

// A parcel may be several sectors across. Test against local, mapped
// rights of way before assigning each complete wall run or tree to a tile.
function allowance(tile,lot){
  const box=pad(tile.box,23),lines=[],areas=[],points=[]
  for(const f of tile.fs){
    if(lot===f||!hits(f.box,box))continue
    const t=f.tags
    if(f.kind==='point'){
      if(t.natural==='tree'||t.entrance||t.highway||t.barrier||t.amenity)points.push(f.p[0])
    }else if(f.kind==='area'){
      if(t.building||t.amenity==='parking'||water(t)||t['area:highway']||t.leisure==='pitch')areas.push(f)
    }else if(!t.tunnel&&(t.highway||t.railway||t.waterway||t.barrier)){
      const r=t.barrier?.64:width(t)*.5+(lane(t)?roadEdge(f).grounds:.56)
      segments(f,box,(a,b,u,v,s,e)=>lines.push([add(a,u,s),add(a,u,e),r]))
    }
  }
  return (p,margin=.22)=>{
    if(!inShape(p,lot)||metroAccess(tile,p,margin))return false
    for(const q of points)if(dist2(q,p)<(margin+.48)**2)return false
    for(const [a,b,r] of lines)if(segDist2(p,a,b)<(margin+r)**2)return false
    for(const f of areas){
      if(p[0]<f.box[0]-margin||p[0]>f.box[2]+margin||p[1]<f.box[1]-margin||p[1]>f.box[3]+margin)continue
      if(inShape(p,f))return false
      for(let k=0;k<f.p.length;k++)if(segDist2(p,f.p[k],f.p[(k+1)%f.p.length])<margin*margin)return false
    }
    return true
  }
}
function lantern(tile,p,u){
  const y=tile.h(p),m=tile.base,n=tile.near
  const stone=0x9a9179,iron=0x293330
  const step=(low,h,w,c)=>m.box(p,y+low,w,h,w,c,T.slab,u,true)
  step(-.16,.41,.784,stone)
  step(.25,1.15,.65,0xb4a489)
  step(1.4,.14,.819,stone)
  step(1.53,.137,.668,0xc0b69f)
  m.pole(p,y+1.663,.387,.191,iron,T.metal,6,.074)
  m.pole(p,y+2.012,.083,.276,iron,T.metal,6)
  m.pole(p,y+2.095,.434,.183,0xf5bf72,T.light,6,.229)
  m.pole(p,y+2.529,.227,.337,iron,T.metal,6,.051)
  m.pole(p,y+2.744,.131,.065,0x9d7939,T.metal,6,.019)
  for(const s of [-1,1])for(const k of [-1,1]){
    const v=add(u.map(z=>s*z),normal(u),k)
    n.beam(at(add(p,v,.136),y+2.09),at(add(p,v,.167),y+2.554),.022,iron,T.metal,4)
  }
  tile.solid(p,p,y-.14,1.85,null,.361)
  tile.lights.push({p,y:y+2.343,kind:'lamp'})
  tile.shadows.push([p,1.06,1.08,0])
}
function approach(tile,walk,clear,paved){
  const a=walk.p[0],b=walk.p.at(-1),len=dist(a,b)
  if(len<11||walk.p.length!==2)return
  const end=tile.entrances.find(e=>dist2(b,e.p[0])<1||dist2(a,e.p[0])<1)
  const reverse=end?dist2(a,end.p[0])<1:walk.id.endsWith('/walk0')?false:null
  if(reverse===null)return
  const start=reverse?b:a,door=reverse?a:b,v=unit(sub(door,start)),u=normal(v)
  const q=(x,z)=>add(add(start,u,x),v,z)
  const w=width(walk.tags)/2
  for(const s of [-1,1]){
    const x=(w+1.06)*s,g=q(x,clamp(len*.17,4.76,7.33))
    if(tile.owns(g)&&clear(g,.46))lantern(tile,g,v)
    const seats=Math.min(3,Math.floor(len/15))
    for(let i=0;i<seats;i++){
      const p=q(x,9+(i+.5)*(len-14)/seats)
      if(!tile.owns(p)||!clear(p,.29)||!clear(add(p,v,1.05),.29)||!clear(add(p,v,-1.05),.29))continue
      if(Math.abs(tile.h(add(p,v,.8))-tile.h(add(p,v,-.8)))>.15)continue
      bench(tile,p,v.map(z=>z*s),walk.id+'/seat/'+s+'/'+i)
      tile.yardSpace.push([p,1.19,.71,v])
    }
    if(paved)continue
    const count=Math.min(8,Math.floor((len-11)/9.6))
    for(let i=0;i<count;i++){
      const id=walk.id+'/avenue/'+s+'/'+i,r=random(hash(id,tile.seed))
      const z=7.32+(i+.28)*(len-13.4)/count
      const p=q(s*(w+4.64+r(-.46,.46)),z+r(-.94,.94))
      if(!tile.owns(p)||!clear(p,2.47)||r()<.094)continue
      tree(tile,p,id,r(7.85,12.3),i%3===1?'pine':'broad',true,false,walk.id)
      tile.yardSpace.push([p,1.55,1.55,u])
      for(const k of [-1,1]){
        const pos=add(p,v,k*r(.78,1.54))
        if(r()<.763&&clear(pos,.87))bush(tile,pos,r,r(.83,1.41))
      }
    }
  }
}

export function grounds(tile,lot){
  const clear=allowance(tile,lot),paved=groundType(lot.tags)===mats.paving
  const walls={kind:'iron',color:0x998c74,h:1.247}
  const plan={id:lot.id,clear}
  for(let i=0;i<lot.p.length;i++){
    const a=lot.p[i],b=lot.p[(i+1)%lot.p.length],n=Math.ceil(dist(a,b)/13.4)
    if(!n||n>180)continue
    const u=unit(sub(b,a)),v=normal(u)
    const into=inShape(add(middle(a,b),v,.53),lot)?v:v.map(x=>-x)
    // Set back from the original boundary. Occasionally a whole return
    // is gone, leaving a gap that both the survivor and crowd can use.
    for(let j=0;j<n;j++){
      const left=add(lerp(a,b,j/n),into,1.15),right=add(lerp(a,b,(j+1)/n),into,1.15)
      const p=middle(left,right)
      if(!tile.owns(p))continue
      const id=lot.id+'/boundary/'+i+'/'+j,r=random(hash(id,tile.seed))
      if(r()<.145)continue
      const len=dist(left,right)
      const lo=!j?1.68:.087,hi=j===n-1?1.68:.087
      if(len>lo+hi+1)boundary(tile,plan,add(left,u,lo),add(right,u,-hi),walls)
      if(paved)continue
      const q=add(add(p,into,r(2.64,5.52)),u,r(-1.5,1.5))
      if(r()<.286&&clear(q,2.24)){
        tree(tile,q,id,r(6,12),r()<.188?'pine':'broad',true,false,lot.id)
        tile.yardSpace.push([q,1.42,1.42,u])
      }
      if(r()<.61)for(let k=0;k<3;k++){
        const t=add(add(p,u,k*1.34-1.56),into,r(.82,1.6))
        if(clear(t,.96))bush(tile,t,r,r(.61,1.34))
      }
    }
  }
  for(const walk of tile.paths){
    if(walk.tags.highway==='footway'&&walk.p.length===2&&inShape(middle(...walk.p),lot))approach(tile,walk,clear,paved)
  }
}
