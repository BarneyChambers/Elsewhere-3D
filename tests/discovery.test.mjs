import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {items,recipes} from '../src/items.js'
import {ingredients,dishes} from '../src/provisions.js'
import {goods} from '../src/goods.js'
import {addStock} from '../src/local-stock.js'
import {recipeList,recipeState} from '../src/recipe-panel.js'
import {rationBatch,sip,gripOffset} from '../src/food-props.js'
import {keepPrint,validPrint,printLimit,journalPoint,alarmSetting,nextRing} from '../src/finds.js'
import {localCounter,marketDay,exchange,quote,saleList,countersNearby} from '../src/trade.js'
import {lookThrough,markView,opticFov,surveyPoint,zoomGlasses} from '../src/optics.js'
import {packing} from '../src/packing.js'
import {takeNearby,vicinity} from '../src/vicinity.js'
import {scarfMesh} from '../src/outerwear.js'

function shop(){
  const t=flat(),station={id:'23',counter:true,p:[[-4,-4],[4,-4],[4,4],[-4,4]],y:0,
    door:[0,-4],box:[-4,-4,4,4],name:'23 North Street'}
  const shop={id:'23/shelf',kind:'food',room:'23',y:1.37,p:[.4,-2],name:station.name,
    place:'grocery',fitting:'shelf',counter:true}
  const near={id:'26/shelf',room:'26',kind:'home',fitting:'shelf',place:'cards',p:[13,0],y:1.37,name:'26 North Street'}
  const far={...near,id:'81/shelf',room:'81',p:[42,-7],name:'81 North Street'}
  const paper={id:'23/display',room:'23',kind:'display',fitting:'table',pickup:'letter',p:[0,-1],y:.88,name:'Sealed letter'}
  t.rooms=[station];t.containers=[shop,near,far,paper]
  const g=world({testKit:false},t)
  g.room=station;g.bag={}
  return {g,t,shop,paper,near,far}
}

test('the kitchen yields the advertised batches, preserves recipes and shows the meal in the hand',()=>{
  const ids=new Set([...ingredients,...dishes,...goods].map(([k])=>k))
  assert.equal(ids.size,48)
  for(const id of ids)assert(items[id]?.note&&Number.isFinite(items[id].weight))
  for(const [id,,,,,,,cost,n=1,hot=true] of dishes){
    const g=world({testKit:false})
    g.bag={...cost}
    const r=recipes.find(t=>t.id===id)
    assert.deepEqual(r.cost,cost);assert.equal(r.n,n)
    assert.equal(recipeState(g,r).cold,hot)
    if(hot){
      assert(!g.craft(id));assert.deepEqual(g.bag,cost)
      g.structures.push({p:[1,1],type:'fire',until:g.clock+70})
    }
    assert(!recipeState(g,r).reason)
    assert(recipeList(g,'Available').some(e=>e.r===r))
    assert(g.craft(id))
    assert.deepEqual(g.bag,{[id]:n})
    assert.equal(g.prepared[id],n)
    const next=world({saved:structuredClone(g.snapshot())})
    assert.equal(next.prepared[id],n)
    assert(next.use(id))
    assert.equal(next.gesture.item,id)
    assert.equal(next.gesture.drink,sip(id))
  }
  for(const it of Object.values(items).filter(i=>i.group==='Provisions'&&!i.ingredient)){
    const b=rationBatch(it.id)
    assert(b.data.every(Number.isFinite)&&b.indices.length>0,it.id)
    assert(gripOffset(it.id)>0)
  }
  assert(!sip('tomato')&&sip('latte')&&sip('juice'))
})

test('named stock is stable per fixture and supplements existing loot without rolling a full extra container',()=>{
  const places=['meal','traveller','letters','garden','radio','medic','birdwatch','sewingRoom','clocks','cards','lateShow','bottling','pieDay','departure','painter','seedlings',
    'coffee','pub','restaurant','grocery','bakery','butcher','medical','clothes','salon','electronics','auto','hardware','office','civic','books','school','florist','gift','farm','transit','hotel','bank']
  for(const place of places)for(let n=0;n<96;n++){
    const f={place,id:'home/'+n,fitting:'shelf'}
    const a=addStock(f,{matches:2},725)
    assert.deepEqual(a,addStock(f,{matches:2},725))
    assert(a.matches>=2&&Object.values(a).reduce((s,v)=>s+v)>2)
    for(const k in a)assert(items[k]&&Number.isInteger(a[k]),place+' / '+k)
  }
  const types=new Set()
  for(let i=0;i<120;i++){
    const boot={vehicle:'car',id:'boot/'+i,storage:true,kind:'car'}
    for(const id of Object.keys(addStock(boot,{},225)))types.add(id)
  }
  assert(types.has('wrench')&&types.has('fuel'))
  assert.deepEqual(addStock({storage:true,kind:'bag',id:'stash'},{},1),{})
})

