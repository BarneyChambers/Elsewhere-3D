import {mix} from '../../Elsewhere/src/math.js'
import {M,white,ivory,steel,rubber,iron,chrome,signs,sweep} from './mesh.js'
import {frontFace,inset,plate} from './face.js'
import {greenhouse} from './glass.js'
import {shell,seams} from './skin.js'
import {mudguard} from './heritage.js'
import {mark,equipment} from './equipment.js'
import {workingBody} from './payloads.js'
import {spareWheel} from './wheels.js'

const hazard=0xefad32
function shutter(m,x,y,z,w,h,vertical=false){
  const s=Math.sign(z)
  m.box(x,y,z,w,h,.042,iron,M.steel)
  m.box(x,y,z+.027*s,w-.058,h-.065,.017,0xb1b2af,M.slat)
  if(m.near){
    const count=Math.max(1,Math.floor((vertical?w:h)/.128))
    for(let i=1;i<count;i++){
      const t=i/count-.5
      m.box(x+(vertical?t*w:0),y+(vertical?0:t*h),z+.04*s,vertical?.012:w-.064,vertical?h-.066:.012,.008,0x646766,M.steel)
    }
    m.box(x,y-h*.5+.107,z+.048*s,.261,.046,.033,rubber,M.rubber)
  }
}
export function rearChassis(m,p,h=.458){
  const {R,w}=p
  m.block(R+.019,h,0,.158,.163,w*1.979,.047,iron,M.steel)
  m.box(R-.046,h-.121,0,.084,.073,1.69*w,steel,M.steel)
  plate(m,p,R-.087,h)
  for(const s of signs){
    m.box(R-.068,h,w*.689*s,.048,.167,w*.462,rubber,M.rubber)
    m.box(R-.097,h,w*.643*s,.022,.131,w*.294,0xb3251b,M.tail)
    m.box(R-.093,h,w*.848*s,.026,.131,w*.086,hazard,s<0?M.left:M.right)
    m.box(R-.093,h,w*.523*s,.033,.084,w*.064,ivory,M.reverse)
    m.box(R+.072,h+.145,w*.658*s,.136,.221,.096,iron,M.steel)
  }
}
function ambulanceMark(m,x,y,z,r){
  for(let j=0;j<3;j++){
    const a=Math.PI*j/3
    const dx=Math.sin(a)*r,dy=Math.cos(a)*r
    m.bar([x+dx,y+dy,z],[x-dx,y-dy,z],.031,r*.417,0x14649a,M.matte)
  }
  m.box(x,y,z+.053*Math.sign(z),.036,r*1.225,.012,ivory,M.matte)
}
function bodyBox(m,p){
  const {R,rear,roof,cargoTop:top,w,hub,arch,key}=p
  const med=key==='ambulance',food=key==='food',cold=key==='reefer'
  const a=R+.039,b=rear-.08,cx=(a+b)*.5,L=b-a
  const bottom=hub+arch+.044,H=top-bottom,y=(top+bottom)*.5
  const c=med||food||cold?white:0xd9d6c9,t=c===white?M.paint:M.steel
  m.block(cx,y,0,L,H,w*2,.053,c,t,.046)
  const cap=key==='box'||cold
  const band=med?0xd34126:food?0x982a22:0x244668
  if(med||cold){
    // Luton overhang, with a recessed refrigeration unit or warning lamps.
    const l=Math.min(.818,p.crown-b)
    m.block(b+l*.446,roof+(top-roof)*.522,0,l+.139,top-roof,w*1.932,.071,c,t,.052)
    if(cold){
      m.block(b+l-.019,top-.082,0,.19,.346,w*1.371,.047,ivory,M.steel)
      inset(m,b+l+.074,top-.084,0,w*.962,.213,M.grille,iron,steel,.021,.016)
      if(m.near)for(let n=0;n<4;n++)m.box(b+l+.094,top-.141+n*.042,0,.027,.013,.901*w,steel,M.steel)
    }
    if(med)for(const s of signs)m.box(b+l+.039,top-.081,w*s*.731,.044,.095,.31,s<0?0x2649ac:0xc5342b,s<0?M.blue:M.beacon)
  }
  for(const s of signs){
    const z=s*w
    m.box(cx,bottom-.034,z-s*.058,L+.025,.132,.132,iron,M.steel)
    m.box(cx,top-.024,z-s*.029,L+.029,.074,.076,steel,M.steel)
    for(const x of [a+.041,b-.041])m.box(x,y,z,.064,H,.043,steel,M.steel)
    if(cap&&m.near){
      const count=Math.ceil(L/.436)
      for(let i=1;i<count;i++){
        const x=a+L*i/count
        m.box(x,y,z+.005*s,.012,H-.047,.006,0x999991,M.steel)
        for(const j of signs)m.box(x,y+j*(H*.5-.084),z+.011*s,.021,.023,.014,steel,M.steel)
      }
    }
    if(med){
      const stripe=bottom+H*.405
      m.box(cx,stripe,z+.016*s,L,.209,.018,band,M.matte)
      m.box(cx,stripe-.156,z+.017*s,L,.036,.019,band,M.matte)
      ambulanceMark(m,a+L*.248,y+H*.186,z+.057*s,Math.min(.326,H*.226))
      m.sideText(a+L*.653,y+H*.178,z+.049*s,L*.578,.226,mark.ambulance,0x215b91)
      const h=H*.255
      for(let i=0;i<3;i++)shutter(m,a+L*(i+.5)/3,bottom+h*.5+.017,z,L*.325,h)
      for(const x of [a+.182,b-.182])m.box(x,top-.133,z+s*.016,.229,.112,.043,0xcc2317,M.beacon)
      if(m.near){
        const dx=b-.612
        for(const x of [dx-.406,dx+.402])m.box(x,y,z+s*.032,.019,H-.163,.016,iron,M.steel)
        m.box(dx+.296,stripe-.025,z+s*.058,.129,.042,.043,rubber,M.steel)
      }
    }else if(food){
      m.box(cx,y,z+s*.031,L*.695,H*.562,.05,rubber,M.rubber)
      m.box(cx,y,z+s*.061,L*.667,H*.523,.031,0x483f39,M.fabric)
      m.box(cx,y-H*.249,z+s*.136,L*.761,.052,.321,chrome,M.steel)
      m.block(cx,top-.184,z+s*.206,L*.731,.068,.434,.021,band,M.fabric)
      for(let i=0;i<11;i++){
        const x=cx+L*(i-5)*.065
        m.box(x,top-.232,z+s*.411,L*.065,.154,.033,i%2?ivory:band,M.fabric)
      }
      m.sideText(cx,bottom+.126,z+s*.033,L*.5,.206,mark.food,0x74291a)
      if(m.near)for(let i=-2;i<=2;i++){
        const h=.125+Math.abs(i)*.03
        m.beam([cx+i*.166,y-H*.22,z+s*.149],[cx+i*.166,y-H*.22+h,z+s*.149],.049,i%2?hazard:0xb93223,M.matte,8,.029)
      }
    }else{
      const target=key==='box'?mark.box+p.motto:mark[key]
      m.box(cx,bottom+.183,z+s*.018,L-.057,.077,.023,band,M.matte)
      m.box(cx,bottom+.243,z+s*.018,L-.06,.023,.023,band,M.matte)
      if(!p.kit.visor||cold)m.sideText(cx,y+.093,z+s*.023,L*.756,Math.min(.441,L*.192),target,0x274d73)
    }
    if(m.near){
      for(let j=0;j<5;j++)m.box(a+L*(j+.5)/5,bottom-.036,z+.012*s,.128,.054,.015,j===0?0xc9301d:hazard,M.reflector)
      for(const v of [.19,.754]){
        m.box(a-.022,bottom+H*v,z*.774,.046,.107,.213,steel,M.steel)
        m.box(a-.019,y,z*.532,.033,H-.091,.043,chrome,M.steel)
      }
    }
    if(med||cold){
      m.box(a-.012,y+H*.149,z*.441,.026,H*.393,w*.626,rubber,M.rubber)
      m.box(a-.031,y+H*.149,z*.441,.015,H*.33,w*.538,0x415058,M.glass)
      m.box(a-.016,top-.121,z*.693,.044,.116,.252,0xce3526,M.beacon)
    }
    m.box(a-.038,y-.157,z*.127,.046,.053,.158,iron,M.steel)
  }
  m.box(a-.016,y,0,.036,H,.047,iron,M.steel)
  if(med)m.box(a-.024,bottom+.179,0,.038,.137,w*1.971,band,M.matte)
}
// Coachbuilt holiday van. Keep the habitable box and the over-cab bunk
// separate, so a short cab can sit under the same rolled front canopy.
function coachbuilt(m,p){
  const {w,R,F,roof,hub,arch,cargoTop:top}=p
  const a=R+.071,b=p.rear-.075,x=(a+b)*.5,l=b-a,base=hub+arch+.037
  const nose=Math.min(p.front+.33,F-.053),loft=roof+.028
  const fade=[0xc46b33,0x57838d,0x933e2c,0xdb9033][p.design.index]
  const chestnut=0x604435,rail=0x9c9c91,wall=0xf1eddb
  m.block(x,(top+base)/2,0,l,top-base,w*2,.054,wall,M.paint,.062)
  const profile=[[b-.096,loft],[nose-.199,loft],[nose-.044,loft+.059],
    [nose,loft+.138],[nose,top-.158],[nose-.085,top-.052],[nose-.241,top],[b-.096,top]]
  const row=s=>profile.map(([u,y])=>[u,y,w*s*.989])
  sweep(m,[row(-1),row(1)],wall,M.paint,true)
  for(const s of signs)m.fan(row(s),wall,M.paint)
  m.block(x-.409,top+.126,0,.992,.244,w*.982,.137,0xd6d3c4,M.steel,.088)
  m.block(b-.596,top+.063,0,.512,.136,.511,.044,steel,M.steel,.037)
  m.beam([a+.519,top-.031,w*.612],[a+.519,top+.294,w*.612],.106,iron,M.steel,8)
  m.beam([a+.519,top+.277,w*.612],[a+.519,top+.363,w*.612],.164,rail,M.steel,8,.101)
  inset(m,nose+.01,(loft+top)*.5,0,w*1.496,(top-loft)*.557,M.glass,0x36434a,rubber,.071)
  const sideWindow=(x,y,z,dx,dy)=>{
    const s=Math.sign(z)
    m.block(x,y,z,dx,dy,.054,.015,rubber,M.rubber)
    m.box(x,y,z+.031*s,dx-.065,dy-.054,.015,0x384347,M.glass)
    if(m.near){
      m.box(x,y,z+.044*s,.028,dy-.047,.014,chrome,M.chrome)
      m.box(x,y+dy/2,z+.035*s,dx+.058,.032,.074,chrome,M.steel)
      m.box(x-dx*.369,y,z+.044*s,dx*.137,dy-.071,.014,0x746657,M.fabric)
    }
  }
  const stripe=base+.292,winY=(stripe+loft)*.5+.036,winH=Math.min(.628,loft-stripe-.387)
  const doorX=b-.532,doorW=Math.min(.764,l*.271),doorBase=base-.112
  const longest=(b-a-doorW-.763)*.654
  const stepX=(doorX-doorW*.5+p.axles[0]+arch)*.5
  for(const s of signs){
    const z=w*s
    m.box(x,base-.023,z,l,.098,.076,steel,M.steel)
    m.box(x,top-.044,z,l,.061,.047,rail,M.steel)
    for(const u of [a+.037,b-.044])m.box(u,(base+top)*.5,z,.051,top-base,.041,rail,M.steel)
    if(m.near){
      for(let v=base+.134;v<top-.156;v+=.121)m.box(x,v,z+.002*s,l-.088,.009,.007,0xa4a098,M.steel)
      for(let n=-2;n<3;n++)m.box(x-.391+n*.109,top+.097,z*.494,.046,.109,.021,iron,M.grille)
      for(let i=0;i<4;i++)m.box(a+.372,base+.483+i*.05,z+.015*s,.434,.022,.018,iron,M.grille)
    }
    const sweepBand=(offset,h,c)=>{
      const point=(u,dy)=>[mix(a,b,u),stripe+offset+Math.max(0,.4-u)*.256+dy,z+.016*s]
      for(const [u,v] of [[0,.4],[.4,1]])m.quad(point(u,0),point(v,0),point(v,h),point(u,h),c,M.matte)
    }
    sweepBand(-.142,.157,fade);sweepBand(.047,.047,chestnut)
    m.box(x,loft-.018,z+.016*s,l-.069,.062,.017,fade,M.matte)
    sideWindow((b+nose)/2,(top+loft)*.5,z,(nose-b)*.619,(top-loft)*.514)
    sideWindow(a+longest*.5+.289,winY,z+.011*s,longest,winH)
    if(s===-1){
      const dx=doorX,dy=(doorBase+loft-.127)*.5,H=loft-.127-doorBase
      m.box(dx,dy,z-.035,doorW,H,.058,chestnut,M.matte)
      m.box(dx,dy,z-.065,doorW-.055,H-.067,.034,wall,M.paint)
      m.box(dx,stripe-.064,z-.085,doorW-.071,.156,.008,fade,M.matte)
      sideWindow(dx,loft-.486,z-.086,doorW*.572,.396)
      m.box(dx-.235,dy-.112,z-.106,.11,.143,.051,iron,M.steel)
      for(let i=0;i<2;i++)m.box(dx,doorBase-.048-i*.189,z+.036-i*.149,doorW+.064,.049,.217,steel,M.tread)
      m.beam([a+.149,loft+.123,z-.095],[b-.153,loft+.123,z-.095],.088,wall,M.fabric,10)
      for(const u of [a+.149,b-.153]){
        m.box(u,loft+.124,z-.079,.081,.171,.177,iron,M.steel)
        m.box(u,(stripe+loft)*.5,z-.043,.043,loft-stripe,.062,rail,M.steel)
      }
    }else{
      sideWindow(b-.847,winY,z+.011*s,Math.min(l*.327,1.218),winH)
      if(m.near&&b-p.axles[0]-arch>1.26)shutter(m,stepX,base-.037,z,.672,.401)
    }
    m.box(a-.026,winY,z*.389,.059,winH,w*.792,rubber,M.rubber)
    m.box(a-.061,winY,z*.389,.028,winH-.07,w*.702,0x36444a,M.glass)
    for(const at of [a,nose])m.box(at,top-.135,z*.912,.107,.073,.108,hazard,M.reflector)
  }
  for(const z of [.503,.921])m.box(a-.154,(base+top)*.5,z*w,.041,top-base+.276,.048,chrome,M.chrome)
  const rungs=Math.ceil((top-base)/.264)
  for(let j=0;j<=rungs;j++)m.box(a-.157,mix(base,top,j/rungs),w*.717,.039,.039,w*.442,chrome,M.chrome)
  m.box(a-.033,stripe-.052,0,.074,.144,w*1.944,fade,M.matte)
  spareWheel(m,p,a-.097,base+.211)
}
export function lorry(m,p){
  const {w,rear,sill,floor,axles,arch,hub,track}=p
  const lo=rear-.029
  const cab={...p,tail:sill-.021,F:p.key==='plough'?p.F-.913:p.F}
  shell(m,cab,lo,cab.F)
  m.box((lo+cab.F)/2,floor+.013,0,cab.F-lo,.128,2*w-.368,iron,M.steel)
  seams(m,p)
  greenhouse(m,p)
  frontFace(m,cab)
  equipment(m,p)
  for(const s of signs){
    const z=s*(w-.087)
    m.box(-.061,hub+.171,s*.414,p.L-.337,.234,.137,iron,M.steel)
    if(m.near){
      if(p.cabover){
        const reach=.309
        const x=p.doorB-.076
        m.box(x,sill-.107,z+s*.088,.036,.507,.061,iron,M.rubber)
        m.box(x,sill-.104,z+s*.138,.029,.427,.04,steel,M.steel)
        for(const t of signs)m.box(x,sill-.09+t*.195,z+s*.117,.044,.048,.088,iron,M.steel)
        m.door(s,()=>{
          const at=p.doorA-.173
          m.box(at,sill-.126,z+s*.093,.151,.061,.026,0xe39a39,s<0?M.left:M.right)
          m.box(p.doorB+.194,sill-.233,z+s*.098,reach,.061,.021,0xaaaaaa,M.paint)
        })
      }
      m.box(lo+.184,hub-.096,z,.347,.049,.248,iron,M.tread)
      m.box(lo+.175,hub+.074,z,.286,.043,.236,chrome,M.tread)
      m.box(lo+.031,hub+.116,z,.048,.534,.198,iron,M.steel)
    }
  }
  for(const axis of axles.slice(0,-1))for(const s of signs){
    mudguard(m,p,axis,s,.316,rubber,M.steel,.031,-.018)
    m.box(axis-arch+.013,hub-.065,s*track,.056,.336,.318,rubber,M.rubber)
  }
  if(p.key==='motorhome')coachbuilt(m,p)
  else if(p.box)bodyBox(m,p)
  else workingBody(m,p,shutter)
  rearChassis(m,p)
}
