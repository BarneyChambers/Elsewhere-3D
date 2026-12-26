import {add,clamp,dist2,hash,inShape,nearest,random,SIZE,tile,tileKey} from './geo.js'
import {paneKey} from './windows.js'
import {homeStory,placeKind} from './places.js'
import {distant,insideCab} from './audio-space.js'
import {dryWash} from './shore.js'

// The worker already clips feature records to their 128 m sectors. Cache
// only references to acoustically relevant features, freed with each tile.
const cache=new WeakMap()
const canopy=new Set(['wood','forest','rainforest','taiga','park','orchard'])
const coast=new Set(['ocean','beach','sea'])
const sparse=new Set(['ice','glacier','alpine','tundra','desert','dunes','sand'])
const industry=new Set(['industrial','warehouse','works','crane','storage_tank','silo','depot','pier'])
function sites(sector){
  if(cache.has(sector))return cache.get(sector)
  const list=[]
  for(const feature of sector.features||[]){
    const t=feature.tags
    if(!t||!feature.p||t.tunnel||t.covered||dryWash(feature))continue
    let kind
    if(canopy.has(t.natural)||canopy.has(t.landuse)||canopy.has(t.leisure))kind='trees'
    else if(industry.has(t.building)||industry.has(t.man_made)||industry.has(t.landuse)||
      t.railway==='rail'||t.railway==='station'||t.amenity==='ferry_terminal')kind='yard'
    else if(coast.has(t.natural)||coast.has(t.water)||t.leisure==='marina')kind='coast'
    else if(t.amenity==='fountain')kind='fountain'
    else if(t.waterway||t.natural==='water'||t.natural==='wetland'||t.water)kind='pool'
    if(kind)list.push({feature,kind})
  }
  cache.set(sector,list)
  return list
}

export function habitat(g){
  const x=tile(g.p[0]),z=tile(g.p[1]),space=g.space
  const local=space.get(g.p),biome=local?.env?.biome
  const field={wooded:canopy.has(biome),sea:coast.has(biome)||!!local?.env?.ocean,
    sparse:sparse.has(biome),wetland:biome==='wetland'}
  const range={yard:94**2,trees:38**2,coast:33**2,pool:33**2,fountain:22**2}
  function consider(kind,p){
    const d=dist2(g.p,p)
    if(d<range[kind]){range[kind]=d;field[kind]=p}
  }
  // No streaming or new map generation. Neighbouring loaded sectors can
  // supply a treeline, a rail siding or a nearby river across a tile edge.
  for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++){
    const sector=i===x&&j===z?local:space.sectors?.get(tileKey(i,j))
    if(!sector)continue
    for(const {feature:f,kind} of sites(sector)){
      if(f.kind==='point'){consider(kind,f.p);continue}
      if(f.kind==='area'&&sector===local&&f.box&&inShape(g.p,f)){
        if(kind==='trees')field.wooded=true
        if(kind==='coast')field.sea=true
      }
      let a=f.kind==='area'?f.p.at(-1):null
      for(const b of f.p){
        if(a)consider(kind,nearest(g.p,a,b))
        a=b
      }
    }
  }
  if(field.sea&&!field.coast)field.coast=local?.origin||[x*SIZE,z*SIZE]
  return field
}

// Open windows and doors become directional leaks. Query once every few
// tenths of a second and immediately when the room or aperture changes.
export function opening(g){
  const room=g.room,space=g.space
  if(!room||!space)return null
  const id=room.stairs?.id||room.id,level=room.level||0
  let result=null,score=0
  const test=(p,weight)=>{
    const gain=weight*clamp(1-Math.sqrt(dist2(p,g.p))/10)
    if(gain>score){result={p,gain};score=gain}
  }
  if(!level&&room.door&&space.open?.has(id)&&!space.blocked?.has(id))test(room.door,1)
  if(!g.glassVersion||!g.brokenPanes||!space.each)return result
  const seen=new Set()
  space.each(g.p,10,s=>{
    const w=s.glazing
    if(!w||w.room!==id||seen.has(w))return
    seen.add(w)
    for(const cut of w.levels[level]||[]){
      if(cut.door||cut.boards?.length)continue
      const pane=paneKey(w,cut,level)
      if(g.brokenPanes[pane]&&!space.patches?.has(pane))
        test(add(w.a,w.u,cut.x),.851)
    }
  })
  return result
}

export function wildlife(air){
  if(air.rain>.208||air.snow>.123||air.degrees<1)return 'quiet'
  if(air.day<.32)return air.degrees>9?'insects':'quiet'
  if(air.day<.68)return 'twilight'
  return air.sun?.[1]<.46?'chorus':'day'
}

// Match the worktop selected by the interior renderer. A bare room cannot
// acquire an invisible radio and a table keeps its location after streaming.
export function roomSource(room){
  if(!room?.fittings?.length)return null
  const tables=room.fittings.filter(f=>f.type==='table'||f.type==='bench'||f.type==='dining')
  if(!tables.length)return null
  const focus=random(hash('worktop',room.salt)).pick(tables)
  const type=placeKind(room),scene=type==='home'?homeStory(room):type
  let event
  if(scene==='radio'||scene==='electronics')event='dial'
  else if(['hardware','auto','transit'].includes(scene))event='looseMetal'
  else if(['letters','books','school','traveller','bank','office'].includes(scene))event='paperDraft'
  else if(['restaurant','medical','pub','meal','coffee'].includes(scene))event='bottles'
  return event?{event,p:focus.p}:null
}

