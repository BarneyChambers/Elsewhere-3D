import {faceNormal,T} from './mesh.js'

const sides=[-1,1],chalk=0xf1e4c7,stone=0xb5a996,ink=0x132538,red=0xcd151d
const jade=0x275f56,gold=0xc29a53,graphite=0x344049,snow=0xf3f4ed

// A free-standing enamel letter. The two stems meet at the low central
// fold, so skylight passes right through the sign from either pavement.
function letter({m,point},x,z,h,size,across=false){
  const outline=[[0,.565],[.308,1],[.468,1],[.704,.16],[.837,.16],[.837,0],
    [.362,0],[.362,.16],[.476,.16],[.335,.692],[0,.178]]
  for(const side of sides){
    const p=(i,d)=>{
      const [w,t]=outline[i],a=w*size*side,b=.067*d
      return point(x+(across?a:b),z+(across?b:a),h+t*size)
    }
    for(const d of sides){
      for(const [a,b,c,e] of [[0,1,9,10],[1,2,3,8],[3,4,5,8],[5,6,7,8]])
        m.quad(p(a,d),p(b,d),p(c,d),p(e,d),red,T.display)
      m.tri(p(1,d),p(8,d),p(9,d),red,T.display)
    }
    for(let i=0;i+1<outline.length;i++)
      m.quad(p(i,-1),p(i,1),p(i+1,1),p(i+1,-1),0x761c21,T.enamel)
  }
}

function standard(b){
  const {m,n,q,y,u,point,face,box,s,bright,iron}=b
  // Two milk-glass globes at the real entrance lights. Their fluted
  // shafts carry a pierced, winged transom over the open flight.
  for(const side of sides){
    const z=1+2*side,p=q(0,z)
    box(0,z,-.26,.387,.379,.711,stone,T.dressedStone)
    m.pole(p,y+.418,.148,.205,gold,T.brass,10,.142)
    m.pole(p,y+.56,2.59,.146,iron,T.metal,10,.123)
    for(let j=0;j<8;j++){
      const a=Math.PI*j/4,c=Math.cos(a),d=Math.sin(a)
      n.beam(point(.14*c,z+.14*d,.587),point(.128*c,z+.128*d,2.267),.019,gold,T.brass,5)
    }
    for(const h of [.57,1.142,2.213,3.081])n.pole(p,y+h,.064,.171,gold,T.brass,10)
    for(const [h,t,r,e,c] of [[3.097,.163,.148,.213,iron],[3.256,.087,.216,.234,gold],
      [3.343,.164,.2,.251,bright],[3.507,.196,.251,.198,bright],[3.703,.085,.239,.21,gold],
      [3.788,.163,.211,.037,iron],[3.951,.131,.052,.009,gold]])
      m.pole(p,y+h,t,r,c,c===bright?T.light:T.metal,10,e)
    for(const x of [2,4,6,8]){
      m.pole(q(x,z),y+.193,1.015,.089,iron,T.metal,8)
      n.pole(q(x,z),y+1.183,.139,.103,gold,T.brass,8,.028)
    }
    for(const x of [1,5,7]){
      for(const d of sides)for(const s of sides)
        n.beam(point(x+d*.36,z+side*.046,.688),point(x,z+side*.046,.688+s*.29),.027,gold,T.metal,5)
    }
    box(3,z,.401,1.884,.151,.627,ink,T.enamel)
    face(3,z+side*.08,.432,1.806,.55,s.name,ink,chalk,'text',u,side)
    for(const h of [.401,.995])box(3,z,h,1.907,.172,.033,gold,T.brass,n)
    for(let i=0;i<3;i++){
      const len=.96-.118*i
      box(-.088,1+side*(.556+len/2),3.126+i*.119,.18,len,.069,iron)
      box(-.189,1+side*(.568+len/2),3.133+i*.119,.046,len,.048,gold,T.brass,n)
    }
    m.beam(point(-.11,1+side*.655,3.063),point(-.11,1+side*1.578,3.637),.049,iron,T.metal,7)
  }
  box(-.087,1,3.022,.405,4.19,.103,gold,T.brass)
  box(-.163,1,3.118,.217,1.878,.072,iron)
  letter(b,-.193,1,3.186,1.05)
}

