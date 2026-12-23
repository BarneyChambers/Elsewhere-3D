import {add,at,middle,normal,random,scale,TAU} from './geo.js'
import {T} from './surfaces.js'
import {bedSpans,parkSeat} from './park-plans.js'
import {gardenShade} from './arabian-park-shelters.js'

function climateShade(city){
  if(city.mountain)return 'lantern'
  if(city.frozen)return 'ridge'
  if(city.port)return 'sail'
  if(city.arid||city.hot&&!city.humid&&city.biome!=='forest')return 'arish'
  return 'bower'
}

const leaves={arish:0x788449,sail:0x788742,bower:0x62823c,ridge:0x586c3c,lantern:0x66803a}
const petals={arish:0xea7823,sail:0xe35a55,bower:0xe24583,ridge:0xeae1b8,lantern:0x9981bf}

// Low aloe rosettes in dry gardens give way to softer blades and
// flowering spikes in watered and high gardens. Root each fan separately
// on the grade and keep the outer leaves inside the opening between walks.
function border(tile,p,span,{cover,theme}){
  const m=tile.base,n=tile.near,r=random(theme+span.i*237)
  const dry=cover==='arish',compact=span.first||span.last
  const green=leaves[cover],c=scale(petals[cover],r(.89,1.14))
  const radius=compact?.273:.354,y=tile.h(p)
  const root=at(p,y-.048)
  for(let i=0;i<9;i++){
    const a=(i+r(-.24,.24))*TAU/9,d=[Math.cos(a),Math.sin(a)],u=normal(d)
    const length=radius*r(.68,.92),h=radius*r(.451,1.249)
    if(!dry&&(i%3||cover==='ridge')){
      const tip=add(p,d,length),w=radius*r(.267,.351)
      const lift=cover==='ridge'?h*1.154:h
      m.quad(at(add(p,u,-.054),y-.058),at(add(p,u,.054),y-.058),
        at(add(tip,u,w),y+lift*.78),at(add(tip,u,-w),y+lift),scale(green,r(.803,1.144)),T.leaf,
        1,1,[d[0]*.8,.6,d[1]*.8],cover==='ridge'?-2:0)
      continue
    }
    const w=dry?.059:.046
    const mid=add(p,d,length*.418)
    const left=at(add(mid,u,-w),y+h*.747),right=at(add(mid,u,w),y+h*.747)
    const tip=at(add(p,d,length),y+h*(dry?1.191:.978))
    const ink=scale(green,r(.873,1.293))
    m.tri(root,left,right,ink,T.hedge)
    m.tri(left,tip,right,scale(ink,1.161),T.hedge)
  }
  if(cover==='ridge'||dry&&r()<.4)return
  const stem=add(p,span.a.d,r(-.11,.11))
  const top=at(stem,y+radius*r(1.245,1.703))
  n.beam(root,top,.015,green,T.wood,4,.01)
  const bloom=(a,h,w)=>at(add(stem,[Math.cos(a),Math.sin(a)],w),top[1]+h)
  for(let i=0;i<5;i++){
    const a=TAU*i/5
    n.tri(top,bloom(a,.069,.084),bloom(a+.973,.091,.071),scale(c,.874+.053*i),T.cloth)
  }
}

export function arabianPark(tile,plan,city){
  plan.cover=climateShade(city)
  const seat=parkSeat(tile,plan)
  if(seat)gardenShade(tile,seat,plan)
  for(const span of bedSpans(plan)){
    const p=middle(span.a.p,span.b.p)
    if(tile.owns(p))border(tile,p,span,plan)
  }
}
