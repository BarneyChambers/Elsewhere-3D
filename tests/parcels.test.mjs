import test from 'node:test'
import assert from 'node:assert/strict'
import {addressNote,parcelContents,inJournal,parcelLeads} from '../src/stock/parcels.js'
import {includeParcel,journalPoint,markSearched,transcribe} from '../src/finds.js'
import {paperStories,storyCount,sendLetter,readLetter} from '../src/papers.js'
import {world} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'
import {findsPanel,matchingLetters,storyProgress} from '../src/journal-panel.js'
import {surfaceGoods} from '../src/stock/sources.js'
import {restricted} from '../src/local-stock.js'
import {businessLines,venueLines} from '../src/stock/specialties.js'
import {trades} from '../src/stock/fixtures.js'

const source={id:'front/stub',fitting:'counter',p:[0,0],room:'front'}
const shelf=(name,x,place,more={})=>({room:name,id:name+'/shelf',name,p:[x,0],kind:'parts',fitting:'shelf',place,...more})
const theatre=shelf('Picture House',68,'civic',{business:'cinema'})
const bar=shelf('Riverside',52,'pub')
const post=shelf('Station Road',48,'office',{business:'post_office'})
const home=shelf('Garden',59,'garden')
const unrelated=shelf('Six spanners',76,'hardware')
const mock=(...sites)=>({
  p:source.p,cache:{},seedInt:11,finds:[],day:1,date:'11:22',town:'High Street',
  space:{nearby:()=>sites,room:p=>p===theatre.p?{id:theatre.room,door:[66,1],name:theatre.name}:null},
  peekLoot(){assert.fail('previewed a sealed container')},
  log(){},message(){},sound(){}
})

test('a compatible pair beats one item, with postal and residential handoffs ahead of no address',()=>{
  const get=(...sites)=>addressNote(mock(...sites),source,'boxStub').target
  const choices=[unrelated,home,post,bar,theatre]
  const pair=get(...choices)
  assert.deepEqual(pair,{p:[66,1],name:theatre.name,id:theatre.id,goods:{soda:1,chocolate:1},via:'stock'})
  assert.deepEqual(get(...choices.reverse()),pair)
  const one=get(bar,post,home,unrelated)
  assert.equal(one.id,bar.id)
  assert.equal(one.via,'stock')
  assert.equal(get(post,home,unrelated).via,'mail')
  assert.equal(get(home,unrelated).via,'home')
  assert.equal(get(unrelated),undefined)
})

test('a shelf must be unsearched, publicly accessible and separate from the pickup room and mission cache',()=>{
  const g=mock(theatre,post)
  Object.defineProperty(g.cache,theatre.id,{get(){throw Error('read contents')}})
  assert.equal(addressNote(g,source,'boxStub').target.id,post.id)
  g.mission={cache:post.id}
  assert.equal(addressNote(g,source,'boxStub').target,undefined)
  for(const edit of [{p:[182.01,0]},{type:'stash'},{room:'front'},{id:source.id},{reserve:'east'},{metro:true},
    {issue:'police'},{storage:true},{pickup:'soda'},{stall:'books'},{fitting:'fridge'},{kind:'infected'}]){
    const a=mock({...theatre,...edit})
    const note=addressNote(a,source,'boxStub')
    assert.ok(note.title&&note.text)
    assert.equal(note.target,undefined,JSON.stringify(edit))
    assert.deepEqual(a.cache,{})
  }
  const taken=mock(theatre)
  taken.finds.push({title:'Already marked',target:{id:theatre.id}})
  assert.equal(addressNote(taken,source,'boxStub').target,undefined)
})

test('every story chooses a repeatable destination even when sectors load in a different order',()=>{
  const rows=Object.keys(trades).map((place,i)=>shelf('shop'+i,i+12,place))
  for(const field of ['business','venue'])for(const name of Object.keys(field==='business'?businessLines:venueLines)){
    rows.push(shelf(field+'/'+name,rows.length%115+30,'civic',{[field]:name}))
  }
  const first=mock(...rows),again=mock(...rows.toReversed())
  for(const [id,stories] of Object.entries(paperStories)){
    first.finds=[];again.finds=[]
    for(let i=0;i<stories.length;i++){
      const at={...source,id:'paper/'+i}
      const note=addressNote(first,at,id)
      assert.deepEqual(addressNote(again,at,id),note)
      assert.ok(!first.finds.some(n=>n.title===note.title))
      if(note.target){
        const site=rows.find(s=>s.id===note.target.id)
        const goods=Object.keys(note.target.goods)
        assert.ok(!goods.some(restricted))
        if(note.target.via==='stock')assert.ok(goods.some(k=>surfaceGoods(site).includes(k)))
      }
      first.finds.push(note);again.finds.push(note)
    }
  }
})

