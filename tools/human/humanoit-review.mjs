import assert from 'node:assert/strict'
import {zipSync,strToU8} from 'three/addons/libs/fflate.module.js'
import {reviewSession} from '../review-session.mjs'
import {decodeAppearance} from '../../Elsewhere/characters/appearance.js'

await reviewSession('humanoit',async({page,click,snap,record,dir,ready,pause,download})=>{
  console.log(dir)
  page.on('pageerror',e=>console.error(e.message.slice(0,250)))
  const find=selector=>page.locator(selector)
  const choose=key=>find('[data-sculpt="'+key+'"]').click()
  const edit=key=>find('[data-edit="'+key+'"]:visible').first().click()
  const zone=name=>find('[data-zone="'+name+'"]').click()
  const take=async name=>{
    await page.waitForTimeout(540)
    await snap(name)
  }
  const read=async()=>{
    await edit('code')
    const code=await find('#dnaCode').inputValue()
    await edit('code')
    return code
  }
  const change=async(id,text)=>{
    const field=find('[data-body-value="'+id+'"]')
    await field.fill(text)
    await field.press('Enter')
  }
  const infection=index=>find('[data-infection]').selectOption(String(index))
  const height=target=>page.waitForFunction(n=>Math.abs(parseFloat(document.querySelector('#standingHeight')?.textContent)-n)<.21,target)
  await click('new')
  await click('mode:survival')
  await page.fill('#seed','Halcyon')
  await find('#editBody').click()
  await page.waitForFunction(()=>document.querySelector('#standingHeight')?.textContent.includes('cm'))
  page.setDefaultTimeout(12000)
  await take('start')
  const original=await read()
  await choose('humanoit')
  assert.equal(await read(),original)
  await find('[data-figure="Runner"]').click()
  const runner=await read()
  assert.notEqual(runner,original)
  await change('height','177.5')
  await height(177.5)
  await take('survivor')
  const fittedHeight=find('[data-body-value="height"]')
  assert.ok(await fittedHeight.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
  const taller=await read()
  await change('height','230')
  assert.equal(await read(),taller)
  await edit('undo')
  assert.equal(await read(),runner)
  await edit('redo')
  assert.equal(await read(),taller)
  record('Build, fitted height, range validation, undo and redo')
  for(const group of ['Torso','Legs','Arms','Head']){
    await zone(group)
    const slider=find('[data-body]').first()
    await slider.press('ArrowRight')
    assert.notEqual(await read(),taller)
    await edit('undo')
    assert.equal(await read(),taller)
  }
  await zone('Body')
  await find('#sculptSearch').fill('calves')
  assert.equal(await find('[data-body]').count(),1)
  assert.equal(await find('[data-body]').getAttribute('data-body'),'calves')
  await find('#sculptSearch').fill('')
  const drag=find('[data-body="muscle"]')
  await drag.evaluate(el=>{
    for(const value of [66,81,47,69]){
      el.value=value
      el.dispatchEvent(new Event('input',{bubbles:true}))
    }
    el.dispatchEvent(new Event('change',{bubbles:true}))
  })
  assert.equal(await drag.inputValue(),'69')
  await edit('undo')
  assert.equal(await read(),taller)
  await choose('reset')
  assert.equal(await read(),original)
  await edit('undo')
  assert.equal(await read(),taller)
  await choose('Face')
  await zone('Eyes')
  await change('eyeTilt','26')
  const face=await read()
  assert.notEqual(face,taller)
  await take('portrait')
  for(let stage=1;stage<=6;stage++){
    await infection(stage)
    await page.waitForFunction(i=>document.querySelector('#dnaStage').selectedIndex===i,stage)
    if(stage===3)await take('infection-3')
  }
  await take('infected')
  assert.equal(await read(),face)
  await choose('Body')
  await take('zombie')
  await infection(0)
  await height(177.5)
  record('All five body regions, portrait landmarks and six non-persistent zombie previews')
  const project={version:3,engine:'momentum',targets:{height:181,fullness:-22,muscle:49,shoulders:38},
    head:{values:{eyeTilt:8,noseWidth:29}},detail:{age:45}}
  const upload=buffer=>find('[data-project-file]').setInputFiles({name:'example.humanoit',mimeType:'application/zip',buffer})
  const bytes=Buffer.from(zipSync({'project.json':strToU8(JSON.stringify(project))}))
  await upload(Buffer.from('bad input'))
  await find('.projectNote p').filter({hasText:'Could not read'}).waitFor()
  await find('[data-project="cancel"]').click()
  assert.equal(await read(),face)
  await upload(bytes)
  await find('[data-project="apply"]').waitFor()
  await take('transfer')
  await find('[data-project="apply"]').click()
  await height(181)
  const imported=await read()
  assert.notEqual(imported,face)
  assert.equal(decodeAppearance(imported.split('.').at(-1)).morphs.age,45)
  await edit('undo')
  assert.equal(await read(),face)
  await edit('redo')
  assert.equal(await read(),imported)
  record('Local ZIP settings applied as one edit with malformed input rejected')
  for(const [width,height] of [[390,844],[844,390],[1280,720]]){
    await page.setViewportSize({width,height})
    await take('layout-'+width)
    for(const area of ['Body','Face']){
      await choose(area)
      await find('.humanoitPanel').waitFor()
      const overflow=await page.evaluate(()=>[...document.querySelectorAll(
        '#sculptFields,.humanoitPanel,.buildChoices,.buildActions,.buildZones,.buildZones button,.buildRows,.buildHeading'
      )].filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className||el.textContent))
      record(area+' at '+width,{overflow})
      assert.deepEqual(overflow,[])
    }
  }
  await edit('done')
  await find('#editBody').click()
  assert.equal(await read(),imported)
  await edit('done')
  record('Done keeps the public survivor code')
  await click('begin')
  await ready()
  await take('survival')
  await pause()
  const save=JSON.parse(await download('export','survival.json')).world.progress
  assert.equal(save.mode,'survival')
  assert.equal(save.human,imported.split('.').at(-1))
  assert.equal(decodeAppearance(save.human).state.infection,-1)
  record('A Survival checkpoint preserves the fitted, healthy identity')
},{viewport:{width:1440,height:860}})
