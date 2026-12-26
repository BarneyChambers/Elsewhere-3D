import {items,recipesFor} from './items.js'
import {phrase} from './message-format.js'
import {esc,icon,button} from './icons.js'
import {stamp} from './inventory-art.js'
import {usedSlots} from './packing.js'
import {craftLimit,maxBatch} from './craft-plan.js'
import {recipeQuote,methodsFor,trainingQuote} from './recipe-quote.js'
import {keepsFor} from './food/cookbook.js'
import {garmentNote} from './garment-care.js'
import {trades} from './trade-goods.js'
import {sewAtTable} from './wardrobe/pattern-book.js'
import {assemblyPlan,componentOption,stepStatus} from './assembly.js'
import {planOrder,shoppingPlan} from './shopping.js'

const rounded=n=>String(Math.round(n*100)/100)
const batches=n=>n+(n===1?' batch':' batches')
const pieces=(r,n)=>Object.entries(r.cost).map(([id,q])=>items[id].name+' × '+n*q).join(' · ')
const label=r=>r.edition||r.variant||'Original recipe'
export const stationName=r=>r.bench?sewAtTable(r)?'Sewing table or bench':'Workbench':r.fire?'Heat':'By hand'

export function recipeChoice(app,r){
  const key=r.key??r.id,state=app.craftChoice
  return state?.key===key&&Number.isInteger(state.count)&&state.count>=1&&state.count<=craftLimit?
    state:{key,count:1,view:'recipe'}
}

export function recipeTabs(g,r,{count,view},maximum){
  const methods=recipesFor(g).filter(other=>other.id===r.id&&(g.mode!=='horde'||!other.trade))
  const tabs=[['recipe','Recipe']]
  if(!r.custom)tabs.push(['order','Work order'])
  if(methods.length>1)tabs.push(['methods','Other methods · '+(methods.length-1)])
  const nav=tabs.length===1?'':`<div class="recipeViews" role="group" aria-label="Recipe details">${tabs.map(([id,title])=>
    `<button data-do="recipeView:${id}" aria-pressed="${id===view}">${title}</button>`).join('')}</div>`
  const adjust=(code,word,face,off)=>`<button data-do="recipeSize:${code}" aria-label="${word}"${off?' disabled':''}>${face}</button>`
  return `<div class="recipeSizes" role="group" aria-label="Choose up to ${craftLimit} batches">
    ${adjust('less','One fewer batch','−',count===1)}
    <strong aria-live="polite">${batches(count)} · ${r.n*count} total</strong>
    ${adjust('more','One more batch','+',count===craftLimit)}
    ${maximum>1?adjust('max',esc(phrase('inventory.reviewMax','Review maximum of {count} batches',{count:maximum})),
      esc(phrase('inventory.maxBatch','Max {count}',{count:maximum})),count===maximum):''}
    ${count>1?adjust('one','Reset to one batch','Reset',false):''}
  </div>${nav}`
}

export function methodList(g,r,count){
  const methods=methodsFor(g,r.id,count).filter(row=>row.key!==(r.key??r.id))
  return `<p class="note">Compare ${batches(count)} of each recipe. Choose one to review the ingredients.</p>
    <div class="recipeRoutes recipeDetails">${methods.map(({key,r:other,reason,total})=>
      `<button data-do="recipe:${key}">${stamp(other.id)}<span>
        <strong>${esc(label(other))} · ${total} total</strong>
        <small>${esc(pieces(other,count))}</small>
        <small class="${reason?'':'canMake'}">${stationName(other)} · ${esc(reason||'Ready')}</small></span>${icon('arrow',15)}</button>`
    ).join('')}</div>`
}

export function alternativePart(g,plan,forecast,inCraft=false){
  const suggestion=componentOption(g,plan,forecast.shop)
  if(!suggestion)return ''
  const {r,n,saved}=suggestion
  const less=saved.map(([id,q])=>items[id].name+' × '+q).join(' · ')
  const code=(inCraft?'recipe:':'supplyRecipe:')+r.key
  return `<section class="recipeShortcut">
    <strong>Use what you carry</strong>
    <p>Make ${esc(items[r.id].name)} × ${r.n*n} with ${esc(pieces(r,n))}. Collect less · ${esc(less)}.</p>
    <button class="invButton" data-do="${code}" data-recipe-count="${n}">${icon('arrow',16)} Review ${esc(label(r))}</button>
  </section>`
}

function massLine(g,{after,mass}){
  if(!after)return 'Batch weight change '+(mass>0?'+':'')+rounded(mass)+' kg'
  const before=usedSlots(g.bag,g.equip,g.testKit,g.loan,g.loanCount)
  return `Pack ${rounded(g.load)} → ${rounded(after.load)} / ${rounded(after.capacity)} kg · ${before} → ${after.slots} / ${after.limit} slots`
}

export function priceLine(g,quote){
  const {skill,r,reserved}=quote
  const change=skill.before===skill.after?'':' → '+skill.after
  const next=skill.remaining?skill.remaining+' XP to level '+(skill.after+1):'Highest level'
  const expires=items[r.id].perish
  const condition=g.garments?.[r.id]&&garmentNote(g,r.id)
  return `<div class="recipePrice">
    <div>${massLine(g,quote)}</div>
    ${expires?'<div>New portions keep '+keepsFor(expires)+' in your pack</div>':''}
    ${condition?'<div>Shared condition · '+esc(condition)+'</div>':''}
    ${reserved.length?'<div class="orange">Uses stock on your list · '+esc(reserved.join(' · '))+'</div>':''}
    <details><summary>${skill.label} +${rounded(skill.gain)} XP · Level ${skill.before}${change}</summary>
      <p>After making · ${next}. ${esc(skill.effect)}</p></details>
  </div>`
}

