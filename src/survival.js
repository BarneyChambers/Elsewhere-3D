import {liveSource} from './server-actions.js'
import {prepareLocalCamp} from './world-depth/host/owner/solo-camp.js'
import {mixExpiry,splitExpiry,spoil} from './food/freshness.js'
import {missionRules,relayParts,relayShipment} from './mission-rules.js'
import {dropPoint} from './stock/placing.js'
import {phrase} from './message-format.js'
import {visiblePickup} from './stock/displays.js'
import {applyCare} from './care.js'
import {campIntegrity} from './skills.js'
import {campContact,packingReason} from './camp-contact.js'
import {defence,salvagePart} from './camp/state.js'
import {feedHearth} from './camp/rack-time.js'
import {collectRain,surveyRain} from './camp/rain.js'
import {campSource,campStock,rememberCaravan} from './caravan.js'
import {fish,harvestTime,hasRegrown,newGrowth,pickedClean,sow,surveyPlot,tendPlot} from './fieldwork.js'
import {freshCondition,nourish,learning,study,areas} from './wellbeing.js'
import {radioMessage} from './field-log.js'
import {recording,noteTapes} from './recordings.js'
import {sip} from './food-props.js'
import {recordKeepsake} from './souvenirs.js'
import {recoverBonus} from './infected-notes.js'
import {useFind,transcribe,isPaper,includeParcel,markSearched,nextRing,clockText} from './finds.js'
import {uniformStock} from './stock/workwear.js'
import {privateParcel,privateContents} from './stock/parcels.js'
import {stockFor} from './local-stock.js'
import {announceOutages,fillBottle,settleFridge,connectFloor,connectFridge} from './household.js'
import {canCook} from './room-power.js'
import {advanceShelter,shelterWarning,shelterAlarm} from './shelter-care.js'
import {costumeCare,releaseCostume} from './wardrobe/costume-loot.js'
import {dress as costumeOutfit} from './wardrobe/wardrobe.js'
import {transferFabric,takeFabric,stowFabric,removeDyes,addDefaultDye} from './wardrobe/recovery.js'
import {isWearable} from './infected-gear.js'
import {infectedStock,outfits,profession} from './professions.js'
import {foundWeapon} from './weapon-quest.js'
import {offerAction,inHands,needsHands} from './action-bar.js'
import {roomFor,kgLimit,fits,packMass} from './packing.js'
import {cancelField,reconcileLoads,returnLoan} from './field-state.js'
import {planCamp,matchesCamp} from './camp-plan.js'
import {placeCargo} from './mantle.js'
import {impactNoise} from './impact-noise.js'
import {footSurface,stepReach} from './action-noise.js'
import {handling} from './audio-cues.js'
import {nightWatch,nightRestWarning} from './night-watch.js'
import {lightRadius,isLamp} from './camp-light.js'
import {celestial,climateAt,weatherNow} from './climate.js'
import {closedRide} from './weather-cover.js'
import {clamp,random,hash,roll,dist2,add,sub,dir,at,unit,lerp,facing,heading,pad2} from './geo.js'
import {items,skills,recipeFor,level,weight,change} from './items.js'
import {craftPlan,craftXP,spareFabrics} from './craft-plan.js'
import {madeForList} from './shopping.js'
import {reclaimPlans} from './reclaim.js'

import {advanceVitals,campHeat} from './metabolism.js'
import {advanceAppearanceTime} from './human/persistence.js'
import {normalEnergy,sickLimit} from './condition-guide.js'

const bankSamples=[2.7,1.2].flatMap(range=>
  Array.from({length:8},(_,n)=>add([0,0],dir(n*Math.PI/4),range)))

function settlePack(g){
  for(const id in g.perishable){
    const lost=spoil(g.bag,g.perishable,id,g.clock)
    if(lost)g.message(items[id].name+' spoiled'+(g.bag[id]?' × '+lost:''))
  }
}

function worldStep(g,start){
  announceOutages(g,start)
  const smoke=advanceShelter(g,start)
  if(g.bag.departure&&g.stats.chimed!==g.day&&Math.floor(start)!==Math.floor(g.clock)){
    const {sunset}=celestial(g.seedInt,g.clock,g.p[1])
    if(Math.floor(start)%1440<Math.floor(sunset)-30&&Math.floor(g.clock)%1440>=Math.floor(sunset)-30){
      g.stats.chimed=g.day
      g.sound('clock');g.message('Last departure  ·  sunset at '+clockText(sunset),6)
    }
  }
  return smoke
}

