import {World} from '../../../../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {planRoute,usableRoute} from '../../../../Elsewhere/src/routing.js'
import {sectorIndex} from '../../../../Elsewhere/src/world-contract.js'
import {add,centroid,centerBox,contains,dist,dist2,dot,lerp,normal,segDist2,sub,unit} from '../../../../Elsewhere/src/math.js'

const point=p=>Array.isArray(p)&&p.length===2&&[0,1].every(i=>Number.isFinite(p[i])&&Math.abs(p[i])<=2**39)
const refused=(reason,field)=>({ok:false,reason,field})
const ordinal=(a,b)=>a<b?-1:a>b?1:0
const same=(a,b)=>dist2(a,b)<1e-6

function frozen(value){
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    for(const child of Object.values(value))frozen(child)
    Object.freeze(value)
  }
  return value
}

// Survey the existing frontage, preserving the customer entrance. The wall
// socket, machine centre and player's stance are separate ground points.
function mounting(world,lot,path,obstacles){
  const door=path.at(-1),previous=path.at(-2)
  const ring=lot.p
  const owner=centroid(ring).map(sectorIndex)
  if(ring.length<3||!ring.every(point)||dist(previous,door)<2.5)return
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length]
    if(segDist2(door,a,b)>.001**2)continue
    const axis=unit(sub(b,a)),toward=unit(sub(previous,door))
    const n=normal(axis),out=dot(n,toward)>0?n:[-n[0],-n[1]]
    if(dot(out,toward)<.9)continue
    for(const sign of [1,-1]){
      const tangent=[axis[0]*sign,axis[1]*sign]
      if(dist(door,sign>0?b:a)<3.25)continue
      const wall=add(door,tangent,2.4)
      const center=add(wall,out,.32),stand=add(wall,out,1.55)
      const breakaway=add(door,toward,1.55/dot(toward,out))
      // The game emits a shop once, in the sector of its centroid.
      // Try the other jamb or shop if the door, use point and socket
      // would otherwise have different streaming lifetimes.
      if([door,center,breakaway,stand].some(p=>p.some((v,i)=>sectorIndex(v)!==owner[i])))continue
      const clear=[center,stand,lerp(stand,breakaway,.5)]
      for(const side of [-1,1]){
        clear.push(add(center,tangent,side*.48),add(stand,tangent,side*.55))
      }
      if(clear.some(p=>contains(p,ring)))continue
      if(path.some((p,j)=>j&&segDist2(center,path[j-1],p)<1.65**2))continue
      if(obstacles.some(f=>f!==lot&&clear.some(p=>{
        if(f.kind==='area'&&contains(p,f.p))return true
        if(f.kind==='point')return dist2(p,f.p[0])<1
        return f.p.some((q,k)=>(k||f.kind==='area')&&segDist2(p,f.p.at(k-1),q)<.4**2)
      })))continue
      const heights=[...clear,breakaway,door].map(p=>world.groundAt(...p))
      if(!heights.every(Number.isFinite)||Math.max(...heights)-Math.min(...heights)>.45)continue
      return {wall,normal:out,tangent,center,stand,breakaway,width:.9,depth:.52,height:1.65,y:heights[0]}
    }
  }
}

function walk(world,start,end){
  const r=planRoute(world,start,end,{mode:'walk',maxSnap:4},'field')
  if(!usableRoute(r)||!(r.metres>0&&r.seconds>0)||!r.snap.every(n=>n<=4))return
  return {metres:r.metres,seconds:r.seconds,snap:[...r.snap],path:r.p.map(p=>[...p])}
}

function survey(world,shop,byId,obstacles){
  const parent=shop.id.slice(0,-'/business'.length)
  const lot=byId.get(parent),door=byId.get(parent+'/door'),access=byId.get(parent+'/access')
  if(!lot?.tags.building||lot.kind!=='area'||door?.tags.entrance!=='main'||
    door.tags.access!=='customers'||!point(door.p[0])||access?.tags.highway!=='footway'||
    access.tags.access!=='customers'||access.p.length<2||!access.p.every(point)||
    !same(access.p.at(-1),door.p[0]))return
  const path=access.p.map(p=>[...p]),kerb=path[0]
  const mount=mounting(world,lot,path,obstacles)
  if(!mount)return
  const arrival=walk(world,world.home.p,kerb)
  if(!arrival||!same(arrival.path.at(-1),kerb))return
  const back=walk(world,kerb,world.home.p)
  if(!back||!same(back.path[0],kerb))return
  const approach={...arrival,kerb,door:[...door.p[0]],footway:path,accessId:access.id,
    use:[...path.slice(0,-1),mount.breakaway,mount.stand],back}
  const t=shop.tags
  return {siteId:shop.id,doorId:door.id,branch:t.name,hours:t.opening_hours,
    address:[t['addr:housenumber'],t['addr:street'],t['addr:city']],kind:t.amenity||t.shop,mount,approach}
}

