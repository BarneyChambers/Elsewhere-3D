// Interrupt before an arrival is committed. All actors, records and files are
// synthetic, and the test controls only this fresh, offline browser context.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {reviewSession,delayReplies,delayed} from './review-session.mjs'

export async function reviewLoading({page,action,key,click,option,ready,pause,download,begin,record,snap}){
  const {counts,hold,release}=delayed(page)
  await click('settings')
  await option('mute').check()
  await option('quality').selectOption('0')
  await option('captureMouse').uncheck()
  await key('Escape')
  const checkpoint=async name=>{
    await pause()
    const save=JSON.parse(await download('export',name+'.json')).world.progress
    assert.equal(save.mode,'explore')
    return save
  }
  const home=async()=>{
    await click('home')
    await action('new').waitFor()
  }
  const resume=async()=>{
    await click('resume')
    await ready()
  }
  // Hold the generator reply so even fast hardware exposes the first
  // message. A targeted flight already has a destination.
  for(const id of ['barchan-dune','yardang']){
    await click('postcards')
    await click('surveyCard')
    await click('surveyCard:'+id)
    const destination=await page.locator('.tripCopy h3').textContent()
    await hold('start',()=>click('surveyFly:'+id))
    assert.equal(await page.locator('#loadDetail').textContent(),'Preparing a flight over '+destination+'…')
    await click('cancelLoad')
    await action('new').waitFor()
    await release()
  }
  record('Flights name each landmark before the first world reply')
  await begin()
  const original=await checkpoint('original')
  await home()

  // A completed start reply arrives only after the new game is cancelled.
  await click('new')
  await click('mode:explore')
  await page.fill('#seed','Cedar')
  await hold('start',()=>click('begin'))
  assert.equal(await page.locator('#loadName').innerText().then(s=>s.toLowerCase()),'cedar')
  await snap('finding')
  await click('cancelLoad')
  await action('new').waitFor()
  await release()
  await click('saves')
  await page.locator('.save-row').first().waitFor()
  assert.equal(await page.locator('.save-row').count(),1)
  assert.match(await page.locator('.save-row').innerText(),/Halcyon/i)
  await click('close')
  record('Stopping a new seed leaves the saved survivor alone')

  const active=await counts()
  await hold('tile',()=>click('continue'))
  assert.ok(await action('cancelLoad').isVisible())
  await snap('terrain')
  await key('Escape')
  await action('new').waitFor()
  await release()
  assert.ok((await counts()).closed>active.closed)
  await page.evaluate(()=>{window.sessionReview.armed='fail:start'})
  await click('continue')
  await action('retryStart').waitFor()
  assert.match(await page.locator('#panel [role=alert]').innerText(),/map generator/)
  await snap('start-failed')
  await click('retryStart')
  await ready()
  const reloaded=await checkpoint('reloaded')
  assert.equal(reloaded.nonce,original.nonce)
  assert.equal(reloaded.seed,original.seed)
  record('Stopping a sector batch releases its workers and local slot',await counts())
  await resume()

  const destination=async()=>{
    await key('n')
    await action('travel').waitFor()
    const frame=page.frameLocator('#atlas iframe')
    await frame.locator('#map[aria-busy=false]').waitFor({timeout:120000})
    const before=await page.locator('#where3d small').innerText()
    await frame.locator('#map').press('ArrowRight')
    await page.waitForFunction(before=>document.querySelector('#where3d small')?.innerText!==before,before)
    return page.locator('#where3d small').innerText()
  }
  const target=await destination()
  await hold('start',()=>click('travel'))
  await snap('travelling')
  await click('cancelLoad')
  await action('retryTravel').waitFor()
  assert.match(await page.locator('#panel h2').innerText(),/travel cancelled/i)
  await release()
  await resume()
  const cancelled=await checkpoint('cancelled')
  assert.equal(cancelled.nonce,original.nonce)
  assert.ok(Math.hypot(...cancelled.p.map((x,i)=>x-reloaded.p[i]))<1)
  record('Cancelled travel preserves the starting position')
  await resume()

  assert.equal(await destination(),target)
  await page.evaluate(()=>{window.sessionReview.armed='fail:start'})
  await click('travel')
  await action('retryTravel').waitFor()
  assert.match(await page.locator('#panel [role=alert]').innerText(),/map generator/)
  await snap('interrupted')
  await click('retryTravel')
  await ready()
  const arrived=await checkpoint('arrived')
  assert.equal(arrived.nonce,original.nonce)
  assert.equal(arrived.seed,original.seed)
  assert.ok(Math.hypot(...arrived.p.map((x,i)=>x-cancelled.p[i]))>20)
  await home()
  await click('continue')
  await ready()
  const saved=await checkpoint('saved')
  assert.ok(Math.hypot(...saved.p.map((x,i)=>x-arrived.p[i]))<1)
  record('Retrying the interrupted destination commits one resumable arrival')

  const status=page.locator('#saveStatus')
  assert.match(await status.innerText(),new RegExp('Run '+saved.nonce))
  const timestamp=await status.innerText()
  await resume()
  await page.evaluate(()=>{
    const put=Storage.prototype.setItem,tx=IDBDatabase.prototype.transaction
    Storage.prototype.setItem=function(key,...rest){
      if(key.startsWith('elsewhere-3d.local-run.'))throw new DOMException('Storage full','QuotaExceededError')
      return put.call(this,key,...rest)
    }
    IDBDatabase.prototype.transaction=function(keys,mode,...rest){
      if(mode==='readwrite'&&Array.isArray(keys)&&keys.includes('catalogue'))throw new DOMException('Unavailable','QuotaExceededError')
      return tx.call(this,keys,mode,...rest)
    }
    window.restoreCheckpoints=()=>{Storage.prototype.setItem=put;IDBDatabase.prototype.transaction=tx}
  })
  await key('Escape')
  await status.filter({hasText:'Save failed'}).waitFor()
  assert.ok((await status.innerText()).includes(timestamp.split(' · ').slice(1,3).join(' · ')))
  await click('home')
  await action('quit').waitFor()
  await snap('quota')
  const recovery=JSON.parse(await download('export','quota-recovery.json')).world.progress
  assert.equal(recovery.nonce,saved.nonce)
  await page.evaluate(()=>window.restoreCheckpoints())
  await home()
  await click('saves')
  assert.match(await page.locator('.save-row').innerText(),new RegExp('Run '+saved.nonce,'i'))
  record('Denied storage preserves the prior confirmation, supports export and retries in place')
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  await reviewSession('loading',reviewLoading,{init:delayReplies})
