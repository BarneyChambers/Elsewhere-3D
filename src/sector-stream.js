import {Generator} from './files.js'
import {SIZE,add,tileKey} from './geo.js'

// Crossing a corner drops as many as nine sectors at once. No simulation
// step sees the intermediate states, so rebuild vehicle collision once.
export function pruneSectors(g,view,i,j,r){
  let changed=false
  for(const [k,d] of g.space.sectors){
    if(Math.abs(d.origin[0]/SIZE-i)<=r&&Math.abs(d.origin[1]/SIZE-j)<=r)continue
    view.removeTile(k)
    g.unload(k,false)
    changed=true
  }
  if(changed)g.reindex()
}

// Called after eviction, so a full square has no holes. When there is a
// hole, retain the same ties as sorting by distance and then travel cost.
export function nextSector(g,i,j,r){
  const {p,space:{sectors}}=g
  if(sectors.size===(2*r+1)**2)return
  const ahead=(g.flight||g.driving||g.pilot||g.trainTrip)&&g.speed?add(p,g.velocity,Math.min(.78,185/g.speed)):null
  let best=Infinity,nearest=Infinity,x0,z0
  for(let x=i-r;x<=i+r;x++)for(let z=j-r;z<=j+r;z++){
    if(sectors.has(tileKey(x,z)))continue
    if(ahead&&x===i&&z===j)return [i,j]
    const dx=x*SIZE-p[0],dz=z*SIZE-p[1],d=dx*dx+dz*dz
    let score=d
    if(ahead){
      const ax=x*SIZE-ahead[0],az=z*SIZE-ahead[1]
      score=(ax*ax+az*az)*.53+d*.47
    }
    if(score<best||score===best&&d<nearest){best=score;nearest=d;x0=x;z0=z}
  }
  if(x0!==undefined)return [x0,z0]
}

// Keep cold starts serial while the driver is compiling the world shaders.
// On travel and warm restarts there is room for a short burst of helpers.
export function sectorWorkers({hardwareConcurrency:cores=1,deviceMemory:memory=4}){
  return cores<6||memory<6?1:cores<12?2:3
}

export async function loadRing(world,seed,tiles,detail,apply,limit,create=()=>new Generator()){
  const helpers=[],lanes=Math.min(tiles.length,Math.max(1,limit)),queue=[]
  let active=true
  // A failed auxiliary worker should be indistinguishable from a browser
  // that only supports the primary worker. Never retry a primary error.
  async function generate(index){
    const [i,j]=tiles[index],request={i,j,detail}
    const lane=index%lanes
    if(lane){
      let helper=helpers[lane]
      try{
        if(helper===undefined){
          helper=helpers[lane]=create()
          await helper.init()
        }
        if(helper&&active)return await helper.ask('tile',{...request,seed})
      }catch{
        if(!active)return
        helper?.close()
        helpers[lane]=null
      }
    }
    if(active)return world.ask('tile',request)
  }
  function submit(index){
    // Consume rejections immediately, including results still queued when
    // the first sector fails. Surface them in deterministic sector order.
    queue[index]=generate(index).then(data=>({data}),error=>({error}))
  }
  try{
    for(let i=0;i<lanes;i++)submit(i)
    for(let i=0;i<tiles.length;i++){
      const result=await queue[i]
      queue[i]=null
      if(result.error)throw result.error
      if(i+lanes<tiles.length)submit(i+lanes)
      apply(result.data,i)
    }
  }finally{
    active=false
    for(const helper of helpers)helper?.close()
  }
}
