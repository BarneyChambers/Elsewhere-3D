import assert from 'node:assert/strict'
import test from 'node:test'
import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'
import {items} from '../src/items.js'
import {range} from '../src/range.js'
import {pages,wiki} from '../tools/wiki.mjs'

test('the wiki connects both projects, every model, all item drops and eight rare occupations',()=>{
  const rows=pages(),group=name=>rows.filter(r=>r.group===name)
  assert.equal(group('Cars').length,range.length)
  assert.equal(group('Items').length,Object.keys(items).length)
  assert.equal(group('Infected').length,200)
  assert.equal(group('Infected').filter(r=>r.related.length===4).length,8)
  assert(group('Code paths').some(r=>r.subtitle==='Elsewhere'))
  assert(group('Code paths').some(r=>r.subtitle==='Elsewhere 3D'))
  assert(rows.find(r=>r.id==='car-0').facts.some(([,v])=>v==='35 UK mpg'))
  assert(rows.find(r=>r.id==='item-keeper').related.includes('role-SEA-10'))
  for(const r of rows)for(const l of r.links)assert.match(l.url,/^https:\/\/github.com\/BarneyChambers\/Elsewhere(-3D)?\//)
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
  nodes.search.value='unfindable98765';nodes.search.oninput()
  assert.match(nodes.entries.innerHTML,/No articles/)
  nodes.reset.onclick()
  assert.equal(nodes.matches.textContent,data.length+' articles')
  location.hash='#fuel-and-roadside-stops';events.hashchange()
  assert.match(nodes.article.innerHTML,/Survey-8d8afa50/)
})
