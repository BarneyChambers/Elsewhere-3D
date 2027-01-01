import {add,basis,dist,dist2,hash,inShape,lerp,normal,random,segDist2,sub,tileAt,unit} from '../geo.js'

// The occupants use the same surface roster, daylight cap, clearances,
// kill ledger and night watch as the surrounding settlement. The site ID
// owns the survivor's progress, even if the gate lies in another sector.
const risk={
  homes:.49,cottage:.34,farm:.45,shop:.68,depot:.82,layby:.54,checkpoint:.92,
  salvage:.87,works:.76,fuel:.75,substation:.52,quarry:.64,
  relay:.36,water:.61,well:.43,camp:.42,ruin:.45
}

function unoccupied(tile,p){
  const y=tile.h(p)
  if(tile.blocks.some(f=>inShape(p,f))||tile.spawns.some(a=>dist2(p,a.p)<3.6**2)||
    tile.vehicles.some(a=>dist2(p,a.p)<3.1**2)||tile.wrecks.some(a=>dist2(p,a.p)<3.1**2))return false
  if(tile.solids.some(a=>a.y<y+1.85&&a.y+a.h>y&&segDist2(p,a.a,a.b)<(a.r+.51)**2))return false
  for(const dx of [-.63,.63])
    if(Math.abs(tile.h([p[0]+dx,p[1]])-y)>.36||Math.abs(tile.h([p[0],p[1]+dx])-y)>.36)return false
  return true
}

function wanderer(tile,f){
  const id=f.id+'/wayfarer',r=random(hash(id,tile.seed))
  if(r()>.21||dist(f.p[0],f.p.at(-1))<116)return
  // Choose the shoulder on the longest open run. No slots on the sharp
  // bends through a gate or along a public carriageway.
  let a,b,length=0
  for(let i=1;i<f.p.length;i++){
    const d=dist(f.p[i-1],f.p[i])
    if(d>length){length=d;a=f.p[i-1];b=f.p[i]}
  }
  if(length<34)return
  const p=add(lerp(a,b,r(.28,.72)),normal(unit(sub(b,a))),r()<.5?-2.63:2.63)
  if(tile.owns(p)&&unoccupied(tile,p))tile.spawns.push({id,p,roam:23})
}

export function holdingPopulation(tile){
  for(const f of tile.fs){
    const g=f.fringe
    if(!g)continue
    if(g.part==='trail'){
      wanderer(tile,f)
      continue
    }
    if(g.part!=='yard')continue
    const id=g.id+'/watch',r=random(hash(id,tile.seed)),chance=risk[g.kind]
    if(r()>chance)continue
    const q=basis(g.centre,g.u),sign=r()<.5?-1:1,count=chance>.7&&r()<.45?2:1
    // Never move a rejected spawn across the ownership boundary.
    for(let i=0;i<count;i++){
      const side=i?-sign:sign
      const z=g.kind==='homes'?-12.34:g.kind==='quarry'?-9.8:-g.d*.25
      const x=g.kind==='homes'?6.2:g.kind==='checkpoint'?3.3:4.21
      const p=q(x*side,z+r(-.44,.44))
      if(tile.owns(p)&&unoccupied(tile,p))tile.spawns.push({id:id+'/'+i,p,roam:g.road?14:19})
    }
  }
}

// One owning sector per food source. Keep the stream separate from the
// existing meadow/road draws so a new pump does not reroll nearby flocks.
export function holdingWildlife(d,areas,day,night,snowy){
  for(const f of areas){
    const g=f.fringe
    if(!g||g.part!=='yard')continue
    const q=basis(g.centre,g.u),key=hash(g.id+'/feeding/'+day,d.seed),r=random(key)
    let plan
    if(g.kind==='farm'){
      if(r()<.84)plan={kind:r.pick(['sheep','dairy-cow','pig']),n:r.int(2,4),p:q(13,-8),key}
    }else if(g.kind==='water'||g.kind==='well'){
      if(!snowy&&night&&r()<.6)plan={kind:'bat',n:r.int(3,5),p:q(0,-3),key}
      else if(r()<.7)plan={kind:snowy?'mountain-hare':'red-fox',n:1,p:q(-7,-2),key}
    }else if(g.kind==='camp'||g.kind==='ruin'||g.kind==='cottage'){
      if(r()<.4)plan={kind:'red-fox',n:1,p:q(8,-4),key}
    }else if(!night&&r()<.52)plan={kind:'hooded-crow',n:r.int(2,4),p:q(3.92,5-g.d/2),key}
    // A clipped farm can put the trough and the house on opposite sides
    // of a seam. Only the sector containing the actual feeding site owns it.
    if(plan&&tileAt(plan.p)===d.key)return plan
  }
}
