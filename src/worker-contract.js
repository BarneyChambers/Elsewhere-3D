import {districtReply,validDistrictStops,footPosition,validDistrictBarriers,validDistrictAccess} from './world-depth/id/client/visited.js'
import {GRID,SIZE,tileKey} from './geo.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {validUpperRoads,matchesUpperRoads} from '../Elsewhere/src/routing.js'
import {STRIDE,blockIndices,panoramaIndices} from './mesh.js'
import {freeOfSessionState} from './session-state.js'

const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const natural=n=>Number.isSafeInteger(n)&&n>=0
const coordinate=n=>Number.isFinite(n)&&Math.abs(n)<=2**39
const point=p=>Array.isArray(p)&&p.length===2&&coordinate(p[0])&&coordinate(p[1])
const sector=i=>Number.isSafeInteger(i)&&Math.abs(i)<=2**39/SIZE+8
const word=s=>typeof s==='string'&&!!s.trim()
const names=ids=>ids===undefined||Array.isArray(ids)&&ids.every(word)
const fixture=f=>record(f)&&word(f.id)&&point(f.p)
const seed=s=>word(s)&&s===s.trim()&&s.length<=80&&!/[\n\r]/.test(s)
// Legacy calls can omit the tuple. Every supplied tuple must match
// the exact generator, seed, namespace and schema before admission.
function sameWorld(s,packet){
  try{
    const key=viewWorldKey(s,packet.generator)
    return packet.planKey===undefined||packet.planKey===key
  }catch{return false}
}
const resolution=n=>n===undefined||natural(n)&&n<=2048
const tile=q=>sector(q.i)&&sector(q.j)&&(q.mazeNonce===undefined||natural(q.mazeNonce))
const level=n=>n===-1||n===0||n===1
const routes=new Set(['walk','drive','cycle','wheelchair','park','transit','stepTransit','parkTransit','stepParkTransit'])
const mode=m=>m===undefined||['survival','explore','horde'].includes(m)

// A worker may restart directly into any outstanding command with a seed.
// Validate before replacing the active world or allocating sector buffers.
// New optional metadata is ignored. Each operation names the values it uses.
export function validWorldRequest(q,terrain=false){
  if(!record(q)||!natural(q.id)||!word(q.op))return false
  if(q.generator!==undefined&&q.generator!==GENERATOR_ID)return false
  if(q.seed!==undefined&&!seed(q.seed))return false
  if((q.planKey!==undefined||q.op==='start'&&q.seed!==undefined)&&!sameWorld(q.seed,q))return false
  if(terrain)switch(q.op){
    case 'districts':return seed(q.seed)&&validDistrictStops(q.stops,q.seed)&&(q.foot===null||footPosition(q.foot))&&
      validDistrictBarriers(q.barriers)&&(!q.barriers?.length||validDistrictAccess(q.access,q.stops.planKey))
    case 'start':return q.point==null||point(q.point)
    case 'board':return fixture(q.fixture)&&record(q.ticket)&&word(q.ticket.id)&&word(q.ticket.line)
    case 'tile':case 'sector':return tile(q)
    default:return false
  }
  switch(q.op){
    case 'start':return seed(q.seed)&&natural(q.nonce)&&(q.point==null||point(q.point))
    case 'rally':return natural(q.nonce)&&natural(q.attempt)&&point(q.point)
    case 'survey':case 'panorama':return (q.op!=='survey'||seed(q.seed))&&point(q.origin)&&resolution(q.res)&&names(q.moved)
    case 'departures':return fixture(q.fixture)
    case 'board':return natural(q.nonce)&&fixture(q.trip)
    case 'tile':return tile(q)&&mode(q.mode)&&resolution(q.detail)&&(q.coarse===undefined||typeof q.coarse==='boolean')
    case 'near':return tile(q)&&mode(q.mode)
    case 'field':{
      const b=q.box
      return Array.isArray(b)&&b.length===4&&b.every(coordinate)&&b[0]<b[2]&&b[1]<b[3]&&
        b[2]-b[0]<=4096&&b[3]-b[1]<=4096
    }
    case 'route':{
      if(!point(q.a)||!point(q.b)||q.mode!==undefined&&!routes.has(q.mode))return false
      if(q.regional!==undefined&&typeof q.regional!=='boolean')return false
      if(q.upperRoads!==undefined)return q.mode==='drive'&&q.floors===undefined&&validUpperRoads(q.upperRoads)
      const f=q.floors
      if(f===undefined)return true
      return (q.mode==='walk'||q.mode==='wheelchair')&&record(f)&&level(f.startLevel)&&level(f.endLevel)&&
        Object.keys(f).every(k=>k==='startLevel'||k==='endLevel')
    }
    case 'airport':return point(q.p)&&(q.terminal===undefined||typeof q.terminal==='boolean')&&names(q.departed)
    case 'garage':return point(q.p)&&(q.excluded===undefined||Array.isArray(q.excluded)&&
      q.excluded.length<=128&&q.excluded.every(id=>word(id)&&id.length<=256))
    case 'gathering':return seed(q.seed)&&natural(q.nonce)&&natural(q.number)&&q.number<16
    case 'districts':return seed(q.seed)&&validDistrictStops(q.stops,q.seed)&&(q.foot===null||footPosition(q.foot))&&
      validDistrictBarriers(q.barriers)&&(!q.barriers?.length||validDistrictAccess(q.access,q.stops.planKey))
    case 'details':case 'classifieds':case 'directory':case 'commands':return point(q.p)
    case 'save':{
      // The full restore checks run in the game. Here check what the file
      // writer uses without importing the simulation into the generator.
      const s=q.progress
      return record(s)&&point(s.p)&&seed(s.seed)&&sameWorld(s.seed,s)&&
        (q.seed===undefined||s.seed===q.seed)&&natural(s.nonce)&&s.mode!==undefined&&mode(s.mode)&&
        Number.isFinite(s.health)&&s.health>0&&s.health<=100&&freeOfSessionState(s)
    }
    case 'open':return word(q.text)
    default:return false
  }
}

