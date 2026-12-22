import {Batch,T} from './mesh.js'
import {clamp,scale} from './geo.js'
import {doorHandle,doorHeight} from './interaction.js'

const u=[1,0],brass=0xbc9154,iron=0x292e2d

// The head of an open door can project much farther out than the wall.
// Anticipate it as the survivor ascends the exterior flight, but leave the
// opening and ordinary eye-level traversal at their full width.
export function porchCamera(f,p,y,q,dy,limit){
  const nx=f.out[0],nz=f.out[1]
  const z=(p[0]-f.p[0])*nx+(p[1]-f.p[1])*nz
  const toward=(p[0]-q[0])*nx+(p[1]-q[1])*nz
  if(z<=0||toward<=0)return limit
  const depth=f.store?1.62:1.08
  const t=Math.max(0,(z-depth)/toward)
  if(t>=limit)return limit
  const dx=p[0]-f.p[0]+t*(q[0]-p[0]),dz=p[1]-f.p[1]+t*(q[1]-p[1])
  if(Math.abs(dx*f.u[0]+dz*f.u[1])>f.w*.5+.66)return limit
  const height=y+dy*t-f.y
  const base=f.store?1.84:2.12
  if(height<=base-.36||height>=3.67)return limit
  const ramp=clamp((height-base+.36)/.36)*clamp((3.67-height)/.42)
  return limit-(limit-t)*ramp*ramp*(3-2*ramp)
}

// At a shallow angle the lens can cross a projecting column before
// reaching its wall. Slide a grazing view out to the pavement. At steeper
// angles shorten the boom, always leaving the door and the player fixed.
export function shopCamera(space,p,y,q,dy){
  let limit=1,last
  const pad=.66
  space.each(p,4.2,s=>{
    const wall=s.glazing
    if(!wall?.piers||wall===last)return
    last=wall
    const {a,u,out}=wall
    const z=(p[0]-a[0])*out[0]+(p[1]-a[1])*out[1]
    const end=(q[0]-a[0])*out[0]+(q[1]-a[1])*out[1]
    if(z<=.18||end>=.36||end>=z)return
    const along=(p[0]-a[0])*u[0]+(p[1]-a[1])*u[1]
    const dx=(q[0]-p[0])*u[0]+(q[1]-p[1])*u[1]
    let weight=0
    for(const {x,half,low,high} of wall.piers){
      if(Math.min(y,y+dy)>high+.09||Math.max(y,y+dy)<low-.09)continue
      // Ramp up before the trailing edge crosses the trim, so that a
      // one-degree turn past its side doesn't snap back against the wall.
      const h=half+.29
      const edge=Math.min(x+h-along-Math.min(0,dx),along+Math.max(0,dx)-x+h)
      if(edge<=0)continue
      const t=Math.abs(dx)<1e-5?1:clamp((x+Math.sign(dx)*h-along)/dx)
      weight=Math.max(weight,clamp(edge/.2)*clamp((.51-z+(z-end)*t)/.15))
    }
    if(!weight)return
    // Reserve 36 cm for the 28.5 cm capital and near plane. Ease
    // between full reach along the wall and a straight pull-in.
    const depth=z-end,pull=Math.max(0,(z-.36)/depth)
    const slide=clamp((1.81-depth)/.7)
    const reach=pull+(1-pull)*slide*slide*(3-2*slide)
    if(reach>pull){
      const shift=depth*(1-pull/reach)*weight
      q[0]+=out[0]*shift
      q[1]+=out[1]*shift
    }
    limit=Math.min(limit,1-(1-reach)*weight)
  },[Math.min(p[0],q[0])-pad,Math.min(p[1],q[1])-pad,Math.max(p[0],q[0])+pad,Math.max(p[1],q[1])+pad])
  return limit
}

const shopPaint={salon:0x52736a,jeweller:0x213735,dining:0x85412d}

