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
  assert.ok(report.facts.some(([label])=>label==='Volume moved'))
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
