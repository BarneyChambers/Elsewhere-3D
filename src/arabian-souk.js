import {at,clamp,scale} from './geo.js'
import {T} from './surfaces.js'
import {storeType} from './regional-signs.js'

const sides=[-1,1],brass=0xc6964e
const dye=[0x1d5660,0x842e2c,0x254265,0x874627,0x296455]
const canvas=[0xc3844e,0xca985f,0xb95a35,0xddb385,0x6f8a85]

// The intrados runs the full depth between the face and its bearing.
// Use the same section at the house door, over a gallery and at the
// market eaves. The spring line is always above the rectangular cut.
const arch=[[1,0],[.946,.309],[.767,.592],[.454,.821],[0,1]]
export function pointedArch(tile,q,x,r,z,d,base,h,c,stone,band){
  const m=tile.base,n=tile.near
  const shade=scale(c,.674)
  for(const s of sides){
    const point=(i,t,b=0)=>{
      const [a,y]=arch[i]
      return at(q(x+s*(r-b)*a,t),base+(h-b)*y)
    }
    const top=i=>at(q(x+s*r*arch[i][0],d),base+h+.074)
    for(let i=0;i<arch.length-1;i++){
      const l=point(i,d),p=point(i+1,d)
      m.quad(l,p,top(i+1),top(i),c,T.plaster,r*.16,h*.52)
      n.quad(l,point(i,z),point(i+1,z),p,shade,T.ashlar,(d-z)*.52,r*.16)
      if(band){
        const a=point(i,d+.009,-band),b=point(i+1,d+.009,-band)
        n.quad(point(i,d+.009),point(i+1,d+.009),b,a,i%2?stone:scale(c,.792),T.ashlar,.23,.09)
      }
    }
  }
}

function lantern(tile,q,x,z,y,ink){
  const m=tile.base,n=tile.near,p=q(x,z)
  m.pole(p,y,.174,.089,0xffce74,T.shopLamp,6,.117,false)
  m.pole(p,y+.174,.104,.143,ink,T.brass,6,.033,false)
  n.pole(p,y-.078,.078,.023,brass,T.brass,6,.104,false)
  n.pole(p,y+.143,.034,.126,brass,T.brass,6,.126,false)
  for(const s of sides)n.pole(q(x+.103*s,z),y,.17,.012,ink,T.metal,4,.017,false)
}

function inscription(tile,w,a,x,d,base,span,paint,text){
  const {q,u,flip,chain,y,mid,dw,address}=w
  const h=chain?.631:.574
  const edge=Math.min(span*.091,.189),cream=0xffe1a5
  const m=tile.base,n=tile.near
  m.box(q(x,d-.062),base,span,h,.124,a.ink,T.wood,u,true)
  n.panel(q(x,d+.008),u,base+.018,span-.051,h-.036,brass,T.brass)
  const style={ink:cream,rtl:true}
  if(chain)style.local=text
  tile.label?.(q(x,d+.018),u,base+.037,span-edge*2,h-.074,chain||text,paint,flip,style)
  for(const s of sides)n.panel(q(x+s*(span-edge)*.5,d+.015),u,base+.049,edge-.048,h-.098,paint,T.azulejo,1,3)
  if(address){
    const width=clamp(.07*address.length+.187,dw*.54,dw+.062)
    tile.label?.(q(mid,.252),u,y+2.377,width,.166,address,0x234c50,flip,{rtl:true,ink:cream})
  }
}

export function marketEave(a,w){
  const {block,city,pattern}=a,{len,y,dy,gap}=w
  const cold=city.frozen||city.mountain
  const arcade=!cold&&len>4.78&&(block>>>4)%3!==1
  const d=Math.min(gap-.142,(cold?1.083:city.hot?1.687:1.363)+.084*pattern.tier)
  const eave=y+Math.min(3.064,dy-.084)
  const front=eave-(arcade?.126:.259)
  const cloth=canvas[(block+pattern.windows)%canvas.length]
  return {cold,arcade,d,eave,front,cloth}
}

