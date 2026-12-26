import {areas,dressingOrder} from '../src/care.js'
import {cycles} from '../src/cycles/catalogue.js'
import {vehicleStock,bodyLoads,cycleLoads,companyRuns} from '../src/stock/transport.js'
import {recordings} from '../src/recordings.js'
import {personalCargo} from '../src/delivery.js'
import {salvage,materials} from '../src/salvage.js'
import {paperStories} from '../src/papers.js'
import {souvenirs} from '../src/souvenirs.js'
import {displays} from '../src/stock/displays.js'
import {counterModel} from '../src/item-models/counter.js'
import {hasDisplayModel} from '../src/display-models.js'
import {harvests} from '../src/stock/gathering.js'
import {compatible} from '../src/message-format.js'
import {glyphs} from '../src/icons.js'
import {validRules} from '../src/world-rules.js'
import {modes} from '../src/play-glossary.js'
import {outfits} from '../src/survivor.js'
import {works} from '../src/underworld-branch.js'
import {storySigns,roomNames} from '../src/underworld-hall.js'

import {presets} from '../src/wardrobe/catalogue.js'
import {recoverable} from '../src/wardrobe/ratings.js'
import {byBusiness,byVenue,ranges} from '../src/stock/workwear.js'
import {specialties,venueLines,businessLines,freightLines,salesFittings,fittingsByLine} from '../src/stock/specialties.js'
import {restricted} from '../src/local-stock.js'
import {implementsByUse,issue} from '../src/stock/equipment.js'
import {fittings,chillers,motoring} from '../src/stock/fixtures.js'
import {weapons,starterIds} from '../src/field-kit.js'

import {languageList} from '../Elsewhere/src/languages.js'
import {canTrade,saleProduct} from '../src/stock/merchants.js'
import {foodRates,menus,regionalTables,cuisines} from '../src/stock/regional-food.js'

import {sewingTables,sewingPatterns,needlework,sewAtTable,patternGroup} from '../src/wardrobe/pattern-book.js'
import {offcuts} from '../src/wardrobe/offcuts.js'
import {textiles} from '../src/wardrobe/textiles.js'
import {dyes,transfers} from '../src/wardrobe/dyestuff.js'
import {patterns} from '../src/wardrobe/catalogue.js'

export const contentFormat='elsewhere3d.content/19'

// Fail at the offending field, with the full path in both build and draft checks.
// A property inherited from Object.prototype can never be a registered ID.
function need(ok,path,reason){
  if(!ok)throw Error('Content at '+path+' — '+reason)
}
const own=Object.hasOwn
function record(v,path){
  need(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length,path,'expected a nonempty object')
  return Object.entries(v)
}
function fields(v,path,required,optional=[]){
  const entries=record(v,path)
  for(const id of required)need(own(v,id),path+'.'+id,'missing field')
  for(const [id] of entries)need(required.includes(id)||optional.includes(id),path+'.'+id,'unknown field')
}
function list(v,path,n){
  need(Array.isArray(v)&&v.length&&(n===undefined||v.length===n),path,n?'expected '+n+' entries':'expected a nonempty list')
  return v
}
function text(v,path){
  need(typeof v==='string'&&v.trim(),path,'expected text')
}
function number(v,path){
  need(Number.isFinite(v)&&v>0,path,'expected a positive number')
}
function units(v,path){
  need(Number.isSafeInteger(v)&&v>0,path,'expected positive whole units')
}
function ref(table,id,path){
  need(typeof id==='string'&&own(table,id),path,'unknown reference '+String(id))
}
function unique(set,id,path){
  text(id,path)
  need(!set.has(id),path,'duplicate '+id)
  set.add(id)
}
function refs(table,keys,path,n){
  for(const [i,id] of list(keys,path,n).entries())ref(table,id,path+'['+i+']')
}
function bag(items,stock,path){
  for(const [id,n] of record(stock,path)){
    ref(items,id,path)
    units(n,path+'.'+id)
  }
}

function checkSalvage(items,it,path){
  need(it.group==='Salvage'&&it.action==='Dismantle'&&!it.slot&&!it.place&&!it.exclusive&&!restricted(it.id),
    path+'.salvage','expected a dismantlable item')
  number(it.value,path+'.value')
  text(it.note,path+'.note')
  bag(items,it.salvage,path+'.salvage')
  let weight=0
  for(const [id,n] of Object.entries(it.salvage)){
    const field=path+'.salvage.'+id
    need(materials.includes(id)&&items[id].group==='Supplies'&&!items[id].salvage&&!restricted(id),
      field,'expected a raw material')
    weight+=items[id].weight*n
  }
  need(weight<=it.weight+1e-6,path+'.salvage','pieces would weigh more than the item')
}

function checkCare(it,path){
  const effects=['heal','pain','infection','illness','bleed','injury','stress','strain','energy','warmth','mood']
  need(effects.some(k=>own(it,k)),path,'no care benefit')
  for(const key of effects)if(own(it,key)){
    units(it[key],path+'.'+key)
    need(it[key]<=100,path+'.'+key,'expected 1 to 100 points')
  }
  if(own(it,'site')){
    ref(areas,it.site,path+'.site')
    need(it.injury&&!it.bleed,path+'.site','supports require a matching injury and cannot stop bleeding')
  }
}

function checkProvision(it,path){
  for(const key of ['food','water']){
    const value=it[key]
    need(Number.isFinite(value)&&value<=100&&value>=(key==='water'?-100:0),path+'.'+key,'invalid nutrition')
  }
  for(const key of ['risk','warmth','energy','mood'])if(own(it,key))
    need(Number.isFinite(it[key])&&it[key]>=0&&it[key]<=100,path+'.'+key,'expected survival points from 0 to 100')
  if(own(it,'perish'))units(it.perish,path+'.perish')
  if(own(it,'ingredient'))need(typeof it.ingredient==='boolean',path+'.ingredient','expected a boolean')
  const effects=['food','water','risk','warmth','energy','mood']
  if(it.ingredient)need(effects.every(k=>!it[k]),path+'.ingredient','preparation only, cannot apply effects')
  else need(effects.some(k=>k!=='risk'&&it[k]>0),path,'no consumable benefit')
}

