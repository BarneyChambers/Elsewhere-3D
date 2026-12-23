import {entryLight} from './chinese-entry-lights.js'
import {at,scale} from './geo.js'
import {T} from './surfaces.js'

const sides=[-1,1]

// A narrow wall-supported gate may acquire real posts and a landing
// in the garden pass. Keep its original lintel and address under one
// continuous cover, extending the eave only when the posts are present.
function shelter(tile,c){
  const {q,u,mid,y,gap,dy,shade,paint,skin,span,reach,flip}=c
  const m=tile.base,n=tile.near
  const width=Math.max(span,c.width??0),half=width*.5
  const depth=Math.min(gap-.018,Math.max(reach+.051,c.depth??0))
  const edge=Math.min(.486,width*.147),top=Math.min(3.089,dy-.148)
  const bottom=2.791
  const v=(x,z,h)=>at(q(mid-flip*x,z),y+h)
  const side=scale(shade,.734)
  let previous
  for(const x of [-half,-half+edge,half-edge,half]){
    const lift=Math.abs(x)===half?.124:0
    const row=[v(x,.016,top),v(x,depth*.583,2.932+lift*.321),v(x,depth,2.865+lift),
      v(x,depth,bottom),v(x,depth*.583,bottom),v(x,.016,bottom),
      v(x,depth+.009,2.839+lift),v(x,depth+.009,2.807+lift)]
    if(previous){
      const {points:p,loc}=previous
      for(let j=0;j<3;j++){
        m.quad(p[j],row[j],row[j+1],p[j+1],j===2?side:shade,j===2?T.seam:skin,
          (x-loc)*.57,j===2?.127:depth*.347,null,(loc+half)*.57)
      }
      n.quad(p[6],row[6],row[7],p[7],0xc6a16d,T.woodwork)
    }
    if(lift){
      m.quad(row[0],row[1],row[4],row[5],side,T.woodwork,depth,.214)
      m.quad(row[1],row[2],row[3],row[4],side,T.woodwork,depth,.214)
    }
    previous={points:row,loc:x}
  }
  // Complete the soffit around the top of the existing door head.
  m.flat(q(mid,(depth+reach)*.5),u,y+bottom,width,depth-reach,paint,T.woodwork)
  if(!c.width)return
  const wing=(width-span)*.5
  if(wing>.001)for(const s of sides){
    m.flat(q(mid+s*(half-wing*.5),(reach+.016)*.5),u,y+bottom,wing,reach-.016,paint,T.woodwork)
  }
  // The two stock post heads finish at 2.578 m above the threshold.
  // Turn their caps into the underside of the deeper tiled canopy.
  for(const s of sides){
    const x=mid+s*(c.width*.5-.224),z=c.depth-.174
    if(wing<.272&&z<reach+.033)continue
    m.box(q(x,z),y+2.559,.206,.242,.191,paint,T.woodwork,u)
    n.box(q(x,z),y+2.691,.274,.088,.204,shade,T.woodwork,u)
  }
}

export function rowHood(tile,a,w,width,depth){
  const {q,u,y,dw,mid,dy,door,gap}=w
  const {region,district,form}=a.quarter
  if(region!=='zh'||form!=='row'||district!=='gardens'&&district!=='workUnits')return false
  if(!door||door.fittedPortal||w.store||w.dock||!w.front||
    dy<3.111||width<dw+.479||depth<.563||gap<.861)return false
  const warm=a.tex===T.brick||a.tex===T.siding
  const red=(a.block>>>9)%5===0,paint=warm?0x522e22:0x49362e
  const shade=red?0x8a4636:a.roof,skin=red?T.clay:T.greyTile
  const cover={q,u,mid,y,dy,gap,flip:w.flip,span:width,reach:depth,paint,stain:0x71645b,shade,skin,timber:true,draw:shelter}
  const covers=tile.porchCovers??=new Map()
  covers.set(door,cover)
  const m=tile.base,n=tile.near
  const foil=(a.seed>>>6)%3!==0?0x9a2c22:scale(paint,1.192)
  m.box(q(mid,depth*.5),y+2.569,width,.222,depth,paint,T.woodwork,u,true)
  m.panel(q(mid,depth+.012),u,y+2.574,width,.047,a.trim,T.woodwork)
  entryLight(tile,a,w,width,depth)
  for(const sign of sides){
    const x=mid+sign*(dw*.5+.116)
    m.panel(q(x,.229),u,y+.041,.184,2.528,paint,T.woodwork)
    m.wall(q(x-sign*.092,.028),q(x-sign*.092,.229),y+.041,2.528,paint,T.woodwork)
    if(sign>0||district==='workUnits')m.panel(q(x,.236),u,y+.399,.132,1.894,foil,T.limewash)
    const toe=x-sign*.1035
    n.panel(q(x,.263),u,y+.031,.207,.321,0x776f62,T.ashlar)
    n.wall(q(toe,.015),q(toe,.263),y+.031,.321,0x776f62,T.ashlar)
    n.panel(q(x,.244),u,y+2.354,.194,.199,paint,T.woodwork)
    n.beam(at(q(x,.19),y+2.238),at(q(x,depth-.096),y+2.569),.041,paint,T.wood,4)
  }
  return true
}
