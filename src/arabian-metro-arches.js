import {T} from './surfaces.js'
import {scale} from './geo.js'

const brass=0xd29c51,stone=0xf1d5a4,blue=0x174556,ink=0x12303a,cream=0xffedc2
const sides=[-1,1],arch=[[1,0],[.977,.247],[.853,.506],[.611,.731],[.341,.898],[0,1]]

// A complete inner reveal and alternating cut stones describe the same
// arch over an open street gate or along a glazed stair gallery.
function voussoirs(b,p,r,h,rise,t,depth,c,trim){
  const m=b.m,n=b.n,soffit=scale(c,.651)
  for(const s of sides){
    const v=(i,z,g=0)=>p(s*(r+g)*arch[i][0],z,h+(rise+g)*arch[i][1])
    for(let i=0;i<arch.length-1;i++){
      const j=i+1
      m.quad(v(i,depth),v(j,depth),v(j,depth,t),v(i,depth,t),i%2?c:trim,T.ashlar)
      m.quad(v(i,0),v(i,depth),v(j,depth),v(j,0),soffit,T.ashlar)
      n.quad(v(i,0,t),v(j,0,t),v(j,depth,t),v(i,depth,t),c,T.ashlar)
      n.quad(v(i,0),v(j,0),v(j,0,t),v(i,0,t),c,T.plaster)
    }
  }
}

function nameplate(b,side,colour,h,w,height){
  const {box,face,s,u}=b
  const z=1+side*2.142
  box(4,z,h,w,.092,height,colour,T.enamel)
  face(4,z+side*.051,h+.047,w-.104,height-.094,s.name,colour,cream,'text',u,side)
  for(const y of [h,h+height-.023])box(4,z,y,w+.049,.101,.023,brass,T.brass,b.n)
}

function standard(b,side,deco){
  const {m,n,q,y,point,box,iron,bright}=b
  const z=1+side*2,p=q(0,z)
  box(.031,z,0,.239,.229,3.127,iron)
  box(.015,z,1.169,.258,.24,1.114,blue,T.enamel,n)
  n.panel(q(-.121,z),b.v,y+1.176,.207,1.095,blue,T.azulejo,1,5)
  n.panel(q(.015,z+side*.127),b.u,y+1.176,.208,1.095,blue,T.azulejo,1,5)
  box(0,z,3.096,.317,.325,.127,stone,T.dressedStone)
  if(deco){
    box(0,z,3.208,.39,.332,.634,bright,T.light)
    for(const s of sides){
      box(0,z+s*.176,3.156,.462,.051,.756,brass,T.brass)
      box(0,z+s*.236,3.056,.285,.063,.572,blue,T.enamel)
    }
    for(let i=0;i<3;i++)box(0,z,3.804+i*.081,.51-i*.097,.418-i*.077,.083,i===1?brass:iron)
    for(let i=1;i<4;i++)box(0,z,3.193+i*.14,.408,.332,.025,iron,T.metal,n)
  }else{
    for(const [low,h,r,r2,c,tex] of [[3.21,.112,.185,.243,brass,T.brass],[3.322,.356,.218,.231,bright,T.light],
      [3.678,.067,.246,.247,brass,T.brass],[3.745,.227,.249,.042,blue,T.enamel],[3.972,.084,.052,.013,brass,T.brass]])
      m.pole(p,y+low,h,r,c,tex,8,r2,'base')
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,x=.221*Math.cos(a),t=.221*Math.sin(a)
      n.beam(point(x,z+t,3.303),point(x,z+t,3.692),.016,iron,T.brass,4)
    }
  }
}

export function metroLantern(b,badge){
  const {s,box,point,iron,m,n}=b,deco=s.style==='deco'
  for(const side of sides){
    const z=1+side*2
    standard(b,side,deco)
    nameplate(b,side,blue,.421,2.814,.559)
    for(const x of [2,6,8]){
      box(x,z,.194,.122,.137,.971,iron)
      box(x,z,1.156,.164,.17,.081,brass,T.brass)
    }
    for(const x of [1,7]){
      m.panel(b.q(x,z+side*.048),b.u,b.y+.299,1.882,.709,blue,T.screen,8,3)
      box(x,z,.293,1.886,.126,.046,brass,T.brass,n)
    }
    for(const x of [2.778,5.222])box(x,z+side*.072,.381,.069,.164,.716,iron,T.metal,n)
  }
  box(-.03,1,3.019,.283,4.142,.113,brass,T.brass)
  if(deco){
    for(let i=-6;i<=6;i++){
      const h=.898-Math.abs(i)*.113,z=1+i*.263
      box(-.041,z,3.119,.198,.242,h,i%2?blue:ink,T.enamel)
      box(-.04,z,3.111+h,.22,.256,.027,brass,T.brass,n)
      box(-.146,z,3.119,.026,.035,h-.032,stone,T.ceramic,n)
    }
  }else{
    voussoirs(b,(a,z,h)=>point(.034-z,1+a,h),1.765,3.116,.788,.143,.241,stone,blue)
    for(const side of sides)for(const [k,h] of arch.slice(1,-1)){
      n.beam(point(-.085,1+side*.11,3.078),point(-.085,1+side*1.765*k,3.143+.788*h),.021,brass,T.brass,5)
    }
  }
  box(-.173,1,3.112,.135,.183,.764,iron)
  badge(-.276,1,3.549,.457)
}

