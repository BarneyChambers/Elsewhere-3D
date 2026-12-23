import {at,basis,normal,scale,TAU} from './geo.js'
import {T} from './surfaces.js'

const pale=0xeee5d2,iron=0x414849,zinc=0x818d89,brass=0xa57342
const paints=[0x32676a,0x517284,0x835e43,0x23545d]
const square=[[-1,-1],[1,-1],[1,1],[-1,1]]
const sides=[-1,1]

// The water level, deck height and roof fitting belong to the utility.
// Enclose its riser with a maintenance shaft. Older upland installations
// have an insulated stone jacket, while exposed coastal tanks sit in a
// slatted shade house. Replacement cylinders have a light ribbed jacket.
function assembly(t,y,tile,point,indices){
  const {p,u,r,neck,barrel,apex,h,arabian}=t
  const variant=(h>>>9)%4,stone=arabian==='hillside'&&variant!==3
  const screen=arabian==='coastal'?variant!==3:arabian==='courts'&&variant===1
  const paint=paints[(h>>>12)%4],wall=stone?0xc5ab8c:screen?0xe1dac6:0xd7c3a8
  const local=basis(p,u),q=(x,z)=>local(x*r,z*r)
  const roof=neck+barrel,body=screen?T.limewash:stone?T.ashlar:T.plaster
  const m=tile?.base,n=tile?.near

  // Share each row across adjacent horizon faces, including the lid.
  // The street mesh uses the same corners with individual course UVs.
  const shell=(profile,levels)=>{
    let last
    for(const [b,width,c,tex] of levels){
      const row=profile.map(([x,z])=>{
        const v=q(x*width,z*width)
        return tile?at(v,y+b):point(v,b,c)
      })
      if(last)for(let i=0;i<row.length;i++){
        const j=(i+1)%row.length
        if(tile)m.quad(last[i],last[j],row[j],row[i],c,tex,tex===T.screen?9:1,tex===T.screen?6:1)
        else indices.push(last[i],last[j],row[j],last[i],row[j],row[i])
      }
      last=row
    }
    const colour=levels.at(-1)[2]
    for(let i=2;i<last.length;i++){
      if(tile)m.tri(last[0],last[i],last[i-1],colour,T.slab)
      else indices.push(last[0],last[i],last[i-1])
    }
  }
  shell(square,[[0,.659,wall],[neck-.212*r,.659,wall,body],
    [neck-.118*r,.794,scale(wall,.724),T.concrete],[neck,.794,pale,T.slab]])
  if(screen){
    shell(square,[[neck,.721,paint],[roof-.153*r,.721,paint,T.screen],
      [apex-.253*r,.721,paint,T.louver],[apex-.143*r,.824,iron,T.woodwork],[apex,.824,pale,T.slab]])
  }else{
    const octagon=Array.from({length:8},(_,i)=>{
      const a=TAU*(i+.5)/8
      return [Math.cos(a),Math.sin(a)]
    })
    shell(octagon,stone?[
      [neck,.816,wall],[neck+.186*r,1.027,pale,T.ashlar],[roof-.116*r,1.027,wall,body],
      [roof,1.066,pale,T.slab],[roof+.097*r,.841,paint,T.seam],
      [apex-.104*r,.841,paint,T.louver],[apex,.903,pale,T.slab]
    ]:[
      [neck,.779,paint],[neck+.169*r,.966,pale,T.enamel],[roof,.966,pale,T.enamel],
      [apex-.176*r,.446,pale,T.enamel],[apex,.446,paint,T.metal]
    ])
  }
  if(!tile)return

  const side=normal(u),deck=y+neck,high=y+roof
  for(const sign of sides){
    m.panel(q(.665*sign,0),side,deck-.612*r,.989*r,.333*r,iron,T.louver,3,1)
    n.panel(q(0,.664*sign),u,y+.052*r,1.317*r,.108*r,paint,T.woodwork)
  }
  if(screen){
    // The reservoir itself is visible through the woven timber panels.
    m.pole(p,deck,barrel,.634*r,pale,T.enamel,12)
    m.pole(p,high,.13*r,.265*r,iron,T.metal,10)
    for(const [x,z] of square){
      m.box(q(x*.705,z*.705),deck,.12*r,apex-neck-.198*r,.12*r,pale,T.limewash,u)
      const axis=x===z?u:side
      const place=x===z?q(0,.736*x):q(.736*x,0)
      n.panel(place,axis,high-.274*r,1.31*r,.168*r,pale,T.fret,8,1)
      n.panel(place,axis,deck+.069*r,1.31*r,.076*r,scale(paint,1.198),T.woodwork)
    }
  }else{
    const width=stone?1.027:.966
    for(let i=0;i<8;i++){
      const k=i*TAU/8,dir=[u[0]*Math.cos(k)+side[0]*Math.sin(k),u[1]*Math.cos(k)+side[1]*Math.sin(k)]
      const d=width*Math.cos(TAU/16)+.008
      const v=q(Math.cos(k)*d,Math.sin(k)*d)
      const axis=normal(dir),span=2*r*width*Math.sin(TAU/16)
      if(stone){
        n.panel(v,axis,high-.387*r,span,.193*r,pale,T.fret,4,1)
        n.panel(v,axis,deck+.242*r,span,.078*r,paint,T.woodwork)
      }else for(const h of [.211,.424,.637,.85])
        n.panel(v,axis,deck+h*barrel,span,.066*r,h===.85?paint:0xc7c2af,T.enamel)
    }
  }

  // Put the draw-off and valve on the outside of the shaft, with an
  // elbow entering the tank. The access rungs stop at the service deck.
  const pipe=q(-.218,1.061),feed=deck+.39*r
  m.pole(pipe,y,feed-y,.031*r,zinc,T.metal,6)
  m.beam(at(pipe,feed),at(q(-.218,screen?.47:.71),feed),.031*r,zinc,T.metal,6)
  n.pole(pipe,y+.342*r,.144*r,.061*r,brass,T.brass,7)
  n.box(q(-.218,1.123),y+.396*r,.212*r,.033*r,.05*r,paint,T.enamel,u)
  for(const x of [.084,.386])n.pole(q(x,.862),y,neck,.022*r,zinc,T.metal,5)
  for(let i=0;i<Math.floor(neck/.322);i++){
    n.box(q(.235,.862),y+.159+i*.322,.372*r,.036,.045*r,zinc,T.metal,u)
  }
  for(const x of [.084,.386])n.box(q(x,.761),deck-.109*r,.042*r,.046*r,.209*r,iron,T.metal,u)
}

export function terraceTank(tile,t,y){
  assembly(t,y,tile)
}

export function terraceTankOutline(t,point,indices){
  assembly(t,0,null,point,indices)
}
