import {add,at,dist,dot,middle,normal,rect,scale,sub} from './geo.js'
import {T} from './surfaces.js'
import {aatProfile} from './aat-roofs.js'

const white=0xd7cbb7,zinc=0x546165,soot=0x252523
const fired=[0x9a5342,0x894939,0xb46a49,0x885443]
const homes=['house','detached','semidetached_house','apartments']

// A shared riser can serve several hearths on a long ridge. Keep the
// centre free on short hips and anywhere occupied by an atlas outlet.
// Even the tallest dormer ends .06 * depth from the ridge, plus a .175 m
// reservation. Offset chimneys and aerials sit beyond either shoulder.
export function flueSite(f,a,plan,fabric){
  const {span,depth,rise,u,ps,inset,shell}=plan
  if(!homes.includes(f.tags.building)||!ps||plan.pyramid||rise<1.24||
      fabric&&fabric.outlet!=='none'||f.tags.shop||f.tags.amenity||f.tags.tourism)return
  if(Math.abs(dot(u,sub(ps[3],ps[0])))>.01||dist(ps[2],add(ps[1],sub(ps[3],ps[0])))>.01)return
  const {seed,quarter,block}=a
  const communal=f.tags.building==='apartments'
  let z=.5,level=rise
  if(shell){
    // Swept roofs have no loft fittings. The asymmetric crest can lie
    // well above the midpoint of a saltbox. Stay clear of valleys,
    // glazing, tiered crestings, and the ends of the upper hip.
    if(span<6.7||depth<4.7||!['skillion','saltbox','gambrel','mansard','bonnet','curved'].includes(shell.shape))return
    if(shell.shape==='skillion'){
      z=.758
      level=z*rise
    }else if(shell.shape==='saltbox')z=aatProfile(plan,plan.parts?.[0]??plan).stations[1][0]
  }else if(quarter.form==='cottage'||span-2*inset<8.6||span<11.7||depth<10.1||
      !communal&&seed%3===0)return
  const left=middle(ps[0],ps[1]),right=middle(ps[2],ps[3])
  const pair=communal||quarter.form!=='cottage'&&(seed&3)!==0
  const w=pair?(communal?1.514:1.121):.714
  const height=(communal?1.61:1.148)+(seed>>>9)%6*.092
  const p=add(left,sub(right,left),z)
  return {p,w,level,height,brick:fired[block>>>7&3],pots:pair?[.41,.34,.36]:[.377]}
}

// The flues share a broad masonry breast under two separate heads.
// Take the tallest pot as the limiting height and fit the outermost
// corbel inside the original .675 m deep flashing reservation.
function sections(plan,site,draw,distant){
  const {p,w,brick,pots,height,level=plan.rise}=site
  const peak=level+height+Math.max(...pots)+.096
  const washed=pots.length!==2
  const c=washed?white:brick,trim=washed?brick:white
  if(pots.length===1||distant){
    const pair=pots.length>1
    draw(p,w,0,peak,c,pair?white:trim,1,pair?.184:0)
    return
  }
  const shoulder=peak-.643
  draw(p,w,0,shoulder,c,trim,0)
  const cut=pots.length===3?w*.114:0
  const left=w*.5+cut-.116,right=w*.5-cut-.116
  draw(add(p,plan.u,(left-w)*.5),left,shoulder,peak,trim,white,pots.length-1)
  draw(add(p,plan.u,(w-right)*.5),right,shoulder,peak-.184,trim,white,1)
}

function walls(m,lo,hi,a,b,c,t){
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    m.quad(at(lo[j],a),at(lo[i],a),at(hi[i],b),at(hi[j],b),c,t,dist(lo[i],lo[j])/2,(b-a)/2)
  }
}

export function brickStack(tile,plan,y,site){
  const {u}=plan,m=tile.base,n=tile.near
  const {p,w,level=plan.rise}=site
  const foot=rect(p,u,w+.138,.675)
  walls(n,foot,foot,y,y+level+.072,zinc,T.metal)
  walls(n,foot,rect(p,u,w,.534),y+level+.072,y+level+.141,zinc,T.metal)
  sections(plan,site,(q,width,base,top,c,trim,channels)=>{
    const lower=rect(q,u,width,.534),lip=rect(q,u,width+.128,.664)
    const ledge=y+top-.137
    walls(m,lower,lower,y+base,ledge,c,c===white?T.limewash:T.brick)
    walls(m,lower,lip,ledge,ledge+.054,scale(trim,.81),T.brick)
    walls(m,lip,lip,ledge+.054,y+top,trim,T.brick)
    m.flat(q,u,y+top,width+.128,.664,channels?scale(trim,.78):zinc,T.slab)
    for(let i=0;i<channels;i++){
      const pitch=width/channels
      m.flat(add(q,u,pitch*(i-(channels-1)*.5)),u,y+top+.006,pitch*.627,.31,soot,T.dark)
    }
  })
}

// The shop's two terracotta outlets occupy one surveyed masonry stack.
// Retain its centreline and the upper limit of the old pot rims.
export function shopSite({p,width,height,code}){
  return {p,w:width,height,brick:fired[code>>>5&3],pots:[.328,.328]}
}

export function shopStack(tile,plan,y,site){
  brickStack(tile,plan,y,shopSite(site))
}

export function commonFlue(tile,plan,y,reserve){
  const site=plan.finish.hearth
  reserve(site.p,plan.u,site.w+.138,.675)
  brickStack(tile,plan,y,site)
}

// The 104 mm notch between the two heads vanishes first. Beyond the
// street use one breast, still ending on the real outer corners of both
// caps so neither the higher flue nor the shorter one steps down.
export function brickOutline(plan,site,put,indices,farOrigin){
  sections(plan,site,(p,w,base,top,c,trim,channels,drop=0)=>{
    const lo=rect(p,plan.u,w,.534).map(q=>put(q,base,c))
    const hi=rect(p,plan.u,w+.128,.664).map((q,i)=>put(q,i===1||i===2?top-drop:top,trim))
    const eye=farOrigin&&sub(farOrigin,p)
    const x=eye?dot(eye,plan.u):0,z=eye?dot(eye,normal(plan.u)):0
    // Keep a margin wider than the maximum eye-to-origin displacement.
    for(let i=0;i<4;i++){
      if(i===0&&z>470||i===1&&x< -470||i===2&&z< -470||i===3&&x>470)continue
      const j=(i+1)%4
      indices.push(lo[j],lo[i],hi[i],hi[i],hi[j],lo[j])
    }
    indices.push(hi[3],hi[2],hi[1],hi[1],hi[0],hi[3])
  },!!farOrigin)
}