test('an unmodified old note stays collectible and a malformed parcel cannot mint different contents',()=>{
  const g=mock(theatre)
  transcribe(g,source,'boxStub')
  const note=g.finds[0]
  delete note.target.via
  const saved=structuredClone(note)
  assert.deepEqual(parcelContents(note),{soda:1,chocolate:1})
  assert.deepEqual(journalPoint(g,'n0'),[66,1])
  const base={apple:1}
  assert.deepEqual(includeParcel(g,theatre,base),{soda:1,chocolate:1,apple:1})
  assert.deepEqual(base,{apple:1})
  assert.ok(!note.found)
  for(const swap of [{comet:1,chocolate:1},{soda:1,chocolate:1,watch:1},{soda:10,chocolate:1},null]){
    note.target.goods=swap
    assert.equal(parcelContents(note),undefined)
    assert.equal(journalPoint(g,'n0'),null)
    assert.equal(includeParcel(g,theatre,base),base)
    markSearched(g,theatre)
    assert.ok(!note.found)
  }
  g.finds=[saved]
  markSearched(g,theatre)
  assert.ok(saved.found)
  assert.equal(includeParcel(g,theatre,base),base)
})

test('the journal distinguishes an ordinary shelf, a postal collection and a private message',()=>{
  for(const [site,copy] of [[post,/Held with the mail/],[home,/Left with the residents/],[unrelated,/address has faded/]]){
    const g=mock(site)
    transcribe(g,source,'boxStub')
    const page=findsPanel(g)
    assert.match(page,copy)
    assert.equal(page.includes('journalMap:n0'),site!==unrelated)
  }
})

test('all printed stories stay readable and payable beyond the old 48-entry cutoff',()=>{
  const g=world({testKit:false})
  const sites=Array.from({length:storyCount+4},(_,i)=>shelf('Recipient '+i,20+i,'garden'))
  g.space.get([0,0]).containers.push(...sites)
  const reads=Object.entries(paperStories).flatMap(([id,stories])=>stories.map(()=>id))
  assert.equal(reads.length,storyCount)
  for(const [i,id] of reads.entries())transcribe(g,{...source,id:'post/'+i},id)
  assert.ok(g.finds.length>48)
  assert.equal(new Set(g.finds.map(n=>n.title)).size,storyCount)
  assert.equal(new Set(g.finds.map(n=>n.target.id)).size,storyCount)
  const first=structuredClone(g.finds[0])
  const saved=validateSurvivor(structuredClone(g.snapshot()))
  const h=world({saved})
  assert.deepEqual(h.finds,g.finds)
  for(const [i,id] of reads.entries())transcribe(h,{...source,id:'duplicates/'+i},id)
  assert.deepEqual(h.finds,g.finds,'another copy must not erase a live lead')
  const target=sites.find(f=>f.id===first.target.id)
  const bag=h.peekLoot(target)
  for(const [id,n] of Object.entries(first.target.goods))assert.ok(bag[id]>=n)
  h.reveal(target)
  assert.ok(h.finds[0].found)
  h.space.get([0,0]).containers.push(...sites)
  transcribe(h,{...source,id:'new/post'},first.item)
  assert.equal(h.finds.at(-1).title,first.title)
  assert.notEqual(h.finds.at(-1).target.id,target.id)
  assert.equal(h.stats.archivedParcels,1)
  assert.equal(h.finds.length,storyCount)
  const record=structuredClone(h.snapshot())
  validateSurvivor(record)
  record.stats.archivedParcels=-1
  assert.throws(()=>validateSurvivor(record),/parcel statistics/)
})

test('a new copy can restore a faded address without clearing an open package or a finished one',()=>{
  const g=mock()
  transcribe(g,source,'boxStub')
  const old=g.finds[0]
  assert.ok(!old.target)
  g.space.nearby=()=>[theatre,home,post]
  transcribe(g,{...source,id:'second'},'boxStub')
  const other=structuredClone(g.finds[1])
  assert.ok(other.target)
  transcribe(g,{...source,id:'third'},'boxStub')
  assert.equal(g.finds.length,2)
  assert.deepEqual(g.finds[0],other)
  assert.equal(g.finds[1].title,old.title)
  assert.ok(g.finds[1].target)
  markSearched(g,[theatre,home,post].find(f=>f.id===other.target.id))
  g.space.nearby=()=>[]
  const previous=structuredClone(g.finds)
  transcribe(g,{...source,id:'fourth'},'boxStub')
  assert.deepEqual(g.finds,previous)
})

