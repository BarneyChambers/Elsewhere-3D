import {add,dist,dot,heading,readableDistance,sub,TAU,unit} from '../geo.js'
import {esc} from '../icons.js'
import {phrase} from '../message-format.js'
import {bearings,prints} from './prints.js'

// Small single-ink woodcuts. The cancellation bars and numeral are part
// of the journal, never a source of instructions for colour-only readers.
const pictures={
  pear:'M28 21q-4 5-5 10c-14 14 2 20 8 16 6 3 12-1 13-6-6 0-7-6-3-9l-4-9q-3-6-9-2Zm3-2 4-7m-3 5q-9 2-11-5 9-2 11 5Zm-6 19-2 4',
  falls:'M11 23h15v15M39 28h12M29 20v13q0 8-5 9m9-20v11q0 6 5 8m-1-17v10m-23 7q4-4 8 0m17 1q3-5 7-2M16 46h30',
  peak:'M10 39l11-14 7 9 9-18 15 23H10m7-10 5 1 3-1m7-3 4 2 3-4 4 2M17 45h22m4 0h3M23 19a3 3 0 1 0-6 0',
  mill:'M18 44h28m-22 0 3-16h10l3 16M20 16l23 23m-23 0 23-23m-20 3-4 4 7 6m10-8 4 4 5-5M11 40h7',
  bell:'M15 38q6-4 6-12a10 10 0 0 1 20 0q0 8 6 12H15m13 3a3 3 0 0 0 6 0m-3-28v3M22 33h18M15 22l-3 4m35-4 3 4',
  beacon:'M12 44h38M25 44l3-22h7l3 22M26 22h11m-9 0v-5h7v5m-9-5 5-5 6 5M14 22l9-2m18 0 8 2m-23 9 9-4m-10 12 12-5',
  ship:'M12 33h39l-7 8H19Zm20-20v20m-4-15L16 29h12Zm8-1 10 12H36ZM17 46q4-4 8 0t8 0 8 0',
  rail:'M20 34v-9q0-9 11-9t11 9v9l-4 4H24Zm4-10h14m-7 0v-6m-5 20-6 7m16-7 6 7m-19-2h16M25 31h2m8 0h2',
  pine:'M20 41l6-10h-4l6-10h-3l6-10 7 10h-3l6 10h-4l6 10H20m11 0v7M13 36l7-12m22 0 7 12M16 45h6m18 0h5',
  sun:'M11 36q7-6 20 0t20 0m-29-4a10 10 0 1 1 19 2M31 11v5m-13 1 4 4m23-4-4 4m-29 7h5m28 0h5M15 42l6-2 19 5 6-2'
}

export function imprint(kind,number){
  const picture=pictures[kind==='pear'?'pear':prints[kind].motif]
  return `<svg class="boxPrint" aria-hidden="true" viewBox="0 0 82 62" fill="none" stroke="currentColor">
    <circle cx="31" cy="31" r="29" stroke-width="3" stroke-dasharray="1 2"/>
    <circle cx="31" cy="31" r="25" stroke-width="1.6"/>
    <path d="${picture}" stroke-width="2.15" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M46 22q6 5 17 0t18 0m-35 6q6 5 17 0t18 0m-35 6q6 5 17 0t18 0" stroke-width="1.5"/>
    <text x="65" y="48" font-size="12" stroke="none" fill="currentColor">${String(number).padStart(2,'0')}</text></svg>`
}

export function angle(a){
  const d=((Math.round(360*a/TAU)%360)+360)%360
  return String(d).padStart(3,'0')+'° '+bearings[Math.round(d/45)%8]
}
export const toward=(p,q)=>angle(heading(sub(q,p)))
export const distance=(p,q)=>readableDistance(dist(p,q))
export const relative=(p,q)=>dist(p,q)<1?phrase('box.here','Here'):toward(p,q)+' · '+distance(p,q)

export function reading(g,from,tin,track){
  const v=unit(sub(tin,from)),metres=dist(from,tin)
  const begin=Math.floor(metres/10)*10
  const label=toward(from,tin)+' · '+begin+'–'+(begin+10)+' m'
  if(!track)return esc(label)
  // A rounded direction on a short walk is useful. Provide the signed
  // cross-track error too, so drift is recoverable without an exact pin.
  const u=sub(g.p,from),cross=Math.round(dot(u,[-v[1],v[0]])),along=Math.round(dot(u,v))
  const side=cross<0?phrase('box.left','{n} m left',{n:-cross}):
    cross>0?phrase('box.right','{n} m right',{n:cross}):phrase('box.inline','On line')
  const progress=along<0?phrase('box.behind','{n} m behind the sign',{n:-along}):phrase('box.along','{n} m along',{n:along})
  return esc(label)+'<br>'+esc(progress+' · '+side)
}

