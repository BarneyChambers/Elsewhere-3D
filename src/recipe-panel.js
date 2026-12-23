import {firstExpiry} from './food/freshness.js'
import {items,recipesFor,recipeFor} from './items.js'
import {trades} from './trade-goods.js'
import {offcuts} from './wardrobe/offcuts.js'
import {needlework,sewAtTable,sewingPatterns,patternGroup} from './wardrobe/pattern-book.js'
import {stations,craftPlan,matchesRecipe,maxBatch} from './craft-plan.js'
import {esc,icon,button} from './icons.js'
import {stamp} from './inventory-art.js'
import {trackControls} from './shopping-panel.js'
import {mealChoices,keepsFor} from './food/cookbook.js'
import {foods,foodGroups} from './food/nutrition.js'
import {reclaimPlans} from './reclaim.js'

export {recipeFor}
export const ingredientIn=(id,g)=>recipesFor(g).some(r=>r.cost[id])
const nutrients=[
  ['food','Food','food'],['water','Water','drop'],['energy','Energy','energy'],['warmth','Warmth','warm'],
  ['mood','Mood','plus'],['risk','Illness','skull'],['heal','Health','health'],['pain','Pain relief','cross'],
  ['infection','Infection relief','cross'],['illness','Sickness relief','cross'],['bleed','Bleeding relief','cross'],
  ['injury','Injury relief','cross'],['strain','Strain relief','cross'],['stress','Stress relief','cross']
]
export function benefitLine(i,guide=false){
  const recovery=i.salvage??(guide&&offcuts[i.id])
  if(recovery)return '<div class="benefits salvageParts" aria-label="Recovered materials"><strong>'+(i.salvage?'Yields':'Unpick a spare')+'</strong>'+
    Object.entries(recovery).map(([id,n])=>{
      const label=`<span>${stamp(id)}${esc(items[id].name)} × ${n}</span>`
      return guide?`<button class="invButton" data-piece="${id}">${label}</button>`:label
    }).join('')+'</div>'
  const effects=nutrients.flatMap(([key,label,glyph])=>{
    const n=i[key]
    return !n?[]:['<span class="'+(n<0||key==='risk'?'caution':'')+'" title="'+label+'">'+
      icon(glyph,15)+label+' '+(n>0?'+':'')+n+'</span>']
  })
  const meal=i.group==='Provisions'&&foodGroups(i.id)
  if(meal?.length){
    const line=meal.map(k=>foods[k][0]).join(' · ')
    const label=i.ingredient?'In recipes':meal.length===3?'Balanced':'Diet'
    effects.push(`<span class="dietLine"><strong>${label}</strong> ${line}</span>`)
  }
  return effects.length?'<div class="benefits">'+effects.join('')+'</div>':''
}

export function recipeState(g,r,fire=g.atFire){
  return craftPlan(g,r,1,fire)
}
export function recipeList(g,group,from,search=''){
  const fire=g.atFire,bench=stations(g)
  const salvage=group==='Salvage'
  return recipesFor(g).filter(r=>g.mode!=='horde'||!r.trade).filter(r=>salvage||group==='All'||group==='Available'||group==='Cooking'&&r.skill==='cook'||
    group==='Sewing'&&needlework(r)||group==='Trades'&&r.trade||group==='Add-ons'&&r.custom||
    group==='Workbench'&&r.bench||group==='Ingredient'&&r.cost[from]||items[r.id].group===group)
    .filter(r=>matchesRecipe(r,search))
    .map(r=>craftPlan(g,r,1,fire,bench)).filter(s=>group!=='Available'||!s.reason||maxBatch(g,s.r))
    .filter(s=>{
      if(!salvage)return true
      if(!s.missing)return false
      s.plans=reclaimPlans(g,s.r,fire,bench)
      return s.plans.length>0
    })
    .sort((a,b)=>Number(!!(a.plans?.[0]??a).reason)-Number(!!(b.plans?.[0]??b).reason)||a.missing-b.missing||b.have-a.have)
}
function requirement(g,id,n){
  const item=items[id],have=g.bag[id]||0,ok=have>=n
  const left=firstExpiry(g.perishable?.[id])-g.clock
  const expires=have>0&&item.perish&&left>0?'<small>Use within '+keepsFor(left)+'</small>':''
  const label=have+'/'+n
  const more=!ok&&recipesFor(g).find(r=>r.id===id&&(g.mode!=='horde'||!r.trade))
  const content=stamp(id,item.icon)+'<span>'+esc(item.name)+expires+'</span><b>'+label+'</b>'+icon(ok?'check':more?'arrow':'x',15)
  if(ok)return '<div class="needItem enough">'+content+'</div>'
  const row=more?'<button data-do="recipe:'+(more.key??id)+'" class="needItem needLink" aria-label="View recipe for '+esc(item.name)+'">'+content+'</button>':
    '<div class="needItem">'+content+'</div>'
  return '<div class="needSource">'+row+'<button data-do="findGoods:'+id+'" aria-label="Find '+esc(item.name)+'">Find</button></div>'
}

