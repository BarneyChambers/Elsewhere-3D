import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat} from './fixture.mjs'
import {items,preparations,recipeFor} from '../src/items.js'
import {trades} from '../src/trade-goods.js'
import {pockets,usedSlots} from '../src/packing.js'
import {craftLimit,craftPlan} from '../src/craft-plan.js'
import {recipeQuote,methodsFor,confirmRecipe,remainingExpiry} from '../src/recipe-quote.js'
import {renderCraft,editRecipe,followRecipe,previousRecipe,refreshRecipe,revealRecipe,recipeList} from '../src/recipe-panel.js'
import {shoppingPlan,planOrder,editList,listLimit} from '../src/shopping.js'
import {assemblyPlan,componentOption,nextCraft,confirmCraft,makeOrderedItem} from '../src/assembly.js'
import {shoppingPage} from '../src/shopping-panel.js'
import {action,menuAction} from '../src/server-actions.js'
import {makeFrame,applyFrame,encodeFrame,refreshAfterAction} from '../src/server-frame.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {journalClickGuard,navigateMenu} from '../src/input-keys.js'

const wire=value=>JSON.parse(JSON.stringify(value))
const atList=g=>shoppingPage(g,new Map(),new Map())
function shop(bag={}){
  const tile=flat()
  tile.containers=[{id:'tools',kind:'tools',fitting:'bench',p:[0,-1],y:1,name:'Workbench'}]
  const g=world({testKit:false},tile)
  g.readyAtSpawn()
  g.structures=[{id:'camp/1',type:'fire',until:g.clock+420,p:[1,0],y:0,u:[1,0],w:1.06,d:1.06,h:.44}]
  g.tradeskills={known:Object.keys(trades),day:g.day,squares:[]}
  g.bag={...bag}
  g.equip={}
  return g
}
const quote=(g,key,n)=>recipeQuote(g,recipeFor(key,g),n)
const send=(g,cmd,token)=>action(g,wire(menuAction(cmd,token)))
const pin=(g,id,n=1)=>assert(send(g,'shopping',planOrder(g,id,n).token))
const slots=g=>usedSlots(g.bag,g.equip,g.testKit,g.loan,g.loanCount)
const view=app=>renderCraft(app,app.game).split('<aside')[1].split('</aside>')[0]

test('every permanent method prices two batches against actual mass, slots, stations, lesson, yield and skill',()=>{
  const g=shop()
  for(const r of preparations){
    const key=r.key??r.id
    g.bag=Object.fromEntries(Object.entries(r.cost).map(([id,n])=>[id,2*n]))
    g.perishable={}
    const before={...g.bag},crafted=g.stats.crafted,made=g.prepared?.[r.id]||0,xp=g.skills[r.skill]||0
    if(r.fire)assert(craftPlan(g,r,2,false,true).cold,key)
    if(r.bench)assert(craftPlan(g,r,2,true,false).needsBench,key)
    if(r.lesson){
      g.tradeskills.known=[]
      assert.match(quote(g,key,2).reason,/Study/,key)
      g.tradeskills.known=Object.keys(trades)
    }
    const {token,after,total,skill,reason}=quote(g,key,2)
    assert.equal(reason,'',key)
    assert.deepEqual(g.bag,before,key)
    assert.equal(total,r.n*2,key)
    assert.deepEqual(after.bag,{[r.id]:total},key)
    assert(token.length<=256&&!token.includes(':'),key)
    assert(confirmRecipe(g,'batch',token),key)
    assert.deepEqual(g.bag,after.bag,key)
    assert.equal(g.load,after.load,key)
    assert.equal(g.capacity,after.capacity,key)
    assert.equal(slots(g),after.slots,key)
    assert.equal(g.stats.crafted,crafted+2,key)
    assert.equal(g.prepared[r.id],made+total,key)
    assert.equal(g.skills[r.skill],xp+skill.gain,key)
    assert.equal(g.skill(r.skill),skill.after,key)
    if(items[r.id].perish)assert.equal(g.perishable[r.id],g.clock+items[r.id].perish,key)
  }
})

