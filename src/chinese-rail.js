import {at} from './geo.js'
import {T} from './surfaces.js'
import {foldedDeck,stationSeal,stationTiles} from './chinese-station-roofs.js'

const sides=[-1,1],ink=0x223745,cream=0xf6f1de,red=0xac382b,steel=0x435355
const timber=0x563126,brass=0xc4984a,silver=0xbecacf

// The base rail kit positions its poles clear of the surveyed walk. Tie
// them into the side plates at those exact stations, including odd spans
// where the boarding path displaced a foot to the other side.
function platformFrame(b){
  const {m,n,span,depth,centre,hub,supports,point,box}=b
  const c=b.end||b.halt?timber:steel
  for(const s of sides){
    box(0,centre+s*(depth*.5-.145),3.086,span,.157,.133,c)
    box(s*(span*.5-.063),centre,3.082,.169,depth-.18,.133,c)
    box(0,centre+s*depth*.19,3.104,span-.132,.132,.079,c)
    if(hub)box(s*span*.349,0,2.932,.061,.066,.235,steel)
  }
  if(hub)box(0,0,3.148,span-.21,.113,.074,steel)
  for(const {x,z} of supports){
    box(x,centre,3.065,.153,depth-.079,.144,c)
    // A narrow halt can send a shared brace just outside the eave. The
    // sleeve begins on the inboard end of that brace in this case.
    const reach=centre-Math.sign(z-centre)*depth*.4
    const root=Math.abs(z-centre)>depth*.5-.097?z+(reach-z)*(.181/.71):z
    const foot=point(x,root,2.551)
    m.beam(foot,point(x,centre,3.112),.068,c,T.metal,5)
    n.beam(foot,point(x,root+(centre-root)*.19,2.658),.078,brass,T.brass,5)
  }
}

// The short branch shelter has exposed rafters. At a terminus the tile
// crown rises on a separate glazed band and pairs of interlocking blocks.
function tiledPlatform(b){
  const {m,n,u,y,q,span,depth,centre,roof,end,box,point}=b
  const peak=end?4.053:3.674
  stationTiles(b,roof,u,span-.032,depth*.5+.009,peak,end?.312:.188,end?0x375b53:0x464e50,timber)
  box(0,centre,3.188,span-.432,.172,peak-3.307,timber,T.wood)
  for(const s of sides){
    const z=centre+s*(depth*.5-.142)
    if(end){
      box(0,z,3.192,span-.284,.087,.284,0x91ada9,T.frosted)
      n.panel(q(0,z+s*.054),u,y+3.212,span-.32,.248,timber,T.screen,Math.round(span*3.1),1)
      box(0,z,3.458,span-.298,.181,.091,red,T.wood)
      for(const h of [3.189,3.464])box(0,z,h,span-.278,.194,.031,brass,T.brass,n)
    }else box(0,z,3.195,span-.316,.157,.118,timber,T.wood)
    for(const k of sides){
      const x=k*(span*.5-.367)
      box(x,z,3.192,.214,.208,end?.306:.1,red,T.wood)
      if(end){
        box(x,z,3.293,.425,.284,.094,timber,T.wood)
        box(x,z,3.381,.549,.272,.084,red,T.wood)
      }
      m.beam(point(x,z,3.201),point(x,centre,peak-.182),.064,timber,T.wood,4)
    }
    if(end){
      const x=s*(span*.5-.314)
      box(x,centre,3.201,.142,depth-.279,.169,red,T.wood)
      box(x,centre,3.329,.144,.151,.576,red,T.wood)
      for(const k of sides)n.beam(point(x,centre+k*1.196,3.345),point(x,centre+k*.121,3.83),.043,timber,T.wood,4)
    }
  }
}

