import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {runoutClasts} from '../Elsewhere/src/mass-movement.js'
import {formationSample,formationModels} from '../Elsewhere/src/landforms.js'
import {formPoint} from '../Elsewhere/src/landform-math.js'
import {Land,transferList} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {tile} from '../src/geo.js'
import {formationCards} from '../tools/formation-guide.mjs'
import {sectionArt,surveyStart} from '../src/formation-cards.js'
import {surveyPair,surveyMask} from './form-surface.mjs'

const w=new World('Halcyon')
const land=new Land(w)
const cards=formationCards('mass')
test('every mass movement survey has a playable and annotated visit',()=>{
  const all=Object.values(formationModels).filter(m=>m.engine==='mass')
  assert.ok(cards.length>=18)
  assert.deepEqual(cards.map(t=>t.model).sort(),all.map(t=>t.id).sort())
})
for(const [index,card] of cards.entries())test(card.model+' transports a cut and deposit into playable terrain',()=>{
  const {s,main,report}=surveyPair(w,land,card,{replay:index%4===0})
  assert.ok(main.features.some(f=>f.formation?.part==='runout'&&!f.tags['change:profile']))
  assert.ok(s.slide.descent>0&&s.slide.volume>0)
  assert.equal(card.runout,+s.slide.runout.toFixed(9))
  assert.ok(Math.abs(card.runout-s.slide.runout)<1e-9)
  assert.ok(report.facts.some(([label])=>label==='Volume moved'))
  if(s.slide.settlement){
    assert.ok(report.facts.some(([label])=>label==='Loose layer'))
    assert.ok(report.facts.some(([label])=>label==='Model grade'))
    const q=formationSample(s,...s.p,s.level)
    const copy=main.formations.find(f=>f.id===s.id)
    assert.deepEqual(formationSample(copy,...s.p,s.level),q)
  }
  assert.ok(sectionArt(card).includes('data-change'))
  assert.ok(Number.isFinite(surveyStart(card,true).view.alt))
  let cut=0,fill=0
  for(let i=0;i<=96;i++){
    const p=formPoint(s,s.a*.7*(i/48-1),0)
    const q=formationSample(s,...p,s.level)
    assert.ok(Math.abs(card.rows[i][4]-q.previous)<.006)
    if(card.rows[i][4]>card.rows[i][0])cut++
    else if(card.rows[i][4]<card.rows[i][0])fill++
  }
  assert.ok(cut>1&&fill>1)
  const mask=surveyMask(s,formPoint(s,...s.slide.head))
  let active=0
  for(let i=3;i<mask.length;i+=4)if(mask[i]===0)active++
  assert.ok(active>40,s.model)
})

test('a rockfall has one stable collision body for each substantial exposed block',()=>{
  const s=w.formation(cards.find(c=>c.model==='rockfall-deposit').id)
  const blocks=runoutClasts(s).filter(b=>b.radius>.54&&b.height>.52)
  const space=new Space(),seen=new Set(),ids=[]
  assert.ok(blocks.length>5)
  for(const b of blocks){
    const [i,j]=b.p.map(tile),key=i+':'+j
    if(seen.has(key))continue
    seen.add(key)
    const d=land.generate(i,j,0)
    const db=structuredClone(d,{transfer:transferList(d)})
    for(const contact of db.solids)if(contact.clast)ids.push(contact.clast)
    space.add(db)
  }
  assert.equal(new Set(ids).size,ids.length)
  for(const b of blocks){
    assert.ok(ids.includes(b.id))
    assert.ok(space.solid(b.p,space.ground(b.p),.15,1.7),b.id)
  }
})

test('runout clasts bury every basal corner into the pitched ground without shifting the crest',async()=>{
  const {slab}=await import('../src/talus.js')
  const {random}=await import('../src/geo.js')
  const bed=([x,z])=>40+.67*x+.19*z
  function draw(ground){
    const points=[]
    const mesh={origin:[0,0],indices:[],vertex(p,n,u,v){return points.push({p,v})-1}}
    slab(mesh,[0,0],40,random(153),[1,0],2,.94,0xbbaa97,false,ground)
    return points
  }
  const original=draw(),fitted=draw(bed)
  let buried=0
  for(const [i,{p,v}] of fitted.entries()){
    if(v>=0)assert.deepEqual(p,original[i].p)
    else{
      assert.ok(p[1]<=bed([p[0],p[2]])-.089)
      if(p[1]<original[i].p[1])buried++
    }
  }
  assert.ok(buried>0)
})

test('Halcyon rockslide contact, clast ownership and heights survive unload, cold regeneration and sector transfer',()=>{
  const id='formation/224/-175/rockslide'
  const s=w.formation(id),p=formPoint(s,176,15)
  const [i,j]=p.map(tile),space=new Space()
  const builds=[]
  for(const builder of [land,new Land(new World('Halcyon',{cacheScale:.1}))]){
    const d=builder.generate(i,j,0)
    const packet=structuredClone(d,{transfer:transferList(d)})
    const field=packet.formations.find(q=>q.id===id)
    assert.ok(field?.slide.settlement)
    const q=formationSample(field,...p,s.level)
    assert.ok(q.change>0&&q.mobile>.18)
    space.add(packet)
    const y=space.ground(p)
    assert.ok(Math.abs(y-q.top)<.4,[y,q.top].join(' / '))
    const blocks=runoutClasts(s).filter(b=>tile(b.p[0])===i&&tile(b.p[1])===j&&b.radius>=.44)
    assert.ok(blocks.length>0)
    const contacts=packet.solids.filter(t=>t.clast)
    assert.deepEqual(contacts.map(t=>t.clast).sort(),blocks.map(b=>b.id).sort())
    for(const b of blocks){
      const c=contacts.find(t=>t.clast===b.id)
      assert.ok(Math.abs(c.y+.1-space.ground(b.p))<.01)
      if(b.height>.52)assert.ok(space.solid(b.p,space.ground(b.p),.15,1.7),b.id)
    }
    builds.push({y,heights:packet.heights,blocks,q})
    space.remove(packet.key)
    assert.ok(!space.get(p))
  }
  assert.deepEqual(builds[0],builds[1])
})
