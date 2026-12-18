// The lifetime probe uses cumulative counters. Subtract at phase boundaries
// so stalls during menus and backup validation stay separate from walking.
const counters=['frames','over50','over100','over250','longTasks','taskMs']
export function intervalTiming(before,after){
  return Object.fromEntries(counters.map(k=>{
    const delta=after[k]-before[k]
    if(!Number.isFinite(delta)||delta<0)throw Error('Invalid frame counter '+k)
    return [k,delta]
  }))
}

const sorted=arr=>arr.slice().sort((a,b)=>a-b)
const median=values=>{
  const a=sorted(values)
  return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2
}
function distribution(values){
  if(!values.length)return null
  const a=sorted(values)
  return {count:a.length,min:a[0],median:median(a),p95:a[Math.ceil(.95*a.length)-1],max:a.at(-1)}
}
function change(values){
  if(!values.length)return null
  const size=Math.max(1,Math.min(10,Math.floor(values.length/2)))
  return {first:values[0],last:values.at(-1),firstMedian:median(values.slice(0,size)),
    lastMedian:median(values.slice(-size)),group:size,...distribution(values)}
}

export function enduranceSummary(report){
  const {samples,elapsedMs,errors,network,saves}=report
  const menus=samples.filter(s=>s.phase==='menu').map(s=>s.usage)
  const phases={}
  for(const [i,row] of samples.entries()){
    if(!i)continue
    const delta=intervalTiming(samples[i-1].usage.timing,row.usage.timing)
    const group=phases[row.phase]??={visits:0,elapsedMs:0}
    group.visits++
    group.elapsedMs+=row.elapsedMs-samples[i-1].elapsedMs
    for(const key of counters)group[key]=(group[key]||0)+delta[key]
  }
  const resources=['heap','embedder','backing','dedicated','nodes','listeners','urls','workers','textures',
    'bitmaps','buffers','programs','framebuffers','renderbuffers']
  return {
    completed:report.completed,eightHours:elapsedMs>=8*3600000,elapsedMs,cycles:report.cycles,
    errors:errors.length,network:network.length,phases,
    workersAtMenu:Math.max(0,...menus.map(m=>Math.max(m.dedicated,m.workers.live))),
    peakGap:Math.max(0,...samples.map(s=>s.usage.timing.maxGap)),
    peakHeap:Math.max(0,...samples.map(s=>s.usage.heap)),
    checkpointMs:distribution(saves.map(s=>s.checkpointMs)),
    exportMs:distribution(saves.filter(s=>Number.isFinite(s.exportMs)).map(s=>s.exportMs)),
    ...Object.fromEntries(resources.map(k=>[k,change(menus.map(m=>m[k]?.live??m[k]))]))
  }
}