// A projecting timber roof shades a continuous pedestrian passage.
// The bearing ends and diagonal braces hang from the wall above the
// shutters. No new posts stand in the road, shop displays or door swing.
export function marketShade(tile,a,w,wood){
  const {q,u,out,len,y,mid,door,gap}=w,{seed}=a
  const m=tile.base,n=tile.near
  const span=len-.148,paint=dye[(seed>>>12)%dye.length]
  // Fit the sign to joined Arabic lettering, allowing space for a
  // smaller Latin subtitle on the second line of a chain sign.
  const text=w.title||storeType('ar',w.type,a.seed)
  const letters=Math.max(text.length,(w.chain?.length||0)*.73)
  const title=Math.min(span-.106,clamp(letters*.136+.672,1.68,4.921))
  const x=clamp(mid,(title+.254)*.5,len-(title+.254)*.5)
  if(gap<.84){
    if(gap>.298)inscription(tile,w,a,x,.273,y+2.563,title,paint,text)
    return
  }
  const {cold,arcade,d,eave,front,cloth}=marketEave(a,w)
  const count=clamp(Math.round(span/(arcade?3.041:2.476)),1,7)
  const step=span/count
  for(let k=0;k<=count;k++){
    const l=.074+k*step,r=l+step
    m.beam(at(q(l,.03),eave-.059),at(q(l,d+.089),front-.073),.071,wood,T.wood,4)
    n.beam(at(q(l,.101),y+2.479),at(q(l,d*.753),front-.055),.054,wood,T.wood,4)
    if(k===count)break
    if(arcade){
      m.quad(at(q(l,.015),eave),at(q(r,.015),eave),at(q(r,d),front),at(q(l,d),front),
        wood,T.boards,step*.81,d*.64)
      pointedArch(tile,q,(l+r)/2,step/2,d-.238,d,y+2.391,front-y-2.465,a.c,a.trim,.067)
      n.panel(q((l+r)/2,d+.017),u,front-.062,step,.105,wood,T.wood)
    }else{
      // The wet-weather version is a rigid lean-to. A canvas has a
      // separate catenary between each pair of projecting rafters.
      const point=(t,z)=>at(q(l+t*step,z*d),eave+z*(front-eave)-(cold?0:.36*t*(1-t)*z))
      const tone=cold?wood:k%2&&seed%3===1?scale(cloth,.77):cloth
      const runs=cold?1:4
      for(let j=0;j<runs;j++){
        const left=j/runs,right=(j+1)/runs
        m.quad(point(left,0),point(right,0),point(right,1),point(left,1),tone,
          cold?T.boards:T.awning,cold?step:2,d)
      }
      m.panel(q(l+step/2,d),u,front-.184,step,.19,tone,cold?T.wood:T.cloth)
      n.panel(q(l+step/2,d+.007),u,front-.263,step,.137,cold?a.trim:wood,T.fret,Math.round(step/.245),1)
    }
  }
  m.panel(q(len/2,d+.026),u,front,span,.126,wood,T.wood,span/2,.065)
  n.panel(q(len/2,d+.032),u,front+.021,span,.042,brass,T.brass)
  inscription(tile,w,a,x,d+.119,Math.max(y+2.546,front-.259),title,paint,text)
  const lampGap=Math.min(title*.5+.309,span*.307),z=d-.331,h=front-.303
  for(const s of sides){
    const post=len/2+s*lampGap
    lantern(tile,q,post,z,h,wood)
    m.beam(at(q(post,z),h+.264),at(q(post,d),front+.064),.023,wood,T.metal,4)
  }
  if(door){
    const ground=i=>tile.h(q(len/2+i*span*.5,d))
    door.awning={p:q(len/2,d),y:front,depth:d,span,left:ground(-1),right:ground(1)}
    door.shopLamp={kind:'fascia',p:q(len/2,z),y:h+.076,out,gap:lampGap,depth:d}
  }
}
