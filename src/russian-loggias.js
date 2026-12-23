import {at,roll,scale} from './geo.js'
import {T} from './surfaces.js'
import {cheekCap,loggiaSoffit} from './russian-reveals.js'

// Households enclose individual bays over time. The original concrete
// tray, back wall and living-room window stay in place on every floor.
const sheet=[0xbdb6a4,0x7d9fa1,0x647b7c,0x9b7661,0x93a097,0xb7c1bf,0x9caaa9]
const frames=[0xeceae1,0xd9d5c7,0xa69076,0x765643,0x454d4e]
const iron=0x414646

// The outer weather screen is clear and stands a metre in front of the
// breakable pane. Append it after all the real cuts get their mesh slots.
function glass(tile,p,u,y,w,h,colour){
  (tile.weatherGlass??=[]).push([p,u,y,w,h,colour,T.stairGlass,w,h])
}

function enclosure(tile,w,bay,plan,base,salt){
  const {q,u,out,dy}=w,{left,right,x,width,depth:d,first,last}=bay
  const {step,loggia,renewed}=plan
  const m=tile.base,n=tile.near
  const trim=frames[Math.floor(roll(salt,8)*(renewed?2:frames.length))]
  const glassColour=roll(salt,9)>.5?0xa9cdd6:0x8caaa7
  const sill=base+.799,head=base+Math.min(2.681,dy-.313)
  const span=last-first
  const transom=base+dy-.123-head
  glass(tile,q(x,d-.046),u,sill,width,head-sill,glassColour)
  // Reflected fanlights are outside the head of every usable opening.
  m.panel(q(x,d-.043),u,head,width,transom,glassColour,T.curtain,span*3/1.89,1/1.586)
  m.panel(q(x,d-.026),u,head-.027,width,.061,trim,T.metal)
  for(let k=0;k<=span;k++){
    const p=k===0?left+.031:k===span?right-.031:(first+k)*step
    m.panel(q(p,d-.024),u,sill,.066,dy-.89,trim,T.metal)
  }
  for(const edge of [left,right]){
    if(!loggia){
      glass(tile,q(edge,d*.5),out,sill,d-.093,dy-.912,glassColour)
      n.wall(q(edge,.078),q(edge,d-.023),head-.032,.063,trim,T.metal)
    }
  }
  // Replacement sashes split the side lights at either edge of the
  // original window. Keep the whole opening clear even after breakage.
  if(base>w.y+5*w.dy+.01)return
  for(let k=first;k<last;k++)for(const s of [-1,1]){
    const p=(k+.5)*step+s*.947
    if(loggia&&(p<left+.19||p>right-.19))continue
    n.panel(q(p,d-.022),u,sill,.051,head-sill,trim,T.metal)
  }
}

// Weathering darkens the cladding at its damp lower edge. Shade the
// existing four vertices so a glancing view still sees a single surface.
function weathered(m,w,bay,base,z,colour,skin,salt,wear){
  const {q,u}=w,{left,right,width}=bay
  const a=q(left,z),b=q(right,z),normal=[-u[1],0,u[0]]
  const low=base+.056,high=base+.717
  const rain=.879-Math.min(.25,wear*.42)
  const i=m.vertex(at(a,low),normal,0,0,skin,scale(colour,rain))
  m.vertex(at(b,low),normal,width,0,skin,scale(colour,rain+.138*roll(salt,11)))
  m.vertex(at(b,high),normal,width,high-low,skin,colour)
  m.vertex(at(a,high),normal,0,high-low,skin,colour)
  m.indices.push(i,i+1,i+2,i,i+2,i+3)
}

