import {Generator} from './files.js'
import {SIZE,HALF,add,tile,tileKey} from './geo.js'

export const nearRange=[48,76,108]
function distance2(p,x,z){
  const dx=Math.max(0,Math.abs(p[0]-x)-HALF),dz=Math.max(0,Math.abs(p[1]-z)-HALF)
  return dx*dx+dz*dz
}
function damaged(g,x,z){
  if(!g.breaks?.size)return false
  const prefix=tileKey(x,z)+'/'
  for(const key of g.breaks.keys())if(key.startsWith(prefix))return true
  return false
}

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
export function nextSector(g,i,j,r,skip){
  const {p,space:{sectors}}=g
  if(sectors.size===(2*r+1)**2)return
  // A nose wheel, bumper or trailer can reach an unloaded tile before
  // the player's centre. Prioritise that actual contact over prediction.
  if(g.waitingTerrain&&sectors.has(tileKey(i,j))){
    const x=tile(g.waitingTerrain[0]),z=tile(g.waitingTerrain[1])
    if(Math.abs(x-i)<=r&&Math.abs(z-j)<=r&&!sectors.has(tileKey(x,z))&&
      (!skip||x!==skip[0]||z!==skip[1]))return [x,z]
  }
  const ahead=(g.flight||g.driving||g.pilot||g.helm||g.trainTrip)&&g.speed?add(p,g.velocity,Math.min(.78,185/g.speed)):null
  let best=Infinity,nearest=Infinity,x0,z0
  for(let x=i-r;x<=i+r;x++)for(let z=j-r;z<=j+r;z++){
    if(sectors.has(tileKey(x,z))||skip&&x===skip[0]&&z===skip[1])continue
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

// Limit the queue to two sectors including the job being generated. A full
// ring may prepare one leading sector. Only the simulation thread, after
// submitting a frame, can activate a sector and seed its population.
export class SectorStream{
  constructor(world,g,now=()=>performance.now()){
    this.now=now
    this.world=world;this.game=g;this.space=g.space
    this.ready=[];this.pending=false;this.radius=2
    this.latencies=[];this.lead=.45;this.detailReady=null;this.pendingDetail=false
    this.detailRange=nearRange[2]+24
    this.requested=0;this.deferred=0;this.promoted=0;this.discarded=0
  }
  close(){
    for(const {data} of this.ready)data?.sheet?.close()
    this.ready.length=0
    this.detailReady=null
    this.space=null
  }
  // Ray from the player to the first missing sector along actual velocity.
  // This measures resident ground, not visibility or collision clearance.
  // A blocked bow, nose wheel or trailer overrides the centre measurement.
  readyDistance(){
    const g=this.game
    if(!this.space||this.space!==g.space)return null
    const {sectors}=this.space,[x,z]=g.p
    let i=tile(x),j=tile(z)
    if(g.waitingTerrain||!sectors.has(tileKey(i,j)))return 0
    const [dx,dz]=g.velocity,speed=Math.hypot(dx,dz)
    if(!speed||!Number.isFinite(speed))return null
    const sx=Math.sign(dx),sz=Math.sign(dz)
    const stepX=dx?SIZE*speed/Math.abs(dx):Infinity,stepZ=dz?SIZE*speed/Math.abs(dz):Infinity
    let tx=dx?((i*SIZE-x)*sx+HALF)*speed/Math.abs(dx):Infinity
    let tz=dz?((j*SIZE-z)*sz+HALF)*speed/Math.abs(dz):Infinity
    // A corner touches its two side cells only at a point.
    for(let n=0;n<sectors.size;n++){
      const distance=Math.min(tx,tz)
      if(tx===distance){i+=sx;tx+=stepX}
      if(tz===distance){j+=sz;tz+=stepZ}
      if(!sectors.has(tileKey(i,j)))return distance
    }
    return null
  }
  measure(start){
    // Include worker queueing and delivery. Size the prefetch window
    // against the slow samples rather than a single fast open field.
    const samples=this.latencies
    if(samples.length===32)samples.shift()
    samples.push((this.now()-start)*.001)
    const sorted=samples.slice().sort((a,b)=>a-b)
    this.lead=Math.min(1.65,Math.max(.35,sorted[Math.floor(samples.length*.95)]*2+.15))
  }
  requestDetail(d){
    const start=this.now()
    this.pendingDetail=true
    this.world.ask('near',{i:d.origin[0]/SIZE,j:d.origin[1]/SIZE,mode:this.game.mode}).then(data=>{
      this.pendingDetail=false
      if(this.space!==this.game.space||this.space.sectors.get(d.key)!==d)return
      this.measure(start)
      this.detailReady={d,data}
    },error=>{
      this.pendingDetail=false
      if(this.space===this.game.space&&this.space.sectors.get(d.key)===d)this.error=error
    })
  }
  updateDetail(view,applied){
    const g=this.game
    const range=this.detailRange=nearRange[2]+24+Math.min(154,Math.abs(g.speed||0)*this.lead)
    if(this.detailReady&&!applied){
      const {d,data}=this.detailReady
      this.detailReady=null
      if(this.space.sectors.get(d.key)===d){
        const before=performance.now()
        view.addDetail(d,data,g.time)
        this.activation={near:true,meshMs:performance.now()-before}
        delete d.detailLayout
        this.promoted++
      }
    }
    // Keep the previous band through turns. Never drop a changed vertex
    // range. A new full sector owns all of its collision and population.
    let best=range*range,choice
    for(const d of this.space.sectors.values()){
      const d2=distance2(g.p,d.origin[0],d.origin[1])
      if(d.detailLayout){
        if(d.detailLayout[0]&&d2<best){best=d2;choice=d}
      }else if(d2>(range+46)**2&&!d.struck&&!d.felled&&!d.breakage&&view.dropDetail?.(d)){
        this.discarded++
      }
    }
    if(choice&&!this.pendingDetail&&!this.detailReady&&!g.waitingTerrain){
      // A single pending detail job may trail an existing terrain job.
      // Prefer support in an incomplete ring except at the visible edge.
      if(!this.pending||best<(nearRange[2]+12)**2)this.requestDetail(choice)
    }
  }
  fill(){
    const g=this.game,r=this.radius
    if(this.pending||this.ready.length>=2||this.space!==g.space||this.error)return
    const i=tile(g.p[0]),j=tile(g.p[1])
    let pair=nextSector(g,i,j,r,this.ready[0]?.pair)
    const predict=!pair
    if(predict){
      if(this.ready.length||!(g.driving||g.flight||g.pilot||g.helm||g.trainTrip)||g.speed<8)return
      const ahead=add(g.p,g.velocity,Math.min(1.25,110/g.speed))
      const x=tile(ahead[0]),z=tile(ahead[1])
      if(x===i&&z===j)return
      pair=x!==i?[i+Math.sign(x-i)*(r+1),z]:[x,j+Math.sign(z-j)*(r+1)]
      if(this.space.sectors.has(tileKey(...pair))||this.skip===tileKey(...pair))return
    }
    this.pending=true
    const detail=(g.flight||g.pilot)&&g.speed>68?512:this.detail
    const [x,z]=pair,start=this.now()
    const coarse=distance2(g.p,x*SIZE,z*SIZE)>this.detailRange**2&&!damaged(g,x,z)
    this.requested++
    if(coarse)this.deferred++
    this.world.ask('tile',{i:x,j:z,detail,coarse,mode:g.mode}).then(data=>{
      this.pending=false
      if(this.space!==g.space){data?.sheet?.close();return}
      this.measure(start)
      this.ready.push({pair,data})
      if(!predict)this.fill()
    },error=>{
      this.pending=false
      if(this.space!==g.space)return
      if(predict)this.skip=tileKey(...pair)
      else this.error=error
    })
  }
  advance(view,detail){
    const g=this.game,r=this.radius,i=tile(g.p[0]),j=tile(g.p[1])
    if(this.space!==g.space){this.close();return false}
    if(this.error)throw this.error
    this.detail=detail
    if(i!==this.i||j!==this.j){
      this.i=i;this.j=j
      pruneSectors(g,view,i,j,r)
    }
    // A blocked player need not wait another frame behind scenery.
    if(g.waitingTerrain&&this.ready.length===2){
      const [x,z]=this.ready[1].pair
      if(x===tile(g.waitingTerrain[0])&&z===tile(g.waitingTerrain[1]))this.ready.reverse()
    }
    let applied=false
    for(let n=0;n<this.ready.length;){
      const {pair:[x,z],data}=this.ready[n]
      if(Math.abs(i-x)<=r&&Math.abs(j-z)<=r&&!this.space.sectors.has(data.key)){
        if(applied)break
        const start=performance.now()
        g.integrate(data)
        const indexMs=performance.now()-start
        this.activation={indexMs,...view.addTile(data)}
        applied=true
      }else{
        if(this.space.sectors.size===(2*r+1)**2&&g.speed>=8&&!this.space.sectors.has(data.key)){
          const ahead=add(g.p,g.velocity,Math.min(1.25,110/g.speed))
          if(Math.abs(tile(ahead[0])-x)<=r&&Math.abs(tile(ahead[1])-z)<=r){n++;continue}
        }
        // Only an accepted tile transfers its sheet to the renderer.
        // A turn, teleport or changed destination can invalidate a reply.
        data.sheet?.close()
      }
      this.ready.splice(n,1)
    }
    this.updateDetail(view,applied)
    this.fill()
    return this.space.sectors.size===(2*r+1)**2
  }
}

// Keep cold starts serial while the driver is compiling the world shaders.
// On travel and warm restarts there is room for a short burst of helpers.
export function sectorWorkers({hardwareConcurrency:cores=1,deviceMemory:memory=4}){
  return cores<6||memory<6?1:cores<12?2:3
}

export async function loadRing(world,seed,tiles,detail,apply,limit,create=()=>new Generator(),mode,signal){
  signal?.throwIfAborted()
  let stop
  const interrupted=signal&&new Promise(resolve=>{
    stop=()=>resolve({error:signal.reason})
    signal.addEventListener('abort',stop,{once:true})
  })
  const helpers=[],lanes=Math.min(tiles.length,Math.max(1,limit)),queue=[]
  let active=true
  // A failed auxiliary worker should be indistinguishable from a browser
  // that only supports the primary worker. Never retry a primary error.
  async function generate(index){
    const [i,j]=tiles[index],request={i,j,detail}
    if(mode)request.mode=mode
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
      const result=await (interrupted?Promise.race([queue[i],interrupted]):queue[i])
      signal?.throwIfAborted()
      queue[i]=null
      if(result.error)throw result.error
      if(i+lanes<tiles.length)submit(i+lanes)
      apply(result.data,i)
    }
  }finally{
    active=false
    signal?.removeEventListener('abort',stop)
    for(const helper of helpers)helper?.close()
    // An auxiliary sector can already be queued when an earlier one fails
    // or the player stops loading. The renderer never receives its bitmap.
    for(const pending of queue)pending?.then(result=>result.data?.sheet?.close())
  }
}
