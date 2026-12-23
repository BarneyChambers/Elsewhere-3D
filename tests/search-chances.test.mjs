import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {items} from '../src/items.js'
import {fixtureStock} from '../src/stock/fixtures.js'
import {extrasFor} from '../src/stock/extras.js'
import {shelfProfile,shelfProfiles} from '../src/stock/shelf-profiles.js'
import {specialtyFor,specialties} from '../src/stock/specialties.js'
import {extraDraw} from '../src/skills.js'
import {tableRates} from '../src/stock/drop-table.js'
import {harvests} from '../src/stock/gathering.js'
import {vehicleStock} from '../src/stock/transport.js'
import {ranges,uniformStock,byVenue,byBusiness,spareChance} from '../src/stock/workwear.js'
import {compareChances,combineChances,atLeast,quantities,uniformChances} from '../src/stock/search-chances.js'
import {percent,chancePanel} from '../src/stock/chance-panel.js'

const close=(a,b,label)=>assert.ok(Math.abs(a-b)<1e-10,(label||'probability')+' expected '+b+', got '+a)
test('all weighted distributions match the designer view for every Forage level and preserve quantity',()=>{
  const tables=[...Object.values(specialties),...Object.values(harvests),...Object.values(vehicleStock)]
  const skillRates=new Map()
  for(let skill=0;skill<=10;skill++){
    for(const t of tables)skillRates.set(t,tableRates(t,skill))
    const seen=new Set()
    for(const id of Object.keys(items)){
      const rows=compareChances(id,skill)
      for(const [i,row] of rows.entries()){
        assert(row.one>0&&row.one<=1&&row.three<=1)
        if(i)assert(row.three<=rows[i-1].three)
        close(row.three,1-(1-row.one)**3,id)
        if(!row.table)continue
        const rates=skillRates.get(row.table)[id]
        close(rates.units,row.mean,id)
        close(rates.chance,row.one,id)
        seen.add(row.table)
      }
    }
    assert.equal(seen.size,tables.length)
  }
})

test('a packed pair arrives together even when the same supply can be picked loose',()=>{
  const table={draws:[1,1],stock:{apple:1,pear:1},
    extra:{chance:.6,choices:[{weight:1,items:{apple:2}},{weight:2,items:{pear:3}}]}}
  const row=quantities(table,'apple')
  for(const [k,p] of [.4,.4,.1,.1].entries())close(row[k],p)
  close(atLeast(row,2),.2)
  close(atLeast(row,3),.1)
  close(atLeast(row,4),0)
  const twice=combineChances(row,row)
  close(atLeast(twice,2),.52)
  close(atLeast(twice,6),.01)
  // The parcel gives two. Otherwise both the first and skill picks must hit.
  close(atLeast(quantities(table,'apple',10),2),.2+.8*.48*.5*.5)
  close(atLeast(quantities({...table,kind:'woodland'},'apple',10),2),.2)
  close(atLeast(quantities(table,'unknown',10),1),0)
})

test('clothing odds include repeated presets, restricted slot draws, duplicates among spares and workplace availability',()=>{
  const jacket='found_chefJacket'
  const partial={presets:[19,19,20],slots:['body','legs','feet','head'],limit:1,spares:['chefJacket','chefJacket','ushanka']}
  const p=uniformChances(partial)
  close(p[jacket],1/6+(1-1/6)*spareChance*2/3)
  close(p.found_ushanka,spareChance/3)
  const a=compareChances(jacket,0,2)
  assert.equal(a.length,1)
  assert.equal(a[0].one,0)
  assert.equal(a[0].three,1)
  assert.deepEqual(a,compareChances(jacket,10,2))
  const high=compareChances('found_highVis').find(r=>r.key==='event')
  close(high.one,ranges.event.chance*high.p)
  assert.equal(compareChances('found_hoodie').find(r=>r.key==='hall').availability,1)
  const wardrobe=uniformChances(ranges.wardrobe)
  assert(Object.values(wardrobe).every(p=>p>0&&p<=1))
  for(const [workwear,line] of Object.entries(ranges)){
    const key=t=>Object.keys(t).find(k=>t[k]===workwear)
    const f={room:'shop',id:'shop/'+workwear,business:key(byBusiness)??'house',workwear,
      venue:key(byVenue),fitting:['wardrobe','hall','shoes','rail'].includes(workwear)?'wardrobe':'cabinet'}
    const expected=uniformChances(line)
    for(let seed=0;seed<64;seed++)for(const id of Object.keys(uniformStock(f,seed)||{}))assert(expected[id]>0,id)
  }
})