function checkRecipes({items,skills,trades,recipes}){
  for(const [id,label] of record(skills,'skills'))text(label,'skills.'+id)
  for(const [id,terms] of record(trades,'trades')){
    const path='trades.'+id
    for(const term of list(terms,path,3))text(term,path)
  }
  const commands=new Set(),bases=new Map()
  for(const [i,r] of list(recipes,'recipes').entries()){
    const path='recipes['+i+']'
    fields(r,path,['id','cost','n','skill','fire','bench'],['trade','lesson','key','variant','edition'])
    const key=r.key??r.id
    unique(commands,key,path+'.key')
    ref(items,r.id,path+'.id')
    ref(skills,r.skill,path+'.skill')
    units(r.n,path+'.n')
    bag(items,r.cost,path+'.cost')
    need(!own(r.cost,r.id),path+'.cost','recipe consumes its output')
    need(typeof r.fire==='boolean'&&typeof r.bench==='boolean'&&!(r.fire&&r.bench),path,'choose hand, heat or bench')
    if(own(r,'trade'))ref(trades,r.trade,path+'.trade')
    if(own(r,'lesson'))need(own(r,'trade')&&r.lesson===r.trade,path+'.lesson','requires the matching trade')
    if(own(r,'edition')){
      text(r.edition,path+'.edition')
      need(own(r,'trade')&&!own(r,'variant')&&key===r.id+'-'+r.trade,path+'.key','expected a trade edition')
    }else if(!own(r,'variant')){
      need(!own(r,'key'),path+'.key','the base uses its item ID')
      bases.set(r.id,r)
    }
  }
  for(const r of recipes)if(own(r,'variant')){
    const path='recipes.'+r.key,base=bases.get(r.id)
    need(base&&r.key?.startsWith(r.id+'-'),path,'missing base recipe or variant key')
    const substitute=r.key.slice(r.id.length+1)
    ref(r.cost,substitute,path+'.cost')
    need(r.variant===items[substitute].name,path+'.variant','use the substitute name')
    for(const key of ['skill','fire','bench','n','trade','lesson'])
      need(r[key]===base[key],path+'.'+key,'must match the base recipe')
  }
}

function checkClothes(table,items){
  const root='supply.workwear'
  fields(table,root,['byBusiness','byVenue','ranges'])
  fields(table.ranges,root+'.ranges',Object.keys(ranges))
  for(const [key,entries] of Object.entries({byBusiness,byVenue})){
    fields(table[key],root+'.'+key,Object.keys(entries))
    for(const [place,line] of Object.entries(table[key])){
      ref(table.ranges,line,root+'.'+key+'.'+place)
      need(line===entries[place],root+'.'+key+'.'+place,'wrong clothing supplier')
    }
  }
  for(const [line,row] of Object.entries(table.ranges)){
    const path=root+'.ranges.'+line
    const required=['name','presets','chance','limit','slots']
    if(ranges[line].spares)required.push('spares')
    fields(row,path,required)
    if(required.includes('spares'))for(const id of list(row.spares,path+'.spares')){
      const piece=recoverable.get(id)
      need(piece&&ranges[line].spares.includes(id),path+'.spares','wrong spare garment')
      ref(items,piece.id,path+'.spares')
      need(items[piece.id].slot===piece.slot&&!items[piece.id].exclusive,path+'.spares','invalid wearable')
    }
    text(row.name,path+'.name')
    need(Number.isFinite(row.chance)&&row.chance>0&&row.chance<=1,path+'.chance','expected a probability')
    need(Number.isSafeInteger(row.limit)&&row.limit>=0&&row.limit<=12,path+'.limit','invalid stock limit')
    need(Array.isArray(row.slots)&&row.slots.join(' ')===ranges[line].slots.join(' '),path+'.slots','wrong clothing slots')
    for(const id of list(row.presets,path+'.presets')){
      const preset=presets[id-1]
      need(Number.isSafeInteger(id)&&!!preset&&!preset.stagewear&&ranges[line].presets.includes(id),path+'.presets','invalid uniform')
      const parts=preset.items.map(k=>recoverable.get(k)).filter(p=>p&&(!row.slots.length||row.slots.includes(p.slot)))
      need(parts.length,path+'.presets','empty clothing stock')
      for(const p of parts){
        ref(items,p.id,path)
        need(!items[p.id].exclusive&&items[p.id].slot===p.slot,path,'invalid wearable '+p.id)
      }
    }
  }
}

function checkDepartments(d,civilian){
  const home='supply.departments'
  fields(d,home,['specialties','displays','venueLines','businessLines','freightLines','salesFittings','fittingsByLine'])
  fields(d.specialties,home+'.specialties',Object.keys(specialties))
  const lines=new Set()
  for(const [key,allowed] of Object.entries({venueLines,businessLines,freightLines})){
    const path=home+'.'+key
    fields(d[key],path,Object.keys(allowed))
    for(const [id,target] of Object.entries(d[key])){
      ref(d.specialties,target,path+'.'+id)
      need(allowed[id]===target,path+'.'+id,'wrong department')
      lines.add(target)
    }
  }
  fields(d.fittingsByLine,home+'.fittingsByLine',Object.keys(fittingsByLine))
  for(const [key,detail] of Object.entries(d.fittingsByLine)){
    const path=home+'.fittingsByLine.'+key
    ref(d.specialties,key,path)
    fields(detail,path,Object.keys(fittingsByLine[key]))
    for(const [part,target] of Object.entries(detail)){
      ref(d.specialties,target,path+'.'+part)
      need(fittingsByLine[key][part]===target,path+'.'+part,'wrong department')
      lines.add(target)
    }
  }
  need(list(d.salesFittings,home+'.salesFittings').join(' ')===salesFittings.join(' '),
    home+'.salesFittings','invalid sales fittings')
  for(const [id,row] of Object.entries(d.specialties)){
    const path=home+'.specialties.'+id
    need(lines.has(id),path,'unassigned specialty')
    fields(row,path,['name','stock','draws','tools','extra'])
    text(row.name,path+'.name')
    need(row.tools===specialties[id].tools&&(row.tools===null||own(implementsByUse,row.tools)),
      path+'.tools','unexpected implements')
    checkAssortment(row,path,civilian)
  }
  fields(d.displays,home+'.displays',Object.keys(displays))
  for(const [line,display] of Object.entries(d.displays)){
    const path=home+'.displays.'+line
    fields(display,path,['label','ids'])
    text(display.label,path+'.label')
    civilian(display.ids,path+'.ids')
    const ids=new Set()
    for(const id of display.ids){
      unique(ids,id,path+'.ids')
      const pool=d.specialties[line]?.stock
      need(pool?own(pool,id):displays[line].ids.includes(id),path+'.ids','out of place '+id)
      need(hasDisplayModel(id)||counterModel(id),path+'.ids','missing tabletop model for '+id)
    }
  }
}

