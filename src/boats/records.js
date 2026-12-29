import {validDockInput,snapshotDockInput} from './dock-history.js'
import {boatIndex,validBoatOrder} from './catalogue.js'
import {makeBoat} from './motion.js'

const sites=new Set(['marina','harbour','fishing','mooring','pier','launch'])
const waters=new Set(['river','lake','sea'])
const bounds=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max
const point=p=>Array.isArray(p)&&p.length===2&&p.every(x=>bounds(x,-(2**39),2**39))
const fields=['v','spin','drift','fuel','hp','lights','first','crew','distance']
const rowFields=new Set(['id','order','p','y','yaw','site','water',...fields])

export function moor(row){
  row.v=row.spin=row.drift=0
  row.first=row.crew=false
}

// State shared by saved games and network checkpoints. Never trust
// imported hull geometry, transforms, propeller state or landing spots.
export function validFleet(s){
  if(!validDockInput(s))return false
  if(s.helmSeat!==undefined||s.helmView!==undefined||s.helmOrigin!==undefined)return false
  if(s.boats===undefined)return s.helm==null
  if(!Array.isArray(s.boats))return false
  const seen=new Set()
  for(const b of s.boats){
    if(!b||typeof b.id!=='string'||!b.id.startsWith('boat/')||b.id.length<6||b.id.length>512||
      seen.has(b.id)||!validBoatOrder(b.order)||!point(b.p)||!sites.has(b.site)||!waters.has(b.water))return false
    if(Object.keys(b).some(k=>!rowFields.has(k))||Object.keys(b.order).length!==3)return false
    seen.add(b.id)
    const type=boatIndex.get(b.order.key)
    if(!bounds(b.y,-20000,20000)||!bounds(b.yaw,-7,7)||!bounds(b.v,-5.69,type.speed)||
      !bounds(b.spin,-1.02,1.02)||!bounds(b.drift,-24,24)||!bounds(b.fuel,0,type.fuel)||
      !bounds(b.hp,0,100)||!bounds(b.distance,0,Number.MAX_SAFE_INTEGER)||
      ![b.first,b.lights,b.crew].every(v=>typeof v==='boolean'))return false
    if(b.id===s.helm){
      if(s.driving||s.pilot||s.flight||!point(s.p)||s.p[0]!==b.p[0]||s.p[1]!==b.p[1]||
        b.crew&&type.seats<2)return false
    }else if(b.crew||b.v||b.spin||b.drift)return false
  }
  return s.helm==null||seen.has(s.helm)
}

export function restoreBoats(g,s){
  g.boats=new Map()
  g.helm=null
  if(!s||!validFleet(s))return
  if(s.dockInput)g.dockInput=structuredClone(s.dockInput)
  if(!s.boats)return
  for(const item of s.boats){
    const b=makeBoat(item)
    for(const k of fields)b[k]=item[k]
    b.modified=true
    b.boarding=null
    g.boats.set(b.id,b)
    if(item.id===s.helm)g.helm=b
  }
}

export function boatSnapshot(g,s){
  snapshotDockInput(g,s)
  const boats=[]
  // A personal solo export owns at most the local pilot's helm. Other
  // vessels stay at their observed positions with no remote seat claims.
  const passenger=g.serverReplica&&g.helm&&g.helmSeat>0
  for(const b of g.boats.values())if(b.modified){
    const {key,stamp,scheme}=b.order
    const row={id:b.id,order:{key,stamp,scheme},p:b.p.slice(),y:b.waterY,yaw:b.yaw,site:b.site,water:b.kind}
    for(const k of fields)row[k]=b[k]
    if(g.serverReplica){
      if(b!==g.helm||passenger)moor(row)
      else row.first=!!(g.helmView??b.first)
    }
    boats.push(row)
  }
  if(boats.length)s.boats=boats
  if(passenger){
    const bank=g.bankForExport?.()??g.helmOrigin?.p
    if(!point(bank))throw Error('Passenger boarding point unavailable.')
    s.p=bank.slice()
  }else if(g.helm)s.helm=g.helm.id
}
