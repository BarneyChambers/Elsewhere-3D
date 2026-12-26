import {dist2,readableDistance,dist} from './geo.js'
import {button,esc} from './icons.js'
import {facadeAge} from './facade-age.js'
import {workReach} from './camp/work.js'
import {campTag,rating} from './camp/state.js'

// Each property stores two furniture contacts and a short list of
// nearby barricade IDs, so an unattended site needs no loaded sectors.
const interval=360,spread=15,burnout=30,limit=4
export const shelterDelay=stage=>[interval,spread,burnout,0][stage]
const lastBuild=new WeakMap()
const burning=s=>s.stage===1||s.stage===2
const place=p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=2**39)
const key=id=>typeof id==='string'&&!!id.trim()&&id.length<=512
const whole=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi
function validSite(s){
  return !!s&&typeof s.camp==='boolean'&&key(s.id)&&key(s.name)&&place(s.p)&&Number.isFinite(s.y)&&
    Math.abs(s.y)<=12000&&(s.camp?[8,10]:[6,8]).includes(s.wear)&&whole(s.condition,0,100)&&whole(s.stage,0,3)&&
    (!burning(s)||s.condition<=20)&&
    Number.isFinite(s.next)&&s.next>=0&&(s.stage===3?s.next===0&&s.condition===0:s.next>0&&s.condition>0)&&
    Array.isArray(s.sites)&&s.sites.length===2&&s.sites.every(o=>place(o?.p)&&dist2(o.p,s.p)<=26**2&&
      Number.isFinite(o.lift)&&o.lift>=0&&o.lift<=2.4)&&
    Array.isArray(s.walls)&&s.walls.length<=32&&s.walls.every(key)&&new Set(s.walls).size===s.walls.length
}
export function validShelter(list,state){
  if(!Array.isArray(list)||list.length>limit||!list.every(validSite)||new Set(list.map(s=>s.id)).size!==list.length)return false
  if(!state)return true
  if(!Array.isArray(state.structures))return false
  return list.every(s=>{
    if(s.next>state.clock+shelterDelay(s.stage)+.001)return false
    // IDs may outlive boards lost to normal play. Never accept references
    // to surviving out-of-range structures, other storeys or storage.
    return state.structures.every(b=>!s.walls.includes(b?.id)||
      (b.type==='wall'||b.type==='board')&&place(b.p)&&dist2(s.p,b.p)<=36&&Math.abs(b.y-s.y)<1.45)
  })
}

function near(g,s){
  if(!s||g.flight||g.pilot||g.helm||Math.abs(g.y-s.y)>1.45||dist2(g.p,s.p)>26**2)return false
  const room=g.space.room(g.p,g.y)
  return s.camp?!room&&dist2(g.p,s.p)<=4**2:room?.id===s.id
}
function guards(g,s,b){
  return (b.type==='wall'||b.type==='board')&&Math.abs(b.y-s.y)<1.45&&
    dist2(b.p,s.p)<=6**2&&(s.camp?!g.space.room(b.p,b.y):g.space.room(b.p,b.y)?.id===s.id||
      b.type==='board'&&b.door===s.id)
}
function walls(g,s){
  return g.structures.filter(b=>guards(g,s,b)).slice(0,32).map(b=>b.id)
}
export function movedBarricade(g,b){
  for(const s of g.shelter||[]){
    if(guards(g,s,b)){
      if(s.walls.length<32&&!s.walls.includes(b.id))s.walls.push(b.id)
    }else if(s.walls.includes(b.id))s.walls=s.walls.filter(id=>id!==b.id)
  }
}
function site(g){
  if(g.shelter?.length>=limit||g.shelter?.some(s=>near(g,s))||
    g.driving||g.flight||g.air||g.swimming||g.pilot||g.helm||g.vault||g.board||g.trainTrip||g.support)return
  const room=g.space.room(g.p,g.y)
  const bed=room?g.space.nearby(g.p,'fixtures',22,room).find(b=>b.type==='bed'&&b.room===room.id):
    g.structures.find(b=>b.type==='bedroll'&&Math.abs(g.y-b.y)<1&&dist2(g.p,b.p)<3**2&&
      !g.space.room(b.p,b.y)&&g.space.cast(g.p,g.y+1.12,b.p,b.y+.38,.02,b.id)>.98)
  if(!bed)return
  const y=room?.y??bed.y
  const start=room?.fittings?.find(f=>['table','desk','kitchen','kitchenette','bench'].includes(f.type)&&
    f.h>0&&f.h<1.55&&dist2(f.p,g.p)<=22**2)
  const p=(room?g.p:bed.p).slice()
  const first=start?{p:start.p.slice(),lift:start.h}:{p:[(g.p[0]+bed.p[0])/2,(g.p[1]+bed.p[1])/2],lift:0}
  const second={p:bed.p.slice(),lift:room?Math.max(0,Math.min(2,bed.y-y)):.18}
  const moisture=g.space.get(p)?.env?.moisture??.5
  const s={id:room?.id??bed.id,name:room?.name||g.street||g.town,camp:!room,p,y,sites:[first,second],
    wear:(room?6:8)+(moisture>.65?2:0),condition:100-12*facadeAge(g,room),stage:0,next:g.clock+interval}
  s.walls=walls(g,s)
  return validSite(s)&&!g.shelter?.some(o=>o.id===s.id)?s:undefined
}

