import { launchReview } from '../Elsewhere/tools/check.cjs';
// Optional local browser checks use a fresh, offline profile and the packed
// file. Review code and its synthetic events never ship in the game.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

export async function reviewSession(name,run,{viewport={width:1280,height:720},init}={}){
  const {chromium}=createRequire(import.meta.url)('playwright')
  const dist=resolve('dist')
  const entry=join(dist,'Elsewhere 3D.html')
  const url=pathToFileURL(entry)
  url.searchParams.set('capture','off')
  const manifest=JSON.parse(await readFile(join(dist,'game-manifest.json'),'utf8'))
  const hash=createHash('sha256')
  for await(const chunk of createReadStream(entry))hash.update(chunk)
  assert.equal(hash.digest('hex'),manifest.sha256,'Rebuild the game and receipt together')
  const target=join(dist,'review')
  await mkdir(target,{recursive:true})
  const dir=await mkdtemp(join(target,name+'-'))
  const browser=await launchReview(chromium, {channel:process.env.ELSEWHERE_BROWSER||'chrome',headless:true})
  const started=performance.now()
  const report={
    build:manifest.build,source:manifest.source,atlas:manifest.atlas,generator:manifest.generator,
    sha256:manifest.sha256,browser:browser.version(),viewport,started:new Date().toISOString(),
    steps:[],errors:[],network:[],passed:false
  }
  const record=(step,values={})=>{
    const ms=Math.round(performance.now()-started)
    report.steps.push({step,ms,...values})
    console.log(step,ms)
  }
  try{
    const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport,acceptDownloads:true})
    const page=await context.newPage()
    page.setDefaultTimeout(60000)
    page.on('pageerror',e=>report.errors.push(e.message.slice(0,300)))
    page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text().slice(0,300))})
    context.on('request',r=>{if(/^https?:/.test(r.url()))report.network.push(new URL(r.url()).origin)})
    page.on('websocket',socket=>report.network.push(new URL(socket.url()).origin))
    // No system pointer capture, including a future regression in URL handling.
    await page.addInitScript(()=>{
      Object.defineProperty(Element.prototype,'requestPointerLock',{value:undefined})
    })
    if(init)await page.addInitScript(init)
    const action=id=>page.locator('[data-do="'+id+'"]:visible').first()
    const click=id=>action(id).click()
    const key=code=>page.keyboard.press(code)
    const option=id=>page.locator('[data-option="'+id+'"]')
    const snap=file=>page.screenshot({path:join(dir,file+'.png')})
    const ready=()=>page.locator('#hud:not([hidden])').waitFor({timeout:150000})
    const pause=async()=>{
      await key('Escape')
      await page.locator('#saveStatus').filter({hasText:'Saved on this device'}).waitFor()
    }
    const download=async(id,file)=>{
      const [job]=await Promise.all([page.waitForEvent('download'),click(id)])
      await job.saveAs(join(dir,file))
      return readFile(join(dir,file))
    }
    const begin=async(mode='explore',seed='#seed=Halcyon&x=0&y=0&z=16')=>{
      await click('new')
      await click('mode:'+mode)
      await page.fill('#seed',seed)
      await click('begin')
      await ready()
    }
    try{
      await page.goto(url.href,{timeout:150000})
      await action('new').waitFor()
      assert.equal(await page.locator('#home-footer b[title]').getAttribute('title'),manifest.build)
      await run({page,context,dir,url,manifest,record,action,click,key,option,snap,ready,pause,download,begin})
      assert.equal(await page.evaluate(()=>!!document.pointerLockElement),false)
      assert.deepEqual(report.network,[])
      assert.deepEqual(report.errors,[])
      report.passed=true
    }catch(e){
      await snap('failure').catch(()=>{})
      throw e
    }finally{
      await context.close()
    }
  }finally{
    await browser.close()
    await writeFile(join(dir,'report.json'),JSON.stringify(report,null,2)+'\n')
    console.log(dir,report.passed?'passed':'failed')
  }
}

// Intercept only the synthetic profile’s own messages and transactions.
export function delayReplies(){
  if(window!==top)return
  const review=window.sessionReview={armed:null,held:null,respond:null,created:0,closed:0}
  function hold(kind,respond){
    if(!kind||review.armed!==kind)return false
    review.armed=null
    review.held=kind
    review.respond=()=>{
      review.held=review.respond=null
      respond()
    }
    return true
  }
  const transaction=IDBDatabase.prototype.transaction
  IDBDatabase.prototype.transaction=function(...args){
    const tx=transaction.apply(this,args)
    if(tx.mode==='readonly')tx.addEventListener('complete',event=>{
      const next=tx.oncomplete
      if(next&&hold('catalogue',()=>next.call(tx,event)))event.stopImmediatePropagation()
    },true)
    return tx
  }
  const text=File.prototype.text
  File.prototype.text=async function(){
    const data=await text.call(this)
    if(review.armed==='file')await new Promise(resolve=>{
      if(!hold('file',resolve))resolve()
    })
    return data
  }
  window.Worker=class extends Worker{
    constructor(...args){
      super(...args)
      review.created++
      this.pending=new Map()
      this.addEventListener('message',event=>{
        const data=event.data,kind=this.pending.get(data?.id)
        if(!kind)return
        this.pending.delete(data.id)
        if(review.armed==='fail:'+kind){
          review.armed=null
          event.stopImmediatePropagation()
          data.data?.sheet?.close()
          this.dispatchEvent(new ErrorEvent('error',{message:'Interrupted '+kind,cancelable:true}))
          return
        }
        if(hold(kind,()=>this.dispatchEvent(new MessageEvent('message',{data}))))
          event.stopImmediatePropagation()
      },true)
    }
    postMessage(request,...rest){
      if(request?.op&&Number.isInteger(request.id))this.pending.set(request.id,request.op)
      return super.postMessage(request,...rest)
    }
    terminate(){
      this.pending.clear()
      if(!this.retired){this.retired=true;review.closed++}
      return super.terminate()
    }
  }
}

export function delayed(page){
  const counts=()=>page.evaluate(()=>{
    const {created,closed}=window.sessionReview
    return {created,closed}
  })
  const hold=async(kind,invoke)=>{
    await page.evaluate(kind=>{
      const review=window.sessionReview
      if(review.armed||review.held)throw Error('Another reply is already delayed')
      review.armed=kind
    },kind)
    await invoke()
    await page.waitForFunction(kind=>window.sessionReview.held===kind,kind,{timeout:35000})
  }
  const release=()=>page.evaluate(async()=>{
    window.sessionReview.respond()
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  })
  return {counts,hold,release}
}