function checkAssortment(row,path,civilian){
  function positive(n,path,bound){
    units(n,path)
    need(n<=bound,path,'expected at most '+bound)
  }
  const draws=list(row.draws,path+'.draws',2)
  for(const n of draws)positive(n,path+'.draws',4)
  need(draws[0]<=draws[1],path+'.draws','invalid draw range')
  const goods=(entries,k,cap)=>{
    const rows=record(entries,k)
    civilian(rows.map(([item])=>item),k)
    for(const [item,n] of rows)positive(n,k+'.'+item,cap)
  }
  goods(row.stock,path+'.stock',1000)
  fields(row.extra,path+'.extra',['chance','choices'])
  number(row.extra.chance,path+'.extra.chance')
  need(row.extra.chance<=1,path+'.extra.chance','expected a probability')
  for(const [i,offer] of list(row.extra.choices,path+'.extra.choices').entries()){
    const root=path+'.extra.choices['+i+']'
    fields(offer,root,['weight','items'])
    positive(offer.weight,root+'.weight',1000)
    goods(offer.items,root+'.items',12)
    need(Object.values(offer.items).reduce((sum,n)=>sum+n,0)<=12,root+'.items','too many units')
  }
}

function checkTransport(t,companies,items,civilian){
  const root='supply.transport'
  fields(t,root,['bodyLoads','cycleLoads','companyRuns','personalCargo','vehicleStock'])
  fields(t.vehicleStock,root+'.vehicleStock',Object.keys(vehicleStock))
  const visited=new Set()
  for(const [field,expected] of Object.entries({bodyLoads,cycleLoads})){
    const path=root+'.'+field
    fields(t[field],path,Object.keys(expected))
    for(const [key,value] of Object.entries(t[field])){
      need(value===expected[key],path+'.'+key,'wrong vehicle assignment')
      visited.add(value)
    }
  }
  const heaviest=ids=>Math.max(...ids.map(k=>items[k].weight))
  const shipment=new Map()
  need(companies.length===companyRuns.length,root+'.companyRuns','missing supplier')
  for(const [i,value] of list(t.companyRuns,root+'.companyRuns',companyRuns.length).entries()){
    need(value===companyRuns[i],root+'.companyRuns['+i+']','wrong supplier assignment')
    visited.add(value)
    shipment.set(value,heaviest(companies[i].stock)+heaviest(companies[i].products))
  }
  const owner=list(t.personalCargo,root+'.personalCargo',personalCargo.length)
  for(const [i,ids] of owner.entries()){
    const path=root+'.personalCargo['+i+']'
    civilian(ids,path)
    for(const id of ids)need(personalCargo[i].includes(id),path,'wrong owner for '+id)
  }
  const tapes=recordings.map(r=>r.id)
  civilian(tapes,root+'.recordings')
  // Respect the smallest luggage space even before a first search. Use a
  // worst-case skilled draw, full bundle, recording and optional freight.
  const recording=heaviest(tapes),personal=heaviest(owner.flat())
  const pedals=new Set(cycles.filter(c=>c.pedal).map(c=>t.cycleLoads[c.key]))
  for(const [id,row] of Object.entries(t.vehicleStock)){
    const path=root+'.vehicleStock.'+id
    need(visited.has(id),path,'unassigned vehicle stock')
    fields(row,path,['kind','name','stock','draws','extra'])
    need(row.kind===vehicleStock[id].kind,path+'.kind','wrong vehicle class')
    text(row.name,path+'.name')
    checkAssortment(row,path,civilian)
    const bundle=Math.max(...row.extra.choices.map(({items:bag})=>
      Object.entries(bag).reduce((mass,[key,n])=>mass+items[key].weight*n,0)))
    const base=heaviest(Object.keys(row.stock))*(row.draws[1]+1)
    const extra=row.kind==='bag'?0:personal+(shipment.get(id)??0)
    const limit=pedals.has(id)?3:row.kind==='bag'?5:15
    need(base+bundle+extra+recording<=limit+1e-6,path,'can exceed luggage capacity')
  }
}

// Journal titles are the key for avoiding repeats. Previewing a note or
// reading it later must never allow a second award or a combat item.
function checkPapers(rows,items,civilian){
  const root='supply.paperStories',titles=new Set()
  fields(rows,root,Object.keys(paperStories))
  for(const [id,stories] of Object.entries(rows)){
    const path=root+'.'+id
    ref(items,id,path)
    if(items[id].printed)need(items[id].action==='Read',path,'missing read action')
    for(const [i,story] of list(stories,path).entries()){
      const at=path+'['+i+']'
      const [title,copy,a,b]=list(story,at,4)
      unique(titles,title,at+'.title')
      text(copy,at+'.text')
      civilian([a,b],at+'.parcel')
      need(a!==b,at,'a parcel needs two different items')
    }
  }
  for(const [id,item] of Object.entries(items))if(item.printed)ref(rows,id,root+'.'+id)
}

function checkOffer(row,p,items,civilian){
  fields(row,p,['label','wares','wanted'])
  text(row.label,p+'.label')
  const seen=new Set()
  for(const name of ['wares','wanted']){
    const label=p+'.'+name
    civilian(row[name],label)
    need(row[name].length>=(name==='wares'?6:3),label,'too few choices')
    for(const id of row[name]){
      unique(seen,id,label)
      need(name==='wares'?saleProduct(items[id]):canTrade(items[id]),label,'cannot trade '+id)
    }
  }
}

function checkMerchants(data,shops,items,civilian){
  const path='supply.merchants'
  fields(data,path,['counters','specialistCounters','prices','specialOrder','floatRange'])
  const ids=Object.values(items).filter(canTrade).map(i=>i.id)
  fields(data.prices,path+'.prices',ids)
  for(const [id,cost] of Object.entries(data.prices))units(cost,path+'.prices.'+id)
  units(data.specialOrder,path+'.specialOrder')
  fields(data.floatRange,path+'.floatRange',['shop','supplier'])
  for(const [kind,range] of Object.entries(data.floatRange)){
    const p=path+'.floatRange.'+kind
    const [low,high]=list(range,p,2)
    units(low,p)
    units(high,p)
    need(high>=low,p,'opening till limits reversed')
  }
  fields(data.counters,path+'.counters',['general',...Object.keys(shops)])
  const lines=new Set([...Object.values(venueLines),...Object.values(businessLines)])
  fields(data.specialistCounters,path+'.specialistCounters',[...lines])
  for(const kind of ['counters','specialistCounters'])for(const [key,row] of Object.entries(data[kind])){
    const p=path+'.'+kind+'.'+key
    checkOffer(row,p,items,civilian)
  }
}

