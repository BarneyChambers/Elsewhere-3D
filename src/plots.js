import {metroAccess} from './roadside.js'
import {add,sub,dot,dist2,unit,clamp,hash,random,pad,hits,inside,inShape,segDist2,segments,width,lane,street,water} from './geo.js'
import {roadEdge} from './road-edge.js'

export const domestic=new Set(['house','detached','semidetached_house','residential','bungalow','terrace','farm','apartments','cabin','dormitory'])
const restricted=t=>t.building||t.aeroway||t.railway||t.amenity==='parking'||water(t)||t['area:highway']||t.leisure==='pitch'
function boundaryDistance(p,ps){
  let best=Infinity
  for(let i=0;i<ps.length;i++){
    const d=segDist2(p,ps[i],ps[(i+1)%ps.length])
    if(d<best)best=d
  }
  return best
}
function roadMargin(f){
  const t=f.tags
  if(t.barrier)return .48
  if(t.railway)return 2.65
  return width(t)*.5+(lane(t)?roadEdge(f).garden:.12)
}

// Infer the front garden from the generator's actual entrance and access
// link. Local X runs along the wall and Z runs out of the doorway. Reject
// off-plot candidates before constructing anything, including across seams.
export function plot(tile,door){
  const f=tile.ids.get(door.id)
  if(!f||!domestic.has(f.tags.building)||door.store)return
  const parcel=f.fringe&&tile.ids.get(f.fringe.id)
  const {p:o,u,out}=door
  const along=p=>dot(sub(p,o),u),forward=p=>dot(sub(p,o),out)
  const q=(x,z)=>[o[0]+u[0]*x+out[0]*z,o[1]+u[1]*x+out[1]*z]
  const xs=f.p.map(along),zs=f.p.map(forward)
  const left=Math.min(...xs),right=Math.max(...xs),back=Math.min(...zs)
  if(right-left>31||right-left<3.2||back< -29||Math.max(...zs)>4)return
  const r=random(hash(door.id+'/plot',tile.seed))
  const access=tile.ids.get(door.id+'/access')
  const gate=access?access.p.reduce((a,b)=>forward(a)>forward(b)?a:b):null
  const drive=access?.tags.service==='driveway'
  const corridor=Math.max(1.07,access?width(access.tags)*.5+.31:1.29)
  const bounds=pad(f.box,20),lines=[],blocks=[],points=[]
  let front=gate?clamp(forward(gate)-.96,1.3,16):9
  for(const obj of tile.fs){
    if(!hits(bounds,obj.box))continue
    const t=obj.tags
    if(obj.kind==='area'){
      if(restricted(t)||obj.propertyId)blocks.push({obj,vicinity:pad(obj.box,16)})
    }else if(obj.kind==='point'){
      if(t.natural==='tree'||t.entrance||t.highway==='street_lamp'||t.barrier)points.push(obj.p[0])
    }else if(!t.tunnel&&(t.highway||t.railway||t.waterway||t.barrier||t.aeroway)){
      const margin=roadMargin(obj)
      segments(obj,bounds,(a,b,v,n,start,end)=>{
        const p=add(a,v,start),endPoint=add(a,v,end)
        lines.push({a:p,b:endPoint,w:margin,x0:Math.min(p[0],endPoint[0])-margin,x1:Math.max(p[0],endPoint[0])+margin,
          z0:Math.min(p[1],endPoint[1])-margin,z1:Math.max(p[1],endPoint[1])+margin})
        if(!street(t)||t.service==='driveway'||obj===access)return
        const k=dot(n,out)
        if(Math.abs(k)<.59)return
        const d=dot(sub(a,o),n)/k
        const foot=dot(sub(q(0,d),a),v)
        if(d>0&&foot>=start-.46&&foot<=end+.46)front=Math.min(front,d-(margin+.53)/Math.abs(k))
      })
    }
  }
  const aim=gate&&forward(gate)>.25?clamp(along(gate)/forward(gate),-.71,.71):0
  const size=r(.91,3.24),rear=back-r(3.1,7.51)
  const wide=right-left
  const lx=left-size,rx=right+size
  const gateX=aim*front
  // Keep equally deep strips in a street of terraced homes, even if
  // side gardens do not fit. The gate is always left navigable.
  function clear(p,margin=.22,own=true){
    if(metroAccess(tile,p,margin))return false
    if(parcel&&(!inShape(p,parcel)||boundaryDistance(p,parcel.p)<margin*margin))return false
    // Short fence runs can sample the same frontage hundreds of times.
    // Discard distant segments in the broad phase before any projection.
    const x0=p[0]-margin,x1=p[0]+margin,z0=p[1]-margin,z1=p[1]+margin
    for(const v of points)if(dist2(p,v)<(margin+.35)**2)return false
    for(const line of lines){
      if(x1<line.x0||x0>line.x1||z1<line.z0||z0>line.z1)continue
      if(segDist2(p,line.a,line.b)<(margin+line.w)**2)return false
    }
    let mine
    for(const {obj:b,vicinity} of blocks){
      const box=b.box
      if(x1>=box[0]&&z1>=box[1]&&x0<=box[2]&&z0<=box[3]&&
         (inShape(p,b)||boundaryDistance(p,b.p)<margin*margin))return false
      if(!own||b===f||!b.tags.building||!inside(p,vicinity))continue
      mine??=boundaryDistance(p,f.p)
      const dx=Math.max(0,b.box[0]-p[0],p[0]-b.box[2])
      const dz=Math.max(0,b.box[1]-p[1],p[1]-b.box[3])
      if(dx*dx+dz*dz<mine+.13&&boundaryDistance(p,b.p)<mine+.13)return false
    }
    return true
  }
  // Walkable decking and raised beds have no collision walls. Reserve
  // them for this garden and for the later wild vegetation pass.
  const fixed=[]
  const reserve=(p,w,d)=>{
    const bounds=[p,w*.5,d*.5,u]
    fixed.push(bounds)
    return bounds
  }
  const covered=(p,w,d)=>fixed.some(([center,x,z])=>{
    const delta=sub(p,center)
    return Math.abs(dot(delta,u))<w+x&&Math.abs(dot(delta,out))<d+z
  })
  const overlaps=(p,axis,w,d)=>{
    if(!fixed.length)return false
    const a=Math.abs(dot(axis,u)),b=Math.abs(dot(axis,out))
    return covered(p,(w*a+d*b)*.5+.04,(d*a+w*b)*.5+.04)
  }
  const facing=out[0]*u[1]-out[1]*u[0]>0?u:[-u[0],-u[1]]
  function canopy(p,r){
    const z=forward(p)
    if(z>=-r&&Math.abs(along(p)-aim*z)<corridor+r*Math.hypot(1,aim))return false
    return !covered(p,r,r)&&clear(p,r)
  }
  return {f,r,id:door.id,q,o,u,out,facing,left,right,back,front,rear,wide,lx,rx,gateX,corridor,drive,aim,clear,canopy,access,
    reserve,overlaps,path:gate?unit(sub(gate,o)):out}
}
