import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {world} from './fixture.mjs'
import {contentCatalogue,checkContent} from '../tools/content-catalogue.mjs'
import {validateContent,contentFormat} from '../tools/content-validation.mjs'
import {items,contents,recipes,preparations} from '../src/items.js'
import {alternatives,prepareVariants} from '../src/recipe-variants.js'
import {conversation} from '../src/contact.js'
import {lines,replies} from '../src/mission-rules.js'
import {sourcePlan} from '../tools/text-sources.mjs'
import {pseudoMessage} from '../src/message-format.js'

test('the live content contract round-trips every row without mutating gameplay tables',()=>{
  const live=contentCatalogue(),saved=JSON.parse(JSON.stringify(live))
  assert.equal(live.format,contentFormat)
  assert.deepEqual(saved,live)
  assert.match(checkContent(saved),/items.*recipes.*occupations.*contacts.*missions/)
  assert.deepEqual(saved.items,items)
  assert.deepEqual(saved.recipes,preparations)
  assert(saved.supply.pools.woodland.filter(k=>k==='wood').length>1)
  live.items.cell.name='changed'
  live.recipes[0].cost.wire=99
  live.dialogue.lines.down='changed'
  assert.deepEqual(contentCatalogue(),saved)
})

function rejects(...cases){
  for(const [pattern,mutate] of cases){
    const draft=contentCatalogue()
    mutate(draft)
    assert.throws(()=>checkContent(draft),pattern,mutate.toString())
  }
}
test('rejects version drift, damaged items, ambiguous recipe commands and broken references',()=>{
  const sub=d=>d.recipes.find(r=>r.variant)
  rejects(
    [/format/,d=>d.format='elsewhere3d.content/1'],
    [/format/,d=>d.format='elsewhere3d.content/5'],
    [/freightLines.lumber/,d=>d.supply.departments.freightLines.lumber='drums'],
    [/unknown field/,d=>d.encounter={}],
    [/items.cell.id/,d=>d.items.cell.id='scrap'],
    [/items.cell.icon/,d=>d.items.cell.icon='typo'],
    [/items.cell.weight/,d=>d.items.cell.weight=NaN],
    [/returns/,d=>d.items.water.returns='toString'],
    [/duplicate/,d=>d.recipes.push({...d.recipes[0]})],
    [/unknown reference/,d=>d.recipes[0].id='imaginary'],
    [/units/,d=>d.recipes[0].cost.wire=.1],
    [/output/,d=>d.recipes[0].cost.cell=1],
    [/unknown reference/,d=>d.recipes[0].cost.phantom=2],
    [/skill/,d=>d.recipes[0].skill='oddjobs'],
    [/expected positive/,d=>d.recipes[0].n=0],
    [/choose hand/,d=>d.recipes[0].fire=d.recipes[0].bench=true],
    [/lesson/,d=>d.recipes.find(r=>r.lesson).lesson='weaving-2'],
    [/trade/,d=>d.recipes.find(r=>r.edition).trade='weaving-2'],
    [/variant/,d=>sub(d).variant='looks like fruit'],
    [/must match/,d=>sub(d).n++],
    [/unknown reference/,d=>sub(d).key=sub(d).id+'-pearless']
  )
})

