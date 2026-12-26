import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {parse} from 'acorn'
import {compatible,formatMessage,phrase,placeholders,pseudoMessage} from '../src/message-format.js'
import {esc} from '../src/icons.js'
import {controlActions} from '../src/control-actions.js'
import {mapControls} from '../src/map-controls.js'
import {sourcePlan} from '../tools/text-sources.mjs'
import {textReview} from '../tools/text-review.mjs'
import {sourceCatalogue,inventory,makeEdition,checkEdition,pseudoPreview} from '../tools/text-catalogue.mjs'

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8').replaceAll('\r\n','\n')
const letters=text=>text.replace(/\{\w+\}/g,'').match(/\p{L}/gu)?.length||0

test('named values move intact, including a native name, user punctuation and repeated fields',()=>{
  const source='From {town} to {harbour}, {town} line'
  const values={town:'東京 – بيت $& {harbour}',harbour:'भागलपुर <b>'}
  const candidate='{harbour} via {town} ({town})'
  assert(compatible(source,candidate))
  assert.equal(phrase('route',source,values,{messages:{route:candidate}}),values.harbour+' via '+values.town+' ('+values.town+')')
  assert.equal(phrase('route',source,values),formatMessage(source,values))
  assert.throws(()=>formatMessage(source,{town:'Rye'}),/Missing message value harbour/)
  assert.throws(()=>formatMessage('{constructor}',{}),/Missing message value/)
  assert.throws(()=>placeholders('{town} / {bad-name}'),/Invalid message/)
  const inherited={messages:Object.create({route:candidate})}
  assert.equal(phrase('route',source,values,inherited),formatMessage(source,values))
  for(const bad of [null,0,{},'', ' ', '{town} {harbour}','{town}{town}{port}','{town} {{{harbour}}} {town}',
    '<b>'+candidate+'</b>','\u202e'+candidate]){
    assert(!compatible(source,bad))
    assert.equal(phrase('route',source,values,{messages:{route:bad}}),formatMessage(source,values))
  }
})

test('pseudo text expands authored letters, reverses fields and leaves the values alone',()=>{
  const original='From {where} via {bridge} to {end} · 88.4 FM'
  const pseudo=pseudoMessage(original)
  assert.deepEqual(placeholders(pseudo),['end','bridge','where'])
  assert.equal(letters(pseudo),letters(original)+Math.ceil(letters(original)*.4))
  assert.match(pseudo,/88\.4/)
  assert.match(pseudo,/^⟦.*⟧$/u)
  assert(!pseudo.includes('From'))
  assert.equal(formatMessage(pseudo,{where:'Halcyon',bridge:'संगम',end:'Київ'}).match(/Halcyon|संगम|Київ/g).join('|'),'Київ|संगम|Halcyon')
})

test('nested templates preserve controls and attributes and evaluate expressions once in source order',()=>{
  const js=[
    'function link(){',
    ' const title="Do not change attribute keys"',
    ' return `<button data-do="go" title="Travel to ${esc(pick(1))}">From ${esc(pick(2))} to ${esc(pick(3))}</button>`',
    '}',
    'link()'
  ].join('\n')
  const plan=sourcePlan('src/example.js',js)
  const translated=Object.fromEntries(plan.rows.filter(x=>x.role==='markup'||x.role==='attribute').map(x=>[x.id,pseudoMessage(x.source)]))
  assert(plan.rows.every(row=>row.source!=='go'))
  const row=plan.rows.find(x=>x.role==='markup')
  assert.equal(row.scope,'link')
  assert.equal(row.line,3)
  assert.deepEqual(Object.keys(row.fields),['pick','pick2'])
  const calls=[]
  const html=runInNewContext(plan.render(translated),{esc,pick:n=>{calls.push(n);return ['','"Rye"','A & B','東京'][n]}})
  assert.deepEqual(calls,[1,2,3])
  assert.match(html,/^<button data-do="go" title="⟦[^"]*&quot;Rye&quot;⟧">⟦.*東京.*A &amp; B⟧<\/button>$/)
  const shifted=sourcePlan('src/example.js','\n\n'+js).rows.find(r=>r.role==='markup')
  assert.equal(shifted.id,row.id)
  assert.equal(shifted.line,5)
})

test('markup, keyboard labels, native signs and CSS have separate contexts',()=>{
  const markup='<html lang="en">\n<button data-do="quit" aria-label="Exit here">Leave <kbd>Esc</kbd></button><script>never()</script></html>'
  const plan=sourcePlan('src/shell.html',markup)
  assert.deepEqual(plan.rows.map(x=>x.source),['Exit here','Leave'])
  assert(plan.rows.every(x=>x.line===2))
  const html=plan.render({[plan.rows[0].id]:'Quit "here" & now'})
  assert.match(html,/aria-label="Quit &quot;here&quot; &amp; now"/)
  assert(html.includes('<kbd>Esc</kbd>')&&html.includes('<script>never()</script>'))
  const css=sourcePlan('src/layout.css','a{content:"To the station"}')
  assert.equal(css.rows[0].role,'style')
  assert.equal(css.render({[css.rows[0].id]:'L\'entrée'}),'a{content:"L\\\'entrée"}')
  const native=sourcePlan('src/regional-signs.js',"const name='春到幸福家'")
  assert(native.protected&&!native.rows.length)
  assert.equal(native.render({}),"const name='春到幸福家'")
})