function checkMarkets(markets,items,civilian,tables){
  const path='supply.markets',seen=new Set()
  fields(markets,path,['staples','foodRates','importChance','menus','tableChance','cuisines','restaurants'])
  fields(markets.staples,path+'.staples',languageList.map(l=>l.code))
  for(const [code,ids] of Object.entries(markets.staples)){
    const label=path+'.staples.'+code
    civilian(ids,label,2)
    for(const id of ids){
      unique(seen,id,label)
      need(items[id].group==='Provisions'&&!items[id].perish&&!items[id].risk&&!items[id].slot,label,'expected a shelf-stable grocery')
    }
  }
  const chance=(rate,label)=>need(Number.isFinite(rate)&&rate>0&&rate<=1,label,'expected a chance in (0, 1]')
  chance(markets.importChance,path+'.importChance')
  chance(markets.tableChance,path+'.tableChance')
  fields(markets.cuisines,path+'.cuisines',Object.keys(cuisines))
  for(const [name,codes] of Object.entries(markets.cuisines)){
    const p=path+'.cuisines.'+name,allowed=cuisines[name]
    need(list(codes,p,allowed.length).every((code,i)=>code===allowed[i]),p,'wrong kitchen')
  }
  fields(markets.restaurants,path+'.restaurants',Object.keys(cuisines))
  for(const [key,menu] of Object.entries(markets.restaurants)){
    const p=path+'.restaurants.'+key
    fields(menu,p,['plates','seller','store','chilled','bench','shelf'])
    checkOffer(menu.seller,p+'.seller',items,civilian)
    const expected=regionalTables['menu_'+key].ids,plates=new Set(expected)
    for(const field of ['plates','store','chilled','bench','shelf']){
      const pool=menu[field],label=p+'.'+field
      civilian(pool,label)
      need(pool.length>=4&&new Set(pool).size===pool.length,label,'too few distinct ingredients')
      for(const id of pool)
        need(items[id].group==='Provisions'&&!seen.has(id),label,'expected non-regional food '+id)
    }
    for(const id of menu.seller.wares)
      need(items[id].group==='Provisions'&&!seen.has(id),p+'.seller.wares','expected non-regional food '+id)
    need(menu.plates.length===plates.size&&expected.every(id=>menu.plates.includes(id)&&menu.seller.wares.includes(id)),
      p+'.plates','table and counter menus disagree')
    const shelf=menu.store.concat(menu.plates)
    need(menu.shelf.length===shelf.length&&shelf.every(id=>menu.shelf.includes(id)),p+'.shelf','shelf and store disagree')
  }
  fields(markets.menus,path+'.menus',Object.keys(menus))
  for(const [place,line] of Object.entries(markets.menus))
    need(menus[place]===line,path+'.menus.'+place,'wrong table service')
  for(const [key,{ids}] of Object.entries(regionalTables)){
    const group=path+'.menus.'+key
    const offerings=tables?.[key]?.ids
    civilian(offerings,group,ids.length)
    need(ids.every(id=>offerings.includes(id)&&items[id].group==='Provisions'&&items[id].perish>0),
      group,'expected the local serving list')
  }
  fields(markets.foodRates,path+'.foodRates',Object.keys(foodRates))
  for(const [place,parts] of Object.entries(markets.foodRates)){
    const label=path+'.foodRates.'+place
    fields(parts,label,Object.keys(foodRates[place]))
    for(const [part,rate] of Object.entries(parts))chance(rate,label+'.'+part)
  }
}

function checkFabrics(data,items,recipes){
  const path='supply.fabrics'
  fields(data,path,['textiles','dyes','transfers','offcuts','sewing','sewingTables'])
  fields(data.offcuts,path+'.offcuts',Object.keys(textiles))
  for(const [id,stock] of Object.entries(data.offcuts)){
    const p=path+'.offcuts.'+id
    bag(items,stock,p)
    fields(stock,p,Object.keys(offcuts[id]))
    const weight=Object.entries(stock).reduce((sum,[key,n])=>sum+items[key].weight*n,0)
    need(weight<=items[id].weight+1e-8,p,'recovered material heavier than garment')
    for(const [key,n] of Object.entries(stock))need(items[key].group==='Supplies'&&n===offcuts[id][key],p,'unexpected material or amount')
  }
  const lines=new Set()
  for(const line of list(data.sewingTables,path+'.sewingTables',sewingTables.length)){
    unique(lines,line,path+'.sewingTables')
    need(sewingTables.includes(line)&&own(displays,line),path+'.sewingTables','unknown sewing table')
  }
  const book=recipes.filter(needlework)
  fields(data.sewing,path+'.sewing',book.map(r=>r.key??r.id))
  for(const id of Object.keys(sewingPatterns))ref(data.sewing,id,path+'.sewing')
  for(const r of book){
    const key=r.key??r.id,entry=data.sewing[key],p=path+'.sewing.'+key
    fields(entry,p,['section','table'])
    need(entry.section===patternGroup(r)&&entry.table===(r.bench&&sewAtTable(r)),p,'wrong section or table')
    const pattern=sewingPatterns[r.id]
    if(!pattern)continue
    need(items[r.id].slot===pattern.slot&&r.bench===pattern.bench&&!r.fire&&r.n===1&&r.skill==='craft',p,'wrong cut or station')
    const weight=Object.entries(r.cost).reduce((sum,[id,n])=>sum+items[id].weight*n,0)
    need(weight+1e-8>=items[r.id].weight,p,'insufficient fabric')
  }
  fields(data.textiles,path+'.textiles',Object.keys(textiles))
  for(const [id,t] of Object.entries(data.textiles)){
    const p=path+'.textiles.'+id
    fields(t,p,Object.keys(textiles[id]))
    need(t.slot===items[id].slot&&t.cut===textiles[id].cut&&t.fabric===textiles[id].fabric,p,'wrong cut')
    need(t.printable===textiles[id].printable&&t.name===textiles[id].name,p,'wrong print eligibility')
    for(const stat of ['wear','soak'])need(Number.isFinite(t[stat])&&t[stat]>0&&t[stat]<=2,p,'invalid '+stat)
  }
  for(const [key,rows] of Object.entries({dyes,transfers})){
    const seen=new Set()
    fields(data[key],path+'.'+key,Object.keys(rows))
    for(const [id,row] of Object.entries(data[key])){
      const p=path+'.'+key+'.'+id
      const [name,value,pigment,cost]=list(row,p,4)
      text(name,p+'.name')
      need(pigment===rows[id][2]&&items[id]?.group==='Supplies',p,'unknown pigment or supply')
      need(key==='dyes'?Number.isInteger(value)&&value>=0&&value<=0xffffff:patterns.includes(value),p,'unknown finish')
      unique(seen,String(value),p)
      bag(items,cost,p+'.cost')
      const r=recipes.find(row=>row.id===id&&!row.key)
      need(r&&r.skill==='craft'&&r.n===2&&r.fire===(key==='dyes')&&r.bench===(key==='transfers'),p,'wrong preparation')
      need(Object.keys(r.cost).length===Object.keys(cost).length&&Object.keys(cost).every(k=>cost[k]===r.cost[k]),
        p,'preparation cost mismatch')
    }
  }
}

