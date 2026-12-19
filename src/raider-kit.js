import {hash,pick,random} from './geo.js'
import {attireCode} from './wardrobe/encounters.js'

// Stable across sector eviction, changing weather, death and a seat transfer.
// Pick the actual carried weapon once. Both the rig and the searchable bag
// use this identity, even when a third party finishes the fight.
const roles={
  leader:{name:'Raider chief',looks:[71,63],guns:['falcon','fw042','fw048','fw081']},
  sentry:{name:'Raider',looks:[65,66,67,68],guns:['courier','burst','warden','grouse','fw028','fw035']},
  medic:{name:'Raider medic',looks:[37],guns:['courier','fw005','fw011']},
  driver:{name:'Getaway driver',looks:[65,68,69],guns:['courier','fw008','fw005','burst']}
}
export const roleName=role=>roles[role].name
function look(world,id,role,group){
  const seed=hash(id,world),profile=roles[role]
  const attire=(attireCode(world,id)&~1023)|pick(profile.looks,seed,18)
  return {id,group,seed,attire,role,gun:pick(profile.guns,seed,29)}
}
export function raiderLook(world,group,index){
  const role=index===0?'leader':index===2?'medic':'sentry'
  return look(world,group+'/'+index,role,group)
}
export function driverLook(world,vehicleId){
  const id='driver/'+vehicleId
  return look(world,id,'driver',id)
}

export function raiderLoot({role,gun,seed}){
  const r=random(hash('belongings',seed))
  const bag={[gun]:1,ammo:role==='leader'?r.int(18,32):r.int(8,16)}
  if(role==='leader'){
    bag[r.pick(['vest','vest','ruck'])]=1
    bag[r.pick(['book','radio','grenade','service'])]=1
    bag.kit=1
  }else if(role==='medic'){
    bag.serum=1
    bag.kit=1
    bag.tablets=r.int(1,2)
  }else{
    bag.bandage=r.int(1,2)
    bag[role==='driver'?r.pick(['service','fuel']):r.pick(['lure','gloves','tape','cell','cargo'])]=1
  }
  bag[r.pick(['water','chocolate','beans','soda'])]=1
  return bag
}
