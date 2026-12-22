import {at,clamp} from '../geo.js'
import {T} from '../mesh.js'
import {ring} from './pavilions.js'

const blue=0x244570,navy=0x253444,yellow=0xf5c645,red=0xa3362d,offWhite=0xe9e3d0
const iron=0x43494a,glass=0x7097a3,gold=0xb59555,green=0x316451,copper=0x558373

function dispatch({w,d,rise,block,footprint,tiers,pt,n}){
  const x=-w*.209,a=Math.min(w*.37,5.46),b=Math.min(d*.763,9.19),h=rise+3.126
  footprint(x,0,a+.254,b+.222)
  block(x,0,0,a,b,h-.323,offWhite,T.precast)
  block(x,0,h-1.419,a+.089,b+.124,.968,glass,T.curtain)
  block(x,0,h-.474,a+.247,b+.219,.477,navy,T.enamel)
  block(x,0,h-.364,a+.251,b+.226,.121,blue,T.enamel)
  const z=-b*.281
  tiers(x,z,[[h,1.174,1.174],[h+4.762,.373,.373,iron,T.truss],[h+5.89,.093,.093,iron,T.metal]])
  if(!n)return
  n.beam(pt(x-.788,z,h+4.727),pt(x+.788,z,h+4.727),.049,iron,T.metal,6)
  for(const sign of [-1,1]){
    for(let i=0;i<4;i++){
      const y=h+.536+i*.911,span=.472-.069*i
      n.beam(pt(x-sign*span,z-span,y),pt(x+sign*(span*.81),z-span*.81,y+.911),.052,iron,T.metal,5)
    }
    n.beam(pt(x+sign*.734,z,h+4.212),pt(x+sign*.734,z,h+5.319),.081,offWhite,T.enamel,6)
  }
  n.beam(pt(x,z,h+5.851),pt(x,z,h+6.041),.102,red,T.light,6)
}

function hoseTower({w,d,rise,block,tiers,footprint,m,pt}){
  const x=.242*w,z=-d*.182,a=Math.min(.398*w,5.04),b=Math.min(d*.39,5.24),h=rise+8.348
  footprint(x,z,a+.436,b+.447)
  block(x,z,0,a,b,h-1.39,0xa85842,T.brick)
  block(x,z,h-1.59,a+.16,b+.18,.23,red,T.enamel)
  block(x,z,h-1.38,a*.973,b*.973,1.278,iron,T.louver)
  tiers(x,z,[[h-.169,a+.417,b+.433],[h,a+.417,b+.433,offWhite,T.enamel],
    [h+1.57,a*.32,b*.32,red,T.seam],[h+1.89,a*.32,b*.32,iron,T.louver],
    [h+2.24,.113,.113,navy,T.seam]])
  if(!m)return
  for(const sign of [-1,1]){
    const Z=z+sign*(b*.5+.027)
    for(const i of [-1,1]){
      m.beam(pt(x+i*.42,Z,rise+.41),pt(x+i*.42,Z,h-1.59),.049,iron,T.metal,5)
    }
    for(let i=0;i<16;i++){
      const y=rise+.738+i*.361
      m.beam(pt(x-.42,Z,y),pt(x+.42,Z,y),.037,offWhite,T.metal,5)
    }
  }
}

function postClock({w,d,rise,block,tiers,drum,footprint,m,n,pt,q,top}){
  const x=-w*.224,r=Math.min(w*.206,d*.23,2.436),h=rise+5.17
  footprint(x,0,r*2.096,r*2.096)
  tiers(x,0,[[0,r*1.86,r*1.86],[h-2.53,r*1.86,r*1.86,0x885d49,T.brick],
    [h-2.31,r*2,r*2,offWhite,T.ashlar],[h-.14,r*1.93,r*1.93,0xcfb992,T.ashlar],
    [h,r*2.08,r*2.08,red,T.enamel],[h+1.54,r*.813,r*.813,copper,T.seam]])
  drum(x,0,[[h+1.53,r*.292],[h+2.268,r*.27,iron,T.louver],[h+2.864,.021,copper,T.seam]],8)
  block(w*.171,d*.119,0,w*.277,d*.476,rise+1.62,0x95664b,T.brick)
  footprint(w*.171,d*.119,w*.277,d*.476)
  if(!m)return
  for(const sign of [-1,1]){
    const Z=sign*r*.992,H=top+h-1.2
    m.beam(pt(x,Z,h-1.193),pt(x,Z+.051*sign,h-1.193),.863,offWhite,T.clock,16,.862,true)
    ring(n,q,x,Z+.052*sign,H,.839,.839,.069,iron)
    const a=pt(x,Z+.063*sign,h-1.193)
    for(const [X,Y] of [[.317,.348],[-.23,.574]])
      n.beam(a,pt(x+X,Z+.068*sign,h-1.193+Y),.041,iron,T.metal)
  }
}