test('vicinity previews never write notes. A real pickup opens one distinct unsearched address, saved and redeemed just once',()=>{
  const {g,paper,far,t}=shop()
  for(let i=0;i<2;i++)assert.deepEqual(vicinity(g).find(x=>x.f.id===paper.id).bag,{letter:1})
  assert.equal(g.finds.length,0);assert.deepEqual(g.cache,{})
  g.openLoot(paper)
  assert.equal(g.bag.letter,1)
  assert.deepEqual(g.cache[paper.id],{})
  assert(!takeNearby(g,paper.id,'letter'))
  assert.equal(g.finds.length,1)
  assert.equal(g.finds[0].target.name,far.name)
  const lead=g.finds[0].target
  const pinned=journalPoint(g,'n0');pinned[0]++
  assert.deepEqual(journalPoint(g,'n0'),far.p)
  const h=world({saved:structuredClone(g.snapshot())},t)
  assert.deepEqual(h.peekLoot(paper),{})
  assert(!h.cache[lead.id]&&!h.finds[0].found)
  const preview=h.peekLoot(far)
  assert(!h.finds[0].found)
  for(const [k,n] of Object.entries(lead.goods))assert(preview[k]>=n)
  h.reveal(far);assert(h.finds[0].found)
  assert.deepEqual(h.cache[far.id],preview)
  h.cache[far.id]={}
  assert.deepEqual(h.peekLoot(far),{})
  h.drop('letter');const dropped=h.drops.at(-1);h.transfer(dropped,'letter')
  assert.equal(h.finds.length,1)
})

test('a full pack never consumes a physical object, and a tin is only opened if both outputs fit',()=>{
  const {g,paper}=shop()
  g.bag={radio:12}
  let panel
  g.onPanel=id=>{panel=id}
  g.openLoot(paper)
  assert.equal(panel,'loot')
  assert.equal(g.cache[paper.id].letter,1);assert(!g.finds.length)
  g.bag={radio:11,firstbox:1}
  assert(!g.use('firstbox'));assert.equal(g.bag.firstbox,1)
  g.give('radio',-1);assert(g.use('firstbox'))
  assert.equal(g.bag.bandage,2);assert.equal(g.bag.tablets,1)
  assert(!g.bag.firstbox)
  g.bag={sewing:1};assert(g.use('sewing'));assert.deepEqual(g.bag,{thread:3})
})

test('the pocket watch wakes at the next occurrence across midnight and never extends a short or interrupted rest',()=>{
  const {g}=shop()
  assert(!alarmSetting(g,12));g.bag.watch=1
  assert(!alarmSetting(g,1440));assert(!alarmSetting(g,12.34))
  g.clock=1430
  assert(alarmSetting(g,9));assert.equal(nextRing(g),1449)
  assert.equal(g.sleep(240),19);assert.equal(g.date,'00:09')
  assert.equal(nextRing(g),1449+1440)
  assert.equal(g.sleep(30),30)
  g.give('watch',-1);assert.equal(nextRing(g),Infinity)
  g.give('watch');assert(alarmSetting(g,40))
  g.water=0;assert.equal(g.sleep(240),0)
  assert(alarmSetting(g,-1));assert.equal(nextRing(g),Infinity)
})

test('a wardrobe scarf can stay on with a jacket. The cloth geometry fits each character rig',()=>{
  for(const name of ['hiker','fisherman','female-mechanic']){
    const mesh=scarfMesh(name);mesh.computeBoundingBox()
    assert(mesh.boundingBox.min.y>=1&&mesh.boundingBox.max.y<=1.65)
    assert(mesh.attributes.position.array.every(Number.isFinite))
    mesh.dispose()
  }
  const {g}=shop()
  g.bag={jacket:1,scarf:1}
  assert(g.use('scarf')&&g.use('jacket'))
  assert.equal(g.equip.neck,'scarf');assert.equal(g.equip.body,'jacket')
  assert.equal(packing(g).used,0)
  assert(g.drop('scarf'));assert(!g.equip.neck)
})