export class Survival {
  constructor(){
    this.wellbeing=freshCondition()
    this.finishedShelves={}
    this.clock=475;this.time=0;this.health=100;this.stamina=100;this.food=83;this.water=81
    this.energy=normalEnergy;this.warmth=87;this.mood=78;this.bleed=0;this.pain=0;this.infection=0
    this.illness=0;this.charge=86;this.torch=false;this.rain=0;this.snow=0;this.packSnow=0;this.wet=.84;this.damage=0
    this.equip={};this.skills={};this.order=[];this.perishable={};this.storedExpiry={};this.bag={water:2,beans:1,bandage:2,cloth:2,matches:1,radio:1,lure:1}
    this.stats={kills:0,distance:0,searched:0,crafted:0,built:0,driven:0}
    this.finds=[];this.prints=[];this.alarm=-1;this.trades={}
    this.records=[];this.notes=0;this.cache={};this.storedFabrics={};this.exchangePapers={};this.killed={}
    this.harvest={regrowth:{},shoals:{}}
    this.fridges={};this.taps={}
    this.structures=[];this.drops=[];this.serial=0;this.crashed={}
    this.messages=[];this.available=true
  }
  get day(){return 1+Math.floor(this.clock/1440)}
  get date(){const m=Math.floor(this.clock)%1440;return pad2(Math.floor(m/60))+':'+pad2(m%60)}
  get dark(){return climateAt(this).dark}
  get load(){return packMass(this.bag,this.testKit,this.loan,this.loanCount)}
  get capacity(){return kgLimit(this)}
  get weather(){return weatherNow(this)}
  get degrees(){return climateAt(this).degrees}
  clearMessage(group){
    const i=this.messages.findIndex(m=>m.group===group)
    if(i>=0)this.messages.splice(i,1)
  }
  message(text,duration=3.35,group){
    if(group)this.clearMessage(group)
    if(this.messages.at(-1)?.text===text)this.messages.pop()
    this.messages.push({text,until:this.time+duration,group})
    // Keep the relay receipt visible through bulk transfers.
    if(this.messages.length>4){
      const first=this.messages[0]
      this.messages.splice(first.group==='relay'&&first.until>this.time?1:0,1)
    }
  }
  log(text){
    this.records.push({text,time:this.date,day:this.day})
    if(this.records.length>80)this.records.shift()
  }
  skill(key){return level(this.skills[key])}
  train(key,n){
    const a=this.skill(key)
    this.skills[key]=(this.skills[key]||0)+n*learning(this,key)
    if(this.skill(key)>a)this.message(skills[key]+'  ·  Level '+this.skill(key))
  }
  give(id,n=1,start=this.clock){
    if(!Object.hasOwn(items,id)||!Number.isSafeInteger(n)||!n)return false
    return this.exchange({[id]:n},start)
  }
  // Judge capacity against the whole exchange. Rechecking each line after
  // spending the inputs can strand the output when a save has overflow.
  exchange(delta,start=this.clock,dates){
    settlePack(this)
    if(roomFor(this,delta))return false
    for(const [id,n] of Object.entries(delta))if(n)this.#applySupply(id,n,start,dates?.[id])
    return true
  }
  #applySupply(id,n,start,expiry){
    if(n<0&&this.fabrics?.[id])this.fabrics=removeDyes(this.fabrics,id,this.bag[id],-n)
    change(this.bag,id,n)
    if(n>0&&this.fabrics?.[id])addDefaultDye(this,id,n)
    if(n>0&&this.loaded&&items[id].slot==='gun')this.loaded[id]??=0
    if(n>0&&items[id].souvenir)recordKeepsake(this,id)
    if(n>0){offerAction(this,id);foundWeapon(this,items[id].slot)}
    if(n>0&&this.deck){
      const tape=recording(id)
      if(tape)this.deck.found|=1<<tape.index
    }
    if(!this.bag[id]){
      if(this.heldItem===id)this.clearHands()
      delete this.perishable[id]
      if(this.loan===id){delete this.loan;delete this.loanCount}
      if(items[id].costume)releaseCostume(this)
      const slot=items[id].slot
      if(slot==='gun'&&this.equip[slot]===id)cancelField(this)
      if(slot==='blade'&&this.equip[slot]===id)this.melee?.reset(this)
      if(slot&&this.equip[slot]===id)delete this.equip[slot]
    }
    else if(items[id].perish){
      const previous=this.bag[id]-n,date=this.perishable[id]
      this.perishable[id]=n<0?splitExpiry(date??start+items[id].perish,previous,-n).left:
        mixExpiry(date,previous,expiry??start+items[id].perish,n)
    }
    if(id===this.loan&&n<0)this.loanCount=Math.min(this.loanCount,this.bag[id])
    if(this.loaded&&n<0&&(id==='ammo'||items[id].slot==='gun'))reconcileLoads(this)
  }
  get activeFires(){return this.structures.filter(b=>b.type==='fire'&&b.until>this.clock)}
  canUseService(f){
    if(f.type==='stove')return !!this.room&&f.room===this.room.id&&!this.driving&&!this.flight&&
      Math.abs(f.y-this.y-.8)<.93&&this.space.cast(this.p,this.y+1.19,f.p,f.y,.028,f.unit||f.id)>.96
    return !this.room&&!this.driving&&!this.flight&&Math.abs(f.y-this.y-1)<1.14&&
      this.space.cast(this.p,this.y+1.19,f.p,f.y,.028,f.id)>.96
  }
  get hob(){
    if(this.driving||this.passenger||this.flight||this.pilot||this.helm||this.trainTrip||this.board||!this.space?.nearby)return undefined
    if(this.room)return this.space.nearby(this.p,'fixtures',2.48,this.room).find(f=>f.type==='stove'&&canCook(this,f)&&this.canUseService(f))
    return this.space.nearby(this.p,'fixtures',2.48).find(f=>f.type==='boiler'&&this.canUseService(f))||campSource(this)
  }
  get atFire(){return !!campHeat(this,this.clock)||!!this.hob}
  clearHands(){
    if(this.handUse)this.handRelease=true
    this.handUse=null
    delete this.heldItem
  }
  holdItem(id,stow=true){
    if(this.dead||this.health<=0||this.board||this.flight||this.pilot||this.helm||this.passenger||
      this.driving||this.trainTrip||!Object.hasOwn(items,id)||!this.bag[id])return false
    settlePack(this)
    if(!this.bag[id])return false
    const item=items[id]
    if(!stow&&inHands(this)===id)return true
    if(item.slot==='gun'||item.slot==='blade')return this.use(id)
    if(item.slot&&this.equip[item.slot]===id){this.message('Remove '+item.name+' first');return false}
    const puttingAway=this.heldItem===id
    this.clearHands()
    if(!puttingAway){
      cancelField(this);this.melee?.reset(this)
      delete this.equip.gun;delete this.equip.blade
      this.heldItem=id
    }
    this.sound('moveItem')
    this.message((puttingAway?'Stowed ':'In hands · ')+item.name,1.5)
    return true
  }
  useFromPack(id,source){
    if(!Object.hasOwn(items,id))return false
    if(needsHands(id)&&inHands(this)!==id){
      this.message('Take '+items[id].name+' in your hands first')
      return false
    }
    return this.use(id,source)
  }
  use(id,source){
    if(this.dead||this.health<=0)return false
    settlePack(this)
    if(!this.bag[id]){
      if(id==='empty')this.message('Bring an empty bottle')
      return false
    }
    const it=items[id]
    if(it.throwable)return this.effects.throw(this,id)
    if(it.costume){
      // The inventory command already runs on both the local replica and
      // the authority. Never send a second wardrobe command for a pickup.
      if(this.benchmark||this.trainTrip)return false
      this.wardrobe=costumeCare(this,costumeOutfit(it.costume,this.wardrobe?.seed??0))
      this.message('Wearing '+it.name)
      return true
    }
    if(it.group==='Finds'||it.salvage)return useFind(this,id)
    let consume=true
    if(it.group==='Provisions'){
      if(it.ingredient){this.message('Use recipes to prepare '+it.name);return false}
      if(!['food','water','warmth','energy','mood'].some(k=>it[k]>0&&this[k]<100)){
        this.message('Already full');return false
      }
      const drawn=this.heldItem===id
      // Spoilage can temporarily put a pack over its slot limit. The
      // last drink still frees a pocket for the bottle in one exchange.
      if(it.returns){
        if(!this.exchange({[id]:-1,[it.returns]:1})){
          if(!this.give(id,-1))return false
          this.addDrop(this.p,'dropped',null,{[it.returns]:1})
          this.message(items[it.returns].name+' left at your feet')
        }
        consume=false
      }
      this.food=clamp(this.food+(it.food||0),0,100)
      this.water=clamp(this.water+(it.water||0),0,100)
      this.illness=clamp(this.illness+(it.risk||0),0,100)
      nourish(this,id)
      const drink=sip(id)
      this.sound(drink?'drink':'eat');this.gesture={name:'Consume',length:1.53,item:id,drink,drawn}
    }else if(it.group==='Care'){
      if(!applyCare(this,it,source?.area))return false
      this.sound('bandage')
    }else if(it.slot){
      const next={...this.equip}
      if(next[it.slot]===id)delete next[it.slot]
      else next[it.slot]=id
      const problem=roomFor(this,{},next)
      if(problem){this.message(problem);return false}
      if(this.heldItem===id)this.clearHands()
      if(it.slot==='gun'||it.slot==='blade')this.changeHand(id,it.slot)
      if(this.equip[it.slot]===id){delete this.equip[it.slot];this.message('Removed '+it.name)}
      else{this.equip[it.slot]=id;this.message('Equipped '+it.name)}
      this.sound(it.slot==='gun'?'equip':it.slot==='blade'?'sword':'wear');return true
    }else if(it.place){
      if(!this.build(id,source?.placement))return false
    }else if(id==='powerStation'){
      return connectFloor(this)
    }else if(id==='cell'){
      if(this.charge>98){this.message('Torch already charged');return false}
      this.charge=100;this.sound('light')
    }else if(id==='book'){
      const pool=Object.keys(skills).filter(k=>this.skill(k)<10)
      if(!pool.length){this.message('All skills mastered');return false}
      if(!study(this,source?.skill??pool[Math.floor(roll(this.seedInt,++this.serial)*pool.length)]))return false
      this.mood=Math.min(100,this.mood+6);this.sound('page')
    }else if(id==='token'){
      const notes=['The last voice on 88.4 said to look for the red beacon above the rooftops.',
        'Keep an eye on the gutters when it rains. Barrels fill faster than you think.',
        'We left a fuse in a row of cars. The roads are never truly quiet.',
        'Do not sleep near a lit torch. They can see it from the next street.',
        'The keeper took the last train. Someone else still answers the calls.']
      const text=notes[this.notes++%notes.length];this.log(text);this.message(text,6);this.sound('page')
    }else if(id==='radio'){
      this.message(radioMessage(this),8);this.sound('radio');return true
    }else if(id==='lure'){
      const d=facing(this.camYaw),end=add(this.p,d,16)
      // Throw from the occupied cabin. The walk up to a car and every
      // other vehicle on the street still have ordinary solid cover.
      const ride=!this.board&&!this.rideBoard&&(this.driving||this.passenger)
      const r=this.space.cast(this.p,this.y+1.12,end,this.y+.55,.08,ride)
      const p=add(this.p,d,Math.max(0,16*r-.51))
      const y=this.space.get(p)?this.space.ground(p,this.y):this.y
      this.horde.lure(p,y);this.sound('lure',p,1,y)
      this.gesture={name:'OverhandThrow',length:.76}
    }else if(id==='fuel'||id==='service'||id==='roadTin'){
      return this.serviceVehicle(id)
    }else if(id==='seed'||it.sows){
      return sow(this,id)
    }else if(id==='line'){
      return fish(this)
    }else if(id==='empty'){
      return fillBottle(this,source)
    }else if(id==='rag'){return this.craft('cloth')}
    else {this.message(it.note);return false}
    if(it.group!=='Care'){
      this.energy=clamp(this.energy+(it.energy||0),0,100)
      this.warmth=clamp(this.warmth+(it.warmth||0),0,100)
      this.mood=clamp(this.mood+(it.mood||0),0,100)
    }
    if(consume)this.give(id,-1)
    if(it.injury&&source?.area)this.message(areas[source.area][0]+' · Used '+it.name+' · '+(this.bag[id]||0)+' left',3.35,'treatment')
    else if(!it.place&&id!=='token'&&id!=='book')this.message('Used '+it.name)
    this.checkMission()
    return true
  }
  craft(key,count=1,token){
    if(this.dead||this.health<=0)return false
    settlePack(this)
    const r=recipeFor(key,this)
    const plan=token===undefined?craftPlan(this,r,count):
      count===1&&reclaimPlans(this,r).find(p=>p.token===token)
    if(!plan){this.message('Supplies changed · check the recipe again');return false}
    const {reason,total,delta}=plan
    if(reason){this.message(reason);return false}
    const saved=spareFabrics(this,delta)
    if(!this.exchange(delta))return false
    if(saved)this.fabrics={...this.fabrics,...saved}
    const id=r.id
    this.prepared??={}
    this.prepared[id]=(this.prepared[id]||0)+total
    madeForList(this,r,count)
    this.stats.crafted+=count;this.train(r.skill,craftXP(count));this.sound('craft')
    this.message('Made '+items[id].name+(total>1?' × '+total:''));this.checkMission();return true
  }
  nearWater(){
    if(this.driving||this.passenger||this.flight||this.pilot||this.trainTrip||this.board||this.vault||
      this.descent||this.air||this.seat||this.support||this.helm&&this.speed>.43)return false
    if(this.swimming)return true
    // A narrow brook can pass inside the outer ring. Test the water
    // surface itself, including the vertical reach from a quay or bank.
    const q=[0,0]
    let outdoors=false
    for(const step of bankSamples){
      q[0]=this.p[0]+step[0];q[1]=this.p[1]+step[1]
      if(!this.space.water(q,this.y))continue
      if(!outdoors&&this.space.room(this.p,this.y))return false
      outdoors=true
      const y=this.space.height(q)
      if(Math.abs(this.y-y)<=1.22&&this.space.cast(this.p,this.y+1.2,q,y+.12,.025,this.helm?.id)>.985)return true
    }
    return false
  }
  addDrop(p,kind,ref,bag,refY=this.y,support=p===this.p?this.support:null,gear,outfit,costume,fabrics){
    const id=ref?'drop/'+ref:'drop/'+(++this.serial)
    const f={id,p:p.slice(),kind,name:kind==='infected'?'Fallen infected':'Dropped supplies',y:this.space.ground(p,refY)+.12}
    if(this.space.room(p)?.stairs)f.story=this.space.room(p,refY)?.level||0
    if(support)placeCargo(this,f,support)
    if(kind==='infected'&&!bag){
      f.outfit=outfit||profession(ref,this.seedInt)
      const row=outfits[f.outfit]
      f.name=(row.rare?'Rare · ':'')+row.role+' · belongings'
      bag=infectedStock(ref,this.seedInt,f.outfit)
      if(fabrics&&Object.keys(fabrics).length){
        for(const key in fabrics)change(bag,key,1)
        this.storedFabrics[id]=fabrics
      }
      if(costume){
        change(bag,costume.id,1)
        f.name='Super rare · '+costume.name+' · '+row.role
      }
    }
    const loot=bag||stockFor(f,this.seedInt)
    if(kind==='infected'&&isWearable(gear)){
      // A visible bag is additional to the item in its owner's pockets.
      f.gear=gear
      change(loot,gear,1)
    }
    if(!Object.keys(loot).length)return
    this.cache[id]=loot;this.drops.push(f)
    for(const k in loot)if(items[k]?.perish)this.storeUntil(id,k,this.clock+items[k].perish)
    return f
  }
  storeUntil(key,id,expiry){
    const times=this.storedExpiry[key]??={}
    times[id]=expiry
  }
  checkStorage(key){
    settleFridge(this,key)
    const times=this.storedExpiry[key],bag=this.cache[key]
    if(!times||!bag)return
    for(const id of Object.keys(times))spoil(bag,times,id,this.clock)
    if(!Object.keys(times).length)delete this.storedExpiry[key]
  }
  drop(id,n=1){
    if(items[id]?.perish)settlePack(this)
    if(!Object.hasOwn(items,id)||!Number.isSafeInteger(n)||n<=0||(this.bag[id]||0)<n)return false
    if(id===this.loan){
      if(!returnLoan(this))return false
      this.message('Returned '+items[id].name+' to the rack')
      return true
    }
    const expires=splitExpiry(this.perishable[id],this.bag[id],n).taken,fabric=transferFabric(this,id,n)
    if(!this.give(id,-n)){this.message('Empty some pockets before dropping '+items[id].name);return false}
    const f=this.addDrop(dropPoint(this,id),'dropped',null,{[id]:n},this.y,this.support)
    if(fabric)this.storedFabrics[f.id]={[id]:fabric}
    if(expires!=null)this.storeUntil(f.id,id,expires)
    // Only a confirmed drop lands in the world. Loot generation, a held
    // preview and a transfer inside the pack do not create impacts.
    const y=f.y-.12,meta={item:id,p:f.p,y},material=handling(meta)
    const soft=['cloth','paper','grass','wrapper'].includes(material)
    const kg=items[id].weight*n
    const reach=(soft?1.6:3.2)+Math.min(soft?1.4:8,Math.sqrt(kg)*2.3)
    const surface=footSurface(this,f.p,undefined,f)
    this.sound('drop',f.p,this.crouch?.61:1,y,meta)
    impactNoise(this,f.p,y,Math.max(1.4,stepReach(reach*(this.crouch?.61:1),surface)),{vehicle:f.support})
    this.message('Dropped '+items[id].name+(n>1?' × '+n:''))
    this.checkMission()
    return true
  }
  // A glance into Vicinity previews deterministic loot. Award search credit
  // and retain the cache only on interaction, never when opening a menu.
  peekLoot(f){
    if(hasRegrown(this,f))return newGrowth(f)
    if(Object.hasOwn(this.cache,f.id)){
      this.checkStorage(f.id)
      return this.cache[f.id]
    }
    // A stash or a dropped item has no procedural stock. Its shell can
    // arrive one frame before the bag in a crowded dedicated room.
    if(f.outfit||this.serverReplica&&(f.type==='stash'||f.id.startsWith('drop/')))return {}
    if(f.atShelf)return privateContents(this,f)
    if(f.caravan)return campStock(f)
    const bag=includeParcel(this,f,stockFor(f,this.seedInt,this.skill('forage')))
    if(f.id===this.mission?.cache){
      // Collect both essentials first, even with only a couple of slots left.
      const relay=missionRules.relay,first={}
      for(const id of relayParts){change(bag,id,1);first[id]=bag[id]}
      if(relayShipment(f)){
        bag[relay.weapon]=1
        change(bag,relay.ammunition,relay.rounds)
      }
      return {...first,...bag}
    }
    return bag
  }
  stockContainer(f){
    const first=!Object.hasOwn(this.cache,f.id)
    const fabrics=f.workwear&&first&&uniformStock(f,this.seedInt)
    const bag=this.cache[f.id]=this.peekLoot(f)
    if(fabrics)this.storedFabrics[f.id]={...fabrics}
    const car=f.vehicle&&this.vehicles[f.vehicle]
    if(first&&(car||f.stall)){
      const originals=Object.keys(bag).filter(isPaper)
      if(originals.length){
        if(car)car.papers=originals
        else this.exchangePapers[f.id]=originals
      }
    }
    for(const id in bag)if(items[id]?.perish&&this.storedExpiry[f.id]?.[id]==null)
      this.storeUntil(f.id,id,this.clock+items[id].perish)
  }
  reveal(f){
    if(f.caravan)rememberCaravan(this,f)
    const car=f.vehicle&&this.vehicles[f.vehicle]
    if(car)car.modified=true
    const fresh=!Object.hasOwn(this.cache,f.id)||hasRegrown(this,f)
    if(fresh){
      this.stockContainer(f)
      delete this.harvest.regrowth[f.id]
    }
    else this.checkStorage(f.id)
    if(f.fitting==='fridge')connectFridge(this,f)
    if(fresh||car?.sealed){
      if(car)delete car.sealed
      markSearched(this,f)
      this.stats.searched++
      if(['woodland','berry','crops'].includes(f.kind))this.train('forage',2)
      this.checkMission()
    }
  }
  openLoot(f){
    f=privateParcel(this,f)??f
    if(f.type==='stash'&&(!this.structures.includes(f)||!campContact(this,f)))return false
    this.reveal(f)
    const item=f.pickup&&visiblePickup(f.pickup,this.cache[f.id])
    if(item&&this.transfer(f,item))return
    if(!f.vehicle)this.sound('pack',null,1,undefined,{container:f.kind})
    this.onPanel('loot',f)
  }
  changeHand(id,slot){
    this.clearHands()
    if(slot==='gun')this.loaded[id]??=0
    this.lastGun=id
    cancelField(this)
    this.melee?.reset(this)
    delete this.equip[slot==='gun'?'blade':'gun']
  }
  // A remote clock update can age both sides between the quote and
  // confirmation. Settle them before checking availability or capacity.
  prepareTransfer(key){
    settlePack(this)
    this.checkStorage(key)
  }
  wearFrom(f,id,mode='wear'){
    if(f.type==='stash'&&(!this.structures.includes(f)||!campContact(this,f)))return 0
    this.prepareTransfer(f.id)
    const slot=items[id]?.slot,container=this.cache[f.id]
    if(!slot||!container?.[id])return 0
    const next={...this.equip,[slot]:id}
    const problem=roomFor(this,{[id]:1},next)
    if(problem){this.message(problem);return 0}
    if(this.coopWorld?.requestLoot(f,id,1,mode))return 0
    change(container,id,-1)
    change(this.bag,id,1)
    takeFabric(this,f.id,id,1,true)
    offerAction(this,id)
    foundWeapon(this,slot)
    this.equip=next
    if(items[id].exclusive)recoverBonus(this,f,id)
    if(slot==='gun'||slot==='blade')this.changeHand(id,slot)
    this.sound(slot==='gun'?'equip':'wear');this.message('Equipped '+items[id].name)
    this.cleanDrop(f)
    return 1
  }
  cleanDrop(f){
    if(!f.storage&&!Object.keys(this.cache[f.id]||{}).length){
      const i=this.drops.findIndex(d=>d.id===f.id)
      if(i!==-1){
        this.drops.splice(i,1)
        if(f.id!==this.mission?.cache)delete this.cache[f.id]
        delete this.storedExpiry[f.id]
        delete this.storedFabrics[f.id]
      }
    }
  }
  transfer(f,id,n=1,deposit=false,exact=false,intent='take'){
    if(f.type==='stash'&&(!this.structures.includes(f)||!campContact(this,f)))return 0
    this.prepareTransfer(f.id)
    const container=this.cache[f.id],bag=deposit?this.bag:container
    if(!container||!bag[id]||!items[id]||deposit&&!f.storage||!Number.isSafeInteger(n)||n<=0)return 0
    const requested=n
    n=Math.min(n,bag[id])
    if(deposit&&id===this.loan){
      n=Math.min(n,bag[id]-this.loanCount)
      if(!n){this.message('Return this loan to the playtest rack');return 0}
    }
    if(deposit&&f.capacity)n=Math.min(n,Math.floor((f.capacity+.00001-weight(container))/items[id].weight))
    if(!deposit)n=fits(this,id,n)
    if(n<=0){
      this.message(deposit?(f.companion?'Their pack is full':'Storage full'):roomFor(this,{[id]:1})||'Backpack full')
      return 0
    }
    if(exact&&n!==requested){this.message('Quantity changed · check the available amount');return 0}
    if(!deposit&&this.coopWorld?.requestLoot(f,id,n,exact?'exact':intent))return 0
    // Drag, Take all and direct pickups converge on this transfer. A
    // network room retains its existing server-owned inventory path.
    let camp
    if(!deposit&&id==='wall'&&f.id==='drop/camp-kit'&&this.mode==='explore'&&this.issuedCamp&&
       !this.roadSeat&&!this.serverReplica&&!this.coopWorld&&!this.metroParty&&!this.parcelReaders){
      if(n!==1||liveSource(this,f)!==f)return 0
      camp=prepareLocalCamp(this,f)
      if(!camp)return 0
    }
    const stored=this.storedExpiry[f.id]?.[id]
    const {taken,left}=splitExpiry(deposit?this.perishable[id]:stored,bag[id],n)
    const held=this.fabrics?.[id],fabric=deposit&&transferFabric(this,id,n)
    if(!this.exchange({[id]:deposit?-n:n},this.clock,!deposit&&taken!=null?{[id]:taken}:undefined)){
      this.message('Empty some pockets before stowing '+items[id].name)
      return 0
    }
    change(container,id,deposit?n:-n)
    // Nothing observable runs between subtracting the wall and storing
    // its receipt. A failed exchange never publishes a decision.
    if(camp)this.campCommand=camp
    if(!deposit&&items[id].exclusive)recoverBonus(this,f,id)
    if(deposit)stowFabric(this,f.id,id,n,fabric)
    else takeFabric(this,f.id,id,n,false,held)
    if(recording(id))noteTapes(this)
    if(items[id].perish){
      if(deposit)this.storeUntil(f.id,id,mixExpiry(stored,container[id]-n,taken??this.clock+items[id].perish,n))
      else if(left!=null)this.storeUntil(f.id,id,left)
    }
    this.checkStorage(f.id)
    this.sound(deposit?'stow':'take',null,1,undefined,{item:id})
    const component=!deposit&&this.mode==='survival'&&this.mission?.phase===missionRules.relay.stages.collect&&relayParts.includes(id)
    this.message((deposit?'Stowed ':'+ ')+n+' '+items[id].name,3.35,component?'relay':undefined)
    if(!deposit)pickedClean(this,f)
    if(!deposit)transcribe(this,f,id)
    if(items[id].slot==='gun'&&!deposit&&!inHands(this))this.use(id)
    this.checkMission();return n
  }
  build(id,request){
    const plan=planCamp(this,id,request?.turn??0)
    if(plan.reason){this.message(plan.reason);return false}
    if(request&&!matchesCamp(plan,request)){
      this.message('The site changed. Check the footprint again.')
      return false
    }
    const {p,u,y,w,d,h,door,story}=plan
    // A packed ring is the same hearth in the world. Keep fuel in the
    // inventory item so it survives transfer, dropping and a save/load.
    const type=id==='coldFire'?'fire':id
    const obj={id:'camp/'+ ++this.serial,type,p,u,y,name:items[type].name,created:this.clock,hp:campIntegrity(this.skill('craft'))}
    if(defence(obj))obj.ratedHealth=obj.hp
    if(door){
      obj.door=door
      this.space.blocked.add(door)
    }else{
      if(story)obj.story=story
      Object.assign(obj,{w,d,h})
      if(type==='fire')obj.until=this.clock+(id==='fire'?420:0)
      if(id==='plot')surveyPlot(this,obj)
      if(id==='collector'){
        obj.litres=0
        const site=surveyRain(this,obj)
        if(site)obj.catchment=site
      }
      if(id==='stash'){obj.storage=true;this.cache[obj.id]={}}
    }
    this.structures.push(obj);this.stats.built++
    if(id!=='coldFire')this.train('craft',3)
    const radius=this.mode==='survival'&&lightRadius(id)
    const text=id==='coldFire'?'Placed cold fire ring · Add 1 timber to light':
      'Placed '+obj.name+(radius?' · No new infected within '+radius+' m':'')
    this.log(text);this.message(text)
    this.gesture={name:id==='plot'?'Farm_PlantSeed':'Fixing_Kneeling',length:1.07}
    const barrier=type==='board'||type==='wall'
    const reach=barrier?18:type==='bedroll'||type==='plot'?3.6:9
    // The carpenter works on the near side. A clue embedded in the
    // closed panel would end the search outside instead of at the work.
    const source=barrier?lerp(p,this.p,Math.min(1,.68/Math.sqrt(dist2(this.p,p)))):p
    this.sound('build',source,Math.min(1,.27+reach*.065),y)
    impactNoise(this,source,y,reach)
    this.reindex()
    return true
  }
  removeBuild(obj,reclaim=true,instigator){
    if(!obj||!this.structures.includes(obj)||!Object.hasOwn(items,obj.type)||!items[obj.type].place)return false
    // Destruction during a fight or a shelter event can only affect objects
    // with hit points. Storage must never be removed by the damage path.
    const barrier=defence(obj),floor=reclaim==='ground',part=salvagePart(obj)
    if((!reclaim||floor)&&!barrier||reclaim&&barrier&&this.serverReplica)return false
    let packed=false
    if(reclaim){
      if(!campContact(this,obj)){this.message('Move closer on the same floor');return false}
      const reason=packingReason(this,obj)
      if(reason){this.message(reason);return false}
      if(!floor)packed=this.give(part||(obj.type==='fire'?'coldFire':obj.type))
      if(!packed&&!part&&!floor){
        this.message(barrier?'Backpack full · Use Camp workbench to set down the kit':'Backpack full')
        return false
      }
    }
    this.structures=this.structures.filter(s=>s!==obj)
    if(obj.type==='stash'){delete this.cache[obj.id];delete this.storedExpiry[obj.id];delete this.storedFabrics[obj.id]}
    if(obj.door)this.space.blocked.delete(obj.door)
    if(reclaim&&barrier){
      // An exit must still open with full pockets. Only the host commits
      // the recovery and allocates a drop ID when the return will not fit.
      const id=part||obj.type
      if(!packed)this.addDrop(this.p,'dropped',null,{[id]:1})
      this.message((part?'Dismantled · 1 ':packed?'Packed ':'Recovered ')+items[id].name+
        (packed?'':' at your feet'))
    }
    if(reclaim)this.sound('stow',obj.p)
    else{
      const y=obj.y??this.space.height(obj.p)
      this.sound('bash',obj.p,1,y+1.16)
      impactNoise(this,obj.p,y,obj.type==='snare'?8:19,{world:true,instigator})
    }
    this.reindex();return true
  }
  useBuild(s,pack=false){
    if(!this.structures.includes(s)||!campContact(this,s))return false
    if(!pack&&salvagePart(s)){
      this.onPanel('journal',{group:this.mode==='survival'?'Shelter':'Camp',campView:'bench',campItem:s.id})
      return true
    }
    if(defence(s))return this.removeBuild(s)
    if(pack||isLamp(s.type)){
      if(!this.removeBuild(s))return false
      this.message(s.type==='fire'?'Packed cold fire ring · Needs 1 timber':'Packed '+s.name)
      return true
    }
    switch(s.type){
      case 'stash':this.openLoot(s);break
      case 'bedroll':this.sleep(240);break
      case 'plot':if(tendPlot(this,s)===false)return false;break
      case 'fire':
        if(s.until>this.clock)this.onPanel('craft',{group:'Cooking'})
        else if(this.bag.wood){this.give('wood',-1);feedHearth(this,s);this.message('Fire rekindled');this.sound('kindle')}
        else this.message('Add timber to rekindle the fire')
        break
      case 'collector':return fillBottle(this,s)
    }
  }
  get restWarning(){
    const warning=shelterWarning(this)
    if(warning)return warning
    if(this.bleed)return 'Stop the bleeding first'
    if(this.swimming&&!this.driving&&!this.helm&&!this.pilot&&!this.support&&this.space.water(this.p,this.y))
      return phrase('shore.rest','Reach dry ground before resting · Journal → Condition')
    if(this.mode==='explore'||this.benchmark)return ''
    // A small reserve leaves time to find supplies after waking. A full
    // slice at rest cannot cross from this reserve into damaging exposure.
    if(this.illness>sickLimit)return 'Severe illness · Find electrolyte salts'
    if(this.infection>=99)return 'Severe infection · Use salve or an inhibitor'
    if(this.water<=12)return 'Thirsty · Drink water'
    if(this.food<=12)return 'Hungry · Eat something'
    if(this.warmth<=12&&!this.room&&!this.atFire&&!closedRide(this))return 'Too cold · Warm up first'
    return ''
  }
  sleep(minutes){
    if(this.dead||this.health<=0||!Number.isFinite(minutes)||minutes<=0)return 0
    if(this.raids?.danger()||this.enemies.some(z=>z.hp>0&&dist2(z.p,this.p)<15**2)){this.message('Too dangerous to rest here');return 0}
    let watch=nightWatch(this),wake=this.restWarning||nightRestWarning(this,watch)
    if(wake){this.message(wake,5);return 0}
    const start=this.clock,ring=nextRing(this),end=Math.min(ring,shelterAlarm(this),start+minutes)
    // Stop time itself on waking. Weather, food spoilage, fires and growing
    // crops must only advance by the time actually slept.
    do{
      let until=watch?Math.min(end,watch.end):end
      if(this.warmth<=12&&!this.room){
        const fuel=campHeat(this,this.clock+3)
        if(fuel>this.clock)until=Math.min(until,fuel)
      }
      if(!this.advance(Math.min(3,until-this.clock),'sleep'))return this.clock-start
      if(watch&&this.clock>=watch.end){
        watch=nightWatch(this)
        if(watch.night&&!this.serverReplica)this.horde.seedArea()
      }
      wake=this.restWarning||nightRestWarning(this,watch)
    }while(this.clock<end&&!wake)
    const slept=this.clock-start
    // Preserve the original net benefit, even for a short nap or alarm.
    this.energy=Math.min(100,this.energy+slept*.186)
    this.health=Math.min(100,this.health+slept*.039)
    this.stamina=Math.min(this.staminaLimit,this.stamina+slept*3.4)
    this.pain=Math.max(0,this.pain-slept*.114)
    const alarm=this.clock>=ring
    if(alarm&&!wake)wake='Pocket watch'
    const text=wake?'Woke at '+this.date+' · '+wake:'Rested until '+this.date
    this.message(text,wake?6:3.35);this.sound(alarm?'clock':'sleep')
    if(wake)this.log(text)
    return slept
  }
  advance(minutes,activity='awake',target){
    if(this.dead||this.health<=0||!Number.isFinite(minutes)||minutes<=0)return false
    // An absolute deadline preserves the original rounding of a host tick.
    if(target!==undefined&&target-this.clock!==minutes)return false
    // A long skip can span several fronts. Stop at a fatality before
    // granting rest, a catch, or arrival at the destination.
    if(minutes>3){
      const end=target??this.clock+minutes
      while(end-this.clock>3)if(!this.advance(3,activity))return false
      minutes=end-this.clock
    }
    const start=this.clock
    minutes=advanceVitals(this,minutes,activity,worldStep,undefined,target)
    if(this.human)advanceAppearanceTime(this,minutes)
    settlePack(this)
    for(const b of this.structures){
      if(this.otherSimulation?.has(b))continue
      if(b.type==='collector')collectRain(this,b,start)
      if(b.type==='plot')b.ripe=this.clock>=harvestTime(b)
    }
    if(this.torch){
      this.charge=Math.max(0,this.charge-minutes*.31)
      if(!this.charge){this.torch=false;this.message('Torch battery depleted')}
    }
    if(this.health<=0){this.die?.();return false}
    return true
  }
}

