import assert from 'node:assert/strict'
import test from 'node:test'
import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'
import {items,recipes,skills} from '../src/items.js'
import {freshnessHours} from '../src/household.js'
import {range} from '../src/range.js'
import {sewAtTable} from '../src/wardrobe/pattern-book.js'
import {guideItems,outfitPieces,sourceGroups} from '../src/stock/guide.js'
import {offcuts} from '../src/wardrobe/offcuts.js'
import {stamp} from '../src/inventory-art.js'
import {pages,wiki} from '../tools/wiki.mjs'
import {inspection} from '../tools/wiki/inspection.mjs'
import {sample} from '../tools/wiki/models.js'
import {finishes} from '../tools/wiki/materials.js'
import {skeleton} from '../src/wardrobe/mesh-packet.js'
import {textiles} from '../src/wardrobe/textiles.js'
import {garments} from '../src/wardrobe/catalogue.js'
import {looseGeometry} from '../src/drop-models.js'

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
    assert.equal(facts.Workstation,recipe.bench?(sewAtTable(recipe)?'Sewing table or workbench':'Workbench'):recipe.fire?'Kitchen hob, hearth, lit campfire, steam hob or caravan stove':'None')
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
test('an offline article code opens through search, even from a different section',async()=>{
  const page=wikiReader('file:///Private%20Folder/Wiki.html?other=1#action-bar')
  const {nodes,location,events}=page
  await nodes.copy.onclick()
  assert.equal(page.copied(),'#action-bar')
  assert.equal(nodes.copyText.value,page.copied())
  assert.match(nodes.copyResult.textContent,/Wiki search box.*Enter/)
  location.hash='#first-steps'
  events.hashchange()
  nodes.group.value='Infected'
  nodes.search.value='  '+page.copied()+'  '
  nodes.search.oninput()
  assert.equal(nodes.group.value,'')
  assert.match(nodes.entries.innerHTML,/href="#action-bar"/)
  events.keydown({key:'Enter',target:nodes.search})
  assert.equal(location.hash,page.copied())
  events.hashchange()
  assert.match(nodes.article.innerHTML,/<h1>Action bar/)
})

test('web wiki shares only the article path and offers the exact code on clipboard refusal',async()=>{
  const hosted=wikiReader('https://example.invalid/Reference/Wiki.html?private=1#role-MED-10')
  await hosted.nodes.copy.onclick()
  assert.equal(hosted.copied(),'https://example.invalid/Reference/Wiki.html#role-MED-10')
  const blocked=wikiReader('file:///Private/Wiki.html#unlisted',true)
  const {nodes}=blocked
  await nodes.copy.onclick()
  assert.equal(blocked.copied(),undefined)
  assert.equal(nodes.copyText.value,'#first-steps')
  assert.equal(nodes.copyText.hidden,false)
  assert(nodes.copyText.selected)
  assert.match(nodes.copyResult.textContent,/copy the text.*Wiki search box/)
  assert.match(nodes.article.innerHTML,/aria-label="Article link or code".*translate="no".*readonly/)
})
test('a 3D code reopens the item and selected finishes without disclosing a local path or query',async()=>{
  const id='item-found_chefJacket'
  const code='#'+id+'/3d/indigoDye/checkPrint'
  const page=wikiReader('file:///Private%20Folder/Wiki.html?other=1#first-steps')
  const {nodes,location,events}=page
  nodes.search.value=code
  nodes.search.oninput()
  events.keydown({key:'Enter',target:nodes.search})
  assert.equal(location.hash,code)
  events.hashchange()
  const {preview,copyArticle,rows}=page.model()
  assert.deepEqual({...preview},{id,ink:'indigoDye',sheet:'checkPrint'})
  assert.deepEqual(Array.from(rows,r=>r.id),[id])
  await copyArticle(code.slice(1),true)
  assert.equal(page.copied(),code)
  assert.equal(nodes['model-field'].value,code)
  const hosted=wikiReader('https://example.invalid/wiki?private=1'+code)
  await hosted.model().copyArticle(code.slice(1),true)
  assert.equal(hosted.copied(),'https://example.invalid/wiki'+code)
  for(const bad of ['#unknown/3d','#first-steps/3d','#item-found_chefJacket/3d/unpaired','#constructor/3d']){
    assert.equal(wikiReader('file:///Wiki.html'+bad).model(),undefined,bad)
  }
})