test('an exact selection prices practice, focus and sore hands and a stale maximum cannot spend a new stack',()=>{
  const game=shop({cloth:8}),app={game,selected:'thread'}
  Object.assign(game.wellbeing,{background:'keeper',focus:'craft',until:game.clock+50,hands:25})
  game.skills.craft=6
  assert(editRecipe(app,'recipeSize','more'))
  const html=view(app)
  assert.match(html,/2 batches · 4 total/)
  assert.match(html,/8\/4/)
  assert.match(html,/Crafting \+13.5 XP · Level 0 → 1/)
  assert.match(html,/New camp structures start with 150 health/)
  assert.match(html,/shopping:recipe~thread~0~2/)
  assert.match(html,/Maximum here · 4 batches · 8 total/)
  const tokens=[...html.matchAll(/data-do="batch:thread" data-craft-quote="([^"]+)"/g)].map(m=>'thread'+m[1])
  assert.deepEqual(tokens,[quote(game,'thread',2).token,quote(game,'thread',4).token])
  game.bag.cloth=10
  assert(!send(game,'batch',tokens[1]))
  assert(!send(game,'batch',tokens[0]))
  game.bag.cloth=8
  for(const code of ['thread~0~0~8','thread~-1~0~8','thread~02~0~8','thread~1.5~0~8','thread~13~0~8',
    'thread~2~1~8',tokens[0]+'~0','__proto__',null,false])assert(!send(game,'batch',code))
  assert(!send(game,'make',tokens[0]))
  assert.equal(game.stats.crafted,0)
  assert.deepEqual(game.bag,{cloth:8})
  assert(send(game,'batch',tokens[0]))
  assert.deepEqual(game.bag,{cloth:4,thread:4})
  assert.equal(game.skills.craft,19.5)
  game.bag.cloth=8
  assert(!send(game,'batch',tokens[0]))
  assert.equal(game.stats.crafted,2)
  assert(editRecipe(app,'recipeSize','one'))
  assert(!editRecipe(app,'recipeSize','less'))
  for(let i=1;i<craftLimit;i++)assert(editRecipe(app,'recipeSize','more'))
  assert(!editRecipe(app,'recipeSize','more'))
  assert.match(view(app),/12 batches · 24 total/)
  assert.match(view(app),/Missing 1 ingredient/)
})

test('a whole stack can fit where one batch cannot, and an overweight output leaves every input alone',()=>{
  const g=shop({seed:16*(pockets-1),cloth:4})
  assert.equal(slots(g),pockets)
  assert.match(quote(g,'thread',1).reason,/Pockets full/)
  const both=quote(g,'thread',2)
  assert.equal(both.reason,'')
  assert.equal(both.after.slots,pockets)
  pin(g,'thread',2)
  assert.match(atList(g),/Ready to make/)
  assert.equal(nextCraft(g).count,2)
  assert(send(g,'batch',both.token))
  assert.deepEqual(g.bag,{seed:16*(pockets-1),thread:4})
  // 168.6 kg plus 1.28 kg of inputs, replaced with 2.7 kg of chains.
  g.bag={found_eodSuit:7,found_heavyPlate:1,found_scbaPack:1,...recipeFor('chains').cost}
  const before={...g.bag}
  const heavy=quote(g,'chains',1)
  assert(heavy.after.load>heavy.after.capacity)
  assert.match(heavy.reason,/Weight/)
  assert(!heavy.token)
  pin(g,'chains')
  assert.match(atList(g),/Weight limit reached.*kg over/)
  assert(!nextCraft(g))
  assert(!g.craft('chains'))
  assert.deepEqual(g.bag,before)
})

