import {healing} from './skills.js'

export const areas={
  hands:['Hands','slower craft learning'],legs:['Legs','shorter stride'],chest:['Chest','slower stamina recovery']
}

// An undirected dressing follows the worst injury. A shaped support fits
// only its named area, even when another injury has greater severity.
export function registerCare(med,make){
  med('plasters','Pocket plasters',.03,'A small tin from a washroom shelf. For light damage.',{heal:5,injury:12,bleed:1})
  med('gauze','Gauze roll',.07,'A tightly woven roll. Cuts bleeding without using a whole kit.',{injury:32,bleed:3})
  med('fieldPad','Pressure dressing',.12,'Packed flat in a tear-open pouch. Stops bleeding.',{injury:60,bleed:5,heal:9})
  med('rescueRoll','Rescue roll',.38,'A responder’s complete dressing for a bad night.',{injury:100,bleed:5,heal:30,pain:28,stress:26,value:11})

  med('fingerTape','Finger tape',.05,'Boxers wind it around their knuckles. Hand injuries only.',{site:'hands',injury:40,pain:6})
  med('wristSplint','Wrist splint',.19,'A padded palm guard for serious hand injuries.',{site:'hands',injury:100,pain:26})
  med('ankleWrap','Ankle wrap',.09,'Elastic support from a dance studio. Leg injuries only.',{site:'legs',injury:48,strain:12})
  med('shinBrace','Trail splint',.32,'A stiff folding support. Leg injuries only.',{site:'legs',injury:100,pain:24})
  med('chestWrap','Rib wrap',.13,'A broad woven sash. Requires a chest injury.',{site:'chest',injury:48,stress:12})
  med('ribBrace','Chest support',.35,'A padded support from a rescue bay. Requires a chest injury.',{site:'chest',injury:100,pain:20})

  med('coldPack','Snap ice pack',.18,'A single-use cooling pouch from the sports room.',{pain:28,strain:30})
  med('heatPouch','Pocket warmer',.09,'A little cloth pouch that holds its heat.',{warmth:34,pain:10})
  med('foilSheet','Rescue blanket',.2,'A single-use reflective sheet for a freezing night outdoors.',{warmth:75,stress:18})
  med('muscleRub','Athletic liniment',.11,'A sharp-smelling balm for heavy exercise.',{strain:56,pain:10})
  med('breather','Lavender sachet',.03,'The scent of dried flowers eases stress.',{stress:36,mood:5})
  med('boostGel','Endurance gel',.08,'A tear-top gel for the last stretch before dark.',{energy:24,strain:14})
  med('feverStrip','Inhibitor patch',.04,'A weaker form of the sealed inhibitor. Lowers infection by 28.',{infection:28,value:7})
  med('travelDrops','Travel drops',.06,'A minty bottle tucked into a travel bag.',{illness:28,mood:8})
  med('comfortTin','Comfort tin',.16,'A tiny puzzle and wrapped sweets from the children’s ward.',{mood:32,stress:22})
  med('fieldTonic','Ranger’s cordial',.24,'A spiced flask shared at mountain refuges.',{energy:14,warmth:22,strain:10})

  const craft=(id,cost,n=1,bench=false)=>make(id,cost,n,false,'care',bench)
  craft('fingerTape',{tape:1,cloth:1},2)
  craft('wristSplint',{fingerTape:1,linen:1,parts:1},1,true)
  craft('ankleWrap',{wrap:1,tape:1})
  craft('shinBrace',{ankleWrap:1,wood:1,thread:1})
  craft('chestWrap',{linen:1,thread:1})
  craft('ribBrace',{chestWrap:1,braid:1,tape:1},1,true)
  craft('heatPouch',{cloth:1,rice:1,thread:1})
  craft('breather',{cloth:1,herbs:2,thread:1})
  craft('rescueRoll',{fieldPad:1,bandage:1,tablets:1,breather:1})
  make('fieldTonic',{water:1,honey:1,spices:1,lemon:1},1,true,'care')
}

// Quick aid is deliberately limited to field dressings. Never spend a
// reserve capsule, an inhibitor or a support intended for a specific limb.
export const dressingOrder=['bandage','gauze','wrap','plasters','fieldPad','kit','rescueRoll']
const supports={hands:['fingerTape','wristSplint'],legs:['ankleWrap','shinBrace'],chest:['chestWrap','ribBrace']}
export function nextDressing(g,area){
  if(area!=null){
    if(!Object.hasOwn(areas,area))return
    if(g.wellbeing[area]>0&&!g.bleed){
      const support=supports[area].find(k=>g.bag[k])
      if(support)return support
    }
  }
  return dressingOrder.find(k=>g.bag[k])||
    (area&&g.wellbeing[area]>0?supports[area].find(k=>g.bag[k]):undefined)
}

const positive={heal:'health',energy:'energy',warmth:'warmth',mood:'mood'}
const negative=['pain','infection','bleed','illness']
const bodyParts=Object.keys(areas)
// Compute actual changes once for the pack, shortcuts and authoritative
// use. Only the items in the pack and current survivor state are inputs.
export function carePlan(g,it,target){
  const w=g.wellbeing,area=it.site??target
  if(target!=null&&(target!==area||!it.injury||!Object.hasOwn(areas,target)))return null
  if(area!=null&&(!Object.hasOwn(areas,area)||!w[area]))return null
  const stats={},condition={}
  if(it.injury){
    const key=area??bodyParts.reduce((a,b)=>w[b]>w[a]?b:a)
    if(w[key]>0)condition[key]=-Math.min(w[key],it.injury)
  }
  for(const key of ['strain','stress'])if(it[key]&&w[key]>0)condition[key]=-Math.min(w[key],it[key])
  for(const [effect,key] of Object.entries(positive)){
    if(!it[effect]||g[key]>=100)continue
    const value=effect==='heal'?it.heal*healing(g.skill('care')):it[effect]
    stats[key]=Math.min(100-g[key],value)
  }
  for(const key of negative)if(it[key]&&g[key]>0)stats[key]=-Math.min(g[key],it[key])
  return {stats,condition,useful:!!(Object.keys(stats).length||Object.keys(condition).length)}
}

// Keep deliberate use of the original dressings available in the pack.
// A shortcut, a targeted action or any other supply needs a real effect.
export function applyCare(g,it,target){
  const plan=carePlan(g,it,target)
  if(!plan||!plan.useful&&!(target==null&&['bandage','wrap','kit'].includes(it.id))){
    g.message(!plan&&it.site?areas[it.site][0]+' uninjured · '+it.name+' kept':'No benefit · '+it.name+' kept')
    return false
  }
  for(const [key,value] of Object.entries(plan.stats))g[key]+=value
  for(const [key,value] of Object.entries(plan.condition))g.wellbeing[key]+=value
  if(plan.useful)g.train('care',2)
  return true
}
