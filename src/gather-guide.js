import {dist2,HALF,SIZE,tile} from './geo.js'
import {relativePlace} from './map-bearing.js'
import {departure,markSurvey,rememberTrip} from './map-return.js'
import {applyRoute} from './itinerary.js'
import {fieldWalk} from './ground-walk.js'
import {activePick,currentPick,endGatherWalk,fieldNeeds,gatheringHere,gatherWalk,pickName} from './gather-walk.js'
import {button,esc,icon} from './icons.js'
import {items} from './items.js'
import {phrase} from './message-format.js'
import {keyName} from './key-bindings.js'
import {deposits} from './trade-goods.js'
import {pickedToday,pickMinutes} from './wild-signs.js'

const enabled=g=>g.mode!=='horde'&&!g.benchmark&&!g.dead
const named=goods=>Object.entries(goods).map(([id,n])=>items[id].name+' × '+n).join(' · ')
const walkButton=(key,label,image='path',extra='')=>button('gatherWalk:'+key,label,image,extra)

// Inventory and the Journal offer the walk. A route search only happens
// when the player requests it or confirms a pick in the open plan.
export function fieldLink(g,id){
  if(!enabled(g)||id&&!deposits.includes(id))return ''
  const need=fieldNeeds(g)
  if(!id&&!Object.keys(need).length)return ''
  const single=id&&!need[id]
  const label=single?phrase('gather.find','Find a gathering spot'):phrase('gather.plan','Plan gathering walk')
  return '<button class="invButton gold" data-do="gatherWalk:'+(single?id:'list')+'">'+icon('path',16)+' '+esc(label)+'</button>'
}

// A north-up sketch of the actual dry walk, with the otherwise invisible
// square edges in dashed ink. Numbers have equivalent bearings in the list.
function sketch(g,plan){
  if(!plan.metres)return ''
  const points=plan.legs.flatMap(l=>l.path.p)
  const bounds=[0,1].map(i=>{
    const values=points.map(p=>p[i]),min=Math.min(...values),max=Math.max(...values)
    return {middle:(min+max)/2,span:Math.max(10,max-min)}
  })
  const scale=Math.min(216/bounds[0].span,94/bounds[1].span)
  const pos=(i,x)=>Math.round((i?75:133)+(x-bounds[i].middle)*scale)
  const at=p=>[pos(0,p[0]),pos(1,p[1])]
  let edges=''
  for(const i of [0,1]){
    const n=tile(bounds[i].middle)
    for(let k=n-2;k<=n+1;k++){
      const line=pos(i,k*SIZE+HALF)
      if(line>0&&line<(i?150:288))edges+=i?'M0 '+line+'H288':'M'+line+' 0V150'
    }
  }
  const path=plan.legs.map((l,i)=>'<polyline points="'+l.path.p.map(at).join(' ')+
    '" stroke="'+(i?'#577678':'#125353')+'" stroke-width="'+(i?3:5)+'" stroke-linejoin="round" fill="none"/>').join('')
  const here=at(plan.origin),marks=[here,[270,20]]
  const pins=plan.legs.map(({path},i)=>{
    const p=at(path.p.at(-1))
    const options=[[0,0],[0,-20],[0,20],[-20,0],[20,0],[-15,15],[15,-15],[-15,-15],[15,15]]
    const label=options.map(([x,z])=>[x+p[0],z+p[1]]).find(q=>q[0]>=11&&q[0]<=277&&q[1]>=11&&q[1]<=139&&
      marks.every(m=>dist2(m,q)>=19**2))||p
    marks.push(label)
    return '<path d="M'+p+'L'+label+'" stroke="#873728" stroke-width="2"/><circle cx="'+p[0]+'" cy="'+p[1]+'" r="3" fill="#873728"/>'+
      '<g transform="translate('+label+')"><circle r="9" fill="#873728"/><text y="5" font-size="14" font-weight="bold" fill="#fff5d6" text-anchor="middle">'+(i+1)+'</text></g>'
  }).join('')
  return '<figure class="groundSketch"><svg viewBox="0 0 288 150" width="288" height="150" aria-hidden="true">'+
    '<path d="'+edges+'" stroke="#955324" stroke-width="1.5" stroke-dasharray="5 4"/>'+path+pins+
    '<path d="M0-10 8 8 0 5-8 8Z" transform="translate('+here+') rotate('+g.camYaw*180/Math.PI+')" fill="#ffb84c" stroke="#253d40" stroke-width="2"/>'+
    '<path d="M262 22l7-15 7 15-7-4zM265 38V27l8 11V27" stroke="#143f3d" stroke-width="1.8" fill="none"/>'+
    '</svg><figcaption>'+esc(phrase('gather.sketch','Dashed lines mark the 128 m squares. Pick once in each.'))+'</figcaption></figure>'
}