const recipeKey=({r})=>r.key??r.id
const sections={
  all:['All','Search by garment, body part or material.'],
  ready:['Ready','Enough material and the right tools here.'],
  hand:['Hand','Small cuts and knits you can make anywhere.'],
  machine:['Machine','Use a sewing table or workbench for structured garments and bags.'],
  supplies:['Materials','Prepare fabric and fastenings. Metal fittings need a workbench.'],
  finishes:['Finishes','Heat dyes or press transfers. Pick a garment in your backpack to apply them.']
}
function sewingChoices(g,all,key){
  const filter=Object.hasOwn(sections,key)?key:'all'
  const sets={all,ready:[],hand:[],machine:[],supplies:[],finishes:[]}
  for(const s of all){
    sets[patternGroup(s.r)].push(s)
    if(!s.reason||!s.missing&&maxBatch(g,s.r))sets.ready.push(s)
  }
  const choices=Object.entries(sections).map(([id,[label]])=>({id,label,count:sets[id].length}))
  return {list:sets[filter],hint:sections[filter][1],choices,filter}
}
function catalogue(app,g){
  const group=app.group||'All',from=app.data?.ingredient
  const matched=recipeList(g,group,from,app.recipeSearch)
  const menu=group==='Cooking'?mealChoices(g,matched,app.mealFilter):group==='Sewing'&&sewingChoices(g,matched,app.sewingFilter)
  const list=menu?menu.list:matched
  return {group,from,list,menu,selected:list.find(s=>recipeKey(s)===app.selected)||list[0]}
}

// Remember the displayed recipe, including the implicit first result and
// keyed variants. Rebuild availability from current supplies on the way back.
export function followRecipe(app,key,scrollTop){
  const target=recipeFor(key,app.game)
  const {list,group,selected}=catalogue(app,app.game)
  if(!target||!selected||recipeKey(selected)===key)return false
  const history=app.recipeHistory??=[]
  history.push({group,sewingFilter:app.sewingFilter,mealFilter:app.mealFilter,recipeSearch:app.recipeSearch||'',selected:recipeKey(selected),scrollTop,label:items[selected.r.id].name})
  if(history.length>8)history.shift()
  if(!list.some(s=>recipeKey(s)===key)){
    app.group='All'
    app.mealFilter='all'
    app.sewingFilter='all'
    if(!matchesRecipe(target,app.recipeSearch))app.recipeSearch=''
  }
  app.selected=key
  return true
}
export function previousRecipe(app){
  const parent=app.recipeHistory?.pop()
  if(!parent)return
  app.group=parent.group
  app.mealFilter=parent.mealFilter
  app.sewingFilter=parent.sewingFilter
  app.recipeSearch=parent.recipeSearch
  app.selected=parent.selected
  return parent.scrollTop
}
export function revealRecipe(host,scrollTop){
  const row=host.querySelector('.recipes .item.chosen')
  if(!row)return
  if(scrollTop!==undefined)row.parentElement.scrollTop=scrollTop
  row.focus({preventScroll:true})
  row.scrollIntoView({block:'nearest',behavior:'instant'})
}

function salvageList(goods){
  return Object.entries(goods).map(([id,n])=>
    `<span>${stamp(id)}${esc(items[id].name)} × ${n}</span>`).join('')
}
function offerSalvage(app,plans){
  if(!plans.length)return ''
  const index=Math.max(0,plans.findIndex(plan=>plan.token===app.reclaimChoice))
  const {take,short,left,token,reason}=plans[index]
  const other=plans[(index+1)%plans.length]
  const switcher=plans.length>1?button('reclaimChoice:'+other.token,'Next option · '+(index+1)+' / '+plans.length,'arrow'):''
  const spare=Object.keys(left).length?`<div><strong>Spare</strong>${salvageList(left)}</div>`:''
  const confirm=reason?`<span class="blocked">${esc(reason)}</span>`:button('reclaim:'+token,'Dismantle and make','craft','primary')
  return `<section class="craftSalvage" aria-label="Make with salvage"><div><strong>Dismantle</strong>${salvageList(take)}</div>
    <div><strong>Provides</strong>${salvageList(short)}</div>${spare}<footer>${confirm}${switcher}</footer></section>`
}

function recipeControls({choices,filter,hint},group){
  const action=group==='Sewing'?'sewingFilter':'mealFilter'
  const options=choices.map(({id,label,count})=>
    `<button data-do="${action}:${id}" aria-pressed="${filter===id}">${label} <b>${count}</b></button>`)
  return `<div class="mealFilters" role="group" aria-label="Choose recipes">${options.join('')}</div>
    <p class="mealHint" aria-live="polite">${esc(hint)}</p>`
}

