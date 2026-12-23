import earcut from 'earcut'
import {booleanRings} from '../Elsewhere/src/geometry.js'
import {at,basis,centerBox,clamp,hits,rect,segments,street,width} from './geo.js'
import {T} from './surfaces.js'
import {nearestQuarter} from './street-quarter.js'

const cream=0xfff4de,iron=0x293537,red=0xb83a28,white=0xfffcf3
const sides=[-1,1]
const round=Array.from({length:20},(_,i)=>[Math.cos(i*Math.PI/10),Math.sin(i*Math.PI/10)])
const fan=Array.from({length:18},(_,i)=>[0,i+1,i+2]).flat()

// A pole cap has radial normals. Printed enamel and map ink need one
// flat normal across the face, including the edges of the roundel.
function print(m,axis,points,indices,transform,c){
  const base=m.n,normal=[-axis[1],0,axis[0]]
  for(const [x,h] of points)m.vertex(transform(x,h),normal,0,0,T.solid,c)
  for(const i of indices)m.indices.push(base+i)
}

export function busDistrict(tile,p){
  const kind=tile.district?.chinese
  return nearestQuarter(tile,p,'zh',kind==='wharf'?'quay':kind==='lane'?'lilong':'gardens')
}

// Bus stops are boarding locations. Their source has road names and
// sometimes a platform code, but no timetables. Put the real, north-up
// street plan around the boarding point on both faces of the post.
function streetPlan(tile,centre){
  const box=centerBox(centre,38),ways=[],scale=.00487
  for(const f of tile.paths||[]){
    if(!street(f.tags))continue
    const r=clamp(width(f.tags)/2,1.38,3.74)
    segments(f,box,(a,b,d,n,lo,hi)=>{
      const p=(t,k)=>[(a[0]-centre[0]+d[0]*t+n[0]*k)*scale,
        (centre[1]-a[1]-d[1]*t-n[1]*k)*scale]
      ways.push([p(lo,-r),p(lo,r),p(hi,r),p(hi,-r)])
    })
  }
  const clips=[]
  for(const f of tile.blocks||[]){
    if(f.tags.building&&hits(f.box,box))clips.push([f.p,...f.holes||[]])
  }
  const lots=[]
  if(clips.length){
    const crop=[rect(centre,[1,0],76,76)]
    for(const rings of booleanRings(crop,clips,'intersect')){
      const points=[],holes=[]
      for(const ring of rings){
        if(points.length)holes.push(points.length)
        for(const [x,z] of ring)points.push([(x-centre[0])*scale,(centre[1]-z)*scale])
      }
      lots.push([points,earcut(points.flat(),holes)])
    }
  }
  return {ways,lots}
}

function guide({tile,p,u,q,y,tone},centre,ref){
  const m=tile.base,n=tile.near,plan=streetPlan(tile,centre)
  m.box(p,y+1.121,.478,.771,.11,iron,T.metal,u,true)
  for(const s of sides){
    const axis=u.map(k=>s*k)
    const mark=(x,h,z)=>at(q(x*s,z*s),y+h)
    const rect=(x,h,w,t,z,c)=>n.panel(q(x*s,z*s),axis,y+h,w,t,c,T.solid)
    m.panel(q(0,.059*s),axis,y+1.144,.44,.728,cream,T.enamel)
    tile.label(q(0,s*.063),u,y+1.74,.439,.125,ref?'站台 '+ref:'周边道路',tone,s,{ink:white})
    rect(0,1.293,.421,.419,.062,0xabc4ae)
    for(const [points,indices] of plan.lots)print(n,axis,points,indices,(x,h)=>mark(x,1.503+h,.065),0x6a8177)
    for(const way of plan.ways){
      const point=([x,h])=>mark(x,1.503+h,.067)
      n.quad(point(way[0]),point(way[1]),point(way[2]),point(way[3]),white,T.solid)
    }
    // The red marker and its key use the same local origin on the two
    // sides. The white arrow points north even on an east-west street.
    for(const [x,h] of [[0,1.503],[-.174,1.215]]){
      rect(x,h-.021,.042,.042,.071,red)
      rect(x,h-.007,.014,.014,.074,cream)
    }
    tile.label(q(-.06*s,.064*s),u,y+1.166,.143,.091,'本站',cream,s,{ink:iron})
    tile.label(q(.085*s,.064*s),u,y+1.166,.071,.091,'北',cream,s,{ink:iron})
    n.tri(mark(.131,1.182,.065),mark(.166,1.267,.065),mark(.201,1.182,.065),iron,T.solid)
    n.tri(mark(.166,1.204,.069),mark(.166,1.267,.069),mark(.201,1.182,.069),white,T.solid)
  }
}

// An enamel roundel and the metal name strip are supported by the same
// narrow pole as the original collision. Neither panel reaches a lane.
export function chineseBusPlate(tile,p,u,y,name,f){
  const m=tile.base,n=tile.near,q=basis(p,u),centre=f.p?.[0]||p
  const district=busDistrict(tile,centre),modern=district==='finance'||district==='gardens'
  const tone=modern?0x14587e:district==='mill'?0x9e3927:0x175749
  m.pole(p,y-.038,2.768,.049,modern?0x7e8986:iron,T.metal,8,.049,false)
  tile.solid(p,p,y,3.08,null,.05)
  for(const h of [.112,.246,.38])n.pole(p,y+h,.088,.05,modern?white:0xdbb859,T.enamel,8,.05,false)
  m.box(p,y+2.094,1.256,.273,.112,tone,T.enamel,u,true)
  m.beam(at(q(0,-.054),y+2.708),at(q(0,.054),y+2.708),.37,tone,T.enamel,20)
  for(const s of sides){
    const axis=u.map(k=>s*k),face=(x,h,w,t,z,c)=>m.panel(q(x,s*z),axis,y+h,w,t,c,T.solid)
    const disc=(r,z,c)=>print(m,axis,round,fan,(x,h)=>at(q(x*r*s,s*z),y+2.708+r*h),c)
    disc(.37,.054,tone)
    disc(.326,.058,cream)
    face(0,2.666,.381,.198,.062,tone)
    face(0,2.864,.316,.038,.062,tone)
    face(0,2.748,.328,.088,.067,cream)
    face(0,2.859,.168,.021,.067,cream)
    for(const x of [-.131,.131]){
      face(x,2.62,.069,.048,.065,iron)
      face(x,2.69,.049,.031,.067,cream)
    }
    tile.label(q(0,.063*s),u,y+2.436,.344,.159,'公交',cream,s,{ink:tone},true)
    const text=name&&name!=='Bus'?name:'公交站'
    tile.label(q(0,.061*s),u,y+2.108,1.223,.241,text,tone,s,{ink:white},true)
  }
  guide({tile,p,u,q,y,tone},centre,f.tags.local_ref)
}
