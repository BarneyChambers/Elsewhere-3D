// Check drag look against camera links from the actual packed game. The
// permission grant, denial and release paths stay in the Node state model.
import assert from 'node:assert/strict'
import {reviewSession} from './review-session.mjs'

await reviewSession('input',async({page,click,key,option,snap,begin,ready,pause,download,record})=>{
  const newGame=page.locator('#menu [data-do="new"]:focus-visible')
  await key('Tab')
  assert.ok(await newGame.isVisible())
  await key('Enter')
  assert.ok(await page.locator('#panel [data-do="close"]:focus').isVisible())
  await key('Escape')
  assert.ok(await newGame.isVisible())
  await key('Shift+Tab')
  assert.equal(await page.locator('#game:focus').count(),0)
  record('Tab reaches New game and Escape restores focus')

  await click('settings')
  await option('captureMouse').uncheck()
  await option('mute').check()
  await option('quality').selectOption('0')
  const hint=page.locator('#dragHint')
  await hint.scrollIntoViewIfNeeded()
  assert.match(await hint.innerText(),/drag on the scene/)
  await snap('drag-controls')
  await key('Escape')
  await begin()
  assert.ok(await page.locator('#game:focus').isVisible())
  await key('u')
  const camera=async()=>{
    await key('v')
    const link=await page.locator('#viewLink').inputValue()
    const fields=new URLSearchParams(link.slice(1))
    assert.equal(fields.get('seed'),'Halcyon')
    const reading={}
    for(const field of ['x','y','yaw','pitch']){
      assert.ok(fields.has(field))
      reading[field]=Number(fields.get(field))
      assert.ok(Number.isFinite(reading[field]))
    }
    await key('Escape')
    await ready()
    return reading
  }
  const initial=await camera()
  await page.mouse.move(560,310)
  await page.mouse.down()
  await page.mouse.move(665,345,{steps:3})
  await page.mouse.up()
  const manual=await camera()
  assert.notEqual(initial.yaw,manual.yaw)
  assert.notEqual(initial.pitch,manual.pitch)
  record('Drag changes both axes',{initial,manual})

  // The physical button is released outside the window. A move may be the
  // first event the page receives, with no corresponding mouseup.
  const press=()=>page.locator('#game').evaluate(canvas=>{
    canvas.dispatchEvent(new MouseEvent('mousedown',{button:0,buttons:1,bubbles:true}))
  })
  const move=buttons=>page.evaluate(buttons=>{
    window.dispatchEvent(new MouseEvent('mousemove',{buttons,movementX:96,movementY:60}))
  },buttons)
  const check=async label=>{
    const actual=await camera()
    assert.deepEqual(actual,manual,label)
    record(label,actual)
  }
  await press()
  await move(0)
  await check('No motion after a missed release')
  await press()
  await page.evaluate(()=>dispatchEvent(new MouseEvent('mouseout',{relatedTarget:null})))
  await move(1)
  await check('No queued drag on re-entry')
  await press()
  await page.locator('#game').dispatchEvent('pointercancel')
  await move(1)
  await check('Cancelled pointer')
  await press()
  await page.evaluate(()=>document.dispatchEvent(new Event('fullscreenchange')))
  await move(1)
  await check('Synthetic fullscreen change')
  await press()
  await pause()
  await click('resume')
  await ready()
  await move(1)
  await check('Pause and resume')
  await press()
  await page.evaluate(()=>dispatchEvent(new Event('blur')))
  await page.locator('#saveStatus').filter({hasText:'Saved on this device'}).waitFor()
  await page.evaluate(()=>dispatchEvent(new Event('focus')))
  await click('resume')
  await ready()
  await move(1)
  await check('Focus loss and return')
  await pause()
  const backup=JSON.parse(await download('export','survivor.json'))
  assert.equal(backup.world.progress.mode,'explore')
  record('Saved and exported after interruptions')
})
