import {T} from './surfaces.js'
import {stationTiles} from './chinese-station-roofs.js'

const sides=[-1,1],lacquer=0x9f3325,cream=0xf3e6c8,jade=0x28574f,wood=0x533127
const bronze=0xc09550,slate=0x414b4d

// Each lamp surrounds the actual light on the two front guard posts.
// The lanterns leave the central tiled gate and its plaque in silhouette.
function palaceLamp({box,point,q,y,m,n,bright},z){
  const p=q(0,z)
  m.pole(p,y+3.243,.544,.239,bright,T.light,8)
  for(const h of [3.206,3.746]){
    m.pole(p,y+h,.072,.263,lacquer,T.wood,8)
    n.pole(p,y+h+.009,.017,.268,bronze,T.brass,8)
  }
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    box(.236*Math.cos(a),z+.236*Math.sin(a),3.262,.034,.034,.499,wood,T.wood,n)
  }
  for(const s of sides){
    const a=h=>point(s*.243,z,h)
    for(const t of sides){
      const b=point(s*.243,z+t*.087,3.51)
      for(const h of [3.327,3.693])n.beam(a(h),b,.013,lacquer,T.wood,4)
    }
  }
  m.pole(p,y+3.811,.051,.296,jade,T.ceramic,8,.29)
  m.pole(p,y+3.86,.142,.289,jade,T.ceramic,8,.088)
  m.pole(p,y+4,.163,.073,bronze,T.brass,8,.016)
}

export function lanternGate(b){
  const {box,face,point,q,v,y,n,m,words}=b
  stationTiles(b,q(-.03,1),v,3.32,.929,4.236,.27,0x3a5b55,lacquer)
  box(-.031,1,3.032,.374,4.454,.161,lacquer,T.wood)
  box(-.044,1,3.188,.35,3.017,.583,jade,T.wood)
  box(-.031,1,3.742,.465,3.022,.397,lacquer,T.wood)
  for(const h of [3.058,3.789])box(-.059,1,h,.447,3.182,.038,bronze,T.brass,n)
  for(const s of sides){
    const z=1+2*s
    m.pole(q(0,z),y+.242,2.934,.134,lacquer,T.wood,8,.114)
    m.pole(q(0,z),y+.29,.35,.143,slate,T.dressedStone,8)
    for(const h of [.643,1.109,2.23,2.967])n.pole(q(0,z),y+h,.06,.14,bronze,T.brass,8)
    palaceLamp(b,z)
    for(const x of [2,4,6,8]){
      box(x,z,.257,.142,.157,.975,jade,T.wood)
      m.pole(q(x,z),y+1.216,.124,.123,bronze,T.brass,6,.032)
    }
    const end=1+s*1.121
    box(0,end,3.161,.534,.201,.619,lacquer,T.wood)
    for(let i=0;i<3;i++){
      box(-.026,end,3.381+i*.133,.621+i*.208,.293+i*.135,.13,i===1?jade:wood,T.wood)
      box(-.377-i*.103,end,3.412+i*.133,.102,.171+i*.064,.076,bronze,T.brass,n)
    }
    n.panel(q(-.223,1+s*.804),v,y+3.221,.403,.475,bronze,T.screen,2,2)
    n.beam(point(-.056,z,2.701),point(-.056,z-s*.37,3.102),.065,lacquer,T.wood,5)
  }
  box(-.271,1,3.174,.235,1.31,.592,bronze,T.brass)
  face(-.393,1,3.21,1.231,.514,words.metro,lacquer,cream,'badge')
  n.panel(q(.134,1),v,y+3.21,1.963,.481,bronze,T.fret,7,2)
  n.panel(q(-.269,1),v,y+3.856,2.54,.141,jade,T.fret,11,1)
  n.panel(q(-.237,1),v,y+3.095,2.938,.069,bronze,T.screen,18,1)
  n.panel(q(.168,1),v,y+3.092,4.313,.069,bronze,T.screen,22,1)
}