// Camp storage and the shelter itself are never deleted. Ordinary walls
// keep their existing HP and collision rules even while a fire is active.
function adjustWalls(g,s,amount){
  for(const b of [...g.structures]){
    if(!s.walls.includes(b.id)||!['wall','board'].includes(b.type)||!Number.isFinite(b.hp))continue
    if(amount>0)b.hp=Math.max(b.hp,Math.min(rating(b),b.hp+amount))
    else if((b.hp+=amount)<=0)g.removeBuild(b,false)
  }
}
function alert(g,s,message){
  const text=s.name+' · '+message
  g.log(text)
  g.message(text,7)
  if(near(g,s))g.sound('clock')
}
function firstFlame(g,s,at){
  s.stage=1;s.next=at+spread
  alert(g,s,'Shelter fire · Open Journal → Shelter')
}
export function shelterWarning(g){
  if(g.mode!=='survival')return ''
  const s=g.shelter?.find(o=>(o.stage||o.condition<=20)&&near(g,o))
  if(!s)return ''
  return burning(s)?'Shelter fire · Open Journal → Shelter':'Repair this shelter before resting · Journal → Shelter'
}
// The next local wear check that can ignite bedding. Wake at its actual
// time, before charging even a fraction of a minute of smoke in sleep.
export function shelterAlarm(g){
  let at=Infinity
  if(g.mode!=='survival'||g.benchmark||!g.shelter)return at
  for(const s of g.shelter){
    if(s.stage||!near(g,s))continue
    const checks=Math.ceil((s.condition-20)/s.wear)
    const fire=s.next+Math.max(0,checks-1)*interval
    if(fire>g.clock)at=Math.min(at,fire)
  }
  return at
}
export function advanceShelter(g,start){
  if(!g.shelter||g.mode!=='survival'||g.benchmark||g.clock<=start)return 0
  let smoke=0
  for(const s of g.shelter){
    if(lastBuild.get(s)!==g.stats.built){
      if(near(g,s))s.walls=walls(g,s)
      lastBuild.set(s,g.stats.built)
    }
    if(s.stage===3||!s.stage&&g.clock<s.next)continue
    smoke+=advanceSite(g,s,start)
  }
  return Math.min(smoke,g.clock-start)
}
function advanceSite(g,s,start){
  let exposed=0
  // The longest unattended interval is 14 wear checks plus the two fire
  // transitions. Stop after burnout even when the survivor is far away.
  while(s.stage!==3&&g.clock>=s.next){
    const at=s.next
    if(burning(s))exposed+=Math.max(0,at-start)
    start=Math.max(start,at)
    if(near(g,s))s.walls=walls(g,s)
    if(!s.stage){
      const before=s.condition
      s.condition=Math.max(1,before-s.wear)
      s.next=at+interval
      if(s.condition<=20)firstFlame(g,s,at)
      else if(before>40&&s.condition<=40)alert(g,s,'Shelter worn · Bring timber before a fire breaks out')
    }else if(s.stage===1){
      s.stage=2;s.next=at+burnout
      adjustWalls(g,s,-45)
      alert(g,s,'The fire reached the bedding')
    }else{
      s.stage=3;s.condition=0;s.next=0
      adjustWalls(g,s,-75)
      alert(g,s,'Fire out · Repair the shelter before resting')
    }
  }
  if(burning(s))exposed+=g.clock-start
  if(exposed&&near(g,s)){
    g.energy=Math.max(0,g.energy-exposed*.32)
    g.wellbeing.stress=Math.min(100,g.wellbeing.stress+exposed*1.4)
    return exposed
  }
  return 0
}