test('packet text is restored only for a matching story and preserves older wording',()=>{
  const g=mock(theatre)
  transcribe(g,source,'boxStub')
  const n=g.finds[0]
  const wire=value=>JSON.parse(JSON.stringify(value))
  assert.deepEqual(readLetter(wire(sendLetter(n))),n)
  const legacy={...n,text:'A different original message.'}
  assert.deepEqual(readLetter(wire(sendLetter(legacy))),legacy)
  const altered={...n,item:'diary'}
  assert.deepEqual(wire(sendLetter(altered)),altered)
  assert.equal(readLetter({item:'letter',title:'An unknown message'}).text,undefined)
})

test('search the item, quote, location or parcel contents while retaining the right map index',()=>{
  const g=mock(theatre)
  transcribe(g,source,'boxStub')
  const first=g.finds[0]
  first.where='Café Métro'
  first.target.name='湖北 影院'
  g.finds.push({...first,where:'Москва',source:'south',target:{...first.target,p:[25,0],name:'Дом кино',id:'south/shelf'}},
    {...first,where:'القطار',source:'third',target:undefined},{...first,source:'fourth',found:true})
  assert.deepEqual(matchingLetters(g,{filter:'open'}).indices,[1,0])
  assert.deepEqual(matchingLetters(g,{filter:'found'}).indices,[3])
  assert.deepEqual(matchingLetters(g,{filter:'faded'}).indices,[2])
  assert.deepEqual(matchingLetters(g,{query:'湖北 chocolate'}).indices,[3,0])
  assert.deepEqual(matchingLetters(g,{query:'القطار'}).indices,[2])
  assert.deepEqual(matchingLetters(g,{query:'москва кино'}).indices,[1])
  assert.deepEqual(matchingLetters(g,{query:'cafe metro projector'}).indices,[3,0])
  assert.equal(matchingLetters(g,{query:'cinema ticket stub'}).total,4)
  assert.equal(matchingLetters(g,{query:'orange soda'}).total,3)
  const html=findsPanel(g,null,{filter:'open',query:'москва'})
  assert.match(html,/journalMap:n1/)
  assert.ok(!html.includes('journalMap:n0'))
  assert.match(html,/findGoods:boxStub/)
  assert.match(html,/findGoods:chocolate/)
  assert.ok(!findsPanel(g,null,{query:'"><script>'}).includes('<script>'))
  assert.equal(storyProgress(g),'1 of '+storyCount+' stories')
  assert.ok(inJournal(g,'soda')&&inJournal(g,'boxStub')&&!inJournal(g,'comet'))
})

test('a paged journal lists each lead once and follows the paper selected in the pack',()=>{
  const g=mock(theatre,home)
  transcribe(g,source,'boxStub')
  for(const [i,id] of Object.keys(paperStories).entries())if(id!=='boxStub')transcribe(g,{...source,id:'post/'+i},id)
  const seen=[]
  for(let page=0;seen.length<g.finds.length;page++){
    const found=matchingLetters(g,{page})
    assert.equal(found.page,page)
    assert.ok(found.indices.length>0&&found.indices.length<=6)
    seen.push(...found.indices)
  }
  assert.deepEqual(seen,g.finds.map((n,i)=>i).reverse())
  assert.equal(matchingLetters(g,{page:900,filter:'open'}).page,0)
  assert.equal(matchingLetters(g,{},'boxStub').indices[0],0)
  assert.equal(matchingLetters(g,{query:'coconut 7095'}).total,0)
})

test('nearer open parcels win per supply without touching hidden public stock',()=>{
  const g=mock(theatre)
  transcribe(g,source,'boxStub')
  const n=g.finds[0]
  g.finds.push({...n,target:{...n.target,id:'by-the-bridge',p:[2,1]}})
  g.finds.push({...n,target:{...n.target,id:'spoof',p:[0,1],goods:{soda:99,chocolate:1}}})
  Object.defineProperty(g,'cache',{get(){throw Error('looked inside a container')}})
  const leads=parcelLeads(g)
  assert.equal(leads.size,2)
  assert.equal(leads.get('chocolate').key,'by-the-bridge')
  assert.equal(leads.get('soda').count,1)
  assert.notEqual(leads.get('soda').p,g.finds[1].target.p)
  g.finds[1].found=true
  assert.equal(parcelLeads(g).get('soda').key,theatre.id)
  n.found=true
  assert.equal(parcelLeads(g).size,0)
})
