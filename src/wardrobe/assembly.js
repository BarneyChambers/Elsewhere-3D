import {bindPose} from './mesh-packet.js'

// No backlog of stale actors. Walk the visible list in camera-priority
// order each tick and submit only to an idle lane. Each result belongs to
// the ticket returned to that caller, never to a recycled pose slot.
export class AssemblyPool{
  constructor(create,count){
    this.poses=new WeakMap()
    this.lanes=[]
    this.failed=false
    try{
      for(let i=0;i<count;i++){
        const worker=create()
        const lane={worker}
        this.lanes.push(lane)
        worker.onmessage=({data})=>{
          if(!lane.ticket)return
          clearTimeout(lane.timer)
          lane.ticket.result=data
          lane.ticket=null
        }
        worker.onerror=worker.onmessageerror=()=>this.stop()
      }
    }catch{this.stop()}
  }
  stop(){
    this.failed=true
    for(const lane of this.lanes){
      clearTimeout(lane.timer)
      lane.ticket=null
      lane.worker.terminate()
    }
    this.lanes.length=0
  }
  get available(){
    return this.lanes.some(lane=>!lane.ticket)
  }
  submit(sk,model,look,options){
    const lane=this.lanes.find(lane=>!lane.ticket)
    if(!lane)return null
    const ticket=lane.ticket={result:null}
    try{
      if(!this.poses.has(sk))this.poses.set(sk,bindPose(sk))
      const pose=this.poses.get(sk)
      const bind=lane.pose===pose?null:pose
      lane.pose=pose
      lane.timer=setTimeout(()=>this.stop(),10000)
      lane.worker.postMessage({bind,model,look,options})
      return ticket
    }catch{
      this.stop()
      return null
    }
  }
}

let pool
export function assemblyPool(){
  if(pool!==undefined)return pool
  pool=null
  if(typeof GAME_FILES==='undefined'||!GAME_FILES.tailor||typeof Worker==='undefined')return pool
  let url
  try{
    url=URL.createObjectURL(new Blob([GAME_FILES.tailor],{type:'application/javascript'}))
    pool=new AssemblyPool(()=>new Worker(url),navigator.hardwareConcurrency>=6?2:1)
  }catch{
    // Restricted file viewers may disallow blob workers. The same
    // bounded synchronous build path is available in that case.
    pool=null
  }finally{
    if(url)URL.revokeObjectURL(url)
  }
  return pool
}