test('a wrench stays with its owner, needs scrap, and cannot take a car past field condition or repair on the move',()=>{
  const t=flat();t.vehicles=[{p:[0,-2.96],yaw:0,id:'v',y:0,model:2}]
  const g=world({testKit:false},t),car=g.vehicles.v
  g.bag={wrench:1,scrap:2};car.hp=44;car.dents=[.15,.72]
  assert(g.use('wrench'));assert.equal(car.hp,58)
  assert(car.dents[1]<.72)
  car.v=2;assert(!g.use('wrench'));assert.equal(g.bag.scrap,1)
  car.v=0;assert(g.use('wrench'));assert.equal(car.hp,65)
  g.give('scrap');assert(!g.use('wrench'));assert.equal(g.bag.wrench,1)
  assert.equal(g.bag.scrap,1)
  car.hp=0;g.bag={wrench:1};assert(!g.use('wrench'))
  const boot=g.bootSource();g.cache[boot.id]={scrap:1}
  assert(g.serviceVehicle('wrench',boot));assert.equal(car.hp,14)
  assert.deepEqual(g.cache[boot.id],{})
})

test('exchange quotes apply capacity and wallet, honour inventory, cap daily supply and persist across saves',()=>{
  const {g,shop:f,t}=shop()
  const a=marketDay(g,f)
  assert.equal(Object.keys(a.shelf).length,6);assert.deepEqual(a,marketDay(g,f))
  assert.equal(localCounter(g),f);assert.equal(countersNearby(g)[0],f)
  assert.deepEqual(g.trades,{})
  const k=Object.keys(a.shelf)[0]
  assert(!a.shelf[a.wanted]);assert(!exchange(g,k))
  assert(!exchange(g,'__proto__'))
  g.bag={radio:11,coins:75}
  assert(!exchange(g,k));assert.equal(g.bag.coins,75)
  g.bag={coins:75,[a.wanted]:1,scarf:1};g.equip={neck:'scarf'}
  assert(!saleList(g).includes('scarf'))
  assert(!exchange(g,'scarf',true))
  const bid=quote(g,a,a.wanted,true)
  assert(exchange(g,a.wanted,true));assert.equal(g.bag.coins,75+bid.amount)
  assert(!exchange(g,a.wanted,true))
  for(let i=0;i<a.shelf[k];i++)assert(exchange(g,k))
  assert(!exchange(g,k))
  const after=marketDay(g,f)
  assert.equal(after.float+g.bag.coins,75+a.float)
  const h=world({saved:structuredClone(g.snapshot())},t);h.room=g.room
  assert.deepEqual(marketDay(h,f),after)
  h.clock+=1440;assert.equal(marketDay(h,f).day,a.day+1)
  h.p=[10,0];assert(!exchange(h,k,true))
})

test('field glasses zoom optically and only mark an actual surface in streamed terrain',()=>{
  const g=world({testKit:false})
  assert(!lookThrough(g));g.bag.binoculars=1
  assert(lookThrough(g))
  assert.equal(g.glasses,4)
  assert(opticFov(57,4)<opticFov(57,2))
  for(let n=0;n<20;n++)zoomGlasses(g,1)
  assert.equal(g.glasses,10)
  g.pitch=-.44;assert(!surveyPoint(g));assert(!markView(g))
  g.pitch=.08
  assert(markView(g));assert(g.marker[1]<-17&&g.marker[1]>-23)
  g.glasses=0;g.air=true;assert(!lookThrough(g));assert(!markView(g))
})

test('camera roll accepts small JPEGs, survives saves, refuses HTML and cannot evict an older print',()=>{
  const {g,t}=shop()
  const jpeg='data:image/jpeg;base64,/9j/'+('ABCD'.repeat(45))
  assert(!keepPrint(g,jpeg));g.bag={camera:1,compass:1}
  assert(g.use('compass'))
  assert(!validPrint(jpeg+'" onerror="'))
  assert(!validPrint('data:text/html;base64,AA'))
  assert(!validPrint(jpeg.repeat(300)))
  for(let i=0;i<printLimit;i++){
    g.p[0]=i
    assert(keepPrint(g,jpeg))
  }
  assert(!keepPrint(g,jpeg))
  const h=world({saved:structuredClone(g.snapshot())},t)
  assert.equal(h.prints.length,printLimit)
  assert.deepEqual(journalPoint(h,'p0'),[0,0])
  assert.deepEqual(journalPoint(h,'home'),[0,0])
  assert.equal(journalPoint(h,'p1')[0],1)
  assert(!journalPoint(h,'n-1'))
})
