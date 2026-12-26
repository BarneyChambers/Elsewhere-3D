import {bounds,dist2,width,water,rect} from './geo.js'
import {footprint} from './coach/plan.js'
import {pumpsIn} from './forecourt/stock.js'

// Use the loaded tiles and the same building footprints as the main map.
// No worker request, unseen containers or hidden stock are needed.
function neighbourhood(space,px,scale,cx,cy,legs){
  const roads=[],blocks=[],lakes=[],hardware=[],seen=new Set()
  const near=(b,r)=>b[0]-cx<=120/scale+r&&cx-b[2]<=120/scale+r&&b[1]-cy<=74/scale+r&&cy-b[3]<=74/scale+r
  const trace=p=>'M'+p.map(px).join(' ')
  // Keep a tiny forecourt identifiable even when the street and buildings
  // lie beyond this sketch. Both pumps share the same service stock.
  for(const {road} of legs){
    if(road.job==='counter'){
      const station=road.id.slice(0,road.id.indexOf('/pump/'))
      for(const d of space.sectors.values())for(const f of pumpsIn(d)){
        if(f.station!==station)continue
        hardware.push('<path fill="#744e30" stroke="#e7ac65" d="'+trace(rect(f.p,f.u,.94,2.2))+'Z"/>')
      }
    }else{
      const v=space.decks.get(road.id)?.v
      if(!v?.u)continue
      const {w,d}=footprint(v)
      hardware.push('<path fill="#374e58" stroke="#a9c3c1" d="'+trace(rect(v.p,v.u,w,d))+'Z"/>')
    }
  }
  for(const d of space.sectors.values()){
    for(const f of d.features){
      if(f.box&&!near(f.box,13)||!f.p?.length||f.p.length>500||seen.has(f.id??f))continue
      const t=f.tags
      const road=f.kind==='line'&&t.highway&&!f.transit
      if(!road&&(f.kind!=='area'||(!t.building&&!water(t))))continue
      if(!f.box&&!near(bounds(f.p),13))continue
      seen.add(f.id??f)
      if(road){
        roads.push('<path d="'+trace(f.p)+'" stroke-width="'+Math.max(1,Math.round(width(t)*scale))+'"/>')
      }else{
        const holes=(f.holes||[]).map(p=>trace(p)+'Z').join('')
        const path='<path d="'+trace(f.p)+'Z'+holes+'"/>'
        if(t.building)blocks.push(path)
        else lakes.push(path)
      }
      if(seen.size>=160)break
    }
    if(seen.size>=160)break
  }
  return '<g fill="#194860" fill-rule="evenodd">'+lakes.join('')+
    '</g><g fill="none" stroke="#224354" stroke-linecap="round" stroke-linejoin="round">'+roads.join('')+
    '</g><g fill="#354542" stroke="#797457" stroke-width=".7" fill-rule="evenodd">'+blocks.join('')+'</g>'+hardware.join('')
}
const ink=['#ffce76','#7ad9cb','#cbbbf9']
// Number callouts slide away from one another when the final leg comes
// back to the original boot. Keep the actual endpoints on the line.
function label(q,colour,i,occupied){
  const [x,y]=q
  let mark=q
  for(const offset of [[0,0],[20,0],[-20,0],[0,-21],[0,21],[22,15],[-22,-15],[25,-18],[-25,18]]){
    const spot=[x+offset[0],y+offset[1]]
    if(spot[0]<12||spot[0]>228||spot[1]<12||spot[1]>136||occupied.some(p=>dist2(p,spot)<p[2]**2))continue
    mark=spot
    break
  }
  const [a,b]=mark
  occupied.push([a,b,21])
  return '<path d="M'+x+' '+y+'L'+a+' '+b+'" stroke="'+colour+'" stroke-width="1.6"/>'+
    '<g transform="translate('+a+' '+b+')"><circle r="10" fill="'+colour+'" stroke="#0b2430"/>'+
    '<text y="5" text-anchor="middle" fill="#112433">'+i+'</text></g>'
}
export function roadSketch(g,{origin,legs}){
  if(!legs.some(l=>l.metres))return ''
  const [x,y,r,b]=bounds(legs.flatMap(l=>l.p)),cx=(r+x)/2,cy=(y+b)/2
  const scale=Math.min(13,180/Math.max(1,r-x),108/Math.max(1,b-y))
  const px=p=>[120+scale*(p[0]-cx),74+scale*(p[1]-cy)].map(Math.round)
  const start=px(origin),occupied=[[...start,16],[14,21,26]]
  const lines=legs.map((l,i)=>'<polyline points="'+l.p.map(px).join(' ')+'" fill="none" stroke="'+
    ink[i]+'" stroke-width="3" stroke-linejoin="round" '+(i?'stroke-dasharray="5 3"':'')+'/>')
  const dots=legs.map((l,i)=>label(px(l.p.at(-1)),ink[i],i+1,occupied))
  const bar=[50,20,10,5,2,1].find(n=>n*scale<=53)||1
  return '<svg class="rescueMap" aria-hidden="true" viewBox="0 0 240 148">'+neighbourhood(g.space,px,scale,cx,cy,legs)+
    '<path d="M14 28V8l-5 7m5-7 5 7" fill="none" stroke="#cbdfdc" stroke-width="2"/>'+
    '<text x="9" y="43" fill="#cbdfdc">N</text><path d="M9 133v4h'+Math.round(scale*bar)+'v-4" fill="none" stroke="#ece8cf" stroke-width="2"/>'+
    '<text x="9" y="129" fill="#ece8cf">'+bar+' m</text>'+lines.join('')+dots.join('')+
    '<circle cx="'+start[0]+'" cy="'+start[1]+'" r="5" fill="#fff" stroke="#0b2934" stroke-width="2"/></svg>'
}