function wikiReader(url,blocked=false){
  const nodes={},events={},location=new URL(url)
  const byId=id=>nodes[id]??={value:'',add(){},focus(){},select(){this.selected=true},querySelector(){},querySelectorAll(){return []}}
  const rows=['first-steps','action-bar','role-MED-10'].map(id=>({
    id,title:id==='action-bar'?'Action bar':id,body:['Article'],group:'Journal',links:[]
  }))
  const id='item-found_chefJacket'
  rows.push({id,title:'Chef’s jacket',body:['Uniform'],group:'Clothing',links:[]})
  byId('data').textContent=JSON.stringify({rows,generator:'test',art:{[id]:'background:none'}})
  byId('model-files').textContent='{}'
  let model
  byId('model').dispatchEvent=e=>{if(e.type==='inspect')model=e.detail}
  const document={getElementById:byId,addEventListener:(k,fn)=>events[k]=fn,activeElement:byId('copy')}
  let copied
  const navigator={clipboard:{async writeText(text){if(blocked)throw Error('Blocked');copied=text}}}
  runInNewContext(readFileSync(new URL('../tools/wiki/wiki.js',import.meta.url),'utf8'),{
    location,document,window:document,navigator,CustomEvent,matchMedia:()=>({matches:false}),Option:class{}
  })
  return {nodes,events,location,copied:()=>copied,model:()=>model}
}

