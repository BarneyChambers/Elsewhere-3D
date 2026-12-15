import {add,sub,dot,dist2,centerBox,unit,clamp,hash,random,pad,hits,inside,inShape,segDist2,segments,width,lane,street,water,vergeWalk} from './geo.js'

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
function roadMargin(t){
  if(t.barrier)return .48
  if(t.railway)return 2.65
  return width(t)*.5+(vergeWalk(t)?2.15:lane(t)?.94:.12)
}

// Infer the front garden from the generator's actual entrance and access
// link. Local X runs along the wall and Z runs out of the doorway. Reject
// off-plot candidates before constructing anything, including across seams.
export function plot(tile,door){
  const f=tile.ids.get(door.id)
  if(!f||!domestic.has(f.tags.building)||door.store)return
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
      if(restricted(t))blocks.push({obj,vicinity:pad(obj.box,16)})
    }else if(obj.kind==='point'){
      if(t.natural==='tree'||t.entrance||t.highway==='street_lamp'||t.barrier)points.push(obj.p[0])
    }else if(!t.tunnel&&(t.highway||t.railway||t.waterway||t.barrier||t.aeroway)){
      const margin=roadMargin(t)
      segments(obj,bounds,(a,b,v,n,start,end)=>{
        lines.push([add(a,v,start),add(a,v,end),margin])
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
    const box=centerBox(p,margin)
    for(const v of points)if(dist2(p,v)<(margin+.35)**2)return false
    for(const [a,b,w] of lines)if(segDist2(p,a,b)<(margin+w)**2)return false
    let mine
    for(const {obj:b,vicinity} of blocks){
      if(hits(b.box,box)&&(inShape(p,b)||boundaryDistance(p,b.p)<margin*margin))return false
      if(!own||b===f||!b.tags.building||!inside(p,vicinity))continue
      mine??=boundaryDistance(p,f.p)
      const dx=Math.max(0,b.box[0]-p[0],p[0]-b.box[2])
      const dz=Math.max(0,b.box[1]-p[1],p[1]-b.box[3])
      if(dx*dx+dz*dz<mine+.13&&boundaryDistance(p,b.p)<mine+.13)return false
    }
    return true
  }
  const facing=out[0]*u[1]-out[1]*u[0]>0?u:[-u[0],-u[1]]
  return {f,r,id:door.id,q,o,u,out,facing,left,right,back,front,rear,wide,lx,rx,gateX,corridor,drive,aim,clear,access,
    path:gate?unit(sub(gate,o)):out}
}
