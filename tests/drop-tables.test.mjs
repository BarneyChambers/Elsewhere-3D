import test from 'node:test'
import assert from 'node:assert/strict'
import {stockFor,addStock} from '../src/local-stock.js'
import {items} from '../src/items.js'
import {specialties,venueLines,businessLines,freightLines,salesFittings,specialtyFor,stockName,fittingsByLine} from '../src/stock/specialties.js'
import {drawTable,tableRates} from '../src/stock/drop-table.js'
import {implementsByUse,implementUse} from '../src/stock/equipment.js'
import {contentCatalogue,checkContent} from '../tools/content-catalogue.mjs'
import {checkSource} from '../tools/stock-audit.mjs'

function sample(table,id,seed,skill=0){
  const bag={}
  drawTable(table,id,seed,skill,(item,n)=>bag[item]=(bag[item]||0)+n)
  return bag
}
const counter={id:'Leith/shelf',fitting:'shelf',business:'optician',place:'medical',kind:'medical'}
const close=(got,want,tolerance=1e-10)=>assert.ok(Math.abs(got-want)<tolerance,got+' vs '+want)
test('each business and installed venue has a real shelf with its own draws, tools and bundles',()=>{
  const all=new Set()
  for(const [field,lines] of [['business',businessLines],['venue',venueLines]]){
    for(const [key,expected] of Object.entries(lines)){
      const f={...counter,[field]:key}
      const table=specialties[expected],rates=tableRates(table)
      all.add(expected)
      for(const fitting of salesFittings){
        const source={...f,fitting}
        const department=fittingsByLine[expected]?.[fitting]
        assert.equal(specialtyFor(source),department??expected)
        const actual=department?tableRates(specialties[department]):rates
        for(let i=0;i<12;i++){
          const bag=stockFor(source,i)
          checkSource(source,bag,i)
          const allowed=implementsByUse[implementUse(source)]??[]
          for(const id of Object.keys(bag))assert.ok(actual[id]||allowed.includes(id),expected+' / '+id)
        }
      }
    }
  }
  for(const overrides of Object.values(fittingsByLine))for(const key of Object.values(overrides))all.add(key)
  for(const [stock,key] of Object.entries(freightLines)){
    const f={id:'freight',kind:'tools',place:'hardware',stock,fitting:'pallet'}
    assert.equal(specialtyFor(f),key)
    assert.equal(specialtyFor({...f,fitting:'cabinet'}),undefined)
    for(let i=0;i<32;i++)checkSource(f,stockFor(f,i),i)
    all.add(key)
  }
  assert.deepEqual(all,new Set(Object.keys(specialties)))
})

test('place, signage, room name and skill cannot bypass a physical use or a contract',()=>{
  for(const fitting of ['wardrobe','fridge','counter','bookcase','clothing','washbasin','locker','files','till','trunk','desk'])
    assert.equal(specialtyFor({...counter,fitting}),undefined)
  for(const change of [{issue:'police'},{post:true},{metro:true},{company:0},{company:7},{vehicle:true},
    {storage:true},{type:'stash'},{pickup:'soap'},{reserve:'depot'},{stall:'fish'}])
    assert.equal(specialtyFor({...counter,...change}),undefined)
  assert.equal(specialtyFor({...counter,business:'constructor',venue:'__proto__'}),undefined)
  assert.equal(specialtyFor({...counter,fitting:'cabinet'}),'optician')
  assert.equal(specialtyFor({...counter,fitting:'cabinet',workwear:'medical'}),undefined)
  assert.equal(specialtyFor({...counter,venue:'pottery'}),'pottery')
  for(let i=0;i<600;i++){
    const actual=stockFor(counter,i,10)
    assert.deepEqual(actual,stockFor({...counter,place:'hardware',name:'Fire station'},i,10))
    for(const item of ['fw115','serum','kit','fuel','comet','ammo'])assert.ok(!actual[item])
    const cycle=stockFor({...counter,business:'bicycle',place:'auto'},i,10)
    for(const item of ['fuel','service','spare','jack','chains','serum'])assert.ok(!cycle[item])
  }
  assert.deepEqual(addStock(counter,{comet:2,fw173:1,cloth:2},135),{cloth:2})
  assert.throws(()=>checkSource(counter,{cloth:1,serum:1}),/serum/)
  assert.throws(()=>checkSource(counter,{fw115:1}),/fw115/)
})