function checkSupply({items,supply:s,recipes}){
  fields(s,'supply',['pools','draws','shops','homes','wild','stories','placeTypes','fittings','chillers','chances',
    'companies','stalls','harvests','paperStories','transport','departments','markets','merchants','fabrics','implementsByUse','issue','motoring','serviceKits','relief','workwear'])
  checkClothes(s.workwear,items)
  checkFabrics(s.fabrics,items,recipes)
  fields(s.draws,'supply.draws',['storageDraw','deposits'])
  const civilian=(pool,path,n)=>{
    refs(items,pool,path,n)
    for(const k of pool)need(!restricted(k)&&!items[k].exclusive&&!items[k].costume&&!items[k].souvenir,path,'restricted item '+k)
  }
  fields(s.fittings,'supply.fittings',Object.keys(fittings))
  fields(s.motoring,'supply.motoring',Object.keys(motoring))
  fields(s.chillers,'supply.chillers',Object.keys(chillers))
  for(const [shop,key] of Object.entries(s.chillers)){
    const path='supply.chillers.'+shop
    ref(s.shops,shop,'supply.shops.'+shop)
    ref(s.fittings,key,path)
    need(key===chillers[shop],path,'wrong refrigeration line')
  }
  checkMarkets(s.markets,items,civilian,s.departments?.displays)
  checkMerchants(s.merchants,s.shops,items,civilian)
  checkDepartments(s.departments,civilian)
  fields(s.harvests,'supply.harvests',Object.keys(harvests))
  for(const [id,row] of Object.entries(s.harvests)){
    const path='supply.harvests.'+id,reference=harvests[id]
    fields(row,path,['kind','name','draws','stock','extra','regrowth'])
    text(row.name,path+'.name')
    need(row.kind===reference.kind,path+'.kind','unexpected type of gathering site')
    const local=(ids,key)=>{
      civilian(ids,key)
      for(const k of ids)need(own(reference.stock,k)||reference.extra.choices.some(c=>own(c.items,k)),
        key,'outside this harvest '+k)
    }
    checkAssortment(row,path,local)
    bag(items,row.regrowth,path+'.regrowth')
    for(const [key,n] of Object.entries(row.regrowth)){
      const field=path+'.regrowth.'+key
      const fruit=row.kind==='woodland'&&own(reference.regrowth,key)&&
        row.extra.choices.some(c=>own(c.items,key))&&n<=reference.regrowth[key]
      need(fruit||own(row.stock,key)&&n<=row.draws[1],field,'must regrow the original crop within its yield')
    }
  }
  for(const table of ['pools','draws','shops','homes','wild','relief','fittings','motoring']){
    const path='supply.'+table
    for(const [id,pool] of record(s[table],path)){
      if(table==='relief'||table==='wild')ref(s.pools,id,path)
      civilian(pool,path+'.'+id)
    }
  }
  ref(s.pools,'home','supply.pools')
  const tags=new Set()
  for(const [id,words] of record(s.placeTypes,'supply.placeTypes')){
    const path='supply.placeTypes.'+id
    text(words,path)
    for(const tag of words.split(' '))unique(tags,tag,path)
  }
  fields(s.shops,'supply.shops',Object.keys(s.placeTypes))
  list(s.stories,'supply.stories')
  need(new Set(s.stories).size===s.stories.length,'supply.stories','duplicate story')
  fields(s.homes,'supply.homes',s.stories)
  for(const [id,n] of record(s.chances,'supply.chances'))
    need(Number.isFinite(n)&&n>=0&&n<=1,'supply.chances.'+id,'use a probability from 0 to 1')
  for(const [i,c] of list(s.companies,'supply.companies').entries()){
    const path='supply.companies['+i+']'
    record(c,path)
    text(c.name,path+'.name')
    need(c.index===i,path+'.index','company number must match its position')
    ref(s.pools,c.type,path+'.type')
    civilian(c.stock,path+'.stock')
    civilian(c.products,path+'.products',2)
  }
  checkTransport(s.transport,s.companies,items,civilian)
  checkPapers(s.paperStories,items,civilian)
  const assigned=new Set()
  for(const [id,stall] of record(s.stalls,'supply.stalls')){
    const path='supply.stalls.'+id
    record(stall,path)
    text(stall.name,path+'.name')
    number(stall.capacity,path+'.capacity')
    refs(s.homes,stall.stories,path+'.stories')
    for(const story of stall.stories)unique(assigned,story,path+'.stories')
    for(const words of list(stall.stock,path+'.stock')){
      text(words,path+'.stock')
      civilian(words.split(' '),path+'.stock')
    }
  }
  need(assigned.size===s.stories.length,'supply.stalls','missing household story')
  // Draft weights may change. Crossing a storage boundary is a code and
  // balance review, including proof that every piece still has a source.
  const sources=new Set()
  for(const [name,policy] of Object.entries({implementsByUse,issue})){
    const root='supply.'+name
    fields(s[name],root,Object.keys(policy))
    for(const [id,pool] of Object.entries(s[name])){
      const path=root+'.'+id
      refs(items,pool,path)
      for(const k of pool){
        need(policy[id].includes(k),path,'unapproved equipment '+k)
        sources.add(k)
      }
    }
  }
  for(const k of [...Object.keys(weapons),...starterIds])need(sources.has(k),'supply.issue','missing source for '+k)
  fields(s.serviceKits,'supply.serviceKits',Object.keys(works))
  for(const [id,stock] of Object.entries(s.serviceKits)){
    const path='supply.serviceKits.'+id
    bag(items,stock,path)
    civilian(Object.keys(stock).filter(k=>!(k==='grenade'&&id==='military')),path)
  }
}