// A worker replies either with one result (which may be null) or one error.
// Only numeric timing samples can enter the main thread's bounded history.
export function validWorldReply(q){
  if(!record(q)||!natural(q.id))return false
  if(q.error!==undefined)return word(q.error)&&q.data===undefined&&q.cost===undefined
  if(!Object.hasOwn(q,'data')||q.data===undefined)return false
  const c=q.cost
  return c===undefined||Array.isArray(c)&&c.length===2&&Number.isFinite(c[0])&&Number.isFinite(c[1])&&c[0]>=0&&c[1]>=0
}

const indices=a=>(a instanceof Uint16Array||a instanceof Uint32Array)&&a.length%3===0
const blocks=(m,stride)=>m.blocks==null||m.blocks instanceof Float32Array&&m.blocks.length===Math.ceil(m.indices.length/stride)*6
const mesh=m=>record(m)&&m.data instanceof Float32Array&&m.data.length%STRIDE===0&&indices(m.indices)&&blocks(m,blockIndices)
const nonNegative=n=>Number.isFinite(n)&&n>=0
const roadSpan=(a,b)=>a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):Infinity
const roadKinds=new Set(['Road','Bridge','Tunnel','Slip road','Roundabout'])
const roadLabel=s=>word(s)&&s.length<=512
// Road instructions are indexed into this reply's trace. Reject a book
// from another mode, an out-of-order cue, or a length unrelated to the
// polyline before it can be projected onto the player's route.
function validRoadbook(task,d){
  const b=d.roadbook
  if(task.mode!=='drive'||!record(b)||!Array.isArray(b.steps)||b.steps.length>=d.p.length||
    ![d.metres,d.seconds,b.ascent,b.descent,b.measured].every(nonNegative))return false
  let metres=0,along=0,index=0
  for(const s of b.steps){
    if(!record(s)||!point(s.p)||!word(s.way)||!roadLabel(s.name)||!roadKinds.has(s.kind)||
      typeof s.reverse!=='boolean'||s.from!==along||!nonNegative(s.to)||s.to<=s.from||
      !nonNegative(s.metres)||s.metres+.001<s.to-s.from||
      s.sign!==undefined&&!roadLabel(s.sign)||s.speed!==undefined&&!(nonNegative(s.speed)&&s.speed>0)||
      s.lanes!==undefined&&!(natural(s.lanes)&&s.lanes>0)||s.level!==undefined&&!Number.isFinite(s.level)||
      [s.oneWay,s.local,s.toll].some(v=>v!==undefined&&typeof v!=='boolean')||
      [s.up,s.down].some(v=>v!==undefined&&!nonNegative(v)))return false
    // A snap within 0.1 mm of a junction has no signed approach.
    if(roadSpan(s.p,d.p[index])>.000101)return false
    do{
      const p=d.p[index],q=d.p[++index]
      along+=roadSpan(p,q)
    }while(along<s.to-1e-5)
    if(Math.abs(along-s.to)>.00011)return false
    along=s.to
    metres+=s.metres
  }
  if(index===d.p.length-2&&roadSpan(d.p[index],d.p[index+1])<=.000101)index++
  return index===d.p.length-1&&b.measured<=along+.001&&Math.abs(metres-d.metres)<.001
}
const spawn=d=>record(d)&&point(d.p)&&point(d.centre)&&word(d.town)&&Number.isFinite(d.yaw)
const listFields=['rooms','doors','vehicles','fixtures','containers','spawns']
function validSector(d,{i,j},terrain){
  if(!record(d)||!tile({i,j})||d.key!==tileKey(i,j)||!Array.isArray(d.origin)||
    d.origin.length!==2||d.origin[0]!==i*SIZE||d.origin[1]!==j*SIZE||
    !(d.heights instanceof Float32Array)||d.heights.length!==(GRID+1)**2||
    !listFields.every(k=>Array.isArray(d[k])))return false
  if(!Array.isArray(d.solids)&&!(d.solids?.boxes instanceof Float64Array))return false
  if(d.shore!=null&&(!(d.shore instanceof Uint8Array)||d.shore.length!==SIZE*SIZE))return false
  return terrain||mesh(d.base)&&mesh(d.glass)&&(d.near==null||mesh(d.near))
}

