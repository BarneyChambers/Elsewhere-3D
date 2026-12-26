import {closedRide,streetCover} from './weather-cover.js'
import {exerting,movingOnFoot} from './condition-guide.js'
import {supplied,washSource,showerRunning,runShower} from './shower.js'
import {textiles} from './wardrobe/textiles.js'
import {issued} from './wardrobe/ratings.js'
import {button} from './icons.js'
import {weatherOutfit} from './wardrobe/gameplay.js'
import {garments} from './wardrobe/catalogue.js'
import {costumeCare,costumes,costumeWorn} from './wardrobe/costume-loot.js'

// The backpack counts copies by item type. Keep one care record per type
// across changes of outfit, with no changes to pocket or carrying capacity.
const clothing={
  ...textiles,
  coat:{name:'Insulated coat',slot:'body'},
  jacket:{name:'Field jacket',slot:'body'},
  scarf:{name:'Wool scarf',slot:'neck'},
  boots:{name:'Walking boots',slot:'feet'}
}
for(const costume of costumes)clothing[costume.id]=costume
const types=Object.keys(clothing)
const wearing=(g,id)=>clothing[id].slot?g.equip[clothing[id].slot]===id:costumeWorn(g,id)
const fresh={wet:0,dirt:0,wear:0}
const record=x=>x!==null&&typeof x==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(x))
export function validGarments(rows){
  return record(rows)&&Object.entries(rows).every(([id,r])=>
    types.includes(id)&&record(r)&&Object.keys(r).length===3&&
    Object.keys(fresh).every(k=>Object.hasOwn(r,k)&&Number.isFinite(r[k])&&r[k]>=0&&r[k]<=100))
}

// Small splashes and a short walk leave the original bonuses intact.
export function garmentFit(g,id){
  const r=g.garments?.[id]
  return r?1-Math.max(0,r.wet-25)*.003-Math.max(0,r.dirt-25)*.002-Math.max(0,r.wear-10)*.003:1
}
export const dryingRate=(g,sheltered,travel=false,heated)=>travel?1.5:(heated??g.atFire)?4:sheltered?1.5:.85
export function wornMoisture(g){
  if(g.mode!=='survival')return 0
  let wet=0
  for(const [id,r] of Object.entries(g.garments||{})){
    if(g.bag[id]&&Object.hasOwn(clothing,id)&&wearing(g,id))wet=Math.max(wet,r.wet)
  }
  if(g.wardrobe)for(const i of g.wardrobe.items)if(!garments[i.id].stagewear)wet=Math.max(wet,(i.condition.wet||0)*100)
  return wet
}

export function advanceGarments(g,start,activity,heated){
  const minutes=Math.floor(g.clock)-Math.floor(start)
  if(minutes<=0||g.mode!=='survival'||g.benchmark)return
  const travel=activity==='travel',submerged=!travel&&g.swimming
  const sheltered=travel||g.room||g.pilot||g.flight||g.trainTrip||closedRide(g)||streetCover(g)
  const rain=sheltered?0:g.rain+.45*g.snow
  const walking=activity==='awake'&&movingOnFoot(g)
  const effort=walking?(exerting(g)?2:1):0
  let drying
  if(g.wardrobe){
    drying=dryingRate(g,sheltered,travel,heated)
    weatherOutfit(g,minutes,rain,drying,effort,submerged)
  }
  let update=false
  for(const id in g.bag){
    if(!Object.hasOwn(clothing,id)||!g.bag[id])continue
    const worn=wearing(g,id)
    const soak=worn&&(submerged||rain>.08)
    let r=g.garments[id]
    if(!soak&&!(worn&&effort)&&!r?.wet)continue
    if(worn&&clothing[id].preset)update=true
    if(!r)r=g.garments[id]={...fresh}
    if(soak){
      const gain=id==='coat'?.36:clothing[id].soak??1.18
      r.wet=submerged?100:Math.min(100,r.wet+rain*gain*minutes)
    }else if(r.wet){
      drying??=dryingRate(g,sheltered,travel,heated)
      r.wet=Math.max(0,r.wet-drying*minutes*(worn?1:.65))
    }
    if(!worn||!effort)continue
    const steps=effort*minutes*(id==='boots'?1.5:1)
    r.dirt=Math.min(100,r.dirt+steps*(.18+rain*.16))
    r.wear=Math.min(100,r.wear+steps*(.042+r.dirt*.00018)*(clothing[id].wear??1))
  }
  if(update)g.wardrobe=costumeCare(g,g.wardrobe)
}

