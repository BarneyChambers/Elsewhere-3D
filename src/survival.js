import {reserved,inWell} from './stairs.js'
import {climateAt,weatherNow,exposure,evolveClimate,MINUTES_PER_SECOND} from './climate.js'
import {clamp,random,hash,roll,dist2,dist,add,sub,dir,normal,at,unit,lerp,facing,heading,pad2} from './geo.js'
import {items,skills,recipes,level,weight,canMake,change,contents} from './items.js'

export class Survival {
  constructor(){
    this.clock=475;this.time=0;this.health=100;this.stamina=100;this.food=83;this.water=81
    this.energy=90;this.warmth=87;this.mood=78;this.bleed=0;this.pain=0;this.infection=0
    this.illness=0;this.charge=86;this.torch=false;this.rain=0;this.snow=0;this.packSnow=0;this.wet=.84;this.damage=0
    this.equip={};this.skills={};this.perishable={};this.bag={water:2,beans:1,bandage:2,cloth:2,matches:1,radio:1,lure:1}
    this.stats={kills:0,distance:0,searched:0,crafted:0,built:0,driven:0}
    this.records=[];this.notes=0;this.cache={};this.killed={}
    this.structures=[];this.drops=[];this.serial=0;this.crashed={}
    this.messages=[];this.available=true
  }
  get day(){return 1+Math.floor(this.clock/1440)}
  get date(){const m=Math.floor(this.clock)%1440;return pad2(Math.floor(m/60))+':'+pad2(m%60)}
  get dark(){return climateAt(this).dark}
  get load(){return weight(this.bag)}
  get capacity(){return 17+(this.equip.back?8:0)+this.skill('fitness')*.6}
  get weather(){return weatherNow(this)}
  get degrees(){return climateAt(this).degrees}
  message(text,duration=3.35){
    if(this.messages.at(-1)?.text===text)this.messages.pop()
    this.messages.push({text,until:this.time+duration})
    if(this.messages.length>4)this.messages.shift()
  }
  log(text){
    this.records.push({text,time:this.date,day:this.day})
    if(this.records.length>80)this.records.shift()
  }
  skill(key){return level(this.skills[key])}
  train(key,n){
    const a=this.skill(key)
    this.skills[key]=(this.skills[key]||0)+n
    if(this.skill(key)>a)this.message(skills[key]+'  ·  Level '+this.skill(key))
  }
  give(id,n=1,start=this.clock){
    if(!items[id])return false
    if(n>0&&this.load+items[id].weight*n>this.capacity+.00001)return false
    change(this.bag,id,n)
    if(!this.bag[id])delete this.perishable[id]
    else if(items[id].perish&&!this.perishable[id])this.perishable[id]=start+items[id].perish
    return true
  }
  get activeFires(){return this.structures.filter(b=>b.type==='fire'&&b.until>this.clock)}
  get atFire(){return this.activeFires.some(b=>dist2(b.p,this.p)<25)}
  use(id){
    if(!this.bag[id]){
      if(id==='empty')this.message('Bring an empty bottle')
      return false
    }
    const it=items[id]
    let consume=true
    if(it.group==='Provisions'){
      if(this.food===100&&!it.water||this.water===100&&!it.food&&!it.energy){this.message('Already full');return false}
      this.food=clamp(this.food+(it.food||0),0,100)
      this.water=clamp(this.water+(it.water||0),0,100)
      this.illness=clamp(this.illness+(it.risk||0),0,100)
      if(it.returns)this.give(it.returns,1)
      this.sound(it.water>it.food?'drink':'eat');this.gesture={name:'Consume',length:1.53,item:id,drink:it.water>it.food}
    }else if(it.group==='Care'){
      this.health=clamp(this.health+(it.heal||0)*(1+this.skill('care')*.035),0,100)
      this.pain=Math.max(0,this.pain-(it.pain||0));this.infection=Math.max(0,this.infection-(it.infection||0))
      this.bleed=Math.max(0,this.bleed-(it.bleed||0));this.illness=Math.max(0,this.illness-(it.illness||0))
      this.train('care',2);this.sound('bandage')
    }else if(it.slot){
      if(this.equip[it.slot]===id){delete this.equip[it.slot];this.message('Removed '+it.name)}
      else{this.equip[it.slot]=id;this.message('Equipped '+it.name)}
      this.sound('pack');return true
    }else if(it.place){
      if(!this.build(id))return false
    }else if(id==='cell'){
      if(this.charge>98){this.message('Torch already charged');return false}
      this.charge=100
    }else if(id==='book'){
      const key=Object.keys(skills)[Math.floor(roll(this.seedInt,++this.serial)*Object.keys(skills).length)]
      this.train(key,22);this.message('Studied '+skills[key]);this.mood=Math.min(100,this.mood+6)
    }else if(id==='token'){
      const notes=['The last voice on 88.4 said to look for the red beacon above the rooftops.',
        'Keep an eye on the gutters when it rains. Barrels fill faster than you think.',
        'We left a fuse in a row of cars. The roads are never truly quiet.',
        'Do not sleep near a lit torch. They can see it from the next street.',
        'The keeper took the last train. Someone else still answers the calls.']
      const text=notes[this.notes++%notes.length];this.log(text);this.message(text,6)
    }else if(id==='radio'){
      this.message(this.objective().title+' · '+this.objective().hint,6);this.sound('radio');return true
    }else if(id==='lure'){
      const d=facing(this.camYaw),end=add(this.p,d,16)
      const r=this.space.cast(this.p,this.y+1.12,end,this.y+.55,.08)
      const p=add(this.p,d,Math.max(1,16*r-.51))
      this.horde.hear(p,47,8,true);this.sound('lure',p);this.lure={p,until:this.time+8}
      this.gesture={name:'OverhandThrow',length:.76}
    }else if(id==='fuel'||id==='service'){
      return this.serviceVehicle(id)
    }else if(id==='line'){
      if(!this.nearWater()){this.message('Find a river, lake or coast');return false}
      if(!this.bag.worms){this.message('Find bait by foraging');return false}
      if(!this.give('freshfish')){this.message('Backpack full');return false}
      this.give('worms',-1);this.train('forage',3);this.advance(12);this.message('Caught a river fish')
      return true
    }else if(id==='empty'){
      const tap=this.space.nearby(this.p,'fixtures',3.61,this.room).find(f=>f.type==='water'&&
        this.space.cast(this.p,this.y+1.2,f.p,f.y+.26,.025)>1-.71/Math.max(.8,dist(this.p,f.p)))
      if(!tap&&!this.nearWater()){this.message('Move closer to water');return false}
      const kind=tap?'water':'dirty'
      if(this.load-items.empty.weight+items[kind].weight>this.capacity+.00001){this.message('Backpack full');return false}
      this.give('empty',-1);this.give(kind)
      this.gesture={name:'Interact',length:.76}
      this.message(tap?'Filled a bottle':'Collected untreated water')
      this.sound('drink');return true
    }else if(id==='rag'){return this.craft('cloth')}
    else {this.message(it.note);return false}
    this.energy=clamp(this.energy+(it.energy||0),0,100)
    this.warmth=clamp(this.warmth+(it.warmth||0),0,100)
    this.mood=clamp(this.mood+(it.mood||0),0,100)
    if(consume)this.give(id,-1)
    if(!it.place&&id!=='token'&&id!=='book')this.message('Used '+it.name)
    this.checkMission()
    return true
  }
  craft(id){
    const r=recipes.find(o=>o.id===id)
    if(!r||!canMake(this.bag,r)){this.message('Missing materials');return false}
    if(r.fire&&!this.atFire){this.message('A lit campfire is required');return false}
    if(this.load-weight(r.cost)+items[r.id].weight*r.n>this.capacity+.0001){this.message('Make room in your pack');return false}
    for(const [k,n] of Object.entries(r.cost)){
      this.give(k,-n)
      if(!this.bag[k]&&items[k].slot)delete this.equip[items[k].slot]
    }
    this.give(r.id,r.n)
    this.stats.crafted++;this.train(r.skill,4);this.sound('craft')
    this.message('Made '+items[id].name+(r.n>1?' × '+r.n:''));this.checkMission();return true
  }
  nearWater(){
    if(this.swimming)return true
    for(let n=0;n<8;n++)if(this.space.water(add(this.p,dir(n*Math.PI/4),2.7)))return true
    return false
  }
  addDrop(p,kind,ref,bag,refY=this.y){
    const id=ref?'drop/'+ref:'drop/'+(++this.serial)
    const f={id,p:p.slice(),kind,name:kind==='infected'?'Fallen infected':'Dropped supplies',y:this.space.ground(p,refY)+.12}
    if(this.space.room(p)?.stairs)f.story=this.space.room(p,refY)?.level||0
    this.cache[id]=bag||contents(id,kind,this.seedInt)
    if(Object.keys(this.cache[id]).length)this.drops.push(f)
  }
  drop(id,n=1){
    if((this.bag[id]||0)<n)return
    if(this.bag[id]===n&&items[id].slot)delete this.equip[items[id].slot]
    this.give(id,-n);this.addDrop(this.p,'dropped',null,{[id]:n})
    this.message('Dropped '+items[id].name)
  }
  openLoot(f){
    if(!Object.hasOwn(this.cache,f.id)){
      this.cache[f.id]=contents(f.id,f.kind,this.seedInt,this.skill('forage'))
      if(f.id===this.mission?.cache){
        change(this.cache[f.id],'fuse',1);change(this.cache[f.id],'cell',1)
        this.cache[f.id].pulse=1;change(this.cache[f.id],'spark',28)
      }
      this.stats.searched++
      if(['woodland','berry','crops'].includes(f.kind))this.train('forage',2)
      this.checkMission()
    }
    this.sound('pack');this.onPanel('loot',f)
  }
  transfer(f,id,n=1,deposit=false){
    const container=this.cache[f.id],bag=deposit?this.bag:container
    if(!container||!bag[id]||!items[id]||deposit&&!f.storage)return 0
    n=Math.min(n,bag[id])
    if(deposit&&f.capacity)n=Math.min(n,Math.floor((f.capacity+.00001-weight(container))/items[id].weight))
    if(!deposit)n=Math.min(n,Math.floor((this.capacity+.00001-this.load)/items[id].weight))
    if(n<=0){this.message(deposit?(f.companion?'Their pack is full':'Vehicle storage full'):'Backpack full');return 0}
    if(deposit&&n===this.bag[id]&&items[id].slot)delete this.equip[items[id].slot]
    if(!this.give(id,deposit?-n:n))return 0
    change(container,id,deposit?n:-n)
    this.sound('take')
    this.message((deposit?'Stowed ':'+ ')+n+' '+items[id].name)
    if(id==='pulse'&&!deposit&&!this.equip.pulse)this.use(id)
    this.checkMission();return n
  }
  build(id){
    if(this.seat){this.message('Stand up to build');return false}
    if(this.driving||this.swimming){this.message('Find solid ground');return false}
    const v=facing(this.camYaw),p=add(this.p,v,2.11),u=normal(v)
    const size={wall:[2.31,.26,1.85],fire:[1.06,1.06,.44],plot:[1.92,1.32,.25],bedroll:[1.94,.84,.18],stash:[.88,.68,.66],collector:[.87,.87,.92],snare:[1.16,1.23,.16]}
    if(this.room?.stairs&&(inWell(this.room.stairs,this.p)||this.room.level&&id==='board')){
      this.message('Keep the stairs clear')
      return false
    }
    let obj={id:'camp/'+ ++this.serial,type:id,p,u,y:this.space.ground(p,this.y),name:items[id].name,created:this.clock,hp:145}
    if(id==='board'){
      const door=this.space.nearby(this.p,'doors',2.7).find(d=>!this.space.open.has(d.id)&&!this.space.blocked.has(d.id))
      if(!door){this.message('Stand beside a closed door');return false}
      Object.assign(obj,{p:door.p,u:door.u,door:door.id,y:door.y})
      this.space.blocked.add(door.id)
    }else{
      const [w,d,h]=size[id]
      const room=this.space.room(p,obj.y)
      if(reserved(room?.stairs,p,u,w,d)||Math.abs(obj.y-this.y)>1.44){this.message('Choose a clear, level space');return false}
      if(room?.level)obj.story=room.level
      if(this.space.solid(p,obj.y,Math.max(w,d)*.55,h+.18)||this.space.water(p)||this.space.cast(this.p,this.y+.8,p,obj.y+.8)<.999||this.structures.some(b=>Math.abs(b.y-obj.y)<2&&dist2(b.p,p)<1.64)){
        this.message('Leave clear space two metres ahead');return false
      }
      if(['fire','plot','collector'].includes(id)&&this.space.room(p)){this.message('Place this outdoors');return false}
      Object.assign(obj,{w,d,h})
      if(id==='fire')obj.until=this.clock+420
      if(id==='collector')obj.litres=0
      if(id==='stash'){obj.storage=true;this.cache[obj.id]={}}
    }
    this.structures.push(obj);this.stats.built++;this.train('craft',3)
    this.log('Placed '+obj.name);this.message('Placed '+obj.name)
    this.gesture={name:id==='plot'?'Farm_PlantSeed':'Fixing_Kneeling',length:1.07}
    this.sound('craft');this.reindex()
    return true
  }
  removeBuild(obj,reclaim=true){
    if(obj.type==='stash'&&Object.keys(this.cache[obj.id]||{}).length){this.message('Empty the storage crate first');return false}
    if(reclaim&&!this.give(obj.type)){this.message('Backpack full');return false}
    this.structures=this.structures.filter(s=>s.id!==obj.id)
    if(obj.door)this.space.blocked.delete(obj.door)
    this.reindex();return true
  }
  useBuild(s){
    switch(s.type){
      case 'board': case 'wall': case 'snare':
        if(this.removeBuild(s))this.message('Packed '+s.name)
        break
      case 'stash':this.openLoot(s);break
      case 'bedroll':this.sleep(240);break
      case 'plot':
        if(this.clock-s.created>=1080){
          if(!this.give('greens',3)){this.message('Make room for the harvest');break}
          this.give('seed',2);s.created=this.clock;s.ripe=false;this.train('forage',4);this.message('Harvested garden greens')
        }else if(this.bag.compost){
          this.give('compost',-1);s.created-=360;this.message('Added compost')
        }else this.message('Harvest in '+Math.ceil((1080-this.clock+s.created)/60)+' hours')
        break
      case 'fire':
        if(s.until>this.clock)this.onPanel('craft',{group:'Cooking'})
        else if(this.bag.wood){this.give('wood',-1);s.until=this.clock+420;this.message('Fire rekindled')}
        else this.message('Add timber to rekindle the fire')
        break
      case 'collector':
        if(s.litres<1)this.message('Waiting for rain')
        else if(!this.bag.empty)this.message('Bring an empty bottle')
        else if(this.give('water')){s.litres--;this.give('empty',-1);this.message('Filled a water bottle')}
        break
    }
  }
  sleep(minutes){
    if(this.enemies.some(z=>z.hp>0&&dist2(z.p,this.p)<15**2)){this.message('Too dangerous to rest here');return}
    if(this.bleed){this.message('Stop the bleeding first');return}
    this.advance(minutes)
    this.energy=Math.min(100,this.energy+minutes*.24)
    this.health=Math.min(100,this.health+minutes*.039)
    this.stamina=100;this.pain=Math.max(0,this.pain-minutes*.114)
    this.message('Rested until '+this.date);this.sound('sleep')
  }
  advance(minutes){
    // A rest, long journey or recipe can span several fronts. Integrate
    // them in small slices, preserving the requested arrival time exactly.
    if(minutes>3){
      const end=this.clock+minutes
      while(end-this.clock>3)this.advance(3)
      minutes=end-this.clock
    }
    this.clock+=minutes
    evolveClimate(this,minutes/MINUTES_PER_SECOND)
    this.food=Math.max(0,this.food-minutes*(.076+(this.speed>3?.033:0)))
    this.water=Math.max(0,this.water-minutes*(.101+(this.speed>3?.065:0)))
    this.energy=Math.max(0,this.energy-minutes*(.054+(this.speed>3?.041:0)))
    this.mood=clamp(this.mood+minutes*(this.room?.015:this.dark?-.038:-.006),0,100)
    this.warmth=clamp(this.warmth+exposure(this,minutes)*minutes,0,100)
    this.pain=Math.max(0,this.pain-.076*minutes)
    this.illness=Math.max(0,this.illness-.12*minutes)
    if(this.infection>0)this.infection=Math.min(100,this.infection+minutes*.031)
    for(const [id,expiry] of Object.entries(this.perishable)){
      if(this.clock>=expiry){
        change(this.bag,'spoiled',this.bag[id]||0);delete this.bag[id];delete this.perishable[id]
        this.message(items[id].name+' spoiled')
      }
    }
    for(const b of this.structures){
      if(b.type==='collector')b.litres=Math.min(7,b.litres+minutes*this.rain*.031)
      if(b.type==='plot')b.ripe=this.clock-b.created>=1080
    }
    const harm=Number(!this.food)+Number(!this.water)*1.8+Number(!this.warmth)+Number(this.illness>45)*.71+Number(this.infection>=99.9)*3
    if(this.mode!=='explore'&&!this.benchmark){
      if(harm||this.bleed)this.health=Math.max(0,this.health-minutes*(harm*.37+this.bleed*.48))
      else if(this.food>49&&this.water>42&&this.infection<55)this.health=Math.min(100,this.health+.023*minutes)
    }
    if(this.torch){
      this.charge=Math.max(0,this.charge-minutes*.31)
      if(!this.charge){this.torch=false;this.message('Torch battery depleted')}
    }
  }
}

