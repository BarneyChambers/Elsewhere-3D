import test from 'node:test'
import assert from 'node:assert/strict'
import {fillPockets,world} from './fixture.mjs'
import {items,preparations,weight} from '../src/items.js'
import {bidFor,costOf} from '../src/stock/prices.js'
import {sourceIndex} from '../src/stock/sources.js'
import {matchingGoods} from '../src/stock/guide.js'
import {textiles} from '../src/wardrobe/textiles.js'
import {offcuts} from '../src/wardrobe/offcuts.js'
import {unpickLots,unpickPlan,unpick} from '../src/wardrobe/unpick.js'
import {unpickButton,unpickPage} from '../src/wardrobe/unpick-panel.js'
import {dyeKey,dyeLots} from '../src/wardrobe/fabric-stack.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'
import {action,menuAction} from '../src/server-actions.js'
import {SharedState} from '../src/shared-state.js'
import {checkContent,contentCatalogue} from '../tools/content-catalogue.mjs'

const id='found_chefJacket',cream='eddab6-plain',red='912c2a-floral',blue='254674-check'
const colours=g=>dyeLots(g.fabrics?.[id],g.bag[id]).flatMap(d=>Array(d.n).fill(dyeKey(d)))
function spares(){
  const g=world({testKit:false})
  g.readyAtSpawn()
  g.bag={[id]:4,found_toque:1}
  g.equip={body:id,head:'found_toque'}
  g.fabrics={[id]:{color:0xeddab6,pattern:'plain',spares:[{color:0x912c2a,pattern:'floral',n:2},{color:0x254674,pattern:'check',n:1}]}}
  return g
}

test('each textile yields smaller materials worth less than buying or making the garment, even at order prices',()=>{
  const g=world({testKit:false}),index=sourceIndex(),seen=new Set()
  assert.deepEqual(new Set(Object.keys(offcuts)),new Set(Object.keys(textiles)))
  const value=(bag,price)=>Object.entries(bag).reduce((n,[k,count])=>n+price(k)*count,0)
  for(const [k,stock] of Object.entries(offcuts)){
    const cost=Math.min(costOf(k),...preparations.filter(r=>r.id===k).map(r=>value(r.cost,costOf)/r.n))
    const best=value(stock,key=>bidFor({wanted:key},key))
    assert(best>0&&best<cost,k)
    assert(weight(stock)<=items[k].weight+1e-8,k)
    for(const key in stock){
      seen.add(key)
      assert.equal(items[key].group,'Supplies')
      assert(index.get(key).get('Unpick').has(items[k].name))
    }
    g.bag={[k]:1}
    g.equip={[items[k].slot]:k}
    assert.equal(unpickButton(g,k),'')
    assert(!unpickPlan(g,k))
    g.equip={}
    const p=unpickPlan(g,k)
    assert.match(unpickPage(g,p),/Unpick one/)
    assert(unpick(g,p.token),k)
    assert.deepEqual(g.bag,stock)
    assert(!unpick(g,p.token))
  }
  assert.equal(seen.size,18)
  assert(matchingGoods({group:'Clothing',query:'unpick chef button'}).some(r=>r.id===id))
})

test('only pocket copies are offered, and removing a later colour keeps the worn jacket and all other lots in order',()=>{
  const g=spares(),original=structuredClone(g.fabrics)
  assert.deepEqual(unpickLots(g,id).map(x=>x.key),[red,blue])
  assert(!unpickPlan(g,id,cream))
  assert(!unpickPlan(g,'found_toque'))
  const p=unpickPlan(g,id,blue)
  assert.match(unpickButton(g,id),/unpickItem:/)
  const page=unpickPage(g,p)
  assert.match(page,/You keep the one you’re wearing/)
  assert.match(page,/data-show-dye="254674-check" aria-pressed="true"/)
  assert(!page.includes('data-show-dye="'+cream+'"'))
  assert(unpick(g,p.token))
  assert(!unpick(g,p.token))
  assert.deepEqual(g.bag,{[id]:3,found_toque:1,cloth:2,buttons:1})
  assert.deepEqual(original,spares().fabrics)
  const next=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  assert.deepEqual(colours(next),[cream,red,red])
  assert.equal(next.equip.body,id)
  const redPlan=unpickPlan(next,id,red)
  assert(unpick(next,redPlan.token))
  assert(!unpick(next,redPlan.token))
  assert.deepEqual(colours(next),[cream,red])
  assert(unpick(next,unpickPlan(next,id,red).token))
  assert.deepEqual(colours(next),[cream])
  assert(!unpickPlan(next,id))
  assert.equal(next.stats.crafted,0)
})

test('a changed uniform, capacity, loan, threat or altered quote prevents the entire operation',()=>{
  const g=spares(),p=unpickPlan(g,id,red),before=structuredClone(g.fabrics)
  for(const bad of [null,[],{},'','x'.repeat(900),'__proto__~','toString~',p.token+'~',p.token.replace(red,cream)]){
    assert(!unpick(g,bad))
  }
  for(const state of [{dead:true},{pilot:'plane'},{health:0},{trainTrip:{}},{horde:{nearest:1}},{loan:id},{equip:{}}]){
    assert(!unpick(Object.assign(Object.create(g),state),p.token))
  }
  for(const key of ['thread','buckle','zipper','duckCloth','woolYarn','hidePatch','denim','rubberRoll','oiledCloth','lining','batting','laces','webbing'])g.bag[key]=1
  fillPockets(g)
  const stock={...g.bag}
  assert.match(unpickPlan(g,id,red).reason,/Pockets full/)
  assert(!unpick(g,p.token))
  assert.deepEqual(g.bag,stock)
  assert.deepEqual(g.fabrics,before)
})

test('a second copy with the worn dye is safe to unpick and stale commands cannot reach another player',()=>{
  const host=spares(),guest=spares(),client=world({testKit:false}),state=new SharedState(host)
  guest.bag[id]++
  state.bind('host',host);state.bind('guest',guest)
  const tx={},rx={}
  assert(applyFrame(client,makeFrame(guest,tx),rx))
  const p=unpickPlan(client,id,cream)
  assert.equal(p.lot.count,1)
  const intent=menuAction('unpick',p.token)
  assert(action(guest,intent))
  assert(!action(guest,intent))
  assert(applyFrame(client,makeFrame(guest,tx),rx))
  assert.deepEqual(colours(client),[cream,red,red,blue])
  assert.equal(client.bag.cloth,2)
  assert.equal(client.bag.buttons,1)
  assert.equal(client.equip.body,id)
  assert.equal(host.bag.cloth,undefined)
  assert.deepEqual(colours(host),[cream,red,red,blue])
})

test('public entries reject heavier returns, unrelated fittings, missing cuts and unexpected rewards',()=>{
  for(const edit of [
    d=>delete d[id],d=>d[id].cloth=100,d=>d[id].buttons=2,d=>d[id].cell=1,d=>d.wire={cloth:1}
  ]){
    const data=contentCatalogue()
    edit(data.supply.fabrics.offcuts)
    assert.throws(()=>checkContent(data),/offcuts/)
  }
})
