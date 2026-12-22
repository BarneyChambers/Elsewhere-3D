import {TAU} from '../geo.js'
import {T} from '../mesh.js'

const iron=0x343c41,brass=0xd4ae62,green=0x2a5b4c,cream=0xede2c7,copper=0x41766b
const red=0xad3d34,blue=0x244c70,turquoise=0x78b5b6,steel=0x94a1a2

function readingRoom({w,d,rise,footprint,block,section,m,n,pt}){
  const a=Math.min(w*.29,3.663),b=Math.min(d*.379,5.748)
  const h=rise+1.715
  footprint(0,0,a*2+.258,b*2+.272)
  block(0,0,0,2*a,2*b,h-.211,0x99634b,T.brick)
  block(0,0,h-.309,2*a+.193,2*b+.127,.351,cream,T.ashlar)
  block(0,0,h,2*a,2*b,1.647,0x7e9d9b,T.curtain)
  section(0,0,b*2+.153,[[-a-.124,h+1.542],[0,h+2.947],[a+.124,h+1.542]],
    copper,T.seam,green,T.siding)
  if(!m)return
  for(const s of [-1,1]){
    const z=s*(b+.096)
    for(let i=-2;i<=2;i++)n.beam(pt(i*a*.482,z,h),pt(i*a*.482,z,h+1.576),.067,green,T.metal,4)
    for(let i=-3;i<=3;i++)n.beam(pt(s*(a+.059),i*b*.326,h),pt(s*(a+.059),i*b*.326,h+1.576),.063,green,T.metal,4)
    for(const j of [-1,1]){
      const x=j*a
      m.beam(pt(x,z,h-.111),pt(x,z,h+2.232),.114,green,T.wood,4)
      n.beam(pt(x,z,h+2.162),pt(x,z,h+2.455),.153,brass,T.brass,8,.016,true)
      m.beam(pt(j*(a+.219),z,h+1.493),pt(0,z,h+2.974),.126,cream,T.wood,4)
    }
  }
}

function atelier({w,d,rise,block,footprint,section,m,n,pt}){
  const a=Math.min(7.821,w*.728),b=Math.min(d*.61,7.244),h=rise+.893
  const x=w*.076,z=d*.082
  footprint(x,z,a+.231,b+.239)
  block(x,z,0,a,b,h,0xb28379,T.siding)
  section(x,z,b,[[-a*.5,h-.063],[-a*.5,h+2.637],[a*.31,h+1.037],[a*.5,h-.063]],0x6e5361,T.seam,cream,T.limewash)
  block(x-a*.5,z,h,.134,b,2.502,0x7b959b,T.curtain)
  if(!m)return
  for(let i=0;i<=6;i++){
    const Z=z+(i/6-.5)*b
    n.beam(pt(x-a*.5-.083,Z,h),pt(x-a*.5-.083,Z,h+2.654),.072,cream,T.woodwork,4)
    m.beam(pt(x-a*.5,Z,h+2.702),pt(x+a*.31,Z,h+1.092),.064,brass,T.metal,5)
  }
  const X=x+a*.218
  block(X,z,1.049,.352,.376,rise+3.111,iron,T.metal)
  block(X,z,h+3.201,.557,.562,.207,brass,T.brass)
}

function salon({w,d,rise,drum,footprint,m,n,pt}){
  const x=-w*.203,z=-d*.243,r=Math.min(1.924,w*.197,d*.188),h=rise+1.919
  footprint(x,z,r*2.282,r*2.282)
  drum(x,z,[[0,r],[h,r,cream,T.limewash],[h+.166,r*1.112,red,T.enamel],
    [h+1.228,r*.899,blue,T.louver],[h+1.481,r*1.033,cream,T.ashlar],
    [h+2.334,r*.667,blue,T.seam],[h+2.663,.37,red,T.seam],[h+3.089,.123,brass,T.brass]],8)
  if(!m)return
  const p=(i,R,Y)=>pt(x+Math.cos(TAU*i/8)*r*R,z+Math.sin(TAU*i/8)*r*R,h+Y)
  for(let i=0;i<8;i++){
    m.beam(p(i,1.036,.146),p(i+.709,.989,1.335),.104,i%2?cream:red,T.enamel,6)
    n.beam(p(i+.371,1.063,.146),p(i+1.083,1.012,1.335),.064,cream,T.enamel,6)
  }
}