// Keep a stable focus identity and a separate price suffix. A refreshed
// maximum is always a new offer, even for the same product and method.
export function makeButton({r,count,token,total}){
  const key=r.key??r.id,cmd=count===1?'make':'batch'
  const title=count===1?'Make':'Make '+batches(count)+' · '+total+' total'
  return `<button type="button" class="button primary" data-do="${cmd}:${key}" data-craft-quote="${esc(token.slice(key.length))}">${icon('craft')}<span>${title}</span></button>`
}

export function maximumOffer(g,r,count,blocked,max=maxBatch(g,r)){
  if(!max||count===max)return ''
  const quote=recipeQuote(g,r,max)
  return `<details class="recipeMaximum"${blocked?' open':''}><summary>Maximum here · ${batches(max)} · ${quote.total} total</summary>
    <p>Uses ${esc(pieces(r,max))}</p>${priceLine(g,quote)}${makeButton(quote)}</details>`
}

function nameOf(step){
  return items[step.recipe.id].name
}

export function routeAdvice(g,plan,forecast){
  const {block,pending,route,complete,limited}=forecast
  if(!plan.steps.length)return ''
  if(complete){
    const peakSlots=Math.max(...route.map(s=>s.slots)),peakLoad=Math.max(...route.map(s=>s.load))
    const gains=new Map()
    for(const {step,n} of route){
      const {label,gain}=trainingQuote(g,step.recipe,n)
      gains.set(label,(gains.get(label)||0)+gain)
    }
    const skills=[...gains].map(([label,xp])=>label+' +'+rounded(xp)+' XP').join(' · ')
    const over=peakSlots>route[0].limit||peakLoad>route[0].capacity+.00001
    const ready=over?'Can finish without increasing overflow':route.length===1?'Ready here':'All '+route.length+' steps fit here'
    return `${ready}. Peak after crafting · ${peakSlots} / ${route[0].limit} slots · ${rounded(peakLoad)} kg. ${skills}.`
  }
  if(block){
    const {step,reason,after}=block
    const weight=reason==='Weight limit reached'&&after?' · '+Math.ceil((after.load-after.capacity-.00001)*100)/100+' kg over':''
    return 'Pack check · '+nameOf(step)+' · '+reason+weight+'. Check your backpack before continuing.'
  }
  if(pending){
    const r=pending.recipe
    const where=r.lesson&&!g.tradeskills?.known.includes(r.lesson)?'Study '+trades[r.lesson][0]+' in Journal → Trades':stationName(r)+' required'
    return nameOf(pending)+' · '+where+'.'
  }
  if(limited)return 'Large order · check space again after each step.'
  return plan.missing?'Collect the missing supplies to check the whole order.':'Check your supplies and reserved items.'
}

// Preserve the individual exchange sizes when making a big component or
// splitting one to keep a pocket free. Nothing in the preview commits a step.
export function orderLines(g,plan,forecast){
  if(forecast.complete)return forecast.route.map(({step,n,slots,limit,load})=>({
    ...step,count:n,note:`After · ${slots} / ${limit} slots · ${rounded(load)} kg`,ready:true
  }))
  return plan.steps.map(step=>{
    const {reason,size}=forecast.shop?stepStatus(g,step,forecast.shop):{reason:'Unavailable'}
    return {...step,size,note:reason||'Ready · '+batches(size),ready:!reason}
  })
}

export function orderView(g,r,count){
  const key=r.key??r.id,order=planOrder(g,key,count)
  const link=g.shopping?.length?button('findGoods:planning','Shopping list','star'):''
  if(!order)return '<p class="note">List full · remove a target to plan this recipe.</p>'+link
  const {token,rows,prior,row}=order
  const plan=shoppingPlan(g,rows),forecast=assemblyPlan(g,plan)
  const action=prior?'Update to ':'Pin '
  const pin=token?button('shopping:'+token,action+batches(count),'star','primary'):'<strong role="status">On your list · '+batches(count)+'</strong>'
  const jobs=rows.length-1
  const note=(row.expand?'Plan from scratch. ':'')+(jobs?'Includes '+jobs+' other '+(jobs===1?'target. ':'targets. '):'')
  const goods=[...plan.need.values()].sort((a,b)=>Number(!!b.left)-Number(!!a.left)).map(({id,held,wanted,left})=>
    `<button data-do="findGoods:${id}">${stamp(id)}<span>${esc(items[id].name)}<small>${left?'Find '+left:'Packed'}</small></span>
      <strong>${held} / ${wanted}</strong>${icon(left?'arrow':'check',16)}</button>`)
  const steps=orderLines(g,plan,forecast).map(({key:id,recipe,count:n,size,note,ready},i)=>{
    const other=recipe.variant||recipe.edition
    const title=esc(items[recipe.id].name)+' × '+recipe.n*n+(other?' · '+esc(other):'')
    const text=`${stamp(recipe.id)}<span><small>${i+1} · ${stationName(recipe)} · ${batches(n)}</small>${title}
      <small class="${ready?'canMake':''}">${esc(note)}</small></span>`
    return id===key?'<div>'+text+'</div>':`<button data-do="recipe:${id}" data-recipe-count="${size??Math.min(n,craftLimit)}">${text}${icon('arrow',16)}</button>`
  })
  return `<div class="recipeOrder"><p>${note}Pinning only updates the list. Make each step when ready.</p>
    <div class="actions">${pin}${link}</div>
    <p role="status">${esc(routeAdvice(g,plan,forecast))}</p>
    ${alternativePart(g,plan,forecast,true)}
    <div class="recipeDetails"><h4>Materials · carried / needed</h4><div class="recipeRoutes">${goods.join('')}</div>
    <h4>Make in order</h4><div class="recipeRoutes">${steps.join('')}</div></div></div>`
}
