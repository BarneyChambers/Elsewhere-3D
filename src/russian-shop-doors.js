import {hash,scale} from './geo.js'
import {Batch,T} from './mesh.js'
import {doorHandle,doorHeight} from './interaction.js'

const width=1.83,mid=width*.5,u=[1,0],sides=[-1,1]
const iron=0x262f30,brass=0xb68d51,steel=0x96a7ab,pale=0xe1cfa2
const leaf={a:[0,0],out:[0,1],u,y:0,w:width}

// Keep a small shared geometry cache in the renderer. Shops with a fitted
// door, a specialist venue or an entrance supplied by the map bypass this
// selection. A tenant can supply its own tags independently of the parcel.
export function russianShopLeaf(f,q){
  const {district,form}=q,type=f.tags.shop||f.tags.amenity
  if(district==='exchange')return 'ru/shop/exchange'
  if(!['perimeter','estate','timber'].includes(district))return
  if(['post_office','doctors','dentist','pharmacy','bank'].includes(type))return 'ru/shop/enamel'
  if(district==='timber'&&form!=='walkup')return 'ru/shop/painted'
  if(district==='estate'||form==='walkup'||['convenience','supermarket'].includes(type))return 'ru/shop/cooperative'
  return form==='market'&&hash(f.id)%3===1?'ru/shop/cooperative':'ru/shop/merchant'
}

// Raised woodwork and folded metal rebates meet the reeded glass on the
// same four edges. The core remains opaque as the interior streams in.
function face(m,s,t){
  const point=(x,y,z)=>[x,y,z*s]
  const strip=(x,y,w,h,z,c,skin=t.skin)=>m.panel([x,z*s],u,y,w,h,c,skin,w,h)
  function field(x,y,w,h,c,skin,trim=t.light){
    const edge=.037
    const corners=(i,d)=>[point(x-w*.5+i,y+i,d),point(x+w*.5-i,y+i,d),
      point(x+w*.5-i,y+h-i,d),point(x-w*.5+i,y+h-i,d)]
    const a=corners(0,.038),b=corners(edge,.057)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      m.quad(a[i],a[j],b[j],b[i],i===2?t.dark:trim,t.skin)
    }
    strip(x,y+edge,w-2*edge,h-2*edge,.057,c,skin)
  }
  function diamond(x,y,r,h,c){
    m.quad(point(x-r,y,.069),point(x,y-h,.069),point(x+r,y,.069),point(x,y+h,.069),c,T.brass)
  }
  return {m,point,strip,field,diamond,t}
}

// An arched head with radial glazing bars over paired cabinet panels.
function merchant({m,point,strip,field,diamond,t}){
  const spring=1.806
  const arc=(i,r,h,d)=>point(mid-Math.cos(i*Math.PI/10)*r,spring+Math.sin(i*Math.PI/10)*h,d)
  for(let i=0;i<10;i++){
    const a=arc(i,.652,.368,.049),b=arc(i+1,.652,.368,.049)
    m.tri(point(mid,spring,.049),a,b,t.glass,T.frosted)
    m.quad(a,b,arc(i+1,.711,.424,.058),arc(i,.711,.424,.058),brass,T.brass)
    if(i%2)m.quad(point(mid-.017,spring,.06),point(mid+.017,spring,.06),
      arc(i+.037,.652,.368,.06),arc(i-.037,.652,.368,.06),brass,T.brass)
  }
  strip(mid,spring-.022,1.428,.044,.065,brass,T.brass)
  for(const s of sides){
    const x=mid+s*.354
    field(x,.253,.654,.579,t.paint,T.woodwork)
    diamond(x,.542,.109,.154,brass)
    field(x,.927,.654,.842,t.glass,T.frosted)
    for(const dx of sides)strip(x+dx*.203,1.018,.016,.668,.063,brass,T.brass)
  }
}