const animal=new Set(['answer','bird','waterbird','reeds','crow','bleat','moo','oink'])
export class Field{
  constructor(sound){
    this.sound=sound
    this.next={};this.land={};this.hush=0;this.lastRain=0;this.spaceUntil=0
    this.gap=null;this.reply=null;this.settled=false
  }
  due(id,t,min,max,first=.27){
    if(this.next[id]==null)this.next[id]=t+first*this.sound.randomBetween(min,max)
    // After a long storm several habitat clocks may all be overdue. Let
    // one event through and space the others across the return to quiet.
    if(t<this.next[id]||t<this.spaceUntil)return false
    this.next[id]=t+this.sound.randomBetween(min,max)
    this.spaceUntil=t+this.sound.randomBetween(1.163,2.19)
    return true
  }
  point(g,radius){
    const a=this.sound.random()*Math.PI*2
    return [g.p[0]+Math.sin(a)*radius,g.p[1]+Math.cos(a)*radius]
  }
  play(event,g,p,amount=1){
    return this.sound.play(event,g,p,amount,undefined,{p,ambient:true},distant(g,p))
  }
  // Only the first intrusion flushes a flock. No repeated takeoffs when a
  // crowd alternates between a window and a door, even with the score off.
  disturb(g,t){
    if(!g||g.flight)return
    if(t>=this.hush){
      this.wait=this.sound.randomBetween(6.4,11.2)
      this.reply=null
      for(const v of this.sound.mixer.voices)if(animal.has(v.plan.event))this.sound.mixer.stop(v,.181)
      if(this.settled&&this.active&&this.canFly&&this.sound.due('flush',t,18,29)){
        const p=this.land.trees||this.water||this.point(g,9)
        this.play('wings',g,p,1.18)
      }
    }
    this.hush=t+this.wait
  }
  update(g,t,air,crowd){
    const low=!g.flight,room=g.room
    if(!low){this.gap=this.reply=null;this.active=false;this.settled=false;return}
    const nearby=g.space.get(g.p)
    if(this.sector!==nearby||this.sound.due('habitat',t,.917)){
      this.land=habitat(g);this.sector=nearby
    }
    if(this.room!==room||this.glass!==g.glassVersion||this.nav!==g.navVersion||this.sound.due('shelter',t,.454)){
      if(this.room!==room){this.prop=roomSource(room);this.next.prop=null}
      this.gap=opening(g);this.room=room;this.glass=g.glassVersion;this.nav=g.navVersion
    }
    const {land}=this,sound=this.sound
    const cover=room||insideCab(g),trees=land.wooded||land.trees
    const water=this.water=sound.shore?.p||land.coast||land.pool
    const life=wildlife(air)
    this.active=!cover&&!land.sparse&&life!=='quiet'&&!g.swimming
    this.canFly=(trees||water)&&life!=='insects'
    const urgent=crowd&&(crowd.distance<11||crowd.count>=2||crowd.within>=6)
    if(urgent)this.disturb(g,t)
    const quiet=t<this.hush
    if(air.rain>.18)this.lastRain=t+21
    if(room){
      const wall=this.gap?.p||room.door||this.point(g,3.7)
      if(this.prop&&!quiet&&this.due('prop',t,28,59,.105)){
        const {event,p}=this.prop
        if(event!=='paperDraft'||this.gap)sound.play(event,g,p,1,g.y,{p,y:g.y})
      }
      if(!urgent&&this.due('creak',t,16,37,.248))
        sound.play('wood',g,wall,.96)
      if(!urgent&&this.lastRain>t&&this.due('gutter',t,5,13))
        sound.play('drip',g,wall,.863)
    }else{
      this.next.creak=this.next.gutter=null
      if(land.yard&&!urgent&&this.due('metal',t,21,46,.147))
        this.play('yard',g,land.yard,1.09+.27*air.storm)
      if(trees&&!cover&&!urgent&&Math.hypot(...air.wind)>2.15&&this.due('gust',t,9,21))
        this.play('leaves',g,land.trees||this.point(g,8),.803+.225*air.storm)
    }
    if(quiet||!this.active){this.reply=null;return}
    this.settled=true
    if(life==='insects'){
      sound.mixer.loop('night','crickets',.072*(1-air.day),.948+air.degrees*.003,6850,.261)
    }
    if(water||land.wetland){
      const edge=water||this.point(g,11)
      if(life==='insects'||life==='twilight'){
        if(this.due('reeds',t,9,24))this.play('reeds',g,edge,.932)
      }else if(this.due('waterbird',t,19,43,.211))this.play('waterbird',g,edge,.94)
    }
    if(life==='day'||life==='chorus'){
      // A reply has its own source location and may be cancelled before it
      // starts if rain arrives, a door shuts or the player attracts pursuit.
      if(this.reply&&t>=this.reply.at&&t>=this.spaceUntil){
        this.play('answer',g,this.reply.p,.845);this.reply=null
        this.spaceUntil=t+1.58
      }
      const interval=life==='chorus'?5:trees?8:16
      if(!land.sea&&this.due('birds',t,interval,interval*2.27,.149)){
        const p=land.trees||this.point(g,sound.randomBetween(6,17))
        if(this.play('bird',g,p,sound.randomBetween(.72,1.145))&&trees&&sound.random()<.632){
          this.reply={at:t+sound.randomBetween(1.419,3.348),
            p:[2*g.p[0]-p[0],2*g.p[1]-p[1]]}
        }
      }
    }else this.reply=null
  }
}
