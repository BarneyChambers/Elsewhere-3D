import {button} from './icons.js'
import {weatherOutfit} from './wardrobe/gameplay.js'
import {costumeCare,costumes,costumeWorn} from './wardrobe/costume-loot.js'

// The backpack counts copies by item type. Keep one care record per type
// across changes of outfit, with no changes to pocket or carrying capacity.
const clothing={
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

export function advanceGarments(g,start,activity){
  const minutes=Math.floor(g.clock)-Math.floor(start)
  if(minutes<=0||g.mode!=='survival'||g.benchmark)return
  const sheltered=g.room||g.driving||g.pilot||g.flight||g.trainTrip
  const rain=sheltered?0:g.rain+.45*g.snow
  const walking=activity==='awake'&&!g.driving&&!g.pilot&&!g.flight&&!g.trainTrip&&!g.swimming&&g.speed>.36
  const effort=walking?(g.speed>3||g.sprint?2:1):0
  let drying
  if(g.wardrobe){
    drying=g.atFire?4:sheltered?1.5:.85
    weatherOutfit(g,minutes,rain,drying,effort)
  }
  let update=false
  for(const id of types){
    if(!g.bag[id])continue
    const worn=wearing(g,id)
    const soak=worn&&(g.swimming||rain>.08)
    let r=g.garments[id]
    if(!soak&&!(worn&&effort)&&!r?.wet)continue
    if(worn&&clothing[id].preset)update=true
    if(!r)r=g.garments[id]={...fresh}
    if(soak){
      const gain=id==='coat'?.36:1.18
      r.wet=g.swimming?100:Math.min(100,r.wet+rain*gain*minutes)
    }else if(r.wet){
      drying??=g.atFire?4:sheltered?1.5:.85
      r.wet=Math.max(0,r.wet-drying*minutes*(worn?1:.65))
    }
    if(!worn||!effort)continue
    const steps=effort*minutes*(id==='boots'?1.5:1)
    r.dirt=Math.min(100,r.dirt+steps*(.18+rain*.16))
    r.wear=Math.min(100,r.wear+steps*(.042+r.dirt*.00018))
  }
  if(update)g.wardrobe=costumeCare(g,g.wardrobe)
}

export function garmentAction(g,command){
  if(g.mode!=='survival'||g.dead||g.health<=0||g.benchmark||g.trainTrip||typeof command!=='string')return false
  const [action,id]=command.split('/')
  if(command!==action+'/'+id||!types.includes(id)||!g.bag[id])return false
  const row=g.garments[id],wash=action==='wash'
  if(!row||(wash?!row.dirt:!row.wear||!['cloth','linen'].includes(action)))return false
  if(g.swimming||g.air||g.flight||g.driving||g.pilot||g.attack||g.horde.nearest<2.16){
    g.message('Find a safe place on foot first')
    return false
  }
  const cost=wash?{soap:-1,water:-1,empty:1}:{[action]:-1,thread:-1}
  if(!g.exchange(cost)){
    g.message(wash?'Need soap, clean water and room for an empty bottle':'Need twine and '+action)
    return false
  }
  if(wash){row.dirt=0;row.wet=100}
  else row.wear=0
  if(clothing[id].preset&&g.wardrobe)g.wardrobe=costumeCare(g,g.wardrobe)
  g.sound(wash?'pour':'craft')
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
  const rows=types.filter(id=>g.bag[id]).map(id=>{
    const r=g.garments[id]||fresh,info=clothing[id],bonus=id==='boots'?'running bonus':'insulation'
    const mend=material=>button('garment:'+material+'/'+id,'Mend with '+material,'craft')
    return '<div class="setting"><strong>'+info.name+(wearing(g,id)?' · Worn':'')+
      '</strong><b>'+(info.preset?'Fancy dress':Math.round(garmentFit(g,id)*100)+'% '+bonus)+'</b></div>'+
      '<p class="note">'+garmentNote(g,id)+'</p>'+
      (r.dirt?button('garment:wash/'+id,'Wash · 1 soap + 1 clean water','drop'):'')+
      (r.wear?mend('cloth')+mend('linen'):'')
  })
  if(!rows.length)return ''
  return '<hr class="rule"><h3>Clothing care</h3><p class="note">Travel wears clothing down. Rain, dirt and wear reduce its benefits. Wash out dirt, then dry indoors or by a fire. Mend with 1 twine and 1 cloth or linen. Copies of each type share condition.</p>'+rows.join('')
}