// A shallow segmental arch around each glazed bay. The radial muntins
// run from the transom to the same curve as the stone archivolt.
function arch({m,n,tile,point,q,y,box},x,z,side,c){
  const p=(i,depth,dr=0)=>{
    const a=Math.PI*i/8
    return point(x+(1.134+dr)*Math.cos(a),z+side*depth,2.318+(.545+dr)*Math.sin(a))
  }
  tile.glass?.wall(q(x-1.14,z),q(x+1.14,z),y+1.098,1.846,0x77a2a3,T.stairGlass)
  box(x,z,2.263,2.306,.119,.064,graphite)
  for(let j=-2;j<=2;j++)box(x+.382*j,z,1.09,.044,.077,1.189,graphite,T.metal,n)
  for(let j=0;j<8;j++){
    const a=p(j,.164),b=p(j+1,.164)
    m.quad(a,b,[b[0],y+3.091,b[2]],[a[0],y+3.091,a[2]],c,T.dressedStone)
    m.quad(p(j,.18),p(j+1,.18),p(j+1,.18,.121),p(j,.18,.121),chalk,T.dressedStone)
    m.quad(a,b,p(j+1,-.095),p(j,-.095),stone,T.dressedStone)
    if(j)n.beam(point(x,z,2.295),p(j,0),.019,graphite,T.metal,5)
  }
  box(x,z+side*.143,2.796,.196,.145,.253,chalk,T.dressedStone,n)
}

function arcade(b){
  const {s,point,box,n,m,u,face,words}=b
  const glazed=s.style==='tile',c=glazed?jade:0x924c36,roof=glazed?0x40595d:0x456452
  const bay=8/3,top=4.327
  box(4,1,2.939,8.42,4.399,.21,chalk,T.dressedStone)
  box(4,1,3.148,8.471,4.443,.122,c,T.enamel)
  box(4,1,3.268,8.581,4.562,.106,chalk,T.dressedStone)
  box(4,1,3.37,8.632,4.59,.064,graphite)
  box(8,1,1.1,.248,4.118,1.897,c,glazed?T.wallTile:T.brick)
  box(8,1,2.37,.29,4.128,.134,chalk,T.dressedStone)
  const left=point(1.314,1,top),right=point(6.686,1,top)
  for(const side of sides){
    const z=1+side*2
    box(4,z,.682,8.043,.247,.41,c,glazed?T.wallTile:T.brick)
    for(let i=0;i<=3;i++){
      const x=i*bay
      box(x,z,-.23,.431,.335,3.262,c,glazed?T.wallTile:T.brick)
      for(const h of [.098,.978,2.225,2.914])
        box(x,z,h,.481,.406,.109,chalk,T.dressedStone)
      if(i<3)arch(b,x+bay/2,z,side,glazed?stone:0xb66f4d)
    }
    box(4,z+side*.14,1.877,2.991,.172,.523,ink,T.enamel)
    face(4,z+side*.232,1.915,2.893,.435,s.name,ink,chalk,'text',u,side)
    for(const h of [1.878,2.362])box(4,z+side*.226,h,3.01,.033,.037,gold,T.brass,n)
    const a=point(-.316,1+2.295*side,3.433),d=point(8.316,1+2.295*side,3.433)
    // Project the eave and the shorter ridge to one metal seam spacing.
    const corners=side>0?[a,d,right,left]:[d,a,left,right]
    const normal=faceNormal(...corners),i=m.n
    for(const [j,v] of [0,4.316,3.501,.815].entries())m.vertex(corners[j],normal,v,j<2?0:1.19,T.seam,roof)
    m.indices.push(i,i+1,i+2,i,i+2,i+3)
    const x=side<0?-.316:8.316,ridge=side<0?left:right
    m.tri(point(x,1+side*2.295,3.433),point(x,1-side*2.295,3.433),ridge,roof,T.seam,2.3,1.19)
    for(const [from,to] of [[a,left],[d,right]])m.beam(from,to,.049,graphite,T.metal,6)
    // A raised blade readable along the street sits just outside the hip.
    const v=1+side*2.22
    for(const x of [.938,1.605])box(x,v,3.245,.086,.113,.632,graphite)
    box(1.272,v,3.502,1.437,.153,.356,ink,T.enamel)
    face(1.272,v+side*.081,3.527,1.372,.292,words.metro,ink,chalk,'badge',u,side)
    letter(b,1.272,v,3.856,.696,true)
  }
  m.beam(left,right,.058,graphite,T.metal,6)
  box(.004,1,3.324,.477,2.046,.483,c,T.dressedStone)
  box(-.018,1,3.755,.581,2.204,.117,chalk,T.dressedStone)
  letter(b,-.145,1,3.868,1.035)
}