test('rejects empty draws, damaged household, company, occupational and underground supplies',()=>{
  rejects(
    [/supply.workwear.byBusiness/,d=>d.supply.workwear.byBusiness.restaurant='patrol'],
    [/supply.workwear.ranges/,d=>d.supply.workwear.ranges.turnout.presets=[121]],
    [/supply.workwear.ranges/,d=>d.supply.workwear.ranges.rail.limit=-1],
    [/supply.pools.parts/,d=>d.supply.pools.parts=[]],
    [/supply.shops/,d=>delete d.supply.shops.medical],
    [/supply.homes/,d=>delete d.supply.homes.medic],
    [/supply.draws/,d=>d.supply.draws.storageDraw.push('caped')],
    [/supply.chances/,d=>d.supply.chances.bench=1.1],
    [/supply.companies/,d=>d.supply.companies[0].products.pop()],
    [/supply.stalls/,d=>d.supply.stalls.pantry.stories.push('ghost')],
    [/supply.stalls/,d=>d.supply.stalls.pantry.stock.push('ghost')],
    [/supply.issue/,d=>d.supply.issue.police.push('comet')],
    [/supply.issue/,d=>d.supply.issue.deep.pop()],
    [/supply.implementsByUse/,d=>d.supply.implementsByUse.salon.push('fw109')],
    [/supply.chillers/,d=>d.supply.chillers.coffee='books'],
    [/supply.fittings/,d=>d.supply.fittings.paper.push('comet')],
    [/supply.shops/,d=>d.supply.shops.grocery.push('grenade')],
    [/supply.pools.home/,d=>d.supply.pools.home.push('fw177')],
    [/supply.companies/,d=>d.supply.companies[7].products[1]='fw187'],
    [/supply.serviceKits/,d=>d.supply.serviceKits.power.comet=1],
    [/supply.serviceKits/,d=>d.supply.serviceKits.lab.serum=-1],
    [/occupations.weights/,d=>d.occupations.weights[0]++],
    [/occupations.rareEvery/,d=>d.occupations.rareEvery=0],
    [/duplicate/,d=>d.occupations.groups[0].outfits[1].id='MED-01'],
    [/loot/,d=>d.occupations.groups[0].outfits[0].loot[0]='expired'],
    [/occupations.rewards/,d=>delete d.occupations.rewards['MED-10']],
    [/exclusive reward/,d=>d.occupations.rewards['MED-10'].id='water'],
    [/occupations.business/,d=>d.occupations.business.pharmacy='MED-10'],
    [/occupations.related/,d=>d.occupations.related.AIR='missing']
  )
})

test('rejects ambiguous speech, missing dialogue costs, broken save stages and invalid encounters',()=>{
  rejects(
    [/dialogue.profiles/,d=>delete d.dialogue.profiles.hiker],
    [/supply/,d=>d.dialogue.profiles.hiker.supply='constructor'],
    [/line/,d=>d.dialogue.profiles.hiker.line=' '],
    [/lines.meet/,d=>d.dialogue.lines.meet='Meet at {other}'],
    [/label/,d=>d.dialogue.replies.packs.label='Take {capacity}'],
    [/cost/,d=>d.dialogue.replies.join.cost='rainbow'],
    [/training/,d=>d.dialogue.replies.aid.training.skill='healer'],
    [/save phase/,d=>d.missions.relay.stages.ready=2],
    [/parts/,d=>delete d.missions.relay.parts.fuse],
    [/encounter/,d=>d.missions.relay.encounter='ghosts'],
    [/reward/,d=>d.missions.lostPack.reward.serum=0],
    [/unlock.mission/,d=>d.missions.lostPack.unlock.mission='lostPack'],
    [/unlock.stage/,d=>d.missions.lostPack.unlock.stage='arrive'],
    [/modes/,d=>d.missions.lostPack.modes.push('cartographer')],
    [/capacity/,d=>d.missions.lostPack.capacity=.001],
    [/lastRound.unlock/,d=>d.missions.lastRound.unlock='relay'],
    [/lastRound.cargo/,d=>d.missions.lastRound.cargo.water=2],
    [/lastRound.reserve/,d=>d.missions.lastRound.reserve.radio='bad-cell'],
    [/lastRound.voices/,d=>d.missions.lastRound.voices.hiker.travel='I saw {house}'],
    [/lastRound.notes/,d=>d.missions.lastRound.notes.home.pop()],
    [/lastRound.notes/,d=>d.missions.lastRound.notes.trail[0]='Missing the place'],
    [/lastRound.pulse/,d=>d.missions.lastRound.pulse=0],
    [/firstLight.unlock/,d=>d.missions.firstLight.unlock='lostPack'],
    [/firstLight.rules.seconds/,d=>d.missions.firstLight.rules.seconds=5],
    [/firstLight.rules.angle/,d=>d.missions.firstLight.rules.angle=120],
    [/firstLight.voices/,d=>d.missions.firstLight.voices.hiker.radio='Face {bearing}.'],
    [/firstLight.voices/,d=>d.missions.firstLight.voices.fisherman.next.pop()],
    [/firstLight.carts/,d=>d.missions.firstLight.carts[2].name='Nell'],
    [/firstLight.endings/,d=>d.missions.firstLight.endings.mixed.supply='water'],
    [/firstLight.endings/,d=>d.missions.firstLight.endings.lamps.skill='fight'],
    [/returnTicket.unlock/,d=>d.missions.returnTicket.unlock='lastRound'],
    [/returnTicket.requests/,d=>d.missions.returnTicket.requests.reverse()],
    [/returnTicket.requests/,d=>d.missions.returnTicket.requests[0].lamp='Missing the place'],
    [/returnTicket.requests/,d=>d.missions.returnTicket.requests[2].title=d.missions.returnTicket.requests[0].title],
    [/returnTicket.voices/,d=>d.missions.returnTicket.voices.hiker.ride='The {service} arrived at {station}'],
    [/returnTicket.voices/,d=>delete d.missions.returnTicket.voices.fisherman.back],
    [/returnTicket.rules.angle/,d=>d.missions.returnTicket.rules.angle=d.missions.firstLight.rules.angle],
    [/returnTicket.rules.seconds/,d=>d.missions.returnTicket.rules.seconds=0],
    [/returnTicket.rules.saving/,d=>d.missions.returnTicket.rules.saving=400],
    [/returnTicket.endings/,d=>d.missions.returnTicket.endings.ride.skill='ride'],
    [/returnTicket.endings/,d=>d.missions.returnTicket.endings.ride.skill=d.missions.returnTicket.endings.local.skill],
    [/crewMeeting.unlock/,d=>d.missions.crewMeeting.unlock='firstLight'],
    [/crewMeeting.rules.reach/,d=>d.missions.crewMeeting.rules.reach=5],
    [/crewMeeting.rules.range/,d=>d.missions.crewMeeting.rules.range=1000],
    [/crewMeeting.rules.history/,d=>d.missions.crewMeeting.rules.history=15],
    [/crewMeeting.campChoices/,d=>d.missions.crewMeeting.campChoices.hiker[0]='collector'],
    [/crewMeeting.campChoices/,d=>d.missions.crewMeeting.campChoices.hiker=d.missions.crewMeeting.campChoices.fisherman],
    [/crewMeeting.voices/,d=>d.missions.crewMeeting.voices.hiker.watch='I waited by {place}.'],
    [/crewMeeting.voices/,d=>d.missions.crewMeeting.voices.hiker.stairs=d.missions.crewMeeting.voices.fisherman.stairs],
    [/journeys/,d=>d.encounters.journeys['Open roads'].population=-2],
    [/secondWaveAt/,d=>d.encounters.waves.defendRelay.secondWaveAt=60],
    [/population/,d=>d.encounters.waves.defendRelay.population='needs'],
    [/pressure/,d=>d.encounters.underground.pressure.horde=-2],
    [/supplies/,d=>d.encounters.underground.supplies.tunnel[1]='unknown'],
    [/open/,d=>d.encounters.underground.open.push('unknown')],
    [/colour/,d=>d.encounters.underground.caches.vaultArms[1]=0x1000000]
  )
})