// An outdoor watch can be defended without bottling the water first.
// Require a real path to both the burning bed and the barrel. Include
// the active fire and the exact barrel in the confirmation.
function rainSupply(g,s,i){
  if(!s.camp||!burning(s)||!near(g,s))return
  const bed=g.structures.find(b=>b.type==='bedroll'&&b.id===s.id)
  if(!bed||workReach(g,bed))return
  const barrel=g.structures.find(b=>b.type==='collector'&&b.litres>=1&&!workReach(g,b))
  if(!barrel)return
  const tag=campTag(g,barrel),key='rain/'+i+'/'+[s.p,s.stage,s.next,tag].join('|')
  if(tag&&key.length<=256)return {barrel,key}
}
export function shelterAction(g,command){
  if(g.mode!=='survival'||g.dead||g.health<=0||g.benchmark||g.trainTrip)return false
  if(command==='claim'||command==='rescue'){
    const home=site(g)
    if(!home){g.message('Stand in another bedroom or beside an outdoor bedroll');return false}
    g.shelter??=[]
    g.shelter.push(home)
    if(command==='rescue'){
      home.condition=20
      firstFlame(g,home,g.clock)
    }else alert(g,home,'Shelter watch started')
    return true
  }
  const [task,index]=command.split('/')
  if(!/^[0-3]$/.test(index))return false
  const s=g.shelter?.[index]
  if(!s)return false
  if(task==='locate'){
    g.marker=s.p.slice();g.route=null;g.message('Shelter marked on the map')
    return true
  }
  if(!near(g,s)||g.driving||g.air||g.swimming||g.board)return false
  if(task==='release'&&!s.stage&&s.condition>40){
    g.shelter.splice(Number(index),1)
    if(!g.shelter.length)delete g.shelter
    g.log('Left the shelter at '+s.name)
    return true
  }
  if((task==='douse'||task==='rain')&&burning(s)){
    if(task==='rain'){
      const supply=rainSupply(g,s,index)
      if(g.serverReplica||supply?.key!==command)return false
      supply.barrel.litres--
    }else{
      const water=g.bag.dirty?'dirty':'water'
      if(!g.exchange({[water]:-1,empty:1})){
        g.message('Bring water and make room for the empty bottle')
        return false
      }
    }
    s.stage=0;s.next=g.clock+interval
    g.sound('pour')
    alert(g,s,'Fire out · Repair the damage with timber')
    return true
  }
  if(task==='repair'&&!burning(s)&&s.condition<100){
    if(!g.give('wood',-1)){g.message('Bring one timber');return false}
    s.walls=walls(g,s)
    s.condition=Math.min(100,s.condition+40)
    if(s.stage===3)s.next=g.clock+interval
    s.stage=0
    adjustWalls(g,s,40)
    g.train('craft',2);g.sound('build')
    g.log(s.name+' · Repaired to '+s.condition+'%')
    return true
  }
  return false
}