test('the offline wiki loads its embedded index, searches all sections and follows deep links',()=>{
  const data=pages()
  const html=wiki(data)
  assert(!html.includes('WIKI_DATA')&&!html.includes('COVER_DATA')&&!html.includes('ARMORY_DATA'))
  assert(html.includes('--armory:url(data:image/webp;base64,'))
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
  assert.match(nodes.article.innerHTML,/Typical clothing/)
  assert.match(nodes.article.innerHTML,/href="#outfit-/)
  assert.equal(nodes.article.innerHTML.match(/>50%/g).length,1)
  nodes.group.value='Items';nodes.search.value='workbench electronic parts';nodes.search.oninput()
  assert.match(nodes.entries.innerHTML,/#item-cell/)
  location.hash='#item-cell';events.hashchange()
  assert.match(nodes.article.innerHTML,/2 × Electronic parts/)
  assert.match(nodes.article.innerHTML,/#item-wire/)
  nodes.group.value='';nodes.search.value='chef outfit';nodes.search.oninput()
  assert.match(nodes.entries.innerHTML,/^[^<]*<h2>Outfits<\/h2><a href="#outfit-19"/)
  location.hash='#outfit-19';events.hashchange()
  assert.match(nodes.article.innerHTML,/Wear together/)
  assert.match(nodes.article.innerHTML,/href="#item-found_chefJacket"/)
  location.hash='#item-found_chefJacket';events.hashchange()
  assert.match(nodes.article.innerHTML,/class="drawing"/)
  assert.match(nodes.article.innerHTML,/Restaurant kitchens, bakeries and butchers/)
  assert.match(nodes.article.innerHTML,/Sewing table or workbench/)
  assert.match(nodes.article.innerHTML,/Unpick one spare/)
  nodes.search.value='unfindable98765';nodes.search.oninput()
  assert.match(nodes.entries.innerHTML,/No articles/)
  nodes.reset.onclick()
  assert.equal(nodes.matches.textContent,data.length+' articles')
  location.hash='#fuel-and-roadside-stops';events.hashchange()
  assert.match(nodes.article.innerHTML,/Survey-8d8afa50/)
})

test('the illustrated index uses every public source, the issued pieces in each set and actual salvage amounts',()=>{
  const data=pages(),book=new Map(data.map(r=>[r.id,r]))
  const {art}=JSON.parse(wiki(data).match(/id="data">(.+?)<\/script>/s)[1])
  assert.equal(Object.keys(art).length,Object.keys(items).length)
  const seen=new Set()
  for(const row of guideItems()){
    const key='item-'+row.id,page=book.get(key),good=items[row.id]
    assert(art[key]&&stamp(row.id).includes('style="'+art[key]+'"'),key)
    assert(page.supplies.length,key)
    assert.deepEqual(page.supplies,sourceGroups(row).map(({label,list})=>[label,list]))
    for(const set of outfitPieces(row.id)){
      const look=book.get(page.related.find(k=>book.get(k).title===set.name+' outfit'))
      assert.equal(look.group,'Outfits')
      assert.deepEqual(look.groups[0][1],set.ids.map(id=>[id,1]))
      assert(look.related.includes(key))
      seen.add(look.id)
    }
    for(const bundle of [good.salvage,offcuts[row.id]])if(bundle){
      for(const [id,n] of Object.entries(bundle)){
        assert(page.groups.some(([,parts])=>parts.some(([part,qty])=>part===id&&qty===n)))
        assert(page.related.includes('item-'+id))
      }
    }
  }
  assert.equal(seen.size,119)
  const duties=data.filter(r=>r.group==='Infected')
  assert.equal(duties.length,200)
  for(const job of duties){
    const outfit=book.get(job.example)
    assert.equal(outfit.group,'Outfits')
    assert(outfit.related.includes(job.id))
    assert.deepEqual(job.groups[0][1].map(([id,chance])=>[chance,book.get('item-'+id).title]),job.facts)
  }
  assert.equal(book.get('role-KIT-01').example,'outfit-19')
  assert.deepEqual(book.get('item-comet').supplies,[['Equipment',['Reserve armouries at 32 m or deeper']]])
  assert.equal(Object.fromEntries(book.get('item-found_chefJacket').facts).Workstation,'Sewing table or workbench')
  assert(!book.get('infected-outfits-and-loot').body.join(' ').includes('one-in-four'))
})

test('wiki models reuse the game cuts, bind frame and shader inputs without loading a world',async()=>{
  const bundle=await inspection()
  const html=wiki(pages(),bundle)
  assert(!html.includes('<!--MODELS-->'))
  assert(!/<script[^>]+src=|<link[^>]+stylesheet/i.test(html))
  assert.match(html,/Inspect in 3D/)
  const markup=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
  const ids=Array.from(markup.matchAll(/\bid="(model[\w-]*)"/g),m=>m[1])
  assert.equal(ids.length,new Set(ids).size)
  assert.match(markup,/<template id="model-notices">[\s\S]*?three [\s\S]*?<\/template>/)
  assert.match(markup,/<div id="model-credits">/)
  for(const part of ['three ','earcut ','@fontsource/bebas-neue ','Characters and motion'])assert(bundle.includes(part),part)
  assert(!bundle.includes('data:model/gltf'))
  const files=JSON.parse(bundle.match(/id="model-files">(.+?)<\/script>/s)[1])
  for(const key of ['fabric','dermis'])assert.match(files[key],/^data:image\/webp;base64,/)
  const rig=skeleton(files.bind),material=finishes(files)
  for(const [id,attribute] of [['found_chefJacket','dye'],['comet','partData'],['fw100','partData'],['water','surfaceData']]){
    const geometry=looseGeometry(id,rig,sample(id))
    assert.ok(geometry.attributes[attribute],id)
    assert.ok(geometry.boundingBox.max.y>0)
    if(attribute==='partData'){
      const shadow=material(geometry).uniforms.shadowDepth.value
      assert.ok(shadow?.isDepthTexture&&shadow.compareFunction&&shadow.version>0,id)
    }
    geometry.dispose()
  }
  const script=bundle.match(/<script>(.+?)<\/script>/s)[1]
  let inspect
  const modal={addEventListener(type,listener){if(type==='inspect')inspect=listener}}
  runInNewContext(script,{document:{getElementById(id){assert.equal(id,'model');return modal}}})
  assert.equal(typeof inspect,'function')
})

test('wiki dyes change only eligible previews and leave the original catalogue intact',()=>{
  for(const id of Object.keys(items)){
    if(!textiles[id]?.printable){
      assert.equal(sample(id,'amberDye','checkPrint'),undefined,id)
      continue
    }
    const {color,pattern}=garments[textiles[id].cut]
    assert.deepEqual(sample(id),{color,pattern},id)
    assert.deepEqual(sample(id,'amberDye','checkPrint'),{color:0xdb7227,pattern:'check'},id)
    assert.deepEqual(sample(id,'','plaidPrint'),{color,pattern:'tartan'},id)
    assert.deepEqual(sample(id),{color,pattern},id)
  }
})