test('a new oatcake mix spends the selected ingredients and retains the saved product and seeded loot',t=>{
  const ingredient=['jam','sugar','chocolate','lemon'].find(k=>!Object.hasOwn(alternatives.trailcakes,k))
  const proposed={...alternatives,trailcakes:{...alternatives.trailcakes,[ingredient]:{[ingredient]:1,cereal:1}}}
  const rows=prepareVariants(recipes,items,preparations.filter(r=>r.edition),proposed)
  const key='trailcakes-'+ingredient,row=rows.find(r=>r.key===key)
  assert.deepEqual(rows.filter(r=>r!==row),preparations)
  validateContent({...contentCatalogue(),recipes:rows})
  assert.throws(()=>prepareVariants(recipes,items,[],{jamless:{apple:{apple:1}}}),/Missing base/)
  assert.throws(()=>prepareVariants(recipes,items,[],{trailcakes:{jam:{apple:1}}}),/Missing substitute/)
  const stock=contents('test/shop','food',42)
  const g=world({testKit:false})
  g.structures.push({type:'fire',p:[0,0],until:g.clock+90})
  g.bag={[ingredient]:1,cereal:1}
  assert.equal(g.craft(key),false)
  const size=preparations.push(row)-1
  t.after(()=>{preparations.splice(size,1)})
  assert(g.craft(key))
  assert.deepEqual(g.bag,{trailcakes:2})
  assert.equal(g.prepared.trailcakes,2)
  assert(!g.prepared[key])
  assert.deepEqual(contents('test/shop','food',42),stock)
})

test('the conversation renders trusted patterns and escapes a generated address exactly once',()=>{
  const partner={id:'a',health:100,outfit:'hiker',home:{name:'$& <hill> {home}'}}
  const g={partner,bag:{},cache:{a:{}}}
  const intro=conversation(g)
  assert.match(intro,/\$&amp; &lt;hill&gt; \{home\}/)
  assert(intro.includes(replies.join.blocked))
  g.bag.water=1
  assert(conversation(g).includes(replies.join.label))
  partner.joined=true
  assert(conversation(g).includes('Share supplies  ·  0.0 / 12 kg'))
})

