import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {MAX_SAVE_BYTES,MAX_CAMPAIGN_BYTES} from '../Elsewhere/src/saves.js'
import {helpHeading,helpPanel,helpTopics,helpVersion,issueBody,limitations,topicBody} from '../src/player-help.js'
import {controlActions} from '../src/control-actions.js'
import {playGlossary,searchGlossary,settingTerms,termHTML} from '../src/play-glossary.js'
import {qualityNames} from '../src/display-options.js'
import {editorContent} from '../src/key-editor.js'
import {playerGuide,verifyPlayerGuide} from '../tools/player-help.mjs'
import {pages} from '../tools/wiki.mjs'

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
const version=JSON.parse(read('package.json')).version
const release={version,label:'Offline · build A & B',build:'41'.repeat(32)}
const sheet=playerGuide(release),inside=helpPanel(release)
const topics=new Map(helpTopics.map(t=>[t.id,t]))

test('the offline sheet has one local launch and every topic is usable before scripts or graphics load',()=>{
  assert(!/<script\b|<link\b|\bsrc=|\burl\(|\bonclick=|https?:\/\//i.test(sheet))
  assert(sheet.includes('<html lang="en">'))
  const links=Array.from(sheet.matchAll(/\bhref="([^"]+)"/g),m=>m[1])
  assert.deepEqual(links.filter(h=>!h.startsWith('#')),['./Elsewhere%203D.html?capture=off'])
  const ids=Array.from(sheet.matchAll(/\bid="([^"]+)"/g),m=>m[1])
  assert.equal(new Set(ids).size,ids.length)
  for(const href of links.filter(h=>h.startsWith('#')))assert(ids.includes(href.slice(1)),href)
  assert(sheet.includes('Offline · build A &amp; B')&&sheet.includes(release.build))
  assert(inside.includes(helpHeading)&&inside.includes('Offline · build A &amp; B'))
  assert.equal(topics.size,helpTopics.length)
  for(const id of ['launch','buildings','places','controls','backup','restore','missing','graphics','problems']){
    const topic=topics.get(id)
    assert(topic&&topic.steps.length>=3,id)
    for(const html of [inside,sheet])assert(html.includes(topicBody(topic)),id)
  }
})

test('dated limitations and release verification are bound to the exact guide and game version',()=>{
  assert.equal(version,helpVersion)
  const notes=limitations[version]
  assert.equal(new Date(notes.reviewed).toISOString().slice(0,10),notes.reviewed)
  assert(sheet.includes(issueBody(version,true))&&inside.includes(issueBody(version)))
  assert(sheet.includes('Known limitations · '+version))
  for(const {name,text,topic} of notes.issues){
    assert(topics.has(topic)&&name&&text)
    assert(sheet.includes('href="#'+topic+'">'+topics.get(topic).title+'</a>'))
  }
  assert(sheet.includes(MAX_SAVE_BYTES/1048576+' MiB'))
  assert(sheet.includes(MAX_CAMPAIGN_BYTES/1048576+' MiB'))
  verifyPlayerGuide(release,sheet)
  assert.throws(()=>verifyPlayerGuide({...release,build:'other'},sheet),/does not match/)
  assert.throws(()=>verifyPlayerGuide(release,sheet.replace('Open as a copy','Continue')),/does not match/)
  assert.throws(()=>verifyPlayerGuide({...release,version:'unknown'},sheet),/Review known limitations/)
  assert(!issueBody('unknown').includes(notes.reviewed))
})

test('the player checklist uses real settings, menu choices and the backup download name',()=>{
  const terms=settingTerms()
  for(const id of ['captureMouse','textScale','hudScale','highContrast','motionMode','flashMode','captionMode','keyboard','layout','quality','adaptive','adaptiveEffects','fps'])
    assert(sheet.includes(terms[id].name),terms[id].name)
  assert(sheet.includes(qualityNames[0]))
  assert(sheet.includes(controlActions.get('forward').name))
  const keyboard=editorContent({})
  for(const name of ['Find a control','Reset all keys'])assert(keyboard.includes(name)&&sheet.includes(name),name)
  const menu=read('src/panels.js')
  for(const name of ['Start game','World seed or Elsewhere link','Field guide','Export save','Save and quit','Import survivor',
    'Open as a copy','Explore world only','Load file','Leave without saving','Save report','Retry save'])
    assert(menu.includes(name)&&sheet.includes(name),name)
  const saveMenu=read('src/save-menu.js')
  assert(saveMenu.includes('Saved on this device')&&sheet.includes('Saved on this device'))
  assert(read('src/saves.js').includes('Elsewhere-3D-backup-')&&sheet.includes('Elsewhere-3D-backup-'))
  assert(menu.includes('helpPanel()'))
})

test('field guide routes, work orders and replay controls are also available offline',()=>{
  for(const [key,words] of Object.entries({
    military:['Military areas','80 km','00 · COMMAND','Step-free','Return trips'],
    sets:['Kestrel gunship','Streak','Save and replay','Horde pace','Practice','Build up','Courier'],
    'return-ticket':['favour','The street answers','Two tickets home','Crew'],
    relief:['home pennant','Carry the dispatch','three-hour window','21st signature'],
    corners:['Gold corners','Map door','rubbing'],
    'first-light':['The last round','3.5 m','6 m','green brackets'],
    'work-order':['Twine','Work order','Other methods'],
    tracks:['Wildlife','Trades','128 m'],
    checkpoints:['Review earlier checkpoint','Replay start','New survivor']
  })){
    const body=topicBody(topics.get(key))
    assert(sheet.includes(body)&&inside.includes(body),key)
    for(const word of words)assert(body.includes(word),word)
  }
})

test('Nightfall instructions appear in the field guide and the offline launch sheet',()=>{
  const body=topicBody(topics.get('nightfall'))
  assert(sheet.includes(body)&&inside.includes(body))
  for(const phrase of ['Nightfall','75 seconds','16 Crowood Place','Door boards','Shift + F','24 metres',
    'one battery','one wire','one scrap metal','ten times','can still walk in'])
    assert(body.includes(phrase),phrase)
})

test('Survival help explains both starts and how to act before the warning or the theft window closes',()=>{
  const topic=topics.get('encounters')
  assert.ok(topic)
  const body=topicBody(topic)
  assert(sheet.includes(body)&&inside.includes(body))
  for(const phrase of ['Raider house','Getaway','KEEP OUT','back away','Noise lure','amber eye','crouch','torch off','shotgun','Search','hazard','driver’s door','Interact or board'])
    assert.ok(body.includes(phrase),phrase)
})

test('the offline wiki reuses the customer steps and links limitations back to affected topics',()=>{
  const rows=pages().filter(r=>r.group==='Player help')
  const index=new Map(rows.map(row=>[row.id,row]))
  assert.equal(index.size,helpTopics.length+1)
  for(const t of helpTopics){
    const row=index.get('help-'+t.id)
    assert.equal(row.title,t.title)
    assert(row.subtitle.includes(version))
    for(const step of t.steps)assert(row.body.some(line=>line.includes(step)),step)
    assert(row.related.includes('help-issues'))
  }
  const issues=index.get('help-issues')
  assert(issues.body[0].includes(limitations[version].reviewed))
  for(const item of limitations[version].issues)assert(issues.related.includes('help-'+item.topic))
})

test('the offline player guide explains solo launches, moorings, service and safe disembarkation',()=>{
  const t=topics.get('boats')
  assert.ok(t)
  const body=topicBody(t)
  for(const word of ['Boat Yard','sea trial','marina','Space','battery','ladder','Shift + V','passenger'])assert.ok(body.includes(word),word)
  assert.ok(sheet.includes(body))
})

test('the launch sheet and in-game glossary share the shortest paths from a find to an outfit, a meal or a night kit',()=>{
  const rows=playGlossary()
  const trips={
    loot:['loot tables','chef outfit','Search chances','Pocket odds','Who carries this?','Wear set'],
    fitting:['try on','full set','3D','Try on','Now','Track outfit','Escape'],
    sewing:['sewing machine','unpick','Sewing','Dye or print','Undo preview','Apply to one','Unpick one'],
    shopping:['shop route','night kit','Track shortages','Through dawn','Short walk','Take needed'],
    preserving:['food expiry','mixed dates','Use first','Preserve','Apple butter','Prunes','Stoneware jar']
  }
  for(const [id,[first,second,...words]] of Object.entries(trips)){
    const html=topicBody(topics.get(id))
    assert(sheet.includes(html)&&inside.includes(html),id)
    for(const word of words)assert(html.includes(word),word)
    for(const query of [first,second]){
      const row=searchGlossary(rows,query,'Help')[0]
      assert.equal(row.id,id,query)
      assert(termHTML(row).includes(html))
      assert(searchGlossary(rows,query).slice(0,3).some(r=>r.kind==='Help'&&r.id===id))
    }
  }
})
