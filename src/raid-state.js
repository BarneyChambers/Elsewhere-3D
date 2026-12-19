import {dist2,heading,sub} from './geo.js'
import {driverLook,raiderLook} from './raider-kit.js'
import {raiderReloadTime} from './raider-injury.js'

const house=/^raid\/[0-9a-z]{1,7}\/[0-9a-z]{1,7}$/
const driver=/^driver\/street\/[1-9]\d{0,14}$/
const member=/^raid\/[0-9a-z]{1,7}\/[0-9a-z]{1,7}\/[0-3]$/
const finite=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max
const point=p=>Array.isArray(p)&&p.length===2&&p.every(n=>finite(n,-(2**39),2**39))
const condition=hp=>finite(hp,1,128)
export const validMissing=mask=>Number.isInteger(mask)&&mask>=0&&mask<=15
// Two independent timelines can lose different limbs. Only a confirmed
// fatal hit can claim the last one and award a death and a bag.
export function mergeMask(current=0,incoming=0){
  const mask=current|incoming
  return mask===15?current:mask
}
const validId=(id,re)=>typeof id==='string'&&re.test(id)

// An older save contains just [id,hp]. Keep that shape for an ordinary
// injury. Evict the position and AI, but never regenerate a missing limb.
export function rememberScar(shared,id,hp,missing=0){
  shared.scars.set(id,Math.min(hp,shared.scars.get(id)??hp))
  if(missing){
    const parts=shared.lost??=new Map()
    parts.set(id,mergeMask(parts.get(id),missing))
  }
}
export function clearScar(shared,id){
  shared.scars.delete(id)
  shared.lost?.delete(id)
}
export function scarRows(shared){
  return Array.from(shared.scars,([id,hp])=>{
    const mask=shared.lost?.get(id)
    return mask?[id,hp,mask]:[id,hp]
  })
}

export function newGroup(id,p,y){
  return {id,p:p.slice(),y,phase:'idle',remaining:0,volley:0,members:[],think:0}
}
export function newMember(look,p,y,yaw){
  return {...look,p:p.slice(),post:p.slice(),y,yaw,hp:look.role==='leader'?124:90,
    state:look.role==='driver'?'flee':'guard',pitch:0,speed:0,travel:0,
    delay:0,stun:0,reload:0,shots:0,rounds:0}
}
export function postGuard(world,site,post,index){
  return newMember(raiderLook(world,site.id,index),post,site.y,heading(sub(site.p,post)))
}

// Store remaining durations. Dedicated seats can exchange a group despite
// having different local clocks. Render-only state and geometry stay local.
// The permanent killed table and the searchable bag own every death, even
// if the player saves during the fall or a sector leaves before it ends.
export function saveRaidState(shared){
  const groups=[]
  for(const {id,p,y,phase,remaining,volley,members,trail,unlatched} of shared.groups.values()){
    const living=[]
    for(const a of members)if(a.hp>0){
      const {id,p,y,post,yaw,hp,delay,stun,reload,shots,rounds}=a
      const row={id,p:p.slice(),y,post:post.slice(),yaw,hp,delay,stun,reload,shots,rounds}
      if(a.missing)row.missing=a.missing
      if(a.crouched)row.crouched=true
      living.push(row)
    }
    if(living.length){
      const group={id,p:p.slice(),y,phase,remaining,volley,members:living}
      if(unlatched)group.unlatched=true
      if(trail)group.trail={p:trail.p.slice(),y:trail.y,kind:trail.kind,age:trail.age}
      groups.push(group)
    }
  }
  if(groups.length||shared.scars.size)return {groups,scars:scarRows(shared)}
}