test('Available shows a whole-stack route and Max reviews its exact, newly affordable amount',()=>{
  const game=shop({seed:16*(pockets-1),cloth:4}),app={game,selected:'thread',group:'Available'}
  const list=renderCraft(app,game).split('<aside')[0]
  assert.match(list,/class="item chosen ready" data-do="select:thread" title="Ready with 2 batches"/)
  assert.match(view(app),/data-do="recipeSize:max"[^>]*>Max 2/)
  assert(editRecipe(app,'recipeSize','max'))
  assert.match(view(app),/2 batches · 4 total/)
  assert.equal(app.craftChoice.count,2)
  assert.equal(game.stats.crafted,0)
  const stock={...game.bag}
  const token=quote(game,'thread',2).token
  game.bag.cloth=2
  assert(!send(game,'batch',token))
  assert.equal(game.bag.cloth,2)
  assert.match(view(app),/Maximum here · 1 batch · 2 total/)
  assert.match(view(app),/data-do="make:thread" data-craft-quote="~1~/)
  assert.equal(game.stats.crafted,0)
  game.bag=stock
  assert(send(game,'batch',token))
  assert.deepEqual(game.bag,{seed:16*(pockets-1),thread:4})
})

test('a Make refresh keeps the same quantity, nearby filtered row, or search if no choice remains',t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  const game=shop({cloth:8}),app={game,selected:'thread',group:'All'}
  let focused
  const control=location=>({focus(){focused=location},scrollIntoView(){},closest:()=>null})
  const list={children:[],scrollTop:400,getBoundingClientRect:()=>({top:100,bottom:280})}
  const row={...control('recipe'),parentElement:list,getBoundingClientRect:()=>({top:40,bottom:70})}
  list.children=[{},row,{}]
  const action={...control('make'),dataset:{do:'make:thread',craftQuote:'~1~2~6'}}
  const controls={'.recipes .item.chosen':row,'.craftDetail .actions [data-craft-quote]':action,'#recipeSearch':control('search')}
  const host={querySelector:key=>controls[key]}
  globalThis.document={activeElement:{...control('last'),dataset:{do:'make:thread',craftQuote:'~1~0~8'}}}
  assert(game.craft('thread'))
  refreshRecipe(app,'thread',host,()=>{})
  assert.equal(focused,'make')
  assert.equal(list.scrollTop,340)
  document.activeElement.closest=()=>({})
  refreshRecipe(app,'thread',host,()=>{})
  assert.equal(focused,'recipe','changing maximums need a fresh review')
  app.group='Available';game.bag={rag:8,wire:4,scrap:6,wood:4,herbs:3}
  const ready=recipeList(game,'Available')
  assert(ready.length>1&&!ready.some(s=>s.r.id==='thread'))
  refreshRecipe(app,'thread',host,()=>{})
  assert.equal(app.selected,ready[1].r.key??ready[1].r.id)
  game.bag={}
  refreshRecipe(app,app.selected,host,()=>{delete controls['.recipes .item.chosen']})
  assert.equal(app.selected,null)
  assert.equal(focused,'search')
})

test('fresh ingredient lots and an existing serving keep their dates through a quoted cook',()=>{
  const game=shop({freshfish:4,cookedfish:1}),app={game,selected:'cookedfish'}
  const now=game.clock
  game.perishable={freshfish:[[now+12,2],[now+540,2]],cookedfish:now+30}
  const saved=wire(game.perishable)
  assert(editRecipe(app,'recipeSize','more'))
  assert.equal(remainingExpiry(game,'freshfish',2),now+540)
  assert.match(view(app),/Use within 12 min · Remainder keeps 9 h 00 min/)
  assert.match(view(app),/New portions keep 36 h 00 min/)
  const {token}=quote(game,'cookedfish',2)
  game.p=[10,0]
  assert(!send(game,'batch',token))
  assert.deepEqual(game.perishable,saved)
  game.p=[0,0]
  assert(send(game,'batch',token))
  assert.deepEqual(game.perishable,{freshfish:now+540,cookedfish:[[now+30,1],[now+2160,2]]})
  assert.deepEqual(game.bag,{freshfish:2,cookedfish:3})
})

test('a clock jump reprices mixed ingredients without changing the live pack or honoring a stale ticket',()=>{
  const game=shop({freshfish:5}),now=game.clock
  const app={game,selected:'cookedfish',group:'Cooking'}
  game.perishable={freshfish:[[now+12,2],[now+45,1],[now+120,2]]}
  const stale=quote(game,'cookedfish',2).token
  game.clock+=12
  const before=wire(game.snapshot())
  assert.match(view(app),/2 spoiled · excluded/)
  assert.match(view(app),/Use within 33 min · Remainder keeps 1 h 48 min/)
  assert.equal(remainingExpiry(game,'freshfish',1),now+120)
  const fresh=quote(game,'cookedfish',2)
  assert.notEqual(fresh.token,stale)
  assert.deepEqual(fresh.after.bag,{freshfish:1,spoiled:2,cookedfish:2})
  assert.deepEqual(wire(game.snapshot()),before)
  assert(!send(game,'batch',stale))
  assert.match(game.messages.at(-1).text,/River fish spoiled/)
  assert(!game.bag.cookedfish)
  assert(send(game,'batch',fresh.token))
  assert.deepEqual(game.bag,fresh.after.bag)
  assert.equal(game.perishable.freshfish,now+120)
  game.clock=now+120
  assert(!game.craft('cookedfish'))
  assert.equal(game.bag.spoiled,3)
  assert.equal(game.bag.cookedfish,2)
})