export function elevation(trace){
  const {profile,metres,up,down}=trace
  if(!metres)return ''
  const levels=profile.map(q=>q[1]),min=Math.min(...levels),range=Math.max(2,Math.max(...levels)-min)
  const line=profile.map(([d,y])=>[Math.round(300*d/metres),Math.round(23-21*(y-min)/range)]).join(' ')
  const label=phrase('box.elevation','Walk {n} m · climb {up} m · descend {down} m',
    {n:Math.round(metres),up:Math.round(up),down:Math.round(down)})
  return `<svg class="boxProfile" viewBox="0 0 300 26" aria-hidden="true" preserveAspectRatio="none">
    <path d="M0 26L${line}L300 26Z" fill="currentColor" opacity=".2"/>
    <polyline points="${line}" stroke="currentColor" stroke-width="2" fill="none"/></svg>
    <small>${esc(label)}</small>`
}

// North is up. For a single reading, framing uses the two signs, start
// and the printed range, never the location of the hidden case.
export function chart(g,job,trace){
  const {red,blue,tin,mask,origin}=job,camera=g.camYaw??g.yaw??0
  const points=[origin.p,red.p,blue.p]
  if(mask===3)points.push(tin.p)
  else if(mask){
    const from=mask===1?red.p:blue.p,r=Math.floor(dist(from,tin.p)/10)*10+10
    points.push(add(from,unit(sub(tin.p,from)),r))
  }
  const present=dist(g.p,origin.p)<=140
  if(present)points.push(g.p)
  if(trace)points.push(...trace.points)
  const axis=i=>points.map(p=>p[i]),x=axis(0),y=axis(1)
  const left=Math.min(...x),top=Math.min(...y),w=Math.max(...x)-left,h=Math.max(...y)-top
  const zoom=Math.min(295/Math.max(1,w),164/Math.max(1,h),5)
  const plot=p=>[Math.round(172+zoom*(p[0]-left-w/2)),Math.round(101+zoom*(p[1]-top-h/2))]
  const line=(p,q,style)=>`<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" ${style}/>`
  let grid=''
  const step=zoom>1.7?10:20,gap=zoom*step
  for(let j=plot(origin.p)[0]%gap;j<344;j+=gap)grid+=line([j,0],[j,218],'')
  for(let j=plot(origin.p)[1]%gap;j<218;j+=gap)grid+=line([0,j],[344,j],'')
  const ray=(p,ink)=>{
    const r=mask===3?dist(p,tin.p):Math.floor(dist(p,tin.p)/10)*10+10
    return line(plot(p),plot(add(p,unit(sub(tin.p,p)),r)),`stroke="${ink}" stroke-width="2" stroke-dasharray="5 3"`)
  }
  const [a,b]=plot(origin.p),[u,v]=plot(blue.p)
  const level=esc(phrase('box.camera','Facing {yaw}',{yaw:angle(camera)}))
  return `<div class="boxChart"><svg viewBox="0 0 344 218" aria-hidden="true">
    <g stroke="#e9f4dc" opacity=".13" stroke-width=".8">${grid}</g>
    <g fill="#f5efd1" font-size="12"><path d="M17 10l-5 14 5-4 5 4Z"/><text x="13" y="36">N</text>
    <path d="M14 202v4h${gap}v-4" fill="none" stroke="#f5efd1" stroke-width="2"/><text x="${gap+20}" y="210">${step} m</text></g>
    ${mask&1?ray(red.p,'#ff8d6d'):''}${mask&2?ray(blue.p,'#82cafa'):''}
    ${trace?`<polyline points="${trace.points.map(plot).join(' ')}" stroke="#75f2c9" stroke-width="3.4" fill="none" stroke-linejoin="round"/>`:''}
    <circle cx="${a}" cy="${b}" r="6" stroke="#fff5d6" stroke-width="2" stroke-dasharray="3 2" fill="none"/>
    <g stroke="#14242a" stroke-width="2">
    <path d="M-8 6L0-9L8 6Z" transform="translate(${plot(red.p)})" fill="#ff8d6d"/>
    <circle cx="${u}" cy="${v}" r="7.5" fill="#82cafa"/>
    ${mask===3?`<path d="M0-9L9 0 0 9-9 0Z" transform="translate(${plot(tin.p)})" fill="#f9d067"/>`:''}
    ${present?`<path d="M0-13L7 6 0 2-7 6Z" fill="#fff" transform="translate(${plot(g.p)}) rotate(${camera*360/TAU})"/>`:''}
    </g></svg>
    <small>${present?'↑ '+level:esc(phrase('box.far','Outside chart'))} · ${esc(phrase('box.startMark','Dotted ring = start'))}</small>
    ${trace?elevation(trace):''}</div>`
}
