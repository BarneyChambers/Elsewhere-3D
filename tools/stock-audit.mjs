import {strict as assert} from 'node:assert'
import {fileURLToPath} from 'node:url'
import {World} from '../Elsewhere/src/world.js'
import {hash,tile} from '../src/geo.js'
import {marketDay} from '../src/trade.js'
import {merchantFor} from '../src/stock/merchants.js'
import {markets} from '../src/food/seasonings.js'
import {restaurantFor} from '../src/stock/kitchens.js'
import {regionalGoods} from '../src/stock/regional-food.js'
import {surfaceGoods} from '../src/stock/sources.js'
import {souvenirs,souvenirAt} from '../src/souvenirs.js'
import {displays} from '../src/stock/displays.js'
import {buildingVisits} from '../src/venues/visits.js'
import {upperRoom} from '../src/interior.js'
import {Land} from '../src/tiles.js'
import {papers} from '../src/papers.js'
import {items,weight} from '../src/items.js'
import {manifest} from '../src/delivery.js'
import {luggageLimit} from '../src/garage.js'
import {transportFor} from '../src/stock/transport.js'
import {guns} from '../src/field-kit.js'
import {ordnance} from '../src/ordnance.js'
import {issue,implementsByUse,implementUse} from '../src/stock/equipment.js'
import {militaryLine} from '../src/stock/military.js'
import {acceptsClothes,uniformStock} from '../src/stock/workwear.js'
import {specialtyFor,specialties} from '../src/stock/specialties.js'
import {gatheringFor} from '../src/stock/gathering.js'
import {homeSafe,safePistols,safeRounds} from '../src/stock/home-safe.js'
import {stockFor,restricted} from '../src/local-stock.js'

// The assertions deliberately check the finished bag against its physical
// source. A second supplement introducing a gun would bypass a pool-only test.
const groceries=new Set(Object.values(markets).flat())
export function checkSource(f,bag,seed=0){
  const check=(valid,id)=>assert.ok(valid,f.id+' · '+f.name+' · '+id)
  // Bakeries have both a stocked public counter and an empty drawer
  // for the player's loaves, including on generated upper floors.
  if(f.fitting==='breadBox'){
    check(f.storage&&f.capacity===6&&f.id===f.room+'/breadBox','invalid bread box')
    check(!Object.keys(bag).length&&!surfaceGoods(f),'private bread box advertised or prefilled')
    return
  }
  if(f.military){
    const line=militaryLine(f)
    check(line,'invalid military case')
    for(const [id,n] of Object.entries(bag)){
      check(Object.hasOwn(items,id)&&line.ids.includes(id)&&n===(line.fixed[id]??1),id)
      if(issue.bottom.includes(id)||issue.deep.includes(id)||id==='vaultRation')check(f.military==='command',id)
      check(id!=='vaultSerum'&&!issue.heavy.includes(id),id)
      if(issue.demolition.includes(id)){
        // Only the two compatible single-stack reloads leave the deep
        // issue pool. Verify the precise bay separately from the manifest.
        const bays=id==='fw172'?['centre/3','inner0/0','inner3/0']:id==='fw174'?['inner0/0','inner1/2']:[]
        check(f.military==='arms'&&n===3&&bays.some(key=>f.id===f.militarySite+'/military/'+key+'/arms'),id)
      }
    }
    for(const id of Object.keys(line.fixed))check(bag[id]===line.fixed[id],id)
    for(const group of line.draws)check(group.filter(id=>bag[id]).length===1,'missing or duplicate military draw')
    return
  }
  if(f.pickup){
    check(Object.keys(bag).length===1&&bag[f.pickup]===1,'loose item mismatch')
    if(f.place==='civic')check(f.pickup!=='ticket','railway ticket on a public desk')
    if(f.displayLine){
      check(displays[f.displayLine]?.ids?.includes(f.pickup),'unexpected display item '+f.pickup)
      check(items[f.pickup]?.name===f.name,'wrong displayed name')
    }
  }
  if(f.roadStock||f.vehicle){
    check(transportFor(f),'unknown vehicle cargo')
    const possible=surfaceGoods(f)
    for(const id of Object.keys(bag))check(possible.includes(id),'unlisted load '+id)
    if(f.capacity)check(weight(bag)<=f.capacity,'luggage too heavy')
  }
  if(f.gathering){
    const crop=gatheringFor(f)
    check(crop,'unrecognised gathering site')
    check(Object.keys(crop.stock).some(id=>bag[id]),'no crop')
    for(const id of Object.keys(bag))check(crop.stock[id]||crop.extra.choices.some(c=>c.items[id]),id)
  }
  if(bag.ticket&&!f.metro){
    const travel=!f.post&&['traveller','departure'].includes(f.place)
    const owner=f.vehicle&&[4,5].includes(f.model)
    check(travel||owner||f.stall==='luggage'||f.displayLine==='terminal'||specialtyFor(f)==='terminal','railway ticket outside a rail or travel source')
  }
  const keepsake=souvenirAt(f)
  if(keepsake)check(bag[keepsake]===1,'missing keepsake '+keepsake)
  const armory=f.metro&&f.reserve&&f.stock==='arsenal'
  const sealed=f.metro&&['vaultArms','response','civilDefence'].includes(f.stock)
  const tools=implementsByUse[implementUse(f)]??[]
  if(homeSafe(f)){
    const guns=Object.keys(bag).filter(id=>id!=='ammo')
    check(guns.length===1&&safePistols.includes(guns[0])&&bag[guns[0]]===1,'one compact pistol')
    check(Number.isInteger(bag.ammo)&&bag.ammo>=safeRounds[0]&&bag.ammo<=safeRounds[1],'safe ammunition')
    return
  }
  const issueDesk=f.fitting==='shelf'&&['sporting','police'].includes(f.issue)
  check(Object.keys(bag).length,'empty')
  const line=specialties[specialtyFor(f)],clothing=f.workwear&&uniformStock(f,seed)
  if(f.workwear)check(acceptsClothes(f),f.workwear)
  if(bag.found_chefJacket||bag.found_toque)check(f.workwear==='kitchen','kitchen uniform')
  for(const [id,n] of Object.entries(bag)){
    check(Object.hasOwn(items,id)&&Number.isSafeInteger(n)&&n>0,id)
    if(groceries.has(id)){
      const stock=regionalGoods(f)
      check(!!stock&&(stock.local.includes(id)||stock.imports?.includes(id)),'misplaced regional food '+id)
    }
    if(items[id].souvenir){
      check(id===keepsake,'misplaced keepsake '+id)
      continue
    }
    if(line)check(Object.hasOwn(line.stock,id)||line.extra.choices.some(b=>Object.hasOwn(b.items,id))||
      Object.hasOwn(clothing??{},id)||tools.includes(id),id)
    if(!restricted(id))continue
    if(guns[id])check(armory||sealed||issueDesk&&issue[f.issue].includes(id),id)
    if(guns[id]?.family==='launcher'||issue.deep.includes(id))check(armory&&f.depth>=32,id)
    if(issue.bottom.includes(id))check(armory&&f.depth===40,id)
    if(ordnance[id])check(armory||f.metro&&f.stock==='vaultArms',id)
    if(issue.demolition.includes(id))check(armory&&f.depth>=24,id)
    if(!f.metro&&!issueDesk)check(tools.includes(id)||f.issue==='rescue'&&implementsByUse.rescue.includes(id),id)
    if(id==='vaultRation'||id==='vaultSerum')check(f.metro&&f.reserve&&f.stock==='relic'&&f.depth>=(id==='vaultSerum'?40:32),id)
  }
}