const action=(key,label,icon)=>button('shelter:'+key,label,icon)
export function shelterPanel(g){
  if(g.mode!=='survival'||g.benchmark)return '<p>Shelter care is available in Survival.</p>'
  const candidate=site(g),list=g.shelter||[]
  const detail=list.map((s,i)=>sitePanel(g,s,i)).join('<hr class="rule">')
  const setup=candidate?'<h3>'+esc(candidate.name)+'</h3><p>'+candidate.condition+'% condition · Wear '+candidate.wear+'% every six hours</p>'+
    (candidate.condition<100?'<p class="note">This building has weathered since arrival. A timber repair restores 40% condition and clears the overgrowth.</p>':'')+
    '<div class="actions">'+action('claim','Adopt shelter','camp')+action('rescue','Storm rescue · Start with a fire','fire')+'</div>':
    list.length<limit?'<p class="note">Stand in a room with a bed or within three metres of an outdoor bedroll to adopt a new shelter.</p>':''
  return '<h3>Shelter watch · '+list.length+' / '+limit+'</h3>'+
    (list.length?'':'<p>Optional · Keep timber for repairs and a bottle of water for emergencies.</p>'+
      '<p class="note">Wear is checked every six hours. Fires at 20% condition or lower can spread to bedding and damage nearby barricades, even while you are away.</p>')+detail+setup
}
function sitePanel(g,s,i){
  const choose=(key,label,icon)=>action(key+'/'+i,label,icon)
  const here=near(g,s)&&!g.driving&&!g.air&&!g.swimming&&!g.board
  const mins=Math.max(0,Math.ceil(s.next-g.clock))
  const state=['Next wear check','Fire · Bedding at risk','Bedding alight · Burnout','Burned out'][s.stage]
  const status=s.stage===3?state:state+' in '+mins+' min'
  const water=g.bag.dirty?'untreated water':'spring water'
  let options=''
  if(!here)options=choose('locate','Mark on map · '+readableDistance(dist(g.p,s.p)),'map')
  else if(burning(s)){
    const supply=rainSupply(g,s,i)
    if(supply)options+=action(supply.key,'Douse from rain barrel · 1 L','drop')
    if(g.bag.water||g.bag.dirty)options+=choose('douse','Extinguish · 1 '+water,'drop')
  }else{
    if(s.condition<100&&g.bag.wood)options=choose('repair','Repair · 1 timber','craft')
    if(s.condition>40)options+=choose('release','End shelter watch','back')
  }
  return '<h3>'+esc(s.name)+'</h3><p>'+s.condition+'% condition · '+status+'</p>'+
    '<p class="note">'+(burning(s)?'Smoke drains energy and raises stress. A bottle of spring or untreated water puts out the fire.':
      'Wear · '+s.wear+'% every six hours. At 20% or below, fire breaks out. One timber restores 40% and patches nearby barricades.')+'</p>'+
    (!here?'<p>Return on foot to tend this shelter.</p>':'')+
    (s.camp&&burning(s)?'<p class="note">Stand within reach of both the bedroll and a rain barrel to put out the fire with one litre.</p>':'')+
    (s.condition<=20?'<p>Rest here is unavailable until the damage is repaired.</p>':'')+
    '<div class="actions">'+options+'</div>'
}

export function shelterObjects(g){
  const out=[]
  if(!g.shelter||g.mode!=='survival')return out
  for(const s of g.shelter){
    if(s.condition>40||dist2(s.p,g.p)>86**2)continue
    const lit=burning(s),glow=lit&&near(g,s)
    for(let i=0;i<(s.stage===1?1:2);i++){
      const o=s.sites[i]
      out.push({id:'shelter/'+s.id+'/'+i,type:'cinders',p:o.p,y:s.y+o.lift,u:[1,0],lit,glow})
    }
  }
  return out
}
