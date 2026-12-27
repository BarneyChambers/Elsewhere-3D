import {Worker,parentPort,workerData} from 'node:worker_threads'

// Register at the calling test file so Node records its path in JUnit.
// Each fixture has one renderTest. The worker loads that same module and
// measures the second half without registering another test. The parent
// checks coverage and uniqueness across both halves in original seed order.
export function renderTest(url,register,count,measure,verify){
  if(workerData?.render===url){
    parentPort.postMessage(measure(workerData.start,count))
    return
  }
  register(async t=>{
    if(process.env.ELSEWHERE_RENDER_WORKERS!=='2'||count<2){
      return verify(t,[measure(0,count)])
    }
    const start=Math.floor(count/2)
    const worker=new Worker(new URL(url),{workerData:{render:url,start}})
    try{
      const second=new Promise((resolve,reject)=>{
        worker.once('message',resolve)
        worker.once('error',reject)
        worker.once('exit',code=>reject(Error('Render worker exited without a result ('+code+')')))
      })
      const parts=await Promise.all([Promise.resolve().then(()=>measure(0,start)),second])
      return verify(t,parts)
    }finally{
      await worker.terminate()
    }
  })
}

export function combine(parts,{sets=[],lists=[],sums=[],maxima=[]}){
  const total={}
  for(const key of sets)total[key]=new Set(parts.flatMap(part=>[...part[key]]))
  for(const key of lists)total[key]=parts.flatMap(part=>part[key])
  for(const key of sums)total[key]=parts.reduce((sum,part)=>sum+part[key],0)
  for(const key of maxima)total[key]=Math.max(...parts.map(part=>part[key]))
  return total
}