test('worn shoes and their active dye stay intact when a batch cuts two different spares',()=>{
  const g=shop({trainers:3,scrap:3,tape:3})
  g.equip={feet:'trainers'}
  const worn={color:0x112233,pattern:'check'}
  g.fabrics={trainers:{...worn,spares:[{color:0x111111,pattern:'plain',n:1},{color:0x222222,pattern:'stripe',n:1}]}}
  g.garments={boots:{wear:23,dirt:41,wet:7}}
  assert.match(quote(g,'boots',3).reason,/Take off Quiet shoes or use a spare/)
  const price=quote(g,'boots',2)
  const html=renderCraft({selected:'boots'},g)
  assert.match(html,/One worn · counting spares/)
  assert.match(html,/Shared condition · 77% intact/)
  assert(send(g,'batch',price.token))
  assert.deepEqual(g.fabrics.trainers,worn)
  assert.deepEqual(g.garments.boots,{wear:23,dirt:41,wet:7})
  assert.equal(g.equip.feet,'trainers')
  assert.equal(g.bag.trainers,1)
  assert(!g.craft('boots'))
  pin(g,'boots')
  assert(shoppingPlan(g).steps.some(row=>row.key==='trainers'))
  assert(!nextCraft(g))
  assert.deepEqual(validateSurvivor(wire(g.snapshot())).fabrics.trainers,worn)
})

test('alternate preparations and ingredient links carry batch sizes, back restores filter and both scroll positions',()=>{
  const game=shop({flax:6,thread:2}),app={game,group:'Sewing',sewingFilter:'machine',selected:'found_chefJacket',recipeSearch:'outerwear thread'}
  assert(editRecipe(app,'recipeSize','more'))
  assert(editRecipe(app,'recipeSize','more'))
  const before=view(app)
  assert.match(before,/recipe:thread-flax/)
  assert.equal(methodsFor(game,'thread',2)[0].key,'thread-flax')
  assert(followRecipe(app,'thread-flax',73))
  assert.equal(app.craftChoice.count,2)
  assert(editRecipe(app,'recipeView','methods'))
  const methods=view(app)
  assert.match(methods,/recipe:thread-weaving/)
  assert.match(methods,/Spare cloth × 4/)
  assert(followRecipe(app,'thread-weaving',82,undefined,45))
  assert.equal(app.craftChoice.count,2)
  const position=app.recipeHistory.at(-1).detailTop
  const list={},details={}
  const chosen={focus(){},scrollIntoView(){},parentElement:list}
  revealRecipe({querySelector:k=>k.includes('chosen')?chosen:details},previousRecipe(app),position)
  assert.equal(list.scrollTop,82)
  assert.equal(details.scrollTop,45)
  assert.equal(view(app),methods)
  assert.equal(previousRecipe(app),73)
  assert.equal(app.group,'Sewing')
  assert.equal(app.sewingFilter,'machine')
  assert.equal(view(app),before)
  assert.deepEqual(game.bag,{flax:6,thread:2})
})

test('trail methods are escaped and repriced after replacement, and horde excludes trade methods',()=>{
  const g=shop({rush:8,braid:2})
  const row={title:'<Twine & rope>',product:'thread',cost:{rush:2},count:2,station:'hand'}
  g.trailPack={enabled:true,data:{recipes:[row]}}
  const app={game:g,selected:'thread'}
  assert(editRecipe(app,'recipeView','methods'))
  assert.match(view(app),/&lt;Twine &amp; rope&gt;/)
  assert(followRecipe(app,'pack-0',0))
  assert(!editRecipe(app,'recipeView','order'))
  assert(!planOrder(g,'pack-0',1))
  const {token}=quote(g,'pack-0',2)
  row.cost.rush=3
  assert(!send(g,'batch',token))
  assert.deepEqual(g.bag,{rush:8,braid:2})
  g.mode='horde'
  assert(!methodsFor(g,'thread',1).some(({r})=>r.trade))
  assert(!followRecipe(app,'thread-weaving',0))
  assert(!g.craft('thread-weaving'))
  assert(!planOrder(g,'thread-weaving',1))
})

