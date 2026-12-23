import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {playGlossary,searchGlossary,settingTerms,termHTML,modes} from '../src/play-glossary.js'
import {settingsContent} from '../src/panels.js'
import {controlGuide} from '../src/control-guide.js'
import {controlActions} from '../src/control-actions.js'
import {bindings,KeyBindings} from '../src/key-bindings.js'
import {editorContent} from '../src/key-editor.js'
import {esc} from '../src/icons.js'
import {ruleTerms} from '../src/world-rules.js'
import {qualityNames} from '../src/display-options.js'
import {items} from '../src/items.js'
import {postcards} from '../src/postcards.js'
import {MAX_INFECTED} from '../src/horde.js'
import {pages} from '../tools/wiki.mjs'

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const entries=(rows,kind)=>rows.filter(r=>r.kind===kind)
test('every action, setting, world rule, item and mode has a single named entry',()=>{
  const rows=playGlossary()
  assert.equal(new Set(rows.map(r=>r.kind+'/'+r.id)).size,rows.length)
  for(const r of rows){
    assert(r.name&&r.section,r.kind+' '+r.id)
    assert(!/\b(?:undefined|NaN)\b|\$\{/.test(termHTML(r)),r.id)
  }
  assert.equal(entries(rows,'Item').length,Object.keys(items).length)
  for(const row of entries(rows,'Item')){
    assert.equal(row.name,items[row.id].name)
    assert.equal(row.section,items[row.id].group)
  }
  assert.equal(entries(rows,'Mode').length,Object.keys(modes).length)
  for(const row of entries(rows,'Mode'))assert.deepEqual([row.name,row.note],modes[row.id].slice(0,2))
  assert.equal(entries(rows,'Setting').length,Object.keys(settingTerms()).length+ruleTerms.length)
  assert.equal(entries(rows,'Action').length,controlActions.size)
  for(const row of entries(rows,'Action')){
    assert.equal(row.name,controlActions.get(row.id).name)
    assert(row.shortcut)
  }
})

test('all menu switches use their glossary labels and every term leads back to a real control',()=>{
  const html=settingsContent({}),terms=settingTerms()
  const mapped=new Set()
  for(const [,label,field] of html.matchAll(/<label class="setting"><span>(.*?)<\/span>(.*?)<\/label>/g)){
    const id=field.match(/data-option="([^"]+)"/)?.[1]
    assert(terms[id],label)
    assert.equal(label,esc(terms[id].name))
    assert(!mapped.has(id),id)
    mapped.add(id)
  }
  assert.equal(mapped.size,html.split('data-option=').length-1)
  assert(html.includes(terms.keyboard.name))
  assert(editorContent({}).includes(terms.layout.name))
  assert.deepEqual([...mapped,'keyboard','layout'].sort(),Object.keys(terms).sort())
  for(const label of qualityNames)assert(html.includes('>'+label+'</option>'))
})

test('search finds names first, filters by category and preserves user and item text as text',()=>{
  const rows=playGlossary()
  assert.equal(searchGlossary(rows,'field glasses')[0].id,'binoculars')
  assert.equal(searchGlossary(rows,'  STÉADY  aim ','Action')[0].id,'steady')
  assert.equal(searchGlossary(rows,'toggle steady','Setting')[0].id,'toggleBreath')
  assert.equal(searchGlossary(rows,'horde','Mode')[0].id,'horde')
  assert.equal(searchGlossary(rows,'','Mode').length,3)
  for(const term of ['raider','steal car'])assert.equal(searchGlossary(rows,term,'Action')[0]?.id,'use')
  assert.equal(searchGlossary(rows,'impossiblezz').length,0)
  const escaped=termHTML({name:'<tag>',section:'<>',kind:'Item',note:'A & B',shortcut:'<short>'})
  assert(!escaped.includes('<tag>')&&!escaped.includes('<short>'))
  assert.match(escaped,/A &amp; B/)
})

