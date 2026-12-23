import {at,scale,sub,unit} from './geo.js'
import {T} from './surfaces.js'

const bronze=0xb88b50,iron=0x302f2a,jade=0x2e514b,red=0x8c2419
const sides=[-1,1]

// One section per bend. Sharing these rings closes the wedge that
// would otherwise open between the ends of two straight metal tubes.
export function bentArm(m,{point,u},path,r,colour){
  const count=6,first=m.n
  for(let i=0;i<path.length;i++){
    const [x,h]=path[i],before=path[Math.max(0,i-1)],after=path[Math.min(i+1,path.length-1)]
    const [dx,dy]=unit(sub(after,before)),start=first+i*count
    for(let j=0;j<count;j++){
      const angle=Math.PI*2*j/count,c=Math.cos(angle),z=Math.sin(angle)
      const a=-dy*c,b=dx*c
      m.vertex(point(x+r*a,h+r*b,r*z),[u[0]*a-u[1]*z,b,u[1]*a+u[0]*z],j/count,i,T.metal,colour)
      if(i){
        const l=start+j,k=start+(j+1)%count
        m.indices.push(l-count,k-count,k,l-count,k,l)
      }
    }
  }
}

// A shallow tiled hip. Lift just the four corners, with the heavier
// bronze trim at the edge of each pane rather than across its centre.
function hip(m,n,point,b,eave,colour){
  const rim=(x,z)=>point(1.21+x*b,eave+(x&&z?.058:0),z*.174)
  const corners=[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]]
  const ring=corners.map(([x,z])=>rim(x,z)),crest=point(1.21,eave+.177)
  for(let i=0;i<8;i++){
    const a=ring[i],b=ring[(i+1)%8]
    m.tri(a,b,crest,colour,T.enamel)
    m.tri(a,point(1.21,eave-.047),b,iron,T.metal)
    n.beam(a,b,.011,bronze,T.brass,4)
  }
}

// A suspended alley lantern and a broad pedestal light for waterside
// walks. Both fit the original post's outreach, including on impact.
export function latticeLamp(tile,f,water){
  const {p,u,y,end,point,q,lit}=f,m=tile.base,n=tile.near
  const c=water?jade:iron,trim=water?bronze:0xb1472a
  const beam=(a,b,d,col=c)=>n.beam(point(...a),point(...b),d,col,T.metal,5)
  if(water){
    m.beam(point(0,-.216),point(1.21,-.216),.052,c,T.metal,6)
    m.pole(end,y-.262,.153,.067,c,T.metal,6,.129)
    bentArm(n,f,[[0,-.851],[.281,-.482],[.783,-.214]],.036,c)
    beam([.129,-.677],[.396,-.665],.017,bronze)
    beam([.393,-.673],[.649,-.291],.017,bronze)
    n.pole(p,y-.043,.171,.067,bronze,T.brass,6,.026)
  }else{
    m.pole(p,y-.078,.762,.063,c,T.metal,6,.052)
    m.box(q(.669,0),y+.553,1.452,.083,.104,c,T.metal,u,true)
    m.pole(end,y+.44,.162,.029,bronze,T.brass,6)
    n.pole(p,y+.671,.142,.066,bronze,T.brass,6,.009)
    // The open rectangular return ties the upper arm back to the shaft.
    const elbow=[[0,-.367],[.246,-.367],[.246,.198],[.558,.198],[.558,.583]]
    for(let i=1;i<elbow.length;i++)beam(elbow[i-1],elbow[i],.026)
    beam([0,.198],[.246,.198],.023,trim)
    beam([.246,.011],[.781,.586],.018,trim)
  }
  const x=water?.241:.158,z=water?.131:.119,low=water?-.123:-.228,top=water?.239:.299
  const h=top-low
  m.box(end,y+low,2*x,h,2*z,lit?0xffd68b:water?0xd1d9c7:0xe8c591,lit?T.light:T.frosted,u,true)
  for(const a of [low-.052,top-.013])m.box(end,y+a,2*x+.076,.064,2*z+.064,c,T.enamel,u,true)
  for(const s of sides){
    for(const sign of sides)n.box(q(1.21+x*s,z*sign),y+low,.031,h,.031,c,T.metal,u)
    n.panel(q(1.21,(z+.006)*s),u,y+top-.105,2*x,.089,c,water?T.fret:T.screen,water?5:3,1)
    n.panel(q(1.21,(z+.009)*s),u,y+low+.038,2*x,.025,trim,T.metal)
    n.panel(q(1.21+x*.373*s,z+.008),u,y+low,.019,h,c,T.metal)
    n.panel(q(1.21+x*.373*s,-z-.008),u,y+low,.019,h,c,T.metal)
  }
  hip(m,n,point,x+.093,top+.048,c)
  if(water)n.pole(end,y+top+.209,.163,.048,bronze,T.brass,6,.012)
  else n.pole(end,y+low-.176,.146,.013,bronze,T.brass,6,.084)
}

const ribs=Array.from({length:10},(_,i)=>[Math.cos(i*Math.PI*.2),Math.sin(i*Math.PI*.2)])

// Stretched fabric between wire hoops. The lens is warm only when the
// actual light is live. The pale and red facets shade independently.
export function marketLamp(tile,f){
  const {p,q,y,end,point,lit}=f,m=tile.base,n=tile.near
  const arm=[[0,-.207],[.272,.289],[.622,.52],[1.21,.52]]
  bentArm(m,f,arm,.044,iron)
  n.beam(point(0,-.791),point(.608,.507),.024,bronze,T.brass,5)
  n.pole(p,y-.27,.349,.074,red,T.enamel,8,.057)
  m.pole(end,y+.339,.218,.035,iron,T.metal,6)
  const rings=[[-.196,.56],[-.104,.913],[.068,1],[.237,.909],[.329,.56]]
  let previous
  for(const [h,r] of rings){
    const row=ribs.map(([a,b])=>at(q(1.21+a*.231*r,b*.172*r),y+h))
    if(previous)for(let i=0;i<10;i++){
      const j=(i+1)%10,c=scale(lit?0xf67535:0xc83c21,r*(i%2?.94:1.098))
      m.quad(previous[i],previous[j],row[j],row[i],c,lit?T.light:T.cloth)
      if(!(i%2))n.beam(previous[i],row[i],.008,red,T.metal,3)
    }
    previous=row
  }
  for(const a of [-.239,.313]){
    m.pole(end,y+a,.059,.137,bronze,T.brass,8)
    n.pole(end,y+a+.013,.033,.139,iron,T.metal,8)
  }
  n.pole(end,y-.394,.169,.014,bronze,T.brass,5)
  n.pole(end,y-.554,.183,.04,red,T.cloth,6,.019)
}