// Cottage shops repeat the painted chevrons and light bars on the verge.
function painted({m,point,strip,field,diamond,t}){
  for(const s of sides){
    const x=mid+s*.354
    field(x,.968,.679,1.207,t.glass,T.frosted,pale)
    strip(x,1.647,.627,.048,.061,pale)
    strip(x,1.658,.036,.488,.064,pale)
    const o=mid+s*.679
    for(let i=0;i<4;i++){
      const y=.199+i*.128
      m.quad(point(o,y,.049),point(mid,y+.179,.049),point(mid,y+.294,.049),point(o,y+.115,.049),
        i%2?t.light:t.dark,T.woodwork)
    }
  }
  strip(mid,.861,1.413,.074,.059,pale)
  diamond(mid,.596,.174,.216,pale)
  diamond(mid,1.664,.082,.128,brass)
}

function cooperative({strip,field,t}){
  field(mid,.811,1.451,1.403,t.glass,T.frosted,steel)
  for(const s of sides){
    strip(mid+s*.231,.848,.067,1.329,.064,t.paint)
    strip(mid+s*.231,.849,.018,1.327,.069,steel)
  }
  strip(mid,1.783,1.396,.061,.072,t.paint)
  for(let i=-3;i<=3;i++)field(mid+i*.201,.252,.184,.423,t.dark,T.metal)
  strip(mid,.723,1.455,.035,.058,steel)
}

function enamel({strip,field,diamond,t}){
  field(mid,.466,1.397,1.751,t.glass,T.frosted,pale)
  for(const s of sides){
    strip(mid+s*.472,.494,.048,1.694,.064,t.paint)
    strip(mid+s*.519,.494,.017,1.694,.069,brass,T.brass)
  }
  strip(mid,1.647,1.34,.068,.063,t.paint)
  for(let i=-3;i<=3;i++)diamond(mid+i*.15,1.917,.057,.103,pale)
  for(const h of [.264,.337])strip(mid,h,1.385,.032,.052,brass,T.brass)
}

function exchange({strip,field,t}){
  field(mid,.247,1.584,1.992,t.glass,T.frosted,steel)
  strip(mid,1.064,1.518,.122,.064,steel)
  strip(mid,1.247,1.518,.017,.064,t.light)
  for(let i=-4;i<=4;i++)strip(mid+i*.15,1.418,.077,.044,.065,0xc2d2d1,T.frosted)
  for(const s of sides)strip(mid+s*.659,.298,.026,1.889,.067,t.paint)
}

const profiles={
  merchant:[0x512818,0x526767,T.woodwork,merchant,.152],
  painted:[0x25524d,0x556e79,T.woodwork,painted,.183],
  cooperative:[0x426461,0x7e9291,T.metal,cooperative,.246],
  enamel:[0x1e405f,0x456476,T.enamel,enamel,.281],
  exchange:[0x253846,0x436373,T.metal,exchange,.47]
}

// A single wide leaf turns inwards. The through bolts, kick plate, lock
// and pull use hinge coordinates on both faces, including reversed lots.
export function russianShopDoor(kind){
  const [paint,glass,skin,build,reach]=profiles[kind.slice('ru/shop/'.length)]
  const m=new Batch(),t={paint,glass,skin,dark:scale(paint,.57),light:scale(paint,1.48)}
  const warm=skin!==T.metal,metal=warm?brass:steel,finish=warm?T.brass:T.metal
  m.box([mid,0],0,width,doorHeight,.076,paint,skin,u,true)
  for(const s of sides){
    const side=face(m,s,t),{strip}=side
    build(side)
    strip(mid,.035,width-.068,.139,.047,metal,finish)
    strip(mid,.181,width-.074,.016,.046,t.dark)
    for(const h of [.232,1.034,2.032])strip(.028,h,.044,.182,.048,iron,T.metal)
    const {p:[x,z],y}=doorHandle(leaf,0,s)
    const plate=reach+.116
    // Give the grip a dark inset so its silhouette survives deep shade.
    m.box([x,s*.056],y-plate,.144,plate*2,.04,metal,finish,u,true)
    strip(x,y-plate+.02,.116,plate*2-.04,.081,t.dark,T.metal)
    strip(x,y-reach-.082,.029,.042,.085,metal,finish)
    for(const h of [y-reach,y+reach])m.beam([x,h,s*.074],[x,h,z],.024,metal,finish,6)
    m.beam([x,y-reach-.024,z],[x,y+reach+.024,z],.023,scale(metal,1.217),finish,8,.023,'both')
  }
  return m.bake()
}