test('labels reveal the department without replacing street addresses, clothing or authored finds',()=>{
  const display={...counter,fitting:'displayCase',name:'Display case'}
  assert.equal(stockName(display),'Glasses display')
  assert.equal(stockName({...display,issueName:'Clinical uniform'}),'Clinical uniform')
  assert.equal(stockName({...display,pickup:'lens',name:'A lens'}),'A lens')
  assert.equal(stockName({...counter,name:'21 North Road'}),'21 North Road')
  assert.equal(stockName({...display,fitting:'till',name:'Till'}),'Till')
  assert.equal(stockName({...display,venue:'gelato'}),'Confectioner')
})

test('a jewellery case always shows a watch or a wearable piece of jewellery, never repair parts',()=>{
  const f={...counter,business:'jewelry',place:'gift',fitting:'displayCase'}
  for(let seed=0;seed<250;seed++){
    const bag=stockFor(f,seed)
    assert.ok(Object.keys(bag).some(id=>id==='watch'||['jewellery','wrist'].includes(items[id].slot)))
    assert.ok(!bag.wire&&!bag.parts)
  }
})

test('weights, independent bundles, conditional quantities and forage agree with exact chances',()=>{
  const table={draws:[1,2],stock:{soap:3,thread:1},extra:{chance:.5,choices:[
    {weight:3,items:{soap:2,cloth:1}},{weight:1,items:{needle:1,thread:3}}]}}
  const plain=tableRates(table)
  close(plain.soap.perDraw,.75)
  close(plain.soap.chance,1-(.25+.25**2)/2*(1-.375))
  close(plain.soap.units,1.5*.75+.375*2)
  close(plain.needle.chance,.125)
  close(plain.needle.units,.125)
  close(plain.thread.units,1.5*.25+.125*3)
  for(const level of [0,10]){
    const rates=tableRates(table,level),found={},counts={},trials=25000
    for(let i=0;i<trials;i++){
      const id='counter/'+i
      const bag=sample(table,id,71,level)
      if(bag.cloth)assert.ok(bag.soap>=2&&!bag.needle)
      if(bag.needle)assert.ok(bag.thread>=3&&!bag.cloth)
      for(const [id,n] of Object.entries(bag)){
        found[id]=(found[id]||0)+1
        counts[id]=(counts[id]||0)+n
      }
    }
    for(const [id,{chance,units}] of Object.entries(rates)){
      close(found[id]/trials,chance,.015)
      close(counts[id]/trials,units,.032)
    }
  }
})

test('a new bonus never displaces stock, a skilled search keeps prior finds and every row is reachable',()=>{
  for(const [key,table] of Object.entries(specialties)){
    const base={draws:table.draws,stock:table.stock}
    const reached=new Set(),rates=tableRates(table)
    for(const id of Object.keys(rates)){
      assert.ok(items[id]&&rates[id].chance>0&&rates[id].chance<=1)
      assert.ok(rates[id].units+1e-10>=rates[id].chance)
    }
    for(let i=0;i<600;i++){
      const id='Counter/'+i,stock=sample(table,id,314),ordinary=sample(base,id,314),trained=sample(table,id,314,10)
      for(const [k,n] of Object.entries(ordinary))assert.ok(stock[k]>=n)
      for(const [k,n] of Object.entries(stock)){
        reached.add(k)
        assert.ok(trained[k]>=n)
      }
    }
    assert.deepEqual(reached,new Set(Object.keys(rates)),key)
  }
})

test('draft validation rejects broken or misplaced working stock at its exact field',()=>{
  for(const [path,change] of [
    [/optician.stock.cloth/,d=>d.specialties.optician.stock.cloth=0],
    [/optician.draws/,d=>d.specialties.optician.draws=[3,1]],
    [/optician.tools/,d=>d.specialties.optician.tools='patrol'],
    [/optician.extra.chance/,d=>d.specialties.optician.extra.chance=1.2],
    [/choices\[0\].weight/,d=>d.specialties.optician.extra.choices[0].weight=1.5],
    [/choices\[0\].items/,d=>d.specialties.optician.extra.choices[0].items={cloth:10,lens:4}],
    [/restricted item comet/,d=>d.specialties.optician.extra.choices[0].items.comet=1],
    [/restricted item fw115/,d=>d.specialties.optician.stock.fw115=2],
    [/unknown reference missing/,d=>d.specialties.optician.stock.missing=1],
    [/businessLines.optician/,d=>d.businessLines.optician='cold'],
    [/fittingsByLine/,d=>d.fittingsByLine.stables.till='prescriptions'],
    [/salesFittings/,d=>d.salesFittings.push('till')]
  ]){
    const content=contentCatalogue()
    change(content.supply.departments)
    assert.throws(()=>checkContent(content),path)
  }
})
