import {boatTypes} from './boats/catalogue.js'
import {validDNA,validPublicHuman,readHumanWear} from './dna-format.mjs'

const seatCount=Math.max(...boatTypes.map(type=>type.seats))

export function validPeerHelm(data){
  if(data.helm===undefined&&data.helmSeat===undefined)return true
  return typeof data.helm==='string'&&data.helm.startsWith('boat/')&&data.helm.length>5&&data.helm.length<=512&&
    Number.isInteger(data.helmSeat)&&data.helmSeat>=0&&data.helmSeat<seatCount&&
    !data.car&&!data.passenger&&!data.vault&&!data.seat&&!data.rideBoard&&!data.dead&&!data.kit
}

// A role is a public seat identifier. Never include invitation or resume keys.
// Heavy or infrequent fields ride only the first pose or a change.
export function packPeer(v,previous,full){
  const meta=v.meta??{...v.dna&&{dna:v.dna},...v.human&&{human:v.human},
    name:v.name,outfit:v.outfit,appearance:v.appearance,wear:v.wear}
  const identity=v.identity??JSON.stringify(meta)
  const changed=previous.identity!==identity||full
  previous.identity=identity
  const flags=+v.dead+2*v.paused+4*v.crouch+8*v.air+16*v.focus
  const row=[v.role,v.epoch,v.p[0],v.p[1],v.y,v.yaw,v.speed,...v.velocity,v.camYaw,v.pitch,flags,
    v.immersion,v.vertical||0,v.kit||null,v.car,v.passenger,v.stagger||0,v.fist||null,v.evade||null,v.reach||null]
  const events=v.events?.filter(e=>e[0]>(previous.event||0))
  if(events?.length)previous.event=events.at(-1)[0]
  const action=v.helm?{helm:v.helm,helmSeat:v.helmSeat}:v.vault||v.seat||v.rideBoard
  if(changed||events?.length||action)row.push(events||null)
  if(changed||action)row.push(changed?meta:null)
  if(action)row.push(action)
  // Separate the visible condition from versioned face and clothing data.
  // A changed bruise must never cause a full identity retransmission.
  if(v.humanWear&&(changed||previous.humanWear!==v.humanWear))row[24]=v.humanWear
  previous.humanWear=v.humanWear
  return row
}
export function unpackPeer(row,seq,stamp,last){
  const [role,epoch,x,z,y,yaw,speed,vx,vz,camYaw,pitch,flags,immersion,vertical,kit,
    car,passenger,stagger,fist,evade,reach,events,meta,action]=row
  // A movement-only row can borrow a profile only from this seat on
  // this connection. A fresh baseline without a code restores the base rig.
  if(!meta&&(!last||last.role!==role||last.epoch!==epoch))return null
  if(meta?.dna!==undefined&&!validDNA(meta.dna))return null
  if(meta?.human!==undefined&&!validPublicHuman(meta.human))return null
  const profile=meta||last
  if(row[24]!==undefined&&(!profile.human||!readHumanWear(row[24])))return null
  const tag=row[24]??(!meta?last.humanWear:undefined)
  if(action&&(Object.hasOwn(action,'helm')||Object.hasOwn(action,'helmSeat'))&&
    (!Object.hasOwn(action,'helm')||!Object.hasOwn(action,'helmSeat')||Object.keys(action).length!==2))return null
  const data={role,epoch,seq,stamp,p:[x,z],y,yaw,speed,velocity:[vx,vz],camYaw,pitch,
    dead:!!(flags&1),paused:!!(flags&2),crouch:!!(flags&4),air:!!(flags&8),focus:!!(flags&16),
    immersion,vertical,kit,car,passenger,stagger,fist,evade,reach,events,name:profile.name,
    ...profile.dna&&{dna:profile.dna},outfit:profile.outfit,wear:profile.wear,appearance:profile.appearance,
    ...profile.human&&{human:profile.human},...tag&&{humanWear:tag},
    ...action&&(Object.hasOwn(action,'helm')?{helm:action.helm,helmSeat:action.helmSeat}:
      action.kind?{vault:action}:action.id?{rideBoard:action}:{seat:action})}
  return validPeerHelm(data)?data:null
}