// Check the reply against the original request, even when requests finish
// out of order. Buffer headers and lengths are enough here. Vertex data
// stays in the transfer buffer until upload.
export function validWorldResult(task,d,terrain=false){
  // Neither a coherent foreign tuple nor a correct outer envelope can
  // override the identity of the issued request or its nested result.
  if(task.generator!==undefined&&task.generator!==GENERATOR_ID)return false
  if((task.seed!==undefined||task.planKey!==undefined)&&!sameWorld(task.seed,task))return false
  if(record(d)){
    // Sector packets retain the numeric terrain noise seed (World.s).
    // Only their enclosing planKey carries the original world spelling.
    const noise=(task.op==='tile'||task.op==='sector')&&Number.isInteger(d.seed)
    const reported=noise?undefined:d.seed
    if(reported!==undefined&&task.seed!==undefined&&reported!==task.seed)return false
    if((reported!==undefined||d.planKey!==undefined||d.generator!==undefined)&&
       !sameWorld(reported===undefined?task.seed:reported,d))return false
  }
  switch(task.op){
    case 'start':return spawn(d)&&d.seed===task.seed&&
      (terrain&&d.seed===undefined&&d.planKey===undefined&&task.planKey===undefined||
       sameWorld(task.seed,task)&&sameWorld(d.seed,d))
    case 'rally':return spawn(d)
    case 'board':return terrain&&d===null||spawn(d)&&(!terrain||fixture(d.trip))
    case 'tile':case 'sector':return validSector(d,task,terrain)
    case 'near':return mesh(d)
    case 'survey':case 'panorama':
      return record(d)&&point(d.origin)&&d.position instanceof Float32Array&&d.position.length%3===0&&
        d.colour instanceof Uint8Array&&d.slope instanceof Int8Array&&d.colour.length===d.slope.length&&
        d.colour.length===d.position.length/3*4&&indices(d.indices)&&blocks(d,panoramaIndices)
    case 'departures':return record(d)&&Array.isArray(d.trips)&&d.trips.every(t=>
      fixture(t)&&(task.seed===undefined||t.boarding===undefined||record(t.boarding)&&sameWorld(task.seed,t.boarding)))
    case 'field':return Array.isArray(d)
    case 'route':return d===null||record(d)&&Array.isArray(d.p)&&d.p.every(point)&&
      (d.roadbook===undefined||validRoadbook(task,d))&&
      (task.upperRoads===undefined?d.upperRoads===undefined:matchesUpperRoads(task.upperRoads,d,task.a,task.b))
    case 'garage':case 'airport':return d===null||fixture(d)
    case 'gathering':return d===null||fixture(d)&&d.seed===task.seed&&natural(d.number)&&d.number<16&&
      point(d.approach)&&Math.abs(Math.hypot(d.approach[0]-d.p[0],d.approach[1]-d.p[1])-1.39)<1e-6
    case 'districts':return d===null||districtReply(task,d)
    case 'commands':return Array.isArray(d)&&d.length<=12&&point(task.p)&&d.every(site=>
      fixture(site)&&word(site.name)&&site.name.length<=512&&site.p.every(n=>n%SIZE===0)&&roadSpan(site.p,task.p)<=80000)
    case 'classifieds':case 'directory':return Array.isArray(d)&&d.every(fixture)
    case 'details':return record(d)&&point(d.p)&&seed(d.seed)
    case 'save':return word(d)
    case 'open':return record(d)&&seed(d.seed)
    default:return false
  }
}
