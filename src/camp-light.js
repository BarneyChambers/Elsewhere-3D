import {dist2} from './geo.js'

export const lampRadius=24
export const fireRadius=8
export const lightRadius=type=>type==='lantern'?lampRadius:type==='fire'?fireRadius:0

// Coverage is a property of a placed object. A render budget, a household
// power cut or a hidden room must never switch it off. Light on one floor
// doesn't secure an upper storey or the platforms beneath the street.
export function activeRadius(b,clock,y){
  if(Math.abs(b.y-y)>1.5||b.type==='fire'&&!(b.until>clock))return 0
  return lightRadius(b.type)
}

// Project a teammate's camp onto the map, scene and placement preview
// without putting their objects into local saves or pickup prompts.
export function visibleCamp(g){
  const lights=g.coopWorld?.lights
  return lights?.length?g.structures.concat(lights):g.structures
}

function litBy(objects,clock,p,y){
  if(!objects?.length)return
  for(const b of objects){
    const radius=activeRadius(b,clock,y)
    if(radius&&dist2(p,b.p)<=radius*radius)return b
  }
}

export function coveringLight(g,p=g.p,y=g.y){
  if(g.mode!=='survival')return
  return litBy(g.structures,g.clock,p,y)??litBy(g.coopWorld?.lights,g.clock,p,y)
}

// Amber shows the footprint under consideration. Mint is already covered.
export function drawCoverage(c,x,y,r,preview=false){
  c.save()
  c.beginPath()
  c.arc(x,y,r,0,Math.PI*2)
  c.fillStyle=preview?'#ffba4b21':'#69ffcf1c'
  c.fill()
  if(preview)c.setLineDash([6,5])
  c.strokeStyle=preview?'#ffd686':'#95fadaab'
  c.lineWidth=1.75
  c.stroke()
  c.beginPath()
  c.arc(x,y,4,0,Math.PI*2)
  c.fillStyle=preview?'#ffcc71':'#a2ffda'
  c.fill()
  c.strokeStyle='#112827'
  c.stroke()
  c.restore()
}
