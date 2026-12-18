import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {MAX_INFECTED} from './horde.js'

const ms=n=>Math.round(n*100)/100
const mean=list=>list.reduce((sum,x)=>sum+x,0)/list.length
const quality=['Performance','Balanced','High']

// The flag describes the interval following a submitted frame. Count each
// uninterrupted wait once. Unmoving frames with ground have no direction.
export function terrainSummary(frames){
  const ranges=[]
  let waits=0,wait=0,total=0,longest=0,waiting=false
  for(const frame of frames){
    if(Number.isFinite(frame.groundAheadM))ranges.push(frame.groundAheadM)
    if(frame.waitingForGround){
      if(!waiting)waits++
      wait+=frame.frameMs
      total+=frame.frameMs
      longest=Math.max(longest,wait)
    }else wait=0
    waiting=frame.waitingForGround
  }
  ranges.sort((a,b)=>a-b)
  return {samples:ranges.length,minMetres:ranges[0]??null,p05Metres:ranges[Math.floor(ranges.length*.05)]??null,
    waits,waitMs:ms(total),longestWaitMs:ms(longest)}
}

// Counts apply to one displayed frame. A static omitted sign can appear
// in many samples, so report peaks and affected frames separately.
export function sceneOmissions(view){
  const {fleet,crowd,scenery,debris,plumes,citizens}=view,shadows=fleet?.shadows
  let signs=0,directions=0
  if(view.tiles)for(const t of view.tiles.values()){
    signs+=t.d?.omittedSigns||0
    directions+=t.d?.omittedDirections||0
  }
  const samples={
    signs,directions,scenery:scenery?.omitted,nearScenery:scenery?.nearOmitted,missingModels:scenery?.unknownModels,
    vehicles:fleet?.omitted,nearVehicles:fleet?.nearOmitted,assembling:fleet?.deferred,trailers:fleet?.touring?.omitted,
    shadows:shadows?.omitted,shadowCells:shadows?.cellOmissions,
    pedestrians:citizens?.omitted,peers:citizens?.peersOmitted,infected:crowd?.omitted,nearInfected:crowd?.nearOmitted,
    poses:crowd?.live?.omitted,woundMarks:crowd?.wounds?.marks?.omitted,woundPieces:crowd?.wounds?.pieces?.omitted,
    debris:debris?.omitted,sites:debris?.skippedSites,valves:debris?.valvesOmitted,
    plumes:plumes?.omitted,outlets:plumes?.skippedOutlets,fragments:plumes?.skippedPieces
  }
  let out
  for(const key in samples)if(samples[key]>0)(out??={})[key]=samples[key]
  return out
}
function omissionPeaks(frames){
  const peaks={}
  for(const f of frames)if(f.omitted)for(const key in f.omitted){
    const bin=peaks[key]??={frames:0,peak:0}
    bin.frames++
    bin.peak=Math.max(bin.peak,f.omitted[key])
  }
  return peaks
}

function environment(view,profile){
  const gl=view.gl.getContext()
  let renderer='unavailable'
  try{
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    if(ext)renderer=gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)||renderer
  }catch{}
  const user=navigator.userAgent
  const browser=user.match(/(?:Firefox|Edg|Chrome|Version)\/[\d.]+/g)?.join(' ')||'unavailable'
  const platform=user.match(/Windows NT [\d.]+|Android [\d.]+|Mac OS X [\d_]+|Linux|CrOS/)?.[0]||'unavailable'
  return {profile,renderer,browser,platform,viewport:[innerWidth,innerHeight],pixelRatio:devicePixelRatio,
    resolution:view.canvas.dataset.resolution,quality:quality[view.quality],fov:view.settings.fov}
}

function graphicsStats(frames,probe,first){
  const samples=frames.map(f=>f.graphics).filter(Boolean)
  const span=key=>{
    const times=samples.map(s=>s[key]).filter(Number.isFinite).sort((a,b)=>a-b)
    return {count:times.length,p95Ms:times[Math.floor(times.length*.95)]??null}
  }
  return {...probe.summary(),first,samples:samples.length,gpu:span('gpuMs'),completion:span('completionMs')}
}

// Report concurrent work separately. CPU submission, GPU execution, worker
// requests and time to the next callback overlap and cannot be summed.
function breakdown(f){
  const main=f.simulationMs+f.drawMs+f.hudMs+f.streamingMs
  const work={simulation:f.simulationMs,submission:f.drawMs,hud:f.hudMs,streaming:f.streamingMs}
  return {atMs:f.atMs,frameMs:f.frameMs,largestCpuSection:Object.keys(work).sort((a,b)=>work[b]-work[a])[0],
    mainMs:ms(main),otherMs:ms(Math.max(0,f.frameMs-main)),workerReplies:f.workers?.length||0,
    gpuMs:f.graphics?.gpuMs??null,completionMs:f.graphics?.completionMs??null,waitingForGround:f.waitingForGround}
}

