import {GRID,SIZE,tileKey} from './geo.js'
import {STRIDE} from './mesh.js'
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
const resolution=n=>n===undefined||natural(n)&&n<=2048
const tile=q=>sector(q.i)&&sector(q.j)
const level=n=>n===-1||n===0||n===1
const routes=new Set(['walk','drive','cycle','wheelchair','park','transit','stepTransit','parkTransit','stepParkTransit'])
const mode=m=>m===undefined||['survival','explore','horde'].includes(m)

// A worker may restart directly into any outstanding command with a seed.
// Validate before replacing the active world or allocating sector buffers.
// New optional metadata is ignored. Each operation names the values it uses.
export function validWorldRequest(q,terrain=false){
  if(!record(q)||!natural(q.id)||!word(q.op))return false
  if(q.seed!==undefined&&!seed(q.seed))return false
  if(terrain)switch(q.op){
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
      const f=q.floors
      if(f===undefined)return true
      return (q.mode==='walk'||q.mode==='wheelchair')&&record(f)&&level(f.startLevel)&&level(f.endLevel)&&
        Object.keys(f).every(k=>k==='startLevel'||k==='endLevel')
    }
    case 'airport':return point(q.p)&&(q.terminal===undefined||typeof q.terminal==='boolean')&&names(q.departed)
    case 'garage':case 'details':case 'classifieds':case 'directory':return point(q.p)
    case 'save':{
      // The full restore checks run in the game. Here check what the file
      // writer uses without importing the simulation into the generator.
      const s=q.progress
      return record(s)&&point(s.p)&&seed(s.seed)&&natural(s.nonce)&&s.mode!==undefined&&mode(s.mode)&&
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
const mesh=m=>record(m)&&m.data instanceof Float32Array&&m.data.length%STRIDE===0&&indices(m.indices)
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
  switch(task.op){
    case 'start':return spawn(d)&&d.seed===task.seed
    case 'rally':return spawn(d)
    case 'board':return terrain&&d===null||spawn(d)&&(!terrain||fixture(d.trip))
    case 'tile':case 'sector':return validSector(d,task,terrain)
    case 'near':return mesh(d)
    case 'survey':case 'panorama':
      return record(d)&&point(d.origin)&&d.position instanceof Float32Array&&d.position.length%3===0&&
        d.colour instanceof Uint8Array&&d.slope instanceof Int8Array&&d.colour.length===d.slope.length&&
        d.colour.length===d.position.length/3*4&&indices(d.indices)
    case 'departures':return record(d)&&Array.isArray(d.trips)&&d.trips.every(fixture)
    case 'field':return Array.isArray(d)
    case 'route':return d===null||record(d)&&Array.isArray(d.p)&&d.p.every(point)
    case 'garage':case 'airport':return d===null||fixture(d)
    case 'classifieds':case 'directory':return Array.isArray(d)&&d.every(fixture)
    case 'details':return record(d)&&point(d.p)&&seed(d.seed)
    case 'save':return word(d)
    case 'open':return record(d)&&seed(d.seed)
    default:return false
  }
}
