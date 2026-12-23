import {gridHash} from './geo.js'
import {stationSeal} from './chinese-station-roofs.js'
import {T} from './surfaces.js'
import {flared} from './chinese-pagodas.js'

export const ticketFinish={c:0xe9d9b7,tex:T.limewash,trim:0x893526,roof:0x21584f}
const {trim:red,roof}=ticketFinish
const green=0x276f60,ink=0x263b36,gold=0xdfaf56,iron=0x403630
const sides=[-1,1],tile=T.greyTile,profile={finish:ticketFinish,skin:tile}

// Repeat the enamel gate seen on the platforms. Its stepped masonry
// wings follow the gable, well below the four clock dials.
function gable({w,d,pt,face,m,n,block},s){
  const z=s*d*.5,half=w*.5
  const p=(x,h,offset)=>pt(x*s,z+s*offset,h)
  if(m){
    block(0,z+s*.067,.301,1.102,.145,1.103,green,T.enamel)
    stationSeal(m,(x,h,d=0)=>p(x,.853+h,.144+d),.49)
  }else face(p(-.55,.301,.144),p(.55,.301,.144),p(.55,1.404,.144),p(-.55,1.404,.144),red,T.enamel)
  for(const wing of sides){
    // Return the gable end outside the walkable roof, following its
    // measured pitch until the stone cheek kicks back up at the eave.
    const edge=(r,h,a)=>p(wing*(half+r),h,a)
    const levels=m?[[-2.34,.884],[-.795,.464],[-.221,.377],[.175,.411],[.496,.696]]:
      [[-2.34,.884],[-.221,.377],[.496,.696]]
    for(let i=1;i<levels.length;i++){
      const [x,h]=levels[i-1],[x1,h1]=levels[i]
      const a=(j,t=0)=>edge(x,h+t,j),b=(j,t=0)=>edge(x1,h1+t,j)
      if(m)face(a(.016),a(.311),b(.311),b(.016),green,tile)
      face(a(.311),a(.311,-.173),b(.311,-.173),b(.311),roof,tile)
      if(!m)continue
      face(a(.016),b(.016),b(.016,-.173),a(.016,-.173),roof,tile)
      face(a(.016,-.173),b(.016,-.173),b(.311,-.173),a(.311,-.173),iron,T.wood)
      if(i===levels.length-1)face(b(.016),b(.311),b(.311,-.173),b(.016,-.173),green,tile)
    }
    if(!m)continue
    for(let j=0;j<3;j++){
      const width=1.124+j*.516
      block(wing*(.543+width*.5),z+s*.074,.527+j*.182,width,.138,.101,red,T.enamel)
    }
    if(n){
      for(const x of [3.21,4.11,5.01])block(wing*x,z+s*.069,.001,.137,.16,1.721-x*1.644/half,red,T.wood)
    }
  }
}

function finial(k,z,start){
  k.drum(0,z,[[start,.234,ink,T.brass],[start+.116,.251,gold,T.brass],
    [start+.226,.131,iron,T.metal],[start+.326,.157,gold,T.brass],[7.081,.058,gold,T.brass]],k.m?8:4)
}

// On the central cornice a green glazed hip with turned ridge tails,
// an octagonal lantern, or a square double eave. Each seat remains on
// the original clock drum, leaving the surrounding roof free to walk.
function crown(k,z,kind){
  const {pt,tiers,drum,block,m,n}=k
  const local={m,face:k.face,pt:(x,d,y)=>pt(x,z+d,y)}
  tiers(0,z,[[4.788,3.054,2.955,red,T.wood],[4.918,3.157,3.053,red,T.wood],
    [4.981,3.166,3.059,gold,T.brass]])
  if(kind<2){
    tiers(0,z,[[4.957,2.989,2.919,green],[5.134,2.986,2.919,green,T.wood]])
    flared(local,profile,[
      [.809,.137,6.392,0],[1.516,1.123,5.594,.117,roof,tile],
      [2.249,1.994,5.243,.526,green,tile],[2.249,1.994,5.084,.526,ink,T.wood],
      [1.421,1.394,4.997,0,red,T.wood]
    ],.896)
    block(0,z,6.371,1.732,.293,.194,green,tile)
    for(const s of sides){
      drum(.819*s,z,[[6.403,.145,green,tile],[6.701,.152,green,tile],[6.898,.065,gold,T.brass]],m?8:4)
      if(m)m.beam(pt(s*.797,z,6.538),pt(s*1.103,z,6.822),.108,green,tile,5,.053,true)
    }
    if(n)n.box(k.q(0,z),k.top+6.539,1.423,.078,.128,gold,T.brass,k.u)
    return
  }
  if(kind===2){
    drum(0,z,[[4.956,1.529,ink,T.louver],[5.399,1.54,ink,T.louver],[5.511,1.65,red,T.wood]],8)
    flared(local,profile,[
      [.128,.128,6.653,0],[.856,.856,5.987,.033,roof,tile],
      [1.929,1.929,5.571,.238,green,tile],[1.929,1.929,5.441,.238,ink,T.wood],
      [1.407,1.407,5.413,0,red,T.wood]
    ],.418,8)
    finial(k,z,6.591)
    return
  }
  flared(local,profile,[
    [.945,.918,5.478,0],[1.661,1.586,5.214,.061,roof,tile],
    [2.218,2.097,5.073,.409,green,tile],[2.218,2.097,4.947,.409,ink,T.wood],
    [1.452,1.381,4.887,0,red,T.wood]
  ],1.109)
  tiers(0,z,[[5.371,1.975,1.961,ink,T.louver],[5.818,1.975,1.961,ink,T.louver],
    [5.934,2.082,2.052,red,T.wood]])
  flared(local,profile,[
    [.129,.121,6.623,0],[.823,.812,6.119,.059,roof,tile],
    [1.612,1.531,5.982,.363,green,tile],[1.612,1.531,5.853,.363,ink,T.wood],
    [.938,.919,5.821,0,red,T.wood]
  ],.799)
  finial(k,z,6.586)
}

export function ticketRoof(k,z){
  const kind=gridHash(283,Math.round(k.p[0]),Math.round(k.p[1]))%4
  crown(k,z,kind)
  for(const s of sides)gable(k,s)
}
