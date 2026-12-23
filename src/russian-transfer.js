import {at} from './geo.js'
import {T} from './surfaces.js'

// Light aggregate, copper and dark granite against the blue glass.
// These are opaque finishes. The original lighting rail is separate.
const trim=[
  {shell:0xe3e0d4,fold:0x96705b,under:0x654c43},
  {shell:0xf0e7d7,fold:0xbe8c5f,under:0x674537},
  {shell:0xe5d4b7,fold:0xa55d43,under:0x623e38},
  {shell:0xd4dfe4,fold:0x598789,under:0x3c555a}
]

// The pressed relief over the shop floor returns to the steel frame on
// all four sides of each cassette. It replaces the flat opaque sheet
// above the light, so no backing plane fights the folded surfaces.
export function pressedPanels(m,w,variant,bottom,top,z,depth){
  const {q,cols,len}=w,{shell,fold,under}=trim[variant]
  const count=cols*Math.max(1,Math.round(len/cols/1.574)),step=len/count
  const h=top-bottom
  let a=at(q(0,z),bottom),b=at(q(0,z),top)
  for(let i=1;i<=count;i++){
    const x=i*step,r=at(q(x,z),bottom),s=at(q(x,z),top)
    const peak=at(q(x-step*.5,z-depth),bottom+h*.496)
    m.tri(a,r,peak,under,T.slab,step,h*.5)
    m.tri(r,s,peak,fold,T.metal,h,step*.5)
    m.tri(s,b,peak,shell,T.slab,step,h*.5)
    m.tri(b,a,peak,fold,T.metal,h,step*.5)
    a=r;b=s
  }
}

// The leading edge leans out from the lower reveal. From the pavements
// this exposes broad cast faces between the vertical steel and also
// gives each office profile a distinctive shoulder below its crown.
export function transferFloors(a,w,face,detail,start,framed,track){
  const {q,len,cols,y,levels,dy}=w
  const {variant}=a,{shell,fold,under}=trim[variant]
  const step=len/cols,mid=len*.5
  const p=(x,h,z)=>at(q(x,z),y+h)
  function beam(l,r,h,d,e){
    if(l>r)return beam(r,l,h,e,d)
    const low=h-.394,high=h+.416
    const b=p(l,low,d-.262),c=p(r,low,e-.262),f=p(r,high,e),g=p(l,high,d)
    face(b,c,f,g,shell,T.precast,Math.abs(l-r)*.42,.361)
    // Keep the two exterior returns on the skyline. The junction at
    // the middle of a folded beam is closed by its opposite half.
    const side=(x,u,v)=>{
      if(!detail&&x!==0&&x!==len||variant===3&&cols>2&&x===mid)return
      face(p(x,low,.019),u,v,p(x,high,.019),fold,T.metal)
    }
    side(l,b,g)
    side(r,c,f)
    if(!detail)return
    face(b,p(l,low,.019),p(r,low,.019),c,under,T.metal)
    face(g,f,p(r,high,.019),p(l,high,.019),fold,T.metal)
  }
  // Interleave the cast transfers with the original illuminated ones.
  // At each centre line the glazing stops 440 mm below the slab datum
  // and starts 500 mm above it. Stay between those limits on every fold.
  const clear=Math.max(start,Math.ceil(((w.transferRise??0)+.396)/dy))
  for(let j=4;j<levels;j+=6){
    if(j<=clear)continue
    const h=j*dy
    if(variant===0){
      // The handed flight follows the real stepped mullion from below.
      const x=track(j),dir=x<mid?1:-1
      const end=dir>0?Math.min(len,x+step*3):Math.max(0,x-step*3)
      beam(x+dir*.144,end,h,1.149,.668)
    }else if(variant===1||cols===2){
      // Twin setbacks, on the outside of the illuminated ribs.
      const count=framed?1:Math.max(1,Math.round(cols*.256))
      const span=count*step-.144
      beam(0,span,h,1.141,.75)
      beam(len,len-span,h,1.141,.75)
    }else if(variant===2){
      // The limestone shoulders narrow towards the corner pinnacles.
      const count=Math.min(framed?3:2,Math.floor(cols*.5))
      const run=1+Math.floor((count-1)*(levels-j)/Math.max(1,levels-4)+.5)
      const span=run*step-.144
      beam(0,span,h,1.139,1.011)
      beam(len,len-span,h,1.139,1.011)
    }else{
      // A projecting central prow below each chamfered service ring.
      beam(step+.144,mid,h,.714,1.164)
      beam(len-step-.144,mid,h,.714,1.164)
    }
  }
}
