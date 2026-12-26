import {esc,icon} from '../icons.js'
import {stamp} from '../inventory-art.js'
import {items,recipeFor} from '../items.js'
import {craftPlan,craftStock} from '../craft-plan.js'
import {dist} from '../geo.js'
import {keepsFor} from '../food/cookbook.js'
import {poweredFloor} from '../room-power.js'
import {transferPlan} from '../transfer-plan.js'
import {withinReach} from '../vicinity.js'
import {phrase} from '../message-format.js'
import {bakerNote} from './ticket.js'
import {pantry} from './pantry.js'
import {breakfast,trayStatus,covered,stale} from './stock.js'

const bearings=['N','NE','E','SE','S','SW','W','NW']
function station(p,q,name){
  if(!q)return ''
  const direction=Math.round(Math.atan2(q[0]-p[0],p[1]-q[1])*4/Math.PI)
  return phrase('baker.station','{name} {metres} m {bearing}',{
    name,metres:dist(p,q).toFixed(1),bearing:bearings[(direction+8)%8]
  })
}

function service(g,f){
  const room=g.room,plan=room?.workplace?.bakehouse
  if(!plan||!f||f.room!==room.id)return
  if(plan.drawer===f.id||['shelf','displayCase','bench','fridge'].includes(f.fitting))return plan
}

// This is just a cross-link. It can't move, make or reserve anything.
// Re-resolve the exact live source after a delayed click or a server frame.
export function breakfastLink(g,f,id){
  return !!(service(g,f)&&breakfast(g.room).includes(id)&&Object.hasOwn(g.cache,f.id)&&
    withinReach(g,f,g.room)&&g.space.nearby(g.p,'containers',3.1,g.room).some(c=>c.id===f.id))
}

function lasts(g,plan,id){
  const value=g.storedExpiry?.[plan.drawer]?.[id]
  const first=Array.isArray(value)?value.find(([t])=>t>g.clock)?.[0]:value
  return first>g.clock?phrase('baker.keeps','Use within {time}',{time:keepsFor(first-g.clock)}):phrase('baker.set','Set out')
}

function title(state){
  if(state&covered)return phrase('baker.check','Check the bread box')
  if((state&7)===7)return phrase('baker.ready','Tray ready to pack')
  const n=(state&1)+((state>>1)&1)+((state>>2)&1)
  return phrase('baker.progress','Morning tray · {n} / 3',{n})
}

function directionLine(g,plan){
  const oven=station(g.p,plan.oven,phrase('baker.oven','Deck oven'))
  const hob=station(g.p,plan.hob,phrase('baker.hob','Hob'))
  const power=poweredFloor(g,g.room.id)?'':phrase('baker.battery','Power off · Connect a battery station')
  const tap=station(g.p,plan.tap,phrase('baker.tap','Sink'))
  const fridge=station(g.p,plan.fridge,phrase('baker.fridge','Fridge'))
  const other=oven||hob?'':phrase('baker.outside','Use a lit fire outside for hot recipes')
  return [oven,hob,other,power,tap,fridge].filter(Boolean).join('  ·  ')
}

const quantity=list=>Object.entries(list).map(([k,n])=>items[k].name+' × '+n).join(', ')
function provisionHint(g,state){
  const detected=pantry(g,state)
  if(!detected)return ''
  const {places,conflicts}=detected
  const shared=Object.keys(conflicts).length?'<p class="bakeStorage">'+
    esc(phrase('baker.shared','For all three, bring extra {list}.',{list:quantity(conflicts)}))+'</p>':''
  if(!places.length)return shared
  const rows=places.map(({f,list})=>{
    const name=f.fitting==='shelf'?phrase('baker.counter','Service counter'):f.name
    return '<li><b dir="auto">'+esc(station(g.p,f.p,name))+'</b> '+esc(quantity(list))+'</li>'
  }).join('')
  return shared+'<div class="bakeShelf"><b>'+esc(phrase('baker.seen','Seen on this floor'))+'</b><ul>'+rows+'</ul></div>'
}

function nextBatch(g,recipe){
  const missed=Object.keys(recipe.cost).filter(k=>craftStock(g,k)<recipe.cost[k]).map(k=>items[k].name)
  if(missed.length)return phrase('baker.short','Need {list}',{list:missed.join(', ')})
  const batch=craftPlan(g,recipe)
  if(batch.cold)return phrase('baker.heat','Move to heat')
  return batch.reason||phrase('baker.make','Ready to make')
}