function checkOccupations({items,occupations:o}){
  fields(o,'occupations',['revision','track','rareEvery','weights','groups','rewards','business','regional','travelling','related'])
  units(o.rareEvery,'occupations.rareEvery')
  for(const n of list(o.weights,'occupations.weights',3))units(n,'occupations.weights')
  need(o.weights.reduce((a,b)=>a+b,0)===100,'occupations.weights','weights must add up to 100')
  const groups=new Set(),workers=new Set(),specialists=new Set(),rare=new Set(),drops=new Set(),pockets=new Set()
  for(const [i,g] of list(o.groups,'occupations.groups').entries()){
    const path='occupations.groups['+i+']'
    fields(g,path,['name','near','outfits'])
    text(g.name,path+'.name')
    text(g.near,path+'.near')
    const rows=list(g.outfits,path+'.outfits'),group=rows[0]?.id?.slice?.(0,3)
    unique(groups,group,path)
    for(const [j,row] of rows.entries()){
      const where=path+'.outfits['+j+']'
      fields(row,where,['id','role','clothing','loot'],['rare'])
      unique(workers,row.id,where+'.id')
      need(/^[A-Z]{3}-[0-9]{2}$/.test(row.id)&&row.id.startsWith(group),where+'.id','expected the same three-letter group')
      text(row.role,where+'.role')
      text(row.clothing,where+'.clothing')
      refs(items,row.loot,where+'.loot',o.weights.length)
      need(new Set(row.loot).size===row.loot.length,where+'.loot','a job needs three different pocket items')
      unique(pockets,row.loot.toSorted().join('/'),where+'.loot')
      for(const id of row.loot){
        const item=items[id]
        need(!restricted(id)&&!item.exclusive&&!item.souvenir&&!item.costume&&!item.slot&&
          item.group!=='Camp'&&item.weight<=1,where+'.loot','unsuitable pocket item '+id)
      }
      if(own(row,'rare')){
        unique(specialists,group,where+'.rare')
        fields(row.rare,where+'.rare',['name'])
        text(row.rare.name,where+'.rare.name')
        rare.add(row.id)
      }
    }
    need(rows.some(row=>!row.rare),path,'a group needs ordinary workers')
  }
  fields(o.rewards,'occupations.rewards',[...rare])
  for(const [id,reward] of Object.entries(o.rewards)){
    const path='occupations.rewards.'+id
    record(reward,path)
    ref(items,reward.id,path+'.id')
    unique(drops,reward.id,path+'.id')
    need(items[reward.id].exclusive===id,path,'exclusive reward belongs to another occupation')
    need(own(items,reward.art)||own(glyphs,reward.art),path+'.art','unknown illustration')
  }
  const reserves={vaultRation:'reserve32',vaultSerum:'reserve40'}
  for(const item of Object.values(items))if(own(item,'exclusive'))
    need(drops.has(item.id)||own(reserves,item.id)&&reserves[item.id]===item.exclusive,
      'items.'+item.id+'.exclusive','missing occupation or reserve reward')
  for(const [tag,id] of record(o.business,'occupations.business'))
    need(groups.has(id)||workers.has(id)&&!rare.has(id),'occupations.business.'+tag,'unknown sector or ordinary occupation '+id)
  for(const [region,ids] of [...record(o.regional,'occupations.regional'),['travelling',o.travelling]])
    for(const id of list(ids,'occupations.'+region))need(groups.has(id),'occupations.'+region,'unknown sector '+id)
  for(const [group,id] of record(o.related,'occupations.related'))
    need(groups.has(group)&&specialists.has(id),'occupations.related.'+group,'unknown sector or specialist '+id)
}

function training(skills,row,path){
  fields(row,path,['skill','points'])
  ref(skills,row.skill,path+'.skill')
  units(row.points,path+'.points')
}
function checkDialogue({items,skills,dialogue}){
  fields(dialogue,'dialogue',['profiles','lines','replies'])
  const slots={meet:'{home}',down:'',guiding:'{home}',waiting:'{home}',hurt:''}
  fields(dialogue.lines,'dialogue.lines',Object.keys(slots))
  for(const [id,line] of Object.entries(dialogue.lines))
    need(compatible(slots[id],line),'dialogue.lines.'+id,'check plain text and named fields')
  fields(dialogue.profiles,'dialogue.profiles',Object.keys(outfits))
  for(const [id,p] of Object.entries(dialogue.profiles)){
    const path='dialogue.profiles.'+id,names=new Set()
    fields(p,path,['trade','names','supply','line'])
    text(p.trade,path+'.trade')
    need(compatible('',p.line),path+'.line','expected plain speech')
    ref(items,p.supply,path+'.supply')
    for(const name of list(p.names,path+'.names'))unique(names,name,path+'.names')
  }
  // The six commands are part of the local and network action protocol.
  fields(dialogue.replies,'dialogue.replies',['join','aid','wait','follow','packs','share'])
  for(const [id,r] of Object.entries(dialogue.replies)){
    const path='dialogue.replies.'+id,expected=['label','icon']
    if(['join','aid','share'].includes(id))expected.push('blocked')
    if(id==='join'||id==='aid')expected.push('cost')
    if(id==='aid')expected.push('training')
    fields(r,path,expected)
    const pattern=id==='packs'?'{weight} {capacity}':id==='share'?'{item}':''
    need(compatible(pattern,r.label),path+'.label','check plain text and named fields')
    ref(glyphs,r.icon,path+'.icon')
    if(own(r,'blocked'))text(r.blocked,path+'.blocked')
    if(own(r,'cost'))ref(items,r.cost,path+'.cost')
    if(own(r,'training'))training(skills,r.training,path+'.training')
  }
}

function checkRound(items,r){
  const path='missions.lastRound'
  fields(r,path,['unlock','seconds','radius','pulse','noise','cargo','reserve','voices','notes'])
  need(r.unlock==='lostPack',path+'.unlock','the last round follows settlement')
  for(const k of ['seconds','radius','pulse','noise'])units(r[k],path+'.'+k)
  need(r.pulse<=r.seconds,path+'.pulse','radio interval longer than the call')
  fields(r.cargo,path+'.cargo',['water','beans'])
  bag(items,r.cargo,path+'.cargo')
  for(const k of Object.keys(r.cargo))need(r.cargo[k]===1,path+'.cargo.'+k,'one item of each kind is promised')
  fields(r.reserve,path+'.reserve',['radio','relief'])
  for(const [k,id] of Object.entries(r.reserve))ref(items,id,path+'.reserve.'+k)
  need(r.reserve.radio==='cell'&&r.reserve.relief==='bandage',path+'.reserve','match the offer in the dialogue')
  const named={meet:'{home}',guiding:'{home}',waiting:'{home}',travel:'{town}'}
  fields(r.voices,path+'.voices',Object.keys(outfits))
  for(const [who,voice] of Object.entries(r.voices)){
    const root=path+'.voices.'+who
    fields(voice,root,[...Object.keys(named),'down','hurt','recovered','settled','search','choice','radio','relief'])
    for(const [phase,line] of Object.entries(voice))
      need(compatible(named[phase]||'',line),root+'.'+phase,'check the words and place names')
  }
  fields(r.notes,path+'.notes',['home','business','works','civic','street','trail'])
  for(const [kind,notes] of Object.entries(r.notes)){
    const root=path+'.notes.'+kind
    for(const line of list(notes,root,2))need(compatible('{place}',line),root,'name the place once in each note')
    need(notes[0]!==notes[1],root,'use a different clue at each stop')
  }
}

