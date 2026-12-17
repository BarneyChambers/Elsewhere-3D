import assert from 'node:assert/strict'
import test from 'node:test'
import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'
import {items,recipes,skills} from '../src/items.js'
import {freshnessHours} from '../src/household.js'
import {range} from '../src/range.js'
import {pages,wiki} from '../tools/wiki.mjs'

test('the wiki connects both projects, every model, all item drops and eight rare occupations',()=>{
  const rows=pages(),group=name=>rows.filter(r=>r.group===name)
  assert.equal(group('Cars').length,range.length)
  assert.equal(group('Motorbikes').length,60)
  assert.equal(group('Bicycles').length,30)
  assert(rows.some(row=>row.id==='riding-bikes'))
  assert.match(Object.fromEntries(rows.find(r=>r.id==='bike-citybike').facts)['Build code'],/^EB1-citybike-/)
  assert.equal(group('Items').length,Object.keys(items).length)
  assert.equal(group('Infected').length,200)
  assert.equal(group('Infected').filter(r=>r.related.length===4).length,8)
  assert(group('Code paths').some(r=>r.subtitle==='Elsewhere'))
  assert(group('Code paths').some(r=>r.subtitle==='Elsewhere 3D'))
  assert(rows.find(r=>r.id==='car-0').facts.some(([,v])=>v==='35 UK mpg'))
  assert(rows.find(r=>r.id==='item-keeper').related.includes('role-SEA-10'))
  for(const r of rows)for(const l of r.links)assert.match(l.url,/^https:\/\/github.com\/BarneyChambers\/Elsewhere(-3D)?\//)
})
test('wiki recipes list actual costs, yields, skills, workstations and ingredient links in both directions',()=>{
  const byId=new Map(pages().map(page=>[page.id,page]))
  for(const recipe of recipes){
    const page=byId.get('item-'+recipe.id),facts=Object.fromEntries(page.facts)
    assert.equal(facts.Makes,recipe.n+' × '+items[recipe.id].name)
    assert.equal(facts['Skill practice'],skills[recipe.skill])
    assert.equal(facts.Workstation,recipe.bench?'Workbench':recipe.fire?'Kitchen hob, hearth, lit campfire, steam hob or caravan stove':'None')
    const costs=Object.entries(recipe.cost)
    assert.equal(facts['Ingredients per batch'].split(' · ').length,costs.length)
    for(const [id,n] of costs){
      const ingredient=byId.get('item-'+id)
      assert(facts['Ingredients per batch'].split(' · ').includes(n+' × '+ingredient.title))
      assert(page.related.includes(ingredient.id))
      assert(ingredient.related.includes(page.id))
    }
  }
  assert.equal(Object.fromEntries(byId.get('item-trailcakes').facts)['Ingredients per batch'],'2 × Wild berries · 1 × Dry oats')
  assert.equal(Object.fromEntries(byId.get('item-trailcakes').facts)['With Russet pear'],'1 × Russet pear · 1 × Dry oats')
  assert(byId.get('item-driedfish').related.includes('item-lemon'))
  assert(byId.get('item-lemon').related.includes('item-driedfish'))
  assert.equal(Object.fromEntries(byId.get('item-cell').facts).Workstation,'Workbench')
  assert.equal(Object.fromEntries(byId.get('item-pane').facts)['Lesson required'],'Glasswork')
  assert.match(Object.fromEntries(byId.get('item-thread').facts)['Rush twine'],/Rush braid/)
  assert.match(Object.fromEntries(byId.get('item-empty').facts)['Ingredients per batch'],/Fine sand/)
  assert(byId.get('item-rush').related.includes('workshop-lessons'))
  assert.equal(Object.fromEntries(byId.get('item-sandwich').facts).Workstation,'None')
})
test('wiki shelf lives agree with fresh stock, including constant power and preserved foods',()=>{
  const rows=pages(),game={clock:0,mode:'explore',fridges:{}}
  const facts=id=>Object.fromEntries(rows.find(r=>r.id==='item-'+id).facts)
  for(const item of Object.values(items))if(item.perish){
    const row=facts(item.id)
    assert.equal(row['Shelf life'],freshnessHours(game,null,item.perish)+' h from fresh')
    assert.equal(row['Continuously powered fridge'],freshnessHours(game,'fridge',item.perish)+' h from fresh')
  }
  assert.equal(facts('milk')['After use'],'Empty bottle')
  assert.equal(facts('spoiled')['Shelf life'],'Already spoiled')
  for(const id of ['orchard','trailcakes','driedfish','relish'])assert.equal(facts(id)['Shelf life'],'Does not spoil')
  assert.equal(facts('cell')['Shelf life'],undefined)
})
test('fieldwork log links the playable features to their implementation revision',()=>{
  const rows=pages().filter(r=>r.group==='Feature log'&&r.links.some(l=>l.url.endsWith('/commit/ef2322abdfaf3b2e9f1893774efa63553f16b1cf')))
  assert.equal(rows.length,12)
  assert.match(rows.find(r=>r.id==='feature-survival-settings').body[0],/Open roads.*doubles skill gains/)
})
test('the offline wiki loads its embedded index, searches all sections and follows deep links',()=>{
  const data=pages()
  const html=wiki(data)
  assert(!html.includes('WIKI_DATA')&&!html.includes('COVER_DATA'))
  assert(!/<script[^>]+src=|<link[^>]+stylesheet/i.test(html))
  const nodes={},events={}
  const byId=id=>nodes[id]??={value:'',add(){},focus(){},querySelector(){},querySelectorAll(){return []}}
  byId('data').textContent=html.match(/id="data">(.+?)<\/script>/s)[1]
  const location={hash:'#action-bar',protocol:'file:'}
  const document={getElementById:byId,addEventListener:(k,fn)=>events[k]=fn}
  runInNewContext(readFileSync(new URL('../tools/wiki/wiki.js',import.meta.url),'utf8'),{
    location,document,window:document,matchMedia:()=>({matches:false}),Option:class{}
  })
  assert.match(nodes.article.innerHTML,/<h1>Action bar/)
  assert.match(nodes.tracker.href,/Production%20Review/)
  nodes.group.value='Infected';nodes.search.value='flight doctor';nodes.search.oninput()
  assert.match(nodes.entries.innerHTML,/#role-MED-10/)
  assert(!nodes.entries.innerHTML.includes('href="#car-'))
  location.hash='#role-MED-10';events.hashchange()
  assert.match(nodes.article.innerHTML,/#item-skylark/)
  nodes.group.value='Items';nodes.search.value='workbench electronic parts';nodes.search.oninput()
  assert.match(nodes.entries.innerHTML,/#item-cell/)
  location.hash='#item-cell';events.hashchange()
  assert.match(nodes.article.innerHTML,/2 × Electronic parts/)
  assert.match(nodes.article.innerHTML,/#item-wire/)
  nodes.search.value='unfindable98765';nodes.search.oninput()
  assert.match(nodes.entries.innerHTML,/No articles/)
  nodes.reset.onclick()
  assert.equal(nodes.matches.textContent,data.length+' articles')
  location.hash='#fuel-and-roadside-stops';events.hashchange()
  assert.match(nodes.article.innerHTML,/Survey-8d8afa50/)
})