test('quantity controls track the remaining order without asking for hidden stock or claiming a guaranteed result',()=>{
  const g=world({testKit:false})
  g.bag={chocolate:2}
  g.shopping=[{kind:'item',id:'chocolate',n:5}]
  g.peekLoot=()=>assert.fail('revealed contents')
  const html=chancePanel(g,'chocolate')
  assert.match(html,/value="3" selected>3 · list/)
  assert.match(html,/Forage level 0/)
  assert.match(chancePanel(g,'found_toque'),/clean set/)
  assert.equal(chancePanel(g,'comet'),'')
  for(const k of [0,-1,100,1.5,'1',NaN])assert.deepEqual(compareChances('apple',4,k),[])
  assert.deepEqual(compareChances('constructor'),[])
  assert.deepEqual([0,.000042,.195,.99995,1].map(percent),['0%','<0.1%','19.5%','>99.9%','100%'])
})

test('every ordinary fitting lists the live handful and its own extra draw',()=>{
  const unique=new Set()
  for(const {type,key,name,source,profile} of shelfProfiles){
    const pool=fixtureStock(source)
    assert(pool&&name&&!name.includes('undefined'))
    assert(!specialtyFor(source))
    assert(!unique.has(type+'/'+key))
    unique.add(type+'/'+key)
    assert.equal(shelfProfile(pool,source.fitting),profile)
    const {chance}=extrasFor(source,pool)
    for(const id of new Set(pool)){
      assert(Object.hasOwn(items,id))
      const p=pool.filter(k=>k===id).length/pool.length
      for(const level of [0,10]){
        const distribution=quantities(profile,id,level)
        const mean=distribution.reduce((sum,v,i)=>sum+v*i,0)
        close(mean,p*(1.5+extraDraw(level)+chance*(id==='coins'?4:1)),key+' '+id)
        close(distribution[0],((1-p)+(1-p)**2)/2*(1-extraDraw(level)*p)*(1-chance*p))
        close(distribution.reduce((sum,v)=>sum+v,0),1)
      }
    }
  }
  assert.equal(unique.size,142)
})

test('extra picks of coins yield stacks and a dedicated till covers only a missed coin pick',()=>{
  const pool=['coins','coins','water']
  const counter=shelfProfile(pool,'counter'),till=shelfProfile(pool,'till')
  const loose=quantities(counter,'coins'),cash=quantities(till,'coins')
  const mean=a=>a.reduce((sum,v,i)=>sum+v*i,0)
  close(mean(loose),1+counter.chance*2/3*4)
  assert(loose[0]>0)
  close(mean(cash),4.5)
  close(cash[0],0)
  close(atLeast(cash,8),.5*(2/3)**3/5)
  close(mean(quantities(shelfProfile(['water'],'till'),'coins')),2.5)
})

test('everyday comparisons distinguish the fitting and keep the long list folded',()=>{
  const g=world({testKit:false}),html=chancePanel(g,'water')
  assert.match(html,/Compare \d+ more/)
  assert.equal(html.split('<details><summary>')[0].match(/scope="row"/g).length,5)
  const rows=compareChances('milk')
  const shops=rows.filter(r=>r.type==='Shop')
  assert(shops.find(r=>r.key==='grocery_shelf').one>shops.find(r=>r.key==='grocery_pallet').one)
  assert(rows.some(r=>r.type==='Home'||r.key==='pantry'))
  assert(compareChances('rice').some(r=>r.type==='Kitchen'))
  assert.match(html,/data-stock-type/)
})
