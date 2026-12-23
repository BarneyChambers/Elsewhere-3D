import {at,basis,TAU} from './geo.js'
import {socket} from './lamp-impact.js'
import {T} from './surfaces.js'
import {arabianQuarter} from './arabian-street-fittings.js'

const bronze=0xcd9751,iron=0x233a3b,sea=0x195b6a,jade=0x126156,ivory=0xece1be
// The old cast sleeves end in four points. Broad avenues have two taller
// opposed leaves. A rolled cuff seals the pedestal on the salt waterfront.
const sleeves={
  courts:{body:jade,band:bronze,stem:iron,rim:.884,rise:.272,lip:.114,neck:1.44,bore:.069},
  souk:{body:0x874527,band:bronze,stem:0x4a3125,rim:.951,rise:.358,lip:.106,neck:1.568,bore:.074},
  villas:{body:0x356455,band:bronze,stem:0x24403b,rim:.831,rise:.184,lip:.094,neck:1.267,bore:.063},
  boulevard:{body:jade,band:bronze,stem:0xe2dbc8,rim:.878,rise:.642,lip:.142,neck:1.884,bore:.091},
  hillside:{body:0x933f24,band:ivory,stem:0x493d31,rim:1.134,rise:.181,lip:.163,neck:1.614,bore:.081},
  coastal:{body:sea,band:ivory,stem:0x274951,rim:.826,rise:0,lip:.216,neck:1.237,bore:.086},
  depot:{body:0x353a37,band:0xe7a62e,stem:0x898d86,rim:.852,rise:0,lip:.201,neck:1.172,bore:.083}
}
const facets=Array.from({length:8},(_,i)=>{
  const a=(i-.5)*TAU/8
  return [Math.cos(a),-Math.sin(a)]
})

// Cast the pointed lip into the octagon. Consecutive bands meet at the
// same height on each arris, so there is no second shell to flicker.
export function arabianColumn(tile,p,u,y,h,district=tile.district){
  const m=tile.base,n=tile.near,q=basis(p,u)
  const kind=arabianQuarter(tile,p,district),pair=kind==='boulevard'||kind==='hillside'
  const {body,band,stem,rim,rise,lip,neck,bore}=sleeves[kind]||sleeves.villas
  let low=socket,r=.157,offset=0,start
  function ring(high,radius,c,skin,peak=0){
    start=m.n
    for(let i=0;i<8;i++){
      const [a,b]=facets[i],point=pair?i%4===0:i%2===0
      const bottom=low+(point?offset:0),top=high+(point?peak:0)
      const slope=(r-radius)/(top-bottom),k=1/Math.hypot(1,slope)
      const normal=[(u[0]*a-u[1]*b)*k,slope*k,(u[1]*a+u[0]*b)*k]
      m.vertex(at(q(a*r,b*r),y+bottom),normal,i/8,bottom,skin,c)
      m.vertex(at(q(a*radius,b*radius),y+top),normal,i/8,top,skin,c)
      const j=start+2*i,l=start+2*((i+1)%8)
      m.indices.push(j,l,l+1,j,l+1,j+1)
    }
    low=high
    r=radius
    offset=peak
  }
  ring(.346,.115,iron,T.metal)
  // The underside is visible after an impact. Recess it into the casting
  // so it cannot fight the stationary socket cap when the post is upright.
  const foot=m.vertex(at(p,y+socket+.014),[0,-1,0],0,0,T.metal,iron)
  for(let i=0;i<8;i++)m.indices.push(foot,start+2*((i+1)%8),start+2*i)
  ring(rim,.115,body,T.enamel,rise)
  ring(rim+lip,.115,band,band===bronze?T.brass:T.enamel,rise)
  ring(neck,bore,body,T.enamel)
  ring(h-.398,.051,stem,T.metal)
  ring(h,.073,kind==='depot'?body:bronze,kind==='depot'?T.metal:T.brass)
  for(let i=2;i<8;i++)m.indices.push(start+1,start+2*i-1,start+2*i+1)

  // A lockable access plate faces the road, inset between two ribs.
  const across=[u[1],-u[0]],tilework=kind==='courts'||kind==='souk'||kind==='villas'
  n.panel(q(.108,0),across,y+.422,.078,.339,iron,T.metal)
  n.panel(q(.11,0),across,y+.434,.064,.314,body,tilework?T.azulejo:T.enamel,1,5)
  n.panel(q(.112,0),across,y+.692,.016,.027,band,T.metal)
  if(tilework){
    const apex=(d,w,z,top,c)=>n.tri(at(q(d,w),y+z),at(q(d,-w),y+z),at(q(d,0),y+top),c,T.enamel)
    apex(.108,.039,.761,.828,iron)
    apex(.11,.032,.748,.804,band)
  }
}
