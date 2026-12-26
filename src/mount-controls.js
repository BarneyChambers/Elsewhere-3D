import {armedVehicle} from './mount-core.js'
import {gunnerSeat,mountSightMode,releaseMount} from './mount-aim.js'

function clearSeat(i){
  i.mountMouse=i.heavyButton=i.fireTap=i.heavyTap=i.mountLoad=i.mountCycle=false
  i.fireKey=i.heavyKey=false
  delete i.mountSeat
}

export function mountKey(g,i,id){
  const v=armedVehicle(g)
  if(!v)return
  if(i.mountSeat!==v.id)clearSeat(i)
  const s=gunnerSeat(g,v)
  i.mountSeat=v.id
  if(id==='mountSight'||id==='mountLock'||id==='mountZoom'){
    i.yoke.center()
    i.yoke.look=false
    if(id==='mountZoom'){
      mountSightMode(g,v,s,true)
      s.zoom=!s.zoom
    }else if(id==='mountLock'){
      releaseMount(g)
      i.mountCycle=s.sight&&s.auto&&s.target!=null
      mountSightMode(g,v,s,true)
      s.auto=true
      s.scan=s.offset=0
    }else{
      mountSightMode(g,v,s,!s.sight)
      if(!s.sight&&i.heavyButton===2)i.heavyButton=i.heavyTap=false
    }
  }else if(id==='mountLoad')i.mountLoad=true
  else if(id==='mountFire')i.fireKey=i.fireTap=true
  else if(id==='mountHeavy')i.heavyKey=i.heavyTap=true
}

export function mountButton(g,i,button){
  const v=armedVehicle(g)
  if(!v)return false
  if(i.mountSeat!==v.id)clearSeat(i)
  if(button===0)i.mountMouse=i.fireTap=true
  else if(button===1||button===2&&g.gunner?.sight){
    i.heavyButton=button===1?4:2
    i.heavyTap=true
  }else return false
  i.mountSeat=v.id
  return true
}

export function freeMount(g){
  const s=g.gunner
  if(!s?.sight)return
  releaseMount(g)
  s.auto=false
  s.track=s.target=null
  s.offset=0
}

export function readMount(g,i,down){
  const v=armedVehicle(g)
  if(!v||i.mountSeat!==v.id){
    if(i.mountSeat!=null)clearSeat(i)
    i.mountFire=i.mountHeavy=false
  }else{
    if(!g.gunner?.sight&&i.heavyButton===2)i.heavyButton=i.heavyTap=false
    i.fireKey=i.fireKey&&down('Enter')
    i.heavyKey=i.heavyKey&&down('Backslash')
    i.mountFire=!!(i.fireTap||i.mountMouse||i.fireKey)
    i.mountHeavy=!!(i.heavyTap||i.heavyButton||i.heavyKey)
    i.fireTap=i.heavyTap=false
  }
  i.mountSight=!!(v&&g.gunner?.id===v.id&&g.gunner.sight)
  i.mountAuto=i.mountSight&&g.gunner.auto
  if(i.mountSight){
    i.looking=true
    i.yoke.center()
    g.rearView=false
  }
}
