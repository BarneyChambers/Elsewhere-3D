import {items,recipes,canMake} from './items.js'
import {roomFor} from './packing.js'
import {esc,icon,button} from './icons.js'
import {stamp} from './inventory-art.js'

export const recipeFor=id=>recipes.find(r=>r.id===id)
export const ingredientIn=id=>recipes.some(r=>r.cost[id])
const nutrients=[
  ['food','Food','food'],['water','Water','drop'],['energy','Energy','energy'],['warmth','Warmth','warm'],
  ['mood','Mood','plus'],['risk','Illness','skull'],['heal','Health','health'],['pain','Pain relief','cross'],
  ['infection','Infection relief','cross'],['illness','Sickness relief','cross'],['bleed','Bleeding relief','cross']
]
export function benefitLine(i){
  const effects=nutrients.flatMap(([key,label,glyph])=>{
    const n=i[key]
    return !n?[]:['<span class="'+(n<0||key==='risk'?'caution':'')+'" title="'+label+'">'+
      icon(glyph,15)+label+' '+(n>0?'+':'')+n+'</span>']
  })
  return effects.length?'<div class="benefits">'+effects.join('')+'</div>':''
}

export function recipeState(g,r,fire=g.atFire){
  let missing=0,have=0
  const delta={}
  for(const [id,n] of Object.entries(r.cost)){
    const held=g.bag[id]||0
    if(held<n)missing++
    if(held)have++
    delta[id]=-n
  }
  delta[r.id]=(delta[r.id]||0)+r.n
  const cold=r.fire&&!fire
  const reason=!canMake(g.bag,r)?'Missing '+missing+(missing===1?' ingredient':' ingredients'):
    cold?'Find a fire, canteen or caravan':roomFor(g,delta)
  return {r,reason,cold,missing,have}
}
export function recipeList(g,group,from){
  const fire=g.atFire
  return recipes.filter(r=>group==='All'||group==='Available'||group==='Cooking'&&r.skill==='cook'||
    group==='Ingredient'&&r.cost[from]||items[r.id].group===group)
    .map(r=>recipeState(g,r,fire)).filter(s=>group!=='Available'||!s.reason)
    .sort((a,b)=>Number(!!a.reason)-Number(!!b.reason)||a.missing-b.missing||b.have-a.have)
}
function requirement(g,id,n){
  const item=items[id],have=g.bag[id]||0,ok=have>=n
  const label=have+'/'+n
  const more=!ok&&recipeFor(id)
  const content=stamp(id,item.icon)+'<span>'+esc(item.name)+'</span><b>'+label+'</b>'+icon(ok?'check':more?'arrow':'x',15)
  return more?'<button data-do="recipe:'+id+'" class="needItem needLink" aria-label="View recipe for '+esc(item.name)+'">'+content+'</button>':
    '<div class="needItem '+(ok?'enough':'')+'">'+content+'</div>'
}

export function renderCraft(app,g){
  const from=app.data?.ingredient
  const groups=[...(from?['Ingredient']:[]),'All','Available','Camp','Equipment','Care','Cooking','Supplies']
  const group=app.group||'All',list=recipeList(g,group,from)
  const selected=list.find(s=>s.r.id===app.selected)||list[0],r=selected?.r,it=items[r?.id]
  const tabs=groups.map(name=>'<button class="'+(group===name?'active':'')+'" data-do="group:'+name+'">'+
    (name==='Ingredient'?esc(items[from].name):name)+'</button>').join('')
  const left=list.map(s=>{
    const i=items[s.r.id]
    const label=!s.reason?icon('check',17):s.cold&&!s.missing?icon('fire',15):
      s.missing?'<b>−'+s.missing+'</b>':icon('pack',15)
    return '<button class="item '+(s===selected?'chosen ':'')+(s.reason?'':'ready')+'" data-do="select:'+i.id+'" title="'+
      esc(s.reason||'Ready')+'">'+stamp(i.id,i.icon)+'<span>'+esc(i.name)+'</span>'+label+'</button>'
  }).join('')
  let info=''
  if(it){
    const hob=g.hob,stove=hob?.caravan?'Caravan stove':'Steam hob'
    const fire=r.fire?'<div class="needItem '+(g.atFire?'enough':'')+'">'+icon('fire',21)+'<span>'+(hob?stove:'Lit campfire')+'</span>'+
      (g.atFire?icon('check',15):g.bag.fire?button('use:fire','Place','camp'):button('recipe:fire','Recipe','arrow'))+'</div>':''
    const made=g.prepared?.[r.id]
    const title=esc(it.name)+(r.n>1?' × '+r.n:'')
    const make=selected.reason?'<span class="blocked">'+esc(selected.reason)+'</span>':button('make:'+it.id,'Make','craft','primary')
    const place=it.place&&g.bag[it.id]?button('use:'+it.id,'Place','camp'):''
    const note=(r.skill==='cook'?r.fire?hob?stove:'Fireside':'No fire needed':it.group)+(made?'  /  Made '+made:'')
    info='<aside class="itemInfo craftDetail"><div class="craftHeading">'+stamp(it.id,it.icon)+
      '<div><small>'+esc(note)+'</small><h3>'+title+'</h3></div></div>'+
      '<p class="note">'+esc(it.note)+'</p>'+benefitLine(it)+
      Object.entries(r.cost).map(([id,n])=>requirement(g,id,n)).join('')+fire+
      '<div class="actions">'+make+place+'</div></aside>'
  }
  const empty='<p class="note">Nothing ready yet. Open All to see the ingredients you still need.</p>'
  return '<div class="tabs">'+tabs+'</div><div class="columns recipes"><section class="list">'+(left||empty)+'</section>'+
    info+'</div><div class="actions">'+button('pack','Backpack','pack')+'</div>'
}
