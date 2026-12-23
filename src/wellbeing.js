import {areas,nextDressing} from './care.js'
import {mealBonus} from './skills.js'
import {nutKinds,wildFruit} from './food/wild.js'
import {cultivars} from './food/garden.js'
import {items,skills,recipes} from './items.js'
import {clamp,dist2} from './geo.js'

export {areas,nextDressing}

// Personal choices are optional, including for survivors created before the journal.
export const backgrounds={
  courier:{name:'Island courier',skills:['fitness','drive']},
  keeper:{name:'Lighthouse keeper',skills:['craft','care']},
  cook:{name:'Galley cook',skills:['cook','forage']},
  tracker:{name:'Wildlife recorder',skills:['stealth','forage']}
}
export const traits={
  steady:{name:'Steady nerves',note:'Half the stress under pressure, but strain clears 25% more slowly.'},
  restless:{name:'Restless',note:'Strain clears 50% faster, but pressure adds 50% more stress.'},
  studious:{name:'Bookish',note:'Six hours of focused practice per manual instead of four. Exercise adds more strain.'}
}
export const foods={
  protein:['Protein','beans fish freshfish cookedfish steak milk eggs cheese sausage lentils splitPeas chickpeas nutSpread nuts bacon chicken tuna cream miso saltCod tahini '+nutKinds.join(' ')],
  produce:['Fruit and veg','apple pear orange lemon tomato onion carrot mushroom berries greens herbs peaches paste raisins sweetcorn grapes kraut greenOlives lingonberryJam nori ginger tamarind pickledMushrooms pepperPaste '+[...Object.keys(cultivars),...wildFruit.map(([id])=>id)].join(' ')],
  starch:['Starches','cereal crackers bread rice potato flour pasta barley cornmeal rye rawBarley wheat oats basmati buckwheat bulgur semolina']
}
const groups=Object.fromEntries(Object.entries(foods).flatMap(([key,[,ids]])=>ids.split(' ').map(id=>[id,[key]])))
const prepared=new Set()
for(const r of recipes)if(r.skill==='cook'){
  groups[r.id]=[...new Set(Object.keys(r.cost).flatMap(id=>groups[id]||[]))]
  if(groups[r.id].length)prepared.add(r.id)
}
export function nourish(g,id){
  for(const group of groups[id]||[])g.wellbeing[group]=g.clock+720
  if(prepared.has(id))g.mood=Math.min(100,g.mood+mealBonus(g.skill('cook')))
}
export const freshCondition=()=>({
  background:'',trait:'',focus:'',until:0,stress:0,strain:0,
  hands:0,legs:0,chest:0,protein:0,produce:0,starch:0
})
const known=(table,key)=>typeof key==='string'&&Object.hasOwn(table,key)
export function validCondition(w){
  if(!w||typeof w!=='object'||Array.isArray(w))return false
  for(const [key,table] of [['background',backgrounds],['trait',traits],['focus',skills]])
    if(w[key]!==''&&!known(table,w[key]))return false
  for(const key of ['stress','strain',...Object.keys(areas)])
    if(!Number.isFinite(w[key])||w[key]<0||w[key]>100)return false
  for(const key of ['until',...Object.keys(foods)])
    if(!Number.isFinite(w[key])||w[key]<0)return false
  return !!w.focus===!!w.until
}

export function learning(g,key){
  const w=g.wellbeing
  const work=backgrounds[w.background]?.skills.includes(key)?1.25:1
  const study=w.focus===key&&w.until>g.clock?1.5:1
  return (g.rules?.learning??1)*work*study*(key==='craft'?1-w.hands*.004:1)
}
export function study(g,key){
  const w=g.wellbeing
  if(!known(skills,key)||g.skill(key)>=10)return false
  g.train(key,22)
  w.focus=key;w.until=g.clock+(w.trait==='studious'?360:240)
  w.stress=Math.max(0,w.stress-8)
  g.message('Studied '+skills[key]+' · Practice earns 50% more')
  return true
}

