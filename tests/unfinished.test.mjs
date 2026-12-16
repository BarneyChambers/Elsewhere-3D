import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world,aimAt,advance} from './fixture.mjs'
import {hash} from '../src/geo.js'
import {homeStory} from '../src/places.js'
import {planRoom} from '../src/interior.js'
import {homeJob,jobPanel,finishHome} from '../src/unfinished.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {vicinity} from '../src/vicinity.js'
import {items,skills} from '../src/items.js'

function residence(saved){
  const tile=flat(),seed=2286
  let id
  for(let n=0;n<1024;n++){
    id='home/'+n
    if(homeStory({id,salt:hash(id+'/layout',seed)})==='clocks'&&hash(id+'/shelf/unfinished',hash('Unit'))%3===0)break
  }
  const room={id,type:'home',business:'house',name:'8 South Street',store:false,y:0,
    p:[[-6,-8],[6,-8],[6,8],[-6,8]],box:[-6,-8,6,8],u:[1,0],door:[0,-8]}
  planRoom({seed,fixtures:tile.fixtures,obstacle(){},
    loot(id,p,y,kind,name,room,info){tile.containers.push({id,p,y,kind,name,room,...info})}},
  room,room,{wall:0,w:12,p:room.door,out:[0,-1],u:room.u})
  tile.rooms.push(room)
  const g=world({testKit:false,saved},tile),f=tile.containers.find(o=>o.fitting==='shelf')
  g.p=f.p.map(n=>n*.8)
  aimAt(g,f.p,f.y)
  assert.equal(f.place,'clocks')
  return {g,f}
}

test('home vignettes decide the optional job independently of loot, clock, preview and search order',()=>{
  const g=world(),jobs=new Set()
  let offers=0
  for(let n=0;n<512;n++){
    const room='home/'+n,place=homeStory({id:room,salt:84})
    const f={id:room+'/shelf',fitting:'shelf',place,room}
    const job=homeJob(g,f)
    if(!job)continue
    offers++
    assert(items[job.cost]&&skills[job.skill])
    jobs.add(place)
    g.clock+=13
    assert.deepEqual(homeJob(g,structuredClone(f)),job)
    assert(!homeJob(g,{...f,counter:true}))
    assert(!homeJob(g,{...f,place:'school'}))
    assert.equal(jobPanel(g,{...f,fitting:'fridge'}),'')
  }
  assert(offers>100&&offers<240)
  assert.equal(jobs.size,16)
  assert.deepEqual(g.finishedShelves,{})
})

test('E reaches a generated home job after its last supply is taken, and a second visit remembers the work',()=>{
  const {g,f}=residence()
  assert.equal(g.prompt?.item,f)
  assert.match(g.prompt.label,/Unfinished work/)
  const first=vicinity(g).find(s=>s.f===f)
  assert(first)
  assert(!Object.hasOwn(g.cache,f.id))
  assert(!finishHome(g,f))
  let panel
  g.onPanel=(id,source)=>{panel={id,source}}
  g.interact();advance(g,3)
  assert.equal(panel.id,'loot')
  assert.equal(panel.source,f)
  assert.deepEqual(g.cache[f.id],first.bag)
  assert(!finishHome(g,f))
  assert.match(jobPanel(g,f),/Bring Scrap metal/)
  g.bag={}
  for(const [id,n] of Object.entries(g.cache[f.id]))assert.equal(g.transfer(f,id,n),n)
  g.cleanDrop(f)
  aimAt(g,f.p,f.y)
  assert.match(g.prompt.label,/Set the clock/)
  assert.deepEqual(g.cache[f.id],{})
  g.bag={scrap:2}
  g.wellbeing.stress=50
  const mood=g.mood
  assert.match(jobPanel(g,f),/data-do="finishHome"/)
  assert(finishHome(g,f))
  assert.equal(g.skills.craft,6)
  assert.equal(g.bag.scrap,1)
  assert.equal(g.wellbeing.stress,32)
  assert.equal(g.mood,mood+8)
  assert.match(g.records.at(-1).text,/8 South Street.*chime/)
  assert.match(jobPanel(g,f),/Day 1/)
  assert(!finishHome(g,f))
  const s=structuredClone(g.snapshot())
  const {g:h,f:again}=residence(validateSurvivor(s))
  assert.equal(homeJob(h,again).day,1)
  assert.notEqual(h.prompt?.item,again)
  assert(!finishHome(h,again))
  assert.equal(h.bag.scrap,1)
  assert.equal(h.skills.craft,6)
  assert.throws(()=>validateSurvivor({...s,finishedShelves:{[f.id]:0}}),/household jobs/)
  assert.throws(()=>validateSurvivor({...s,finishedShelves:{'missing/shelf':1}}),/household jobs/)
  delete s.finishedShelves
  assert.deepEqual(residence(validateSurvivor(s)).g.finishedShelves,{})
})

test('a stale panel, an unreachable shelf or a dead survivor never spends a supply',()=>{
  const {g,f}=residence()
  g.reveal(f)
  g.bag={scrap:1}
  assert(!finishHome(g,structuredClone(f)))
  const p=g.p
  g.p=[22,22]
  assert(!finishHome(g,f))
  g.p=p;g.dead=true
  assert(!finishHome(g,f))
  assert.equal(g.bag.scrap,1)
  assert.deepEqual(g.finishedShelves,{})
})