test('the menu, current guide, postcard hints and glossary follow live changes and safe punctuation',t=>{
  t.after(()=>bindings.load())
  bindings.layout='fr'
  assert(bindings.assign('aim',0,'IntlBackslash').ok)
  assert(bindings.assign('use',0,'Numpad4').ok)
  assert(bindings.assign('map',0,'Numpad7').ok)
  assert.match(settingsContent({}),/Aim with &lt; or right mouse/)
  assert.match(controlGuide({}),/data-action="aim".*?&lt;<\/kbd>/)
  assert.match(postcards[0].hint,/Press Num 4 to get in/)
  assert(postcards.some(p=>p.hint.includes('Num 7')))
  assert(!postcards.some(p=>/\bundefined\b|\$\{/.test(p.hint)))
  const actions=entries(playGlossary(),'Action')
  assert.equal(actions.find(r=>r.id==='aim').shortcut,'<')
  assert.equal(actions.find(r=>r.id==='forward').shortcut,'Z')
  assert.equal(actions.find(r=>r.id==='map').shortcut,'Num 7')
  bindings.load()
  assert.match(postcards[0].hint,/Press E to get in/)
})

test('wiki control, setting and mode pages match the catalogue and stay on original keys',t=>{
  t.after(()=>bindings.load())
  bindings.layout='fr'
  const index=pages()
  for(const term of playGlossary({},new KeyBindings())){
    if(term.kind==='Item'){
      assert.equal(index.find(p=>p.id==='item-'+term.id).title,term.name)
      continue
    }
    const group=term.kind==='Mode'?'Modes':term.kind==='Action'?'Controls':'Settings'
    const page=index.find(p=>p.group===group&&(group==='Modes'||p.title===term.section))
    assert(page,term.section)
    const facts=new Map(page.facts)
    assert.equal(facts.get(term.name),[term.shortcut,term.note].filter(Boolean).join(' · '),term.name)
  }
})

test('published default keys still match the same actions in the README, play guide and wiki',()=>{
  const keyboard=new KeyBindings()
  const normal=s=>s.replace(/[\s*]/g,'').toLowerCase()
  const expected=[
    ['move and look',['forward','left','backward','right']],
    ['sprint,',['sprint','crouch']],['interact',['use']],
    ['attack',['attack']],['toggle first person',['sight','shoulderAim']],
    ['dodge',['dodge']],['shove',['shove']],
    ['local map',['map','atlas','inspect']]
  ]
  for(const file of ['README.md','docs/Play.md']){
    const source=read(file),rows=source.split('\n').filter(l=>l.startsWith('|'))
    assert(source.includes('Settings → Keyboard controls'),file)
    for(const [verb,ids] of expected){
      const keys=ids.map(id=>normal(keyboard.label(id,0,true)))
      assert(rows.some(row=>row.toLowerCase().includes(verb)&&keys.every(k=>normal(row.split('|')[1]).includes(k))),
        file+' · '+verb+' · '+keys.join(' '))
    }
  }
  const wiki=read('docs/Wiki.md')
  for(const [name] of Object.values(modes))assert(wiki.includes('**'+name+'**'),name)
  assert(wiki.includes('up to '+MAX_INFECTED+' infected'))
  assert(wiki.includes('Settings → Keyboard controls'))
  const movement=['forward','left','backward','right'].map(id=>keyboard.label(id)).join(' ')
  assert(wiki.includes('**'+movement+'**'))
})

test('authored button and prompt references resolve to a real command',()=>{
  assert(!read('src/shell.html').includes('Press M'))
  for(const file of ['hud','cycles/hud','cycles/book','inventory','weapon-room','map-controls','vitals',
    'motor-panel','motor-dash','minimap','garage-panel','panels','postcards','relay','world-rules','photo','aircraft-hud',
    'recovery','wildlife-panel','tapes-panel','formation-cards','game','field-log','camp-contact','contact','coop-menu',
    'journal-panel','exploration-cars','flight','trade-school','husbandry']){
    const source=read('src/'+file+'.js')
    for(const [,id] of source.matchAll(/\b(?:cap|keyName|keyText)\('([A-Za-z0-9]+)'\)/g))assert(controlActions.has(id),file+' · '+id)
    for(const line of source.split('\n')){
      if(line.trimStart().startsWith('//')||line.includes('g.padHints'))continue
      assert(!/<kbd>(?:Shift|Tab|[A-Z]|Space|Backquote|Backslash|End|Page Down)<\/kbd>|\b(?:[Pp]ress|[Hh]old|[Tt]ap) (?:[A-Z]|Shift|Tab)\b/.test(line),file+' · '+line.trim())
    }
  }
})

test('save and load queries expose the guide instructions in one disclosure without hiding item matches',()=>{
  const rows=playGlossary()
  for(const query of ['save','save game','SAVE   GAME']){
    const found=searchGlossary(rows,query)
    assert.equal(found[0].id,'backup')
    assert.match(termHTML(found[0]),/<summary>Back up a survivor<\/summary>.*Export save/)
    assert(found.some(row=>row.id==='restore'))
  }
  const [load]=searchGlossary(rows,'load file')
  assert.equal(load.id,'restore')
  assert.match(termHTML(load),/<summary>Restore a backup<\/summary>.*Load file.*Open as a copy/)
  assert.equal(searchGlossary(rows,'load file','Help')[0].id,'restore')
  assert(searchGlossary(rows,'save','Help').some(row=>row.id==='missing'))
  const items=searchGlossary(rows,'save','Item')
  assert(items.some(row=>row.name==='Bunched carrots'))
  assert(items.every(row=>row.kind==='Item'))
  const camera=searchGlossary(rows,'camera')
  assert.ok(camera.every(row=>row.kind!=='Help'))
  for(const id of ['camera','filmFlash','lens','motionMode','centre','flashMode','sensitivity','captionDirection'])
    assert.ok(camera.some(row=>row.id===id),id)
  assert.equal(searchGlossary(rows,'camera flash','Item')[0].id,'filmFlash')
})

test('save menu labels lead to the help topic that explains the selected action',()=>{
  const rows=playGlossary()
  const labels={
    launch:['Saved games','Save and quit','Continue'],
    backup:['Export','Export save'],
    restore:['Load file','Import','Import survivor','Open as a copy','Explore world only'],
    problems:['Progress not saved','Retry save','Leave without saving']
  }
  for(const [id,queries] of Object.entries(labels)){
    for(const query of queries){
      const [first]=searchGlossary(rows,query)
      assert.equal(first?.id,id,query)
      assert(termHTML(first).includes(query),query)
      assert.equal(searchGlossary(rows,query,'Help')[0]?.id,id,query)
    }
  }
  for(const q of ['  SAVE   AND QUIT ','saved game','how to save','saving']){
    assert.match(termHTML(searchGlossary(rows,q)[0]),/<summary>[^<]*save[^<]*<\/summary>.*Save and quit.*Continue.*Saved games/)
  }
  for(const q of ['load save','save file'])assert.equal(searchGlossary(rows,q)[0]?.id,'restore')
  assert.equal(searchGlossary(rows,'export latest save')[0]?.id,'backup')
})

test('common action names rank the matching shortcut first and follow assigned keys',()=>{
  const keys=new KeyBindings()
  assert(keys.assign('pack',0,'Numpad4').ok)
  const rows=playGlossary({},keys)
  for(const query of ['inventory','Backpack']){
    const [pack]=searchGlossary(rows,query)
    assert.equal(pack.id,'pack')
    assert.equal(pack.shortcut,'Num 4')
  }
  for(const query of ['run','sprint'])assert.equal(searchGlossary(rows,query)[0].id,'sprint')
  assert.equal(searchGlossary(rows,'inventory','Setting')[0].id,'interface')
  assert.equal(searchGlossary(rows,'run','Item')[0].name,'Runners')
})

test('a partial prefix keeps the short item name and a full word finds the crop and its seeds',()=>{
  const rows=playGlossary({})
  const first=query=>searchGlossary(rows,query,'Item')[0].name
  assert.equal(first('run'),'Runners')
  assert.equal(first('runner bean'),'Runner bean seeds')
  assert.equal(first('runner beans'),'Runner beans')
  assert.equal(first('runner bean s'),'Runner bean seeds')
  assert.equal(first('runners'),'Runners')
})