function arcadeRoof(b,tiled,paint){
  const {box,point,m,n}=b
  box(4,1,2.984,8.363,4.393,.149,paint,T.dressedStone)
  box(4,1,3.116,8.461,4.512,.087,stone,T.ashlar)
  const band=tiled?blue:paint
  box(4,1,3.201,8.284,4.384,.137,band,T.enamel)
  for(const s of sides){
    n.panel(b.q(4,1+s*2.198),b.u,b.y+3.205,8.28,.129,band,T.azulejo,64,1)
    n.panel(b.q(4+s*4.148,1),b.v,b.y+3.205,4.378,.129,band,T.azulejo,34,1)
  }
  if(tiled){
    // A louvred daylight lantern rises behind the low parapet.
    box(4,1,3.334,8.51,4.486,.084,stone,T.ashlar)
    box(4,1,3.412,5.822,1.611,.594,ink,T.louver)
    box(4,1,3.968,6.04,1.75,.091,brass,T.brass)
    for(const s of sides){
      m.quad(point(1,1+s*.866,4.059),point(7,1+s*.866,4.059),point(7,1,4.398),point(1,1,4.398),blue,T.seam,4,1)
      const x=4+s*3
      m.tri(point(x,.134,4.059),point(x,1.866,4.059),point(x,1,4.398),ink,T.louver,1.732,.339)
      for(let j=0;j<6;j++)box(1.14+j*1.144,1+s*.768,3.417,.117,.167,.558,stone,T.dressedStone,n)
    }
  }else{
    for(const s of sides){
      m.quad(point(-.137,1+s*2.169,3.331),point(8.139,1+s*2.169,3.331),
        point(8.139,1,4.04),point(-.137,1,4.04),0xa45134,T.tiles,5,1.44)
      const x=s<0?-.137:8.139
      m.tri(point(x,-1.169,3.329),point(x,3.169,3.329),point(x,1,4.04),paint,T.brick,2,1)
      for(const x of [.021,8/3,16/3,7.979])box(x,1+s*2.181,3.057,.241,.119,.269,stone,T.ashlar)
    }
    box(4,1,3.975,8.337,.156,.121,paint,T.clay)
  }
}

export function metroArcade(b,badge){
  const {q,y,s,tile,box,point,n}=b,tiled=s.style==='tile'
  const paint=tiled?0x22686b:0x8f482b,skin=tiled?T.wallTile:T.brick
  arcadeRoof(b,tiled,paint)
  for(const side of sides){
    const z=1+side*2
    for(const x of [.021,8/3,16/3,7.979]){
      box(x,z,.673,.352,.285,2.376,paint,skin)
      for(const h of [.782,1.943,2.884])box(x,z,h,.432,.363,.126,stone,T.dressedStone)
      box(x,z+side*.148,1.044,.161,.024,.822,blue,T.enamel,n)
      n.panel(q(x,z+side*.166),b.u,y+1.05,.149,.805,blue,T.azulejo,1,5)
    }
    for(const x of [4/3,4,20/3]){
      // Exactly one windbreak per opening. Subsequent breakable building
      // panes use their original glass offsets in generated save records.
      tile.glass?.wall(q(x-1.16,z),q(x+1.16,z),y+1.116,1.878,0x7ea9ae,T.stairGlass)
      voussoirs(b,(a,d,h)=>point(x+a,z+side*(.026+d),h),1.14,2.062,.766,.165,.147,stone,paint)
      for(const i of [-1,0,1])box(x+i*.559,z,1.121,.049,.047,1.793,ink,T.metal,n)
      box(x,z,2.043,2.38,.092,.074,brass,T.brass)
    }
    nameplate(b,side,ink,1.492,2.366,.593)
    for(const x of [3.09,4.91])box(x,z+side*.071,1.897,.057,.139,.202,brass,T.metal,n)
  }
  box(8,1,1.129,.222,4,1.886,paint,skin)
  for(const z of [0,2])box(4,z,2.934,8,.209,.081,ink)
  // Each masonry course finishes inside the arch stones, following
  // their curve from the springing to the crown of the tympanum.
  const courses=[1.542,1.514,1.452,1.351,1.168,.941,.612]
  for(let i=0;i<courses.length;i++)box(-.067,1,3.21+i*.129,.295,courses[i]*2,.129,paint,skin)
  voussoirs(b,(a,d,h)=>point(-.213-d,1+a,h),1.475,3.21,.896,.147,.081,stone,blue)
  box(-.101,1,4.113,.294,.564,.081,stone,T.ashlar)
  box(-.245,1,3.599,.137,.557,.158,ink)
  badge(-.346,1,3.677,.496)
}