function modern(b,bays){
  const {m,n,point:p,box,face,u,type,line,words}=b
  const glass=type==='pavilion'
  bays(glass)
  if(glass){
    box(4,1,2.935,8.356,4.104,.144,snow)
    box(3.722,1,3.068,9.034,4.329,.087,graphite)
  }else{
    for(const z of [-1,0,1,3])box(4,z,2.935,8.356,.362,.144,snow)
    for(const x of [-.719,0,2,4,6,8])box(x,1,3.049,.167,4.556,.104,graphite)
    for(const z of [-1,1,3])box(3.722,z,3.061,9.034,.179,.077,graphite)
  }
  // Folded concrete eaves pitch into the centre gutter. The later steel
  // pavilions lose one wing in favour of a single high strip of glazing.
  const section=glass?[[-1.211,3.333],[1.393,3.98],[1.393,3.426],[3.211,3.29]]:
    [[-1.243,3.979],[.826,3.394],[1.174,3.394],[3.243,3.979]]
  const ends=[-.849,8.238]
  for(let i=0;i<section.length-1;i++){
    const [a,h]=section[i],[d,t]=section[i+1],thick=glass?.091:.187
    if(a===d){
      m.quad(p(ends[0],a,t),p(ends[1],a,t),p(ends[1],d,h-thick),p(ends[0],d,h-thick),
        0x67a6c1,T.glass,9,h-t-thick)
      for(const x of [-.778,0,2,4,6,8.133])box(x,a,t-.031,.081,.099,h-t,graphite)
      continue
    }
    const skylight=!glass&&i!==1
    const pt=(x,f,k)=>p(x,a+(d-a)*f,h+(t-h)*f-k)
    const [l,r]=ends
    for(const [lo,hi] of skylight?[[0,.197],[.786,1]]:[[0,1]])
      for(const k of [0,thick])m.quad(pt(l,lo,k),pt(r,lo,k),pt(r,hi,k),pt(l,hi,k),
        k?snow:glass?0x637888:0xc1bbb1,glass?T.metal:T.slab,4.55,(d-a)*(hi-lo)/2)
    if(skylight){
      // Two banks of eight panes retain the shared vault's glass slots.
      for(const f of [.197,.786])m.quad(pt(l,f,0),pt(r,f,0),pt(r,f,thick),pt(l,f,thick),graphite,T.metal)
      for(let j=0;j<8;j++){
        const x=l+(r-l)*j/8,e=x+(r-l)/8
        b.tile.glass?.quad(pt(x,.197,.04),pt(e,.197,.04),pt(e,.786,.04),pt(x,.786,.04),
          0x6693af,T.stairGlass,1.14,1.18)
        if(j)m.beam(pt(x,.197,.04),pt(x,.786,.04),.037,graphite,T.metal,6)
      }
    }
    for(const x of ends){
      m.quad(p(x,a,h),p(x,d,t),p(x,d,t-thick),p(x,a,h-thick),line,T.enamel)
      n.beam(p(x,a,h-.016),p(x,d,t-.016),.024,snow,T.metal,5)
    }
    for(const [z,top] of [[a,h],[d,t]]){
      if(!glass&&Math.abs(1-z)<.3)continue
      m.quad(p(ends[0],z,top),p(ends[1],z,top),p(ends[1],z,top-thick),p(ends[0],z,top-thick),
        line,T.enamel)
    }
    for(const x of [0,2,4,6,8]){
      m.beam(p(x,a,h-thick+.024),p(x,d,t-thick+.024),.06,graphite,T.metal,6)
      m.beam(p(x,a,3.119),p(x,a,h-thick+.018),.054,graphite,T.metal,6)
      if(i===section.length-2)m.beam(p(x,d,3.119),p(x,d,t-thick+.018),.054,graphite,T.metal,6)
    }
  }
  for(const side of sides){
    const z=1+side*2.111
    for(const x of [.37,1.61])box(x,z,2.735,.075,.1,.13,graphite)
    box(.991,z,2.325,1.596,.119,.461,line,T.enamel)
    face(.991,z+side*.065,2.354,1.513,.397,words.metro,ink,snow,'badge',u,side)
  }
  for(const z of [.47,1.53])box(-.745,z,3.134,.11,.099,.423,graphite)
  box(-.847,1,3.532,.302,1.963,.099,snow)
  letter(b,-.914,1,3.626,1.093)
}

export function russianMetro(b,bays){
  if(b.type==='lantern')standard(b)
  else if(b.type==='arcade')arcade(b)
  else modern(b,bays)
}