// Hinge-local coordinates. Both the handle and the character hand follow
// the interaction model all the way through the arc of the door.
export function doorLeaf(store,wood,front){
  if(front)wood=shopPaint[front]
  const m=new Batch(),w=store?1.83:1.42,c=w/2
  const leaf={a:[0,0],out:[0,1],u,y:0,w}
  const dark=scale(wood,.47),lip=scale(wood,1.29)
  m.box([c,0],0,w,doorHeight,.071,dark,T.solid,u,true)
  for(const s of [-1,1]){
    const panel=(x,a,b,h,z,tone,t=T.solid)=>m.panel([x,z*s],u,a,b,h,tone,t,b*.62,h*.45)
    const strip=(x,a,b,h,z,depth,tone,t)=>m.box([x,z*s],a,b,h,depth,tone,t,u,true)
    const edge=(x,y,d,h,depth,tone)=>{
      const loop=(a,z)=>[[x-d+a,y+a,s*z],[x+d-a,y+a,s*z],[x+d-a,y+h-a,s*z],[x-d+a,y+h-a,s*z]]
      const rim=loop(0,.05),inner=loop(.032,depth)
      for(let k=0;k<4;k++){
        const j=(k+1)%4
        m.quad(rim[k],rim[j],inner[j],inner[k],k===2?dark:k===0?lip:tone,T.solid)
      }
    }
    panel(c,0,w,doorHeight,.038,wood,T.woodwork)
    if(front){
      // The same hinges and hand contact points serve each panel pattern.
      const tall=front==='jeweller',cafe=front==='dining'
      const bed=tall?.361:cafe?.713:.872
      const light=doorHeight-bed-.152,half=c-.171
      const trim=tall?brass:cafe?0xbd905b:0xf0deb0
      const glass=tall?0x4b6563:cafe?0x8d785b:0x939d99
      edge(c,bed,half,light,.064,trim)
      panel(c,bed+.033,2*half-.066,light-.066,.065,glass,T.frosted)
      if(cafe){
        // A single high transom over two narrow panes, with a solid
        // kick panel to keep the lower framing out of the way.
        edge(c,.219,half,.411,.064,wood)
        panel(c,.252,2*half-.066,.345,.065,dark,T.woodwork)
        panel(c,bed+.027,.061,light-.054,.068,lip)
        panel(c,doorHeight-.566,2*half-.052,.068,.071,trim)
        for(const dx of [-.355,.355])panel(c+dx,doorHeight-.536,.026,.356,.068,lip)
      }else if(tall){
        // Fine brass borders leave one clear full-height light.
        for(const dx of [-half+.123,half-.123])panel(c+dx,bed+.102,.014,light-.204,.071,trim)
        for(const h of [bed+.107,bed+light-.107])panel(c,h,2*half-.233,.016,.071,trim)
        for(const dx of [-1,1])for(const dh of [-1,1]){
          const a=[c+dx*.196,1.411,s*.074],b=[c,1.411+dh*.284,s*.074]
          m.beam(a,b,.014,trim,T.brass,4)
        }
      }else{
        for(let i=-2;i<=2;i++){
          const x=c+i*.266
          panel(x,.223,.211,.538,.051,dark)
          panel(x,.242,.167,.494,.053,lip,T.woodwork)
        }
        for(const h of [1.224,1.266,1.346])panel(c,h,2*half-.06,h===1.266?.054:.016,.071,trim)
      }
    }else for(const side of [-1,1]){
      const x=c+side*(w-.154)*.25,d=(w-.387)*.25
      // Moulded timber fields below the rail and a shaded, reeded light
      // above it. The panes keep their reflection when the door swings.
      for(const [a,h] of store?[[.232,.522]]:[[.181,.359],[.606,.456]]){
        panel(x,a-.016,2*d+.032,h+.032,.043,dark)
        edge(x,a,d,h,.071,wood)
        panel(x,a+.032,2*d-.064,h-.064,.071,scale(wood,.904),T.woodwork)
      }
      const a=store?.851:1.337,h=doorHeight-a-.143
      panel(x,a-.013,2*d+.026,h+.026,.041,dark)
      edge(x,a,d,h,.042,lip)
      panel(x,a+.032,2*d-.064,h-.064,.045,store?0x435357:0x38484a,T.frosted)
      for(const k of (store?[1/3,2/3]:[.5])){
        panel(x,a+k*h-.019,2*d-.027,.039,.054,dark)
        panel(x,a+k*h-.011,2*d-.027,.026,.056,wood)
      }
      panel(x,a+.019,.041,h-.038,.057,dark)
      panel(x,a+.019,.028,h-.038,.059,lip)
      panel(x,a-.009,2*d+.024,.016,.052,lip)
    }
    const z=.047
    if(store){
      strip(c,.03,w-.044,.147,z,.023,0x897c63,T.metal)
      panel(c,.148,w-.048,.015,.062,brass,T.brass)
    }else{
      // A rain lip over a dark letter slot. The escutcheon remains visible
      // from both sides, with enough space for the hinge-side stiles.
      panel(c,1.132,.423,.129,z,iron)
      strip(c,1.144,.402,.106,.055,.026,brass,T.brass)
      panel(c,1.155,.363,.049,.071,0x41372d)
      strip(c,1.193,.391,.02,.075,.034,0xc49b5d,T.brass)
    }
    const {p:[x,v],y}=doorHandle(leaf,0,s)
    const pivot=x+.066
    panel(pivot,y-.161,.081,.218,.066,iron,T.metal)
    panel(pivot,y-.149,.066,.192,.068,brass,T.brass)
    panel(pivot,y-.116,.012,.033,.07,iron)
    m.beam([pivot,y,s*.067],[pivot,y,v],.031,0x93784b,T.brass,6,.023,false)
    m.beam([pivot+.016,y,v],[x-.085,y,v],.023,0xe0b570,T.brass,6,.018,true)
    for(const a of [.15,1.051,2.03])panel(.017,a,.029,.119,.052,0x51473b,T.metal)
  }
  return m.bake()
}