// A white brick end wall rises through the eaves in three steps. The
// coping returns over each upright so the pitched roof has no open ends.
function fireWall({box,point,n},x,s){
  const finish=0xe8e4d7
  for(const [z,d,h] of [[0,1.31,4.387],[1.005,.701,4.097],[1.697,.692,3.786]]){
    for(const k of z?sides:[1]){
      const centre=z*k
      box(x,1+centre,3.014,.21,d,h-3.014,finish,T.limewash)
      box(x,1+centre,h-.023,.288,d+.031,.079,slate,T.greyTile)
      box(x,1+centre,h+.038,.226,d+.039,.045,slate,T.ceramic,n)
      if(z){
        const edge=1+centre+k*d*.5
        box(x,edge,h-.312,.228,.067,.358,slate,T.ceramic,n)
        n.beam(point(x+.092*s,edge,h+.011),point(x+.092*s,edge+k*.124,h+.139),.044,slate,T.greyTile,5,.019,true)
      }
    }
  }
}

export function tiledStation(b){
  const {tile,q,y,u,v,m,n,point,box,face,words,s}=b
  stationTiles(b,q(4,1),u,8.413,2.265,3.892,.289,slate,wood)
  for(const side of sides){
    const z=1+2*side
    fireWall(b,4+side*4.125,side)
    box(4,z,2.954,8.267,.264,.206,wood,T.wood)
    for(const x of [0,2.65,5.35,8]){
      box(x,z,.689,.297,.271,2.418,0xdcd6c6,T.limewash)
      box(x,z,.695,.321,.297,.543,slate,T.dressedStone)
      box(x,z,2.736,.342,.285,.254,wood,T.wood)
      box(Math.max(.095,Math.min(7.905,x)),z,2.879,.644,.328,.116,wood,T.wood)
    }
    for(const x of [1.325,4,6.675]){
      tile.glass?.wall(q(x-1.181,z),q(x+1.181,z),y+1.116,1.844,0x92adae,T.stairGlass)
      for(const k of [-2,-1,0,1,2])box(x+k*.4,z,1.122,.046,.076,1.812,wood,T.wood,n)
      for(const h of [1.16,2.329,2.87])box(x,z,h,2.383,.117,.071,wood,T.wood)
      n.panel(q(x,z+side*.051),u,y+2.38,2.386,.492,wood,T.screen,9,2)
    }
    box(4,z+side*.128,2.317,2.398,.157,.589,wood,T.wood)
    face(4,z+side*.211,2.36,2.297,.497,s.name,jade,cream,'text',u,side)
    n.panel(q(4,z+side*.139),u,y+2.994,8.239,.126,bronze,T.fret,31,1)
  }
  box(8,1,1.13,.196,4,1.907,0xe2dbc9,T.limewash)
  n.panel(q(7.892,1),v,y+1.424,3.847,.187,jade,T.fret,18,1)
  for(const h of [1.372,1.618])n.panel(q(7.893,1),v,y+h,3.847,.031,jade,T.ceramic)
  box(-.291,1,3.217,.137,1.697,.724,wood,T.wood)
  face(-.364,1,3.275,1.575,.593,words.metro,jade,cream,'badge')
  for(const k of sides){
    n.panel(q(-.235,1+k*1.265),v,y+3.281,.624,.422,wood,T.fret,3,2)
    n.beam(point(-.248,1+k*.094,4.11),point(-.248,1+k*.532,4.11),.028,wood,T.wood,4)
  }
  m.box(q(4,1),y+3.694,7.943,.11,.137,wood,T.wood,u,true)
  for(const x of [1.05,5.08,7.877]){
    box(x,1,2.922,.146,4.212,.166,wood,T.wood)
    box(x,1,3.067,.137,.135,.667,wood,T.wood)
    for(const k of sides)n.beam(point(x,1+k*1.466,3.024),point(x,1+k*.266,3.673),.067,wood,T.wood,4)
  }
}