test('a work order pins the variant and selected count in one personal edit and survives checkpoint and room sync',()=>{
  const game=shop({batterycase:2,parts:2}),other=shop(),app={game,selected:'cell-salvage'}
  assert(editList(game,'item~wire~0~1'))
  assert(editRecipe(app,'recipeSize','more'))
  assert(editRecipe(app,'recipeView','order'))
  const html=view(app)
  assert.match(html,/Includes 1 other target/)
  assert.match(html,/findGoods:wire/)
  assert.match(html,/Recycled casing/)
  const code=html.match(/data-do="shopping:(order~[^"]+)"/)[1]
  assert.equal(game.shopping.length,1)
  assert(send(game,'shopping',code))
  assert(!send(game,'shopping',code))
  assert.equal(game.stats.crafted,0)
  assert.match(view(app),/On your list · 2 batches/)
  assert.match(view(app),/findGoods:planning/)
  const expected=[{kind:'item',id:'wire',n:1},{kind:'recipe',id:'cell-salvage',n:2,expand:true}]
  assert.deepEqual(game.shopping,expected)
  assert.deepEqual(validateSurvivor(wire(game.snapshot())).shopping,expected)
  assert(applyFrame(other,wire(makeFrame(game)),{}))
  assert.deepEqual(other.shopping,expected)
  const update=planOrder(game,'cell-salvage',3)
  assert(editList(game,'recipe~cell-salvage~2~1'))
  assert(!send(game,'shopping',update.token))
  for(const bad of ['order~pack-0~0~0~1','order~cell~0~0~0','order~cell~0~0~01','order~cell~0~0~13','order~cell~0~0~1~1']){
    assert(!send(game,'shopping',bad))
  }
  game.shopping=Object.keys(items).slice(0,listLimit).map(id=>({kind:'item',id,n:1}))
  assert(!planOrder(game,'cell-salvage',2))
  assert.match(view(app),/List full/)
})

test('direct recipe goals protect kept stock and never automatically spend a purchase',()=>{
  const g=shop({wire:2,parts:2})
  assert(editList(g,'item~wire~0~2'))
  pin(g,'fuse',2)
  assert.deepEqual(g.shopping[1],{kind:'recipe',id:'fuse',n:2})
  assert.match(atList(g),/Keep Wire for your list/)
  assert.match(renderCraft({selected:'fuse'},g),/Uses stock on your list · Wire × 1/)
  assert(!nextCraft(g))
  assert(g.give('wire',2))
  const offer=nextCraft(g)
  assert.equal(offer.count,2)
  assert.deepEqual(g.bag,{wire:4,parts:2})
  assert(send(g,'assemble',offer.token))
  assert(!send(g,'assemble',offer.token))
  assert.deepEqual(g.bag,{wire:2,fuse:2})
  assert.deepEqual(g.shopping,[{kind:'item',id:'wire',n:2}])
})

test('a work order shows what made it into the pack and removes a stale predicted receipt',()=>{
  const g=shop({cloth:2})
  pin(g,'thread')
  const {token}=nextCraft(g)
  const receipt=makeOrderedItem(g,token)
  assert.deepEqual(receipt,{id:'thread',total:2,made:2})
  const page=()=>shoppingPage(g,new Map(),new Map(),[],{receipt})
  assert.match(page(),/Made Twine × 2/)
  assert.match(page(),/supplyInspect:thread/)
  assert(!makeOrderedItem(g,token))
  g.prepared={}
  assert.doesNotMatch(page(),/Made Twine|supplyInspect:/)
})

test('forecast works through a full pack, including the split that leaves a pocket for the ski jacket',()=>{
  const common={radio:108,slides:1,coins:1}
  for(const [key,materials,keep,turns] of [
    ['found_medicPack',{rush:16,rag:4,tape:1,sand:3,wood:1,scrap:2,wire:2},common,10],
    ['found_skiJacket',{rag:5,rapeseed:4,scrap:1,wire:1},{...common,ticket:1,diary:1,postcard:1,letter:1,ammo:1},9]
  ]){
    const game=shop({...materials,...keep})
    assert.equal(slots(game),pockets)
    pin(game,key)
    const before=wire(game.bag)
    const forecast=assemblyPlan(game)
    assert(forecast.complete,key)
    assert.equal(forecast.route.length,turns)
    assert.deepEqual(game.bag,before)
    assert.equal(game.stats.crafted,0)
    const preview=atList(game)
    assert.match(preview,new RegExp('All '+turns+' steps fit here'))
    assert.match(preview,new RegExp('Planned step '+turns+' of '+turns))
    if(key==='found_skiJacket'){
      const parts=forecast.route.map(({step,n})=>[step.key,n])
      assert.deepEqual(parts.filter(([id])=>id==='cloth'),[['cloth',2],['cloth',1]])
      assert(parts.findIndex(([id])=>id==='zipper')<parts.findIndex(([id,n])=>id==='cloth'&&n===1))
    }
    for(const {step,n,slots:used,load} of forecast.route){
      const next=nextCraft(game)
      assert.equal(next.key,step.key)
      assert.equal(next.count,n)
      assert(confirmCraft(game,next.token))
      assert(!confirmCraft(game,next.token))
      assert.equal(slots(game),used)
      assert(Math.abs(game.load-load)<1e-9)
      for(const [id,qty] of Object.entries(keep))assert.equal(game.bag[id],qty)
    }
    assert.equal(game.bag[key],1)
    assert.equal(game.shopping,undefined)
    assert(!nextCraft(game))
  }
})

