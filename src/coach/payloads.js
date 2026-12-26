import {mix} from '../../Elsewhere/src/math.js'
import {M,rubber,black,white,ivory,steel,iron,chrome,signs,sweep,clipped} from './mesh.js'
import {mark} from './equipment.js'
import {municipal} from './municipal.js'
import {generatorStamp} from '../military-vehicles.js'

const yellow=0xebb236,red=0xb52b1d
function ladder(m,a,b,y,z,w,side=false){
  const q=(v,u)=>side?[z,y+v,u]:[v,y,u+z]
  for(const d of signs)m.bar(q(a,w*d),q(b,w*d),.047,.046,chrome,M.steel)
  const n=Math.ceil((b-a)/.25)
  for(let i=0;i<n;i++){
    const t=mix(a,b,(i+.5)/n)
    m.bar(q(t,-w),q(t,w),.034,.034,steel,M.steel)
  }
}
function board(m,x,y,z,w,h,t){
  const s=Math.sign(z)
  m.box(x,y,z,w,h,.057,white,t)
  m.box(x,y+h*.5,z,w,.056,.084,steel,M.steel)
  const n=Math.max(1,Math.floor(w/.697))
  for(let i=0;i<=n;i++){
    const u=x+(i/n-.5)*(w-.041)
    m.box(u,y,z+s*.049,.041,h+.082,.046,iron,M.steel)
    if(m.near)m.box(u,y-h*.393,z+s*.081,.076,.061,.032,chrome,M.chrome)
  }
}
function tipper(m,p,a,b,h,w){
  const x=(b+a)*.5,l=b-a,y=h+.753
  const offset=p.kit.luggage===3?.217:.062
  const top=t=>y+offset*(t-.5)
  const side=(s,t,d=0)=>[mix(a,b,t),top(t)+d,s*w]
  for(const s of signs){
    const z=s*(w-.16)
    m.quad([a+.221,h,z],[b-.029,h,z],side(s,1),side(s,0),white,M.paint)
    m.quad([a+.221,h,z-.051*s],[b-.029,h,z-.051*s],side(s,1,-.039),side(s,0,-.039),iron,M.steel)
    m.bar(side(s,0),side(s,1),.11,.106,white,M.paint)
    for(let i=0;i<6;i++){
      const t=i/5
      m.bar([mix(a+.214,b-.047,t),h,z],side(s,t),.079,.082,0xeeeeee,M.paint)
    }
    m.beam([x-.421,h-.177,z*.621],[b-.174,y-.267,z*.653],.061,yellow,M.steel,7)
    m.box(a+.297,h+.044,z,.128,.254,.223,iron,M.steel)
  }
  m.quad(side(-1,0),side(1,0),[a+.224,h,w-.156],[a+.224,h,-w+.156],white,M.paint)
  m.box(b-.036,h+.496,0,.093,1.06,w*2,white,M.paint)
  m.block(b+.146,h+1.009,0,.441,.066,w*2,.031,white,M.paint)
  m.box(x,h+.076,0,l-.492,.116,w*1.811,iron,M.steel)
  if(p.kit.cargo>=2)for(let i=0;i<5;i++){
    const u=mix(a+.43,b-.246,(i+.5)/5)
    m.beam([u,y-.241,0],[u,y+.094+(i%3)*.047,0],w*.71,0x766551,M.steel,7,.142)
  }
}
function liquid(m,p,a,b,h,w){
  const x=(a+b)*.5,l=b-a,r=p.payload.radius,y=h+r
  const painted=p.kit.bumpers!==1
  const c=painted?white:0xbfc0bc,t=painted?M.paint:M.chrome
  const end=l*.108
  m.beam([a+end,y,0],[b-end,y,0],r,c,t,20,r)
  for(const s of signs){
    const start=x+(l*.5-end)*s
    m.beam([start,y,0],[start+end*s,y,0],r,c,t,20,r*.688)
    m.beam([start+s*.006,y,0],[start-s*.072,y,0],r+.019,steel,M.steel,20,r+.019,false)
    m.box(x,h+.132,s*w*.421,l*.796,.228,.161,iron,M.steel)
    m.box(x,y+.025,s*r,l*.765,.202,.026,red,M.steel)
    m.sideText(x,y+.025,s*(r+.015),l*.367,.18,mark.tanker,ivory)
    for(const t of [a+end+.033,x,b-end-.033]){
      m.box(t,y+r+.026,w*s*.378,.039,.594,.044,steel,M.steel)
    }
    m.box(x,y+r+.318,w*s*.378,l-end*2,.039,.044,steel,M.steel)
    m.box(a-.039,y-.142,w*s*.186,.389,.059,.047,steel,M.steel)
    m.box(a-.039,y+r*.589,w*s*.186,.389,.059,.047,steel,M.steel)
  }
  for(const t of [.27,.73])m.beam([mix(a,b,t),y+r-.044,0],[mix(a,b,t),y+r+.074,0],.218,iron,M.steel,12)
  ladder(m,h-.18,y+r+.157,0,a-.041,.227,true)
  m.box(a-.096,y-.161,w*.459,.077,.347,.361,yellow,M.reflector)
}
function drum(m,p,a,b,h,w){
  const l=b-a,r=p.payload.radius
  const start=h+r+.476
  const hub=t=>[a+t*l,start-t*.683,0]
  const row=[[.069,.323],[.104,.361],[.155,.587],[.347,.986],[.483,1],[.556,1],[.678,1],[.786,.862],[.936,.336]]
  for(let i=1;i<row.length;i++){
    const [t,u]=row[i-1],[v,f]=row[i]
    const band=i===2||i===5||i===7
    m.beam(hub(t),hub(v),r*u,band?0xe7b24c:ivory,band?M.paint:M.steel,m.near?18:10,r*f,false)
  }
  m.beam(hub(.069),hub(.084),r*.318,iron,M.grille,12)
  m.beam(hub(.92),hub(.962),r*.257,steel,M.steel,12)
  m.block(b-.143,h+r*.571,0,.257,r*1.259,w,.061,white,M.paint)
  m.beam(hub(.942),hub(.993),r*.179,iron,M.steel,10)
  m.block(b-l*.084,h+.228,0,l*.151,.436,w*1.312,.071,white,M.paint)
  m.beam(hub(.158),hub(.181),r*.626,steel,M.steel,18,r*.657,false)
  m.box(a+l*.169,h+.151,0,.336,.313,w*1.364,iron,M.steel)
  for(const s of signs){
    const [x,y]=hub(.169)
    m.bar([b-l*.152,h+.188,w*s*.681],[b-l*.051,h+r*.694,w*s*.263],.113,.131,iron,M.steel)
    m.bar([x,h+.256,w*s*.58],[x,y-r*.467,r*s*.399],.174,.113,steel,M.steel)
    m.beam([x-.084,y-r*.506,r*s*.484],[x+.078,y-r*.525,r*s*.484],.091,rubber,M.rubber,8)
    m.bar([a+.381,h,w*s*.73],[a+.302,start-.12,w*s*.39],.071,.084,steel,M.steel)
    m.bar([a+.423,h,w*s*.76],[a+.789,h+.472,w*s*.521],.094,.108,iron,M.steel)
  }
  m.beam([a+.127,start-.224,0],[a+.122,start+.118,0],.158,0xafaeac,M.steel,8,.423,false)
  m.bar([a+.131,start-.211,0],[a-.124,h+.091,w*.667],.132,.242,steel,M.steel)
  ladder(m,h-.026,start+.102,0,a+.032,.178,true)
}
function recovery(m,p,a,b,h,w){
  const x=(a+b)*.5,l=b-a
  for(const s of signs){
    m.block(x,h+.166,s*w*.768,l-.072,.345,w*.459,.048,white,M.paint)
    m.box(x,h+.237,s*w,l-.092,.094,.021,yellow,M.reflector)
    for(let j=0;j<8;j++){
      const u=a+.216+(l-.445)*j/7
      m.bar([u-.051,h+.189,s*(w+.014)],[u+.051,h+.284,s*(w+.014)],.057,.01,black,M.matte)
    }
    m.bar([b-.177,h,s*w*.788],[b-.118,p.roof+.019,s*w*.695],.073,.073,iron,M.steel)
    m.bar([b-.125,p.roof-.017,s*w*.689],[x,h+.321,s*w*.762],.067,.083,steel,M.steel)
    m.beam([b-.163,h+.415,s*.31],[x,h+.791,s*.186],.063,red,M.steel,8,.057)
    m.beam([x,h+.791,s*.186],[a+.391,h+1.067,s*.082],.041,chrome,M.chrome)
    m.bar([a+.197,h-.107,s*.376],[a-.138,h-.226,s*.393],.112,.104,yellow,M.steel)
  }
  m.box(b-.118,p.roof-.038,0,.089,.104,w*1.473,iron,M.steel)
  m.bar([b-.358,h+.178,0],[a+.119,h+1.223,0],.214,.196,white,M.paint)
  m.bar([x,h+.796,0],[a-.166,h+1.279,0],.129,.129,steel,M.steel)
  m.beam([a-.096,h+1.266,-.112],[a-.096,h+1.266,.112],.121,iron,M.steel,10)
  m.beam([a-.172,h+.403,0],[a-.172,h+1.254,0],.019,rubber,M.rubber)
  m.bar([a-.169,h+.383,0],[a-.16,h+.283,.116],.036,.038,yellow,M.steel)
  m.bar([a-.16,h+.283,.116],[a-.164,h+.393,.177],.037,.036,yellow,M.steel)
  m.box(a-.12,h-.213,0,.083,.118,1.208,yellow,M.steel)
}
function bucket(m,p,a,b,h,w,shutter){
  const x=(a+b)*.5,l=b-a
  for(const s of signs){
    m.block(x,h+.261,s*w*.765,l,.559,.476,.039,white,M.paint)
    for(let i=0;i<4;i++)shutter(m,a+l*(i+.5)/4,h+.258,s*w,l*.244,.505)
    for(const v of [a+.173,b-.174]){
      m.box(v,h-.046,s*(w-.037),.143,.927,.168,iron,M.steel)
      m.box(v,h-.516,s*(w-.037),.253,.083,.263,yellow,M.steel)
    }
  }
  m.beam([a+.484,h,0],[a+.484,h+.732,0],.336,iron,M.steel,10)
  m.bar([a+.484,h+.677,0],[b-.265,p.roof+.041,0],.233,.346,yellow,M.steel)
  m.bar([b-.265,p.roof+.041,0],[a+.356,p.roof+.402,0],.201,.293,ivory,M.steel)
  m.beam([b-.265,p.roof+.049,-.211],[b-.265,p.roof+.049,.211],.182,steel,M.steel,8)
  m.block(a+.319,p.roof+.243,0,.673,.631,.932,.134,ivory,M.steel)
  m.box(a+.319,p.roof+.557,0,.584,.041,.841,iron,M.steel)
}
function fireEngine(m,p,a,b,h,w,shutter){
  const {cargoTop:top}=p
  const x=(a+b)*.5,l=b-a,H=top-h
  m.block(x,(top+h)/2,0,l,H,w*2,.059,white,M.paint)
  const bays=l>2.96?4:3
  for(const s of signs){
    const z=s*w
    for(let i=0;i<bays;i++){
      const u=a+l*(i+.5)/bays
      shutter(m,u,h+H*.462,z,l/bays-.066,H*.811)
      m.box(u,h+.149,z+s*.055,l/bays-.063,.064,.033,yellow,M.reflector)
    }
    m.box(x,top-.088,z+s*.021,l-.08,.157,.031,0x8e241a,M.matte)
    m.sideText(x,top-.088,z+s*.047,l*.431,.152,mark.fire,ivory)
    m.box(x,top+.037,z*.926,l,.078,.091,steel,M.steel)
    m.box(x,h+.076,z+s*.032,l,.121,.074,ivory,M.steel)
    m.beam([a+.189,top+.17,z*.774],[b-.066,top+.17,z*.774],.098,0xc6ad84,M.fabric,10)
    for(const t of [.189,.688])m.box(a+t*l,top+.085,z*.777,.097,.197,.18,iron,M.steel)
    for(const t of [.2,.48,.736]){
      const y=h+t*H
      m.beam([a+.011,y,s*w*.56],[a-.072,y,s*w*.56],.094,steel,M.steel,10)
      m.disk([a-.078,y,s*w*.56],.065,black,M.rubber,10)
    }
  }
  for(let i=0;i<3;i++)ladder(m,a+.137*i,b+.368-.084*i,top+.106+.093*i,0,.493-.053*i)
  ladder(m,h-.364,top+.258,0,a-.073,.167,true)
}
function refuse(m,p,a,b,h,w){
  const l=b-a,top=p.cargoTop+.113
  const row=(u,low,high,t)=>clipped(0,(high+low)/2,w*2*t,high-low,.211).map(([z,y])=>[a+u*l,y,z])
  const rows=[row(.015,h+.244,top-.478,.855),row(.206,h,top-.072,1),row(.91,h,top,1),row(.99,h+.095,top-.133,.93)]
  sweep(m,rows,white,M.paint,true)
  m.fan(rows[0],iron,M.grille);m.fan(rows.at(-1),white,M.paint)
  for(const s of signs){
    for(let i=0;i<6;i++)m.bar([a+l*(.237+.126*i),h+.184,s*w],[a+l*(.311+.12*i),top-.211,s*w],.069,.094,steel,M.steel)
    m.bar([a,h,s*w*.814],[a+l*.203,top-.26,s*w],.171,.141,yellow,M.steel)
    m.box(a+l*.534,h+.51,s*(w+.05),l*.596,.314,.077,0x244d38,M.steel)
    m.sideText(a+l*.534,h+.509,s*(w+.094),l*.529,.228,mark.refuse,ivory)
  }
  m.box(a+.127,h+.073,0,.42,.277,w*1.812,steel,M.steel)
}
function semi(m,p,a,b,h,w){
  const x=a+.354*(b-a)
  m.beam([x,h-.087,0],[x,h+.091,0],w*.524,iron,M.steel,12)
  m.box(x-.268,h+.096,0,.437,.016,.143,black,M.grille)
  for(const s of signs){
    m.beam([b-.21,h-.197,s*w*.867],[b-.21,p.roof+.344,s*w*.867],.069,chrome,M.chrome,10)
    m.beam([b-.21,h+.123,s*w*.867],[b-.21,p.roof-.273,s*w*.867],.112,steel,M.steel,10)
    m.box(b-.051,p.roof-.502,s*w*.826,.241,.062,.141,rubber,M.rubber)
  }
  m.block(b-.263,h+.514,0,.464,1.097,w*.991,.088,steel,M.steel)
  if(p.face.visor)m.block(p.hip[0],p.roof+.124,0,.989,.306,w*1.642,.174,white,M.paint,.122)
}
// Mobile generator on the same six-wheel frame as the troop truck.
// The service doors, fan grilles, cable drum and exhaust stay within the
// original cargo volume so the entire roof remains a usable surface.
function generator(m,p,a,b,h,w){
  const top=p.cargoTop,x=(a+b)/2,y=(h+top)/2,l=b-a,H=top-h
  m.block(x,y,0,l,H,w*1.855,.087,white,M.paint,.048)
  m.box(x,top-.044,0,l+.026,.084,w*1.919,iron,M.steel)
  for(const s of signs){
    const z=s*w*.93
    m.box(x-l*.164,y,z,l*.543,H*.735,.043,black,M.grille)
    m.box(x+l*.289,y,z,l*.289,H*.712,.052,steel,M.steel)
    m.box(x+l*.289,y,z*1.012,l*.271,H*.668,.059,white,M.paint)
    m.box(x,y-H*.421,z,l-.163,.059,.038,yellow,M.reflector)
    if(m.near){
      for(let j=-3;j<=3;j++)m.box(x-l*.164,y+j*H*.098,z+s*.034,l*.529,.043,.071,iron,M.steel)
      for(const dx of [.114,.466])m.box(x+dx*l,y,z+s*.019,.064,H*.926,.063,iron,M.steel)
      m.box(x+l*.349,y,z+s*.067,.046,.224,.054,rubber,M.steel)
      m.sideText(x+l*.246,y+H*.167,z+s*.058,l*.129,.124,40+p.motto,ivory)
      m.beam([b-.126,h,z*.769],[b-.126,top,z*.769],.079,iron,M.steel,8)
      m.beam([b-.126,y-.416,z*.769],[b-.126,y+.334,z*.769],.101,chrome,M.chrome,8)
    }
  }
  // Recessed spool at the tail, with a lead running to the control box.
  m.box(a,y,.537,.079,H*.608,.445,iron,M.steel)
  m.beam([a+.016,y,-.241],[a-.064,y,-.241],.438,steel,M.steel,12)
  m.beam([a-.063,y,-.241],[a-.104,y,-.241],.351,rubber,M.rubber,12)
  if(m.near){
    m.beam([a-.104,y,-.241],[a-.138,y,-.241],.128,steel,M.steel,10)
    for(const s of signs)m.beam([a-.074,y,.541+.099*s],[a-.092,y,.541+.099*s],.065,s<0?yellow:red,M.matte,8)
    m.bar([a-.087,y-.281,-.214],[a-.087,y-.41,.123],.035,.035,rubber,M.rubber)
    m.bar([a-.087,y-.41,.123],[a-.087,y-.189,.536],.035,.035,rubber,M.rubber)
    for(let j=-2;j<=2;j++)m.box(x+j*l*.171,top,0,.054,.046,w*1.673,steel,M.steel)
  }
}
export function workingBody(m,p,shutter){
  const {key,w,payload:{a,b,h}}=p
  const l=b-a,x=(a+b)/2
  m.block(x,h-.071,0,l,.134,w*1.92,.044,iron,M.steel)
  if(key==='convoy'&&p.order.stamp===generatorStamp)return generator(m,p,a,b,h,w)
  if(municipal[key])return municipal[key](m,p,a,b,h,w,shutter)
  if(key==='tanker')return liquid(m,p,a,b,h,w)
  if(key==='tipper')return tipper(m,p,a,b,h,w)
  if(key==='mixer')return drum(m,p,a,b,h,w)
  if(key==='fire')return fireEngine(m,p,a,b,h,w,shutter)
  if(key==='wrecker')return recovery(m,p,a,b,h,w)
  if(key==='linesman')return bucket(m,p,a,b,h,w,shutter)
  if(key==='refuse')return refuse(m,p,a,b,h,w)
  if(key==='tractor')return semi(m,p,a,b,h,w)
  const convoy=key==='convoy',c=convoy?0x6b6847:0x965d34
  m.box(x,h,0,l,.046,w*1.967,c,M.wood)
  for(const s of signs){
    board(m,x,h+.21,s*(w-.056),l,.417,M.paint)
    m.box(x,h-.062,s*(w-.015),l,.046,.025,steel,M.steel)
  }
  for(const dx of [a,b])m.box(dx,h+.193,0,.067,.442,w*1.915,white,M.paint)
  if(convoy){
    const top=p.cargoTop
    const row=x=>[[x,h+.382,-w*.921],[x,top-.21,-w*.921],[x,top-.047,-w*.729],
      [x,top,0],[x,top-.047,w*.729],[x,top-.21,w*.921],[x,h+.382,w*.921]]
    const count=Math.ceil(l/.601)
    const profile=Array.from({length:count+1},(_,i)=>row(a+l*i/count))
    sweep(m,profile,c,M.fabric)
    m.fan(profile.at(-1),c,M.fabric)
    for(const points of profile)for(let i=1;i<points.length;i++)m.bar(points[i-1],points[i],.033,.029,0x464735,M.fabric)
    for(const s of signs)m.box(x,h+.611,s*w*.684,l-.175,.113,.419,0x5a432c,M.wood)
  }else{
    const n=p.kit.cargo
    for(let j=0;j<n;j++){
      const v=b-.213-l*(j+.5)/(n+1)
      m.block(v,h+.263,0,l/(n+1)*.912,.521,w*1.636,.044,0xb48153,M.wood)
      m.box(v,h+.522,0,.059,.028,w*1.672,iron,M.fabric)
    }
  }
}