export function validRaidState(s){
  const r=s.raids
  if(s.mode!=='survival'||!Array.isArray(r?.groups)||r.groups.length>2048||!Array.isArray(r.scars))return false
  const groups=new Set(),ids=new Set()
  const dead=id=>s.killed&&Object.hasOwn(s.killed,id)
  for(const group of r.groups){
    const id=group?.id,flee=validId(id,driver)
    if(!flee&&!validId(id,house)||groups.has(id)||!point(group.p)||!finite(group.y,-1e5,1e5)||
      !(flee?group.phase==='flee':['idle','warn','hostile','investigate'].includes(group.phase))||
      !finite(group.remaining,0,flee?180:30)||!finite(group.volley,0,3)||
      !Array.isArray(group.members)||!group.members.length||group.members.length>(flee?1:4))return false
    const lead=group.trail
    if(group.phase==='investigate'&&!lead)return false
    if(group.unlatched!==undefined&&(flee||group.unlatched!==true))return false
    if(lead!==undefined&&(flee||group.phase==='idle'||!point(lead?.p)||dist2(lead.p,group.p)>48**2||
      !finite(lead.y,-1e5,1e5)||Math.abs(lead.y-group.y)>14||!finite(lead.age,0,60)||
      !['step','noise','lure','sight','impact','glimpse'].includes(lead.kind)))return false
    groups.add(id)
    for(const a of group.members){
      if(!a||(flee?a.id!==id:!validId(a.id,member)||a.id.slice(0,-2)!==id)||
        ids.has(a.id)||dead(a.id)||!condition(a.hp)||!point(a.p)||!point(a.post)||
        a.missing!==undefined&&(!validMissing(a.missing)||a.missing===15)||!finite(a.y,-1e5,1e5)||!finite(a.yaw,-1e6,1e6)||
        a.crouched!==undefined&&typeof a.crouched!=='boolean'||
        dist2(group.p,a.post)>12**2||dist2(a.p,group.p)>(flee?150:82)**2||
        !flee&&Math.abs(a.y-group.y)>24||!finite(a.stun,0,8)||!finite(a.delay,0,5)||
        !finite(a.reload,0,2)||!Number.isSafeInteger(a.shots)||a.shots<0||
        !Number.isInteger(a.rounds)||!finite(a.rounds,0,32))return false
      ids.add(a.id)
    }
  }
  for(const row of r.scars){
    if(!Array.isArray(row)||row.length!==2&&!(row.length===3&&validMissing(row[2])&&row[2]!==15)||!validId(row[0],member)||ids.has(row[0])||
      dead(row[0])||!condition(row[1]))return false
    ids.add(row[0])
  }
  return true
}

export function restoreRaidState(g,shared,saved){
  const {actors,groups,scars}=shared
  actors.clear();groups.clear();scars.clear();shared.lost?.clear()
  if(!saved)return
  for(const [id,hp,mask] of saved.scars)if(!Object.hasOwn(g.killed,id))rememberScar(shared,id,hp,mask)
  for(const raw of saved.groups){
    const {id,p,y,phase,remaining,volley}=raw
    const group=Object.assign(newGroup(id,p,y),{phase,remaining,volley,restored:true})
    if(raw.unlatched)group.unlatched=true
    if(raw.trail)group.trail={...raw.trail,p:raw.trail.p.slice(),open:true}
    if(phase==='hostile')group.attackAt=g.time
    for(const row of raw.members){
      if(Object.hasOwn(g.killed,row.id))continue
      const look=phase==='flee'?driverLook(g.seedInt,id.slice(7)):raiderLook(g.seedInt,id,Number(row.id.at(-1)))
      const a=newMember(look,row.p,row.y,row.yaw)
      const {hp,post,delay,stun,reload,shots,rounds}=row
      Object.assign(a,{hp,post:post.slice(),delay,stun,reload,shots,rounds})
      if(row.missing)a.missing=row.missing
      if(row.crouched)a.crouched=true
      if(reload){a.state='reload';a.reloadAt=g.time+reload-raiderReloadTime(a)}
      actors.set(a.id,a)
      group.members.push(a)
    }
    if(group.members.length)groups.set(id,group)
  }
}