// Preserve the first address for existing accounts. Each new machine needs
// its own premises, clear use pose and an approach past every older casing.
function separate(a,b){
  if(a.siteId===b.siteId||a.doorId===b.doorId||a.address.every((part,i)=>part===b.address[i])||
    dist2(a.mount.center,b.mount.center)<=3.6**2||dist2(a.mount.stand,b.mount.stand)<=3.6**2)return false
  for(const [site,other]of [[a,b],[b,a]]){
    for(const path of [site.approach.use,site.approach.footway]){
      for(let i=1;i<path.length;i++){
        if(segDist2(other.mount.center,path[i-1],path[i])<1.65**2)return false
      }
    }
  }
  return true
}

function bind(site,serial,seed,key){
  const label=String(serial).padStart(4,'0')
  const role='T011-'+label,alias=serial<=127?'T010-'+label:null
  const slot=0,level=0,entity=JSON.stringify([key,'entity',role,slot])
  const {siteId,mount}=site
  const at=[mount.center[0],mount.y,mount.center[1]]
  const bindings=[{role,id:entity,siteId,level,slot,at}]
  if(alias)bindings.push({role:alias,slot,aliasOf:role})
  const plan={key,seed,version:1,bindings}
  const input={schema:1,planKey:key,role,entity,level,slot}
  const aliasInput=alias?{...input,role:alias}:null
  return frozen({ok:true,serial,role,alias,entity,level,slot,at,plan,input,aliasInput,
    entry:{id:siteId,p:mount.center},...site})
}

// A local survey does not install a plan on World. The original placement
// can use a shop if no bank fits. Only bank branches extend that service.
function surveyBranches(world,limit){
  if(!(world instanceof World))return refused('missing_provider','world')
  if(world.generatorId!==GENERATOR_ID)return refused('version_conflict','world.generatorId')
  const seed=world.seed,key=JSON.stringify([GENERATOR_ID,seed,'world',1])
  if('roleSource' in world)return refused('missing_provider','world.roleSource')
  if('worldPlan' in world){
    const external=Object.getOwnPropertyDescriptor(world,'worldPlan')?.value
    if(external&&Object.getOwnPropertyDescriptor(external,'key')?.value!==key)
      return refused('version_conflict','world.worldPlan.key')
    // This survey can only originate a site for an unplanned native world.
    // Never populate, override or repair an external plan from nearby shops.
    return refused('missing_provider','world.worldPlan')
  }
  const home=world.home.p
  if(!point(home))return refused('missing_required_role','world.home.p')
  const features=world.query(centerBox(home,320),17)
  const byId=new Map(),shops=[],obstacles=[]
  for(const f of features){
    if(byId.has(f.id))byId.set(f.id,null)
    else byId.set(f.id,f)
    const t=f.tags
    if(t.building||t.barrier||t.natural==='tree'||t.power==='pole')obstacles.push(f)
    if((t.amenity==='bank'||t.shop)&&f.id.endsWith('/business')&&point(f.p[0])&&
      [t.name,t.opening_hours,t['addr:housenumber'],t['addr:street'],t['addr:city']].every(v=>typeof v==='string'&&v))
      shops.push(f)
  }
  shops.sort((a,b)=>Number(b.tags.amenity==='bank')-Number(a.tags.amenity==='bank')||
    dist2(home,a.p[0])-dist2(home,b.p[0])||ordinal(a.id,b.id))
  const sites=[]
  for(const shop of shops){
    if(sites.length&&shop.tags.amenity!=='bank')break
    if(byId.get(shop.id)!==shop)continue
    const site=survey(world,shop,byId,obstacles)
    if(!site||sites.some(other=>!separate(site,other)))continue
    sites.push(bind(site,sites.length+1,seed,key))
    if(sites.length===limit)break
  }
  return sites.length?{ok:true,sites:Object.freeze(sites)}:refused('missing_required_role','world.depositSite')
}

const capacity=227
export function depositSites(world){
  return surveyBranches(world,capacity)
}

export function depositSite(world,serial=1){
  if(!Number.isInteger(serial)||serial<1||serial>capacity)return refused('invalid_serial','serial')
  const result=surveyBranches(world,serial)
  if(!result.ok)return result
  return result.sites[serial-1]??refused('missing_required_role','serial')
}
