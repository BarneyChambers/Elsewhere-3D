import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {dyes,transfers} from '../src/wardrobe/dyestuff.js'
import {textiles} from '../src/wardrobe/textiles.js'
import {visibleWardrobe} from '../src/wardrobe/gameplay.js'
import {validFabrics} from '../src/wardrobe/recovery.js'
import {dyeKey,dyeLots,firstDye} from '../src/wardrobe/fabric-stack.js'
import {firstPrint,printPage,printButton} from '../src/wardrobe/printing-panel.js'
import {printFabric,printPlan,applyPrint} from '../src/wardrobe/printing.js'
import {packStamp} from '../src/inventory-art.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'
import {action,menuAction} from '../src/server-actions.js'
import {checkContent,contentCatalogue} from '../tools/content-catalogue.mjs'
import {SharedState} from '../src/shared-state.js'

const jacket='found_chefJacket',cream='eddab6-plain',red='912c2a-floral',blue='254674-check'
const keys=g=>dyeLots(g.fabrics[jacket],g.bag[jacket]).flatMap(d=>Array(d.n).fill(dyeKey(d)))
function dressed(){
  const g=world({testKit:false})
  g.readyAtSpawn()
  g.bag={[jacket]:3,found_toque:1,indigoDye:3,checkPrint:2,roseDye:1,found_hardHat:1}
  g.equip={body:jacket,head:'found_toque'}
  g.fabrics={[jacket]:{color:0xeddab6,pattern:'plain',spares:[{color:0x912c2a,pattern:'floral',n:1}]}}
  return g
}

test('all cloth cuts have a preview, with the same supply choices and no direct cost',()=>{
  const g=dressed(),before=structuredClone(g.fabrics)
  for(const [id,{printable}] of Object.entries(textiles)){
    g.bag[id]??=1
    assert.equal(!!printButton(g,id),printable,id)
    const plan=firstPrint(g,id)
    if(!printable){assert(!plan);continue}
    for(const [ink,[,color]] of Object.entries(dyes))for(const [sheet,[,pattern]] of Object.entries(transfers)){
      const p=printPlan(g,id,plan.key,ink,sheet)
      assert.deepEqual(p.result,{color,pattern})
    }
  }
  assert.deepEqual(g.fabrics,before)
  const missing=printPlan(g,jacket,cream,'goldDye','checkPrint')
  const html=printPage(g,missing)
  assert.match(html,/printRecipe:goldDye/)
  assert(!html.includes('data-do="printCloth:'))
  assert(!applyPrint(g,missing.token))
  assert(!applyPrint(g,firstPrint(g,jacket).token))
})

test('the selected worn copy and a spare can be changed independently, merged, saved and dropped',()=>{
  const g=dressed(),old=structuredClone(g.fabrics)
  const stamp=packStamp(g,jacket)
  const original=visibleWardrobe(g)
  const p=printPlan(g,jacket,red,'indigoDye','checkPrint')
  assert(!p.wearing)
  assert(applyPrint(g,p.token))
  assert(!applyPrint(g,p.token))
  assert.deepEqual(keys(g),[cream,cream,blue])
  assert.equal(packStamp(g,jacket),stamp)
  assert.equal(visibleWardrobe(g),original)
  const active=printPlan(g,jacket,cream,'indigoDye','checkPrint')
  assert(active.wearing)
  assert(applyPrint(g,active.token))
  assert.deepEqual(keys(g),[blue,blue,cream])
  assert.equal(g.bag.indigoDye,1)
  assert(!g.bag.checkPrint)
  assert(validFabrics(g.fabrics,g.bag))
  assert.notEqual(packStamp(g,jacket),stamp)
  assert.notEqual(visibleWardrobe(g),original)
  assert.deepEqual(old,dressed().fabrics)
  const next=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  assert.deepEqual(keys(next),[blue,blue,cream])
  assert(next.drop(jacket,1))
  assert.deepEqual(firstDye(next.storedFabrics[next.drops.at(-1).id][jacket]),active.result)
  assert.deepEqual(keys(next),[blue,cream])
})

test('the server quotes one exact copy and rejects a stale, blocked or changed request',()=>{
  const g=dressed(),p=printPlan(g,jacket,cream,'indigoDye','checkPrint')
  const start=structuredClone({bag:g.bag,fabrics:g.fabrics})
  for(const token of [null,'','__proto__',p.token+'~',p.token.replace(cream,'123fff-plain'),p.token.replace(cream,red),
    p.token.replace('indigoDye','__proto__'),p.token.replace('checkPrint','indigoDye'),p.token.replace('indigoDye','water'),
    p.token.replace(jacket,'found_hardHat'),p.token.replace('checkPrint','stripe'),p.token.replace('~3~','~4~')])
    assert(!action(g,menuAction('printCloth',token)))
  for(const block of ['swimming','passenger','driving','trainTrip','pilot','attack','benchmark']){
    g[block]=true
    assert(!applyPrint(g,p.token))
    g[block]=false
  }
  assert.deepEqual(start,{bag:g.bag,fabrics:g.fabrics})
  g.bag.indigoDye++
  assert(!applyPrint(g,p.token))
  g.bag.indigoDye--
  delete g.equip.body
  assert(!applyPrint(g,p.token))
  assert(!printFabric({...g,loan:jacket},jacket))
  assert.deepEqual(start,{bag:g.bag,fabrics:g.fabrics})
})

test('a dedicated frame delivers only the owner’s change and same-colour choices do not spend another bottle',()=>{
  const host=dressed(),g=dressed(),client=world({testKit:false}),state=new SharedState(host)
  state.bind('host',host);state.bind('guest',g)
  const tx={},rx={}
  assert(applyFrame(client,makeFrame(g,tx),rx))
  const p=printPlan(client,jacket,cream,'indigoDye')
  const press=menuAction('printCloth',p.token)
  assert(action(g,press))
  assert(!action(g,press))
  assert(applyFrame(client,makeFrame(g,tx),rx))
  assert.deepEqual(keys(host),[cream,cream,red])
  assert.deepEqual(keys(client),['254674-plain',cream,red])
  const again=printPlan(client,jacket,'254674-plain','indigoDye','checkPrint')
  assert.deepEqual(again.supplies,['checkPrint'])
  assert(action(g,menuAction('printCloth',again.token)))
  assert(applyFrame(client,makeFrame(g,tx),rx))
  assert.deepEqual(keys(client),[blue,cream,red])
  assert.equal(client.bag.indigoDye,2)
  assert.equal(client.bag.checkPrint,1)
})

test('the exported finish table rejects illegal cuts, supplies, recipes, colours and prints',()=>{
  for(const alter of [f=>delete f.transfers.linePrint,f=>f.transfers.linePrint[1]='wire',
    f=>f.textiles[jacket].soak=-1,f=>f.textiles[jacket].printable=false,
    f=>f.dyes.fernDye[1]=0x1000000,f=>f.dyes.fernDye[3].greens=50]){
    const data=contentCatalogue()
    alter(data.supply.fabrics)
    assert.throws(()=>checkContent(data),/fabrics/)
  }
})