// Match work begun in one animation callback with the interval to the
// NEXT callback. The remaining interval includes scheduling and refresh
// waits. It is not an estimate of how long the GPU spent rendering.
export class PerformanceTrace{
  constructor(start,benchmark=false){
    this.t0=start
    this.benchmark=benchmark
    this.trial=globalThis.crypto?.randomUUID?.()
    this.frames=[]
    this.next=0
    this.flags=new Set()
  }
  flag(reason){this.flags.add(reason)}
  begin(t,world){
    const messages=world?.messages
    if(messages?.length){
      if(this.pending)this.pending.workers=messages.splice(0)
      else messages.length=0
    }
    if(this.pending){
      const interval=t-this.previous
      if(interval>0){
        this.pending.frameMs=ms(interval)
        if(interval>1000)this.flag('Long interruption')
        if(this.frames.length>=this.capacity){
          const old=this.frames[this.next]
          this.frames[this.next]=this.pending
          this.next=(this.next+1)%this.capacity
          this.spare=old
          if(this.benchmark)this.flag('Sample limit reached')
        }else this.frames.push(this.pending)
      }else this.flag('Invalid frame timestamp')
      this.pending=null
    }
    this.previous=t
    return t>=this.t0
  }
  get capacity(){return this.benchmark?12000:300}
  record(g,view,stream,simulation,draw,hud,streaming,input,graphics){
    const f=this.pending=this.spare||{}
    this.spare=null
    if(f.workers)delete f.workers
    const omitted=sceneOmissions(view)
    if(omitted)f.omitted=omitted
    else if(f.omitted)delete f.omitted
    if(graphics)f.graphics=graphics
    else if(f.graphics)delete f.graphics
    f.atMs=ms(this.previous-this.t0)
    f.activity=g.helm?'boating':g.pilot?(g.pilot.airborne?'flying':'taxi'):g.driving?'driving':g.flight?'noclip':g.trainTrip?'train':'foot'
    f.simulationMs=ms(simulation)
    f.drawMs=ms(draw)
    f.hudMs=ms(hud)
    f.streamingMs=ms(streaming)
    f.inputToDrawMs=input==null?null:ms(input)
    f.resolution=view.canvas.dataset.resolution
    f.quality=quality[view.quality]
    f.sectors=g.space.sectors.size
    const ahead=stream.readyDistance?.()
    if(ahead!=null)f.groundAheadM=ms(ahead)
    else delete f.groundAheadM
    f.generating=!!stream.pending
    f.waitingForGround=!!(g.waitingTerrain||g.pilot?.waiting||g.helm?.waiting||g.flight?.pending||g.trainTrip?.waiting)
    f.queued=stream.ready.length
    f.living=g.horde.count
    f.pursuing=g.horde.alerted||0
    f.submitted=view.crowd.submitted
    f.inFrustum=view.crowd.inFrustum
    f.drawCalls=view.gl.info.render.calls
    f.triangles=view.gl.info.render.triangles
    // These are subsets of the totals above, not estimates of GPU duration.
    f.sunTriangles=view.sunTriangles
    f.roomTriangles=view.roomTriangles
    f.mirrorPass=view.mirrorPass
    f.mirrorCalls=view.mirrorCalls
    f.mirrorTriangles=view.mirrorTriangles
    if(view.sectorBytes!=null){
      f.sectorBytes=view.sectorBytes
      f.maskBytes=view.maskBytes
      f.detailLate=view.detailLate
      f.detailPending=!!stream.pendingDetail
      f.activation=stream.activation!==this.lastActivation?stream.activation:undefined
      this.lastActivation=stream.activation
      f.qualityScale=view.scale
      f.geometries=view.gl.info.memory.geometries
      f.textures=view.gl.info.memory.textures
      f.programs=view.gl.info.programs.length
    }
  }
  report(g,metrics,probe,view){
    const frames=this.frames.slice(this.next).concat(this.frames.slice(0,this.next))
    const sorted=frames.slice().sort((a,b)=>a.frameMs-b.frameMs)
    const n=frames.length,durations=sorted.map(f=>f.frameMs)
    const elapsed=n?frames[n-1].atMs+frames[n-1].frameMs-frames[0].atMs:0
    const low=key=>n?Math.min(...frames.map(f=>f[key])):0
    if(this.benchmark){
      if(n<120||elapsed<19000)this.flag('Incomplete sample')
      if(n&&(frames[0].atMs>1000||elapsed>21000))this.flag('Interrupted run')
      if(frames.some(f=>f.resolution!==frames[0].resolution||f.quality!==frames[0].quality))this.flag('Render size or quality changed')
      if(this.manualLook||this.clicked)this.flag('Player input')
    }
    const flags=[...this.flags],minimum=low('living'),pursuit=low('pursuing')
    const interior=g.interiorTest
    const status=!this.benchmark?'Gameplay':flags.some(reason=>reason!=='Player input')?'Interrupted':
      flags.length?'Interactive':!interior&&(minimum<MAX_INFECTED||pursuit<MAX_INFECTED)?'Reduced load':'Unattended'
    const meanTime=n&&mean(durations),meanFPS=meanTime?Math.round(1000/meanTime):null
    const tail=n&&mean(durations.slice(-Math.ceil(n*.01)))
    const pacing={p99Ms:n?durations[Math.floor(n*.99)]:null,
      over33_3Ms:0,over50Ms:0,over100Ms:0,mirrorDrawn:0,mirrorCulled:0}
    for(const f of frames){
      if(f.frameMs>33.3)pacing.over33_3Ms++
      if(f.frameMs>50)pacing.over50Ms++
      if(f.frameMs>100)pacing.over100Ms++
      if(f.mirrorPass==='drawn')pacing.mirrorDrawn++
      if(f.mirrorPass==='culled')pacing.mirrorCulled++
    }
    // These callback sections can overlap worker and GPU execution.
    // Leave the time between callbacks explicitly unattributed.
    const p95=list=>n?ms(list.sort((a,b)=>a-b)[Math.floor(n*.95)]):null
    const main=frames.map(f=>f.simulationMs+f.drawMs+f.hudMs+f.streamingMs)
    const budgets={
      omissions:omissionPeaks(frames),
      terrain:terrainSummary(frames),
      unattributedP95:p95(frames.map((f,i)=>Math.max(0,f.frameMs-main[i]))),
      mainP95:p95(main),
      waitingForGround:frames.filter(f=>f.waitingForGround).length,
      lateDetailFrames:frames.filter(f=>f.detailLate).length,
      peakSectorBytes:n?Math.max(...frames.map(f=>f.sectorBytes||0)):0,
      peakMaskBytes:n?Math.max(...frames.map(f=>f.maskBytes||0)):0
    }
    const scene=interior?{
      'Reference room':interior.id,Fittings:interior.fittings,
      'Draw submission p95':n?p95(frames.map(f=>f.drawMs))+' ms':'—',
      'Waiting for ground':budgets.waitingForGround
    }:{
      'Living infected (min / peak)':minimum+' / '+(n?Math.max(...frames.map(f=>f.living)):0),
      'Minimum pursuing':pursuit,
      'Mean submitted / in frustum':n?Math.round(mean(frames.map(f=>f.submitted)))+' / '+Math.round(mean(frames.map(f=>f.inFrustum))):'—'
    }
    const details={
      ...scene,
      'Render size':frames[0]?.resolution||'—','Quality':frames[0]?.quality||'—',
      'Median frame':n?durations[Math.floor(n/2)]+' ms':'—','95th percentile':n?durations[Math.floor(n*.95)]+' ms':'—',
      'Mean simulation':n?ms(mean(frames.map(f=>f.simulationMs)))+' ms':'—',
      'Mean draw submission':n?ms(mean(frames.map(f=>f.drawMs)))+' ms':'—',
      'Frames':n,'Startup':ms(metrics.ready/1000)+' s','First draw':Math.round(metrics.first)+' ms'
    }
    const omissions=Object.entries(budgets.omissions)
    if(omissions.length)details['Peak omitted per frame']=omissions.map(([name,bin])=>name+' '+bin.peak).join(' · ')
    const graphics=probe?graphicsStats(frames,probe,metrics.firstGraphics):null
    if(graphics){
      details['GPU p95 · sampled']=graphics.gpu.count?graphics.gpu.p95Ms+' ms · '+graphics.gpu.count+' valid':'Unavailable'
      details['Completion observed p95']=graphics.completion.count?graphics.completion.p95Ms+' ms':'Unavailable'
    }
    const slowest=sorted.slice(-10).reverse()
    const provenance=view?{build:GAME_FILES.build,trial:this.trial,environment:environment(view,probe?'gpu':'ordinary')}:{}
    return {format:'elsewhere-timings/1',status,flags,mean:meanFPS,low:tail?Math.round(1000/tail):null,
      details,pacing,budgets,mode:g.mode,...(this.benchmark&&{seed:g.seed,nonce:g.nonce}),...(interior&&{interior}),
      generator:GENERATOR_ID,...provenance,...(graphics&&{graphics}),slowest,breakdown:slowest.map(breakdown),frames}
  }
}

export function exportTrace(report){
  const a=document.createElement('a')
  // Keep the previous top-level keys but never restamp a trial when the
  // window is resized or moved to another display after the results appear.
  const {viewport,pixelRatio,browser}=report.environment
  const data={...report,viewport,pixelRatio,browser:browser.match(/(?:Firefox|Edg|Chrome|Version)\/\d+/g)}
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
  a.download='Elsewhere-3D-timings.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
