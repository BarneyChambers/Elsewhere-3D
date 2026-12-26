import {clamp,heading,sub} from './geo.js'
import {lightning} from './climate.js'
import {isBike,isPedal} from './cycles/catalogue.js'
import {contactEvents,cues,minimumCueGain} from './audio-cues.js'
import {weaponCues} from './audio-fire.js'
import {closestThreats,drivingMix,sourceFloor,occupiedVehicle,ignition,ringingLure,spatial} from './audio-space.js'

// Direct cues use 4 for urgent events and 3 for warnings. Routine cues
// and ongoing sounds take a lower slot so a new warning is always visible.
// Group related sounds so that repeated impacts on one opening cannot
// fill all three lines or drown out an attack from the other side.
const alert={
  duskBell:['Sunset warning bell',3,'watch'],duskTick:['Countdown ticks',2,'watch'],
  nightfall:['Nightfall bell',3,'watch'],daybreak:['Daybreak chime',3,'watch'],
  warning:['Infected lunge',4,'infected'],hurt:['Hurt',4],parry:['Parried',4],
  groan:['Infected growl',3,'infected'],bash:['Pounding',3,'wall'],
  investigate:['Infected investigating',3,'infected'],spotted:['Infected spot a survivor',3,'infected'],
  packCall:['Infected alert the pack',3,'infected'],
  windowKnock:['Window rattles',3,'wall'],boardKnock:['Boards shake',3,'wall'],
  doorBreak:['Door breaks',4,'wall'],shatter:['Glass breaks',4,'wall'],
  boom:['Explosion',4],flashPop:['Flash burst',4],crash:['Crash',4],
  chargeTick:['Countdown ticks',3,'fuse'],
  flatBeat:['Flat tyre',3],snapFence:['Fence breaks',3],runover:['Impact',3],
  bikeDrop:['Motorbike falls',3],cycleDrop:['Bicycle falls',3],
  empty:['Empty weapon',3],radio:['Radio signal',3],clock:['Clock chimes',3],
  lure:['Lure sounds',3],call:['Whistle',3],horn:['Car horn',3],
  raidWarning:['Raider warning',4,'raiders'],raidHostile:['Raiders attack',4,'raiders'],
  raidInvestigate:['Raider checks a noise',3,'patrol'],raidSearch:['Raider searching',3,'patrol'],
  raidReturn:['Raider heads back',3,'patrol'],
  getawayHorn:['Getaway horn',3],
  bikeHorn:['Motorbike horn',3],airhorn:['Air horn',3],cycleBell:['Bike bell',3]
}
const activity={
  landing:'Landing',dodge:'Dodge',climb:'Climbing',swing:'Swing',meleeSwing:'Swing',
  strike:'Strike',meleeHit:'Strike',heavy:'Heavy blow',guard:'Guard',shove:'Shove',
  bodyFall:'Body falls',hit:'Hit',raiderHit:'Raider hurt',scrape:'Scraping',suspension:'Jolt',shift:'Gear shift',
  tumbling:'Rattling',gush:'Water gushes',brush:'Leaves rustle',splinter:'Wood snaps',
  airRelease:'Hiss',boltStrike:'Bolt hits',throw:'Throw',sword:'Blade',postBend:'Metal bends',
  clang:'Clang',reload:'Reloading',reloadDone:'Reload complete',refill:'Refill',
  craft:'Crafting',build:'Building',bikeStart:'Motorbike starts',mountBike:'Mounting bike',
  bikeLift:'Bike lifted',bikeShift:'Gear shift',winder:'Winding',door:'Door opens',
  doorShut:'Door shuts',carOpen:'Car door opens',carClose:'Car door closes',boot:'Car boot',
  drop:'Item dropped',pour:'Pouring',kindle:'Ignition',chargeSet:'Click',drink:'Drinking',eat:'Eating',
  bandage:'Bandaging',equip:'Equipping',wear:'Changing gear',light:'Click',mixtape:'Tape player',
  crow:'Crow',bleat:'Bleating',moo:'Lowing',oink:'Grunting',wings:'Wings flutter'
}
const gun=['Gunfire',2],nearbyGun=['Gunfire',3],raiderGun=['Raider gunfire',3],footstep=['Footsteps',2]
const driverHit=['Driver hurt',1]
const labels=Object.fromEntries(Object.entries(activity).map(([cue,text])=>[cue,[text,1]]))

