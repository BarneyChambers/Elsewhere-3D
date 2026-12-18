import {esc} from './icons.js'
import {bounds} from './geo.js'

// The network diagram and line strips are different projections of one
// ordered set of stops. A crossing is a transfer only if the ID is shared.
export function metroMap({stations,lines},id){
  const byId=new Map(stations.map(s=>[s.id,s]))
  const here=byId.get(id)
  if(!here)return ''
  const [w,n,e,s]=bounds(stations.map(stop=>stop.centre))
  const k=Math.min(720/Math.max(e-w,1),420/Math.max(s-n,1))
  const point=stop=>[380+(stop.centre[0]-(e+w)/2)*k,230+(stop.centre[1]-(n+s)/2)*k].map(Math.round)
  const selected=new Set(here.lines),route=l=>selected.has(l.id)
  const ordered=lines.slice().sort((a,b)=>Number(route(a))-Number(route(b)))
  const tracks=ordered.map(line=>{
    const path=line.stops.map(key=>point(byId.get(key)).join(','))
    if(line.loop)path.push(path[0])
    return '<polyline points="'+path.join(' ')+'" fill="none" stroke="'+esc(line.colour)+
      '" stroke-width="'+(route(line)?5:2.5)+'" opacity="'+(route(line)?1:.39)+'"/>'
  }).join('')
  const markers=stations.map(stop=>{
    const [x,y]=point(stop),transfer=stop.lines.length>1,local=stop.lines.some(l=>selected.has(l))
    return '<circle cx="'+x+'" cy="'+y+'" r="'+(transfer?3.8:2.1)+'" fill="#fff6df" stroke="#182324" stroke-width="'+
      (transfer?2:1)+'" opacity="'+(local?1:.58)+'"><title>'+esc(stop.name)+'</title></circle>'
  }).join('')
  const [x,y]=point(here)
  const sheet='<svg role="img" aria-label="Metro lines and interchanges" viewBox="0 0 760 460" width="100%" style="background:#efe9d8;border-radius:6px">'+
    tracks+markers+'<circle cx="'+x+'" cy="'+y+'" r="10" fill="#f6cf55" stroke="#14272f" stroke-width="4"/>'+
    '<text x="'+x+'" y="'+(y<45?y+32:y-17)+'" fill="#182324" stroke="#efe9d8" stroke-width="5" paint-order="stroke" font-weight="bold" text-anchor="'+
    (x<130?'start':x>630?'end':'middle')+'" font-size="18">'+esc(here.name)+'</text></svg>'
  const strip=ordered.reverse().map(l=>{
    const stops=l.stops.map(key=>{
      const station=byId.get(key),changes=station.lines.filter(line=>line!==l.id).map(id=>lines.find(q=>q.id===id)?.ref)
      const text=esc(station.name)+(changes.length?' <small>↔ '+esc(changes.join(' · '))+'</small>':'')
      return key===id?'<strong style="color:#ffce62">● '+text+'</strong>':text
    })
    return '<details class="metro-line" '+(route(l)?'open':'')+'><summary style="cursor:pointer;border-left:5px solid '+esc(l.colour)+';padding:.4em .7em">'+
      esc(l.ref)+' · '+esc(l.name)+(l.loop?'  ↻':'')+'</summary><p style="line-height:1.7;padding-left:1em">'+stops.join(' — ')+'</p></details>'
  }).join('')
  return '<p class="note">Service suspended · Follow the line colours on foot. The gold circle marks this station. Larger circles are interchanges.</p>'+
    sheet+strip
}
