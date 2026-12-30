import {tile,tileKey,SIZE,dist2} from './geo.js'
import {loadRing,sectorWorkers,SectorStream} from './sector-stream.js'
import {loadProblem} from './load-control.js'
import {loading,$} from './hud.js'
import {finishTrip} from './transit.js'
import {resumeJourney} from './itinerary.js'
import {leaveTrainTrip} from './train-trip.js'

export function startingSectors(p){
  const i=tile(p[0]),j=tile(p[1]),list=[]
  for(let x=i-1;x<=i+1;x++)for(let z=j-1;z<=j+1;z++)list.push([x,z])
  list.sort(([a,b],[x,z])=>dist2([a*SIZE,b*SIZE],p)-dist2([x*SIZE,z*SIZE],p))
  return list
}

export class TravelSaveError extends Error{
  constructor(){
    super('Local storage could not save the departure. Free some space or export a backup before travelling.')
  }
}

export function returnTicket(g){
  const [x,y]=g.trainTrip.checkpoint.p
  return {q:{seed:g.seed,x,y},platform:true}
}

export function releaseArrival(arrival){
  for(const packet of arrival?.prepared||[])packet?.sheet?.close()
}

// A local journey leaves the existing world playable until all nine
// destination sectors are ready. Retain only the worker packets, without
// allocating a second Game, renderer or extra worker pool. The dedicated
// server has its own accepted landing and continues to own travel costs.
export async function stageTravel(world,g,{q,to,platform,proceed},{
  signal,checkpoint,workers,detail,progress,create
}){
  if(signal){
    signal.throwIfAborted()
    if(checkpoint!=null&&!proceed){
      const saved=await checkpoint
      signal.throwIfAborted()
      if(!saved)throw new TravelSaveError()
    }
  }
  const start=to?await world.ask('board',{nonce:g.nonce,trip:to}):
    await world.ask('start',{seed:g.seed,point:[q.x,q.y],nonce:g.nonce})
  signal?.throwIfAborted()
  if(!start?.p||start.p.length!==2||!start.p.every(Number.isFinite))throw Error('No safe arrival point was found.')
  if(platform)start.landing=g.trainTrip.boardingY
  if(!signal)return {start}
  const arrival={start,prepared:[]}
  const ring=startingSectors(start.p)
  try{
    progress(start.town,.18,'Checking the arrival area…')
    await loadRing(world,g.seed,ring,detail,(packet,i)=>{
      arrival.prepared.push(packet)
      if(packet?.key!==tileKey(...ring[i]))throw Error('No safe arrival point. The map returned an incomplete neighbourhood.')
      progress(start.town,.18+.54*(i+1)/ring.length,'Preparing the destination…')
    },workers,create,g.mode,signal,g.nonce)
    signal.throwIfAborted()
    return arrival
  }catch(error){
    releaseArrival(arrival)
    throw error
  }
}

// Only a committed transfer may end the ride, pay its time and needs,
// retire the old scene or change the active itinerary.
export function commitTravel(app,{q,to,change,platform},{start}){
  const g=app.game,ride=g.trainTrip
  if(ride)leaveTrainTrip(g)
  if(to&&!finishTrip(g,to,start,ride?.boardingLevel))return false
  const marker=g.marker,route=g.route,plan=g.routePlan
  app.point=start.p.slice()
  app.view.reset()
  g.relocate(start,{passenger:ride?.passenger})
  if(to||platform)g.marker=marker
  if(platform){g.route=route;g.routePlan=plan}
  resumeJourney(g,change)
  if(to)g.town=start.town||to.name
  if(q?.airfield){
    start.airfield=q.airfield
    g.camYaw=g.yaw=q.airfield.yaw;g.pitch=.052;g.aim=null
  }
  return true
}

export async function moveTo(app,request,device=navigator){
  const g=app.game,world=app.world,{to}=request
  if(!g||app.loading)return
  const checkpoint=g.trainTrip||app.online?.dedicated?null:app.save()
  app.endSurvey()
  app.tileStream?.close()
  app.loading=true;app.playing=false;app.panelId=''
  app.atlas.hide()
  app.release()
  app.clearControls()
  $('hud').hidden=$('panel').hidden=true
  loading(to?.name||g.seed,.09,to?to.kind+' · '+to.minutes+' min':'Checking the destination…')
  const signal=app.online||g.benchmark?null:app.progress.begin('Cancel travel',app.pointer.foreground,error=>{
    // The primary worker may still own pending stream requests. Retire
    // that queue with it and start a fresh one over the unchanged world.
    world.disconnect(signal.reason)
    app.tileStream=new SectorStream(world,g)
    app.point=g.p.slice()
    app.loading=false;$('loading').hidden=true
    const storage=error instanceof TravelSaveError
    const message=storage?error.message:error?loadProblem(error,'destination'):''
    app.show('travelFailed',{request,storage,message})
  })
  let arrival
  try{
    arrival=await stageTravel(world,g,request,{signal,checkpoint,progress:loading,
      detail:app.settings.quality===0?512:1024,workers:app.view.programsReady?sectorWorkers(device):1})
    if(signal&&app.graphicsLost)await app.graphics.wait(undefined,signal)
    if(signal?.aborted||app.game!==g||app.world!==world)return
    app.progress.finish(signal)
    if(!commitTravel(app,request,arrival)){
      app.loading=false;$('loading').hidden=true
      app.resume(false);$('hud').hidden=true
      return
    }
    app.data=null
    await app.populate(g,arrival.start,{travel:true,prepared:arrival.prepared})
  }catch(error){
    if(!signal?.aborted&&app.game===g&&app.world===world)app.error(error)
  }finally{releaseArrival(arrival)}
}