test('a later blockage, unavailable lesson and lost bench are explained before a planned exchange',()=>{
  const game=shop({seed:16*(pockets-1),rag:2}),app={game,selected:'satchel'}
  assert(editRecipe(app,'recipeView','order'))
  assert.match(view(app),/Twine · Pockets full · free 1 slot/)
  assert.match(view(app),/recipe:cloth" data-recipe-count="2"/)
  assert.deepEqual(game.bag,{seed:16*(pockets-1),rag:2})
  assert(!game.shopping)
  game.bag={batterycase:2,parts:2}
  pin(game,'cell-salvage',2)
  const next=nextCraft(game)
  game.tradeskills.known=[]
  assert.match(atList(game),/Study Electrical salvage/)
  assert(!confirmCraft(game,next.token))
  game.tradeskills.known=['salvage']
  game.p=[10,0]
  assert.match(atList(game),/Workbench required/)
  assert(!confirmCraft(game,next.token))
  assert.equal(game.stats.crafted,0)
})

test('keyboard confirmation and double taps cannot trigger the next recipe after the panel changes',()=>{
  const repeat=journalClickGuard(),tap=timeStamp=>({timeStamp,detail:1,clientX:54,clientY:30})
  assert(!repeat('batch:thread',tap(100)))
  assert(repeat('make:satchel',tap(205)))
  assert(!repeat('make:satchel',tap(680)))
  for(const cmd of ['make:thread','batch:thread','reclaim:fuse~coilPhone','assemble:cloth~2~2~0']){
    const key={code:'Enter',repeat:true,target:{dataset:{do:cmd}},preventDefault(){this.blocked=true}}
    assert(navigateMenu(null,{id:'confirm'},key)&&key.blocked)
  }
})

test('a suggested substitute covers a shortage only after the player explicitly chooses the second method',()=>{
  const g=shop({cloth:2,flax:2}),app={game:g,selected:'satchel'}
  assert(editRecipe(app,'recipeView','order'))
  assert.match(view(app),/Review Flax stems/)
  assert(!g.shopping)
  pin(g,'satchel')
  const option=()=>{
    const plan=shoppingPlan(g)
    return componentOption(g,plan,assemblyPlan(g,plan).shop)
  }
  const {r,n,saved}=option()
  assert.equal(r.key,'thread-flax')
  assert.equal(n,1)
  assert.deepEqual(saved,[['rag',1]])
  assert.match(atList(g),/supplyRecipe:thread-flax" data-recipe-count="1"/)
  assert.equal(g.shopping.length,1)
  assert.equal(nextCraft(g).key,'thread','the original method remains selected until the player chooses')
  // The advice must not sacrifice an existing goal, even when the
  // alternate preparation could run directly in the recipe catalogue.
  assert(editList(g,'item~flax~0~1'))
  assert(!option())
  assert(editList(g,'item~flax~1~0'))
  assert(followRecipe(app,r.key,88,n))
  assert.match(view(app),/shopping:recipe~thread-flax~0~1/)
  assert(editList(g,'recipe~thread-flax~0~1'))
  assert.equal(previousRecipe(app),88)
  assert(!option())
  assert.equal(shoppingPlan(g).missing,0)
  assert.deepEqual(g.bag,{cloth:2,flax:2})
  const keys=[]
  for(let i=0;i<2;i++){
    const choice=nextCraft(g)
    keys.push(choice.key)
    assert(confirmCraft(g,choice.token))
  }
  assert.deepEqual(keys,['thread-flax','satchel'])
  assert.deepEqual(g.bag,{satchel:1,thread:1})
  assert(!g.shopping)
})

test('a multi-job forecast follows the new order when a shared material is split and reused',()=>{
  const g=shop()
  for(const key of ['found_highTops','carrotCoins','lentilSoup'])pin(g,key,2)
  g.bag=Object.fromEntries([...shoppingPlan(g).need].map(([id,v])=>[id,v.wanted]))
  // Preserve the constrained route that forces a split job.
  g.bag.radio=108
  const preview=assemblyPlan(g)
  assert(preview.complete)
  assert(preview.route.filter(s=>s.step.key==='thread').length>1)
  for(const {step,n,slots:after} of preview.route){
    const choice=nextCraft(g)
    assert.equal(choice.key,step.key)
    assert.equal(choice.count,n)
    assert(send(g,'assemble',choice.token))
    assert.equal(slots(g),after)
  }
  assert(!g.shopping)
  for(const id of ['found_highTops','carrotCoins','lentilSoup'])assert.equal(g.bag[id],2*recipeFor(id).n)
})

test('rejection of the first predicted craft clears private counters, experience and inventory in the next frame',()=>{
  const host=shop({parts:4,wire:2,scrap:2}),client=shop(),observer=shop(),tx={},rx={},other={}
  const frame=()=>JSON.parse(encodeFrame(host,tx).raw)
  pin(host,'cell',2)
  assert(applyFrame(client,frame(),rx))
  makeFrame(observer,other)
  const token=quote(client,'cell',2).token
  const request=menuAction('batch',token)
  assert(confirmRecipe(client,'batch',token))
  assert.equal(client.prepared.cell,2)
  assert.equal(client.skills.craft,8)
  assert(!client.shopping)
  host.p=[10,0]
  assert(!action(host,request))
  refreshAfterAction(tx,request)
  const rejected=frame()
  assert.equal(rejected.seq,2)
  assert.equal(rejected.pack.prepared,undefined)
  assert.deepEqual(rejected.skills,{})
  assert.equal(rejected.stats.crafted,0)
  const separate=makeFrame(observer,other)
  for(const field of ['shopping','skills','stats','pack'])assert.equal(separate[field],undefined)
  assert(applyFrame(client,rejected,rx))
  assert.equal(client.prepared,undefined)
  assert.deepEqual(client.skills,host.skills)
  assert.deepEqual(client.bag,host.bag)
  assert.deepEqual(client.shopping,host.shopping)
  assert.equal(client.stats.crafted,0)
  host.p=[0,0]
  assert(applyFrame(client,frame(),rx))
  assert.equal(quote(client,'cell',2).token,token)
  assert(action(host,request))
  refreshAfterAction(tx,request)
  assert(applyFrame(client,frame(),rx))
  assert.deepEqual(client.bag,{cell:2})
  assert.equal(client.prepared.cell,2)
  assert.equal(client.stats.crafted,2)
  assert.equal(client.skills.craft,8)
  assert(!client.shopping)
})

test('a fresh survivor can plan two twine batches, find the missing shirt and make just the affordable batch',()=>{
  const game=world({mode:'survival',testKit:false})
  game.readyAtSpawn()
  const app={game,group:'All',recipeSearch:'Twine'}
  const before={...game.bag}
  assert(editRecipe(app,'recipeSize','more'))
  assert.equal(app.selected,'thread')
  assert(editRecipe(app,'recipeView','order'))
  const preview=view(app)
  assert.match(preview,/findGoods:rag"/)
  assert.match(preview,/Old shirt<small>Find 1/)
  assert(editList(game,preview.match(/data-do="shopping:(order~[^"]+)"/)[1]))
  const list=atList(game)
  assert.match(list,/Ready for 1 of 2 batches/)
  assert.deepEqual(game.bag,before)
  assert(confirmCraft(game,list.match(/data-do="assemble:([^"]+)"/)[1]))
  assert.equal(game.bag.thread,2)
  assert.equal(game.shopping[0].n,1)
  assert(!nextCraft(game))
  assert.equal(shoppingPlan(game).need.get('rag').left,1)
  app.group='Available'
  assert(followRecipe(app,'cloth',0,1))
  assert.equal(app.group,'All')
  assert.equal(app.selected,'cloth')
  assert.match(view(app),/Old shirt/)
})
