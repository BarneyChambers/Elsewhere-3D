import {Generator} from './files.js'
import {SIZE,add,tile,tileKey} from './geo.js'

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
  const ahead=(g.flight||g.driving||g.pilot||g.trainTrip)&&g.speed?add(p,g.velocity,Math.min(.78,185/g.speed)):null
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
  constructor(world,g){
    this.world=world;this.game=g;this.space=g.space
    this.ready=[];this.pending=false;this.radius=2
  }
  fill(){
    const g=this.game,r=this.radius
    if(this.pending||this.ready.length>=2||this.space!==g.space||this.error)return
    const i=tile(g.p[0]),j=tile(g.p[1])
    let pair=nextSector(g,i,j,r,this.ready[0]?.pair)
    const predict=!pair
    if(predict){
      if(this.ready.length||!(g.driving||g.flight||g.pilot||g.trainTrip)||g.speed<8)return
      const ahead=add(g.p,g.velocity,Math.min(1.25,110/g.speed))
      const x=tile(ahead[0]),z=tile(ahead[1])
      if(x===i&&z===j)return
      pair=x!==i?[i+Math.sign(x-i)*(r+1),z]:[x,j+Math.sign(z-j)*(r+1)]
      if(this.space.sectors.has(tileKey(...pair))||this.skip===tileKey(...pair))return
    }
    this.pending=true
    const detail=(g.flight||g.pilot)&&g.speed>68?512:this.detail
    this.world.ask('tile',{i:pair[0],j:pair[1],detail,mode:g.mode}).then(data=>{
      this.pending=false
      if(this.space!==g.space)return
      this.ready.push({pair,data})
      if(!predict)this.fill()
    },error=>{
      this.pending=false
      if(predict)this.skip=tileKey(...pair)
      else this.error=error
    })
  }
  advance(view,detail){
    const g=this.game,r=this.radius,i=tile(g.p[0]),j=tile(g.p[1])
    if(this.space!==g.space)return false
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
        g.integrate(data);view.addTile(data);applied=true
      }else if(this.space.sectors.size===(2*r+1)**2&&g.speed>=8){
        const ahead=add(g.p,g.velocity,Math.min(1.25,110/g.speed))
        if(Math.abs(tile(ahead[0])-x)<=r&&Math.abs(tile(ahead[1])-z)<=r){n++;continue}
      }
      this.ready.splice(n,1)
    }
    this.fill()
    return this.space.sectors.size===(2*r+1)**2
  }
}

// Keep cold starts serial while the driver is compiling the world shaders.
// On travel and warm restarts there is room for a short burst of helpers.
export function sectorWorkers({hardwareConcurrency:cores=1,deviceMemory:memory=4}){
  return cores<6||memory<6?1:cores<12?2:3
}

export async function loadRing(world,seed,tiles,detail,apply,limit,create=()=>new Generator(),mode){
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