export function captionRule(event,away=false,actor){
  if(event==='raiderHit'&&actor?.role==='driver')return driverHit
  if(Object.hasOwn(alert,event))return alert[event]
  if(Object.hasOwn(weaponCues,event))return actor?.gun===event?raiderGun:away?nearbyGun:gun
  if(away&&contactEvents.has(event))return footstep
  if(Object.hasOwn(labels,event))return labels[event]
  return null
}

const compass=['N','NE','E','SE','S','SW','W','NW']
const spoken=['North','North east','East','South east','South','South west','West','North west']
const relative=['Ahead','Front right','Right','Rear right','Behind','Rear left','Left','Front left']
const sector=angle=>Math.round(angle*4/Math.PI)&7
const bearing=(g,p)=>p&&Math.hypot(p[0]-g.p[0],p[1]-g.p[1])>.12?heading(sub(p,g.p)):undefined
function direction(g,row,mode,reader=false){
  if(mode===2)return ''
  const angle=row.angle??bearing(g,row.p)
  if(angle==null)return row.level
  const value=mode===1?(reader?spoken:compass)[sector(angle)]:relative[sector(angle-(g.camYaw||0))]
  return row.level?value+' · '+row.level:value
}

// Compass sectors and camera-relative sectors have different boundaries.
// Keep each sampled bearing so turning can separate two sources again.
// Only distinct visible labels occupy the three available lines.
function captionLines(g,rows,mode){
  const groups=[]
  for(const r of rows){
    const side=direction(g,r,mode)
    const group=groups.find(a=>a.text===r.text&&a.side===side)
    if(group){
      group.count+=r.count
      group.fresh||=r.fresh
      group.sources.push(r)
    }else if(groups.length<3)groups.push({...r,side,sources:[r]})
  }
  return groups
}
const counted=r=>r.text+(r.count>1?' ×'+r.count:'')