export function renderCraft(app,g){
  const {list,group,from,selected,menu}=catalogue(app,g)
  const salvage=group==='Salvage'||Object.keys(g.bag).some(id=>items[id]?.salvage)
  const groups=[...(from?['Ingredient']:[]),'All','Available',...(salvage?['Salvage']:[]),...(g.mode!=='horde'?['Trades']:[]),...(g.trailPack?.enabled&&g.trailPack.data.recipes.length?['Add-ons']:[]),
    'Camp','Equipment','Care','Cooking','Sewing','Supplies','Workbench']
  const r=selected?.r,it=items[r?.id]
  const tabs=groups.map(name=>'<button class="'+(group===name?'active':'')+'" data-do="group:'+name+'">'+
    (name==='Ingredient'?esc(items[from].name):name)+'</button>').join('')
  const left=list.map(s=>{
    const i=items[s.r.id]
    const option=s.plans?.[0]
    const label=option?icon(option.reason?'pack':'craft',17):!s.reason?icon('check',17):s.cold&&!s.missing?icon('fire',15):
      s.missing?'<b>−'+s.missing+'</b>':icon('pack',15)
    const choice=s.r.variant||s.r.edition?' · '+(s.r.variant||s.r.edition):''
    return '<button class="item '+(s===selected?'chosen ':'')+(s.reason?'':'ready')+'" data-do="select:'+(s.r.key??i.id)+'" title="'+
      esc(option?(option.reason||'Ready with salvage'):s.reason||'Ready')+'">'+stamp(i.id,i.icon)+'<span>'+esc(i.name+choice)+'</span>'+label+'</button>'
  }).join('')
  let info=''
  if(it){
    const hob=g.hob,stove=hob?.caravan?'Caravan stove':hob?.hearth?'Hearth':hob?.type==='stove'?'Kitchen hob':'Steam hob'
    const fire=r.fire?'<div class="needItem '+(g.atFire?'enough':'')+'">'+icon('fire',21)+'<span>'+(hob?stove:'Lit campfire')+'</span>'+
      (g.atFire?icon('check',15):g.bag.fire?button('use:fire','Place','camp'):button('recipe:fire','Recipe','arrow'))+'</div>':''
    const made=g.prepared?.[r.id]
    const title=esc(it.name)+(r.n>1?' × '+r.n:'')
    const key=r.key??r.id
    const plans=selected.missing?selected.plans??reclaimPlans(g,r):[]
    const make=plans.length?'':selected.reason?'<span class="blocked">'+esc(selected.reason)+'</span>':button('make:'+key,'Make','craft','primary')
    const count=maxBatch(g,r)
    const track=r.custom?'':trackControls(g,'recipe',key)
    const batch=count?button('batch:'+key,'Make '+count+' batches · '+(count*r.n)+' total','craft'):''
    const machine=sewAtTable(r)
    const station=machine?'Sewing table or workbench':'Workbench'
    const elsewhere=machine?'Use a home sewing table, a tailor’s shop or a workbench.':'Find a workbench in a workshop or garage.'
    const bench=r.bench?'<p class="note">'+(selected.needsBench?elsewhere:station+' in reach')+'</p>':''
    const place=it.place&&g.bag[it.id]?button('use:'+it.id,'Place','camp'):''
    const note=(r.edition||(r.trade?trades[r.trade][0]:r.skill==='cook'?r.fire?hob?stove:'Fireside':'No fire needed':sewingPatterns[r.id]?r.bench?'Machine sewing':'Sew by hand':it.group))+(made?'  /  Made '+made+' across recipes':'')
    info='<aside class="itemInfo craftDetail"><div class="craftHeading">'+stamp(it.id,it.icon)+
      '<div><small>'+esc(note)+'</small><h3>'+title+'</h3></div></div>'+
      '<p class="note">'+esc(it.note)+'</p>'+benefitLine(it)+
      Object.entries(r.cost).map(([id,n])=>requirement(g,id,n)).join('')+fire+
      bench+offerSalvage(app,plans)+'<div class="actions">'+make+batch+place+track+(r.trade?button('openTrades','Gather and study','book'):'')+'</div></aside>'
  }
  const empty=app.recipeSearch?'<p class="note">No matches here. Try All or clear the search.</p>':
    group==='Sewing'?'<p class="note">Nothing here yet. See All for other sewing projects.</p>':
    menu?'<p class="note">No dishes here yet. Try All dishes or check your ingredients.</p>':
    group==='Salvage'?'<p class="note">No more recipes can use the objects in your pack. Look for salvage in Find items.</p>':
    '<p class="note">Nothing ready yet. Open All to see the ingredients you still need.</p>'
  const search='<input id="recipeSearch" type="text" maxlength="60" aria-label="Search dishes, items and ingredients" placeholder="Search by item or ingredient" value="'+esc(app.recipeSearch)+'">'
  const parent=app.recipeHistory?.at(-1)
  const back=parent?button('recipeBack','Back to '+parent.label,'back'):''
  return '<div class="tabs">'+tabs+'</div><div class="columns recipes"><div>'+search+(menu?recipeControls(menu,group):'')+'<section class="list">'+(left||empty)+'</section></div>'+
    info+'</div><div class="actions">'+back+(g.shopping?.length?button('findGoods:planning','Shopping list','star'):'')+button('pack','Backpack','pack')+'</div>'
}