function trip(g,plan){
  const {legs,slots,limit,load,capacity,goods,need,metres,token}=plan
  const first=legs[0]
  const left={}
  for(const [id,n] of Object.entries(need))if(n>(goods[id]||0))left[id]=n-(goods[id]||0)
  const outstanding={...need}
  const rows=legs.map(l=>{
    const bearing=relativePlace(l.path.p[0],l.path.p.at(-1))
    const bend=l.path.metres-Math.sqrt(dist2(l.path.p[0],l.path.p.at(-1)))>2?
      phrase('gather.bend',' · {m} m along the trail',{m:Math.round(l.path.metres)}):''
    outstanding[l.id]-=l.amount
    const extra=outstanding[l.id]<0?phrase('gather.spare',' · {n} spare',{n:-outstanding[l.id]}):''
    return '<li><div><b>'+esc(pickName(l))+'</b><small>'+esc(bearing+bend+extra)+'</small></div></li>'
  }).join('')
  const pick=first.path.metres?walkButton('lead-'+token,phrase('gather.lead','Guide me to the first stop'),'pin','primary'):
    walkButton('take-'+token,phrase('gather.take','Gather {item} · {minutes} min',{item:pickName(first),minutes:pickMinutes}),'tree','primary')
  const other=Object.keys(left).length?'<p>'+esc(phrase('gather.missing','Still needed after this walk · {items}',{items:named(left)}))+'</p>':''
  const food=plan.loss?'<p role="status">'+esc(phrase('gather.spoil','May spoil before the last pick · {items}',{items:named(plan.loss)}))+'</p>':''
  const marker=g.marker&&first.path.metres?' Your current waypoint moves to Return trips.':''
  const tip=first.path.metres?phrase('gather.arrive','Walk to the striped stake. Open {key} → Trades to gather. Only the pin survives a reload.',{key:keyName('journal')}):
    phrase('gather.manual','Gathering uses your daily pick here.')
  const walk=metres?Math.round(metres)+' m · ':''
  return '<ol>'+rows+'</ol><p class="fieldTotals"><span>'+walk+(legs.length*pickMinutes)+' min gathering</span><span>'+
    slots+' / '+limit+' slots · '+load.toFixed(2)+' / '+capacity+' kg</span></p>'+other+food+pick+'<p>'+esc(tip+marker)+'</p>'+sketch(g,plan)
}

export function fieldPanel(g,plan,site){
  if(!enabled(g))return ''
  const active=activePick(g)
  const stop=active?walkButton('end','End gathering walk','x'):''
  if(!plan){
    if(active){
      const resume=gatheringHere(g)?walkButton('here','Check this stop'):walkButton(active.target,'Recheck walk')
      return '<article class="gatherGuide fieldWalk"><small>Gathering walk</small><p>'+esc(pickName(active))+
        '</p><div class="tools">'+resume+stop+'</div></article>'
    }
    const request=fieldNeeds(g)
    if(Object.keys(request).length)return '<article class="gatherGuide fieldWalk"><small>On your list</small><p>'+esc(named(request))+
      '</p>'+walkButton('list','Plan gathering walk','path','primary')+'</article>'
    if(!pickedToday(g,site.square))return ''
    return '<article class="gatherGuide fieldWalk"><strong>Find a fresh square</strong><div class="tools">'+
      deposits.map(id=>walkButton(id,items[id].name)).join('')+'</div></article>'
  }
  const entry=plan.target==='list'?'Shopping list':items[plan.target].name
  const status=plan.status?'<p role="status">'+esc(plan.status)+'</p>':''
  const finished=!plan.reason&&!plan.legs.length&&!plan.pending
  const empty=plan.reason||(!finished?'':plan.target==='list'?'No field materials left to gather.':'Pick complete.')
  const result=plan.legs.length?trip(g,plan):empty?'<p>'+esc(empty)+'</p>':''
  const again=finished?'':walkButton(plan.target,'Recheck walk','rotate')
  const list=g.shopping?.length?button('findGoods:planning','Shopping list','star',finished?'primary':''):''
  return '<article class="gatherGuide fieldWalk" tabindex="-1" aria-label="Gathering walk"><small>'+esc(entry)+'</small>'+
    '<h3>Gathering walk</h3>'+status+result+'<div class="tools">'+again+list+(stop||walkButton('close','Close walk','back'))+'</div></article>'
}