// Audio directors schedule repeated loops on an AudioContext clock. Observe
// the same conditions on simulation time, even with no sound device. The
// observations never start playback or change a sound or its random stream.
export class Captions{
  constructor(settings){
    this.settings=settings
    this.rows=[]
    this.reset(null)
  }
  reset(g){
    this.mode=this.settings.captionMode||0
    this.game=this.mode?g:null
    this.rows.length=0
    this.bolt=this.motor=this.ride=null
    this.sampleAt=this.sayAt=0
    this.dirty=true
  }
  wants(rule){
    return !!rule&&(this.settings.captionMode===2||this.settings.captionMode===1&&rule[1]>=3)
  }
  hear(g,rule,p,y,ongoing=false){
    if(this.game!==g||this.mode!==this.settings.captionMode)this.reset(g)
    const time=g.time,[text,priority,family=text]=rule
    // Store only the place a sound was heard. A quiet source doesn't give
    // away its subsequent movement, and a co-op name never enters the HUD.
    const point=p&&typeof p!=='number'&&p!==g.p?[p[0],p[1]]:null
    const angle=typeof p==='number'?p:undefined
    const side=angle??bearing(g,point)
    const level=point&&Math.abs(y-g.y)>2.6?(y>g.y?'Above':'Below'):''
    const group=family+'/'+(side==null?'here':sector(side))
    const row={text,priority,group,angle,p:point,level,at:time,until:time+(priority>=3?2.7:1.9),fresh:true,count:1}
    if(family==='patrol')row.patrol=true
    const list=this.rows
    for(let j=list.length-1;j>=0;j--){
      const r=list[j]
      if(r.until<=time||r.patrol&&family==='raiders')list.splice(j,1)
      else if(row.patrol&&r.group.startsWith('raiders/'))return
    }
    const mode=this.settings.captionDirection
    const shown=direction(g,row,mode)
    const i=list.findIndex(r=>r.group===group&&direction(g,r,mode)===shown)
    if(i>=0){
      const old=list[i]
      if(old.priority>priority)return
      if(old.text===text){
        const separate=point&&old.p&&(old.p[0]!==point[0]||old.p[1]!==point[1])
        if(!ongoing&&(separate||time-old.at>.2)){
          row.count=old.count+1
          // Renew the visible count without repeatedly announcing a
          // stationary, non-urgent sound in the reader's live region.
          if(priority<4&&!separate)row.fresh=old.fresh
        }else{row.fresh=old.fresh;row.at=old.at;row.count=old.count}
      }
      list.splice(i,1)
    }
    list.unshift(row)
    list.sort((a,b)=>b.priority-a.priority||b.at-a.at)
    if(list.length>3){
      const shown=captionLines(g,list,mode)
      this.rows=list.filter(r=>shown.some(line=>line.sources.includes(r)))
    }
    this.dirty=true
  }
  observe(g,rule,p,y){
    this.hear(g,rule,p,y,true)
  }
  advance(g,playing){
    if(!this.mode&&!this.settings.captionMode)return
    if(this.game!==g||this.mode!==(this.settings.captionMode||0))this.reset(g)
    if(!this.mode||!playing||!g?.p||g.dead)return
    if(g.time+.25<this.sampleAt)this.reset(g)
    if(g.time<this.sampleAt)return
    this.sampleAt=g.time+.2
    if(this.rows.length){
      this.rows=this.rows.filter(r=>r.until>g.time)
      this.dirty=true
    }
    if(!g.flight){
      if(g.health<34)this.observe(g,['Heartbeat',2])
      if(!g.passenger&&(!g.driving||isPedal(g.vehicles?.[g.driving]))&&g.stamina<43)this.observe(g,['Heavy breathing',2])
      const alarm=ringingLure(g)
      if(alarm&&spatial(g,alarm.p,alarm.y).gain*cues.lure[1]*.776>=minimumCueGain)this.observe(g,alert.lure,alarm.p,alarm.y)
      const q=g.enemies?.length&&closestThreats(g)
      if(q?.moving){
        const z=q.moving
        if(q.contact.gain*cues.pursuit[1]*.827>=minimumCueGain)
          this.observe(g,['Running infected',2,'infected'],z.p,sourceFloor(g,z))
      }else if(q?.count>1)this.observe(g,['Infected voices',2,'infected'],q.closest.p,sourceFloor(g,q.closest))
      else if(q?.within>=5)this.observe(g,['Distant horde',2,'infected'],q.closest.p,sourceFloor(g,q.closest))
    }
    const car=occupiedVehicle(g),mix=car&&!isBike(car)&&drivingMix(car)
    if(mix?.skid&&(!car.supported||car.supported.some(w=>w>0)))this.observe(g,['Skidding',2])
    const id=car&&(g.driving||g.passenger)
    const change=ignition(g,car,mix,this.motor,this.ride===id)
    if(change==='engineStop')this.observe(g,['Engine stops',3])
    if(change==='engineStart'&&this.mode===2)this.observe(g,['Engine starts',1])
    this.ride=id;this.motor=mix?.running?id:null
    const bolt=g.localWeather?.storm>.28&&lightning(g,g.localWeather.storm)
    if(bolt&&bolt.age>=bolt.delay&&bolt.age<bolt.delay+.59&&bolt.id!==this.bolt&&
       (g.flight||!g.space?.metro?.(g.p,g.y))){
      this.bolt=bolt.id
      this.observe(g,['Thunder',3],bolt.bearing)
    }
  }
  // A change in bearing is useful visually, but the live region only
  // announces new events and groups simultaneous sounds into one update.
  read(){
    // An explicit warning or encounter banner takes precedence, including
    // a silent clear or stand-down notice arriving before the next update.
    if(this.game?.raids?.notice?.until>this.game?.time&&this.rows.some(r=>r.patrol)){
      this.rows=this.rows.filter(r=>!r.patrol)
      this.dirty=true
    }
    if(!this.dirty)return null
    this.dirty=false
    const g=this.game
    const mode=this.settings.captionDirection
    const visible=captionLines(g,this.rows,mode)
    const lines=visible.map(r=>({text:counted(r),urgent:r.priority>=4,direction:r.side}))
    let notice
    if(!lines.length)notice=''
    else if(g.time>=this.sayAt){
      const pending=visible.filter(r=>r.fresh)
      if(pending.length){
        notice=pending.map(r=>{
          const side=direction(g,r,mode,true)
          return counted(r)+(side?', '+side:'')
        }).join('. ')
        this.sayAt=g.time+.72
        for(const r of this.rows)r.fresh=false
      }
    }
    return {lines,notice}
  }
}

export function showCaptions(track,update){
  const view=track.read()
  if(!view)return
  update('soundCaptions',view.lines.map(l=>
    '<li'+(l.urgent?' class="urgent"':'')+'><b>'+(l.urgent?'! ':'')+l.text+'</b>'+
    (l.direction?'<span>'+l.direction+'</span>':'')+'</li>').join(''))
  if(view.notice!=null)update('soundNotice',view.notice)
}