// Prefer a worn garment. A player can choose another dirty item from
// the backpack. The prompt always describes the exact cost of this press.
function washItem(g){
  if(g.mode!=='survival'||!g.bag.soap||g.benchmark)return
  const dirty=id=>g.bag[id]&&g.garments[id]?.dirt
  return types.find(id=>dirty(id)&&wearing(g,id))||types.find(dirty)
}
export function showerLabel(g,f){
  if(!supplied(g))return 'Shower · No water'
  if(showerRunning(g)&&g.shower.id===f.id)return 'Turn shower off'
  const id=washItem(g)
  return id?'Wash '+clothing[id].name+' · 1 soap':f.name
}
export function useShower(g,f){
  if(g.dead||g.health<=0)return
  if(!supplied(g)){g.message('Mains water is off');return}
  if(!washSource(g,f))return
  if(showerRunning(g)&&g.shower.id===f.id){
    g.shower=null
    g.sound('light')
    return
  }
  const id=washItem(g)
  if(id)return garmentAction(g,'shower/'+id,f)
  runShower(g,f)
}

export function garmentAction(g,command,fixture){
  if(g.mode!=='survival'||g.dead||g.health<=0||g.benchmark||g.trainTrip||typeof command!=='string')return false
  const [action,id]=command.split('/')
  if(command!==action+'/'+id||!types.includes(id)||!g.bag[id])return false
  const row=g.garments[id],shower=action==='shower',wash=shower||action==='wash'
  if(!row||(wash?!row.dirt:!row.wear||!['cloth','linen'].includes(action)))return false
  if(g.swimming||g.air||g.flight||g.driving||g.pilot||g.helm||g.attack||g.horde.nearest<2.16){
    g.message('Find a safe place on foot first')
    return false
  }
  const tap=shower&&washSource(g,fixture)
  if(shower&&!tap){g.message('Stand at a shower with running water');return false}
  const cost=tap?{soap:-1}:wash?{soap:-1,water:-1,empty:1}:{[action]:-1,thread:-1}
  if(!g.exchange(cost)){
    g.message(tap?'Need soap':wash?'Need soap, clean water and room for an empty bottle':'Need twine and '+action)
    return false
  }
  if(wash){row.dirt=0;row.wet=100}
  else row.wear=0
  if(clothing[id].preset&&g.wardrobe)g.wardrobe=costumeCare(g,g.wardrobe)
  if(tap)runShower(g,tap)
  else g.sound(wash?'pour':'craft')
  g.message(clothing[id].name+(wash?' washed · Dry it indoors or near a fire':' mended'))
  return true
}

export function garmentNote(g,id){
  if(g.mode!=='survival'||!types.includes(id))return ''
  const r=g.garments[id]||fresh
  return Math.floor(100-r.wear)+'% intact · '+Math.ceil(r.dirt)+'% dirty · '+Math.ceil(r.wet)+'% wet'
}

export function garmentPanel(g){
  if(g.mode!=='survival')return ''
  const shower=types.some(id=>g.bag[id]&&g.garments[id]?.dirt)&&washSource(g)
  const rows=types.filter(id=>g.bag[id]).map(id=>{
    const r=g.garments[id]||fresh,info=clothing[id],bonus=id==='boots'?'running bonus':issued[id]?.insulation?'insulation':'condition'
    const rating=bonus==='condition'?info.fabric:Math.round(garmentFit(g,id)*100)+'% '+bonus
    const mend=material=>button('garment:'+material+'/'+id,'Mend with '+material,'craft')
    return '<div class="setting"><strong>'+info.name+(wearing(g,id)?' · Worn':'')+
      '</strong><b>'+(info.preset?'Fancy dress':rating)+'</b></div>'+
      '<p class="note">'+garmentNote(g,id)+'</p>'+
      (r.dirt&&shower?button('garment:shower/'+id,'Wash at shower · 1 soap','drop'):'')+
      (r.dirt?button('garment:wash/'+id,'Wash · 1 soap + 1 clean water','drop'):'')+
      (r.wear?mend('cloth')+mend('linen'):'')
  })
  if(!rows.length)return ''
  return '<hr class="rule"><h3>Clothing care</h3><p class="note">Travel wears clothing down. Rain, dirt and wear reduce its benefits. Wash out dirt, then dry indoors or by a fire. Mend with 1 twine and 1 cloth or linen. Copies of each type share condition.</p>'+rows.join('')
}