test('named extraction rejects dynamic IDs, ambiguous dictionaries, inconsistent fields and collisions',()=>{
  const make=s=>sourcePlan('src/demo.js',s)
  for(const js of [
    "phrase(key,'Start')","phrase('a.test',text)","phrase('a.test','{time}',fields)",
    "phrase('a.test','{time}',{day})","phrase('a.test','{time}',{time,day})",
    "phrase('a.test','{day}',{...data})","phrase('a.test','{day}',{day:[1],day:[2]})"
  ])assert.throws(()=>make(js),/src\/demo.js/)
  const data=make("phrase('a.test','First');phrase('a.test','Second')")
  assert.throws(()=>inventory(new Map([['demo.js',data]])),/Conflicting sources/)
})

test('edition gate rejects missing, stale and extra entries, bad fields and untranslated lettering',()=>{
  const file='src/textures.js'
  const plan=sourcePlan(file,"function notice(c){c.fillText('READ THIS',0,0);phrase('travel.day','Day {day} at {place}',{day,place})}")
  const book=inventory(new Map([[file,plan]]),[{file:'assets/word.webp',sha256:'abc'}])
  const edition=makeEdition(book,'en-XA')
  assert.equal(checkEdition(book,edition),edition)
  assert.equal(book.art.length,1)
  const sign=book.art[0]
  const fail=(edit,why)=>{
    const copy=structuredClone(edition)
    edit(copy)
    assert.throws(()=>checkEdition(book,copy),why)
  }
  fail(e=>delete e.messages['travel.day'],/Missing text/)
  fail(e=>e.messages.unexpected='Text',/Unexpected text key/)
  fail(e=>e.messages['travel.day']='Day {day}',/Invalid text/)
  fail(e=>e.messages['travel.day']='Day {day} at {place}',/expanded text/)
  fail(e=>e.messages['travel.day']='<script>{place} {day}',/Invalid text/)
  fail(e=>e.messages[sign]='read this!',/Untranslated required artwork/)
  fail(e=>delete e.artwork['assets/word.webp'],/Missing or altered artwork/)
  fail(e=>e.artwork['assets/word.webp']='changed',/Missing or altered artwork/)
  fail(e=>e.revision='old',/Outdated text/)
  fail(e=>e.format='other',/Outdated text/)
  fail(e=>e.language='en',/Changed source language/)
})

test('guide prose, code fields and review data stay readable offline',()=>{
  const file='docs/Play.md'
  const text='# Travel\n\nSee [the map](../src/map.js). Paste '+String.fromCharCode(96)+'?capture=off'+String.fromCharCode(96)+'.'
  const book=inventory(new Map([[file,sourcePlan(file,text)]]))
  const entry=book.entries.find(e=>e.role==='article')
  assert(!entry.live)
  assert.equal(entry.source,'See the map. Paste {code1}.')
  assert.equal(entry.locations[0].fields.code1,'?capture=off')
  assert.equal(entry.locations[0].line,3)
  const expanded=makeEdition(book,'en-XA')
  entry.locations[0].fields.code1='</script> & <a>'
  const html=textReview(book,expanded)
  assert(!html.includes('</script> & <a>'))
  const embedded=JSON.parse(html.split('type="application/json">')[1].split('</script>')[0])
  assert.equal(embedded.find(e=>e.id===entry.id).locations[0].fields.code1,'</script> & <a>')
  assert(!html.includes('<script src='))
})

test('production catalogue, art coverage, controls, data links and every pseudo source parse together',async t=>{
  const {catalogue,plans}=sourceCatalogue()
  checkEdition(catalogue,makeEdition(catalogue))
  const {files,language}=pseudoPreview(plans,catalogue)
  const byId=new Map(catalogue.entries.map(row=>[row.id,row]))
  assert.equal(byId.size,catalogue.entries.length)
  assert(catalogue.art.length>=42)
  for(const key of ['map.keyboard','home.team','journal.byline','saves.number','guide.found','mode.horde','occupation.MED-01.role'])assert(byId.has(key),key)
  assert.deepEqual(byId.get('journal.byline').values,['day','time','place'])
  assert.deepEqual(byId.get('box.title').values,['n'])
  assert.deepEqual(byId.get('box.condition').values,['temp','warmth','energy','water'])
  assert(!catalogue.entries.some(e=>e.source.includes('Salt-1XQQGTC')||e.source==='春到幸福家'))
  for(const [file,text] of files){
    assert(!text.includes('\ue501'),file)
    if(file.endsWith('.js'))parse(text,{ecmaVersion:'latest',sourceType:'module'})
  }
  for(const file of ['src/field-addresses.js','src/district-visits.js','src/regional-signs.js','src/souq.js','src/stair-visits.js','src/venues/visits.js'])assert(!files.has(file))
  const path='docs/Zombie-outfits.json'
  const before=JSON.parse(read(path)),after=JSON.parse(files.get(path))
  for(const g of after.groups)for(const item of g.outfits)assert(item.role.includes('⟦'))
  const drops=data=>data.groups.map(g=>g.outfits.map(({id,loot,rare})=>({id,loot,rare})))
  assert.deepEqual(drops(after),drops(before))
  const actions=await import('data:text/javascript;base64,'+Buffer.from(files.get('src/control-actions.js')).toString('base64'))
  assert.deepEqual([...actions.controlActions.keys()],[...controlActions.keys()])
  for(const [id,entry] of actions.controlActions){
    const original=controlActions.get(id)
    assert.deepEqual(entry.shortcuts,original.shortcuts,id)
    assert.deepEqual(entry.contexts,original.contexts,id)
    assert(entry.name.includes('⟦'),id)
  }
  const old=globalThis.GAME_FILES
  t.after(()=>{if(old)globalThis.GAME_FILES=old;else delete globalThis.GAME_FILES})
  globalThis.GAME_FILES={language}
  assert.match(mapControls(),/id="mapKeys">⟦.*Delete.*Home.*Enter.*⟧/)
})