function gemHall({w,d,rise,drum,footprint,m,n,pt}){
  const r=Math.min(4.051,w*.368,d*.376),h=rise+.788
  footprint(0,0,2*r,2*r)
  drum(0,0,[[0,r*.936],[h-.147,r*.936,iron,T.ashlar],[h,r,brass,T.brass],
    [h+1.223,r*.738,0x48747b,T.curtain],[h+2.261,r*.268,turquoise,T.curtain],[h+2.443,r*.283,brass,T.brass],
    [h+2.573,.127,green,T.curtain]],8)
  if(!m)return
  const p=(i,R,Y)=>pt(Math.cos(TAU*(i+.5)/8)*r*R,Math.sin(TAU*(i+.5)/8)*r*R,h+Y)
  for(let i=0;i<8;i++){
    m.beam(p(i,1,.001),p(i,.738,1.236),.079,brass,T.brass,5)
    m.beam(p(i,.738,1.236),p(i,.269,2.273),.067,brass,T.brass,5)
    n.beam(p(i,1,.001),p(i+1,.738,1.236),.043,brass,T.brass,5)
    n.beam(p(i,.738,1.236),p(i+1,.738,1.236),.064,green,T.enamel,5)
  }
}

function receivingStation({w,d,rise,footprint,block,drum,pt,n,m}){
  const r=Math.min(w*.197,d*.268,2.738),x=-w*.188,z=d*.061,h=rise+2.053
  footprint(x,z,r*2.149,r*2.149)
  drum(x,z,[[0,.69],[h-.267,.422,iron,T.metal],[h,.439,steel,T.metal],
    [h+.257,r*.673,cream,T.slab],[h+.671,r,steel,T.metal],[h+.728,r*1.019,iron,T.metal],
    [h+.789,r*.971,cream,T.enamel]],14)
  const X=w*.257
  footprint(X,0,w*.311,2.568)
  block(X,0,0,w*.303,2.551,h-.182,iron,T.louver)
  block(X,0,h-.213,w*.308,2.559,.183,blue,T.metal)
  block(X,0,h-.13,.115,.132,4.609,steel,T.metal)
  if(!m)return
  for(let i=0;i<3;i++){
    const P=pt(x+r*.917*Math.cos(TAU*i/3),z+r*.917*Math.sin(TAU*i/3),h+.749)
    m.beam(P,pt(x,z,h+2.121),.044,iron,T.metal,5)
  }
  m.beam(pt(x,z,h+1.937),pt(x,z,h+2.361),.194,blue,T.metal,7)
  for(let i=0;i<8;i++){
    const a=h+.919+i*.427,b=1.329-i*.118
    n.beam(pt(X-b,0,a),pt(X+b,0,a),.044,steel,T.metal,5)
    n.beam(pt(X,-b,a+.119),pt(X,b,a+.119),.044,iron,T.metal,5)
  }
}

function steamLaundry({w,d,rise,block,footprint,drum,m,n,pt}){
  const h=rise+1.826,a=Math.min(8.672,w*.734),b=Math.min(3.381,d*.4)
  footprint(0,0,a,b)
  block(0,0,0,a,b,h,0x84aab1,T.siding)
  for(const s of [-1,1]){
    const x=s*a*.287,H=h+(s<0?2.144:3.773)
    drum(x,0,[[h-.057,.946],[h+.501,.899,steel,T.metal],[h+.788,.467,iron,T.metal],
      [H-.526,.449,steel,T.seam],[H-.459,.603,turquoise,T.enamel],[H,.543,iron,T.louver],[H+.142,.694,cream,T.metal]],12)
    if(!m)continue
    for(const sign of [-1,1]){
      const z=sign*(b*.5+.078)
      m.beam(pt(x,z,rise+.888),pt(x,z+sign*.061,rise+.888),.791,iron,T.louver,12,.791,true)
      for(let i=0;i<8;i++)
        n.beam(pt(x,z+sign*.104,rise+.888),pt(x+.677*Math.cos(TAU*i/8),z+sign*.105,rise+.888+.677*Math.sin(TAU*i/8)),.044,steel,T.metal,6)
    }
  }
}

export const specialty=[
  ['books','bookshop','Bookshop & reading room',readingRoom,0x9d644d,T.brick,green,brass],
  ['clothes','tailor','Tailor’s atelier',atelier,0xd2b7a0,T.limewash,0x754860,0xe3be95],
  ['hairdresser','barber','Barber shop',salon,0xe1d0b9,T.siding,blue,red],
  ['jewelry','jeweller','Jeweller’s gallery',gemHall,0x65645e,T.ashlar,0x1c4043,brass],
  ['electronics','electronics','Electronics showroom',receivingStation,0x77888b,T.siding,0x283f5f,turquoise],
  ['laundry','laundrette','Steam laundrette',steamLaundry,0xb8d6d1,T.precast,0x306586,cream]
]