function bank({w,d,rise,drum,footprint,m,pt,block}){
  const a=Math.min(w,d)*.353,r=Math.min(a,5.428),h=rise+1.73
  footprint(0,0,r*2.11,r*2.11)
  drum(0,0,[[0,r],[h,r,offWhite,T.ashlar],[h+.146,r*1.036,gold,T.brass],
    [h+1.387,r*.91,copper,T.seam],[h+2.77,r*.311,copper,T.seam],
    [h+2.98,r*.322,gold,T.brass],[h+3.852,r*.301,glass,T.curtain],
    [h+4.149,r*.345,iron,T.enamel],[h+4.929,.041,copper,T.seam]],16)
  for(const side of [-1,1]){
    const x=side*w*.411,z=side*d*.413
    block(x,z,0,.741,.733,rise+1.49,offWhite,T.ashlar)
    block(x,z,rise+1.43,.914,.92,.173,gold,T.brass)
    footprint(x,z,.917,.921)
  }
  if(!m)return
  for(let i=0;i<16;i++){
    const t=(i+.5)*Math.PI/8,x=r*Math.cos(t),z=r*Math.sin(t)
    m.beam(pt(x,z,.04),pt(x,z,h-.018),.098,offWhite,T.ashlar,6)
    m.beam(pt(x*.91,z*.91,h+1.388),pt(x*.311,z*.311,h+2.781),.053,gold,T.brass,6)
  }
}

export const services=[
  ['police','Police station','police',dispatch,0xacb4be,T.precast,blue],
  ['firehouse','Fire station','fire_station',hoseTower,0xb2553d,T.brick,red],
  ['post-office','Post office','post_office',postClock,0xb66949,T.brick,0x963c39],
  ['bank','Bank','bank',bank,0xdbd1ba,T.ashlar,green]
].map(([id,title,role,draw,wall,material,trim])=>({id,title,draw,wall,material,trim,roof:iron,role,service:true}))

const byRole=new Map(services.map(v=>[v.role,v]))
export function serviceModel(role,{w,d}){
  if(w>=8.5&&d>=8.5&&w*d>=105)return byRole.get(role)
}