// Ribbed sheet metal and tiled sections interrupt the original
// rainscreen. Exposed steelwork remains visible between the renovations.
function balcony(tile,w,bay,plan,level){
  const {q,u,y,dy}=w,{left,right,x,width,depth:d,first}=bay
  const {seed,loggia,juliet,early,renewed,accent,concrete}=plan
  const m=tile.base,n=tile.near,base=y+dy*level
  const salt=(seed+level*719+first*1033)>>>0
  const glazed=!juliet&&roll(salt,4)<(renewed?.91:early?.46:loggia?.81:.65)
  const bars=juliet||!glazed&&roll(salt,5)<(early?.72:.29)
  const clad=glazed&&roll(salt,6)>(renewed?.91:.52)
  const tier=bay.cheeks&&(level===plan.start||(level-plan.start)%(plan.point?4:3)===0)
  const wall=clad?sheet[Math.floor(roll(salt,7)*sheet.length)]:tier?bay.cheeks.colour:bay.infill??accent
  const skin=bars?T.iron:clad?T.seam:early?T.slab:T.wallTile
  const rail=bars?iron:glazed?0xd4d4c9:scale(wall,.61)
  const z=d-.048
  if(bay.cheeks&&level===plan.start)loggiaSoffit(m,q,bay,base-.12,scale(concrete,.751))
  else m.flat(q(x,d*.5),u,base-.118,width,d,scale(concrete,.661),T.slab,width*.43,d*.43)
  m.panel(q(x,d),u,base-.12,width,.181,tier?bay.cheeks.colour:concrete,T.slab,width*.39,.081)
  if(bars||renewed||roll(salt,10)<=.57)
    m.panel(q(x,z),u,base+.056,width,.661,bars?iron:wall,skin,bars?Math.round(width/.147):width,bars?1:.661)
  else weathered(m,w,bay,base,z,wall,skin,salt,plan.wear)
  m.panel(q(x,d-.019),u,base+.717,width,.082,rail,T.metal)
  if(!loggia)for(const edge of [left,right]){
    m.wall(q(edge,.04),q(edge,z),base+.043,.737,bars?iron:scale(wall,.791),skin,bars?Math.round(d/.139):d,bars?1:.737)
    n.wall(q(edge,.023),q(edge,d),base-.12,.177,concrete,T.slab)
  }
  if(glazed)enclosure(tile,w,bay,plan,base,salt)
  if(level>4)return
  n.flat(q(x,d*.5),u,base+.053,width,d,concrete,T.slab)
  if(!glazed){
    for(const edge of [left+.028,right-.028]){
      n.panel(q(edge,d-.01),u,base+.043,.051,.75,iron,T.metal)
      n.wall(q(edge,.041),q(edge,d-.016),base+.718,.076,iron,T.metal)
    }
  }
}

export function loggiaStack(tile,w,plan,bay){
  const {q,u,y,dy,levels,top}=w,{left,right,x,width,depth:d}=bay
  const {loggia,concrete,accent,start,juliet}=plan
  const m=tile.base,n=tile.near
  const {cheeks}=bay,bottom=y+start*dy-.12
  if(loggia)for(const [edge,sign] of [[left,1],[right,-1]]){
    const back=cheeks?q(sign>0?cheeks.left:cheeks.right):q(edge,.024)
    m.wall(back,q(edge,d),bottom,top+.028-bottom,cheeks?.colour??scale(concrete,.79),T.precast,d*.39,(top-bottom)*.39)
    m.panel(q(edge+.077*sign,d+.006),u,bottom,.154,top-bottom,cheeks?.colour??concrete,T.slab)
    n.wall(q(edge+.154*sign,.04),q(edge+.154*sign,d),bottom,top-bottom,scale(concrete,.63),T.slab)
  }
  for(let level=start;level<levels;level++)balcony(tile,w,bay,plan,level)
  if(juliet)return
  // Close off the underside and top of the last canopy. The step behind
  // the apron leaves the roof parapet and its rain outlet unobstructed.
  const head=cheeks?Math.max(.128,Math.min(.397,dy-2.588)):.128
  m.flat(q(x,d*.5),u,top-head+.004,width,d,scale(concrete,.65),T.slab)
  if(cheeks)cheekCap(m,q,bay,d,top+.028,0x606763,T.seam)
  else m.flat(q(x,d*.5),u,top+.028,width,d,0x606763,T.seam,width,d)
  m.panel(q(x,d+.013),u,top-head,width,head+.053,cheeks?.colour??(loggia?concrete:accent),T.slab)
  if(!loggia)for(const edge of [left,right])n.wall(q(edge,.04),q(edge,d),top-.124,.152,concrete,T.slab)
}