export function specialtyMark({id,bar,disc,box,dot}){
  if(id==='bookshop'){
    for(const s of [-1,1]){
      const x=s*.253
      for(const y of [-.223,.171])bar(0,y,x,y+.079,.027,cream)
      for(let j=0;j<3;j++)bar(.048*s,-.134+j*.096,x*.83,-.076+j*.096,.014,brass)
      bar(x,-.156,x,.261,.027,cream)
    }
    bar(0,-.219,0,.149,.027,cream)
  }else if(id==='tailor'){
    for(const y of [-.239,.238])box(0,y,.427,.057,brass)
    for(let i=0;i<5;i++)bar(-.14,.148-i*.077,.14,.177-i*.077,.034,cream)
    bar(.106,-.088,.339,.164,.026,iron)
  }else if(id==='barber'){
    for(const s of [-1,1]){
      disc(.152*s,-.157,.099,.029,cream)
      bar(.087*s,-.093,-.191*s,.283,.038,cream)
    }
    dot(0,.023,.044,brass)
  }else if(id==='jeweller'){
    const p=[[-.321,.109],[-.176,.244],[.176,.244],[.321,.109],[0,-.266]]
    for(const [a,b] of [[0,1],[1,2],[2,3],[3,4],[4,0],[0,3],[1,4],[2,4]])bar(...p[a],...p[b],.025,brass)
  }else if(id==='electronics'){
    box(0,0,.383,.383,turquoise)
    for(let i=-1;i<=1;i++){
      bar(-.325,i*.124,.325,i*.124,.024,turquoise)
      bar(i*.124,-.325,i*.124,.325,.024,turquoise)
    }
  }else{
    disc(-.119,.071,.157,.031,cream)
    disc(.132,-.127,.127,.036,cream)
    dot(.162,.187,.069,cream)
  }
}

export function specialtyFront({id,trim,accent},{len,cols,dy},band,n,pt){
  const step=len/cols
  const rod=(x,h,X,H,r,c)=>n.beam(pt(x,.338,h),pt(X,.338,H),r,c,T.enamel,5)
  if(id==='electronics'){
    band(len*.5,.194,dy+.172,len-.19,.517,.403,iron,T.metal)
    for(let j=0;j<cols*3;j++){
      const x=(j+.5)*step/3
      band(x,.427,dy+.205,step*.212,.114,.239,j%3?accent:blue,T.light)
    }
    return
  }
  for(let i=0;i<cols;i++){
    const x=step*(i+.5)
    if(id==='bookshop'){
      band(x,.133,dy+.057,step*.949,.326,.35,trim,T.wood)
      for(const s of [-1,1]){
        const X=x+s*step*.424
        band(X,.134,dy+.313,.173,.293,2.498,trim,T.woodwork)
        rod(X,dy+2.579,x,dy+2.938,.073,accent)
      }
    }else if(id==='jeweller'){
      band(x,.261,dy+.094,step*.811,.407,.179,trim,T.ashlar)
      for(const s of [-1,1]){
        rod(x,dy+.716,x+s*.636,dy+.146,.051,accent)
        rod(x,dy+.461,x+s*.376,dy+.146,.051,accent)
      }
    }else if(id==='barber'){
      band(x,.128,dy+.143,step,.311,.432,cream)
      for(let j=-2;j<=2;j++){
        const X=x+step*j*.182
        rod(X-.111,dy+.159,X+.111,dy+.562,.103,j%2?trim:accent)
      }
    }else if(id==='tailor'){
      band(x,.148,dy+.141,step,.366,.487,trim,T.siding)
      for(let j=-2;j<=2;j++){
        const X=x+step*j*.187
        rod(X-.106,dy+.219,X+.106,dy+.491,.034,accent)
        rod(X+.106,dy+.219,X-.106,dy+.491,.034,accent)
      }
    }else if(id==='laundrette'){
      band(x,.136,dy+.079,step,.306,.603,trim)
      for(const s of [-1,1])for(let j=0;j<10;j++){
        const p=k=>pt(x+s*.511+.229*Math.cos(k*TAU/10),.319,dy+.376+.229*Math.sin(k*TAU/10))
        n.beam(p(j),p(j+1),.037,s===-1?accent:turquoise,T.enamel,5)
      }
    }
  }
}