function checkFirstLight(items,skills,f){
  const path='missions.firstLight'
  fields(f,path,['unlock','carts','rules','voices','endings'])
  need(f.unlock==='lastRound',path+'.unlock','requires a completed shelter round')
  fields(f.rules,path+'.rules',['radius','angle','window','seconds'])
  for(const [k,n] of Object.entries(f.rules))units(n,path+'.rules.'+k)
  need(f.rules.seconds>5,path+'.rules.seconds','the mechanic and shelter can save five seconds')
  need(f.rules.angle<90,path+'.rules.angle','a bearing must require a turn')
  const names=new Set()
  for(const [i,cart] of list(f.carts,path+'.carts',3).entries()){
    const root=path+'.carts['+i+']'
    fields(cart,root,['name','load','lamp','radio','reply'])
    unique(names,cart.name,root+'.name')
    for(const [field,line] of Object.entries(cart))need(compatible('',line),root+'.'+field,'expected plain text')
  }
  const offers={lamps:'markerLamp',radioHome:'lantern',mixed:'parts'}
  fields(f.endings,path+'.endings',Object.keys(offers))
  for(const [id,ending] of Object.entries(f.endings)){
    const root=path+'.endings.'+id
    fields(ending,root,['title','supply','skill','training'])
    text(ending.title,root+'.title')
    ref(items,ending.supply,root+'.supply')
    need(ending.supply===offers[id],root+'.supply','match the journal offer')
    ref(skills,ending.skill,root+'.skill')
    need(skills[ending.skill]===ending.training,root+'.training','match the skill name')
  }
  fields(f.voices,path+'.voices',Object.keys(outfits))
  for(const [id,voice] of Object.entries(f.voices)){
    const root=path+'.voices.'+id
    fields(voice,root,['gift','lamp','radio','waiting','next',...Object.keys(offers)])
    for(const [k,line] of Object.entries(voice)){
      const template=k==='radio'?'{bearing} {driver}':k==='waiting'?'{driver}':''
      for(const phrase of k==='next'?list(line,root+'.next',2):[line])
        need(compatible(template,phrase),root+'.'+k,'check words, driver and bearing')
    }
  }
}

function checkReturnTicket(skills,chapter,prior){
  const path='missions.returnTicket'
  fields(chapter,path,['unlock','rules','requests','voices','endings'])
  need(chapter.unlock==='firstLight',path+'.unlock','requires the three completed crossings')
  const {rules,voices,requests,endings}=chapter
  fields(rules,path+'.rules',['seconds','radius','noise','angle','saving'])
  for(const [k,n] of Object.entries(rules))units(n,path+'.rules.'+k)
  need(rules.angle>prior.rules.angle&&rules.angle<90,path+'.rules.angle','the brace gives a wider aiming arc')
  need(rules.saving<=30,path+'.rules.saving','a shorter crossing must be feasible')
  const variants=(row,key,named,plain)=>{
    fields(row,key,[...Object.keys(named),...plain])
    for(const [k,v] of Object.entries(row))
      need(compatible(named[k]||'',v),key+'.'+k,'check words and named fields')
  }
  const titles=new Set()
  for(const [i,request] of list(requests,path+'.requests',prior.carts.length).entries()){
    const key=path+'.requests['+i+']'
    variants(request,key,{lamp:'{place}',radio:'{place}',ride:'{place}',local:'{place}'},
      ['driver','title','request','late','reply'])
    need(request.driver===prior.carts[i].name,key+'.driver','match the signed crossing')
    unique(titles,request.title,key+'.title')
  }
  fields(voices,path+'.voices',Object.keys(outfits))
  for(const [id,voice] of Object.entries(voices))variants(voice,path+'.voices.'+id,
    {watch:'{place}',back:'{place}',gift:'{item}',ride:'{service} {stop}',change:'{service} {stop}',
      familiar:'{stop}',late:'{driver}',issue:'{driver}',waiting:'{driver}',arrive:'{stop}',
      listening:'{place}',ready:'{driver}',rideEnd:'{place}',localEnd:'{place}'},['rescued','favour','help','tomorrow'])
  fields(endings,path+'.endings',['ride','local'])
  for(const [id,ending] of Object.entries(endings)){
    const key=path+'.endings.'+id
    fields(ending,key,['title','skill','points'])
    unique(titles,ending.title,key+'.title')
    ref(skills,ending.skill,key+'.skill')
    units(ending.points,key+'.points')
  }
  need(endings.ride.skill!==endings.local.skill,path+'.endings','use distinct rewards')
}

function checkCrewMeeting(items,chapter){
  const path='missions.crewMeeting',roles=Object.keys(outfits)
  fields(chapter,path,['unlock','rules','campChoices','voices'])
  need(chapter.unlock==='lostPack',path+'.unlock','requires a joined companion')
  const {rules,campChoices,voices}=chapter
  fields(rules,path+'.rules',['range','pace','reach','history'])
  for(const [id,n] of Object.entries(rules))number(n,path+'.rules.'+id)
  need(rules.range<=100,path+'.rules.range','stay inside the simulation radius')
  need(rules.pace<=4,path+'.rules.pace','walking pace')
  need(rules.reach<=3.27,path+'.rules.reach','stay in speaking distance')
  need(rules.history===2,path+'.rules.history','keep two previous reunions')
  fields(campChoices,path+'.campChoices',roles)
  const choices=['bedroll','fire','stash','collector','light'],leads=new Set()
  for(const choice of choices)if(choice!=='light')ref(items,choice,path+'.campChoices')
  fields(voices,path+'.voices',roles)
  const places=['half','camp','moving','post','pack','round','radio','lamp','ticket','again','walk','hold']
  const plain=['before','paused','station','distance','gate','stairs','water','blocked']
  const lines=new Set()
  for(const id of roles){
    const key=path+'.campChoices.'+id
    const priority=list(campChoices[id],key,choices.length)
    need(choices.every(item=>priority.includes(item)),key,'rank each landmark once')
    unique(leads,priority[0],key)
    const root=path+'.voices.'+id
    fields(voices[id],root,[...places,...plain,'watch'])
    for(const [part,line] of Object.entries(voices[id])){
      const template=places.includes(part)?'{place}':part==='watch'?'{origin}':''
      need(compatible(template,line),root+'.'+part,'check the wording and place name')
      unique(lines,line,root+'.'+part)
    }
  }
}