export function serviceFront(tile,site,wall,name,door,address){
  const {q,u,flip,y,top,len,cols,mid,front,dw,dy}=wall
  const {id,trim}=site.model,m=tile.base,n=tile.near
  const bank=id==='bank',police=id==='police',fire=id==='firehouse',post=id==='post-office'
  const box=(x,z,h,w,d,H,c,t=T.enamel)=>m.box(q(x,z),y+h,w,H,d,c,t,u,true)
  const bar=(x,z,h,X,Z,H,r,c)=>n.beam(at(q(x,z),y+h),at(q(X,Z),y+H),r,c,T.metal,6)
  const cap=top-y
  box(len*.5,.11,cap-.446,len+.118,.365,.493,bank?offWhite:trim,bank?T.ashlar:T.enamel)
  if(post||bank)box(len*.5,.16,cap-.531,len+.231,.47,.132,post?copper:gold,T.metal)
  if(!front)return
  const width=Math.min(len-.269,Math.max(name.length*.383+1.58,bank?6.681:5.914))
  const x=clamp(mid,width*.5+.12,len-width*.5-.12)
  const depth=bank?1.57:fire?1.13:post?.93:.823
  box(x,depth*.5,2.579,width,depth,.193,trim)
  box(x,depth,2.514,width,.244,.781,trim)
  tile.label(q(x,depth+.129),u,y+2.609,width-.272,.567,name,trim,flip,{ink:offWhite})
  if(address)tile.label(q(mid,.263),u,y+2.388,dw+.158,.148,address,iron,flip,2)
  for(const s of [-1,1]){
    const a=mid+s*(dw*.5+.204),t=x+s*width*.39
    box(a,.101,.016,.303,.326,2.561,bank?offWhite:trim,bank?T.ashlar:T.enamel)
    box(a,.308,.081,.146,.099,2.407,bank?gold:iron,T.metal)
    bar(t,depth-.044,2.863,t,.116,3.951,.041,iron)
    n.box(q(t,depth-.27),y+2.541,.674,.048,.164,0xffefd8,T.shopLamp,u)
    if(fire||police){
      box(a,.391,2.178,.284,.169,.144,iron)
      box(a,.391,2.325,.257,.156,.169,police?0x447bf7:0xff3828,T.light)
    }
  }
  door.awning={p:q(x,depth),y:y+2.514,depth,span:width,left:tile.h(q(x-width/2,depth)),right:tile.h(q(x+width/2,depth))}
  door.shopLamp={kind:'fascia',p:q(x,depth-.27),y:y+2.527,out:door.out,gap:width*.39}
  for(let i=0;i<=cols;i++){
    const a=clamp(i*len/cols,.237,len-.237)
    if(Math.abs(a-mid)<dw*.5+.697)continue
    if(bank){
      const height=Math.min(2*dy,cap)-.52
      m.pole(q(a,.227),y+.128,height-.205,.203,offWhite,T.ashlar,10,.153)
      for(const h of [.021,height-.23])box(a,.213,h,.531,.586,.288,offWhite,T.ashlar)
      box(a,.213,height-.08,.53,.592,.081,gold,T.brass)
    }else if(fire){
      box(a,.096,.013,.263,.296,dy-.283,red)
      for(let j=0;j<3;j++)box(a,.254,.223+j*.337,.294,.04,.109,yellow,T.mark)
    }else if(post){
      box(a,.083,.019,.323,.346,Math.min(dy*2,cap)-.508,offWhite,T.quoin)
    }
  }
  if(police){
    const count=Math.floor(len/.364),step=len/count
    for(let i=0;i<count;i++)for(let j=0;j<2;j++)
      box((i+.5)*step,.211,3.268+j*.238,step,.098,.239,(i+j)%2?blue:yellow)
    for(const s of [-1,1]){
      const a=len*.5+s*(len*.5-.491)
      box(a,.16,0,.724,.514,cap-.327,blue,T.metal)
      box(a,.414,.197,.184,.088,cap-.453,offWhite)
    }
  }else if(bank){
    const w=width*.5
    for(const s of [-1,1]){
      const z=depth+.12,h=3.288
      m.tri(at(q(x,z),y+h),at(q(x+w*s,z),y+h),at(q(x,z),y+h+1.53),offWhite,T.ashlar)
      bar(x+w*s,z,h,x,z,h+1.531,.122,gold)
    }
    ring(n,q,x,depth+.189,y+3.754,.337,.337,.059,gold,T.brass)
  }else if(post){
    box(x,depth-.133,3.289,1.854,.212,1.135,trim)
    const corners=[[-.813,.421],[.813,.421],[.813,-.421],[-.813,-.421],[-.813,.421],[0,-.127],[.813,.421]]
    for(let i=1;i<corners.length;i++){
      const [a,b]=corners[i-1],[c,d]=corners[i]
      bar(x+a,depth,3.858+b,x+c,depth,3.858+d,.061,offWhite)
    }
  }else{
    for(const s of [-1,1])bar(x+s*.499,depth-.11,3.312,x-s*.499,depth-.11,4.627,.071,offWhite)
    for(const z of [depth-.177,depth+.196])ring(n,q,x,z,y+3.907,.523,.527,.069,red,T.enamel)
    for(const s of [-1,1])bar(x+s*.46,depth-.166,3.911,x+s*.46,depth+.212,3.911,.109,iron)
  }
}
