import {add,dist,dist2,facing,heading,roll,sub,TAU} from '../geo.js'
import {button,esc,identifier} from '../icons.js'
import {phrase} from '../message-format.js'
import {elevation,relative} from './chart.js'
import {prints} from './prints.js'
import {setTrail,traceTrail} from './route.js'
import {currentSheet,outside,sheetAt,spacing} from './sites.js'
import {pages} from './stories.js'

const revision=g=>g.trailBoxes?.revision||0
const allowed=g=>!g.trailBoxes?.job&&g.trailBoxes?.pages.length!==pages.length&&outside(g)
const recent=(g,scout)=>scout?.revision===revision(g)&&dist2(g.p,scout.p)<2**2

// Work only on request, never on each rendered frame. Evaluate loaded
// terrain, with a small buffer so the player can approach the edge of a
// sector from either side. A slip is still chosen at the point of arrival.
export function scoutLetters(g,wide=false){
  if(!allowed(g))return
  const book=g.trailBoxes?.pages||[],last=book.at(-1),s=g.space,options=[]
  const have=new Set(book.map(page=>page.kind)),here=currentSheet(g).sheet
  const offset=last?heading(sub(g.p,last.origin.p)):roll(g.seedInt)*TAU
  const lead={revision:revision(g),p:g.p.slice(),routes:[],wide}
  const steps=wide?34:18
  for(const r of wide?[43,72,92,112,138,152,165,180]:[38,76,116,144,170]){
    for(let n=0;n<steps;n++){
      const delta=(n+(wide?.36:0))*TAU/steps,u=facing(offset+delta),p=add(g.p,u,r)
      if(!s.get(p)||book.some(v=>dist2(v.origin.p,p)<(spacing+3)**2))continue
      const y=s.ground(p,g.y)
      const climb=Math.abs(y-g.y)
      if(!Number.isFinite(y)||climb>r*.77||s.water(p,y)||s.room(p,y)||s.metro?.(p,y)||s.solid(p,y,.58,1.8))continue
      const {sheet,landmark}=sheetAt(g,p,y)
      if(!sheet||sheet.key===here?.key)continue
      const weight=(have.has(sheet.kind)?0:108)+(landmark?76:0)+Math.cos(delta)*34-r-climb*(wide?2:.2)
      options.push({sheet,weight})
    }
  }
  options.sort((a,b)=>b.weight-a.weight)
  const tried=[]
  let starts=0
  for(const {sheet} of options){
    if(lead.routes.some(r=>r.sheet.key===sheet.key||dist(r.sheet.origin.p,sheet.origin.p)<66))continue
    if(tried.length===(wide?9:6)||starts>=(wide?5:3))break
    if(tried.some(p=>dist2(p,sheet.origin.p)<32**2))continue
    tried.push(sheet.origin.p)
    const trace=traceTrail(g,sheet.origin,182,wide?1880:920)
    if(!trace)continue
    starts++
    // Avoid advertising an empty bank with no room for the two signs.
    if(!setTrail(g,sheet))continue
    lead.routes.push({sheet,trace})
    if(lead.routes.length===2)break
  }
  // An island edge can put every available start beyond today's loaded
  // chart. Offer a verified return leg to the last departure, labelled
  // explicitly as a way back, never as another stamp.
  if(!lead.routes.length&&last&&dist2(g.p,last.origin.p)>10**2){
    const trace=traceTrail(g,last.origin,176,1300)
    if(trace)lead.routes.push({sheet:last,trace,back:true})
  }
  if(!wide&&(!lead.routes.length||lead.routes[0].back)){
    const alternate=scoutLetters(g,true)
    if(alternate?.routes.length&&!alternate.routes[0].back)return alternate
  }
  return lead
}

export function scoutPanel(g,view){
  if(!allowed(g))return ''
  const scout=recent(g,view.scout)&&view.scout
  const label=phrase('box.scout','Scout nearby starts')
  if(!scout)return '<div class="boxScout">'+button('boxScout',label,'pin')+'</div>'
  if(!scout.routes.length)return '<div class="boxScout"><p role="status">'+
    esc(phrase('box.noScout','No clear route to another start on this chart. Walk farther into open ground and scout again.'))+'</p></div>'
  const rows=scout.routes.map(({sheet,trace,back},i)=>{
    const title=prints[sheet.kind].title
    const mark=back?phrase('box.returnStep','Map return walk'):phrase('box.lead','Map start · {name}',{name:title})
    return `<div class="boxLead"><b>${identifier(sheet.name)}</b>
      <small>${esc(relative(g.p,sheet.origin.p))}</small>
      ${elevation(trace)}${button('boxLead:'+scout.revision+'/'+i,mark,'pin')}</div>`
  })
  const message=scout.routes[0].back?phrase('box.walkBack','No new start in reach here. Return to your last start and scout again.'):
    phrase('box.choices','Walk to a suggested start and reopen Finds. A new slip uses the ground at your feet.')
  return `<div class="boxScout"><p role="status">${esc(message)}</p>
    <div class="boxLeads">${rows.join('')}</div></div>`
}

export function followLead(app,view,k){
  const g=app.game,scout=view.scout
  if(!allowed(g)||!recent(g,scout)||!/^(\d+)\/[01]$/.test(k))return
  const [id,i]=k.split('/')
  if(id!==String(revision(g)))return
  const route=scout.routes[i],site=route?.sheet.origin
  if(!site||!g.space.get(site.p)||!traceTrail(g,site,182,1880))return
  if(!route.back&&sheetAt(g,site.p,site.y).sheet?.key!==route.sheet.key)return
  g.marker=site.p.slice()
  g.route=g.directions=null
  app.show('map')
  return true
}
