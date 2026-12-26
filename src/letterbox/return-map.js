import {dist,dist2,readableDistance,TAU} from '../geo.js'
import {button,esc,identifier} from '../icons.js'
import {phrase} from '../message-format.js'
import {elevation,relative} from './chart.js'
import {hasReply} from './records.js'
import {traceTrail} from './route.js'
import {outside} from './sites.js'

const reach=180
const eligible=(g,site)=>outside(g)&&dist2(g.p,site.p)<reach**2&&dist2(g.p,site.p)>2**2&&g.space.get(site.p)

// This is a local walking aid. Revealing, folding or retracing a return
// must never change a stamp, a pin or the server's authoritative route.
export function traceReturn(g,view,key){
  const match=/^return\.(\d+)\.([0-8])$/.exec(key)
  if(!match||match[1]!==String(g.trailBoxes?.revision))return false
  const i=Number(match[2]),page=g.trailBoxes.pages[i]
  if(!page||!eligible(g,page.tin))return false
  const open=view.homeward?.key===key
  view.homeward=open?null:{key,i,revision:g.trailBoxes.revision,trace:traceTrail(g,page.tin,reach,1800)}
  view.mapOpen=true
  view.boxFocus=key
  return true
}

// Fit one three-letter run at a time. Nearby tins remain upright even
// across a long flight between later letters. A requested walking trace
// zooms to the path instead of showing a hairline on a continental map.
function sketch(g,rows,leg){
  const trace=leg?.trace
  const pins=trace?rows.filter(r=>r.i===leg.i):rows
  const nearby=pins.some(r=>dist2(r.site.p,g.p)<230**2)
  const points=pins.map(r=>r.site.p)
  if(nearby)points.push(g.p)
  if(trace)points.push(...trace.points)
  const axis=i=>points.map(p=>p[i])
  const left=Math.min(...axis(0)),top=Math.min(...axis(1))
  const w=Math.max(...axis(0))-left,h=Math.max(...axis(1))-top
  const zoom=Math.min(278/Math.max(w,1),130/Math.max(h,1),4)
  const pos=p=>[Math.round(162+(p[0]-left-w/2)*zoom),Math.round(92+(p[1]-top-h/2)*zoom)]
  const size=10**Math.floor(Math.log10(72/zoom)),bar=([5,2,1].find(n=>n*size*zoom<=72)??1)*size
  const reserved=nearby?[pos(g.p)]:[]
  const dots=pins.map(({i,site,pending,reply})=>{
    const [x,y]=pos(site.p)
    let u=x,v=y
    // Two houses may be very close on a country-wide sheet. Keep the
    // index distinct and lead its label back to the plotted location.
    for(const offset of [-26,26,-52,52]){
      if(!reserved.some(a=>Math.hypot(u-a[0],v-a[1])<24))break
      u=x+(x<162?Math.abs(offset):-Math.abs(offset))
      v=Math.max(25,Math.min(153,y+Math.sign(offset)*15))
    }
    reserved.push([u,v])
    const ink=pending?'#ffd572':reply?'#82f2c0':'#f3efd9'
    const parcel=pending?'<path d="M-7-19h14v8H-7zm0 0 7 5 7-5" stroke="#fdd175" fill="#3b3530"/>':''
    return `<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${ink}"/>
      <g transform="translate(${u} ${v})"><circle r="10" fill="${ink}" stroke="#17282d" stroke-width="2"/>
      <text text-anchor="middle" y="4" fill="#142a27">${i+1}</text>${parcel}</g>`
  }).join('')
  const path=trace?trace.points:pins.map(r=>r.site.p)
  const route=trace?'stroke="#7ff5cc" stroke-width="3"':'stroke="#f8cf82" stroke-width="2" stroke-dasharray="4 5"'
  const arrow=nearby?`<path d="M0-15L6 4 0 0-6 4Z" stroke="#1a2628" stroke-width="2" fill="#fff"
      transform="translate(${pos(g.p)}) rotate(${(g.camYaw??g.yaw??0)*360/TAU})"/>`:''
  const span=pins.reduce((n,r,i)=>n+(i?dist(r.site.p,pins[i-1].site.p):0),0)
  const label=trace?phrase('box.returning','Return walk to tin {n}',{n:leg.i+1}):
    phrase('box.dashes','Dashes · {span} in straight lines',{span:readableDistance(span)})
  return `<div class="boxChart"><svg viewBox="0 0 324 183" aria-hidden="true">
    <path d="M15 7l-5 13 5-4 5 4Z" fill="#f6ebcd"/><text x="11" y="33" fill="#f6ebcd">N</text>
    <path d="M14 168v4h${zoom*bar}v-4" fill="none" stroke="#ffe3a3" stroke-width="2"/>
    <text x="${20+zoom*bar}" y="175" fill="#ffe3a3">${readableDistance(bar)}</text>
    <polyline points="${path.map(pos).join(' ')}" stroke-linejoin="round" fill="none" ${route}/>
    ${dots}${arrow}</svg><small>${esc(label)}</small>${trace?elevation(trace):''}</div>`
}

export function returnMap(g,index,view){
  const b=g.trailBoxes,first=index-index%3
  const rows=b.pages.slice(first,first+3).map((page,j)=>({
    i:first+j,site:page.tin,name:page.name,reply:page.reply,pending:hasReply(b,first+j)
  }))
  if(rows.length<2)return ''
  const leg=view.homeward?.revision===b.revision&&rows.some(r=>r.i===view.homeward.i)?view.homeward:null
  const list=rows.map(({i,site,name,pending,reply})=>{
    const state=pending?phrase('box.pending','Reply waiting'):reply?phrase('box.taken','Collected here'):null
    const key='return.'+b.revision+'.'+i
    const label=leg?.key===key?phrase('box.allTins','Show all tins'):phrase('box.walkBackTo','Trace return to {n}',{n:i+1})
    return `<li><b>${i+1}. ${identifier(name)}</b><small>${esc(relative(g.p,site.p))}${state?' · '+esc(state):''}</small>
      ${eligible(g,site)?button('boxWalk:'+key,label):''}</li>`
  }).join('')
  const tip=leg&&!leg.trace?phrase('box.noTrace','No clear walk from here. Try a different approach.'):
    phrase('box.indexTip','Trace nearby walks up to {n} m away. Bearings start at your feet.',{n:reach})
  const summary=phrase('box.returnMap','Return map · letters {n}–{m}',{n:first+1,m:first+rows.length})
  return `<details class="boxMap"${view.mapOpen?' open':''}><summary>${esc(summary)}</summary>
    <div class="boxSpread"><div>${sketch(g,rows,leg)}<small role="status">${esc(tip)}</small></div>
    <ol>${list}</ol></div></details>`
}