test('dialogue fields remain translatable in any order while command IDs stay fixed',()=>{
  const file='src/mission-rules.js'
  const plan=sourcePlan(file,readFileSync(new URL('../'+file,import.meta.url),'utf8'))
  const rows=plan.rows.filter(r=>r.role==='dialogue')
  for(const source of [...Object.values(lines),...Object.values(replies).map(r=>r.label)])
    assert(rows.some(r=>r.source===source),source)
  const preview=plan.render(Object.fromEntries(rows.map(r=>[r.id,pseudoMessage(r.source)])))
  assert.match(preview,/\{capacity\} \/ \{weight\}/)
  assert.match(preview,/cost:'water'/)
})

test('night shift voices and notes translate without touching command and item IDs',()=>{
  const file='src/round-stories.js'
  const plan=sourcePlan(file,readFileSync(new URL('../'+file,import.meta.url),'utf8'))
  const {voices,notes}=contentCatalogue().missions.lastRound
  const rows=plan.rows.filter(r=>r.role==='dialogue')
  for(const line of [...Object.values(voices).flatMap(v=>Object.values(v)),...Object.values(notes).flat()])
    assert(rows.some(r=>r.source===line),line)
  const preview=plan.render(Object.fromEntries(rows.map(r=>[r.id,pseudoMessage(r.source)])))
  assert.match(preview,/radio:'cell',relief:'bandage'/)
  assert.match(preview,/unlock:'lostPack'/)
})

test('First light driver receipts and profession dialogue keep names and compass fields in the text catalogue',()=>{
  const file='src/first-light-story.js'
  const plan=sourcePlan(file,readFileSync(new URL('../'+file,import.meta.url),'utf8'))
  const {voices,carts}=contentCatalogue().missions.firstLight
  const rows=plan.rows.filter(r=>r.role==='dialogue')
  for(const row of [...carts,...Object.values(voices)])for(const line of Object.values(row).flat())
    assert(rows.some(r=>r.source===line),line)
  const preview=plan.render(Object.fromEntries(rows.map(r=>[r.id,pseudoMessage(r.source)])))
  assert.match(preview,/supply:'markerLamp'/)
  assert.match(preview,/unlock:'lastRound'/)
})

test('The return ticket keeps driver references, service tokens and every role and ending in the catalogue',()=>{
  const file='src/crew/ticket-story.js'
  const plan=sourcePlan(file,readFileSync(new URL('../'+file,import.meta.url),'utf8'))
  const {requests,voices,endings}=contentCatalogue().missions.returnTicket
  const rows=plan.rows.filter(r=>r.role==='dialogue')
  for(const row of [...requests,...Object.values(voices)]){
    for(const [key,line] of Object.entries(row)){
      const role=key==='driver'?'review':'dialogue'
      assert(plan.rows.some(r=>r.source===line&&r.role===role),line)
    }
  }
  for(const {title} of Object.values(endings))assert(rows.some(r=>r.source===title),title)
  const preview=plan.render(Object.fromEntries(rows.map(r=>[r.id,pseudoMessage(r.source)])))
  assert.match(preview,/driver:'Nell'/)
  assert.match(preview,/skill:'drive'/)
  assert.match(preview,/unlock:'firstLight'/)
  assert.match(preview,/\{stop\}.*?\{service\}/)
})

test('reunion dialogue retains the real place fields and leaves camp priority IDs alone',()=>{
  const file='src/crew/meet-story.js'
  const plan=sourcePlan(file,readFileSync(new URL('../'+file,import.meta.url),'utf8'))
  const {voices}=contentCatalogue().missions.crewMeeting
  const rows=plan.rows.filter(r=>r.role==='dialogue')
  for(const line of Object.values(voices).flatMap(v=>Object.values(v)))assert(rows.some(r=>r.source===line),line)
  const translated=plan.render(Object.fromEntries(rows.map(r=>[r.id,pseudoMessage(r.source)])))
  assert.match(translated,/hiker:\['bedroll','fire','stash','collector','light'\]/)
  assert.match(translated,/unlock:'lostPack'/)
  assert.match(translated,/\{origin\}/)
  assert.match(translated,/\{place\}/)
})