// A pair of uplifted metal wings follows the train. At interchanges the
// sash above the central departure board climbs to a second, glazed peak.
function expressPlatform({m,n,q,y,u,span,depth,hub,point,box}){
  const half=hub?[[0,4.168],[.113,4.065],[.233,3.467],[.316,3.365],[.403,3.552],[.5,4.106]]:
    [[0,3.321],[.223,3.417],[.421,3.712],[.5,3.968]]
  const profile=half.slice(1).reverse().map(([x,h])=>[-x*span,h]).concat(half.map(([x,h])=>[x*span,h]))
  const project=(a,x,h)=>point(x,-a,h+.116*Math.abs(a))
  const d=depth*.5+.014
  foldedDeck(m,project,[-d,0,d],profile,.212,0xe1e5e5,0x83979d,red)
  for(const s of sides){
    const z=(d-.129)*s
    for(const k of sides){
      const p=(x,h)=>point(k*span*x,z,h)
      if(hub){
        for(let i=1;i<=2;i++){
          const [x,h]=half[i-1],[r,t]=half[i]
          m.quad(p(x,3.213),p(r,3.213),p(r,t+.183),p(x,h+.183),0x5b838d,T.frosted)
          for(const f of [.25,.5,.75,1]){
            const a=x+(r-x)*f
            n.beam(p(a,3.168),p(a,h+(t-h)*f+.177),.036,ink,T.metal,4)
          }
        }
        m.beam(p(.135,3.171),p(.233,3.629),.072,red,T.enamel,5)
      }
      // The tip stays open. Its strut stops inside the folded soffit.
      const root=hub?.291:.154
      m.beam(p(root,3.159),p(hub?.396:.416,hub?3.691:3.873),.073,red,T.metal,5)
      n.beam(p(.454,3.174),p(hub?.396:.416,hub?3.679:3.866),.053,silver,T.metal,5)
    }
    if(hub){
      box(0,z,3.341,.852,.119,.852,ink,T.enamel)
      m.panel(q(0,z+s*.067),u.map(k=>s*k),y+3.36,.814,.814,cream,T.clock)
    }else box(0,z,3.175,span*.128,.125,.33,steel)
    const x=s*span*.461
    for(const k of sides)m.beam(point(x,k*1.336,3.178),point(x,k*.719,hub?3.973:3.919),.064,steel,T.metal,5)
    box(x,0,hub?3.908:3.853,.123,1.588,.091,steel)
  }
}

export function chineseRail(b){
  const {m,q,y,u}=b
  const point=(x,z,h)=>at(q(x,z),y+h)
  const box=(x,z,h,w,d,t,c,tex=T.metal,batch=m)=>batch.box(q(x,z),y+h,w,t,d,c,tex,u,true)
  const frame={...b,point,box}
  platformFrame(frame)
  if(b.halt||b.end)tiledPlatform(frame)
  else expressPlatform(frame)
}

// Leave an open view down the track on either side of a suspended sign.
// Both sides retain the exact atlas destination string and route priority.
export function chineseBoard({m,n,q,y,u,tile,colour,hub,halt,end,span,side,z,name,title}){
  const width=Math.min(span-.34,hub?5.051:end?4.329:halt?3.647:3.973)
  const edge=side*(width*.5-.466),face=z+side*.078
  const c=halt||end?timber:ink
  m.box(q(0,z),y+2.187,width,.965,.144,c,T.enamel,u,true)
  m.box(q(0,z),y+2.181,width+.062,.048,.176,colour,T.metal,u,true)
  n.box(q(0,z),y+3.097,width+.041,.048,.178,colour,T.metal,u,true)
  for(const k of sides)m.box(q(k*width*.432,z),y+3.036,.089,.121,.085,c,T.metal,u)
  stationSeal(m,(x,h,d=0)=>at(q(edge+x,face+side*d),y+2.655+h),.359)
  const p=q(-side*.413,face)
  tile.label(p,u,y+2.242,width-.964,.309,title,colour,side,{ink:cream,glow:true,metro:'text'},true)
  tile.label(p,u,y+2.568,width-.964,.508,name,cream,side,{ink,glow:true,metro:'text'})
}