function checkMissions({items,skills,missions,encounters,supply}){
  fields(missions,'missions',['relay','lostPack','lastRound','firstLight','returnTicket','crewMeeting'])
  checkRound(items,missions.lastRound)
  checkFirstLight(items,skills,missions.firstLight)
  checkReturnTicket(skills,missions.returnTicket,missions.firstLight)
  checkCrewMeeting(items,missions.crewMeeting)
  const {relay:r,lostPack:t}=missions
  fields(r,'missions.relay',['stages','parts','radioRange','fallback','weapon','ammunition','rounds','encounter','reward'])
  // These numbers are persisted in surviving characters and old replays.
  const order=['collect','ready','defend','answer','complete']
  fields(r.stages,'missions.relay.stages',order)
  for(const [i,id] of order.entries())
    need(r.stages[id]===i,'missions.relay.stages.'+id,'save phase must be '+i)
  fields(r.parts,'missions.relay.parts',['fuse','cell'])
  for(const [id,part] of Object.entries(r.parts)){
    const path='missions.relay.parts.'+id
    ref(items,id,path)
    fields(part,path,['name','request'])
    text(part.name,path+'.name')
    text(part.request,path+'.request')
  }
  number(r.radioRange,'missions.relay.radioRange')
  ref(supply.pools,r.fallback,'missions.relay.fallback')
  ref(items,r.weapon,'missions.relay.weapon')
  need(items[r.weapon].slot==='gun','missions.relay.weapon','expected a ranged weapon')
  ref(items,r.ammunition,'missions.relay.ammunition')
  units(r.rounds,'missions.relay.rounds')
  ref(encounters.waves,r.encounter,'missions.relay.encounter')
  bag(items,r.reward,'missions.relay.reward')
  fields(t,'missions.lostPack',['modes','unlock','start','reward','capacity','training'])
  refs(modes,t.modes,'missions.lostPack.modes')
  need(!t.modes.includes('horde'),'missions.lostPack.modes','horde has no companions')
  fields(t.unlock,'missions.lostPack.unlock',['mission','stage'])
  need(t.unlock.mission==='relay','missions.lostPack.unlock.mission','must follow the relay')
  ref(r.stages,t.unlock.stage,'missions.lostPack.unlock.stage')
  need(t.unlock.stage==='complete','missions.lostPack.unlock.stage','escort begins when the relay answers')
  bag(items,t.start,'missions.lostPack.start')
  bag(items,t.reward,'missions.lostPack.reward')
  number(t.capacity,'missions.lostPack.capacity')
  const weight=Object.entries(t.start).reduce((sum,[id,n])=>sum+items[id].weight*n,0)
  need(weight<=t.capacity,'missions.lostPack.capacity','starting bag is too heavy')
  training(skills,t.training,'missions.lostPack.training')
}

function caseLabel(pair,path){
  const [name,colour]=list(pair,path,2)
  text(name,path+'.label')
  need(Number.isInteger(colour)&&colour>=0&&colour<=0xffffff,path+'.colour','expected an RGB integer')
}
function checkEncounters({encounters:e,supply:s}){
  fields(e,'encounters',['journeys','waves','underground'])
  for(const [id,rules] of record(e.journeys,'encounters.journeys'))
    need(validRules(rules),'encounters.journeys.'+id,'unsupported journey settings')
  for(const [id,w] of record(e.waves,'encounters.waves')){
    const path='encounters.waves.'+id
    fields(w,path,['seconds','secondWaveAt','radius','count','population'])
    for(const key of ['seconds','secondWaveAt','radius','count'])units(w[key],path+'.'+key)
    need(w.secondWaveAt<w.seconds,path+'.secondWaveAt','must fall within the defence')
    need(w.radius>1,path+'.radius','no room for the player')
    need(w.population==='population',path+'.population','expected the infected presence rule')
  }
  const u=e.underground,path='encounters.underground'
  fields(u,path,['pressure','supplies','open','caches'])
  fields(u.pressure,path+'.pressure',Object.keys(storySigns))
  for(const [id,n] of Object.entries(u.pressure))number(n,path+'.pressure.'+id)
  const slots={...roomNames,train:1,hall:1,tunnel:1,transfer:1,throat:1,platform:1}
  refs(slots,u.open,path+'.open')
  record(u.supplies,path+'.supplies')
  ref(u.supplies,'hall',path+'.supplies')
  for(const [slot,data] of Object.entries(u.supplies)){
    const where=path+'.supplies.'+slot
    ref(slots,slot,where)
    const [pool,place,...label]=list(data,where,4)
    ref(s.pools,pool,where+'.pool')
    ref({...s.shops,...s.homes},place,where+'.place')
    caseLabel(label,where)
  }
  fields(u.caches,path+'.caches',['civilDefence','response','vaultArms','vaultRescue'])
  for(const [id,pair] of Object.entries(u.caches))caseLabel(pair,path+'.caches.'+id)
}

export function validateContent(data){
  fields(data,'catalogue',['format','items','skills','trades','recipes','supply','occupations','dialogue','missions','encounters'])
  need(data.format===contentFormat,'format','expected '+contentFormat)
  const objects=new Set()
  for(const [id] of salvage){
    unique(objects,id,'salvage')
    need(data.items[id]?.salvage,'items.'+id+'.salvage','missing dismantling yields')
  }
  for(const [id,it] of record(data.items,'items')){
    const path='items.'+id
    record(it,path)
    need(it.id===id&&/^[a-z][A-Za-z0-9_-]*$/.test(id),path+'.id','invalid or mismatched item ID')
    text(it.name,path+'.name')
    text(it.group,path+'.group')
    number(it.weight,path+'.weight')
    ref(glyphs,it.icon,path+'.icon')
    if(it.group==='Provisions')checkProvision(it,path)
    if(it.group==='Care')checkCare(it,path)
    if(it.group==='Salvage'||own(it,'salvage')||it.action==='Dismantle'){
      need(objects.has(id),path+'.salvage','unknown salvage item')
      checkSalvage(data.items,it,path)
    }
    if(own(it,'souvenir')){
      ref(souvenirs,it.souvenir,path+'.souvenir')
      need(souvenirs[it.souvenir].id===id&&it.group==='Finds'&&!it.exclusive&&!it.slot,path+'.souvenir','wrong keepsake')
      number(it.value,path+'.value')
      text(it.note,path+'.note')
    }
    if(own(it,'packet')){
      ref(data.items,it.packet,path+'.packet')
      need(it.group==='Provisions'&&data.items[it.packet].sows===id,path+'.packet','expected the matching seed packet')
    }
    if(own(it,'sows')){
      ref(data.items,it.sows,path+'.sows')
      need(it.group==='Supplies'&&data.items[it.sows].packet===id,path+'.sows','expected the matching crop')
    }
    if(own(it,'returns'))ref(data.items,it.returns,path+'.returns')
  }
  for(const {id,venue} of Object.values(souvenirs))
    need(data.items[id]?.souvenir===venue,'items.'+id+'.souvenir','missing keepsake for '+venue)
  for(const id of dressingOrder){
    const supply=data.items[id]
    need(supply?.group==='Care'&&supply.injury&&supply.bleed&&!supply.exclusive,'items.'+id,'expected an ordinary dressing')
  }
  checkRecipes(data)
  checkSupply(data)
  checkOccupations(data)
  checkDialogue(data)
  checkEncounters(data)
  checkMissions(data)
}