export function survey(radius,examples){
  const sectors=new Map(),visits=new Map(),reached=new Set(),keepsakes=new Set()
  for(const [name,{seed,point,parcel}] of buildingVisits){
    if(!sectors.has(seed))sectors.set(seed,new Set())
    const [x,z]=point.map(tile)
    for(let i=x-radius;i<=x+radius;i++)for(let j=z-radius;j<=z+radius;j++)sectors.get(seed).add(i+','+j)
    visits.set(seed+'/'+parcel,name)
  }
  for(const [seed,cells] of Object.entries(examples?.extra??{})){
    if(!sectors.has(seed))sectors.set(seed,new Set())
    for(const [i,j] of cells)sectors.get(seed).add(i+','+j)
  }
  const report={seeds:sectors.size,sectors:0,visits:0,keepsakes:{},containers:0,publicSources:0,publicStacks:0,items:{},sources:{},workwear:{},specialties:{},displays:{},markets:{},restaurants:{},merchants:{},offered:{},requested:{},harvests:{},transport:{},launchers:[]}
  for(const [seed,tiles] of sectors){
    const land=new Land(new World(seed,{cacheScale:.25})),key=hash(seed)
    const seen=new Set(),rooms=new Set()
    const inspect=f=>{
      if(seen.has(f.id))return
      seen.add(f.id)
      const site=visits.get(seed+'/'+(f.reserve?f.id.split('/reserve/')[0]+'/shelter':f.room))
      if(site)reached.add(site)
      const bag=stockFor(f,key)
      checkSource(f,bag,key)
      const market=regionalGoods(f)
      if(market){
        const row=report.markets[f.region]??={fixtures:0,local:0,imports:0,places:{}}
        row.fixtures++
        row.places[f.place]=(row.places[f.place]||0)+1
        if(market.local.some(id=>bag[id]))row.local++
        if(market.imports?.some(id=>bag[id]))row.imports++
      }
      if(f.counter){
        const merchant=merchantFor(f)
        const {shelf,wanted}=marketDay({trades:{},seedInt:key,day:1},f)
        assert.equal(Object.keys(shelf).length,6,f.id)
        assert.ok(merchant.wanted.includes(wanted)&&!shelf[wanted],f.id)
        const menu=restaurantFor(f)
        if(menu&&merchant===menu.seller){
          const orders=Object.keys(shelf).filter(k=>menu.plates.includes(k))
          assert.ok(orders.length>0,f.id+' · missing house dish')
          const ratings=report.restaurants[f.cuisine]??={counters:0,servings:{}}
          ratings.counters++
          for(const id of orders)ratings.servings[id]=(ratings.servings[id]||0)+1
        }
        report.merchants[merchant.label]=(report.merchants[merchant.label]||0)+1
        report.requested[wanted]=(report.requested[wanted]||0)+1
        for(const id of Object.keys(shelf)){
          assert.ok(!restricted(id)&&!items[id].exclusive&&!items[id].costume&&!items[id].souvenir,f.id+' · '+id)
          examples?.observe('buy',f,id,shelf[id])
          report.offered[id]=(report.offered[id]||0)+1
        }
      }
      const keepsake=souvenirAt(f)
      if(keepsake){
        report.keepsakes[keepsake]=(report.keepsakes[keepsake]||0)+1
        if(site){
          assert.equal(site,'building-'+items[keepsake].souvenir,site)
          assert.ok(!keepsakes.has(site),site+' duplicate keepsake')
          keepsakes.add(site)
        }
      }
      const publicIds=surfaceGoods(f)
      if(publicIds){
        report.publicSources++
        for(const id of Object.keys(bag)){
          assert.ok(publicIds.includes(id),f.id+' · '+f.name+' · missing guide entry for '+id)
          report.publicStacks++
        }
      }
      const line=specialtyFor(f)
      if(f.displayLine){
        const row=report.displays[f.displayLine]??={}
        row[f.pickup]=(row[f.pickup]||0)+1
      }
      const shipment=transportFor(f)
      if(shipment)report.transport[shipment]=(report.transport[shipment]||0)+1
      if(f.gathering)report.harvests[f.gathering]=(report.harvests[f.gathering]||0)+1
      if(line)report.specialties[line]=(report.specialties[line]||0)+1
      if(f.workwear){
        const fabrics=uniformStock(f,key)
        assert.ok(fabrics,f.id+' missing garments')
        for(const id of Object.keys(fabrics))assert.ok(bag[id],f.id+' missing '+id)
        report.workwear[f.workwear]=(report.workwear[f.workwear]||0)+1
      }
      report.containers++
      const group=f.military?'military/'+f.military:f.issue||f.stock||f.fitting||f.kind
      const source=report.sources[group]??={fixtures:0,units:0,guns:0,ammo:0,explosives:0,launchers:0}
      source.fixtures++
      for(const [id,n] of Object.entries(bag)){
        examples?.observe('search',f,id,n)
        source.units+=n
        report.items[id]=(report.items[id]||0)+n
        if(guns[id])source.guns+=n
        if(id==='ammo')source.ammo+=n
        if(ordnance[id]||id==='grenade')source.explosives+=n
        if(guns[id]?.family==='launcher'){
          source.launchers+=n
          report.launchers.push({seed,container:f.id,depth:f.depth,id})
        }
      }
    }
    for(const xy of tiles){
      const sector=land.generate(...xy.split(',').map(Number),0,'survival')
      examples?.enter(seed,xy,sector)
      report.sectors++
      for(const f of sector.containers)inspect(f)
      for(const v of [...sector.vehicles,...sector.cycles??[]]){
        inspect({...manifest(v),p:v.p,capacity:luggageLimit(v),name:'Parked vehicle'})
      }
      for(const r of sector.rooms){
        if(rooms.has(r.id))continue
        rooms.add(r.id)
        if(r.stairs?.levels>1){
          const upstairs=upperRoom(r,1)
          if(!upstairs.unsuitable)for(const f of upstairs.containers)inspect(f)
        }
      }
    }
  }
  report.visits=reached.size
  report.distinct=Object.keys(report.items).length
  if(radius){
    assert.deepEqual([...buildingVisits.keys()].filter(k=>!reached.has(k)),[])
    assert.deepEqual(Object.values(souvenirs).filter(s=>!report.keepsakes[s.id]),[])
    assert.deepEqual(reached,keepsakes)
  }
  return report
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const flags=process.argv.slice(2)
  assert.ok(flags.every(k=>['--districts','--json'].includes(k)),'Use --districts and/or --json')
  const s=survey(flags.includes('--districts')?1:0)
  if(flags.includes('--json'))console.log(JSON.stringify(s,null,2))
  else{
    console.log(`${s.seeds} seeds · ${s.sectors} sectors · ${s.visits} visits with stock · ${s.containers} containers · ${s.distinct} distinct items`)
    console.log(s.publicStacks+' stacks matched the guide at '+s.publicSources+' public sources')
    console.log(Object.keys(s.keepsakes).length+' distinct venue keepsakes')
    console.log(Object.keys(papers).filter(id=>s.items[id]).length+' different printed finds')
    console.table(s.sources)
    console.table(s.workwear)
    console.log(Object.keys(s.transport).length+' vehicle assortments sampled')
    console.log(Object.keys(s.displays).length+' worktop assortments sampled')
    console.log(`${s.launchers.length} launchers · command reserves or underground armouries at 32 m or deeper`)
  }
}