function trayRow(g,f,plan,id,on,drawer){
  const recipe=recipeFor(id,g),name=items[id].name,n=g.bag[id]||0
  const status=on?lasts(g,plan,id):n?phrase('baker.pack','In pack × {n}',{n}):nextBatch(g,recipe)
  const view=phrase('baker.recipe','Recipe · makes {n}',{n:recipe.n})
  const label=phrase('baker.view','View the recipe for {name}',{name})
  let control=''
  if(drawer){
    const text=on?phrase('baker.placed','On tray'):phrase('baker.add','Set out 1')
    const move=!on&&n&&transferPlan(g,f,g.cache[f.id],id,true)
    if(move?.max)control='<button type="button" data-do="stow:'+id+'" aria-label="'+
      esc(phrase('baker.single','Set out one {name}',{name}))+'">'+esc(text)+'</button>'
    else control='<span>'+(on?icon('check',17):'')+esc(move?.reason||(on?text:phrase('baker.empty','Empty place')))+'</span>'
  }
  return '<div class="trayRow'+(on?' on':'')+'"><button type="button" class="trayRecipe" data-do="breakfast:'+id+
    '" aria-label="'+esc(label)+'">'+stamp(id,items[id].icon)+'<span><b>'+esc(name)+'</b><small>'+esc(view)+'</small></span></button>'+
    '<span>'+esc(status)+'</span>'+control+'</div>'
}

export function bakeReading(g,f){
  const plan=service(g,f)
  if(!plan)return ''
  const room=g.room,state=trayStatus(g,room),menu=breakfast(room)
  const drawer=plan.drawer===f.id
  const name=plan.drawer?title(state):phrase('baker.card','House recipes')
  const where=drawer?'':station(g.p,plan.p,phrase('baker.box','Bread box'))
  const summary=esc(name)+(where?' <small>'+esc(where)+'</small>':'')
  const start=drawer?'<section class="bakeCard"><h3 aria-live="polite">'+summary+'</h3>':
    '<details class="bakeCard"><summary>'+summary+'</summary>'
  const message=drawer?(state&7)===7?phrase('baker.done','Take the three portions below for the road. The tray clears as you go.'):
    phrase('baker.fill','Set out a loaf, a bite and a drink. Tap any recipe to plan a batch.'):
    plan.drawer?phrase('baker.find','Find three plates in the brass frame. Set out one of each in the bread box.'):
    phrase('baker.guide','Choose a recipe to check the ingredients and plan a batch.')
  const rows=menu.map((id,i)=>trayRow(g,f,plan,id,state&1<<i,drawer)).join('')
  const left=state&stale?phrase('baker.stale','Spoiled food in the box. '):''
  const personal=g.coopWorld?phrase('baker.private','Private storage · '):''
  const temp=drawer?'<p class="bakeStorage">'+esc(left+personal+phrase('baker.room','Room temperature · Food spoils at the usual rate.'))+'</p>':''
  return start+'<p>'+esc(message)+'</p><div class="trayRows">'+rows+'</div>'+temp+provisionHint(g,state)+
    '<p class="bakeWay">'+esc(directionLine(g,plan))+'</p><p class="bakeNote" dir="auto">'+esc(bakerNote(room))+'</p>'+
    (drawer?'</section>':'</details>')
}

// Keep the full cooking catalogue and its ordinary recipe history. Each
// link is an existing recipe, including the city's cold drinks and snacks.
export function ovenStrip(g,group){
  const room=g.room,plan=room?.workplace?.bakehouse
  if(!plan||group!=='Cooking')return ''
  const status=trayStatus(g,room)
  const label=plan.drawer?title(status):phrase('baker.menu','House menu')
  const loc=station(g.p,plan.p,phrase('baker.store','Bread box'))
  const links=breakfast(room).map((id,i)=>'<button type="button" data-do="recipe:'+id+'" data-recipe-count="1">'+
    (status&1<<i?icon('check',16):'')+esc(items[id].name)+'</button>').join('')
  return '<div class="ovenStrip"><strong>'+esc(label)+(loc?'<small>'+esc(loc)+'</small>':'')+'</strong>'+links+'</div>'
}