export function balanced(g){
  const w=g.wellbeing
  return Math.min(w.protein,w.produce,w.starch)>g.clock
}
export function staminaRecovery(g){
  const w=g.wellbeing
  return Math.max(.45,1-w.strain*.0025-w.stress*.003-w.chest*.004)+(balanced(g)?.2:0)
}
export function injury(g,roll){
  const w=g.wellbeing,key=roll<.33?'hands':roll<.66?'legs':'chest'
  w[key]=Math.min(100,w[key]+32)
  w.stress=Math.min(100,w.stress+16*pressure(w))
  // Lead with the latest hit and retain only untreated areas.
  const affected=[key,...Object.keys(areas).filter(k=>k!==key&&w[k]>0)]
  g.message('Injured · '+affected.map(k=>areas[k][0]).join(', ')+' · Treat in Journal → Condition',3.35,'injury')
}
const pressure=w=>w.trait==='steady'?.5:w.trait==='restless'?1.5:1
export function recover(g,minutes,activity){
  const w=g.wellbeing,sleep=activity==='sleep'
  // Use elapsed world time, including clock skips shortened by death or an alarm.
  const danger=activity==='awake'&&!g.flight&&!g.benchmark&&g.mode!=='explore'&&g.horde?.pressure
  const rate=danger?Math.min(3,danger)*.85*pressure(w):sleep?-.42:g.room?-.18:-.08
  w.stress=clamp(w.stress+rate*minutes,0,100)
  const rest=sleep?.42:.16
  w.strain=Math.max(0,w.strain-rest*minutes*(w.trait==='restless'?1.5:w.trait==='steady'?.75:1))
  const healing=minutes*(sleep?.34:.09)
  w.hands=Math.max(0,w.hands-healing)
  w.legs=Math.max(0,w.legs-healing)
  w.chest=Math.max(0,w.chest-healing)
  if(w.focus&&g.clock>=w.until){w.focus='';w.until=0}
}

export function exerciseWarning(g){
  if(g.driving||g.flight||g.pilot||g.helm||g.air||g.vault||g.seat||g.swimming||g.board||g.trainTrip||g.evading||g.descent)
    return 'Stand on solid ground'
  if(g.enemies.some(z=>z.hp>0&&dist2(z.p,g.p)<15**2))return 'Move away from the infected'
  if(g.restWarning)return g.restWarning
  if(g.wellbeing.strain>60)return 'Rest until strain falls to 60'
  if(g.wellbeing.legs>20)return 'Let your legs recover'
  if(g.energy<20||g.stamina<25)return 'Recover energy and stamina first'
  if(g.skill('fitness')>=10)return 'Fitness mastered'
  return ''
}
export function dressingChoice(g,command){
  const [kind,key,pick,...extra]=command.split('/')
  if(kind!=='dress'||extra.length||!known(areas,key)||!(g.wellbeing[key]>0))return
  const id=pick??nextDressing(g,key)
  if(!id||!Object.hasOwn(items,id)||!(g.bag[id]>0))return
  const it=items[id]
  if(it.group!=='Care'||!it.injury||it.site&&it.site!==key)return
  return {id,key}
}

export function personalAction(g,command){
  if(g.dead||g.health<=0||g.benchmark||g.trainTrip)return false
  const [kind,key]=command.split('/'),w=g.wellbeing
  if(kind==='study')return known(skills,key)&&g.use('book',{skill:key})
  if(kind==='dress'){
    const choice=dressingChoice(g,command)
    return !!choice&&g.use(choice.id,{area:key})
  }
  if(kind==='exercise'){
    const warning=exerciseWarning(g)
    if(warning){g.message(warning);return false}
    if(!g.advance(15,'exercise'))return false
    g.energy-=8;g.stamina-=25
    w.strain=Math.min(100,w.strain+(w.trait==='studious'?48:35))
    const before=g.skills.fitness||0
    g.train('fitness',balanced(g)?12:8)
    const gain=Number((g.skills.fitness-before).toFixed(2))
    g.message('Fitness level '+g.skill('fitness')+' · +'+gain+' XP · '+Math.ceil(w.strain)+'% strain')
    return true
  }
  const choices=kind==='background'?backgrounds:kind==='trait'?traits:null
  if(!choices||w[kind]||!known(choices,key))return false
  w[kind]=key
  const note=(kind==='background'?'Background · ':'Trait · ')+choices[key].name
  g.log(note);g.message(note);g.sound('page')
  return true
}