// Keep the remaining sketch only while this particular pin or pending
// receipt is live. It never enters a marker, render object or save.
const walks=new WeakMap()
let serial=0
function preview(g,target,status,first,previous){
  return {...gatherWalk(g,target,first,previous),status,token:++serial}
}

export function gatherAtHand(g){
  const here=gatheringHere(g)
  if(here)return {group:'Trades',gather:preview(g,here.target,undefined,here.id,walks.get(here))}
}

export function beginGatherWalk(g,plan){
  const first=currentPick(g,plan)
  if(!first?.path.metres)return false
  const path=fieldWalk(g,first.path.p,'gather')
  if(!path)return false
  const {id,square,amount}=first
  const pick={id,square,amount,target:plan.target,day:g.day,y:first.path.y,label:pickName(first),shoulder:g.shoulder<0?-1:1}
  walks.set(pick,plan)
  markSurvey(g,path.p.at(-1),pick.label)
  applyRoute(g,{...path,pick})
  rememberTrip(g,pick.label,departure(g))
  return true
}

function collected(g,target,step,previous){
  const status=phrase('gather.took','Gathered {item}',{item:pickName(step)})
  return target==='list'?preview(g,target,status,undefined,previous):{target,legs:[],status}
}

// Repaint this page once, when the ordinary host frame has both the
// square and the expected pack change. A rejected or unrelated update
// leaves Recheck available and never authorises a second action.
export function receiveGathering(app){
  if(app.panelId!=='journal'||app.group!=='Trades'||!app.online?.dedicated)return false
  const plan=app.data?.gather,step=plan?.pending,g=app.game
  if(!step||!g||!enabled(g)||g.day<step.day||g.day>step.day+1||
    !pickedToday(g,step.square)||g.bag[step.id]!==step.held+step.amount)return false
  if(g.routePlan?.pick?.square===step.square)endGatherWalk(g)
  app.data={...app.data,gather:collected(g,plan.target,step,walks.get(step))}
  return true
}

export function gatheringAction(app,key,render,take,menuAction){
  const g=app.game,guide=app.panelId==='supplies'
  if(!g||!enabled(g)||!guide&&(app.panelId!=='journal'||app.group!=='Trades'))return
  const set=plan=>{
    if(guide){
      app.close()
      app.show('journal',{group:'Trades',gather:plan})
    }else{
      app.data={...app.data,gather:plan}
      render(app)
    }
    const page=globalThis.document?.querySelector('.journalPage')
    if(!page)return
    page.scrollTop=0
    page.querySelector(plan?'.fieldWalk':'[data-do^="gatherWalk:"],button')?.focus({preventScroll:true})
  }
  if(key==='list'||deposits.includes(key))return set(preview(g,key))
  if(!guide&&key==='here')return set(gatherAtHand(g)?.gather)
  if(!guide&&key==='end'&&activePick(g)){
    endGatherWalk(g)
    return set(null)
  }
  const plan=app.data?.gather
  if(guide||!plan)return
  if(key==='close')return set(null)
  const {token,target}=plan
  const changed=()=>set(preview(g,target,'The pick changed. Check the walk again.'))
  if(key==='lead-'+token){
    if(!beginGatherWalk(g,plan))return changed()
    app.show('map')
    return
  }
  if(key!=='take-'+token)return
  const first=currentPick(g,plan)
  if(!first||first.path.metres)return changed()
  if(app.online?.dedicated){
    // No private pack prediction or speculative skill gain. The ordinary
    // host action recomputes every yield from the actor's current square.
    const {id,square,amount}=first
    const pending={id,square,amount,day:g.day,held:g.bag[id]||0}
    if(!app.online.command(menuAction('trade',id)))
      return set(preview(g,target,'Could not send this pick. Check the connection and try again.'))
    walks.set(pending,plan)
    return set({target,legs:[],pending,status:'Waiting for the host. Recheck if the pick does not arrive.'})
  }
  if(!take(g,first.id))return g.dead?undefined:changed()
  app.save()
  return set(collected(g,target,first,plan))
}
